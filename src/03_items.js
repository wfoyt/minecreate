// ============================================================================
//  03_items.js — items, tools, food, recipes, smelting
// ============================================================================

const ITEMS = [];   // id -> def
const I = {};       // key -> id
const TIERS = { wood: 1, stone: 2, iron: 3, diamond: 4, sunfire: 5 };
const TIER_NAMES = { wood: 'Wooden', stone: 'Stone', iron: 'Iron', diamond: 'Diamond', sunfire: 'Sunfire' };
const TIER_DUR = { wood: 60, stone: 132, iron: 251, diamond: 1562, sunfire: 2400 };
const TIER_SPEED = { wood: 2, stone: 4, iron: 6, diamond: 8, sunfire: 11 };
const TIER_DMG = { wood: 0, stone: 1, iron: 2, diamond: 3, sunfire: 5 };

function defItem(key, o) {
  const id = 256 + ITEMS.filter(Boolean).filter(x => x.id >= 256).length;
  const d = Object.assign({ id, key, name: key, icon: key, stack: 64, rarity: 0 }, o);
  ITEMS[id] = d; I[key] = id;
  return d;
}

// blocks as items
for (const b of BLOCKS) {
  if (b.render === R_NONE || b.liquid || b.render === R_PORTAL) continue;
  ITEMS[b.id] = { id: b.id, key: b.key, name: b.name, block: b.id, stack: 64, rarity: 0, fuel: b.sound === 'wood' ? 15 : b.id === B.coal_block ? 800 : 0 };
  I[b.key] = b.id;
}
ITEMS[B.ember_rift_stone].rarity = 2; ITEMS[B.void_rift_stone].rarity = 3; ITEMS[B.obsidian].rarity = 1;

defItem('stick', { name: 'Stick', fuel: 5 });
defItem('coal', { name: 'Coal', fuel: 80 });
defItem('raw_iron', { name: 'Raw Iron' });
defItem('raw_gold', { name: 'Raw Gold' });
defItem('raw_copper', { name: 'Raw Copper' });
defItem('raw_sunfire', { name: 'Raw Sunfire', rarity: 2 });
defItem('iron_ingot', { name: 'Iron Ingot' });
defItem('gold_ingot', { name: 'Gold Ingot' });
defItem('copper_ingot', { name: 'Copper Ingot' });
defItem('sunfire_ingot', { name: 'Sunfire Ingot', rarity: 2 });
defItem('diamond', { name: 'Diamond', rarity: 1 });
defItem('flint', { name: 'Flint' });
defItem('string', { name: 'String' });
defItem('feather', { name: 'Feather' });
defItem('bone', { name: 'Bone' });
defItem('arrow', { name: 'Arrow' });
defItem('bow', { name: 'Bow', stack: 1, bow: true, durability: 385 });
defItem('wisp_essence', { name: 'Wisp Essence', rarity: 2 });
defItem('void_heart', { name: 'Heart of the Void', rarity: 4, stack: 1 });
defItem('guide_book', { name: 'Chronicle Journal', stack: 1, rarity: 1 });
const FOODS = {
  apple: ['Apple', 4, 2.4], glowberries: ['Glowberries', 2, 0.6],
  raw_ham: ['Raw Ham', 3, 1.8], cooked_ham: ['Roast Ham', 8, 12.8],
  raw_mutton: ['Raw Mutton', 2, 1.2], cooked_mutton: ['Cooked Mutton', 6, 9.6],
  raw_venison: ['Raw Venison', 3, 1.8], cooked_venison: ['Venison Steak', 8, 12.8],
  raw_poultry: ['Raw Poultry', 2, 1.2], cooked_poultry: ['Roast Poultry', 6, 7.2],
};
for (const k in FOODS) defItem(k, { name: FOODS[k][0], food: { hunger: FOODS[k][1], sat: FOODS[k][2] } });

const TOOL_BASE_DMG = { sword: 4, axe: 3, pickaxe: 2, shovel: 1.5 };
for (const tier of Object.keys(TIERS)) {
  for (const tool of ['pickaxe', 'axe', 'shovel', 'sword']) {
    defItem(tier + '_' + tool, {
      name: TIER_NAMES[tier] + ' ' + tool[0].toUpperCase() + tool.slice(1), stack: 1,
      tool: { type: tool, tier: TIERS[tier], speed: TIER_SPEED[tier], damage: TOOL_BASE_DMG[tool] + TIER_DMG[tier] + (tool === 'sword' ? 1 : 0) },
      durability: TIER_DUR[tier], fuel: tier === 'wood' ? 10 : 0, rarity: tier === 'sunfire' ? 2 : tier === 'diamond' ? 1 : 0,
    });
  }
}
const ARMOR_SLOTS = ['helmet', 'chestplate', 'leggings', 'boots'];
const ARMOR_DEF = { iron: [2, 6, 5, 2], diamond: [3, 8, 6, 3], sunfire: [4, 9, 7, 4] };
for (const tier of ['iron', 'diamond', 'sunfire']) {
  ARMOR_SLOTS.forEach((a, si) => defItem(tier + '_' + a, {
    name: TIER_NAMES[tier] + ' ' + a[0].toUpperCase() + a.slice(1), stack: 1,
    armor: { slot: si, def: ARMOR_DEF[tier][si] }, durability: TIER_DUR[tier] * (si === 1 ? 1.4 : 1) | 0, rarity: tier === 'sunfire' ? 2 : tier === 'diamond' ? 1 : 0,
  }));
}

