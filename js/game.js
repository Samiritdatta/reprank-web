// Thrive 360 game layer: character stats, classes, skills, battles, dungeons, the tower, chests and gear, the shop,
// quests, achievements, the world map and rank trials. Pure logic (no screen code); tested in tests/run_tests.mjs
// and tests/progression_sim.mjs (a simulated year of play).
//
// The one rule: XP and levels come only from real exercise (rules.js, checked again by the server).
// Everything in this file gives coins, looks, streak shields and battle strength. None of it gives XP.
//
// Pacing: an easy, rewarding start, then each step takes a little longer. A regular player (the daily quest about
// 5 days a week, about 20 km of runs and walks a week) reaches the end of the map and the story in about a year.
import * as R from './rules.js';

export const DAY_MS = 86400000;
export const GAME_VERSION = 3;

// ---------- saved state ----------
export function defaultGame() {
  return {
    v: GAME_VERSION,
    classId: null,
    classChangedAt: 0,
    alloc: { str: 0, core: 0, legs: 0, end: 0, agi: 0 },
    skills: [],
    coins: 0,
    shields: 0,
    items: [], // owned cosmetic item ids
    equipped: { head: null, aura: null, frame: null, trail: null },
    title: null,
    records: { pushup: 0, squat: 0, situp: 0, plank: 0, runMeters: 0, best3kMs: null, best5kMs: null, maxCombo: 0 },
    dungeons: {}, // id -> { clears, bestMs }
    clearLog: [], // [{ id, day, at }] latest 300
    keys: { day: '', used: 0 },
    activeRunDungeon: null, // { id, startedAt } while a run dungeon is under way
    tower: { best: 0 }, // highest tower floor cleared
    weeklyDone: [], // week keys whose weekly dungeon reward was collected
    chapters: [], // claimed chapter ids
    weekly: { week: '', claimed: [] },
    side: [], // claimed side quest ids
    achievements: {}, // id -> timestamp
    trials: {}, // rank name -> timestamp claimed
    zones: [], // claimed map region ids
    milestones: [], // map milestone km already paid
    kills: 0, // monsters defeated in free training, all time
    bought: 0,
    chestsOpened: 0,
    pending: [], // chests waiting to be opened: [{ tier, source }]
    freeKills: { day: '', count: 0 },
    lootSeed: 1,
    questPopupDay: '',
    questRewardDays: [],
    shieldDays: [],
    shieldCheckDay: '',
    levelRewarded: 1,
    hours: {}, // day -> [earliest hour, latest hour] of a counted set
    slash: { day: '', coins: 0, best: 0, plays: 0 }, // Plate Slash mini-game (slash.js): coins today, best score
    welcomed: false,
  };
}

export function normaliseGame(raw, level = 1) {
  const base = defaultGame();
  if (!raw || typeof raw !== 'object') return { ...base, levelRewarded: level, fresh: true };
  const g = { ...base, ...raw };
  g.alloc = { ...base.alloc, ...raw.alloc };
  g.equipped = { ...base.equipped, ...raw.equipped };
  g.records = { ...base.records, ...raw.records };
  g.keys = { ...base.keys, ...raw.keys };
  g.weekly = { ...base.weekly, ...raw.weekly };
  g.freeKills = { ...base.freeKills, ...raw.freeKills };
  g.tower = { ...base.tower, ...raw.tower };
  g.slash = { ...base.slash, ...(raw.slash && typeof raw.slash === 'object' ? raw.slash : {}) };
  for (const k of ['skills', 'items', 'clearLog', 'chapters', 'side', 'zones', 'pending', 'questRewardDays', 'shieldDays', 'weeklyDone', 'milestones']) {
    g[k] = Array.isArray(raw[k]) ? raw[k] : [];
  }
  for (const k of ['dungeons', 'achievements', 'trials', 'hours']) g[k] = raw[k] && typeof raw[k] === 'object' ? raw[k] : {};
  for (const k of ['coins', 'shields', 'kills', 'bought', 'chestsOpened']) g[k] = Number.isFinite(raw[k]) ? raw[k] : 0;
  // Saves from 2.0: gear that no longer exists is dropped and skills keep their ids.
  g.items = g.items.filter((id) => itemById(id));
  for (const s of Object.keys(g.equipped)) if (g.equipped[s] && !g.items.includes(g.equipped[s])) g.equipped[s] = null;
  g.skills = g.skills.filter((id) => SKILLS.some((s) => s.id === id));
  g.v = GAME_VERSION;
  return g;
}

// Best sets and runs from the saved history, for players who trained before the game layer existed.
export function recordsFromHistory(activities) {
  const rec = defaultGame().records;
  for (const a of activities || []) {
    const counted = !a.manual && (!a.reason || a.reason === 'capped');
    if (!counted) continue;
    if (a.kind in rec && a.kind !== 'runMeters' && typeof a.amount === 'number') rec[a.kind] = Math.max(rec[a.kind], a.amount);
    if (a.kind === 'run') noteRunRecord(rec, a.amount, a.durationMs);
  }
  return rec;
}

function noteRunRecord(rec, meters, movingMs) {
  if (!(meters > 0) || !(movingMs > 0)) return;
  rec.runMeters = Math.max(rec.runMeters, meters);
  if (meters >= 3000) {
    const t = Math.round((movingMs * 3000) / meters);
    rec.best3kMs = rec.best3kMs == null ? t : Math.min(rec.best3kMs, t);
  }
  if (meters >= 5000) {
    const t = Math.round((movingMs * 5000) / meters);
    rec.best5kMs = rec.best5kMs == null ? t : Math.min(rec.best5kMs, t);
  }
}

// Call after a counted set (valid, earned or capped XP).
export function noteSet(game, kind, amount, at = Date.now()) {
  if (kind in game.records) game.records[kind] = Math.max(game.records[kind] || 0, amount);
  noteHour(game, at);
}

export function noteRun(game, meters, movingMs, at = Date.now()) {
  noteRunRecord(game.records, meters, movingMs);
  noteHour(game, at);
}

function noteHour(game, at) {
  const d = new Date(at);
  const key = R.dayKey(d);
  const h = d.getHours() + d.getMinutes() / 60;
  const cur = game.hours[key];
  game.hours[key] = cur ? [Math.min(cur[0], h), Math.max(cur[1], h)] : [h, h];
}

// ---------- seeded random numbers (chests, deals, monster health) ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- lifetime totals ----------
export function lifetime(state) {
  const t = { pushup: 0, squat: 0, situp: 0, plank: 0, steps: 0, runMeters: 0, trainDays: 0, questDays: 0, bestDayPushups: 0, bestDayReps: 0 };
  for (const d of Object.values(state.days || {})) {
    const r = d.reps || {};
    t.pushup += r.pushup || 0; t.squat += r.squat || 0; t.situp += r.situp || 0; t.plank += r.plank || 0;
    t.steps += d.steps || 0; t.runMeters += d.runMeters || 0;
    if (d.xp > 0) t.trainDays++;
    if (d.questDone) t.questDays++;
    t.bestDayPushups = Math.max(t.bestDayPushups, r.pushup || 0);
    t.bestDayReps = Math.max(t.bestDayReps, (r.pushup || 0) + (r.squat || 0) + (r.situp || 0));
  }
  return t;
}

function sumDays(state, fromKey, toKey) {
  const t = { pushup: 0, squat: 0, situp: 0, plank: 0, steps: 0, runMeters: 0, trainDays: 0 };
  for (const [k, d] of Object.entries(state.days || {})) {
    if (k < fromKey || k > toKey) continue;
    const r = d.reps || {};
    t.pushup += r.pushup || 0; t.squat += r.squat || 0; t.situp += r.situp || 0; t.plank += r.plank || 0;
    t.steps += d.steps || 0; t.runMeters += d.runMeters || 0;
    if (d.xp > 0) t.trainDays++;
  }
  return t;
}

// ---------- stats ----------
export const STATS = [
  { id: 'str', short: 'STR', name: 'Strength', color: '#fb7185', from: 'Push-ups hit harder · grows with push-ups' },
  { id: 'core', short: 'CORE', name: 'Core', color: '#a78bfa', from: 'Sit-ups and planks hit harder · grows with both' },
  { id: 'legs', short: 'LEGS', name: 'Legs', color: '#f59e0b', from: 'Squats hit harder · grows with squats' },
  { id: 'end', short: 'END', name: 'Endurance', color: '#22d3ee', from: 'Bosses heal less · grows with runs and walks' },
  { id: 'agi', short: 'AGI', name: 'Agility', color: '#34d399', from: 'More critical hits · grows with daily steps' },
];

export function baseStats(life) {
  return {
    str: 5 + Math.floor(life.pushup / 20),
    core: 5 + Math.floor((life.situp + life.plank / 4) / 20),
    legs: 5 + Math.floor(life.squat / 25),
    end: 5 + Math.floor(life.runMeters / 1000),
    agi: 5 + Math.floor(life.steps / 25000),
  };
}

export const statPointsTotal = (level) => Math.max(0, level - 1) * 3;

export function stats(state, level) {
  const base = baseStats(lifetime(state));
  const alloc = state.game.alloc;
  const total = {};
  let spent = 0;
  for (const s of STATS) { total[s.id] = base[s.id] + (alloc[s.id] || 0); spent += alloc[s.id] || 0; }
  const unspent = Math.max(0, statPointsTotal(level) - spent);
  const power = Math.round((total.str * 1.2 + total.core + total.legs + total.end + total.agi) * 10 + level * 20);
  return { base, alloc, total, unspent, power };
}

export function allocate(state, level, statId, n = 1) {
  if (!STATS.some((s) => s.id === statId)) return false;
  const st = stats(state, level);
  if (st.unspent < n || n <= 0) return false;
  state.game.alloc[statId] = (state.game.alloc[statId] || 0) + n;
  return true;
}

// ---------- classes (proficiency) ----------
// Each class is naturally best at some battle parameters: a head start, and its own branches work 1.5 times as well.
export const PROFICIENCY = 1.5;
export const CLASSES = {
  striker: {
    id: 'striker', name: 'Striker', color: '#fb7185', role: 'Damage · hits harder with every rep',
    branches: ['push'], bonus: { damage: 0.10 },
    bars: { DMG: 90, CRIT: 40, HEAL: 35, MAP: 35 },
    skill: 'Heavy Hands', skillText: '+10% damage from the start, and Push skills work 1.5 times as well.',
  },
  guardian: {
    id: 'guardian', name: 'Guardian', color: '#a78bfa', role: 'Critical hits · lands more double-damage hits',
    branches: ['core'], bonus: { crit: 0.05 },
    bars: { DMG: 45, CRIT: 90, HEAL: 40, MAP: 35 },
    skill: 'Keen Eye', skillText: '+5% critical hit chance from the start, and Core skills work 1.5 times as well.',
  },
  runner: {
    id: 'runner', name: 'Runner', color: '#22d3ee', role: 'Endurance · bosses heal less, the map goes faster',
    branches: ['legs', 'cardio'], bonus: { healCut: 0.20, map: 0.10 },
    bars: { DMG: 40, CRIT: 35, HEAL: 85, MAP: 90 },
    skill: 'Relentless', skillText: 'Bosses heal 20% less and runs count 10% further on the map from the start. Legs and Cardio skills work 1.5 times as well.',
  },
};
export const CLASS_IDS = ['striker', 'guardian', 'runner'];
export const CLASS_CHANGE_MS = 7 * DAY_MS;

