// Warm-up and recovery: follow a dotted body outline. When your body lines up with it, the move is captured.
//
// Each pose is a stick figure facing the camera. Matching compares the direction of each body part that matters
// for the pose (upper arm, forearm, thigh, shin, torso) with the outline, with generous room for error, so where
// you stand and how tall you are do not matter. Like rep counting, it is built to be forgiving.
//
// Coordinates: the template is in body units (shoulder-to-hip length = 1), origin at the middle of the hips,
// y pointing down, +x towards the picture's right, which is the person's LEFT side when they face the camera
// (MediaPipe landmark 11 = left shoulder).

const D = Math.PI / 180;

export const BONES = {
  torso: { from: 'hipMid', to: 'shoulderMid', tol: 14 },
  la_u: { from: 11, to: 13, tol: 35 }, la_f: { from: 13, to: 15, tol: 45 },
  ra_u: { from: 12, to: 14, tol: 35 }, ra_f: { from: 14, to: 16, tol: 45 },
  ll_t: { from: 23, to: 25, tol: 28 }, ll_s: { from: 25, to: 27, tol: 35 },
  rl_t: { from: 24, to: 26, tol: 28 }, rl_s: { from: 26, to: 28, tol: 35 },
};
const LIMB_BONES = { torso: ['torso'], la: ['la_u', 'la_f'], ra: ['ra_u', 'ra_f'], ll: ['ll_t', 'll_s'], rl: ['rl_t', 'rl_s'] };
export const OUTLINE = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const VIS_MIN = 0.35;

// Angles in degrees from pointing straight down; positive = outwards to that side, 180 = straight up.
// tilt: torso lean, positive = towards the picture's right.
const DEFAULT_SPEC = { la: [8, 5], ra: [8, 5], ll: [3, 3], rl: [3, 3], tilt: 0, req: ['la', 'ra'] };
const fullSpec = (spec) => {
  const s = { ...DEFAULT_SPEC };
  for (const [k, v] of Object.entries(spec || {})) if (v !== undefined) s[k] = v;
  return s;
};

export function pose(spec) {
  const s = fullSpec(spec);
  const t = s.tilt * D;
  const P = {};
  const shoulderMid = { x: Math.sin(t), y: -Math.cos(t) };
  const perp = { x: Math.cos(t), y: Math.sin(t) };
  P[11] = { x: shoulderMid.x + perp.x * 0.42, y: shoulderMid.y + perp.y * 0.42 };
  P[12] = { x: shoulderMid.x - perp.x * 0.42, y: shoulderMid.y - perp.y * 0.42 };
  P[0] = { x: shoulderMid.x + Math.sin(t) * 0.5, y: shoulderMid.y - Math.cos(t) * 0.5 };
  P[23] = { x: 0.22, y: 0 };
  P[24] = { x: -0.22, y: 0 };
  const dir = (a, side) => ({ x: side * Math.sin(a * D), y: Math.cos(a * D) });
  const limb = (root, mid, end, [a1, a2], side, l1, l2) => {
    const d1 = dir(a1, side);
    P[mid] = { x: P[root].x + d1.x * l1, y: P[root].y + d1.y * l1 };
    const d2 = dir(a2, side);
    P[end] = { x: P[mid].x + d2.x * l2, y: P[mid].y + d2.y * l2 };
  };
  limb(11, 13, 15, s.la, 1, 0.62, 0.58);
  limb(12, 14, 16, s.ra, -1, 0.62, 0.58);
  limb(23, 25, 27, s.ll, 1, 0.95, 0.95);
  limb(24, 26, 28, s.rl, -1, 0.95, 0.95);
  P.hipMid = { x: 0, y: 0 };
  P.shoulderMid = shoulderMid;
  return { spec: s, points: P, bones: s.req.flatMap((l) => LIMB_BONES[l]) };
}

// The same pose on the other side of the body.
export function mirrorSpec(spec) {
  const swap = { la: 'ra', ra: 'la', ll: 'rl', rl: 'll', torso: 'torso' };
  const s = fullSpec(spec);
  return { ...s, la: s.ra, ra: s.la, ll: s.rl, rl: s.ll, tilt: -s.tilt, req: s.req.map((l) => swap[l]) };
}

const angleOf = (a, b, aspect) => Math.atan2(b.y - a.y, (b.x - a.x) * aspect) / D;
const angleDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

function pointOf(lm, key) {
  if (key === 'hipMid' || key === 'shoulderMid') {
    const [a, b] = key === 'hipMid' ? [23, 24] : [11, 12];
    const pa = lm[a]; const pb = lm[b];
    if (!pa || !pb) return null;
    return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, v: Math.min(vis(pa), vis(pb)) };
  }
  const p = lm[key];
  return p ? { x: p.x, y: p.y, v: vis(p) } : null;
}
const vis = (p) => (p.visibility == null ? 1 : p.visibility);

