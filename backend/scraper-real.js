#!/usr/bin/env node
/**
 * scraper-real.js — Axios + Cheerio scraper cho mtruyenhay.com
 * Crawl story metadata + chapter content thật từ mtruyenhay.com
 * Không cần Chrome CDP — chạy ổn định qua cron
 * 
 * Usage:
 *   node scraper-real.js                    # Crawl tất cả stories từ homepage
 *   node scraper-real.js --story slug       # Crawl 1 story cụ thể
 *   node scraper-real.js --update          # Chỉ update chapters mới
 *   node scraper-real.js --category co-dai  # Crawl stories từ category cụ thể
 *   node scraper-real.js --fill-content    # Chỉ fill content cho chapters thiếu
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const CrawlLog = require('./models/CrawlLog');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://mtruyenhay.com';
const DELAY_MS = 1500; // Delay giữa requests (1.5s)

// Reusable HTTPS agent with keepAlive for stable connections
const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });

// Category mapping: mtruyenhay.com genre name → our DB category
const CATEGORY_MAP = {
  'ngôn tình': '6a0d6d162c17c553a4ad50eb',
  'ngon tinh': '6a0d6d162c17c553a4ad50eb',
  'tiểu thuyết': '6a0d6d162c17c553a4ad50ed',
  'tieu thuyet': '6a0d6d162c17c553a4ad50ed',
  'truyện teen': '6a0d6d162c17c553a4ad50ef',
  'truyen teen': '6a0d6d162c17c553a4ad50ef',
  'đô thị': '6a0d6d162c17c553a4ad50f1',
  'do thi': '6a0d6d162c17c553a4ad50f1',
  'hien dai': '6a0d6d162c17c553a4ad50f1',
  'hiện đại': '6a0d6d162c17c553a4ad50f1',
  'khoa huyễn': '6a0d6d162c17c553a4ad50f3',
  'khoa huyen': '6a0d6d162c17c553a4ad50f3',
  'huyền huyễn': '6a0d6d162c17c553a4ad50f5',
  'huyen huyen': '6a0d6d162c17c553a4ad50f5',
  'võ hiệp': '6a0d6d162c17c553a4ad50f7',
  'vo hiep': '6a0d6d162c17c553a4ad50f7',
  'lịch sử': '6a0d6d162c17c553a4ad50f9',
  'lich su': '6a0d6d162c17c553a4ad50f9',
  'quân sự': '6a0d6d162c17c553a4ad50fb',
  'quan su': '6a0d6d162c17c553a4ad50fb',
  'trinh thám': '6a0d6d162c17c553a4ad50fd',
  'trinh tham': '6a0d6d162c17c553a4ad50fd',
  'kinh dị': '6a0d6d162c17c553a4ad50ff',
  'kinh di': '6a0d6d162c17c553a4ad50ff',
  'cổ đại': '6a0d6d162c17c553a4ad5101',
  'co dai': '6a0d6d162c17c553a4ad5101',
  'xuyên không': '6a0d6d162c17c553a4ad5103',
  'xuyen khong': '6a0d6d162c17c553a4ad5103',
  'đồng nhân': '6a0d6d162c17c553a4ad5105',
  'dong nhan': '6a0d6d162c17c553a4ad5105',
};

// ─── Helpers ────────────────────────────────────────────

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function log(msg) {
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  console.log(`[${ts}] ${msg}`);
}

/**
 * Fetch URL using axios with keepAlive agent
 * Retries up to 3 times on failure
 */
async function fetchPage(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const r = await axios.get(url, {
        timeout: 60000,
        httpsAgent,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
        },
      });
      if (r.data && r.data.length > 200) return r.data;
    } catch (e) {
      if (attempt < retries) {
        log(`  ⏳ Retry ${attempt}/${retries} for ${url.substring(url.lastIndexOf('/'))}`);
        await sleep(3000 * attempt); // Exponential backoff
      }
    }
  }
  return null;
}

// ─── Discovery ──────────────────────────────────────────

/**
 * Discover story slugs from a specific category page
 */
