import { describe, it, expect } from 'vitest';

// We test the utility functions in isolation
describe('HttpError', () => {
  it('should create error with status and message', () => {
    const { HttpError } = require('../src/utils/http');
    const err = new HttpError(404, 'Not found');
    expect(err.status).toBe(404);
    expect(err.message).toBe('Not found');
    expect(err).toBeInstanceOf(Error);
  });

  it('should include details when provided', () => {
    const { HttpError } = require('../src/utils/http');
    const details = [{ field: 'email', msg: 'Invalid' }];
    const err = new HttpError(400, 'Validation failed', details);
    expect(err.details).toEqual(details);
  });
});

describe('password utility', () => {
  it('should detect weak passwords', () => {
    const { passwordPolicy } = require('../src/utils/password');
    expect(passwordPolicy('abc').length).toBeGreaterThan(0);
    expect(passwordPolicy('password123').length).toBe(0);
  });

  it('should hash and compare passwords', async () => {
    const { hashPassword, comparePassword } = require('../src/utils/password');
    const hash = await hashPassword('testPass123');
    expect(hash).not.toBe('testPass123');
    expect(await comparePassword('testPass123', hash)).toBe(true);
    expect(await comparePassword('wrong', hash)).toBe(false);
  });
});

describe('token utility', () => {
  it('should sign and verify tokens', () => {
    const { signToken, verifyToken } = require('../src/utils/tokens');
    const payload = { sub: '123', role: 'user' };
    const token = signToken(payload);
    expect(typeof token).toBe('string');

    const decoded = verifyToken(token);
    expect(decoded.sub).toBe('123');
    expect(decoded.role).toBe('user');
  });

  it('should generate random tokens', () => {
    const { generateRandomToken } = require('../src/utils/tokens');
    const token = generateRandomToken(16);
    expect(token.length).toBe(32); // hex: 16 bytes = 32 chars
  });
});

describe('http response helpers', () => {
  it('should create error handler responses', () => {
    const { HttpError } = require('../src/utils/http');
    const err = new HttpError(500, 'Server error');
    expect(err.status).toBe(500);
    expect(err.message).toBe('Server error');
  });
});

describe('barcode utility', () => {
  const { qrDataUrl, qrSvg } = require('../src/utils/barcode');

  it('generates a PNG data URL for a tracking id', async () => {
    const url = await qrDataUrl('NX-12345678');
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(url.length).toBeGreaterThan(200);
  });

  it('generates an SVG string for a tracking id', async () => {
    const svg = await qrSvg('NX-12345678');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });
});

describe('tracking id utility', () => {
  const ids = require('../src/utils/ids');

  it('generates and validates NX-XXXXXXXX ids', () => {
    const id = ids.generateTrackingId();
    expect(id).toMatch(/^NX-\d{8}$/);
    expect(ids.isValidTrackingId(id)).toBe(true);
  });

  it('normalizes and rejects malformed tracking ids', () => {
    expect(ids.normalizeTrackingId(' nx-12345678 ')).toBe('NX-12345678');
    expect(ids.isValidTrackingId('NX-1234567')).toBe(false);
    expect(ids.isValidTrackingId('NX-123456789')).toBe(false);
    expect(ids.isValidTrackingId('AB-12345678')).toBe(false);
  });

  it('normalizes service tiers', () => {
    expect(ids.normalizeServiceTier('express')).toBe('Express Priority');
    expect(ids.normalizeServiceTier('priority air')).toBe('Express Priority');
    expect(ids.normalizeServiceTier('ground')).toBe('Economy Route');
    expect(ids.normalizeServiceTier('')).toBe('Standard Flow');
    expect(ids.normalizeServiceTier('mystery')).toBe('Standard Flow');
  });

  it('estimates delivery dates by tier', () => {
    const from = new Date(2026, 0, 1, 12);
    expect(ids.estimateDelivery('Express Priority', from)).toContain('by 12:00 PM');

    const standard = new Date(from);
    standard.setDate(standard.getDate() + 2);
    expect(ids.estimateDelivery('Standard Flow', from)).toBe(
      standard.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' })
    );

    const economy = new Date(from);
    economy.setDate(economy.getDate() + 5);
    expect(ids.estimateDelivery('Economy Route', from)).toBe(
      economy.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' })
    );
  });
});
