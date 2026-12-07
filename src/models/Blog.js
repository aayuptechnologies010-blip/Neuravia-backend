const mongoose = require('mongoose');

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    category: { type: String, default: 'Mental Wellness', trim: true },
    featuredImage: { type: String, default: '' },
    excerpt: { type: String, default: '' },
    content: { type: String, required: true },
    authorName: { type: String, default: 'Neuravia Editorial Team' },
    authorRole: { type: String, default: 'Mental Health Content Writer' },
    reviewerName: { type: String, default: '' },
    references: [{ type: String }],
    seoTitle: { type: String, default: '' },
    seoDescription: { type: String, default: '' },
    primaryKeyword: { type: String, default: '' },
    secondaryKeywords: [{ type: String }],
    relatedServices: [{ type: String }],
    status: { type: String, enum: ['draft', 'review', 'published'], default: 'draft' },
    publishedAt: { type: Date },
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Blog', blogSchema);
