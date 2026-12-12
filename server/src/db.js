import Database from 'better-sqlite3';
export function createDb(file = ':memory:') {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, pw_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS calendars (id INTEGER PRIMARY KEY, name TEXT NOT NULL, invite_code TEXT UNIQUE NOT NULL, owner_id INTEGER NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS members (calendar_id INTEGER NOT NULL REFERENCES calendars(id), user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY (calendar_id, user_id));
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, calendar_id INTEGER NOT NULL REFERENCES calendars(id), title TEXT NOT NULL, event_date TEXT NOT NULL, event_time TEXT, notes TEXT NOT NULL DEFAULT '', created_by INTEGER NOT NULL REFERENCES users(id));
  `);
  return db;
}
