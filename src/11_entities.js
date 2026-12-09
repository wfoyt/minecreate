// ============================================================================
//  11_entities.js — physics, mobs, AI, NPCs, items, projectiles, boss
// ============================================================================

const GRAVITY = 28;

function aabbHitsWorld(world, x0, y0, z0, x1, y1, z1) {
  for (let y = Math.floor(y0); y <= Math.floor(y1 - 1e-6); y++)
    for (let z = Math.floor(z0); z <= Math.floor(z1 - 1e-6); z++)
      for (let x = Math.floor(x0); x <= Math.floor(x1 - 1e-6); x++)
        if (B_SOLID[world.getBlock(x, y, z)]) return true;
  return false;
}
function aabbTouches(world, e, pred) {
  for (let y = Math.floor(e.y); y <= Math.floor(e.y + e.h - 0.01); y++)
    for (let z = Math.floor(e.z - e.hw); z <= Math.floor(e.z + e.hw); z++)
      for (let x = Math.floor(e.x - e.hw); x <= Math.floor(e.x + e.hw); x++) {
        const id = world.getBlock(x, y, z);
        if (pred(id, x, y, z)) return id;
      }
  return 0;
}

// move with axis-separated collision. returns flags
function moveEntity(world, e, dx, dy, dz) {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.45) || 1;
  let hitX = false, hitY = false, hitZ = false, ground = false;
  dx /= steps; dy /= steps; dz /= steps;
  const eps = 1e-4;
  for (let s = 0; s < steps; s++) {
    // Y
    if (dy) {
      e.y += dy;
      if (aabbHitsWorld(world, e.x - e.hw, e.y, e.z - e.hw, e.x + e.hw, e.y + e.h, e.z + e.hw)) {
        if (dy < 0) { e.y = Math.floor(e.y) + 1 + eps; ground = true; }
        else e.y = Math.floor(e.y + e.h) - e.h - eps;
        hitY = true; dy = 0;
      }
    }
    if (dx) {
      e.x += dx;
      if (aabbHitsWorld(world, e.x - e.hw, e.y, e.z - e.hw, e.x + e.hw, e.y + e.h, e.z + e.hw)) {
        // step-up (for player & mobs) when on ground
        if (e.stepUp && e.onGround && !aabbHitsWorld(world, e.x - e.hw, e.y + 0.6, e.z - e.hw, e.x + e.hw, e.y + e.h + 0.6, e.z + e.hw) && e.stepUp(dx, 0)) { }
        else {
          if (dx > 0) e.x = Math.floor(e.x + e.hw) - e.hw - eps; else e.x = Math.floor(e.x - e.hw) + 1 + e.hw + eps;
          hitX = true; dx = 0;
        }
      }
    }
    if (dz) {
      e.z += dz;
      if (aabbHitsWorld(world, e.x - e.hw, e.y, e.z - e.hw, e.x + e.hw, e.y + e.h, e.z + e.hw)) {
        if (e.stepUp && e.onGround && !aabbHitsWorld(world, e.x - e.hw, e.y + 0.6, e.z - e.hw, e.x + e.hw, e.y + e.h + 0.6, e.z + e.hw) && e.stepUp(0, dz)) { }
        else {
          if (dz > 0) e.z = Math.floor(e.z + e.hw) - e.hw - eps; else e.z = Math.floor(e.z - e.hw) + 1 + e.hw + eps;
          hitZ = true; dz = 0;
        }
      }
    }
  }
  return { hitX, hitY, hitZ, ground };
}

// ---------------------------------------------------------------------------
const MOB_TYPES = {
  bloomhog: { name: 'Bloomhog', hp: 10, speed: 2.0, kind: 'passive', drops: [['raw_ham', 1, 3]], dims: [0] },
  woolback: { name: 'Woolback', hp: 8, speed: 1.9, kind: 'passive', drops: [['wool_white', 1, 2], ['raw_mutton', 1, 2]], dims: [0] },
  cluckling: { name: 'Cluckling', hp: 4, speed: 1.8, kind: 'passive', drops: [['feather', 0, 2], ['raw_poultry', 1, 1]], dims: [0], slowFall: true },
  mossdeer: { name: 'Mossdeer', hp: 12, speed: 2.6, kind: 'passive', skittish: true, drops: [['raw_venison', 1, 3]], dims: [0] },
  husk: { name: 'Husk', hp: 20, speed: 2.4, kind: 'melee', dmg: 3, drops: [['bone', 0, 2], ['coal', 0, 1]], dims: [0] },
  bonearcher: { name: 'Bone Archer', hp: 18, speed: 2.3, kind: 'ranged', dmg: 3, drops: [['bone', 0, 2], ['arrow', 0, 3]], dims: [0] },
  gloomspider: { name: 'Gloomspider', hp: 16, speed: 3.3, kind: 'melee', dmg: 2.5, leap: true, drops: [['string', 0, 3]], dims: [0] },
  wisp: { name: 'Blazing Wisp', hp: 20, speed: 2.5, kind: 'flyranged', dmg: 5, drops: [['wisp_essence', 1, 2]], dims: [1], fireproof: true },
  crawler: { name: 'Magma Crawler', hp: 14, speed: 2.8, kind: 'melee', dmg: 4, drops: [['coal', 0, 2]], dims: [1], fireproof: true },
  brute: { name: 'Ashen Brute', hp: 50, speed: 1.7, kind: 'melee', dmg: 8, knock: 1.8, drops: [['raw_sunfire', 1, 2]], dims: [1], fireproof: true },
  drifter: { name: 'Void Drifter', hp: 20, speed: 2.6, kind: 'flymelee', dmg: 4, drops: [['string', 0, 2]], dims: [2] },
  warden: { name: 'The Voidwarden', hp: 320, speed: 4, kind: 'boss', dmg: 8, drops: [['void_heart', 1, 1]], dims: [2], fireproof: true },
  crystal: { name: 'Anchor Crystal', hp: 1, speed: 0, kind: 'crystal', drops: [], dims: [2] },
};

class Entity {
  constructor(game, x, y, z) {
    this.game = game; this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0; this.yaw = 0; this.onGround = false;
    this.hw = 0.3; this.h = 1.8; this.dead = false; this.remove = false; this.age = 0;
    this.inWater = false; this.inLava = false;
  }
  dist2(o) { const dx = o.x - this.x, dy = o.y - this.y, dz = o.z - this.z; return dx * dx + dy * dy + dz * dz; }
  physics(dt, fly = false) {
    const w = this.game.world;
    this.inWater = !!aabbTouches(w, this, id => id === B.water);
    this.inLava = !!aabbTouches(w, this, id => id === B.lava);
    if (!fly) {
      if (this.inWater || this.inLava) { this.vy -= GRAVITY * 0.25 * dt; this.vy *= Math.pow(0.4, dt * 4); if (this.vy < -3) this.vy = -3; }
      else this.vy -= GRAVITY * dt * (this.slowFall && this.vy < 0 ? 0.35 : 1);
      if (this.vy < -40) this.vy = -40;
    }
    const r = moveEntity(w, this, this.vx * dt, this.vy * dt, this.vz * dt);
    if (r.hitY) { if (this.vy < 0) this.onGround = true; this.landVy = this.vy; this.vy = 0; } else this.onGround = false;
    this.hitWall = r.hitX || r.hitZ;
    return r;
  }
}

