// Nutrition zone (Health Plate): protein need, a quick protein check, and recipes from what is at home, each using
// exactly one scoop of a Tata 1mg protein. Earns no XP. Pure data and logic, no screen code.
//
// Protein figures: Tata 1mg products from their product pages (24 g per serving, Dec 2026; check the pack label).
// Foods: approximate values from common food tables (per 100 g or per piece), rounded. Shown as estimates.
// Protein need: ICMR-NIN 2020 RDA for healthy adults is 0.83 g per kg body weight a day; more for active people.

export const PRODUCTS = [
  { id: 'uc_choc', line: 'Ultra Clean Whey Protein', flavour: 'Hazelnut Chocolate', protein: 24, base: 'whey', taste: 'sweet', color: '#8b5a3c',
    url: 'https://www.1mg.com/otc/ultra-clean-whey-protein-powder-24g-protein-5.6g-bcaas-per-serve-1kg-pack-by-tata-1mg-hazelnut-chocolate-otc1106504',
    notes: 'Whey isolate and concentrate, probiotics. Contains milk.' },
  { id: 'uc_coffee', line: 'Ultra Clean Whey Protein', flavour: 'Cold Coffee', protein: 24, base: 'whey', taste: 'sweet', color: '#a0703f',
    url: 'https://www.1mg.com/otc/1143643', notes: 'Whey isolate and concentrate, probiotics. Contains milk.' },
  { id: 'uc_vanilla', line: 'Ultra Clean Whey Protein', flavour: 'Vanilla Bean', protein: 24, base: 'whey', taste: 'mild', color: '#e8d6a8',
    url: 'https://www.1mg.com/otc/ultra-clean-whey-protein-powder-24g-protein-5.6g-bcaas-per-serve-1kg-pack-by-tata-1mg-vanilla-bean-otc1106507',
    notes: 'The mildest flavour, so it also works in savoury food. Contains milk.' },
  { id: 'egg_choc', line: 'Egg White Protein', flavour: 'Chocolate', protein: 24, base: 'egg', taste: 'sweet', color: '#6b4a3a',
    url: 'https://www.1mg.com/otc/1161755', notes: 'Made from egg whites, no dairy. Not vegetarian.' },
  { id: 'egg_coffee', line: 'Egg White Protein', flavour: 'Cold Coffee', protein: 24, base: 'egg', taste: 'sweet', color: '#9c6b45',
    url: 'https://www.1mg.com/search/all?name=tata%201mg%20egg%20white%20protein', notes: 'Made from egg whites, no dairy. Not vegetarian.' },
  { id: 'plant_coffee', line: 'Plant Based Protein', flavour: 'Cold Coffee', protein: 24, base: 'plant', taste: 'sweet', color: '#6f8f4e',
    url: 'https://www.1mg.com/search/all?name=tata%201mg%20plant%20based%20protein', notes: 'Three plant protein sources. Vegan, no dairy.' },
];
export const productById = (id) => PRODUCTS.find((p) => p.id === id) || null;
export const productName = (p) => `Tata 1mg ${p.line} · ${p.flavour}`;
export const BASE_LABEL = { whey: 'Whey (milk)', egg: 'Egg white', plant: 'Plant, vegan' };

