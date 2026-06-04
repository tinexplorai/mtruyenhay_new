const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync } = require('../utils/helpers');
const Page = require('../models/Page');

// ─── Public: Get published page by slug ────────────────
router.get(
  '/:slug',
  catchAsync(async (req, res) => {
    const page = await Page.findOne({ slug: req.params.slug });
    if (!page) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy trang' });
    }
    // Return even if not published for admin preview, but mark it
    res.json({
      success: true,
      data: {
        slug: page.slug,
        title: page.title,
        content: page.content,
        isPublished: page.isPublished,
        publishedAt: page.publishedAt,
        updatedAt: page.updatedAt,
      },
    });
  })
);

// ─── Admin: List all pages ──────────────────────────────
router.get(
  '/',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const pages = await Page.find().sort({ slug: 1 }).lean();
    res.json({ success: true, data: pages });
  })
);

// ─── Admin: Create or update a page ─────────────────────
router.put(
  '/:slug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { title, content } = req.body;
    const slug = req.params.slug;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Tiêu đề không được để trống' });
    }

    const page = await Page.findOneAndUpdate(
      { slug },
      {
        title,
        content: content || '',
        updatedBy: req.user._id,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, data: page });
  })
);

// ─── Admin: Publish/unpublish a page ────────────────────
router.patch(
  '/:slug/publish',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { isPublished } = req.body;
    const page = await Page.findOneAndUpdate(
      { slug: req.params.slug },
      {
        isPublished: isPublished !== false,
        publishedAt: isPublished !== false ? new Date() : undefined,
        updatedBy: req.user._id,
      },
      { new: true }
    );

    if (!page) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy trang' });
    }

    res.json({ success: true, data: page });
  })
);

// ─── Admin: Delete a page ──────────────────────────────
router.delete(
  '/:slug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const page = await Page.findOneAndDelete({ slug: req.params.slug });
    if (!page) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy trang' });
    }
    res.json({ success: true, message: 'Đã xóa trang' });
  })
);

module.exports = router;