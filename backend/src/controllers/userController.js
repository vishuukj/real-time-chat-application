const User = require('../models/User');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.search = asyncHandler(async (req, res) => {
  const { q } = req.valid.query;
  const rx = new RegExp(escapeRegex(q), 'i');
  const users = await User.find({ _id: { $ne: req.user._id }, $or: [{ name: rx }, { username: rx }] })
    .select('name username avatar lastSeen')
    .limit(20);
  res.json({ users: users.map((u) => u.toPublic()) });
});

exports.getProfile = (req, res) => res.json({ user: req.user.toSelf() });

exports.updateProfile = asyncHandler(async (req, res) => {
  const updates = req.valid.body;
  if (updates.avatar && !require('../services/storageService').isTrustedUrl(updates.avatar)) {
    throw new ApiError(400, 'Avatar must be an uploaded image');
  }
  if (updates.username && updates.username !== req.user.username) {
    const taken = await User.findOne({ username: updates.username }).lean();
    if (taken) throw new ApiError(409, 'Username already taken');
  }
  Object.assign(req.user, updates);
  await req.user.save();
  res.json({ user: req.user.toSelf() });
});
