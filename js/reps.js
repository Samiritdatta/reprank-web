// Counts reps from MediaPipe pose landmarks (33 points, x and y normalised 0..1).
// Works best with the phone placed side-on to the user, whole body in view.

export const LM = {
  nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
};

export const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32],
];

const VIS_MIN = 0.5;
const SMOOTH = 0.45;

// Angle thresholds in degrees. Starting values, to be tuned with test recordings.
export const THRESHOLDS = {
  pushup: { up: 150, down: 95, bodyMin: 140, torsoTiltMax: 40 },
  squat: { up: 160, down: 105 },
  situp: { lying: 120, sitting: 75, torsoTiltMax: 35 },
  plank: { bodyMin: 160, tiltMax: 35 },
};

function pt(lm, i, aspect) {
  const p = lm[i];
  if (!p) return { x: 0, y: 0, v: 0 };
  return { x: p.x * aspect, y: p.y, v: p.visibility == null ? 1 : p.visibility };
}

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

function pickSide(lm, aspect) {
  const keys = ['Shoulder', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Ankle'];
  const L = keys.map((k) => pt(lm, LM['l' + k], aspect));
  const R = keys.map((k) => pt(lm, LM['r' + k], aspect));
  const avg = (arr) => arr.reduce((s, p) => s + p.v, 0) / arr.length;
  const s = avg(L) >= avg(R) ? L : R;
  return { shoulder: s[0], elbow: s[1], wrist: s[2], hip: s[3], knee: s[4], ankle: s[5], vis: Math.max(avg(L), avg(R)) };
}

export class RepCounter {
  constructor(kind) {
    this.kind = kind;
    this.reps = 0;
    this.holdMs = 0;
    this.phase = 'waiting';
    this.smoothed = null;
    this.cycleBad = false;
    this.tracking = false;
    this.hint = 'Get your whole body in view';
    this.startT = null;
    this.lastT = null;
    this.visSum = 0;
    this.visN = 0;
    this.lastEvent = null; // 'rep' | 'bad' | null, cleared after each update
    this.angle = null;
  }

  smooth(v) {
    this.smoothed = this.smoothed == null ? v : this.smoothed + SMOOTH * (v - this.smoothed);
    return this.smoothed;
  }

  update(lm, t, aspect = 4 / 3) {
    this.lastEvent = null;
    const dt = this.lastT == null ? 0 : Math.max(0, Math.min(500, t - this.lastT));
    this.lastT = t;
    if (this.startT == null) this.startT = t;

    if (!lm || lm.length < 29) {
      this.tracking = false;
      this.hint = 'Step back so your whole body is in view';
      return this.snapshot();
    }
    const s = pickSide(lm, aspect);
    const lower = s.ankle.v >= VIS_MIN ? s.ankle : s.knee;
    const needed = {
      pushup: [s.shoulder, s.elbow, s.wrist, s.hip, lower],
      squat: [s.shoulder, s.hip, s.knee, s.ankle],
      situp: [s.shoulder, s.hip, s.knee],
      plank: [s.shoulder, s.hip, lower],
    }[this.kind] || [];
    if (needed.some((p) => p.v < VIS_MIN)) {
      this.tracking = false;
      this.hint = 'Step back so your whole body is in view';
      return this.snapshot();
    }
    this.tracking = true;
    this.visSum += needed.reduce((sum, p) => sum + p.v, 0) / needed.length;
    this.visN++;

    if (this.kind === 'pushup') this.pushup(s, lower);
    else if (this.kind === 'squat') this.squat(s);
    else if (this.kind === 'situp') this.situp(s);
    else if (this.kind === 'plank') this.plank(s, lower, dt);
    return this.snapshot();
  }

  completeRep(okHint) {
    if (this.cycleBad) {
      this.lastEvent = 'bad';
      this.hint = 'That rep did not count. Keep your form.';
    } else {
      this.reps++;
      this.lastEvent = 'rep';
      this.hint = okHint;
    }
    this.cycleBad = false;
  }

  pushup(s, lower) {
    const T = THRESHOLDS.pushup;
    const a = this.smooth(angleAt(s.shoulder, s.elbow, s.wrist));
    this.angle = a;
    const body = angleAt(s.shoulder, s.hip, lower);
    const torso = tilt(s.shoulder, s.hip);
    const formOk = body >= T.bodyMin && torso <= T.torsoTiltMax;
    if (!formOk) {
      if (this.phase !== 'waiting') this.cycleBad = true;
      this.hint = torso > T.torsoTiltMax ? 'Get into push-up position, side-on to the camera' : 'Keep your body in a straight line';
      return;
    }
    if (this.phase === 'waiting') {
      if (a >= T.up) { this.phase = 'up'; this.cycleBad = false; this.hint = 'Lower your chest'; }
      else this.hint = 'Start with straight arms';
    } else if (this.phase === 'up') {
      if (a >= T.up) this.cycleBad = false; // back at the top with good form
      if (a <= T.down) { this.phase = 'down'; this.hint = 'Push up'; }
      else this.hint = 'Lower your chest';
    } else if (this.phase === 'down' && a >= T.up) {
      this.phase = 'up';
      this.completeRep('Good rep');
    }
  }

  squat(s) {
    const T = THRESHOLDS.squat;
    const a = this.smooth(angleAt(s.hip, s.knee, s.ankle));
    this.angle = a;
    const upright = s.shoulder.y < s.hip.y;
    if (!upright) {
      if (this.phase !== 'waiting') this.cycleBad = true;
      this.hint = 'Stand side-on to the camera';
      return;
    }
    if (this.phase === 'waiting') {
      if (a >= T.up) { this.phase = 'up'; this.cycleBad = false; this.hint = 'Squat down until your thighs are level'; }
      else this.hint = 'Stand up straight to start';
    } else if (this.phase === 'up') {
      if (a >= T.up) this.cycleBad = false;
      if (a <= T.down) { this.phase = 'down'; this.hint = 'Stand up'; }
      else this.hint = 'Go lower';
    } else if (this.phase === 'down' && a >= T.up) {
      this.phase = 'up';
      this.completeRep('Good rep');
    }
  }

  situp(s) {
    const T = THRESHOLDS.situp;
    const a = this.smooth(angleAt(s.shoulder, s.hip, s.knee));
    this.angle = a;
    const torso = tilt(s.shoulder, s.hip);
    if (this.phase === 'waiting') {
      if (a >= T.lying && torso <= T.torsoTiltMax) { this.phase = 'lying'; this.hint = 'Sit up'; }
      else this.hint = 'Lie on your back, knees bent, side-on to the camera';
    } else if (this.phase === 'lying') {
      if (a <= T.sitting) { this.phase = 'sitting'; this.completeRep('Good rep. Lie back down'); }
      else this.hint = 'Sit up';
    } else if (this.phase === 'sitting') {
      if (a >= T.lying && torso <= T.torsoTiltMax) { this.phase = 'lying'; this.hint = 'Sit up'; }
      else this.hint = 'Lie back down';
    }
  }

  plank(s, lower, dt) {
    const T = THRESHOLDS.plank;
    const body = this.smooth(angleAt(s.shoulder, s.hip, lower));
    this.angle = body;
    const level = tilt(s.shoulder, lower) <= T.tiltMax;
    if (body >= T.bodyMin && level) {
      if (this.phase !== 'holding') this.phase = 'holding';
      this.holdMs += dt;
      this.hint = 'Hold it';
    } else {
      this.phase = 'resting';
      this.hint = level ? 'Straighten your body' : 'Get into plank position, side-on to the camera';
    }
  }

  get amount() {
    return this.kind === 'plank' ? Math.floor(this.holdMs / 1000) : this.reps;
  }

  snapshot() {
    return { amount: this.amount, reps: this.reps, holdMs: this.holdMs, phase: this.phase, hint: this.hint, tracking: this.tracking, event: this.lastEvent, angle: this.angle };
  }

  summary() {
    return {
      amount: this.amount,
      durationMs: this.startT == null || this.lastT == null ? 0 : Math.round(this.lastT - this.startT),
      confidence: this.visN ? Math.round((this.visSum / this.visN) * 100) / 100 : 0,
    };
  }
}
