const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    method: { type: String, default: 'mock_qr' },
    transactionCode: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['success', 'failed'],
      required: true,
    },
    paidAt: { type: Date, default: null },
    failReason: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);