export function classChangeWait(game, now = Date.now()) {
  if (!game.classId) return 0;
  return Math.max(0, game.classChangedAt + CLASS_CHANGE_MS - now);
}

export function setClass(game, id, now = Date.now()) {
  if (!CLASSES[id]) return false;
  if (game.classId === id) return true;
  if (classChangeWait(game, now) > 0) return false;
  game.classId = id;
  game.classChangedAt = now;
  return true;
}

// ---------- skills ----------
export const BRANCHES = [
  { id: 'push', name: 'Push', color: '#fb7185', unit: 'push-ups', per: 0.08, effect: 'damage', effectText: '+8% damage on every rep' },
  { id: 'legs', name: 'Legs', color: '#f59e0b', unit: 'squats', per: 0.12, effect: 'healCut', effectText: 'bosses heal 12% less' },
  { id: 'core', name: 'Core', color: '#a78bfa', unit: 'core', per: 0.03, effect: 'crit', effectText: '+3% critical hit chance' },
  { id: 'cardio', name: 'Cardio', color: '#22d3ee', unit: 'km', per: 0.05, effect: 'map', effectText: '+5% world map distance' },
];

// need: lifetime amounts (push-ups, squats, sit-ups, plank seconds, km). parents: any one must be unlocked.
export const SKILLS = [
  { id: 'p1', branch: 'push', row: 0, name: 'Incline push-up', level: 2, need: { pushup: 30 }, parents: [], how: 'Hands on a bed or bench.' },
  { id: 'p2', branch: 'push', row: 0, name: 'Wide push-up', level: 2, need: { pushup: 30 }, parents: [], how: 'Hands wider than your shoulders.' },
  { id: 'p3', branch: 'push', row: 1, name: 'Diamond push-up', level: 8, need: { pushup: 400 }, parents: ['p1', 'p2'], how: 'Hands close together under your chest.' },
  { id: 'p4', branch: 'push', row: 2, name: 'Decline push-up', level: 16, need: { pushup: 1500 }, parents: ['p3'], how: 'Feet raised on a step.' },
  { id: 'p5', branch: 'push', row: 2, name: 'Archer push-up', level: 22, need: { pushup: 2500 }, parents: ['p3'], how: 'Shift your weight to one arm.' },
  { id: 'p6', branch: 'push', row: 3, name: 'One-arm push-up', level: 32, need: { pushup: 6000 }, parents: ['p4', 'p5'], legendary: true, how: 'The final form.' },
  { id: 'l1', branch: 'legs', row: 0, name: 'Sumo squat', level: 2, need: { squat: 40 }, parents: [], how: 'Wide stance, toes out.' },
  { id: 'l2', branch: 'legs', row: 0, name: 'Split squat', level: 2, need: { squat: 40 }, parents: [], how: 'One foot forward, one back.' },
  { id: 'l3', branch: 'legs', row: 1, name: 'Jump squat', level: 8, need: { squat: 500 }, parents: ['l1', 'l2'], how: 'Explode up at the top.' },
  { id: 'l4', branch: 'legs', row: 2, name: 'Walking lunge', level: 16, need: { squat: 1800 }, parents: ['l3'], how: 'Step forward and drop the back knee.' },
  { id: 'l5', branch: 'legs', row: 2, name: 'Cossack squat', level: 22, need: { squat: 3000 }, parents: ['l3'], how: 'Shift side to side, one leg straight.' },
  { id: 'l6', branch: 'legs', row: 3, name: 'Pistol squat', level: 32, need: { squat: 7000 }, parents: ['l4', 'l5'], legendary: true, how: 'A full squat on one leg.' },
  { id: 'c1', branch: 'core', row: 0, name: 'Crunch', level: 2, need: { situp: 30 }, parents: [], how: 'Shoulders up, lower back down.' },
  { id: 'c2', branch: 'core', row: 0, name: 'Forearm plank', level: 2, need: { plank: 120 }, parents: [], how: 'Elbows under your shoulders.' },
  { id: 'c3', branch: 'core', row: 1, name: 'V-up', level: 8, need: { situp: 400 }, parents: ['c1', 'c2'], how: 'Hands and feet meet at the top.' },
  { id: 'c4', branch: 'core', row: 2, name: 'Side plank', level: 16, need: { plank: 3600 }, parents: ['c3'], how: 'On one forearm, hips up.' },
  { id: 'c5', branch: 'core', row: 2, name: 'Hollow hold', level: 22, need: { plank: 7200 }, parents: ['c3'], how: 'Lower back pressed down, legs low.' },
  { id: 'c6', branch: 'core', row: 3, name: 'Dragon flag', level: 32, need: { situp: 5000 }, parents: ['c4', 'c5'], legendary: true, how: 'The final form.' },
  { id: 'r1', branch: 'cardio', row: 0, name: 'Brisk walk', level: 2, need: { km: 2 }, parents: [], how: 'Fast enough to talk in short sentences.' },
  { id: 'r2', branch: 'cardio', row: 0, name: 'Easy run', level: 2, need: { km: 2 }, parents: [], how: 'A pace you can keep for 20 minutes.' },
  { id: 'r3', branch: 'cardio', row: 1, name: 'Tempo run', level: 8, need: { km: 40 }, parents: ['r1', 'r2'], how: 'Comfortably hard for 10 minutes.' },
  { id: 'r4', branch: 'cardio', row: 2, name: 'Hill run', level: 16, need: { km: 200 }, parents: ['r3'], how: 'Find a slope and climb it.' },
  { id: 'r5', branch: 'cardio', row: 2, name: 'Long run', level: 22, need: { km: 400 }, parents: ['r3'], how: 'Slow and long.' },
  { id: 'r6', branch: 'cardio', row: 3, name: 'Ultra stride', level: 32, need: { km: 800 }, parents: ['r4', 'r5'], legendary: true, how: 'The final form.' },
];

export const skillPointsTotal = (level) => Math.floor(Math.max(1, level) / 2);

export function skillPointsLeft(game, level) {
  return Math.max(0, skillPointsTotal(level) - game.skills.length);
}

function lifeAmount(life, key) {
  if (key === 'km') return life.runMeters / 1000;
  return life[key] || 0;
}

export function skillStatus(state, level, id, life = null) {
  const s = SKILLS.find((x) => x.id === id);
  if (!s) return { state: 'missing' };
  if (state.game.skills.includes(id)) return { state: 'unlocked', skill: s };
  const lt = life || lifetime(state);
  const needs = Object.entries(s.need).map(([k, n]) => ({ key: k, need: n, have: lifeAmount(lt, k), ok: lifeAmount(lt, k) >= n }));
  const parentOk = s.parents.length === 0 || s.parents.some((p) => state.game.skills.includes(p));
  const levelOk = level >= s.level;
  const pointOk = skillPointsLeft(state.game, level) > 0;
  const ready = parentOk && levelOk && needs.every((x) => x.ok) && pointOk;
  return { state: ready ? 'ready' : 'locked', skill: s, needs, parentOk, levelOk, pointOk };
}

export function unlockSkill(state, level, id) {
  const st = skillStatus(state, level, id);
  if (st.state !== 'ready') return false;
  state.game.skills.push(id);
  return true;
}

// Strength of a branch for this player: skills unlocked × effect per skill × class proficiency.
export function branchBonus(game, branchId) {
  const b = BRANCHES.find((x) => x.id === branchId);
  const n = SKILLS.filter((s) => s.branch === branchId && game.skills.includes(s.id)).length;
  const cls = CLASSES[game.classId];
  const prof = cls && cls.branches.includes(branchId) ? PROFICIENCY : 1;
  return n * b.per * prof;
}

// Everything that shapes a battle, from class, skills and stats. Never touches XP.
export function proficiency(state, level) {
  const g = state.game;
  const cls = CLASSES[g.classId];
  const bonus = (cls && cls.bonus) || {};
  const st = stats(state, level).total;
  const damage = (bonus.damage || 0) + branchBonus(g, 'push');
  const crit = Math.min(0.6, 0.05 + (bonus.crit || 0) + branchBonus(g, 'core') + st.agi * 0.0005);
  const healCut = Math.min(0.9, (bonus.healCut || 0) + branchBonus(g, 'legs') + Math.min(0.3, st.end * 0.001));
  const map = (bonus.map || 0) + branchBonus(g, 'cardio');
  return { damage, crit, healFactor: 1 - healCut, healCut, map };
}

export function mapDistanceFactor(state) {
  const g = state.game;
  const cls = CLASSES[g.classId];
  return 1 + ((cls && cls.bonus.map) || 0) + branchBonus(g, 'cardio');
}

// ---------- battle ----------
// Monster health is a big number; each rep takes off your damage. Bases in "push-up units": a push-up hits 1,000,
// a squat or sit-up 750, a plank second 333, so a level-1 monster takes about 15 push-ups, 20 squats or 45 seconds.
export const BASE_DAMAGE = { pushup: 1000, squat: 750, situp: 750, plank: 333 };
const STAT_FOR = { pushup: 'str', squat: 'legs', situp: 'core', plank: 'core' };
export const COMBO_GAP_MS = 4000;
export const FREE_KILLS_PER_DAY = 10;
export const freeKillCoins = (level) => 3 + Math.floor(Math.max(1, level) / 10);

export function damagePerRep(state, level, kind) {
  const st = stats(state, level).total;
  const p = proficiency(state, level);
  return Math.max(1, Math.round(BASE_DAMAGE[kind] * (1 + (st[STAT_FOR[kind]] || 0) / 200) * (1 + p.damage)));
}

// How strong a regular player of this level is (stats, points, skills), measured against a new player.
// Monsters and dungeon bosses are sized from this; a stronger hero needs fewer reps. Tuned by tests/progression_sim.mjs.
export function expectedStrength(level) {
  const l = Math.max(1, level) - 1;
  return 1.025 + 0.048 * l + 0.0026 * l * l;
}

// Reps a regular player needs for a free-training monster: 15 push-ups at level 1, a little more as you climb.
export const monsterReps = (level) => 15 + 0.2 * (Math.max(1, level) - 1);

function jitter(seed) {
  return 0.94 + rng(seed)() * 0.12;
}

export function monsterHp(level, seed = 1) {
  return Math.round(BASE_DAMAGE.pushup * expectedStrength(level) * monsterReps(level) * jitter(seed));
}

// Original monster families (drawn in monsters.js). Free-training monsters by level band.
export const ENEMIES = [
  { id: 'dummy', name: 'Training Dummy', family: 'dummy', color: '#c8a26b', minLevel: 1 },
  { id: 'gel', name: 'Gel Brute', family: 'slime', color: '#34d399', minLevel: 4 },
  { id: 'imp', name: 'Thorn Imp', family: 'imp', color: '#fb923c', minLevel: 8 },
  { id: 'wolf', name: 'Dusk Wolf', family: 'wolf', color: '#7c5cff', minLevel: 12 },
  { id: 'bones', name: 'Bone Soldier', family: 'skeleton', color: '#e2e6f3', minLevel: 16 },
  { id: 'golem', name: 'Iron Golem', family: 'golem', color: '#9aa3c0', minLevel: 20 },
  { id: 'spider', name: 'Cave Spider', family: 'spider', color: '#a3e635', minLevel: 25 },
  { id: 'crawler', name: 'Deep Crawler', family: 'crawler', color: '#22d3ee', minLevel: 30 },
  { id: 'wyrm', name: 'Ember Wyrm', family: 'wyrm', color: '#f97316', minLevel: 36 },
  { id: 'knight', name: 'Void Knight', family: 'knight', color: '#818cf8', minLevel: 45 },
  { id: 'demon', name: 'Abyss Demon', family: 'demon', color: '#f43f5e', minLevel: 60 },
];

