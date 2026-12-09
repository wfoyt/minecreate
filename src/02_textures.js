// ============================================================================
//  02_textures.js — procedural pixel-art painters for every block & item
// ============================================================================

const TS = 16; // texture size

class Tex {
  constructor(seed) {
    this.d = new Uint8ClampedArray(TS * TS * 4);
    this.r = makeRng(seed);
    this.seed = seed;
  }
  set(x, y, c, a = 255) {
    if (x < 0 || y < 0 || x >= TS || y >= TS) return;
    const i = ((y | 0) * TS + (x | 0)) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }
  get(x, y) { const i = ((y & 15) * TS + (x & 15)) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  alpha(x, y) { return this.d[((y & 15) * TS + (x & 15)) * 4 + 3]; }
  mul(x, y, f) { const c = this.get(x, y); this.set(x, y, shadeRgb(c, f), c[3]); }
  blend(x, y, c, t) { const o = this.get(x, y); this.set(x, y, mixRgb(o, c, t), o[3] || 255); }
  clear() { this.d.fill(0); }
  // fill with palette-noise: pal = list of colours, smooth = cluster size
  noise(pal, smooth = 0, amt = 0.08) {
    pal = pal.map(hexToRgb);
    const v = this.field(smooth);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const t = v[y * TS + x];
      const idx = Math.min(pal.length - 1, Math.floor(t * pal.length));
      this.set(x, y, shadeRgb(pal[idx], 1 + (this.r() - 0.5) * amt));
    }
  }
  // tileable smoothed random field (0..1)
  field(smooth = 1) {
    let f = new Float32Array(TS * TS);
    for (let i = 0; i < f.length; i++) f[i] = this.r();
    for (let s = 0; s < smooth; s++) {
      const g = new Float32Array(TS * TS);
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += f[((y + dy) & 15) * TS + ((x + dx) & 15)] * (dx === 0 && dy === 0 ? 2 : 1);
        g[y * TS + x] = sum / 10;
      }
      f = g;
    }
    // normalise
    let mn = 1, mx = 0; for (const v of f) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / (mx - mn + 1e-6);
    return f;
  }
  rect(x, y, w, h, c, a = 255) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, hexToRgb(c), a); }
  // draw pixel mask: rows of chars mapped to colours via map
  mask(rows, map, ox = 0, oy = 0) {
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x]; const c = map[ch];
      if (c === undefined || c === null) continue;
      if (Array.isArray(c) && c.length === 4) this.set(x + ox, y + oy, c, c[3]);
      else this.set(x + ox, y + oy, hexToRgb(c));
    }
  }
  // speckle random pixels
  speckle(n, pal, shapeFn) {
    pal = pal.map(hexToRgb);
    for (let i = 0; i < n; i++) { const x = this.r.int(0, 15), y = this.r.int(0, 15); if (!shapeFn || shapeFn(x, y)) this.set(x, y, this.r.pick(pal)); }
  }
  // bevel edges (light top-left, dark bottom-right)
  bevel(light = 1.15, dark = 0.8, x0 = 0, y0 = 0, w = 16, h = 16) {
    for (let i = x0; i < x0 + w; i++) { this.mul(i, y0, light); this.mul(i, y0 + h - 1, dark); }
    for (let j = y0 + 1; j < y0 + h - 1; j++) { this.mul(x0, j, light); this.mul(x0 + w - 1, j, dark); }
  }
  // ore clusters on existing base
  ore(cols, n = 4, size = 3) {
    const [hi, mid, lo] = cols.map(hexToRgb);
    for (let k = 0; k < n; k++) {
      const cx = this.r.int(2, 13), cy = this.r.int(2, 13);
      const pts = [];
      for (let j = 0; j < size + 2; j++) {
        const x = cx + this.r.int(-1, 1) + (j % 2), y = cy + this.r.int(-1, 1) + ((j / 2) | 0) % 2;
        pts.push([x, y]);
      }
      for (const [x, y] of pts) this.set(x, y, mid);
      for (const [x, y] of pts) {
        if (!pts.some(p => p[0] === x && p[1] === y + 1)) this.set(x, y + 1, lo);
      }
      this.set(pts[0][0], pts[0][1], hi);
      if (this.r() < 0.6) this.set(pts[1][0], pts[1][1], hi);
    }
  }
}

