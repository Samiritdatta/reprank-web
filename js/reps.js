// Counts reps from MediaPipe pose landmarks (33 points, x and y normalised 0..1).
//
// Built to be forgiving, because the point is to get people moving:
// - It counts the movement, not a perfect angle: a rep is the body going down (or up, for sit-ups) by a clear
//   amount, measured against the person's own body size, and coming back at least halfway.
// - It works with the phone beside the person or in front of them, and for half, knee and incline push-ups.
// - A body point the tracker loses for a moment (hands hidden under the body at the bottom of a push-up) is kept
//   at its last position for up to a second instead of stopping the count. Both sides of the body are used.
// - Form tips never cancel a rep.
// What still stops counting: standing up during push-ups or planks (so bobbing while standing earns nothing),
// reps faster than any real rep, and nobody in view.

export const LM = {
  nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
};

export const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32],
];

const USED = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const VIS_USE = 0.3; // use a point when the tracker is at least this sure of it
const HOLD_MS = 1000; // a point that drops out keeps its last position for this long
const LOST_MS = 1500; // nobody usable in view for this long: tracking is lost

// Movement needed for a rep, in body sizes (about the shoulder-to-hip length). Starting values.
export const SETTINGS = {
  pushup: { minTravel: 0.12, adapt: 0.3, back: 0.5, minRepMs: 300 },
  squat: { minTravel: 0.2, adapt: 0.3, back: 0.5, minRepMs: 300 },
  situp: { minTravel: 0.18, adapt: 0.3, back: 0.5, minRepMs: 300 },
  plank: { graceMs: 1500, armMin: 0.15, bodyMinDeg: 120, settleMs: 300 },
};

export function angleAt(a, b, c) {
  const abx = a.x - b.x, aby = a.y - b.y, cbx = c.x - b.x, cby = c.y - b.y;
  const m = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (!m) return 180;
  const cos = Math.max(-1, Math.min(1, (abx * cbx + aby * cby) / m));
  return (Math.acos(cos) * 180) / Math.PI;
}

