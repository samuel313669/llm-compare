import { createRng } from '../timeline.js';

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates deterministic shared noise & impulse buffers per AudioContext so
 * offline WAV export and live playback never call Math.random() and run super fast.
 */
export function createAudioBuses(ctx) {
  const sampleRate = ctx.sampleRate;
  const rng = createRng(99991);

  // Master compressor to prevent clipping when all 23 bells or ensemble peak
  const master = ctx.createGain();
  master.gain.value = 0.84;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.14;

  master.connect(comp);
  comp.connect(ctx.destination);

  // Shared 1.2s stereo reverb impulse
  const revLen = Math.floor(sampleRate * 1.25);
  const revBuf = ctx.createBuffer(2, revLen, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = revBuf.getChannelData(ch);
    for (let i = 0; i < revLen; i++) {
      const env = Math.pow(1 - i / revLen, 2.6);
      data[i] = (rng() * 2 - 1) * env;
    }
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = revBuf;
  const revGain = ctx.createGain();
  revGain.gain.value = 0.24;
  reverb.connect(revGain);
  revGain.connect(master);

  // Shared 1.0s white noise buffer for snares, hi-hats, wind, spray, rain, vinyl crackle
  const noiseLen = Math.floor(sampleRate * 1.0);
  const noiseBuf = ctx.createBuffer(1, noiseLen, sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    nd[i] = rng() * 2 - 1;
  }

  return { master, reverb, noiseBuf, comp };
}

/**
 * Safe start/stop wrapper with node tracking for instant seek cancellation.
 */
function trackNode(tracker, node, startAt, stopAt) {
  node.start(Math.max(0, startAt));
  if (stopAt !== undefined) {
    node.stop(Math.max(startAt + 0.01, stopAt));
  }
  if (tracker) tracker.add(node);
}

/**
 * Clean envelope note synthesizer supporting multiple procedural timbres.
 */
export function playTone(ctx, buses, tracker, {
  time,
  dur = 0.35,
  freq = 440,
  endFreq = null,
  type = 'triangle',
  gain = 0.18,
  attack = 0.012,
  decay = 0.18,
  filterFreq = null,
  filterType = 'lowpass',
  filterQ = 1.2,
  pan = 0,
  wet = 0.18,
  detune = 0,
}) {
  if (dur <= 0 || gain <= 0 || freq <= 15) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), time + dur);
  }
  if (detune) {
    osc.detune.setValueAtTime(detune, time);
  }

  const env = ctx.createGain();
  const peak = gain;
  const atkEnd = time + Math.min(attack, dur * 0.45);
  const relStart = Math.max(atkEnd, time + dur - Math.min(decay, dur * 0.6));
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, atkEnd);
  env.gain.setValueAtTime(peak * 0.78, relStart);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

  let tail = env;
  if (filterFreq) {
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, time);
    flt.Q.setValueAtTime(filterQ, time);
    osc.connect(flt);
    flt.connect(env);
  } else {
    osc.connect(env);
  }

  if (pan !== 0 && ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), time);
    tail.connect(panner);
    tail = panner;
  }

  tail.connect(buses.master);
  if (wet > 0) {
    const wg = ctx.createGain();
    wg.gain.value = wet;
    tail.connect(wg);
    wg.connect(buses.reverb);
  }

  trackNode(tracker, osc, time, time + dur + 0.05);
}

/**
 * Rich acoustic / felt piano note (fundamental + 2nd + 3rd harmonic partial decay).
 */
export function playPiano(ctx, buses, tracker, { time, dur = 0.5, midi = 62, gain = 0.2, felt = false, pan = 0, wet = 0.26 }) {
  const f = midiToFreq(midi);
  playTone(ctx, buses, tracker, {
    time, dur, freq: f, type: 'triangle', gain,
    attack: felt ? 0.025 : 0.008, decay: dur * 0.75,
    filterFreq: felt ? 1400 : 3800, pan, wet,
  });
  playTone(ctx, buses, tracker, {
    time, dur: dur * 0.65, freq: f * 2, type: 'sine', gain: gain * (felt ? 0.22 : 0.38),
    attack: 0.006, decay: dur * 0.5, pan, wet: wet * 0.5,
  });
}

/**
 * Plucked string (Guqin / Shamisen / Ukulele / Harp).
 */
