// ============================================================================
//  12_player.js — inventory, controller, interaction, viewmodel
// ============================================================================

class Inventory {
  constructor() { this.slots = new Array(36).fill(null); this.armor = new Array(4).fill(null); this.sel = 0; this.onChange = null; }
  get held() { return this.slots[this.sel]; }
  changed() { if (this.onChange) this.onChange(); }
  add(id, count, proto) {
    const max = maxStack(id);
    // merge
    if (max > 1) for (let i = 0; i < 36 && count > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id && s.count < max) { const n = Math.min(count, max - s.count); s.count += n; count -= n; }
    }
    for (let i = 0; i < 36 && count > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(count, max);
        const s = makeStack(id, n); if (proto && proto.dur !== undefined) s.dur = proto.dur;
        this.slots[i] = s; count -= n;
      }
    }
    this.changed();
    return count;
  }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.count; return n; }
  countAny(ids) { let n = 0; for (const s of this.slots) if (s && ids.includes(s.id)) n += s.count; return n; }
  remove(id, count) {
    for (let i = 35; i >= 0 && count > 0; i--) { const s = this.slots[i]; if (s && s.id === id) { const n = Math.min(count, s.count); s.count -= n; count -= n; if (s.count <= 0) this.slots[i] = null; } }
    this.changed();
    return count === 0;
  }
  consumeHeld(n = 1) { const s = this.held; if (!s) return; s.count -= n; if (s.count <= 0) this.slots[this.sel] = null; this.changed(); }
  armorValue() { let a = 0; for (const s of this.armor) if (s) a += ITEMS[s.id].armor.def; return a; }
  serialize() { return { slots: this.slots, armor: this.armor, sel: this.sel }; }
  load(d) { if (!d) return; this.slots = d.slots.map(s => s && ITEMS[s.id] ? s : null); this.armor = (d.armor || [null, null, null, null]).map(s => s && ITEMS[s.id] ? s : null); this.sel = d.sel || 0; while (this.slots.length < 36) this.slots.push(null); }
}

class Player extends Entity {
  constructor(game) {
    super(game, 0, 80, 0);
    this.isPlayer = true; this.hw = 0.3; this.h = 1.8;
    this.yaw = 0; this.pitch = 0; this.health = 20; this.maxHealth = 20; this.hunger = 20; this.sat = 5; this.exhaust = 0; this.air = 10;
    this.inventory = new Inventory();
    this.mode = 'survival'; this.flying = false; this.sneak = false; this.sprint = false; this.moving = false;
    this.mining = null; this.useT = 0; this.swingT = 0; this.equipT = 0; this.lastHeld = null; this.hurtT = 0; this.invulnT = 0;
    this.fallStart = null; this.stepDist = 0; this.bob = 0; this.bobAmt = 0; this.fov = 75; this.cameraTilt = 0; this.landDip = 0;
    this.portalT = 0; this.regenT = 0; this.starveT = 0; this.drownT = 0; this.lavaT = 0; this.attackCool = 0;
    this.thirdPerson = 0; this.dead = false;
    this.swayX = 0; this.swayY = 0; this.lastYaw = 0; this.lastPitch = 0;
    this.stepUp = (dx, dz) => { if (this.sneak && !this.flying) return false; this.y += 0.6; return !aabbHitsWorld(this.game.world, this.x - this.hw, this.y, this.z - this.hw, this.x + this.hw, this.y + this.h, this.z + this.hw) ? (this.stepSmooth = (this.stepSmooth || 0) + 0.6, true) : (this.y -= 0.6, false); };
    this.buildViewModel();
  }
  get world() { return this.game.world; }
  get eyeY() { return this.y + (this.sneak && !this.flying ? 1.42 : 1.62); }
  forward() { const cp = Math.cos(this.pitch); return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp]; }

  // ---------------- view model (first-person arm & held item) ----------------
  buildViewModel() {
    const R = this.game.R;
    this.vm = new THREE.Group();
    R.vmScene.add(this.vm);
    const pm = prepareModel('player');
    this.armMat = R.makeEntityMat(pm.tex);
    this.arm = new THREE.Mesh(pm.geos.armR, this.armMat);
    this.armGroup = new THREE.Group(); this.armGroup.add(this.arm);
    this.arm.scale.setScalar(1.6);
    this.arm.rotation.set(-1.45, 0.1, 0.25);
    this.arm.position.set(0.08, 0, 0.12);
    this.vm.add(this.armGroup);
    this.heldGroup = new THREE.Group(); this.vm.add(this.heldGroup);
    this.heldMesh = null; this.heldId = -1;
    // third-person body
    this.body = buildModel('player', R);
    this.body.root.visible = false;
    R.scene.add(this.body.root);
  }
  refreshHeld() {
    const R = this.game.R;
    const s = this.inventory.held, id = s ? s.id : 0;
    if (id === this.heldId) return;
    this.heldId = id;
    if (this.heldMesh) { this.heldGroup.remove(this.heldMesh); this.heldMesh = null; }
    this.armGroup.visible = !id;
    if (!id) return;
    const def = ITEMS[id];
    let m;
    if (def.block !== undefined && BLOCKS[def.block].render !== R_CROSS && BLOCKS[def.block].render !== R_TORCH) {
      m = new THREE.Mesh(blockItemGeometry(def.block), R.matItemBlock);
      m.scale.setScalar(0.38); m.position.set(0.52, -0.42, -0.72); m.rotation.set(0.15, Math.PI / 4 + 0.15, 0);
    } else {
      const name = def.block !== undefined ? null : def.icon;
      if (name) { m = new THREE.Mesh(itemExtrudedGeometry(name), this.itemMat || (this.itemMat = R.makeEntityMat(null, { vcolor: true, double: true }))); }
      else m = new THREE.Mesh(blockItemGeometry(def.block), R.matItemBlock);
      if (def.tool || def.bow) { m.scale.setScalar(0.5); m.position.set(0.56, -0.36, -0.8); m.rotation.set(0.1, -Math.PI / 2 + 0.35, 0.55); }
      else { m.scale.setScalar(name ? 0.36 : 0.42); m.position.set(0.56, -0.4, -0.82); m.rotation.set(0.05, -0.5, 0.1); }
    }
    this.heldMesh = m; this.heldGroup.add(m);
    this.equipT = 1;
  }
  updateViewModel(dt) {
    const show = !this.thirdPerson && !this.dead && this.game.state === 'play' && !this.game.hideHud;
    this.vm.visible = show;
    this.body.root.visible = !!this.thirdPerson && !this.dead;
    this.refreshHeld();
    // smoothed light
    const L = this.world.lightAt(this.x, this.eyeY, this.z, this.game.env.day);
    this.vmLight = lerp(this.vmLight ?? L, L, Math.min(1, dt * 6));
    this.armMat.uniforms.uLight.value.setRGB(this.vmLight, this.vmLight, this.vmLight);
    if (this.itemMat) this.itemMat.uniforms.uLight.value.setRGB(this.vmLight, this.vmLight, this.vmLight);
    this.game.R.matItemBlock.uniforms.uSkyColor.value.setRGB(this.vmLight, this.vmLight, this.vmLight);
    // sway from mouse movement (springy lag)
    const dyaw = angleLerp(0, this.yaw - this.lastYaw, 1), dp = this.pitch - this.lastPitch;
    this.lastYaw = this.yaw; this.lastPitch = this.pitch;
    this.swayX = lerp(this.swayX, clamp(dyaw * 2.2, -0.25, 0.25), Math.min(1, dt * 10));
    this.swayY = lerp(this.swayY, clamp(dp * 2.2, -0.25, 0.25), Math.min(1, dt * 10));
    // walk bob
    const bx = Math.sin(this.bob) * 0.035 * this.bobAmt, by = -Math.abs(Math.cos(this.bob)) * 0.03 * this.bobAmt;
    // swing animation (eased arc)
    let sx = 0, sy = 0, sz = 0, rx = 0, ry = 0, rz = 0;
    if (this.swingT > 0) {
      const t = 1 - this.swingT; // 0..1
      const s1 = Math.sin(t * Math.PI), s2 = Math.sin(Math.sqrt(t) * Math.PI);
      sx = -s2 * 0.28; sy = Math.sin(Math.sqrt(t) * Math.PI * 2) * 0.12; sz = -s1 * 0.18;
      rx = -s1 * 0.9; ry = s2 * 0.35; rz = s2 * 0.25;
    }
    // equip (lower and raise)
    const eq = this.equipT > 0 ? Math.sin(this.equipT * Math.PI * 0.5) : 0;
    // eating / drawing bow
    let ex = 0, ey = 0, ez = 0, erx = 0, ery = 0;
    const held = this.inventory.held, hdef = held ? ITEMS[held.id] : null;
    if (this.useT > 0 && hdef && hdef.food) {
      const t = Math.min(1, this.useT / 0.3);
      ex = -0.3 * t; ey = 0.12 * t + Math.abs(Math.sin(this.useT * 14)) * 0.04 * t; ez = 0.1 * t; erx = 0.4 * t; ery = 0.6 * t;
    }
    if (this.useT > 0 && hdef && hdef.bow) {
      const t = Math.min(1, this.useT / 1.0);
      ex = -0.32 * Math.min(1, this.useT * 4); ey = 0.1; ez = 0.05 + t * 0.12; ery = -0.5;
      if (t >= 1) { ex += (Math.random() - 0.5) * 0.006; ey += (Math.random() - 0.5) * 0.006; }
    }
    this.vm.position.set(bx + sx + this.swayX * -0.15 + ex, by + sy - eq * 0.5 + this.swayY * 0.12 + ey - this.landDip * 0.06, sz + ez);
    this.vm.rotation.set(rx + erx + this.swayY * 0.2, ry + ery + this.swayX * 0.3, rz);
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt / 0.28);
    if (this.equipT > 0) this.equipT = Math.max(0, this.equipT - dt / 0.22);
    // third-person body
    if (this.thirdPerson) {
      const b = this.body;
      b.root.position.set(this.x, this.y, this.z);
      b.root.rotation.y = this.yaw + Math.PI;
      const sw = Math.sin(this.bob) * this.bobAmt;
      b.parts.legR.rotation.x = sw * 0.9; b.parts.legL.rotation.x = -sw * 0.9;
      b.parts.armR.rotation.x = -sw * 0.8 - (this.swingT > 0 ? Math.sin((1 - this.swingT) * Math.PI) * 1.4 : 0); b.parts.armL.rotation.x = sw * 0.8;
      b.parts.head.rotation.x = -this.pitch;
      for (const m of b.mats) if (m.uniforms) m.uniforms.uLight.value.setRGB(this.vmLight, this.vmLight, this.vmLight);
    }
  }

  // ---------------- damage & health ----------------
  damage(amount, src, knock = 1) {
    if (this.dead || this.mode === 'creative' || this.invulnT > 0) return false;
    const armor = this.inventory.armorValue();
    let dmg = amount * (1 - Math.min(20, armor) / 25);
    if (this.game.difficulty === 0) dmg *= 0.5; else if (this.game.difficulty === 2) dmg *= 1.4;
    this.health -= dmg; this.invulnT = 0.5; this.hurtT = 1;
    this.cameraTilt = (Math.random() < 0.5 ? -1 : 1) * 0.12;
    // armour wear
    for (let i = 0; i < 4; i++) { const s = this.inventory.armor[i]; if (s && s.dur !== undefined) { s.dur -= 1; if (s.dur <= 0) { this.inventory.armor[i] = null; audio.play('break_metal'); } } }
    audio.play('hurt', null, 0.8);
    this.game.flashDamage();
    if (src) {
      const dx = this.x - src.x, dz = this.z - src.z, d = Math.hypot(dx, dz) || 1;
      this.vx += dx / d * 8 * knock; this.vz += dz / d * 8 * knock; this.vy = Math.max(this.vy, 6 * Math.min(1, knock));
    }
    if (this.health <= 0) this.die();
    this.game.ui.updateHud();
    return true;
  }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); this.game.ui.updateHud(); }
  die() {
    if (this.dead) return;
    this.health = 0; this.dead = true;
    const g = this.game;
    if (!g.keepInventory) {
      const inv = this.inventory;
      for (let i = 0; i < 36; i++) if (inv.slots[i]) { g.entities.dropItem(inv.slots[i].id, inv.slots[i].count, this.x, this.y + 1, this.z, inv.slots[i]); inv.slots[i] = null; }
      for (let i = 0; i < 4; i++) if (inv.armor[i]) { g.entities.dropItem(inv.armor[i].id, 1, this.x, this.y + 1, this.z, inv.armor[i]); inv.armor[i] = null; }
      inv.changed();
    }
    g.onPlayerDeath();
  }
  respawn(pos) {
    this.dead = false; this.health = 20; this.hunger = 20; this.sat = 5; this.air = 10;
    this.x = pos[0]; this.y = pos[1]; this.z = pos[2]; this.vx = this.vy = this.vz = 0; this.fallStart = null;
    this.game.ui.updateHud();
  }

  // ---------------- per-frame update ----------------
  update(dt, input) {
    const g = this.game, w = this.world;
    if (this.dead) { this.updateViewModel(dt); return; }
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.hurtT > 0) this.hurtT -= dt * 2;
    if (this.attackCool > 0) this.attackCool -= dt;
    this.cameraTilt = lerp(this.cameraTilt, 0, Math.min(1, dt * 6));
    this.landDip = lerp(this.landDip, 0, Math.min(1, dt * 8));
    const creative = this.mode === 'creative';

    // ---- movement input ----
    const k = input.keys;
    let fw = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), st = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    if (input.locked === false || g.ui.modal) { fw = 0; st = 0; }
    this.sneak = !!(k.ShiftLeft || k.ShiftRight) && !g.ui.modal && !this.flying;
    if ((k.ControlLeft || input.sprintTap) && fw > 0 && !this.sneak && (this.hunger > 6 || creative)) this.sprint = true;
    if (fw <= 0 || this.sneak || this.hitWall) this.sprint = false;
    this.moving = fw !== 0 || st !== 0;
    let speed = this.flying ? (this.sprint ? 22 : 11) : this.sneak ? 1.35 : this.sprint ? 5.6 : 4.3;
    if (this.inWater && !this.flying) speed *= 0.55;
    const ash = w.getBlock(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z)) === B.ashsand;
    if (ash && !this.flying) speed *= 0.75;
    const useSlow = this.useT > 0 ? 0.35 : 1;
    speed *= useSlow;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let mx = (-sy * fw + cy * st), mz = (-cy * fw - sy * st);
    const ml = Math.hypot(mx, mz); if (ml > 0) { mx /= ml; mz /= ml; }
    const accel = this.flying ? 6 : this.onGround ? 14 : 3.2;
    this.vx = lerp(this.vx, mx * speed, Math.min(1, dt * accel));
    this.vz = lerp(this.vz, mz * speed, Math.min(1, dt * accel));

    // ladders
    const onLadder = aabbTouches(w, this, id => id === B.ladder);
    if (this.flying) {
      const up = (k.Space ? 1 : 0) - (k.ShiftLeft ? 1 : 0);
      this.vy = lerp(this.vy, up * 9, Math.min(1, dt * 8));
      if (!creative) this.flying = false;
    } else if (this.inWater || this.inLava) {
      if (k.Space && !g.ui.modal) this.vy = Math.min(this.vy + 32 * dt, 3.2);
    } else if (onLadder) {
      this.vy = k.Space || (fw > 0 && this.hitWall) ? 3 : this.sneak ? 0 : Math.max(this.vy, -2.5);
      this.fallStart = null;
    } else if (k.Space && this.onGround && !g.ui.modal) {
      this.vy = 8.6; this.exhaust += this.sprint ? 0.2 : 0.05;
      if (this.sprint) { this.vx += mx * 2; this.vz += mz * 2; }
    }

    // sneaking: don't walk off edges
    const ox = this.x, oz = this.z;
    const r = this.physics(dt, this.flying);
    if (this.sneak && this.onGround && !this.flying) {
      const supported = (x, z) => aabbHitsWorld(w, x - this.hw, this.y - 0.6, z - this.hw, x + this.hw, this.y - 0.01, z + this.hw);
      if (!supported(this.x, this.z)) { if (supported(ox, this.z)) this.x = ox; else if (supported(this.x, oz)) this.z = oz; else { this.x = ox; this.z = oz; } }
    }
    if (this.flying && this.onGround) this.flying = false;
    // fall damage
    if (!this.onGround && !this.flying && !this.inWater && !onLadder) { if (this.fallStart === null || this.y > this.fallStart) this.fallStart = this.y; }
    if ((this.onGround || this.inWater) && this.fallStart !== null) {
      const fd = this.fallStart - this.y;
      if (fd > 0.8) { this.landDip = Math.min(1, fd / 6); const id = w.getBlock(Math.floor(this.x), Math.floor(this.y - 0.2), Math.floor(this.z)); if (id) audio.play('step_' + BLOCKS[id].sound, null, 0.6); }
      if (fd > 3.4 && !this.inWater && !creative) this.damage(Math.floor(fd - 3), null, 0);
      if (this.inWater && fd > 2) { audio.play('splash', null, 0.6); g.particles.splash(this.x, this.y + 0.5, this.z); }
      this.fallStart = null;
    }
    if (this.stepSmooth) this.stepSmooth = Math.max(0, this.stepSmooth - dt * 6);

    // footsteps & bob
    const hs = Math.hypot(this.x - ox, this.z - oz);
    if (this.onGround && !this.flying) {
      this.bob += hs * 2.4; this.bobAmt = lerp(this.bobAmt, clamp(hs / dt / 4.3, 0, 1.3), Math.min(1, dt * 10));
      this.stepDist += hs;
      if (this.stepDist > (this.sprint ? 2.1 : 1.7)) {
        this.stepDist = 0;
        const id = w.getBlock(Math.floor(this.x), Math.floor(this.y - 0.2), Math.floor(this.z));
        if (id && !this.sneak) audio.play('step_' + BLOCKS[id].sound, null, 0.5);
        if (this.sprint && id) g.particles.add({ x: this.x, y: this.y + 0.05, z: this.z, vx: (Math.random() - 0.5), vy: 0.8, vz: (Math.random() - 0.5), g: 6, life: 0.5, size: 0.06, layer: FACE_TEX[id * 6 + 2], u: Math.floor(Math.random() * 4) / 4, v: 0, lit: true, collide: true, fade: false });
      }
    } else this.bobAmt = lerp(this.bobAmt, 0, Math.min(1, dt * 6));
    this.exhaust += hs * (this.sprint ? 0.1 : 0.01);

    // fov
    const targetFov = g.settings.fov + (this.sprint ? 10 : 0) + (this.flying && this.sprint ? 6 : 0) - (this.useT > 0 && ITEMS[this.inventory.held?.id]?.bow ? Math.min(1, this.useT) * 12 : 0);
    this.fov = lerp(this.fov, targetFov, Math.min(1, dt * 8));

    // ---- environment hazards / survival ----
    const headId = w.getBlock(Math.floor(this.x), Math.floor(this.eyeY), Math.floor(this.z));
    this.headInWater = headId === B.water;
    this.headInLava = headId === B.lava;
    if (!creative) {
      if (this.headInWater) { this.air -= dt; if (this.air < 0) { this.drownT += dt; if (this.drownT > 1) { this.drownT = 0; this.damage(2); g.particles.sparkle(this.x, this.eyeY, this.z, [0.7, 0.85, 1], 6, 1); } } }
      else this.air = Math.min(10, this.air + dt * 5);
      if (this.inLava) { this.lavaT -= dt; if (this.lavaT <= 0) { this.lavaT = 0.5; this.damage(4); audio.play('fire', null, 0.6); } if (Math.random() < 0.5) g.particles.flame(this.x + (Math.random() - 0.5) * 0.6, this.y + Math.random() * 1.8, this.z + (Math.random() - 0.5) * 0.6); }
      const below = w.getBlock(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z));
      if (below === B.magma && this.onGround && !this.sneak) { this.lavaT -= dt; if (this.lavaT <= 0) { this.lavaT = 1; this.damage(1); } }
      if (aabbTouches(w, { x: this.x, y: this.y, z: this.z, hw: this.hw + 0.05, h: this.h }, id => id === B.cactus)) { this.lavaT -= dt; if (this.lavaT <= 0) { this.lavaT = 0.5; this.damage(1); } }
      // hunger
      if (this.exhaust > 4) { this.exhaust -= 4; if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else this.hunger = Math.max(0, this.hunger - 1); g.ui.updateHud(); }
      this.regenT += dt;
      if (this.hunger >= 18 && this.health < this.maxHealth && this.regenT > 3) { this.regenT = 0; this.heal(1); this.exhaust += 1.5; }
      if (this.hunger <= 0) { this.starveT += dt; if (this.starveT > 4) { this.starveT = 0; if (this.health > (g.difficulty === 2 ? 0 : 1)) this.damage(1); } }
      if (this.y < -30) this.damage(4);
    } else { this.health = 20; this.hunger = 20; this.air = 10; }

    // ---- portals ----
    const portalId = aabbTouches(w, this, id => id === B.ember_portal || id === B.void_portal || id === B.home_portal);
    if (portalId) {
      this.portalT += dt;
      if (Math.random() < 0.6) g.particles.portalSwirl(this.x, this.y + 1, this.z, portalId === B.ember_portal ? [1, 0.5, 0.15] : portalId === B.void_portal ? [0.7, 0.35, 1] : [0.3, 0.85, 1]);
      if (!this.portalSound) { this.portalSound = true; audio.play('portal', null, 0.7); }
      if (this.portalT > (creative ? 0.5 : 2.2) && !g.travelling) g.travel(portalId);
    } else { this.portalT = Math.max(0, this.portalT - dt * 2); this.portalSound = false; }

    // ---- interaction ----
    this.updateInteraction(dt, input);
    this.updateViewModel(dt);
  }

  // entity under crosshair
  pickEntity(maxD) {
    const g = this.game, f = this.forward(), ox = this.x, oy = this.eyeY, oz = this.z;
    let best = null, bestT = maxD;
    for (const e of g.entities.list) {
      if (e.dead) continue;
      const sc = e.model.def.scale || 1;
      const hw = e.hw * (e.type === 'warden' ? 1.4 : 1) + 0.1, y0 = e.mesh.position.y, y1 = y0 + e.h * (e.type === 'warden' ? 2.2 : 1);
      // slab test
      let tmin = 0, tmax = bestT;
      const lo = [e.x - hw, y0, e.z - hw], hi = [e.x + hw, y1, e.z + hw], o = [ox, oy, oz];
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(f[a]) < 1e-8) { if (o[a] < lo[a] || o[a] > hi[a]) { ok = false; break; } continue; }
        let t1 = (lo[a] - o[a]) / f[a], t2 = (hi[a] - o[a]) / f[a];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) { ok = false; break; }
      }
      if (ok && tmin < bestT) { bestT = tmin; best = e; }
    }
    return best ? { e: best, t: bestT } : null;
  }

  updateInteraction(dt, input) {
    const g = this.game, w = this.world, inv = this.inventory;
    const reach = this.mode === 'creative' ? 6 : 4.6;
    const f = this.forward();
    const hit = w.raycast(this.x, this.eyeY, this.z, f[0], f[1], f[2], reach);
    const ent = this.pickEntity(reach - 1);
    const entFirst = ent && (!hit || ent.t < hit.t);
    this.target = entFirst ? null : hit;
    this.targetEnt = entFirst ? ent.e : null;
    if (!input.locked || g.ui.modal) { this.mining = null; this.useT = 0; return; }
    const held = inv.held, hdef = held ? ITEMS[held.id] : null;

    // ---------- left mouse: attack / mine ----------
    if (input.mouse[0]) {
      if (entFirst) {
        if (input.mouseClicked[0] && this.attackCool <= 0) this.attack(ent.e);
        this.mining = null;
      } else if (hit) {
        if (!this.mining || this.mining.x !== hit.x || this.mining.y !== hit.y || this.mining.z !== hit.z) this.mining = { x: hit.x, y: hit.y, z: hit.z, id: hit.id, p: 0, t: 0 };
        const m = this.mining, def = BLOCKS[m.id];
        if (this.mode === 'creative') { if (input.mouseClicked[0] || (m.t += dt) > 0.25) { this.breakBlock(m.x, m.y, m.z, false); m.t = 0; this.mining = null; } }
        else if (def.hardness >= 0) {
          const time = this.breakTime(m.id, held);
          m.p += dt / time;
          m.t += dt;
          if (this.swingT <= 0) this.swingT = 1;
          if (m.t > 0.22) { m.t = 0; audio.play('step_' + def.sound, [m.x + 0.5, m.y + 0.5, m.z + 0.5], 0.4); g.particles.hitBlock(m.x, m.y, m.z, m.id, hit.face); }
          if (m.p >= 1) { this.breakBlock(m.x, m.y, m.z, true); this.mining = null; }
        }
      } else if (input.mouseClicked[0]) { this.swingT = 1; audio.play('swing', null, 0.3); }
    } else this.mining = null;

    // ---------- right mouse: use / place ----------
    if (input.mouseClicked[2]) {
      this.useT = 0;
      if (entFirst && ent.e.isNpc) { g.story && g.story.talk(ent.e); return; }
      if (hit && !this.sneak) {
        const def = BLOCKS[hit.id];
        if (def.interact) { if (g.interactBlock(hit, def.interact)) { this.swingT = 1; return; } }
      }
      if (hdef && hdef.block !== undefined && hit) { this.placeBlock(hit, hdef.block); return; }
    }
    if (input.mouse[2] && hdef && (hdef.food || hdef.bow)) {
      if (hdef.food && (this.hunger < 20 || this.mode === 'creative')) {
        this.useT += dt;
        if (Math.random() < dt * 8) audio.play('eat', null, 0.4);
        if (Math.random() < dt * 10) { const fwd = this.forward(); g.particles.add({ x: this.x + fwd[0] * 0.5, y: this.eyeY - 0.25, z: this.z + fwd[2] * 0.5, vx: (Math.random() - 0.5) * 1.5, vy: 1.5, vz: (Math.random() - 0.5) * 1.5, g: 12, life: 0.5, size: 0.05, layer: -1, r: 0.8, gg: 0.5, b: 0.3, lit: true }); }
        if (this.useT > 1.4) { this.useT = 0; this.hunger = Math.min(20, this.hunger + hdef.food.hunger); this.sat = Math.min(this.hunger, this.sat + hdef.food.sat); inv.consumeHeld(); audio.play('levelup', null, 0.3); Bus.emit('ate', held.id); g.ui.updateHud(); }
      } else if (hdef.bow) {
        if (this.mode === 'creative' || inv.count(I.arrow) > 0) this.useT += dt;
      }
    } else if (this.useT > 0) {
      if (hdef && hdef.bow && this.useT > 0.2) this.fireBow(Math.min(1, this.useT));
      this.useT = 0;
    }
  }
  fireBow(power) {
    const g = this.game, inv = this.inventory, f = this.forward();
    const spd = 12 + power * 24;
    g.entities.spawnProjectile('arrow', this.x + f[0] * 0.5, this.eyeY - 0.1, this.z + f[2] * 0.5, f[0] * spd, f[1] * spd, f[2] * spd, this, 2 + power * 7);
    audio.play('bow', null, 0.7);
    if (this.mode !== 'creative') { inv.remove(I.arrow, 1); this.wearHeld(); }
  }
  breakTime(id, held) {
    const def = BLOCKS[id];
    if (def.hardness === 0) return 0.05;
    const tool = held ? ITEMS[held.id].tool : null;
    let speed = 1;
    const right = tool && def.tool === tool.type;
    if (right) speed = tool.speed;
    if (tool && tool.type === 'sword' && def.sway) speed = 3;
    if (def.tool === 'hoe' || (def.sway && !right)) speed = Math.max(speed, 1.5);
    let canHarvest = def.tier === 0 || (right && tool.tier >= def.tier);
    let t = def.hardness * (canHarvest ? 1.5 : 5) / speed;
    if (this.inWater && !this.onGround) t *= 5;
    else if (!this.onGround && !this.flying) t *= 2;
    return Math.max(0.05, t);
  }
  wearHeld(n = 1) {
    const inv = this.inventory, s = inv.held;
    if (!s || s.dur === undefined || this.mode === 'creative') return;
    s.dur -= n;
    if (s.dur <= 0) { inv.slots[inv.sel] = null; audio.play('break_metal', null, 0.8); g_toast(`Your ${ITEMS[s.id].name} broke!`); }
    inv.changed();
  }
  breakBlock(x, y, z, survival) {
    const g = this.game, w = this.world, id = w.getBlock(x, y, z), def = BLOCKS[id];
    if (!id || def.hardness < 0) return;
    // containers spill
    const c = w.container(x, y, z);
    if (c && c.items) for (const s of c.items) if (s) g.entities.dropItem(s.id, s.count, x + 0.5, y + 0.5, z + 0.5, s);
    if (c && c.type === 'furnace') for (const k of ['input', 'fuel', 'output']) if (c[k]) g.entities.dropItem(c[k].id, c[k].count, x + 0.5, y + 0.5, z + 0.5, c[k]);
    w.setContainer(x, y, z, null);
    w.setBlock(x, y, z, 0);
    // break plants above
    const above = w.getBlock(x, y + 1, z);
    if (above && (BLOCKS[above].render === R_CROSS || above === B.torch)) { w.setBlock(x, y + 1, z, 0); if (survival && BLOCKS[above].drops >= 0) g.entities.dropItem(BLOCKS[above].drops, 1, x + 0.5, y + 1.3, z + 0.5); }
    g.particles.blockBreak(x, y, z, id);
    audio.play('break_' + def.sound, [x + 0.5, y + 0.5, z + 0.5]);
    this.swingT = 1;
    if (survival) {
      const held = this.inventory.held, tool = held ? ITEMS[held.id].tool : null;
      const canHarvest = def.tier === 0 || (tool && def.tool === tool.type && tool.tier >= def.tier);
      if (canHarvest) {
        let drop = def.drops;
        if (def.sway && def.drops === -1) { // leaves: occasional apple / sapling-less
          if (id === B.oak_leaves && Math.random() < 0.06) g.entities.dropItem(I.apple, 1, x + 0.5, y + 0.5, z + 0.5);
          if (Math.random() < 0.08) g.entities.dropItem(I.stick, 1, x + 0.5, y + 0.5, z + 0.5);
          drop = -1;
        }
        if (id === B.gravel && Math.random() < 0.18) drop = I.flint;
        if (id === B.tall_grass && Math.random() < 0.12) g.entities.dropItem(I.glowberries, 1, x + 0.5, y + 0.5, z + 0.5);
        if (drop >= 0 && drop !== undefined) {
          let n = 1;
          if (id === B.copper_ore) n = 1 + Math.floor(Math.random() * 3);
          if (id === B.glow_lamp || id === B.lumen_crystal) n = 1;
          g.entities.dropItem(drop, n, x + 0.5, y + 0.4, z + 0.5);
        }
      }
      if (tool) this.wearHeld();
      this.exhaust += 0.025;
    }
    Bus.emit('blockBroken', id, x, y, z);
  }
  placeBlock(hit, blockId) {
    const g = this.game, w = this.world;
    let x = hit.x, y = hit.y, z = hit.z;
    if (!BLOCKS[hit.id].replaceable) { x += hit.face[0]; y += hit.face[1]; z += hit.face[2]; }
    const cur = w.getBlock(x, y, z);
    if (cur && !BLOCKS[cur].replaceable) return;
    if (y < 0 || y >= HEIGHT) return;
    const def = BLOCKS[blockId];
    // support for plants & torches
    if ((def.render === R_CROSS || blockId === B.torch) && !B_SOLID[w.getBlock(x, y - 1, z)]) return;
    // don't place inside entities
    if (def.solid) {
      if (x + 1 > this.x - this.hw && x < this.x + this.hw && y + 1 > this.y && y < this.y + this.h && z + 1 > this.z - this.hw && z < this.z + this.hw) return;
      for (const e of g.entities.list) if (!e.dead && x + 1 > e.x - e.hw && x < e.x + e.hw && y + 1 > e.y && y < e.y + e.h && z + 1 > e.z - e.hw && z < e.z + e.hw) return;
    }
    if (FRONT_TEX[blockId] >= 0) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      w.setFacing(x, y, z, Math.abs(s) > Math.abs(c) ? (s > 0 ? 1 : 3) : (c > 0 ? 0 : 2));
    }
    w.setBlock(x, y, z, blockId);
    if (blockId === B.chest) w.setContainer(x, y, z, { type: 'chest', items: new Array(27).fill(null) });
    if (blockId === B.furnace) w.setContainer(x, y, z, { type: 'furnace', input: null, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0 });
    audio.play('place', [x + 0.5, y + 0.5, z + 0.5], 0.8, def.sound === 'wood' ? 1.3 : def.sound === 'stone' ? 0.9 : 1.1);
    audio.play('step_' + def.sound, [x + 0.5, y + 0.5, z + 0.5], 0.7);
    this.swingT = 1;
    if (this.mode !== 'creative') this.inventory.consumeHeld();
    Bus.emit('blockPlaced', blockId, x, y, z);
  }
  attack(e) {
    const held = this.inventory.held, def = held ? ITEMS[held.id] : null;
    let dmg = def && def.tool ? def.tool.damage : 1;
    const crit = !this.onGround && this.vy < 0 && !this.inWater;
    if (crit) dmg *= 1.5;
    this.swingT = 1; this.attackCool = def && def.tool && def.tool.type === 'sword' ? 0.45 : 0.6;
    if (e.isNpc) { e.waveT = 1.2; audio.play('npc', [e.x, e.y + 1.6, e.z]); return; }
    if (e.damage(dmg, this, this.sprint ? 1.6 : 1)) {
      if (crit) { audio.play('crit', null, 0.7); this.game.particles.sparkle(e.x, e.y + e.h * 0.7, e.z, [1, 1, 0.7], 10, 3, 0.07); }
      if (def && def.tool) this.wearHeld(def.tool.type === 'sword' ? 1 : 2);
      this.exhaust += 0.1;
      if (this.sprint) this.sprint = false;
    }
  }
}
function g_toast(msg) { if (window.GAME) window.GAME.ui.toast(msg, '', 'warn'); }
