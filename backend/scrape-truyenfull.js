#!/usr/bin/env node
/**
 * scrape-truyenfull.js
 * Scraper cho truyenfull.today
 * Crawl story metadata + chapter content
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const DELAY_MS = 1500;

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });

// Category mapping for truyenfull.today genres → our DB
const CATEGORY_MAP = {
  'ngôn tình': '6a0d6d162c17c553a4ad50eb',
  'ngon tinh': '6a0d6d162c17c553a4ad50eb',
  'tiên hiệp': '6a0d6d162c17c553a4ad50f5',
  'tien hiep': '6a0d6d162c17c553a4ad50f5',
  'kiếm hiệp': '6a0d6d162c17c553a4ad50f5',
  'kiem hiep': '6a0d6d162c17c553a4ad50f5',
  'huyền huyễn': '6a0d6d162c17c553a4ad50f5',
  'huyen huyen': '6a0d6d162c17c553a4ad50f5',
  'khoa huyễn': '6a0d6d162c17c553a4ad50f3',
  'khoa huyen': '6a0d6d162c17c553a4ad50f3',
  'xuyên không': '6a0d6d162c17c553a4ad5103',
  'xuyen khong': '6a0d6d162c17c553a4ad5103',
  'cổ đại': '6a0d6d162c17c553a4ad5101',
  'co dai': '6a0d6d162c17c553a4ad5101',
  'đô thị': '6a0d6d162c17c553a4ad50f1',
  'do thi': '6a0d6d162c17c553a4ad50f1',
  'hiện đại': '6a0d6d162c17c553a4ad50f1',
  'hien dai': '6a0d6d162c17c553a4ad50f1',
  'trinh thám': '6a0d6d162c17c553a4ad50fd',
  'kinh dị': '6a0d6d162c17c553a4ad50ff',
  'kinh di': '6a0d6d162c17c553a4ad50ff',
  'võ hiệp': '6a0d6d162c17c553a4ad50f7',
  'vo hiep': '6a0d6d162c17c553a4ad50f7',
  'lịch sử': '6a0d6d162c17c553a4ad50f9',
  'lich su': '6a0d6d162c17c553a4ad50f9',
  'quân sự': '6a0d6d162c17c553a4ad50fb',
  'quan su': '6a0d6d162c17c553a4ad50fb',
  'đam mỹ': '6a0d6d162c17c553a4ad50eb',
  'quan trường': '6a0d6d162c17c553a4ad50eb',
  'hệ thống': '6a0d6d162c17c553a4ad50f3',
  'he thong': '6a0d6d162c17c553a4ad50f3',
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function log(msg) {
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  console.log(`[${ts}] ${msg}`);
}

async function fetchPage(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await axios.get(url, { httpsAgent: httpsAgent, timeout: 15000 });
      return res.data;
    } catch (err) {
      if (attempt === retries) return null;
      await sleep(2000 * attempt);
    }
  }
  return null;
}

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Parse story metadata from truyenfull.today
 */
