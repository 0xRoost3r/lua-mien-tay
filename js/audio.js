/* ============================================================
   LÚA MIỀN TÂY — audio.js
   100% procedural Web Audio API sound engine (no audio files)
   - D12 pump & rotary tiller: rhythmic diesel "phành phạch"
   - Pumping water splash, seed scatter rustle, spray mist hiss
   - Cash register / coin chime when selling rice
   ============================================================ */
'use strict';

class DieselEngineSound {
  constructor(sound, opts) {
    this.sound = sound;
    this.opts = Object.assign({ period: 0.29, baseFreq: 46, noiseHz: 150, volume: 0.16, subAccent: 0.62 }, opts);
    this.running = false;
    this.timer = null;
    this.out = null;
    this.rumble = null;
    this.secondTimer = null;
  }
  start() {
    const s = this.sound;
    if (!s.ctx || this.running) return;
    this.running = true;
    const c = s.ctx;
    const out = c.createGain();
    out.gain.value = 0.0001;
    out.connect(s.sfxBus);
    out.gain.setTargetAtTime(this.opts.volume, c.currentTime, 0.06);
    this.out = out;

    // Continuous low diesel rumble
    const src = c.createBufferSource();
    src.buffer = s.noiseBuffer;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = this.opts.noiseHz;
    lp.Q.value = 0.9;
    const ng = c.createGain();
    ng.gain.value = 0.38;
    src.connect(lp); lp.connect(ng); ng.connect(out);
    src.start();
    this.rumble = { src, ng };

    const periodMs = this.opts.period * 1000;
    const tick = () => {
      if (!this.running || !this.out) return;
      const now = c.currentTime + 0.015;
      this._chugAt(now, 1.0);
      // second, softer "phạch" of the putt-putt cycle
      const t2 = this.opts.period * 0.42;
      this.secondTimer = setTimeout(() => {
        if (this.running && this.out) this._chugAt(c.currentTime + 0.005, this.opts.subAccent);
      }, t2 * 1000);
    };
    tick();
    this.timer = setInterval(tick, periodMs);
  }
  _chugAt(t, amp) {
    const c = this.sound.ctx;
    const out = this.out;
    if (!c || !out) return;
    const P = this.opts.period;
    // Low thumping cylinder pulse (sawtooth -> lowpass)
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(this.opts.baseFreq * 2.0, t);
    o.frequency.exponentialRampToValueAtTime(this.opts.baseFreq * 0.72, t + P * 0.5);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 270;
    lp.Q.value = 1.3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp * 0.95, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + P * 0.66);
    o.connect(lp); lp.connect(g); g.connect(out);
    o.start(t); o.stop(t + P * 0.75);

