// Turns a GPS track and step-counter samples into distance, moving time, pace and a run/walk verdict.
// The route itself never leaves the phone; only the summary is sent to the server.
import { RUN_RULE } from './rules.js';

const EARTH_M = 6371008.8;
const MAX_ACCURACY_M = 30; // ignore fixes less accurate than this
const GAP_MS = 60000; // longer than this without a fix: the distance in between is not counted
const STILL_MS = 30000; // no movement for this long: waiting, not moving
const MIN_STEP_M = 15; // movement smaller than this (or than the GPS accuracy) is treated as GPS noise
const SMOOTH_WINDOW = 2; // average each fix with up to 2 fixes either side (within 15 s) to cancel GPS jitter

const rad = (d) => (d * Math.PI) / 180;

export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// points: [{ t, lat, lon, acc }] (t in ms), steps: [{ t, count }] (phone step counter readings)
export function analyzeTrack(points, steps) {
  const raw = (points || []).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && (p.acc == null || p.acc <= MAX_ACCURACY_M))
    .sort((a, b) => a.t - b.t);
  const good = raw.map((p, i) => {
    let lat = 0; let lon = 0; let n = 0;
    for (let j = Math.max(0, i - SMOOTH_WINDOW); j <= Math.min(raw.length - 1, i + SMOOTH_WINDOW); j++) {
      if (Math.abs(raw[j].t - p.t) > 15000) continue;
      lat += raw[j].lat; lon += raw[j].lon; n++;
    }
    return { t: p.t, lat: lat / n, lon: lon / n, acc: p.acc };
  });
  let distanceM = 0;
  let movingMs = 0;
  let vehicleMs = 0;
  const maxMs = RUN_RULE.maxKmh / 3.6;
  let anchor = good[0] || null;
  for (let i = 1; i < good.length; i++) {
    const p = good[i];
    const dt = p.t - anchor.t;
    if (dt <= 0) continue;
    const d = haversine(anchor, p);
    const threshold = Math.max(MIN_STEP_M, ((anchor.acc || 0) + (p.acc || 0)) / 2);
    if (d < threshold) {
      if (dt > STILL_MS) anchor = { ...anchor, t: p.t }; // standing still: restart the clock here
      continue;
    }
    if (dt > GAP_MS) { anchor = p; continue; } // lost GPS: do not guess the distance
    const speed = d / (dt / 1000);
    if (speed > maxMs) vehicleMs += dt;
    else { distanceM += d; movingMs += dt; }
    anchor = p;
  }

  // Steps: add up increases between readings (the counter resets to 0 if the phone restarts).
  const s = (steps || []).filter((x) => x && Number.isFinite(x.count)).sort((a, b) => a.t - b.t);
  let stepCount = 0;
  for (let i = 1; i < s.length; i++) {
    const delta = s[i].count - s[i - 1].count;
    stepCount += delta >= 0 ? delta : s[i].count;
  }

  const avgKmh = movingMs > 0 ? (distanceM / (movingMs / 1000)) * 3.6 : 0;
  const cadence = movingMs > 0 ? stepCount / (movingMs / 60000) : 0;
  return {
    distanceM: Math.round(distanceM),
    movingMs: Math.round(movingMs),
    vehicleMs: Math.round(vehicleMs),
    steps: Math.round(stepCount),
    avgKmh: Math.round(avgKmh * 100) / 100,
    cadence: Math.round(cadence),
    mode: avgKmh >= RUN_RULE.runMinKmh ? 'run' : 'walk',
    points: good.length,
    lastFix: raw.length ? raw[raw.length - 1] : null,
  };
}

// Same checks the server runs (supabase/schema.sql).
export function validateRun(s, hasStepSensor) {
  const R = RUN_RULE;
  if (!hasStepSensor) return { ok: false, reason: 'no_step_sensor' };
  if (s.vehicleMs > 0 && s.vehicleMs > R.maxVehicleShare * (s.movingMs + s.vehicleMs)) return { ok: false, reason: 'vehicle' };
  if (!(s.distanceM >= R.minMeters)) return { ok: false, reason: 'short' };
  if (s.distanceM > R.maxMeters || s.movingMs > R.maxMs) return { ok: false, reason: 'too_many' };
  if (s.movingMs <= 0 || s.avgKmh > R.maxKmh) return { ok: false, reason: 'vehicle' };
  if (!s.steps) return { ok: false, reason: 'steps_mismatch' };
  const perStep = s.distanceM / s.steps;
  if (perStep > R.maxMetersPerStep || perStep < R.minMetersPerStep) return { ok: false, reason: 'steps_mismatch' };
  if (s.steps / (s.movingMs / 60000) > R.maxCadence) return { ok: false, reason: 'steps_mismatch' };
  return { ok: true, reason: null };
}

export function runXp(s) {
  const per = s.mode === 'run' ? RUN_RULE.runMetersPerXp : RUN_RULE.walkMetersPerXp;
  return Math.floor(Math.max(0, s.distanceM) / per);
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function formatPace(distanceM, movingMs) {
  if (distanceM < 20 || movingMs <= 0) return '-';
  const secPerKm = movingMs / 1000 / (distanceM / 1000);
  if (secPerKm > 3600) return '-';
  const m = Math.floor(secPerKm / 60);
  const sec = Math.round(secPerKm % 60);
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function formatKm(m) {
  return (Math.max(0, m) / 1000).toFixed(2);
}
