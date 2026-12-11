# Daily Habit Tracker

A clean, beginner-friendly full-stack web app for tracking daily habits, monitoring consecutive-day streaks, and viewing 7-day completion progress.

## Features
- Create daily habits (up to 60 characters) and delete them with confirmation
- Toggle today's completion with instant strike-through feedback
- Automatic consecutive-day streak counter (`🔥`)
- Daily progress bar (`X of Y done today`) and 7-day completion bar view
- Persistent SQLite storage auto-created on first startup

## Tech Stack
- **Backend:** Node.js, Express
- **Database:** SQLite (`better-sqlite3`, stored at `./data/habits.db`)
- **Frontend:** Plain HTML, CSS, and vanilla JavaScript

## Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the server:
   ```bash
   npm start
   ```
   *(For auto-reload during development, run `npm run dev`.)*
3. Open [http://localhost:3000](http://localhost:3000) in your browser.

## API Endpoints
- `GET /api/habits` — List all habits with `completedToday` and `streak`
- `POST /api/habits` — Create a habit (`{ "name": "..." }`, non-empty, max 60 chars)
- `DELETE /api/habits/:id` — Delete a habit and its logs
- `POST /api/habits/:id/toggle` — Toggle today's completion for a habit
- `GET /api/stats` — Return `{ totalHabits, completedToday, completionRate, last7Days }`

## Folder Structure
```text
habit-tracker/
├── server.js
├── package.json
├── .env.example
├── .gitignore
├── README.md
├── db/
│   └── database.js
├── routes/
│   └── habits.js
└── public/
    ├── index.html
    ├── style.css
    └── script.js
```
