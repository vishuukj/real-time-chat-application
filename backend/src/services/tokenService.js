const jwt = require('jsonwebtoken');
const env = require('../config/env');

const COOKIE_NAME = 'rtc_token';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET); // throws if invalid/expired
}

function cookieOptions() {
  // Cross-site deployments (frontend and API on different sites) need SameSite=None + Secure.
  const sameSite = process.env.COOKIE_SAMESITE || (env.isProd ? 'none' : 'lax');
  return {
    httpOnly: true,
    secure: env.isProd || sameSite === 'none',
    sameSite,
    maxAge: MAX_AGE_MS,
    path: '/',
  };
}

function setAuthCookie(res, userId) {
  const token = signToken(userId);
  res.cookie(COOKIE_NAME, token, cookieOptions());
  return token;
}

function clearAuthCookie(res) {
  const opts = cookieOptions();
  delete opts.maxAge;
  res.clearCookie(COOKIE_NAME, opts);
}

function extractBearerToken(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith('bearer ')) {
    return trimmed.slice(7).trim() || null;
  }
  return trimmed || null;
}

module.exports = {
  COOKIE_NAME,
  signToken,
  verifyToken,
  setAuthCookie,
  clearAuthCookie,
  extractBearerToken,
};
