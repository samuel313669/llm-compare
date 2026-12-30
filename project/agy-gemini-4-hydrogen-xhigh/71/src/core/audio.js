/**
 * Built-in Procedural Web Audio Synthesizer Engine:
 * - Synthesizes musical & sound-effect instruments from Audio layers:
 *   - drone: Warm molten forge sub-bass pad + harmonic shimmer
 *   - hammer: Heavy metallic anvil impact (sub punch + inharmonic clang modes)
 *   - sparks: Filtered crackle & high-temperature quench hiss
 *   - chime: Quenched steel resonance / Chinese bell harmonic
 *   - pulse: Rhythmic low percussion / synth pulse
 * - Plays synchronized with timeline during interactive playback (unlocked on first gesture)
 * - Supports deterministic OfflineAudioContext WAV export for window.videoExport.audio()
 * - Completely suppressed during videoExport frame stepping so audio clock never drifts time!
 */

import { clamp, hashUint, mulberry32 } from './math.js';

export const AUDIO_PRESETS = [
  { id: 'hammer', name: '锻锤重击 (Anvil Hammer)' },
  { id: 'sparks', name: '炽铁火花 (Forge Sparks & Hiss)' },
  { id: 'drone', name: '玄铁炉火铺底 (Forge Drone)' },
  { id: 'chime', name: '淬火金石共鸣 (Steel Bell)' },
  { id: 'pulse', name: '律动节拍脉冲 (Forge Pulse)' },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.8;
    this.isPlaying = false;
    this.exportMode = false;
    this.activeNodes = [];
    this.scheduledEvents = new Set();
    this.lastScheduleTime = -1;
    this._noiseBuffer = null;
  }

  unlock() {
    if (this.exportMode) return false;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setVolume(v) {
    this.volume = clamp(Number(v) || 0, 0, 1);
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  stopAll() {
    for (const n of this.activeNodes) {
      try {
        n.stop?.();
        n.disconnect?.();
      } catch {}
    }
    this.activeNodes = [];
    this.scheduledEvents.clear();
    this.lastScheduleTime = -1;
  }

  setExportMode(enabled) {
    this.exportMode = Boolean(enabled);
    if (this.exportMode) {
      this.isPlaying = false;
      this.stopAll();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }
  }

  getNoiseBuffer(audioCtx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === audioCtx.sampleRate) {
      return this._noiseBuffer;
    }
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const ch = buf.getChannelData(0);
    const rng = mulberry32(90210);
    for (let i = 0; i < len; i++) {
      ch[i] = rng() * 2 - 1;
    }
    if (audioCtx === this.ctx) this._noiseBuffer = buf;
    return buf;
  }

  /**
   * Schedules audio layers across [compTime, compTime + lookahead] during live playback.
   */
  syncPlayback(comp, compTime, isPlaying) {
    if (this.exportMode || !isPlaying || this.muted) {
      if (!isPlaying && this.activeNodes.length > 0) this.stopAll();
      this.isPlaying = isPlaying;
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;

    if (!this.isPlaying || compTime < this.lastScheduleTime - 0.15) {
      // Loop wrap or seek restart
      this.stopAll();
    }
    this.isPlaying = true;
    this.lastScheduleTime = compTime;

    const lookahead = 0.22;
    const now = this.ctx.currentTime;
    const audioLayers = (comp.layers || []).filter((l) => l.type === 'audio' && l.visible !== false && !l.audio?.muted);

    for (const layer of audioLayers) {
      const a = layer.audio || {};
      const inP = layer.inPoint ?? 0;
      const outP = layer.outPoint ?? comp.duration;
      const gainVal = clamp((a.gain ?? 0.7) * (a.level ?? 1), 0, 1.5);
      const baseFreq = clamp(Number(a.pitchHz) || 110, 30, 2400);
      const pan = clamp(Number(a.pan) || 0, -1, 1);

      const triggerTimes = getAudioTriggerTimes(layer, inP, outP);
      for (let ti = 0; ti < triggerTimes.length; ti++) {
        const tt = triggerTimes[ti];
        const key = `${layer.id}:${ti}`;
        if (tt >= compTime - 0.03 && tt <= compTime + lookahead && !this.scheduledEvents.has(key)) {
          this.scheduledEvents.add(key);
          const delay = Math.max(0, tt - compTime);
          this.triggerInstrument(this.ctx, this.masterGain, now + delay, a.preset || 'hammer', {
            gain: gainVal,
            freq: baseFreq,
            pan,
            duration: Math.min(a.noteDuration ?? 1.8, Math.max(0.15, outP - tt)),
            seed: hashUint(ti + 17),
          }, true);
        }
      }
    }
  }

  triggerInstrument(audioCtx, dest, startTime, preset, params, trackNodes = false) {
    const { gain = 0.7, freq = 110, pan = 0, duration = 1.4, seed = 1 } = params;
    const outNode = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createGain();
    if (outNode.pan) outNode.pan.setValueAtTime(pan, startTime);
    outNode.connect(dest);

    const register = (node) => {
      if (trackNodes) this.activeNodes.push(node);
    };

    if (preset === 'hammer') {
      // Heavy sub punch + metallic anvil overtones + brief spark transient
      const subOsc = audioCtx.createOscillator();
      const subGain = audioCtx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq * 1.4, startTime);
      subOsc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.42), startTime + 0.16);
      subGain.gain.setValueAtTime(0.001, startTime);
      subGain.gain.linearRampToValueAtTime(gain * 0.95, startTime + 0.004);
      subGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.55);
      subOsc.connect(subGain).connect(outNode);
      subOsc.start(startTime);
      subOsc.stop(startTime + 0.6);
      register(subOsc);

      // Metallic clang partials (inharmonic ratios)
      const ratios = [2.76, 4.18, 6.45, 9.1];
      for (let i = 0; i < ratios.length; i++) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * ratios[i], startTime);
        const amp = (gain * 0.32) / (i + 1);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(amp, startTime + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.9 / (1 + i * 0.4));
        osc.connect(g).connect(outNode);
        osc.start(startTime);
        osc.stop(startTime + 1.0);
        register(osc);
      }

      // Crisp metallic impact transient noise
      const noise = audioCtx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(audioCtx);
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, startTime);
      bp.Q.setValueAtTime(2.5, startTime);
      const ng = audioCtx.createGain();
      ng.gain.setValueAtTime(gain * 0.45, startTime);
      ng.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);
      noise.connect(bp).connect(ng).connect(outNode);
      noise.start(startTime);
      noise.stop(startTime + 0.16);
      register(noise);
    } else if (preset === 'sparks') {
      const noise = audioCtx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(audioCtx);
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3400 + (seed % 7) * 280, startTime);
      hp.frequency.exponentialRampToValueAtTime(1400, startTime + duration);
      hp.Q.setValueAtTime(1.8, startTime);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(gain * 0.42, startTime + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      noise.connect(hp).connect(g).connect(outNode);
      noise.start(startTime);
      noise.stop(startTime + duration + 0.05);
      register(noise);
    } else if (preset === 'chime') {
      const ratios = [1.0, 2.0, 3.01, 4.48];
      for (let i = 0; i < ratios.length; i++) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * ratios[i], startTime);
        const amp = (gain * 0.45) / (i + 1);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(amp, startTime + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(g).connect(outNode);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.05);
        register(osc);
      }
    } else if (preset === 'pulse') {
      const osc = audioCtx.createOscillator();
      const lp = audioCtx.createBiquadFilter();
      const g = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(freq * 6, startTime);
      lp.frequency.exponentialRampToValueAtTime(freq * 1.4, startTime + 0.28);
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(gain * 0.35, startTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.45, duration));
      osc.connect(lp).connect(g).connect(outNode);
      osc.start(startTime);
      osc.stop(startTime + Math.min(0.5, duration + 0.05));
      register(osc);
    } else {
      // drone: rich warm fifths + slow swell
      const freqs = [freq, freq * 1.5, freq * 2.005];
      for (let i = 0; i < freqs.length; i++) {
        const osc = audioCtx.createOscillator();
        const lp = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freqs[i], startTime);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(380, startTime);
        lp.frequency.linearRampToValueAtTime(720, startTime + duration * 0.5);
        lp.frequency.linearRampToValueAtTime(280, startTime + duration);
        const amp = (gain * 0.28) / (i + 1);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(amp, startTime + Math.min(0.8, duration * 0.25));
        g.gain.setValueAtTime(amp, Math.max(startTime + 0.1, startTime + duration - 0.8));
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(lp).connect(g).connect(outNode);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.05);
        register(osc);
      }
    }
  }

  /**
   * Renders the entire comp audio track offline into a stereo 16-bit WAV Blob (for videoExport.audio()).
   */
  async renderOfflineWav(comp) {
    const sampleRate = 44100;
    const duration = Math.max(1, comp.duration || 15);
    const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * duration), sampleRate);
    const master = offline.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    master.connect(offline.destination);

    const audioLayers = (comp.layers || []).filter((l) => l.type === 'audio' && l.visible !== false && !l.audio?.muted);
    for (const layer of audioLayers) {
      const a = layer.audio || {};
      const inP = layer.inPoint ?? 0;
      const outP = layer.outPoint ?? duration;
      const gainVal = clamp((a.gain ?? 0.7) * (a.level ?? 1), 0, 1.5);
      const baseFreq = clamp(Number(a.pitchHz) || 110, 30, 2400);
      const pan = clamp(Number(a.pan) || 0, -1, 1);

      const triggerTimes = getAudioTriggerTimes(layer, inP, outP);
      for (let ti = 0; ti < triggerTimes.length; ti++) {
        const tt = triggerTimes[ti];
        if (tt >= 0 && tt < duration) {
          this.triggerInstrument(offline, master, tt, a.preset || 'hammer', {
            gain: gainVal,
            freq: baseFreq,
            pan,
            duration: Math.min(a.noteDuration ?? 1.8, Math.max(0.15, outP - tt)),
            seed: hashUint(ti + 17),
          }, false);
        }
      }
    }

    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  }
}

export function getAudioTriggerTimes(layer, inP, outP) {
  const a = layer.audio || {};
  if (Array.isArray(a.triggers) && a.triggers.length > 0) {
    return a.triggers.filter((t) => t >= inP && t <= outP);
  }
  const interval = Number(a.intervalSec) || 0;
  if (interval > 0.08) {
    const out = [];
    for (let t = inP; t < outP - 0.02; t += interval) {
      out.push(Number(t.toFixed(4)));
    }
    return out;
  }
  return [inP];
}

function audioBufferToWavBlob(buffer) {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  const sr = buffer.sampleRate;
  const dataBytes = len * numCh * 2;
  const ab = new ArrayBuffer(44 + dataBytes);
  const dv = new DataView(ab);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  dv.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, numCh, true);
  dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * numCh * 2, true);
  dv.setUint16(32, numCh * 2, true);
  dv.setUint16(34, 16, true);
  writeStr(36, 'data');
  dv.setUint32(40, dataBytes, true);

  const chs = [];
  for (let c = 0; c < numCh; c++) chs.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = clamp(chs[c][i], -1, 1);
      dv.setInt16(off, s < 0 ? s * 32768 : s * 32767, true);
      off += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
