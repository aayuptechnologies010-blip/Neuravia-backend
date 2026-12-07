const mongoose = require('mongoose');

const indexNowLogSchema = new mongoose.Schema(
  {
    urls: [{ type: String, required: true }],
    trigger: { type: String, default: 'manual' },
    status: { type: String, enum: ['success', 'failed', 'pending'], default: 'pending' },
    statusCode: { type: Number },
    responseMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('IndexNowLog', indexNowLogSchema);
