const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');

/**
 * Đảm bảo user đã đăng ký khóa học.
 * - Nếu đã có enrollment active/completed → trả về luôn (idempotent).
 * - Nếu chưa có → tạo mới.
 * - Nếu có enrollment cancelled → kích hoạt lại.
 */
async function ensureEnrollment({ userId, courseId, orderId = null }) {
  // Kiểm tra course tồn tại + published
  const course = await Course.findOne({
    _id: courseId,
    status: 'published',
    isDeleted: false,
  }).lean();
  if (!course) {
    const err = new Error('Khóa học không tồn tại hoặc chưa được xuất bản.');
    err.statusCode = 404;
    throw err;
  }

  let enrollment = await Enrollment.findOne({ userId, courseId });

  if (enrollment && enrollment.status !== 'cancelled') {
    // Đã đăng ký → không làm gì
    return { enrollment, course, created: false };
  }

  if (enrollment && enrollment.status === 'cancelled') {
    // Kích hoạt lại
    enrollment.status = 'active';
    enrollment.enrolledAt = new Date();
    enrollment.completedAt = null;
    if (orderId) enrollment.orderId = orderId;
    await enrollment.save();
    await Course.updateOne({ _id: courseId }, { $inc: { studentCount: 1 } });
    return { enrollment, course, created: true };
  }

  // Tạo mới
  try {
    enrollment = await Enrollment.create({
      userId,
      courseId,
      orderId,
      status: 'active',
      enrolledAt: new Date(),
    });
  } catch (err) {
    // A concurrent request may have created the unique enrollment first.
    if (err.code === 11000) {
      const existing = await Enrollment.findOne({ userId, courseId });
      if (existing && existing.status !== 'cancelled') {
        return { enrollment: existing, course, created: false };
      }
    }
    throw err;
  }

  // Tăng studentCount của course
  await Course.updateOne({ _id: courseId }, { $inc: { studentCount: 1 } });

  return { enrollment, course, created: true };
}

module.exports = { ensureEnrollment };
