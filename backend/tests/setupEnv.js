// Tests run against a real local MongoDB (separate database). Override with MONGODB_URI_TEST.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/real-time-chat-test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.COOKIE_SECRET = 'test-cookie-secret';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.STORAGE_PROVIDER = 'local';
process.env.PUBLIC_URL = 'http://localhost:5999';
