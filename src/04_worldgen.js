// ============================================================================
//  04_worldgen.js — terrain generators: Overworld, Cinderlands, Voidreach
// ============================================================================

const SEA = 48;
const DIM_OVERWORLD = 0, DIM_CINDER = 1, DIM_VOID = 2;
const DIM_NAMES = ['The Overworld', 'The Cinderlands', 'The Voidreach'];

const BIOME = { OCEAN: 0, BEACH: 1, PLAINS: 2, FOREST: 3, BIRCH: 4, TAIGA: 5, SNOWY: 6, DESERT: 7, MOUNTAINS: 8 };
const BIOME_NAMES = ['Ocean', 'Beach', 'Meadow Plains', 'Old Forest', 'Silverbirch Grove', 'Pine Taiga', 'Frostwood', 'Sunscorch Desert', 'Stonecrown Peaks'];
const BIOME_TINT = [
  [0.9, 1, 0.85], [1, 1, 0.85], [1, 1, 1], [0.86, 0.98, 0.82], [1.05, 1.04, 0.86], [0.78, 0.94, 0.86], [0.75, 0.9, 0.92], [1.1, 0.95, 0.7], [0.82, 0.92, 0.84],
];

function idx(x, y, z) { return x | (z << 4) | (y << 8); }

// helper to write into chunk-local coords from world coords
function cset(chunk, wx, y, wz, id, onlyAir = false) {
  const lx = wx - chunk.cx * 16, lz = wz - chunk.cz * 16;
  if (lx < 0 || lz < 0 || lx > 15 || lz > 15 || y < 0 || y >= HEIGHT) return;
  const i = idx(lx, y, lz);
  if (onlyAir) { const cur = chunk.blocks[i]; if (cur !== 0 && cur !== B.tall_grass && !(BLOCKS[cur].render === R_CUTOUT && BLOCKS[cur].sway)) return; }
  chunk.blocks[i] = id;
}
function cget(chunk, wx, y, wz) {
  const lx = wx - chunk.cx * 16, lz = wz - chunk.cz * 16;
  if (lx < 0 || lz < 0 || lx > 15 || lz > 15 || y < 0 || y >= HEIGHT) return -1;
  return chunk.blocks[idx(lx, y, lz)];
}

// ----------------------------------------------------------------------------
//  Tree builders (write only within the chunk being generated)
// ----------------------------------------------------------------------------
function treeOak(ch, x, y, z, r, big) {
  const h = big ? r.int(6, 8) : r.int(4, 6);
  for (let k = 0; k < h; k++) cset(ch, x, y + k, z, B.oak_log);
  const top = y + h;
  for (let dy = -3; dy <= 1; dy++) {
    const rad = dy <= -2 ? 2 : dy === -1 ? 2 : 1;
    for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
      if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === 1 || rand3(x + dx, top + dy, z + dz, 7) < 0.5)) continue;
      cset(ch, x + dx, top + dy, z + dz, B.oak_leaves, true);
    }
  }
  if (big) { // branches
    for (const [bx, bz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rand3(x, bx, bz, 3) < 0.5) {
      cset(ch, x + bx * 2, top - 2, z + bz * 2, B.oak_log);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 0; dy++) cset(ch, x + bx * 3 + dx, top - 1 + dy, z + bz * 3 + dz, B.oak_leaves, true);
    }
  }
}
function treeBirch(ch, x, y, z, r) {
  const h = r.int(5, 7);
  for (let k = 0; k < h; k++) cset(ch, x, y + k, z, B.birch_log);
  const top = y + h;
  for (let dy = -3; dy <= 1; dy++) {
    const rad = dy >= 0 ? 1 : 2;
    for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
      if (Math.abs(dx) === rad && Math.abs(dz) === rad && rand3(x + dx, top + dy, z + dz, 9) < 0.6) continue;
      cset(ch, x + dx, top + dy, z + dz, B.birch_leaves, true);
    }
  }
}
function treePine(ch, x, y, z, r, snowy) {
  const h = r.int(7, 11);
  for (let k = 0; k < h; k++) cset(ch, x, y + k, z, B.pine_log);
  const top = y + h;
  cset(ch, x, top, z, B.pine_leaves, true); cset(ch, x, top + 1, z, B.pine_leaves, true);
  let rad = 1;
  for (let dy = 0; dy >= -(h - 3); dy--) {
    const rr = (dy % 2 === 0) ? rad : Math.max(1, rad - 1);
    for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) {
      if (Math.abs(dx) + Math.abs(dz) > rr + (rr > 1 ? 1 : 0)) continue;
      if (dx === 0 && dz === 0) continue;
      cset(ch, x + dx, top + dy, z + dz, B.pine_leaves, true);
    }
    if (dy % 2 === 0 && rad < 3) rad++;
  }
}
function treeEmber(ch, x, y, z, r) {
  const h = r.int(5, 9);
  for (let k = 0; k < h; k++) cset(ch, x, y + k, z, B.ember_stem);
  const top = y + h;
  const rad = r.int(2, 3);
  for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
    const d = dx * dx + dz * dz;
    if (d > rad * rad + 1) continue;
    cset(ch, x + dx, top, z + dz, B.ember_cap, true);
    if (d <= (rad - 1) * (rad - 1) + 1) cset(ch, x + dx, top + 1, z + dz, B.ember_cap, true);
    if (d >= rad * rad - 1 && rand3(x + dx, top, z + dz, 4) < 0.55) {
      const hang = 1 + (hash3(x + dx, top, z + dz) % 3);
      for (let k = 1; k <= hang; k++) cset(ch, x + dx, top - k, z + dz, B.ember_cap, true);
    }
  }
}

