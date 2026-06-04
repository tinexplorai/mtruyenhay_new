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

async function searchStory(title) {
  try {
    const r = await client.get(BASE_URL + '/search?q=' + encodeURIComponent(title));
    const $ = cheerio.load(r.data);
    
    // Find search result links
    const results = [];
    $('a').each((i, el) => {
      const href = $(el).attr('href') || '';
      const text = $(el).text().trim();
      if (href.startsWith(BASE_URL + '/') && !href.includes('/search') && !href.includes('/the-loai') && !href.includes('/danh-sach') && text.length > 5) {
        results.push({ href, text: text.substring(0, 80) });
      }
    });
    
    // Also check for story list items
    $('.story-item a, .result-item a, .list-truyen a, .search-result a').each((i, el) => {
      const href = $(el).attr('href') || '';
      if (href) results.push({ href, text: $(el).text().trim().substring(0, 80) });
    });
    
    return results.slice(0, 5);
  } catch(e) {
    return [];
  }
}

async function downloadCover(storyUrl, slug) {
  try {
    const r = await client.get(storyUrl);
    const $ = cheerio.load(r.data);
    const coverUrl = $('meta[property="og:image"]').attr('content') || '';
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
  } catch(e) {}
  return null;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  
  const stories = await Story.find({ coverImage: '' }).lean();
  console.log(stories.length + ' stories without covers');
  
  let done = 0;
  for (const s of stories) {
    console.log('\nSearching:', s.title);
    const results = await searchStory(s.title);
    
    if (results.length > 0) {
      console.log('  Found', results.length, 'results');
      for (const r of results) {
        console.log('   ', r.href, '-', r.text);
      }
      // Try first result
      const cover = await downloadCover(results[0].href, s.slug);
      if (cover) {
        await Story.updateOne({ _id: s._id }, { $set: { coverImage: cover } });
        const tags = [...new Set([...(s.tags || []), 'de-xuat'])];
        await Story.updateOne({ _id: s._id }, { $set: { tags } });
        done++;
        console.log('  ✅', cover);
      }
    } else {
      console.log('  ❌ No results');
    }
    await sleep(1000);
  }
  
  console.log('\nDone:', done, '/', stories.length);
  await mongoose.disconnect();
}

main().catch(e => console.error(e));
