#!/usr/bin/env node
/**
 * setup-payment-config.js — Cấu hình payment methods vào DB
 * 
 * Usage:
 *   node setup-payment-config.js
 */

const mongoose = require('mongoose');
const SiteSetting = require('./models/SiteSetting');
const dotenv = require('dotenv');

dotenv.config({ path: __dirname + '/.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

// Payment config defaults — EDIT THESE WITH YOUR REAL INFO!
const PAYMENT_CONFIG = {
  bankName: 'Vietcombank',
  accountNumber: '0711001708239', // Replace with YOUR account number
  accountName: 'NGUYEN VAN A',    // Replace with YOUR account name
  methods: ['bank_transfer', 'qr_code'], // Available methods
  momoPhone: '0912345678',        // Replace with YOUR MoMo number
  momoName: 'NGUYEN VAN A',       // Replace with YOUR MoMo name
  zaloPayPhone: '0912345678',     // Replace with YOUR ZaloPay number
  zaloPayName: 'NGUYEN VAN A',    // Replace with YOUR ZaloPay name
};

async function setupPaymentConfig() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const settingsToSave = [
      { key: 'paymentBankName', value: PAYMENT_CONFIG.bankName },
      { key: 'paymentAccountNumber', value: PAYMENT_CONFIG.accountNumber },
      { key: 'paymentAccountName', value: PAYMENT_CONFIG.accountName },
      { key: 'paymentMethods', value: PAYMENT_CONFIG.methods },
      { key: 'paymentMomoPhone', value: PAYMENT_CONFIG.momoPhone },
      { key: 'paymentMomoName', value: PAYMENT_CONFIG.momoName },
      { key: 'paymentZaloPayPhone', value: PAYMENT_CONFIG.zaloPayPhone },
      { key: 'paymentZaloPayName', value: PAYMENT_CONFIG.zaloPayName },
    ];

    for (const setting of settingsToSave) {
      await SiteSetting.findOneAndUpdate(
        { key: setting.key },
        { $set: { value: setting.value } },
        { upsert: true, new: true }
      );
      console.log(`✅ Saved: ${setting.key} = ${JSON.stringify(setting.value)}`);
    }

    console.log('\n🎉 Payment config đã được thiết lập!');
    console.log('\n⚠️ LƯU Ý: Hãy edit file này với thông tin thật của bạn trước khi chạy lại!');
    console.log('   - accountNumber: Số tài khoản ngân hàng thật');
    console.log('   - accountName: Tên chủ tài khoản thật');
    console.log('   - momoPhone/zaloPayPhone: Số điện thoại ví điện tử thật\n');

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

setupPaymentConfig();
