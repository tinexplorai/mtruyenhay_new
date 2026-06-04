const mongoose = require('mongoose');

const crawlLogSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['mtruyenhay', 'truyenfull', 'sstruyen', 'manual'],
      default: 'mtruyenhay',
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed', 'stopped'],
      default: 'running',
    },
    mode: {
      type: String,
      enum: ['full', 'update', 'category', 'story', 'fill-content', 'url', 'sstruyen'],
      default: 'update',
    },
    triggeredBy: {
      type: String,
      enum: ['cron', 'manual', 'api'],
      default: 'cron',
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: Date,
    durationSec: Number,
    storiesProcessed: {
      type: Number,
      default: 0,
    },
    storiesNew: {
      type: Number,
      default: 0,
    },
    chaptersSaved: {
      type: Number,
      default: 0,
    },
    errorCount: {
      type: Number,
      default: 0,
    },
    errorDetails: [String],
    logText: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

crawlLogSchema.index({ startedAt: -1 });
crawlLogSchema.index({ status: 1 });

module.exports = mongoose.model('CrawlLog', crawlLogSchema);
