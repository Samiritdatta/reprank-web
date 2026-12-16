// Run and walk tracking for the web version (iPhone Safari and Chrome).
// The Android app uses its own GPS service instead (native.js / RunService.java) and never loads this path.
//
// What a web page can do on an iPhone: GPS and the motion sensor work only while the page is open on screen.
// So this module keeps the screen awake, records GPS fixes and counts steps from the motion sensor, and
// notes every stretch when the page was not running (phone locked, other app). Those stretches earn nothing:
// run.js already skips any gap of over 60 seconds between GPS fixes.
// Data is kept in localStorage so a run survives the page being closed and reopened.

const KEY = 'reprank.webrun.v1';
const ALIVE_KEY = 'reprank.webrun.alive';
const PAUSE_MIN_MS = 5000; // shorter breaks are not reported as pauses
const SAVE_EVERY_MS = 5000;

// ---------- step counting from the accelerometer ----------
// A step is a rise of the acceleration (gravity removed, lightly smoothed) above HIGH, re-armed once it falls
// below LOW. Steps closer than MIN_GAP_MS are the same step. Steps only count once CONFIRM of them come in a
// steady rhythm (no gap over MAX_GAP_MS), like a phone step counter, so bumps and single shakes count nothing.
const HIGH = 1.0; // m/s2 above the gravity baseline
const LOW = -0.2;
const MIN_GAP_MS = 250; // 240 steps a minute at most
const MAX_GAP_MS = 2000;
const CONFIRM = 6;

export class StepDetector {
  constructor() { this.reset(); }

  reset() {
    this.base = null;
    this.sig = 0;
    this.armed = true;
    this.lastT = null;
    this.lastStep = -Infinity;
    this.pending = 0;
    this.confirmed = false;
    this.count = 0;
  }

  // t in milliseconds; x, y, z = acceleration including gravity in m/s2. Returns the steps added by this sample.
  feed(t, x, y, z) {
    const m = Math.sqrt(x * x + y * y + z * z);
    if (!Number.isFinite(m) || !Number.isFinite(t)) return 0;
    if (this.base == null) { this.base = m; this.lastT = t; return 0; }
    const dt = Math.min(200, Math.max(1, t - this.lastT));
    this.lastT = t;
    this.base += (m - this.base) * (1 - Math.exp(-dt / 1000)); // gravity and phone tilt, about 1 s
    this.sig += (m - this.base - this.sig) * (1 - Math.exp(-dt / 40)); // removes fast vibration
    let added = 0;
    if (this.armed && this.sig > HIGH) {
      this.armed = false;
      added = this.peak(t);
    } else if (!this.armed && this.sig < LOW) {
      this.armed = true;
    }
    return added;
  }

  peak(t) {
    const gap = t - this.lastStep;
    if (gap < MIN_GAP_MS) return 0;
    if (gap > MAX_GAP_MS) { this.confirmed = false; this.pending = 0; }
    this.lastStep = t;
    if (this.confirmed) { this.count++; return 1; }
    this.pending++;
    if (this.pending < CONFIRM) return 0;
    const n = this.pending;
    this.pending = 0;
    this.confirmed = true;
    this.count += n;
    return n;
  }
}

// ---------- storage ----------
function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

// ---------- tracker ----------
let run = readJson(KEY); // { startedAt, active, points: [[t,lat,lon,acc]], steps: [[t,count]], stepCount, pauses: [[from,to]], motion, motionSeen, gpsDenied }
let watchId = null;
let detector = null;
let motionOn = false;
let lastMotionAt = 0;
let wakeLock = null;
let wakeState = 'off'; // on | off | unsupported | failed
let tickTimer = null;
let lastTick = 0;
let lastSave = 0;
let lastStepSample = 0;
let lastFixAt = 0;

const now = () => Date.now();
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

function save(force) {
  if (!run) return;
  const t = now();
  if (!force && t - lastSave < SAVE_EVERY_MS) return;
  lastSave = t;
  writeJson(KEY, run);
}

function onFix(pos) {
  if (!run || !run.active) return;
  const c = pos && pos.coords;
  if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
  const t = Number(pos.timestamp) || now();
  if (t < run.startedAt - 2000) return; // an old cached position from before the start
  const last = run.points[run.points.length - 1];
  if (last && t <= last[0]) return;
  run.points.push([t, round(c.latitude, 6), round(c.longitude, 6), Number.isFinite(c.accuracy) ? round(c.accuracy, 1) : null]);
  lastFixAt = now();
  save(false);
}

function onFixError(err) {
  if (!run) return;
  if (err && err.code === 1) { run.gpsDenied = true; save(true); }
}

function onMotion(e) {
  const a = e && e.accelerationIncludingGravity;
  if (!a || a.x == null || !run || !run.active) return;
  addMotion(performance.now(), a.x, a.y, a.z);
}

function addMotion(t, x, y, z) {
  if (!detector) return;
  lastMotionAt = now();
  if (!run.motionSeen) run.motionSeen = true;
  const n = detector.feed(t, x, y, z);
  if (n > 0) run.stepCount += n;
}

function sampleSteps(t) {
  const last = run.steps[run.steps.length - 1];
  if (!last || (last[1] !== run.stepCount && t - lastStepSample >= 1000) || t - lastStepSample >= 10000) {
    run.steps.push([t, run.stepCount]);
    lastStepSample = t;
  }
}