async function discoverCategoryStories(catSlug) {
  const slugs = new Set();
  log(`📂 Đang khám phá category: ${catSlug}...`);
  
  for (let page = 1; page <= 20; page++) {
    // Page 1 = no /page/N/, page 2+ = /page/N/
    const url = page === 1
      ? `${BASE_URL}/the-loai/${catSlug}/`
      : `${BASE_URL}/the-loai/${catSlug}/page/${page}/`;
    const html = await fetchPage(url);
    if (!html) break;
    const $ = cheerio.load(html);
    let found = 0;
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const m = href.match(/\/truyen\/([^/]+)\/?$/);
      if (m && !slugs.has(m[1])) {
        slugs.add(m[1]);
        found++;
      }
    });
    log(`  ${catSlug} page ${page}: +${found} new (total: ${slugs.size})`);
    if (found === 0) break;
    await sleep(DELAY_MS);
  }
  
  return [...slugs];
}

/**
 * Discover story slugs from homepage + category pages
 */
async function discoverStories() {
  const slugs = new Set();
  
  // 1. Homepage
  log('🔍 Đang khám phá homepage...');
  const homepage = await fetchPage(BASE_URL);
  if (homepage) {
    const $ = cheerio.load(homepage);
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const m = href.match(/\/truyen\/([^/]+)\/?$/);
      if (m) slugs.add(m[1]);
    });
    log(`  Homepage: ${slugs.size} stories`);
  }
  
  // 2. Category pages (the-loai)
  const genreSlugs = ['co-dai', 'ngon-tinh', 'hien-dai', 'kinh-di', 'huyen-huyen', 'khoa-huyen', 'vo-hiep', 'trinh-tham', 'xuyen-khong', 'do-thi', 'lich-su'];
  for (const catSlug of genreSlugs) {
    log(`🔍 Đang khám phá category: ${catSlug}...`);
    for (let page = 1; page <= 20; page++) {
      const url = page === 1
        ? `${BASE_URL}/the-loai/${catSlug}/`
        : `${BASE_URL}/the-loai/${catSlug}/page/${page}/`;
      const html = await fetchPage(url);
      if (!html) break;
      const $ = cheerio.load(html);
      let found = 0;
      $('a').each((i, el) => {
        const href = $(el).attr('href') || '';
        const m = href.match(/\/truyen\/([^/]+)\/?$/);
        if (m && !slugs.has(m[1])) {
          slugs.add(m[1]);
          found++;
        }
      });
      log(`  ${catSlug} page ${page}: +${found} new (total: ${slugs.size})`);
      if (found === 0) break;
      await sleep(DELAY_MS);
    }
  }

  // 3. Paginate homepage
  for (let page = 2; page <= 10; page++) {
    log(`🔍 Homepage page ${page}...`);
    const html = await fetchPage(`${BASE_URL}/page/${page}/`);
    if (!html) break;
    const $ = cheerio.load(html);
    let found = 0;
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const m = href.match(/\/truyen\/([^/]+)\/?$/);
      if (m && !slugs.has(m[1])) {
        slugs.add(m[1]);
        found++;
      }
    });
    if (found === 0) break;
    log(`  Homepage page ${page}: +${found} new (total: ${slugs.size})`);
    await sleep(DELAY_MS);
  }
  
  return [...slugs];
}

// ─── Story Metadata ─────────────────────────────────────

/**
 * Scrape story metadata from detail page
 */
