import { BUILTIN_TRACKS, RPM_MODES } from './config.js';

// ============================================================================
// Private Module Helpers (prefixed with _aud to avoid single-file bundle clashes)
// ============================================================================

const _audCRACKLE_DURATION = 8.0; // 8-second seamless stereo vinyl surface buffer
const _audCRACKLE_MAX_GAIN = 0.42;
const _audLOOKAHEAD_SEC = 0.125;
const _audSCHEDULER_MS = 30;

function _audClamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function _audMidiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function _audMulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _audMakeSoftClipCurve(drive = 1.65, samples = 2048) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Gentle asymmetric warm tape saturation (subtle 2nd-harmonic warmth)
    curve[i] = Math.tanh(drive * (x + 0.04 * x * x)) / norm;
  }
  return curve;
}

function _audCreateNoiseBuffer(ctx, durationSec = 2.0, seed = 1337) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  const rand = _audMulberry32(seed);
  for (let i = 0; i < len; i++) {
    data[i] = rand() * 2 - 1;
  }
  return buffer;
}

/**
 * Synthesizes a lush, warm stereo room reverb impulse response (high-damped, velvety).
 */
function _audCreateReverbIR(ctx, durationSec = 2.15, decay = 2.75) {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * durationSec));
  const ir = ctx.createBuffer(2, length, sr);
  const randL = _audMulberry32(7103);
  const randR = _audMulberry32(9281);

  for (let ch = 0; ch < 2; ch++) {
    const out = ir.getChannelData(ch);
    const rand = ch === 0 ? randL : randR;
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Smooth early-reflection swell + warm exponential tail
      const attack = Math.min(1, i / (sr * 0.014));
      const env = attack * Math.pow(1 - t, decay);
      const white = rand() * 2 - 1;
      // Progressive low-pass damping so higher frequencies decay faster like a wooden studio room
      const dampCoeff = 0.24 - 0.15 * t;
      lp += dampCoeff * (white - lp);
      lp2 += (dampCoeff * 0.85) * (lp - lp2);
      out[i] = lp2 * env * 0.85;
    }
  }
  return ir;
}

/**
 * Generates an 8-second seamless stereo vinyl surface noise buffer:
 * - Warm pink/brown-shaped continuous groove hiss ("沙沙")
 * - Subtle platter revolution cyclic swish & warm sub-rumble
 * - Realistic sparse stochastic micro-crackles & dusty warm pops ("噼啪")
 */
function _audCreateCrackleBuffer(ctx) {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * _audCRACKLE_DURATION);
  const buffer = ctx.createBuffer(2, length, sr);
  const rand = _audMulberry32(42073);

  const chL = buffer.getChannelData(0);
  const chR = buffer.getChannelData(1);

  // 1. Continuous warm groove hiss + subtle cyclic platter swish & rumble
  // Paul Kellet pink noise filters per channel + shared mono vinyl body
  let b0L = 0, b1L = 0, b2L = 0, b3L = 0, b4L = 0, b5L = 0, b6L = 0;
  let b0R = 0, b1R = 0, b2R = 0, b3R = 0, b4R = 0, b5R = 0, b6R = 0;
  let lpL = 0, lpR = 0, hpL = 0, hpR = 0;
  let rumbleLp = 0;

  // 4 cycles across 8.0s = 0.50 Hz (seamless loop, matches ~33⅓ RPM cadence)
  const twoPiRev = (Math.PI * 2 * 4) / length;
  const twoPiSub = (Math.PI * 2 * 38) / sr;

  for (let i = 0; i < length; i++) {
    const wShared = rand() * 2 - 1;
    const wL = wShared * 0.36 + (rand() * 2 - 1) * 0.64;
    const wR = wShared * 0.36 + (rand() * 2 - 1) * 0.64;

    b0L = 0.99886 * b0L + wL * 0.0555179;
    b1L = 0.99332 * b1L + wL * 0.0750759;
    b2L = 0.96900 * b2L + wL * 0.1538520;
    b3L = 0.86650 * b3L + wL * 0.3104856;
    b4L = 0.55000 * b4L + wL * 0.5329522;
    b5L = -0.7616 * b5L - wL * 0.0168980;
    const pinkL = (b0L + b1L + b2L + b3L + b4L + b5L + b6L + wL * 0.5362) * 0.055;
    b6L = wL * 0.115926;

    b0R = 0.99886 * b0R + wR * 0.0555179;
    b1R = 0.99332 * b1R + wR * 0.0750759;
    b2R = 0.96900 * b2R + wR * 0.1538520;
    b3R = 0.86650 * b3R + wR * 0.3104856;
    b4R = 0.55000 * b4R + wR * 0.5329522;
    b5R = -0.7616 * b5R - wR * 0.0168980;
    const pinkR = (b0R + b1R + b2R + b3R + b4R + b5R + b6R + wR * 0.5362) * 0.055;
    b6R = wR * 0.115926;

    // Gentle band-shaping for warm silk hiss (~140 Hz - 4.4 kHz)
    lpL += 0.36 * (pinkL - lpL);
    lpR += 0.36 * (pinkR - lpR);
    hpL += 0.018 * (lpL - hpL);
    hpR += 0.018 * (lpR - hpR);

    const revWave = 0.84 + 0.16 * Math.sin(twoPiRev * i + 0.4);
    const revThumpEnv = Math.pow(Math.max(0, Math.sin(twoPiRev * i * 0.5)), 24);

    // Subtle warm motor/platter low rumble
    rumbleLp += 0.0085 * (wShared - rumbleLp);
    const rumble = (rumbleLp * 0.24 + Math.sin(twoPiSub * i) * 0.014 * revThumpEnv);

    chL[i] = (lpL - hpL) * 0.58 * revWave + rumble;
    chR[i] = (lpR - hpR) * 0.58 * revWave + rumble * 0.96;
  }

  // Seamless boundary crossfade on continuous hiss bed (first/last 140ms)
  const xfade = Math.min(Math.floor(sr * 0.14), Math.floor(length / 8));
  for (let i = 0; i < xfade; i++) {
    const a = i / xfade;
    const endIdx = length - xfade + i;
    const blendL = chL[endIdx] * (1 - a) + chL[i] * a;
    const blendR = chR[endIdx] * (1 - a) + chR[i] * a;
    chL[i] = blendL;
    chR[i] = blendR;
    chL[endIdx] = blendL;
    chR[endIdx] = blendR;
  }

  // Helper to stamp a damped dusty vinyl tick/pop cleanly with wrap-around
  const addImpulse = (centerIdx, amp, durMs, freqHz, pan, polarity) => {
    const samples = Math.max(8, Math.floor((durMs / 1000) * sr));
    const gainL = Math.cos((pan + 1) * Math.PI * 0.25);
    const gainR = Math.sin((pan + 1) * Math.PI * 0.25);
    const omega = (Math.PI * 2 * freqHz) / sr;
    const decayRate = 5.4 / samples;
    for (let k = 0; k < samples; k++) {
      const idx = (centerIdx + k) % length;
      const attack = k < 3 ? (k + 1) / 3 : 1;
      const env = attack * Math.exp(-k * decayRate);
      // Asymmetric sharp impulse + warm damped dust resonance
      const body = polarity * (0.55 * Math.cos(omega * k) + 0.45 * Math.exp(-k * 0.55));
      const sample = body * env * amp;
      chL[idx] += sample * gainL;
      chR[idx] += sample * gainR;
    }
  };

  // 2. Micro-dust crackles ("沙沙/细碎噼啪"): ~62 delicate ticks across 8s
  for (let n = 0; n < 62; n++) {
    const pos = Math.floor(rand() * length);
    const amp = 0.09 + rand() * 0.16;
    const durMs = 0.45 + rand() * 0.85;
    const freqHz = 2100 + rand() * 3400;
    const pan = (rand() * 2 - 1) * 0.82;
    const pol = rand() > 0.45 ? 1 : -1;
    addImpulse(pos, amp, durMs, freqHz, pan, pol);
  }

  // 3. Warm dusty vinyl pops ("噼啪"): ~17 warmer, richer vinyl pops across 8s
  for (let n = 0; n < 17; n++) {
    const pos = Math.floor(rand() * length);
    const amp = 0.22 + rand() * 0.28;
    const durMs = 1.2 + rand() * 2.1;
    const freqHz = 950 + rand() * 1900;
    const pan = (rand() * 2 - 1) * 0.7;
    const pol = rand() > 0.5 ? 1 : -1;
    addImpulse(pos, amp, durMs, freqHz, pan, pol);
    // Occasional double-grain micro-pop right after
    if (rand() > 0.55) {
      addImpulse(pos + Math.floor(sr * (0.008 + rand() * 0.018)), amp * 0.48, durMs * 0.65, freqHz * 1.4, pan * 0.9, -pol);
    }
  }

  // 4. Cozy signature wax clicks (5 subtle warm clicks spaced cleanly)
  for (let n = 0; n < 5; n++) {
    const pos = Math.floor(((n + 0.18 + rand() * 0.6) / 5) * length);
    const amp = 0.36 + rand() * 0.2;
    const pan = (rand() * 2 - 1) * 0.55;
    addImpulse(pos, amp, 2.4 + rand() * 1.2, 1350 + rand() * 750, pan, 1);
  }

  // Soft-limit safety clamp so buffer never clips
  for (let i = 0; i < length; i++) {
    chL[i] = Math.tanh(chL[i] * 1.15) * 0.88;
    chR[i] = Math.tanh(chR[i] * 1.15) * 0.88;
  }

  return buffer;
}

// ============================================================================
// Built-In Lo-Fi Jazz / Bossa / Neo-Soul Track Compositions
// ============================================================================

