const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync, paginate, buildPaginationResponse } = require('../utils/helpers');
const Story = require('../models/Story');
const Chapter = require('../models/Chapter');
const Category = require('../models/Category');
const Purchase = require('../models/Purchase');

// ─── Cache for /top endpoint (10 min TTL) ─────────────
let topCache = null;
let topCacheTs = 0;
const TOP_CACHE_TTL = 10 * 60 * 1000;

// ─── Cache for /recently-updated endpoint (3 min TTL) ────
let recentCache = null;
let recentCacheTs = 0;
const RECENT_CACHE_TTL = 10 * 60 * 1000;

// ─── Cache for category & tag queries (5 min TTL) ─────────
const sectionCache = new Map();
const SECTION_CACHE_TTL = 10 * 60 * 1000;

// ─── Pre-warm caches on startup ────────────────────────
function warmCaches() {
  const axios = require('axios');
  const url = 'http://localhost:' + (process.env.PORT || 5000);
  setTimeout(() => {
    Promise.all([
      axios.get(url + '/api/stories/top').catch(() => {}),
      axios.get(url + '/api/stories/recently-updated?limit=20').catch(() => {}),
      axios.get(url + '/api/stories/by-tag/noi-bat?limit=5').catch(() => {}),
      axios.get(url + '/api/stories/by-tag/thinh-hanh?limit=7').catch(() => {}),
      axios.get(url + '/api/stories/by-tag/hoan-thanh?limit=20').catch(() => {}),
      axios.get(url + '/api/stories?category=xuyen-khong&limit=20&sort=views').catch(() => {}),
      axios.get(url + '/api/stories?category=ngon-tinh&limit=20&sort=views').catch(() => {}),
      axios.get(url + '/api/stories?category=khoa-huyen&limit=20&sort=views').catch(() => {}),
      axios.get(url + '/api/categories').catch(() => {}),
    ]).then(() => console.log('[Cache] Pre-warmed all homepage endpoints'));
  }, 3000);
}
warmCaches();

// GET /api/stories/top - Top stories + stats for sidebar
router.get(
  '/top',
  catchAsync(async (req, res) => {
    const now = Date.now();
    if (topCache && (now - topCacheTs) < TOP_CACHE_TTL) {
      return res.json({ success: true, data: topCache, _cached: true });
    }

    const dateNow = new Date();
    const weekAgo = new Date(dateNow.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(dateNow.getTime() - 30 * 24 * 60 * 60 * 1000);

    const select = 'title slug views follows chapterCount rating status coverImage categories';
    const populate = { path: 'categories', select: 'name slug' };
    const limit = 26;

    const [
      topWeek, topMonth, topAll, topChapters, topRated,
      totalStories, totalChapters, ongoingStories, completedStories, totalViews,
    ] = await Promise.all([
      // Top views this week
      Story.find({ updatedAt: { $gte: weekAgo }, hidden: { $ne: true } })
        .select(select).populate(populate).sort({ views: -1 }).limit(limit).lean(),
      // Top views this month
      Story.find({ updatedAt: { $gte: monthAgo }, hidden: { $ne: true } })
        .select(select).populate(populate).sort({ views: -1 }).limit(limit).lean(),
      // Top views all time
      Story.find({ hidden: { $ne: true } })
        .select(select).populate(populate).sort({ views: -1 }).limit(limit).lean(),
      // Most chapters
      Story.find({ hidden: { $ne: true } })
        .select(select).populate(populate).sort({ chapterCount: -1 }).limit(limit).lean(),
      // Top rated
      Story.find({ rating: { $gt: 0 }, hidden: { $ne: true } })
        .select(select).populate(populate).sort({ rating: -1 }).limit(limit).lean(),
      Story.countDocuments({ hidden: { $ne: true } }),
      Chapter.estimatedDocumentCount(),
      Story.countDocuments({ status: 'ongoing', hidden: { $ne: true } }),
      Story.countDocuments({ status: 'completed', hidden: { $ne: true } }),
      Story.aggregate([{ $group: { _id: null, total: { $sum: '$views' } } }]),
    ]);

    const result = {
      topWeek,
      topMonth,
      topAll,
      topChapters,
      topRated,
      stats: {
        totalStories,
        totalChapters,
        ongoingStories,
        completedStories,
        totalViews: totalViews[0]?.total || 0,
      },
    };

    topCache = result;
    topCacheTs = Date.now();

    res.json({ success: true, data: result });
  })
);

// GET /api/stories - List stories with filters
router.get(
  '/',
  catchAsync(async (req, res) => {
    const { page: pageQuery, limit: limitQuery, category, status, sort, search, tag } = req.query;
    const { page, limit, skip } = paginate(req);

    // Cache category queries (used on homepage sections)
    if (category && !search && !status) {
      const cacheKey = `cat:${category}:sort:${sort || 'updated'}:page:${page}:limit:${limit}`;
      const cached = sectionCache.get(cacheKey);
      if (cached && (Date.now() - cached.ts) < SECTION_CACHE_TTL) {
        return res.json(cached.data);
      }
    }

    const hiddenFilter = { hidden: { $ne: true } };
    const filter = { ...hiddenFilter };
    if (category) {
      const cat = await Category.findOne({ slug: category });
      if (cat) filter.categories = cat._id;
    }
    if (status) filter.status = status;
    if (tag) filter.tags = tag;
    if (search) {
      filter.$text = { $search: search };
    }

    let sortOption = { updatedAt: -1 };
    if (sort === 'newest') sortOption = { createdAt: -1 };
    else if (sort === 'views') sortOption = { views: -1 };
    else if (sort === 'follows') sortOption = { follows: -1 };
    else if (sort === 'updated') sortOption = { updatedAt: -1 };

    const total = await Story.countDocuments(filter);
    const stories = await Story.find(filter)
      .populate('categories', 'name slug')
      .sort(sortOption)
      .skip(skip)
      .limit(limit);

    const responseData = {
      success: true,
      data: stories,
      pagination: buildPaginationResponse(total, page, limit),
    };

    // Cache category queries
    if (category && !search && !status) {
      const cacheKey = `cat:${category}:sort:${sort || 'updated'}:page:${page}:limit:${limit}`;
      sectionCache.set(cacheKey, { data: responseData, ts: Date.now() });
    }

    res.json(responseData);
  })
);

// GET /api/stories/featured - Get featured stories (legacy, now uses tags)
router.get(
  '/featured',
  catchAsync(async (req, res) => {
    const cacheKey = 'featured:10';
    const cached = sectionCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < SECTION_CACHE_TTL) {
      return res.json(cached.data);
    }

    const stories = await Story.find({ $or: [{ featured: true }, { tags: 'noi-bat' }], hidden: { $ne: true } })
      .populate('categories', 'name slug')
      .sort({ updatedAt: -1 })
      .limit(10);

    const responseData = { success: true, data: stories };
    sectionCache.set(cacheKey, { data: responseData, ts: Date.now() });
    res.json(responseData);
  })
);