function parseStoryDetail(html) {
  const $ = cheerio.load(html);
  
  const title = $('h1, .truyen-title').first().text().trim();
  
  // Author
  let author = '';
  $('h3').each((i, el) => {
    const text = $(el).text().trim();
    if (text.startsWith('Tác giả')) {
      author = $(el).next().text().trim() || text.replace('Tác giả:', '').trim();
    }
  });
  if (!author) author = $('.author, .tac-gia').first().text().trim();
  
  // Description
  let description = '';
  const descEl = $('.desc, .description, .truyen-info-desc, .book-info-desc, .entry-content');
  if (descEl.length) {
    description = descEl.first().text().trim();
    // Remove "Đánh giá:" prefix and "Xem thêm »" suffix
    description = description.replace(/^Đánh giá:.*?\n/, '').replace(/Xem thêm\s*»?\s*$/, '').replace(/^Giới\s*Thiệu[\s\n\r]+/i, '').trim();
  }
  
  // Cover image
  let coverImage = '';
  $('img').each((i, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src') || '';
    if (src.includes('googleusercontent') || src.includes('cover') || src.includes('wp-content/uploads')) {
      if (!coverImage || src.includes('googleusercontent')) coverImage = src;
    }
  });
  if (!coverImage) {
    coverImage = $('.book img, .truyen-cover img, .cover img').first().attr('src') || '';
  }
  
  // Categories
  const genres = [];
  $('h3').each((i, el) => {
    const text = $(el).text().trim();
    if (text.startsWith('Thể loại')) {
      $(el).next('div, p, span').find('a').each((j, a) => {
        genres.push($(a).text().trim());
      });
      if (genres.length === 0) {
        // Try sibling
        const next = $(el).nextAll('a');
        if (next.length) next.each((j, a) => genres.push($(a).text().trim()));
      }
    }
  });
  if (genres.length === 0) {
    $('a[href*=theloai], .genre a, .category a').each((i, el) => {
      genres.push($(el).text().trim());
    });
  }
  
  // Map to DB categories (deduplicate)
  const categoryIds = [];
  const seenCats = new Set();
  for (const genre of genres) {
    const key = genre.toLowerCase().trim();
    if (CATEGORY_MAP[key] && !seenCats.has(CATEGORY_MAP[key])) {
      categoryIds.push(CATEGORY_MAP[key]);
      seenCats.add(CATEGORY_MAP[key]);
    }
  }
  if (categoryIds.length === 0) categoryIds.push(CATEGORY_MAP['ngôn tình']);
  
  // Status
  let status = 'ongoing';
  $('h3').each((i, el) => {
    const text = $(el).text().trim();
    if (text.startsWith('Trạng thái')) {
      const val = $(el).next().text().trim() || $(el).parent().text().replace(text, '').trim();
      if (val.toLowerCase().includes('full') || val.toLowerCase().includes('hoàn thành')) {
        status = 'completed';
      }
    }
  });
  
  // Chapter list
  const chapterList = [];
  $(".list-chapter a, .chapter-list a, ul.list-chapter li a").each((i, el) => {
    const text = $(el).text().trim();
    const href = $(el).attr('href') || '';
    const numMatch = text.match(/Chương\s+(\d+)/i);
    if (numMatch) {
      chapterList.push({
        number: parseInt(numMatch[1]),
        title: text.replace(/^Chương\s+\d+:\s*/i, '').trim() || null,
        href: href,
        slug: 'chuong-' + numMatch[1],
      });
    }
  });
  
  // Total pages for chapter list
  let totalPages = 1;
  $(".pagination a, .paginate a, .page-numbers a").each((i, el) => {
    const text = $(el).text().trim();
    const numMatch = text.match(/(\d+)/);
    if (numMatch) totalPages = Math.max(totalPages, parseInt(numMatch[1]));
  });
  
  const slug = slugify(title);
  
  return {
    title, author, description, coverImage, categoryIds, status,
    slug, chapterList, totalPages,
    chapterCount: chapterList.length > 0 ? chapterList[chapterList.length - 1].number : 0,
  };
}

/**
 * Get all chapter links from all pages
 */
async function getAllChapterLinks(storyUrl, totalPages) {
  const allChapters = [];
  
  for (let page = 1; page <= totalPages; page++) {
    const url = page === 1
      ? storyUrl
      : storyUrl.replace(/\/?$/, `/trang-${page}/`);
    
    log(`  📄 Fetching chapter list page ${page}/${totalPages}...`);
    const html = await fetchPage(url);
    if (!html) { log(`  ⚠️ Page ${page} fetch failed`); continue; }
    
    const $ = cheerio.load(html);
    $(".list-chapter a, .chapter-list a, ul.list-chapter li a").each((i, el) => {
      const text = $(el).text().trim();
      const href = $(el).attr('href') || '';
      const numMatch = text.match(/Chương\s+(\d+)/i);
      if (numMatch) {
        const num = parseInt(numMatch[1]);
        if (!allChapters.find(c => c.number === num)) {
          const chTitle = text.replace(/^Chương\s+\d+:\s*/i, '').trim();
          allChapters.push({
            number: num,
            title: chTitle && chTitle !== `Chương ${num}` ? chTitle : null,
            href: href,
            slug: 'chuong-' + num,
          });
        }
      }
    });
    
    if (page < totalPages) await sleep(DELAY_MS);
  }
  
  // Sort by chapter number
  allChapters.sort((a, b) => a.number - b.number);
  return allChapters;
}

/**
 * Parse chapter content from truyenfull.today
 */
