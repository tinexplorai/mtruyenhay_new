const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');

async function test() {
  const res = await axios.get('https://mtruyenhay.com/truyen/co-hon-tham-an/', {
    timeout: 15000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' }
  });
  const html = res.data;
  fs.writeFileSync('/tmp/mtruyenhay-story.html', html);
  
  const $ = cheerio.load(html);
  
  // Find manga ID
  const holder = $('#manga-chapters-holder');
  console.log('Holder data-id:', holder.attr('data-id'));
  
  // Find all script tags
  const scripts = [];
  $('script').each((i, el) => {
    const src = $(el).attr('src') || '';
    const text = $(el).html() || '';
    if (text.includes('chapter') || text.includes('manga') || text.includes('ajax')) {
      scripts.push({ src: src.substring(0, 80), text: text.substring(0, 200) });
    }
  });
  console.log('\nRelevant scripts:');
  scripts.forEach((s, i) => console.log(`  ${i}: src=${s.src} text=${s.text}`));
  
  // Find chapter links
  const chapterLinks = [];
  $('a[href*="chuong"]').each((i, el) => {
    chapterLinks.push($(el).attr('href'));
  });
  console.log('\nChapter links found:', chapterLinks);
  
  // Check hidden chapter data in HTML
  const wpMangaChapter = $('input[name="wp-manga-chapter"]').val();
  console.log('wp-manga-chapter value:', wpMangaChapter);
  
  // Find the post ID
  const postIdMatches = html.match(/data-post="(\d+)"/g);
  console.log('data-post:', postIdMatches);
  
  // Check for inline chapter data
  const chDataMatches = html.match(/chapter[s]?_data|chaptersJSON|chapterList/gi);
  console.log('Chapter data refs:', chDataMatches);
  
  // Try the Madara AJAX endpoint variations
  const mangaId = holder.attr('data-id');
  if (mangaId) {
    for (const action of ['manga_get_chapters', 'get_manga_chapters', 'manga_chapters']) {
      try {
        const r = await axios.get(`https://mtruyenhay.com/wp-admin/admin-ajax.php?action=${action}&manga=${mangaId}`, { timeout: 5000 });
        console.log(`  ${action}: status=${r.status} len=${r.data.length} preview=${String(r.data).substring(0, 100)}`);
      } catch (e) {
        console.log(`  ${action}: ${e.message}`);
      }
    }
  }

  // Try reading first chapter content directly
  const firstChapterUrl = 'https://mtruyenhay.com/truyen/co-hon-tham-an/chuong-1/';
  console.log('\n--- Trying chapter 1:', firstChapterUrl);
  const cRes = await axios.get(firstChapterUrl, { timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });
  const c$ = cheerio.load(cRes.data);
  
  const selectors = ['.reading-content', '.entry-content', '.text-reading',
    '.chapter-content', '#chapter-content', '.page-reading-content',
    '.content-text', '.wp-manga-chapter-content', '.main-reading-content',
    '.read-container', '.container-inner'];
  
  for (const sel of selectors) {
    const el = c$(sel);
    if (el.length) {
      const text = el.text().trim();
      console.log(`  ${sel}: found, length=${text.length}, preview=${text.substring(0, 100)}`);
    }
  }
  
  // Fallback
  let maxLen = 0, maxSel = '';
  c$('div').each((i, el) => {
    const text = c$(el).text().trim();
    if (text.length > maxLen && text.length < 500000 && c$(el).children().length < 80) {
      maxLen = text.length;
      maxSel = c$(el).attr('class') || 'no-class';
    }
  });
  console.log('Fallback max:', maxLen, 'class:', maxSel);
}

test().catch(e => console.error(e));