function parseStoryDetail(html, slug) {
  const $ = cheerio.load(html);
  
  // Title
  let title = '';
  $('h2, h1, h3').each((i, el) => {
    const t = $(el).text().trim();
    if (!title && t.length > 2 && t.length < 200 && !t.includes('Mê Truyện')) {
      title = t;
    }
  });
  // Fallback from page title
  if (!title) {
    const titleTag = $('title').text();
    title = titleTag.replace(/\s*[–-]\s*Mê Truyện Hay\s*$/, '').trim();
  }
  
  // Author
  let author = '';
  $('.manga-author a').each((i, el) => {
    const t = $(el).text().trim();
    if (t && !t.includes('Tác giả')) author = t;
  });
  if (!author) {
    // Try alternate: .summary-content .manga-data, .author-content
    $('.author-content a, [class*=author] a').each((i, el) => {
      const t = $(el).text().trim();
      if (t && t.length > 1 && t.length < 100 && !t.includes('Tên') && !t.includes('comment')) author = t;
    });
  }
  
  // Description
  let description = '';
  const excerptEl = $('.manga-excerpt, .excerpt-content');
  if (excerptEl.length) {
    description = excerptEl.first().text().trim();
    // Remove "Giới Thiệu" prefix from description
    description = description.replace(/^Giới\s*Thiệu[\s\n\r]+/i, '').trim();
  }
  
  // Cover image
  let coverImage = '';
  $('img').each((i, el) => {
    const src = $(el).attr('src') || '';
    if (src.includes('wp-content/uploads') && !src.includes('avatar') && !src.includes('logo')) {
      if (!coverImage || src.includes(slug)) coverImage = src;
    }
  });
  
  // Categories/genres
  const genres = [];
  $('a[href*="the-loai"], .genres-content a').each((i, el) => {
    const name = $(el).text().trim();
    const href = $(el).attr('href') || '';
    if (name && (href.includes('the-loai') || href.includes('tag-truyen'))) {
      genres.push(name);
    }
  });
  
  // Map genres to our category IDs (deduplicate)
  const categoryIds = [];
  const seenCats = new Set();
  for (const genre of genres) {
    const key = genre.toLowerCase().trim();
    if (CATEGORY_MAP[key] && !seenCats.has(CATEGORY_MAP[key])) {
      categoryIds.push(CATEGORY_MAP[key]);
      seenCats.add(CATEGORY_MAP[key]);
    }
  }
  // Default category if none matched
  if (categoryIds.length === 0) {
    categoryIds.push(CATEGORY_MAP['ngôn tình']); // Default to Ngôn Tình
  }
  
  // Status
  let status = 'ongoing';
  const statusText = html.match(/Ongoing|Đang\s*Cập\s*Nhật|Hoàn\s*Thành|Completed/i);
  if (statusText && (statusText[0].includes('Hoàn') || statusText[0].includes('Completed'))) {
    status = 'completed';
  }
  
  // Chapter count
  let chapterCount = 0;
  const chapMatch = html.match(/(\d+)\s*Chương/i);
  if (chapMatch) chapterCount = parseInt(chapMatch[1]);
  
  return { title, author, description, coverImage, categoryIds, status, chapterCount, slug };
}

// ─── Chapter Content ────────────────────────────────────

/**
 * Scrape chapter content from reading page
 */
function parseChapterContent(html) {
  const $ = cheerio.load(html);
  const readingContent = $('.reading-content');
  
  if (readingContent.length === 0) return null;
  
  // Extract chapter title BEFORE removing h3.chapter-name
  const chapterTitle = readingContent.find('h3.chapter-name').text().trim();
  
  // Remove unwanted elements before extracting
  readingContent.find('input').remove();
  readingContent.find('h3.chapter-name').remove();
  readingContent.find('.mdp-stellar-box').remove();
  readingContent.find('.mdp-stellar, .mdp-stellar-your-rating').remove();
  readingContent.find('.star-rating, .stars-rated').remove();
  readingContent.find('.chapter-toolbar, #text-chapter-toolbar').remove();
  readingContent.find('script, style').remove();
  // Remove HTML comments
  readingContent.contents().filter(function() { return this.type === 'comment'; }).remove();
  
  // Get clean HTML content
  const htmlContent = readingContent.html() || '';
  const textContent = readingContent.text().trim();
  
  if (textContent.length < 50) return null;
  
  // Calculate word count (strip HTML)
  const plainText = textContent.replace(/\s+/g, ' ');
  const wordCount = plainText.length;
  
  return { html: htmlContent, text: plainText, wordCount, chapterTitle: chapterTitle || null };
}

/**
 * Get chapter list for a story by probing chapter URLs
 * Since chapters load via AJAX, we probe chuong-1, chuong-2, etc.
 */
