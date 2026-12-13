const Course = require('../models/Course');
const Category = require('../models/Category');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const Review = require('../models/Review');
const { getProfilesByUserIds, attachProfileToCourse } = require('../services/instructorService');

const getHome = async (req, res) => {
  try {
    const publishedFilter = { status: 'published', isDeleted: false };
    const [courses, totalCourses, categories, categoryCounts, instructorUsers, instructorCount,
      enrolledUserIds, reviews, ratingStats] = await Promise.all([
      Course.find(publishedFilter)
        .select('title slug description thumbnail categoryId instructorId price level duration studentCount createdAt')
        .populate('categoryId', 'name')
        .populate('instructorId', 'fullName avatar')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Course.countDocuments(publishedFilter),
      Category.find({ status: 'active' }).select('name description').sort({ name: 1 }).lean(),
      Course.aggregate([
        { $match: publishedFilter },
        { $group: { _id: '$categoryId', courseCount: { $sum: 1 } } },
      ]),
      User.find({ isInstructor: true, status: 'active' }).select('fullName avatar').sort({ fullName: 1 }).limit(4).lean(),
      User.countDocuments({ isInstructor: true, status: 'active' }),
      Enrollment.distinct('userId', { status: { $in: ['active', 'completed'] } }),
      Review.find({ status: 'visible' })
        .select('userId courseId rating comment createdAt')
        .populate('userId', 'fullName avatar')
        .populate('courseId', 'title')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Review.aggregate([
        { $match: { status: 'visible' } },
        { $group: { _id: null, averageRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
      ]),
    ]);

    const courseIds = courses.map((course) => course._id);
    const courseRatings = courseIds.length
      ? await Review.aggregate([
          { $match: { status: 'visible', courseId: { $in: courseIds } } },
          { $group: { _id: '$courseId', averageRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
        ])
      : [];
    const ratingByCourse = Object.fromEntries(courseRatings.map((rating) => [rating._id.toString(), rating]));
    const profilesByUser = await getProfilesByUserIds(instructorUsers.map((user) => user._id));
    const coursesWithProfiles = courses.map((course) => attachProfileToCourse(course, profilesByUser));
    const instructors = instructorUsers.map((user) => {
      const profile = profilesByUser[user._id.toString()] || {};
      return {
        _id: user._id,
        fullName: user.fullName,
        avatar: user.avatar || '',
        bio: profile.bio || '',
        expertise: profile.expertise || [],
        totalCourses: profile.totalCourses || 0,
        totalStudents: profile.totalStudents || 0,
        averageRating: profile.averageRating || 0,
      };
    });

    const categoryCountById = Object.fromEntries(categoryCounts.map((item) => [item._id.toString(), item.courseCount]));
    const stats = ratingStats[0] || { averageRating: 0, totalReviews: 0 };

    return res.json({
      data: {
        stats: {
          totalCourses,
          totalStudents: enrolledUserIds.length,
          totalInstructors: instructorCount,
          averageRating: Number((stats.averageRating || 0).toFixed(1)),
          totalReviews: stats.totalReviews,
        },
        categories: categories.map((category) => ({
          ...category,
          courseCount: categoryCountById[category._id.toString()] || 0,
        })),
        featuredCourses: coursesWithProfiles.map((course) => ({
          ...course,
          averageRating: Number((ratingByCourse[course._id.toString()]?.averageRating || 0).toFixed(1)),
          totalReviews: ratingByCourse[course._id.toString()]?.totalReviews || 0,
        })),
        instructors,
        reviews: reviews.map((review) => ({
          _id: review._id,
          rating: review.rating,
          comment: review.comment || '',
          createdAt: review.createdAt,
          user: review.userId ? { _id: review.userId._id, fullName: review.userId.fullName, avatar: review.userId.avatar } : null,
          course: review.courseId ? { _id: review.courseId._id, title: review.courseId.title } : null,
        })),
      },
    });
  } catch (error) {
    console.error('Home page data error:', error);
    return res.status(500).json({ message: 'Không thể tải dữ liệu trang chủ.' });
  }
};

module.exports = { getHome };
