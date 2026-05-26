const express = require('express');
const router  = express.Router();
const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcrypt');
const db      = require('../database/db');

const STORAGE_LIMIT = 50 * 1024 * 1024;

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

// ── Middleware: verify Admin ──────────────────────────────────────────────
function requireAdmin(req, res, next) {
  db.get(
    `SELECT is_admin FROM users WHERE id = ?`,
    [req.user.id],
    (err, row) => {
      if (err)          return res.status(500).json({ error: 'Database error.' });
      if (!row || !row.is_admin)
                        return res.status(403).json({ error: 'Admin access required.' });
      next();
    }
  );
}

// ── GET: all users with storage usage ────────────────────────────────────
router.get('/users', authenticateToken, requireAdmin, (req, res) => {
  db.all(
    `SELECT
       u.id,
       u.username,
       u.is_admin,
       u.created_at,
       u.storage_limit,
       COALESCE(SUM(f.size), 0) AS used,
       COUNT(f.id)              AS file_count
     FROM users u
     LEFT JOIN files f ON f.user_id = u.id
     GROUP BY u.id
     ORDER BY u.created_at DESC`,
    [],
    (err, rows) => {
      if (err) {
        console.error('Admin users error:', err.message);
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

// ── GET: site wide stats ──────────────────────────────────────────────────
router.get('/stats', authenticateToken, requireAdmin, (req, res) => {
  db.get(
    `SELECT
       (SELECT COUNT(*) FROM users)            AS total_users,
       (SELECT COUNT(*) FROM files)            AS total_files,
       (SELECT COALESCE(SUM(size),0) FROM files) AS total_used`,
    [],
    (err, row) => {
      if (err) {
        console.error('Admin stats error:', err.message);
        return res.status(500).json({ error: err.message });
      }
      res.json({
        total_users  : row.total_users,
        total_files  : row.total_files,
        total_used   : row.total_used,
        storage_limit: STORAGE_LIMIT
      });
    }
  );
});

// ── DELETE: delete a user and all their files ─────────────────────────────
router.delete('/users/:id', authenticateToken, requireAdmin, (req, res) => {
  const userId = req.params.id;

  if (parseInt(userId) === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }

  const fs   = require('fs');
  const path = require('path');

  // Get all files for this user
  db.all(`SELECT * FROM files WHERE user_id = ?`, [userId], (err, files) => {
    if (err) return res.status(500).json({ error: 'Database error.' });

    // Delete physical files
    files.forEach(file => {
      const filePath = path.join(__dirname, '../uploads', file.stored_name);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    });

    // Delete from database
    db.run(`DELETE FROM files WHERE user_id = ?`, [userId], (err) => {
      if (err) return res.status(500).json({ error: 'Failed to delete files.' });

      db.run(`DELETE FROM notes WHERE user_id = ?`, [userId], (err) => {
        if (err) return res.status(500).json({ error: 'Failed to delete notes.' });

        db.run(`DELETE FROM users WHERE id = ?`, [userId], (err) => {
          if (err) return res.status(500).json({ error: 'Failed to delete user.' });
          res.json({ message: 'User and all their data deleted successfully.' });
        });
      });
    });
  });
});

// ── PATCH: toggle admin status ────────────────────────────────────────────
router.patch('/users/:id/toggle-admin', authenticateToken, requireAdmin, (req, res) => {
  const userId = req.params.id;

  if (parseInt(userId) === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own admin status.' });
  }

  db.get(`SELECT is_admin FROM users WHERE id = ?`, [userId], (err, row) => {
    if (err)  return res.status(500).json({ error: 'Database error.' });
    if (!row) return res.status(404).json({ error: 'User not found.' });

    const newStatus = row.is_admin ? 0 : 1;
    db.run(`UPDATE users SET is_admin = ? WHERE id = ?`, [newStatus, userId], (err) => {
      if (err) return res.status(500).json({ error: 'Failed to update admin status.' });
      res.json({ message: newStatus ? 'User promoted to admin.' : 'Admin removed.' });
    });
  });
});

module.exports = router;