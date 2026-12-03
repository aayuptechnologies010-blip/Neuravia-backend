const express = require('express');
const router = express.Router();
const Therapist = require('../models/Therapist');
const Booking = require('../models/Booking');
const CallLog = require('../models/CallLog');
const Notification = require('../models/Notification');
const { createAndBroadcastNotification, sendNotificationToTherapist } = require('../utils/fcmService');
const { protectAdmin } = require('../middleware/auth');

// Default initial therapists seeded with all 18 requested fields
const defaultTherapists = [
  {
    profilePhoto: 'https://images.unsplash.com/photo-1594824813637-8e6f14ddbd66?auto=format&fit=crop&w=600&q=80',
    name: 'Dr. Priya Sharma',
    title: 'Clinical Psychologist / Therapist',
    specialization: 'Anxiety, Stress & Relationship Therapy',
    experience: '6+ Years',
    qualification: 'M.A. Psychology, M.Phil Clinical Psychology',
    languages: ['Hindi', 'English'],
    sessionMode: 'Online / In-Person / Both',
    about: 'Dedicated clinical psychologist with over 6 years of experience helping individuals, teens, and couples navigate anxiety, stress, emotional blockages, and interpersonal conflicts through compassionate, structured therapy.',
    treats: ['Anxiety', 'Stress', 'Depression', 'Relationship Issues'],
    ageGroups: ['Teenagers', 'Adults', 'Couples'],
    therapyMethods: ['CBT', 'Mindfulness', 'Counseling'],
    sessionDuration: '45–60 Minutes',
    availability: 'Mon–Sat, 10 AM–8 PM',
    startingPrice: '₹499/session',
    pricePerSession: 499,
    rating: 4.8,
    totalSessions: '500+ Sessions Completed',
    isVerified: true,
    verifiedBadge: 'Neuravia Verified',
    isActive: true
  },
  {
    profilePhoto: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80',
    name: 'Dr. Ananya Sharma',
    title: 'Senior Clinical Psychologist (Ph.D.)',
    specialization: 'Trauma, Panic & Emotional Regulation',
    experience: '8+ Years',
    qualification: 'Ph.D. Clinical Psychology, NIMHANS Certified',
    languages: ['Hindi', 'English'],
    sessionMode: 'Online / In-Person / Both',
    about: 'Specializes in trauma-informed care and anxiety interventions. Warm, evidence-based approach designed to help you regain emotional stability and life clarity.',
    treats: ['Anxiety', 'Panic Attacks', 'Trauma Recovery', 'Self-Worth'],
    ageGroups: ['Adults', 'Couples'],
    therapyMethods: ['CBT', 'DBT', 'Mindfulness-Based Therapy'],
    sessionDuration: '50–60 Minutes',
    availability: 'Mon–Fri, 11 AM–7 PM',
    startingPrice: '₹499/session',
    pricePerSession: 499,
    rating: 4.9,
    totalSessions: '1,400+ Sessions Completed',
    isVerified: true,
    verifiedBadge: 'Neuravia Verified',
    isActive: true
  },
  {
    profilePhoto: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80',
    name: 'Dr. Rahul Verma',
    title: 'Counselling Psychologist',
    specialization: 'Work Burnout, Career Stress & Depression',
    experience: '6+ Years',
    qualification: 'M.Sc. Counselling Psychology, PG Diploma Guidance',
    languages: ['Hindi', 'English'],
    sessionMode: 'Online / Both',
    about: 'Provides a safe, non-judgmental space to unpack professional burnout, imposter syndrome, life crossroads, and mild to moderate depression.',
    treats: ['Depression', 'Work Burnout', 'Career Transitions', 'Low Self-Esteem'],
    ageGroups: ['Young Adults', 'Working Professionals'],
    therapyMethods: ['Person-Centered Counseling', 'Solution-Focused (SFBT)', 'CBT'],
    sessionDuration: '45–60 Minutes',
    availability: 'Mon–Sat, 12 PM–9 PM',
    startingPrice: '₹499/session',
    pricePerSession: 499,
    rating: 4.8,
    totalSessions: '920+ Sessions Completed',
    isVerified: true,
    verifiedBadge: 'Neuravia Verified',
    isActive: true
  },
  {
    profilePhoto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80',
    name: 'Dr. Neha Singh',
    title: 'Consultant Clinical Psychologist',
    specialization: "Women's Wellbeing, Postpartum & OCD",
    experience: '7+ Years',
    qualification: 'M.Phil Clinical Psychology, RCI Registered',
    languages: ['Hindi', 'English'],
    sessionMode: 'Online / In-Person / Both',
    about: 'Deeply committed to maternal mental health, anxiety, and obsessive thoughts. Tailors practical coping exercises to each client’s daily rhythm.',
    treats: ["Women's Wellbeing", 'Postpartum Blues', 'OCD', 'Social Anxiety'],
    ageGroups: ['Teenagers', 'Adults'],
    therapyMethods: ['Exposure & Response Prevention (ERP)', 'CBT', 'Compassion Focused'],
    sessionDuration: '50–60 Minutes',
    availability: 'Tue–Sun, 10 AM–6 PM',
    startingPrice: '₹499/session',
    pricePerSession: 499,
    rating: 4.9,
    totalSessions: '1,100+ Sessions Completed',
    isVerified: true,
    verifiedBadge: 'Neuravia Verified',
    isActive: true
  }
];

