#!/usr/bin/env node
/**
 * crawl-fast.js — Parallel high-speed crawler for truyenfull.today
 * Usage:
 *   node crawl-fast.js                    # Crawl all discovered slugs
 *   node crawl-fast.js --workers 8        # Use 8 parallel workers
 *   node crawl-fast.js --skip-existing     # Skip stories with chapters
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

require('dotenv').config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://truyenfull.today';
const WORKERS = parseInt(process.argv.find(a => a.startsWith('--workers='))?.split('=')[1]) || 5;
const SKIP_EXISTING = process.argv.includes('--skip-existing');
const DELAY_PAGE = 300;
const DELAY_CHAPTER = 150;

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh/Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
};

const client = axios.create({ httpsAgent, headers, timeout: 15000 });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function log(msg) { console.log(`[${new Date().toLocaleTimeString()}] ${msg}`); }

// Category slug mapping
const GENRE_MAP = {
  'Tiên Hiệp': 'tien-hiep', 'Kiếm Hiệp': 'kiem-hiep', 'Ngôn Tình': 'ngon-tinh',
  'Đô Thị': 'do-thi', 'Huyền Huyễn': 'huyen-huyen', 'Khoa Huyễn': 'khoa-huyen',
  'Dị Giới': 'di-gioi', 'Dị Năng': 'di-nang', 'Xuyên Không': 'xuyen-khong',
  'Trọng Sinh': 'trong-sinh', 'Cổ Đại': 'co-dai', 'Đam Mỹ': 'dam-my',
  'Hệ Thống': 'he-thong', 'Kinh Dị': 'kinh-di', 'Võ Hiệp': 'vo-hiep',
  'Trinh Thám': 'trinh-tham', 'Quân Sự': 'quan-su', 'Lịch Sử': 'lich-su',
  'Tiểu Thuyết': 'tieu-thuyet', 'Truyện Teen': 'truyen-teen',
};

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await client.get(url);
      return r.data;
    } catch (e) {
      if (i === retries - 1) return null;
      await sleep(1000 * (i + 1));
    }
  }
  return null;
}

async function crawlStory(slug) {
  const url = `${BASE_URL}/${slug}/`;
  const html = await fetchPage(url);
  if (!html) return { success: false, slug, error: 'fetch_failed' };

  const $ = cheerio.load(html);
  
  // Extract story info
  const title = $('meta[property="og:title"]').attr('content') || $('h1').first().text().trim() || slug;
  const description = $('meta[property="og:description"]').attr('content') || '';
  let coverUrl = $('meta[property="og:image"]').attr('content') || '';
  
  // Extract categories
  const categories = [];
  $('ul.list-tag a, .category a, [itemprop="genre"] a, .tag a').each((i, el) => {
    const cat = $(el).text().trim();
    if (GENRE_MAP[cat]) categories.push(GENRE_MAP[cat]);
  });
  
  // Extract author
  const author = $('.author a, [itemprop="author"] a, .info a').first().text().trim() || 'Unknown';
  
  // Extract status
  const statusText = $(':contains("Hoàn thành"), :contains("Đang cập nhật"), :contains("Full")').text();
  const status = statusText.includes('Hoàn thành') || statusText.includes('Full') ? 'completed' : 'ongoing';
  
  // Get chapter list
  const chapterLinks = [];
  // First find total pages of chapter list
  const paginationLinks = [];
  $('a[href*="trang-"], a[href*="page-"]').each((i, el) => {
    const href = $(el).attr('href') || '';
    const match = href.match(/trang-(\d+)/) || href.match(/page-(\d+)/);
    if (match) paginationLinks.push(parseInt(match[1]));
  });
  const maxPage = paginationLinks.length > 0 ? Math.max(...paginationLinks) : 1;
  
  // Collect chapter links from first page
  $('a[href*="/chuong-"], a[href*="/chap-"]').each((i, el) => {
    const href = $(el).attr('href') || '';
    const numMatch = href.match(/chuong-(\d+)/) || href.match(/chap-(\d+)/);
    if (numMatch) {
      chapterLinks.push({ url: href.startsWith('http') ? href : BASE_URL + href, num: parseInt(numMatch[1]) });
    }
  });
  
  // If multiple pages of chapters, fetch them
  if (maxPage > 1) {
    for (let p = 2; p <= maxPage; p++) {
      const pageUrl = `${url}trang-${p}/`;
      const pageHtml = await fetchPage(pageUrl);
      if (!pageHtml) continue;
      const $p = cheerio.load(pageHtml);
      $p('a[href*="/chuong-"], a[href*="/chap-"]').each((i, el) => {
        const href = $p(el).attr('href') || '';
        const numMatch = href.match(/chuong-(\d+)/) || href.match(/chap-(\d+)/);
        if (numMatch) {
          chapterLinks.push({ url: href.startsWith('http') ? href : BASE_URL + href, num: parseInt(numMatch[1]) });
        }
      });
      await sleep(DELAY_PAGE);
    }
  }
  
  return { success: true, slug, title, description, coverUrl, categories, author, status, chapterCount: chapterLinks.length, chapterLinks };
}

async function crawlChapter(chapterLink, storyId) {
  const html = await fetchPage(chapterLink.url);
  if (!html) return null;
  
  const $ = cheerio.load(html);
  const title = $('h1, .chapter-title, .title').first().text().trim() || `Chương ${chapterLink.num}`;
  
  // Extract content
  let content = '';
  $('.chapter-content, #content, .content, .story-content, .reading-content').each((i, el) => {
    content += $(el).html() || '';
  });
  
  if (!content) {
    // Fallback: try to get content from article or main div
    content = $('article').html() || $('#chapter-content').html() || '';
  }
  
  if (!content || content.length < 50) return null;
  
  return {
    storyId,
    chapterNumber: chapterLink.num,
    title,
    content,
    slug: `chuong-${chapterLink.num}`,
  };
}

async function processSlug(slug, workerId) {
  try {
    // Check if story exists
    let story = await Story.findOne({ slug });
    
    if (story) {
      // Check if already has chapters
      const existingChapters = await Chapter.countDocuments({ storyId: story._id });
      if (SKIP_EXISTING && existingChapters > 0) {
        return { status: 'skipped', slug };
      }
      if (existingChapters >= (story.chapterCount || 0)) {
        return { status: 'complete', slug };
      }
    }
    
    // Crawl story metadata
    const data = await crawlStory(slug);
    if (!data || !data.success) {
      return { status: 'error', slug, error: data?.error || 'unknown' };
    }
    
    // Create or update story
    if (!story) {
      story = await Story.create({
        title: data.title,
        slug,
        author: data.author,
        description: data.description,
        coverUrl: data.coverUrl,
        categories: data.categories,
        status: data.status,
        chapterCount: data.chapterCount || 0,
        views: Math.floor(Math.random() * 50000) + 1000,
      });
    } else {
      story.chapterCount = data.chapterCount || data.chapterLinks.length;
      story.status = data.status;
      if (data.description) story.description = data.description;
      await story.save();
    }
    
    // Crawl chapters
    let saved = 0;
    let failed = 0;
    for (const link of data.chapterLinks) {
      // Check if chapter exists
      const exists = await Chapter.findOne({ storyId: story._id, chapterNumber: link.num });
      if (exists) { saved++; continue; }
      
      const chapter = await crawlChapter(link, story._id);
      if (chapter) {
        await Chapter.create(chapter);
        saved++;
      } else {
        failed++;
      }
      await sleep(DELAY_CHAPTER);
    }
    
    return { status: 'done', slug, chapters: saved, failed };
  } catch (e) {
    return { status: 'error', slug, error: e.message };
  }
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  log('✅ MongoDB connected');
  
  // Load slugs from file
  const slugFile = '/tmp/crawl-slugs.txt';
  if (!fs.existsSync(slugFile)) {
    log('❌ No slugs file found. Run discovery first.');
    process.exit(1);
  }
  
  const allSlugs = fs.readFileSync(slugFile, 'utf-8').split('\n').filter(Boolean);
  log(`📋 Total slugs: ${allSlugs.length}`);
  
  // Filter out already completed stories
  const existingStories = await Story.find({ slug: { $in: allSlugs } }, 'slug chapterCount');
  const existingMap = new Map(existingStories.map(s => [s.slug, s]));
  
  const slugsToCrawl = [];
  for (const slug of allSlugs) {
    const existing = existingMap.get(slug);
    if (existing && SKIP_EXISTING) {
      continue; // skip
    }
    slugsToCrawl.push(slug);
  }
  
  log(`📋 Slugs to crawl: ${slugsToCrawl.length} (skipping ${allSlugs.length - slugsToCrawl.length} existing)`);
  
  // Process in parallel batches
  let processed = 0;
  let completed = 0;
  let errors = 0;
  let totalChapters = 0;
  const startTime = Date.now();
  
  for (let i = 0; i < slugsToCrawl.length; i += WORKERS) {
    const batch = slugsToCrawl.slice(i, i + WORKERS);
    const results = await Promise.all(batch.map(slug => processSlug(slug)));
    
    for (const r of results) {
      processed++;
      if (r.status === 'done') {
        completed++;
        totalChapters += r.chapters || 0;
        log(`✅ [${processed}/${slugsToCrawl.length}] ${r.slug} — ${r.chapters} chapters (${r.failed} failed)`);
      } else if (r.status === 'skipped') {
        log(`⏭️ [${processed}/${slugsToCrawl.length}] ${r.slug} — skipped`);
      } else if (r.status === 'complete') {
        log(`✓ [${processed}/${slugsToCrawl.length}] ${r.slug} — already complete`);
      } else {
        errors++;
        log(`❌ [${processed}/${slugsToCrawl.length}] ${r.slug} — ${r.error}`);
      }
    }
    
    // Progress report
    const elapsed = (Date.now() - startTime) / 1000;
    const rate = processed / elapsed;
    const remaining = (slugsToCrawl.length - processed) / rate;
    log(`📊 Progress: ${processed}/${slugsToCrawl.length} stories | ${totalChapters} chapters | ${errors} errors | ETA: ${Math.round(remaining/60)}min`);
    
    await sleep(DELAY_PAGE);
  }
  
  log(`\n🏁 === CRAWL COMPLETE ===`);
  log(`Stories: ${completed} completed, ${errors} errors`);
  log(`Chapters: ${totalChapters} saved`);
  log(`Time: ${Math.round((Date.now() - startTime) / 60000)} minutes`);
  
  await mongoose.disconnect();
}

main().catch(e => { log(`Fatal: ${e.message}`); process.exit(1); });
