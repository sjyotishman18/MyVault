const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'files.db');
const STORAGE_LIMIT = 50 * 1024 * 1024;

const db = new Database(DB_PATH);
console.log('Connected to SQLite database.');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT UNIQUE NOT NULL,
    password       TEXT NOT NULL,
    storage_limit  INTEGER DEFAULT ${STORAGE_LIMIT},
    is_admin       INTEGER DEFAULT 0,
    created_at     TEXT
  )
`);

// Add columns if they don't exist yet (ALTER TABLE throws if column already exists)
try { db.exec(`ALTER TABLE users ADD COLUMN storage_limit INTEGER`); } catch (_) {}
try { db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0`); } catch (_) {}
try { db.exec(`ALTER TABLE users ADD COLUMN created_at TEXT`); } catch (_) {}

db.exec(`UPDATE users SET storage_limit = ${STORAGE_LIMIT} WHERE storage_limit IS NULL`);
db.exec(`UPDATE users SET is_admin = 0 WHERE is_admin IS NULL`);
db.exec(`UPDATE users SET created_at = datetime('now') WHERE created_at IS NULL OR created_at = '' OR created_at = '2026-01-01 00:00:00'`);

db.exec(`
  CREATE TABLE IF NOT EXISTS files (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    original_name TEXT NOT NULL,
    stored_name   TEXT NOT NULL,
    size          INTEGER NOT NULL,
    uploaded_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    user_id       INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT NOT NULL DEFAULT 'Untitled',
    content    TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    user_id    INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )
`);

console.log('Tables ready.');

module.exports = db;
