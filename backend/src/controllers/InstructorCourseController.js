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
    const quizzes = await Quiz.find({ courseId: course._id }).lean();
    const questions = quizzes.length ? await Question.find({ quizId: { $in: quizzes.map((quiz) => quiz._id) } }).sort({ order: 1 }).lean() : [];
    const quizByLesson = new Map(quizzes.map((quiz) => [quiz.lessonId?.toString(), { ...quiz, questions: questions.filter((question) => question.quizId.toString() === quiz._id.toString()) }]));
    const data = { ...course.toObject(), chapters: chapters.map((chapter) => ({ ...chapter, lessons: lessons.filter((lesson) => lesson.chapterId.toString() === chapter._id.toString()).map((lesson) => ({ ...lesson, quiz: quizByLesson.get(lesson._id.toString()) || null })) })) };
    return res.json({ data });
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
    if (values.level !== undefined && !['beginner', 'intermediate', 'advanced'].includes(values.level)) return res.status(400).json({ message: 'Trình độ không hợp lệ.' });
    for (const key of ['learningOutcomes', 'requirements']) if (values[key] !== undefined) { if (!Array.isArray(values[key])) return res.status(400).json({ message: 'Danh sách kết quả học tập/yêu cầu đầu vào không hợp lệ.' }); values[key] = values[key].filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean); }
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
    const values = Object.fromEntries(fields.filter((key) => Object.hasOwn(req.body || {}, key)).map((key) => [key, req.body[key]]));
    if (!Object.keys(values).length) return res.status(400).json({ message: 'Không có thông tin khóa học để cập nhật.' });
    if (values.categoryId !== undefined && (!mongoose.isValidObjectId(values.categoryId) || !await Category.exists({ _id: values.categoryId, status: 'active' }))) return res.status(400).json({ message: 'Danh mục không hợp lệ.' });
    if (values.price !== undefined && (!Number.isFinite(Number(values.price)) || Number(values.price) < 0)) return res.status(400).json({ message: 'Học phí không hợp lệ.' });
    if (values.level !== undefined && !['beginner', 'intermediate', 'advanced'].includes(values.level)) return res.status(400).json({ message: 'Trình độ không hợp lệ.' });
    for (const key of ['learningOutcomes', 'requirements']) if (values[key] !== undefined) { if (!Array.isArray(values[key])) return res.status(400).json({ message: 'Danh sách kết quả học tập/yêu cầu đầu vào không hợp lệ.' }); values[key] = values[key].filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean); }
    if (values.title !== undefined) {
      if (typeof values.title !== 'string' || !values.title.trim()) return res.status(400).json({ message: 'Tên khóa học không được để trống.' });
      values.title = values.title.trim();
    }
    if (values.duration !== undefined && typeof values.duration !== 'string' && (!Number.isFinite(Number(values.duration)) || Number(values.duration) < 0)) return res.status(400).json({ message: 'Thời lượng không hợp lệ.' });
    if (course.status === 'published') {
      const marketingFields = ['title', 'description', 'thumbnail', 'categoryId', 'price', 'level', 'learningOutcomes', 'requirements'];
      const changes = { ...(course.pendingCourseChanges || {}) };
      let approvalRequired = false;
      for (const [key, value] of Object.entries(values)) {
        if (key === 'duration') course.duration = value;
        else if (marketingFields.includes(key)) { changes[key] = value; approvalRequired = true; }
      }
      if (approvalRequired) course.pendingCourseChanges = changes;
      await course.save();
      return res.json({ data: course, approvalRequired, message: approvalRequired ? 'Thay đổi thông tin khóa học đang chờ Admin duyệt.' : 'Đã cập nhật thời lượng khóa học.' });
    }
    if (!['draft', 'rejected'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ duyệt.' });
    if (values.title !== undefined) {
      const base = slugify(values.title); let slug = base; let suffix = 2;
      while (await Course.exists({ slug, _id: { $ne: course._id } })) slug = `${base}-${suffix++}`;
      values.slug = slug;
    }
    Object.assign(course, values);
    if (course.status === 'rejected') { course.status = 'draft'; course.reviewNote = ''; }
    await course.save();
    return res.json({ data: course, approvalRequired: false, message: 'Đã lưu khóa học.' });
  } catch (err) { return error(res, err); }
};
exports.deleteCourse = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected'].includes(course.status)) return res.status(409).json({ message: 'Chỉ có thể xóa khóa học chưa gửi duyệt.' });
    course.isDeleted = true; await course.save(); return res.json({ message: 'Đã chuyển khóa học vào thùng rác.' });
  } catch (err) { return error(res, err); }
};

