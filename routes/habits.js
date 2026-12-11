const express = require('express');
const { db } = require('../db/database');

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
    const [habitsResult, logsResult] = await Promise.all([
      db.execute('SELECT id, name, created_at FROM habits ORDER BY id ASC'),
      db.execute('SELECT habit_id, date FROM habit_logs'),
    ]);

    // Group completion dates by habit_id for fast lookup
    const logsByHabit = new Map();
    for (const log of logsResult.rows) {
      const habitId = Number(log.habit_id);
      if (!logsByHabit.has(habitId)) {
        logsByHabit.set(habitId, new Set());
      }
      logsByHabit.get(habitId).add(log.date);
    }

    const today = getDaysAgoString(0);
    const enrichedHabits = habitsResult.rows.map((habit) => {
      const habitId = Number(habit.id);
      const dateSet = logsByHabit.get(habitId) || new Set();
      return {
        id: habitId,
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

    const insertResult = await db.execute({
      sql: 'INSERT INTO habits (name) VALUES (?)',
      args: [name],
    });

    const createdResult = await db.execute({
      sql: 'SELECT id, name, created_at FROM habits WHERE id = ?',
      args: [Number(insertResult.lastInsertRowid)],
    });
    const createdHabit = createdResult.rows[0];

    res.status(201).json({
      id: Number(createdHabit.id),
      name: createdHabit.name,
      created_at: createdHabit.created_at,
      completedToday: false,
      streak: 0,
    });
  } catch (err) {
    console.error('Error creating habit:', err);
    res.status(500).json({ error: 'Failed to create habit.' });
  }
});

// DELETE /api/habits/:id -> delete a habit and its logs
router.delete('/habits/:id', async (req, res) => {
  try {
    const id = parseHabitId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid habit ID.' });
    }

    // Remove logs explicitly as well as relying on ON DELETE CASCADE for full libSQL compatibility
    await db.execute({
      sql: 'DELETE FROM habit_logs WHERE habit_id = ?',
      args: [id],
    });
    const result = await db.execute({
      sql: 'DELETE FROM habits WHERE id = ?',
      args: [id],
    });

    if (result.rowsAffected === 0) {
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

    const habitResult = await db.execute({
      sql: 'SELECT id FROM habits WHERE id = ?',
      args: [id],
    });
    if (habitResult.rows.length === 0) {
      return res.status(404).json({ error: 'Habit not found.' });
    }

    const today = getDaysAgoString(0);
    const existingResult = await db.execute({
      sql: 'SELECT id FROM habit_logs WHERE habit_id = ? AND date = ?',
      args: [id, today],
    });

    let completedToday;
    if (existingResult.rows.length > 0) {
      await db.execute({
        sql: 'DELETE FROM habit_logs WHERE id = ?',
        args: [Number(existingResult.rows[0].id)],
      });
      completedToday = false;
    } else {
      await db.execute({
        sql: 'INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)',
        args: [id, today],
      });
      completedToday = true;
    }

    const habitLogsResult = await db.execute({
      sql: 'SELECT date FROM habit_logs WHERE habit_id = ?',
      args: [id],
    });
    const dateSet = new Set(habitLogsResult.rows.map((row) => row.date));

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
    const startDate = getDaysAgoString(6);

    const [totalResult, todayResult, weekResult] = await Promise.all([
      db.execute('SELECT COUNT(*) AS count FROM habits'),
      db.execute({
        sql: 'SELECT COUNT(*) AS count FROM habit_logs WHERE date = ?',
        args: [today],
      }),
      db.execute({
        sql: 'SELECT date, COUNT(*) AS completed FROM habit_logs WHERE date >= ? AND date <= ? GROUP BY date',
        args: [startDate, today],
      }),
    ]);

    const totalHabits = Number(totalResult.rows[0]?.count || 0);
    const completedToday = Number(todayResult.rows[0]?.count || 0);
    const completionRate =
      totalHabits > 0 ? Math.round((completedToday / totalHabits) * 100) : 0;

    const countsByDate = new Map(
      weekResult.rows.map((row) => [row.date, Number(row.completed)])
    );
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
