// ============================================================================
//  06_mesher.js — chunk geometry with smooth lighting & ambient occlusion
// ============================================================================

const F_SWAY = 1, F_EMIT = 2, F_WATER = 4, F_LAVA = 8, F_PORTAL = 16, F_MAGMA = 32, F_TOP = 64, F_LEAF = 128;
const FACE_SHADE = [0.78, 0.78, 1.0, 0.52, 0.9, 0.9];

// face definitions: normal + 4 corners (unit cube) ; fixed winding at init
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
// UV for a corner on a face
function faceUV(f, p) {
  switch (f) {
    case 0: return [1 - p[2], 1 - p[1]];
    case 1: return [p[2], 1 - p[1]];
    case 2: return [p[0], p[2]];
    case 3: return [p[0], 1 - p[2]];
    case 4: return [p[0], 1 - p[1]];
    default: return [1 - p[0], 1 - p[1]];
  }
}
// precompute AO neighbour offsets per face/corner
for (let f = 0; f < 6; f++) {
  const F = FACES[f]; const N = F.n;
  // ensure CCW winding
  const a = F.c[0], b = F.c[1], c = F.c[2];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (cr[0] * N[0] + cr[1] * N[1] + cr[2] * N[2] < 0) F.c.reverse();
  F.ao = F.c.map(p => {
    const axes = [0, 1, 2].filter(ax => N[ax] === 0);
    const s1 = [N[0], N[1], N[2]], s2 = [N[0], N[1], N[2]], cc = [N[0], N[1], N[2]];
    s1[axes[0]] += p[axes[0]] ? 1 : -1;
    s2[axes[1]] += p[axes[1]] ? 1 : -1;
    cc[axes[0]] += p[axes[0]] ? 1 : -1; cc[axes[1]] += p[axes[1]] ? 1 : -1;
    return [s1, s2, cc];
  });
  F.uv = F.c.map(p => faceUV(f, p));
}

class MeshBuffer {
  constructor(cap = 4096) { this.pos = new Float32Array(cap * 3); this.uvl = new Float32Array(cap * 3); this.lgt = new Uint8Array(cap * 4); this.tint = new Uint8Array(cap * 3); this.idx = []; this.n = 0; this.cap = cap; }
  grow() {
    const c = this.cap * 2;
    const p = new Float32Array(c * 3); p.set(this.pos); this.pos = p;
    const u = new Float32Array(c * 3); u.set(this.uvl); this.uvl = u;
    const l = new Uint8Array(c * 4); l.set(this.lgt); this.lgt = l;
    const t = new Uint8Array(c * 3); t.set(this.tint); this.tint = t;
    this.cap = c;
  }
  vert(x, y, z, u, v, layer, sky, blk, shade, flags, tr, tg, tb) {
    if (this.n >= this.cap) this.grow();
    const n = this.n++;
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z;
    this.uvl[n * 3] = u; this.uvl[n * 3 + 1] = v; this.uvl[n * 3 + 2] = layer;
    this.lgt[n * 4] = sky; this.lgt[n * 4 + 1] = blk; this.lgt[n * 4 + 2] = shade; this.lgt[n * 4 + 3] = flags;
    this.tint[n * 3] = tr; this.tint[n * 3 + 1] = tg; this.tint[n * 3 + 2] = tb;
    return n;
  }
  quad(a, b, c, d, flip) { if (flip) this.idx.push(b, c, d, b, d, a); else this.idx.push(a, b, c, a, c, d); }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('uvl', new THREE.BufferAttribute(this.uvl.slice(0, this.n * 3), 3));
    g.setAttribute('lgt', new THREE.BufferAttribute(this.lgt.slice(0, this.n * 4), 4));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint.slice(0, this.n * 3), 3, true));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// gather a padded copy of block & light data (18x18xH) for fast neighbour lookups
const PAD = 18;
const padBlocks = new Uint8Array(PAD * PAD * (HEIGHT + 2));
const padLight = new Uint8Array(PAD * PAD * (HEIGHT + 2));
function pidx(x, y, z) { return (x + 1) + (z + 1) * PAD + (y + 1) * PAD * PAD; }

