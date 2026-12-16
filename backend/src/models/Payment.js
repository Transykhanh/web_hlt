const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    method: { type: String, default: 'stripe' },
    transactionCode: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['success', 'failed'],
      required: true,
    },
    paidAt: { type: Date, default: null },
    failReason: { type: String, default: null },
    receiptEmailStatus: {
      type: String,
      enum: ['pending', 'sending', 'sent', 'failed'],
      default: 'pending',
    },
    receiptEmailSentAt: { type: Date, default: null },
    receiptEmailAttemptedAt: { type: Date, default: null },
    receiptEmailError: { type: String, default: null, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