// ---------------------------------------------------------------------------
class Mob extends Entity {
  constructor(game, type, x, y, z) {
    super(game, x, y, z);
    this.type = type; this.T = MOB_TYPES[type] || { hp: 20, speed: 2, kind: 'npc' };
    const model = buildModel(type, game.R);
    this.model = model; this.mesh = model.root; this.parts = model.parts;
    game.R.scene.add(this.mesh);
    this.hw = model.def.w / 2; this.h = model.def.h;
    this.maxHp = this.T.hp; this.hp = this.maxHp;
    this.walk = 0; this.walkAmt = 0; this.headYaw = 0; this.headPitch = 0;
    this.state = 'idle'; this.stateT = Math.random() * 3; this.target = null; this.cool = 0;
    this.hurtT = 0; this.deathT = 0; this.flash = 0; this.fly = !!model.def.fly;
    this.yaw = Math.random() * Math.PI * 2; this.bodyYaw = this.yaw;
    this.soundT = 3 + Math.random() * 8;
    this.light = 1; this.slowFall = this.T.slowFall;
    this.stepUp = null;
    this.anim = 0;
  }
  get isHostile() { return ['melee', 'ranged', 'flyranged', 'flymelee', 'boss'].includes(this.T.kind); }
  damage(amount, src, knock = 1) {
    if (this.dead || this.invuln) return false;
    if (this.hurtT > 0.35) return false;
    this.hp -= amount; this.hurtT = 0.5; this.flash = 0.25;
    const g = this.game;
    audio.play('hit', [this.x, this.y + 1, this.z]);
    if (src) {
      const dx = this.x - src.x, dz = this.z - src.z, d = Math.hypot(dx, dz) || 1;
      const k = (this.T.kind === 'boss' ? 0.2 : 1) * knock;
      this.vx += dx / d * 7 * k; this.vz += dz / d * 7 * k; if (!this.fly) this.vy = Math.max(this.vy, 5.5 * k);
      if (this.T.kind === 'passive') { this.state = 'flee'; this.stateT = 5; this.fleeFrom = src; }
      else this.target = src.isPlayer ? src : this.target;
    }
    g.particles.sparkle(this.x, this.y + this.h * 0.6, this.z, [1, 0.3, 0.3], 4, 2, 0.06);
    if (this.hp <= 0) this.die(src);
    return true;
  }
  die(src) {
    this.dead = true; this.deathT = 0;
    const g = this.game;
    for (const [key, lo, hi] of (this.T.drops || [])) {
      let n = lo + Math.floor(Math.random() * (hi - lo + 1));
      if (key === 'wisp_essence' && n < 1) n = 1;
      if (n > 0) g.entities.dropItem(I[key] ?? B[key], n, this.x, this.y + 0.5, this.z);
    }
    Bus.emit('mobKilled', this.type, this);
    if (this.T.kind !== 'boss') audio.play(this.type, [this.x, this.y, this.z], 0.8, 0.8);
  }
  updateLight(day) { this.light = this.game.world.lightAt(this.x, this.y + this.h * 0.6, this.z, day); }
  render(dt) {
    const m = this.mesh;
    m.position.set(this.x, this.y, this.z);
    this.bodyYaw = angleLerp(this.bodyYaw, this.yaw, Math.min(1, dt * 8));
    m.rotation.y = this.bodyYaw;
    const L = this.light;
    const fl = this.flash > 0 ? 1 : 0;
    for (const mat of this.model.mats) {
      if (!mat.uniforms) continue;
      mat.uniforms.uLight.value.setRGB(L, L, L);
      mat.uniforms.uFlash.value.setRGB(fl ? 1 : 0, 0, 0);
    }
    if (this.dead) {
      this.deathT += dt;
      if (this.fly) { const s = Math.max(0.01, 1 - this.deathT * 2); m.scale.setScalar(s); m.rotation.y += dt * 10; }
      else { m.rotation.z = Math.min(Math.PI / 2, this.deathT * 5); }
      if (this.deathT > 0.6 && !this.poofed) { this.poofed = true; this.game.particles.poof(this.x, this.y + 0.3, this.z, 16); }
      if (this.deathT > 0.75) this.remove = true;
    }
    this.animate(dt);
  }
  animate(dt) {
    const P = this.parts, t = this.anim += dt;
    const sw = Math.sin(this.walk) * this.walkAmt;
    const hy = clamp(angleLerp(0, this.headYaw, 1), -1, 1);
    const set = (n, x, y, z) => { const p = P[n]; if (p) p.rotation.set(x, y, z); };
    switch (this.type) {
      case 'bloomhog': case 'woolback': case 'mossdeer': {
        const a = this.type === 'mossdeer' ? 0.9 : 0.75;
        set('legFR', sw * a, 0, 0); set('legBL', sw * a, 0, 0); set('legFL', -sw * a, 0, 0); set('legBR', -sw * a, 0, 0);
        const graze = this.state === 'graze' ? Math.min(1, this.stateT * 2) : 0;
        if (this.type === 'mossdeer') { set('neck', -0.35 + graze * 1.4 + this.headPitch * 0.4, hy * 0.6, 0); set('head', 0.1, 0, 0); set('tail', -0.4 + Math.sin(t * 9) * 0.2 * (1 - this.walkAmt), 0, 0); }
        else set('head', this.headPitch + graze * 0.9 + Math.sin(t * 1.3) * 0.03, hy, 0);
        if (this.type === 'bloomhog') { set('tail', 0.3, Math.sin(t * 12) * 0.5, 0); set('earR', 0, 0, -0.2 + Math.sin(t * 2.2) * 0.1); set('earL', 0, 0, 0.2 - Math.sin(t * 2.5) * 0.1); }
        if (this.parts.body) this.parts.body.position.y = (this.model.def.parts[0].at[1] + Math.abs(Math.sin(this.walk)) * this.walkAmt * 0.6) / 16;
        break;
      }
      case 'cluckling': {
        set('legR', sw * 1.1, 0, 0); set('legL', -sw * 1.1, 0, 0);
        const flap = (!this.onGround ? Math.sin(t * 30) * 0.9 + 0.9 : Math.max(0, Math.sin(t * 2)) * 0.1);
        set('wingR', 0, 0, flap); set('wingL', 0, 0, -flap);
        set('head', this.headPitch + (this.state === 'graze' ? Math.max(0, Math.sin(t * 8)) * 0.8 : 0) + Math.sin(this.walk * 2) * 0.15 * this.walkAmt, hy, 0);
        set('tail', 0.3 + Math.sin(t * 3) * 0.05, 0, 0);
        break;
      }
      case 'husk': case 'bonearcher': case 'maren': case 'bram': case 'wren': case 'ashka': case 'aurelian': case 'player': {
        set('legR', sw * 0.9, 0, 0); set('legL', -sw * 0.9, 0, 0);
        set('head', this.headPitch, hy, 0);
        const breathe = Math.sin(t * 1.6) * 0.03;
        if (this.type === 'husk') {
          const reach = -1.35 + Math.sin(t * 2) * 0.06 + (this.attackAnim > 0 ? -Math.sin(this.attackAnim * Math.PI * 3) * 0.6 : 0);
          set('armR', reach, 0.08, 0); set('armL', reach + 0.05, -0.08, 0);
          if (P.body) P.body.rotation.z = Math.sin(this.walk * 0.5) * 0.06;
        } else if (this.type === 'bonearcher') {
          const aim = this.aiming || 0;
          set('armR', lerp(-sw * 0.8, -1.5, aim), lerp(0, -0.1, aim), 0); set('armL', lerp(sw * 0.8, -1.5, aim), lerp(0, 0.5, aim), 0);
        } else {
          const talk = this.talking ? Math.sin(t * 6) * 0.25 : 0;
          const wave = this.waveT > 0 ? Math.sin(t * 12) * 0.4 : 0;
          set('armR', -sw * 0.8 + breathe + talk * 0.5, 0, 0.05 + (this.waveT > 0 ? Math.PI * 0.85 + wave : 0));
          set('armL', sw * 0.8 - breathe - talk, 0, -0.05);
          if (this.type === 'aurelian') this.mesh.position.y += Math.sin(t * 1.5) * 0.15 + 0.2;
        }
        break;
      }
      case 'gloomspider': {
        for (let i = 0; i < 4; i++) for (const s of ['L', 'R']) {
          const ph = this.walk * 1.5 + i * Math.PI / 2 + (s === 'L' ? Math.PI : 0);
          const sgn = s === 'L' ? 1 : -1;
          set(`leg${i}${s}`, 0, Math.sin(ph) * 0.35 * this.walkAmt + (i - 1.5) * 0.35 * sgn, sgn * (0.5 + Math.max(0, Math.cos(ph)) * 0.35 * this.walkAmt));
          set(`leg${i}${s}b`, 0, 0, -sgn * 0.9);
        }
        set('head', this.headPitch * 0.5, hy * 0.5, 0);
        if (P.body) P.body.rotation.x = Math.sin(t * 2) * 0.04;
        break;
      }
      case 'wisp': {
        this.mesh.position.y += Math.sin(t * 2.5) * 0.15;
        for (let i = 0; i < 4; i++) { const a = t * 2.2 + i * Math.PI / 2; const p = P['shard' + i]; if (p) { p.position.set(Math.cos(a) * 0.05, Math.sin(t * 3 + i) * 0.1 - 0.1, Math.sin(a) * 0.05); p.rotation.set(0, -a, 0.3); } }
        set('core', 0, Math.sin(t) * 0.2, 0); set('tail', Math.sin(t * 5) * 0.2, 0, Math.cos(t * 4) * 0.2);
        if (Math.random() < dt * 20) this.game.particles.flame(this.x + (Math.random() - 0.5) * 0.4, this.y + 0.7, this.z + (Math.random() - 0.5) * 0.4);
        break;
      }
      case 'crawler': {
        for (let i = 0; i < 3; i++) for (const s of ['L', 'R']) { const ph = this.walk * 2 + i * 2 + (s === 'L' ? Math.PI : 0); set(`leg${i}${s}`, 0, Math.sin(ph) * 0.4 * this.walkAmt, (s === 'L' ? 1 : -1) * (0.3 + Math.max(0, Math.cos(ph)) * 0.3 * this.walkAmt)); }
        set('mandR', 0, Math.sin(t * 8) * 0.2 + 0.1, 0); set('mandL', 0, -Math.sin(t * 8) * 0.2 - 0.1, 0);
        break;
      }
      case 'brute': {
        set('legR', sw * 0.6, 0, 0); set('legL', -sw * 0.6, 0, 0);
        const slam = this.attackAnim > 0 ? Math.sin(this.attackAnim * Math.PI * 2) : 0;
        set('armR', -sw * 0.5 - slam * 2.2, 0, 0.1); set('armL', sw * 0.5 - slam * 2.2, 0, -0.1);
        set('head', this.headPitch * 0.5, hy * 0.5, 0);
        if (P.body) P.body.rotation.x = 0.15 + slam * 0.3;
        break;
      }
      case 'drifter': {
        this.mesh.position.y += Math.sin(t * 1.8) * 0.2;
        const pulse = 1 + Math.sin(t * 3) * 0.08;
        if (P.bell) P.bell.scale.set(pulse, 2 - pulse, pulse);
        for (let i = 0; i < 6; i++) { set('ten' + i, Math.sin(t * 3 + i) * 0.35, 0, Math.cos(t * 2.5 + i * 1.3) * 0.35); set('tenb' + i, Math.sin(t * 3 + i + 1) * 0.5, 0, Math.cos(t * 2.5 + i + 1) * 0.5); }
        break;
      }
      case 'warden': {
        this.mesh.position.y += Math.sin(t * 1.2) * 0.4;
        set('ring', Math.sin(t * 0.7) * 0.3, t * 0.8, Math.cos(t * 0.5) * 0.3);
        const lunge = this.attackAnim > 0 ? Math.sin(this.attackAnim * Math.PI) : 0;
        set('armR', Math.sin(t * 1.3) * 0.2 - lunge * 1.6, 0, -0.25 + Math.sin(t) * 0.1);
        set('armL', Math.sin(t * 1.3 + 1) * 0.2 - lunge * 1.6, 0, 0.25 - Math.sin(t) * 0.1);
        set('tailA', Math.sin(t * 2) * 0.2, 0, Math.cos(t * 1.7) * 0.2); set('tailB', Math.sin(t * 2 + 1) * 0.4, 0, 0);
        set('core', this.headPitch * 0.4, hy * 0.6, 0);
        for (const n of ['crownA', 'crownB', 'crownC']) if (P[n]) P[n].scale.y = 1 + Math.sin(t * 4 + n.length) * 0.08;
        break;
      }
      case 'crystal': {
        this.mesh.position.y += Math.sin(t * 2) * 0.25;
        set('gem', t * 1.2, t * 1.6, 0); set('cage', -t * 0.6, t * 0.4, t * 0.3);
        break;
      }
    }
    if (this.attackAnim > 0) this.attackAnim = Math.max(0, this.attackAnim - dt * 2.5);
    if (this.waveT > 0) this.waveT -= dt;
  }

