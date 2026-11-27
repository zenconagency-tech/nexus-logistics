const express = require('express');
const rateLimit = require('express-rate-limit');
const trackingController = require('../controllers/trackingController');
const { asyncHandler } = require('../utils/http');

const router = express.Router();

const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many tracking lookups. Please slow down.' },
});

router.get('/:id', trackLimiter, asyncHandler(trackingController.track));

module.exports = router;
