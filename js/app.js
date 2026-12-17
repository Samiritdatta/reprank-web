// Thrive 360 app: screens, game state, camera workouts, steps and leaderboard sync.
// Version 2 adds the game layer (game.js): class, stats, skills, battles, dungeons, chests, gear, quests and the
// world map. XP still comes only from real exercise; the game layer gives coins, looks and streak shields.
import * as R from './rules.js';
import * as G from './game.js';
import { avatarSvg, itemArt } from './avatar.js';
import { monsterSvg } from './monsters.js';
import { helpTopics } from './help.js';
import { checkPasscode, maxOut, MAX_LEVEL } from './maxout.js';
import * as N from './nutrition.js';
import { RoutineRunner, ROUTINES, figureSvg, placeOutline, drawOutline } from './routine.js';
import { SlashGame, SLASH, paySlash, slashCoinsToday, foodIcon, GOOD_FOODS, JUNK_FOODS, loadFoodArt } from './slash.js';
import { loadState, saveState, getDay, clearState, uuid, defaultState } from './store.js';
import { api, serverConfig } from './api.js';
import { native } from './native.js';
import { readNewSteps, stepsSupported } from './steps.js';
import { RepCounter, POSE_CONNECTIONS } from './reps.js';
import { getPoseEngine } from './pose.js';
import { icons, logo } from './icons.js';
import { analyzeTrack, validateRun, runXp, formatDuration, formatPace, formatKm } from './run.js';
import { webRun } from './webrun.js';

const APP_VERSION = '3.2.0';
const COLORS = ['#7c5cff', '#22d3ee', '#34d399', '#f59e0b', '#f43f5e', '#e879f9'];
const NAME_RE = /^[A-Za-z0-9 _.-]{2,20}$/;
const MANUAL_TYPES = [
  { id: 'pushup', label: 'Push-ups', unit: 'reps' },
  { id: 'squat', label: 'Squats', unit: 'reps' },
  { id: 'situp', label: 'Sit-ups', unit: 'reps' },
  { id: 'plank', label: 'Plank', unit: 'seconds' },
  { id: 'run', label: 'Run', unit: 'minutes' },
  { id: 'walk', label: 'Walk', unit: 'minutes' },
  { id: 'cycle', label: 'Cycling', unit: 'minutes' },
  { id: 'gym', label: 'Gym session', unit: 'minutes' },
  { id: 'yoga', label: 'Yoga', unit: 'minutes' },
  { id: 'sport', label: 'Sport', unit: 'minutes' },
  { id: 'other', label: 'Other', unit: 'minutes' },
];

const state = loadState();
state.nutrition = N.normaliseNutrition(state.nutrition); // Nutrition zone choices (no XP)
const ui = {
  onboardStep: 1,
  draftName: '',
  draftColor: COLORS[0],
  ageOk: false,
  board: 'global',
  boardData: {},
  boardStatus: {},
  boardError: {},
  sync: 'idle',
  syncError: null,
  modal: null,
  modalKind: null,
  runResult: null,
  onboardClass: null,
  pickClass: null,
  skillBranch: 'push',
  dgTier: 'normal',
  questTab: 'story',
  gearSlot: 'all',
  lastLoot: null,
  pendingRunDungeon: null,
};
let workout = null;
let runView = null; // live GPS run: { startedAt, points, steps, fromP, fromS }
let runTimer = null;
let webRunTimer = null; // iPhone / web version only (webrun.js)

const screen = document.getElementById('screen');
const tabbar = document.getElementById('tabbar');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

// ---------- helpers ----------
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const today = () => R.dayKey();
let wiping = false; // set while deleting everything, so nothing is saved again before the reload
const persist = () => { if (!wiping) saveState(state); };
const level = () => R.levelFromXp(state.totals.xp);
const rankIndex = () => R.rankIndexForLevel(level());
const pct = (x) => `${Math.max(0, Math.min(100, x * 100)).toFixed(1)}%`;

function bar(fraction, cls = '') {
  return `<div class="bar ${cls}"><div class="bar-fill" style="width:${pct(fraction)}"></div></div>`;
}

function hexBadge(text, color, size = 64, cls = '') {
  return `<svg class="hex ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z" fill="#141826" stroke="${esc(color)}" stroke-width="3.5"/>
    <text x="32" y="${String(text).length > 2 ? 38.5 : 40}" text-anchor="middle" font-size="${String(text).length > 2 ? 19 : 23}" font-weight="800" fill="#eef1ff">${esc(text)}</text>
  </svg>`;
}

function avatar(name, color, size = 40) {
  const initial = (String(name || '?').trim()[0] || '?').toUpperCase();
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${esc(color)};font-size:${Math.round(size * 0.45)}px">${esc(initial)}</span>`;
}

function heroPic(size = 64) {
  return avatarSvg({ color: state.profile.color, equipped: state.game.equipped, classId: state.game.classId, size });
}

function coinText(n) {
  return `<span class="price">${icons.coin}${fmt(n)}</span>`;
}

const RARITY_ICON = { coins: icons.coin, shield: icons.shield };

function rewardChips(r) {
  if (!r) return '';
  const out = [];
  if (r.coins) out.push(`<span class="chip chip-gold">${icons.coin}${fmt(r.coins)} coins</span>`);
  if (r.chest) out.push(`<span class="chip" style="color:${G.CHESTS[r.chest].color};border-color:${G.CHESTS[r.chest].color}88">${icons.chest}${G.CHESTS[r.chest].name}</span>`);
  if (r.item) { const it = G.itemById(r.item); out.push(`<span class="chip" style="color:${G.RARITY[it.rarity].color};border-color:${G.RARITY[it.rarity].color}88">${icons.gem}${esc(it.name)}</span>`); }
  if (r.title) out.push(`<span class="chip chip-violet">${icons.crown}Title</span>`);
  return out.join('');
}

function rankChip(lvl) {
  const r = R.rankForLevel(lvl);
  return `<span class="chip" style="color:${r.color};border-color:${r.color}55">${r.name}</span>`;
}

function exerciseIcon(id) {
  return icons[id] || icons.train;
}

function toast(msg, kind = '') {
  while (toastRoot.children.length >= 2) toastRoot.firstChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  toastRoot.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600);
}

function openModal(html, kind = null) {
  ui.modal = html;
  ui.modalKind = kind;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
}

function closeModal() {
  ui.modal = null;
  ui.modalKind = null;
  modalRoot.innerHTML = '';
}

let audioCtx = null;
function beep(freq = 880, ms = 90) {
  if (!state.settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    g.gain.value = 0.08;
    o.connect(g); g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + ms / 1000);
  } catch (e) { /* no audio */ }
}

function vibrate(ms) {
  if (state.settings.vibrate) native.vibrate(ms);
}

// ---------- game state ----------
function realQuestDays() {
  return new Set(Object.entries(state.days).filter(([, d]) => d.questDone).map(([k]) => k));
}

// Days with the daily quest done, plus days saved by a streak shield.
function questDaySet() {
  const set = realQuestDays();
  state.game.shieldDays.forEach((k) => set.add(k));
  return set;
}

function currentStreak() {
  return R.computeStreak(questDaySet(), today());
}

function updateBestStreak() {
  const s = currentStreak().streak;
  if (s > state.bestStreak) state.bestStreak = s;
}

function applyXp(day, kind, raw) {
  const xp = R.awardable(day, kind, raw);
  day.byKind[kind] += xp;
  day.xp += xp;
  state.totals.xp += xp;
  return xp;
}

function checkQuest(key) {
  const d = getDay(state, key);
  if (d.questDone) return null;
  if (!R.questProgress(d, rankIndex()).complete) return null;
  d.questDone = true;
  const xp = applyXp(d, 'quest', R.QUEST_BONUS_XP);
  const act = { id: uuid(), day: key, at: Date.now(), kind: 'quest', amount: 1, durationMs: 0, confidence: 1, xp, reason: xp < R.QUEST_BONUS_XP ? 'capped' : null, synced: false };
  state.activities.push(act);
  act.reward = G.grantQuestReward(state.game, key);
  updateBestStreak();
  return act;
}

function recordSet(kind, amount, durationMs, confidence) {
  const before = level();
  const key = today();
  const d = getDay(state, key);
  const check = R.validateSet(kind, amount, durationMs, confidence);
  let xp = 0;
  let reason = check.reason;
  let raw = 0;
  if (check.ok) {
    d.reps[kind] += amount;
    raw = R.rawXp(kind, amount);
    xp = applyXp(d, kind, raw);
    if (xp < raw) reason = 'capped';
    G.noteSet(state.game, kind, amount);
  }
  const act = { id: uuid(), day: key, at: Date.now(), kind, amount, durationMs: Math.round(durationMs), confidence, xp, reason, synced: false };
  if (amount > 0) state.activities.push(act);
  const quest = check.ok ? checkQuest(key) : null;
  persist();
  syncSoon();
  return { act, raw, quest, levelBefore: before, levelAfter: level() };
}

function recordSteps(delta) {
  if (!(delta > 0)) return;
  const key = today();
  const d = getDay(state, key);
  const before = level();
  d.steps += delta;
  const add = Math.max(0, R.stepXpTotal(d.steps) - d.byKind.steps);
  const xp = add > 0 ? applyXp(d, 'steps', add) : 0;
  let act = null;
  for (let i = state.activities.length - 1; i >= 0; i--) {
    const a = state.activities[i];
    if (a.kind === 'steps' && a.day === key && !a.synced && !a.inflight) { act = a; break; }
  }
  if (act) { act.amount += delta; act.xp += xp; act.at = Date.now(); }
  else state.activities.push({ id: uuid(), day: key, at: Date.now(), kind: 'steps', amount: delta, durationMs: 0, confidence: 1, xp, reason: null, synced: false });
  const quest = checkQuest(key);
  persist();
  if (level() > before) showLevelUp(before, level());
  else if (quest) questToast(quest);
  settleGame();
  syncSoon(4000);
}

function pollSteps() {
  if (workout) return;
  const delta = readNewSteps(state);
  if (delta > 0) {
    recordSteps(delta);
    if (currentRoute().name === 'home') render();
  } else {
    persist();
  }
}

function recordRun(summary, opts = {}) {
  const before = level();
  const key = today();
  const d = getDay(state, key);
  const check = validateRun(summary, opts.hasSteps !== undefined ? opts.hasSteps : native.hasStepSensor());
  let xp = 0;
  let raw = 0;
  let reason = check.reason === 'no_step_sensor' && opts.noStepsReason ? opts.noStepsReason : check.reason;
  if (check.ok) {
    raw = runXp(summary);
    xp = applyXp(d, 'run', raw);
    if (xp < raw) reason = 'capped';
    d.runMeters = (d.runMeters || 0) + summary.distanceM;
    G.noteRun(state.game, summary.distanceM, summary.movingMs);
  }
  const act = { id: uuid(), day: key, at: Date.now(), kind: 'run', mode: summary.mode, amount: summary.distanceM, durationMs: summary.movingMs, steps: summary.steps, confidence: 1, xp, reason, synced: false };
  if (summary.distanceM > 0 || summary.steps > 0) state.activities.push(act);
  persist();
  syncSoon();
  return { act, raw, summary, levelBefore: before, levelAfter: level() };
}

function addManual(typeId, amount, note) {
  const t = MANUAL_TYPES.find((x) => x.id === typeId) || MANUAL_TYPES[MANUAL_TYPES.length - 1];
  state.activities.push({
    id: uuid(), day: today(), at: Date.now(), kind: 'manual', manual: true, label: t.label, unit: t.unit,
    amount: Math.max(0, Math.round(amount)), note: String(note || '').slice(0, 40), durationMs: 0, confidence: 0, xp: 0, reason: 'manual', synced: true,
  });
  persist();
}

function questToast(quest) {
  const r = quest.reward;
  toast(`Daily quest complete. +${quest.xp} XP${r ? `, +${r.coins} coins and a bronze chest` : ''}`, 'good');
}

// Rewards that follow from progress: level rewards, streak shields, achievements. Safe to call often.
// Never changes XP.
function settleGame({ quiet = false } = {}) {
  const g = state.game;
  const shields = G.applyShields(g, realQuestDays(), today());
  updateBestStreak();
  const lv = G.grantLevelRewards(g, level());
  const miles = G.collectMilestones(state);
  const c = G.context(state, level(), today(), Math.max(state.bestStreak, currentStreak().streak));
  const fresh = G.checkAchievements(c);
  persist();
  if (!quiet) {
    if (shields.length) toast(`A streak shield saved your streak (${shields.length} used)`, 'good');
    if (lv.length) toast(`Level rewards: +${fmt(lv.reduce((t, r) => t + r.coins, 0))} coins and ${lv.length === 1 ? 'a chest' : `${lv.length} chests`}`, 'gold');
    if (miles.length) toast(`Map reward: ${miles[miles.length - 1].km} km reached. +${fmt(miles.reduce((t, m) => t + m.coins, 0))} coins${miles.some((m) => m.chest) ? ' and a chest' : ''}`, 'gold');
    fresh.slice(-2).forEach((a) => toast(`Achievement unlocked: ${a.name}. +${G.ACH_COINS[a.rarity]} coins`, 'gold'));
  }
  return { shields, lv, fresh, miles };
}

// Counts for the little red dots: things waiting to be claimed or spent.
function alerts() {
  const g = state.game;
  const lvl = level();
  const c = G.context(state, lvl, today(), Math.max(state.bestStreak, currentStreak().streak));
  const quests = G.chapters(c).filter((x) => x.complete && !x.claimed).length
    + G.weekly(c).filter((x) => x.done && !x.claimed).length
    + G.side(c).filter((x) => x.done && !x.claimed).length;
  const stats = G.stats(state, lvl).unspent;
  const skills = G.SKILLS.filter((sk) => G.skillStatus(state, lvl, sk.id).state === 'ready').length;
  const zones = G.mapProgress(state).claimable.length;
  const trials = G.TRIALS.filter((t) => { const st = G.trialStatus(state, lvl, t.rank); return st.passed && !st.claimed; }).length;
  return { quests, stats, skills, zones, trials, chests: g.pending.length, hero: (stats > 0 ? 1 : 0) + skills + trials + (g.classId ? 0 : 1) };
}

// ---------- server sync ----------
let syncTimer = null;
let syncing = false;

function syncSoon(delay = 1500) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, delay);
}

async function ensureRegistered() {
  if (state.server.playerId) return true;
  if (!state.profile) return false;
  const original = state.profile.name;
  let name = original;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await api.register(state, name, state.profile.color);
      Object.assign(state.server, { playerId: res.id, secret: res.secret, friendCode: res.friend_code, registeredName: name });
      if (name !== original) {
        state.profile.name = name;
        state.server.nameNote = `The name "${original}" was already taken on the leaderboard, so you appear as "${name}". You can change it in Settings.`;
      }
      persist();
      return true;
    } catch (e) {
      if (e.message === 'name_taken') {
        name = `${original.slice(0, 16)}${Math.floor(100 + Math.random() * 900)}`;
        continue;
      }
      throw e;
    }
  }
  return false;
}

async function sync() {
  if (state.maxed) { ui.sync = 'off'; refreshChrome(); return; } // a maxed-out account never reaches the leaderboard
  const cfg = serverConfig(state);
  if (!cfg.configured || !state.profile) { ui.sync = cfg.configured ? 'idle' : 'off'; refreshChrome(); return; }
  if (syncing) return;
  syncing = true;
  ui.sync = 'syncing';
  refreshChrome();
  try {
    if (!(await ensureRegistered())) throw new Error('register_failed');
    const pending = state.activities.filter((a) => !a.synced && !a.manual).sort((a, b) => a.at - b.at);
    for (const a of pending) {
      a.inflight = true;
      try {
        const res = a.kind === 'quest' ? await api.claimQuest(state, a) : await api.submit(state, a);
        a.synced = true;
        a.serverXp = res && typeof res.xp === 'number' ? res.xp : null;
        if (res && res.rejected) a.serverReason = res.rejected;
      } finally {
        a.inflight = false;
      }
      persist();
    }
    const me = await api.me(state);
    if (me) {
      state.server.totalXp = me.total_xp;
      state.server.friendCode = me.friend_code;
      state.server.flagged = !!me.flagged;
      const allSent = state.activities.every((a) => a.synced || a.manual);
      if (allSent && typeof me.total_xp === 'number' && me.total_xp !== state.totals.xp) {
        state.totals.xp = me.total_xp; // the server decides the XP that counts
      }
    }
    state.server.lastSync = Date.now();
    ui.sync = 'ok';
    ui.syncError = null;
    persist();
  } catch (e) {
    ui.sync = 'error';
    ui.syncError = e.message;
    if (e.message === 'invalid_player') {
      Object.assign(state.server, { playerId: null, secret: null, friendCode: null });
      state.activities.forEach((a) => { if (!a.manual) a.synced = false; });
      persist();
    }
  } finally {
    syncing = false;
    refreshChrome();
  }
}

function syncPill() {
  const cfg = serverConfig(state);
  if (!cfg.configured) return '';
  const waiting = state.activities.filter((a) => !a.synced && !a.manual).length;
  if (ui.sync === 'syncing') return `<span class="pill">${icons.sync} Syncing</span>`;
  if (ui.sync === 'error') return `<button class="pill pill-bad" data-action="sync">${icons.sync} Offline${waiting ? `, ${waiting} waiting` : ''}</button>`;
  if (waiting) return `<button class="pill" data-action="sync">${icons.sync} ${waiting} waiting</button>`;
  return `<span class="pill pill-good">${icons.sync} Synced</span>`;
}

// ---------- routing ----------
function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  return { name: name || 'home', arg };
}

function go(path) {
  if (location.hash === `#/${path}`) render();
  else location.hash = `#/${path}`;
}

const FOOD_TABS = [
  { id: 'food', label: 'Food', icon: icons.plate },
  { id: 'recipes', label: 'Recipes', icon: icons.pot },
  { id: 'proteins', label: 'Proteins', icon: icons.jar },
  { id: 'slash', label: 'Game', icon: icons.blade },
];
const TABS = [
  { id: 'home', label: 'Hub', icon: icons.hex },
  { id: 'quests', label: 'Quests', icon: icons.scroll },
  { id: 'dungeons', label: 'Dungeons', icon: icons.dungeon },
  { id: 'hero', label: 'Hero', icon: icons.sword },
  { id: 'board', label: 'Ranks', icon: icons.board },
];
// Screens that belong to the Hero tab (also where the Android back button returns to).
const HERO_SCREENS = ['profile', 'settings', 'history', 'log', 'rules', 'help', 'maxout', 'class', 'skills', 'gear', 'achievements', 'trials'];

function tabFor(name) {
  if (name === 'recipe') return 'recipes';
  if (ZONE_FOOD.includes(name)) return name;
  if (HERO_SCREENS.includes(name) || name === 'hero') return 'hero';
  if (name === 'dungeon' || name === 'dungeons') return 'dungeons';
  if (name === 'quests' || name === 'board') return name;
  return 'home';
}

function refreshChrome() {
  const { name } = currentRoute();
  const routineLive = name === 'routine' && routineRun && (routineRun.phase === 'live' || routineRun.phase === 'loading');
  const showTabs = !!state.profile && name !== 'workout' && name !== 'portal' && name !== 'slash' && !routineLive;
  tabbar.hidden = !showTabs;
  document.body.classList.toggle('with-tabs', showTabs);
  document.body.classList.toggle('zone-food', ZONE_FOOD.includes(name));
  if (showTabs) {
    const active = tabFor(name);
    const al = alerts();
    const dot = { quests: al.quests, hero: al.hero };
    tabbar.innerHTML = (ZONE_FOOD.includes(name) ? FOOD_TABS : TABS).map((t) => `<button class="tab ${active === t.id ? 'active' : ''}" data-action="go" data-arg="${t.id}">${t.icon}<span>${t.label}</span>${dot[t.id] ? '<i class="dot"></i>' : ''}</button>`).join('');
  }
  const pill = document.getElementById('sync-pill');
  if (pill) pill.innerHTML = syncPill();
}

let lastRoute = '';
function render() {
  if (!state.profile) { renderOnboarding(); refreshChrome(); return; }
  const { name, arg } = currentRoute();
  const routeKey = `${name}/${arg || ''}`;
  const moved = routeKey !== lastRoute;
  lastRoute = routeKey;
  if (moved && ui.modalKind === 'quest') closeModal(); // the daily quest pop-up belongs to the hub
  if (workout && name !== 'workout') endWorkoutQuietly();
  if (name !== 'run') { ui.runResult = null; stopRunPolling(); stopWebRunPolling(); pocketOff(); if (!native.runActive() && !webRun.active()) ui.pendingRunDungeon = null; }
  if (name !== 'home') stopHubTimer();
  if (name !== 'chest') ui.lastLoot = null;
  if (name !== 'slash') stopSlash();
  // the Nutrition screens use the full width on laptops and tablets
  screen.classList.toggle('wide', ['food', 'recipes', 'recipe', 'proteins'].includes(name));
  if (name !== 'routine') { if (routineRun) { stopRoutineCamera(); routineRun = null; } ui.afterRoutine = null; }
  const view = {
    home: renderHub, train: renderTrain, workout: renderWorkout, board: renderBoard, profile: renderHero, hero: renderHero,
    settings: renderSettings, history: renderHistory, log: renderLog, rules: () => renderHelp('xp'), help: renderHelp, maxout: renderMaxOut, run: renderRun,
    quests: renderQuests, dungeons: renderDungeons, dungeon: renderDungeonBrief, class: renderClass, skills: renderSkills,
    gear: renderGear, shop: renderShop, chest: renderChest, achievements: renderAchievements, map: renderMap,
    trials: renderTrials, social: renderSocial,
    portal: renderPortal, food: renderFood, recipes: renderRecipes, recipe: renderRecipe, proteins: renderProteins, slash: renderSlash,
    routine: renderRoutine,
  }[name] || renderHub;
  view(arg);
  refreshChrome();
  if (name !== 'workout' && moved) window.scrollTo(0, 0);
}

