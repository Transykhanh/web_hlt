const mongoose = require('mongoose');
const Course = require('../models/Course');
const Chapter = require('../models/Chapter');
const Lesson = require('../models/Lesson');
const Review = require('../models/Review');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const Quiz = require('../models/Quiz');
require('../models/Category'); // đăng ký model để populate hoạt động
require('../models/User'); // đăng ký model User để populate instructor
const { getProfilesByUserIds, attachProfileToCourse } = require('../services/instructorService');

// GET /api/courses?keyword=&categoryId=&level=&free=&page=&limit=
exports.getCourses = async (req, res) => {
  try {
    const { keyword, categoryId, level, free } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 9, 50);

    // Luôn chỉ lấy khóa đã xuất bản và chưa bị xóa mềm
    const filter = { status: 'published', isDeleted: false };

    if (keyword) {
      // Escape ký tự đặc biệt để tránh lỗi/regex injection
      const safe = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: safe, $options: 'i' };
    }
    if (categoryId) {
      if (!mongoose.isValidObjectId(categoryId)) {
        return res.status(400).json({ message: 'categoryId không hợp lệ' });
      }
      filter.categoryId = categoryId;
    }
    if (['beginner', 'intermediate', 'advanced'].includes(level)) {
      filter.level = level;
    }
    if (free === 'true') filter.price = 0;
    if (free === 'false') filter.price = { $gt: 0 };

    const [courses, total] = await Promise.all([
      Course.find(filter)
        .select('title slug thumbnail price level duration studentCount categoryId instructorId')
        .populate('categoryId', 'name')
        .populate('instructorId', 'fullName email avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Course.countDocuments(filter)
    ]);

    const profilesMap = await getProfilesByUserIds(courses.map((course) => course.instructorId?._id));
    const coursesWithInstructor = courses.map((course) => attachProfileToCourse(course, profilesMap));

    res.json({
      data: coursesWithInstructor,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// GET /api/courses/:id
exports.getCourseById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'ID khóa học không hợp lệ' });
    }

    const course = await Course.findOne({
      _id: req.params.id,
      status: 'published',
      isDeleted: false,
    })
      .populate('categoryId', 'name description')
      .populate('instructorId', 'fullName email avatar isInstructor')
      .select(
        'title slug description thumbnail categoryId instructorId price level duration learningOutcomes requirements studentCount createdAt updatedAt'
      )
      .lean();

    if (!course) {
      return res.status(404).json({ message: 'Không tìm thấy khóa học' });
    }

    // 1. Lấy danh sách chương kèm bài học (sắp xếp theo order)
    const approvalFilter = { $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] };
    const chapters = await Chapter.find({ courseId: course._id, ...approvalFilter })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const chapterIds = chapters.map((ch) => ch._id);
    const lessons = await Lesson.find({ chapterId: { $in: chapterIds }, courseId: course._id, isHidden: { $ne: true }, ...approvalFilter })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    // Gom bài học theo chapterId
    const lessonsByChapter = {};
    lessons.forEach((lesson) => {
      const cid = lesson.chapterId.toString();
      if (!lessonsByChapter[cid]) lessonsByChapter[cid] = [];
      lessonsByChapter[cid].push(lesson);
    });

    const chaptersWithLessons = chapters.map((chapter) => ({
      ...chapter,
      lessons: lessonsByChapter[chapter._id.toString()] || [],
    }));

    // 2. Lấy đánh giá của khóa học
    const reviews = await Review.find({ courseId: course._id, status: 'visible' })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('userId', 'fullName avatar')
      .lean();

    const allReviews = await Review.find({ courseId: course._id, status: 'visible' }).lean();
    const totalReviews = allReviews.length;
    const averageRating =
      totalReviews > 0
        ? (allReviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1)
        : 0;

    const ratingDistribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    allReviews.forEach((r) => {
      ratingDistribution[r.rating] = (ratingDistribution[r.rating] || 0) + 1;
    });

    // 3. Lấy quiz của khóa học
    const quiz = await Quiz.findOne({ courseId: course._id })
      .select('title description passScore timeLimit maxAttempts')
      .lean();

    // 4. Kiểm tra trạng thái đăng ký của user hiện tại (nếu có auth)
    let enrollmentInfo = null;
    let myReview = null;
    let canReview = false;
    if (req.user) {
      const [enrollment, userReview] = await Promise.all([
        Enrollment.findOne({ userId: req.user._id, courseId: course._id }).lean(),
        Review.findOne({ userId: req.user._id, courseId: course._id }).lean(),
      ]);
      myReview = userReview;
      canReview = ['active', 'completed'].includes(enrollment?.status);

      if (enrollment) {
        const totalLessons = await Lesson.countDocuments({ courseId: course._id });
        const completedLessons = await LessonProgress.countDocuments({
          userId: req.user._id,
          courseId: course._id,
          completed: true,
        });

        enrollmentInfo = {
          isEnrolled: ['active', 'completed'].includes(enrollment.status),
          status: enrollment.status,
          completedAt: enrollment.completedAt,
          progress: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
          completedLessons,
          totalLessons,
        };
      } else {
        enrollmentInfo = { isEnrolled: false };
      }
    }

    const instructorProfile = course.instructorId
      ? (await getProfilesByUserIds([course.instructorId._id]))[course.instructorId._id.toString()]
      : null;

    return res.json({
      data: {
        ...course,
        instructor: course.instructorId
          ? {
              _id: course.instructorId._id,
              fullName: course.instructorId.fullName,
              email: course.instructorId.email,
              avatar: course.instructorId.avatar || instructorProfile?.avatar || '',
              bio: instructorProfile?.bio || '',
              isInstructor: course.instructorId.isInstructor,
            }
          : null,
        chapters: chaptersWithLessons,
        reviews: {
          averageRating: Number(averageRating),
          totalReviews,
          ratingDistribution,
          recentReviews: reviews.map((r) => ({
            _id: r._id,
            user: {
              _id: r.userId._id,
              fullName: r.userId.fullName,
              avatar: r.userId.avatar,
            },
            rating: r.rating,
            comment: r.comment,
            createdAt: r.createdAt,
          })),
        },
        quiz: quiz
          ? {
              _id: quiz._id,
              title: quiz.title,
              description: quiz.description,
              passScore: quiz.passScore,
              timeLimit: quiz.timeLimit,
              maxAttempts: quiz.maxAttempts,
            }
          : null,
        enrollment: enrollmentInfo,
        myReview,
        canReview,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ userId: req.user._id })
      .populate('courseId', 'title thumbnail')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ data: reviews });
  } catch (error) {
    res.status(500).json({ message: 'Không thể tải đánh giá của bạn.' });
  }
};
