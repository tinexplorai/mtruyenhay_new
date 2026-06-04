#!/usr/bin/env node
/**
 * fix-missing-covers-3.js — Download covers for 3 stories without covers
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
    fs.writeFileSync(filepath, res.data);
    return true;
  } catch (err) {
    console.error(`  ❌ Download failed: ${err.message}`);
    return false;
  }
}

async function fixStory(slug, searchUrl) {
  console.log(`\n🔍 Fixing: ${slug}`);
  
  const story = await Story.findOne({ slug });
  if (!story) {
    console.log(`  ❌ Story not found!`);
    return false;
  }
  
  if (story.coverImage) {
    console.log(`  ⏭️  Already has cover: ${story.coverImage}`);
    return true;
  }
  
  // Fetch search page
  const html = await fetchPage(searchUrl);
  if (!html) return false;
  
  const $ = cheerio.load(html);
  
  // Try to find cover image
  let coverUrl = null;
  
  // Try different selectors
  coverUrl = $('.book-cover img').attr('src') ||
             $('.cover img').attr('src') ||
             $('img[alt*="' + story.title + '"]').attr('src') ||
             $('meta[property="og:image"]').attr('content');
  
  if (!coverUrl) {
    console.log(`  ❌ Could not find cover on ${searchUrl}`);
    return false;
  }
  
  // Normalize URL
  if (coverUrl.startsWith('//')) coverUrl = 'https:' + coverUrl;
  if (!coverUrl.startsWith('http')) {
    const baseUrl = new URL(searchUrl);
    coverUrl = new URL(coverUrl, baseUrl.origin).href;
  }
  
  console.log(`  📷 Found cover: ${coverUrl}`);
  
  // Download
  const ext = path.extname(coverUrl.split('?')[0]) || '.webp';
  const filename = `${slug}${ext}`;
  const filepath = path.join(COVERS_DIR, filename);
  
  if (fs.existsSync(filepath)) {
    console.log(`  ⏭️  File exists, using cached`);
  } else {
    const success = await downloadImage(coverUrl, filepath);
    if (!success) return false;
  }
  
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
    
    // 3 stories without covers
    const stories = [
      {
        slug: 'ga-kim-thoa-tieu-giai-nhan',
        searchUrl: 'https://sstruyen.net/tim-kiem?keyword=Gả+Kim+Thoa',
      },
      {
        slug: 'xuyen-sach-thanh-me-ke-nha-giau-nhung-lai-lam-chu-nhiem-giao-duc',
        searchUrl: 'https://sstruyen.net/tim-kiem?keyword=Xuyên+Sách+Thành+Mẹ+Kế',
      },
      {
        slug: 'xuyen-khong-nu-phu-tu-tien-chi-dam-me-my-thuc',
        searchUrl: 'https://sstruyen.net/tim-kiem?keyword=Nữ+Phụ+Tu+Tiên',
      },
    ];
    
    let success = 0;
    for (const s of stories) {
      const result = await fixStory(s.slug, s.searchUrl);
      if (result) success++;
      await new Promise(r => setTimeout(r, 500)); // Delay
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