// ---------- onboarding ----------
function renderOnboarding() {
  const step = ui.onboardStep;
  if (step === 1) {
    screen.innerHTML = `
      <section class="onboard">
        <div class="onboard-logo">${logo(88)}</div>
        <h1 class="big-title">Thrive 360</h1>
        <p class="lead">Train. Eat. Level Up</p>
        <ul class="feature-list">
          <li>${icons.train}<span>Your phone camera counts your reps. Video never leaves your phone.</span></li>
          <li>${icons.sword}<span>Every rep hits a monster. Clear dungeons, open chests and gear up your hero.</span></li>
          <li>${icons.map}<span>Runs and walks move you across a world map on a year-long journey.</span></li>
          <li>${icons.board}<span>Every checked rep earns XP and moves you up the leaderboard.</span></li>
        </ul>
        <button class="btn btn-primary btn-block" data-action="onboard-next">Get started</button>
      </section>`;
  } else if (step === 2) {
    screen.innerHTML = `
      <section class="onboard">
        <h1>Choose your name</h1>
        <p class="muted">This is how you appear on the leaderboard.</p>
        <div class="avatar-preview" id="avatar-preview">${avatar(ui.draftName || 'R', ui.draftColor, 84)}</div>
        <label class="field"><span>Display name</span>
          <input id="name-input" maxlength="20" autocomplete="off" autocapitalize="words" value="${esc(ui.draftName)}" placeholder="2 to 20 letters or numbers">
        </label>
        <div class="field"><span>Colour</span><div class="swatches">${COLORS.map((c) => `<button class="swatch ${c === ui.draftColor ? 'active' : ''}" style="background:${c}" data-action="pick-color" data-arg="${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
        <label class="check"><input type="checkbox" id="age-check" ${ui.ageOk ? 'checked' : ''}><span>I am 13 or older</span></label>
        <p class="error" id="name-error"></p>
        <button class="btn btn-primary btn-block" data-action="onboard-name">Continue</button>
      </section>`;
  } else if (step === 3) {
    const canSteps = stepsSupported();
    screen.innerHTML = `
      <section class="onboard">
        <div class="onboard-icon">${icons.shield}</div>
        <h1>Your privacy</h1>
        <ul class="feature-list">
          <li>${icons.train}<span>Camera video is processed on your phone and never uploaded or saved. Only rep counts are kept.</span></li>
          <li>${icons.steps}<span>${canSteps ? 'Thrive 360 reads your step count only, nothing else.' : 'Step counting works in the Android app on phones with a step sensor.'}</span></li>
          <li>${icons.board}<span>The leaderboard shows your display name, colour, level and rank only.</span></li>
        </ul>
        ${canSteps ? '<button class="btn btn-secondary btn-block" data-action="onboard-steps">Allow step counting</button>' : ''}
        <button class="btn btn-primary btn-block" data-action="onboard-class">Continue</button>
      </section>`;
  } else {
    screen.innerHTML = `
      <section class="onboard">
        <div class="steps-dots"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i></div>
        <h1>Choose your class</h1>
        <p class="muted">Your class gives a bonus in battles. All classes earn XP the same way, and you can change class once a week.</p>
        ${classCards(ui.onboardClass, 'onboard-pick-class')}
        <p class="error" id="class-error"></p>
        <button class="btn btn-primary btn-block" data-action="onboard-finish">Start training</button>
      </section>`;
  }
}

function classCards(picked, action) {
  return G.CLASS_IDS.map((id) => {
    const c = G.CLASSES[id];
    return `<button class="class-card ${picked === id ? 'picked' : ''}" data-action="${action}" data-arg="${id}" style="${picked === id ? `border-color:${c.color};box-shadow:0 0 22px ${c.color}44` : ''}">
      <div class="row-between"><h3 style="color:${c.color}">${c.name}</h3>${picked === id ? `<span class="chip chip-gold">${icons.check}Chosen</span>` : ''}</div>
      <div class="tiny muted">${esc(c.role)}</div>
      <div class="class-bars">${Object.entries(c.bars).map(([k, v]) => `<span>${k}</span><div class="bar"><div class="bar-fill" style="width:${v}%;background:${c.color}"></div></div>`).join('')}</div>
      <div class="class-skill"><b>${esc(c.skill)}:</b> ${esc(c.skillText)}</div>
    </button>`;
  }).join('');
}

function finishOnboarding() {
  if (!ui.onboardClass) {
    const err = document.getElementById('class-error');
    if (err) err.textContent = 'Pick a class to start. You can change it later.';
    return;
  }
  state.profile = { name: ui.draftName, color: ui.draftColor, createdAt: Date.now() };
  state.settings.seen3 = true;
  state.settings.seen32 = true;
  G.setClass(state.game, ui.onboardClass);
  state.game.welcomed = true;
  state.game.levelRewarded = level();
  G.addChest(state.game, 'bronze', 'Welcome chest');
  persist();
  location.hash = '#/home';
  render();
  syncSoon(500);
  toast(`Welcome, ${ui.draftName}. Your first daily quest is ready.`, 'good');
}

// ---------- home ----------
function stepsCard(d) {
  if (!native.available) {
    return `<section class="card steps-card muted-card"><div class="row">${icons.steps}<div><b>Steps</b><div class="small muted">Step counting works in the Android app.</div></div></div></section>`;
  }
  if (!native.hasStepSensor()) {
    return `<section class="card steps-card muted-card"><div class="row">${icons.steps}<div><b>Steps</b><div class="small muted">This phone has no step sensor, so steps are not counted.</div></div></div></section>`;
  }
  if (!state.steps.enabled) {
    return `<section class="card steps-card muted-card"><div class="row">${icons.steps}<div><b>Steps</b><div class="small muted">Step counting is off. Turn it on in Settings.</div></div></div></section>`;
  }
  if (native.stepPermission() !== 'granted') {
    return `<section class="card steps-card"><div class="row">${icons.steps}<div class="grow"><b>Count your steps</b><div class="small muted">Earn 1 XP per 100 steps, up to ${R.STEP_RULE.cap} XP a day.</div></div></div><button class="btn btn-secondary btn-block" data-action="steps-permission">Allow step counting</button></section>`;
  }
  return `<section class="card steps-card"><div class="row-between"><div class="row">${icons.steps}<div><b>${fmt(d.steps)} steps today</b><div class="small muted">${d.byKind.steps} / ${R.STEP_RULE.cap} XP from steps</div></div></div></div>${bar(d.byKind.steps / R.STEP_RULE.cap, 'gold')}<div class="tiny muted">Steps are counted while Thrive 360 is open. Open the app at least once a day.</div></section>`;
}

// iPhone Safari: Thrive 360 runs as a web app; suggest adding it to the Home Screen.
function iosInstallTip() {
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!ios || standalone || native.available || state.settings.iosTipDismissed) return '';
  let how;
  if (/CriOS/.test(ua)) {
    how = 'In Chrome, tap the Share button at the top right, next to the address bar, then Add to Home Screen.';
  } else if (/FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\//.test(ua)) {
    how = 'Tap your browser\'s Share button, then Add to Home Screen. If you can\'t find it, open this page in Safari or Chrome.';
  } else {
    how = 'In Safari, tap the Share button (on newer iPhones it is under the ... button), then Add to Home Screen.';
  }
  return `<section class="card notice"><p><b>Add Thrive 360 to your Home Screen.</b> ${how} It then opens full screen like an app.</p><button class="btn btn-ghost" data-action="dismiss-ios-tip">OK</button></section>`;
}

// ---------- hub ----------
let hubTimer = null;
function stopHubTimer() {
  if (hubTimer) clearInterval(hubTimer);
  hubTimer = null;
}

function untilMidnight() {
  const now = new Date();
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((end - now) / 1000));
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function gameContext() {
  return G.context(state, level(), today(), Math.max(state.bestStreak, currentStreak().streak));
}

function questRows(q) {
  return q.tasks.map((t) => {
    const done = t.done >= t.target;
    return `<div class="q-row ${done ? 'done' : ''}"><div><div class="row-between"><span>${t.label}</span><span class="muted num">${fmt(Math.min(t.done, t.target))} / ${fmt(t.target)}</span></div>${bar(t.done / t.target, done ? 'good thin' : 'thin')}</div><span class="q-xp">${done ? 'CLEAR' : `${fmt(t.target - t.done)} left`}</span></div>`;
  }).join('');
}

const QUEST_REWARD_TEXT = `+${R.QUEST_BONUS_XP} XP · ${G.QUEST_COINS} coins · Bronze chest`;

function suggestedDungeon() {
  const lvl = level();
  const open = G.DUNGEONS.filter((d) => G.dungeonUnlocked(d, lvl));
  return open.find((d) => !state.game.dungeons[d.id]) || open[open.length - 1] || G.DUNGEONS[0];
}

function keyIcons(left) {
  return `<span class="keys">${[0, 1, 2].map((i) => icons.key.replace('class="ico"', `class="ico ${i < left ? '' : 'used'}"`)).join('')}</span>`;
}

function renderHub() {
  settleGame();
  const g = state.game;
  const d = getDay(state, today());
  const lp = R.levelProgress(state.totals.xp);
  const rIdx = R.rankIndexForLevel(lp.level);
  const rank = R.RANKS[rIdx];
  const q = R.questProgress(d, rIdx);
  const streak = currentStreak();
  const al = alerts();
  const cls = G.CLASSES[g.classId];
  const title = G.titleName(state);
  const c = gameContext();
  const chList = G.chapters(c);
  const ch = chList.find((x) => !x.claimed);
  const chNo = ch ? chList.indexOf(ch) + 1 : 0;
  const dg = suggestedDungeon();
  const keys = G.keysLeft(g, today());
  const note = state.server.nameNote
    ? `<section class="card notice"><p>${esc(state.server.nameNote)}</p><button class="btn btn-ghost" data-action="dismiss-note">OK</button></section>` : '';
  const flagged = state.server.flagged
    ? `<section class="card notice bad"><p>Your account is hidden from leaderboards while it is reviewed. You can keep training; your XP is kept.</p></section>` : '';
  const runOn = native.available ? native.runActive() : webRun.active();
  const tile = (route, icon, label, dot = 0, extra = '') => `<button class="menu-tile ${extra}" data-action="go" data-arg="${route}">${icon}<span>${label}</span>${dot ? `<i class="dot">${dot}</i>` : ''}</button>`;
  const needed = new Set(q.tasks.filter((t) => t.done < t.target).map((t) => t.id));
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="portal" aria-label="Home screen">${icons.hex}</button><div class="brand">${logo(24)}<span>Thrive 360</span></div><div class="row topbar-right"><div id="sync-pill">${syncPill()}</div>${zoneSwitch('food')}</div></header>
    ${note}${flagged}${iosInstallTip()}
    ${runOn ? `<section class="card notice run-banner"><div class="row-between"><div class="row">${icons.run}<b>Run in progress</b></div><button class="btn btn-primary btn-small" data-action="go" data-arg="run">Open</button></div></section>` : ''}
    <section class="hud hero">
      <button class="hud-pic" data-action="go" data-arg="hero" aria-label="Your hero">${heroPic(64)}<span class="hud-lvl">${lp.level}</span></button>
      <div class="hud-info">
        <div class="hud-name"><span class="dsp">${esc(state.profile.name)}</span>${rankChip(lp.level)}</div>
        <div class="hud-sub">${cls ? `<span style="color:${cls.color}">${cls.name}</span>` : 'No class yet'}${title ? ` · ${esc(title)}` : ''} · Today ${d.xp} / ${R.DAILY_XP_CAP} XP</div>
        ${bar(lp.pct, 'xp')}
        <div class="hud-xp"><span class="muted">XP ${fmt(lp.into)} / ${fmt(lp.need)}</span><span class="gold-text">${fmt(lp.toNext)} to Lv ${lp.level + 1}</span></div>
      </div>
    </section>
    <div class="res-row">
      <button class="res res-coin" data-action="go" data-arg="shop">${icons.coin}<span class="res-val"><b>${fmt(g.coins)}</b><span>coins</span></span></button>
      <div class="res res-fire">${icons.fire}<span class="res-val"><b>${streak.streak}</b><span>day streak</span></span></div>
      <button class="res res-shield" data-action="go" data-arg="shop">${icons.shield}<span class="res-val"><b>${g.shields}</b><span>shields</span></span></button>
    </div>
    ${g.classId ? '' : `<button class="card feature gold" data-action="go" data-arg="class"><span class="feature-ic">${icons.sword}</span><span class="grow"><span class="chapter-no">New</span><h3>Choose your class</h3><span class="tiny muted">Striker, Runner or Guardian. It sets your battle bonus.</span></span></button>`}
    ${routineRow(d, q)}
    <section class="card quest ${d.questDone ? 'done' : ''}">
      <div class="row-between"><h2 style="margin:0">Daily quest</h2>${d.questDone ? '<span class="chip chip-good">Cleared</span>' : `<span class="timer">${icons.clock}<span id="hub-timer">${untilMidnight()}</span></span>`}</div>
      ${questRows(q)}
      <div class="q-foot"><span class="muted">${d.questDone ? 'Reward collected' : `${rank.name} quest · clear all for the bonus`}</span><b>${QUEST_REWARD_TEXT}</b></div>
    </section>
    ${ch ? `<button class="card feature gold" data-action="go" data-arg="quests"><span class="feature-ic">${icons.scroll}</span><span class="grow"><span class="chapter-no">Story · chapter ${chNo}${ch.complete ? ' · reward ready' : ''}</span><h3>${esc(ch.name)}</h3>${bar(ch.done / ch.stepsList.length, 'gold thin')}<span class="tiny muted">${ch.done} of ${ch.stepsList.length} steps done</span></span></button>` : ''}
    <button class="card feature red" data-action="go" data-arg="dungeon/${dg.id}">
      <span class="dg-mon">${dg.kind === 'run' ? `<span class="dg-ic" style="color:${dg.color}">${icons.run}</span>` : monsterSvg({ family: dg.family, color: dg.color, boss: true, size: 54 })}</span>
      <span class="grow"><span class="hd" style="color:#fb7185;font-size:11px">Dungeon · ${keys}/${G.KEYS_PER_DAY} keys</span><h3>${esc(dg.name)}</h3><span class="tiny muted">${esc(G.dungeonGoal(dg))}</span></span>
      <span class="btn btn-red btn-small">Enter</span>
    </button>
    <div class="menu-grid">
      ${tile('dungeons', icons.dungeon, 'Dungeons')}
      ${tile('map', icons.map, 'World map', al.zones)}
      ${tile('chest', icons.chest, 'Chests', al.chests)}
      ${tile('shop', icons.bag, 'Shop')}
      ${tile('gear', icons.gem, 'Gear')}
      ${tile('skills', icons.tree, 'Skills', al.skills)}
      ${tile('trials', icons.crown, 'Trials', al.trials)}
      ${tile('social', icons.users, 'Social', 0, 'soon')}
    </div>
    <div class="section-title"><h2>Train · skill bar</h2><a href="#/train" class="tiny">All training</a></div>
    <div class="skillbar">
      ${R.EXERCISE_IDS.map((id) => `<button class="skill-slot ${needed.has(id) ? 'hot' : ''}" data-action="start" data-arg="${id}" style="color:${{ pushup: '#ffc857', squat: '#22d3ee', situp: '#a78bfa', plank: '#34d399' }[id]}">${exerciseIcon(id)}<span style="color:var(--text)">${R.EXERCISES[id].single.replace(/^./, (x) => x.toUpperCase())}</span></button>`).join('')}
      <button class="skill-slot" data-action="go" data-arg="run" style="color:#fb923c">${icons.run}<span style="color:var(--text)">Run</span></button>
    </div>
    ${stepsCard(d)}`;
  stopHubTimer();
  hubTimer = setInterval(() => {
    if (currentRoute().name !== 'home') { stopHubTimer(); return; }
    if (getDay(state, today()) !== d && !ui.modal) { render(); return; } // a new day
    setText('hub-timer', untilMidnight());
  }, 1000);
  if (ui.showWelcome && !ui.modal) {
    ui.showWelcome = false;
    openModal(`
      <div class="levelup">
        <div class="lu-burst"></div>
        <div class="sys-head">${icons.info} System update</div>
        <div class="lu-label" style="font-size:30px">Thrive 360</div>
        <p class="small muted">Your training is now a game. Choose a class, raise your stats, clear dungeons, open chests and collect gear. Your XP, level and history are unchanged, and XP still comes only from real exercise.</p>
        <div class="lu-rewards"><div>${icons.coin}+100 coins</div><div>${icons.chest}Bronze chest</div></div>
        <button class="btn btn-primary btn-block" data-action="welcome-go">${g.classId ? 'Open the hub' : 'Choose your class'}</button>
      </div>`, 'welcome');
  } else if (ui.showWhatsNew && !ui.modal) {
    ui.showWhatsNew = false;
    openModal(`
      <div class="levelup">
        <div class="lu-burst"></div>
        <div class="sys-head">${icons.info} System update</div>
        <div class="lu-label" style="font-size:28px">RepRank is now Thrive 360</div>
        <ul class="plain-list small" style="text-align:left">
          <li>Monsters now have real health: stats, skills and your class make you hit harder.</li>
          <li>Skills have roles: Push for damage, Legs to cut boss healing, Core for critical hits, Cardio for the map.</li>
          <li>Monster drawings, a new hero avatar and over 60 pieces of gear.</li>
          <li>30 dungeons, the Endless Tower and a weekly boss. A 1,200 km world map and 12 story chapters: about a year of adventure.</li>
          <li>A Help section at the end of your profile explains everything.</li>
        </ul>
        <p class="tiny muted">Your XP, level, history, coins and gear are kept. Story and map progress follow the new, longer journey.</p>
        <button class="btn btn-primary btn-block" data-action="modal-close">Let's go</button>
      </div>`, 'welcome');
  } else if (ui.showRename && !ui.modal) {
    ui.showRename = false;
    openModal(`
      <div class="levelup">
        <div class="lu-burst"></div>
        <div class="sys-head">${icons.info} System update</div>
        <div class="onboard-logo" style="margin:4px auto 0">${logo(72)}</div>
        <div class="lu-label" style="font-size:28px">XPedition is now Thrive 360</div>
        <p class="small muted">Train. Eat. Level Up. Same game, same hero: your XP, level, coins, gear and history are all kept.</p>
        <ul class="plain-list small" style="text-align:left">
          <li>A new look for the home screen and a new app icon.</li>
          <li>More Tata 1mg proteins, more ingredients and 30 one-scoop recipes, sorted into what you can make now and what you are missing.</li>
          <li>Plate Slash has new, detailed food.</li>
        </ul>
        <button class="btn btn-primary btn-block" data-action="modal-close">Let's go</button>
      </div>`, 'welcome');
  } else if (g.questPopupDay !== today() && !d.questDone && !ui.modal) {
    g.questPopupDay = today();
    persist();
    openModal(`
      <div class="daily-pop">
        <div class="sys-head">${icons.info} System notice</div>
        <h1>Daily quest has arrived</h1>
        <p class="center muted small">${rank.name} training · resets at midnight</p>
        ${questRows(q)}
        <div class="q-foot"><span class="muted">Reward</span><b>${QUEST_REWARD_TEXT}</b></div>
        <p class="tiny muted center" style="margin:10px 0 0">Miss a day and your streak breaks, unless your weekly rest day or a streak shield covers it.</p>
        <button class="btn btn-primary btn-block" data-action="modal-close">Accept</button>
      </div>`, 'quest');
  }
}

// ---------- train ----------
function renderTrain() {
  const d = getDay(state, today());
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="home" aria-label="Back">${icons.back}</button><h1>Training grounds</h1><div id="sync-pill">${syncPill()}</div></header>
    <section class="card tip">${icons.sword}<p>Every set is a battle: each rep hits a monster, and every monster you defeat drops ${G.freeKillCoins(level())} coins (up to ${G.FREE_KILLS_PER_DAY} a day). Stats, skills and your class make your hits stronger. Put your phone on the floor about 1.5 to 2 metres away. Any honest rep counts, even a short one.</p></section>
    ${R.EXERCISE_IDS.map((id) => {
      const ex = R.EXERCISES[id];
      const earned = d.byKind[id];
      return `<section class="card exercise">
        <div class="ex-icon">${exerciseIcon(id)}</div>
        <div class="ex-body">
          <div class="row-between"><b>${ex.name}</b><span class="tiny muted">${ex.xpLabel}</span></div>
          ${bar(earned / ex.cap, earned >= ex.cap ? 'good' : 'gold')}
          <div class="tiny muted">${earned} / ${ex.cap} XP today${earned >= ex.cap ? '. Daily limit reached' : ''}</div>
        </div>
        <button class="btn btn-primary btn-small" data-action="start" data-arg="${id}">Start</button>
      </section>`;
    }).join('')}
    <section class="card exercise">
      <div class="ex-icon">${icons.run}</div>
      <div class="ex-body">
        <div class="row-between"><b>Run or walk</b><span class="tiny muted">GPS</span></div>
        ${bar(d.byKind.run / R.RUN_RULE.cap, d.byKind.run >= R.RUN_RULE.cap ? 'good' : 'gold')}
        <div class="tiny muted">${d.byKind.run} / ${R.RUN_RULE.cap} XP today. Run 10 XP per km, walk 5 XP per km</div>
      </div>
      <button class="btn btn-primary btn-small" data-action="go" data-arg="run">Start</button>
    </section>
    <p class="tiny muted center">Daily limit: ${R.DAILY_XP_CAP} XP across all activities. <a href="#/rules">How XP works</a></p>
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="log">${icons.plus} Add a workout to history (no XP)</button>`;
}

// ---------- workout ----------
const PLACEMENT_SVG = `<svg class="placement" viewBox="0 0 240 120" aria-hidden="true">
  <path d="M10 104 H230" stroke="#2a3047" stroke-width="2"/>
  <rect x="20" y="78" width="14" height="24" rx="3" fill="none" stroke="#22d3ee" stroke-width="2.5"/>
  <path d="M38 88 L150 72 M38 92 L150 104" stroke="#22d3ee" stroke-width="1.2" stroke-dasharray="4 4" opacity=".7"/>
  <circle cx="132" cy="66" r="7" fill="none" stroke="#eef1ff" stroke-width="2.5"/>
  <path d="M138 70 L214 86 M146 72 L146 96 M214 86 L216 100" stroke="#eef1ff" stroke-width="2.5" stroke-linecap="round"/>
  <text x="86" y="118" fill="#9aa3c0" font-size="11" text-anchor="middle">about 1.5 to 2 m away</text>
</svg>`;

function renderWorkout(kind) {
  if (!R.EXERCISES[kind]) { go('train'); return; }
  if (!workout || workout.kind !== kind) {
    stopCamera();
    workout = { kind, phase: 'setup', facing: (workout && workout.facing) || 'user' };
  }
  const ex = R.EXERCISES[kind];
  const w = workout;
  const dg = w.dungeon;
  if (w.phase === 'setup') {
    screen.innerHTML = `
      <section class="workout-setup">
        <header class="topbar"><button class="icon-btn" data-action="wk-exit" aria-label="Back">${icons.back}</button><h1>${dg ? esc(dg.name) : ex.name}</h1><span></span></header>
        ${warmPrompt(dg ? `dungeon/${dg.id}` : `workout/${kind}`)}
        ${dg ? `<section class="card red"><div class="feature"><span class="dg-mon">${monsterSvg({ family: dg.family, color: dg.color, boss: true, size: 54 })}</span><span class="grow"><span class="hd" style="color:#fb7185;font-size:11px">Boss: ${esc(dg.boss)}</span><h3>${esc(G.dungeonGoal(dg))}</h3><span class="tiny muted">The timer starts when the camera first sees you. Starting the camera uses 1 key.</span></span></div></section>` : ''}
        ${PLACEMENT_SVG}
        <ol class="steps-list">
          <li>Put your phone on the floor, leaning on something, about 1.5 to 2 metres away.</li>
          <li>${kind === 'squat' ? 'Stand facing the camera or side-on to it.' : kind === 'situp' ? 'Lie with your side or your feet towards the camera.' : 'Get down with your side or your head towards the camera.'} ${kind === 'squat' ? 'Your whole body should be in view.' : 'Your feet do not need to be in view.'}</li>
          <li>${kind === 'plank' ? 'Hold a plank, on your hands or forearms. Time counts while you hold it.' : kind === 'pushup' ? 'Knee and half push-ups count too. You hear a beep for every rep.' : 'Short reps count too. You hear a beep for every rep.'}</li>
        </ol>
        <div class="card tip small">${icons.shield}<p>Video stays on your phone. Only the ${ex.unit === 'seconds' ? 'time' : 'rep count'} is saved.</p></div>
        ${dg && G.keysLeft(state.game, today()) <= 0 && !w.keyUsed ? '<p class="error">No keys left today. Keys refill at midnight.</p>' : ''}
        <button class="btn btn-primary btn-block" data-action="wk-camera" ${dg && G.keysLeft(state.game, today()) <= 0 && !w.keyUsed ? 'disabled' : ''}>Start camera</button>
      </section>`;
    return;
  }
  if (w.phase === 'result') { renderWorkoutResult(); return; }
  if (w.phase === 'error') {
    screen.innerHTML = `
      <section class="workout-setup">
        <header class="topbar"><button class="icon-btn" data-action="wk-exit" aria-label="Back">${icons.back}</button><h1>${ex.name}</h1><span></span></header>
        <div class="card notice bad"><p>${esc(w.error)}</p></div>
        <button class="btn btn-primary btn-block" data-action="wk-camera">Try again</button>
        ${native.available ? '<button class="btn btn-secondary btn-block" data-action="app-settings">Open app settings</button>' : ''}
        <button class="btn btn-ghost btn-block" data-action="wk-exit">Back</button>
      </section>`;
    return;
  }
  // loading or live
  const b = w.battle;
  const en = b ? b.enemy : (dg ? G.bossEnemy(dg) : { ...G.freeEnemy(level()), hp: 1, maxHp: 1 });
  screen.innerHTML = `
    <section class="workout-live battle">
      <div class="wk-stage">
        <video id="wk-video" class="${w.facing === 'user' ? 'mirror' : ''}" playsinline muted autoplay></video>
        <canvas id="wk-canvas" class="${w.facing === 'user' ? 'mirror' : ''}"></canvas>
        <div class="wk-top">
          <button class="icon-btn glass" data-action="wk-finish" aria-label="Finish">${icons.close}</button>
          <div class="wk-title glass">${dg ? esc(dg.name) : ex.name}</div>
          <button class="icon-btn glass" data-action="wk-flip" aria-label="Switch camera">${icons.flip}</button>
        </div>
        <div class="bt-enemy glass ${en.boss ? 'is-boss' : ''}">
          <div class="bt-mon" id="bt-mon">${monsterSvg({ family: en.family, color: en.color, boss: en.boss, size: en.boss ? 74 : 64 })}</div>
          <div class="bt-enemy-info">
            <div class="bt-enemy-row"><span class="bt-enemy-name" id="bt-name">${esc(en.name)}</span><span class="bt-lvl" id="bt-lvl">Lv ${en.level || 1}</span></div>
            <div class="bar red"><div class="bar-fill" id="bt-hpbar" style="width:${pct(en.hp / en.maxHp)}"></div></div>
            <div class="bt-enemy-row"><span class="bt-hp" id="bt-hp">${fmt(en.hp)} / ${fmt(en.maxHp)}</span><span class="bt-heal" id="bt-heal"></span></div>
          </div>
        </div>
        <div class="bt-side">
          ${dg ? `<div class="bt-timer glass" id="bt-timer">${formatDuration(dg.limitSec * 1000)}</div>` : ''}
          <div class="bt-combo glass"><b id="bt-combo">0</b><span>combo</span></div>
          <div class="bt-power glass" id="bt-power"><span>Power</span><div class="bar"><div class="bar-fill" id="bt-powerbar" style="width:0%"></div></div></div>
        </div>
        <div class="bt-pops" id="bt-pops"></div>
        <div class="wk-counter glass bt"><div id="wk-amount" class="wk-amount">0</div><div class="wk-unit">${ex.unit}</div></div>
        <div id="wk-status" class="wk-status glass">${w.phase === 'loading' ? 'Loading body tracker' : 'Looking for you'}</div>
        <div id="wk-hint" class="wk-hint glass">${w.phase === 'loading' ? 'This takes a few seconds the first time.' : ''}</div>
      </div>
      <div class="wk-bottom">
        <div class="wk-meta"><span id="wk-timer">0:00</span><span id="wk-kills" class="muted">${dg ? '' : '0 defeated'}</span><span id="wk-xp" class="gold-text">+0 XP</span></div>
        <button class="btn btn-primary btn-block" data-action="wk-finish">Finish set</button>
      </div>
    </section>`;
}

function newBattle(w) {
  const lvl = level();
  const perRep = G.damagePerRep(state, lvl, w.kind);
  const p = G.proficiency(state, lvl);
  w.monsterN = 0;
  w.monsterSeed = Date.now() % 100000;
  const enemy = w.dungeon ? G.bossEnemy(w.dungeon) : G.freeEnemy(lvl, 0, w.monsterSeed);
  const heal = w.dungeon && w.dungeon.heal ? { type: w.dungeon.heal, factor: p.healFactor } : null;
  return new G.Battle({ kind: w.kind, perRep, enemy, crit: p.crit, heal });
}

function setMonster(en) {
  const box = document.getElementById('bt-mon');
  if (box) box.innerHTML = monsterSvg({ family: en.family, color: en.color, boss: en.boss, size: en.boss ? 74 : 64 });
  setText('bt-name', en.name);
  setText('bt-lvl', `Lv ${en.level || 1}`);
}

function monsterFx(cls, ms = 380) {
  const box = document.getElementById('bt-mon');
  if (!box) return;
  box.classList.remove(cls);
  void box.offsetWidth; // restart the animation
  box.classList.add(cls);
  clearTimeout(box[`_${cls}`]);
  box[`_${cls}`] = setTimeout(() => box.classList.remove(cls), ms);
}

function popDamage(text, kind) {
  const box = document.getElementById('bt-pops');
  if (!box) return;
  while (box.children.length > 5) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = `pop ${kind}`;
  el.textContent = text;
  el.style.left = `${38 + Math.random() * 24}%`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function showHits(w, hits) {
  for (const h of hits) {
    popDamage(h.kind === 'power' ? `POWER ${fmt(h.dmg)}` : h.kind === 'crit' ? `CRIT ${fmt(h.dmg)}` : fmt(h.dmg), h.kind);
    monsterFx('mon-hit');
    if (h.defeated) {
      popDamage(w.dungeon ? 'BOSS DEFEATED' : 'DEFEATED', 'kill');
      vibrate(80);
      beep(1200, 120);
      monsterFx('mon-dead', 900);
      if (!w.dungeon) {
        w.monsterN++;
        const next = G.freeEnemy(level(), w.monsterN, w.monsterSeed);
        setTimeout(() => {
          if (!workout || workout !== w || !w.battle) return;
          w.battle.respawn(next);
          setMonster(next);
          updateBattleHud(w, 0);
        }, 700);
      }
    }
  }
}

function updateBattleHud(w, amount) {
  const b = w.battle;
  if (!b) return;
  const dg = w.dungeon;
  setText('bt-hp', `${fmt(b.enemy.hp)} / ${fmt(b.enemy.maxHp)}`);
  const hpb = document.getElementById('bt-hpbar');
  if (hpb) hpb.style.width = pct(b.enemy.hp / b.enemy.maxHp);
  if (dg) {
    const left = w.dgStart == null ? dg.limitSec * 1000 : Math.max(0, dg.limitSec * 1000 - (performance.now() - w.dgStart));
    setText('bt-timer', formatDuration(left));
    const t = document.getElementById('bt-timer');
    if (t) t.classList.toggle('low', left < 20000);
  } else {
    setText('wk-kills', `${b.kills} defeated`);
  }
  setText('bt-combo', String(b.combo));
  const pb = document.getElementById('bt-powerbar');
  if (pb) pb.style.width = `${b.power}%`;
  const pw = document.getElementById('bt-power');
  if (pw) pw.classList.toggle('full', b.power >= 100);
}

function cameraErrorText(e) {
  const name = e && e.name;
  if (name === 'NoKeys') return 'No dungeon keys left today. Keys refill at midnight.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Thrive 360 needs the camera to count your reps. Allow camera access and try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.';
  return 'The body tracker could not start. Check your internet connection the first time you use it, then try again.';
}

function stopCamera() {
  if (!workout) return;
  if (workout.raf) cancelAnimationFrame(workout.raf);
  workout.raf = 0;
  if (workout.stream) workout.stream.getTracks().forEach((t) => t.stop());
  workout.stream = null;
}

async function startCamera() {
  const w = workout;
  if (!w) return;
  stopCamera();
  w.phase = 'loading';
  w.counter = new RepCounter(w.kind);
  w.lastDetect = 0;
  w.liveStart = null;
  renderWorkout(w.kind);
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'NotFoundError' });
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: w.facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (workout !== w) { stream.getTracks().forEach((t) => t.stop()); return; }
    w.stream = stream;
    const video = document.getElementById('wk-video');
    video.srcObject = stream;
    await video.play().catch(() => {});
    w.engine = await getPoseEngine();
    if (workout !== w || !w.stream) return;
    if (w.dungeon && !w.keyUsed) {
      if (!G.useKey(state.game, today())) throw Object.assign(new Error('no keys'), { name: 'NoKeys' });
      w.keyUsed = true;
      persist();
    }
    w.phase = 'live';
    w.liveStart = performance.now();
    w.counter = new RepCounter(w.kind);
    w.battle = newBattle(w);
    w.dgStart = null;
    w.lastTick = null;
    updateBattleHud(w, 0);
    setText('wk-status', 'Looking for you');
    setText('wk-hint', w.kind === 'squat' ? 'Get your whole body in view' : 'Get into view of the camera');
    loop();
  } catch (e) {
    console.warn(e);
    stopCamera();
    if (workout !== w) return;
    w.phase = 'error';
    w.error = cameraErrorText(e);
    renderWorkout(w.kind);
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el && el.textContent !== text) el.textContent = text;
}

function loop() {
  const w = workout;
  if (!w || w.phase !== 'live') return;
  w.raf = requestAnimationFrame(loop);
  const video = document.getElementById('wk-video');
  if (!video || video.readyState < 2) return;
  const now = performance.now();
  if (now - w.lastDetect < 55) return;
  w.lastDetect = now;
  let lm = null;
  try { lm = w.engine.detect(video, now); } catch (e) { console.warn(e); }
  const snap = w.counter.update(lm, now, (video.videoWidth || 4) / (video.videoHeight || 3));
  drawPose(lm, video, snap.tracking);
  if (snap.event === 'rep') { vibrate(40); beep(); }
  else if (snap.event === 'bad') { vibrate(150); beep(220, 160); }
  if (w.battle) {
    if (w.dungeon && w.dgStart == null && snap.tracking) w.dgStart = now; // the dungeon clock starts when you are seen
    if (w.kind === 'plank') {
      const dt = w.lastTick == null ? 0 : now - w.lastTick;
      w.lastTick = now;
      showHits(w, w.battle.tick(dt, snap.phase === 'holding'));
    } else if (snap.event === 'rep') {
      showHits(w, [w.battle.hit(now)]);
    }
    if (w.dungeon && w.dgStart != null) {
      const healed = w.battle.update(now);
      if (healed > 0) {
        monsterFx('mon-heal', 700);
        popDamage(`+${fmt(healed)}`, 'heal');
        setText('bt-heal', 'Healing!');
        clearTimeout(w.healTxt);
        w.healTxt = setTimeout(() => setText('bt-heal', ''), 1500);
      }
    }
    updateBattleHud(w, snap.amount);
    if (w.dungeon) {
      if (w.battle.enemy.hp <= 0) { if (!w.bossDownAt) w.bossDownAt = now; if (now - w.bossDownAt > 900) { finishWorkout(); return; } }
      else if (w.dgStart != null && now - w.dgStart > w.dungeon.limitSec * 1000) { finishWorkout(); return; }
    }
  }
  const elapsed = Math.floor((now - w.liveStart) / 1000);
  setText('wk-amount', String(snap.amount));
  setText('wk-status', snap.tracking ? (w.kind === 'plank' ? (snap.phase === 'holding' ? 'Holding' : 'Paused') : 'Tracking') : 'Looking for you');
  setText('wk-hint', snap.hint);
  setText('wk-timer', `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`);
  setText('wk-xp', `+${R.rawXp(w.kind, snap.amount)} XP`);
  const status = document.getElementById('wk-status');
  if (status) status.classList.toggle('ok', !!snap.tracking);
}

function drawPose(lm, video, ok) {
  const canvas = document.getElementById('wk-canvas');
  if (!canvas) return;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!lm) return;
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(cw / vw, ch / vh);
  const dx = (cw - vw * scale) / 2;
  const dy = (ch - vh * scale) / 2;
  const P = (i) => ({ x: dx + lm[i].x * vw * scale, y: dy + lm[i].y * vh * scale, v: lm[i].visibility == null ? 1 : lm[i].visibility });
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = ok ? 'rgba(34,211,238,0.9)' : 'rgba(154,163,192,0.6)';
  for (const [a, b] of POSE_CONNECTIONS) {
    const pa = P(a);
    const pb = P(b);
    if (pa.v < 0.4 || pb.v < 0.4) continue;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }
  ctx.fillStyle = ok ? '#ffc857' : '#9aa3c0';
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = P(i);
    if (p.v < 0.4) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function finishWorkout() {
  const w = workout;
  if (!w) return;
  if (w.phase !== 'live') { exitWorkout(); return; }
  stopCamera();
  const s = w.counter.summary();
  if (s.amount <= 0) {
    w.phase = 'result';
    w.result = { empty: true };
    renderWorkout(w.kind);
    return;
  }
  const res = recordSet(w.kind, s.amount, s.durationMs, s.confidence);
  w.phase = 'result';
  w.result = { ...res, summary: s, battle: battleOutcome(w, res, s) };
  renderWorkout(w.kind);
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
  else if (res.quest) questToast(res.quest);
  settleGame({ quiet: res.levelAfter > res.levelBefore });
}

// Coins, dungeon clears and records from a finished set. Only sets that count (earned XP or hit the daily limit) pay.
function battleOutcome(w, res, s) {
  const b = w.battle;
  if (!b) return null;
  const g = state.game;
  const counted = !res.act.reason || res.act.reason === 'capped';
  g.records.maxCombo = Math.max(g.records.maxCombo || 0, b.maxCombo);
  const out = { maxCombo: b.maxCombo, damage: b.damage, kills: b.kills, coins: 0, counted };
  if (w.dungeon) {
    const d = w.dungeon;
    const elapsed = w.bossDownAt && w.dgStart != null ? w.bossDownAt - w.dgStart : (w.dgStart == null ? s.durationMs : performance.now() - w.dgStart);
    out.dungeon = d;
    out.elapsedMs = elapsed;
    out.hpLeft = b.enemy.hp;
    out.won = counted && G.dungeonWon(d, b.enemy.hp, elapsed);
    if (out.won) {
      const r = d.tower ? G.recordTowerClear(g, d.floor) : d.weekly ? G.recordWeeklyClear(g, d) : G.recordClear(g, d, elapsed);
      if (r) { out.coins = r.coins; out.chest = r.chest; out.first = r.first; }
    }
  } else if (counted) {
    out.coins = G.payKills(g, today(), b.kills, level());
  }
  persist();
  return out;
}

function renderWorkoutResult() {
  const w = workout;
  const ex = R.EXERCISES[w.kind];
  const r = w.result || {};
  if (r.empty && w.dungeon) {
    screen.innerHTML = `
      <section class="workout-result">
        <div class="result-banner lose">Defeated</div>
        <h1 style="margin-top:12px">No ${ex.unit} counted</h1>
        <p class="muted">The time ran out before the camera counted any ${ex.unit}. ${w.kind === 'plank' ? 'Keep your shoulders and arms in view.' : `Make sure ${w.kind === 'squat' ? 'your whole body is' : 'your shoulders are'} in view and move up and down clearly.`}</p>
        <button class="btn btn-primary btn-block" data-action="go" data-arg="dungeons">Back to dungeons</button>
        <button class="btn btn-ghost btn-block" data-action="wk-exit">Done</button>
      </section>`;
    return;
  }
  if (r.empty) {
    screen.innerHTML = `
      <section class="workout-result">
        <div class="result-icon">${exerciseIcon(w.kind)}</div>
        <h1>No ${ex.unit} counted</h1>
        <p class="muted">${w.kind === 'plank' ? 'Make sure your shoulders and arms are in view and hold the plank.' : `Make sure ${w.kind === 'squat' ? 'your whole body is' : 'your shoulders are'} in view, and move up and down clearly.`} The lines on your body stay coloured while Thrive 360 can follow you, and turn grey when it cannot.</p>
        <button class="btn btn-primary btn-block" data-action="wk-camera">Try again</button>
        <button class="btn btn-ghost btn-block" data-action="wk-exit">Done</button>
      </section>`;
    return;
  }
  const a = r.act;
  const amountText = w.kind === 'plank' ? `${a.amount} seconds` : `${a.amount} ${a.amount === 1 ? ex.single : ex.name.toLowerCase()}`;
  const reason = a.reason ? `<div class="card notice ${a.reason === 'capped' ? '' : 'bad'}"><p>${esc(R.REASON_TEXT[a.reason] || '')}</p></div>` : '';
  const d = getDay(state, today());
  const bt = r.battle;
  const dg = bt && bt.dungeon;
  let banner = '';
  let loot = '';
  if (dg) {
    banner = bt.won ? `<div class="result-banner win">${dg.tower ? `Floor ${dg.floor} cleared` : dg.weekly ? 'Weekly boss down' : 'Dungeon cleared'}</div>` : '<div class="result-banner lose">Defeated</div>';
    loot = bt.won
      ? `<div class="loot-line">${rewardChips({ coins: bt.coins, chest: bt.chest })}${bt.first ? '<span class="chip chip-cyan">First clear</span>' : ''}</div>`
      : `<p class="small muted">${bt.counted ? `${esc(dg.boss)} had ${fmt(bt.hpLeft)} health left when the time ran out.` : 'This set did not count, so the dungeon was not cleared.'} Your XP still counts. Try again with another key.</p>`;
  } else if (bt) {
    banner = '<div class="result-banner win" style="font-size:26px">Battle over</div>';
    loot = `<div class="loot-line">${bt.kills ? `<span class="chip chip-red">${icons.skull}${bt.kills} defeated</span>` : ''}${bt.coins ? rewardChips({ coins: bt.coins }) : ''}<span class="chip chip-gold">${icons.bolt}Best combo ${bt.maxCombo}</span></div>${bt.kills && !bt.coins && bt.counted ? '<p class="tiny muted">Today\'s coins from monsters are used up. Dungeons and quests still pay.</p>' : ''}`;
  }
  screen.innerHTML = `
    <section class="workout-result">
      ${banner || `<div class="result-icon">${exerciseIcon(w.kind)}</div>`}
      <div class="result-amount">${esc(amountText)}</div>
      <div class="result-xp ${a.xp ? 'gold-text' : 'muted'}">+${a.xp} XP</div>
      ${loot}
      ${reason}
      <div class="card result-stats">
        <div><span class="muted small">Time</span><b>${dg ? formatDuration(bt.elapsedMs) : `${Math.round(r.summary.durationMs / 1000)} s`}</b></div>
        <div><span class="muted small">Today</span><b>${d.xp} / ${R.DAILY_XP_CAP} XP</b></div>
        <div><span class="muted small">Level</span><b>${level()}</b></div>
      </div>
      ${dg ? `${bt.won && state.game.pending.length ? '<button class="btn btn-gold btn-block" data-action="go" data-arg="chest">Open chest</button>' : ''}${dg.tower && bt.won && G.keysLeft(state.game, today()) > 0 ? '<button class="btn btn-red btn-block" data-action="go" data-arg="dungeon/tower">Next floor</button>' : ''}<button class="btn btn-primary btn-block" data-action="go" data-arg="dungeons">Back to dungeons</button>` : '<button class="btn btn-primary btn-block" data-action="wk-camera">Another set</button>'}
      <button class="btn btn-ghost btn-block" data-action="wk-exit">Done</button>
    </section>`;
}

function exitWorkout() {
  stopCamera();
  const dg = workout && workout.dungeon;
  workout = null;
  go(dg ? 'dungeons' : 'train');
}

function endWorkoutQuietly() {
  const w = workout;
  if (!w) return;
  if (w.phase === 'live') {
    stopCamera();
    const s = w.counter.summary();
    if (s.amount > 0) {
      const res = recordSet(w.kind, s.amount, s.durationMs, s.confidence);
      const bt = battleOutcome(w, res, s);
      toast(`Set saved: +${res.act.xp} XP${bt && bt.coins ? `, +${bt.coins} coins` : ''}`);
    }
  } else {
    stopCamera();
  }
  workout = null;
}

function showLevelUp(from, to) {
  const rFrom = R.rankForLevel(from);
  const rTo = R.rankForLevel(to);
  G.grantLevelRewards(state.game, to);
  persist();
  const levels = [];
  for (let l = from + 1; l <= to; l++) levels.push(G.levelReward(l));
  const coins = levels.reduce((t, r) => t + r.coins, 0);
  const chests = levels.map((r) => r.chest);
  const best = chests.includes('gold') ? 'gold' : chests.includes('silver') ? 'silver' : 'bronze';
  const skillPts = levels.filter((r) => r.skillPoint).length;
  vibrate(250);
  beep(660, 120);
  setTimeout(() => beep(990, 160), 140);
  openModal(`
    <div class="levelup">
      <div class="lu-burst"></div>
      <div class="sys-head">${icons.info} System</div>
      <div class="lu-label">LEVEL UP</div>
      ${hexBadge(to, rTo.color, 116, 'lu-badge')}
      <div class="lu-level">Level ${to}</div>
      ${rTo.name !== rFrom.name ? `<div class="lu-rank">New rank: <b style="color:${rTo.color}">${rTo.name}</b></div><div class="tiny muted">Your daily quest just got harder.${G.TRIALS.some((t) => t.rank === rTo.name) ? ` The ${rTo.name} trial is open.` : ''}</div>` : `<div class="tiny muted">${fmt(R.levelProgress(state.totals.xp).toNext)} XP to level ${to + 1}</div>`}
      <div class="lu-rewards">
        <div>${icons.coin}+${fmt(coins)} coins</div>
        <div>${icons.chest}${chests.length > 1 ? `${chests.length} chests` : G.CHESTS[best].name}</div>
        <div>${icons.stats}+${levels.length * 3} stat points</div>
        <div>${icons.tree}${skillPts ? `+${skillPts} skill point${skillPts > 1 ? 's' : ''}` : 'Skill point next level'}</div>
      </div>
      <button class="btn btn-primary btn-block" data-action="modal-close">Keep going</button>
      <button class="btn btn-ghost btn-block" data-action="lu-hero">Spend points</button>
    </div>`, 'levelup');
}

// ---------- runs and walks (GPS) ----------
function runDungeonCard(live) {
  const ad = live ? state.game.activeRunDungeon : (ui.pendingRunDungeon ? { id: ui.pendingRunDungeon } : null);
  const d = ad && G.dungeonById(ad.id);
  if (!d) return '';
  return `<section class="card red run-dungeon"><div class="feature"><span class="feature-ic">${icons.skull}</span><span class="grow"><span class="hd" style="color:#fb7185;font-size:11px">Dungeon run${live ? ' · under way' : ' · starting uses 1 key'}</span><h3>${esc(d.name)}</h3><span class="tiny muted">${esc(G.dungeonGoal(d))}. Moving time counts, and the run must count (steps that match the distance).</span></span></div></section>`;
}

// Called once a run has really started: a dungeon run uses its key now.
function runStarted() {
  const id = ui.pendingRunDungeon;
  ui.pendingRunDungeon = null;
  state.game.activeRunDungeon = null;
  if (id && G.dungeonById(id) && G.useKey(state.game, today())) state.game.activeRunDungeon = { id, startedAt: Date.now() };
  persist();
}

// After a run is saved: dungeon clear, map zones, achievements.
function runOutcome(res) {
  const g = state.game;
  const ad = g.activeRunDungeon;
  g.activeRunDungeon = null;
  const d = ad && G.dungeonById(ad.id);
  if (d) {
    const counted = !res.act.reason || res.act.reason === 'capped';
    const won = G.runDungeonWon(d, res.summary, counted);
    res.dungeon = { d, won };
    if (won) Object.assign(res.dungeon, G.recordClear(g, d, res.summary.movingMs));
  }
  persist();
}
function gpsStatus(lastFix) {
  if (!lastFix || Date.now() - lastFix.t > 15000) return { text: 'Waiting for GPS', cls: '' };
  if (lastFix.acc != null && lastFix.acc > 15) return { text: `GPS weak (${Math.round(lastFix.acc)} m)`, cls: 'warn' };
  return { text: 'GPS good', cls: 'ok' };
}

function stopRunPolling() {
  if (runTimer) clearInterval(runTimer);
  runTimer = null;
}

function fetchRunData() {
  if (!runView) runView = { startedAt: Date.now(), points: [], steps: [], fromP: 0, fromS: 0 };
  const data = native.runData(runView.fromP, runView.fromS);
  if (!data) return null;
  if (data.startedAt) runView.startedAt = data.startedAt;
  (data.points || []).forEach((p) => runView.points.push({ t: p[0], lat: p[1], lon: p[2], acc: p[3] }));
  (data.steps || []).forEach((x) => runView.steps.push({ t: x[0], count: x[1] }));
  runView.fromP += (data.points || []).length;
  runView.fromS += (data.steps || []).length;
  return data;
}

function pollRun() {
  if (currentRoute().name !== 'run' || document.hidden || !runView) return;
  fetchRunData();
  const s = analyzeTrack(runView.points, runView.steps);
  setText('run-km', formatKm(s.distanceM));
  setText('run-time', formatDuration(Date.now() - runView.startedAt));
  setText('run-pace', formatPace(s.distanceM, s.movingMs));
  setText('run-steps', fmt(s.steps));
  setText('run-mode', s.distanceM < 20 ? 'Starting' : s.mode === 'run' ? 'Running' : 'Walking');
  const g = gpsStatus(s.lastFix);
  const el = document.getElementById('run-gps');
  if (el) { el.textContent = g.text; el.className = `pill ${g.cls === 'ok' ? 'pill-good' : g.cls === 'warn' ? 'pill-warn' : ''}`; }
}

function renderRun() {
  if (!native.available) { renderWebRun(); return; }
  const back = `<button class="icon-btn" data-action="go" data-arg="${native.runActive() ? 'home' : 'train'}" aria-label="Back">${icons.back}</button>`;
  if (!native.available || !native.hasGps()) {
    screen.innerHTML = `
      <header class="topbar">${back}<h1>Run or walk</h1><span></span></header>
      <section class="card notice"><p>Run and walk tracking works in the Android app, on phones with GPS.</p></section>`;
    return;
  }
  if (ui.runResult) { renderRunResult(); return; }
  if (native.runActive()) {
    screen.innerHTML = `
      <header class="topbar">${back}<h1>Run or walk</h1><span id="run-gps" class="pill">Waiting for GPS</span></header>
      <section class="card run-live">
        <div class="run-mode-row"><span id="run-mode" class="chip chip-gold">Starting</span></div>
        <div class="run-km" id="run-km">0.00</div>
        <div class="muted center">kilometres</div>
        <div class="run-grid">
          <div><span class="muted small">Time</span><b id="run-time">0:00</b></div>
          <div><span class="muted small">Pace /km</span><b id="run-pace">-</b></div>
          <div><span class="muted small">Steps</span><b id="run-steps">0</b></div>
        </div>
      </section>
      ${runDungeonCard(true)}
      <section class="card tip">${icons.shield}<p>You can lock your phone or use other apps. Tracking continues until you press Finish.</p></section>
      <button class="btn btn-primary btn-block" data-action="run-finish">Finish</button>`;
    fetchRunData();
    pollRun();
    if (!runTimer) runTimer = setInterval(pollRun, 1000);
    return;
  }
  const noSteps = !native.hasStepSensor();
  const d = getDay(state, today());
  screen.innerHTML = `
    <header class="topbar">${back}<h1>Run or walk</h1><span></span></header>
    <section class="card">
      <div class="row">${icons.gps}<b>GPS tracking</b></div>
      <ul class="plain-list small" style="margin-top:10px">
        <li>Running (faster than ${R.RUN_RULE.runMinKmh} km/h on average) earns 10 XP per km. Walking earns 5 XP per km.</li>
        <li>Up to ${R.RUN_RULE.cap} XP a day from runs and walks. Today: ${d.byKind.run} XP.</li>
        <li>Keep your phone with you. You can lock the screen; a notification shows while tracking.</li>
        <li>Cycling, or travel by car, bus or train, earns nothing: your steps must match the distance.</li>
        <li>Your route stays on your phone. Only distance, time and steps are sent to the leaderboard.</li>
      </ul>
    </section>
    ${noSteps ? `<section class="card notice bad"><p>${esc(R.REASON_TEXT.no_step_sensor)}</p></section>` : ''}
    ${runDungeonCard(false)}
    <button class="btn btn-primary btn-block" data-action="run-start">${icons.run} ${ui.pendingRunDungeon ? 'Start dungeon run' : 'Start'}</button>`;
}

async function startRunFlow() {
  if (native.runPermission() !== 'granted') {
    const res = await native.requestRunPermission();
    if (res !== 'granted') {
      openModal(`<div class="confirm"><h2>Location needed</h2><p class="muted small">Thrive 360 needs your location to measure runs and walks. Allow location for Thrive 360 in Android settings.</p><button class="btn btn-primary btn-block" data-action="app-settings">Open app settings</button><button class="btn btn-ghost btn-block" data-action="modal-close">Not now</button></div>`);
      return;
    }
  }
  if (!native.startRun()) { toast('Could not start GPS tracking. Check that location is switched on.', 'bad'); return; }
  runStarted();
  runView = { startedAt: Date.now(), points: [], steps: [], fromP: 0, fromS: 0 };
  vibrate(60);
  renderRun();
}

function finishRun() {
  native.stopRun();
  fetchRunData();
  const summary = analyzeTrack(runView ? runView.points : [], runView ? runView.steps : []);
  stopRunPolling();
  const res = recordRun(summary);
  runOutcome(res);
  native.clearRun();
  runView = null;
  ui.runResult = res;
  renderRun();
  refreshChrome();
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
  settleGame({ quiet: res.levelAfter > res.levelBefore });
}

function renderRunResult() {
  const r = ui.runResult;
  const a = r.act;
  const s = r.summary;
  const label = s.mode === 'run' ? 'run' : 'walk';
  const reason = a.reason ? `<div class="card notice ${a.reason === 'capped' ? '' : 'bad'}"><p>${esc(R.REASON_TEXT[a.reason] || '')}</p></div>` : '';
  const dg = r.dungeon;
  const map = G.mapProgress(state);
  screen.innerHTML = `
    <section class="workout-result">
      ${dg ? `<div class="result-banner ${dg.won ? 'win' : 'lose'}">${dg.won ? 'Dungeon cleared' : 'Not cleared'}</div>` : `<div class="result-icon">${icons.run}</div>`}
      <div class="result-amount">${formatKm(s.distanceM)} km ${label}</div>
      <div class="result-xp ${a.xp ? 'gold-text' : 'muted'}">+${a.xp} XP</div>
      ${dg && dg.won ? `<div class="loot-line">${rewardChips({ coins: dg.coins, chest: dg.chest })}${dg.first ? '<span class="chip chip-cyan">First clear</span>' : ''}</div>` : ''}
      ${dg && !dg.won ? `<p class="small muted">${esc(dg.d.name)}: ${esc(G.dungeonGoal(dg.d))}. Your XP still counts.</p>` : ''}
      ${reason}
      <p class="small muted center">${icons.map.replace('class="ico"', 'class="ico" style="width:16px;height:16px;vertical-align:-3px;color:var(--accent-2)"')} World map: ${map.km.toFixed(1)} km travelled${map.next ? `, ${Math.max(0, map.next.need - map.km).toFixed(1)} km to ${esc(map.next.name)}` : ''}${map.claimable.length ? '. A zone reward is waiting.' : ''}</p>
      ${r.missed && r.missed.count ? `<p class="small muted center">Paused ${r.missed.count === 1 ? 'once' : `${r.missed.count} times`}: ${formatDuration(r.missed.ms)} was not counted.</p>` : ''}
      <div class="card result-stats">
        <div><span class="muted small">Moving time</span><b>${formatDuration(s.movingMs)}</b></div>
        <div><span class="muted small">Pace /km</span><b>${formatPace(s.distanceM, s.movingMs)}</b></div>
        <div><span class="muted small">Steps</span><b>${fmt(s.steps)}</b></div>
      </div>
      <button class="btn btn-primary btn-block" data-action="run-done">Done</button>
    </section>`;
}

// ---------- runs and walks in the web version (iPhone) ----------
// GPS and the motion sensor only work while the page is open, so the screen is kept awake and any time the
// page was not running is reported as paused and earns nothing. The Android app never uses this path.
function stopWebRunPolling() {
  if (webRunTimer) clearInterval(webRunTimer);
  webRunTimer = null;
}

function webRunStepsOk(d) {
  return !!d && d.motion === 'granted' && d.motionSeen;
}

function renderWebRun() {
  const active = webRun.active();
  const back = `<button class="icon-btn" data-action="go" data-arg="${active ? 'home' : 'train'}" aria-label="Back">${icons.back}</button>`;
  if (ui.runResult) { renderRunResult(); return; }
  if (!webRun.supported()) {
    screen.innerHTML = `
      <header class="topbar">${back}<h1>Run or walk</h1><span></span></header>
      <section class="card notice"><p>This browser cannot share your location. Open Thrive 360 in Safari or Chrome to track runs and walks.</p></section>`;
    return;
  }
  if (active) {
    const live = webRun.running();
    screen.innerHTML = `
      <header class="topbar">${back}<h1>Run or walk</h1><span id="run-gps" class="pill ${live ? '' : 'pill-warn'}">${live ? 'Waiting for GPS' : 'Paused'}</span></header>
      ${live ? '' : `<section class="card notice"><p><b>Tracking is paused.</b> Thrive 360 was closed while you were tracking. Tap Resume to carry on. The time it was closed does not count.</p><button class="btn btn-primary btn-block" data-action="webrun-resume">Resume</button></section>`}
      <section class="card run-live">
        <div class="run-mode-row"><span id="run-mode" class="chip chip-gold">Starting</span></div>
        <div class="run-km" id="run-km">0.00</div>
        <div class="muted center">kilometres</div>
        <div class="run-grid">
          <div><span class="muted small">Time</span><b id="run-time">0:00</b></div>
          <div><span class="muted small">Pace /km</span><b id="run-pace">-</b></div>
          <div><span class="muted small">Steps</span><b id="run-steps">0</b></div>
        </div>
      </section>
      ${runDungeonCard(true)}
      <section class="card notice bad" id="run-warn" hidden><p id="run-warn-text"></p></section>
      <section class="card notice" id="run-missed" hidden><p id="run-missed-text"></p></section>
      <section class="card tip">${icons.shield}<p id="run-keep">Keep Thrive 360 open with the screen on. Tracking pauses if you lock your phone or switch apps.</p></section>
      ${live ? `<button class="btn btn-secondary btn-block" data-action="pocket-on">Pocket mode (dark screen)</button>` : ''}
      <button class="btn btn-primary btn-block" data-action="run-finish">Finish</button>`;
    pollWebRun();
    if (!webRunTimer) webRunTimer = setInterval(pollWebRun, 1000);
    return;
  }
  const d = getDay(state, today());
  screen.innerHTML = `
    <header class="topbar">${back}<h1>Run or walk</h1><span></span></header>
    <section class="card">
      <div class="row">${icons.gps}<b>GPS tracking</b></div>
      <ul class="plain-list small" style="margin-top:10px">
        <li>Running (faster than ${R.RUN_RULE.runMinKmh} km/h on average) earns 10 XP per km. Walking earns 5 XP per km.</li>
        <li>Up to ${R.RUN_RULE.cap} XP a day from runs and walks. Today: ${d.byKind.run} XP.</li>
        <li>Keep Thrive 360 open with the screen on while you go. Pocket mode darkens the screen so you can carry the phone in a pocket or armband.</li>
        <li>If you lock your phone or switch to another app, tracking pauses and that part does not count.</li>
        <li>Thrive 360 asks for Location and Motion. Motion counts your steps, so cycling, car, bus or train earns nothing.</li>
        <li>Your route stays on your phone. Only distance, time and steps are sent to the leaderboard.</li>
      </ul>
    </section>
    ${runDungeonCard(false)}
    <button class="btn btn-primary btn-block" data-action="run-start">${icons.run} ${ui.pendingRunDungeon ? 'Start dungeon run' : 'Start'}</button>`;
}

function pollWebRun() {
  if (currentRoute().name !== 'run' || !webRun.active()) return;
  const d = webRun.data();
  if (!d) return;
  const s = analyzeTrack(d.points, d.steps);
  const km = formatKm(s.distanceM);
  const time = formatDuration(Date.now() - d.startedAt);
  const mode = s.distanceM < 20 ? 'Starting' : s.mode === 'run' ? 'Running' : 'Walking';
  setText('run-km', km);
  setText('run-time', time);
  setText('run-pace', formatPace(s.distanceM, s.movingMs));
  setText('run-steps', fmt(s.steps));
  setText('run-mode', mode);
  const live = webRun.running();
  const g = live ? gpsStatus(s.lastFix) : { text: 'Paused', cls: 'warn' };
  const el = document.getElementById('run-gps');
  if (el) { el.textContent = g.text; el.className = `pill ${g.cls === 'ok' ? 'pill-good' : g.cls === 'warn' ? 'pill-warn' : ''}`; }

  let warn = '';
  if (d.gpsDenied) warn = 'Location is blocked, so distance cannot be measured. Allow location for this site, then reload Thrive 360.';
  else if (live && d.motion !== 'granted') warn = 'Motion is off, so your steps cannot be checked and this will earn no XP.';
  else if (live && !d.motionLive && Date.now() - d.startedAt > 8000) warn = 'No motion readings from your phone, so steps cannot be checked yet.';
  const w = document.getElementById('run-warn');
  if (w) { w.hidden = !warn; setText('run-warn-text', warn); }

  const m = webRun.missed();
  const mEl = document.getElementById('run-missed');
  if (mEl) {
    mEl.hidden = !m.count;
    setText('run-missed-text', m.count ? `Paused ${m.count === 1 ? 'once' : `${m.count} times`} (phone locked or another app open). ${formatDuration(m.ms)} not counted.` : '');
  }
  if (live) {
    setText('run-keep', d.wake === 'on'
      ? 'The screen stays on while you track. Keep Thrive 360 open: tracking pauses if you lock your phone or switch apps.'
      : 'Your phone may lock the screen by itself, which pauses tracking. In Settings, Display and Brightness, set Auto-Lock to Never while you run.');
  }
  setText('pk-km', km);
  setText('pk-time', time);
  setText('pk-mode', mode);
  setText('pk-warn', !live ? 'Paused' : g.text === 'Waiting for GPS' ? 'Waiting for GPS' : '');
}

async function startWebRunFlow() {
  // Motion first: iPhones only show that prompt straight after a tap.
  const motion = await webRun.requestMotion();
  const loc = await webRun.requestLocation();
  if (loc === 'denied') {
    openModal(`<div class="confirm"><h2>Location needed</h2><p class="muted small">Thrive 360 needs your location to measure runs and walks. On iPhone: Settings, Privacy and Security, Location Services. Turn it on, and set Safari Websites (or Chrome) to While Using the App. Then reload Thrive 360 and tap Allow.</p><button class="btn btn-primary btn-block" data-action="modal-close">OK</button></div>`);
    return;
  }
  if (loc === 'unavailable') { toast('Could not get your location. Check that Location Services is on.', 'bad'); return; }
  if (motion !== 'granted') {
    ui.webRunMotion = motion;
    openModal(`<div class="confirm"><h2>Motion is off</h2><p class="muted small">Thrive 360 uses Motion to count your steps. That is how it tells running from cycling or riding in a vehicle. Without it, this run is saved to your history but earns no XP.</p><p class="muted small">To allow it, reload Thrive 360 and tap Allow when asked. If you are not asked, clear this website's data in your browser settings and try again.</p><button class="btn btn-primary btn-block" data-action="webrun-start-anyway">Start without XP</button><button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button></div>`);
    return;
  }
  beginWebRun(motion);
}