// Helper to normalize therapist payload
const normalizeTherapistData = (body) => {
  const data = { ...body };
  if (typeof data.languages === 'string') {
    data.languages = data.languages.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (typeof data.treats === 'string') {
    data.treats = data.treats.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (typeof data.ageGroups === 'string') {
    data.ageGroups = data.ageGroups.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (typeof data.therapyMethods === 'string') {
    data.therapyMethods = data.therapyMethods.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (typeof data.specialties === 'string') {
    data.specialties = data.specialties.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (data.startingPrice && typeof data.startingPrice === 'string') {
    const num = parseInt(data.startingPrice.replace(/[^\d]/g, ''), 10);
    if (!isNaN(num) && num > 0) {
      data.pricePerSession = num;
    }
  } else if (data.pricePerSession && !data.startingPrice) {
    data.startingPrice = `₹${data.pricePerSession}/session`;
  }
  return data;
};

// @route   GET /api/therapists
// @desc    Get all active therapists (public)
router.get('/', async (req, res) => {
  try {
    let therapists = [];
    try {
      therapists = await Therapist.find({ isActive: true }).sort({ createdAt: -1 });
    } catch (e) {}

    if (therapists.length === 0) {
      try {
        therapists = await Therapist.insertMany(defaultTherapists);
      } catch (err) {
        therapists = defaultTherapists.map((t, idx) => ({ ...t, _id: `seed_${idx + 1}` }));
      }
    }
    res.json({ success: true, count: therapists.length, data: therapists });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/therapists/admin/all
// @desc    Get all therapists including inactive (Admin)
router.get('/admin/all', protectAdmin, async (req, res) => {
  try {
    let therapists = [];
    try {
      therapists = await Therapist.find().sort({ createdAt: -1 });
    } catch (e) {}

    if (therapists.length === 0) {
      try {
        therapists = await Therapist.insertMany(defaultTherapists);
      } catch (err) {
        therapists = defaultTherapists.map((t, idx) => ({ ...t, _id: `seed_${idx + 1}` }));
      }
    }
    res.json({ success: true, count: therapists.length, data: therapists });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/therapists/:id
// @desc    Get single therapist by ID
router.get('/:id', async (req, res) => {
  try {
    const therapist = await Therapist.findById(req.params.id);
    if (!therapist) return res.status(404).json({ success: false, message: 'Therapist not found' });
    res.json({ success: true, data: therapist });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/therapists
// @desc    Create therapist (Admin)
router.post('/', protectAdmin, async (req, res) => {
  try {
    const data = normalizeTherapistData(req.body);
    const therapist = await Therapist.create(data);
    await createAndBroadcastNotification({
      title: `New Therapist Joined: ${therapist.name}`,
      body: `${therapist.title} (${therapist.specialization}) is now available on Neuravia.`,
      type: 'therapist',
      targetId: therapist._id
    });
    res.status(201).json({ success: true, data: therapist });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/therapists/:id
// @desc    Update therapist (Admin)
router.put('/:id', protectAdmin, async (req, res) => {
  try {
    const existing = await Therapist.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Therapist not found' });

    const data = normalizeTherapistData(req.body);
    if (data.password && data.password.trim() !== '') {
      const bcrypt = require('bcryptjs');
      const salt = await bcrypt.genSalt(10);
      data.password = await bcrypt.hash(data.password, salt);
    } else {
      delete data.password;
    }

    const wasUnverified = !existing.isVerified;
    const therapist = await Therapist.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });

    // Send approval notification if therapist was just approved
    if (wasUnverified && therapist.isVerified) {
      await sendNotificationToTherapist({
        therapistId: therapist._id,
        title: 'Account Approved! 🎉',
        body: 'Congratulations! Your Neuravia Therapist account has been approved by Admin. You can now log in.',
        type: 'therapist',
        targetId: therapist._id
      });
    }

    res.json({ success: true, data: therapist });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

const jwt = require('jsonwebtoken');

// Generate JWT token for therapist
const generateTherapistToken = (id) => {
  return jwt.sign({ id, role: 'therapist' }, process.env.JWT_SECRET, {
    expiresIn: '30d'
  });
};

// Middleware: Protect therapist routes
const protectTherapist = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized, no token' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const therapist = await Therapist.findById(decoded.id);
    if (!therapist) {
      return res.status(401).json({ success: false, message: 'Therapist account not found' });
    }
    req.therapist = therapist;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired therapist token' });
  }
};

// @route   POST /api/therapists/auth/login
// @desc    Therapist login with Email & Password
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password, fcmToken } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const therapist = await Therapist.findOne({ email: cleanEmail }).select('+password');

    if (!therapist) {
      return res.status(401).json({ success: false, message: 'No therapist account found with this email' });
    }

    if (!therapist.password) {
      return res.status(401).json({
        success: false,
        message: 'Account password not set. Please contact admin or register.'
      });
    }

    const isMatch = await therapist.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    if (fcmToken) {
      therapist.fcmToken = fcmToken;
      await therapist.save();
    }

    if (!therapist.isVerified) {
      return res.status(403).json({
        success: false,
        isPendingApproval: true,
        message: 'Your account is not approved yet. Please wait for Admin approval — you will receive a notification once approved.'
      });
    }

    const token = generateTherapistToken(therapist._id);
    const therapistObj = therapist.toObject();
    delete therapistObj.password;

    res.json({
      success: true,
      token,
      role: 'therapist',
      therapist: therapistObj
    });
  } catch (err) {
    console.error('Therapist login error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/therapists/auth/me
// @desc    Get current logged in therapist profile
router.get('/auth/me', protectTherapist, async (req, res) => {
  res.json({ success: true, therapist: req.therapist });
});

// @route   GET /api/therapists/portal/overview
// @desc    Get therapist dashboard stats, clients, reviews & notifications (NO PRICE)
router.get('/portal/overview', protectTherapist, async (req, res) => {
  try {
    const therapistId = req.therapist._id.toString();
    const therapistName = req.therapist.name;

    const [bookings, callLogs, notifications] = await Promise.all([
      Booking.find({
        $or: [{ therapistId }, { therapistChoice: therapistName }]
      }).sort({ createdAt: -1 }),
      CallLog.find({
        $or: [{ therapistId }, { therapistName }]
      }).populate('customerId', 'name phone dob profilePhoto').sort({ createdAt: -1 }),
      Notification.find({
        $or: [
          { recipientRole: 'all' },
          { recipientRole: 'therapist', recipientId: therapistId }
        ]
      }).sort({ createdAt: -1 }).limit(30)
    ]);

    // Group clients who chose this therapist
    const clientMap = {};

    bookings.forEach((b) => {
      const emailOrKey = (b.client?.email || b.client?.phone || b._id.toString()).toLowerCase();
      if (!clientMap[emailOrKey]) {
        clientMap[emailOrKey] = {
          clientId: emailOrKey,
          name: b.client?.fullName || 'Client',
          phone: b.client?.phone ? `${b.client.phone.slice(0, 3)}****${b.client.phone.slice(-3)}` : 'Masked',
          city: b.client?.city || 'India',
          concern: b.client?.helpCategory || b.client?.concernDescription || 'Therapy',
          totalSessionsRegistered: 0,
          completedSessions: 0,
          remainingMinutes: 0,
          registeredAt: b.createdAt,
          lastSessionDate: b.date || b.createdAt
        };
      }
      clientMap[emailOrKey].totalSessionsRegistered += 1;
      if (b.status === 'Completed') {
        clientMap[emailOrKey].completedSessions += 1;
      }
      clientMap[emailOrKey].remainingMinutes += (b.remainingMinutes || 0);
    });

    const clients = Object.values(clientMap);

    // Reviews only (NO PRICE SHOWN)
    const reviews = callLogs
      .filter((l) => l.rating != null && l.rating > 0)
      .map((l) => ({
        id: l._id,
        rating: l.rating,
        feedback: l.feedback || 'Great session, very helpful!',
        date: l.createdAt,
        clientName: l.customerId?.name ? l.customerId.name.slice(0, 1) + '***' : 'Client'
      }));

    const totalCompleted = bookings.filter((b) => b.status === 'Completed').length;
    const totalCalls = callLogs.length;

    res.json({
      success: true,
      therapist: {
        _id: req.therapist._id,
        name: req.therapist.name,
        title: req.therapist.title,
        specialization: req.therapist.specialization,
        experience: req.therapist.experience,
        qualification: req.therapist.qualification,
        languages: req.therapist.languages,
        profilePhoto: req.therapist.profilePhoto,
        isVerified: req.therapist.isVerified,
        isActive: req.therapist.isActive,
        rating: req.therapist.rating,
        totalSessions: req.therapist.totalSessions,
        email: req.therapist.email,
        phone: req.therapist.phone,
        about: req.therapist.about,
        availability: req.therapist.availability
        // NOTE: startingPrice & pricePerSession intentionally excluded
      },
      stats: {
        totalClients: clients.length,
        totalBookings: bookings.length,
        completedSessions: totalCompleted,
        totalCalls,
        averageRating: req.therapist.rating || 4.9,
        totalReviews: reviews.length
      },
      clients,
      reviews,
      notifications
    });
  } catch (err) {
    console.error('Therapist portal overview error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/therapists/auth/status
// @desc    Toggle therapist online/active availability
router.put('/auth/status', protectTherapist, async (req, res) => {
  try {
    const { isActive, availability } = req.body;
    if (typeof isActive === 'boolean') req.therapist.isActive = isActive;
    if (availability) req.therapist.availability = availability;
    await req.therapist.save();
    res.json({ success: true, therapist: req.therapist });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/therapists/:id
// @desc    Delete therapist (Admin)
router.delete('/:id', protectAdmin, async (req, res) => {
  try {
    const therapist = await Therapist.findByIdAndDelete(req.params.id);
    if (!therapist) return res.status(404).json({ success: false, message: 'Therapist not found' });
    res.json({ success: true, message: 'Therapist deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
