const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { setAuthCookie, clearAuthCookie } = require('../services/tokenService');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

exports.register = asyncHandler(async (req, res) => {
  const { name, username, email, password } = req.valid.body;
  const exists = await User.findOne({ $or: [{ email }, { username }] }).lean();
  if (exists) throw new ApiError(409, exists.email === email ? 'Email already registered' : 'Username already taken');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, username, email, passwordHash });
  const token = setAuthCookie(res, user._id);
  res.status(201).json({ user: user.toSelf(), token });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  // constant-ish time compare to avoid user enumeration
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw new ApiError(401, 'Invalid email or password');
  const token = setAuthCookie(res, user._id);
  res.json({ user: user.toSelf(), token });
});

exports.logout = (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
};

exports.me = (req, res) => res.json({ user: req.user.toSelf() });
