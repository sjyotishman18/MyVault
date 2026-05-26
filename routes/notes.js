const express = require('express');
const router  = express.Router();
const jwt     = require('jsonwebtoken');
const db      = require('../database/db');

// ── Middleware: verify JWT ────────────────────────────────────────────────
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token      = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided.' });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = user;
    next();
  });
}

// ── GET: all notes for user ───────────────────────────────────────────────
router.get('/', authenticateToken, (req, res) => {
  try {
    const rows = db.prepare(
      `SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC`
    ).all(req.user.id);
    res.json(rows);
  } catch (err) {
    return res.status(500).json({ error: 'Database error.' });
  }
});

// ── GET: single note ──────────────────────────────────────────────────────
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const note = db.prepare(
      `SELECT * FROM notes WHERE id = ? AND user_id = ?`
    ).get(req.params.id, req.user.id);

    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json(note);
  } catch (err) {
    return res.status(500).json({ error: 'Database error.' });
  }
});

// ── POST: create new note ─────────────────────────────────────────────────
router.post('/', authenticateToken, (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required.' });

  try {
    const result = db.prepare(
      `INSERT INTO notes (title, content, user_id) VALUES (?, ?, ?)`
    ).run(title, content || '', req.user.id);
    res.json({ message: 'Note created!', id: result.lastInsertRowid });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create note.' });
  }
});

// ── PUT: update note ──────────────────────────────────────────────────────
router.put('/:id', authenticateToken, (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required.' });

  try {
    const note = db.prepare(
      `SELECT * FROM notes WHERE id = ? AND user_id = ?`
    ).get(req.params.id, req.user.id);

    if (!note) return res.status(404).json({ error: 'Note not found.' });

    db.prepare(
      `UPDATE notes SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(title, content || '', req.params.id);

    res.json({ message: 'Note saved!' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update note.' });
  }
});

// ── DELETE: delete note ───────────────────────────────────────────────────
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    const note = db.prepare(
      `SELECT * FROM notes WHERE id = ? AND user_id = ?`
    ).get(req.params.id, req.user.id);

    if (!note) return res.status(404).json({ error: 'Note not found.' });

    db.prepare(`DELETE FROM notes WHERE id = ?`).run(req.params.id);
    res.json({ message: 'Note deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete note.' });
  }
});

module.exports = router;