  // --------------- AI ---------------
  update(dt, day) {
    this.age += dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.cool > 0) this.cool -= dt;
    if (this.dead) { this.vx *= 0.8; this.vz *= 0.8; this.physics(dt, this.fly); return; }
    const g = this.game, pl = g.player, T = this.T;
    let mx = 0, mz = 0, speed = T.speed, wantJump = false;
    const toP = pl && !pl.dead && g.world === pl.world ? Math.sqrt(this.dist2(pl)) : 999;
    this.stateT -= dt;
    // ambient sounds
    this.soundT -= dt;
    if (this.soundT < 0) { this.soundT = 6 + Math.random() * 10; if (toP < 20 && T.kind !== 'crystal') audio.play(this.type, [this.x, this.y + 1, this.z], 0.6); }
    // fire & lava
    if (this.inLava && !T.fireproof) this.damage(4, null, 0);

    // look at player when near
    const lookP = toP < 8 && T.kind !== 'crystal';
    let targetHeadYaw = 0, targetPitch = 0;
    if (lookP) {
      const dx = pl.x - this.x, dz = pl.z - this.z;
      targetHeadYaw = -angleLerp(0, Math.atan2(dx, dz) - this.yaw, 1);
      targetHeadYaw = clamp(-targetHeadYaw, -1.1, 1.1);
      targetPitch = clamp(-Math.atan2(pl.y + 1.5 - (this.y + this.h * 0.85), Math.hypot(dx, dz)), -0.6, 0.6);
    }

