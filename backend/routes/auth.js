const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const { catchAsync } = require('../utils/helpers');
const User = require('../models/User');

// POST /api/auth/register
router.post(
  '/register',
  catchAsync(async (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ thông tin',
      });
    }

    // Check existing user
    const existingUser = await User.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      const field = existingUser.email === email ? 'Email' : 'Tên người dùng';
      return res.status(400).json({
        success: false,
        message: `${field} đã tồn tại`,
      });
    }

    const user = new User({ username, email });
    user._password = password;
    await user.save();

    const token = user.generateAuthToken();
    const userData = user.toObject();
    delete userData.passwordHash;

    res.status(201).json({
      success: true,
      data: { user: userData, token },
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  catchAsync(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập email và mật khẩu',
      });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const token = user.generateAuthToken();
    const userData = user.toObject();
    delete userData.passwordHash;

    res.json({
      success: true,
      data: { user: userData, token },
    });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  auth,
  catchAsync(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy người dùng',
      });
    }
    res.json({ success: true, data: user });
  })
);

module.exports = router;