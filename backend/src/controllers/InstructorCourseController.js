const mongoose = require('mongoose');
const Course = require('../models/Course');
const Category = require('../models/Category');
const Chapter = require('../models/Chapter');
const Lesson = require('../models/Lesson');
const InstructorProfile = require('../models/InstructorProfile');
const Order = require('../models/Order');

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
    const chapter = await Chapter.create({ courseId: course._id, title, description: req.body.description || '', order });
    return res.status(201).json({ data: chapter });
  } catch (err) { return error(res, err); }
};

exports.addLesson = async (req, res) => {
  try {
    const course = await ownedCourse(req, res); if (!course) return;
    if (!['draft', 'rejected', 'published'].includes(course.status)) return res.status(409).json({ message: 'Không thể thêm bài khi khóa đang chờ duyệt.' });
    const { chapterId, title, content, videoUrl, codeExample } = req.body || {};
    if (!mongoose.isValidObjectId(chapterId) || !title?.trim()) return res.status(400).json({ message: 'Chương và tên bài học là bắt buộc.' });
    const chapter = await Chapter.findOne({ _id: chapterId, courseId: course._id });
    if (!chapter) return res.status(404).json({ message: 'Không tìm thấy chương trong khóa học.' });
    const order = await Lesson.countDocuments({ courseId: course._id, chapterId });
    const isNewlyAdded = course.status === 'published';
    const lesson = await Lesson.create({ courseId: course._id, chapterId, title: title.trim(), content, videoUrl, codeExample, order, isNewlyAdded, addedAt: new Date() });
    if (isNewlyAdded) {
      course.hasPendingChanges = true;
      await course.save();
    }
    return res.status(201).json({ data: lesson });
  } catch (err) { return error(res, err); }
};

exports.getStats = async (req, res) => {
  try {
    const courses = await Course.find({ instructorId: req.user._id, isDeleted: false }).select('status studentCount').lean();
    const revenue = await Order.aggregate([{ $match: { courseId: { $in: courses.map((c) => c._id) }, status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
    return res.json({ data: { totalCourses: courses.length, published: courses.filter((c) => c.status === 'published').length, pending: courses.filter((c) => c.status === 'pending').length, students: courses.reduce((sum, c) => sum + (c.studentCount || 0), 0), revenue: revenue[0]?.total || 0 } });
  } catch (err) { return error(res, err); }
};

exports.pendingCourses = async (_req, res) => {
  try {
    const courses = await Course.find({ status: 'pending', isDeleted: false }).populate('instructorId', 'fullName email').populate('categoryId', 'name').sort({ submittedAt: 1 }).lean();
    const ids = courses.map((course) => course._id);
    const [chapters, lessons] = await Promise.all([Chapter.find({ courseId: { $in: ids } }).sort({ order: 1 }).lean(), Lesson.find({ courseId: { $in: ids } }).sort({ order: 1 }).lean()]);
    return res.json({ data: courses.map((course) => ({ ...course, chapters: chapters.filter((chapter) => chapter.courseId.toString() === course._id.toString()).map((chapter) => ({ ...chapter, lessons: lessons.filter((lesson) => lesson.chapterId.toString() === chapter._id.toString()) })) })) });
  }
  catch (err) { return error(res, err); }
};

exports.reviewCourse = async (req, res) => {
  try {
    if (!['approve', 'reject'].includes(req.params.action)) return res.status(404).json({ message: 'Không tìm thấy thao tác duyệt.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });
    const approve = req.params.action === 'approve';
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
    if (!approve && !reviewNote) return res.status(400).json({ message: 'Hãy ghi lý do từ chối.' });
    const course = await Course.findOneAndUpdate(
      { _id: req.params.id, status: 'pending', isDeleted: false },
      { $set: { status: approve ? 'published' : 'rejected', reviewNote, reviewedBy: req.user._id, reviewedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học đang chờ duyệt.' });
    if (approve) await InstructorProfile.updateOne({ userId: course.instructorId }, { $inc: { totalCourses: 1 } });
    return res.json({ data: course, message: approve ? 'Đã duyệt và xuất bản khóa học.' : 'Đã từ chối khóa học.' });
  } catch (err) { return error(res, err); }
};
