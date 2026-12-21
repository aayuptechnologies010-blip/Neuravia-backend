const mongoose = require('mongoose');

const paymentEntrySchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    mode: { type: String, default: 'UPI', trim: true },
    date: { type: Date, default: Date.now },
    note: { type: String, default: '', trim: true },
  },
  { _id: true }
);

const sessionEntrySchema = new mongoose.Schema(
  {
    sessionNumber: { type: Number, required: true },
    date: { type: String, default: '', trim: true },
    time: { type: String, default: '', trim: true },
    therapistName: { type: String, default: '', trim: true },
    meetLink: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Scheduled', 'Completed', 'Cancelled'],
      default: 'Pending',
    },
    notes: { type: String, default: '', trim: true },
  },
  { _id: true }
);

const enrollmentSchema = new mongoose.Schema(
  {
    clientName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true, index: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    age: { type: String, default: '', trim: true },
    gender: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    otherCategory: { type: String, default: '', trim: true },
    paymentScreenshot: { type: String, default: '', trim: true },
    submittedAt: { type: String, default: '', trim: true },
    planName: { type: String, required: true, trim: true },
    totalSessions: { type: Number, required: true, min: 1, default: 1 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    remainingAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Partial', 'Pending'],
      default: 'Pending',
    },
    payments: [paymentEntrySchema],
    sessions: [sessionEntrySchema],
    source: { type: String, default: 'Manual', trim: true },
  },
  { timestamps: true }
);

enrollmentSchema.pre('save', function () {
  const paid = (this.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  this.paidAmount = paid;
  const total = Number(this.totalAmount) || 0;
  this.remainingAmount = Math.max(0, total - paid);

  if (total > 0 && paid >= total) {
    this.paymentStatus = 'Paid';
  } else if (paid > 0) {
    this.paymentStatus = 'Partial';
  } else {
    this.paymentStatus = 'Pending';
  }

  if (!this.sessions) this.sessions = [];
  if (this.sessions.length < this.totalSessions) {
    for (let i = this.sessions.length + 1; i <= this.totalSessions; i++) {
      this.sessions.push({
        sessionNumber: i,
        date: '',
        time: '',
        therapistName: '',
        status: 'Pending',
        notes: '',
      });
    }
  }
});

module.exports = mongoose.model('Enrollment', enrollmentSchema);
