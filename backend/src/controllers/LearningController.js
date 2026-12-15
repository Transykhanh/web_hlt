const mongoose = require('mongoose');
const Course = require('../models/Course');
const Chapter = require('../models/Chapter');
const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const Quiz = require('../models/Quiz');
const Question = require('../models/Question');
const QuizResult = require('../models/QuizResult');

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
  const approvalFilter = { $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] };
  const chapters = await Chapter.find({ courseId, ...approvalFilter }).sort({ order: 1, createdAt: 1 }).lean();
  const chaptersWithLessons = chapters.map((chapter) => chapter._id);
  const lessons = await Lesson.find({ courseId, chapterId: { $in: chaptersWithLessons }, isHidden: { $ne: true }, ...approvalFilter }).sort({ order: 1, createdAt: 1 }).lean();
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
    const lesson = await Lesson.findOne({ _id: req.params.lessonId, isHidden: { $ne: true }, $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const course = await Course.findOne({ _id: lesson.courseId, status: 'published', isDeleted: false }).select('title').lean();
    if (!course) return res.status(404).json({ message: 'Không tìm thấy khóa học.' });
    const enrollment = await Enrollment.findOne({ userId: userId(req), courseId: lesson.courseId, status: { $in: ['active', 'completed'] } }).lean();
    if (!enrollment && !lesson.isPreview) return res.status(403).json({ message: 'Bạn cần đăng ký khóa học để xem bài học này.' });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = enrollment ? await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean() : [];
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!lessons.some((item) => item._id.toString() === lesson._id.toString())) return res.status(404).json({ message: 'Bài học chưa được duyệt hoặc không còn khả dụng.' });
    if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở khóa bài này.' });
    const quiz = await Quiz.findOne({ lessonId: lesson._id }).select('title description passScore timeLimit maxAttempts').lean();
    if (quiz) {
      const attempts = await QuizResult.find({ quizId: quiz._id, userId: userId(req) })
        .select('attempt score passed submittedAt').sort({ attempt: -1 }).lean();
      quiz.myResult = attempts[0] || null;
      quiz.attemptsUsed = attempts.length;
    }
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
    const lesson = await Lesson.findOne({ _id: lessonId, isHidden: { $ne: true }, $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const access = await getEnrolledCourse(lesson.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean();
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!lessons.some((item) => item._id.toString() === lesson._id.toString())) return res.status(404).json({ message: 'Bài học chưa được duyệt hoặc không còn khả dụng.' });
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
    const lesson = await Lesson.findOne({ _id: lessonId, isHidden: { $ne: true }, $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }).lean();
    if (!lesson) return res.status(404).json({ message: 'Không tìm thấy bài học.' });
    const access = await getEnrolledCourse(lesson.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    const { lessons } = await getOrderedLessons(lesson.courseId);
    const progress = await LessonProgress.find({ userId: userId(req), courseId: lesson.courseId }).lean();
    const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
    if (!lessons.some((item) => item._id.toString() === lesson._id.toString())) return res.status(404).json({ message: 'Bài học chưa được duyệt hoặc không còn khả dụng.' });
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
    const quiz = await Quiz.findById(req.params.quizId).lean();
    if (!quiz) return res.status(404).json({ message: 'Không tìm thấy bài kiểm tra.' });
    const access = await getEnrolledCourse(quiz.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    if (quiz.lessonId) {
      const lesson = await Lesson.findOne({ _id: quiz.lessonId, isHidden: { $ne: true }, $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }).lean();
      if (!lesson) return res.status(404).json({ message: 'Bài học chứa bài kiểm tra không còn khả dụng.' });
      const [{ lessons }, progress] = await Promise.all([
        getOrderedLessons(quiz.courseId),
        LessonProgress.find({ userId: userId(req), courseId: quiz.courseId }).lean(),
      ]);
      const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
      if (!lessons.some((item) => item._id.toString() === lesson._id.toString())) return res.status(404).json({ message: 'Bài kiểm tra chưa được duyệt hoặc không còn khả dụng.' });
      if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở bài kiểm tra.' });
    }
    const [questions, attempts] = await Promise.all([
      Question.find({ quizId: quiz._id }).select('type content options points order').sort({ order: 1, _id: 1 }).lean(),
      QuizResult.find({ quizId: quiz._id, userId: userId(req) }).select('attempt score passed submittedAt').sort({ attempt: -1 }).lean(),
    ]);
    return res.json({ data: { ...quiz, questions, myAttempts: attempts } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể tải bài kiểm tra.' });
  }
};

const sameAnswer = (selected, correct) => {
  if (Array.isArray(correct)) {
    if (!Array.isArray(selected)) return false;
    const left = [...new Set(selected.map(String))].sort();
    const right = [...new Set(correct.map(String))].sort();
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }
  return selected !== undefined && selected !== null && String(selected) === String(correct);
};

exports.submitQuizResult = async (req, res) => {
  try {
    const { quizId, answers } = req.body || {};
    if (!validId(quizId) || !Array.isArray(answers)) return res.status(400).json({ message: 'Dữ liệu bài làm không hợp lệ.' });
    const quiz = await Quiz.findById(quizId).lean();
    if (!quiz) return res.status(404).json({ message: 'Không tìm thấy bài kiểm tra.' });
    const access = await getEnrolledCourse(quiz.courseId, req.user);
    if (access.error) return res.status(access.error.status).json({ message: access.error.message });
    if (quiz.lessonId) {
      const lesson = await Lesson.findOne({ _id: quiz.lessonId, isHidden: { $ne: true }, $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }).lean();
      if (!lesson) return res.status(404).json({ message: 'Bài học chứa bài kiểm tra không còn khả dụng.' });
      const [{ lessons }, progress] = await Promise.all([
        getOrderedLessons(quiz.courseId),
        LessonProgress.find({ userId: userId(req), courseId: quiz.courseId }).lean(),
      ]);
      const progressMap = new Map(progress.map((item) => [item.lessonId.toString(), item]));
      if (!lessons.some((item) => item._id.toString() === lesson._id.toString())) return res.status(404).json({ message: 'Bài kiểm tra chưa được duyệt hoặc không còn khả dụng.' });
      if (!(await canAccess(lesson, lessons, progressMap))) return res.status(403).json({ message: 'Hoàn thành bài học trước để mở bài kiểm tra.' });
    }

    const [questions, attempts] = await Promise.all([
      Question.find({ quizId: quiz._id }).sort({ order: 1, _id: 1 }).lean(),
      QuizResult.countDocuments({ quizId: quiz._id, userId: userId(req) }),
    ]);
    if (!questions.length) return res.status(409).json({ message: 'Bài kiểm tra chưa có câu hỏi.' });
    if (attempts >= (quiz.maxAttempts || 3)) return res.status(409).json({ message: 'Bạn đã sử dụng hết số lượt làm bài.' });
    const questionIds = new Set(questions.map((question) => question._id.toString()));
    const submitted = new Map();
    for (const item of answers) {
      if (!item || !validId(item.questionId) || !questionIds.has(String(item.questionId)) || submitted.has(String(item.questionId))) {
        return res.status(400).json({ message: 'Danh sách câu trả lời không hợp lệ.' });
      }
      submitted.set(String(item.questionId), item.selected);
    }

    const totalPoints = questions.reduce((sum, question) => sum + Math.max(0, Number(question.points) || 0), 0);
    const reviewedAnswers = questions.map((question) => {
      const selected = submitted.get(question._id.toString());
      const isCorrect = sameAnswer(selected, question.correctAnswer);
      return { questionId: question._id, selected: selected ?? null, correctAnswer: question.correctAnswer, isCorrect, explanation: question.explanation || '' };
    });
    const earnedPoints = questions.reduce((sum, question, index) => sum + (reviewedAnswers[index].isCorrect ? Math.max(0, Number(question.points) || 0) : 0), 0);
    const score = totalPoints ? Math.round(earnedPoints / totalPoints * 100) : 0;
    const passed = totalPoints > 0 && score >= Number(quiz.passScore || 0);
    const attempt = attempts + 1;
    const submittedAt = new Date();
    await QuizResult.create({
      quizId: quiz._id, userId: userId(req), attempt, score, passed, submittedAt,
      answers: reviewedAnswers.map(({ questionId, selected, isCorrect }) => ({ questionId, selected, isCorrect })),
    });
    return res.json({ data: { score, passed, attempt, attemptsUsed: attempt, maxAttempts: quiz.maxAttempts || 3, submittedAt, answers: reviewedAnswers } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Không thể lưu kết quả bài kiểm tra.' });
  }
};
