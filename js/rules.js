// RepRank game rules. The server (supabase/schema.sql) applies the same numbers.
// All values are starting values, to be tuned after testing with real users.

export const DAILY_XP_CAP = 600;
export const QUEST_BONUS_XP = 50;
export const MIN_CONFIDENCE = 0.5;
export const STEP_RULE = { stepsPerXp: 100, cap: 150 };
// Daily warm-up and recovery (routine.js): a fixed reward once a day each, for finishing the moves.
export const ROUTINE_RULE = {
  warmup: { name: 'Warm-up', xp: 10, minMs: 60000 },
  recovery: { name: 'Recovery', xp: 10, minMs: 90000 },
};

export const EXERCISES = {
  pushup: { id: 'pushup', name: 'Push-ups', single: 'push-up', unit: 'reps', xpLabel: '2 XP per rep', cap: 200, minMsPerUnit: 600, maxPerSet: 300 },
  squat: { id: 'squat', name: 'Squats', single: 'squat', unit: 'reps', xpLabel: '1 XP per rep', cap: 150, minMsPerUnit: 700, maxPerSet: 300 },
  situp: { id: 'situp', name: 'Sit-ups', single: 'sit-up', unit: 'reps', xpLabel: '1 XP per rep', cap: 150, minMsPerUnit: 700, maxPerSet: 300 },
  plank: { id: 'plank', name: 'Plank', single: 'plank', unit: 'seconds', xpLabel: '1 XP per 5 seconds', cap: 60, minMsPerUnit: 1000, maxPerSet: 1800 },
};
export const EXERCISE_IDS = ['pushup', 'squat', 'situp', 'plank'];

// GPS runs and walks. Runs are faster than RUN_MIN_KMH on average (moving time).
export const RUN_RULE = {
  cap: 120, // XP a day from runs and walks
  runMinKmh: 7.5,
  runMetersPerXp: 100, // 10 XP per km running
  walkMetersPerXp: 200, // 5 XP per km walking
  maxKmh: 25, // faster than this is a vehicle
  minMetersPerStep: 0.3, // fewer metres per step: steps without moving (phone shaking)
  maxMetersPerStep: 2.5, // more metres per step: moving without steps (bike, car)
  maxCadence: 240, // steps per minute
  minMeters: 50,
  maxMeters: 60000,
  maxMs: 6 * 3600 * 1000,
  maxVehicleShare: 0.2, // share of the session spent at vehicle speed
};

export const RANKS = [
  { name: 'Rookie', min: 1, color: '#9aa3c0' },
  { name: 'Fighter', min: 10, color: '#34d399' },
  { name: 'Warrior', min: 20, color: '#22d3ee' },
  { name: 'Champion', min: 35, color: '#a78bfa' },
  { name: 'Titan', min: 50, color: '#f59e0b' },
  { name: 'Legend', min: 75, color: '#f43f5e' },
];

// Daily quest targets by rank index (Rookie = 0).
export const QUESTS = [
  { pushup: 10, squat: 20, situp: 15, steps: 3000 },
  { pushup: 15, squat: 30, situp: 20, steps: 4000 },
  { pushup: 20, squat: 40, situp: 30, steps: 5000 },
  { pushup: 30, squat: 50, situp: 40, steps: 6000 },
  { pushup: 40, squat: 60, situp: 50, steps: 8000 },
  { pushup: 50, squat: 80, situp: 60, steps: 10000 },
];

export function rawXp(kind, amount) {
  const n = Math.max(0, Math.floor(amount || 0));
  switch (kind) {
    case 'pushup': return n * 2;
    case 'squat':
    case 'situp': return n;
    case 'plank': return Math.floor(n / 5);
    default: return 0;
  }
}

// Same checks the server runs before giving XP.
export function validateSet(kind, amount, durationMs, confidence) {
  const ex = EXERCISES[kind];
  if (!ex) return { ok: false, reason: 'unknown' };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'empty' };
  if (amount > ex.maxPerSet) return { ok: false, reason: 'too_many' };
  if (!(confidence >= MIN_CONFIDENCE)) return { ok: false, reason: 'low_confidence' };
  if (kind === 'plank') {
    if (amount * 1000 > durationMs + 1500) return { ok: false, reason: 'too_fast' };
  } else if (durationMs < amount * ex.minMsPerUnit) {
    return { ok: false, reason: 'too_fast' };
  }
  return { ok: true, reason: null };
}

// Same checks the server runs for a warm-up or recovery: nearly every move done, and not rushed.
export function validateRoutine(kind, moves, total, durationMs) {
  const r = ROUTINE_RULE[kind];
  if (!r) return { ok: false, reason: 'unknown' };
  if (!(moves > 0)) return { ok: false, reason: 'empty' };
  if (moves < total - 1) return { ok: false, reason: 'unfinished' };
  if (!(durationMs >= r.minMs)) return { ok: false, reason: 'rushed' };
  return { ok: true, reason: null };
}

