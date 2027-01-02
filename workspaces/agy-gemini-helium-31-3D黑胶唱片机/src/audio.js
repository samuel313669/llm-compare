/**
 * Atelier No. 7 — Pure Web Audio API Engine
 * Warm Lo-Fi jazz synthesis, authentic vinyl surface crackle/rumble,
 * true 33⅓ / 45 RPM speed & pitch coupling, local audio file playback,
 * and subtle mechanical turntable SFX.
 *
 * Zero external dependencies. Compatible with ES modules and build.py bundling.
 */

const _AUDIO_RPM_33 = 100 / 3;
const _AUDIO_RPM_45 = 45;
const _AUDIO_DEFAULT_VOLUME = 0.74;
const _AUDIO_DEFAULT_CRACKLE = 0.52;
const _AUDIO_MASTER_MAX = 0.85;
const _AUDIO_CRACKLE_MAX = 0.48;
const _AUDIO_STEPS_PER_BAR = 16;
const _AUDIO_BARS_PER_LOOP = 4;
const _AUDIO_STEPS_PER_LOOP = _AUDIO_STEPS_PER_BAR * _AUDIO_BARS_PER_LOOP;
const _AUDIO_LOOKAHEAD_SEC = 0.14;
const _AUDIO_SCHEDULER_MS = 25;

export const BUILT_IN_TRACKS = {
  classic: {
    id: 'classic',
    title: 'Midnight Velvet',
    artist: 'Quartette',
    editionLabel: '经典黑胶',
    bpm: 72,
    duration: 64,
  },
  amber: {
    id: 'amber',
    title: 'Amber Rain',
    artist: 'Kyoto Lounge',
    editionLabel: '琥珀透明彩胶',
    bpm: 66,
    duration: 68,
  },
  cream: {
    id: 'cream',
    title: 'Sunday Breeze',
    artist: 'Café Trio',
    editionLabel: '奶油白胶',
    bpm: 76,
    duration: 60,
  },
};

/**
 * Musical scores for each built-in 4-bar seamless Lo-Fi jazz loop.
 * All pitches are MIDI note numbers (C4 = 60, A4 = 69).
 */