// The n-th monster of a set: mostly your level band, sometimes the band below.
export function freeEnemy(level, n = 0, seed = 0) {
  const pool = ENEMIES.filter((e) => level >= e.minLevel);
  const lower = pool.length > 1 && n % 3 === 2;
  const pick = lower ? pool[pool.length - 2] : pool[pool.length - 1];
  const s = hashString(`m${level}-${n}-${seed}`);
  const lvl = Math.max(1, level - (lower ? 2 : 0));
  const maxHp = monsterHp(lvl, s);
  return { name: pick.name, family: pick.family, color: pick.color, level: lvl, maxHp, hp: maxHp, boss: false };
}

export class Battle {
  // heal: { type: 'regen' | 'surge', factor } for bosses; rand: random numbers for critical hits.
  constructor({ kind, perRep, enemy, crit = 0.05, heal = null, rand = Math.random }) {
    this.kind = kind;
    this.perRep = perRep;
    this.enemy = { ...enemy };
    this.crit = crit;
    this.heal = heal;
    this.rand = rand;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastHit = -Infinity;
    this.power = 0; // 0..100; at 100 the next hit is a power strike
    this.damage = 0;
    this.kills = 0;
    this.crits = 0;
    this.healed = 0;
    this.plankMs = 0;
    this.lastUpdate = null;
    this.healCarry = 0;
    this.lastSurge = null;
  }

  apply(dmg) {
    if (this.enemy.hp <= 0) return false;
    this.damage += dmg;
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    const defeated = this.enemy.hp <= 0;
    if (defeated) this.kills++;
    return defeated;
  }

  strike(t, chain) {
    this.combo = chain ? this.combo + 1 : 1;
    this.lastHit = t;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    let mult = 1;
    let kind = 'hit';
    if (this.power >= 100) { mult = 3; kind = 'power'; this.power = 0; } else {
      this.power = Math.min(100, this.power + 10);
      if (this.rand() < this.crit) { mult = 2; kind = 'crit'; this.crits++; }
    }
    const dmg = Math.round(this.perRep * mult);
    const defeated = this.apply(dmg);
    return { dmg, kind, combo: this.combo, defeated };
  }

  // One counted rep at time t (ms).
  hit(t) {
    return this.strike(t, t - this.lastHit <= COMBO_GAP_MS);
  }

  // Plank: a hit for every full second held. Returns the hits that landed in this tick.
  tick(dtMs, holding, t = 0) {
    if (!holding || dtMs <= 0) return [];
    this.plankMs += dtMs;
    const out = [];
    while (this.plankMs >= 1000) {
      this.plankMs -= 1000;
      out.push(this.strike(t, true));
    }
    return out;
  }

  // Boss healing, called every frame. Regen: heals 1.5% of max health per second after 2.5 s without a hit.
  // Surge: heals 6% every 25 s. Both are cut by Legs skills, Endurance and the Runner class. Returns health healed.
  update(t) {
    const h = this.heal;
    const dt = this.lastUpdate == null ? 0 : Math.max(0, t - this.lastUpdate);
    this.lastUpdate = t;
    if (this.lastSurge == null) this.lastSurge = t;
    if (!h || this.enemy.hp <= 0) return 0;
    let amount = 0;
    if (h.type === 'regen' && t - this.lastHit > 2500) {
      this.healCarry += this.enemy.maxHp * 0.015 * (dt / 1000) * h.factor;
      amount = Math.floor(this.healCarry);
      this.healCarry -= amount;
    } else if (h.type === 'surge' && t - this.lastSurge >= 25000) {
      this.lastSurge = t;
      amount = Math.round(this.enemy.maxHp * 0.06 * h.factor);
    }
    amount = Math.min(amount, this.enemy.maxHp - this.enemy.hp);
    if (amount > 0) { this.enemy.hp += amount; this.healed += amount; }
    return Math.max(0, amount);
  }

  respawn(enemy) {
    this.enemy = { ...enemy };
  }
}

// Coins for monsters defeated in free training (capped each day).
export function payKills(game, day, kills, level) {
  if (game.freeKills.day !== day) game.freeKills = { day, count: 0 };
  game.kills += Math.max(0, kills);
  const n = Math.max(0, Math.min(kills, FREE_KILLS_PER_DAY - game.freeKills.count));
  game.freeKills.count += n;
  const coins = n * freeKillCoins(level);
  game.coins += coins;
  return coins;
}

// ---------- dungeons ----------
// Camera dungeons: beat the boss before the time runs out. The boss is sized so a regular player of the dungeon's
// level needs about `target` reps (plank: seconds); stronger heroes need fewer. Run dungeons: distance in time.
export const DUNGEONS = [
  // Normal
  { id: 'crypt', tier: 'normal', name: 'Crypt of Squats', kind: 'squat', target: 30, limitSec: 120, level: 1, boss: 'Bone Sentinel', family: 'skeleton', color: '#e2e6f3', heal: 'regen', chest: 'bronze' },
  { id: 'forge', tier: 'normal', name: 'The Iron Forge', kind: 'pushup', target: 20, limitSec: 120, level: 2, boss: 'Forge Golem', family: 'golem', color: '#fb923c', heal: 'regen', chest: 'bronze' },
  { id: 'catacombs', tier: 'normal', name: 'Core Catacombs', kind: 'situp', target: 25, limitSec: 120, level: 3, boss: 'Crypt Crawler', family: 'crawler', color: '#a78bfa', heal: 'regen', chest: 'bronze' },
  { id: 'bastion', tier: 'normal', name: 'Plank Bastion', kind: 'plank', target: 60, limitSec: 150, level: 4, boss: 'Stone Warden', family: 'golem', color: '#94a3b8', heal: 'surge', chest: 'silver' },
  { id: 'caverns', tier: 'normal', name: 'Cardio Caverns', kind: 'run', target: 2000, limitSec: 900, level: 5, boss: 'Cave Runner', family: 'wolf', color: '#22d3ee', chest: 'silver' },
  { id: 'mossden', tier: 'normal', name: 'Moss Den', kind: 'situp', target: 40, limitSec: 150, level: 6, boss: 'Moss Brute', family: 'slime', color: '#84cc16', heal: 'regen', chest: 'bronze' },
  { id: 'warden', tier: 'normal', name: 'Hall of the Warden', kind: 'pushup', target: 35, limitSec: 180, level: 7, boss: 'Warden of Iron', family: 'knight', color: '#ffc857', heal: 'surge', chest: 'silver', story: true },
  { id: 'wolfpass', tier: 'normal', name: 'Wolf Pass', kind: 'squat', target: 45, limitSec: 150, level: 8, boss: 'Alpha Dusk Wolf', family: 'wolf', color: '#7c5cff', heal: 'regen', chest: 'silver' },
  { id: 'stairs', tier: 'normal', name: 'Ember Stairs', kind: 'squat', target: 60, limitSec: 180, level: 9, boss: 'Ember Climber', family: 'imp', color: '#fb923c', heal: 'regen', chest: 'silver' },
  { id: 'mire', tier: 'normal', name: 'Mire of Sloth', kind: 'plank', target: 90, limitSec: 180, level: 10, boss: 'Bog Lurker', family: 'slime', color: '#65a30d', heal: 'surge', chest: 'silver' },
  { id: 'trail', tier: 'normal', name: 'Forest Trail', kind: 'run', target: 3000, limitSec: 1200, level: 11, boss: 'Trail Stalker', family: 'wolf', color: '#34d399', chest: 'silver' },
  // Hard
  { id: 'deepcrypt', tier: 'hard', name: 'Deep Crypt', kind: 'squat', target: 60, limitSec: 150, level: 12, boss: 'Bone Colossus', family: 'skeleton', color: '#f5f5f4', heal: 'surge', chest: 'silver' },
  { id: 'spire', tier: 'hard', name: 'Venom Spire', kind: 'situp', target: 60, limitSec: 180, level: 13, boss: 'Spire Spider', family: 'spider', color: '#a3e635', heal: 'regen', chest: 'silver' },
  { id: 'molten', tier: 'hard', name: 'Molten Forge', kind: 'pushup', target: 40, limitSec: 150, level: 14, boss: 'Molten Golem', family: 'golem', color: '#f97316', heal: 'regen', chest: 'gold' },
  { id: 'keep', tier: 'hard', name: 'Bastion Keep', kind: 'plank', target: 120, limitSec: 210, level: 16, boss: 'Keep Guardian', family: 'knight', color: '#a78bfa', heal: 'surge', chest: 'gold' },
  { id: 'ridge', tier: 'hard', name: 'Storm Ridge', kind: 'run', target: 5000, limitSec: 1800, level: 17, boss: 'Storm Courier', family: 'wolf', color: '#38bdf8', chest: 'gold' },
  { id: 'frostcave', tier: 'hard', name: 'Frost Cave', kind: 'pushup', target: 45, limitSec: 180, level: 18, boss: 'Frost Wyrm', family: 'wyrm', color: '#7dd3fc', heal: 'surge', chest: 'gold' },
  { id: 'sunkenhall', tier: 'hard', name: 'Sunken Hall', kind: 'squat', target: 80, limitSec: 210, level: 20, boss: 'Tide Horror', family: 'crawler', color: '#2dd4bf', heal: 'regen', chest: 'gold' },
  { id: 'ironmaw', tier: 'hard', name: 'Iron Maw', kind: 'situp', target: 70, limitSec: 210, level: 22, boss: 'The Iron Maw', family: 'golem', color: '#cbd5e1', heal: 'surge', chest: 'gold' },
  // Nightmare
  { id: 'abyss', tier: 'nightmare', name: 'The Abyss Pit', kind: 'pushup', target: 60, limitSec: 180, level: 24, boss: 'Abyss Lord', family: 'demon', color: '#f43f5e', heal: 'surge', chest: 'legend' },
  { id: 'voidkeep', tier: 'nightmare', name: 'Void Keep', kind: 'plank', target: 180, limitSec: 300, level: 26, boss: 'Void Knight Captain', family: 'knight', color: '#818cf8', heal: 'surge', chest: 'gold' },
  { id: 'titansteps', tier: 'nightmare', name: 'Titan Steps', kind: 'squat', target: 120, limitSec: 300, level: 27, boss: 'Stone Titan', family: 'golem', color: '#a8a29e', heal: 'regen', chest: 'legend' },
  { id: 'stormcoast', tier: 'nightmare', name: 'Storm Coast Run', kind: 'run', target: 10000, limitSec: 3600, level: 28, boss: 'Gale Rider', family: 'wolf', color: '#60a5fa', chest: 'legend' },
  { id: 'dreadhive', tier: 'nightmare', name: 'Dread Hive', kind: 'situp', target: 90, limitSec: 240, level: 30, boss: 'Hive Queen', family: 'spider', color: '#facc15', heal: 'regen', chest: 'legend' },
  { id: 'ashfall', tier: 'nightmare', name: 'Ashfall Crater', kind: 'pushup', target: 75, limitSec: 240, level: 32, boss: 'Ash Dragon', family: 'wyrm', color: '#ef4444', heal: 'surge', chest: 'legend' },
  // Mythic
  { id: 'starfall', tier: 'mythic', name: 'Starfall Sanctum', kind: 'squat', target: 150, limitSec: 330, level: 36, boss: 'Star Eater', family: 'demon', color: '#e879f9', heal: 'surge', chest: 'legend' },
  { id: 'frozenthrone', tier: 'mythic', name: 'Frozen Throne', kind: 'plank', target: 240, limitSec: 360, level: 38, boss: 'Frost Tyrant', family: 'wyrm', color: '#bae6fd', heal: 'regen', chest: 'legend' },
  { id: 'eternalgate', tier: 'mythic', name: 'The Eternal Gate', kind: 'pushup', target: 100, limitSec: 300, level: 40, boss: 'The Gatekeeper', family: 'knight', color: '#ffc857', heal: 'surge', chest: 'legend' },
  { id: 'titancore', tier: 'mythic', name: 'Core of Titans', kind: 'situp', target: 120, limitSec: 300, level: 42, boss: 'Titan Heart', family: 'golem', color: '#fb7185', heal: 'surge', chest: 'legend' },
  { id: 'worldsend', tier: 'mythic', name: "World's End Run", kind: 'run', target: 21100, limitSec: 7200, level: 45, boss: 'The Last Horizon', family: 'wolf', color: '#f0abfc', chest: 'legend' },
];
export const TIERS = {
  normal: { name: 'Normal', level: 1, coins: 40, first: 100, color: '#34d399' },
  hard: { name: 'Hard', level: 12, coins: 80, first: 200, color: '#fb923c' },
  nightmare: { name: 'Nightmare', level: 24, coins: 160, first: 400, color: '#f43f5e' },
  mythic: { name: 'Mythic', level: 36, coins: 300, first: 800, color: '#e879f9' },
};
export const KEYS_PER_DAY = 3;