    // Exhaust "pff" noise puff
    const n = c.createBufferSource();
    n.buffer = this.sound.noiseBuffer;
    n.loop = true;
    const nf = c.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = this.opts.noiseHz * 2.5;
    nf.Q.value = 0.7;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(amp * 0.6, t + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    n.connect(nf); nf.connect(ng); ng.connect(out);
    n.start(t, Math.random() * 1.2); n.stop(t + 0.16);
  }
  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.secondTimer) { clearTimeout(this.secondTimer); this.secondTimer = null; }
    const out = this.out, rumble = this.rumble;
    this.out = null; this.rumble = null;
    if (out && this.sound.ctx) {
      const c = this.sound.ctx, now = c.currentTime;
      try {
        out.gain.cancelScheduledValues(now);
        out.gain.setTargetAtTime(0.0001, now, 0.05);
      } catch (e) { /* noop */ }
      setTimeout(() => {
        try { if (rumble && rumble.src) rumble.src.stop(); } catch (e) { /* noop */ }
        try { out.disconnect(); } catch (e) { /* noop */ }
      }, 320);
    }
  }
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.ready = false;
    this.tillerOn = false;
    this.pumpOn = false;
    this.mistOn = false;
    this.rainOn = false;
    this.rotorOn = false;
    this.loops = null;
    this.tiller = new DieselEngineSound(this, { period: 0.265, baseFreq: 54, noiseHz: 180, volume: 0.125, subAccent: 0.58 });
    this.pumpEngine = new DieselEngineSound(this, { period: 0.33, baseFreq: 41, noiseHz: 135, volume: 0.17, subAccent: 0.68 });
  }

  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.92;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);

      // 2-second reusable white-noise buffer
      const len = Math.floor(c.sampleRate * 2);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // Continuous noise loops (silent until switched on)
      this.loops = {
        water: this._makeNoiseLoop({ hp: 480, bp: 1050, q: 0.65, lp: 4800, gain: 0.06 }),
        mist: this._makeNoiseLoop({ hp: 3200, bp: 5400, q: 0.45, gain: 0.04 }),
        rain: this._makeNoiseLoop({ hp: 1700, lp: 6500, gain: 0.03 }),
        rotor: this._makeNoiseLoop({ hp: 80, bp: 230, q: 0.85, lp: 950, gain: 0.05 })
      };
      this.ready = true;
      this._sync();
      this.resume();
    } catch (e) {
      console.warn('[audio] Web Audio init failed:', e);
      this.ctx = null; this.ready = false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _makeNoiseLoop({ hp, bp, q, lp, gain }) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    let node = src;
    if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (bp) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = q || 0.7; node.connect(f); node = f; }
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    const g = c.createGain(); g.gain.value = 0.0001;
    node.connect(g); g.connect(this.sfxBus);
    src.start();
    return {
      gain: g, target: gain,
      set(v, time = 0.07) {
        try { g.gain.setTargetAtTime(Math.max(0.0001, v), c.currentTime, time); } catch (e) { /* noop */ }
      }
    };
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      try { this.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, this.ctx.currentTime, 0.03); } catch (e) { /* noop */ }
    }
  }

  _sync() {
    if (!this.ctx) return;
    if (this.tillerOn) this.tiller.start(); else this.tiller.stop();
    if (this.pumpOn) this.pumpEngine.start(); else this.pumpEngine.stop();
    if (this.loops) {
      this.loops.water.set(this.pumpOn ? this.loops.water.target : 0.0001, 0.12);
      this.loops.mist.set(this.mistOn ? this.loops.mist.target : 0.0001, 0.08);
      this.loops.rain.set(this.rainOn ? this.loops.rain.target : 0.0001, 0.2);
      this.loops.rotor.set(this.rotorOn ? this.loops.rotor.target : 0.0001, 0.08);
    }
  }
  setRotor(on) {
    on = !!on;
    if (on === this.rotorOn) return;
    this.rotorOn = on;
    if (this.ctx && this.loops) this.loops.rotor.set(on ? this.loops.rotor.target : 0.0001, 0.08);
  }

  setTiller(on) {
    on = !!on;
    if (on === this.tillerOn) return;
    this.tillerOn = on;
    if (this.ctx) { if (on) { this.tiller.start(); } else this.tiller.stop(); }
  }
  setPump(on) {
    on = !!on;
    if (on === this.pumpOn) return;
    this.pumpOn = on;
    if (this.ctx) {
      if (on) { this.pumpEngine.start(); this.loops.water.set(this.loops.water.target, 0.14); }
      else { this.pumpEngine.stop(); this.loops.water.set(0.0001, 0.14); }
    }
  }
  setMist(on) {
    on = !!on;
    if (on === this.mistOn) return;
    this.mistOn = on;
    if (this.ctx && this.loops) this.loops.mist.set(on ? this.loops.mist.target : 0.0001, 0.08);
  }
  setRain(on) {
    on = !!on;
    if (on === this.rainOn) return;
    this.rainOn = on;
    if (this.ctx && this.loops) this.loops.rain.set(on ? this.loops.rain.target : 0.0001, 0.25);
  }

  /* Subtle continuous modulation for water & mist loops */
  update(t) {
    if (!this.ctx || !this.loops) return;
    if (this.pumpOn) {
      const w = 0.058 + 0.014 * Math.sin(t * 9.1) + 0.006 * Math.sin(t * 21.7);
      this.loops.water.set(w, 0.05);
    }
    if (this.mistOn) {
      const m = 0.036 + 0.008 * Math.sin(t * 13.3) + 0.004 * Math.sin(t * 29.0);
      this.loops.mist.set(m, 0.05);
    }
    if (this.rotorOn) {
      const r = 0.046 + 0.012 * Math.sin(t * 34.0) + 0.005 * Math.sin(t * 17.0);
      this.loops.rotor.set(r, 0.04);
    }
  }

  /* ---------------- One-shot helpers ---------------- */
  _tone({ freq = 440, dur = 0.18, type = 'sine', vol = 0.12, delay = 0, slideTo = null, pan = 0 }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.03);
  }
  _noiseBurst({ dur = 0.15, vol = 0.1, delay = 0, filterType = 'bandpass', freq = 2000, q = 0.8, hp = 0, lp = 0, attack = 0.008, rate = 1 }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    src.playbackRate.value = rate;
    let node = src;
    if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (filterType) { const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q; node.connect(f); node = f; }
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random() * 1.4); src.stop(t + dur + 0.03);
  }

  playClick() {
    if (!this.ctx) return;
    this._tone({ freq: 760, slideTo: 520, dur: 0.07, type: 'triangle', vol: 0.055 });
  }
  playSeed() {
    if (!this.ctx) return;
    // Grain scattering rustle: two bandpassed noise swishes + tiny grain ticks
    this._noiseBurst({ dur: 0.16, vol: 0.085, filterType: 'bandpass', freq: 2700, q: 0.9, hp: 900, attack: 0.012 });
    this._noiseBurst({ dur: 0.11, vol: 0.05, delay: 0.03, filterType: 'highpass', freq: 4200, attack: 0.01 });
    for (let i = 0; i < 4; i++) {
      this._tone({ freq: rand(2100, 3400), dur: 0.025, type: 'triangle', vol: 0.018, delay: 0.02 + i * 0.035 + rand(0, 0.012) });
    }
  }
  playHarvestSwish() {
    if (!this.ctx) return;
    this._noiseBurst({ dur: 0.2, vol: 0.075, filterType: 'bandpass', freq: 2300, q: 0.7, hp: 600, attack: 0.03 });
    this._noiseBurst({ dur: 0.14, vol: 0.05, delay: 0.08, filterType: 'highpass', freq: 3600, attack: 0.02 });
  }
  playCoin() {
    if (!this.ctx) return;
    // Cash register clunk
    this._noiseBurst({ dur: 0.09, vol: 0.12, filterType: 'lowpass', freq: 520, attack: 0.004 });
    this._tone({ freq: 150, slideTo: 70, dur: 0.13, type: 'square', vol: 0.055 });
    // "Ka-ching" bright arpeggio: E6 - G#6 - B6 - E7
    const notes = [1318.51, 1661.22, 1975.53, 2637.02, 3322.44];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: 0.42 - i * 0.03, type: 'triangle', vol: 0.095, delay: 0.06 + i * 0.065 });
      this._tone({ freq: f * 2, dur: 0.22, type: 'sine', vol: 0.03, delay: 0.06 + i * 0.065 });
    });
    this._noiseBurst({ dur: 0.45, vol: 0.03, delay: 0.07, filterType: 'highpass', freq: 6500, attack: 0.02 });
  }
  playSuccess() {
    if (!this.ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone({ freq: f, dur: 0.28, type: 'triangle', vol: 0.085, delay: i * 0.085 });
    });
  }
  playWarning() {
    if (!this.ctx) return;
    this._tone({ freq: 620, dur: 0.12, type: 'square', vol: 0.04 });
    this._tone({ freq: 470, dur: 0.16, type: 'square', vol: 0.04, delay: 0.16 });
  }
  playDanger() {
    if (!this.ctx) return;
    this._tone({ freq: 240, slideTo: 95, dur: 0.42, type: 'sawtooth', vol: 0.07 });
    this._tone({ freq: 180, slideTo: 70, dur: 0.5, type: 'sawtooth', vol: 0.05, delay: 0.12 });
  }
  playPatch() {
    if (!this.ctx) return;
    this._tone({ freq: 115, slideTo: 55, dur: 0.16, type: 'sine', vol: 0.13 });
    this._noiseBurst({ dur: 0.16, vol: 0.1, filterType: 'lowpass', freq: 520, attack: 0.006 });
    this._noiseBurst({ dur: 0.12, vol: 0.06, delay: 0.08, filterType: 'bandpass', freq: 1200, q: 1.2 });
  }
  playSputter() {
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) {
      this._noiseBurst({ dur: 0.1, vol: 0.09 - i * 0.012, delay: i * 0.14, filterType: 'lowpass', freq: 220 });
      this._tone({ freq: 46 - i * 3, slideTo: 30, dur: 0.13, type: 'sawtooth', vol: 0.07 - i * 0.01, delay: i * 0.14 });
    }
  }
  playHorn() {
    if (!this.ctx) return;
    [0, 0.28].forEach((d) => {
      this._tone({ freq: 233, dur: 0.24, type: 'sawtooth', vol: 0.055, delay: d });
      this._tone({ freq: 294, dur: 0.24, type: 'sawtooth', vol: 0.045, delay: d });
    });
  }
  playSplashBurst() {
    if (!this.ctx) return;
    this._noiseBurst({ dur: 0.32, vol: 0.08, filterType: 'bandpass', freq: 1400, q: 0.5, hp: 400, attack: 0.03 });
  }
}

const sound = new SoundEngine();
