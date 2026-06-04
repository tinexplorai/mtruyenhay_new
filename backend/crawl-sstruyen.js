#!/usr/bin/env node
/**
 * crawl-sstruyen.js — Crawl stories from sstruyen.net into mtruyenhay DB
 * 
 * Features:
 *   - Dedup by normalized title (skip stories already in DB)
 *   - --metadata-only: only save story info, no chapter content (fast)
 *   - --limit N: crawl max N new stories per run
 *   - --update: fetch chapter content for existing sstruyen stories
 *   - --story SLUG: crawl specific story
 *   - --fill-content: fill missing chapter content
 *
 * Cron modes:
 *   Every 6h: --limit 10 --metadata-only  (add new stories quickly)
 *   Daily: --update --limit 20             (fetch chapters for existing stories)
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
const BASE_URL = 'https://sstruyen.net';
const DELAY_MS = 2000; // Increased delay between stories
const CHAPTER_DELAY_MS = 500; // Increased delay between chapter batches
const MAX_CHAPTERS_PER_RUN = 2000; // max chapters to fetch per story per run
const MAX_CHAPTER_LIST_PAGES = 50; // max chapter list pages to scan per story

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
};

const GENRE_MAP = {
  'tien-hiep': 'tien-hiep', 'kiem-hiep': 'kiem-hiep', 'ngon-tinh': 'ngon-tinh',
  'do-thi': 'do-thi', 'huyen-huyen': 'huyen-huyen', 'khoa-huyen': 'khoa-huyen',
  'di-gioi': 'di-gioi', 'di-nang': 'khac', 'xuyen-khong': 'xuyen-khong',
  'trong-sinh': 'trong-sinh', 'co-dai': 'co-dai', 'dam-my': 'khac',
  'dien-van': 'ngon-tinh', 'doan-van': 'khac', 'dong-phuong': 'dong-nhan',
  'gia-dau': 'ngon-tinh', 'hai-huoc': 'khac', 'he-thong': 'khac',
  'hien-dai': 'do-thi', 'huyen-nhuyen': 'huyen-huyen', 'khac': 'khac',
  'lich-su': 'lich-su', 'light-novel': 'tieu-thuyet', 'linh-di': 'kinh-di',
  'mat-the': 'khoa-huyen', 'nguoc': 'ngon-tinh', 'nu-cuong': 'ngon-tinh',
  'nu-phu': 'ngon-tinh', 'phuong-tay': 'khac', 'quan-su': 'quan-su',
  'quan-truong': 'lich-su', 'sac': 'ngon-tinh', 'truyen-sac': 'ngon-tinh',
  'sung': 'ngon-tinh', 'tham-hiem': 'khac', 'trinh-tham': 'trinh-tham',
  'truyen-teen': 'truyen-teen', 'vong-du': 'khac', 'xuyen-nhanh': 'xuyen-khong',
  'bach-hop': 'khac', 'cung-dau': 'ngon-tinh', 'kinh-di': 'kinh-di',
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let stats = { storiesProcessed: 0, storiesNew: 0, storiesSkipped: 0, chaptersSaved: 0, errors: 0, errorDetails: [] };

function log(msg) {
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  console.log(`[${ts}] ${msg}`);
}

async function fetchPage(url, retries = 3, signal = null) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await axios.get(url, { httpsAgent, headers, timeout: 25000, maxRedirects: 5, signal });
      return res.data;
    } catch (err) {
      if (i === retries - 1) throw err;
      await sleep(2000);
    }
  }
}

// ─── Normalize title for dedup ───
function normalizeTitle(title) {
  return title.toLowerCase()
    .replace(/[đð]/g, 'd')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── Load ALL existing story titles for dedup ───
async function loadExistingTitles() {
  const stories = await Story.find({}, 'title slug crawlUrl');
  const titleSet = new Set();
  const urlSet = new Set();
  for (const s of stories) {
    titleSet.add(normalizeTitle(s.title));
    if (s.crawlUrl) urlSet.add(s.crawlUrl);
  }
  log(`📚 Dedup: ${titleSet.size} titles, ${urlSet.size} URLs`);
  return { titleSet, urlSet };
}

// ─── Discover story slugs ───
async function discoverStorySlugs(maxPages = 0) {
  const slugs = [];
  const seen = new Set();
  let page = 1;

  log('🔍 Discovering stories from sstruyen.net...');

  while (true) {
    if (maxPages && page > maxPages) break;

    const url = `${BASE_URL}/truyen?page=${page}`;
    try {
      const html = await fetchPage(url);
      const $ = cheerio.load(html);

      const pageSlugs = [];
      $('a[href*="/truyen/"]').each(function () {
        const href = $(this).attr('href') || '';
        const match = href.match(/\/truyen\/([^/]+)$/);
        if (match && match[1] && !match[1].includes('page') && !seen.has(match[1])) {
          seen.add(match[1]);
          pageSlugs.push(match[1]);
        }
      });

      if (pageSlugs.length === 0) break;
      slugs.push(...pageSlugs);
      log(`  📄 Page ${page}: +${pageSlugs.length} (total: ${slugs.length})`);
      page++;
      await sleep(DELAY_MS);
    } catch (err) {
      log(`  ❌ Page ${page}: ${err.message}`);
      break;
    }
  }

  log(`✅ Discovered ${slugs.size || slugs.length} slugs`);
  return slugs;
}

// ─── Parse story page ───
function parseStoryPage(html, slug) {
  const $ = cheerio.load(html);
  const data = { slug, sourceUrl: `${BASE_URL}/truyen/${slug}` };

  const jsonLd = $('script[type="application/ld+json"]').html();
  if (jsonLd) {
    try {
      const ld = JSON.parse(jsonLd);
      data.title = ld.name || '';
      data.description = ld.description || '';
      data.coverImage = ld.image || '';
      data.author = (ld.author && ld.author[0] && ld.author[0].name) || '';
      if (ld.genre) data.genres = ld.genre;
    } catch {}
  }

  if (!data.title) data.title = $('h1').first().text().trim();
  if (!data.author) {
    $('a[href*="/tac-gia/"]').each(function () { data.author = $(this).text().trim(); return false; });
  }
  if (!data.description) data.description = $('.truyen-info-content, .gioi-thieu').text().trim();
  if (!data.coverImage) {
    const img = $('.truyen-info img, .story-cover img').first();
    data.coverImage = img.attr('src') || '';
  }

  // Status
  data.status = 'ongoing';
  if ($('.truyen-info, .story-info').text().includes('Hoàn thành') || $('body').text().includes('Hoàn thành')) {
    data.status = 'completed';
  }

  // Genres fallback
  if (!data.genres) {
    data.genres = [];
    $('a[href*="/the-loai/"]').each(function () {
      const name = $(this).text().trim();
      if (name) data.genres.push(name);
    });
  }

  // Total chapter pages
  let maxPage = 1;
  $('a[href*="/page/"]').each(function () {
    const match = ($(this).attr('href') || '').match(/\/page\/(\d+)/);
    if (match) maxPage = Math.max(maxPage, parseInt(match[1]));
  });
  data.totalChapterPages = maxPage;

  // Estimate chapter count from pagination + first page chapter numbers
  const chapterNums = [];
  $('a[href*="/chuong-"]').each(function () {
    const match = ($(this).attr('href') || '').match(/chuong-(\d+)/);
    if (match) chapterNums.push(parseInt(match[1]));
  });
  const uniqueNums = [...new Set(chapterNums)].sort((a, b) => a - b);
  if (uniqueNums.length > 0) {
    // Last chapter number is a good estimate of total
    data.estimatedChapters = uniqueNums[uniqueNums.length - 1];
  }

  return data;
}

// ─── Get chapter list (limited pages) ───
async function getChapterList(slug, totalPages, maxPages) {
  const chapters = [];
  const seen = new Set();
  const pagesToFetch = Math.min(totalPages, maxPages || totalPages);

  for (let page = 1; page <= pagesToFetch; page++) {
    const url = page === 1
      ? `${BASE_URL}/truyen/${slug}`
      : `${BASE_URL}/truyen/${slug}/page/${page}`;

    try {
      const html = await fetchPage(url);
      const $ = cheerio.load(html);

      $('a[href*="/chuong-"]').each(function () {
        const href = $(this).attr('href') || '';
        const match = href.match(/chuong-(\d+)/);
        if (match) {
          const num = parseInt(match[1]);
          if (!seen.has(num)) {
            seen.add(num);
            chapters.push({
              number: num,
              url: href.startsWith('http') ? href : `${BASE_URL}${href}`,
              title: $(this).text().trim() || `Chương ${num}`,
            });
          }
        }
      });
      await sleep(80);
    } catch (err) {
      log(`  ⚠️ Ch.list p${page}: ${err.message}`);
    }
  }

  chapters.sort((a, b) => a.number - b.number);
  return chapters;
}

// ─── Fetch chapter content ───
async function fetchChapterContent(url, timeoutMs = 180000) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const html = await fetchPage(url, 5, controller.signal);
    clearTimeout(timeoutId);
    const $ = cheerio.load(html);
    const content = $('.chapter-content').html() || '';
    if (!content) {
      log(`  ⚠️ Empty content for ${url}`);
    }
    return content;
  } catch (err) {
    log(`  ⚠️ Fetch error: ${err.message}`);
    return '';
  }
}

// ─── Map genres to category IDs ───
async function mapGenresToCategories(genres) {
  if (!genres || genres.length === 0) return [];
  const categoryIds = [];
  for (const genre of genres) {
    const slug = genre.toLowerCase().replace(/[đð]/g, 'd').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, '-').trim();
    const mappedSlug = GENRE_MAP[slug] || 'khac';
    const cat = await Category.findOne({ slug: mappedSlug });
    if (cat && !categoryIds.includes(cat._id.toString())) {
      categoryIds.push(cat._id.toString());
    }
  }
  if (categoryIds.length === 0) {
    const other = await Category.findOne({ slug: 'khac' });
    if (other) categoryIds.push(other._id.toString());
  }
  return categoryIds;
}

// ─── Crawl a single story ───
async function crawlStory(slug, existingTitles, metadataOnly = false) {
  const url = `${BASE_URL}/truyen/${slug}`;
  log(`📖 ${slug}`);

  try {
    const html = await fetchPage(url);
    const data = parseStoryPage(html, slug);

    if (!data.title) {
      log(`  ⚠️ No title, skipping`);
      return 'skip';
    }

    // ── DEDUP by normalized title ──
    const normTitle = normalizeTitle(data.title);
    if (existingTitles.titleSet.has(normTitle)) {
      stats.storiesSkipped++;
      log(`  ⏭️ DUP: "${data.title}"`);
      return 'skip';
    }

    // Also check by URL
    if (existingTitles.urlSet.has(data.sourceUrl)) {
      stats.storiesSkipped++;
      log(`  ⏭️ DUP URL: "${data.title}"`);
      return 'skip';
    }

    const categoryIds = await mapGenresToCategories(data.genres);

    const story = new Story({
      title: data.title,
      author: data.author || 'Unknown',
      description: data.description || '',
      coverImage: data.coverImage || '',
      categories: categoryIds,
      status: data.status,
      views: 0, follows: 0, rating: 0, chapterCount: 0,
      tags: ['moi-cap-nhat'],
      crawlSource: 'sstruyen',
      crawlUrl: data.sourceUrl,
      lastCrawledAt: new Date(),
    });

    // ── METADATA-ONLY MODE: just save story info ──
    if (metadataOnly) {
      story.chapterCount = data.estimatedChapters || 0;
      await story.save();

      existingTitles.titleSet.add(normTitle);
      existingTitles.urlSet.add(data.sourceUrl);
      stats.storiesNew++;
      log(`  ✅ "${data.title}" (${data.status}, ~${story.chapterCount}ch) [${categoryIds.length} cats]`);
      return 'done';
    }

    // ── FULL MODE: save story + fetch chapters ──
    await story.save();

    const totalPages = data.totalChapterPages || 1;
    const chapters = await getChapterList(slug, totalPages, MAX_CHAPTER_LIST_PAGES);
    log(`  📚 ${chapters.length} chapters (p1-${MAX_CHAPTER_LIST_PAGES}/${totalPages})`);

    if (chapters.length === 0) {
      story.chapterCount = data.estimatedChapters || 0;
      await story.save();
      return 'done';
    }

    // Limit chapters per run
    const chaptersToFetch = chapters.slice(0, MAX_CHAPTERS_PER_RUN);
    log(`  📝 Fetching ${chaptersToFetch.length} chapters...`);
    let saved = 0, errors = 0;

    for (const ch of chaptersToFetch) {
      try {
        const content = await fetchChapterContent(ch.url);
        if (!content || content.length < 50) { errors++; continue; }

        await Chapter.create({
          storyId: story._id,
          title: ch.title || `Chương ${ch.number}`,
          slug: `chuong-${ch.number}`,
          chapterNumber: ch.number,
          content, views: 0,
          wordCount: content.replace(/<[^>]*>/g, '').trim().length,
        });
        saved++;
        if (saved % 100 === 0) log(`  📝 ${saved}/${chaptersToFetch.length}`);
        await sleep(CHAPTER_DELAY_MS);
      } catch (err) {
        errors++;
        if (errors <= 3) log(`  ⚠️ ch.${ch.number}: ${err.message}`);
      }
    }

    story.chapterCount = chapters.length;
    story.lastCrawledAt = new Date();
    await story.save();
    existingTitles.titleSet.add(normTitle);
    existingTitles.urlSet.add(data.sourceUrl);
    stats.chaptersSaved += saved;
    stats.storiesNew++;
    if (errors > 0) { stats.errors += errors; stats.errorDetails.push(`${slug}: ${errors} ch.errors`); }
    log(`  ✅ ${saved}/${chaptersToFetch.length} ch saved`);
    return 'done';
  } catch (err) {
    log(`  ❌ ${slug}: ${err.message}`);
    stats.errors++;
    stats.errorDetails.push(`${slug}: ${err.message}`);
    return 'error';
  }
}

// ─── Main ───
async function main() {
  const args = process.argv.slice(2);
  const mode = {
    fillContent: args.includes('--fill-content'),
    update: args.includes('--update'),
    metadataOnly: args.includes('--metadata-only'),
    specificStory: null,
    maxPages: 0,
    limit: 0,
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--pages' && args[i + 1]) mode.maxPages = parseInt(args[i + 1]);
    if (args[i] === '--limit' && args[i + 1]) mode.limit = parseInt(args[i + 1]);
    if (args[i] === '--story' && args[i + 1]) mode.specificStory = args[i + 1];
  }

  await mongoose.connect(MONGODB_URI);
  log('📦 Connected to MongoDB');

  const crawlLog = await CrawlLog.create({
    source: 'sstruyen',
    status: 'running',
    mode: mode.metadataOnly ? 'sstruyen' : mode.fillContent ? 'fill-content' : mode.update ? 'update' : mode.specificStory ? 'story' : 'full',
    triggeredBy: 'cron',
  });

  try {
    const { titleSet, urlSet } = await loadExistingTitles();
    const existingTitles = { titleSet, urlSet };

    if (mode.specificStory) {
      await crawlStory(mode.specificStory, existingTitles, false);
    } else if (mode.fillContent) {
      // Fill chapter content for sstruyen stories that have 0 actual chapters
      const stories = await Story.find({ crawlSource: 'sstruyen', chapterCount: { $gt: 0 } })
        .sort({ lastCrawledAt: 1 }).limit(mode.limit || 20);
      log(`📝 Fill content: ${stories.length} stories`);

      for (const story of stories) {
        const existingChapters = await Chapter.countDocuments({ storyId: story._id });
        if (existingChapters >= story.chapterCount * 0.9) continue; // skip if 90%+ filled

        const slug = story.crawlUrl.split('/truyen/').pop();
        log(`📖 Filling: ${story.title} (${existingChapters}/${story.chapterCount} ch)`);

        // Get existing chapter numbers efficiently
        const existingNums = new Set((await Chapter.find({ storyId: story._id }, 'chapterNumber')).map(c => c.chapterNumber));

        // Build list of missing chapter numbers
        const missingNums = [];
        for (let n = 1; n <= story.chapterCount; n++) {
          if (!existingNums.has(n)) missingNums.push(n);
        }
        log(`  📋 ${missingNums.length} chapters missing, fetching up to ${MAX_CHAPTERS_PER_RUN}`);

        // Fetch chapters SEQUENTIALLY (no concurrency) to avoid rate limiting
        const CONCURRENT_SIZE = 1; // Sequential fetch
        const BATCH_TIMEOUT_MS = 600000; // 600s (10 min) timeout per batch
        const toFetch = missingNums.slice(0, MAX_CHAPTERS_PER_RUN);
        let saved = 0, batchErrors = 0;

        for (let i = 0; i < toFetch.length; i += CONCURRENT_SIZE) {
          const batch = toFetch.slice(i, i + CONCURRENT_SIZE);
          const batchStart = Date.now();
          const batchNum = Math.floor(i / CONCURRENT_SIZE) + 1;
          
          log(`  🔄 Batch ${batchNum}: fetching chapters ${batch[0]}-${batch[batch.length-1]}...`);
          
          try {
            const results = await Promise.race([
              Promise.all(batch.map(async (num) => {
                const chUrl = `${BASE_URL}/truyen/${slug}/chuong-${num}`;
                const content = await fetchChapterContent(chUrl, 180000);
                return { num, content };
              })),
              new Promise((_, reject) => 
                setTimeout(() => reject(new Error('Batch timeout')), BATCH_TIMEOUT_MS)
              )
            ]);

            let batchSaved = 0;
            for (const { num, content } of results) {
              if (content && content.length > 50) {
                await Chapter.create({
                  storyId: story._id, title: `Chương ${num}`,
                  slug: `chuong-${num}`, chapterNumber: num,
                  content, views: 0, wordCount: content.replace(/<[^>]*>/g, '').trim().length,
                });
                saved++;
                batchSaved++;
              }
            }
            log(`  ✅ Batch ${batchNum}: ${batchSaved}/${batch.length} chapters saved`);
          } catch (err) {
            batchErrors++;
            log(`  ⚠️ Batch ${batchNum} timeout/error: ${err.message}. Skipping to next story.`);
            break; // Exit batch loop on timeout, move to next story
          }
          
          const batchDuration = (Date.now() - batchStart) / 1000;
          log(`  ⏱️ Batch ${batchNum}: ${batchDuration}s`);
          await sleep(CHAPTER_DELAY_MS);
        }
        stats.chaptersSaved += saved;
        if (batchErrors > 0) { stats.errors += batchErrors; }
        story.lastCrawledAt = new Date();
        await story.save();
        log(`  ✅ +${saved} chapters`);
        await sleep(DELAY_MS);
      }
    } else if (mode.update) {
      const stories = await Story.find({ crawlSource: 'sstruyen' }).sort({ lastCrawledAt: 1 }).limit(mode.limit || 20);
      log(`🔄 Update: ${stories.length} stories`);
      for (const story of stories) {
        const slug = story.crawlUrl.split('/truyen/').pop();
        await crawlStory(slug, existingTitles, false);
        stats.storiesProcessed++;
        await sleep(DELAY_MS);
      }
    } else {
      // Full crawl: discover + crawl (metadata-only or full)
      const slugs = await discoverStorySlugs(mode.maxPages || 0);
      let newSlugs = slugs.filter(s => !urlSet.has(`${BASE_URL}/truyen/${s}`));
      if (mode.limit) newSlugs = newSlugs.slice(0, mode.limit);

      log(`🆕 ${newSlugs.length} new (skipped ${slugs.length - newSlugs.length} existing)`);

      for (const slug of newSlugs) {
        const result = await crawlStory(slug, existingTitles, mode.metadataOnly);
        stats.storiesProcessed++;
        if (result === 'done') stats.storiesNew++;
        await sleep(DELAY_MS);
      }
    }

    crawlLog.status = 'completed';
    crawlLog.completedAt = new Date();
    crawlLog.durationSec = Math.round((Date.now() - crawlLog.startedAt.getTime()) / 1000);
    crawlLog.storiesProcessed = stats.storiesProcessed;
    crawlLog.storiesNew = stats.storiesNew;
    crawlLog.chaptersSaved = stats.chaptersSaved;
    crawlLog.errorCount = stats.errors;
    crawlLog.errorDetails = stats.errorDetails.slice(0, 20);
    await crawlLog.save();

    log(`\n🏁 Done! Processed: ${stats.storiesProcessed}, New: ${stats.storiesNew}, Skipped(dup): ${stats.storiesSkipped}, Chapters: ${stats.chaptersSaved}, Errors: ${stats.errors}`);
  } catch (err) {
    crawlLog.status = 'failed';
    crawlLog.errorDetails = [err.message];
    await crawlLog.save();
    throw err;
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });