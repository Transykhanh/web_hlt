const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { ensureEnrollment } = require('../services/enrollmentService');

// POST /api/enrollments  { courseId }
// Chỉ dùng cho khóa MIỄN PHÍ. Khóa trả phí phải đi qua /api/orders.
exports.enrollFreeCourse = async (req, res) => {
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
    if (course.price > 0) {
      return res.status(400).json({
        message: 'Khóa học có phí, vui lòng thanh toán qua /api/orders.',
      });
    }

    const { enrollment, created } = await ensureEnrollment({ userId, courseId });

    res.status(created ? 201 : 200).json({
      message: created ? 'Đăng ký thành công.' : 'Bạn đã đăng ký khóa này rồi.',
      data: enrollment,
    });
  } catch (err) {
    console.error(err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

// GET /api/enrollments/me?courseId=... — kiểm tra trạng thái đăng ký
exports.getMyEnrollment = async (req, res) => {
  try {
    const userId = req.user._id;
    const { courseId } = req.query;
    if (!courseId) {
      return res.status(400).json({ message: 'Thiếu courseId.' });
    }
    const enrollment = await Enrollment.findOne({ userId, courseId }).lean();
    res.json({ data: enrollment || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/enrollments/me/all — danh sách khóa đã đăng ký
exports.getMyEnrollments = async (req, res) => {
  try {
    const userId = req.user._id;
    const enrollments = await Enrollment.find({ userId })
      .populate('courseId', 'title thumbnail slug price duration studentCount')
      .sort({ enrolledAt: -1 })
      .lean();
    res.json({ data: enrollments });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
