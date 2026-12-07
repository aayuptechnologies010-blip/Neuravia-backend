const express = require('express');
const router = express.Router();
const IndexNowLog = require('../models/IndexNowLog');
const { submitUrlsToIndexNow } = require('../../services/indexNowService');

router.get('/logs', async (req, res) => {
  try {
    const logs = await IndexNowLog.find({}).sort({ createdAt: -1 }).limit(100);
    res.json({
      success: true,
      data: logs,
      config: {
        enabled: process.env.INDEXNOW_ENABLED === 'true',
        host: process.env.INDEXNOW_HOST || 'www.theneuravia.com',
        keyLocation: `${process.env.INDEXNOW_SITE_URL || 'https://www.theneuravia.com'}/${process.env.INDEXNOW_KEY || 'e49d38e4014045f7af3fbefa5709e4f2'}.txt`,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/submit', async (req, res) => {
  try {
    const { urls, trigger = 'manual' } = req.body;
    const result = await submitUrlsToIndexNow(urls, trigger);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/submit-sitemap', async (req, res) => {
  try {
    const siteUrl = process.env.INDEXNOW_SITE_URL || 'https://www.theneuravia.com';
    const sitemapRes = await fetch(`${siteUrl}/sitemap.xml`);
    const xml = await sitemapRes.text();
    const urls = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1].trim());
    const result = await submitUrlsToIndexNow(urls, 'initial_sitemap');
    res.json({ success: true, count: urls.length, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/retry/:id', async (req, res) => {
  try {
    const log = await IndexNowLog.findById(req.params.id);
    if (!log) return res.status(404).json({ success: false, message: 'Log not found' });
    const result = await submitUrlsToIndexNow(log.urls, `retry:${log.trigger}`);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