const _audTRACK_COMPOSITIONS = [
  // --------------------------------------------------------------------------
  // Track 0: "Midnight Walnut" — 74 BPM Warm Late-Night Lo-Fi Rhodes Jazz
  // A: Dm9 -> G13 -> Cmaj9 -> A7alt | B: Bbmaj9 -> A7b13 -> Dm9 -> Em7b5 A7alt
  // --------------------------------------------------------------------------
  {
    id: 'midnight-walnut',
    bpm: 74,
    swing: 0.17,
    wowDepth: 4.4,
    style: 'lofi-jazz',
    totalBarsApprox: 30,
    sectionA: [
      { events: [{ step: 0, bass: 38, chord: [53, 57, 60, 64] }] }, // Dm9
      { events: [{ step: 0, bass: 43, chord: [53, 57, 59, 64] }] }, // G13
      { events: [{ step: 0, bass: 36, chord: [52, 55, 59, 62] }] }, // Cmaj9
      { events: [{ step: 0, bass: 45, chord: [55, 58, 61, 65] }] }, // A7alt
    ],
    sectionB: [
      { events: [{ step: 0, bass: 46, chord: [53, 57, 60, 62] }] }, // Bbmaj9
      { events: [{ step: 0, bass: 45, chord: [55, 57, 61, 65] }] }, // A7b13
      { events: [{ step: 0, bass: 38, chord: [53, 57, 60, 64] }] }, // Dm9
      {
        events: [
          { step: 0, bass: 40, chord: [55, 58, 62, 64] }, // Em7b5
          { step: 8, bass: 45, chord: [55, 58, 61, 65] }, // A7alt
        ],
      },
    ],
    // 4-bar phrase schedule across the 96s track
    form: [
      { sec: 'A', drums: 'intro', melody: null, compVel: 0.84 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.94 },
      { sec: 'B', drums: 'full', melody: 'B1', compVel: 0.96 },
      { sec: 'A', drums: 'full', melody: 'A2', compVel: 0.95 },
      { sec: 'B', drums: 'full', melody: 'B2', compVel: 0.98 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.92 },
      { sec: 'B', drums: 'soft', melody: 'B1', compVel: 0.85 },
      { sec: 'A', drums: 'outro', melody: 'A2', compVel: 0.72 },
    ],
    melodies: {
      A1: [
        { bar: 0, step: 2, midi: 69, dur: 4, vel: 0.78 },
        { bar: 0, step: 6, midi: 67, dur: 2, vel: 0.68 },
        { bar: 0, step: 8, midi: 65, dur: 4, vel: 0.74 },
        { bar: 0, step: 12, midi: 64, dur: 4, vel: 0.72 },
        { bar: 1, step: 2, midi: 62, dur: 2, vel: 0.65 },
        { bar: 1, step: 4, midi: 64, dur: 6, vel: 0.80 },
        { bar: 1, step: 12, midi: 67, dur: 4, vel: 0.74 },
        { bar: 2, step: 0, midi: 71, dur: 6, vel: 0.82 },
        { bar: 2, step: 6, midi: 69, dur: 2, vel: 0.68 },
        { bar: 2, step: 8, midi: 67, dur: 6, vel: 0.76 },
        { bar: 2, step: 14, midi: 64, dur: 2, vel: 0.64 },
        { bar: 3, step: 0, midi: 65, dur: 6, vel: 0.78 },
        { bar: 3, step: 8, midi: 64, dur: 4, vel: 0.70 },
        { bar: 3, step: 12, midi: 61, dur: 4, vel: 0.66 },
      ],
      A2: [
        { bar: 0, step: 0, midi: 62, dur: 4, vel: 0.72 },
        { bar: 0, step: 4, midi: 65, dur: 4, vel: 0.76 },
        { bar: 0, step: 8, midi: 69, dur: 4, vel: 0.82 },
        { bar: 0, step: 12, midi: 72, dur: 4, vel: 0.84 },
        { bar: 1, step: 0, midi: 71, dur: 6, vel: 0.80 },
        { bar: 1, step: 6, midi: 69, dur: 2, vel: 0.68 },
        { bar: 1, step: 8, midi: 64, dur: 8, vel: 0.74 },
        { bar: 2, step: 2, midi: 62, dur: 4, vel: 0.70 },
        { bar: 2, step: 6, midi: 64, dur: 2, vel: 0.66 },
        { bar: 2, step: 8, midi: 67, dur: 6, vel: 0.78 },
        { bar: 2, step: 14, midi: 69, dur: 2, vel: 0.70 },
        { bar: 3, step: 0, midi: 70, dur: 4, vel: 0.78 },
        { bar: 3, step: 4, midi: 67, dur: 4, vel: 0.72 },
        { bar: 3, step: 8, midi: 65, dur: 4, vel: 0.70 },
        { bar: 3, step: 12, midi: 64, dur: 4, vel: 0.66 },
      ],
      B1: [
        { bar: 0, step: 0, midi: 74, dur: 6, vel: 0.84 },
        { bar: 0, step: 6, midi: 72, dur: 2, vel: 0.70 },
        { bar: 0, step: 8, midi: 69, dur: 6, vel: 0.78 },
        { bar: 0, step: 14, midi: 65, dur: 2, vel: 0.64 },
        { bar: 1, step: 0, midi: 67, dur: 4, vel: 0.74 },
        { bar: 1, step: 4, midi: 65, dur: 4, vel: 0.72 },
        { bar: 1, step: 8, midi: 64, dur: 6, vel: 0.76 },
        { bar: 1, step: 14, midi: 61, dur: 2, vel: 0.64 },
        { bar: 2, step: 0, midi: 64, dur: 6, vel: 0.78 },
        { bar: 2, step: 6, midi: 65, dur: 2, vel: 0.70 },
        { bar: 2, step: 8, midi: 69, dur: 8, vel: 0.80 },
        { bar: 3, step: 0, midi: 67, dur: 4, vel: 0.74 },
        { bar: 3, step: 4, midi: 70, dur: 4, vel: 0.78 },
        { bar: 3, step: 8, midi: 69, dur: 4, vel: 0.74 },
        { bar: 3, step: 12, midi: 67, dur: 4, vel: 0.68 },
      ],
      B2: [
        { bar: 0, step: 2, midi: 69, dur: 6, vel: 0.78 },
        { bar: 0, step: 8, midi: 72, dur: 4, vel: 0.80 },
        { bar: 0, step: 12, midi: 74, dur: 4, vel: 0.84 },
        { bar: 1, step: 0, midi: 73, dur: 6, vel: 0.80 },
        { bar: 1, step: 6, midi: 69, dur: 2, vel: 0.68 },
        { bar: 1, step: 8, midi: 65, dur: 8, vel: 0.74 },
        { bar: 2, step: 2, midi: 69, dur: 4, vel: 0.76 },
        { bar: 2, step: 6, midi: 67, dur: 2, vel: 0.66 },
        { bar: 2, step: 8, midi: 65, dur: 4, vel: 0.72 },
        { bar: 2, step: 12, midi: 64, dur: 4, vel: 0.68 },
        { bar: 3, step: 0, midi: 62, dur: 6, vel: 0.72 },
        { bar: 3, step: 8, midi: 61, dur: 6, vel: 0.68 },
        { bar: 3, step: 14, midi: 64, dur: 2, vel: 0.64 },
      ],
    },
  },

  // --------------------------------------------------------------------------
  // Track 1: "Amber Rain in Kyoto" — 80 BPM Rainy Bossa-Nova Cafe Lo-Fi
  // A: Fmaj9 -> Em7 -> Dm9 -> Cmaj9 | B: Bm7b5 -> E7b9 -> Am9 -> Gm7 C13
  // --------------------------------------------------------------------------
  {
    id: 'amber-rain',
    bpm: 80,
    swing: 0.05,
    wowDepth: 2.8,
    style: 'bossa',
    totalBarsApprox: 32,
    sectionA: [
      { events: [{ step: 0, bass: 41, fifth: 48, chord: [52, 55, 57, 60] }] }, // Fmaj9
      { events: [{ step: 0, bass: 40, fifth: 47, chord: [50, 55, 59, 62] }] }, // Em7
      { events: [{ step: 0, bass: 38, fifth: 45, chord: [53, 57, 60, 64] }] }, // Dm9
      { events: [{ step: 0, bass: 36, fifth: 43, chord: [52, 55, 59, 62] }] }, // Cmaj9
    ],
    sectionB: [
      { events: [{ step: 0, bass: 47, fifth: 41, chord: [53, 57, 59, 62] }] }, // Bm7b5
      { events: [{ step: 0, bass: 40, fifth: 47, chord: [50, 56, 59, 65] }] }, // E7b9
      { events: [{ step: 0, bass: 45, fifth: 40, chord: [55, 59, 60, 64] }] }, // Am9
      {
        events: [
          { step: 0, bass: 43, fifth: 50, chord: [53, 57, 58, 62] }, // Gm9/7
          { step: 8, bass: 36, fifth: 43, chord: [52, 58, 62, 69] }, // C13
        ],
      },
    ],
    form: [
      { sec: 'A', drums: 'intro', melody: null, compVel: 0.84 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.94 },
      { sec: 'B', drums: 'full', melody: 'B1', compVel: 0.96 },
      { sec: 'A', drums: 'full', melody: 'A2', compVel: 0.95 },
      { sec: 'B', drums: 'full', melody: 'B2', compVel: 0.96 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.92 },
      { sec: 'B', drums: 'soft', melody: 'B1', compVel: 0.86 },
      { sec: 'A', drums: 'outro', melody: 'A2', compVel: 0.74 },
    ],
    melodies: {
      A1: [
        { bar: 0, step: 2, midi: 69, dur: 4, vel: 0.76 },
        { bar: 0, step: 6, midi: 67, dur: 4, vel: 0.72 },
        { bar: 0, step: 10, midi: 64, dur: 6, vel: 0.74 },
        { bar: 1, step: 2, midi: 67, dur: 4, vel: 0.74 },
        { bar: 1, step: 6, midi: 71, dur: 4, vel: 0.80 },
        { bar: 1, step: 10, midi: 69, dur: 4, vel: 0.74 },
        { bar: 1, step: 14, midi: 67, dur: 2, vel: 0.66 },
        { bar: 2, step: 0, midi: 65, dur: 6, vel: 0.76 },
        { bar: 2, step: 6, midi: 64, dur: 4, vel: 0.70 },
        { bar: 2, step: 10, midi: 60, dur: 6, vel: 0.72 },
        { bar: 3, step: 2, midi: 62, dur: 4, vel: 0.68 },
        { bar: 3, step: 6, midi: 64, dur: 6, vel: 0.76 },
        { bar: 3, step: 12, midi: 67, dur: 4, vel: 0.72 },
      ],
      A2: [
        { bar: 0, step: 0, midi: 72, dur: 6, vel: 0.80 },
        { bar: 0, step: 6, midi: 69, dur: 4, vel: 0.74 },
        { bar: 0, step: 10, midi: 67, dur: 6, vel: 0.72 },
        { bar: 1, step: 0, midi: 71, dur: 4, vel: 0.78 },
        { bar: 1, step: 4, midi: 69, dur: 4, vel: 0.74 },
        { bar: 1, step: 8, midi: 67, dur: 6, vel: 0.72 },
        { bar: 1, step: 14, midi: 62, dur: 2, vel: 0.64 },
        { bar: 2, step: 0, midi: 64, dur: 6, vel: 0.76 },
        { bar: 2, step: 6, midi: 65, dur: 4, vel: 0.72 },
        { bar: 2, step: 10, midi: 69, dur: 6, vel: 0.78 },
        { bar: 3, step: 0, midi: 67, dur: 8, vel: 0.76 },
        { bar: 3, step: 10, midi: 64, dur: 4, vel: 0.70 },
        { bar: 3, step: 14, midi: 62, dur: 2, vel: 0.62 },
      ],
      B1: [
        { bar: 0, step: 2, midi: 74, dur: 4, vel: 0.80 },
        { bar: 0, step: 6, midi: 72, dur: 4, vel: 0.76 },
        { bar: 0, step: 10, midi: 69, dur: 6, vel: 0.74 },
        { bar: 1, step: 0, midi: 71, dur: 4, vel: 0.78 },
        { bar: 1, step: 4, midi: 68, dur: 6, vel: 0.76 },
        { bar: 1, step: 10, midi: 65, dur: 6, vel: 0.72 },
        { bar: 2, step: 0, midi: 64, dur: 4, vel: 0.70 },
        { bar: 2, step: 4, midi: 67, dur: 4, vel: 0.74 },
        { bar: 2, step: 8, midi: 71, dur: 6, vel: 0.80 },
        { bar: 2, step: 14, midi: 72, dur: 2, vel: 0.72 },
        { bar: 3, step: 0, midi: 70, dur: 4, vel: 0.78 },
        { bar: 3, step: 4, midi: 69, dur: 4, vel: 0.74 },
        { bar: 3, step: 8, midi: 69, dur: 4, vel: 0.74 },
        { bar: 3, step: 12, midi: 67, dur: 4, vel: 0.68 },
      ],
      B2: [
        { bar: 0, step: 0, midi: 65, dur: 4, vel: 0.72 },
        { bar: 0, step: 4, midi: 69, dur: 6, vel: 0.78 },
        { bar: 0, step: 10, midi: 74, dur: 6, vel: 0.82 },
        { bar: 1, step: 2, midi: 71, dur: 4, vel: 0.76 },
        { bar: 1, step: 6, midi: 69, dur: 4, vel: 0.74 },
        { bar: 1, step: 10, midi: 68, dur: 6, vel: 0.74 },
        { bar: 2, step: 0, midi: 72, dur: 6, vel: 0.80 },
        { bar: 2, step: 6, midi: 71, dur: 4, vel: 0.74 },
        { bar: 2, step: 10, midi: 67, dur: 6, vel: 0.72 },
        { bar: 3, step: 2, midi: 65, dur: 4, vel: 0.72 },
        { bar: 3, step: 6, midi: 69, dur: 4, vel: 0.76 },
        { bar: 3, step: 10, midi: 64, dur: 6, vel: 0.72 },
      ],
    },
  },

  // --------------------------------------------------------------------------
  // Track 2: "Sunday Cream Latte" — 68 BPM Cozy Neo-Soul Chillhop
  // A: Ebmaj9 -> Cm9 -> Fm9 -> Bb13 | B: Gm9 -> C7b9 -> Fm9 -> Bb9sus4
  // --------------------------------------------------------------------------
  {
    id: 'sunday-cream',
    bpm: 68,
    swing: 0.21,
    wowDepth: 6.2,
    style: 'neosoul',
    totalBarsApprox: 29,
    sectionA: [
      { events: [{ step: 0, bass: 39, chord: [55, 58, 62, 65] }] }, // Ebmaj9
      { events: [{ step: 0, bass: 36, chord: [51, 55, 58, 62] }] }, // Cm9
      { events: [{ step: 0, bass: 41, chord: [56, 60, 63, 67] }] }, // Fm9
      { events: [{ step: 0, bass: 46, chord: [56, 60, 62, 67] }] }, // Bb13
    ],
    sectionB: [
      { events: [{ step: 0, bass: 43, chord: [53, 58, 62, 69] }] }, // Gm9
      { events: [{ step: 0, bass: 36, chord: [52, 55, 58, 61] }] }, // C7b9
      { events: [{ step: 0, bass: 41, chord: [56, 60, 63, 67] }] }, // Fm9
      { events: [{ step: 0, bass: 46, chord: [56, 60, 63, 65] }] }, // Bb9sus4
    ],
    form: [
      { sec: 'A', drums: 'intro', melody: null, compVel: 0.86 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.94 },
      { sec: 'B', drums: 'full', melody: 'B1', compVel: 0.96 },
      { sec: 'A', drums: 'full', melody: 'A2', compVel: 0.95 },
      { sec: 'B', drums: 'full', melody: 'B2', compVel: 0.98 },
      { sec: 'A', drums: 'full', melody: 'A1', compVel: 0.92 },
      { sec: 'B', drums: 'soft', melody: 'B1', compVel: 0.84 },
      { sec: 'A', drums: 'outro', melody: 'A2', compVel: 0.72 },
    ],
    melodies: {
      A1: [
        { bar: 0, step: 2, midi: 67, dur: 6, vel: 0.78 },
        { bar: 0, step: 8, midi: 65, dur: 4, vel: 0.72 },
        { bar: 0, step: 12, midi: 62, dur: 4, vel: 0.68 },
        { bar: 1, step: 0, midi: 63, dur: 6, vel: 0.76 },
        { bar: 1, step: 6, midi: 67, dur: 2, vel: 0.68 },
        { bar: 1, step: 8, midi: 70, dur: 8, vel: 0.80 },
        { bar: 2, step: 2, midi: 72, dur: 4, vel: 0.82 },
        { bar: 2, step: 6, midi: 70, dur: 2, vel: 0.70 },
        { bar: 2, step: 8, midi: 68, dur: 4, vel: 0.74 },
        { bar: 2, step: 12, midi: 67, dur: 4, vel: 0.70 },
        { bar: 3, step: 0, midi: 67, dur: 6, vel: 0.76 },
        { bar: 3, step: 6, midi: 65, dur: 2, vel: 0.66 },
        { bar: 3, step: 8, midi: 62, dur: 8, vel: 0.72 },
      ],
      A2: [
        { bar: 0, step: 0, midi: 70, dur: 6, vel: 0.80 },
        { bar: 0, step: 6, midi: 67, dur: 2, vel: 0.70 },
        { bar: 0, step: 8, midi: 65, dur: 6, vel: 0.74 },
        { bar: 0, step: 14, midi: 67, dur: 2, vel: 0.66 },
        { bar: 1, step: 0, midi: 74, dur: 6, vel: 0.82 },
        { bar: 1, step: 6, midi: 72, dur: 2, vel: 0.72 },
        { bar: 1, step: 8, midi: 70, dur: 4, vel: 0.76 },
        { bar: 1, step: 12, midi: 67, dur: 4, vel: 0.70 },
        { bar: 2, step: 0, midi: 67, dur: 4, vel: 0.72 },
        { bar: 2, step: 4, midi: 68, dur: 4, vel: 0.76 },
        { bar: 2, step: 8, midi: 72, dur: 6, vel: 0.82 },
        { bar: 2, step: 14, midi: 70, dur: 2, vel: 0.70 },
        { bar: 3, step: 0, midi: 67, dur: 4, vel: 0.74 },
        { bar: 3, step: 4, midi: 65, dur: 4, vel: 0.72 },
        { bar: 3, step: 8, midi: 63, dur: 4, vel: 0.70 },
        { bar: 3, step: 12, midi: 65, dur: 4, vel: 0.68 },
      ],
      B1: [
        { bar: 0, step: 0, midi: 69, dur: 6, vel: 0.78 },
        { bar: 0, step: 6, midi: 70, dur: 2, vel: 0.72 },
        { bar: 0, step: 8, midi: 74, dur: 8, vel: 0.84 },
        { bar: 1, step: 2, midi: 73, dur: 4, vel: 0.80 },
        { bar: 1, step: 6, midi: 70, dur: 2, vel: 0.70 },
        { bar: 1, step: 8, midi: 67, dur: 8, vel: 0.74 },
        { bar: 2, step: 2, midi: 68, dur: 4, vel: 0.74 },
        { bar: 2, step: 6, midi: 72, dur: 4, vel: 0.80 },
        { bar: 2, step: 10, midi: 67, dur: 6, vel: 0.74 },
        { bar: 3, step: 0, midi: 65, dur: 6, vel: 0.76 },
        { bar: 3, step: 6, midi: 63, dur: 2, vel: 0.68 },
        { bar: 3, step: 8, midi: 65, dur: 8, vel: 0.74 },
      ],
      B2: [
        { bar: 0, step: 2, midi: 65, dur: 4, vel: 0.72 },
        { bar: 0, step: 6, midi: 69, dur: 4, vel: 0.76 },
        { bar: 0, step: 10, midi: 70, dur: 6, vel: 0.80 },
        { bar: 1, step: 0, midi: 70, dur: 4, vel: 0.78 },
        { bar: 1, step: 4, midi: 67, dur: 4, vel: 0.74 },
        { bar: 1, step: 8, midi: 64, dur: 8, vel: 0.72 },
        { bar: 2, step: 0, midi: 67, dur: 6, vel: 0.76 },
        { bar: 2, step: 6, midi: 68, dur: 2, vel: 0.70 },
        { bar: 2, step: 8, midi: 72, dur: 6, vel: 0.82 },
        { bar: 2, step: 14, midi: 70, dur: 2, vel: 0.70 },
        { bar: 3, step: 0, midi: 68, dur: 4, vel: 0.74 },
        { bar: 3, step: 4, midi: 67, dur: 4, vel: 0.72 },
        { bar: 3, step: 8, midi: 65, dur: 8, vel: 0.72 },
      ],
    },
  },
];

