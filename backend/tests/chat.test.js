const { setup, teardown, registerUser, connectSocket, emitAck, waitFor } = require('./helpers');

let ctx; let alice; let bob; let carol; let convId;
const sockets = [];

beforeAll(async () => {
  ctx = await setup();
  alice = await registerUser(ctx.app, 'Alice');
  bob = await registerUser(ctx.app, 'Bob');
  carol = await registerUser(ctx.app, 'Carol');
  const res = await alice.agent.post('/conversations').send({ userId: bob.user.id });
  convId = res.body.conversation.id;
});
afterAll(async () => { sockets.forEach((s) => s.close()); await teardown(ctx.io); });

describe('conversation authorization (REST)', () => {
  test('non-member cannot read conversation or messages', async () => {
    expect((await carol.agent.get(`/conversations/${convId}`)).status).toBe(403);
    expect((await carol.agent.get(`/conversations/${convId}/messages`)).status).toBe(403);
  });
  test('non-member cannot post a message', async () => {
    expect((await carol.agent.post(`/conversations/${convId}/messages`).send({ content: 'hi' })).status).toBe(403);
  });
  test('cannot start conversation with self; direct convo is idempotent', async () => {
    expect((await alice.agent.post('/conversations').send({ userId: alice.user.id })).status).toBe(400);
    const again = await bob.agent.post('/conversations').send({ userId: alice.user.id });
    expect(again.status).toBe(200);
    expect(again.body.conversation.id).toBe(convId);
  });
  test('search finds users by name/username, excludes self, escapes regex', async () => {
    const res = await alice.agent.get('/users/search').query({ q: 'bo' });
    expect(res.body.users.map((u) => u.username)).toEqual(['bob']);
    expect((await alice.agent.get('/users/search').query({ q: '.*' })).body.users).toHaveLength(0);
  });
});

describe('messaging', () => {
  test('REST send persists message, history paginates', async () => {
    for (let i = 0; i < 5; i += 1) {
      const r = await alice.agent.post(`/conversations/${convId}/messages`).send({ content: `msg ${i}` });
      expect(r.status).toBe(201);
    }
    const p1 = await bob.agent.get(`/conversations/${convId}/messages`).query({ limit: 3 });
    expect(p1.body.messages).toHaveLength(3);
    expect(p1.body.hasMore).toBe(true);
    const p2 = await bob.agent.get(`/conversations/${convId}/messages`).query({ limit: 3, before: p1.body.nextBefore });
    expect(p2.body.messages).toHaveLength(2);
    expect(p2.body.hasMore).toBe(false);
  });

  test('unread count and mark-as-read', async () => {
    let list = await bob.agent.get('/conversations');
    expect(list.body.conversations[0].unreadCount).toBe(5);
    await bob.agent.post(`/conversations/${convId}/read`);
    list = await bob.agent.get('/conversations');
    expect(list.body.conversations[0].unreadCount).toBe(0);
  });

  test('socket: send_message delivers in real time, sender id taken from session', async () => {
    const sa = await connectSocket(alice.cookie);
    const sb = await connectSocket(bob.cookie);
    sockets.push(sa, sb);
    const received = waitFor(sb, 'receive_message');
    const ack = await emitAck(sa, 'send_message', { conversationId: convId, content: 'hello bob', sender: bob.user.id });
    expect(ack.ok).toBe(true);
    const msg = await received;
    expect(msg.content).toBe('hello bob');
    expect(msg.sender.id).toBe(alice.user.id); // spoofed sender ignored
    expect(msg.deliveredTo).toContain(bob.user.id); // bob is online -> delivered
  });

  test('socket: non-member cannot join, send or type', async () => {
    const sc = await connectSocket(carol.cookie);
    sockets.push(sc);
    expect((await emitAck(sc, 'join_conversation', { conversationId: convId })).ok).toBe(false);
    expect((await emitAck(sc, 'send_message', { conversationId: convId, content: 'intrude' })).ok).toBe(false);
    expect((await emitAck(sc, 'typing_start', { conversationId: convId })).ok).toBe(false);
    expect((await emitAck(sc, 'send_message', { conversationId: 'nope', content: 'x' })).ok).toBe(false);
  });

  test('socket: typing indicator and read receipt reach the other member', async () => {
    const [sa, sb] = sockets;
    const typing = waitFor(sa, 'typing');
    await emitAck(sb, 'typing_start', { conversationId: convId });
    expect(await typing).toMatchObject({ conversationId: convId, userId: bob.user.id, isTyping: true });

    const read = waitFor(sa, 'message_read');
    await emitAck(sb, 'message_read', { conversationId: convId });
    expect((await read).userId).toBe(bob.user.id);
  });

  test('unauthenticated socket connection is refused', async () => {
    await expect(connectSocket('')).rejects.toBeTruthy();
  });

  test('presence: offline event fires on disconnect', async () => {
    const [sa, sb] = sockets;
    const off = waitFor(sa, 'user_offline');
    sb.close();
    expect((await off).userId).toBe(bob.user.id);
  });
});

