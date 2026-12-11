require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const { initDb } = require('./db/database');
const habitsRouter = require('./routes/habits');

const app = express();
const PORT = process.env.PORT || 3000;

// Lazily initialize database tables once before handling API requests
let dbInitPromise = null;
function ensureDbInitialized() {
  if (!dbInitPromise) {
    dbInitPromise = initDb().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

// Enable CORS and JSON body parsing
app.use(cors());
app.use(express.json());

// Serve static frontend files from /public
app.use(express.static(path.join(__dirname, 'public')));

// Ensure tables exist before executing any API route
app.use('/api', async (req, res, next) => {
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// Mount all habit and stats API endpoints under /api
app.use('/api', habitsRouter);

// Return JSON 404 for unknown /api routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Handle malformed JSON payloads or unexpected server errors as JSON
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  console.error('Unexpected server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// Start local HTTP server when not running on Vercel serverless
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Daily Habit Tracker running at http://localhost:${PORT}`);
  });
}

module.exports = app;
