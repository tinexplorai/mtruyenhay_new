const mongoose = require('mongoose');

const purchaseSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    story: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Story',
      required: true,
      index: true,
    },
    price: {
      type: Number,
      required: true,
    },
    chapterCount: {
      type: Number,
      required: true,
    },
    tier: {
      type: String,
      enum: ['short', 'medium', 'long'],
      required: true,
    },
    // Payment info
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'qr_code', 'momo', 'zalopay'],
      default: 'bank_transfer',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'expired', 'refunded'],
      default: 'pending',
      index: true,
    },
    paymentCode: {
      type: String,
      trim: true,
      uppercase: true,
    },
    // Bank transfer details
    transferInfo: {
      bankName: { type: String, default: 'Vietcombank' },
      bankBin: { type: String },
      accountNumber: { type: String, default: '0711001708239' },
      accountName: { type: String, default: 'NGUYEN VAN A' },
      transferContent: { type: String }, // e.g. "MUAROI storyId userId"
      amount: { type: Number },
      transactionId: { type: String }, // Bank transaction code (FT...) or SePay/external ID
      sepayId: { type: String }, // SePay webhook transaction ID for idempotency
      receivedAmount: { type: Number },
      transactionTime: { type: Date }, // Actual bank transaction time
      gateway: { type: String }, // Bank code from SePay (VCB, BIDV...)
    },
    // QR code reference
    qrRef: { type: String },
    // Payment method specific note
    paymentNote: { type: String },
    // Auto-confirm via bank API (future)
    confirmedAt: { type: Date },
    confirmedBy: {
      type: String,
      enum: ['auto', 'admin', 'system', 'sepay'],
      default: 'admin',
    },
    // Access expires after 365 days
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Compound unique index: one user can only buy one story once (active)
purchaseSchema.index({ user: 1, story: 1, paymentStatus: 1 });
purchaseSchema.index({ paymentCode: 1 }, { unique: true, sparse: true });
purchaseSchema.index({ 'transferInfo.sepayId': 1 }, { unique: true, sparse: true });

// Method to check if purchase is active
purchaseSchema.methods.isActive = function () {
  return this.paymentStatus === 'confirmed' && this.expiresAt > new Date();
};

// Static method to get price tier (uses DB config when available)
purchaseSchema.statics.getPriceTier = function (chapterCount, tiers) {
  // If tiers passed from DB, use them; otherwise use defaults
  const tierList = tiers || [
    { tier: 'short', maxChapters: 499, price: 100000, label: '≤ 499 chương' },
    { tier: 'medium', maxChapters: 1500, price: 200000, label: '500 – 1500 chương' },
    { tier: 'long', maxChapters: 999999, price: 300000, label: '> 1500 chương' },
  ];
  for (const t of tierList) {
    if (chapterCount <= t.maxChapters) {
      return { tier: t.tier, price: t.price, label: t.label };
    }
  }
  // Fallback
  return { tier: 'long', price: 300000, label: '> 1500 chương' };
};

// Static method to check if user has active purchase for a story
purchaseSchema.statics.hasActivePurchase = async function (userId, storyId) {
  const purchase = await this.findOne({
    user: userId,
    story: storyId,
    paymentStatus: 'confirmed',
    expiresAt: { $gt: new Date() },
  });
  return !!purchase;
};

module.exports = mongoose.model('Purchase', purchaseSchema);
