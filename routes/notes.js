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
  db.all(
    `SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      res.json(rows);
    }
  );
});

// ── GET: single note ──────────────────────────────────────────────────────
router.get('/:id', authenticateToken, (req, res) => {
  db.get(
    `SELECT * FROM notes WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, note) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!note) return res.status(404).json({ error: 'Note not found.' });
      res.json(note);
    }
  );
});

// ── POST: create new note ─────────────────────────────────────────────────
router.post('/', authenticateToken, (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required.' });

  db.run(
    `INSERT INTO notes (title, content, user_id) VALUES (?, ?, ?)`,
    [title, content || '', req.user.id],
    function(err) {
      if (err) return res.status(500).json({ error: 'Failed to create note.' });
      res.json({ message: 'Note created!', id: this.lastID });
    }
  );
});

// ── PUT: update note ──────────────────────────────────────────────────────
router.put('/:id', authenticateToken, (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required.' });

  db.get(
    `SELECT * FROM notes WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, note) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!note) return res.status(404).json({ error: 'Note not found.' });

      db.run(
        `UPDATE notes SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [title, content || '', req.params.id],
        (err) => {
          if (err) return res.status(500).json({ error: 'Failed to update note.' });
          res.json({ message: 'Note saved!' });
        }
      );
    }
  );
});

// ── DELETE: delete note ───────────────────────────────────────────────────
router.delete('/:id', authenticateToken, (req, res) => {
  db.get(
    `SELECT * FROM notes WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, note) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!note) return res.status(404).json({ error: 'Note not found.' });

      db.run(`DELETE FROM notes WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: 'Failed to delete note.' });
        res.json({ message: 'Note deleted.' });
      });
    }
  );
});

module.exports = router;