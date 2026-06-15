const express = require('express');
const ratesController = require('../controllers/ratesController');
const { asyncHandler } = require('../utils/http');

const router = express.Router();

router.get('/', asyncHandler(ratesController.getRates));

module.exports = router;