    switch (T.kind) {
      case 'passive': {
        if (this.state === 'flee' && this.stateT > 0 && this.fleeFrom) {
          const dx = this.x - this.fleeFrom.x, dz = this.z - this.fleeFrom.z;
          this.yaw = Math.atan2(dx, dz) + Math.sin(this.age * 3) * 0.4; speed *= 2.0; mx = 1;
          if (Math.random() < dt * 3) g.particles.add({ x: this.x, y: this.y + 0.1, z: this.z, vy: 0.5, life: 0.5, size: 0.08, layer: -2, r: 0.8, gg: 0.75, b: 0.7, a: 0.5 });
        } else if (T.skittish && toP < 6 && pl.sneak === false && pl.moving) { this.state = 'flee'; this.stateT = 3; this.fleeFrom = pl; }
        else {
          if (this.stateT <= 0) {
            const r = Math.random();
            if (r < 0.45) { this.state = 'wander'; this.stateT = 2 + Math.random() * 4; this.yaw += (Math.random() - 0.5) * 2.5; }
            else if (r < 0.7) { this.state = 'graze'; this.stateT = 2 + Math.random() * 2; }
            else { this.state = 'idle'; this.stateT = 1 + Math.random() * 4; }
          }
          if (this.state === 'wander') { mx = 1; if (this.hitWall && this.onGround) wantJump = true; if (this.edgeAhead()) { this.yaw += Math.PI * (0.5 + Math.random()); } }
        }
        break;
      }
      case 'melee': case 'ranged': {
        const sees = toP < 20 && pl.mode !== 'creative';
        if (sees) this.target = pl; else if (toP > 28) this.target = null;
        if (this.target) {
          const dx = pl.x - this.x, dz = pl.z - this.z;
          this.yaw = Math.atan2(dx, dz);
          if (T.kind === 'ranged') {
            this.aiming = lerp(this.aiming || 0, toP < 14 ? 1 : 0, dt * 4);
            if (toP > 11) mx = 1; else if (toP < 6) mx = -1;
            if (toP < 15 && this.cool <= 0) { this.cool = 2.2 + Math.random(); g.entities.shoot('arrow', this, pl, T.dmg); audio.play('bow', [this.x, this.y + 1.5, this.z]); }
          } else {
            mx = toP > 1.2 ? 1 : 0; speed *= 1.2;
            if (T.leap && toP < 5 && toP > 2 && this.onGround && this.cool <= 0) { this.vy = 7; const d = Math.hypot(dx, dz); this.vx = dx / d * 7; this.vz = dz / d * 7; this.cool = 2.5; }
            const reach = 1.3 + this.hw;
            if (toP < reach + 0.3 && Math.abs(pl.y - this.y) < 2 && this.cool <= 0) { this.cool = 1.1; this.attackAnim = 1; pl.damage(T.dmg, this, T.knock || 1); }
          }
          if (this.hitWall && this.onGround) wantJump = true;
        } else {
          if (this.stateT <= 0) { this.state = Math.random() < 0.5 ? 'wander' : 'idle'; this.stateT = 2 + Math.random() * 4; this.yaw += (Math.random() - 0.5) * 3; }
          if (this.state === 'wander') { mx = 0.6; if (this.hitWall && this.onGround) wantJump = true; }
        }
        break;
      }
      case 'flyranged': case 'flymelee': {
        const sees = toP < 24 && pl.mode !== 'creative';
        let ty = this.y, tx = this.x, tz = this.z;
        if (sees) {
          const dx = pl.x - this.x, dz = pl.z - this.z;
          this.yaw = Math.atan2(dx, dz);
          if (T.kind === 'flyranged') {
            const ang = this.age * 0.5;
            tx = pl.x + Math.cos(ang) * 8; tz = pl.z + Math.sin(ang) * 8; ty = pl.y + 3.5;
            if (this.cool <= 0 && toP < 22) { this.cool = 2.8 + Math.random() * 1.5; this.burst = 3; }
            if (this.burst > 0 && (this.burstT = (this.burstT || 0) - dt) <= 0) { this.burst--; this.burstT = 0.3; g.entities.shoot('fireball', this, pl, T.dmg); audio.play('fireball', [this.x, this.y + 1, this.z]); }
          } else {
            tx = pl.x; tz = pl.z; ty = pl.y + 0.4;
            if (toP < 1.6 + this.hw && this.cool <= 0) { this.cool = 1.4; this.attackAnim = 1; pl.damage(T.dmg, this); }
          }
        } else {
          if (this.stateT <= 0) { this.stateT = 3 + Math.random() * 4; this.wx = this.x + (Math.random() - 0.5) * 16; this.wz = this.z + (Math.random() - 0.5) * 16; this.wy = this.y + (Math.random() - 0.5) * 4; }
          tx = this.wx ?? this.x; ty = this.wy ?? this.y; tz = this.wz ?? this.z;
        }
        const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z, d = Math.hypot(dx, dy, dz) || 1;
        const sp = d > 0.5 ? speed : 0;
        this.vx = lerp(this.vx, dx / d * sp, dt * 2); this.vy = lerp(this.vy, dy / d * sp, dt * 2); this.vz = lerp(this.vz, dz / d * sp, dt * 2);
        break;
      }
      case 'crystal': { this.vx = this.vy = this.vz = 0; break; }
      case 'boss': { this.bossAI(dt, pl, toP); break; }
      case 'npc': {
        if (this.stateT <= 0 && !this.talking) {
          const r = Math.random();
          if (r < 0.35 && this.home) { this.state = 'stroll'; this.stateT = 2 + Math.random() * 2; const a = Math.random() * Math.PI * 2; this.wx = this.home[0] + Math.cos(a) * 2.5; this.wz = this.home[2] + Math.sin(a) * 2.5; }
          else { this.state = 'idle'; this.stateT = 2 + Math.random() * 4; }
        }
        if (this.state === 'stroll' && !lookP) { const dx = this.wx - this.x, dz = this.wz - this.z; if (Math.hypot(dx, dz) > 0.4) { this.yaw = Math.atan2(dx, dz); mx = 0.5; } }
        if (lookP && toP < 4) { const dx = pl.x - this.x, dz = pl.z - this.z; this.yaw = angleLerp(this.yaw, Math.atan2(dx, dz), dt * 3); }
        if (this.hitWall && this.onGround) wantJump = true;
        break;
      }
    }
    this.headYaw = lerp(this.headYaw, targetHeadYaw, dt * 6);
    this.headPitch = lerp(this.headPitch, targetPitch, dt * 6);

