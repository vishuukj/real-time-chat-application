require('dotenv').config();

const isProd = process.env.NODE_ENV === 'production';

function required(name, fallback) {
  const v = process.env[name] || fallback;
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd,
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI: required('MONGODB_URI', isProd ? undefined : 'mongodb://127.0.0.1:27017/real-time-chat'),
  JWT_SECRET: required('JWT_SECRET', isProd ? undefined : 'dev-only-insecure-secret-change-me'),
  COOKIE_SECRET: required('COOKIE_SECRET', isProd ? undefined : 'dev-only-cookie-secret'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  FRONTEND_URL: (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  // Optional: comma-separated extra allowed origins
  EXTRA_ORIGINS: (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || 'local', // local | cloudinary
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  PUBLIC_URL: (
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `http://localhost:${Number(process.env.PORT) || 5000}`
  ).replace(/\/+$/, ''),
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || 5,
};

if (isProd && env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

env.allowedOrigins = [
  env.FRONTEND_URL,
  ...(isProd ? [] : ['http://localhost:3000', 'http://localhost:3001']),
  ...env.EXTRA_ORIGINS,
];

module.exports = env;
