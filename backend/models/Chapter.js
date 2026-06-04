const mongoose = require('mongoose');
const slugify = require('slugify');

const chapterSchema = new mongoose.Schema(
  {
    storyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Story',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Vui lòng nhập tên chương'],
      trim: true,
    },
    slug: {
      type: String,
      lowercase: true,
    },
    chapterNumber: {
      type: Number,
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
    views: {
      type: Number,
      default: 0,
    },
    wordCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

chapterSchema.index({ storyId: 1, chapterNumber: 1 });
chapterSchema.index({ storyId: 1, slug: 1 });
chapterSchema.index({ storyId: 1, updatedAt: -1 });

chapterSchema.pre('save', function (next) {
  if (this.isModified('title') || !this.slug) {
    this.slug = `chuong-${this.chapterNumber}`;
  }
  // Calculate word count
  if (this.isModified('content')) {
    const text = this.content.replace(/<[^>]*>/g, '').trim();
    this.wordCount = text.length;
  }
  next();
});



module.exports = mongoose.model('Chapter', chapterSchema);