    if (!this.fly) {
      const fx = Math.sin(this.yaw) * mx * speed, fz = Math.cos(this.yaw) * mx * speed;
      const acc = this.onGround ? 10 : 2;
      this.vx = lerp(this.vx, fx, Math.min(1, dt * acc)); this.vz = lerp(this.vz, fz, Math.min(1, dt * acc));
      if (wantJump && this.onGround) this.vy = 8.2;
      if (this.inWater) { this.vy = Math.min(this.vy + 30 * dt, 2.5); }
    }
    const before = [this.x, this.z];
    this.physics(dt, this.fly);
    if (this.onGround && this.landVy < -14 && !this.fly) { this.damage(Math.floor((-this.landVy - 14) / 2), null, 0); }
    this.landVy = 0;
    const moved = Math.hypot(this.x - before[0], this.z - before[1]);
    this.walkAmt = lerp(this.walkAmt, clamp(moved / dt / Math.max(0.1, T.speed || 1), 0, 1), dt * 8);
    this.walk += moved * 4.5;
    if (this.y < -20) { this.remove = true; }
  }
  edgeAhead() {
    const w = this.game.world;
    const ax = Math.floor(this.x + Math.sin(this.yaw) * 0.8), az = Math.floor(this.z + Math.cos(this.yaw) * 0.8);
    const y = Math.floor(this.y);
    for (let k = 1; k <= 3; k++) { const id = w.getBlock(ax, y - k, az); if (B_SOLID[id]) return false; if (id === B.lava || id === B.water) return true; }
    return true;
  }

  // ---------------- Voidwarden ----------------
  bossAI(dt, pl, toP) {
    const g = this.game, B_ = g.boss;
    const home = [0.5, VOID_SURF + 14, 0.5];
    const shielded = g.entities.list.some(e => e.type === 'crystal' && !e.dead);
    this.invuln = shielded;
    this.phaseT = (this.phaseT || 0) + dt;
    if (!this.phase) this.phase = 'hover';
    const enraged = this.hp < this.maxHp * 0.4;
    let tx = home[0] + Math.cos(this.age * 0.3) * 10, ty = home[1], tz = home[2] + Math.sin(this.age * 0.3) * 10;
    if (pl && toP < 80) {
      const dx = pl.x - this.x, dz = pl.z - this.z;
      this.yaw = angleLerp(this.yaw, Math.atan2(dx, dz), dt * 2);
      this.headPitch = clamp(-Math.atan2(pl.y + 1.5 - (this.y + 4), Math.hypot(dx, dz)), -0.8, 0.8);
      if (this.phase === 'hover') {
        if (this.cool <= 0) {
          this.cool = enraged ? 1.6 : 2.6;
          const n = enraged ? 3 : (shielded ? 1 : 2);
          for (let i = 0; i < n; i++) setTimeout(() => { if (!this.dead) { g.entities.shoot('orb', this, pl, enraged ? 6 : 5); audio.play('orb', [this.x, this.y + 4, this.z]); } }, i * 250);
        }
        this.summonT = (this.summonT || 12) - dt;
        if (this.summonT <= 0) { this.summonT = enraged ? 14 : 20; const n = g.entities.list.filter(e => e.type === 'drifter').length; if (n < 4) for (let i = 0; i < 2; i++) g.entities.spawn('drifter', this.x + (Math.random() - 0.5) * 6, this.y, this.z + (Math.random() - 0.5) * 6); audio.play('warden', [this.x, this.y, this.z], 0.7); }
        if (enraged) {
          this.starT = (this.starT || 4) - dt;
          if (this.starT <= 0) { this.starT = 5; for (let i = 0; i < 6; i++) setTimeout(() => { if (!this.dead) g.entities.spawnProjectile('orb', pl.x + (Math.random() - 0.5) * 8, pl.y + 18, pl.z + (Math.random() - 0.5) * 8, 0, -10, 0, this, 5); }, i * 180); }
        }
        if (!shielded && this.phaseT > (enraged ? 7 : 10)) { this.phase = 'dive'; this.phaseT = 0; audio.play('warden', [this.x, this.y, this.z]); g.ui.toast('The Voidwarden descends!', 'Strike it while it is grounded', 'warn'); }
      } else if (this.phase === 'dive') {
        tx = pl.x; tz = pl.z; ty = VOID_SURF + 2;
        if (this.y < VOID_SURF + 4 || this.phaseT > 3) {
          this.phase = 'grounded'; this.phaseT = 0; this.attackAnim = 1;
          g.shake(0.8); audio.play('explode', [this.x, this.y, this.z], 0.7);
          g.particles.poof(this.x, this.y, this.z, 40, [0.6, 0.3, 0.9]);
          if (toP < 6) pl.damage(7, this, 2);
        }
      } else if (this.phase === 'grounded') {
        tx = this.x; tz = this.z; ty = Math.max(VOID_SURF + 2, this.y);
        if (this.phaseT > 6) { this.phase = 'hover'; this.phaseT = 0; }
        if (this.cool <= 0 && toP < 7) { this.cool = 1.8; this.attackAnim = 1; pl.damage(6, this, 1.5); }
      }
    }
    const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z, d = Math.hypot(dx, dy, dz) || 1;
    const sp = this.phase === 'dive' ? 16 : (this.phase === 'grounded' ? 0 : 5);
    this.vx = lerp(this.vx, dx / d * Math.min(sp, d * 2), dt * 2); this.vy = lerp(this.vy, dy / d * Math.min(sp, d * 2), dt * 2); this.vz = lerp(this.vz, dz / d * Math.min(sp, d * 2), dt * 2);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.fly = true;
    if (Math.random() < dt * 30) g.particles.add({ x: this.x + (Math.random() - 0.5) * 4, y: this.y + 2 + Math.random() * 6, z: this.z + (Math.random() - 0.5) * 4, vy: -1, life: 1.2, size: 0.12, layer: -1, r: 0.7, gg: 0.4, b: 1, glow: 1 });
    // shield visual
    if (this.shieldMesh) { this.shieldMesh.visible = shielded; this.shieldMesh.rotation.y += dt * 0.5; this.shieldMesh.rotation.x += dt * 0.3; }
  }
}