// unit: g, ml or pc (piece). per: protein per 100 g / 100 ml, or per piece.
export const GROUPS = [
  { id: 'dairy', name: 'Dairy and eggs' },
  { id: 'grain', name: 'Grains and flours' },
  { id: 'pulse', name: 'Dals, nuts and seeds' },
  { id: 'fruit', name: 'Fruits' },
  { id: 'veg', name: 'Vegetables' },
  { id: 'sweet', name: 'Sweet and fats' },
];
export const INGREDIENTS = [
  { id: 'milk', name: 'Milk', group: 'dairy', unit: 'ml', per: 3.2 },
  { id: 'curd', name: 'Curd', group: 'dairy', unit: 'g', per: 3.5 },
  { id: 'greek_yogurt', name: 'Greek yoghurt / hung curd', group: 'dairy', unit: 'g', per: 10 },
  { id: 'paneer', name: 'Paneer', group: 'dairy', unit: 'g', per: 18 },
  { id: 'egg', name: 'Eggs', group: 'dairy', unit: 'pc', per: 6 },
  { id: 'oats', name: 'Oats', group: 'grain', unit: 'g', per: 13.5 },
  { id: 'atta', name: 'Whole wheat flour', group: 'grain', unit: 'g', per: 12 },
  { id: 'besan', name: 'Gram flour (besan)', group: 'grain', unit: 'g', per: 22 },
  { id: 'suji', name: 'Semolina', group: 'grain', unit: 'g', per: 10.5 },
  { id: 'poha', name: 'Flattened rice (poha)', group: 'grain', unit: 'g', per: 6.6 },
  { id: 'ragi', name: 'Finger millet flour (ragi)', group: 'grain', unit: 'g', per: 7.3 },
  { id: 'peanuts', name: 'Peanuts', group: 'pulse', unit: 'g', per: 25 },
  { id: 'peanut_butter', name: 'Peanut butter', group: 'pulse', unit: 'g', per: 25 },
  { id: 'almonds', name: 'Almonds', group: 'pulse', unit: 'g', per: 21 },
  { id: 'moong_sprouts', name: 'Moong sprouts', group: 'pulse', unit: 'g', per: 7 },
  { id: 'makhana', name: 'Fox nuts (makhana)', group: 'pulse', unit: 'g', per: 9.7 },
  { id: 'chia', name: 'Chia seeds', group: 'pulse', unit: 'g', per: 17 },
  { id: 'banana', name: 'Banana', group: 'fruit', unit: 'pc', per: 1.3 },
  { id: 'dates', name: 'Dates', group: 'fruit', unit: 'g', per: 2.4 },
  { id: 'onion', name: 'Onion', group: 'veg', unit: 'g', per: 1.1 },
  { id: 'tomato', name: 'Tomato', group: 'veg', unit: 'g', per: 0.9 },
  { id: 'peas', name: 'Green peas', group: 'veg', unit: 'g', per: 5.4 },
  { id: 'cucumber', name: 'Cucumber', group: 'veg', unit: 'g', per: 0.7 },
  { id: 'carrot', name: 'Carrot', group: 'veg', unit: 'g', per: 0.9 },
  { id: 'honey', name: 'Honey', group: 'sweet', unit: 'g', per: 0.3 },
  { id: 'jaggery', name: 'Jaggery', group: 'sweet', unit: 'g', per: 0.4 },
  { id: 'cocoa', name: 'Cocoa powder', group: 'sweet', unit: 'g', per: 20 },
  { id: 'coconut_oil', name: 'Coconut oil', group: 'sweet', unit: 'g', per: 0 },
  { id: 'ghee', name: 'Ghee', group: 'sweet', unit: 'g', per: 0 },
];
export const ingredientById = (id) => INGREDIENTS.find((i) => i.id === id) || null;
// Always assumed to be at home.
export const PANTRY = 'salt, spices (turmeric, cumin, chaat masala, cardamom), lemon, water, ice and a little oil';

