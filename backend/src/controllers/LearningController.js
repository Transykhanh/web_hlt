const mongoose = require('mongoose');
const Course = require('../models/Course');
const Chapter = require('../models/Chapter');
const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const Quiz = require('../models/Quiz');

const validId = mongoose.isValidObjectId;
const userId = (req) => req.user._id;

async function getEnrolledCourse(courseId, user) {
  const course = await Course.findOne({ _id: courseId, status: 'published', isDeleted: false }).lean();
  if (!course) return { error: { status: 404, message: 'Không tìm thấy khóa học.' } };
  const enrollment = await Enrollment.findOne({ userId: user._id, courseId, status: { $in: ['active', 'completed'] } }).lean();
  if (!enrollment) return { error: { status: 403, message: 'Bạn cần đăng ký khóa học để tiếp tục.' } };
  return { course, enrollment };
}

async function getOrderedLessons(courseId) {
  const chapters = await Chapter.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean();
  const lessons = await Lesson.find({ courseId, isHidden: { $ne: true } }).sort({ order: 1, createdAt: 1 }).lean();
  const chapterOrder = new Map(chapters.map((chapter, index) => [chapter._id.toString(), index]));
  lessons.sort((a, b) => (chapterOrder.get(a.chapterId.toString()) ?? 0) - (chapterOrder.get(b.chapterId.toString()) ?? 0) || a.order - b.order || new Date(a.createdAt) - new Date(b.createdAt));
  return { chapters, lessons };
}

async function canAccess(lesson, lessons, progressMap) {
  if (lesson.isPreview) return true;
  const index = lessons.findIndex((item) => item._id.toString() === lesson._id.toString());
  return index <= 0 || Boolean(progressMap.get(lessons[index - 1]._id.toString())?.completed);
}

exports.getCourseLearningData = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'ID khóa học không hợp lệ.' });
    const access = await getEnrolledCourse(req.params.id, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    const [{ chapters, lessons }, progress] = await Promise.all([
      getOrderedLessons(req.params.id),
      LessonProgress.find({ userId: userId(req), courseId: req.params.id }).lean(),
    ]);
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    const lessonIds = new Set(lessons.map((lesson) => lesson._id.toString()));
    const validProgress = progress.filter((item) => lessonIds.has(item.lessonId.toString()));
    const completed = validProgress.filter((item) => item.completed).length;
    const lastViewed = validProgress.filter((item) => item.lastViewedAt).sort((a, b) => new Date(b.lastViewedAt) - new Date(a.lastViewedAt))[0];
    const chaptersWithLessons = chapters.map((chapter) => ({
      ...chapter,
      lessons: lessons.filter((lesson) => lesson.chapterId.toString() === chapter._id.toString()).map((lesson) => ({
        _id: lesson._id, title: lesson.title, order: lesson.order, duration: lesson.duration || 0, isPreview: lesson.isPreview,
        completed: Boolean(progressMap.get(lesson._id.toString())?.completed),
      })),
    }));
    return res.json({ data: {
      course: { _id: access.course._id, title: access.course.title },
      chapters: chaptersWithLessons,
      progress: { completed, total: lessons.length, percent: lessons.length ? Math.round(completed / lessons.length * 100) : 0 },
      lastLessonId: lastViewed?.lessonId || null,
    } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể tải nội dung khóa học.' });
  }
};

exports.getLessonContent = async (req, res) => {
  try {
    if (!validId(req.params.lessonId)) return res.status(400).json({ message: 'ID bài học không hợp lệ.' });
    const lesson = await Lesson.findOne({ _id: req.params.lessonId, isHidden: { $ne: true } }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const course = await Course.findOne({ _id: lesson.courseId, status: 'published', isDeleted: false }).select('title').lean();
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học.' });
    const enrollment = await Enrollment.findOne({ userId: userId(req), courseId: lesson.courseId, status: { $in: ['active', 'completed'] } }).lean();
    if (!enrollment && !lesson.isPreview) return res.status(403).json({ message: 'Bạn cần đăng ký khóa học để xem bài học này.' });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = enrollment ? await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean() : [];
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở khóa bài này.' });
    const quiz = await Quiz.findOne({ lessonId: lesson._id }).select('title description passScore timeLimit maxAttempts').lean();
    return res.json({ data: { ...lesson, courseTitle: course.title, quiz } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể tải bài học.' });
  }
};

exports.touchLesson = async (req, res) => {
  try {
    const { lessonId } = req.body;
    if (!validId(lessonId)) return res.status(400).json({ message: 'ID bài học không hợp lệ.' });
    const lesson = await Lesson.findOne({ _id: lessonId, isHidden: { $ne: true } }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const access = await getEnrolledCourse(lesson.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean();
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở khóa bài này.' });
    const saved = await LessonProgress.findOneAndUpdate(
      { userId: userId(req), courseId: lesson.courseId, lessonId },
      { $set: { lastViewedAt: new Date() }, $setOnInsert: { completed: false } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    return res.json({ data: saved });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể lưu vị trí học.' });
  }
};

exports.completeLesson = async (req, res) => {
  try {
    const { lessonId } = req.body;
    if (!validId(lessonId)) return res.status(400).json({ message: 'ID bài học không hợp lệ.' });
    const lesson = await Lesson.findOne({ _id: lessonId, isHidden: { $ne: true } }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const access = await getEnrolledCourse(lesson.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean();
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở khóa bài này.' });
    const now = new Date();
    const saved = await LessonProgress.findOneAndUpdate(
      { userId: userId(req), courseId: lesson.courseId, lessonId },
      { $set: { completed: true, completedAt: now, lastViewedAt: now } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    const completedLessons = await LessonProgress.countDocuments({ userId: userId(req), courseId: lesson.courseId, lessonId: { $in: lessons.map((item) => item._id) }, completed: true });
    if (lessons.length > 0 && completedLessons >= lessons.length) {
      await Enrollment.updateOne(
        { userId: userId(req), courseId: lesson.courseId, status: { $in: ['active', 'completed'] } },
        { $set: { status: 'completed', completedAt: now } },
      );
    }
    return res.json({ data: saved });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể cập nhật tiến độ bài học.' });
  }
};

exports.getLessonQuiz = async (req, res) => {
  try {
    if (!validId(req.params.quizId)) return res.status(400).json({ message: 'ID bài kiểm tra không hợp lệ.' });
    const quiz = await Quiz.findById(req.params.quizId).select('-questions').lean();
    if (!quiz) return res.status(404).json({ message: 'Không tìm thấy bài kiểm tra.' });
    const access = await getEnrolledCourse(quiz.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    return res.json({ data: quiz });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể tải bài kiểm tra.' });
  }
};