function beginWebRun(motion) {
  webRun.start(motion);
  runStarted();
  vibrate(60);
  renderRun();
}

function finishWebRun() {
  webRun.stop();
  const d = webRun.data();
  const summary = analyzeTrack(d ? d.points : [], d ? d.steps : []);
  stopWebRunPolling();
  pocketOff();
  const res = recordRun(summary, { hasSteps: webRunStepsOk(d), noStepsReason: 'no_motion' });
  res.missed = webRun.missed();
  runOutcome(res);
  webRun.clear();
  ui.runResult = res;
  renderRun();
  refreshChrome();
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
  settleGame({ quiet: res.levelAfter > res.levelBefore });
}

// Pocket mode: a black screen (saves battery) that ignores taps; press and hold to unlock.
let pocketHold = null;
function pocketOn() {
  if (document.getElementById('pocket')) return;
  const el = document.createElement('div');
  el.id = 'pocket';
  el.className = 'pocket';
  el.innerHTML = `
    <div class="pocket-mid">
      <div class="pocket-mode" id="pk-mode">Starting</div>
      <div class="pocket-km" id="pk-km">0.00</div>
      <div class="pocket-unit">km</div>
      <div class="pocket-time" id="pk-time">0:00</div>
      <div class="pocket-warn" id="pk-warn"></div>
    </div>
    <button class="pocket-hold" id="pk-hold" type="button"><span class="pocket-fill"></span><span class="pocket-label">Hold to unlock</span></button>`;
  document.body.appendChild(el);
  pollWebRun();
}
function pocketOff() {
  if (pocketHold) { clearTimeout(pocketHold); pocketHold = null; }
  const el = document.getElementById('pocket');
  if (el) el.remove();
}
function pocketHoldEnd() {
  if (pocketHold) { clearTimeout(pocketHold); pocketHold = null; }
  const btn = document.getElementById('pk-hold');
  if (btn) btn.classList.remove('holding');
}
document.addEventListener('pointerdown', (ev) => {
  const btn = ev.target.closest && ev.target.closest('#pk-hold');
  if (!btn) return;
  ev.preventDefault();
  btn.classList.add('holding');
  if (pocketHold) clearTimeout(pocketHold);
  pocketHold = setTimeout(() => { pocketHold = null; pocketOff(); vibrate(40); }, 1200);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => document.addEventListener(type, (ev) => {
  if (pocketHold && (type !== 'pointerleave' || (ev.target && ev.target.id === 'pk-hold'))) pocketHoldEnd();
}, true));

// ---------- leaderboard ----------
async function loadBoard(board) {
  const cfg = serverConfig(state);
  if (!cfg.configured) return;
  ui.boardStatus[board] = 'loading';
  if (currentRoute().name === 'board') renderBoard();
  try {
    if (board === 'friends' || !state.server.playerId) await ensureRegistered();
    ui.boardData[board] = await api.leaderboard(state, board);
    ui.boardStatus[board] = 'ok';
  } catch (e) {
    ui.boardStatus[board] = 'error';
    ui.boardError[board] = e.message;
  }
  if (currentRoute().name === 'board') renderBoard();
}

function boardRow(row, board, idx) {
  const score = board === 'weekly' ? `${fmt(row.xp)} XP this week` : `${fmt(row.xp)} XP`;
  return `<button class="lb-row ${row.is_me ? 'me' : ''}" data-action="player" data-arg="${idx}">
    <span class="lb-rank ${row.rank <= 3 ? `top${row.rank}` : ''}">${row.rank}</span>
    ${avatar(row.name, row.color, 36)}
    <span class="lb-name"><b>${esc(row.name)}${row.is_me ? ' (you)' : ''}</b>${rankChip(row.level)}</span>
    <span class="lb-score"><b>Lv ${row.level}</b><span class="tiny muted">${score}</span></span>
  </button>`;
}

function renderBoard() {
  const cfg = serverConfig(state);
  const board = ui.board;
  const seg = `<div class="seg">${[['global', 'Global'], ['weekly', 'This week'], ['friends', 'Friends']].map(([id, label]) => `<button class="${board === id ? 'active' : ''}" data-action="board" data-arg="${id}">${label}</button>`).join('')}</div>`;
  let body = '';
  if (state.maxed) {
    body = `
      <section class="card notice"><p><b>This account is maxed out.</b> Maxed-out accounts are for seeing the whole game and are not on the leaderboard. Reset all progress in Settings to play for real.</p></section>
      <div class="lb-list">${boardRow({ rank: 1, name: state.profile.name, color: state.profile.color, level: level(), xp: state.totals.xp, is_me: true }, 'global', -1)}</div>`;
  } else if (!cfg.configured) {
    body = `
      <section class="card notice"><p><b>The online leaderboard is not connected yet.</b> Your XP and level are saved on this phone. Once this app is connected to a Thrive 360 server, you will see everyone here.</p></section>
      <div class="lb-list">${boardRow({ rank: 1, name: state.profile.name, color: state.profile.color, level: level(), xp: state.totals.xp, is_me: true }, 'global', -1)}</div>`;
  } else {
    const status = ui.boardStatus[board];
    const data = ui.boardData[board];
    if (!status) { setTimeout(() => loadBoard(board), 0); }
    if (status === 'error' && !data) {
      body = `<section class="card notice bad"><p>${ui.boardError[board] === 'offline' ? 'Cannot reach the leaderboard. Check your internet connection.' : `The leaderboard could not load (${esc(ui.boardError[board])}).`}</p><button class="btn btn-secondary" data-action="board" data-arg="${board}">Try again</button></section>`;
    } else if (!data) {
      body = '<div class="loading">Loading leaderboard</div>';
    } else {
      const rows = data.rows || [];
      const meInList = rows.some((r) => r.is_me);
      ui.boardRows = rows.concat(data.me && !meInList ? [data.me] : []);
      body = rows.length
        ? `<div class="lb-list">${rows.map((r, i) => boardRow(r, board, i)).join('')}</div>`
        : `<section class="card muted-card"><p class="muted">${board === 'friends' ? 'No friends yet. Share your friend code below.' : board === 'weekly' ? 'Nobody has earned XP this week yet. Be the first.' : 'No players yet.'}</p></section>`;
      if (data.me && !meInList) body += `<div class="lb-me-pinned">${boardRow(data.me, board, rows.length)}</div>`;
      if (data.me && data.me.hidden) body += '<p class="tiny muted center">Your account is hidden from leaderboards while it is reviewed.</p>';
      if (board === 'weekly' && data.week_start) body += `<p class="tiny muted center">Week started ${esc(data.week_start)}. Resets every Monday at midnight (India time).</p>`;
      if (status === 'loading') body += '<p class="tiny muted center">Refreshing</p>';
    }
    if (board === 'friends') {
      body += `
        <section class="card">
          <h2>Your friend code</h2>
          <div class="row-between"><span class="code">${esc(state.server.friendCode || 'Not ready yet')}</span>${state.server.friendCode ? `<button class="btn btn-secondary btn-small" data-action="share-code">${icons.share} Share</button>` : ''}</div>
          <label class="field"><span>Add a friend by code</span><div class="row"><input id="friend-code" maxlength="8" autocapitalize="characters" placeholder="e.g. 7F3A9C"><button class="btn btn-primary btn-small" data-action="add-friend">Add</button></div></label>
        </section>`;
    }
  }
  // keep anything typed (friend code) when the list refreshes underneath
  const typed = {};
  screen.querySelectorAll('input[id]').forEach((el) => { typed[el.id] = { value: el.value, focused: document.activeElement === el }; });
  screen.innerHTML = `
    <header class="topbar"><h1>Leaderboard</h1>${cfg.configured ? `<button class="icon-btn" data-action="board" data-arg="${board}" aria-label="Refresh">${icons.sync}</button>` : ''}</header>
    ${seg}${body}`;
  Object.entries(typed).forEach(([id, t]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!el.value) el.value = t.value;
    if (t.focused) el.focus();
  });
}