// Every recipe uses exactly one scoop of a Tata 1mg protein (fits: allowed products, first = suggested).
export const RECIPES = [
  // ---- sweet ----
  { id: 'laddoo', name: 'Protein Peanut Laddoo', taste: 'sweet', mins: 20, serves: 6, servingName: 'laddoo',
    fits: ['uc_choc', 'egg_choc', 'uc_vanilla'],
    items: [['oats', 60], ['peanut_butter', 40], ['dates', 60], ['honey', 10]],
    steps: ['Dry roast the oats for 3 to 4 minutes, let them cool and grind them coarse.', 'Chop the dates finely.', 'Mix oats, dates, peanut butter, honey and 1 scoop of protein into a soft dough.', 'Shape 6 laddoos and chill for 20 minutes.'] },
  { id: 'choco_bites', name: 'Protein Chocolate Bites', taste: 'sweet', mins: 40, serves: 8, servingName: 'piece',
    fits: ['uc_choc', 'egg_choc'],
    items: [['cocoa', 15], ['coconut_oil', 30], ['honey', 25], ['almonds', 20]],
    steps: ['Melt the coconut oil on low heat and switch off the gas.', 'Whisk in cocoa and honey, then let it cool for 2 minutes.', 'Stir in 1 scoop of protein and the chopped almonds.', 'Spread in a lined tray, freeze for 30 minutes and cut into 8 pieces.'] },
  { id: 'sweet_oats', name: 'Sweet Protein Oatmeal', taste: 'sweet', mins: 10, serves: 1, servingName: 'bowl',
    fits: ['uc_vanilla', 'uc_choc', 'egg_choc'],
    items: [['oats', 50], ['milk', 200], ['banana', 1]],
    steps: ['Cook the oats in milk for 4 to 5 minutes.', 'Switch off the gas and let it cool for 2 minutes (protein goes lumpy if it boils).', 'Stir in 1 scoop of protein.', 'Top with sliced banana.'] },
  { id: 'yogurt_bowl', name: 'Greek Yoghurt Protein Bowl', taste: 'sweet', mins: 5, serves: 1, servingName: 'bowl',
    fits: ['uc_vanilla', 'uc_choc'],
    items: [['greek_yogurt', 170], ['banana', 1], ['chia', 10]],
    steps: ['Whisk 1 scoop of protein into the yoghurt until smooth.', 'Top with sliced banana and chia seeds.'] },
  { id: 'cold_coffee', name: 'Protein Cold Coffee', taste: 'sweet', mins: 3, serves: 1, servingName: 'glass',
    fits: ['uc_coffee', 'egg_coffee', 'plant_coffee'],
    items: [['milk', 250]],
    steps: ['Blend cold milk, a few ice cubes and 1 scoop of protein for 30 seconds.', 'Pour and drink straight away.'] },
  { id: 'banana_lassi', name: 'Banana Protein Lassi', taste: 'sweet', mins: 5, serves: 1, servingName: 'glass',
    fits: ['uc_vanilla', 'uc_choc'],
    items: [['curd', 200], ['banana', 1]],
    steps: ['Blend curd, banana, a pinch of cardamom and 1 scoop of protein.', 'Add a little cold water if it is too thick.'] },
  { id: 'makhana_kheer', name: 'Protein Makhana Kheer', taste: 'sweet', mins: 20, serves: 2, servingName: 'bowl',
    fits: ['uc_vanilla'],
    items: [['makhana', 20], ['milk', 300], ['dates', 30], ['almonds', 10]],
    steps: ['Roast the makhana for 3 minutes and crush half of it.', 'Simmer makhana and chopped dates in milk for 10 minutes.', 'Let it cool until warm, then stir in 1 scoop of protein.', 'Top with chopped almonds.'] },
  { id: 'choco_pancakes', name: 'Choco Protein Pancakes', taste: 'sweet', mins: 15, serves: 2, servingName: 'plate',
    fits: ['egg_choc', 'uc_choc'],
    items: [['oats', 40], ['banana', 1], ['milk', 100]],
    steps: ['Blend oats, banana, milk and 1 scoop of protein into a batter. Rest it for 5 minutes.', 'Cook small pancakes in a non-stick pan on medium heat, 1 to 2 minutes a side.'] },
  { id: 'ragi_malt', name: 'Ragi Protein Malt', taste: 'sweet', mins: 10, serves: 1, servingName: 'glass',
    fits: ['uc_vanilla', 'uc_choc'],
    items: [['ragi', 20], ['milk', 200], ['jaggery', 10]],
    steps: ['Whisk the ragi flour into a little water with no lumps.', 'Add it to the milk and cook for 5 minutes, stirring. Add jaggery.', 'Let it cool until warm, then stir in 1 scoop of protein.'] },
  { id: 'vegan_coffee', name: 'Vegan Protein Coffee Smoothie', taste: 'sweet', mins: 3, serves: 1, servingName: 'glass',
    fits: ['plant_coffee'],
    items: [['banana', 1], ['peanut_butter', 15]],
    steps: ['Blend banana, peanut butter, 1 glass of cold water, ice and 1 scoop of protein.', 'No dairy at all.'] },
  // ---- savoury ----
  { id: 'masala_oats', name: 'Protein Masala Oats', taste: 'savoury', mins: 12, serves: 1, servingName: 'bowl',
    fits: ['uc_vanilla'],
    items: [['oats', 50], ['onion', 30], ['tomato', 30], ['peas', 30], ['curd', 50]],
    steps: ['Saute onion, tomato and peas with turmeric, cumin and salt for 3 minutes.', 'Add the oats and 1 cup of water and cook for 4 minutes.', 'Switch off the gas and let it cool for 2 minutes.', 'Whisk 1 scoop of protein into the curd and stir it in.'] },
  { id: 'besan_chilla', name: 'Paneer Besan Protein Chilla', taste: 'savoury', mins: 15, serves: 2, servingName: 'chilla',
    fits: ['uc_vanilla'],
    items: [['besan', 50], ['paneer', 50], ['onion', 30], ['tomato', 30]],
    steps: ['Whisk besan, 1 scoop of protein, spices and water into a smooth batter.', 'Add chopped onion and tomato.', 'Spread on a hot pan, add crumbled paneer, cook both sides.'] },
  { id: 'protein_paratha', name: 'Paneer Protein Paratha', taste: 'savoury', mins: 25, serves: 2, servingName: 'paratha',
    fits: ['uc_vanilla'],
    items: [['atta', 80], ['paneer', 60], ['ghee', 5]],
    steps: ['Knead atta, 1 scoop of protein, salt and water into a soft dough.', 'Mix crumbled paneer with spices for the filling.', 'Stuff, roll and cook in a pan with a little ghee.'] },
  { id: 'sprouts_chaat', name: 'Sprouts Chaat with Protein Curd', taste: 'savoury', mins: 10, serves: 1, servingName: 'bowl',
    fits: ['uc_vanilla'],
    items: [['moong_sprouts', 100], ['onion', 30], ['tomato', 30], ['cucumber', 30], ['curd', 60]],
    steps: ['Mix sprouts and chopped vegetables with lemon and chaat masala.', 'Whisk 1 scoop of protein into the curd and pour it over as a dressing.'] },
  { id: 'protein_upma', name: 'Vegetable Protein Upma', taste: 'savoury', mins: 20, serves: 1, servingName: 'plate',
    fits: ['uc_vanilla'],
    items: [['suji', 50], ['peas', 30], ['carrot', 30], ['onion', 30], ['peanuts', 15]],
    steps: ['Roast the suji until it smells nutty, then keep it aside.', 'Fry the peanuts with cumin seeds, saute the vegetables, add 1 cup of water.', 'Add suji and cook, stirring, for 3 minutes.', 'Switch off the gas, cool for 2 minutes, then stir in 1 scoop of protein mixed with a splash of water.'] },
  { id: 'poha_dahi', name: 'Poha with Protein Curd', taste: 'savoury', mins: 15, serves: 1, servingName: 'plate',
    fits: ['uc_vanilla'],
    items: [['poha', 60], ['peanuts', 15], ['onion', 30], ['peas', 30], ['curd', 100]],
    steps: ['Rinse the poha and drain it.', 'Fry the peanuts, onion, peas and turmeric, then add the poha and cook for 3 minutes.', 'Serve with curd whisked with 1 scoop of protein and roasted cumin.'] },
];
export const recipeById = (id) => RECIPES.find((r) => r.id === id) || null;

