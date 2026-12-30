// audio.js — Built-in Web Audio procedural synthesizer for audio layers
//            plus deterministic visual envelope/waveform sampling for export & timeline meters
import { clamp, hashMix, makeRng } from './core.js';
import { evalProp } from './anim.js';

// Deterministic instantaneous energy & synthetic waveform at time t (NO AudioContext needed!)
export function evalAudioLayersAt(comp, t) {
  const layers = (comp?.layers || []).filter(l => l.type === 'audio' && l.visible && t >= l.inPoint && t <= l.outPoint);
  const perLayer = {};
  let totalEnergy = 0;

  for (const layer of layers) {
    const vol = clamp(Number(evalProp(comp, layer, 'data.volume', t)) || 0, 0, 1.5);
    const pitch = Number(evalProp(comp, layer, 'data.pitch', t)) || 1.0;
    const synthType = layer.data?.synthType || 'anvil';
    const decay = Math.max(0.1, Number(layer.data?.decay) || 1.5);
    let energy = 0;
    let activeEvent = null;

    if (synthType === 'furnace') {
      const pulse = 0.24 + 0.14 * Math.sin(t * 2.1) + 0.06 * Math.sin(t * 5.7);
      const env = Math.min(1, t / 1.2) * Math.min(1, Math.max(0, (layer.outPoint - t) / 1.5));
      energy = pulse * env * vol;
    } else if (synthType === 'swell') {
      const events = layer.data?.events || [];
      for (const ev of events) {
        const dt = t - ev.t;
        const dur = ev.dur || 1.8;
        if (dt >= 0 && dt <= dur) {
          const u = dt / dur;
          const e = Math.sin(u * Math.PI) * (ev.gain ?? 0.8);
          if (e > energy) { energy = e; activeEvent = ev; }
        }
      }
      energy *= vol;
    } else {
      const events = layer.data?.events || [];
      for (const ev of events) {
        const dt = t - ev.t;
        if (dt >= 0 && dt < decay * 1.4) {
          const e = Math.exp(-dt * (3.2 / decay)) * (ev.gain ?? 1.0);
          if (e > energy) { energy = e; activeEvent = ev; }
        }
      }
      energy *= vol;
    }

    perLayer[layer.id] = {
      energy: clamp(energy, 0, 1.5),
      pitch,
      synthType,
      activeEvent,
    };
    totalEnergy = Math.min(1.5, totalEnergy + energy);
  }
  return { totalEnergy, perLayer };
}

// Compute waveform bar heights for timeline display of an audio layer
export function computeAudioWaveform(comp, layer, numBuckets = 120) {
  const out = new Float32Array(numBuckets);
  const dur = comp?.duration || 15;
  for (let i = 0; i < numBuckets; i++) {
    const t = (i / Math.max(1, numBuckets - 1)) * dur;
    if (t < layer.inPoint || t > layer.outPoint) { out[i] = 0; continue; }
    const st = evalAudioLayersAt({ layers: [layer], duration: dur }, t);
    const e = st.perLayer[layer.id]?.energy || 0;
    const rng = makeRng(hashMix(i, 7919));
    out[i] = clamp(e * (0.72 + rng() * 0.45), 0, 1);
  }
  return out;
}

