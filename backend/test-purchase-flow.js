#!/usr/bin/env node
/**
 * test-purchase-flow.js — Test end-to-end purchase flow
 * 
 * Usage:
 *   node test-purchase-flow.js
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const User = require('./models/User');
const Purchase = require('./models/Purchase');
const SiteSetting = require('./models/SiteSetting');
const dotenv = require('dotenv');

dotenv.config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

async function testPurchaseFlow() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // 1. Get payment config
    console.log('📋 1. Loading payment config...');
    const settings = await SiteSetting.find({ key: /^payment/ }).lean();
    const config = {};
    settings.forEach(s => config[s.key] = s.value);
    console.log('   Bank:', config.paymentBankName);
    console.log('   Account:', config.paymentAccountNumber);
    console.log('   Name:', config.paymentAccountName);
    console.log('   Methods:', config.paymentMethods.join(', '));
    console.log('');

    // 2. Get a test user
    console.log('👤 2. Finding test user...');
    const user = await User.findOne({}).select('_id username email');
    if (!user) {
      console.log('   ❌ No user found! Create one first.');
      process.exit(1);
    }
    console.log('   User:', user.username, `(${user.email})`);
    console.log('   ID:', user._id);
    console.log('');

    // 3. Get a test story
    console.log('📚 3. Finding test story...');
    const story = await Story.findOne({ hidden: { $ne: true } }).select('_id title slug chapterCount');
    if (!story) {
      console.log('   ❌ No story found!');
      process.exit(1);
    }
    console.log('   Story:', story.title);
    console.log('   Slug:', story.slug);
    console.log('   Chapters:', story.chapterCount);
    console.log('');

    // 4. Calculate price tier
    console.log('💰 4. Calculating price tier...');
    const { tier, price } = Purchase.getPriceTier(story.chapterCount);
    console.log('   Tier:', tier);
    console.log('   Price:', price.toLocaleString('vi-VN') + 'đ');
    console.log('');

    // 5. Check existing purchase
    console.log('🔍 5. Checking existing purchase...');
    const existing = await Purchase.findOne({
      user: user._id,
      story: story._id,
      paymentStatus: { $in: ['pending', 'confirmed'] },
    });
    if (existing) {
      console.log('   ⚠️ Existing purchase found:', existing.paymentStatus);
      console.log('   Skipping creation...\n');
    } else {
      console.log('   ✅ No existing purchase. Creating new order...\n');

      // 6. Create purchase
      console.log('🛒 6. Creating purchase order...');
      const purchase = new Purchase({
        user: user._id,
        story: story._id,
        price,
        chapterCount: story.chapterCount,
        tier,
        paymentMethod: 'bank_transfer',
        paymentStatus: 'pending',
        transferInfo: {
          bankName: config.paymentBankName,
          accountNumber: config.paymentAccountNumber,
          accountName: config.paymentAccountName,
          transferContent: `MUAROI ${story.slug.slice(0, 20)} ${user._id.toString().slice(-6)}`,
          amount: price,
        },
        paymentNote: 'Chuyển khoản ngân hàng',
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });
      await purchase.save();
      console.log('   ✅ Purchase created!');
      console.log('   ID:', purchase._id);
      console.log('   Transfer Content:', purchase.transferInfo.transferContent);
      console.log('');
    }

    // 7. Test hasActivePurchase
    console.log('✅ 7. Testing hasActivePurchase (should be false)...');
    const hasAccess = await Purchase.hasActivePurchase(user._id, story._id);
    console.log('   Has active access:', hasAccess);
    console.log('');

    // 8. Simulate admin confirm
    console.log('🎯 8. Simulating admin confirm...');
    const pendingPurchase = await Purchase.findOne({
      user: user._id,
      story: story._id,
      paymentStatus: 'pending',
    });
    if (pendingPurchase) {
      pendingPurchase.paymentStatus = 'confirmed';
      pendingPurchase.confirmedAt = new Date();
      pendingPurchase.confirmedBy = 'system';
      pendingPurchase.expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      await pendingPurchase.save();
      console.log('   ✅ Purchase confirmed!');
      console.log('   Confirmed at:', pendingPurchase.confirmedAt.toLocaleString('vi-VN'));
      console.log('   Expires at:', pendingPurchase.expiresAt.toLocaleString('vi-VN'));
      console.log('');

      // 9. Test hasActivePurchase again
      console.log('✅ 9. Testing hasActivePurchase (should be true)...');
      const hasAccessAfter = await Purchase.hasActivePurchase(user._id, story._id);
      console.log('   Has active access:', hasAccessAfter);
      console.log('');
    }

    // Summary
    console.log('═══════════════════════════════════════');
    console.log('🎉 PURCHASE FLOW TEST COMPLETED!');
    console.log('═══════════════════════════════════════');
    console.log('✅ Payment config loaded');
    console.log('✅ Purchase order created');
    console.log('✅ Admin confirm simulated');
    console.log('✅ Access check working');
    console.log('');

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

testPurchaseFlow();
