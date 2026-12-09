// ============================================================================
//  07_render.js — renderer, terrain materials, sky, clouds, post-processing
// ============================================================================

THREE.ColorManagement.enabled = false;

const TERRAIN_VS = /* glsl */`
attribute vec3 uvl;
attribute vec4 lgt;
attribute vec3 tint;
uniform float uTime;
varying vec3 vUvl;
varying vec2 vLight;
varying float vShade;
varying vec3 vTint;
varying vec3 vWorld;
flat varying float vFlags;
void main() {
  int flags = int(lgt.w + 0.5);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  if ((flags & 1) != 0) {
    bool leaf = (flags & 128) != 0;
    bool top = (flags & 64) != 0;
    float amp = leaf ? 0.035 : (top ? 0.11 : 0.0);
    float s = sin(uTime * 1.6 + wp.x * 0.55 + wp.z * 0.35) + 0.5 * sin(uTime * 2.7 + wp.z * 0.8);
    wp.x += s * amp; wp.z += s * amp * 0.6;
    if (leaf) wp.y += sin(uTime * 2.1 + wp.x * 0.9) * 0.012;
  }
  if ((flags & 4) != 0 && (flags & 64) != 0) {
    wp.y += (sin(uTime * 1.4 + wp.x * 0.7 + wp.z * 0.45) * 0.5 + sin(uTime * 2.3 - wp.z * 0.9) * 0.3) * 0.045 - 0.04;
  }
  vUvl = uvl; vLight = lgt.xy / 255.0; vShade = lgt.z / 255.0; vTint = tint * 1.2; vWorld = wp.xyz; vFlags = lgt.w;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const TERRAIN_FS = /* glsl */`
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uAtlas;
uniform float uTime, uDay, uAmbient, uAlphaTest, uFogNear, uFogFar, uOpacity, uUnderwater;
uniform vec3 uSkyColor, uBlockColor, uFogColor, uSunDir, uAmbientColor;
varying vec3 vUvl;
varying vec2 vLight;
varying float vShade;
varying vec3 vTint;
varying vec3 vWorld;
flat varying float vFlags;
float lcurve(float l) { return l * l * (3.0 - 2.0 * l) * 0.85 + l * 0.15; }
void main() {
  int flags = int(vFlags + 0.5);
  vec2 uv = vUvl.xy;
  bool water = (flags & 4) != 0, lava = (flags & 8) != 0, portal = (flags & 16) != 0, magma = (flags & 32) != 0;
  if (water) uv = fract(uv + vec2(uTime * 0.025, uTime * 0.018) + 0.06 * vec2(sin(uTime * 1.3 + vWorld.z * 0.9), cos(uTime * 1.1 + vWorld.x * 0.9)));
  if (lava) uv = fract(uv + vec2(uTime * 0.012, uTime * 0.03) + 0.05 * vec2(sin(uTime * 0.8 + vWorld.z), cos(uTime * 0.7 + vWorld.x)));
  if (portal) {
    vec2 c = uv - 0.5; float a = uTime * 1.4 + length(c) * 5.0;
    uv = fract(mat2(cos(a), -sin(a), sin(a), cos(a)) * c * (1.0 + 0.15 * sin(uTime * 2.0)) + 0.5);
  }
  vec4 tex = texture(uAtlas, vec3(uv, vUvl.z));
  if (tex.a < uAlphaTest) discard;
  float sky = lcurve(vLight.x), blk = lcurve(vLight.y);
  float flick = 0.93 + 0.07 * sin(uTime * 9.0 + vWorld.x * 0.3) * sin(uTime * 13.0 + vWorld.z * 0.4);
  vec3 light = max(uSkyColor * sky * uDay, uBlockColor * blk * flick);
  light = max(light, uAmbientColor * (uAmbient + sky * 0.08));
  vec3 col = tex.rgb * vTint * light * vShade;
  if ((flags & 2) != 0) {
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float g = (lava || portal) ? 1.0 : smoothstep(0.45, 0.85, lum + (magma ? 0.1 * sin(uTime * 2.0 + vWorld.x) : 0.0));
    col = mix(col, tex.rgb * vTint * 1.35, g);
  }
  float alpha = tex.a * uOpacity;
  if (water) {
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = 1.0 - abs(V.y);
    alpha = mix(0.62, 0.92, fres);
    vec3 n = normalize(vec3(sin(vWorld.x * 2.1 + uTime * 1.7) * 0.08, 1.0, cos(vWorld.z * 1.9 + uTime * 1.5) * 0.08));
    float spec = pow(max(dot(reflect(-uSunDir, n), V), 0.0), 90.0) * uDay * sky;
    col += vec3(1.0, 0.95, 0.8) * spec * 1.6;
    col = mix(col, uFogColor * light * 0.9, fres * 0.25);
  }
  if (portal) alpha = 0.82;
  float dist = length(vWorld - cameraPosition);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  if (uUnderwater > 0.5) fog = smoothstep(2.0, 28.0, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, alpha);
}`;

// entity / item shader (normal-shaded, uniform light)
const ENTITY_VS = /* glsl */`
varying vec2 vUv; varying vec3 vN; varying vec3 vWorld; varying vec3 vCol;
#ifdef USE_VCOLOR
attribute vec3 color;
#endif
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  #ifdef USE_VCOLOR
  vCol = color;
  #else
  vCol = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const ENTITY_FS = /* glsl */`
precision highp float;
uniform sampler2D map; uniform float uUseMap;
uniform vec3 uLight, uFlash, uFogColor, uEmissive;
uniform float uFogNear, uFogFar, uOpacity, uGlow;
varying vec2 vUv; varying vec3 vN; varying vec3 vWorld; varying vec3 vCol;
void main() {
  vec4 tex = uUseMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);
  if (tex.a < 0.4) discard;
  vec3 n = normalize(vN);
  float shade = 0.62 + 0.38 * max(n.y, 0.0) + 0.16 * abs(n.x) - 0.12 * max(-n.y, 0.0);
  vec3 base = tex.rgb * vCol;
  vec3 col = base * uLight * shade;
  col = mix(col, base * 1.3, uGlow);
  col += uEmissive;
  col = mix(col, uFlash, length(uFlash) > 0.0 ? 0.45 : 0.0);
  float dist = length(vWorld - cameraPosition);
  col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, dist));
  gl_FragColor = vec4(col, tex.a * uOpacity);
}`;

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */`
precision highp float;
uniform vec3 uTop, uHorizon, uSunDir, uSunColor, uGlowColor;
uniform float uTime, uStars, uDim, uMoon;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col;
  if (uDim < 0.5) {
    col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
    col = mix(col, uHorizon * 0.85, smoothstep(0.0, -0.3, h));
    float sd = max(dot(d, uSunDir), 0.0);
    // sunset glow around the sun near horizon
    col += uGlowColor * pow(sd, 6.0) * 0.55 * (1.0 - smoothstep(0.0, 0.6, h));
    // sun disc + corona
    col += uSunColor * (smoothstep(0.9988, 0.9994, sd) * 2.4 + pow(sd, 260.0) * 0.9 + pow(sd, 24.0) * 0.18);
    // moon opposite
    float md = max(dot(d, -uSunDir), 0.0);
    float moon = smoothstep(0.99935, 0.9996, md);
    float crater = noise(d * 900.0) * 0.35;
    col += vec3(0.85, 0.88, 1.0) * moon * (1.0 - crater) * uMoon * 1.4 + vec3(0.4, 0.5, 0.8) * pow(md, 80.0) * 0.18 * uMoon;
    // stars
    if (uStars > 0.01 && h > -0.05) {
      vec3 sp = d * 220.0;
      float s = hash(floor(sp));
      float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 60.0);
      float star = step(0.9965, s) * tw * smoothstep(-0.05, 0.25, h);
      col += vec3(0.9, 0.95, 1.0) * star * uStars;
      // faint milky band
      float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.6, 0.74))) * 4.0, 2.0)) * fbm(d * 6.0);
      col += vec3(0.25, 0.22, 0.4) * band * uStars * 0.35;
    }
  } else if (uDim < 1.5) {
    // Cinderlands: smoky red haze
    float n = fbm(d * 3.0 + vec3(uTime * 0.02, uTime * 0.01, 0.0));
    col = mix(vec3(0.16, 0.03, 0.02), vec3(0.42, 0.10, 0.04), n);
    col = mix(col, vec3(0.6, 0.18, 0.05), smoothstep(0.1, -0.4, h) * 0.6);
  } else {
    // Voidreach: nebula & stars
    float n = fbm(d * 2.5 + vec3(uTime * 0.005));
    float n2 = fbm(d * 5.0 - vec3(uTime * 0.008));
    col = vec3(0.02, 0.01, 0.05);
    col += vec3(0.32, 0.08, 0.5) * pow(n, 2.5) * 1.6;
    col += vec3(0.05, 0.25, 0.45) * pow(n2, 3.0) * 1.2;
    vec3 sp = d * 260.0; float s = hash(floor(sp));
    col += vec3(1.0, 0.9, 1.0) * step(0.997, s) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 40.0));
    col = mix(col, vec3(0.08, 0.02, 0.12), smoothstep(0.0, -0.6, h) * 0.7);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BRIGHT_FS = `precision highp float; uniform sampler2D tDiffuse; uniform float uThreshold; varying vec2 vUv;
