// ============================================================================
//  13_story.js — "The Chronicle of the Fading Stars": characters, chapters,
//  dialogue, objectives, and the village of Hearthstead
// ============================================================================

const NPCS = {
  maren: { name: 'Elder Maren', title: 'Keeper of the Hearthfire', color: '#8ab4ff' },
  bram: { name: 'Bram Ironhand', title: 'Smith of Hearthstead', color: '#ffb070' },
  wren: { name: 'Wren Farsight', title: 'Scout & Cartographer', color: '#8be08b' },
  ashka: { name: 'Ashka', title: 'The Ember-Exile', color: '#ff8a50' },
  aurelian: { name: 'Echo of Aurelian', title: 'The First Rift-walker', color: '#9fe6ff' },
  you: { name: 'You', title: '', color: '#ffe08a' },
};

const PROLOGUE = [
  'Long ago, the realms were bound together by the Lumen — the light that flows from the stars into every living thing.',
  'Three realms drank from it: the green Overworld, the burning Cinderlands, and the silent Voidreach beyond the sky.',
  'Its guardian was the Warden of the Seal. For an age it stood watch... until the Void whispered, and the Warden listened.',
  'Now the stars go dark, one by one. The nights grow longer. And something stirs in the deep places of the world.',
  'You wake on the shore of Hearthstead with no memory of who you are — only a faint light in your chest that will not go out.',
];
const EPILOGUE = [
  'As the Voidwarden fades, its great eye softens... and for a heartbeat, it looks at you with something like gratitude.',
  'Above the realms, a thousand lights bloom across the sky. The stars return — one by one, and then all at once.',
  'In Hearthstead, Maren watches the Hearthfire roar back to life, brighter than any living soul remembers.',
  'Bram lays down his hammer. Wren adds a new name to her map. In the Cinderlands, Ashka finally turns toward home.',
  'And they will sing of the Wakeborn for an age to come.',
];

// objective constructors
const O = {
  talk: (npc, text) => ({ t: 'talk', npc, text, gate: true }),
  mine: (ids, n, text) => ({ t: 'mine', ids: [].concat(ids), n, text }),
  collect: (ids, n, text) => ({ t: 'collect', ids: [].concat(ids), n, text }),
  craft: (ids, n, text, opt) => ({ t: 'craft', ids: [].concat(ids), n, text, optional: opt }),
  smelt: (ids, n, text) => ({ t: 'smelt', ids: [].concat(ids), n, text }),
  kill: (types, n, text) => ({ t: 'kill', types: [].concat(types), n, text }),
  depth: (y, text) => ({ t: 'depth', y, text }),
  enter: (dim, text) => ({ t: 'enter', dim, text, gate: true }),
  flag: (flag, text, gate) => ({ t: 'flag', flag, text, gate }),
};
const ANY_LOG = [B.oak_log, B.birch_log, B.pine_log];

const CHAPTERS = [
  {
    num: 'I', title: 'The Wakeborn', blurb: 'A stranger washes ashore beside the last Hearthfire.',
    objectives: [O.talk('maren', 'Speak with Elder Maren at the Hearthfire'), O.mine(ANY_LOG, 6, 'Gather wood logs'), O.craft(B.crafting_table, 1, 'Craft a Crafting Table'), O.talk('maren', 'Return to Elder Maren')],
    talks: {
      maren: [
        [
          { s: 'maren', t: 'Easy now, easy. You washed up on our shore at dawn — half-drowned and clutching nothing but starlight.' },
          { s: 'maren', t: 'I am Maren, Keeper of the Hearthfire. This is Hearthstead... or what is left of it.' },
          { choice: [
            { t: 'Where am I? I can’t remember anything.', r: [{ s: 'maren', t: 'Few who wash ashore remember much. The sea is cruel that way. But you are alive, and that is a beginning.' }] },
            { t: 'Starlight? What do you mean?', r: [{ s: 'maren', t: 'When we found you, the Hearthfire flared brighter than it has in years. The old songs speak of the Wakeborn — those touched by the Lumen itself.' }] },
          ] },
          { s: 'maren', t: 'Look up tonight and count the stars. Every year there are fewer. Something beyond the sky is devouring their light.' },
          { s: 'maren', t: 'But stories won’t keep out the cold. First, you need tools. Go to the trees and gather wood — six logs should do.' },
          { s: 'maren', t: 'Hold your hand to the trunk and strike until it gives. Then shape the planks into a Crafting Table. Come back to me when it’s done.' },
        ],
        [
          { s: 'maren', t: 'A fine table! Your hands remember more than your head does.' },
          { s: 'maren', t: 'Every great work begins at a table like that one. Lay materials on its grid in the right shape, and the craft will take.' },
          { s: 'maren', t: 'Bram, our smith, will want to meet you. Grumbles like a rockslide, but his heart is pure iron. You’ll find him at the forge, west of the Hearthfire.' },
        ],
      ],
    },
  },
  {
    num: 'II', title: 'Stone and Sinew', blurb: 'Wood breaks. Stone endures.',
    objectives: [O.craft(I.wood_pickaxe, 1, 'Craft a Wooden Pickaxe'), O.mine([B.stone, B.cobblestone, B.shale], 10, 'Mine stone'), O.craft(I.stone_pickaxe, 1, 'Craft a Stone Pickaxe'), O.craft(I.stone_sword, 1, 'Craft a Stone Sword'), O.talk('bram', 'Show your work to Bram at the forge')],
    talks: {
      bram: [[
        { s: 'bram', t: 'So you’re the one Maren keeps going on about. Hmph. Show me your hands.' },
        { s: 'bram', t: '...Calluses already. Good. A stone pick and a blade — you’ve got the makings of a worker.' },
        { s: 'bram', t: 'Listen close: wood breaks, stone endures, but iron... iron remembers. That’s where we’re headed next.' },
        { s: 'bram', t: 'But not tonight. Night’s coming, and the Husks walk when the light runs low. You’ll want torches — coal glints black in the stone, often near the surface.' },
        { choice: [
          { t: 'What are the Husks?', r: [{ s: 'bram', t: 'Folk who wandered too far into the dark and never came back. The Void hollowed them out. Don’t let them get close.' }] },
          { t: 'I’m not afraid of the dark.', r: [{ s: 'bram', t: 'Then you’re a fool. Fear is what keeps you breathing out here. Respect the dark, and it’ll mostly leave you be.' }] },
        ] },
        { s: 'bram', t: 'Light your way. Build walls around you. And if you find a Woolback, its fleece makes a fine Bedroll — sleep through the dark if you can.' },
      ]],
    },
  },
  {
    num: 'III', title: 'The Long Night', blurb: 'When the light runs low, the hollow ones walk.',
    objectives: [O.collect(I.coal, 4, 'Collect coal'), O.craft(B.torch, 8, 'Craft torches'), O.flag('dawn', 'Survive the night (or sleep in a Bedroll)'), O.talk('maren', 'Return to Elder Maren at dawn')],
    talks: {
      maren: [[
        { s: 'maren', t: 'You made it through. Every dawn is a small victory now.' },
        { s: 'maren', t: 'Did you see? Another star went out last night. The one we called Elsin’s Lantern.' },
        { s: 'maren', t: 'My grandmother told me of the Warden of the Seal — a guardian forged at the dawn of the world to keep the Void locked away beyond the sky.' },
        { s: 'maren', t: 'If the stars are dying, then the Seal is breaking. And if the Seal breaks...' },
        { s: 'maren', t: 'No. One step at a time. Go to Bram — he will teach you to work iron. Strong tools, stronger armour. You will need both.' },
      ]],
    },
  },
  {
    num: 'IV', title: 'Iron Will', blurb: 'Iron remembers the hand that shaped it.',
    objectives: [O.craft(B.furnace, 1, 'Build a Furnace'), O.collect(I.raw_iron, 6, 'Mine iron ore'), O.smelt(I.iron_ingot, 6, 'Smelt iron ingots'), O.craft(I.iron_pickaxe, 1, 'Forge an Iron Pickaxe'), O.craft([I.iron_helmet, I.iron_chestplate, I.iron_leggings, I.iron_boots], 1, 'Forge a piece of iron armour'), O.talk('bram', 'Return to Bram')],
    talks: {
      bram: [[
        { s: 'bram', t: 'Now THAT is a proper tool. Feel the weight of it? That’s purpose.' },
        { s: 'bram', t: 'You’ve earned the truth, so here it is plain, since Maren won’t say it: we need a Rift-walker.' },
        { s: 'bram', t: 'Long ago, travellers crossed between the realms through Rifts — gates of obsidian, bound with iron and a diamond heart.' },
        { s: 'bram', t: 'Wren knows the deep places better than any of us. Find her at the watchtower to the north. She’s been mapping caves since she could walk.' },
      ]],
    },
  },
  {
    num: 'V', title: 'Into the Deep', blurb: 'Diamonds sleep where the light has never been.',
    objectives: [O.talk('wren', 'Find Wren at the northern watchtower'), O.depth(16, 'Descend below depth 16'), O.mine(B.diamond_ore, 5, 'Mine diamonds'), O.craft(I.diamond_pickaxe, 1, 'Craft a Diamond Pickaxe'), O.collect(B.obsidian, 4, 'Collect obsidian'), O.talk('wren', 'Return to Wren')],
    talks: {
      wren: [
        [
          { s: 'wren', t: 'Ho there! You must be the Wakeborn. I’m Wren — scout, cartographer, and the only one here mad enough to go caving for fun.' },
          { s: 'wren', t: 'Bram sent you? Then you’re after diamonds and obsidian. Rift-stuff! Ha — I knew this day would come.' },
          { s: 'wren', t: 'Diamonds sleep deep, below depth sixteen, near the bedrock. Look for pale blue glints in the stone. Use an iron pick or better.' },
          { s: 'wren', t: 'Obsidian forms where lava cools — deep caves, beside the molten lakes. Only a diamond pick can cut it.' },
          { s: 'wren', t: 'A trick: let water flow onto lava and it hardens into obsidian. Just... don’t fall in. Lava doesn’t give second chances.' },
          { s: 'wren', t: 'Bring torches. Lots of them. And come back alive, yes? I hate redrawing maps without people on them.' },
        ],
        [
          { s: 'wren', t: 'You did it! Diamonds AND obsidian. You are officially the most dangerous person I know.' },
          { s: 'wren', t: 'Here’s what my old maps say: an Ember Rift Stone. Obsidian at the corners, iron between, a diamond at its heart.' },
          { s: 'wren', t: 'Place it, then wake it with your hand. It will tear open a gate to the Cinderlands — where the sun’s fallen fire, Sunfire, sleeps in the burning stone.' },
          { s: 'wren', t: 'And... if you meet a woman with horns and ember eyes, her name is Ashka. She left Hearthstead years ago. Tell her Wren still keeps her map.' },
        ],
      ],
    },
  },
  {
    num: 'VI', title: 'The Ember Rift', blurb: 'Some doors should never be opened. This one must be.',
    objectives: [O.craft(B.ember_rift_stone, 1, 'Craft an Ember Rift Stone'), O.flag('rift_ember', 'Place the Rift Stone and activate it', false), O.enter(DIM_CINDER, 'Step through into the Cinderlands')],
    talks: {},
  },
  {
    num: 'VII', title: 'Trial by Fire', blurb: 'The heat here does not burn. It remembers.',
    objectives: [O.talk('ashka', 'Find Ashka near the rift'), O.collect(I.raw_sunfire, 6, 'Gather raw Sunfire'), O.smelt(I.sunfire_ingot, 6, 'Smelt Sunfire ingots'), O.collect(I.wisp_essence, 4, 'Collect Wisp Essence from Blazing Wisps'), O.craft(I.sunfire_sword, 1, 'Forge a Sunfire Sword'), O.talk('ashka', 'Return to Ashka')],
    talks: {
      ashka: [
        [
          { s: 'ashka', t: 'Another fool from the green world. Turn back while your skin is still your own.' },
          { choice: [
            { t: 'Wren still keeps your map.', r: [{ s: 'ashka', t: '...Wren. Of course she does. Stubborn as bedrock, that one.' }, { s: 'ashka', t: 'Fine. For her sake, I will help you.' }] },
            { t: 'I’m here for the Sunfire.', r: [{ s: 'ashka', t: 'Everyone comes for the Sunfire. Most leave as ash. But you carry the Lumen — I can see it burning in your chest.' }] },
          ] },
          { s: 'ashka', t: 'Sunfire ore glows gold within the cinderrock. Only a diamond pick will free it. The Ashen Brutes carry raw Sunfire too, if you are brave.' },
          { s: 'ashka', t: 'Cinderrock makes a furnace as well as any cobblestone. Smelt what you find.' },
          { s: 'ashka', t: 'The Blazing Wisps are made of what is left of fallen stars. Strike them down and gather their essence — you’ll need it to pierce the Veil.' },
          { s: 'ashka', t: 'And forge yourself a Sunfire blade. Where you are going, nothing less will cut.' },
        ],
        [
          { s: 'ashka', t: 'A Sunfire blade... I haven’t seen one in a hundred years. It suits you.' },
          { s: 'ashka', t: 'Now hear me. The Voidwarden is no mere monster. It WAS the guardian — the Warden of the Seal. The Void hollowed it out, and now it drinks the stars to feed its hunger.' },
          { s: 'ashka', t: 'In the Voidreach it is bound to four Anchor Crystals atop great pillars. While they stand, nothing can harm it. Shatter them first.' },
          { s: 'ashka', t: 'Craft a Void Rift Stone: Sunfire at the corners, Wisp Essence between, a diamond at its heart. And a bow if you can — those crystals sit high.' },
          { s: 'ashka', t: 'Go, Wakeborn. Give the stars back their light.' },
        ],
      ],
    },
  },
  {
    num: 'VIII', title: 'Beyond the Veil', blurb: 'Past the edge of the sky, the silence waits.',
    objectives: [O.craft(B.void_rift_stone, 1, 'Craft a Void Rift Stone'), O.craft(I.bow, 1, 'Craft a Bow (recommended)', true), O.collect(I.arrow, 16, 'Gather arrows (recommended)'), O.flag('rift_void', 'Place and activate the Void Rift Stone', false), O.enter(DIM_VOID, 'Enter the Voidreach')],
    talks: {},
  },
  {
    num: 'IX', title: 'The Voidwarden', blurb: 'Not with hatred — with light.',
    objectives: [O.talk('aurelian', 'Speak with the spectral figure'), O.kill('crystal', 4, 'Shatter the Anchor Crystals'), O.kill('warden', 1, 'Defeat the Voidwarden'), O.flag('home', 'Step into the Homeward Rift', true)],
    talks: {
      aurelian: [[
        { s: 'aurelian', t: '...You can see me? Then the Lumen chose well.' },
        { s: 'aurelian', t: 'I am Aurelian — or the echo of him. I was the first Rift-walker. The Warden was my companion, once. My friend.' },
        { s: 'aurelian', t: 'When the Void rose, it begged me to seal it away together with the darkness. I could not do it. And the Void took us both.' },
        { choice: [
          { t: 'Can the Warden be saved?', r: [{ s: 'aurelian', t: 'If you break its chains, what remains of it may finally rest. That is the only mercy left to give.' }] },
          { t: 'Then I’ll end this.', r: [{ s: 'aurelian', t: 'Then end it well. Not with hatred — with light.' }] },
        ] },
        { s: 'aurelian', t: 'Four Anchor Crystals feed it from the pillars. Shatter them, and its shield will fall. Arrows fly true here.' },
        { s: 'aurelian', t: 'Wounded, it will dive to crush you. When it lands, it is vulnerable — strike then, with everything you have.' },
        { s: 'aurelian', t: 'Go. I will be watching.' },
      ]],
    },
  },
];
// ensure the optional arrows objective is optional
CHAPTERS[7].objectives[2].optional = true;

const IDLE_LINES = {
  maren: ['The Hearthfire remembers every soul who has sat beside it.', 'Press J to open your Chronicle Journal — every lesson you learn is written there.', 'Rest when you can. The world will still need saving in the morning.', 'My grandmother used to say the stars are only sleeping. I hope she was right.'],
  bram: ['Need a furnace? Eight cobblestones in a ring. Simplest magic there is.', 'A dull pick is a dangerous pick. Mind your tool’s wear.', 'Find a Bloomhog and roast it. Best meal in three realms.', 'Iron armour won’t make you brave. But it helps.'],
  wren: ['Caves are just mountains turned inside out!', 'Gravel sometimes hides flint. Flint, a stick and a feather make arrows.', 'I once saw a Mossdeer with flowers growing in its antlers. Most beautiful thing in the world.', 'Lost? Follow the light of the Hearthfire home.'],
  ashka: ['The heat here does not burn. It remembers.', 'Mind the magma crust — it scorches anyone who doesn’t step softly. Sneak across it.', 'Brutes are slow. Do not be.', 'Ashsand drags at your feet. Keep moving.'],
  aurelian: ['The crystals hum with stolen starlight.', 'It was kind, once. Remember that.', 'Every star you return is a name remembered.'],
};
const POSTGAME_LINES = {
  maren: ['Look at the sky... You did this. Rest now, Wakeborn — the world is yours to build.'],
  bram: ['Heh. Forged a legend, didn’t I? Well. Helped.'],
  wren: ['I had to make a whole new map. With stars on it!'],
};

