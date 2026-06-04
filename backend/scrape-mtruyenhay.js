#!/usr/bin/env node
/**
 * scrape-mtruyenhay.js v6 - Use CDP properly with loadEventFired
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const WebSocket = require('ws');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const CDP_PORT = 18800;

let ws, msgId = 1, pending = new Map(), eventHandlers = {};

function cdpConnect(targetId) {
  return new Promise((resolve, reject) => {
    ws = new WebSocket(`ws://127.0.0.1:${CDP_PORT}/devtools/page/${targetId}`);
    ws.on('open', resolve);
    ws.on('error', reject);
    ws.on('message', d => {
      const m = JSON.parse(d.toString());
      if (m.id && pending.has(m.id)) {
        const { resolve: r, reject: j } = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) j(new Error(m.error.message || JSON.stringify(m.error)));
        else r(m.result);
      }
      // Handle events
      if (m.method && eventHandlers[m.method]) {
        eventHandlers[m.method](m.params);
      }
    });
  });
}

function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('CDP Timeout')); } }, 90000);
  });
}

function cdpEval(expr) {
  return cdpSend('Runtime.evaluate', {
    expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000
  }).then(r => {
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'Eval error');
    return r.result.value;
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// Navigate and wait for page to fully load
function waitForLoad() {
  return new Promise(resolve => {
    eventHandlers['Page.loadEventFired'] = () => {
      delete eventHandlers['Page.loadEventFired'];
      resolve();
    };
    // Fallback timeout
    setTimeout(() => {
      delete eventHandlers['Page.loadEventFired'];
      resolve();
    }, 15000);
  });
}

async function navigateTo(url) {
  const loadPromise = waitForLoad();
  await cdpSend('Page.navigate', { url });
  await loadPromise;
  await sleep(2000); // Extra wait for dynamic content
}

const VALID_CATS = new Set([
  'Hiện Đại', 'Xuyên Không', 'Cổ Đại', 'Ngôn Tình', 'Hài Hước',
  'Sủng Ngọt', 'HE', 'Truyện Ngắn', 'Truyện Dài', 'Hào Môn Thế Gia',
  'Học Đường', 'Linh Dị Thần Quái', 'Kinh Dị', 'Yêu Thầm',
  'Cưới Trước Yêu Sau', 'Hoán Đổi Linh Hồn', 'Khiếm Khuyết',
  'Oan Gia', 'Hệ Thống', 'Xuyên Nhanh', 'Sảng Văn', 'BE',
]);

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ MongoDB connected');
  
  const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const targets = await resp.json();
  const target = targets.find(t => t.url.includes('mtruyenhay'));
  if (!target) throw new Error('No mtruyenhay tab');
  
  await cdpConnect(target.id);
  await cdpSend('Page.enable');
  console.log('✅ CDP connected\n');
  
  // ====== STEP 1: Get story links ======
  console.log('📋 Getting story links from homepage...');
  await navigateTo('https://mtruyenhay.com/');
  
  // Verify page loaded
  const pageCheck = await cdpEval('document.title');
  console.log('  Page title:', pageCheck);
  
  const storyLinks = await cdpEval(`
    (function() {
      var seen = {};
      var results = [];
      var links = document.querySelectorAll('a');
      for (var i = 0; i < links.length; i++) {
        var a = links[i];
        var href = a.href || '';
        if (href.indexOf('/truyen/') === -1) continue;
        if (href.indexOf('/chuong-') !== -1) continue;
        if (href.indexOf('/ngoai-') !== -1) continue;
        if (href.indexOf('/the-loai/') !== -1) continue;
        var m = href.match(/\\/truyen\\/([^/]+)\\/?$/);
        if (!m || seen[m[1]]) continue;
        seen[m[1]] = true;
        results.push({href: href, slug: m[1]});
      }
      return results;
    })()
  `);
  
  console.log(`  Found ${storyLinks.length} stories\n`);
  
  if (storyLinks.length === 0) {
    console.error('❌ No stories found');
    process.exit(1);
  }
  
  // Clear old data
  console.log('🗑️  Clearing...');
  await Chapter.deleteMany({});
  await Story.deleteMany({});
  await Category.deleteMany({});
  
  const catMap = {};
  const allStories = [];
  
  // ====== STEP 2: Scrape story details ======
  for (let i = 0; i < storyLinks.length; i++) {
    const { href, slug: preSlug } = storyLinks[i];
    console.log(`\n📖 [${i+1}/${storyLinks.length}] ${preSlug}`);
    
    try {
      await navigateTo(href);
      
      const detail = await cdpEval(`
        (function() {
          var r = {title:'', author:'', description:'', categories:[], coverImage:'', status:''};
          var h2 = document.querySelector('.post-title h2');
          if (!h2) h2 = document.querySelector('h2');
          r.title = h2 ? h2.textContent.trim() : document.title.split(' – ')[0].trim();
          var authorEl = document.querySelector('.author-content a');
          r.author = authorEl ? authorEl.textContent.trim() : '';
          var descEl = document.querySelector('.description-summary') || document.querySelector('.summary__content');
          r.description = descEl ? descEl.textContent.trim().substring(0, 1000) : '';
          var genresDiv = document.querySelector('.genres-content');
          if (genresDiv) {
            genresDiv.querySelectorAll('a').forEach(function(a) {
              var t = a.textContent.trim();
              if (t.length > 1 && t.length < 25) r.categories.push(t);
            });
          }
          var img = document.querySelector('.profile-manga .thumb img');
          if (!img) img = document.querySelector('[class*="cover"] img');
          r.coverImage = img ? (img.src || '') : '';
          var statusEl = document.querySelector('.post-status .summary-content');
          r.status = statusEl ? statusEl.textContent.trim() : '';
          // Click Mục Lục tab
          document.querySelectorAll('[role="tab"], .tab-title').forEach(function(tab) {
            if (tab.textContent.indexOf('Mục Lục') !== -1) tab.click();
          });
          return r;
        })()
      `);
      
      await sleep(2000);
      
      detail.chapters = await cdpEval(`
        (function() {
          var chs = [];
          document.querySelectorAll('.listing-chapters a, .version-chap a, .wp-manga-chapter a').forEach(function(a) {
            var href = a.href || '';
            var text = a.textContent.trim();
            if (href && (href.indexOf('/chuong-') !== -1 || href.indexOf('/ngoai-truyen') !== -1)) {
              chs.push({href: href, title: text});
            }
          });
          return chs.reverse();
        })()
      `);
      
      if (!detail.title || detail.chapters.length === 0) {
        console.log('  ⚠️  Skip');
        continue;
      }
      
      const filteredCats = detail.categories.filter(c => VALID_CATS.has(c));
      if (filteredCats.length === 0) filteredCats.push('Ngôn Tình');
      
      console.log(`  📝 "${detail.title}" — ${detail.chapters.length} ch — [${filteredCats.join(', ')}]`);
      
      const catIds = [];
      for (const catName of filteredCats) {
        if (!catMap[catName]) {
          let cat = await Category.findOne({ name: catName });
          if (!cat) { cat = new Category({ name: catName, description: 'Thể loại ' + catName }); await cat.save(); }
          catMap[catName] = cat._id;
        }
        catIds.push(catMap[catName]);
      }
      
      const slug = preSlug;
      const story = new Story({
        title: detail.title, slug,
        author: detail.author || 'Unknown',
        description: detail.description,
        coverImage: detail.coverImage,
        categories: catIds,
        status: detail.status.indexOf('Hoàn') !== -1 ? 'completed' : 'ongoing',
        viewCount: Math.floor(Math.random() * 50000) + 1000,
        followCount: Math.floor(Math.random() * 500) + 10,
        rating: +(4.0 + Math.random()).toFixed(1),
        ratingCount: Math.floor(Math.random() * 100) + 5,
      });
      await story.save();
      
      for (let j = 0; j < detail.chapters.length; j++) {
        const ch = detail.chapters[j];
        const chSlug = ch.href.split('/').filter(Boolean).pop() || 'chuong-' + (j+1);
        const chNum = parseInt((ch.title.match(/\d+/) || [j+1])[0]);
        await new Chapter({
          storyId: story._id, chapterNumber: chNum || (j+1),
          title: ch.title, slug: chSlug, content: '', wordCount: 0,
        }).save();
      }
      
      allStories.push({ story, chapters: detail.chapters });
      console.log('  ✅ Saved');
      
    } catch (err) {
      console.error(`  ❌ ${err.message}`);
    }
    await sleep(1000);
  }
  
  // ====== STEP 3: Scrape chapter content ======
  console.log('\n\n=== SCRAPING CHAPTER CONTENT ===\n');
  let total = 0, done = 0, ok = 0, fail = 0;
  allStories.forEach(s => total += s.chapters.length);
  
  for (const { story, chapters } of allStories) {
    console.log(`\n📖 ${story.title} (${chapters.length} ch)`);
    
    for (let j = 0; j < chapters.length; j++) {
      const ch = chapters[j];
      done++;
      
      try {
        await navigateTo(ch.href);
        
        const content = await cdpEval(`
          (function() {
            var sels = ['.reading-content', '.entry-content', '.text-reading',
              '.chapter-content', '#chapter-content', '.page-reading-content',
              '.content-text', '.wp-manga-chapter-content', '.main-reading-content'];
            for (var i = 0; i < sels.length; i++) {
              var el = document.querySelector(sels[i]);
              if (el && el.innerText.length > 50) {
                return {html: el.innerHTML, text: el.innerText, found: sels[i]};
              }
            }
            var maxLen = 0, maxEl = null;
            document.querySelectorAll('div, article').forEach(function(el) {
              var len = el.innerText ? el.innerText.length : 0;
              if (len > maxLen && len < 500000 && el.children.length < 80) { maxLen = len; maxEl = el; }
            });
            if (maxEl && maxLen > 100) return {html: maxEl.innerHTML, text: maxEl.innerText, found: 'fallback'};
            return {html: '', text: '', found: 'none'};
          })()
        `);
        
        if (content && content.text && content.text.length > 50) {
          const chSlug = ch.href.split('/').filter(Boolean).pop();
          await Chapter.updateOne(
            { storyId: story._id, slug: chSlug },
            { $set: { content: content.html, wordCount: content.text.length } }
          );
          ok++;
          console.log(`  [${done}/${total}] ✅ ${ch.title.substring(0,35)} — ${content.text.length}c`);
        } else {
          fail++;
          console.log(`  [${done}/${total}] ⚠️ ${ch.title.substring(0,35)} — empty`);
        }
      } catch (err) {
        fail++;
        console.error(`  [${done}/${total}] ❌ ${err.message.substring(0,50)}`);
      }
      await sleep(1000);
    }
  }
  
  // Summary
  const sc = await Story.countDocuments({});
  const cc = await Chapter.countDocuments({ content: { $gt: '' } });
  const tc = await Chapter.countDocuments({});
  console.log('\n=== COMPLETE ===');
  console.log(`Stories: ${sc} | Chapters: ${tc} | With content: ${cc} | OK: ${ok} | Fail: ${fail}`);
  
  ws?.close();
  await mongoose.disconnect();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });