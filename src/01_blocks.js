// ============================================================================
//  01_blocks.js — block registry
// ============================================================================

// render types
const R_NONE = 0, R_CUBE = 1, R_CUTOUT = 2, R_CROSS = 3, R_LIQUID = 4, R_TORCH = 5, R_GLASS = 6, R_PORTAL = 7;

const BLOCKS = [];
const B = {}; // name -> id

function defBlock(id, key, o) {
  const d = Object.assign({
    id, key, name: key, tex: null, render: R_CUBE, solid: true, opaque: true, light: 0,
    hardness: 1, tool: null, tier: 0, drops: undefined, sound: 'stone', tint: false, sway: false,
    replaceable: false, liquid: false, animated: 0, glow: false, interact: null, stack: 64,
  }, o);
  if (d.render !== R_CUBE) d.opaque = false;
  if (typeof d.tex === 'string') d.tex = { all: d.tex };
  if (d.drops === undefined) d.drops = id;
  BLOCKS[id] = d; B[key] = id;
  return d;
}

defBlock(0, 'air', { name: 'Air', render: R_NONE, solid: false, opaque: false, replaceable: true, hardness: 0 });
defBlock(1, 'grass', { name: 'Grass Block', tex: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, hardness: 0.6, tool: 'shovel', drops: 2, sound: 'grass', tint: true });
defBlock(2, 'dirt', { name: 'Dirt', tex: 'dirt', hardness: 0.5, tool: 'shovel', sound: 'gravel' });
defBlock(3, 'stone', { name: 'Stone', tex: 'stone', hardness: 1.5, tool: 'pickaxe', tier: 1, drops: 4 });
defBlock(4, 'cobblestone', { name: 'Cobblestone', tex: 'cobblestone', hardness: 2, tool: 'pickaxe', tier: 1 });
defBlock(5, 'bedrock', { name: 'Bedrock', tex: 'bedrock', hardness: -1 });
defBlock(6, 'sand', { name: 'Sand', tex: 'sand', hardness: 0.5, tool: 'shovel', sound: 'sand' });
defBlock(7, 'sandstone', { name: 'Sandstone', tex: { top: 'sandstone_top', side: 'sandstone', bottom: 'sandstone_top' }, hardness: 0.8, tool: 'pickaxe', tier: 1 });
defBlock(8, 'gravel', { name: 'Gravel', tex: 'gravel', hardness: 0.6, tool: 'shovel', sound: 'gravel' });
defBlock(9, 'clay', { name: 'Clay', tex: 'clay', hardness: 0.6, tool: 'shovel', sound: 'gravel' });
defBlock(10, 'snow', { name: 'Snow Block', tex: 'snow', hardness: 0.3, tool: 'shovel', sound: 'snow' });
defBlock(11, 'snowy_grass', { name: 'Snowy Grass', tex: { top: 'snow', side: 'snowy_side', bottom: 'dirt' }, hardness: 0.6, tool: 'shovel', drops: 2, sound: 'snow' });
defBlock(12, 'ice', { name: 'Ice', tex: 'ice', render: R_GLASS, hardness: 0.5, tool: 'pickaxe', sound: 'glass', drops: 0 });
defBlock(13, 'water', { name: 'Water', tex: 'water', render: R_LIQUID, solid: false, liquid: true, replaceable: true, hardness: -1, animated: 1 });
defBlock(14, 'lava', { name: 'Lava', tex: 'lava', render: R_LIQUID, solid: false, liquid: true, replaceable: true, hardness: -1, light: 15, animated: 2, glow: true });
defBlock(15, 'oak_log', { name: 'Oak Log', tex: { top: 'oak_log_top', side: 'oak_log', bottom: 'oak_log_top' }, hardness: 1.6, tool: 'axe', sound: 'wood' });
defBlock(16, 'oak_planks', { name: 'Oak Planks', tex: 'oak_planks', hardness: 1.5, tool: 'axe', sound: 'wood' });
defBlock(17, 'oak_leaves', { name: 'Oak Leaves', tex: 'oak_leaves', render: R_CUTOUT, hardness: 0.2, tool: 'hoe', sound: 'grass', drops: -1, tint: true, sway: true });
defBlock(18, 'birch_log', { name: 'Birch Log', tex: { top: 'birch_log_top', side: 'birch_log', bottom: 'birch_log_top' }, hardness: 1.6, tool: 'axe', sound: 'wood' });
defBlock(19, 'birch_planks', { name: 'Birch Planks', tex: 'birch_planks', hardness: 1.5, tool: 'axe', sound: 'wood' });
defBlock(20, 'birch_leaves', { name: 'Birch Leaves', tex: 'birch_leaves', render: R_CUTOUT, hardness: 0.2, sound: 'grass', drops: -1, tint: true, sway: true });
defBlock(21, 'pine_log', { name: 'Pine Log', tex: { top: 'pine_log_top', side: 'pine_log', bottom: 'pine_log_top' }, hardness: 1.6, tool: 'axe', sound: 'wood' });
defBlock(22, 'pine_planks', { name: 'Pine Planks', tex: 'pine_planks', hardness: 1.5, tool: 'axe', sound: 'wood' });
defBlock(23, 'pine_leaves', { name: 'Pine Needles', tex: 'pine_leaves', render: R_CUTOUT, hardness: 0.2, sound: 'grass', drops: -1, tint: true, sway: true });
defBlock(24, 'coal_ore', { name: 'Coal Ore', tex: 'coal_ore', hardness: 2.5, tool: 'pickaxe', tier: 1, drops: 'coal' });
defBlock(25, 'iron_ore', { name: 'Iron Ore', tex: 'iron_ore', hardness: 3, tool: 'pickaxe', tier: 2, drops: 'raw_iron' });
defBlock(26, 'gold_ore', { name: 'Gold Ore', tex: 'gold_ore', hardness: 3, tool: 'pickaxe', tier: 3, drops: 'raw_gold' });
defBlock(27, 'diamond_ore', { name: 'Diamond Ore', tex: 'diamond_ore', hardness: 3.5, tool: 'pickaxe', tier: 3, drops: 'diamond' });
defBlock(28, 'copper_ore', { name: 'Copper Ore', tex: 'copper_ore', hardness: 2.8, tool: 'pickaxe', tier: 2, drops: 'raw_copper' });
defBlock(29, 'obsidian', { name: 'Obsidian', tex: 'obsidian', hardness: 12, tool: 'pickaxe', tier: 4 });
defBlock(30, 'glass', { name: 'Glass', tex: 'glass', render: R_GLASS, hardness: 0.3, sound: 'glass', drops: 0 });
defBlock(31, 'bricks', { name: 'Bricks', tex: 'bricks', hardness: 2, tool: 'pickaxe', tier: 1 });
defBlock(32, 'stone_bricks', { name: 'Stone Bricks', tex: 'stone_bricks', hardness: 1.5, tool: 'pickaxe', tier: 1 });
defBlock(33, 'mossy_stone_bricks', { name: 'Mossy Stone Bricks', tex: 'mossy_stone_bricks', hardness: 1.5, tool: 'pickaxe', tier: 1 });
defBlock(34, 'bookshelf', { name: 'Bookshelf', tex: { top: 'oak_planks', side: 'bookshelf', bottom: 'oak_planks' }, hardness: 1.5, tool: 'axe', sound: 'wood' });
defBlock(35, 'crafting_table', { name: 'Crafting Table', tex: { top: 'crafting_top', side: 'crafting_side', front: 'crafting_front', bottom: 'oak_planks' }, hardness: 2.5, tool: 'axe', sound: 'wood', interact: 'craft' });
defBlock(36, 'furnace', { name: 'Furnace', tex: { top: 'furnace_top', side: 'furnace_side', front: 'furnace_front', bottom: 'furnace_top' }, hardness: 3.5, tool: 'pickaxe', tier: 1, interact: 'furnace' });
defBlock(37, 'furnace_lit', { name: 'Furnace', tex: { top: 'furnace_top', side: 'furnace_side', front: 'furnace_front_lit', bottom: 'furnace_top' }, hardness: 3.5, tool: 'pickaxe', tier: 1, light: 13, drops: 36, interact: 'furnace' });
defBlock(38, 'torch', { name: 'Torch', tex: 'torch', render: R_TORCH, solid: false, light: 14, hardness: 0, sound: 'wood', replaceable: false });
defBlock(39, 'chest', { name: 'Chest', tex: { top: 'chest_top', side: 'chest_side', front: 'chest_front', bottom: 'chest_top' }, hardness: 2.5, tool: 'axe', sound: 'wood', interact: 'chest' });
defBlock(40, 'glow_lamp', { name: 'Glow Lamp', tex: 'glow_lamp', hardness: 0.6, light: 15, sound: 'glass', glow: true });
const WOOL_COLORS = [['white', 'White', '#e9ecec'], ['red', 'Red', '#b02e26'], ['blue', 'Blue', '#3c44aa'], ['yellow', 'Yellow', '#fed83d'], ['green', 'Green', '#5e7c16'], ['black', 'Black', '#1d1d21'], ['purple', 'Purple', '#8932b8'], ['orange', 'Orange', '#f9801d'], ['cyan', 'Cyan', '#169c9c'], ['pink', 'Pink', '#f38baa']];
WOOL_COLORS.forEach((w, i) => defBlock(41 + i, 'wool_' + w[0], { name: w[1] + ' Wool', tex: 'wool_' + w[0], hardness: 0.8, sound: 'wool' }));
defBlock(51, 'cactus', { name: 'Cactus', tex: { top: 'cactus_top', side: 'cactus_side', bottom: 'cactus_top' }, render: R_CUTOUT, hardness: 0.4, sound: 'wool' });
defBlock(52, 'flower_red', { name: 'Crimson Tulip', tex: 'flower_red', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', sway: true });
defBlock(53, 'flower_yellow', { name: 'Sunpetal', tex: 'flower_yellow', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', sway: true });
defBlock(54, 'flower_blue', { name: 'Frostbell', tex: 'flower_blue', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', sway: true });
defBlock(55, 'tall_grass', { name: 'Tall Grass', tex: 'tall_grass', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', drops: -1, replaceable: true, tint: true, sway: true });
defBlock(56, 'mushroom', { name: 'Toadcap', tex: 'mushroom', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', light: 3 });
defBlock(57, 'dead_bush', { name: 'Dry Shrub', tex: 'dead_bush', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', drops: 'stick', replaceable: true });
defBlock(58, 'iron_block', { name: 'Block of Iron', tex: 'iron_block', hardness: 5, tool: 'pickaxe', tier: 2, sound: 'metal' });
defBlock(59, 'gold_block', { name: 'Block of Gold', tex: 'gold_block', hardness: 3, tool: 'pickaxe', tier: 3, sound: 'metal' });
defBlock(60, 'diamond_block', { name: 'Block of Diamond', tex: 'diamond_block', hardness: 5, tool: 'pickaxe', tier: 3, sound: 'metal' });
defBlock(61, 'copper_block', { name: 'Block of Copper', tex: 'copper_block', hardness: 3, tool: 'pickaxe', tier: 2, sound: 'metal' });
defBlock(62, 'coal_block', { name: 'Block of Coal', tex: 'coal_block', hardness: 5, tool: 'pickaxe', tier: 1 });
defBlock(63, 'mossy_cobblestone', { name: 'Mossy Cobblestone', tex: 'mossy_cobblestone', hardness: 2, tool: 'pickaxe', tier: 1 });
defBlock(64, 'smooth_stone', { name: 'Smooth Stone', tex: 'smooth_stone', hardness: 2, tool: 'pickaxe', tier: 1 });
defBlock(65, 'shale', { name: 'Shale', tex: { top: 'shale_top', side: 'shale', bottom: 'shale_top' }, hardness: 3, tool: 'pickaxe', tier: 1 });
defBlock(66, 'bedroll', { name: 'Bedroll', tex: { top: 'bed_top', side: 'bed_side', bottom: 'oak_planks' }, hardness: 0.3, sound: 'wool', interact: 'bed' });
defBlock(67, 'hay', { name: 'Hay Bale', tex: { top: 'hay_top', side: 'hay_side', bottom: 'hay_top' }, hardness: 0.5, sound: 'grass' });
defBlock(68, 'pumpkin', { name: 'Gourd', tex: { top: 'gourd_top', side: 'gourd_side', bottom: 'gourd_top' }, hardness: 1, tool: 'axe', sound: 'wood' });
defBlock(69, 'berry_bush', { name: 'Glowberry Bush', tex: 'berry_bush', render: R_CROSS, solid: false, hardness: 0, sound: 'grass', drops: 'glowberries', light: 5, sway: true });
// ---- Cinderlands ----
defBlock(70, 'cinderrock', { name: 'Cinderrock', tex: 'cinderrock', hardness: 0.6, tool: 'pickaxe', tier: 1 });
defBlock(71, 'ashsand', { name: 'Ashsand', tex: 'ashsand', hardness: 0.5, tool: 'shovel', sound: 'sand' });
defBlock(72, 'basalt', { name: 'Basalt', tex: { top: 'basalt_top', side: 'basalt_side', bottom: 'basalt_top' }, hardness: 1.25, tool: 'pickaxe', tier: 1 });
defBlock(73, 'magma', { name: 'Magma Crust', tex: 'magma', hardness: 0.6, tool: 'pickaxe', tier: 1, light: 6, glow: true, animated: 3 });
defBlock(74, 'sunfire_ore', { name: 'Sunfire Ore', tex: 'sunfire_ore', hardness: 4, tool: 'pickaxe', tier: 4, light: 7, drops: 'raw_sunfire', glow: true });
defBlock(75, 'ember_stem', { name: 'Emberwood Stem', tex: { top: 'ember_stem_top', side: 'ember_stem', bottom: 'ember_stem_top' }, hardness: 1.6, tool: 'axe', sound: 'wood' });
defBlock(76, 'ember_planks', { name: 'Emberwood Planks', tex: 'ember_planks', hardness: 1.5, tool: 'axe', sound: 'wood' });
defBlock(77, 'ember_cap', { name: 'Ember Cap', tex: 'ember_cap', hardness: 1, tool: 'hoe', sound: 'wool', light: 9, glow: true });
defBlock(78, 'lumen_crystal', { name: 'Lumen Crystal', tex: 'lumen_crystal', hardness: 0.8, light: 15, sound: 'glass', glow: true });
defBlock(79, 'cinder_bricks', { name: 'Cinder Bricks', tex: 'cinder_bricks', hardness: 2, tool: 'pickaxe', tier: 1 });
defBlock(80, 'ember_portal', { name: 'Ember Rift', tex: 'ember_portal', render: R_PORTAL, solid: false, light: 11, hardness: -1, glow: true, animated: 4, drops: -1 });
defBlock(81, 'void_portal', { name: 'Void Rift', tex: 'void_portal', render: R_PORTAL, solid: false, light: 11, hardness: -1, glow: true, animated: 4, drops: -1 });
// ---- Voidreach ----
defBlock(85, 'voidstone', { name: 'Voidstone', tex: 'voidstone', hardness: 3, tool: 'pickaxe', tier: 1 });
defBlock(86, 'void_bricks', { name: 'Void Bricks', tex: 'void_bricks', hardness: 3, tool: 'pickaxe', tier: 1 });
defBlock(87, 'astral_pillar', { name: 'Astral Pillar', tex: { top: 'astral_pillar_top', side: 'astral_pillar', bottom: 'astral_pillar_top' }, hardness: 3, tool: 'pickaxe', tier: 1 });
defBlock(88, 'starbloom', { name: 'Starbloom', tex: 'starbloom', render: R_CROSS, solid: false, hardness: 0, light: 8, sound: 'grass', glow: true, sway: true });
defBlock(89, 'void_crystal', { name: 'Void Crystal', tex: 'void_crystal', hardness: 1.5, tool: 'pickaxe', light: 12, sound: 'glass', glow: true });
defBlock(90, 'ember_rift_stone', { name: 'Ember Rift Stone', tex: { top: 'rift_top_ember', side: 'rift_side_ember', bottom: 'obsidian' }, hardness: 6, tool: 'pickaxe', tier: 1, light: 9, glow: true, interact: 'rift_ember' });
defBlock(91, 'void_rift_stone', { name: 'Void Rift Stone', tex: { top: 'rift_top_void', side: 'rift_side_void', bottom: 'obsidian' }, hardness: 6, tool: 'pickaxe', tier: 1, light: 9, glow: true, interact: 'rift_void' });
defBlock(92, 'home_portal', { name: 'Homeward Rift', tex: 'home_portal', render: R_PORTAL, solid: false, light: 13, hardness: -1, glow: true, animated: 4, drops: -1 });
defBlock(93, 'ladder', { name: 'Ladder', tex: 'ladder', render: R_CUTOUT, solid: false, hardness: 0.4, tool: 'axe', sound: 'wood' });

const BLOCK_COUNT = 94;
for (let i = 0; i < BLOCK_COUNT; i++) if (!BLOCKS[i]) defBlock(i, 'unused_' + i, { render: R_NONE, solid: false, hardness: 0 });

// fast lookup tables
const B_OPAQUE = new Uint8Array(256), B_SOLID = new Uint8Array(256), B_LIGHT = new Uint8Array(256), B_RENDER = new Uint8Array(256), B_FILTER = new Uint8Array(256);
for (const b of BLOCKS) {
  B_OPAQUE[b.id] = b.opaque ? 1 : 0;
  B_SOLID[b.id] = b.solid ? 1 : 0;
  B_LIGHT[b.id] = b.light;
  B_RENDER[b.id] = b.render;
  // light filtering: how much sky light is lost passing through
  B_FILTER[b.id] = b.opaque ? 15 : (b.id === B.water ? 2 : (b.render === R_CUTOUT && b.sway) ? 1 : b.id === B.ice ? 1 : 0);
}
