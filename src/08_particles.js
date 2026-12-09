// ============================================================================
//  08_particles.js — GPU point-sprite particle system
// ============================================================================

const PARTICLE_VS = `
attribute vec4 uvl; attribute vec4 pcol; attribute float psize;
uniform float uScale;
varying vec4 vUvl; varying vec4 vCol; varying vec3 vWorld;
void main(){
  vUvl = uvl; vCol = pcol;
  vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  gl_PointSize = psize * uScale / max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}`;
const PARTICLE_FS = `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uAtlas; uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
varying vec4 vUvl; varying vec4 vCol; varying vec3 vWorld;
void main(){
  vec4 c;
  vec2 pc = vec2(gl_PointCoord.x, gl_PointCoord.y);
  if (vUvl.z >= 0.0) {
    c = texture(uAtlas, vec3(vUvl.xy + pc * 0.25, vUvl.z));
    if (c.a < 0.4) discard;
    c.rgb *= vCol.rgb;
    c.a = vCol.a;
  } else if (vUvl.z > -1.5) {
    // soft square / glow
    vec2 d = abs(pc - 0.5);
    float m = max(d.x, d.y);
    if (m > 0.5) discard;
    float glow = vUvl.w > 0.5 ? (1.0 - smoothstep(0.0, 0.5, length(pc - 0.5))) : 1.0;
    if (vUvl.w > 0.5 && glow < 0.02) discard;
    c = vec4(vCol.rgb * (vUvl.w > 0.5 ? 1.0 + glow : 1.0), vCol.a * glow);
  } else {
    // round puff
    float r = length(pc - 0.5);
    if (r > 0.5) discard;
    c = vec4(vCol.rgb, vCol.a * (1.0 - smoothstep(0.25, 0.5, r)));
  }
  float fog = smoothstep(uFogNear, uFogFar, length(vWorld - cameraPosition));
  c.rgb = mix(c.rgb, uFogColor, fog);
  gl_FragColor = c;
}`;

