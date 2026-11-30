const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const adminController = require('../controllers/adminController');
const { adminRequired } = require('../middleware/auth');
const { HttpError, asyncHandler } = require('../utils/http');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many attempts.' },
});

const validate = (req, res, next) => {
  const { validationResult } = require('express-validator');
  const errors = validationResult(req);
  if (!errors.isEmpty()) return next(new HttpError(400, 'Validation failed', errors.array()));
  next();
};

router.post('/login', loginLimiter,
  [ body('username').isString().notEmpty(),
    body('password').isString().notEmpty() ],
  validate, asyncHandler(adminController.login));

router.post('/logout', asyncHandler(adminController.logout));

router.use(adminRequired);

router.post('/change-password',
  [ body('currentPassword').isString().notEmpty(),
    body('newPassword').isLength({ min: 6 }) ],
  validate, asyncHandler(adminController.changePassword));

router.get('/shipments', asyncHandler(adminController.getShipments));
router.post('/shipments/bulk-status', asyncHandler(adminController.bulkUpdateStatus));
router.get('/shipments/:id', asyncHandler(adminController.getShipment));
router.post('/shipments', asyncHandler(adminController.createShipment));
router.put('/shipments/:id', asyncHandler(adminController.updateShipment));
router.delete('/shipments/:id', asyncHandler(adminController.deleteShipment));
router.post('/shipments/:id/events', asyncHandler(adminController.createEvent));
router.put('/shipments/:id/events/:eventId', asyncHandler(adminController.updateEvent));
router.delete('/shipments/:id/events/:eventId', asyncHandler(adminController.deleteEvent));
router.get('/stats', asyncHandler(adminController.getStats));
router.get('/users', asyncHandler(adminController.getUsers));
router.put('/users/:id', asyncHandler(adminController.updateUser));
router.delete('/users/:id', asyncHandler(adminController.deleteUser));
router.get('/settings', asyncHandler(adminController.getSettings));
router.put('/settings', asyncHandler(adminController.updateSettings));

module.exports = router;
