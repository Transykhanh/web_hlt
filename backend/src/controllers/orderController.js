const Course = require('../models/Course');
const Order = require('../models/Order');
const Enrollment = require('../models/Enrollment');
const Payment = require('../models/Payment');
const { ensureEnrollment } = require('../services/enrollmentService');
const Stripe = require('stripe');

const STRIPE_TTL_SECONDS = 31 * 60;

function getStripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) {
    const err = new Error('Chưa cấu hình STRIPE_SECRET_KEY.');
    err.statusCode = 503;
    throw err;
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

async function createStripeCheckoutSession(order, course) {
  const stripe = getStripeClient();
  const appUrl = process.env.APP_URL || process.env.FRONTEND_URL;
  if (!appUrl) {
    const err = new Error('Chưa cấu hình APP_URL hoặc FRONTEND_URL.');
    err.statusCode = 503;
    throw err;
  }
  if (!Number.isSafeInteger(order.amount) || order.amount <= 0) {
    const err = new Error('Số tiền khóa học không hợp lệ cho thanh toán Stripe.');
    err.statusCode = 400;
    throw err;
  }

  const expiresAt = Math.ceil(Date.now() / 1000) + STRIPE_TTL_SECONDS;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    expires_at: expiresAt,
    line_items: [{
      price_data: {
        currency: 'vnd',
        product_data: {
          name: course.title,
          description: course.description?.slice(0, 200) || undefined,
        },
        unit_amount: order.amount,
      },
      quantity: 1,
    }],
    metadata: { orderId: order._id.toString() },
    success_url: `${appUrl.replace(/\/$/, '')}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl.replace(/\/$/, '')}/courses/${course._id}?payment=cancelled`,
  });

  order.stripeSessionId = session.id;
  order.expiresAt = new Date(expiresAt * 1000);
  await order.save();
  return session;
}

async function getOrCreateStripeSession(order, course) {
  const stripe = getStripeClient();
  if (order.stripeSessionId) {
    const current = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
    if (current.status === 'open' && current.url) return current;
    if (current.status === 'complete') return current;
  }
  return createStripeCheckoutSession(order, course);
}

async function recordSuccessfulPayment({ order, method, paidAt }) {
  try {
    await Payment.updateOne({ orderId: order._id }, {
      $set: {
        userId: order.userId,
        amount: order.amount,
        method,
        transactionCode: `${method.toUpperCase()}-${order._id}`,
        status: 'success',
        paidAt,
        failReason: null,
      },
      $setOnInsert: { orderId: order._id },
    }, { upsert: true, runValidators: true });
  } catch (err) {
    if (err.code !== 11000) throw err;
    const payment = await Payment.findOne({ orderId: order._id });
    if (!payment) throw err;
  }
}

