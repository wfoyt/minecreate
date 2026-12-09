// ============================================================================
//  15_game.js — main controller: states, streaming, travel, saving, loop
// ============================================================================

const SMELT_TIME = 10;
const DAY_LENGTH = 720; // seconds per full day
const SAVE_KEY = 'minecreate.save.v1';
const SETTINGS_KEY = 'minecreate.settings.v1';

class Input {
  constructor(game, canvas) {
    this.game = game; this.canvas = canvas;
    this.keys = {}; this.mouse = [false, false, false]; this.mouseClicked = [false, false, false];
    this.locked = false; this.lastTap = {}; this.sprintTap = false;
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.keys = {}; this.mouse = [false, false, false]; if (game.state === 'play' && !game.ui.modal && !game.player.dead && !game.travelling && !this.suppressPause) game.ui.openPause(); }
      this.suppressPause = false;
    });
    // re-capture the mouse on any click while playing (document-level so no overlay can swallow it)
    document.addEventListener('mousedown', e => {
      if (game.state === 'play' && !this.locked && !game.ui.modal && !game.player?.dead && !game.travelling) { audio.init(); this.lock(); }
    }, true);
    canvas.addEventListener('mousedown', e => {
      audio.init();
      if (!this.locked) return;
      this.mouse[e.button] = true; this.mouseClicked[e.button] = true;
    });
    document.addEventListener('mouseup', e => { this.mouse[e.button] = false; });
    document.addEventListener('mousemove', e => {
      if (!this.locked || game.state !== 'play') return;
      const s = 0.0022 * game.settings.sens, p = game.player;
      p.yaw -= e.movementX * s; p.pitch = clamp(p.pitch - e.movementY * s, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
    });
    document.addEventListener('wheel', e => {
      if (!this.locked || game.state !== 'play') return;
      const inv = game.player.inventory; inv.sel = (inv.sel + (e.deltaY > 0 ? 1 : -1) + 9) % 9; inv.changed();
    }, { passive: true });
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('keydown', e => this.keyDown(e));
    document.addEventListener('keyup', e => { this.keys[e.code] = false; if (e.code === 'KeyW') this.sprintTap = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouse = [false, false, false]; });
  }
  lock() { if (this.game.state !== 'play') return; try { const r = this.canvas.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => this.canvas.requestPointerLock()); } catch (e) { this.canvas.requestPointerLock(); } }
  unlock() { if (document.pointerLockElement) { this.suppressPause = true; document.exitPointerLock(); } }
  keyDown(e) {
    const g = this.game, ui = g.ui;
    audio.init();
    if (['F1', 'F3', 'F5', 'Tab'].includes(e.code)) e.preventDefault();
    if (g.state === 'intro') { g.skipIntro(); return; }
    if (ui.cinSkip && (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) { ui.cinSkip(); return; }
    if (g.state !== 'play') { if (e.code === 'Escape' && ui.modal) { if (ui.modal === 'credits' && ui.creditsEnd) ui.creditsEnd(); else ui.close(true); } return; }
    // modal keys
    if (ui.modal) {
      if (ui.modal === 'dialogue') { if (['Space', 'Enter', 'KeyE'].includes(e.code)) ui.dlAdvance(); if (/Digit[1-4]/.test(e.code) && ui.dlChoice) ui.dlChoice(+e.code.slice(5) - 1); return; }
      if (ui.modal === 'credits') { if (e.code === 'Escape') ui.creditsEnd(); return; }
      if (e.code === 'Escape' || (e.code === 'KeyE' && ui.modal === 'inv') || (e.code === 'KeyJ' && ui.modal === 'journal')) { if (ui.modal === 'death') return; const wasPause = ui.modal === 'pause'; ui.close(); if (wasPause && ui.modal == null) this.lock(); return; }
      return;
    }
    if (!this.locked && e.code !== 'KeyE' && e.code !== 'KeyJ') return;
    this.keys[e.code] = true;
    const p = g.player, inv = p.inventory;
    if (/Digit[1-9]/.test(e.code)) { inv.sel = +e.code.slice(5) - 1; inv.changed(); }
    const now = performance.now();
    if (e.code === 'KeyW' && !e.repeat) { if (now - (this.lastTap.w || 0) < 280) this.sprintTap = true; this.lastTap.w = now; }
    if (e.code === 'Space' && !e.repeat && p.mode === 'creative') { if (now - (this.lastTap.sp || 0) < 280) { p.flying = !p.flying; p.vy = 0; } this.lastTap.sp = now; }
    if (e.code === 'KeyE') ui.openInventory('player');
    if (e.code === 'KeyJ') ui.openJournal();
    if (e.code === 'KeyQ') g.dropHeld(e.ctrlKey);
    if (e.code === 'F5') p.thirdPerson = (p.thirdPerson + 1) % 3;
    if (e.code === 'F3') { g.debug = !g.debug; ui.debugEl.classList.toggle('hidden', !g.debug); }
    if (e.code === 'F1') { g.hideHud = !g.hideHud; ui.hud.classList.toggle('hud-off', g.hideHud); }
  }
  endFrame() { this.mouseClicked = [false, false, false]; }
}

// ---------------------------------------------------------------------------
class Game {
  constructor() {
    window.GAME = this;
    window.MC = { TEXTURE_PIXELS, TEXTURE_NAMES, B, BLOCKS, ITEMS, I, CHAPTERS, MOB_TYPES };
    this.canvas = $('#game');
    this.loadSettings();
    buildTextures(); buildFaceTable();
    this.R = new Renderer(this.canvas);
    this.R.matDrop = this.R.makeTerrainMat({ alphaTest: 0.35, double: true });
    this.R.matDrop.uniforms = Object.assign({}, this.R.matDrop.uniforms, { uSkyColor: { value: new THREE.Color(1, 1, 1) }, uDay: { value: 1 } });
    this.input = new Input(this, this.canvas);
    this.ui = new UI(this);
    this.particles = new Particles(this.R, null);
    this.entities = new EntityManager(this);
    this.state = 'boot'; this.time = 0; this.env = { day: 1 };
    this.shakeAmt = 0; this.damageFlash = 0; this.fade = 0;
    this.applySettings();
    this.setupBus();
    this.last = performance.now();
    this.fpsT = 0; this.frames = 0; this.fps = 60;
    this.fpsEl = el('div', 'fps hidden'); document.body.appendChild(this.fpsEl);
    requestAnimationFrame(t => this.frame(t));
    this.startIntro();
  }

