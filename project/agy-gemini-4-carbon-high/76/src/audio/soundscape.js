/**
 * Procedural WebAudio Silicon Resonance Soundscape (Zero external audio assets).
 * Lazily initialized strictly on user toggle; silent during headless videoExport.
 */

import { clamp, lerp } from '../core/math.js';

export class SiliconSoundscape {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.shimmerOsc = null;
    this.filter = null;
    this.shimmerGain = null;
    this.enabled = false;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0;
    this.masterGain.connect(ctx.destination);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = 2.2;
    this.filter.connect(this.masterGain);

    // Warm sub-harmonic silicon drone (fifth interval)
    this.droneOscA = ctx.createOscillator();
    this.droneOscA.type = 'sine';
    this.droneOscA.frequency.value = 110;

    this.droneOscB = ctx.createOscillator();
    this.droneOscB.type = 'triangle';
    this.droneOscB.frequency.value = 164.81;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.16;
    this.droneOscA.connect(droneGain);
    this.droneOscB.connect(droneGain);
    droneGain.connect(this.filter);

    // Crystalline upper harmonic shimmer modulated by HBM bandwidth & Tensor Loom
    this.shimmerOsc = ctx.createOscillator();
    this.shimmerOsc.type = 'sine';
    this.shimmerOsc.frequency.value = 440;
    this.shimmerGain = ctx.createGain();
    this.shimmerGain.gain.value = 0.02;
    this.shimmerOsc.connect(this.shimmerGain);
    this.shimmerGain.connect(this.masterGain);

    this.droneOscA.start();
    this.droneOscB.start();
    this.shimmerOsc.start();
  }

  toggle() {
    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.22 : 0.0, now, 0.18);
    if (this.enabled) {
      this.triggerChime(523.25, 0.08);
    }
    return this.enabled;
  }

  update(sceneFrame, state) {
    if (!this.ctx || !this.enabled) return;
    if (state && state.exportMode) {
      this.masterGain.gain.value = 0.0;
      return;
    }

    const now = this.ctx.currentTime;
    // Pitch shifts inversely with spatial scale: deep cathedral 55Hz at datacenter -> crystalline 165Hz inside compute canyon
    const scaleNorm = clamp(Math.log(sceneFrame.camera.orthoSpan / 0.5) / Math.log(120), 0, 1);
    const baseFreq = lerp(165, 55, scaleNorm);
    // Chapter V precision quantization snaps frequency into discrete harmonic steps!
    const quantFreq = sceneFrame.quantizeAmount > 0.35
      ? Math.round(baseFreq / 18) * 18
      : baseFreq;

    this.droneOscA.frequency.setTargetAtTime(quantFreq, now, 0.12);
    this.droneOscB.frequency.setTargetAtTime(quantFreq * 1.498, now, 0.12);

    const cutoff = lerp(240, 1450, clamp(sceneFrame.computeLoad * 0.65 + sceneFrame.loomUnfold * 0.4, 0, 1));
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.1);

    const shimmerAmp = 0.01 + 0.055 * clamp(sceneFrame.hbmFlow * sceneFrame.computeLoad + sceneFrame.loomUnfold * 0.7, 0, 1);
    this.shimmerOsc.frequency.setTargetAtTime(quantFreq * 4.0, now, 0.1);
    this.shimmerGain.gain.setTargetAtTime(shimmerAmp, now, 0.12);
  }

  triggerChime(freq = 659.25, peak = 0.07) {
    if (!this.ctx || !this.enabled) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.28);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    } catch (_) {
      // Ignore audio scheduling edge cases
    }
  }
}
