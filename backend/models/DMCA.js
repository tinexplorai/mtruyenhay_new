const mongoose = require('mongoose');

const dmcaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['copyright', 'plagiarism', 'inappropriate', 'other'],
      default: 'copyright',
    },
    storyUrl: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'reviewing', 'resolved', 'rejected'],
      default: 'pending',
    },
    resolvedAt: {
      type: Date,
    },
    note: {
      type: String,
    },
  },
  { timestamps: true }
);

dmcaSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('DMCA', dmcaSchema);