#!/usr/bin/env node
const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const axios = require('axios');
const https = require('https');
const cheerio = require('cheerio');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://sstruyen.net';
const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const GENRE_MAP = {
  'tien-hiep': 'tien-hiep', 'kiem-hiep': 'kiem-hiep', 'ngon-tinh': 'ngon-tinh',
  'do-thi': 'do-thi', 'huyen-huyen': 'huyen-huyen', 'khoa-huyen': 'khoa-huyen',
  'di-gioi': 'di-gioi', 'xuyen-khong': 'xuyen-khong', 'trong-sinh': 'trong-sinh',
  'co-dai': 'co-dai', 'he-thong': 'khac', 'hien-dai': 'do-thi',
  'huyen-nhuyen': 'huyen-huyen', 'linh-di': 'kinh-di', 'mat-the': 'khoa-huyen',
  'lich-su': 'lich-su', 'quan-su': 'quan-su', 'trinh-tham': 'trinh-tham',
  'kinh-di': 'kinh-di', 'dam-my': 'khac', 'dien-van': 'ngon-tinh',
  'doan-van': 'khac', 'dong-phuong': 'dong-nhan', 'gia-dau': 'ngon-tinh',
  'hai-huoc': 'khac', 'di-nang': 'khac', 'khac': 'khac',
  'nu-cuong': 'ngon-tinh', 'nu-phu': 'ngon-tinh', 'cung-dau': 'ngon-tinh',
  'xuyen-nhanh': 'xuyen-khong', 'bach-hop': 'khac', 'vong-du': 'khac',
  'truyen-teen': 'truyen-teen', 'light-novel': 'tieu-thuyet',
  'sac': 'ngon-tinh', 'truyen-sac': 'ngon-tinh', 'sung': 'ngon-tinh',
  'tham-hiem': 'khac', 'quan-truong': 'lich-su', 'phuong-tay': 'khac',
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await axios.get(url, { httpsAgent, headers, timeout: 25000 });
      return res.data;
    } catch (err) {
      if (i === retries - 1) throw err;
      await sleep(2000);
    }
  }
}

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

async function getAllChapterLinks(slug, totalPages) {
  const allChapters = [];
  const seen = new Set();
  for (let page = 1; page <= totalPages; page++) {
    const url = page === 1 ? `${BASE_URL}/truyen/${slug}` : `${BASE_URL}/truyen/${slug}/page/${page}`;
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
            allChapters.push({
              number: num,
              url: href.startsWith('http') ? href : `${BASE_URL}${href}`,
              title: $(this).text().trim() || `Chương ${num}`,
            });
          }
        }
      });
      await sleep(150);
    } catch (err) {
      console.log(`  ⚠️ Error page ${page}: ${err.message}`);
    }
  }
  allChapters.sort((a, b) => a.number - b.number);
  return allChapters;
}

async function fetchChapterContent(url) {
  try {
    const html = await fetchPage(url);
    const $ = cheerio.load(html);
    return $('.chapter-content').html() || '';
  } catch { return ''; }
}

async function crawlStory(slug) {
  const url = `${BASE_URL}/truyen/${slug}`;
  console.log(`📖 Crawling: ${slug}`);

  const html = await fetchPage(url);
  const $ = cheerio.load(html);

  // Parse JSON-LD
  let data = { slug, sourceUrl: url };
  const jsonLd = $('script[type="application/ld+json"]').html();
  if (jsonLd) {
    try {
      const ld = JSON.parse(jsonLd);
      data.title = ld.name || '';
      data.description = ld.description || '';
      data.coverImage = ld.image || '';
      data.author = (ld.author && ld.author[0] && ld.author[0].name) || '';
      data.genres = ld.genre || [];
    } catch {}
  }

  // Fallbacks
  if (!data.title) data.title = $('h1').first().text().trim();
  if (!data.author) {
    $('a[href*="/tac-gia/"]').each(function () { data.author = $(this).text().trim(); return false; });
  }

  // Status
  data.status = 'ongoing';
  const bodyText = $('body').text();
  if (bodyText.includes('Hoàn thành') || bodyText.includes('Full')) {
    data.status = 'completed';
  }

  // Pagination
  let maxPage = 1;
  $('a[href*="/page/"]').each(function () {
    const match = ($(this).attr('href') || '').match(/\/page\/(\d+)/);
    if (match) maxPage = Math.max(maxPage, parseInt(match[1]));
  });

  const categoryIds = await mapGenresToCategories(data.genres);
  console.log(`  Title: ${data.title}, Author: ${data.author}, Status: ${data.status}`);
  console.log(`  Genres: ${data.genres.join(', ')} → Categories: ${categoryIds.length}`);
  console.log(`  Total chapter pages: ${maxPage}`);

  // Check if story already exists
  let story = await Story.findOne({ crawlUrl: url });
  if (story) {
    console.log(`  📌 Story exists (ID: ${story._id})`);
    story.title = data.title || story.title;
    story.author = data.author || story.author;
    story.description = data.description || story.description;
    story.coverImage = data.coverImage || story.coverImage;
    story.status = data.status;
    if (categoryIds.length > 0) story.categories = categoryIds;
    story.lastCrawledAt = new Date();
  } else {
    story = new Story({
      title: data.title,
      author: data.author || 'Unknown',
      description: data.description || '',
      coverImage: data.coverImage || '',
      categories: categoryIds,
      status: data.status,
      crawlSource: 'sstruyen',
      crawlUrl: url,
      lastCrawledAt: new Date(),
      tags: ['moi-cap-nhat'],
    });
  }
  await story.save();
  console.log(`  ✅ Story saved: ${story.title}`);

  // Get all chapters
  const chapters = await getAllChapterLinks(slug, maxPage);
  console.log(`  📚 Total chapters found: ${chapters.length}`);

  const existingChapters = await Chapter.find({ storyId: story._id }, 'chapterNumber');
  const existingNums = new Set(existingChapters.map(c => c.chapterNumber));
  const newChapters = chapters.filter(ch => !existingNums.has(ch.number));
  console.log(`  Existing: ${existingNums.size}, New: ${newChapters.length}`);

  let saved = 0;
  for (const ch of newChapters) {
    const content = await fetchChapterContent(ch.url);
    if (!content || content.length < 50) {
      console.log(`  ⚠️ Empty content for ch.${ch.number}`);
      continue;
    }
    await Chapter.create({
      storyId: story._id,
      title: ch.title || `Chương ${ch.number}`,
      slug: `chuong-${ch.number}`,
      chapterNumber: ch.number,
      content,
      wordCount: content.replace(/<[^>]*>/g, '').trim().length,
    });
    saved++;
    if (saved % 20 === 0) console.log(`  📝 ${saved}/${newChapters.length} chapters`);
    await sleep(150);
  }

  story.chapterCount = chapters.length;
  story.lastCrawledAt = new Date();
  await story.save();
  console.log(`  ✅ Done! ${saved} chapters saved. Total: ${chapters.length}`);
  return story;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('📦 Connected to MongoDB');

  // Test with one story
  await crawlStory('hoa-son-tien-mon');

  await mongoose.disconnect();
  console.log('🏁 Done');
}

main().catch(e => { console.error(e); process.exit(1); });