const Course = require('../models/Course');
const Category = require('../models/Category');
const User = require('../models/User');
const Order = require('../models/Order');
const Review = require('../models/Review');
const InstructorProfile = require('../models/InstructorProfile');

const dayStart = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

exports.getDashboard = async (_req, res) => {
  try {
    const today = dayStart(new Date());
    const tomorrow = new Date(today); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const start = new Date(today); start.setUTCDate(start.getUTCDate() - 29);
    const previousStart = new Date(start); previousStart.setUTCDate(previousStart.getUTCDate() - 30);
    const weekStart = new Date(today); weekStart.setUTCDate(weekStart.getUTCDate() - 6);
    const previousWeekStart = new Date(weekStart); previousWeekStart.setUTCDate(previousWeekStart.getUTCDate() - 7);
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const paidWindow = [
      { $match: { status: 'paid' } },
      { $addFields: { paidDate: { $ifNull: ['$paidAt', '$createdAt'] } } },
      { $match: { paidDate: { $gte: previousStart, $lt: tomorrow } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidDate' } }, revenue: { $sum: '$amount' }, orders: { $sum: 1 } } },
    ];

    const [
      totalCourses, publishedCourses, pendingCoursesCount, totalUsers, totalStudents, totalInstructors,
      paidOrders, revenueRows, courseRows, userRows, categoryRows, pendingCourses, recentOrders, recentReviews,
      instructors, pendingOrders24h,
    ] = await Promise.all([
      Course.countDocuments({ isDeleted: false }),
      Course.countDocuments({ isDeleted: false, status: 'published' }),
      Course.countDocuments({ isDeleted: false, status: 'pending' }),
      User.countDocuments({}),
      User.countDocuments({ role: 'student', isInstructor: { $ne: true } }),
      User.countDocuments({ isInstructor: true, status: 'active' }),
      Order.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } }]),
      Order.aggregate(paidWindow),
      Course.aggregate([
        { $match: { isDeleted: false, createdAt: { $gte: previousWeekStart, $lt: tomorrow } } },
        { $group: { _id: { $cond: [{ $gte: ['$createdAt', weekStart] }, 'current', 'previous'] }, count: { $sum: 1 } } },
      ]),
      User.aggregate([
        { $match: { createdAt: { $gte: previousWeekStart, $lt: tomorrow } } },
        { $group: { _id: { $cond: [{ $gte: ['$createdAt', weekStart] }, 'current', 'previous'] }, count: { $sum: 1 } } },
      ]),
      Course.aggregate([
        { $match: { isDeleted: false } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
        { $lookup: { from: Category.collection.name, localField: '_id', foreignField: '_id', as: 'category' } },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        { $project: { _id: 0, categoryId: '$_id', category: { $ifNull: ['$category.name', 'ChÆ°a phÃ¢n loáº¡i'] }, count: 1 } },
        { $sort: { count: -1, category: 1 } },
      ]),
      Course.find({ status: 'pending', isDeleted: false }).populate('instructorId', 'fullName').populate('categoryId', 'name').sort({ submittedAt: 1 }).limit(3).select('title thumbnail price submittedAt instructorId categoryId').lean(),
      Order.find({}).populate('userId', 'fullName').populate('courseId', 'title').sort({ createdAt: -1 }).limit(5).select('orderCode userId courseId amount status createdAt paidAt').lean(),
      Review.find({ status: 'visible' }).populate('userId', 'fullName').populate('courseId', 'title').sort({ createdAt: -1 }).limit(5).select('rating comment userId courseId createdAt').lean(),
      User.find({ isInstructor: true, status: 'active' }).select('fullName avatar').lean(),
      Order.countDocuments({ status: 'pending', createdAt: { $gte: dayAgo } }),
    ]);

    const revenueMap = new Map(revenueRows.map((row) => [row._id, row]));
    const daily = Array.from({ length: 30 }, (_value, index) => {
      const date = new Date(start); date.setUTCDate(date.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      const row = revenueMap.get(key);
      return { date: key, revenue: row?.revenue || 0, orders: row?.orders || 0 };
    });
    const revenueTotal = daily.reduce((sum, row) => sum + row.revenue, 0);
    const previousRevenue = revenueRows.filter((row) => row._id < start.toISOString().slice(0, 10)).reduce((sum, row) => sum + row.revenue, 0);
    const growthPercent = previousRevenue ? Math.round(((revenueTotal - previousRevenue) / previousRevenue) * 100) : (revenueTotal ? 100 : 0);
    const weekly = (rows) => ({ current: rows.find((row) => row._id === 'current')?.count || 0, previous: rows.find((row) => row._id === 'previous')?.count || 0 });
    const [courseWeek, userWeek] = [weekly(courseRows), weekly(userRows)];
    const instructorIds = instructors.map((instructor) => instructor._id);
    const profiles = await InstructorProfile.find({ userId: { $in: instructorIds } }).select('userId totalCourses totalStudents averageRating').lean();
    const profileMap = new Map(profiles.map((profile) => [profile.userId.toString(), profile]));
    const topInstructors = instructors.map((instructor) => ({
      ...instructor,
      ...(profileMap.get(instructor._id.toString()) || { totalCourses: 0, totalStudents: 0, averageRating: 0 }),
    })).sort((a, b) => b.totalCourses - a.totalCourses || b.totalStudents - a.totalStudents).slice(0, 5);

    return res.json({ data: {
      stats: {
        totalCourses, publishedCourses, pendingCourses: pendingCoursesCount, totalUsers, totalStudents, totalInstructors,
        totalRevenue: paidOrders[0]?.amount || 0, paidOrderCount: paidOrders[0]?.count || 0, pendingOrders24h,
        courseWeeklyDelta: courseWeek.current - courseWeek.previous,
        userWeeklyDelta: userWeek.current - userWeek.previous,
      },
      revenue: { daily, total: revenueTotal, previousTotal: previousRevenue, growthPercent, orderCount: daily.reduce((sum, row) => sum + row.orders, 0) },
      coursesByCategory: categoryRows,
      pendingCourses,
      recentOrders,
      recentReviews,
      topInstructors,
    } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'KhÃ´ng thá»ƒ táº£i dá»¯ liá»‡u dashboard admin.' });
  }
};

