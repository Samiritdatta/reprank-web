// The player's avatar: a faceless chibi hero in the player's colour, inside a hexagon frame, with equipped gear
// drawn onto it (head piece on the head, aura behind, frame around, trail streaming out). Original artwork.
import { itemById, CLASSES } from './game.js';

let seq = 0;
const safe = (c, d = '#7c5cff') => (/^#[0-9a-fA-F]{3,8}$/.test(String(c)) ? c : d);

function shade(hex, f) {
  // f < 0 darkens, f > 0 lightens
  const h = safe(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255;
  const t = f < 0 ? 0 : 255;
  const p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// Geometry: viewBox -22 -22 144 154. Hexagon centred at (50, 58), radius 50. Head centre (50, 47), radius 21.
const HEX = '50,8 93.3,33 93.3,83 50,108 6.7,83 6.7,33';
const hexAt = (r) => {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(58 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
};
const VERTS = [[50, 8], [93.3, 33], [93.3, 83], [50, 108], [6.7, 83], [6.7, 33]];

// ---------- the base hero ----------
function body(color) {
  const suit = safe(color);
  const dark = shade(suit, -0.35);
  const head = shade(suit, 0.55);
  const headShade = shade(suit, 0.3);
  return `
    <g class="av-body">
      <ellipse cx="50" cy="104" rx="20" ry="3.5" fill="#000" opacity=".25"/>
      <rect x="39.5" y="88" width="9" height="15" rx="4.5" fill="${dark}"/>
      <rect x="51.5" y="88" width="9" height="15" rx="4.5" fill="${dark}"/>
      <rect x="38" y="99" width="12" height="5" rx="2.5" fill="${shade(suit, -0.55)}"/>
      <rect x="50" y="99" width="12" height="5" rx="2.5" fill="${shade(suit, -0.55)}"/>
      <rect x="27" y="68" width="9" height="19" rx="4.5" fill="${suit}" transform="rotate(14 31 70)"/>
      <rect x="64" y="68" width="9" height="19" rx="4.5" fill="${suit}" transform="rotate(-14 69 70)"/>
      <circle cx="29" cy="87" r="4.2" fill="${head}"/>
      <circle cx="71" cy="87" r="4.2" fill="${head}"/>
      <path d="M35 74c0-6 6.5-9 15-9s15 3 15 9v13c0 3-2 5-5 5H40c-3 0-5-2-5-5z" fill="${suit}"/>
      <path d="M42 66l8 8 8-8" fill="none" stroke="${shade(suit, 0.35)}" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="35" y="82" width="30" height="4" fill="${dark}"/>
      <rect x="47.5" y="81.5" width="5" height="5" rx="1" fill="${shade(suit, 0.45)}"/>
      <rect x="45" y="62" width="10" height="6" rx="2" fill="${headShade}"/>
      <circle cx="50" cy="47" r="21" fill="${head}"/>
      <path d="M33 54a21 21 0 0 0 34 0a24 18 0 0 1-34 0z" fill="${headShade}" opacity=".55"/>
      <path d="M37 36a16 14 0 0 1 14-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
    </g>`;
}

// ---------- head pieces (drawn on the head) ----------
const HEAD = {
  band: (c, c2) => `<path d="M29.5 41q20.5-11 41 0" fill="none" stroke="${c}" stroke-width="6.5" stroke-linecap="round"/><path d="M30 41.5q20-9.5 40 0" fill="none" stroke="${shade(c, 0.35)}" stroke-width="1.4" opacity=".7"/>`,
  band_tails: (c, c2) => `${HEAD.band(c, c2)}<path d="M69 40q11 2 18 10l-4 1q-6-6-13-7z" fill="${c}"/><path d="M69 42q9 6 12 15l-4-1q-3-7-9-11z" fill="${shade(c2, -0.1)}"/>`,
  band_plate: (c, c2) => `${HEAD.band(c, c2)}<rect x="44" y="31.5" width="12" height="8" rx="2" fill="${c2}" stroke="${shade(c2, -0.4)}" stroke-width="1"/><circle cx="50" cy="35.5" r="1.6" fill="#fff" opacity=".8"/>`,
  cap: (c, c2) => `<path d="M29 43q0-20 21-20t21 20z" fill="${c}"/><path d="M27 43h48q4 0 4 2.5t-4 2.5H29q-2 0-2-2.5z" fill="${shade(c, -0.25)}"/><path d="M36 30q14-8 28 0" fill="none" stroke="${c2}" stroke-width="2" opacity=".7"/><circle cx="50" cy="23" r="2.5" fill="${c2}"/>`,
  hood: (c, c2) => `<path d="M25 60q-5-40 25-40t25 40q-4-11-9-18q-16-12-32 0q-5 7-9 18z" fill="${c}"/><path d="M33 42q17-13 34 0" fill="none" stroke="${c2}" stroke-width="2"/><path d="M50 20q8-8 16-4q-7 1-10 8z" fill="${shade(c, -0.2)}"/>`,
  visor: (c, c2) => `<path d="M29.5 41q20.5-11 41 0" fill="none" stroke="${c}" stroke-width="4"/><rect x="31" y="42" width="38" height="11" rx="5.5" fill="${c2}" opacity=".85" stroke="${c}" stroke-width="2"/><path d="M35 45h12" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`,
  helm: (c, c2) => `<path d="M28 50q-2-27 22-27t22 27h-6q-2-14-16-15q-14 1-16 15z" fill="${c}"/><path d="M28 50h6v8h-4q-2 0-2-2zM72 50h-6v8h4q2 0 2-2z" fill="${shade(c, -0.25)}"/><path d="M50 23v13" stroke="${c2}" stroke-width="3"/><path d="M47 19q3-6 9-8q-2 5-1 12z" fill="${c2}"/>`,
  horns: (c, c2) => `${HEAD.band(shade(c, -0.15), c2)}<path d="M33 35q-12-8-10-24q4 12 15 18z" fill="${c2}" stroke="${shade(c2, -0.45)}" stroke-width="1.2"/><path d="M67 35q12-8 10-24q-4 12-15 18z" fill="${c2}" stroke="${shade(c2, -0.45)}" stroke-width="1.2"/>`,
  circlet: (c, c2) => `<path d="M30 40q20-9 40 0" fill="none" stroke="${c}" stroke-width="3"/><path d="M50 26l5 7-5 7-5-7z" fill="${c2}" stroke="${shade(c, -0.3)}" stroke-width="1.2"/><circle cx="36" cy="36.5" r="2" fill="${c2}"/><circle cx="64" cy="36.5" r="2" fill="${c2}"/><path d="M50 29v4" stroke="#fff" stroke-width="1.2" opacity=".8"/>`,
  dragon: (c, c2) => `${HEAD.helm(c, c2)}<path d="M38 27l3-9 4 7zM48 23l2-10 3 9zM57 25l4-8 2 9z" fill="${c2}"/><path d="M27 46q-11-4-14-14q8 6 15 6zM73 46q11-4 14-14q-8 6-15 6z" fill="${shade(c, -0.2)}"/>`,
  crest: (c, c2) => `<path d="M30 41q20-9 40 0" fill="none" stroke="${shade(c, -0.2)}" stroke-width="4"/>${[-30, -15, 0, 15, 30].map((a, i) => `<path d="M50 32q-4-12 0-22q4 10 0 22z" fill="${i % 2 ? c2 : c}" transform="rotate(${a} 50 34)"/>`).join('')}<circle cx="50" cy="33" r="3" fill="${c2}"/>`,
  crown: (c, c2) => `<path d="M31 37l2-15 8 9 9-13 9 13 8-9 2 15q-19-6-38 0z" fill="${c}" stroke="${shade(c, -0.4)}" stroke-width="1.2"/><circle cx="50" cy="29" r="2.6" fill="${c2}"/><circle cx="39.5" cy="32" r="1.8" fill="${c2}"/><circle cx="60.5" cy="32" r="1.8" fill="${c2}"/><circle cx="50" cy="18" r="2" fill="${c2}"/>`,
  halo: (c, c2) => `<ellipse cx="50" cy="20" rx="17" ry="5" fill="none" stroke="${c}" stroke-width="3.5"/><ellipse cx="50" cy="20" rx="17" ry="5" fill="none" stroke="${c2}" stroke-width="1" opacity=".8"/><path d="M33 20q17 9 34 0" fill="none" stroke="${c}" stroke-width="1" opacity=".4"/>`,
};

// ---------- auras (behind the frame) ----------
const ring = (r, extra = '') => `<circle cx="50" cy="58" r="${r}" fill="none" ${extra}/>`;
const around = (n, r, fn) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; return fn(50 + r * Math.cos(a), 58 + r * Math.sin(a), (a * 180) / Math.PI, i); }).join('');
const AURA = {
  leaves: (c, c2) => `<g class="av-spin-slow">${around(8, 60, (x, y, d, i) => `<path d="M0 -5q5 0 5 5q-5 0-5 5q-5 0-5-5q5 0 5-5z" fill="${i % 2 ? c : shade(c, -0.25)}" transform="translate(${x} ${y}) rotate(${d + 45})"/>`)}</g>`,
  ring_dots: (c) => `<g class="av-spin-slow">${around(18, 61, (x, y) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${c}"/>`)}</g>`,
  sparks: (c) => `${around(10, 62, (x, y, d, i) => `<path d="M${x} ${y - 3.5}v7M${x - 3.5} ${y}h7" stroke="${c}" stroke-width="${i % 2 ? 1.6 : 2.4}" stroke-linecap="round"/>`)}`,
  ring_dash: (c) => `<g class="av-spin-slow">${ring(61, `stroke="${c}" stroke-width="3" stroke-dasharray="8 6"`)}${ring(66, `stroke="${c}" stroke-width="1" opacity=".5"`)}</g>`,
  swirl: (c) => `<g class="av-spin">${[0, 120, 240].map((r) => `<path d="M50 -4a62 62 0 0 1 58 40" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round" opacity=".85" transform="rotate(${r} 50 58)"/>`).join('')}</g>`,
  bubble: (c) => `<circle cx="50" cy="58" r="63" fill="${c}" opacity=".16" stroke="${c}" stroke-width="2"/><path d="M14 30a44 44 0 0 1 22-20" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`,
  flames: (c, c2) => `<g class="av-flicker">${around(12, 58, (x, y, d, i) => `<path d="M0 6q-6-8 0-18q6 10 0 18z" fill="${i % 2 ? c : c2}" transform="translate(${x} ${y}) rotate(${d + 90}) scale(${i % 3 ? 1 : 1.3})"/>`)}</g>`,
  bolts: (c, c2) => `<g class="av-flash">${around(6, 63, (x, y, d, i) => `<path d="M0 -9l4 6-3 1 4 8-8-9 3-1z" fill="${i % 2 ? c : c2}" transform="translate(${x} ${y}) rotate(${d + 90}) scale(1.4)"/>`)}</g>${ring(60, `stroke="${c}" stroke-width="1.2" opacity=".6"`)}`,
  smoke: (c, c2) => `<g class="av-pulse">${around(9, 56, (x, y, d, i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 13 : 10}" fill="${i % 2 ? c : c2}" opacity=".45"/>`)}</g>`,
  wings: (c, c2) => `<g class="av-flap">${[1, -1].map((s) => `<g transform="translate(50 50) scale(${s} 1) rotate(-28) scale(1.12)"><path d="M18 0q30-30 58-26q-8 10-14 12q10 2 13 8q-12 2-18 0q6 6 6 12q-14-2-22-6q2 8-2 14q-12-8-21-14z" fill="${c}" stroke="${c2}" stroke-width="1.5"/></g>`).join('')}</g>`,
  rays: (c, c2) => `<g class="av-spin-slow">${around(16, 66, (x, y, d, i) => `<path d="M0 -10l3 10-3 10-3-10z" fill="${i % 2 ? c : c2}" transform="translate(${x} ${y}) rotate(${d + 90}) scale(${i % 2 ? 1 : 1.5})"/>`)}</g>`,
  star: (c, c2) => `<g class="av-spin-slow"><path d="${starPath(50, 58, 76, 40, 8)}" fill="${c}" opacity=".55" stroke="${c2}" stroke-width="2"/></g>`,
  galaxy: (c, c2) => `<g class="av-spin"><ellipse cx="50" cy="58" rx="72" ry="26" fill="none" stroke="${c}" stroke-width="3" opacity=".8" transform="rotate(-20 50 58)"/><ellipse cx="50" cy="58" rx="66" ry="20" fill="none" stroke="${c2}" stroke-width="1.5" opacity=".8" transform="rotate(25 50 58)"/>${around(14, 66, (x, y, d, i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.2 : 2.2}" fill="#fff" opacity=".9"/>`)}</g>`,
  dragon_wings: (c, c2) => `<g class="av-flap">${[1, -1].map((s) => `<g transform="translate(50 52) scale(${s} 1) rotate(-26) scale(1.05)"><path d="M18 0q22-36 66-34l-10 12 8 10-14 2 4 12-14-4-2 14-12-8-6 10q-8-8-20-14z" fill="${c}" stroke="${shade(c, -0.45)}" stroke-width="1.5"/><path d="M36 -4l54-28M40 4l40-6M42 10l28 10" stroke="${c2}" stroke-width="1.2" opacity=".8"/></g>`).join('')}</g>`,
  crown_ring: (c, c2) => `${ring(61, `stroke="${c}" stroke-width="4"`)}${around(8, 64, (x, y, d) => `<path d="M-4 0l4-9 4 9z" fill="${c2}" transform="translate(${x} ${y}) rotate(${d + 90})"/>`)}`,
};

function starPath(cx, cy, R, r, n) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI / n) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

// ---------- frames (around the hexagon) ----------
const FRAME = {
  hex: (c) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3.5"/>`,
  hex_plank: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="6"/><polygon points="${HEX}" fill="none" stroke="${c2}" stroke-width="1.2" stroke-dasharray="9 5" opacity=".9"/>`,
  hex_chunky: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="7" stroke-linejoin="bevel"/>${VERTS.map(([x, y]) => `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${c2}" transform="rotate(20 ${x} ${y})"/>`).join('')}`,
  hex_double: (c) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/><polygon points="${hexAt(44)}" fill="none" stroke="${c}" stroke-width="1.2" opacity=".7"/>`,
  hex_corners: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/>${VERTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="${c2}" stroke="${c}" stroke-width="1.5"/>`).join('')}`,
  hex_runes: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/><polygon points="${hexAt(45)}" fill="none" stroke="${c2}" stroke-width="2.2" stroke-dasharray="2 4 6 4" opacity=".9"/>`,
  hex_neon: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="7" opacity=".35"/><polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/><polygon points="${hexAt(45)}" fill="none" stroke="${c2}" stroke-width="1.6"/>`,
  hex_thorns: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3.5"/>${around(18, 51, (x, y, d) => `<path d="M-2.5 0l2.5-7 2.5 7z" fill="${c2}" transform="translate(${x} ${y}) rotate(${d + 90})"/>`)}`,
  hex_crystals: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/>${VERTS.map(([x, y], i) => `<path d="M0 -10l4 6-4 10-4-10z" fill="${i % 2 ? c2 : c}" stroke="#fff" stroke-width=".8" transform="translate(${x} ${y}) rotate(${i * 60})"/>`).join('')}`,
  hex_ornate: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="4"/><polygon points="${hexAt(45)}" fill="none" stroke="${c2}" stroke-width="1.2"/>${VERTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${c2}" stroke="${c}" stroke-width="1.5"/>`).join('')}<path d="M40 4q10-12 20 0q-10-4-20 0z" fill="${c}"/><circle cx="50" cy="1" r="3" fill="${c2}"/>`,
  hex_wings: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3.5"/>${[1, -1].map((s) => `<path d="M0 0q14-14 22-8q-6 2-8 6q6 0 8 4q-8 2-12 0q2 4 0 8q-6-4-10-10z" fill="${c}" stroke="${c2}" stroke-width="1" transform="translate(${s > 0 ? 93 : 7} 45) scale(${s} 1)"/>`).join('')}`,
  hex_laurel: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/>${[1, -1].map((s) => Array.from({ length: 6 }, (_, i) => `<path d="M0 0q6-3 9 0q-6 3-9 0z" fill="${c2}" transform="translate(50 108) scale(${s} 1) rotate(${-150 + i * 18}) translate(46 0)"/>`).join('')).join('')}`,
  hex_void: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="8" opacity=".5"/><polygon points="${HEX}" fill="none" stroke="${c2}" stroke-width="2.5" class="av-pulse"/><polygon points="${hexAt(44)}" fill="none" stroke="${c}" stroke-width="1.5" stroke-dasharray="1 5" stroke-linecap="round"/>`,
  hex_stars: (c, c2) => `<polygon points="${HEX}" fill="none" stroke="${c}" stroke-width="3"/>${VERTS.map(([x, y], i) => `<path d="${starPath(x, y, 7, 3, 5)}" fill="${i % 2 ? c2 : c}" class="av-twinkle"/>`).join('')}`,
  hex_prism: (c, c2, id) => `<defs><linearGradient id="${id}pr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f43f5e"/><stop offset=".25" stop-color="#ffc857"/><stop offset=".5" stop-color="#34d399"/><stop offset=".75" stop-color="#22d3ee"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs><polygon points="${HEX}" fill="none" stroke="url(#${id}pr)" stroke-width="5"/><polygon points="${hexAt(45)}" fill="none" stroke="#fff" stroke-width="1" opacity=".6"/>`,
};