exports.requestCourseWithdrawal = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (course.status !== 'published') return res.status(409).json({ message: 'Chỉ có thể gửi yêu cầu rút khóa học đã xuất bản.' });
    if (course.withdrawalRequestedAt) return res.status(409).json({ message: 'Yêu cầu rút khóa học đã được gửi và đang chờ Admin xử lý.' });
    course.withdrawalRequestedAt = new Date();
    course.withdrawalRequestNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    await course.save();
    return res.json({ data: course, message: 'Đã gửi yêu cầu rút khóa học để Admin xem xét.' });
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

const saveLessonQuiz = async (courseId, chapterId, lessonId, quiz) => {
  if (!quiz?.enabled) {
    const existing = await Quiz.findOne({ lessonId }).select('_id').lean();
    if (existing) { await Question.deleteMany({ quizId: existing._id }); await Quiz.deleteOne({ _id: existing._id }); }
    return;
  }
  const passScore = Number(quiz.passScore ?? 60), timeLimit = Number(quiz.timeLimit ?? 0), maxAttempts = Number(quiz.maxAttempts ?? 3);
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  if (!quiz.title?.trim() || !questions.length || !Number.isFinite(passScore) || passScore < 0 || passScore > 100 || !Number.isFinite(timeLimit) || timeLimit < 0 || !Number.isInteger(maxAttempts) || maxAttempts < 1) throw Object.assign(new Error('Thông số hoặc câu hỏi kiểm tra không hợp lệ.'), { name: 'ValidationError' });
  if (questions.some((item) => !item.content?.trim() || !Array.isArray(item.options) || item.options.length < 2 || item.options.some((option) => !option.text?.trim()) || !item.options.some((option, index) => (option.key || String.fromCharCode(65 + index)) === item.correctAnswer))) throw Object.assign(new Error('Mỗi câu hỏi cần nội dung, ít nhất hai lựa chọn và một đáp án đúng.'), { name: 'ValidationError' });
  const savedQuiz = await Quiz.findOneAndUpdate({ lessonId }, { $set: { courseId, chapterId, lessonId, title: quiz.title.trim(), description: quiz.description || '', passScore, timeLimit: timeLimit || undefined, maxAttempts } }, { upsert: true, new: true, runValidators: true });
  const existingQuestions = await Question.find({ quizId: savedQuiz._id }).sort({ order: 1 });
  const nextQuestions = [];
  for (const [index, item] of questions.entries()) {
    const values = { type: 'single_choice', content: item.content.trim(), options: item.options.map((option, optionIndex) => ({ key: String.fromCharCode(65 + optionIndex), text: option.text.trim() })), correctAnswer: item.correctAnswer, explanation: item.explanation || '', points: Math.max(1, Number(item.points) || 1), order: index + 1 };
    const question = item._id ? existingQuestions.find((entry) => entry._id.toString() === item._id) : existingQuestions[index];
    if (question) { Object.assign(question, values); await question.save(); nextQuestions.push(question._id); }
    else nextQuestions.push((await Question.create({ quizId: savedQuiz._id, ...values }))._id);
  }
  await Question.deleteMany({ quizId: savedQuiz._id, _id: { $nin: nextQuestions } });
};

exports.addChapter = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Tên chương là bắt buộc.' });
    const order = await Chapter.countDocuments({ courseId: course._id });
    const chapter = await Chapter.create({ courseId: course._id, title, description: req.body.description || '', order, approvalStatus: 'approved' });
    return res.status(201).json({ data: chapter, message: 'Đã thêm chương và hiển thị ngay.' });
  } catch (err) { return error(res, err); }
};

