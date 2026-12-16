// The player's avatar: a hexagon portrait that shows equipped gear (head, aura, frame, trail). Original artwork.
import { itemById, CLASSES } from './game.js';

let seq = 0;
const safe = (c) => (/^#[0-9a-fA-F]{3,8}$/.test(String(c)) ? c : '#7c5cff');

export function avatarSvg({ color = '#7c5cff', equipped = {}, classId = null, size = 72, cls = '' } = {}) {
  const id = `av${++seq}`;
  const body = safe(color);
  const head = itemById(equipped.head);
  const aura = itemById(equipped.aura);
  const frame = itemById(equipped.frame);
  const trail = itemById(equipped.trail);
  const frameColor = safe(frame ? frame.color : (CLASSES[classId] ? CLASSES[classId].color : '#7c5cff'));
  const h = Math.round(size * 1.125);
  return `<svg class="avatar-svg ${cls}" width="${size}" height="${h}" viewBox="-8 -8 80 90" aria-hidden="true">
    <defs>
      <radialGradient id="${id}g" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="${aura ? safe(aura.color) : frameColor}" stop-opacity="${aura ? 0.55 : 0.18}"/><stop offset="1" stop-color="${aura ? safe(aura.color) : frameColor}" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}c"><polygon points="32,4 59,19.5 59,52.5 32,68 5,52.5 5,19.5"/></clipPath>
    </defs>
    <circle cx="32" cy="36" r="40" fill="url(#${id}g)"/>
    ${aura ? `<circle cx="32" cy="36" r="36" fill="none" stroke="${safe(aura.color)}" stroke-width="1.6" stroke-dasharray="3 5" opacity=".9"/>` : ''}
    ${trail ? `<g stroke="${safe(trail.color)}" stroke-width="2.4" stroke-linecap="round" opacity=".9"><path d="M-4 62 L10 50"/><path d="M-6 54 L6 44" opacity=".6"/><path d="M68 62 L54 50"/><path d="M70 54 L58 44" opacity=".6"/></g>` : ''}
    <polygon points="32,2 61,18.5 61,53.5 32,70 3,53.5 3,18.5" fill="#121428"/>
    <g clip-path="url(#${id}c)">
      <circle cx="32" cy="29" r="10.5" fill="${body}" opacity=".85"/>
      <path d="M10 70c2.5-13 11-20 22-20s19.5 7 22 20z" fill="${body}" opacity=".85"/>
      ${head ? `<path d="M21 26.5c6-3.4 16-3.4 22 0v4c-6-3.2-16-3.2-22 0z" fill="${safe(head.color)}"/><path d="M43 28l6 4M43 30.5l4.5 5" stroke="${safe(head.color)}" stroke-width="2" stroke-linecap="round"/>` : ''}
    </g>
    <polygon points="32,2 61,18.5 61,53.5 32,70 3,53.5 3,18.5" fill="none" stroke="${frameColor}" stroke-width="${frame ? 3.4 : 2.6}"/>
    ${frame && frame.rarity !== 'common' ? `<polygon points="32,8 56,21.8 56,50.2 32,64 8,50.2 8,21.8" fill="none" stroke="${frameColor}" stroke-width="1" opacity=".55"/>` : ''}
  </svg>`;
}

// A small square picture for an item (inventory, shop, loot).
export function itemArt(item, size = 40) {
  if (!item) return '';
  const c = safe(item.color);
  const s = size;
  const icon = {
    head: `<path d="M5 22c6-4.5 12-6 19-6s13 1.5 19 6"/><path d="M5 22v5c6-4.5 12-6 19-6s13 1.5 19 6v-5"/><path d="M37 21l6 9M40.5 21l6 6.5"/>`,
    aura: `<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="8" stroke-dasharray="3 3"/>`,
    frame: `<polygon points="24,6 39,14.5 39,33.5 24,42 9,33.5 9,14.5"/><polygon points="24,12 34,17.8 34,30.2 24,36 14,30.2 14,17.8" opacity=".6"/>`,
    trail: `<path d="M8 38 L26 20"/><path d="M14 40 L34 20" opacity=".7"/><path d="M20 42 L40 22" opacity=".45"/>`,
  }[item.slot] || '';
  return `<svg class="item-art" width="${s}" height="${s}" viewBox="0 0 48 48" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
}
