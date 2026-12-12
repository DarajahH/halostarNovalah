import { Router } from 'express';
import { isMember } from '../calendars/access.js';

const validDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === s; // rejects 2026-02-30
};
const validTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export function eventRoutes(db, auth) {
  const r = Router({ mergeParams: true });
  r.use(auth, (req, res, next) => {
    const id = Number(req.params.calId);
    if (!Number.isInteger(id) || !isMember(db, id, req.userId)) return res.status(404).json({ error: 'Calendar not found' });
    req.calId = id;
    next();
  });

  r.get('/', (req, res) => {
    const month = String(req.query.month || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'month must be YYYY-MM' });
    res.json({ events: db.prepare(
      `SELECT e.id, e.title, e.event_date, e.event_time, e.notes, u.name AS author FROM events e
       JOIN users u ON u.id = e.created_by WHERE e.calendar_id = ? AND e.event_date LIKE ? ORDER BY e.event_date, e.event_time`
    ).all(req.calId, `${month}-%`) });
  });

  r.post('/', (req, res) => {
    const { title, event_date, event_time = null, notes = '' } = req.body || {};
    const t = typeof title === 'string' ? title.trim() : '';
    if (!t || t.length > 100) return res.status(400).json({ error: 'Title must be 1-100 characters' });
    if (!validDate(event_date)) return res.status(400).json({ error: 'Enter a valid date (YYYY-MM-DD)' });
    if (event_time !== null && event_time !== '' && !(typeof event_time === 'string' && validTime(event_time)))
      return res.status(400).json({ error: 'Time must be HH:MM' });
    if (typeof notes !== 'string' || notes.length > 500) return res.status(400).json({ error: 'Notes must be 500 characters or fewer' });
    const info = db.prepare('INSERT INTO events (calendar_id, title, event_date, event_time, notes, created_by) VALUES (?,?,?,?,?,?)')
      .run(req.calId, t, event_date, event_time || null, notes.trim(), req.userId);
    res.status(201).json({ event: { id: Number(info.lastInsertRowid), title: t, event_date, event_time: event_time || null, notes: notes.trim() } });
  });
  return r;
}
