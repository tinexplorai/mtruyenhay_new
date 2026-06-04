#!/usr/bin/env node
/**
 * fix-missing-covers.js
 * Download cover images for stories that have no coverImage.
 * Tries truyenfull.today first, then sstruyen.net as fallback.
 */

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const https = require('https');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const coversDir = path.join(__dirname, 'public', 'covers');

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });

const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
};

async function searchTruyenfull(title, slug) {
  try {
    // Try searching by slug on truyenfull
    const searchUrl = `https://truyenfull.today/${slug}/`;
    console.log(`  [TF] Trying: ${searchUrl}`);
    const res = await axios.get(searchUrl, { httpsAgent, headers, timeout: 10000 });
    const $ = require('cheerio').load(res.data);
    
    let coverImage = '';
    // Look for og:image
    const ogImage = $('meta[property="og:image"]').attr('content');
    if (ogImage) coverImage = ogImage;
    
    // Fallback: look for book cover image
    if (!coverImage) {
      $('.book img, .truyen-cover img, .cover img, .entry-cover img').each(function() {
        const src = $(this).attr('src') || $(this).attr('data-src') || '';
        if (src && !src.includes('data:image')) {
          coverImage = src;
          return false;
        }
      });
    }
    
    return coverImage;
  } catch (err) {
    return null;
  }
}

async function searchSstruyen(title, slug) {
  try {
    const searchUrl = `https://sstruyen.net/truyen/${slug}/`;
    console.log(`  [SS] Trying: ${searchUrl}`);
    const res = await axios.get(searchUrl, { httpsAgent, headers, timeout: 10000 });
    const $ = require('cheerio').load(res.data);
    
    let coverImage = '';
    const ogImage = $('meta[property="og:image"]').attr('content');
    if (ogImage) coverImage = ogImage;
    
    if (!coverImage) {
      $('.story-cover img, .cover img, .book-cover img').each(function() {
        const src = $(this).attr('src') || $(this).attr('data-src') || '';
        if (src && !src.includes('data:image')) {
          coverImage = src;
          return false;
        }
      });
    }
    
    return coverImage;
  } catch (err) {
    return null;
  }
}

async function downloadImage(url, filepath) {
  const client = url.startsWith('https') ? https : require('http');
  return new Promise((resolve, reject) => {
    client.get(url, { headers: { 'User-Agent': headers['User-Agent'] }, timeout: 15000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        // Follow redirect
        downloadImage(res.headers.location, filepath).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const stream = fs.createWriteStream(filepath);
      res.pipe(stream);
      stream.on('finish', () => {
        // Check file size - less than 1KB is probably an error
        const stats = fs.statSync(filepath);
        if (stats.size < 1024) {
          fs.unlinkSync(filepath);
          reject(new Error('File too small (< 1KB), likely error'));
          return;
        }
        resolve();
      });
      stream.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  const Story = mongoose.model('Story', new mongoose.Schema({}, { strict: false, collection: 'stories' }));
  
  const stories = await Story.find({
    $or: [{ coverImage: '' }, { coverImage: null }, { coverImage: { $exists: false } }]
  }).lean();
  
  console.log(`Found ${stories.length} stories without cover\n`);
  
  let fixed = 0, failed = 0;
  
  for (const story of stories) {
    console.log(`[${story.slug}] ${story.title}`);
    
    let coverUrl = null;
    
    // Try truyenfull first
    coverUrl = await searchTruyenfull(story.title, story.slug);
    
    // If not found, try sstruyen
    if (!coverUrl) {
      coverUrl = await searchSstruyen(story.title, story.slug);
    }
    
    if (!coverUrl) {
      console.log(`  ❌ No cover found for: ${story.title}`);
      failed++;
      continue;
    }
    
    console.log(`  🖼️  Found: ${coverUrl.substring(0, 80)}`);
    
    // Determine extension
    const ext = coverUrl.match(/\.(jpg|jpeg|png|webp|gif)/i)?.[1] || 'jpg';
    const filename = `${story.slug}.${ext}`;
    const filepath = path.join(coversDir, filename);
    
    try {
      await downloadImage(coverUrl, filepath);
      const localPath = `/covers/${filename}`;
      await Story.updateOne({ _id: story._id }, { $set: { coverImage: localPath } });
      console.log(`  ✅ Saved: ${localPath}`);
      fixed++;
    } catch (err) {
      console.log(`  ❌ Download failed: ${err.message}`);
      failed++;
    }
    
    // Delay between requests
    await new Promise(r => setTimeout(r, 500));
  }
  
  console.log(`\nDone! Fixed: ${fixed}, Failed: ${failed}`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
