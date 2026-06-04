#!/usr/bin/env node
/**
 * Crawl chapters for a single existing story that has 0 chapters in DB.
 * Usage: node crawl-one-story.js <slug>
 */
const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await axios.get(url, { httpsAgent, headers, timeout: 25000, maxRedirects: 5 });
      return res.data;
    } catch (err) {
      if (i === retries - 1) throw err;
      await sleep(3000);
    }
  }
}

function parseStoryPage(html, slug) {
  const $ = cheerio.load(html);
  const title = $('h1.story-title, h1.title, h1').first().text().trim();
  const totalChapterPages = parseInt($('ul.pagination li').last().prev().text()) || 1;
  return { title, totalChapterPages };
}

async function getChapterList(slug, totalPages) {
  const chapters = [];
  const maxPages = Math.min(totalPages, 50); // safety limit
  
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://sstruyen.net/truyen/${slug}${page > 1 ? '?page=' + page : ''}`;
    try {
      const html = await fetchPage(url);
      const $ = cheerio.load(html);
      
      $('ul.list-chapter li a, .chapter-list a, .list-chapters a').each((_, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().trim();
        if (href && text) {
          const numMatch = text.match(/(\d+)/);
          chapters.push({
            url: href.startsWith('http') ? href : `https://sstruyen.net${href}`,
            title: text,
            chapterNumber: numMatch ? parseInt(numMatch[1]) : chapters.length + 1,
          });
        }
      });
      
      if (page % 10 === 0) console.log(`  📖 Chapter list page ${page}/${maxPages}`);
      await sleep(500);
    } catch (err) {
      console.error(`  ⚠️ Error fetching chapter list page ${page}: ${err.message}`);
    }
  }
  
  return chapters;
}

async function fetchChapterContent(url) {
  try {
    const html = await fetchPage(url);
    const $ = cheerio.load(html);
    return $('.chapter-content, .content-story, #content-story').html() || '';
  } catch (err) {
    console.error(`  ⚠️ Error fetching chapter: ${err.message}`);
    return '';
  }
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error('Usage: node crawl-one-story.js <slug>');
    process.exit(1);
  }

  await mongoose.connect(MONGODB_URI);
  console.log('📦 Connected to MongoDB');

  const story = await Story.findOne({ slug });
  if (!story) {
    console.error(`❌ Story not found: ${slug}`);
    process.exit(1);
  }

  const existingChapters = await Chapter.countDocuments({ storyId: story._id });
  console.log(`📖 "${story.title}" — ${story.chapterCount} chapters declared, ${existingChapters} in DB`);

  if (existingChapters > 0) {
    console.log(`✅ Already has ${existingChapters} chapters, skipping`);
    process.exit(0);
  }

  // Determine crawl source
  let baseUrl;
  if (story.crawlSource === 'sstruyen') {
    const storySlug = story.crawlUrl ? story.crawlUrl.split('/truyen/').pop() : slug;
    baseUrl = `https://sstruyen.net/truyen/${storySlug}`;
  } else if (story.crawlSource === 'truyenfull') {
    baseUrl = story.crawlUrl || `https://truyenfull.today/truyen/${slug}`;
  } else {
    baseUrl = story.crawlUrl;
  }

  console.log(`🔗 Fetching from: ${baseUrl}`);

  // Get chapter list
  const html = await fetchPage(baseUrl);
  const data = parseStoryPage(html, slug);
  console.log(`📄 Story: "${data.title}", ${data.totalChapterPages} chapter pages`);

  const chapters = await getChapterList(
    story.crawlSource === 'sstruyen' ? (story.crawlUrl ? story.crawlUrl.split('/truyen/').pop() : slug) : slug,
    data.totalChapterPages
  );

  console.log(`📚 Found ${chapters.length} chapters to fetch`);

  if (chapters.length === 0) {
    console.log('⚠️ No chapters found');
    process.exit(0);
  }

  // Fetch and save chapters
  let saved = 0, errors = 0;
  const BATCH = 10;

  for (let i = 0; i < chapters.length; i += BATCH) {
    const batch = chapters.slice(i, i + BATCH);
    const promises = batch.map(async (ch) => {
      try {
        const content = await fetchChapterContent(ch.url);
        if (!content || content.length < 50) return null;
        
        return {
          storyId: story._id,
          chapterNumber: ch.chapterNumber,
          title: ch.title,
          slug: `chuong-${ch.chapterNumber}`,
          content,
          views: 0,
        };
      } catch (err) {
        return null;
      }
    });

    const results = await Promise.all(promises);
    for (const doc of results) {
      if (doc) {
        try {
          await Chapter.create(doc);
          saved++;
        } catch (e) {
          // Duplicate key, skip
          if (e.code !== 11000) errors++;
        }
      } else {
        errors++;
      }
    }

    if ((i + BATCH) % 50 === 0 || i + BATCH >= chapters.length) {
      console.log(`  📝 ${Math.min(i + BATCH, chapters.length)}/${chapters.length} — saved: ${saved}, errors: ${errors}`);
    }
    await sleep(1000);
  }

  // Update story
  story.chapterCount = saved;
  story.lastCrawledAt = new Date();
  await story.save();
  console.log(`\n✅ Done! Saved ${saved} chapters, ${errors} errors`);

  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});