function openPlayer(idx) {
  const row = (ui.boardRows || [])[Number(idx)];
  if (!row) return;
  const r = R.rankForLevel(row.level);
  openModal(`
    <div class="player-sheet">
      ${avatar(row.name, row.color, 72)}
      <h2>${esc(row.name)}</h2>
      <div><span class="chip" style="color:${r.color};border-color:${r.color}55">${r.name}</span> <span class="muted">Level ${row.level}</span></div>
      ${row.is_me ? '' : `
        <div class="field"><span>Report this player</span>
          <select id="report-reason"><option value="cheating">Fake or impossible numbers</option><option value="name">Offensive name</option></select>
        </div>
        <button class="btn btn-secondary btn-block" data-action="report" data-arg="${esc(row.name)}">Send report</button>`}
      <button class="btn btn-ghost btn-block" data-action="modal-close">Close</button>
    </div>`);
}

// ---------- profile ----------
function lifetimeStats() {
  const t = { pushup: 0, squat: 0, situp: 0, plank: 0, steps: 0, runMeters: 0, days: 0 };
  Object.values(state.days).forEach((d) => {
    t.pushup += d.reps.pushup; t.squat += d.reps.squat; t.situp += d.reps.situp; t.plank += d.reps.plank; t.steps += d.steps;
    t.runMeters += d.runMeters || 0;
    if (d.xp > 0) t.days++;
  });
  return t;
}

function activityTitle(a) {
  if (a.manual) return `${a.label}${a.amount ? `: ${fmt(a.amount)} ${a.unit}` : ''}`;
  if (a.kind === 'steps') return `${fmt(a.amount)} steps`;
  if (a.kind === 'run') return `${a.mode === 'run' ? 'Run' : 'Walk'}: ${formatKm(a.amount)} km in ${formatDuration(a.durationMs)}`;
  if (a.kind === 'quest') return 'Daily quest complete';
  if (R.ROUTINE_RULE[a.kind]) return `${R.ROUTINE_RULE[a.kind].name}: ${a.amount} moves in ${formatDuration(a.durationMs)}`;
  if (a.kind === 'plank') return `Plank: ${a.amount} seconds`;
  const ex = R.EXERCISES[a.kind];
  return ex ? `${a.amount} ${a.amount === 1 ? ex.single : ex.name.toLowerCase()}` : a.kind;
}

function activityRow(a) {
  const when = new Date(a.at);
  const time = when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const right = a.manual ? '<span class="tiny muted">History only</span>'
    : a.xp > 0 ? `<b class="gold-text">+${a.xp} XP</b>` : `<span class="tiny muted">${{
      too_fast: 'No XP: too fast', low_confidence: 'No XP: not visible', too_many: 'No XP: too long', vehicle: 'No XP: vehicle speed',
      steps_mismatch: 'No XP: steps did not match', no_step_sensor: 'No XP: no step counter', short: 'No XP: too short',
      unfinished: 'No XP: not finished', rushed: 'No XP: rushed', done_today: 'Done today already',
    }[a.reason] || 'No XP: daily limit'}</span>`;
  const icon = a.manual ? icons.plus : (icons[{ warmup: 'stretch', recovery: 'leaf' }[a.kind] || a.kind] || icons.train);
  return `<div class="act-row"><span class="act-icon">${icon}</span><span class="act-text"><b>${esc(activityTitle(a))}</b><span class="tiny muted">${esc(a.day)}, ${esc(time)}${a.note ? `, ${esc(a.note)}` : ''}</span></span>${right}</div>`;
}

function renderHero() {
  const g = state.game;
  const lvl = level();
  const r = R.rankForLevel(lvl);
  const t = lifetimeStats();
  const st = G.stats(state, lvl);
  const cls = G.CLASSES[g.classId];
  const title = G.titleName(state);
  const al = alerts();
  const recent = state.activities.slice(-5).reverse();
  const maxStat = Math.max(30, ...Object.values(st.total));
  const prof = G.proficiency(state, lvl);
  const achDone = Object.keys(g.achievements).length;
  const link = (route, icon, label, right = '') => `<button class="link-row" data-action="go" data-arg="${route}">${icon}<span class="grow">${label}</span>${right}${icons.back.replace('class="ico"', 'class="ico go"')}</button>`;
  screen.innerHTML = `
    <header class="topbar"><h1>Status</h1><button class="icon-btn" data-action="go" data-arg="settings" aria-label="Settings">${icons.settings}</button></header>
    <section class="card profile-head status-head">
      <button class="hud-pic" data-action="go" data-arg="gear" aria-label="Your gear">${heroPic(84)}<span class="hud-lvl">Lv ${lvl}</span></button>
      <div class="grow">
        <h3 style="font-size:24px">${esc(state.profile.name)}</h3>
        <div class="row" style="gap:6px;flex-wrap:wrap">${rankChip(lvl)}${cls ? `<span class="chip" style="color:${cls.color};border-color:${cls.color}88">${cls.name}</span>` : '<button class="chip chip-gold" data-action="go" data-arg="class">Pick a class</button>'}</div>
        <button class="title-chip" data-action="pick-title" style="background:none;border:0;padding:0;cursor:pointer">${icons.crown.replace('class="ico"', 'class="ico" style="width:14px;height:14px"')}${title ? esc(title) : 'No title yet'}</button>
        <div class="power"><span class="dsp">${fmt(st.power)}</span><span class="tiny muted">power</span></div>
      </div>
    </section>
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Stats</h2>${st.unspent ? `<span class="chip chip-gold">${st.unspent} point${st.unspent > 1 ? 's' : ''} to spend</span>` : '<span class="tiny muted">+3 points every level</span>'}</div>
      ${G.STATS.map((s) => `<div class="stat-row">
        <span class="dsp" style="color:${s.color}">${s.short}</span>
        <div><div class="bar thin"><div class="bar-fill" style="width:${pct(st.total[s.id] / maxStat)};background:${s.color}"></div></div><div class="stat-from">${s.from}${st.alloc[s.id] ? ` · +${st.alloc[s.id]} from points` : ''}</div></div>
        <span class="val">${st.total[s.id]}</span>
        <button class="plus" data-action="alloc" data-arg="${s.id}" ${st.unspent ? '' : 'disabled'} aria-label="Add a point to ${s.name}">+</button>
      </div>`).join('')}
      <p class="tiny muted" style="margin:8px 0 0">Stats make your hits stronger in battles and dungeons. They never change your XP.</p>
    </section>
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Battle strength</h2><span class="tiny muted">Class, stats and skills</span></div>
      <div class="prof-grid">
        <div><span>Push-up hit</span><b>${fmt(G.damagePerRep(state, lvl, 'pushup'))}</b></div>
        <div><span>Squat hit</span><b>${fmt(G.damagePerRep(state, lvl, 'squat'))}</b></div>
        <div><span>Damage bonus</span><b>+${Math.round(prof.damage * 100)}%</b></div>
        <div><span>Critical hits</span><b>${Math.round(prof.crit * 100)}%</b></div>
        <div><span>Boss healing</span><b>−${Math.round(prof.healCut * 100)}%</b></div>
        <div><span>Map distance</span><b>+${Math.round((G.mapDistanceFactor(state) - 1) * 100)}%</b></div>
      </div>
    </section>
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Gear</h2><a href="#/gear" class="tiny">Inventory (${g.items.length})</a></div>
      <div class="gear-slots" style="margin-top:10px">${G.SLOTS.map((sl) => {
        const it = G.itemById(g.equipped[sl.id]);
        return `<button class="slot ${it ? 'filled' : ''}" data-action="go" data-arg="gear" style="${it ? `border-color:${G.RARITY[it.rarity].color}` : ''}">${it ? itemArt(it, 34) : ''}<span>${it ? esc(it.name) : sl.name}</span></button>`;
      }).join('')}</div>
    </section>
    <section class="card">
      ${link('class', icons.sword, 'Class', cls ? `<span class="tiny muted">${cls.name}</span>` : '<span class="chip chip-gold">Choose</span>')}
      ${link('skills', icons.tree, 'Skill tree', `<span class="tiny muted">${g.skills.length} of ${G.SKILLS.length}</span>${al.skills ? '<span class="chip chip-gold">Ready</span>' : ''}`)}
      ${link('achievements', icons.trophy, 'Achievements and titles', `<span class="tiny muted">${achDone} of ${G.ACHIEVEMENTS.length}</span>`)}
      ${link('trials', icons.crown, 'Rank trials', al.trials ? '<span class="chip chip-gold">Claim</span>' : '')}
      ${link('map', icons.map, 'World map', `<span class="tiny muted">${G.mapProgress(state).km.toFixed(1)} km</span>`)}
    </section>
    <div class="section-title"><h2>Lifetime</h2><span class="tiny muted">${fmt(state.totals.xp)} XP · ${t.days} ${t.days === 1 ? 'day' : 'days'} trained</span></div>
    <section class="grid3">
      <div class="card stat"><div class="stat-label">Push-ups</div><div class="stat-value">${fmt(t.pushup)}</div></div>
      <div class="card stat"><div class="stat-label">Squats</div><div class="stat-value">${fmt(t.squat)}</div></div>
      <div class="card stat"><div class="stat-label">Sit-ups</div><div class="stat-value">${fmt(t.situp)}</div></div>
      <div class="card stat"><div class="stat-label">Plank</div><div class="stat-value">${Math.floor(t.plank / 60)}<span class="stat-unit"> min</span></div></div>
      <div class="card stat"><div class="stat-label">Run, walk</div><div class="stat-value">${formatKm(t.runMeters)}<span class="stat-unit"> km</span></div></div>
      <div class="card stat"><div class="stat-label">Steps</div><div class="stat-value">${fmt(t.steps)}</div></div>
    </section>
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Recent activity</h2><a href="#/history" class="small">See all</a></div>
      ${recent.length ? recent.map(activityRow).join('') : '<p class="muted small">No activity yet. Start with a quick set from the hub.</p>'}
    </section>
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="log">${icons.plus} Add a workout to history (no XP)</button>
    ${helpCard()}`;
}

function openTitlePicker() {
  const list = G.titles(state);
  openModal(`
    <div class="confirm">
      <div class="sys-head">${icons.crown} Titles</div>
      <h2 style="justify-content:center">Choose a title</h2>
      ${list.length ? list.map((t) => `<button class="btn ${state.game.title === t.id ? 'btn-primary' : 'btn-secondary'} btn-block" data-action="set-title" data-arg="${esc(t.id)}">${esc(t.name)}<span class="tiny muted" style="text-transform:none;letter-spacing:0;font-family:system-ui">· ${esc(t.from)}</span></button>`).join('')
        : '<p class="small muted">No titles yet. Earn them from achievements, story chapters, rank trials and the world map.</p>'}
      ${state.game.title ? '<button class="btn btn-ghost btn-block" data-action="set-title" data-arg="">Show no title</button>' : ''}
      <button class="btn btn-ghost btn-block" data-action="modal-close">Close</button>
    </div>`);
}

function renderHistory() {
  const list = state.activities.slice().reverse();
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="hero" aria-label="Back">${icons.back}</button><h1>History</h1><span></span></header>
    <section class="card">${list.length ? list.map(activityRow).join('') : '<p class="muted small">No activity yet.</p>'}</section>`;
}

function renderLog() {
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="back" aria-label="Back">${icons.back}</button><h1>Add to history</h1><span></span></header>
    <section class="card">
      <p class="small muted">Keep a record of workouts the camera did not see. Typed-in workouts are saved in your history but earn no XP, so the leaderboard holds only checked numbers.</p>
      <label class="field"><span>Workout</span><select id="log-type">${MANUAL_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
      <label class="field"><span id="log-unit">Reps</span><input id="log-amount" type="number" inputmode="numeric" min="0" max="100000" placeholder="0"></label>
      <label class="field"><span>Note (optional)</span><input id="log-note" maxlength="40" placeholder="e.g. Evening gym"></label>
      <button class="btn btn-primary btn-block" data-action="save-log">Save to history</button>
    </section>`;
  const sel = document.getElementById('log-type');
  const unit = document.getElementById('log-unit');
  const sync = () => { const t = MANUAL_TYPES.find((x) => x.id === sel.value); unit.textContent = t.unit.charAt(0).toUpperCase() + t.unit.slice(1); };
  sel.addEventListener('change', sync);
  sync();
}


// help
function renderHelp(arg) {
  const topics = helpTopics();
  const [tid, sid] = String(arg || '').split('.');
  const topic = topics.find((t) => t.id === tid);
  if (!topic) {
    screen.innerHTML = `
      ${backBar('Help', 'hero')}
      <p class="small muted">Everything about Thrive 360, explained. Pick a topic.</p>
      <div class="help-grid">${topics.map((t) => `<button class="help-tile" data-action="go" data-arg="help/${t.id}">${icons[t.icon] || icons.info}<b>${esc(t.title)}</b><span>${esc(t.intro)}</span></button>`).join('')}</div>`;
    return;
  }
  const sub = topic.subs.find((s) => s.id === sid);
  if (!sub) {
    screen.innerHTML = `
      ${backBar(esc(topic.title), 'help')}
      <p class="small muted">${esc(topic.intro)}</p>
      <section class="card">${topic.subs.map((s) => `<button class="link-row" data-action="go" data-arg="help/${topic.id}.${s.id}">${icons.info}<span class="grow">${esc(s.title)}</span>${icons.back.replace('class="ico"', 'class="ico go"')}</button>`).join('')}</section>`;
    return;
  }
  const i = topic.subs.indexOf(sub);
  const next = topic.subs[i + 1];
  screen.innerHTML = `
    ${backBar(esc(sub.title), `help/${topic.id}`)}
    <section class="card help-page"><div class="hd" style="font-size:11px;margin-bottom:8px">${esc(topic.title)}</div>${sub.html}</section>
    ${next ? `<button class="btn btn-secondary btn-block" data-action="go" data-arg="help/${topic.id}.${next.id}">Next: ${esc(next.title)}</button>` : ''}
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="help">All help topics</button>`;
}

function helpCard() {
  const topics = helpTopics();
  return `<section class="card">
    <div class="row-between"><h2 style="margin:0">Help</h2><a href="#/help" class="tiny">All topics</a></div>
    <div class="help-chips">${topics.map((t) => `<button class="help-chip" data-action="go" data-arg="help/${t.id}">${icons[t.icon] || icons.info}<span>${esc(t.title)}</span></button>`).join('')}</div>
  </section>`;
}

// max out (maxout.js): a finished account to see the whole game, behind a passcode
function renderMaxOut() {
  screen.innerHTML = `
    ${backBar('Max out this account', 'settings')}
    <section class="card">
      <p class="small">This turns the account on this device into a finished one: level ${MAX_LEVEL} Legend, all gear, every skill and stat point, all dungeons and tower floors cleared, every chapter, achievement and title, the whole world map, and plenty of coins.</p>
      <p class="small"><b>Your current progress on this device is replaced and cannot be brought back.</b> A maxed-out account is never sent to the leaderboard. Your name and colour stay.</p>
      <label class="field"><span>Passcode</span><input id="maxout-code" type="password" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX"></label>
      <p class="small bad-text" id="maxout-msg" role="alert"></p>
      <button class="btn btn-danger btn-block" data-action="maxout-go">Max out this account</button>
    </section>`;
  setTimeout(() => {
    const el = document.getElementById('maxout-code');
    if (!el) return;
    el.focus();
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') maxOutNow(); });
  }, 50);
}

async function maxOutNow() {
  const input = document.getElementById('maxout-code');
  const msg = document.getElementById('maxout-msg');
  if (!input || !state.profile) return;
  if (!(await checkPasscode(input.value))) {
    if (msg) msg.textContent = 'Wrong passcode.';
    input.select();
    return;
  }
  if (native.available && native.runActive()) native.stopRun();
  native.clearRun();
  webRun.clear();
  stopCamera();
  workout = null;
  maxOut(state, today());
  persist();
  toast(`Account maxed out: level ${MAX_LEVEL}, everything unlocked.`, 'gold');
  go('hub');
}

// ==================== Home screen: choose a zone ====================
const ZONE_FOOD = ['food', 'recipes', 'recipe', 'proteins', 'slash'];
const nut = () => state.nutrition;
const fmtG = (x) => (Math.round(x * 10) / 10).toString();
const NUTRI_DISCLAIMER = 'This is not medical advice. If you have kidney problems, are pregnant, or are under 18, ask a doctor before using protein powder.';

function portalFront(rot) {
  return (((Math.round(rot / 180) % 2) + 2) % 2) === 0 ? 'levelup' : 'food';
}

