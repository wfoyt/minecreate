// ============================================================================
//  09_audio.js — fully synthesised sound effects and generative music
// ============================================================================

class AudioEngine {
  constructor() {
    this.ctx = null; this.enabled = false;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8 };
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.musicMood = null; this.musicTimer = null; this.nextNoteTime = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.master);
    // reverb
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(3.2, 2.6);
    this.revGain = c.createGain(); this.revGain.gain.value = 0.55;
    this.reverb.connect(this.revGain); this.revGain.connect(this.master);
    this.musicRev = c.createGain(); this.musicRev.gain.value = 0.9; this.musicRev.connect(this.reverb);
    this.sfxRev = c.createGain(); this.sfxRev.gain.value = 0.12; this.sfxRev.connect(this.reverb);
    this.noiseBuf = this.makeNoise(2);
    this.enabled = true;
    if (this.pendingMood) this.setMusic(this.pendingMood);
  }
  setVolumes(v) { Object.assign(this.vol, v); if (!this.ctx) return; this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music; this.sfx.gain.value = this.vol.sfx; }
  impulse(dur, decay) {
    const c = this.ctx, len = c.sampleRate * dur, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  makeNoise(dur) { const c = this.ctx, len = c.sampleRate * dur, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return buf; }

  // spatial output node
  out(pos, gain = 1) {
    const c = this.ctx;
    const g = c.createGain();
    let vol = gain, pan = 0;
    if (pos) {
      const dx = pos[0] - this.listener.x, dy = pos[1] - this.listener.y, dz = pos[2] - this.listener.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      vol *= 1 / (1 + d * d * 0.012);
      if (d > 40) vol = 0;
      const yaw = this.listener.yaw;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      pan = d > 0.1 ? clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8 : 0;
    }
    g.gain.value = vol;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfx); p.connect(this.sfxRev); }
    else { g.connect(this.sfx); }
    return vol > 0.001 ? g : null;
  }
  noise(dest, t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, freqEnd, rate = 1 } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.playbackRate.value = rate;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  tone(dest, t, dur, { type = 'sine', freq = 440, freqEnd, gain = 0.3, attack = 0.005, filter, vibrato } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    if (vibrato) { const l = c.createOscillator(); l.frequency.value = vibrato[0]; const lg = c.createGain(); lg.gain.value = vibrato[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = o;
    if (filter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
    node.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  play(name, pos, vol = 1, pitch = 1) {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime + 0.005;
    const d = this.out(pos, vol); if (!d) return;
    const r = () => 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'click': this.tone(d, t, 0.06, { type: 'triangle', freq: 880 * pitch, freqEnd: 660, gain: 0.18 }); this.noise(d, t, 0.03, { freq: 4000, gain: 0.08 }); break;
      case 'hover': this.tone(d, t, 0.04, { type: 'sine', freq: 1320, gain: 0.05 }); break;
      case 'open': this.tone(d, t, 0.12, { type: 'triangle', freq: 440, freqEnd: 660, gain: 0.12 }); this.noise(d, t, 0.08, { freq: 2500, gain: 0.06 }); break;
      case 'close': this.tone(d, t, 0.12, { type: 'triangle', freq: 660, freqEnd: 440, gain: 0.1 }); break;
      case 'step_grass': this.noise(d, t, 0.09, { type: 'lowpass', freq: 1400 * r(), gain: 0.22, rate: 0.8 }); break;
      case 'step_stone': this.noise(d, t, 0.06, { type: 'bandpass', freq: 1800 * r(), q: 1.2, gain: 0.3 }); this.tone(d, t, 0.04, { freq: 140 * r(), gain: 0.1 }); break;
      case 'step_wood': this.noise(d, t, 0.07, { type: 'lowpass', freq: 700 * r(), gain: 0.3 }); this.tone(d, t, 0.07, { type: 'triangle', freq: 190 * r(), freqEnd: 150, gain: 0.14 }); break;
      case 'step_sand': this.noise(d, t, 0.12, { type: 'highpass', freq: 2200 * r(), gain: 0.14 }); break;
      case 'step_gravel': this.noise(d, t, 0.1, { type: 'bandpass', freq: 1100 * r(), q: 0.6, gain: 0.3, rate: 0.6 }); break;
      case 'step_snow': this.noise(d, t, 0.14, { type: 'lowpass', freq: 900 * r(), gain: 0.2 }); break;
      case 'step_wool': this.noise(d, t, 0.08, { type: 'lowpass', freq: 500, gain: 0.18 }); break;
      case 'step_glass': case 'step_metal': this.noise(d, t, 0.05, { freq: 3200, q: 2, gain: 0.2 }); this.tone(d, t, 0.15, { freq: 1400 * r(), gain: 0.04 }); break;
      case 'break_glass': for (let i = 0; i < 5; i++) this.tone(d, t + i * 0.025, 0.3, { type: 'sine', freq: 1800 + Math.random() * 2400, gain: 0.07 }); this.noise(d, t, 0.3, { type: 'highpass', freq: 3000, gain: 0.35 }); break;
      case 'break_stone': case 'break_metal': this.noise(d, t, 0.22, { type: 'bandpass', freq: 900 * r(), q: 0.8, gain: 0.6, freqEnd: 400 }); this.tone(d, t, 0.12, { type: 'triangle', freq: 110, freqEnd: 60, gain: 0.3 }); break;
      case 'break_wood': this.noise(d, t, 0.2, { type: 'lowpass', freq: 900, gain: 0.55, freqEnd: 300 }); this.tone(d, t, 0.18, { type: 'triangle', freq: 180, freqEnd: 90, gain: 0.3 }); break;
      case 'break_grass': case 'break_snow': case 'break_wool': this.noise(d, t, 0.2, { type: 'lowpass', freq: 1500, gain: 0.45, freqEnd: 500, rate: 0.7 }); break;
      case 'break_sand': case 'break_gravel': this.noise(d, t, 0.25, { type: 'bandpass', freq: 1200, q: 0.5, gain: 0.5, rate: 0.5 }); break;
      case 'place': this.noise(d, t, 0.08, { type: 'lowpass', freq: 600 * pitch, gain: 0.5 }); this.tone(d, t, 0.09, { type: 'sine', freq: 120 * pitch, freqEnd: 70, gain: 0.3 }); break;
      case 'pop': this.tone(d, t, 0.09, { type: 'sine', freq: 600 * r(), freqEnd: 1400, gain: 0.16 }); break;
      case 'hit': this.noise(d, t, 0.12, { type: 'lowpass', freq: 1200, gain: 0.6 }); this.tone(d, t, 0.12, { type: 'square', freq: 160, freqEnd: 70, gain: 0.12, filter: 800 }); break;
      case 'crit': this.tone(d, t, 0.18, { type: 'triangle', freq: 1200, freqEnd: 2400, gain: 0.08 }); break;
      case 'swing': this.noise(d, t, 0.12, { type: 'bandpass', freq: 800, freqEnd: 2400, q: 2, gain: 0.12 }); break;
      case 'hurt': this.tone(d, t, 0.22, { type: 'sawtooth', freq: 220 * pitch, freqEnd: 120, gain: 0.25, filter: 1100 }); this.noise(d, t, 0.1, { type: 'lowpass', freq: 900, gain: 0.3 }); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(d, t + i * 0.11, 0.07, { type: 'bandpass', freq: 1400 + Math.random() * 600, q: 1, gain: 0.3 }); break;
      case 'bow': this.tone(d, t, 0.25, { type: 'triangle', freq: 300, freqEnd: 90, gain: 0.3 }); this.noise(d, t, 0.15, { type: 'highpass', freq: 2000, gain: 0.15 }); break;
      case 'arrow_hit': this.noise(d, t, 0.06, { freq: 2000, gain: 0.3 }); this.tone(d, t, 0.06, { freq: 400, freqEnd: 200, gain: 0.1 }); break;
      case 'splash': this.noise(d, t, 0.45, { type: 'lowpass', freq: 2500, freqEnd: 400, gain: 0.5, attack: 0.01 }); break;
      case 'sizzle': this.noise(d, t, 0.6, { type: 'highpass', freq: 3500, gain: 0.25, attack: 0.02 }); break;
      case 'fire': this.noise(d, t, 0.4, { type: 'lowpass', freq: 600, gain: 0.4, freqEnd: 200 }); for (let i = 0; i < 4; i++) this.noise(d, t + Math.random() * 0.3, 0.02, { freq: 3000, gain: 0.2 }); break;
      case 'explode': this.noise(d, t, 1.2, { type: 'lowpass', freq: 800, freqEnd: 60, gain: 1, attack: 0.005, rate: 0.5 }); this.tone(d, t, 0.8, { freq: 60, freqEnd: 30, gain: 0.6 }); break;
      case 'chime': [0, 4, 7, 12].forEach((n, i) => this.tone(d, t + i * 0.09, 1.2, { type: 'sine', freq: 523.25 * Math.pow(2, n / 12), gain: 0.12 })); break;
      case 'quest': [0, 7, 12, 16, 19].forEach((n, i) => { this.tone(d, t + i * 0.1, 1.6, { type: 'triangle', freq: 392 * Math.pow(2, n / 12), gain: 0.1 }); this.tone(d, t + i * 0.1, 1.6, { type: 'sine', freq: 784 * Math.pow(2, n / 12), gain: 0.04 }); }); break;
      case 'chapter': [0, 4, 7, 11, 14].forEach((n, i) => this.tone(d, t + i * 0.18, 3, { type: 'sine', freq: 196 * Math.pow(2, n / 12), gain: 0.1 })); this.tone(d, t, 3.5, { type: 'triangle', freq: 98, gain: 0.1 }); break;
      case 'talk': this.tone(d, t, 0.05, { type: 'square', freq: (300 + Math.random() * 120) * pitch, gain: 0.04, filter: 1500 }); break;
      case 'portal': this.tone(d, t, 2.5, { type: 'sawtooth', freq: 70, freqEnd: 140, gain: 0.15, filter: 500, vibrato: [5, 6] }); this.noise(d, t, 2.5, { type: 'bandpass', freq: 400, freqEnd: 2000, q: 3, gain: 0.25, attack: 0.5 }); break;
      case 'whoosh': this.noise(d, t, 1.2, { type: 'bandpass', freq: 300, freqEnd: 3000, q: 1.5, gain: 0.6, attack: 0.3 }); this.tone(d, t, 1.2, { freq: 80, freqEnd: 400, gain: 0.2 }); break;
      case 'levelup': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(d, t + i * 0.07, 0.5, { type: 'triangle', freq: 660 * Math.pow(2, n / 12), gain: 0.08 })); break;
      // creatures
      case 'bloomhog': this.tone(d, t, 0.28 * r(), { type: 'sawtooth', freq: 140 * r(), freqEnd: 100, gain: 0.18, filter: 700, vibrato: [28, 25] }); break;
      case 'woolback': this.tone(d, t, 0.5, { type: 'sawtooth', freq: 330 * r(), freqEnd: 300, gain: 0.12, filter: 1600, vibrato: [11, 20] }); break;
      case 'cluckling': for (let i = 0; i < 3; i++) this.tone(d, t + i * 0.09, 0.06, { type: 'square', freq: 900 * r(), freqEnd: 700, gain: 0.07, filter: 2500 }); break;
      case 'mossdeer': this.tone(d, t, 0.45, { type: 'sine', freq: 520 * r(), freqEnd: 380, gain: 0.12, vibrato: [6, 12] }); break;
      case 'husk': this.tone(d, t, 0.9, { type: 'sawtooth', freq: 95 * r(), freqEnd: 70, gain: 0.22, filter: 420, vibrato: [4, 8] }); this.noise(d, t, 0.8, { type: 'lowpass', freq: 400, gain: 0.15, attack: 0.2 }); break;
      case 'bonearcher': for (let i = 0; i < 4; i++) this.noise(d, t + i * 0.05, 0.03, { type: 'bandpass', freq: 2500 + Math.random() * 1500, q: 4, gain: 0.3 }); break;
      case 'gloomspider': this.noise(d, t, 0.5, { type: 'highpass', freq: 3000, gain: 0.2, attack: 0.05 }); this.tone(d, t, 0.3, { type: 'square', freq: 80, gain: 0.05, filter: 300 }); break;
      case 'wisp': this.noise(d, t, 0.6, { type: 'bandpass', freq: 900, q: 0.7, gain: 0.3, attack: 0.1, freqEnd: 1800 }); this.tone(d, t, 0.6, { type: 'sine', freq: 300, freqEnd: 600, gain: 0.06, vibrato: [12, 30] }); break;
      case 'fireball': this.noise(d, t, 0.5, { type: 'lowpass', freq: 1500, freqEnd: 300, gain: 0.5 }); break;
      case 'crawler': this.noise(d, t, 0.25, { type: 'bandpass', freq: 600, q: 3, gain: 0.3 }); this.tone(d, t, 0.25, { type: 'square', freq: 60, gain: 0.08, filter: 300 }); break;
      case 'brute': this.tone(d, t, 1.0, { type: 'sawtooth', freq: 70, freqEnd: 45, gain: 0.35, filter: 300, vibrato: [7, 6] }); this.noise(d, t, 0.9, { type: 'lowpass', freq: 300, gain: 0.3 }); break;
      case 'drifter': [0, 3, 7].forEach((n, i) => this.tone(d, t + i * 0.12, 1.2, { type: 'sine', freq: 880 * Math.pow(2, n / 12) * r(), gain: 0.05, vibrato: [5, 8] })); break;
      case 'warden': this.tone(d, t, 2.2, { type: 'sawtooth', freq: 55, freqEnd: 38, gain: 0.5, filter: 380, vibrato: [3, 5] }); this.tone(d, t, 2.2, { type: 'sine', freq: 110, freqEnd: 76, gain: 0.25 }); this.noise(d, t, 2, { type: 'lowpass', freq: 500, gain: 0.35, attack: 0.3 }); break;
      case 'shatter': for (let i = 0; i < 8; i++) this.tone(d, t + i * 0.02, 0.6, { freq: 1200 + Math.random() * 3000, gain: 0.08 }); this.noise(d, t, 0.6, { type: 'highpass', freq: 2500, gain: 0.5 }); this.tone(d, t, 0.8, { freq: 200, freqEnd: 50, gain: 0.3 }); break;
      case 'orb': this.tone(d, t, 0.5, { type: 'sine', freq: 600, freqEnd: 200, gain: 0.15, vibrato: [20, 50] }); break;
      case 'npc': this.tone(d, t, 0.25, { type: 'triangle', freq: 330 * pitch, freqEnd: 390 * pitch, gain: 0.08, filter: 1800 }); break;
    }
  }

  // ---------------- generative music ----------------
  setMusic(mood) {
    if (!this.enabled) { this.pendingMood = mood; return; }
    if (this.musicMood === mood) return;
    this.musicMood = mood;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (!mood) return;
    this.nextNoteTime = this.ctx.currentTime + 0.5;
    this.step = 0;
    this.musicTimer = setInterval(() => this.schedule(), 120);
  }
  schedule() {
    const c = this.ctx; if (!c) return;
    const M = MUSIC[this.musicMood]; if (!M) return;
    while (this.nextNoteTime < c.currentTime + 0.6) {
      const t = this.nextNoteTime, s = this.step++;
      const bar = Math.floor(s / M.steps) % M.chords.length;
      const chord = M.chords[bar];
      const dest = this.music;
      // pad on bar start
      if (s % M.steps === 0) {
        for (const n of chord) {
          this.musicTone(dest, t, M.beat * M.steps * 1.1, M.root * Math.pow(2, n / 12), M.padGain, M.padType);
        }
        if (M.bass) this.musicTone(dest, t, M.beat * M.steps, M.root / 2 * Math.pow(2, chord[0] / 12), M.padGain * 1.2, 'sine');
      }
      // melody plucks
      if (Math.random() < M.density && (s % 2 === 0 || Math.random() < 0.3)) {
        const scale = M.scale;
        const n = scale[Math.floor(Math.random() * scale.length)] + (Math.random() < 0.3 ? 12 : 0);
        this.pluck(dest, t, M.root * 2 * Math.pow(2, n / 12), M.pluckGain, M.pluckDecay);
      }
      if (M.drum && s % 4 === 0) { this.drum(dest, t, s % 8 === 0 ? 1 : 0.6); }
      this.nextNoteTime += M.beat;
    }
  }
  musicTone(dest, t, dur, freq, gain, type = 'sine') {
    const c = this.ctx;
    const o = c.createOscillator(), o2 = c.createOscillator(); o.type = type; o2.type = type;
    o.frequency.value = freq; o2.frequency.value = freq * 1.004;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(dest); g.connect(this.musicRev);
    o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
  }
  pluck(dest, t, freq, gain, decay) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest); g.connect(this.musicRev);
    o.start(t); o2.start(t); o.stop(t + decay + 0.1); o2.stop(t + decay + 0.1);
  }
  drum(dest, t, v) {
    const c = this.ctx;
    const o = c.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    const g = c.createGain(); g.gain.setValueAtTime(0.45 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.45);
  }
}

