// Original monster and boss drawings for battles. Each family is drawn in a 120 × 120 box in the monster's colour.
// The drawing is split into a left and a right half so a defeated monster can break apart (see .mon-dead in app.css).
let seq = 0;
const safe = (c, d = '#9aa3c0') => (/^#[0-9a-fA-F]{3,8}$/.test(String(c)) ? c : d);
const O = '#0b0d1a'; // outline

function shade(hex, f) {
  const h = safe(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255;
  const t = f < 0 ? 0 : 255;
  const p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

const eye = (x, y, r, col) => `<circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="${O}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}" class="mon-eye"/>`;

const FAMILY = {
  dummy: (c) => `
    <rect x="56" y="78" width="8" height="34" fill="${shade(c, -0.35)}" stroke="${O}" stroke-width="3"/>
    <rect x="38" y="108" width="44" height="7" rx="3" fill="${shade(c, -0.45)}" stroke="${O}" stroke-width="3"/>
    <path d="M30 50q30-8 60 0l-6 34q-24 8-48 0z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M18 54l14-4 2 10-14 4zM102 54l-14-4-2 10 14 4z" fill="${shade(c, -0.2)}" stroke="${O}" stroke-width="3"/>
    <circle cx="60" cy="66" r="11" fill="#f8fafc" stroke="${O}" stroke-width="2.5"/><circle cx="60" cy="66" r="6.5" fill="#f43f5e"/><circle cx="60" cy="66" r="2.5" fill="#f8fafc"/>
    <circle cx="60" cy="30" r="18" fill="${shade(c, 0.15)}" stroke="${O}" stroke-width="3"/>
    <path d="M50 26l6 6M56 26l-6 6M64 26l6 6M70 26l-6 6" stroke="${O}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M52 39q8 4 16 0" fill="none" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M44 18l6 4M76 18l-6 4M60 12v5" stroke="${shade(c, -0.3)}" stroke-width="2.5" stroke-linecap="round"/>`,
  slime: (c) => `
    <ellipse cx="60" cy="108" rx="40" ry="6" fill="#000" opacity=".3"/>
    <path d="M18 104q-6-44 28-62q4-16 14-20q10 4 14 20q34 18 28 62q-42 8-84 0z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M30 60q8-14 20-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".5"/>
    <circle cx="40" cy="92" r="4" fill="${shade(c, 0.3)}" opacity=".7"/><circle cx="82" cy="96" r="3" fill="${shade(c, 0.3)}" opacity=".7"/>
    ${eye(46, 72, 7, '#fff')}${eye(74, 72, 7, '#fff')}
    <circle cx="48" cy="74" r="3" fill="${O}"/><circle cx="76" cy="74" r="3" fill="${O}"/>
    <path d="M50 88q10 8 20 0" fill="${shade(c, -0.45)}" stroke="${O}" stroke-width="2.5"/>`,
  imp: (c) => `
    <path d="M26 54q-20-18-16-36q10 14 26 18zM94 54q20-18 16-36q-10 14-26 18z" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/>
    <path d="M78 96q22 4 24 18q-8-6-16-4" fill="none" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M78 96q22 4 24 18q-8-6-16-4" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M38 78q0-22 22-22t22 22v18q0 10-10 10H48q-10 0-10-10z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <rect x="44" y="104" width="10" height="10" rx="3" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="2.5"/><rect x="66" y="104" width="10" height="10" rx="3" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="2.5"/>
    <circle cx="60" cy="44" r="24" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M40 30l-8-18 16 10zM80 30l8-18-16 10z" fill="${shade(c, 0.4)}" stroke="${O}" stroke-width="2.5"/>
    ${eye(50, 44, 5, '#fde047')}${eye(70, 44, 5, '#fde047')}
    <path d="M48 56q12 8 24 0l-3 5-4-3-5 4-5-4-4 3z" fill="#fff" stroke="${O}" stroke-width="2"/>`,
  wolf: (c) => `
    <path d="M22 112q2-34 38-38q36 4 38 38z" fill="${shade(c, -0.25)}" stroke="${O}" stroke-width="3"/>
    <path d="M30 26l10 26 16-10zM90 26l-10 26-16-10z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M36 30l6 16 8-6zM84 30l-6 16-8-6z" fill="${shade(c, 0.45)}"/>
    <path d="M30 56q0-24 30-24t30 24q0 14-10 22l-8 16q-12 6-24 0l-8-16q-10-8-10-22z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M46 70q14-6 28 0l-4 18q-10 6-20 0z" fill="${shade(c, 0.4)}" stroke="${O}" stroke-width="2.5"/>
    <path d="M54 72q6-3 12 0l-6 6z" fill="${O}"/>
    ${eye(46, 56, 4.5, '#fde047')}${eye(74, 56, 4.5, '#fde047')}
    <path d="M52 88l3 6 3-5 4 5 3-6" fill="#fff" stroke="${O}" stroke-width="1.8"/>
    <path d="M40 46l10 4M80 46l-10 4" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`,
  skeleton: (c) => `
    <path d="M58 64v40" stroke="${O}" stroke-width="7"/><path d="M58 64v40" stroke="${c}" stroke-width="3.5"/>
    ${[70, 80, 90].map((y) => `<path d="M40 ${y}q18-6 36 0" fill="none" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M40 ${y}q18-6 36 0" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`).join('')}
    <path d="M38 70l-16 22M78 70l16 22" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M38 70l-16 22M78 70l16 22" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M40 104l36 0" stroke="${O}" stroke-width="8" stroke-linecap="round"/><path d="M40 104l36 0" stroke="${c}" stroke-width="4" stroke-linecap="round"/>
    <path d="M36 38q0-26 24-26t24 26q0 12-8 18v8H44v-8q-8-6-8-18z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M44 34q6-6 12 2q-4 8-12 4zM76 34q-6-6-12 2q4 8 12 4z" fill="${O}"/>
    <circle cx="50" cy="37" r="2.5" fill="#22d3ee" class="mon-eye"/><circle cx="70" cy="37" r="2.5" fill="#22d3ee" class="mon-eye"/>
    <path d="M57 44l3 5 3-5z" fill="${O}"/><path d="M48 56v6M54 56v6M60 56v6M66 56v6M72 56v6" stroke="${O}" stroke-width="2"/>`,
  golem: (c) => `
    <rect x="34" y="96" width="18" height="18" rx="3" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/><rect x="68" y="96" width="18" height="18" rx="3" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/>
    <path d="M28 46h64l6 52H22z" fill="${c}" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M40 60l10 8-4 12M80 62l-8 10 6 10" fill="none" stroke="${shade(c, -0.35)}" stroke-width="2.5"/>
    <path d="M14 50h16v34H12z" fill="${shade(c, -0.15)}" stroke="${O}" stroke-width="3"/><path d="M90 50h16l2 34H90z" fill="${shade(c, -0.15)}" stroke="${O}" stroke-width="3"/>
    <rect x="8" y="82" width="24" height="20" rx="4" fill="${shade(c, -0.25)}" stroke="${O}" stroke-width="3"/><rect x="88" y="82" width="24" height="20" rx="4" fill="${shade(c, -0.25)}" stroke="${O}" stroke-width="3"/>
    <path d="M54 66l6-8 6 8-6 10z" fill="#22d3ee" stroke="${O}" stroke-width="2" class="mon-eye"/>
    <rect x="40" y="14" width="40" height="32" rx="5" fill="${shade(c, 0.12)}" stroke="${O}" stroke-width="3"/>
    <rect x="46" y="26" width="28" height="6" rx="2" fill="${O}"/><rect x="49" y="27.5" width="7" height="3" fill="#f97316" class="mon-eye"/><rect x="64" y="27.5" width="7" height="3" fill="#f97316" class="mon-eye"/>`,
  spider: (c) => `
    ${[-1, 1].map((s) => [0, 1, 2, 3].map((i) => `<path d="M${60 + s * 14} ${62 + i * 6}q${s * 24} ${-20 + i * 10} ${s * 40} ${10 + i * 12}" fill="none" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M${60 + s * 14} ${62 + i * 6}q${s * 24} ${-20 + i * 10} ${s * 40} ${10 + i * 12}" fill="none" stroke="${shade(c, -0.3)}" stroke-width="3.5" stroke-linecap="round"/>`).join('')).join('')}
    <ellipse cx="60" cy="84" rx="26" ry="22" fill="${shade(c, -0.15)}" stroke="${O}" stroke-width="3"/>
    <path d="M50 78l10 10 10-10M50 92l10-6 10 6" fill="none" stroke="${shade(c, 0.35)}" stroke-width="2.5"/>
    <circle cx="60" cy="52" r="20" fill="${c}" stroke="${O}" stroke-width="3"/>
    ${eye(52, 48, 4, '#f43f5e')}${eye(68, 48, 4, '#f43f5e')}${eye(56, 40, 2.4, '#f43f5e')}${eye(64, 40, 2.4, '#f43f5e')}
    <path d="M52 64q-2 8 4 10M68 64q2 8-4 10" fill="none" stroke="${O}" stroke-width="3.5" stroke-linecap="round"/>`,
  crawler: (c) => `
    ${[0, 1, 2, 3].map((i) => `<ellipse cx="${30 + i * 10}" cy="${96 - i * 12}" rx="${16 - i}" ry="${11 - i * 0.5}" fill="${i % 2 ? c : shade(c, -0.2)}" stroke="${O}" stroke-width="3"/>`).join('')}
    ${[0, 1, 2, 3].map((i) => `<path d="M${24 + i * 10} ${104 - i * 12}l-8 10M${36 + i * 10} ${104 - i * 12}l6 10" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`).join('')}
    <path d="M62 44q4-20 24-22q18 4 18 22q-2 16-18 20q-20 0-24-20z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M100 52q14 2 14 14q-8-6-14-4zM96 62q8 10 2 20q-2-8-8-12z" fill="${shade(c, 0.35)}" stroke="${O}" stroke-width="2.5"/>
    ${eye(80, 38, 4, '#fde047')}${eye(92, 38, 4, '#fde047')}
    <path d="M78 24q-6-14 4-20M90 22q2-14 14-16" fill="none" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`,
  wyrm: (c) => `
    <path d="M30 70q-26-30-20-58q10 20 30 26q-2 20 0 32z" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/>
    <path d="M90 70q26-30 20-58q-10 20-30 26q2 20 0 32z" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/>
    <path d="M40 112q-4-30 10-46q10-10 20 0q14 16 10 46z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M52 76h16M50 86h20M48 96h24" stroke="${shade(c, 0.35)}" stroke-width="3" stroke-linecap="round"/>
    <path d="M36 38q0-22 24-22t24 22q0 12-10 20q-4 8-14 8t-14-8q-10-8-10-20z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M42 22l-8-16 16 10zM78 22l8-16-16 10z" fill="${shade(c, 0.45)}" stroke="${O}" stroke-width="2.5"/>
    ${eye(48, 36, 4, '#fde047')}${eye(72, 36, 4, '#fde047')}
    <path d="M50 54q10 6 20 0" fill="none" stroke="${O}" stroke-width="3" stroke-linecap="round"/><circle cx="54" cy="48" r="1.6" fill="${O}"/><circle cx="66" cy="48" r="1.6" fill="${O}"/>`,
  knight: (c) => `
    <path d="M96 20l6-6 4 4-6 6v70h-4z" fill="#cbd5e1" stroke="${O}" stroke-width="2.5"/><rect x="90" y="88" width="16" height="5" rx="2" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="2"/>
    <path d="M30 70q0-14 30-14t30 14v34q0 8-8 8H38q-8 0-8-8z" fill="${shade(c, -0.15)}" stroke="${O}" stroke-width="3"/>
    <path d="M60 58v50M40 80h40" stroke="${shade(c, 0.3)}" stroke-width="3"/>
    <path d="M18 64q2-14 22-12l2 22q-16 4-24-10zM102 64q-2-14-22-12l-2 22q16 4 24-10z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M38 46q0-34 22-34t22 34q0 12-22 14q-22-2-22-14z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <rect x="44" y="34" width="32" height="7" rx="3" fill="${O}"/><rect x="47" y="36" width="26" height="3" rx="1.5" fill="#22d3ee" class="mon-eye"/>
    <path d="M60 12q4-10 14-10q-6 4-6 12z" fill="#f43f5e" stroke="${O}" stroke-width="2"/>`,
  demon: (c) => `
    <path d="M24 30q-18-14-14-30q10 16 24 18zM96 30q18-14 14-30q-10 16-24 18z" fill="${shade(c, 0.35)}" stroke="${O}" stroke-width="3"/>
    <path d="M14 112q4-40 46-44q42 4 46 44z" fill="${shade(c, -0.3)}" stroke="${O}" stroke-width="3"/>
    <path d="M26 50q0-36 34-36t34 36q0 22-16 32q-8 6-18 6t-18-6q-16-10-16-32z" fill="${c}" stroke="${O}" stroke-width="3"/>
    <path d="M38 40l14 6M82 40l-14 6" stroke="${O}" stroke-width="4" stroke-linecap="round"/>
    ${eye(46, 52, 5, '#fde047')}${eye(74, 52, 5, '#fde047')}
    <path d="M40 68q20 14 40 0l-4 10-6-5-5 7-5-7-6 5-6-5-4 5z" fill="#fff" stroke="${O}" stroke-width="2"/>
    <path d="M42 84q-4 10 2 18M78 84q4 10-2 18" fill="none" stroke="${shade(c, 0.2)}" stroke-width="3" stroke-linecap="round"/>`,
};

export function monsterSvg({ family = 'dummy', color = '#9aa3c0', boss = false, size = 96 } = {}) {
  const id = `mo${++seq}`;
  const c = safe(color);
  const draw = (FAMILY[family] || FAMILY.dummy)(c);
  const crown = boss ? `<path d="M44 6l4-10 6 7 6-9 6 9 6-7 4 10z" fill="#ffc857" stroke="${O}" stroke-width="2" transform="translate(0 -2)"/>` : '';
  return `<svg class="mon-svg ${boss ? 'boss' : ''}" width="${size}" height="${size}" viewBox="-6 -14 132 134" aria-hidden="true">
    <defs>
      <radialGradient id="${id}g" cx="50%" cy="55%" r="50%"><stop offset="0" stop-color="${c}" stop-opacity="${boss ? 0.55 : 0.3}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}l"><rect x="-10" y="-20" width="70" height="150"/></clipPath>
      <clipPath id="${id}r"><rect x="60" y="-20" width="70" height="150"/></clipPath>
    </defs>
    <circle cx="60" cy="62" r="64" fill="url(#${id}g)" class="mon-glow"/>
    <g class="mon-half mon-l" clip-path="url(#${id}l)"><g class="mon-body">${draw}${crown}</g></g>
    <g class="mon-half mon-r" clip-path="url(#${id}r)"><g class="mon-body">${draw}${crown}</g></g>
  </svg>`;
}

export const MONSTER_FAMILIES = Object.keys(FAMILY);
