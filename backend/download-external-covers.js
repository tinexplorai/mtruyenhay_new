const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const coversDir = path.join(__dirname, 'public', 'covers');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay');
  const Story = mongoose.model('Story', new mongoose.Schema({}, { strict: false, collection: 'stories' }));
  
  const stories = await Story.find({ coverImage: /^https?:\/\// }).select('title slug coverImage');
  console.log(`Found ${stories.length} stories with external cover URLs`);
  
  let downloaded = 0, failed = 0;
  
  for (const story of stories) {
    const url = story.coverImage;
    const ext = url.match(/\.(jpg|jpeg|png|webp|gif)/i)?.[1] || 'jpg';
    const filename = `${story.slug}.${ext}`;
    const filepath = path.join(coversDir, filename);
    
    // Skip if already downloaded
    if (fs.existsSync(filepath)) {
      // Update DB to local path
      const localPath = `/covers/${filename}`;
      await Story.updateOne({ _id: story._id }, { $set: { coverImage: localPath } });
      console.log(`[SKIP] ${story.title} → already downloaded`);
      downloaded++;
      continue;
    }
    
    try {
      await new Promise((resolve, reject) => {
        const client = url.startsWith('https') ? https : http;
        client.get(url, { timeout: 10000 }, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            // Follow redirect
            client.get(res.headers.location, { timeout: 10000 }, (res2) => {
              if (res2.statusCode !== 200) return reject(new Error(`HTTP ${res2.statusCode}`));
              const stream = fs.createWriteStream(filepath);
              res2.pipe(stream);
              stream.on('finish', resolve);
              stream.on('error', reject);
            }).on('error', reject);
          } else if (res.statusCode === 200) {
            const stream = fs.createWriteStream(filepath);
            res.pipe(stream);
            stream.on('finish', resolve);
            stream.on('error', reject);
          } else {
            reject(new Error(`HTTP ${res.statusCode}`));
          }
        }).on('error', reject);
      });
      
      const localPath = `/covers/${filename}`;
      await Story.updateOne({ _id: story._id }, { $set: { coverImage: localPath } });
      console.log(`[OK] ${story.title} → ${localPath}`);
      downloaded++;
    } catch (err) {
      console.log(`[FAIL] ${story.title} → ${err.message}`);
      failed++;
    }
    
    // Small delay
    await new Promise(r => setTimeout(r, 200));
  }
  
  console.log(`\nDone! Downloaded: ${downloaded}, Failed: ${failed}`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
