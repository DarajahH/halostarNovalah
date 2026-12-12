import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, post, signup, makeCalendar } from './helpers.js';

let ctx, cal;
const url = () => `/api/calendars/${cal.id}/events`;
const good = { title: 'Dinner', event_date: '2026-12-25', event_time: '18:30', notes: 'Bring pie' };

beforeEach(async () => {
  ctx = setup();
  await signup(ctx.agent);
  cal = await makeCalendar(ctx.agent);
});

describe('event creation errors', () => {
  const bad = [
    ['empty title', { title: '  ' }],
    ['title too long', { title: 'x'.repeat(101) }],
    ['non-string title', { title: 42 }],
    ['missing date', { event_date: undefined }],
    ['malformed date', { event_date: '12/25/2026' }],
    ['impossible date (Feb 30)', { event_date: '2026-02-30' }],
    ['invalid time', { event_time: '25:99' }],
    ['notes too long', { notes: 'n'.repeat(501) }],
  ];
  for (const [label, over] of bad)
    test(label, async () => assert.equal((await post(ctx.agent, url(), { ...good, ...over })).status, 400));

  test('unauthenticated -> 401', async () =>
    assert.equal((await post(ctx.newAgent(), url(), good)).status, 401));

  test('non-member cannot create or read (404, existence not leaked)', async () => {
    const other = ctx.newAgent();
    await signup(other, { email: 'eve@x.com', name: 'Eve' });
    assert.equal((await post(other, url(), good)).status, 404);
    assert.equal((await other.get(`${url()}?month=2026-12`)).status, 404);
  });

  test('nonexistent or non-numeric calendar -> 404', async () => {
    assert.equal((await post(ctx.agent, '/api/calendars/9999/events', good)).status, 404);
    assert.equal((await post(ctx.agent, '/api/calendars/abc/events', good)).status, 404);
  });
});

describe('event creation success', () => {
  test('creates and lists by month; time is optional', async () => {
    assert.equal((await post(ctx.agent, url(), good)).status, 201);
    assert.equal((await post(ctx.agent, url(), { title: 'No time', event_date: '2026-11-02' })).status, 201);
    const dec = await ctx.agent.get(`${url()}?month=2026-12`);
    assert.equal(dec.body.events.length, 1);
    assert.equal(dec.body.events[0].author, 'Ann');
    assert.equal((await ctx.agent.get(`${url()}?month=bad`)).status, 400);
  });

  test('invited member can add events', async () => {
    const bob = ctx.newAgent();
    await signup(bob, { email: 'bob@x.com', name: 'Bob' });
    await post(bob, '/api/calendars/join', { code: cal.invite_code });
    assert.equal((await post(bob, url(), good)).status, 201);
  });
});