function parseChapterContent(html) {
  const $ = cheerio.load(html);
  const container = $('#chapter-big-container');
  
  if (container.length === 0) return null;
  
  // Extract chapter title
  const chapterTitle = container.find('a.chapter-title, .chapter-title').text().trim()
    .replace(/^Chương\s+\d+:\s*/i, '').trim();
  
  // Remove unwanted elements
  container.find('script, style, .chapter-nav, #chapter-nav-top, #chapter-nav-bottom').remove();
  container.find('.ads_click_view_chapter, #ads_click_view_chapter, #ads-unlock-reminder').remove();
  container.find('.text_link_an, .text-link-bottom, a.chapter-title, input').remove();
  container.find('noscript, iframe, .ad, .ads').remove();
  
  // Build clean HTML from p tags
  const paragraphs = [];
  container.find('p').each((i, el) => {
    const text = $(el).text().trim();
    if (text.length > 5) {
      paragraphs.push(`<p style="text-align: justify">${text}</p>`);
    }
  });
  
  if (paragraphs.length === 0) return null;
  
  const htmlContent = paragraphs.join('\n');
  const plainText = paragraphs.map(p => p.replace(/<[^>]+>/g, '')).join(' ').replace(/\s+/g, ' ').trim();
  
  return {
    html: htmlContent,
    text: plainText,
    wordCount: plainText.length,
    chapterTitle: chapterTitle || null,
  };
}

/**
 * Main: Add a story from truyenfull.today
 */
async function addStory(url, opts = {}) {
  const maxChapters = opts.maxChapters || 9999;
  
  await mongoose.connect(MONGODB_URI);
  log('MongoDB Connected');
  
  // Fetch story detail page
  log(`📖 Fetching story detail: ${url}`);
  const detailHtml = await fetchPage(url);
  if (!detailHtml) { log('❌ Failed to fetch story page'); process.exit(1); }
  
  const storyData = parseStoryDetail(detailHtml);
  log(`  Title: ${storyData.title}`);
  log(`  Author: ${storyData.author}`);
  log(`  Status: ${storyData.status}`);
  log(`  Categories: ${storyData.categoryIds.length}`);
  log(`  Chapters on page: ${storyData.chapterList.length}`);
  log(`  Chapter list pages: ${storyData.totalPages}`);
  
  // Get all chapter links
  const allChapters = await getAllChapterLinks(url, storyData.totalPages);
  storyData.chapterCount = allChapters.length > 0 ? allChapters[allChapters.length - 1].number : 0;
  log(`  📋 Total chapters found: ${allChapters.length} (last: ch.${storyData.chapterCount})`);
  
  // Check if story already exists
  let story = await Story.findOne({ slug: storyData.slug });
  if (story) {
    log(`  ⚠️ Story already exists: ${story.title} (ID: ${story._id})`);
    log(`  Existing chapters: ${story.chapterCount}`);
  } else {
    story = await Story.create({
      title: storyData.title,
      slug: storyData.slug,
      author: storyData.author,
      description: storyData.description,
      coverImage: storyData.coverImage,
      categories: storyData.categoryIds,
      status: storyData.status,
      chapterCount: storyData.chapterCount,
      tags: [],
      postedBy: null,
    });
    log(`  ✅ Created story: ${story.title} (ID: ${story._id})`);
  }
  
  // Crawl chapters
  const chaptersToCrawl = allChapters.slice(0, maxChapters);
  let saved = 0, failed = 0, skipped = 0;
  
  log(`\n  📝 Crawling ${chaptersToCrawl.length} chapters...`);
  
  for (const chData of chaptersToCrawl) {
    // Check if chapter exists
    const existing = await Chapter.findOne({ storyId: story._id, chapterNumber: chData.number });
    if (existing && existing.content && existing.content.length > 50) {
      skipped++;
      continue;
    }
    
    const chHtml = await fetchPage(chData.href);
    if (!chHtml) { failed++; log(`    ⚠️ Ch.${chData.number}: fetch failed`); await sleep(DELAY_MS); continue; }
    
    const content = parseChapterContent(chHtml);
    if (!content) { failed++; log(`    ⚠️ Ch.${chData.number}: no content`); await sleep(DELAY_MS); continue; }
    
    // Build title — avoid duplicating "Chương N - Chương N"
    let title = `Chương ${chData.number}`;
    const realTitle = content.chapterTitle || chData.title;
    if (realTitle && realTitle !== `Chương ${chData.number}` && realTitle !== `Chương ${chData.number}: Chương ${chData.number}`) {
      title = title + ' - ' + realTitle;
    }
    
    if (existing) {
      existing.content = content.html;
      existing.wordCount = content.wordCount;
      existing.title = title;
      await existing.save();
    } else {
      await Chapter.create({
        storyId: story._id,
        title: title,
        slug: chData.slug,
        chapterNumber: chData.number,
        content: content.html,
        wordCount: content.wordCount,
      });
    }
    
    saved++;
    if (saved % 10 === 0) log(`    📝 ${saved} chapters saved...`);
    
    await sleep(DELAY_MS);
  }
  
  // Update story chapter count + lastChapter ref
  story.chapterCount = storyData.chapterCount;
  const lastCh = await Chapter.findOne({ storyId: story._id }).sort({ chapterNumber: -1 });
  if (lastCh) story.lastChapter = lastCh._id;
  await story.save();
  
  log(`\n  ✅ Done! Saved: ${saved}, Skipped: ${skipped}, Failed: ${failed}`);
  log(`  Total chapters in DB: ${await Chapter.countDocuments({ storyId: story._id })}`);
  
  await mongoose.disconnect();
  log('MongoDB Disconnected');
}

