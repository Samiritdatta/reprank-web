// Help: every part of Thrive 360 explained, in topics with sub-pages. Numbers come straight from rules.js and game.js,
// so the help always matches the game.
import * as R from './rules.js';
import * as G from './game.js';
import * as N from './nutrition.js';
import { ROUTINES } from './routine.js';
import { SLASH } from './slash.js';

const fmt = (n) => Number(n).toLocaleString('en-IN');
const pc = (x) => `${Math.round(x * 100)}%`;
const li = (items) => `<ul class="plain-list small">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const p = (t) => `<p class="small">${t}</p>`;

function chestTable() {
  const rows = Object.values(G.CHESTS).map((c) => {
    const total = c.table.reduce((s, r) => s + r[1], 0);
    const coins = c.table.find((r) => r[0] === 'coins');
    const shield = c.table.find((r) => r[0] === 'shield');
    const gear = c.table.filter((r) => G.RARITY[r[0]]).map((r) => `<span style="color:${G.RARITY[r[0]].color}">${G.RARITY[r[0]].name} ${pc(r[1] / total)}</span>`).join(', ');
    return `<tr><td style="color:${c.color}">${c.name.replace(' chest', '')}</td><td>${c.rolls}</td><td>${pc(coins[1] / total)}, ${coins[2]}–${coins[3]}</td><td>${pc(shield[1] / total)}</td><td>${gear}</td></tr>`;
  }).join('');
  return `<table class="table help-table"><tr><th>Chest</th><th>Picks</th><th>Coins</th><th>Shield</th><th>Gear</th></tr>${rows}</table>`;
}

export function helpTopics() {
  const top = G.ZONES[G.ZONES.length - 1];
  return [
    {
      id: 'start', title: 'Getting started', icon: 'train', intro: 'Setting up your phone, and how reps, runs and steps are counted.',
      subs: [
        { id: 'phone', title: 'Placing your phone', html: li([
          'Put the phone on the floor or low on a shelf, about 1.5 to 2 metres away, so the camera sees you.',
          'Push-ups: your shoulders and arms in view. Squats: your whole body. Sit-ups and plank: from the side works best.',
          'Good light helps. The camera picture is used on the phone only and is never saved or sent.',
        ]) },
        { id: 'reps', title: 'How reps are counted', html: li([
          'The app follows your body and counts each full move down and back up, measured against your own size, so short and tall people count the same.',
          'Any honest rep counts, even a short one. Form tips never cancel a rep.',
          'A set that is faster than a real set can be earns no XP. Typed-in workouts are saved to history with no XP.',
        ]) },
        { id: 'runs', title: 'Runs and walks', html: li([
          'Tap Run on the hub to track a run or walk with GPS. Runs over 7.5 km/h on average count as runs, slower as walks.',
          'Android: you can lock the phone during the run. iPhone: keep the page open; pocket mode keeps the screen black and ignores taps (hold the button to unlock).',
          `Runs count only at human speed (under ${R.RUN_RULE.maxKmh} km/h) and when your steps match the distance, so cycling and vehicles earn nothing.`,
        ]) },
        { id: 'steps', title: 'Daily steps', html: li([
          `On Android the phone's step counter adds 1 XP per ${R.STEP_RULE.stepsPerXp} steps, up to ${R.STEP_RULE.cap} XP a day.`,
          'Daily steps are not available on the iPhone version yet; runs and walks still count your steps while you track them.',
        ]) },
      ],
    },
    {
      id: 'xp', title: 'XP and levels', icon: 'bolt', intro: 'XP comes only from real exercise. Nothing in the game gives XP.',
      subs: [
        { id: 'table', title: 'XP per exercise', html: `<table class="table help-table"><tr><th>Activity</th><th>XP</th><th>Daily limit</th></tr>
          ${R.EXERCISE_IDS.map((id) => `<tr><td>${R.EXERCISES[id].name}</td><td>${R.EXERCISES[id].xpLabel}</td><td>${R.EXERCISES[id].cap} XP</td></tr>`).join('')}
          <tr><td>Steps</td><td>1 XP per ${R.STEP_RULE.stepsPerXp} steps</td><td>${R.STEP_RULE.cap} XP</td></tr>
          <tr><td>Run (GPS)</td><td>10 XP per km</td><td rowspan="2">${R.RUN_RULE.cap} XP</td></tr><tr><td>Walk (GPS)</td><td>5 XP per km</td></tr>
          <tr><td>Daily quest</td><td>${R.QUEST_BONUS_XP} XP bonus</td><td>Once a day</td></tr></table>` },
        { id: 'limits', title: 'Daily limits', html: p(`You can earn up to ${R.DAILY_XP_CAP} XP a day in total, and each activity has its own limit (above). Training past a limit still counts for quests, stats, battles and the map; it just earns no more XP that day.`) },
        { id: 'levels', title: 'Levels and ranks', html: `${p('Each level needs 100 XP more than the one before. Your rank comes from your level.')}<table class="table help-table"><tr><th>Rank</th><th>Levels</th><th>Total XP</th></tr>${R.RANKS.map((rk, i) => `<tr><td style="color:${rk.color}">${rk.name}</td><td>${rk.min}${R.RANKS[i + 1] ? ` to ${R.RANKS[i + 1].min - 1}` : ' and above'}</td><td>${fmt(R.xpForLevel(rk.min))}</td></tr>`).join('')}</table>${p('Every level up also gives coins, a chest (silver every 5 levels, gold every 10, legend every 25), 3 stat points, and a skill point on even levels.')}` },
        { id: 'quest', title: 'Daily quest', html: li([
          'A new daily quest arrives every day: push-ups, squats, sit-ups and steps. It grows with your rank.',
          `Clearing it gives +${R.QUEST_BONUS_XP} XP, ${G.QUEST_COINS} coins and a bronze chest, and keeps your streak alive.`,
          'The quest pop-up shows once a day on the hub; you can always see it there too.',
        ]) },
        { id: 'streak', title: 'Streaks, rest days and shields', html: li([
          'Your streak counts the days in a row you clear the daily quest.',
          'Each week one missed day is forgiven automatically (your rest day).',
          `A streak shield covers any other missed day. Shields are used by themselves when needed. Get them from chests or the shop (${G.SHIELD_PRICE} coins).`,
        ]) },
      ],
    },
    {
      id: 'hero', title: 'Your hero', icon: 'sword', intro: 'Class, stats, skills and gear. These change battles and looks, never XP.',
      subs: [
        { id: 'class', title: 'Classes and proficiency', html: `${Object.values(G.CLASSES).map((c) => `<p class="small"><b style="color:${c.color}">${c.name}</b>: ${c.skillText}</p>`).join('')}${p('Every class can unlock every skill and earns XP the same way. You can change class once every 7 days.')}` },
        { id: 'stats', title: 'Stats', html: `${li(G.STATS.map((s) => `<b style="color:${s.color}">${s.name}</b>: ${s.from}.`))}${p('Each stat starts at 5 and grows with your lifetime training. Each level also gives 3 points to spend on any stat. Strength, Legs and Core add 1% to that exercise\'s hits for every 2 points.')}` },
        { id: 'skills', title: 'Skill tree', html: `${li(G.BRANCHES.map((b) => `<b style="color:${b.color}">${b.name}</b>: each skill gives ${b.effectText}.`))}${p('Each branch has 6 skills. A skill needs a level, enough lifetime training in its branch, one of the skills above it and a skill point (one every 2 levels). Your class makes its own branches 1.5 times as strong. Unlocking all 24 skills takes a long time, so choose.')}` },
        { id: 'gear', title: 'Gear and rarities', html: `${li([
          'Gear has four slots: head, aura, frame and trail. It changes how your avatar looks and nothing else.',
          `Rarities: ${G.RARITY_ORDER.map((r) => `<span style="color:${G.RARITY[r].color}">${G.RARITY[r].name}</span>`).join(', ')}. There are at least 3 pieces of every rarity in every slot.`,
          'Legendary and Mythic pieces are animated.',
          'Mythic gear is not sold in the shop: it only drops from Legend chests. Some pieces come only from story chapters.',
        ])}` },
        { id: 'avatar', title: 'Your avatar', html: p('Everyone starts as the same faceless hero in the colour they picked. Each piece of gear you wear is drawn onto your hero: head pieces on the head, auras glowing behind, frames around the portrait and trails streaming out. Change gear any time on the Gear screen.') },
      ],
    },
    {
      id: 'routines', title: 'Warm-up and recovery', icon: 'stretch', intro: 'Follow the dotted outline before and after training.',
      subs: [
        { id: 'how', title: 'How it works', html: li([
          'Stand 2 to 3 metres from the phone, facing it, with your whole body in view.',
          'A dotted body outline shows each pose. Line your body up with it: the outline turns green and the move is captured.',
          'Some moves switch between two poses (one rep is both). Stretches are held: the timer only runs while you match the outline.',
          'Matching looks at the direction of your arms, legs and body, with lots of room for error, so your height and where you stand do not matter.',
        ]) },
        { id: 'xp', title: 'XP', html: li([
          `Warm-up: +${R.ROUTINE_RULE.warmup.xp} XP, once a day. Recovery: +${R.ROUTINE_RULE.recovery.xp} XP, once a day. Both count inside the ${R.DAILY_XP_CAP} XP daily limit.`,
          'Finish all the moves (you may skip one). A warm-up must take at least a minute and a recovery at least a minute and a half.',
          'Before training or a dungeon, the app offers a quick warm-up. You can skip it for the day.',
        ]) },
        { id: 'moves', title: 'The moves', html: `${ROUTINES.warmup.steps.length ? `<p class="small"><b>Warm-up:</b> ${ROUTINES.warmup.steps.map((x) => x.name.toLowerCase()).join(', ')}.</p>` : ''}<p class="small"><b>Recovery:</b> ${[...new Set(ROUTINES.recovery.steps.map((x) => x.name.replace(/,.*$/, '').toLowerCase()))].join(', ')}.</p>${p('Move gently and stop if anything hurts.')}` },
      ],
    },
    {
      id: 'battle', title: 'Battles', icon: 'skull', intro: 'Every camera set is a fight. Each rep hits the monster.',
      subs: [
        { id: 'damage', title: 'Damage', html: `${li([
          `Base hit: push-up ${fmt(G.BASE_DAMAGE.pushup)}, squat or sit-up ${fmt(G.BASE_DAMAGE.squat)}, plank ${fmt(G.BASE_DAMAGE.plank)} for each second held.`,
          'It grows with the matching stat (Strength for push-ups, Legs for squats, Core for sit-ups and plank), Push skills and the Striker class.',
          'Monsters have big health numbers. The stronger your hero, the fewer reps a monster takes. A new player needs about 15 push-ups or 20 squats for the first one.',
        ])}` },
        { id: 'crit', title: 'Critical hits and power strikes', html: li([
          'Every rep has a chance to be a critical hit for double damage. The chance starts at 5% and grows with Core skills, Agility and the Guardian class.',
          'Every rep also fills the power gauge. When it is full, the next rep is a power strike for triple damage.',
          'Reps less than 4 seconds apart build a combo. Combos count for quests and achievements.',
        ]) },
        { id: 'heal', title: 'Boss healing', html: li([
          'Dungeon bosses heal. Some heal when you pause for more than 2.5 seconds; others heal a chunk every 25 seconds.',
          'Legs skills, Endurance and the Runner class cut how much bosses heal.',
          'Free-training monsters do not heal.',
        ]) },
        { id: 'monsters', title: 'Monsters and coins', html: p(`In free training a new monster appears each time you defeat one. Each one drops coins (more at higher levels), up to ${G.FREE_KILLS_PER_DAY} paid monsters a day. New kinds of monster appear as you level up.`) },
      ],
    },
    {
      id: 'dungeons', title: 'Dungeons', icon: 'dungeon', intro: 'Timed boss fights, the Endless Tower and a weekly boss.',
      subs: [
        { id: 'tiers', title: 'Tiers and levels', html: `${li(Object.values(G.TIERS).map((t) => `<b style="color:${t.color}">${t.name}</b>: from level ${t.level}.`))}${p(`There are ${G.DUNGEONS.length} dungeons, opening steadily as you level. Each shows how many reps it should take you right now.`)}` },
        { id: 'keys', title: 'Keys', html: p(`You get ${G.KEYS_PER_DAY} keys a day. Every attempt uses one (starting the camera, or starting a run dungeon). Keys refill at midnight.`) },
        { id: 'clear', title: 'What counts as a clear', html: li([
          'Bring the boss\'s health to zero before the time runs out. The timer starts when the camera first sees you.',
          'The set must count (not too fast). Your XP counts whether you win or lose.',
          'The first clear gives coins plus a first-clear bonus and a chest. Repeat clears give half the coins and no chest.',
        ]) },
        { id: 'tower', title: 'The Endless Tower', html: p(`Floor after floor, each a little stronger than the last. A floor is roughly as strong as a regular player of the same level. Each floor pays coins, and every 5th floor drops a chest. Opens at level ${G.TOWER_LEVEL}.`) },
        { id: 'weekly', title: 'The weekly dungeon', html: p(`A new boss arrives every Monday, matched to your level. Beat it for ${G.WEEKLY_COINS} coins and a chest, once a week. Opens at level ${G.WEEKLY_LEVEL}.`) },
        { id: 'run', title: 'Run dungeons', html: p('Some dungeons are runs: cover the distance within the time. Moving time counts, and the run must count (steps that match the distance).') },
      ],
    },
    {
      id: 'rewards', title: 'Rewards', icon: 'chest', intro: 'Chests, coins and the coin shop. No real money anywhere.',
      subs: [
        { id: 'chests', title: 'Chests and what they give', html: `${p('Each chest has 2 or 3 picks. Each pick is coins, a streak shield or a piece of gear:')}${chestTable()}${li(['A Legend chest always holds at least one Epic or better piece.', 'Chests favour gear you do not own yet: 3 times in 4, a gear pick comes from your missing pieces.'])}` },
        { id: 'where', title: 'Where chests and coins come from', html: li([
          'Daily quest, level ups, first dungeon clears, every 5th tower floor, the weekly dungeon, weekly and side quests, story chapters, map regions and milestones, and rank trials.',
          'Coins also come from monsters in training, dungeon clears, achievements and duplicates.',
        ]) },
        { id: 'shop', title: 'The shop', html: li([
          'Everything costs coins you earn by training. There is no real money in Thrive 360.',
          `Prices: ${G.RARITY_ORDER.filter((r) => G.RARITY[r].price).map((r) => `${G.RARITY[r].name} ${fmt(G.RARITY[r].price)}`).join(', ')}. Three daily deals are 25% off.`,
          'Mythic gear is not sold: it only drops from Legend chests.',
        ]) },
        { id: 'dupes', title: 'Duplicates', html: p(`A piece you already own turns into coins: ${G.RARITY_ORDER.map((r) => `${G.RARITY[r].name} ${G.RARITY[r].dupe}`).join(', ')}.`) },
      ],
    },
    {
      id: 'quests', title: 'Quests and story', icon: 'scroll', intro: 'A year-long story, plus weekly and side quests.',
      subs: [
        { id: 'story', title: 'Story chapters', html: p(`There are ${G.CHAPTERS.length} chapters. The first ones go quickly; later ones take a month or more. A regular player reaches the last chapter in about a year. Chapters are claimed in order and give coins, chests, gear and titles.`) },
        { id: 'weekly', title: 'Weekly quests', html: li(G.WEEKLY.map((q) => q.label)) },
        { id: 'side', title: 'Side quests', html: li(G.SIDE.map((q) => q.label)) },
      ],
    },
    {
      id: 'map', title: 'World map and rank trials', icon: 'map', intro: 'Your runs move you across the world. Trials prove your rank.',
      subs: [
        { id: 'map', title: 'World map', html: p(`Every GPS run and walk moves you along ${G.ZONES.length} regions, all the way to ${top.name} at ${fmt(top.km)} km. Small rewards are paid automatically every few km, and each region has a bigger reward to claim. The Runner class and Cardio skills make each km count further.`) },
        { id: 'trials', title: 'Rank trials', html: p(`Your rank comes from your level. A trial proves it with personal bests (a set, a plank, a run) for a "Proven" title, coins and a chest. Trials: ${G.TRIALS.map((t) => `${t.rank} (level ${t.level})`).join(', ')}.`) },
      ],
    },
    {
      id: 'ach', title: 'Achievements and titles', icon: 'trophy', intro: 'Goals for everything you do, many in three tiers.',
      subs: [
        { id: 'ach', title: 'Achievements', html: p(`There are ${G.ACHIEVEMENTS.length} achievements. Many come in tiers I, II and III (for example 500, 2,500 and 10,000 push-ups). Each pays coins when earned.`) },
        { id: 'titles', title: 'Titles', html: p('Titles come from some achievements, story chapters, rank trials and the end of the world map. Pick one to show under your name on the Achievements screen.') },
      ],
    },
    {
      id: 'board', title: 'Leaderboard and friends', icon: 'board', intro: 'See where you stand.',
      subs: [
        { id: 'board', title: 'Leaderboards', html: p('The Ranks tab shows all players, this week (from Monday) and your friends, ranked by XP. The server re-checks every set, so impossible sets do not count.') },
        { id: 'friends', title: 'Friends', html: p('Share your friend code and add a friend\'s code on the Ranks tab to see them on your friends board.') },
        { id: 'fair', title: 'Fair play', html: li([
          'Every set is checked on the phone and again on the server before it reaches the leaderboard. Sets faster than a person can move earn no XP.',
          'Runs count only at human speed and when your steps match the distance.',
          'Typed-in workouts are saved to your history with no XP.',
          'Accounts with repeated impossible sets, or reported by several players, are hidden from leaderboards until reviewed.',
        ]) },
        { id: 'soon', title: 'Coming soon', html: p('Party, guild, guild war, arena and world boss are being designed.') },
      ],
    },
    {
      id: 'nutrition', title: 'Nutrition zone', icon: 'leaf', intro: 'Balanced plate, protein, and recipes with one Tata 1mg scoop. No XP.',
      subs: [
        { id: 'zones', title: 'Two zones', html: p('Thrive 360 opens on a home screen with two panels: the Level Up Zone (training and the game) and Nutrition. Swipe to turn them and tap the front one to enter. The button at the top of each zone switches to the other.') },
        { id: 'plate', title: 'Balanced plate', html: `${li(N.PLATE.map((x) => `<b>${x.name}</b> (${Math.round(x.share * 100)}%): ${x.role}.`))}${p(`${N.PLATE_EXTRAS} Based on ICMR-NIN's "My Plate for the Day".`)}` },
        { id: 'protein', title: 'How much protein', html: li([
          'Enter your weight and how active you are. The estimate uses ICMR-NIN\'s 0.83 g per kg body weight for healthy adults, and more for active people (about 1.1 g per kg) and people who train hard (about 1.5 g per kg).',
          'Today\'s protein: tap what you ate. If you are about 10 g or more short, the app asks "Sweet or savoury?" and shows recipes.',
          'Food first: dal, paneer, curd, eggs and sprouts. The scoop is for topping up.',
          'Not medical advice. With kidney problems, during pregnancy, or under 18, ask a doctor before using protein powder.',
        ]) },
        { id: 'recipes', title: 'Recipes', html: li([
          'Tick what is in your kitchen and pick sweet or savoury. Recipes you can make with what you have come first.',
          'Every recipe uses exactly one scoop of a Tata 1mg protein. The card lists the protein from each ingredient, the total, and the amount per serving.',
          'Choose your own Tata 1mg protein on the Proteins tab and recipes use it when it suits them.',
          'Taking a photo of your fridge to find ingredients is coming soon.',
        ]) },
        { id: 'xp', title: 'Rewards', html: p('Nutrition earns no XP: XP comes only from exercise. The Plate Slash mini-game pays a few coins for the Level Up Zone.') },
      ],
    },
    {
      id: 'slash', title: 'Plate Slash', icon: 'blade', intro: 'A quick food-slicing game. A few coins, no XP.',
      subs: [
        { id: 'play', title: 'How to play', html: li([
          'Swipe across the screen to slice the food that flies up. Healthy food scores points (eggs, paneer and dal score the most).',
          'Slicing junk food (doughnuts, fries, soda, sweets) costs a life. You have 3 lives and 60 seconds.',
          'The golden protein tub is a 50 point bonus. Slicing 3 or more in one swipe adds a combo bonus.',
        ]) },
        { id: 'coins', title: 'Coins', html: p(`1 coin for every ${SLASH.coinPer} points, up to ${SLASH.dailyCoins} coins a day. Coins go to the Level Up Zone for the shop. There is no XP from the game: training is still how you level up.`) },
      ],
    },
    {
      id: 'privacy', title: 'Privacy, reset and delete', icon: 'shield', intro: 'What is stored, and how to start again.',
      subs: [
        { id: 'privacy', title: 'Privacy', html: li([
          'Camera video is processed on your phone and never uploaded or saved.',
          'Game progress (class, coins, gear, quests) stays on your phone.',
          'The leaderboard shows your display name, colour, level and rank. Workout numbers go to the server only when the leaderboard is connected.',
        ]) },
        { id: 'reset', title: 'Reset all progress', html: p('Settings → Reset all progress erases your XP, level, history, coins, gear, quests and everything else, after two confirmations. Your name, colour and friend code stay. It cannot be undone.') },
        { id: 'delete', title: 'Delete my account', html: p('Settings → Delete my account removes your account from the server and erases everything on this phone, including your name.') },
      ],
    },
    {
      id: 'updates', title: 'App updates', icon: 'sync', intro: 'How new versions reach your phone.',
      subs: [
        { id: 'android', title: 'Android', html: li([
          'Most updates arrive by themselves: the app downloads them in the background and uses them the next time you open it.',
          'Bigger updates show an "Update available" message. Tap Update, then Update again on Android\'s screen. Your progress is kept.',
          'Never uninstall the app to update; your progress is saved on the phone.',
        ]) },
        { id: 'iphone', title: 'iPhone', html: p('The iPhone version always loads the newest version when you are online. If you still see an old version, close it fully and open it again.') },
      ],
    },
  ];
}