exports.addLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    const { chapterId, title, content, videoUrl, codeExample, attachments, isPreview, isHidden, duration, quiz } = req.body || {};
    if (!mongoose.isValidObjectId(chapterId) || !title?.trim()) return res.status(400).json({ message: 'Vui lòng chọn chương và nhập tên bài học.' });
    const chapter = await Chapter.findOne({ _id: chapterId, courseId: course._id });
    if (!chapter) return res.status(404).json({ message: 'Không tìm thấy chương trong khóa học.' });
    const lastLesson = await Lesson.findOne({ courseId: course._id, chapterId }).sort({ order: -1 }).select('order').lean();
    const order = (lastLesson?.order || 0) + 1;
    const durationMinutes = duration === undefined || duration === '' ? 0 : Number(duration);
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) return res.status(400).json({ message: 'Thời lượng bài học không hợp lệ.' });
    const safeAttachments = Array.isArray(attachments) ? attachments.filter((item) => item && typeof item.name === 'string' && typeof item.url === 'string' && item.name.trim() && item.url.trim()).map((item) => ({ name: item.name.trim(), url: item.url.trim() })) : [];
    const isNewlyAdded = course.status === 'published';
    const lesson = await Lesson.create({ courseId: course._id, chapterId, title: title.trim(), content, videoUrl, codeExample, attachments: safeAttachments, isPreview: Boolean(isPreview), isHidden: Boolean(isHidden), duration: durationMinutes, order, isNew: isNewlyAdded, isNewlyAdded, addedAt: new Date(), approvalStatus: 'approved' });
    try { await saveLessonQuiz(course._id, chapterId, lesson._id, quiz); }
    catch (quizError) { await Lesson.deleteOne({ _id: lesson._id }); throw quizError; }
    return res.status(201).json({ data: lesson, message: isNewlyAdded ? 'Đã thêm bài học và hiển thị ngay.' : 'Đã thêm bài học.' });
  } catch (err) { return error(res, err); }
};

exports.updateLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    if (!mongoose.isValidObjectId(req.params.lessonId)) return res.status(400).json({ message: 'ID bài học không hợp lệ.' });
    const lesson = await Lesson.findOne({ _id: req.params.lessonId, courseId: course._id });
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const allowed = ['title', 'content', 'videoUrl', 'codeExample', 'attachments', 'isPreview', 'isHidden', 'duration', 'order'];
    for (const key of allowed) if (Object.hasOwn(req.body || {}, key)) lesson[key] = key === 'attachments' && Array.isArray(req.body[key]) ? req.body[key].filter((entry) => entry && typeof entry.name === 'string' && typeof entry.url === 'string' && entry.name.trim() && entry.url.trim()).map((entry) => ({ name: entry.name.trim(), url: entry.url.trim() })) : req.body[key];
    if (!lesson.title?.trim()) return res.status(400).json({ message: 'Tên bài học là bắt buộc.' });
    if (!Number.isFinite(Number(lesson.duration)) || Number(lesson.duration) < 0) return res.status(400).json({ message: 'Thời lượng bài học không hợp lệ.' });
    if (req.body?.quiz !== undefined) await saveLessonQuiz(course._id, lesson.chapterId, lesson._id, req.body.quiz);
    await lesson.save();
    return res.json({ data: lesson, message: 'Đã cập nhật bài học.' });
  } catch (err) { return error(res, err); }
};

