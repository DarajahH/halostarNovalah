import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { setup, post, signup, makeCalendar } from './helpers.js';

let ctx;
beforeEach(async () => { ctx = setup(); });

describe('headers and cookies', () => {
  test('hardening headers present, X-Powered-By absent', async () => {
    const res = await ctx.agent.get('/api/auth/me');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.match(res.headers['content-security-policy'], /default-src 'self'/);
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  test('session cookie is HttpOnly and SameSite=Strict', async () => {
    const res = await signup(ctx.agent);
    const cookie = res.headers['set-cookie'][0];
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
  });

  test('responses never leak password hashes', async () => {
    const res = await signup(ctx.agent);
    assert.doesNotMatch(JSON.stringify(res.body), /pw_hash|\$2[aby]\$/);
  });
});

describe('CSRF and request hygiene', () => {
  test('POST without X-Requested-With -> 403', async () =>
    assert.equal((await ctx.agent.post('/api/auth/register').send({ name: 'A', email: 'a@x.com', password: 'password123' })).status, 403));

  test('non-JSON content type -> 415', async () => {
    const res = await ctx.agent.post('/api/auth/login').set('X-Requested-With', 'halostar').type('form').send('email=a@x.com&password=x');
    assert.equal(res.status, 415);
  });

  test('oversized body -> 413', async () =>
    assert.equal((await post(ctx.agent, '/api/auth/register', { name: 'x'.repeat(20000) })).status, 413));
});

describe('token tampering', () => {
  beforeEach(() => signup(ctx.agent));
  const withToken = (t) => ctx.newAgent().get('/api/auth/me').set('Cookie', `token=${t}`);

  test('garbage token -> 401', async () => assert.equal((await withToken('abc.def.ghi')).status, 401));
  test('token signed with another secret -> 401', async () =>
    assert.equal((await withToken(jwt.sign({ sub: '1' }, 'wrong-secret'))).status, 401));
  test('unsigned (alg none) token -> 401', async () =>
    assert.equal((await withToken(jwt.sign({ sub: '1' }, '', { algorithm: 'none' }))).status, 401));
  test('expired token -> 401', async () =>
    assert.equal((await withToken(jwt.sign({ sub: '1' }, 'test-secret', { expiresIn: -10 }))).status, 401));
});

describe('injection and abuse', () => {
  test('SQL injection in login does not authenticate or damage data', async () => {
    await signup(ctx.agent);
    const res = await post(ctx.newAgent(), '/api/auth/login', { email: "' OR '1'='1", password: "' OR '1'='1" });
    assert.equal(res.status, 401);
    assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM users').get().n, 1);
  });

  test('SQL in a name is stored as plain text; tables survive', async () => {
    const evil = "x'); DROP TABLE users;--";
    assert.equal((await signup(ctx.agent, { name: evil })).status, 201);
    assert.equal(ctx.db.prepare('SELECT name FROM users').get().name, evil);
  });

  test('XSS payload is stored as inert data and served as JSON with nosniff', async () => {
    await signup(ctx.agent);
    const cal = await makeCalendar(ctx.agent);
    const xss = '<script>alert(1)</script>';
    const res = await post(ctx.agent, `/api/calendars/${cal.id}/events`, { title: xss, event_date: '2026-12-01' });
    assert.equal(res.status, 201);
    assert.equal(res.body.event.title, xss);
    assert.match(res.headers['content-type'], /application\/json/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  });

  test('login brute force is rate limited (429)', async () => {
    const { agent } = setup({ loginLimit: 3 });
    const attempt = () => post(agent, '/api/auth/login', { email: 'a@x.com', password: 'wrongpass1' });
    for (let i = 0; i < 3; i++) assert.equal((await attempt()).status, 401);
    assert.equal((await attempt()).status, 429);
  });
});