const GUIDE = [
  ['Getting Started', 'Punch trees (hold Left Mouse) to collect logs. Open your inventory with E and turn logs into planks in the 2×2 grid. Four planks make a Crafting Table. Place it and use it (Right Mouse) for 3×3 recipes.'],
  ['First Tools', 'Planks over two sticks make tools: a Pickaxe needs three material across the top. Mine stone with a wooden pickaxe to get cobblestone, then craft stone tools. Use the Recipe Book in any crafting screen to auto-fill recipes.'],
  ['Surviving the Night', 'Coal ore shows black flecks in stone. Coal over a stick makes 4 torches. Hostile creatures spawn in darkness — light up your shelter. Wool from Woolbacks plus planks makes a Bedroll; sleep at night to skip to dawn and set your spawn.'],
  ['Iron Age', 'Eight cobblestones in a ring make a Furnace. Put raw ore in the top slot and fuel (coal, wood) below. Iron ingots make iron tools and armour. Wear armour by dropping it into the armour slots in your inventory.'],
  ['The Deep', 'Diamonds appear below depth 16. You need an iron pickaxe to mine them. Obsidian forms near deep lava and needs a diamond pickaxe. Pour water onto lava by breaking blocks to make more obsidian.'],
  ['The Ember Rift', 'Ember Rift Stone: obsidian in the four corners, iron ingots on the four sides, a diamond in the centre. Place it, then Right-Click it to open a gate to the Cinderlands. Stand inside the swirling rift to travel.'],
  ['The Cinderlands', 'Sunfire Ore glows gold in cinderrock (diamond pickaxe required). Ashen Brutes drop raw Sunfire. Blazing Wisps drop Wisp Essence. Smelt Sunfire in a furnace; cinderrock can build one. Sunfire gear is the strongest in the game.'],
  ['Beyond the Veil', 'Void Rift Stone: Sunfire ingots in the corners, Wisp Essence on the sides, a diamond in the centre. Craft a Bow (3 sticks + 3 string) and arrows (flint + stick + feather). String comes from Gloomspiders, feathers from Clucklings.'],
  ['The Voidwarden', 'Four Anchor Crystals on tall pillars shield the boss. Shoot them with arrows or build up and strike them. Once the shield is down, the Warden periodically dives and lands — hit it hard while it is grounded. Then step into the Homeward Rift.'],
];