// ---------- trails (streaming out from the bottom) ----------
const sides = (fn) => [1, -1].map((s) => `<g transform="translate(50 0) scale(${s} 1) translate(-50 0)">${fn()}</g>`).join('');
const TRAIL = {
  streaks: (c, c2) => sides(() => `<path d="M88 92l22 14M84 100l18 14M92 84l20 8" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><path d="M96 98l10 6" stroke="${c2}" stroke-width="1.4" stroke-linecap="round"/>`),
  dots: (c) => sides(() => [[94, 92, 3], [102, 98, 2.4], [109, 104, 1.8], [90, 102, 2.6], [98, 110, 1.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')),
  leaves: (c) => sides(() => [[94, 94, 30], [104, 102, 60], [96, 108, 10]].map(([x, y, a]) => `<path d="M0 -4q4 0 4 4q-4 0-4 4q-4 0-4-4q4 0 4-4z" fill="${c}" transform="translate(${x} ${y}) rotate(${a})"/>`).join('')),
  waves: (c) => sides(() => `<path d="M86 94q6-4 10 0t10 0t8 0" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><path d="M84 102q6-4 10 0t10 0t8 0" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity=".7"/>`),
  ribbons: (c, c2) => sides(() => `<path d="M86 88q14 4 18 14t12 12" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/><path d="M84 96q10 4 14 12t10 8" fill="none" stroke="${c2}" stroke-width="2.4" stroke-linecap="round"/>`),
  flames: (c, c2) => `<g class="av-flicker">${sides(() => `<path d="M90 100q8-14 22-12q-8 4-10 10q8-2 12 4q-12 4-24-2z" fill="${c}"/><path d="M92 100q6-8 14-8q-4 3-5 6q4 0 6 3q-8 2-15-1z" fill="${c2}"/>`)}</g>`,
  zigzag: (c, c2) => `<g class="av-flash">${sides(() => `<path d="M86 88l8 6-4 3 10 6-4 2 12 7" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/><path d="M90 100l6 3-3 2 8 4" fill="none" stroke="${c2}" stroke-width="1.6"/>`)}</g>`,
  ghosts: (c, c2) => sides(() => `<path d="M96 104q0-12 8-12t8 12l-2.5-2-2.5 2-3-2-3 2-2.5-2z" fill="${c}" opacity=".85"/><circle cx="102" cy="97" r="1.2" fill="${c2}"/><circle cx="106" cy="97" r="1.2" fill="${c2}"/>`),
  comets: (c, c2) => sides(() => `<path d="M84 90l26 16" stroke="${c}" stroke-width="4" stroke-linecap="round" opacity=".5"/><circle cx="110" cy="106" r="4" fill="${c2}"/><path d="M86 100l16 10" stroke="${c}" stroke-width="2.5" stroke-linecap="round" opacity=".5"/><circle cx="102" cy="110" r="2.5" fill="${c2}"/>`),
  rainbow: () => sides(() => ['#f43f5e', '#ffc857', '#34d399', '#22d3ee', '#a78bfa'].map((col, i) => `<path d="M84 ${88 + i * 3}q14 4 28 ${10 + i}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`).join('')),
  feathers: (c, c2) => sides(() => [[96, 96, 40], [106, 104, 70]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 -10q5 4 0 20q-5-16 0-20z" fill="${c}"/><path d="M0 -9v18" stroke="${c2}" stroke-width=".9"/></g>`).join('')),
  stars: (c, c2) => `<g class="av-twinkle">${sides(() => [[94, 92, 5], [106, 100, 4], [98, 110, 3]].map(([x, y, r], i) => `<path d="${starPath(x, y, r, r / 2.3, 5)}" fill="${i % 2 ? c2 : c}"/>`).join(''))}</g>`,
  void: (c, c2) => `<g class="av-pulse">${sides(() => `<circle cx="100" cy="100" r="9" fill="${c}" opacity=".5"/><circle cx="108" cy="108" r="5" fill="${c2}" opacity=".6"/><circle cx="92" cy="108" r="3" fill="${c2}" opacity=".8"/>`)}</g>`,
  phoenix: (c, c2) => `<g class="av-flicker">${sides(() => `<path d="M86 96q10-18 30-14q-10 4-12 8q10 0 14 6q-12 2-18 0q4 6 2 10q-10-4-16-10z" fill="${c}"/><path d="M90 96q8-8 18-8" stroke="${c2}" stroke-width="2" fill="none"/>`)}</g>`,
};

export function avatarSvg({ color = '#7c5cff', equipped = {}, classId = null, size = 72, cls = '', viewBox = '-22 -22 144 154' } = {}) {
  const id = `av${++seq}`;
  const head = itemById(equipped.head);
  const aura = itemById(equipped.aura);
  const frame = itemById(equipped.frame);
  const trail = itemById(equipped.trail);
  const frameColor = safe(CLASSES[classId] ? CLASSES[classId].color : '#7c5cff');
  const anim = (it) => (it && (it.rarity === 'legendary' || it.rarity === 'mythic') ? 'av-anim' : 'av-still');
  const [vx, vy, vw, vh] = viewBox.split(' ').map(Number);
  const h = Math.round((size * vh) / vw);
  const glow = aura ? safe(aura.color) : frameColor;
  return `<svg class="avatar-svg ${cls}" width="${size}" height="${h}" viewBox="${viewBox}" aria-hidden="true">
    <defs>
      <radialGradient id="${id}g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${glow}" stop-opacity="${aura ? 0.5 : 0.22}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1f3d"/><stop offset="1" stop-color="#0c0e1f"/></linearGradient>
      <clipPath id="${id}c"><polygon points="${hexAt(48)}"/></clipPath>
    </defs>
    <circle cx="50" cy="58" r="72" fill="url(#${id}g)"/>
    ${aura ? `<g class="av-aura ${anim(aura)}">${AURA[aura.style](safe(aura.color), safe(aura.color2), id)}</g>` : ''}
    ${trail ? `<g class="av-trail ${anim(trail)}">${TRAIL[trail.style](safe(trail.color), safe(trail.color2), id)}</g>` : ''}
    <polygon points="${HEX}" fill="url(#${id}bg)"/>
    <g clip-path="url(#${id}c)">
      <path d="M6 90l44 18 44-18v30H6z" fill="${frameColor}" opacity=".12"/>
      ${body(color)}
    </g>
    ${head ? `<g class="av-head ${anim(head)}">${HEAD[head.style](safe(head.color), safe(head.color2), id)}</g>` : ''}
    ${frame ? `<g class="av-frame ${anim(frame)}">${FRAME[frame.style](safe(frame.color), safe(frame.color2), id)}</g>` : `<polygon points="${HEX}" fill="none" stroke="${frameColor}" stroke-width="2.6"/>`}
  </svg>`;
}

// A picture of one item, shown on the base hero in a neutral colour.
const VIEW = { head: '14 2 72 72', aura: '-22 -22 144 154', frame: '-6 0 112 116', trail: '-22 -22 144 154' };
export function itemArt(item, size = 40) {
  if (!item) return '';
  return avatarSvg({ color: '#4b5179', equipped: { [item.slot]: item.id }, size, cls: 'item-art', viewBox: VIEW[item.slot] });
}

export const STYLE_NAMES = { HEAD: Object.keys(HEAD), AURA: Object.keys(AURA), FRAME: Object.keys(FRAME), TRAIL: Object.keys(TRAIL) };
