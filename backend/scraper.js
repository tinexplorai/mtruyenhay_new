#!/usr/bin/env node
/**
 * Scraper - Clone nội dung chương từ mtruyenhay.com
 * Usage: node scraper.js
 * 
 * Crawl chapter content for all stories in DB that match mtruyenhay.com
 */

const mongoose = require('mongoose');
const axios = require('axios');
const cheerio = require('cheerio');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const BASE_URL = 'https://mtruyenhay.com';
const DELAY_MS = 1500; // delay giữa requests để không bị block

const headers = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
  'Accept-Encoding': 'identity',
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchPage(url) {
  try {
    const res = await axios.get(url, { headers, timeout: 15000 });
    return res.data;
  } catch (err) {
    console.error(`Fetch error: ${url} - ${err.message}`);
    return null;
  }
}

// Map: slug trong DB → slug trên mtruyenhay
// Ta sẽ thử nhiều variant
const slugMap = {
  'chien-than-giang-the': ['chien-than-giang-the', 'cam-nang-lat-keo-cua-the-than'],
  'dac-cong-nu-vuong': ['dac-cong-nu-vuong'],
  'vi-hon-the-chi-vuong': ['vi-hon-the-chi-vuong'],
  'ma-cung-huyet-anh': ['ma-cung-huyet-anh'],
  'hoc-duong-ba-vuong': ['hoc-duong-ba-vuong'],
  'tien-dao-luyen-tam': ['tien-dao-luyen-tam'],
  'am-da-sat-thu': ['am-da-sat-thu'],
  'de-vuong-chi-lo': ['de-vuong-chi-lo'],
  'mat-the-trung-sinh': ['mat-the-trung-sinh'],
  'than-dich-chi-nu': ['than-dich-chi-nu'],
  'tinh-cam-da-hanh': ['tinh-cam-da-hanh'],
  'toan-chuc-phap-su': ['toan-chuc-phap-su'],
};

async function scrapeChapterContent(storySlug, chapterNum) {
  const remoteSlugs = slugMap[storySlug] || [storySlug];
  
  for (const remoteSlug of remoteSlugs) {
    const url = `${BASE_URL}/truyen/${remoteSlug}/chuong-${chapterNum}/`;
    console.log(`  Fetching: ${url}`);
    const html = await fetchPage(url);
    if (!html) continue;
    
    const $ = cheerio.load(html);
    
    // Tìm nội dung chương - thử nhiều selector
    const selectors = [
      '.reading-content .text-story',
      '.reading-content',
      '.entry-content',
      '.chapter-content',
      '.story-content',
      '#chapter-content',
      '.content-story',
      'article .entry-content',
    ];
    
    for (const sel of selectors) {
      const el = $(sel);
      if (el.length && el.text().trim().length > 200) {
        // Lấy HTML nội dung
        let contentHtml = el.html() || '';
        // Clean up
        contentHtml = contentHtml
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<div[^>]*class="[^"]*ads[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
          .replace(/<div[^>]*class="[^"]*banner[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
          .trim();
        
        // Wrap trong <p> nếu không có HTML tags
        if (!contentHtml.includes('<p>') && !contentHtml.includes('<br')) {
          const paragraphs = contentHtml.split('\n').filter(p => p.trim());
          contentHtml = paragraphs.map(p => `<p>${p.trim()}</p>`).join('\n');
        }
        
        return contentHtml;
      }
    }
    
    // Nếu không tìm thấy selector, log HTML để debug
    console.log(`  No content found with selectors. Page title: ${$('title').text()}`);
  }
  
  return null;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB\n');

  // Lấy tất cả stories trong DB
  const stories = await Story.find({});
  console.log(`Found ${stories.length} stories in DB\n`);

  let totalUpdated = 0;
  let totalFailed = 0;

  for (const story of stories) {
    if (!slugMap[story.slug]) {
      console.log(`⏭️ Skipping "${story.title}" - no remote slug mapping`);
      continue;
    }

    console.log(`\n📖 Processing: ${story.title} (${story.slug})`);
    
    // Lấy danh sách chương
    const chapters = await Chapter.find({ storyId: story._id })
      .sort({ chapterNumber: 1 })
      .select('title slug chapterNumber content');
    
    console.log(`  Found ${chapters.length} chapters`);
    
    // Kiểm tra chương nào cần update (content quá ngắn = fake data)
    const needsUpdate = chapters.filter(ch => !ch.content || ch.content.length < 500);
    console.log(`  ${needsUpdate.length} chapters need content update`);
    
    if (needsUpdate.length === 0) {
      console.log(`  ✅ All chapters have content`);
      continue;
    }

    for (const ch of needsUpdate) {
      console.log(`\n  Ch.${ch.chapterNumber}: ${ch.title} (current: ${ch.content?.length || 0} chars)`);
      
      const content = await scrapeChapterContent(story.slug, ch.chapterNumber);
      
      if (content && content.length > 200) {
        ch.content = content;
        // Update wordCount
        const text = content.replace(/<[^>]*>/g, '').trim();
        ch.wordCount = text.length;
        await ch.save();
        console.log(`  ✅ Updated: ${content.length} chars, ${ch.wordCount} words`);
        totalUpdated++;
      } else {
        console.log(`  ❌ Failed to get content`);
        totalFailed++;
      }
      
      await sleep(DELAY_MS);
    }
  }

  console.log(`\n\n=== DONE ===`);
  console.log(`Updated: ${totalUpdated} chapters`);
  console.log(`Failed: ${totalFailed} chapters`);
  
  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});