// ============================================================================
//  10_models.js — box-model creatures with painted pixel-art skins
// ============================================================================

// A painter for a face rect inside a model atlas
class FacePainter {
  constructor(img, W, x0, y0, w, h, rng) { this.img = img; this.W = W; this.x0 = x0; this.y0 = y0; this.w = w; this.h = h; this.r = rng; }
  set(x, y, c, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    c = hexToRgb(c);
    const i = ((this.y0 + y) * this.W + this.x0 + x) * 4;
    this.img[i] = c[0]; this.img[i + 1] = c[1]; this.img[i + 2] = c[2]; this.img[i + 3] = a;
  }
  get(x, y) { const i = ((this.y0 + y) * this.W + this.x0 + x) * 4; return [this.img[i], this.img[i + 1], this.img[i + 2]]; }
  mul(x, y, f) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.set(x, y, shadeRgb(this.get(x, y), f)); }
  fill(pal, opts = {}) {
    pal = pal.map(hexToRgb);
    const grad = opts.grad ?? 0.12, rough = opts.rough ?? 0.08;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = this.r();
      let c = pal[Math.min(pal.length - 1, Math.floor(Math.pow(t, opts.bias ?? 1) * pal.length))];
      const g = 1 + grad * (0.5 - y / Math.max(1, this.h - 1));
      c = shadeRgb(c, g * (1 + (this.r() - 0.5) * rough));
      this.set(x, y, c);
    }
    if (opts.edge !== false) for (let x = 0; x < this.w; x++) { this.mul(x, this.h - 1, 0.86); }
  }
  rect(x, y, w, h, c, a = 255) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, a); }
  mask(rows, map, ox = 0, oy = 0) {
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) { const c = map[rows[y][x]]; if (c) this.set(ox + x, oy + y, c); }
  }
  speckle(n, pal) { for (let i = 0; i < n; i++) this.set(this.r.int(0, this.w - 1), this.r.int(0, this.h - 1), this.r.pick(pal)); }
  clear() { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, [0, 0, 0], 0); }
  // centred horizontal position helper
  cx(w) { return Math.floor((this.w - w) / 2); }
}

// common painters
const paintFur = (pal, extra) => (p, face) => { p.fill(pal, { grad: face === 'bottom' ? -0.1 : 0.14 }); if (extra) extra(p, face); };
const eyes = (p, y, gap, col = '#1a1414', hi = '#ffffff', size = 1) => {
  const cx = p.w / 2;
  for (const s of [-1, 1]) {
    const x = Math.round(cx + s * gap / 2 - (s < 0 ? size : 0));
    p.rect(x, y, size, size + 1, col);
    p.set(x + (s < 0 ? 0 : size - 1), y, hi);
  }
};

// ---------------------------------------------------------------------------
//  Model definitions. Units are pixels (1/16 block). Creatures face +Z.
//  part: { n:name, p:parent, s:[w,h,d], at:[x,y,z] pivot, o:[x,y,z] box offset, paint, glow, alpha }
// ---------------------------------------------------------------------------
const HUMAN_FACE = (rows, map) => (p, face) => {
  if (face === 'front') { p.fill([map.skin], { grad: 0.05, rough: 0.04 }); p.mask(rows, map); }
  else if (face === 'top') p.fill([map.hair || map.skin], { grad: 0 });
  else if (face === 'back') p.fill([map.hair || map.skin], { grad: 0.1 });
  else { p.fill([map.skin]); if (map.hair) { p.rect(0, 0, p.w, 2, map.hair); p.rect(face === 'left' ? p.w - 3 : 0, 0, 3, 5, map.hair); } }
};

function humanoid(o) {
  // o: head, body, arm, leg painters; extras
  const parts = [
    { n: 'body', s: [8, 12, 4], at: [0, 12, 0], o: [0, 6, 0], paint: o.body },
    { n: 'head', p: 'body', s: [8, 8, 8], at: [0, 12, 0], o: [0, 4, 0], paint: o.head },
    { n: 'armR', p: 'body', s: [4, 12, 4], at: [-6, 10, 0], o: [0, -4, 0], paint: o.arm },
    { n: 'armL', p: 'body', s: [4, 12, 4], at: [6, 10, 0], o: [0, -4, 0], paint: o.arm },
    { n: 'legR', s: [4, 12, 4], at: [-2, 12, 0], o: [0, -6, 0], paint: o.leg },
    { n: 'legL', s: [4, 12, 4], at: [2, 12, 0], o: [0, -6, 0], paint: o.leg },
  ];
  if (o.extra) parts.push(...o.extra);
  return parts;
}

