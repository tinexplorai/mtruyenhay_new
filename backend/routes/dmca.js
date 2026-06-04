const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { catchAsync } = require('../utils/helpers');
const DMCA = require('../models/DMCA');

// POST /api/dmca - Submit DMCA report (public, no auth required)
router.post(
  '/',
  catchAsync(async (req, res) => {
    const { name, email, type, storyUrl, description } = req.body;

    if (!name || !email || !storyUrl || !description) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng điền đầy đủ thông tin',
      });
    }

    const report = await DMCA.create({ name, email, type: type || 'copyright', storyUrl, description });

    res.status(201).json({
      success: true,
      data: { _id: report._id, createdAt: report.createdAt },
      message: 'Đã nhận yêu cầu. Chúng tôi sẽ xử lý trong 48 giờ.',
    });
  })
);

// GET /api/dmca - List DMCA reports (admin only)
router.get(
  '/',
  auth,
  catchAsync(async (req, res) => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
    }

    const reports = await DMCA.find()
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ success: true, data: reports });
  })
);

// PUT /api/dmca/:id - Update DMCA report status (admin only)
router.put(
  '/:id',
  auth,
  catchAsync(async (req, res) => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
    }

    const { status, note } = req.body;
    const updateFields = {};
    if (status) updateFields.status = status;
    if (note) updateFields.note = note;
    if (status === 'resolved' || status === 'rejected') updateFields.resolvedAt = new Date();

    const report = await DMCA.findByIdAndUpdate(req.params.id, updateFields, { new: true });
    if (!report) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy báo cáo' });
    }

    res.json({ success: true, data: report });
  })
);

module.exports = router;