// Built-in Web Audio Procedural Sound & Music Synthesizer for Audio Layers
// Generates synchronized BGM & Blacksmith Forging SFX (Brush Ember, Molten Swell, Anvil Hammer Strikes, Quench Chime)
// Also provides deterministic visual audio envelope sampling for timeline waveforms, level meters & videoExport.

import { clamp } from '../math/vecMat.js';
import { evaluateProp } from '../core/expression.js';

export const AUDIO_PRESET_LABELS = {
  forge_bgm: '熔炉史诗低音与五声弦乐 (配乐)',
  brush_ember: '炽热笔画书写擦音 (音效)',
  molten_swell: '金属成块热浪轰鸣 (音效)',
  anvil_strike: '重锤锻打铁砧与火星迸裂 (音效)',
  quench_cool: '淬火冷却金属钟鸣余韵 (音效)',
  custom_synth: '自定义 FM/滤波合成器'
};

export class ProceduralSoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.unlocked = false;
    this._lastScheduledTime = -1;
    this._droneNodes = null;
    this._triggeredEventKeys = new Set();
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return true;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  stopAll() {
    this._triggeredEventKeys.clear();
    this._lastScheduledTime = -1;
    if (this._droneNodes) {
      try {
        this._droneNodes.osc1.stop();
        this._droneNodes.osc2.stop();
        this._droneNodes.osc3.stop();
      } catch (_) { /* ignore */ }
      this._droneNodes = null;
    }
  }

  // Called during real-time interactive playback ONLY (never advances/plays during videoExport mode)
  syncPlayback(project, comp, prevTime, curTime, isPlaying, isExporting) {
    if (!isPlaying || isExporting || !this.unlocked || !this.ctx || this.muted) {
      if (!isPlaying || isExporting) this.stopAll();
      return;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Handle loop wrap-around
    if (curTime < prevTime - 0.05) {
      this._triggeredEventKeys.clear();
    }

    const audioLayers = (comp?.layers || []).filter(
      (l) => l.type === 'audio' && l.visible !== false && curTime >= (l.inPoint ?? 0) && curTime <= (l.outPoint ?? comp.duration)
    );

    let hasBgm = false;
    for (const layer of audioLayers) {
      const ad = layer.audioData;
      if (!ad) continue;
      const vol = clamp(evaluateProp(ad.volume, curTime, { project, comp, layer, propKey: 'audio.volume' }) / 100, 0, 1);
      if (vol <= 0.005) continue;

      const basePitch = evaluateProp(ad.pitch, curTime, { project, comp, layer, propKey: 'audio.pitch' }) || 110;
      const tone = evaluateProp(ad.tone, curTime, { project, comp, layer, propKey: 'audio.tone' }) || 1800;
      const decay = evaluateProp(ad.decay, curTime, { project, comp, layer, propKey: 'audio.decay' }) || 0.65;
      const metallic = evaluateProp(ad.metallic, curTime, { project, comp, layer, propKey: 'audio.metallic' }) ?? 0.75;

      if (ad.preset === 'forge_bgm') {
        hasBgm = true;
        this._updateBgmDrone(curTime, vol, basePitch, tone);
      }

      // Trigger discrete events crossed in (prevTime, curTime]
      for (let i = 0; i < (ad.events || []).length; i++) {
        const ev = ad.events[i];
        const evKey = `${layer.id}_${i}`;
        if (ev.time >= prevTime - 0.01 && ev.time <= curTime + 0.015 && !this._triggeredEventKeys.has(evKey)) {
          this._triggeredEventKeys.add(evKey);
          this._triggerSynthVoice(ad.preset, {
            volume: vol * (ev.velocity ?? 1.0),
            pitch: basePitch * (ev.pitchMult ?? 1.0),
            tone,
            decay: ev.duration || decay,
            metallic
          });
        }
      }
    }

    if (!hasBgm && this._droneNodes) {
      this.stopAll();
    }
    this._lastScheduledTime = curTime;
  }

  _updateBgmDrone(compTime, vol, basePitch, cutoff) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (!this._droneNodes) {
      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 1.6;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      const osc3 = this.ctx.createOscillator();
      osc3.type = 'sine';

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      this._droneNodes = { osc1, osc2, osc3, filter, gain };
    }

    // Dramatic musical arc matching the 4 stages of 15s 「锻字」!
    // Stage 1 (0..3.6): quiet mysterious D2 fifth; Stage 2 (3.6..6.8): rising tension;
    // Stage 3 (6.8..11.2): intense climax power chord; Stage 4 (11.2..15): resolving warm chord fading to calm
    const tension = compTime < 3.6
      ? 0.35 + (compTime / 3.6) * 0.25
      : compTime < 6.8
        ? 0.6 + ((compTime - 3.6) / 3.2) * 0.35
        : compTime < 11.2
          ? 1.0
          : Math.max(0.0, 1.0 - (compTime - 11.2) / 3.5);

    const root = Math.max(36, basePitch);
    this._droneNodes.osc1.frequency.setTargetAtTime(root, now, 0.08);
    this._droneNodes.osc2.frequency.setTargetAtTime(root * 1.498, now, 0.08); // Perfect 5th
    this._droneNodes.osc3.frequency.setTargetAtTime(compTime > 11.2 ? root * 2.0 : root * 0.5, now, 0.12);
    this._droneNodes.filter.frequency.setTargetAtTime(220 + cutoff * tension * 0.85, now, 0.08);
    this._droneNodes.gain.gain.setTargetAtTime(vol * 0.18 * tension, now, 0.08);
  }

  _triggerSynthVoice(preset, params) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const vol = clamp(params.volume ?? 0.7, 0, 1.5);
    const pitch = clamp(params.pitch ?? 220, 24, 4000);
    const decay = clamp(params.decay ?? 0.6, 0.05, 4.0);
    const metallic = clamp(params.metallic ?? 0.75, 0, 1);

    if (preset === 'anvil_strike') {
      // 1. Heavy metallic FM anvil clang (inharmonic partials 1 : 2.76 : 5.41)
      const ratios = [1.0, 2.76, 5.41, 8.13];
      ratios.forEach((r, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(pitch * r * (1 + metallic * 0.15), now);
        osc.frequency.exponentialRampToValueAtTime(pitch * r * 0.985, now + decay);
        const amp = (vol * 0.34) / (idx + 1);
        g.gain.setValueAtTime(amp, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + decay * (idx === 0 ? 1.15 : 0.65));
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + decay * 1.2 + 0.05);
      });

      // 2. Sub-bass chest thud (140Hz -> 38Hz pitch drop)
      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(148, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.24);
      subG.gain.setValueAtTime(vol * 0.62, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      sub.connect(subG);
      subG.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.35);

      // 3. High-frequency spark sizzle burst
      this._triggerNoiseBurst(now, vol * 0.24, 0.38, 3200, 'bandpass');
      return;
    }

    if (preset === 'brush_ember') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch * 2.0, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 2.5, now + decay * 0.7);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.16, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + decay + 0.04);
      this._triggerNoiseBurst(now, vol * 0.1, decay * 0.7, 2400, 'bandpass');
      return;
    }

    if (preset === 'molten_swell') {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch * 0.5, now);
      osc.frequency.exponentialRampToValueAtTime(pitch, now + decay * 0.8);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(180, now);
      filt.frequency.exponentialRampToValueAtTime(params.tone || 1600, now + decay * 0.75);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.28, now + decay * 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, now + decay * 1.3);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + decay * 1.35);
      return;
    }

    if (preset === 'quench_cool') {
      // Steam hiss + pure crystalline forged steel chime
      this._triggerNoiseBurst(now, vol * 0.18, 0.9, 1800, 'highpass');
      [1.0, 1.5, 2.0, 3.01].forEach((r, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch * 2 * r, now);
        g.gain.setValueAtTime((vol * 0.18) / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + decay * 1.8);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + decay * 1.85);
      });
      return;
    }

    // Custom FM/Filtered Synth
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    g.gain.setValueAtTime(vol * 0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + decay);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + decay + 0.03);
  }

  _triggerNoiseBurst(now, amp, duration, centerFreq, filterType = 'bandpass') {
    if (!this.ctx || !this.masterGain) return;
    const len = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 3.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = centerFreq;
    filt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }
}

