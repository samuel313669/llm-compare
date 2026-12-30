/**
 * PolyDrive City — Zero-Asset Procedural Web Audio Synthesizer
 *
 * Exports:
 *   createAudio() => {
 *     unlock, update, playCoin, playCone, playCollision,
 *     playDriftBank, playClick, setMuted, toggleMute, isMuted
 *   }
 */

import { clamp } from './config.js';

const _AUD_NOISE_SECONDS = 2.0;

function _audCreateNoiseBuffer(ctx) {
  const sampleRate = ctx.sampleRate || 44100;
  const frameCount = Math.max(1024, Math.floor(sampleRate * _AUD_NOISE_SECONDS));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic-feeling crisp white noise without needing external assets
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function _audGearRpmNorm(speedKmh, gear) {
  if (gear === 'R') return clamp(speedKmh / 50, 0, 1);
  if (gear === '1') return clamp(speedKmh / 34, 0, 1);
  if (gear === '2') return clamp((speedKmh - 24) / 42, 0.15, 1);
  if (gear === '3') return clamp((speedKmh - 54) / 44, 0.2, 1);
  if (gear === '4') return clamp((speedKmh - 86) / 44, 0.25, 1);
  if (gear === '5') return clamp((speedKmh - 116) / 42, 0.3, 1);
  return 0;
}

function _audSafeDisconnect(nodes) {
  for (let i = 0; i < nodes.length; i++) {
    try {
      nodes[i].disconnect();
    } catch (_) {
      // Ignore already disconnected nodes
    }
  }
}

export function createAudio() {
  let ctx = null;
  let initialized = false;
  let unavailable = false;
  let muted = false;

  let masterGain = null;
  let sfxGain = null;
  let noiseBuffer = null;

  // Continuous sports-car engine synth nodes
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineOsc2Gain = null;
  let engineFilter = null;
  let engineGain = null;

  // Continuous filtered white-noise tire drift screech nodes
  let screechSource = null;
  let screechFilter = null;
  let screechGain = null;

  // Smoothed vehicle telemetry state
  let prevSpeedKmh = 0;
  let smoothThrottle = 0;

  function _initGraph() {
    if (initialized || unavailable) return initialized;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        unavailable = true;
        return false;
      }

      ctx = new AudioCtx();
      const now = ctx.currentTime;

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : 1, now);
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(0.85, now);
      sfxGain.connect(masterGain);

      noiseBuffer = _audCreateNoiseBuffer(ctx);

      // --- 1. Continuous Subtle Sports-Car Engine Synth ---
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.setValueAtTime(240, now);
      engineFilter.Q.setValueAtTime(2.3, now);

      engineGain = ctx.createGain();
      engineGain.gain.setValueAtTime(0.036, now);

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.setValueAtTime(56, now);
      engineOsc1.detune.setValueAtTime(-4, now);

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.setValueAtTime(84, now);
      engineOsc2.detune.setValueAtTime(6, now);

      engineOsc2Gain = ctx.createGain();
      engineOsc2Gain.gain.setValueAtTime(0.65, now);

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineOsc2Gain);
      engineOsc2Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineOsc1.start(now);
      engineOsc2.start(now);

      // --- 2. Continuous Filtered White-Noise Tire Drift Screech ---
      screechSource = ctx.createBufferSource();
      screechSource.buffer = noiseBuffer;
      screechSource.loop = true;

      screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.setValueAtTime(1150, now);
      screechFilter.Q.setValueAtTime(4.4, now);

      screechGain = ctx.createGain();
      screechGain.gain.setValueAtTime(0, now);

      screechSource.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(masterGain);

      screechSource.start(now);

      initialized = true;
      return true;
    } catch (_) {
      unavailable = true;
      ctx = null;
      initialized = false;
      return false;
    }
  }

  function unlock() {
    if (unavailable) return false;
    try {
      if (!initialized) {
        if (!_initGraph()) return false;
      }
      if (ctx && ctx.state === 'suspended') {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
      return Boolean(ctx);
    } catch (_) {
      return false;
    }
  }

  function _canPlayOneShot() {
    if (muted || !initialized || !ctx || !sfxGain) return false;
    return ctx.state === 'running';
  }

  function update(dt, carState) {
    if (!initialized || !ctx || !carState) return;
    try {
      const safeDt = Number.isFinite(dt) ? clamp(dt, 0.001, 0.1) : 0.016;
      const now = ctx.currentTime;

      const speedKmh = Number.isFinite(carState.speedKmh) ? Math.abs(carState.speedKmh) : 0;
      const speedNorm = clamp(speedKmh / 155, 0, 1);
      const isDrifting = Boolean(carState.isDrifting);
      const driftIntensity = isDrifting
        ? clamp(Number.isFinite(carState.driftIntensity) ? carState.driftIntensity : 0.5, 0, 1)
        : 0;
      const gear = typeof carState.gear === 'string' ? carState.gear : 'N';
      const gearRpm = _audGearRpmNorm(speedKmh, gear);

      // Estimate throttle load smoothly from acceleration + chassis nose lift
      const accelKmhPerSec = (speedKmh - prevSpeedKmh) / safeDt;
      prevSpeedKmh = speedKmh;
      const pitchLift = Number.isFinite(carState.pitch) && carState.pitch > 0.006 ? carState.pitch * 6.5 : 0;
      const rawThrottle = clamp(accelKmhPerSec / 36 + pitchLift, 0, 1);
      const blend = 1 - Math.exp(-8.5 * safeDt);
      smoothThrottle += (rawThrottle - smoothThrottle) * blend;

      // Update continuous engine synth frequency, harmonic & filter cutoff
      const baseFreq =
        56 +
        speedNorm * 108 +
        gearRpm * 26 +
        smoothThrottle * 16 +
        (isDrifting ? 12 : 0);
      const cutoffFreq =
        240 +
        speedNorm * 920 +
        gearRpm * 210 +
        smoothThrottle * 360 +
        (isDrifting ? 180 : 0);
      const targetEngineGain = clamp(
        0.036 + speedNorm * 0.036 + smoothThrottle * 0.014 + driftIntensity * 0.008,
        0.03,
        0.095
      );

      engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
      engineOsc2.frequency.setTargetAtTime(baseFreq * 1.505, now, 0.05);
      engineFilter.frequency.setTargetAtTime(clamp(cutoffFreq, 180, 2600), now, 0.055);
      engineGain.gain.setTargetAtTime(targetEngineGain, now, 0.06);

      // Update continuous tire drift screech
      const targetScreechGain = isDrifting ? driftIntensity * 0.08 : 0;
      const targetScreechFreq = 1080 + driftIntensity * 220 + speedNorm * 120;
      screechFilter.frequency.setTargetAtTime(targetScreechFreq, now, 0.05);
      screechGain.gain.setTargetAtTime(targetScreechGain, now, isDrifting ? 0.045 : 0.075);
    } catch (_) {
      // Never propagate audio errors to the game loop
    }
  }

  // -------------------- One-Shot Arcade Sound Effects --------------------

  function playCoin() {
    if (!_canPlayOneShot()) return;
    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 880, start: now, dur: 0.14, peak: 0.11 },
        { freq: 1320, start: now + 0.065, dur: 0.24, peak: 0.12 },
      ];

      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const osc = ctx.createOscillator();
        const shimmer = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, n.start);

        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(n.freq * 2, n.start);

        const shimmerGain = ctx.createGain();
        shimmerGain.gain.setValueAtTime(0.28, n.start);

        g.gain.setValueAtTime(0.0001, n.start);
        g.gain.linearRampToValueAtTime(n.peak, n.start + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, n.start + n.dur);

        osc.connect(g);
        shimmer.connect(shimmerGain);
        shimmerGain.connect(g);
        g.connect(sfxGain);

        osc.start(n.start);
        shimmer.start(n.start);
        const stopAt = n.start + n.dur + 0.02;
        osc.stop(stopAt);
        shimmer.stop(stopAt);
        osc.onended = () => _audSafeDisconnect([osc, shimmer, shimmerGain, g]);
      }
    } catch (_) {}
  }

  function playCone(intensity = 0.6) {
    if (!_canPlayOneShot()) return;
    try {
      const now = ctx.currentTime;
      const level = clamp(Number.isFinite(intensity) ? intensity : 0.6, 0.2, 1.0);

      // Playful hollow plastic bonk (280 Hz -> 110 Hz)
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280 + level * 45, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11 * level, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
      osc.onended = () => _audSafeDisconnect([osc, g]);

      // Quick hollow plastic pop harmonic
      const pop = ctx.createOscillator();
      const popG = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(520, now);
      pop.frequency.exponentialRampToValueAtTime(190, now + 0.045);

      popG.gain.setValueAtTime(0.0001, now);
      popG.gain.linearRampToValueAtTime(0.055 * level, now + 0.004);
      popG.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      pop.connect(popG);
      popG.connect(sfxGain);
      pop.start(now);
      pop.stop(now + 0.06);
      pop.onended = () => _audSafeDisconnect([pop, popG]);
    } catch (_) {}
  }

  function playCollision(intensity = 0.6) {
    if (!_canPlayOneShot()) return;
    try {
      const now = ctx.currentTime;
      const level = clamp(Number.isFinite(intensity) ? intensity : 0.6, 0.2, 1.0);

      // Punchy bass impact thud
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(135 + level * 30, now);
      thudOsc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(0.16 * level, now + 0.008);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      thudOsc.connect(thudGain);
      thudGain.connect(sfxGain);
      thudOsc.start(now);
      thudOsc.stop(now + 0.22);
      thudOsc.onended = () => _audSafeDisconnect([thudOsc, thudGain]);

      // Brief filtered crunch noise burst
      if (noiseBuffer) {
        const crunch = ctx.createBufferSource();
        crunch.buffer = noiseBuffer;
        const crunchFilter = ctx.createBiquadFilter();
        crunchFilter.type = 'lowpass';
        crunchFilter.frequency.setValueAtTime(980 + level * 420, now);
        crunchFilter.frequency.exponentialRampToValueAtTime(210, now + 0.16);

        const crunchGain = ctx.createGain();
        crunchGain.gain.setValueAtTime(0.0001, now);
        crunchGain.gain.linearRampToValueAtTime(0.11 * level, now + 0.006);
        crunchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

        crunch.connect(crunchFilter);
        crunchFilter.connect(crunchGain);
        crunchGain.connect(sfxGain);

        const offset = Math.random() * 0.8;
        crunch.start(now, offset, 0.19);
        crunch.onended = () => _audSafeDisconnect([crunch, crunchFilter, crunchGain]);
      }
    } catch (_) {}
  }

  function playDriftBank(points = 100) {
    if (!_canPlayOneShot()) return;
    try {
      const now = ctx.currentTime;
      const pts = Number.isFinite(points) ? points : 100;
      // Uplifting 3-note neon synth chord arpeggio (plus sparkling octave for big combos!)
      const freqs = pts >= 450 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.connect(sfxGain);

      let lastOsc = null;
      const cleanupNodes = [filter];

      for (let i = 0; i < freqs.length; i++) {
        const start = now + i * 0.062;
        const dur = 0.28 + i * 0.03;

        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const noteGain = ctx.createGain();

        oscA.type = 'triangle';
        oscA.frequency.setValueAtTime(freqs[i], start);
        oscA.detune.setValueAtTime(-5, start);

        oscB.type = 'sine';
        oscB.frequency.setValueAtTime(freqs[i] * 2, start);
        oscB.detune.setValueAtTime(5, start);

        const oscBGain = ctx.createGain();
        oscBGain.gain.setValueAtTime(0.22, start);

        noteGain.gain.setValueAtTime(0.0001, start);
        noteGain.gain.linearRampToValueAtTime(0.085, start + 0.012);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        oscA.connect(noteGain);
        oscB.connect(oscBGain);
        oscBGain.connect(noteGain);
        noteGain.connect(filter);

        oscA.start(start);
        oscB.start(start);
        const stopAt = start + dur + 0.02;
        oscA.stop(stopAt);
        oscB.stop(stopAt);

        cleanupNodes.push(oscA, oscB, oscBGain, noteGain);
        lastOsc = oscA;
      }

      if (lastOsc) {
        lastOsc.onended = () => _audSafeDisconnect(cleanupNodes);
      }
    } catch (_) {}
  }

  function playClick() {
    if (muted) return;
    if (!initialized) {
      unlock();
    }
    if (!_canPlayOneShot()) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.038);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.055);
      osc.onended = () => _audSafeDisconnect([osc, g]);
    } catch (_) {}
  }

  // -------------------- Mute Controls --------------------

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (initialized && ctx && masterGain) {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
      } catch (_) {}
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    update,
    playCoin,
    playCone,
    playCollision,
    playDriftBank,
    playClick,
    setMuted,
    toggleMute,
    isMuted,
  };
}
