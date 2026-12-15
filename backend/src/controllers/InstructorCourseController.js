const mongoose = require('mongoose');
const Course = require('../models/Course');
const Category = require('../models/Category');
const Chapter = require('../models/Chapter');
const Lesson = require('../models/Lesson');
const InstructorProfile = require('../models/InstructorProfile');
const Order = require('../models/Order');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const Review = require('../models/Review');
const User = require('../models/User');
const Quiz = require('../models/Quiz');
const Question = require('../models/Question');

const fields = ['title', 'description', 'thumbnail', 'categoryId', 'price', 'level', 'duration', 'learningOutcomes', 'requirements'];
const slugify = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'khoa-hoc';
const error = (res, err) => {
  if (err.code === 11000) return res.status(409).json({ message: 'Tên đường dẫn khóa học đã tồn tại.' });
  if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ message: err.message });
  console.error(err); return res.status(500).json({ message: 'Lỗi máy chủ.' });
};
const ownedCourse = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({ message: 'ID khóa học không hợp lệ.' }); return null; }
  const course = await Course.findOne({ _id: req.params.id, instructorId: req.user._id, isDeleted: false });
  if (!course) { res.status(404).json({ message: 'Không tìm thấy khóa học.' }); return null; }
  return course;
};

exports.listCourses = async (req, res) => {
  try {
    const data = await Course.find({ instructorId: req.user._id, isDeleted: false }).populate('categoryId', 'name').sort({ updatedAt: -1 }).lean();
    return res.json({ data });
  } catch (err) { return error(res, err); }
};

exports.getCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    const chapters = await Chapter.find({ courseId: course._id }).sort({ order: 1 }).lean();
    const lessons = await Lesson.find({ courseId: course._id }).sort({ chapterId: 1, order: 1 }).lean();
    return res.json({ data: { ...course.toObject(), chapters: chapters.map((chapter) => ({ ...chapter, lessons: lessons.filter((lesson) => lesson.chapterId.toString() === chapter._id.toString()) })) } });
  } catch (err) { return error(res, err); }
};

exports.getCategories = async (_req, res) => {
  try { return res.json({ data: await Category.find({ status: 'active' }).select('name').sort({ name: 1 }).lean() }); }
  catch (err) { return error(res, err); }
};

exports.createCourse = async (req, res) => {
  try {
    const values = Object.fromEntries(fields.filter((key) => Object.hasOwn(req.body || {}, key)).map((key) => [key, req.body[key]]));
    if (!values.title?.trim() || !mongoose.isValidObjectId(values.categoryId)) return res.status(400).json({ message: 'Tên khóa học và danh mục là bắt buộc.' });
    if (values.price !== undefined && (!Number.isFinite(Number(values.price)) || Number(values.price) < 0)) return res.status(400).json({ message: 'Học phí không hợp lệ.' });
    const category = await Category.findOne({ _id: values.categoryId, status: 'active' }).select('_id');
    if (!category) return res.status(400).json({ message: 'Danh mục không hợp lệ.' });
    values.slug = slugify(values.title);
    let suffix = 2; const base = values.slug;
    while (await Course.exists({ slug: values.slug })) values.slug = `${base}-${suffix++}`;
    values.instructorId = req.user._id; values.status = 'draft';
    const course = await Course.create(values);
    return res.status(201).json({ data: course, message: 'Đã tạo bản nháp.' });
  } catch (err) { return error(res, err); }
};

