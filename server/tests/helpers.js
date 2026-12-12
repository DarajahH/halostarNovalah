import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';

export function setup(opts = {}) {
  const db = createDb();
  const app = createApp(db, { secret: 'test-secret', ...opts });
  return { db, app, agent: request.agent(app), newAgent: () => request.agent(app) };
}
export const post = (a, url, body) => a.post(url).set('X-Requested-With', 'halostar').send(body);
export const signup = (a, over = {}) => post(a, '/api/auth/register', { name: 'Ann', email: 'ann@x.com', password: 'password123', ...over });
export const makeCalendar = async (a, name = 'Smiths') => (await post(a, '/api/calendars', { name })).body.calendar;