const _AUDIO_SCORES = {
  // Fm9 -> Bb13 -> Ebmaj9 -> Cm11 (Midnight Rhodes + walking upright + brushes + celesta)
  classic: {
    swing: 0.59,
    chordVoice: 'rhodes',
    melodyVoice: 'celesta',
    drumStyle: 'swing',
    reverbSend: 0.27,
    chords: [
      { step: 0, dur: 14, notes: [51, 56, 60, 67], vel: 0.56 },   // Fm9: Eb3 Ab3 C4 G4
      { step: 11, dur: 4.5, notes: [51, 56, 60, 67], vel: 0.28 }, // gentle comping push
      { step: 16, dur: 14, notes: [56, 60, 62, 67], vel: 0.52 },  // Bb13: Ab3 C4 D4 G4
      { step: 28, dur: 3.8, notes: [56, 60, 62, 67], vel: 0.24 },
      { step: 32, dur: 14, notes: [55, 58, 62, 65], vel: 0.58 },  // Ebmaj9: G3 Bb3 D4 F4
      { step: 44, dur: 3.8, notes: [55, 58, 62, 65], vel: 0.26 },
      { step: 48, dur: 13.5, notes: [53, 55, 58, 63], vel: 0.52 }, // Cm11: F3 G3 Bb3 Eb4
      { step: 61, dur: 3.2, notes: [53, 55, 58, 63], vel: 0.25 },
    ],
    bass: [
      { step: 0, dur: 3.8, note: 41, vel: 0.72 },   // F2
      { step: 4, dur: 3.6, note: 48, vel: 0.56 },   // C3
      { step: 8, dur: 3.6, note: 44, vel: 0.62 },   // Ab2
      { step: 12, dur: 3.6, note: 45, vel: 0.54 },  // A2 -> chromatic into Bb
      { step: 16, dur: 3.8, note: 46, vel: 0.70 },  // Bb2
      { step: 20, dur: 3.6, note: 41, vel: 0.55 },  // F2
      { step: 24, dur: 3.6, note: 43, vel: 0.60 },  // G2
      { step: 28, dur: 3.6, note: 38, vel: 0.56 },  // D2 -> half-step into Eb
      { step: 32, dur: 3.8, note: 39, vel: 0.74 },  // Eb2
      { step: 36, dur: 3.6, note: 43, vel: 0.56 },  // G2
      { step: 40, dur: 3.6, note: 46, vel: 0.62 },  // Bb2
      { step: 44, dur: 3.6, note: 47, vel: 0.53 },  // B2 -> into C3
      { step: 48, dur: 3.8, note: 48, vel: 0.68 },  // C3
      { step: 52, dur: 3.6, note: 43, vel: 0.54 },  // G2
      { step: 56, dur: 3.6, note: 41, vel: 0.60 },  // F2
      { step: 60, dur: 3.6, note: 40, vel: 0.56 },  // E2 -> turnaround to F2
    ],
    melodyA: [
      { step: 4, dur: 4.5, note: 72, vel: 0.28 },   // C5
      { step: 8, dur: 4.0, note: 75, vel: 0.30 },   // Eb5
      { step: 12, dur: 5.5, note: 79, vel: 0.32 },  // G5
      { step: 20, dur: 5.0, note: 77, vel: 0.30 },  // F5
      { step: 26, dur: 3.5, note: 74, vel: 0.25 },  // D5
      { step: 30, dur: 3.0, note: 72, vel: 0.24 },  // C5
      { step: 34, dur: 5.0, note: 70, vel: 0.26 },  // Bb4
      { step: 40, dur: 4.0, note: 74, vel: 0.29 },  // D5
      { step: 44, dur: 5.0, note: 77, vel: 0.31 },  // F5
      { step: 50, dur: 4.5, note: 75, vel: 0.28 },  // Eb5
      { step: 56, dur: 4.0, note: 79, vel: 0.27 },  // G5
      { step: 60, dur: 3.5, note: 77, vel: 0.24 },  // F5
    ],
    melodyB: [
      { step: 2, dur: 5.0, note: 79, vel: 0.25 },   // G5
      { step: 6, dur: 4.0, note: 77, vel: 0.27 },   // F5
      { step: 10, dur: 5.5, note: 75, vel: 0.29 },  // Eb5
      { step: 18, dur: 5.0, note: 74, vel: 0.28 },  // D5
      { step: 24, dur: 6.0, note: 77, vel: 0.31 },  // F5
      { step: 34, dur: 4.5, note: 82, vel: 0.24 },  // Bb5 airy echo
      { step: 38, dur: 4.0, note: 79, vel: 0.26 },  // G5
      { step: 42, dur: 6.0, note: 74, vel: 0.28 },  // D5
      { step: 52, dur: 5.0, note: 75, vel: 0.27 },  // Eb5
      { step: 58, dur: 4.5, note: 72, vel: 0.24 },  // C5
    ],
  },

  // Dm9 -> G13 -> Cmaj9 -> A7alt (Rainy neo-soul Rhodes w/ stereo pan vibrato + deep sub + delicate brushes)
  amber: {
    swing: 0.62,
    chordVoice: 'neosoul',
    melodyVoice: 'dreamKeys',
    drumStyle: 'rainy',
    reverbSend: 0.33,
    chords: [
      { step: 0, dur: 11.5, notes: [53, 57, 60, 64], vel: 0.56 },  // Dm9: F3 A3 C4 E4
      { step: 10, dur: 5.6, notes: [53, 57, 60, 64], vel: 0.32 },
      { step: 16, dur: 11.5, notes: [53, 57, 59, 64], vel: 0.54 }, // G13: F3 A3 B3 E4
      { step: 26, dur: 5.6, notes: [53, 57, 59, 64], vel: 0.30 },
      { step: 32, dur: 12.0, notes: [52, 55, 59, 62], vel: 0.58 }, // Cmaj9: E3 G3 B3 D4
      { step: 42, dur: 5.6, notes: [52, 55, 59, 62], vel: 0.30 },
      { step: 48, dur: 11.5, notes: [55, 58, 61, 65], vel: 0.52 }, // A7alt: G3 Bb3 C#4 F4
      { step: 58, dur: 5.5, notes: [55, 58, 61, 65], vel: 0.29 },
    ],
    bass: [
      { step: 0, dur: 9.0, note: 38, vel: 0.78 },   // D2
      { step: 10, dur: 3.6, note: 45, vel: 0.54 },  // A2
      { step: 14, dur: 2.2, note: 48, vel: 0.44 },  // C3
      { step: 16, dur: 9.0, note: 43, vel: 0.76 },  // G2
      { step: 26, dur: 3.5, note: 41, vel: 0.52 },  // F2
      { step: 30, dur: 2.2, note: 38, vel: 0.44 },  // D2
      { step: 32, dur: 9.2, note: 36, vel: 0.80 },  // C2 deep warm sub
      { step: 42, dur: 3.6, note: 43, vel: 0.54 },  // G2
      { step: 46, dur: 2.2, note: 47, vel: 0.46 },  // B2
      { step: 48, dur: 7.4, note: 45, vel: 0.74 },  // A2
      { step: 56, dur: 3.6, note: 43, vel: 0.54 },  // G2
      { step: 60, dur: 3.4, note: 40, vel: 0.52 },  // E2 -> into D2
    ],
    melodyA: [
      { step: 2, dur: 5.5, note: 81, vel: 0.27 },   // A5
      { step: 6, dur: 4.5, note: 79, vel: 0.24 },   // G5
      { step: 12, dur: 5.0, note: 76, vel: 0.28 },  // E5
      { step: 20, dur: 5.0, note: 74, vel: 0.26 },  // D5
      { step: 26, dur: 4.8, note: 76, vel: 0.27 },  // E5
      { step: 30, dur: 3.8, note: 69, vel: 0.22 },  // A4
      { step: 34, dur: 5.5, note: 79, vel: 0.28 },  // G5
      { step: 40, dur: 4.2, note: 76, vel: 0.25 },  // E5
      { step: 44, dur: 4.0, note: 74, vel: 0.23 },  // D5
      { step: 50, dur: 5.0, note: 70, vel: 0.24 },  // Bb4 (b9 shimmer)
      { step: 56, dur: 4.2, note: 69, vel: 0.23 },  // A4
      { step: 60, dur: 4.2, note: 77, vel: 0.25 },  // F5 (#5 -> E5/Dm9)
    ],
    melodyB: [
      { step: 4, dur: 6.0, note: 76, vel: 0.25 },   // E5
      { step: 10, dur: 5.0, note: 79, vel: 0.26 },  // G5
      { step: 18, dur: 5.5, note: 81, vel: 0.24 },  // A5
      { step: 24, dur: 5.5, note: 79, vel: 0.23 },  // G5
      { step: 34, dur: 6.5, note: 72, vel: 0.27 },  // C5
      { step: 42, dur: 5.5, note: 74, vel: 0.26 },  // D5
      { step: 50, dur: 5.5, note: 73, vel: 0.23 },  // C#5
      { step: 58, dur: 5.2, note: 76, vel: 0.24 },  // E5
    ],
  },

  // Am9 -> D13 -> Gmaj9 -> E7#9 (Sunny morning bossa-jazz + bouncy bass + shaker + vibraphone)
  cream: {
    swing: 0.52,
    chordVoice: 'bossaKeys',
    melodyVoice: 'vibraphone',
    drumStyle: 'bossa',
    reverbSend: 0.23,
    chords: [
      { step: 0, dur: 5.2, notes: [55, 59, 60, 64], vel: 0.50 },  // Am9: G3 B3 C4 E4
      { step: 6, dur: 5.0, notes: [55, 59, 60, 64], vel: 0.42 },
      { step: 12, dur: 3.8, notes: [55, 59, 60, 64], vel: 0.40 },
      { step: 18, dur: 3.8, notes: [54, 57, 59, 64], vel: 0.48 }, // D13: F#3 A3 B3 E4
      { step: 22, dur: 3.8, notes: [54, 57, 59, 64], vel: 0.40 },
      { step: 26, dur: 5.2, notes: [54, 57, 59, 64], vel: 0.44 },
      { step: 32, dur: 5.2, notes: [54, 57, 59, 62], vel: 0.52 }, // Gmaj9: F#3 A3 B3 D4
      { step: 38, dur: 5.0, notes: [54, 57, 59, 62], vel: 0.42 },
      { step: 44, dur: 3.8, notes: [54, 57, 59, 62], vel: 0.42 },
      { step: 50, dur: 3.8, notes: [56, 62, 64, 67], vel: 0.48 }, // E7#9: G#3 D4 E4 G4
      { step: 54, dur: 3.8, notes: [56, 62, 64, 67], vel: 0.40 },
      { step: 58, dur: 5.2, notes: [56, 62, 64, 67], vel: 0.44 },
    ],
    bass: [
      { step: 0, dur: 5.4, note: 45, vel: 0.72 },   // A2
      { step: 6, dur: 1.8, note: 40, vel: 0.46 },   // E2
      { step: 8, dur: 5.2, note: 40, vel: 0.64 },   // E2
      { step: 14, dur: 1.9, note: 43, vel: 0.46 },  // G2
      { step: 16, dur: 5.4, note: 38, vel: 0.72 },  // D2
      { step: 22, dur: 1.8, note: 45, vel: 0.46 },  // A2
      { step: 24, dur: 5.2, note: 45, vel: 0.64 },  // A2
      { step: 30, dur: 1.9, note: 42, vel: 0.48 },  // F#2
      { step: 32, dur: 5.4, note: 43, vel: 0.74 },  // G2
      { step: 38, dur: 1.8, note: 38, vel: 0.46 },  // D2
      { step: 40, dur: 5.2, note: 38, vel: 0.64 },  // D2
      { step: 46, dur: 1.9, note: 42, vel: 0.48 },  // F#2
      { step: 48, dur: 5.4, note: 40, vel: 0.72 },  // E2
      { step: 54, dur: 1.8, note: 47, vel: 0.48 },  // B2
      { step: 56, dur: 5.2, note: 44, vel: 0.62 },  // G#2
      { step: 62, dur: 1.9, note: 47, vel: 0.46 },  // B2 -> into A2
    ],
    melodyA: [
      { step: 0, dur: 3.5, note: 76, vel: 0.31 },   // E5
      { step: 3, dur: 3.0, note: 79, vel: 0.27 },   // G5
      { step: 6, dur: 4.0, note: 81, vel: 0.33 },   // A5
      { step: 10, dur: 3.5, note: 83, vel: 0.28 },  // B5
      { step: 14, dur: 3.5, note: 79, vel: 0.24 },  // G5
      { step: 18, dur: 3.8, note: 78, vel: 0.30 },  // F#5
      { step: 22, dur: 3.2, note: 76, vel: 0.26 },  // E5
      { step: 24, dur: 4.2, note: 74, vel: 0.31 },  // D5
      { step: 28, dur: 3.8, note: 71, vel: 0.25 },  // B4
      { step: 32, dur: 4.0, note: 74, vel: 0.31 },  // D5
      { step: 36, dur: 3.0, note: 78, vel: 0.28 },  // F#5
      { step: 38, dur: 4.2, note: 81, vel: 0.33 },  // A5
      { step: 42, dur: 3.8, note: 79, vel: 0.29 },  // G5
      { step: 46, dur: 3.2, note: 76, vel: 0.25 },  // E5
      { step: 48, dur: 4.0, note: 79, vel: 0.30 },  // G5 (#9 sparkle)
      { step: 52, dur: 3.6, note: 76, vel: 0.27 },  // E5
      { step: 56, dur: 3.8, note: 74, vel: 0.26 },  // D5
      { step: 60, dur: 3.2, note: 71, vel: 0.24 },  // B4
    ],
    melodyB: [
      { step: 2, dur: 4.5, note: 81, vel: 0.28 },   // A5
      { step: 8, dur: 4.0, note: 79, vel: 0.30 },   // G5
      { step: 12, dur: 4.0, note: 76, vel: 0.27 },  // E5
      { step: 16, dur: 4.2, note: 74, vel: 0.28 },  // D5
      { step: 22, dur: 3.6, note: 78, vel: 0.29 },  // F#5
      { step: 26, dur: 4.5, note: 76, vel: 0.27 },  // E5
      { step: 34, dur: 4.0, note: 79, vel: 0.30 },  // G5
      { step: 40, dur: 4.2, note: 83, vel: 0.31 },  // B5
      { step: 44, dur: 4.0, note: 81, vel: 0.28 },  // A5
      { step: 50, dur: 4.0, note: 76, vel: 0.26 },  // E5
      { step: 56, dur: 4.0, note: 71, vel: 0.25 },  // B4
      { step: 60, dur: 3.8, note: 74, vel: 0.26 },  // D5
    ],
  },
};

function _audioClamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return n < min ? min : (n > max ? max : n);
}

function _audioMidiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function _audioMulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _audioCreateTapeCurve(samples = 1024, drive = 1.65) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Gentle asymmetric warm tube/tape saturation (very subtle even harmonic bloom)
    curve[i] = Math.tanh((x + 0.035 * x * x) * drive) / norm;
  }
  return curve;
}

