const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Lesson = require('../models/Lesson');
const Chapter = require('../models/Chapter');
const LessonProgress = require('../models/LessonProgress');
const mongoose = require('mongoose');
const Order = require('../models/Order');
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

// DELETE /api/enrollments/:courseId — hủy đăng ký khóa miễn phí của chính học viên
exports.cancelFreeEnrollment = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.isValidObjectId(courseId)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });
    const course = await Course.findOne({ _id: courseId, isDeleted: false }).select('price').lean();
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học.' });
    if (course.price > 0) return res.status(400).json({ message: 'Chỉ có thể hủy đăng ký khóa học miễn phí.' });
    const currentEnrollment = await Enrollment.findOne({ userId: req.user._id, courseId, status: { $in: ['active', 'completed'] } }).select('orderId').lean();
    if (!currentEnrollment) return res.status(404).json({ message: 'Không tìm thấy lượt đăng ký đang hoạt động.' });
    if (currentEnrollment.orderId && await Order.exists({ _id: currentEnrollment.orderId, status: 'paid' })) {
      return res.status(400).json({ message: 'Không thể hủy enrollment được tạo từ đơn hàng đã thanh toán.' });
    }
    const enrollment = await Enrollment.findOneAndUpdate(
      { userId: req.user._id, courseId, status: { $in: ['active', 'completed'] } },
      { $set: { status: 'cancelled', completedAt: null } },
      { new: true, runValidators: true },
    );
    if (!enrollment) return res.status(404).json({ message: 'Không tìm thấy lượt đăng ký đang hoạt động.' });
    await Course.updateOne({ _id: courseId, studentCount: { $gt: 0 } }, { $inc: { studentCount: -1 } });
    return res.json({ message: 'Đã hủy đăng ký khóa học miễn phí.', data: enrollment });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Không thể hủy đăng ký khóa học.' });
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
      .populate({ path: 'courseId', select: 'title thumbnail slug price duration studentCount level categoryId instructorId', populate: { path: 'instructorId', select: 'fullName avatar' } })
      .sort({ enrolledAt: -1 })
      .lean();
    const courseIds = enrollments.map((item) => item.courseId?._id).filter(Boolean);
    const [chapters, lessons, progresses] = await Promise.all([
      Chapter.find({ courseId: { $in: courseIds } }).select('_id courseId order createdAt').sort({ order: 1, createdAt: 1 }).lean(),
      Lesson.find({ courseId: { $in: courseIds }, isHidden: { $ne: true } }).select('_id courseId chapterId title order createdAt').lean(),
      LessonProgress.find({ userId, courseId: { $in: courseIds } }).select('courseId lessonId completed lastViewedAt').lean(),
    ]);
    const chapterOrder = new Map(chapters.map((chapter) => [chapter._id.toString(), chapter.order || 0]));
    const lessonsByCourse = new Map();
    lessons.forEach((lesson) => {
      const key = lesson.courseId.toString();
      if (!lessonsByCourse.has(key)) lessonsByCourse.set(key, []);
      lessonsByCourse.get(key).push(lesson);
    });
    lessonsByCourse.forEach((items) => items.sort((a, b) => (chapterOrder.get(a.chapterId.toString()) || 0) - (chapterOrder.get(b.chapterId.toString()) || 0) || a.order - b.order || new Date(a.createdAt) - new Date(b.createdAt)));
    const progressByCourse = new Map();
    progresses.forEach((item) => {
      const key = item.courseId.toString();
      if (!progressByCourse.has(key)) progressByCourse.set(key, new Map());
      progressByCourse.get(key).set(item.lessonId.toString(), item);
    });
    const data = enrollments.filter((item) => item.courseId).map((enrollment) => {
      const courseId = enrollment.courseId._id.toString();
      const courseLessons = lessonsByCourse.get(courseId) || [];
      const progressMap = progressByCourse.get(courseId) || new Map();
      const completed = courseLessons.filter((lesson) => progressMap.get(lesson._id.toString())?.completed).length;
      const total = courseLessons.length;
      const percent = total ? Math.round(completed / total * 100) : 0;
      const viewed = courseLessons.filter((lesson) => progressMap.get(lesson._id.toString())?.lastViewedAt).sort((a, b) => new Date(progressMap.get(b._id.toString()).lastViewedAt) - new Date(progressMap.get(a._id.toString()).lastViewedAt))[0];
      const nextLesson = courseLessons.find((lesson) => !progressMap.get(lesson._id.toString())?.completed) || null;
      const lastLesson = viewed || nextLesson || courseLessons[0] || null;
      const instructor = enrollment.courseId.instructorId || null;
      delete enrollment.courseId.instructorId;
      return {
        ...enrollment,
        courseId: enrollment.courseId,
        instructor,
        status: enrollment.status === 'cancelled' ? 'cancelled' : enrollment.status === 'completed' || Boolean(enrollment.completedAt) || (total > 0 && completed === total) ? 'completed' : 'active',
        progress: { completed, total, percent },
        lastLessonId: lastLesson?._id || null,
        lastViewedAt: viewed ? progressMap.get(viewed._id.toString())?.lastViewedAt : null,
        nextLesson: nextLesson ? { _id: nextLesson._id, title: nextLesson.title, order: nextLesson.order } : null,
      };
    });
    const counted = data.filter((item) => item.status !== 'cancelled');
    const totalCompletedLessons = counted.reduce((sum, item) => sum + item.progress.completed, 0);
    const totalLessons = counted.reduce((sum, item) => sum + item.progress.total, 0);
    const stats = {
      totalCourses: counted.length,
      completedCourses: counted.filter((item) => item.status === 'completed').length,
      inProgressCourses: counted.filter((item) => item.status === 'active' && item.progress.completed > 0).length,
      totalCompletedLessons,
      totalLessons,
      overallPercent: totalLessons ? Math.round(totalCompletedLessons / totalLessons * 100) : 0,
    };
    return res.json({ data, stats });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};