// ---------------------------------------------------------------------------
class ItemDrop extends Entity {
  constructor(game, stack, x, y, z) {
    super(game, x, y, z);
    this.stack = stack; this.hw = 0.125; this.h = 0.25; this.pickDelay = 0.6; this.spin = Math.random() * 6;
    const def = ITEMS[stack.id];
    let mesh;
    if (def && def.block !== undefined && BLOCKS[def.block].render !== R_CROSS && BLOCKS[def.block].render !== R_TORCH) {
      mesh = new THREE.Mesh(blockItemGeometry(def.block), game.R.matDrop);
      mesh.scale.setScalar(0.26);
      const self = this;
      mesh.onBeforeRender = () => { const L = self.light; game.R.matDrop.uniforms.uSkyColor.value.setRGB(L, L, L); game.R.matDrop.uniformsNeedUpdate = true; };
    } else {
      const name = def && def.block !== undefined ? null : def.icon;
      if (name) { mesh = new THREE.Mesh(itemExtrudedGeometry(name), game.R.makeEntityMat(null, { vcolor: true, double: true })); mesh.scale.setScalar(0.45); }
      else { mesh = new THREE.Mesh(blockItemGeometry(def.block), game.R.matDrop); mesh.scale.setScalar(0.45); const self = this; mesh.onBeforeRender = () => { const L = self.light; game.R.matDrop.uniforms.uSkyColor.value.setRGB(L, L, L); game.R.matDrop.uniformsNeedUpdate = true; }; }
    }
    this.group = new THREE.Group(); this.group.add(mesh); this.inner = mesh;
    if (stack.count > 1) { const m2 = mesh.clone(); m2.position.set(0.08, 0.05, 0.06); m2.scale.copy(mesh.scale); this.group.add(m2); }
    game.R.scene.add(this.group);
    this.mesh = this.group; this.light = 1;
    this.vx = (Math.random() - 0.5) * 3; this.vy = 4; this.vz = (Math.random() - 0.5) * 3;
  }
  update(dt, day) {
    this.age += dt; this.pickDelay -= dt;
    this.physics(dt);
    if (this.onGround) { this.vx *= Math.pow(0.02, dt); this.vz *= Math.pow(0.02, dt); }
    if (this.inWater) this.vy = Math.min(this.vy + 34 * dt, 1.5);
    if (this.age > 300 || this.y < -20) this.remove = true;
    this.light = this.game.world.lightAt(this.x, this.y + 0.2, this.z, day);
    const pl = this.game.player;
    if (this.pickDelay <= 0 && pl && !pl.dead) {
      const dx = pl.x - this.x, dy = pl.y + 0.8 - this.y, dz = pl.z - this.z, d = Math.hypot(dx, dy, dz);
      if (d < 2.2) {
        const left = pl.inventory.add(this.stack.id, this.stack.count, this.stack);
        if (left < this.stack.count) {
          Bus.emit('pickup', this.stack.id, this.stack.count - left);
          audio.play('pop', null, 0.5);
          this.stack.count = left;
          if (left <= 0) { this.remove = true; this.collectAnim = { x: this.x, y: this.y, z: this.z }; }
        }
      }
    }
    // merge nearby
    if ((this.age * 10 | 0) % 10 === 0) for (const o of this.game.entities.items) if (o !== this && !o.remove && o.stack.id === this.stack.id && !o.stack.dur && this.dist2(o) < 1 && this.stack.count + o.stack.count <= maxStack(o.stack.id)) { this.stack.count += o.stack.count; o.remove = true; }
  }
  render(dt) {
    this.spin += dt * 1.6;
    this.group.position.set(this.x, this.y + 0.2 + Math.sin(this.age * 2.5) * 0.06, this.z);
    this.group.rotation.y = this.spin;
    const m = this.inner.material;
    if (m.uniforms && m.uniforms.uLight) m.uniforms.uLight.value.setRGB(this.light, this.light, this.light);
  }
}

// ---------------------------------------------------------------------------
class Projectile extends Entity {
  constructor(game, kind, x, y, z, vx, vy, vz, owner, dmg) {
    super(game, x, y, z);
    this.kind = kind; this.vx = vx; this.vy = vy; this.vz = vz; this.owner = owner; this.dmg = dmg; this.hw = 0.1; this.h = 0.2;
    let mesh;
    if (kind === 'arrow') {
      mesh = new THREE.Mesh(itemExtrudedGeometry('arrow'), game.R.makeEntityMat(null, { vcolor: true, double: true }));
      mesh.scale.setScalar(0.7);
      const g = new THREE.Group(); mesh.rotation.set(0, Math.PI / 2, -Math.PI / 4 * 3); g.add(mesh); mesh = g;
    } else {
      const col = kind === 'fireball' ? new THREE.Color(1, 0.55, 0.12) : new THREE.Color(0.7, 0.35, 1);
      const m = game.R.makeEntityMat(null, { glow: 1 }); m.uniforms.uEmissive.value.copy(col).multiplyScalar(1.2);
      mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(kind === 'orb' ? 0.35 : 0.22, 0), m);
    }
    this.mesh = mesh; game.R.scene.add(mesh);
    this.life = kind === 'arrow' ? 12 : 6; this.stuck = false;
  }
  update(dt) {
    this.age += dt;
    if (this.age > this.life) { this.remove = true; return; }
    if (this.stuck) return;
    const g = this.game, w = g.world;
    if (this.kind === 'arrow') this.vy -= GRAVITY * 0.7 * dt;
    if (this.kind === 'orb' && this.owner && this.owner.type === 'warden' && g.player && this.age < 1.5) {
      const p = g.player, dx = p.x - this.x, dy = p.y + 1 - this.y, dz = p.z - this.z, d = Math.hypot(dx, dy, dz) || 1;
      this.vx = lerp(this.vx, dx / d * 11, dt * 1.5); this.vy = lerp(this.vy, dy / d * 11, dt * 1.5); this.vz = lerp(this.vz, dz / d * 11, dt * 1.5);
    }
    const sp = Math.hypot(this.vx, this.vy, this.vz);
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt, nz = this.z + this.vz * dt;
    const hit = w.raycast(this.x, this.y, this.z, this.vx / sp, this.vy / sp, this.vz / sp, sp * dt);
    // entity hits
    const targets = this.owner && this.owner.isPlayer ? g.entities.list : [g.player];
    for (const e of targets) {
      if (!e || e === this.owner || e.dead || (e.isNpc)) continue;
      if (nx > e.x - e.hw - 0.2 && nx < e.x + e.hw + 0.2 && ny > e.y - 0.1 && ny < e.y + e.h + 0.2 && nz > e.z - e.hw - 0.2 && nz < e.z + e.hw + 0.2) {
        if (e.isPlayer) e.damage(this.dmg, this.owner, 0.6); else e.damage(this.dmg, this.owner, 0.6);
        this.impact(); return;
      }
    }
    if (hit) {
      this.x = this.x + this.vx / sp * hit.t; this.y = this.y + this.vy / sp * hit.t; this.z = this.z + this.vz / sp * hit.t;
      if (this.kind === 'arrow') { this.stuck = true; this.life = this.age + 8; audio.play('arrow_hit', [this.x, this.y, this.z], 0.6); }
      else this.impact();
      return;
    }
    this.x = nx; this.y = ny; this.z = nz;
    if (this.kind === 'fireball' && Math.random() < 0.7) g.particles.flame(this.x, this.y, this.z);
    if (this.kind === 'orb' && Math.random() < 0.8) g.particles.add({ x: this.x, y: this.y, z: this.z, life: 0.5, size: 0.12, layer: -1, r: 0.7, gg: 0.4, b: 1, glow: 1, grow: -0.2 });
  }
  impact() {
    const g = this.game;
    this.remove = true;
    if (this.kind === 'fireball') { g.particles.sparkle(this.x, this.y, this.z, [1, 0.6, 0.2], 14, 4); audio.play('fire', [this.x, this.y, this.z]); }
    else if (this.kind === 'orb') { g.particles.sparkle(this.x, this.y, this.z, [0.7, 0.4, 1], 18, 5); audio.play('orb', [this.x, this.y, this.z], 0.7, 0.6); const p = g.player; if (p && Math.hypot(p.x - this.x, p.y - this.y, p.z - this.z) < 2.2 && !p.dead) p.damage(this.dmg * 0.5, this.owner); }
    else audio.play('arrow_hit', [this.x, this.y, this.z]);
  }
  render() {
    this.mesh.position.set(this.x, this.y, this.z);
    if (this.kind === 'arrow') { if (!this.stuck) { this.mesh.rotation.y = Math.atan2(this.vx, this.vz); this.mesh.rotation.x = -Math.atan2(this.vy, Math.hypot(this.vx, this.vz)); } }
    else { this.mesh.rotation.x += 0.1; this.mesh.rotation.y += 0.13; }
  }
}