exports.reorderContent = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    const { type, itemId, order } = req.body || {};
    if (!['chapter', 'lesson'].includes(type) || !mongoose.isValidObjectId(itemId) || !Number.isInteger(Number(order))) return res.status(400).json({ message: 'Thứ tự nội dung không hợp lệ.' });
    const Model = type === 'chapter' ? Chapter : Lesson;
    const item = await Model.findOne({ _id: itemId, courseId: course._id });
    if (!item) return res.status(404).json({ message: 'Không tìm thấy nội dung.' });
    const filter = type === 'chapter' ? { courseId: course._id } : { courseId: course._id, chapterId: item.chapterId };
    const items = await Model.find(filter).sort({ order: 1 });
    const index = items.findIndex((entry) => entry._id.equals(item._id));
    const target = Math.max(0, Math.min(items.length - 1, Number(order)));
    if (index === target) return res.json({ message: 'Thứ tự không thay đổi.' });
    const [moved] = items.splice(index, 1); items.splice(target, 0, moved);
    await Promise.all(items.map((entry, nextIndex) => Model.updateOne({ _id: entry._id }, { $set: { order: type === 'chapter' ? nextIndex : nextIndex + 1 } })));
    return res.json({ message: 'Đã cập nhật thứ tự nội dung.' });
  } catch (err) { return error(res, err); }
};

const removeLessonData = async (lessonIds) => {
  if (!lessonIds.length) return;
  const quizzes = await Quiz.find({ lessonId: { $in: lessonIds } }).select('_id').lean();
  if (quizzes.length) { await Question.deleteMany({ quizId: { $in: quizzes.map((quiz) => quiz._id) } }); await Quiz.deleteMany({ _id: { $in: quizzes.map((quiz) => quiz._id) } }); }
  await Lesson.deleteMany({ _id: { $in: lessonIds } });
};

exports.deleteLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    const lesson = await Lesson.findOne({ _id: req.params.lessonId, courseId: course._id });
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    if (await LessonProgress.exists({ courseId: course._id, lessonId: lesson._id })) {
      lesson.pendingDeletion = true; await lesson.save();
      return res.status(202).json({ message: 'Bài học đã có tiến độ học. Yêu cầu xóa đang chờ Admin duyệt.' });
    }
    await LessonProgress.deleteMany({ lessonId: lesson._id }); await removeLessonData([lesson._id]);
    return res.json({ message: 'Đã xóa bài học.' });
  } catch (err) { return error(res, err); }
};

exports.deleteChapter = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Khóa học đang chờ Admin duyệt.' });
    const chapter = await Chapter.findOne({ _id: req.params.chapterId, courseId: course._id });
    if (!chapter) return res.status(404).json({ message: 'Không tìm thấy chương.' });
    const lessons = await Lesson.find({ chapterId: chapter._id }).select('_id').lean();
    const lessonIds = lessons.map((lesson) => lesson._id);
    if (lessonIds.length && await LessonProgress.exists({ courseId: course._id, lessonId: { $in: lessonIds } })) {
      chapter.pendingDeletion = true; await chapter.save();
      return res.status(202).json({ message: 'Chương đã có học viên học. Yêu cầu xóa đang chờ Admin duyệt.' });
    }
    await LessonProgress.deleteMany({ lessonId: { $in: lessonIds } }); await removeLessonData(lessonIds); await Chapter.deleteOne({ _id: chapter._id });
    return res.json({ message: 'Đã xóa chương.' });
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
      match: { isDeleted: false },
      select: 'title status instructorId',
      populate: { path: 'instructorId', select: 'fullName email avatar' },
    };
    const [chapters, lessons] = await Promise.all([
      Chapter.find({ $or: [{ approvalStatus: 'pending' }, { pendingDeletion: true }] }).populate(populateCourse).sort({ createdAt: 1 }).lean(),
      Lesson.find({ $or: [{ approvalStatus: 'pending' }, { pendingDeletion: true }] }).populate(populateCourse).sort({ createdAt: 1 }).lean(),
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
    const [courseUpdates, withdrawalRequests] = await Promise.all([Course.find({ status: 'published', isDeleted: false, pendingCourseChanges: { $ne: null } }).populate('instructorId', 'fullName email avatar').populate('categoryId', 'name').lean(), Course.find({ status: 'published', isDeleted: false, withdrawalRequestedAt: { $ne: null } }).populate('instructorId', 'fullName email avatar').lean()]);
    return res.json({ data: { groups: [...grouped.values()], courseUpdates, withdrawalRequests } });
  } catch (err) { return error(res, err); }
};

