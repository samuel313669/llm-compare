/**
 * Core Web Audio Engine
 * Manages AudioContext lifecycle (safe autoplay unlock), master bus processing
 * (analog saturation soft-clipper, glue compressor, master gain), analyser taps,
 * and shared procedural noise buffers.
 *
 * Also accepts an OfflineAudioContext so DSP modules can be deterministically
 * unit-tested without real-time hardware audio.
 */
TR808.createAudioEngine = function createAudioEngine(options) {
  const opts = options || {};
  let ctx = opts.context || null;
  let ownsContext = !ctx;
  let isInitialized = false;

  let masterGain = null;
  let compressor = null;
  let softClip = null;
  let analyser = null;
  let highPassSafety = null;
  let drumBus = null;
  let synthBus = null;
  let reverbSend = null;
  let reverbReturn = null;

  let noiseBuffer = null;
  let shortNoiseBuffer = null;
  let pinkNoiseBuffer = null;
  let masterVolume = typeof opts.masterVolume === 'number' ? opts.masterVolume : 0.8;
  let driveAmount = typeof opts.drive === 'number' ? opts.drive : 0.12;
  const unlockListeners = new Set();

  function makeSaturationCurve(amount) {
    const samples = 1024;
    const curve = new Float32Array(samples);
    const k = Math.max(0.01, amount) * 12;
    const norm = Math.tanh(k);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(k * x) / norm;
    }
    return curve;
  }

  function createNoiseBuffers(targetCtx) {
    const sr = targetCtx.sampleRate;
    const len = Math.max(1, Math.floor(sr * 2.0));
    const white = targetCtx.createBuffer(1, len, sr);
    const wd = white.getChannelData(0);
    // Deterministic seeded PRNG for reproducible acoustic character
    let seed = 0x80801980;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };
    for (let i = 0; i < len; i++) {
      wd[i] = nextRand();
    }

    const shortLen = Math.max(1, Math.floor(sr * 0.45));
    const shortBuf = targetCtx.createBuffer(1, shortLen, sr);
    const sd = shortBuf.getChannelData(0);
    for (let i = 0; i < shortLen; i++) {
      sd[i] = wd[i];
    }

    const pink = targetCtx.createBuffer(1, len, sr);
    const pd = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = wd[i];
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }

    noiseBuffer = white;
    shortNoiseBuffer = shortBuf;
    pinkNoiseBuffer = pink;
  }

  function createImpulseResponse(targetCtx, durationSec, decay) {
    const sr = targetCtx.sampleRate;
    const length = Math.max(1, Math.floor(sr * durationSec));
    const impulse = targetCtx.createBuffer(2, length, sr);
    let seed = 0x51a0808;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = nextRand() * env * 0.35;
      }
    }
    return impulse;
  }

  function buildGraph() {
    if (isInitialized && masterGain) return;

    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      ownsContext = true;
    }

    drumBus = ctx.createGain();
    drumBus.gain.value = 0.92;

    synthBus = ctx.createGain();
    synthBus.gain.value = 0.85;

    // Gentle room slap send for snare/clap/synth glue
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.18;

    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 0.72, 2.8);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'highpass';
    reverbFilter.frequency.value = 260;

    reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.42;

    // Subsonic DC guard
    highPassSafety = ctx.createBiquadFilter();
    highPassSafety.type = 'highpass';
    highPassSafety.frequency.value = 22;
    highPassSafety.Q.value = 0.707;

    // Subtle analog tape/console warmth
    softClip = ctx.createWaveShaper();
    softClip.oversample = '2x';
    softClip.curve = makeSaturationCurve(driveAmount);

    // Master bus compressor keeps drums punchy without clipping
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 14;
    compressor.ratio.value = 4.2;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    masterGain = ctx.createGain();
    masterGain.gain.value = masterVolume;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    analyser.minDecibels = -92;
    analyser.maxDecibels = -8;

    createNoiseBuffers(ctx);

    drumBus.connect(highPassSafety);
    synthBus.connect(highPassSafety);

    reverbSend.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(reverbReturn);
    reverbReturn.connect(highPassSafety);

    highPassSafety.connect(softClip);
    softClip.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    isInitialized = true;
  }

  function ensureContext() {
    if (!isInitialized) {
      buildGraph();
    }
    return ctx;
  }

  function notifyUnlock() {
    unlockListeners.forEach((cb) => {
      try {
        cb(ctx ? ctx.state : 'uninitialized');
      } catch (_err) {
        // Ignore listener errors so unlock remains resilient
      }
    });
  }

  async function unlock() {
    const audioCtx = ensureContext();
    if (audioCtx.state === 'suspended') {
      try {
        await audioCtx.resume();
      } catch (_err) {
        // Headless or policy-blocked environments may reject resume until gesture
      }
    }
    // Brief silent prime pulse ensures iOS/Safari audio hardware wakes up cleanly
    if (ownsContext && audioCtx.state === 'running') {
      try {
        const silent = audioCtx.createBufferSource();
        silent.buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
        const g = audioCtx.createGain();
        g.gain.value = 0.0001;
        silent.connect(g);
        g.connect(audioCtx.destination);
        silent.start(0);
      } catch (_err) {
        // Ignore prime errors
      }
    }
    notifyUnlock();
    return audioCtx.state;
  }

  function setMasterVolume(value) {
    masterVolume = Math.max(0, Math.min(1.2, Number(value) || 0));
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(masterVolume, now, 0.012);
    }
  }

  function setDrive(value) {
    driveAmount = Math.max(0.01, Math.min(1.0, Number(value) || 0.01));
    if (softClip) {
      softClip.curve = makeSaturationCurve(driveAmount);
    }
  }

  function setReverbAmount(value) {
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    if (reverbReturn && ctx) {
      reverbReturn.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
    }
  }

  function getState() {
    return ctx ? ctx.state : 'uninitialized';
  }

  function getCurrentTime() {
    return ctx ? ctx.currentTime : 0;
  }

  function getAnalyser() {
    return analyser;
  }

  function getDrumBus() {
    ensureContext();
    return drumBus;
  }

  function getSynthBus() {
    ensureContext();
    return synthBus;
  }

  function getReverbSend() {
    ensureContext();
    return reverbSend;
  }

  function getNoiseBuffer() {
    ensureContext();
    return noiseBuffer;
  }

  function getShortNoiseBuffer() {
    ensureContext();
    return shortNoiseBuffer;
  }

  function getPinkNoiseBuffer() {
    ensureContext();
    return pinkNoiseBuffer;
  }

  function onUnlockState(cb) {
    unlockListeners.add(cb);
    return () => unlockListeners.delete(cb);
  }

  if (ctx) {
    buildGraph();
  }

  return {
    ensureContext,
    unlock,
    getContext: () => ctx,
    isReady: () => isInitialized,
    getState,
    getCurrentTime,
    getAnalyser,
    getDrumBus,
    getSynthBus,
    getReverbSend,
    getNoiseBuffer,
    getShortNoiseBuffer,
    getPinkNoiseBuffer,
    getMasterVolume: () => masterVolume,
    getDrive: () => driveAmount,
    setMasterVolume,
    setDrive,
    setReverbAmount,
    onUnlockState,
  };
};