const MODEL_DEFS = {
  // ---------------- passive overworld ----------------
  bloomhog: {
    w: 0.9, h: 0.9, parts: [
      { n: 'body', s: [10, 8, 14], at: [0, 9, 0], o: [0, 0, 0], paint: paintFur(['#a86e5c', '#b47a66', '#9c6454', '#be8670'], (p, f) => { if (f === 'top') { p.rect(1, 2, p.w - 2, p.h - 5, '#4f7a2c'); p.speckle(12, ['#5e8c34', '#3e6624', '#79a83e']); } if (f === 'left' || f === 'right') { for (let x = 2; x < p.w - 2; x++) if (p.r() < 0.7) p.set(x, 0, '#4f7a2c'); } }) },
      { n: 'head', p: 'body', s: [8, 8, 7], at: [0, 1, 7], o: [0, 0, 3], paint: paintFur(['#b47a66', '#a86e5c', '#c08a74'], (p, f) => { if (f === 'front') { eyes(p, 2, 4, '#201010', '#fff'); p.rect(1, 1, 2, 1, '#7a4a3a'); p.rect(5, 1, 2, 1, '#7a4a3a'); } if (f === 'top') p.speckle(5, ['#4f7a2c']); }) },
      { n: 'snout', p: 'head', s: [4, 3, 2], at: [0, -1.5, 6.5], o: [0, 0, 0.5], paint: (p, f) => { p.fill(['#d49a88', '#c88c7a']); if (f === 'front') { p.set(1, 1, '#5a2a22'); p.set(2, 1, '#5a2a22'); } } },
      { n: 'tuskR', p: 'head', s: [1, 2, 1], at: [-2.5, -2.5, 6.5], o: [0, 0.5, 0], paint: p => p.fill(['#f4ecd8', '#e8dcc0']) },
      { n: 'tuskL', p: 'head', s: [1, 2, 1], at: [2.5, -2.5, 6.5], o: [0, 0.5, 0], paint: p => p.fill(['#f4ecd8', '#e8dcc0']) },
      { n: 'earR', p: 'head', s: [2, 3, 1], at: [-3, 4, 4], o: [0, 1, 0], paint: p => p.fill(['#9c6454', '#8a5444']) },
      { n: 'earL', p: 'head', s: [2, 3, 1], at: [3, 4, 4], o: [0, 1, 0], paint: p => p.fill(['#9c6454', '#8a5444']) },
      { n: 'flower', p: 'body', s: [3, 3, 3], at: [1, 4, -1], o: [0, 1.5, 0], paint: (p, f) => { p.fill(['#e84a6a', '#ff7a90']); if (f === 'top') p.set(1, 1, '#ffd84a'); } },
      { n: 'stem', p: 'body', s: [1, 2, 1], at: [1, 4, -1], o: [0, 0, 0], paint: p => p.fill(['#3e6624']) },
      { n: 'legFR', s: [3, 5, 3], at: [-3, 5, 4.5], o: [0, -2.5, 0], paint: paintFur(['#9c6454', '#8a5444'], (p) => p.rect(0, p.h - 1, p.w, 1, '#3a2620')) },
      { n: 'legFL', s: [3, 5, 3], at: [3, 5, 4.5], o: [0, -2.5, 0], paint: paintFur(['#9c6454', '#8a5444'], (p) => p.rect(0, p.h - 1, p.w, 1, '#3a2620')) },
      { n: 'legBR', s: [3, 5, 3], at: [-3, 5, -4.5], o: [0, -2.5, 0], paint: paintFur(['#9c6454', '#8a5444'], (p) => p.rect(0, p.h - 1, p.w, 1, '#3a2620')) },
      { n: 'legBL', s: [3, 5, 3], at: [3, 5, -4.5], o: [0, -2.5, 0], paint: paintFur(['#9c6454', '#8a5444'], (p) => p.rect(0, p.h - 1, p.w, 1, '#3a2620')) },
      { n: 'tail', p: 'body', s: [1, 1, 3], at: [0, 2, -7], o: [0, 0, -1.5], paint: p => p.fill(['#8a5444']) },
    ],
  },
  woolback: {
    w: 0.9, h: 1.3, parts: [
      { n: 'body', s: [12, 10, 15], at: [0, 13, 0], o: [0, 0, 0], paint: (p, f) => { p.fill(['#efe9dc', '#e4ddcc', '#f6f2ea', '#d8d0bc'], { grad: 0.2, rough: 0.1 }); for (let i = 0; i < p.w * p.h / 6; i++) { const x = p.r.int(0, p.w - 2), y = p.r.int(0, p.h - 2); p.set(x, y, '#fbf8f2'); p.set(x + 1, y + 1, '#cfc6b0'); } } },
      { n: 'head', p: 'body', s: [6, 7, 7], at: [0, 2, 7], o: [0, 0, 3], paint: (p, f) => { p.fill(['#3e3632', '#463d38', '#342e2a']); if (f === 'front') { p.rect(1, 2, 1, 1, '#f0b030'); p.rect(4, 2, 1, 1, '#f0b030'); p.set(1, 2, '#ffd870'); p.rect(2, 5, 2, 1, '#2a2220'); } if (f === 'top') { p.rect(0, 0, p.w, 3, '#efe9dc'); } } },
      { n: 'woolcap', p: 'head', s: [7, 3, 4], at: [0, 3.5, 1], o: [0, 0, 0], paint: p => p.fill(['#efe9dc', '#e4ddcc', '#f6f2ea']) },
      { n: 'hornR', p: 'head', s: [2, 4, 2], at: [-4, 2, 2], o: [0, 0, 0], paint: p => { p.fill(['#8a7a62', '#a08e72', '#76684f']); for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x++) p.mul(x, y, 0.85); } },
      { n: 'hornR2', p: 'hornR', s: [2, 2, 3], at: [-0.5, -2.5, -0.5], o: [0, 0, 0.5], paint: p => p.fill(['#8a7a62', '#76684f']) },
      { n: 'hornL', p: 'head', s: [2, 4, 2], at: [4, 2, 2], o: [0, 0, 0], paint: p => { p.fill(['#8a7a62', '#a08e72', '#76684f']); for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x++) p.mul(x, y, 0.85); } },
      { n: 'hornL2', p: 'hornL', s: [2, 2, 3], at: [0.5, -2.5, -0.5], o: [0, 0, 0.5], paint: p => p.fill(['#8a7a62', '#76684f']) },
      { n: 'legFR', s: [3, 8, 3], at: [-3.5, 8, 5], o: [0, -4, 0], paint: paintFur(['#3e3632', '#342e2a'], p => p.rect(0, 0, p.w, 3, '#e4ddcc')) },
      { n: 'legFL', s: [3, 8, 3], at: [3.5, 8, 5], o: [0, -4, 0], paint: paintFur(['#3e3632', '#342e2a'], p => p.rect(0, 0, p.w, 3, '#e4ddcc')) },
      { n: 'legBR', s: [3, 8, 3], at: [-3.5, 8, -5], o: [0, -4, 0], paint: paintFur(['#3e3632', '#342e2a'], p => p.rect(0, 0, p.w, 3, '#e4ddcc')) },
      { n: 'legBL', s: [3, 8, 3], at: [3.5, 8, -5], o: [0, -4, 0], paint: paintFur(['#3e3632', '#342e2a'], p => p.rect(0, 0, p.w, 3, '#e4ddcc')) },
    ],
  },
  cluckling: {
    w: 0.45, h: 0.8, parts: [
      { n: 'body', s: [7, 7, 8], at: [0, 7, 0], o: [0, 0, 0], paint: paintFur(['#f6efe0', '#ece2cc', '#fff8ec'], (p, f) => { if (f === 'back') p.rect(1, 0, p.w - 2, 3, '#e0b048'); }) },
      { n: 'head', p: 'body', s: [5, 6, 4], at: [0, 3, 3], o: [0, 2, 1], paint: paintFur(['#fff8ec', '#f6efe0'], (p, f) => { if (f === 'front') { p.set(1, 2, '#141010'); p.set(3, 2, '#141010'); } }) },
      { n: 'beak', p: 'head', s: [2, 2, 2], at: [0, 1.5, 3], o: [0, 0, 1], paint: p => p.fill(['#f0a020', '#e08a10']) },
      { n: 'wattle', p: 'head', s: [1, 2, 1], at: [0, 0, 3], o: [0, -0.5, 0.5], paint: p => p.fill(['#d42a2a']) },
      { n: 'comb', p: 'head', s: [1, 2, 3], at: [0, 5, 1], o: [0, 1, 0], paint: p => p.fill(['#e03a3a', '#c02a2a']) },
      { n: 'wingR', p: 'body', s: [1, 5, 6], at: [-3.5, 2, 0], o: [-0.5, -2, 0], paint: paintFur(['#ece2cc', '#e0d4b8']) },
      { n: 'wingL', p: 'body', s: [1, 5, 6], at: [3.5, 2, 0], o: [0.5, -2, 0], paint: paintFur(['#ece2cc', '#e0d4b8']) },
      { n: 'tail', p: 'body', s: [4, 4, 2], at: [0, 2, -4], o: [0, 1, -0.5], paint: paintFur(['#e0b048', '#c89430', '#f0c860']) },
      { n: 'legR', s: [1, 4, 1], at: [-1.5, 4, 0], o: [0, -2, 0], paint: p => p.fill(['#f0a020']) },
      { n: 'legL', s: [1, 4, 1], at: [1.5, 4, 0], o: [0, -2, 0], paint: p => p.fill(['#f0a020']) },
      { n: 'footR', p: 'legR', s: [3, 1, 3], at: [0, -4, 0.5], o: [0, 0.5, 0], paint: p => p.fill(['#e08a10']) },
      { n: 'footL', p: 'legL', s: [3, 1, 3], at: [0, -4, 0.5], o: [0, 0.5, 0], paint: p => p.fill(['#e08a10']) },
    ],
  },
  mossdeer: {
    w: 0.8, h: 1.7, parts: [
      { n: 'body', s: [8, 9, 16], at: [0, 17, 0], o: [0, 0, 0], paint: paintFur(['#9a6a40', '#8a5c36', '#a8784a'], (p, f) => { if (f === 'bottom') p.fill(['#e8dcc4']); if (f === 'left' || f === 'right') { for (let i = 0; i < 5; i++) p.set(p.r.int(2, p.w - 3), p.r.int(1, 4), '#f0e4cc'); } }) },
      { n: 'neck', p: 'body', s: [4, 8, 4], at: [0, 2, 7], o: [0, 4, 0], paint: paintFur(['#9a6a40', '#a8784a']) },
      { n: 'head', p: 'neck', s: [5, 5, 7], at: [0, 8, 0], o: [0, 1, 2], paint: paintFur(['#a8784a', '#9a6a40'], (p, f) => { if (f === 'front') { p.rect(1, 3, 3, 2, '#2a1a10'); } if (f === 'left' || f === 'right') { p.set(f === 'left' ? 4 : 2, 1, '#141010'); p.set(f === 'left' ? 4 : 2, 0, '#fff'); } }) },
      { n: 'earR', p: 'head', s: [3, 2, 1], at: [-3, 3, 0], o: [-1, 0, 0], paint: paintFur(['#8a5c36']) },
      { n: 'earL', p: 'head', s: [3, 2, 1], at: [3, 3, 0], o: [1, 0, 0], paint: paintFur(['#8a5c36']) },
      { n: 'antR', p: 'head', s: [1, 6, 1], at: [-1.5, 3, 0.5], o: [0, 3, 0], paint: p => p.fill(['#d8c8a8', '#c4b090']) },
      { n: 'antR2', p: 'antR', s: [3, 1, 1], at: [0, 4, 0], o: [-1.5, 0, 0], paint: p => p.fill(['#d8c8a8']) },
      { n: 'antR3', p: 'antR', s: [2, 2, 2], at: [-2.5, 4.5, 0], o: [0, 0.5, 0], paint: p => p.fill(['#4f8a2c', '#62a038', '#e84a8a']) },
      { n: 'antL', p: 'head', s: [1, 6, 1], at: [1.5, 3, 0.5], o: [0, 3, 0], paint: p => p.fill(['#d8c8a8', '#c4b090']) },
      { n: 'antL2', p: 'antL', s: [3, 1, 1], at: [0, 4, 0], o: [1.5, 0, 0], paint: p => p.fill(['#d8c8a8']) },
      { n: 'antL3', p: 'antL', s: [2, 2, 2], at: [2.5, 4.5, 0], o: [0, 0.5, 0], paint: p => p.fill(['#4f8a2c', '#62a038', '#ffd84a']) },
      { n: 'tail', p: 'body', s: [2, 3, 1], at: [0, 3, -8], o: [0, 0, -0.5], paint: p => p.fill(['#f8f0e0']) },
      { n: 'legFR', s: [2, 13, 2], at: [-2.5, 13, 6], o: [0, -6.5, 0], paint: paintFur(['#8a5c36', '#7a4e2e'], p => p.rect(0, p.h - 2, p.w, 2, '#2a1a10')) },
      { n: 'legFL', s: [2, 13, 2], at: [2.5, 13, 6], o: [0, -6.5, 0], paint: paintFur(['#8a5c36', '#7a4e2e'], p => p.rect(0, p.h - 2, p.w, 2, '#2a1a10')) },
      { n: 'legBR', s: [2, 13, 2], at: [-2.5, 13, -6], o: [0, -6.5, 0], paint: paintFur(['#8a5c36', '#7a4e2e'], p => p.rect(0, p.h - 2, p.w, 2, '#2a1a10')) },
      { n: 'legBL', s: [2, 13, 2], at: [2.5, 13, -6], o: [0, -6.5, 0], paint: paintFur(['#8a5c36', '#7a4e2e'], p => p.rect(0, p.h - 2, p.w, 2, '#2a1a10')) },
    ],
  },
  // ---------------- hostile overworld ----------------
  husk: {
    w: 0.6, h: 1.9, parts: humanoid({
      head: (p, f) => {
        p.fill(['#4a5236', '#525a3c', '#424a30'], { grad: 0.1 });
        if (f === 'front') { p.rect(1, 0, 6, 2, '#3a3a2a'); p.rect(1, 2, 6, 6, '#7a8a68'); p.rect(1, 3, 2, 1, '#0c1a18'); p.rect(5, 3, 2, 1, '#0c1a18'); p.rect(2, 6, 4, 1, '#3a2a20'); p.set(3, 7, '#c8c0a0'); p.speckle(4, ['#6a7a58', '#8a9a76']); }
      },
      body: (p, f) => { p.fill(['#3e4430', '#464c36', '#363c2a'], { grad: 0.1 }); for (let i = 0; i < 4; i++) p.rect(p.r.int(0, p.w - 2), p.h - 1 - p.r.int(0, 2), 1, 3, '#000000', 0); if (f === 'front') { p.rect(3, 0, 2, 5, '#7a8a68'); p.rect(0, 9, p.w, 1, '#5a3a22'); } },
      arm: (p, f) => { p.fill(['#3e4430', '#464c36']); p.rect(0, p.h - 4, p.w, 4, '#7a8a68'); },
      leg: (p) => { p.fill(['#3a3428', '#423a2e', '#322c22']); p.rect(0, p.h - 2, p.w, 2, '#241e16'); },
      extra: [
        { n: 'eyeR', p: 'head', s: [2, 1, 0.5], at: [-2, 4.5, 4.1], o: [0, 0, 0], paint: p => p.fill(['#5affd8']), glow: true },
        { n: 'eyeL', p: 'head', s: [2, 1, 0.5], at: [2, 4.5, 4.1], o: [0, 0, 0], paint: p => p.fill(['#5affd8']), glow: true },
        { n: 'hood', p: 'head', s: [9, 4, 9], at: [0, 6, -0.5], o: [0, 0, 0], paint: p => p.fill(['#3a3a2a', '#424230', '#32321f']) },
      ],
    }),
  },
  bonearcher: {
    w: 0.6, h: 1.95, double: true, parts: humanoid({
      head: (p, f) => {
        p.fill(['#e4dcc8', '#d8cfb8', '#ece6d4'], { grad: 0.1 });
        if (f === 'front') { p.rect(1, 2, 2, 2, '#1a1414'); p.rect(5, 2, 2, 2, '#1a1414'); p.set(3, 5, '#3a3030'); p.set(4, 5, '#3a3030'); p.rect(1, 6, 6, 1, '#2a2222'); for (let x = 1; x < 7; x += 2) p.set(x, 6, '#e4dcc8'); }
        if (f === 'top') { p.set(2, 3, '#a89e88'); p.set(3, 4, '#a89e88'); p.set(4, 4, '#a89e88'); }
      },
      body: (p) => { p.clear(); p.rect(3, 0, 2, p.h, '#d8cfb8'); for (let y = 1; y < 9; y += 2) p.rect(0, y, p.w, 1, '#e4dcc8'); p.rect(0, 10, p.w, 2, '#d8cfb8'); },
      arm: (p) => { p.clear(); p.rect(1, 0, 2, p.h, '#e4dcc8'); p.rect(1, 5, 2, 1, '#bfb6a0'); },
      leg: (p) => { p.clear(); p.rect(1, 0, 2, p.h, '#e4dcc8'); p.rect(1, 6, 2, 1, '#bfb6a0'); },
      extra: [
        { n: 'eyeR', p: 'head', s: [1, 1, 0.5], at: [-2, 5, 4.1], o: [0, 0, 0], paint: p => p.fill(['#ff3a2a']), glow: true },
        { n: 'eyeL', p: 'head', s: [1, 1, 0.5], at: [2, 5, 4.1], o: [0, 0, 0], paint: p => p.fill(['#ff3a2a']), glow: true },
        { n: 'quiver', p: 'body', s: [3, 9, 2], at: [2, 6, -3], o: [0, 0, 0], paint: (p, f) => { p.fill(['#6a4424', '#5a3a1e']); if (f === 'top') p.rect(0, 0, 3, 2, '#e8e8e8'); } },
        { n: 'item', p: 'armR', item: 'bow', at: [0, -10, 1], scale: 0.9 },
      ],
    }),
  },
  gloomspider: {
    w: 1.3, h: 0.9, parts: (() => {
      const parts = [
        { n: 'body', s: [12, 9, 13], at: [0, 9, -6], o: [0, 0, 0], paint: paintFur(['#2a1e30', '#32243a', '#241a2a', '#3a2a44'], (p, f) => { if (f === 'top') { p.mask(['..rr..', '.rrrr.', '..rr..', '.r..r.'], { r: '#8a1a2a' }, p.cx(6), 3); } }) },
        { n: 'thorax', s: [8, 7, 7], at: [0, 8, 2], o: [0, 0, 0], paint: paintFur(['#2a1e30', '#32243a']) },
        { n: 'head', p: 'thorax', s: [7, 6, 5], at: [0, 0, 3.5], o: [0, 0, 2.5], paint: (p, f) => { p.fill(['#2a1e30', '#241a2a']); if (f === 'front') { p.rect(1, p.h - 2, 1, 2, '#6a5a50'); p.rect(5, p.h - 2, 1, 2, '#6a5a50'); } } },
        { n: 'eyes', p: 'head', s: [6, 3, 0.5], at: [0, 1, 5.1], o: [0, 0, 0], glow: true, paint: p => { p.clear(); p.mask(['r.rr.r', '.r..r.', 'r....r'], { r: '#ff2a3a' }); } },
      ];
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const z = 4 - i * 2.4;
        parts.push({ n: `leg${i}${s > 0 ? 'L' : 'R'}`, s: [12, 2, 2], at: [s * 3.5, 8, z], o: [s * 6, 0, 0], paint: paintFur(['#241a2a', '#2a1e30']) });
        parts.push({ n: `leg${i}${s > 0 ? 'L' : 'R'}b`, p: `leg${i}${s > 0 ? 'L' : 'R'}`, s: [2, 9, 2], at: [s * 11.5, 0, 0], o: [0, -4.5, 0], paint: paintFur(['#241a2a', '#1a1220']) });
      }
      return parts;
    })(),
  },
  // ---------------- Cinderlands ----------------
  wisp: {
    w: 0.8, h: 1.4, fly: true, parts: [
      { n: 'core', s: [8, 8, 8], at: [0, 14, 0], o: [0, 0, 0], glow: true, paint: (p, f) => { p.fill(['#ffb428', '#ff9a18', '#ffcc50'], { grad: 0.3 }); if (f === 'front') { p.rect(1, 3, 2, 2, '#fffbe0'); p.rect(5, 3, 2, 2, '#fffbe0'); p.rect(2, 6, 4, 1, '#c04a08'); } } },
      { n: 'crown', p: 'core', s: [6, 3, 6], at: [0, 4, 0], o: [0, 1.5, 0], glow: true, paint: p => p.fill(['#fff2a0', '#ffd860']) },
      ...[0, 1, 2, 3].map(i => ({ n: 'shard' + i, p: 'core', s: [2, 8, 2], at: [0, -2, 0], o: [7, 0, 0], glow: true, paint: p => p.fill(['#ff6a10', '#ff8a20', '#ffb030'], { grad: 0.4 }) })),
      { n: 'tail', p: 'core', s: [4, 6, 4], at: [0, -4, 0], o: [0, -3, 0], glow: true, paint: p => p.fill(['#ff5a08', '#ff7a18'], { grad: 0.5 }) },
    ],
  },
  crawler: {
    w: 1.0, h: 0.6, parts: [
      { n: 'body', s: [14, 6, 17], at: [0, 6, -1], o: [0, 0, 0], paint: (p, f) => { p.fill(['#1c1418', '#241a1e', '#161014'], { grad: 0.2 }); if (f === 'top') { for (let i = 0; i < 4; i++) { let x = p.r.int(2, p.w - 3), y = 0; while (y < p.h) { p.set(x, y, p.r() < 0.5 ? '#ff7a18' : '#ffb030'); y++; x += p.r.int(-1, 1); } } p.rect(p.cx(1), 0, 1, p.h, '#0c080a'); } } },
      { n: 'head', p: 'body', s: [8, 5, 5], at: [0, -0.5, 8.5], o: [0, 0, 2], paint: (p, f) => { p.fill(['#241a1e', '#1c1418']); if (f === 'front') { p.set(1, 1, '#ffcc40'); p.set(6, 1, '#ffcc40'); } } },
      { n: 'mandR', p: 'head', s: [1, 1, 4], at: [-2.5, -1.5, 4.5], o: [0, 0, 1.5], paint: p => p.fill(['#3a2a20']) },
      { n: 'mandL', p: 'head', s: [1, 1, 4], at: [2.5, -1.5, 4.5], o: [0, 0, 1.5], paint: p => p.fill(['#3a2a20']) },
      ...[-1, 1].flatMap(s => [0, 1, 2].map(i => ({ n: `leg${i}${s > 0 ? 'L' : 'R'}`, s: [8, 2, 2], at: [s * 6, 5, 5 - i * 5], o: [s * 4, 0, 0], paint: p => p.fill(['#2a1e22', '#ff6a10']) }))),
    ],
  },
  brute: {
    w: 1.3, h: 2.8, parts: [
      { n: 'body', s: [18, 16, 10], at: [0, 24, 0], o: [0, 6, 0], paint: (p, f) => { p.fill(['#3a3432', '#423c38', '#322c2a', '#4a4440'], { grad: 0.12 }); for (let i = 0; i < 3; i++) { let x = p.r.int(2, p.w - 3), y = 0; while (y < p.h) { p.set(x, y, '#ff6a10'); if (p.r() < 0.4) p.set(x + 1, y, '#ffa030'); y++; x += p.r.int(-1, 1); } } } },
      { n: 'head', p: 'body', s: [10, 9, 9], at: [0, 13, 3], o: [0, 3, 1], paint: (p, f) => { p.fill(['#3a3432', '#423c38']); if (f === 'front') { p.rect(1, 3, 3, 2, '#160c0a'); p.rect(6, 3, 3, 2, '#160c0a'); p.rect(2, 6, 6, 2, '#160c0a'); for (let x = 2; x < 8; x += 2) p.set(x, 6, '#ff8a20'); } } },
      { n: 'eyeR', p: 'head', s: [2, 1, 0.5], at: [-2.5, 2.5, 5.6], o: [0, 0, 0], glow: true, paint: p => p.fill(['#ffc040']) },
      { n: 'eyeL', p: 'head', s: [2, 1, 0.5], at: [2.5, 2.5, 5.6], o: [0, 0, 0], glow: true, paint: p => p.fill(['#ffc040']) },
      { n: 'armR', p: 'body', s: [7, 20, 7], at: [-12.5, 12, 0], o: [0, -8, 0], paint: (p) => { p.fill(['#3a3432', '#423c38', '#322c2a']); p.rect(0, p.h - 5, p.w, 5, '#2a2422'); for (let y = 2; y < p.h - 6; y += 5) p.set(p.r.int(0, p.w - 1), y, '#ff6a10'); } },
      { n: 'armL', p: 'body', s: [7, 20, 7], at: [12.5, 12, 0], o: [0, -8, 0], paint: (p) => { p.fill(['#3a3432', '#423c38', '#322c2a']); p.rect(0, p.h - 5, p.w, 5, '#2a2422'); for (let y = 2; y < p.h - 6; y += 5) p.set(p.r.int(0, p.w - 1), y, '#ff6a10'); } },
      { n: 'legR', s: [6, 12, 6], at: [-4.5, 12, 0], o: [0, -6, 0], paint: p => p.fill(['#322c2a', '#2a2422']) },
      { n: 'legL', s: [6, 12, 6], at: [4.5, 12, 0], o: [0, -6, 0], paint: p => p.fill(['#322c2a', '#2a2422']) },
    ],
  },
  // ---------------- Voidreach ----------------
  drifter: {
    w: 0.9, h: 1.6, fly: true, parts: [
      { n: 'bell', s: [12, 9, 12], at: [0, 20, 0], o: [0, 0, 0], glow: true, alpha: 0.85, paint: (p, f) => { p.fill(['#a060ff', '#8a48e8', '#b878ff'], { grad: 0.4 }); for (let x = 0; x < p.w; x += 3) p.set(x, p.h - 1, '#e0c8ff'); if (f === 'top') { p.rect(p.cx(4), p.cx(4), 4, 4, '#e8d8ff'); } } },
      { n: 'core', p: 'bell', s: [6, 5, 6], at: [0, -1, 0], o: [0, 0, 0], glow: true, paint: p => p.fill(['#f0e0ff', '#ffffff']) },
      ...[0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * Math.PI * 2; return { n: 'ten' + i, p: 'bell', s: [2, 6, 2], at: [Math.cos(a) * 4, -4.5, Math.sin(a) * 4], o: [0, -3, 0], glow: true, paint: p => p.fill(['#8a48e8', '#c090ff']) }; }),
      ...[0, 1, 2, 3, 4, 5].map(i => ({ n: 'tenb' + i, p: 'ten' + i, s: [1, 6, 1], at: [0, -6, 0], o: [0, -3, 0], glow: true, paint: p => p.fill(['#c090ff', '#e8d0ff']) })),
    ],
  },
  warden: {
    w: 4, h: 5, fly: true, scale: 2.6, parts: [
      { n: 'core', s: [16, 16, 16], at: [0, 30, 0], o: [0, 0, 0], paint: (p, f) => { p.fill(['#1a1028', '#241638', '#2e1c48', '#140c20'], { grad: 0.2 }); for (let i = 0; i < 6; i++) { let x = p.r.int(1, p.w - 2), y = 0; while (y < p.h) { p.set(x, y, '#b070ff'); y++; x = clamp(x + p.r.int(-1, 1), 0, p.w - 1); } } if (f === 'front') { p.rect(3, 4, 10, 8, '#0a0612'); } } },
      { n: 'eye', p: 'core', s: [8, 6, 1], at: [0, 0, 8.2], o: [0, 0, 0], glow: true, paint: p => { p.fill(['#f0e0ff']); p.rect(2, 1, 4, 4, '#c070ff'); p.rect(3, 2, 2, 2, '#2a0a4a'); } },
      { n: 'crownA', p: 'core', s: [4, 10, 4], at: [-5, 8, 0], o: [0, 5, 0], glow: true, paint: p => p.fill(['#c090ff', '#9a50f0']) },
      { n: 'crownB', p: 'core', s: [4, 14, 4], at: [0, 8, 0], o: [0, 7, 0], glow: true, paint: p => p.fill(['#e0c0ff', '#b070ff']) },
      { n: 'crownC', p: 'core', s: [4, 10, 4], at: [5, 8, 0], o: [0, 5, 0], glow: true, paint: p => p.fill(['#c090ff', '#9a50f0']) },
      { n: 'ring', p: 'core', s: [28, 2, 28], at: [0, 0, 0], o: [0, 0, 0], glow: true, alpha: 0.6, paint: p => { p.clear(); for (let i = 0; i < p.w; i++) { p.set(i, 0, '#b070ff'); p.set(i, p.h - 1, '#b070ff'); p.set(0, i, '#b070ff'); p.set(p.w - 1, i, '#b070ff'); } } },
      { n: 'armR', s: [6, 26, 6], at: [-20, 32, 0], o: [0, -8, 0], paint: (p) => { p.fill(['#1a1028', '#241638']); for (let y = 0; y < p.h; y += 4) p.rect(0, y, p.w, 1, '#8a48e8'); } },
      { n: 'clawR', p: 'armR', s: [8, 8, 8], at: [0, -22, 0], o: [0, -2, 0], glow: true, paint: p => p.fill(['#9a50f0', '#c090ff', '#6a28c0']) },
      { n: 'armL', s: [6, 26, 6], at: [20, 32, 0], o: [0, -8, 0], paint: (p) => { p.fill(['#1a1028', '#241638']); for (let y = 0; y < p.h; y += 4) p.rect(0, y, p.w, 1, '#8a48e8'); } },
      { n: 'clawL', p: 'armL', s: [8, 8, 8], at: [0, -22, 0], o: [0, -2, 0], glow: true, paint: p => p.fill(['#9a50f0', '#c090ff', '#6a28c0']) },
      { n: 'tailA', p: 'core', s: [8, 10, 8], at: [0, -8, 0], o: [0, -5, 0], paint: p => p.fill(['#241638', '#1a1028']) },
      { n: 'tailB', p: 'tailA', s: [4, 10, 4], at: [0, -10, 0], o: [0, -5, 0], glow: true, paint: p => p.fill(['#8a48e8', '#b070ff']) },
    ],
  },
  crystal: {
    w: 1.2, h: 2, fly: true, parts: [
      { n: 'gem', s: [10, 10, 10], at: [0, 16, 0], o: [0, 0, 0], glow: true, alpha: 0.9, paint: p => { p.fill(['#d8a8ff', '#b070ff', '#f0e0ff'], { grad: 0.4 }); p.rect(p.cx(2), p.cx(2), 2, 2, '#ffffff'); } },
      { n: 'cage', s: [16, 16, 16], at: [0, 16, 0], o: [0, 0, 0], alpha: 0.7, paint: p => { p.clear(); for (let i = 0; i < p.w; i++) { p.set(i, 0, '#3a2060'); p.set(i, p.h - 1, '#3a2060'); p.set(0, i, '#3a2060'); p.set(p.w - 1, i, '#3a2060'); p.set(i, i, '#6a40a0'); } } },
    ],
  },
};

