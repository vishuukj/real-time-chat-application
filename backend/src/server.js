const http = require('http');
const mongoose = require('mongoose');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { initSockets } = require('./sockets');

async function start() {
  await connectDB();
  // ensure indexes exist before serving traffic
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const app = createApp();
  const server = http.createServer(app);
  initSockets(server);
  server.listen(env.PORT, () => console.log(`API + Socket.IO listening on :${env.PORT} (${env.NODE_ENV})`));

  const shutdown = () => {
    server.close(() => mongoose.connection.close().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = { start };