// ----------------------------------------------------------------------------
//  Overworld
// ----------------------------------------------------------------------------
class OverworldGen {
  constructor(seed) {
    this.seed = seed;
    this.n1 = new Noise(seed); this.n2 = new Noise(seed + 1); this.n3 = new Noise(seed + 2);
    this.n4 = new Noise(seed + 3); this.n5 = new Noise(seed + 4); this.cave = new Noise(seed + 5); this.cave2 = new Noise(seed + 6);
    this.dim = DIM_OVERWORLD;
  }
  climate(x, z) {
    const t = this.n4.fbm2(x * 0.0011 + 500, z * 0.0011, 3) * 1.4;
    const h = this.n5.fbm2(x * 0.0013 - 300, z * 0.0013, 3) * 1.4;
    return [t, h];
  }
  columnInfo(x, z) {
    const c = this.n1.fbm2(x * 0.0014, z * 0.0014, 4) * 1.3 + 0.12;
    const e = this.n2.fbm2(x * 0.0065 + 100, z * 0.0065, 4);
    const m = this.n3.ridged2(x * 0.0042, z * 0.0042, 4);
    const mMask = smoothstep(0.18, 0.6, c + this.n2.n2(x * 0.0021, z * 0.0021) * 0.35);
    let h = SEA + c * 20 + e * (6 + mMask * 6) + mMask * Math.pow(m, 2.4) * 62;
    if (c < -0.15) h = SEA + c * 26 + e * 4; // ocean basins
    h = clamp(Math.floor(h), 4, HEIGHT - 12);
    const [t, hum] = this.climate(x, z);
    let biome;
    if (h < SEA - 1) biome = BIOME.OCEAN;
    else if (h <= SEA + 1 && mMask < 0.4) biome = t < -0.3 ? BIOME.SNOWY : BIOME.BEACH;
    else if (mMask > 0.55 && h > 80) biome = BIOME.MOUNTAINS;
    else if (t > 0.32 && hum < 0.05) biome = BIOME.DESERT;
    else if (t < -0.32) biome = BIOME.SNOWY;
    else if (t < -0.08) biome = BIOME.TAIGA;
    else if (hum > 0.22) biome = t > 0.12 ? BIOME.BIRCH : BIOME.FOREST;
    else biome = BIOME.PLAINS;
    return { h, biome, t, hum, mMask };
  }
  heightAt(x, z) { return this.columnInfo(x, z).h; }

