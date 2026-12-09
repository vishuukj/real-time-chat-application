const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const { userRouter, convRouter, msgRouter, groupRouter, uploadRouter } = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./services/storageService');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.isProd) app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin(origin, cb) {
      const normalized = origin ? origin.replace(/\/+$/, '') : '';
      if (!origin || env.allowedOrigins.includes(normalized)) return cb(null, true);
      cb(null, false);
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '20kb' }));
  // Strip $-prefixed keys from incoming objects to prevent NoSQL operator injection
  app.use((req, _res, next) => {
    const clean = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      for (const key of Object.keys(obj)) {
        if (key.startsWith('$') || key.includes('.')) {
          delete obj[key];
        } else if (typeof obj[key] === 'object') {
          clean(obj[key]);
        }
      }
    };
    clean(req.body);
    clean(req.params);
    next();
  });
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(rateLimit({
    windowMs: 60 * 1000,
    limit: env.NODE_ENV === 'test' ? 100000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many requests' } },
  }));

  // Locally stored uploads (only used when STORAGE_PROVIDER=local). Never render as HTML.
  app.use('/uploads', express.static(UPLOAD_DIR, {
    index: false,
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/auth', authRoutes);
  app.use('/users', userRouter);
  app.use('/conversations', convRouter);
  app.use('/messages', msgRouter);
  app.use('/groups', groupRouter);
  app.use('/uploads', uploadRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