// ---------------------------------------------------------------------------
class EntityManager {
  constructor(game) { this.game = game; this.list = []; this.items = []; this.projectiles = []; this.spawnT = 0; this.beams = []; }
  clear() {
    for (const e of [...this.list, ...this.items, ...this.projectiles]) this.game.R.scene.remove(e.mesh);
    for (const b of this.beams) this.game.R.scene.remove(b.mesh);
    this.list = []; this.items = []; this.projectiles = []; this.beams = [];
  }
  spawn(type, x, y, z) {
    const m = new Mob(this.game, type, x, y, z);
    this.list.push(m);
    if (type === 'warden') {
      const sm = this.game.R.makeEntityMat(null, { glow: 1, transparent: true, opacity: 0.22, double: true, depthWrite: false });
      sm.uniforms.uEmissive.value.setRGB(0.5, 0.2, 0.9);
      m.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), sm);
      m.shieldMesh.position.y = 4.9; m.mesh.add(m.shieldMesh);
    }
    return m;
  }
  spawnNpc(id, x, y, z, home) {
    const m = new Mob(this.game, id, x, y, z);
    m.T = { name: NPCS[id].name, hp: 9999, speed: 1.4, kind: 'npc' };
    m.isNpc = true; m.npcId = id; m.home = home || [x, y, z]; m.invuln = true; m.hp = 9999;
    // name tag sprite
    m.tag = makeNameTag(NPCS[id].name, NPCS[id].title);
    m.tag.position.set(0, m.h + 0.55, 0); m.mesh.add(m.tag);
    m.marker = makeMarker();
    m.marker.position.set(0, m.h + 1.05, 0); m.mesh.add(m.marker);
    this.list.push(m);
    return m;
  }
  dropItem(id, count, x, y, z, stack) {
    if (!id && id !== 0) return;
    const s = stack || makeStack(id, count);
    if (!stack) s.count = count;
    const d = new ItemDrop(this.game, s, x, y, z);
    this.items.push(d);
    return d;
  }
  shoot(kind, from, to, dmg) {
    const sx = from.x, sy = from.y + (from.type === 'warden' ? 5 : from.h * 0.75), sz = from.z;
    const tx = to.x, ty = to.y + 1.2, tz = to.z;
    const dx = tx - sx, dy = ty - sy, dz = tz - sz, d = Math.hypot(dx, dy, dz) || 1;
    const spd = kind === 'arrow' ? 22 : kind === 'fireball' ? 14 : 9;
    let vy = dy / d * spd;
    if (kind === 'arrow') vy += d * 0.32;
    const inacc = kind === 'arrow' ? 0.06 : 0.03;
    this.spawnProjectile(kind, sx, sy, sz, dx / d * spd + (Math.random() - 0.5) * spd * inacc, vy, dz / d * spd + (Math.random() - 0.5) * spd * inacc, from, dmg);
  }
  spawnProjectile(kind, x, y, z, vx, vy, vz, owner, dmg) { const p = new Projectile(this.game, kind, x, y, z, vx, vy, vz, owner, dmg); this.projectiles.push(p); return p; }

  update(dt, day) {
    const g = this.game;
    for (const e of this.list) {
      if (!g.world.isLoaded(Math.floor(e.x), Math.floor(e.z)) && !e.fly) continue;
      e.update(dt, day); e.updateLight(day); e.render(dt);
      if (e.tag) e.tag.visible = !e.dead && Math.sqrt(e.dist2(g.player)) < 14;
      if (e.marker) { const q = g.story ? g.story.markerFor(e.npcId) : null; e.marker.visible = !!q; if (q) { e.marker.material.map = q === '?' ? MARKER_TEX.q : MARKER_TEX.e; e.marker.position.y = e.h + 1.05 + Math.sin(e.age * 3) * 0.08; } }
    }
    for (const it of this.items) { it.update(dt, day); it.render(dt); }
    for (const p of this.projectiles) { p.update(dt); p.render(dt); }
    // beams between crystals and boss
    const boss = this.list.find(e => e.type === 'warden' && !e.dead);
    for (const b of this.beams) {
      const c = b.crystal;
      if (!boss || c.dead || c.remove) { b.mesh.visible = false; continue; }
      b.mesh.visible = true;
      const a = new THREE.Vector3(c.x, c.mesh.position.y + 1, c.z), t = new THREE.Vector3(boss.x, boss.mesh.position.y + 4.9, boss.z);
      const mid = a.clone().add(t).multiplyScalar(0.5), len = a.distanceTo(t);
      b.mesh.position.copy(mid); b.mesh.scale.set(1, len, 1);
      b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t.clone().sub(a).normalize());
      b.mesh.material.uniforms.uOpacity.value = 0.55 + Math.sin(g.time * 8 + b.i) * 0.2;
    }
    // removal
    const keep = (arr) => arr.filter(e => { if (e.remove) { g.R.scene.remove(e.mesh); if (e.collectAnim) {} return false; } return true; });
    this.list = keep(this.list); this.items = keep(this.items); this.projectiles = keep(this.projectiles);
    // spawning & despawn
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1; this.spawnCycle(day); }
  }
  spawnCycle(day) {
    const g = this.game, pl = g.player, w = g.world;
    if (!pl) return;
    // despawn
    for (const e of this.list) {
      if (e.isNpc || e.T.kind === 'boss' || e.T.kind === 'crystal') continue;
      const d = Math.sqrt(e.dist2(pl));
      if (d > 72 || (e.isHostile && day > 0.8 && w.dim === DIM_OVERWORLD && d > 24 && w.lightAt(e.x, e.y + 1, e.z, day) > 0.7 && Math.random() < 0.2)) e.remove = true;
    }
    if (!g.settings.mobs) return;
    const count = k => this.list.filter(e => !e.isNpc && (k === 'passive' ? e.T.kind === 'passive' : e.isHostile)).length;
    const tryAt = (minD, maxD) => {
      const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD);
      const x = Math.floor(pl.x + Math.cos(a) * d), z = Math.floor(pl.z + Math.sin(a) * d);
      if (!w.isLoaded(x, z)) return null;
      return [x, z];
    };
    if (w.dim === DIM_OVERWORLD) {
      if (count('passive') < 10 && Math.random() < 0.5) {
        const p = tryAt(24, 48);
        if (p) {
          const y = w.topY(p[0], p[1]);
          if (w.getBlock(p[0], y, p[1]) === B.grass) {
            const type = ['bloomhog', 'woolback', 'cluckling', 'mossdeer'][Math.floor(Math.random() * 4)];
            const n = 1 + Math.floor(Math.random() * 3);
            for (let i = 0; i < n; i++) this.spawn(type, p[0] + 0.5 + i * 0.7, y + 1, p[1] + 0.5);
          }
        }
      }
      if (count('hostile') < (g.difficulty === 0 ? 0 : 8)) {
        for (let tries = 0; tries < 3; tries++) {
          const p = tryAt(18, 40); if (!p) continue;
          // surface at night, or any dark cave pocket
          const surface = Math.random() < 0.6;
          let y = surface ? w.topY(p[0], p[1]) + 1 : Math.floor(pl.y + (Math.random() - 0.5) * 24);
          if (y < 2 || y > HEIGHT - 3) continue;
          if (!B_SOLID[w.getBlock(p[0], y - 1, p[1])] || B_SOLID[w.getBlock(p[0], y, p[1])] || B_SOLID[w.getBlock(p[0], y + 1, p[1])]) continue;
          if (BLOCKS[w.getBlock(p[0], y, p[1])].liquid) continue;
          const L = w.getLight(p[0], y, p[1]);
          if ((L & 15) > 6 || (L >> 4) * day > 6) continue;
          if (g.story && g.story.nearVillage(p[0], p[1])) continue;
          const type = ['husk', 'husk', 'bonearcher', 'gloomspider'][Math.floor(Math.random() * 4)];
          this.spawn(type, p[0] + 0.5, y, p[1] + 0.5);
          break;
        }
      }
    } else if (w.dim === DIM_CINDER) {
      if (count('hostile') < 9) {
        const p = tryAt(16, 40);
        if (p) {
          const r = Math.random();
          if (r < 0.5) { // wisps fly anywhere open
            const y = Math.floor(pl.y + 4 + Math.random() * 10);
            if (!B_SOLID[w.getBlock(p[0], y, p[1])] && !BLOCKS[w.getBlock(p[0], y, p[1])].liquid) this.spawn('wisp', p[0] + 0.5, y, p[1] + 0.5);
          } else {
            for (let y = Math.floor(pl.y + 10); y > CINDER_LAVA; y--) {
              if (B_SOLID[w.getBlock(p[0], y - 1, p[1])] && !B_SOLID[w.getBlock(p[0], y, p[1])] && !B_SOLID[w.getBlock(p[0], y + 1, p[1])] && !BLOCKS[w.getBlock(p[0], y, p[1])].liquid) {
                this.spawn(r < 0.85 ? 'crawler' : 'brute', p[0] + 0.5, y, p[1] + 0.5); break;
              }
            }
          }
        }
      }
    } else if (w.dim === DIM_VOID) {
      const bossAlive = this.list.some(e => e.type === 'warden');
      if (!bossAlive && count('hostile') < 4) {
        const p = tryAt(20, 40);
        if (p && Math.hypot(p[0], p[1]) > 40) this.spawn('drifter', p[0] + 0.5, pl.y + 3 + Math.random() * 6, p[1] + 0.5);
      }
    }
  }
}

