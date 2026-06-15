const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config');

const signToken = (payload, expiresIn) => {
  return jwt.sign(payload, config.jwt.secret, { expiresIn: expiresIn || config.jwt.expiresIn });
};

const verifyToken = (token) => {
  return jwt.verify(token, config.jwt.secret);
};

const generateRandomToken = (bytes = 32) => {
  return crypto.randomBytes(bytes).toString('hex');
};

module.exports = { signToken, verifyToken, generateRandomToken };