// ----------------------------------------------------------------------------
//  Shared painter routines
// ----------------------------------------------------------------------------
const P = {
  stone(t) { t.noise(['#6d6d70', '#77777a', '#808083', '#88888b', '#8f8f92'], 1, 0.06); t.speckle(8, ['#5f5f62', '#9a9a9d']); },
  dirt(t) {
    t.noise(['#6b4a33', '#76523a', '#7f5a3f', '#896247', '#93694b'], 1, 0.07);
    t.speckle(10, ['#5a3e2b', '#a07656', '#6e6155']);
  },
  planks(t, pal) {
    pal = pal.map(hexToRgb);
    const f = t.field(0);
    for (let y = 0; y < 16; y++) {
      const board = (y / 4) | 0, by = y % 4;
      const off = [0, 7, 3, 11][board];
      for (let x = 0; x < 16; x++) {
        let c = pal[1];
        const grain = Math.sin((x + board * 5) * 0.9 + y * 0.3) * 0.5 + 0.5;
        c = mixRgb(pal[1], pal[2], grain * 0.45 + f[y * 16 + x] * 0.25);
        if (by === 0) c = mixRgb(c, pal[3], 0.25);
        if (by === 3) c = pal[0];
        if (((x + off) & 15) === 0 && by !== 3) c = pal[0];
        t.set(x, y, shadeRgb(c, 1 + (t.r() - 0.5) * 0.05));
      }
    }
    // nail dots
    for (let b = 0; b < 4; b++) { const off = [0, 7, 3, 11][b]; t.set((off + 2) & 15, b * 4 + 1, shadeRgb(pal[0], 0.85)); t.set((off + 13) & 15, b * 4 + 1, shadeRgb(pal[0], 0.85)); }
  },
  bark(t, pal, knots = true) {
    pal = pal.map(hexToRgb);
    const cols = [];
    for (let x = 0; x < 16; x++) cols.push(t.r());
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = (cols[x] + Math.sin(y * 0.7 + x * 2.1) * 0.15 + t.r() * 0.2);
      const idx = clamp(Math.floor(v * pal.length), 0, pal.length - 1);
      t.set(x, y, pal[idx]);
    }
    for (let x = 0; x < 16; x += t.r.int(2, 4)) for (let y = 0; y < 16; y++) if (t.r() < 0.7) t.mul(x, y, 0.78);
    if (knots) { const kx = t.r.int(3, 12), ky = t.r.int(3, 12); t.set(kx, ky, shadeRgb(pal[0], 0.7)); t.set(kx, ky + 1, shadeRgb(pal[0], 0.8)); t.set(kx + 1, ky, pal[0]); }
  },
  logTop(t, bark, rings) {
    bark = bark.map(hexToRgb); rings = rings.map(hexToRgb);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5;
      const d = Math.max(Math.abs(dx), Math.abs(dy)) + (Math.sqrt(dx * dx + dy * dy) - Math.max(Math.abs(dx), Math.abs(dy))) * 0.5;
      if (x === 0 || y === 0 || x === 15 || y === 15) { t.set(x, y, t.r.pick(bark)); continue; }
      const ring = Math.floor(d + t.r() * 0.6) % 3;
      t.set(x, y, shadeRgb(rings[ring === 0 ? 0 : ring === 1 ? 1 : 2], 1 + (t.r() - 0.5) * 0.06));
    }
    t.set(7, 7, rings[0]); t.set(8, 8, rings[0]);
  },
  leaves(t, pal, holes = 0.16, fruit) {
    pal = pal.map(hexToRgb);
    const f = t.field(1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = f[y * 16 + x];
      if (t.r() < holes && v < 0.55) { t.set(x, y, [0, 0, 0], 0); continue; }
      const idx = clamp(Math.floor(v * pal.length + (t.r() - 0.5) * 0.8), 0, pal.length - 1);
      t.set(x, y, pal[idx]);
    }
    // leaf highlights
    for (let i = 0; i < 14; i++) { const x = t.r.int(0, 15), y = t.r.int(0, 15); if (t.alpha(x, y)) { t.set(x, y, shadeRgb(pal[pal.length - 1], 1.12)); if (t.alpha(x, y + 1)) t.set(x, y + 1, shadeRgb(pal[0], 0.85)); } }
    if (fruit) for (let i = 0; i < 3; i++) { const x = t.r.int(1, 14), y = t.r.int(1, 14); t.set(x, y, hexToRgb(fruit[0])); t.set(x + 1, y, hexToRgb(fruit[1])); }
  },
  bricks(t, brick, mortar, h = 4, w = 8) {
    brick = brick.map(hexToRgb); mortar = hexToRgb(mortar);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = (y / h) | 0; const off = row % 2 ? w / 2 : 0;
      const bx = (x + off) % w, by = y % h;
      if (by === h - 1 || bx === w - 1) { t.set(x, y, shadeRgb(mortar, 1 + (t.r() - 0.5) * 0.1)); continue; }
      const id = row * 7 + (((x + off) / w) | 0);
      const base = brick[hash32(id * 31 + t.seed) % brick.length];
      let c = shadeRgb(base, 1 + (t.r() - 0.5) * 0.12);
      if (by === 0) c = shadeRgb(c, 1.12);
      if (bx === 0) c = shadeRgb(c, 1.06);
      if (by === h - 2) c = shadeRgb(c, 0.88);
      t.set(x, y, c);
    }
  },
  cobble(t, pal, mortar) {
    pal = pal.map(hexToRgb); mortar = hexToRgb(mortar);
    // voronoi stones (tileable)
    const pts = []; for (let i = 0; i < 9; i++) pts.push([t.r() * 16, t.r() * 16, t.r.pick(pal)]);
    const near = (x, y) => {
      let b = 1e9, b2 = 1e9, bi = 0;
      for (let i = 0; i < pts.length; i++) for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) {
        const dx = x - pts[i][0] - ox, dy = y - pts[i][1] - oy, d = dx * dx + dy * dy;
        if (d < b) { b2 = b; b = d; bi = i; } else if (d < b2) b2 = d;
      }
      return [bi, Math.sqrt(b2) - Math.sqrt(b)];
    };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const [i, edge] = near(x + 0.5, y + 0.5);
      if (edge < 1.0) { t.set(x, y, shadeRgb(mortar, 1 + (t.r() - 0.5) * 0.15)); continue; }
      const [, e2] = near(x - 0.5, y - 0.5);
      let c = shadeRgb(pts[i][2], 1 + (t.r() - 0.5) * 0.1);
      if (e2 < 1.2) c = shadeRgb(c, 1.18);
      const [, e3] = near(x + 1.5, y + 1.5);
      if (e3 < 1.2) c = shadeRgb(c, 0.82);
      t.set(x, y, c);
    }
  },
  metalBlock(t, pal) {
    const [hi, mid, lo, dk] = pal.map(hexToRgb);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = mixRgb(mid, hi, clamp(((15 - x) + (15 - y)) / 40 + (t.r() - 0.5) * 0.08, 0, 1));
      if ((x + y) % 11 === 0 && x > 2 && y > 2 && x < 13 && y < 13) c = mixRgb(c, hi, 0.5);
      t.set(x, y, c);
    }
    for (let i = 0; i < 16; i++) { t.set(i, 0, hi); t.set(0, i, hi); t.set(i, 15, dk); t.set(15, i, dk); }
    for (let i = 1; i < 15; i++) { t.set(i, 1, mixRgb(hi, mid, 0.5)); t.set(14, i, lo); t.set(i, 14, lo); }
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { t.set(x, y, dk); t.set(x - 1 + 1, y - 1 + 1, dk); t.set(x, y - 1, hi); }
  },
  wool(t, col) {
    const c = hexToRgb(col);
    const f = t.field(1);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let s = 0.9 + f[y * 16 + x] * 0.18;
      if ((x + (y >> 1)) % 4 === 0) s *= 0.93;
      if (((x >> 1) + y) % 5 === 0) s *= 1.05;
      t.set(x, y, shadeRgb(c, s));
    }
  },
  crossPlant(t, stem, petals, center, headY = 5) {
    t.clear();
    const st = hexToRgb(stem);
    for (let y = headY + 2; y < 16; y++) t.set(7 + (y > 11 ? 0 : (y % 3 === 0 ? 1 : 0)), y, shadeRgb(st, y % 2 ? 0.9 : 1));
    // leaves
    t.mask(['..s.....', '.ss.....', 'ss......'], { s: stem }, 8, 11);
    t.mask(['.....s..', '.....ss.', '......ss'], { s: shadeRgb(st, 0.85) }, 1, 12);
    if (petals) t.mask(petals.rows, petals.map, petals.x, petals.y);
    if (center) t.set(7, headY + 1, hexToRgb(center));
  },
  portal(t, a, b, c) {
    a = hexToRgb(a); b = hexToRgb(b); c = hexToRgb(c);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5;
      const ang = Math.atan2(dy, dx), r = Math.sqrt(dx * dx + dy * dy);
      const s = Math.sin(ang * 3 + r * 0.9) * 0.5 + 0.5;
      const col = mixRgb(mixRgb(a, b, s), c, Math.pow(1 - clamp(r / 11, 0, 1), 3) * 0.6);
      t.set(x, y, shadeRgb(col, 0.9 + t.r() * 0.2), 200);
    }
  },
};