function plateSvg(size = 180, sel = null, interactive = false) {
  const cx = 50; const cy = 50; const r = 41;
  let a0 = -Math.PI / 2;
  const segs = N.PLATE.map((p) => {
    const a1 = a0 + p.share * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const mid = (a0 + a1) / 2;
    const off = sel === p.id ? 3.5 : 0;
    const d = `M${cx} ${cy} L${(cx + r * Math.cos(a0)).toFixed(2)} ${(cy + r * Math.sin(a0)).toFixed(2)} A${r} ${r} 0 ${large} 1 ${(cx + r * Math.cos(a1)).toFixed(2)} ${(cy + r * Math.sin(a1)).toFixed(2)} Z`;
    a0 = a1;
    return `<path class="plate-seg ${sel && sel !== p.id ? 'dim' : ''}" d="${d}" fill="${p.color}" transform="translate(${(off * Math.cos(mid)).toFixed(2)} ${(off * Math.sin(mid)).toFixed(2)})"${interactive ? ` data-action="plate-sel" data-arg="${p.id}"` : ''}><title>${esc(p.name)}</title></path>`;
  }).join('');
  return `<svg class="plate-svg" width="${size}" height="${size}" viewBox="-6 -6 112 112" role="img" aria-label="Balanced plate">
    <circle cx="50" cy="50" r="50" fill="#1b2135" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="44.5" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
    ${segs}
    <circle cx="50" cy="50" r="11" fill="#0f1320" stroke="rgba(255,255,255,0.15)"/>
    <path d="M45.5 50h9M50 45.5v9" stroke="#ffc857" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function renderPortal() {
  const lp = R.levelProgress(state.totals.xp);
  const d = getDay(state, today());
  const rIdx = R.rankIndexForLevel(lp.level);
  const q = R.questProgress(d, rIdx);
  const qDone = q.tasks.filter((t) => t.done >= t.target).length;
  const n = nut();
  const need = N.proteinNeed(n.weight, n.activity);
  const pToday = N.dayProtein(n.log[today()]);
  const rot = ui.portalRot || 0;
  const front = portalFront(rot);
  screen.innerHTML = `
    <section class="portal">
      <header class="portal-head">
        <div class="brand">${logo(34)}<span class="brand-stack"><span>Thrive 360</span><small>Train. Eat. Level Up</small></span></div>
        <div class="portal-me"><span class="portal-pic">${heroPic(34)}</span><span><b>${esc(state.profile.name)}</b><span class="tiny muted">Lv ${lp.level} · ${R.RANKS[rIdx].name}</span></span></div>
      </header>
      <div class="portal-title"><span class="sys-head">${icons.hex} System</span><h1 class="dsp">Choose your zone</h1></div>
      <div class="portal-stage" id="portal-stage">
        <div class="portal-sway">
          <div class="portal-floor" aria-hidden="true"></div>
          <div class="portal-ring" id="portal-ring" style="transform: rotateY(${rot}deg)">
            <div class="pp-slab slab-lvl"><span class="slab-face slab-back"></span><span class="slab-edge e-l"></span><span class="slab-edge e-r"></span><span class="slab-edge e-t"></span><span class="slab-edge e-b"></span>
            <button class="portal-panel zone-lvl ${front === 'levelup' ? 'is-front' : ''}" data-action="portal-enter" data-arg="levelup" aria-label="Enter the Level Up Zone">
              <span class="pp-glow"></span>
              <span class="pp-art pp-art-lvl"><span class="pp-hero">${heroPic(96)}</span><span class="pp-mon">${monsterSvg({ family: 'imp', color: '#fb7185', boss: false, size: 62 })}</span></span>
              <span class="pp-kicker">Zone 1</span>
              <span class="pp-title">Level Up Zone</span>
              <span class="pp-sub">Train · battle · level up</span>
              <span class="pp-stats"><span>Lv ${lp.level}</span><span>${currentStreak().streak} day streak</span><span>Quest ${qDone}/${q.tasks.length}</span></span>
              <span class="pp-enter">Enter</span>
            </button>
            </div>
            <div class="pp-slab slab-food"><span class="slab-face slab-back"></span><span class="slab-edge e-l"></span><span class="slab-edge e-r"></span><span class="slab-edge e-t"></span><span class="slab-edge e-b"></span>
            <button class="portal-panel zone-food ${front === 'food' ? 'is-front' : ''}" data-action="portal-enter" data-arg="food" aria-label="Enter the Nutrition zone">
              <span class="pp-glow"></span>
              <span class="pp-art">${plateSvg(118)}</span>
              <span class="pp-kicker">Zone 2</span>
              <span class="pp-title">Nutrition</span>
              <span class="pp-sub">Plate · protein · recipes</span>
              <span class="pp-stats"><span>${need ? `${fmtG(pToday)} / ${need.grams} g protein` : 'Set your protein goal'}</span><span>Plate Slash</span></span>
              <span class="pp-enter">Enter</span>
            </button>
            </div>
          </div>
        </div>
      </div>
      <div class="portal-nav">
        <button class="icon-btn" data-action="portal-rot" data-arg="-1" aria-label="Turn left">${icons.back}</button>
        <span class="portal-dots"><i class="${front === 'levelup' ? 'on' : ''}"></i><i class="${front === 'food' ? 'on' : ''}"></i></span>
        <button class="icon-btn flip-x" data-action="portal-rot" data-arg="1" aria-label="Turn right">${icons.back}</button>
      </div>
      <p class="tiny muted center">Swipe to turn · tap the front panel to enter</p>
    </section>`;
  bindPortalDrag();
}

function setPortalRot(rot) {
  ui.portalRot = rot;
  const ring = document.getElementById('portal-ring');
  if (!ring) return;
  ring.style.transform = `rotateY(${rot}deg)`;
  const front = portalFront(rot);
  ring.querySelector('.zone-lvl').classList.toggle('is-front', front === 'levelup');
  ring.querySelector('.zone-food').classList.toggle('is-front', front === 'food');
  document.querySelectorAll('.portal-dots i').forEach((el, i) => el.classList.toggle('on', (i === 0) === (front === 'levelup')));
}

function bindPortalDrag() {
  const stage = document.getElementById('portal-stage');
  const ring = document.getElementById('portal-ring');
  if (!stage || !ring) return;
  let start = null;
  stage.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, rot: ui.portalRot || 0, moved: false };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 6) {
      start.moved = true;
      ring.classList.add('dragging');
      ring.style.transform = `rotateY(${start.rot + dx * 0.6}deg)`;
    }
  });
  const end = (e) => {
    if (!start) return;
    const dx = (e.clientX ?? start.x) - start.x;
    ring.classList.remove('dragging');
    if (start.moved) {
      ui.portalDragged = Date.now();
      setPortalRot(Math.abs(dx) > 40 ? start.rot + (dx > 0 ? 180 : -180) : start.rot);
    }
    start = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('pointerleave', end);
}

function portalEnter(zone) {
  if (ui.portalDragged && Date.now() - ui.portalDragged < 300) return;
  const front = portalFront(ui.portalRot || 0);
  if (zone !== front) { setPortalRot((ui.portalRot || 0) + 180); return; }
  const slab = document.querySelector(`.pp-slab.${zone === 'levelup' ? 'slab-lvl' : 'slab-food'}`);
  if (slab) slab.classList.add('entering');
  setTimeout(() => go(zone === 'levelup' ? 'home' : 'food'), 260);
}

function zoneSwitch(to) {
  return to === 'food'
    ? `<button class="zone-switch" data-action="go" data-arg="food" aria-label="Switch to the Nutrition zone">${icons.swap}<span>Nutrition</span></button>`
    : `<button class="zone-switch" data-action="go" data-arg="home" aria-label="Switch to the Level Up Zone">${icons.swap}<span>Level Up</span></button>`;
}

function zoneTop(icon, title, right = zoneSwitch('home')) {
  return `<header class="topbar zone-top"><button class="icon-btn" data-action="go" data-arg="portal" aria-label="Home screen">${icons.hex}</button><div class="brand">${icon}<span>${title}</span></div>${right}</header>`;
}

// ==================== Nutrition zone ====================
function renderFood() {
  const n = nut();
  const need = N.proteinNeed(n.weight, n.activity);
  const log = n.log[today()] || [];
  const have = N.dayProtein(log);
  const sel = ui.plateSel || null;
  const seg = N.PLATE.find((p) => p.id === sel);
  const gap = need ? Math.max(0, Math.round(need.grams - have)) : null;
  const made = log.filter((e) => e.id.startsWith('recipe:'));
  const mine = N.productById(n.myProtein);
  const foodChip = (f) => {
    const e = log.find((x) => x.id === f.id);
    const c = e ? e.n : 0;
    const g = f.id === 'scoop' ? N.scoopProtein(n.myProtein) : f.protein;
    const name = f.id === 'scoop' && mine ? `Your ${mine.brand} protein` : f.name;
    return `<div class="food-chip ${c ? 'on' : ''}"><button class="fc-add" data-action="food-add" data-arg="${f.id}"><b>${esc(name)}</b><span class="tiny muted">${esc(f.portion)} · ${fmtG(g)} g</span></button>${c ? `<span class="fc-n">×${c}</span><button class="fc-minus" data-action="food-sub" data-arg="${f.id}" aria-label="Remove one ${esc(name)}">−</button>` : ''}</div>`;
  };
  screen.innerHTML = `
    ${zoneTop(icons.leaf, 'Nutrition')}
    <div class="nutri-cols">
      <div class="nutri-col">
        <section class="card nutri-plate">
          <div class="row-between"><h2 style="margin:0">Balanced plate</h2><span class="chip">ICMR-NIN</span></div>
          <p class="small muted">What does a balanced plate look like? Tap a part of the plate.</p>
          <div class="plate-wrap">${plateSvg(176, sel, true)}
            <ul class="plate-legend">${N.PLATE.map((p) => `<li><button class="${sel === p.id ? 'on' : ''}" data-action="plate-sel" data-arg="${p.id}"><i style="background:${p.color}"></i><span><b>${esc(p.name)}</b><span class="tiny muted">${esc(p.role)} · ${Math.round(p.share * 100)}%</span></span></button></li>`).join('')}</ul>
          </div>
          ${seg ? `<div class="plate-text" style="border-color:${seg.color}"><b>${esc(seg.name)}</b><p class="small">${esc(seg.text)}</p></div>` : `<p class="small plate-extra">${esc(N.PLATE_EXTRAS)}</p>`}
        </section>
        <section class="card">
          <h2>What is your weight?</h2>
          <div class="weight-row">
            <label class="field"><span>Weight (kg)</span><input id="nut-weight" type="number" inputmode="decimal" min="25" max="250" step="0.5" value="${n.weight || ''}" placeholder="e.g. 65"></label>
            <button class="btn btn-secondary" data-action="nut-weight">Save</button>
          </div>
          <div class="choice-list">${N.ACTIVITY.map((a) => `<button class="choice ${n.activity === a.id ? 'on' : ''}" data-action="nut-activity" data-arg="${a.id}"><b>${esc(a.label)}</b><span class="tiny muted">${esc(a.detail)}</span></button>`).join('')}</div>
          ${need ? `<div class="need-box"><span class="tiny muted">Daily protein (estimate)</span><b class="dsp" id="need-g">${need.grams} g</b><span class="tiny muted">Range ${need.low} to ${need.high} g · about ${need.activity.factor} g per kg body weight</span></div>`
            : '<p class="small muted">Enter your weight to see how much protein you need a day.</p>'}
        </section>
      </div>
      <div class="nutri-col">
        <section class="card">
          <div class="row-between"><h2 style="margin:0">Today's protein</h2><span class="dsp protein-today" id="protein-today">${fmtG(have)} g${need ? ` / ${need.grams} g` : ''}</span></div>
          ${need ? bar(Math.min(1, have / need.grams), have >= need.grams ? 'good' : 'cyan') : ''}
          <p class="small muted">Tap what you ate today to add it. Values are approximate.</p>
          <div class="food-chips">${N.QUICK_FOODS.map(foodChip).join('')}</div>
          ${made.length ? `<div class="made-list"><span class="tiny muted">From recipes</span>${made.map((e) => { const r = N.recipeById(e.id.slice(7)); return `<div class="row-between"><span class="small">${esc(r ? r.name : 'Recipe')} ×${e.n} · ${fmtG(e.g * e.n)} g</span><button class="fc-minus" data-action="food-sub" data-arg="${e.id}" aria-label="Remove">−</button></div>`; }).join('')}</div>` : ''}
          ${need ? (gap >= 10
            ? `<div class="gap-box"><p class="small"><b>You are about ${gap} g short on protein.</b> Try a one-scoop recipe?</p><p class="dsp gap-q">Sweet or savoury?</p><div class="row"><button class="btn btn-gold" data-action="go-recipes" data-arg="sweet">Sweet</button><button class="btn btn-secondary" data-action="go-recipes" data-arg="savoury">Savoury</button></div></div>`
            : `<p class="small good-text gap-ok">${have >= need.grams ? 'Nice! You have reached today\'s target.' : 'Nice! You are close to today\'s target.'}</p>`) : ''}
        </section>
        <section class="card tip small">${icons.info}<p><b>Food first, then the scoop.</b> Dal, paneer, curd, eggs and sprouts are the best sources of protein. Use a scoop when you are short. ${NUTRI_DISCLAIMER}</p></section>
        <div class="menu-grid zone-grid">
          <button class="menu-tile" data-action="go" data-arg="recipes">${icons.pot}<span>Recipes</span></button>
          <button class="menu-tile" data-action="go" data-arg="proteins">${icons.jar}<span>Proteins</span></button>
          <button class="menu-tile" data-action="go" data-arg="slash">${icons.blade}<span>Plate Slash</span></button>
          <button class="menu-tile" data-action="go" data-arg="help/nutrition">${icons.info}<span>How it works</span></button>
        </div>
      </div>
    </div>`;
}

function mineBanner(where) {
  const p = N.productById(nut().myProtein);
  if (!p) return `<section class="card mine-banner none">${icons.jar}<p class="small"><b>Choose your protein</b> and every recipe it suits will use it.</p><button class="btn btn-secondary btn-small" data-action="go" data-arg="proteins">Choose</button></section>`;
  return `<section class="card mine-banner"><span class="prod-tub" style="--c:${p.color}">${icons.jar}</span><p class="small"><span class="tiny muted">Your protein</span><b>${esc(N.productName(p))}</b><span class="tiny">${fmtG(p.protein)} g protein per scoop · used in ${N.recipesUsing(p.id)} of ${N.RECIPES.length} recipes</span></p>${where === 'recipes' ? '<button class="btn btn-ghost btn-small" data-action="go" data-arg="proteins">Change</button>' : ''}</section>`;
}

function renderRecipes() {
  const n = nut();
  const taste = n.taste || '';
  const open = ui.pantryOpen ?? n.have.length === 0;
  const { canMake, missing } = N.splitRecipes(n.have, taste || null);
  const chip = (id) => { const ing = N.ingredientById(id); return `<button class="pchip ${n.have.includes(id) ? 'on' : ''}" data-action="pantry" data-arg="${id}" data-name="${esc(ing.name.toLowerCase())}">${esc(ing.name)}</button>`; };
  const picked = n.have.filter((id) => N.ingredientById(id));
  screen.innerHTML = `
    ${zoneTop(icons.pot, 'Recipes')}
    <div class="recipes-layout">
      <aside class="recipes-side">
        <section class="card pantry-card">
          <div class="row-between"><h2 style="margin:0">What's in your kitchen?</h2><button class="link-btn" data-action="pantry-toggle">${open ? 'Done' : 'Edit'}</button></div>
          <p class="tiny muted pantry-count">${picked.length ? `${picked.length} selected` : 'Tap everything you have at home.'}${picked.length ? ' · <button class="link-btn" data-action="pantry-clear">Clear all</button>' : ''}</p>
          ${open ? `<label class="field pantry-search"><span class="sr-only">Search ingredients</span><input id="pantry-q" type="search" placeholder="Search ingredients" autocomplete="off"></label>
            ${N.GROUPS.map((g) => `<div class="pgroup" data-group="${g.id}"><span class="pgroup-name">${esc(g.name)}</span><div class="pchips">${N.INGREDIENTS.filter((i) => i.group === g.id).map((i) => chip(i.id)).join('')}</div></div>`).join('')}`
            : `<div class="pchips">${picked.length ? picked.map(chip).join('') : '<span class="small muted">Nothing selected yet.</span>'}</div>`}
          <p class="tiny muted">Always assumed to be at home: ${esc(N.PANTRY)}.</p>
        </section>
      </aside>
      <div class="recipes-main">
        ${mineBanner('recipes')}
        <div class="seg taste-seg">${[['sweet', 'Sweet'], ['savoury', 'Savoury'], ['', 'Both']].map(([id, label]) => `<button class="${taste === id ? 'active' : ''}" data-action="nut-taste" data-arg="${id}">${label}</button>`).join('')}</div>
        <p class="tiny muted">Every recipe uses exactly one scoop of protein.</p>
        ${picked.length ? `
          <section class="recipe-group can">
            <h2 class="rg-head">${icons.check}You can make these <span class="rg-n">${canMake.length}</span></h2>
            ${canMake.length ? `<div class="recipe-list">${canMake.map(({ recipe }) => recipeCard(recipe, [])).join('')}</div>` : '<p class="small muted rg-empty">Nothing yet with what you have. The recipes below show what is missing.</p>'}
          </section>
          <section class="recipe-group miss">
            <h2 class="rg-head">${icons.info}Missing a few <span class="rg-n">${missing.length}</span></h2>
            <p class="tiny muted">Fewest missing first.</p>
            <div class="recipe-list">${missing.map(({ recipe, missing: m }) => recipeCard(recipe, m)).join('')}</div>
          </section>`
          : `<section class="recipe-group"><h2 class="rg-head">All recipes <span class="rg-n">${canMake.length + missing.length}</span></h2><p class="tiny muted">Select what is in your kitchen to see what you can make right now.</p><div class="recipe-list">${[...canMake, ...missing].map(({ recipe }) => recipeCard(recipe, null)).join('')}</div></section>`}
      </div>
    </div>`;
  const q = document.getElementById('pantry-q');
  if (q) {
    q.value = ui.pantryQ || '';
    const filter = () => {
      const t = q.value.trim().toLowerCase();
      ui.pantryQ = q.value;
      document.querySelectorAll('.pantry-card .pgroup').forEach((g) => {
        let shown = 0;
        g.querySelectorAll('.pchip').forEach((c) => { const ok = !t || c.dataset.name.includes(t); c.hidden = !ok; if (ok) shown++; });
        g.hidden = shown === 0;
      });
    };
    q.addEventListener('input', filter);
    if (ui.pantryQ) filter();
  }
}

function recipeCard(r, missing) {
  const ch = N.productChoice(r, nut().myProtein);
  const t = N.recipeTotals(r, ch.product.id);
  const status = missing == null ? ''
    : missing.length ? `<span class="rc-miss">Missing ${missing.length}: ${missing.map((id) => esc(N.ingredientById(id).name)).join(', ')}</span>`
      : `<span class="rc-have">${icons.check}You have everything</span>`;
  return `<button class="card recipe-card ${missing && !missing.length ? 'can' : ''}" data-action="go" data-arg="recipe/${r.id}">
    <span class="rc-top"><span class="chip ${r.taste === 'sweet' ? 'chip-gold' : 'chip-cyan'}">${r.taste === 'sweet' ? 'Sweet' : 'Savoury'}</span><span class="tiny muted rc-time">${icons.clock}${r.mins} min · makes ${r.serves}</span></span>
    <span class="rc-name">${esc(r.name)}</span>
    <span class="rc-protein"><b class="dsp">${fmtG(t.perServing)} g</b><span class="tiny muted">protein per ${r.servingName}</span></span>
    <span class="rc-prod"><i style="background:${ch.product.color}"></i><span class="tiny">${ch.mine ? 'Your protein · ' : ''}${esc(ch.product.line)} · ${esc(ch.product.flavour)}</span></span>
    ${status}
  </button>`;
}

function renderRecipe(id) {
  const r = N.recipeById(id);
  if (!r) { go('recipes'); return; }
  const n = nut();
  const options = N.productsFor(r);
  const choice = N.productChoice(r, n.myProtein);
  const pick = ui.recipeProduct && ui.recipeProduct[r.id];
  const pid = pick && options.some((o) => o.id === pick) ? pick : choice.product.id;
  const t = N.recipeTotals(r, pid);
  const p = t.product;
  const miss = N.missingFor(r, n.have);
  const diet = p.base === 'whey' ? 'This protein contains milk.' : p.base === 'milk_soy' ? 'This protein contains milk and soya.' : p.base === 'egg' ? 'This protein contains egg.' : 'This protein is vegan.';
  screen.innerHTML = `
    ${backBar(esc(r.name), 'recipes')}
    <div class="recipe-detail">
      <div class="rd-col">
        <section class="card">
          <div class="rc-top"><span class="chip ${r.taste === 'sweet' ? 'chip-gold' : 'chip-cyan'}">${r.taste === 'sweet' ? 'Sweet' : 'Savoury'}</span><span class="tiny muted rc-time">${icons.clock}${r.mins} min · makes ${r.serves} ${r.servingName}${r.serves > 1 ? 's' : ''}</span></div>
          ${r.note ? `<p class="tiny muted" style="margin:8px 0 0">${esc(r.note)}</p>` : ''}
          <div class="hd" style="font-size:11px;margin:12px 0 6px">Protein scoop</div>
          <div class="prod-pick">${options.map((q) => `<button class="prod-chip ${q.id === pid ? 'on' : ''}" data-action="recipe-product" data-arg="${r.id}:${q.id}"><i style="background:${q.color}"></i><span><b>${esc(q.line)}</b><span class="tiny muted">${esc(q.flavour)} · ${fmtG(q.protein)} g${q.id === n.myProtein ? ' · yours' : ''}</span></span></button>`).join('')}</div>
          ${choice.reason && pid === choice.product.id ? `<p class="tiny muted savoury-note">${icons.info}${esc(choice.reason)}</p>` : ''}
          ${r.taste === 'savoury' ? `<p class="tiny muted savoury-note">${icons.info}Vanilla is the mildest flavour, so it blends into savoury food.</p>` : ''}
        </section>
        <section class="card">
          <h2>Ingredients</h2>
          ${n.have.length ? (miss.length ? `<p class="small rc-miss">Missing ${miss.length}: ${miss.map((x) => esc(N.ingredientById(x).name)).join(', ')}</p>` : `<p class="small rc-have">${icons.check}You have everything</p>`) : ''}
          <ul class="ing-list"><li><b>1 scoop</b><span>${esc(N.productName(p))}</span></li>${r.items.map(([iid, q]) => `<li class="${n.have.length && miss.includes(iid) ? 'missing' : ''}"><b>${esc(N.qtyLabel(iid, q))}</b><span>${esc(N.ingredientById(iid).name)}</span></li>`).join('')}</ul>
        </section>
        <section class="card"><h2>How to make it</h2><ol class="steps-list">${r.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>
      </div>
      <div class="rd-col">
        <section class="card protein-card">
          <h2>Protein in this recipe</h2>
          <table class="table protein-table">
            <tr><th>Ingredient</th><th>Amount</th><th>Protein</th></tr>
            ${t.lines.map((l, i) => `<tr class="${i === 0 ? 'scoop' : ''}"><td>${esc(i === 0 ? N.productShort(p) : l.name)}</td><td>${esc(l.qty)}</td><td>${fmtG(l.protein)} g</td></tr>`).join('')}
            ${t.main ? `<tr class="sub"><td colspan="2">Subtotal: scoop + ${esc(t.main.name.toLowerCase())}</td><td>${fmtG(t.subtotal)} g</td></tr>` : ''}
            <tr class="tot"><td colspan="2">Total</td><td>${fmtG(t.total)} g</td></tr>
            ${r.serves > 1 ? `<tr class="per"><td colspan="2">Per ${r.servingName} (makes ${r.serves})</td><td>${fmtG(t.perServing)} g</td></tr>` : ''}
          </table>
          <p class="tiny muted">Scoop: ${fmtG(p.protein)} g protein per serving from its Tata 1mg product page. Other ingredients: approximate values from common food tables. Check your pack label.</p>
        </section>
        <button class="btn btn-gold btn-block" data-action="open-1mg" data-arg="${p.id}">${icons.jar} Get ${esc(p.line)} on Tata 1mg</button>
        <button class="btn btn-secondary btn-block" data-action="food-add-recipe" data-arg="${r.id}:${t.perServing}">I had this: add ${fmtG(t.perServing)} g to today</button>
        <p class="tiny muted">${esc(NUTRI_DISCLAIMER)} ${diet}</p>
      </div>
    </div>`;
}

function renderProteins() {
  const my = nut().myProtein;
  const lines = [...new Set(N.PRODUCTS.map((p) => `${p.brand} ${p.line}`))];
  screen.innerHTML = `
    ${zoneTop(icons.jar, 'Proteins')}
    ${mineBanner('proteins')}
    <p class="small muted">Every recipe uses one scoop of protein. Mark yours as <b>Mine</b>: every recipe whose flavour it suits switches to it, with the protein numbers updated.</p>
    <div class="prod-grid">${lines.map((line) => `<section class="card"><h2>${esc(line)}</h2>${N.PRODUCTS.filter((p) => `${p.brand} ${p.line}` === line).map((p) => `
      <div class="prod-row ${my === p.id ? 'mine' : ''}">
        <span class="prod-tub" style="--c:${p.color}">${icons.jar}</span>
        <span class="grow"><b>${esc(p.flavour)}</b><span class="tiny">${fmtG(p.protein)} g protein per serving${p.serve ? ` (${p.serve} g)` : ''} · ${esc(N.BASE_LABEL[p.base])}</span><span class="tiny muted">${esc(p.notes)} Used in ${N.recipesUsing(p.id)} recipes.</span></span>
        <span class="prod-acts"><button class="chip ${my === p.id ? 'chip-good' : ''}" data-action="my-protein" data-arg="${p.id}" aria-pressed="${my === p.id}">${my === p.id ? `${icons.check}Mine` : 'Choose'}</button><button class="link-btn" data-action="open-1mg" data-arg="${p.id}">View</button></span>
      </div>`).join('')}</section>`).join('')}</div>
    <p class="tiny muted">Protein per serving as listed on each product's Tata 1mg page. Always check the label on your pack.</p>`;
}

// ---------- Plate Slash ----------
let slash = null;

function renderSlash() {
  loadFoodArt(); // detailed food art, drawn once into images
  stopSlash();
  const g = state.game;
  const coins = slashCoinsToday(g, today());
  screen.innerHTML = `
    <section class="slash">
      <header class="topbar"><button class="icon-btn" data-action="go" data-arg="food" aria-label="Back">${icons.back}</button><h1>Plate Slash</h1><span class="slash-coins" id="slash-coins">${icons.coin}${coins}/${SLASH.dailyCoins}</span></header>
      <div class="slash-stage" id="slash-stage">
        <canvas id="slash-canvas"></canvas>
        <div class="slash-hud" id="slash-hud" hidden><span class="sl-score dsp" id="sl-score">0</span><span class="sl-time" id="sl-time">60s</span><span class="sl-lives" id="sl-lives"></span></div>
        <div class="slash-over" id="slash-over">${slashIntro()}</div>
      </div>
    </section>`;
}

function slashIntro() {
  const g = state.game;
  const coins = slashCoinsToday(g, today());
  const best = (g.slash && g.slash.best) || 0;
  return `<div class="slash-card">
    <div class="sys-head">${icons.blade} Mini-game</div>
    <h2 class="dsp slash-title">Plate Slash</h2>
    <p class="small">Swipe through healthy food. Don't slice junk: it costs a life. The golden protein tub is a big bonus.</p>
    <div class="slash-legend">
      <div><span class="tiny good-text">Slice</span><div class="food-row">${GOOD_FOODS.map((id) => foodIcon(id, 32)).join('')}</div></div>
      <div><span class="tiny bad-text">Skip</span><div class="food-row">${JUNK_FOODS.map((id) => foodIcon(id, 32)).join('')}</div></div>
    </div>
    <p class="tiny muted">60 seconds, 3 lives. 1 coin per ${SLASH.coinPer} points, up to ${SLASH.dailyCoins} coins a day for the Level Up Zone (${Math.max(0, SLASH.dailyCoins - coins)} left today). No XP: training is what levels you up.</p>
    ${best ? `<p class="tiny">Best score: <b>${fmt(best)}</b></p>` : ''}
    <button class="btn btn-gold btn-block" data-action="slash-play">Play</button>
  </div>`;
}

function startSlash() {
  const stage = document.getElementById('slash-stage');
  const canvas = document.getElementById('slash-canvas');
  if (!stage || !canvas) return;
  stopSlash();
  const rect = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const game = new SlashGame({ width: rect.width, height: rect.height, seed: window.__SLASH_SEED__ || (Date.now() % 100000), onHud: slashHud, onEnd: slashEnd });
  slash = { game, ctx, raf: 0, last: performance.now(), lives: -1 };
  document.getElementById('slash-over').hidden = true;
  document.getElementById('slash-hud').hidden = false;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.onpointerdown = (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } game.pointerDown(...pos(e)); e.preventDefault(); };
  canvas.onpointermove = (e) => game.pointerMove(...pos(e));
  canvas.onpointerup = () => game.pointerUp();
  canvas.onpointercancel = () => game.pointerUp();
  game.start();
  const frame = (t) => {
    if (!slash || slash.game !== game) return;
    game.step(t - slash.last);
    slash.last = t;
    game.render(ctx);
    if (game.running) slash.raf = requestAnimationFrame(frame);
  };
  slash.raf = requestAnimationFrame(frame);
}

function stopSlash() {
  if (!slash) return;
  cancelAnimationFrame(slash.raf);
  slash = null;
}

function slashHud(h) {
  setText('sl-score', fmt(h.score));
  setText('sl-time', `${h.timeLeft}s`);
  if (slash && slash.lives !== h.lives) {
    slash.lives = h.lives;
    const el = document.getElementById('sl-lives');
    if (el) el.innerHTML = Array.from({ length: SLASH.lives }, (_, i) => `<i class="${i < h.lives ? 'on' : ''}">${icons.heart}</i>`).join('');
  }
}

