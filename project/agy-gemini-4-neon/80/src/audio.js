/* ==========================================================================
   Procedural Web Audio JRPG Sound Engine (Safe, Zero External Assets)
   ========================================================================== */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.mutedByExport = false;
    this.volume = 0.28;
  }

  _ensureCtx() {
    if (!this.enabled || this.mutedByExport) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, dur, type = 'triangle', gainScale = 1, delay = 0, freqEnd = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      }
      const peak = this.volume * gainScale;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Ignore audio errors in headless or blocked environments
    }
  }

  playHover() {
    this._tone(880, 0.045, 'sine', 0.26, 0, 1080);
  }

  playClick() {
    this._tone(660, 0.075, 'triangle', 0.45, 0, 990);
    this._tone(1320, 0.09, 'sine', 0.28, 0.03);
  }

  playBack() {
    this._tone(520, 0.09, 'triangle', 0.36, 0, 340);
  }

  playEquip() {
    this._tone(587, 0.07, 'triangle', 0.4, 0);
    this._tone(880, 0.12, 'sine', 0.42, 0.055);
  }

  playTransition() {
    this._tone(320, 0.24, 'sine', 0.35, 0, 640);
    this._tone(640, 0.28, 'triangle', 0.22, 0.05, 960);
  }

  playHit(kind = 'normal') {
    if (kind === 'crit') {
      this._tone(980, 0.11, 'sawtooth', 0.32, 0, 1480);
      this._tone(1568, 0.14, 'triangle', 0.38, 0.03);
    } else if (kind === 'weak') {
      this._tone(1174, 0.12, 'sine', 0.42, 0, 1760);
      this._tone(880, 0.12, 'triangle', 0.3, 0.02);
    } else {
      this._tone(240, 0.08, 'triangle', 0.32, 0, 120);
    }
  }

  playSkill() {
    this._tone(440, 0.14, 'sawtooth', 0.28, 0, 880);
    this._tone(880, 0.18, 'triangle', 0.34, 0.04, 1320);
  }

  playOverdrive() {
    this._tone(165, 0.36, 'sawtooth', 0.45, 0, 110);
    this._tone(440, 0.14, 'square', 0.25, 0.05, 392);
    this._tone(440, 0.14, 'square', 0.25, 0.24, 392);
  }

  playLinkTime() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, 0.28, 'sine', 0.34, i * 0.055);
    });
  }

  playOugi(chainCount = 1) {
    const base = 293.66 * Math.pow(1.12, chainCount - 1);
    this._tone(base * 0.5, 0.45, 'sawtooth', 0.42, 0, base * 0.35);
    this._tone(base, 0.32, 'triangle', 0.45, 0.04, base * 1.5);
    this._tone(base * 2, 0.38, 'sine', 0.35, 0.1);
  }

  playBreak() {
    this._tone(1318, 0.14, 'sawtooth', 0.35, 0, 523);
    this._tone(1046, 0.26, 'triangle', 0.46, 0.06, 1568);
  }

  playChest(rarity = 'bronze') {
    const chords = {
      bronze: [440, 554.37, 659.25],
      silver: [523.25, 659.25, 783.99, 1046.5],
      gold:   [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98],
    };
    (chords[rarity] || chords.bronze).forEach((f, idx) => {
      this._tone(f, rarity === 'gold' ? 0.52 : 0.28, 'triangle', 0.38, idx * 0.065);
    });
  }

  playLevelUp() {
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._tone(f, 0.32, 'triangle', 0.4, i * 0.075);
    });
  }
}

export const audio = new SoundEngine();
