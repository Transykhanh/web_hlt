const express = require('express');
const router = express.Router();
const requireAuth = require('../middlewares/AuthMiddleware');
const ctrl = require('../controllers/enrollmentController');

router.post('/', requireAuth, ctrl.enrollFreeCourse);
router.delete('/:courseId', requireAuth, ctrl.cancelFreeEnrollment);
router.get('/me', requireAuth, ctrl.getMyEnrollment);
router.get('/me/all', requireAuth, ctrl.getMyEnrollments);

module.exports = router;