class Particles {
  constructor(R, world) {
    this.R = R; this.max = 5000; this.n = 0;
    this.p = []; // particle objects
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 3); this.uvl = new Float32Array(this.max * 4); this.col = new Float32Array(this.max * 4); this.size = new Float32Array(this.max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uvl', new THREE.BufferAttribute(this.uvl, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, transparent: true, depthWrite: false,
      uniforms: { uAtlas: R.sharedUniforms.uAtlas, uScale: { value: 400 }, uFogColor: R.sharedUniforms.uFogColor, uFogNear: R.sharedUniforms.uFogNear, uFogFar: R.sharedUniforms.uFogFar },
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 10;
    R.scene.add(this.points);
    this.world = world;
    this.ambientT = 0;
  }
  setWorld(w) { this.world = w; this.p.length = 0; }
  add(o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push(Object.assign({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0.98, life: 1, age: 0, size: 0.1, layer: -1, u: 0, v: 0, r: 1, gg: 1, b: 1, a: 1, glow: 0, fade: true, grow: 0, collide: false, lit: false, light: 1 }, o));
  }
  blockBreak(x, y, z, id, count = 22) {
    const layer = FACE_TEX[id * 6] ?? 0;
    const def = BLOCKS[id];
    const tint = def.tint ? [0.65, 0.85, 0.5] : [1, 1, 1];
    for (let i = 0; i < count; i++) {
      this.add({
        x: x + 0.15 + Math.random() * 0.7, y: y + 0.15 + Math.random() * 0.7, z: z + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3 + 1, vz: (Math.random() - 0.5) * 3,
        g: 14, life: 0.6 + Math.random() * 0.6, size: 0.09 + Math.random() * 0.06, layer, u: Math.floor(Math.random() * 4) / 4, v: Math.floor(Math.random() * 4) / 4,
        r: tint[0], gg: tint[1], b: tint[2], collide: true, lit: true, fade: false,
      });
    }
  }
  hitBlock(x, y, z, id, face) {
    const layer = FACE_TEX[id * 6] ?? 0;
    for (let i = 0; i < 2; i++) this.add({
      x: x + 0.5 + face[0] * 0.52 + (face[0] ? 0 : (Math.random() - 0.5)), y: y + 0.5 + face[1] * 0.52 + (face[1] ? 0 : (Math.random() - 0.5)), z: z + 0.5 + face[2] * 0.52 + (face[2] ? 0 : (Math.random() - 0.5)),
      vx: face[0] * 1.5 + (Math.random() - 0.5), vy: 1 + Math.random(), vz: face[2] * 1.5 + (Math.random() - 0.5), g: 12, life: 0.4, size: 0.07, layer, u: Math.floor(Math.random() * 4) / 4, v: Math.floor(Math.random() * 4) / 4, collide: true, lit: true, fade: false,
    });
  }
  smoke(x, y, z, n = 1, dark = 0.3) {
    for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * 0.2, y, z: z + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 0.2, vy: 0.6 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.2, drag: 0.96, life: 1.4 + Math.random(), size: 0.12, grow: 0.12, layer: -2, r: dark, gg: dark, b: dark, a: 0.5 });
  }
  flame(x, y, z) { this.add({ x: x + (Math.random() - 0.5) * 0.06, y, z: z + (Math.random() - 0.5) * 0.06, vy: 0.25 + Math.random() * 0.2, life: 0.35 + Math.random() * 0.2, size: 0.07, layer: -1, r: 1, gg: 0.7 + Math.random() * 0.2, b: 0.25, glow: 1, grow: -0.12 }); }
  ember(x, y, z, o = {}) { this.add(Object.assign({ x, y, z, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 1.5, g: 2.5, life: 0.8 + Math.random() * 1.2, size: 0.06, layer: -1, r: 1, gg: 0.55, b: 0.15, glow: 1 }, o)); }
  sparkle(x, y, z, rgb, n = 10, spd = 2, size = 0.08) {
    for (let i = 0; i < n; i++) this.add({ x, y, z, vx: (Math.random() - 0.5) * spd, vy: (Math.random() - 0.5) * spd + 0.5, vz: (Math.random() - 0.5) * spd, drag: 0.92, life: 0.5 + Math.random() * 0.6, size, layer: -1, r: rgb[0], gg: rgb[1], b: rgb[2], glow: 1 });
  }
  poof(x, y, z, n = 14, rgb = [0.95, 0.95, 0.95]) {
    for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 0.8, z: z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.2, drag: 0.9, life: 0.6 + Math.random() * 0.5, size: 0.22, grow: 0.3, layer: -2, r: rgb[0], gg: rgb[1], b: rgb[2], a: 0.85 });
  }
  splash(x, y, z, n = 16) { for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5), y, z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 2, g: 16, life: 0.6, size: 0.07, layer: -1, r: 0.6, gg: 0.8, b: 1, a: 0.8, lit: true }); }
  portalSwirl(x, y, z, rgb) {
    const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 0.8;
    this.add({ x: x + Math.cos(a) * r, y: y + (Math.random() - 0.5) * 2, z: z + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.2, vy: (Math.random() - 0.5) * 0.4, vz: -Math.sin(a) * r * 1.2, drag: 0.97, life: 0.8, size: 0.07, layer: -1, r: rgb[0], gg: rgb[1], b: rgb[2], glow: 1 });
  }
  update(dt, cam, env) {
    const w = this.world;
    // ambient particles per dimension
    this.ambientT += dt;
    if (w && cam) {
      const dim = w.dim;
      const px = cam.position.x, py = cam.position.y, pz = cam.position.z;
      if (dim === DIM_CINDER && this.ambientT > 0.02) {
        this.ambientT = 0;
        for (let i = 0; i < 2; i++) {
          const ash = Math.random() < 0.7;
          this.add({ x: px + (Math.random() - 0.5) * 40, y: py + (Math.random() - 0.3) * 20, z: pz + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 0.3, vy: ash ? -0.25 : 0.4, vz: (Math.random() - 0.5) * 0.3, drag: 1, life: 5, size: ash ? 0.07 : 0.05, layer: -1, r: ash ? 0.35 : 1, gg: ash ? 0.3 : 0.5, b: ash ? 0.28 : 0.12, glow: ash ? 0 : 1, a: 0.9 });
        }
      } else if (dim === DIM_VOID && this.ambientT > 0.04) {
        this.ambientT = 0;
        this.add({ x: px + (Math.random() - 0.5) * 40, y: py + (Math.random() - 0.5) * 20, z: pz + (Math.random() - 0.5) * 40, vx: 0, vy: 0.15, vz: 0, drag: 1, life: 4, size: 0.05, layer: -1, r: 0.75, gg: 0.5, b: 1, glow: 1 });
      } else if (dim === DIM_OVERWORLD && env && env.day < 0.35 && this.ambientT > 0.12) {
        this.ambientT = 0;
        const fx = px + (Math.random() - 0.5) * 30, fz = pz + (Math.random() - 0.5) * 30;
        const ty = w.topY(Math.floor(fx), Math.floor(fz));
        const top = w.getBlock(Math.floor(fx), ty, Math.floor(fz));
        if (top === B.grass || top === B.oak_leaves || top === B.tall_grass) this.add({ x: fx, y: ty + 1.5 + Math.random() * 2, z: fz, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.2, vz: (Math.random() - 0.5) * 0.5, drag: 1, life: 4, size: 0.06, layer: -1, r: 0.75, gg: 1, b: 0.35, glow: 1, wander: 1 });
      }
    }
    const arr = this.p;
    let n = 0;
    const day = env ? env.day : 1;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      q.age += dt;
      if (q.age >= q.life) continue;
      q.vy -= q.g * dt;
      const dr = Math.pow(q.drag, dt * 60);
      q.vx *= dr; q.vy *= dr; q.vz *= dr;
      if (q.wander) { q.vx += (Math.random() - 0.5) * dt * 2; q.vz += (Math.random() - 0.5) * dt * 2; q.vy += (Math.random() - 0.5) * dt; }
      let nx = q.x + q.vx * dt, ny = q.y + q.vy * dt, nz = q.z + q.vz * dt;
      if (q.collide && w) {
        if (B_SOLID[w.getBlock(Math.floor(nx), Math.floor(ny - q.size * 0.5), Math.floor(nz))]) {
          if (q.vy < 0) { ny = Math.floor(ny - q.size * 0.5) + 1 + q.size * 0.5; q.vy *= -0.2; q.vx *= 0.6; q.vz *= 0.6; }
          else { nx = q.x; nz = q.z; q.vx = 0; q.vz = 0; }
        }
      }
      q.x = nx; q.y = ny; q.z = nz;
      arr[n++] = q;
      if (n > this.max) break;
    }
    arr.length = Math.min(n, this.max);
    const P = this.pos, U = this.uvl, C = this.col, S = this.size;
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      const t = q.age / q.life;
      P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z;
      U[i * 4] = q.u; U[i * 4 + 1] = q.v; U[i * 4 + 2] = q.layer; U[i * 4 + 3] = q.glow;
      let li = 1;
      if (q.lit && w && (i & 7) === (this._frame & 7)) q.light = w.lightAt(q.x, q.y, q.z, day);
      if (q.lit) li = q.light;
      C[i * 4] = q.r * li; C[i * 4 + 1] = q.gg * li; C[i * 4 + 2] = q.b * li;
      C[i * 4 + 3] = q.fade ? q.a * (1 - t) : (t > 0.8 ? q.a * (1 - t) * 5 : q.a);
      S[i] = Math.max(0.01, q.size + q.grow * t);
    }
    this._frame = (this._frame || 0) + 1;
    this.geo.setDrawRange(0, arr.length);
    for (const k of ['position', 'uvl', 'pcol', 'psize']) this.geo.attributes[k].needsUpdate = true;
    this.mat.uniforms.uScale.value = this.R.H * 0.9;
  }
}
