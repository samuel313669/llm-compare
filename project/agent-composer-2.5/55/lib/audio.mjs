/**
 * Web Audio sonification — browser only; noop in Node tests.
 */
export class SortAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.gain = null;
    this._minHz = 180;
    this._maxHz = 1200;
  }

  ensure() {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.12;
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  setMuted(v) {
    this.muted = v;
    if (this.gain) this.gain.gain.value = v ? 0 : 0.12;
  }

  /** @param {number} value bar height */
  toneForValue(value, max) {
    const t = value / Math.max(1, max);
    return this._minHz + t * (this._maxHz - this._minHz);
  }

  playStep(kind, value, max) {
    if (this.muted || !this.ensure()) return;
    const hz = this.toneForValue(value, max);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = kind === 'swap' ? 'triangle' : 'sine';
    osc.frequency.value = hz;
    const now = this.ctx.currentTime;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.35, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(env);
    env.connect(this.gain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Arpeggio on verify sweep */
  playVerifyNote(index, total) {
    if (this.muted || !this.ensure()) return;
    const base = 440;
    const hz = base * Math.pow(2, (index % 8) / 12);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz;
    const now = this.ctx.currentTime;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.25, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(env);
    env.connect(this.gain);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}