function gatherPadded(world, ch) {
  padBlocks.fill(0);
  padLight.fill(world.hasSky ? 0xF0 : 0);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const nc = world.getChunk(ch.cx + dx, ch.cz + dz);
    if (!nc) continue;
    const x0 = dx < 0 ? 15 : 0, x1 = dx > 0 ? 0 : 15, z0 = dz < 0 ? 15 : 0, z1 = dz > 0 ? 0 : 15;
    for (let y = 0; y < HEIGHT; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const si = x | (z << 4) | (y << 8);
      const di = pidx(x + dx * 16, y, z + dz * 16);
      padBlocks[di] = nc.blocks[si]; padLight[di] = nc.light[si];
    }
  }
  // below world: dark
  for (let z = -1; z <= 16; z++) for (let x = -1; x <= 16; x++) padLight[pidx(x, -1, z)] = 0;
}

function buildChunkMesh(world, ch) {
  gatherPadded(world, ch);
  const opaque = new MeshBuffer(8192), cutout = new MeshBuffer(2048), trans = new MeshBuffer(1024);
  const maxY = Math.min(HEIGHT - 1, ch.maxY + 1);
  const meta = world.save.meta, dimPrefix = world.dim + ':';
  for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const id = padBlocks[pidx(x, y, z)];
    if (!id) continue;
    const def = BLOCKS[id], rt = def.render;
    if (rt === R_NONE) continue;
    const ti = (z * 16 + x) * 3;
    const tr = def.tint ? ch.tint[ti] : 213, tg = def.tint ? ch.tint[ti + 1] : 213, tb = def.tint ? ch.tint[ti + 2] : 213;
    if (rt === R_CROSS) { emitCross(cutout, x, y, z, id, def, tr, tg, tb, ch); continue; }
    if (rt === R_TORCH) { emitTorch(cutout, x, y, z, id); continue; }
    const buf = rt === R_CUBE ? opaque : (rt === R_CUTOUT ? cutout : trans);
    let flags = 0;
    if (def.glow) flags |= F_EMIT;
    if (def.sway) flags |= F_SWAY | F_LEAF;
    if (id === B.water) flags |= F_WATER;
    if (id === B.lava) flags |= F_LAVA;
    if (rt === R_PORTAL) flags |= F_PORTAL;
    if (id === B.magma) flags |= F_MAGMA;
    let front = -1;
    if (FRONT_TEX[id] >= 0) {
      const fv = meta[dimPrefix + (ch.cx * 16 + x) + ',' + y + ',' + (ch.cz * 16 + z)];
      front = [4, 0, 5, 1][fv === undefined ? 0 : fv];
    }
    const liquid = rt === R_LIQUID;
    const topH = liquid && padBlocks[pidx(x, y + 1, z)] !== id ? 0.875 : 1;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f], N = F.n;
      const nid = padBlocks[pidx(x + N[0], y + N[1], z + N[2])];
      // culling
      if (B_OPAQUE[nid]) continue;
      if (rt === R_LIQUID && (nid === id || (f === 3 && B_SOLID[nid]))) continue;
      if ((rt === R_GLASS || rt === R_PORTAL) && nid === id) continue;
      if (rt === R_CUTOUT && nid === id && def.sway) continue;
      if (liquid && f !== 2 && BLOCKS[nid].liquid) continue;
      const layer = (f === front) ? FRONT_TEX[id] : FACE_TEX[id * 6 + f];
      const tinted = def.tint && (id !== B.grass || f === 2);
      const vtr = tinted ? tr : 213, vtg = tinted ? tg : 213, vtb = tinted ? tb : 213;
      const vi = [];
      const aos = [];
      for (let k = 0; k < 4; k++) {
        const c = F.c[k];
        let sky, blk, ao;
        if (def.glow && (rt === R_PORTAL || id === B.lava)) { sky = 240; blk = 255; ao = 3; }
        else {
          const [s1, s2, cc] = F.ao[k];
          const o1 = B_OPAQUE[padBlocks[pidx(x + s1[0], y + s1[1], z + s1[2])]];
          const o2 = B_OPAQUE[padBlocks[pidx(x + s2[0], y + s2[1], z + s2[2])]];
          const oc = B_OPAQUE[padBlocks[pidx(x + cc[0], y + cc[1], z + cc[2])]];
          ao = (o1 && o2) ? 0 : 3 - (o1 + o2 + oc);
          // smooth light: average of face cell + non-opaque neighbours
          const l0 = padLight[pidx(x + N[0], y + N[1], z + N[2])];
          let ss = l0 >> 4, bb = l0 & 15, cnt = 1;
          if (!o1) { const l = padLight[pidx(x + s1[0], y + s1[1], z + s1[2])]; ss += l >> 4; bb += l & 15; cnt++; }
          if (!o2) { const l = padLight[pidx(x + s2[0], y + s2[1], z + s2[2])]; ss += l >> 4; bb += l & 15; cnt++; }
          if (!oc && !(o1 && o2)) { const l = padLight[pidx(x + cc[0], y + cc[1], z + cc[2])]; ss += l >> 4; bb += l & 15; cnt++; }
          sky = Math.round(ss / cnt * 17); blk = Math.round(bb / cnt * 17);
          if (rt !== R_CUBE && B_OPAQUE[id] === 0 && cnt === 1) { // cell itself for transparent blocks
            const lo = padLight[pidx(x, y, z)]; sky = Math.max(sky, (lo >> 4) * 17); blk = Math.max(blk, (lo & 15) * 17);
          }
        }
        aos.push(ao);
        const shade = Math.round(FACE_SHADE[f] * (0.55 + ao * 0.15) * 255);
        let py = y + c[1];
        if (liquid && c[1] === 1) py = y + topH;
        let v = F.uv[k][1];
        if (liquid && f !== 2 && f !== 3 && c[1] === 1) v = 1 - topH;
        vi.push(buf.vert(x + c[0], py, z + c[2], F.uv[k][0], v, layer, sky, blk, shade, flags | (c[1] === 1 ? F_TOP : 0), vtr, vtg, vtb));
      }
      buf.quad(vi[0], vi[1], vi[2], vi[3], aos[0] + aos[2] < aos[1] + aos[3]);
    }
  }
  return { opaque: opaque.geometry(), cutout: cutout.geometry(), trans: trans.geometry() };
}

