// Local, on-phone storage. Everything works offline; the server is only needed for leaderboards.
import { emptyDay, levelFromXp } from './rules.js';
import { defaultGame, normaliseGame, recordsFromHistory } from './game.js';

const KEY = 'reprank.v1';
const MAX_ACTIVITIES = 1500;

export function defaultState() {
  return {
    v: 1,
    profile: null, // { name, color, createdAt }
    totals: { xp: 0 },
    days: {},
    activities: [], // { id, day, at, kind, amount, durationMs, confidence, xp, reason, manual, label, synced }
    steps: { enabled: true, lastCounter: null, lastReadAt: null },
    server: { url: '', key: '', playerId: null, secret: null, friendCode: null, registeredName: null, totalXp: null, lastSync: null, nameNote: null },
    settings: { vibrate: true, sound: true },
    bestStreak: 0,
    game: defaultGame(), // game layer (game.js): class, stats, gear, coins, quests. Never affects XP.
  };
}

function normaliseDay(d) {
  const base = emptyDay();
  return {
    ...base,
    ...d,
    byKind: { ...base.byKind, ...(d && d.byKind) },
    reps: { ...base.reps, ...(d && d.reps) },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    const s = { ...base, ...parsed };
    s.totals = { ...base.totals, ...parsed.totals };
    s.steps = { ...base.steps, ...parsed.steps };
    s.server = { ...base.server, ...parsed.server };
    s.settings = { ...base.settings, ...parsed.settings };
    s.days = {};
    Object.entries(parsed.days || {}).forEach(([k, d]) => { s.days[k] = normaliseDay(d); });
    s.activities = Array.isArray(parsed.activities) ? parsed.activities : [];
    s.activities.forEach((a) => { a.inflight = false; });
    s.game = normaliseGame(parsed.game, levelFromXp(s.totals.xp));
    if (s.game.fresh) {
      // Saved before the game layer existed: rebuild personal bests from the history.
      s.game.records = recordsFromHistory(s.activities);
    }
    delete s.game.fresh;
    return s;
  } catch (e) {
    console.warn('Could not read saved data', e);
    return defaultState();
  }
}

export function saveState(state) {
  if (state.activities.length > MAX_ACTIVITIES) {
    const keep = [];
    let extra = state.activities.length - MAX_ACTIVITIES;
    for (const a of state.activities) {
      if (extra > 0 && (a.synced || a.manual || !state.server.playerId)) { extra--; continue; }
      keep.push(a);
    }
    state.activities = keep;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save data', e);
  }
}

export function getDay(state, key) {
  if (!state.days[key]) state.days[key] = emptyDay();
  return state.days[key];
}

export function clearState() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

export function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  (globalThis.crypto || { getRandomValues: (x) => x.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