// Deterministic visual audio meter & timeline waveform envelope sampler (works offline & during videoExport!)
export function evaluateCompAudioLevelAt(project, comp, time) {
  if (!comp) return { left: 0, right: 0, accent: 0 };
  let totalL = 0;
  let totalR = 0;
  let accent = 0;

  for (const layer of comp.layers || []) {
    if (layer.type !== 'audio' || layer.visible === false) continue;
    if (time < (layer.inPoint ?? 0) || time > (layer.outPoint ?? comp.duration)) continue;
    const ad = layer.audioData;
    if (!ad) continue;
    const vol = clamp(
      evaluateProp(ad.volume, time, { project, comp, layer, propKey: 'audio.volume' }) / 100,
      0,
      1
    );
    if (vol <= 0.001) continue;

    if (ad.preset === 'forge_bgm') {
      const env = time < 3.6
        ? 0.25 + (time / 3.6) * 0.2
        : time < 6.8
          ? 0.45 + ((time - 3.6) / 3.2) * 0.25
          : time < 11.2
            ? 0.72
            : Math.max(0, 0.72 * (1 - (time - 11.2) / 3.5));
      const pulse = 0.85 + 0.15 * Math.sin(time * 8.4);
      totalL += vol * env * pulse * 0.45;
      totalR += vol * env * (0.85 + 0.15 * Math.cos(time * 8.1)) * 0.45;
    }

    const decay = evaluateProp(ad.decay, time, { project, comp, layer, propKey: 'audio.decay' }) || 0.65;
    for (const ev of ad.events || []) {
      const dt = time - ev.time;
      const dur = ev.duration || decay;
      if (dt >= 0 && dt <= dur * 1.8) {
        const hitEnv = Math.exp(-dt / Math.max(0.05, dur * 0.38)) * (ev.velocity ?? 1.0) * vol;
        totalL += hitEnv * 0.75;
        totalR += hitEnv * 0.72;
        if (hitEnv > accent) accent = hitEnv;
      }
    }
  }

  return {
    left: clamp(totalL, 0, 1),
    right: clamp(totalR, 0, 1),
    accent: clamp(accent, 0, 1)
  };
}
