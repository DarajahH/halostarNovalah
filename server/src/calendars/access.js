export const isMember = (db, calId, userId) =>
  !!db.prepare('SELECT 1 FROM members WHERE calendar_id = ? AND user_id = ?').get(calId, userId);