// ---------------------------------------------------------------------------
//  Name tags & quest markers
// ---------------------------------------------------------------------------
function makeNameTag(name, title) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.font = '700 46px "Segoe UI", system-ui, sans-serif';
  const w1 = x.measureText(name).width;
  x.font = '500 30px "Segoe UI", system-ui, sans-serif';
  const w2 = title ? x.measureText(title).width : 0;
  const w = Math.max(w1, w2) + 48;
  x.fillStyle = 'rgba(10,12,20,0.62)';
  const rx = (512 - w) / 2;
  x.beginPath(); x.roundRect(rx, 8, w, title ? 108 : 66, 16); x.fill();
  x.textAlign = 'center';
  x.font = '700 46px "Segoe UI", system-ui, sans-serif'; x.fillStyle = '#ffe08a'; x.fillText(name, 256, 56);
  if (title) { x.font = '500 30px "Segoe UI", system-ui, sans-serif'; x.fillStyle = '#c8d0e0'; x.fillText(title, 256, 98); }
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(2.0, 0.5, 1);
  return s;
}
const MARKER_TEX = {};
function makeMarkerTex(ch, col) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 30); g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.font = '900 48px "Segoe UI", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 6; x.strokeStyle = '#2a1a00'; x.strokeText(ch, 32, 35); x.fillStyle = '#ffe14a'; x.fillText(ch, 32, 35);
  const t = new THREE.CanvasTexture(c); return t;
}
function makeMarker() {
  if (!MARKER_TEX.e) { MARKER_TEX.e = makeMarkerTex('!', '#ffcc33'); MARKER_TEX.q = makeMarkerTex('?', '#ffcc33'); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: MARKER_TEX.e, transparent: true, depthWrite: false }));
  s.scale.set(0.6, 0.6, 1);
  return s;
}