export const REASON_TEXT = {
  unfinished: 'Finish all the moves (you can skip one) to earn the XP.',
  rushed: 'That was quicker than the moves can be done properly, so it earned no XP.',
  done_today: 'Already done today: the XP is once a day.',
  too_fast: 'This set was faster than a real set can be, so it earned no XP.',
  too_many: 'This set was longer than the maximum for one set, so it earned no XP.',
  low_confidence: 'The camera could not see your body clearly enough, so this set earned no XP.',
  empty: 'No reps were counted.',
  capped: 'You reached a daily XP limit, so part of this set earned no XP.',
  manual: 'Saved to your history. Typed-in workouts earn no XP.',
  vehicle: 'Part of this looked like travel in a vehicle (faster than anyone runs), so it earned no XP.',
  steps_mismatch: 'Your steps did not match the distance (for example cycling, travelling in a vehicle, or shaking the phone), so it earned no XP.',
  no_step_sensor: 'This phone has no step counter, so runs cannot be checked. Saved to your history without XP.',
  no_motion: 'Motion was off, so your steps could not be checked. Saved to your history without XP.',
  short: 'Too short to count. Go at least 50 metres.',
};

export function capFor(kind) {
  if (kind === 'steps') return STEP_RULE.cap;
  if (kind === 'run') return RUN_RULE.cap;
  if (kind === 'quest') return QUEST_BONUS_XP;
  if (ROUTINE_RULE[kind]) return ROUTINE_RULE[kind].xp;
  return EXERCISES[kind] ? EXERCISES[kind].cap : 0;
}

export function emptyDay() {
  return {
    xp: 0,
    byKind: { pushup: 0, squat: 0, situp: 0, plank: 0, steps: 0, run: 0, quest: 0, warmup: 0, recovery: 0 },
    reps: { pushup: 0, squat: 0, situp: 0, plank: 0 },
    steps: 0,
    runMeters: 0,
    questDone: false,
  };
}

export function awardable(day, kind, raw) {
  const kindLeft = capFor(kind) - (day.byKind[kind] || 0);
  const dayLeft = DAILY_XP_CAP - day.xp;
  return Math.max(0, Math.min(raw, kindLeft, dayLeft));
}

export function stepXpTotal(steps) {
  return Math.min(STEP_RULE.cap, Math.floor(Math.max(0, steps) / STEP_RULE.stepsPerXp));
}

// Levels: going from level n to n + 1 costs 100 x n XP. Total XP for level L = 50 x L x (L - 1).
export function xpForLevel(level) {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp) {
  const v = Math.max(0, xp || 0);
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + 0.08 * v)) / 2));
  while (xpForLevel(level + 1) <= v) level++;
  while (level > 1 && xpForLevel(level) > v) level--;
  return level;
}

export function levelProgress(xp) {
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: xp - start, need: next - start, toNext: next - xp, pct: (xp - start) / (next - start) };
}

export function rankIndexForLevel(level) {
  let idx = 0;
  RANKS.forEach((r, i) => { if (level >= r.min) idx = i; });
  return idx;
}

export function rankForLevel(level) {
  return RANKS[rankIndexForLevel(level)];
}

export function questFor(rankIndex) {
  return QUESTS[Math.max(0, Math.min(QUESTS.length - 1, rankIndex))];
}

export function questProgress(day, rankIndex) {
  const t = questFor(rankIndex);
  const tasks = [
    { id: 'pushup', label: 'Push-ups', target: t.pushup, done: Math.min(t.pushup, day.reps.pushup || 0) },
    { id: 'squat', label: 'Squats', target: t.squat, done: Math.min(t.squat, day.reps.squat || 0) },
    { id: 'situp', label: 'Sit-ups', target: t.situp, done: Math.min(t.situp, day.reps.situp || 0) },
    { id: 'steps', label: 'Steps', target: t.steps, done: Math.min(t.steps, day.steps || 0) },
  ];
  return { tasks, complete: tasks.every((x) => x.done >= x.target) };
}

// Dates use the phone's local calendar day.
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12));
}

export function weekStartKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dow = (new Date(y, m - 1, d, 12).getDay() + 6) % 7; // Monday = 0
  return addDays(key, -dow);
}

// Streak: days in a row with the daily quest done. One missed day per week is
// forgiven (a streak freeze), so a rest day does not break the streak.
export function computeStreak(questDays, today) {
  const yesterday = addDays(today, -1);
  let cursor = questDays.has(today) ? today : yesterday;
  let streak = 0;
  const frozenWeeks = new Set();
  for (let guard = 0; guard < 5000; guard++) {
    if (questDays.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
      continue;
    }
    const wk = weekStartKey(cursor);
    const prev = addDays(cursor, -1);
    if ((streak > 0 || cursor === yesterday) && !frozenWeeks.has(wk) && questDays.has(prev)) {
      frozenWeeks.add(wk);
      cursor = prev;
      continue;
    }
    break;
  }
  return { streak, freezeUsedThisWeek: frozenWeeks.has(weekStartKey(today)) };
}

export const STREAK_BADGES = [7, 30, 100];
