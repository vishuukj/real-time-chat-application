const rateLimit = require('express-rate-limit');
const express = require('express');
const { validate, requireAuth } = require('../middleware/auth');
const s = require('../middleware/schemas');
const c = require('../controllers/authController');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts, please try again later' } },
});

router.post('/register', authLimiter, validate(s.register), c.register);
router.post('/login', authLimiter, validate(s.login), c.login);
router.post('/logout', c.logout);
router.get('/me', requireAuth, c.me);

module.exports = router;
