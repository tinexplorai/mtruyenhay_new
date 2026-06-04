#!/usr/bin/env node
/**
 * crawl-truyenfull.js — Crawl stories from truyenfull.today
 * 
 * Usage:
 *   node crawl-truyenfull.js                    # Discover + crawl new stories
 *   node crawl-truyenfull.js --fill-content      # Only fill missing content
 *   node crawl-truyenfull.js --pages 10          # Scan first 10 pages per list
 *   node crawl-truyenfull.js --limit 50          # Crawl max 50 new stories
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const CrawlLog = require('./models/CrawlLog');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');
const fs = require('fs');
const path = require('path');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://truyenfull.today';
const DELAY_MS = 300; // delay between requests
const CHAPTER_DELAY_MS = 100; // delay between chapter fetches

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
};

// Category mapping: truyenfull genre → our DB category slug
const GENRE_MAP = {
  'Tiên Hiệp': 'tien-hiep',
  'Kiếm Hiệp': 'kiem-hiep',
  'Ngôn Tình': 'ngon-tinh',
  'Đô Thị': 'do-thi',
  'Huyền Huyễn': 'huyen-huyen',
  'Khoa Huyễn': 'khoa-huyen',
  'Dị Giới': 'di-gioi',
  'Dị Năng': 'di-nang',
  'Xuyên Không': 'xuyen-khong',
  'Trọng Sinh': 'trong-sinh',
  'Cổ Đại': 'co-dai',
  'Đam Mỹ': 'dam-my',
  'Hệ Thống': 'he-thong',
  'Kinh Dị': 'kinh-di',
  'Trinh Thám': 'trinh-tham',
  'Võng Du': 'vong-du',
  'Quân Sự': 'quan-su',
  'Lịch Sử': 'lich-su',
  'Thần Thoại': 'than-thoai',
  'Đông Phương': 'dong-phuong',
  'Hài Hước': 'hai-huoc',
  'Mạt Thế': 'mat-the',
  'Cận Đại': 'can-dai',
  'Việt Nam': 'viet-nam',
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let logBuffer = '';
function log(msg) {
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  const line = `[${ts}] ${msg}`;
  console.log(line);
  logBuffer += line + '\n';
}

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await axios.get(url, { httpsAgent, headers, timeout: 25000, maxRedirects: 5 });
      return res.data;
    } catch (err) {
      if (i === retries - 1) throw err;
      log(`  ⚠️ Retry ${i + 1}/${retries}: ${err.code || err.message}`);
      await sleep(3000);
    }
  }
}

async function downloadImage(url, filepath) {
  try {
    if (url.startsWith('//')) url = 'https:' + url;
    const res = await axios.get(url, { responseType: 'arraybuffer', httpsAgent, headers, timeout: 20000, maxRedirects: 5 });
    fs.writeFileSync(filepath, res.data);
    return true;
  } catch (e) {
    log(`  ⚠️ Image download failed: ${e.code || e.message.substring(0, 40)}`);
    return false;
  }
}

// ─── Discovery ───

const EXCLUDE_SLUGS = new Set([
  'danh-sach', 'the-loai', 'tim-kiem', 'dang-nhap', 'dang-ky',
  'lien-he', 'truyen-hot', 'truyen-moi', 'truyen-full', 'hoan-thanh',
  'static', 'api', 'tag', 'author', 'top-truyen', 'chap-moi', 'trang',
  'danh-dau', 'lich-su', 'cai-dat', 'phan-hoi', 'dang-xuat', 'tin-nhan',
  'quen-mat-khau', 'bang-xep-hang', 'huong-dan',
]);

const LIST_URLS = [
  '/danh-sach/truyen-hot/',
  '/danh-sach/truyen-moi/',
  '/danh-sach/truyen-full/',
];

const CATEGORIES = [
  'kiem-hiep', 'tien-hiep', 'ngon-tinh', 'do-thi', 'huyen-huyen',
  'khoa-huyen', 'xuyen-khong', 'trong-sinh', 'co-dai', 'dam-my',
  'he-thong', 'di-gioi', 'kinh-di',
];

async function discoverSlugs(maxPages = 30) {
  const slugs = new Set();

  async function scanListPage(url) {
    try {
      const html = await fetchPage(url);
      const $ = cheerio.load(html);
      let found = 0;
      $('a').each((i, el) => {
        const href = $(el).attr('href') || '';
        const match = href.match(/truyenfull\.today\/([^\/]+)\/?$/);
        if (match) {
          const slug = match[1];
          if (slug.length > 3 && !EXCLUDE_SLUGS.has(slug) && !/^(trang|page|chuong|chap)/.test(slug)) {
            if (!slugs.has(slug)) {
              slugs.add(slug);
              found++;
            }
          }
        }
      });
      return { found, hasNext: $(`a[href*="trang-"]`).length > 0 };
    } catch (err) {
      return { found: 0, hasNext: false };
    }
  }

  // Scan list pages
  for (const listUrl of LIST_URLS) {
    log(`🔍 Scanning: ${listUrl}`);
    for (let page = 1; page <= maxPages; page++) {
      const url = page === 1 ? BASE_URL + listUrl : BASE_URL + listUrl + `trang-${page}/`;
      const { found, hasNext } = await scanListPage(url);
      log(`  📄 Page ${page}: +${found} new (total: ${slugs.size})`);
      if (!hasNext && page > 1) break;
      await sleep(DELAY_MS);
    }
  }

  // Scan category pages
  for (const cat of CATEGORIES) {
    log(`🔍 Scanning category: ${cat}`);
    for (let page = 1; page <= Math.min(maxPages, 20); page++) {
      const url = page === 1
        ? `${BASE_URL}/the-loai/${cat}/`
        : `${BASE_URL}/the-loai/${cat}/trang-${page}/`;
      const { found, hasNext } = await scanListPage(url);
      if (found > 0) log(`  📄 Page ${page}: +${found} new (total: ${slugs.size})`);
      if (!hasNext && page > 1) break;
      await sleep(DELAY_MS);
    }
  }

  return [...slugs];
}

// ─── Parse story detail page ───

function parseStoryDetail(html, slug) {
  const $ = cheerio.load(html);

  // Title from og:title or h1
  const title = $('meta[property="og:title"]').attr('content') || $('h1').first().text().trim() || slug;

  // Parse info-holder text
  const infoText = $('.info-holder').first().text();

  // Author — match "Tác giả:XXX" and stop at next label
  let author = 'Unknown';
  const authorMatch = infoText.match(/Tác giả[:\s]*(.+?)(?=Thể loại|Nguồn|Trạng thái|$)/);
  if (authorMatch) author = authorMatch[1].trim().replace(/,\s*$/, '') || 'Unknown';

  // Genres — match "Thể loại:XXX" and stop at next label
  let genres = [];
  const genreMatch = infoText.match(/Thể loại[:\s]*(.+?)(?=Nguồn|Trạng thái|$)/);
  if (genreMatch) {
    genres = genreMatch[1].split(',').map(g => g.trim()).filter(g => g.length > 0);
  }

  // Status
  let status = 'ongoing';
  const statusMatch = infoText.match(/Trạng thái[:\s]*(.+?)(?=Nguồn|Thể loại|$)/);
  if (statusMatch) {
    const s = statusMatch[1].trim().toLowerCase();
    if (s.includes('full') || s.includes('hoàn') || s.includes('completed')) status = 'completed';
  }

  // Description
  let description = '';
  $('.desc').each((i, el) => {
    const text = $(el).text().trim();
    if (text.length > description.length) description = text;
  });
  // Remove "Đánh giá:" prefix if present
  description = description.replace(/^Đánh giá:[^\n]*\n?/, '').trim();
  if (!description) description = $('meta[property="og:description"]').attr('content') || '';

  // Cover image
  let coverUrl = $('meta[property="og:image"]').attr('content') || '';
  if (coverUrl.includes('logo') || coverUrl.includes('favicon') || coverUrl.includes('icon')) coverUrl = '';

  return { title, author, description, coverUrl, status, genres };
}

// ─── Discover chapters from story page ───

function parseChapterList(html, slug) {
  const $ = cheerio.load(html);
  const chapters = [];

  $('.list-chapter a, .chapter-text a').each((i, el) => {
    const href = $(el).attr('href') || '';
    const title = $(el).text().trim();
    const match = href.match(/chuong-(\d+)/);
    if (match) {
      const num = parseInt(match[1]);
      if (!chapters.find(c => c.number === num)) {
        chapters.push({ number: num, title, url: href.startsWith('http') ? href : BASE_URL + href });
      }
    }
  });

  chapters.sort((a, b) => a.number - b.number);

  // Get max page for chapter list — look at pagination links within the story page
  let maxPage = 1;
  const storyBase = `/${slug}/`;
  $('a[href*="trang-"]').each((i, el) => {
    const href = $(el).attr('href') || '';
    // Only count pagination links for this story's chapter list
    if (href.includes(storyBase) || href.includes(slug)) {
      const m = href.match(/trang-(\d+)/);
      if (m) maxPage = Math.max(maxPage, parseInt(m[1]));
    }
  });

  return { chapters, maxPage };
}

// ─── Parse chapter content ───

function parseChapterContent(html) {
  const $ = cheerio.load(html);

  // Main content selector for truyenfull: #chapter-c
  let content = '';
  const chapterEl = $('#chapter-c');
  if (chapterEl.length) {
    content = chapterEl.html() || '';
  }

  // Fallback selectors
  if (!content || content.length < 50) {
    for (const sel of ['.chapter-c-content', '#chapter-content', '.reading-content', '.chapter-content']) {
      const el = $(sel);
      if (el.length && el.html()?.length > content.length) {
        content = el.html();
      }
    }
  }

  // Clean up ads/scripts
  content = content
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<ins[^>]*>[\s\S]*?<\/ins>/gi, '')
    .replace(/<div[^>]*id="ads[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="ads[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '');

  // Chapter title
  let chapterTitle = '';
  $('.chapter-title, h2.title, h1.title').each((i, el) => {
    const text = $(el).text().trim();
    if (text && text.length < 200 && !chapterTitle) chapterTitle = text;
  });

  const wordCount = content.replace(/<[^>]*>/g, '').split(/\s+/).filter(w => w).length;

  return { html: content, wordCount, chapterTitle };
}

// ─── Normalize slug (strip truyenfull ID suffix + "truyen-" prefix) ───

function normalizeSlug(slug) {
  // Strip truyenfull numeric ID suffix (5+ digits, e.g. than-dao-dan-ton-6060282)
  let base = slug.replace(/-?\d{5,}$/, '');
  // Strip "truyen-" prefix (truyenfull adds this sometimes, e.g. truyen-dau-pha-thuong-khung)
  base = base.replace(/^truyen-/, '');
  return base || slug;
}

// ─── Save story ───

async function saveStory(data) {
  const normalizedSlug = normalizeSlug(data.slug);
  // Check both exact slug match and normalized slug match (to avoid duplicates)
  let existing = await Story.findOne({ $or: [{ slug: data.slug }, { slug: normalizedSlug }] });

  if (existing) {
    if (data.title) existing.title = data.title;
    if (data.author && data.author !== 'Unknown') existing.author = data.author;
    if (data.description && data.description.length > (existing.description?.length || 0)) {
      existing.description = data.description;
    }
    if (data.coverImage && (!existing.coverImage || existing.coverImage === '')) {
      existing.coverImage = data.coverImage;
    }
    if (data.categoryIds && data.categoryIds.length) existing.categories = data.categoryIds;
    existing.status = data.status || existing.status;
    existing.lastCrawledAt = new Date();
    existing.crawlSource = 'truyenfull';
    existing.crawlUrl = data.crawlUrl || existing.crawlUrl;
    await existing.save();
    return existing;
  }

  const story = await Story.create({
    title: data.title,
    slug: normalizedSlug,
    author: data.author || 'Unknown',
    description: data.description || '',
    coverImage: data.coverImage || '',
    categories: data.categoryIds || [],
    status: data.status || 'ongoing',
    crawlSource: 'truyenfull',
    crawlUrl: data.crawlUrl || '',
    lastCrawledAt: new Date(),
  });
  return story;
}

async function saveChapter(storyId, chapterData, content) {
  const existing = await Chapter.findOne({ storyId, chapterNumber: chapterData.number });

  let title = `Chương ${chapterData.number}`;
  if (content?.chapterTitle) title = content.chapterTitle;
  else if (chapterData.title) title = chapterData.title;

  if (existing) {
    // Only update if content is missing or very short
    if (content && (!existing.content || existing.content.length < 50 || existing.wordCount === 0)) {
      existing.content = content.html;
      existing.wordCount = content.wordCount;
      existing.title = title;
      await existing.save();
    }
    return existing;
  }

  const chapter = await Chapter.create({
    storyId,
    chapterNumber: chapterData.number,
    title,
    slug: `chuong-${chapterData.number}`,
    content: content?.html || '',
    wordCount: content?.wordCount || 0,
  });
  return chapter;
}

// ─── Process single story ───

async function processStory(slug, crawlLogId, maxChapters = 0) {
  const url = `${BASE_URL}/${slug}/`;
  log(`📖 Processing: ${slug}`);

  const html = await fetchPage(url);
  const data = parseStoryDetail(html, slug);

  if (!data.title || data.title === slug) {
    log(`  ⚠️ Could not parse title for ${slug}, skipping`);
    return null;
  }

  // Map genres to DB categories
  const categoryIds = [];
  for (const genre of data.genres) {
    const catSlug = GENRE_MAP[genre];
    if (catSlug) {
      const cat = await Category.findOne({ slug: catSlug });
      if (cat && !categoryIds.includes(cat._id)) categoryIds.push(cat._id);
    }
  }

  // Download cover
  let coverImage = '';
  if (data.coverUrl) {
    const coversDir = path.join(__dirname, 'public', 'covers');
    if (!fs.existsSync(coversDir)) fs.mkdirSync(coversDir, { recursive: true });

    const filename = slug + '.jpg';
    const filepath = path.join(coversDir, filename);

    if (fs.existsSync(filepath)) {
      coverImage = '/covers/' + filename;
    } else {
      const ok = await downloadImage(data.coverUrl, filepath);
      coverImage = ok ? '/covers/' + filename : data.coverUrl;
    }
  }

  // Save story
  const story = await saveStory({
    slug,
    title: data.title,
    author: data.author,
    description: data.description,
    coverImage,
    status: data.status,
    categoryIds,
    crawlUrl: url,
  });

  log(`  📚 ${data.title} by ${data.author} — ${data.status} — genres: ${data.genres.join(', ')}`);
  log(`  ✅ Story saved (id: ${story._id})`);

  // Update CrawlLog progress
  if (crawlLogId) {
    await CrawlLog.findByIdAndUpdate(crawlLogId, {
      $inc: { storiesProcessed: 1 },
      activeProgress: { currentStory: slug, currentStoryTitle: data.title },
    });
  }

  // Discover chapters from page 1
  const { chapters: firstPageChapters, maxPage } = parseChapterList(html, slug);
  let allChapters = [...firstPageChapters];

  // Fetch additional chapter list pages if needed
  // When maxChapters is set, only fetch enough pages to get that many chapters
  const needAllPages = maxChapters === 0 || maxChapters > allChapters.length;
  if (maxPage > 1 && needAllPages) {
    const pagesToFetch = maxChapters > 0
      ? Math.min(maxPage, Math.ceil(maxChapters / 50) + 1) // ~50 chapters per page
      : maxPage;
    log(`  📋 Chapter list has ${maxPage} pages, fetching ${pagesToFetch}...`);
    for (let p = 2; p <= pagesToFetch; p++) {
      try {
        const listUrl = `${BASE_URL}/${slug}/trang-${p}/`;
        const listHtml = await fetchPage(listUrl);
        const { chapters: pageChapters } = parseChapterList(listHtml, slug);
        for (const ch of pageChapters) {
          if (!allChapters.find(c => c.number === ch.number)) {
            allChapters.push(ch);
          }
        }
        if (p % 10 === 0) log(`  📋 Fetched chapter list page ${p}/${pagesToFetch} — ${allChapters.length} chapters`);
        // Stop early if we have enough chapters
        if (maxChapters > 0 && allChapters.length >= maxChapters) break;
        await sleep(DELAY_MS);
      } catch (err) {
        log(`  ⚠️ Chapter list page ${p} error: ${err.code || err.message.substring(0, 40)}`);
      }
    }
  }

  allChapters.sort((a, b) => a.number - b.number);
  log(`  📋 Total chapters discovered: ${allChapters.length}`);

  // Apply max chapters limit
  if (maxChapters > 0 && allChapters.length > maxChapters) {
    allChapters = allChapters.slice(0, maxChapters);
    log(`  ✂️ Limited to first ${maxChapters} chapters`);
  }

  // Save chapters with content
  let savedCount = 0, skipCount = 0, failCount = 0;

  for (let i = 0; i < allChapters.length; i++) {
    const ch = allChapters[i];
    try {
      // Check if chapter already has content
      const existing = await Chapter.findOne({ storyId: story._id, chapterNumber: ch.number });
      if (existing && existing.content && existing.content.length > 100 && existing.wordCount > 0) {
        skipCount++;
        continue;
      }

      // Fetch chapter content
      const chUrl = ch.url || `${BASE_URL}/${slug}/chuong-${ch.number}/`;
      const chHtml = await fetchPage(chUrl);
      const content = parseChapterContent(chHtml);

      if (content.html && content.wordCount > 10) {
        await saveChapter(story._id, ch, content);
        savedCount++;
      } else {
        failCount++;
        if (failCount <= 3) log(`  ⚠️ Ch ${ch.number}: empty content`);
      }
    } catch (err) {
      failCount++;
      if (failCount <= 5) log(`  ❌ Ch ${ch.number}: ${err.code || err.message.substring(0, 40)}`);
    }

    // Progress log every 50 chapters
    if ((i + 1) % 50 === 0) {
      log(`  📝 ${i + 1}/${allChapters.length} chapters processed (saved: ${savedCount}, skipped: ${skipCount}, failed: ${failCount})`);
    }
    await sleep(CHAPTER_DELAY_MS);
  }

  // Update chapter count
  story.chapterCount = await Chapter.countDocuments({ storyId: story._id });
  story.lastCrawledAt = new Date();
  await story.save();

  log(`  ✅ Done: ${data.title} — saved: ${savedCount}, skipped: ${skipCount}, failed: ${failCount}`);
  return story;
}

// ─── Fill content for existing stories with empty chapters ───

async function fillMissingContent(crawlLogId) {
  log('\n📚 === FILL CONTENT MODE ===');

  const stories = await Story.find({ crawlSource: 'truyenfull' }).lean();
  let totalFilled = 0;

  for (const story of stories) {
    const emptyChapters = await Chapter.find({
      storyId: story._id,
      $or: [
        { content: { $lt: ' ' } },
        { wordCount: 0 },
        { content: '' },
      ],
    }).lean();

    if (emptyChapters.length === 0) continue;

    log(`📖 ${story.title} — ${emptyChapters.length} chapters need content`);

    for (const ch of emptyChapters) {
      try {
        const chUrl = `${BASE_URL}/${story.slug}/chuong-${ch.chapterNumber}/`;
        const chHtml = await fetchPage(chUrl);
        const content = parseChapterContent(chHtml);

        if (content.html && content.wordCount > 10) {
          await Chapter.findByIdAndUpdate(ch._id, {
            content: content.html,
            wordCount: content.wordCount,
            title: content.chapterTitle || ch.title,
          });
          totalFilled++;
        }
      } catch (err) {
        log(`  ❌ Ch ${ch.chapterNumber}: ${err.code || err.message.substring(0, 40)}`);
      }
      await sleep(CHAPTER_DELAY_MS);
    }
  }

  log(`\n📚 Content filled: ${totalFilled} chapters`);
}

// ─── Main ───

async function main() {
  const args = process.argv.slice(2);
  const fillContentOnly = args.includes('--fill-content');
  const urlArg = args.indexOf('--url');
  const url = urlArg !== -1 ? args[urlArg + 1] : '';
  const pagesArg = args.indexOf('--pages');
  const maxPages = pagesArg !== -1 ? parseInt(args[pagesArg + 1]) : 30;
  const limitArg = args.indexOf('--limit');
  const storyLimit = limitArg !== -1 ? parseInt(args[limitArg + 1]) : 0; // 0 = no limit
  const maxChArg = args.indexOf('--max-chapters');
  const maxChaptersPerStory = maxChArg !== -1 ? parseInt(args[maxChArg + 1]) : 0; // 0 = no limit
  const slugsFileArg = args.indexOf('--slugs-file');
  const slugsFile = slugsFileArg !== -1 ? args[slugsFileArg + 1] : '';
  const workerArg = args.indexOf('--worker');
  const workerInfo = workerArg !== -1 ? args[workerArg + 1] : ''; // e.g. '1/3'

  await mongoose.connect(MONGODB_URI);
  log('✅ MongoDB connected');

  // Create CrawlLog
  let crawlLog = null;
  const logIdFromEnv = process.env.CRAWL_LOG_ID;
  if (logIdFromEnv) crawlLog = await CrawlLog.findById(logIdFromEnv);
  if (!crawlLog) {
    crawlLog = await CrawlLog.create({
      source: 'truyenfull',
      status: 'running',
      mode: fillContentOnly ? 'fill-content' : 'update',
      triggeredBy: logIdFromEnv ? 'manual' : 'cron',
      startedAt: new Date(),
      storiesProcessed: 0,
      storiesNew: 0,
      chaptersSaved: 0,
      errorCount: 0,
      errorDetails: [],
      logText: '',
    });
  }
  const crawlLogId = crawlLog._id;

  try {
    if (url) {
      // ─── URL MODE: Crawl a specific URL (story page or list page) ───
      log(`🔗 === URL MODE ===`);
      log(`📋 URL: ${url}`);

      // Parse the URL to extract slugs
      const parsedUrl = new URL(url);
      const pathParts = parsedUrl.pathname.replace(/^\/+|\/+$/g, '').split('/');
      const discoveredSlugs = [];

      // Check if it's a list/collection page
      const isListPage = pathParts.some(p => ['danh-sach', 'the-loai', 'truyen-hot', 'truyen-moi', 'truyen-full', 'hoan-thanh'].includes(p));

      if (isListPage) {
        // Collection/list page — discover slugs from this page and sub-pages
        log('📋 Detected collection/list page — discovering slugs...');
        const html = await fetchPage(url);
        const $ = cheerio.load(html);
        let found = 0;
        $('a').each((i, el) => {
          const href = $(el).attr('href') || '';
          const match = href.match(/truyenfull\.today\/([^\/]+)\/?$/);
          if (match) {
            const slug = match[1];
            if (slug.length > 3 && !EXCLUDE_SLUGS.has(slug) && !/^(trang|page|chuong|chap)/.test(slug)) {
              if (!discoveredSlugs.includes(slug)) {
                discoveredSlugs.push(slug);
                found++;
              }
            }
          }
        });

        // Also scan pagination pages (up to 10)
        const maxListPages = 10;
        for (let p = 2; p <= maxListPages; p++) {
          const pageUrl = url.replace(/\/+$/, '') + (url.endsWith('/') ? `trang-${p}/` : `/trang-${p}/`);
          try {
            const pageHtml = await fetchPage(pageUrl);
            const $p = cheerio.load(pageHtml);
            let pageFound = 0;
            $('a').each((i, el) => {
              const href = $(el).attr('href') || '';
              const match = href.match(/truyenfull\.today\/([^\/]+)\/?$/);
              if (match) {
                const slug = match[1];
                if (slug.length > 3 && !EXCLUDE_SLUGS.has(slug) && !/^(trang|page|chuong|chap)/.test(slug)) {
                  if (!discoveredSlugs.includes(slug)) {
                    discoveredSlugs.push(slug);
                    pageFound++;
                  }
                }
              }
            });
            if (pageFound === 0) break;
            log(`  📄 Page ${p}: +${pageFound} slugs (total: ${discoveredSlugs.length})`);
            await sleep(DELAY_MS);
          } catch (e) {
            break; // No more pages
          }
        }

        log(`📋 Discovered ${discoveredSlugs.length} story slugs from list page`);
      } else {
        // Single story page — extract slug from URL
        const slug = pathParts[0] || pathParts[pathParts.length - 1];
        if (slug && slug.length > 2) {
          discoveredSlugs.push(slug);
          log(`📋 Single story URL — slug: ${slug}`);
        } else {
          log('❌ Could not extract story slug from URL');
        }
      }

      // Filter out existing stories
      const existingSlugs = new Set((await Story.find({}, 'slug').lean()).map(s => s.slug));
      let newSlugs = discoveredSlugs.filter(s => {
        const norm = normalizeSlug(s);
        return !existingSlugs.has(s) && !existingSlugs.has(norm);
      });
      log(`📋 New stories to crawl: ${newSlugs.length} (existing: ${existingSlugs.size})`);

      if (newSlugs.length === 0) {
        log('✅ All stories already in database!');
      } else {
        let totalProcessed = 0, totalErrors = 0;
        for (const slug of newSlugs) {
          try {
            const story = await processStory(slug, crawlLogId, maxChaptersPerStory);
            if (story) {
              totalProcessed++;
              await CrawlLog.findByIdAndUpdate(crawlLogId, { $inc: { storiesNew: 1 } });
            }
          } catch (err) {
            totalErrors++;
            log(`❌ Error processing ${slug}: ${err.message}`);
            await CrawlLog.findByIdAndUpdate(crawlLogId, {
              $inc: { errorCount: 1 },
              $push: { errorDetails: { $each: [err.message.substring(0, 200)], $slice: -20 } },
            });
          }
          await sleep(DELAY_MS);
        }
        log(`\n📊 URL Crawl complete — Processed: ${totalProcessed}, Errors: ${totalErrors}`);
      }

    } else if (fillContentOnly) {
      await fillMissingContent(crawlLogId);
    } else {
      // Get slugs — from file or discover
      let allSlugs;
      if (slugsFile) {
        allSlugs = fs.readFileSync(slugsFile, 'utf8').trim().split('\n').map(s => s.trim()).filter(Boolean);
        log(`📋 Loaded ${allSlugs.length} slugs from ${slugsFile}`);
      } else {
        log('🔍 === DISCOVERY PHASE ===');
        allSlugs = await discoverSlugs(maxPages);
        log(`📋 Discovered ${allSlugs.length} unique slugs from truyenfull`);
        // Save slugs to file for reuse
        fs.writeFileSync('/tmp/crawl-slugs.txt', allSlugs.join('\n'));
        log('📋 Saved slugs to /tmp/crawl-slugs.txt');
      }

      // Filter: only new stories not in DB
      const existingSlugs = new Set((await Story.find({}, 'slug').lean()).map(s => s.slug));
      let newSlugs = allSlugs.filter(s => {
        const norm = normalizeSlug(s);
        return !existingSlugs.has(s) && !existingSlugs.has(norm);
      });
      log(`📋 New stories to crawl: ${newSlugs.length} (existing: ${existingSlugs.size})`);

      // Worker partitioning: --worker 1/3 means this is worker 1 of 3
      if (workerInfo) {
        const [workerNum, totalWorkers] = workerInfo.split('/').map(Number);
        const chunkSize = Math.ceil(newSlugs.length / totalWorkers);
        const startIdx = (workerNum - 1) * chunkSize;
        newSlugs = newSlugs.slice(startIdx, startIdx + chunkSize);
        log(`📋 Worker ${workerNum}/${totalWorkers}: processing ${newSlugs.length} stories (slugs ${startIdx}-${startIdx + newSlugs.length - 1})`);
      }

      if (storyLimit > 0 && newSlugs.length > storyLimit) {
        newSlugs = newSlugs.slice(0, storyLimit);
        log(`📋 Limited to first ${storyLimit} stories`);
      }

      if (newSlugs.length === 0) {
        log('✅ No new stories to crawl!');
      } else {
        // Process each new story
        let totalProcessed = 0, totalErrors = 0;

        for (const slug of newSlugs) {
          try {
            const story = await processStory(slug, crawlLogId, maxChaptersPerStory);
            if (story) {
              totalProcessed++;
              await CrawlLog.findByIdAndUpdate(crawlLogId, { $inc: { storiesNew: 1 } });
            }
          } catch (err) {
            totalErrors++;
            log(`❌ Error processing ${slug}: ${err.message}`);
            await CrawlLog.findByIdAndUpdate(crawlLogId, {
              $inc: { errorCount: 1 },
              $push: { errorDetails: { $each: [err.message.substring(0, 200)], $slice: -20 } },
            });
          }
          await sleep(DELAY_MS);
        }

        log(`\n📊 Processed: ${totalProcessed}, Errors: ${totalErrors}`);
      }

      // Fill covers for stories missing them
      const noCover = await Story.find({ $or: [{ coverImage: '' }, { coverImage: null }] }).lean();
      if (noCover.length > 0) {
        log(`\n🖼️ === FILL COVERS (${noCover.length} stories) ===`);
        const coversDir = path.join(__dirname, 'public', 'covers');
        if (!fs.existsSync(coversDir)) fs.mkdirSync(coversDir, { recursive: true });

        let coverFilled = 0;
        for (const s of noCover) {
          try {
            const sUrl = `${BASE_URL}/${s.slug}/`;
            const sHtml = await fetchPage(sUrl);
            const $ = cheerio.load(sHtml);
            let coverUrl = $('meta[property="og:image"]').attr('content') || '';
            if (coverUrl.includes('logo') || coverUrl.includes('favicon')) coverUrl = '';

            if (coverUrl) {
              const filename = s.slug + '.jpg';
              const filepath = path.join(coversDir, filename);
              const ok = await downloadImage(coverUrl, filepath);
              await Story.findByIdAndUpdate(s._id, { coverImage: ok ? '/covers/' + filename : coverUrl });
              coverFilled++;
              log(`  ✅ ${s.title}`);
            }
          } catch (err) {
            log(`  ❌ ${s.slug}: ${err.code || err.message.substring(0, 40)}`);
          }
          await sleep(DELAY_MS);
        }
        log(`🖼️ Covers filled: ${coverFilled}`);
      }
    }

    // Final stats
    const finalStories = await Story.countDocuments({});
    const finalChapters = await Chapter.countDocuments({});
    const withContent = await Chapter.countDocuments({ wordCount: { $gt: 0 } });
    const withCover = await Story.countDocuments({ coverImage: { $ne: '' } });
    const fromTruyenfull = await Story.countDocuments({ crawlSource: 'truyenfull' });

    log('\n========== CRAWL COMPLETE ==========');
    log(`Stories: ${finalStories} total | ${fromTruyenfull} from truyenfull | ${withCover} with cover`);
    log(`Chapters: ${finalChapters} total | ${withContent} with content`);
    log('====================================');

    // Update CrawlLog
    const completedAt = new Date();
    const durationSec = Math.round((completedAt - crawlLog.startedAt) / 1000);

    await CrawlLog.findByIdAndUpdate(crawlLogId, {
      status: 'completed',
      completedAt,
      durationSec,
      chaptersSaved: await Chapter.countDocuments({}) - finalChapters, // approximate
      logText: logBuffer.slice(-50000),
      activeProgress: null,
    });

  } catch (err) {
    log(`FATAL ERROR: ${err.message}`);
    await CrawlLog.findByIdAndUpdate(crawlLogId, {
      status: 'failed',
      completedAt: new Date(),
      errorDetails: [err.message.substring(0, 500)],
      logText: logBuffer.slice(-50000),
      activeProgress: null,
    });
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('UNCAUGHT:', err);
  process.exit(1);
});