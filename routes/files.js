const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const jwt     = require('jsonwebtoken');
const db      = require('../database/db');

// ── Middleware: verify JWT token ──────────────────────────────────────────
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

// ── Multer storage config ─────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext    = path.extname(file.originalname);
    cb(null, unique + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // max 10 MB per file
});

// ── GET: storage usage (per-user limit) ───────────────────────────────────
router.get('/storage', authenticateToken, (req, res) => {
  db.get(
    `SELECT COALESCE(SUM(f.size), 0) AS used, u.storage_limit
     FROM users u LEFT JOIN files f ON f.user_id = u.id
     WHERE u.id = ?`,
    [req.user.id],
    (err, row) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      res.json({
        used      : row.used,
        total     : row.storage_limit,
        remaining : row.storage_limit - row.used
      });
    }
  );
});

// ── GET: list all files (with optional search) ────────────────────────────
router.get('/', authenticateToken, (req, res) => {
  const search = req.query.search ? `%${req.query.search}%` : '%';
  db.all(
    `SELECT * FROM files WHERE user_id = ? AND original_name LIKE ?
     ORDER BY uploaded_at DESC`,
    [req.user.id, search],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      res.json(rows);
    }
  );
});

// ── POST: upload a file ───────────────────────────────────────────────────
router.post('/upload', authenticateToken, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

  db.get(
    `SELECT COALESCE(SUM(f.size), 0) AS used, u.storage_limit
     FROM users u LEFT JOIN files f ON f.user_id = u.id
     WHERE u.id = ?`,
    [req.user.id],
    (err, row) => {
      if (err) return res.status(500).json({ error: 'Database error.' });

      if (row.used + req.file.size > row.storage_limit) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'Storage limit exceeded.' });
      }

      db.run(
        `INSERT INTO files (original_name, stored_name, size, user_id)
         VALUES (?, ?, ?, ?)`,
        [req.file.originalname, req.file.filename, req.file.size, req.user.id],
        function(err) {
          if (err) return res.status(500).json({ error: 'Failed to save file info.' });
          res.json({ message: 'File uploaded successfully!', id: this.lastID });
        }
      );
    }
  );
});

// ── GET: download a file ──────────────────────────────────────────────────
router.get('/download/:id', authenticateToken, (req, res) => {
  db.get(
    `SELECT * FROM files WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, file) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!file) return res.status(404).json({ error: 'File not found.' });

      const filePath = path.join(__dirname, '../uploads', file.stored_name);
      res.download(filePath, file.original_name);
    }
  );
});

// ── DELETE: delete a file ─────────────────────────────────────────────────
router.delete('/:id', authenticateToken, (req, res) => {
  db.get(
    `SELECT * FROM files WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, file) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!file) return res.status(404).json({ error: 'File not found.' });

      const filePath = path.join(__dirname, '../uploads', file.stored_name);
      fs.unlink(filePath, (err) => {
        if (err) return res.status(500).json({ error: 'Failed to delete file.' });

        db.run(`DELETE FROM files WHERE id = ?`, [file.id], (err) => {
          if (err) return res.status(500).json({ error: 'Failed to remove from database.' });
          res.json({ message: 'File deleted successfully.' });
        });
      });
    }
  );
});

// ── PATCH: rename a file ──────────────────────────────────────────────────
router.patch('/rename/:id', authenticateToken, (req, res) => {
  const { newName } = req.body;
  if (!newName) return res.status(400).json({ error: 'New name is required.' });

  db.get(
    `SELECT * FROM files WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, file) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!file) return res.status(404).json({ error: 'File not found.' });

      db.run(
        `UPDATE files SET original_name = ? WHERE id = ?`,
        [newName, file.id],
        (err) => {
          if (err) return res.status(500).json({ error: 'Failed to rename file.' });
          res.json({ message: 'File renamed successfully.' });
        }
      );
    }
  );
});

module.exports = router;