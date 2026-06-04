const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const compression = require('compression');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const sanitizeInput = require('./middleware/sanitize');

// Load env vars
dotenv.config({ path: __dirname + '/.env' });

// Connect to database
connectDB().then(async () => {
  try {
    const CrawlLog = require('./models/CrawlLog');
    const now = new Date();
    const result = await CrawlLog.updateMany(
      { status: 'running' },
      {
        $set: {
          status: 'stopped',
          completedAt: now,
        },
        $inc: { errorCount: 1 },
        $push: { errorDetails: 'Marked stopped after backend restart' },
      }
    );
    if (result.modifiedCount > 0) {
      console.log(`[Crawl] Marked ${result.modifiedCount} interrupted crawl(s) as stopped`);
    }
  } catch (error) {
    console.error('[Crawl] Failed to mark interrupted crawls:', error.message);
  }
});

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https://lh3.googleusercontent.com", "https://placehold.co", "https://mtruyenhay.com"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https:", "'unsafe-inline'"],
      fontSrc: ["'self'", "https:", "data:"],
      connectSrc: ["'self'"],
    },
  },
}));
app.use(compression());
app.use(mongoSanitize());
app.use(sanitizeInput);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  message: 'Quá nhiều yêu cầu từ IP này, vui lòng thử lại sau',
});
app.use('/api/', limiter);

