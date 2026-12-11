const todayDateEl = document.getElementById('today-date');
const motivationalLineEl = document.getElementById('motivational-line');
const errorBannerEl = document.getElementById('error-banner');
const errorMessageEl = document.getElementById('error-message');
const dismissErrorBtn = document.getElementById('dismiss-error');
const addHabitForm = document.getElementById('add-habit-form');
const habitInput = document.getElementById('habit-input');
const addHabitBtn = document.getElementById('add-habit-btn');
const progressTextEl = document.getElementById('progress-text');
const progressFillEl = document.getElementById('progress-fill');
const weekBarsEl = document.getElementById('week-bars');
const emptyStateEl = document.getElementById('empty-state');
const habitListEl = document.getElementById('habit-list');

const MOTIVATIONAL_LINES = [
  'Small daily wins build lasting momentum.',
  'Consistency beats intensity every single day.',
  'Show up today — your future self will thank you.',
  'One check-off at a time adds up fast.',
];

// Display formatted today's date and pick a motivational line for the day
function initHeader() {
  const now = new Date();
  todayDateEl.textContent = now.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  motivationalLineEl.textContent =
    MOTIVATIONAL_LINES[now.getDate() % MOTIVATIONAL_LINES.length];
}

function showError(message) {
  errorMessageEl.textContent = message;
  errorBannerEl.classList.remove('hidden');
}

function hideError() {
  errorBannerEl.classList.add('hidden');
  errorMessageEl.textContent = '';
}

// Helper around fetch() that parses JSON and throws friendly errors on failure
async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

// Render the list of habits
function renderHabits(habits) {
  habitListEl.innerHTML = '';

  if (habits.length === 0) {
    emptyStateEl.classList.remove('hidden');
    return;
  }

  emptyStateEl.classList.add('hidden');

  for (const habit of habits) {
    const li = document.createElement('li');
    li.className = `habit-item${habit.completedToday ? ' completed' : ''}`;

    // Clicking anywhere on the label/checkbox toggles today's completion
    const label = document.createElement('label');
    label.className = 'habit-toggle';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'habit-checkbox';
    checkbox.checked = habit.completedToday;
    checkbox.addEventListener('change', () => toggleHabit(habit.id));

    const nameSpan = document.createElement('span');
    nameSpan.className = 'habit-name';
    nameSpan.textContent = habit.name;

    label.append(checkbox, nameSpan);

    // Right side: streak count and delete button
    const meta = document.createElement('div');
    meta.className = 'habit-meta';

    const streakBadge = document.createElement('span');
    streakBadge.className = 'streak-badge';
    streakBadge.textContent = `🔥 ${habit.streak}`;
    streakBadge.title = `${habit.streak}-day streak`;

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteHabit(habit.id, habit.name));

    meta.append(streakBadge, deleteBtn);
    li.append(label, meta);
    habitListEl.appendChild(li);
  }
}

// Render today's progress bar and the 7-day CSS bar view
function renderStats(stats) {
  progressTextEl.textContent = `${stats.completedToday} of ${stats.totalHabits} done today`;
  progressFillEl.style.width = `${stats.completionRate}%`;

  weekBarsEl.innerHTML = '';
  const maxScale = Math.max(stats.totalHabits, ...stats.last7Days.map((d) => d.completed), 1);

  for (const day of stats.last7Days) {
    const col = document.createElement('div');
    col.className = 'day-col';

    const countEl = document.createElement('span');
    countEl.className = 'day-count';
    countEl.textContent = day.completed;

    const barWrap = document.createElement('div');
    barWrap.className = 'day-bar-wrap';
    barWrap.title = `${day.date}: ${day.completed} completed`;

    const barFill = document.createElement('div');
    barFill.className = 'day-bar-fill';
    const heightPercent = Math.round((day.completed / maxScale) * 100);
    barFill.style.height = `${heightPercent}%`;
    barWrap.appendChild(barFill);

    // Format YYYY-MM-DD into a short weekday label (Mon, Tue, ...)
    const [y, m, d] = day.date.split('-').map(Number);
    const shortDay = new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'short',
    });

    const labelEl = document.createElement('span');
    labelEl.className = 'day-label';
    labelEl.textContent = shortDay;

    col.append(countEl, barWrap, labelEl);
    weekBarsEl.appendChild(col);
  }
}

// Load habits and stats together from the backend
async function loadDashboard() {
  try {
    const [habits, stats] = await Promise.all([
      apiRequest('/api/habits'),
      apiRequest('/api/stats'),
    ]);
    renderHabits(habits);
    renderStats(stats);
  } catch (err) {
    showError(err.message || 'Unable to load habits from server.');
  }
}

async function addHabit(event) {
  event.preventDefault();
  hideError();

  const name = habitInput.value.trim();
  if (!name) {
    showError('Please enter a habit name.');
    return;
  }

  addHabitBtn.disabled = true;
  try {
    await apiRequest('/api/habits', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    habitInput.value = '';
    await loadDashboard();
  } catch (err) {
    showError(err.message);
  } finally {
    addHabitBtn.disabled = false;
    habitInput.focus();
  }
}

async function toggleHabit(id) {
  hideError();
  try {
    await apiRequest(`/api/habits/${id}/toggle`, { method: 'POST' });
    await loadDashboard();
  } catch (err) {
    showError(err.message);
    await loadDashboard();
  }
}

async function deleteHabit(id, name) {
  hideError();
  if (!window.confirm(`Delete "${name}" and all of its history?`)) {
    return;
  }

  try {
    await apiRequest(`/api/habits/${id}`, { method: 'DELETE' });
    await loadDashboard();
  } catch (err) {
    showError(err.message);
  }
}

dismissErrorBtn.addEventListener('click', hideError);
addHabitForm.addEventListener('submit', addHabit);

initHeader();
loadDashboard();