// ---------------------------------------------------------------------------
//  Village of Hearthstead
// ---------------------------------------------------------------------------
const VILLAGE_NOISE = new Noise(7);
function buildVillage(gen, cx, cz) {
  const blocks = new Map();
  const put = (x, y, z, id) => blocks.set((cx + x) + ',' + y + ',' + (cz + z), id);
  const h0 = gen.heightAt(cx, cz);
  const base = Math.max(SEA + 1, h0);
  const R = 20;
  // terraform plaza
  const terraform = [];
  for (let z = -R - 6; z <= R + 6; z++) for (let x = -R - 6; x <= R + 6; x++) {
    const d = Math.sqrt(x * x + z * z) + VILLAGE_NOISE.n2(x * 0.2, z * 0.2) * 2;
    if (d > R + 6) continue;
    const nat = gen.heightAt(cx + x, cz + z);
    const t = smoothstep(R - 4, R + 6, d);
    const hh = Math.round(lerp(base, nat, t));
    terraform.push([x, z, hh, t < 1]);
  }
  for (const [x, z, hh, inside] of terraform) {
    if (!inside) continue;
    for (let y = Math.min(hh, base) - 4; y <= hh; y++) put(x, y, z, y === hh ? B.grass : y > hh - 3 ? B.dirt : B.stone);
    for (let y = hh + 1; y <= hh + 24; y++) put(x, y, z, 0);
  }
  const Y = base + 1; // ground level for buildings
  const line = (x0, z0, x1, z1, id) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)); for (let i = 0; i <= n; i++) { const x = Math.round(lerp(x0, x1, i / n)), z = Math.round(lerp(z0, z1, i / n)); put(x, Y - 1, z, id); put(x + (Math.abs(z1 - z0) > Math.abs(x1 - x0) ? 1 : 0), Y - 1, z + (Math.abs(z1 - z0) > Math.abs(x1 - x0) ? 0 : 1), id); } };
  // paths
  line(0, 0, 12, 0, B.gravel); line(0, 0, -11, 1, B.gravel); line(0, 0, 0, -12, B.gravel); line(0, 0, -6, 10, B.gravel); line(0, 0, 9, -9, B.gravel);
  // --- the Hearthfire ---
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    const ring = Math.max(Math.abs(x), Math.abs(z)) === 2;
    put(x, Y - 1, z, ring ? B.stone_bricks : B.smooth_stone);
    if (ring && (Math.abs(x) + Math.abs(z)) % 2 === 0) put(x, Y, z, B.stone_bricks);
  }
  put(0, Y, 0, B.magma); put(0, Y + 1, 0, B.glow_lamp); put(0, Y + 2, 0, B.lumen_crystal);
  for (const [x, z] of [[2, 2], [-2, 2], [2, -2], [-2, -2]]) put(x, Y + 1, z, B.torch);
  // benches (logs)
  for (const [x, z] of [[4, 1], [4, -1], [-4, 1], [-4, -1]]) put(x, Y, z, B.oak_log);
  // --- house builder ---
  const house = (ox, oz, w, d, wall, corner, roof, floor, wallH, doorSide) => {
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      put(ox + x, Y - 1, oz + z, floor);
      const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
      const cornerP = (x === 0 || x === w - 1) && (z === 0 || z === d - 1);
      for (let y = 0; y < wallH; y++) {
        if (!edge) { put(ox + x, Y + y, oz + z, 0); continue; }
        let id = cornerP ? corner : wall;
        if (y === 1 && !cornerP && ((x === 0 || x === w - 1) ? z % 2 === 0 && z > 0 && z < d - 1 : x % 2 === 0 && x > 0 && x < w - 1)) id = B.glass;
        put(ox + x, Y + y, oz + z, id);
      }
    }
    // door
    const [dx, dz] = doorSide;
    put(ox + dx, Y, oz + dz, 0); put(ox + dx, Y + 1, oz + dz, 0);
    // stepped roof
    for (let l = 0; l <= Math.ceil(Math.min(w, d) / 2); l++) for (let x = -1 + l; x <= w - l; x++) for (let z = -1 + l; z <= d - l; z++) {
      if (x === -1 + l || z === -1 + l || x === w - l || z === d - l) put(ox + x, Y + wallH + l, oz + z, roof);
      else if (l === Math.ceil(Math.min(w, d) / 2)) put(ox + x, Y + wallH + l, oz + z, roof);
      else put(ox + x, Y + wallH + l, oz + z, 0);
    }
  };
  // Maren's lodge (east)
  house(10, -4, 9, 9, B.oak_planks, B.oak_log, B.pine_planks, B.oak_planks, 4, [0, 4]);
  for (let z = -3; z <= 3; z++) put(17, Y, z, B.bookshelf);
  put(17, Y + 1, -3, B.bookshelf); put(17, Y + 1, 3, B.bookshelf);
  put(14, Y + 3, 0, B.glow_lamp); put(16, Y, -3, B.crafting_table); put(16, Y, 3, B.chest);
  put(12, Y, 3, B.bedroll);
  // Bram's forge (west)
  house(-18, -3, 8, 8, B.stone_bricks, B.cobblestone, B.cobblestone, B.cobblestone, 4, [7, 3]);
  put(-17, Y, -2, B.furnace_lit); put(-16, Y, -2, B.furnace_lit); put(-15, Y, -2, B.furnace);
  put(-13, Y, -2, B.iron_block); put(-17, Y, 3, B.chest); put(-14, Y, 3, B.crafting_table);
  put(-16, Y + 3, 1, B.glow_lamp);
  for (let x = -12; x <= -9; x++) put(x, Y - 1, 1, B.smooth_stone);
  // Wren's watchtower (north)
  for (let y = -1; y < 11; y++) for (let x = -2; x <= 2; x++) for (let z = -16; z <= -12; z++) {
    const edge = Math.abs(x) === 2 || z === -16 || z === -12;
    const corner = Math.abs(x) === 2 && (z === -16 || z === -12);
    if (y === -1) { put(x, Y + y, z, B.cobblestone); continue; }
    if (corner) put(x, Y + y, z, B.pine_log);
    else if (edge && y < 9 && (y % 4 !== 2 || Math.abs(x) !== 2)) put(x, Y + y, z, B.pine_planks);
    else put(x, Y + y, z, 0);
    if (y === 9) put(x, Y + y, z, B.pine_planks);
    if (y === 10 && edge && !corner) put(x, Y + y, z, (x + z) % 2 ? B.pine_planks : 0);
  }
  for (let y = 0; y < 10; y++) put(0, Y + y, -13, B.ladder);
  put(0, Y, -12, 0); put(0, Y + 1, -12, 0);
  put(0, Y + 10, -14, B.glow_lamp); put(-1, Y + 10, -15, B.chest);
  // small cottages
  house(5, 7, 6, 5, B.birch_planks, B.birch_log, B.oak_planks, B.birch_planks, 3, [2, 0]);
  house(-14, 8, 6, 6, B.oak_planks, B.pine_log, B.pine_planks, B.oak_planks, 3, [3, 0]);
  put(7, Y, 9, B.bedroll); put(-12, Y, 11, B.bedroll);
  // farm & gourds
  for (let x = -6; x <= -2; x++) for (let z = 13; z <= 17; z++) put(x, Y - 1, z, (x + z) % 3 === 0 ? B.hay : B.dirt);
  for (const [x, z] of [[-5, 14], [-3, 16], [-4, 13], [-2, 15]]) put(x, Y, z, B.pumpkin);
  put(-7, Y, 13, B.hay); put(-7, Y + 1, 13, B.hay); put(-7, Y, 14, B.hay);
  // lamp posts along paths
  for (const [x, z] of [[7, 2], [-7, 3], [2, -8], [-3, 6], [6, -6]]) { put(x, Y, z, B.oak_log); put(x, Y + 1, z, B.oak_log); put(x, Y + 2, z, B.glow_lamp); }
  // flowers around
  const r = makeRng(cx * 31 + cz);
  for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = 6 + r() * 12, x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d); const k = (cx + x) + ',' + Y + ',' + (cz + z); if (!blocks.has(k) && !blocks.has((cx + x) + ',' + (Y - 1) + ',' + (cz + z)) === false) blocks.set(k, r.pick([B.flower_red, B.flower_yellow, B.flower_blue, B.tall_grass, B.tall_grass])); }
  // bucket by chunk
  const byChunk = new Map();
  for (const [k, id] of blocks) {
    const [x, y, z] = k.split(',').map(Number);
    const ck = chunkKey(x >> 4, z >> 4);
    if (!byChunk.has(ck)) byChunk.set(ck, []);
    byChunk.get(ck).push(x, y, z, id);
  }
  return {
    byChunk, Y, center: [cx, cz],
    npcs: { maren: [cx + 3.5, Y, cz + 2.5], bram: [cx - 8.5, Y, cz + 1.5], wren: [cx + 1.5, Y, cz - 9.5] },
    spawn: [cx + 0.5, Y, cz + 5.5],
    containers: [[cx + 16, Y, cz + 3], [cx - 17, Y, cz + 3], [cx - 1, Y + 10, cz - 15]],
  };
}

