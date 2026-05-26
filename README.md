# 🔒 MyVault

A personal cloud storage web app built with Node.js, Express, SQLite, and JWT.

## Features
- 🔐 Login & Register with JWT authentication
- 📁 Upload, download, rename, delete files
- 👁 File preview for images, PDFs, and text files
- 📝 Built-in notepad with autosave
- 👥 Multi-user support with per-user 50MB storage limit
- ⚙ Admin panel to manage users
- 🌙 Dark modern UI

## Tech Stack
- Node.js + Express.js
- SQLite + better-sqlite3
- Multer (file uploads)
- bcrypt (password hashing)
- JWT (authentication)
- HTML/CSS/JavaScript frontend

## Setup
1. Clone the repo
2. Run `npm install`
3. Create `.env` file:
PORT=3000
JWT_SECRET=your_secret_key_here
4. Run `npm run dev`
5. Open `http://localhost:3000/login.html`