// ----------------------------------------------------------------------------
//  Block texture painters
// ----------------------------------------------------------------------------
const TEX_PAINTERS = {
  grass_top(t) { t.noise(['#4e8a2c', '#5a9a33', '#64a838', '#6fb53f', '#7cc048'], 1, 0.08); t.speckle(12, ['#3f7424', '#88cc52']); for (let i = 0; i < 6; i++) { const x = t.r.int(0, 15), y = t.r.int(0, 14); t.set(x, y, [140, 205, 90]); t.set(x, y + 1, [70, 125, 44]); } },
  grass_side(t) {
    P.dirt(t);
    const g = ['#4e8a2c', '#5a9a33', '#64a838', '#6fb53f'].map(hexToRgb);
    for (let x = 0; x < 16; x++) {
      const h = 3 + (hash32(x * 7 + 13) % 3) + (x % 5 === 2 ? 1 : 0);
      for (let y = 0; y < h; y++) t.set(x, y, shadeRgb(t.r.pick(g), y === h - 1 ? 0.8 : 1));
    }
    for (let x = 0; x < 16; x++) t.set(x, 0, shadeRgb(g[3], 1.1));
  },
  dirt: P.dirt,
  stone: P.stone,
  smooth_stone(t) { t.noise(['#9a9a9d', '#a2a2a5', '#a8a8ab'], 2, 0.03); for (let i = 0; i < 16; i++) { t.set(i, 0, [176, 176, 179]); t.set(i, 15, [120, 120, 124]); t.set(0, i, [168, 168, 170]); t.set(15, i, [126, 126, 130]); } },
  cobblestone(t) { P.cobble(t, ['#7a7a7d', '#8a8a8d', '#6c6c70', '#959598', '#727276'], '#4a4a4e'); },
  mossy_cobblestone(t) { P.cobble(t, ['#7a7a7d', '#8a8a8d', '#6c6c70', '#959598'], '#4a4a4e'); const f = t.field(2); for (let i = 0; i < 256; i++) if (f[i] > 0.55) { const x = i & 15, y = i >> 4; t.blend(x, y, t.r() < 0.5 ? [86, 126, 52] : [104, 148, 60], 0.75); } },
  bedrock(t) { t.noise(['#1e1e22', '#2e2e33', '#45454b', '#5c5c62', '#7a7a80'], 0, 0.15); },
  sand(t) { t.noise(['#d6c58d', '#dccc96', '#e2d39f', '#e8daa8'], 1, 0.05); t.speckle(14, ['#c9b47a', '#f0e4b8', '#bfa66c']); },
  sandstone(t) {
    const pal = ['#d4c08a', '#dbc893', '#cbb67e'].map(hexToRgb);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = pal[(y + (hash32(x + y * 3) % 2)) % 3];
      if (y === 3 || y === 4) c = shadeRgb(c, 0.88);
      if (y === 11) c = shadeRgb(c, 0.9);
      if (y === 0) c = shadeRgb(c, 1.08);
      t.set(x, y, shadeRgb(c, 1 + (t.r() - 0.5) * 0.06));
    }
  },
  sandstone_top(t) { t.noise(['#d8c590', '#ddcb98', '#e2d1a0'], 2, 0.04); t.bevel(1.06, 0.9); },
  gravel(t) {
    t.noise(['#77706b', '#847c76', '#6a6460'], 0, 0.1);
    const pal = ['#9a928c', '#5b5552', '#8c7f75', '#b0a9a2', '#6f6a70'].map(hexToRgb);
    for (let i = 0; i < 18; i++) { const x = t.r.int(0, 15), y = t.r.int(0, 15), c = t.r.pick(pal); t.set(x, y, shadeRgb(c, 1.1)); t.set(x + 1, y, c); t.set(x, y + 1, shadeRgb(c, 0.8)); t.set(x + 1, y + 1, shadeRgb(c, 0.7)); }
  },
  clay(t) { t.noise(['#9ea3b0', '#a4a9b6', '#aaaebb', '#a0a5b3'], 2, 0.04); t.speckle(6, ['#8f94a2', '#b5b9c4']); },
  snow(t) { t.noise(['#eef4f8', '#f4f8fb', '#fafcfe', '#e6eef4'], 1, 0.03); t.speckle(6, ['#dbe6f0']); },
  snowy_side(t) {
    P.dirt(t);
    for (let x = 0; x < 16; x++) { const h = 3 + (hash32(x * 11 + 3) % 3); for (let y = 0; y < h; y++) t.set(x, y, y === h - 1 ? [214, 228, 238] : [240, 246, 250]); }
  },
  ice(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, shadeRgb([150, 190, 240], 0.95 + t.r() * 0.1), 190);
    for (let i = 0; i < 3; i++) { let x = t.r.int(0, 15), y = t.r.int(0, 15); for (let k = 0; k < 7; k++) { t.set(x, y, [225, 240, 255], 220); x += t.r.int(-1, 1); y += 1; } }
    for (let i = 0; i < 16; i++) { t.set(i, 0, [200, 225, 255], 210); t.set(0, i, [200, 225, 255], 210); }
  },
  water(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const w = Math.sin(x * 0.8 + Math.sin(y * 0.6) * 2) * 0.5 + 0.5;
      t.set(x, y, mixRgb([38, 92, 196], [70, 140, 230], w * 0.6 + t.r() * 0.15), 255);
    }
  },
  lava(t) {
    const f = t.field(2);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = f[y * 16 + x];
      let c = v > 0.7 ? [255, 236, 120] : v > 0.45 ? [255, 160, 40] : v > 0.25 ? [230, 90, 20] : [150, 40, 10];
      t.set(x, y, shadeRgb(c, 0.95 + t.r() * 0.1));
    }
  },
  oak_log(t) { P.bark(t, ['#4a3520', '#5a4128', '#664a2e', '#715336']); },
  oak_log_top(t) { P.logTop(t, ['#4a3520', '#5a4128'], ['#8a6a40', '#b08a56', '#a07a4a']); },
  oak_planks(t) { P.planks(t, ['#6b5130', '#a8834f', '#b8925c', '#c4a06a']); },
  oak_leaves(t) { P.leaves(t, ['#2c5e1c', '#356e22', '#3f7d29', '#4b8f31', '#5aa13a']); },
  birch_log(t) {
    t.noise(['#e8e4da', '#f0ece4', '#dcd7cc'], 1, 0.04);
    for (let i = 0; i < 9; i++) { const x = t.r.int(0, 13), y = t.r.int(0, 15), w = t.r.int(1, 4); for (let k = 0; k < w; k++) t.set(x + k, y, k === 0 || k === w - 1 ? [70, 66, 60] : [40, 38, 34]); }
  },
  birch_log_top(t) { P.logTop(t, ['#e8e4da', '#d8d2c6'], ['#c8b27e', '#dcc694', '#d2bc8a']); },
  birch_planks(t) { P.planks(t, ['#9b8659', '#cdb985', '#d6c38f', '#e0cd9b']); },
  birch_leaves(t) { P.leaves(t, ['#4a7a2a', '#578a32', '#64983b', '#73a845', '#86b852']); },
  pine_log(t) { P.bark(t, ['#2e2013', '#3a2918', '#45311d', '#503a24']); },
  pine_log_top(t) { P.logTop(t, ['#2e2013', '#3a2918'], ['#6e5233', '#8a6a44', '#7c5e3b']); },
  pine_planks(t) { P.planks(t, ['#4a3420', '#755536', '#82603e', '#8f6c48']); },
  pine_leaves(t) { P.leaves(t, ['#1c3d22', '#22482a', '#2a5532', '#33623a', '#3d7044'], 0.12); },
  coal_ore(t) { P.stone(t); t.ore(['#3a3a3e', '#222225', '#111113'], 5, 3); },
  iron_ore(t) { P.stone(t); t.ore(['#f0d0b4', '#d4a585', '#a27257'], 4, 3); },
  gold_ore(t) { P.stone(t); t.ore(['#fff59a', '#f5cf2e', '#c99a12'], 4, 3); },
  diamond_ore(t) { P.stone(t); t.ore(['#d8fffb', '#5fe6e0', '#1b9fa3'], 4, 3); },
  copper_ore(t) { P.stone(t); t.ore(['#f8b48a', '#d86f3e', '#4fae92'], 5, 3); },
  obsidian(t) {
    t.noise(['#0c0814', '#140d20', '#1b122b', '#241838'], 1, 0.1);
    for (let i = 0; i < 4; i++) { let x = t.r.int(0, 15), y = t.r.int(0, 15); for (let k = 0; k < 4; k++) { t.set(x, y, [70, 50, 110]); x++; y--; } }
    t.speckle(5, ['#5c4290', '#3b2a5e']);
  },
  glass(t) {
    t.clear();
    for (let i = 0; i < 16; i++) { t.set(i, 0, [220, 236, 240]); t.set(0, i, [220, 236, 240]); t.set(i, 15, [160, 190, 200]); t.set(15, i, [160, 190, 200]); }
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) t.set(x, y, [200, 230, 240], 30);
    for (let k = 0; k < 4; k++) { t.set(3 + k, 6 - k, [255, 255, 255], 200); t.set(4 + k, 6 - k, [255, 255, 255], 120); }
    for (let k = 0; k < 3; k++) t.set(9 + k, 12 - k, [255, 255, 255], 160);
  },
  bricks(t) { P.bricks(t, ['#9a4a3a', '#a8533f', '#8c4334', '#b25c45'], '#b8ada0', 4, 8); },
  stone_bricks(t) { P.bricks(t, ['#7e7e82', '#86868a', '#78787c'], '#58585c', 8, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (t.r() < 0.05) t.mul(x, y, 0.92); },
  mossy_stone_bricks(t) { TEX_PAINTERS.stone_bricks(t); const f = t.field(2); for (let i = 0; i < 256; i++) if (f[i] > 0.58) t.blend(i & 15, i >> 4, t.r() < 0.5 ? [80, 120, 50] : [100, 142, 58], 0.8); },
  bookshelf(t) {
    P.planks(t, ['#6b5130', '#a8834f', '#b8925c', '#c4a06a']);
    const cols = ['#8e2f2f', '#2f4f8e', '#3d7a3a', '#8e7a2f', '#6a2f8e', '#2f8e86', '#a0522d'].map(hexToRgb);
    for (const sy of [1, 9]) {
      for (let y = sy; y < sy + 6; y++) for (let x = 1; x < 15; x++) t.set(x, y, [40, 28, 18]);
      let x = 1;
      while (x < 15) {
        const w = t.r() < 0.3 ? 2 : 1, h = t.r.int(4, 6), c = t.r.pick(cols);
        for (let i = 0; i < w && x + i < 15; i++) for (let y = sy + 6 - h; y < sy + 6; y++) t.set(x + i, y, shadeRgb(c, i === 0 ? 1.1 : 0.9));
        t.set(x, sy + 6 - h + 1, [220, 200, 120]);
        x += w + (t.r() < 0.15 ? 1 : 0);
      }
    }
  },
  crafting_top(t) {
    P.planks(t, ['#5f4527', '#9a7646', '#a8834f', '#b8925c']);
    for (let i = 0; i < 16; i++) { t.set(i, 0, [60, 42, 24]); t.set(i, 15, [60, 42, 24]); t.set(0, i, [60, 42, 24]); t.set(15, i, [60, 42, 24]); }
    for (let i = 2; i < 14; i++) { t.set(i, 5, [80, 58, 34]); t.set(i, 10, [80, 58, 34]); t.set(5, i, [80, 58, 34]); t.set(10, i, [80, 58, 34]); }
  },
  crafting_side(t) {
    P.planks(t, ['#6b5130', '#a8834f', '#b8925c', '#c4a06a']);
    for (let i = 0; i < 16; i++) { t.set(i, 0, [70, 50, 28]); t.set(i, 1, [120, 90, 52]); }
    // saw
    t.mask(['oooooooo', 'mmmmmmmh', '.v.v.v.v'], { o: '#4a3a2a', m: '#b8bcc4', h: '#7a5a30', v: '#8e929a' }, 4, 5);
    // hammer
    t.mask(['.hhh', '.hhh', '..w.', '..w.', '..w.'], { h: '#8e929a', w: '#7a5a30' }, 2, 9);
  },
  crafting_front(t) {
    TEX_PAINTERS.crafting_side(t);
    t.mask(['ss....', '.ss...', '..ss..', '...ww.', '....ww'], { s: '#c8ccd4', w: '#7a5a30' }, 9, 9);
  },
  furnace_side(t) { P.cobble(t, ['#6e6e72', '#7c7c80', '#636367', '#86868a'], '#444448'); for (let i = 0; i < 16; i++) { t.set(i, 0, [120, 120, 124]); t.set(i, 15, [60, 60, 64]); } },
  furnace_top(t) { t.noise(['#7a7a7e', '#848488', '#8e8e92'], 1, 0.05); t.bevel(1.12, 0.78); for (let i = 3; i < 13; i++) { t.set(i, 3, [92, 92, 96]); t.set(i, 12, [92, 92, 96]); t.set(3, i, [92, 92, 96]); t.set(12, i, [92, 92, 96]); } },
  furnace_front(t) {
    TEX_PAINTERS.furnace_side(t);
    for (let y = 8; y < 14; y++) for (let x = 3; x < 13; x++) t.set(x, y, [20, 20, 22]);
    for (let x = 3; x < 13; x++) { t.set(x, 7, [140, 140, 144]); t.set(x, 14, [70, 70, 74]); }
    for (let x = 4; x < 12; x += 2) t.set(x, 10, [50, 50, 54]);
    for (let x = 4; x < 12; x++) t.set(x, 3, [60, 60, 64]);
  },
  furnace_front_lit(t) {
    TEX_PAINTERS.furnace_front(t);
    for (let y = 9; y < 14; y++) for (let x = 4; x < 12; x++) {
      const h = 13 - y + Math.sin(x * 1.7) * 1.5;
      const c = h > 3.5 ? [255, 230, 120] : h > 1.8 ? [255, 160, 40] : [210, 70, 20];
      if (t.r() < 0.9) t.set(x, y, c);
    }
  },
  torch(t) {
    t.clear();
    t.mask([
      '......yy......',
      '.....yYYy.....',
      '.....YWWY.....',
      '.....oYYo.....',
      '......ww......',
      '......wW......',
      '......wW......',
      '......wW......',
      '......wW......',
      '......wW......',
      '......wW......',
    ], { y: '#ffb02e', Y: '#ffe066', W: '#fffbe0', o: '#e06a10', w: '#8a6438', W_: '#5e4226', }, 1, 3);
    for (let y = 8; y < 14; y++) t.set(8, y, [94, 66, 38]);
  },
  chest_side(t) {
    P.planks(t, ['#5a3e1e', '#94692e', '#a37636', '#b0843e']);
    for (let i = 0; i < 16; i++) { t.set(0, i, [50, 34, 16]); t.set(15, i, [50, 34, 16]); t.set(i, 0, [50, 34, 16]); t.set(i, 15, [50, 34, 16]); t.set(i, 6, [50, 34, 16]); }
    for (let i = 1; i < 15; i++) t.set(i, 5, [130, 92, 44]);
  },
  chest_front(t) { TEX_PAINTERS.chest_side(t); t.mask(['oooo', 'oyyo', 'oYyo', 'oyyo', 'oooo'], { o: '#3a3a3e', y: '#d8d8dc', Y: '#9a9aa0' }, 6, 4); },
  chest_top(t) { P.planks(t, ['#5a3e1e', '#94692e', '#a37636', '#b0843e']); for (let i = 0; i < 16; i++) { t.set(0, i, [50, 34, 16]); t.set(15, i, [50, 34, 16]); t.set(i, 0, [50, 34, 16]); t.set(i, 15, [50, 34, 16]); } },
  glow_lamp(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, d = Math.sqrt(dx * dx + dy * dy);
      t.set(x, y, mixRgb([255, 250, 210], [240, 170, 60], clamp(d / 10, 0, 1)));
    }
    for (let i = 0; i < 16; i++) { t.set(i, 0, [90, 60, 30]); t.set(i, 15, [70, 46, 22]); t.set(0, i, [90, 60, 30]); t.set(15, i, [70, 46, 22]); t.set(i, 7, [120, 80, 40]); t.set(7, i, [120, 80, 40]); }
  },
  cactus_side(t) {
    t.clear();
    for (let y = 0; y < 16; y++) for (let x = 1; x < 15; x++) {
      let c = (x % 4 === 1) ? [56, 120, 40] : [72, 148, 52];
      if (x === 1 || x === 14) c = [44, 96, 32];
      t.set(x, y, shadeRgb(c, 0.95 + t.r() * 0.1));
    }
    for (let i = 0; i < 10; i++) { const x = t.r.pick([2, 6, 10, 13]), y = t.r.int(0, 15); t.set(x, y, [230, 230, 180]); }
  },
  cactus_top(t) { t.clear(); for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); t.set(x, y, d > 5.5 ? [56, 120, 40] : d > 3 ? [80, 156, 58] : [96, 170, 70]); } },
  flower_red(t) { P.crossPlant(t, '#3d7a2a', { rows: ['.r.r.', 'rRrRr', 'rRRRr', '.rRr.', '..r..'], map: { r: '#c41e3a', R: '#ef4456' }, x: 5, y: 2 }, null, 4); },
  flower_yellow(t) { P.crossPlant(t, '#3d7a2a', { rows: ['.y.y.', 'yYyYy', '.YoY.', 'yYyYy', '.y.y.'], map: { y: '#f5c518', Y: '#ffe25c', o: '#c86a10' }, x: 5, y: 2 }, null, 4); },
  flower_blue(t) { P.crossPlant(t, '#3d7a2a', { rows: ['..b..', '.bBb.', 'bBwBb', '.b.b.', '.b.b.'], map: { b: '#3a6ee8', B: '#7aa6ff', w: '#e8f0ff' }, x: 5, y: 2 }, null, 4); },
  tall_grass(t) {
    t.clear();
    const g = ['#4e8a2c', '#5a9a33', '#64a838', '#6fb53f', '#3f7424'].map(hexToRgb);
    for (let b = 0; b < 9; b++) {
      let x = t.r.int(1, 14); const h = t.r.int(6, 14); const lean = t.r.range(-0.4, 0.4); const c = t.r.pick(g);
      for (let k = 0; k < h; k++) t.set(Math.round(x + lean * k), 15 - k, shadeRgb(c, 0.8 + k / h * 0.35));
    }
  },
  mushroom(t) { t.clear(); t.mask(['..rrrr..', '.rRwrRr.', 'rRRrrwRr', 'rrwrrrrr', '..ssss..', '...ss...', '...ss...', '..ssss..'], { r: '#b8282c', R: '#e04448', w: '#f4eee0', s: '#e8dcc4' }, 4, 7); },
  dead_bush(t) { t.clear(); t.mask(['b.....b.', '.b...b.b', '.b..b..b', '..b.b.b.', '...bbb..', '....b...', '....b...', '...bb...'], { b: '#8a6a3a' }, 4, 8); t.mask(['..b..', 'b.b.b', '.bbb.'], { b: '#6e5230' }, 0, 7); },
  wool_white: t => P.wool(t, '#e9ecec'), wool_red: t => P.wool(t, '#b02e26'), wool_blue: t => P.wool(t, '#3c44aa'), wool_yellow: t => P.wool(t, '#fed83d'), wool_green: t => P.wool(t, '#5e7c16'),
  wool_black: t => P.wool(t, '#2a2a30'), wool_purple: t => P.wool(t, '#8932b8'), wool_orange: t => P.wool(t, '#f9801d'), wool_cyan: t => P.wool(t, '#169c9c'), wool_pink: t => P.wool(t, '#f38baa'),
  iron_block: t => P.metalBlock(t, ['#f2f2f2', '#d8d8d8', '#b8b8b8', '#8a8a8a']),
  gold_block: t => P.metalBlock(t, ['#fff7a0', '#f6d23a', '#d8a81c', '#a87a0c']),
  diamond_block: t => P.metalBlock(t, ['#d8fffb', '#7ae8e2', '#3cc4c0', '#1c8a8a']),
  copper_block: t => P.metalBlock(t, ['#f8b48a', '#e0804e', '#b85c34', '#8a3e20']),
  coal_block(t) { t.noise(['#141416', '#1c1c1f', '#242428', '#2c2c30'], 1, 0.08); t.speckle(8, ['#3c3c42']); t.bevel(1.4, 0.8); },
  shale(t) {
    for (let y = 0; y < 16; y++) { const band = hash32(y * 5 + 7) % 3; for (let x = 0; x < 16; x++) t.set(x, y, shadeRgb([[70, 72, 80], [60, 62, 70], [78, 80, 88]][band], 0.92 + t.r() * 0.16)); }
    for (let i = 0; i < 4; i++) { const y = t.r.int(0, 15), x = t.r.int(0, 10); for (let k = 0; k < 5; k++) t.set(x + k, y, [44, 46, 52]); }
  },
  shale_top(t) { t.noise(['#40424a', '#484a52', '#50525a'], 1, 0.08); t.bevel(1.1, 0.85); },
  bed_top(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, y < 5 ? shadeRgb([236, 236, 236], 0.94 + t.r() * 0.08) : shadeRgb((x + y) % 6 < 3 ? [176, 40, 44] : [196, 52, 54], 0.95 + t.r() * 0.08));
    for (let x = 0; x < 16; x++) t.set(x, 5, [130, 26, 30]);
    t.bevel(1.05, 0.75);
  },
  bed_side(t) { P.planks(t, ['#6b5130', '#a8834f', '#b8925c', '#c4a06a']); for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) t.set(x, y, x < 4 ? [230, 230, 230] : shadeRgb([180, 42, 46], 0.95 + t.r() * 0.08)); },
  hay_top(t) { t.noise(['#b8962a', '#c8a632', '#d4b23c'], 0, 0.1); for (let i = 0; i < 16; i++) { t.set(i, 0, [120, 90, 20]); t.set(i, 15, [120, 90, 20]); t.set(0, i, [120, 90, 20]); t.set(15, i, [120, 90, 20]); } },
  hay_side(t) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, shadeRgb((x % 3) ? [200, 166, 50] : [170, 136, 36], 0.9 + t.r() * 0.2)); for (const y of [3, 12]) for (let x = 0; x < 16; x++) t.set(x, y, [110, 70, 30]); },
  gourd_side(t) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const rib = (x % 5 === 0); t.set(x, y, shadeRgb(rib ? [190, 110, 20] : [226, 142, 30], 0.92 + t.r() * 0.1)); } },
  gourd_top(t) { TEX_PAINTERS.gourd_side(t); t.rect(6, 6, 4, 4, '#5a7a2a'); t.rect(7, 7, 2, 2, '#3e5a1c'); },
  berry_bush(t) { P.leaves(t, ['#244a24', '#2e5a2c', '#376a33', '#41783a'], 0.25); for (let i = 0; i < 6; i++) { const x = t.r.int(1, 14), y = t.r.int(2, 14); t.set(x, y, [255, 200, 60]); t.set(x + 1, y, [255, 140, 40]); t.set(x, y + 1, [220, 110, 30]); } },
  ladder(t) { t.clear(); for (let y = 0; y < 16; y++) { t.set(2, y, [120, 88, 50]); t.set(3, y, [96, 70, 40]); t.set(12, y, [120, 88, 50]); t.set(13, y, [96, 70, 40]); } for (const y of [2, 6, 10, 14]) for (let x = 2; x < 14; x++) { t.set(x, y, [150, 112, 66]); t.set(x, y + 1, [96, 70, 40]); } },
  // ---------- Cinderlands ----------
  cinderrock(t) {
    t.noise(['#4a1c1c', '#5a2222', '#662828', '#742e2c', '#82362f'], 1, 0.1);
    for (let i = 0; i < 4; i++) { let x = t.r.int(0, 15), y = t.r.int(0, 15); for (let k = 0; k < 5; k++) { t.set(x, y, [44, 14, 16]); x += t.r.int(-1, 1); y++; } }
    t.speckle(6, ['#9a4a3a', '#3a1214']);
  },
  ashsand(t) { t.noise(['#3e342e', '#463a33', '#4f423a', '#584a40'], 1, 0.08); t.speckle(5, ['#ff7a2a', '#c8501a']); t.speckle(8, ['#2c2420', '#6a5a4e']); },
  basalt_side(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const col = (x / 4) | 0; let c = [[52, 52, 58], [60, 60, 66], [46, 46, 52], [56, 56, 62]][col];
      if (x % 4 === 3) c = [32, 32, 36];
      t.set(x, y, shadeRgb(c, 0.9 + t.r() * 0.2));
    }
  },
  basalt_top(t) { t.noise(['#38383e', '#424248', '#4c4c52'], 1, 0.08); for (let i = 0; i < 16; i++) { t.set(i, (i * 3) & 15, [28, 28, 32]); t.set((i * 5 + 3) & 15, i, [28, 28, 32]); } },
  magma(t) {
    t.noise(['#3a1410', '#48180f', '#561e12'], 1, 0.1);
    const f = t.field(1);
    for (let i = 0; i < 256; i++) { const v = f[i]; if (v > 0.47 && v < 0.56) t.set(i & 15, i >> 4, [255, 120 + ((v - 0.47) * 1200 | 0), 30]); else if (v > 0.44 && v < 0.6) t.set(i & 15, i >> 4, [200, 60, 20]); }
  },
  sunfire_ore(t) { TEX_PAINTERS.cinderrock(t); t.ore(['#fffbe0', '#ffd23a', '#ff8a10'], 5, 3); },
  ember_stem(t) {
    P.bark(t, ['#3a1220', '#4a1628', '#581c30', '#661f36'], false);
    for (let i = 0; i < 3; i++) { let x = t.r.int(1, 14); for (let y = 0; y < 16; y++) { if (t.r() < 0.8) t.set(x, y, [255, 110, 40]); if (t.r() < 0.3) x = clamp(x + t.r.int(-1, 1), 0, 15); } }
  },
  ember_stem_top(t) { P.logTop(t, ['#3a1220', '#4a1628'], ['#8a2a3a', '#a23848', '#ff7a30']); },
  ember_planks(t) { P.planks(t, ['#3a1424', '#6a2438', '#782a40', '#86324a']); },
  ember_cap(t) {
    t.noise(['#a8240e', '#c22e12', '#d63c16', '#e8501c'], 1, 0.1);
    for (let i = 0; i < 7; i++) { const x = t.r.int(0, 14), y = t.r.int(0, 14); t.set(x, y, [255, 220, 120]); t.set(x + 1, y, [255, 180, 80]); t.set(x, y + 1, [255, 180, 80]); }
  },
  lumen_crystal(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = (Math.abs(((x + y) % 8) - 4) + Math.abs(((x - y + 16) % 8) - 4)) / 8;
      t.set(x, y, mixRgb([120, 255, 240], [30, 170, 200], v + t.r() * 0.1));
    }
    t.speckle(10, ['#ffffff', '#d8fffa']);
  },
  cinder_bricks(t) { P.bricks(t, ['#3c1418', '#461a1e', '#341014'], '#1e0a0c', 8, 8); },
  ember_portal(t) { P.portal(t, '#ff5a10', '#ffb040', '#fff2c0'); },
  void_portal(t) { P.portal(t, '#3a0a6a', '#8a3aff', '#e0c8ff'); },
  home_portal(t) { P.portal(t, '#0a4a6a', '#3ac8ff', '#e0fbff'); },
  // ---------- Voidreach ----------
  voidstone(t) { t.noise(['#c8c2d8', '#d0cadf', '#d8d2e6', '#bfb8d0'], 1, 0.05); t.speckle(10, ['#a89ec0', '#9a8fb6', '#e8e4f2']); },
  void_bricks(t) { P.bricks(t, ['#5a3a7a', '#643f86', '#4e3270'], '#2a1a3e', 8, 8); },
  astral_pillar(t) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const g = (x % 5 === 0) ? 0.8 : 1; t.set(x, y, shadeRgb([150, 110, 190], g * (0.95 + t.r() * 0.08))); } for (let x = 0; x < 16; x++) { t.set(x, 0, [190, 160, 220]); t.set(x, 15, [90, 60, 120]); } },
  astral_pillar_top(t) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); t.set(x, y, shadeRgb(d > 6 ? [110, 80, 140] : (d | 0) % 3 === 0 ? [130, 96, 166] : [156, 118, 196], 0.95 + t.r() * 0.08)); } },
  starbloom(t) {
    t.clear();
    t.mask(['.......s.......', '......sSs......', '...s..sWs..s...', '....sSWWWSs....', '.....sWYWs.....', '....sSWWWSs....', '...s..sWs..s...', '......sSs......', '.......s.......'], { s: '#a070ff', S: '#d0a8ff', W: '#ffffff', Y: '#fff2a0' }, 0, 0);
    for (let y = 9; y < 16; y++) t.set(7, y, [90, 60, 140]);
    t.mask(['ss..', '.sss'], { s: '#6a3aa0' }, 8, 12); t.mask(['..ss', 'sss.'], { s: '#6a3aa0' }, 3, 13);
  },
  void_crystal(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = (Math.abs(((x * 2 + y) % 10) - 5)) / 5;
      t.set(x, y, mixRgb([230, 180, 255], [110, 40, 200], v * 0.8 + t.r() * 0.2));
    }
    t.speckle(8, ['#ffffff']);
  },
  rift_side_ember(t) { TEX_PAINTERS.obsidian(t); t.mask(['..o..', '.ooo.', 'oo.oo', '.ooo.', '..o..'], { o: '#ff8a20' }, 5, 5); t.set(7, 7, [255, 240, 160]); for (let i = 0; i < 16; i++) { t.set(i, 0, [255, 120, 30]); t.set(i, 15, [120, 40, 10]); } },
  rift_top_ember(t) { TEX_PAINTERS.obsidian(t); for (let i = 2; i < 14; i++) { t.set(i, i, [255, 140, 40]); t.set(15 - i, i, [255, 140, 40]); } t.rect(6, 6, 4, 4, '#ffe080'); },
  rift_side_void(t) { TEX_PAINTERS.obsidian(t); t.mask(['..o..', '.o.o.', 'o.o.o', '.o.o.', '..o..'], { o: '#b070ff' }, 5, 5); t.set(7, 7, [240, 220, 255]); for (let i = 0; i < 16; i++) { t.set(i, 0, [170, 100, 255]); t.set(i, 15, [60, 20, 110]); } },
  rift_top_void(t) { TEX_PAINTERS.obsidian(t); for (let i = 2; i < 14; i++) { t.set(i, 7, [170, 100, 255]); t.set(7, i, [170, 100, 255]); } t.rect(6, 6, 4, 4, '#e8d0ff'); },
};

