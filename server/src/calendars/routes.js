import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { isMember } from './access.js';

export function calendarRoutes(db, auth) {
  const r = Router();
  r.use(auth);

  r.get('/', (req, res) => res.json({ calendars: db.prepare(
    'SELECT c.id, c.name FROM calendars c JOIN members m ON m.calendar_id = c.id WHERE m.user_id = ? ORDER BY c.name').all(req.userId) }));

  r.post('/', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 60) return res.status(400).json({ error: 'Calendar name must be 1-60 characters' });
    const code = randomBytes(6).toString('base64url');
    const id = db.transaction(() => {
      const { lastInsertRowid } = db.prepare('INSERT INTO calendars (name, invite_code, owner_id) VALUES (?,?,?)').run(name, code, req.userId);
      db.prepare('INSERT INTO members VALUES (?,?)').run(lastInsertRowid, req.userId);
      return Number(lastInsertRowid);
    })();
    res.status(201).json({ calendar: { id, name, invite_code: code } });
  });

  r.post('/join', (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const c = db.prepare('SELECT id, name FROM calendars WHERE invite_code = ?').get(code);
    if (!c) return res.status(404).json({ error: 'Invite code not found' });
    db.prepare('INSERT OR IGNORE INTO members VALUES (?,?)').run(c.id, req.userId);
    res.json({ calendar: c });
  });

  r.get('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || !isMember(db, id, req.userId)) return res.status(404).json({ error: 'Calendar not found' });
    res.json({
      calendar: db.prepare('SELECT id, name, invite_code FROM calendars WHERE id = ?').get(id),
      members: db.prepare('SELECT u.name FROM users u JOIN members m ON m.user_id = u.id WHERE m.calendar_id = ?').all(id),
    });
  });
  return r;
}