function emitCross(buf, x, y, z, id, def, tr, tg, tb, ch) {
  const l = padLight[pidx(x, y, z)];
  const sky = (l >> 4) * 17, blk = Math.max((l & 15) * 17, def.light * 17);
  const layer = FACE_TEX[id * 6];
  const h = hash3(x + ch.cx * 16, y, z + ch.cz * 16);
  const ox = ((h & 15) / 15 - 0.5) * 0.3, oz = (((h >> 4) & 15) / 15 - 0.5) * 0.3;
  const sc = 0.9 + ((h >> 8) & 7) / 40;
  const flags = (def.sway ? F_SWAY : 0) | (def.glow ? F_EMIT : 0);
  const t = def.tint;
  const r = t ? tr : 213, g = t ? tg : 213, b = t ? tb : 213;
  const a = 0.5 - 0.5 * 0.92 * sc, bb = 0.5 + 0.5 * 0.92 * sc, top = sc;
  const quads = [[[a, a], [bb, bb]], [[a, bb], [bb, a]]];
  for (const [[x0, z0], [x1, z1]] of quads) {
    const v0 = buf.vert(x + x0 + ox, y, z + z0 + oz, 0, 1, layer, sky, blk, 220, flags, r, g, b);
    const v1 = buf.vert(x + x1 + ox, y, z + z1 + oz, 1, 1, layer, sky, blk, 220, flags, r, g, b);
    const v2 = buf.vert(x + x1 + ox, y + top, z + z1 + oz, 1, 0, layer, sky, blk, 255, flags | F_TOP, r, g, b);
    const v3 = buf.vert(x + x0 + ox, y + top, z + z0 + oz, 0, 0, layer, sky, blk, 255, flags | F_TOP, r, g, b);
    buf.quad(v0, v1, v2, v3, false);
  }
}

