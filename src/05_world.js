// ============================================================================
//  05_world.js — chunk storage, light propagation, fluids, edits
// ============================================================================

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz; this.key = chunkKey(cx, cz);
    this.blocks = new Uint8Array(CHUNK_VOL);
    this.light = new Uint8Array(CHUNK_VOL); // sky<<4 | block
    this.tint = new Uint8Array(256 * 3);
    this.biome = new Uint8Array(256);
    this.lootChests = [];
    this.lit = false; this.dirty = true; this.meshes = null; this.meshedOnce = false;
    this.maxY = 0;
  }
}

const SKY = 0, BLK = 1;

class World {
  constructor(dim, seed, save) {
    this.dim = dim; this.seed = seed;
    this.gen = makeGenerator(dim, seed);
    this.chunks = new Map();
    this.save = save; // { mods: {dim: {key: {i:id}}}, meta, containers }
    this.hasSky = dim !== DIM_CINDER;
    this.lightQ = []; this.fluidQ = []; this.fallQ = [];
    this.tickTimer = 0;
    this.onBlockChange = null;
  }
  getChunk(cx, cz) { return this.chunks.get(chunkKey(cx, cz)); }
  modsFor(key) { const d = this.save.mods[this.dim] || (this.save.mods[this.dim] = {}); return d[key]; }

  generateChunk(cx, cz) {
    const ch = new Chunk(cx, cz);
    this.gen.fill(ch);
    const mods = this.modsFor(ch.key);
    if (mods) for (const k in mods) ch.blocks[+k] = mods[k];
    // max y for faster meshing
    let my = 0;
    for (let i = CHUNK_VOL - 1; i >= 0; i--) if (ch.blocks[i]) { my = i >> 8; break; }
    ch.maxY = Math.min(HEIGHT - 1, my + 1);
    for (const lc of ch.lootChests) { const k = lc.join(','); if (!this.save.containers[this.dim + ':' + k]) this.save.containers[this.dim + ':' + k] = { type: 'chest', loot: true, items: null }; }
    this.chunks.set(ch.key, ch);
    return ch;
  }

  // ---------------- block access ----------------
  getBlock(x, y, z) {
    if (y < 0 || y >= HEIGHT) return 0;
    const ch = this.chunks.get(chunkKey(x >> 4, z >> 4));
    if (!ch) return 0;
    return ch.blocks[(x & 15) | ((z & 15) << 4) | (y << 8)];
  }
  isLoaded(x, z) { return this.chunks.has(chunkKey(x >> 4, z >> 4)); }
  getLight(x, y, z) {
    if (y >= HEIGHT) return this.hasSky ? 0xF0 : 0;
    if (y < 0) return 0;
    const ch = this.chunks.get(chunkKey(x >> 4, z >> 4));
    if (!ch) return this.hasSky ? 0xF0 : 0;
    return ch.light[(x & 15) | ((z & 15) << 4) | (y << 8)];
  }
  // world light 0..1 at point (for entities)
  lightAt(x, y, z, daylight) {
    const l = this.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    const s = (l >> 4) / 15, b = (l & 15) / 15;
    return Math.max(s * daylight, b, 0.08);
  }

