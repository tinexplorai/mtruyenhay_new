const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const SiteSetting = require('../models/SiteSetting');
const Story = require('../models/Story');
const Chapter = require('../models/Chapter');
const Purchase = require('../models/Purchase');
const PurchaseUnlock = require('../models/PurchaseUnlock');
const User = require('../models/User');
const { catchAsync } = require('../utils/helpers');
const emailService = require('../utils/emailService');
const momoService = require('../services/momoService');
const vnpayService = require('../services/vnpayService');
const zalopayService = require('../services/zalopayService');

// Initialize email service (optional)
emailService.initEmailService();

// Helper: get payment config from DB
async function getPaymentConfig() {
  const keys = ['paymentBankName', 'paymentBankBin', 'paymentAccountNumber', 'paymentAccountName', 'paymentMethods', 'paymentMomoPhone', 'paymentMomoName', 'paymentZaloPayPhone', 'paymentZaloPayName', 'sepayApiKey'];
  const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
  const result = {};
  for (const s of settings) result[s.key] = s.value;
  return {
    bankName: result.paymentBankName || 'Vietcombank',
    bankBin: result.paymentBankBin || '970436',
    accountNumber: result.paymentAccountNumber || '',
    accountName: result.paymentAccountName || '',
    methods: result.paymentMethods || ['bank_transfer', 'qr_code'],
    momoPhone: result.paymentMomoPhone || '',
    momoName: result.paymentMomoName || '',
    zaloPayPhone: result.paymentZaloPayPhone || '',
    zaloPayName: result.paymentZaloPayName || '',
    sepayEnabled: !!(result.sepayApiKey || process.env.SEPAY_API_KEY),
  };
}

