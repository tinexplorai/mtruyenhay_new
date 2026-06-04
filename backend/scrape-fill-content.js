#!/usr/bin/env node
/**
 * scrape-fill-content.js - Chỉ fill nội dung cho chương còn thiếu
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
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
      if (m.method && eventHandlers[m.method]) eventHandlers[m.method](m.params);
    });
  });
}

function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('Timeout')); } }, 60000);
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
    eventHandlers['Page.loadEventFired'] = () => { delete eventHandlers['Page.loadEventFired']; resolve(); };
    setTimeout(() => { delete eventHandlers['Page.loadEventFied']; resolve(); }, 15000);
  });
}

async function navigateTo(url) {
  const lp = waitForLoad();
  await cdpSend('Page.navigate', { url });
  await lp;
  await sleep(2500);
}

async function scrapeChapterContent(href) {
  try {
    await navigateTo(href);
    return await cdpEval(`
      (function() {
        var sels = ['.reading-content', '.entry-content', '.text-reading',
          '.chapter-content', '#chapter-content', '.page-reading-content',
          '.content-text', '.wp-manga-chapter-content', '.main-reading-content'];
        for (var i = 0; i < sels.length; i++) {
          var el = document.querySelector(sels[i]);
          if (el && el.innerText.length > 50) return {html: el.innerHTML, text: el.innerText, found: sels[i]};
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
  } catch (err) {
    return null;
  }
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ MongoDB connected');

  const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const targets = await resp.json();
  const target = targets.find(t => t.url.includes('mtruyenhay') && t.type === 'page');
  if (!target) throw new Error('No mtruyenhay tab!');
  await cdpConnect(target.id);
  await cdpSend('Page.enable');
  console.log('✅ CDP connected');

  const missing = await Chapter.find({ content: { $in: ['', null] } })
    .populate('storyId', 'slug title').sort({ storyId: 1, chapterNumber: 1 });
  console.log(`📖 Missing: ${missing.length} chapters\n`);

  let ok = 0, fail = 0;

  for (let i = 0; i < missing.length; i++) {
    const ch = missing[i];
    if (!ch.storyId || !ch.storyId.slug) {
      console.log(`  [${i+1}] ⚠️ No story ref, skip`);
      fail++;
      continue;
    }

    const url = `https://mtruyenhay.com/truyen/${ch.storyId.slug}/${ch.slug}/`;

    try {
      const content = await scrapeChapterContent(url);
      if (content && content.text && content.text.length > 50) {
        ch.content = content.html;
        ch.wordCount = content.text.length;
        await ch.save();
        ok++;
        if (i % 10 === 0 || i === missing.length - 1) {
          console.log(`  [${i+1}/${missing.length}] ✅ ${ch.storyId.title} — ${ch.title} — ${content.text.length}c`);
        }
      } else {
        fail++;
        console.log(`  [${i+1}/${missing.length}] ⚠️ ${ch.storyId.title} — ${ch.title} — empty`);
      }
    } catch (err) {
      fail++;
      console.error(`  [${i+1}/${missing.length}] ❌ ${err.message.substring(0,80)}`);
    }

    await sleep(1000);
  }

  const sc = await Story.countDocuments({});
  const cc = await Chapter.countDocuments({ content: { $gt: '' } });
  const tc = await Chapter.countDocuments({});

  console.log('\n========== COMPLETE ==========');
  console.log(`Stories: ${sc} | Chapters total: ${tc} | With content: ${cc} | Missing: ${tc - cc}`);
  console.log(`Fill run — OK: ${ok} | Fail: ${fail}`);
  console.log('==============================\n');

  ws?.close();
  await mongoose.disconnect();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });