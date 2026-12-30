// Procedural Web Audio API Sound & Adaptive Ambient Music Synthesizer
// Zero external audio assets. Respects browser user-gesture autoplay rules and exportMode silence.

import { clamp } from '../math/vecMat.js';

const SCALES = {
  enterprise: [130.81, 146.83, 155.56, 196.0, 233.08, 261.63, 311.13, 392.0], // C minor cyber pulse
  backbone: [146.83, 164.81, 174.61, 220.0, 246.94, 293.66, 349.23, 440.0],   // D dorian high-throughput
  industrial: [92.5, 98.0, 123.47, 138.59, 146.83, 185.0, 196.0, 246.94]      // F# phrygian industrial drone
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambientDrone = null;
    this.unlocked = false;
    this.muted = false;
    this.volume = 0.65;
    this.exportSilent = false;
    this.currentStyle = 'enterprise';
    this.stepIndex = 0;
    this.musicTimer = null;
    this.lastSfxAt = new Map();
  }

  unlock() {
    if (this.exportSilent) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.gain.value = 0.24;
      this.sfxGain.gain.value = 0.8;
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._startAmbientLoop();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  setVolume(v) {
    this.volume = clamp(Number(v) || 0, 0, 1);
    this._syncGain();
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this._syncGain();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setExportSilent(flag) {
    this.exportSilent = Boolean(flag);
    this._syncGain();
  }

  setMapStyle(style) {
    if (!SCALES[style]) style = 'enterprise';
    this.currentStyle = style;
    if (this.ambientDrone && this.ctx) {
      const baseFreq = style === 'industrial' ? 46.25 : style === 'backbone' ? 73.42 : 65.41;
      try {
        this.ambientDrone.osc.frequency.setTargetAtTime(baseFreq, this.ctx.currentTime, 0.4);
        this.ambientDrone.filter.frequency.setTargetAtTime(
          style === 'backbone' ? 420 : style === 'industrial' ? 230 : 310,
          this.ctx.currentTime,
          0.4
        );
      } catch {
        // Ignore scheduling errors on suspended contexts
      }
    }
  }

  _syncGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted || this.exportSilent ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  _startAmbientLoop() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const droneGain = this.ctx.createGain();

    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.value = 65.41;
    sub.frequency.value = 32.7;

    filter.type = 'lowpass';
    filter.frequency.value = 300;
    filter.Q.value = 2.5;

    droneGain.gain.value = 0.22;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(this.musicGain);

    osc.start();
    sub.start();
    this.ambientDrone = { osc, sub, filter, droneGain };

    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.exportSilent) return;
      this._tickArpeggio();
    }, 280);
  }

  _tickArpeggio() {
    const scale = SCALES[this.currentStyle] || SCALES.enterprise;
    const pattern =
      this.currentStyle === 'backbone'
        ? [0, 3, 4, 6, 4, 3, 7, 5]
        : this.currentStyle === 'industrial'
          ? [0, 1, 0, 4, 0, 3, 1, 5]
          : [0, 2, 4, 5, 4, 2, 6, 4];

    const idx = pattern[this.stepIndex % pattern.length];
    this.stepIndex++;
    const freq = scale[idx % scale.length];

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const flt = this.ctx.createBiquadFilter();

    osc.type = this.currentStyle === 'industrial' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (this.stepIndex % 8 === 0) {
      osc.frequency.setValueAtTime(freq * 2, now + 0.06);
    }

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(this.currentStyle === 'backbone' ? 1400 : 950, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicGain);

    osc.start(now);
    osc.stop(now + 0.26);
  }

  _canPlay(tag, minGapMs = 45) {
    if (!this.ctx || !this.unlocked || this.muted || this.exportSilent || this.ctx.state !== 'running') {
      return false;
    }
    const t = performance.now();
    const prev = this.lastSfxAt.get(tag) || 0;
    if (t - prev < minGapMs) return false;
    this.lastSfxAt.set(tag, t);
    return true;
  }

  _tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.14, gain = 0.18, delay = 0 }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    if (f1 !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  play(event) {
    const minGaps = {
      interceptor: 65,
      firewall: 90,
      sandbox: 110,
      repair: 150,
      hit: 55,
      wormSplit: 140,
      floodSlam: 140,
      encrypt: 160
    };
    if (!this._canPlay(event, minGaps[event] || 40)) return;

    switch (event) {
      case 'uiClick':
        this._tone({ type: 'sine', f0: 660, f1: 880, dur: 0.055, gain: 0.11 });
        break;
      case 'deploy':
        this._tone({ type: 'triangle', f0: 260, f1: 520, dur: 0.12, gain: 0.2 });
        this._tone({ type: 'sine', f0: 520, f1: 780, dur: 0.12, gain: 0.14, delay: 0.06 });
        break;
      case 'isolate':
        this._tone({ type: 'sawtooth', f0: 220, f1: 95, dur: 0.18, gain: 0.24 });
        this._tone({ type: 'square', f0: 420, f1: 310, dur: 0.09, gain: 0.14, delay: 0.05 });
        break;
      case 'bypassOpen':
        this._tone({ type: 'sawtooth', f0: 190, f1: 420, dur: 0.24, gain: 0.22 });
        this._tone({ type: 'triangle', f0: 320, f1: 140, dur: 0.22, gain: 0.2, delay: 0.1 });
        break;
      case 'reject':
        this._tone({ type: 'square', f0: 185, f1: 140, dur: 0.11, gain: 0.19 });
        this._tone({ type: 'square', f0: 150, f1: 115, dur: 0.14, gain: 0.19, delay: 0.11 });
        break;
      case 'upgrade':
        this._tone({ type: 'triangle', f0: 392, f1: 523.25, dur: 0.11, gain: 0.18 });
        this._tone({ type: 'triangle', f0: 523.25, f1: 783.99, dur: 0.18, gain: 0.2, delay: 0.09 });
        break;
      case 'retire':
        this._tone({ type: 'sine', f0: 480, f1: 240, dur: 0.14, gain: 0.15 });
        break;
      case 'interceptor':
        this._tone({ type: 'sawtooth', f0: 980, f1: 260, dur: 0.085, gain: 0.12 });
        break;
      case 'pierce':
        this._tone({ type: 'sawtooth', f0: 1360, f1: 210, dur: 0.14, gain: 0.17 });
        break;
      case 'firewall':
        this._tone({ type: 'square', f0: 210, f1: 110, dur: 0.09, gain: 0.13 });
        break;
      case 'sandbox':
        this._tone({ type: 'sine', f0: 540, f1: 190, dur: 0.18, gain: 0.16 });
        break;
      case 'repair':
        this._tone({ type: 'sine', f0: 520, f1: 740, dur: 0.15, gain: 0.1 });
        break;
      case 'failover':
        this._tone({ type: 'triangle', f0: 392, f1: 587, dur: 0.22, gain: 0.22 });
        this._tone({ type: 'sine', f0: 587, f1: 880, dur: 0.28, gain: 0.2, delay: 0.08 });
        this._tone({ type: 'sine', f0: 784, f1: 1174, dur: 0.3, gain: 0.16, delay: 0.16 });
        break;
      case 'snare':
        this._tone({ type: 'sawtooth', f0: 340, f1: 130, dur: 0.22, gain: 0.2 });
        break;
      case 'downgrade':
        this._tone({ type: 'triangle', f0: 620, f1: 210, dur: 0.26, gain: 0.2 });
        this._tone({ type: 'square', f0: 310, f1: 185, dur: 0.2, gain: 0.13, delay: 0.08 });
        break;
      case 'restore':
        this._tone({ type: 'sine', f0: 440, f1: 880, dur: 0.24, gain: 0.2 });
        break;
      case 'reveal':
        this._tone({ type: 'sine', f0: 880, f1: 1320, dur: 0.11, gain: 0.13 });
        break;
      case 'encrypt':
        this._tone({ type: 'square', f0: 620, f1: 290, dur: 0.16, gain: 0.16 });
        break;
      case 'floodSlam':
        this._tone({ type: 'sawtooth', f0: 135, f1: 52, dur: 0.22, gain: 0.26 });
        break;
      case 'wormSplit':
        this._tone({ type: 'sine', f0: 460, f1: 720, dur: 0.11, gain: 0.12 });
        break;
      case 'payloadBlast':
        this._tone({ type: 'sawtooth', f0: 240, f1: 48, dur: 0.34, gain: 0.28 });
        break;
      case 'bossAlert':
        this._tone({ type: 'sawtooth', f0: 310, f1: 460, dur: 0.26, gain: 0.25 });
        this._tone({ type: 'sawtooth', f0: 280, f1: 440, dur: 0.3, gain: 0.25, delay: 0.28 });
        break;
      case 'coreHit':
        this._tone({ type: 'sawtooth', f0: 180, f1: 70, dur: 0.28, gain: 0.26 });
        break;
      case 'victory':
        this._tone({ type: 'triangle', f0: 392, f1: 392, dur: 0.14, gain: 0.2 });
        this._tone({ type: 'triangle', f0: 493.88, f1: 493.88, dur: 0.14, gain: 0.2, delay: 0.13 });
        this._tone({ type: 'triangle', f0: 587.33, f1: 783.99, dur: 0.36, gain: 0.24, delay: 0.26 });
        break;
      case 'defeat':
        this._tone({ type: 'sawtooth', f0: 261.63, f1: 196, dur: 0.24, gain: 0.22 });
        this._tone({ type: 'sawtooth', f0: 196, f1: 130.81, dur: 0.42, gain: 0.24, delay: 0.24 });
        break;
      default:
        break;
    }
  }
}
