const request = require('supertest');
const { setup, teardown } = require('./helpers');

let ctx;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => { await teardown(ctx.io); });

const valid = { name: 'Alice', username: 'alice', email: 'alice@test.dev', password: 'password123' };

describe('auth', () => {
  test('register sets HttpOnly cookie and hides password hash', async () => {
    const res = await request(ctx.app).post('/auth/register').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.email).toBe(valid.email);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  test('duplicate email/username rejected with 409', async () => {
    const res = await request(ctx.app).post('/auth/register').send(valid);
    expect(res.status).toBe(409);
  });

  test('validation errors return 400', async () => {
    const res = await request(ctx.app).post('/auth/register').send({ ...valid, email: 'bad', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  test('NoSQL injection payload in login is rejected', async () => {
    const res = await request(ctx.app).post('/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });

  test('wrong password -> 401 with generic message', async () => {
    const res = await request(ctx.app).post('/auth/login').send({ email: valid.email, password: 'wrongpass1' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('login -> me -> logout flow', async () => {
    const agent = request.agent(ctx.app);
    expect((await agent.post('/auth/login').send({ email: valid.email, password: valid.password })).status).toBe(200);
    const me = await agent.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('alice');
    expect((await agent.post('/auth/logout')).status).toBe(200);
    expect((await agent.get('/auth/me')).status).toBe(401);
  });

  test('protected route without cookie -> 401', async () => {
    expect((await request(ctx.app).get('/conversations')).status).toBe(401);
  });

  test('tampered token -> 401', async () => {
    const res = await request(ctx.app).get('/auth/me').set('Cookie', 'rtc_token=abc.def.ghi');
    expect(res.status).toBe(401);
  });

  test('Bearer token fallback authenticates when third-party cookies are blocked', async () => {
    const loginRes = await request(ctx.app)
      .post('/auth/login')
      .send({ email: valid.email, password: valid.password });
    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.token).toBe('string');

    const meRes = await request(ctx.app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.username).toBe('alice');
  });
});