void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.25, l), 1.0); }`;
const BLUR_FS = `precision highp float; uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
  c += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.3162162; c += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.3162162;
  c += texture2D(tDiffuse, vUv + uDir * 3.2308).rgb * 0.0702703; c += texture2D(tDiffuse, vUv - uDir * 3.2308).rgb * 0.0702703;
  gl_FragColor = vec4(c, 1.0); }`;
const FINAL_FS = `precision highp float;
uniform sampler2D tScene, tBloom1, tBloom2; uniform float uBloom, uTime, uUnderwater, uDamage, uPortal, uVignette, uExposure, uSat, uFade, uLowHealth;
uniform vec3 uPortalColor, uUnderwaterColor;
varying vec2 vUv;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv;
  if (uUnderwater > 0.5) uv += vec2(sin(uv.y * 24.0 + uTime * 2.0), cos(uv.x * 20.0 + uTime * 1.7)) * 0.0025;
  if (uPortal > 0.0) { vec2 c = uv - 0.5; float a = uPortal * 0.6 * length(c) * sin(uTime * 2.0); uv = 0.5 + mat2(cos(a), -sin(a), sin(a), cos(a)) * c * (1.0 - uPortal * 0.08); }
  vec3 col = texture2D(tScene, uv).rgb;
  vec3 bl = texture2D(tBloom1, uv).rgb * 0.6 + texture2D(tBloom2, uv).rgb * 0.8;
  col += bl * uBloom;
  // gentle filmic curve that keeps the stylised palette
  vec3 mapped = aces(col * uExposure * 1.12);
  col = mix(col, mapped, 0.55);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  if (uUnderwater > 0.5) col = mix(col, col * uUnderwaterColor, 0.65);
  if (uPortal > 0.0) col = mix(col, uPortalColor, uPortal * 0.45 * (0.6 + 0.4 * sin(uTime * 3.0)));
  vec2 vc = vUv - 0.5;
  float vig = smoothstep(0.85, 0.2, length(vc * vec2(1.0, 0.85)));
  col *= mix(1.0, vig, uVignette);
  float edge = smoothstep(0.25, 0.75, length(vc));
  col = mix(col, vec3(0.55, 0.0, 0.0), edge * uDamage * 0.75);
  col = mix(col, vec3(0.3, 0.0, 0.0), edge * uLowHealth * (0.25 + 0.15 * sin(uTime * 4.0)));
  col *= (1.0 - uFade);
  gl_FragColor = vec4(col, 1.0);
}`;

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.autoClear = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.08, 1000);
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
    this.time = 0;
    this.buildAtlas();
    this.buildMaterials();
    this.buildSky();
    this.buildClouds();
    this.buildPost();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  buildAtlas() {
    const n = TEXTURE_NAMES.length;
    const data = new Uint8Array(TS * TS * 4 * n);
    TEXTURE_NAMES.forEach((name, i) => data.set(TEXTURE_PIXELS[name], i * TS * TS * 4));
    const tex = new THREE.DataArrayTexture(data, TS, TS, n);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.generateMipmaps = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    this.atlas = tex;
  }

  makeTerrainMat(opts) {
    return new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS,
      uniforms: Object.assign({ uAlphaTest: { value: opts.alphaTest || 0.0 }, uOpacity: { value: 1 } }, this.sharedUniforms),
      transparent: !!opts.transparent, side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: !opts.transparent,
    });
  }
  buildMaterials() {
    this.sharedUniforms = {
      uAtlas: { value: this.atlas }, uTime: { value: 0 }, uDay: { value: 1 }, uAmbient: { value: 0.06 },
      uSkyColor: { value: new THREE.Color(1, 1, 1) }, uBlockColor: { value: new THREE.Color(1.0, 0.82, 0.58) },
      uFogColor: { value: new THREE.Color(0.7, 0.8, 0.95) }, uFogNear: { value: 60 }, uFogFar: { value: 110 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uAmbientColor: { value: new THREE.Color(0.55, 0.6, 0.8) }, uUnderwater: { value: 0 },
    };
    this.matOpaque = this.makeTerrainMat({});
    this.matCutout = this.makeTerrainMat({ alphaTest: 0.35, double: true });
    this.matTrans = this.makeTerrainMat({ alphaTest: 0.02, transparent: true, double: true });
    this.matItemBlock = this.makeTerrainMat({ alphaTest: 0.35, double: true });
    this.matItemBlock.uniforms = Object.assign({}, this.matItemBlock.uniforms, { uSkyColor: { value: new THREE.Color(1, 1, 1) }, uDay: { value: 1 } });
  }
  makeEntityMat(map, opts = {}) {
    const m = new THREE.ShaderMaterial({
      vertexShader: ENTITY_VS, fragmentShader: ENTITY_FS,
      defines: opts.vcolor ? { USE_VCOLOR: '' } : {},
      uniforms: {
        map: { value: map || null }, uUseMap: { value: map ? 1 : 0 }, uLight: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: new THREE.Color(0, 0, 0) },
        uEmissive: { value: new THREE.Color(0, 0, 0) }, uGlow: { value: opts.glow || 0 }, uOpacity: { value: opts.opacity ?? 1 },
        uFogColor: this.sharedUniforms.uFogColor, uFogNear: this.sharedUniforms.uFogNear, uFogFar: this.sharedUniforms.uFogFar,
      },
      transparent: !!opts.transparent, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, depthWrite: opts.depthWrite ?? true,
    });
    return m;
  }

  buildSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.8) }, uGlowColor: { value: new THREE.Color(1, 0.5, 0.2) }, uTime: { value: 0 }, uStars: { value: 0 }, uDim: { value: 0 }, uMoon: { value: 1 },
    };
    const geo = new THREE.SphereGeometry(500, 32, 16);
    this.sky = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  buildClouds() {
    const N = 48, CELL = 12, n = new Noise(4242);
    const grid = new Uint8Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      // tileable noise via torus mapping
      const a = x / N * Math.PI * 2, b = z / N * Math.PI * 2;
      const v = n.n3(Math.cos(a) * 3, Math.sin(a) * 3 + Math.cos(b) * 3, Math.sin(b) * 3) * 0.7 + n.n3(Math.cos(a) * 7, Math.sin(b) * 7, Math.sin(a) * 7 + Math.cos(b) * 7) * 0.3;
      grid[z * N + x] = v > 0.12 ? 1 : 0;
    }
    const pos = [], shade = [];
    const H = 4;
    const g = (x, z) => grid[((z + N) % N) * N + ((x + N) % N)];
    const quad = (a, b, c, d, s) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); shade.push(s); } };
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (!g(x, z)) continue;
      const X0 = x * CELL, X1 = X0 + CELL, Z0 = z * CELL, Z1 = Z0 + CELL;
      quad([X0, H, Z1], [X1, H, Z1], [X1, H, Z0], [X0, H, Z0], 1.0);
      quad([X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], 0.7);
      if (!g(x + 1, z)) quad([X1, 0, Z1], [X1, 0, Z0], [X1, H, Z0], [X1, H, Z1], 0.85);
      if (!g(x - 1, z)) quad([X0, 0, Z0], [X0, 0, Z1], [X0, H, Z1], [X0, H, Z0], 0.85);
      if (!g(x, z + 1)) quad([X0, 0, Z1], [X1, 0, Z1], [X1, H, Z1], [X0, H, Z1], 0.9);
      if (!g(x, z - 1)) quad([X1, 0, Z0], [X0, 0, Z0], [X0, H, Z0], [X1, H, Z0], 0.9);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
    this.cloudUniforms = { uColor: { value: new THREE.Color(1, 1, 1) }, uFogColor: this.sharedUniforms.uFogColor, uOffset: { value: new THREE.Vector2() }, uSize: { value: N * CELL } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.cloudUniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute float shade; varying float vS; varying vec3 vW; uniform vec2 uOffset; uniform float uSize;
        void main(){ vS = shade; vec3 p = position; p.xz = mod(p.xz + uOffset, uSize) - uSize * 0.5; vec4 w = modelMatrix * vec4(p,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `precision highp float; uniform vec3 uColor, uFogColor; varying float vS; varying vec3 vW;
        void main(){ float d = length(vW.xz - cameraPosition.xz); float a = 0.82 * (1.0 - smoothstep(150.0, 280.0, d)); gl_FragColor = vec4(mix(uColor * vS, uFogColor, smoothstep(80.0, 280.0, d) * 0.6), a); }`,
    });
    this.clouds = new THREE.Mesh(geo, mat);
    this.clouds.frustumCulled = false; this.clouds.renderOrder = 5;
    this.scene.add(this.clouds);
  }

  buildPost() {
    const mk = (w, h, opts = {}) => new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, opts));
    this.rtScene = mk(1, 1, { depthBuffer: true, samples: 4 });
    this.rtB1 = mk(1, 1); this.rtB1b = mk(1, 1); this.rtB2 = mk(1, 1); this.rtB2b = mk(1, 1);
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.postScene.add(this.quad);
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: BRIGHT_FS, uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.82 } }, depthTest: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: BLUR_FS, uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false });
    this.finalUniforms = {
      tScene: { value: null }, tBloom1: { value: null }, tBloom2: { value: null }, uBloom: { value: 0.9 }, uTime: { value: 0 }, uUnderwater: { value: 0 }, uDamage: { value: 0 },
      uPortal: { value: 0 }, uVignette: { value: 0.55 }, uExposure: { value: 1.0 }, uSat: { value: 1.08 }, uFade: { value: 0 }, uLowHealth: { value: 0 },
      uPortalColor: { value: new THREE.Color(1, 0.4, 0.1) }, uUnderwaterColor: { value: new THREE.Color(0.35, 0.6, 1.0) },
    };
    this.finalMat = new THREE.ShaderMaterial({ vertexShader: POST_VS, fragmentShader: FINAL_FS, uniforms: this.finalUniforms, depthTest: false });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, pr = this.gl.getPixelRatio();
    this.gl.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h; this.vmCamera.updateProjectionMatrix();
    const W = Math.floor(w * pr), H = Math.floor(h * pr);
    this.rtScene.setSize(W, H);
    this.rtB1.setSize(W >> 2, H >> 2); this.rtB1b.setSize(W >> 2, H >> 2);
    this.rtB2.setSize(W >> 3, H >> 3); this.rtB2b.setSize(W >> 3, H >> 3);
    this.W = W; this.H = H;
  }

  pass(mat, target) { this.quad.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.postScene, this.postCam); }

  render(bloomOn = true, scene = this.scene, camera = this.camera) {
    const gl = this.gl;
    this.sky.position.copy(this.camera.position);
    gl.setRenderTarget(this.rtScene);
    gl.setClearColor(0x000000, 1);
    gl.clear(true, true, true);
    gl.render(scene, camera);
    if (scene === this.scene && this.vmScene.children.length && this.vmVisible !== false) { gl.clearDepth(); gl.render(this.vmScene, this.vmCamera); }
    if (bloomOn) {
      this.brightMat.uniforms.tDiffuse.value = this.rtScene.texture; this.pass(this.brightMat, this.rtB1);
      this.blurMat.uniforms.tDiffuse.value = this.rtB1.texture; this.blurMat.uniforms.uDir.value.set(1 / this.rtB1.width, 0); this.pass(this.blurMat, this.rtB1b);
      this.blurMat.uniforms.tDiffuse.value = this.rtB1b.texture; this.blurMat.uniforms.uDir.value.set(0, 1 / this.rtB1.height); this.pass(this.blurMat, this.rtB1);
      this.blurMat.uniforms.tDiffuse.value = this.rtB1.texture; this.blurMat.uniforms.uDir.value.set(2 / this.rtB1.width, 0); this.pass(this.blurMat, this.rtB2b);
      this.blurMat.uniforms.tDiffuse.value = this.rtB2b.texture; this.blurMat.uniforms.uDir.value.set(0, 2 / this.rtB1.height); this.pass(this.blurMat, this.rtB2);
      this.blurMat.uniforms.tDiffuse.value = this.rtB2.texture; this.blurMat.uniforms.uDir.value.set(1.5 / this.rtB2.width, 0); this.pass(this.blurMat, this.rtB2b);
      this.blurMat.uniforms.tDiffuse.value = this.rtB2b.texture; this.blurMat.uniforms.uDir.value.set(0, 1.5 / this.rtB2.height); this.pass(this.blurMat, this.rtB2);
    }
    this.finalUniforms.tScene.value = this.rtScene.texture;
    this.finalUniforms.tBloom1.value = this.rtB1.texture;
    this.finalUniforms.tBloom2.value = this.rtB2.texture;
    this.finalUniforms.uBloom.value = bloomOn ? this.bloomStrength ?? 0.8 : 0;
    this.pass(this.finalMat, null);
  }
}

// ---------------------------------------------------------------------------
//  Environment (time of day, per-dimension atmosphere)
// ---------------------------------------------------------------------------
const SKY_KEYS = {
  day: { top: [0.30, 0.55, 0.92], hor: [0.68, 0.82, 0.97], sky: [1.0, 0.98, 0.95] },
  sunset: { top: [0.28, 0.32, 0.62], hor: [0.98, 0.58, 0.32], sky: [1.0, 0.72, 0.5] },
  night: { top: [0.012, 0.02, 0.06], hor: [0.04, 0.06, 0.14], sky: [0.42, 0.5, 0.85] },
};
function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

function applyEnvironment(R, dim, time, renderDist, underwater, rainy) {
  const u = R.sharedUniforms, s = R.skyUniforms;
  const fogFar = renderDist * 16 - 6, fogNear = fogFar * 0.55;
  if (dim === DIM_OVERWORLD) {
    const ang = time * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.25).normalize();
    const elev = sunDir.y;
    const day = clamp(elev * 3 + 0.3, 0, 1);
    const sunset = clamp(1 - Math.abs(elev) * 4, 0, 1);
    let top = mix3(SKY_KEYS.night.top, SKY_KEYS.day.top, day), hor = mix3(SKY_KEYS.night.hor, SKY_KEYS.day.hor, day);
    top = mix3(top, SKY_KEYS.sunset.top, sunset * 0.4);
    hor = mix3(hor, SKY_KEYS.sunset.hor, sunset * 0.75 * (elev > -0.2 ? 1 : 0));
    let skyC = mix3(SKY_KEYS.night.sky, SKY_KEYS.day.sky, day); skyC = mix3(skyC, SKY_KEYS.sunset.sky, sunset * 0.6);
    s.uTop.value.setRGB(...top); s.uHorizon.value.setRGB(...hor); s.uSunDir.value.copy(sunDir);
    s.uStars.value = clamp(1 - day * 1.6, 0, 1); s.uDim.value = 0; s.uMoon.value = 1;
    s.uGlowColor.value.setRGB(1.0, 0.45 + day * 0.2, 0.18);
    u.uDay.value = lerp(0.34, 1.0, day);
    u.uSkyColor.value.setRGB(...skyC);
    u.uFogColor.value.setRGB(...mix3(hor, top, 0.15));
    u.uSunDir.value.copy(sunDir);
    u.uAmbient.value = 0.06; u.uAmbientColor.value.setRGB(0.5, 0.56, 0.8);
    u.uFogNear.value = fogNear; u.uFogFar.value = fogFar;
    R.clouds.visible = true;
    R.cloudUniforms.uColor.value.setRGB(...mix3([0.16, 0.18, 0.26], [1, 1, 1], day)).lerp(new THREE.Color(1, 0.75, 0.6), sunset * 0.4);
    R.finalUniforms.uExposure.value = 1.0;
    return { day, sunDir };
  }
  R.clouds.visible = false;
  if (dim === DIM_CINDER) {
    s.uDim.value = 1;
    u.uDay.value = 0; u.uAmbient.value = 0.26; u.uAmbientColor.value.setRGB(1.0, 0.55, 0.42);
    u.uFogColor.value.setRGB(0.32, 0.07, 0.03);
    u.uFogNear.value = Math.min(fogNear, 30); u.uFogFar.value = Math.min(fogFar, 96);
    u.uSunDir.value.set(0, 1, 0);
    return { day: 0, sunDir: u.uSunDir.value };
  }
  s.uDim.value = 2;
  u.uDay.value = 0.55; u.uSkyColor.value.setRGB(0.75, 0.62, 1.0); u.uAmbient.value = 0.14; u.uAmbientColor.value.setRGB(0.7, 0.55, 1.0);
  u.uFogColor.value.setRGB(0.05, 0.02, 0.09);
  u.uFogNear.value = fogNear; u.uFogFar.value = fogFar + 30;
  u.uSunDir.value.set(0.3, 0.8, 0.2).normalize();
  return { day: 0.55, sunDir: u.uSunDir.value };
}
