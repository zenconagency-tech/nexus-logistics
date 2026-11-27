const express = require('express');
const shipmentController = require('../controllers/shipmentController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/http');

const router = express.Router();

router.use(authRequired);

router.post('/', asyncHandler(shipmentController.create));
router.get('/', asyncHandler(shipmentController.list));
router.get('/:id', asyncHandler(shipmentController.get));
router.post('/:id/cancel', asyncHandler(shipmentController.cancel));
router.get('/:id/label', asyncHandler(shipmentController.label));

module.exports = router;
