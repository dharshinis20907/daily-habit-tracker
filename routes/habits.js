const express = require('express');
const db = require('../db/database');

const router = express.Router();

// Format a Date object as YYYY-MM-DD in local time
function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Return YYYY-MM-DD for N days ago (0 = today)
function getDaysAgoString(daysAgo) {
  const date = new Date();
  date.setHours(12, 0, 0, 0); // Use noon to avoid daylight-saving midnight edge cases
  date.setDate(date.getDate() - daysAgo);
  return formatLocalDate(date);
}

// Count consecutive completed days ending today (or yesterday if not yet done today)
function calculateStreak(logDatesSet) {
  const today = getDaysAgoString(0);
  const yesterday = getDaysAgoString(1);

  let offset;
  if (logDatesSet.has(today)) {
    offset = 0;
  } else if (logDatesSet.has(yesterday)) {
    offset = 1;
  } else {
    return 0;
  }

  let streak = 0;
  while (logDatesSet.has(getDaysAgoString(offset))) {
    streak += 1;
    offset += 1;
  }
  return streak;
}

// Parse and validate a positive integer route :id parameter
function parseHabitId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/habits -> list all habits with completedToday and streak
router.get('/habits', async (req, res) => {
  try {
    const habits = db.prepare('SELECT id, name, created_at FROM habits ORDER BY id ASC').all();
    const logs = db.prepare('SELECT habit_id, date FROM habit_logs').all();

    // Group completion dates by habit_id for fast lookup
    const logsByHabit = new Map();
    for (const log of logs) {
      if (!logsByHabit.has(log.habit_id)) {
        logsByHabit.set(log.habit_id, new Set());
      }
      logsByHabit.get(log.habit_id).add(log.date);
    }

    const today = getDaysAgoString(0);
    const enrichedHabits = habits.map((habit) => {
      const dateSet = logsByHabit.get(habit.id) || new Set();
      return {
        id: habit.id,
        name: habit.name,
        created_at: habit.created_at,
        completedToday: dateSet.has(today),
        streak: calculateStreak(dateSet),
      };
    });

    res.json(enrichedHabits);
  } catch (err) {
    console.error('Error fetching habits:', err);
    res.status(500).json({ error: 'Failed to fetch habits.' });
  }
});

// POST /api/habits -> create a new habit (non-empty, max 60 chars)
router.post('/habits', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!name) {
      return res.status(400).json({ error: 'Habit name cannot be empty.' });
    }
    if (name.length > 60) {
      return res.status(400).json({ error: 'Habit name must be 60 characters or fewer.' });
    }

    const insertResult = db.prepare('INSERT INTO habits (name) VALUES (?)').run(name);
    const createdHabit = db
      .prepare('SELECT id, name, created_at FROM habits WHERE id = ?')
      .get(insertResult.lastInsertRowid);

    res.status(201).json({
      ...createdHabit,
      completedToday: false,
      streak: 0,
    });
  } catch (err) {
    console.error('Error creating habit:', err);
    res.status(500).json({ error: 'Failed to create habit.' });
  }
});

// DELETE /api/habits/:id -> delete a habit and its logs (via CASCADE)
router.delete('/habits/:id', async (req, res) => {
  try {
    const id = parseHabitId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid habit ID.' });
    }

    const result = db.prepare('DELETE FROM habits WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Habit not found.' });
    }

    res.json({ message: 'Habit deleted successfully.', id });
  } catch (err) {
    console.error('Error deleting habit:', err);
    res.status(500).json({ error: 'Failed to delete habit.' });
  }
});

// POST /api/habits/:id/toggle -> toggle today's completion log for a habit
router.post('/habits/:id/toggle', async (req, res) => {
  try {
    const id = parseHabitId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid habit ID.' });
    }

    const habit = db.prepare('SELECT id FROM habits WHERE id = ?').get(id);
    if (!habit) {
      return res.status(404).json({ error: 'Habit not found.' });
    }

    const today = getDaysAgoString(0);
    const existingLog = db
      .prepare('SELECT id FROM habit_logs WHERE habit_id = ? AND date = ?')
      .get(id, today);

    let completedToday;
    if (existingLog) {
      db.prepare('DELETE FROM habit_logs WHERE id = ?').run(existingLog.id);
      completedToday = false;
    } else {
      db.prepare('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)').run(id, today);
      completedToday = true;
    }

    const habitLogs = db.prepare('SELECT date FROM habit_logs WHERE habit_id = ?').all(id);
    const dateSet = new Set(habitLogs.map((row) => row.date));

    res.json({
      id,
      completedToday,
      streak: calculateStreak(dateSet),
    });
  } catch (err) {
    console.error('Error toggling habit:', err);
    res.status(500).json({ error: 'Failed to toggle habit.' });
  }
});

// GET /api/stats -> overall daily progress and last 7 days summary
router.get('/stats', async (req, res) => {
  try {
    const today = getDaysAgoString(0);
    const totalHabits = db.prepare('SELECT COUNT(*) AS count FROM habits').get().count;
    const completedToday = db
      .prepare('SELECT COUNT(*) AS count FROM habit_logs WHERE date = ?')
      .get(today).count;

    const completionRate =
      totalHabits > 0 ? Math.round((completedToday / totalHabits) * 100) : 0;

    // Query completion counts grouped by date for the last 7 days
    const startDate = getDaysAgoString(6);
    const rows = db
      .prepare(
        'SELECT date, COUNT(*) AS completed FROM habit_logs WHERE date >= ? AND date <= ? GROUP BY date'
      )
      .all(startDate, today);

    const countsByDate = new Map(rows.map((row) => [row.date, row.completed]));
    const last7Days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const date = getDaysAgoString(i);
      last7Days.push({
        date,
        completed: countsByDate.get(date) || 0,
      });
    }

    res.json({
      totalHabits,
      completedToday,
      completionRate,
      last7Days,
    });
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch stats.' });
  }
});

module.exports = router;
