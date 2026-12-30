import { midiToFreq, laneToMidi } from './musicTheory.js';

/**
 * Web Audio real-time multi-part synth (browser only).
 * Schedules chart audio events against songStartTime on the hardware clock.
 */
export class PulseBeatSynth {
  /** @param {AudioContext} audioCtx */
  constructor(audioCtx) {
    this.ctx = audioCtx;
    this.master = audioCtx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(audioCtx.destination);
    this.leadBus = audioCtx.createGain();
    this.leadBus.gain.value = 1;
    this.leadBus.connect(this.master);
    this.duck = audioCtx.createGain();
    this.duck.gain.value = 1;
    this.duck.connect(this.leadBus);
    this._scheduled = [];
    this._baseMidi = 60;
  }

  setDuck(amount) {
    const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(Math.max(0.15, 1 - amount), t, 0.08);
  }

  resetDuck() {
    const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(1, t, 0.05);
  }

  /** @param {number} songStartTime audioCtx time at t=0 */
  /** @param {import('./charts.js').AudioEvent[]} events */
  scheduleSong(events, songStartTime, baseMidi = 60) {
    this._baseMidi = baseMidi;
    this.clearScheduled();
    for (const ev of events) {
      const when = songStartTime + ev.timeMs / 1000;
      if (when < this.ctx.currentTime - 0.05) continue;
      this._scheduled.push({ when, fn: () => this._playEvent(ev) });
    }
    this._scheduled.sort((a, b) => a.when - b.when);
  }

  clearScheduled() {
    this._scheduled = [];
  }

  /** Call each frame: fire events whose time has arrived (backup to precise scheduling). */
  pump(songStartTime) {
    const now = this.ctx.currentTime;
    while (this._scheduled.length && this._scheduled[0].when <= now + 0.002) {
      const item = this._scheduled.shift();
      if (item.when >= songStartTime - 0.1) item.fn();
    }
  }

  _playEvent(ev) {
    const vel = ev.vel ?? 0.5;
    switch (ev.kind) {
      case 'kick':
        this._kick(vel);
        break;
      case 'snare':
        this._snare(vel);
        break;
      case 'hat':
        this._hat(vel);
        break;
      case 'bass':
        this._bass(ev.midi ?? 48, (ev.durMs ?? 120) / 1000, vel);
        break;
      case 'lead':
        this._lead(ev.midi ?? 72, (ev.durMs ?? 200) / 1000, vel);
        break;
      default:
        break;
    }
  }

  playKeyHit(lane, songBase = null) {
    const base = songBase ?? this._baseMidi;
    const midi = laneToMidi(base + 12, lane);
    this._lead(midi, 0.15, 0.7);
  }

  playMissHint() {
    this.setDuck(0.35);
    setTimeout(() => this.resetDuck(), 120);
  }

  _kick(vel) {
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.15);
  }

  _snare(vel) {
    const t = this.ctx.currentTime;
    const len = 0.18;
    const bufferSize = Math.floor(this.ctx.sampleRate * len);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = vel * 0.7;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + len);
  }

  _hat(vel) {
    const t = this.ctx.currentTime;
    const len = 0.05;
    const bufferSize = Math.floor(this.ctx.sampleRate * len);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = vel * 0.35;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + len);
  }

  _bass(midi, dur, vel) {
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = midiToFreq(midi);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vel * 0.55, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _lead(midi, dur, vel) {
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'triangle';
    o2.type = 'sawtooth';
    const f = midiToFreq(midi);
    o1.frequency.value = f;
    o2.frequency.value = f;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vel * 0.35, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.08, dur));
    o1.connect(g);
    o2.connect(g);
    g.connect(this.duck);
    o1.start(t);
    o2.start(t);
    const stop = t + Math.max(0.1, dur) + 0.02;
    o1.stop(stop);
    o2.stop(stop);
  }
}