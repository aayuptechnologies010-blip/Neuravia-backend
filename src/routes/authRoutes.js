const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const { protectAdmin } = require('../middleware/auth');
const { sendAdminOtpEmail } = require('../utils/emailService');

const otpStore = new Map();

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'neuravia_jwt_secret', {
    expiresIn: '30d'
  });
};

// @route   POST /api/auth/verify-otp
// @desc    Verify Admin login OTP
router.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ success: false, message: 'Email and OTP are required' });
  }
  const entry = otpStore.get(String(email).toLowerCase());
  if (!entry) {
    return res.status(400).json({ success: false, message: 'OTP expired or not requested' });
  }
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(String(email).toLowerCase());
    return res.status(400).json({ success: false, message: 'OTP expired. Please login again.' });
  }
  if (String(otp).trim() !== entry.otp) {
    return res.status(401).json({ success: false, message: 'Invalid OTP' });
  }
  otpStore.delete(String(email).toLowerCase());

  try {
    await Admin.findByIdAndUpdate(entry.adminPayload.id, {
      $inc: { loginCount: 1 },
      $set: { lastLoginAt: new Date(), lastActiveAt: new Date() },
    });
  } catch (_) {}

  return res.json({
    success: true,
    admin: entry.adminPayload,
    token: entry.token
  });
});