// ---------------------------------------------------------------------------
//  Story engine
// ---------------------------------------------------------------------------
class Story {
  constructor(game, state) {
    this.game = game;
    this.s = state || { chapter: 0, prog: [], talkIdx: {}, flags: {}, done: false, started: false, idle: {} };
    if (!this.s.prog.length) this.resetProgress();
    this.village = null;
    this.subs = [
      ['blockBroken', (id) => this.count('mine', id)],
      ['crafted', (id, n) => this.count('craft', id, n)],
      ['smelted', (id, n) => this.count('smelt', id, n)],
      ['pickup', (id, n) => this.count('collect', id, n)],
      ['mobKilled', (type) => this.count('kill', type)],
    ];
    for (const [e, f] of this.subs) Bus.on(e, f);
  }
  dispose() { for (const [e, f] of this.subs) Bus.off(e, f); }
  get ch() { return CHAPTERS[this.s.chapter]; }
  resetProgress() { this.s.prog = (CHAPTERS[this.s.chapter]?.objectives || []).map(() => 0); this.s.talkIdx = {}; }
  objDone(i) { const o = this.ch.objectives[i]; return this.s.prog[i] >= (o.n || 1); }
  gateOpen(i) { for (let j = 0; j < i; j++) { const o = this.ch.objectives[j]; if (!o.optional && !this.objDone(j)) return false; } return true; }
  activeIndex() { if (!this.ch) return -1; for (let i = 0; i < this.ch.objectives.length; i++) if (!this.objDone(i) && !this.ch.objectives[i].optional) return i; return -1; }
  count(kind, key, n = 1) {
    if (this.s.done || !this.ch || !this.game.storyMode) return;
    this.ch.objectives.forEach((o, i) => {
      if (o.t !== kind || this.objDone(i)) return;
      if (o.gate && !this.gateOpen(i)) return;
      const match = kind === 'kill' ? o.types.includes(key) : o.ids.includes(key);
      if (!match) return;
      this.s.prog[i] = Math.min(o.n || 1, this.s.prog[i] + n);
      this.onProgress(i);
    });
  }
  setFlag(flag) {
    this.s.flags[flag] = true;
    if (!this.ch || !this.game.storyMode) return;
    this.ch.objectives.forEach((o, i) => { if (o.t === 'flag' && o.flag === flag && !this.objDone(i) && (!o.gate || this.gateOpen(i))) { this.s.prog[i] = 1; this.onProgress(i); } });
  }
  onProgress(i) {
    const o = this.ch.objectives[i];
    this.game.ui.updateObjectives();
    if (this.objDone(i)) {
      audio.play('quest', null, 0.7);
      this.game.ui.toast('Objective Complete', o.text, 'quest');
      this.checkChapter();
    }
  }
  tick(dt) {
    if (!this.game.storyMode || this.s.done || !this.ch) return;
    const g = this.game, p = g.player;
    this.ch.objectives.forEach((o, i) => {
      if (this.objDone(i)) return;
      if (o.gate && !this.gateOpen(i)) return;
      if (o.t === 'depth' && g.world.dim === DIM_OVERWORLD && p.y < o.y) { this.s.prog[i] = 1; this.onProgress(i); }
      if (o.t === 'enter' && g.world.dim === o.dim) { this.s.prog[i] = 1; this.onProgress(i); }
      if (o.t === 'collect') { // also count what is already in the inventory
        const have = p.inventory.countAny(o.ids);
        if (have > this.s.prog[i]) { this.s.prog[i] = Math.min(o.n, have); g.ui.updateObjectives(); if (this.objDone(i)) this.onProgress(i); }
      }
    });
  }
  checkChapter() {
    if (!this.ch.objectives.every((o, i) => o.optional || this.objDone(i))) return;
    const finished = this.ch;
    this.game.ui.toast('Chapter Complete', `${finished.num} — ${finished.title}`, 'chapter');
    this.s.chapter++;
    if (this.s.chapter >= CHAPTERS.length) { this.s.done = true; this.game.ui.updateObjectives(); return; }
    this.resetProgress();
    setTimeout(() => { this.game.ui.chapterCard(this.ch); this.game.ui.updateObjectives(); }, 2600);
  }
  markerFor(npcId) {
    if (!this.game.storyMode || this.s.done || !this.ch) return null;
    const i = this.ch.objectives.findIndex((o, k) => o.t === 'talk' && o.npc === npcId && !this.objDone(k));
    if (i < 0) return null;
    return this.gateOpen(i) ? '!' : null;
  }
  talk(npc) {
    const id = npc.npcId, g = this.game;
    npc.talking = true; npc.waveT = 0.8;
    const done = () => { npc.talking = false; };
    audio.play('npc', [npc.x, npc.y + 1.6, npc.z], 1, 0.9 + Math.random() * 0.2);
    if (this.game.storyMode && !this.s.done && this.ch) {
      const i = this.ch.objectives.findIndex((o, k) => o.t === 'talk' && o.npc === id && !this.objDone(k) && this.gateOpen(k));
      if (i >= 0) {
        const talks = this.ch.talks[id] || [];
        const n = this.ch.objectives.slice(0, i).filter(o => o.t === 'talk' && o.npc === id).length;
        const lines = talks[n] || talks[talks.length - 1] || [{ s: id, t: '...' }];
        g.ui.dialogue(lines, () => { done(); this.s.prog[i] = 1; this.onProgress(i); });
        return;
      }
    }
    const pool = (this.s.done && POSTGAME_LINES[id]) || IDLE_LINES[id] || ['...'];
    const k = (this.s.idle[id] = ((this.s.idle[id] ?? -1) + 1) % pool.length);
    // hint about the current objective
    const lines = [{ s: id, t: pool[k] }];
    const ai = this.activeIndex();
    if (this.game.storyMode && !this.s.done && ai >= 0 && Math.random() < 0.6) lines.push({ s: id, t: 'Remember: ' + this.ch.objectives[ai].text.toLowerCase() + '. Your journal (J) has the details.' });
    g.ui.dialogue(lines, done);
  }
  nearVillage(x, z) { if (!this.village) return false; const [cx, cz] = this.village.center; return Math.hypot(x - cx, z - cz) < 30; }
  serialize() { return this.s; }
}
