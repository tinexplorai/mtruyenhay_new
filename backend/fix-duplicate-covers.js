#!/usr/bin/env node
/**
 * fix-duplicate-covers.js — Find unique covers for stories with duplicate placeholder images
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');
const https = require('https');
const dotenv = require('dotenv');

dotenv.config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const COVERS_DIR = path.join(__dirname, 'public', 'covers');

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

// Known placeholder patterns to avoid
const PLACEHOLDER_PATTERNS = [
  'poster.png',
  'placeholder',
  'no-image',
  'default-cover',
];

function isPlaceholder(url) {
  return PLACEHOLDER_PATTERNS.some(p => url.toLowerCase().includes(p));
}

async function fetchPage(url) {
  try {
    const res = await axios.get(url, { httpsAgent, headers, timeout: 15000, maxRedirects: 3 });
    return res.data;
  } catch (err) {
    console.error(`  ❌ Fetch failed: ${err.message}`);
    return null;
  }
}

async function downloadImage(url, filepath) {
  try {
    const res = await axios.get(url, {
      responseType: 'arraybuffer',
      httpsAgent,
      headers: { ...headers, 'Accept': 'image/webp,image/*,*/*;q=0.8' },
      timeout: 20000,
    });
    
    // Check if image is too small (likely placeholder)
    if (res.data.length < 5000) {
      console.error(`  ⚠️  Image too small (${res.data.length} bytes), likely placeholder`);
      return false;
    }
    
    fs.writeFileSync(filepath, res.data);
    return true;
  } catch (err) {
    console.error(`  ❌ Download failed: ${err.message}`);
    return false;
  }
}

async function searchCoverOnSstruyen(storyTitle) {
  const searchUrl = `https://sstruyen.net/tim-kiem?keyword=${encodeURIComponent(storyTitle.substring(0, 30))}`;
  console.log(`  🔍 Searching: ${searchUrl}`);
  
  const html = await fetchPage(searchUrl);
  if (!html) return null;
  
  const $ = cheerio.load(html);
  
  // Try to find book cover in search results
  let coverUrl = null;
  
  // Look for book items in search results
  $('.book-item, .story-item, .col-book').each((i, el) => {
    const title = $(el).find('.book-title, .story-title, h3').text().toLowerCase();
    if (title.includes(storyTitle.toLowerCase().substring(0, 20))) {
      coverUrl = $(el).find('img').attr('src') || $(el).find('.book-cover img').attr('src');
      return false;
    }
  });
  
  // Fallback: first book cover in results
  if (!coverUrl) {
    coverUrl = $('.book-cover img').first().attr('src') ||
               $('.cover img').first().attr('src');
  }
  
  // Normalize URL
  if (coverUrl && coverUrl.startsWith('//')) coverUrl = 'https:' + coverUrl;
  if (coverUrl && !coverUrl.startsWith('http')) {
    const baseUrl = new URL(searchUrl);
    coverUrl = new URL(coverUrl, baseUrl.origin).href;
  }
  
  if (coverUrl && isPlaceholder(coverUrl)) {
    console.log(`  ⚠️  Found placeholder, skipping`);
    return null;
  }
  
  return coverUrl;
}

async function fixStory(slug, storyTitle) {
  console.log(`\n🔧 Fixing: ${storyTitle}`);
  
  const story = await Story.findOne({ slug });
  if (!story) {
    console.log(`  ❌ Story not found!`);
    return false;
  }
  
  // Search for cover
  const coverUrl = await searchCoverOnSstruyen(storyTitle);
  if (!coverUrl) {
    console.log(`  ❌ Could not find unique cover`);
    return false;
  }
  
  console.log(`  📷 Found: ${coverUrl}`);
  
  // Download with unique filename
  const ext = path.extname(coverUrl.split('?')[0]) || '.webp';
  const filename = `${slug}${ext}`;
  const filepath = path.join(COVERS_DIR, filename);
  
  // Remove old file if exists
  const oldFiles = [
    path.join(COVERS_DIR, `${slug}.png`),
    path.join(COVERS_DIR, `${slug}.webp`),
    path.join(COVERS_DIR, `${slug}.jpg`),
  ];
  oldFiles.forEach(f => {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  });
  
  const success = await downloadImage(coverUrl, filepath);
  if (!success) return false;
  
  // Update DB
  const localPath = `/covers/${filename}`;
  await Story.updateOne({ _id: story._id }, { $set: { coverImage: localPath } });
  console.log(`  ✅ Saved: ${localPath}`);
  
  return true;
}

async function main() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    if (!fs.existsSync(COVERS_DIR)) {
      fs.mkdirSync(COVERS_DIR, { recursive: true });
    }
    
    // Stories with duplicate placeholder covers
    // These got the same poster.png from sstruyen
    const stories = [
      {
        slug: 'ga-kim-thoa-tieu-giai-nhan',
        title: 'Gả Kim Thoa',
      },
      {
        slug: 'xuyen-sach-thanh-me-ke-nha-giau-nhung-lai-lam-chu-nhiem-giao-duc',
        title: 'Xuyên Sách Thành Mẹ Kế',
      },
      {
        slug: 'xuyen-khong-nu-phu-tu-tien-chi-dam-me-my-thuc',
        title: 'Nữ Phụ Tu Tiên',
      },
    ];
    
    let success = 0;
    for (const s of stories) {
      const result = await fixStory(s.slug, s.title);
      if (result) success++;
      await new Promise(r => setTimeout(r, 1000)); // Delay between requests
    }
    
    console.log('\n═══════════════════════════════════════');
    console.log(`🎉 COMPLETED: ${success}/${stories.length} covers fixed!`);
    console.log('═══════════════════════════════════════\n');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

main();