// Live Web Audio playback engine (lazily created on first user gesture!)
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientNodes = null;
    this.lastScheduledT = -1;
    this.muted = false;
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.45;
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }

  stopAll() {
    if (this.ambientNodes) {
      try { this.ambientNodes.osc.stop(); this.ambientNodes.noise.stop(); } catch (_) {}
      try { this.ambientNodes.gain.disconnect(); } catch (_) {}
      this.ambientNodes = null;
    }
    this.lastScheduledT = -1;
  }

  // Trigger a single procedural anvil/hammer metallic strike!
  playAnvilStrike(gain = 0.9, pitch = 1.0, brightness = 0.75, decay = 1.6) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    // 1. Sub-bass hammer body thud
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145 * pitch, now);
    sub.frequency.exponentialRampToValueAtTime(42 * pitch, now + 0.19);
    subG.gain.setValueAtTime(gain * 0.65, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(subG).connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.30);

    // 2. Inharmonic bell/anvil metallic partials
    const ratios = [1.0, 2.71, 3.92, 5.44, 7.13];
    const baseFreq = 310 * pitch;
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq * r, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * r * 0.992, now + decay);
      const amp = gain * (0.28 / (idx + 1)) * (0.4 + 0.6 * brightness);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay / (1 + idx * 0.35));
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });

    // 3. Sharp white-noise strike transient
    const bufLen = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    const rng = makeRng(Math.floor(pitch * 1000) + 13);
    for (let i = 0; i < bufLen; i++) ch[i] = (rng() * 2 - 1) * Math.exp(-i / (bufLen * 0.18));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + brightness * 2400;
    bp.Q.value = 2.4;
    const ng = ctx.createGain();
    ng.gain.value = gain * 0.5;
    src.connect(bp).connect(ng).connect(this.masterGain);
    src.start(now);
  }

  playSparkCrackle(gain = 0.25, pitch = 1.0) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const bufLen = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    const rng = makeRng(Date.now() & 0xffff);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (rng() > 0.96 ? (rng() * 2 - 1) * 1.4 : (rng() * 2 - 1) * 0.12) * Math.exp(-i / (bufLen * 0.45));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600 * pitch;
    const g = ctx.createGain();
    g.gain.value = gain * 0.35;
    src.connect(hp).connect(g).connect(this.masterGain);
    src.start(now);
  }

  playChime(gain = 0.3, pitch = 1.0, decay = 2.6) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * pitch;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(gain * (0.14 / (idx + 1)), now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });
  }

  playSwell(gain = 0.4, pitch = 1.0, dur = 2.2) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(82.4 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(164.8 * pitch, now + dur);
    osc2.frequency.setValueAtTime(123.5 * pitch, now);
    osc2.frequency.exponentialRampToValueAtTime(246.9 * pitch, now + dur);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(220, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + dur * 0.8);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gain * 0.2, now + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filt); osc2.connect(filt);
    filt.connect(g).connect(this.masterGain);
    osc.start(now); osc2.start(now);
    osc.stop(now + dur + 0.05); osc2.stop(now + dur + 0.05);
  }

  updatePlayback(comp, prevT, curT, isPlaying, exportMode = false) {
    if (!isPlaying || exportMode || this.muted) {
      if (this.ambientNodes) {
        this.ambientNodes.gain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05);
      }
      this.lastScheduledT = curT;
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    // Furnace ambient bed
    const furnace = comp.layers.find(l => l.type === 'audio' && l.visible && l.data?.synthType === 'furnace');
    if (furnace && curT >= furnace.inPoint && curT <= furnace.outPoint) {
      if (!this.ambientNodes) {
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        const rng = makeRng(991);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = rng() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          ch[i] = last * 3.5;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 180;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 54;
        const gain = ctx.createGain();
        gain.gain.value = 0.0;
        noise.connect(lp).connect(gain);
        osc.connect(gain);
        gain.connect(this.masterGain);
        noise.start(); osc.start();
        this.ambientNodes = { noise, osc, gain };
      }
      const vol = clamp(Number(evalProp(comp, furnace, 'data.volume', curT)) || 0.35, 0, 1);
      this.ambientNodes.gain.gain.setTargetAtTime(vol * 0.28, ctx.currentTime, 0.08);
    }

    // Trigger discrete events crossed in (prevT, curT]
    if (curT < prevT || curT - prevT > 0.35) {
      this.lastScheduledT = curT;
      return;
    }
    for (const layer of comp.layers) {
      if (layer.type !== 'audio' || !layer.visible || curT < layer.inPoint || curT > layer.outPoint) continue;
      const events = layer.data?.events || [];
      const vol = clamp(Number(evalProp(comp, layer, 'data.volume', curT)) || 0.75, 0, 1.5);
      const pitch = Number(evalProp(comp, layer, 'data.pitch', curT)) || 1.0;
      const brightness = Number(layer.data?.brightness ?? 0.75);
      const decay = Number(layer.data?.decay ?? 1.6);
      for (const ev of events) {
        if (ev.t > prevT && ev.t <= curT) {
          const g = vol * (ev.gain ?? 1.0);
          const p = pitch * (ev.pitch ?? 1.0);
          if (layer.data.synthType === 'anvil') this.playAnvilStrike(g, p, brightness, decay);
          else if (layer.data.synthType === 'spark') this.playSparkCrackle(g, p);
          else if (layer.data.synthType === 'chime') this.playChime(g, p, ev.dur || decay);
          else if (layer.data.synthType === 'swell') this.playSwell(g, p, ev.dur || 2.0);
        }
      }
    }
    this.lastScheduledT = curT;
  }
}