const round1 = (x) => Math.round(x * 10) / 10;

export function itemProtein(ingId, qty) {
  const ing = ingredientById(ingId);
  if (!ing) return 0;
  return ing.unit === 'pc' ? ing.per * qty : (ing.per * qty) / 100;
}

export function qtyLabel(ingId, qty) {
  const ing = ingredientById(ingId);
  if (!ing) return String(qty);
  if (ing.unit === 'pc') return qty === 1 ? '1' : String(qty);
  return `${qty} ${ing.unit}`;
}

// The product a recipe uses: the player's own protein if it suits the recipe, otherwise the recipe's first choice.
export function productFor(recipe, preferredId) {
  if (preferredId && recipe.fits.includes(preferredId)) return productById(preferredId);
  return productById(recipe.fits[0]);
}

// Protein line by line, as on the recipe card: the scoop first, then every ingredient, then the totals.
export function recipeTotals(recipe, productId) {
  const product = productById(productId) || productById(recipe.fits[0]);
  const lines = [{ kind: 'scoop', name: `1 scoop ${productName(product)}`, qty: '1 scoop', protein: product.protein }];
  for (const [id, qty] of recipe.items) {
    const ing = ingredientById(id);
    lines.push({ kind: 'item', id, name: ing.name, qty: qtyLabel(id, qty), protein: round1(itemProtein(id, qty)) });
  }
  const total = round1(lines.reduce((s, l) => s + l.protein, 0));
  // The scoop plus the biggest protein ingredient, the way the Health Plate brief shows it.
  const main = lines.slice(1).reduce((b, l) => (l.protein > (b ? b.protein : 0) ? l : b), null);
  const subtotal = main ? round1(product.protein + main.protein) : product.protein;
  return { product, lines, main, subtotal, total, perServing: round1(total / recipe.serves) };
}