  // ---------------- settings ----------------
  loadSettings() {
    const def = { renderDist: 8, fov: 75, sens: 1, master: 0.8, music: 0.45, sfx: 0.8, bloom: true, clouds: true, bobbing: true, fps: false, smooth: true, mobs: true };
    try { this.settings = Object.assign(def, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { this.settings = def; }
  }
  saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { } }
  applySettings() {
    const s = this.settings;
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    if (this.fpsEl) this.fpsEl.classList.toggle('hidden', !s.fps);
    document.body.classList.toggle('no-anim', !s.smooth);
  }

  setupBus() {
    Bus.on('popItem', (x, y, z, id) => { const d = BLOCKS[id].drops; if (d >= 0) this.entities.dropItem(d, 1, x + 0.5, y + 0.3, z + 0.5); });
    Bus.on('sizzle', (x, y, z) => { audio.play('sizzle', [x, y, z]); this.particles.smoke(x + 0.5, y + 1, z + 0.5, 6, 0.6); });
    Bus.on('pickup', () => this.ui.updateHotbar());
    Bus.on('crafted', () => audio.play('pop', null, 0.6));
    Bus.on('mobKilled', (type, mob) => this.onMobKilled(type, mob));
  }

  // ---------------- intro (Foyt Studios) ----------------
  startIntro() {
    this.state = 'intro';
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
    cam.position.set(0, 0, 24);
    // cube texture: bevelled gold
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 16, 16); gr.addColorStop(0, '#fff1b8'); gr.addColorStop(0.5, '#f0b432'); gr.addColorStop(1, '#a8640c');
    x.fillStyle = gr; x.fillRect(0, 0, 16, 16); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(0, 0, 16, 1); x.fillRect(0, 0, 1, 16); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 15, 16, 1); x.fillRect(15, 0, 1, 16);
    const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
    const c2 = document.createElement('canvas'); c2.width = 16; c2.height = 16; const x2 = c2.getContext('2d');
    const gr2 = x2.createLinearGradient(0, 0, 16, 16); gr2.addColorStop(0, '#d8fff8'); gr2.addColorStop(0.5, '#4fd8cc'); gr2.addColorStop(1, '#1a6a78');
    x2.fillStyle = gr2; x2.fillRect(0, 0, 16, 16); x2.fillStyle = 'rgba(255,255,255,0.5)'; x2.fillRect(0, 0, 16, 1); x2.fillRect(0, 0, 1, 16); x2.fillStyle = 'rgba(0,0,0,0.35)'; x2.fillRect(0, 15, 16, 1); x2.fillRect(15, 0, 16, 1);
    const tex2 = new THREE.CanvasTexture(c2); tex2.magFilter = THREE.NearestFilter;
    const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const F = ['11111', '10000', '10000', '11110', '10000', '10000', '10000'];
    const cubes = [];
    const rng = makeRng(77);
    const add = (tx, ty, tz, teal) => {
      const m = this.R.makeEntityMat(teal ? tex2 : tex);
      const mesh = new THREE.Mesh(geo, m);
      const a = rng() * Math.PI * 2, r = 30 + rng() * 25;
      cubes.push({ mesh, from: new THREE.Vector3(Math.cos(a) * r, (rng() - 0.5) * 40, Math.sin(a) * r - 10), to: new THREE.Vector3(tx, ty, tz), rot: new THREE.Vector3(rng() * 8, rng() * 8, rng() * 8), delay: 0.1 + rng() * 0.9, teal });
      scene.add(mesh);
    };
    for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (F[r][q] === '1') add(q - 2, 3 - r, 0, false);
    // frame ring of teal cubes
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; add(Math.cos(a) * 5.0, Math.sin(a) * 5.0, -0.5, true); }
    this.intro = { scene, cam, cubes, t: 0 };
    const ov = this.introEl = el('div', 'intro');
    ov.innerHTML = `<div class="in-studio">${[...'FOYT STUDIOS'].map((ch, i) => `<span style="animation-delay:${2.2 + i * 0.06}s">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('')}</div><div class="in-presents">presents</div><div class="in-hint">Click or press any key to skip</div>`;
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', () => { audio.init(); this.skipIntro(); });
    this.introStarted = false;
  }
  updateIntro(dt) {
    const I_ = this.intro; I_.t += dt;
    const t = I_.t;
    if (!this.introStarted && t > 0.2) { this.introStarted = true; audio.init(); setTimeout(() => audio.play('chapter', null, 0.8), 600); }
    for (const c of I_.cubes) {
      const k = clamp((t - c.delay) / 1.6, 0, 1), e = easeOutBack(k);
      c.mesh.position.lerpVectors(c.from, c.to, e);
      c.mesh.rotation.set(c.rot.x * (1 - easeOutCubic(k)), c.rot.y * (1 - easeOutCubic(k)), c.rot.z * (1 - easeOutCubic(k)));
      const sweep = Math.exp(-Math.pow((c.to.x + c.to.y * 0.5) - (t - 2.4) * 9, 2) * 0.15);
      c.mesh.material.uniforms.uEmissive.value.setRGB(sweep * 1.2, sweep * 1.0, sweep * 0.6);
      if (c.teal) { const a = Math.atan2(c.to.y, c.to.x) + dt * 0.35; const r = 5.0; c.to.set(Math.cos(a) * r, Math.sin(a) * r, -0.5); }
    }
    I_.cam.position.set(Math.sin(t * 0.25) * 2.5, Math.cos(t * 0.3) * 0.8, 24 - easeOutCubic(Math.min(1, t / 5)) * 4);
    I_.cam.lookAt(0, -1.9, 0);
    I_.cam.aspect = innerWidth / innerHeight; I_.cam.updateProjectionMatrix();
    this.R.finalUniforms.uFade.value = t < 0.6 ? 1 - t / 0.6 : t > 5.6 ? clamp((t - 5.6) / 0.8, 0, 1) : 0;
    if (t > 6.5) this.endIntro();
  }
  skipIntro() { if (this.state === 'intro' && this.intro.t > 0.3) this.endIntro(); }
  endIntro() {
    if (this.state !== 'intro') return;
    this.introEl.classList.add('out'); setTimeout(() => this.introEl.remove(), 900);
    for (const c of this.intro.cubes) { c.mesh.geometry.dispose(); }
    this.intro = null;
    this.toTitle();
  }

  // ---------------- title ----------------
  toTitle() {
    this.state = 'title';
    if (this.story) this.story.dispose();
    this.storyMode = false; this.story = null;
    this.ui.showHud(false);
    this.disposeWorld();
    this.entities.clear();
    if (this.player) { this.R.vmScene.remove(this.player.vm); this.R.scene.remove(this.player.body.root); this.player = null; }
    this.save = newSaveData(1337, 'survival', false);
    this.world = new World(DIM_OVERWORLD, 20261209, this.save);
    this.particles.setWorld(this.world);
    const sp = this.world.gen.findSpawn();
    this.titleCenter = [sp[0], sp[1], sp[2]];
    this.titleT = 0;
    this.save.time = 0.12;
    this.ui.showTitle();
    audio.setMusic('title');
    this.R.finalUniforms.uFade.value = 1; this.fadeTo(0, 1.5);
  }
  hasSave() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

  // ---------------- game start ----------------
  newGame(opts) {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
    this.save = newSaveData(opts.seed, opts.mode, opts.story);
    this.save.difficulty = opts.difficulty;
    this.save.storyState = null;
    this.save.portals = {}; this.save.boss = { crystals: [false, false, false, false], defeated: false };
    this.startGame(true);
  }
  continueGame() {
    const s = this.hasSave(); if (!s) return;
    this.save = s;
    this.save.portals = this.save.portals || {}; this.save.boss = this.save.boss || { crystals: [false, false, false, false], defeated: false };
    this.startGame(false);
  }
  startGame(fresh) {
    this.ui.hideTitle();
    this.storyMode = !!this.save.story;
    this.difficulty = this.save.difficulty ?? 1;
    this.keepInventory = this.storyMode || this.save.mode === 'creative';
    this.disposeWorld(); this.entities.clear();
    this.player = new Player(this);
    this.player.mode = this.save.mode;
    this.player.inventory.onChange = () => this.ui.updateHotbar();
    if (this.story) this.story.dispose();
    this.story = this.storyMode ? new Story(this, this.save.storyState) : null;
    const dim = fresh ? DIM_OVERWORLD : (this.save.player?.dim ?? DIM_OVERWORLD);
    this.loadDimension(dim, () => {
      const p = this.player;
      if (fresh) {
        const sp = this.storyMode ? this.story.village.spawn : this.world.gen.findSpawn();
        this.save.spawn = [sp[0], sp[1], sp[2]];
        p.x = sp[0]; p.y = sp[1] + 0.2; p.z = sp[2]; p.yaw = Math.PI;
        if (this.save.mode === 'creative') { for (const id of [B.grass, B.oak_planks, B.stone_bricks, B.glass, B.torch, B.glow_lamp, B.oak_log, B.bricks, B.wool_red]) p.inventory.add(id, 64); }
        else if (this.storyMode) { p.inventory.add(I.apple, 3); }
      } else {
        const sp = this.save.player;
        Object.assign(p, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, pitch: sp.pitch, health: sp.health, hunger: sp.hunger, sat: sp.sat });
        p.inventory.load(sp.inv);
      }
      this.ui.updateHud(); this.ui.updateHotbar(); this.ui.updateObjectives();
      if (fresh && this.storyMode) this.playPrologue();
      else this.beginPlay();
    });
  }
  playPrologue() {
    this.state = 'cinematic';
    this.cinT = 0;
    this.ui.hideLoading();
    this.R.finalUniforms.uFade.value = 1; this.fadeTo(0, 2.5);
    audio.setMusic('title');
    this.ui.cinematic(PROLOGUE, () => {
      this.beginPlay();
      setTimeout(() => this.ui.chapterCard(this.story.ch), 800);
    }, { delay: 1400 });
  }
  beginPlay() {
    this.state = 'play';
    this.ui.showHud(!this.hideHud);
    this.ui.hideLoading();
    this.fadeTo(0, 1.0);
    audio.setMusic(this.musicMood());
    if (this.storyMode) this.story.s.started = true;
    this.input.lock();
    this.autoSaveT = 0;
  }
  musicMood() { if (!this.world) return 'title'; if (this.entities.list.some(e => e.type === 'warden' && !e.dead) && this.world.dim === DIM_VOID) return 'boss'; return this.world.dim === DIM_CINDER ? 'cinder' : this.world.dim === DIM_VOID ? 'void' : this.env.day < 0.35 ? 'night' : 'overworld'; }

  // ---------------- world management ----------------
  disposeWorld() {
    if (!this.world) return;
    for (const ch of this.world.chunks.values()) this.disposeChunkMeshes(ch);
    this.world = null;
  }
  disposeChunkMeshes(ch) { if (ch.meshes) { for (const m of ch.meshes) { if (m) { this.R.scene.remove(m); m.geometry.dispose(); } } ch.meshes = null; } }

  loadDimension(dim, onReady) {
    this.state = 'loading';
    this.ui.showLoading(dim);
    this.disposeWorld(); this.entities.clear();
    this.world = new World(dim, this.save.seed, this.save);
    this.particles.setWorld(this.world);
    this.world.onBlockChange = (x, y, z, o, n) => this.onBlockChange(x, y, z, o, n);
    // story village structures
    if (dim === DIM_OVERWORLD && this.storyMode) {
      const sp = this.world.gen.findSpawn();
      this.story.village = buildVillage(this.world.gen, Math.floor(sp[0]), Math.floor(sp[2]));
      const V = this.story.village;
      this.world.structures = V.byChunk;
      for (const c of V.containers) { const k = DIM_OVERWORLD + ':' + c.join(','); if (!this.save.containers[k]) this.save.containers[k] = { type: 'chest', loot: 'village', items: null }; }
    }
    // arrival location
    let target;
    if (dim === DIM_CINDER) target = this.save.portals.cinder || [0.5, 60, 0.5];
    else if (dim === DIM_VOID) target = [0.5, VOID_SURF + 1, 40.5];
    else if (this.save.player && this.save.player.dim === DIM_OVERWORLD && !this.pendingArrival) target = [this.save.player.x, this.save.player.y, this.save.player.z];
    else target = this.pendingArrival || this.save.spawn || this.world.gen.findSpawn();
    if (this.pendingArrival && dim === DIM_OVERWORLD) target = this.pendingArrival;
    this.loadTarget = target;
    this.loadReady = onReady;
    this.loadRadius = 3;
  }
  // called each frame in 'loading' state
  processLoading() {
    const t = this.loadTarget, pcx = Math.floor(t[0]) >> 4, pcz = Math.floor(t[2]) >> 4;
    const R = this.loadRadius;
    const start = performance.now();
    let total = 0, done = 0;
    for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
      total++;
      const k = chunkKey(pcx + dx, pcz + dz);
      if (this.world.chunks.has(k)) { done++; continue; }
      if (performance.now() - start < 40) { this.genChunk(pcx + dx, pcz + dz); done++; }
    }
    let meshTotal = 0, meshDone = 0;
    if (done === total) {
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        meshTotal++;
        const ch = this.world.getChunk(pcx + dx, pcz + dz);
        if (!ch.dirty) { meshDone++; continue; }
        if (performance.now() - start < 40) { this.meshChunk(ch); meshDone++; }
      }
    }
    this.ui.loadProgress((done / total) * 0.6 + (meshTotal ? meshDone / meshTotal : 0) * 0.4);
    if (done === total && meshDone === meshTotal) {
      this.finishArrival();
      const cb = this.loadReady; this.loadReady = null;
      if (cb) cb();
    }
  }
  genChunk(cx, cz) {
    const w = this.world;
    const ch = w.generateChunk(cx, cz);
    if (w.structures) { const list = w.structures.get(ch.key); if (list) { const mods = w.modsFor(ch.key) || {}; for (let i = 0; i < list.length; i += 4) { const li = (list[i] & 15) | ((list[i + 2] & 15) << 4) | (list[i + 1] << 8); if (mods[li] === undefined && list[i + 1] >= 0 && list[i + 1] < HEIGHT) ch.blocks[li] = list[i + 3]; } let my = 0; for (let i = CHUNK_VOL - 1; i >= 0; i--) if (ch.blocks[i]) { my = i >> 8; break; } ch.maxY = Math.min(HEIGHT - 1, my + 1); } }
    w.lightChunk(ch);
    return ch;
  }
  meshChunk(ch) {
    const geos = buildChunkMesh(this.world, ch);
    this.disposeChunkMeshes(ch);
    const mats = [this.R.matOpaque, this.R.matCutout, this.R.matTrans];
    ch.meshes = [geos.opaque, geos.cutout, geos.trans].map((g, i) => {
      if (!g) return null;
      const m = new THREE.Mesh(g, mats[i]);
      m.position.set(ch.cx * 16, 0, ch.cz * 16);
      m.matrixAutoUpdate = false; m.updateMatrix();
      if (i === 2) m.renderOrder = 2;
      this.R.scene.add(m);
      return m;
    });
    ch.dirty = false;
    if (!ch.meshedOnce) { ch.meshedOnce = true; ch.fadeIn = 0; }
  }
  neighborsReady(ch) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.world.getChunk(ch.cx + dx, ch.cz + dz); if (!n || !n.lit) return false; }
    return true;
  }
  streamChunks(cx, cz, budget = 6) {
    const w = this.world, R = this.state === 'title' ? 6 : this.settings.renderDist;
    const start = performance.now();
    if (!this._offsets || this._offR !== R) {
      this._offR = R; this._offsets = [];
      for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) if (dx * dx + dz * dz <= (R + 1.5) * (R + 1.5)) this._offsets.push([dx, dz, dx * dx + dz * dz]);
      this._offsets.sort((a, b) => a[2] - b[2]);
    }
    // generate
    for (const [dx, dz] of this._offsets) {
      if (performance.now() - start > budget) break;
      if (!w.chunks.has(chunkKey(cx + dx, cz + dz))) this.genChunk(cx + dx, cz + dz);
    }
    // mesh (prioritise nearest dirty chunks)
    let meshed = 0;
    for (const [dx, dz, d2] of this._offsets) {
      if (d2 > R * R + 1) continue;
      if (performance.now() - start > budget * 1.6 && meshed > 0) break;
      const ch = w.getChunk(cx + dx, cz + dz);
      if (ch && ch.dirty && this.neighborsReady(ch)) { this.meshChunk(ch); meshed++; }
    }
    // unload far chunks
    if ((this._unloadT = (this._unloadT || 0) + 1) % 60 === 0) {
      for (const [k, ch] of w.chunks) {
        const d = Math.max(Math.abs(ch.cx - cx), Math.abs(ch.cz - cz));
        if (d > R + 3) { this.disposeChunkMeshes(ch); w.chunks.delete(k); }
      }
    }
    // hide meshes outside of render distance circle
  }

  // ---------------- arrival & structures ----------------
  finishArrival() {
    const w = this.world, p = this.player, t = this.loadTarget;
    if (!p) return;
    if (w.dim === DIM_CINDER) {
      let pos = this.save.portals.cinder;
      if (!pos) {
        // carve an arrival chamber with a return rift
        const x = 0, z = 0; let y = 48;
        for (let yy = 40; yy < 75; yy++) if (B_SOLID[w.getBlock(x, yy - 1, z)] && !B_SOLID[w.getBlock(x, yy, z)] && !B_SOLID[w.getBlock(x, yy + 1, z)] && !B_SOLID[w.getBlock(x, yy + 2, z)]) { y = yy; break; }
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
          w.setBlock(x + dx, y - 1, z + dz, B.cinder_bricks);
          for (let dy = 0; dy < 5; dy++) if (w.getBlock(x + dx, y + dy, z + dz) !== B.bedrock) w.setBlock(x + dx, y + dy, z + dz, 0);
        }
        this.buildPortal(x - 1, y, z - 3, 'x', B.ember_portal, B.obsidian, true);
        pos = this.save.portals.cinder = [x + 0.5, y, z + 0.5];
      }
      p.x = pos[0]; p.y = pos[1] + 0.1; p.z = pos[2];
      this.entities.spawnNpc('ashka', pos[0] + 3, pos[1], pos[2] + 2, [pos[0] + 3, pos[1], pos[2] + 2]);
    } else if (w.dim === DIM_VOID) {
      p.x = 0.5; p.y = VOID_SURF + 1.1; p.z = 40.5; p.yaw = 0;
      if (w.getBlock(0, VOID_SURF + 1, 44) !== B.home_portal && w.getBlock(-1, VOID_SURF + 1, 44) !== B.home_portal) this.buildPortal(-1, VOID_SURF + 1, 44, 'x', B.home_portal, B.void_bricks, true);
      if (this.storyMode) this.entities.spawnNpc('aurelian', 3.5, VOID_SURF + 1, 37.5, [3.5, VOID_SURF + 1, 37.5]);
      this.setupBoss();
    } else {
      p.x = t[0]; p.y = t[1] + 0.1; p.z = t[2];
      // ensure not inside blocks
      let guard = 0;
      while (aabbHitsWorld(w, p.x - p.hw, p.y, p.z - p.hw, p.x + p.hw, p.y + p.h, p.z + p.hw) && guard++ < 60) p.y += 1;
      if (this.storyMode && this.story.village) {
        const V = this.story.village;
        for (const id of ['maren', 'bram', 'wren']) this.entities.spawnNpc(id, V.npcs[id][0], V.npcs[id][1], V.npcs[id][2]);
      }
    }
    p.vx = p.vy = p.vz = 0; p.fallStart = null;
    this.pendingArrival = null;
  }
  buildPortal(x, y, z, axis, portalId, frameId, force) {
    // interior 2 wide x 3 tall starting at (x,y,z); frame around
    const w = this.world;
    const ax = axis === 'x' ? [1, 0] : [0, 1];
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 3; j++) {
      const bx = x + ax[0] * i, bz = z + ax[1] * i, by = y + j;
      const frame = i === -1 || i === 2 || j === -1 || j === 3;
      const cur = w.getBlock(bx, by, bz);
      if (cur === B.bedrock && !force) continue;
      if (frame) { if (!(j === -1 && (cur === B.ember_rift_stone || cur === B.void_rift_stone))) w.setBlock(bx, by, bz, frameId); }
      else w.setBlock(bx, by, bz, portalId);
    }
    // clear space in front/behind
    for (let i = 0; i <= 1; i++) for (let j = 0; j <= 2; j++) for (const s of [-1, 1]) {
      const bx = x + ax[0] * i + (axis === 'x' ? 0 : s), bz = z + ax[1] * i + (axis === 'x' ? s : 0);
      const cur = w.getBlock(bx, y + j, bz);
      if (cur && cur !== B.bedrock && B_SOLID[cur] && force) w.setBlock(bx, y + j, bz, 0);
    }
  }
  activateRift(hit, kind) {
    const w = this.world, p = this.player;
    const axis = Math.abs(Math.sin(p.yaw)) > Math.abs(Math.cos(p.yaw)) ? 'z' : 'x';
    const portal = kind === 'rift_ember' ? B.ember_portal : B.void_portal;
    const frame = kind === 'rift_ember' ? B.obsidian : B.void_bricks;
    if (kind === 'rift_ember' && w.dim !== DIM_OVERWORLD) { this.ui.toast('The Ember Rift stays silent', 'It only answers in the Overworld', 'warn'); return true; }
    if (kind === 'rift_void' && w.dim === DIM_VOID) { this.ui.toast('You are already beyond the Veil', '', 'warn'); return true; }
    this.buildPortal(hit.x, hit.y + 1, hit.z, axis, portal, frame, false);
    this.shake(0.6);
    audio.play('portal'); audio.play('explode', null, 0.4);
    const col = kind === 'rift_ember' ? [1, 0.55, 0.15] : [0.7, 0.35, 1];
    for (let i = 0; i < 60; i++) this.particles.portalSwirl(hit.x + 0.5 + (axis === 'x' ? 0.5 : 0), hit.y + 2.5, hit.z + 0.5 + (axis === 'z' ? 0.5 : 0), col);
    this.ui.toast(kind === 'rift_ember' ? 'The Ember Rift awakens' : 'The Veil is torn open', 'Step into the rift to travel', 'chapter');
    if (kind === 'rift_ember' && w.dim === DIM_OVERWORLD) this.save.portals.over = [hit.x + 0.5 + (axis === 'x' ? 0.5 : 0) + (axis === 'z' ? 2 : 0), hit.y + 1, hit.z + 0.5 + (axis === 'z' ? 0.5 : 0) + (axis === 'x' ? 2 : 0)];
    if (this.story) this.story.setFlag(kind === 'rift_ember' ? 'rift_ember' : 'rift_void');
    return true;
  }
  travel(portalId) {
    if (this.travelling) return;
    const from = this.world.dim;
    let to;
    if (portalId === B.ember_portal) to = from === DIM_OVERWORLD ? DIM_CINDER : DIM_OVERWORLD;
    else if (portalId === B.void_portal) to = DIM_VOID;
    else to = DIM_OVERWORLD;
    if (portalId === B.home_portal && from === DIM_VOID && this.save.boss.defeated && this.storyMode && !this.story.s.done) { this.travelling = true; this.story.setFlag('home'); this.playEpilogue(); return; }
    this.travelling = true;
    audio.play('whoosh');
    const col = portalId === B.ember_portal ? [1, 0.45, 0.1] : portalId === B.void_portal ? [0.6, 0.3, 1] : [0.3, 0.8, 1];
    this.R.finalUniforms.uPortalColor.value.setRGB(...col);
    this.fadeTo(1, 0.9, () => {
      if (to === DIM_OVERWORLD) this.pendingArrival = portalId === B.ember_portal && this.save.portals.over ? this.save.portals.over : (this.save.bedSpawn || this.save.spawn);
      this.savePlayerState();
      this.loadDimension(to, () => {
        this.travelling = false;
        this.player.portalT = 0;
        this.state = 'play';
        this.ui.hideLoading();
        this.fadeTo(0, 1.2);
        audio.setMusic(this.musicMood());
        const sub = ['Home of Hearthstead', 'The sun’s fallen fire', 'Beyond the edge of the sky'][to];
        this.ui.dimensionCard(DIM_NAMES[to], sub);
        this.saveGame();
        this.input.lock();
      });
    });
  }
  playEpilogue() {
    this.fadeTo(1, 1.5, () => {
      this.state = 'cinematic'; this.cinT = 0;
      this.ui.showHud(false);
      this.input.unlock();
      this.fadeTo(0, 2.5);
      this.ui.cinematic(EPILOGUE, () => {
        this.ui.showCredits(true, () => {
          this.pendingArrival = this.save.bedSpawn || this.save.spawn;
          this.savePlayerState();
          this.loadDimension(DIM_OVERWORLD, () => {
            this.travelling = false;
            this.beginPlay();
            this.save.time = 0.95; // a dawn of returned stars
            this.ui.toast('The stars have returned', 'MineCreate — complete. The world is yours.', 'chapter');
            this.saveGame();
          });
        });
      }, { title: 'Epilogue' });
    });
  }

  // ---------------- boss ----------------
  setupBoss() {
    const b = this.save.boss;
    if (b.defeated) { this.placeHomeRift(); return; }
    const boss = this.entities.spawn('warden', 0.5, VOID_SURF + 14, 0.5);
    VOID_PILLARS.forEach(([px, pz], i) => {
      if (b.crystals[i]) return;
      const c = this.entities.spawn('crystal', px + 0.5, VOID_SURF + 24, pz + 0.5);
      c.crystalIndex = i;
      const mat = this.R.makeEntityMat(null, { glow: 1, transparent: true, opacity: 0.6, depthWrite: false });
      mat.uniforms.uEmissive.value.setRGB(0.6, 0.3, 1);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 1, 6, 1, true), mat);
      this.R.scene.add(beam);
      this.entities.beams.push({ crystal: c, mesh: beam, i });
    });
    boss.maxHp = boss.hp = MOB_TYPES.warden.hp;
  }
  placeHomeRift() {
    const w = this.world;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) w.setBlock(dx, VOID_SURF + 1, dz, B.home_portal);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 2) { w.setBlock(dx, VOID_SURF + 1, dz, B.void_bricks); if ((dx + dz) % 4 === 0) w.setBlock(dx, VOID_SURF + 2, dz, B.void_crystal); }
  }
  onMobKilled(type, mob) {
    if (type === 'crystal') {
      this.save.boss.crystals[mob.crystalIndex] = true;
      audio.play('shatter', [mob.x, mob.y, mob.z]);
      this.particles.sparkle(mob.x, mob.y + 1, mob.z, [0.8, 0.5, 1], 50, 8, 0.12);
      this.shake(0.4);
      const left = this.save.boss.crystals.filter(c => !c).length;
      this.ui.toast(left ? `Anchor Crystal shattered` : 'The shield has fallen!', left ? `${left} remain` : 'The Voidwarden is vulnerable', left ? 'quest' : 'chapter');
    }
    if (type === 'warden') {
      this.save.boss.defeated = true;
      const m = mob;
      let k = 0;
      const burst = setInterval(() => {
        k++;
        this.particles.sparkle(m.x + (Math.random() - 0.5) * 6, m.y + 3 + Math.random() * 6, m.z + (Math.random() - 0.5) * 6, [0.8, 0.6, 1], 30, 10, 0.15);
        audio.play('explode', [m.x, m.y + 4, m.z], 0.5); this.shake(0.5);
        if (k > 8) {
          clearInterval(burst);
          this.particles.sparkle(m.x, m.y + 5, m.z, [1, 0.95, 0.8], 160, 18, 0.2);
          this.R.finalUniforms.uFade.value = 0;
          this.flashWhite();
          this.placeHomeRift();
          this.ui.toast('The Voidwarden is freed', 'A Homeward Rift has opened at the altar', 'chapter');
          audio.setMusic('credits');
        }
      }, 380);
      audio.play('warden', [m.x, m.y + 4, m.z], 1.2);
    }
  }

  // ---------------- block interactions ----------------
  interactBlock(hit, kind) {
    const w = this.world, p = this.player;
    const { x, y, z } = hit;
    if (kind === 'craft') { this.ui.openInventory('table'); return true; }
    if (kind === 'furnace') {
      let c = w.container(x, y, z);
      if (!c || c.type !== 'furnace') { c = { type: 'furnace', input: null, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0 }; w.setContainer(x, y, z, c); }
      c.pos = [x, y, z]; c.dim = w.dim;
      this.ui.openInventory('furnace', { c }); return true;
    }
    if (kind === 'chest') {
      let c = w.container(x, y, z);
      if (!c) { c = { type: 'chest', items: new Array(27).fill(null) }; w.setContainer(x, y, z, c); }
      if (!c.items) c.items = this.genLoot(c.loot, x, y, z);
      audio.play('open', [x, y, z]);
      this.ui.openInventory('chest', { c }); return true;
    }
    if (kind === 'bed') {
      if (w.dim !== DIM_OVERWORLD) { this.ui.toast('You cannot rest here', 'The air itself is restless', 'warn'); return true; }
      this.save.bedSpawn = [x + 0.5, y + 1, z + 0.5];
      if (this.env.day > 0.4) { this.ui.toast('Spawn point set', 'You can only sleep at night', 'info'); return true; }
      if (this.entities.list.some(e => e.isHostile && !e.dead && Math.sqrt(e.dist2(p)) < 10)) { this.ui.toast('You may not rest now', 'There are monsters nearby', 'warn'); return true; }
      this.sleeping = true;
      this.fadeTo(1, 1.2, () => {
        this.save.time = 0.0; this.save.day++;
        Bus.emit('dawn'); if (this.story) this.story.setFlag('dawn');
        p.heal(6);
        setTimeout(() => { this.fadeTo(0, 1.5); this.sleeping = false; this.ui.toast('A new day dawns', `Day ${this.save.day}`, 'info'); }, 900);
      });
      return true;
    }
    if (kind === 'rift_ember' || kind === 'rift_void') return this.activateRift(hit, kind);
    return false;
  }
  genLoot(kind, x, y, z) {
    const r = makeRng(hash3(x, y, z, this.save.seed));
    const items = new Array(27).fill(null);
    const pool = kind === 'village'
      ? [[I.apple, 2, 5], [I.cooked_ham, 1, 3], [B.torch, 4, 10], [I.stick, 4, 8], [I.coal, 2, 6], [I.glowberries, 2, 6], [B.wool_white, 1, 3]]
      : [[I.coal, 3, 8], [I.iron_ingot, 1, 5], [I.raw_iron, 2, 6], [I.apple, 1, 4], [I.arrow, 4, 12], [I.string, 1, 4], [I.bone, 1, 5], [I.diamond, 1, 2, 0.25], [B.obsidian, 1, 3, 0.3], [I.gold_ingot, 1, 4, 0.5], [I.iron_pickaxe, 1, 1, 0.2], [I.bow, 1, 1, 0.2], [I.cooked_venison, 1, 3]];
    const n = r.int(4, 8);
    for (let i = 0; i < n; i++) {
      const e = r.pick(pool); if (e[3] !== undefined && r() > e[3]) continue;
      let slot = r.int(0, 26); while (items[slot]) slot = (slot + 1) % 27;
      items[slot] = makeStack(e[0], r.int(e[1], e[2]));
    }
    return items;
  }
  dropHeld(all) {
    const p = this.player, inv = p.inventory, s = inv.held; if (!s) return;
    const n = all ? s.count : 1;
    const f = p.forward();
    const d = this.entities.dropItem(s.id, n, p.x + f[0] * 0.4, p.eyeY - 0.3, p.z + f[2] * 0.4, Object.assign({}, s, { count: n }));
    d.vx = f[0] * 6; d.vy = f[1] * 6 + 2; d.vz = f[2] * 6; d.pickDelay = 1.5;
    s.count -= n; if (s.count <= 0) inv.slots[inv.sel] = null;
    inv.changed(); p.swingT = 1;
  }
  onBlockChange(x, y, z, o, n) {
    if (o === B.furnace || o === B.furnace_lit) { }
  }

  // ---------------- furnaces ----------------
  tickFurnaces(dt) {
    for (const k in this.save.containers) {
      const c = this.save.containers[k];
      if (c.type !== 'furnace') continue;
      const out = c.input ? SMELT[c.input.id] : undefined;
      const canOut = out !== undefined && (!c.output || (c.output.id === out && c.output.count < maxStack(out)));
      const wasLit = c.burn > 0;
      if (c.burn > 0) c.burn -= dt;
      if (c.burn <= 0 && canOut && c.fuel) { c.burnMax = c.burn = fuelValue(c.fuel.id) / 10 * SMELT_TIME; c.fuel.count--; if (c.fuel.count <= 0) c.fuel = null; }
      if (c.burn > 0 && canOut) { c.cook += dt; if (c.cook >= SMELT_TIME) { c.cook = 0; c.input.count--; if (c.input.count <= 0) c.input = null; if (c.output) c.output.count++; else c.output = makeStack(out, 1); } }
      else c.cook = Math.max(0, c.cook - dt * 2);
      if (c.burn < 0) c.burn = 0;
      const lit = c.burn > 0;
      if (lit !== wasLit) {
        const [dimS, pos] = k.split(':'); const [x, y, z] = pos.split(',').map(Number);
        if (+dimS === this.world.dim) { const id = this.world.getBlock(x, y, z); if (id === B.furnace || id === B.furnace_lit) this.world.setBlock(x, y, z, lit ? B.furnace_lit : B.furnace, { noTick: true }); }
      }
      if (lit && this.world && Math.random() < dt * 4) { const [dimS, pos] = k.split(':'); if (+dimS === this.world.dim) { const [x, y, z] = pos.split(',').map(Number); this.particles.flame(x + 0.5 + (Math.random() - 0.5) * 0.4, y + 0.3, z + 0.5 + (Math.random() - 0.5) * 0.4); } }
    }
    if (this.ui.modal === 'inv' && this.ui.ctx && this.ui.ctx.refresh) { this.ui.ctx.refresh(); this._furnRefresh = (this._furnRefresh || 0) + dt; if (this._furnRefresh > 0.25) { this._furnRefresh = 0; for (const s of this.ui.modalEl.querySelectorAll('.f-in,.f-fuel,.f-out')) s._render(); } }
  }

  // ---------------- saving ----------------
  savePlayerState() {
    const p = this.player; if (!p || !this.world) return;
    this.save.player = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, health: p.health, hunger: p.hunger, sat: p.sat, inv: p.inventory.serialize(), dim: this.world.dim };
    if (this.story) this.save.storyState = this.story.serialize();
  }
  saveGame() {
    if (!this.player || !this.save || this.state === 'title') return;
    this.savePlayerState();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { console.warn('save failed', e); this.ui.toast('Save failed', 'Browser storage may be full', 'warn'); }
  }

  // ---------------- death ----------------
  onPlayerDeath() {
    this.input.unlock();
    this.ui.showHud(false);
    audio.play('hurt', null, 1, 0.6);
    setTimeout(() => this.ui.showDeath(this.deathCause()), 900);
  }
  deathCause() { const p = this.player; if (p.inLava) return 'Tried to swim in lava'; if (p.air <= 0) return 'Drowned'; return ['Fell in battle', 'The darkness claimed you', 'Lost to the wilds'][Math.floor(Math.random() * 3)]; }
  respawn() {
    const p = this.player;
    const sp = this.save.bedSpawn || this.save.spawn;
    if (this.world.dim !== DIM_OVERWORLD) {
      this.pendingArrival = sp;
      p.dead = false;
      p.respawn(sp);
      this.loadDimension(DIM_OVERWORLD, () => { this.beginPlay(); });
      return;
    }
    p.respawn([sp[0], sp[1] + 0.2, sp[2]]);
    let guard = 0; while (aabbHitsWorld(this.world, p.x - p.hw, p.y, p.z - p.hw, p.x + p.hw, p.y + p.h, p.z + p.hw) && guard++ < 60) p.y += 1;
    this.ui.showHud(true);
    this.input.lock();
  }

  // ---------------- effects ----------------
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  flashDamage() { this.damageFlash = 1; }
  flashWhite() { const f = el('div', 'flash-white'); document.body.appendChild(f); setTimeout(() => f.remove(), 2500); }
  fadeTo(v, dur, cb) { this.fadeAnim = { from: this.R.finalUniforms.uFade.value, to: v, t: 0, dur, cb }; }

  // ---------------- camera ----------------
  updateCamera(dt) {
    const p = this.player, cam = this.R.camera;
    cam.rotation.order = 'YXZ';
    let bobY = 0, bobX = 0, roll = 0;
    if (this.settings.bobbing && !p.flying) { bobY = Math.abs(Math.sin(p.bob)) * 0.06 * p.bobAmt; bobX = Math.cos(p.bob) * 0.035 * p.bobAmt; roll = Math.cos(p.bob) * 0.006 * p.bobAmt; }
    const eye = p.eyeY - (p.stepSmooth || 0) - p.landDip * 0.15;
    const shake = this.shakeAmt * this.shakeAmt;
    const sx = (Math.random() - 0.5) * shake * 0.4, sy = (Math.random() - 0.5) * shake * 0.4;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    cam.position.set(p.x + Math.cos(p.yaw) * bobX + sx, eye + bobY + sy, p.z - Math.sin(p.yaw) * bobX);
    cam.rotation.set(p.pitch, p.yaw, roll + p.cameraTilt + (p.hurtT > 0 ? Math.sin(p.hurtT * 10) * 0.02 : 0));
    if (p.thirdPerson) {
      const f = p.forward(), dist = 4.2, dir = p.thirdPerson === 1 ? -1 : 1;
      const hit = this.world.raycast(cam.position.x, cam.position.y, cam.position.z, f[0] * dir, f[1] * dir, f[2] * dir, dist);
      const d = hit ? Math.max(0.3, hit.t - 0.3) : dist;
      cam.position.x += f[0] * dir * d; cam.position.y += f[1] * dir * d; cam.position.z += f[2] * dir * d;
      if (p.thirdPerson === 2) cam.rotation.set(-p.pitch, p.yaw + Math.PI, 0);
    }
    cam.fov = p.fov; cam.updateProjectionMatrix();
    this.R.vmCamera.aspect = cam.aspect; this.R.vmCamera.updateProjectionMatrix();
  }

  // ---------------- main loop ----------------
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    let dt = (now - this.last) / 1000; this.last = now;
    if (dt > 0.1) dt = 0.1;
    this.time += dt;
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; if (this.settings.fps) this.fpsEl.textContent = this.fps + ' FPS'; }
    const R = this.R;
    R.sharedUniforms.uTime.value = this.time;
    R.finalUniforms.uTime.value = this.time;
    R.skyUniforms.uTime.value = this.time;
    // fades
    if (this.fadeAnim) {
      const f = this.fadeAnim; f.t += dt;
      const k = clamp(f.t / f.dur, 0, 1);
      R.finalUniforms.uFade.value = lerp(f.from, f.to, easeInOutCubic(k));
      if (k >= 1) { this.fadeAnim = null; if (f.cb) f.cb(); }
    }
    try {
      if (this.state === 'intro') { this.updateIntro(dt); R.bloomStrength = 1.2; R.render(true, this.intro ? this.intro.scene : R.scene, this.intro ? this.intro.cam : R.camera); return; }
      if (this.state === 'loading') { this.processLoading(); R.render(false, this.blankScene || (this.blankScene = new THREE.Scene()), R.camera); return; }
      if (this.state === 'title') { this.updateTitle(dt); return; }
      if (this.state === 'cinematic') { this.updateCinematic(dt); return; }
      if (this.state === 'play') this.updatePlay(dt);
    } catch (e) { console.error(e); this.showError(e); }
    this.input.endFrame();
  }
  showError(e) {
    if (this._errShown) return; this._errShown = true;
    const d = el('div', 'error-box', `<b>Something went wrong</b><pre>${String(e && e.stack || e).slice(0, 1200)}</pre>`);
    document.body.appendChild(d);
  }
  updateTitle(dt) {
    this.titleT += dt;
    const c = this.titleCenter, R = this.R;
    const a = this.titleT * 0.04;
    const camX = c[0] + Math.cos(a) * 34, camZ = c[2] + Math.sin(a) * 34;
    this.streamChunks(Math.floor(camX) >> 4, Math.floor(camZ) >> 4, 8);
    const ground = Math.max(this.world.topY(Math.floor(camX), Math.floor(camZ)), SEA);
    this.titleCamY = lerp(this.titleCamY ?? ground + 14, Math.max(ground + 12, c[1] + 16), dt * 0.5);
    R.camera.position.set(camX, this.titleCamY, camZ);
    R.camera.lookAt(c[0], c[1] + 4, c[2]);
    R.camera.fov = 70; R.camera.updateProjectionMatrix();
    this.save.time = 0.12 + Math.sin(this.titleT * 0.02) * 0.04;
    this.env = applyEnvironment(R, DIM_OVERWORLD, this.save.time, 6, false);
    R.clouds.position.set(0, 112, 0); R.cloudUniforms.uOffset.value.set(this.titleT * 1.2, 0);
    this.particles.update(dt, R.camera, this.env);
    R.finalUniforms.uVignette.value = 0.7;
    R.bloomStrength = 0.6;
    R.render(this.settings.bloom);
  }
  updateCinematic(dt) {
    // slow orbit around the player for story beats
    const p = this.player, R = this.R;
    this.cinT = (this.cinT || 0) + dt;
    if (p) {
      this.streamChunks(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4, 6);
      const a = this.cinT * 0.06 + 1;
      R.camera.position.set(p.x + Math.cos(a) * 22, p.y + 14 + Math.sin(this.cinT * 0.1) * 2, p.z + Math.sin(a) * 22);
      R.camera.lookAt(p.x, p.y + 3, p.z);
      R.camera.fov = 65; R.camera.updateProjectionMatrix();
      if (this.world.dim === DIM_OVERWORLD) this.save.time = (this.save.time + dt / DAY_LENGTH) % 1;
      this.env = applyEnvironment(R, this.world.dim, this.save.time, this.settings.renderDist, false);
      R.cloudUniforms.uOffset.value.set(this.time * 1.2, 0); R.clouds.position.set(0, 112, 0);
      for (const e of this.entities.list) { e.updateLight(this.env.day); e.render(dt); }
      this.particles.update(dt, R.camera, this.env);
      this.player.vm.visible = false;
    }
    R.render(this.settings.bloom);
  }
  updatePlay(dt) {
    const p = this.player, w = this.world, R = this.R, ui = this.ui;
    const paused = ['pause', 'settings', 'journal', 'dialogue', 'credits', 'newgame', 'death'].includes(ui.modal);
    if (!paused) {
      // time of day
      if (w.dim === DIM_OVERWORLD && !this.sleeping) {
        const before = this.save.time;
        this.save.time = (this.save.time + dt / DAY_LENGTH) % 1;
        if (before > 0.9 && this.save.time < 0.1) { this.save.day++; Bus.emit('dawn'); if (this.story && this.nightSeen) this.story.setFlag('dawn'); this.nightSeen = false; }
        if (this.save.time > 0.55 && this.save.time < 0.95) this.nightSeen = true;
      }
      p.update(dt, this.input);
      w.tick(dt);
      this.entities.update(dt, this.env.day);
      this.tickFurnaces(dt);
      if (this.story) this.story.tick(dt);
    } else p.updateViewModel(dt);
    this.streamChunks(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4, 6);
    this.updateCamera(dt);
    // environment
    this.env = applyEnvironment(R, w.dim, this.save.time, this.settings.renderDist, p.headInWater);
    R.sharedUniforms.uUnderwater.value = p.headInWater ? 1 : 0;
    if (p.headInWater) R.sharedUniforms.uFogColor.value.setRGB(0.08, 0.2, 0.45).multiplyScalar(0.4 + this.env.day * 0.6);
    if (p.headInLava) { R.sharedUniforms.uFogColor.value.setRGB(0.9, 0.3, 0.05); R.sharedUniforms.uFogNear.value = 0; R.sharedUniforms.uFogFar.value = 2; }
    R.clouds.visible = R.clouds.visible && this.settings.clouds;
    R.clouds.position.set(0, 112, 0); R.cloudUniforms.uOffset.value.set(this.time * 1.2, this.time * 0.3);
    // post fx
    const fu = R.finalUniforms;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    fu.uDamage.value = this.damageFlash;
    fu.uUnderwater.value = p.headInWater ? 1 : 0;
    fu.uPortal.value = clamp(p.portalT / 2.2, 0, 1);
    fu.uLowHealth.value = p.health <= 6 && !p.dead && p.mode !== 'creative' ? 1 : 0;
    fu.uVignette.value = 0.5;
    fu.uSat.value = w.dim === DIM_CINDER ? 1.15 : w.dim === DIM_VOID ? 1.1 : 1.08;
    R.bloomStrength = w.dim === DIM_OVERWORLD ? 0.7 : 1.0;
    this.particles.update(dt, R.camera, this.env);
    // audio listener & music
    audio.listener = { x: p.x, y: p.eyeY, z: p.z, yaw: p.yaw };
    if ((this._musicT = (this._musicT || 0) + dt) > 3) { this._musicT = 0; audio.setMusic(this.musicMood()); }
    // boss bar
    const boss = this.entities.list.find(e => e.type === 'warden' && !e.dead && w.dim === DIM_VOID);
    ui.bossBar(boss && Math.sqrt(boss.dist2(p)) < 90 ? boss : null);
    if (boss && boss.invuln && p.targetEnt === boss && this.input.mouseClicked[0] && (this._shieldMsgT || 0) < this.time) { this._shieldMsgT = this.time + 6; ui.toast('The Voidwarden is shielded', 'Shatter the Anchor Crystals first', 'warn'); }
    // HUD
    ui.updateHotbar();
    if ((this._hudT = (this._hudT || 0) + dt) > 0.2) { this._hudT = 0; ui.updateHud(); ui.updateObjectives(); }
    this.updateHints();
    this.updateSelection();
    if (this.debug) this.updateDebug();
    // fire overlay
    ui.hud.classList.toggle('burning', !!p.inLava);
    ui.hud.classList.toggle('unlocked', !this.input.locked && !ui.modal && !p.dead && !this.travelling);
    // autosave
    this.autoSaveT = (this.autoSaveT || 0) + dt;
    if (this.autoSaveT > 45) { this.autoSaveT = 0; this.saveGame(); }
    R.render(this.settings.bloom);
  }
  updateHints() {
    const p = this.player;
    let h = '';
    if (p.targetEnt && p.targetEnt.isNpc) h = `<kbd>RMB</kbd> Talk to <b>${NPCS[p.targetEnt.npcId].name}</b>`;
    else if (p.target) {
      const d = BLOCKS[p.target.id];
      if (d.interact === 'craft') h = '<kbd>RMB</kbd> Use Crafting Table';
      else if (d.interact === 'furnace') h = '<kbd>RMB</kbd> Use Furnace';
      else if (d.interact === 'chest') h = '<kbd>RMB</kbd> Open Chest';
      else if (d.interact === 'bed') h = '<kbd>RMB</kbd> Sleep';
      else if (d.interact && d.interact.startsWith('rift')) h = '<kbd>RMB</kbd> Awaken the Rift';
    }
    this.ui.hint(h);
  }
  updateSelection() {
    const R = this.R, p = this.player;
    if (!this.selBox) {
      const g = new THREE.BoxGeometry(1.004, 1.004, 1.004);
      this.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
      R.scene.add(this.selBox);
      this.crackMat = this.R.makeTerrainMat({ alphaTest: 0.1, transparent: true });
      this.crackMat.uniforms = Object.assign({}, this.crackMat.uniforms, { uSkyColor: { value: new THREE.Color(0.2, 0.2, 0.2) }, uDay: { value: 1 } });
      this.crackMat.polygonOffset = true; this.crackMat.polygonOffsetFactor = -2; this.crackMat.polygonOffsetUnits = -2;
      this.crackMeshes = [];
      for (let s = 0; s < 10; s++) {
        const buf = new MeshBuffer(32);
        const layer = TEXTURE_INDEX['crack_' + s];
        for (let f = 0; f < 6; f++) { const F = FACES[f]; const vi = F.c.map((c, k) => buf.vert(c[0] * 1.002 - 0.001, c[1] * 1.002 - 0.001, c[2] * 1.002 - 0.001, F.uv[k][0], F.uv[k][1], layer, 255, 0, 255, 0, 213, 213, 213)); buf.quad(vi[0], vi[1], vi[2], vi[3], false); }
        this.crackMeshes.push(buf.geometry());
      }
      this.crack = new THREE.Mesh(this.crackMeshes[0], this.crackMat);
      R.scene.add(this.crack);
    }
    const t = p.target;
    this.selBox.visible = !!t && !p.dead && !this.hideHud;
    if (t) {
      const d = BLOCKS[t.id];
      if (d.render === R_CROSS || d.render === R_TORCH) { this.selBox.scale.set(0.5, 0.7, 0.5); this.selBox.position.set(t.x + 0.5, t.y + 0.35, t.z + 0.5); }
      else { this.selBox.scale.set(1, 1, 1); this.selBox.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5); }
      this.selBox.material.opacity = 0.45 + Math.sin(this.time * 5) * 0.1;
    }
    const m = p.mining;
    this.crack.visible = !!m && m.p > 0.02;
    if (m) { this.crack.geometry = this.crackMeshes[Math.min(9, Math.floor(m.p * 10))]; this.crack.position.set(m.x, m.y, m.z); }
  }
  updateDebug() {
    const p = this.player, w = this.world;
    const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
    const ch = w.getChunk(bx >> 4, bz >> 4);
    const biome = ch && w.dim === DIM_OVERWORLD ? BIOME_NAMES[ch.biome[(bz & 15) * 16 + (bx & 15)]] : DIM_NAMES[w.dim];
    const l = w.getLight(bx, by + 1, bz);
    this.ui.debugEl.innerHTML = `<b>MineCreate</b> v1.0.0 · ${this.fps} fps<br>XYZ ${p.x.toFixed(2)} / ${p.y.toFixed(2)} / ${p.z.toFixed(2)}<br>Chunk ${bx >> 4}, ${bz >> 4} · Loaded ${w.chunks.size}<br>Biome: ${biome}<br>Light: sky ${l >> 4} · block ${l & 15}<br>Time ${(this.save.time * 24).toFixed(1)}h · Day ${this.save.day}<br>Entities ${this.entities.list.length} · Items ${this.entities.items.length} · Particles ${this.particles.p.length}<br>Seed ${this.save.seed}`;
  }
}

// ---------------------------------------------------------------------------
//  Boot
// ---------------------------------------------------------------------------
(async function boot() {
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  const b = document.getElementById('boot'); if (b) b.remove();
  try { new Game(); } catch (e) { console.error(e); const d = el('div', 'error-box', '<b>MineCreate could not start</b><pre></pre>'); d.querySelector('pre').textContent = String(e && e.stack || e) + '\n\nMineCreate needs a browser with WebGL2 support.'; document.body.appendChild(d); }
})();