export const dungeonById = (id) => DUNGEONS.find((d) => d.id === id) || null;

const KIND_WORD = { pushup: 'push-ups', squat: 'squats', situp: 'sit-ups', plank: 'plank seconds' };

function timeText(sec) {
  return sec % 60 === 0 ? `${sec / 60} min` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function dungeonGoal(d) {
  if (d.kind === 'run') return `Run ${d.target / 1000} km in under ${Math.round(d.limitSec / 60)} minutes`;
  return `Beat ${d.boss} with ${d.kind === 'plank' ? 'planks' : KIND_WORD[d.kind]} in ${timeText(d.limitSec)}`;
}

export function bossHp(d) {
  if (d.kind === 'run') return 0;
  return Math.round(BASE_DAMAGE[d.kind] * expectedStrength(d.level) * d.target * jitter(hashString(d.id)));
}

// The boss as a battle enemy.
export function bossEnemy(d) {
  const hp = bossHp(d);
  return { name: d.boss, family: d.family, color: d.color, level: d.level, maxHp: hp, hp, boss: true };
}

// Reps this player needs, on average (critical hits included, healing not).
export function repsFor(state, level, d) {
  const per = damagePerRep(state, level, d.kind);
  const p = proficiency(state, level);
  return Math.max(1, Math.ceil(bossHp(d) / (per * (1 + p.crit))));
}

export function keysLeft(game, day) {
  return game.keys.day === day ? Math.max(0, KEYS_PER_DAY - game.keys.used) : KEYS_PER_DAY;
}

export function useKey(game, day) {
  if (game.keys.day !== day) game.keys = { day, used: 0 };
  if (game.keys.used >= KEYS_PER_DAY) return false;
  game.keys.used++;
  return true;
}

export function dungeonUnlocked(d, level) {
  return level >= Math.max(d.level, (TIERS[d.tier] || TIERS.normal).level);
}

// A camera dungeon is won when the boss falls inside the time limit.
export function dungeonWon(d, hpLeft, elapsedMs) {
  return hpLeft <= 0 && elapsedMs <= d.limitSec * 1000 + 500;
}

export function runDungeonWon(d, summary, valid) {
  return !!valid && summary.distanceM >= d.target && summary.movingMs <= d.limitSec * 1000;
}

function logClear(game, id, at) {
  game.clearLog.push({ id, day: R.dayKey(new Date(at)), at });
  if (game.clearLog.length > 300) game.clearLog.splice(0, game.clearLog.length - 300);
}

export function recordClear(game, d, elapsedMs, at = Date.now()) {
  const rec = game.dungeons[d.id] || { clears: 0, bestMs: null };
  const first = rec.clears === 0;
  rec.clears++;
  rec.bestMs = rec.bestMs == null ? Math.round(elapsedMs) : Math.min(rec.bestMs, Math.round(elapsedMs));
  game.dungeons[d.id] = rec;
  logClear(game, d.id, at);
  const tier = TIERS[d.tier];
  const coins = first ? tier.coins + tier.first : Math.round(tier.coins / 2); // repeat clears pay half, with no chest
  game.coins += coins;
  const chest = first ? d.chest : null;
  if (chest) addChest(game, chest, d.name);
  return { coins, chest, first };
}

// ---------- the Endless Tower ----------
// Floor after floor, each a little stronger. A floor is roughly as strong as a regular player of the same level.
export const TOWER_LEVEL = 3;
const TOWER_KINDS = ['pushup', 'squat', 'situp', 'plank'];
const TOWER_BOSSES = [
  ['Tower Sentry', 'golem', '#94a3b8'], ['Stair Imp', 'imp', '#fb923c'], ['Hall Crawler', 'crawler', '#22d3ee'],
  ['Floor Warden', 'knight', '#a78bfa'], ['Gloom Slime', 'slime', '#34d399'], ['Bone Guard', 'skeleton', '#e2e6f3'],
  ['Web Weaver', 'spider', '#a3e635'], ['Spire Wyrm', 'wyrm', '#f97316'], ['Tower Fiend', 'demon', '#f43f5e'],
];

export function towerFloor(game) {
  return (game.tower.best || 0) + 1;
}

export function towerDungeon(floor) {
  const kind = TOWER_KINDS[(floor - 1) % 4];
  const b = TOWER_BOSSES[(floor - 1) % TOWER_BOSSES.length];
  const big = floor % 5 === 0;
  return {
    id: `tower${floor}`, tower: true, floor, tier: 'normal', name: `Endless Tower · Floor ${floor}`, kind,
    target: kind === 'plank' ? 45 + floor : 18 + Math.floor(floor / 2),
    limitSec: kind === 'plank' ? 180 : 150, level: floor,
    boss: big ? `${b[0]} Champion` : b[0], family: b[1], color: b[2], heal: floor % 2 ? 'regen' : 'surge',
    chest: big ? (floor >= 50 ? 'legend' : floor >= 25 ? 'gold' : floor >= 10 ? 'silver' : 'bronze') : null,
  };
}

export const towerCoins = (floor) => 20 + 4 * floor;

export function recordTowerClear(game, floor, at = Date.now()) {
  if (floor !== towerFloor(game)) return null;
  game.tower.best = floor;
  logClear(game, 'tower', at);
  const d = towerDungeon(floor);
  const coins = towerCoins(floor);
  game.coins += coins;
  if (d.chest) addChest(game, d.chest, `Tower floor ${floor}`);
  return { coins, chest: d.chest, first: true };
}

// ---------- the weekly dungeon ----------
// A new boss every Monday, matched to your level. Its reward can be collected once a week.
export const WEEKLY_LEVEL = 5;
const WEEKLY_BOSSES = [
  ['Moonfang', 'wolf', '#c4b5fd'], ['The Rust King', 'golem', '#f59e0b'], ['Mother of Webs', 'spider', '#f472b6'],
  ['Cinder Drake', 'wyrm', '#fb923c'], ['The Hollow Duke', 'knight', '#38bdf8'], ['Grave Tide', 'crawler', '#2dd4bf'],
];

export function weeklyDungeon(weekKey, level) {
  const h = hashString(`week-${weekKey}`);
  const b = WEEKLY_BOSSES[h % WEEKLY_BOSSES.length];
  const kind = TOWER_KINDS[(h >>> 4) % 4];
  const lvl = Math.max(WEEKLY_LEVEL, level);
  return {
    id: `weekly-${weekKey}`, weekly: true, week: weekKey, tier: 'hard', name: `Weekly: ${b[0]}`, kind,
    target: kind === 'plank' ? 150 : 50, limitSec: kind === 'plank' ? 300 : 240, level: lvl,
    boss: b[0], family: b[1], color: b[2], heal: 'surge', chest: lvl >= 30 ? 'legend' : lvl >= 15 ? 'gold' : 'silver',
  };
}

export const WEEKLY_COINS = 300;

export function recordWeeklyClear(game, d, at = Date.now()) {
  logClear(game, 'weekly', at);
  if (game.weeklyDone.includes(d.week)) return { coins: 0, chest: null, first: false, repeat: true };
  game.weeklyDone.push(d.week);
  if (game.weeklyDone.length > 60) game.weeklyDone.splice(0, game.weeklyDone.length - 60);
  game.coins += WEEKLY_COINS;
  addChest(game, d.chest, 'Weekly dungeon');
  return { coins: WEEKLY_COINS, chest: d.chest, first: true };
}

// ---------- items, chests and the shop ----------
export const RARITY = {
  common: { name: 'Common', color: '#c0c6d8', dupe: 20, price: 300 },
  rare: { name: 'Rare', color: '#22d3ee', dupe: 50, price: 900 },
  epic: { name: 'Epic', color: '#a78bfa', dupe: 120, price: 2500 },
  legendary: { name: 'Legendary', color: '#ffc857', dupe: 300, price: 10000 },
  mythic: { name: 'Mythic', color: '#f43f5e', dupe: 750, price: null }, // not sold: Legend chests only
};
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const SLOTS = [
  { id: 'head', name: 'Head' },
  { id: 'aura', name: 'Aura' },
  { id: 'frame', name: 'Frame' },
  { id: 'trail', name: 'Trail' },
];

// style: the drawing avatar.js uses; color and color2 tint it. source: chest (chests and shop) or reward (story only).
const I = (id, slot, name, rarity, style, color, color2, source = 'chest') => ({ id, slot, name, rarity, style, color, color2: color2 || color, source });
export const ITEMS = [
  // head
  I('cloth_band', 'head', 'Cloth Band', 'common', 'band', '#9aa3c0'),
  I('leather_cap', 'head', 'Leather Cap', 'common', 'cap', '#a16207', '#d6a35c'),
  I('straw_hood', 'head', 'Straw Hood', 'common', 'hood', '#caa66a', '#8a6a3a'),
  I('azure_band', 'head', 'Azure Band', 'rare', 'band_tails', '#22d3ee'),
  I('scout_hood', 'head', 'Scout Hood', 'rare', 'hood', '#15803d', '#4ade80'),
  I('iron_visor', 'head', 'Iron Visor', 'rare', 'visor', '#94a3b8', '#22d3ee'),
  I('ember_band', 'head', 'Ember Headband', 'epic', 'band_tails', '#fb923c', '#fde047'),
  I('knight_helm', 'head', 'Knight Helm', 'epic', 'helm', '#a78bfa', '#e9d5ff'),
  I('horned_helm', 'head', 'Horned Helm', 'epic', 'horns', '#78716c', '#f5f5f4'),
  I('storm_circlet', 'head', 'Storm Circlet', 'legendary', 'circlet', '#ffc857', '#38bdf8'),
  I('dragon_helm', 'head', 'Dragon Helm', 'legendary', 'dragon', '#16a34a', '#ffc857'),
  I('phoenix_crest', 'head', 'Phoenix Crest', 'legendary', 'crest', '#f97316', '#fde047'),
  I('crimson_crown', 'head', 'Crimson Crown', 'mythic', 'crown', '#f43f5e', '#ffc857'),
  I('void_horns', 'head', 'Void Horns', 'mythic', 'horns', '#4c1d95', '#c084fc'),
  I('star_halo', 'head', 'Star Halo', 'mythic', 'halo', '#fde68a', '#f0abfc'),
  I('iron_band', 'head', 'Iron Headband', 'rare', 'band_plate', '#cbd5e1', '#94a3b8', 'reward'),
  I('sky_halo', 'head', 'Sky Halo', 'legendary', 'halo', '#7dd3fc', '#ffffff', 'reward'),
  // aura
  I('leaf_spiral', 'aura', 'Leaf Spiral', 'common', 'leaves', '#34d399'),
  I('dust_ring', 'aura', 'Dust Ring', 'common', 'ring_dots', '#c8a26b'),
  I('ember_sparks', 'aura', 'Ember Sparks', 'common', 'sparks', '#fb923c'),
  I('frost_ring', 'aura', 'Frost Ring', 'rare', 'ring_dash', '#22d3ee'),
  I('wind_swirl', 'aura', 'Wind Swirl', 'rare', 'swirl', '#a5f3fc'),
  I('bubble_shield', 'aura', 'Bubble Shield', 'rare', 'bubble', '#60a5fa'),
  I('ember_glow', 'aura', 'Ember Glow', 'epic', 'flames', '#fb923c', '#fde047'),
  I('thunder_ring', 'aura', 'Thunder Ring', 'epic', 'bolts', '#facc15', '#ffffff'),
  I('shadow_smoke', 'aura', 'Shadow Smoke', 'epic', 'smoke', '#6d28d9', '#a78bfa'),
  I('storm_aura', 'aura', 'Storm Aura', 'legendary', 'bolts', '#ffc857', '#38bdf8'),
  I('angel_wings', 'aura', 'Angel Wings', 'legendary', 'wings', '#f8fafc', '#bae6fd'),
  I('sun_rays', 'aura', 'Sun Rays', 'legendary', 'rays', '#fde047', '#fb923c'),
  I('crimson_star', 'aura', 'Crimson Star', 'mythic', 'star', '#f43f5e', '#ffc857'),
  I('galaxy_ring', 'aura', 'Galaxy Ring', 'mythic', 'galaxy', '#a78bfa', '#22d3ee'),
  I('dragon_wings', 'aura', 'Dragon Wings', 'mythic', 'dragon_wings', '#dc2626', '#fb923c'),
  I('iron_crown', 'aura', 'Iron Crown', 'legendary', 'crown_ring', '#e2e6f3', '#94a3b8', 'reward'),
  I('void_mantle', 'aura', 'Void Mantle', 'mythic', 'smoke', '#1e1b4b', '#818cf8', 'reward'),
  // frame
  I('bronze_frame', 'frame', 'Bronze Frame', 'common', 'hex', '#cd8b4e'),
  I('wood_frame', 'frame', 'Wood Frame', 'common', 'hex_plank', '#92400e', '#d6a35c'),
  I('stone_frame', 'frame', 'Stone Frame', 'common', 'hex_chunky', '#78716c', '#a8a29e'),
  I('silver_frame', 'frame', 'Silver Frame', 'rare', 'hex_double', '#c0c6d8'),
  I('jade_frame', 'frame', 'Jade Frame', 'rare', 'hex_corners', '#10b981', '#6ee7b7'),
  I('rune_frame', 'frame', 'Rune Frame', 'rare', 'hex_runes', '#38bdf8', '#bae6fd'),
  I('neon_frame', 'frame', 'Neon Frame', 'epic', 'hex_neon', '#a78bfa', '#22d3ee'),
  I('thorn_frame', 'frame', 'Thorn Frame', 'epic', 'hex_thorns', '#15803d', '#86efac'),
  I('crystal_frame', 'frame', 'Crystal Frame', 'epic', 'hex_crystals', '#7dd3fc', '#e0f2fe'),
  I('gold_frame', 'frame', 'Gold Frame', 'legendary', 'hex_ornate', '#ffc857', '#fff7d6'),
  I('dragon_frame', 'frame', 'Dragon Frame', 'legendary', 'hex_wings', '#dc2626', '#ffc857'),
  I('laurel_frame', 'frame', 'Laurel Frame', 'legendary', 'hex_laurel', '#ffc857', '#84cc16'),
  I('void_frame', 'frame', 'Void Frame', 'mythic', 'hex_void', '#6d28d9', '#f0abfc'),
  I('star_frame', 'frame', 'Star Frame', 'mythic', 'hex_stars', '#fde68a', '#f0abfc'),
  I('prism_frame', 'frame', 'Prism Frame', 'mythic', 'hex_prism', '#f43f5e', '#22d3ee'),
  I('eternal_frame', 'frame', 'Eternal Frame', 'mythic', 'hex_ornate', '#f0abfc', '#ffc857', 'reward'),
  // trail
  I('spark_trail', 'trail', 'Spark Trail', 'common', 'streaks', '#22d3ee'),
  I('dust_trail', 'trail', 'Dust Trail', 'common', 'dots', '#c8a26b'),
  I('leaf_trail', 'trail', 'Leaf Trail', 'common', 'leaves', '#34d399'),
  I('dusk_trail', 'trail', 'Dusk Trail', 'rare', 'streaks', '#7c5cff', '#c4b5fd'),
  I('water_trail', 'trail', 'Water Trail', 'rare', 'waves', '#38bdf8'),
  I('ribbon_trail', 'trail', 'Ribbon Trail', 'rare', 'ribbons', '#f472b6', '#fbcfe8'),
  I('flame_trail', 'trail', 'Flame Trail', 'epic', 'flames', '#f97316', '#fde047'),
  I('lightning_trail', 'trail', 'Lightning Trail', 'epic', 'zigzag', '#facc15', '#ffffff'),
  I('ghost_trail', 'trail', 'Ghost Trail', 'epic', 'ghosts', '#e0e7ff', '#a5b4fc'),
  I('comet_trail', 'trail', 'Comet Trail', 'legendary', 'comets', '#ffc857', '#fff7d6'),
  I('rainbow_trail', 'trail', 'Rainbow Trail', 'legendary', 'rainbow', '#f43f5e', '#22d3ee'),
  I('feather_trail', 'trail', 'Feather Trail', 'legendary', 'feathers', '#f8fafc', '#ffc857'),
  I('star_trail', 'trail', 'Star Trail', 'mythic', 'stars', '#fde68a', '#f0abfc'),
  I('void_trail', 'trail', 'Void Trail', 'mythic', 'void', '#6d28d9', '#22d3ee'),
  I('phoenix_trail', 'trail', 'Phoenix Trail', 'mythic', 'phoenix', '#f97316', '#fde047'),
  I('ember_trail', 'trail', 'Ember Trail', 'epic', 'flames', '#fb923c', '#f43f5e', 'reward'),
];
export const itemById = (id) => ITEMS.find((i) => i.id === id) || null;
export const SHIELD_PRICE = 200;
export const DEAL_OFF = 0.25;

export const CHESTS = {
  bronze: { name: 'Bronze chest', color: '#cd8b4e', rolls: 2, table: [['coins', 59, 20, 60], ['shield', 6], ['common', 28], ['rare', 7]] },
  silver: { name: 'Silver chest', color: '#c0c6d8', rolls: 3, table: [['coins', 48, 50, 120], ['shield', 8], ['common', 16], ['rare', 21], ['epic', 7]] },
  gold: { name: 'Gold chest', color: '#ffc857', rolls: 3, table: [['coins', 44, 120, 250], ['shield', 8], ['rare', 26], ['epic', 18], ['legendary', 4]] },
  legend: { name: 'Legend chest', color: '#f43f5e', rolls: 3, table: [['coins', 36, 250, 450], ['shield', 6], ['epic', 39], ['legendary', 16], ['mythic', 3]], guarantee: 'epic' },
};

export function addChest(game, tier, source = '') {
  if (!CHESTS[tier]) return;
  game.pending.push({ tier, source });
}

function giveItem(game, item, out) {
  if (game.items.includes(item.id)) {
    const coins = RARITY[item.rarity].dupe;
    game.coins += coins;
    out.push({ type: 'item', id: item.id, dupe: true, coins });
  } else {
    game.items.push(item.id);
    out.push({ type: 'item', id: item.id, dupe: false });
  }
}

// Opens a chest: coins, shields and items go straight into the game state.
export function openChest(game, tier) {
  const c = CHESTS[tier];
  const rand = rng(game.lootSeed * 7919 + 17);
  game.lootSeed++;
  const out = [];
  const pickItem = (rarity) => {
    const pool = ITEMS.filter((i) => i.rarity === rarity && i.source === 'chest');
    const fresh = pool.filter((i) => !game.items.includes(i.id));
    const from = fresh.length && rand() < 0.75 ? fresh : pool;
    return from[Math.floor(rand() * from.length)];
  };
  let gotEpicPlus = false;
  for (let i = 0; i < c.rolls; i++) {
    const total = c.table.reduce((s, row) => s + row[1], 0);
    let r = rand() * total;
    let row = c.table[c.table.length - 1];
    for (const t of c.table) { if (r < t[1]) { row = t; break; } r -= t[1]; }
    if (row[0] === 'coins') {
      const amount = Math.round(row[2] + rand() * (row[3] - row[2]));
      game.coins += amount;
      const prev = out.find((x) => x.type === 'coins');
      if (prev) prev.amount += amount; // one line for all the coins in a chest
      else out.push({ type: 'coins', amount });
    } else if (row[0] === 'shield') {
      game.shields++;
      out.push({ type: 'shield' });
    } else {
      const item = pickItem(row[0]);
      if (['epic', 'legendary', 'mythic'].includes(item.rarity)) gotEpicPlus = true;
      giveItem(game, item, out);
    }
  }
  if (c.guarantee && !gotEpicPlus) giveItem(game, pickItem(c.guarantee), out);
  game.chestsOpened++;
  return out;
}

export function openNextChest(game) {
  const next = game.pending.shift();
  if (!next) return null;
  return { tier: next.tier, source: next.source, loot: openChest(game, next.tier) };
}

export function dailyDeals(day) {
  const pool = ITEMS.filter((i) => i.source === 'chest' && i.rarity !== 'mythic');
  const rand = rng(hashString(`deals-${day}`));
  const picks = [];
  while (picks.length < 3 && picks.length < pool.length) {
    const it = pool[Math.floor(rand() * pool.length)];
    if (!picks.includes(it.id)) picks.push(it.id);
  }
  return picks;
}

export function priceOf(itemId, day) {
  if (itemId === 'shield') return SHIELD_PRICE;
  const it = itemById(itemId);
  if (!it || it.source !== 'chest' || it.rarity === 'mythic') return null; // Mythic gear only drops from Legend chests
  const base = RARITY[it.rarity].price;
  return dailyDeals(day).includes(itemId) ? Math.round(base * (1 - DEAL_OFF)) : base;
}

export function buy(game, itemId, day) {
  const price = priceOf(itemId, day);
  if (price == null) return { ok: false, reason: 'not_for_sale' };
  if (itemId !== 'shield' && game.items.includes(itemId)) return { ok: false, reason: 'owned' };
  if (game.coins < price) return { ok: false, reason: 'coins' };
  game.coins -= price;
  if (itemId === 'shield') game.shields++;
  else game.items.push(itemId);
  game.bought++;
  return { ok: true, price };
}

export function equip(game, itemId) {
  const it = itemById(itemId);
  if (!it || !game.items.includes(itemId)) return false;
  game.equipped[it.slot] = itemId;
  return true;
}

export function unequip(game, slot) {
  if (!(slot in game.equipped)) return false;
  game.equipped[slot] = null;
  return true;
}

// ---------- rewards for levels and daily quests ----------
export function levelReward(level) {
  return {
    level, coins: 50 + 5 * level,
    chest: level % 25 === 0 ? 'legend' : level % 10 === 0 ? 'gold' : level % 5 === 0 ? 'silver' : 'bronze',
    statPoints: 3, skillPoint: level % 2 === 0,
  };
}

export function grantLevelRewards(game, level) {
  const out = [];
  for (let l = game.levelRewarded + 1; l <= level; l++) {
    const r = levelReward(l);
    game.coins += r.coins;
    addChest(game, r.chest, `Level ${l}`);
    out.push(r);
  }
  if (level > game.levelRewarded) game.levelRewarded = level;
  return out;
}

export const QUEST_COINS = 40;

export function grantQuestReward(game, day) {
  if (game.questRewardDays.includes(day)) return null;
  game.questRewardDays.push(day);
  if (game.questRewardDays.length > 60) game.questRewardDays.splice(0, game.questRewardDays.length - 60);
  game.coins += QUEST_COINS;
  addChest(game, 'bronze', 'Daily quest');
  return { coins: QUEST_COINS, chest: 'bronze' };
}

// ---------- streak shields ----------
// A shield saves a streak for a missed day that the weekly rest day does not cover.
// Returns the days to cover (most recent first), using as few shields as possible.
export function shieldPlan(questDays, shieldDays, today, shields) {
  const has = (k) => questDays.has(k) || shieldDays.has(k);
  const yesterday = R.addDays(today, -1);
  if (has(yesterday) || shields <= 0) return []; // no gap to cover (today may already be done)
  const gap = [];
  let cursor = yesterday;
  while (!has(cursor) && gap.length < 8) { gap.push(cursor); cursor = R.addDays(cursor, -1); }
  if (!has(cursor)) return []; // no streak before the gap
  const union = new Set([...questDays, ...shieldDays]);
  const before = R.computeStreak(union, R.addDays(cursor, 1)).streak; // streak as it stood before the gap
  if (before <= 0) return [];
  let best = null;
  const n = gap.length;
  for (let mask = 0; mask < (1 << n); mask++) {
    const cover = gap.filter((_, i) => mask & (1 << i));
    if (cover.length > shields || (best && cover.length >= best.length)) continue;
    const s = new Set([...union, ...cover]);
    if (R.computeStreak(s, today).streak >= before) best = cover;
  }
  return best || [];
}

export function applyShields(game, questDays, today) {
  if (game.shieldCheckDay === today) return [];
  game.shieldCheckDay = today;
  const plan = shieldPlan(questDays, new Set(game.shieldDays), today, game.shields);
  if (plan.length) {
    game.shields -= plan.length;
    game.shieldDays.push(...plan);
    if (game.shieldDays.length > 120) game.shieldDays.splice(0, game.shieldDays.length - 120);
  }
  return plan;
}

// ---------- world map ----------
// About 1,200 km in 16 regions (Cardio skills and the Runner class make each km count further). The first regions are close together; later ones are further apart.
export const ZONES = [
  { id: 'village', name: 'Starter Village', km: 0, reward: null },
  { id: 'woods', name: 'Whispering Woods', km: 5, reward: { coins: 100, chest: 'bronze' } },
  { id: 'pass', name: 'Iron Pass', km: 15, reward: { coins: 150, chest: 'bronze' } },
  { id: 'plains', name: 'Amber Plains', km: 30, reward: { coins: 200, chest: 'silver' } },
  { id: 'peaks', name: 'Ember Peaks', km: 55, reward: { coins: 250, chest: 'silver' } },
  { id: 'marsh', name: 'Misty Marsh', km: 90, reward: { coins: 300, chest: 'silver' } },
  { id: 'citadel', name: 'Sky Citadel', km: 135, reward: { coins: 400, chest: 'gold' } },
  { id: 'ruins', name: 'Sunken Ruins', km: 195, reward: { coins: 450, chest: 'gold' } },
  { id: 'crystal', name: 'Crystal Caverns', km: 265, reward: { coins: 500, chest: 'gold' } },
  { id: 'coast', name: 'Storm Coast', km: 345, reward: { coins: 600, chest: 'gold' } },
  { id: 'vale', name: 'Shadow Vale', km: 440, reward: { coins: 700, chest: 'legend' } },
  { id: 'frost', name: 'Frost Expanse', km: 545, reward: { coins: 800, chest: 'legend' } },
  { id: 'wastes', name: 'Ashen Wastes', km: 660, reward: { coins: 900, chest: 'legend' } },
  { id: 'spine', name: "Titan's Spine", km: 790, reward: { coins: 1000, chest: 'legend' } },
  { id: 'summit', name: 'Starfall Summit', km: 960, reward: { coins: 1200, chest: 'legend' } },
  { id: 'gate', name: 'The Eternal Gate', km: 1200, reward: { coins: 2000, chest: 'legend', title: 'worldwalker' } },
];

// Small rewards on the way: every 5 km up to 50 km, then every 10 km. Paid automatically.
export const MILESTONES = (() => {
  const out = [];
  const regionKm = new Set(ZONES.map((z) => z.km));
  for (let km = 5; km <= 1200; km += km < 50 ? 5 : 10) {
    if (regionKm.has(km)) continue;
    out.push({ km, coins: 20 + 2 * Math.floor(km / 10), chest: km % 50 === 0 ? 'bronze' : null });
  }
  return out;
})();

export function mapProgress(state) {
  const g = state.game;
  const realKm = lifetime(state).runMeters / 1000;
  const km = Math.round(realKm * mapDistanceFactor(state) * 100) / 100;
  const zones = ZONES.map((z) => ({ ...z, need: z.km, reached: km >= z.km, claimed: z.reward == null || g.zones.includes(z.id) }));
  const next = zones.find((z) => !z.reached) || null;
  const current = [...zones].reverse().find((z) => z.reached) || zones[0];
  const nextMilestone = MILESTONES.find((m) => m.km > km) || null;
  return { km, realKm, zones, next, current, nextMilestone, claimable: zones.filter((z) => z.reached && !z.claimed) };
}

export function collectMilestones(state) {
  const g = state.game;
  const km = mapProgress(state).km;
  const out = [];
  for (const m of MILESTONES) {
    if (m.km > km || g.milestones.includes(m.km)) continue;
    g.milestones.push(m.km);
    g.coins += m.coins;
    if (m.chest) addChest(g, m.chest, `Map: ${m.km} km`);
    out.push(m);
  }
  return out;
}

function giveReward(game, reward, label) {
  const out = { ...reward };
  if (reward.coins) game.coins += reward.coins;
  if (reward.chest) addChest(game, reward.chest, label);
  if (reward.item && !game.items.includes(reward.item)) game.items.push(reward.item);
  return out;
}

export function claimZone(state, id) {
  const z = mapProgress(state).zones.find((x) => x.id === id);
  if (!z || !z.reached || z.claimed) return null;
  state.game.zones.push(id);
  return giveReward(state.game, z.reward, z.name);
}

// ---------- progress context for quests, achievements, trials ----------
export function context(state, level, today, bestStreak) {
  const g = state.game;
  const life = lifetime(state);
  const clears = Object.values(g.dungeons).reduce((s, r) => s + (r.clears || 0), 0);
  const tierClears = (tier) => DUNGEONS.filter((d) => d.tier === tier).reduce((s, d) => s + ((g.dungeons[d.id] || {}).clears || 0), 0);
  const hours = Object.values(g.hours);
  const mapKm = mapProgress(state).km;
  return {
    g, level, today, life,
    bestStreak: bestStreak || 0,
    clears,
    allClears: g.clearLog.length,
    hardClears: tierClears('hard'),
    nightmareClears: tierClears('nightmare'),
    mythicClears: tierClears('mythic'),
    cleared: (id) => ((g.dungeons[id] || {}).clears || 0) > 0,
    last7: sumDays(state, R.addDays(today, -6), today),
    week: sumDays(state, R.weekStartKey(today), today),
    weekClears: g.clearLog.filter((c) => c.day >= R.weekStartKey(today)).length,
    earlyDays: (h) => hours.filter((x) => x[0] < h).length,
    lateDays: (h) => hours.filter((x) => x[1] >= h).length,
    items: g.items.length,
    skills: g.skills.length,
    km: life.runMeters / 1000,
    mapKm,
    tower: g.tower.best || 0,
    weeklies: g.weeklyDone.length,
  };
}

const step = (label, have, need) => ({ label, have: Math.min(have, need), need, done: have >= need });
const zoneKm = (id) => ZONES.find((z) => z.id === id).km;
const reachStep = (c, id) => step(`Reach ${ZONES.find((z) => z.id === id).name} on the map (${zoneKm(id)} km)`, Math.floor(c.mapKm * 10) / 10, zoneKm(id));

// ---------- story chapters (about a year) ----------
export const CHAPTERS = [
  {
    id: 'ch1', name: 'The First Step', story: 'Every legend starts with one rep. Prove you can show up.',
    steps: (c) => [
      step('Finish your first set', c.life.pushup + c.life.squat + c.life.situp + c.life.plank > 0 ? 1 : 0, 1),
      step('Clear a daily quest', c.life.questDays, 1),
      step('Do 50 push-ups in total', c.life.pushup, 50),
      step('Clear the Crypt of Squats', c.cleared('crypt') ? 1 : 0, 1),
    ],
    reward: { coins: 150, chest: 'bronze', title: 'initiate' },
  },
  {
    id: 'ch2', name: 'The Iron Trial', story: 'The forge is hot and the anvil is waiting. Get stronger.',
    steps: (c) => [
      step('Clear 5 daily quests', c.life.questDays, 5),
      step('Do 100 push-ups in 7 days', c.last7.pushup, 100),
      step('Clear dungeons 3 times', c.allClears, 3),
      step('Hold a 60-second plank', c.g.records.plank, 60),
      step('Clear the Iron Forge', c.cleared('forge') ? 1 : 0, 1),
    ],
    reward: { coins: 300, item: 'iron_band' },
  },
  {
    id: 'ch3', name: 'Roads of Endurance', story: 'Strength is nothing without stamina. Take to the road, then face the Warden.',
    steps: (c) => [
      step('Run or walk 25 km in total', Math.floor(c.km * 10) / 10, 25),
      step('Reach a 7-day streak', c.bestStreak, 7),
      step('Clear the Cardio Caverns', c.cleared('caverns') ? 1 : 0, 1),
      step('Defeat the Warden of Iron', c.cleared('warden') ? 1 : 0, 1),
      step('Reach level 8', c.level, 8),
    ],
    reward: { coins: 400, chest: 'silver', title: 'pathfinder' },
  },
  {
    id: 'ch4', name: 'The Ember Peaks', story: 'The air is thin and the stairs are endless. Climb.',
    steps: (c) => [
      step('Do 1,000 squats in total', c.life.squat, 1000),
      step('Clear the Ember Stairs', c.cleared('stairs') ? 1 : 0, 1),
      step('Unlock 3 skills', c.skills, 3),
      reachStep(c, 'peaks'),
      step('Reach level 11', c.level, 11),
    ],
    reward: { coins: 500, item: 'ember_trail' },
  },
  {
    id: 'ch5', name: 'Crown of Iron', story: 'Only the proven may wear the crown. Earn it.',
    steps: (c) => [
      step('Reach level 14', c.level, 14),
      step('Reach a 21-day streak', c.bestStreak, 21),
      step('Clear Hard dungeons 3 times', c.hardClears, 3),
      step('Pass the Fighter trial', c.g.trials.Fighter ? 1 : 0, 1),
      step('Clear floor 5 of the Endless Tower', c.tower, 5),
    ],
    reward: { coins: 700, chest: 'gold', item: 'iron_crown', title: 'ironcrowned' },
  },
  {
    id: 'ch6', name: 'The Crystal Caverns', story: 'Deep under the mountains, the crystals hum with power.',
    steps: (c) => [
      reachStep(c, 'crystal'),
      step('Do 2,500 push-ups in total', c.life.pushup, 2500),
      step('Clear floor 10 of the Endless Tower', c.tower, 10),
      step('Unlock 8 skills', c.skills, 8),
      step('Reach level 17', c.level, 17),
    ],
    reward: { coins: 900, chest: 'gold' },
  },
  {
    id: 'ch7', name: 'Shadow Vale', story: 'Where the light ends, the real hunt begins.',
    steps: (c) => [
      reachStep(c, 'vale'),
      step('Reach level 20', c.level, 20),
      step('Clear Hard dungeons 10 times', c.hardClears, 10),
      step('Clear 3 weekly dungeons', c.weeklies, 3),
    ],
    reward: { coins: 1100, item: 'sky_halo', title: 'shadowstrider' },
  },
  {
    id: 'ch8', name: 'The Frost Expanse', story: 'Cold enough to stop a heart. Keep moving.',
    steps: (c) => [
      reachStep(c, 'frost'),
      step('Reach level 22', c.level, 22),
      step('Reach a 30-day streak', c.bestStreak, 30),
      step('Pass the Warrior trial', c.g.trials.Warrior ? 1 : 0, 1),
      step('Do 5,000 squats in total', c.life.squat, 5000),
    ],
    reward: { coins: 1300, chest: 'legend', title: 'frostborn' },
  },
  {
    id: 'ch9', name: 'The Ashen Wastes', story: 'Nothing grows here. Nothing but you.',
    steps: (c) => [
      reachStep(c, 'wastes'),
      step('Reach level 24', c.level, 24),
      step('Clear a Nightmare dungeon', c.nightmareClears, 1),
      step('Clear floor 20 of the Endless Tower', c.tower, 20),
    ],
    reward: { coins: 1500, chest: 'legend' },
  },
  {
    id: 'ch10', name: "Titan's Spine", story: 'A mountain range made from the bones of giants.',
    steps: (c) => [
      reachStep(c, 'spine'),
      step('Reach level 26', c.level, 26),
      step('Unlock 12 skills', c.skills, 12),
      step('Do 4,000 sit-ups in total', c.life.situp, 4000),
    ],
    reward: { coins: 1800, item: 'void_mantle' },
  },
  {
    id: 'ch11', name: 'Starfall Summit', story: 'The stars fell here once. Some of them are still angry.',
    steps: (c) => [
      reachStep(c, 'summit'),
      step('Reach level 28', c.level, 28),
      step('Clear Nightmare dungeons 5 times', c.nightmareClears, 5),
      step('Reach a 60-day streak', c.bestStreak, 60),
      step('Clear floor 30 of the Endless Tower', c.tower, 30),
    ],
    reward: { coins: 2200, chest: 'legend', title: 'starborn' },
  },
  {
    id: 'ch12', name: 'The Eternal Gate', story: 'The end of the road, and the start of a legend.',
    steps: (c) => [
      reachStep(c, 'gate'),
      step('Reach level 30', c.level, 30),
      step('Defeat the Stone Titan in Titan Steps', c.cleared('titansteps') ? 1 : 0, 1),
      step('Unlock 14 skills', c.skills, 14),
    ],
    reward: { coins: 3000, chest: 'legend', item: 'eternal_frame', title: 'eternal' },
  },
];

export function chapters(c) {
  return CHAPTERS.map((ch) => {
    const steps = ch.steps(c);
    return { ...ch, stepsList: steps, done: steps.filter((s) => s.done).length, complete: steps.every((s) => s.done), claimed: c.g.chapters.includes(ch.id) };
  });
}

export function currentChapter(c) {
  return chapters(c).find((ch) => !ch.claimed) || null;
}

export function claimChapter(c, id) {
  const list = chapters(c);
  const ch = list.find((x) => x.id === id);
  if (!ch || !ch.complete || ch.claimed) return null;
  const firstOpen = list.find((x) => !x.claimed); // chapters are claimed in order
  if (!firstOpen || firstOpen.id !== id) return null;
  c.g.chapters.push(id);
  return giveReward(c.g, ch.reward, ch.name);
}

// ---------- weekly and side quests ----------
export const WEEKLY = [
  { id: 'wk_run', label: 'Run or walk 15 km', have: (c) => Math.floor(c.week.runMeters / 100) / 10, need: 15, unit: 'km', reward: { coins: 150, chest: 'bronze' } },
  { id: 'wk_days', label: 'Train on 5 days', have: (c) => c.week.trainDays, need: 5, reward: { coins: 150, chest: 'bronze' } },
  { id: 'wk_squats', label: 'Do 300 squats', have: (c) => c.week.squat, need: 300, reward: { coins: 120 } },
  { id: 'wk_dungeons', label: 'Clear 5 dungeons or tower floors', have: (c) => c.weekClears, need: 5, reward: { chest: 'silver' } },
];

export function weekly(c) {
  const week = R.weekStartKey(c.today);
  if (c.g.weekly.week !== week) c.g.weekly = { week, claimed: [] };
  return WEEKLY.map((q) => {
    const have = q.have(c);
    return { ...q, have: Math.min(have, q.need), done: have >= q.need, claimed: c.g.weekly.claimed.includes(q.id) };
  });
}

export function claimWeekly(c, id) {
  const q = weekly(c).find((x) => x.id === id);
  if (!q || !q.done || q.claimed) return null;
  c.g.weekly.claimed.push(id);
  return giveReward(c.g, q.reward, 'Weekly quest');
}

export const SIDE = [
  { id: 'early', label: 'Early bird: train before 8 am on 3 days', have: (c) => c.earlyDays(8), need: 3, reward: { coins: 150 } },
  { id: 'owl', label: 'Night owl: train after 9 pm on 3 days', have: (c) => c.lateDays(21), need: 3, reward: { coins: 150 } },
  { id: 'combo', label: 'Combo master: land a 30-hit combo', have: (c) => c.g.records.maxCombo, need: 30, reward: { chest: 'silver' } },
  { id: 'collector', label: 'Collector: own 10 pieces of gear', have: (c) => c.items, need: 10, reward: { coins: 200 } },
  { id: 'slayer', label: 'Slayer: defeat 50 monsters in training', have: (c) => c.g.kills, need: 50, reward: { chest: 'silver' } },
  { id: 'climber', label: 'Climber: clear floor 15 of the tower', have: (c) => c.tower, need: 15, reward: { chest: 'gold' } },
];

export function side(c) {
  return SIDE.map((q) => {
    const have = q.have(c);
    return { ...q, have: Math.min(have, q.need), done: have >= q.need, claimed: c.g.side.includes(q.id) };
  });
}

export function claimSide(c, id) {
  const q = side(c).find((x) => x.id === id);
  if (!q || !q.done || q.claimed) return null;
  c.g.side.push(id);
  return giveReward(c.g, q.reward, 'Side quest');
}

// ---------- achievements (tiered) and titles ----------
export const ACH_COINS = { common: 20, rare: 50, epic: 120, legendary: 300, mythic: 700 };
const TIER_RARITY = ['rare', 'epic', 'legendary'];
const TIER_NUM = ['I', 'II', 'III'];

// A family of three tiers: ids[i] needs needs[i]; titles[i] (optional) is that tier's title.
function family(base, name, desc, test, needs, ids, titleNames = []) {
  return needs.map((need, i) => ({
    id: ids[i], family: base, tier: i + 1, name: `${name} ${TIER_NUM[i]}`, rarity: TIER_RARITY[i],
    desc: desc(need), test: (c) => [test(c), need], title: titleNames[i] || null,
  }));
}

const fmtN = (n) => n.toLocaleString('en-IN');
export const ACHIEVEMENTS = [
  { id: 'first_rep', name: 'First Rep', rarity: 'common', desc: 'Finish your first set', test: (c) => [c.life.pushup + c.life.squat + c.life.situp + c.life.plank > 0 ? 1 : 0, 1] },
  { id: 'first_quest', name: 'Quest Taker', rarity: 'common', desc: 'Clear a daily quest', test: (c) => [c.life.questDays, 1] },
  { id: 'first_run', name: 'On the Road', rarity: 'common', desc: 'Finish a run or walk', test: (c) => [c.life.runMeters > 0 ? 1 : 0, 1] },
  { id: 'first_dungeon', name: 'Delver', rarity: 'common', desc: 'Clear a dungeon', test: (c) => [c.clears, 1] },
  { id: 'first_chest', name: 'Treasure Hunter', rarity: 'common', desc: 'Open a chest', test: (c) => [c.g.chestsOpened, 1] },
  { id: 'shopper', name: 'Big Spender', rarity: 'common', desc: 'Buy something in the shop', test: (c) => [c.g.bought, 1] },
  { id: 'first_kill', name: 'First Blood', rarity: 'common', desc: 'Defeat a monster in training', test: (c) => [c.g.kills, 1] },
  { id: 'century', name: 'Century', rarity: 'rare', desc: '100 push-ups in one day', test: (c) => [c.life.bestDayPushups, 100] },
  { id: 'iron_lungs', name: 'Iron Lungs', rarity: 'rare', desc: 'Run or walk 5 km in one go', test: (c) => [Math.floor(c.g.records.runMeters / 100) / 10, 5], title: 'Iron Lungs' },
  { id: 'early_riser', name: 'Early Riser', rarity: 'rare', desc: 'Train before 7 am on 5 days', test: (c) => [c.earlyDays(7), 5], title: 'Early Riser' },
  { id: 'night_owl', name: 'Night Owl', rarity: 'rare', desc: 'Train after 10 pm on 5 days', test: (c) => [c.lateDays(22), 5], title: 'Night Owl' },
  { id: 'wardenbane', name: 'Wardenbane', rarity: 'epic', desc: 'Defeat the Warden of Iron', test: (c) => [c.cleared('warden') ? 1 : 0, 1], title: 'Wardenbane' },
  { id: 'weekly_hero', name: 'Weekly Hero', rarity: 'epic', desc: 'Clear a weekly dungeon', test: (c) => [c.weeklies, 1] },
  { id: 'nightmare', name: 'Nightmare Walker', rarity: 'legendary', desc: 'Clear a Nightmare dungeon', test: (c) => [c.nightmareClears, 1], title: 'Nightmare Walker' },
  { id: 'mythic_clear', name: 'Mythbreaker', rarity: 'mythic', desc: 'Clear a Mythic dungeon', test: (c) => [c.mythicClears, 1], title: 'Mythbreaker' },
  ...family('pushups', 'Iron Arms', (n) => `${fmtN(n)} push-ups in total`, (c) => c.life.pushup, [500, 2500, 10000], ['iron_arms', 'iron_arms_2', 'iron_arms_3'], [null, null, 'Iron Arms']),
  ...family('squats', 'Leg Day', (n) => `${fmtN(n)} squats in total`, (c) => c.life.squat, [500, 3000, 12000], ['squat_1000', 'leg_day_2', 'leg_day_3'], [null, null, 'Unshakeable']),
  ...family('situps', 'Core Crusher', (n) => `${fmtN(n)} sit-ups in total`, (c) => c.life.situp, [500, 2500, 10000], ['core_1', 'core_2', 'core_3']),
  ...family('plank', 'Stone Wall', (n) => `${n} minutes of plank in total`, (c) => Math.floor(c.life.plank / 60), [30, 180, 600], ['stone_wall', 'stone_wall_2', 'stone_wall_3'], [null, 'Stone Wall', null]),
  ...family('distance', 'Marathoner', (n) => `Run or walk ${fmtN(n)} km in total`, (c) => Math.floor(c.km * 10) / 10, [42.2, 250, 1000], ['marathon', 'marathon_2', 'marathon_3'], ['Marathoner', null, 'Worldrunner']),
  ...family('streak', 'Unbroken', (n) => `Reach a ${n}-day streak`, (c) => c.bestStreak, [7, 30, 100], ['persistent', 'unbroken', 'unbreakable'], ['The Persistent', 'Unbroken', 'Unbreakable']),
  ...family('quests', 'Quest Master', (n) => `Clear ${n} daily quests`, (c) => c.life.questDays, [10, 60, 200], ['quests_1', 'quests_2', 'quests_3']),
  ...family('dungeons', 'Dungeon Delver', (n) => `Clear dungeons ${n} times`, (c) => c.clears, [10, 50, 200], ['dungeon_10', 'dungeon_50', 'dungeon_200']),
  ...family('tower', 'Tower Climber', (n) => `Clear floor ${n} of the Endless Tower`, (c) => c.tower, [10, 30, 60], ['tower_1', 'tower_2', 'tower_3'], [null, null, 'Skybreaker']),
  ...family('kills', 'Monster Slayer', (n) => `Defeat ${fmtN(n)} monsters in training`, (c) => c.g.kills, [25, 250, 1500], ['slayer_1', 'slayer_2', 'slayer_3'], [null, 'Slayer', null]),
  ...family('combo', 'Combo', (n) => `Land a ${n}-hit combo`, (c) => c.g.records.maxCombo, [30, 100, 250], ['combo_30', 'combo_100', 'combo_250'], [null, 'Unstoppable', null]),
  ...family('chests', 'Treasure Seeker', (n) => `Open ${n} chests`, (c) => c.g.chestsOpened, [10, 50, 200], ['chests_1', 'chests_2', 'chests_3']),
  ...family('collector', 'Collector', (n) => `Own ${n} pieces of gear`, (c) => c.items, [10, 30, 60], ['collector_10', 'collector_30', 'collector_60'], [null, null, 'Curator']),
  ...family('level', 'Ascension', (n) => `Reach level ${n}`, (c) => c.level, [10, 25, 50], ['level_10', 'level_25', 'level_50'], [null, null, 'Ascended']),
  ...family('bestset', 'Power Set', (n) => `${n} push-ups in one set`, (c) => c.g.records.pushup, [30, 60, 100], ['power_1', 'power_2', 'power_3']),
  ...family('bigday', 'Big Day', (n) => `${fmtN(n)} reps in one day`, (c) => c.life.bestDayReps, [200, 500, 1000], ['bigday_1', 'bigday_2', 'thousand'], [null, null, 'Thousand Rep']),
];

export function achievementList(c) {
  return ACHIEVEMENTS.map((a) => {
    const [have, need] = a.test(c);
    return { ...a, have: Math.min(have, need), need, earned: !!c.g.achievements[a.id], at: c.g.achievements[a.id] || null };
  });
}

// Unlocks every achievement that is now met, pays its coins and returns the new ones.
export function checkAchievements(c, now = Date.now()) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (c.g.achievements[a.id]) continue;
    const [have, need] = a.test(c);
    if (have >= need) {
      c.g.achievements[a.id] = now;
      c.g.coins += ACH_COINS[a.rarity];
      fresh.push(a);
    }
  }
  return fresh;
}

