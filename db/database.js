const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');

const tursoUrl = process.env.TURSO_DATABASE_URL;
const tursoAuthToken = process.env.TURSO_AUTH_TOKEN;

// Use Turso in production/configured environments; fall back to local SQLite file
if (!tursoUrl) {
  const dataDir = path.join(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = createClient({
  url: tursoUrl || 'file:./data/habits.db',
  authToken: tursoUrl ? tursoAuthToken : undefined,
});

// Create the habits and habit_logs tables if they do not exist
async function initDb() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS habit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      habit_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      UNIQUE(habit_id, date),
      FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE
    )
  `);
}

module.exports = { db, initDb };