async function discoverChapters(slug, expectedCount) {
  const chapters = [];
  const maxChapters = Math.min(expectedCount || 500, 500);
  
  // First try to get from the story detail page (has first + last links)
  const detailHtml = await fetchPage(`${BASE_URL}/truyen/${slug}/`);
  if (detailHtml) {
    const $ = cheerio.load(detailHtml);
    // Get all chapter links present in HTML
    const seen = new Set();
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const m = href.match(/\/truyen\/[^/]+\/(chuong-(\d+)|ngoai-truyen)\/?$/);
      if (m && !seen.has(m[1])) {
        seen.add(m[1]);
        chapters.push({ slug: m[1], number: m[2] ? parseInt(m[2]) : chapters.length + 1, href });
      }
    });
  }
  
  // If we got first+last from page, probe between them
  if (chapters.length >= 2) {
    const firstNum = chapters[0].number;
    const lastNum = chapters[chapters.length - 1].number;
    
    if (lastNum > firstNum && lastNum <= maxChapters) {
      // We have first and last, fill in between
      for (let n = firstNum; n <= lastNum; n++) {
        const chSlug = `chuong-${n}`;
        if (!chapters.find(c => c.slug === chSlug)) {
          chapters.push({ slug: chSlug, number: n, href: `${BASE_URL}/truyen/${slug}/${chSlug}/` });
        }
      }
    }
  }
  
  // If still not enough, probe from 1 until 404
  if (chapters.length < (expectedCount || 2)) {
    const startFrom = chapters.length > 0 ? Math.max(...chapters.map(c => c.number)) + 1 : 1;
    for (let n = startFrom; n <= maxChapters; n++) {
      const chSlug = `chuong-${n}`;
      if (chapters.find(c => c.slug === chSlug)) continue;
      
      const url = `${BASE_URL}/truyen/${slug}/${chSlug}/`;
      const html = await fetchPage(url);
      if (!html) break;
      
      const $ = cheerio.load(html);
      const content = $('.reading-content').text().trim();
      if (content.length < 20) break; // No content = chapter doesn't exist
      
      chapters.push({ slug: chSlug, number: n, href: url });
      
      if (n % 10 === 0) log(`    Probed chapter ${n}...`);
      await sleep(DELAY_MS);
    }
  }
  
  // Sort by chapter number
  chapters.sort((a, b) => a.number - b.number);
  
  // Check for "ngoai-truyen" (side stories)
  const ngoaiUrl = `${BASE_URL}/truyen/${slug}/ngoai-truyen/`;
  const ngoaiHtml = await fetchPage(ngoaiUrl);
  if (ngoaiHtml) {
    const $ = cheerio.load(ngoaiHtml);
    const content = $('.reading-content').text().trim();
    if (content.length > 50) {
      chapters.push({ slug: 'ngoai-truyen', number: chapters.length + 1, href: ngoaiUrl, isSideStory: true });
    }
  }
  
  return chapters;
}

// ─── Main Logic ─────────────────────────────────────────

/**
 * Save or update a story in DB
 */
async function saveStory(data) {
  const existing = await Story.findOne({ slug: data.slug });
  
  if (existing) {
    // Update existing
    if (data.title) existing.title = data.title;
    if (data.author) existing.author = data.author;
    if (data.description) existing.description = data.description;
    if (data.coverImage) existing.coverImage = data.coverImage;
    if (data.categoryIds && data.categoryIds.length) existing.categories = data.categoryIds;
    existing.status = data.status || existing.status;
    existing.lastCrawledAt = new Date();
    existing.crawlSource = data.crawlSource || 'mtruyenhay';
    existing.crawlUrl = data.crawlUrl || existing.crawlUrl;
    await existing.save();
    return existing;
  }
  
  // Create new
  const story = await Story.create({
    title: data.title,
    slug: data.slug,
    author: data.author || 'Unknown',
    description: data.description || '',
    coverImage: data.coverImage || '',
    categories: data.categoryIds || [],
    status: data.status || 'ongoing',
    crawlSource: data.crawlSource || 'mtruyenhay',
    crawlUrl: data.crawlUrl || '',
    lastCrawledAt: new Date(),
  });
  return story;
}

/**
 * Save or update a chapter in DB
 */
async function saveChapter(storyId, chapterData, content) {
  const existing = await Chapter.findOne({ storyId, chapterNumber: chapterData.number });
  
  // Build title: include real chapter name if available
  let title = chapterData.isSideStory ? 'Ngoại truyện' : `Chương ${chapterData.number}`;
  if (content?.chapterTitle) {
    title = title + ' - ' + content.chapterTitle;
  }
  
  if (existing) {
    // Update content if missing or if forced
    if (content && (existing.content.length < 50 || existing.wordCount === 0)) {
      existing.content = content.html;
      existing.wordCount = content.wordCount;
      existing.title = title;
      await existing.save();
    }
    return existing;
  }
  
  // Create new
  const chapter = await Chapter.create({
    storyId,
    title,
    slug: chapterData.slug,
    chapterNumber: chapterData.number,
    content: content ? content.html : '',
    wordCount: content ? content.wordCount : 0,
  });
  return chapter;
}

/**
 * Process a single story: scrape metadata + all chapters
 */