const EXTRA_TITLES = {
  initiate: { name: 'Initiate', from: 'Chapter 1' },
  pathfinder: { name: 'Pathfinder', from: 'Chapter 3' },
  ironcrowned: { name: 'Iron Crowned', from: 'Chapter 5' },
  shadowstrider: { name: 'Shadowstrider', from: 'Chapter 7' },
  frostborn: { name: 'Frostborn', from: 'Chapter 8' },
  starborn: { name: 'Starborn', from: 'Chapter 11' },
  eternal: { name: 'The Eternal', from: 'Chapter 12' },
  worldwalker: { name: 'Worldwalker', from: 'The Eternal Gate' },
};

export function titles(state) {
  const g = state.game;
  const out = [];
  for (const a of ACHIEVEMENTS) if (a.title && g.achievements[a.id]) out.push({ id: `a:${a.id}`, name: a.title, from: a.name });
  for (const ch of CHAPTERS) if (ch.reward.title && g.chapters.includes(ch.id)) out.push({ id: `t:${ch.reward.title}`, ...EXTRA_TITLES[ch.reward.title] });
  if (g.zones.includes('gate')) out.push({ id: 't:worldwalker', ...EXTRA_TITLES.worldwalker });
  for (const rank of Object.keys(g.trials)) out.push({ id: `p:${rank}`, name: `Proven ${rank}`, from: `${rank} trial` });
  return out;
}

