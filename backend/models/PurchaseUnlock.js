const mongoose = require('mongoose');

/**
 * PurchaseUnlock - Manual unlock records by admin
 * Admin can unlock any story for any user (free or paid)
 */
const purchaseUnlockSchema = new mongoose.Schema(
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
    // Unlock type
    unlockType: {
      type: String,
      enum: ['free', 'paid', 'compensation', 'vip'],
      default: 'free',
    },
    // Price paid (0 for free unlocks)
    price: {
      type: Number,
      default: 0,
    },
    // Admin who unlocked
    unlockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Reason/note
    note: {
      type: String,
      default: '',
    },
    // Access expires after (null = permanent)
    expiresAt: {
      type: Date,
      default: null,
    },
    // Permanent access flag
    permanent: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Unique index: one unlock per user-story
purchaseUnlockSchema.index({ user: 1, story: 1 }, { unique: true });

// Method to check if unlock is active
purchaseUnlockSchema.methods.isActive = function () {
  if (!this.permanent && this.expiresAt) {
    return this.expiresAt > new Date();
  }
  return true;
};

// Static method to check if user has unlock
purchaseUnlockSchema.statics.hasActiveUnlock = async function (userId, storyId) {
  const unlock = await this.findOne({
    user: userId,
    story: storyId,
  });
  
  if (!unlock) return false;
  return unlock.isActive();
};

module.exports = mongoose.model('PurchaseUnlock', purchaseUnlockSchema);
