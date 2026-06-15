class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const notFound = (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
};

const errorHandler = (err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  const payload = { success: false, message: err.message || 'Internal server error' };
  if (err.details) payload.details = err.details;
  if (!config.isProduction && status >= 500) payload.error = err.stack;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json(payload);
};

const config = require('../config');

const sendOk = (res, data, message) => {
  const payload = { success: true, data };
  if (message) payload.message = message;
  res.status(200).json(payload);
};

const sendCreated = (res, data, message) => {
  const payload = { success: true, data };
  if (message) payload.message = message;
  res.status(201).json(payload);
};

module.exports = { HttpError, asyncHandler, notFound, errorHandler, sendOk, sendCreated };
