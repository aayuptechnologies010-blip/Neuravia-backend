const express = require('express');
const router = express.Router();
const Enrollment = require('../models/Enrollment');
const Customer = require('../models/Customer');
const Therapist = require('../models/Therapist');
const { sendEnrollmentGreetingEmail, sendSessionScheduledEmail, sendTherapistSessionEmail } = require('../utils/emailService');

function parseSessionsCount(planName = '', explicitCount) {
  if (explicitCount && Number(explicitCount) > 0) return Number(explicitCount);
  const str = String(planName).toLowerCase();
  const match = str.match(/(\d+)/);
  if (match) return Math.max(1, parseInt(match[1], 10));
  if (str.includes('first')) return 1;
  if (str.includes('five') || str.includes('fifth')) return 5;
  if (str.includes('six')) return 6;
  if (str.includes('ten')) return 10;
  if (str.includes('sixteen')) return 16;
  if (str.includes('twenty') || str.includes('25')) return 25;
  return 1;
}

// GET /api/enrollments — list all enrollments + revenue summary
router.get('/', async (req, res) => {
  try {
    const { status, search, sessions } = req.query;
    const filter = {};
    if (status && ['Paid', 'Partial', 'Pending'].includes(status)) {
      filter.paymentStatus = status;
    }
    if (sessions && Number(sessions) > 0) {
      filter.totalSessions = Number(sessions);
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ clientName: regex }, { mobile: regex }, { email: regex }, { planName: regex }];
    }

    const enrollments = await Enrollment.find(filter).sort({ updatedAt: -1 });
    const all = await Enrollment.find({});

    const totalRevenue = all.reduce((sum, e) => sum + (e.paidAmount || 0), 0);
    const totalPending = all.reduce((sum, e) => sum + (e.remainingAmount || 0), 0);
    const totalExpected = all.reduce((sum, e) => sum + (e.totalAmount || 0), 0);

    res.json({
      success: true,
      summary: {
        totalEnrollments: all.length,
        totalRevenue,
        totalPending,
        totalExpected,
        paidCount: all.filter((e) => e.paymentStatus === 'Paid').length,
        partialCount: all.filter((e) => e.paymentStatus === 'Partial').length,
        pendingCount: all.filter((e) => e.paymentStatus === 'Pending').length,
      },
      data: enrollments,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/enrollments/webhook — Google Form (Apps Script) webhook
router.post('/webhook', async (req, res) => {
  try {
    const {
      clientName,
      mobile,
      email = '',
      age = '',
      gender = '',
      category = '',
      otherCategory = '',
      paymentScreenshot = '',
      submittedAt = '',
      planName = '1 Session',
      totalSessions,
      totalAmount,
      paidAmount,
      paymentMode = 'UPI',
      paymentDate,
      note = 'Google Form Submission',
    } = req.body;

    if (!mobile || !clientName) {
      return res.status(400).json({ success: false, message: 'clientName and mobile are required' });
    }

    const cleanMobile = String(mobile).replace(/\s+/g, '').slice(-10);
    const cleanPlan = String(planName).trim();
    const sessionsCount = parseSessionsCount(cleanPlan, totalSessions);
    const paymentAmt = Number(paidAmount) || 0;
    const finalTotalAmt = Number(totalAmount) || paymentAmt;

    let enrollment = await Enrollment.findOne({
      mobile: { $regex: cleanMobile + '$' },
      planName: new RegExp('^' + cleanPlan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'),
    });

    if (enrollment) {
      const alreadyRecorded =
        note &&
        note !== 'Google Form Submission' &&
        (enrollment.payments || []).some((p) => p.note === note);

      if (paymentAmt > 0 && !alreadyRecorded) {
        enrollment.payments.push({
          amount: paymentAmt,
          mode: paymentMode,
          date: paymentDate ? new Date(paymentDate) : new Date(),
          note,
        });
      }
      if (Number(totalAmount) > 0) {
        enrollment.totalAmount = Number(totalAmount);
      }
      if (age) enrollment.age = age;
      if (gender) enrollment.gender = gender;
      if (category) enrollment.category = category;
      if (otherCategory) enrollment.otherCategory = otherCategory;
      if (paymentScreenshot) enrollment.paymentScreenshot = paymentScreenshot;
      if (submittedAt) enrollment.submittedAt = submittedAt;
      await enrollment.save();
    } else {
      enrollment = await Enrollment.create({
        clientName: String(clientName).trim(),
        mobile: String(mobile).trim(),
        email: String(email).trim(),
        age: String(age).trim(),
        gender: String(gender).trim(),
        category: String(category).trim(),
        otherCategory: String(otherCategory).trim(),
        paymentScreenshot: String(paymentScreenshot).trim(),
        submittedAt: String(submittedAt).trim(),
        planName: cleanPlan,
        totalSessions: sessionsCount,
        totalAmount: finalTotalAmt,
        payments:
          paymentAmt > 0
            ? [
                {
                  amount: paymentAmt,
                  mode: paymentMode,
                  date: paymentDate ? new Date(paymentDate) : new Date(),
                  note,
                },
              ]
            : [],
        source: 'Google Form',
      });

      // Send welcome greeting email asynchronously
      if (enrollment.email) {
        sendEnrollmentGreetingEmail({
          to: enrollment.email,
          clientName: enrollment.clientName,
          planName: enrollment.planName,
          totalSessions: enrollment.totalSessions,
        }).catch((e) => console.error('[Email] Greeting error:', e.message));
      }
    }

    await enrollment.save();

    // Also sync to Customer collection
    try {
      await Customer.findOneAndUpdate(
        { phone: String(mobile).trim() },
        {
          $setOnInsert: {
            name: String(clientName).trim(),
            phone: String(mobile).trim(),
            email: String(email).trim(),
          },
        },
        { upsert: true, new: true }
      );
    } catch (_) {}

    res.status(200).json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/enrollments — manual create from Admin Panel
router.post('/', async (req, res) => {
  try {
    const {
      clientName,
      mobile,
      email = '',
      planName = '1 Session',
      totalSessions,
      totalAmount = 0,
      initialPaidAmount = 0,
      paymentMode = 'UPI',
      note = 'Initial Payment',
    } = req.body;

    if (!clientName || !mobile) {
      return res.status(400).json({ success: false, message: 'clientName and mobile are required' });
    }

    const sessionsCount = parseSessionsCount(planName, totalSessions);
    const paidAmt = Number(initialPaidAmount) || 0;

    const enrollment = await Enrollment.create({
      clientName: String(clientName).trim(),
      mobile: String(mobile).trim(),
      email: String(email).trim(),
      planName: String(planName).trim(),
      totalSessions: sessionsCount,
      totalAmount: Number(totalAmount) || paidAmt,
      payments: paidAmt > 0 ? [{ amount: paidAmt, mode: paymentMode, date: new Date(), note }] : [],
      source: 'Admin Panel',
    });

    res.status(201).json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/enrollments/:id — update sessions or add installment payment
router.put('/:id', async (req, res) => {
  try {
    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      return res.status(404).json({ success: false, message: 'Enrollment not found' });
    }

    const { sessions, addPayment, totalAmount, paidAmount, clientName, mobile, email, planName, totalSessions } = req.body;

    if (clientName !== undefined) enrollment.clientName = clientName;
    if (mobile !== undefined) enrollment.mobile = mobile;
    if (email !== undefined) enrollment.email = email;
    if (planName !== undefined) enrollment.planName = planName;
    if (totalSessions !== undefined) enrollment.totalSessions = Number(totalSessions);
    if (totalAmount !== undefined) enrollment.totalAmount = Number(totalAmount);
    if (paidAmount !== undefined) {
      enrollment.payments = Number(paidAmount) > 0
        ? [{ amount: Number(paidAmount), mode: 'Manual Edit', date: new Date(), note: 'Edited from Admin Panel' }]
        : [];
    }

    const prevSessions = (enrollment.sessions || []).map((s) => ({
      sessionNumber: s.sessionNumber,
      status: s.status,
      meetLink: s.meetLink,
      date: s.date,
    }));

    if (Array.isArray(sessions)) {
      enrollment.sessions = sessions;
    }

    if (addPayment && Number(addPayment.amount) > 0) {
      enrollment.payments.push({
        amount: Number(addPayment.amount),
        mode: addPayment.mode || 'UPI',
        date: addPayment.date ? new Date(addPayment.date) : new Date(),
        note: addPayment.note || 'Installment',
      });
    }

    await enrollment.save();

    // Send email for any session status/schedule change
    if (Array.isArray(sessions) && enrollment.email) {
      for (const s of enrollment.sessions) {
        const old = prevSessions.find((p) => p.sessionNumber === s.sessionNumber);
        const changed =
          !old ||
          old.status !== s.status ||
          old.meetLink !== s.meetLink ||
          old.date !== s.date ||
          old.time !== s.time;
        if (changed && s.status !== 'Pending') {
          if (enrollment.email) {
            sendSessionScheduledEmail({
              to: enrollment.email,
              clientName: enrollment.clientName,
              planName: enrollment.planName,
              session: s,
            })
              .then(() => console.log(`[Email] Session #${s.sessionNumber} (${s.status}) sent to ${enrollment.email}`))
              .catch((e) => console.error('[Email] Schedule error:', e.message));
          }

          if (s.therapistName) {
            Therapist.findOne({ name: new RegExp('^' + s.therapistName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') })
              .select('email name')
              .then((t) => {
                if (t && t.email) {
                  return sendTherapistSessionEmail({
                    to: t.email,
                    therapistName: t.name,
                    clientName: enrollment.clientName,
                    category: enrollment.category,
                    planName: enrollment.planName,
                    session: s,
                  });
                }
              })
              .catch((e) => console.error('[Email] Therapist notify error:', e.message));
          }
        }
      }
    }

    res.json({ success: true, data: enrollment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/enrollments/deduplicate — clean duplicate payments from repeated sheet syncs
router.post('/deduplicate', async (req, res) => {
  try {
    const all = await Enrollment.find({});
    let fixedCount = 0;
    for (const doc of all) {
      if (!doc.payments || doc.payments.length <= 1) continue;
      const seen = new Set();
      const uniquePayments = [];
      for (const p of doc.payments) {
        const key = `${p.amount}|${p.note || ''}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniquePayments.push(p);
        }
      }
      if (uniquePayments.length !== doc.payments.length) {
        doc.payments = uniquePayments;
        await doc.save();
        fixedCount++;
      }
    }
    res.json({ success: true, fixedCount });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/enrollments/:id
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Enrollment.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Enrollment not found' });
    }
    res.json({ success: true, message: 'Enrollment deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