/**
 * Discover story URLs from a category page on truyenfull.today
 */
async function discoverCategoryStories(catSlug, maxPages = 5) {
  const urls = new Set();
  log(`📂 Discovering category: ${catSlug}...`);
  
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1
      ? `https://truyenfull.today/the-loai/${catSlug}/`
      : `https://truyenfull.today/the-loai/${catSlug}/trang-${page}/`;
    log(`  Fetching page ${page}...`);
    const html = await fetchPage(url);
    if (!html) { log(`  ⚠️ Page ${page} fetch failed, stopping`); break; }
    
    const $ = cheerio.load(html);
    let found = 0;
    // Find story links inside .list-truyen .row container
    $('.list-truyen .row a').each((i, el) => {
      const href = $(el).attr('href') || '';
      // Story URLs match: https://truyenfull.today/story-slug/
      if (href.match(/^https?:\/\/truyenfull\.today\/[a-z0-9-]+\/$/) &&
          !href.includes('/the-loai/') && !href.includes('/danh-sach/') &&
          !href.includes('/trang-') && !href.includes('/chuong-') &&
          !href.includes('/top-truyen')) {
        if (!urls.has(href)) {
          urls.add(href);
          found++;
        }
      }
    });
    // Fallback: scan all links if .list-truyen not found
    if (found === 0) {
      $('a').each((i, el) => {
        const href = $(el).attr('href') || '';
        if (href.match(/^https?:\/\/truyenfull\.today\/[a-z0-9-]+\/$/) &&
            !href.includes('/the-loai/') && !href.includes('/danh-sach/') &&
            !href.includes('/trang-') && !href.includes('/chuong-') &&
            !href.includes('/top-truyen')) {
          if (!urls.has(href)) {
            urls.add(href);
            found++;
          }
        }
      });
    }
    log(`  Page ${page}: +${found} new stories (total: ${urls.size})`);
    if (found === 0) break;
    await sleep(DELAY_MS);
  }
  
  return [...urls];
}

/**
 * Crawl stories from a category
 */
async function crawlCategory(catSlug, opts = {}) {
  const maxStories = opts.maxStories || 10;
  const maxChapters = opts.maxChapters || 9999;
  const maxPages = opts.maxPages || 5;
  
  await mongoose.connect(MONGODB_URI);
  log('MongoDB Connected');
  
  const storyUrls = await discoverCategoryStories(catSlug, maxPages);
  log(`📋 Found ${storyUrls.length} stories in category ${catSlug}`);
  
  let processed = 0, skipped = 0, failed = 0;
  
  for (const url of storyUrls) {
    if (processed >= maxStories) {
      log(`⏹️ Reached max stories limit (${maxStories})`);
      break;
    }
    
    try {
      // Check if already exists
      const slug = url.match(/truyenfull\.today\/([^/]+)\/?$/)?.[1];
      if (slug) {
        const existing = await Story.findOne({ slug });
        if (existing) {
          log(`  ⏭️ Already exists: ${existing.title}`);
          skipped++;
          continue;
        }
      }
      
      log(`\n📖 [${processed + 1}/${Math.min(storyUrls.length, maxStories)}] ${url}`);
      await addStoryInternal(url, { maxChapters });
      processed++;
    } catch (err) {
      log(`  ❌ Error: ${err.message?.substring(0, 100)}`);
      failed++;
    }
    
    await sleep(DELAY_MS * 2);
  }
  
  log(`\n✅ Category ${catSlug} done! Processed: ${processed}, Skipped: ${skipped}, Failed: ${failed}`);
  await mongoose.disconnect();
}

/**
 * Internal addStory (no mongoose connect/disconnect)
 */