export function titleName(state) {
  const t = titles(state).find((x) => x.id === state.game.title);
  return t ? t.name : null;
}

// ---------- rank trials ----------
// Your rank still comes from your level. A trial proves it: a "Proven" title, coins and a chest.
export const TRIALS = [
  { rank: 'Fighter', level: 10, reqs: [{ kind: 'pushup', n: 20 }, { kind: 'plank', n: 30 }, { kind: 'run', n: 1000 }], reward: { coins: 300, chest: 'silver' } },
  { rank: 'Warrior', level: 20, reqs: [{ kind: 'pushup', n: 40 }, { kind: 'plank', n: 90 }, { kind: 'run3k', n: 20 * 60000 }], reward: { coins: 600, chest: 'gold' } },
  { rank: 'Champion', level: 35, reqs: [{ kind: 'pushup', n: 60 }, { kind: 'squat', n: 80 }, { kind: 'plank', n: 120 }, { kind: 'run5k', n: 30 * 60000 }], reward: { coins: 1200, chest: 'legend' } },
  { rank: 'Titan', level: 50, reqs: [{ kind: 'pushup', n: 80 }, { kind: 'squat', n: 120 }, { kind: 'plank', n: 180 }, { kind: 'run', n: 10000 }], reward: { coins: 2000, chest: 'legend' } },
  { rank: 'Legend', level: 75, reqs: [{ kind: 'pushup', n: 100 }, { kind: 'squat', n: 150 }, { kind: 'plank', n: 240 }, { kind: 'run', n: 21100 }], reward: { coins: 4000, chest: 'legend' } },
];

function fmtMin(ms) {
  if (ms == null) return 'none yet';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function trialStatus(state, level, rank) {
  const t = TRIALS.find((x) => x.rank === rank);
  if (!t) return null;
  const rec = state.game.records;
  const reqs = t.reqs.map((q) => {
    if (q.kind === 'run') return { label: `Run or walk ${q.n / 1000} km in one go`, best: `${(rec.runMeters / 1000).toFixed(1)} km`, done: rec.runMeters >= q.n, frac: Math.min(1, rec.runMeters / q.n) };
    if (q.kind === 'run3k') return { label: `Run 3 km in under ${q.n / 60000} min`, best: fmtMin(rec.best3kMs), done: rec.best3kMs != null && rec.best3kMs <= q.n, frac: rec.best3kMs ? Math.min(1, q.n / rec.best3kMs) : 0 };
    if (q.kind === 'run5k') return { label: `Run 5 km in under ${q.n / 60000} min`, best: fmtMin(rec.best5kMs), done: rec.best5kMs != null && rec.best5kMs <= q.n, frac: rec.best5kMs ? Math.min(1, q.n / rec.best5kMs) : 0 };
    if (q.kind === 'plank') return { label: `Hold a ${q.n}-second plank`, best: `${rec.plank} s`, done: rec.plank >= q.n, frac: Math.min(1, rec.plank / q.n) };
    const ex = R.EXERCISES[q.kind];
    return { label: `${q.n} ${ex.name.toLowerCase()} in one set`, best: `${rec[q.kind]}`, done: rec[q.kind] >= q.n, frac: Math.min(1, rec[q.kind] / q.n) };
  });
  const levelOk = level >= t.level;
  return { ...t, reqs, levelOk, passed: levelOk && reqs.every((r) => r.done), claimed: !!state.game.trials[rank] };
}

export function claimTrial(state, level, rank, now = Date.now()) {
  const st = trialStatus(state, level, rank);
  if (!st || !st.passed || st.claimed) return null;
  state.game.trials[rank] = now;
  return giveReward(state.game, st.reward, `${rank} trial`);
}

export function nextTrial(state, level) {
  const t = TRIALS.find((x) => !state.game.trials[x.rank]);
  return t ? trialStatus(state, level, t.rank) : null;
}

// ---------- reset ----------
// A fresh game for "Reset all progress": nothing is kept except that the update gift was already given.
export function resetGame() {
  return { ...defaultGame(), welcomed: true };
}