// Heartbeat: notices when the page was frozen (screen locked, app in the background) and saves progress.
function tick() {
  if (!run || !run.active) return;
  const t = now();
  if (lastTick && t - lastTick >= PAUSE_MIN_MS) run.pauses.push([lastTick, t]);
  lastTick = t;
  try { localStorage.setItem(ALIVE_KEY, String(t)); } catch (e) { /* storage full: progress is still in memory */ }
  sampleSteps(t);
  save(false);
}

async function lockScreen() {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) { wakeState = 'unsupported'; return; }
  if (wakeLock || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeState = 'on';
    wakeLock.addEventListener('release', () => { wakeLock = null; if (wakeState === 'on') wakeState = 'off'; });
  } catch (e) {
    wakeState = 'failed';
  }
}

function onVisibility() {
  if (!run || !run.active || watchId == null) return;
  if (document.hidden) { save(true); return; }
  tick();
  lockScreen();
}

function attach() {
  if (!run || !run.active || watchId != null) return;
  // A run that was open before (page closed or reloaded): the time it was closed is a pause.
  const alive = Number(localStorage.getItem(ALIVE_KEY)) || 0;
  const lastKnown = Math.max(alive, run.startedAt);
  if (now() - lastKnown >= PAUSE_MIN_MS && run.points.length + run.steps.length > 0) run.pauses.push([lastKnown, now()]);
  detector = new StepDetector();
  lastTick = now();
  lastStepSample = 0;
  watchId = navigator.geolocation.watchPosition(onFix, onFixError, { enableHighAccuracy: true, maximumAge: 0 });
  if (!motionOn && typeof window !== 'undefined') { window.addEventListener('devicemotion', onMotion); motionOn = true; }
  document.addEventListener('visibilitychange', onVisibility);
  tickTimer = setInterval(tick, 1000);
  tick();
  lockScreen();
  save(true);
}

function detach() {
  if (watchId != null) { try { navigator.geolocation.clearWatch(watchId); } catch (e) { /* ignore */ } }
  watchId = null;
  if (motionOn) { window.removeEventListener('devicemotion', onMotion); motionOn = false; }
  document.removeEventListener('visibilitychange', onVisibility);
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = null;
  if (wakeLock) { try { wakeLock.release(); } catch (e) { /* ignore */ } }
  wakeLock = null;
  if (wakeState === 'on') wakeState = 'off';
}

export const webRun = {
  supported() {
    return typeof navigator !== 'undefined' && 'geolocation' in navigator && (typeof window === 'undefined' || window.isSecureContext !== false);
  },

  // Must be the first thing awaited in a tap handler: iPhones only show the Motion prompt during a tap.
  async requestMotion() {
    if (typeof DeviceMotionEvent === 'undefined') return 'unavailable';
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try { return (await DeviceMotionEvent.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch (e) { return 'denied'; }
    }
    return 'granted';
  },

  requestLocation() {
    return new Promise((resolve) => {
      if (!webRun.supported()) { resolve('unavailable'); return; }
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      navigator.geolocation.getCurrentPosition(
        () => finish('granted'),
        (err) => finish(err && err.code === 1 ? 'denied' : err && err.code === 3 ? 'timeout' : 'unavailable'),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      );
      setTimeout(() => finish('timeout'), 20000);
    });
  },

  start(motion) {
    detach();
    run = { startedAt: now(), active: true, points: [], steps: [[now(), 0]], stepCount: 0, pauses: [], motion: motion || 'unavailable', motionSeen: false, gpsDenied: false };
    try { localStorage.setItem(ALIVE_KEY, String(now())); } catch (e) { /* ignore */ }
    attach();
  },

  // Continue a run after the page was closed. Call from a tap (the Motion permission may be asked again).
  async resume() {
    if (!run || !run.active) return;
    const motion = await webRun.requestMotion();
    if (motion === 'granted') run.motion = 'granted';
    attach();
  },

  stop() {
    if (!run) return;
    tick();
    const last = run.steps[run.steps.length - 1];
    if (run.active && (!last || last[1] !== run.stepCount)) run.steps.push([now(), run.stepCount]); // the final count, even within a second of the last reading
    detach();
    run.active = false;
    run.endedAt = now();
    save(true);
  },

  clear() {
    detach();
    run = null;
    try { localStorage.removeItem(KEY); localStorage.removeItem(ALIVE_KEY); } catch (e) { /* ignore */ }
  },

  active() { return !!(run && run.active); },
  running() { return watchId != null; },

  missed() {
    const list = (run && run.pauses) || [];
    return { count: list.length, ms: list.reduce((sum, p) => sum + Math.max(0, p[1] - p[0]), 0) };
  },

  data() {
    if (!run) return null;
    return {
      startedAt: run.startedAt,
      points: run.points.map((p) => ({ t: p[0], lat: p[1], lon: p[2], acc: p[3] })),
      steps: run.steps.map((s) => ({ t: s[0], count: s[1] })),
      motion: run.motion,
      motionSeen: !!run.motionSeen,
      motionLive: now() - lastMotionAt < 5000,
      gpsDenied: !!run.gpsDenied,
      wake: wakeState,
      lastFixAgoMs: lastFixAt ? now() - lastFixAt : null,
    };
  },

  // For automated tests only.
  _test: {
    fix(t, lat, lon, acc) { onFix({ timestamp: t, coords: { latitude: lat, longitude: lon, accuracy: acc } }); },
    motion(t, x, y, z) { if (run && run.active) addMotion(t, x, y, z); },
    tick() { tick(); },
    pause(ms) { if (run && run.active) { lastTick = now() - ms; tick(); } },
    raw() { return run; },
  },
};
