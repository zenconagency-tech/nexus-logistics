const bcrypt = require('bcrypt');
const SALT_ROUNDS = 12;

const hashPassword = async (password) => bcrypt.hash(password, SALT_ROUNDS);
const comparePassword = async (password, hash) => bcrypt.compare(password, hash);

const passwordPolicy = (password) => {
  const errors = [];
  if (!password || password.length < 8) errors.push('Password must be at least 8 characters');
  return errors;
};

module.exports = { hashPassword, comparePassword, passwordPolicy };
