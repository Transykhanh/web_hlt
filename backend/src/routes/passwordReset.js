const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/passwordResetController');

router.post('/forgot-password', ctrl.requestOtp);
router.post('/verify-otp', ctrl.verifyOtp);
router.post('/reset-password', ctrl.resetPassword);

module.exports = router;