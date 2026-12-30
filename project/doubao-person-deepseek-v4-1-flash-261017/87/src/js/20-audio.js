'use strict';

/* ============================================================
 * TerraGlow · 20 Web Audio 轻量合成音效（无任何外部音频素材）
 * ============================================================ */

const Sound = {
  ctx: null,
  master: null,
  enabled: true,
  noiseBuf: null,
  lastMineAt: 0,
  lastPickupAt: 0,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.3;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (err) {
      this.ctx = null;
    }
  },

  resume() {
    if (!this.enabled) return;
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  setEnabled(on) {
    this.enabled = !!on;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.3 : 0, this.ctx.currentTime, 0.02);
    }
    if (this.enabled) this.resume();
  },

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  },

  noise(dur, vol, filterType, f0, f1, q, delay) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(f0 || 800, t0);
    if (f1) filter.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    filter.Q.value = q || 0.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  },

  uiClick() {
    this.tone(620, 0.05, 'triangle', 0.055, 760);
  },

  jump() {
    this.tone(230, 0.12, 'triangle', 0.07, 420);
  },

  land() {
    this.noise(0.07, 0.05, 'lowpass', 420, 180, 0.6);
  },

  mine(tileId) {
    const now = performance.now();
    if (now - this.lastMineAt < 105) return;
    this.lastMineAt = now;
    const base = 420 + (tileId % 5) * 85;
    this.noise(0.055, 0.075, 'bandpass', base, base * 0.62, 1.2);
    this.tone(base * 0.42, 0.035, 'square', 0.022, base * 0.3);
  },

  breakTile(tileId) {
    const heavy = tileId === T.STONE || tileId === T.COPPER || tileId === T.IRON || tileId === T.GOLD || tileId === T.CRYSTAL;
    this.noise(heavy ? 0.2 : 0.14, heavy ? 0.18 : 0.13, heavy ? 'bandpass' : 'lowpass', heavy ? 620 : 860, heavy ? 190 : 260, 0.8);
    this.tone(heavy ? 130 : 190, 0.1, 'square', 0.055, heavy ? 72 : 100);
  },

  pickup() {
    const now = performance.now();
    if (now - this.lastPickupAt < 55) return;
    this.lastPickupAt = now;
    const p = 1 + (now % 3) * 0.05;
    this.tone(760 * p, 0.07, 'sine', 0.075, 1080 * p);
    this.tone(1140 * p, 0.09, 'sine', 0.055, 1440 * p, 0.045);
  },

  sword(heavy) {
    this.noise(0.17, 0.13, 'bandpass', heavy ? 520 : 780, heavy ? 2100 : 2500, 1.4);
    this.tone(heavy ? 300 : 380, 0.12, 'sawtooth', 0.035, heavy ? 130 : 190);
  },

  hit() {
    this.noise(0.09, 0.16, 'lowpass', 520, 160, 0.7);
    this.tone(150, 0.1, 'square', 0.1, 62);
  },

  mobDie() {
    this.tone(260, 0.14, 'triangle', 0.085, 90);
    this.noise(0.2, 0.09, 'lowpass', 680, 160, 0.7, 0.02);
  },

  hurt() {
    this.tone(170, 0.2, 'sawtooth', 0.11, 72);
    this.noise(0.13, 0.12, 'lowpass', 500, 150, 0.7);
  },

  torch() {
    this.noise(0.22, 0.13, 'bandpass', 420, 1350, 0.9);
    this.tone(240, 0.12, 'sine', 0.065, 480);
  },

  place() {
    this.tone(165, 0.085, 'triangle', 0.1, 96);
    this.noise(0.06, 0.075, 'lowpass', 680, 260, 0.8);
  },

  craft() {
    this.tone(523, 0.09, 'triangle', 0.085, 660, 0);
    this.tone(659, 0.1, 'triangle', 0.085, 784, 0.07);
    this.tone(880, 0.14, 'sine', 0.07, 1100, 0.14);
  },

  drink() {
    this.tone(460, 0.09, 'sine', 0.075, 720);
    this.tone(760, 0.12, 'sine', 0.065, 980, 0.08);
    this.tone(1020, 0.16, 'triangle', 0.055, 1280, 0.16);
  },

  objective() {
    this.tone(660, 0.12, 'triangle', 0.065, 880);
    this.tone(990, 0.18, 'sine', 0.06, 1320, 0.1);
  },

  death() {
    this.tone(240, 0.4, 'sawtooth', 0.1, 76);
    this.tone(180, 0.55, 'triangle', 0.085, 54, 0.12);
    this.noise(0.45, 0.09, 'lowpass', 500, 90, 0.7, 0.05);
  },

  respawn() {
    this.tone(330, 0.16, 'sine', 0.08, 495);
    this.tone(495, 0.18, 'sine', 0.075, 660, 0.12);
    this.tone(660, 0.24, 'triangle', 0.065, 880, 0.24);
  },
};