exports.updateCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected'].includes(course.status)) return res.status(409).json({ message: 'Chỉ có thể sửa khóa học ở trạng thái bản nháp hoặc bị từ chối.' });
    const values = Object.fromEntries(fields.filter((key) => Object.hasOwn(req.body || {}, key)).map((key) => [key, req.body[key]]));
    if (!Object.keys(values).length) return res.status(400).json({ message: 'Không có thông tin để cập nhật.' });
    if (values.categoryId) {
      if (!mongoose.isValidObjectId(values.categoryId) || !await Category.exists({ _id: values.categoryId, status: 'active' })) return res.status(400).json({ message: 'Danh mục không hợp lệ.' });
    }
    if (values.price !== undefined && (!Number.isFinite(Number(values.price)) || Number(values.price) < 0)) return res.status(400).json({ message: 'Học phí không hợp lệ.' });
    if (values.title !== undefined) {
      if (!values.title.trim()) return res.status(400).json({ message: 'Tên khóa học không được để trống.' });
      const base = slugify(values.title); let slug = base; let suffix = 2;
      while (await Course.exists({ slug, _id: { $ne: course._id } })) slug = `${base}-${suffix++}`;
      values.slug = slug;
    }
    Object.assign(course, values); if (course.status === 'rejected') { course.status = 'draft'; course.reviewNote = ''; }
    await course.save(); return res.json({ data: course, message: 'Đã lưu khóa học.' });
  } catch (err) { return error(res, err); }
};

exports.deleteCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected'].includes(course.status)) return res.status(409).json({ message: 'Chỉ có thể xóa khóa học chưa gửi duyệt.' });
    course.isDeleted = true; await course.save(); return res.json({ message: 'Đã chuyển khóa học vào thùng rác.' });
  } catch (err) { return error(res, err); }
};

exports.submitCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected'].includes(course.status)) return res.status(409).json({ message: 'Khóa học này không thể gửi duyệt ở trạng thái hiện tại.' });
    if (!await Chapter.exists({ courseId: course._id })) return res.status(400).json({ message: 'Hãy thêm ít nhất một chương trước khi gửi duyệt.' });
    if (!await Lesson.exists({ courseId: course._id })) return res.status(400).json({ message: 'Hãy thêm ít nhất một bài học trước khi gửi duyệt.' });
    course.submittedFromStatus = course.status;
    course.status = 'pending'; course.submittedAt = new Date(); course.reviewNote = ''; await course.save();
    return res.json({ data: course, message: 'Đã gửi khóa học chờ duyệt.' });
  } catch (err) { return error(res, err); }
};

exports.withdrawCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (course.status !== 'pending') return res.status(409).json({ message: 'Chỉ có thể rút khóa học đang chờ duyệt.' });
    course.status = 'draft'; await course.save(); return res.json({ data: course, message: 'Đã rút khóa học về bản nháp.' });
  } catch (err) { return error(res, err); }
};

exports.addChapter = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Không thể thêm chương khi khóa đang chờ duyệt.' });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Tên chương là bắt buộc.' });
    const order = await Chapter.countDocuments({ courseId: course._id });
    const isPublished = course.status === 'published';
    const chapter = await Chapter.create({ courseId: course._id, title, description: req.body.description || '', order, approvalStatus: isPublished ? 'pending' : 'approved' });
    if (isPublished) {
      course.hasPendingChanges = true;
      await course.save();
    }
    return res.status(201).json({ data: chapter });
  } catch (err) { return error(res, err); }
};

