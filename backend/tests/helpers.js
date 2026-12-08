const http = require('http');
const mongoose = require('mongoose');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');
const { connectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { initSockets } = require('../src/sockets');

let server;
let port;

async function setup() {
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const app = createApp();
  server = http.createServer(app);
  const io = initSockets(server);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
  return { app, io };
}

async function teardown(io) {
  io.close();
  await new Promise((r) => server.close(r));
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
}

// Registers a user and returns { agent (cookie-carrying), user, cookie }
async function registerUser(app, name) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/register').send({
    name: name, username: name.toLowerCase(), email: `${name.toLowerCase()}@test.dev`, password: 'password123',
  });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  const cookie = res.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
  return { agent, user: res.body.user, cookie };
}

function connectSocket(cookie) {
  return new Promise((resolve, reject) => {
    const s = ioClient(`http://localhost:${port}`, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

const emitAck = (socket, event, payload) => new Promise((r) => socket.emit(event, payload, r));
const waitFor = (socket, event) => new Promise((r) => socket.once(event, r));

module.exports = { setup, teardown, registerUser, connectSocket, emitAck, waitFor, getPort: () => port };