describe('deletion & groups', () => {
  let msgId;
  test('delete for everyone: only sender allowed', async () => {
    const m = await alice.agent.post(`/conversations/${convId}/messages`).send({ content: 'secret' });
    msgId = m.body.message.id;
    expect((await bob.agent.delete(`/messages/${msgId}`).query({ scope: 'everyone' })).status).toBe(403);
    expect((await carol.agent.delete(`/messages/${msgId}`).query({ scope: 'me' })).status).toBe(403);
    expect((await alice.agent.delete(`/messages/${msgId}`).query({ scope: 'everyone' })).status).toBe(200);
    const hist = await bob.agent.get(`/conversations/${convId}/messages`).query({ limit: 100 });
    const found = hist.body.messages.find((x) => x.id === msgId);
    expect(found.deletedForEveryone).toBe(true);
    expect(found.content).toBe('');
  });
  test('delete for me hides message only for that user', async () => {
    const m = await alice.agent.post(`/conversations/${convId}/messages`).send({ content: 'mine' });
    await bob.agent.delete(`/messages/${m.body.message.id}`).query({ scope: 'me' });
    const b = await bob.agent.get(`/conversations/${convId}/messages`).query({ limit: 100 });
    const a = await alice.agent.get(`/conversations/${convId}/messages`).query({ limit: 100 });
    expect(b.body.messages.find((x) => x.id === m.body.message.id)).toBeUndefined();
    expect(a.body.messages.find((x) => x.id === m.body.message.id)).toBeDefined();
  });
  test('group: admin-only management, member messaging', async () => {
    const g = await alice.agent.post('/groups').send({ groupName: 'Team', members: [bob.user.id] });
    expect(g.status).toBe(201);
    const gid = g.body.conversation.id;
    expect(g.body.conversation.groupAdmin).toBe(alice.user.id);
    expect((await bob.agent.patch(`/groups/${gid}`).send({ groupName: 'Hacked' })).status).toBe(403);
    expect((await bob.agent.post(`/groups/${gid}/members`).send({ members: [carol.user.id] })).status).toBe(403);
    expect((await carol.agent.post(`/conversations/${gid}/messages`).send({ content: 'x' })).status).toBe(403);
    expect((await alice.agent.post(`/groups/${gid}/members`).send({ members: [carol.user.id] })).status).toBe(200);
    expect((await carol.agent.post(`/conversations/${gid}/messages`).send({ content: 'now in' })).status).toBe(201);
    expect((await alice.agent.delete(`/groups/${gid}/members/${carol.user.id}`)).status).toBe(200);
    expect((await carol.agent.get(`/conversations/${gid}`)).status).toBe(403);
  });
  test('upload rejects non-images (spoofed mimetype)', async () => {
    const res = await alice.agent.post('/uploads').attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(415);
  });
  test('message with untrusted attachment URL rejected', async () => {
    const res = await alice.agent.post(`/conversations/${convId}/messages`).send({ attachments: [{ url: 'https://evil.example/x.png', mimeType: 'image/png' }] });
    expect(res.status).toBe(400);
  });
});
