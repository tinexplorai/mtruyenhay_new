const axios = require('axios');
const cheerio = require('cheerio');

async function test() {
  // 1. Homepage story links
  const res = await axios.get('https://mtruyenhay.com/');
  const $ = cheerio.load(res.data);
  const seen = new Set();
  const links = [];
  $('a').each((i, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/\/truyen\/([^/]+)\/?$/);
    if (m && !seen.has(m[1])) { seen.add(m[1]); links.push({ slug: m[1], href }); }
  });
  console.log('Homepage stories:', links.length);
  links.forEach(l => console.log(' ', l.slug));

  // 2. Story detail
  if (links.length > 0) {
    const slug = links[0].slug;
    console.log('\n--- Story detail:', slug);
    const sRes = await axios.get(`https://mtruyenhay.com/truyen/${slug}/`);
    const s$ = cheerio.load(sRes.data);

    const title = s$('.post-title h2, .post-title h1, h2').first().text().trim();
    const author = s$('.author-content a').first().text().trim();
    const desc = s$('.description-summary, .summary__content').first().text().trim().substring(0, 200);
    const img = s$('.profile-manga .thumb img, [class*="cover"] img').first().attr('src') || '';
    const status = s$('.post-status .summary-content').first().text().trim();
    const cats = [];
    s$('.genres-content a').each((i, el) => cats.push(s$(el).text().trim()));

    console.log('Title:', title);
    console.log('Author:', author);
    console.log('Desc:', desc.substring(0, 100) + '...');
    console.log('Image:', img ? 'YES' : 'NO');
    console.log('Status:', status);
    console.log('Categories:', cats.join(', '));

    // Chapters
    const chapters = [];
    s$('.listing-chapters a, .version-chap a, .wp-manga-chapter a').each((i, el) => {
      const chHref = s$(el).attr('href') || '';
      const chTitle = s$(el).text().trim();
      if (chHref && (chHref.includes('/chuong-') || chHref.includes('/ngoai-truyen'))) {
        chapters.push({ href: chHref, title: chTitle });
      }
    });
    chapters.reverse();
    console.log('Chapters:', chapters.length);
    chapters.slice(0, 3).forEach(c => console.log(' ', c.title, '→', c.href));

    // 3. Chapter content
    if (chapters.length > 0) {
      console.log('\n--- Chapter content:', chapters[0].title);
      const cRes = await axios.get(chapters[0].href);
      const c$ = cheerio.load(cRes.data);

      const selectors = ['.reading-content', '.entry-content', '.text-reading',
        '.chapter-content', '#chapter-content', '.page-reading-content',
        '.content-text', '.wp-manga-chapter-content', '.main-reading-content'];

      let contentHtml = '', found = 'none';
      for (const sel of selectors) {
        const el = c$(sel);
        if (el.length && el.text().trim().length > 50) {
          contentHtml = el.html();
          found = sel;
          break;
        }
      }

      // Fallback: find largest text block
      if (!contentHtml) {
        let maxLen = 0;
        c$('div, article').each((i, el) => {
          const text = c$(el).text().trim();
          if (text.length > maxLen && text.length < 500000 && c$(el).children().length < 80) {
            maxLen = text.length;
            contentHtml = c$(el).html();
            found = 'fallback';
          }
        });
      }

      const plainText = contentHtml ? contentHtml.replace(/<[^>]*>/g, '').trim() : '';
      console.log('Selector:', found);
      console.log('Content length:', plainText.length);
      console.log('Preview:', plainText.substring(0, 200));
    }
  }
}

test().catch(e => console.error(e.message));