// GET /api/stories/by-tag/:tag - Get stories by tag
router.get(
  '/by-tag/:tag',
  catchAsync(async (req, res) => {
    const { tag } = req.params;
    const { limit: limitQuery } = req.query;
    const limit = parseInt(limitQuery, 10) || 20;

    const validTags = ['thinh-hanh', 'de-xuat', 'noi-bat', 'hoan-thanh', 'don-doc', 'yeu-thich', 'moi-cap-nhat'];
    if (!validTags.includes(tag)) {
      return res.status(400).json({ success: false, message: 'Tag không hợp lệ' });
    }

    // Cache by-tag queries
    const cacheKey = `tag:${tag}:limit:${limit}`;
    const cached = sectionCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < SECTION_CACHE_TTL) {
      return res.json(cached.data);
    }

    let sortOption = { updatedAt: -1 };
    if (tag === 'thinh-hanh') sortOption = { views: -1 };
    if (tag === 'noi-bat') sortOption = { views: -1 };
    if (tag === 'yeu-thich') sortOption = { follows: -1 };

    const filter = { hidden: { $ne: true }, tags: tag };
    // For hoan-thanh also match by status
    if (tag === 'hoan-thanh') {
      filter.$or = [{ tags: 'hoan-thanh' }, { status: 'completed' }];
      delete filter.tags;
    }
    // For moi-cap-nhat use recently updated (no tag filter needed)
    if (tag === 'moi-cap-nhat') {
      delete filter.tags;
    }

    const stories = await Story.find(filter)
      .populate('categories', 'name slug')
      .populate('lastChapter', 'title slug chapterNumber')
      .sort(sortOption)
      .limit(limit);

    const responseData = { success: true, data: stories };
    sectionCache.set(cacheKey, { data: responseData, ts: Date.now() });
    res.json(responseData);
  })
);

// GET /api/stories/completed - Get completed stories
router.get(
  '/completed',
  catchAsync(async (req, res) => {
    const { limit: limitQuery } = req.query;
    const limit = parseInt(limitQuery, 10) || 20;

    const cacheKey = `completed:limit:${limit}`;
    const cached = sectionCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < SECTION_CACHE_TTL) {
      return res.json(cached.data);
    }

    const stories = await Story.find({ status: 'completed', hidden: { $ne: true } })
      .populate('categories', 'name slug')
      .sort({ updatedAt: -1 })
      .limit(limit);

    const responseData = { success: true, data: stories };
    sectionCache.set(cacheKey, { data: responseData, ts: Date.now() });
    res.json(responseData);
  })
);

