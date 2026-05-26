require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const authRoutes  = require('./routes/auth');
const fileRoutes  = require('./routes/files');
const notesRoutes = require('./routes/notes');
const adminRoutes = require('./routes/admin');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',  authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/admin', adminRoutes);

// ── Update per-user storage check in files route ──────────────────────────
const db = require('./database/db');
app.locals.db = db;

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`MyVault running at http://localhost:${PORT}`);
});