  fill(ch) {
    const bx = ch.cx * 16, bz = ch.cz * 16, blocks = ch.blocks;
    const cols = new Array(256);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const info = this.columnInfo(bx + x, bz + z); cols[z * 16 + x] = info;
      const tint = BIOME_TINT[info.biome];
      ch.tint[(z * 16 + x) * 3] = tint[0] * 255 / 1.2; ch.tint[(z * 16 + x) * 3 + 1] = tint[1] * 255 / 1.2; ch.tint[(z * 16 + x) * 3 + 2] = tint[2] * 255 / 1.2;
      ch.biome[z * 16 + x] = info.biome;
      const h = info.h, b = info.biome;
      let top, fillB, depth = 3 + (hash3(bx + x, 0, bz + z, 11) % 2);
      switch (b) {
        case BIOME.OCEAN: top = h < SEA - 8 ? (rand3(bx + x, 1, bz + z) < 0.5 ? B.gravel : B.sand) : B.sand; fillB = B.sand; if (this.n2.n2((bx + x) * 0.05, (bz + z) * 0.05) > 0.55) top = fillB = B.clay; break;
        case BIOME.BEACH: top = B.sand; fillB = B.sand; break;
        case BIOME.DESERT: top = B.sand; fillB = B.sand; depth = 5; break;
        case BIOME.SNOWY: top = B.snowy_grass; fillB = B.dirt; break;
        case BIOME.MOUNTAINS: top = h > 104 ? B.snow : h > 92 ? B.stone : B.grass; fillB = h > 92 ? B.stone : B.dirt; break;
        default: top = B.grass; fillB = B.dirt;
      }
      if (h < SEA && top === B.grass) top = B.dirt;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0) id = B.bedrock;
        else if (y < 4 && rand3(bx + x, y, bz + z, 1) < 0.5 - y * 0.12) id = B.bedrock;
        else if (y === h) id = top;
        else if (y > h - depth) id = fillB;
        else if (b === BIOME.DESERT && y > h - depth - 4) id = B.sandstone;
        else id = y < 20 && this.n3.n3((bx + x) * 0.05, y * 0.1, (bz + z) * 0.05) > 0.25 ? B.shale : B.stone;
        blocks[idx(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) blocks[idx(x, y, z)] = y === SEA && b === BIOME.SNOWY ? B.ice : B.water;
    }
    this.carveCaves(ch, cols);
    this.ores(ch);
    this.decorate(ch, cols);
  }

  carveCaves(ch, cols) {
    // low-res sampled 3D noise, trilinear interpolated
    const bx = ch.cx * 16, bz = ch.cz * 16, S = 4, NY = 24; // y up to 96
    const gx = 5, gy = NY + 1;
    const A = new Float32Array(gx * gx * gy), Bv = new Float32Array(gx * gx * gy), C = new Float32Array(gx * gx * gy);
    for (let iy = 0; iy < gy; iy++) for (let iz = 0; iz < gx; iz++) for (let ix = 0; ix < gx; ix++) {
      const wx = bx + ix * S, wy = iy * S, wz = bz + iz * S, k = (iy * gx + iz) * gx + ix;
      A[k] = this.cave.n3(wx * 0.022, wy * 0.04, wz * 0.022);
      Bv[k] = this.cave2.n3(wx * 0.022, wy * 0.04, wz * 0.022);
      C[k] = this.cave.n3(wx * 0.012 + 300, wy * 0.025, wz * 0.012);
    }
    const sample = (arr, x, y, z) => {
      const fx = x / S, fy = y / S, fz = z / S;
      const x0 = Math.floor(fx), y0 = Math.min(Math.floor(fy), gy - 2), z0 = Math.floor(fz);
      const tx = fx - x0, ty = fy - y0, tz = fz - z0;
      const g = (a, b, c) => arr[((y0 + b) * gx + (z0 + c)) * gx + (x0 + a)];
      const x00 = lerp(g(0, 0, 0), g(1, 0, 0), tx), x10 = lerp(g(0, 1, 0), g(1, 1, 0), tx);
      const x01 = lerp(g(0, 0, 1), g(1, 0, 1), tx), x11 = lerp(g(0, 1, 1), g(1, 1, 1), tx);
      return lerp(lerp(x00, x10, ty), lerp(x01, x11, ty), tz);
    };
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const info = cols[z * 16 + x];
      const maxY = Math.min(info.h, NY * S - 1);
      const underwater = info.h < SEA + 2;
      for (let y = 4; y <= maxY; y++) {
        if (underwater && y > info.h - 6) continue;
        const a = sample(A, x, y, z), b = sample(Bv, x, y, z);
        const worm = a * a + b * b < 0.012 + (y < 40 ? 0.006 : 0);
        const cavern = y < 50 && sample(C, x, y, z) > 0.58 - (50 - y) * 0.002;
        if (worm || cavern) {
          const i = idx(x, y, z);
          const cur = ch.blocks[i];
          if (cur === B.bedrock || cur === B.water) continue;
          ch.blocks[i] = y <= 10 ? B.lava : 0;
          // keep surface grass looking right
          if (y === info.h - 1 && ch.blocks[idx(x, info.h, z)] === B.grass) { /* overhang ok */ }
        }
      }
      // fix dirt under removed grass
      const ti = idx(x, info.h, z);
      if (ch.blocks[ti] === 0) { /* surface was carved: cave mouth */ }
    }
  }

  ores(ch) {
    const r = makeRng(hash3(ch.cx, 77, ch.cz, this.seed));
    const vein = (id, count, size, ymin, ymax, replace = [B.stone, B.shale]) => {
      for (let i = 0; i < count; i++) {
        let x = r.int(0, 15), y = r.int(ymin, ymax), z = r.int(0, 15);
        const n = r.int(Math.max(1, size - 2), size);
        for (let k = 0; k < n; k++) {
          if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 0 && y < HEIGHT) {
            const j = idx(x, y, z); if (replace.includes(ch.blocks[j])) ch.blocks[j] = id;
          }
          const d = r.int(0, 5); if (d === 0) x++; else if (d === 1) x--; else if (d === 2) z++; else if (d === 3) z--; else if (d === 4) y++; else y--;
        }
      }
    };
    vein(B.coal_ore, 14, 9, 8, 110);
    vein(B.copper_ore, 8, 7, 24, 80);
    vein(B.iron_ore, 12, 6, 4, 64);
    vein(B.gold_ore, 3, 6, 4, 32);
    vein(B.diamond_ore, 2, 5, 3, 16);
    vein(B.obsidian, 2, 5, 3, 18, [B.stone, B.shale, B.lava]);
    vein(B.gravel, 6, 12, 5, 90);
    vein(B.dirt, 6, 12, 5, 90);
    // obsidian crust where lava meets the cave ceiling
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = 5; y <= 11; y++) {
      const i = idx(x, y, z);
      if (ch.blocks[i] === B.lava && y === 10 && ch.blocks[idx(x, 11, z)] !== 0 && r() < 0.35) ch.blocks[i] = B.obsidian;
    }
  }

  decorate(ch, cols) {
    const bx = ch.cx * 16, bz = ch.cz * 16;
    // trees: consider positions in a margin around the chunk so canopies cross borders
    for (let wz = bz - 3; wz < bz + 19; wz++) for (let wx = bx - 3; wx < bx + 19; wx++) {
      const hv = rand3(wx, 0, wz, this.seed + 101);
      if (hv > 0.06) continue;
      const inside = wx >= bx && wx < bx + 16 && wz >= bz && wz < bz + 16;
      const info = inside ? cols[(wz - bz) * 16 + (wx - bx)] : this.columnInfo(wx, wz);
      const b = info.biome;
      let density = { [BIOME.PLAINS]: 0.004, [BIOME.FOREST]: 0.05, [BIOME.BIRCH]: 0.045, [BIOME.TAIGA]: 0.04, [BIOME.SNOWY]: 0.025, [BIOME.MOUNTAINS]: 0.006 }[b] || 0;
      if (hv > density) continue;
      if (info.h <= SEA || info.h > 100) continue;
      if (inside) { const g = ch.blocks[idx(wx - bx, info.h, wz - bz)]; if (g !== B.grass && g !== B.snowy_grass && g !== B.dirt) continue; }
      const r = makeRng(hash3(wx, info.h, wz, this.seed));
      const y = info.h + 1;
      if (b === BIOME.TAIGA || b === BIOME.SNOWY || b === BIOME.MOUNTAINS) treePine(ch, wx, y, wz, r, b === BIOME.SNOWY);
      else if (b === BIOME.BIRCH) (r() < 0.8 ? treeBirch : treeOak)(ch, wx, y, wz, r);
      else if (b === BIOME.FOREST) { const q = r(); if (q < 0.2) treeBirch(ch, wx, y, wz, r); else treeOak(ch, wx, y, wz, r, q > 0.85); }
      else treeOak(ch, wx, y, wz, r, r() < 0.3);
      if (inside) cset(ch, wx, info.h, wz, B.dirt);
    }
    // ground cover
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const info = cols[z * 16 + x], h = info.h, wx = bx + x, wz = bz + z;
      if (h + 1 >= HEIGHT) continue;
      const g = ch.blocks[idx(x, h, z)], above = ch.blocks[idx(x, h + 1, z)];
      if (above !== 0) continue;
      const v = rand3(wx, 5, wz, this.seed);
      if (g === B.grass) {
        const fl = this.n2.n2(wx * 0.08, wz * 0.08);
        if (v < (info.biome === BIOME.PLAINS ? 0.22 : 0.12)) ch.blocks[idx(x, h + 1, z)] = B.tall_grass;
        else if (v < 0.25 && fl > 0.35) ch.blocks[idx(x, h + 1, z)] = [B.flower_red, B.flower_yellow, B.flower_blue][hash3(wx, 1, wz) % 3];
        else if (v < 0.258 && info.biome === BIOME.FOREST) ch.blocks[idx(x, h + 1, z)] = B.mushroom;
        else if (v < 0.264 && (info.biome === BIOME.FOREST || info.biome === BIOME.TAIGA)) ch.blocks[idx(x, h + 1, z)] = B.berry_bush;
        else if (v < 0.2665 && info.biome === BIOME.PLAINS) ch.blocks[idx(x, h + 1, z)] = B.pumpkin;
      } else if (g === B.sand && info.biome === BIOME.DESERT) {
        if (v < 0.006 && x > 0 && x < 15 && z > 0 && z < 15) { const hh = 1 + (hash3(wx, 2, wz) % 3); for (let k = 1; k <= hh; k++) ch.blocks[idx(x, h + k, z)] = B.cactus; }
        else if (v < 0.02) ch.blocks[idx(x, h + 1, z)] = B.dead_bush;
      } else if (g === B.snowy_grass && v < 0.05) ch.blocks[idx(x, h + 1, z)] = B.tall_grass;
    }
    // ruins: a weathered watchtower with a loot chest
    const rr = makeRng(hash3(ch.cx, 999, ch.cz, this.seed));
    if (rr() < 0.025) {
      const x = rr.int(3, 12), z = rr.int(3, 12), info = cols[z * 16 + x];
      if (info.h > SEA + 1 && info.h < 100 && info.biome !== BIOME.OCEAN) this.ruin(ch, x, info.h, z, rr);
    }
    // surface boulders in mountains
    if (rr() < 0.15) { const x = rr.int(2, 13), z = rr.int(2, 13), info = cols[z * 16 + x]; if (info.biome === BIOME.MOUNTAINS || info.biome === BIOME.TAIGA) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) if (rr() < 0.75) cset(ch, ch.cx * 16 + x + dx, info.h + 1 + dy, ch.cz * 16 + z + dz, rr() < 0.5 ? B.mossy_cobblestone : B.cobblestone); }
  }

  ruin(ch, x, h, z, r) {
    const height = r.int(5, 9);
    for (let y = h - 1; y <= h + height; y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      const i = idx(x + dx, y, z + dz);
      if (y === h - 1 || y === h) { ch.blocks[i] = r() < 0.4 ? B.mossy_cobblestone : B.cobblestone; continue; }
      if (edge) {
        const decay = (y - h) / height;
        if (r() < 0.85 - decay * 0.6) ch.blocks[i] = r() < 0.35 ? B.mossy_stone_bricks : B.stone_bricks;
        else ch.blocks[i] = 0;
        if (dx === 0 && y === h + 1 && dz === -2) ch.blocks[i] = 0; // doorway
        if (dx === 0 && y === h + 2 && dz === -2) ch.blocks[i] = 0;
      } else ch.blocks[i] = 0;
    }
    ch.blocks[idx(x, h + 1, z + 1)] = B.chest;
    ch.blocks[idx(x - 1, h + 1, z - 1)] = B.torch;
    ch.lootChests.push([x + ch.cx * 16, h + 1, z + 1 + ch.cz * 16]);
  }

  findSpawn() {
    for (let r = 0; r < 400; r += 8) for (let a = 0; a < 8; a++) {
      const x = Math.round(Math.cos(a * Math.PI / 4) * r), z = Math.round(Math.sin(a * Math.PI / 4) * r);
      const info = this.columnInfo(x, z);
      if (info.h > SEA + 1 && info.h < 90 && info.biome !== BIOME.DESERT && info.biome !== BIOME.BEACH) return [x + 0.5, info.h + 1, z + 0.5];
    }
    return [0.5, this.heightAt(0, 0) + 2, 0.5];
  }
}

