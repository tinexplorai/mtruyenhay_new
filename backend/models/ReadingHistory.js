const mongoose = require('mongoose');

const readingHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    storyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Story',
      required: true,
    },
    chapterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chapter',
      required: true,
    },
    chapterNumber: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

readingHistorySchema.index({ userId: 1, storyId: 1 }, { unique: true });
readingHistorySchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('ReadingHistory', readingHistorySchema);