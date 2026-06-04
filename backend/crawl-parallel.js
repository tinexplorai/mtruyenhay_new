#!/usr/bin/env node
/**
 * crawl-parallel.js — Fast parallel crawler with cover download
 * Usage: node crawl-parallel.js [workers] [startIdx] [endIdx]
 */
const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://truyenfull.today';
const WORKERS = parseInt(process.argv[2]) || 3;
const START_IDX = parseInt(process.argv[3]) || 0;
const END_IDX = parseInt(process.argv[4]) || 0;
const COVERS_DIR = path.join(__dirname, 'public', 'covers');

if (!fs.existsSync(COVERS_DIR)) fs.mkdirSync(COVERS_DIR, { recursive: true });

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false, maxSockets: 10 });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
};

const client = axios.create({ httpsAgent, headers, timeout: 15000 });

const GENRE_MAP = {
  'Tiên Hiệp': 'tien-hiep', 'Kiếm Hiệp': 'kiem-hiep', 'Ngôn Tình': 'ngon-tinh',
  'Đô Thị': 'do-thi', 'Huyền Huyễn': 'huyen-huyen', 'Khoa Huyễn': 'khoa-huyen',
  'Dị Giới': 'di-gioi', 'Dị Năng': 'di-nang', 'Xuyên Không': 'xuyen-khong',
  'Trọng Sinh': 'trong-sinh', 'Cổ Đại': 'co-dai', 'Đam Mỹ': 'dam-my',
  'Hệ Thống': 'he-thong', 'Kinh Dị': 'kinh-di', 'Võ Hiệp': 'vo-hiep',
  'Trinh Thám': 'trinh-tham', 'Quân Sự': 'quan-su', 'Lịch Sử': 'lich-su',
  'Tiểu Thuyết': 'tieu-thuyet', 'Truyện Teen': 'truyen-teen',
  'Truyện Hot': 'truyen-hot',
};

let totalStoriesSaved = 0;
let totalChaptersSaved = 0;
let totalErrors = 0;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await client.get(url);
      return r.data;
    } catch (e) {
      if (e.response?.status === 503) {
        await sleep(5000 * (i + 1));
        continue;
      }
      if (i === retries - 1) return null;
      await sleep(1000 * (i + 1));
    }
  }
  return null;
}

async function getCategoryIds(categoryNames) {
  const ids = [];
  for (const name of categoryNames) {
    const slug = GENRE_MAP[name];
    if (slug) {
      const cat = await Category.findOne({ slug });
      if (cat) ids.push(cat._id);
    }
  }
  return ids;
}

async function downloadCover(coverUrl, slug) {
  if (!coverUrl) return '';
  try {
    const ext = coverUrl.match(/\.(jpg|jpeg|png|webp)/)?.[1] || 'jpg';
    const filename = `${slug}.${ext}`;
    const filepath = path.join(COVERS_DIR, filename);
    
    if (fs.existsSync(filepath)) return `/covers/${filename}`;
    
    const imgRes = await client.get(coverUrl, { responseType: 'arraybuffer' });
    if (imgRes.data && imgRes.data.length > 1000) {
      fs.writeFileSync(filepath, imgRes.data);
      return `/covers/${filename}`;
    }
  } catch (e) { /* ignore cover download errors */ }
  return '';
}

function extractContent(html) {
  const $ = cheerio.load(html);
  let content = $('#chapter-c').html();
  if (content && content.length > 50) return content;
  const fallbacks = ['.chapter-c-content', '#chapter-content', '.reading-content', '.chapter-content'];
  for (const sel of fallbacks) {
    content = $(sel).html();
    if (content && content.length > 50) return content;
  }
  content = $('article').html();
  if (content && content.length > 50) return content;
  return null;
}

function assignTags(story) {
  const tags = [];
  if (story.status === 'completed' && story.chapterCount >= 100) tags.push('hoan-thanh');
  if (story.chapterCount >= 500) tags.push('noi-bat');
  if (story.chapterCount >= 1000) tags.push('de-xuat');
  if (story.views > 10000) tags.push('thinh-hanh');
  if (story.views > 20000) tags.push('don-doc');
  if (story.rating >= 4.5) tags.push('yeu-thich');
  if (story.coverImage) tags.push('de-xuat'); // stories with covers get featured
  tags.push('moi-cap-nhat');
  return [...new Set(tags)];
}

