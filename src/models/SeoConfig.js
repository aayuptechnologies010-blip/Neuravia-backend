const mongoose = require('mongoose');

const seoConfigSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, unique: true, trim: true },
    seoTitle: { type: String, required: true, trim: true },
    seoDescription: { type: String, required: true, trim: true },
    primaryKeyword: { type: String, default: '' },
    secondaryKeywords: [{ type: String }],
    h1: { type: String, default: '' },
    ogTitle: { type: String, default: '' },
    ogDescription: { type: String, default: '' },
    canonical: { type: String, default: '' },
    noIndex: { type: Boolean, default: false },
    status: { type: String, enum: ['draft', 'published'], default: 'published' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SeoConfig', seoConfigSchema);
