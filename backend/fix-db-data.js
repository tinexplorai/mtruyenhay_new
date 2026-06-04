#!/usr/bin/env node
/**
 * fix-db-data.js
 * Fix all data issues:
 * 1. Deduplicate categories in stories (same ObjectId repeated 5x)
 * 2. Remove "Giới Thiệu" prefix from descriptions
 * 3. Extract real chapter titles from content
 */

const mongoose = require('mongoose');
const cheerio = require('cheerio');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

function cleanDescription(desc) {
  if (!desc) return desc;
  // Remove "Giới Thiệu" prefix with trailing whitespace
  let cleaned = desc.replace(/^Giới\s*Thiệu[\s\n\r]+/i, '');
  // Also remove HTML remnants
  cleaned = cleaned.replace(/<[^>]+>/g, '');
  cleaned = cleaned.trim();
  return cleaned;
}

function extractChapterTitle(content) {
  if (!content || content.length < 10) return null;
  const $ = cheerio.load(content);
  // Look for chapter name in content
  const h3 = $('h3.chapter-name').text().trim();
  if (h3) return h3;
  // Look for first <p> or <strong> that looks like a title
  const firstP = $('p').first().text().trim();
  if (firstP && firstP.length < 100 && firstP.length > 3) {
    // If it looks like a title (short, no long paragraph)
    return firstP;
  }
  return null;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('MongoDB Connected');

  // 1. Fix duplicate categories
  const stories = await Story.find({});
  let catsFixed = 0;
  for (const s of stories) {
    const raw = s.categories || [];
    const unique = [...new Set(raw.map(c => c.toString()))];
    if (raw.length !== unique.length) {
      s.categories = unique;
      await s.save();
      catsFixed++;
    }
  }
  console.log(`1. Categories deduplicated: ${catsFixed} stories fixed`);

  // 2. Fix descriptions with "Giới Thiệu" prefix
  let descFixed = 0;
  for (const s of stories) {
    const cleaned = cleanDescription(s.description);
    if (cleaned !== s.description && cleaned.length > 0) {
      s.description = cleaned;
      await s.save();
      descFixed++;
    }
  }
  console.log(`2. Descriptions cleaned: ${descFixed} stories fixed`);

  // 3. Try to extract real chapter titles from content
  const chapters = await Chapter.find({}).sort({ chapterNumber: 1 });
  let titlesFixed = 0;
  for (const ch of chapters) {
    const genericTitle = 'Chương ' + ch.chapterNumber;
    if (ch.title && ch.title !== genericTitle && ch.title !== 'Ngoại truyện') {
      continue; // Already has a real title
    }
    const realTitle = extractChapterTitle(ch.content);
    if (realTitle && realTitle !== genericTitle) {
      // Combine: "Chương N - Real Title"
      ch.title = genericTitle + ' - ' + realTitle;
      await ch.save();
      titlesFixed++;
    }
  }
  console.log(`3. Chapter titles extracted: ${titlesFixed} chapters fixed`);

  console.log('\nDone!');
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });