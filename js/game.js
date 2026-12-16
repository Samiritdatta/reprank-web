// RepRank game layer: character stats, classes, skills, battles, dungeons, chests and gear, the shop,
// quests, achievements, the world map and rank trials. Pure logic (no screen code); tested in tests/run_tests.mjs.
//
// The one rule: XP and levels come only from real exercise (rules.js, checked again by the server).
// Everything in this file gives coins, looks, streak shields and raid damage. None of it gives XP.
import * as R from './rules.js';

export const DAY_MS = 86400000;

// ---------- saved state ----------
export function defaultGame() {
  return {
    v: 1,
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
    clearLog: [], // [{ id, day, at }] latest 200
    keys: { day: '', used: 0 },
    activeRunDungeon: null, // { id, startedAt } while a run dungeon is under way
    chapters: [], // claimed chapter ids
    weekly: { week: '', claimed: [] },
    side: [], // claimed side quest ids
    achievements: {}, // id -> timestamp
    trials: {}, // rank name -> timestamp claimed
    zones: [], // claimed zone ids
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
  for (const k of ['skills', 'items', 'clearLog', 'chapters', 'side', 'zones', 'pending', 'questRewardDays', 'shieldDays']) {
    g[k] = Array.isArray(raw[k]) ? raw[k] : [];
  }
  for (const k of ['dungeons', 'achievements', 'trials', 'hours']) g[k] = raw[k] && typeof raw[k] === 'object' ? raw[k] : {};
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

// ---------- seeded random numbers (chests, deals) ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s) {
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
  { id: 'str', short: 'STR', name: 'Strength', color: '#fb7185', from: 'Grows with push-ups' },
  { id: 'core', short: 'CORE', name: 'Core', color: '#a78bfa', from: 'Grows with sit-ups and planks' },
  { id: 'legs', short: 'LEGS', name: 'Legs', color: '#f59e0b', from: 'Grows with squats' },
  { id: 'end', short: 'END', name: 'Endurance', color: '#22d3ee', from: 'Grows with runs and walks' },
  { id: 'agi', short: 'AGI', name: 'Agility', color: '#34d399', from: 'Grows with daily steps' },
];

export function baseStats(life) {
  return {
    str: 5 + Math.floor(life.pushup / 20),
    core: 5 + Math.floor((life.situp + life.plank / 4) / 20),
    legs: 5 + Math.floor(life.squat / 25),
    end: 5 + Math.floor(life.runMeters / 500),
    agi: 5 + Math.floor(life.steps / 20000),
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

// ---------- classes ----------
export const CLASSES = {
  striker: {
    id: 'striker', name: 'Striker', color: '#fb7185', role: 'Damage dealer · loves push-ups',
    bars: { STR: 90, CORE: 50, LEGS: 45, END: 35 }, damage: { pushup: 1.15 }, critEvery: 8,
    skill: 'Iron Combo', skillText: 'Every 8th rep in a combo is a critical hit (other classes: every 10th).',
  },
  runner: {
    id: 'runner', name: 'Runner', color: '#22d3ee', role: 'Explorer · loves runs and walks',
    bars: { STR: 35, CORE: 45, LEGS: 65, END: 90 }, damage: { squat: 1.1 }, critEvery: 10, mapFactor: 0.9,
    skill: 'Trailblazer', skillText: 'World map zones open after 10% fewer kilometres.',
  },
  guardian: {
    id: 'guardian', name: 'Guardian', color: '#a78bfa', role: 'Protector · loves planks and sit-ups',
    bars: { STR: 45, CORE: 90, LEGS: 50, END: 45 }, damage: { plank: 1.25, situp: 1.1 }, critEvery: 10,
    skill: 'Stone Wall', skillText: 'Plank and sit-up hits deal extra damage.',
  },
};
export const CLASS_IDS = ['striker', 'runner', 'guardian'];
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
  { id: 'push', name: 'Push', color: '#fb7185', kinds: ['pushup'], unit: 'push-ups', effect: '+8% push-up damage' },
  { id: 'legs', name: 'Legs', color: '#f59e0b', kinds: ['squat'], unit: 'squats', effect: '+8% squat damage' },
  { id: 'core', name: 'Core', color: '#a78bfa', kinds: ['situp', 'plank'], unit: 'core', effect: '+8% sit-up and plank damage' },
  { id: 'cardio', name: 'Cardio', color: '#22d3ee', kinds: ['run'], unit: 'km', effect: '+5% world map distance' },
];

// need: lifetime amounts (push-ups, squats, sit-ups, plank seconds, km). parents: any one must be unlocked.
export const SKILLS = [
  { id: 'p1', branch: 'push', row: 0, name: 'Incline push-up', level: 2, need: { pushup: 30 }, parents: [], how: 'Hands on a bed or bench.' },
  { id: 'p2', branch: 'push', row: 0, name: 'Wide push-up', level: 2, need: { pushup: 30 }, parents: [], how: 'Hands wider than your shoulders.' },
  { id: 'p3', branch: 'push', row: 1, name: 'Diamond push-up', level: 6, need: { pushup: 200 }, parents: ['p1', 'p2'], how: 'Hands close together under your chest.' },
  { id: 'p4', branch: 'push', row: 2, name: 'Decline push-up', level: 12, need: { pushup: 500 }, parents: ['p3'], how: 'Feet raised on a step.' },
  { id: 'p5', branch: 'push', row: 2, name: 'Archer push-up', level: 16, need: { pushup: 800 }, parents: ['p3'], how: 'Shift your weight to one arm.' },
  { id: 'p6', branch: 'push', row: 3, name: 'One-arm push-up', level: 25, need: { pushup: 2000 }, parents: ['p4', 'p5'], legendary: true, how: 'The final form.' },
  { id: 'l1', branch: 'legs', row: 0, name: 'Sumo squat', level: 2, need: { squat: 40 }, parents: [], how: 'Wide stance, toes out.' },
  { id: 'l2', branch: 'legs', row: 0, name: 'Split squat', level: 2, need: { squat: 40 }, parents: [], how: 'One foot forward, one back.' },
  { id: 'l3', branch: 'legs', row: 1, name: 'Jump squat', level: 6, need: { squat: 300 }, parents: ['l1', 'l2'], how: 'Explode up at the top.' },
  { id: 'l4', branch: 'legs', row: 2, name: 'Walking lunge', level: 12, need: { squat: 600 }, parents: ['l3'], how: 'Step forward and drop the back knee.' },
  { id: 'l5', branch: 'legs', row: 2, name: 'Cossack squat', level: 16, need: { squat: 1000 }, parents: ['l3'], how: 'Shift side to side, one leg straight.' },
  { id: 'l6', branch: 'legs', row: 3, name: 'Pistol squat', level: 25, need: { squat: 2500 }, parents: ['l4', 'l5'], legendary: true, how: 'A full squat on one leg.' },
  { id: 'c1', branch: 'core', row: 0, name: 'Crunch', level: 2, need: { situp: 30 }, parents: [], how: 'Shoulders up, lower back down.' },
  { id: 'c2', branch: 'core', row: 0, name: 'Forearm plank', level: 2, need: { plank: 120 }, parents: [], how: 'Elbows under your shoulders.' },
  { id: 'c3', branch: 'core', row: 1, name: 'V-up', level: 6, need: { situp: 200 }, parents: ['c1', 'c2'], how: 'Hands and feet meet at the top.' },
  { id: 'c4', branch: 'core', row: 2, name: 'Side plank', level: 12, need: { plank: 900 }, parents: ['c3'], how: 'On one forearm, hips up.' },
  { id: 'c5', branch: 'core', row: 2, name: 'Hollow hold', level: 16, need: { plank: 1800 }, parents: ['c3'], how: 'Lower back pressed down, legs low.' },
  { id: 'c6', branch: 'core', row: 3, name: 'Dragon flag', level: 25, need: { situp: 2000 }, parents: ['c4', 'c5'], legendary: true, how: 'The final form.' },
  { id: 'r1', branch: 'cardio', row: 0, name: 'Brisk walk', level: 2, need: { km: 2 }, parents: [], how: 'Fast enough to talk in short sentences.' },
  { id: 'r2', branch: 'cardio', row: 0, name: 'Easy run', level: 2, need: { km: 2 }, parents: [], how: 'A pace you can keep for 20 minutes.' },
  { id: 'r3', branch: 'cardio', row: 1, name: 'Tempo run', level: 6, need: { km: 10 }, parents: ['r1', 'r2'], how: 'Comfortably hard for 10 minutes.' },
  { id: 'r4', branch: 'cardio', row: 2, name: 'Hill run', level: 12, need: { km: 25 }, parents: ['r3'], how: 'Find a slope and climb it.' },
  { id: 'r5', branch: 'cardio', row: 2, name: 'Long run', level: 16, need: { km: 40 }, parents: ['r3'], how: 'Slow and long.' },
  { id: 'r6', branch: 'cardio', row: 3, name: 'Ultra stride', level: 25, need: { km: 100 }, parents: ['r4', 'r5'], legendary: true, how: 'The final form.' },
];

export const skillPointsTotal = (level) => Math.floor(Math.max(1, level) / 2);

export function skillPointsLeft(game, level) {
  return Math.max(0, skillPointsTotal(level) - game.skills.length);
}

function lifeAmount(life, key) {
  if (key === 'km') return life.runMeters / 1000;
  return life[key] || 0;
}

export function skillStatus(state, level, id) {
  const s = SKILLS.find((x) => x.id === id);
  if (!s) return { state: 'missing' };
  if (state.game.skills.includes(id)) return { state: 'unlocked', skill: s };
  const life = lifetime(state);
  const needs = Object.entries(s.need).map(([k, n]) => ({ key: k, need: n, have: lifeAmount(life, k), ok: lifeAmount(life, k) >= n }));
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

function branchOf(kind) {
  return BRANCHES.find((b) => b.kinds.includes(kind));
}

export function skillDamageFactor(game, kind) {
  const b = branchOf(kind);
  if (!b || b.id === 'cardio') return 1;
  return 1 + 0.08 * SKILLS.filter((s) => s.branch === b.id && game.skills.includes(s.id)).length;
}

export function mapDistanceFactor(game) {
  return 1 + 0.05 * SKILLS.filter((s) => s.branch === 'cardio' && game.skills.includes(s.id)).length;
}

// ---------- battle ----------
export const BASE_DAMAGE = { pushup: 12, squat: 10, situp: 10, plank: 2 };
const STAT_FOR = { pushup: 'str', squat: 'legs', situp: 'core', plank: 'core' };
const REPS_TO_DEFEAT = { pushup: 15, squat: 20, situp: 20, plank: 45 };
export const COMBO_GAP_MS = 4000;
export const FREE_KILL_COINS = 5;
export const FREE_KILLS_PER_DAY = 10;

export function damagePerRep(state, level, kind) {
  const st = stats(state, level).total;
  const cls = CLASSES[state.game.classId];
  const clsF = (cls && cls.damage[kind]) || 1;
  return Math.max(1, Math.round(BASE_DAMAGE[kind] * (1 + (st[STAT_FOR[kind]] || 0) / 100) * clsF * skillDamageFactor(state.game, kind)));
}

export const ENEMIES = [
  { name: 'Training Dummy', minLevel: 1 },
  { name: 'Gel Brute', minLevel: 5 },
  { name: 'Iron Golem', minLevel: 10 },
  { name: 'Dusk Wolf', minLevel: 20 },
  { name: 'Ember Wyrm', minLevel: 35 },
  { name: 'Stone Titan', minLevel: 50 },
  { name: 'Void Knight', minLevel: 75 },
];

export function freeEnemy(level, kind, perRep, n = 0) {
  const pool = ENEMIES.filter((e) => level >= e.minLevel);
  const e = pool[Math.max(0, pool.length - 1 - (n % Math.min(2, pool.length)))];
  const maxHp = Math.round(perRep * REPS_TO_DEFEAT[kind]);
  return { name: e.name, level, maxHp, hp: maxHp };
}

export class Battle {
  constructor({ kind, perRep, enemy, critEvery = 10 }) {
    this.kind = kind;
    this.perRep = perRep;
    this.enemy = { ...enemy };
    this.critEvery = critEvery;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastHit = -Infinity;
    this.power = 0; // 0..100; at 100 the next hit is a power strike
    this.damage = 0;
    this.kills = 0;
    this.plankMs = 0;
  }

  apply(dmg) {
    this.damage += dmg;
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    const defeated = this.enemy.hp <= 0;
    if (defeated) this.kills++;
    return defeated;
  }

  // One counted rep at time t (ms).
  hit(t) {
    this.combo = t - this.lastHit <= COMBO_GAP_MS ? this.combo + 1 : 1;
    this.lastHit = t;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    let mult = 1;
    let kind = 'hit';
    if (this.power >= 100) { mult = 3; kind = 'power'; this.power = 0; }
    else if (this.combo % this.critEvery === 0) { mult = 2; kind = 'crit'; }
    else this.power = Math.min(100, this.power + 10);
    const dmg = Math.round(this.perRep * mult);
    const defeated = this.apply(dmg);
    return { dmg, kind, combo: this.combo, defeated };
  }

  // Plank: damage for every full second held. Returns hits that landed in this tick.
  tick(dtMs, holding) {
    if (!holding || dtMs <= 0) return [];
    this.plankMs += dtMs;
    const out = [];
    while (this.plankMs >= 1000) {
      this.plankMs -= 1000;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const crit = this.combo % 10 === 0;
      const dmg = Math.round(this.perRep * (crit ? 2 : 1));
      out.push({ dmg, kind: crit ? 'crit' : 'hit', combo: this.combo, defeated: this.apply(dmg) });
    }
    return out;
  }

  respawn(enemy) {
    this.enemy = { ...enemy };
  }
}

export function freeKillCoins(game, day, kills) {
  if (game.freeKills.day !== day) game.freeKills = { day, count: 0 };
  const n = Math.max(0, Math.min(kills, FREE_KILLS_PER_DAY - game.freeKills.count));
  game.freeKills.count += n;
  const coins = n * FREE_KILL_COINS;
  game.coins += coins;
  return coins;
}

// ---------- dungeons ----------
// kind: exercise; target: reps, plank seconds or run metres; limitSec: time allowed.
export const DUNGEONS = [
  { id: 'crypt', tier: 'normal', name: 'Crypt of Squats', kind: 'squat', target: 30, limitSec: 120, level: 1, boss: 'Bone Sentinel', chest: 'bronze', color: '#f59e0b' },
  { id: 'forge', tier: 'normal', name: 'The Iron Forge', kind: 'pushup', target: 20, limitSec: 120, level: 3, boss: 'Forge Golem', chest: 'bronze', color: '#fb7185' },
  { id: 'catacombs', tier: 'normal', name: 'Core Catacombs', kind: 'situp', target: 25, limitSec: 120, level: 5, boss: 'Crypt Crawler', chest: 'bronze', color: '#a78bfa' },
  { id: 'bastion', tier: 'normal', name: 'Plank Bastion', kind: 'plank', target: 60, limitSec: 150, level: 6, boss: 'Stone Warden', chest: 'silver', color: '#a78bfa' },
  { id: 'caverns', tier: 'normal', name: 'Cardio Caverns', kind: 'run', target: 2000, limitSec: 900, level: 8, boss: 'Cave Runner', chest: 'silver', color: '#22d3ee' },
  { id: 'warden', tier: 'normal', name: 'Hall of the Warden', kind: 'pushup', target: 35, limitSec: 180, level: 10, boss: 'Warden of Iron', chest: 'silver', color: '#ffc857', story: true },
  { id: 'stairs', tier: 'normal', name: 'Ember Stairs', kind: 'squat', target: 60, limitSec: 180, level: 12, boss: 'Ember Climber', chest: 'silver', color: '#fb923c' },
  { id: 'deepcrypt', tier: 'hard', name: 'Deep Crypt', kind: 'squat', target: 60, limitSec: 150, level: 15, boss: 'Bone Colossus', chest: 'silver', color: '#f59e0b' },
  { id: 'molten', tier: 'hard', name: 'Molten Forge', kind: 'pushup', target: 40, limitSec: 150, level: 18, boss: 'Molten Golem', chest: 'gold', color: '#fb7185' },
  { id: 'keep', tier: 'hard', name: 'Bastion Keep', kind: 'plank', target: 120, limitSec: 210, level: 20, boss: 'Keep Guardian', chest: 'gold', color: '#a78bfa' },
  { id: 'ridge', tier: 'hard', name: 'Storm Ridge', kind: 'run', target: 5000, limitSec: 1800, level: 22, boss: 'Storm Courier', chest: 'gold', color: '#22d3ee' },
  { id: 'abyss', tier: 'nightmare', name: 'The Abyss Pit', kind: 'pushup', target: 60, limitSec: 180, level: 30, boss: 'Abyss Lord', chest: 'legend', color: '#f43f5e' },
  { id: 'titansteps', tier: 'nightmare', name: 'Titan Steps', kind: 'squat', target: 120, limitSec: 300, level: 35, boss: 'Stone Titan', chest: 'legend', color: '#f43f5e' },
];
export const TIERS = {
  normal: { name: 'Normal', level: 1, coins: 60, color: '#34d399' },
  hard: { name: 'Hard', level: 15, coins: 120, color: '#fb923c' },
  nightmare: { name: 'Nightmare', level: 30, coins: 250, color: '#f43f5e' },
};
export const KEYS_PER_DAY = 3;
export const FIRST_CLEAR_COINS = 100;

export const dungeonById = (id) => DUNGEONS.find((d) => d.id === id) || null;

export function dungeonGoal(d) {
  if (d.kind === 'run') return `Run ${d.target / 1000} km in under ${Math.round(d.limitSec / 60)} minutes`;
  if (d.kind === 'plank') return `Hold planks for ${d.target} seconds within ${Math.round(d.limitSec / 60 * 10) / 10} minutes`;
  const ex = R.EXERCISES[d.kind];
  return `${d.target} ${ex.name.toLowerCase()} in ${d.limitSec >= 120 && d.limitSec % 60 === 0 ? `${d.limitSec / 60} minutes` : `${d.limitSec} seconds`}`;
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
  return level >= Math.max(d.level, TIERS[d.tier].level);
}

// A camera dungeon is won when the target is reached inside the time limit.
export function dungeonWon(d, amount, elapsedMs) {
  return amount >= d.target && elapsedMs <= d.limitSec * 1000 + 500;
}

export function runDungeonWon(d, summary, valid) {
  return !!valid && summary.distanceM >= d.target && summary.movingMs <= d.limitSec * 1000;
}

export function recordClear(game, d, elapsedMs, at = Date.now()) {
  const rec = game.dungeons[d.id] || { clears: 0, bestMs: null };
  const first = rec.clears === 0;
  rec.clears++;
  rec.bestMs = rec.bestMs == null ? Math.round(elapsedMs) : Math.min(rec.bestMs, Math.round(elapsedMs));
  game.dungeons[d.id] = rec;
  game.clearLog.push({ id: d.id, day: R.dayKey(new Date(at)), at });
  if (game.clearLog.length > 200) game.clearLog.splice(0, game.clearLog.length - 200);
  const coins = TIERS[d.tier].coins + (first ? FIRST_CLEAR_COINS : 0);
  game.coins += coins;
  addChest(game, d.chest, d.name);
  return { coins, chest: d.chest, first };
}

// ---------- items, chests and the shop ----------
export const RARITY = {
  common: { name: 'Common', color: '#c0c6d8', dupe: 30, price: 150 },
  rare: { name: 'Rare', color: '#22d3ee', dupe: 80, price: 350 },
  epic: { name: 'Epic', color: '#a78bfa', dupe: 160, price: 750 },
  legendary: { name: 'Legendary', color: '#ffc857', dupe: 400, price: 1500 },
  mythic: { name: 'Mythic', color: '#f43f5e', dupe: 800, price: 3000 },
};
export const SLOTS = [
  { id: 'head', name: 'Head' },
  { id: 'aura', name: 'Aura' },
  { id: 'frame', name: 'Frame' },
  { id: 'trail', name: 'Trail' },
];
// color is what the avatar shows. source: chest (chests and shop) or reward (quests, zones, trials only).
export const ITEMS = [
  { id: 'cloth_band', slot: 'head', name: 'Cloth Band', rarity: 'common', color: '#9aa3c0', source: 'chest' },
  { id: 'iron_band', slot: 'head', name: 'Iron Headband', rarity: 'rare', color: '#c0c6d8', source: 'reward' },
  { id: 'azure_band', slot: 'head', name: 'Azure Band', rarity: 'rare', color: '#22d3ee', source: 'chest' },
  { id: 'ember_band', slot: 'head', name: 'Ember Headband', rarity: 'epic', color: '#fb923c', source: 'chest' },
  { id: 'storm_circlet', slot: 'head', name: 'Storm Circlet', rarity: 'legendary', color: '#ffc857', source: 'chest' },
  { id: 'crimson_crown', slot: 'head', name: 'Crimson Crown', rarity: 'mythic', color: '#f43f5e', source: 'chest' },
  { id: 'leaf_spiral', slot: 'aura', name: 'Leaf Spiral', rarity: 'common', color: '#34d399', source: 'chest' },
  { id: 'frost_ring', slot: 'aura', name: 'Frost Ring', rarity: 'rare', color: '#22d3ee', source: 'chest' },
  { id: 'ember_glow', slot: 'aura', name: 'Ember Glow', rarity: 'epic', color: '#fb923c', source: 'chest' },
  { id: 'storm_aura', slot: 'aura', name: 'Storm Aura', rarity: 'legendary', color: '#ffc857', source: 'chest' },
  { id: 'iron_crown', slot: 'aura', name: 'Iron Crown', rarity: 'legendary', color: '#e2e6f3', source: 'reward' },
  { id: 'crimson_star', slot: 'aura', name: 'Crimson Star', rarity: 'mythic', color: '#f43f5e', source: 'chest' },
  { id: 'bronze_frame', slot: 'frame', name: 'Bronze Frame', rarity: 'common', color: '#cd8b4e', source: 'chest' },
  { id: 'silver_frame', slot: 'frame', name: 'Silver Frame', rarity: 'rare', color: '#c0c6d8', source: 'chest' },
  { id: 'neon_frame', slot: 'frame', name: 'Neon Frame', rarity: 'epic', color: '#a78bfa', source: 'chest' },
  { id: 'gold_frame', slot: 'frame', name: 'Gold Frame', rarity: 'legendary', color: '#ffc857', source: 'chest' },
  { id: 'spark_trail', slot: 'trail', name: 'Spark Trail', rarity: 'common', color: '#22d3ee', source: 'chest' },
  { id: 'dusk_trail', slot: 'trail', name: 'Dusk Trail', rarity: 'rare', color: '#7c5cff', source: 'chest' },
  { id: 'ember_trail', slot: 'trail', name: 'Ember Trail', rarity: 'epic', color: '#fb923c', source: 'reward' },
  { id: 'comet_trail', slot: 'trail', name: 'Comet Trail', rarity: 'legendary', color: '#ffc857', source: 'chest' },
];
export const itemById = (id) => ITEMS.find((i) => i.id === id) || null;
export const SHIELD_PRICE = 150;
export const DEAL_OFF = 0.25;

export const CHESTS = {
  bronze: { name: 'Bronze chest', color: '#cd8b4e', rolls: 2, table: [['coins', 55, 20, 60], ['shield', 10], ['common', 25], ['rare', 10]] },
  silver: { name: 'Silver chest', color: '#c0c6d8', rolls: 3, table: [['coins', 40, 50, 120], ['shield', 15], ['common', 15], ['rare', 22], ['epic', 8]] },
  gold: { name: 'Gold chest', color: '#ffc857', rolls: 3, table: [['coins', 35, 120, 250], ['shield', 15], ['rare', 25], ['epic', 20], ['legendary', 5]] },
  legend: { name: 'Legend chest', color: '#f43f5e', rolls: 3, table: [['coins', 30, 250, 400], ['shield', 10], ['epic', 40], ['legendary', 17], ['mythic', 3]], guarantee: 'epic' },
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
  if (!it || it.source !== 'chest') return null;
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
  return { level, coins: 50, chest: level % 10 === 0 ? 'gold' : level % 5 === 0 ? 'silver' : 'bronze', statPoints: 3, skillPoint: level % 2 === 0 };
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

// ---------- progress context for quests, achievements, trials ----------
export function context(state, level, today, bestStreak) {
  const g = state.game;
  const life = lifetime(state);
  const clears = Object.values(g.dungeons).reduce((s, r) => s + (r.clears || 0), 0);
  const tierClears = (tier) => DUNGEONS.filter((d) => d.tier === tier).reduce((s, d) => s + ((g.dungeons[d.id] || {}).clears || 0), 0);
  const hours = Object.values(g.hours);
  return {
    g, level, today, life,
    bestStreak: bestStreak || 0,
    sets: Object.keys(g.hours).length > 0 ? 1 : 0,
    clears,
    hardClears: tierClears('hard'),
    nightmareClears: tierClears('nightmare'),
    cleared: (id) => ((g.dungeons[id] || {}).clears || 0) > 0,
    last7: sumDays(state, R.addDays(today, -6), today),
    week: sumDays(state, R.weekStartKey(today), today),
    weekClears: g.clearLog.filter((c) => c.day >= R.weekStartKey(today)).length,
    earlyDays: (h) => hours.filter((x) => x[0] < h).length,
    lateDays: (h) => hours.filter((x) => x[1] >= h).length,
    items: g.items.length,
    skills: g.skills.length,
    km: life.runMeters / 1000,
  };
}

const step = (label, have, need) => ({ label, have: Math.min(have, need), need, done: have >= need });

// ---------- story chapters ----------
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
    id: 'ch2', name: 'The Iron Trial', story: 'The Warden of Iron guards the road ahead. Get strong enough to face him.',
    steps: (c) => [
      step('Clear 5 daily quests', c.life.questDays, 5),
      step('Do 100 push-ups in 7 days', c.last7.pushup, 100),
      step('Clear dungeons 3 times', c.clears, 3),
      step('Hold a 60-second plank', c.g.records.plank, 60),
      step('Defeat the Warden of Iron', c.cleared('warden') ? 1 : 0, 1),
    ],
    reward: { coins: 300, item: 'iron_band' },
  },
  {
    id: 'ch3', name: 'Roads of Endurance', story: 'Strength is nothing without stamina. Take to the road.',
    steps: (c) => [
      step('Run or walk 10 km in total', Math.floor(c.km * 10) / 10, 10),
      step('Reach a 7-day streak', c.bestStreak, 7),
      step('Clear the Cardio Caverns', c.cleared('caverns') ? 1 : 0, 1),
      step('Reach level 12', c.level, 12),
    ],
    reward: { coins: 300, chest: 'silver', title: 'pathfinder' },
  },
  {
    id: 'ch4', name: 'The Ember Peaks', story: 'The air is thin and the stairs are endless. Climb.',
    steps: (c) => [
      step('Do 500 squats in total', c.life.squat, 500),
      step('Clear the Ember Stairs', c.cleared('stairs') ? 1 : 0, 1),
      step('Unlock 3 skills', c.skills, 3),
      step('Reach level 15', c.level, 15),
      step('Clear a Hard dungeon', c.hardClears, 1),
    ],
    reward: { coins: 500, item: 'ember_trail' },
  },
  {
    id: 'ch5', name: 'Crown of Iron', story: 'Only the proven may wear the crown. Earn it.',
    steps: (c) => [
      step('Reach level 20', c.level, 20),
      step('Reach a 30-day streak', c.bestStreak, 30),
      step('Clear Hard dungeons 3 times', c.hardClears, 3),
      step('Pass the Warrior trial', c.g.trials.Warrior ? 1 : 0, 1),
    ],
    reward: { coins: 800, chest: 'gold', item: 'iron_crown', title: 'ironcrowned' },
  },
];

export function chapters(c) {
  return CHAPTERS.map((ch) => {
    const steps = ch.steps(c);
    return { ...ch, stepsList: steps, done: steps.filter((s) => s.done).length, complete: steps.every((s) => s.done), claimed: c.g.chapters.includes(ch.id) };
  });
}

export function currentChapter(c) {
  const list = chapters(c);
  return list.find((ch) => !ch.claimed) || null;
}

function giveReward(game, reward, label) {
  const out = { ...reward };
  if (reward.coins) game.coins += reward.coins;
  if (reward.chest) addChest(game, reward.chest, label);
  if (reward.item) {
    if (!game.items.includes(reward.item)) game.items.push(reward.item);
  }
  return out;
}

export function claimChapter(c, id) {
  const ch = chapters(c).find((x) => x.id === id);
  if (!ch || !ch.complete || ch.claimed) return null;
  // chapters are claimed in order
  const firstOpen = chapters(c).find((x) => !x.claimed);
  if (!firstOpen || firstOpen.id !== id) return null;
  c.g.chapters.push(id);
  return giveReward(c.g, ch.reward, ch.name);
}

// ---------- weekly and side quests ----------
export const WEEKLY = [
  { id: 'wk_run', label: 'Run or walk 10 km', have: (c) => Math.floor(c.week.runMeters / 100) / 10, need: 10, unit: 'km', reward: { coins: 100, chest: 'bronze' } },
  { id: 'wk_days', label: 'Train on 5 days', have: (c) => c.week.trainDays, need: 5, reward: { coins: 100, chest: 'bronze' } },
  { id: 'wk_squats', label: 'Do 300 squats', have: (c) => c.week.squat, need: 300, reward: { coins: 80 } },
  { id: 'wk_dungeons', label: 'Clear 3 dungeons', have: (c) => c.weekClears, need: 3, reward: { chest: 'silver' } },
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
  { id: 'early', label: 'Early bird: train before 8 am on 3 days', have: (c) => c.earlyDays(8), need: 3, reward: { coins: 120 } },
  { id: 'owl', label: 'Night owl: train after 9 pm on 3 days', have: (c) => c.lateDays(21), need: 3, reward: { coins: 120 } },
  { id: 'combo', label: 'Combo master: land a 30-hit combo', have: (c) => c.g.records.maxCombo, need: 30, reward: { chest: 'silver' } },
  { id: 'collector', label: 'Collector: own 10 items', have: (c) => c.items, need: 10, reward: { coins: 150 } },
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

// ---------- achievements and titles ----------
export const ACH_COINS = { common: 20, rare: 50, epic: 100, legendary: 200, mythic: 400 };
export const ACHIEVEMENTS = [
  { id: 'first_rep', name: 'First Rep', rarity: 'common', desc: 'Finish your first set', test: (c) => [c.life.pushup + c.life.squat + c.life.situp + c.life.plank > 0 ? 1 : 0, 1] },
  { id: 'first_quest', name: 'Quest Taker', rarity: 'common', desc: 'Clear a daily quest', test: (c) => [c.life.questDays, 1] },
  { id: 'first_run', name: 'On the Road', rarity: 'common', desc: 'Finish a run or walk', test: (c) => [c.life.runMeters > 0 ? 1 : 0, 1] },
  { id: 'first_dungeon', name: 'Delver', rarity: 'common', desc: 'Clear a dungeon', test: (c) => [c.clears, 1] },
  { id: 'first_chest', name: 'Treasure Hunter', rarity: 'common', desc: 'Open a chest', test: (c) => [c.g.chestsOpened, 1] },
  { id: 'shopper', name: 'Big Spender', rarity: 'common', desc: 'Buy something in the shop', test: (c) => [c.g.bought, 1] },
  { id: 'century', name: 'Century', rarity: 'rare', desc: '100 push-ups in one day', test: (c) => [c.life.bestDayPushups, 100] },
  { id: 'iron_lungs', name: 'Iron Lungs', rarity: 'rare', desc: 'Run or walk 5 km in one go', test: (c) => [Math.floor(c.g.records.runMeters / 100) / 10, 5], title: 'Iron Lungs' },
  { id: 'persistent', name: 'The Persistent', rarity: 'rare', desc: 'Reach a 7-day streak', test: (c) => [c.bestStreak, 7], title: 'The Persistent' },
  { id: 'early_riser', name: 'Early Riser', rarity: 'rare', desc: 'Train before 7 am on 5 days', test: (c) => [c.earlyDays(7), 5], title: 'Early Riser' },
  { id: 'dungeon_10', name: 'Dungeon Regular', rarity: 'rare', desc: 'Clear dungeons 10 times', test: (c) => [c.clears, 10] },
  { id: 'combo_30', name: 'Combo Starter', rarity: 'rare', desc: 'Land a 30-hit combo', test: (c) => [c.g.records.maxCombo, 30] },
  { id: 'collector_10', name: 'Collector', rarity: 'rare', desc: 'Own 10 items', test: (c) => [c.items, 10] },
  { id: 'level_10', name: 'Fighter', rarity: 'rare', desc: 'Reach level 10', test: (c) => [c.level, 10] },
  { id: 'unbroken', name: 'Unbroken', rarity: 'epic', desc: 'Reach a 30-day streak', test: (c) => [c.bestStreak, 30], title: 'Unbroken' },
  { id: 'stone_wall', name: 'Stone Wall', rarity: 'epic', desc: 'Hold a 3-minute plank', test: (c) => [c.g.records.plank, 180], title: 'Stone Wall' },
  { id: 'iron_arms', name: 'Iron Arms', rarity: 'epic', desc: '1,000 push-ups in total', test: (c) => [c.life.pushup, 1000], title: 'Iron Arms' },
  { id: 'squat_1000', name: 'Leg Day Forever', rarity: 'epic', desc: '1,000 squats in total', test: (c) => [c.life.squat, 1000] },
  { id: 'wardenbane', name: 'Wardenbane', rarity: 'epic', desc: 'Defeat the Warden of Iron', test: (c) => [c.cleared('warden') ? 1 : 0, 1], title: 'Wardenbane' },
  { id: 'skills_5', name: 'Skilled', rarity: 'epic', desc: 'Unlock 5 skills', test: (c) => [c.skills, 5] },
  { id: 'marathon', name: 'Marathoner', rarity: 'epic', desc: 'Run or walk 42.2 km in total', test: (c) => [Math.floor(c.km * 10) / 10, 42.2], title: 'Marathoner' },
  { id: 'hard_clear', name: 'Hardened', rarity: 'epic', desc: 'Clear a Hard dungeon', test: (c) => [c.hardClears, 1] },
  { id: 'level_20', name: 'Warrior', rarity: 'epic', desc: 'Reach level 20', test: (c) => [c.level, 20] },
  { id: 'combo_100', name: 'Unstoppable', rarity: 'legendary', desc: 'Land a 100-hit combo', test: (c) => [c.g.records.maxCombo, 100], title: 'Unstoppable' },
  { id: 'nightmare', name: 'Nightmare Walker', rarity: 'legendary', desc: 'Clear a Nightmare dungeon', test: (c) => [c.nightmareClears, 1], title: 'Nightmare Walker' },
  { id: 'citadel', name: 'Sky High', rarity: 'legendary', desc: 'Reach the Sky Citadel on the world map', test: (c) => [c.g.zones.includes('citadel') ? 1 : 0, 1] },
  { id: 'level_50', name: 'Titan', rarity: 'legendary', desc: 'Reach level 50', test: (c) => [c.level, 50] },
  { id: 'thousand', name: 'Thousand Rep Day', rarity: 'mythic', desc: '1,000 reps in one day', test: (c) => [c.life.bestDayReps, 1000], title: 'Thousand Rep' },
  { id: 'level_75', name: 'Legend', rarity: 'mythic', desc: 'Reach level 75', test: (c) => [c.level, 75] },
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
  worldwalker: { name: 'Worldwalker', from: 'Frost Expanse' },
};

export function titles(state) {
  const g = state.game;
  const out = [];
  for (const a of ACHIEVEMENTS) if (a.title && g.achievements[a.id]) out.push({ id: `a:${a.id}`, name: a.title, from: a.name });
  for (const ch of CHAPTERS) if (ch.reward.title && g.chapters.includes(ch.id)) out.push({ id: `t:${ch.reward.title}`, ...EXTRA_TITLES[ch.reward.title] });
  if (g.zones.includes('frost')) out.push({ id: 't:worldwalker', ...EXTRA_TITLES.worldwalker });
  for (const rank of Object.keys(g.trials)) out.push({ id: `p:${rank}`, name: `Proven ${rank}`, from: `${rank} trial` });
  return out;
}

export function titleName(state) {
  const t = titles(state).find((x) => x.id === state.game.title);
  return t ? t.name : null;
}

// ---------- world map ----------
export const ZONES = [
  { id: 'village', name: 'Starter Village', km: 0, reward: null },
  { id: 'woods', name: 'Whispering Woods', km: 5, reward: { chest: 'bronze', coins: 100 } },
  { id: 'pass', name: 'Iron Pass', km: 15, reward: { chest: 'silver', coins: 150 } },
  { id: 'peaks', name: 'Ember Peaks', km: 30, reward: { chest: 'gold', coins: 200 } },
  { id: 'citadel', name: 'Sky Citadel', km: 60, reward: { chest: 'legend', coins: 300 } },
  { id: 'frost', name: 'Frost Expanse', km: 100, reward: { chest: 'legend', coins: 500, title: 'worldwalker' } },
];

export function mapProgress(state) {
  const g = state.game;
  const realKm = lifetime(state).runMeters / 1000;
  const km = Math.round(realKm * mapDistanceFactor(g) * 100) / 100;
  const factor = (CLASSES[g.classId] && CLASSES[g.classId].mapFactor) || 1;
  const zones = ZONES.map((z) => {
    const need = Math.round(z.km * factor * 10) / 10;
    return { ...z, need, reached: km >= need, claimed: z.reward == null || g.zones.includes(z.id) };
  });
  const next = zones.find((z) => !z.reached) || null;
  const current = [...zones].reverse().find((z) => z.reached) || zones[0];
  return { km, realKm, zones, next, current, claimable: zones.filter((z) => z.reached && !z.claimed) };
}

export function claimZone(state, id) {
  const z = mapProgress(state).zones.find((x) => x.id === id);
  if (!z || !z.reached || z.claimed) return null;
  state.game.zones.push(id);
  return giveReward(state.game, z.reward, z.name);
}

// ---------- rank trials ----------
// Your rank still comes from your level. A trial proves it: a "Proven" title, coins and a chest.
export const TRIALS = [
  { rank: 'Fighter', level: 10, reqs: [{ kind: 'pushup', n: 20 }, { kind: 'plank', n: 30 }, { kind: 'run', n: 1000 }], reward: { coins: 300, chest: 'silver' } },
  { rank: 'Warrior', level: 20, reqs: [{ kind: 'pushup', n: 40 }, { kind: 'plank', n: 90 }, { kind: 'run3k', n: 20 * 60000 }], reward: { coins: 600, chest: 'gold' } },
  { rank: 'Champion', level: 35, reqs: [{ kind: 'pushup', n: 60 }, { kind: 'squat', n: 80 }, { kind: 'plank', n: 120 }, { kind: 'run5k', n: 30 * 60000 }], reward: { coins: 900, chest: 'gold' } },
  { rank: 'Titan', level: 50, reqs: [{ kind: 'pushup', n: 80 }, { kind: 'squat', n: 120 }, { kind: 'plank', n: 180 }, { kind: 'run', n: 10000 }], reward: { coins: 1200, chest: 'legend' } },
  { rank: 'Legend', level: 75, reqs: [{ kind: 'pushup', n: 100 }, { kind: 'squat', n: 150 }, { kind: 'plank', n: 240 }, { kind: 'run', n: 21100 }], reward: { coins: 2000, chest: 'legend' } },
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

// The trial to show next: the first one not yet claimed.
export function nextTrial(state, level) {
  const t = TRIALS.find((x) => !state.game.trials[x.rank]);
  return t ? trialStatus(state, level, t.rank) : null;
}
