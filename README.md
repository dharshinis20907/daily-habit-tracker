# Daily Habit Tracker

A clean, beginner-friendly full-stack web app for tracking daily habits, monitoring consecutive-day streaks, and viewing 7-day completion progress.

## Features
- Create daily habits (up to 60 characters) and delete them with confirmation
- Toggle today's completion with instant strike-through feedback
- Automatic consecutive-day streak counter (`🔥`)
- Daily progress bar (`X of Y done today`) and 7-day completion bar view
- Persistent Turso / libSQL database (falls back to local `./data/habits.db` when `TURSO_DATABASE_URL` is unset)

## Tech Stack
- **Backend:** Node.js, Express
- **Database:** Turso / SQLite (`@libsql/client`)
- **Frontend:** Plain HTML, CSS, and vanilla JavaScript

## Setup & Run Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env` and add your Turso credentials. Without `TURSO_DATABASE_URL`, the app uses `./data/habits.db` locally.
3. Start the server:
   ```bash
   npm start
   ```
   *(For auto-reload during development, run `npm run dev`.)*
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deploy on Vercel
1. Import the GitHub repository into [Vercel](https://vercel.com).
2. Add the following **Environment Variables** in your Vercel project settings:
   - `TURSO_DATABASE_URL` — Your Turso database URL (e.g., `libsql://your-db.turso.io`)
   - `TURSO_AUTH_TOKEN` — Your Turso database auth token
3. Deploy — `vercel.json` routes all requests to `server.js` and serves the `public/` directory.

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
├── vercel.json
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
