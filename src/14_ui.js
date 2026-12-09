// ============================================================================
//  14_ui.js — HUD, menus, inventories, dialogue, journal, cinematic overlays
// ============================================================================

// ---------------------------------------------------------------------------
//  Icons
// ---------------------------------------------------------------------------
const ICON_CACHE = {};
function texCanvas(pixels) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 16;
  const x = c.getContext('2d'); const img = x.createImageData(16, 16); img.data.set(pixels); x.putImageData(img, 0, 0);
  return c;
}
function itemIcon(id) {
  if (ICON_CACHE[id]) return ICON_CACHE[id];
  const def = ITEMS[id]; if (!def) return '';
  const S = 64;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  if (def.block !== undefined) {
    const b = BLOCKS[def.block];
    if (b.render === R_CROSS || b.render === R_TORCH || b.render === R_PORTAL) {
      ctx.drawImage(texCanvas(TEXTURE_PIXELS[TEXTURE_NAMES[FACE_TEX[b.id * 6]]]), 4, 4, S - 8, S - 8);
      if (b.tint) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(70,140,40,0.35)'; ctx.fillRect(0, 0, S, S); }
    } else {
      const top = texCanvas(TEXTURE_PIXELS[TEXTURE_NAMES[FACE_TEX[b.id * 6 + 2]]]);
      const left = texCanvas(TEXTURE_PIXELS[TEXTURE_NAMES[FRONT_TEX[b.id] >= 0 ? FRONT_TEX[b.id] : FACE_TEX[b.id * 6 + 4]]]);
      const right = texCanvas(TEXTURE_PIXELS[TEXTURE_NAMES[FACE_TEX[b.id * 6]]]);
      const k = S / 32 * 0.95, cx = S / 2, cy = S * 0.06;
      const draw = (img, a, b2, cc, d, e, f, shade) => {
        ctx.save(); ctx.setTransform(a, b2, cc, d, e, f); ctx.drawImage(img, 0, 0);
        if (shade) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(0,0,0,${shade})`; ctx.fillRect(0, 0, 16, 16); }
        ctx.restore();
      };
      const u = 14 * k / 16 * 1.0;
      // top: u -> (+1,+0.5), v -> (-1,+0.5)
      draw(top, u, u * 0.5, -u, u * 0.5, cx, cy, 0);
      // left: u -> (+1,+0.5) from left corner, v -> down
      draw(left, u, u * 0.5, 0, u * 1.15, cx - u * 16, cy + u * 8, 0.18);
      // right
      draw(right, u, -u * 0.5, 0, u * 1.15, cx, cy + u * 16, 0.38);
      if (b.tint) {
        // tint top of grass / leaves
        ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = b.id === B.grass ? 'rgba(160,210,120,0.0)' : 'rgba(150,210,110,0.0)'; ctx.fillRect(0, 0, S, S); ctx.restore();
      }
    }
  } else {
    const px = ITEM_PIXELS[def.icon];
    if (px) {
      // drop shadow
      const tc = texCanvas(px);
      ctx.globalAlpha = 0.35; ctx.filter = 'brightness(0)'; ctx.drawImage(tc, 6, 6, S - 8, S - 8); ctx.filter = 'none'; ctx.globalAlpha = 1;
      ctx.drawImage(tc, 4, 4, S - 8, S - 8);
    }
  }
  return (ICON_CACHE[id] = c.toDataURL());
}

function pixelIcon(rows, map, scale = 4) {
  const w = rows[0].length, h = rows.length;
  const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
  const x = c.getContext('2d');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const col = map[rows[j][i]]; if (!col) continue; x.fillStyle = col; x.fillRect(i * scale, j * scale, scale, scale); }
  return c.toDataURL();
}
const HUD_ICONS = {};
function buildHudIcons() {
  const heart = ['.oo...oo.', 'oRRo.oRRo', 'oRWRoRRRo', 'oRRRRRRRo', 'oRRRRRRDo', '.oRRRRDo.', '..oRRDo..', '...oDo...', '....o....'];
  HUD_ICONS.heart = pixelIcon(heart, { o: '#1a0606', R: '#e8262e', W: '#ffd0d0', D: '#a8121a' });
  HUD_ICONS.heartHalf = pixelIcon(heart.map(r => r.slice(0, 5) + r.slice(5).replace(/[RWD]/g, 'E')), { o: '#1a0606', R: '#e8262e', W: '#ffd0d0', D: '#a8121a', E: '#3a1414' });
  HUD_ICONS.heartEmpty = pixelIcon(heart, { o: '#1a0606', R: '#3a1414', W: '#4a1c1c', D: '#2a0e0e' });
  const food = ['....oo...', '...oMMo..', '..oMmMMo.', '.oMMMMMDo', '.oMMMMDo.', '..oMMDo..', '.oWoo....', 'oWWo.....', '.oo......'];
  HUD_ICONS.food = pixelIcon(food, { o: '#2a1206', M: '#c8743a', m: '#f0a868', D: '#8a4418', W: '#f4ecd8' });
  HUD_ICONS.foodHalf = pixelIcon(food.map((r, i) => r.slice(0, 4) + r.slice(4).replace(/[Mm D]/g, ch => ch === ' ' ? ' ' : 'E')), { o: '#2a1206', M: '#c8743a', m: '#f0a868', D: '#8a4418', W: '#f4ecd8', E: '#3a2416' });
  HUD_ICONS.foodEmpty = pixelIcon(food, { o: '#2a1206', M: '#3a2416', m: '#4a2e1c', D: '#2a180c', W: '#4a4438' });
  const armor = ['oo.....oo', 'oSo...oSo', 'oSSoooSSo', 'oSHSSSSSo', '.oHSSSSo.', '.oSSSSSo.', '.oSSSSDo.', '.oSSSDDo.', '..ooooo..'];
  HUD_ICONS.armor = pixelIcon(armor, { o: '#1a1a20', S: '#c8ccd4', H: '#ffffff', D: '#8a8e96' });
  HUD_ICONS.armorEmpty = pixelIcon(armor, { o: '#1a1a20', S: '#34363c', H: '#3c3e44', D: '#2a2c30' });
  const bubble = ['..ooooo..', '.oBBBBBo.', 'oBWWBBBBo', 'oBWBBBBBo', 'oBBBBBBBo', 'oBBBBBBBo', 'oBBBBBBBo', '.oBBBBBo.', '..ooooo..'];
  HUD_ICONS.bubble = pixelIcon(bubble, { o: '#1a3a6a', B: '#5ab0f0', W: '#ffffff' });
}

// 3D creature renders (bestiary, inventory avatar) ------------------------------
const RENDER_CACHE = {};
function modelRender(type, size = 192, yaw = -0.55) {
  const key = type + ':' + size + ':' + yaw;
  if (RENDER_CACHE[key]) return RENDER_CACHE[key];
  const g = window.GAME;
  if (!g || !g.R) return modelPortrait(type, size) || '';
  const R = g.R, gl = R.gl;
  let url = '';
  try {
    const m = buildModel(type, R);
    const scene = new THREE.Scene(); scene.add(m.root);
    for (const k in m.parts) if (k.startsWith('shard')) { const i = +k.slice(5); m.parts[k].rotation.set(0, i * Math.PI / 2 + 0.4, 0.35); }
    m.root.rotation.y = yaw;
    m.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.root);
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const r = Math.max(sz.x * 0.9, sz.y, sz.z * 0.8) * 0.5 + 0.02;
    const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 200);
    const d = r / Math.tan(14 * Math.PI / 180) * 1.08;
    cam.position.set(c.x + d * 0.08, c.y + r * 0.35, c.z + d); cam.lookAt(c.x, c.y - r * 0.02, c.z);
    const S = size * 2;
    const rt = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true });
    const prevRT = gl.getRenderTarget(), prevClear = gl.getClearColor(new THREE.Color()), prevAlpha = gl.getClearAlpha();
    gl.setRenderTarget(rt); gl.setClearColor(0x000000, 0); gl.clear(true, true, true);
    gl.render(scene, cam);
    const px = new Uint8Array(S * S * 4);
    gl.readRenderTargetPixels(rt, 0, 0, S, S, px);
    gl.setRenderTarget(prevRT); gl.setClearColor(prevClear, prevAlpha);
    rt.dispose(); for (const mt of m.mats) mt.dispose();
    const big = document.createElement('canvas'); big.width = big.height = S;
    const bx = big.getContext('2d'), img = bx.createImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    bx.putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = out.height = size;
    const ox = out.getContext('2d'); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
    ox.drawImage(big, 0, 0, size, size);
    url = out.toDataURL();
  } catch (e) { console.warn('modelRender failed', type, e); url = modelPortrait(type, size) || ''; }
  return (RENDER_CACHE[key] = url);
}

// pixel font logo ------------------------------------------------------------
const GLYPHS = {
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
};
function drawLogo(text = 'MINECREATE') {
  const S = 22, gap = 1, depth = 7;
  const W = text.length * (5 + gap) * S + depth + 20, H = 7 * S + depth + 20;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const stone = texCanvas(TEXTURE_PIXELS.cobblestone), grass = texCanvas(TEXTURE_PIXELS.grass_side), top = texCanvas(TEXTURE_PIXELS.grass_top);
  const cells = [];
  [...text].forEach((ch, li) => { const g = GLYPHS[ch]; if (!g) return; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === '1') cells.push([li * (5 + gap) + q, r, li, g[r - 1] ? g[r - 1][q] !== '1' : true]); });
  // extrusion
  for (let d = depth; d >= 1; d--) {
    for (const [cx, cy] of cells) { x.fillStyle = d === depth ? '#0a0806' : `rgb(${30 + d * 3},${24 + d * 2},${20 + d * 2})`; x.fillRect(10 + cx * S + d, 10 + cy * S + d, S, S); }
  }
  for (const [cx, cy, li, isTop] of cells) {
    const px = 10 + cx * S, py = 10 + cy * S;
    x.drawImage(isTop ? grass : stone, px, py, S, S);
    // gradient tint per letter
    const hue = li / text.length;
    x.fillStyle = `rgba(${lerp(255, 120, hue) | 0},${lerp(200, 230, hue) | 0},${lerp(120, 255, hue) | 0},0.12)`; x.fillRect(px, py, S, S);
    // bevel
    x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(px, py, S, 2); x.fillRect(px, py, 2, S);
    x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(px, py + S - 2, S, 2); x.fillRect(px + S - 2, py, 2, S);
  }
  return c.toDataURL();
}

// ---------------------------------------------------------------------------
const SPLASHES = ['Now with dimensions!', 'Forged by Foyt Studios!', 'The stars remember!', '100% hand-painted pixels!', 'Mind the magma!', 'Bloomhogs welcome!', 'Do not feed the Husks!', 'Wakeborn edition!', 'Voxels all the way down!', 'Built one block at a time!', 'Mossdeer approved!', 'Light the Hearthfire!'];
const TIPS = ['Sneak (Shift) to stop yourself falling off ledges.', 'Torches keep hostile creatures from spawning nearby.', 'Press J to open your Chronicle Journal.', 'Hold Right Mouse with food selected to eat.', 'Shift-click items to move them quickly.', 'The Recipe Book fills the crafting grid for you.', 'Sleeping in a Bedroll sets your respawn point.', 'Water poured onto lava creates obsidian.', 'Diamonds hide below depth 16.', 'Blazing Wisps drop Wisp Essence.', 'Double-tap Space in Creative mode to fly.', 'Critical hits land when you strike while falling.'];

class UI {
  constructor(game) {
    this.game = game;
    this.root = $('#ui');
    this.modal = null; this.cursor = null; this.craftGrid = []; this.craftN = 2; this.ctx = null;
    buildHudIcons();
    this.buildHud();
    this.tooltip = el('div', 'tooltip'); document.body.appendChild(this.tooltip);
    this.cursorEl = el('div', 'cursor-stack'); document.body.appendChild(this.cursorEl);
    document.addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; this.cursorEl.style.transform = `translate(${e.clientX - 22}px,${e.clientY - 22}px)`; this.tooltip.style.transform = `translate(${Math.min(e.clientX + 18, innerWidth - this.tooltip.offsetWidth - 8)}px,${Math.min(e.clientY + 12, innerHeight - this.tooltip.offsetHeight - 8)}px)`; });
    this.toastQ = [];
  }

  // =========================================================================
  //  HUD
  // =========================================================================
  buildHud() {
    const h = this.hud = el('div', 'hud hidden');
    h.innerHTML = `
      <div class="crosshair"><i></i><i></i></div>
      <div class="hitmarker"></div>
      <div class="stats">
        <div class="row armor-row"></div>
        <div class="row-pair"><div class="row hearts"></div><div class="row food"></div></div>
        <div class="row air-row"></div>
      </div>
      <div class="hotbar"><div class="hb-sel"></div><div class="hb-slots"></div></div>
      <div class="item-name"></div>
      <div class="objectives"></div>
      <div class="bossbar hidden"><div class="bb-name"></div><div class="bb-track"><div class="bb-trail"></div><div class="bb-fill"></div><div class="bb-shield"></div></div></div>
      <div class="toasts"></div>
      <div class="debug hidden"></div>
      <div class="interact-hint"></div>
      <div class="resume-hint"><b>Click</b> to resume</div>
      <div class="portal-overlay"></div>
      <div class="water-overlay"></div>
      <div class="fire-overlay"></div>
    `;
    this.root.appendChild(h);
    const hb = h.querySelector('.hb-slots');
    this.hbSlots = [];
    for (let i = 0; i < 9; i++) { const s = el('div', 'slot hb'); s.innerHTML = `<span class="key">${i + 1}</span>`; hb.appendChild(s); this.hbSlots.push(s); }
    this.hearts = h.querySelector('.hearts'); this.foodRow = h.querySelector('.food'); this.armorRow = h.querySelector('.armor-row'); this.airRow = h.querySelector('.air-row');
    for (let i = 0; i < 10; i++) { this.hearts.appendChild(el('img', 'ic')); this.foodRow.appendChild(el('img', 'ic')); this.armorRow.appendChild(el('img', 'ic')); this.airRow.appendChild(el('img', 'ic')); }
    this.itemName = h.querySelector('.item-name');
    this.objEl = h.querySelector('.objectives');
    this.bossEl = h.querySelector('.bossbar');
    this.toastEl = h.querySelector('.toasts');
    this.debugEl = h.querySelector('.debug');
    this.hintEl = h.querySelector('.interact-hint');
  }
  showHud(v) { this.hud.classList.toggle('hidden', !v); }
  slotHTML(stack, big) {
    if (!stack) return '';
    const def = ITEMS[stack.id]; if (!def) return '';
    let s = `<img class="icon" draggable="false" src="${itemIcon(stack.id)}">`;
    if (stack.count > 1) s += `<span class="count">${stack.count}</span>`;
    if (stack.dur !== undefined && def.durability && stack.dur < def.durability) {
      const f = stack.dur / def.durability;
      s += `<span class="dur"><i style="width:${f * 100}%;background:hsl(${f * 120},90%,50%)"></i></span>`;
    }
    return s;
  }
  updateHotbar() {
    const inv = this.game.player.inventory;
    for (let i = 0; i < 9; i++) {
      const s = inv.slots[i], el_ = this.hbSlots[i];
      const key = s ? s.id + ':' + s.count + ':' + (s.dur ?? '') : '';
      if (el_._k !== key) { el_._k = key; el_.innerHTML = `<span class="key">${i + 1}</span>` + this.slotHTML(s); if (s) { el_.classList.remove('pop'); void el_.offsetWidth; el_.classList.add('pop'); } }
    }
    this.hud.querySelector('.hb-sel').style.transform = `translateX(${inv.sel * 100}%)`;
    const held = inv.held;
    const name = held ? ITEMS[held.id].name : '';
    if (name !== this._lastName || inv.sel !== this._lastSel) {
      this._lastName = name; this._lastSel = inv.sel;
      this.itemName.textContent = name;
      this.itemName.style.color = held ? RARITY_COLORS[ITEMS[held.id].rarity || 0] : '#fff';
      this.itemName.classList.remove('show'); void this.itemName.offsetWidth; if (name) this.itemName.classList.add('show');
    }
  }
  updateHud() {
    const p = this.game.player; if (!p) return;
    const creative = p.mode === 'creative';
    this.hud.classList.toggle('creative', creative);
    const set = (row, n, full, half, empty, max = 10) => { const imgs = row.children; for (let i = 0; i < max; i++) { const v = n - i * 2; const src = v >= 2 ? full : v === 1 ? half : empty; if (imgs[i]._s !== src) { imgs[i].src = src; imgs[i]._s = src; } } };
    const hp = Math.ceil(p.health);
    set(this.hearts, hp, HUD_ICONS.heart, HUD_ICONS.heartHalf, HUD_ICONS.heartEmpty);
    this.hearts.classList.toggle('low', hp <= 6);
    if (this._lastHp !== undefined && hp < this._lastHp) { this.hearts.classList.remove('hurt'); void this.hearts.offsetWidth; this.hearts.classList.add('hurt'); }
    if (this._lastHp !== undefined && hp > this._lastHp) { this.hearts.classList.remove('regen'); void this.hearts.offsetWidth; this.hearts.classList.add('regen'); }
    this._lastHp = hp;
    // food icons fill from the right
    const fd = Math.ceil(p.hunger); const imgs = this.foodRow.children;
    for (let i = 0; i < 10; i++) { const v = fd - i * 2; const src = v >= 2 ? HUD_ICONS.food : v === 1 ? HUD_ICONS.foodHalf : HUD_ICONS.foodEmpty; const im = imgs[9 - i]; if (im._s !== src) { im.src = src; im._s = src; } }
    this.foodRow.classList.toggle('low', fd <= 6);
    const ar = p.inventory.armorValue();
    this.armorRow.style.visibility = ar > 0 ? 'visible' : 'hidden';
    set(this.armorRow, ar, HUD_ICONS.armor, HUD_ICONS.armor, HUD_ICONS.armorEmpty);
    const air = Math.ceil(p.air);
    this.airRow.style.visibility = air < 10 ? 'visible' : 'hidden';
    const ai = this.airRow.children; for (let i = 0; i < 10; i++) { ai[9 - i].src = HUD_ICONS.bubble; ai[9 - i].style.opacity = i < air ? 1 : 0; }
  }
  updateObjectives() {
    const g = this.game, st = g.story;
    if (!g.storyMode || !st) { this.objEl.innerHTML = ''; return; }
    if (st.s.done) { this.objEl.innerHTML = `<div class="obj-head"><span class="obj-ch">EPILOGUE</span><span class="obj-title">The Stars Return</span></div><div class="obj done"><i></i><span>Build the world you want to live in</span></div>`; return; }
    const ch = st.ch;
    let h = `<div class="obj-head"><span class="obj-ch">CHAPTER ${ch.num}</span><span class="obj-title">${ch.title}</span></div>`;
    ch.objectives.forEach((o, i) => {
      const done = st.objDone(i), locked = o.gate && !st.gateOpen(i);
      if (locked && !done) return;
      const n = o.n || 1, prog = n > 1 ? `<b>${Math.min(st.s.prog[i], n)}/${n}</b>` : '';
      h += `<div class="obj ${done ? 'done' : ''} ${o.optional ? 'opt' : ''}" data-i="${i}"><i></i><span>${o.text}${o.optional ? ' <em>optional</em>' : ''}</span>${prog}</div>`;
    });
    h += `<div class="obj-hint">Press <kbd>J</kbd> for your Chronicle Journal</div>`;
    if (this.objEl._h !== h) { this.objEl._h = h; this.objEl.innerHTML = h; }
  }
  bossBar(boss) {
    if (!boss) { this.bossEl.classList.add('hidden'); return; }
    this.bossEl.classList.remove('hidden');
    this.bossEl.querySelector('.bb-name').textContent = boss.T.name;
    const f = clamp(boss.hp / boss.maxHp, 0, 1);
    this.bossEl.querySelector('.bb-fill').style.width = f * 100 + '%';
    this._trail = this._trail === undefined ? f : Math.max(f, this._trail - 0.004);
    this.bossEl.querySelector('.bb-trail').style.width = this._trail * 100 + '%';
    this.bossEl.querySelector('.bb-shield').style.opacity = boss.invuln ? 1 : 0;
    this.bossEl.classList.toggle('shielded', !!boss.invuln);
  }
  toast(title, sub, kind = 'info', icon) {
    const t = el('div', 'toast ' + kind);
    const ic = icon ? `<img src="${itemIcon(icon)}">` : `<div class="t-ic">${kind === 'quest' ? '✔' : kind === 'chapter' ? '✦' : kind === 'warn' ? '!' : '•'}</div>`;
    t.innerHTML = `${ic}<div><div class="t-title">${title}</div>${sub ? `<div class="t-sub">${sub}</div>` : ''}</div>`;
    this.toastEl.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); t.classList.add('out'); setTimeout(() => t.remove(), 600); }, kind === 'chapter' ? 4200 : 3400);
    while (this.toastEl.children.length > 4) this.toastEl.firstChild.remove();
  }
  hint(text) { if (this.hintEl._t !== text) { this.hintEl._t = text; this.hintEl.innerHTML = text || ''; this.hintEl.classList.toggle('show', !!text); } }
  hitmarker() { const h = this.hud.querySelector('.hitmarker'); h.classList.remove('show'); void h.offsetWidth; h.classList.add('show'); }

  // big animated cards ------------------------------------------------------
  chapterCard(ch) {
    audio.play('chapter', null, 0.9);
    const c = el('div', 'chapter-card');
    c.innerHTML = `<div class="cc-line"></div><div class="cc-num">CHAPTER ${ch.num}</div><div class="cc-title">${[...ch.title].map((l, i) => `<span style="animation-delay:${0.4 + i * 0.045}s">${l === ' ' ? '&nbsp;' : l}</span>`).join('')}</div><div class="cc-blurb">${ch.blurb}</div><div class="cc-line"></div>`;
    this.root.appendChild(c);
    setTimeout(() => c.classList.add('out'), 5200);
    setTimeout(() => c.remove(), 6400);
  }
  dimensionCard(name, sub) {
    const c = el('div', 'dim-card');
    c.innerHTML = `<div class="dc-sub">${sub}</div><div class="dc-name">${name}</div>`;
    this.root.appendChild(c);
    setTimeout(() => c.classList.add('out'), 3800);
    setTimeout(() => c.remove(), 5000);
  }

  // =========================================================================
  //  Modal management
  // =========================================================================
  open(name, html, cls = '') {
    this.close(true);
    const m = el('div', 'modal ' + cls);
    m.innerHTML = html;
    this.root.appendChild(m);
    requestAnimationFrame(() => m.classList.add('in'));
    this.modal = name; this.modalEl = m;
    this.game.input.unlock();
    return m;
  }
  close(silent) {
    if (!this.modalEl) return;
    // return crafting items & cursor
    if (this.craftGrid.length) { for (const s of this.craftGrid) if (s) this.giveOrDrop(s); this.craftGrid = []; }
    if (this.cursor) { this.giveOrDrop(this.cursor); this.cursor = null; this.renderCursor(); }
    const m = this.modalEl; m.classList.remove('in'); m.classList.add('out');
    setTimeout(() => m.remove(), 220);
    const was = this.modal;
    this.modal = null; this.modalEl = null; this.ctx = null;
    this.tooltip.classList.remove('show');
    if (!silent && this.game.state === 'play' && was !== 'pause') this.game.input.lock();
    if (!silent) audio.play('close', null, 0.5);
    if (this.onClose) { const f = this.onClose; this.onClose = null; f(); }
  }
  giveOrDrop(s) { const p = this.game.player; const left = p.inventory.add(s.id, s.count, s); if (left > 0) this.game.entities.dropItem(s.id, left, p.x, p.y + 1.2, p.z, Object.assign({}, s, { count: left })); }

  // =========================================================================
  //  Slot interaction core
  // =========================================================================
  renderCursor() { this.cursorEl.innerHTML = this.cursor ? this.slotHTML(this.cursor) : ''; this.cursorEl.classList.toggle('on', !!this.cursor); }
  bindSlot(elm, ref) {
    // ref: { get(), set(s), accept?(s), output?: true, onTake?() }
    elm._ref = ref;
    const render = () => { elm.innerHTML = this.slotHTML(ref.get()); };
    elm._render = render; render();
    elm.addEventListener('mouseenter', () => { this.showTooltip(ref.get()); elm.classList.add('hover'); audio.play('hover', null, 0.3); });
    elm.addEventListener('mouseleave', () => { this.tooltip.classList.remove('show'); elm.classList.remove('hover'); });
    elm.addEventListener('contextmenu', e => e.preventDefault());
    elm.addEventListener('mousedown', e => { e.preventDefault(); this.slotClick(elm, ref, e.button, e.shiftKey); });
    return elm;
  }
  slotClick(elm, ref, button, shift) {
    const cur = ref.get();
    if (ref.output) {
      if (!cur) return;
      if (shift) { let n = 0; while (ref.get() && n++ < 64) { const s = ref.get(); if (this.game.player.inventory.add(s.id, s.count, s) > 0) break; ref.take(); } }
      else if (!this.cursor || (this.cursor.id === cur.id && this.cursor.count + cur.count <= maxStack(cur.id) && !cur.dur)) {
        if (!this.cursor) this.cursor = Object.assign({}, cur); else this.cursor.count += cur.count;
        ref.take();
      }
      audio.play('pop', null, 0.4);
      this.refreshSlots(); return;
    }
    if (shift && cur && ref.quick) { ref.quick(cur); this.refreshSlots(); audio.play('click', null, 0.3, 1.2); return; }
    if (button === 0) {
      if (!this.cursor && cur) { this.cursor = cur; ref.set(null); }
      else if (this.cursor && !cur) { if (!ref.accept || ref.accept(this.cursor)) { ref.set(this.cursor); this.cursor = null; } }
      else if (this.cursor && cur) {
        if (cur.id === this.cursor.id && !cur.dur && maxStack(cur.id) > 1) { const n = Math.min(this.cursor.count, maxStack(cur.id) - cur.count); cur.count += n; this.cursor.count -= n; if (this.cursor.count <= 0) this.cursor = null; ref.set(cur); }
        else if (!ref.accept || ref.accept(this.cursor)) { ref.set(this.cursor); this.cursor = cur; }
      }
    } else if (button === 2) {
      if (!this.cursor && cur) { const half = Math.ceil(cur.count / 2); this.cursor = Object.assign({}, cur, { count: half }); cur.count -= half; ref.set(cur.count > 0 ? cur : null); }
      else if (this.cursor) {
        if (!cur && (!ref.accept || ref.accept(this.cursor))) { ref.set(Object.assign({}, this.cursor, { count: 1 })); this.cursor.count--; }
        else if (cur && cur.id === this.cursor.id && cur.count < maxStack(cur.id)) { cur.count++; this.cursor.count--; ref.set(cur); }
        if (this.cursor.count <= 0) this.cursor = null;
      }
    }
    audio.play('click', null, 0.25, 1.4);
    this.refreshSlots();
  }
  refreshSlots() {
    if (this.modalEl) for (const s of this.modalEl.querySelectorAll('.slot')) if (s._render) s._render();
    this.renderCursor();
    this.updateCraftOutput();
    if (this.ctx && this.ctx.refresh) this.ctx.refresh();
    this.game.player.inventory.changed();
    if (this.recipeList) this.renderRecipes();
  }
  showTooltip(s) {
    if (!s) { this.tooltip.classList.remove('show'); return; }
    const d = ITEMS[s.id]; if (!d) return;
    let h = `<div class="tt-name" style="color:${RARITY_COLORS[d.rarity || 0]}">${d.name}</div>`;
    if (d.tool) h += `<div class="tt-line">⚔ ${d.tool.damage} Attack Damage</div>` + (d.tool.type !== 'sword' ? `<div class="tt-line">⛏ Mining Speed ${d.tool.speed}</div>` : '');
    if (d.armor) h += `<div class="tt-line">⛨ +${d.armor.def} Armour</div>`;
    if (d.food) h += `<div class="tt-line">♥ Restores ${d.food.hunger / 2} hunger</div>`;
    if (d.durability && s.dur !== undefined) h += `<div class="tt-dim">Durability ${s.dur} / ${d.durability}</div>`;
    if (d.block !== undefined) { const b = BLOCKS[d.block]; if (b.light) h += `<div class="tt-line">☀ Emits light</div>`; h += `<div class="tt-dim">Block</div>`; }
    if (d.id === I.wisp_essence) h += `<div class="tt-dim">The remains of a fallen star.</div>`;
    if (d.id === I.void_heart) h += `<div class="tt-dim">It still beats, softly, with starlight.</div>`;
    if (d.id === B.ember_rift_stone || d.id === B.void_rift_stone) h += `<div class="tt-dim">Place, then Right-Click to open a rift.</div>`;
    this.tooltip.innerHTML = h; this.tooltip.classList.add('show');
  }
  invSlots(container, range, quickTarget) {
    const inv = this.game.player.inventory;
    for (const i of range) {
      const s = el('div', 'slot');
      container.appendChild(this.bindSlot(s, {
        get: () => inv.slots[i], set: v => { inv.slots[i] = v; },
        quick: (st) => { if (quickTarget) { if (quickTarget(st, i)) return; } // hotbar <-> main
          const toHot = i >= 9; const rng = toHot ? [0, 9] : [9, 36];
          let count = st.count;
          for (let j = rng[0]; j < rng[1] && count > 0; j++) { const t = inv.slots[j]; if (t && t.id === st.id && t.count < maxStack(st.id) && !t.dur) { const n = Math.min(count, maxStack(st.id) - t.count); t.count += n; count -= n; } }
          for (let j = rng[0]; j < rng[1] && count > 0; j++) if (!inv.slots[j]) { inv.slots[j] = Object.assign({}, st, { count }); count = 0; }
          if (count <= 0) inv.slots[i] = null; else st.count = count;
        },
      }));
    }
  }

  // =========================================================================
  //  Inventory / crafting / furnace / chest screens
  // =========================================================================
  openInventory(kind = 'player', data) {
    const g = this.game, p = g.player, creative = p.mode === 'creative' && kind === 'player';
    this.craftN = kind === 'table' ? 3 : 2;
    this.craftGrid = new Array(this.craftN * this.craftN).fill(null);
    const title = { player: 'Inventory', table: 'Crafting Table', furnace: 'Furnace', chest: 'Chest' }[kind];
    const m = this.open('inv', `
      <div class="panel inv-panel ${kind}">
        <div class="panel-title">${title}</div>
        <div class="inv-top"></div>
        <div class="inv-label">Inventory</div>
        <div class="grid main"></div>
        <div class="grid hot"></div>
      </div>
      ${(kind === 'player' || kind === 'table') ? '<div class="panel recipe-panel"><div class="panel-title">Recipe Book</div><div class="rb-tools"><input class="rb-search" placeholder="Search recipes…"><label class="rb-toggle"><input type="checkbox" class="rb-can"> Craftable</label></div><div class="rb-list"></div><div class="rb-info">Click a recipe to place its ingredients.</div></div>' : ''}
      ${creative ? '<div class="panel creative-panel"><div class="panel-title">Creative Palette</div><div class="cr-tabs"></div><input class="rb-search cr-search" placeholder="Search items…"><div class="cr-list"></div></div>' : ''}
    `, 'inv-modal');
    audio.play('open', null, 0.5);
    const top = m.querySelector('.inv-top');
    const quickToTop = [];
    if (kind === 'player' || kind === 'table') {
      top.innerHTML = `
        ${kind === 'player' ? `<div class="armor-col"></div><div class="avatar"><div class="avatar-glow"></div><img class="avatar-img" src="${modelRender('player', 224, -0.45)}"><div class="avatar-stats"><span><img src="${HUD_ICONS.heart}">${Math.ceil(p.health)}</span><span><img src="${HUD_ICONS.armor}">${p.inventory.armorValue()}</span></div></div>` : ''}
        <div class="craft"><div class="grid craft-grid n${this.craftN}"></div><div class="arrow"></div><div class="slot output big"></div></div>`;
      if (kind === 'player') {
        const ac = top.querySelector('.armor-col');
        ['helmet', 'chestplate', 'leggings', 'boots'].forEach((nm, ai) => {
          const s = el('div', 'slot armor-slot'); s.dataset.ph = nm;
          ac.appendChild(this.bindSlot(s, { get: () => p.inventory.armor[ai], set: v => { p.inventory.armor[ai] = v; this.updateHud(); }, accept: st => ITEMS[st.id].armor && ITEMS[st.id].armor.slot === ai, quick: st => { this.giveOrDrop(st); p.inventory.armor[ai] = null; } }));
        });
      }
      const cg = top.querySelector('.craft-grid');
      for (let i = 0; i < this.craftN * this.craftN; i++) cg.appendChild(this.bindSlot(el('div', 'slot'), { get: () => this.craftGrid[i], set: v => { this.craftGrid[i] = v; }, quick: st => { this.giveOrDrop(st); this.craftGrid[i] = null; } }));
      const out = top.querySelector('.output');
      this.outputEl = out;
      this.bindSlot(out, { output: true, get: () => this.craftOut, set: () => { }, take: () => this.takeCraft() });
      quickToTop.push(st => {
        if (kind === 'player' && ITEMS[st.id].armor) { const a = ITEMS[st.id].armor.slot; if (!p.inventory.armor[a]) { p.inventory.armor[a] = st; this.updateHud(); return true; } }
        return false;
      });
    } else if (kind === 'furnace') {
      const c = data.c;
      top.innerHTML = `<div class="furnace-ui"><div class="fu-col"><div class="slot f-in"></div><div class="flame"><i></i></div><div class="slot f-fuel"></div></div><div class="fu-arrow"><i></i></div><div class="slot big f-out"></div></div>`;
      this.bindSlot(top.querySelector('.f-in'), { get: () => c.input, set: v => { c.input = v; } });
      this.bindSlot(top.querySelector('.f-fuel'), { get: () => c.fuel, set: v => { c.fuel = v; }, accept: st => fuelValue(st.id) > 0 });
      this.bindSlot(top.querySelector('.f-out'), { output: true, get: () => c.output, set: () => { }, take: () => { const n = c.output.count; Bus.emit('smelted', c.output.id, n); c.output = null; } });
      quickToTop.push(st => {
        if (SMELT[st.id] !== undefined && (!c.input || c.input.id === st.id)) { if (!c.input) c.input = st; else { const n = Math.min(st.count, 64 - c.input.count); c.input.count += n; st.count -= n; if (st.count > 0) return 'partial'; } return true; }
        if (fuelValue(st.id) > 0 && (!c.fuel || c.fuel.id === st.id)) { if (!c.fuel) c.fuel = st; else { const n = Math.min(st.count, 64 - c.fuel.count); c.fuel.count += n; st.count -= n; if (st.count > 0) return 'partial'; } return true; }
        return false;
      });
      this.ctx = { refresh: () => { const fl = top.querySelector('.flame i'), ar = top.querySelector('.fu-arrow i'); fl.style.height = (c.burnMax ? c.burn / c.burnMax * 100 : 0) + '%'; ar.style.width = (c.cook / 10 * 100) + '%'; } };
      this.ctx.refresh();
    } else if (kind === 'chest') {
      const c = data.c;
      top.innerHTML = `<div class="grid chest-grid"></div>`;
      const cg = top.querySelector('.chest-grid');
      for (let i = 0; i < 27; i++) cg.appendChild(this.bindSlot(el('div', 'slot'), {
        get: () => c.items[i], set: v => { c.items[i] = v; },
        quick: st => { const left = p.inventory.add(st.id, st.count, st); if (left <= 0) c.items[i] = null; else st.count = left; },
      }));
      quickToTop.push(st => { let count = st.count; for (let i = 0; i < 27 && count > 0; i++) { const t = c.items[i]; if (t && t.id === st.id && t.count < maxStack(t.id) && !t.dur) { const n = Math.min(count, maxStack(t.id) - t.count); t.count += n; count -= n; } } for (let i = 0; i < 27 && count > 0; i++) if (!c.items[i]) { c.items[i] = Object.assign({}, st, { count }); count = 0; } st.count = count; return count <= 0 ? true : 'partial'; });
    }
    const quickTarget = quickToTop.length ? (st, i) => { const r = quickToTop[0](st); if (r === true) { p.inventory.slots[i] = null; return true; } if (r === 'partial') return true; return false; } : null;
    this.invSlots(m.querySelector('.grid.main'), Array.from({ length: 27 }, (_, i) => i + 9), quickTarget);
    this.invSlots(m.querySelector('.grid.hot'), Array.from({ length: 9 }, (_, i) => i), quickTarget);
    // recipe book
    this.recipeList = m.querySelector('.rb-list');
    if (this.recipeList) {
      const search = m.querySelector('.rb-search'), can = m.querySelector('.rb-can');
      this.rbFilter = () => ({ q: search.value.toLowerCase(), can: can.checked });
      search.addEventListener('input', () => this.renderRecipes()); can.addEventListener('change', () => this.renderRecipes());
      search.addEventListener('keydown', e => e.stopPropagation());
      this.renderRecipes();
    }
    if (creative) this.buildCreative(m);
    this.updateCraftOutput();
  }
  buildCreative(m) {
    const tabs = [['All', () => true], ['Blocks', d => d.block !== undefined], ['Tools', d => d.tool || d.armor || d.bow || d.id === I.arrow], ['Items', d => d.block === undefined && !d.tool && !d.armor]];
    const list = m.querySelector('.cr-list'), tabEl = m.querySelector('.cr-tabs'), search = m.querySelector('.cr-search');
    let tab = 0;
    const all = ITEMS.filter(Boolean).filter(d => !d.key.startsWith('unused'));
    const render = () => {
      list.innerHTML = '';
      const q = search.value.toLowerCase();
      for (const d of all) {
        if (!tabs[tab][1](d) || (q && !d.name.toLowerCase().includes(q))) continue;
        const s = el('div', 'slot');
        s.innerHTML = this.slotHTML(makeStack(d.id, 1));
        s.addEventListener('mouseenter', () => this.showTooltip(makeStack(d.id, 1)));
        s.addEventListener('mouseleave', () => this.tooltip.classList.remove('show'));
        s.addEventListener('mousedown', e => { e.preventDefault(); if (this.cursor) { this.cursor = null; } else this.cursor = makeStack(d.id, e.shiftKey || e.button === 2 ? maxStack(d.id) : 1); if (e.shiftKey) { this.game.player.inventory.add(d.id, maxStack(d.id)); this.cursor = null; } this.refreshSlots(); audio.play('click', null, 0.3); });
        s.addEventListener('contextmenu', e => e.preventDefault());
        list.appendChild(s);
      }
    };
    tabs.forEach((t, i) => { const b = el('button', 'cr-tab' + (i === 0 ? ' on' : ''), t[0]); b.onclick = () => { tab = i; tabEl.querySelectorAll('.cr-tab').forEach((x, j) => x.classList.toggle('on', j === i)); render(); }; tabEl.appendChild(b); });
    search.addEventListener('input', render); search.addEventListener('keydown', e => e.stopPropagation());
    // delete slot: drop cursor onto palette deletes it
    list.addEventListener('mousedown', e => { if (e.target === list && this.cursor) { this.cursor = null; this.renderCursor(); } });
    render();
  }
  canCraft(r) {
    const inv = this.game.player.inventory;
    const pool = new Map(); for (const s of inv.slots) if (s) pool.set(s.id, (pool.get(s.id) || 0) + s.count);
    for (const s of this.craftGrid) if (s) pool.set(s.id, (pool.get(s.id) || 0) + s.count);
    for (const need of recipeNeeds(r)) {
      let n = need.count;
      for (const id of need.options) { const have = pool.get(id) || 0; const t = Math.min(have, n); n -= t; pool.set(id, have - t); }
      if (n > 0) return false;
    }
    return true;
  }
  renderRecipes() {
    const list = this.recipeList; if (!list || !list.isConnected) { this.recipeList = null; return; }
    const f = this.rbFilter();
    const seen = new Set();
    list.innerHTML = '';
    for (const r of RECIPES) {
      const key = r.out + ':' + (r.shapeless ? r.ingredients.join() : r.pattern.join('|'));
      if (seen.has(r.out) && !f.q) continue; seen.add(r.out);
      const d = ITEMS[r.out]; if (!d) continue;
      if (f.q && !d.name.toLowerCase().includes(f.q)) continue;
      const fits = r.size <= this.craftN;
      const ok = fits && this.canCraft(r);
      if (f.can && !ok) continue;
      const s = el('div', 'slot rb ' + (ok ? 'ok' : fits ? 'no' : 'big'));
      s.innerHTML = `<img class="icon" src="${itemIcon(r.out)}">${r.count > 1 ? `<span class="count">${r.count}</span>` : ''}`;
      s.addEventListener('mouseenter', () => {
        const needs = recipeNeeds(r).map(n => `<span class="need"><img src="${itemIcon(n.options[0])}">×${n.count} ${ITEMS[n.options[0]].name}${n.options.length > 1 ? ' (any)' : ''}</span>`).join('');
        this.tooltip.innerHTML = `<div class="tt-name" style="color:${RARITY_COLORS[d.rarity || 0]}">${d.name}${r.count > 1 ? ' ×' + r.count : ''}</div><div class="tt-needs">${needs}</div>${!fits ? '<div class="tt-warn">Requires a Crafting Table</div>' : ''}`;
        this.tooltip.classList.add('show');
      });
      s.addEventListener('mouseleave', () => this.tooltip.classList.remove('show'));
      s.addEventListener('mousedown', e => { e.preventDefault(); if (ok) { this.fillRecipe(r); audio.play('click', null, 0.4); } else audio.play('click', null, 0.2, 0.6); });
      list.appendChild(s);
    }
  }
  fillRecipe(r) {
    const inv = this.game.player.inventory;
    for (let i = 0; i < this.craftGrid.length; i++) if (this.craftGrid[i]) { this.giveOrDrop(this.craftGrid[i]); this.craftGrid[i] = null; }
    const n = this.craftN;
    const takeOne = (opts) => { for (const id of opts) for (let i = 35; i >= 0; i--) { const s = inv.slots[i]; if (s && s.id === id) { const out = Object.assign({}, s, { count: 1 }); s.count--; if (s.count <= 0) inv.slots[i] = null; return out; } } return null; };
    if (r.shapeless) r.ingredients.forEach((id, k) => { this.craftGrid[k] = takeOne([id]); });
    else for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const ch = r.pattern[y][x]; if (ch && ch !== ' ') this.craftGrid[y * n + x] = takeOne(r.key[ch]); }
    this.refreshSlots();
  }
  updateCraftOutput() {
    if (!this.outputEl) return;
    if (!this.outputEl.isConnected) { this.outputEl = null; return; }
    const ids = this.craftGrid.map(s => s ? s.id : 0);
    const r = matchRecipe(ids, this.craftN);
    this.craftRecipe = r;
    this.craftOut = r ? makeStack(r.out, r.count) : null;
    this.outputEl._render();
    this.outputEl.classList.toggle('ready', !!r);
  }
  takeCraft() {
    const r = this.craftRecipe; if (!r) return;
    for (let i = 0; i < this.craftGrid.length; i++) { const s = this.craftGrid[i]; if (s) { s.count--; if (s.count <= 0) this.craftGrid[i] = null; } }
    Bus.emit('crafted', r.out, r.count);
    this.outputEl.classList.remove('flash'); void this.outputEl.offsetWidth; this.outputEl.classList.add('flash');
    this.updateCraftOutput();
  }

  // =========================================================================
  //  Dialogue
  // =========================================================================
  dialogue(lines, onDone) {
    const queue = lines.slice();
    const m = this.open('dialogue', `<div class="dialogue"><div class="dl-portrait"><img></div><div class="dl-body"><div class="dl-name"></div><div class="dl-title"></div><div class="dl-text"></div><div class="dl-choices"></div><div class="dl-next">▼</div></div></div>`, 'dl-modal');
    const img = m.querySelector('.dl-portrait img'), nameEl = m.querySelector('.dl-name'), titleEl = m.querySelector('.dl-title'), textEl = m.querySelector('.dl-text'), choicesEl = m.querySelector('.dl-choices'), nextEl = m.querySelector('.dl-next');
    let typing = null, full = '', waiting = false;
    const showLine = () => {
      choicesEl.innerHTML = ''; nextEl.style.display = '';
      const ln = queue.shift();
      if (!ln) { this.close(); if (onDone) onDone(); return; }
      if (ln.choice) {
        waiting = true; nextEl.style.display = 'none';
        textEl.innerHTML = '<span class="dl-prompt">Choose your reply…</span>';
        setPortrait('you');
        ln.choice.forEach((c, i) => {
          const b = el('button', 'dl-choice', `<span>${i + 1}</span>${c.t}`);
          b.style.animationDelay = (i * 0.08) + 's';
          b.onclick = () => { waiting = false; queue.unshift(...c.r); queue.unshift({ s: 'you', t: c.t }); audio.play('click'); showLine(); };
          choicesEl.appendChild(b);
        });
        this.dlChoice = (i) => { const b = choicesEl.children[i]; if (b) b.click(); };
        return;
      }
      setPortrait(ln.s);
      full = ln.t; let i = 0; textEl.textContent = '';
      clearInterval(typing);
      typing = setInterval(() => {
        i += 1; textEl.textContent = full.slice(0, i);
        if (i % 3 === 0 && full[i] !== ' ') audio.play('talk', null, 0.5, ln.s === 'you' ? 1.3 : ln.s === 'bram' ? 0.7 : ln.s === 'aurelian' ? 1.6 : 1);
        if (i >= full.length) { clearInterval(typing); typing = null; }
      }, 18);
    };
    const setPortrait = (s) => {
      const info = NPCS[s] || NPCS.you;
      const port = modelPortrait(s === 'you' ? 'player' : s, 128);
      img.src = port; m.querySelector('.dialogue').style.setProperty('--npc', info.color);
      nameEl.textContent = info.name; titleEl.textContent = info.title;
      m.querySelector('.dialogue').classList.toggle('you', s === 'you');
    };
    const advance = () => {
      if (waiting) return;
      if (typing) { clearInterval(typing); typing = null; textEl.textContent = full; return; }
      showLine();
    };
    this.dlAdvance = advance;
    m.addEventListener('mousedown', e => { if (!e.target.closest('.dl-choice')) advance(); });
    showLine();
  }

  // =========================================================================
  //  Journal
  // =========================================================================
  openJournal(tab = 0) {
    const g = this.game, st = g.story;
    const m = this.open('journal', `<div class="panel journal"><div class="j-side"><div class="j-logo">Chronicle</div><button class="j-tab" data-t="0">Story</button><button class="j-tab" data-t="1">Guide</button><button class="j-tab" data-t="2">Bestiary</button><button class="j-tab" data-t="3">Controls</button><div class="j-close">Esc to close</div></div><div class="j-page"></div></div>`, 'j-modal');
    audio.play('open', null, 0.5);
    const page = m.querySelector('.j-page');
    const show = (t) => {
      m.querySelectorAll('.j-tab').forEach(b => b.classList.toggle('on', +b.dataset.t === t));
      page.classList.remove('flip'); void page.offsetWidth; page.classList.add('flip');
      if (t === 0) {
        if (!g.storyMode) { page.innerHTML = `<h2>Free Play</h2><p class="lead">You are exploring freely. Start Story Mode from the title screen to follow the Chronicle of the Fading Stars.</p><h3>Prologue</h3>${PROLOGUE.map(p => `<p>${p}</p>`).join('')}`; return; }
        let h = `<h2>The Chronicle of the Fading Stars</h2><p class="lead">${PROLOGUE[0]}</p><div class="j-chapters">`;
        CHAPTERS.forEach((c, i) => {
          const state = st.s.done || i < st.s.chapter ? 'done' : i === st.s.chapter ? 'cur' : 'lock';
          h += `<div class="j-ch ${state}"><div class="j-ch-num">${c.num}</div><div><div class="j-ch-title">${state === 'lock' ? '???' : c.title}</div><div class="j-ch-blurb">${state === 'lock' ? 'A chapter yet unwritten.' : c.blurb}</div>`;
          if (state === 'cur') h += '<ul>' + c.objectives.map((o, k) => `<li class="${st.objDone(k) ? 'done' : ''}">${o.text}${o.n > 1 ? ` (${Math.min(st.s.prog[k], o.n)}/${o.n})` : ''}${o.optional ? ' <em>optional</em>' : ''}</li>`).join('') + '</ul>';
          h += '</div></div>';
        });
        h += '</div>';
        if (st.s.done) h += `<h3>Epilogue</h3>${EPILOGUE.map(p => `<p>${p}</p>`).join('')}`;
        page.innerHTML = h;
      } else if (t === 1) {
        page.innerHTML = `<h2>How to Beat MineCreate</h2><p class="lead">A complete walkthrough, from your first log to the last star.</p>` + GUIDE.map(([h, p], i) => `<div class="j-guide"><div class="j-step">${i + 1}</div><div><h4>${h}</h4><p>${p}</p></div></div>`).join('');
      } else if (t === 2) {
        const groups = [['Overworld', ['bloomhog', 'woolback', 'cluckling', 'mossdeer', 'husk', 'bonearcher', 'gloomspider']], ['Cinderlands', ['wisp', 'crawler', 'brute']], ['Voidreach', ['drifter', 'warden']]];
        const desc = { bloomhog: 'A gentle boar with a garden on its back. Roasts beautifully.', woolback: 'Thick fleece and curling horns. Shear it the hard way for wool.', cluckling: 'Round, loud, and full of feathers.', mossdeer: 'Shy forest wanderers. Flowers bloom in their antlers.', husk: 'Hollowed by the Void. Walks at night, reaching for warmth.', bonearcher: 'Rattling marksmen who keep their distance.', gloomspider: 'Six red eyes and a terrible leap.', wisp: 'Fragments of fallen stars, burning with grief. Drops Wisp Essence.', crawler: 'Armoured beetles of cooling magma.', brute: 'Hulking golems of ash. Slow, but crushing. Carries raw Sunfire.', drifter: 'Silent jellyfish of the void, drawn to living light.', warden: 'Once the guardian of the Seal. Now, the hunger between the stars.' };
        page.innerHTML = `<h2>Bestiary</h2>` + groups.map(([gname, list]) => `<h3>${gname}</h3><div class="j-beasts">` + list.map(t => `<div class="j-beast"><img src="${modelRender(t, 160)}"><div><b>${MOB_TYPES[t].name}</b><span class="j-kind ${MOB_TYPES[t].kind}">${MOB_TYPES[t].kind === 'passive' ? 'Passive' : MOB_TYPES[t].kind === 'boss' ? 'Boss' : 'Hostile'}</span><p>${desc[t]}</p></div></div>`).join('') + '</div>').join('');
      } else {
        const keys = [['W A S D', 'Move'], ['Space', 'Jump / swim up / fly up'], ['Shift', 'Sneak / fly down'], ['Ctrl or double-tap W', 'Sprint'], ['Left Mouse', 'Mine / attack'], ['Right Mouse', 'Place / use / eat / talk'], ['1 – 9, Scroll', 'Select hotbar slot'], ['E', 'Inventory'], ['Q', 'Drop item'], ['J', 'Chronicle Journal'], ['F5', 'Toggle camera'], ['F3', 'Debug info'], ['F1', 'Hide HUD'], ['Esc', 'Pause']];
        page.innerHTML = `<h2>Controls</h2><div class="j-keys">` + keys.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('') + '</div>';
      }
    };
    m.querySelectorAll('.j-tab').forEach(b => b.onclick = () => { audio.play('click', null, 0.4); show(+b.dataset.t); });
    show(tab);
  }

  // =========================================================================
  //  Menus
  // =========================================================================
  menuButton(label, sub, fn, cls = '') {
    const b = el('button', 'mbtn ' + cls, `<span class="mb-label">${label}</span>${sub ? `<span class="mb-sub">${sub}</span>` : ''}`);
    b.addEventListener('mouseenter', () => audio.play('hover', null, 0.4));
    b.addEventListener('click', () => { audio.play('click'); fn(); });
    return b;
  }
  showTitle() {
    this.close(true);
    this.showHud(false);
    const t = this.titleEl = el('div', 'title-screen');
    const save = this.game.hasSave();
    t.innerHTML = `
      <div class="ts-vignette"></div>
      <div class="ts-logo-wrap"><img class="ts-logo" src="${drawLogo()}"><div class="ts-splash">${SPLASHES[Math.floor(Math.random() * SPLASHES.length)]}</div><div class="ts-tag">THE CHRONICLE OF THE FADING STARS</div></div>
      <div class="ts-menu"></div>
      <div class="ts-foot"><span>MineCreate v1.0.0</span><span class="ts-studio"><b>FOYT</b> STUDIOS</span><span>© 2026 Foyt Studios. All rights reserved.</span></div>`;
    this.root.appendChild(t);
    const menu = t.querySelector('.ts-menu');
    const items = [];
    if (save) items.push(this.menuButton('Continue', save.story ? `Story — Chapter ${CHAPTERS[Math.min(CHAPTERS.length - 1, save.storyState?.chapter || 0)].num}` : `Free Play — ${save.mode === 'creative' ? 'Creative' : 'Survival'}`, () => this.game.continueGame(), 'primary'));
    items.push(this.menuButton('Story Mode', 'Begin the Chronicle of the Fading Stars', () => this.newGameDialog(true), save ? '' : 'primary'));
    items.push(this.menuButton('Free Play', 'Survival or Creative sandbox', () => this.newGameDialog(false)));
    const row = el('div', 'ts-row');
    row.appendChild(this.menuButton('Settings', '', () => this.openSettings(), 'small'));
    row.appendChild(this.menuButton('Credits', '', () => this.showCredits(false), 'small'));
    items.push(row);
    items.forEach((b, i) => { b.style.animationDelay = (0.5 + i * 0.09) + 's'; menu.appendChild(b); });
  }
  hideTitle() { if (this.titleEl) { const t = this.titleEl; t.classList.add('out'); setTimeout(() => t.remove(), 800); this.titleEl = null; } }
  newGameDialog(story) {
    const hasSave = this.game.hasSave();
    const m = this.open('newgame', `<div class="panel newgame"><div class="panel-title">${story ? 'New Chronicle' : 'New World'}</div>
      ${story ? '<p class="ng-lead">Wake on the shores of Hearthstead, learn the old crafts from its people, and journey through three realms to return the stars to the sky.</p>' : ''}
      ${!story ? `<label>World Seed</label><input class="ng-seed" placeholder="Leave blank for random">
      <label>Game Mode</label><div class="seg ng-mode"><button class="on" data-v="survival">Survival</button><button data-v="creative">Creative</button></div>` : ''}
      <label>Difficulty</label><div class="seg ng-diff"><button data-v="0">Peaceful</button><button class="on" data-v="1">Normal</button><button data-v="2">Hard</button></div>
      ${hasSave ? '<div class="ng-warn">Starting a new game will replace your current save.</div>' : ''}
      <div class="ng-btns"><button class="mbtn small ng-cancel"><span class="mb-label">Back</span></button><button class="mbtn primary small ng-go"><span class="mb-label">${story ? 'Begin' : 'Create World'}</span></button></div></div>`, 'ng-modal');
    m.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.onclick = () => { seg.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); audio.play('click', null, 0.4); }));
    m.querySelector('.ng-cancel').onclick = () => { audio.play('click'); this.close(true); };
    const seedIn = m.querySelector('.ng-seed'); if (seedIn) seedIn.addEventListener('keydown', e => e.stopPropagation());
    m.querySelector('.ng-go').onclick = () => {
      audio.play('click');
      const diff = +m.querySelector('.ng-diff .on').dataset.v;
      const mode = story ? 'survival' : m.querySelector('.ng-mode .on').dataset.v;
      let seed = seedIn && seedIn.value.trim() ? (isNaN(+seedIn.value) ? strHash(seedIn.value) : +seedIn.value) : Math.floor(Math.random() * 1e9);
      this.close(true);
      this.game.newGame({ story, mode, difficulty: diff, seed });
    };
  }
  openPause() {
    const g = this.game;
    const m = this.open('pause', `<div class="pause"><div class="p-title">Paused</div><div class="p-sub">${DIM_NAMES[g.world.dim]} · Day ${g.save.day}</div><div class="p-menu"></div></div>`, 'pause-modal');
    const menu = m.querySelector('.p-menu');
    [this.menuButton('Resume', '', () => { this.close(); g.input.lock(); }, 'primary'),
      this.menuButton('Chronicle Journal', '', () => this.openJournal()),
      this.menuButton('Settings', '', () => this.openSettings(true)),
      this.menuButton('Save & Quit to Title', '', () => { g.saveGame(); this.close(true); g.toTitle(); })].forEach((b, i) => { b.style.animationDelay = i * 0.05 + 's'; menu.appendChild(b); });
    // clicking anywhere outside the menu also resumes
    m.addEventListener('mousedown', e => { if (!e.target.closest('.mbtn')) { e.preventDefault(); this.close(); g.input.lock(); } });
  }
  openSettings(fromPause) {
    const g = this.game, s = g.settings;
    const m = this.open('settings', `<div class="panel settings"><div class="panel-title">Settings</div><div class="set-grid"></div><div class="ng-btns"><button class="mbtn primary small set-done"><span class="mb-label">Done</span></button></div></div>`, 'set-modal');
    const grid = m.querySelector('.set-grid');
    const slider = (label, key, min, max, step, fmt) => {
      const row = el('div', 'set-row', `<label>${label}<b></b></label><input type="range" min="${min}" max="${max}" step="${step}" value="${s[key]}">`);
      const b = row.querySelector('b'), inp = row.querySelector('input');
      const upd = () => { b.textContent = fmt ? fmt(+inp.value) : inp.value; };
      inp.oninput = () => { s[key] = +inp.value; upd(); g.applySettings(); };
      upd(); grid.appendChild(row);
    };
    const toggle = (label, key) => {
      const row = el('div', 'set-row toggle', `<label>${label}</label><button class="tg ${s[key] ? 'on' : ''}"><i></i></button>`);
      row.querySelector('button').onclick = (e) => { s[key] = !s[key]; e.currentTarget.classList.toggle('on', s[key]); audio.play('click', null, 0.4); g.applySettings(); };
      grid.appendChild(row);
    };
    slider('Render Distance', 'renderDist', 3, 14, 1, v => v + ' chunks');
    slider('Field of View', 'fov', 60, 110, 1, v => v + '°');
    slider('Mouse Sensitivity', 'sens', 0.2, 3, 0.05, v => Math.round(v * 100) + '%');
    slider('Master Volume', 'master', 0, 1, 0.01, v => Math.round(v * 100) + '%');
    slider('Music', 'music', 0, 1, 0.01, v => Math.round(v * 100) + '%');
    slider('Sound Effects', 'sfx', 0, 1, 0.01, v => Math.round(v * 100) + '%');
    toggle('Bloom & Glow', 'bloom'); toggle('Clouds', 'clouds'); toggle('View Bobbing', 'bobbing'); toggle('Show FPS', 'fps'); toggle('Smooth Animations', 'smooth'); toggle('Creature Spawning', 'mobs');
    m.querySelector('.set-done').onclick = () => { audio.play('click'); g.saveSettings(); this.close(true); if (fromPause) this.openPause(); };
  }
  showDeath(cause) {
    const g = this.game;
    const m = this.open('death', `<div class="death"><div class="d-title">You Have Fallen</div><div class="d-sub">${cause || ''}</div><div class="d-note">${g.keepInventory ? 'Your belongings remain with you.' : 'Your belongings lie where you fell.'}</div><div class="d-menu"></div></div>`, 'death-modal');
    const menu = m.querySelector('.d-menu');
    menu.appendChild(this.menuButton('Respawn', '', () => { this.close(true); g.respawn(); }, 'primary'));
    menu.appendChild(this.menuButton('Title Screen', '', () => { this.close(true); g.saveGame(); g.toTitle(); }));
  }
  showCredits(fromGame, onDone) {
    audio.setMusic('credits');
    const m = this.open('credits', `<div class="credits"><div class="cr-scroll">
      <img class="cr-logo" src="${drawLogo()}">
      <div class="cr-tag">The Chronicle of the Fading Stars</div>
      ${fromGame ? `<div class="cr-thanks">Thank you for returning the stars.</div>` : ''}
      <div class="cr-sec">A <b>FOYT STUDIOS</b> Production</div>
      <div class="cr-sec"><h4>Game Direction</h4><p>Foyt Studios</p></div>
      <div class="cr-sec"><h4>Engine & Rendering</h4><p>Foyt Studios Voxel Engine</p><p>Smooth lighting · Bloom · Procedural skies</p></div>
      <div class="cr-sec"><h4>World Design</h4><p>The Overworld · The Cinderlands · The Voidreach</p></div>
      <div class="cr-sec"><h4>Characters</h4><p>Elder Maren — Keeper of the Hearthfire</p><p>Bram Ironhand — Smith of Hearthstead</p><p>Wren Farsight — Scout & Cartographer</p><p>Ashka — The Ember-Exile</p><p>Aurelian — The First Rift-walker</p><p>The Voidwarden — Warden of the Seal</p></div>
      <div class="cr-sec"><h4>Creatures</h4><p>Bloomhog · Woolback · Cluckling · Mossdeer</p><p>Husk · Bone Archer · Gloomspider</p><p>Blazing Wisp · Magma Crawler · Ashen Brute · Void Drifter</p></div>
      <div class="cr-sec"><h4>Art</h4><p>Every texture hand-painted in code, pixel by pixel</p></div>
      <div class="cr-sec"><h4>Music & Sound</h4><p>Generative score and synthesised sound design</p></div>
      <div class="cr-sec"><h4>Typography</h4><p>Outfit & Pixelify Sans (SIL Open Font License)</p></div>
      <div class="cr-sec"><h4>Built With</h4><p>three.js (MIT License)</p></div>
      <div class="cr-sec cr-end"><p>MineCreate</p><p>© 2026 Foyt Studios</p></div>
      <div class="cr-sec cr-final">And the stars remembered your name.</div>
    </div><div class="cr-skip">Click or press Esc to ${fromGame ? 'continue' : 'close'}</div></div>`, 'credits-modal');
    const end = () => { if (this.modal !== 'credits') return; this.close(true); audio.setMusic(this.game.state === 'play' ? this.game.musicMood() : 'title'); if (onDone) onDone(); };
    m.addEventListener('click', end);
    this.creditsEnd = end;
    const sc = m.querySelector('.cr-scroll');
    sc.addEventListener('animationend', end);
  }

  // =========================================================================
  //  Cinematic narration & loading
  // =========================================================================
  cinematic(lines, onDone, opts = {}) {
    const c = el('div', 'cinematic');
    c.innerHTML = `<div class="lb top"></div><div class="lb bot"></div><div class="cin-text"></div>${opts.title ? `<div class="cin-title">${opts.title}</div>` : ''}<div class="cin-skip">Press <kbd>Space</kbd> to skip</div>`;
    this.root.appendChild(c);
    requestAnimationFrame(() => c.classList.add('in'));
    const txt = c.querySelector('.cin-text');
    let i = 0, timer = null, finished = false;
    const finish = () => {
      if (finished) return; finished = true; clearTimeout(timer);
      c.classList.remove('in'); c.classList.add('out');
      setTimeout(() => c.remove(), 1200);
      this.cinSkip = null;
      if (onDone) onDone();
    };
    const next = () => {
      if (i >= lines.length) { finish(); return; }
      const line = lines[i++];
      txt.classList.remove('show');
      setTimeout(() => {
        txt.innerHTML = [...line].map((ch, k) => `<span style="animation-delay:${k * 0.012}s">${ch === ' ' ? ' ' : ch}</span>`).join('');
        txt.classList.add('show');
      }, 500);
      timer = setTimeout(next, 1400 + line.length * 55);
    };
    this.cinSkip = finish;
    setTimeout(next, opts.delay ?? 900);
  }
  showLoading(dim, msg) {
    if (!this.loadEl) {
      this.loadEl = el('div', 'loading');
      this.loadEl.innerHTML = `<div class="ld-bg"></div><div class="ld-center"><div class="ld-cube"><i></i><i></i><i></i></div><div class="ld-title"></div><div class="ld-msg"></div><div class="ld-bar"><i></i></div><div class="ld-tip"></div></div>`;
      this.root.appendChild(this.loadEl);
    }
    this.loadEl.className = 'loading show dim' + dim;
    this.loadEl.querySelector('.ld-title').textContent = DIM_NAMES[dim];
    this.loadEl.querySelector('.ld-msg').textContent = msg || 'Generating terrain…';
    this.loadEl.querySelector('.ld-tip').textContent = 'Tip: ' + TIPS[Math.floor(Math.random() * TIPS.length)];
    this.loadProgress(0);
  }
  loadProgress(f) { if (this.loadEl) this.loadEl.querySelector('.ld-bar i').style.width = Math.round(f * 100) + '%'; }
  hideLoading() { if (this.loadEl) { this.loadEl.classList.remove('show'); } }
}