// @route   POST /api/auth/heartbeat
// @desc    Track active admin session time (called every 1 min)
router.post('/heartbeat', protectAdmin, async (req, res) => {
  try {
    await Admin.findByIdAndUpdate(req.admin._id, {
      $inc: { totalActiveMinutes: 1 },
      $set: { lastActiveAt: new Date() },
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/auth/sub-admins
// @desc    Superadmin: List all sub-admins with activity & password
router.get('/sub-admins', protectAdmin, async (req, res) => {
  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  try {
    const list = await Admin.find({ role: { $ne: 'superadmin' } })
      .select('name email role allowedPages plainPassword loginCount lastLoginAt lastActiveAt totalActiveMinutes createdAt')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/sub-admins
// @desc    Superadmin: Create a new sub-admin
router.post('/sub-admins', protectAdmin, async (req, res) => {
  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  try {
    const { name, email, password, allowedPages = [] } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email and password are required' });
    }
    const existing = await Admin.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Admin with this email already exists' });
    }
    const sub = await Admin.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      plainPassword: password,
      role: 'subadmin',
      canChangePassword: false,
      allowedPages: Array.isArray(allowedPages) ? allowedPages : [],
    });
    res.status(201).json({ success: true, data: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/auth/sub-admins/:id
// @desc    Superadmin: Update sub-admin pages or password
router.put('/sub-admins/:id', protectAdmin, async (req, res) => {
  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  try {
    const sub = await Admin.findById(req.params.id);
    if (!sub) return res.status(404).json({ success: false, message: 'Sub-admin not found' });
    if (req.body.name !== undefined) sub.name = req.body.name;
    if (Array.isArray(req.body.allowedPages)) sub.allowedPages = req.body.allowedPages;
    if (req.body.password) {
      sub.password = req.body.password;
      sub.plainPassword = req.body.password;
    }
    await sub.save();
    res.json({ success: true, data: sub });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/auth/sub-admins/:id
router.delete('/sub-admins/:id', protectAdmin, async (req, res) => {
  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  try {
    await Admin.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Sub-admin deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/login
// @desc    Admin login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const defaultAdminEmail = (process.env.ADMIN_EMAIL || 'admin@theneuravia.com').toLowerCase();
    const defaultAdminPass = process.env.ADMIN_PASSWORD || 'admin123456';

    // Check DB first
    let admin = null;
    try {
      admin = await Admin.findOne({ email: email.toLowerCase() });
    } catch (e) {
      // If DB error, fallback
    }

    if (admin) {
      const isMatch = await admin.matchPassword(password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const otp = String(Math.floor(100000 + Math.random() * 900000));
      const adminPayload = {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        allowedPages: admin.allowedPages || [],
        canChangePassword: admin.canChangePassword !== false,
        avatar: admin.avatar || '',
        phone: admin.phone || '',
        bio: admin.bio || '',
        title: admin.title || ''
      };
      otpStore.set(admin.email.toLowerCase(), {
        otp,
        expiresAt: Date.now() + 10 * 60 * 1000,
        adminPayload,
        token: generateToken(admin._id)
      });

      const targetEmail =
        admin.role === 'superadmin'
          ? process.env.ENQUIRY_EMAIL || process.env.SMTP_FROM_EMAIL || admin.email
          : admin.email;
      await sendAdminOtpEmail({ to: targetEmail, otp });

      return res.json({
        success: true,
        requiresOtp: true,
        email: admin.email,
        message: 'OTP sent to Neuravia email'
      });
    }

    // Fallback default admin check
    if (email.toLowerCase() === defaultAdminEmail && password === defaultAdminPass) {
      // Auto-create or ensure in DB if connected
      let fallbackAdmin = null;
      try {
        fallbackAdmin = await Admin.findOne({ email: defaultAdminEmail });
        if (!fallbackAdmin) {
          fallbackAdmin = await Admin.create({
            name: 'Super Admin',
            email: defaultAdminEmail,
            password: defaultAdminPass,
            role: 'superadmin',
            title: 'Lead Administrator & Care Director'
          });
        }
      } catch (err) {
        // DB not connected or error
      }

      const adminId = fallbackAdmin ? fallbackAdmin._id : 'admin_master_1';
      return res.json({
        success: true,
        admin: {
          id: adminId,
          name: fallbackAdmin ? fallbackAdmin.name : 'Super Admin',
          email: defaultAdminEmail,
          role: 'superadmin',
          avatar: fallbackAdmin ? fallbackAdmin.avatar : '',
          phone: fallbackAdmin ? fallbackAdmin.phone : '+91 98765 43210',
          bio: fallbackAdmin ? fallbackAdmin.bio : 'Dedicated to clinical excellence at Neuravia.',
          title: fallbackAdmin ? fallbackAdmin.title : 'Lead Administrator'
        },
        token: generateToken(adminId)
      });
    }

    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/auth/profile
// @desc    Get current admin profile
router.get('/profile', protectAdmin, async (req, res) => {
  try {
    const adminId = req.admin?.id;
    let admin = null;
    if (adminId && adminId !== 'admin_master_1') {
      admin = await Admin.findById(adminId).select('-password');
    }
    if (!admin) {
      // fallback to first admin or default
      const defaultEmail = (process.env.ADMIN_EMAIL || 'admin@theneuravia.com').toLowerCase();
      admin = await Admin.findOne({ email: defaultEmail }).select('-password');
      if (!admin) {
        return res.json({
          success: true,
          admin: {
            id: 'admin_master_1',
            name: 'Super Admin',
            email: defaultEmail,
            role: 'superadmin',
            avatar: '',
            phone: '+91 98765 43210',
            title: 'Lead Administrator & Care Director',
            bio: 'Dedicated to upholding clinical excellence and patient care across Neuravia.'
          }
        });
      }
    }

    res.json({
      success: true,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        avatar: admin.avatar || '',
        phone: admin.phone || '',
        title: admin.title || '',
        bio: admin.bio || ''
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/auth/profile
// @desc    Update admin profile & photo / password
router.put('/profile', protectAdmin, async (req, res) => {
  try {
    const adminId = req.admin?.id;
    let admin = null;

    if (adminId && adminId !== 'admin_master_1') {
      admin = await Admin.findById(adminId);
    }

    if (!admin) {
      const defaultEmail = (process.env.ADMIN_EMAIL || 'admin@theneuravia.com').toLowerCase();
      admin = await Admin.findOne({ email: defaultEmail });
      if (!admin) {
        admin = new Admin({
          name: req.body.name || 'Super Admin',
          email: defaultEmail,
          password: process.env.ADMIN_PASSWORD || 'admin123456',
          role: 'superadmin'
        });
      }
    }

    const { name, email, phone, bio, title, avatar, currentPassword, newPassword } = req.body;

    if (name) admin.name = name;
    if (email) admin.email = email.toLowerCase();
    if (phone !== undefined) admin.phone = phone;
    if (bio !== undefined) admin.bio = bio;
    if (title !== undefined) admin.title = title;
    if (avatar !== undefined) admin.avatar = avatar;

    // Handle password change if requested
    if (newPassword) {
      if (currentPassword) {
        const isMatch = await admin.matchPassword(currentPassword);
        if (!isMatch) {
          return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        }
      }
      admin.password = newPassword;
    }

    await admin.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        avatar: admin.avatar || '',
        phone: admin.phone || '',
        title: admin.title || '',
        bio: admin.bio || ''
      },
      token: generateToken(admin._id)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