function _audioStripExtension(filename) {
  if (!filename || typeof filename !== 'string') return '本地黑胶唱片';
  const base = filename.split(/[/\\]/).pop() || filename;
  const stripped = base.replace(/\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i, '').replace(/\.[^.]{1,5}$/, '').trim();
  return stripped || '本地黑胶唱片';
}

function _audioVolumeToGain(v) {
  const c = _audioClamp(v, 0, 1);
  return Math.pow(c, 1.8) * _AUDIO_MASTER_MAX;
}

function _audioCrackleToGain(enabled, level) {
  if (!enabled) return 0;
  const c = _audioClamp(level, 0, 1);
  return Math.pow(c, 1.35) * _AUDIO_CRACKLE_MAX;
}

function _audioCreateRoomImpulse(ctx, durationSec = 1.6) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const rand = _audioMulberry32(7071964);
  const preDelay = Math.floor(sr * 0.012);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lpState = 0;
    let hpState = 0;
    let prevIn = 0;

    // Gentle early wood-room reflections
    const earlyTaps = ch === 0
      ? [[0.014, 0.34], [0.027, 0.24], [0.041, 0.16], [0.058, 0.12]]
      : [[0.017, 0.32], [0.031, 0.23], [0.047, 0.15], [0.063, 0.11]];
    for (let i = 0; i < earlyTaps.length; i++) {
      const idx = Math.floor(earlyTaps[i][0] * sr);
      if (idx < len) data[idx] += earlyTaps[i][1] * (ch === 0 ? 1 : -1);
    }

    for (let i = preDelay; i < len; i++) {
      const t = (i - preDelay) / (len - preDelay);
      // Smooth exponential tail with subtle warm HF damping over time
      const env = Math.pow(1 - t, 2.35) * (1 - Math.exp(-(i - preDelay) / (sr * 0.018)));
      const white = rand() * 2 - 1;
      // Progressive lowpass coefficient makes later reverb darker & velvetier
      const alpha = 0.28 * (1 - t * 0.65) + 0.06;
      lpState += alpha * (white - lpState);
      // Gentle highpass (~110 Hz) keeps reverb out of bass mud
      const hpOut = 0.985 * (hpState + lpState - prevIn);
      prevIn = lpState;
      hpState = hpOut;
      data[i] += hpOut * env * 0.52;
    }
  }
  return buf;
}

/**
 * Generates a seamless 6-second stereo vinyl surface crackle buffer:
 * - Warm filtered pink/brown dust hiss ("沙沙" carpet, ~1–4 kHz band warmth)
 * - Soft cluster-distributed vinyl micro-pops & cozy crackles ("噼啪")
 * - Subtle ~52 Hz stylus groove rumble with faint 0.5 Hz (3 cycles/6s) platter swell
 */
function _audioCreateVinylCrackleBuffer(ctx, durationSec = 6.0) {
  const sr = ctx.sampleRate;
  const len = Math.max(1024, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const rand = _audioMulberry32(19710824);

  // Subtle shared platter revolution swell (exact 3 cycles in 6s => 0.5 Hz, near 33⅓ RPM = 0.556 Hz)
  const twoPi = Math.PI * 2;
  const xfadeLen = Math.floor(sr * 0.14);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    const raw = new Float32Array(len + xfadeLen);

    // Paul Kellet pink filter state + brown noise state
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let brown = 0;
    let hp1 = 0, prevPink = 0;
    let lp1 = 0;
    let lpRumble = 0;
    const chPhase = ch * 0.35;

    for (let i = 0; i < raw.length; i++) {
      const white = rand() * 2 - 1;
      // Pink noise
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
      b6 = white * 0.115926;

      // Brown noise for cozy vinyl body & low-end groove rumble
      brown = (brown + 0.02 * white) / 1.02;

      // Bandpass pink hiss gently into ~900 Hz - 4.0 kHz warm lacquer air
      const hpOut = 0.915 * (hp1 + pink - prevPink);
      prevPink = pink;
      hp1 = hpOut;
      lp1 += 0.34 * (hpOut - lp1);

      // Gentle ~52 Hz motor hum + faint 104 Hz overtone + low rumble
      const tSec = (i % len) / sr;
      const revMod = 0.82 + 0.18 * Math.sin(twoPi * 0.5 * tSec + chPhase);
      const hum = Math.sin(twoPi * 52 * tSec + chPhase) * 0.014
        + Math.sin(twoPi * 104 * tSec + chPhase * 1.7) * 0.004;
      lpRumble += 0.018 * (brown * 3.8 - lpRumble);

      raw[i] = lp1 * 1.35 * revMod + brown * 0.16 + lpRumble * 0.28 + hum * 1.35;
    }

    // Equal-power wrap crossfade for seamless hiss/rumble looping
    for (let i = 0; i < len; i++) {
      if (i < xfadeLen) {
        const w = i / xfadeLen;
        const fadeIn = Math.sin(w * Math.PI * 0.5);
        const fadeOut = Math.cos(w * Math.PI * 0.5);
        data[i] = raw[i] * fadeIn + raw[len + i] * fadeOut;
      } else {
        data[i] = raw[i];
      }
    }
  }

  // Layer soft vinyl micro-pops & crackle clusters wrapped modulo len
  const left = buf.getChannelData(0);
  const right = buf.getChannelData(1);

  const addPop = (centerIdx, amp, decayMs, pan, toneHz) => {
    const decaySamples = Math.max(8, Math.floor((decayMs / 1000) * sr));
    const total = Math.min(decaySamples * 5, 220);
    const lGain = Math.cos((pan * 0.5 + 0.5) * Math.PI * 0.5) * 1.15;
    const rGain = Math.sin((pan * 0.5 + 0.5) * Math.PI * 0.5) * 1.15;
    const polarity = rand() > 0.48 ? 1 : -1;
    const omega = (twoPi * toneHz) / sr;
    for (let k = 0; k < total; k++) {
      const idx = (centerIdx + k) % len;
      const env = Math.exp(-k / decaySamples) * (1 - Math.exp(-k / 2.2));
      // Rounded impulse + damped stylus resonance so crackles sound warm, never harsh digital spikes
      const body = (Math.sin(k * omega + 0.35) * 0.65 + Math.exp(-k / 4.5) * 0.45) * polarity;
      const v = body * env * amp;
      left[idx] += v * lGain;
      right[idx] += v * rGain;
    }
  };

  // Fine gentle micro-crackles (high density, very soft)
  const microCount = Math.floor(durationSec * 32);
  for (let i = 0; i < microCount; i++) {
    const base = Math.floor(rand() * len);
    const amp = 0.085 + Math.pow(rand(), 2.2) * 0.22;
    const pan = (rand() * 2 - 1) * 0.65;
    addPop(base, amp, 0.28 + rand() * 0.42, pan, 1900 + rand() * 2100);
    // Occasional dust doublet
    if (rand() < 0.32) {
      addPop(base + Math.floor(sr * (0.008 + rand() * 0.024)), amp * 0.65, 0.32, pan * 0.8, 1600 + rand() * 1400);
    }
  }

  // Cozy mid pops (classic "噼啪" vinyl warmth, well-behaved peaks)
  const popCount = Math.floor(durationSec * 5.8);
  for (let i = 0; i < popCount; i++) {
    const base = Math.floor(rand() * len);
    const amp = 0.28 + Math.pow(rand(), 1.8) * 0.38;
    const pan = (rand() * 2 - 1) * 0.45;
    addPop(base, amp, 0.55 + rand() * 0.78, pan, 1050 + rand() * 1250);
  }

  // Soft ceiling limiter inside the buffer so nothing ever clips harshly
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = Math.tanh(data[i] * 1.15) * 0.72;
    }
  }

  return buf;
}

