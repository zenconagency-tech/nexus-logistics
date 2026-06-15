const config = require('../config');
const { verifyToken } = require('../utils/tokens');
const { Admin, Users } = require('../models');
const { HttpError } = require('../utils/http');

const USER_COOKIE = config.jwt.cookieName;
const ADMIN_COOKIE = config.jwt.adminCookieName;

const extractToken = (req, cookieName) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies[cookieName]) return req.cookies[cookieName];
  return null;
};

const authRequired = async (req, res, next) => {
  try {
    const token = extractToken(req, USER_COOKIE);
    if (!token) throw new HttpError(401, 'Authentication required');

    let decoded;
    try { decoded = verifyToken(token); }
    catch (_) { throw new HttpError(401, 'Invalid or expired token'); }
    if (decoded.role && decoded.role !== 'user') throw new HttpError(401, 'Invalid token');

    const user = await Users.findById(decoded.sub);
    if (!user) throw new HttpError(401, 'User no longer exists');
    if (user.is_restricted) throw new HttpError(403, 'Account restricted');

    req.user = user;
    next();
  } catch (err) { next(err); }
};

const adminRequired = async (req, res, next) => {
  try {
    const token = extractToken(req, ADMIN_COOKIE);
    if (!token) throw new HttpError(401, 'Admin authentication required');

    let decoded;
    try { decoded = verifyToken(token); }
    catch (_) { throw new HttpError(401, 'Invalid or expired admin token'); }
    if (decoded.role !== 'admin') throw new HttpError(403, 'Admin privileges required');

    const admin = await Admin.findById(decoded.sub);
    if (!admin) throw new HttpError(401, 'Admin no longer exists');

    req.admin = admin;
    next();
  } catch (err) { next(err); }
};

module.exports = { authRequired, adminRequired };
