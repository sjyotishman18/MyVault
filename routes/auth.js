const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../database/db');

// REGISTER (first time setup only)
router.post('/register', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required.' });
  }

  bcrypt.hash(password, 10, (err, hashedPassword) => {
    if (err) return res.status(500).json({ error: 'Error hashing password.' });

    db.run(
      `INSERT INTO users (username, password, created_at) VALUES (?, ?, datetime('now'))`,
      [username, hashedPassword],
      function (err) {
        if (err) {
          return res.status(400).json({ error: 'Username already exists.' });
        }
        res.json({ message: 'Account created successfully!' });
      }
    );
  });
});

// LOGIN
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required.' });
  }

  db.get(
    `SELECT * FROM users WHERE username = ?`,
    [username],
    (err, user) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      if (!user) return res.status(401).json({ error: 'Invalid credentials.' });

      bcrypt.compare(password, user.password, (err, match) => {
        if (err) return res.status(500).json({ error: 'Error checking password.' });
        if (!match) return res.status(401).json({ error: 'Invalid credentials.' });

        const token = jwt.sign(
          { id: user.id, username: user.username },
          process.env.JWT_SECRET,
          { expiresIn: '24h' }
        );

        res.json({ token, username: user.username });
      });
    }
  );
});

// CHECK: is current user admin?
router.get('/me', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token      = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token.' });

  const jwt = require('jsonwebtoken');
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token.' });

    db.get(`SELECT is_admin FROM users WHERE id = ?`, [user.id], (err, row) => {
      if (err) return res.status(500).json({ error: 'Database error.' });
      res.json({ is_admin: row ? row.is_admin : 0 });
    });
  });
});

// CHANGE PASSWORD
router.post('/change-password', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token      = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token.' });

  const jwt = require('jsonwebtoken');
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token.' });

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ error: 'Both fields are required.' });
    if (newPassword.length < 4)
      return res.status(400).json({ error: 'New password must be at least 4 characters.' });

    db.get(`SELECT * FROM users WHERE id = ?`, [user.id], (err, row) => {
      if (err)  return res.status(500).json({ error: 'Database error.' });
      if (!row) return res.status(404).json({ error: 'User not found.' });

      bcrypt.compare(currentPassword, row.password, (err, match) => {
        if (err)   return res.status(500).json({ error: 'Error checking password.' });
        if (!match) return res.status(401).json({ error: 'Current password is incorrect.' });

        bcrypt.hash(newPassword, 10, (err, hashed) => {
          if (err) return res.status(500).json({ error: 'Error hashing password.' });

          db.run(`UPDATE users SET password = ? WHERE id = ?`, [hashed, user.id], (err) => {
            if (err) return res.status(500).json({ error: 'Failed to update password.' });
            res.json({ message: 'Password changed successfully!' });
          });
        });
      });
    });
  });
});

module.exports = router;