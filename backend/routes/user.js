const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const auth = require('../middleware/auth');
const { catchAsync, paginate, buildPaginationResponse } = require('../utils/helpers');
const Story = require('../models/Story');
const Follow = require('../models/Follow');
const ReadingHistory = require('../models/ReadingHistory');
const User = require('../models/User');

// Ensure public uploads/avatars directory exists so /uploads/avatars/* is served.
const avatarDir = path.join(__dirname, '..', 'public', 'uploads', 'avatars');
if (!fs.existsSync(avatarDir)) {
  fs.mkdirSync(avatarDir, { recursive: true });
}

function deleteLocalAvatar(avatarUrl) {
  if (!avatarUrl || !avatarUrl.startsWith('/uploads/avatars/')) return;

  const relativePath = avatarUrl.replace(/^\/+/, '');
  const possiblePaths = [
    path.join(__dirname, '..', 'public', relativePath),
    path.join(__dirname, '..', relativePath),
  ];

  for (const filePath of possiblePaths) {
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) {}
    }
  }
}

// Multer config for avatar upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, avatarDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${req.user._id}-${Date.now()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype.split('/')[1]);
    if (ext && mime) return cb(null, true);
    cb(new Error('Chỉ hỗ trợ ảnh (jpg, png, gif, webp)'));
  },
});

// POST /api/user/avatar - Upload avatar
router.post(
  '/avatar',
  auth,
  (req, res, next) => {
    upload.single('avatar')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: 'Ảnh quá lớn (tối đa 2MB)' });
        }
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  catchAsync(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn ảnh' });
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    // Delete old avatar file if it's a local upload
    const user = await User.findById(req.user._id);
    deleteLocalAvatar(user.avatar);

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatarUrl },
      { new: true }
    );

    res.json({ success: true, data: updated });
  })
);

// DELETE /api/user/avatar - Remove avatar
router.delete(
  '/avatar',
  auth,
  catchAsync(async (req, res) => {
    const user = await User.findById(req.user._id);
    deleteLocalAvatar(user.avatar);
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: '' },
      { new: true }
    );
    res.json({ success: true, data: updated });
  })
);

// PUT /api/user/profile - Update user profile
router.put(
  '/profile',
  auth,
  catchAsync(async (req, res) => {
    const { displayName } = req.body;
    const updateFields = {};
    if (displayName !== undefined) {
      if (displayName.length > 0 && displayName.length <= 50) {
        updateFields.displayName = displayName;
      } else if (displayName.length === 0) {
        updateFields.displayName = '';
      }
    }
    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu để cập nhật' });
    }
    const user = await User.findByIdAndUpdate(req.user._id, updateFields, { new: true, runValidators: true });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }
    res.json({ success: true, data: user });
  })
);

// GET /api/user/follows - Get user's followed stories
router.get(
  '/follows',
  auth,
  catchAsync(async (req, res) => {
    const { page, limit, skip } = paginate(req);

    const follows = await Follow.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'storyId',
        populate: { path: 'categories', select: 'name slug' },
      });

    const total = await Follow.countDocuments({ userId: req.user._id });
    const stories = follows
      .map((f) => f.storyId)
      .filter(Boolean);

    res.json({
      success: true,
      data: stories,
      pagination: buildPaginationResponse(total, page, limit),
    });
  })
);

// POST /api/user/follows/:storyId - Follow a story
router.post(
  '/follows/:storyId',
  auth,
  catchAsync(async (req, res) => {
    const story = await Story.findById(req.params.storyId);
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const existing = await Follow.findOne({
      userId: req.user._id,
      storyId: story._id,
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã theo dõi truyện này',
      });
    }

    await Follow.create({ userId: req.user._id, storyId: story._id });
    story.follows += 1;
    await story.save();

    res.status(201).json({ success: true, message: 'Đã theo dõi truyện' });
  })
);

// DELETE /api/user/follows/:storyId - Unfollow a story
router.delete(
  '/follows/:storyId',
  auth,
  catchAsync(async (req, res) => {
    const follow = await Follow.findOneAndDelete({
      userId: req.user._id,
      storyId: req.params.storyId,
    });

    if (!follow) {
      return res.status(404).json({
        success: false,
        message: 'Bạn chưa theo dõi truyện này',
      });
    }

    const story = await Story.findById(req.params.storyId);
    if (story && story.follows > 0) {
      story.follows -= 1;
      await story.save();
    }

    res.json({ success: true, message: 'Đã bỏ theo dõi truyện' });
  })
);

// GET /api/user/history - Get reading history
router.get(
  '/history',
  auth,
  catchAsync(async (req, res) => {
    const { page, limit, skip } = paginate(req);

    const histories = await ReadingHistory.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('storyId', 'title slug coverImage author')
      .populate('chapterId', 'title slug chapterNumber');

    const total = await ReadingHistory.countDocuments({ userId: req.user._id });

    res.json({
      success: true,
      data: histories,
      pagination: buildPaginationResponse(total, page, limit),
    });
  })
);

// POST /api/user/history - Update reading history
router.post(
  '/history',
  auth,
  catchAsync(async (req, res) => {
    const { storyId, chapterId, chapterNumber } = req.body;

    if (!storyId || !chapterId) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu thông tin truyện hoặc chương',
      });
    }

    const history = await ReadingHistory.findOneAndUpdate(
      { userId: req.user._id, storyId },
      { chapterId, chapterNumber, updatedAt: new Date() },
      { new: true, upsert: true }
    );

    res.json({ success: true, data: history });
  })
);

// DELETE /api/user/history/:id - Remove single reading history entry
router.delete(
  '/history/:id',
  auth,
  catchAsync(async (req, res) => {
    const history = await ReadingHistory.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!history) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy lịch sử đọc',
      });
    }

    res.json({ success: true, message: 'Đã xóa' });
  })
);

// DELETE /api/user/history - Clear all reading history
router.delete(
  '/history',
  auth,
  catchAsync(async (req, res) => {
    await ReadingHistory.deleteMany({ userId: req.user._id });
    res.json({ success: true, message: 'Đã xóa lịch sử đọc' });
  })
);

module.exports = router;
