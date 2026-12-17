// Plate Slash: an original food-slicing mini-game in the Nutrition zone.
// Swipe through healthy food for points; slicing junk food costs a life; a golden Tata 1mg protein tub is a bonus.
// It pays only a few coins (never XP): training stays the main way to progress.

export const SLASH = { roundMs: 60000, lives: 3, coinPer: 200, dailyCoins: 10, maxGolden: 2 };

export function defaultSlash() {
  return { day: '', coins: 0, best: 0, plays: 0 };
}

// Coins for a finished round: 1 per 200 points, at most 10 a day in total.
export function paySlash(g, day, score) {
  const s = g.slash && typeof g.slash === 'object' ? g.slash : (g.slash = defaultSlash());
  if (s.day !== day) { s.day = day; s.coins = 0; }
  s.plays = (s.plays || 0) + 1;
  const isBest = score > (s.best || 0);
  s.best = Math.max(s.best || 0, score);
  const earned = Math.floor(Math.max(0, score) / SLASH.coinPer);
  const coins = Math.max(0, Math.min(earned, SLASH.dailyCoins - s.coins));
  s.coins += coins;
  g.coins += coins;
  return { coins, earned, capped: coins < earned, leftToday: SLASH.dailyCoins - s.coins, best: s.best, isBest };
}

