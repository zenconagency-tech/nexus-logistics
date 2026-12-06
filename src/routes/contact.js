const express = require('express');
const rateLimit = require('express-rate-limit');
const { HttpError, asyncHandler } = require('../utils/http');

const router = express.Router();
const messages = [];

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many messages. Please try again later.' },
});

const clean = (v, max = 500) => String(v || '').trim().slice(0, max);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

router.post('/', limiter, asyncHandler(async (req, res) => {
  const name = clean(req.body.name, 100);
  const email = clean(req.body.email, 200).toLowerCase();
  const phone = clean(req.body.phone, 40);
  const topic = clean(req.body.topic, 80);
  const message = clean(req.body.message, 4000);

  if (!name) throw new HttpError(400, 'Name is required.');
  if (!isEmail(email)) throw new HttpError(400, 'A valid email is required.');
  if (!message || message.length < 10) throw new HttpError(400, 'Message is required.');

  const entry = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name, email, phone, topic, message,
    created_at: new Date().toISOString(),
  };
  messages.push(entry);
  if (messages.length > 200) messages.shift();
  console.log('[contact] message received:', { id: entry.id, name, email, topic });

  res.status(201).json({ success: true, data: { id: entry.id }, message: 'Message received. We will get back to you soon.' });
}));

module.exports = router;
