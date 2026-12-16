const router = require('express').Router();
const getCourses = require('../controllers/CourseController').getCourses;
const getCourseById = require('../controllers/CourseController').getCourseById;
const getMyReviews = require('../controllers/CourseController').getMyReviews;
const adminController = require('../controllers/AdminCourseController');
const authMiddleware = require('../middlewares/AuthMiddleware');
const adminMiddleware = require('../middlewares/AdminMiddleware');
const requireInstructor = require('../middlewares/requireInstructor');
const instructorController = require('../controllers/InstructorCourseController');
const adminDashboardController = require('../controllers/AdminDashboardController');
const learningController = require('../controllers/LearningController');

router.get('/courses', getCourses);
router.get('/reviews/me', authMiddleware, getMyReviews);
router.get('/courses/:id/learn', authMiddleware, learningController.getCourseLearningData);
router.get('/courses/:id', getCourseById);
router.get('/lessons/:lessonId/content', authMiddleware, learningController.getLessonContent);
router.post('/lesson-progress/touch', authMiddleware, learningController.touchLesson);
router.post('/lesson-progress', authMiddleware, learningController.completeLesson);
router.get('/quizzes/:quizId', authMiddleware, learningController.getLessonQuiz);
router.post('/quiz-results', authMiddleware, learningController.submitQuizResult);

router.get('/instructor/categories', authMiddleware, requireInstructor, instructorController.getCategories);
router.get('/instructor/dashboard', authMiddleware, requireInstructor, instructorController.getDashboard);
router.get('/instructor/courses', authMiddleware, requireInstructor, instructorController.listCourses);
router.get('/instructor/courses/:id', authMiddleware, requireInstructor, instructorController.getCourse);
router.post('/instructor/courses', authMiddleware, requireInstructor, instructorController.createCourse);
router.put('/instructor/courses/:id', authMiddleware, requireInstructor, instructorController.updateCourse);
router.delete('/instructor/courses/:id', authMiddleware, requireInstructor, instructorController.deleteCourse);
router.post('/instructor/courses/:id/submit', authMiddleware, requireInstructor, instructorController.submitCourse);
router.post('/instructor/courses/:id/withdraw', authMiddleware, requireInstructor, instructorController.withdrawCourse);
router.post('/instructor/courses/:id/chapters', authMiddleware, requireInstructor, instructorController.addChapter);
router.post('/instructor/courses/:id/lessons', authMiddleware, requireInstructor, instructorController.addLesson);
router.patch('/instructor/courses/:id/lessons/:lessonId', authMiddleware, requireInstructor, instructorController.updateLesson);
router.get('/instructor/stats', authMiddleware, requireInstructor, instructorController.getStats);

router.get('/admin/dashboard', authMiddleware, adminMiddleware, adminDashboardController.getDashboard);
router.get('/admin/changes/pending', authMiddleware, adminMiddleware, instructorController.pendingCourseChanges);
router.post('/admin/changes/:type/:id/:action', authMiddleware, adminMiddleware, instructorController.reviewCourseChange);
router.use('/admin/courses', authMiddleware, adminMiddleware);
router.get('/admin/courses/pending', authMiddleware, adminMiddleware, instructorController.pendingCourses);
router.post('/admin/courses/:id/:action', authMiddleware, adminMiddleware, instructorController.reviewCourse);
router.get('/admin/categories', authMiddleware, adminMiddleware, adminController.getAdminCategories);
router.get('/admin/instructors', authMiddleware, adminMiddleware, adminController.getAdminInstructors);
router.get('/admin/courses', adminController.getAdminCourses);
router.patch('/admin/courses/:id/status', adminController.updateCourseStatus);
router.delete('/admin/courses/:id', adminController.deleteCourse);

module.exports = router;