exports.addLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Không thể thêm bài khi khóa đang chờ duyệt.' });
    const { chapterId, title, content, videoUrl, codeExample, attachments, isPreview, isHidden, order: requestedOrder, duration, quiz } = req.body || {};
    if (!mongoose.isValidObjectId(chapterId) || !title?.trim()) return res.status(400).json({ message: 'Chương và tên bài học là bắt buộc.' });
    const chapter = await Chapter.findOne({ _id: chapterId, courseId: course._id });
    if (!chapter) return res.status(404).json({ message: 'Không tìm thấy chương trong khóa học.' });
    const lastLesson = await Lesson.findOne({ courseId: course._id, chapterId }).sort({ order: -1 }).select('order').lean();
    const order = requestedOrder === undefined || requestedOrder === '' ? (lastLesson?.order || 0) + 1 : Number(requestedOrder);
    if (!Number.isInteger(order) || order < 1) return res.status(400).json({ message: 'Thứ tự bài học phải là số nguyên từ 1 trở lên.' });
    const durationMinutes = duration === undefined || duration === '' ? 0 : Number(duration);
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) return res.status(400).json({ message: 'Thời lượng phải là số phút không âm.' });
    const safeAttachments = Array.isArray(attachments) ? attachments.filter((item) => item && typeof item.name === 'string' && typeof item.url === 'string' && item.name.trim() && item.url.trim()).map((item) => ({ name: item.name.trim(), url: item.url.trim() })) : [];
    const isNewlyAdded = course.status === 'published';
    if (quiz?.enabled) {
      const passScore = Number(quiz.passScore ?? 60), timeLimit = Number(quiz.timeLimit ?? 0), maxAttempts = Number(quiz.maxAttempts ?? 3);
      if (!Number.isFinite(passScore) || passScore < 0 || passScore > 100 || !Number.isFinite(timeLimit) || timeLimit < 0 || !Number.isInteger(maxAttempts) || maxAttempts < 1) return res.status(400).json({ message: 'Invalid quiz settings.' });
    }
    if (quiz?.enabled && !quiz.title?.trim()) return res.status(400).json({ message: 'Tên bài kiểm tra là bắt buộc.' });
    const quizQuestions = quiz?.enabled && Array.isArray(quiz.questions) ? quiz.questions : [];
    if (quiz?.enabled && !quizQuestions.length) return res.status(400).json({ message: 'Hãy thêm ít nhất một câu hỏi cho bài kiểm tra.' });
    if (quiz?.enabled && quizQuestions.some((item) => !item.content?.trim() || !Array.isArray(item.options) || item.options.length < 2 || item.options.some((option) => !option.text?.trim()) || !item.options.some((option) => option.key === item.correctAnswer))) {
      return res.status(400).json({ message: 'Mỗi câu hỏi cần nội dung, ít nhất hai lựa chọn và một đáp án đúng.' });
    }
    if (lastLesson && order <= lastLesson.order) await Lesson.updateMany({ courseId: course._id, chapterId, order: { $gte: order } }, { $inc: { order: 1 } });
    const lesson = await Lesson.create({ courseId: course._id, chapterId, title: title.trim(), content, videoUrl, codeExample, attachments: safeAttachments, isPreview: Boolean(isPreview), isHidden: Boolean(isHidden), duration: durationMinutes, order, isNew: isNewlyAdded, isNewlyAdded, addedAt: new Date(), approvalStatus: isNewlyAdded ? 'pending' : 'approved' });
    if (quiz?.enabled) {
      const passScore = Number(quiz.passScore ?? 60), timeLimit = Number(quiz.timeLimit ?? 0), maxAttempts = Number(quiz.maxAttempts ?? 3);
      if (!Number.isFinite(passScore) || passScore < 0 || passScore > 100 || !Number.isFinite(timeLimit) || timeLimit < 0 || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
        await Lesson.deleteOne({ _id: lesson._id });
        return res.status(400).json({ message: 'Thông số bài kiểm tra không hợp lệ.' });
      }
      const savedQuiz = await Quiz.findOneAndUpdate({ lessonId: lesson._id }, { $set: { courseId: course._id, chapterId, lessonId: lesson._id, title: quiz.title.trim(), description: quiz.description || '', passScore, timeLimit: timeLimit || undefined, maxAttempts } }, { upsert: true, new: true, runValidators: true });
      await Question.insertMany(quizQuestions.map((item, index) => ({ quizId: savedQuiz._id, type: 'single_choice', content: item.content.trim(), options: item.options.map((option, optionIndex) => ({ key: String.fromCharCode(65 + optionIndex), text: option.text.trim() })), correctAnswer: item.correctAnswer, explanation: item.explanation || '', points: Math.max(1, Number(item.points) || 1), order: index + 1 })));
    }
    if (isNewlyAdded) {
      course.hasPendingChanges = true;
      await course.save();
    }
    return res.status(201).json({ data: lesson });
  } catch (err) { return error(res, err); }
};

exports.updateLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Không thể cập nhật bài học khi khóa đang chờ duyệt.' });
    if (!mongoose.isValidObjectId(req.params.lessonId)) return res.status(400).json({ message: 'ID bài học không hợp lệ.' });
    if (typeof req.body?.isHidden !== 'boolean') return res.status(400).json({ message: 'Trạng thái ẩn bài học không hợp lệ.' });
    const lesson = await Lesson.findOneAndUpdate({ _id: req.params.lessonId, courseId: course._id }, { $set: { isHidden: req.body.isHidden } }, { new: true, runValidators: true });
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    return res.json({ data: lesson });
  } catch (err) { return error(res, err); }
};

