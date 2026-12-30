/**
 * Procedural Web Audio synthesizer: per-map ambient soundscapes/music + distinct SFX.
 * Unlocks strictly on first user gesture (pointerdown/keydown).
 */

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.masterVol = 0.72;
    this.musicVol = 0.45;
    this.sfxVol = 0.78;
    this.muted = false;
    this.unlocked = false;
    this.currentMap = null;
    this.musicTimer = null;
    this.droneOscs = [];
    this.stepIdx = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
      this.unlocked = true;
      if (this.currentMap) this.startAmbience(this.currentMap);
    } catch {
      // Audio unavailable
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.04);
  }

  setVolume(channel, value) {
    const v = Math.max(0, Math.min(1, value));
    if (channel === 'master') this.masterVol = v;
    if (channel === 'music') this.musicVol = v;
    if (channel === 'sfx') this.sfxVol = v;
    this.applyVolumes();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.applyVolumes();
    return this.muted;
  }

  stopAmbience() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const node of this.droneOscs) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.droneOscs = [];
  }

  startAmbience(mapId = 'enterprise') {
    this.currentMap = mapId;
    if (!this.unlocked || !this.ctx) return;
    this.stopAmbience();

    const now = this.ctx.currentTime;
    const profiles = {
      enterprise: {
        baseFreq: 65.41, // C2
        notes: [261.63, 311.13, 392.0, 466.16, 392.0, 349.23, 293.66, 392.0],
        tempoMs: 520,
        wave: 'triangle',
        cutoff: 720,
      },
      backbone: {
        baseFreq: 73.42, // D2
        notes: [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 329.63],
        tempoMs: 430,
        wave: 'sine',
        cutoff: 980,
      },
      airgap: {
        baseFreq: 55.0, // A1
        notes: [220.0, 261.63, 220.0, 196.0, 164.81, 220.0, 246.94, 174.61],
        tempoMs: 640,
        wave: 'sawtooth',
        cutoff: 440,
      },
    };
    const p = profiles[mapId] || profiles.enterprise;

    // Warm low drone bed
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(p.cutoff, now);
    const bedGain = this.ctx.createGain();
    bedGain.gain.setValueAtTime(0.08, now);
    filter.connect(bedGain);
    bedGain.connect(this.musicGain);

    for (const mult of [1, 1.5]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.baseFreq * mult, now);
      osc.connect(filter);
      osc.start(now);
      this.droneOscs.push(osc);
    }

    // Gentle sequenced pulse
    this.stepIdx = 0;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const t = this.ctx.currentTime;
      const freq = p.notes[this.stepIdx % p.notes.length];
      this.stepIdx++;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const flt = this.ctx.createBiquadFilter();
      osc.type = p.wave;
      osc.frequency.setValueAtTime(freq, t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(p.cutoff * 1.4, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(mapId === 'airgap' ? 0.032 : 0.048, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.4);
    }, p.tempoMs);
  }

  tone(freq, endFreq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  noise(duration = 0.16, gainVal = 0.08, freq = 900) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
  }

  handleEvent(ev) {
    if (!this.unlocked || this.muted) return;
    switch (ev.type) {
      case 'ui-click':
        this.tone(760, 560, 0.045, 'triangle', 0.08);
        break;
      case 'deploy':
        this.tone(240, 480, 0.12, 'triangle', 0.14);
        this.tone(520, 740, 0.08, 'sine', 0.08, 0.05);
        break;
      case 'isolate':
        this.tone(180, 90, 0.22, 'sawtooth', 0.12);
        this.noise(0.18, 0.10, 480);
        this.tone(420, 620, 0.16, 'triangle', 0.10, 0.10);
        break;
      case 'bypass':
      case 'tower-destroy':
        this.noise(0.32, 0.16, 360);
        this.tone(220, 65, 0.34, 'sawtooth', 0.15);
        break;
      case 'upgrade':
        this.tone(440, 660, 0.12, 'triangle', 0.12);
        this.tone(660, 880, 0.16, 'sine', 0.12, 0.08);
        break;
      case 'withdraw':
        this.tone(520, 320, 0.12, 'triangle', 0.09);
        break;
      case 'interceptor-shot':
        this.tone(ev.branch === 'suppress' ? 1120 : 880, 320, 0.075, 'triangle', 0.055);
        break;
      case 'interceptor-rail':
        this.tone(1320, 190, 0.22, 'sawtooth', 0.10);
        this.noise(0.12, 0.06, 1800);
        break;
      case 'sandbox-blast':
        this.tone(190, 65, 0.24, 'triangle', 0.11);
        this.noise(0.16, 0.07, 650);
        break;
      case 'repair-heal':
        this.tone(660, 990, 0.12, 'sine', 0.045);
        break;
      case 'skill-trap':
        this.tone(360, 720, 0.24, 'triangle', 0.14);
        this.tone(720, 380, 0.2, 'sine', 0.1, 0.1);
        break;
      case 'skill-failover':
        this.tone(523, 784, 0.18, 'sine', 0.14);
        this.tone(784, 1046, 0.25, 'triangle', 0.12, 0.09);
        break;
      case 'encrypt':
        this.tone(310, 165, 0.2, 'square', 0.06);
        this.tone(180, 290, 0.18, 'square', 0.05, 0.09);
        break;
      case 'reroute':
        this.tone(500, 760, 0.14, 'sine', 0.09);
        this.tone(760, 640, 0.12, 'sine', 0.07, 0.08);
        break;
      case 'enemy-kill':
        if (ev.enemy?.isBoss) {
          this.noise(0.55, 0.2, 320);
          this.tone(330, 880, 0.35, 'triangle', 0.15, 0.1);
          this.tone(440, 660, 0.45, 'sine', 0.14, 0.22);
        } else {
          this.tone(420, 190, 0.065, 'triangle', 0.04);
        }
        break;
      case 'flood-slam':
        this.tone(130, 52, 0.2, 'sawtooth', 0.10);
        this.noise(0.14, 0.08, 280);
        break;
      case 'boss-spawn':
      case 'boss-phase':
      case 'alarm':
        this.tone(140, 110, 0.35, 'sawtooth', 0.12);
        this.tone(280, 190, 0.28, 'sawtooth', 0.10, 0.2);
        break;
      case 'breach':
        this.tone(190, 95, 0.28, 'square', 0.13);
        break;
      case 'reject':
        this.tone(240, 180, 0.09, 'square', 0.07);
        this.tone(180, 150, 0.11, 'square', 0.07, 0.07);
        break;
      case 'item-isolator':
      case 'item-downgrade':
      case 'item-restore':
        this.tone(480, 840, 0.18, 'triangle', 0.12);
        break;
      case 'wave-start':
        this.tone(330, 440, 0.15, 'triangle', 0.10);
        this.tone(440, 554, 0.18, 'triangle', 0.09, 0.11);
        break;
      case 'victory':
        this.tone(392, 392, 0.16, 'triangle', 0.14, 0);
        this.tone(523, 523, 0.16, 'triangle', 0.14, 0.14);
        this.tone(659, 659, 0.18, 'triangle', 0.15, 0.28);
        this.tone(784, 784, 0.45, 'sine', 0.16, 0.44);
        break;
      case 'defeat':
        this.tone(330, 260, 0.22, 'sawtooth', 0.11, 0);
        this.tone(260, 195, 0.24, 'sawtooth', 0.11, 0.2);
        this.tone(195, 110, 0.48, 'sawtooth', 0.12, 0.42);
        break;
      default:
        break;
    }
  }
}
