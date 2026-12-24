const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    default: 'Admin'
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    default: 'superadmin'
  },
  allowedPages: {
    type: [String],
    default: []
  },
  plainPassword: {
    type: String,
    default: ''
  },
  canChangePassword: {
    type: Boolean,
    default: true
  },
  loginCount: {
    type: Number,
    default: 0
  },
  lastLoginAt: {
    type: Date,
    default: null
  },
  lastActiveAt: {
    type: Date,
    default: null
  },
  totalActiveMinutes: {
    type: Number,
    default: 0
  },
  avatar: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    default: '+91 98765 43210'
  },
  title: {
    type: String,
    default: 'Lead Administrator & Care Director'
  },
  bio: {
    type: String,
    default: 'Dedicated to upholding clinical excellence, confidential counselling operations, and seamless care journeys across Neuravia.'
  }
}, { timestamps: true });

adminSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

adminSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('Admin', adminSchema);