// ============================================================================
// VinylAudioEngine
// ============================================================================

export class VinylAudioEngine {
  constructor(callbacks = {}) {
    this._onEnded = typeof callbacks.onEnded === 'function' ? callbacks.onEnded : null;
    this._onStateChange = typeof callbacks.onStateChange === 'function' ? callbacks.onStateChange : null;

    this.ctx = null;
    this._graphReady = false;
    this._disposed = false;

    // Transport & source state
    this.isPlaying = false;
    this.sourceType = 'builtin'; // 'builtin' | 'local'
    this.currentTrackIndex = 0;
    this.rpm = 33;
    this.volume = 0.78;
    this.crackleEnabled = true;
    this.crackleVolume = 0.42;

    this.localBuffer = null;
    this.localTitle = '';
    this.localSubtitle = '';

    this.duration = BUILTIN_TRACKS[0] ? BUILTIN_TRACKS[0].duration : 96;
    this._positionSec = 0;

    // Dual-clock tracking (sample-accurate AudioContext time + headless monotonic fallback)
    this._lastCtxTime = 0;
    this._lastPerfTime = performance.now() / 1000;

    // Scheduler & active audio nodes
    this._schedulerTimer = null;
    this._currentStepIndex = 0;
    this._nextStepTime = 0;
    this._activeVoices = new Set();

    // Local buffer playback state
    this._localSource = null;
    this._localPlayToken = 0;

    // Vinyl crackle source state
    this._crackleBuffer = null;
    this._crackleSource = null;
    this._noiseBuffer = null;

    // Audio level meter scratch buffer
    this._analyserData = null;
    this._smoothedLevel = 0;
  }

  get onEnded() {
    return this._onEnded;
  }

  set onEnded(fn) {
    this._onEnded = typeof fn === 'function' ? fn : null;
  }

  get onStateChange() {
    return this._onStateChange;
  }

  set onStateChange(fn) {
    this._onStateChange = typeof fn === 'function' ? fn : null;
  }

  // --------------------------------------------------------------------------
  // Context & Analog Master Signal Graph
  // --------------------------------------------------------------------------