  setBlock(x, y, z, id, opts = {}) {
    if (y < 0 || y >= HEIGHT) return false;
    const ch = this.chunks.get(chunkKey(x >> 4, z >> 4));
    if (!ch) return false;
    const i = (x & 15) | ((z & 15) << 4) | (y << 8);
    const old = ch.blocks[i];
    if (old === id) return false;
    ch.blocks[i] = id;
    if (y + 1 > ch.maxY) ch.maxY = Math.min(HEIGHT - 1, y + 1);
    // record modification
    if (!opts.noSave) {
      const d = this.save.mods[this.dim] || (this.save.mods[this.dim] = {});
      (d[ch.key] || (d[ch.key] = {}))[i] = id;
    }
    this.updateLightAt(x, y, z, old, id);
    this.markDirtyAround(x, y, z);
    if (!opts.noTick) this.scheduleNeighbors(x, y, z);
    if (this.onBlockChange) this.onBlockChange(x, y, z, old, id);
    return true;
  }
  markDirtyAround(x, y, z) {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const mark = (a, b) => { const c = this.chunks.get(chunkKey(a, b)); if (c) c.dirty = true; };
    mark(cx, cz);
    if (lx === 0) mark(cx - 1, cz); if (lx === 15) mark(cx + 1, cz);
    if (lz === 0) mark(cx, cz - 1); if (lz === 15) mark(cx, cz + 1);
    if (lx === 0 && lz === 0) mark(cx - 1, cz - 1); if (lx === 15 && lz === 15) mark(cx + 1, cz + 1);
    if (lx === 0 && lz === 15) mark(cx - 1, cz + 1); if (lx === 15 && lz === 0) mark(cx + 1, cz - 1);
  }

