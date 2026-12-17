// Nutrition zone (Health Plate): protein need, a quick protein check, and recipes from what is at home, each using
// exactly one scoop of a Tata 1mg protein. Earns no XP. Pure data and logic, no screen code.
//
// Protein figures: Tata 1mg and Tata GoFit products from their Tata 1mg product pages (Dec 2026; check the pack label).
// Foods: approximate values from common food tables (per 100 g or per piece), rounded. Shown as estimates.
// Protein need: ICMR-NIN 2020 RDA for healthy adults is 0.83 g per kg body weight a day; more for active people.

export const PRODUCTS = [
  { id: 'uc_choc', brand: 'Tata 1mg', line: 'Ultra Clean Whey Protein', flavour: 'Hazelnut Chocolate', kind: 'chocolate', protein: 24, serve: null, base: 'whey', color: '#8b5a3c',
    url: 'https://www.1mg.com/otc/ultra-clean-whey-protein-powder-24g-protein-5.6g-bcaas-per-serve-1kg-pack-by-tata-1mg-hazelnut-chocolate-otc1106504',
    notes: 'Whey isolate and concentrate, probiotics. Contains milk.' },
  { id: 'uc_coffee', brand: 'Tata 1mg', line: 'Ultra Clean Whey Protein', flavour: 'Cold Coffee', kind: 'coffee', protein: 24, serve: null, base: 'whey', color: '#a0703f',
    url: 'https://www.1mg.com/otc/1143643', notes: 'Whey isolate and concentrate, digestive enzymes. Contains milk.' },
  { id: 'uc_vanilla', brand: 'Tata 1mg', line: 'Ultra Clean Whey Protein', flavour: 'Vanilla Bean', kind: 'vanilla', protein: 24, serve: null, base: 'whey', color: '#e8d6a8',
    url: 'https://www.1mg.com/otc/ultra-clean-whey-protein-powder-24g-protein-5.6g-bcaas-per-serve-1kg-pack-by-tata-1mg-vanilla-bean-otc1106507',
    notes: 'The mildest flavour, so it also works in savoury food. Contains milk.' },
  { id: 'egg_choc', brand: 'Tata 1mg', line: 'Egg White Protein', flavour: 'Chocolate', kind: 'chocolate', protein: 24, serve: null, base: 'egg', color: '#6b4a3a',
    url: 'https://www.1mg.com/otc/1161755', notes: 'Made from egg whites, no dairy. Not vegetarian.' },
  { id: 'egg_coffee', brand: 'Tata 1mg', line: 'Egg White Protein', flavour: 'Cold Coffee', kind: 'coffee', protein: 24, serve: null, base: 'egg', color: '#9c6b45',
    url: 'https://www.1mg.com/search/all?name=tata%201mg%20egg%20white%20protein', notes: 'Made from egg whites, no dairy. Not vegetarian.' },
  { id: 'plant_coffee', brand: 'Tata 1mg', line: 'Plant Based Protein', flavour: 'Cold Coffee', kind: 'coffee', protein: 24, serve: null, base: 'plant', color: '#6f8f4e',
    url: 'https://www.1mg.com/search/all?name=tata%201mg%20plant%20based%20protein', notes: 'Three plant protein sources. Vegan, no dairy.' },
  { id: 'pp_vanilla', brand: 'Tata 1mg', line: 'Protein+ Nutrition Formula', flavour: 'Vanilla', kind: 'vanilla', protein: 12.6, serve: 30, base: 'milk_soy', color: '#f0e2c0',
    url: 'https://www.1mg.com/otc/tata-1mg-protein-nutrition-formula-powder-powder-vanilla-otc820480',
    notes: 'Everyday protein with vitamins and minerals. Milk and soya protein.' },
  { id: 'pp_choc', brand: 'Tata 1mg', line: 'Protein+ Nutrition Formula', flavour: 'Chocolate', kind: 'chocolate', protein: 12.6, serve: 30, base: 'milk_soy', color: '#7a5038',
    url: 'https://www.1mg.com/otc/tata-1mg-protein-nutrition-formula-powder-powder-chocolate-otc820481',
    notes: 'Everyday protein with vitamins and minerals. Milk and soya protein.' },
  { id: 'gofit_straw', brand: 'Tata GoFit', line: 'Plant Protein', flavour: 'Smooth Strawberry', kind: 'strawberry', protein: 23, serve: 32, base: 'plant', color: '#e8748a',
    url: 'https://www.1mg.com/otc/tata-smooth-strawberry-gofit-plant-protein-powder-otc962913', notes: 'Pea and brown rice protein. Vegan, no soy or lactose.' },
  { id: 'gofit_mocha', brand: 'Tata GoFit', line: 'Plant Protein', flavour: 'Creamy Cafe Mocha', kind: 'coffee', protein: 23, serve: 32, base: 'plant', color: '#8a5f45',
    url: 'https://www.1mg.com/otc/tata-creamy-cafe-mocha-gofit-plant-protein-powder-otc962917', notes: 'Pea and brown rice protein. Vegan, no soy or lactose.' },
  { id: 'gofit_women_choc', brand: 'Tata GoFit', line: 'Plant Protein for Women', flavour: 'Rich Chocolate', kind: 'chocolate', protein: 18, serve: 25, base: 'plant', color: '#5e3b2c',
    url: 'https://www.1mg.com/otc/tata-go-fit-plant-protein-for-women-gut-friendly-probiotics-rich-chocolate-otc777832', notes: 'Pea and brown rice protein with probiotics. Vegan.' },
];
export const productById = (id) => PRODUCTS.find((p) => p.id === id) || null;
export const productName = (p) => `${p.brand} ${p.line} · ${p.flavour}`;
export const productShort = (p) => `${p.brand} ${p.line} (${p.flavour})`;
export const BASE_LABEL = { whey: 'Whey (milk)', egg: 'Egg white', plant: 'Plant, vegan', milk_soy: 'Milk and soya' };
export const KIND_LABEL = { chocolate: 'chocolate', coffee: 'coffee', vanilla: 'vanilla', strawberry: 'strawberry' };

