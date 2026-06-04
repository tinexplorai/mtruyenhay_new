const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync } = require('../utils/helpers');
const Story = require('../models/Story');
const Chapter = require('../models/Chapter');
const Purchase = require('../models/Purchase');
const PurchaseUnlock = require('../models/PurchaseUnlock');
const SiteSetting = require('../models/SiteSetting');

// GET /api/stories/:storySlug/chapters - Get all chapters of a story
router.get(
  '/',
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.storySlug });
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const chapters = await Chapter.find({ storyId: story._id })
      .select('title slug chapterNumber views createdAt')
      .sort({ chapterNumber: 1 });

    // Ensure slug is always present (fallback for old data)
    const chaptersWithSlug = chapters.map(ch => ({
      ...ch.toObject(),
      slug: ch.slug || `chuong-${ch.chapterNumber}`,
    }));

    res.json({ success: true, data: chaptersWithSlug });
  })
);

// GET /api/stories/:storySlug/:chapterSlug - Get a single chapter
// GET /api/stories/:storySlug/:chapterSlug - Get a single chapter
// Optional auth: if user is logged in and has purchased, they can see VIP content
router.get(
  '/:chapterSlug',
  catchAsync(async (req, res) => {
    // Check if user is authenticated (optional)
    let userId = null;
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (token) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.id;
      } catch (e) {
        // Invalid token, proceed as guest
      }
    }
    const story = await Story.findOne({ slug: req.params.storySlug })
      .populate('categories', 'name slug');
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const chapter = await Chapter.findOne({
      storyId: story._id,
      $or: [
        { slug: req.params.chapterSlug },
        { chapterNumber: parseInt(req.params.chapterSlug.replace('chuong-', '')) }
      ]
    });

    if (!chapter) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy chương',
      });
    }

    // Increment views using $inc (no full document load/save)
    await Promise.all([
      Chapter.updateOne({ _id: chapter._id }, { $inc: { views: 1 } }),
      Story.updateOne({ _id: story._id }, { $inc: { views: 1 } }),
    ]);

    // Get prev/next + total count (lightweight, no full chapter list)
    const [prevChapter, nextChapter, totalChapters] = await Promise.all([
      Chapter.findOne({
        storyId: story._id,
        chapterNumber: chapter.chapterNumber - 1,
      }).select('title slug chapterNumber').lean(),
      Chapter.findOne({
        storyId: story._id,
        chapterNumber: chapter.chapterNumber + 1,
      }).select('title slug chapterNumber').lean(),
      Chapter.countDocuments({ storyId: story._id }),
    ]);

    // Build lightweight chapter list for navigation (only numbers/titles)
    const chapterList = await Chapter.find({ storyId: story._id })
      .select('title slug chapterNumber -_id')
      .sort({ chapterNumber: 1 })
      .lean();

    // Check access: purchased OR manually unlocked
    let hasPurchased = false;
    let hasManualUnlock = false;
    
    if (userId) {
      hasPurchased = await Purchase.hasActivePurchase(userId, story._id);
      if (!hasPurchased) {
        hasManualUnlock = await PurchaseUnlock.hasActiveUnlock(userId, story._id);
      }
    }
    
    const hasAccess = hasPurchased || hasManualUnlock;

    // Check if purchases are enabled
    const SiteSetting = require('../models/SiteSetting');
    const enablePurchasesSetting = await SiteSetting.findOne({ key: 'enablePurchases' }).lean();
    const enablePurchases = enablePurchasesSetting ? enablePurchasesSetting.value !== 'false' : true;

    // Get free chapter limit (story-specific or global default from DB)
    let freeChapterLimit = story.freeChapterLimit;
    if (freeChapterLimit === null || freeChapterLimit === undefined) {
      const setting = await SiteSetting.findOne({ key: 'defaultFreeChapterLimit' });
      freeChapterLimit = setting ? parseInt(setting.value) : 100;
    }
    
    // Prepare chapter data
    const chapterData = chapter.toObject();
    
    // Free chapters policy:
    // - If purchases disabled: ALL chapters are free
    // - Truyện ≤ freeChapterLimit: TẤT CẢ free
    // - Truyện > freeChapterLimit: Chapters 1-freeChapterLimit free, chapters (freeChapterLimit+1)+ cần mua
    const isStoryShort = story.chapterCount <= freeChapterLimit;
    const isFreeChapter = !enablePurchases || isStoryShort || chapter.chapterNumber <= freeChapterLimit;
    
    // If no access AND story is long AND chapter > limit, truncate content
    if (!hasAccess && !isFreeChapter && chapterData.content && chapterData.content.length > 500) {
      const previewLength = Math.min(Math.floor(chapterData.content.length * 0.3), 500);
      let previewContent = chapterData.content.substring(0, previewLength);
      // Clean up truncated HTML: remove trailing incomplete tags
      previewContent = previewContent.replace(/<[^>]*$/, '');
      // Remove the ads div from preview
      previewContent = previewContent.replace(/<div\s+id="ads-chapter-top"[^>]*><\/div>/g, '');
      previewContent = previewContent.trim();
      chapterData.content = previewContent;
      chapterData.isPreview = true;
      chapterData.isFreeChapter = false;
    } else {
      // Full content (has access OR free chapter OR purchases disabled)
      chapterData.isPreview = false;
      chapterData.isFreeChapter = isFreeChapter;
      chapterData.isStoryShort = isStoryShort || !enablePurchases;
      chapterData.hasAccess = hasAccess || !enablePurchases;
    }

    res.json({
      success: true,
      data: {
        story: {
          _id: story._id,
          title: story.title,
          slug: story.slug,
          categories: story.categories,
          status: story.status,
          freeChapterLimit,
          enablePurchases,
        },
        chapter: chapterData,
        hasPurchased,
        prevChapter,
        nextChapter,
        chapterList,
      },
    });
  })
);

