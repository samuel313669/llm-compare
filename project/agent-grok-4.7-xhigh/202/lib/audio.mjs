/**
 * Procedural horror soundscape. Browser-safe: no DOM access at import time.
 * All sounds are synthesized with oscillators, noise buffers, filters, and gains.
 */

const MASTER_LEVEL = 0.72;
const TINNITUS_HZ = 7840;
const TINNITUS_PEAK = 0.038;
const HEARTBEAT_LOOKAHEAD = 0.18;
const HEARTBEAT_TICK_MS = 28;

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function audioContextCtor() {
  const g = typeof globalThis !== "undefined" ? globalThis : null;
  if (!g) return null;
  const w = g.window;
  if (w) return w.AudioContext || w.webkitAudioContext || null;
  return g.AudioContext || g.webkitAudioContext || null;
}

export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._noiseBuf = null;
    this._hbBpm = 0;
    this._hbIntensity = 0;
    this._hbNext = 0;
    this._hbTimer = 0;
    this._hbRunning = false;
    this._tin = null;
    this._tinIntensity = 0;
    this._elevUntil = 0;
  }

  ensure() {
    if (this.ctx) return true;
    const Ctor = audioContextCtor();
    if (!Ctor) return false;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
      return false;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
    this.master.connect(this.ctx.destination);
    this._noiseBuf = this._makeNoiseBuffer(2.4);
    return true;
  }

  resume() {
    if (!this.ensure()) return Promise.resolve(false);
    if (this.ctx.state === "suspended") {
      return this.ctx.resume().then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_LEVEL, now, 0.03);
    this._applyTinnitusGain(now);
  }

  setHeartbeat(rateBpm, intensity) {
    if (!this.ensure()) return;
    const bpm = clamp(rateBpm, 0, 220);
    const inten = clamp(intensity, 0, 1);
    this._hbBpm = bpm;
    this._hbIntensity = inten;

    if (bpm < 20 || inten <= 0.001) {
      this._stopHeartbeat();
      return;
    }

    const now = this.ctx.currentTime;
    const interval = 60 / bpm;
    if (!this._hbRunning) {
      this._hbRunning = true;
      this._hbNext = now + 0.04;
      this._tickHeartbeat();
      return;
    }
    if (this._hbNext > now + interval) {
      this._hbNext = now + 0.02;
    }
  }

  playFootstep() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._noiseBurst({
      when: t,
      duration: 0.07,
      type: "lowpass",
      freq: 420,
      q: 0.7,
      gain: 0.16,
      attack: 0.004,
    });
    this._noiseBurst({
      when: t + 0.012,
      duration: 0.045,
      type: "bandpass",
      freq: 1800,
      q: 1.4,
      gain: 0.05,
      attack: 0.002,
    });
    this._tone({
      when: t,
      type: "sine",
      freq: 78,
      freqEnd: 52,
      duration: 0.08,
      gain: 0.09,
      attack: 0.004,
    });
  }

  flashlightClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._tone({
      when: t,
      type: "square",
      freq: 2100,
      duration: 0.018,
      gain: 0.045,
      attack: 0.001,
    });
    this._tone({
      when: t + 0.012,
      type: "sine",
      freq: 740,
      duration: 0.03,
      gain: 0.035,
      attack: 0.001,
    });
    this._noiseBurst({
      when: t,
      duration: 0.022,
      type: "highpass",
      freq: 2400,
      q: 0.8,
      gain: 0.07,
      attack: 0.001,
    });
  }

  metalScrape() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._noiseBurst({
      when: t,
      duration: 0.42,
      type: "bandpass",
      freq: 2400,
      freqEnd: 680,
      q: 6.5,
      gain: 0.09,
      attack: 0.03,
    });
    this._tone({
      when: t + 0.04,
      type: "sawtooth",
      freq: 310,
      freqEnd: 190,
      duration: 0.36,
      gain: 0.025,
      attack: 0.04,
      filterType: "bandpass",
      filterFreq: 900,
      filterQ: 4,
    });
  }

  drip() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const f = 980 + Math.random() * 420;
    this._tone({
      when: t,
      type: "sine",
      freq: f,
      freqEnd: f * 0.42,
      duration: 0.11,
      gain: 0.07,
      attack: 0.002,
    });
    this._tone({
      when: t + 0.09,
      type: "sine",
      freq: f * 0.55,
      freqEnd: f * 0.28,
      duration: 0.16,
      gain: 0.028,
      attack: 0.004,
    });
    this._noiseBurst({
      when: t,
      duration: 0.04,
      type: "bandpass",
      freq: 3200,
      q: 2.2,
      gain: 0.025,
      attack: 0.001,
    });
  }

  monsterSnarl() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._tone({
      when: t,
      type: "sawtooth",
      freq: 92,
      freqEnd: 58,
      duration: 0.55,
      gain: 0.11,
      attack: 0.03,
      filterType: "lowpass",
      filterFreq: 480,
      filterQ: 1.2,
    });
    this._tone({
      when: t + 0.02,
      type: "square",
      freq: 47,
      freqEnd: 36,
      duration: 0.48,
      gain: 0.06,
      attack: 0.04,
      filterType: "lowpass",
      filterFreq: 220,
      filterQ: 0.9,
    });
    this._noiseBurst({
      when: t,
      duration: 0.5,
      type: "bandpass",
      freq: 380,
      freqEnd: 180,
      q: 1.6,
      gain: 0.1,
      attack: 0.025,
    });
  }

  doorOpen() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._tone({
      when: t,
      type: "sawtooth",
      freq: 140,
      freqEnd: 78,
      duration: 0.55,
      gain: 0.04,
      attack: 0.05,
      filterType: "bandpass",
      filterFreq: 420,
      filterQ: 3.5,
    });
    this._noiseBurst({
      when: t + 0.02,
      duration: 0.48,
      type: "bandpass",
      freq: 700,
      freqEnd: 240,
      q: 2.8,
      gain: 0.07,
      attack: 0.04,
    });
    this._tone({
      when: t + 0.46,
      type: "square",
      freq: 190,
      duration: 0.06,
      gain: 0.05,
      attack: 0.002,
    });
    this._noiseBurst({
      when: t + 0.46,
      duration: 0.07,
      type: "lowpass",
      freq: 900,
      q: 0.8,
      gain: 0.08,
      attack: 0.002,
    });
  }

  elevatorHum() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t < this._elevUntil) return;
    this._elevUntil = t + 1.7;
    this._tone({
      when: t,
      type: "sine",
      freq: 54,
      duration: 1.85,
      gain: 0.09,
      attack: 0.18,
      hold: 1.15,
    });
    this._tone({
      when: t,
      type: "sine",
      freq: 81,
      duration: 1.85,
      gain: 0.045,
      attack: 0.2,
      hold: 1.1,
    });
    this._tone({
      when: t,
      type: "triangle",
      freq: 108,
      duration: 1.7,
      gain: 0.018,
      attack: 0.22,
      hold: 1.0,
      filterType: "lowpass",
      filterFreq: 240,
      filterQ: 0.7,
    });
    this._noiseBurst({
      when: t,
      duration: 1.7,
      type: "lowpass",
      freq: 160,
      q: 0.6,
      gain: 0.03,
      attack: 0.2,
    });
  }

  hitCrowbar() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._noiseBurst({
      when: t,
      duration: 0.09,
      type: "bandpass",
      freq: 1600,
      q: 1.1,
      gain: 0.18,
      attack: 0.001,
    });
    this._tone({
      when: t,
      type: "square",
      freq: 168,
      freqEnd: 92,
      duration: 0.14,
      gain: 0.1,
      attack: 0.001,
      filterType: "lowpass",
      filterFreq: 700,
      filterQ: 0.8,
    });
    this._tone({
      when: t + 0.008,
      type: "sine",
      freq: 620,
      freqEnd: 410,
      duration: 0.22,
      gain: 0.05,
      attack: 0.002,
    });
    this._tone({
      when: t,
      type: "sine",
      freq: 70,
      duration: 0.16,
      gain: 0.12,
      attack: 0.002,
    });
  }

  signalGun() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._noiseBurst({
      when: t,
      duration: 0.16,
      type: "highpass",
      freq: 900,
      q: 0.7,
      gain: 0.28,
      attack: 0.001,
    });
    this._noiseBurst({
      when: t,
      duration: 0.28,
      type: "lowpass",
      freq: 500,
      q: 0.8,
      gain: 0.16,
      attack: 0.002,
    });
    this._tone({
      when: t,
      type: "sawtooth",
      freq: 180,
      freqEnd: 48,
      duration: 0.32,
      gain: 0.14,
      attack: 0.002,
      filterType: "lowpass",
      filterFreq: 600,
      filterQ: 0.9,
    });
    this._tone({
      when: t + 0.01,
      type: "sine",
      freq: 52,
      duration: 0.4,
      gain: 0.16,
      attack: 0.004,
    });
  }

  tinnitus(intensity) {
    if (!this.ensure()) return;
    this._tinIntensity = clamp(intensity, 0, 1);
    if (!this._tin) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = TINNITUS_HZ;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      osc.connect(g);
      g.connect(this.master);
      osc.start();
      this._tin = { osc, g };
    }
    this._applyTinnitusGain(this.ctx.currentTime);
  }

  scareStinger() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const freqs = [196, 207.5, 311, 415];
    for (let i = 0; i < freqs.length; i++) {
      this._tone({
        when: t,
        type: i % 2 === 0 ? "sawtooth" : "square",
        freq: freqs[i],
        freqEnd: freqs[i] * 0.72,
        duration: 0.85,
        gain: 0.07,
        attack: 0.008,
        filterType: "lowpass",
        filterFreq: 1400,
        filterQ: 0.8,
      });
    }
    this._tone({
      when: t,
      type: "sine",
      freq: 48,
      duration: 0.7,
      gain: 0.18,
      attack: 0.006,
    });
    this._noiseBurst({
      when: t,
      duration: 0.35,
      type: "bandpass",
      freq: 1800,
      freqEnd: 400,
      q: 1.2,
      gain: 0.14,
      attack: 0.004,
    });
  }

  uiClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._tone({
      when: t,
      type: "sine",
      freq: 1320,
      duration: 0.028,
      gain: 0.04,
      attack: 0.001,
    });
    this._tone({
      when: t + 0.01,
      type: "triangle",
      freq: 880,
      duration: 0.04,
      gain: 0.025,
      attack: 0.001,
    });
  }

  _ready() {
    if (!this.ensure()) return false;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _makeNoiseBuffer(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * seconds));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _applyTinnitusGain(now) {
    if (!this._tin) return;
    const target = this.muted ? 0 : this._tinIntensity * TINNITUS_PEAK;
    this._tin.g.gain.cancelScheduledValues(now);
    this._tin.g.gain.setTargetAtTime(target, now, 0.18);
  }

  _stopHeartbeat() {
    this._hbRunning = false;
    this._hbIntensity = 0;
    if (this._hbTimer) {
      clearTimeout(this._hbTimer);
      this._hbTimer = 0;
    }
  }

  _tickHeartbeat() {
    this._hbTimer = 0;
    if (!this._hbRunning || !this.ctx) return;
    if (this.ctx.state === "running") {
      const now = this.ctx.currentTime;
      const bpm = Math.max(20, this._hbBpm);
      const interval = 60 / bpm;
      while (this._hbNext < now + HEARTBEAT_LOOKAHEAD) {
        this._pulseHeartbeat(this._hbNext, this._hbIntensity);
        this._hbNext += interval;
      }
    }
    this._hbTimer = setTimeout(() => this._tickHeartbeat(), HEARTBEAT_TICK_MS);
  }

  _pulseHeartbeat(when, intensity) {
    const vol = clamp(intensity, 0, 1);
    if (vol <= 0.001) return;
    const lub = 0.11 + vol * 0.05;
    this._tone({
      when,
      type: "sine",
      freq: 58,
      freqEnd: 42,
      duration: 0.12,
      gain: lub,
      attack: 0.008,
    });
    this._tone({
      when: when + 0.13,
      type: "sine",
      freq: 46,
      freqEnd: 34,
      duration: 0.1,
      gain: lub * 0.62,
      attack: 0.01,
    });
  }

  _tone({
    when,
    type,
    freq,
    freqEnd,
    duration,
    gain,
    attack,
    hold,
    filterType,
    filterFreq,
    filterQ,
  }) {
    const t0 = when ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (freqEnd && freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    const env = this.ctx.createGain();
    const peak = Math.max(0.0002, gain);
    const atk = Math.max(0.001, attack || 0.005);
    const holdT = hold || 0;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    if (holdT > 0) {
      env.gain.setValueAtTime(peak, t0 + atk + holdT);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    let node = osc;
    if (filterType) {
      const filt = this.ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.value = filterFreq || freq;
      filt.Q.value = filterQ || 1;
      osc.connect(filt);
      node = filt;
    }
    node.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  _noiseBurst({ when, duration, type, freq, freqEnd, q, gain, attack }) {
    const t0 = when ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type || "bandpass";
    filt.frequency.setValueAtTime(Math.max(40, freq), t0);
    filt.Q.value = q || 1;
    if (freqEnd && freqEnd !== freq) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }
    const env = this.ctx.createGain();
    const peak = Math.max(0.0002, gain);
    const atk = Math.max(0.001, attack || 0.004);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filt);
    filt.connect(env);
    env.connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.03);
  }
}