// unit: g, ml or pc (piece). per: protein per 100 g / 100 ml, or per piece. Approximate values from common food tables.
export const GROUPS = [
  { id: 'dairy', name: 'Dairy' },
  { id: 'eggmeat', name: 'Eggs, chicken and fish' },
  { id: 'pulse', name: 'Dals, beans and soya' },
  { id: 'grain', name: 'Grains and flours' },
  { id: 'nut', name: 'Nuts and seeds' },
  { id: 'fruit', name: 'Fruits' },
  { id: 'veg', name: 'Vegetables' },
  { id: 'sweet', name: 'Sweeteners and fats' },
];
export const INGREDIENTS = [
  { id: 'milk', name: 'Milk', group: 'dairy', unit: 'ml', per: 3.2 },
  { id: 'curd', name: 'Curd', group: 'dairy', unit: 'g', per: 3.5 },
  { id: 'greek_yogurt', name: 'Greek yoghurt / hung curd', group: 'dairy', unit: 'g', per: 10 },
  { id: 'paneer', name: 'Paneer', group: 'dairy', unit: 'g', per: 18 },
  { id: 'buttermilk', name: 'Buttermilk', group: 'dairy', unit: 'ml', per: 1.5 },
  { id: 'cheese', name: 'Cheese slice', group: 'dairy', unit: 'pc', per: 4 },
  { id: 'butter', name: 'Butter', group: 'dairy', unit: 'g', per: 0.9 },
  { id: 'egg', name: 'Whole eggs (with yolk)', group: 'eggmeat', unit: 'pc', per: 6 },
  { id: 'egg_white', name: 'Egg whites (no yolk)', group: 'eggmeat', unit: 'pc', per: 3.6 },
  { id: 'chicken', name: 'Chicken breast', group: 'eggmeat', unit: 'g', per: 23 },
  { id: 'fish', name: 'Fish', group: 'eggmeat', unit: 'g', per: 20 },
  { id: 'moong_dal', name: 'Moong dal', group: 'pulse', unit: 'g', per: 24 },
  { id: 'masoor_dal', name: 'Masoor dal', group: 'pulse', unit: 'g', per: 24 },
  { id: 'chickpeas', name: 'Boiled chickpeas (chana)', group: 'pulse', unit: 'g', per: 9 },
  { id: 'rajma', name: 'Boiled rajma', group: 'pulse', unit: 'g', per: 8.7 },
  { id: 'roasted_chana', name: 'Roasted chana', group: 'pulse', unit: 'g', per: 20 },
  { id: 'moong_sprouts', name: 'Moong sprouts', group: 'pulse', unit: 'g', per: 7 },
  { id: 'soya', name: 'Soya chunks', group: 'pulse', unit: 'g', per: 52 },
  { id: 'tofu', name: 'Tofu', group: 'pulse', unit: 'g', per: 12 },
  { id: 'oats', name: 'Oats', group: 'grain', unit: 'g', per: 13.5 },
  { id: 'atta', name: 'Whole wheat flour', group: 'grain', unit: 'g', per: 12 },
  { id: 'besan', name: 'Gram flour (besan)', group: 'grain', unit: 'g', per: 22 },
  { id: 'suji', name: 'Semolina (suji)', group: 'grain', unit: 'g', per: 10.5 },
  { id: 'poha', name: 'Flattened rice (poha)', group: 'grain', unit: 'g', per: 6.6 },
  { id: 'ragi', name: 'Ragi flour', group: 'grain', unit: 'g', per: 7.3 },
  { id: 'rice', name: 'Cooked rice', group: 'grain', unit: 'g', per: 2.7 },
  { id: 'bread', name: 'Whole wheat bread', group: 'grain', unit: 'pc', per: 3.5 },
  { id: 'dalia', name: 'Broken wheat (dalia)', group: 'grain', unit: 'g', per: 12 },
  { id: 'jowar', name: 'Jowar flour', group: 'grain', unit: 'g', per: 10 },
  { id: 'vermicelli', name: 'Vermicelli (seviyan)', group: 'grain', unit: 'g', per: 11 },
  { id: 'muesli', name: 'Muesli', group: 'grain', unit: 'g', per: 10 },
  { id: 'peanuts', name: 'Peanuts', group: 'nut', unit: 'g', per: 25 },
  { id: 'peanut_butter', name: 'Peanut butter', group: 'nut', unit: 'g', per: 25 },
  { id: 'almonds', name: 'Almonds', group: 'nut', unit: 'g', per: 21 },
  { id: 'walnuts', name: 'Walnuts', group: 'nut', unit: 'g', per: 15 },
  { id: 'cashews', name: 'Cashews', group: 'nut', unit: 'g', per: 18 },
  { id: 'makhana', name: 'Fox nuts (makhana)', group: 'nut', unit: 'g', per: 9.7 },
  { id: 'chia', name: 'Chia seeds', group: 'nut', unit: 'g', per: 17 },
  { id: 'flax', name: 'Flax seeds', group: 'nut', unit: 'g', per: 18 },
  { id: 'pumpkin_seeds', name: 'Pumpkin seeds', group: 'nut', unit: 'g', per: 30 },
  { id: 'sesame', name: 'Sesame (til)', group: 'nut', unit: 'g', per: 18 },
  { id: 'banana', name: 'Banana', group: 'fruit', unit: 'pc', per: 1.3 },
  { id: 'dates', name: 'Dates', group: 'fruit', unit: 'g', per: 2.4 },
  { id: 'apple', name: 'Apple', group: 'fruit', unit: 'pc', per: 0.5 },
  { id: 'mango', name: 'Mango', group: 'fruit', unit: 'g', per: 0.8 },
  { id: 'strawberry', name: 'Strawberries', group: 'fruit', unit: 'g', per: 0.7 },
  { id: 'papaya', name: 'Papaya', group: 'fruit', unit: 'g', per: 0.5 },
  { id: 'pomegranate', name: 'Pomegranate', group: 'fruit', unit: 'g', per: 1.7 },
  { id: 'raisins', name: 'Raisins', group: 'fruit', unit: 'g', per: 3 },
  { id: 'onion', name: 'Onion', group: 'veg', unit: 'g', per: 1.1 },
  { id: 'tomato', name: 'Tomato', group: 'veg', unit: 'g', per: 0.9 },
  { id: 'peas', name: 'Green peas', group: 'veg', unit: 'g', per: 5.4 },
  { id: 'cucumber', name: 'Cucumber', group: 'veg', unit: 'g', per: 0.7 },
  { id: 'carrot', name: 'Carrot', group: 'veg', unit: 'g', per: 0.9 },
  { id: 'spinach', name: 'Spinach', group: 'veg', unit: 'g', per: 2.9 },
  { id: 'capsicum', name: 'Capsicum', group: 'veg', unit: 'g', per: 1 },
  { id: 'mushroom', name: 'Mushroom', group: 'veg', unit: 'g', per: 3.1 },
  { id: 'corn', name: 'Sweet corn', group: 'veg', unit: 'g', per: 3.3 },
  { id: 'beetroot', name: 'Beetroot', group: 'veg', unit: 'g', per: 1.6 },
  { id: 'cabbage', name: 'Cabbage', group: 'veg', unit: 'g', per: 1.3 },
  { id: 'potato', name: 'Potato', group: 'veg', unit: 'g', per: 2 },
  { id: 'sweet_potato', name: 'Sweet potato', group: 'veg', unit: 'g', per: 1.6 },
  { id: 'honey', name: 'Honey', group: 'sweet', unit: 'g', per: 0.3 },
  { id: 'jaggery', name: 'Jaggery', group: 'sweet', unit: 'g', per: 0.4 },
  { id: 'cocoa', name: 'Cocoa powder', group: 'sweet', unit: 'g', per: 20 },
  { id: 'dark_chocolate', name: 'Dark chocolate', group: 'sweet', unit: 'g', per: 7.8 },
  { id: 'coconut', name: 'Desiccated coconut', group: 'sweet', unit: 'g', per: 7 },
  { id: 'coconut_oil', name: 'Coconut oil', group: 'sweet', unit: 'g', per: 0 },
  { id: 'ghee', name: 'Ghee', group: 'sweet', unit: 'g', per: 0 },
];
export const ingredientById = (id) => INGREDIENTS.find((i) => i.id === id) || null;
// Always assumed to be at home, so never counted as missing.
export const PANTRY = 'salt, spices (turmeric, cumin, chaat masala, garam masala, cardamom), ginger, garlic, green chilli, mint, coriander, lemon, baking soda, water, ice and a little oil';
const ASSUMED = new Set(['ghee']);