exports.reviewCourseChange = async (req, res) => {
  try {
    const { type, id, action } = req.params;
    if (!['chapter', 'lesson'].includes(type) || !['approve', 'reject'].includes(action)) return res.status(404).json({ message: 'Invalid review action.' });
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid content ID.' });
    const Model = type === 'chapter' ? Chapter : Lesson;
    const item = await Model.findOne({ _id: id, $or: [{ approvalStatus: 'pending' }, { pendingDeletion: true }] });
    if (!item) return res.status(404).json({ message: 'Pending content request not found.' });
    const course = await Course.findOne({ _id: item.courseId, isDeleted: false });
    if (!course) return res.status(409).json({ message: 'Course no longer exists.' });
    const note = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
    if (action === 'reject' && !note) return res.status(400).json({ message: 'A note is required when rejecting.' });
    if (item.pendingDeletion) {
      if (action === 'approve' && type === 'lesson') {
        await LessonProgress.deleteMany({ lessonId: item._id }); await removeLessonData([item._id]);
      } else if (action === 'approve' && type === 'chapter') {
        const lessonIds = await Lesson.find({ chapterId: item._id }).distinct('_id');
        await LessonProgress.deleteMany({ lessonId: { $in: lessonIds } }); await removeLessonData(lessonIds); await Chapter.deleteOne({ _id: item._id });
      } else {
        item.pendingDeletion = false; item.approvalNote = note; item.reviewedBy = req.user._id; item.reviewedAt = new Date(); await item.save();
      }
    } else {
      item.approvalStatus = action === 'approve' ? 'approved' : 'rejected';
      item.approvalNote = action === 'reject' ? note : '';
      item.reviewedBy = req.user._id; item.reviewedAt = new Date(); await item.save();
      if (type === 'chapter' && action === 'reject') await Lesson.updateMany({ chapterId: item._id, approvalStatus: 'pending' }, { $set: { approvalStatus: 'rejected', approvalNote: note, reviewedBy: req.user._id, reviewedAt: item.reviewedAt } });
    }
    const [pendingChapters, pendingLessons] = await Promise.all([Chapter.countDocuments({ courseId: course._id, $or: [{ approvalStatus: 'pending' }, { pendingDeletion: true }] }), Lesson.countDocuments({ courseId: course._id, $or: [{ approvalStatus: 'pending' }, { pendingDeletion: true }] })]);
    course.hasPendingChanges = pendingChapters + pendingLessons > 0; await course.save();
    return res.json({ message: action === 'approve' ? 'Request approved.' : 'Request rejected.' });
  } catch (err) { return error(res, err); }
};

exports.reviewCourseUpdate = async (req, res) => {
  try {
    const { id, action } = req.params;
    if (!mongoose.isValidObjectId(id) || !['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Invalid course update request.' });
    const course = await Course.findOne({ _id: id, status: 'published', isDeleted: false, pendingCourseChanges: { $ne: null } });
    if (!course) return res.status(404).json({ message: 'Pending course update not found.' });
    if (action === 'approve') {
      const changes = { ...course.pendingCourseChanges };
      if (changes.title) {
        const base = slugify(changes.title); let slug = base; let suffix = 2;
        while (await Course.exists({ slug, _id: { $ne: course._id } })) slug = `${base}-${suffix++}`;
        changes.slug = slug;
      }
      Object.assign(course, changes);
    }
    course.pendingCourseChanges = null; await course.save();
    return res.json({ message: action === 'approve' ? 'Course changes approved.' : 'Course changes rejected.' });
  } catch (err) { return error(res, err); }
};

exports.reviewCourseWithdrawal = async (req, res) => {
  try {
    const { id, action } = req.params;
    if (!mongoose.isValidObjectId(id) || !['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Invalid withdrawal request.' });
    const course = await Course.findOne({ _id: id, status: 'published', isDeleted: false, withdrawalRequestedAt: { $ne: null } });
    if (!course) return res.status(404).json({ message: 'Pending withdrawal request not found.' });
    if (action === 'approve') course.isDeleted = true;
    course.withdrawalRequestedAt = null; course.withdrawalRequestNote = ''; await course.save();
    return res.json({ message: action === 'approve' ? 'Course withdrawn.' : 'Withdrawal request rejected.' });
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
