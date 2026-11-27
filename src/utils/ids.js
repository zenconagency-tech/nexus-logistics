const crypto = require('crypto');

const TRACKING_PREFIX = 'NX-';

const generateTrackingId = () => {
  let digits = '';
  for (let i = 0; i < 8; i++) digits += crypto.randomInt(0, 10);
  return `${TRACKING_PREFIX}${digits}`;
};

const normalizeTrackingId = (value) => String(value || '').trim().toUpperCase();

const isValidTrackingId = (value) => /^NX-\d{8}$/.test(normalizeTrackingId(value));

const SERVICE_TIERS = ['Economy Route', 'Standard Flow', 'Express Priority'];

const normalizeServiceTier = (value) => {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return 'Standard Flow';
  if (raw.includes('express') || raw.includes('priority')) return 'Express Priority';
  if (raw.includes('economy') || raw.includes('ground')) return 'Economy Route';
  if (raw.includes('standard') || raw.includes('flow')) return 'Standard Flow';
  const match = SERVICE_TIERS.find((tier) => tier.toLowerCase() === raw);
  return match || 'Standard Flow';
};

const estimateDelivery = (serviceTier, from = new Date()) => {
  const tier = normalizeServiceTier(serviceTier);
  const date = new Date(from.getTime());

  if (tier === 'Express Priority') {
    date.setDate(date.getDate() + 1);
    return `${date.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' })} by 12:00 PM`;
  }

  const days = tier === 'Standard Flow' ? 2 : 5;
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
};

module.exports = {
  TRACKING_PREFIX,
  SERVICE_TIERS,
  generateTrackingId,
  normalizeTrackingId,
  isValidTrackingId,
  normalizeServiceTier,
  estimateDelivery,
};