// ---------------- NPCs & player (humanoids with portrait faces) ----------------
const NPC_FACES = {
  maren: { rows: ['hhhhhhhh', 'hsssssh.', 'sbbssbbs', 'swissiws', 'ssssssss', 'ssslssss', 'swmmmmws', 'wwwwwwww'], map: { h: '#d8d4dc', s: '#e8b896', b: '#8a8494', w: '#f0eef4', i: '#4a6aa0', l: '#c8966e', m: '#9a5a4a', skin: '#e8b896', hair: '#d8d4dc' } },
  bram: { rows: ['ssssssss', 'ssssssss', 'sbbssbbs', 'swissiws', 'ssssssss', 'sbbnnbbs', 'bbbmmbbb', 'bbbbbbbb'], map: { s: '#c88a62', b: '#7a3e1c', w: '#ffffff', i: '#3a2a1a', n: '#a86a48', m: '#5a2a1a', skin: '#c88a62', hair: '#7a3e1c' } },
  wren: { rows: ['gggggggg', 'ghhhhhhg', 'hssssssh', 'swissiws', 'ssssssss', 'ssrssrss', 'sssmmsss', 'cccccccc'], map: { g: '#3a6a3a', h: '#c86a2a', s: '#f0c8a0', w: '#ffffff', i: '#3a8a5a', r: '#e8a090', m: '#a85a4a', c: '#c8a040', skin: '#f0c8a0', hair: '#c86a2a' } },
  ashka: { rows: ['kkkkkkkk', 'krrkkrrk', 'kssssssk', 'seossoes', 'ssssssss', 'sksssks.', 'sssmmsss', 'ssssssss'], map: { k: '#2a1010', r: '#c03a1a', s: '#8a5a48', e: '#ffb030', o: '#ff6a10', m: '#4a1a10', skin: '#8a5a48', hair: '#2a1010' } },
  aurelian: { rows: ['yyyyyyyy', 'y.yy.yy.', 'gggggggg', 'gwiggiwg', 'gggggggg', 'gggggggg', 'ggg..ggg', 'gggggggg'], map: { y: '#ffe680', g: '#8ad8ff', w: '#ffffff', i: '#2a6aa8', skin: '#8ad8ff', hair: '#c8f0ff' } },
  player: { rows: ['hhhhhhhh', 'hhhhhhhh', 'hssssssh', 'swissiws', 'ssssssss', 'ssssssss', 'sssmmsss', 'ssssssss'], map: { h: '#4a2e1a', s: '#e0aa82', w: '#ffffff', i: '#2a7a8a', m: '#9a5a4a', skin: '#e0aa82', hair: '#4a2e1a' } },
};
function npcModel(face, o) {
  const F = NPC_FACES[face];
  return {
    w: 0.6, h: 1.85, parts: humanoid({
      head: HUMAN_FACE(F.rows, F.map),
      body: o.body, arm: o.arm, leg: o.leg, extra: o.extra || [],
    }), glowAll: o.glowAll, alpha: o.alpha,
  };
}
MODEL_DEFS.maren = npcModel('maren', {
  body: (p, f) => { p.fill(['#3a3a8a', '#42429a', '#34347a']); p.rect(0, p.h - 2, p.w, 2, '#d8a838'); if (f === 'front') { p.rect(3, 0, 2, p.h, '#d8a838'); p.rect(2, 0, 4, 2, '#d8d4dc'); } },
  arm: (p) => { p.fill(['#3a3a8a', '#42429a']); p.rect(0, p.h - 3, p.w, 1, '#d8a838'); p.rect(0, p.h - 2, p.w, 2, '#e8b896'); },
  leg: (p) => { p.fill(['#34347a', '#3a3a8a']); p.rect(0, p.h - 1, p.w, 1, '#2a2a5a'); },
  extra: [
    { n: 'bun', p: 'head', s: [4, 3, 3], at: [0, 8, -3], o: [0, 0, 0], paint: p => p.fill(['#d8d4dc', '#c8c4cc']) },
    { n: 'staff', p: 'armR', s: [1, 22, 1], at: [0, -10, 2], o: [0, 4, 0], paint: p => p.fill(['#6a4424', '#7a5430']) },
    { n: 'staffGem', p: 'staff', s: [3, 3, 3], at: [0, 15.5, 0], o: [0, 0, 0], glow: true, paint: p => p.fill(['#8ae8ff', '#c8f8ff']) },
  ],
});
MODEL_DEFS.bram = npcModel('bram', {
  body: (p, f) => { p.fill(['#8a5a3a', '#9a6a44']); if (f === 'front') { p.rect(1, 2, 6, p.h - 2, '#5a3a22'); p.rect(1, 2, 6, 1, '#3a2614'); } },
  arm: (p) => { p.fill(['#c88a62', '#b87a54']); p.rect(0, 0, p.w, 3, '#8a5a3a'); },
  leg: (p) => { p.fill(['#4a3a2a', '#3e3022']); p.rect(0, p.h - 3, p.w, 3, '#2a1e14'); },
  extra: [{ n: 'hammer', p: 'armR', s: [1, 9, 1], at: [0, -10, 1.5], o: [0, 2, 0], paint: p => p.fill(['#6a4424']) }, { n: 'hammerHead', p: 'hammer', s: [4, 3, 2], at: [0, 6.5, 0], o: [0, 0, 0], paint: p => p.fill(['#8a8a92', '#a8a8b0']) }],
});
MODEL_DEFS.wren = npcModel('wren', {
  body: (p, f) => { p.fill(['#3a6a3a', '#447a44', '#326032']); p.rect(0, 8, p.w, 1, '#5a3a22'); if (f === 'front') p.rect(0, 0, p.w, 2, '#c8a040'); },
  arm: (p) => { p.fill(['#3a6a3a', '#447a44']); p.rect(0, p.h - 2, p.w, 2, '#f0c8a0'); },
  leg: (p) => { p.fill(['#5a4a3a', '#4e4032']); p.rect(0, p.h - 4, p.w, 4, '#3a2a1a'); },
  extra: [
    { n: 'hood', p: 'head', s: [9, 3, 9], at: [0, 7, 0], o: [0, 0, -0.5], paint: p => p.fill(['#3a6a3a', '#326032']) },
    { n: 'quiver', p: 'body', s: [3, 10, 2], at: [-2, 6, -3], o: [0, 0, 0], paint: (p, f) => { p.fill(['#7a4a24', '#6a3e1e']); if (f === 'top') p.fill(['#f0f0f0']); } },
  ],
});
MODEL_DEFS.ashka = npcModel('ashka', {
  body: (p, f) => { p.fill(['#7a1a1a', '#8a2222', '#6a1414']); for (let y = 0; y < p.h; y += 3) p.set(p.r.int(0, p.w - 1), y, '#ff6a10'); },
  arm: (p) => { p.fill(['#7a1a1a', '#6a1414']); p.rect(0, p.h - 2, p.w, 2, '#8a5a48'); },
  leg: (p) => { p.fill(['#2a1010', '#3a1414']); },
  extra: [
    { n: 'hornR', p: 'head', s: [1, 4, 1], at: [-3, 8, 0], o: [0, 2, 0], paint: p => p.fill(['#e8dcc0', '#c8b898']) },
    { n: 'hornL', p: 'head', s: [1, 4, 1], at: [3, 8, 0], o: [0, 2, 0], paint: p => p.fill(['#e8dcc0', '#c8b898']) },
    { n: 'eyesG', p: 'head', s: [6, 1, 0.5], at: [0, 4.5, 4.1], o: [0, 0, 0], glow: true, paint: p => { p.clear(); p.rect(0, 0, 2, 1, '#ffb030'); p.rect(4, 0, 2, 1, '#ffb030'); } },
  ],
});
MODEL_DEFS.aurelian = npcModel('aurelian', {
  body: (p) => { p.fill(['#8ad8ff', '#6ac0f0', '#a8e8ff'], { grad: 0.3 }); p.rect(0, 0, p.w, 1, '#ffe680'); },
  arm: (p) => p.fill(['#8ad8ff', '#6ac0f0']),
  leg: (p) => p.fill(['#6ac0f0', '#4aa8e0'], { grad: 0.5 }),
  glowAll: 0.7, alpha: 0.75,
});
MODEL_DEFS.player = npcModel('player', {
  body: (p, f) => { p.fill(['#1e7a7a', '#228888', '#1a6c6c']); p.rect(0, 9, p.w, 1, '#5a3a22'); if (f === 'front') { p.rect(0, 0, p.w, 3, '#c8402a'); p.rect(5, 3, 2, 4, '#c8402a'); } },
  arm: (p) => { p.fill(['#1e7a7a', '#228888']); p.rect(0, p.h - 4, p.w, 4, '#e0aa82'); },
  leg: (p) => { p.fill(['#5a4a3a', '#4e4032']); p.rect(0, p.h - 3, p.w, 3, '#2e2218'); },
});

