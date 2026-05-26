const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'files.db');
const STORAGE_LIMIT = 50 * 1024 * 1024;

const bsdb = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
bsdb.pragma('journal_mode = WAL');

console.log('Connected to SQLite database.');

// ── Schema initialisation (synchronous with better-sqlite3) ───────────────
bsdb.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT UNIQUE NOT NULL,
    password       TEXT NOT NULL,
    storage_limit  INTEGER DEFAULT ${STORAGE_LIMIT},
    is_admin       INTEGER DEFAULT 0,
    created_at     TEXT
  )
`);

// Best-effort ALTER TABLE calls — silently ignore "duplicate column" errors
for (const ddl of [
  `ALTER TABLE users ADD COLUMN storage_limit INTEGER`,
  `ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN created_at TEXT`,
]) {
  try { bsdb.exec(ddl); } catch (_) { /* column already exists */ }
}

bsdb.exec(`UPDATE users SET storage_limit = ${STORAGE_LIMIT} WHERE storage_limit IS NULL`);
bsdb.exec(`UPDATE users SET is_admin = 0 WHERE is_admin IS NULL`);
bsdb.exec(`UPDATE users SET created_at = datetime('now') WHERE created_at IS NULL OR created_at = '' OR created_at = '2026-01-01 00:00:00'`);

bsdb.exec(`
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

bsdb.exec(`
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

// ── Compatibility shim ────────────────────────────────────────────────────
// Exposes the same db.run / db.get / db.all callback interface that the
// route files use, backed by better-sqlite3's synchronous API.
const db = {
  /**
   * db.run(sql, params, callback)
   * Executes an INSERT / UPDATE / DELETE statement.
   * The callback receives (err) and `this` is bound to { lastID, changes }.
   */
  run(sql, params, callback) {
    if (typeof params === 'function') { callback = params; params = []; }
    params = params || [];
    try {
      const stmt   = bsdb.prepare(sql);
      const result = stmt.run(params);
      if (typeof callback === 'function') {
        callback.call({ lastID: result.lastInsertRowid, changes: result.changes }, null);
      }
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  },

  /**
   * db.get(sql, params, callback)
   * Returns the first matching row (or undefined).
   */
  get(sql, params, callback) {
    if (typeof params === 'function') { callback = params; params = []; }
    params = params || [];
    try {
      const row = bsdb.prepare(sql).get(params);
      if (typeof callback === 'function') callback(null, row);
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  },

  /**
   * db.all(sql, params, callback)
   * Returns all matching rows as an array.
   */
  all(sql, params, callback) {
    if (typeof params === 'function') { callback = params; params = []; }
    params = params || [];
    try {
      const rows = bsdb.prepare(sql).all(params);
      if (typeof callback === 'function') callback(null, rows);
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  },
};

module.exports = db;