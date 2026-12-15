const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/stripeWebhookController');

// Webhook route phải nhận RAW body, không qua express.json()
router.post('/stripe', express.raw({ type: 'application/json' }), ctrl.stripeWebhook);

module.exports = router;