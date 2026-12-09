const { Server } = require('socket.io');
const env = require('../config/env');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const chat = require('../services/chatService');
const { verifyToken, COOKIE_NAME, extractBearerToken } = require('../services/tokenService');
const { setIO, emitToUsers, presence } = require('../services/realtime');
const s = require('../middleware/schemas');
const { z } = require('zod');

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

const presenceQuery = z.object({ userIds: z.array(s.objectId).max(200) });

// Simple per-socket sliding-window limiter for chatty events.
function limiter(max, windowMs) {
  const hits = [];
  return () => {
    const now = Date.now();
    while (hits.length && now - hits[0] > windowMs) hits.shift();
    if (hits.length >= max) return false;
    hits.push(now);
    return true;
  };
}

// Wrap a handler: validate payload, catch errors, reply via ack.
function handle(socket, event, schema, fn, rateCheck) {
  socket.on(event, async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      if (rateCheck && !rateCheck()) return reply({ ok: false, error: 'Rate limit exceeded' });
      const data = schema ? schema.parse(payload || {}) : {};
      const result = await fn(data);
      reply({ ok: true, ...(result || {}) });
    } catch (err) {
      const message = err.issues ? 'Invalid payload' : err.status ? err.message : 'Server error';
      if (!err.issues && !err.status) console.error(`[socket:${event}]`, err);
      reply({ ok: false, error: message });
    }
  });
}

async function peersOf(userId) {
  const convs = await Conversation.find({ participants: userId }).select('participants').lean();
  const set = new Set();
  convs.forEach((c) => c.participants.forEach((p) => set.add(p.toString())));
  set.delete(userId);
  return [...set];
}

function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.allowedOrigins, credentials: true },
    maxHttpBufferSize: 1e5,
  });
  setIO(io);

  // Authenticate from the HttpOnly cookie or Socket.IO auth token during the handshake.
  io.use(async (socket, next) => {
    try {
      const raw = socket.handshake.headers.cookie;
      const token =
        (raw && parseCookies(raw)[COOKIE_NAME]) ||
        extractBearerToken(socket.handshake.auth && socket.handshake.auth.token) ||
        extractBearerToken(socket.handshake.headers && socket.handshake.headers.authorization);
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyToken(token);
      const user = await User.findById(payload.sub).select('_id');
      if (!user) return next(new Error('Authentication required'));
      socket.userId = user._id.toString(); // server-derived; never from client
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    socket.join(`user:${userId}`);
    const wentOnline = presence.connect(userId);
    const sendLimit = limiter(30, 10000);
    const typingLimit = limiter(40, 10000);

    // Register all event listeners synchronously before any async DB work
    handle(socket, 'join_conversation', s.socketConv, async ({ conversationId }) => {
      await chat.getConversationForMember(conversationId, userId);
      socket.join(`conv:${conversationId}`);
    });

    handle(socket, 'send_message', s.socketSend, async ({ conversationId, content, attachments, clientId }) => {
      const { message } = await chat.createMessage({ conversationId, senderId: userId, content, attachments });
      return { message, clientId };
    }, sendLimit);

    const typing = (event, flag) =>
      handle(socket, event, s.socketConv, async ({ conversationId }) => {
        const conv = await chat.getConversationForMember(conversationId, userId);
        emitToUsers(conv.participants, 'typing', { conversationId, userId, isTyping: flag }, userId);
      }, typingLimit);
    typing('typing_start', true);
    typing('typing_stop', false);

    handle(socket, 'message_delivered', s.socketMsg, ({ messageId }) => chat.markDelivered(messageId, userId).then(() => undefined));

    handle(socket, 'message_read', s.socketConv, async ({ conversationId }) => {
      const r = await chat.markRead(conversationId, userId);
      return { messageIds: r.messageIds };
    });

    handle(socket, 'presence_query', presenceQuery, ({ userIds }) => ({ online: presence.filterOnline(userIds) }));

    socket.on('disconnect', async () => {
      if (!presence.disconnect(userId)) return;
      try {
        const lastSeen = new Date();
        await User.updateOne({ _id: userId }, { lastSeen });
        emitToUsers(await peersOf(userId), 'user_offline', { userId, lastSeen });
      } catch (e) {
        console.error('[socket:disconnect]', e);
      }
    });

    try {
      const peers = await peersOf(userId);
      socket.emit('presence_list', { userIds: presence.filterOnline(peers) });
      if (wentOnline) emitToUsers(peers, 'user_online', { userId });
      await chat.markAllDelivered(userId);
    } catch (e) {
      console.error('[socket:connection]', e);
    }
  });

  return io;
}

module.exports = { initSockets };