// Recipes for what is at home: ones with everything first, then ones missing one or two things.
export function matchRecipes(have, taste) {
  const set = new Set(have || []);
  return RECIPES
    .filter((r) => !taste || r.taste === taste)
    .map((r) => {
      const missing = r.items.map(([id]) => id).filter((id) => !set.has(id) && ingredientById(id).per > 0 && id !== 'ghee');
      return { recipe: r, missing };
    })
    .sort((a, b) => a.missing.length - b.missing.length || b.recipe.items.length - a.recipe.items.length);
}

// ---------- how much protein ----------
export const ACTIVITY = [
  { id: 'light', label: 'Not very active', detail: 'Desk job, light walking', factor: 0.83, range: [0.8, 0.9] },
  { id: 'active', label: 'Exercise 3 to 5 days a week', detail: 'Workouts or sports most weeks', factor: 1.1, range: [1.0, 1.2] },
  { id: 'training', label: 'Training most days', detail: 'Strength training most days', factor: 1.5, range: [1.4, 1.6] },
];

export function proteinNeed(weightKg, activityId) {
  const w = Number(weightKg);
  if (!(w >= 25 && w <= 250)) return null;
  const a = ACTIVITY.find((x) => x.id === activityId) || ACTIVITY[0];
  return { grams: Math.round(w * a.factor), low: Math.round(w * a.range[0]), high: Math.round(w * a.range[1]), activity: a };
}

