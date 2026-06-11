const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { catchAsync } = require('../utils/helpers');
const SiteSetting = require('../models/SiteSetting');

// ─── Multer config for logo/favicon upload ────
const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const name = file.fieldname === 'logo' ? 'logo' : 'favicon';
    cb(null, `${name}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|svg|ico|webp)$/i;
    if (allowed.test(path.extname(file.originalname))) cb(null, true);
    else cb(new Error('Chỉ chấp nhận file ảnh (jpg, png, gif, svg, ico, webp)'));
  },
});

// ─── Public: Get all site settings ──────────────────
router.get(
  '/',
  catchAsync(async (req, res) => {
    const settings = await SiteSetting.find({}).lean();
    const result = {};
    for (const s of settings) {
      result[s.key] = s.value;
    }
    // Defaults
    if (!result.siteName) result.siteName = 'mtruyenhay';
    if (!result.logoUrl) result.logoUrl = '';
    if (!result.faviconUrl) result.faviconUrl = '/favicon.svg';
    if (!result.contactEmail) result.contactEmail = 'contact@mtruyenhay.com';
    res.json({ success: true, data: result });
  })
);

// ─── Admin: Update site name ─────────────────────
router.put(
  '/site-name',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { siteName } = req.body;
    if (!siteName || !siteName.trim()) {
      return res.status(400).json({ success: false, message: 'Tên website không được để trống' });
    }
    const setting = await SiteSetting.findOneAndUpdate(
      { key: 'siteName' },
      { value: siteName.trim() },
      { new: true, upsert: true }
    );
    res.json({ success: true, data: setting });
  })
);

// ─── Admin: Update contact email ───────────────
router.put(
  '/contact-email',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { contactEmail } = req.body;
    if (!contactEmail || !contactEmail.trim()) {
      return res.status(400).json({ success: false, message: 'Email liên hệ không được để trống' });
    }
    const email = contactEmail.trim();
    // Basic email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Email không hợp lệ' });
    }
    const setting = await SiteSetting.findOneAndUpdate(
      { key: 'contactEmail' },
      { value: email },
      { new: true, upsert: true }
    );
    res.json({ success: true, data: setting });
  })
);

// ─── Admin: Upload logo ──────────────────────────
router.post(
  '/logo',
  auth,
  admin,
  upload.single('logo'),
  catchAsync(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn file logo' });
    }

    // Remove old logo files
    const files = fs.readdirSync(uploadDir);
    for (const f of files) {
      if (f.startsWith('logo.') && f !== req.file.filename) {
        fs.unlinkSync(path.join(uploadDir, f));
      }
    }

    const logoUrl = `/uploads/${req.file.filename}`;
    await SiteSetting.findOneAndUpdate(
      { key: 'logoUrl' },
      { value: logoUrl },
      { new: true, upsert: true }
    );

    res.json({ success: true, data: { logoUrl } });
  })
);

// ─── Admin: Upload favicon ───────────────────────
router.post(
  '/favicon',
  auth,
  admin,
  upload.single('favicon'),
  catchAsync(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn file favicon' });
    }

    // Remove old favicon files
    const files = fs.readdirSync(uploadDir);
    for (const f of files) {
      if (f.startsWith('favicon.') && f !== req.file.filename) {
        fs.unlinkSync(path.join(uploadDir, f));
      }
    }

    const faviconUrl = `/uploads/${req.file.filename}`;
    await SiteSetting.findOneAndUpdate(
      { key: 'faviconUrl' },
      { value: faviconUrl },
      { new: true, upsert: true }
    );

    // Also copy to public root for browser auto-detection
    const publicDir = path.join(__dirname, '..', 'public');
    fs.copyFileSync(req.file.path, path.join(publicDir, req.file.filename === 'favicon.ico' ? 'favicon.ico' : 'favicon.svg'));

    res.json({ success: true, data: { faviconUrl } });
  })
);

// ─── Admin: Reset logo ───────────────────────────
router.delete(
  '/logo',
  auth,
  admin,
  catchAsync(async (req, res) => {
    // Remove logo files
    const files = fs.readdirSync(uploadDir);
    for (const f of files) {
      if (f.startsWith('logo.')) fs.unlinkSync(path.join(uploadDir, f));
    }
    await SiteSetting.findOneAndDelete({ key: 'logoUrl' });
    res.json({ success: true, message: 'Đã xóa logo' });
  })
);

// ─── Admin: Reset favicon ────────────────────────
router.delete(
  '/favicon',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const files = fs.readdirSync(uploadDir);
    for (const f of files) {
      if (f.startsWith('favicon.')) fs.unlinkSync(path.join(uploadDir, f));
    }
    await SiteSetting.findOneAndDelete({ key: 'faviconUrl' });
    res.json({ success: true, message: 'Đã reset favicon về mặc định' });
  })
);

// ─── Admin: Payment settings ────────────────────
// GET /api/site-settings/payment - Public: get payment config for frontend
router.get(
  '/payment',
  catchAsync(async (req, res) => {
    const keys = ['paymentBankName', 'paymentBankBin', 'paymentAccountNumber', 'paymentAccountName', 'paymentMethods', 'paymentMomoPhone', 'paymentMomoName', 'paymentZaloPayPhone', 'paymentZaloPayName', 'paymentVNPayUrl', 'paymentVNPayTmnCode', 'sepayApiKey'];
    const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
    const result = {};
    for (const s of settings) result[s.key] = s.value;
    // Defaults
    res.json({
      success: true,
      data: {
        bankName: result.paymentBankName || '',
        bankBin: result.paymentBankBin || '970436',
        accountNumber: result.paymentAccountNumber || '',
        accountName: result.paymentAccountName || '',
        methods: result.paymentMethods || ['bank_transfer', 'qr_code'],
        momoPhone: result.paymentMomoPhone || '',
        momoName: result.paymentMomoName || '',
        zaloPayPhone: result.paymentZaloPayPhone || '',
        zaloPayName: result.paymentZaloPayName || '',
        vnPayUrl: result.paymentVNPayUrl || '',
        vnPayTmnCode: result.paymentVNPayTmnCode || '',
        sepayEnabled: !!(result.sepayApiKey || process.env.SEPAY_API_KEY),
      },
    });
  })
);

// GET /api/site-settings/payment/admin - Admin: get payment config without exposing secrets
router.get(
  '/payment/admin',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const keys = ['paymentBankName', 'paymentBankBin', 'paymentAccountNumber', 'paymentAccountName', 'paymentMethods', 'paymentMomoPhone', 'paymentMomoName', 'paymentZaloPayPhone', 'paymentZaloPayName', 'paymentVNPayUrl', 'paymentVNPayTmnCode', 'sepayApiKey', 'sepayWebhookUrl'];
    const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
    const result = {};
    for (const s of settings) result[s.key] = s.value;

    res.json({
      success: true,
      data: {
        bankName: result.paymentBankName || '',
        bankBin: result.paymentBankBin || '970436',
        accountNumber: result.paymentAccountNumber || '',
        accountName: result.paymentAccountName || '',
        methods: result.paymentMethods || ['bank_transfer', 'qr_code'],
        momoPhone: result.paymentMomoPhone || '',
        momoName: result.paymentMomoName || '',
        zaloPayPhone: result.paymentZaloPayPhone || '',
        zaloPayName: result.paymentZaloPayName || '',
        vnPayUrl: result.paymentVNPayUrl || '',
        vnPayTmnCode: result.paymentVNPayTmnCode || '',
        sepayApiKey: '',
        sepayConfigured: !!(result.sepayApiKey || process.env.SEPAY_API_KEY),
        sepayWebhookUrl: result.sepayWebhookUrl || '',
      },
    });
  })
);

// PUT /api/site-settings/payment - Admin: update payment config
router.put(
  '/payment',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const {
      bankName, bankBin, accountNumber, accountName,
      methods,
      momoPhone, momoName,
      zaloPayPhone, zaloPayName,
      vnPayUrl, vnPayTmnCode,
      sepayApiKey, sepayWebhookUrl,
    } = req.body;

    const updates = {
      paymentBankName: bankName,
      paymentBankBin: bankBin,
      paymentAccountNumber: accountNumber,
      paymentAccountName: accountName,
      paymentMethods: methods,
      paymentMomoPhone: momoPhone,
      paymentMomoName: momoName,
      paymentZaloPayPhone: zaloPayPhone,
      paymentZaloPayName: zaloPayName,
      paymentVNPayUrl: vnPayUrl,
      paymentVNPayTmnCode: vnPayTmnCode,
      sepayWebhookUrl: sepayWebhookUrl,
    };

    if (typeof sepayApiKey === 'string' && sepayApiKey.trim()) {
      updates.sepayApiKey = sepayApiKey.trim();
    }

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined && value !== null) {
        await SiteSetting.findOneAndUpdate(
          { key },
          { value },
          { new: true, upsert: true }
        );
      }
    }

    res.json({ success: true, message: 'Đã lưu cấu hình thanh toán' });
  })
);

// ─── Admin: Purchase config ────────────────────
// GET /api/site-settings/purchase-config - Admin: get purchase config
router.get(
  '/purchase-config',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const keys = ['purchaseTiers', 'defaultFreeChapterLimit', 'purchaseDurationDays'];
    const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
    const result = {};
    for (const s of settings) result[s.key] = s.value;

    const defaultTiers = [
      { tier: 'short', maxChapters: 499, price: 100000, label: '≤ 499 chương' },
      { tier: 'medium', maxChapters: 1500, price: 200000, label: '500 – 1500 chương' },
      { tier: 'long', maxChapters: 999999, price: 300000, label: '> 1500 chương' },
    ];

    res.json({
      success: true,
      data: {
        tiers: result.purchaseTiers || defaultTiers,
        freeChapterLimit: result.defaultFreeChapterLimit != null ? parseInt(result.defaultFreeChapterLimit) : 100,
        durationDays: result.purchaseDurationDays != null ? parseInt(result.purchaseDurationDays) : 365,
      },
    });
  })
);

// PUT /api/site-settings/purchase-config - Admin: update purchase config
router.put(
  '/purchase-config',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { tiers, freeChapterLimit, durationDays } = req.body;

    // Validate tiers
    if (tiers && Array.isArray(tiers)) {
      for (const t of tiers) {
        if (!t.tier || typeof t.maxChapters !== 'number' || typeof t.price !== 'number') {
          return res.status(400).json({ success: false, message: 'Tier không hợp lệ: cần tier, maxChapters, price' });
        }
        t.label = t.label || `≤ ${t.maxChapters} chương`;
      }
      await SiteSetting.findOneAndUpdate(
        { key: 'purchaseTiers' },
        { value: tiers },
        { new: true, upsert: true }
      );
    }

    if (freeChapterLimit !== undefined) {
      const val = parseInt(freeChapterLimit);
      if (isNaN(val) || val < 0) {
        return res.status(400).json({ success: false, message: 'Số chương miễn phí không hợp lệ' });
      }
      await SiteSetting.findOneAndUpdate(
        { key: 'defaultFreeChapterLimit' },
        { value: val },
        { new: true, upsert: true }
      );
    }

    if (durationDays !== undefined) {
      const val = parseInt(durationDays);
      if (isNaN(val) || val < 1) {
        return res.status(400).json({ success: false, message: 'Thời hạn mua không hợp lệ' });
      }
      await SiteSetting.findOneAndUpdate(
        { key: 'purchaseDurationDays' },
        { value: val },
        { new: true, upsert: true }
      );
    }

    res.json({ success: true, message: 'Đã lưu cấu hình mua truyện' });
  })
);

module.exports = router;
