#!/usr/bin/env node
/**
 * sync-covers-to-local.js — Sync all external cover URLs to local paths
 * Scans covers directory and updates DB to use /covers/... paths
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const COVERS_DIR = path.join(__dirname, 'public', 'covers');

async function syncCoversToLocal() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    // Get all cover files
    const files = fs.readdirSync(COVERS_DIR);
    console.log(`📁 Found ${files.length} cover files in ${COVERS_DIR}\n`);
    
    // Build map: slug -> local path
    const slugToPath = {};
    files.forEach(file => {
      if (file.startsWith('.') || !/\.(webp|png|jpg|jpeg|gif)$/i.test(file)) return;
      
      // Extract slug (remove extension)
      const extMatch = file.match(/^(.+)\.(webp|png|jpg|jpeg|gif)$/i);
      if (!extMatch) return;
      
      const slug = extMatch[1];
      const localPath = `/covers/${file}`;
      slugToPath[slug] = localPath;
    });
    
    console.log(`🗺️  Mapped ${Object.keys(slugToPath).length} slugs to local paths\n`);
    
    // Find stories with external covers that have local files
    let updated = 0;
    let skipped = 0;
    let notFound = 0;
    
    const stories = await Story.find({
      hidden: { $ne: true },
      coverImage: { $regex: /https?:\/\// },
    }).select('_id slug title coverImage').lean();
    
    console.log(`🔍 Found ${stories.length} stories with external covers\n`);
    
    for (const story of stories) {
      const localPath = slugToPath[story.slug];
      
      if (localPath) {
        // Update DB
        await Story.updateOne(
          { _id: story._id },
          { $set: { coverImage: localPath } }
        );
        console.log(`✅ ${story.title} → ${localPath}`);
        updated++;
      } else {
        console.log(`⚠️  ${story.title} - No local file found`);
        notFound++;
      }
    }
    
    console.log('\n═══════════════════════════════════════');
    console.log('🎉 SYNC COMPLETED!');
    console.log('═══════════════════════════════════════');
    console.log(`✅ Updated: ${updated}`);
    console.log(`⚠️  Not found: ${notFound}`);
    console.log(`📊 Total: ${updated + notFound}/${stories.length}`);
    console.log('');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

syncCoversToLocal();