// GET /api/orders/me — lịch sử đơn hàng của người dùng hiện tại
exports.getMyOrders = async (req, res) => {
  try {
    const userId = req.user._id;
    const { status, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
    await Order.updateMany(
      { userId, status: 'pending', expiresAt: { $lte: new Date() } },
      { $set: { status: 'expired' } }
    );
    const filter = { userId };

    if (status && status !== 'all') {
      filter.status = status === 'cancelled' ? { $in: ['cancelled', 'expired'] } : status;
    }

    const [orders, total, all, paid, pending, cancelled] = await Promise.all([
      Order.find(filter)
        .populate('courseId', 'title thumbnail slug')
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Order.countDocuments(filter),
      Order.countDocuments({ userId }),
      Order.countDocuments({ userId, status: 'paid' }),
      Order.countDocuments({ userId, status: 'pending' }),
      Order.countDocuments({ userId, status: { $in: ['cancelled', 'expired'] } }),
    ]);

    const paidIds = orders.filter((order) => order.status === 'paid').map((order) => order._id);
    const payments = paidIds.length
      ? await Payment.find({ orderId: { $in: paidIds }, status: 'success' })
        .select('orderId transactionCode paidAt').lean()
      : [];
    const paymentByOrder = new Map(payments.map((payment) => [payment.orderId.toString(), payment]));

    res.json({
      data: orders.map((order) => ({ ...order, payment: paymentByOrder.get(order._id.toString()) || null })),
      counts: { all, paid, pending, cancelled },
      pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/orders  { courseId }
exports.createOrder = async (req, res) => {
  try {
    const userId = req.user._id;
    const { courseId } = req.body;
    if (req.body.paymentMethod && req.body.paymentMethod !== 'stripe') {
      return res.status(400).json({ message: 'Hệ thống chỉ hỗ trợ thanh toán qua Stripe.' });
    }
    const paymentMethod = 'stripe';
    if (!courseId) {
      return res.status(400).json({ message: 'Thiếu courseId.' });
    }

    const course = await Course.findOne({
      _id: courseId,
      status: 'published',
      isDeleted: false,
    }).lean();

    if (!course) {
      return res.status(404).json({ message: 'Khóa học không tồn tại.' });
    }
    if (course.price === 0) {
      return res.status(400).json({
        message: 'Khóa học miễn phí, dùng /api/enrollments.',
      });
    }

    // Đã đăng ký rồi → trả về enrollment luôn
    const existingEnrollment = await Enrollment.findOne({
      userId,
      courseId,
      status: { $in: ['active', 'completed'] },
    });
    if (existingEnrollment) {
      return res.status(400).json({
        message: 'Bạn đã đăng ký khóa học này.',
        enrollment: existingEnrollment,
      });
    }

    // Reuse đơn pending và giữ phương thức thanh toán người dùng chọn.
    let order = await Order.findOne({ userId, courseId, status: 'pending' });
    if (order) {
      if (order.expiresAt < new Date()) {
        if (order.paymentMethod === 'stripe' && order.stripeSessionId) {
          const stripe = getStripeClient();
          const oldSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
          if (oldSession.status === 'complete' && oldSession.payment_status === 'paid') {
            return res.json({ data: { ...order.toObject(), checkoutUrl: null }, reused: true });
          }
        }
        order.status = 'expired';
        await order.save();
      } else {
        if (order.paymentMethod !== paymentMethod) {
          if (order.paymentMethod === 'stripe' && order.stripeSessionId) {
            const stripe = getStripeClient();
            const oldSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
            if (oldSession.status !== 'open') {
              return res.json({
                data: { ...order.toObject(), checkoutUrl: oldSession.url || null },
                reused: true,
              });
            }
            if (oldSession.status === 'open') await stripe.checkout.sessions.expire(oldSession.id);
          }
          order.paymentMethod = paymentMethod;
          order.stripeSessionId = null;
          await order.save();
        }
        if (paymentMethod === 'stripe') {
          const session = await getOrCreateStripeSession(order, course);
          return res.json({ data: { ...order.toObject(), checkoutUrl: session.url }, reused: true });
        }
        return res.json({ data: order, reused: true });
      }
    }

    // Tạo order mới
    order = await Order.create({
      userId,
      courseId,
      amount: course.price,
      paymentMethod,
      status: 'pending',
      expiresAt: new Date(Date.now() + STRIPE_TTL_SECONDS * 1000),
    });

    if (paymentMethod === 'stripe') {
      const session = await createStripeCheckoutSession(order, course);
      return res.status(201).json({ data: { ...order.toObject(), checkoutUrl: session.url } });
    }
    res.status(201).json({ data: order });
  } catch (err) {
    console.error(err);
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    if (err.code === 11000) {
      return res.status(409).json({
        message: 'Đã có đơn đang chờ thanh toán cho khóa này.',
      });
    }
    res.status(500).json({ message: err.message });
  }
};

// GET /api/orders/:id — xem chi tiết đơn (chỉ chủ đơn)
exports.getOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const order = await Order.findById(id)
      .populate('courseId', 'title description thumbnail price slug');

    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn.' });
    if (order.userId.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Không có quyền truy cập đơn này.' });
    }

    if (order.status === 'pending' && order.paymentMethod === 'mock_qr' && order.expiresAt > new Date()) {
      order.paymentMethod = 'stripe';
      order.expiresAt = new Date(Date.now() + STRIPE_TTL_SECONDS * 1000);
      await order.save();
    }

    if (order.status === 'pending' && order.paymentMethod === 'stripe') {
      if (order.expiresAt < new Date()) {
        if (order.stripeSessionId) {
          const session = await getStripeClient().checkout.sessions.retrieve(order.stripeSessionId);
          if (session.status === 'complete' && session.payment_status === 'paid') {
            return res.json({ data: { ...order.toObject(), checkoutUrl: null } });
          }
        }
        order.status = 'expired';
        await order.save();
        return res.json({ data: order.toObject() });
      }
      const session = await getOrCreateStripeSession(order, order.courseId);
      if (session.status === 'complete') {
        return res.json({ data: { ...order.toObject(), checkoutUrl: null } });
      }
      return res.json({ data: { ...order.toObject(), checkoutUrl: session.url } });
    }

    // Pending mock order also expires at its server-side deadline.
    if (order.status === 'pending' && order.expiresAt < new Date()) {
      await Order.updateOne({ _id: id, status: 'pending' }, { $set: { status: 'expired' } });
      order.status = 'expired';
    }

    res.json({ data: order.toObject() });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

// GET /api/orders/by-session/:sessionId — session Stripe thuộc về người dùng hiện tại
exports.getOrderBySession = async (req, res) => {
  try {
    const order = await Order.findOne({ stripeSessionId: req.params.sessionId, userId: req.user._id })
      .populate('courseId', 'title thumbnail slug')
      .lean();
    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn thanh toán.' });
    const payment = await Payment.findOne({ orderId: order._id })
      .select('receiptEmailStatus receiptEmailSentAt')
      .lean();
    res.json({ data: { ...order, payment } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/orders/:id/cancel — huỷ đơn pending
exports.cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn.' });
    if (order.userId.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Không có quyền.' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ message: `Đơn đã ${order.status}.` });
    }
    if (order.expiresAt <= new Date()) {
      order.status = 'expired';
      await order.save();
      return res.status(400).json({ message: 'Đơn đã hết hạn.' });
    }
    if (order.paymentMethod === 'stripe' && order.stripeSessionId) {
      try {
        const stripe = getStripeClient();
        const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
        if (session.status === 'open') await stripe.checkout.sessions.expire(session.id);
      } catch (err) {
        console.error('[Stripe] Không thể đóng checkout session khi hủy đơn:', err.message);
      }
    }
    const cancelledOrder = await Order.findOneAndUpdate(
      { _id: order._id, userId, status: 'pending', expiresAt: { $gt: new Date() } },
      { $set: { status: 'cancelled' } },
      { new: true }
    );
    if (!cancelledOrder) {
      const latest = await Order.findById(order._id).select('status');
      return res.status(409).json({ message: `Đơn đã ${latest?.status || 'thay đổi'}, vui lòng tải lại.` });
    }

    // Ghi payment failed để lưu vết
    await Payment.create({
      orderId: order._id,
      userId,
      amount: order.amount,
      method: order.paymentMethod,
      transactionCode: `${order.paymentMethod.toUpperCase()}-CANCEL-${Date.now()}`,
      status: 'failed',
      failReason: 'Người dùng đã hủy đơn hàng.',
    });

    res.json({ message: 'Đã huỷ đơn.', data: cancelledOrder });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
