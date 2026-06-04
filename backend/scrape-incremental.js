#!/usr/bin/env node
/**
 * scrape-incremental.js - Scrape thêm truyện KHÔNG xóa data cũ
 * Lấy story links từ các trang thể loại, skip truyện đã có, fill content cho chương thiếu
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');
const WebSocket = require('ws');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';
const CDP_PORT = 18800;

// Thể loại cần scrape (từ site mtruyenhay.com)
const CATEGORIES_TO_SCRAPE = [
  'ngon-tinh', 'huyen-huyen', 'khoa-huyen', 'vo-hiep',
  'do-thi', 'trinh-tham', 'kinh-di', 'lich-su',
  'quan-su', 'truyen-teen', 'dong-nhan', 'hai-huoc',
  'sugar-love', 'he', 'be', 'sang-van', 'xuyen-khong',
  'hao-mon', 'cuoi-truoc-yeu-sau', 'yen-tham',
];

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

function waitForLoad() {
  return new Promise(resolve => {
    eventHandlers['Page.loadEventFired'] = () => {
      delete eventHandlers['Page.loadEventFired'];
      resolve();
    };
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
  await sleep(2000);
}

const VALID_CATS = new Set([
  'Hiện Đại', 'Xuyên Không', 'Cổ Đại', 'Ngôn Tình', 'Hài Hước',
  'Sủng Ngọt', 'HE', 'Truyện Ngắn', 'Truyện Dài', 'Hào Môn Thế Gia',
  'Học Đường', 'Linh Dị Thần Quái', 'Kinh Dị', 'Yêu Thầm',
  'Cưới Trước Yêu Sau', 'Hoán Đổi Linh Hồn', 'Khiếm Khuyết',
  'Oan Gia', 'Hệ Thống', 'Xuyên Nhanh', 'Sảng Văn', 'BE',
  'Huyền Huyễn', 'Khoa Huyễn', 'Võ Hiệp', 'Đô Thị', 'Trinh Thám',
  'Lịch Sử', 'Quân Sự', 'Truyện Teen', 'Đồng Nhân', 'Khác',
]);

// ===== STEP 0: Get existing slugs to skip =====
let existingSlugs = new Set();

// ===== STEP 1: Get story links from category pages =====
async function getStoryLinksFromCategory(catSlug, maxPages = 3) {
  const allLinks = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1
      ? `https://mtruyenhay.com/the-loai/${catSlug}/`
      : `https://mtruyenhay.com/the-loai/${catSlug}/page/${page}/`;

    console.log(`  📄 Fetching ${url}`);
    try {
      await navigateTo(url);

      const links = await cdpEval(`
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

      if (!links || links.length === 0) {
        console.log(`    ⚠️ No more stories on page ${page}, stopping`);
        break;
      }

      // Filter out already existing
      const newLinks = links.filter(l => !existingSlugs.has(l.slug));
      console.log(`    Found ${links.length} stories, ${newLinks.length} new`);
      allLinks.push(...newLinks);

      // If all links are existing, probably no new content on next pages
      if (newLinks.length === 0 && page > 1) break;

      await sleep(1500);
    } catch (err) {
      console.error(`    ❌ Error: ${err.message}`);
      break;
    }
  }
  return allLinks;
}

// ===== STEP 2: Scrape story detail + chapters =====
async function scrapeStoryDetail(href, preSlug) {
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

    return detail;
  } catch (err) {
    console.error(`    ❌ Scrape detail error: ${err.message}`);
    return null;
  }
}

// ===== STEP 3: Scrape chapter content =====
async function scrapeChapterContent(href) {
  try {
    await navigateTo(href);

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

    return content;
  } catch (err) {
    return null;
  }
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ MongoDB connected');

  // Get existing slugs
  const existingStories = await Story.find({}, { slug: 1 });
  existingSlugs = new Set(existingStories.map(s => s.slug));
  console.log(`📚 Existing stories: ${existingSlugs.size}`);

  // Count chapters without content
  const chNoContent = await Chapter.countDocuments({ content: { $in: ['', null] } });
  console.log(`📖 Chapters missing content: ${chNoContent}`);

  // Connect to CDP
  const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const targets = await resp.json();
  const target = targets.find(t => t.url.includes('mtruyenhay'));
  if (!target) throw new Error('No mtruyenhay tab found! Open mtruyenhay.com in Chrome first.');

  await cdpConnect(target.id);
  await cdpSend('Page.enable');
  console.log('✅ CDP connected\n');

  const catMap = {};
  // Load existing category map
  const existingCats = await Category.find({});
  existingCats.forEach(c => { catMap[c.name] = c._id; });

  const allNewStories = [];

  // ===== PHASE 1: Discover new stories from categories =====
  console.log('=== PHASE 1: Discovering new stories ===\n');

  // First also get stories from homepage (pagination)
  const homepageLinks = await getStoryLinksFromCategory('', 1);
  // Homepage doesn't have /the-loai/ prefix, so scrape directly
  // Actually let's get from homepage separately
  console.log('\n📋 Also checking homepage...');
  try {
    await navigateTo('https://mtruyenhay.com/');
    const homeLinks = await cdpEval(`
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
    if (homeLinks) {
      const newHome = homeLinks.filter(l => !existingSlugs.has(l.slug));
      console.log(`  Homepage: ${homeLinks.length} total, ${newHome.length} new`);
      // Will be added to allNewStories discovery below
    }
  } catch (e) { console.log('  ⚠️ Homepage check failed'); }

  // Scrape each category
  const allDiscoveredLinks = [];

  for (const catSlug of CATEGORIES_TO_SCRAPE) {
    console.log(`\n🏷️ Category: ${catSlug}`);
    const links = await getStoryLinksFromCategory(catSlug, 3);
    allDiscoveredLinks.push(...links);
    await sleep(1000);
  }

  // Deduplicate discovered links
  const seenSlugs = new Set();
  const uniqueNewLinks = allDiscoveredLinks.filter(l => {
    if (seenSlugs.has(l.slug) || existingSlugs.has(l.slug)) return false;
    seenSlugs.add(l.slug);
    return true;
  });

  console.log(`\n=== Total discovered: ${allDiscoveredLinks.length}, new unique: ${uniqueNewLinks.length} ===\n`);

  // ===== PHASE 2: Scrape new story details + save =====
  console.log('=== PHASE 2: Scraping new stories ===\n');

  for (let i = 0; i < uniqueNewLinks.length; i++) {
    const { href, slug: preSlug } = uniqueNewLinks[i];
    console.log(`\n📖 [${i+1}/${uniqueNewLinks.length}] ${preSlug}`);

    const detail = await scrapeStoryDetail(href, preSlug);

    if (!detail || !detail.title || !detail.chapters || detail.chapters.length === 0) {
      console.log('  ⚠️ Skip — no detail or chapters');
      continue;
    }

    const filteredCats = (detail.categories || []).filter(c => VALID_CATS.has(c));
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

    const story = new Story({
      title: detail.title, slug: preSlug,
      author: detail.author || 'Unknown',
      description: detail.description,
      coverImage: detail.coverImage,
      categories: catIds,
      status: (detail.status || '').indexOf('Hoàn') !== -1 ? 'completed' : 'ongoing',
      viewCount: Math.floor(Math.random() * 50000) + 1000,
      followCount: Math.floor(Math.random() * 500) + 10,
      rating: +(4.0 + Math.random()).toFixed(1),
      ratingCount: Math.floor(Math.random() * 100) + 5,
    });

    try {
      await story.save();
    } catch (err) {
      if (err.code === 11000) {
        console.log('  ⚠️ Duplicate slug, skip');
        continue;
      }
      throw err;
    }

    // Save chapter stubs
    for (let j = 0; j < detail.chapters.length; j++) {
      const ch = detail.chapters[j];
      const chSlug = ch.href.split('/').filter(Boolean).pop() || 'chuong-' + (j+1);
      const chNum = parseInt((ch.title.match(/\d+/) || [j+1])[0]);
      await new Chapter({
        storyId: story._id, chapterNumber: chNum || (j+1),
        title: ch.title, slug: chSlug, content: '', wordCount: 0,
      }).save();
    }

    existingSlugs.add(preSlug);
    allNewStories.push({ story, chapters: detail.chapters });
    console.log('  ✅ Saved');

    await sleep(1500);
  }

  // ===== PHASE 3: Scrape chapter content for new stories =====
  console.log('\n\n=== PHASE 3: Scraping chapter content ===\n');

  let total = 0, ok = 0, fail = 0;
  allNewStories.forEach(s => total += s.chapters.length);

  for (const { story, chapters } of allNewStories) {
    console.log(`\n📖 ${story.title} (${chapters.length} ch)`);

    for (let j = 0; j < chapters.length; j++) {
      const ch = chapters[j];

      try {
        const content = await scrapeChapterContent(ch.href);

        if (content && content.text && content.text.length > 50) {
          const chSlug = ch.href.split('/').filter(Boolean).pop();
          await Chapter.updateOne(
            { storyId: story._id, slug: chSlug },
            { $set: { content: content.html, wordCount: content.text.length } }
          );
          ok++;
          if (j % 5 === 0) {
            console.log(`  [${j+1}/${chapters.length}] ✅ ${ch.title.substring(0,40)} — ${content.text.length}c`);
          }
        } else {
          fail++;
          console.log(`  [${j+1}/${chapters.length}] ⚠️ ${ch.title.substring(0,40)} — empty`);
        }
      } catch (err) {
        fail++;
        console.error(`  [${j+1}/${chapters.length}] ❌ ${err.message.substring(0,60)}`);
      }

      await sleep(1000);
    }
  }

  // ===== PHASE 4: Fill missing content for old chapters =====
  console.log('\n\n=== PHASE 4: Fill missing content for existing chapters ===\n');

  const missingChapters = await Chapter.find({ content: { $in: ['', null] } }).populate('storyId', 'slug title');
  console.log(`📖 Chapters missing content: ${missingChapters.length}`);

  for (let i = 0; i < missingChapters.length; i++) {
    const ch = missingChapters[i];
    if (!ch.storyId || !ch.storyId.slug) {
      console.log(`  ⚠️ Chapter ${ch._id} has no story, skip`);
      continue;
    }

    const url = `https://mtruyenhay.com/truyen/${ch.storyId.slug}/${ch.slug}/`;
    console.log(`  [${i+1}/${missingChapters.length}] ${ch.storyId.title} — ${ch.title}`);

    try {
      const content = await scrapeChapterContent(url);

      if (content && content.text && content.text.length > 50) {
        ch.content = content.html;
        ch.wordCount = content.text.length;
        await ch.save();
        ok++;
        console.log(`    ✅ Filled — ${content.text.length}c`);
      } else {
        fail++;
        console.log(`    ⚠️ Still empty`);
      }
    } catch (err) {
      fail++;
      console.error(`    ❌ ${err.message.substring(0,60)}`);
    }

    await sleep(1000);
  }

  // ===== SUMMARY =====
  const sc = await Story.countDocuments({});
  const cc = await Chapter.countDocuments({ content: { $gt: '' } });
  const tc = await Chapter.countDocuments({});
  const catCount = await Category.countDocuments({});

  console.log('\n========== COMPLETE ==========');
  console.log(`Stories: ${sc} | Categories: ${catCount} | Chapters: ${tc} | With content: ${cc}`);
  console.log(`This run — OK: ${ok} | Fail: ${fail}`);
  console.log('==============================\n');

  ws?.close();
  await mongoose.disconnect();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });