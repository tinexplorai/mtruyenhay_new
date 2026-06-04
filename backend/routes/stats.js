const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync } = require('../utils/helpers');
const Story = require('../models/Story');
const Chapter = require('../models/Chapter');
const User = require('../models/User');
const Category = require('../models/Category');
const Follow = require('../models/Follow');

// ─── In-memory cache for dashboard stats (5 min TTL) ─────────────
let dashboardCache = null;
let dashboardCacheTs = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Build dashboard data from DB (shared by warmup + route)
async function buildDashboardData() {
  const [
    totalStories, totalChapters, totalUsers, totalCategories, totalFollows,
    ongoingStories, completedStories,
    storiesByCategory, categories,
    storiesByTag, storiesNoTag,
    totalViews, totalWords,
    recentlyUpdated, newThisWeek,
    topStories, topFollowedStories, topChapterStories,
    monthlyGrowth, monthlyChapterGrowth,
  ] = await Promise.all([
    Story.countDocuments(),
    Chapter.countDocuments(),
    User.countDocuments(),
    Category.countDocuments(),
    Follow.countDocuments(),
    Story.countDocuments({ status: 'ongoing' }),
    Story.countDocuments({ status: 'completed' }),
    Story.aggregate([{ $unwind: '$categories' }, { $group: { _id: '$categories', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Category.find().lean(),
    Story.aggregate([{ $unwind: { path: '$tags', preserveNullAndEmptyArrays: false } }, { $group: { _id: '$tags', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Story.countDocuments({ $or: [{ tags: { $size: 0 } }, { tags: { $exists: false } }] }),
    Story.aggregate([{ $group: { _id: null, totalViews: { $sum: '$views' } } }]),
    Chapter.aggregate([{ $group: { _id: null, totalWords: { $sum: '$wordCount' } } }]),
    Story.countDocuments({ updatedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }),
    Story.countDocuments({ createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }),
    Story.find().sort({ views: -1 }).limit(10).populate('categories', 'name slug').lean(),
    Story.find().sort({ follows: -1 }).limit(10).populate('categories', 'name slug').lean(),
    Story.find().sort({ chapterCount: -1 }).limit(10).populate('categories', 'name slug').lean(),
    Story.aggregate([{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }, { $sort: { _id: -1 } }, { $limit: 6 }]),
    Chapter.aggregate([{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }, { $sort: { _id: -1 } }, { $limit: 6 }]),
  ]);

  const categoryMap = {};
  categories.forEach(c => { categoryMap[c._id.toString()] = c; });
  const storiesByCategoryLabel = storiesByCategory.map(item => ({
    _id: item._id, name: categoryMap[item._id?.toString()]?.name || 'Không rõ', slug: categoryMap[item._id?.toString()]?.slug || '', count: item.count,
  }));

  const tagLabels = { 'thinh-hanh': '🔥 Thịnh hành', 'de-xuat': '💡 Đề xuất', 'noi-bat': '⭐ Nổi bật', 'hoan-thanh': '✅ Hoàn thành', 'don-doc': '📖 Đón đọc', 'yeu-thich': '❤️ Yêu thích', 'moi-cap-nhat': '🆕 Mới cập nhật' };
  const storiesByTagLabel = storiesByTag.map(item => ({ key: item._id, label: tagLabels[item._id] || item._id, count: item.count }));

  return {
    totalStories, totalChapters, totalUsers, totalCategories, totalFollows,
    ongoingStories, completedStories,
    totalViews: totalViews[0]?.totalViews || 0,
    totalWords: totalWords[0]?.totalWords || 0,
    recentlyUpdated, newThisWeek, storiesNoTag,
    storiesByCategory: storiesByCategoryLabel, storiesByTag: storiesByTagLabel,
    topStories, topFollowedStories, topChapterStories,
    monthlyGrowth: monthlyGrowth.reverse(),
    monthlyChapterGrowth: monthlyChapterGrowth.reverse(),
  };
}

// Warm cache on module load
async function warmDashboardCache() {
  try {
    dashboardCache = await buildDashboardData();
    dashboardCacheTs = Date.now();
    console.log('✅ Dashboard stats cache warmed');
  } catch (e) {
    console.log('⚠️ Cache warm failed (will populate on first request):', e.message);
  }
}

// Schedule warm after DB connects, then refresh every 5 min
setTimeout(warmDashboardCache, 3000);
setInterval(warmDashboardCache, CACHE_TTL);

// GET /api/stats - Admin dashboard stats
router.get(
  '/',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const totalStories = await Story.countDocuments();
    const totalChapters = await Chapter.countDocuments();
    const totalUsers = await User.countDocuments();
    const totalCategories = await Category.countDocuments();
    const totalFollows = await Follow.countDocuments();

    const ongoingStories = await Story.countDocuments({ status: 'ongoing' });
    const completedStories = await Story.countDocuments({ status: 'completed' });

    const topStories = await Story.find()
      .sort({ views: -1 })
      .limit(10)
      .populate('categories', 'name slug');

    const recentStories = await Story.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('categories', 'name slug');

    res.json({
      success: true,
      data: {
        totalStories,
        totalChapters,
        totalUsers,
        totalCategories,
        totalFollows,
        ongoingStories,
        completedStories,
        topStories,
        recentStories,
      },
    });
  })
);

// GET /api/stats/dashboard - Detailed statistics (cached)
router.get(
  '/dashboard',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const now = Date.now();
    if (dashboardCache && (now - dashboardCacheTs) < CACHE_TTL) {
      return res.json({ success: true, data: dashboardCache, _cached: true });
    }

    const data = await buildDashboardData();
    dashboardCache = data;
    dashboardCacheTs = Date.now();

    res.json({ success: true, data });
  })
);

module.exports = router;