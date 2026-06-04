const express = require('express');
const router = express.Router();
const { catchAsync } = require('../utils/helpers');
const Category = require('../models/Category');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');

// GET /api/categories
router.get(
  '/',
  catchAsync(async (req, res) => {
    const categories = await Category.find().sort({ order: 1, name: 1 });
    res.json({ success: true, data: categories });
  })
);

// GET /api/categories/:slug
router.get(
  '/:slug',
  catchAsync(async (req, res) => {
    const category = await Category.findOne({ slug: req.params.slug });
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thể loại',
      });
    }

    const Story = require('../models/Story');
    const { page, limit, skip } = require('../utils/helpers').paginate(req);
    const total = await Story.countDocuments({ categories: category._id });
    const stories = await Story.find({ categories: category._id })
      .populate('categories', 'name slug')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit);

    res.json({
      success: true,
      data: { category, stories },
      pagination: require('../utils/helpers').buildPaginationResponse(total, page, limit),
    });
  })
);

// POST /api/categories (admin)
router.post(
  '/',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { name, description, order } = req.body;
    const category = new Category({ name, description, order });
    await category.save();
    res.status(201).json({ success: true, data: category });
  })
);

// PUT /api/categories/:slug (admin)
router.put(
  '/:slug',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const category = await Category.findOneAndUpdate(
      { slug: req.params.slug },
      req.body,
      { new: true, runValidators: true }
    );
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thể loại',
      });
    }
    res.json({ success: true, data: category });
  })
);

module.exports = router;