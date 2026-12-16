// RepRank app: screens, game state, camera workouts, steps and leaderboard sync.
import * as R from './rules.js';
import { loadState, saveState, getDay, clearState, uuid } from './store.js';
import { api, serverConfig } from './api.js';
import { native } from './native.js';
import { readNewSteps, stepsSupported } from './steps.js';
import { RepCounter, POSE_CONNECTIONS } from './reps.js';
import { getPoseEngine } from './pose.js';
import { icons, logo } from './icons.js';
import { analyzeTrack, validateRun, runXp, formatDuration, formatPace, formatKm } from './run.js';
import { webRun } from './webrun.js';

const APP_VERSION = '1.0.0';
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
  runResult: null,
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
const persist = () => saveState(state);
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

function openModal(html) {
  ui.modal = html;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
}

function closeModal() {
  ui.modal = null;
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
function questDaySet() {
  return new Set(Object.entries(state.days).filter(([, d]) => d.questDone).map(([k]) => k));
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
  else if (quest) toast(`Daily quest complete. +${quest.xp} XP`, 'good');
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

const TABS = [
  { id: 'home', label: 'Home', icon: icons.home },
  { id: 'train', label: 'Train', icon: icons.train },
  { id: 'board', label: 'Ranks', icon: icons.board },
  { id: 'profile', label: 'Profile', icon: icons.profile },
];

function refreshChrome() {
  const { name } = currentRoute();
  const showTabs = !!state.profile && name !== 'workout';
  tabbar.hidden = !showTabs;
  document.body.classList.toggle('with-tabs', showTabs);
  if (showTabs) {
    const active = ['settings', 'history', 'log', 'rules'].includes(name) ? 'profile' : name === 'run' ? 'train' : name;
    tabbar.innerHTML = TABS.map((t) => `<button class="tab ${active === t.id ? 'active' : ''}" data-action="go" data-arg="${t.id}">${t.icon}<span>${t.label}</span></button>`).join('');
  }
  const pill = document.getElementById('sync-pill');
  if (pill) pill.innerHTML = syncPill();
}

function render() {
  if (!state.profile) { renderOnboarding(); refreshChrome(); return; }
  const { name, arg } = currentRoute();
  if (workout && name !== 'workout') endWorkoutQuietly();
  if (name !== 'run') { ui.runResult = null; stopRunPolling(); stopWebRunPolling(); pocketOff(); }
  const view = {
    home: renderHome, train: renderTrain, workout: renderWorkout, board: renderBoard, profile: renderProfile,
    settings: renderSettings, history: renderHistory, log: renderLog, rules: renderRules, run: renderRun,
  }[name] || renderHome;
  view(arg);
  refreshChrome();
  if (name !== 'workout') window.scrollTo(0, 0);
}

// ---------- onboarding ----------
function renderOnboarding() {
  const step = ui.onboardStep;
  if (step === 1) {
    screen.innerHTML = `
      <section class="onboard">
        <div class="onboard-logo">${logo(88)}</div>
        <h1 class="big-title">RepRank</h1>
        <p class="lead">Train for real. Level up for real.</p>
        <ul class="feature-list">
          <li>${icons.train}<span>Your phone camera counts your reps. Video never leaves your phone.</span></li>
          <li>${icons.steps}<span>Your phone counts your steps.</span></li>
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
  } else {
    const canSteps = stepsSupported();
    screen.innerHTML = `
      <section class="onboard">
        <div class="onboard-icon">${icons.shield}</div>
        <h1>Your privacy</h1>
        <ul class="feature-list">
          <li>${icons.train}<span>Camera video is processed on your phone and never uploaded or saved. Only rep counts are kept.</span></li>
          <li>${icons.steps}<span>${canSteps ? 'RepRank reads your step count only, nothing else.' : 'Step counting works in the Android app on phones with a step sensor.'}</span></li>
          <li>${icons.board}<span>The leaderboard shows your display name, colour, level and rank only.</span></li>
        </ul>
        ${canSteps ? '<button class="btn btn-secondary btn-block" data-action="onboard-steps">Allow step counting</button>' : ''}
        <button class="btn btn-primary btn-block" data-action="onboard-finish">Start training</button>
      </section>`;
  }
}

function finishOnboarding() {
  state.profile = { name: ui.draftName, color: ui.draftColor, createdAt: Date.now() };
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
  return `<section class="card steps-card"><div class="row-between"><div class="row">${icons.steps}<div><b>${fmt(d.steps)} steps today</b><div class="small muted">${d.byKind.steps} / ${R.STEP_RULE.cap} XP from steps</div></div></div></div>${bar(d.byKind.steps / R.STEP_RULE.cap, 'gold')}<div class="tiny muted">Steps are counted while RepRank is open. Open the app at least once a day.</div></section>`;
}

// iPhone Safari: RepRank runs as a web app; suggest adding it to the Home Screen.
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
  return `<section class="card notice"><p><b>Add RepRank to your Home Screen.</b> ${how} It then opens full screen like an app.</p><button class="btn btn-ghost" data-action="dismiss-ios-tip">OK</button></section>`;
}

function renderHome() {
  const d = getDay(state, today());
  const lp = R.levelProgress(state.totals.xp);
  const rIdx = R.rankIndexForLevel(lp.level);
  const rank = R.RANKS[rIdx];
  const q = R.questProgress(d, rIdx);
  const streak = currentStreak();
  const note = state.server.nameNote
    ? `<section class="card notice"><p>${esc(state.server.nameNote)}</p><button class="btn btn-ghost" data-action="dismiss-note">OK</button></section>` : '';
  const flagged = state.server.flagged
    ? `<section class="card notice bad"><p>Your account is hidden from leaderboards while it is reviewed. You can keep training; your XP is kept.</p></section>` : '';
  screen.innerHTML = `
    <header class="topbar"><div class="brand">${logo(26)}<span>RepRank</span></div><div id="sync-pill">${syncPill()}</div></header>
    ${note}${flagged}${iosInstallTip()}
    ${(native.available ? native.runActive() : webRun.active()) ? `<section class="card notice run-banner"><div class="row-between"><div class="row">${icons.run}<b>Run in progress</b></div><button class="btn btn-primary btn-small" data-action="go" data-arg="run">Open</button></div></section>` : ''}
    <section class="card hero">
      <div class="hero-row">
        ${hexBadge(lp.level, rank.color, 76, 'hero-badge')}
        <div class="hero-text">
          <div class="muted small">${esc(state.profile.name)}</div>
          <div class="rank-name" style="color:${rank.color}">${rank.name}</div>
          <div class="small">Level ${lp.level}</div>
        </div>
      </div>
      ${bar(lp.pct, 'xp')}
      <div class="row-between small"><span>${fmt(lp.into)} / ${fmt(lp.need)} XP</span><span class="muted">${fmt(lp.toNext)} XP to level ${lp.level + 1}</span></div>
    </section>
    <section class="grid2">
      <div class="card stat"><div class="stat-label">Today</div><div class="stat-value">${d.xp}<span class="stat-unit"> / ${R.DAILY_XP_CAP} XP</span></div>${bar(d.xp / R.DAILY_XP_CAP, 'gold')}</div>
      <div class="card stat"><div class="stat-label">${icons.fire} Streak</div><div class="stat-value">${streak.streak}<span class="stat-unit"> ${streak.streak === 1 ? 'day' : 'days'}</span></div><div class="tiny muted">${streak.freezeUsedThisWeek ? 'Rest day used this week' : '1 rest day left this week'}</div></div>
    </section>
    <section class="card quest ${d.questDone ? 'done' : ''}">
      <div class="row-between"><h2>${icons.quest} Daily quest</h2><span class="chip ${d.questDone ? 'chip-good' : 'chip-gold'}">${d.questDone ? 'Done' : `+${R.QUEST_BONUS_XP} XP`}</span></div>
      <div class="tiny muted">${rank.name} quest. Resets at midnight.</div>
      ${q.tasks.map((t) => `<div class="task"><div class="row-between small"><span>${t.label}</span><span>${fmt(t.done)} / ${fmt(t.target)}</span></div>${bar(t.done / t.target, t.done >= t.target ? 'good' : '')}</div>`).join('')}
      ${d.questDone ? '' : '<button class="btn btn-primary btn-block" data-action="go" data-arg="train">Train now</button>'}
    </section>
    ${stepsCard(d)}
    <section class="card">
      <h2>Quick start</h2>
      <div class="quick">${R.EXERCISE_IDS.map((id) => `<button class="quick-btn" data-action="start" data-arg="${id}">${exerciseIcon(id)}<span>${R.EXERCISES[id].name}</span></button>`).join('')}</div>
      <button class="btn btn-secondary btn-block" data-action="go" data-arg="run">${icons.run} Run or walk (GPS)</button>
    </section>`;
}

// ---------- train ----------
function renderTrain() {
  const d = getDay(state, today());
  screen.innerHTML = `
    <header class="topbar"><h1>Train</h1><div id="sync-pill">${syncPill()}</div></header>
    <section class="card tip">${icons.train}<p>Put your phone on the floor about 1.5 to 2 metres away, beside you or in front of you. Any honest rep counts, even a short one.</p></section>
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
  if (w.phase === 'setup') {
    screen.innerHTML = `
      <section class="workout-setup">
        <header class="topbar"><button class="icon-btn" data-action="wk-exit" aria-label="Back">${icons.back}</button><h1>${ex.name}</h1><span></span></header>
        ${PLACEMENT_SVG}
        <ol class="steps-list">
          <li>Put your phone on the floor, leaning on something, about 1.5 to 2 metres away.</li>
          <li>${kind === 'squat' ? 'Stand facing the camera or side-on to it.' : kind === 'situp' ? 'Lie with your side or your feet towards the camera.' : 'Get down with your side or your head towards the camera.'} ${kind === 'squat' ? 'Your whole body should be in view.' : 'Your feet do not need to be in view.'}</li>
          <li>${kind === 'plank' ? 'Hold a plank, on your hands or forearms. Time counts while you hold it.' : kind === 'pushup' ? 'Knee and half push-ups count too. You hear a beep for every rep.' : 'Short reps count too. You hear a beep for every rep.'}</li>
        </ol>
        <div class="card tip small">${icons.shield}<p>Video stays on your phone. Only the ${ex.unit === 'seconds' ? 'time' : 'rep count'} is saved.</p></div>
        <button class="btn btn-primary btn-block" data-action="wk-camera">Start camera</button>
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
  screen.innerHTML = `
    <section class="workout-live">
      <div class="wk-stage">
        <video id="wk-video" class="${w.facing === 'user' ? 'mirror' : ''}" playsinline muted autoplay></video>
        <canvas id="wk-canvas" class="${w.facing === 'user' ? 'mirror' : ''}"></canvas>
        <div class="wk-top">
          <button class="icon-btn glass" data-action="wk-finish" aria-label="Finish">${icons.close}</button>
          <div class="wk-title glass">${ex.name}</div>
          <button class="icon-btn glass" data-action="wk-flip" aria-label="Switch camera">${icons.flip}</button>
        </div>
        <div class="wk-counter glass"><div id="wk-amount" class="wk-amount">0</div><div class="wk-unit">${ex.unit}</div></div>
        <div id="wk-status" class="wk-status glass">${w.phase === 'loading' ? 'Loading body tracker' : 'Looking for you'}</div>
        <div id="wk-hint" class="wk-hint glass">${w.phase === 'loading' ? 'This takes a few seconds the first time.' : ''}</div>
      </div>
      <div class="wk-bottom">
        <div class="wk-meta"><span id="wk-timer">0:00</span><span id="wk-xp" class="gold-text">+0 XP</span></div>
        <button class="btn btn-primary btn-block" data-action="wk-finish">Finish set</button>
      </div>
    </section>`;
}

function cameraErrorText(e) {
  const name = e && e.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'RepRank needs the camera to count your reps. Allow camera access and try again.';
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
    w.phase = 'live';
    w.liveStart = performance.now();
    w.counter = new RepCounter(w.kind);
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
  w.result = { ...res, summary: s };
  renderWorkout(w.kind);
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
  else if (res.quest) toast(`Daily quest complete. +${res.quest.xp} XP`, 'good');
}

function renderWorkoutResult() {
  const w = workout;
  const ex = R.EXERCISES[w.kind];
  const r = w.result || {};
  if (r.empty) {
    screen.innerHTML = `
      <section class="workout-result">
        <div class="result-icon">${exerciseIcon(w.kind)}</div>
        <h1>No ${ex.unit} counted</h1>
        <p class="muted">${w.kind === 'plank' ? 'Make sure your shoulders and arms are in view and hold the plank.' : `Make sure ${w.kind === 'squat' ? 'your whole body is' : 'your shoulders are'} in view, and move up and down clearly.`} The lines on your body stay coloured while RepRank can follow you, and turn grey when it cannot.</p>
        <button class="btn btn-primary btn-block" data-action="wk-camera">Try again</button>
        <button class="btn btn-ghost btn-block" data-action="wk-exit">Done</button>
      </section>`;
    return;
  }
  const a = r.act;
  const amountText = w.kind === 'plank' ? `${a.amount} seconds` : `${a.amount} ${a.amount === 1 ? ex.single : ex.name.toLowerCase()}`;
  const reason = a.reason ? `<div class="card notice ${a.reason === 'capped' ? '' : 'bad'}"><p>${esc(R.REASON_TEXT[a.reason] || '')}</p></div>` : '';
  const d = getDay(state, today());
  screen.innerHTML = `
    <section class="workout-result">
      <div class="result-icon">${exerciseIcon(w.kind)}</div>
      <div class="result-amount">${esc(amountText)}</div>
      <div class="result-xp ${a.xp ? 'gold-text' : 'muted'}">+${a.xp} XP</div>
      ${reason}
      <div class="card result-stats">
        <div><span class="muted small">Time</span><b>${Math.round(r.summary.durationMs / 1000)} s</b></div>
        <div><span class="muted small">Today</span><b>${d.xp} / ${R.DAILY_XP_CAP} XP</b></div>
        <div><span class="muted small">Level</span><b>${level()}</b></div>
      </div>
      <button class="btn btn-primary btn-block" data-action="wk-camera">Another set</button>
      <button class="btn btn-ghost btn-block" data-action="wk-exit">Done</button>
    </section>`;
}

function exitWorkout() {
  stopCamera();
  workout = null;
  go('train');
}

function endWorkoutQuietly() {
  const w = workout;
  if (!w) return;
  if (w.phase === 'live') {
    stopCamera();
    const s = w.counter.summary();
    if (s.amount > 0) {
      const res = recordSet(w.kind, s.amount, s.durationMs, s.confidence);
      toast(`Set saved: +${res.act.xp} XP`);
    }
  } else {
    stopCamera();
  }
  workout = null;
}

function showLevelUp(from, to) {
  const rFrom = R.rankForLevel(from);
  const rTo = R.rankForLevel(to);
  vibrate(250);
  beep(660, 120);
  setTimeout(() => beep(990, 160), 140);
  openModal(`
    <div class="levelup">
      <div class="lu-burst"></div>
      <div class="lu-label">LEVEL UP</div>
      ${hexBadge(to, rTo.color, 120, 'lu-badge')}
      <div class="lu-level">Level ${to}</div>
      ${rTo.name !== rFrom.name ? `<div class="lu-rank">New rank: <b style="color:${rTo.color}">${rTo.name}</b></div><div class="tiny muted">Your daily quest just got harder.</div>` : `<div class="tiny muted">${fmt(R.levelProgress(state.totals.xp).toNext)} XP to level ${to + 1}</div>`}
      <button class="btn btn-primary btn-block" data-action="modal-close">Keep going</button>
    </div>`);
}

// ---------- runs and walks (GPS) ----------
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
    <button class="btn btn-primary btn-block" data-action="run-start">${icons.run} Start</button>`;
}

async function startRunFlow() {
  if (native.runPermission() !== 'granted') {
    const res = await native.requestRunPermission();
    if (res !== 'granted') {
      openModal(`<div class="confirm"><h2>Location needed</h2><p class="muted small">RepRank needs your location to measure runs and walks. Allow location for RepRank in Android settings.</p><button class="btn btn-primary btn-block" data-action="app-settings">Open app settings</button><button class="btn btn-ghost btn-block" data-action="modal-close">Not now</button></div>`);
      return;
    }
  }
  if (!native.startRun()) { toast('Could not start GPS tracking. Check that location is switched on.', 'bad'); return; }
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
  native.clearRun();
  runView = null;
  ui.runResult = res;
  renderRun();
  refreshChrome();
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
}

function renderRunResult() {
  const r = ui.runResult;
  const a = r.act;
  const s = r.summary;
  const label = s.mode === 'run' ? 'run' : 'walk';
  const reason = a.reason ? `<div class="card notice ${a.reason === 'capped' ? '' : 'bad'}"><p>${esc(R.REASON_TEXT[a.reason] || '')}</p></div>` : '';
  screen.innerHTML = `
    <section class="workout-result">
      <div class="result-icon">${icons.run}</div>
      <div class="result-amount">${formatKm(s.distanceM)} km ${label}</div>
      <div class="result-xp ${a.xp ? 'gold-text' : 'muted'}">+${a.xp} XP</div>
      ${reason}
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
      <section class="card notice"><p>This browser cannot share your location. Open RepRank in Safari or Chrome to track runs and walks.</p></section>`;
    return;
  }
  if (active) {
    const live = webRun.running();
    screen.innerHTML = `
      <header class="topbar">${back}<h1>Run or walk</h1><span id="run-gps" class="pill ${live ? '' : 'pill-warn'}">${live ? 'Waiting for GPS' : 'Paused'}</span></header>
      ${live ? '' : `<section class="card notice"><p><b>Tracking is paused.</b> RepRank was closed while you were tracking. Tap Resume to carry on. The time it was closed does not count.</p><button class="btn btn-primary btn-block" data-action="webrun-resume">Resume</button></section>`}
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
      <section class="card notice bad" id="run-warn" hidden><p id="run-warn-text"></p></section>
      <section class="card notice" id="run-missed" hidden><p id="run-missed-text"></p></section>
      <section class="card tip">${icons.shield}<p id="run-keep">Keep RepRank open with the screen on. Tracking pauses if you lock your phone or switch apps.</p></section>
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
        <li>Keep RepRank open with the screen on while you go. Pocket mode darkens the screen so you can carry the phone in a pocket or armband.</li>
        <li>If you lock your phone or switch to another app, tracking pauses and that part does not count.</li>
        <li>RepRank asks for Location and Motion. Motion counts your steps, so cycling, car, bus or train earns nothing.</li>
        <li>Your route stays on your phone. Only distance, time and steps are sent to the leaderboard.</li>
      </ul>
    </section>
    <button class="btn btn-primary btn-block" data-action="run-start">${icons.run} Start</button>`;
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
  if (d.gpsDenied) warn = 'Location is blocked, so distance cannot be measured. Allow location for this site, then reload RepRank.';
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
      ? 'The screen stays on while you track. Keep RepRank open: tracking pauses if you lock your phone or switch apps.'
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
    openModal(`<div class="confirm"><h2>Location needed</h2><p class="muted small">RepRank needs your location to measure runs and walks. On iPhone: Settings, Privacy and Security, Location Services. Turn it on, and set Safari Websites (or Chrome) to While Using the App. Then reload RepRank and tap Allow.</p><button class="btn btn-primary btn-block" data-action="modal-close">OK</button></div>`);
    return;
  }
  if (loc === 'unavailable') { toast('Could not get your location. Check that Location Services is on.', 'bad'); return; }
  if (motion !== 'granted') {
    ui.webRunMotion = motion;
    openModal(`<div class="confirm"><h2>Motion is off</h2><p class="muted small">RepRank uses Motion to count your steps. That is how it tells running from cycling or riding in a vehicle. Without it, this run is saved to your history but earns no XP.</p><p class="muted small">To allow it, reload RepRank and tap Allow when asked. If you are not asked, clear this website's data in your browser settings and try again.</p><button class="btn btn-primary btn-block" data-action="webrun-start-anyway">Start without XP</button><button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button></div>`);
    return;
  }
  beginWebRun(motion);
}

function beginWebRun(motion) {
  webRun.start(motion);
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
  webRun.clear();
  ui.runResult = res;
  renderRun();
  refreshChrome();
  if (res.levelAfter > res.levelBefore) showLevelUp(res.levelBefore, res.levelAfter);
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
  if (!cfg.configured) {
    body = `
      <section class="card notice"><p><b>The online leaderboard is not connected yet.</b> Your XP and level are saved on this phone. Once this app is connected to a RepRank server, you will see everyone here.</p></section>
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
    }[a.reason] || 'No XP: daily limit'}</span>`;
  const icon = a.manual ? icons.plus : (icons[a.kind] || icons.train);
  return `<div class="act-row"><span class="act-icon">${icon}</span><span class="act-text"><b>${esc(activityTitle(a))}</b><span class="tiny muted">${esc(a.day)}, ${esc(time)}${a.note ? `, ${esc(a.note)}` : ''}</span></span>${right}</div>`;
}

function renderProfile() {
  const lvl = level();
  const r = R.rankForLevel(lvl);
  const t = lifetimeStats();
  const best = Math.max(state.bestStreak, currentStreak().streak);
  const recent = state.activities.slice(-6).reverse();
  screen.innerHTML = `
    <header class="topbar"><h1>Profile</h1><button class="icon-btn" data-action="go" data-arg="settings" aria-label="Settings">${icons.settings}</button></header>
    <section class="card profile-head">
      ${avatar(state.profile.name, state.profile.color, 72)}
      <div><h2>${esc(state.profile.name)}</h2><div>${rankChip(lvl)} <span class="muted">Level ${lvl}</span></div><div class="small muted">${fmt(state.totals.xp)} XP in total, ${t.days} ${t.days === 1 ? 'day' : 'days'} trained</div></div>
    </section>
    <section class="grid3">
      <div class="card stat"><div class="stat-label">Push-ups</div><div class="stat-value">${fmt(t.pushup)}</div></div>
      <div class="card stat"><div class="stat-label">Squats</div><div class="stat-value">${fmt(t.squat)}</div></div>
      <div class="card stat"><div class="stat-label">Sit-ups</div><div class="stat-value">${fmt(t.situp)}</div></div>
      <div class="card stat"><div class="stat-label">Plank</div><div class="stat-value">${Math.floor(t.plank / 60)}<span class="stat-unit"> min</span></div></div>
      <div class="card stat"><div class="stat-label">Run and walk</div><div class="stat-value">${formatKm(t.runMeters)}<span class="stat-unit"> km</span></div></div>
      <div class="card stat"><div class="stat-label">Steps</div><div class="stat-value">${fmt(t.steps)}</div></div>
    </section>
    <section class="card">
      <h2>Badges</h2>
      <div class="badges">
        ${R.STREAK_BADGES.map((n) => `<div class="badge ${best >= n ? 'earned' : ''}">${icons.fire}<span>${n}-day streak</span></div>`).join('')}
        ${R.RANKS.slice(1).map((rk) => `<div class="badge ${lvl >= rk.min ? 'earned' : ''}" style="${lvl >= rk.min ? `color:${rk.color}` : ''}">${hexBadge(rk.min, lvl >= rk.min ? rk.color : '#2a3047', 30)}<span>${rk.name}</span></div>`).join('')}
      </div>
      <div class="tiny muted">Best streak: ${best} ${best === 1 ? 'day' : 'days'}</div>
    </section>
    <section class="card">
      <div class="row-between"><h2>Recent activity</h2><a href="#/history" class="small">See all</a></div>
      ${recent.length ? recent.map(activityRow).join('') : '<p class="muted small">No activity yet. Start with a quick set from the Train tab.</p>'}
    </section>
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="log">${icons.plus} Add a workout to history (no XP)</button>
    <button class="btn btn-ghost btn-block" data-action="go" data-arg="rules">How XP works</button>`;
}

function renderHistory() {
  const list = state.activities.slice().reverse();
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="profile" aria-label="Back">${icons.back}</button><h1>History</h1><span></span></header>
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

function renderRules() {
  screen.innerHTML = `
    <header class="topbar"><button class="icon-btn" data-action="back" aria-label="Back">${icons.back}</button><h1>How XP works</h1><span></span></header>
    <section class="card">
      <h2>Earning XP</h2>
      <table class="table">
        <tr><th>Activity</th><th>XP</th><th>Daily limit</th></tr>
        ${R.EXERCISE_IDS.map((id) => `<tr><td>${R.EXERCISES[id].name}</td><td>${R.EXERCISES[id].xpLabel}</td><td>${R.EXERCISES[id].cap} XP</td></tr>`).join('')}
        <tr><td>Steps</td><td>1 XP per ${R.STEP_RULE.stepsPerXp} steps</td><td>${R.STEP_RULE.cap} XP</td></tr>
        <tr><td>Run (GPS)</td><td>10 XP per km</td><td rowspan="2">${R.RUN_RULE.cap} XP</td></tr>
        <tr><td>Walk (GPS)</td><td>5 XP per km</td></tr>
        <tr><td>Daily quest</td><td>${R.QUEST_BONUS_XP} XP bonus</td><td>Once a day</td></tr>
      </table>
      <p class="small muted">Total XP is limited to ${R.DAILY_XP_CAP} a day. Only reps the camera checks and steps the phone records earn XP.</p>
    </section>
    <section class="card">
      <h2>Levels and ranks</h2>
      <p class="small muted">Each level needs 100 XP more than the one before.</p>
      <table class="table">
        <tr><th>Rank</th><th>Levels</th><th>Total XP</th></tr>
        ${R.RANKS.map((rk, i) => `<tr><td style="color:${rk.color}">${rk.name}</td><td>${rk.min}${R.RANKS[i + 1] ? ` to ${R.RANKS[i + 1].min - 1}` : ' and above'}</td><td>${fmt(R.xpForLevel(rk.min))}</td></tr>`).join('')}
      </table>
    </section>
    <section class="card">
      <h2>Fair play</h2>
      <ul class="small plain-list">
        <li>A rep counts only when the camera sees the whole movement with good form.</li>
        <li>Sets faster than a real set can be earn no XP.</li>
        <li>Runs and walks count only at human speed (under ${R.RUN_RULE.maxKmh} km/h) and when your steps match the distance, so cycling and vehicles earn nothing.</li>
        <li>The server re-checks every set before it reaches the leaderboard.</li>
        <li>Accounts with repeated impossible sets, or reported by several players, are hidden from leaderboards until reviewed.</li>
      </ul>
    </section>`;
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
    <header class="topbar"><button class="icon-btn" data-action="go" data-arg="profile" aria-label="Back">${icons.back}</button><h1>Settings</h1><span></span></header>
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
        <p class="tiny muted">For the person running the RepRank server: paste the Supabase project URL and the public (anon or publishable) key. See README.md.</p>
        <label class="field"><span>Server URL</span><input id="srv-url" placeholder="https://xxxx.supabase.co" value="${esc(state.server.url)}"></label>
        <label class="field"><span>Public key</span><input id="srv-key" placeholder="sb_publishable_... or eyJ..." value="${esc(state.server.key)}"></label>
        <button class="btn btn-secondary btn-block" data-action="save-server">Save and connect</button>
      </details>
    </section>
    <section class="card">
      <h2>Privacy</h2>
      <p class="small muted">Camera video is processed on your phone and never uploaded or saved. RepRank reads your step count, and uses GPS only while you track a run or walk; the route stays on your phone.${native.available ? '' : ' On iPhone, the motion sensor counts your steps during a run or walk.'} The leaderboard shows your display name, colour, level and rank. Your workout numbers (reps, time, distance, steps) are sent to the RepRank server only when the online leaderboard is connected.</p>
    </section>
    <section class="card">
      <h2>Delete my data</h2>
      <p class="small muted">Removes your account from the leaderboard server and erases everything on this phone.</p>
      <button class="btn btn-danger btn-block" data-action="delete-all">Delete my account and data</button>
    </section>
    <p class="tiny muted center">RepRank ${APP_VERSION} (${esc(native.version())})</p>`;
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
      if (!ui.ageOk) { err.textContent = 'RepRank is for people aged 13 and over.'; return; }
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
    case 'onboard-finish': finishOnboarding(); break;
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
      const text = `Join me on RepRank and add my friend code: ${state.server.friendCode}`;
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
      go('profile');
      break;
    }
    case 'delete-all':
      openModal(`<div class="confirm"><h2>Delete everything?</h2><p class="muted small">Your account, XP and history will be erased. This cannot be undone.</p><button class="btn btn-danger btn-block" data-action="delete-confirm">Delete</button><button class="btn btn-ghost btn-block" data-action="modal-close">Cancel</button></div>`);
      break;
    case 'delete-confirm': closeModal(); deleteEverything(); break;
    default: break;
  }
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
    if (name !== 'home') { go(['settings', 'history', 'log', 'rules'].includes(name) ? 'profile' : 'home'); return true; }
    return false;
  },
  // Exposed for tests.
  _state: state,
  _pollSteps: () => pollSteps(),
  _sync: () => sync(),
  _pollRun: () => pollRun(),
  _webRun: webRun,
};

// ---------- start ----------
if (!native.available && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (state.profile && native.available && native.runActive() && currentRoute().name === 'home') location.hash = '#/run';
if (state.profile && !native.available && webRun.active() && currentRoute().name === 'home') location.hash = '#/run';
render();
native.on('steps', () => pollSteps()); // first sensor reading after the app opens
pollSteps();
setInterval(pollSteps, 30000);
syncSoon(1200);