// 0 = horizontal line, 90 = vertical line.
export function tilt(a, b) {
  return (Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * 180) / Math.PI;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function mid(a, b) {
  if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: (a.v + b.v) / 2, live: a.live || b.live };
  return a || b || null;
}
function median(arr) {
  const s = [...arr].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Remembers the last good position of each body point.
class Points {
  constructor() { this.last = {}; }

  update(lm, t, aspect) {
    if (!lm) return;
    for (const i of USED) {
      const p = lm[i];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const v = p.visibility == null ? 1 : p.visibility;
      if (v >= VIS_USE) this.last[i] = { x: p.x * aspect, y: p.y, v, t };
    }
  }

  get(i, t) {
    const p = this.last[i];
    if (!p || t - p.t > HOLD_MS) return null;
    return { x: p.x, y: p.y, v: p.v, live: p.t === t };
  }
}

// Counts swings away from a rest position and back. d grows away from rest (push-up: shoulders lower).
// A rep: d moves away by at least `need`, then comes back at least halfway. Turning points are found with
// the same `need`, so jitter smaller than that is ignored and slow drifts re-set the rest position.
class Swing {
  constructor(cfg) {
    this.cfg = cfg;
    this.depths = [];
    this.lastRepT = -Infinity;
    this.reset();
  }

  reset() {
    this.dir = 'rest';
    this.ext = null; // most rested point while heading to rest, furthest point while heading away
    this.top = null;
    this.bottom = null;
    this.pending = false;
    this.topOk = true;
  }

  need() {
    const C = this.cfg;
    if (this.depths.length < 2) return C.minTravel;
    return Math.max(C.minTravel, C.adapt * median(this.depths));
  }

  typical() { return this.depths.length >= 2 ? median(this.depths) : null; }

  // Returns { rep, depth } when a rep completes. topOk: was the person in a valid start position at this moment.
  update(d, t, size, topOk = true) {
    const need = this.need() * size;
    const turn = need * 0.5; // a change of direction this big marks a turning point
    if (this.ext == null) { this.ext = d; this.topOk = topOk; return null; }
    if (this.dir === 'rest') {
      if (d <= this.ext) { this.ext = d; this.topOk = topOk; }
      else if (d - this.ext >= turn) {
        this.top = this.ext;
        this.dir = 'away';
        this.ext = d;
        this.pending = false;
      }
    } else if (d >= this.ext) {
      this.ext = d;
    } else if (this.ext - d >= turn) {
      this.bottom = this.ext;
      this.dir = 'rest';
      this.ext = d;
      this.pending = this.bottom - this.top >= need; // deep enough to be a rep
    }
    if (this.dir === 'rest' && this.pending && this.bottom - d >= Math.max(turn, this.cfg.back * (this.bottom - this.top))) {
      this.pending = false;
      const depth = (this.bottom - this.top) / size;
      if (!this.topOk || t - this.lastRepT < this.cfg.minRepMs) return { rep: false, depth };
      this.lastRepT = t;
      this.depths.push(depth);
      if (this.depths.length > 7) this.depths.shift();
      return { rep: true, depth };
    }
    return null;
  }

  // How far the current movement has gone, 0..1 of the person's usual depth (for a depth bar).
  progress(d, size) {
    if (this.dir !== 'away' || this.top == null) return 0;
    const usual = this.typical() || this.cfg.minTravel * 2.5;
    return Math.max(0, Math.min(1, (d - this.top) / size / usual));
  }
}

const HINTS = {
  pushup: { lost: 'Move so your shoulders and arms are in view', wrong: 'Get down into push-up position', ready: 'Ready. Go down and push back up', away: 'Push back up', good: 'Good rep', deeper: 'Good. Try going a little lower' },
  squat: { lost: 'Step back so your whole body is in view', wrong: 'Stand up, facing or side-on to the camera', ready: 'Ready. Squat down and stand back up', away: 'Stand back up', good: 'Good rep', deeper: 'Good. Try sitting a little lower' },
  situp: { lost: 'Move so your upper body is in view', wrong: 'Lie on your back to start', ready: 'Ready. Sit up', away: 'Lie back down', good: 'Good rep', deeper: 'Good. Try coming up a little higher' },
  plank: { lost: 'Move so your body is in view', wrong: 'Get into plank position', ready: 'Hold it', away: 'Hold it', good: 'Hold it', deeper: 'Hold it' },
};

export class RepCounter {
  constructor(kind) {
    this.kind = kind;
    this.cfg = SETTINGS[kind] || SETTINGS.pushup;
    this.hints = HINTS[kind] || HINTS.pushup;
    this.points = new Points();
    this.swing = new Swing(this.cfg);
    this.reps = 0;
    this.holdMs = 0;
    this.graceMs = 0;
    this.lastInPos = null;
    this.posScore = 0;
    this.phase = 'waiting';
    this.tracking = false;
    this.hint = 'Get into view of the camera';
    this.startT = null;
    this.lastT = null;
    this.firstTrackT = null;
    this.trackedMs = 0;
    this.visSum = 0;
    this.visN = 0;
    this.lastSignalT = null;
    this.size = null;
    this.offsets = {};
    this.raw = [];
    this.smoothed = null;
    this.lastEvent = null; // 'rep' | null, cleared after each update
    this.depth = 0;
    this.angle = null; // kept for older callers
  }

  update(lm, t, aspect = 4 / 3) {
    this.lastEvent = null;
    const dt = this.lastT == null ? 0 : Math.max(0, Math.min(500, t - this.lastT));
    this.lastT = t;
    if (this.startT == null) this.startT = t;
    this.points.update(lm && lm.length >= 29 ? lm : null, t, aspect);

    const f = this.features(t);
    const signal = this.signal(f);
    const was = this.tracking;
    this.tracking = signal != null && this.size != null;
    if (this.tracking) {
      this.lastSignalT = t;
      if (this.firstTrackT == null) this.firstTrackT = t;
      if (was) this.trackedMs += dt;
      this.visSum += signal.v;
      this.visN++;
    } else if (this.lastSignalT == null || t - this.lastSignalT > LOST_MS) {
      // Nobody in view: forget the movement in progress (reps already counted stay).
      this.swing.reset();
      this.raw = [];
      this.smoothed = null;
    }

    if (this.kind === 'plank') {
      this.plank(f, t, dt);
      return this.snapshot();
    }
    if (!this.tracking) {
      this.hint = this.hints.lost;
      this.depth = 0;
      return this.snapshot();
    }

    const d = this.smooth(signal.d);
    let allowed = true;
    let topOk = true;
    if (this.kind === 'pushup') allowed = !this.standing(f);
    else if (this.kind === 'squat') allowed = this.uprightish(f);
    else if (this.kind === 'situp') topOk = this.lying(f);

    if (!allowed) {
      this.swing.reset();
      this.phase = 'waiting';
      this.hint = this.hints.wrong;
      this.depth = 0;
      return this.snapshot();
    }
    const res = this.swing.update(d, t, this.size, topOk);
    this.depth = this.swing.progress(d, this.size);
    if (res && res.rep) {
      this.reps++;
      this.lastEvent = 'rep';
      const usual = this.swing.typical();
      this.hint = usual && res.depth < 0.6 * usual ? this.hints.deeper : this.hints.good;
      this.hintUntil = t + 1500;
    } else if (!this.hintUntil || t > this.hintUntil) {
      if (this.kind === 'situp' && this.swing.dir === 'rest' && !topOk) this.hint = this.hints.wrong;
      else this.hint = this.swing.dir === 'away' ? this.hints.away : this.hints.ready;
    }
    this.phase = this.swing.dir === 'away' ? 'down' : 'up';
    return this.snapshot();
  }

  features(t) {
    const g = (i) => this.points.get(i, t);
    const lS = g(11), rS = g(12), lE = g(13), rE = g(14), lW = g(15), rW = g(16);
    const lH = g(23), rH = g(24), lK = g(25), rK = g(26), lA = g(27), rA = g(28);
    const f = {
      nose: g(0), sh: mid(lS, rS), hip: mid(lH, rH), knee: mid(lK, rK), ank: mid(lA, rA), elb: mid(lE, rE), wri: mid(lW, rW),
    };
    // Body size from whatever is visible, so it works from the side (torso) or the front (shoulder width).
    const c = [];
    if (f.sh && f.hip) c.push(dist(f.sh, f.hip));
    if (lS && rS) c.push(dist(lS, rS) * 1.3);
    if (lS && lE && lW) c.push((dist(lS, lE) + dist(lE, lW)) / 1.2);
    if (rS && rE && rW) c.push((dist(rS, rE) + dist(rE, rW)) / 1.2);
    if (f.hip && f.knee) c.push(dist(f.hip, f.knee) * 1.1);
    if (c.length) {
      const s = Math.max(0.03, Math.max(...c));
      this.size = this.size == null ? s : this.size + 0.1 * (s - this.size);
    }
    return f;
  }

  // One number for the movement, from the best point available. Falls back to a second point (shifted by
  // the last known gap between the two) when the main one is hidden.
  signal(f) {
    const pick = (main, spare, key, flip) => {
      if (main && spare && main.live && spare.live) {
        const off = main.y - spare.y;
        this.offsets[key] = this.offsets[key] == null ? off : this.offsets[key] + 0.2 * (off - this.offsets[key]);
      }
      const off = this.offsets[key];
      let y = null;
      let v = 0;
      if (main && main.live && spare && spare.live && off != null) {
        y = (2 * main.y + spare.y + off) / 3; // both seen: average them to cancel tracker jitter
        v = main.v;
      } else if (main && main.live) { y = main.y; v = main.v; }
      else if (spare && spare.live && off != null) { y = spare.y + off; v = spare.v; }
      else if (main) { y = main.y; v = main.v; }
      else if (spare && off != null) { y = spare.y + off; v = spare.v; }
      if (y == null) return null;
      return { d: flip ? -y : y, v };
    };
    if (this.kind === 'pushup') return pick(f.sh, f.nose, 'nose', false);
    if (this.kind === 'squat') return pick(f.hip, f.sh, 'sh', false);
    if (this.kind === 'situp') return pick(f.sh, f.nose, 'nose', true);
    if (this.kind === 'plank') return pick(f.sh, f.nose, 'nose', false);
    return null;
  }

  smooth(v) {
    this.raw.push(v);
    if (this.raw.length > 3) this.raw.shift();
    const m = median(this.raw);
    this.smoothed = this.smoothed == null ? m : this.smoothed + 0.5 * (m - this.smoothed);
    return this.smoothed;
  }

  // Standing up: long upright legs, or an upright torso when the legs are out of view or not clearly short.
  // (Seen from the floor in front, a person doing push-ups has short legs in the picture, even if the hips
  // look lower than the shoulders.)
  standing(f) {
    const S = this.size;
    if (!S) return false;
    const upright = (a, b, k) => !!(a && b && b.y - a.y > k * S && b.y - a.y > 1.5 * Math.abs(b.x - a.x));
    if (upright(f.hip, f.knee, 0.6) || upright(f.hip, f.ank, 1.1)) return true;
    const legsShort = !!f.hip && !!(f.knee || f.ank)
      && (!f.knee || f.knee.y - f.hip.y < 0.45 * S) && (!f.ank || f.ank.y - f.hip.y < 0.8 * S);
    return upright(f.sh, f.hip, 0.8) && !legsShort;
  }

  // Squats: shoulders above hips with the torso more upright than flat (or hips not visible).
  uprightish(f) {
    if (!f.sh || !f.hip) return true;
    const dy = f.hip.y - f.sh.y;
    return dy > 0 && dy >= Math.abs(f.hip.x - f.sh.x) * 0.8;
  }

  // Sit-ups start lying down: not standing, shoulders roughly level with the hips.
  lying(f) {
    if (this.standing(f)) return false;
    if (f.sh && f.hip) return Math.abs(f.hip.y - f.sh.y) < 0.5 * this.size;
    return true;
  }

  plank(f, t, dt) {
    const C = this.cfg;
    let inPos = false;
    if (this.tracking && !this.standing(f)) {
      const S = this.size;
      const below = f.sh ? [f.elb, f.wri].filter(Boolean).map((p) => (p.y - f.sh.y) / S) : [];
      const armsOk = !f.sh || below.length === 0 || Math.max(...below) >= C.armMin;
      const lower = f.ank || f.knee;
      const bodyOk = !(f.sh && f.hip && lower) || angleAt(f.sh, f.hip, lower) >= C.bodyMinDeg;
      inPos = armsOk && bodyOk;
    }
    // Smoothed so a one-frame glitch neither starts nor stops the clock.
    this.posScore += ((inPos ? 1 : 0) - this.posScore) * (1 - Math.exp(-dt / C.settleMs));
    const holding = this.phase === 'holding';
    if (this.posScore >= (holding ? 0.3 : 0.6)) {
      this.holdMs += dt + this.graceMs;
      this.graceMs = 0;
      this.lastInPos = t;
      this.phase = 'holding';
      this.hint = this.hints.ready;
    } else if (holding && this.lastInPos != null && t - this.lastInPos <= C.graceMs) {
      this.graceMs += dt; // a wobble or a moment out of view: keep the clock running for now
    } else {
      this.graceMs = 0;
      this.phase = this.holdMs > 0 ? 'resting' : 'waiting';
      this.hint = this.tracking ? (this.holdMs > 0 ? 'Paused. Get back into plank position' : this.hints.wrong) : this.hints.lost;
    }
  }

  get amount() {
    return this.kind === 'plank' ? Math.floor((this.holdMs + this.graceMs) / 1000) : this.reps;
  }

  snapshot() {
    return {
      amount: this.amount, reps: this.reps, holdMs: this.holdMs, phase: this.phase, hint: this.hint,
      tracking: this.tracking, event: this.lastEvent, depth: this.depth, angle: this.angle,
    };
  }

  summary() {
    const span = this.firstTrackT == null || this.lastT == null ? 0 : this.lastT - this.firstTrackT;
    const avgVis = this.visN ? this.visSum / this.visN : 0;
    const trackedShare = span > 0 ? this.trackedMs / span : 0;
    // Quality: how sure the tracker was of the main points, scaled down if the person was out of view most of the time.
    const confidence = avgVis * Math.min(1, trackedShare / 0.5);
    return {
      amount: this.kind === 'plank' ? Math.floor(this.holdMs / 1000) : this.reps,
      durationMs: this.startT == null || this.lastT == null ? 0 : Math.round(this.lastT - this.startT),
      confidence: Math.round(confidence * 100) / 100,
    };
  }
}
