// Max out: turns this device's account into a finished one (level 100, everything owned, cleared and claimed),
// to see how the whole game looks. Opened from Settings (tap the version line 7 times) or #/maxout, with a passcode.
// It cannot be undone, and a maxed account is never sent to the leaderboard (state.maxed).
import * as R from './rules.js';
import * as G from './game.js';

const PASS_HASH = '8cc0a02f66b99370b083df28f8071ac4ab71f7bc5c2699e2c937db42abf8a76a';
export const MAX_LEVEL = 100;
const DAYS = 830; // 830 days at the 600 XP daily limit is about level 100

export async function checkPasscode(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean || !(globalThis.crypto && crypto.subtle)) return false;
  const bytes = new TextEncoder().encode(`xpedition-maxout:${clean}`);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
  return hash === PASS_HASH;
}

// The best piece of each slot: Mythic first.
function bestSet() {
  const out = {};
  for (const slot of G.SLOTS) {
    const items = G.ITEMS.filter((i) => i.slot === slot.id);
    items.sort((a, b) => G.RARITY_ORDER.indexOf(b.rarity) - G.RARITY_ORDER.indexOf(a.rarity));
    out[slot.id] = items[0] ? items[0].id : null;
  }
  return out;
}

export function maxOut(state, today, now = Date.now()) {
  const day0 = R.addDays(today, -(DAYS - 1));
  const days = {};
  const hours = {};
  for (let i = 0; i < DAYS; i++) {
    const key = R.addDays(day0, i);
    days[key] = {
      xp: 600,
      byKind: { pushup: 200, squat: 150, situp: 100, plank: 50, steps: 88, run: 12, quest: 0 },
      reps: { pushup: 100, squat: 150, situp: 100, plank: 240 },
      steps: 12000,
      runMeters: 1200,
      questDone: true,
    };
    hours[key] = [i % 9 === 0 ? 5 : 7, i % 11 === 0 ? 23 : 20];
  }
  const recent = [];
  const kinds = [['pushup', 100, 95000], ['squat', 150, 160000], ['situp', 100, 120000], ['plank', 240, 245000]];
  for (let i = 0; i < 4; i++) {
    const [kind, amount, durationMs] = kinds[i];
    recent.push({ id: `max-${i}`, day: today, at: now - (4 - i) * 3600e3, kind, amount, durationMs, confidence: 0.95, xp: 0, synced: true });
  }
  recent.push({ id: 'max-run', day: today, at: now - 600e3, kind: 'run', mode: 'run', amount: 21100, durationMs: 95 * 60000, steps: 19000, confidence: 1, xp: 0, synced: true });

  const g = G.defaultGame();
  g.classId = (state.game && state.game.classId) || 'striker';
  g.alloc = { str: 60, core: 60, legs: 60, end: 60, agi: 57 }; // all 297 points of level 100
  g.skills = G.SKILLS.map((s) => s.id);
  g.coins = 250000;
  g.shields = 10;
  g.items = G.ITEMS.map((i) => i.id);
  g.equipped = bestSet();
  g.title = 't:eternal';
  g.records = { pushup: 100, squat: 150, situp: 120, plank: 300, runMeters: 21100, best3kMs: 12 * 60000, best5kMs: 21 * 60000, maxCombo: 100 };
  let clearAt = now - 300 * 3600e3;
  for (const d of G.DUNGEONS) {
    g.dungeons[d.id] = { clears: 6, bestMs: Math.round((d.limitSec || 120) * 500) };
  }
  for (let i = 0; i < 300; i++) {
    const d = G.DUNGEONS[i % G.DUNGEONS.length];
    g.clearLog.push({ id: d.id, day: R.addDays(today, -Math.floor((300 - i) / 3)), at: (clearAt += 3600e3) });
  }
  g.keys = { day: today, used: 0 };
  g.tower = { best: 100 };
  for (let w = 0; w < 110; w++) g.weeklyDone.push(R.weekStartKey(R.addDays(today, -7 * w)));
  g.chapters = G.CHAPTERS.map((c) => c.id);
  g.weekly = { week: R.weekStartKey(today), claimed: G.WEEKLY.map((q) => q.id) };
  g.side = G.SIDE.map((q) => q.id);
  for (const a of G.ACHIEVEMENTS) g.achievements[a.id] = now;
  for (const t of G.TRIALS) g.trials[t.rank] = now;
  g.zones = G.ZONES.filter((z) => z.reward != null).map((z) => z.id);
  g.milestones = G.MILESTONES.map((m) => m.km);
  g.kills = 5000;
  g.bought = 66;
  g.chestsOpened = 600;
  g.pending = [{ tier: 'legend', source: 'Max out' }, { tier: 'gold', source: 'Max out' }, { tier: 'silver', source: 'Max out' }, { tier: 'bronze', source: 'Max out' }];
  g.freeKills = { day: today, count: 0 };
  g.questPopupDay = today;
  g.questRewardDays = Object.keys(days).slice(-60);
  g.shieldCheckDay = today;
  g.levelRewarded = MAX_LEVEL;
  g.hours = hours;
  g.welcomed = true;

  state.totals = { xp: R.xpForLevel(MAX_LEVEL) };
  state.days = days;
  state.activities = recent;
  state.bestStreak = DAYS;
  state.game = g;
  state.maxed = now;
  state.settings.seen3 = true;
  state.settings.seen32 = true;
  return state;
}