// POST /api/stories/:storySlug/chapters - Create chapter (admin)
router.post(
  '/',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.storySlug });
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const { title, content, chapterNumber } = req.body;

    // Auto-increment chapter number if not provided
    let num = chapterNumber;
    if (!num) {
      const lastChapter = await Chapter.findOne({ storyId: story._id })
        .sort({ chapterNumber: -1 });
      num = lastChapter ? lastChapter.chapterNumber + 1 : 1;
    }

    const chapter = new Chapter({
      storyId: story._id,
      title: title || `Chương ${num}`,
      chapterNumber: num,
      content,
    });

    await chapter.save();

    // Update story
    story.chapterCount = await Chapter.countDocuments({ storyId: story._id });
    story.lastChapter = chapter._id;
    await story.save();

    res.status(201).json({ success: true, data: chapter });
  })
);

// PUT /api/chapters/:id - Update chapter (admin)
router.put(
  '/:chapterSlug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.storySlug });
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const chapter = await Chapter.findOneAndUpdate(
      { storyId: story._id, $or: [{ slug: req.params.chapterSlug }, { chapterNumber: parseInt(req.params.chapterSlug.replace('chuong-', '')) }] },
      req.body,
      { new: true, runValidators: true }
    );

    if (!chapter) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy chương',
      });
    }

    res.json({ success: true, data: chapter });
  })
);

// DELETE /api/chapters/:id - Delete chapter (admin)
router.delete(
  '/:chapterSlug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const story = await Story.findOne({ slug: req.params.storySlug });
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const chapter = await Chapter.findOneAndDelete({
      storyId: story._id,
      $or: [{ slug: req.params.chapterSlug }, { chapterNumber: parseInt(req.params.chapterSlug.replace('chuong-', '')) }]
    });

    if (!chapter) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy chương',
      });
    }

    // Update story chapter count
    story.chapterCount = await Chapter.countDocuments({ storyId: story._id });
    await story.save();

    res.json({ success: true, message: 'Đã xóa chương thành công' });
  })
);

module.exports = router;