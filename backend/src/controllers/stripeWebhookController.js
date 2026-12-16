const Stripe = require('stripe');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { ensureEnrollment } = require('../services/enrollmentService');
const { sendPaymentReceipt } = require('../services/mailService');

function getStripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY is not configured.');
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

/**
 * POST /api/webhooks/stripe
 * Nhận sự kiện từ Stripe khi thanh toán hoàn tất
 */
exports.stripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    if (!process.env.STRIPE_WEBHOOK_SECRET) throw new Error('STRIPE_WEBHOOK_SECRET is not configured.');
    // Xác thực chữ ký webhook
    event = getStripeClient().webhooks.constructEvent(
      req.body,           // raw body (Buffer)
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('[Stripe Webhook] Xác thực thất bại:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Chỉ ghi nhận session đã thanh toán, không tin redirect từ trình duyệt.
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
    const session = event.data.object;
    const orderId = session.metadata?.orderId;

    if (!orderId) {
      console.log('[Stripe Webhook] Thiếu orderId trong metadata');
      return res.json({ received: true });
    }

    try {
      const order = await Order.findById(orderId);
      if (!order || order.paymentMethod !== 'stripe' || order.stripeSessionId !== session.id) {
        console.log('[Stripe Webhook] Không tìm thấy đơn:', orderId);
        return res.json({ received: true });
      }
      if (session.currency?.toLowerCase() !== 'vnd'
        || session.amount_total !== order.amount) {
        console.error('[Stripe Webhook] Session không khớp trạng thái/tiền tệ/số tiền:', session.id);
        return res.status(400).json({ message: 'Stripe session does not match order.' });
      }
      if (session.payment_status !== 'paid') return res.json({ received: true });

      const paidAt = session.created ? new Date(session.created * 1000) : new Date();
      await Order.updateOne({ _id: order._id, status: { $ne: 'paid' } }, {
        $set: { status: 'paid', paidAt, qrScanned: false, scannedAt: null },
      });

      // Upsert để webhook retry hoặc gửi trùng không tạo giao dịch thứ hai.
      await Payment.updateOne({ orderId: order._id }, {
        $set: {
          userId: order.userId,
          amount: order.amount,
          method: 'stripe',
          transactionCode: session.payment_intent || `STRIPE-${session.id}`,
          status: 'success',
          paidAt,
          failReason: null,
        },
        $setOnInsert: { orderId: order._id },
      }, { upsert: true, runValidators: true });

      // Tạo enrollment (user được vào học)
      await ensureEnrollment({
        userId: order.userId,
        courseId: order.courseId,
        orderId: order._id,
      });

      const existingPayment = await Payment.findOne({ orderId: order._id }).lean();
      if (existingPayment?.receiptEmailStatus !== 'sent') {
        const staleSendingBefore = new Date(Date.now() - 5 * 60 * 1000);
        const claimedPayment = await Payment.findOneAndUpdate({
          orderId: order._id,
          $or: [
            { receiptEmailStatus: { $in: ['pending', 'failed'] } },
            { receiptEmailStatus: { $exists: false } },
            { receiptEmailStatus: 'sending', receiptEmailAttemptedAt: { $lt: staleSendingBefore } },
          ],
        }, {
          $set: {
            receiptEmailStatus: 'sending',
            receiptEmailAttemptedAt: new Date(),
            receiptEmailError: null,
          },
        }, { new: true }).lean();

        if (!claimedPayment) {
          const latestPayment = await Payment.findOne({ orderId: order._id }).lean();
          if (latestPayment?.receiptEmailStatus !== 'sent') {
            throw new Error('Receipt email is already being delivered.');
          }
        } else {
          try {
            const [user, populatedOrder] = await Promise.all([
              User.findById(order.userId).lean(),
              Order.findById(order._id).populate('courseId', 'title').lean(),
            ]);
            await sendPaymentReceipt({ ...populatedOrder, paidAt }, user, claimedPayment);
            await Payment.updateOne({ orderId: order._id, receiptEmailStatus: 'sending' }, {
              $set: { receiptEmailStatus: 'sent', receiptEmailSentAt: new Date(), receiptEmailError: null },
            });
            console.log('[Stripe Webhook] Payment receipt email sent:', user.email);
          } catch (mailError) {
            await Payment.updateOne({ orderId: order._id, receiptEmailStatus: 'sending' }, {
              $set: {
                receiptEmailStatus: 'failed',
                receiptEmailError: String(mailError.message || 'Email delivery failed').slice(0, 500),
              },
            });
            throw mailError;
          }
        }
      }

      console.log('[Stripe Webhook] Đã xử lý thanh toán:', order.orderCode);
    } catch (err) {
      console.error('[Stripe Webhook] Lỗi xử lý đơn:', err);
      return res.status(500).json({ message: 'Không thể xử lý webhook Stripe.' });
    }
  }

  res.json({ received: true });
};
