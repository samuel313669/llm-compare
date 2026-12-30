/**
 * Analog Subtractive Synthesizer & Acid Bass Voice Module
 * Pure native Web Audio API implementation supporting both:
 *  1. Polyphonic playable keyboard voices (noteOn / noteOff / allNotesOff)
 *  2. Monophonic Acid Bass / Lead sequencer voices (triggerNote with accent & slide)
 *
 * Works deterministically with both live AudioContext and OfflineAudioContext
 * by scheduling every event relative to an explicit `time` parameter.
 */

TR808.midiToFreq = function midiToFreq(midi) {
  const m = Number.isFinite(Number(midi)) ? Number(midi) : 60;
  return 440 * Math.pow(2, (m - 69) / 12);
};

TR808.createAnalogSynth = function createAnalogSynth(engine, options) {
  const opts = options || {};
  const EPS = 0.0001;
  const MAX_POLYPHONY = 10;
  const STEAL_FADE_SEC = 0.008;
  const STOP_TAIL_SEC = 0.03;
  const VALID_WAVEFORMS = new Set(['sawtooth', 'square', 'triangle']);

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function clampCutoff(hz, sampleRate) {
    const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
    const maxHz = Math.min(20000, sr * 0.45);
    return clamp(hz, 40, maxHz, 1200);
  }

  function normalizeWaveform(wf, fallback) {
    if (typeof wf === 'string') {
      const lower = wf.toLowerCase();
      if (VALID_WAVEFORMS.has(lower)) return lower;
    }
    return fallback;
  }

  const params = {
    waveform: normalizeWaveform(opts.waveform, 'sawtooth'),
    cutoff: clamp(opts.cutoff, 80, 12000, 1200),
    resonance: clamp(opts.resonance, 0.5, 22, 5.0),
    envMod: clamp(opts.envMod, 0, 1, 0.65),
    attack: clamp(opts.attack, 0.002, 2.0, 0.008),
    decay: clamp(opts.decay, 0.02, 2.0, 0.22),
    sustain: clamp(opts.sustain, 0, 1, 0.45),
    release: clamp(opts.release, 0.02, 2.5, 0.24),
    volume: clamp(opts.volume, 0, 1.2, 0.78),
    detune: clamp(opts.detune, 0, 25, 4),
    reverb: clamp(opts.reverb, 0, 0.6, 0.15),
    octave: Math.round(clamp(opts.octave, -2, 2, 0)),
  };

  let bassVolume = clamp(opts.bassVolume, 0, 1.2, 0.92);
  let keyboardVolume = clamp(opts.keyboardVolume, 0, 1.2, 0.85);
  let bassMuted = Boolean(opts.bassMuted);

  // Audio bus nodes (created lazily on first audio use to stay autoplay-safe)
  let ctx = null;
  let synthMasterGain = null;
  let bassGain = null;
  let keyboardGain = null;
  let reverbSendGain = null;

  // Voice tracking
  const activeVoices = new Map(); // midiNote (input) -> voice
  let voiceOrder = []; // oldest-first list of input midiNotes for voice stealing
  let lastBassVoice = null;
  let lastBassFreq = 0;
  let lastBassStartTime = -1;

  function ensureBuses() {
    if (ctx && synthMasterGain) return ctx;
    ctx = engine.ensureContext();

    bassGain = ctx.createGain();
    bassGain.gain.value = bassMuted ? 0 : bassVolume;

    keyboardGain = ctx.createGain();
    keyboardGain.gain.value = keyboardVolume;

    synthMasterGain = ctx.createGain();
    synthMasterGain.gain.value = params.volume;

    reverbSendGain = ctx.createGain();
    reverbSendGain.gain.value = params.reverb;

    bassGain.connect(synthMasterGain);
    keyboardGain.connect(synthMasterGain);

    synthMasterGain.connect(engine.getSynthBus());
    synthMasterGain.connect(reverbSendGain);
    reverbSendGain.connect(engine.getReverbSend());

    return ctx;
  }

  function resolveTime(audioCtx, time) {
    return Number.isFinite(time) ? Math.max(audioCtx.currentTime, time) : audioCtx.currentTime;
  }

  function smoothAudioParam(audioParam, targetValue, audioCtx, timeConstant) {
    const now = audioCtx.currentTime;
    const tc = timeConstant || 0.015;
    if (typeof audioParam.cancelAndHoldAtTime === 'function') {
      audioParam.cancelAndHoldAtTime(now);
    } else {
      audioParam.cancelScheduledValues(now);
      audioParam.setValueAtTime(audioParam.value, now);
    }
    audioParam.setTargetAtTime(targetValue, now, tc);
  }

  function computePeakCutoff(baseCutoff, envModVal, sampleRate, octaveSpan) {
    const span = octaveSpan || 4.0;
    const ratio = Math.pow(2, Math.max(0, envModVal) * span);
    return clampCutoff(baseCutoff * ratio, sampleRate);
  }

  function createOscPair(audioCtx, freq, startTime) {
    const oscA = audioCtx.createOscillator();
    const oscB = audioCtx.createOscillator();
    const halfDetune = params.detune * 0.5;

    oscA.type = params.waveform;
    oscB.type = params.waveform;
    oscA.frequency.setValueAtTime(freq, startTime);
    oscB.frequency.setValueAtTime(freq, startTime);
    oscA.detune.setValueAtTime(-halfDetune, startTime);
    oscB.detune.setValueAtTime(halfDetune, startTime);

    return [oscA, oscB];
  }

  function safeDisconnect(nodes) {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch (_err) {
        // Ignore already-disconnected nodes
      }
    }
  }

  function chokeVoice(voice, fadeTime, stopAfter) {
    if (!voice || voice.choked) return;
    voice.choked = true;
    const t = Math.max(ctx.currentTime, fadeTime);
    const fadeEnd = t + STEAL_FADE_SEC;
    voice.chokeGain.gain.cancelScheduledValues(t);
    voice.chokeGain.gain.setValueAtTime(1, t);
    voice.chokeGain.gain.linearRampToValueAtTime(0, fadeEnd);
    if (stopAfter && !voice.stopScheduled) {
      voice.stopScheduled = true;
      const stopAt = fadeEnd + 0.008;
      for (let i = 0; i < voice.oscs.length; i++) {
        try {
          voice.oscs[i].stop(stopAt);
        } catch (_err) {
          // Ignore if oscillator already stopped
        }
      }
    }
  }

  function removeFromOrder(midiKey) {
    const idx = voiceOrder.indexOf(midiKey);
    if (idx !== -1) voiceOrder.splice(idx, 1);
  }

  function noteOn(midiNote, velocity, time) {
    const audioCtx = ensureBuses();
    const midiKey = Number.isFinite(Number(midiNote)) ? Math.round(Number(midiNote)) : 60;
    const vel = clamp(velocity, 0.05, 1.0, 0.85);
    const startTime = resolveTime(audioCtx, time);

    // Gently replace an already-sounding identical key without clicks
    if (activeVoices.has(midiKey)) {
      const existing = activeVoices.get(midiKey);
      activeVoices.delete(midiKey);
      removeFromOrder(midiKey);
      chokeVoice(existing, startTime, true);
    }

    // Steal oldest voice when polyphony limit is reached
    while (activeVoices.size >= MAX_POLYPHONY && voiceOrder.length > 0) {
      const oldestKey = voiceOrder.shift();
      const oldest = activeVoices.get(oldestKey);
      if (oldest) {
        activeVoices.delete(oldestKey);
        chokeVoice(oldest, startTime, true);
      }
    }

    const shiftedMidi = clamp(midiKey + params.octave * 12, 12, 108, midiKey);
    const freq = TR808.midiToFreq(shiftedMidi);
    const sr = audioCtx.sampleRate;

    const oscs = createOscPair(audioCtx, freq, startTime);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(params.resonance, startTime);

    const ampGain = audioCtx.createGain();
    const chokeGain = audioCtx.createGain();
    chokeGain.gain.setValueAtTime(1, startTime);

    // Two phase-aligned oscillators sum to unity, so scale each oscillator share by 0.5
    const peakGain = Math.max(EPS, 0.30 * vel * 0.5);
    const sustainGain = Math.max(EPS, peakGain * params.sustain);
    const atk = params.attack;
    const dec = params.decay;

    ampGain.gain.setValueAtTime(EPS, startTime);
    ampGain.gain.linearRampToValueAtTime(peakGain, startTime + atk);
    ampGain.gain.exponentialRampToValueAtTime(sustainGain, startTime + atk + dec);

    const baseCutoff = clampCutoff(params.cutoff, sr);
    const peakCutoff = computePeakCutoff(baseCutoff, params.envMod, sr, 4.0);
    const sustainCutoff = clampCutoff(
      baseCutoff * Math.pow(peakCutoff / baseCutoff, params.sustain * 0.45),
      sr
    );

    filter.frequency.setValueAtTime(baseCutoff, startTime);
    if (peakCutoff > baseCutoff + 1) {
      filter.frequency.exponentialRampToValueAtTime(peakCutoff, startTime + atk);
      filter.frequency.exponentialRampToValueAtTime(sustainCutoff, startTime + atk + dec);
    }

    oscs[0].connect(filter);
    oscs[1].connect(filter);
    filter.connect(ampGain);
    ampGain.connect(chokeGain);
    chokeGain.connect(keyboardGain);

    const voice = {
      midiKey,
      oscs,
      filter,
      ampGain,
      chokeGain,
      startTime,
      baseCutoff,
      choked: false,
      stopScheduled: false,
      released: false,
    };

    oscs[0].onended = () => {
      safeDisconnect([oscs[0], oscs[1], filter, ampGain, chokeGain]);
    };

    oscs[0].start(startTime);
    oscs[1].start(startTime);

    activeVoices.set(midiKey, voice);
    voiceOrder.push(midiKey);
    return voice;
  }

  function noteOff(midiNote, time) {
    if (!ctx) return;
    const midiKey = Number.isFinite(Number(midiNote)) ? Math.round(Number(midiNote)) : 60;
    const voice = activeVoices.get(midiKey);
    if (!voice) return;

    // Immediately remove from active map so rapid retriggers never rely on onended
    activeVoices.delete(midiKey);
    removeFromOrder(midiKey);
    voice.released = true;

    const relTime = Math.max(resolveTime(ctx, time), voice.startTime);
    const rel = params.release;
    const relTau = Math.max(0.005, rel / 4.8);
    const fadeStart = relTime + rel;
    const stopAt = fadeStart + STOP_TAIL_SEC;

    // Amplitude release from current level down to near-zero, then smooth choke tail to 0
    const gParam = voice.ampGain.gain;
    if (typeof gParam.cancelAndHoldAtTime === 'function') {
      gParam.cancelAndHoldAtTime(relTime);
    } else {
      gParam.cancelScheduledValues(relTime);
      if (relTime <= ctx.currentTime + 0.001) {
        gParam.setValueAtTime(Math.max(EPS, gParam.value), relTime);
      }
    }
    gParam.setTargetAtTime(EPS, relTime, relTau);

    // Filter release back to base cutoff
    const fParam = voice.filter.frequency;
    const baseCutoff = clampCutoff(params.cutoff, ctx.sampleRate);
    if (typeof fParam.cancelAndHoldAtTime === 'function') {
      fParam.cancelAndHoldAtTime(relTime);
    } else {
      fParam.cancelScheduledValues(relTime);
      if (relTime <= ctx.currentTime + 0.001) {
        fParam.setValueAtTime(clampCutoff(fParam.value, ctx.sampleRate), relTime);
      }
    }
    fParam.setTargetAtTime(baseCutoff, relTime, relTau);

    // Clean fade to exact zero before stopping oscillators
    voice.chokeGain.gain.cancelScheduledValues(fadeStart);
    voice.chokeGain.gain.setValueAtTime(1, fadeStart);
    voice.chokeGain.gain.linearRampToValueAtTime(0, fadeStart + 0.022);

    if (!voice.stopScheduled) {
      voice.stopScheduled = true;
      for (let i = 0; i < voice.oscs.length; i++) {
        try {
          voice.oscs[i].stop(stopAt);
        } catch (_err) {
          // Ignore if oscillator already stopped
        }
      }
    }
  }

  function allNotesOff(time) {
    if (!ctx || activeVoices.size === 0) return;
    const keys = Array.from(activeVoices.keys());
    for (let i = 0; i < keys.length; i++) {
      noteOff(keys[i], time);
    }
  }

  function triggerNote(midiNote, time, durationSec, velocity, accent, slide) {
    if (bassMuted) return null;
    const audioCtx = ensureBuses();
    const sr = audioCtx.sampleRate;
    const startTime = resolveTime(audioCtx, time);
    const dur = clamp(durationSec, 0.015, 8.0, 0.16);
    const vel = clamp(velocity, 0.05, 1.0, 0.9);
    const isAccent = Boolean(accent);
    const isSlide = Boolean(slide);

    const targetMidi = clamp(midiNote, 12, 108, 36);
    const targetFreq = TR808.midiToFreq(targetMidi);

    // Choke previous bass note gently if it would overlap (never call stop() twice)
    if (lastBassVoice && lastBassVoice.stopAt > startTime) {
      chokeVoice(lastBassVoice, startTime, false);
    }

    const canSlide =
      isSlide &&
      lastBassFreq > 0 &&
      startTime >= lastBassStartTime &&
      startTime - lastBassStartTime <= 2.5 &&
      Math.abs(lastBassFreq - targetFreq) > 0.01;

    const initialFreq = canSlide ? lastBassFreq : targetFreq;
    const oscs = createOscPair(audioCtx, initialFreq, startTime);

    if (canSlide) {
      const slideTime = Math.min(0.085, Math.max(0.025, dur * 0.45));
      oscs[0].frequency.exponentialRampToValueAtTime(targetFreq, startTime + slideTime);
      oscs[1].frequency.exponentialRampToValueAtTime(targetFreq, startTime + slideTime);
    }

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    const qBoost = isAccent ? Math.min(25, params.resonance * 1.28 + 1.8) : params.resonance;
    filter.Q.setValueAtTime(qBoost, startTime);

    const ampGain = audioCtx.createGain();
    const chokeGain = audioCtx.createGain();
    chokeGain.gain.setValueAtTime(1, startTime);

    const atk = params.attack;
    const dec = params.decay;
    const sus = params.sustain;
    const rel = params.release;

    // Two oscillators sum to unity, so divide peak by 2
    const accentAmp = isAccent ? 1.24 : 1.0;
    const peakGain = Math.max(EPS, Math.min(0.65, 0.42 * vel * accentAmp) * 0.5);
    const sustainGain = Math.max(EPS, peakGain * sus);

    let releaseStart = startTime + dur;
    ampGain.gain.setValueAtTime(EPS, startTime);

    if (dur < atk) {
      // Short gate: ramp proportionally so envelope stays smooth without spikes
      const effAtk = Math.max(0.002, dur);
      const frac = atk > 0 ? effAtk / atk : 1;
      const peakAtGate = Math.max(EPS, peakGain * frac);
      releaseStart = startTime + effAtk;
      ampGain.gain.linearRampToValueAtTime(peakAtGate, releaseStart);
    } else if (dur < atk + dec) {
      // Gate ends mid-decay: ramp to exact interpolated point along decay curve
      const frac = dec > 0 ? (dur - atk) / dec : 1;
      const levelAtGate = Math.max(EPS, peakGain * Math.pow(sustainGain / peakGain, frac));
      ampGain.gain.linearRampToValueAtTime(peakGain, startTime + atk);
      ampGain.gain.exponentialRampToValueAtTime(levelAtGate, releaseStart);
    } else {
      ampGain.gain.linearRampToValueAtTime(peakGain, startTime + atk);
      ampGain.gain.exponentialRampToValueAtTime(sustainGain, startTime + atk + dec);
      ampGain.gain.setValueAtTime(sustainGain, releaseStart);
    }

    const releaseEnd = releaseStart + rel;
    const stopAt = releaseEnd + STOP_TAIL_SEC;
    ampGain.gain.exponentialRampToValueAtTime(EPS, releaseEnd);
    ampGain.gain.linearRampToValueAtTime(0, stopAt - 0.005);

    // Filter envelope with classic resonant Acid Bass squelch on accent
    const baseCutoff = clampCutoff(params.cutoff, sr);
    const effEnvMod = isAccent ? Math.min(1.42, params.envMod + 0.36) : params.envMod;
    const peakCutoff = computePeakCutoff(baseCutoff, effEnvMod, sr, 4.1);
    const sustainCutoff = clampCutoff(
      baseCutoff * Math.pow(peakCutoff / baseCutoff, sus * 0.25),
      sr
    );
    const fAtk = Math.max(0.002, Math.min(atk, dur));
    const fDec = isAccent ? Math.max(0.03, dec * 0.82) : dec;

    filter.frequency.setValueAtTime(baseCutoff, startTime);
    if (peakCutoff > baseCutoff + 1) {
      if (dur < atk + fDec && dur > atk) {
        const frac = fDec > 0 ? (dur - atk) / fDec : 1;
        const cutAtGate = clampCutoff(
          peakCutoff * Math.pow(sustainCutoff / peakCutoff, frac),
          sr
        );
        filter.frequency.exponentialRampToValueAtTime(peakCutoff, startTime + atk);
        filter.frequency.exponentialRampToValueAtTime(cutAtGate, releaseStart);
      } else if (dur <= atk) {
        const frac = atk > 0 ? Math.min(1, dur / atk) : 1;
        const cutAtGate = clampCutoff(
          baseCutoff * Math.pow(peakCutoff / baseCutoff, frac),
          sr
        );
        filter.frequency.exponentialRampToValueAtTime(cutAtGate, releaseStart);
      } else {
        filter.frequency.exponentialRampToValueAtTime(peakCutoff, startTime + fAtk);
        filter.frequency.exponentialRampToValueAtTime(sustainCutoff, startTime + fAtk + fDec);
        filter.frequency.setValueAtTime(sustainCutoff, releaseStart);
      }
      filter.frequency.exponentialRampToValueAtTime(baseCutoff, releaseEnd);
    }

    oscs[0].connect(filter);
    oscs[1].connect(filter);
    filter.connect(ampGain);
    ampGain.connect(chokeGain);
    chokeGain.connect(bassGain);

    const voice = {
      oscs,
      filter,
      ampGain,
      chokeGain,
      startTime,
      stopAt,
      choked: false,
      stopScheduled: true,
    };

    oscs[0].onended = () => {
      if (lastBassVoice === voice) lastBassVoice = null;
      safeDisconnect([oscs[0], oscs[1], filter, ampGain, chokeGain]);
    };

    oscs[0].start(startTime);
    oscs[1].start(startTime);
    oscs[0].stop(stopAt);
    oscs[1].stop(stopAt);

    lastBassVoice = voice;
    lastBassFreq = targetFreq;
    lastBassStartTime = startTime;
    return voice;
  }

  function applyWaveformLive() {
    activeVoices.forEach((voice) => {
      for (let i = 0; i < voice.oscs.length; i++) {
        voice.oscs[i].type = params.waveform;
      }
    });
    if (lastBassVoice && !lastBassVoice.choked) {
      for (let i = 0; i < lastBassVoice.oscs.length; i++) {
        lastBassVoice.oscs[i].type = params.waveform;
      }
    }
  }

  function applyCutoffLive() {
    if (!ctx) return;
    const clamped = clampCutoff(params.cutoff, ctx.sampleRate);
    activeVoices.forEach((voice) => {
      voice.baseCutoff = clamped;
      smoothAudioParam(voice.filter.frequency, clamped, ctx, 0.015);
    });
    if (lastBassVoice && !lastBassVoice.choked) {
      smoothAudioParam(lastBassVoice.filter.frequency, clamped, ctx, 0.015);
    }
  }

  function applyResonanceLive() {
    if (!ctx) return;
    activeVoices.forEach((voice) => {
      smoothAudioParam(voice.filter.Q, params.resonance, ctx, 0.015);
    });
    if (lastBassVoice && !lastBassVoice.choked) {
      smoothAudioParam(lastBassVoice.filter.Q, params.resonance, ctx, 0.015);
    }
  }

  function applyDetuneLive() {
    if (!ctx) return;
    const halfDetune = params.detune * 0.5;
    activeVoices.forEach((voice) => {
      smoothAudioParam(voice.oscs[0].detune, -halfDetune, ctx, 0.015);
      smoothAudioParam(voice.oscs[1].detune, halfDetune, ctx, 0.015);
    });
    if (lastBassVoice && !lastBassVoice.choked) {
      smoothAudioParam(lastBassVoice.oscs[0].detune, -halfDetune, ctx, 0.015);
      smoothAudioParam(lastBassVoice.oscs[1].detune, halfDetune, ctx, 0.015);
    }
  }

  function setWaveform(wf) {
    params.waveform = normalizeWaveform(wf, params.waveform);
    applyWaveformLive();
    return params.waveform;
  }

  function setCutoff(hz) {
    params.cutoff = clamp(hz, 80, 12000, params.cutoff);
    applyCutoffLive();
    return params.cutoff;
  }

  function setResonance(q) {
    params.resonance = clamp(q, 0.5, 22, params.resonance);
    applyResonanceLive();
    return params.resonance;
  }

  function setEnvMod(amount) {
    params.envMod = clamp(amount, 0, 1, params.envMod);
    return params.envMod;
  }

  function setADSR(adsr) {
    if (!adsr || typeof adsr !== 'object') return;
    if (adsr.attack !== undefined) {
      params.attack = clamp(adsr.attack, 0.002, 2.0, params.attack);
    }
    if (adsr.decay !== undefined) {
      params.decay = clamp(adsr.decay, 0.02, 2.0, params.decay);
    }
    if (adsr.sustain !== undefined) {
      params.sustain = clamp(adsr.sustain, 0, 1, params.sustain);
    }
    if (adsr.release !== undefined) {
      params.release = clamp(adsr.release, 0.02, 2.5, params.release);
    }
  }

  function setVolume(v) {
    params.volume = clamp(v, 0, 1.2, params.volume);
    if (synthMasterGain && ctx) {
      smoothAudioParam(synthMasterGain.gain, params.volume, ctx, 0.012);
    }
    return params.volume;
  }

  function setBassVolume(v) {
    bassVolume = clamp(v, 0, 1.2, bassVolume);
    if (bassGain && ctx && !bassMuted) {
      smoothAudioParam(bassGain.gain, bassVolume, ctx, 0.012);
    }
    return bassVolume;
  }

  function setBassMuted(muted) {
    bassMuted = Boolean(muted);
    if (bassGain && ctx) {
      smoothAudioParam(bassGain.gain, bassMuted ? 0 : bassVolume, ctx, 0.008);
    }
    return bassMuted;
  }

  function setReverb(v) {
    params.reverb = clamp(v, 0, 0.6, params.reverb);
    if (reverbSendGain && ctx) {
      smoothAudioParam(reverbSendGain.gain, params.reverb, ctx, 0.015);
    }
    return params.reverb;
  }

  function setParam(key, value) {
    switch (key) {
      case 'waveform':
        return setWaveform(value);
      case 'cutoff':
        return setCutoff(value);
      case 'resonance':
        return setResonance(value);
      case 'envMod':
        return setEnvMod(value);
      case 'attack':
        params.attack = clamp(value, 0.002, 2.0, params.attack);
        return params.attack;
      case 'decay':
        params.decay = clamp(value, 0.02, 2.0, params.decay);
        return params.decay;
      case 'sustain':
        params.sustain = clamp(value, 0, 1, params.sustain);
        return params.sustain;
      case 'release':
        params.release = clamp(value, 0.02, 2.5, params.release);
        return params.release;
      case 'volume':
        return setVolume(value);
      case 'detune':
        params.detune = clamp(value, 0, 25, params.detune);
        applyDetuneLive();
        return params.detune;
      case 'reverb':
        return setReverb(value);
      case 'octave':
        params.octave = Math.round(clamp(value, -2, 2, params.octave));
        return params.octave;
      case 'bassVolume':
        return setBassVolume(value);
      case 'bassMuted':
        return setBassMuted(value);
      default:
        return undefined;
    }
  }

  function setParams(partial) {
    if (!partial || typeof partial !== 'object') return getParams();
    const keys = Object.keys(partial);
    for (let i = 0; i < keys.length; i++) {
      setParam(keys[i], partial[keys[i]]);
    }
    return getParams();
  }

  function getParams() {
    return Object.assign({}, params);
  }

  return {
    noteOn,
    noteOff,
    allNotesOff,
    triggerNote,
    setWaveform,
    setCutoff,
    setResonance,
    setEnvMod,
    setADSR,
    setVolume,
    setBassVolume,
    getBassVolume: () => bassVolume,
    setBassMuted,
    isBassMuted: () => bassMuted,
    setReverb,
    setParam,
    setParams,
    getParams,
    getActiveNoteCount: () => activeVoices.size,
    midiToFreq: TR808.midiToFreq,
  };
};