// resolve block drops that reference item keys
for (const b of BLOCKS) if (typeof b.drops === 'string') b.drops = I[b.drops];

function itemDef(id) { return ITEMS[id]; }
function maxStack(id) { const d = ITEMS[id]; return d ? d.stack : 64; }
function makeStack(id, count = 1) { const d = ITEMS[id]; const s = { id, count }; if (d && d.durability) s.dur = d.durability; return s; }

// ----------------------------------------------------------------------------
//  Recipes
// ----------------------------------------------------------------------------
const RECIPES = [];
const PLANKS = [B.oak_planks, B.birch_planks, B.pine_planks, B.ember_planks];
function recipe(out, count, pattern, key, opts = {}) {
  RECIPES.push(Object.assign({ out, count, pattern, key, shapeless: false }, opts));
}
function shapeless(out, count, ingredients, opts = {}) { RECIPES.push(Object.assign({ out, count, ingredients, shapeless: true }, opts)); }

shapeless(B.oak_planks, 4, [B.oak_log]);
shapeless(B.birch_planks, 4, [B.birch_log]);
shapeless(B.pine_planks, 4, [B.pine_log]);
shapeless(B.ember_planks, 4, [B.ember_stem]);
recipe(I.stick, 4, ['P', 'P'], { P: PLANKS });
recipe(B.crafting_table, 1, ['PP', 'PP'], { P: PLANKS });
recipe(B.furnace, 1, ['CCC', 'C C', 'CCC'], { C: [B.cobblestone, B.cinderrock, B.shale] });
recipe(B.torch, 4, ['C', 'S'], { C: I.coal, S: I.stick });
recipe(B.chest, 1, ['PPP', 'P P', 'PPP'], { P: PLANKS });
recipe(B.bedroll, 1, ['WWW', 'PPP'], { W: [B.wool_white, B.wool_red, B.wool_blue, B.wool_yellow, B.wool_green, B.wool_black, B.wool_purple, B.wool_orange, B.wool_cyan, B.wool_pink], P: PLANKS });
recipe(B.ladder, 3, ['S S', 'SSS', 'S S'], { S: I.stick });
recipe(B.bookshelf, 1, ['PPP', 'SSS', 'PPP'], { P: PLANKS, S: I.stick });
recipe(B.glow_lamp, 1, [' G ', 'GTG', ' G '], { G: B.glass, T: B.torch });
recipe(B.glow_lamp, 2, ['GBG'], { G: B.glass, B: I.glowberries });
recipe(B.stone_bricks, 4, ['SS', 'SS'], { S: B.stone });
recipe(B.smooth_stone, 4, ['SS', 'SS'], { S: B.stone_bricks });
recipe(B.sandstone, 1, ['SS', 'SS'], { S: B.sand });
recipe(B.cinder_bricks, 4, ['SS', 'SS'], { S: B.cinderrock });
recipe(B.void_bricks, 4, ['SS', 'SS'], { S: B.voidstone });
recipe(B.astral_pillar, 2, ['S', 'S'], { S: B.void_bricks });
recipe(B.hay, 1, ['GGG', 'GGG', 'GGG'], { G: B.tall_grass });
shapeless(B.mossy_cobblestone, 1, [B.cobblestone, B.oak_leaves]);
shapeless(B.mossy_stone_bricks, 1, [B.stone_bricks, B.oak_leaves]);
for (const [blk, item] of [[B.iron_block, I.iron_ingot], [B.gold_block, I.gold_ingot], [B.diamond_block, I.diamond], [B.copper_block, I.copper_ingot], [B.coal_block, I.coal]]) {
  recipe(blk, 1, ['XXX', 'XXX', 'XXX'], { X: item });
  shapeless(item, 9, [blk]);
}
const DYES = { red: B.flower_red, yellow: B.flower_yellow, blue: B.flower_blue, orange: B.ember_cap, purple: B.starbloom, black: I.coal, green: B.cactus, cyan: B.lumen_crystal, pink: I.raw_ham };
for (const c in DYES) shapeless(B['wool_' + c], 1, [B.wool_white, DYES[c]]);
recipe(B.wool_white, 1, ['SS', 'SS'], { S: I.string });
recipe(I.bow, 1, [' TS', 'T S', ' TS'], { T: I.stick, S: I.string });
recipe(I.arrow, 4, ['F', 'S', 'E'], { F: I.flint, S: I.stick, E: I.feather });
recipe(B.ember_rift_stone, 1, ['OIO', 'IDI', 'OIO'], { O: B.obsidian, I: I.iron_ingot, D: I.diamond });
recipe(B.void_rift_stone, 1, ['SWS', 'WDW', 'SWS'], { S: I.sunfire_ingot, W: I.wisp_essence, D: I.diamond });

