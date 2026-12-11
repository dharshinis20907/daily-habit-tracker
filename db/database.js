const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Ensure the ./data folder exists before opening the SQLite database file
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

// Connect to ./data/habits.db (created automatically if it does not exist)
const dbPath = path.join(dataDir, 'habits.db');
const db = new Database(dbPath);

// Enable foreign key constraints so ON DELETE CASCADE works in SQLite
db.pragma('foreign_keys = ON');

// Create the habits and habit_logs tables on startup if they do not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    UNIQUE(habit_id, date),
    FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE
  );
`);

module.exports = db;