// Quick protein check: common portions (approximate).
export const QUICK_FOODS = [
  { id: 'dal', name: 'Dal (lentils)', portion: '1 bowl', protein: 7 },
  { id: 'roti', name: 'Roti', portion: '1 roti', protein: 3 },
  { id: 'rice', name: 'Rice', portion: '1 plate', protein: 4 },
  { id: 'paneer', name: 'Paneer', portion: '100 g', protein: 18 },
  { id: 'egg', name: 'Egg', portion: '1 egg', protein: 6 },
  { id: 'milk', name: 'Milk', portion: '1 glass', protein: 6 },
  { id: 'curd', name: 'Curd', portion: '1 bowl', protein: 5 },
  { id: 'rajma', name: 'Kidney beans / chickpeas', portion: '1 bowl', protein: 8 },
  { id: 'soya', name: 'Soya chunks', portion: '1 bowl', protein: 13 },
  { id: 'sprouts', name: 'Sprouts', portion: '1 bowl', protein: 7 },
  { id: 'peanuts', name: 'Peanuts', portion: '1 handful', protein: 7 },
  { id: 'chicken', name: 'Chicken', portion: '100 g', protein: 27 },
  { id: 'fish', name: 'Fish', portion: '100 g', protein: 22 },
  { id: 'scoop', name: 'Tata 1mg protein', portion: '1 scoop', protein: 24 },
];

// A log entry is a quick food ({ id, n }) or a recipe the player made ({ id: 'recipe:<id>', n, g }).
export function dayProtein(log) {
  const total = (log || []).reduce((s, e) => {
    const f = QUICK_FOODS.find((x) => x.id === e.id);
    return s + (f ? f.protein : Number(e.g) || 0) * (e.n || 0);
  }, 0);
  return Math.round(total * 10) / 10;
}

export function addToLog(log, id, delta, g = null) {
  const list = Array.isArray(log) ? log : [];
  let e = list.find((x) => x.id === id);
  if (!e && delta > 0) { e = { id, n: 0 }; if (g != null) e.g = g; list.push(e); }
  if (e) e.n = Math.max(0, Math.min(20, e.n + delta));
  return list.filter((x) => x.n > 0);
}

// ---------- the balanced plate (ICMR-NIN "My Plate for the Day", in simple words) ----------
export const PLATE = [
  { id: 'veg', name: 'Vegetables and fruits', share: 0.5, color: '#34d399', role: 'Fibre, vitamins, minerals',
    text: 'Half the plate. Fibre keeps you full and helps digestion; vitamins and minerals keep the body running.' },
  { id: 'grain', name: 'Grains (roti, rice, millets)', share: 0.25, color: '#f59e0b', role: 'Carbs: energy',
    text: 'A quarter of the plate. Carbs are the body\'s fuel. Whole grains and millets (ragi, bajra, jowar) give energy for longer.' },
  { id: 'protein', name: 'Pulses, paneer, eggs, meat', share: 0.2, color: '#22d3ee', role: 'Protein: muscles',
    text: 'Protein repairs and builds muscle. Have some at every meal: dal, beans, paneer, curd, eggs, chicken or fish.' },
  { id: 'fat', name: 'Nuts, seeds, a little oil', share: 0.05, color: '#a78bfa', role: 'Healthy fats',
    text: 'A few nuts and seeds, and a little oil or ghee for cooking. Fats are needed for hormones and for vitamins A, D, E and K.' },
];
export const PLATE_EXTRAS = 'Add a glass of milk or a bowl of curd, and drink water through the day.';

// Saved choices (state.nutrition). No XP, nothing here touches the game.
export function defaultNutrition() {
  return { weight: null, activity: 'light', myProtein: null, have: [], taste: null, log: {} };
}

export function normaliseNutrition(raw) {
  const base = defaultNutrition();
  const n = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  n.have = Array.isArray(n.have) ? n.have.filter((id) => ingredientById(id)) : [];
  if (n.myProtein && !productById(n.myProtein)) n.myProtein = null;
  if (!ACTIVITY.some((a) => a.id === n.activity)) n.activity = 'light';
  if (!n.log || typeof n.log !== 'object') n.log = {};
  // keep the last 14 days of the protein check
  const days = Object.keys(n.log).sort();
  for (const d of days.slice(0, Math.max(0, days.length - 14))) delete n.log[d];
  return n;
}
