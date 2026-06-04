const mongoose = require('mongoose');
const slugify = require('slugify');

const storySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Vui lòng nhập tên truyện'],
      trim: true,
      maxlength: [200, 'Tên truyện không quá 200 ký tự'],
    },
    slug: {
      type: String,
      lowercase: true,
      index: true,
      unique: true,
    },
    author: {
      type: String,
      required: [true, 'Vui lòng nhập tác giả'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    coverImage: {
      type: String,
      default: '',
    },
    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
      },
    ],
    status: {
      type: String,
      enum: ['ongoing', 'completed'],
      default: 'ongoing',
    },
    views: {
      type: Number,
      default: 0,
    },
    follows: {
      type: Number,
      default: 0,
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    chapterCount: {
      type: Number,
      default: 0,
    },
    lastChapter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chapter',
    },
    featured: {
      type: Boolean,
      default: false,
    },
    tags: {
      type: [String],
      default: [],
      enum: ['thinh-hanh', 'de-xuat', 'noi-bat', 'hoan-thanh', 'don-doc', 'yeu-thich', 'moi-cap-nhat'],
    },
    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    hidden: {
      type: Boolean,
      default: false,
    },
    crawlSource: {
      type: String,
      default: 'mtruyenhay',
    },
    crawlUrl: {
      type: String,
      default: '',
    },
    lastCrawledAt: {
      type: Date,
      default: null,
    },
    // Custom pricing (override default tiers)
    customPrice: {
      type: Number,
      default: null, // null = use default tier pricing
    },
    // Custom free chapter limit (override global setting)
    freeChapterLimit: {
      type: Number,
      default: null, // null = use global setting (100)
    },
  },
  { timestamps: true }
);

storySchema.index({ hidden: 1, updatedAt: -1 });
storySchema.index({ hidden: 1, views: -1 });
storySchema.index({ hidden: 1, follows: -1 });
storySchema.index({ categories: 1, updatedAt: -1 });
storySchema.index({ tags: 1, updatedAt: -1 });
storySchema.index({ status: 1, hidden: 1, updatedAt: -1 });
storySchema.index(
  { title: 'text', author: 'text', description: 'text' },
  { name: 'story_text_index' }
);

storySchema.pre('save', async function (next) {
  if (this.isModified('title') || !this.slug) {
    let baseSlug = slugify(this.title, {
      lower: true,
      locale: 'vi',
      strict: true,
    });
    // Ensure slug is unique
    let slug = baseSlug;
    let counter = 1;
    while (await this.constructor.findOne({ slug, _id: { $ne: this._id } })) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }
    this.slug = slug;
  }
  next();
});



module.exports = mongoose.model('Story', storySchema);
