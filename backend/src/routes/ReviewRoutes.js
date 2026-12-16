const router = require('express').Router();
const authMiddleware = require('../middlewares/AuthMiddleware');
const adminMiddleware = require('../middlewares/AdminMiddleware');
const controller = require('../controllers/ReviewController');

router.get('/me', authMiddleware, controller.getMyReviews);
router.get('/course/:courseId', controller.getCourseReviews);
router.get('/course/:courseId/me', authMiddleware, controller.getMyCourseReview);
router.post('/', authMiddleware, controller.createOrUpdateReview);
router.delete('/:id', authMiddleware, controller.deleteMyReview);
router.patch('/:id/status', authMiddleware, adminMiddleware, controller.setReviewStatus);

module.exports = router;
