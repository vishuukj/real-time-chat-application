const User = require('../models/User');
const { verifyToken, COOKIE_NAME, extractBearerToken } = require('../services/tokenService');
const { ApiError, asyncHandler } = require('./errorHandler');

const requireAuth = asyncHandler(async (req, res, next) => {
  const token =
    (req.cookies && req.cookies[COOKIE_NAME]) ||
    extractBearerToken(req.headers && req.headers.authorization);
  if (!token) throw new ApiError(401, 'Authentication required');
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new ApiError(401, 'Invalid or expired session');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Invalid or expired session');
  req.user = user;
  next();
});

// validate(schema, 'body' | 'query')
const validate = (schema, source = 'body') => (req, res, next) => {
  const parsed = schema.safeParse(req[source]);
  if (!parsed.success) return next(parsed.error);
  req.valid = { ...(req.valid || {}), [source]: parsed.data };
  next();
};

module.exports = { requireAuth, validate };