async function crawlStory(slug, workerId) {
  const tag = `[W${workerId}]`;
  
  try {
    let story = await Story.findOne({ slug });
    if (story) {
      const existingCh = await Chapter.countDocuments({ storyId: story._id });
      if (existingCh >= (story.chapterCount || 0) && existingCh > 0) {
        return { status: 'skip', slug };
      }
    }

    await sleep(200 + Math.random() * 100);
    const html = await fetchPage(`${BASE_URL}/${slug}/`);
    if (!html) return { status: 'error', slug, error: 'fetch_story' };

    const $ = cheerio.load(html);
    const title = $('meta[property="og:title"]').attr('content') || $('h1').first().text().trim() || slug;
    const description = $('meta[property="og:description"]').attr('content') || '';
    const coverUrl = $('meta[property="og:image"]').attr('content') || '';
    const author = $('.info a, [itemprop="author"] a, .author-name').first().text().trim() || 'Unknown';
    const status = /hoàn thành|full|đã hoàn thành/i.test($.text()) ? 'completed' : 'ongoing';

    // Download cover image
    const coverImage = await downloadCover(coverUrl, slug);

    // Categories
    const categoryNames = [];
    $('ul.list-tag a, .category a, .tag-list a, .genre a, a[href*="the-loai"]').each((i, el) => {
      const name = $(el).text().trim();
      if (name) categoryNames.push(name);
    });
    const categoryIds = await getCategoryIds(categoryNames);

    // Get all chapter links
    const chapterLinks = [];
    const seenNums = new Set();
    
    function extractChLinks(pageHtml) {
      const $$ = cheerio.load(pageHtml);
      $$('a[href*="chuong-"]').each((i, el) => {
        const href = $$(el).attr('href') || '';
        const match = href.match(/chuong-(\d+)/);
        if (match) {
          const num = parseInt(match[1]);
          if (!seenNums.has(num)) {
            seenNums.add(num);
            chapterLinks.push({
              url: href.startsWith('http') ? href : BASE_URL + (href.startsWith('/') ? href : '/' + href),
              num
            });
          }
        }
      });
    }

    extractChLinks(html);

    let maxPage = 1;
    $('a[href*="trang-"]').each((i, el) => {
      const m = ($(el).attr('href') || '').match(/trang-(\d+)/);
      if (m) maxPage = Math.max(maxPage, parseInt(m[1]));
    });

    for (let p = 2; p <= maxPage; p++) {
      const pageHtml = await fetchPage(`${BASE_URL}/${slug}/trang-${p}/`);
      if (pageHtml) extractChLinks(pageHtml);
      await sleep(150);
    }

    chapterLinks.sort((a, b) => a.num - b.num);

    // Create or update story
    const storyData = {
      title, slug, author, description, coverImage,
      categories: categoryIds, status,
      chapterCount: chapterLinks.length,
      views: Math.floor(Math.random() * 50000) + 1000,
      crawlSource: 'truyenfull', crawlUrl: `${BASE_URL}/${slug}/`,
    };

    if (!story) {
      story = await Story.create(storyData);
    } else {
      if (coverImage) story.coverImage = coverImage;
      if (description) story.description = description;
      if (categoryIds.length) story.categories = categoryIds;
      story.chapterCount = chapterLinks.length;
      story.crawlSource = 'truyenfull';
      await story.save();
    }

    // Assign tags
    story.tags = assignTags(story);
    await story.save();

    console.log(`${tag} 📖 ${title} — ${chapterLinks.length} chapters ${coverImage ? '🖼' : ''}`);

    // Crawl chapters
    let saved = 0, skipped = 0, failed = 0;
    const BATCH = 3;
    
    for (let i = 0; i < chapterLinks.length; i += BATCH) {
      const batch = chapterLinks.slice(i, i + BATCH);
      const results = await Promise.all(batch.map(async (link) => {
        const exists = await Chapter.findOne({ storyId: story._id, chapterNumber: link.num });
        if (exists && exists.content && exists.content.length > 50) return 'skip';

        const chHtml = await fetchPage(link.url);
        if (!chHtml) return 'fail';

        const content = extractContent(chHtml);
        if (!content || content.length < 50) return 'fail';

        const $$ = cheerio.load(chHtml);
        let chTitle = $$('.chapter-title, h2').first().text().trim() || `Chương ${link.num}`;
        
        const wordCount = content.replace(/<[^>]*>/g, '').split(/\s+/).length;

        if (exists) {
          exists.content = content;
          exists.wordCount = wordCount;
          exists.title = chTitle;
          await exists.save();
        } else {
          await Chapter.create({
            storyId: story._id, chapterNumber: link.num,
            title: chTitle, content, wordCount,
            slug: `chuong-${link.num}`,
          });
        }
        return 'ok';
      }));

      for (const r of results) {
        if (r === 'ok') saved++;
        else if (r === 'skip') skipped++;
        else failed++;
      }

      if ((i + BATCH) % 50 === 0 || i + BATCH >= chapterLinks.length) {
        console.log(`${tag}   📝 ${Math.min(i + BATCH, chapterLinks.length)}/${chapterLinks.length} (${saved} saved, ${skipped} skip, ${failed} fail)`);
      }
      await sleep(100);
    }

    story.chapterCount = await Chapter.countDocuments({ storyId: story._id });
    story.lastCrawledAt = new Date();
    await story.save();

    totalStoriesSaved++;
    totalChaptersSaved += saved;
    return { status: 'done', slug, chapters: saved, skipped, failed };
  } catch (e) {
    totalErrors++;
    return { status: 'error', slug, error: e.message?.substring(0, 80) };
  }
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log(`✅ MongoDB connected | Workers: ${WORKERS}`);
  
  const slugFile = '/tmp/crawl-slugs.txt';
  if (!fs.existsSync(slugFile)) {
    console.log('❌ No slugs file');
    process.exit(1);
  }

  let allSlugs = fs.readFileSync(slugFile, 'utf-8').split('\n').filter(Boolean);
  const endIdx = END_IDX > 0 ? Math.min(END_IDX, allSlugs.length) : allSlugs.length;
  allSlugs = allSlugs.slice(START_IDX, endIdx);

  // Filter out complete stories
  const existingStories = await Story.find({ slug: { $in: allSlugs } }, 'slug chapterCount coverImage');
  const existingMap = new Map(existingStories.map(s => [s.slug, s]));
  
  const slugsToCrawl = [];
  for (const slug of allSlugs) {
    const existing = existingMap.get(slug);
    if (existing) {
      const ch = await Chapter.countDocuments({ storyId: existing._id });
      if (ch >= (existing.chapterCount || 0) && ch > 0) continue;
    }
    slugsToCrawl.push(slug);
  }
  console.log(`📋 ${slugsToCrawl.length}/${allSlugs.length} slugs need crawling`);

  const startTime = Date.now();
  
  for (let i = 0; i < slugsToCrawl.length; i += WORKERS) {
    const batch = slugsToCrawl.slice(i, i + WORKERS);
    const results = await Promise.all(batch.map((slug, idx) => crawlStory(slug, idx + 1)));
    
    for (const r of results) {
      if (r.status === 'done') console.log(`  ✅ ${r.slug} — ${r.chapters} ch`);
      else if (r.status === 'error') console.log(`  ❌ ${r.slug} — ${r.error}`);
    }

    const elapsed = (Date.now() - startTime) / 1000;
    const processed = i + batch.length;
    const rate = processed / elapsed;
    const eta = ((slugsToCrawl.length - processed) / rate / 3600).toFixed(1);
    console.log(`📊 ${processed}/${slugsToCrawl.length} stories | ${totalChaptersSaved} chapters | ${totalErrors} errors | ETA: ${eta}h`);
    
    await sleep(500);
  }

  console.log(`\n🏁 DONE: ${totalStoriesSaved} stories, ${totalChaptersSaved} chapters, ${totalErrors} errors`);
  console.log(`⏱️ Time: ${((Date.now() - startTime) / 60000).toFixed(1)} minutes`);
  await mongoose.disconnect();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