export function playPluck(ctx, buses, tracker, { time, dur = 0.45, midi = 62, endMidi = null, gain = 0.2, style = 'harp', pan = 0 }) {
  const f = midiToFreq(midi);
  const ef = endMidi ? midiToFreq(endMidi) : null;
  if (style === 'shamisen') {
    playTone(ctx, buses, tracker, { time, dur: Math.min(0.28, dur), freq: f, type: 'sawtooth', gain: gain * 0.85, attack: 0.003, decay: 0.18, filterFreq: 2600, filterQ: 2.8, pan, wet: 0.14 });
    playTone(ctx, buses, tracker, { time, dur: 0.05, freq: 1800, endFreq: 500, type: 'triangle', gain: gain * 0.35, attack: 0.002, decay: 0.04, pan, wet: 0 });
  } else if (style === 'guqin') {
    playTone(ctx, buses, tracker, { time, dur: dur * 1.4, freq: f, endFreq: ef, type: 'triangle', gain, attack: 0.015, decay: dur * 1.1, filterFreq: 1650, pan, wet: 0.42 });
    playTone(ctx, buses, tracker, { time, dur: dur * 0.9, freq: f * 2, endFreq: ef ? ef * 2 : null, type: 'sine', gain: gain * 0.35, attack: 0.01, decay: dur * 0.6, pan, wet: 0.4 });
  } else {
    playTone(ctx, buses, tracker, { time, dur, freq: f, type: 'triangle', gain, attack: 0.004, decay: dur * 0.85, filterFreq: 2800, pan, wet: 0.3 });
  }
}

/**
 * Filtered noise burst (snare, hi-hat, vinyl crackle, rain, spray aerosol, wind whoosh).
 */
export function playNoise(ctx, buses, tracker, {
  time,
  dur = 0.15,
  gain = 0.12,
  filterFreq = 2400,
  filterType = 'bandpass',
  filterQ = 1.5,
  attack = 0.004,
  pan = 0,
  wet = 0.1,
}) {
  const src = ctx.createBufferSource();
  src.buffer = buses.noiseBuf;
  src.loop = true;

  const flt = ctx.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(filterFreq, time);
  flt.Q.setValueAtTime(filterQ, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(gain, time + Math.min(attack, dur * 0.35));
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.02);

  src.connect(flt);
  flt.connect(env);

  let tail = env;
  if (pan !== 0 && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(pan, time);
    env.connect(p);
    tail = p;
  }
  tail.connect(buses.master);
  if (wet > 0) {
    const wg = ctx.createGain();
    wg.gain.value = wet;
    tail.connect(wg);
    wg.connect(buses.reverb);
  }
  trackNode(tracker, src, time, time + dur + 0.03);
}

/**
 * Drum kit primitives (kick, snare, hat, woodblock, taiko, chain tick).
 */
export function playKick(ctx, buses, tracker, { time, gain = 0.42, pitch = 135, endPitch = 46, dur = 0.22 }) {
  playTone(ctx, buses, tracker, {
    time, dur, freq: pitch, endFreq: endPitch,
    type: 'sine', gain, attack: 0.003, decay: dur * 0.9, wet: 0.04,
  });
}

export function playSnare(ctx, buses, tracker, { time, gain = 0.22, bright = 2400 }) {
  playTone(ctx, buses, tracker, { time, dur: 0.11, freq: 195, endFreq: 110, type: 'triangle', gain: gain * 0.8, attack: 0.002, decay: 0.09, wet: 0.08 });
  playNoise(ctx, buses, tracker, { time, dur: 0.14, gain: gain * 0.9, filterFreq: bright, filterType: 'highpass', wet: 0.14 });
}

export function playHat(ctx, buses, tracker, { time, gain = 0.08, dur = 0.045, pan = 0.15 }) {
  playNoise(ctx, buses, tracker, { time, dur, gain, filterFreq: 7500, filterType: 'highpass', filterQ: 0.8, pan, wet: 0.05 });
}

export function playWoodblock(ctx, buses, tracker, { time, freq = 860, gain = 0.22 }) {
  playTone(ctx, buses, tracker, { time, dur: 0.08, freq, endFreq: freq * 0.94, type: 'sine', gain, attack: 0.002, decay: 0.06, wet: 0.12 });
}

export function playChainTick(ctx, buses, tracker, { time, gain = 0.055 }) {
  playNoise(ctx, buses, tracker, { time, dur: 0.025, gain, filterFreq: 4800, filterType: 'bandpass', filterQ: 4.5, pan: -0.1, wet: 0.04 });
}

/**
 * Brass Bicycle Bell (inharmonic FM-like dual partials — used for signature chimes and Finale choir!).
 */
export function playBikeBell(ctx, buses, tracker, { time, baseFreq = 1980, gain = 0.18, pan = 0, dur = 0.72 }) {
  playTone(ctx, buses, tracker, { time, dur, freq: baseFreq, type: 'sine', gain, attack: 0.002, decay: dur * 0.9, pan, wet: 0.3 });
  playTone(ctx, buses, tracker, { time, dur: dur * 0.7, freq: baseFreq * 2.02, type: 'sine', gain: gain * 0.55, attack: 0.002, decay: dur * 0.65, pan, wet: 0.25 });
  playTone(ctx, buses, tracker, { time, dur: dur * 0.35, freq: baseFreq * 3.17, type: 'sine', gain: gain * 0.25, attack: 0.002, decay: dur * 0.3, pan, wet: 0.2 });
}
