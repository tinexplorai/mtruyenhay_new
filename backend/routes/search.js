const express = require('express');
const router = express.Router();
const { catchAsync, paginate, buildPaginationResponse } = require('../utils/helpers');
const Story = require('../models/Story');
const Category = require('../models/Category');

// GET /api/search
router.get(
  '/',
  catchAsync(async (req, res) => {
    const { q, category, status, sort, minChapters, maxChapters, page: pageQuery, limit: limitQuery } = req.query;
    const { page, limit, skip } = paginate(req);

    const filter = {};
    let useTextSearch = false;

    if (q) {
      // Try text search first, fall back to regex if text index is missing
      try {
        // Check if text index exists by doing a quick count
        const testCount = await Story.countDocuments({ $text: { $search: q } });
        filter.$text = { $search: q };
        useTextSearch = true;
      } catch (err) {
        // Text index not available, use regex fallback
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { title: { $regex: escaped, $options: 'i' } },
          { author: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    if (category) {
      const cat = await Category.findOne({ slug: category });
      if (cat) {
        if (filter.$or) {
          // Combine regex $or with category using $and
          filter.$and = [
            { $or: filter.$or },
            { categories: cat._id },
          ];
          delete filter.$or;
        } else {
          filter.categories = cat._id;
        }
      }
    }

    if (status) filter.status = status;

    // Chapter count range filter
    if (minChapters || maxChapters) {
      filter.chapterCount = {};
      if (minChapters) filter.chapterCount.$gte = parseInt(minChapters);
      if (maxChapters) filter.chapterCount.$lte = parseInt(maxChapters);
    }

    // Sort options
    let sortOption;
    if (useTextSearch) {
      sortOption = { score: { $meta: 'textScore' }, updatedAt: -1 };
      if (sort === 'newest') sortOption = { createdAt: -1 };
      else if (sort === 'views') sortOption = { views: -1 };
      else if (sort === 'updated') sortOption = { updatedAt: -1 };
      else if (sort === 'follows') sortOption = { follows: -1 };
    } else {
      sortOption = { updatedAt: -1 };
      if (sort === 'newest') sortOption = { createdAt: -1 };
      else if (sort === 'views') sortOption = { views: -1 };
      else if (sort === 'follows') sortOption = { follows: -1 };
    }

    // If there's a text search query, add textScore to projection for ranking
    const projection = useTextSearch ? { score: { $meta: 'textScore' } } : {};

    const total = await Story.countDocuments(filter);
    const stories = await Story.find(filter, projection)
      .populate('categories', 'name slug')
      .sort(sortOption)
      .skip(skip)
      .limit(limit);

    res.json({
      success: true,
      data: stories,
      pagination: buildPaginationResponse(total, page, limit),
    });
  })
);

module.exports = router;