function slashEnd(res) {
  const pay = paySlash(state.game, today(), res.score);
  persist();
  const over = document.getElementById('slash-over');
  const hud = document.getElementById('slash-hud');
  if (hud) hud.hidden = true;
  setText('slash-coins', '');
  const chip = document.getElementById('slash-coins');
  if (chip) chip.innerHTML = `${icons.coin}${slashCoinsToday(state.game, today())}/${SLASH.dailyCoins}`;
  if (!over) return;
  over.hidden = false;
  over.innerHTML = `<div class="slash-card">
    <div class="sys-head">${icons.blade} ${res.score > 0 && pay.isBest ? 'New best!' : 'Round over'}</div>
    <div class="dsp slash-score">${fmt(res.score)}</div>
    <div class="slash-stats"><span><b>${res.sliced}</b> sliced</span><span><b>${res.junk}</b> junk</span><span><b>${res.golden}</b> golden</span><span><b>${res.maxCombo}</b> best combo</span></div>
    <p class="small">${pay.coins > 0 ? `${icons.coin} <b class="gold-text">+${pay.coins} coins</b> for the Level Up Zone.` : pay.leftToday <= 0 ? 'Daily coin limit reached. Play for fun, or go train!' : `Score ${SLASH.coinPer} points for a coin.`}${pay.capped && pay.coins > 0 ? ' Daily limit reached.' : ''}</p>
    <button class="btn btn-gold btn-block" data-action="slash-play">Play again</button>
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="food">Back to Nutrition</button>
  </div>`;
}

// ==================== Warm-up and recovery ====================
let routineRun = null;

function routineDoneToday(kind) {
  const key = today();
  return state.activities.some((a) => a.kind === kind && a.day === key && a.xp > 0);
}

function routineRow(d, q) {
  const w = routineDoneToday('warmup');
  const rc = routineDoneToday('recovery');
  const qDone = q.tasks.filter((t) => t.done >= t.target).length;
  return `<section class="routine-row" aria-label="Daily routine">
    <button class="rr-item ${w ? 'done' : 'hot'}" data-action="go" data-arg="routine/warmup">${icons.stretch}<span><b>Warm-up</b><span class="tiny ${w ? 'good-text' : 'gold-text'}">${w ? 'Done' : `+${R.ROUTINE_RULE.warmup.xp} XP`}</span></span></button>
    <span class="rr-arrow">›</span>
    <div class="rr-item ${d.questDone ? 'done' : ''}">${icons.quest}<span><b>Quest</b><span class="tiny ${d.questDone ? 'good-text' : 'muted'}">${d.questDone ? 'Cleared' : `${qDone}/${q.tasks.length}`}</span></span></div>
    <span class="rr-arrow">›</span>
    <button class="rr-item ${rc ? 'done' : ''}" data-action="go" data-arg="routine/recovery">${icons.leaf}<span><b>Recovery</b><span class="tiny ${rc ? 'good-text' : 'gold-text'}">${rc ? 'Done' : `+${R.ROUTINE_RULE.recovery.xp} XP`}</span></span></button>
  </section>`;
}

function warmPrompt(back) {
  if (routineDoneToday('warmup') || ui.warmSkip === today()) return '';
  return `<section class="card warm-card"><div class="feature"><span class="feature-ic">${icons.stretch}</span><span class="grow"><h3>Warm up first?</h3><span class="tiny muted">About 3 minutes, +${R.ROUTINE_RULE.warmup.xp} XP, and your body thanks you.</span></span></div>
    <div class="row"><button class="btn btn-gold btn-small" data-action="warm-first" data-arg="${back}">Warm up</button><button class="btn btn-ghost btn-small" data-action="warm-skip">Skip today</button></div></section>`;
}

function routineTarget(st) {
  return st.kind === 'alternate' ? st.poses : st.pose;
}

function renderRoutine(kind) {
  renderRoutineView(kind);
  refreshChrome(); // the tab bar hides while the camera is on
}

function renderRoutineView(kind) {
  const rt = ROUTINES[kind];
  if (!rt) { go('home'); return; }
  if (!routineRun || routineRun.kind !== kind) {
    stopRoutineCamera();
    routineRun = { kind, phase: 'setup', facing: (routineRun && routineRun.facing) || 'user' };
  }
  const w = routineRun;
  if (w.phase === 'setup') {
    const done = routineDoneToday(kind);
    screen.innerHTML = `
      <section class="workout-setup">
        <header class="topbar"><button class="icon-btn" data-action="routine-exit" aria-label="Back">${icons.back}</button><h1>${rt.name}</h1><span></span></header>
        <section class="card routine-intro"><div class="row-between"><span class="chip ${done ? 'chip-good' : 'chip-gold'}">${done ? `${icons.check}Done today` : `+${rt.xp} XP once a day`}</span><span class="tiny muted">${rt.steps.length} steps</span></div><p class="small">${esc(rt.intro)}</p></section>
        <ol class="move-list">${rt.steps.map((st) => `<li><span class="move-fig">${figureSvg(routineTarget(st), 54)}</span><span class="grow"><b>${esc(st.name)}</b><span class="tiny muted">${st.kind === 'alternate' ? `${st.reps} times` : `Hold ${st.seconds} s`} · ${esc(st.tip)}</span></span></li>`).join('')}</ol>
        <ol class="steps-list">
          <li>Lean your phone upright at about waist height, 2 to 3 metres away.</li>
          <li>Face the camera. Your whole body, head to feet, should be in view.</li>
          <li>Match the dotted outline. When you line up it turns green and the move is captured.</li>
        </ol>
        <div class="card tip small">${icons.shield}<p>Video stays on your phone. Move gently and stop if anything hurts.</p></div>
        <button class="btn btn-primary btn-block" data-action="routine-camera">Start camera</button>
      </section>`;
    return;
  }
  if (w.phase === 'result') { renderRoutineResult(); return; }
  if (w.phase === 'error') {
    screen.innerHTML = `
      <section class="workout-setup">
        <header class="topbar"><button class="icon-btn" data-action="routine-exit" aria-label="Back">${icons.back}</button><h1>${rt.name}</h1><span></span></header>
        <div class="card notice bad"><p>${esc(w.error)}</p></div>
        <button class="btn btn-primary btn-block" data-action="routine-camera">Try again</button>
        <button class="btn btn-ghost btn-block" data-action="routine-exit">Back</button>
      </section>`;
    return;
  }
  const st = (w.runner && w.runner.step) || rt.steps[0];
  const idx = w.runner ? w.runner.stepIdx : 0;
  screen.innerHTML = `
    <section class="workout-live routine-live">
      <div class="wk-stage">
        <video id="wk-video" class="${w.facing === 'user' ? 'mirror' : ''}" playsinline muted autoplay></video>
        <canvas id="wk-canvas" class="${w.facing === 'user' ? 'mirror' : ''}"></canvas>
        <div class="wk-top">
          <button class="icon-btn glass" data-action="routine-finish" aria-label="Finish">${icons.close}</button>
          <div class="wk-title glass" id="rt-title">${rt.name} · ${idx + 1}/${rt.steps.length}</div>
          <button class="icon-btn glass" data-action="routine-flip" aria-label="Switch camera">${icons.flip}</button>
        </div>
        <div class="rt-pop" id="rt-pop"></div>
        <div class="rt-panel glass">
          <div class="rt-move"><span class="move-fig" id="rt-fig">${figureSvg(routineTarget(st), 52)}</span><span class="grow"><b id="rt-name">${esc(st.name)}</b><span class="tiny muted" id="rt-tip">${esc(st.tip)}</span></span><span class="rt-count dsp" id="rt-count">0</span></div>
          <div class="bar gold thin"><div class="bar-fill" id="rt-bar" style="width:0%"></div></div>
          <div class="row-between"><span class="wk-status" id="rt-status">${w.phase === 'loading' ? 'Starting camera' : 'Looking for you'}</span><button class="btn btn-ghost btn-small" data-action="routine-skip">Skip move</button></div>
        </div>
      </div>
    </section>`;
}

async function startRoutineCamera() {
  const w = routineRun;
  if (!w) return;
  stopRoutineCamera();
  w.phase = 'loading';
  w.runner = new RoutineRunner(ROUTINES[w.kind]);
  w.place = null;
  w.lastDetect = 0;
  renderRoutine(w.kind);
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'NotFoundError' });
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: w.facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (routineRun !== w) { stream.getTracks().forEach((t) => t.stop()); return; }
    w.stream = stream;
    const video = document.getElementById('wk-video');
    video.srcObject = stream;
    await video.play().catch(() => {});
    w.engine = await getPoseEngine();
    if (routineRun !== w || !w.stream) return;
    w.phase = 'live';
    setText('rt-status', 'Looking for you');
    routineLoop();
  } catch (e) {
    console.warn(e);
    stopRoutineCamera();
    if (routineRun !== w) return;
    w.phase = 'error';
    w.error = cameraErrorText(e);
    renderRoutine(w.kind);
  }
}

function stopRoutineCamera() {
  if (!routineRun) return;
  if (routineRun.raf) cancelAnimationFrame(routineRun.raf);
  routineRun.raf = 0;
  if (routineRun.stream) routineRun.stream.getTracks().forEach((t) => t.stop());
  routineRun.stream = null;
}

function routineLoop() {
  const w = routineRun;
  if (!w || w.phase !== 'live') return;
  w.raf = requestAnimationFrame(routineLoop);
  const video = document.getElementById('wk-video');
  if (!video || video.readyState < 2) return;
  const now = performance.now();
  if (now - w.lastDetect < 55) return;
  w.lastDetect = now;
  let lm = null;
  try { lm = w.engine.detect(video, now); } catch (e) { console.warn(e); }
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const res = w.runner.update(lm, now, vw / vh);
  drawRoutine(lm, video, res);
  if (res.event === 'capture') { beep(880, 60); vibrate(30); routinePop('Captured!'); }
  else if (res.event === 'step') { beep(660, 140); vibrate(60); routinePop(`Next: ${w.runner.step.name}`, 'big'); updateRoutineMove(); }
  else if (res.event === 'done') { beep(990, 220); vibrate(120); finishRoutine(); return; }
  updateRoutineHud(res);
}

function drawRoutine(lm, video, res) {
  drawPose(lm, video, res.match);
  const canvas = document.getElementById('wk-canvas');
  if (!canvas || !res.tpl) return;
  const ctx = canvas.getContext('2d');
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(cw / vw, ch / vh);
  routineRun.place = placeOutline(lm, routineRun.place, vw, vh);
  const st = routineRun.runner.step;
  const prog = routineRun.runner.progress();
  ctx.save();
  ctx.translate((cw - vw * scale) / 2, (ch - vh * scale) / 2);
  ctx.scale(scale, scale);
  drawOutline(ctx, res.tpl, routineRun.place, { matched: res.match, progress: st && st.kind === 'hold' && prog.need ? prog.have / prog.need : 0 });
  ctx.restore();
}

function updateRoutineHud(res) {
  const r = routineRun && routineRun.runner;
  if (!r || !r.step) return;
  const p = r.progress();
  setText('rt-count', p.label);
  const fill = document.getElementById('rt-bar');
  if (fill) fill.style.width = pct(p.need ? p.have / p.need : 0);
  setText('rt-status', !res.seen ? 'Step back: head to feet in view' : res.match ? (r.step.kind === 'hold' ? 'Hold it…' : 'Lined up!') : 'Match the dotted outline');
  const status = document.getElementById('rt-status');
  if (status) status.classList.toggle('ok', !!res.match);
}

function updateRoutineMove() {
  const r = routineRun && routineRun.runner;
  if (!r || !r.step) return;
  const rt = ROUTINES[routineRun.kind];
  setText('rt-title', `${rt.name} · ${r.stepIdx + 1}/${rt.steps.length}`);
  setText('rt-name', r.step.name);
  setText('rt-tip', r.step.tip);
  const fig = document.getElementById('rt-fig');
  if (fig) fig.innerHTML = figureSvg(routineTarget(r.step), 52);
}

function routinePop(text, cls = '') {
  const el = document.getElementById('rt-pop');
  if (!el) return;
  el.textContent = text;
  el.className = `rt-pop show ${cls}`;
  clearTimeout(routineRun && routineRun.popT);
  if (routineRun) routineRun.popT = setTimeout(() => { el.className = 'rt-pop'; }, 900);
}

function recordRoutine(kind, s) {
  const before = level();
  const key = today();
  const d = getDay(state, key);
  const check = R.validateRoutine(kind, s.moves, s.total, s.durationMs);
  let xp = 0;
  let reason = check.reason;
  if (check.ok) {
    const raw = R.ROUTINE_RULE[kind].xp;
    const already = (d.byKind[kind] || 0) >= R.capFor(kind);
    xp = applyXp(d, kind, raw);
    if (xp === 0) reason = already ? 'done_today' : 'capped';
    else if (xp < raw) reason = 'capped';
  }
  const act = { id: uuid(), day: key, at: Date.now(), kind, amount: s.moves, durationMs: Math.round(s.durationMs), confidence: 1, xp, reason, synced: false };
  state.activities.push(act);
  persist();
  syncSoon();
  return { act, levelBefore: before, levelAfter: level() };
}

function finishRoutine() {
  const w = routineRun;
  if (!w) return;
  if (w.phase !== 'live') { exitRoutine(); return; }
  stopRoutineCamera();
  const s = w.runner.summary(performance.now());
  if (s.moves === 0) { exitRoutine(); return; }
  const res = recordRoutine(w.kind, s);
  w.phase = 'result';
  w.result = { ...res, s };
  renderRoutine(w.kind);
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
  settleGame({ quiet: res.levelAfter > res.levelBefore });
}

function exitRoutine() {
  stopRoutineCamera();
  routineRun = null;
  const back = ui.afterRoutine;
  ui.afterRoutine = null;
  go(back || 'home');
}

function renderRoutineResult() {
  const w = routineRun;
  const r = w.result;
  const rt = ROUTINES[w.kind];
  const back = ui.afterRoutine;
  screen.innerHTML = `
    <section class="workout-setup routine-result">
      <header class="topbar"><button class="icon-btn" data-action="routine-exit" aria-label="Back">${icons.back}</button><h1>${rt.name}</h1><span></span></header>
      <section class="card result-hero ${r.act.xp > 0 ? 'gold' : ''}">
        <div class="rr-big dsp">${r.act.xp > 0 ? `+${r.act.xp} XP` : 'Done'}</div>
        <p class="small">${r.s.moves} of ${r.s.total} moves · ${formatDuration(r.s.durationMs)}</p>
        ${r.act.reason ? `<p class="small muted">${esc(R.REASON_TEXT[r.act.reason] || '')}</p>` : ''}
      </section>
      <p class="small center">${w.kind === 'warmup' ? 'Warmed up. Time to train!' : 'Nice cool-down. Drink some water.'}</p>
      ${back ? `<button class="btn btn-primary btn-block" data-action="routine-exit">${back.startsWith('dungeon') ? 'Back to the dungeon' : 'Back to training'}</button>` : ''}
      ${w.kind === 'warmup' && !back ? '<button class="btn btn-primary btn-block" data-action="go" data-arg="train">Start training</button>' : ''}
      <button class="btn btn-secondary btn-block" data-action="go" data-arg="home">Hub</button>
    </section>`;
}

// ---------- game screens ----------
function backBar(title, to = 'home', right = '<span></span>') {
  return `<header class="topbar"><button class="icon-btn" data-action="go" data-arg="${to}" aria-label="Back">${icons.back}</button><h1>${title}</h1>${right}</header>`;
}

function coinPill() {
  return `<button class="pill pill-warn" data-action="go" data-arg="shop">${icons.coin}${fmt(state.game.coins)}</button>`;
}

// class
function renderClass() {
  const g = state.game;
  const wait = G.classChangeWait(g);
  const picked = ui.pickClass || g.classId;
  const days = Math.ceil(wait / G.DAY_MS);
  screen.innerHTML = `
    ${backBar('Class', 'hero')}
    <p class="small muted">Your class sets what your hero is best at: damage, critical hits, or cutting boss healing and travelling the map. Every class earns XP the same way.${g.classId ? ' You can change class once every 7 days.' : ''}</p>
    ${wait > 0 ? `<section class="card notice"><p>You can change class again in ${days} ${days === 1 ? 'day' : 'days'}.</p></section>` : ''}
    ${classCards(picked, 'pick-class')}
    ${picked && picked !== g.classId && wait <= 0 ? `<button class="btn btn-primary btn-block" data-action="confirm-class">Become a ${G.CLASSES[picked].name}</button>` : ''}`;
}

// skills
function renderSkills() {
  const lvl = level();
  const g = state.game;
  const br = G.BRANCHES.find((b) => b.id === ui.skillBranch) || G.BRANCHES[0];
  const cls = G.CLASSES[g.classId];
  const left = G.skillPointsLeft(g, lvl);
  const nodes = G.SKILLS.filter((s) => s.branch === br.id);
  const rows = [0, 1, 2, 3].map((r) => nodes.filter((n) => n.row === r));
  const nodeHtml = (n) => {
    const st = G.skillStatus(state, lvl, n.id);
    return `<button class="node ${st.state} ${n.legendary ? 'legendary' : ''}" data-action="skill" data-arg="${n.id}">${st.state === 'locked' ? icons.lock : n.legendary ? icons.star : icons.hex}<b>${esc(n.name)}</b><span class="tiny">${st.state === 'unlocked' ? 'Unlocked' : st.state === 'ready' ? 'Ready' : `Lv ${n.level}`}</span></button>`;
  };
  const linkOn = (r) => rows[r].some((n) => g.skills.includes(n.id));
  screen.innerHTML = `
    ${backBar('Skill tree', 'hero', `<span class="chip ${left ? 'chip-gold' : ''}">${left} point${left === 1 ? '' : 's'}</span>`)}
    <div class="seg">${G.BRANCHES.map((b) => `<button class="${b.id === br.id ? 'active' : ''}" data-action="skill-branch" data-arg="${b.id}">${b.name}</button>`).join('')}</div>
    <section class="card">
      <div class="row-between"><h2 style="margin:0;color:${br.color}">${br.name} branch</h2><span class="tiny muted">Each skill: ${br.effectText}${cls && cls.branches.includes(br.id) ? ' (×1.5 for your class)' : ''}</span></div>
      <div class="tree">
        ${rows.map((row, i) => `${i ? `<div class="tree-link ${linkOn(i - 1) ? 'on' : ''}"></div>` : ''}<div class="tree-row">${row.map(nodeHtml).join('')}</div>`).join('')}
      </div>
    </section>
    <p class="tiny muted center">You get a skill point every 2 levels. A skill also needs enough lifetime training in its branch. Push raises your damage, Legs cuts boss healing, Core adds critical hits and Cardio stretches your runs on the world map. Skills never change XP.</p>`;
}

function openSkill(id) {
  const lvl = level();
  const st = G.skillStatus(state, lvl, id);
  const s = st.skill;
  if (!s) return;
  const br = G.BRANCHES.find((b) => b.id === s.branch);
  const unit = (k) => ({ pushup: 'push-ups', squat: 'squats', situp: 'sit-ups', plank: 'plank seconds', km: 'km run or walked' }[k]);
  const parents = s.parents.map((p) => G.SKILLS.find((x) => x.id === p).name);
  openModal(`
    <div class="confirm">
      <div class="sys-head" style="color:${br.color}">${br.name} skill</div>
      <h2 style="justify-content:center;font-size:22px;color:var(--text);letter-spacing:.04em">${esc(s.name)}</h2>
      <p class="small muted">${esc(s.how)}</p>
      <p class="small">Effect: <b>${esc(br.effectText)}</b>${G.CLASSES[state.game.classId] && G.CLASSES[state.game.classId].branches.includes(br.id) ? ' <span class="gold-text">(×1.5 for your class)</span>' : ''}</p>
      ${st.state === 'unlocked' ? '<span class="chip chip-good">Unlocked</span>' : `
        <div style="width:100%;text-align:left">
          <div class="trial-req ${st.levelOk ? 'done' : ''}">${st.levelOk ? icons.check : icons.lock}<span>Level ${s.level}</span><span class="tiny muted">Lv ${lvl}</span></div>
          ${st.needs.map((n) => `<div class="trial-req ${n.ok ? 'done' : ''}">${n.ok ? icons.check : icons.lock}<span>${fmt(n.need)} ${unit(n.key)} in total</span><span class="tiny muted">${fmt(Math.floor(n.have))}</span></div>`).join('')}
          ${parents.length ? `<div class="trial-req ${st.parentOk ? 'done' : ''}">${st.parentOk ? icons.check : icons.lock}<span>${parents.length > 1 ? `${esc(parents.join(' or '))} first` : `${esc(parents[0])} first`}</span><span></span></div>` : ''}
          <div class="trial-req ${st.pointOk ? 'done' : ''}">${st.pointOk ? icons.check : icons.lock}<span>1 skill point</span><span class="tiny muted">${G.skillPointsLeft(state.game, lvl)} left</span></div>
        </div>
        <button class="btn btn-gold btn-block" data-action="unlock-skill" data-arg="${s.id}" ${st.state === 'ready' ? '' : 'disabled'}>Unlock skill</button>`}
      <button class="btn btn-ghost btn-block" data-action="modal-close">Close</button>
    </div>`);
}