// ---------------------------------------------------------------------------
//  Model builder
// ---------------------------------------------------------------------------
const MODEL_CACHE = {};
function prepareModel(type) {
  if (MODEL_CACHE[type]) return MODEL_CACHE[type];
  const def = MODEL_DEFS[type];
  // shelf pack faces
  const W = 128; let x = 0, y = 0, rowH = 0;
  const faceRects = [];
  const alloc = (w, h) => { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); if (x + w > W) { x = 0; y += rowH; rowH = 0; } const r = [x, y, w, h]; x += w; rowH = Math.max(rowH, h); return r; };
  for (const part of def.parts) {
    if (!part.s) continue;
    const [w, h, d] = part.s;
    part._rects = { right: alloc(d, h), left: alloc(d, h), top: alloc(w, d), bottom: alloc(w, d), front: alloc(w, h), back: alloc(w, h) };
  }
  const H = Math.max(16, 1 << Math.ceil(Math.log2(y + rowH + 1)));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const rng = makeRng(strHash(type));
  for (const part of def.parts) {
    if (!part.s) continue;
    for (const face of ['right', 'left', 'top', 'bottom', 'front', 'back']) {
      const [rx, ry, rw, rh] = part._rects[face];
      const p = new FacePainter(img.data, W, rx, ry, rw, rh, rng);
      part.paint(p, face);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  // geometries
  const geos = {};
  for (const part of def.parts) {
    if (!part.s) continue;
    const [w, h, d] = part.s;
    const g = new THREE.BoxGeometry(w / 16, h / 16, d / 16);
    const uv = g.attributes.uv;
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z ; creature faces +z so +x is its left
    const order = ['left', 'right', 'top', 'bottom', 'front', 'back'];
    for (let f = 0; f < 6; f++) {
      const [rx, ry, rw, rh] = part._rects[order[f]];
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        const u = uv.getX(i), v = uv.getY(i);
        uv.setXY(i, (rx + u * rw) / W, 1 - (ry + (1 - v) * rh) / H);
      }
    }
    geos[part.n] = g;
  }
  const portrait = def.parts.find(p => p.n === 'head');
  MODEL_CACHE[type] = { def, tex, geos, canvas, headRect: portrait ? portrait._rects.front : null };
  return MODEL_CACHE[type];
}

