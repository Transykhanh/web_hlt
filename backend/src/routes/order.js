const express = require('express');
const router = express.Router();
const requireAuth = require('../middlewares/AuthMiddleware');
const ctrl = require('../controllers/orderController');

router.post('/', requireAuth, ctrl.createOrder);
router.get('/me', requireAuth, ctrl.getMyOrders);
router.get('/:id', requireAuth, ctrl.getOrder);
router.post('/:id/pay', requireAuth, ctrl.payOrder);
router.post('/:id/cancel', requireAuth, ctrl.cancelOrder);

module.exports = router;
