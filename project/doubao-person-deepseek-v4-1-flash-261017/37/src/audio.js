/* ============================================================================
 * CyberPinball — pure-code Web Audio synthesizer (no samples, no external files)
 *
 * Every sound is synthesized from oscillators + a deterministic noise buffer:
 *   - spring plunger charging (rising ratchet whine + launch "twang")
 *   - flippers (mechanical click-clack, left/right panned)
 *   - bumpers (two-tone ding-dong, pitch rises with combo & bumper id)
 *   - slingshots, rollover lanes (C5-E5-G5 bells), multiplier fanfare
 *   - drop targets (metallic clink), bank clear arpeggio, combo milestones
 *   - multiball fanfare, jackpot coin run, drain fall, game over dirge
 *   - nudge thump, gate servo click, high-score sparkle, serve/restart chimes
 *
 * Lazily unlocked on the first user gesture. Supports an injected
 * (Offline)AudioContext for deterministic offline rendering tests.
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var MASTER_GAIN = 0.62;
  var MUTE_KEY = 'cyberpinball.muted.v1';
  var CHARGE_RATCHET_STEPS = 8;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function getDefaultStorage() {
    try { if (typeof window !== 'undefined' && window.localStorage) return window.localStorage; } catch (e) { /* ignore */ }
    return null;
  }

  /* -------------------------------------------------------------------------
   * Engine
   * ---------------------------------------------------------------------- */
  function Engine(opts) {
    opts = opts || {};
    this.storage = opts.storage !== undefined ? opts.storage : getDefaultStorage();
    this.injected = !!opts.context;
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.ownsCtx = false;
    this._charge = null;
    this._noiseCounter = 0;
    this.stats = {
      created: 0,
      sounds: 0,
      chargeStarts: 0,
      errors: 0,
      eventSounds: 0
    };
    this.isMuted = this._loadMuted();
    if (this.injected) {
      this._attach(opts.context, false);
      this.unlocked = true;
    }
  }

  Engine.prototype._loadMuted = function () {
    if (!this.storage) return false;
    try { return this.storage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
  };

  Engine.prototype._saveMuted = function () {
    if (!this.storage) return;
    try { this.storage.setItem(MUTE_KEY, this.isMuted ? '1' : '0'); } catch (e) { /* ignore */ }
  };

  /** Build the master chain (master gain -> compressor -> destination) + noise buffer. */
  Engine.prototype._attach = function (ctx, ownsCtx) {
    this.ctx = ctx;
    this.ownsCtx = !!ownsCtx;
    try {
      var master = ctx.createGain();
      master.gain.value = this.isMuted ? 0.0001 : MASTER_GAIN;
      var comp = ctx.createDynamicsCompressor();
      if (comp.threshold) comp.threshold.value = -18;
      if (comp.knee) comp.knee.value = 22;
      if (comp.ratio) comp.ratio.value = 6;
      if (comp.attack) comp.attack.value = 0.004;
      if (comp.release) comp.release.value = 0.18;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;
      this.compressor = comp;

      // deterministic 1.5s noise buffer (xorshift32)
      var sr = ctx.sampleRate || 44100;
      var len = Math.max(1, Math.floor(sr * 1.5));
      var buf = ctx.createBuffer(1, len, sr);
      var data = buf.getChannelData(0);
      var seed = 0x9e3779b9;
      for (var i = 0; i < len; i++) {
        seed ^= seed << 13; seed >>>= 0;
        seed ^= seed >>> 17;
        seed ^= seed << 5; seed >>>= 0;
        data[i] = (seed / 4294967296) * 2 - 1;
      }
      this.noiseBuffer = buf;
      this.stats.created++;
    } catch (e) {
      this.stats.errors++;
      this.master = null;
      this.compressor = null;
    }
  };

  /** Lazily create & resume the AudioContext (call from a user gesture). */
  Engine.prototype.unlock = function () {
    if (this.ctx) {
      this.unlocked = true;
      try {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          var p = this.ctx.resume();
          if (p && p.catch) p.catch(function () {});
        }
      } catch (e) { /* ignore */ }
      return true;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    var ctx = null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e1) {
      try { ctx = new AC(); } catch (e2) { this.stats.errors++; return false; }
    }
    this._attach(ctx, true);
    this.unlocked = true;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var pr = ctx.resume();
        if (pr && pr.catch) pr.catch(function () {});
      }
    } catch (e3) { /* ignore */ }
    return true;
  };

  Engine.prototype._ready = function () {
    return !!(this.ctx && this.master);
  };

  /* -------------------------------------------------------------------------
   * Mute
   * ---------------------------------------------------------------------- */
  Engine.prototype._applyMute = function () {
    if (!this.master || !this.ctx) return;
    var target = this.isMuted ? 0.0001 : MASTER_GAIN;
    try {
      var t = this.ctx.currentTime || 0;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(target, t);
      this.master.gain.value = target;
    } catch (e) {
      try { this.master.gain.value = target; } catch (e2) { /* ignore */ }
    }
  };

  Engine.prototype.setMuted = function (m) {
    this.isMuted = !!m;
    this._saveMuted();
    this._applyMute();
    if (this.isMuted && this._charge) this._stopChargeVoice();
    return this.isMuted;
  };

  Engine.prototype.toggleMute = function () {
    return this.setMuted(!this.isMuted);
  };

  /* -------------------------------------------------------------------------
   * Synthesis primitives
   * ---------------------------------------------------------------------- */
  Engine.prototype._tone = function (o) {
    if (!this._ready()) return null;
    try {
      var ctx = this.ctx;
      var t0 = (ctx.currentTime || 0) + (o.delay || 0);
      var dur = Math.max(0.02, o.dur != null ? o.dur : 0.15);
      var osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      var f0 = Math.max(16, o.freq || 440);
      osc.frequency.setValueAtTime(f0, t0);
      if (o.freqEnd != null) {
        var sweep = o.sweep != null ? o.sweep : dur;
        osc.frequency.exponentialRampToValueAtTime(Math.max(16, o.freqEnd), t0 + Math.max(0.01, sweep));
      }
      if (o.detune) { try { osc.detune.setValueAtTime(o.detune, t0); } catch (e0) { /* ignore */ } }
      var g = ctx.createGain();
      var peak = Math.max(0.0002, o.gain != null ? o.gain : 0.2);
      var atk = Math.min(o.attack != null ? o.attack : 0.004, dur * 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + Math.max(0.001, atk));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var tail = g;
      if (o.pan && typeof ctx.createStereoPanner === 'function') {
        var p = ctx.createStereoPanner();
        p.pan.value = clamp(o.pan, -1, 1);
        g.connect(p);
        tail = p;
      }
      osc.connect(g);
      tail.connect(o.dest || this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.025);
      this.stats.sounds++;
      return { osc: osc, gain: g };
    } catch (e) {
      this.stats.errors++;
      return null;
    }
  };

  Engine.prototype._noise = function (o) {
    if (!this._ready() || !this.noiseBuffer) return null;
    try {
      var ctx = this.ctx;
      var t0 = (ctx.currentTime || 0) + (o.delay || 0);
      var dur = Math.max(0.02, o.dur != null ? o.dur : 0.08);
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      if (o.rate) src.playbackRate.value = o.rate;
      var flt = ctx.createBiquadFilter();
      flt.type = o.filter || 'bandpass';
      var f0 = Math.max(40, o.freq || 1800);
      flt.frequency.setValueAtTime(f0, t0);
      if (o.freqEnd != null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.freqEnd), t0 + dur);
      flt.Q.value = o.q != null ? o.q : 0.9;
      var g = ctx.createGain();
      var peak = Math.max(0.0002, o.gain != null ? o.gain : 0.15);
      var atk = Math.min(o.attack != null ? o.attack : 0.003, dur * 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + Math.max(0.001, atk));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt);
      flt.connect(g);
      var tail = g;
      if (o.pan && typeof ctx.createStereoPanner === 'function') {
        var p = ctx.createStereoPanner();
        p.pan.value = clamp(o.pan, -1, 1);
        g.connect(p);
        tail = p;
      }
      tail.connect(o.dest || this.master);
      var offset = ((this._noiseCounter++ * 0.173) % 1.1);
      src.start(t0, offset);
      src.stop(t0 + dur + 0.025);
      this.stats.sounds++;
      return { src: src, gain: g };
    } catch (e) {
      this.stats.errors++;
      return null;
    }
  };

  function sidePan(side, amt) { return side === 'left' ? -amt : amt; }

  /* -------------------------------------------------------------------------
   * One-shot sound designs
   * ---------------------------------------------------------------------- */
  Engine.prototype.flipper = function (side, up) {
    if (!this._ready()) return;
    var pan = sidePan(side, 0.32);
    if (up) {
      this._noise({ dur: 0.035, filter: 'bandpass', freq: 2400, q: 1.2, gain: 0.20, pan: pan });
      this._tone({ type: 'triangle', freq: 150, freqEnd: 80, dur: 0.07, gain: 0.20, pan: pan });
      this._tone({ type: 'sine', freq: 1280, freqEnd: 880, dur: 0.03, gain: 0.085, pan: pan });
    } else {
      this._noise({ dur: 0.032, filter: 'bandpass', freq: 1500, q: 1.0, gain: 0.13, pan: pan });
      this._tone({ type: 'triangle', freq: 92, freqEnd: 60, dur: 0.06, gain: 0.11, pan: pan });
      this._tone({ type: 'sine', freq: 720, freqEnd: 520, dur: 0.025, gain: 0.045, pan: pan });
    }
  };

  Engine.prototype.flipperHit = function (impact) {
    if (!this._ready()) return;
    var g = clamp((impact || 0) / 6000, 0.035, 0.13);
    this._noise({ dur: 0.028, filter: 'bandpass', freq: 2100, q: 1.4, gain: g });
    this._noise({ dur: 0.02, filter: 'highpass', freq: 3600, gain: g * 0.6 });
  };

  Engine.prototype.bumper = function (id, combo) {
    if (!this._ready()) return;
    var bases = [659.25, 554.37, 739.99, 493.88];
    var base = bases[(((id | 0) % 4) + 4) % 4];
    var step = clamp((combo || 1) - 1, 0, 8);
    var f = base * Math.pow(2, step / 12);
    // "ding"
    this._tone({ type: 'triangle', freq: f, dur: 0.16, gain: 0.22, attack: 0.002 });
    this._tone({ type: 'sine', freq: f * 2, dur: 0.10, gain: 0.07, attack: 0.001 });
    // "dong" (a fifth above, slightly later)
    this._tone({ type: 'sine', freq: f * 1.5, dur: 0.20, gain: 0.17, delay: 0.065, attack: 0.003 });
    this._tone({ type: 'sine', freq: f * 3, dur: 0.09, gain: 0.05, delay: 0.065 });
    // neon spark
    this._noise({ dur: 0.05, filter: 'highpass', freq: 4200, gain: 0.07 });
  };

  Engine.prototype.sling = function (side, combo) {
    if (!this._ready()) return;
    var pan = sidePan(side, 0.4);
    var k = Math.pow(2, clamp((combo || 1) - 1, 0, 8) / 24);
    this._noise({ dur: 0.075, filter: 'bandpass', freq: 1200 * k, freqEnd: 2600 * k, q: 0.8, gain: 0.17, pan: pan });
    this._tone({ type: 'triangle', freq: 180 * k, freqEnd: 440 * k, dur: 0.09, gain: 0.19, pan: pan });
    this._tone({ type: 'square', freq: 240 * k, freqEnd: 520 * k, dur: 0.05, gain: 0.05, pan: pan });
  };

  Engine.prototype.lane = function (index, litCount) {
    if (!this._ready()) return;
    var notes = [523.25, 659.25, 783.99];
    var f = notes[(((index | 0) % 3) + 3) % 3];
    this._tone({ type: 'sine', freq: f, dur: 0.24, gain: 0.17, attack: 0.004 });
    this._tone({ type: 'triangle', freq: f * 2, dur: 0.12, gain: 0.055 });
    this._tone({ type: 'sine', freq: f * 1.5, dur: 0.16, gain: 0.06, delay: 0.03 });
    if (litCount >= 3) this._noise({ dur: 0.12, filter: 'highpass', freq: 5000, gain: 0.06 });
  };

  Engine.prototype.multiplierUp = function (multiplier) {
    if (!this._ready()) return;
    var base = (multiplier >= 3) ? 783.99 : 659.25;
    var ratios = [1, 1.2599, 1.4983, 2];
    for (var i = 0; i < ratios.length; i++) {
      this._tone({ type: 'square', freq: base * ratios[i], dur: 0.12, gain: 0.055, delay: 0.42 + i * 0.055 });
    }
    this._tone({ type: 'triangle', freq: base * 2, dur: 0.45, gain: 0.14, delay: 0.42 });
    this._noise({ dur: 0.3, filter: 'highpass', freq: 5200, gain: 0.055, delay: 0.5 });
  };

  Engine.prototype.lanesComplete = function (multiplier, previousMultiplier) {
    if (!this._ready()) return;
    var arp = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < arp.length; i++) {
      this._tone({ type: 'triangle', freq: arp[i], dur: i === 4 ? 0.42 : 0.18, gain: 0.16, delay: i * 0.06, attack: 0.003 });
    }
    this._tone({ type: 'sine', freq: arp[4] * 2, dur: 0.4, gain: 0.07, delay: 0.24 });
    this._noise({ dur: 0.35, filter: 'highpass', freq: 5000, gain: 0.055, delay: 0.18 });
    if (multiplier != null && previousMultiplier != null && multiplier > previousMultiplier) this.multiplierUp(multiplier);
  };

  Engine.prototype.target = function (id, combo) {
    if (!this._ready()) return;
    var idx = 0;
    if (typeof id === 'string' && id.length >= 2) {
      idx = (parseInt(id.charAt(1), 10) || 0) + (id.charAt(0) === 'R' ? 3 : 0);
    } else if (typeof id === 'number') {
      idx = id;
    }
    var bases = [987.77, 880, 1174.66];
    var base = bases[((idx % 3) + 3) % 3];
    var k = Math.pow(2, clamp((combo || 1) - 1, 0, 8) / 24);
    this._tone({ type: 'triangle', freq: base * k, freqEnd: base * k * 0.72, dur: 0.11, gain: 0.17 });
    this._noise({ dur: 0.03, filter: 'bandpass', freq: 3200, q: 1.5, gain: 0.12 });
    this._tone({ type: 'sine', freq: base * k * 2, dur: 0.08, gain: 0.05, delay: 0.01 });
  };

  Engine.prototype.bankClear = function (side, combo) {
    if (!this._ready()) return;
    var pan = sidePan(side, 0.25);
    var chord = [392, 523.25, 659.25, 783.99];
    for (var i = 0; i < chord.length; i++) {
      var f = chord[i];
      this._tone({ type: 'sawtooth', freq: f, dur: i === 3 ? 0.32 : 0.14, gain: 0.06, delay: i * 0.055, pan: pan });
      this._tone({ type: 'triangle', freq: f, dur: i === 3 ? 0.38 : 0.16, gain: 0.15, delay: i * 0.055, pan: pan });
    }
    this._noise({ dur: 0.28, filter: 'bandpass', freq: 2600, q: 0.7, gain: 0.07, delay: 0.05 });
  };

  Engine.prototype.comboMilestone = function (combo) {
    if (!this._ready()) return;
    var lvl = Math.max(0, Math.floor((combo || 4) / 4) - 1);
    var base = 659.25 * Math.pow(2, Math.min(lvl, 4) / 12);
    this._tone({ type: 'triangle', freq: base, dur: 0.1, gain: 0.12 });
    this._tone({ type: 'triangle', freq: base * 1.5, dur: 0.16, gain: 0.12, delay: 0.07 });
    this._noise({ dur: 0.06, filter: 'highpass', freq: 5500, gain: 0.05, delay: 0.07 });
  };

  Engine.prototype.comboBreak = function () {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', freq: 300, freqEnd: 160, dur: 0.16, gain: 0.055 });
  };

  Engine.prototype.multiball = function () {
    if (!this._ready()) return;
    var run = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < run.length; i++) {
      this._tone({ type: 'triangle', freq: run[i], dur: i === 5 ? 0.55 : 0.16, gain: 0.15, delay: i * 0.055, attack: 0.003 });
    }
    this._tone({ type: 'sawtooth', freq: 196, dur: 0.45, gain: 0.07 });
    this._tone({ type: 'sawtooth', freq: 261.63, dur: 0.45, gain: 0.06, delay: 0.055 });
    this._noise({ dur: 0.55, filter: 'bandpass', freq: 900, freqEnd: 5200, q: 0.7, gain: 0.10 });
    this._tone({ type: 'sine', freq: 110, freqEnd: 55, dur: 0.35, gain: 0.24 });
  };

  Engine.prototype.jackpot = function () {
    if (!this._ready()) return;
    var run = [1046.5, 1318.5, 1568, 2093];
    for (var i = 0; i < run.length; i++) {
      this._tone({ type: 'triangle', freq: run[i], dur: 0.14, gain: 0.14, delay: i * 0.045 });
    }
    this._tone({ type: 'sine', freq: 2093, dur: 0.5, gain: 0.08, delay: 0.18 });
    this._noise({ dur: 0.32, filter: 'highpass', freq: 6000, gain: 0.055, delay: 0.12 });
  };

  Engine.prototype.drain = function (remaining) {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', freq: 330, freqEnd: 62, dur: 0.42, gain: 0.12 });
    this._tone({ type: 'sine', freq: 220, freqEnd: 48, dur: 0.52, gain: 0.22 });
    this._noise({ dur: 0.42, filter: 'lowpass', freq: 1400, freqEnd: 180, q: 0.6, gain: 0.09 });
  };

  Engine.prototype.ballLost = function (ballsLeft) {
    if (!this._ready()) return;
    this._tone({ type: 'square', freq: 293.66, dur: 0.12, gain: 0.06 });
    this._tone({ type: 'triangle', freq: 220, dur: 0.2, gain: 0.14, delay: 0.13 });
  };

  Engine.prototype.gameOver = function () {
    if (!this._ready()) return;
    var notes = [392, 349.23, 311.13, 261.63, 196];
    for (var i = 0; i < notes.length; i++) {
      this._tone({ type: 'triangle', freq: notes[i], dur: i === 4 ? 0.7 : 0.26, gain: 0.16, delay: i * 0.17, attack: 0.01 });
      this._tone({ type: 'sawtooth', freq: notes[i] / 2, dur: i === 4 ? 0.6 : 0.22, gain: 0.035, delay: i * 0.17 });
    }
    this._tone({ type: 'sine', freq: 98, freqEnd: 49, dur: 0.8, gain: 0.22, delay: 0.5 });
    this._noise({ dur: 0.9, filter: 'lowpass', freq: 900, freqEnd: 120, q: 0.5, gain: 0.08, delay: 0.45 });
  };

  Engine.prototype.nudge = function () {
    if (!this._ready()) return;
    this._noise({ dur: 0.09, filter: 'lowpass', freq: 420, q: 0.7, gain: 0.16 });
    this._tone({ type: 'sine', freq: 96, freqEnd: 58, dur: 0.11, gain: 0.22 });
  };

  Engine.prototype.gateClose = function () {
    if (!this._ready()) return;
    this._tone({ type: 'square', freq: 260, freqEnd: 130, dur: 0.06, gain: 0.07 });
    this._noise({ dur: 0.04, filter: 'bandpass', freq: 1800, q: 1.1, gain: 0.12 });
    this._tone({ type: 'triangle', freq: 120, dur: 0.09, gain: 0.12, delay: 0.04 });
  };

  Engine.prototype.newHighScore = function () {
    if (!this._ready()) return;
    var run = [783.99, 987.77, 1174.66, 1567.98, 1975.53];
    for (var i = 0; i < run.length; i++) {
      this._tone({ type: 'triangle', freq: run[i], dur: 0.16, gain: 0.12, delay: i * 0.06 });
    }
    this._noise({ dur: 0.3, filter: 'highpass', freq: 6500, gain: 0.05, delay: 0.1 });
  };

  Engine.prototype.serve = function () {
    if (!this._ready()) return;
    this._tone({ type: 'triangle', freq: 440, dur: 0.1, gain: 0.08 });
    this._tone({ type: 'triangle', freq: 659.25, dur: 0.16, gain: 0.08, delay: 0.07 });
  };

  Engine.prototype.restart = function () {
    if (!this._ready()) return;
    this._tone({ type: 'sawtooth', freq: 160, freqEnd: 720, dur: 0.3, gain: 0.07 });
    this._tone({ type: 'triangle', freq: 320, freqEnd: 1440, dur: 0.3, gain: 0.09 });
    this._noise({ dur: 0.35, filter: 'bandpass', freq: 600, freqEnd: 4200, q: 0.6, gain: 0.06 });
  };

  /* -------------------------------------------------------------------------
   * Spring plunger charge (persistent voice) & launch twang
   * ---------------------------------------------------------------------- */
  Engine.prototype.chargeStart = function () {
    if (!this._ready()) return false;
    if (this._charge) this._stopChargeVoice();
    try {
      var ctx = this.ctx, t = ctx.currentTime || 0;
      var osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(72, t);
      var osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(108, t);
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(320, t);
      flt.Q.value = 2.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.06);
      var g2 = ctx.createGain();
      g2.gain.value = 0.35;
      osc.connect(flt);
      osc2.connect(g2);
      g2.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc2.start(t);
      this._charge = { osc: osc, osc2: osc2, filter: flt, gain: g, g2: g2, step: -1, power: 0 };
      this.stats.chargeStarts++;
      return true;
    } catch (e) {
      this.stats.errors++;
      this._charge = null;
      return false;
    }
  };

  Engine.prototype.chargeUpdate = function (charge) {
    if (!this._ready() || this.isMuted) return;
    if (!this._charge) { if (!this.chargeStart()) return; }
    try {
      var ctx = this.ctx, t = ctx.currentTime || 0;
      var c = clamp(charge || 0, 0, 1);
      var ch = this._charge;
      ch.power = c;
      var f = 72 + c * 300;
      ch.osc.frequency.setTargetAtTime(f, t, 0.02);
      ch.osc2.frequency.setTargetAtTime(f * 1.5, t, 0.02);
      ch.filter.frequency.setTargetAtTime(320 + c * 1900, t, 0.03);
      ch.gain.gain.setTargetAtTime(0.05 + c * 0.10, t, 0.03);
      var step = Math.floor(c * CHARGE_RATCHET_STEPS);
      if (step > ch.step) {
        ch.step = step;
        this._tone({ type: 'square', freq: 520 + step * 95, dur: 0.03, gain: 0.045 });
        this._noise({ dur: 0.018, filter: 'highpass', freq: 5200, gain: 0.05 });
      }
    } catch (e) { this.stats.errors++; }
  };

  /** Alias used by main.js hook: game.onCharge(charge) -> audio.onCharge(charge). */
  Engine.prototype.onCharge = function (charge) {
    this.chargeUpdate(charge);
  };

  Engine.prototype._stopChargeVoice = function () {
    var ch = this._charge;
    this._charge = null;
    if (!ch || !this.ctx) return;
    try {
      var t = this.ctx.currentTime || 0;
      var cur = 0.0001;
      try { cur = Math.max(0.0001, ch.gain.gain.value || 0.0001); } catch (e1) { /* ignore */ }
      ch.gain.gain.cancelScheduledValues(t);
      ch.gain.gain.setValueAtTime(cur, t);
      ch.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      ch.osc.stop(t + 0.05);
      ch.osc2.stop(t + 0.05);
    } catch (e2) { /* ignore */ }
  };

  Engine.prototype.launch = function (power) {
    if (!this._ready()) return;
    var k = 0.8 + clamp(power || 0, 0, 1) * 0.5;
    this._tone({ type: 'sawtooth', freq: 240 * k, freqEnd: 64, dur: 0.22, gain: 0.16 });
    this._tone({ type: 'triangle', freq: 420 * k, freqEnd: 120, dur: 0.16, gain: 0.12 });
    this._noise({ dur: 0.16, filter: 'bandpass', freq: 1600 * k, freqEnd: 420, q: 0.8, gain: 0.11 });
    this._tone({ type: 'sine', freq: 88, freqEnd: 48, dur: 0.25, gain: 0.22 });
  };

  Engine.prototype.chargeStop = function (fired, power) {
    var c = this._charge ? this._charge.power : 0;
    this._stopChargeVoice();
    if (!this._ready()) return;
    if (fired) {
      this.launch(power != null ? power : c);
    } else {
      this._tone({ type: 'triangle', freq: 220, freqEnd: 140, dur: 0.06, gain: 0.05 });
    }
  };

  /* -------------------------------------------------------------------------
   * Game event router (subscribed by main.js dispatchEvent)
   * ---------------------------------------------------------------------- */
  Engine.prototype.onGameEvent = function (evt) {
    if (!evt || !evt.type) return;
    if (evt.type === 'chargeStart') {
      if (this.chargeStart()) this.stats.eventSounds++;
      return;
    }
    var before = this.stats.sounds;
    switch (evt.type) {
      case 'restart': this.restart(); break;
      case 'serve': this.serve(); break;
      case 'flipper': this.flipper(evt.side, !!evt.down); break;
      case 'launch': this.chargeStop(true, evt.power); break;
      case 'chargeCancel': this.chargeStop(false); break;
      case 'bumper': this.bumper(evt.id, evt.combo); break;
      case 'sling': this.sling(evt.side, evt.combo); break;
      case 'target': this.target(evt.id, evt.combo); break;
      case 'lane': this.lane(evt.index, evt.lit ? (evt.lit[0] ? 1 : 0) + (evt.lit[1] ? 1 : 0) + (evt.lit[2] ? 1 : 0) : 1); break;
      case 'lanesComplete': this.lanesComplete(evt.multiplier, evt.previousMultiplier); break;
      case 'multiplierUp': this.multiplierUp(evt.multiplier); break;
      case 'bankClear': this.bankClear(evt.side, evt.combo); break;
      case 'comboMilestone': this.comboMilestone(evt.combo); break;
      case 'comboBreak': this.comboBreak(); break;
      case 'multiball': this.multiball(); break;
      case 'multiballJackpot': this.jackpot(); break;
      case 'drain': this.drain(evt.remaining); break;
      case 'ballLost': this.ballLost(evt.ballsLeft); break;
      case 'gameOver': this.gameOver(); break;
      case 'nudge': this.nudge(); break;
      case 'autoNudge': this.nudge(); break;
      case 'gateClose': this.gateClose(); break;
      case 'relaunchReady': this.gateClose(); break;
      case 'newHighScore': this.newHighScore(); break;
      case 'flipperHit': this.flipperHit(evt.impact); break;
      default: return;
    }
    if (this.stats.sounds > before) this.stats.eventSounds++;
  };

  /** Silence everything immediately (used on restart / blur / dispose). */
  Engine.prototype.silence = function () {
    if (this._charge) this._stopChargeVoice();
  };

  Engine.prototype.dispose = function () {
    this._stopChargeVoice();
    if (this.ctx && this.ownsCtx) {
      try { if (typeof this.ctx.close === 'function') this.ctx.close(); } catch (e) { /* ignore */ }
    }
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.unlocked = false;
  };

  var api = {
    Engine: Engine,
    VERSION: VERSION,
    MASTER_GAIN: MASTER_GAIN,
    MUTE_KEY: MUTE_KEY,
    CHARGE_RATCHET_STEPS: CHARGE_RATCHET_STEPS
  };

  root.CyberAudio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);