// How well the body matches a pose: { score 0..1, match, seen, bad: [bones that are off] }.
export function matchPose(lm, tpl, aspect = 4 / 3) {
  if (!lm) return { score: 0, match: false, seen: false, bad: tpl.bones };
  let ok = 0;
  let seen = 0;
  const bad = [];
  for (const id of tpl.bones) {
    const b = BONES[id];
    const a = pointOf(lm, b.from);
    const c = pointOf(lm, b.to);
    if (!a || !c || a.v < VIS_MIN || c.v < VIS_MIN) { bad.push(id); continue; }
    seen++;
    const want = angleOf(tpl.points[b.from], tpl.points[b.to], 1);
    const have = angleOf(a, c, aspect);
    if (angleDiff(want, have) <= b.tol) ok++;
    else bad.push(id);
  }
  const score = tpl.bones.length ? ok / tpl.bones.length : 0;
  // Every bone that matters must line up; a single hidden forearm is forgiven.
  const forgiven = bad.length === 1 && /_f$/.test(bad[0]) && seen === tpl.bones.length - 1;
  return { score, match: ok === tpl.bones.length || forgiven, seen: seen >= Math.ceil(tpl.bones.length / 2), bad };
}

// ---------- the moves ----------
const P = {
  armsDown: { la: [8, 5], ra: [8, 5], req: ['la', 'ra'] },
  tPose: { la: [90, 90], ra: [90, 90], req: ['la', 'ra'] },
  armsUp: { la: [170, 175], ra: [170, 175], req: ['la', 'ra'] },
  bendRight: { tilt: 20, la: [20, 15], ra: [175, 200], req: ['torso'] },
  jackIn: { la: [10, 8], ra: [10, 8], ll: [3, 3], rl: [3, 3], req: ['la', 'ra', 'll', 'rl'] },
  jackOut: { la: [145, 155], ra: [145, 155], ll: [18, 18], rl: [18, 18], req: ['la', 'ra', 'll', 'rl'] },
  legOut: { la: [30, 30], ra: [30, 30], ll: [40, 40], rl: [2, 2], req: ['ll', 'rl'] },
  wideStand: { la: [30, 20], ra: [30, 20], ll: [18, 18], rl: [18, 18], req: ['ll', 'rl'] },
  wideSquat: { la: [70, 40], ra: [70, 40], ll: [60, 12], rl: [60, 12], req: ['ll', 'rl'] },
  reachUp: { la: [175, 178], ra: [175, 178], tilt: 0, req: ['la', 'ra', 'torso'] },
  sideStretch: { tilt: 22, la: [25, 20], ra: [190, 215], req: ['torso', 'ra'] },
  shoulderCross: { la: [-80, -85], ra: [40, -60], req: ['la'] },
  sideLunge: { la: [25, 20], ra: [25, 20], ll: [50, 8], rl: [35, 35], req: ['ll', 'rl'] },
  breathe: { la: [10, 6], ra: [10, 6], tilt: 0, req: ['la', 'ra', 'torso'] },
};
export const POSES = P;

// kind alternate: switch between poses A and B (one rep = A then B). kind hold: hold the pose for the seconds.
// side: 'either' = either side of the body; 'other' = the other side from the step before.
export const ROUTINES = {
  warmup: {
    id: 'warmup', name: 'Warm-up', xp: 10, minMs: 60000,
    intro: 'Five easy moves to get your body ready. About 3 minutes.',
    steps: [
      { id: 'arm_raise', name: 'Arm raises', kind: 'alternate', poses: [P.tPose, P.armsUp], reps: 8, tip: 'Arms out to the sides, then straight up.' },
      { id: 'side_bend', name: 'Side bends', kind: 'alternate', poses: [P.bendRight, mirrorSpec(P.bendRight)], reps: 6, tip: 'Lean to one side, then the other. Keep your hips still.' },
      { id: 'jacks', name: 'Jumping jacks', kind: 'alternate', poses: [P.jackIn, P.jackOut], reps: 10, tip: 'Feet together and arms down, then feet apart and arms up. Step out if you cannot jump.' },
      { id: 'leg_raise', name: 'Side leg raises', kind: 'alternate', poses: [P.legOut, mirrorSpec(P.legOut)], reps: 6, tip: 'Lift one leg out to the side, then the other. Hold a wall if you need to.' },
      { id: 'sumo', name: 'Wide squats', kind: 'alternate', poses: [P.wideStand, P.wideSquat], reps: 8, tip: 'Feet wide, toes out. Bend your knees out over your toes, then stand.' },
    ],
  },
  recovery: {
    id: 'recovery', name: 'Recovery', xp: 10, minMs: 90000,
    intro: 'Slow stretches to cool down after training. About 2 to 3 minutes.',
    steps: [
      { id: 'reach_up', name: 'Overhead reach', kind: 'hold', pose: P.reachUp, seconds: 20, tip: 'Reach both arms straight up and grow tall.' },
      { id: 'side_stretch_a', name: 'Side stretch', kind: 'hold', pose: P.sideStretch, side: 'either', seconds: 15, tip: 'One arm over your head, lean away from it.' },
      { id: 'side_stretch_b', name: 'Side stretch, other side', kind: 'hold', pose: P.sideStretch, side: 'other', seconds: 15, tip: 'Now the other arm, lean the other way.' },
      { id: 'shoulder_a', name: 'Shoulder stretch', kind: 'hold', pose: P.shoulderCross, side: 'either', seconds: 15, tip: 'Pull one straight arm across your chest.' },
      { id: 'shoulder_b', name: 'Shoulder stretch, other arm', kind: 'hold', pose: P.shoulderCross, side: 'other', seconds: 15, tip: 'Now the other arm.' },
      { id: 'lunge_a', name: 'Side lunge stretch', kind: 'hold', pose: P.sideLunge, side: 'either', seconds: 15, tip: 'Feet wide, bend one knee and keep the other leg straight.' },
      { id: 'lunge_b', name: 'Side lunge, other side', kind: 'hold', pose: P.sideLunge, side: 'other', seconds: 15, tip: 'Now bend the other knee.' },
      { id: 'breathe', name: 'Breathe', kind: 'hold', pose: P.breathe, seconds: 10, tip: 'Stand tall, arms down, slow deep breaths.' },
    ],
  },
};

