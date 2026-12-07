const express = require('express');
const router = express.Router();
const SeoConfig = require('../models/SeoConfig');
const { submitUrlsToIndexNow } = require('../../services/indexNowService');

router.get('/', async (req, res) => {
  try {
    const configs = await SeoConfig.find({}).sort({ path: 1 });
    res.json({ success: true, data: configs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/by-path', async (req, res) => {
  try {
    const path = req.query.path || '/';
    const config = await SeoConfig.findOne({ path, status: 'published' });
    res.json({ success: true, data: config || null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const { path, ...rest } = req.body;
    const config = await SeoConfig.findOneAndUpdate(
      { path },
      { path, ...rest },
      { new: true, upsert: true }
    );
    if (config.status === 'published' && !config.noIndex) {
      submitUrlsToIndexNow([config.path], 'seo_update').catch(() => {});
    }
    res.json({ success: true, data: config });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await SeoConfig.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