// ----------------------------------------------------------------------------
//  Cinderlands — a vast cavern world of embers and lava seas
// ----------------------------------------------------------------------------
const CINDER_LAVA = 26, CINDER_TOP = 100;
class CinderGen {
  constructor(seed) {
    this.seed = seed; this.dim = DIM_CINDER;
    this.n = new Noise(seed + 50); this.n2 = new Noise(seed + 51); this.n3 = new Noise(seed + 52);
  }
  density(x, y, z) {
    const base = this.n.fbm3(x * 0.018, y * 0.032, z * 0.018, 3);
    const floor = clamp((34 - y) / 18, 0, 2), ceil = clamp((y - (CINDER_TOP - 22)) / 14, 0, 2);
    const pillars = Math.max(0, this.n2.n2(x * 0.045, z * 0.045) - 0.55) * 3;
    return base + floor + ceil + pillars - 0.18;
  }
  zone(x, z) { const v = this.n3.n2(x * 0.006, z * 0.006); return v > 0.3 ? 'forest' : v < -0.35 ? 'basalt' : 'wastes'; }
  fill(ch) {
    const bx = ch.cx * 16, bz = ch.cz * 16, blocks = ch.blocks;
    const S = 4, gy = (CINDER_TOP / S) + 2, gx = 5;
    const D = new Float32Array(gx * gx * gy);
    for (let iy = 0; iy < gy; iy++) for (let iz = 0; iz < gx; iz++) for (let ix = 0; ix < gx; ix++) D[(iy * gx + iz) * gx + ix] = this.density(bx + ix * S, iy * S, bz + iz * S);
    const sample = (x, y, z) => {
      const fx = x / S, fy = y / S, fz = z / S, x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz), tx = fx - x0, ty = fy - y0, tz = fz - z0;
      const g = (a, b, c) => D[((y0 + b) * gx + (z0 + c)) * gx + (x0 + a)];
      return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), tx), lerp(g(0, 1, 0), g(1, 1, 0), tx), ty), lerp(lerp(g(0, 0, 1), g(1, 0, 1), tx), lerp(g(0, 1, 1), g(1, 1, 1), tx), ty), tz);
    };
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const wx = bx + x, wz = bz + z, zone = this.zone(wx, wz);
      ch.tint.fill(255 / 1.2, (z * 16 + x) * 3, (z * 16 + x) * 3 + 3);
      for (let y = 0; y <= CINDER_TOP; y++) {
        let id = 0;
        if (y === 0 || y === CINDER_TOP || (y === 1 && rand3(wx, y, wz) < 0.5) || (y === CINDER_TOP - 1 && rand3(wx, y, wz) < 0.5)) id = B.bedrock;
        else if (sample(x, y, z) > 0) {
          id = B.cinderrock;
          if (zone === 'basalt') id = B.basalt;
          if (this.n2.n3(wx * 0.08, y * 0.08, wz * 0.08) > 0.55) id = B.basalt;
        } else if (y <= CINDER_LAVA) id = B.lava;
        blocks[idx(x, y, z)] = id;
      }
      // surfaces
      for (let y = 2; y < CINDER_TOP - 1; y++) {
        const i = idx(x, y, z), id = blocks[i];
        if (id === B.cinderrock && blocks[idx(x, y + 1, z)] === 0) {
          if (zone === 'forest') blocks[i] = this.n2.n2(wx * 0.15, wz * 0.15) > 0.35 ? B.ember_cap : B.cinderrock;
          else if (this.n.n2(wx * 0.07, wz * 0.07) > 0.25) { blocks[i] = B.ashsand; if (blocks[idx(x, y - 1, z)] === B.cinderrock) blocks[idx(x, y - 1, z)] = B.ashsand; }
          if (y <= CINDER_LAVA + 2 && rand3(wx, y, wz) < 0.4) blocks[i] = B.magma;
        }
      }
    }
    // ore + crystals
    const r = makeRng(hash3(ch.cx, 51, ch.cz, this.seed));
    for (let i = 0; i < 10; i++) {
      let x = r.int(0, 15), y = r.int(8, 90), z = r.int(0, 15);
      for (let k = 0; k < r.int(2, 5); k++) { const j = idx(x, y, z); if (blocks[j] === B.cinderrock || blocks[j] === B.basalt) blocks[j] = B.sunfire_ore; x = clamp(x + r.int(-1, 1), 0, 15); y += r.int(-1, 1); z = clamp(z + r.int(-1, 1), 0, 15); }
    }
    for (let i = 0; i < 5; i++) { // lumen crystal clusters hanging from ceilings
      const x = r.int(1, 14), z = r.int(1, 14);
      for (let y = CINDER_TOP - 3; y > 40; y--) {
        if (blocks[idx(x, y, z)] === 0 && blocks[idx(x, y + 1, z)] !== 0 && blocks[idx(x, y + 1, z)] !== B.lumen_crystal) {
          const len = r.int(1, 4);
          for (let k = 0; k < len; k++) { blocks[idx(x, y - k, z)] = B.lumen_crystal; if (k === 0 && r() < 0.6) { blocks[idx(x + 1, y, z)] = blocks[idx(x + 1, y, z)] || B.lumen_crystal; } }
          break;
        }
      }
    }
    // emberwood trees on forest floors
    for (let wz = bz - 3; wz < bz + 19; wz++) for (let wx = bx - 3; wx < bx + 19; wx++) {
      if (rand3(wx, 1, wz, this.seed + 7) > 0.022) continue;
      if (this.zone(wx, wz) !== 'forest') continue;
      // find floor by scanning density from lava up
      let fy = -1;
      for (let y = CINDER_LAVA + 1; y < 70; y++) if (this.density(wx, y, wz) > 0 && this.density(wx, y + 1, wz) <= 0) { fy = y; break; }
      if (fy < 0) continue;
      const rr = makeRng(hash3(wx, fy, wz));
      treeEmber(ch, wx, fy + 1, wz, rr);
    }
  }
  findSpawn() { return [0.5, 0, 0.5]; }
}

