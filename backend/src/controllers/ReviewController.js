const mongoose = require('mongoose');
const Review = require('../models/Review');
const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');

const isValidId = (value) => mongoose.isValidObjectId(value);

exports.getCourseReviews = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!isValidId(courseId)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const filter = { courseId, status: 'visible' };
    const [reviews, total, aggregates] = await Promise.all([
      Review.find(filter)
        .populate('userId', 'fullName avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
      Review.aggregate([
        { $match: { courseId: new mongoose.Types.ObjectId(courseId), status: 'visible' } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);

    res.json({
      data: reviews,
      summary: {
        averageRating: aggregates[0] ? Math.round(aggregates[0].average * 10) / 10 : 0,
        totalReviews: total,
      },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('[Reviews] Could not load course reviews:', error.message);
    res.status(500).json({ message: 'Không thể tải đánh giá khóa học.' });
  }
};

exports.getMyCourseReview = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!isValidId(courseId)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });

    const [enrollment, review] = await Promise.all([
      Enrollment.findOne({
        userId: req.user._id,
        courseId,
        status: { $in: ['active', 'completed'] },
      }).lean(),
      Review.findOne({ userId: req.user._id, courseId }).lean(),
    ]);
    res.json({ data: { canReview: Boolean(enrollment), review: review || null } });
  } catch (error) {
    console.error('[Reviews] Could not load user review:', error.message);
    res.status(500).json({ message: 'Không thể tải đánh giá của bạn.' });
  }
};

exports.createOrUpdateReview = async (req, res) => {
  try {
    const { courseId } = req.body;
    const rating = Number(req.body.rating);
    const comment = req.body.comment === undefined ? '' : req.body.comment;

    if (!isValidId(courseId)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Đánh giá phải từ 1 đến 5 sao.' });
    }
    if (typeof comment !== 'string') return res.status(400).json({ message: 'Nhận xét không hợp lệ.' });
    const normalizedComment = comment.trim();
    if (normalizedComment.length > 1000) {
      return res.status(400).json({ message: 'Nhận xét không được dài quá 1000 ký tự.' });
    }

    const [course, enrollment] = await Promise.all([
      Course.findOne({ _id: courseId, status: 'published', isDeleted: false }).select('_id').lean(),
      Enrollment.findOne({
        userId: req.user._id,
        courseId,
        status: { $in: ['active', 'completed'] },
      }).select('_id').lean(),
    ]);
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học.' });
    if (!enrollment) return res.status(403).json({ message: 'Bạn cần đăng ký khóa học trước khi đánh giá.' });

    const review = await Review.findOneAndUpdate(
      { userId: req.user._id, courseId },
      {
        $set: { rating, comment: normalizedComment, status: 'visible' },
        $setOnInsert: { userId: req.user._id, courseId },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    ).populate('userId', 'fullName avatar');

    res.json({ message: 'Đã lưu đánh giá.', data: review });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Đánh giá này vừa được tạo ở nơi khác. Hãy tải lại trang.' });
    console.error('[Reviews] Could not save review:', error.message);
    res.status(500).json({ message: 'Không thể lưu đánh giá.' });
  }
};

exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ userId: req.user._id })
      .populate('courseId', 'title thumbnail slug')
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ data: reviews });
  } catch (error) {
    console.error('[Reviews] Could not load user reviews:', error.message);
    res.status(500).json({ message: 'Không thể tải đánh giá của bạn.' });
  }
};

exports.deleteMyReview = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'ID đánh giá không hợp lệ.' });
    const review = await Review.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, status: 'visible' },
      { $set: { status: 'hidden' } },
      { new: true }
    );
    if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá đang hiển thị của bạn.' });
    res.json({ message: 'Đã xóa đánh giá.', data: review });
  } catch (error) {
    console.error('[Reviews] Could not delete review:', error.message);
    res.status(500).json({ message: 'Không thể xóa đánh giá.' });
  }
};

exports.setReviewStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'ID đánh giá không hợp lệ.' });
    if (!['visible', 'hidden'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái đánh giá không hợp lệ.' });
    }
    const review = await Review.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true });
    if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá.' });
    res.json({ message: status === 'hidden' ? 'Đã ẩn đánh giá.' : 'Đã hiển thị đánh giá.', data: review });
  } catch (error) {
    console.error('[Reviews] Could not moderate review:', error.message);
    res.status(500).json({ message: 'Không thể cập nhật trạng thái đánh giá.' });
  }
};
