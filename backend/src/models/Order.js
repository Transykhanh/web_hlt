const mongoose = require('mongoose');
const crypto = require('crypto');

const orderSchema = new mongoose.Schema(
  {
    orderCode: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    amount: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['mock_qr', 'stripe'], default: 'stripe' },
    stripeSessionId: { type: String, default: null, index: true },
    qrToken: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['pending', 'paid', 'expired', 'cancelled'],
      default: 'pending',
    },
    expiresAt: { type: Date, required: true },
    paidAt: { type: Date, default: null },
    qrScanned: { type: Boolean, default: false },
    scannedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Sinh orderCode tự động
orderSchema.pre('validate', function () {
  if (!this.orderCode) {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const rand = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    this.orderCode = `ORD-${ymd}-${rand}`;
  }
  if (!this.qrToken) {
    this.qrToken = crypto.randomBytes(24).toString('hex');
  }
});

// unique pending order per user+course
orderSchema.index(
  { userId: 1, courseId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

module.exports = mongoose.model('Order', orderSchema);