// crack overlay stages
function paintCrack(t, stage) {
  t.clear();
  const r = makeRng(999);
  const lines = 2 + stage * 2;
  for (let l = 0; l < lines; l++) {
    let x = 7.5 + r.range(-2, 2), y = 7.5 + r.range(-2, 2);
    const ang = r() * Math.PI * 2, len = 2 + stage * 0.9 + r() * 2;
    for (let k = 0; k < len; k++) {
      t.set(Math.round(x), Math.round(y), [0, 0, 0], 200);
      x += Math.cos(ang + r.range(-0.6, 0.6)); y += Math.sin(ang + r.range(-0.6, 0.6));
    }
  }
}

// ----------------------------------------------------------------------------
//  Item icon painters (16x16) — hand authored pixel masks
// ----------------------------------------------------------------------------
const TIER_PAL = {
  wood: { H: '#c4a06a', M: '#a07a46', D: '#6e5230' },
  stone: { H: '#a8a8ac', M: '#84848a', D: '#56565c' },
  iron: { H: '#ffffff', M: '#d4d4d8', D: '#8e8e96' },
  diamond: { H: '#e4fffd', M: '#5fe6e0', D: '#1c9a9c' },
  sunfire: { H: '#fff6c0', M: '#ffb428', D: '#d0560c' },
  gold: { H: '#fff9b0', M: '#f6d23a', D: '#b8860b' },
  copper: { H: '#ffcfa8', M: '#e0804e', D: '#9a4a28' },
};
const HANDLE = { o: '#2a1c10', w: '#a8804c', W: '#6a4a28' };
const SHAPES = {
  pickaxe: [
    '................',
    '....oooooo......',
    '...oHHHHHHoo....',
    '..oHMMMMMMHHo...',
    '..oMDooooDMMHo..',
    '...oo...owoDMHo.',
    '.......owWo.oDMo',
    '......owWo...oMo',
    '.....owWo....oDo',
    '....owWo.....oo.',
    '...owWo.........',
    '..owWo..........',
    '.owWo...........',
    '.oWo............',
    '..o.............',
    '................'],
  axe: [
    '................',
    '........ooo.....',
    '.......oHHHo....',
    '......oHMMMHo...',
    '......oMMMwMHo..',
    '......oDMwWoMo..',
    '.......oowWoDo..',
    '........owWooo..',
    '.......owWo.....',
    '......owWo......',
    '.....owWo.......',
    '....owWo........',
    '...owWo.........',
    '..owWo..........',
    '..oWo...........',
    '...o............'],
  shovel: [
    '................',
    '...........ooo..',
    '..........oHHHo.',
    '.........oHMMMo.',
    '.........oMMMDo.',
    '........owoDDo..',
    '.......owWooo...',
    '......owWo......',
    '.....owWo.......',
    '....owWo........',
    '...owWo.........',
    '..owWo..........',
    '.owWo...........',
    '.oWo............',
    '..o.............',
    '................'],
  sword: [
    '................',
    '............ooo.',
    '...........oHHo.',
    '..........oHMHo.',
    '.........oHMDo..',
    '........oHMDo...',
    '.......oHMDo....',
    '..oo..oHMDo.....',
    '..oGooHMDo......',
    '...oGHMDo.......',
    '....oGDo........',
    '...owoGGo.......',
    '..owWo.oGo......',
    '.oWWo...oo......',
    '.ooo............',
    '................'],
  helmet: [
    '................',
    '................',
    '................',
    '....oooooooo....',
    '...oHHHHHHHMo...',
    '..oHMMMMMMMMDo..',
    '..oHMMMMMMMMDo..',
    '..oMMooooooMDo..',
    '..oMDo....oMDo..',
    '..oMDo....oMDo..',
    '..oooo....oooo..',
    '................'],
  chestplate: [
    '................',
    '..oooo....oooo..',
    '.oHHMoooooMMDo..',
    '.oHMMMHHMMMMDo..',
    '.oHMMMMMMMMMDo..',
    '.ooMMMMMMMMMoo..',
    '...oMMMMMMMDo...',
    '...oHMMMMMMDo...',
    '...oMMMMMMMDo...',
    '...oMMMMMMMDo...',
    '...oMMMMMMDDo...',
    '...oooooooooo...'],
  leggings: [
    '................',
    '...oooooooooo...',
    '...oHHHHHHHMo...',
    '...oHMMMMMMDo...',
    '...oMMMooMMDo...',
    '...oMMo..oMDo...',
    '...oMMo..oMDo...',
    '...oMMo..oMDo...',
    '...oMMo..oMDo...',
    '...oMDo..oMDo...',
    '...oooo..oooo...'],
  boots: [
    '................',
    '................',
    '................',
    '................',
    '...oooo..oooo...',
    '...oHMo..oHMo...',
    '...oMDo..oMDo...',
    '...oMDo..oMDo...',
    '..oHMDo..oHMDo..',
    '.oHMMDo..oMMMDo.',
    '.oMMMDo..oMMMDo.',
    '.oooooo..oooooo.'],
  ingot: [
    '................', '................', '................', '................', '................',
    '.....ooooooo....',
    '....oHHHHHHHo...',
    '...oHMMMMMMHDo..',
    '..oHHHHHHHHMDo..',
    '..oMMMMMMMMMDo..',
    '..oMMMMMMMMDo...',
    '..oDDDDDDDDo....',
    '..ooooooooo.....'],
  gem: [
    '................', '................', '................',
    '......oooo......',
    '.....oHHHHo.....',
    '....oHHMMHHo....',
    '...oHMMMMMMDo...',
    '..oHMMMHMMMMDo..',
    '..oMMMMMMMMDDo..',
    '...oMMMMMMDDo...',
    '....oMMMMDDo....',
    '.....oMMDDo.....',
    '......oDDo......',
    '.......oo.......'],
  raw: [
    '................', '................', '................', '................',
    '......ooo.......',
    '....ooHHMoo.....',
    '...oHHMMMMDo....',
    '..oHMMMDMMMDo...',
    '..oMMDMMMMDDo...',
    '...oMMMMDMMDo...',
    '...oDMMMMMDo....',
    '....oDDDDDo.....',
    '.....ooooo......'],
};