  // ---------------- lighting ----------------
  _rawLight(ch, i) { return ch.light[i]; }
  lightChunk(ch) {
    const L = ch.light, Bk = ch.blocks;
    L.fill(0);
    const q = [];
    const bx = ch.cx * 16, bz = ch.cz * 16;
    const hm = new Int16Array(256);
    if (this.hasSky) {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        let s = 15, h = -1;
        for (let y = HEIGHT - 1; y >= 0; y--) {
          const i = x | (z << 4) | (y << 8);
          const f = B_FILTER[Bk[i]];
          if (f) { if (h < 0) h = y; s = f >= 15 ? 0 : Math.max(0, s - f); }
          if (s === 0) break;
          L[i] = s << 4;
        }
        hm[z * 16 + x] = h;
      }
      // seed BFS with lit cells next to shadowed neighbours
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        let top = hm[z * 16 + x], lo = top;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          let nh;
          if (nx >= 0 && nx < 16 && nz >= 0 && nz < 16) nh = hm[nz * 16 + nx];
          else nh = top + 1; // unknown neighbour: assume taller, seed column
          if (nh > lo) lo = nh;
        }
        for (let y = Math.max(0, top); y <= Math.min(HEIGHT - 1, lo); y++) {
          const i = x | (z << 4) | (y << 8);
          if ((L[i] >> 4) > 1) q.push(bx + x, y, bz + z);
        }
      }
      this.propagate(q, SKY);
    }
    // block light emitters
    const qb = [];
    for (let i = 0; i < CHUNK_VOL; i++) {
      const e = B_LIGHT[Bk[i]];
      if (e) { L[i] = (L[i] & 0xF0) | e; qb.push(bx + (i & 15), i >> 8, bz + ((i >> 4) & 15)); }
    }
    this.propagate(qb, BLK);
    // pull light in from already-lit neighbours, and push ours out
    const qs = [], qbl = [];
    const seedBorder = (nch, fixedX, fixedZ) => {
      if (!nch || !nch.lit) return;
      for (let y = 0; y <= Math.max(nch.maxY, ch.maxY); y++) for (let k = 0; k < 16; k++) {
        const lx = fixedX >= 0 ? fixedX : k, lz = fixedZ >= 0 ? fixedZ : k;
        const v = nch.light[lx | (lz << 4) | (y << 8)];
        const wx = nch.cx * 16 + lx, wz = nch.cz * 16 + lz;
        if ((v >> 4) > 1) qs.push(wx, y, wz);
        if ((v & 15) > 1) qbl.push(wx, y, wz);
      }
    };
    seedBorder(this.getChunk(ch.cx - 1, ch.cz), 15, -1);
    seedBorder(this.getChunk(ch.cx + 1, ch.cz), 0, -1);
    seedBorder(this.getChunk(ch.cx, ch.cz - 1), -1, 15);
    seedBorder(this.getChunk(ch.cx, ch.cz + 1), -1, 0);
    ch.lit = true;
    // our own border cells outward
    for (let y = 0; y <= ch.maxY; y++) for (let k = 0; k < 16; k++) {
      for (const [lx, lz] of [[0, k], [15, k], [k, 0], [k, 15]]) {
        const v = L[lx | (lz << 4) | (y << 8)];
        if ((v >> 4) > 1) qs.push(bx + lx, y, bz + lz);
        if ((v & 15) > 1) qbl.push(bx + lx, y, bz + lz);
      }
    }
    this.propagate(qs, SKY);
    this.propagate(qbl, BLK);
  }

  // BFS increase. q is flat [x,y,z,...]
  propagate(q, ch_) {
    const sky = ch_ === SKY;
    let head = 0;
    let lastKey = '', lastCh = null;
    const getCh = (x, z) => {
      const cx = x >> 4, cz = z >> 4;
      if (lastCh && lastCh.cx === cx && lastCh.cz === cz) return lastCh;
      lastCh = this.chunks.get(chunkKey(cx, cz)); return lastCh;
    };
    while (head < q.length) {
      const x = q[head++], y = q[head++], z = q[head++];
      const c = getCh(x, z); if (!c || !c.lit && c !== this._litting) { /* still allow */ }
      if (!c) continue;
      const v = c.light[(x & 15) | ((z & 15) << 4) | (y << 8)];
      const lv = sky ? v >> 4 : v & 15;
      if (lv <= 1) continue;
      for (let d = 0; d < 6; d++) {
        const D = DIRS6[d];
        const nx = x + D[0], ny = y + D[1], nz = z + D[2];
        if (ny < 0 || ny >= HEIGHT) continue;
        const nc = getCh(nx, nz); if (!nc) continue;
        const ni = (nx & 15) | ((nz & 15) << 4) | (ny << 8);
        const f = B_FILTER[nc.blocks[ni]];
        if (f >= 15) continue;
        let nl = (sky && d === 3 && lv === 15 && f === 0) ? 15 : lv - 1 - f;
        if (nl <= 0) continue;
        const nv = nc.light[ni];
        const cur = sky ? nv >> 4 : nv & 15;
        if (cur >= nl) continue;
        nc.light[ni] = sky ? (nl << 4) | (nv & 15) : (nv & 0xF0) | nl;
        if (nc !== c || (nx & 15) === 0 || (nx & 15) === 15 || (nz & 15) === 0 || (nz & 15) === 15) this.markDirtyAround(nx, ny, nz); else nc.dirty = true;
        q.push(nx, ny, nz);
      }
    }
  }

  // BFS removal then refill
  unpropagate(x, y, z, oldLevel, ch_) {
    const sky = ch_ === SKY;
    const rq = [x, y, z, oldLevel], fq = [];
    let head = 0;
    while (head < rq.length) {
      const cx = rq[head++], cy = rq[head++], cz = rq[head++], lv = rq[head++];
      for (let d = 0; d < 6; d++) {
        const D = DIRS6[d];
        const nx = cx + D[0], ny = cy + D[1], nz = cz + D[2];
        if (ny < 0 || ny >= HEIGHT) continue;
        const nc = this.chunks.get(chunkKey(nx >> 4, nz >> 4)); if (!nc) continue;
        const ni = (nx & 15) | ((nz & 15) << 4) | (ny << 8);
        const nv = nc.light[ni];
        const nl = sky ? nv >> 4 : nv & 15;
        if (nl === 0) continue;
        if (nl < lv || (sky && d === 3 && lv === 15 && nl === 15)) {
          nc.light[ni] = sky ? (nv & 15) : (nv & 0xF0);
          this.markDirtyAround(nx, ny, nz);
          rq.push(nx, ny, nz, nl);
        } else fq.push(nx, ny, nz);
      }
    }
    this.propagate(fq, ch_);
  }

  updateLightAt(x, y, z, oldId, newId) {
    const ch = this.chunks.get(chunkKey(x >> 4, z >> 4)); if (!ch || !ch.lit) return;
    const i = (x & 15) | ((z & 15) << 4) | (y << 8);
    const v = ch.light[i];
    const oldSky = v >> 4, oldBlk = v & 15;
    // ---- block light ----
    const emit = B_LIGHT[newId];
    if (oldBlk > 0 && (B_LIGHT[oldId] > emit || B_FILTER[newId] >= 15)) {
      ch.light[i] = v & 0xF0;
      this.unpropagate(x, y, z, oldBlk, BLK);
    }
    if (emit) { ch.light[i] = (ch.light[i] & 0xF0) | Math.max(emit, ch.light[i] & 15); this.propagate([x, y, z], BLK); }
    // ---- sky light ----
    if (this.hasSky) {
      if (B_FILTER[newId] > B_FILTER[oldId] && oldSky > 0) {
        ch.light[i] = ch.light[i] & 15;
        this.unpropagate(x, y, z, oldSky, SKY);
        if (B_FILTER[newId] < 15) { // partially transparent: recompute from neighbours
          this.refillCell(x, y, z);
        }
      } else if (B_FILTER[newId] < B_FILTER[oldId]) {
        this.refillCell(x, y, z);
      }
    }
    // opening a cell: neighbours flow block light in
    if (B_FILTER[newId] < B_FILTER[oldId]) {
      const q = [];
      for (const D of DIRS6) q.push(x + D[0], y + D[1], z + D[2]);
      this.propagate(q, BLK);
    }
  }
  refillCell(x, y, z) {
    const q = [];
    for (const D of DIRS6) { const ny = y + D[1]; if (ny >= 0 && ny < HEIGHT) q.push(x + D[0], ny, z + D[2]); }
    // direct sky column
    if (y + 1 >= HEIGHT || (this.getLight(x, y + 1, z) >> 4) === 15) {
      let yy = y;
      while (yy >= 0) {
        const id = this.getBlock(x, yy, z);
        if (B_FILTER[id] !== 0) break;
        const ch = this.chunks.get(chunkKey(x >> 4, z >> 4));
        const i = (x & 15) | ((z & 15) << 4) | (yy << 8);
        ch.light[i] = 0xF0 | (ch.light[i] & 15);
        q.push(x, yy, z);
        yy--;
      }
      this.markDirtyAround(x, y, z);
    }
    this.propagate(q, SKY);
  }

  // ---------------- fluids & falling blocks ----------------
  scheduleNeighbors(x, y, z) {
    for (const D of DIRS6) this.fluidQ.push([x + D[0], y + D[1], z + D[2], 0]);
    this.fluidQ.push([x, y, z, 0]);
    this.fallQ.push([x, y + 1, z]);
    this.fallQ.push([x, y, z]);
  }
  tick(dt) {
    this.tickTimer += dt;
    if (this.tickTimer < 0.2) return;
    this.tickTimer = 0;
    // falling sand / gravel
    const fq = this.fallQ; this.fallQ = [];
    for (const [x, y, z] of fq) {
      const id = this.getBlock(x, y, z);
      if ((id === B.sand || id === B.gravel || id === B.ashsand) && y > 0) {
        const below = this.getBlock(x, y - 1, z);
        if (below === 0 || BLOCKS[below].liquid || BLOCKS[below].replaceable) {
          let ty = y - 1;
          while (ty > 0) { const b2 = this.getBlock(x, ty - 1, z); if (b2 === 0 || BLOCKS[b2].liquid || (BLOCKS[b2].replaceable && b2 !== 0)) ty--; else break; }
          this.setBlock(x, y, z, 0);
          this.setBlock(x, ty, z, id);
          Bus.emit('fall', x, y, z, ty, id);
        }
      }
      // unsupported plants / torches
      if (id && (BLOCKS[id].render === R_CROSS || id === B.torch) && y > 0) {
        const below = this.getBlock(x, y - 1, z);
        if (!B_SOLID[below] && below !== B.cactus) { this.setBlock(x, y, z, 0); Bus.emit('popItem', x, y, z, id); }
      }
    }
    // fluids
    const q = this.fluidQ; this.fluidQ = [];
    const seen = new Set();
    let budget = 64;
    for (const [x, y, z, n] of q) {
      const k = x + ',' + y + ',' + z; if (seen.has(k)) continue; seen.add(k);
      const id = this.getBlock(x, y, z);
      if (id !== 0 && !(BLOCKS[id].replaceable && !BLOCKS[id].liquid)) continue;
      if (y <= 0) continue;
      // fluid source: above, or horizontal neighbour standing on solid ground
      let fluid = 0;
      const up = this.getBlock(x, y + 1, z);
      if (up === B.water || up === B.lava) fluid = up;
      else {
        const below = this.getBlock(x, y - 1, z);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nb = this.getBlock(x + dx, y, z + dz);
          if (nb === B.water || nb === B.lava) {
            const nbBelow = this.getBlock(x + dx, y - 1, z + dz);
            if (B_SOLID[nbBelow] || nbBelow === nb) { fluid = nb; break; }
          }
        }
        if (fluid && below === 0) { /* falls next tick */ }
      }
      if (!fluid) continue;
      const maxN = fluid === B.water ? 6 : 3;
      if (n > maxN) continue;
      if (this.dim === DIM_OVERWORLD && fluid === B.water && y > SEA + 30 && n > 3) continue;
      if (--budget < 0) { this.fluidQ.push([x, y, z, n]); continue; }
      // reaction
      let placed = fluid;
      for (const D of DIRS6) {
        const nb = this.getBlock(x + D[0], y + D[1], z + D[2]);
        if (fluid === B.water && nb === B.lava) { this.setBlock(x + D[0], y + D[1], z + D[2], B.obsidian, { noTick: true }); Bus.emit('sizzle', x, y, z); }
        if (fluid === B.lava && nb === B.water) { placed = B.cobblestone; Bus.emit('sizzle', x, y, z); }
      }
      this.setBlock(x, y, z, placed, { noTick: true });
      if (placed === fluid) for (const D of DIRS6) if (D[1] <= 0) this.fluidQ.push([x + D[0], y + D[1], z + D[2], D[1] < 0 ? n : n + 1]);
    }
  }

  // ---------------- raycast ----------------
  raycast(ox, oy, oz, dx, dy, dz, maxDist, hitFluids = false) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
    let tx = dx > 0 ? (x + 1 - ox) * tdx : (ox - x) * tdx;
    let ty = dy > 0 ? (y + 1 - oy) * tdy : (oy - y) * tdy;
    let tz = dz > 0 ? (z + 1 - oz) * tdz : (oz - z) * tdz;
    let face = [0, 0, 0], t = 0;
    for (let i = 0; i < 200 && t <= maxDist; i++) {
      const id = this.getBlock(x, y, z);
      if (id && (BLOCKS[id].render !== R_LIQUID || hitFluids) && BLOCKS[id].render !== R_PORTAL) {
        // thin shapes: torches / plants use a smaller hit box
        return { x, y, z, id, face, t };
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; face = [-sx, 0, 0]; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; face = [0, -sy, 0]; }
      else { z += sz; t = tz; tz += tdz; face = [0, 0, -sz]; }
    }
    return null;
  }

  topY(x, z) { for (let y = HEIGHT - 1; y > 0; y--) { const id = this.getBlock(x, y, z); if (B_SOLID[id] || BLOCKS[id].liquid) return y; } return -1; }

  // meta (facing) & containers
  metaKey(x, y, z) { return this.dim + ':' + x + ',' + y + ',' + z; }
  getFacing(x, y, z) { const v = this.save.meta[this.metaKey(x, y, z)]; return v === undefined ? 0 : v; }
  setFacing(x, y, z, f) { this.save.meta[this.metaKey(x, y, z)] = f; }
  container(x, y, z) { return this.save.containers[this.metaKey(x, y, z)]; }
  setContainer(x, y, z, c) { const k = this.metaKey(x, y, z); if (c) this.save.containers[k] = c; else delete this.save.containers[k]; }
}

function newSaveData(seed, mode, story) {
  return { version: 3, seed, mode, story, mods: {}, meta: {}, containers: {}, created: Date.now(), time: 0.3, day: 1 };
}