// Every recipe uses exactly one scoop (one serving) of a Tata 1mg protein. suits: protein flavours that work in it,
// best first; pick: the suggested product when the player has not chosen their own.
const R = (id, name, taste, mins, serves, servingName, suits, pick, items, steps, note) => ({ id, name, taste, mins, serves, servingName, suits, pick, items, steps, note: note || '' });
const SWEETS = ['chocolate', 'vanilla', 'coffee', 'strawberry'];
export const RECIPES = [
  // ---- sweet (15) ----
  R('laddoo', 'Protein Peanut Laddoo', 'sweet', 20, 6, 'laddoo', ['chocolate', 'vanilla', 'coffee'], 'uc_choc',
    [['oats', 60], ['peanut_butter', 40], ['dates', 60], ['honey', 10]],
    ['Dry roast the oats for 3 to 4 minutes, let them cool and grind them coarse.', 'Chop the dates finely.', 'Mix oats, dates, peanut butter, honey and 1 scoop of protein into a soft dough.', 'Shape 6 laddoos and chill for 20 minutes.']),
  R('choco_bites', 'Protein Chocolate Bites', 'sweet', 40, 8, 'piece', ['chocolate', 'coffee'], 'uc_choc',
    [['cocoa', 15], ['coconut_oil', 30], ['honey', 25], ['almonds', 20]],
    ['Melt the coconut oil on low heat and switch off the gas.', 'Whisk in cocoa and honey, then let it cool for 2 minutes.', 'Stir in 1 scoop of protein and the chopped almonds.', 'Spread in a lined tray, freeze for 30 minutes and cut into 8 pieces.']),
  R('sweet_oats', 'Sweet Protein Oatmeal', 'sweet', 10, 1, 'bowl', ['vanilla', 'chocolate', 'strawberry', 'coffee'], 'uc_vanilla',
    [['oats', 50], ['milk', 200], ['banana', 1]],
    ['Cook the oats in milk for 4 to 5 minutes.', 'Switch off the gas and let it cool for 2 minutes (protein goes lumpy if it boils).', 'Stir in 1 scoop of protein.', 'Top with sliced banana.']),
  R('yogurt_bowl', 'Greek Yoghurt Protein Bowl', 'sweet', 5, 1, 'bowl', ['vanilla', 'strawberry', 'chocolate'], 'uc_vanilla',
    [['greek_yogurt', 170], ['banana', 1], ['chia', 10]],
    ['Whisk 1 scoop of protein into the yoghurt until smooth.', 'Top with sliced banana and chia seeds.']),
  R('cold_coffee', 'Protein Cold Coffee', 'sweet', 3, 1, 'glass', ['coffee', 'chocolate', 'vanilla'], 'uc_coffee',
    [['milk', 250]],
    ['Blend cold milk, a few ice cubes and 1 scoop of protein for 30 seconds.', 'Pour and drink straight away.']),
  R('banana_lassi', 'Banana Protein Lassi', 'sweet', 5, 1, 'glass', ['vanilla', 'strawberry'], 'uc_vanilla',
    [['curd', 200], ['banana', 1]],
    ['Blend curd, banana, a pinch of cardamom and 1 scoop of protein.', 'Add a little cold water if it is too thick.']),
  R('makhana_kheer', 'Protein Makhana Kheer', 'sweet', 20, 2, 'bowl', ['vanilla'], 'uc_vanilla',
    [['makhana', 20], ['milk', 300], ['dates', 30], ['almonds', 10]],
    ['Roast the makhana for 3 minutes and crush half of it.', 'Simmer makhana and chopped dates in milk for 10 minutes.', 'Let it cool until warm, then stir in 1 scoop of protein.', 'Top with chopped almonds.']),
  R('choco_pancakes', 'Choco Protein Pancakes', 'sweet', 15, 2, 'plate', ['chocolate', 'vanilla', 'coffee'], 'egg_choc',
    [['oats', 40], ['banana', 1], ['milk', 100]],
    ['Blend oats, banana, milk and 1 scoop of protein into a batter. Rest it for 5 minutes.', 'Cook small pancakes in a non-stick pan on medium heat, 1 to 2 minutes a side.']),
  R('ragi_malt', 'Ragi Protein Malt', 'sweet', 10, 1, 'glass', ['vanilla', 'chocolate'], 'uc_vanilla',
    [['ragi', 20], ['milk', 200], ['jaggery', 10]],
    ['Whisk the ragi flour into a little water with no lumps.', 'Add it to the milk and cook for 5 minutes, stirring. Add jaggery.', 'Let it cool until warm, then stir in 1 scoop of protein.']),
  R('vegan_coffee', 'Peanut Butter Coffee Smoothie', 'sweet', 3, 1, 'glass', ['coffee', 'chocolate'], 'plant_coffee',
    [['banana', 1], ['peanut_butter', 15]],
    ['Blend banana, peanut butter, 1 glass of cold water, ice and 1 scoop of protein.'], 'Fully dairy-free when you use a plant protein.'),
  R('overnight_oats', 'Overnight Protein Oats', 'sweet', 5, 1, 'jar', ['vanilla', 'chocolate', 'strawberry', 'coffee'], 'uc_vanilla',
    [['oats', 50], ['milk', 150], ['chia', 10], ['apple', 1]],
    ['Mix oats, milk, chia seeds and 1 scoop of protein in a jar.', 'Close it and keep it in the fridge overnight (at least 6 hours).', 'Top with chopped apple in the morning.'], 'Needs a night in the fridge.'),
  R('strawberry_smoothie', 'Strawberry Protein Smoothie', 'sweet', 5, 1, 'glass', ['strawberry', 'vanilla'], 'gofit_straw',
    [['strawberry', 100], ['banana', 1], ['curd', 100]],
    ['Blend strawberries, banana, curd, a few ice cubes and 1 scoop of protein until smooth.']),
  R('mango_shake', 'Mango Protein Shake', 'sweet', 5, 1, 'glass', ['vanilla', 'strawberry'], 'uc_vanilla',
    [['mango', 150], ['milk', 200]],
    ['Blend chopped mango with cold milk and 1 scoop of protein.', 'Add a few ice cubes and blend for 10 more seconds.']),
  R('protein_sheera', 'Protein Suji Sheera', 'sweet', 15, 2, 'bowl', ['vanilla'], 'uc_vanilla',
    [['suji', 40], ['ghee', 10], ['jaggery', 20], ['milk', 200], ['almonds', 10]],
    ['Roast the suji in ghee on low heat until golden, about 5 minutes.', 'Add warm milk and jaggery and stir until thick, 3 to 4 minutes.', 'Switch off the gas, cool for 3 minutes, then stir in 1 scoop of protein mixed with 2 spoons of milk.', 'Top with chopped almonds.']),
  R('pb_toast', 'Peanut Butter Protein Toast', 'sweet', 5, 1, 'plate', ['chocolate', 'vanilla', 'coffee'], 'uc_choc',
    [['bread', 2], ['peanut_butter', 30], ['banana', 1]],
    ['Mix peanut butter, 1 scoop of protein and 1 to 2 spoons of milk or water into a smooth spread.', 'Toast the bread, spread it on and top with banana slices.']),
  // ---- savoury (15): a mild vanilla protein blends in ----
  R('masala_oats', 'Protein Masala Oats', 'savoury', 12, 1, 'bowl', ['vanilla'], 'uc_vanilla',
    [['oats', 50], ['onion', 30], ['tomato', 30], ['peas', 30], ['curd', 50]],
    ['Saute onion, tomato and peas with turmeric, cumin and salt for 3 minutes.', 'Add the oats and 1 cup of water and cook for 4 minutes.', 'Switch off the gas and let it cool for 2 minutes.', 'Whisk 1 scoop of protein into the curd and stir it in.']),
  R('besan_chilla', 'Paneer Besan Protein Chilla', 'savoury', 15, 2, 'chilla', ['vanilla'], 'uc_vanilla',
    [['besan', 50], ['paneer', 50], ['onion', 30], ['tomato', 30]],
    ['Whisk besan, 1 scoop of protein, spices and water into a smooth batter.', 'Add chopped onion and tomato.', 'Spread on a hot pan, add crumbled paneer, cook both sides.']),
  R('protein_paratha', 'Paneer Protein Paratha', 'savoury', 25, 2, 'paratha', ['vanilla'], 'uc_vanilla',
    [['atta', 80], ['paneer', 60], ['ghee', 5]],
    ['Knead atta, 1 scoop of protein, salt and water into a soft dough.', 'Mix crumbled paneer with spices for the filling.', 'Stuff, roll and cook in a pan with a little ghee.']),
  R('sprouts_chaat', 'Sprouts Chaat with Protein Curd', 'savoury', 10, 1, 'bowl', ['vanilla'], 'uc_vanilla',
    [['moong_sprouts', 100], ['onion', 30], ['tomato', 30], ['cucumber', 30], ['curd', 60]],
    ['Mix sprouts and chopped vegetables with lemon and chaat masala.', 'Whisk 1 scoop of protein into the curd and pour it over as a dressing.']),
  R('protein_upma', 'Vegetable Protein Upma', 'savoury', 20, 1, 'plate', ['vanilla'], 'uc_vanilla',
    [['suji', 50], ['peas', 30], ['carrot', 30], ['onion', 30], ['peanuts', 15]],
    ['Roast the suji until it smells nutty, then keep it aside.', 'Fry the peanuts with cumin seeds, saute the vegetables, add 1 cup of water.', 'Add suji and cook, stirring, for 3 minutes.', 'Switch off the gas, cool for 2 minutes, then stir in 1 scoop of protein mixed with a splash of water.']),
  R('poha_dahi', 'Poha with Protein Curd', 'savoury', 15, 1, 'plate', ['vanilla'], 'uc_vanilla',
    [['poha', 60], ['peanuts', 15], ['onion', 30], ['peas', 30], ['curd', 100]],
    ['Rinse the poha and drain it.', 'Fry the peanuts, onion, peas and turmeric, then add the poha and cook for 3 minutes.', 'Serve with curd whisked with 1 scoop of protein and roasted cumin.']),
  R('egg_bhurji', 'Egg White Bhurji with Protein Raita', 'savoury', 12, 1, 'plate', ['vanilla'], 'uc_vanilla',
    [['egg_white', 4], ['onion', 30], ['tomato', 30], ['capsicum', 30], ['curd', 100]],
    ['Scramble the egg whites with onion, tomato, capsicum, turmeric and salt for 4 minutes.', 'Whisk 1 scoop of protein into the curd with roasted cumin and salt for a raita.', 'Serve the bhurji with the raita.'], 'Not vegetarian (eggs).'),
  R('masala_omelette', 'Masala Omelette with Protein Dip', 'savoury', 12, 1, 'plate', ['vanilla'], 'uc_vanilla',
    [['egg', 2], ['onion', 30], ['tomato', 30], ['spinach', 30], ['greek_yogurt', 80]],
    ['Whisk the eggs with chopped onion, tomato, spinach, salt and pepper.', 'Cook in a hot pan, about 2 minutes a side.', 'Mix 1 scoop of protein into the hung curd with garlic, herbs and salt as a dip.'], 'Not vegetarian (eggs).'),
  R('chicken_wrap', 'Chicken Wrap with Protein Mint Dip', 'savoury', 25, 2, 'wrap', ['vanilla'], 'uc_vanilla',
    [['chicken', 100], ['atta', 60], ['onion', 30], ['cucumber', 40], ['curd', 80]],
    ['Cook bite-size chicken with spices in a little oil until done, 8 to 10 minutes.', 'Make 2 rotis from the atta.', 'Whisk 1 scoop of protein into the curd with mint and salt.', 'Fill the rotis with chicken, onion, cucumber and the dip.'], 'Not vegetarian (chicken).'),
  R('paneer_tikka', 'Paneer Tikka with Protein Marinade', 'savoury', 30, 2, 'plate', ['vanilla'], 'uc_vanilla',
    [['paneer', 120], ['capsicum', 50], ['onion', 50], ['curd', 80]],
    ['Whisk curd, 1 scoop of protein, chilli, turmeric, garam masala and salt into a thick marinade.', 'Coat paneer, capsicum and onion cubes and rest for 15 minutes.', 'Cook on a hot pan or grill for 6 to 8 minutes, turning.']),
  R('soya_pulao', 'Soya Pulao with Protein Raita', 'savoury', 25, 1, 'plate', ['vanilla'], 'uc_vanilla',
    [['soya', 30], ['rice', 150], ['peas', 30], ['carrot', 30], ['curd', 100]],
    ['Soak the soya chunks in hot water for 10 minutes, squeeze them and chop.', 'Fry soya, peas and carrot with cumin and garam masala for 4 minutes, then mix in the cooked rice.', 'Whisk 1 scoop of protein into the curd with salt and roasted cumin and serve it on the side.']),
  R('dal_cheela', 'Moong Dal Protein Cheela', 'savoury', 20, 2, 'cheela', ['vanilla'], 'uc_vanilla',
    [['moong_dal', 60], ['onion', 30], ['spinach', 30]],
    ['Soak the moong dal for 2 hours and grind it into a batter with ginger, chilli and salt.', 'Whisk in 1 scoop of protein, chopped onion and spinach.', 'Cook thin cheelas on a hot pan, about 2 minutes a side.'], 'Soak the dal 2 hours ahead.'),
  R('chana_salad', 'Chickpea Salad with Protein Dressing', 'savoury', 10, 1, 'bowl', ['vanilla'], 'uc_vanilla',
    [['chickpeas', 150], ['cucumber', 50], ['tomato', 50], ['onion', 30], ['curd', 60]],
    ['Mix boiled chickpeas with chopped cucumber, tomato and onion.', 'Whisk 1 scoop of protein into the curd with lemon, salt and chaat masala and pour it over.']),
  R('dalia_khichdi', 'Dalia Khichdi with Protein Curd', 'savoury', 25, 1, 'bowl', ['vanilla'], 'uc_vanilla',
    [['dalia', 50], ['moong_dal', 30], ['carrot', 30], ['peas', 30], ['curd', 100]],
    ['Pressure cook dalia, moong dal, vegetables, turmeric and salt with 2 cups of water for 3 whistles.', 'Temper with cumin in a little oil.', 'Serve with the curd whisked with 1 scoop of protein.']),
  R('besan_dhokla', 'Protein Besan Dhokla', 'savoury', 30, 2, 'plate', ['vanilla'], 'uc_vanilla',
    [['besan', 80], ['curd', 60]],
    ['Whisk besan, curd, 1 scoop of protein, turmeric, salt and water into a thick batter. Rest it for 10 minutes.', 'Stir in half a teaspoon of baking soda and pour into a greased plate.', 'Steam for 12 to 15 minutes, cool and cut into pieces. Temper with mustard seeds if you like.']),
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

// Proteins whose flavour works in a recipe, best flavour first.
export function productsFor(recipe) {
  return PRODUCTS.filter((p) => recipe.suits.includes(p.kind)).sort((a, b) => recipe.suits.indexOf(a.kind) - recipe.suits.indexOf(b.kind));
}

// The protein a recipe uses. The player's own ("Mine") whenever its flavour suits the recipe. Otherwise a suitable one,
// from the same kind of protein (whey, egg, plant) where possible, with the reason.
export function productChoice(recipe, mineId) {
  const mine = productById(mineId);
  if (mine && recipe.suits.includes(mine.kind)) return { product: mine, mine: true, reason: '' };
  const pool = productsFor(recipe);
  const sameBase = mine ? pool.find((p) => p.base === mine.base) : null;
  const product = sameBase || productById(recipe.pick) || pool[0];
  const reason = mine ? `Your ${mine.flavour} protein does not suit this ${recipe.taste === 'savoury' ? 'savoury dish' : 'recipe'}, so it uses ${product.flavour}.` : '';
  return { product, mine: false, reason };
}
export const productFor = (recipe, mineId) => productChoice(recipe, mineId).product;
// How many recipes the player's protein is used in.
export const recipesUsing = (productId) => { const p = productById(productId); return p ? RECIPES.filter((r) => r.suits.includes(p.kind)).length : 0; };

// Protein line by line, as on the recipe card: the scoop first, then every ingredient, then the totals.
export function recipeTotals(recipe, productId) {
  const product = productById(productId) || productFor(recipe, null);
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

// Recipes for what is at home, split in two: everything is there (canMake), or something is missing (fewest first).
export function missingFor(recipe, have) {
  const set = new Set(have || []);
  return recipe.items.map(([id]) => id).filter((id) => !set.has(id) && !ASSUMED.has(id));
}
export function matchRecipes(have, taste) {
  return RECIPES
    .filter((r) => !taste || r.taste === taste)
    .map((r) => ({ recipe: r, missing: missingFor(r, have) }))
    .sort((a, b) => a.missing.length - b.missing.length || b.recipe.items.length - a.recipe.items.length);
}
export function splitRecipes(have, taste) {
  const all = matchRecipes(have, taste);
  return { canMake: all.filter((x) => x.missing.length === 0), missing: all.filter((x) => x.missing.length > 0) };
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
  { id: 'egg', name: 'Whole egg (with yolk)', portion: '1 egg', protein: 6 },
  { id: 'egg_white', name: 'Egg white (no yolk)', portion: '1 white', protein: 3.6 },
  { id: 'paneer', name: 'Paneer', portion: '100 g', protein: 18 },
  { id: 'tofu', name: 'Tofu', portion: '100 g', protein: 12 },
  { id: 'milk', name: 'Milk', portion: '1 glass', protein: 6 },
  { id: 'curd', name: 'Curd', portion: '1 bowl', protein: 5 },
  { id: 'greek_yogurt', name: 'Greek yoghurt', portion: '1 bowl', protein: 10 },
  { id: 'rajma', name: 'Rajma / chickpeas', portion: '1 bowl', protein: 8 },
  { id: 'soya', name: 'Soya chunks', portion: '1 bowl', protein: 13 },
  { id: 'sprouts', name: 'Sprouts', portion: '1 bowl', protein: 7 },
  { id: 'roasted_chana', name: 'Roasted chana', portion: '1 handful', protein: 6 },
  { id: 'peanuts', name: 'Peanuts', portion: '1 handful', protein: 7 },
  { id: 'chicken', name: 'Chicken', portion: '100 g', protein: 27 },
  { id: 'fish', name: 'Fish', portion: '100 g', protein: 22 },
  { id: 'scoop', name: 'Tata 1mg protein', portion: '1 scoop', protein: 24 },
];
// The scoop in the protein check counts as the player's own protein when they have chosen one.
export function scoopProtein(mineId) { const p = productById(mineId); return p ? p.protein : 24; }

// A log entry is a quick food ({ id, n }), a scoop of the player's protein ({ id: 'scoop', n, g }) or a recipe
// the player made ({ id: 'recipe:<id>', n, g }). A stored g wins over the table value.
export function dayProtein(log) {
  const total = (log || []).reduce((s, e) => {
    const f = QUICK_FOODS.find((x) => x.id === e.id);
    const g = e.g != null ? Number(e.g) || 0 : f ? f.protein : 0;
    return s + g * (e.n || 0);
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