  _ensureContextSync() {
    if (this._disposed) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      this.ctx = new AudioCtx();
    }
    if (!this._graphReady) {
      this._buildAudioGraph();
    }
    return this.ctx;
  }

  async ensureContext() {
    const ctx = this._ensureContextSync();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (_) {
        // Browsers may defer resume until first user gesture; gracefully proceed.
      }
    }
    return ctx;
  }

  _buildAudioGraph() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Shared noise & vinyl buffers
    this._noiseBuffer = _audCreateNoiseBuffer(ctx, 2.5, 2026);
    this._crackleBuffer = _audCreateCrackleBuffer(ctx);

    // Master output bus: masterMix -> compressor -> masterGain -> analyser -> destination
    this._masterMix = ctx.createGain();
    this._masterMix.gain.setValueAtTime(1.0, now);

    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.setValueAtTime(-14, now);
    this._compressor.knee.setValueAtTime(18, now);
    this._compressor.ratio.setValueAtTime(4.0, now);
    this._compressor.attack.setValueAtTime(0.008, now);
    this._compressor.release.setValueAtTime(0.18, now);

    this._masterGain = ctx.createGain();
    this._masterGain.gain.setValueAtTime(this._volumeToGain(this.volume), now);

    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = 512;
    this._analyser.smoothingTimeConstant = 0.72;
    this._analyserData = new Uint8Array(this._analyser.fftSize);

    this._masterMix.connect(this._compressor);
    this._compressor.connect(this._masterGain);
    this._masterGain.connect(this._analyser);
    this._analyser.connect(ctx.destination);

    // Warm analog chain for built-in synthesized Lo-Fi instruments
    this._synthInput = ctx.createGain();
    this._synthInput.gain.setValueAtTime(0.95, now);

    this._synthLowShelf = ctx.createBiquadFilter();
    this._synthLowShelf.type = 'lowshelf';
    this._synthLowShelf.frequency.setValueAtTime(130, now);
    this._synthLowShelf.gain.setValueAtTime(2.6, now);

    this._synthLowPass = ctx.createBiquadFilter();
    this._synthLowPass.type = 'lowpass';
    this._synthLowPass.frequency.setValueAtTime(5800, now);
    this._synthLowPass.Q.setValueAtTime(0.65, now);

    this._tapeShaper = ctx.createWaveShaper();
    this._tapeShaper.curve = _audMakeSoftClipCurve(1.65);
    this._tapeShaper.oversample = '2x';

    this._synthMakeup = ctx.createGain();
    this._synthMakeup.gain.setValueAtTime(0.92, now);

    this._synthInput.connect(this._synthLowShelf);
    this._synthLowShelf.connect(this._synthLowPass);
    this._synthLowPass.connect(this._tapeShaper);
    this._tapeShaper.connect(this._synthMakeup);
    this._synthMakeup.connect(this._masterMix);

    // Lush procedural stereo room reverb send (~24% wet)
    this._reverbSend = ctx.createGain();
    this._reverbSend.gain.setValueAtTime(1.0, now);

    this._reverbPreDelay = ctx.createDelay(0.1);
    this._reverbPreDelay.delayTime.setValueAtTime(0.018, now);

    this._reverbConvolver = ctx.createConvolver();
    this._reverbConvolver.buffer = _audCreateReverbIR(ctx, 2.15, 2.75);

    this._reverbWet = ctx.createGain();
    this._reverbWet.gain.setValueAtTime(0.24, now);

    this._reverbSend.connect(this._reverbPreDelay);
    this._reverbPreDelay.connect(this._reverbConvolver);
    this._reverbConvolver.connect(this._reverbWet);
    this._reverbWet.connect(this._masterMix);

    // Subtle stereo dotted-eighth tape echo send (~14% wet)
    this._delaySend = ctx.createGain();
    this._delaySend.gain.setValueAtTime(1.0, now);

    this._delayL = ctx.createDelay(1.5);
    this._delayR = ctx.createDelay(1.5);
    this._delayFilterL = ctx.createBiquadFilter();
    this._delayFilterL.type = 'lowpass';
    this._delayFilterL.frequency.setValueAtTime(2150, now);
    this._delayFilterR = ctx.createBiquadFilter();
    this._delayFilterR.type = 'lowpass';
    this._delayFilterR.frequency.setValueAtTime(1950, now);

    this._delayFbL = ctx.createGain();
    this._delayFbL.gain.setValueAtTime(0.30, now);
    this._delayFbR = ctx.createGain();
    this._delayFbR.gain.setValueAtTime(0.28, now);

    this._delayMerger = ctx.createChannelMerger(2);
    this._delayWet = ctx.createGain();
    this._delayWet.gain.setValueAtTime(0.14, now);

    this._delaySend.connect(this._delayL);
    this._delaySend.connect(this._delayR);
    this._delayL.connect(this._delayFilterL);
    this._delayR.connect(this._delayFilterR);
    // Gentle ping-pong cross-feedback for spacious stereo depth
    this._delayFilterL.connect(this._delayFbL);
    this._delayFbL.connect(this._delayR);
    this._delayFilterR.connect(this._delayFbR);
    this._delayFbR.connect(this._delayL);

    this._delayFilterL.connect(this._delayMerger, 0, 0);
    this._delayFilterR.connect(this._delayMerger, 0, 1);
    this._delayMerger.connect(this._delayWet);
    this._delayWet.connect(this._masterMix);

    // Warm analog EQ bus for user-uploaded local .mp3 / .wav files
    this._localGateGain = ctx.createGain();
    this._localGateGain.gain.setValueAtTime(1.0, now);

    this._localLowShelf = ctx.createBiquadFilter();
    this._localLowShelf.type = 'lowshelf';
    this._localLowShelf.frequency.setValueAtTime(125, now);
    this._localLowShelf.gain.setValueAtTime(2.0, now);

    this._localWarmRoll = ctx.createBiquadFilter();
    this._localWarmRoll.type = 'highshelf';
    this._localWarmRoll.frequency.setValueAtTime(8800, now);
    this._localWarmRoll.gain.setValueAtTime(-1.8, now);

    this._localTape = ctx.createWaveShaper();
    this._localTape.curve = _audMakeSoftClipCurve(1.18);
    this._localTape.oversample = '2x';

    this._localGateGain.connect(this._localLowShelf);
    this._localLowShelf.connect(this._localWarmRoll);
    this._localWarmRoll.connect(this._localTape);
    this._localTape.connect(this._masterMix);

    // Independent vinyl crackle bus (routes through compressor & master volume, layers over builtin + local)
    this._crackleLevelGain = ctx.createGain();
    this._crackleLevelGain.gain.setValueAtTime(this._computeCrackleGain(), now);

    this._cracklePlayGate = ctx.createGain();
    this._cracklePlayGate.gain.setValueAtTime(0.0, now);

    this._crackleLevelGain.connect(this._cracklePlayGate);
    this._cracklePlayGate.connect(this._compressor);

    // Hardware foley bus (crisp mechanical switch clicks & stylus foley, independent of turntable mute)
    this._foleyBus = ctx.createGain();
    this._foleyBus.gain.setValueAtTime(0.75, now);
    this._foleyBus.connect(ctx.destination);

    // Shared analog tape wow & flutter LFO for dreamy Rhodes & lead pitch drift
    this._wowOsc = ctx.createOscillator();
    this._wowOsc.type = 'sine';
    this._wowOsc.frequency.setValueAtTime(0.37, now);
    this._wowGain = ctx.createGain();
    this._wowGain.gain.setValueAtTime(4.2, now); // cents

    this._flutterOsc = ctx.createOscillator();
    this._flutterOsc.type = 'sine';
    this._flutterOsc.frequency.setValueAtTime(4.9, now);
    this._flutterGain = ctx.createGain();
    this._flutterGain.gain.setValueAtTime(1.0, now); // cents

    this._pitchModBus = ctx.createGain();
    this._pitchModBus.gain.setValueAtTime(1.0, now);

    this._wowOsc.connect(this._wowGain);
    this._flutterOsc.connect(this._flutterGain);
    this._wowGain.connect(this._pitchModBus);
    this._flutterGain.connect(this._pitchModBus);

    this._wowOsc.start(now);
    this._flutterOsc.start(now);

    this._updateTrackFxParams();
    this._graphReady = true;
  }

  _volumeToGain(v) {
    const c = _audClamp(v, 0, 1);
    if (c <= 0.001) return 0;
    return Math.pow(c, 1.45) * 0.96;
  }

  _computeCrackleGain() {
    if (!this.crackleEnabled) return 0;
    const c = _audClamp(this.crackleVolume, 0, 1);
    return Math.pow(c, 1.15) * _audCRACKLE_MAX_GAIN;
  }

  _getCurrentComposition() {
    return _audTRACK_COMPOSITIONS[this.currentTrackIndex] || _audTRACK_COMPOSITIONS[0];
  }

  _updateTrackFxParams() {
    if (!this.ctx || !this._graphReady) return;
    const now = this.ctx.currentTime;
    const comp = this._getCurrentComposition();
    const rate = this.getPlaybackRate();

    // Dotted-eighth stereo tape echo synchronized to track BPM & RPM speed
    const eighthSec = 60 / (comp.bpm * rate * 2);
    const dottedEighth = _audClamp(eighthSec * 1.5, 0.14, 1.2);
    const rightEcho = _audClamp(dottedEighth * 0.68, 0.10, 1.1);

    this._delayL.delayTime.setTargetAtTime(dottedEighth, now, 0.08);
    this._delayR.delayTime.setTargetAtTime(rightEcho, now, 0.08);
    this._wowGain.gain.setTargetAtTime(comp.wowDepth, now, 0.12);
  }

  // --------------------------------------------------------------------------
  // Vinyl Surface Crackle Loop Control (180ms smooth fade in / out)
  // --------------------------------------------------------------------------

  _ensureCrackleRunning() {
    if (!this.ctx || !this._graphReady || !this._crackleBuffer) return;
    if (!this._crackleSource) {
      const src = this.ctx.createBufferSource();
      const rate = this.getPlaybackRate();
      src.buffer = this._crackleBuffer;
      src.loop = true;
      src.playbackRate.value = rate;
      src.playbackRate.setValueAtTime(rate, this.ctx.currentTime);
      src.connect(this._crackleLevelGain);
      src.start(this.ctx.currentTime);
      this._crackleSource = src;
    }
  }

  _fadeInCrackle() {
    if (!this.ctx || !this._graphReady) return;
    this._ensureCrackleRunning();
    const now = this.ctx.currentTime;
    const g = this._cracklePlayGate.gain;
    const currentVal = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(currentVal, now);
    g.linearRampToValueAtTime(1.0, now + 0.18);
  }

  _fadeOutCrackle() {
    if (!this.ctx || !this._graphReady) return;
    const now = this.ctx.currentTime;
    const g = this._cracklePlayGate.gain;
    const currentVal = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(currentVal, now);
    g.linearRampToValueAtTime(0.0, now + 0.18);
  }

  // --------------------------------------------------------------------------
  // Clock & Transport Synchronization
  // --------------------------------------------------------------------------

  _resetClockAnchors() {
    this._lastPerfTime = performance.now() / 1000;
    this._lastCtxTime = this.ctx ? this.ctx.currentTime : 0;
  }

  _syncClock() {
    if (!this.isPlaying) return;
    const nowPerf = performance.now() / 1000;
    const hasRunningCtx = !!(this.ctx && this.ctx.state === 'running');
    const nowCtx = hasRunningCtx ? this.ctx.currentTime : this._lastCtxTime;

    let dt = 0;
    if (hasRunningCtx && nowCtx > this._lastCtxTime) {
      dt = nowCtx - this._lastCtxTime;
      this._lastCtxTime = nowCtx;
      this._lastPerfTime = nowPerf;
    } else {
      const dtPerf = Math.max(0, nowPerf - this._lastPerfTime);
      // Fallback to monotonic performance clock if audio sink stalls ctx.currentTime (e.g. headless mode)
      if (!hasRunningCtx || dtPerf > 0.08) {
        dt = dtPerf;
        this._lastPerfTime = nowPerf;
        if (hasRunningCtx) this._lastCtxTime = nowCtx;
      }
    }

    if (dt > 0) {
      const clampedDt = Math.min(dt, 4.0);
      this._positionSec = Math.min(this.duration, this._positionSec + clampedDt * this.getPlaybackRate());
    }
  }

  _emitState() {
    if (this._onStateChange) {
      try {
        this._onStateChange(this.getState());
      } catch (_) {
        // Keep audio engine resilient if UI callback throws
      }
    }
  }

  _handleTrackEnded() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this._stopScheduler();
    this._stopLocalSource(true);
    this._releaseActiveVoices(0.24);
    this._fadeOutCrackle();
    this._positionSec = this.duration;
    this._emitState();
    if (this._onEnded) {
      try {
        this._onEnded(this.getState());
      } catch (_) {
        // Ignore callback errors
      }
    }
  }

  // --------------------------------------------------------------------------
  // Active Voice Tracking (Real-Time RPM Pitch Glide & Clean Pause Damping)
  // --------------------------------------------------------------------------

  _registerVoice(osc, envGain, baseDetune, createdRate, endTime, modConnected = false) {
    const entry = { osc, envGain, baseDetune, createdRate, endTime, modConnected };
    this._activeVoices.add(entry);
    osc.onended = () => {
      this._activeVoices.delete(entry);
      if (modConnected && this._pitchModBus) {
        try {
          this._pitchModBus.disconnect(osc.detune);
        } catch (_) {
          // Already disconnected
        }
      }
    };
  }

  _glideActiveVoicesForRpm(newRate) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this._activeVoices) {
      if (voice.endTime <= now) {
        this._activeVoices.delete(voice);
        continue;
      }
      const shiftCents = 1200 * Math.log2(newRate / voice.createdRate);
      try {
        voice.osc.detune.cancelScheduledValues(now);
        voice.osc.detune.setTargetAtTime(voice.baseDetune + shiftCents, now, 0.04);
      } catch (_) {
        // Voice may have just finished
      }
    }
  }

  _releaseActiveVoices(fadeSec = 0.14) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const voices = Array.from(this._activeVoices);
    this._activeVoices.clear();
    for (const voice of voices) {
      try {
        if (voice.envGain) {
          const g = voice.envGain.gain;
          g.cancelScheduledValues(now);
          g.setValueAtTime(Math.max(0.0001, g.value), now);
          g.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        }
        voice.osc.stop(now + fadeSec + 0.02);
      } catch (_) {
        // Already stopped
      }
    }
  }

  // --------------------------------------------------------------------------
  // Built-In Lo-Fi Instrument Synthesizers
  // --------------------------------------------------------------------------

  _createPanner(panValue) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.setValueAtTime(_audClamp(panValue, -1, 1), this.ctx.currentTime);
      return p;
    }
    return this.ctx.createGain();
  }

  /**
   * Warm vintage Fender Rhodes electric piano voice:
   * - Smooth sine fundamental + filtered triangle body + delicate FM/harmonic tine attack
   * - Connected to shared tape wow/flutter LFO & active voice pitch-glide registry
   */
  _triggerRhodesNote(midi, time, durSec, velocity, pan = 0, sendReverb = 0.55, sendDelay = 0.24) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const freq = _audMidiToFreq(midi) * rate;
    if (freq > ctx.sampleRate * 0.44) return;

    const releaseSec = Math.min(0.95, Math.max(0.32, durSec * 0.45));
    const totalDur = Math.max(0.25, durSec) + releaseSec;
    const endTime = time + totalDur + 0.04;

    const voiceGain = ctx.createGain();
    const amp = _audClamp(velocity * 0.165, 0.01, 0.24);
    voiceGain.gain.setValueAtTime(0.0001, time);
    voiceGain.gain.linearRampToValueAtTime(amp, time + 0.014);
    voiceGain.gain.exponentialRampToValueAtTime(amp * 0.52, time + Math.min(durSec, 0.55));
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCut = _audClamp((1350 + velocity * 1400) * Math.sqrt(rate), 450, 5200);
    filter.frequency.setValueAtTime(peakCut, time);
    filter.frequency.exponentialRampToValueAtTime(peakCut * 0.52, time + Math.min(totalDur, 1.4));
    filter.Q.setValueAtTime(0.7, time);

    const panner = this._createPanner(pan);
    filter.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(this._synthInput);

    if (sendReverb > 0) {
      const rSend = ctx.createGain();
      rSend.gain.setValueAtTime(sendReverb, time);
      panner.connect(rSend);
      rSend.connect(this._reverbSend);
    }
    if (sendDelay > 0) {
      const dSend = ctx.createGain();
      dSend.gain.setValueAtTime(sendDelay, time);
      panner.connect(dSend);
      dSend.connect(this._delaySend);
    }

    // 1. Fundamental sine body
    const baseDetune = (pan * 5.0);
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(baseDetune, time);
    this._pitchModBus.connect(osc1.detune);
    osc1.connect(filter);
    osc1.start(time);
    osc1.stop(endTime);
    this._registerVoice(osc1, voiceGain, baseDetune, rate, endTime, true);

    // 2. Subtle warm triangle harmonic bark
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(baseDetune - 3.2, time);
    this._pitchModBus.connect(osc2.detune);
    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.18, time);
    osc2.connect(triGain);
    triGain.connect(filter);
    osc2.start(time);
    osc2.stop(endTime);
    this._registerVoice(osc2, voiceGain, baseDetune - 3.2, rate, endTime, true);

    // 3. Signature Rhodes bell tine transient (3x overtone with fast percussive decay)
    if (freq * 3 < ctx.sampleRate * 0.44) {
      const tineOsc = ctx.createOscillator();
      tineOsc.type = 'sine';
      tineOsc.frequency.setValueAtTime(freq * 3.0, time);
      tineOsc.detune.setValueAtTime(baseDetune + 2.0, time);
      const tineGain = ctx.createGain();
      const tineAmp = _audClamp(velocity * 0.22, 0.02, 0.26);
      tineGain.gain.setValueAtTime(0.0001, time);
      tineGain.gain.linearRampToValueAtTime(tineAmp, time + 0.004);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      tineOsc.connect(tineGain);
      tineGain.connect(filter);
      tineOsc.start(time);
      tineOsc.stop(time + 0.14);
      this._registerVoice(tineOsc, tineGain, baseDetune + 2.0, rate, time + 0.14);
    }
  }

  /**
   * Warm hollow-body / nylon bossa guitar pluck (for Track 1 "Amber Rain in Kyoto").
   */
  _triggerGuitarPluck(midi, time, durSec, velocity, pan = 0.18) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const freq = _audMidiToFreq(midi) * rate;
    if (freq > ctx.sampleRate * 0.44) return;

    const totalDur = Math.max(0.28, durSec + 0.36);
    const endTime = time + totalDur + 0.03;

    const env = ctx.createGain();
    const amp = _audClamp(velocity * 0.155, 0.01, 0.22);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.005);
    env.gain.exponentialRampToValueAtTime(amp * 0.35, time + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(_audClamp(2900 * Math.sqrt(rate), 900, 5200), time);
    filter.frequency.exponentialRampToValueAtTime(_audClamp(720 * Math.sqrt(rate), 320, 2200), time + 0.22);
    filter.Q.setValueAtTime(1.1, time);

    const panner = this._createPanner(pan);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    const rSend = ctx.createGain();
    rSend.gain.setValueAtTime(0.45, time);
    panner.connect(rSend);
    rSend.connect(this._reverbSend);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc1.connect(filter);
    osc1.start(time);
    osc1.stop(endTime);
    this._registerVoice(osc1, env, 0, rate, endTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, time);
    const h2Gain = ctx.createGain();
    h2Gain.gain.setValueAtTime(0.22, time);
    h2Gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc2.connect(h2Gain);
    h2Gain.connect(filter);
    osc2.start(time);
    osc2.stop(Math.min(endTime, time + 0.18));
    this._registerVoice(osc2, h2Gain, 0, rate, Math.min(endTime, time + 0.18));
  }

  /**
   * Dreamy warm vibraphone / celesta bell voice (for Track 1 Bossa lead).
   */
  _triggerVibeNote(midi, time, durSec, velocity, pan = -0.14) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const freq = _audMidiToFreq(midi) * rate;
    if (freq > ctx.sampleRate * 0.44) return;

    const totalDur = Math.max(0.45, durSec + 0.72);
    const endTime = time + totalDur + 0.04;

    const env = ctx.createGain();
    const amp = _audClamp(velocity * 0.17, 0.01, 0.24);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.007);
    env.gain.exponentialRampToValueAtTime(amp * 0.48, time + 0.32);
    env.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    // Subtle vibraphone motor tremolo (~5.2 Hz)
    const tremGain = ctx.createGain();
    tremGain.gain.setValueAtTime(0.92, time);
    const tremOsc = ctx.createOscillator();
    tremOsc.type = 'sine';
    tremOsc.frequency.setValueAtTime(5.1 * rate, time);
    const tremDepth = ctx.createGain();
    tremDepth.gain.setValueAtTime(0.08, time);
    tremOsc.connect(tremDepth);
    tremDepth.connect(tremGain.gain);
    tremOsc.start(time);
    tremOsc.stop(endTime);

    const panner = this._createPanner(pan);
    env.connect(tremGain);
    tremGain.connect(panner);
    panner.connect(this._synthInput);

    const rSend = ctx.createGain();
    rSend.gain.setValueAtTime(0.75, time);
    panner.connect(rSend);
    rSend.connect(this._reverbSend);

    const dSend = ctx.createGain();
    dSend.gain.setValueAtTime(0.42, time);
    panner.connect(dSend);
    dSend.connect(this._delaySend);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    this._pitchModBus.connect(osc.detune);
    osc.connect(env);
    osc.start(time);
    osc.stop(endTime);
    this._registerVoice(osc, env, 0, rate, endTime, true);

    // Mallet overtone sparkle (4x harmonic, fast decay)
    if (freq * 4 < ctx.sampleRate * 0.44) {
      const over = ctx.createOscillator();
      over.type = 'sine';
      over.frequency.setValueAtTime(freq * 4.0, time);
      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.0001, time);
      oGain.gain.linearRampToValueAtTime(amp * 0.24, time + 0.003);
      oGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);
      over.connect(oGain);
      oGain.connect(panner);
      over.start(time);
      over.stop(time + 0.12);
      this._registerVoice(over, oGain, 0, rate, time + 0.12);
    }
  }

  /**
   * Comforting warm breathy Lo-Fi flute / sine-bell lead (Track 2 Neo-Soul & Track 0 expressive lead).
   */
  _triggerLeadNote(midi, time, durSec, velocity, style = 'lofi-jazz') {
    if (style === 'bossa') {
      this._triggerVibeNote(midi, time, durSec, velocity, -0.16);
      return;
    }

    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const freq = _audMidiToFreq(midi) * rate;
    if (freq > ctx.sampleRate * 0.44) return;

    const isFlute = style === 'neosoul';
    const attack = isFlute ? 0.042 : 0.016;
    const release = isFlute ? 0.52 : 0.62;
    const totalDur = Math.max(0.24, durSec) + release;
    const endTime = time + totalDur + 0.04;

    const env = ctx.createGain();
    const amp = _audClamp(velocity * (isFlute ? 0.175 : 0.16), 0.01, 0.24);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + attack);
    env.gain.exponentialRampToValueAtTime(amp * 0.62, time + Math.max(attack + 0.05, durSec * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(_audClamp((isFlute ? 2100 : 2550) * Math.sqrt(rate), 650, 4800), time);
    filter.Q.setValueAtTime(0.8, time);

    const panner = this._createPanner(isFlute ? 0.12 : -0.10);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    const rSend = ctx.createGain();
    rSend.gain.setValueAtTime(0.72, time);
    panner.connect(rSend);
    rSend.connect(this._reverbSend);

    const dSend = ctx.createGain();
    dSend.gain.setValueAtTime(0.46, time);
    panner.connect(dSend);
    dSend.connect(this._delaySend);

    // Gentle expressive vibrato delayed slightly after note onset
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(4.7 * rate, time);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0.0, time);
    vibGain.gain.linearRampToValueAtTime(isFlute ? 11.0 : 7.5, time + Math.min(0.28, durSec * 0.5));
    vibOsc.connect(vibGain);
    vibOsc.start(time);
    vibOsc.stop(endTime);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    this._pitchModBus.connect(osc1.detune);
    vibGain.connect(osc1.detune);
    osc1.connect(filter);
    osc1.start(time);
    osc1.stop(endTime);
    this._registerVoice(osc1, env, 0, rate, endTime, true);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * (isFlute ? 2.0 : 1.0), time);
    osc2.detune.setValueAtTime(3.0, time);
    this._pitchModBus.connect(osc2.detune);
    vibGain.connect(osc2.detune);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(isFlute ? 0.11 : 0.22, time);
    osc2.connect(subGain);
    subGain.connect(filter);
    osc2.start(time);
    osc2.stop(endTime);
    this._registerVoice(osc2, env, 3.0, rate, endTime, true);

    // Soft breath whisper transient on flute notes
    if (isFlute && this._noiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this._noiseBuffer;
      const bFilter = ctx.createBiquadFilter();
      bFilter.type = 'bandpass';
      bFilter.frequency.setValueAtTime(_audClamp(freq * 2.2, 700, 3200), time);
      bFilter.Q.setValueAtTime(2.6, time);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, time);
      bGain.gain.linearRampToValueAtTime(amp * 0.18, time + 0.03);
      bGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.24, totalDur * 0.5));
      breath.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(panner);
      breath.start(time, Math.random() * 1.2);
      breath.stop(time + 0.28);
    }
  }

  /**
   * Mellow upright / deep cozy Lo-Fi bass.
   */
  _triggerBassNote(midi, time, durSec, velocity = 0.85) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const freq = _audMidiToFreq(midi) * rate;
    const totalDur = Math.max(0.22, durSec + 0.18);
    const endTime = time + totalDur + 0.03;

    const env = ctx.createGain();
    const amp = _audClamp(velocity * 0.34, 0.05, 0.42);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.012);
    env.gain.exponentialRampToValueAtTime(amp * 0.65, time + Math.min(0.28, durSec * 0.55));
    env.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(_audClamp(540 * rate, 220, 1200), time);
    filter.frequency.exponentialRampToValueAtTime(_audClamp(240 * rate, 120, 600), time + 0.14);
    filter.Q.setValueAtTime(0.9, time);

    const panner = this._createPanner(-0.04);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    // Rich sine sub fundamental
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq, time);
    subOsc.connect(filter);
    subOsc.start(time);
    subOsc.stop(endTime);
    this._registerVoice(subOsc, env, 0, rate, endTime);

    // Warm upright wooden string triangle body
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq, time);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.32, time);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(filter);
    bodyOsc.start(time);
    bodyOsc.stop(endTime);
    this._registerVoice(bodyOsc, env, 0, rate, endTime);
  }

  // --------------------------------------------------------------------------
  // Dusty Swung Lo-Fi & Bossa Percussion
  // --------------------------------------------------------------------------

  _triggerKick(time, velocity = 0.8) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(106 * rate, time);
    osc.frequency.exponentialRampToValueAtTime(43 * rate, time + 0.085 / rate);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(270 * rate, time);

    const env = ctx.createGain();
    const amp = _audClamp(velocity * 0.44, 0.05, 0.52);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24 / Math.sqrt(rate));

    osc.connect(filter);
    filter.connect(env);
    env.connect(this._synthInput);
    osc.start(time);
    osc.stop(time + 0.28);
  }

  _triggerBrushedSnare(time, velocity = 0.6) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const dur = 0.145 / Math.sqrt(rate);

    // Muffled warm snare shell tone
    const tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(175 * rate, time);
    tone.frequency.exponentialRampToValueAtTime(118 * rate, time + 0.065);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(velocity * 0.14, time);
    tGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
    tone.connect(tGain);
    tGain.connect(this._synthInput);
    tone.start(time);
    tone.stop(time + 0.11);

    // Dusty brushed snare wire noise
    if (this._noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1550 * Math.sqrt(rate), time);
      bp.Q.setValueAtTime(0.85, time);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3800 * Math.sqrt(rate), time);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(velocity * 0.19, time + 0.006);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      const panner = this._createPanner(-0.08);
      noise.connect(bp);
      bp.connect(lp);
      lp.connect(nGain);
      nGain.connect(panner);
      panner.connect(this._synthInput);

      const rSend = ctx.createGain();
      rSend.gain.setValueAtTime(0.28, time);
      panner.connect(rSend);
      rSend.connect(this._reverbSend);

      noise.start(time, (time * 3.7) % 1.4);
      noise.stop(time + dur + 0.03);
    }
  }

  _triggerHiHat(time, velocity = 0.35, open = false) {
    if (!this._noiseBuffer) return;
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const dur = (open ? 0.15 : 0.048) / Math.sqrt(rate);

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200 * Math.sqrt(rate), time);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(8800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.11, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const panner = this._createPanner(0.22);
    noise.connect(hp);
    hp.connect(lp);
    lp.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    noise.start(time, (time * 5.3) % 1.5);
    noise.stop(time + dur + 0.02);
  }

  _triggerRimClick(time, velocity = 0.5) {
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();

    // Warm woody bossa cross-stick
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860 * rate, time);
    osc.frequency.exponentialRampToValueAtTime(420 * rate, time + 0.024);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1120 * rate, time);
    bp.Q.setValueAtTime(3.6, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.24, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.036);

    const panner = this._createPanner(-0.18);
    osc.connect(bp);
    bp.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    const rSend = ctx.createGain();
    rSend.gain.setValueAtTime(0.24, time);
    panner.connect(rSend);
    rSend.connect(this._reverbSend);

    osc.start(time);
    osc.stop(time + 0.05);
  }

  _triggerShaker(time, velocity = 0.28) {
    if (!this._noiseBuffer) return;
    const ctx = this.ctx;
    const rate = this.getPlaybackRate();
    const dur = 0.055 / Math.sqrt(rate);

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4600 * Math.sqrt(rate), time);
    bp.Q.setValueAtTime(1.3, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.085, time + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const panner = this._createPanner(-0.26);
    noise.connect(bp);
    bp.connect(env);
    env.connect(panner);
    panner.connect(this._synthInput);

    noise.start(time, (time * 7.1) % 1.6);
    noise.stop(time + dur + 0.02);
  }

  // --------------------------------------------------------------------------
  // Real-Time Lookahead Step Sequencer for Built-In Lo-Fi Tracks
  // --------------------------------------------------------------------------

  _getStepTrackDurationSec() {
    const comp = this._getCurrentComposition();
    return 60 / (comp.bpm * 4); // 16th-note duration in source-track seconds
  }

  _scheduleBuiltinStep(stepIndex, baseTime) {
    const comp = this._getCurrentComposition();
    const rate = this.getPlaybackRate();
    const stepTrackSec = this._getStepTrackDurationSec();
    const stepRealSec = stepTrackSec / rate;

    const trackTimeSec = stepIndex * stepTrackSec;
    if (trackTimeSec >= this.duration - 0.5) return;

    // Gentle organic fadeout envelope over the final 5 seconds of the vinyl track
    const remainingSec = this.duration - trackTimeSec;
    const outroFade = remainingSec < 5.2 ? _audClamp(remainingSec / 5.2, 0.12, 1.0) : 1.0;

    // Apply subtle jazz swing to odd 16th/8th offbeats
    const stepInBar = stepIndex % 16;
    const barIndex = Math.floor(stepIndex / 16);
    const swingOffset = (stepInBar % 2 === 1) ? stepRealSec * comp.swing : 0;
    const t = baseTime + swingOffset;

    // Form mapping (each entry covers 4 bars)
    const phraseIdx = Math.floor(barIndex / 4) % comp.form.length;
    const phrase = comp.form[phraseIdx];
    const barInPhrase = barIndex % 4;
    const bars = phrase.sec === 'B' ? comp.sectionB : comp.sectionA;
    const barData = bars[barInPhrase];

    // Identify currently active chord for this bar/step
    let activeChordEv = barData.events[0];
    for (let i = 0; i < barData.events.length; i++) {
      if (stepInBar >= barData.events[i].step) {
        activeChordEv = barData.events[i];
      }
    }

    // 1. Chord Comping & Bass
    if (comp.style === 'bossa') {
      this._scheduleBossaCompAndBass(barData, activeChordEv, stepInBar, barInPhrase, t, stepRealSec, phrase, outroFade);
    } else if (comp.style === 'neosoul') {
      this._scheduleNeoSoulCompAndBass(barData, activeChordEv, stepInBar, barInPhrase, t, stepRealSec, phrase, outroFade);
    } else {
      this._scheduleLofiJazzCompAndBass(barData, activeChordEv, stepInBar, barInPhrase, t, stepRealSec, phrase, outroFade);
    }

    // 2. Expressive Lead Melody
    if (phrase.melody && comp.melodies[phrase.melody]) {
      const notes = comp.melodies[phrase.melody];
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n.bar === barInPhrase && n.step === stepInBar) {
          const noteDur = n.dur * stepRealSec * 0.94;
          const vel = n.vel * outroFade;
          this._triggerLeadNote(n.midi, t + 0.008, noteDur, vel, comp.style);
        }
      }
    }

    // 3. Groove Drums & Percussion
    this._scheduleDrums(comp.style, phrase.drums, stepInBar, barInPhrase, t, stepRealSec, outroFade);
  }

  _scheduleLofiJazzCompAndBass(barData, activeEv, stepInBar, barInPhrase, t, stepRealSec, phrase, fade) {
    // Primary chord hit on event step (0 or 8) with human upward finger roll
    const matchedEv = barData.events.find((e) => e.step === stepInBar);
    if (matchedEv) {
      const chordDur = (barData.events.length > 1 ? 7.2 : 11.5) * stepRealSec;
      const strumSec = 0.022 / this.getPlaybackRate();
      matchedEv.chord.forEach((midi, idx) => {
        const pan = -0.26 + (idx / Math.max(1, matchedEv.chord.length - 1)) * 0.52;
        const vel = phrase.compVel * (0.74 + idx * 0.04) * fade;
        this._triggerRhodesNote(midi, t + idx * strumSec, chordDur, vel, pan, 0.56, 0.25);
      });
      // Warm upright bass root
      const bassDur = (barData.events.length > 1 ? 6.5 : 9.0) * stepRealSec;
      this._triggerBassNote(matchedEv.bass, t, bassDur, 0.86 * fade);
      return;
    }

    // Soft jazzy syncopated Rhodes anticipation comp on beat 3.5
    if (stepInBar === 10 && barData.events.length === 1 && phrase.drums !== 'outro') {
      const strumSec = 0.018 / this.getPlaybackRate();
      activeEv.chord.forEach((midi, idx) => {
        const pan = -0.22 + (idx / Math.max(1, activeEv.chord.length - 1)) * 0.44;
        this._triggerRhodesNote(midi, t + idx * strumSec, 4.4 * stepRealSec, phrase.compVel * 0.48 * fade, pan, 0.52, 0.22);
      });
    }

    // Mellow walking upright bass fifth / pickup approach
    if (stepInBar === 10 && barData.events.length === 1) {
      this._triggerBassNote(activeEv.bass + 7, t, 4.8 * stepRealSec, 0.68 * fade);
    } else if (stepInBar === 14 && barInPhrase % 2 === 1 && phrase.drums === 'full') {
      this._triggerBassNote(activeEv.bass + 5, t, 1.8 * stepRealSec, 0.56 * fade);
    }
  }

  _scheduleBossaCompAndBass(barData, activeEv, stepInBar, barInPhrase, t, stepRealSec, phrase, fade) {
    // Classic bossa nova syncopated guitar comping pattern
    const bossaHits = (barInPhrase % 2 === 0) ? [0, 3, 6, 10, 12] : [0, 3, 6, 10, 14];
    const matchedEv = barData.events.find((e) => e.step === stepInBar);
    const isHit = matchedEv || (bossaHits.includes(stepInBar) && (phrase.drums !== 'outro' || stepInBar === 0 || stepInBar === 6));

    if (isHit) {
      const accent = (stepInBar === 0 || stepInBar === 8) ? 0.92 : (stepInBar === 6 || stepInBar === 10 ? 0.72 : 0.56);
      const dur = (stepInBar === 0 || stepInBar === 6) ? 2.6 * stepRealSec : 1.7 * stepRealSec;
      const strum = 0.014 / this.getPlaybackRate();
      activeEv.chord.forEach((midi, idx) => {
        const pan = 0.08 + idx * 0.07;
        this._triggerGuitarPluck(midi, t + idx * strum, dur, phrase.compVel * accent * fade, pan);
      });
      // Soft Rhodes warm pad cushion on chord changes
      if (matchedEv) {
        const padDur = (barData.events.length > 1 ? 7.0 : 12.5) * stepRealSec;
        matchedEv.chord.forEach((midi, idx) => {
          const pan = -0.32 + idx * 0.14;
          this._triggerRhodesNote(midi, t + idx * 0.018, padDur, phrase.compVel * 0.42 * fade, pan, 0.62, 0.18);
        });
      }
    }

    // Classic syncopated bossa bass (root on 1, dotted-quarter bounce to 5th on beat 3)
    if (matchedEv) {
      this._triggerBassNote(matchedEv.bass, t, 5.2 * stepRealSec, 0.84 * fade);
    } else if (stepInBar === 6 && barData.events.length === 1) {
      this._triggerBassNote(activeEv.bass, t, 1.8 * stepRealSec, 0.58 * fade);
    } else if (stepInBar === 8 && barData.events.length === 1) {
      const fifth = activeEv.fifth || (activeEv.bass + 7);
      this._triggerBassNote(fifth, t, 5.4 * stepRealSec, 0.76 * fade);
    } else if (stepInBar === 14 && phrase.drums !== 'outro') {
      const fifth = activeEv.fifth || (activeEv.bass + 7);
      this._triggerBassNote(fifth, t, 1.7 * stepRealSec, 0.55 * fade);
    }
  }

  _scheduleNeoSoulCompAndBass(barData, activeEv, stepInBar, barInPhrase, t, stepRealSec, phrase, fade) {
    const matchedEv = barData.events.find((e) => e.step === stepInBar);
    if (matchedEv) {
      // Dreamy slow arpeggiated neo-soul Rhodes bloom
      const strum = 0.030 / this.getPlaybackRate();
      matchedEv.chord.forEach((midi, idx) => {
        const pan = -0.30 + (idx / Math.max(1, matchedEv.chord.length - 1)) * 0.60;
        const vel = phrase.compVel * (0.76 + idx * 0.045) * fade;
        this._triggerRhodesNote(midi, t + idx * strum, 13.5 * stepRealSec, vel, pan, 0.66, 0.34);
      });
      // Deep cozy bass
      this._triggerBassNote(matchedEv.bass, t, 9.5 * stepRealSec, 0.90 * fade);
    } else if (stepInBar === 9 && phrase.drums !== 'outro') {
      // Soft lush upper-voicing ghost chord
      const strum = 0.022 / this.getPlaybackRate();
      activeEv.chord.slice(1).forEach((midi, idx) => {
        this._triggerRhodesNote(midi, t + idx * strum, 5.2 * stepRealSec, phrase.compVel * 0.45 * fade, 0.14 * idx, 0.62, 0.28);
      });
    } else if (stepInBar === 10 && phrase.drums !== 'outro') {
      // Cozy bass movement up an octave or fifth
      const nextBass = (barInPhrase % 2 === 0) ? activeEv.bass + 7 : activeEv.bass + 12;
      this._triggerBassNote(nextBass, t, 4.4 * stepRealSec, 0.64 * fade);
    } else if (stepInBar === 14 && phrase.drums === 'full') {
      this._triggerBassNote(activeEv.bass + 5, t, 1.8 * stepRealSec, 0.52 * fade);
    }
  }

  _scheduleDrums(style, mode, stepInBar, barInPhrase, t, stepRealSec, fade) {
    if (mode === 'outro') {
      // Sparse gentle fadeout accents
      if (stepInBar === 0) this._triggerKick(t, 0.42 * fade);
      if (style === 'bossa' && (stepInBar === 0 || stepInBar === 6)) {
        this._triggerShaker(t, 0.24 * fade);
      }
      return;
    }

    if (style === 'bossa') {
      // Soft airy bossa shaker on 8ths & light off-16ths
      if (stepInBar % 2 === 0) {
        const vel = (stepInBar % 4 === 0 ? 0.42 : 0.26) * (mode === 'intro' ? 0.65 : 1.0) * fade;
        this._triggerShaker(t, vel);
      }
      if (mode === 'intro') {
        if (barInPhrase >= 2 && (stepInBar === 0 || stepInBar === 6 || stepInBar === 10)) {
          this._triggerRimClick(t, 0.34 * fade);
        }
        return;
      }
      // Bossa clave cross-stick rim-click
      const rimSteps = (barInPhrase % 2 === 0) ? [0, 3, 6, 10, 12] : [2, 6, 10, 14];
      if (rimSteps.includes(stepInBar)) {
        this._triggerRimClick(t, (mode === 'soft' ? 0.36 : 0.52) * fade);
      }
      // Muted warm bossa kick
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
        const accent = (stepInBar === 0 || stepInBar === 8) ? 0.68 : 0.46;
        this._triggerKick(t, accent * (mode === 'soft' ? 0.72 : 1.0) * fade);
      }
      return;
    }

    // Lo-Fi Jazz (Track 0) & Neo-Soul Chillhop (Track 2)
    if (mode === 'intro') {
      if (barInPhrase >= 2 && stepInBar % 4 === 2) {
        this._triggerHiHat(t, 0.22 * fade, false);
      }
      return;
    }

    // Laid-back pocket micro-delay on snare (classic J Dilla / Lo-Fi warmth)
    const snarePocket = (style === 'neosoul' ? 0.014 : 0.008) / this.getPlaybackRate();

    // Swung dusty hi-hat
    if (stepInBar % 2 === 0) {
      const vel = (stepInBar % 4 === 0 ? 0.36 : 0.24) * (mode === 'soft' ? 0.72 : 1.0) * fade;
      const isOpen = (stepInBar === 14 && barInPhrase % 2 === 1 && mode === 'full');
      this._triggerHiHat(t, vel, isOpen);
    }

    // Warm muffled kick
    const kickSteps = style === 'neosoul'
      ? (barInPhrase % 2 === 0 ? [0, 7, 10] : [0, 6, 10, 15])
      : (barInPhrase % 2 === 0 ? [0, 10] : [0, 7, 10]);
    if (kickSteps.includes(stepInBar)) {
      const vel = (stepInBar === 0 ? 0.78 : 0.56) * (mode === 'soft' ? 0.75 : 1.0) * fade;
      this._triggerKick(t, vel);
    }

    // Brushed dusty snare on beats 2 & 4 (steps 4 & 12) + subtle ghost note
    if (stepInBar === 4 || stepInBar === 12) {
      this._triggerBrushedSnare(t + snarePocket, (mode === 'soft' ? 0.44 : 0.64) * fade);
    } else if (mode === 'full' && stepInBar === 15 && barInPhrase === 3) {
      this._triggerBrushedSnare(t + snarePocket, 0.24 * fade);
    }
  }

  _startBuiltinScheduler() {
    this._stopScheduler();
    const ctx = this.ctx;
    const now = ctx ? ctx.currentTime : 0;
    const stepTrackSec = this._getStepTrackDurationSec();
    const rate = this.getPlaybackRate();

    const exactStep = this._positionSec / stepTrackSec;
    const baseStep = Math.floor(exactStep);
    const frac = exactStep - baseStep;

    if (frac > 0.12) {
      this._currentStepIndex = baseStep + 1;
      this._nextStepTime = now + ((1 - frac) * stepTrackSec) / rate;
    } else {
      this._currentStepIndex = baseStep;
      this._nextStepTime = now + 0.025;
    }

    this._resetClockAnchors();
    this._runSchedulerTick();
    this._schedulerTimer = setInterval(() => this._runSchedulerTick(), _audSCHEDULER_MS);
  }

  _runSchedulerTick() {
    if (!this.isPlaying || this.sourceType !== 'builtin') return;
    this._syncClock();

    if (this._positionSec >= this.duration) {
      this._handleTrackEnded();
      return;
    }

    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const stepTrackSec = this._getStepTrackDurationSec();
    const rate = this.getPlaybackRate();
    const stepRealSec = stepTrackSec / rate;

    // Recover cleanly if browser throttled background timers
    if (this._nextStepTime < now - 0.22) {
      this._currentStepIndex = Math.floor(this._positionSec / stepTrackSec);
      this._nextStepTime = now + 0.025;
    }

    while (this._nextStepTime < now + _audLOOKAHEAD_SEC) {
      this._scheduleBuiltinStep(this._currentStepIndex, this._nextStepTime);
      this._currentStepIndex += 1;
      this._nextStepTime += stepRealSec;
    }
  }

  _stopScheduler() {
    if (this._schedulerTimer !== null) {
      clearInterval(this._schedulerTimer);
      this._schedulerTimer = null;
    }
  }

  // --------------------------------------------------------------------------
  // Local Audio File Playback (AudioBufferSourceNode)
  // --------------------------------------------------------------------------

  _startLocalPlayback(offsetSec) {
    this._stopLocalSource(true);
    if (!this.ctx || !this.localBuffer) return;

    const now = this.ctx.currentTime;
    const clampedOffset = _audClamp(offsetSec, 0, Math.max(0, this.localBuffer.duration - 0.01));
    const token = ++this._localPlayToken;

    const src = this.ctx.createBufferSource();
    const rate = this.getPlaybackRate();
    src.buffer = this.localBuffer;
    src.playbackRate.value = rate;
    src.playbackRate.setValueAtTime(rate, now);

    // Tiny anti-click fade-in gate
    const g = this._localGateGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0.0001, now);
    g.linearRampToValueAtTime(1.0, now + 0.02);

    src.connect(this._localGateGain);
    src.onended = () => {
      if (token === this._localPlayToken && this.isPlaying && this.sourceType === 'local') {
        this._handleTrackEnded();
      }
    };

    src.start(now, clampedOffset);
    this._localSource = src;
    this._resetClockAnchors();

    // Lightweight progress watchdog for headless fallback & smooth end detection
    this._stopScheduler();
    this._schedulerTimer = setInterval(() => {
      if (!this.isPlaying || this.sourceType !== 'local') return;
      this._syncClock();
      if (this._positionSec >= this.duration) {
        this._handleTrackEnded();
      }
    }, 50);
  }

  _stopLocalSource(immediate = false) {
    this._localPlayToken += 1;
    const src = this._localSource;
    this._localSource = null;
    if (!src) return;
    src.onended = null;
    try {
      if (this.ctx && !immediate) {
        const now = this.ctx.currentTime;
        const g = this._localGateGain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(0.0001, now + 0.025);
        src.stop(now + 0.03);
      } else {
        src.stop();
      }
    } catch (_) {
      // Source may have already stopped
    }
  }

  // --------------------------------------------------------------------------
  // Tactile Hardware Foley Micro-Sounds
  // --------------------------------------------------------------------------

  playSwitchClick() {
    const ctx = this._ensureContextSync();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // 1. Mechanical brass toggle snap
    const snap = ctx.createOscillator();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(440, now);
    snap.frequency.exponentialRampToValueAtTime(135, now + 0.016);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.24, now);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    snap.connect(snapGain);
    snapGain.connect(this._foleyBus);
    snap.start(now);
    snap.stop(now + 0.028);

    // 2. Crisp contact transient + wooden chassis seat click (+11ms)
    if (this._noiseBuffer) {
      const click1 = ctx.createBufferSource();
      click1.buffer = this._noiseBuffer;
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(2150, now);
      f1.Q.setValueAtTime(2.6, now);
      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.28, now);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);
      click1.connect(f1);
      f1.connect(g1);
      g1.connect(this._foleyBus);
      click1.start(now, 0.12);
      click1.stop(now + 0.018);

      const t2 = now + 0.011;
      const click2 = ctx.createBufferSource();
      click2.buffer = this._noiseBuffer;
      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(3400, t2);
      f2.Q.setValueAtTime(3.2, t2);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.20, t2);
      g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.011);
      click2.connect(f2);
      f2.connect(g2);
      g2.connect(this._foleyBus);
      click2.start(t2, 0.45);
      click2.stop(t2 + 0.015);
    }
  }

  playNeedleDrop() {
    const ctx = this._ensureContextSync();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // 1. Warm muted stylus-meets-vinyl sub-thump
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(92, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.095);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(190, now);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.0001, now);
    tGain.gain.linearRampToValueAtTime(0.42, now + 0.005);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    thump.connect(lp);
    lp.connect(tGain);
    tGain.connect(this._masterMix);
    tGain.connect(this._foleyBus);
    thump.start(now);
    thump.stop(now + 0.19);

    // 2. Brief authentic stylus landing micro-crackle burst
    if (this._noiseBuffer) {
      const bursts = [
        { delay: 0.002, freq: 2400, dur: 0.018, amp: 0.22, offset: 0.2 },
        { delay: 0.026, freq: 3100, dur: 0.012, amp: 0.14, offset: 0.65 },
        { delay: 0.058, freq: 1850, dur: 0.014, amp: 0.11, offset: 1.1 },
      ];
      for (const b of bursts) {
        const s = ctx.createBufferSource();
        s.buffer = this._noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(b.freq, now + b.delay);
        bp.Q.setValueAtTime(2.2, now + b.delay);
        const g = ctx.createGain();
        g.gain.setValueAtTime(b.amp, now + b.delay);
        g.gain.exponentialRampToValueAtTime(0.0001, now + b.delay + b.dur);
        s.connect(bp);
        bp.connect(g);
        g.connect(this._foleyBus);
        s.start(now + b.delay, b.offset);
        s.stop(now + b.delay + b.dur + 0.01);
      }
    }
  }

  playNeedleLift() {
    const ctx = this._ensureContextSync();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // Delicate stylus lift release click + faint hollow release thud
    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(165, now);
    tone.frequency.exponentialRampToValueAtTime(72, now + 0.045);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.14, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    tone.connect(tGain);
    tGain.connect(this._foleyBus);
    tone.start(now);
    tone.stop(now + 0.07);

    if (this._noiseBuffer) {
      const tick = ctx.createBufferSource();
      tick.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2950, now);
      bp.Q.setValueAtTime(3.1, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
      tick.connect(bp);
      bp.connect(g);
      g.connect(this._foleyBus);
      tick.start(now, 0.88);
      tick.stop(now + 0.02);
    }
  }

  // --------------------------------------------------------------------------
  // Public Playback & Control API
  // --------------------------------------------------------------------------

  async play(startProgress = null) {
    await this.ensureContext();
    if (this._disposed) return;

    if (startProgress !== null && startProgress !== undefined) {
      const clamped = _audClamp(Number(startProgress) || 0, 0, 1);
      this._positionSec = clamped * this.duration;
    } else if (this._positionSec >= this.duration - 0.05) {
      this._positionSec = 0;
    }

    if (this.isPlaying && (startProgress === null || startProgress === undefined)) {
      this._fadeInCrackle();
      return;
    }

    this.isPlaying = true;
    this._updateTrackFxParams();
    this._fadeInCrackle();

    if (this.sourceType === 'local' && this.localBuffer) {
      this._startLocalPlayback(this._positionSec);
    } else {
      this._releaseActiveVoices(0.06);
      this._startBuiltinScheduler();
    }

    this._emitState();
  }

  pause() {
    if (!this.isPlaying) return;
    this._syncClock();
    this.isPlaying = false;
    this._stopScheduler();
    this._stopLocalSource(false);
    this._releaseActiveVoices(0.16);
    this._fadeOutCrackle();
    this._emitState();
  }

  stop() {
    const wasPlaying = this.isPlaying;
    if (wasPlaying) {
      this._syncClock();
    }
    this.isPlaying = false;
    this._stopScheduler();
    this._stopLocalSource(true);
    this._releaseActiveVoices(0.14);
    this._fadeOutCrackle();
    this._positionSec = 0;
    this._resetClockAnchors();
    this._emitState();
  }

  seek(progress01) {
    const clamped = _audClamp(Number(progress01) || 0, 0, 1);
    const targetSec = clamped * this.duration;
    this._positionSec = targetSec;
    this._resetClockAnchors();

    if (this.isPlaying) {
      if (targetSec >= this.duration - 0.01) {
        this._handleTrackEnded();
        return;
      }
      if (this.sourceType === 'local' && this.localBuffer) {
        this._startLocalPlayback(targetSec);
      } else {
        this._releaseActiveVoices(0.07);
        this._startBuiltinScheduler();
      }
    }

    this._emitState();
  }

  selectBuiltinTrack(index) {
    const total = BUILTIN_TRACKS.length;
    const normalized = ((Math.floor(Number(index) || 0) % total) + total) % total;
    const track = BUILTIN_TRACKS[normalized];

    this._stopScheduler();
    this._stopLocalSource(true);
    this._releaseActiveVoices(0.10);

    this.sourceType = 'builtin';
    this.currentTrackIndex = normalized;
    this.duration = track.duration;
    this._positionSec = 0;
    this._resetClockAnchors();
    this._updateTrackFxParams();

    if (this.isPlaying) {
      this._startBuiltinScheduler();
    }

    this._emitState();
  }

  selectLocalTrack() {
    if (!this.localBuffer) return false;
    this._stopScheduler();
    this._stopLocalSource(true);
    this._releaseActiveVoices(0.10);

    this.sourceType = 'local';
    this.duration = Math.max(0.1, this.localBuffer.duration);
    this._positionSec = 0;
    this._resetClockAnchors();

    if (this.isPlaying) {
      this._startLocalPlayback(0);
    }

    this._emitState();
    return true;
  }

  async loadLocalFile(file) {
    if (!file) {
      throw new Error('No audio file provided.');
    }
    const ctx = await this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));

    // Cleanly stop any current playback before mounting the new local record
    this.stop();

    const rawName = typeof file.name === 'string' ? file.name : 'Local Vinyl Track';
    const extMatch = rawName.match(/\.([^/.]+)$/);
    const extLabel = extMatch ? extMatch[1].toUpperCase() : 'AUDIO';
    const cleanTitle = rawName.replace(/\.[^/.]+$/, '').trim() || 'Local Vinyl Track';

    this.localBuffer = decoded;
    this.localTitle = cleanTitle;
    this.localSubtitle = `Local ${extLabel} · ${(decoded.sampleRate / 1000).toFixed(1)} kHz`;
    this.sourceType = 'local';
    this.duration = Math.max(0.1, decoded.duration);
    this._positionSec = 0;
    this._resetClockAnchors();
    this._emitState();

    return {
      title: this.localTitle,
      duration: decoded.duration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
    };
  }

  setRpm(rpm) {
    const targetRpm = Number(rpm) === 45 ? 45 : 33;
    if (targetRpm === this.rpm) return;

    // Commit elapsed position at the previous speed before switching RPM
    this._syncClock();
    const oldRate = this.getPlaybackRate();
    this.rpm = targetRpm;
    const newRate = this.getPlaybackRate();

    if (this.ctx && this._graphReady) {
      const now = this.ctx.currentTime;

      // Scale vinyl crackle speed with turntable platter RPM
      if (this._crackleSource) {
        this._crackleSource.playbackRate.setTargetAtTime(newRate, now, 0.04);
      }

      // Authentic speed & pitch coupling for local audio files
      if (this._localSource) {
        this._localSource.playbackRate.setTargetAtTime(newRate, now, 0.04);
      }

      // Authentic speed & pitch coupling for built-in Lo-Fi tracks
      if (this.sourceType === 'builtin') {
        if (this.isPlaying && this._nextStepTime > now) {
          this._nextStepTime = now + (this._nextStepTime - now) * (oldRate / newRate);
        }
        this._glideActiveVoicesForRpm(newRate);
        this._updateTrackFxParams();
      }
    }

    this._emitState();
  }

  setVolume(v) {
    const clamped = _audClamp(Number(v), 0, 1);
    this.volume = Number.isFinite(clamped) ? clamped : 0.78;
    if (this.ctx && this._graphReady && this._masterGain) {
      const now = this.ctx.currentTime;
      const gain = this._volumeToGain(this.volume);
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setTargetAtTime(gain, now, 0.025);
    }
    this._emitState();
  }

  setCrackleEnabled(enabled) {
    this.crackleEnabled = Boolean(enabled);
    if (this.ctx && this._graphReady && this._crackleLevelGain) {
      const now = this.ctx.currentTime;
      this._crackleLevelGain.gain.cancelScheduledValues(now);
      this._crackleLevelGain.gain.setTargetAtTime(this._computeCrackleGain(), now, 0.035);
    }
    this._emitState();
  }

  setCrackleVolume(v) {
    const clamped = _audClamp(Number(v), 0, 1);
    this.crackleVolume = Number.isFinite(clamped) ? clamped : 0.42;
    if (this.ctx && this._graphReady && this._crackleLevelGain) {
      const now = this.ctx.currentTime;
      this._crackleLevelGain.gain.cancelScheduledValues(now);
      this._crackleLevelGain.gain.setTargetAtTime(this._computeCrackleGain(), now, 0.035);
    }
    this._emitState();
  }

  // --------------------------------------------------------------------------
  // Live Getters & Diagnostics
  // --------------------------------------------------------------------------

  getPlaybackRate() {
    const mode = RPM_MODES[this.rpm] || RPM_MODES[33];
    return mode.rateMultiplier;
  }

  getCurrentTime() {
    this._syncClock();
    return _audClamp(this._positionSec, 0, this.duration);
  }

  getDuration() {
    return this.duration;
  }

  getProgress() {
    if (this.duration <= 0) return 0;
    return _audClamp(this.getCurrentTime() / this.duration, 0, 1);
  }

  getAudioLevel() {
    if (!this.ctx || !this._analyser || !this._analyserData || this.ctx.state !== 'running') {
      this._smoothedLevel *= 0.85;
      return this._smoothedLevel < 0.004 ? 0 : this._smoothedLevel;
    }
    this._analyser.getByteTimeDomainData(this._analyserData);
    let sumSq = 0;
    const len = this._analyserData.length;
    for (let i = 0; i < len; i++) {
      const centered = (this._analyserData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / len);
    const target = _audClamp(rms * 3.8, 0, 1);
    this._smoothedLevel = this._smoothedLevel * 0.65 + target * 0.35;
    return this._smoothedLevel < 0.004 ? 0 : this._smoothedLevel;
  }

  getState() {
    const track = BUILTIN_TRACKS[this.currentTrackIndex] || BUILTIN_TRACKS[0];
    const isLocal = this.sourceType === 'local' && !!this.localBuffer;
    const currentTime = this.getCurrentTime();
    const duration = this.duration;
    return {
      isPlaying: this.isPlaying,
      sourceType: this.sourceType,
      currentTrackIndex: this.currentTrackIndex,
      trackTitle: isLocal ? this.localTitle : track.title,
      trackSubtitle: isLocal ? this.localSubtitle : track.subtitle,
      rpm: this.rpm,
      rateMultiplier: this.getPlaybackRate(),
      volume: this.volume,
      crackleEnabled: this.crackleEnabled,
      crackleVolume: this.crackleVolume,
      currentTime,
      duration,
      progress: duration > 0 ? _audClamp(currentTime / duration, 0, 1) : 0,
    };
  }

  dispose() {
    this._disposed = true;
    this.isPlaying = false;
    this._stopScheduler();
    this._stopLocalSource(true);
    this._releaseActiveVoices(0.02);

    if (this._crackleSource) {
      try {
        this._crackleSource.stop();
        this._crackleSource.disconnect();
      } catch (_) {
        // Ignore
      }
      this._crackleSource = null;
    }

    if (this._wowOsc) {
      try { this._wowOsc.stop(); } catch (_) {}
      this._wowOsc = null;
    }
    if (this._flutterOsc) {
      try { this._flutterOsc.stop(); } catch (_) {}
      this._flutterOsc = null;
    }

    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      ctx.close().catch(() => {});
    }
    this._graphReady = false;
    this._activeVoices.clear();
  }
}