function _audioDecodeDataCompat(ctx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    try {
      const maybePromise = ctx.decodeAudioData(
        arrayBuffer,
        (decoded) => resolve(decoded),
        (err) => reject(err || new Error('Decode failed'))
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

export class VinylAudioEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks || {};

    this.ctx = null;
    this.musicBus = null;
    this.toneFilter = null;
    this.tapeSaturator = null;
    this.reverbSend = null;
    this.reverbConvolver = null;
    this.reverbReturn = null;
    this.compressor = null;
    this.masterGain = null;

    this.crackleBus = null;
    this.crackleEnvGain = null;
    this.crackleGain = null;
    this.crackleBuffer = null;
    this.crackleSource = null;

    this.sfxBus = null;
    this._noiseBuffer = null;

    // Playback & turntable state
    this.editionId = 'classic';
    this.isLocal = false;
    this.localBuffer = null;
    this.localTitle = '';
    this.localSource = null;
    this._localPlayGen = 0;

    this.isPlaying = false;
    this.rpm = 33;
    this.speedRatio = 1.0;
    this.volume = _AUDIO_DEFAULT_VOLUME;
    this.crackleEnabled = true;
    this.crackleLevel = _AUDIO_DEFAULT_CRACKLE;
    this.stylusDown = false;
    this.stylusSpinning = false;

    this.trackPos = 0;
    this.duration = BUILT_IN_TRACKS.classic.duration;
    this._lastClockTime = null;
    this._lastReportedProgress = -1;

    // Built-in lookahead scheduler state
    this._schedulerTimer = null;
    this._nextNoteTime = 0;
    this._stepIndex = 0;
    this._phraseBar = 0;
    this._activeTonalVoices = [];
    this._disposed = false;
  }

  _getCurrentTrackMeta() {
    if (this.isLocal) {
      return {
        id: this.editionId,
        title: this.localTitle || '本地黑胶唱片',
        artist: '本地音频',
        bpm: 72,
        duration: this.localBuffer ? this.localBuffer.duration : 0,
      };
    }
    return BUILT_IN_TRACKS[this.editionId] || BUILT_IN_TRACKS.classic;
  }

  _getMasterGainTarget() {
    return _audioVolumeToGain(this.volume);
  }

  _getCrackleGainTarget() {
    return _audioCrackleToGain(this.crackleEnabled, this.crackleLevel);
  }

  _getCrackleEnvTarget(isDown, isSpinning) {
    if (isDown && isSpinning) return 1.0;
    if (isDown && !isSpinning) return 0.22;
    if (!isDown && isSpinning) return 0.08;
    return 0.0;
  }

  _emitState() {
    if (typeof this.callbacks.onStateChange === 'function') {
      try {
        this.callbacks.onStateChange(this.getState());
      } catch (_err) {
        // Ignore observer errors
      }
    }
  }

  _emitProgress(force = false) {
    const p = this.duration > 0 ? _audioClamp(this.trackPos / this.duration, 0, 1) : 0;
    if (!force && Math.abs(p - this._lastReportedProgress) < 0.0005) return;
    this._lastReportedProgress = p;
    if (typeof this.callbacks.onProgress === 'function') {
      try {
        this.callbacks.onProgress(p, this.trackPos, this.duration);
      } catch (_err) {
        // Ignore observer errors
      }
    }
  }

  ensureContext() {
    if (this._disposed) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try {
          const res = this.ctx.resume();
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (_err) {
          // Safe in autoplay-locked browsers
        }
      }
      return this.ctx;
    }

    const AudioCtx = (typeof window !== 'undefined')
      ? (window.AudioContext || window.webkitAudioContext)
      : null;
    if (!AudioCtx) return null;

    let ctx;
    try {
      ctx = new AudioCtx();
    } catch (_err) {
      return null;
    }
    this.ctx = ctx;

    // Master output & warm analog mastering chain:
    // musicBus -> lowpass (~4200Hz) -> soft tape saturation -> compressor -> masterGain -> destination
    //                                    └-> reverbSend -> convolver (1.6s stereo IR) -> reverbReturn -> compressor
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this._getMasterGainTarget();
    this.masterGain.connect(ctx.destination);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3.2;
    this.compressor.attack.value = 0.012;
    this.compressor.release.value = 0.18;
    this.compressor.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.92;

    this.toneFilter = ctx.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.frequency.value = 4200;
    this.toneFilter.Q.value = 0.65;

    this.tapeSaturator = ctx.createWaveShaper();
    this.tapeSaturator.curve = _audioCreateTapeCurve(1024, 1.55);
    this.tapeSaturator.oversample = '2x';

    this.reverbSend = ctx.createGain();
    const score = _AUDIO_SCORES[this.editionId] || _AUDIO_SCORES.classic;
    this.reverbSend.gain.value = score.reverbSend;

    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = _audioCreateRoomImpulse(ctx, 1.6);

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.68;

    this.musicBus.connect(this.toneFilter);
    this.toneFilter.connect(this.tapeSaturator);
    this.tapeSaturator.connect(this.compressor);
    this.tapeSaturator.connect(this.reverbSend);
    this.reverbSend.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.compressor);

    // Separate vinyl surface crackle chain:
    // crackleBus -> crackleEnvGain (stylus envelope) -> crackleGain (toggle & slider) -> masterGain
    this.crackleBus = ctx.createGain();
    this.crackleBus.gain.value = 1.0;

    this.crackleEnvGain = ctx.createGain();
    this.crackleEnvGain.gain.value = this._getCrackleEnvTarget(this.stylusDown, this.stylusSpinning);

    this.crackleGain = ctx.createGain();
    this.crackleGain.gain.value = this._getCrackleGainTarget();

    this.crackleBus.connect(this.crackleEnvGain);
    this.crackleEnvGain.connect(this.crackleGain);
    this.crackleGain.connect(this.masterGain);

    // Separate mechanical switch/stylus SFX bus
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.85;
    this.sfxBus.connect(this.compressor);

    // Shared short white noise buffer for brushes & switch clicks
    const nLen = Math.floor(ctx.sampleRate * 0.6);
    this._noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = this._noiseBuffer.getChannelData(0);
    const nRand = _audioMulberry32(909033);
    for (let i = 0; i < nLen; i++) {
      nData[i] = nRand() * 2 - 1;
    }

    // Build & start seamless 6s vinyl crackle loop
    this._initCrackleLoop();

    if (this.ctx.state === 'suspended') {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_err) {
        // Autoplay restriction — will resume on next user gesture
      }
    }

    return ctx;
  }

  _initCrackleLoop() {
    if (!this.ctx || !this.crackleBus) return;
    if (!this.crackleBuffer) {
      this.crackleBuffer = _audioCreateVinylCrackleBuffer(this.ctx, 6.0);
    }
    this._stopCrackleSource();
    const src = this.ctx.createBufferSource();
    src.buffer = this.crackleBuffer;
    src.loop = true;
    src.playbackRate.value = 1 + (this.speedRatio - 1) * 0.55;
    src.connect(this.crackleBus);
    src.start(0);
    this.crackleSource = src;
  }

  _stopCrackleSource() {
    if (this.crackleSource) {
      try {
        this.crackleSource.stop();
        this.crackleSource.disconnect();
      } catch (_err) {
        // Already stopped
      }
      this.crackleSource = null;
    }
  }

  _stopLocalSource() {
    this._localPlayGen += 1;
    if (this.localSource) {
      this.localSource.onended = null;
      try {
        this.localSource.stop();
        this.localSource.disconnect();
      } catch (_err) {
        // Already stopped
      }
      this.localSource = null;
    }
  }

  _startLocalSourceAt(offsetSec) {
    if (!this.localBuffer) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus) return;

    this._stopLocalSource();
    const gen = this._localPlayGen;
    const src = ctx.createBufferSource();
    src.buffer = this.localBuffer;
    src.playbackRate.value = this.speedRatio;
    src.connect(this.musicBus);

    src.onended = () => {
      if (this._disposed || gen !== this._localPlayGen || !this.isPlaying) return;
      this._handleNaturalEnd();
    };

    const safeOffset = _audioClamp(offsetSec, 0, Math.max(0, this.localBuffer.duration - 0.005));
    try {
      src.start(0, safeOffset);
      this.localSource = src;
    } catch (_err) {
      this.localSource = null;
    }
  }

  _fadeOutActiveVoices(fadeSec = 0.07) {
    if (!this.ctx || this._activeTonalVoices.length === 0) {
      this._activeTonalVoices = [];
      return;
    }
    const now = this.ctx.currentTime;
    const voices = this._activeTonalVoices;
    this._activeTonalVoices = [];
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      if (!v) continue;
      if (v.envGain) {
        try {
          v.envGain.gain.cancelScheduledValues(now);
          v.envGain.gain.setValueAtTime(Math.max(0.0001, v.envGain.gain.value), now);
          v.envGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        } catch (_err) {
          // Ignore parameter ramp edge cases
        }
      }
      for (let j = 0; j < v.oscs.length; j++) {
        const entry = v.oscs[j];
        try {
          entry.osc.stop(now + fadeSec + 0.02);
        } catch (_err) {
          // Already scheduled to stop
        }
      }
    }
  }

  _trackTonalVoice(voice) {
    this._activeTonalVoices.push(voice);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      // Prune expired voices periodically
      if (this._activeTonalVoices.length > 48) {
        this._activeTonalVoices = this._activeTonalVoices.filter((v) => v.endTime > now);
      }
    }
  }

  _stopScheduler() {
    if (this._schedulerTimer !== null) {
      clearInterval(this._schedulerTimer);
      this._schedulerTimer = null;
    }
  }

  _startScheduler() {
    this._stopScheduler();
    if (!this.ctx || this.isLocal) return;
    this._nextNoteTime = this.ctx.currentTime + 0.035;
    this._schedulerTimer = setInterval(() => this._runScheduler(), _AUDIO_SCHEDULER_MS);
    this._runScheduler();
  }

  _getStepDurationSec(bpm) {
    return (60 / bpm) / 4 / this.speedRatio;
  }

  _getSwingOffsetSec(stepInLoop, stepDur, swingRatio) {
    // Classic jazz swing delays odd 8th-note subdivisions (steps % 4 === 2)
    // and gently leans odd 16th skips for a natural brushed pocket
    const pos = stepInLoop % 4;
    if (pos === 2) {
      return (swingRatio - 0.5) * stepDur * 2.0;
    }
    if (pos === 1 || pos === 3) {
      return (swingRatio - 0.5) * stepDur * 0.65;
    }
    return 0;
  }

  _runScheduler() {
    if (this._disposed || !this.isPlaying || this.isLocal || !this.ctx) return;
    if (this.ctx.state !== 'running') return;

    const meta = BUILT_IN_TRACKS[this.editionId] || BUILT_IN_TRACKS.classic;
    const score = _AUDIO_SCORES[this.editionId] || _AUDIO_SCORES.classic;
    const now = this.ctx.currentTime;

    // Resync gently if returning from tab sleep or sudden RPM jump
    if (this._nextNoteTime < now - 0.12) {
      this._nextNoteTime = now + 0.02;
    }
    if (this._nextNoteTime > now + 0.45) {
      this._nextNoteTime = now + 0.04;
    }

    while (this._nextNoteTime < now + _AUDIO_LOOKAHEAD_SEC) {
      const stepDur = this._getStepDurationSec(meta.bpm);
      const stepInLoop = this._stepIndex % _AUDIO_STEPS_PER_LOOP;
      const phraseIndex = Math.floor(this._stepIndex / _AUDIO_STEPS_PER_LOOP);
      const scheduledTime = this._nextNoteTime + this._getSwingOffsetSec(stepInLoop, stepDur, score.swing);

      this._scheduleStep(score, stepInLoop, phraseIndex, Math.max(now, scheduledTime), stepDur);

      this._stepIndex += 1;
      this._phraseBar = Math.floor((this._stepIndex % _AUDIO_STEPS_PER_LOOP) / _AUDIO_STEPS_PER_BAR);
      this._nextNoteTime += stepDur;
    }
  }

  _scheduleStep(score, stepInLoop, phraseIndex, time, stepDur) {
    const ratio = this.speedRatio;
    const bar = Math.floor(stepInLoop / _AUDIO_STEPS_PER_BAR);
    const barStep = stepInLoop % _AUDIO_STEPS_PER_BAR;
    // Gentle organic dynamics across alternating 4-bar phrases
    const phraseWave = (phraseIndex % 2 === 0) ? 1.0 : 0.94;

    // 1. Chords (Rhodes / Neo-Soul / Bossa keys)
    for (let i = 0; i < score.chords.length; i++) {
      const ev = score.chords[i];
      if (ev.step === stepInLoop) {
        this._playChordEvent(ev, score.chordVoice, time, ev.dur * stepDur, ratio, phraseWave);
      }
    }

    // 2. Upright / Sub bass
    for (let i = 0; i < score.bass.length; i++) {
      const ev = score.bass[i];
      if (ev.step === stepInLoop) {
        this._playBassNote(ev.note, ev.vel * phraseWave, score.chordVoice === 'neosoul', time, ev.dur * stepDur, ratio);
      }
    }

    // 3. Sparse healing top melody (alternates A/B phrases for lush variation)
    const melodyList = (phraseIndex % 2 === 0) ? score.melodyA : score.melodyB;
    for (let i = 0; i < melodyList.length; i++) {
      const ev = melodyList[i];
      if (ev.step === stepInLoop) {
        // Skip first intro phrase's very last pickup softly for natural entrance
        if (phraseIndex === 0 && stepInLoop < 4 && score.melodyVoice === 'celesta') continue;
        this._playMelodyNote(ev.note, ev.vel * phraseWave, score.melodyVoice, time, ev.dur * stepDur, ratio);
      }
    }

    // 4. Soft brushed drums & shaker groove
    this._scheduleDrums(score.drumStyle, bar, barStep, time, stepDur, ratio);
  }

  _createPannerIfSupported(panValue) {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return null;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = _audioClamp(panValue, -0.9, 0.9);
    return panner;
  }

  _playChordEvent(ev, style, time, durSec, ratio, phraseWave) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;

    const envGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = style === 'bossaKeys' ? 2100 : (style === 'neosoul' ? 1650 : 1850);
    filter.frequency.setValueAtTime(peakCutoff * Math.min(1.35, ratio * 0.98 + 0.04), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, 760 * ratio), time + Math.min(durSec * 0.85, 2.2));
    filter.Q.value = 0.7;

    const peakVol = ev.vel * phraseWave * 0.24;
    const attack = style === 'neosoul' ? 0.045 : (style === 'bossaKeys' ? 0.018 : 0.026);
    const endTime = time + durSec + 0.35;

    envGain.gain.setValueAtTime(0.0001, time);
    envGain.gain.linearRampToValueAtTime(peakVol, time + attack);
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peakVol * 0.42), time + Math.min(0.65, durSec * 0.45));
    envGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    filter.connect(envGain);

    // Optional neo-soul gentle stereo pan vibrato
    const panner = this._createPannerIfSupported(style === 'neosoul' ? 0 : -0.08);
    let panLfo = null;
    if (panner) {
      envGain.connect(panner);
      panner.connect(this.musicBus);
      if (style === 'neosoul') {
        panLfo = ctx.createOscillator();
        const panDepth = ctx.createGain();
        panLfo.type = 'sine';
        panLfo.frequency.value = 1.15 * ratio;
        panDepth.gain.value = 0.32;
        panLfo.connect(panDepth);
        panDepth.connect(panner.pan);
        panLfo.start(time);
        panLfo.stop(endTime + 0.04);
      }
    } else {
      envGain.connect(this.musicBus);
    }

    const oscEntries = [];
    const strumGap = style === 'bossaKeys' ? 0.016 : 0.026;
    const notes = ev.notes;

    for (let i = 0; i < notes.length; i++) {
      const noteTime = time + i * strumGap / ratio;
      const baseFreq = _audioMidiToFreq(notes[i]);
      const detuneScale = ((i % 2 === 0 ? 1 : -1) * 2.8) / 100; // subtle analog warmth cents
      const voiceBase = baseFreq * Math.pow(2, detuneScale / 12);

      // Fundamental warm sine
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(voiceBase * ratio, noteTime);

      const nGain = ctx.createGain();
      nGain.gain.value = 0.85 / Math.sqrt(notes.length);
      osc.connect(nGain);
      nGain.connect(filter);
      osc.start(noteTime);
      osc.stop(endTime + 0.05);
      oscEntries.push({ osc, baseFreq: voiceBase });

      // Soft Rhodes tine / bell overtone (2x freq, short mellow bloom)
      const tineOsc = ctx.createOscillator();
      tineOsc.type = 'triangle';
      const tineBase = voiceBase * 2;
      tineOsc.frequency.setValueAtTime(tineBase * ratio, noteTime);

      const tineGain = ctx.createGain();
      const tinePeak = (style === 'bossaKeys' ? 0.19 : 0.14) / Math.sqrt(notes.length);
      tineGain.gain.setValueAtTime(0.0001, noteTime);
      tineGain.gain.linearRampToValueAtTime(tinePeak, noteTime + 0.012);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + Math.min(0.45, durSec * 0.5));
      tineOsc.connect(tineGain);
      tineGain.connect(filter);
      tineOsc.start(noteTime);
      tineOsc.stop(endTime + 0.05);
      oscEntries.push({ osc: tineOsc, baseFreq: tineBase });
    }

    // Subtle cassette tape pitch flutter on neo-soul track
    if (style === 'neosoul' && oscEntries.length > 0) {
      const wow = ctx.createOscillator();
      const wowGain = ctx.createGain();
      wow.type = 'sine';
      wow.frequency.value = 0.58 * ratio;
      wowGain.gain.value = 2.6; // gentle +/-2.6 cents wow
      wow.connect(wowGain);
      for (let i = 0; i < oscEntries.length; i++) {
        wowGain.connect(oscEntries[i].osc.detune);
      }
      wow.start(time);
      wow.stop(endTime + 0.04);
    }

    this._trackTonalVoice({ oscs: oscEntries, envGain, endTime });
  }

  _playBassNote(midi, vel, deepSub, time, durSec, ratio) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;

    const baseFreq = _audioMidiToFreq(midi);
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq * ratio, time);

    // Subtle 2nd harmonic woody upright body (translates cleanly on laptop speakers!)
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    const baseFreq2 = baseFreq * 2;
    osc2.frequency.setValueAtTime(baseFreq2 * ratio, time);

    const g1 = ctx.createGain();
    g1.gain.value = deepSub ? 0.92 : 0.80;
    const g2 = ctx.createGain();
    g2.gain.value = deepSub ? 0.14 : 0.24;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime((deepSub ? 340 : 520) * Math.min(1.35, ratio), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, 175 * ratio), time + Math.min(0.28, durSec * 0.6));
    filter.Q.value = 0.9;

    const envGain = ctx.createGain();
    const peak = vel * (deepSub ? 0.36 : 0.32);
    const endTime = time + durSec + 0.12;
    envGain.gain.setValueAtTime(0.0001, time);
    envGain.gain.linearRampToValueAtTime(peak, time + 0.018);
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.45), time + Math.min(0.32, durSec * 0.55));
    envGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(envGain);
    envGain.connect(this.musicBus);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(endTime + 0.04);
    osc2.stop(endTime + 0.04);

    this._trackTonalVoice({
      oscs: [
        { osc: osc1, baseFreq },
        { osc: osc2, baseFreq: baseFreq2 },
      ],
      envGain,
      endTime,
    });
  }

  _playMelodyNote(midi, vel, style, time, durSec, ratio) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;

    const baseFreq = _audioMidiToFreq(midi);
    const envGain = ctx.createGain();
    const peak = vel * (style === 'vibraphone' ? 0.30 : (style === 'celesta' ? 0.25 : 0.23));
    const tail = style === 'celesta' ? 0.65 : (style === 'vibraphone' ? 0.55 : 0.48);
    const endTime = time + durSec + tail;
    const attack = style === 'dreamKeys' ? 0.038 : 0.012;

    envGain.gain.setValueAtTime(0.0001, time);
    envGain.gain.linearRampToValueAtTime(peak, time + attack);
    envGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    const oscEntries = [];

    const osc = ctx.createOscillator();
    osc.type = style === 'dreamKeys' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq * ratio, time);
    osc.connect(envGain);
    osc.start(time);
    osc.stop(endTime + 0.04);
    oscEntries.push({ osc, baseFreq });

    // Overtone shimmer for celesta bell or vibraphone mallet
    const overOsc = ctx.createOscillator();
    overOsc.type = 'sine';
    const mult = style === 'vibraphone' ? 4 : 2;
    const overBase = baseFreq * mult;
    overOsc.frequency.setValueAtTime(overBase * ratio, time);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.0001, time);
    overGain.gain.linearRampToValueAtTime(style === 'vibraphone' ? 0.16 : 0.18, time + 0.008);
    overGain.gain.exponentialRampToValueAtTime(0.0001, time + (style === 'vibraphone' ? 0.18 : 0.38));
    overOsc.connect(overGain);
    overGain.connect(envGain);
    overOsc.start(time);
    overOsc.stop(endTime + 0.04);
    oscEntries.push({ osc: overOsc, baseFreq: overBase });

    // Gentle melody softening low-pass + stereo placement
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = (style === 'dreamKeys' ? 2400 : 3400) * Math.min(1.25, ratio * 0.9 + 0.1);
    envGain.connect(lp);

    const panBias = style === 'vibraphone' ? 0.24 : (style === 'celesta' ? 0.18 : -0.2);
    const panner = this._createPannerIfSupported(panBias);

    if (style === 'vibraphone') {
      // Classic vibraphone ~5.2 Hz motor tremolo
      const tremGain = ctx.createGain();
      tremGain.gain.value = 0.86;
      const tremLfo = ctx.createOscillator();
      const tremDepth = ctx.createGain();
      tremLfo.type = 'sine';
      tremLfo.frequency.value = 5.2 * ratio;
      tremDepth.gain.value = 0.14;
      tremLfo.connect(tremDepth);
      tremDepth.connect(tremGain.gain);
      lp.connect(tremGain);
      if (panner) {
        tremGain.connect(panner);
        panner.connect(this.musicBus);
      } else {
        tremGain.connect(this.musicBus);
      }
      tremLfo.start(time);
      tremLfo.stop(endTime + 0.04);
    } else if (panner) {
      lp.connect(panner);
      panner.connect(this.musicBus);
      if (style === 'dreamKeys') {
        const pLfo = ctx.createOscillator();
        const pDepth = ctx.createGain();
        pLfo.type = 'sine';
        pLfo.frequency.value = 0.85 * ratio;
        pDepth.gain.value = 0.28;
        pLfo.connect(pDepth);
        pDepth.connect(panner.pan);
        pLfo.start(time);
        pLfo.stop(endTime + 0.04);
      }
    } else {
      lp.connect(this.musicBus);
    }

    this._trackTonalVoice({ oscs: oscEntries, envGain, endTime });
  }

  _scheduleDrums(style, bar, barStep, time, stepDur, ratio) {
    if (style === 'swing') {
      // Cozy midnight brush pocket
      if (barStep === 0 || (bar % 2 === 1 && barStep === 10) || (bar === 3 && barStep === 14)) {
        this._playBrushKick(time, barStep === 0 ? 0.34 : 0.22, ratio);
      }
      if (barStep === 4 || barStep === 12) {
        this._playBrushRim(time, 0.22, ratio, true);
      } else if (barStep === 15 && bar % 2 === 0) {
        this._playBrushRim(time, 0.09, ratio, false);
      }
      if (barStep === 0 || barStep === 4 || barStep === 6 || barStep === 8 || barStep === 12 || barStep === 14) {
        const vel = (barStep === 4 || barStep === 12) ? 0.14 : (barStep === 6 || barStep === 14 ? 0.08 : 0.095);
        this._playBrushHat(time, vel, ratio, barStep === 6 || barStep === 14 ? 0.06 : 0.045);
      }
    } else if (style === 'rainy') {
      // Ultra-lazy Kyoto neo-soul groove
      if (barStep === 0 || barStep === 7 || barStep === 10) {
        this._playBrushKick(time, barStep === 0 ? 0.36 : 0.21, ratio);
      }
      if (barStep === 4 || barStep === 12) {
        this._playBrushRim(time, 0.18, ratio, false);
      }
      if (barStep % 2 === 0) {
        const accent = (barStep === 4 || barStep === 12) ? 0.11 : (barStep % 4 === 0 ? 0.078 : 0.048);
        this._playBrushHat(time, accent, ratio, 0.055);
      }
    } else {
      // Sunny morning bossa-jazz shaker + cross-stick + soft kick
      if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
        this._playBrushKick(time, (barStep === 0 || barStep === 8) ? 0.29 : 0.18, ratio);
      }
      // Classic 2-bar bossa clave cross-stick rim
      const rimHit = (bar % 2 === 0)
        ? (barStep === 0 || barStep === 6 || barStep === 12)
        : (barStep === 2 || barStep === 6 || barStep === 10);
      if (rimHit) {
        this._playBrushRim(time, 0.20, ratio, true);
      }
      // Gentle swaying linen shaker
      if (barStep % 2 === 0) {
        const vel = (barStep === 0 || barStep === 8) ? 0.095 : 0.062;
        this._playBrushHat(time, vel, ratio, Math.min(0.055, stepDur * 0.42), 4800);
      } else {
        this._playBrushHat(time, 0.028, ratio, 0.026, 5600);
      }
    }
  }

  _playBrushKick(time, vel, ratio) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startHz = 112 * Math.min(1.22, 1 + (ratio - 1) * 0.65);
    const endHz = 45 * Math.min(1.22, 1 + (ratio - 1) * 0.65);
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.095);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  _playBrushRim(time, vel, ratio, withWoodClick) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this._noiseBuffer) return;

    // Warm snare brush sweep
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this._noiseBuffer;
    nSrc.playbackRate.value = ratio;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850 * Math.min(1.25, 1 + (ratio - 1) * 0.55);
    bp.Q.value = 1.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, time);
    nGain.gain.linearRampToValueAtTime(vel * 0.68, time + 0.008);
    nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.musicBus);
    nSrc.start(time);
    nSrc.stop(time + 0.14);

    if (withWoodClick) {
      const wood = ctx.createOscillator();
      wood.type = 'triangle';
      const f = 430 * Math.min(1.25, 1 + (ratio - 1) * 0.6);
      wood.frequency.setValueAtTime(f, time);
      wood.frequency.exponentialRampToValueAtTime(f * 0.62, time + 0.032);

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, time);
      wGain.gain.linearRampToValueAtTime(vel * 0.42, time + 0.003);
      wGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

      wood.connect(wGain);
      wGain.connect(this.musicBus);
      wood.start(time);
      wood.stop(time + 0.055);
    }
  }

  _playBrushHat(time, vel, ratio, durSec = 0.05, centerHz = 6000) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this._noiseBuffer) return;

    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this._noiseBuffer;
    nSrc.playbackRate.value = Math.min(1.4, ratio);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = Math.min(8200, centerHz * Math.min(1.2, 1 + (ratio - 1) * 0.45));
    hp.Q.value = 1.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + durSec);

    nSrc.connect(hp);
    hp.connect(g);
    g.connect(this.musicBus);
    nSrc.start(time);
    nSrc.stop(time + durSec + 0.02);
  }

  _syncStepFromTrackPos() {
    if (this.isLocal) return;
    const meta = BUILT_IN_TRACKS[this.editionId] || BUILT_IN_TRACKS.classic;
    const baseStepDur = (60 / meta.bpm) / 4;
    this._stepIndex = Math.max(0, Math.floor(this.trackPos / baseStepDur));
    this._phraseBar = Math.floor((this._stepIndex % _AUDIO_STEPS_PER_LOOP) / _AUDIO_STEPS_PER_BAR);
  }

  _handleNaturalEnd() {
    if (!this.isPlaying) return;
    this._stopScheduler();
    this._stopLocalSource();
    this._fadeOutActiveVoices(0.14);

    this.isPlaying = false;
    this.trackPos = this.duration;
    this._lastClockTime = null;
    this._emitProgress(true);
    this._emitState();

    if (typeof this.callbacks.onEnded === 'function') {
      try {
        this.callbacks.onEnded();
      } catch (_err) {
        // Ignore observer errors
      }
    }
  }

  loadBuiltInTrack(editionId) {
    const id = BUILT_IN_TRACKS[editionId] ? editionId : 'classic';
    const wasPlaying = this.isPlaying;

    this._stopScheduler();
    this._stopLocalSource();
    this._fadeOutActiveVoices(0.06);

    this.editionId = id;
    this.isLocal = false;
    this.localBuffer = null;
    this.localTitle = '';
    this.duration = BUILT_IN_TRACKS[id].duration;
    this.trackPos = 0;
    this._stepIndex = 0;
    this._phraseBar = 0;
    this._lastClockTime = this.ctx ? this.ctx.currentTime : null;

    if (this.reverbSend && this.ctx) {
      const score = _AUDIO_SCORES[id] || _AUDIO_SCORES.classic;
      this.reverbSend.gain.setTargetAtTime(score.reverbSend, this.ctx.currentTime, 0.08);
    }

    if (wasPlaying) {
      this.isPlaying = true;
      this.ensureContext();
      this._startScheduler();
    }

    this._emitProgress(true);
    this._emitState();
  }

  async decodeAndLoadFile(file) {
    if (!file) {
      throw new Error('未选择音频文件，请选择 .mp3 或 .wav 文件。');
    }

    const name = typeof file.name === 'string' ? file.name : '本地黑胶唱片';
    let rawBuffer = null;

    try {
      if (typeof file.arrayBuffer === 'function') {
        rawBuffer = await file.arrayBuffer();
      } else if (file.arrayBuffer instanceof ArrayBuffer) {
        rawBuffer = file.arrayBuffer;
      } else if (file instanceof ArrayBuffer) {
        rawBuffer = file;
      }
    } catch (_err) {
      throw new Error('读取音频文件失败，请确认文件未损坏且权限正常。');
    }

    if (!rawBuffer || !(rawBuffer instanceof ArrayBuffer || Object.prototype.toString.call(rawBuffer) === '[object ArrayBuffer]') || rawBuffer.byteLength === 0) {
      throw new Error('音频文件内容为空，请重新选择有效的 .mp3 或 .wav 文件。');
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      throw new Error('当前浏览器不支持 Web Audio API，无法解码本地音频。');
    }

    let decoded;
    try {
      // Slice so caller-owned ArrayBuffer is never detached
      decoded = await _audioDecodeDataCompat(ctx, rawBuffer.slice(0));
    } catch (_err) {
      throw new Error(`无法解码「${name}」，请使用有效的 MP3、WAV、M4A 或 OGG 音频文件。`);
    }

    if (!decoded || !Number.isFinite(decoded.duration) || decoded.duration <= 0) {
      throw new Error('解码后的音频时长无效，请尝试其他音频文件。');
    }

    this._stopScheduler();
    this._stopLocalSource();
    this._fadeOutActiveVoices(0.06);

    this.localBuffer = decoded;
    this.localTitle = _audioStripExtension(name);
    this.isLocal = true;
    this.isPlaying = false;
    this.trackPos = 0;
    this.duration = decoded.duration;
    this._lastClockTime = ctx.currentTime;

    this._emitProgress(true);
    this._emitState();
    return {
      title: this.localTitle,
      duration: this.duration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
    };
  }

  ejectLocal(editionId = 'classic') {
    this._stopLocalSource();
    this._stopScheduler();
    this._fadeOutActiveVoices(0.06);

    const id = BUILT_IN_TRACKS[editionId] ? editionId : 'classic';
    this.isLocal = false;
    this.localBuffer = null;
    this.localTitle = '';
    this.isPlaying = false;
    this.editionId = id;
    this.duration = BUILT_IN_TRACKS[id].duration;
    this.trackPos = 0;
    this._stepIndex = 0;
    this._phraseBar = 0;
    this._lastClockTime = this.ctx ? this.ctx.currentTime : null;

    if (this.reverbSend && this.ctx) {
      const score = _AUDIO_SCORES[id] || _AUDIO_SCORES.classic;
      this.reverbSend.gain.setTargetAtTime(score.reverbSend, this.ctx.currentTime, 0.08);
    }

    this._emitProgress(true);
    this._emitState();
  }

  play() {
    if (this._disposed) return;
    const ctx = this.ensureContext();

    // Replay cleanly from start if previously finished at end of side
    if (this.duration > 0 && this.trackPos >= this.duration - 0.015) {
      this.trackPos = 0;
      this._stepIndex = 0;
      this._phraseBar = 0;
    }

    this.isPlaying = true;
    this._lastClockTime = ctx ? ctx.currentTime : null;

    if (this.isLocal && this.localBuffer) {
      this._stopScheduler();
      this._startLocalSourceAt(this.trackPos);
    } else {
      this._stopLocalSource();
      this._syncStepFromTrackPos();
      this._startScheduler();
    }

    this._emitProgress(true);
    this._emitState();
  }

  pause() {
    if (this._disposed) return;
    if (this.isPlaying) {
      this.update(0);
    }
    this._stopScheduler();
    this._stopLocalSource();
    this._fadeOutActiveVoices(0.08);

    this.isPlaying = false;
    this._lastClockTime = this.ctx ? this.ctx.currentTime : null;

    this._emitProgress(true);
    this._emitState();
  }

  stop() {
    if (this._disposed) return;
    this._stopScheduler();
    this._stopLocalSource();
    this._fadeOutActiveVoices(0.06);

    this.isPlaying = false;
    this.trackPos = 0;
    this._stepIndex = 0;
    this._phraseBar = 0;
    this._lastClockTime = this.ctx ? this.ctx.currentTime : null;

    this._emitProgress(true);
    this._emitState();
  }

  seek(progress) {
    if (this._disposed) return;
    const p = _audioClamp(progress, 0, 1);
    this.trackPos = p * this.duration;
    this._lastClockTime = this.ctx ? this.ctx.currentTime : null;

    if (this.isLocal) {
      if (this.isPlaying && this.localBuffer) {
        this._startLocalSourceAt(this.trackPos);
      }
    } else {
      this._syncStepFromTrackPos();
      if (this.isPlaying && this.ctx) {
        this._fadeOutActiveVoices(0.05);
        this._nextNoteTime = this.ctx.currentTime + 0.03;
      }
    }

    this._emitProgress(true);
    this._emitState();
  }

  setRpm(rpm) {
    const nextRpm = Number(rpm) === 45 ? _AUDIO_RPM_45 : 33;
    const nextRatio = nextRpm === 45 ? ((_AUDIO_RPM_45 * 3) / 100) : 1.0;
    if (this.rpm === nextRpm && Math.abs(this.speedRatio - nextRatio) < 1e-6) return;

    // Lock in progress up to this exact moment under the previous speedRatio
    if (this.isPlaying) {
      this.update(0);
    }

    this.rpm = nextRpm;
    this.speedRatio = nextRatio;

    if (this.ctx) {
      const now = this.ctx.currentTime;
      // Local audio playback rate & pitch coupling
      if (this.localSource) {
        try {
          this.localSource.playbackRate.setTargetAtTime(nextRatio, now, 0.06);
        } catch (_err) {
          this.localSource.playbackRate.value = nextRatio;
        }
      }
      // Built-in sustained chord/bass/melody voices glide pitch just like real vinyl!
      for (let i = 0; i < this._activeTonalVoices.length; i++) {
        const v = this._activeTonalVoices[i];
        if (!v || v.endTime <= now) continue;
        for (let j = 0; j < v.oscs.length; j++) {
          const entry = v.oscs[j];
          try {
            entry.osc.frequency.setTargetAtTime(entry.baseFreq * nextRatio, now, 0.05);
          } catch (_err) {
            // Oscillator already finished
          }
        }
      }
      // Respace next built-in scheduler tick smoothly
      if (this.isPlaying && !this.isLocal) {
        const meta = BUILT_IN_TRACKS[this.editionId] || BUILT_IN_TRACKS.classic;
        const nextStepDur = this._getStepDurationSec(meta.bpm);
        this._nextNoteTime = Math.min(this._nextNoteTime, now + nextStepDur);
      }
      // Subtle platter-speed shift on vinyl crackle noise
      if (this.crackleSource) {
        try {
          this.crackleSource.playbackRate.setTargetAtTime(1 + (nextRatio - 1) * 0.55, now, 0.08);
        } catch (_err) {
          // Ignore
        }
      }
    }

    this._emitState();
  }

  setVolume(v) {
    this.volume = _audioClamp(v, 0, 1);
    const target = this._getMasterGainTarget();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.025);
    }
    this._emitState();
  }

  setCrackleEnabled(enabled) {
    this.crackleEnabled = Boolean(enabled);
    const target = this._getCrackleGainTarget();
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.045);
    }
    this._emitState();
  }

  setCrackleLevel(level) {
    this.crackleLevel = _audioClamp(level, 0, 1);
    const target = this._getCrackleGainTarget();
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.035);
    }
    this._emitState();
  }

  setStylusOnRecord(isDown, isSpinning) {
    this.stylusDown = Boolean(isDown);
    this.stylusSpinning = Boolean(isSpinning);
    const envTarget = this._getCrackleEnvTarget(this.stylusDown, this.stylusSpinning);
    if (this.crackleEnvGain && this.ctx) {
      const tc = this.stylusDown && this.stylusSpinning ? 0.06 : (envTarget === 0 ? 0.09 : 0.07);
      this.crackleEnvGain.gain.setTargetAtTime(envTarget, this.ctx.currentTime, tc);
    }
    this._emitState();
  }

  playSwitchClickSfx(kind = 'toggle') {
    if (this._disposed) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this._noiseBuffer) return;

    const now = ctx.currentTime;

    if (kind === 'needleDrop') {
      // Soft muffled vinyl stylus landing thud + faint dusty lacquer touch whisper
      const thud = ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(112, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.11);

      const tLp = ctx.createBiquadFilter();
      tLp.type = 'lowpass';
      tLp.frequency.value = 210;

      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.0001, now);
      tGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      thud.connect(tLp);
      tLp.connect(tGain);
      tGain.connect(this.sfxBus);
      thud.start(now);
      thud.stop(now + 0.19);

      const touch = ctx.createBufferSource();
      touch.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1550;
      bp.Q.value = 1.6;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.11, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      touch.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxBus);
      touch.start(now);
      touch.stop(now + 0.08);
      return;
    }

    if (kind === 'needleLift') {
      // Subtle muted lift release
      const bump = ctx.createOscillator();
      bump.type = 'sine';
      bump.frequency.setValueAtTime(88, now);
      bump.frequency.exponentialRampToValueAtTime(48, now + 0.06);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(0.11, now + 0.005);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      bump.connect(bGain);
      bGain.connect(this.sfxBus);
      bump.start(now);
      bump.stop(now + 0.09);

      const air = ctx.createBufferSource();
      air.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      bp.Q.value = 1.8;
      const aGain = ctx.createGain();
      aGain.gain.setValueAtTime(0.0001, now);
      aGain.gain.linearRampToValueAtTime(0.045, now + 0.003);
      aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
      air.connect(bp);
      bp.connect(aGain);
      aGain.connect(this.sfxBus);
      air.start(now);
      air.stop(now + 0.055);
      return;
    }

    // Mechanical toggle / RPM lever click
    const isRpm = kind === 'rpm';
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isRpm ? 2450 : 1850;
    bp.Q.value = isRpm ? 2.4 : 1.9;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.0001, now);
    cGain.gain.linearRampToValueAtTime(isRpm ? 0.16 : 0.21, now + 0.002);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + (isRpm ? 0.018 : 0.024));
    clickSrc.connect(bp);
    bp.connect(cGain);
    cGain.connect(this.sfxBus);
    clickSrc.start(now);
    clickSrc.stop(now + 0.032);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(isRpm ? 340 : 210, now);
    body.frequency.exponentialRampToValueAtTime(isRpm ? 140 : 88, now + 0.022);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(isRpm ? 0.14 : 0.18, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    body.connect(bodyGain);
    bodyGain.connect(this.sfxBus);
    body.start(now);
    body.stop(now + 0.04);
  }

  update(dt = 0) {
    if (this._disposed || !this.isPlaying) return;

    const safeDt = _audioClamp(dt, 0, 120);
    let advanceSec = safeDt;

    // When AudioContext is actively running, keep progress tightly coupled to audio clock
    // while still honoring explicit larger dt fast-forward calls.
    if (this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      if (this._lastClockTime !== null && now >= this._lastClockTime) {
        const ctxDelta = now - this._lastClockTime;
        if (ctxDelta > 0 && safeDt <= ctxDelta + 0.25) {
          advanceSec = ctxDelta;
        }
      }
      this._lastClockTime = now;
    }

    if (advanceSec > 0) {
      this.trackPos += advanceSec * this.speedRatio;
    }

    if (this.duration > 0 && this.trackPos >= this.duration) {
      this._handleNaturalEnd();
      return;
    }

    this._emitProgress(false);
  }

  getState() {
    const meta = this._getCurrentTrackMeta();
    const duration = this.duration;
    const currentTime = _audioClamp(this.trackPos, 0, Math.max(0, duration));
    const progress = duration > 0 ? _audioClamp(currentTime / duration, 0, 1) : 0;

    let contextState = 'uninitialized';
    if (this.ctx) {
      contextState = this.ctx.state || 'running';
    } else if (typeof window === 'undefined' || (!window.AudioContext && !window.webkitAudioContext)) {
      contextState = 'unavailable';
    }

    return {
      isPlaying: this.isPlaying,
      isLocal: this.isLocal,
      editionId: this.editionId,
      trackTitle: meta.title,
      artist: meta.artist,
      rpm: this.rpm,
      speedRatio: this.speedRatio,
      volume: this.volume,
      crackleEnabled: this.crackleEnabled,
      crackleLevel: this.crackleLevel,
      currentTime,
      duration,
      progress,
      contextState,
      crackleBufferReady: Boolean(this.crackleBuffer),
      masterGainValue: this._getMasterGainTarget(),
      crackleGainValue: this._getCrackleGainTarget(),
      stylusOnRecord: this.stylusDown,
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._stopScheduler();
    this._stopLocalSource();
    this._stopCrackleSource();
    this._fadeOutActiveVoices(0.02);

    const nodes = [
      this.musicBus,
      this.toneFilter,
      this.tapeSaturator,
      this.reverbSend,
      this.reverbConvolver,
      this.reverbReturn,
      this.compressor,
      this.crackleBus,
      this.crackleEnvGain,
      this.crackleGain,
      this.sfxBus,
      this.masterGain,
    ];
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i]) {
        try {
          nodes[i].disconnect();
        } catch (_err) {
          // Ignore
        }
      }
    }

    if (this.ctx) {
      try {
        const res = this.ctx.close();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_err) {
        // Ignore
      }
      this.ctx = null;
    }

    this.musicBus = null;
    this.toneFilter = null;
    this.tapeSaturator = null;
    this.reverbSend = null;
    this.reverbConvolver = null;
    this.reverbReturn = null;
    this.compressor = null;
    this.crackleBus = null;
    this.crackleEnvGain = null;
    this.crackleGain = null;
    this.crackleBuffer = null;
    this.sfxBus = null;
    this.masterGain = null;
    this._noiseBuffer = null;
  }
}
