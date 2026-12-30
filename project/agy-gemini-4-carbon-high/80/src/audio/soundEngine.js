// Procedural JRPG UI & Combat Sound Synthesizer (Zero external files, safe in headless/export modes)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.sfxVolume = 0.35;
    this.exportMuted = false;
  }

  ensureContext() {
    if (!this.enabled || this.exportMuted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch (_e) {
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  setExportMuted(flag) {
    this.exportMuted = Boolean(flag);
  }

  playTone(freq, dur = 0.08, type = 'sine', gainMul = 0.25, slideTo = null, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      }
      const peak = Math.max(0.001, this.sfxVolume * gainMul);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.012, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
    } catch (_e) {
      // Ignore audio errors
    }
  }

  hover() {
    this.playTone(740, 0.045, 'triangle', 0.12, 880);
  }

  select() {
    this.playTone(587.33, 0.07, 'triangle', 0.2, 880);
    this.playTone(880, 0.11, 'sine', 0.18, 1174.66, 0.035);
  }

  confirm() {
    this.playTone(523.25, 0.09, 'triangle', 0.22);
    this.playTone(659.25, 0.09, 'triangle', 0.22, null, 0.045);
    this.playTone(1046.5, 0.18, 'sine', 0.25, null, 0.09);
  }

  back() {
    this.playTone(620, 0.07, 'triangle', 0.16, 410);
  }

  skill() {
    this.playTone(420, 0.09, 'sawtooth', 0.14, 920);
    this.playTone(980, 0.12, 'triangle', 0.16, 540, 0.03);
  }

  ougi() {
    this.playTone(220, 0.25, 'sawtooth', 0.2, 110);
    this.playTone(587.33, 0.18, 'triangle', 0.25, 880, 0.04);
    this.playTone(1174.66, 0.32, 'sine', 0.28, 1318.5, 0.1);
  }

  shatter() {
    this.playTone(1320, 0.12, 'sawtooth', 0.18, 620);
    this.playTone(1760, 0.18, 'triangle', 0.22, 880, 0.04);
    this.playTone(190, 0.28, 'sine', 0.26, 75, 0.02);
  }

  chest(rarity = 'bronze') {
    if (rarity === 'gold') {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
        this.playTone(f, 0.22, 'triangle', 0.22, null, idx * 0.055);
      });
    } else if (rarity === 'silver') {
      [587.33, 880, 1174.66].forEach((f, idx) => {
        this.playTone(f, 0.15, 'triangle', 0.18, null, idx * 0.05);
      });
    } else {
      this.playTone(440, 0.12, 'triangle', 0.16, 660);
    }
  }
}

export const sfx = new SoundEngine();
