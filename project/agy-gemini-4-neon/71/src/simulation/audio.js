// Procedural Web Audio API Synthesizer for Audio Timbre Layers:
// - Presets: forgeDrone, anvilHit, sparkQuench, pulseBass, bellChord
// - Unlocks cleanly on first user interaction; stays silent/non-advancing during videoExport mode
// - Provides deterministic envelope evaluation for Timeline waveform & live level meter

import { clamp, lerp } from '../core/math.js';
import { evaluateProperty } from '../core/expressions.js';

export const AUDIO_PRESETS = {
  forgeDrone:  { label: '锻炉低鸣铺底', color: '#f06595' },
  anvilHit:    { label: '重锤铁砧撞击', color: '#ff922b' },
  sparkQuench: { label: '火星炽热淬火', color: '#ffd43b' },
  pulseBass:   { label: '锻造节奏低音', color: '#cc5de8' },
  bellChord:   { label: '淬火钢鸣和弦', color: '#38d9a9' },
};

// Deterministic visual envelope at time t (used by timeline waveforms & meter, never depends on WebAudio clock!)
export function evaluateAudioLayerAmplitude(comp, layer, t) {
  if (!layer.visible || t < layer.inPoint || t > layer.outPoint || !layer.audio) return 0;
  const vol = clamp(evaluateProperty(comp, layer, layer.audio.volume, 'audio.volume', t), 0, 1);
  const events = layer.audio.events || [];
  let amp = 0;

  for (const ev of events) {
    const dt = t - ev.t;
    if (dt < 0 || dt > ev.duration) continue;
    const u = dt / Math.max(0.01, ev.duration);
    const vel = ev.velocity ?? 0.8;
    let env = 0;
    if (layer.audio.preset === 'anvilHit') {
      env = Math.exp(-u * 6.5) * (0.7 + 0.3 * Math.sin(dt * 95));
    } else if (layer.audio.preset === 'sparkQuench') {
      env = Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * Math.pow(1 - u, 1.3);
    } else if (layer.audio.preset === 'bellChord') {
      env = Math.min(1, u * 12) * Math.exp(-u * 3.2);
    } else {
      // drone / pulse
      const fadeIn = Math.min(1, dt / 0.6);
      const fadeOut = Math.min(1, (ev.duration - dt) / 0.8);
      env = fadeIn * fadeOut * (0.65 + 0.35 * Math.sin(t * 4.5));
    }
    amp = Math.max(amp, env * vel);
  }
  return clamp(amp * vol, 0, 1);
}

