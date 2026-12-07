const express = require('express');
const router = express.Router();
const Blog = require('../models/Blog');
const { submitUrlsToIndexNow } = require('../../services/indexNowService');

// Public: get all published blogs
router.get('/', async (req, res) => {
  try {
    const blogs = await Blog.find({ status: 'published' }).sort({ publishedAt: -1, createdAt: -1 });
    res.json({ success: true, data: blogs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: get all blogs (draft, review, published)
router.get('/admin/all', async (req, res) => {
  try {
    const blogs = await Blog.find({}).sort({ updatedAt: -1 });
    res.json({ success: true, data: blogs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public: get single published blog by slug (and increment views)
router.get('/:slug', async (req, res) => {
  try {
    const blog = await Blog.findOneAndUpdate(
      { slug: req.params.slug, status: 'published' },
      { $inc: { views: 1 } },
      { new: true }
    );
    if (!blog) return res.status(404).json({ success: false, message: 'Article not found' });
    res.json({ success: true, data: blog });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public: like & share tracking
router.post('/:id/like', async (req, res) => {
  try {
    const blog = await Blog.findByIdAndUpdate(req.params.id, { $inc: { likes: 1 } }, { new: true });
    res.json({ success: true, likes: blog?.likes || 0 });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:id/share', async (req, res) => {
  try {
    const blog = await Blog.findByIdAndUpdate(req.params.id, { $inc: { shares: 1 } }, { new: true });
    res.json({ success: true, shares: blog?.shares || 0 });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: create blog
router.post('/', async (req, res) => {
  try {
    const payload = { ...req.body };
    if (payload.status === 'published' && !payload.publishedAt) {
      payload.publishedAt = new Date();
    }
    const blog = await Blog.create(payload);
    if (blog.status === 'published') {
      submitUrlsToIndexNow([`/blog/${blog.slug}`, '/blog'], 'blog_publish').catch(() => {});
    }
    res.status(201).json({ success: true, data: blog });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Admin: update blog
router.put('/:id', async (req, res) => {
  try {
    const payload = { ...req.body };
    if (payload.status === 'published' && !payload.publishedAt) {
      payload.publishedAt = new Date();
    }
    const blog = await Blog.findByIdAndUpdate(req.params.id, payload, { new: true });
    if (!blog) return res.status(404).json({ success: false, message: 'Article not found' });
    if (blog.status === 'published') {
      submitUrlsToIndexNow([`/blog/${blog.slug}`, '/blog'], 'blog_update').catch(() => {});
    }
    res.json({ success: true, data: blog });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Admin: delete blog
router.delete('/:id', async (req, res) => {
  try {
    await Blog.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