async function addStoryInternal(url, opts = {}) {
  const maxChapters = opts.maxChapters || 9999;
  
  const detailHtml = await fetchPage(url);
  if (!detailHtml) { log('❌ Failed to fetch story page'); throw new Error('Fetch failed'); }
  
  const storyData = parseStoryDetail(detailHtml);
  log(`  Title: ${storyData.title}`);
  log(`  Author: ${storyData.author}`);
  log(`  Status: ${storyData.status}`);
  log(`  Categories: ${storyData.categoryIds.length}`);
  
  // Get all chapter links
  const allChapters = await getAllChapterLinks(url, storyData.totalPages);
  storyData.chapterCount = allChapters.length > 0 ? allChapters[allChapters.length - 1].number : 0;
  log(`  📋 Total chapters found: ${allChapters.length} (last: ch.${storyData.chapterCount})`);
  
  // Check if story already exists
  let story = await Story.findOne({ slug: storyData.slug });
  if (story) {
    log(`  ⚠️ Story already exists: ${story.title} (ID: ${story._id})`);
  } else {
    story = await Story.create({
      title: storyData.title, slug: storyData.slug, author: storyData.author,
      description: storyData.description, coverImage: storyData.coverImage,
      categories: storyData.categoryIds, status: storyData.status,
      chapterCount: storyData.chapterCount, tags: [], postedBy: null,
    });
    log(`  ✅ Created story: ${story.title} (ID: ${story._id})`);
  }
  
  // Crawl chapters
  const chaptersToCrawl = allChapters.slice(0, maxChapters);
  let saved = 0, failed = 0, skipped = 0;
  
  for (const chData of chaptersToCrawl) {
    const existing = await Chapter.findOne({ storyId: story._id, chapterNumber: chData.number });
    if (existing && existing.content && existing.content.length > 50) { skipped++; continue; }
    
    const chHtml = await fetchPage(chData.href);
    if (!chHtml) { failed++; continue; }
    const content = parseChapterContent(chHtml);
    if (!content) { failed++; continue; }
    
    let title = `Chương ${chData.number}`;
    const realTitle = content.chapterTitle || chData.title;
    if (realTitle && realTitle !== `Chương ${chData.number}`) title += ' - ' + realTitle;
    
    if (existing) { existing.content = content.html; existing.wordCount = content.wordCount; existing.title = title; await existing.save(); }
    else await Chapter.create({ storyId: story._id, title, slug: chData.slug, chapterNumber: chData.number, content: content.html, wordCount: content.wordCount });
    
    saved++;
    if (saved % 10 === 0) log(`    📝 ${saved} chapters saved...`);
    await sleep(DELAY_MS);
  }
  
  story.chapterCount = storyData.chapterCount;
  const lastCh = await Chapter.findOne({ storyId: story._id }).sort({ chapterNumber: -1 });
  if (lastCh) story.lastChapter = lastCh._id;
  await story.save();
  
  log(`  ✅ Chapters: ${saved} saved, ${skipped} skipped, ${failed} failed`);
}

// Parse CLI args
const args = process.argv.slice(2);
let url = null;
let maxChapters = 9999;
let category = null;
let maxStories = 10;
let maxPages = 5;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url' && args[i + 1]) url = args[i + 1];
  else if (args[i] === '--max' && args[i + 1]) maxChapters = parseInt(args[i + 1]);
  else if (args[i] === '--category' && args[i + 1]) category = args[i + 1];
  else if (args[i] === '--max-stories' && args[i + 1]) maxStories = parseInt(args[i + 1]);
  else if (args[i] === '--max-pages' && args[i + 1]) maxPages = parseInt(args[i + 1]);
  else if (args[i].startsWith('http')) url = args[i];
}

if (category) {
  crawlCategory(category, { maxStories, maxChapters, maxPages }).catch(err => { console.error(err); process.exit(1); });
} else if (url) {
  addStory(url, { maxChapters }).catch(err => { console.error(err); process.exit(1); });
} else {
  console.log('Usage:');
  console.log('  node scrape-truyenfull.js <url> [--max N]              # Crawl 1 story');
  console.log('  node scrape-truyenfull.js --category <slug> [options]   # Crawl category');
  console.log('');
  console.log('Options:');
  console.log('  --max N           Max chapters per story (default: all)');
  console.log('  --max-stories N   Max stories per category (default: 10)');
  console.log('  --max-pages N     Max category pages to scan (default: 5)');
  console.log('');
  console.log('Examples:');
  console.log('  node scrape-truyenfull.js https://truyenfull.today/my-dung-su-xuyen-qua-lam-nong-phu-lam-giau-nuoi-con/');
  console.log('  node scrape-truyenfull.js --category kinh-di --max-stories 5');
  console.log('  node scrape-truyenfull.js --category trinh-tham --max-stories 10 --max 50');
  process.exit(1);
}