exports.getStats = async (req, res) => {
  try {
    const courses = await Course.find({ instructorId: req.user._id, isDeleted: false }).select('status studentCount').lean();
    const revenue = await Order.aggregate([{ $match: { courseId: { $in: courses.map((c) => c._id) }, status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
    return res.json({ data: { totalCourses: courses.length, published: courses.filter((c) => c.status === 'published').length, pending: courses.filter((c) => c.status === 'pending').length, students: courses.reduce((sum, c) => sum + (c.studentCount || 0), 0), revenue: revenue[0]?.total || 0 } });
  } catch (err) { return error(res, err); }
};

exports.getDashboard = async (req, res) => {
  try {
    const instructorId = req.user._id;
    const courses = await Course.find({ instructorId, isDeleted: false }).populate('categoryId', 'name').sort({ updatedAt: -1 }).lean();
    const courseIds = courses.map((course) => course._id);
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const chartStart = new Date(dayStart); chartStart.setUTCDate(chartStart.getUTCDate() - 29);
    const priorStart = new Date(chartStart); priorStart.setUTCDate(priorStart.getUTCDate() - 30);
    const staleDraftBefore = new Date(Date.now() - 7 * 86400000);
    const [enrollmentCount, uniqueStudents, paidRows, reviewStats, enrollmentRows, lessonRows, courseRatings, recentEnrollments, recentReviews, profile, progressRows] = await Promise.all([
      Enrollment.countDocuments({ courseId: { $in: courseIds }, status: { $in: ['active', 'completed'] } }),
      Enrollment.distinct('userId', { courseId: { $in: courseIds }, status: { $in: ['active', 'completed'] } }),
      Order.aggregate([
        { $match: { courseId: { $in: courseIds }, status: 'paid', $or: [{ paidAt: { $gte: monthStart } }, { paidAt: null, createdAt: { $gte: monthStart } }] } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Review.aggregate([{ $match: { courseId: { $in: courseIds }, status: 'visible' } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
      Enrollment.aggregate([
        { $match: { courseId: { $in: courseIds }, status: { $in: ['active', 'completed'] }, enrolledAt: { $gte: priorStart, $lt: new Date(dayStart.getTime() + 86400000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$enrolledAt' } }, count: { $sum: 1 } } },
      ]),
      Lesson.aggregate([{ $match: { courseId: { $in: courseIds }, isHidden: { $ne: true } } }, { $group: { _id: '$courseId', count: { $sum: 1 } } }]),
      Review.aggregate([{ $match: { courseId: { $in: courseIds }, status: 'visible' } }, { $group: { _id: '$courseId', average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
      Enrollment.find({ courseId: { $in: courseIds }, status: { $in: ['active', 'completed'] } }).populate('userId', 'fullName avatar').populate('courseId', 'title').sort({ enrolledAt: -1 }).limit(5).lean(),
      Review.find({ courseId: { $in: courseIds }, status: 'visible' }).populate('userId', 'fullName avatar').populate('courseId', 'title').sort({ createdAt: -1 }).limit(5).lean(),
      require('../models/InstructorProfile').findOne({ userId: instructorId }).lean(),
      LessonProgress.aggregate([{ $match: { courseId: { $in: courseIds }, completed: true } }, { $group: { _id: { userId: '$userId', courseId: '$courseId' }, completed: { $sum: 1 } } }]),
    ]);
    const lessonCountMap = new Map(lessonRows.map((row) => [row._id.toString(), row.count]));
    const ratingMap = new Map(courseRatings.map((row) => [row._id.toString(), row]));
    const instructorCourses = courses.map((course) => ({ ...course, lessonCount: lessonCountMap.get(course._id.toString()) || 0, averageRating: ratingMap.get(course._id.toString())?.average || 0, reviewCount: ratingMap.get(course._id.toString())?.count || 0 }));
    const chartMap = new Map(enrollmentRows.map((row) => [row._id, row.count]));
    const enrollmentsChart = Array.from({ length: 30 }, (_value, index) => {
      const date = new Date(dayStart); date.setUTCDate(date.getUTCDate() - (29 - index));
      const key = date.toISOString().slice(0, 10);
      return { date: key, enrollments: chartMap.get(key) || 0 };
    });
    const currentThirty = enrollmentsChart.reduce((sum, row) => sum + row.enrollments, 0);
    const previousThirty = enrollmentRows.filter((row) => row._id >= priorStart.toISOString().slice(0, 10) && row._id < chartStart.toISOString().slice(0, 10)).reduce((sum, row) => sum + row.count, 0);
    const growthPercent = previousThirty ? Math.round((currentThirty - previousThirty) / previousThirty * 100) : currentThirty ? 100 : 0;
    const statusCounts = { published: 0, pending: 0, draft: 0, rejected: 0 };
    courses.forEach((course) => { statusCounts[course.status] = (statusCounts[course.status] || 0) + 1; });
    const progressMap = new Map(progressRows.map((row) => [`${row._id.userId}:${row._id.courseId}`, row.completed]));
    const recentStudents = recentEnrollments.filter((enrollment) => enrollment.userId && enrollment.courseId).map((enrollment) => {
      const totalLessons = lessonCountMap.get(enrollment.courseId._id.toString()) || 0;
      const completedLessons = progressMap.get(`${enrollment.userId._id}:${enrollment.courseId._id}`) || 0;
      return { _id: enrollment._id, user: enrollment.userId, course: enrollment.courseId, enrolledAt: enrollment.enrolledAt, completedLessons, totalLessons, percent: totalLessons ? Math.min(100, Math.round(completedLessons / totalLessons * 100)) : 0 };
    });
    const needsAttention = courses.filter((course) => course.status === 'pending' || course.status === 'rejected' || (course.status === 'draft' && new Date(course.updatedAt) < staleDraftBefore)).map((course) => ({ type: course.status, courseId: course._id, title: course.title, reviewNote: course.reviewNote, submittedAt: course.submittedAt, updatedAt: course.updatedAt })).slice(0, 6);
    const notices = courses.filter((course) => course.status === 'rejected' || (course.status === 'published' && course.reviewedAt && new Date(course.reviewedAt) >= staleDraftBefore)).map((course) => ({ courseId: course._id, title: course.title, status: course.status, reviewedAt: course.reviewedAt, reviewNote: course.reviewNote })).slice(0, 8);
    return res.json({ data: {
      stats: { totalCourses: courses.length, ...statusCounts, totalStudents: uniqueStudents.length || enrollmentCount, monthlyRevenue: paidRows[0]?.total || 0, averageRating: reviewStats[0]?.average || 0, totalReviews: reviewStats[0]?.count || 0 },
      needsAttention,
      enrollmentsChart,
      enrollmentGrowthPercent: growthPercent,
      courses: instructorCourses,
      recentStudents,
      recentReviews,
      notifications: notices,
      profile: { fullName: req.user.fullName, avatar: req.user.avatar, bio: profile?.bio || '', expertise: profile?.expertise || [], socialLinks: profile?.socialLinks || {} },
    } });
  } catch (err) { return error(res, err); }
};

exports.pendingCourses = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const keyword = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : '';
    const filter = { status: 'pending', isDeleted: false };
    if (keyword) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ title: { $regex: escaped, $options: 'i' } }, { slug: { $regex: escaped, $options: 'i' } }, { description: { $regex: escaped, $options: 'i' } }];
    }
    const [courses, total] = await Promise.all([
      Course.find(filter).populate('instructorId', 'fullName email avatar').populate('categoryId', 'name').sort({ submittedAt: 1, createdAt: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Course.countDocuments(filter),
    ]);
    const ids = courses.map((course) => course._id);
    const instructorIds = courses.map((course) => course.instructorId?._id).filter(Boolean);
    const [chapters, lessons, profiles, quizzes] = await Promise.all([
      Chapter.find({ courseId: { $in: ids } }).sort({ order: 1 }).lean(),
      Lesson.find({ courseId: { $in: ids } }).sort({ order: 1, createdAt: 1 }).lean(),
      InstructorProfile.find({ userId: { $in: instructorIds } }).lean(),
      Quiz.find({ courseId: { $in: ids } }).select('courseId chapterId lessonId title description passScore timeLimit maxAttempts').lean(),
    ]);
    const quizIds = quizzes.map((quiz) => quiz._id);
    const questions = quizIds.length ? await Question.find({ quizId: { $in: quizIds } }).select('quizId type content options correctAnswer explanation points order').sort({ order: 1 }).lean() : [];
    const profileByUser = new Map(profiles.map((profile) => [profile.userId.toString(), profile]));
    const questionsByQuiz = new Map();
    questions.forEach((question) => {
      const key = question.quizId.toString();
      questionsByQuiz.set(key, [...(questionsByQuiz.get(key) || []), question]);
    });
    return res.json({
      data: courses.map((course) => {
        const courseChapters = chapters.filter((chapter) => chapter.courseId.toString() === course._id.toString()).map((chapter) => ({
          ...chapter,
          lessons: lessons.filter((lesson) => lesson.chapterId.toString() === chapter._id.toString()).map((lesson) => ({
            ...lesson,
            quiz: quizzes.filter((quiz) => quiz.lessonId?.toString() === lesson._id.toString()).map((quiz) => ({ ...quiz, questions: questionsByQuiz.get(quiz._id.toString()) || [] }))[0] || null,
          })),
        }));
        const courseQuizzes = quizzes.filter((quiz) => quiz.courseId.toString() === course._id.toString()).map((quiz) => ({ ...quiz, questions: questionsByQuiz.get(quiz._id.toString()) || [] }));
        return { ...course, instructorProfile: profileByUser.get(course.instructorId?._id?.toString()) || null, chapters: courseChapters, quizzes: courseQuizzes };
      }),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }
  catch (err) { return error(res, err); }
};

exports.pendingCourseChanges = async (_req, res) => {
  try {
    const populateCourse = {
      path: 'courseId',
      match: { status: 'published', isDeleted: false },
      select: 'title status instructorId',
      populate: { path: 'instructorId', select: 'fullName email avatar' },
    };
    const [chapters, lessons] = await Promise.all([
      Chapter.find({ approvalStatus: 'pending' }).populate(populateCourse).sort({ createdAt: 1 }).lean(),
      Lesson.find({ approvalStatus: 'pending' }).populate(populateCourse).sort({ createdAt: 1 }).lean(),
    ]);
    const validChapters = chapters.filter((chapter) => chapter.courseId);
    const validLessons = lessons.filter((lesson) => lesson.courseId);
    const instructorIds = [...new Set([...validChapters, ...validLessons].map((item) => item.courseId.instructorId?._id?.toString()).filter(Boolean))];
    const [profiles, lessonChapters, quizzes] = await Promise.all([
      InstructorProfile.find({ userId: { $in: instructorIds } }).lean(),
      Chapter.find({ _id: { $in: validLessons.map((lesson) => lesson.chapterId) } }).select('title approvalStatus').lean(),
      Quiz.find({ lessonId: { $in: validLessons.map((lesson) => lesson._id) } }).select('lessonId title description passScore timeLimit maxAttempts').lean(),
    ]);
    const profileByUser = new Map(profiles.map((profile) => [profile.userId.toString(), profile]));
    const chapterById = new Map(lessonChapters.map((chapter) => [chapter._id.toString(), chapter]));
    const quizByLesson = new Map(quizzes.map((quiz) => [quiz.lessonId.toString(), quiz]));
    const quizIds = quizzes.map((quiz) => quiz._id);
    const questions = quizIds.length ? await Question.find({ quizId: { $in: quizIds } }).select('quizId type content options correctAnswer explanation points order').sort({ order: 1 }).lean() : [];
    const questionsByQuiz = new Map();
    questions.forEach((question) => {
      const key = question.quizId.toString();
      questionsByQuiz.set(key, [...(questionsByQuiz.get(key) || []), question]);
    });
    const grouped = new Map();
    const getGroup = (course) => {
      const key = course._id.toString();
      if (!grouped.has(key)) {
        const userId = course.instructorId?._id?.toString();
        grouped.set(key, { course: { ...course, instructorProfile: profileByUser.get(userId) || null }, newChapters: [], newLessons: [] });
      }
      return grouped.get(key);
    };
    validChapters.forEach((chapter) => getGroup(chapter.courseId).newChapters.push(chapter));
    validLessons.forEach((lesson) => {
      const quiz = quizByLesson.get(lesson._id.toString());
      getGroup(lesson.courseId).newLessons.push({
        ...lesson,
        chapterTitle: chapterById.get(lesson.chapterId.toString())?.title || 'Chương không còn tồn tại',
        quiz: quiz ? { ...quiz, questions: questionsByQuiz.get(quiz._id.toString()) || [] } : null,
      });
    });
    return res.json({ data: [...grouped.values()] });
  } catch (err) { return error(res, err); }
};

exports.reviewCourseChange = async (req, res) => {
  try {
    const { type, id, action } = req.params;
    if (!['chapter', 'lesson'].includes(type) || !['approve', 'reject'].includes(action)) return res.status(404).json({ message: 'Thao tác kiểm duyệt không hợp lệ.' });
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'ID nội dung không hợp lệ.' });
    const Model = type === 'chapter' ? Chapter : Lesson;
    const item = await Model.findOne({ _id: id, approvalStatus: 'pending' });
    if (!item) return res.status(404).json({ message: 'Không tìm thấy nội dung đang chờ duyệt.' });
    const course = await Course.findOne({ _id: item.courseId, status: 'published', isDeleted: false });
    if (!course) return res.status(409).json({ message: 'Khóa học không còn ở trạng thái đã xuất bản.' });
    const approvalNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
    if (action === 'reject' && !approvalNote) return res.status(400).json({ message: 'Hãy nhập lý do từ chối.' });
    item.approvalStatus = action === 'approve' ? 'approved' : 'rejected';
    item.approvalNote = action === 'reject' ? approvalNote : '';
    item.reviewedBy = req.user._id;
    item.reviewedAt = new Date();
    await item.save();
    if (type === 'chapter' && action === 'reject') {
      await Lesson.updateMany(
        { chapterId: item._id, approvalStatus: 'pending' },
        { $set: { approvalStatus: 'rejected', approvalNote, reviewedBy: req.user._id, reviewedAt: item.reviewedAt } },
      );
    }
    const [pendingChapters, pendingLessons] = await Promise.all([
      Chapter.countDocuments({ courseId: course._id, approvalStatus: 'pending' }),
      Lesson.countDocuments({ courseId: course._id, approvalStatus: 'pending' }),
    ]);
    course.hasPendingChanges = pendingChapters + pendingLessons > 0;
    await course.save();
    return res.json({ data: item, message: action === 'approve' ? 'Đã duyệt nội dung mới.' : 'Đã gửi phản hồi cho giảng viên.' });
  } catch (err) { return error(res, err); }
};

exports.reviewCourse = async (req, res) => {
  try {
    if (!['approve', 'reject', 'return'].includes(req.params.action)) return res.status(404).json({ message: 'Không tìm thấy thao tác duyệt.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });
    const action = req.params.action;
    const approve = action === 'approve';
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
    if (!approve && !reviewNote) return res.status(400).json({ message: 'Hãy ghi lý do hoặc nội dung cần chỉnh sửa.' });
    const reviewedAt = new Date();
    const course = await Course.findOneAndUpdate(
      { _id: req.params.id, status: 'pending', isDeleted: false },
      { $set: { status: approve ? 'published' : 'rejected', reviewNote, reviewedBy: req.user._id, reviewedAt }, $push: { reviewHistory: { action: approve ? 'approved' : action === 'return' ? 'returned' : 'rejected', note: reviewNote, reviewerId: req.user._id, reviewedAt } } },
      { new: true, runValidators: true }
    );
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học đang chờ duyệt.' });
    if (approve) await InstructorProfile.updateOne({ userId: course.instructorId }, { $inc: { totalCourses: 1 } });
    return res.json({ data: course, message: approve ? 'Đã duyệt và xuất bản khóa học.' : action === 'return' ? 'Đã gửi khóa học về cho giảng viên chỉnh sửa.' : 'Đã từ chối khóa học.' });
  } catch (err) { return error(res, err); }
};