function iconFromShape(t, shape, pal, extra = {}) {
  t.clear();
  t.mask(SHAPES[shape], Object.assign({}, HANDLE, pal, { G: '#c8a040' }, extra));
}

const ITEM_PAINTERS = {
  stick(t) { t.clear(); t.mask(['............oo', '...........owo', '..........owWo', '.........owWo.', '........owWo..', '.......owWo...', '......owWo....', '.....owWo.....', '....owWo......', '...owWo.......', '..owWo........', '..oWo.........', '...o..........'], HANDLE, 1, 1); },
  coal(t) { t.clear(); t.mask(SHAPES.raw, { o: '#0c0c0e', H: '#4a4a52', M: '#26262a', D: '#151518' }); },
  raw_iron(t) { t.clear(); t.mask(SHAPES.raw, { o: '#4a3020', H: '#f0d0b4', M: '#c89a7c', D: '#8a6248' }); },
  raw_gold(t) { t.clear(); t.mask(SHAPES.raw, { o: '#5a3a08', H: '#fff59a', M: '#e8be28', D: '#a8800c' }); },
  raw_copper(t) { t.clear(); t.mask(SHAPES.raw, { o: '#4a2010', H: '#ffc49a', M: '#d8703e', D: '#4fae92' }); },
  raw_sunfire(t) { t.clear(); t.mask(SHAPES.raw, { o: '#5a1a04', H: '#fffbe0', M: '#ffb020', D: '#e0500c' }); },
  iron_ingot(t) { t.clear(); t.mask(SHAPES.ingot, Object.assign({ o: '#3a3a40' }, TIER_PAL.iron)); },
  gold_ingot(t) { t.clear(); t.mask(SHAPES.ingot, Object.assign({ o: '#5a3a08' }, TIER_PAL.gold)); },
  copper_ingot(t) { t.clear(); t.mask(SHAPES.ingot, Object.assign({ o: '#4a2010' }, TIER_PAL.copper)); },
  sunfire_ingot(t) { t.clear(); t.mask(SHAPES.ingot, Object.assign({ o: '#5a1a04' }, TIER_PAL.sunfire)); },
  diamond(t) { t.clear(); t.mask(SHAPES.gem, Object.assign({ o: '#0c4a4c' }, TIER_PAL.diamond)); },
  flint(t) { t.clear(); t.mask(['......oo......', '.....oHMo.....', '....oHMMDo....', '...oHMMMMDo...', '...oMMMHMDo...', '..oMMMMMMDDo..', '..oMMDMMMDo...', '...oMMMMDDo...', '....oDDDDo....', '.....oooo.....'], { o: '#141418', H: '#8a8a94', M: '#4a4a54', D: '#2a2a30' }, 1, 3); },
  string(t) { t.clear(); t.mask(['..........ww..', '.........w..w.', '........w...w.', '.......w...w..', '......w...w...', '.....w...w....', '....w...w.....', '...w...w......', '..w...w.......', '.w...w........', '.w..w.........', '..ww..........'], { w: '#e8e8ec' }, 1, 2); },
  feather(t) { t.clear(); t.mask(['...........ww', '.........wwWw', '........wwWw.', '.......wwWww.', '......wwWww..', '.....wwWww...', '....wwWww....', '...wwWww.....', '...wWww......', '..wWw........', '.sW..........', 's............'], { w: '#f4f4f4', W: '#c8c8d0', s: '#a8a8b0' }, 1, 2); },
  bone(t) { t.clear(); t.mask(['..........oo..', '.........owwo.', '........owwWo.', '.......owWWo..', '......owWo....', '.....owWo.....', '....owWo......', '...owWo.......', '..owWWo.......', '.owwWo........', '.owwo.........', '..oo..........'], { o: '#6a6458', w: '#f0ead8', W: '#cfc7b0' }, 1, 2); },
  arrow(t) { t.clear(); t.mask(['..........ooo.', '.........oHHo.', '..........oHo.', '.........owoo.', '........owo...', '.......owo....', '......owo.....', '.....owo......', '..f.owo.......', '..fowo........', '..ffo.........', '.fff..........'], { o: '#2a2a2e', H: '#c8c8d0', w: '#a8804c', f: '#f0f0f0' }, 1, 2); },
  bow(t) { t.clear(); t.mask(['......oooo....', '.....owwWo....', '....owo..s....', '...owo...s....', '...ow....s....', '..owo....s....', '..ow.....s....', '..ow.....s....', '..owo....s....', '...ow....s....', '...owo...s....', '....owo..s....', '.....owwWo....', '......oooo....'], { o: '#3a2410', w: '#a8743c', W: '#7a5228', s: '#e8e8e8' }, 1, 1); },
  apple(t) { t.clear(); t.mask(['.......s......', '......sl......', '.....slll.....', '...oo.s.oo....', '..oRRoorrro...', '.oRWRrrrrrro..', '.oRRrrrrrrro..', '.orrrrrrrrdo..', '.orrrrrrrrdo..', '..orrrrrrddo..', '..ordrrrddo...', '...oddddoo....', '....oooo......'], { s: '#5a3a1a', l: '#4a9a2a', o: '#4a0c0c', R: '#ff6a6a', W: '#ffffff', r: '#d42a2a', d: '#9a1818' }, 1, 1); },
  glowberries(t) { t.clear(); t.mask(['....ll........', '...l..l.......', '..oo...oo.....', '.oYYo.oYyo....', '.oYyo.oyyo....', '..oo...oo.....', '.....oo.......', '....oYyo......', '....oyyo......', '.....oo.......'], { l: '#3a7a2a', o: '#7a3a08', Y: '#fff2a0', y: '#ffa020' }, 2, 3); },
  raw_ham(t) { t.clear(); t.mask(['....oooo......', '...oPPPPoo....', '..oPpPPPPPo...', '.oPPPPpPPPPo..', '.oPpPPPPPPPo..', '.oPPPPPPpPPo..', '..oPPPPPPPo...', '...ooPPPPo....', '.....oowo.....', '......oWWo....', '.......oWWo...', '........oo....'], { o: '#6a2a2a', P: '#f4a0a0', p: '#ffd0d0', w: '#e8e0d0', W: '#f8f4ea' }, 1, 2); },
  cooked_ham(t) { t.clear(); t.mask(['....oooo......', '...oPPPPoo....', '..oPpPPPPPo...', '.oPPPPpPPPPo..', '.oPpPPPPPPPo..', '.oPPPPPPpPPo..', '..oPPPPPPPo...', '...ooPPPPo....', '.....oowo.....', '......oWWo....', '.......oWWo...', '........oo....'], { o: '#3a1a08', P: '#b0642a', p: '#d48a46', w: '#e8e0d0', W: '#f8f4ea' }, 1, 2); },
  raw_mutton(t) { t.clear(); t.mask(['...ooooooo....', '..oRRRRRRRo...', '.oRrRRWRRRRo..', '.oRRRRRWRrRo..', '.oRRrRRRRRRo..', '..oRRRRRRRo...', '...ooooooo....'], { o: '#5a1a1a', R: '#d84a4a', r: '#ff8a8a', W: '#f8e8e0' }, 1, 5); },
  cooked_mutton(t) { t.clear(); t.mask(['...ooooooo....', '..oRRRRRRRo...', '.oRrRRWRRRRo..', '.oRRRRRWRrRo..', '.oRRrRRRRRRo..', '..oRRRRRRRo...', '...ooooooo....'], { o: '#2a1208', R: '#8a4a22', r: '#b0703a', W: '#d8c0a0' }, 1, 5); },
  raw_venison(t) { t.clear(); t.mask(['.....ooooo....', '...ooRRRRRo...', '..oRRrRRRRRo..', '.oRRRRRRrRRo..', '.oRrRRRRRRo...', '.oRRRRRRRo....', '..oRRRRoo.....', '...oooo.......'], { o: '#4a1010', R: '#b83030', r: '#e86060' }, 1, 4); },
  cooked_venison(t) { t.clear(); t.mask(['.....ooooo....', '...ooRRRRRo...', '..oRRrRRRRRo..', '.oRRRRRRrRRo..', '.oRrRRRRRRo...', '.oRRRRRRRo....', '..oRRRRoo.....', '...oooo.......'], { o: '#2a1208', R: '#7a3a1a', r: '#a8622e' }, 1, 4); },
  raw_poultry(t) { t.clear(); t.mask(['.....oooo.....', '....oPPPPo....', '...oPpPPPPo...', '...oPPPPPPo...', '...oPPPpPPo...', '....oPPPPo....', '.....oPPo.....', '......ow......', '......oWo.....', '.....oWWWo....', '......ooo.....'], { o: '#7a4a3a', P: '#f8c8b0', p: '#fff0e8', w: '#e8e0d0', W: '#f8f4ea' }, 1, 2); },
  cooked_poultry(t) { t.clear(); t.mask(['.....oooo.....', '....oPPPPo....', '...oPpPPPPo...', '...oPPPPPPo...', '...oPPPpPPo...', '....oPPPPo....', '.....oPPo.....', '......ow......', '......oWo.....', '.....oWWWo....', '......ooo.....'], { o: '#3a1a08', P: '#c87a3a', p: '#e8a868', w: '#e8e0d0', W: '#f8f4ea' }, 1, 2); },
  wisp_essence(t) {
    t.clear();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 8, d = Math.sqrt(dx * dx + dy * dy);
      const sw = Math.sin(Math.atan2(dy, dx) * 2 + d * 0.9) * 0.5 + 0.5;
      if (d < 6.2) t.set(x, y, mixRgb([255, 250, 200], mixRgb([255, 90, 10], [255, 190, 40], sw), clamp(d / 6, 0, 1)), d > 5.5 ? 200 : 255);
    }
  },
  void_heart(t) {
    t.clear();
    t.mask(['..ooo...ooo...', '.oHHMo.oHMMo..', 'oHWHMMoHMMMDo.', 'oHHMMMMMMMMDo.', 'oMMMMMMMMMMDo.', '.oMMMMMMMMDo..', '..oMMMMMMDo...', '...oMMMMDo....', '....oMMDo.....', '.....oDo......', '......o.......'], { o: '#1a0630', H: '#e0b0ff', W: '#ffffff', M: '#9a40f0', D: '#4a1890' }, 1, 3);
  },
  guide_book(t) { t.clear(); t.mask(['..oooooooooo..', '..oBBBBBBBBpo.', '..oBGGGGGGBpo.', '..oBGBBBBGBpo.', '..oBGGGGGGBpo.', '..oBBBBBBBBpo.', '..oBBBYYBBBpo.', '..oBBYBBYBBpo.', '..oBBBYYBBBpo.', '..oBBBBBBBBpo.', '..oBBBBBBBBpo.', '..oooooooooo..'], { o: '#2a140a', B: '#7a3a1a', G: '#f2c84a', Y: '#ffd860', p: '#f4ecd8' }, 1, 2); },
};
// tool & armour painters
for (const tier of ['wood', 'stone', 'iron', 'diamond', 'sunfire']) {
  for (const tool of ['pickaxe', 'axe', 'shovel', 'sword']) ITEM_PAINTERS[tier + '_' + tool] = t => iconFromShape(t, tool, TIER_PAL[tier]);
}
for (const tier of ['iron', 'diamond', 'sunfire']) {
  for (const a of ['helmet', 'chestplate', 'leggings', 'boots']) ITEM_PAINTERS[tier + '_' + a] = t => iconFromShape(t, a, TIER_PAL[tier], { o: '#1a1a20' });
}