function createPaymentCode() {
  return `MDT${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function safeSecretEqual(received, expected) {
  const receivedBuffer = Buffer.from(received || '');
  const expectedBuffer = Buffer.from(expected || '');
  return receivedBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

// Helper: get purchase config from DB (tiers, freeChapterLimit, duration)
async function getPurchaseConfig() {
  const keys = ['purchaseTiers', 'defaultFreeChapterLimit', 'purchaseDurationDays'];
  const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
  const result = {};
  for (const s of settings) result[s.key] = s.value;
  
  const tiers = result.purchaseTiers || [
    { tier: 'short', maxChapters: 499, price: 100000, label: '≤ 499 chương' },
    { tier: 'medium', maxChapters: 1500, price: 200000, label: '500 – 1500 chương' },
    { tier: 'long', maxChapters: 999999, price: 300000, label: '> 1500 chương' },
  ];
  // Add display field
  const tiersWithDisplay = tiers.map(t => ({
    ...t,
    display: new Intl.NumberFormat('vi-VN').format(t.price) + 'đ',
  }));
  
  return {
    tiers: tiersWithDisplay,
    freeChapterLimit: result.defaultFreeChapterLimit != null ? parseInt(result.defaultFreeChapterLimit) : 100,
    durationDays: result.purchaseDurationDays != null ? parseInt(result.purchaseDurationDays) : 365,
  };
}

// GET /api/purchases/pricing - Get pricing tiers + payment config (from DB)
router.get(
  '/pricing',
  catchAsync(async (req, res) => {
    const paymentConfig = await getPaymentConfig();
    const purchaseConfig = await getPurchaseConfig();

    // Check if purchases are enabled
    const enablePurchasesSetting = await SiteSetting.findOne({ key: 'enablePurchases' }).lean();
    const enablePurchases = enablePurchasesSetting ? enablePurchasesSetting.value !== 'false' : true;

    res.json({
      success: true,
      data: {
        tiers: purchaseConfig.tiers,
        freeChapterLimit: purchaseConfig.freeChapterLimit,
        duration: purchaseConfig.durationDays,
        durationLabel: purchaseConfig.durationDays + ' ngày',
        paymentConfig,
        enablePurchases,
      },
    });
  })
);

// GET /api/purchases/my - Get user's purchases
router.get(
  '/my',
  auth,
  catchAsync(async (req, res) => {
    const purchases = await Purchase.find({ user: req.user.id })
      .populate('story', 'title slug coverImage chapterCount status')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: purchases });
  })
);

// GET /api/purchases/check/:storyId - Check if user has active purchase for a story
router.get(
  '/check/:storyId',
  auth,
  catchAsync(async (req, res) => {
    const hasAccess = await Purchase.hasActivePurchase(req.user.id, req.params.storyId);
    res.json({ success: true, data: { hasAccess } });
  })
);

// POST /api/purchases/create - Create a purchase order
router.post(
  '/create',
  auth,
  catchAsync(async (req, res) => {
    const { storyId, paymentMethod } = req.body;

    if (!storyId) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn truyện' });
    }

    // Check if purchases are enabled
    const enablePurchasesSetting = await SiteSetting.findOne({ key: 'enablePurchases' }).lean();
    const enablePurchases = enablePurchasesSetting ? enablePurchasesSetting.value !== 'false' : true;
    if (!enablePurchases) {
      return res.status(403).json({ success: false, message: 'Tính năng mua truyện hiện đang tạm ngưng. Vui lòng thử lại sau.' });
    }

    // Validate payment method
    const validMethods = ['bank_transfer', 'qr_code', 'momo', 'zalopay'];
    const method = validMethods.includes(paymentMethod) ? paymentMethod : 'bank_transfer';

    const story = await Story.findById(storyId);
    if (!story) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy truyện' });
    }

    // Check if already purchased (active)
    const existingPurchase = await Purchase.findOne({
      user: req.user.id,
      story: storyId,
      paymentStatus: { $in: ['pending', 'confirmed'] },
    });

    if (existingPurchase) {
      if (existingPurchase.paymentStatus === 'confirmed') {
        return res.status(400).json({
          success: false,
          message: 'Bạn đã mua truyện này rồi',
          data: existingPurchase,
        });
      }
      if (existingPurchase.paymentStatus === 'pending') {
        // Return existing pending order with updated payment config
        const paymentConfig = await getPaymentConfig();
        if (['bank_transfer', 'qr_code'].includes(existingPurchase.paymentMethod)) {
          existingPurchase.transferInfo.bankName = paymentConfig.bankName;
          existingPurchase.transferInfo.bankBin = paymentConfig.bankBin;
          existingPurchase.transferInfo.accountNumber = paymentConfig.accountNumber;
          existingPurchase.transferInfo.accountName = paymentConfig.accountName;
          await existingPurchase.save();
        }
        const existingData = existingPurchase.toObject();
        existingData.paymentConfig = paymentConfig;
        return res.status(400).json({
          success: false,
          message: 'Bạn đã có đơn hàng đang chờ xác nhận cho truyện này',
          data: existingData,
        });
      }
    }

    // Determine price tier (from DB config)
    const purchaseConfig = await getPurchaseConfig();
    const { tier, price } = Purchase.getPriceTier(story.chapterCount, purchaseConfig.tiers);
    const paymentConfig = await getPaymentConfig();
    const paymentCode = createPaymentCode();

    // Generate transfer content based on payment method
    let transferContent = '';
    let paymentNote = '';

    switch (method) {
      case 'bank_transfer':
        transferContent = paymentCode;
        paymentNote = 'Chuyển khoản ngân hàng';
        break;
      case 'qr_code':
        transferContent = paymentCode;
        paymentNote = 'Quét mã QR chuyển khoản';
        break;
      case 'momo':
        transferContent = `MOMO ${story.slug.slice(0, 15)} ${req.user.id.slice(-6)}`;
        paymentNote = `Chuyển MoMo đến số ${paymentConfig.momoPhone}`;
        break;
      case 'zalopay':
        transferContent = `ZLP ${story.slug.slice(0, 15)} ${req.user.id.slice(-6)}`;
        paymentNote = `Chuyển ZaloPay đến số ${paymentConfig.zaloPayPhone}`;
        break;
    }

    const purchase = new Purchase({
      user: req.user.id,
      story: storyId,
      price,
      chapterCount: story.chapterCount,
      tier,
      paymentMethod: method,
      paymentStatus: 'pending',
      paymentCode: ['bank_transfer', 'qr_code'].includes(method) ? paymentCode : undefined,
      transferInfo: {
        bankName: paymentConfig.bankName,
        bankBin: paymentConfig.bankBin,
        accountNumber: paymentConfig.accountNumber,
        accountName: paymentConfig.accountName,
        transferContent,
        amount: price,
      },
      paymentNote,
      expiresAt: new Date(Date.now() + purchaseConfig.durationDays * 24 * 60 * 60 * 1000),
    });

    await purchase.save();

    // Send email notification (if configured)
    try {
      const user = await User.findById(req.user.id).select('email username').lean();
      if (user && user.email) {
        const emailData = emailService.renderPurchaseCreatedEmail(user, purchase, story);
        emailService.sendEmail({ to: user.email, ...emailData }).catch(err => {
          console.error('[Purchase] Email send failed:', err.message);
        });
      }
    } catch (err) {
      console.error('[Purchase] Failed to send creation email:', err.message);
    }

    const responseData = purchase.toObject();
    responseData.paymentConfig = paymentConfig;

    res.status(201).json({
      success: true,
      data: responseData,
      message: 'Đã tạo đơn hàng. Vui lòng thanh toán theo hướng dẫn.',
    });
  })
);

// POST /api/purchases/:id/confirm - Admin confirm purchase (unlock story access)
router.post(
  '/:id/confirm',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    if (purchase.paymentStatus === 'confirmed') {
      return res.status(400).json({ success: false, message: 'Đơn hàng đã được xác nhận' });
    }

    purchase.paymentStatus = 'confirmed';
    purchase.confirmedAt = new Date();
    purchase.confirmedBy = 'admin';
    // Reset expiry from confirmation date
    const confirmConfig = await getPurchaseConfig();
    purchase.expiresAt = new Date(Date.now() + confirmConfig.durationDays * 24 * 60 * 60 * 1000);
    await purchase.save();

    // Send confirmation email
    try {
      const user = await User.findById(purchase.user).select('email username').lean();
      const storyData = await Story.findById(purchase.story).select('title slug').lean();
      if (user && user.email && storyData) {
        const emailData = emailService.renderPurchaseConfirmedEmail(user, purchase, storyData);
        emailService.sendEmail({ to: user.email, ...emailData }).catch(err => {
          console.error('[Purchase] Email send failed:', err.message);
        });
      }
    } catch (err) {
      console.error('[Purchase] Failed to send confirmation email:', err.message);
    }

    res.json({ success: true, data: purchase, message: 'Đã xác nhận đơn hàng — truyện đã được mở khóa!' });
  })
);

// POST /api/purchases/:id/reject - Admin reject/cancel purchase
router.post(
  '/:id/reject',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    const reason = req.body.reason || 'Không xác định';
    purchase.paymentStatus = 'expired';
    await purchase.save();

    // Send rejection email
    try {
      const user = await User.findById(purchase.user).select('email username').lean();
      const storyData = await Story.findById(purchase.story).select('title slug').lean();
      if (user && user.email && storyData) {
        const emailData = emailService.renderPurchaseRejectedEmail(user, purchase, storyData, reason);
        emailService.sendEmail({ to: user.email, ...emailData }).catch(err => {
          console.error('[Purchase] Email send failed:', err.message);
        });
      }
    } catch (err) {
      console.error('[Purchase] Failed to send rejection email:', err.message);
    }

    res.json({ success: true, data: purchase, message: 'Đã hủy đơn hàng' });
  })
);

// POST /api/purchases/webhook/bank - Auto-confirm via bank callback (Vietcombank API)
// This endpoint should be called by bank's payment notification system
router.post(
  '/webhook/bank',
  catchAsync(async (req, res) => {
    const { accountNumber, amount, transferContent, transactionId, transactionTime } = req.body;

    // Validate required fields
    if (!accountNumber || !amount || !transferContent) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    // Verify this is from trusted source (add IP whitelist or secret key in production)
    const expectedAccount = process.env.PAYMENT_ACCOUNT_NUMBER || '0711001708239';
    if (accountNumber !== expectedAccount) {
      return res.status(400).json({ success: false, message: 'Account number mismatch' });
    }

    // Parse transfer content: "MUAROI story-slug userId"
    const parts = transferContent.split(' ');
    if (parts.length < 3 || parts[0] !== 'MUAROI') {
      return res.status(400).json({ success: false, message: 'Invalid transfer content format' });
    }

    const storySlug = parts[1];
    const userIdSuffix = parts[2];

    // Find pending purchase matching this transaction
    const purchases = await Purchase.find({
      paymentStatus: 'pending',
      'transferInfo.accountNumber': accountNumber,
      'transferInfo.transferContent': { $regex: new RegExp(`MUAROI.*${userIdSuffix}$`) },
    }).populate('story').populate('user');

    if (purchases.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching pending purchase found' });
    }

    // Match by amount (could be multiple pending purchases)
    const matchingPurchase = purchases.find(p => Math.abs(p.price - amount) < 1);

    if (!matchingPurchase) {
      return res.status(400).json({
        success: false,
        message: 'Amount mismatch. Expected: ' + purchases.map(p => p.price).join(' or '),
      });
    }

    // Auto-confirm the purchase
    matchingPurchase.paymentStatus = 'confirmed';
    matchingPurchase.confirmedAt = new Date();
    matchingPurchase.confirmedBy = 'auto';
    matchingPurchase.transferInfo.transactionId = transactionId;
    matchingPurchase.transferInfo.transactionTime = transactionTime ? new Date(transactionTime) : new Date();
    await matchingPurchase.save();

    // Send confirmation email
    try {
      if (matchingPurchase.user && matchingPurchase.user.email) {
        const emailData = emailService.renderPurchaseConfirmedEmail(
          matchingPurchase.user,
          matchingPurchase,
          matchingPurchase.story
        );
        emailService.sendEmail({ to: matchingPurchase.user.email, ...emailData }).catch(err => {
          console.error('[Webhook] Email send failed:', err.message);
        });
      }
    } catch (err) {
      console.error('[Webhook] Failed to send email:', err.message);
    }

    console.log('[Webhook] Auto-confirmed purchase:', matchingPurchase._id, 'for user:', matchingPurchase.user?._id);

    res.json({
      success: true,
      message: 'Purchase auto-confirmed',
      purchaseId: matchingPurchase._id,
    });
  })
);

// POST /api/purchases/webhook/sepay - SePay webhook for auto-confirm bank transfers
// SePay sends notifications when money arrives in the linked bank account
// Docs: https://sepay.vn/developers/webhook
router.post(
  '/webhook/sepay',
  catchAsync(async (req, res) => {
    const sepaySetting = await SiteSetting.findOne({ key: 'sepayApiKey' }).lean();
    const sepayApiKey = sepaySetting?.value || process.env.SEPAY_API_KEY;
    if (!sepayApiKey) {
      console.error('[SePay] Webhook rejected because API key is not configured');
      return res.status(503).json({ success: false, message: 'SePay is not configured' });
    }

    const authHeader = req.headers.authorization || '';
    const authMatch = authHeader.match(/^Apikey\s+(.+)$/i);
    if (!authMatch || !safeSecretEqual(authMatch[1].trim(), sepayApiKey)) {
      console.warn('[SePay] Unauthorized webhook attempt');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const {
      id,
      gateway,
      transactionDate,
      accountNumber,
      transferAmount,
      content,
      transferType,
      subAccount,
      referenceCode,
    } = req.body;

    console.log('[SePay] Webhook received:', {
      id, gateway, accountNumber, transferAmount, content, transferType,
    });

    if (transferType !== 'in') {
      return res.json({ success: true, message: 'Ignored: not an incoming transfer' });
    }

    const amount = Number(transferAmount);
    if (id == null || !accountNumber || !Number.isFinite(amount) || amount <= 0 || !content) {
      return res.status(400).json({ success: false, message: 'Missing or invalid required fields' });
    }

    const accountSetting = await SiteSetting.findOne({ key: 'paymentAccountNumber' }).lean();
    const expectedAccount = String(accountSetting?.value || process.env.PAYMENT_ACCOUNT_NUMBER || '').trim();
    if (!expectedAccount) {
      return res.status(503).json({ success: false, message: 'Payment account is not configured' });
    }
    if (String(accountNumber).trim() !== expectedAccount && String(subAccount || '').trim() !== expectedAccount) {
      return res.json({ success: true, message: 'Ignored: account number mismatch' });
    }

    const sepayId = String(id);
    const processedPurchase = await Purchase.findOne({ 'transferInfo.sepayId': sepayId }).lean();
    if (processedPurchase) {
      return res.json({ success: true, message: 'Already processed' });
    }

    const contentStr = String(content).trim().toUpperCase();
    const paymentCodeMatch = contentStr.match(/\b(?:MDT|MTH)[A-F0-9]{10}\b/);
    let matchingPurchase = null;

    if (paymentCodeMatch) {
      matchingPurchase = await Purchase.findOne({
        paymentCode: paymentCodeMatch[0],
        paymentStatus: 'pending',
        paymentMethod: { $in: ['bank_transfer', 'qr_code'] },
        'transferInfo.accountNumber': expectedAccount,
      });
    } else {
      // Compatibility for pending orders created before unique payment codes were introduced.
      const legacyCandidates = await Purchase.find({
        paymentCode: { $exists: false },
        paymentStatus: 'pending',
        paymentMethod: { $in: ['bank_transfer', 'qr_code'] },
        'transferInfo.accountNumber': expectedAccount,
      });
      matchingPurchase = legacyCandidates.find((purchase) => (
        String(purchase.transferInfo?.transferContent || '').trim().length > 0
        && contentStr.includes(String(purchase.transferInfo.transferContent).trim().toUpperCase())
        && Math.abs(purchase.price - amount) < 1
      )) || null;
    }

    if (!matchingPurchase) {
      console.log('[SePay] No matching pending purchase found for:', contentStr);
      return res.json({ success: true, message: 'No matching purchase found' });
    }

    if (Math.abs(matchingPurchase.price - amount) >= 1) {
      console.log('[SePay] Amount mismatch. Received:', amount, 'Expected:', matchingPurchase.price);
      return res.json({ success: true, message: `Amount mismatch. Expected: ${matchingPurchase.price}` });
    }

    const purchaseConfig = await getPurchaseConfig();
    const purchase = await Purchase.findOneAndUpdate({
      _id: matchingPurchase._id,
      paymentStatus: 'pending',
      'transferInfo.sepayId': { $exists: false },
    }, {
      $set: {
        paymentStatus: 'confirmed',
        confirmedAt: new Date(),
        confirmedBy: 'sepay',
        expiresAt: new Date(Date.now() + purchaseConfig.durationDays * 24 * 60 * 60 * 1000),
        'transferInfo.sepayId': sepayId,
        'transferInfo.transactionId': referenceCode || `SEPAY-${sepayId}`,
        'transferInfo.receivedAmount': amount,
        'transferInfo.transactionTime': transactionDate ? new Date(transactionDate) : new Date(),
        'transferInfo.gateway': gateway || '',
      },
    }, { new: true }).populate('story').populate('user');

    if (!purchase) {
      return res.json({ success: true, message: 'Already processed' });
    }

    console.log('[SePay] Auto-confirmed purchase:', purchase._id,
      '| Story:', purchase.story?.title,
      '| User:', purchase.user?.username,
      '| Amount:', amount);

    try {
      if (purchase.user && purchase.user.email) {
        const emailData = emailService.renderPurchaseConfirmedEmail(
          purchase.user,
          purchase,
          purchase.story
        );
        emailService.sendEmail({ to: purchase.user.email, ...emailData }).catch(err => {
          console.error('[SePay] Email send failed:', err.message);
        });
      }
    } catch (err) {
      console.error('[SePay] Failed to send email:', err.message);
    }

    res.json({
      success: true,
      message: 'Purchase auto-confirmed via SePay',
      purchaseId: purchase._id,
    });
  })
);

// GET /api/purchases/admin/list - Admin list all purchases
router.get(
  '/admin/list',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.paymentStatus = status;

    const total = await Purchase.countDocuments(filter);
    const purchases = await Purchase.find(filter)
      .populate('user', 'username email')
      .populate('story', 'title slug')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: purchases,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / limit),
    });
  })
);

// ─────────────────────────────────────────
// ADMIN: Manual Unlock for User
// ─────────────────────────────────────────
router.post(
  '/admin/unlock',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { userId, storyId, unlockType, price, note, permanent, days } = req.body;

    if (!userId || !storyId) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn user và truyện' });
    }

    // Validate
    const user = await User.findById(userId);
    const story = await Story.findById(storyId);
    if (!user || !story) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy user hoặc truyện' });
    }

    // Check existing unlock
    const existing = await PurchaseUnlock.findOne({ user: userId, story: storyId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'User đã có quyền truy cập truyện này',
        data: existing,
      });
    }

    // Calculate expiry
    let expiresAt = null;
    if (!permanent && days) {
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    // Create unlock record
    const unlock = new PurchaseUnlock({
      user: userId,
      story: storyId,
      unlockType: unlockType || 'free',
      price: price || 0,
      unlockedBy: req.user.id,
      note: note || '',
      permanent: permanent !== false,
      expiresAt,
    });

    await unlock.save();

    // Populate for response
    await unlock.populate('user', 'username email');
    await unlock.populate('story', 'title slug');

    console.log(`[Admin Unlock] User ${user.username} unlocked "${story.title}" by admin ${req.user.username}`);

    res.json({
      success: true,
      data: unlock,
      message: `Đã mở khóa "${story.title}" cho ${user.username}`,
    });
  })
);

// GET /api/purchases/admin/unlocks - List manual unlocks
router.get(
  '/admin/unlocks',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { page = 1, limit = 20 } = req.query;

    const total = await PurchaseUnlock.countDocuments();
    const unlocks = await PurchaseUnlock.find()
      .populate('user', 'username email')
      .populate('story', 'title slug')
      .populate('unlockedBy', 'username')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: unlocks,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / limit),
    });
  })
);

// DELETE /api/purchases/admin/unlock/:id - Remove manual unlock
router.delete(
  '/admin/unlock/:id',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const unlock = await PurchaseUnlock.findByIdAndDelete(req.params.id);
    if (!unlock) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi unlock' });
    }

    res.json({ success: true, message: 'Đã xóa quyền truy cập' });
  })
);

// ─────────────────────────────────────────
// ADMIN: Set Custom Pricing for Story
// ─────────────────────────────────────────
router.post(
  '/admin/custom-price',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { storyId, customPrice, freeChapterLimit } = req.body;

    if (!storyId) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn truyện' });
    }

    const story = await Story.findById(storyId);
    if (!story) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy truyện' });
    }

    const updates = {};
    if (customPrice !== undefined) {
      updates.customPrice = customPrice === null ? null : parseInt(customPrice);
    }
    if (freeChapterLimit !== undefined) {
      updates.freeChapterLimit = freeChapterLimit === null ? null : parseInt(freeChapterLimit);
    }

    await Story.updateOne({ _id: storyId }, { $set: updates });

    // Reload story
    const updatedStory = await Story.findById(storyId);

    res.json({
      success: true,
      data: updatedStory,
      message: 'Đã cập nhật giá/free chapter limit',
    });
  })
);

// GET /api/purchases/admin/settings - Get global settings
router.get(
  '/admin/settings',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const keys = ['defaultFreeChapterLimit', 'enablePurchases'];
    const settings = await SiteSetting.find({ key: { $in: keys } }).lean();
    const result = {};
    settings.forEach(s => result[s.key] = s.value);

    res.json({
      success: true,
      data: {
        defaultFreeChapterLimit: result.defaultFreeChapterLimit || 100,
        enablePurchases: result.enablePurchases !== 'false',
      },
    });
  })
);

// PUT /api/purchases/admin/settings - Update global settings
router.put(
  '/admin/settings',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const { defaultFreeChapterLimit, enablePurchases } = req.body;

    if (defaultFreeChapterLimit !== undefined) {
      await SiteSetting.findOneAndUpdate(
        { key: 'defaultFreeChapterLimit' },
        { $set: { value: parseInt(defaultFreeChapterLimit) } },
        { upsert: true }
      );
    }

    if (enablePurchases !== undefined) {
      await SiteSetting.findOneAndUpdate(
        { key: 'enablePurchases' },
        { $set: { value: enablePurchases === true ? 'true' : 'false' } },
        { upsert: true }
      );
    }

    res.json({
      success: true,
      message: 'Đã cập nhật cài đặt',
    });
  })
);

// ─────────────────────────────────────────
// MoMo Payment Gateway
// ─────────────────────────────────────────

// POST /api/purchases/momo/create - Create MoMo payment
router.post(
  '/momo/create',
  auth,
  catchAsync(async (req, res) => {
    const { storyId, amount } = req.body;

    if (!storyId || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn truyện và số tiền',
      });
    }

    const story = await Story.findById(storyId);
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    // Generate unique order ID
    const orderId = `MOMO_${Date.now()}_${req.user.id.slice(-6)}`;
    const orderInfo = `Mua truyện: ${story.title}`;
    const extraData = JSON.stringify({
      userId: req.user.id,
      storyId: storyId,
      storySlug: story.slug,
    });

    // Create MoMo payment
    const paymentResult = await momoService.createPayment({
      orderId,
      orderInfo,
      amount,
      extraData,
    });

    if (!paymentResult.success) {
      return res.status(500).json({
        success: false,
        message: paymentResult.message || 'Không thể tạo thanh toán MoMo',
      });
    }

    // Create pending purchase record
    const purchase = new Purchase({
      user: req.user.id,
      story: storyId,
      price: amount,
      chapterCount: story.chapterCount,
      tier: Purchase.getPriceTier(story.chapterCount, (await getPurchaseConfig()).tiers).tier,
      paymentMethod: 'momo',
      paymentStatus: 'pending',
      transferInfo: {
        transferContent: orderId,
        amount,
      },
      paymentNote: 'MoMo Gateway',
      expiresAt: new Date(Date.now() + (await getPurchaseConfig()).durationDays * 24 * 60 * 60 * 1000),
    });

    await purchase.save();

    console.log('[MoMo] Purchase created:', purchase._id, 'Order:', orderId);

    res.json({
      success: true,
      data: {
        payUrl: paymentResult.payUrl,
        shortLink: paymentResult.shortLink,
        qrCodeUrl: paymentResult.qrCodeUrl,
        deeplink: paymentResult.deeplink,
        purchaseId: purchase._id,
        orderId,
      },
      message: 'Đã tạo thanh toán MoMo. Vui lòng hoàn tất thanh toán.',
    });
  })
);

// POST /api/purchases/momo/ipn - MoMo IPN callback
router.post(
  '/momo/ipn',
  catchAsync(async (req, res) => {
    console.log('[MoMo] IPN received:', req.body);

    // Process IPN
    const result = await momoService.processIpn(req.body);

    if (!result.success || !result.isValid) {
      console.error('[MoMo] Invalid IPN:', result);
      return res.status(400).json({
        success: false,
        message: result.message || 'Invalid IPN',
      });
    }

    // Extract data from IPN
    const { orderId, extraData, isSuccess, amount } = result;

    // Parse extra data
    let userData;
    try {
      userData = JSON.parse(extraData);
    } catch (e) {
      console.error('[MoMo] Failed to parse extraData:', extraData);
      return res.status(400).json({
        success: false,
        message: 'Invalid extraData',
      });
    }

    // Find purchase by order ID
    const purchase = await Purchase.findOne({
      'transferInfo.transferContent': orderId,
    }).populate('user story');

    if (!purchase) {
      console.error('[MoMo] Purchase not found for order:', orderId);
      return res.status(404).json({
        success: false,
        message: 'Purchase not found',
      });
    }

    if (purchase.paymentStatus === 'confirmed') {
      console.log('[MoMo] Purchase already confirmed:', purchase._id);
      return res.status(200).json({
        success: true,
        message: 'Already confirmed',
      });
    }

    if (isSuccess) {
      // Auto-confirm purchase
      purchase.paymentStatus = 'confirmed';
      purchase.confirmedAt = new Date();
      purchase.confirmedBy = 'auto';
      purchase.transferInfo.transactionId = orderId;
      await purchase.save();

      console.log('[MoMo] Auto-confirmed purchase:', purchase._id);

      // Send confirmation email
      try {
        if (purchase.user && purchase.user.email) {
          const emailData = emailService.renderPurchaseConfirmedEmail(
            purchase.user,
            purchase,
            purchase.story
          );
          emailService.sendEmail({ to: purchase.user.email, ...emailData }).catch(err => {
            console.error('[MoMo] Email send failed:', err.message);
          });
        }
      } catch (err) {
        console.error('[MoMo] Failed to send email:', err.message);
      }

      res.status(200).json({
        success: true,
        message: 'Payment confirmed',
      });
    } else {
      // Payment failed
      purchase.paymentStatus = 'expired';
      await purchase.save();

      console.log('[MoMo] Payment failed:', purchase._id);

      res.status(200).json({
        success: true,
        message: 'Payment failed',
      });
    }
  })
);

// GET /api/purchases/momo/query/:orderId - Query transaction status
router.get(
  '/momo/query/:orderId',
  auth,
  catchAsync(async (req, res) => {
    const { orderId } = req.params;

    const result = await momoService.queryTransaction(orderId);

    res.json({
      success: result.success,
      status: result.status,
      message: result.message,
      data: result.data,
    });
  })
);

// GET /api/purchases/momo/config - Get MoMo config for frontend
router.get(
  '/momo/config',
  catchAsync(async (req, res) => {
    const config = await momoService.getMoMoConfig();

    res.json({
      success: true,
      data: {
        enabled: !!(config.partnerCode && config.accessKey && config.secretKey),
        environment: config.environment,
      },
    });
  })
);

// POST /api/purchases/momo/settings - Admin: Update MoMo credentials
router.post(
  '/momo/settings',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const {
      partnerCode,
      accessKey,
      secretKey,
      environment,
      redirectUrl,
      ipnUrl,
    } = req.body;

    const settings = [
      { key: 'momoPartnerCode', value: partnerCode },
      { key: 'momoAccessKey', value: accessKey },
      { key: 'momoSecretKey', value: secretKey },
      { key: 'momoEnvironment', value: environment || 'sandbox' },
      { key: 'momoRedirectUrl', value: redirectUrl },
      { key: 'momoIpnUrl', value: ipnUrl },
    ];

    for (const setting of settings) {
      if (setting.value !== undefined) {
        await SiteSetting.findOneAndUpdate(
          { key: setting.key },
          { $set: { value: setting.value } },
          { upsert: true }
        );
      }
    }

    res.json({
      success: true,
      message: 'Đã cập nhật cấu hình MoMo',
    });
  })
);

// ─────────────────────────────────────────
// VNPay Payment Gateway
// ─────────────────────────────────────────

// POST /api/purchases/vnpay/create - Create VNPay payment
router.post(
  '/vnpay/create',
  auth,
  catchAsync(async (req, res) => {
    const { storyId, amount } = req.body;

    if (!storyId || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn truyện và số tiền',
      });
    }

    const story = await Story.findById(storyId);
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const orderId = `VNPAY_${Date.now()}_${req.user.id.slice(-6)}`;
    const orderInfo = `Mua truyện: ${story.title}`;
    const extraData = JSON.stringify({
      userId: req.user.id,
      storyId: storyId,
      storySlug: story.slug,
    });

    const paymentResult = await vnpayService.createPayment({
      orderId,
      orderInfo,
      amount,
      extraData,
    });

    if (!paymentResult.success) {
      return res.status(500).json({
        success: false,
        message: 'Không thể tạo thanh toán VNPay',
      });
    }

    // Create pending purchase
    const purchase = new Purchase({
      user: req.user.id,
      story: storyId,
      price: amount,
      chapterCount: story.chapterCount,
      tier: Purchase.getPriceTier(story.chapterCount, (await getPurchaseConfig()).tiers).tier,
      paymentMethod: 'vnpay',
      paymentStatus: 'pending',
      transferInfo: {
        transferContent: orderId,
        amount,
      },
      paymentNote: 'VNPay Gateway',
      expiresAt: new Date(Date.now() + (await getPurchaseConfig()).durationDays * 24 * 60 * 60 * 1000),
    });

    await purchase.save();

    res.json({
      success: true,
      data: {
        paymentUrl: paymentResult.paymentUrl,
        purchaseId: purchase._id,
        orderId,
      },
      message: 'Đã tạo thanh toán VNPay',
    });
  })
);

// POST /api/purchases/vnpay/ipn - VNPay IPN callback
router.post(
  '/vnpay/ipn',
  catchAsync(async (req, res) => {
    console.log('[VNPay] IPN received:', req.query);

    const result = vnpayService.verifyIpn(req.query);

    if (!result.success || !result.isValid) {
      return res.status(400).json({
        success: false,
        message: result.message || 'Invalid IPN',
      });
    }

    const { orderId, isSuccess } = result;

    const purchase = await Purchase.findOne({
      'transferInfo.transferContent': orderId,
    }).populate('user story');

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Purchase not found',
      });
    }

    if (purchase.paymentStatus === 'confirmed') {
      return res.status(200).json({
        success: true,
        message: 'Already confirmed',
      });
    }

    if (isSuccess) {
      purchase.paymentStatus = 'confirmed';
      purchase.confirmedAt = new Date();
      purchase.confirmedBy = 'auto';
      purchase.transferInfo.transactionId = orderId;
      await purchase.save();

      // Send email
      try {
        if (purchase.user && purchase.user.email) {
          const emailData = emailService.renderPurchaseConfirmedEmail(
            purchase.user,
            purchase,
            purchase.story
          );
          emailService.sendEmail({ to: purchase.user.email, ...emailData }).catch(err => {
            console.error('[VNPay] Email send failed:', err.message);
          });
        }
      } catch (err) {
        console.error('[VNPay] Failed to send email:', err.message);
      }

      res.status(200).json({
        success: true,
        message: 'Payment confirmed',
      });
    } else {
      purchase.paymentStatus = 'expired';
      await purchase.save();

      res.status(200).json({
        success: true,
        message: 'Payment failed',
      });
    }
  })
);

// POST /api/purchases/vnpay/settings - Admin: Update VNPay credentials
router.post(
  '/vnpay/settings',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const {
      tmnCode,
      hashSecret,
      environment,
      returnUrl,
      ipnUrl,
    } = req.body;

    const settings = [
      { key: 'vnpayTmnCode', value: tmnCode },
      { key: 'vnpayHashSecret', value: hashSecret },
      { key: 'vnpayEnvironment', value: environment || 'sandbox' },
      { key: 'vnpayReturnUrl', value: returnUrl },
      { key: 'vnpayIpnUrl', value: ipnUrl },
    ];

    for (const setting of settings) {
      if (setting.value !== undefined) {
        await SiteSetting.findOneAndUpdate(
          { key: setting.key },
          { $set: { value: setting.value } },
          { upsert: true }
        );
      }
    }

    res.json({
      success: true,
      message: 'Đã cập nhật cấu hình VNPay',
    });
  })
);

// ─────────────────────────────────────────
// ZaloPay Payment Gateway
// ─────────────────────────────────────────

// POST /api/purchases/zalopay/create - Create ZaloPay payment
router.post(
  '/zalopay/create',
  auth,
  catchAsync(async (req, res) => {
    const { storyId, amount } = req.body;

    if (!storyId || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn truyện và số tiền',
      });
    }

    const story = await Story.findById(storyId);
    if (!story) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy truyện',
      });
    }

    const orderId = `ZALOPAY_${Date.now()}_${req.user.id.slice(-6)}`;
    const orderInfo = `Mua truyện: ${story.title}`;
    const extraData = {
      userId: req.user.id,
      storyId: storyId,
      storySlug: story.slug,
    };

    const paymentResult = await zalopayService.createPayment({
      orderId,
      orderInfo,
      amount,
      extraData,
    });

    if (!paymentResult.success) {
      return res.status(500).json({
        success: false,
        message: paymentResult.message || 'Không thể tạo thanh toán ZaloPay',
      });
    }

    // Create pending purchase
    const purchase = new Purchase({
      user: req.user.id,
      story: storyId,
      price: amount,
      chapterCount: story.chapterCount,
      tier: Purchase.getPriceTier(story.chapterCount, (await getPurchaseConfig()).tiers).tier,
      paymentMethod: 'zalopay',
      paymentStatus: 'pending',
      transferInfo: {
        transferContent: orderId,
        amount,
      },
      paymentNote: 'ZaloPay Gateway',
      expiresAt: new Date(Date.now() + (await getPurchaseConfig()).durationDays * 24 * 60 * 60 * 1000),
    });

    await purchase.save();

    res.json({
      success: true,
      data: {
        orderUrl: paymentResult.orderUrl,
        deeplink: paymentResult.deeplink,
        purchaseId: purchase._id,
        orderId,
      },
      message: 'Đã tạo thanh toán ZaloPay',
    });
  })
);

// POST /api/purchases/zalopay/callback - ZaloPay callback
router.post(
  '/zalopay/callback',
  catchAsync(async (req, res) => {
    console.log('[ZaloPay] Callback received:', req.body);

    const result = zalopayService.verifyCallback(req.body);

    if (!result.success || !result.isValid) {
      return res.status(400).json({
        success: false,
        message: result.message || 'Invalid callback',
      });
    }

    const { orderId, isSuccess } = result;

    const purchase = await Purchase.findOne({
      'transferInfo.transferContent': orderId,
    }).populate('user story');

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Purchase not found',
      });
    }

    if (purchase.paymentStatus === 'confirmed') {
      return res.status(200).json({
        success: true,
        message: 'Already confirmed',
      });
    }

    if (isSuccess) {
      purchase.paymentStatus = 'confirmed';
      purchase.confirmedAt = new Date();
      purchase.confirmedBy = 'auto';
      purchase.transferInfo.transactionId = orderId;
      await purchase.save();

      // Send email
      try {
        if (purchase.user && purchase.user.email) {
          const emailData = emailService.renderPurchaseConfirmedEmail(
            purchase.user,
            purchase,
            purchase.story
          );
          emailService.sendEmail({ to: purchase.user.email, ...emailData }).catch(err => {
            console.error('[ZaloPay] Email send failed:', err.message);
          });
        }
      } catch (err) {
        console.error('[ZaloPay] Failed to send email:', err.message);
      }

      res.status(200).json({
        success: true,
        message: 'Payment confirmed',
      });
    } else {
      purchase.paymentStatus = 'expired';
      await purchase.save();

      res.status(200).json({
        success: true,
        message: 'Payment failed',
      });
    }
  })
);

// POST /api/purchases/zalopay/settings - Admin: Update ZaloPay credentials
router.post(
  '/zalopay/settings',
  auth,
  admin,
  catchAsync(async (req, res) => {
    const {
      appId,
      key1,
      key2,
      environment,
      returnUrl,
      callbackUrl,
    } = req.body;

    const settings = [
      { key: 'zalopayAppId', value: appId },
      { key: 'zalopayKey1', value: key1 },
      { key: 'zalopayKey2', value: key2 },
      { key: 'zalopayEnvironment', value: environment || 'sandbox' },
      { key: 'zalopayReturnUrl', value: returnUrl },
      { key: 'zalopayCallbackUrl', value: callbackUrl },
    ];

    for (const setting of settings) {
      if (setting.value !== undefined) {
        await SiteSetting.findOneAndUpdate(
          { key: setting.key },
          { $set: { value: setting.value } },
          { upsert: true }
        );
      }
    }

    res.json({
      success: true,
      message: 'Đã cập nhật cấu hình ZaloPay',
    });
  })
);

module.exports = router;
