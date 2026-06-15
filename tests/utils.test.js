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