// ----------------------------------------------------------------------------
//  Texture assembly
// ----------------------------------------------------------------------------
const TEXTURE_NAMES = [];   // layer index -> name
const TEXTURE_INDEX = {};   // name -> layer
const TEXTURE_PIXELS = {};  // name -> Uint8ClampedArray
const ITEM_PIXELS = {};

function paint(name, fn) {
  const t = new Tex(strHash(name) ^ 0x9e3779b9);
  fn(t);
  return t.d;
}

function buildTextures() {
  for (const name of Object.keys(TEX_PAINTERS)) {
    TEXTURE_INDEX[name] = TEXTURE_NAMES.length;
    TEXTURE_NAMES.push(name);
    TEXTURE_PIXELS[name] = paint(name, TEX_PAINTERS[name]);
  }
  for (let s = 0; s < 10; s++) {
    const name = 'crack_' + s;
    TEXTURE_INDEX[name] = TEXTURE_NAMES.length; TEXTURE_NAMES.push(name);
    const t = new Tex(1); paintCrack(t, s); TEXTURE_PIXELS[name] = t.d;
  }
  for (const name of Object.keys(ITEM_PAINTERS)) ITEM_PIXELS[name] = paint(name, ITEM_PAINTERS[name]);
}

// per-block face texture layer table: [blockId*6 + face] ; faces: 0 +x,1 -x,2 +y,3 -y,4 +z,5 -z ; front stored separately
const FACE_TEX = new Int16Array(256 * 6).fill(0);
const FRONT_TEX = new Int16Array(256).fill(-1);
function buildFaceTable() {
  for (const b of BLOCKS) {
    if (!b.tex) continue;
    const tx = b.tex;
    const side = TEXTURE_INDEX[tx.side || tx.all];
    const top = TEXTURE_INDEX[tx.top || tx.all];
    const bot = TEXTURE_INDEX[tx.bottom || tx.all];
    if (side === undefined || top === undefined || bot === undefined) console.warn('missing tex for', b.key);
    FACE_TEX[b.id * 6 + 0] = side; FACE_TEX[b.id * 6 + 1] = side;
    FACE_TEX[b.id * 6 + 2] = top; FACE_TEX[b.id * 6 + 3] = bot;
    FACE_TEX[b.id * 6 + 4] = side; FACE_TEX[b.id * 6 + 5] = side;
    if (tx.front) FRONT_TEX[b.id] = TEXTURE_INDEX[tx.front];
  }
}

// average colour of a texture (for particles / map)
function texAvgColor(name) {
  const d = TEXTURE_PIXELS[name]; let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  return n ? [r / n, g / n, b / n] : [128, 128, 128];
}
