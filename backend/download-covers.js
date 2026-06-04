#!/usr/bin/env node
const mongoose = require('mongoose');
const Story = require('./models/Story');
const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://truyenfull.today';
const COVERS_DIR = path.join(__dirname, 'public', 'covers');

if (!fs.existsSync(COVERS_DIR)) fs.mkdirSync(COVERS_DIR, { recursive: true });

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const client = axios.create({ httpsAgent, timeout: 15000, headers: {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function downloadCover(slug) {
  try {
    // Try direct slug URL first
    const url = `${BASE_URL}/${slug}/`;
    const r = await client.get(url);
    const $ = cheerio.load(r.data);
    let coverUrl = $('meta[property="og:image"]').attr('content') || '';
    if (!coverUrl) return null;
    
    const ext = coverUrl.match(/\.(jpg|jpeg|png|webp)/)?.[1] || 'jpg';
    const filename = `${slug}.${ext}`;
    const filepath = path.join(COVERS_DIR, filename);
    
    if (fs.existsSync(filepath)) return `/covers/${filename}`;
    
    const imgRes = await client.get(coverUrl, { responseType: 'arraybuffer' });
    if (imgRes.data && imgRes.data.length > 500) {
      fs.writeFileSync(filepath, imgRes.data);
      return `/covers/${filename}`;
    }
  } catch (e) {
    // Try with "truyen-" prefix as fallback
    try {
      const url2 = `${BASE_URL}/truyen-${slug}/`;
      const r2 = await client.get(url2);
      const $2 = cheerio.load(r2.data);
      let coverUrl2 = $2('meta[property="og:image"]').attr('content') || '';
      if (!coverUrl2) return null;
      
      const ext = coverUrl2.match(/\.(jpg|jpeg|png|webp)/)?.[1] || 'jpg';
      const filename = `${slug}.${ext}`;
      const filepath = path.join(COVERS_DIR, filename);
      
      if (fs.existsSync(filepath)) return `/covers/${filename}`;
      
      const imgRes2 = await client.get(coverUrl2, { responseType: 'arraybuffer' });
      if (imgRes2.data && imgRes2.data.length > 500) {
        fs.writeFileSync(filepath, imgRes2.data);
        return `/covers/${filename}`;
      }
    } catch (e2) { /* ignore */ }
  }
  return null;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected');
  
  const stories = await Story.find({ coverImage: '' }).lean();
  console.log(`📚 ${stories.length} stories need covers`);
  
  let done = 0, failed = 0;
  const BATCH = 2; // Smaller batch to avoid 503
  
  for (let i = 0; i < stories.length; i += BATCH) {
    const batch = stories.slice(i, i + BATCH);
    const results = await Promise.all(batch.map(async (s) => {
      const cover = await downloadCover(s.slug);
      if (cover) {
        await Story.updateOne({ _id: s._id }, { $set: { coverImage: cover } });
        // Also add de-xuat tag if not present
        const tags = [...new Set([...(s.tags || []), 'de-xuat'])];
        await Story.updateOne({ _id: s._id }, { $set: { tags } });
        return 'ok';
      }
      return 'fail';
    }));
    
    for (const r of results) {
      if (r === 'ok') done++;
      else failed++;
    }
    
    if ((i + BATCH) % 10 === 0 || i + BATCH >= stories.length) {
      console.log(`📄 ${Math.min(i + BATCH, stories.length)}/${stories.length} (${done} done, ${failed} fail)`);
    }
    await sleep(500); // Longer delay to avoid 503
  }
  
  console.log(`\n✅ Done: ${done} covers downloaded, ${failed} failed`);
  await mongoose.disconnect();
}

main().catch(e => console.error(e));