const TOOL_MATS = { wood: PLANKS, stone: [B.cobblestone, B.cinderrock, B.shale], iron: [I.iron_ingot], diamond: [I.diamond], sunfire: [I.sunfire_ingot] };
for (const tier in TOOL_MATS) {
  const M = TOOL_MATS[tier], S = I.stick;
  recipe(I[tier + '_pickaxe'], 1, ['MMM', ' S ', ' S '], { M, S });
  recipe(I[tier + '_axe'], 1, ['MM', 'MS', ' S'], { M, S }, { mirror: true });
  recipe(I[tier + '_shovel'], 1, ['M', 'S', 'S'], { M, S });
  recipe(I[tier + '_sword'], 1, ['M', 'M', 'S'], { M, S });
  if (ARMOR_DEF[tier]) {
    recipe(I[tier + '_helmet'], 1, ['MMM', 'M M'], { M });
    recipe(I[tier + '_chestplate'], 1, ['M M', 'MMM', 'MMM'], { M });
    recipe(I[tier + '_leggings'], 1, ['MMM', 'M M', 'M M'], { M });
    recipe(I[tier + '_boots'], 1, ['M M', 'M M'], { M });
  }
}
// normalise keys to arrays
for (const r of RECIPES) {
  if (r.key) for (const k in r.key) if (!Array.isArray(r.key[k])) r.key[k] = [r.key[k]];
  r.w = r.pattern ? Math.max(...r.pattern.map(p => p.length)) : 0;
  r.h = r.pattern ? r.pattern.length : 0;
  r.size = r.shapeless ? (r.ingredients.length <= 4 ? 2 : 3) : Math.max(r.w, r.h);
}

// grid: array of ids (0 = empty) size n*n
function matchRecipe(grid, n) {
  // bounding box
  let x0 = n, y0 = n, x1 = -1, y1 = -1, items = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const id = grid[y * n + x];
    if (id) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); items.push(id); }
  }
  if (!items.length) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  for (const r of RECIPES) {
    if (r.shapeless) {
      if (r.ingredients.length !== items.length) continue;
      const pool = items.slice(); let ok = true;
      for (const ing of r.ingredients) { const i = pool.indexOf(ing); if (i < 0) { ok = false; break; } pool.splice(i, 1); }
      if (ok) return r;
      continue;
    }
    if (r.w !== w || r.h !== h) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < h && ok; y++) for (let x = 0; x < w && ok; x++) {
        const ch = (r.pattern[y][mirror ? w - 1 - x : x]) || ' ';
        const id = grid[(y + y0) * n + (x + x0)];
        if (ch === ' ') { if (id) ok = false; }
        else if (!r.key[ch].includes(id)) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}

// recipe ingredient requirement summary (for the recipe book) -> [{options:[ids], count}]
function recipeNeeds(r) {
  const map = new Map();
  if (r.shapeless) { for (const id of r.ingredients) { const k = String(id); map.set(k, { options: [id], count: (map.get(k)?.count || 0) + 1 }); } }
  else for (const row of r.pattern) for (const ch of row) if (ch !== ' ') { const e = map.get(ch) || { options: r.key[ch], count: 0 }; e.count++; map.set(ch, e); }
  return [...map.values()];
}

// ----------------------------------------------------------------------------
//  Smelting
// ----------------------------------------------------------------------------
const SMELT = {};
function smelt(inp, out) { SMELT[inp] = out; }
smelt(I.raw_iron, I.iron_ingot); smelt(I.raw_gold, I.gold_ingot); smelt(I.raw_copper, I.copper_ingot); smelt(I.raw_sunfire, I.sunfire_ingot);
smelt(B.iron_ore, I.iron_ingot); smelt(B.gold_ore, I.gold_ingot); smelt(B.copper_ore, I.copper_ingot);
smelt(B.sand, B.glass); smelt(B.cobblestone, B.stone); smelt(B.clay, B.bricks); smelt(B.stone, B.smooth_stone); smelt(B.ashsand, B.glass);
smelt(B.oak_log, I.coal); smelt(B.birch_log, I.coal); smelt(B.pine_log, I.coal);
smelt(I.raw_ham, I.cooked_ham); smelt(I.raw_mutton, I.cooked_mutton); smelt(I.raw_venison, I.cooked_venison); smelt(I.raw_poultry, I.cooked_poultry);
smelt(B.cactus, B.wool_green);

function fuelValue(id) { const d = ITEMS[id]; return d ? (d.fuel || 0) : 0; }
const RARITY_COLORS = ['#ffffff', '#7ee8ff', '#ffcf4a', '#d58bff', '#ff6ad5'];