export class ForgeAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.exportMode = false;
    this.lastTime = -1;
    this.activeDroneNodes = new Map();
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      // Generate reusable 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const ch = buf.getChannelData(0);
      let s = 1234567;
      for (let i = 0; i < ch.length; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) | 0;
        ch[i] = ((s >>> 8) / 16777216) * 2 - 1;
      }
      this.noiseBuf = buf;
      this.unlocked = true;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (_) {
      // Ignore if AudioContext unavailable
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  stopAll() {
    for (const node of this.activeDroneNodes.values()) {
      try { node.stop(); } catch (_) {}
    }
    this.activeDroneNodes.clear();
    this.lastTime = -1;
  }

  // Called during real-time playback only (NOT in export mode!)
  syncPlayback(comp, prevTime, curTime) {
    if (this.exportMode || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (curTime < prevTime) {
      this.stopAll();
      prevTime = Math.max(0, curTime - 0.02);
    }
    const audioLayers = comp.layers.filter(l => l.type === 'audio' && l.visible);
    for (const layer of audioLayers) {
      if (curTime < layer.inPoint || curTime > layer.outPoint) continue;
      const cfg = layer.audio;
      if (!cfg) continue;
      const vol = clamp(evaluateProperty(comp, layer, cfg.volume, 'audio.volume', curTime), 0, 1);
      const pitch = clamp(evaluateProperty(comp, layer, cfg.pitch, 'audio.pitch', curTime), 30, 2000);
      const cutoff = clamp(evaluateProperty(comp, layer, cfg.filterCutoff, 'audio.filterCutoff', curTime), 80, 14000);
      if (vol <= 0.005) continue;

      for (const ev of (cfg.events || [])) {
        // Trigger when playhead crosses ev.t
        if (ev.t > prevTime && ev.t <= curTime) {
          this._triggerEvent(cfg.preset, ev, vol, pitch, cutoff, cfg.reverb?.value ?? 0.35);
        } else if (prevTime <= 0.001 && ev.t <= 0.02 && curTime > 0 && curTime < 0.08) {
          this._triggerEvent(cfg.preset, ev, vol, pitch, cutoff, cfg.reverb?.value ?? 0.35);
        }
      }
    }
  }

  _triggerEvent(preset, ev, vol, basePitch, cutoff, reverbAmt) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = Math.max(0.08, ev.duration || 1.0);
    const vel = clamp(ev.velocity ?? 0.8, 0.05, 1.2) * vol;
    const freq = ev.note || basePitch;

    if (preset === 'anvilHit') {
      // 1. Heavy metallic transient burst
      if (this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(Math.min(6000, cutoff * 1.4), now);
        bp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(vel * 0.9, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        src.connect(bp); bp.connect(g); g.connect(this.master);
        src.start(now); src.stop(now + 0.16);
      }
      // 2. Sub-bass anvil body drop
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 1.2, now);
      sub.frequency.exponentialRampToValueAtTime(Math.max(32, freq * 0.42), now + 0.28);
      subG.gain.setValueAtTime(vel * 0.85, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + Math.min(dur, 0.65));
      sub.connect(subG); subG.connect(this.master);
      sub.start(now); sub.stop(now + Math.min(dur, 0.7));

      // 3. Inharmonic forged steel bell partials
      const ratios = [3.7, 6.24, 9.81, 14.3];
      for (let i = 0; i < ratios.length; i++) {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(clamp(freq * ratios[i], 120, 9000), now);
        const pGain = vel * (0.32 / (i + 1));
        og.gain.setValueAtTime(pGain, now);
        og.gain.exponentialRampToValueAtTime(0.0008, now + dur * (0.95 - i * 0.14));
        osc.connect(og); og.connect(this.master);
        osc.start(now); osc.stop(now + dur + 0.05);
      }
    } else if (preset === 'sparkQuench') {
      if (!this.noiseBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(clamp(cutoff * 1.6, 800, 9000), now);
      hp.frequency.exponentialRampToValueAtTime(clamp(cutoff * 0.5, 400, 4000), now + dur);
      hp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vel * 0.35, now + Math.min(0.15, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      src.connect(hp); hp.connect(g); g.connect(this.master);
      src.start(now); src.stop(now + dur + 0.05);
    } else if (preset === 'bellChord') {
      const intervals = [1, 1.5, 2.0, 2.98];
      for (let i = 0; i < intervals.length; i++) {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq * intervals[i], now);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(cutoff, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vel * (0.28 / (i * 0.6 + 1)), now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(flt); flt.connect(g); g.connect(this.master);
        osc.start(now); osc.stop(now + dur + 0.08);
      }
    } else if (preset === 'pulseBass') {
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(cutoff, now);
      flt.frequency.exponentialRampToValueAtTime(140, now + dur);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vel * 0.42, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(flt); flt.connect(g); g.connect(this.master);
      osc.start(now); osc.stop(now + dur + 0.05);
    } else {
      // forgeDrone: warm dual detuned low drone
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 1.498, now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(Math.min(900, cutoff), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vel * 0.24, now + Math.min(0.8, dur * 0.25));
      g.gain.setValueAtTime(vel * 0.22, now + Math.max(0.1, dur - 0.8));
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(this.master);
      o1.start(now); o2.start(now);
      o1.stop(now + dur + 0.06); o2.stop(now + dur + 0.06);
    }
  }
}