export const CAPTURE_MS = 250; // the body must line up this long for a capture
const HOLD_GRACE_MS = 600; // a hold keeps counting through a wobble this long

// Runs a routine from pose frames. update() returns what happened this frame.
export class RoutineRunner {
  constructor(routine) {
    this.routine = routine;
    this.stepIdx = 0;
    this.captures = 0;
    this.holdMs = 0;
    this.matchSince = null;
    this.lastMatchAt = null;
    this.lastT = null;
    this.startedAt = null;
    this.completed = [];
    this.skipped = [];
    this.side = null; // 'normal' or 'mirror' for the step that set it
    this.done = false;
    this.lastResult = null;
  }

  get step() { return this.routine.steps[this.stepIdx] || null; }

  // The pose (or poses, for either side) the body should match now.
  targets() {
    const st = this.step;
    if (!st) return [];
    if (st.kind === 'alternate') return [{ tpl: pose(st.poses[this.captures % 2]), side: 'normal' }];
    if (st.side === 'either') return [{ tpl: pose(st.pose), side: 'normal' }, { tpl: pose(mirrorSpec(st.pose)), side: 'mirror' }];
    if (st.side === 'other') {
      const prev = this.side === 'mirror' ? 'normal' : 'mirror';
      return [{ tpl: pose(prev === 'mirror' ? mirrorSpec(st.pose) : st.pose), side: prev }];
    }
    return [{ tpl: pose(st.pose), side: 'normal' }];
  }

  progress() {
    const st = this.step;
    if (!st) return { have: 0, need: 0, label: '' };
    if (st.kind === 'alternate') return { have: Math.floor(this.captures / 2), need: st.reps, label: `${Math.floor(this.captures / 2)} / ${st.reps}` };
    const s = Math.floor(this.holdMs / 1000);
    return { have: s, need: st.seconds, label: `${s} / ${st.seconds} s` };
  }

  update(lm, now, aspect = 4 / 3) {
    if (this.done) return { event: null, match: false };
    if (this.startedAt == null && lm) this.startedAt = now;
    const dt = this.lastT == null ? 0 : Math.min(250, now - this.lastT);
    this.lastT = now;
    const st = this.step;
    const ts = this.targets();
    let best = null;
    for (const t of ts) {
      const m = matchPose(lm, t.tpl, aspect);
      if (!best || m.score > best.m.score || (m.match && !best.m.match)) best = { t, m };
    }
    const m = best.m;
    let event = null;
    if (st.kind === 'alternate') {
      if (m.match) {
        if (this.matchSince == null) this.matchSince = now;
        if (now - this.matchSince >= CAPTURE_MS) {
          this.captures++;
          this.matchSince = null;
          event = 'capture';
          if (this.captures >= st.reps * 2) event = this.nextStep();
        }
      } else {
        this.matchSince = null;
      }
    } else {
      if (m.match) { this.lastMatchAt = now; if (st.side === 'either') this.side = best.t.side; }
      const holding = this.lastMatchAt != null && now - this.lastMatchAt <= HOLD_GRACE_MS;
      if (holding) {
        const before = Math.floor(this.holdMs / 1000);
        this.holdMs += dt;
        if (Math.floor(this.holdMs / 1000) > before) event = 'tick';
        if (this.holdMs >= st.seconds * 1000) event = this.nextStep();
      }
    }
    this.lastResult = { match: m.match, score: m.score, seen: m.seen, tpl: best.t.tpl, holding: st.kind === 'hold' && this.lastMatchAt != null && now - this.lastMatchAt <= HOLD_GRACE_MS };
    return { event, ...this.lastResult };
  }

