/**
 * TR-808 Drum Synthesizer
 * Pure native Web Audio API synthesis for classic analog-inspired drum voices:
 * Kick (bd), Snare (sd), Clap (cp), Closed Hi-Hat (ch), Open Hi-Hat (oh),
 * and Cowbell (cb).
 *
 * Works deterministically with both live AudioContext and OfflineAudioContext.
 * All audio events are scheduled exclusively against the explicit `time` parameter.
 */
TR808.createDrumSynth = function createDrumSynth(engine, options) {
  const opts = options || {};
  const MIN_GAIN = 0.0001;
  const TRACK_IDS = ['bd', 'sd', 'cp', 'ch', 'oh', 'cb'];

  // Iconic TR-808 detuned square-wave metallic oscillator bank
  const METALLIC_FREQS = [205.3, 369.6, 304.4, 522.7, 540, 800];
  // Millisecond-staggered offsets for multi-pulse 808 hand clap
  const CLAP_PULSE_OFFSETS = [0, 0.01, 0.021, 0.031];
  const CLAP_NOISE_OFFSETS = [0.0, 0.17, 0.39, 0.63];

  const DEFAULT_VOLUMES = {
    bd: 1.0,
    sd: 0.85,
    cp: 0.78,
    ch: 0.56,
    oh: 0.52,
    cb: 0.48,
  };

  const DEFAULT_PARAMS = {
    bd: {
      decay: 0.48,
      tone: 0.55,
      pitch: 45,
      startPitch: 150,
      pitchDecay: 0.042,
      click: 0.34,
    },
    sd: {
      decay: 0.18,
      tone: 0.55,
      pitch: 185,
      snappy: 0.78,
    },
    cp: {
      decay: 0.24,
      tone: 0.52,
      pitch: 1180,
      snappy: 0.88,
    },
    ch: {
      decay: 0.056,
      tone: 0.62,
      pitch: 7200,
      snappy: 0.55,
    },
    oh: {
      decay: 0.42,
      tone: 0.62,
      pitch: 7200,
      snappy: 0.55,
    },
    cb: {
      decay: 0.22,
      tone: 0.55,
      pitch: 540,
      snappy: 0.6,
    },
  };

  const PARAM_RANGES = {
    bd: {
      decay: [0.12, 1.4],
      tone: [0, 1],
      pitch: [28, 90],
      startPitch: [90, 320],
      pitchDecay: [0.015, 0.12],
      click: [0, 1],
    },
    sd: {
      decay: [0.06, 0.55],
      tone: [0, 1],
      pitch: [110, 320],
      snappy: [0, 1.2],
    },
    cp: {
      decay: [0.08, 0.65],
      tone: [0, 1],
      pitch: [600, 2600],
      snappy: [0, 1.2],
    },
    ch: {
      decay: [0.02, 0.2],
      tone: [0, 1],
      pitch: [3500, 12000],
      snappy: [0, 1],
    },
    oh: {
      decay: [0.12, 1.2],
      tone: [0, 1],
      pitch: [3500, 12000],
      snappy: [0, 1],
    },
    cb: {
      decay: [0.06, 0.65],
      tone: [0, 1],
      pitch: [360, 900],
      snappy: [0, 1],
    },
  };

  const volumes = Object.assign({}, DEFAULT_VOLUMES);
  const params = {};
  for (let i = 0; i < TRACK_IDS.length; i++) {
    const id = TRACK_IDS[i];
    params[id] = Object.assign({}, DEFAULT_PARAMS[id]);
  }

  if (opts.volumes) {
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      if (typeof opts.volumes[id] === 'number') {
        volumes[id] = clamp(opts.volumes[id], 0, 1.25, DEFAULT_VOLUMES[id]);
      }
    }
  }
  if (opts.params) {
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      const overrides = opts.params[id];
      if (overrides && typeof overrides === 'object') {
        const keys = Object.keys(overrides);
        for (let j = 0; j < keys.length; j++) {
          setTrackParam(id, keys[j], overrides[keys[j]]);
        }
      }
    }
  }

  // Active open hi-hat voices tracked for deterministic choke handling
  const activeOpenHats = [];
  // Cached subtle waveshaper curve for kick warmth
  let kickDriveCurve = null;

  function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function clampFreq(ctx, freq) {
    const maxFreq = Math.max(200, ctx.sampleRate * 0.44);
    return Math.max(20, Math.min(maxFreq, freq));
  }

  function resolveTime(ctx, time) {
    const t = typeof time === 'number' && Number.isFinite(time) ? time : ctx.currentTime;
    return Math.max(ctx.currentTime, Math.max(0, t));
  }

  function mergeParams(trackId, overrides) {
    const base = params[trackId];
    const ranges = PARAM_RANGES[trackId];
    const merged = Object.assign({}, base);
    if (overrides && typeof overrides === 'object') {
      const keys = Object.keys(overrides);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (ranges[key]) {
          merged[key] = clamp(overrides[key], ranges[key][0], ranges[key][1], base[key]);
        }
      }
    }
    return merged;
  }

  function getKickDriveCurve() {
    if (kickDriveCurve) return kickDriveCurve;
    const samples = 512;
    const curve = new Float32Array(samples);
    const drive = 1.65;
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    kickDriveCurve = curve;
    return kickDriveCurve;
  }

  function createNoiseSource(ctx, buffer, startOffset, startTime, stopTime) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const dur = Math.max(0.01, buffer.duration);
    const safeOffset = ((startOffset % dur) + dur) % dur;
    src.start(startTime, safeOffset);
    src.stop(stopTime);
    return src;
  }

  function pruneOpenHats(refTime) {
    for (let i = activeOpenHats.length - 1; i >= 0; i--) {
      const voice = activeOpenHats[i];
      if (voice.choked || refTime > voice.endTime + 0.05) {
        activeOpenHats.splice(i, 1);
      }
    }
  }

  /**
   * Cleanly chokes all active or scheduled open hi-hat voices starting at or before `time`.
   * Uses each voice's dedicated choke GainNode (anchored at 1.0 until choked) so ramping
   * down over 5ms never jumps or spikes above the instantaneous decay envelope.
   */
  function chokeOpenHat(time) {
    const ctx = engine.ensureContext();
    const t = resolveTime(ctx, time);
    pruneOpenHats(t);

    for (let i = activeOpenHats.length - 1; i >= 0; i--) {
      const voice = activeOpenHats[i];
      if (voice.startTime <= t && !voice.choked) {
        const gainParam = voice.chokeGain.gain;
        const chokeEnd = t + 0.005;

        gainParam.cancelScheduledValues(t);
        gainParam.setValueAtTime(1.0, t);
        gainParam.exponentialRampToValueAtTime(MIN_GAIN, chokeEnd);
        gainParam.setValueAtTime(0, chokeEnd + 0.002);

        voice.choked = true;
        voice.chokeTime = t;
        // Original stop(endTime) was already scheduled on creation to avoid
        // InvalidStateError from calling AudioScheduledSourceNode.stop() twice.
        activeOpenHats.splice(i, 1);
      }
    }
  }

  /**
   * Kick Drum (bd)
   * Sine oscillator with rapid exponential pitch drop, thick low-frequency body envelope,
   * subtle high-frequency attack click, and gentle waveshaper warmth.
   */
  function triggerKick(time, velocity, trackOpts) {
    const vol = volumes.bd;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const t = resolveTime(ctx, time);
    const p = mergeParams('bd', trackOpts);

    const decay = p.decay;
    const endPitch = p.pitch;
    const startPitch =
      trackOpts && typeof trackOpts.startPitch === 'number'
        ? p.startPitch
        : Math.max(endPitch * 2.2, p.startPitch);
    const pitchDecay = p.pitchDecay;
    const tone = p.tone;
    const clickAmt = p.click;
    const stopAt = t + decay + 0.05;

    // Body oscillator (classic 808 pitch envelope)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(clampFreq(ctx, startPitch), t);
    bodyOsc.frequency.exponentialRampToValueAtTime(clampFreq(ctx, endPitch), t + pitchDecay);
    bodyOsc.frequency.exponentialRampToValueAtTime(
      clampFreq(ctx, Math.max(20, endPitch * 0.88)),
      t + decay
    );

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(MIN_GAIN, t);
    bodyEnv.gain.linearRampToValueAtTime(1.0, t + 0.0025);
    bodyEnv.gain.exponentialRampToValueAtTime(0.62, t + Math.min(0.085, decay * 0.35));
    bodyEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + decay);

    // Subtle analog warmth & sub-friendly lowpass
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(clampFreq(ctx, 480 + tone * 2600), t);
    toneFilter.Q.setValueAtTime(0.65, t);

    const shaper = ctx.createWaveShaper();
    shaper.curve = getKickDriveCurve();

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vel * vol * 0.96, t);

    bodyOsc.connect(bodyEnv);
    bodyEnv.connect(toneFilter);

    // Subtle high-frequency attack click transient for punch
    if (clickAmt > 0.001) {
      const clickOsc = ctx.createOscillator();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(clampFreq(ctx, 320 + tone * 220), t);
      clickOsc.frequency.exponentialRampToValueAtTime(clampFreq(ctx, 78), t + 0.011);

      const clickOscEnv = ctx.createGain();
      clickOscEnv.gain.setValueAtTime(MIN_GAIN, t);
      clickOscEnv.gain.linearRampToValueAtTime(0.24 * clickAmt, t + 0.0008);
      clickOscEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + 0.014);

      clickOsc.connect(clickOscEnv);
      clickOscEnv.connect(toneFilter);
      clickOsc.start(t);
      clickOsc.stop(t + 0.03);

      const clickNoise = createNoiseSource(
        ctx,
        engine.getShortNoiseBuffer(),
        0.03,
        t,
        t + 0.025
      );
      const clickFilter = ctx.createBiquadFilter();
      clickFilter.type = 'bandpass';
      clickFilter.frequency.setValueAtTime(clampFreq(ctx, 1800 + tone * 1400), t);
      clickFilter.Q.setValueAtTime(1.4, t);

      const clickNoiseEnv = ctx.createGain();
      clickNoiseEnv.gain.setValueAtTime(MIN_GAIN, t);
      clickNoiseEnv.gain.linearRampToValueAtTime(0.16 * clickAmt * (0.4 + tone * 0.6), t + 0.001);
      clickNoiseEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + 0.012);

      clickNoise.connect(clickFilter);
      clickFilter.connect(clickNoiseEnv);
      clickNoiseEnv.connect(outGain);
    }

    toneFilter.connect(shaper);
    shaper.connect(outGain);
    outGain.connect(bus);

    bodyOsc.start(t);
    bodyOsc.stop(stopAt);
  }

  /**
   * Snare Drum (sd)
   * High-pass filtered white noise snares blended with dual triangle drum shell tones
   * (~185Hz -> 115Hz fundamental + ~330Hz secondary harmonic) and subtle reverb send.
   */
  function triggerSnare(time, velocity, trackOpts) {
    const vol = volumes.sd;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const reverbSend = engine.getReverbSend();
    const t = resolveTime(ctx, time);
    const p = mergeParams('sd', trackOpts);

    const decay = p.decay;
    const tone = p.tone;
    const pitch = p.pitch;
    const snappy = p.snappy;
    const stopAt = t + decay + 0.05;

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vel * vol * 0.98, t);

    // Primary shell body (~185Hz -> 115Hz)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(clampFreq(ctx, pitch), t);
    bodyOsc.frequency.exponentialRampToValueAtTime(clampFreq(ctx, Math.max(60, pitch * 0.62)), t + 0.048);

    const bodyDecay = Math.min(0.16, Math.max(0.05, decay * 0.72));
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(MIN_GAIN, t);
    bodyEnv.gain.linearRampToValueAtTime(0.56, t + 0.0018);
    bodyEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + bodyDecay);

    bodyOsc.connect(bodyEnv);
    bodyEnv.connect(outGain);

    // Secondary shell harmonic (~330Hz when pitch = 185Hz)
    const harmOsc = ctx.createOscillator();
    harmOsc.type = 'triangle';
    harmOsc.frequency.setValueAtTime(clampFreq(ctx, pitch * 1.784), t);
    harmOsc.frequency.exponentialRampToValueAtTime(
      clampFreq(ctx, Math.max(90, pitch * 1.15)),
      t + 0.032
    );

    const harmDecay = Math.min(0.11, Math.max(0.035, decay * 0.5));
    const harmEnv = ctx.createGain();
    harmEnv.gain.setValueAtTime(MIN_GAIN, t);
    harmEnv.gain.linearRampToValueAtTime(0.24, t + 0.0015);
    harmEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + harmDecay);

    harmOsc.connect(harmEnv);
    harmEnv.connect(outGain);

    // Crisp high-pass filtered snare noise transient
    const noiseBuf = decay > 0.38 ? engine.getNoiseBuffer() : engine.getShortNoiseBuffer();
    const noiseSrc = createNoiseSource(ctx, noiseBuf, 0.05, t, stopAt);

    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(clampFreq(ctx, 900 + tone * 1270), t);
    hpFilter.Q.setValueAtTime(0.75, t);

    const noiseEnv = ctx.createGain();
    const noisePeak = Math.max(MIN_GAIN, 0.64 * snappy);
    noiseEnv.gain.setValueAtTime(MIN_GAIN, t);
    noiseEnv.gain.linearRampToValueAtTime(noisePeak, t + 0.002);
    noiseEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + decay);

    noiseSrc.connect(hpFilter);
    hpFilter.connect(noiseEnv);
    noiseEnv.connect(outGain);

    outGain.connect(bus);

    if (reverbSend) {
      const revTap = ctx.createGain();
      revTap.gain.setValueAtTime(0.22, t);
      outGain.connect(revTap);
      revTap.connect(reverbSend);
    }

    bodyOsc.start(t);
    bodyOsc.stop(t + bodyDecay + 0.03);
    harmOsc.start(t);
    harmOsc.stop(t + harmDecay + 0.03);
  }

  /**
   * Hand Clap (cp)
   * Four millisecond-staggered bandpass noise bursts simulating multiple hands,
   * paired with a softer reverberant tail and subtle room reverb send.
   */
  function triggerClap(time, velocity, trackOpts) {
    const vol = volumes.cp;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const reverbSend = engine.getReverbSend();
    const noiseBuf = engine.getNoiseBuffer();
    const t = resolveTime(ctx, time);
    const p = mergeParams('cp', trackOpts);

    const decay = p.decay;
    const tone = p.tone;
    const baseFreq = p.pitch * (0.82 + tone * 0.36);
    const snappy = p.snappy;
    const finalOffset = CLAP_PULSE_OFFSETS[CLAP_PULSE_OFFSETS.length - 1];
    const tailStop = t + finalOffset + decay * 1.12 + 0.05;

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vel * vol * 1.18, t);

    const hpGuard = ctx.createBiquadFilter();
    hpGuard.type = 'highpass';
    hpGuard.frequency.setValueAtTime(clampFreq(ctx, 460), t);
    hpGuard.Q.setValueAtTime(0.7, t);

    const bpFilter = ctx.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.frequency.setValueAtTime(clampFreq(ctx, baseFreq), t);
    bpFilter.Q.setValueAtTime(1.85, t);

    bpFilter.connect(hpGuard);
    hpGuard.connect(outGain);

    // Three sharp staggered slap pulses + final main slap with tail
    const pulseGains = [0.85, 0.94, 0.9, 1.0];
    for (let i = 0; i < CLAP_PULSE_OFFSETS.length; i++) {
      const start = t + CLAP_PULSE_OFFSETS[i];
      const isLast = i === CLAP_PULSE_OFFSETS.length - 1;
      const pulseDecay = isLast ? decay : 0.011;
      const pulseStop = start + pulseDecay + 0.03;
      const src = createNoiseSource(ctx, noiseBuf, CLAP_NOISE_OFFSETS[i], start, pulseStop);

      const env = ctx.createGain();
      const peak = Math.max(MIN_GAIN, pulseGains[i] * snappy);
      env.gain.setValueAtTime(MIN_GAIN, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.0012);
      if (isLast) {
        env.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, peak * 0.34), start + 0.02);
      }
      env.gain.exponentialRampToValueAtTime(MIN_GAIN, start + pulseDecay);

      src.connect(env);
      env.connect(bpFilter);
    }

    // Softer reverberant noise tail for authentic 808 room smear
    const tailStart = t + finalOffset;
    const tailDur = decay * 1.08;
    const tailSrc = createNoiseSource(ctx, noiseBuf, 1.29, tailStart, tailStop);

    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'bandpass';
    tailFilter.frequency.setValueAtTime(clampFreq(ctx, baseFreq * 0.9), tailStart);
    tailFilter.Q.setValueAtTime(1.1, tailStart);

    const tailEnv = ctx.createGain();
    tailEnv.gain.setValueAtTime(MIN_GAIN, tailStart);
    tailEnv.gain.linearRampToValueAtTime(0.32, tailStart + 0.008);
    tailEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart + tailDur);

    tailSrc.connect(tailFilter);
    tailFilter.connect(tailEnv);
    tailEnv.connect(outGain);

    outGain.connect(bus);

    if (reverbSend) {
      const revTap = ctx.createGain();
      revTap.gain.setValueAtTime(0.34, t);
      outGain.connect(revTap);
      revTap.connect(reverbSend);
    }
  }

  /**
   * Shared metallic hi-hat voice builder combining high-pass white noise with
   * the classic TR-808 6-oscillator detuned square-wave metallic cluster.
   */
  function createHatVoice(ctx, bus, t, vel, vol, p, isOpen) {
    const decay = p.decay;
    const tone = p.tone;
    const pitch = p.pitch;
    const snappy = p.snappy;
    const stopAt = t + decay + 0.04;

    const filterCutoff = clampFreq(ctx, pitch * (0.78 + tone * 0.42));
    const ratioScale = clamp(pitch / 7200, 0.65, 1.45, 1.0);

    const ampEnv = ctx.createGain();
    ampEnv.gain.setValueAtTime(MIN_GAIN, t);
    ampEnv.gain.linearRampToValueAtTime(1.0, t + 0.0014);
    ampEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + decay);

    const chokeGain = ctx.createGain();
    chokeGain.gain.setValueAtTime(1.0, t);

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vel * vol * (isOpen ? 0.76 : 0.80), t);

    // 1. Metallic high-pass filtered white noise layer
    const noiseBuf = decay > 0.35 ? engine.getNoiseBuffer() : engine.getShortNoiseBuffer();
    const noiseOffset = isOpen ? 1.07 : 0.81;
    const noiseSrc = createNoiseSource(ctx, noiseBuf, noiseOffset, t, stopAt);

    const noiseHp = ctx.createBiquadFilter();
    noiseHp.type = 'highpass';
    noiseHp.frequency.setValueAtTime(filterCutoff, t);
    noiseHp.Q.setValueAtTime(0.9, t);

    const noiseLevel = ctx.createGain();
    noiseLevel.gain.setValueAtTime(isOpen ? 0.72 : 0.78, t);

    noiseSrc.connect(noiseHp);
    noiseHp.connect(noiseLevel);
    noiseLevel.connect(ampEnv);

    // 2. Classic 808 6-oscillator detuned square-wave metallic cluster
    const oscSum = ctx.createGain();
    oscSum.gain.setValueAtTime(0.14 * (0.6 + snappy * 0.6), t);

    const metalBp = ctx.createBiquadFilter();
    metalBp.type = 'bandpass';
    metalBp.frequency.setValueAtTime(clampFreq(ctx, 9200 * ratioScale), t);
    metalBp.Q.setValueAtTime(1.15, t);

    const metalHp = ctx.createBiquadFilter();
    metalHp.type = 'highpass';
    metalHp.frequency.setValueAtTime(clampFreq(ctx, 6800 * ratioScale), t);
    metalHp.Q.setValueAtTime(0.7, t);

    const sources = [noiseSrc];
    for (let i = 0; i < METALLIC_FREQS.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(clampFreq(ctx, METALLIC_FREQS[i] * ratioScale), t);
      osc.connect(oscSum);
      osc.start(t);
      osc.stop(stopAt);
      sources.push(osc);
    }

    oscSum.connect(metalBp);
    metalBp.connect(metalHp);
    metalHp.connect(ampEnv);

    ampEnv.connect(chokeGain);
    chokeGain.connect(outGain);
    outGain.connect(bus);

    return {
      startTime: t,
      endTime: stopAt,
      chokeGain,
      sources,
      choked: false,
      chokeTime: Infinity,
    };
  }

  /**
   * Closed Hi-Hat (ch)
   * Snappy short metallic hat that chokes any active/scheduled open hi-hat at `time`.
   */
  function triggerClosedHat(time, velocity, trackOpts) {
    const vol = volumes.ch;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const t = resolveTime(ctx, time);
    const p = mergeParams('ch', trackOpts);

    // Choke all active/scheduled open hi-hats cleanly at `t`
    chokeOpenHat(t);
    createHatVoice(ctx, bus, t, vel, vol, p, false);
  }

  /**
   * Open Hi-Hat (oh)
   * Longer airy metallic hat routed through a dedicated per-voice chokeGain node.
   */
  function triggerOpenHat(time, velocity, trackOpts) {
    const vol = volumes.oh;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const t = resolveTime(ctx, time);
    const p = mergeParams('oh', trackOpts);

    pruneOpenHats(t);
    const voice = createHatVoice(ctx, bus, t, vel, vol, p, true);
    activeOpenHats.push(voice);
  }

  /**
   * Cowbell (cb)
   * Dual detuned square oscillators (540Hz & 800Hz) into a resonant bandpass filter
   * (~720Hz, Q ~2.8) with a dual-stage metallic envelope.
   */
  function triggerCowbell(time, velocity, trackOpts) {
    const vol = volumes.cb;
    const vel = clamp(velocity, 0, 1.5, 1.0);
    if (vol <= 0 || vel <= 0) return;

    const ctx = engine.ensureContext();
    const bus = engine.getDrumBus();
    const t = resolveTime(ctx, time);
    const p = mergeParams('cb', trackOpts);

    const decay = p.decay;
    const tone = p.tone;
    const snappy = p.snappy;
    const f1 = p.pitch;
    const f2 = f1 * (800 / 540);
    const stopAt = t + decay + 0.04;

    const osc1 = ctx.createOscillator();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(clampFreq(ctx, f1), t);

    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(clampFreq(ctx, f2), t);

    const oscMix = ctx.createGain();
    oscMix.gain.setValueAtTime(0.45, t);

    const bpFilter = ctx.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.frequency.setValueAtTime(
      clampFreq(ctx, 720 * (f1 / 540) * (0.8 + tone * 0.3636)),
      t
    );
    bpFilter.Q.setValueAtTime(2.3 + snappy * 0.85, t);

    const hpTrim = ctx.createBiquadFilter();
    hpTrim.type = 'highpass';
    hpTrim.frequency.setValueAtTime(clampFreq(ctx, 300), t);
    hpTrim.Q.setValueAtTime(0.7, t);

    const ampEnv = ctx.createGain();
    ampEnv.gain.setValueAtTime(MIN_GAIN, t);
    ampEnv.gain.linearRampToValueAtTime(1.0, t + 0.0015);
    ampEnv.gain.exponentialRampToValueAtTime(0.36, t + Math.min(0.032, decay * 0.2));
    ampEnv.gain.exponentialRampToValueAtTime(MIN_GAIN, t + decay);

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(vel * vol * 0.96, t);

    osc1.connect(oscMix);
    osc2.connect(oscMix);
    oscMix.connect(bpFilter);
    bpFilter.connect(hpTrim);
    hpTrim.connect(ampEnv);
    ampEnv.connect(outGain);
    outGain.connect(bus);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  function trigger(trackId, time, velocity, trackOpts) {
    switch (trackId) {
      case 'bd':
        triggerKick(time, velocity, trackOpts);
        break;
      case 'sd':
        triggerSnare(time, velocity, trackOpts);
        break;
      case 'cp':
        triggerClap(time, velocity, trackOpts);
        break;
      case 'ch':
        triggerClosedHat(time, velocity, trackOpts);
        break;
      case 'oh':
        triggerOpenHat(time, velocity, trackOpts);
        break;
      case 'cb':
        triggerCowbell(time, velocity, trackOpts);
        break;
      default:
        break;
    }
  }

  function setTrackVolume(trackId, value) {
    if (!Object.prototype.hasOwnProperty.call(volumes, trackId)) return;
    volumes[trackId] = clamp(value, 0, 1.25, DEFAULT_VOLUMES[trackId]);
  }

  function getTrackVolume(trackId) {
    if (!Object.prototype.hasOwnProperty.call(volumes, trackId)) return 0;
    return volumes[trackId];
  }

  function setTrackParam(trackId, key, value) {
    const trackParams = params[trackId];
    const ranges = PARAM_RANGES[trackId];
    if (!trackParams || !ranges || !ranges[key]) return;
    trackParams[key] = clamp(value, ranges[key][0], ranges[key][1], DEFAULT_PARAMS[trackId][key]);
  }

  function getTrackParams() {
    const copy = {};
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      copy[id] = Object.assign({}, params[id]);
    }
    return copy;
  }

  function getActiveOpenHatCount() {
    const ctx = engine.getContext ? engine.getContext() : null;
    if (ctx) {
      pruneOpenHats(ctx.currentTime);
    }
    return activeOpenHats.length;
  }

  return {
    trigger,
    triggerKick,
    triggerSnare,
    triggerClap,
    triggerClosedHat,
    triggerOpenHat,
    triggerCowbell,
    chokeOpenHat,
    setTrackVolume,
    getTrackVolume,
    setTrackParam,
    getTrackParams,
    getActiveOpenHatCount,
  };
};
