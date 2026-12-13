const router = require('express').Router();
const getCourses = require('../controllers/CourseController').getCourses;
const adminController = require('../controllers/AdminCourseController');
const authMiddleware = require('../middlewares/AuthMiddleware');
const adminMiddleware = require('../middlewares/AdminMiddleware');

router.get('/courses', getCourses);

router.use('/admin/courses', authMiddleware, adminMiddleware);
router.get('/admin/categories', authMiddleware, adminMiddleware, adminController.getAdminCategories);
router.get('/admin/courses', adminController.getAdminCourses);
router.post('/admin/courses', adminController.createCourse);
router.put('/admin/courses/:id', adminController.updateCourse);
router.patch('/admin/courses/:id/status', adminController.updateCourseStatus);
router.delete('/admin/courses/:id', adminController.deleteCourse);

module.exports = router;