// quests
function renderQuests() {
  const tab = ui.questTab;
  const c = gameContext();
  const tabs = [['story', 'Story'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['side', 'Side']];
  let body = '';
  if (tab === 'story') {
    const list = G.chapters(c);
    const current = list.find((x) => !x.claimed);
    body = list.map((ch, i) => {
      if (ch.claimed) {
        return `<section class="card muted-card"><div class="row-between"><div><div class="chapter-no">Chapter ${i + 1}</div><h3>${esc(ch.name)}</h3></div><span class="chip chip-good">${icons.check}Cleared</span></div></section>`;
      }
      if (ch !== current) {
        return `<section class="card muted-card"><div class="row-between"><div><div class="chapter-no" style="color:var(--dim)">Chapter ${i + 1}</div><h3 class="dim">${esc(ch.name)}</h3></div><span class="chip">${icons.lock}Locked</span></div></section>`;
      }
      return `<section class="card gold">
        <div class="chapter-head"><div><div class="chapter-no">Chapter ${i + 1} · in progress</div><h3 style="font-size:22px">${esc(ch.name)}</h3></div><span class="chip chip-gold">${ch.done} / ${ch.stepsList.length}</span></div>
        <p class="story">${esc(ch.story)}</p>
        ${ch.stepsList.map((st) => `<div class="qstep ${st.done ? 'done' : ''}"><span class="qbox">${st.done ? icons.check : ''}</span><span class="qlabel">${esc(st.label)}</span><span class="qprog">${st.need > 1 ? `${fmt(st.have)} / ${fmt(st.need)}` : ''}</span></div>`).join('')}
        <div class="reward-line"><span class="tiny muted">Reward</span>${rewardChips(ch.reward)}</div>
        ${ch.complete ? `<button class="btn btn-gold btn-block" data-action="claim-chapter" data-arg="${ch.id}">Claim reward</button>` : ''}
      </section>`;
    }).join('');
  } else if (tab === 'daily') {
    const d = getDay(state, today());
    const q = R.questProgress(d, rankIndex());
    body = `<section class="card quest ${d.questDone ? 'done' : ''}">
      <div class="row-between"><h2 style="margin:0">Daily quest</h2>${d.questDone ? '<span class="chip chip-good">Cleared</span>' : `<span class="timer">${icons.clock}${untilMidnight().slice(0, 5)}</span>`}</div>
      ${questRows(q)}
      <div class="q-foot"><span class="muted">Reward</span><b>${QUEST_REWARD_TEXT}</b></div>
      ${d.questDone ? '' : '<button class="btn btn-primary btn-block" data-action="go" data-arg="train">Train now</button>'}
    </section>
    <p class="tiny muted center">The daily quest grows with your rank. Clearing it keeps your streak alive.</p>`;
  } else {
    const list = tab === 'weekly' ? G.weekly(c) : G.side(c);
    body = `<section class="card">
      ${tab === 'weekly' ? '<div class="row-between"><h2 style="margin:0">This week</h2><span class="tiny muted">Resets on Monday</span></div>' : '<h2>Side quests</h2>'}
      ${list.map((q) => `<div class="quest-item">
        <div class="row-between"><span>${esc(q.label)}</span><span class="tiny muted num">${q.unit === 'km' ? q.have.toFixed(1) : fmt(q.have)} / ${fmt(q.need)}${q.unit ? ` ${q.unit}` : ''}</span></div>
        ${bar(q.have / q.need, q.done ? 'good thin' : 'thin')}
        <div class="row-between"><span class="reward-line" style="margin:2px 0 0">${rewardChips(q.reward)}</span>${q.claimed ? '<span class="chip chip-good">Claimed</span>' : q.done ? `<button class="btn btn-gold btn-small" data-action="claim-${tab}" data-arg="${q.id}">Claim</button>` : ''}</div>
      </div>`).join('')}
    </section>`;
  }
  const al = alerts();
  screen.innerHTML = `
    <header class="topbar"><h1>Quest log</h1>${coinPill()}</header>
    <div class="seg">${tabs.map(([id, label]) => `<button class="${tab === id ? 'active' : ''}" data-action="quest-tab" data-arg="${id}">${label}</button>`).join('')}</div>
    ${body}
    ${al.quests && tab !== 'story' && tab !== 'weekly' && tab !== 'side' ? `<p class="tiny gold-text center">You have quest rewards to claim.</p>` : ''}`;
}

// dungeons
function dungeonFor(id) {
  if (id === 'tower') return G.towerDungeon(G.towerFloor(state.game));
  if (id === 'weekly') return G.weeklyDungeon(R.weekStartKey(today()), level());
  return G.dungeonById(id);
}

function dungeonOpen(d, lvl) {
  if (d.tower) return lvl >= G.TOWER_LEVEL;
  if (d.weekly) return lvl >= G.WEEKLY_LEVEL;
  return G.dungeonUnlocked(d, lvl);
}

function dungeonNeedLevel(d) {
  if (d.tower) return G.TOWER_LEVEL;
  if (d.weekly) return G.WEEKLY_LEVEL;
  return Math.max(d.level, G.TIERS[d.tier].level);
}

const KIND_WORDS = { pushup: 'push-ups', squat: 'squats', situp: 'sit-ups', plank: 'seconds of plank' };

function forYou(d) {
  if (d.kind === 'run') return '';
  const n = G.repsFor(state, level(), d);
  const word = KIND_WORDS[d.kind];
  return `About ${n} ${n === 1 && /s$/.test(word) && d.kind !== 'plank' ? word.replace(/s$/, '') : word} for you now`;
}

function renderDungeons() {
  const lvl = level();
  const g = state.game;
  const tier = ui.dgTier;
  const keys = G.keysLeft(g, today());
  const list = G.DUNGEONS.filter((d) => d.tier === tier);
  const tierOpen = lvl >= G.TIERS[tier].level;
  const tower = G.towerDungeon(G.towerFloor(g));
  const wk = G.weeklyDungeon(R.weekStartKey(today()), lvl);
  const wkDone = g.weeklyDone.includes(wk.week);
  const special = (d, route, label, sub, chip) => {
    const open = dungeonOpen(d, lvl);
    return `<button class="card dg ${open ? '' : 'locked'}" data-action="go" data-arg="dungeon/${route}">
      <span class="dg-mon">${open ? monsterSvg({ family: d.family, color: d.color, boss: true, size: 56 }) : icons.lock}</span>
      <span class="dg-body"><span class="hd" style="font-size:11px">${label}</span><h3>${esc(d.name)}</h3><span class="tiny muted">${open ? esc(sub) : `Opens at level ${dungeonNeedLevel(d)}`}</span><span class="dg-meta">${chip}</span></span>
    </button>`;
  };
  screen.innerHTML = `
    <header class="topbar"><h1>Dungeons</h1>${coinPill()}</header>
    <section class="card">
      <div class="row-between"><div><h2 style="margin:0 0 4px">Daily keys</h2><span class="tiny muted">Each attempt uses a key. Keys refill at midnight.</span></div>${keyIcons(keys)}</div>
    </section>
    ${special(tower, 'tower', 'Endless Tower', `Floor ${tower.floor} · ${forYou(tower)}`, `<span class="chip chip-cyan">Best floor ${g.tower.best}</span>${tower.chest ? `<span class="chip" style="color:${G.CHESTS[tower.chest].color};border-color:${G.CHESTS[tower.chest].color}88">${icons.chest}${tower.chest}</span>` : ''}`)}
    ${special(wk, 'weekly', 'Weekly dungeon · new boss every Monday', forYou(wk), wkDone ? '<span class="chip chip-good">Reward collected this week</span>' : `<span class="chip chip-gold">${icons.coin}${G.WEEKLY_COINS}</span><span class="chip" style="color:${G.CHESTS[wk.chest].color};border-color:${G.CHESTS[wk.chest].color}88">${icons.chest}${wk.chest}</span>`)}
    <div class="seg">${Object.entries(G.TIERS).map(([id, t]) => `<button class="${tier === id ? 'active' : ''}" data-action="dg-tier" data-arg="${id}">${t.name}</button>`).join('')}</div>
    ${tierOpen ? '' : `<section class="card notice"><p>${G.TIERS[tier].name} dungeons open at level ${G.TIERS[tier].level}.</p></section>`}
    ${list.map((d) => {
      const open = G.dungeonUnlocked(d, lvl);
      const rec = g.dungeons[d.id];
      return `<button class="card dg ${open ? '' : 'locked'}" data-action="go" data-arg="dungeon/${d.id}">
        <span class="dg-mon">${open ? (d.kind === 'run' ? `<span class="dg-ic" style="color:${d.color}">${icons.run}</span>` : monsterSvg({ family: d.family, color: d.color, boss: true, size: 56 })) : icons.lock}</span>
        <span class="dg-body">
          <h3>${esc(d.name)}</h3>
          <span class="tiny muted">${esc(G.dungeonGoal(d))}</span>
          ${open && d.kind !== 'run' ? `<span class="tiny cyan-text">${forYou(d)}</span>` : ''}
          <span class="dg-meta">${open ? '' : `<span class="chip">Level ${dungeonNeedLevel(d)}</span>`}<span class="chip" style="color:${G.CHESTS[d.chest].color};border-color:${G.CHESTS[d.chest].color}88">${icons.chest}${d.chest}</span>${d.story ? '<span class="chip chip-gold">Story boss</span>' : ''}${rec ? `<span class="chip chip-good">${rec.clears}× cleared · best ${formatDuration(rec.bestMs)}</span>` : ''}</span>
        </span>
      </button>`;
    }).join('')}
    <p class="tiny muted center">Dungeons give coins and chests (a chest on the first clear). XP comes from the reps themselves, as always.</p>`;
}

function renderDungeonBrief(id) {
  const d = dungeonFor(id);
  if (!d) { go('dungeons'); return; }
  const lvl = level();
  const g = state.game;
  const open = dungeonOpen(d, lvl);
  const keys = G.keysLeft(g, today());
  const rec = d.tower || d.weekly ? null : g.dungeons[d.id];
  const tierInfo = G.TIERS[d.tier];
  const runBusy = d.kind === 'run' && (native.available ? native.runActive() : webRun.active());
  const p = G.proficiency(state, lvl);
  let action;
  if (!open) action = `<button class="btn btn-primary btn-block" disabled>Reach level ${dungeonNeedLevel(d)}</button>`;
  else if (keys <= 0) action = '<button class="btn btn-primary btn-block" disabled>No keys left today</button>';
  else if (runBusy) action = '<button class="btn btn-primary btn-block" disabled>Finish your current run first</button>';
  else action = `<button class="btn btn-red btn-block" data-action="dg-enter" data-arg="${d.tower ? 'tower' : d.weekly ? 'weekly' : d.id}">${icons.sword} Enter dungeon</button>`;
  const reward = d.tower
    ? { coins: G.towerCoins(d.floor), chest: d.chest }
    : d.weekly ? (g.weeklyDone.includes(d.week) ? null : { coins: G.WEEKLY_COINS, chest: d.chest })
      : (rec ? { coins: Math.round(tierInfo.coins / 2) } : { coins: tierInfo.coins + tierInfo.first, chest: d.chest });
  const healText = d.heal === 'regen' ? 'heals when you pause for more than 2.5 seconds' : d.heal === 'surge' ? 'heals a chunk every 25 seconds' : '';
  screen.innerHTML = `
    ${backBar(esc(d.name), 'dungeons')}
    <section class="card red">
      <div class="brief-boss">
        ${d.kind === 'run' ? `<span style="color:${d.color}">${icons.run.replace('class="ico"', 'class="ico" style="width:64px;height:64px"')}</span>` : monsterSvg({ family: d.family, color: d.color, boss: true, size: 130 })}
        <span class="hd" style="color:#fb7185">${d.tower ? `Endless Tower · floor ${d.floor}` : d.weekly ? 'Weekly boss' : `${tierInfo.name} dungeon`}</span>
        <h3 style="font-size:26px;color:var(--text)">${esc(d.boss)}</h3>
        <span class="small muted">${esc(G.dungeonGoal(d))}</span>
      </div>
      <div class="brief-grid">
        ${d.kind === 'run'
          ? `<div><span class="tiny muted">Distance</span><b>${d.target / 1000} km</b></div>`
          : `<div><span class="tiny muted">Boss health</span><b>${fmt(G.bossHp(d))}</b></div>`}
        <div><span class="tiny muted">Time</span><b>${formatDuration(d.limitSec * 1000)}</b></div>
        <div><span class="tiny muted">Keys</span><b>${keys} / ${G.KEYS_PER_DAY}</b></div>
      </div>
      ${d.kind !== 'run' ? `<p class="small" style="margin:10px 0 0;text-align:center"><span class="cyan-text">${forYou(d)}</span><br><span class="tiny muted">Your hit: ${fmt(G.damagePerRep(state, lvl, d.kind))} · critical hits ${Math.round(p.crit * 100)}% · boss healing cut ${Math.round(p.healCut * 100)}%</span></p>` : ''}
    </section>
    <section class="card">
      <h2>Rewards</h2>
      <div class="reward-line" style="margin:0">${reward ? rewardChips(reward) : '<span class="tiny muted">Weekly reward already collected. You can still fight it for practice.</span>'}${!d.tower && !d.weekly && rec ? '<span class="tiny muted">Repeat clear: half coins, no chest</span>' : ''}</div>
      <ul class="plain-list small" style="margin-top:10px">
        ${d.kind === 'run'
          ? '<li>Your moving time counts, so stops at traffic lights do not.</li><li>The run must count: your steps have to match the distance, so cycling or riding does not clear it.</li>'
          : `<li>The timer starts when the camera first sees you.</li><li>Every rep hits the boss. Bring its health to zero before the time runs out.</li>${healText ? `<li>This boss ${healText}. Legs skills, Endurance and the Runner class cut its healing.</li>` : ''}<li>The set must count (not too fast) to clear the dungeon.</li>`}
        <li>Your XP counts whether you win or lose.</li>
      </ul>
      ${rec ? `<p class="tiny muted" style="margin:8px 0 0">Cleared ${rec.clears} ${rec.clears === 1 ? 'time' : 'times'}. Best: ${formatDuration(rec.bestMs)}.</p>` : ''}
    </section>
    ${action}`;
}

function enterDungeon(id) {
  const d = dungeonFor(id);
  if (!d || !dungeonOpen(d, level()) || G.keysLeft(state.game, today()) <= 0) return;
  if (d.kind === 'run') {
    ui.pendingRunDungeon = d.id;
    location.hash = '#/run';
    return;
  }
  stopCamera();
  workout = { kind: d.kind, phase: 'setup', facing: (workout && workout.facing) || 'user', dungeon: d };
  go(`workout/${d.kind}`);
}

// chests
function chestArt(tier, open = false) {
  const c = G.CHESTS[tier] || G.CHESTS.bronze;
  return `<svg class="chest-art ${open ? 'open' : ''}" viewBox="0 0 128 108" aria-hidden="true">
    <defs><radialGradient id="cg-${tier}" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="${c.color}" stop-opacity=".55"/><stop offset="1" stop-color="${c.color}" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="64" cy="54" rx="62" ry="50" fill="url(#cg-${tier})"/>
    ${open ? `<path d="M22 46 L30 18 H98 L106 46" fill="#141631" stroke="${c.color}" stroke-width="3" transform="translate(0,-14) rotate(-8 64 46)"/><path d="M40 40 L50 6 M64 38 V2 M88 40 L78 6" stroke="${c.color}" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>` : `<path d="M22 46 L30 22 H98 L106 46 Z" fill="#141631" stroke="${c.color}" stroke-width="3"/>`}
    <rect x="22" y="46" width="84" height="48" rx="3" fill="#10122a" stroke="${c.color}" stroke-width="3"/>
    <path d="M22 62 H106" stroke="${c.color}" stroke-width="2" opacity=".6"/>
    <rect x="56" y="54" width="16" height="18" rx="2" fill="${c.color}"/>
    <circle cx="64" cy="62" r="2.6" fill="#10122a"/>
  </svg>`;
}

function lootRow(x) {
  if (x.type === 'coins') return `<div class="loot" style="border-color:rgba(255,200,87,.5)">${icons.coin.replace('class="ico"', 'class="ico" style="color:var(--gold)"')}<span class="grow"><b>${fmt(x.amount)} coins</b></span></div>`;
  if (x.type === 'shield') return `<div class="loot" style="border-color:rgba(34,211,238,.5)">${icons.shield.replace('class="ico"', 'class="ico" style="color:var(--accent-2)"')}<span class="grow"><b>Streak shield</b><div class="tiny muted">Saves your streak on a missed day</div></span></div>`;
  const it = G.itemById(x.id);
  const rc = G.RARITY[it.rarity];
  return `<div class="loot" style="border-color:${rc.color}88">${itemArt(it, 34)}<span class="grow"><b>${esc(it.name)}</b><div class="rar" style="color:${rc.color}">${rc.name} ${esc(G.SLOTS.find((s) => s.id === it.slot).name)}</div></span>${x.dupe ? `<span class="tiny muted">Already owned: +${x.coins} coins</span>` : '<span class="chip chip-good">New</span>'}</div>`;
}

function renderChest() {
  const g = state.game;
  const last = ui.lastLoot;
  const next = g.pending[0];
  const counts = g.pending.reduce((m, c) => ({ ...m, [c.tier]: (m[c.tier] || 0) + 1 }), {});
  let body;
  if (last) {
    body = `<section class="card" style="border-color:${G.CHESTS[last.tier].color}">
      <div class="chest-stage">${chestArt(last.tier, true)}<h3>${G.CHESTS[last.tier].name}</h3>${last.source ? `<span class="tiny muted">From: ${esc(last.source)}</span>` : ''}</div>
      <div class="loot-list">${last.loot.map(lootRow).join('')}</div>
    </section>
    ${next ? `<button class="btn btn-gold btn-block" data-action="open-chest">Open next (${g.pending.length} left)</button>` : ''}
    <button class="btn ${next ? 'btn-ghost' : 'btn-primary'} btn-block" data-action="go" data-arg="gear">See your gear</button>`;
  } else if (next) {
    body = `<section class="card" style="border-color:${G.CHESTS[next.tier].color}">
      <div class="chest-stage">${chestArt(next.tier)}<h3>${G.CHESTS[next.tier].name}</h3>${next.source ? `<span class="tiny muted">From: ${esc(next.source)}</span>` : ''}</div>
    </section>
    <button class="btn btn-gold btn-block" data-action="open-chest">${icons.chest} Open chest</button>
    <p class="tiny muted center">Waiting: ${Object.entries(counts).map(([t, n]) => `${n} ${t}`).join(', ')}</p>`;
  } else {
    body = `<section class="card muted-card center"><div class="chest-stage">${chestArt('bronze')}</div><p class="muted small">No chests waiting. Earn them from daily quests, level ups, dungeons, story chapters and the world map.</p></section>`;
  }
  screen.innerHTML = `
    ${backBar('Chests', 'home', coinPill())}
    ${body}
    <p class="tiny muted center">Chests hold coins, streak shields and gear for your avatar. Gear changes your look only.</p>`;
}

// gear
function renderGear() {
  const g = state.game;
  const slot = ui.gearSlot;
  const owned = g.items.map(G.itemById).filter(Boolean).filter((it) => slot === 'all' || it.slot === slot);
  const order = Object.keys(G.RARITY);
  owned.sort((a, b) => order.indexOf(b.rarity) - order.indexOf(a.rarity));
  const total = G.ITEMS.filter((it) => slot === 'all' || it.slot === slot).length;
  const pad = Math.max(0, (4 - (owned.length % 4)) % 4) + (owned.length ? 0 : 4);
  screen.innerHTML = `
    ${backBar('Gear', 'hero', coinPill())}
    <section class="card" style="display:flex;gap:16px;align-items:center">
      ${heroPic(96)}
      <div class="grow">
        <h3>${esc(state.profile.name)}</h3>
        ${G.SLOTS.map((sl) => { const it = G.itemById(g.equipped[sl.id]); return `<div class="tiny"><span class="muted">${sl.name}:</span> ${it ? `<span style="color:${G.RARITY[it.rarity].color}">${esc(it.name)}</span>` : '<span class="dim">empty</span>'}</div>`; }).join('')}
      </div>
    </section>
    <div class="seg">${[['all', 'All'], ...G.SLOTS.map((s) => [s.id, s.name])].map(([id, label]) => `<button class="${slot === id ? 'active' : ''}" data-action="gear-slot" data-arg="${id}">${label}</button>`).join('')}</div>
    <div class="row-between" style="margin:0 2px 8px"><span class="tiny muted">${owned.length} of ${total} collected</span><a href="#/shop" class="tiny">Shop</a></div>
    <div class="inv-grid">
      ${owned.map((it) => `<button class="inv" data-action="item" data-arg="${it.id}" style="border-color:${G.RARITY[it.rarity].color}">${g.equipped[it.slot] === it.id ? '<span class="eq">ON</span>' : ''}${itemArt(it, 34)}<span>${esc(it.name)}</span></button>`).join('')}
      ${'<div class="inv empty"></div>'.repeat(pad)}
    </div>
    ${owned.length ? '' : '<p class="small muted center" style="margin-top:12px">No gear here yet. Open chests or visit the shop.</p>'}
    <p class="tiny muted center" style="margin-top:12px">Gear changes how your avatar looks. It never changes XP or stats.</p>`;
}

function openItem(id) {
  const it = G.itemById(id);
  if (!it) return;
  const g = state.game;
  const rc = G.RARITY[it.rarity];
  const on = g.equipped[it.slot] === it.id;
  const own = g.items.includes(it.id);
  const preview = avatarSvg({ color: state.profile.color, equipped: { ...g.equipped, [it.slot]: it.id }, classId: g.classId, size: 96 });
  openModal(`
    <div class="confirm">
      <div class="sys-head" style="color:${rc.color}">${rc.name} ${esc(G.SLOTS.find((s) => s.id === it.slot).name)}</div>
      ${preview}
      <h2 style="justify-content:center;font-size:22px;color:var(--text);letter-spacing:.04em">${esc(it.name)}</h2>
      ${own ? (on ? `<button class="btn btn-secondary btn-block" data-action="unequip" data-arg="${it.slot}">Take off</button>` : `<button class="btn btn-primary btn-block" data-action="equip" data-arg="${it.id}">Wear it</button>`) : '<p class="small muted">Not owned yet.</p>'}
      <button class="btn btn-ghost btn-block" data-action="modal-close">Close</button>
    </div>`);
}

// shop
function renderShop() {
  const g = state.game;
  const day = today();
  const deals = G.dailyDeals(day);
  const order = Object.keys(G.RARITY);
  const items = G.ITEMS.filter((it) => it.source === 'chest').sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
  const row = (it) => {
    const own = g.items.includes(it.id);
    const price = G.priceOf(it.id, day);
    const base = G.RARITY[it.rarity].price;
    const rc = G.RARITY[it.rarity];
    return `<div class="shop-item">
      <span class="shop-art" style="border-color:${rc.color}">${itemArt(it, 34)}</span>
      <span class="grow"><b>${esc(it.name)}</b>${deals.includes(it.id) ? ' <span class="deal">25% off</span>' : ''}<div class="rar" style="color:${rc.color}">${rc.name} ${esc(G.SLOTS.find((s) => s.id === it.slot).name)}</div></span>
      ${own ? '<span class="chip chip-good">Owned</span>' : price == null ? `<span class="chip" style="color:${rc.color};border-color:${rc.color}88">${icons.chest}Legend chests</span>` : `<button class="btn btn-secondary btn-small" data-action="buy" data-arg="${it.id}" ${g.coins >= price ? '' : 'disabled'}><span class="price">${price < base ? `<s>${fmt(base)}</s>` : ''}${icons.coin}${fmt(price)}</span></button>`}
    </div>`;
  };
  screen.innerHTML = `
    ${backBar('Shop', 'home', coinPill())}
    <section class="card plain"><div class="no-money">${icons.shield}<span>No real money here, ever. Everything is bought with coins you earn by training: quests, dungeons, battles, level ups and achievements.</span></div></section>
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Daily deals</h2><span class="tiny muted">New deals at midnight</span></div>
      ${deals.map((id) => row(G.itemById(id))).join('')}
    </section>
    <section class="card">
      <h2>Streak shield</h2>
      <div class="shop-item">
        <span class="shop-art" style="border-color:var(--accent-2)">${icons.shield.replace('class="ico"', 'class="ico" style="width:30px;height:30px;color:var(--accent-2)"')}</span>
        <span class="grow"><b>Streak shield</b><div class="tiny muted">Used by itself when you miss a day your rest day does not cover. You have ${g.shields}.</div></span>
        <button class="btn btn-secondary btn-small" data-action="buy" data-arg="shield" ${g.coins >= G.SHIELD_PRICE ? '' : 'disabled'}><span class="price">${icons.coin}${G.SHIELD_PRICE}</span></button>
      </div>
    </section>
    <section class="card">
      <h2>All gear</h2>
      ${items.map(row).join('')}
    </section>
    <p class="tiny muted center">Mythic gear only drops from Legend chests. Some gear only comes from story chapters.</p>`;
}

function confirmBuy(id) {
  const day = today();
  const price = G.priceOf(id, day);
  const name = id === 'shield' ? 'a streak shield' : G.itemById(id).name;
  openModal(`
    <div class="confirm">
      <div class="sys-head">${icons.bag} Shop</div>
      <h2 style="justify-content:center;color:var(--text);font-size:20px;letter-spacing:.04em">Buy ${esc(name)}?</h2>
      <p class="small muted">${coinText(price)} coins. You have ${fmt(state.game.coins)}.</p>
      <button class="btn btn-gold btn-block" data-action="buy-confirm" data-arg="${esc(id)}">Buy</button>
      <button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button>
    </div>`);
}

// achievements
function renderAchievements() {
  const c = gameContext();
  const list = G.achievementList(c);
  const done = list.filter((a) => a.earned).length;
  const titleList = G.titles(state);
  screen.innerHTML = `
    ${backBar('Achievements', 'hero', `<span class="chip chip-gold">${done} / ${list.length}</span>`)}
    <section class="card">
      <div class="row-between"><h2 style="margin:0">Title</h2><button class="btn btn-secondary btn-small" data-action="pick-title">${titleList.length ? 'Change' : 'None yet'}</button></div>
      <p class="small" style="margin:6px 0 0">${G.titleName(state) ? `<span class="gold-text">${esc(G.titleName(state))}</span>` : '<span class="muted">No title shown</span>'} <span class="tiny muted">· ${titleList.length} unlocked</span></p>
    </section>
    <div class="ach-grid">
      ${list.map((a) => {
        const rc = G.RARITY[a.rarity];
        return `<button class="ach ${a.earned ? 'earned' : ''}" data-action="ach" data-arg="${a.id}" style="${a.earned ? `border-color:${rc.color}` : ''}">
          ${(a.earned ? icons.trophy : icons.lock).replace('class="ico"', `class="ico" style="color:${a.earned ? rc.color : 'var(--dim)'}"`)}
          <b>${esc(a.name)}</b>
          <span class="rar" style="color:${a.earned ? rc.color : 'var(--dim)'}">${rc.name}</span>
          ${a.earned ? '' : bar(a.have / a.need, 'thin')}
        </button>`;
      }).join('')}
    </div>`;
}

function openAchievement(id) {
  const a = G.achievementList(gameContext()).find((x) => x.id === id);
  if (!a) return;
  const rc = G.RARITY[a.rarity];
  openModal(`
    <div class="confirm">
      <div class="sys-head" style="color:${rc.color}">${rc.name} achievement</div>
      ${icons.trophy.replace('class="ico"', `class="ico" style="width:56px;height:56px;color:${a.earned ? rc.color : 'var(--dim)'}"`)}
      <h2 style="justify-content:center;font-size:22px;color:var(--text);letter-spacing:.04em">${esc(a.name)}</h2>
      <p class="small muted">${esc(a.desc)}</p>
      ${a.earned ? `<span class="chip chip-good">${icons.check}Earned ${new Date(a.at).toLocaleDateString('en-IN')}</span>` : `<div style="width:100%">${bar(a.have / a.need, 'gold')}<div class="tiny muted">${typeof a.have === 'number' && a.have % 1 ? a.have.toFixed(1) : fmt(a.have)} / ${fmt(a.need)}</div></div>`}
      <div class="reward-line" style="justify-content:center">${rewardChips({ coins: G.ACH_COINS[a.rarity] })}${a.title ? `<span class="chip chip-violet">${icons.crown}Title: ${esc(a.title)}</span>` : ''}</div>
      <button class="btn btn-ghost btn-block" data-action="modal-close">Close</button>
    </div>`);
}

// world map
function renderMap() {
  const m = G.mapProgress(state);
  const factor = G.mapDistanceFactor(state);
  const cur = m.current ? m.current.km : 0;
  const seg = m.next ? Math.max(0.1, m.next.km - cur) : 1;
  const nm = m.nextMilestone;
  screen.innerHTML = `
    ${backBar('World map', 'home', coinPill())}
    <section class="card">
      <div class="row-between"><div><div class="hd" style="font-size:11px">Distance travelled</div><div class="dsp" style="font-size:34px;margin-top:4px">${m.km.toFixed(1)} <span class="small muted" style="font-family:system-ui">of ${fmt(G.ZONES[G.ZONES.length - 1].km)} km</span></div></div>${icons.map.replace('class="ico"', 'class="ico" style="width:40px;height:40px;color:var(--accent-2)"')}</div>
      ${bar(m.km / G.ZONES[G.ZONES.length - 1].km, 'cyan thin')}
      ${m.next ? `${bar((m.km - cur) / seg, 'gold')}<div class="row-between tiny"><span class="muted">${Math.max(0, m.next.km - m.km).toFixed(1)} km to ${esc(m.next.name)}</span>${nm ? `<span class="gold-text">Next reward at ${nm.km} km</span>` : ''}</div>` : '<p class="small gold-text">You have explored the whole map.</p>'}
      <p class="tiny muted" style="margin:6px 0 0">Every GPS run and walk moves you along the map. Small rewards are paid every few km.${factor > 1 ? ` Your class and Cardio skills make each km count ${Math.round((factor - 1) * 100)}% further.` : ''}</p>
    </section>
    <section class="card">
      <div class="map-wrap">
        ${m.zones.map((z) => `<div class="zone ${z.reached ? 'reached' : ''} ${m.current && m.current.id === z.id ? 'here' : ''}">
          <span class="zone-pin">${z.reached ? (m.current && m.current.id === z.id ? icons.star : icons.check) : icons.lock}</span>
          <span class="zone-body"><h3>${esc(z.name)}</h3><span class="tiny muted">${z.km ? `${fmt(z.km)} km` : 'Start'}</span>${z.reward ? `<span class="reward-line" style="margin:4px 0 0">${rewardChips(z.reward)}</span>` : ''}</span>
          ${z.reached && !z.claimed ? `<button class="btn btn-gold btn-small" data-action="claim-zone" data-arg="${z.id}">Claim</button>` : ''}
        </div>`).join('')}
      </div>
    </section>
    <button class="btn btn-primary btn-block" data-action="go" data-arg="run">${icons.run} Start a run or walk</button>`;
}

// rank trials
function renderTrials() {
  const lvl = level();
  screen.innerHTML = `
    ${backBar('Rank trials', 'hero')}
    <p class="small muted">Your rank comes from your level. A trial proves it: beat your personal bests to earn the "Proven" title, coins and a chest.</p>
    ${G.TRIALS.map((t) => {
      const st = G.trialStatus(state, lvl, t.rank);
      const rk = R.RANKS.find((x) => x.name === t.rank);
      return `<section class="card" style="border-color:${rk.color}88">
        <div class="row-between"><div><div class="hd" style="color:${rk.color};font-size:11px">Rank trial · level ${t.level}</div><h3 style="font-size:22px">${t.rank} trial</h3></div>${st.claimed ? `<span class="chip chip-good">${icons.check}Proven</span>` : st.levelOk ? '<span class="chip chip-cyan">Open</span>' : `<span class="chip">${icons.lock}Lv ${t.level}</span>`}</div>
        <div style="margin-top:8px">${st.reqs.map((q) => `<div class="trial-req ${q.done ? 'done' : ''}">${q.done ? icons.check : icons.hex}<span>${esc(q.label)}</span><span class="tiny muted">Best: ${esc(q.best)}</span>${q.done ? '' : bar(q.frac, 'thin')}</div>`).join('')}</div>
        <div class="reward-line">${rewardChips(t.reward)}<span class="chip chip-violet">${icons.crown}Proven ${t.rank}</span></div>
        ${st.passed && !st.claimed ? `<button class="btn btn-gold btn-block" data-action="claim-trial" data-arg="${t.rank}">Claim trial reward</button>` : ''}
      </section>`;
    }).join('')}
    <p class="tiny muted center">Personal bests come from your counted sets and GPS runs.</p>`;
}

// social (coming soon)
function renderSocial() {
  const card = (icon, name, text) => `<section class="card soon-card"><div class="feature"><span class="feature-ic">${icon}</span><span class="grow"><div class="row-between"><h3>${name}</h3><span class="soon-tag">Coming soon</span></div><span class="small muted">${text}</span></span></div></section>`;
  screen.innerHTML = `
    ${backBar('Social', 'home')}
    <p class="small muted">Team play is being designed. Until then, the leaderboard and friend codes are on the Ranks tab.</p>
    ${card(icons.users, 'Party', 'Train with up to 3 friends and share a daily party goal.')}
    ${card(icons.hex, 'Guild', 'Join a guild, climb the guild ranking together and chat with members.')}
    ${card(icons.sword, 'Guild war', 'Weekend battles between guilds, fought with real reps.')}
    ${card(icons.trophy, 'Arena', 'Head-to-head rep races against players near your level.')}
    ${card(icons.skull, 'World boss', 'A giant boss everyone attacks together for a few days.')}
    <button class="btn btn-primary btn-block" data-action="go" data-arg="board">${icons.board} Open the leaderboard</button>`;
}

// ---------- settings ----------
function renderSettings() {
  const cfg = serverConfig(state);
  const canSteps = stepsSupported();
  const perm = canSteps ? native.stepPermission() : 'unavailable';
  const serverStatus = !cfg.configured ? 'Not connected'
    : ui.sync === 'error' ? `Cannot reach the server (${esc(ui.syncError)})`
      : state.server.playerId ? `Connected as ${esc(state.server.registeredName || state.profile.name)}` : 'Connecting';
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="hero" aria-label="Back">${icons.back}</button><h1>Settings</h1><span></span></header>
    <section class="card">
      <h2>Profile</h2>
      <label class="field"><span>Display name</span><input id="set-name" maxlength="20" value="${esc(state.profile.name)}"></label>
      <div class="field"><span>Colour</span><div class="swatches">${COLORS.map((c) => `<button class="swatch ${c === state.profile.color ? 'active' : ''}" style="background:${c}" data-action="set-color" data-arg="${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
      <p class="error" id="set-error"></p>
      <button class="btn btn-primary btn-block" data-action="save-profile">Save profile</button>
    </section>
    <section class="card">
      <h2>Steps</h2>
      ${canSteps ? `
        <label class="toggle"><span>Count my steps</span><input type="checkbox" data-action="toggle-steps" ${state.steps.enabled ? 'checked' : ''}></label>
        <p class="tiny muted">Permission: ${perm === 'granted' ? 'allowed' : 'not allowed yet'}</p>
        ${perm !== 'granted' ? '<button class="btn btn-secondary btn-block" data-action="steps-permission">Allow step counting</button>' : ''}`
        : `<p class="small muted">${native.available ? 'This phone has no step sensor.' : 'Step counting works in the Android app.'}</p>`}
    </section>
    <section class="card">
      <h2>Feedback</h2>
      <label class="toggle"><span>Vibrate on each rep</span><input type="checkbox" data-action="toggle-vibrate" ${state.settings.vibrate ? 'checked' : ''}></label>
      <label class="toggle"><span>Sound on each rep</span><input type="checkbox" data-action="toggle-sound" ${state.settings.sound ? 'checked' : ''}></label>
    </section>
    <section class="card">
      <h2>Online leaderboard</h2>
      <p class="small">${serverStatus}</p>
      ${cfg.configured ? '<button class="btn btn-secondary btn-block" data-action="sync">Sync now</button>' : ''}
      <details class="advanced"><summary>Server connection (advanced)</summary>
        <p class="tiny muted">For the person running the Thrive 360 server: paste the Supabase project URL and the public (anon or publishable) key. See README.md.</p>
        <label class="field"><span>Server URL</span><input id="srv-url" placeholder="https://xxxx.supabase.co" value="${esc(state.server.url)}"></label>
        <label class="field"><span>Public key</span><input id="srv-key" placeholder="sb_publishable_... or eyJ..." value="${esc(state.server.key)}"></label>
        <button class="btn btn-secondary btn-block" data-action="save-server">Save and connect</button>
      </details>
    </section>
    <section class="card">
      <h2>Privacy</h2>
      <p class="small muted">Camera video is processed on your phone and never uploaded or saved. Thrive 360 reads your step count, and uses GPS only while you track a run or walk; the route stays on your phone.${native.available ? '' : ' On iPhone, the motion sensor counts your steps during a run or walk.'} The leaderboard shows your display name, colour, level and rank. Your workout numbers (reps, time, distance, steps) are sent to the Thrive 360 server only when the online leaderboard is connected.${native.available ? ' The app checks the Thrive 360 website for updates; nothing about you is sent with these checks.' : ''}</p>
    </section>
    <section class="card">
      <h2>App updates</h2>
      ${native.available ? `
        <p class="small" data-action="version-tap">Thrive 360 ${APP_VERSION} · build ${native.versionCode()}${native.webVersion() ? ` · live update ${native.webVersion()}` : ''}</p>
        ${ui.apkUpdate && Number(ui.apkUpdate.versionCode) > native.versionCode() ? `<button class="btn btn-gold btn-block" data-action="apk-update">Install Thrive 360 ${esc(ui.apkUpdate.versionName || '')}</button>` : ''}
        ${ui.webUpdateReady ? '<button class="btn btn-gold btn-block" data-action="restart-app">Restart to finish the update</button>' : ''}
        <button class="btn btn-secondary btn-block" data-action="check-update">Check for updates</button>
        <p class="tiny muted">Small updates download by themselves and are used the next time you open the app. Bigger ones show an Update button. Never uninstall the app to update: your progress is saved on this phone.</p>`
        : `<p class="small" data-action="version-tap">Thrive 360 ${APP_VERSION}</p><p class="small muted">This version always loads the newest version when you are online. If you still see an old version, close it fully and open it again.</p>`}
    </section>
    <section class="card">
      <h2>Reset all progress</h2>
      <p class="small muted">Start again from level 1. Erases your XP, history, coins, gear, quests and all game progress, on this phone and on the leaderboard. Your name, colour and friend code stay.</p>
      <button class="btn btn-danger btn-block" data-action="reset-1">Reset all progress</button>
    </section>
    <section class="card">
      <h2>Delete my data</h2>
      <p class="small muted">Removes your account from the leaderboard server and erases everything on this phone.</p>
      <button class="btn btn-danger btn-block" data-action="delete-all">Delete my account and data</button>
    </section>
    <p class="tiny muted center">Thrive 360 ${APP_VERSION} (${esc(native.version())})</p>`;
}

async function saveProfile() {
  const input = document.getElementById('set-name');
  const err = document.getElementById('set-error');
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (!NAME_RE.test(name)) { err.textContent = 'Use 2 to 20 letters, numbers, spaces, dots, dashes or underscores.'; return; }
  const color = ui.settingsColor || state.profile.color;
  if (state.server.playerId) {
    try {
      await api.updateProfile(state, name, color);
      state.server.registeredName = name;
    } catch (e) {
      err.textContent = e.message === 'name_taken' ? 'That name is already taken on the leaderboard.' : 'Could not reach the server. Try again when you are online.';
      return;
    }
  }
  state.profile.name = name;
  state.profile.color = color;
  state.server.nameNote = null;
  persist();
  toast('Profile saved', 'good');
  renderSettings();
}

async function resetProgress() {
  if (state.server.playerId) {
    try { await api.resetPlayer(state); }
    catch (e) {
      if (e.message !== 'invalid_player') {
        closeModal();
        toast('Could not reach the server. Connect to the internet and try again.', 'bad');
        return;
      }
    }
  }
  if (native.available && native.runActive()) native.stopRun();
  native.clearRun();
  webRun.clear();
  stopCamera();
  workout = null;
  const keep = { profile: { ...state.profile }, server: state.server, settings: state.settings, steps: state.steps, nutrition: state.nutrition };
  const fresh = defaultState();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh, keep);
  state.game = G.resetGame();
  state.settings.seen3 = true;
  state.settings.seen32 = true;
  persist();
  closeModal();
  toast('All progress reset. Choose your class to start again.', 'good');
  go('class');
}

async function deleteEverything() {
  if (state.server.playerId) {
    try { await api.deletePlayer(state); }
    catch (e) {
      if (e.message !== 'invalid_player') {
        toast('Could not reach the server. Connect to the internet and try again.', 'bad');
        return;
      }
    }
  }
  wiping = true;
  clearState();
  location.hash = '';
  location.reload();
}

// ---------- events ----------
async function requestSteps() {
  const result = await native.requestStepPermission();
  if (result === 'granted') {
    state.steps.enabled = true;
    persist();
    pollSteps();
    toast('Step counting is on', 'good');
  } else if (result !== 'unavailable') {
    toast('Step counting needs the Physical activity permission. You can allow it in Android settings.', 'bad');
  }
  render();
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const arg = el.dataset.arg;
  if (el.tagName === 'INPUT') return; // toggles handled on change
  if (action === 'modal-backdrop' && ev.target !== el) return;
  switch (action) {
    case 'go': go(arg); break;
    case 'back': history.length > 1 ? history.back() : go('home'); break;
    case 'onboard-next': ui.onboardStep = 2; renderOnboarding(); break;
    case 'pick-color': {
      ui.draftColor = arg;
      ui.draftName = (document.getElementById('name-input') || {}).value || ui.draftName;
      ui.ageOk = (document.getElementById('age-check') || {}).checked || false;
      renderOnboarding();
      break;
    }
    case 'onboard-name': {
      const name = document.getElementById('name-input').value.trim().replace(/\s+/g, ' ');
      const err = document.getElementById('name-error');
      ui.ageOk = document.getElementById('age-check').checked;
      if (!NAME_RE.test(name)) { err.textContent = 'Use 2 to 20 letters, numbers, spaces, dots, dashes or underscores.'; return; }
      if (!ui.ageOk) { err.textContent = 'Thrive 360 is for people aged 13 and over.'; return; }
      ui.draftName = name;
      ui.onboardStep = 3;
      renderOnboarding();
      break;
    }
    case 'onboard-steps': {
      const result = await native.requestStepPermission();
      toast(result === 'granted' ? 'Step counting is on' : 'You can allow step counting later in Settings.', result === 'granted' ? 'good' : '');
      break;
    }
    case 'onboard-class': ui.onboardStep = 4; renderOnboarding(); window.scrollTo(0, 0); break;
    case 'onboard-pick-class': ui.onboardClass = arg; renderOnboarding(); break;
    case 'onboard-finish': finishOnboarding(); break;
    case 'welcome-go': closeModal(); go(state.game.classId ? 'home' : 'class'); break;
    case 'lu-hero': closeModal(); go('hero'); break;
    case 'pick-title': openTitlePicker(); break;
    case 'set-title': state.game.title = arg || null; persist(); closeModal(); render(); break;
    case 'alloc': if (G.allocate(state, level(), arg)) { persist(); render(); } break;
    case 'pick-class': ui.pickClass = arg; renderClass(); break;
    case 'confirm-class':
      if (ui.pickClass && G.setClass(state.game, ui.pickClass)) {
        toast(`You are now a ${G.CLASSES[ui.pickClass].name}`, 'good');
        ui.pickClass = null;
        persist();
        go('hero');
      }
      break;
    case 'skill-branch': ui.skillBranch = arg; renderSkills(); break;
    case 'skill': openSkill(arg); break;
    case 'unlock-skill':
      if (G.unlockSkill(state, level(), arg)) {
        closeModal();
        toast(`Skill unlocked: ${G.SKILLS.find((x) => x.id === arg).name}`, 'gold');
        settleGame();
        render();
      }
      break;
    case 'quest-tab': ui.questTab = arg; renderQuests(); break;
    case 'claim-chapter': case 'claim-weekly': case 'claim-side': {
      const c = gameContext();
      const r = action === 'claim-chapter' ? G.claimChapter(c, arg) : action === 'claim-weekly' ? G.claimWeekly(c, arg) : G.claimSide(c, arg);
      if (r) { toast(`Reward claimed${r.coins ? `: +${fmt(r.coins)} coins` : ''}${r.chest ? `${r.coins ? ' and' : ':'} a ${r.chest} chest` : ''}${r.item ? `, ${G.itemById(r.item).name}` : ''}`, 'gold'); settleGame(); render(); }
      break;
    }
    case 'dg-tier': ui.dgTier = arg; renderDungeons(); break;
    case 'dg-enter': enterDungeon(arg); break;
    case 'open-chest': {
      const r = G.openNextChest(state.game);
      if (r) { ui.lastLoot = r; vibrate(120); beep(520, 90); setTimeout(() => beep(1040, 140), 120); }
      settleGame();
      renderChest();
      refreshChrome();
      window.scrollTo(0, 0);
      break;
    }
    case 'gear-slot': ui.gearSlot = arg; renderGear(); break;
    case 'item': openItem(arg); break;
    case 'equip': if (G.equip(state.game, arg)) { persist(); closeModal(); render(); } break;
    case 'unequip': if (G.unequip(state.game, arg)) { persist(); closeModal(); render(); } break;
    case 'buy': confirmBuy(arg); break;
    case 'buy-confirm': {
      const r = G.buy(state.game, arg, today());
      closeModal();
      if (r.ok) { toast(arg === 'shield' ? 'Streak shield bought' : `${G.itemById(arg).name} is yours`, 'good'); settleGame(); }
      else toast(r.reason === 'coins' ? 'Not enough coins yet' : r.reason === 'owned' ? 'You already own this' : 'Not for sale', 'bad');
      render();
      break;
    }
    case 'ach': openAchievement(arg); break;
    case 'claim-zone': { const r = G.claimZone(state, arg); if (r) { toast(`Zone reward claimed: +${fmt(r.coins)} coins and a ${r.chest} chest`, 'gold'); settleGame(); render(); } break; }
    case 'claim-trial': { const r = G.claimTrial(state, level(), arg); if (r) { toast(`Proven ${arg}! +${fmt(r.coins)} coins and a ${r.chest} chest`, 'gold'); settleGame(); render(); } break; }
    case 'dismiss-note': state.server.nameNote = null; persist(); render(); break;
    case 'dismiss-ios-tip': state.settings.iosTipDismissed = true; persist(); render(); break;
    case 'start': stopCamera(); workout = null; go(`workout/${arg}`); break;
    case 'wk-camera': startCamera(); break;
    case 'wk-finish': finishWorkout(); break;
    case 'wk-exit': exitWorkout(); break;
    case 'wk-flip': if (workout) { workout.facing = workout.facing === 'user' ? 'environment' : 'user'; startCamera(); } break;
    case 'modal-close': case 'modal-backdrop': closeModal(); break;
    case 'board': ui.board = arg; loadBoard(arg); renderBoard(); break;
    case 'player': openPlayer(arg); break;
    case 'report': {
      const reason = (document.getElementById('report-reason') || {}).value || 'cheating';
      try { await api.report(state, arg, reason); toast('Report sent. Thank you.', 'good'); }
      catch (e) { toast('Could not send the report. Try again later.', 'bad'); }
      closeModal();
      break;
    }
    case 'share-code': {
      const text = `Join me on Thrive 360 and add my friend code: ${state.server.friendCode}`;
      if (!native.share(text)) {
        try { await navigator.clipboard.writeText(state.server.friendCode); toast('Friend code copied'); } catch (e) { toast(state.server.friendCode); }
      }
      break;
    }
    case 'add-friend': {
      const code = (document.getElementById('friend-code').value || '').trim().toUpperCase();
      if (code.length < 4) { toast('Enter your friend\'s code', 'bad'); return; }
      try {
        const res = await api.addFriend(state, code);
        toast(`${res && res.name ? res.name : 'Friend'} added`, 'good');
        loadBoard('friends');
      } catch (e) {
        toast(e.message === 'code_not_found' ? 'No player has that code.' : e.message === 'own_code' ? 'That is your own code.' : 'Could not add friend. Try again later.', 'bad');
      }
      break;
    }
    case 'steps-permission': requestSteps(); break;
    case 'app-settings': closeModal(); native.openAppSettings(); break;
    case 'run-start': if (native.available) startRunFlow(); else startWebRunFlow(); break;
    case 'webrun-start-anyway': closeModal(); beginWebRun(ui.webRunMotion || 'denied'); break;
    case 'webrun-resume': webRun.resume().then(() => renderRun()); break;
    case 'pocket-on': pocketOn(); break;
    case 'run-finish':
      openModal(`<div class="confirm"><h2>Finish?</h2><p class="muted small">Your run or walk will be saved.</p><button class="btn btn-primary btn-block" data-action="run-finish-confirm">Finish</button><button class="btn btn-ghost btn-block" data-action="modal-close">Keep going</button></div>`);
      break;
    case 'run-finish-confirm': closeModal(); if (native.available) finishRun(); else finishWebRun(); break;
    case 'run-done': ui.runResult = null; go('home'); break;
    case 'sync': sync(); break;
    case 'set-color': ui.settingsColor = arg; document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.arg === arg)); break;
    case 'save-profile': saveProfile(); break;
    case 'save-server': {
      state.server.url = document.getElementById('srv-url').value.trim();
      state.server.key = document.getElementById('srv-key').value.trim();
      Object.assign(state.server, { playerId: null, secret: null, friendCode: null, registeredName: null });
      state.activities.forEach((a) => { if (!a.manual) a.synced = false; });
      ui.boardData = {}; ui.boardStatus = {};
      persist();
      toast('Saved. Connecting');
      await sync();
      renderSettings();
      break;
    }
    case 'save-log': {
      const amount = Number(document.getElementById('log-amount').value || 0);
      addManual(document.getElementById('log-type').value, amount, document.getElementById('log-note').value);
      toast('Saved to history. Typed-in workouts earn no XP.');
      go('hero');
      break;
    }
    case 'delete-all':
      openModal(`<div class="confirm"><h2>Delete everything?</h2><p class="muted small">Your account, XP and history will be erased. This cannot be undone.</p><button class="btn btn-danger btn-block" data-action="delete-confirm">Delete</button><button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button></div>`);
      break;
    case 'delete-confirm': closeModal(); deleteEverything(); break;
    case 'reset-1':
      openModal(`<div class="confirm"><h2>Reset all progress?</h2><p class="muted small">This erases your XP, level, history, coins, gear, quests, story, map and achievements, on this phone and on the leaderboard. Your name, colour and friend code stay.</p><button class="btn btn-danger btn-block" data-action="reset-2">Continue</button><button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button></div>`);
      break;
    case 'reset-2':
      openModal(`<div class="confirm"><h2>Are you sure?</h2><p class="muted small">You will start again at level 1 with nothing. This cannot be undone.</p><button class="btn btn-danger btn-block" data-action="reset-confirm">Yes, reset everything</button><button class="btn btn-ghost btn-block" data-action="modal-close">Keep my progress</button></div>`);
      break;
    case 'reset-confirm': resetProgress(); break;
    // home screen and nutrition zone
    case 'portal-enter': portalEnter(arg); break;
    case 'portal-rot': setPortalRot((ui.portalRot || 0) + (Number(arg) > 0 ? -180 : 180)); break;
    case 'plate-sel': ui.plateSel = ui.plateSel === arg ? null : arg; renderFood(); break;
    case 'nut-weight': saveWeight(); break;
    case 'nut-activity': nut().activity = arg; persist(); renderFood(); break;
    case 'food-add': case 'food-sub': {
      const log = nut().log;
      // a scoop counts as the player's own protein (its grams are stored with the entry)
      log[today()] = N.addToLog(log[today()], arg, action === 'food-add' ? 1 : -1, arg === 'scoop' ? N.scoopProtein(nut().myProtein) : null);
      persist();
      renderFood();
      break;
    }
    case 'food-add-recipe': {
      const [rid, g] = String(arg).split(':');
      const log = nut().log;
      log[today()] = N.addToLog(log[today()], `recipe:${rid}`, 1, Number(g) || 0);
      persist();
      toast(`Added ${fmtG(Number(g) || 0)} g protein to today`, 'good');
      break;
    }
    case 'go-recipes': nut().taste = arg || null; persist(); go('recipes'); break;
    case 'pantry-toggle': ui.pantryOpen = !(ui.pantryOpen ?? nut().have.length === 0); renderRecipes(); break;
    case 'pantry': {
      const h = nut().have;
      const i = h.indexOf(arg);
      if (i >= 0) h.splice(i, 1); else h.push(arg);
      ui.pantryOpen = true;
      persist();
      renderRecipes();
      break;
    }
    case 'nut-taste': nut().taste = arg || null; persist(); renderRecipes(); break;
    case 'pantry-clear': nut().have = []; ui.pantryOpen = true; persist(); renderRecipes(); break;
    case 'recipe-product': {
      const [rid, pid] = String(arg).split(':');
      ui.recipeProduct = { ...(ui.recipeProduct || {}), [rid]: pid };
      renderRecipe(rid);
      break;
    }
    case 'my-protein': {
      const n = nut();
      n.myProtein = n.myProtein === arg ? null : arg;
      ui.recipeProduct = {}; // recipes follow the new choice
      persist();
      renderProteins();
      const p = N.productById(n.myProtein);
      toast(p ? `${p.flavour} is now your protein: used in ${N.recipesUsing(p.id)} recipes` : 'Recipes use their suggested protein again', 'good');
      break;
    }
    case 'open-1mg': { const p = N.productById(arg); if (p) native.openUrl(p.url); break; }
    case 'slash-play': startSlash(); break;
    // warm-up and recovery
    case 'routine-camera': startRoutineCamera(); break;
    case 'routine-exit': exitRoutine(); break;
    case 'routine-finish': finishRoutine(); break;
    case 'routine-skip': if (routineRun && routineRun.runner) { const ev2 = routineRun.runner.skip(); if (ev2 === 'done') finishRoutine(); else { updateRoutineMove(); routinePop(`Next: ${routineRun.runner.step.name}`, 'big'); } } break;
    case 'routine-flip': if (routineRun) { routineRun.facing = routineRun.facing === 'user' ? 'environment' : 'user'; startRoutineCamera(); } break;
    case 'warm-first': ui.afterRoutine = arg; go('routine/warmup'); break;
    case 'warm-skip': ui.warmSkip = today(); render(); break;
    case 'version-tap':
      ui.versionTaps = (ui.versionTaps || 0) + 1;
      if (ui.versionTaps >= 7) { ui.versionTaps = 0; go('maxout'); }
      break;
    case 'maxout-go': maxOutNow(); break;
    case 'check-update': checkForUpdate({ manual: true }); break;
    case 'apk-update': startApkUpdate(); break;
    case 'update-later': state.settings.updateLaterDay = today(); persist(); closeModal(); break;
    case 'restart-app': native.restartApp(); break;
    default: break;
  }
});

