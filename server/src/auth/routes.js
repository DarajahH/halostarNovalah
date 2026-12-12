import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { requireAuth } from './middleware.js';
import { rateLimit } from '../security/middleware.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10); // equalises timing for unknown emails
const isStr = (v) => typeof v === 'string';

export function authRoutes(db, { secret, loginLimit }) {
  const r = Router();
  const startSession = (res, id) =>
    res.cookie('token', jwt.sign({ sub: String(id) }, secret, { expiresIn: '7d', algorithm: 'HS256' }), {
      httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5,
    });

  r.post('/register', (req, res) => {
    const { name, email, password } = req.body || {};
    if (![name, email, password].every(isStr)) return res.status(400).json({ error: 'Name, email and password are required' });
    const n = name.trim(), e = email.trim().toLowerCase();
    if (!n || n.length > 50) return res.status(400).json({ error: 'Name must be 1-50 characters' });
    if (!EMAIL.test(e) || e.length > 254) return res.status(400).json({ error: 'Enter a valid email' });
    if (password.length < 8 || password.length > 72) return res.status(400).json({ error: 'Password must be 8-72 characters' });
    try {
      const info = db.prepare('INSERT INTO users (name, email, pw_hash) VALUES (?,?,?)').run(n, e, bcrypt.hashSync(password, 10));
      startSession(res, info.lastInsertRowid);
      res.status(201).json({ user: { id: Number(info.lastInsertRowid), name: n, email: e } });
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'That email is already registered' });
      throw err;
    }
  });

  r.post('/login', rateLimit({ max: loginLimit, windowMs: 15 * 60e3 }), (req, res) => {
    const { email, password } = req.body || {};
    if (!isStr(email) || !isStr(password)) return res.status(400).json({ error: 'Email and password are required' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    const ok = bcrypt.compareSync(password, user ? user.pw_hash : DUMMY_HASH);
    if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });
    startSession(res, user.id);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  r.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });

  r.get('/me', requireAuth(secret), (req, res) => {
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.userId);
    user ? res.json({ user }) : res.status(401).json({ error: 'Not authenticated' });
  });
  return r;
}
