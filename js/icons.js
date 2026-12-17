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
  coin: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 9.5c0-1.2 1.1-2 2.5-2s2.5.8 2.5 2-1.1 1.6-2.5 2-2.5.8-2.5 2 1.1 2 2.5 2 2.5-.8 2.5-2"/>'),
  sword: wrap('<path d="M14.5 4.5 20 4l-.5 5.5L9 20l-3-3z"/><path d="m5 15 4 4M4 20l2-2"/>'),
  dungeon: wrap('<path d="M4 21V10l8-7 8 7v11"/><path d="M9 21v-6a3 3 0 0 1 6 0v6"/>'),
  chest: wrap('<path d="M3.5 10.5h17V20h-17z"/><path d="M3.5 10.5 5 5.5h14l1.5 5"/><path d="M10.5 12.5h3v3h-3z"/>'),
  gem: wrap('<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>'),
  map: wrap('<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>'),
  crown: wrap('<path d="M4 18h16l1-10-5 4-4-6-4 6-5-4z"/><path d="M4 21h16"/>'),
  lock: wrap('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  skull: wrap('<path d="M12 3c-4.4 0-8 3.2-8 7.5 0 2.4 1.1 4 2.5 5.1V19h3v2h5v-2h3v-3.4c1.4-1.1 2.5-2.7 2.5-5.1C20 6.2 16.4 3 12 3z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/>'),
  users: wrap('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.4 1.9 5 4.5"/>'),
  star: wrap('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  trophy: wrap('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5"/><path d="M12 14v3.5M8.5 20.5h7l-1-3h-5z"/>'),
  scroll: wrap('<path d="M6 3h12l3 3v14H6z"/><path d="M6 3a3 3 0 0 0 0 6h3"/><path d="M10 11h7M10 15h7"/>'),
  bolt: wrap('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  key: wrap('<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14 9l2 2"/>'),
  bag: wrap('<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  hex: wrap('<polygon points="12,2 21,7 21,17 12,22 3,17 3,7"/>'),
  tree: wrap('<circle cx="12" cy="5" r="2.2"/><circle cx="6" cy="12" r="2.2"/><circle cx="18" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M10.5 6.6 7.4 10.4M13.5 6.6l3.1 3.8M7.4 13.6l3.1 3.8M16.6 13.6l-3.1 3.8"/>'),
  stats: wrap('<path d="M12 3 20.5 8v8L12 21l-8.5-5V8z"/><path d="M12 7.5 16.5 10v4.5L12 17l-4.5-2.5V10z"/>'),
  check: wrap('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  info: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  clock: wrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  fire: wrap('<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5 3.4-8.4 1.8 1.2 2.4 3 2.4 4.4 1-.8 1.6-2 1.8-3.4 2 1.8 4.4 4 4.4 7.4 0 3.2-2.4 5.6-6 5.6z"/>'),
  plate: wrap('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><path d="M12 7v5h5"/>'),
  pot: wrap('<path d="M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M2.5 10h19"/><path d="M9 6.5c0-1 1-1.5 1-2.5M13 6.5c0-1 1-1.5 1-2.5"/>'),
  jar: wrap('<path d="M7 7h10v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M6.5 3.5h11V7h-11z"/><path d="M9.5 12h5M9.5 15.5h5"/>'),
  blade: wrap('<path d="M4 20 15.5 8.5"/><path d="M14 4.5 19.5 10l-3 3-5.5-5.5z"/><path d="m6 15 3 3"/>'),
  swap: wrap('<path d="M4 8h13l-3.5-3.5"/><path d="M20 16H7l3.5 3.5"/>'),
  stretch: wrap('<circle cx="12" cy="4.2" r="2"/><path d="M5 6.5 12 9l7-2.5"/><path d="M12 9v5.5l-3.5 6M12 14.5l3.5 6"/>'),
  leaf: wrap('<path d="M5 19C5 10 10 5 20 4c-.5 9-5.5 15-15 15z"/><path d="M5 19 13 11"/>'),
  heart: wrap('<path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/>'),
  camera: wrap('<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
};

let logoCount = 0;
// Thrive 360 logo: the chibi hero badge (original art). Gradient ids are made unique for each drawing on the page.
export function logo(size = 28) {
  const id = `lg${++logoCount}`;
  const defs = "<linearGradient id=\"__ID__gv\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"100\" x2=\"0\" y2=\"0\"><stop offset=\"0\" stop-color=\"#4f35d8\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient><linearGradient id=\"__ID__gn\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"100\" x2=\"0\" y2=\"0\"><stop offset=\"0\" stop-color=\"#059669\"/><stop offset=\"1\" stop-color=\"#34d399\"/></linearGradient><linearGradient id=\"__ID__gg\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"100\" x2=\"0\" y2=\"0\"><stop offset=\"0\" stop-color=\"#f59e0b\"/><stop offset=\"1\" stop-color=\"#ffd166\"/></linearGradient><linearGradient id=\"__ID__gc\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"100\" x2=\"0\" y2=\"0\"><stop offset=\"0\" stop-color=\"#0891b2\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient><linearGradient id=\"__ID__gvv\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"100\"><stop offset=\"0\" stop-color=\"#7c5cff\"/><stop offset=\"1\" stop-color=\"#4f35d8\"/></linearGradient><linearGradient id=\"__ID__gd\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"100\"><stop offset=\"0\" stop-color=\"#141826\"/><stop offset=\"1\" stop-color=\"#0b0d14\"/></linearGradient>".replaceAll('__ID__', id);
  const body = "<circle cx=\"50\" cy=\"50\" r=\"45\" fill=\"url(#__ID__gvv)\" stroke=\"#0b0d14\" stroke-width=\"3.5\"/><circle cx=\"50\" cy=\"50\" r=\"39.5\" fill=\"none\" stroke=\"#22d3ee\" stroke-width=\"2\"/><path d=\"M33 95 C33 77 40 70 50 70 C60 70 67 77 67 95 Z\" fill=\"#22d3ee\" stroke=\"#0b0d14\" stroke-width=\"3.2\" stroke-linejoin=\"round\"/><path d=\"M50 70 C60 70 67 77 67 95 L56 95 C57 82 55 74 50 70 Z\" fill=\"#0891b2\"/><path d=\"M62 79 L72 63\" fill=\"none\" stroke=\"#0b0d14\" stroke-width=\"10\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M62 79 L72 63\" fill=\"none\" stroke=\"#22d3ee\" stroke-width=\"6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"50\" cy=\"46\" r=\"20\" fill=\"#ffd9bd\" stroke=\"#0b0d14\" stroke-width=\"3.2\"/><path d=\"M58 28 C72 36 72 58 56 65 C64 56 65 40 58 28 Z\" fill=\"#f0b48f\"/><path d=\"M29 47 C27 31 38 21 50 21 C63 21 73 31 71 47 L66 38 L62 45 L58 34 L54 42 L49 32 L45 42 L40 34 L36 45 L33 38 Z\" fill=\"#232a52\" stroke=\"#0b0d14\" stroke-width=\"3\" stroke-linejoin=\"round\"/><path d=\"M42 24 C46 22 52 22 55 24 L50 28 Z\" fill=\"#22d3ee\"/><path d=\"M29.5 40 Q50 32 70.5 40 L70.5 46 Q50 38 29.5 46 Z\" fill=\"#ffd166\" stroke=\"#0b0d14\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><path d=\"M69 41 C77 37 83 31 87 25 L90 30 C85 37 78 43 70 46 Z\" fill=\"#ffd166\" stroke=\"#0b0d14\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><ellipse cx=\"41\" cy=\"55\" rx=\"3.6\" ry=\"2.1\" fill=\"#fb7185\" opacity=\"0.75\"/><ellipse cx=\"59\" cy=\"55\" rx=\"3.6\" ry=\"2.1\" fill=\"#fb7185\" opacity=\"0.75\"/><circle cx=\"73\" cy=\"60\" r=\"6.5\" fill=\"#ffd9bd\" stroke=\"#0b0d14\" stroke-width=\"2.8\"/><path d=\"M20 20 Q21.08 24.92 26 26 Q21.08 27.08 20 32 Q18.92 27.08 14 26 Q18.92 24.92 20 20 Z\" fill=\"#ffd166\"/><path d=\"M82 76 Q82.72 79.28 86 80 Q82.72 80.72 82 84 Q81.28 80.72 78 80 Q81.28 79.28 82 76 Z\" fill=\"#ffffff\"/>".replaceAll('__ID__', id);
  return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
}
