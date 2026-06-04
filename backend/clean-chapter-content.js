#!/usr/bin/env node
/**
 * clean-chapter-content.js v2
 * Lọc HTML rác khỏi nội dung chương trong DB:
 * - <input type="hidden">
 * - <h3 class="chapter-name">
 * - Plugin Stellar rating (sao đánh giá) — toàn bộ .mdp-stellar-box
 * - HTML comments
 * - Script/style tags
 * - Wrapper div rác trống
 * - Trailing/leading whitespace
 */

const mongoose = require('mongoose');
const cheerio = require('cheerio');
const Chapter = require('./models/Chapter');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

function cleanContent(html) {
  if (!html || html.length < 50) return html;
  
  const $ = cheerio.load(html, { xmlMode: false });
  
  // Remove unwanted elements from the whole document
  $('input').remove();
  $('h3.chapter-name').remove();
  $('.mdp-stellar-box').remove();
  $('.mdp-stellar').remove();
  $('.mdp-stellar-your-rating').remove();
  $('.star-rating, .stars-rated, .mdp-star-rating').remove();
  $('.chapter-toolbar, #text-chapter-toolbar').remove();
  $('script, style').remove();
  // Remove HTML comments
  $.root().find('*').contents().filter(function() { return this.type === 'comment'; }).remove();
  
  // Get only the inner content — extract just <p> tags and meaningful content
  // First try to get .text-left div content (actual chapter text container)
  let $container = $('.text-left');
  if ($container.length === 0) $container = $.root();
  
  // Get only the paragraphs and meaningful elements, strip wrapper divs
  const $paragraphs = $container.find('p, h1, h2, h3:not(.chapter-name), h4, blockquote, ul, ol');
  
  if ($paragraphs.length > 0) {
    let cleanHtml = '';
    $paragraphs.each(function() {
      const el = $(this);
      // Skip empty paragraphs
      const text = el.text().trim();
      if (text.length > 0) {
        cleanHtml += $.html(el) + '\n';
      }
    });
    return cleanHtml.trim();
  }
  
  // Fallback: just return cleaned HTML
  let result = $.html();
  // Remove empty wrapper divs
  result = result.replace(/<div[^>]*>\s*<\/div>/g, '');
  result = result.replace(/^\s+/, '');
  return result;
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('MongoDB Connected');
  
  const chapters = await Chapter.find({});
  console.log(`Found ${chapters.length} chapters to check`);
  
  let updated = 0;
  let skipped = 0;
  let totalSaved = 0;
  
  for (const ch of chapters) {
    const original = ch.content;
    const cleaned = cleanContent(original);
    
    if (cleaned !== original && cleaned.length > 0) {
      const saved = original.length - cleaned.length;
      totalSaved += saved;
      ch.content = cleaned;
      // Recalculate word count
      const $ = cheerio.load(cleaned);
      const text = $.root().text().replace(/\s+/g, ' ').trim();
      ch.wordCount = text.length;
      await ch.save();
      updated++;
      if (updated % 50 === 0) console.log(`  Cleaned ${updated} chapters... (saved ${totalSaved} bytes)`);
    } else {
      skipped++;
    }
  }
  
  console.log(`\nDone! Updated: ${updated}, Skipped: ${skipped}`);
  console.log(`Total bytes saved: ${totalSaved} (${(totalSaved/1024).toFixed(1)} KB)`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });