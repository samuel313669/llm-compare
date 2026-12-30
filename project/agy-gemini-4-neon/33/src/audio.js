/**
 * SkyVoyager — Pure Web Audio API Procedural Sound Engine
 * Zero external audio assets. Synthesizes:
 *   - Warm vintage propeller engine hum (sawtooth + sub-octave triangle + resonant LPF + blade-pass AM LFO)
 *   - Airspeed-reactive filtered prop-wash / airflow whoosh
 *   - Ascending crystalline golden-ring score chime chord
 *   - Periodic aviation stall warning beep
 *   - Terrain impact crunch & water ditching splash
 */

const ACTIVE_MASTER_GAIN = 0.5;
const MIN_EXP_GAIN = 0.0001;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothParam(param, value, now, timeConstant) {
  if (!param) return;
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(value, now, timeConstant);
  } else {
    param.value = value;
  }
}

function setParamValue(param, value, now) {
  if (!param) return;
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, now);
  } else {
    param.value = value;
  }
}

function rampExp(param, value, endTime) {
  if (!param) return;
  const safeVal = Math.max(MIN_EXP_GAIN, value);
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(safeVal, endTime);
  } else {
    param.value = safeVal;
  }
}

function rampLinear(param, value, endTime) {
  if (!param) return;
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, endTime);
  } else {
    param.value = value;
  }
}

function getAudioContextCtor() {
  if (typeof window !== 'undefined') {
    if (window.AudioContext) return window.AudioContext;
    if (window.webkitAudioContext) return window.webkitAudioContext;
  }
  if (typeof globalThis !== 'undefined') {
    if (globalThis.AudioContext) return globalThis.AudioContext;
    if (globalThis.webkitAudioContext) return globalThis.webkitAudioContext;
  }
  return null;
}

function createNoiseBuffer(ctx, durationSec = 2.0) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Softly pink-weighted white noise for pleasant non-harsh airflow & splash
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    data[i] = clamp(pink * 0.65 + white * 0.35, -1, 1);
  }
  return buffer;
}

/**
 * Create the SkyVoyager procedural Web Audio engine.
 */
export function createAudioEngine() {
  let ctx = null;
  let initialized = false;
  let muted = false;

  // Persistent audio graph nodes
  let masterGain = null;
  let osc1 = null;
  let osc2 = null;
  let osc1Gain = null;
  let osc2Gain = null;
  let engineFilter = null;
  let engineModGain = null;
  let engineGainNode = null;
  let lfoOsc = null;
  let lfoDepthGain = null;
  let noiseBuffer = null;
  let airSource = null;
  let airFilter = null;
  let airGainNode = null;

  // Tracked continuous synthesis state (updated even prior to init)
  let engineFreq = 42;
  let engineGain = 0.14;
  let filterFreq = 220;
  let lfoFreq = 12;
  let airFilterFreq = 240;
  let airGain = 0.012;

  // Stall warning cadence timer
  let stallBeepTimer = 0;
  let stallToneToggle = false;

  function resumeIfNeeded() {
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      } catch {
        // Ignore autoplay rejection until next user gesture
      }
    }
  }

  function init() {
    if (initialized && ctx && ctx.state !== 'closed') {
      resumeIfNeeded();
      return true;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      return false;
    }

    try {
      ctx = new AudioCtx();
      const now = ctx.currentTime || 0;

      // Master bus
      masterGain = ctx.createGain();
      setParamValue(masterGain.gain, muted ? 0 : ACTIVE_MASTER_GAIN, now);
      masterGain.connect(ctx.destination);

      // --- Propeller Engine Synth ---
      // Primary sawtooth + warm sub-octave triangle mixed into a resonant low-pass filter
      osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      setParamValue(osc1.frequency, engineFreq, now);

      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      setParamValue(osc2.frequency, engineFreq * 0.5, now);

      osc1Gain = ctx.createGain();
      setParamValue(osc1Gain.gain, 0.30, now);

      osc2Gain = ctx.createGain();
      setParamValue(osc2Gain.gain, 0.58, now);

      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      setParamValue(engineFilter.frequency, filterFreq, now);
      setParamValue(engineFilter.Q, 2.1, now);

      // Blade-pass AM modulation (±18% subtle rhythmic prop pulse)
      engineModGain = ctx.createGain();
      setParamValue(engineModGain.gain, 1.0, now);

      lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      setParamValue(lfoOsc.frequency, lfoFreq, now);

      lfoDepthGain = ctx.createGain();
      setParamValue(lfoDepthGain.gain, 0.18, now);

      lfoOsc.connect(lfoDepthGain);
      lfoDepthGain.connect(engineModGain.gain);

      engineGainNode = ctx.createGain();
      setParamValue(engineGainNode.gain, engineGain, now);

      osc1.connect(osc1Gain);
      osc2.connect(osc2Gain);
      osc1Gain.connect(engineFilter);
      osc2Gain.connect(engineFilter);
      engineFilter.connect(engineModGain);
      engineModGain.connect(engineGainNode);
      engineGainNode.connect(masterGain);

      // --- Filtered Airflow / Prop-Wash Whoosh Layer ---
      noiseBuffer = createNoiseBuffer(ctx, 2.0);
      airSource = ctx.createBufferSource();
      airSource.buffer = noiseBuffer;
      airSource.loop = true;

      airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      setParamValue(airFilter.frequency, airFilterFreq, now);
      setParamValue(airFilter.Q, 1.15, now);

      airGainNode = ctx.createGain();
      setParamValue(airGainNode.gain, airGain, now);

      airSource.connect(airFilter);
      airFilter.connect(airGainNode);
      airGainNode.connect(masterGain);

      // Start continuous sources
      osc1.start(now);
      osc2.start(now);
      lfoOsc.start(now);
      airSource.start(now);

      initialized = true;
      resumeIfNeeded();
      return true;
    } catch {
      initialized = false;
      ctx = null;
      return false;
    }
  }

  function triggerStallBeep() {
    if (!initialized || !ctx || !masterGain || muted) return;
    try {
      const now = ctx.currentTime || 0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      // Alternate softly between 480 Hz and 620 Hz for unmistakable aviation stall cadence
      const freq = stallToneToggle ? 620 : 480;
      stallToneToggle = !stallToneToggle;

      osc.type = 'triangle';
      setParamValue(osc.frequency, freq, now);

      // Slight warming low-pass so the alert is crisp without ever piercing the ears
      filter.type = 'lowpass';
      setParamValue(filter.frequency, 1650, now);

      setParamValue(gain.gain, MIN_EXP_GAIN, now);
      rampLinear(gain.gain, 0.22, now + 0.012);
      setParamValue(gain.gain, 0.22, now + 0.11);
      rampLinear(gain.gain, MIN_EXP_GAIN, now + 0.145);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Never throw during audio playback
    }
  }

  function update(dt = 0.016, telemetry = {}) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    const throttle = clamp(Number.isFinite(telemetry.throttle) ? telemetry.throttle : 0, 0, 1);
    const knots = Math.max(0, Number.isFinite(telemetry.airspeedKnots) ? telemetry.airspeedKnots : 0);
    const crashed = Boolean(telemetry.crashed);
    const isStalling = Boolean(telemetry.isStalling);

    // Compute target synthesis parameters
    const airspeedFactor = clamp(knots / 155, 0, 1.25);

    // Propeller frequency: 42 Hz idle -> 136 Hz max throttle + slight airspeed RPM/Doppler lift
    engineFreq = 42 + throttle * 94 + airspeedFactor * 10;
    // Resonant low-pass cutoff: 220 Hz idle -> 980 Hz max throttle (+ gentle airspeed opening)
    filterFreq = 220 + throttle * 760 + airspeedFactor * 90;
    // Blade-pass AM LFO rate: 12 Hz idle -> 38 Hz max throttle
    lfoFreq = 12 + throttle * 26;
    // Smooth engine loudness (drops cleanly to 0 on crash)
    engineGain = crashed ? 0 : (0.14 + throttle * 0.24);

    // Airflow / prop-wash noise rises smoothly with airspeed
    airFilterFreq = 240 + airspeedFactor * 880;
    airGain = crashed
      ? 0
      : (0.012 + throttle * 0.025 + Math.pow(Math.min(airspeedFactor, 1.2), 1.35) * 0.14);

    // Apply smooth parameter ramping if AudioContext is active
    if (initialized && ctx && ctx.state !== 'closed') {
      const now = ctx.currentTime || 0;
      const tcFreq = 0.075;
      const tcGain = crashed ? 0.04 : 0.09;

      smoothParam(osc1?.frequency, engineFreq, now, tcFreq);
      smoothParam(osc2?.frequency, engineFreq * 0.5, now, tcFreq);
      smoothParam(engineFilter?.frequency, filterFreq, now, tcFreq);
      smoothParam(lfoOsc?.frequency, lfoFreq, now, 0.09);
      smoothParam(engineGainNode?.gain, engineGain, now, tcGain);
      smoothParam(airFilter?.frequency, airFilterFreq, now, 0.10);
      smoothParam(airGainNode?.gain, airGain, now, tcGain);
    }

    // Periodic stall warning tone (every 0.45s while stalling)
    if (isStalling && !crashed && !muted) {
      stallBeepTimer -= safeDt;
      if (stallBeepTimer <= 0) {
        triggerStallBeep();
        stallBeepTimer = 0.45;
      }
    } else {
      stallBeepTimer = 0;
      stallToneToggle = false;
    }
  }

  function playRingScore(collectedCount = 1) {
    if (!initialized || !ctx || !masterGain || muted) return;
    resumeIfNeeded();

    try {
      const now = ctx.currentTime || 0;
      const step = clamp(Math.max(1, Number(collectedCount) || 1) - 1, 0, 14);
      // Root gently ascends from C5 (523.25 Hz) across the 14-ring course
      const rootFreq = 523.25 * Math.pow(2, step / 24);
      // Rapid 3-note ascending crystalline major triad shimmer (root, major 3rd, perfect 5th)
      const ratios = [1.0, 1.25, 1.5];

      for (let i = 0; i < ratios.length; i++) {
        const start = now + i * 0.055;
        const noteFreq = rootFreq * ratios[i];
        const duration = i === 2 ? 0.62 : 0.44;

        // Warm crystalline triangle fundamental
        const oscFund = ctx.createOscillator();
        oscFund.type = 'triangle';
        setParamValue(oscFund.frequency, noteFreq, start);

        const gainFund = ctx.createGain();
        setParamValue(gainFund.gain, MIN_EXP_GAIN, start);
        rampLinear(gainFund.gain, 0.24, start + 0.01);
        rampExp(gainFund.gain, MIN_EXP_GAIN, start + duration);

        oscFund.connect(gainFund);
        gainFund.connect(masterGain);

        oscFund.start(start);
        oscFund.stop(start + duration + 0.03);

        // Sparkling sine harmonic overtone (+1 octave)
        const oscHarm = ctx.createOscillator();
        oscHarm.type = 'sine';
        setParamValue(oscHarm.frequency, noteFreq * 2, start);

        const gainHarm = ctx.createGain();
        setParamValue(gainHarm.gain, MIN_EXP_GAIN, start);
        rampLinear(gainHarm.gain, i === 2 ? 0.13 : 0.08, start + 0.008);
        rampExp(gainHarm.gain, MIN_EXP_GAIN, start + duration * 0.85);

        oscHarm.connect(gainHarm);
        gainHarm.connect(masterGain);

        oscHarm.start(start);
        oscHarm.stop(start + duration + 0.03);
      }
    } catch {
      // Never throw on one-shot SFX
    }
  }

  function playCrash(type = 'terrain') {
    if (!initialized || !ctx || !masterGain || muted) return;
    resumeIfNeeded();

    try {
      const now = ctx.currentTime || 0;

      // Immediately cut propeller & airflow hum cleanly
      engineGain = 0;
      airGain = 0;
      smoothParam(engineGainNode?.gain, 0, now, 0.035);
      smoothParam(airGainNode?.gain, 0, now, 0.035);

      const isWater = type === 'water';

      if (isWater) {
        // --- Water Ditching: Muffled impact thud + frothy bandpass-swept splash rush ---
        const thudOsc = ctx.createOscillator();
        thudOsc.type = 'sine';
        setParamValue(thudOsc.frequency, 115, now);
        rampExp(thudOsc.frequency, 36, now + 0.26);

        const thudGain = ctx.createGain();
        setParamValue(thudGain.gain, MIN_EXP_GAIN, now);
        rampLinear(thudGain.gain, 0.42, now + 0.012);
        rampExp(thudGain.gain, MIN_EXP_GAIN, now + 0.30);

        thudOsc.connect(thudGain);
        thudGain.connect(masterGain);
        thudOsc.start(now);
        thudOsc.stop(now + 0.34);

        // Main frothy splash sweep
        if (noiseBuffer) {
          const splashSrc = ctx.createBufferSource();
          splashSrc.buffer = noiseBuffer;
          splashSrc.loop = false;

          const splashFilter = ctx.createBiquadFilter();
          splashFilter.type = 'bandpass';
          setParamValue(splashFilter.frequency, 1900, now);
          setParamValue(splashFilter.Q, 0.85, now);
          rampExp(splashFilter.frequency, 340, now + 0.95);

          const splashGain = ctx.createGain();
          setParamValue(splashGain.gain, MIN_EXP_GAIN, now);
          rampLinear(splashGain.gain, 0.55, now + 0.03);
          rampExp(splashGain.gain, MIN_EXP_GAIN, now + 1.05);

          splashSrc.connect(splashFilter);
          splashFilter.connect(splashGain);
          splashGain.connect(masterGain);
          splashSrc.start(now);
          splashSrc.stop(now + 1.10);

          // High-frequency sea spray hiss tail
          const spraySrc = ctx.createBufferSource();
          spraySrc.buffer = noiseBuffer;
          spraySrc.loop = false;

          const sprayFilter = ctx.createBiquadFilter();
          sprayFilter.type = 'highpass';
          setParamValue(sprayFilter.frequency, 2200, now);

          const sprayGain = ctx.createGain();
          setParamValue(sprayGain.gain, MIN_EXP_GAIN, now);
          rampLinear(sprayGain.gain, 0.18, now + 0.045);
          rampExp(sprayGain.gain, MIN_EXP_GAIN, now + 0.90);

          spraySrc.connect(sprayFilter);
          sprayFilter.connect(sprayGain);
          sprayGain.connect(masterGain);
          spraySrc.start(now);
          spraySrc.stop(now + 0.95);
        }
      } else {
        // --- Terrain Impact: Punchy low sine pitch-drop thump (140 Hz -> 32 Hz) + bandpassed crunch ---
        const thumpOsc = ctx.createOscillator();
        thumpOsc.type = 'sine';
        setParamValue(thumpOsc.frequency, 140, now);
        rampExp(thumpOsc.frequency, 32, now + 0.36);

        const thumpGain = ctx.createGain();
        setParamValue(thumpGain.gain, MIN_EXP_GAIN, now);
        rampLinear(thumpGain.gain, 0.65, now + 0.008);
        rampExp(thumpGain.gain, MIN_EXP_GAIN, now + 0.42);

        thumpOsc.connect(thumpGain);
        thumpGain.connect(masterGain);
        thumpOsc.start(now);
        thumpOsc.stop(now + 0.46);

        if (noiseBuffer) {
          // Low-mid crunch noise burst
          const crunchSrc = ctx.createBufferSource();
          crunchSrc.buffer = noiseBuffer;
          crunchSrc.loop = false;

          const crunchFilter = ctx.createBiquadFilter();
          crunchFilter.type = 'bandpass';
          setParamValue(crunchFilter.frequency, 520, now);
          setParamValue(crunchFilter.Q, 0.9, now);
          rampExp(crunchFilter.frequency, 125, now + 0.55);

          const crunchGain = ctx.createGain();
          setParamValue(crunchGain.gain, MIN_EXP_GAIN, now);
          rampLinear(crunchGain.gain, 0.60, now + 0.008);
          rampExp(crunchGain.gain, MIN_EXP_GAIN, now + 0.58);

          crunchSrc.connect(crunchFilter);
          crunchFilter.connect(crunchGain);
          crunchGain.connect(masterGain);
          crunchSrc.start(now);
          crunchSrc.stop(now + 0.62);

          // Crisp short metallic/wood crack transient
          const crackSrc = ctx.createBufferSource();
          crackSrc.buffer = noiseBuffer;
          crackSrc.loop = false;

          const crackFilter = ctx.createBiquadFilter();
          crackFilter.type = 'bandpass';
          setParamValue(crackFilter.frequency, 1350, now);
          setParamValue(crackFilter.Q, 1.4, now);

          const crackGain = ctx.createGain();
          setParamValue(crackGain.gain, MIN_EXP_GAIN, now);
          rampLinear(crackGain.gain, 0.32, now + 0.005);
          rampExp(crackGain.gain, MIN_EXP_GAIN, now + 0.19);

          crackSrc.connect(crackFilter);
          crackFilter.connect(crackGain);
          crackGain.connect(masterGain);
          crackSrc.start(now);
          crackSrc.stop(now + 0.22);
        }
      }
    } catch {
      // Never throw on crash SFX
    }
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (initialized && ctx && masterGain && ctx.state !== 'closed') {
      const now = ctx.currentTime || 0;
      smoothParam(masterGain.gain, muted ? 0 : ACTIVE_MASTER_GAIN, now, 0.03);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function getState() {
    return {
      initialized,
      muted,
      engineFreq,
      engineGain,
      filterFreq,
      contextState: ctx ? ctx.state : 'uninitialized',
    };
  }

  function dispose() {
    try {
      osc1?.stop?.();
    } catch {}
    try {
      osc2?.stop?.();
    } catch {}
    try {
      lfoOsc?.stop?.();
    } catch {}
    try {
      airSource?.stop?.();
    } catch {}

    const nodes = [
      osc1, osc2, osc1Gain, osc2Gain, engineFilter,
      engineModGain, engineGainNode, lfoOsc, lfoDepthGain,
      airSource, airFilter, airGainNode, masterGain,
    ];
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i]?.disconnect?.();
      } catch {}
    }

    if (ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
      try {
        const p = ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }

    ctx = null;
    initialized = false;
    masterGain = null;
    osc1 = null;
    osc2 = null;
    osc1Gain = null;
    osc2Gain = null;
    engineFilter = null;
    engineModGain = null;
    engineGainNode = null;
    lfoOsc = null;
    lfoDepthGain = null;
    noiseBuffer = null;
    airSource = null;
    airFilter = null;
    airGainNode = null;
    stallBeepTimer = 0;
    stallToneToggle = false;
  }

  return {
    init,
    update,
    playRingScore,
    playCrash,
    setMuted,
    toggleMute,
    isMuted,
    getState,
    dispose,
  };
}