async function processStory(slug, opts = {}) {
  log(`📖 Processing: ${slug}`);
  
  // 1. Scrape story detail page
  const detailHtml = await fetchPage(`${BASE_URL}/truyen/${slug}/`);
  if (!detailHtml) {
    log(`  ❌ Cannot fetch story page: ${slug}`);
    return null;
  }
  
  const storyData = parseStoryDetail(detailHtml, slug);
  if (!storyData.title) {
    log(`  ❌ Cannot parse title for: ${slug}`);
    return null;
  }
  
  log(`  📚 ${storyData.title} by ${storyData.author} — ${storyData.chapterCount} chapters — ${storyData.status}`);
  
  // 2. Save story to DB
  const story = await saveStory(storyData);
  log(`  ✅ Story saved: ${story.title} (id: ${story._id})`);
  
  // 3. Discover chapters
  if (opts.fillContentOnly) {
    // Only fill content for existing chapters with missing content
    const emptyChapters = await Chapter.find({ storyId: story._id, $or: [{ content: { $lt: ' ' } }, { wordCount: 0 }] });
    log(`  📝 ${emptyChapters.length} chapters need content`);
    
    for (const ch of emptyChapters) {
      const url = `${BASE_URL}/truyen/${slug}/${ch.slug}/`;
      const chHtml = await fetchPage(url);
      if (!chHtml) { log(`    ⚠️ ${ch.title}: fetch failed`); continue; }
      
      const content = parseChapterContent(chHtml);
      if (content) {
        ch.content = content.html;
        ch.wordCount = content.wordCount;
        if (content.chapterTitle && ch.title === 'Chương ' + ch.chapterNumber) {
          ch.title = ch.title + ' - ' + content.chapterTitle;
        }
        await ch.save();
        log(`    ✅ ${ch.title}: ${content.wordCount} chars`);
      } else {
        log(`    ⚠️ ${ch.title}: no content found`);
      }
      await sleep(DELAY_MS);
    }
    
    return story;
  }
  
  const chapters = await discoverChapters(slug, storyData.chapterCount);
  log(`  📋 Found ${chapters.length} chapters`);
  
  // 4. Update chapterCount on story
  story.chapterCount = chapters.length;
  
  // 5. Save each chapter with content
  let saved = 0, failed = 0;
  for (const chData of chapters) {
    // Check if chapter already has content
    // Check if chapter already has REAL content (not template)
    const existing = await Chapter.findOne({ storyId: story._id, chapterNumber: chData.number });
    if (existing && existing.content && existing.content.length > 50 && existing.wordCount > 0) {
      if (opts.updateOnly) continue; // Skip existing content in update mode
      saved++;
      continue;
    }
    
    // Fetch chapter page
    const chHtml = await fetchPage(chData.href);
    if (!chHtml) {
      failed++;
      log(`    ⚠️ ${chData.slug}: fetch failed`);
      await sleep(DELAY_MS);
      continue;
    }
    
    const content = parseChapterContent(chHtml);
    if (content) {
      await saveChapter(story._id, chData, content);
      saved++;
      if (saved % 10 === 0) log(`    📝 ${saved}/${chapters.length} chapters saved`);
    } else {
      failed++;
      log(`    ⚠️ ${chData.slug}: no content`);
    }
    
    await sleep(DELAY_MS);
  }
  
  // Update last chapter ref
  if (chapters.length > 0) {
    const lastCh = await Chapter.findOne({ storyId: story._id }).sort({ chapterNumber: -1 });
    if (lastCh) story.lastChapter = lastCh._id;
  }
  
  await story.save();
  log(`  ✅ Done: ${story.title} — ${saved} saved, ${failed} failed`);
  
  return story;
}