export function slashCoinsToday(g, day) {
  const s = g.slash;
  return s && s.day === day ? s.coins : 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { FOOD_ART } from './foodart.js';

// ---------- foods: detailed art from foodart.js; the simple drawings below are only a fallback until it loads ----------
const circle = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
export const FOODS = {
  egg: { kind: 'good', points: 15, color: '#f8f4ea', inner: '#ffc845', draw(ctx, r) {
    ctx.fillStyle = '#f8f4ea'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.78, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.beginPath(); ctx.ellipse(r * 0.25, r * 0.2, r * 0.4, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); } },
  paneer: { kind: 'good', points: 15, color: '#fff7dd', inner: '#fffdf2', draw(ctx, r) {
    const s = r * 0.85;
    ctx.fillStyle = '#fff7dd'; ctx.fillRect(-s, -s * 0.6, s * 1.6, s * 1.4);
    ctx.fillStyle = '#efe3bd'; ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(-s * 0.6, -s); ctx.lineTo(s, -s); ctx.lineTo(s * 0.6, -s * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e2d3a6'; ctx.beginPath(); ctx.moveTo(s * 0.6, -s * 0.6); ctx.lineTo(s, -s); ctx.lineTo(s, s * 0.4); ctx.lineTo(s * 0.6, s * 0.8); ctx.closePath(); ctx.fill(); } },
  banana: { kind: 'good', points: 10, color: '#ffd84a', inner: '#fff3c4', draw(ctx, r) {
    ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.3, r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.arc(-r * 0.2, -r * 0.75, r * 1.05, 0.78 * Math.PI, 0.22 * Math.PI, true); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4f1d'; circle(ctx, r * 0.68, 0.05 * r, r * 0.08); ctx.fill(); } },
  apple: { kind: 'good', points: 10, color: '#ef4444', inner: '#fde9c4', draw(ctx, r) {
    ctx.fillStyle = '#ef4444'; circle(ctx, -r * 0.3, r * 0.05, r * 0.72); ctx.fill(); circle(ctx, r * 0.3, r * 0.05, r * 0.72); ctx.fill();
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.08, -r * 0.95); ctx.stroke();
    ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.ellipse(r * 0.32, -r * 0.82, r * 0.26, r * 0.12, -0.5, 0, Math.PI * 2); ctx.fill(); } },
  broccoli: { kind: 'good', points: 10, color: '#22a55a', inner: '#a7e8b8', draw(ctx, r) {
    ctx.fillStyle = '#9ad18b'; ctx.fillRect(-r * 0.18, 0, r * 0.36, r * 0.9);
    ctx.fillStyle = '#22a55a'; for (const [x, y, s] of [[-0.45, -0.2, 0.42], [0.45, -0.2, 0.42], [0, -0.5, 0.48], [0, 0, 0.4]]) { circle(ctx, x * r, y * r, s * r); ctx.fill(); } } },
  almond: { kind: 'good', points: 10, color: '#b7794a', inner: '#f3dcc0', draw(ctx, r) {
    ctx.fillStyle = '#b7794a'; ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.9, -r * 0.3, r * 0.7, r, 0, r); ctx.bezierCurveTo(-r * 0.7, r, -r * 0.9, -r * 0.3, 0, -r); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = r * 0.06; ctx.beginPath(); ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, r * 0.7); ctx.stroke(); } },
  dal: { kind: 'good', points: 15, color: '#f5b428', inner: '#f5b428', draw(ctx, r) {
    ctx.fillStyle = '#c9cdd8'; ctx.beginPath(); ctx.moveTo(-r, -r * 0.1); ctx.quadraticCurveTo(0, r * 1.5, r, -r * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5b428'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.95, r * 0.28, 0, 0, Math.PI * 2); ctx.fill(); } },
  donut: { kind: 'junk', color: '#f472b6', inner: '#e0a96d', draw(ctx, r) {
    ctx.fillStyle = '#e0a96d'; circle(ctx, 0, 0, r); ctx.fill();
    ctx.fillStyle = '#f472b6'; circle(ctx, 0, 0, r * 0.86); ctx.fill();
    ctx.fillStyle = '#0b0d14'; circle(ctx, 0, 0, r * 0.3); ctx.fill();
    const cols = ['#fde047', '#60a5fa', '#ffffff', '#34d399'];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ctx.fillStyle = cols[i % 4]; ctx.save(); ctx.translate(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58); ctx.rotate(a * 2); ctx.fillRect(-r * 0.09, -r * 0.03, r * 0.18, r * 0.06); ctx.restore(); } } },
  fries: { kind: 'junk', color: '#ef4444', inner: '#fcd34d', draw(ctx, r) {
    ctx.fillStyle = '#fcd34d'; for (let i = -3; i <= 3; i++) ctx.fillRect(i * r * 0.18 - r * 0.06, -r * 0.95 + Math.abs(i) * r * 0.08, r * 0.13, r * 0.9);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 0.2); ctx.lineTo(r * 0.75, -r * 0.2); ctx.lineTo(r * 0.55, r); ctx.lineTo(-r * 0.55, r); ctx.closePath(); ctx.fill(); } },
  soda: { kind: 'junk', color: '#dc2626', inner: '#7c2d12', draw(ctx, r) {
    ctx.fillStyle = '#dc2626'; ctx.fillRect(-r * 0.5, -r * 0.85, r, r * 1.7);
    ctx.fillStyle = '#d1d5db'; ctx.fillRect(-r * 0.5, -r * 0.95, r, r * 0.14); ctx.fillRect(-r * 0.5, r * 0.82, r, r * 0.12);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.1); ctx.quadraticCurveTo(0, -r * 0.25, r * 0.5, r * 0.05); ctx.lineTo(r * 0.5, r * 0.2); ctx.quadraticCurveTo(0, -r * 0.1, -r * 0.5, r * 0.25); ctx.closePath(); ctx.fill(); } },
  candy: { kind: 'junk', color: '#a855f7', inner: '#f0abfc', draw(ctx, r) {
    ctx.fillStyle = '#c084fc'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.45, 0); ctx.lineTo(s * r * 1.05, -r * 0.45); ctx.lineTo(s * r * 1.05, r * 0.45); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#a855f7'; circle(ctx, 0, 0, r * 0.55); ctx.fill();
    ctx.strokeStyle = '#f0abfc'; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0.2, 2.4); ctx.stroke(); } },
  carrot: { kind: 'good', points: 10, color: '#f97316', inner: '#fdba74', draw(ctx, r) {
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.6); ctx.lineTo(r * 0.35, -r * 0.6); ctx.lineTo(0, r); ctx.closePath(); ctx.fill(); } },
  orange: { kind: 'good', points: 10, color: '#fb8c1e', inner: '#fdab52', draw(ctx, r) { ctx.fillStyle = '#fb8c1e'; circle(ctx, 0, 0, r * 0.85); ctx.fill(); } },
  milk: { kind: 'good', points: 15, color: '#ffffff', inner: '#f1f5fb', draw(ctx, r) { ctx.fillStyle = '#f1f5fb'; ctx.fillRect(-r * 0.45, -r * 0.8, r * 0.9, r * 1.6); } },
  burger: { kind: 'junk', color: '#e0913d', inner: '#b45309', draw(ctx, r) { ctx.fillStyle = '#e0913d'; circle(ctx, 0, 0, r * 0.8); ctx.fill(); } },
  pizza: { kind: 'junk', color: '#f59e0b', inner: '#facc15', draw(ctx, r) {
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.6); ctx.lineTo(r * 0.7, -r * 0.6); ctx.lineTo(0, r * 0.9); ctx.closePath(); ctx.fill(); } },
  golden: { kind: 'bonus', points: 50, color: '#ffc857', inner: '#fff1c2', draw(ctx, r) {
    ctx.fillStyle = '#e8a93a'; ctx.fillRect(-r * 0.7, -r * 0.55, r * 1.4, r * 1.45);
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(-r * 0.78, -r * 0.85, r * 1.56, r * 0.36);
    ctx.fillStyle = '#7a4d10'; ctx.font = `700 ${Math.round(r * 0.34)}px Rajdhani, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PROTEIN', 0, r * 0.12); ctx.font = `700 ${Math.round(r * 0.28)}px Rajdhani, system-ui, sans-serif`; ctx.fillText('1mg', 0, r * 0.55); } },
};
const GOOD = ['egg', 'paneer', 'banana', 'apple', 'broccoli', 'almond', 'dal', 'carrot', 'orange', 'milk'];
const JUNK = ['donut', 'fries', 'soda', 'candy', 'burger', 'pizza'];

// Each food's art is drawn once into a 384 px canvas (body and cut face); every frame then only copies images.
const SPRITE_PX = 384;
const sprites = {};
export const artUrl = (id, part = 'body') => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(FOOD_ART[id][part])}`;
export function loadFoodArt() {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return;
  for (const id of Object.keys(FOOD_ART)) {
    if (sprites[id]) continue;
    sprites[id] = {};
    for (const part of ['body', 'cut']) {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = SPRITE_PX;
        c.getContext('2d').drawImage(img, 0, 0, SPRITE_PX, SPRITE_PX);
        sprites[id][part] = c;
      };
      img.src = artUrl(id, part);
    }
  }
}
export const foodArtReady = () => Object.keys(FOOD_ART).every((id) => sprites[id] && sprites[id].body && sprites[id].cut);
function drawFood(ctx, id, r) {
  const sp = sprites[id] && sprites[id].body;
  if (sp) { const s = r * 2.35; ctx.drawImage(sp, -s / 2, -s / 2, s, s); } else FOODS[id].draw(ctx, r);
}

// Distance from point (px, py) to the segment (ax, ay)-(bx, by).
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay;
  const L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export class SlashGame {
  constructor({ width = 360, height = 640, seed = Date.now() % 100000, onEnd = () => {}, onHud = () => {} } = {}) {
    this.W = width; this.H = height;
    this.rand = rng(seed);
    this.onEnd = onEnd; this.onHud = onHud;
    this.reset();
  }

  reset() {
    this.items = []; this.halves = []; this.sparks = []; this.texts = []; this.splats = [];
    this.score = 0; this.lives = SLASH.lives; this.timeMs = 0;
    this.spawnIn = 600; this.golden = 0; this.sliced = 0; this.junkHit = 0; this.goldenHit = 0; this.maxCombo = 0;
    this.stroke = null; this.trail = []; this.flash = 0;
    this.over = false; this.running = false;
  }

  resize(w, h) { this.W = w; this.H = h; }
  get radius() { return Math.max(26, Math.min(this.W, this.H) * 0.09); }
  get timeLeftMs() { return Math.max(0, SLASH.roundMs - this.timeMs); }

  start() { this.reset(); this.running = true; this.hud(); }

  hud() { this.onHud({ score: this.score, lives: this.lives, timeLeft: Math.ceil(this.timeLeftMs / 1000) }); }

  spawnWave() {
    const t = this.timeMs / SLASH.roundMs; // gets busier through the round
    const n = 1 + Math.floor(this.rand() * (t < 0.3 ? 2 : 3.2));
    const g = this.H * 1.25;
    for (let i = 0; i < n; i++) {
      let id;
      const roll = this.rand();
      if (this.golden < SLASH.maxGolden && roll < 0.035) { id = 'golden'; this.golden++; }
      else if (roll < 0.22 + 0.13 * t) id = JUNK[Math.floor(this.rand() * JUNK.length)];
      else id = GOOD[Math.floor(this.rand() * GOOD.length)];
      const x = this.W * (0.18 + this.rand() * 0.64);
      const peak = this.H * (0.5 + this.rand() * 0.32);
      const vy = -Math.sqrt(2 * g * peak);
      const vx = ((this.W * 0.5 - x) / this.W) * this.W * (0.35 + this.rand() * 0.4);
      this.items.push({ id, x, y: this.H + this.radius, vx, vy, rot: this.rand() * 6.28, vr: (this.rand() - 0.5) * 4, r: this.radius * (id === 'golden' ? 1.1 : 1), sliced: false });
    }
    this.spawnIn = (t < 0.5 ? 1100 : 850) + this.rand() * 500;
  }

  step(dtMs) {
    if (!this.running) return;
    const ms = Math.min(50, Math.max(0, dtMs)); // a long pause (app in the background) does not eat the round
    const dt = ms / 1000;
    const g = this.H * 1.25;
    this.timeMs += ms;
    this.spawnIn -= ms;
    if (this.spawnIn <= 0 && this.timeLeftMs > 1500) this.spawnWave();
    for (const it of this.items) { it.vy += g * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.rot += it.vr * dt; }
    this.items = this.items.filter((it) => !it.sliced && it.y < this.H + it.r * 2 + 4);
    for (const h of this.halves) { h.vy += g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt; }
    this.halves = this.halves.filter((h) => h.life > 0 && h.y < this.H + 80);
    for (const s of this.sparks) { s.vy += g * 0.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const sp of this.splats) sp.life -= dt;
    this.splats = this.splats.filter((sp) => sp.life > 0);
    for (const t of this.texts) { t.y -= 40 * dt; t.life -= dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.trail = this.trail.filter((p) => performance.now() - p.t < 140);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.timeLeftMs <= 0 || this.lives <= 0) this.end();
    this.hud();
  }

  end() {
    if (this.over) return;
    this.over = true;
    this.running = false;
    this.onEnd({ score: this.score, sliced: this.sliced, junk: this.junkHit, golden: this.goldenHit, maxCombo: this.maxCombo });
  }

  // ---- input (canvas pixels) ----
  pointerDown(x, y) {
    if (!this.running) return;
    this.stroke = { x, y, count: 0 };
    this.trail.push({ x, y, t: performance.now() });
  }

  pointerMove(x, y) {
    if (!this.running || !this.stroke) return;
    const { x: ax, y: ay } = this.stroke;
    if (Math.hypot(x - ax, y - ay) >= 2) {
      this.slice(ax, ay, x, y);
      this.stroke.x = x; this.stroke.y = y;
    }
    this.trail.push({ x, y, t: performance.now() });
  }

  pointerUp() {
    if (this.stroke && this.stroke.count >= 3) {
      const extra = (this.stroke.count - 2) * 10;
      this.score += extra;
      this.texts.push({ x: this.stroke.x, y: this.stroke.y - 20, text: `${this.stroke.count}x combo +${extra}`, color: '#ffc857', life: 1.1 });
    }
    if (this.stroke) this.maxCombo = Math.max(this.maxCombo, this.stroke.count);
    this.stroke = null;
  }

  slice(ax, ay, bx, by) {
    for (const it of this.items) {
      if (it.sliced || segDist(it.x, it.y, ax, ay, bx, by) > it.r) continue;
      it.sliced = true;
      const f = FOODS[it.id];
      const ang = Math.atan2(by - ay, bx - ax);
      for (const s of [-1, 1]) {
        this.halves.push({ id: it.id, side: s, x: it.x, y: it.y, vx: it.vx + Math.cos(ang + s * Math.PI / 2) * 120, vy: it.vy * 0.3 + Math.sin(ang + s * Math.PI / 2) * 120 - 60, rot: it.rot, cut: ang, vr: s * 3, r: it.r, life: 1.2 });
      }
      const juice = (FOOD_ART[it.id] && FOOD_ART[it.id].juice) || f.inner;
      for (let i = 0; i < 14; i++) {
        const a = this.rand() * Math.PI * 2; const v = 80 + this.rand() * 220;
        this.sparks.push({ x: it.x, y: it.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: juice, size: 2 + this.rand() * 3.5, life: 0.5 + this.rand() * 0.35 });
      }
      // a juice splat that fades on the board
      const blobs = [];
      for (let i = 0; i < 7; i++) { const a = this.rand() * Math.PI * 2; const d = this.rand() * it.r * 0.9; blobs.push([Math.cos(a) * d, Math.sin(a) * d, it.r * (0.25 + this.rand() * 0.45)]); }
      this.splats.push({ x: it.x, y: it.y, color: f.kind === 'junk' ? '#fb7185' : juice, blobs, life: 1.6 });
      if (f.kind === 'junk') {
        this.lives--; this.junkHit++; this.flash = 1;
        this.texts.push({ x: it.x, y: it.y, text: 'Junk! -1 life', color: '#fb7185', life: 1.1 });
      } else {
        this.score += f.points; this.sliced++;
        if (f.kind === 'bonus') this.goldenHit++;
        if (this.stroke) this.stroke.count++;
        this.texts.push({ x: it.x, y: it.y, text: `+${f.points}`, color: f.kind === 'bonus' ? '#ffc857' : '#ffffff', life: 0.8 });
      }
    }
  }

  // ---- drawing ----
  render(ctx) {
    const { W, H } = this;
    ctx.clearRect(0, 0, W, H);
    for (const sp of this.splats) {
      ctx.globalAlpha = 0.45 * Math.min(1, sp.life / 1.6); ctx.fillStyle = sp.color;
      for (const [dx, dy, br] of sp.blobs) { circle(ctx, sp.x + dx, sp.y + dy, br); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const it of this.items) {
      ctx.save(); ctx.translate(it.x, it.y);
      // a soft shadow under each food gives it depth
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(it.r * 0.12, it.r * 0.95, it.r * 0.7, it.r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(it.rot);
      if (it.id === 'golden') { ctx.shadowColor = '#ffc857'; ctx.shadowBlur = 24; }
      drawFood(ctx, it.id, it.r);
      ctx.restore();
    }
    for (const h of this.halves) {
      const f = FOODS[h.id];
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, h.life / 0.6));
      ctx.translate(h.x, h.y); ctx.rotate(h.cut);
      ctx.beginPath(); ctx.rect(-h.r * 1.5, h.side < 0 ? -h.r * 1.5 : 0, h.r * 3, h.r * 1.5); ctx.clip();
      ctx.rotate(h.rot - h.cut); drawFood(ctx, h.id, h.r);
      ctx.rotate(-(h.rot - h.cut));
      // the cut face: the inside of the food, seen along the cut
      const cut = sprites[h.id] && sprites[h.id].cut;
      if (cut) { const s = h.r * 1.9; ctx.drawImage(cut, -s / 2, -s * 0.16, s, s * 0.32); }
      else { ctx.fillStyle = f.inner; ctx.fillRect(-h.r * 0.8, -h.r * 0.06, h.r * 1.6, h.r * 0.12); }
      ctx.restore();
    }
    for (const s of this.sparks) { ctx.globalAlpha = Math.max(0, s.life * 1.6); ctx.fillStyle = s.color; circle(ctx, s.x, s.y, s.size || 3); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (this.trail.length > 1) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 16; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(this.trail[0].x, this.trail[0].y);
      for (const p of this.trail.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke(); ctx.restore();
    }
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2); ctx.fillStyle = t.color;
      ctx.font = '700 22px Rajdhani, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    if (this.flash > 0) { ctx.fillStyle = `rgba(244, 63, 94, ${0.25 * this.flash})`; ctx.fillRect(0, 0, W, H); }
  }
}

// Small picture of a food for the rules card.
export function foodIcon(id, size = 40) {
  if (!FOOD_ART[id]) return '';
  return `<img class="food-ico" src="${artUrl(id)}" width="${size}" height="${size}" alt="">`;
}
export const GOOD_FOODS = GOOD;
export const JUNK_FOODS = JUNK;
