// Small line icons drawn for RepRank (original artwork).
const wrap = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  pushup: wrap('<circle cx="5" cy="8.5" r="2"/><path d="M7.2 10 L21 13.5"/><path d="M9 10.6 L8.6 16.5"/><path d="M2.5 17.5 H22"/>'),
  squat: wrap('<circle cx="12" cy="4" r="2"/><path d="M12 6.2 L10 12.2 L15.4 13.2 L14.4 19"/><path d="M11.2 8.4 L17.5 9"/><path d="M4 19.5 H20"/>'),
  situp: wrap('<circle cx="8.6" cy="5.6" r="2"/><path d="M9 7.8 L11 15 L16 10 L20 16"/><path d="M9.6 9.6 L14 9"/><path d="M3 17.5 H21"/>'),
  plank: wrap('<circle cx="4.2" cy="9.6" r="2"/><path d="M6.4 11 L21 14"/><path d="M7.4 11.6 L7.4 16 L10.6 16"/><path d="M2.5 17.5 H22"/>'),
  steps: wrap('<path d="M7.5 4.5c1.6 0 2.5 1.8 2.5 4s-.8 3.6-2.5 3.6S5 10.7 5 8.5s.9-4 2.5-4z"/><path d="M6 14.5h3.2v1.8a1.6 1.6 0 0 1-3.2 0z"/><path d="M16.5 8c1.6 0 2.5 1.8 2.5 4s-.8 3.6-2.5 3.6S14 14.2 14 12s.9-4 2.5-4z"/><path d="M15 18h3.2v1.2a1.6 1.6 0 0 1-3.2 0z"/>'),
  run: wrap('<circle cx="15.2" cy="4.4" r="2"/><path d="M13 7.6 L11 13"/><path d="M7.8 10.4 L11.6 8.4 L14.6 11.2 L17.4 11.6"/><path d="M11 13 L13.8 16 L12.6 20.6"/><path d="M11 13 L8.4 16.6 L5 17.2"/>'),
  gps: wrap('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
  quest: wrap('<path d="M6 3.5h9l3 3v14H6z"/><path d="M9 10l2 2 4-4"/><path d="M9 16h6"/>'),
  home: wrap('<path d="M4 11 L12 4 L20 11"/><path d="M6.5 9.5 V20 H17.5 V9.5"/><path d="M10 20 v-5 h4 v5"/>'),
  train: wrap('<path d="M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12"/>'),
  board: wrap('<path d="M4 20V12h4.5v8M9.75 20V6h4.5v14M15.5 20v-10H20v10"/>'),
  profile: wrap('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c1.2-4 4-6 7.5-6s6.3 2 7.5 6"/>'),
  close: wrap('<path d="M6 6l12 12M18 6L6 18"/>'),
  flip: wrap('<path d="M4 8.5h11.5l-3-3"/><path d="M20 15.5H8.5l3 3"/>'),
  share: wrap('<circle cx="18" cy="5.5" r="2.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="18.5" r="2.4"/><path d="M8.2 10.9l7.6-4.2M8.2 13.1l7.6 4.2"/>'),
  sync: wrap('<path d="M19.5 12a7.5 7.5 0 0 1-13 5.1"/><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1"/><path d="M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4"/>'),
  settings: wrap('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  back: wrap('<path d="M15 5l-7 7 7 7"/>'),
  plus: wrap('<path d="M12 5v14M5 12h14"/>'),
  shield: wrap('<path d="M12 3.5l7 3v5.5c0 4.4-3 7.6-7 8.5-4-.9-7-4.1-7-8.5V6.5z"/><path d="M9 12l2 2 4-4"/>'),
  fire: wrap('<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5 3.4-8.4 1.8 1.2 2.4 3 2.4 4.4 1-.8 1.6-2 1.8-3.4 2 1.8 4.4 4 4.4 7.4 0 3.2-2.4 5.6-6 5.6z"/>'),
};

export function logo(size = 28) {
  return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
    <defs><linearGradient id="lg-rr" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
    <path d="M24 3 L42 13.5 V34.5 L24 45 L6 34.5 V13.5 Z" fill="#141826" stroke="url(#lg-rr)" stroke-width="3"/>
    <path d="M15 31 L24 24 L33 31" fill="none" stroke="#ffc857" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M15 23 L24 16 L33 23" fill="none" stroke="url(#lg-rr)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}
