#!/usr/bin/env node
const mongoose = require('mongoose');
const axios = require('axios');
const https = require('https');
const cheerio = require('cheerio');

async function test() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay');
  console.log('Connected');

  const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
  const res = await axios.get('https://sstruyen.net/truyen/hoa-son-tien-mon', {
    httpsAgent,
    headers: { 'User-Agent': 'Mozilla/5.0' },
    timeout: 15000
  });

  const html = res.data;
  const $ = cheerio.load(html);

  const jsonLd = $('script[type="application/ld+json"]').html();
  if (jsonLd) {
    const ld = JSON.parse(jsonLd);
    console.log('Title:', ld.name);
    console.log('Author:', ld.author?.[0]?.name);
    console.log('Image:', ld.image);
    console.log('Genres:', ld.genre);
  }

  let maxPage = 1;
  $('a[href*="/page/"]').each(function () {
    const match = ($(this).attr('href') || '').match(/\/page\/(\d+)/);
    if (match) maxPage = Math.max(maxPage, parseInt(match[1]));
  });
  console.log('Total pages:', maxPage);

  const chapters = [];
  $('a[href*="/chuong-"]').each(function () {
    const match = ($(this).attr('href') || '').match(/chuong-(\d+)/);
    if (match) chapters.push(parseInt(match[1]));
  });
  const unique = [...new Set(chapters)].sort((a, b) => a - b);
  console.log('Chapters on page 1:', unique.length, 'from', unique[0], 'to', unique[unique.length - 1]);

  // Test chapter content
  console.log('Fetching chapter 1...');
  const ch1 = await axios.get('https://sstruyen.net/truyen/hoa-son-tien-mon/chuong-1', {
    httpsAgent,
    headers: { 'User-Agent': 'Mozilla/5.0' },
    timeout: 15000
  });
  const ch$ = cheerio.load(ch1.data);
  const content = ch$('.chapter-content').html();
  console.log('Chapter 1 content length:', content ? content.length : 0);
  console.log('Content preview:', content ? content.substring(0, 200) : 'empty');

  await mongoose.disconnect();
  console.log('Done');
}

test().catch(e => console.error(e));