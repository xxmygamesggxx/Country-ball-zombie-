// Fully synthesized audio (WebAudio): weapons, zombies, screams, sirens, radio static, ambience and a
// generative score that shifts mood with the action. No audio files are needed.
export class AudioSys {
  constructor() {
    this.ctx = null; this.enabled = true; this.listener = { x: 0, z: 0 };
    this.volume = { master: 0.8, sfx: 0.9, music: 0.55 };
    this.last = {}; this.loops = {};
    this.mood = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.volume.master; this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6; this.comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = this.volume.sfx; this.sfx.connect(this.comp);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.volume.music; this.musicBus.connect(this.master);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // simple reverb impulse
    this.verb = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3); }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.25; this.verb.connect(vg); vg.connect(this.comp);
  }
  setVolume(kind, v) { this.volume[kind] = v; if (!this.ctx) return; ({ master: this.master, sfx: this.sfx, music: this.musicBus })[kind].gain.value = v; }
  get t() { return this.ctx.currentTime; }
  ok(key, gap) {
    if (!this.ctx || !this.enabled) return false;
    const now = performance.now();
    if (this.last[key] && now - this.last[key] < gap) return false;
    this.last[key] = now; return true;
  }
  att(x, z, range = 70) {
    if (x === undefined) return 1;
    const d = Math.hypot(x - this.listener.x, z - this.listener.z);
    return Math.max(0, 1 - d / range) ** 1.3;
  }
  pan(x) { const p = this.ctx.createStereoPanner(); p.pan.value = x === undefined ? 0 : Math.max(-0.8, Math.min(0.8, (x - this.listener.x) / 40)); return p; }
  env(node, peak, a, d, t0 = this.t) { node.gain.setValueAtTime(0.0001, t0); node.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a); node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
  noiseSrc(rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate; s.loop = true; s.start(this.t, Math.random()); return s; }
  out(node, x, verb = 0.3) {
    const p = this.pan(x); node.connect(p); p.connect(this.sfx);
    if (verb) { const g = this.ctx.createGain(); g.gain.value = verb; p.connect(g); g.connect(this.verb); }
  }

  shot(x, z, weapon = 'pistol') {
    if (!this.ok('shot', 28)) return;
    const v = this.att(x, z, 90); if (v <= 0.01) return;
    const c = this.ctx, t = this.t;
    const n = this.noiseSrc(1), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = weapon === 'rifle' ? 1100 : weapon === 'mp5' ? 1600 : 2000; f.Q.value = 0.7;
    const g = c.createGain(); this.env(g, 0.6 * v, 0.002, weapon === 'rifle' ? 0.22 : 0.13);
    n.connect(f); f.connect(g); this.out(g, x, 0.45); n.stop(t + 0.4);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(weapon === 'rifle' ? 140 : 180, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const og = c.createGain(); this.env(og, 0.7 * v, 0.002, 0.12); o.connect(og); this.out(og, x, 0); o.start(t); o.stop(t + 0.2);
  }
  groan(x, z, loud = false) {
    if (!this.ok('groan', loud ? 150 : 600)) return;
    const v = this.att(x, z, 45) * (loud ? 1 : 0.6); if (v <= 0.02) return;
    const c = this.ctx, t = this.t, dur = 0.9 + Math.random() * 0.7;
    const o = c.createOscillator(); o.type = 'sawtooth'; const base = 70 + Math.random() * 60;
    o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.2), t + dur);
    const lfo = c.createOscillator(); lfo.frequency.value = 5 + Math.random() * 5; const lg = c.createGain(); lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 6;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 400 + Math.random() * 300; f2.Q.value = 3;
    const g = c.createGain(); this.env(g, 0.35 * v, 0.15, dur);
    o.connect(f); f.connect(f2); f2.connect(g); this.out(g, x, 0.3);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.3); lfo.stop(t + dur + 0.3);
  }
  zombieDeath(x, z) { this.groan(x, z, true); }
  scream(x, z, big = false) {
    if (!this.ok('scream', 350)) return;
    const v = this.att(x, z, 60) * (big ? 1 : 0.7); if (v <= 0.02) return;
    const c = this.ctx, t = this.t, dur = 0.5 + Math.random() * 0.5;
    const o = c.createOscillator(); o.type = 'sawtooth'; const f0 = 600 + Math.random() * 400;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.5, t + 0.1); o.frequency.linearRampToValueAtTime(f0 * 0.9, t + dur);
    const lfo = c.createOscillator(); lfo.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 30; lfo.connect(lg); lg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2;
    const g = c.createGain(); this.env(g, 0.22 * v, 0.03, dur);
    o.connect(f); f.connect(g); this.out(g, x, 0.4); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }
  hurt(x, z) {
    if (!this.ok('hurt', 120)) return;
    const v = this.att(x, z, 50); if (v <= 0.02) return;
    const c = this.ctx, t = this.t;
    const n = this.noiseSrc(0.6), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = c.createGain(); this.env(g, 0.35 * v, 0.005, 0.12); n.connect(f); f.connect(g); this.out(g, x, 0.1); n.stop(t + 0.3);
  }
  turning(x, z) { this.groan(x, z, true); this.heartbeat(); }
  thud(x, z, big = false) {
    if (!this.ok('thud', big ? 0 : 90)) return;
    const v = this.att(x, z, 60); if (v <= 0.02) return;
    const c = this.ctx, t = this.t;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(big ? 90 : 120, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.2);
    const g = c.createGain(); this.env(g, (big ? 0.7 : 0.35) * v, 0.004, 0.22); o.connect(g); this.out(g, x, 0.2); o.start(t); o.stop(t + 0.3);
    const n = this.noiseSrc(0.4), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const ng = c.createGain(); this.env(ng, 0.25 * v, 0.003, 0.1); n.connect(f); f.connect(ng); this.out(ng, x, 0.1); n.stop(t + 0.2);
  }
  // heavy guns: tank cannon, autocannon, howitzer (far = deeper, longer tail)
  cannon(x, z, far = false) {
    if (!this.ctx || !this.ok('cannon', 70)) return;
    const v = this.att(x, z, 160); if (v <= 0.01) return;
    const c = this.ctx, t = this.t;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(far ? 70 : 95, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    const g = c.createGain(); this.env(g, 0.9 * v, 0.003, far ? 0.9 : 0.5); o.connect(g); this.out(g, x, 0.6); o.start(t); o.stop(t + 1.1);
    const n = this.noiseSrc(0.5), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const ng = c.createGain(); this.env(ng, 0.6 * v, 0.002, 0.4); n.connect(f); f.connect(ng); this.out(ng, x, 0.6); n.stop(t + 0.6);
  }
  boom(x, z, heavy = false) {
    if (!this.ctx || !this.ok('boom', 60)) return;
    const v = this.att(x, z, heavy ? 200 : 140); if (v <= 0.01) return;
    const c = this.ctx, t = this.t;
    const n = this.noiseSrc(0.3), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const g = c.createGain(); this.env(g, (heavy ? 1.0 : 0.7) * v, 0.004, heavy ? 1.6 : 1.0); n.connect(f); f.connect(g); this.out(g, x, 0.8); n.stop(t + 2);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(22, t + 0.8);
    const og = c.createGain(); this.env(og, 0.9 * v, 0.004, 0.8); o.connect(og); this.out(og, x, 0); o.start(t); o.stop(t + 1);
  }
  // helicopter rotor loop (volume follows the nearest aircraft)
  rotor(on = true, vol = 0.1) {
    if (!this.ctx) return;
    if (!on) return this.stop('rotor', 1);
    this.loop('rotor', () => {
      const c = this.ctx, n = this.noiseSrc(0.6), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const g = c.createGain(); g.gain.value = 0;
      const lfo = c.createOscillator(); lfo.frequency.value = 18; const lg = c.createGain(); lg.gain.value = 0.5;
      const am = c.createGain(); am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); lfo.start();
      n.connect(f); f.connect(am); am.connect(g); g.connect(this.sfx);
      return { nodes: [n, lfo], gain: g };
    });
    const l = this.loops.rotor; if (l) l.gain.gain.setTargetAtTime(vol, this.t, 0.3);
  }
  crash(x, z) {
    const v = this.att(x, z, 90); if (!this.ctx || v <= 0.02) return;
    const c = this.ctx, t = this.t;
    const n = this.noiseSrc(0.8), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.4;
    const g = c.createGain(); this.env(g, 0.8 * v, 0.005, 0.9); n.connect(f); f.connect(g); this.out(g, x, 0.5); n.stop(t + 1.2);
    this.thud(x, z, true);
  }
  ui(kind = 'click') {
    if (!this.ok('ui' + kind, 60)) return;
    const c = this.ctx, t = this.t;
    const freqs = { click: [880], select: [660, 990], order: [520, 780], rescue: [523, 659, 784], build: [300, 450], error: [220, 160], alert: [880, 660, 880], objective: [523, 659, 784, 1046] }[kind] || [800];
    freqs.forEach((f, i) => {
      const o = c.createOscillator(); o.type = kind === 'error' ? 'square' : 'triangle'; o.frequency.value = f;
      const g = c.createGain(); this.env(g, 0.12, 0.005, 0.12, t + i * 0.07); o.connect(g); g.connect(this.sfx); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.2);
    });
  }
  radio() {
    if (!this.ok('radio', 300)) return;
    const c = this.ctx, t = this.t;
    const n = this.noiseSrc(1), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.5;
    const g = c.createGain(); this.env(g, 0.12, 0.01, 0.25); n.connect(f); f.connect(g); g.connect(this.sfx); n.stop(t + 0.4);
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1200; const og = c.createGain(); this.env(og, 0.04, 0.005, 0.06, t + 0.25); o.connect(og); og.connect(this.sfx); o.start(t + 0.25); o.stop(t + 0.4);
  }
  heartbeat() {
    if (!this.ok('hb', 900)) return;
    const c = this.ctx, t = this.t;
    for (const dt of [0, 0.28]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(60, t + dt); o.frequency.exponentialRampToValueAtTime(35, t + dt + 0.15);
      const g = c.createGain(); this.env(g, 0.5, 0.01, 0.18, t + dt); o.connect(g); g.connect(this.sfx); o.start(t + dt); o.stop(t + dt + 0.3);
    }
  }
  beep(freq = 1000, dur = 0.08, vol = 0.12) {
    if (!this.ctx) return;
    const c = this.ctx, t = this.t;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  syringe() { if (!this.ctx) return; const c = this.ctx, t = this.t; const n = this.noiseSrc(2), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4000; const g = c.createGain(); this.env(g, 0.15, 0.2, 0.6); n.connect(f); f.connect(g); g.connect(this.sfx); n.stop(t + 1); }
  bite(x, z) { this.hurt(x, z); this.thud(x, z); }

  // ----- loops -----
  loop(name, build) {
    if (!this.ctx || this.loops[name]) return;
    this.loops[name] = build();
  }
  stop(name, fade = 0.8) {
    const l = this.loops[name]; if (!l) return;
    delete this.loops[name];
    const t = this.t;
    l.gain.gain.cancelScheduledValues(t); l.gain.gain.setValueAtTime(l.gain.gain.value, t); l.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => l.nodes.forEach((n) => { try { n.stop(); } catch (e) { /* already stopped */ } }), fade * 1000 + 100);
  }
  stopAll() { Object.keys(this.loops).forEach((k) => this.stop(k, 0.5)); }
  siren(on = true, vol = 0.12) {
    if (!on) return this.stop('siren');
    this.loop('siren', () => {
      const c = this.ctx, o = c.createOscillator(); o.type = 'square';
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 0.9;
      const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(o.frequency); o.frequency.value = 780;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400;
      const g = c.createGain(); g.gain.value = vol; o.connect(f); f.connect(g); g.connect(this.sfx);
      o.start(); lfo.start();
      return { gain: g, nodes: [o, lfo] };
    });
  }
  wind(on = true, vol = 0.18) {
    if (!on) return this.stop('wind');
    this.loop('wind', () => {
      const c = this.ctx, n = this.noiseSrc(0.5), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.15; const lg = c.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      const g = c.createGain(); g.gain.value = vol; n.connect(f); f.connect(g); g.connect(this.sfx);
      return { gain: g, nodes: [n, lfo] };
    });
  }
  crowd(on = true, vol = 0.1) {
    if (!on) return this.stop('crowd');
    this.loop('crowd', () => {
      const c = this.ctx, n = this.noiseSrc(0.9), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 1.2;
      const lfo = c.createOscillator(); lfo.frequency.value = 3.3; const lg = c.createGain(); lg.gain.value = vol * 0.4; lfo.connect(lg);
      const g = c.createGain(); g.gain.value = vol; lg.connect(g.gain); n.connect(f); f.connect(g); g.connect(this.sfx); lfo.start();
      return { gain: g, nodes: [n, lfo] };
    });
  }
  hum(on = true, vol = 0.05) { // lab fluorescent hum
    if (!on) return this.stop('hum');
    this.loop('hum', () => {
      const c = this.ctx, o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const g = c.createGain(); g.gain.value = vol; o.connect(f); f.connect(g); g.connect(this.sfx); o.start();
      return { gain: g, nodes: [o] };
    });
  }
  flatline(on = true) {
    if (!on) return this.stop('flat', 0.2);
    this.loop('flat', () => { const c = this.ctx, o = c.createOscillator(); o.frequency.value = 1000; const g = c.createGain(); g.gain.value = 0.08; o.connect(g); g.connect(this.sfx); o.start(); return { gain: g, nodes: [o] }; });
  }

  // ----- generative score -----
  music(mood) {
    if (!this.ctx || mood === this.mood) return;
    this.mood = mood;
    this.stop('music', 2.5);
    if (!mood || mood === 'silence') return;
    const c = this.ctx;
    const roots = { ambient: 55, tension: 49, combat: 55, victory: 65.4, dread: 41.2, lab: 61.7 };
    const root = roots[mood] || 55;
    const nodes = [], g = c.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(1, this.t + 3); g.connect(this.musicBus);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = mood === 'combat' ? 1400 : 700; lp.connect(g);
    const chord = mood === 'victory' ? [1, 1.25, 1.5, 2] : mood === 'combat' ? [1, 1.189, 1.5, 2] : [1, 1.189, 1.498, 1.781];
    chord.forEach((r, i) => {
      for (const det of [-6, 6]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = root * r * 2; o.detune.value = det + i * 2;
        const og = c.createGain(); og.gain.value = 0.035; o.connect(og); og.connect(lp); o.start(); nodes.push(o);
      }
    });
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = root; const sg = c.createGain(); sg.gain.value = 0.18; sub.connect(sg); sg.connect(g); sub.start(); nodes.push(sub);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); nodes.push(lfo);
    if (mood === 'combat' || mood === 'tension') {
      // pulsing drum: a sine thump driven by a scheduler interval
      const bpm = mood === 'combat' ? 112 : 72;
      const iv = setInterval(() => {
        if (this.mood !== mood || !this.ctx) { clearInterval(iv); return; }
        const t = this.t;
        const o = c.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
        const dg = c.createGain(); this.env(dg, mood === 'combat' ? 0.5 : 0.3, 0.005, 0.35, t); o.connect(dg); dg.connect(this.musicBus); o.start(t); o.stop(t + 0.5);
      }, 60000 / bpm);
    }
    this.loops.music = { gain: g, nodes };
  }
}

export const audio = new AudioSys();
