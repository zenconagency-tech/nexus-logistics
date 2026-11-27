const config = require('../config');
const { Users } = require('../models');
const { hashPassword, comparePassword, passwordPolicy } = require('../utils/password');
const { signToken } = require('../utils/tokens');
const { sendOk, sendCreated, HttpError } = require('../utils/http');

const USER_COOKIE = config.jwt.cookieName;

const setAuthCookie = (res, token) => {
  res.cookie(USER_COOKIE, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

const safeUser = (u) => {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
};

module.exports = {
  async register(req, res) {
    const { email, password, fullName } = req.body;

    const policyErrors = passwordPolicy(password);
    if (policyErrors.length) throw new HttpError(400, policyErrors.join('. '));

    const existing = await Users.findByEmail(email);
    if (existing) throw new HttpError(409, 'An account with that email already exists');

    const passwordHash = await hashPassword(password);
    const user = await Users.create({ email, passwordHash, fullName });

    const token = signToken({ sub: user.id, email: user.email, role: 'user' });
    setAuthCookie(res, token);
    return sendCreated(res, { user: safeUser(user), token }, 'Account created.');
  },

  async me(req, res) {
    return sendOk(res, { user: safeUser(req.user) });
  },

  async login(req, res) {
    const { email, password } = req.body;
    const user = await Users.findByEmail(email);
    if (!user) throw new HttpError(401, 'Invalid email or password');

    const ok = await comparePassword(password, user.password_hash);
    if (!ok) throw new HttpError(401, 'Invalid email or password');
    if (user.is_restricted) throw new HttpError(403, 'Account restricted. Contact support.');

    await Users.updateLastLogin(user.id);
    const token = signToken({ sub: user.id, email: user.email, role: 'user' });
    setAuthCookie(res, token);
    return sendOk(res, { user: safeUser(user), token }, 'Logged in.');
  },

  async logout(req, res) {
    res.clearCookie(USER_COOKIE);
    return sendOk(res, { loggedOut: true }, 'Logged out.');
  },
};
