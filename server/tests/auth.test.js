import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, post, signup } from './helpers.js';

let ctx;
beforeEach(() => { ctx = setup(); });

describe('registration errors', () => {
  const bad = [
    ['missing fields', {}, 400],
    ['non-string fields', { name: 1, email: [], password: {} }, 400],
    ['blank name', { name: '   ' }, 400],
    ['name too long', { name: 'a'.repeat(51) }, 400],
    ['invalid email', { email: 'not-an-email' }, 400],
    ['password too short', { password: 'short' }, 400],
    ['password too long', { password: 'p'.repeat(73) }, 400],
  ];
  for (const [label, over, status] of bad)
    test(label, async () => assert.equal((await signup(ctx.agent, over)).status, status));

  test('duplicate email (case-insensitive) is rejected', async () => {
    await signup(ctx.agent);
    assert.equal((await signup(ctx.newAgent(), { email: 'ANN@x.com' })).status, 409);
  });
});

describe('login errors', () => {
  beforeEach(async () => { await signup(ctx.agent); });

  test('wrong password -> 401', async () =>
    assert.equal((await post(ctx.newAgent(), '/api/auth/login', { email: 'ann@x.com', password: 'wrongpass1' })).status, 401));

  test('unknown email gives the same message as wrong password (no user enumeration)', async () => {
    const a = await post(ctx.newAgent(), '/api/auth/login', { email: 'nobody@x.com', password: 'password123' });
    const b = await post(ctx.newAgent(), '/api/auth/login', { email: 'ann@x.com', password: 'wrongpass1' });
    assert.equal(a.status, 401);
    assert.deepEqual(a.body, b.body);
  });

  test('missing credentials -> 400', async () =>
    assert.equal((await post(ctx.newAgent(), '/api/auth/login', {})).status, 400));

  test('object injection in credentials -> 400', async () =>
    assert.equal((await post(ctx.newAgent(), '/api/auth/login', { email: { $ne: '' }, password: { $ne: '' } })).status, 400));

  test('malformed JSON -> 400', async () => {
    const res = await ctx.newAgent().post('/api/auth/login').set('X-Requested-With', 'halostar').set('Content-Type', 'application/json').send('{bad');
    assert.equal(res.status, 400);
  });

  test('valid login works, /me requires it, logout ends the session', async () => {
    const a = ctx.newAgent();
    assert.equal((await a.get('/api/auth/me')).status, 401);
    assert.equal((await post(a, '/api/auth/login', { email: 'ann@x.com', password: 'password123' })).status, 200);
    assert.equal((await a.get('/api/auth/me')).status, 200);
    await post(a, '/api/auth/logout', {});
    assert.equal((await a.get('/api/auth/me')).status, 401);
  });
});