// ─── Entry Point ────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const mode = {
    singleStory: null,
    categoryOnly: null,
    updateOnly: args.includes('--update'),
    fillContentOnly: args.includes('--fill-content'),
  };
  
  // Check for --story slug
  const storyIdx = args.indexOf('--story');
  if (storyIdx !== -1 && args[storyIdx + 1]) {
    mode.singleStory = args[storyIdx + 1];
  }
  
  // Check for --category slug
  const catIdx = args.indexOf('--category');
  if (catIdx !== -1 && args[catIdx + 1]) {
    mode.categoryOnly = args[catIdx + 1];
  }
  
  // Determine mode string for CrawlLog
  const modeStr = mode.singleStory ? 'story' : mode.categoryOnly ? 'category' : mode.fillContentOnly ? 'fill-content' : mode.updateOnly ? 'update' : 'full';
  
  await mongoose.connect(MONGODB_URI);
  log('✅ MongoDB connected');
  
  // Create CrawlLog entry
  let crawlLog = null;
  const logIdFromEnv = process.env.CRAWL_LOG_ID;
  if (logIdFromEnv) {
    crawlLog = await CrawlLog.findById(logIdFromEnv);
  }
  if (!crawlLog) {
    crawlLog = await CrawlLog.create({
      source: 'mtruyenhay',
      status: 'running',
      mode: modeStr,
      triggeredBy: logIdFromEnv ? 'manual' : 'cron',
      startedAt: new Date(),
    });
  }
  const crawlLogId = crawlLog._id;
  // Capture logs for CrawlLog
  let logBuffer = '';
  const origLog = log;
  log = function(msg) {
    const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    const line = `[${ts}] ${msg}`;
    console.log(line);
    logBuffer += line + '\n';
    // Flush to DB periodically
    if (logBuffer.length > 5000) {
      CrawlLog.findByIdAndUpdate(crawlLogId, { $push: { logText: logBuffer } }).catch(() => {});
      logBuffer = '';
    }
  };
  
  let slugs = [];
  
  if (mode.singleStory) {
    slugs = [mode.singleStory];
  } else if (mode.categoryOnly) {
    log(`📂 Đang crawl category: ${mode.categoryOnly}`);
    slugs = await discoverCategoryStories(mode.categoryOnly);
    log(`📋 Found ${slugs.length} stories in ${mode.categoryOnly}`);
  } else if (mode.fillContentOnly) {
    // Find all stories with chapters missing content
    const stories = await Story.find({});
    for (const s of stories) {
      const emptyCount = await Chapter.countDocuments({ storyId: s._id, $or: [{ content: { $lt: ' ' } }, { wordCount: 0 }] });
      if (emptyCount > 0) slugs.push(s.slug);
    }
    log(`📋 ${slugs.length} stories need content fill`);
  } else {
    slugs = await discoverStories();
    log(`📋 Discovered ${slugs.length} stories`);
  }
  
  // Process each story
  let totalStories = 0, totalChapters = 0, errors = 0;
  
  for (const slug of slugs) {
    try {
      const story = await processStory(slug, mode);
      if (story) {
        totalStories++;
        totalChapters += story.chapterCount || 0;
      }
    } catch (err) {
      errors++;
      log(`❌ Error processing ${slug}: ${err.message}`);
    }
    await sleep(DELAY_MS);
  }
  
  // Final stats
  const finalStories = await Story.countDocuments({});
  const finalChapters = await Chapter.countDocuments({});
  const withContent = await Chapter.countDocuments({ wordCount: { $gt: 0 } });
  
  log('\n========== SCRAPE COMPLETE ==========');
  log(`Stories in DB: ${finalStories} | Chapters: ${finalChapters} | With content: ${withContent}`);
  log(`This run: ${totalStories} stories processed, ${errors} errors`);
  log('====================================\n');
  
  // Update CrawlLog
  const completedAt = new Date();
  const durationSec = Math.round((completedAt - crawlLog.startedAt) / 1000);
  logBuffer += '========== SCRAPE COMPLETE ==========\n';
  logBuffer += `Stories in DB: ${finalStories} | Chapters: ${finalChapters} | With content: ${withContent}\n`;
  logBuffer += `This run: ${totalStories} stories processed, ${errors} errors\n`;
  
  await CrawlLog.findByIdAndUpdate(crawlLogId, {
    status: errors > 0 ? 'completed' : 'completed',
    completedAt,
    durationSec,
    storiesProcessed: totalStories,
    storiesNew: 0, // We don't track new vs updated separately yet
    chaptersSaved: totalChapters,
    errors,
    logText: logBuffer.slice(-50000), // Keep last 50k chars
  });
  
  await mongoose.disconnect();
}

main().catch(async err => {
  console.error('FATAL:', err);
  // Update CrawlLog if exists
  try {
    await mongoose.connect(MONGODB_URI);
    const runningLogs = await CrawlLog.find({ status: 'running' });
    for (const cl of runningLogs) {
      cl.status = 'failed';
      cl.completedAt = new Date();
      cl.durationSec = Math.round((cl.completedAt - cl.startedAt) / 1000);
      cl.errorDetails = [err.message];
      await cl.save();
    }
    await mongoose.disconnect();
  } catch(e2) {}
  process.exit(1);
});