// CORS
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files — no cache for SPA assets to ensure updates propagate
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));
app.use('/covers', express.static(path.join(__dirname, 'public', 'covers')));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/stories', require('./routes/stories'));
app.use('/api/stories/:storySlug/chapters', require('./routes/chapters'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/user', require('./routes/user'));
app.use('/api/dmca', require('./routes/dmca'));
app.use('/api/search', require('./routes/search'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/pages', require('./routes/pages'));
app.use('/api/site-settings', require('./routes/siteSettings'));
app.use('/api/purchases', require('./routes/purchases'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// ─── SEO Endpoints ─────────────────────────────────────────────
const { SitemapStream, streamToPromise } = require('sitemap');
const { createReadStream } = require('fs');

// robots.txt
app.get('/robots.txt', (req, res) => {
  const domain = process.env.DOMAIN || 'https://mtruyenhay.com';
  res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /dang-nhap
Disallow: /dang-ky
Disallow: /quan-ly
Disallow: /admin

Sitemap: ${domain}/sitemap.xml
`);
});

// sitemap.xml — dynamic generation from DB (cached 24h)
let sitemapCache = null;
let sitemapCacheTs = 0;
const SITEMAP_CACHE_TTL = 24 * 60 * 60 * 1000;

app.get('/sitemap.xml', async (req, res) => {
  try {
    const now = Date.now();
    if (sitemapCache && (now - sitemapCacheTs) < SITEMAP_CACHE_TTL) {
      return res.type('application/xml').send(sitemapCache);
    }
    const domain = process.env.DOMAIN || 'https://mtruyenhay.com';
    const Story = require('./models/Story');
    const Category = require('./models/Category');
    const Chapter = require('./models/Chapter');

    const [stories, categories] = await Promise.all([
      Story.find().select('slug updatedAt').sort({ updatedAt: -1 }).lean(),
      Category.find().select('slug updatedAt').lean(),
    ]);

    // Get chapters with their story slug for URLs
    const chaptersWithStory = await Chapter.aggregate([
      { $lookup: { from: 'stories', localField: 'storyId', foreignField: '_id', as: 'story' } },
      { $unwind: '$story' },
      { $project: { 'story.slug': 1, slug: 1, updatedAt: 1 } },
      { $sort: { updatedAt: -1 } },
    ]);

    const smStream = new SitemapStream({ hostname: domain });

    // Static pages
    const staticPages = [
      { url: '/', changefreq: 'daily', priority: 1.0 },
      { url: '/danh-sach', changefreq: 'daily', priority: 0.9 },
      { url: '/tim-kiem', changefreq: 'weekly', priority: 0.7 },
      { url: '/dieu-khoan', changefreq: 'monthly', priority: 0.3 },
      { url: '/chinh-sach-bao-mat', changefreq: 'monthly', priority: 0.3 },
      { url: '/bao-cao-ban-quyen', changefreq: 'monthly', priority: 0.4 },
    ];
    staticPages.forEach((p) => smStream.write(p));

    // Category pages
    categories.forEach((cat) => {
      smStream.write({ url: `/the-loai/${cat.slug}`, changefreq: 'weekly', priority: 0.8, lastmod: cat.updatedAt });
    });

    // Story pages (limit to most important — top 5000 by views)
    stories.slice(0, 5000).forEach((s) => {
      smStream.write({ url: `/truyen/${s.slug}`, changefreq: 'weekly', priority: 0.8, lastmod: s.updatedAt });
    });

    // Chapter pages (top stories' chapters only — limit 50000)
    chaptersWithStory.slice(0, 50000).forEach((ch) => {
      smStream.write({ url: `/truyen/${ch.story.slug}/${ch.slug}`, changefreq: 'monthly', priority: 0.6, lastmod: ch.updatedAt });
    });

    smStream.end();
    const sitemap = await streamToPromise(smStream);
    const sitemapXml = sitemap.toString();
    sitemapCache = sitemapXml;
    sitemapCacheTs = Date.now();
    res.type('application/xml').send(sitemapXml);
  } catch (err) {
    console.error('Sitemap error:', err.message);
    res.status(500).type('text/plain').send('Error generating sitemap');
  }
});

// Error handler
app.use(errorHandler);

// ─── SSR Meta Injection for SEO ──────────────────────────────────
// When Google bot crawls a story/chapter page, inject meta tags
// into the HTML so it sees the content without executing JS
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const SiteSetting = require('./models/SiteSetting');
require('./models/Category');

// Cache SEO meta data (5 min TTL) — avoids DB hit on every page request
const seoCache = new Map();
const SEO_CACHE_TTL = 5 * 60 * 1000;

function getCachedSeo(key) {
  const entry = seoCache.get(key);
  if (entry && (Date.now() - entry.ts) < SEO_CACHE_TTL) return entry.data;
  seoCache.delete(key);
  return null;
}
function setCachedSeo(key, data) {
  seoCache.set(key, { data, ts: Date.now() });
  // Evict old entries if cache grows too large
  if (seoCache.size > 10000) {
    const oldest = seoCache.keys().next().value;
    seoCache.delete(oldest);
  }
}

// ─── Site Settings Cache ────────────────────────
let siteSettingsCache = { siteName: 'mtruyenhay', logoUrl: '', faviconUrl: '/favicon.svg', _ts: 0 };
const SITE_SETTINGS_TTL = 5 * 60 * 1000; // 5 min

async function getSiteSettings() {
  const now = Date.now();
  if (now - siteSettingsCache._ts < SITE_SETTINGS_TTL) return siteSettingsCache;
  try {
    const settings = await SiteSetting.find({}).lean();
    const map = {};
    for (const s of settings) map[s.key] = s.value;
    siteSettingsCache = {
      siteName: map.siteName || 'mtruyenhay',
      logoUrl: map.logoUrl || '',
      faviconUrl: map.faviconUrl || '/favicon.svg',
      _ts: now,
    };
  } catch (e) {}
  return siteSettingsCache;
}

async function injectMetaForSEO(reqPath, html) {
  const domain = process.env.DOMAIN || 'https://mtruyenhay.com';
  const site = await getSiteSettings();
  const siteName = site.siteName;
  let title = `${siteName} - Đọc Truyện Online Miễn Phí`;
  let description = 'Đọc truyện online miễn phí, truyện full, truyện hay nhất. Cập nhật nhanh, chất lượng cao.';
  let ogTitle = title;
  let ogDescription = description;
  let ogImage = '';
  let ogUrl = domain;
  let canonical = domain + reqPath;
  let jsonLd = '';

  // Match /truyen/:slug
  const storyMatch = reqPath.match(/^\/truyen\/([^/]+)$/);
  // Match /truyen/:slug/:chapterSlug
  const chapterMatch = reqPath.match(/^\/truyen\/([^/]+)\/([^/]+)$/);
  // Match /the-loai/:slug
  const categoryMatch = reqPath.match(/^\/the-loai\/([^/]+)$/);

  // Check cache first
  const cached = getCachedSeo(reqPath);
  if (cached) {
    title = cached.title; description = cached.description;
    ogTitle = cached.ogTitle; ogDescription = cached.ogDescription;
    ogImage = cached.ogImage; ogUrl = cached.ogUrl;
    canonical = cached.canonical; jsonLd = cached.jsonLd;
  } else {
  try {
    if (chapterMatch) {
      const [_, storySlug, chapterSlug] = chapterMatch;
      const story = await Story.findOne({ slug: storySlug }).select('title slug author description coverImage categories chapterCount').lean();
      if (story) {
        const chapter = await Chapter.findOne({ storyId: story._id, slug: chapterSlug }).select('title chapterNumber').lean();
        if (chapter) {
          title = `${chapter.title} - ${story.title} - Đọc truyện online`;
          description = `Đọc ${chapter.title} truyện ${story.title}. ${story.description?.substring(0, 120) || 'Truyện online miễn phí.'}`;
          ogTitle = `${chapter.title} - ${story.title}`;
          ogDescription = `Đọc ${chapter.title} truyện ${story.title} online miễn phí.`;
          ogImage = story.coverImage || '';
          ogUrl = `${domain}/truyen/${story.slug}/${chapterSlug}`;
          canonical = ogUrl;
          jsonLd = JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Chapter",
            "name": chapter.title,
            "isPartOf": { "@type": "Book", "name": story.title, "author": { "@type": "Person", "name": story.author } },
            "position": chapter.chapterNumber,
            "url": ogUrl, "inLanguage": "vi",
            "publisher": { "@type": "Organization", "name": siteName }
          });
        }
      }
    } else if (storyMatch) {
      const [_, slug] = storyMatch;
      const story = await Story.findOne({ slug }).select('title slug author description coverImage categories chapterCount').populate('categories', 'name').lean();
      if (story) {
        const genreNames = story.categories?.map(c => c.name).join(', ') || '';
        title = `${story.title} - ${siteName}`;
        description = story.description?.substring(0, 160) || `Đọc truyện ${story.title} online miễn phí trên ${siteName}.`;
        ogTitle = `${story.title} - Đọc truyện online miễn phí`;
        ogDescription = description.substring(0, 200);
        ogImage = story.coverImage || '';
        ogUrl = `${domain}/truyen/${story.slug}`;
        canonical = ogUrl;
        jsonLd = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Book",
          "name": story.title,
          "author": { "@type": "Person", "name": story.author },
          "description": story.description?.substring(0, 300) || '',
          "genre": genreNames, "bookFormat": "EBook", "inLanguage": "vi",
          "numberOfPages": story.chapterCount,
          "image": story.coverImage || '',
          "url": ogUrl,
          "publisher": { "@type": "Organization", "name": siteName, "url": domain }
        });
      }
    } else if (categoryMatch) {
      const Category = require('./models/Category');
      const [_, slug] = categoryMatch;
      const cat = await Category.findOne({ slug }).select('name slug').lean();
      if (cat) {
        title = `Truyện ${cat.name} hay nhất - ${siteName}`;
        description = `Đọc truyện ${cat.name} hay nhất online miễn phí. Tuyển tập truyện ${cat.name} full, cập nhật liên tục.`;
        ogTitle = `Truyện ${cat.name} hay nhất`;
        ogDescription = description;
        ogUrl = `${domain}/the-loai/${cat.slug}`;
        canonical = ogUrl;
      }
    } else if (reqPath === '/danh-sach') {
      title = `Tìm truyện - ${siteName}`;
      description = 'Tìm truyện online theo thể loại, tình trạng. Hơn 4000 truyện hay, cập nhật liên tục.';
      ogTitle = title;
      ogDescription = description;
      ogUrl = `${domain}/danh-sach`;
      canonical = ogUrl;
    } else if (reqPath === '/tim-kiem') {
      title = `Tìm kiếm truyện - ${siteName}`;
      description = `Tìm kiếm truyện online trên ${siteName}. Đọc truyện miễn phí, chất lượng cao.`;
      ogTitle = title;
      ogDescription = description;
      ogUrl = `${domain}/tim-kiem`;
      canonical = ogUrl;
    } else if (reqPath === '/dieu-khoan') {
      title = `Điều khoản sử dụng - ${siteName}`;
      description = `Điều khoản sử dụng dịch vụ của ${siteName}. Quy định và trách nhiệm khi sử dụng website.`;
      ogTitle = title;
      ogDescription = description;
      ogUrl = `${domain}/dieu-khoan`;
      canonical = ogUrl;
    } else if (reqPath === '/chinh-sach-bao-mat') {
      title = `Chính sách bảo mật - ${siteName}`;
      description = `Chính sách bảo mật thông tin người dùng của ${siteName}. Cách chúng tôi thu thập và bảo vệ dữ liệu.`;
      ogTitle = title;
      ogDescription = description;
      ogUrl = `${domain}/chinh-sach-bao-mat`;
      canonical = ogUrl;
    } else if (reqPath === '/bao-cao-ban-quyen') {
      title = `Báo cáo bản quyền (DMCA) - ${siteName}`;
      description = `Báo cáo vi phạm bản quyền trên ${siteName}. Chúng tôi cam kết gỡ nội dung vi phạm trong 48 giờ.`;
      ogTitle = title;
      ogDescription = description;
      ogUrl = `${domain}/bao-cao-ban-quyen`;
      canonical = ogUrl;
    }
  } catch (e) {
    // Fail gracefully — still serve the SPA
    console.error('SEO meta injection error:', e.message);
  }
  // Save to cache
  setCachedSeo(reqPath, { title, description, ogTitle, ogDescription, ogImage, ogUrl, canonical, jsonLd });
  } // end else (not cached)

  // Inject meta tags — replace defaults, add dynamic ones before </head>
  let result = html;
  // Replace default title
  result = result.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);
  // Replace favicon if custom
  if (site.faviconUrl && site.faviconUrl !== '/favicon.svg') {
    const favType = site.faviconUrl.endsWith('.ico') ? 'image/x-icon' : (site.faviconUrl.endsWith('.png') ? 'image/png' : 'image/svg+xml');
    result = result.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="${favType}" href="${site.faviconUrl}" />`);
  }
  // Remove default description meta
  result = result.replace(/<meta name="description"[^>]*\/?\/?>/, '');

  const metaTags = `
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:title" content="${escapeHtml(ogTitle)}" />
    <meta property="og:description" content="${escapeHtml(ogDescription)}" />
    <meta property="og:type" content="${chapterMatch || storyMatch ? 'article' : 'website'}" />
    <meta property="og:url" content="${escapeHtml(ogUrl)}" />
    <meta property="og:site_name" content="${escapeHtml(siteName)}" />
    <meta property="og:locale" content="vi_VN" />
    ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage.startsWith('/') ? domain + ogImage : ogImage)}" />` : ''}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
  `;

  result = result.replace(/<\/head>/, metaTags + '\n</head>');
  return result;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// SPA fallback — serve index.html with SEO meta injection for crawlers
// Read from dist directory (Vite build output)
app.get('*', async (req, res) => {
  const indexPath = path.join(__dirname, 'public', 'index.html');
  const fs = require('fs');
  try {
    let html = fs.readFileSync(indexPath, 'utf8');
    // Inject SEO meta for all requests (helps Google bot + social sharing)
    html = await injectMetaForSEO(req.path, html);
    res.send(html);
  } catch (err) {
    res.sendFile(indexPath);
  }
});

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error(`Error: ${err.message}`);
  server.close(() => process.exit(1));
});

module.exports = app;
