const express = require('express');
const trackingController = require('../controllers/trackingController');
const { asyncHandler } = require('../utils/http');

const router = express.Router();

router.get('/:id', asyncHandler(trackingController.track));

module.exports = router;
