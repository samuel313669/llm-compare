const AUDIO_MASTER_GAIN = 0.65;
const AUDIO_SMOOTH_TAU = 0.06;
const AUDIO_MUTE_RAMP_S = 0.04;
const AUDIO_CLACK_STEP_M = 0.95;
const AUDIO_MAX_CLACKS_PER_FRAME = 3;
const AUDIO_LOOP_DURATION_S = 3.0;

function audioClamp(value, minVal, maxVal) {
  return Math.max(minVal, Math.min(maxVal, value));
}

function audioCreateNoiseRng(seed) {
  let state = seed >>> 0;
  return function audioNextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a seamless looping mono noise AudioBuffer with cosine crossfade at loop boundaries.
 * `mode`: 'rumble' (blended brown + pink noise) or 'wind' (blended pink + white noise).
 */
function audioCreateSeamlessNoiseBuffer(ctx, durationSec, mode, seed) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(sampleRate * durationSec));
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(length * 0.2));
  const warmupSamples = 512;
  const totalGen = length + fadeSamples + warmupSamples;
  const raw = new Float32Array(length + fadeSamples);

  const rand = audioCreateNoiseRng(seed);

  // Paul Kellet pink filter state & leaky brown integrator state
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let brown = 0;

  for (let i = 0; i < totalGen; i++) {
    const white = rand() * 2.0 - 1.0;

    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;

    brown = (brown + 0.035 * white) * 0.985;

    let sample;
    if (mode === 'rumble') {
      sample = brown * 1.9 + pink * 0.55;
    } else {
      sample = pink * 0.72 + white * 0.28;
    }

    if (i >= warmupSamples) {
      raw[i - warmupSamples] = sample;
    }
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);

  // Copy core samples and equal-power crossfade tail into head for a seamless loop
  for (let i = 0; i < length; i++) {
    out[i] = raw[i];
  }
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const fadeIn = Math.sin(t * Math.PI * 0.5);
    const fadeOut = Math.cos(t * Math.PI * 0.5);
    out[i] = raw[i] * fadeIn + raw[length + i] * fadeOut;
  }

  // Remove DC offset and normalize peak amplitude cleanly
  let sum = 0;
  for (let i = 0; i < length; i++) sum += out[i];
  const mean = sum / length;

  let peak = 1e-5;
  for (let i = 0; i < length; i++) {
    out[i] -= mean;
    const absVal = Math.abs(out[i]);
    if (absVal > peak) peak = absVal;
  }
  const scale = 0.85 / peak;
  for (let i = 0; i < length; i++) {
    out[i] *= scale;
  }

  return buffer;
}

/**
 * Precomputes a crisp white-noise transient buffer reused for anti-rollback chain clacks.
 */
function audioCreateClackBurstBuffer(ctx, durationSec = 0.05) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(256, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const rand = audioCreateNoiseRng(0x51c7a93d);

  for (let i = 0; i < length; i++) {
    data[i] = (rand() * 2.0 - 1.0) * 0.95;
  }
  return buffer;
}

/**
 * Pure Web Audio API procedural sound engine for the 3D roller coaster simulator.
 * Synthesizes steel track rumble, high-speed aerodynamic wind rush, neon tunnel shimmer,
 * and distance-synchronized anti-rollback chain-lift pawl clacks with zero external assets.
 */
export class CoasterAudio {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.muted = false;
    this.masterGain = null;

    this.clackCount = 0;
    this._lastClackDist = 0;
    this._wasOnLift = false;

    this.currentSpeedFactor = 0;
    this.currentWindGain = 0;
    this.currentRumbleGain = 0;

    // Internal Web Audio nodes (created lazily on unlock)
    this._rumbleGain = null;
    this._rumbleFilter = null;
    this._rumbleOsc = null;
    this._rumbleOscGain = null;
    this._rumbleNoiseSrc = null;

    this._windGain = null;
    this._windFilter = null;
    this._windNoiseSrc = null;

    this._tunnelGain = null;
    this._tunnelFilter = null;
    this._tunnelOscA = null;
    this._tunnelOscB = null;
    this._tunnelOscAGain = null;
    this._tunnelOscBGain = null;

    this._clackNoiseBuffer = null;
  }

  /**
   * Idempotently initializes the Web Audio synthesis graph and resumes suspended contexts.
   * Safe to invoke before or after user gestures, including in headless or restricted runtimes.
   */
  unlock() {
    if (!this.initialized) {
      try {
        const AudioCtx =
          typeof window !== 'undefined'
            ? window.AudioContext || window.webkitAudioContext
            : typeof globalThis !== 'undefined'
              ? globalThis.AudioContext || globalThis.webkitAudioContext
              : null;

        if (!AudioCtx) {
          return false;
        }

        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this.muted ? 0.0 : AUDIO_MASTER_GAIN, now);
        masterGain.connect(ctx.destination);

        // 1. Track Steel Rumble Layer:
        //    3s seamless brown/pink noise -> resonant lowpass (85-240 Hz)
        //    + subtle low-frequency triangle oscillator (38-82 Hz) -> rumbleGain -> masterGain
        const rumbleGain = ctx.createGain();
        rumbleGain.gain.setValueAtTime(0.025, now);
        rumbleGain.connect(masterGain);

        const rumbleFilter = ctx.createBiquadFilter();
        rumbleFilter.type = 'lowpass';
        rumbleFilter.frequency.setValueAtTime(95, now);
        rumbleFilter.Q.setValueAtTime(1.8, now);
        rumbleFilter.connect(rumbleGain);

        const rumbleNoiseBuf = audioCreateSeamlessNoiseBuffer(
          ctx,
          AUDIO_LOOP_DURATION_S,
          'rumble',
          0x1a2b3c4d
        );
        const rumbleNoiseSrc = ctx.createBufferSource();
        rumbleNoiseSrc.buffer = rumbleNoiseBuf;
        rumbleNoiseSrc.loop = true;
        rumbleNoiseSrc.connect(rumbleFilter);

        const rumbleOsc = ctx.createOscillator();
        rumbleOsc.type = 'triangle';
        rumbleOsc.frequency.setValueAtTime(42, now);
        const rumbleOscGain = ctx.createGain();
        rumbleOscGain.gain.setValueAtTime(0.22, now);
        rumbleOsc.connect(rumbleOscGain);
        rumbleOscGain.connect(rumbleGain);

        // 2. High-Speed Wind Rush Layer:
        //    3s seamless filtered white/pink noise -> bandpass (380-2200 Hz, Q = 0.9) -> windGain -> masterGain
        const windGain = ctx.createGain();
        windGain.gain.setValueAtTime(0.0, now);
        windGain.connect(masterGain);

        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.setValueAtTime(420, now);
        windFilter.Q.setValueAtTime(0.9, now);
        windFilter.connect(windGain);

        const windNoiseBuf = audioCreateSeamlessNoiseBuffer(
          ctx,
          AUDIO_LOOP_DURATION_S,
          'wind',
          0x9e3779b9
        );
        const windNoiseSrc = ctx.createBufferSource();
        windNoiseSrc.buffer = windNoiseBuf;
        windNoiseSrc.loop = true;
        windNoiseSrc.connect(windFilter);

        // 3. Neon Tunnel Shimmer Layer:
        //    Dual-detuned sine/triangle ethereal whoosh pad (220 Hz & 330 Hz) -> bandpass -> tunnelGain -> masterGain
        const tunnelGain = ctx.createGain();
        tunnelGain.gain.setValueAtTime(0.0, now);
        tunnelGain.connect(masterGain);

        const tunnelFilter = ctx.createBiquadFilter();
        tunnelFilter.type = 'bandpass';
        tunnelFilter.frequency.setValueAtTime(640, now);
        tunnelFilter.Q.setValueAtTime(1.2, now);
        tunnelFilter.connect(tunnelGain);

        const tunnelOscA = ctx.createOscillator();
        tunnelOscA.type = 'sine';
        tunnelOscA.frequency.setValueAtTime(220, now);
        tunnelOscA.detune.setValueAtTime(-4, now);
        const tunnelOscAGain = ctx.createGain();
        tunnelOscAGain.gain.setValueAtTime(0.55, now);
        tunnelOscA.connect(tunnelOscAGain);
        tunnelOscAGain.connect(tunnelFilter);

        const tunnelOscB = ctx.createOscillator();
        tunnelOscB.type = 'triangle';
        tunnelOscB.frequency.setValueAtTime(330, now);
        tunnelOscB.detune.setValueAtTime(5, now);
        const tunnelOscBGain = ctx.createGain();
        tunnelOscBGain.gain.setValueAtTime(0.38, now);
        tunnelOscB.connect(tunnelOscBGain);
        tunnelOscBGain.connect(tunnelFilter);

        // Precompute reusable noise burst for chain lift clacks
        const clackNoiseBuffer = audioCreateClackBurstBuffer(ctx, 0.05);

        // Start continuous procedural sources
        rumbleNoiseSrc.start(now);
        rumbleOsc.start(now);
        windNoiseSrc.start(now);
        tunnelOscA.start(now);
        tunnelOscB.start(now);

        this.ctx = ctx;
        this.masterGain = masterGain;
        this._rumbleGain = rumbleGain;
        this._rumbleFilter = rumbleFilter;
        this._rumbleOsc = rumbleOsc;
        this._rumbleOscGain = rumbleOscGain;
        this._rumbleNoiseSrc = rumbleNoiseSrc;

        this._windGain = windGain;
        this._windFilter = windFilter;
        this._windNoiseSrc = windNoiseSrc;

        this._tunnelGain = tunnelGain;
        this._tunnelFilter = tunnelFilter;
        this._tunnelOscA = tunnelOscA;
        this._tunnelOscB = tunnelOscB;
        this._tunnelOscAGain = tunnelOscAGain;
        this._tunnelOscBGain = tunnelOscBGain;

        this._clackNoiseBuffer = clackNoiseBuffer;
        this.initialized = true;
      } catch (_err) {
        this.initialized = false;
        return false;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        const resumePromise = this.ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(() => {});
        }
      } catch (_err) {
        // Ignore autoplay restriction errors cleanly
      }
    }

    return this.initialized;
  }

  /**
   * Triggers one anti-rollback chain-lift pawl metallic click ("咔哒").
   * Always increments `this.clackCount` so cadence stays testable even when muted or suspended.
   */
  _triggerChainClack() {
    this.clackCount += 1;

    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') {
      return;
    }

    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const pitchJitter = 0.97 + Math.random() * 0.06;

      // 1. Short 32ms high-pass filtered noise transient (1800 Hz)
      if (this._clackNoiseBuffer) {
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this._clackNoiseBuffer;

        const hpFilter = ctx.createBiquadFilter();
        hpFilter.type = 'highpass';
        hpFilter.frequency.setValueAtTime(1800 * pitchJitter, now);
        hpFilter.Q.setValueAtTime(1.4, now);

        const noiseEnv = ctx.createGain();
        noiseEnv.gain.setValueAtTime(0.001, now);
        noiseEnv.gain.linearRampToValueAtTime(0.24, now + 0.002);
        noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

        noiseSrc.connect(hpFilter);
        hpFilter.connect(noiseEnv);
        noiseEnv.connect(this.masterGain);

        noiseSrc.onended = () => {
          try {
            noiseSrc.disconnect();
            hpFilter.disconnect();
            noiseEnv.disconnect();
          } catch (_e) {
            // Ignore cleanup errors
          }
        };
        noiseSrc.start(now);
        noiseSrc.stop(now + 0.036);
      }

      // 2. Damped metallic ping oscillator (1380 Hz -> 920 Hz over 45ms)
      const pingOsc = ctx.createOscillator();
      pingOsc.type = 'triangle';
      pingOsc.frequency.setValueAtTime(1380 * pitchJitter, now);
      pingOsc.frequency.exponentialRampToValueAtTime(920 * pitchJitter, now + 0.045);

      const pingEnv = ctx.createGain();
      pingEnv.gain.setValueAtTime(0.001, now);
      pingEnv.gain.linearRampToValueAtTime(0.18, now + 0.002);
      pingEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      pingOsc.connect(pingEnv);
      pingEnv.connect(this.masterGain);

      pingOsc.onended = () => {
        try {
          pingOsc.disconnect();
          pingEnv.disconnect();
        } catch (_e) {
          // Ignore cleanup errors
        }
      };
      pingOsc.start(now);
      pingOsc.stop(now + 0.05);

      // 3. Subtle low body thud oscillator (210 Hz -> 110 Hz over 38ms)
      const thudOsc = ctx.createOscillator();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(210 * pitchJitter, now);
      thudOsc.frequency.exponentialRampToValueAtTime(110 * pitchJitter, now + 0.038);

      const thudEnv = ctx.createGain();
      thudEnv.gain.setValueAtTime(0.001, now);
      thudEnv.gain.linearRampToValueAtTime(0.16, now + 0.002);
      thudEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

      thudOsc.connect(thudEnv);
      thudEnv.connect(this.masterGain);

      thudOsc.onended = () => {
        try {
          thudOsc.disconnect();
          thudEnv.disconnect();
        } catch (_e) {
          // Ignore cleanup errors
        }
      };
      thudOsc.start(now);
      thudOsc.stop(now + 0.044);
    } catch (_err) {
      // Never allow transient audio errors to interrupt the simulation loop
    }
  }

  /**
   * Synchronizes continuous synth parameters and chain-lift pawl clicks with live coaster physics.
   */
  update(physics, dt = 0.016) {
    if (!physics || typeof physics.getTelemetry !== 'function') {
      return;
    }

    const tel = physics.getTelemetry();
    const chainDist = Number.isFinite(physics.chainDistanceAccum)
      ? physics.chainDistanceAccum
      : 0;
    const speedKmh = Number.isFinite(tel.speedKmh) ? tel.speedKmh : 0;
    const gNormal = Number.isFinite(tel.gNormal) ? tel.gNormal : 1.0;

    const speedNorm = audioClamp((speedKmh - 12) / 110, 0, 1);

    // Chain lift pawl cadence: 1 clack per 0.95m of chain travel (max 3 per frame)
    if (tel.isOnChainLift) {
      if (!this._wasOnLift) {
        this._lastClackDist = chainDist;
      } else {
        let deltaDist = chainDist - this._lastClackDist;
        if (deltaDist < 0) {
          this._lastClackDist = chainDist;
          deltaDist = 0;
        }
        if (deltaDist >= AUDIO_CLACK_STEP_M) {
          const totalTicks = Math.floor(deltaDist / AUDIO_CLACK_STEP_M);
          const triggerCount = Math.min(AUDIO_MAX_CLACKS_PER_FRAME, totalTicks);
          for (let i = 0; i < triggerCount; i++) {
            this._triggerChainClack();
          }
          this._lastClackDist += totalTicks * AUDIO_CLACK_STEP_M;
        }
      }
    }
    this._wasOnLift = Boolean(tel.isOnChainLift);

    // Target continuous gains driven by speed, G-force load, and track section
    const gLoad = Math.min(4.5, Math.abs(gNormal));
    const rumbleTarget =
      tel.sectionId === 'station'
        ? 0.025
        : 0.04 + 0.34 * speedNorm * speedNorm * (0.7 + 0.22 * gLoad);

    const windTarget = Math.max(0, Math.pow(Math.max(0, (speedKmh - 28) / 95), 1.6)) * 0.32;

    const tunnelTarget =
      tel.sectionId === 'neon_tunnel' ? 0.14 * (0.4 + 0.6 * speedNorm) : 0.0;

    this.currentSpeedFactor = speedNorm;
    this.currentWindGain = windTarget;
    this.currentRumbleGain = rumbleTarget;

    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const now = this.ctx.currentTime;
    const tau = Number.isFinite(dt) && dt > 0 ? AUDIO_SMOOTH_TAU : AUDIO_SMOOTH_TAU;

    // Steel rumble frequency & resonance swell with speed and high-G valley load
    const gStress = audioClamp((Math.abs(gNormal) - 1.0) / 3.0, 0, 1);
    const rumbleCutoff = audioClamp(85 + 115 * speedNorm + 40 * gStress, 85, 240);
    const rumbleQ = 1.6 + 1.4 * speedNorm;
    const rumbleOscFreq = 38 + 44 * speedNorm;

    // Wind bandpass rises from 380 Hz to 2200 Hz with speed
    const windFreq = 380 + 1820 * Math.pow(speedNorm, 1.15);

    // Neon tunnel ethereal filter & subtle Doppler shift
    const tunnelFreq = 520 + 680 * speedNorm;
    const tunnelPitchScale = 0.96 + 0.1 * speedNorm;

    this._rumbleGain.gain.setTargetAtTime(rumbleTarget, now, tau);
    this._rumbleFilter.frequency.setTargetAtTime(rumbleCutoff, now, tau);
    this._rumbleFilter.Q.setTargetAtTime(rumbleQ, now, tau);
    this._rumbleOsc.frequency.setTargetAtTime(rumbleOscFreq, now, tau);

    this._windGain.gain.setTargetAtTime(windTarget, now, tau);
    this._windFilter.frequency.setTargetAtTime(windFreq, now, tau);

    this._tunnelGain.gain.setTargetAtTime(tunnelTarget, now, tau);
    this._tunnelFilter.frequency.setTargetAtTime(tunnelFreq, now, tau);
    this._tunnelOscA.frequency.setTargetAtTime(220 * tunnelPitchScale, now, tau);
    this._tunnelOscB.frequency.setTargetAtTime(330 * tunnelPitchScale, now, tau);
  }

  /**
   * Smoothly mutes or unmutes the master output bus over 0.04s without pops or clicks.
   */
  setMuted(muted) {
    this.muted = Boolean(muted);

    if (this.initialized && this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        const targetGain = this.muted ? 0.0 : AUDIO_MASTER_GAIN;
        const gainParam = this.masterGain.gain;

        if (typeof gainParam.cancelScheduledValues === 'function') {
          gainParam.cancelScheduledValues(now);
        }
        if (typeof gainParam.setValueAtTime === 'function') {
          gainParam.setValueAtTime(gainParam.value, now);
        }
        if (typeof gainParam.linearRampToValueAtTime === 'function') {
          gainParam.linearRampToValueAtTime(targetGain, now + AUDIO_MUTE_RAMP_S);
        } else {
          gainParam.setTargetAtTime(targetGain, now, AUDIO_MUTE_RAMP_S * 0.35);
        }
      } catch (_err) {
        // Ignore ramp errors on closed/mocked contexts
      }
    }

    return this.muted;
  }

  /**
   * Toggles mute state; automatically calls `unlock()` when unmuting.
   */
  toggleMute() {
    const nextMuted = !this.muted;
    if (!nextMuted) {
      this.unlock();
    }
    return this.setMuted(nextMuted);
  }

  /**
   * Returns current audio engine telemetry and state snapshot.
   */
  getState() {
    return {
      initialized: this.initialized,
      muted: this.muted,
      clackCount: this.clackCount,
      currentSpeedFactor: this.currentSpeedFactor,
      currentWindGain: this.currentWindGain,
      currentRumbleGain: this.currentRumbleGain,
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
    };
  }
}