// ----------------------------------------------------------------------------
//  Voidreach — floating isles beneath a starless nebula
// ----------------------------------------------------------------------------
const VOID_SURF = 64;
const VOID_PILLARS = [[22, 0], [-22, 0], [0, 22], [0, -22]];
class VoidGen {
  constructor(seed) { this.seed = seed; this.dim = DIM_VOID; this.n = new Noise(seed + 80); this.n2 = new Noise(seed + 81); }
  island(x, z) {
    // returns [top, bottom] or null
    const d = Math.sqrt(x * x + z * z);
    let top = -1, bot = 0;
    if (d < 52) {
      const edge = 52 + this.n.n2(x * 0.05, z * 0.05) * 6;
      if (d < edge) {
        const t = 1 - d / edge;
        top = VOID_SURF + Math.floor(this.n.fbm2(x * 0.04, z * 0.04, 2) * 3 * smoothstep(28, 50, d));
        bot = VOID_SURF - Math.floor(Math.pow(t, 0.7) * 30 + this.n2.n2(x * 0.1, z * 0.1) * 3);
      }
    } else if (d > 90) {
      const v = this.n2.fbm2(x * 0.012, z * 0.012, 3);
      if (v > 0.32) {
        const t = (v - 0.32) / 0.4;
        top = VOID_SURF - 6 + Math.floor(this.n.n2(x * 0.02, z * 0.02) * 12 + t * 4);
        bot = top - Math.floor(t * 22 + 2);
      }
    }
    return top < 0 ? null : [top, bot];
  }
  fill(ch) {
    const bx = ch.cx * 16, bz = ch.cz * 16, blocks = ch.blocks;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const wx = bx + x, wz = bz + z;
      ch.tint.fill(255 / 1.2, (z * 16 + x) * 3, (z * 16 + x) * 3 + 3);
      const isl = this.island(wx, wz);
      if (!isl) continue;
      for (let y = Math.max(1, isl[1]); y <= isl[0]; y++) blocks[idx(x, y, z)] = B.voidstone;
      const d = Math.sqrt(wx * wx + wz * wz);
      if (d > 60 && rand3(wx, 3, wz, this.seed) < 0.03) blocks[idx(x, isl[0] + 1, z)] = B.starbloom;
      if (d > 60 && rand3(wx, 4, wz, this.seed) < 0.004) { const hh = 2 + hash3(wx, 0, wz) % 4; for (let k = 1; k <= hh; k++) blocks[idx(x, isl[0] + k, z)] = B.void_crystal; }
      if (d < 50 && d > 8 && rand3(wx, 5, wz, this.seed) < 0.012) blocks[idx(x, isl[0] + 1, z)] = B.starbloom;
    }
    // central arena: pillars + altar
    for (const [px, pz] of VOID_PILLARS) {
      const top = VOID_SURF + 22;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (dx * dx + dz * dz > 5) continue;
        for (let y = VOID_SURF - 2; y <= top; y++) cset(ch, px + dx, y, pz + dz, (y === top || y % 6 === 0) ? B.void_bricks : B.astral_pillar);
      }
      cset(ch, px, top + 1, pz, B.void_crystal);
    }
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      const d2 = dx * dx + dz * dz;
      if (d2 > 18) continue;
      cset(ch, dx, VOID_SURF + 1, dz, d2 < 3 ? B.void_crystal : B.void_bricks);
      for (let y = VOID_SURF + 2; y < VOID_SURF + 30; y++) cset(ch, dx, y, dz, 0);
    }
    // arrival terrace
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) cset(ch, dx, VOID_SURF, 40 + dz, B.void_bricks);
  }
  findSpawn() { return [0.5, VOID_SURF + 1, 40.5]; }
}

function makeGenerator(dim, seed) {
  return dim === DIM_CINDER ? new CinderGen(seed) : dim === DIM_VOID ? new VoidGen(seed) : new OverworldGen(seed);
}
