const axios = require('axios');
const https = require('https');
const cheerio = require('cheerio');
const mongoose = require('mongoose');
const Story = require('./models/Story');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://truyenfull.today';
const COVERS_DIR = path.join(__dirname, 'public', 'covers');

const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
const client = axios.create({ httpsAgent, timeout: 15000, headers: {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
}});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function searchAndDownload(title, slug) {
  try {
    // Search truyenfull for the story
    const searchUrl = BASE_URL + '/tim-kiem/?tukie=' + encodeURIComponent(title);
    const r = await client.get(searchUrl);
    const $ = cheerio.load(r.data);
    
    // Find first search result link
    let storyUrl = '';
    $('a[href*="truyenfull.today/"]').each((i, el) => {
      const href = $(el).attr('href') || '';
      if (href.includes('truyenfull.today/') && !href.includes('tim-kiem') && !href.includes('the-loai') && !href.includes('danh-sach') && href !== BASE_URL + '/') {
        storyUrl = href;
        return false;
      }
    });
    
    if (!storyUrl) {
      console.log('  ❌', slug, '- search found nothing');
      return null;
    }
    
    // Fetch story page
    await sleep(500);
    const storyR = await client.get(storyUrl);
    const $$ = cheerio.load(storyR.data);
    const coverUrl = $$('meta[property="og:image"]').attr('content') || '';
    if (!coverUrl) return null;
    
    const ext = coverUrl.match(/\.(jpg|jpeg|png|webp)/)?.[1] || 'jpg';
    const filename = slug + '.' + ext;
    const filepath = path.join(COVERS_DIR, filename);
    
    if (fs.existsSync(filepath)) return '/covers/' + filename;
    
    const imgRes = await client.get(coverUrl, { responseType: 'arraybuffer' });
    if (imgRes.data && imgRes.data.length > 500) {
      fs.writeFileSync(filepath, imgRes.data);
      return '/covers/' + filename;
    }
  } catch(e) {
    console.log('  ❌', slug, '-', e.message?.substring(0, 50));
  }
  return null;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  
  const stories = await Story.find({ coverImage: '' }).lean();
  console.log(stories.length + ' stories without covers');
  
  let done = 0;
  for (const s of stories) {
    console.log('Searching:', s.title);
    const cover = await searchAndDownload(s.title, s.slug);
    if (cover) {
      await Story.updateOne({ _id: s._id }, { $set: { coverImage: cover } });
      const tags = [...new Set([...(s.tags || []), 'de-xuat'])];
      await Story.updateOne({ _id: s._id }, { $set: { tags } });
      done++;
      console.log('  ✅ Found!', cover);
    }
    await sleep(1000);
  }
  
  console.log('\nDone:', done, '/', stories.length);
  await mongoose.disconnect();
}

main().catch(e => console.error(e));