// GET /api/stories/recently-updated
router.get(
  '/recently-updated',
  catchAsync(async (req, res) => {
    const { limit: limitQuery } = req.query;
    const limit = parseInt(limitQuery, 10) || 20;

    // Check cache
    const now = Date.now();
    if (recentCache && (now - recentCacheTs) < RECENT_CACHE_TTL) {
      return res.json({ success: true, data: recentCache.slice(0, limit), _cached: true });
    }

    // Step 1: Get recent stories (exclude hidden)
    const stories = await Story.find({ hidden: { $ne: true } })
      .populate('categories', 'name slug')
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean();

    // Step 2: Get latest chapter per story using aggregation (only for these stories)
    const storyIds = stories.map(s => s._id);
    const latestChapters = await Chapter.aggregate([
      { $match: { storyId: { $in: storyIds } } },
      { $sort: { chapterNumber: -1 } },
      { $group: { _id: '$storyId', title: { $first: '$title' }, slug: { $first: '$slug' }, chapterNumber: { $first: '$chapterNumber' } } },
    ]);

    // Build chapterMap
    const chapterMap = {};
    for (const ch of latestChapters) {
      chapterMap[ch._id.toString()] = { title: ch.title, slug: ch.slug, chapterNumber: ch.chapterNumber };
    }

    // Attach latestChapter
    const result = stories.map(s => ({
      ...s,
      latestChapter: chapterMap[s._id.toString()] || null,
    }));

    // Cache the result
    recentCache = result;
    recentCacheTs = Date.now();

    res.json({ success: true, data: result });
  })
);

// GET /api/stories/:slug
router.get(
  '/:slug',
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.slug })
      .populate('categories', 'name slug')
      .populate('postedBy', 'username');

    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    // Increment views using $inc (no full document save)
    await Story.updateOne({ _id: story._id }, { $inc: { views: 1 } });

    // Get chapters list (only number, title, slug for listing)
    const chapters = await Chapter.find({ storyId: story._id })
      .select('title slug chapterNumber createdAt -_id')
      .sort({ chapterNumber: 1 })
      .lean();

    // Calculate pricing info
    const storyData = story.toObject();
    
    // Get purchase config from DB
    const SiteSetting = require('../models/SiteSetting');
    const configKeys = ['purchaseTiers', 'defaultFreeChapterLimit', 'purchaseDurationDays'];
    const configSettings = await SiteSetting.find({ key: { $in: configKeys } }).lean();
    const configMap = {};
    for (const s of configSettings) configMap[s.key] = s.value;
    
    const dbTiers = configMap.purchaseTiers || null;
    
    // Custom price or default tier
    if (storyData.customPrice !== null && storyData.customPrice !== undefined) {
      storyData.price = storyData.customPrice;
      storyData.priceDisplay = new Intl.NumberFormat('vi-VN').format(storyData.customPrice) + 'đ';
    } else {
      const { tier, price } = Purchase.getPriceTier(storyData.chapterCount, dbTiers);
      storyData.price = price;
      storyData.priceDisplay = new Intl.NumberFormat('vi-VN').format(price) + 'đ';
      storyData.priceTier = tier;
    }
    
    // Free chapter limit (custom or global default)
    if (storyData.freeChapterLimit === null || storyData.freeChapterLimit === undefined) {
      storyData.freeChapterLimit = configMap.defaultFreeChapterLimit != null ? parseInt(configMap.defaultFreeChapterLimit) : 100;
    }
    storyData.isFreeStory = storyData.chapterCount <= storyData.freeChapterLimit;
    storyData.purchaseDurationDays = configMap.purchaseDurationDays != null ? parseInt(configMap.purchaseDurationDays) : 365;

    // Check if purchases are enabled
    const enablePurchasesSetting = await SiteSetting.findOne({ key: 'enablePurchases' }).lean();
    const enablePurchases = enablePurchasesSetting ? enablePurchasesSetting.value !== 'false' : true;
    storyData.enablePurchases = enablePurchases;
    // When purchases disabled, all stories are effectively free
    if (!enablePurchases) {
      storyData.isFreeStory = true;
    }

    // Add chapters list to response
    storyData.chapters = chapters;

    res.json({
      success: true,
      data: storyData,
    });
  })
);

// POST /api/stories - Create story (admin)
router.post(
  '/',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { title, author, description, coverImage, categories, status, tags } = req.body;

    const story = new Story({
      title,
      author,
      description,
      coverImage,
      categories,
      status,
      tags: tags || [],
      postedBy: req.user._id,
    });

    await story.save();
    await story.populate('categories', 'name slug');

    res.status(201).json({ success: true, data: story });
  })
);

// PUT /api/stories/:slug - Update story (admin)
router.put(
  '/:slug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { title, author, description, coverImage, categories, status, featured, tags } = req.body;

    const updateData = { title, author, description, coverImage, categories, status, featured };
    if (tags) updateData.tags = tags;

    const story = await Story.findOneAndUpdate(
      { slug: req.params.slug },
      updateData,
      { new: true, runValidators: true }
    ).populate('categories', 'name slug');

    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    res.json({ success: true, data: story });
  })
);

// DELETE /api/stories/:slug - Delete story (admin)
router.delete(
  '/:slug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.slug });
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    // Delete all chapters
    await Chapter.deleteMany({ storyId: story._id });
    await story.deleteOne();

    res.json({ success: true, message: 'Đã xóa truyện thành công' });
  })
);

module.exports = router;