  nextStep() {
    this.completed.push(this.step.id);
    return this.advance() ? 'done' : 'step';
  }

  skip() {
    if (this.done || !this.step) return 'done';
    this.skipped.push(this.step.id);
    if (this.step.side === 'either' && !this.side) this.side = 'normal';
    return this.advance() ? 'done' : 'step';
  }

  advance() {
    this.stepIdx++;
    this.captures = 0;
    this.holdMs = 0;
    this.matchSince = null;
    this.lastMatchAt = null;
    if (this.stepIdx >= this.routine.steps.length) { this.done = true; return true; }
    return false;
  }

  summary(now) {
    const durationMs = this.startedAt == null ? 0 : Math.max(0, now - this.startedAt);
    return { moves: this.completed.length, skipped: this.skipped.length, total: this.routine.steps.length, durationMs };
  }
}

// ---------- drawing ----------
// Where the outline goes on screen: over the person's hips, at their size; centred if nobody is in view.
export function placeOutline(lm, prev, w, h) {
  let target = { x: w * 0.5, y: h * 0.6, s: h * 0.2 };
  if (lm) {
    const hip = pointOf(lm, 'hipMid');
    const sh = pointOf(lm, 'shoulderMid');
    if (hip && sh && hip.v >= VIS_MIN && sh.v >= VIS_MIN) {
      const s = Math.hypot((sh.x - hip.x) * w, (sh.y - hip.y) * h);
      if (s > h * 0.05) target = { x: hip.x * w, y: hip.y * h, s };
    }
  }
  if (!prev) return target;
  const k = 0.25; // smooth so the outline does not shake
  return { x: prev.x + (target.x - prev.x) * k, y: prev.y + (target.y - prev.y) * k, s: prev.s + (target.s - prev.s) * k };
}

export function drawOutline(ctx, tpl, place, { matched = false, progress = 0 } = {}) {
  const pt = (k) => ({ x: place.x + tpl.points[k].x * place.s, y: place.y + tpl.points[k].y * place.s });
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, place.s * 0.06);
  if (matched) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.95)';
    ctx.shadowColor = 'rgba(52, 211, 153, 0.9)';
    ctx.shadowBlur = 18;
  } else {
    ctx.setLineDash([1, Math.max(9, place.s * 0.11)]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowColor = 'rgba(34, 211, 238, 0.9)';
    ctx.shadowBlur = 8;
  }
  for (const [a, b] of OUTLINE) {
    const pa = pt(a); const pb = pt(b);
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }
  const head = pt(0);
  ctx.beginPath(); ctx.arc(head.x, head.y, place.s * 0.24, 0, Math.PI * 2); ctx.stroke();
  if (progress > 0) {
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 200, 87, 0.95)';
    ctx.lineWidth = Math.max(3, place.s * 0.04);
    ctx.beginPath(); ctx.arc(head.x, head.y, place.s * 0.34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress)); ctx.stroke();
  }
  ctx.restore();
}

// A small stick figure (SVG) of a pose, for the move list. Two poses: it switches between them.
export function figureSvg(specs, size = 64) {
  const list = Array.isArray(specs) ? specs : [specs];
  const group = (spec, cls) => {
    const t = pose(spec);
    const p = (k) => `${(t.points[k].x * 18 + 50).toFixed(1)},${(t.points[k].y * 18 + 52).toFixed(1)}`;
    const lines = OUTLINE.map(([a, b]) => `<polyline points="${p(a)} ${p(b)}"/>`).join('');
    const h = t.points[0];
    return `<g class="${cls}">${lines}<circle cx="${(h.x * 18 + 50).toFixed(1)}" cy="${(h.y * 18 + 52).toFixed(1)}" r="4.6"/></g>`;
  };
  const body = list.length > 1 ? group(list[0], 'fig-a') + group(list[1], 'fig-b') : group(list[0], 'fig-one');
  return `<svg class="fig-svg" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

// Landmarks for a pose (33 points, MediaPipe style), for tests: centre (cx, cy) of the hips, size in picture
// heights, picture aspect (width / height).
export function poseLandmarks(spec, { cx = 0.5, cy = 0.62, size = 0.2, aspect = 4 / 3, visibility = 0.9 } = {}) {
  const t = pose(spec);
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: cy, z: 0, visibility: 0.2 }));
  for (const k of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    lm[k] = { x: cx + (t.points[k].x * size) / aspect, y: cy + t.points[k].y * size, z: 0, visibility };
  }
  return lm;
}
