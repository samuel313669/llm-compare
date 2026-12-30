/* Optional Lightweight Web Audio SFX (muted automatically in export mode) */
class SkyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.25;
  }

  unlock() {
    if (this.muted || this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  playTone(freq = 520, dur = 0.08, type = 'triangle', gainScale = 1, slide = 0) {
    if (this.muted || !this.ctx || document.documentElement.dataset.exportMode === '1') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
      gain.gain.setValueAtTime(this.volume * gainScale, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Ignore audio errors on headless devices
    }
  }

  hover()   { this.playTone(680, 0.045, 'sine', 0.14); }
  click()   { this.playTone(540, 0.08, 'triangle', 0.25, 180); }
  confirm() { this.playTone(523.25, 0.12, 'triangle', 0.28); setTimeout(() => this.playTone(783.99, 0.18, 'sine', 0.24), 55); }
  back()    { this.playTone(392, 0.09, 'triangle', 0.2, -120); }
  hit()     { this.playTone(170, 0.09, 'sawtooth', 0.18, -90); }
  ult()     { this.playTone(293.66, 0.28, 'sawtooth', 0.22, 240); setTimeout(() => this.playTone(880, 0.35, 'triangle', 0.26, -180), 90); }
  chest()   { this.playTone(587.33, 0.16, 'triangle', 0.26); setTimeout(() => this.playTone(880, 0.24, 'sine', 0.26), 90); setTimeout(() => this.playTone(1174.66, 0.42, 'sine', 0.22), 180); }
}

export const audio = new SkyAudio();