const MUSIC = {
  title: { root: 220, beat: 0.42, steps: 8, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]], scale: [0, 2, 4, 7, 9, 11, 12, 14], density: 0.55, padGain: 0.028, pluckGain: 0.07, pluckDecay: 1.6, padType: 'triangle', bass: true },
  overworld: { root: 196, beat: 0.5, steps: 8, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]], scale: [0, 2, 4, 7, 9, 12], density: 0.35, padGain: 0.022, pluckGain: 0.06, pluckDecay: 2.2, padType: 'sine', bass: true },
  night: { root: 174.6, beat: 0.6, steps: 8, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], scale: [0, 3, 5, 7, 10, 12], density: 0.25, padGain: 0.022, pluckGain: 0.05, pluckDecay: 2.6, padType: 'sine', bass: true },
  cinder: { root: 130.8, beat: 0.55, steps: 8, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 6], [-2, 1, 5]], scale: [0, 1, 3, 5, 7, 8, 10], density: 0.28, padGain: 0.03, pluckGain: 0.05, pluckDecay: 1.8, padType: 'sawtooth', bass: true },
  void: { root: 146.8, beat: 0.65, steps: 8, chords: [[0, 4, 8], [2, 6, 10], [-2, 2, 6], [0, 4, 10]], scale: [0, 2, 4, 6, 8, 10, 12], density: 0.3, padGain: 0.026, pluckGain: 0.05, pluckDecay: 3, padType: 'sine', bass: true },
  boss: { root: 110, beat: 0.28, steps: 8, chords: [[0, 3, 7], [0, 3, 8], [-2, 2, 5], [-1, 3, 6]], scale: [0, 3, 5, 6, 7, 10], density: 0.6, padGain: 0.03, pluckGain: 0.07, pluckDecay: 0.6, padType: 'sawtooth', bass: true, drum: true },
  credits: { root: 261.6, beat: 0.45, steps: 8, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [-5, -1, 2, 5]], scale: [0, 2, 4, 7, 9, 11, 12], density: 0.6, padGain: 0.03, pluckGain: 0.07, pluckDecay: 2, padType: 'triangle', bass: true },
};

const audio = new AudioEngine();
