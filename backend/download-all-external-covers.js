#!/usr/bin/env node
/**
 * download-all-external-covers.js — Download all external cover images to local storage
 * 
 * Usage:
 *   node download-all-external-covers.js [--limit 50] [--concurrent 5]
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const https = require('https');
const dotenv = require('dotenv');

dotenv.config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const COVERS_DIR = path.join(__dirname, 'public', 'covers');
const LIMIT = parseInt(process.argv.find(a => a.startsWith('--limit'))?.split('=')[1]) || 0; // 0 = all
const CONCURRENT = parseInt(process.argv.find(a => a.startsWith('--concurrent'))?.split('=')[1]) || 5;

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
};

let downloaded = 0;
let failed = 0;
let skipped = 0;

async function downloadImage(url, filepath) {
  try {
    const res = await axios.get(url, {
      responseType: 'arraybuffer',
      httpsAgent,
      headers,
      timeout: 30000,
      maxRedirects: 5,
    });
    
    fs.writeFileSync(filepath, res.data);
    return true;
  } catch (err) {
    console.error(`  ❌ Failed: ${err.code || err.message.substring(0, 50)}`);
    return false;
  }
}

async function processStory(story) {
  if (!story.coverImage || !story.coverImage.startsWith('http')) {
    skipped++;
    return;
  }

  const slug = story.slug;
  const url = story.coverImage;
  
  // Determine file extension from URL
  let ext = path.extname(url.split('?')[0]) || '.webp';
  if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext.toLowerCase())) {
    ext = '.webp';
  }
  
  const filename = `${slug}${ext}`;
  const filepath = path.join(COVERS_DIR, filename);
  
  // Check if already exists
  if (fs.existsSync(filepath)) {
    console.log(`⏭️  Skip (exists): ${story.title}`);
    skipped++;
    return;
  }
  
  console.log(`⬇️  Downloading: ${story.title} (${slug})`);
  
  const success = await downloadImage(url, filepath);
  
  if (success) {
    // Update DB to use local path
    const localPath = `/covers/${filename}`;
    await Story.updateOne({ _id: story._id }, { $set: { coverImage: localPath } });
    console.log(`✅ Saved: ${localPath}`);
    downloaded++;
  } else {
    failed++;
  }
}

async function downloadAllExternalCovers() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    // Ensure covers directory exists
    if (!fs.existsSync(COVERS_DIR)) {
      fs.mkdirSync(COVERS_DIR, { recursive: true });
      console.log(`📁 Created covers directory: ${COVERS_DIR}\n`);
    }
    
    // Find all stories with external covers (http or https)
    const query = {
      hidden: { $ne: true },
      coverImage: { $regex: /https?:\/\// },
    };
    
    const total = await Story.countDocuments(query);
    console.log(`📊 Found ${total} stories with external covers\n`);
    
    if (total === 0) {
      console.log('✅ All covers are already local!');
      process.exit(0);
    }
    
    // Fetch stories
    const stories = await Story.find(query)
      .select('_id slug title coverImage')
      .limit(LIMIT || 0)
      .lean();
    
    console.log(`🚀 Starting download (${stories.length} stories, concurrent: ${CONCURRENT})\n`);
    
    // Process with concurrency control
    let currentIndex = 0;
    
    async function worker() {
      while (currentIndex < stories.length) {
        const index = currentIndex++;
        const story = stories[index];
        await processStory(story);
      }
    }
    
    // Start workers
    const workers = Array.from({ length: Math.min(CONCURRENT, stories.length) }, () => worker());
    await Promise.all(workers);
    
    console.log('\n═══════════════════════════════════════');
    console.log('🎉 DOWNLOAD COMPLETED!');
    console.log('═══════════════════════════════════════');
    console.log(`✅ Downloaded: ${downloaded}`);
    console.log(`⏭️  Skipped: ${skipped}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`📊 Total: ${downloaded + skipped + failed}/${stories.length}`);
    console.log('');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

downloadAllExternalCovers();
