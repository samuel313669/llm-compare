'use strict';
/* ==========================================================================
 * ThreeBody Orbit — 03-audio.js
 * 纯 Web Audio 合成：深空低频共鸣（drone）+ 潮汐碎裂颗粒噪声 + 并合低频冲击。
 * 全部按需延迟创建，用户首次开启音效时才构建节点；无任何外部音频素材。
 * ========================================================================== */
TB.AudioEngine = function () {
  this.ctx = null;
  this.enabled = false;
  this.master = null;
  this.nodes = [];
  this.noiseBuf = null;
  this.supported = !!(window.AudioContext || window.webkitAudioContext);
};

TB.AudioEngine.prototype._build = function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  this.ctx = ctx;
  const master = ctx.createGain();
  master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
  master.connect(comp); comp.connect(ctx.destination);
  this.master = master;

  /* 2 秒粉噪缓冲（用于 drone 风声与碎裂噪声） */
  const len = Math.floor(ctx.sampleRate * 2.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
  }
  this.noiseBuf = buf;

  /* ---- 深空共鸣层：三个低频正弦 + 轻微失谐 + 低通滤波 ---- */
  const droneBus = ctx.createGain();
  droneBus.gain.value = 0.5;
  droneBus.connect(master);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 2.2;
  lp.connect(droneBus);
  const freqs = [43.65, 65.41, 87.31, 130.81];
  const gains = [0.30, 0.22, 0.12, 0.05];
  const types = ['sine', 'sine', 'triangle', 'sine'];
  this.droneOscs = [];
  for (let i = 0; i < freqs.length; i++) {
    const o = ctx.createOscillator();
    o.type = types[i];
    o.frequency.value = freqs[i] * (1 + (i - 1.5) * 0.0016);
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g); g.connect(lp);
    o.start();
    /* 缓慢呼吸 */
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.035 + i * 0.017;
    const lg = ctx.createGain();
    lg.gain.value = gains[i] * 0.42;
    lfo.connect(lg); lg.connect(g.gain);
    lfo.start();
    g.gain.setTargetAtTime(gains[i], ctx.currentTime, 2.5);
    this.droneOscs.push(o, lfo);
  }
  /* 滤波扫频 LFO */
  const fLfo = ctx.createOscillator();
  fLfo.frequency.value = 0.06;
  const fLg = ctx.createGain();
  fLg.gain.value = 95;
  fLfo.connect(fLg); fLg.connect(lp.frequency);
  fLfo.start();
  this.droneOscs.push(fLfo);

  /* ---- 宇宙风声：粉噪 → 带通 + 极慢起伏 ---- */
  const nSrc = ctx.createBufferSource();
  nSrc.buffer = buf; nSrc.loop = true;
  const nBp = ctx.createBiquadFilter();
  nBp.type = 'bandpass'; nBp.frequency.value = 420; nBp.Q.value = 0.7;
  const nG = ctx.createGain();
  nG.gain.value = 0.16;
  nSrc.connect(nBp); nBp.connect(nG); nG.connect(master);
  nSrc.start();
  const nLfo = ctx.createOscillator();
  nLfo.frequency.value = 0.047;
  const nLg = ctx.createGain();
  nLg.gain.value = 180;
  nLfo.connect(nLg); nLg.connect(nBp.frequency);
  nLfo.start();
  this.nodes.push(nSrc, nLfo);
};

TB.AudioEngine.prototype.enable = function () {
  if (!this.supported) return Promise.resolve(false);
  try {
    if (!this.ctx) this._build();
    const ctx = this.ctx;
    const go = function (self) {
      self.enabled = true;
      self.master.gain.cancelScheduledValues(ctx.currentTime);
      self.master.gain.setTargetAtTime(0.42, ctx.currentTime, 0.6);
    };
    if (ctx.state === 'suspended') {
      return ctx.resume().then(function () { go(this); return true; }.bind(this)).catch(function () { return false; });
    }
    go(this);
    return Promise.resolve(true);
  } catch (e) { return Promise.resolve(false); }
};

TB.AudioEngine.prototype.disable = function () {
  this.enabled = false;
  if (!this.ctx) return;
  try {
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    if (this.ctx.state === 'running') this.ctx.suspend();
  } catch (e) { /* 忽略 */ }
};

TB.AudioEngine.prototype.setOn = function (on) {
  return on ? this.enable() : Promise.resolve((this.disable(), true));
};

/* 潮汐碎裂：多粒带通噪声脉冲 + 下行微音 */
TB.AudioEngine.prototype.crackle = function (intensity) {
  if (!this.enabled || !this.ctx) return;
  const ctx = this.ctx; const now = ctx.currentTime;
  const k = intensity === undefined ? 1 : intensity;
  const master = ctx.createGain(); master.gain.value = 0.9 * k; master.connect(this.master);
  const grains = 16;
  for (let i = 0; i < grains; i++) {
    const t = now + Math.random() * 1.15;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.6 + Math.random() * 1.8;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420 + Math.random() * 2600;
    bp.Q.value = 1.2 + Math.random() * 4;
    const g = ctx.createGain();
    const dur = 0.04 + Math.random() * 0.16;
    const peak = 0.10 + Math.random() * 0.28;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }
  /* 低频碎裂轰鸣与下行滑音 */
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, now);
  o.frequency.exponentialRampToValueAtTime(38, now + 1.1);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.0001, now);
  og.gain.exponentialRampToValueAtTime(0.32, now + 0.03);
  og.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  o.connect(og); og.connect(master);
  o.start(now); o.stop(now + 1.4);
};

/* 天体并合：低沉冲击 + 短促上扬余波 */
TB.AudioEngine.prototype.boom = function (strength) {
  if (!this.enabled || !this.ctx) return;
  const ctx = this.ctx; const now = ctx.currentTime;
  const k = strength === undefined ? 1 : strength;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(110, now);
  o.frequency.exponentialRampToValueAtTime(34, now + 0.55);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.5 * k, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
  o.connect(g); g.connect(this.master);
  o.start(now); o.stop(now + 1.3);
};
