const Course = require('../models/Course');
const Order = require('../models/Order');
const Enrollment = require('../models/Enrollment');
const Payment = require('../models/Payment');
const { ensureEnrollment } = require('../services/enrollmentService');

const ORDER_TTL_MS = 10 * 60 * 1000; // 10 phút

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

    // Nếu có order pending cùng course → trả lại order đó (idempotent)
    let order = await Order.findOne({ userId, courseId, status: 'pending' });
    if (order) {
      if (order.expiresAt < new Date()) {
        order.status = 'expired';
        await order.save();
      } else {
        return res.json({ data: order, reused: true });
      }
    }

    // Tạo order mới
    order = await Order.create({
      userId,
      courseId,
      amount: course.price,
      paymentMethod: 'mock_qr',
      status: 'pending',
      expiresAt: new Date(Date.now() + ORDER_TTL_MS),
    });

    res.status(201).json({ data: order });
  } catch (err) {
    console.error(err);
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
      .populate('courseId', 'title thumbnail price slug')
      .lean();

    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn.' });
    if (order.userId.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Không có quyền truy cập đơn này.' });
    }

    // Nếu pending mà đã hết hạn → cập nhật luôn
    if (order.status === 'pending' && order.expiresAt < new Date()) {
      await Order.updateOne({ _id: id }, { status: 'expired' });
      order.status = 'expired';
    }

    res.json({ data: order });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/orders/:id/pay — xác nhận thanh toán (mock)
exports.payOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn.' });
    if (order.userId.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Không có quyền.' });
    }
    if (order.status === 'paid') {
      return res.status(400).json({ message: 'Đơn đã thanh toán.' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ message: `Đơn đã ${order.status}, không thể thanh toán.` });
    }
    if (order.expiresAt < new Date()) {
      order.status = 'expired';
      await order.save();
      return res.status(400).json({ message: 'Đơn đã hết hạn.' });
    }

    // 1) Tạo payment
    const transactionCode = `MOCK-TXN-${Date.now()}`;
    await Payment.create({
      orderId: order._id,
      userId,
      amount: order.amount,
      method: 'mock_qr',
      transactionCode,
      status: 'success',
      paidAt: new Date(),
    });

    // 2) Cập nhật order
    order.status = 'paid';
    order.paidAt = new Date();
    order.qrScanned = true;
    order.scannedAt = new Date();
    await order.save();

    // 3) Tạo enrollment
    const { enrollment } = await ensureEnrollment({
      userId,
      courseId: order.courseId,
      orderId: order._id,
    });

    res.json({
      message: 'Thanh toán thành công.',
      data: { order, enrollment },
    });
  } catch (err) {
    console.error(err);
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
    order.status = 'cancelled';
    await order.save();

    // Ghi payment failed để lưu vết
    await Payment.create({
      orderId: order._id,
      userId,
      amount: order.amount,
      method: 'mock_qr',
      transactionCode: `MOCK-TXN-${Date.now()}`,
      status: 'failed',
      failReason: 'Người dùng hủy thao tác mô phỏng thanh toán',
    });

    res.json({ message: 'Đã huỷ đơn.', data: order });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
