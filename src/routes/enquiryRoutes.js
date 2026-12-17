const express = require('express');
const router = express.Router();
const Enquiry = require('../models/Enquiry');
const { protectAdmin } = require('../middleware/auth');
const { sendEnquiryNotification } = require('../services/emailService');
const {
  sendEnquiryWhatsAppNotification,
  isWhatsAppNotificationConfigured
} = require('../services/whatsappService');

const ENQUIRY_RATE_WINDOW_MS = 15 * 60 * 1000;
const ENQUIRY_RATE_LIMIT = 5;
const enquirySubmissions = new Map();

function limitEnquirySubmissions(req, res, next) {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const entry = enquirySubmissions.get(ip);
  if (!entry || now >= entry.resetAt) {
    enquirySubmissions.set(ip, { count: 1, resetAt: now + ENQUIRY_RATE_WINDOW_MS });
    return next();
  }
  if (entry.count >= ENQUIRY_RATE_LIMIT) {
    res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ success: false, message: 'Too many enquiries. Please try again later.' });
  }
  entry.count += 1;
  return next();
}

const cleanupRateLimitEntries = setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of enquirySubmissions) {
    if (now >= entry.resetAt) enquirySubmissions.delete(ip);
  }
}, ENQUIRY_RATE_WINDOW_MS);
cleanupRateLimitEntries.unref?.();

// @route   POST /api/enquiries
// @desc    Submit new enquiry / contact message (Public)
router.post('/', limitEnquirySubmissions, async (req, res) => {
  try {
    const { name, email, phone, subject, category, message, location } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, message: 'Please provide name, email and message' });
    }
    const enquiry = await Enquiry.create({
      name,
      email,
      phone: phone || '',
      location: location || '',
      subject: subject || 'General Query',
      category: category || 'General',
      message
    });
    try {
      await sendEnquiryNotification(enquiry);
    } catch (error) {
      // Keep secrets and enquiry details out of application logs.
      console.error('Enquiry email notification failed:', error.code || 'EMAIL_SEND_FAILED', error.status || '');
      return res.status(502).json({
        success: false,
        message: 'Your enquiry was saved, but email notification failed. Please contact support if this is urgent.'
      });
    }
    if (isWhatsAppNotificationConfigured()) {
      try {
        await sendEnquiryWhatsAppNotification(enquiry);
      } catch (error) {
        // Email remains the primary confirmation; never log tokens or customer data.
        console.error('Enquiry WhatsApp notification failed:', error.code || 'WHATSAPP_SEND_FAILED', error.status || '');
      }
    }
    res.status(201).json({ success: true, message: 'Enquiry submitted successfully', data: enquiry });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// @route   GET /api/enquiries
// @desc    Get all enquiries (Admin)
router.get('/', protectAdmin, async (req, res) => {
  try {
    const enquiries = await Enquiry.find().sort({ createdAt: -1 });
    res.json({ success: true, count: enquiries.length, data: enquiries });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/enquiries/:id/status
// @desc    Update enquiry status and admin reply (Admin)
router.put('/:id/status', protectAdmin, async (req, res) => {
  try {
    const { status, adminReply } = req.body;
    const enquiry = await Enquiry.findByIdAndUpdate(
      req.params.id,
      { $set: { ...(status && { status }), ...(adminReply !== undefined && { adminReply }) } },
      { new: true }
    );
    if (!enquiry) return res.status(404).json({ success: false, message: 'Enquiry not found' });
    res.json({ success: true, data: enquiry });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/enquiries/:id
// @desc    Delete enquiry (Admin)
router.delete('/:id', protectAdmin, async (req, res) => {
  try {
    const enquiry = await Enquiry.findByIdAndDelete(req.params.id);
    if (!enquiry) return res.status(404).json({ success: false, message: 'Enquiry not found' });
    res.json({ success: true, message: 'Enquiry deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