function emitTorch(buf, x, y, z, id) {
  const l = padLight[pidx(x, y, z)];
  const sky = (l >> 4) * 17, blk = 255;
  const layer = FACE_TEX[id * 6];
  const x0 = 7 / 16, x1 = 9 / 16, h = 10 / 16;
  const v0 = 3 / 16, v1 = 13 / 16;
  const add = (p, uv, shade, fl) => buf.vert(x + p[0], y + p[1], z + p[2], uv[0], uv[1], layer, sky, blk, shade, fl, 213, 213, 213);
  const sides = [
    [[x1, 0, x1], [x1, 0, x0], [x1, h, x0], [x1, h, x1]],
    [[x0, 0, x0], [x0, 0, x1], [x0, h, x1], [x0, h, x0]],
    [[x0, 0, x1], [x1, 0, x1], [x1, h, x1], [x0, h, x1]],
    [[x1, 0, x0], [x0, 0, x0], [x0, h, x0], [x1, h, x0]],
  ];
  for (const s of sides) {
    const a = add(s[0], [7 / 16, v1], 230, F_EMIT), b = add(s[1], [9 / 16, v1], 230, F_EMIT), c = add(s[2], [9 / 16, v0], 255, F_EMIT), d = add(s[3], [7 / 16, v0], 255, F_EMIT);
    buf.quad(a, b, c, d, false);
  }
  const a = add([x0, h, x1], [7 / 16, 5 / 16], 255, F_EMIT), b = add([x1, h, x1], [9 / 16, 5 / 16], 255, F_EMIT), c = add([x1, h, x0], [9 / 16, 4 / 16], 255, F_EMIT), d = add([x0, h, x0], [7 / 16, 4 / 16], 255, F_EMIT);
  buf.quad(a, b, c, d, false);
}

// geometry for a single block (held item, dropped item, icons)
const _blockGeoCache = new Map();
function blockItemGeometry(id) {
  if (_blockGeoCache.has(id)) return _blockGeoCache.get(id);
  const def = BLOCKS[id];
  const buf = new MeshBuffer(64);
  const flags = def.glow ? F_EMIT : 0;
  if (def.render === R_CROSS || def.render === R_TORCH) {
    const layer = FACE_TEX[id * 6];
    const tint = def.tint ? [150, 200, 110] : [213, 213, 213];
    const v0 = buf.vert(-0.5, -0.5, 0, 0, 1, layer, 255, 0, 255, flags, ...tint), v1 = buf.vert(0.5, -0.5, 0, 1, 1, layer, 255, 0, 255, flags, ...tint);
    const v2 = buf.vert(0.5, 0.5, 0, 1, 0, layer, 255, 0, 255, flags, ...tint), v3 = buf.vert(-0.5, 0.5, 0, 0, 0, layer, 255, 0, 255, flags, ...tint);
    buf.quad(v0, v1, v2, v3, false);
  } else {
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const layer = (f === 4 && FRONT_TEX[id] >= 0) ? FRONT_TEX[id] : FACE_TEX[id * 6 + f];
      const tinted = def.tint && (id !== B.grass || f === 2);
      const tint = tinted ? [150, 200, 110] : [213, 213, 213];
      const vi = F.c.map((c, k) => buf.vert(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, F.uv[k][0], F.uv[k][1], layer, 255, 0, Math.round(FACE_SHADE[f] * 255), flags, ...tint));
      buf.quad(vi[0], vi[1], vi[2], vi[3], false);
    }
  }
  const g = buf.geometry();
  _blockGeoCache.set(id, g);
  return g;
}

// extruded 3D item mesh from a 16x16 icon (for tools held in hand / dropped)
const _itemGeoCache = new Map();
function itemExtrudedGeometry(name) {
  if (_itemGeoCache.has(name)) return _itemGeoCache.get(name);
  const px = ITEM_PIXELS[name];
  const pos = [], col = [], nor = [];
  const s = 1 / 16, th = 1 / 16;
  const opaque = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && px[(y * 16 + x) * 4 + 3] > 40;
  const pushQuad = (a, b, c, d, n, rgb) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(...rgb); nor.push(...n); }
  };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!opaque(x, y)) continue;
    const i = (y * 16 + x) * 4;
    const rgb = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
    const X0 = x * s - 0.5, X1 = X0 + s, Y1 = 0.5 - y * s, Y0 = Y1 - s, Z0 = -th / 2, Z1 = th / 2;
    pushQuad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], [0, 0, 1], rgb);
    pushQuad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [0, 0, -1], rgb.map(v => v * 0.8));
    if (!opaque(x - 1, y)) pushQuad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [-1, 0, 0], rgb.map(v => v * 0.7));
    if (!opaque(x + 1, y)) pushQuad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [1, 0, 0], rgb.map(v => v * 0.7));
    if (!opaque(x, y - 1)) pushQuad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [0, 1, 0], rgb.map(v => v * 0.9));
    if (!opaque(x, y + 1)) pushQuad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], [0, -1, 0], rgb.map(v => v * 0.6));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  _itemGeoCache.set(name, g);
  return g;
}