function buildModel(type, R) {
  const M = prepareModel(type), def = M.def;
  const root = new THREE.Group();
  const inner = new THREE.Group(); root.add(inner);
  const sc = def.scale || 1; inner.scale.setScalar(sc);
  const mat = R.makeEntityMat(M.tex, { transparent: !!def.alpha || def.parts.some(p => p.alpha), double: !!def.double, opacity: def.alpha ?? 1, glow: def.glowAll || 0 });
  const glowMat = R.makeEntityMat(M.tex, { glow: 1, transparent: true, double: !!def.double, opacity: 0.95 });
  const mats = [mat, glowMat];
  const parts = {};
  for (const p of def.parts) {
    const g = new THREE.Group();
    g.position.set(p.at[0] / 16, p.at[1] / 16, p.at[2] / 16);
    if (p.item) {
      const m = new THREE.Mesh(itemExtrudedGeometry(p.item), R.makeEntityMat(null, { vcolor: true, double: true }));
      mats.push(m.material);
      m.scale.setScalar(p.scale || 1); m.rotation.set(0, Math.PI / 2, -Math.PI / 4);
      g.add(m);
    } else {
      let m2 = mat;
      if (p.glow) m2 = glowMat;
      else if (p.alpha) { m2 = R.makeEntityMat(M.tex, { transparent: true, opacity: p.alpha, double: true, glow: def.glowAll || 0 }); mats.push(m2); }
      const mesh = new THREE.Mesh(M.geos[p.n], m2);
      mesh.position.set(p.o[0] / 16, p.o[1] / 16, p.o[2] / 16);
      g.add(mesh);
    }
    parts[p.n] = g;
    g.userData.rest = g.rotation.clone();
  }
  for (const p of def.parts) (p.p ? parts[p.p] : inner).add(parts[p.n]);
  return { root, parts, mats, def };
}

// head-front portrait (scaled pixel art) for dialogue boxes
function modelPortrait(type, size = 96) {
  const M = prepareModel(type);
  if (!M.headRect) return null;
  const [rx, ry, rw, rh] = M.headRect;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(M.canvas, rx, ry, rw, rh, 0, 0, size, size);
  return c.toDataURL();
}