function saveWeight() {
  const el = document.getElementById('nut-weight');
  if (!el) return;
  const v = Math.round(Number(el.value) * 10) / 10;
  if (!(v >= 25 && v <= 250)) { toast('Enter your weight in kg (25 to 250).', 'bad'); return; }
  nut().weight = v;
  persist();
  renderFood();
}

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target && ev.target.id === 'nut-weight') saveWeight();
});

document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  if (el.dataset.action === 'toggle-steps') { state.steps.enabled = el.checked; if (el.checked) state.steps.lastCounter = null; persist(); }
  if (el.dataset.action === 'toggle-vibrate') { state.settings.vibrate = el.checked; persist(); }
  if (el.dataset.action === 'toggle-sound') { state.settings.sound = el.checked; persist(); }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'name-input') {
    ui.draftName = ev.target.value;
    const prev = document.getElementById('avatar-preview');
    if (prev) prev.innerHTML = avatar(ev.target.value || 'R', ui.draftColor, 84);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (workout && workout.phase === 'live') finishWorkout();
    if (routineRun && routineRun.phase === 'live') finishRoutine();
  } else {
    pollSteps();
    syncSoon(800);
    if (currentRoute().name === 'run') renderRun();
  }
});

window.addEventListener('online', () => syncSoon(500));
window.addEventListener('hashchange', render);

// Called by the Android back button (MainActivity).
window.RepRankApp = {
  back() {
    if (ui.modal) { closeModal(); return true; }
    if (!state.profile) {
      if (ui.onboardStep > 1) { ui.onboardStep--; renderOnboarding(); return true; }
      return false;
    }
    const { name } = currentRoute();
    if (name === 'workout' && workout) {
      if (workout.phase === 'live') finishWorkout();
      else exitWorkout();
      return true;
    }
    if (name === 'routine' && routineRun) {
      if (routineRun.phase === 'live') finishRoutine();
      else exitRoutine();
      return true;
    }
    if (name === 'portal') return false;
    if (name === 'home' || name === 'food') { go('portal'); return true; }
    if (name === 'recipe') { go('recipes'); return true; }
    if (ZONE_FOOD.includes(name)) { go('food'); return true; }
    go(HERO_SCREENS.includes(name) ? 'hero' : name === 'dungeon' ? 'dungeons' : 'home');
    return true;
  },
  // Exposed for tests.
  _state: state,
  _pollSteps: () => pollSteps(),
  _sync: () => sync(),
  _pollRun: () => pollRun(),
  _webRun: webRun,
  _G: G,
  _slash: () => slash && slash.game,
  _routine: () => routineRun,
};


// ---------- app updates (Android; UpdateManager.java) ----------
const UPDATE_EVERY_MS = 6 * 3600 * 1000;

function checkForUpdate({ manual = false } = {}) {
  if (!native.available || !native.canUpdate()) return;
  ui.updateManual = manual;
  if (manual) toast('Checking for updates…');
  native.checkUpdates();
}

function onUpdateInfo(text) {
  const manual = ui.updateManual;
  ui.updateManual = false;
  let info = null;
  try { info = JSON.parse(text); } catch (e) { info = null; }
  if (!info || typeof info !== 'object') {
    if (manual) toast('Could not check for updates. Check your internet connection and try again.', 'bad');
    return;
  }
  state.settings.updateCheckedAt = Date.now();
  persist();
  const code = native.versionCode();
  const app = info.app;
  if (app && Number(app.versionCode) > code && app.url && app.sha256) {
    ui.apkUpdate = app;
    if (manual || (state.settings.updateLaterDay !== today() && !ui.modal)) showUpdateModal(app);
    else if (!manual) toast('An update is available. Open Settings to install it.');
    if (currentRoute().name === 'settings') render();
    return;
  }
  const web = info.web;
  if (web && Number(web.version) > Math.max(code, native.webVersion()) && Number(web.minVersionCode || 0) <= code && web.url && web.sha256) {
    native.stageWebUpdate(web.url, Number(web.version), web.sha256);
    if (manual) toast('Downloading an update…');
    return;
  }
  if (manual) toast(`You have the newest version (Thrive 360 ${APP_VERSION}).`, 'good');
}

function onUpdateState(text) {
  let st = null;
  try { st = JSON.parse(text); } catch (e) { st = null; }
  if (!st) return;
  if (st.state === 'web_ready') {
    ui.webUpdateReady = true;
    toast('Update downloaded. It is used the next time you open Thrive 360.', 'good');
    if (currentRoute().name === 'settings') render();
  } else if (st.state === 'needs_permission') {
    openModal(`<div class="confirm"><h2>Allow updates</h2><p class="muted small">Android asks you to allow Thrive 360 to install its own updates. Turn on <b>Allow from this source</b>, come back here and tap Update again.</p><button class="btn btn-primary btn-block" data-action="apk-update">Update</button><button class="btn btn-ghost btn-block" data-action="modal-close">Later</button></div>`);
  } else if (st.state === 'failed' && ui.apkUpdating) {
    toast(`The update could not be installed (${st.error}). Try again later.`, 'bad');
  }
  if (st.state !== 'apk_downloading') ui.apkUpdating = false;
}

function showUpdateModal(app) {
  const notes = Array.isArray(app.notes) ? app.notes.slice(0, 6) : [];
  openModal(`<div class="confirm">
    <div class="sys-head">${icons.sync || icons.info} Update available</div>
    <h2>Thrive 360 ${esc(app.versionName || '')}</h2>
    ${notes.length ? `<ul class="plain-list small">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <p class="tiny muted">Your progress is kept. Android will ask you to tap Update.</p>
    <button class="btn btn-primary btn-block" data-action="apk-update">Update</button>
    <button class="btn btn-ghost btn-block" data-action="update-later">Later</button>
  </div>`);
}

function startApkUpdate() {
  const app = ui.apkUpdate;
  if (!app) return;
  closeModal();
  ui.apkUpdating = true;
  native.startApkUpdate(app.url, app.sha256);
  toast('Downloading the update…');
}

// ---------- start ----------
// Every time the app opens it starts on the home screen (two zones), unless a link points somewhere specific.
const bootRoute = location.hash.replace(/^#\/?/, '').split('/')[0];
if (state.profile && !window.__XP_NO_PORTAL__ && ['', 'home', 'food', 'portal'].includes(bootRoute)) {
  history.replaceState(null, '', '#/portal');
}
if (state.profile && !state.settings.seen3) {
  // Players from 2.0 (RepRank) see what changed in Thrive 360 once.
  if (state.game.welcomed) ui.showWhatsNew = true;
  state.settings.seen3 = true;
  persist();
}
if (state.profile && !state.settings.seen32) {
  // Players from before 3.2 (XPedition) see the new name once; new players already met Thrive 360 on the welcome screen.
  if (state.settings.seen3 && !ui.showWhatsNew && state.game.welcomed) ui.showRename = true;
  state.settings.seen32 = true;
  persist();
}
if (state.profile && !state.game.welcomed) {
  // Players from version 1: a welcome gift for the game update. Their XP and history are untouched.
  state.game.welcomed = true;
  state.game.coins += 100;
  G.addChest(state.game, 'bronze', 'Thrive 360 welcome gift');
  ui.showWelcome = true;
  persist();
}
if (state.profile) settleGame({ quiet: true });
if (!native.available && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (state.profile && native.available && native.runActive() && currentRoute().name === 'home') location.hash = '#/run';
if (state.profile && !native.available && webRun.active() && currentRoute().name === 'home') location.hash = '#/run';
render();
if (native.available) {
  native.webReady(); // the page started: a live update in use is good
  native.on('updateInfo', onUpdateInfo);
  native.on('updateState', onUpdateState);
  if (state.profile && Date.now() - (state.settings.updateCheckedAt || 0) > UPDATE_EVERY_MS) setTimeout(() => checkForUpdate(), 5000);
}
native.on('steps', () => pollSteps()); // first sensor reading after the app opens
pollSteps();
setInterval(pollSteps, 30000);
syncSoon(1200);
