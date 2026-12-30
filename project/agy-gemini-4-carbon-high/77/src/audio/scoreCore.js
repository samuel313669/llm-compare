// 100% Procedural Stereo PCM Soundtrack & Foley Synthesizer (Zero External Samples!)
// Sample-accurate 120 BPM score across Prologue (5s) + 22 Art Worlds (22 x 6s) + Epilogue (12s) = 149.0s

import { TOTAL_SEC, INTRO_SEC, WORLD_SEC, OUTRO_START } from '../data/timeline.js';

export const SAMPLE_RATE = 44100;

const TWO_PI = Math.PI * 2;
const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Original Pelican Courier Leitmotif (12 beats = 3 bars in semitone offsets from root C5 = MIDI 72)
// Bar 1 (Arrival): G4(0.5), C5(0.75), D5(0.25), E5(0.5), G5(0.5), E5(0.5), C5(1.0)
// Bar 2 (Highlight Event): F5(0.5), E5(0.5), D5(0.5), C5(0.5), A4(0.5), C5(0.5), D5(1.0)
// Bar 3 (Stamp & Departure -> Strong-Beat Transition): E5(0.5), G5(0.5), A5(0.5), G5(0.5), D5(0.5), E5(0.5), C5(1.0)
const MOTIF_MAJOR = [
  // [beatStart, durBeats, semitoneFromC5, vel]
  [0.0, 0.48, -5, 0.85],
  [0.5, 0.72, 0, 0.95],
  [1.25, 0.24, 2, 0.82],
  [1.5, 0.48, 4, 0.9],
  [2.0, 0.48, 7, 1.0],
  [2.5, 0.48, 4, 0.85],
  [3.0, 0.92, 0, 0.92],

  [4.0, 0.48, 5, 0.95],
  [4.5, 0.48, 4, 0.88],
  [5.0, 0.48, 2, 0.88],
  [5.5, 0.48, 0, 0.85],
  [6.0, 0.48, -3, 0.86],
  [6.5, 0.48, 0, 0.9],
  [7.0, 0.92, 2, 0.95],

  [8.0, 0.48, 4, 0.92],
  [8.5, 0.48, 7, 0.96],
  [9.0, 0.48, 9, 1.0],
  [9.5, 0.48, 7, 0.92],
  [10.0, 0.48, 2, 0.88],
  [10.5, 0.48, 4, 0.92],
  [11.0, 0.96, 0, 1.0],
];

// Scale adapters so the recognizable rhythm & contour of the Leitmotif adapts authentically to each genre!
function adaptSemitone(semi, mode) {
  if (mode === 'minor') {
    if (semi === 4) return 3;
    if (semi === 9) return 8;
    return semi;
  }
  if (mode === 'blues') {
    if (semi === 4) return 3;
    if (semi === 9) return 10;
    if (semi === 2) return 3;
    return semi;
  }
  if (mode === 'pentatonic') {
    // Chinese Guqin/Dizi Gong-Shang-Jue-Zhi-Yu (0, 2, 4, 7, 9)
    if (semi === 5) return 4;
    if (semi === 11) return 9;
    return semi;
  }
  if (mode === 'miyako') {
    // Japanese Ukiyo-e In-sen / Miyako-bushi (0, 1, 5, 7, 8)
    if (semi === 2) return 1;
    if (semi === 4) return 5;
    if (semi === 9) return 8;
    if (semi === -3) return -4;
    return semi;
  }
  if (mode === 'wholetone') {
    // Impressionist dreamy Lydian / whole-tone color
    if (semi === 5) return 6;
    return semi;
  }
  return semi;
}

// Fast deterministic PRNG for drum/rain/vinyl/spray synthesis
function noiseAt(idx) {
  let n = (idx * 1103515245 + 12345) & 0x7fffffff;
  return (n / 0x3fffffff) - 1.0;
}

/**
 * Core Event-Based Voice Adder into Stereo Float32 Buffers
 */
function addNote(L, R, startSec, durSec, freqHz, instr, amp = 0.14, pan = 0) {
  const sr = SAMPLE_RATE;
  const i0 = Math.max(0, Math.floor(startSec * sr));
  const i1 = Math.min(L.length, Math.floor((startSec + durSec) * sr));
  const len = i1 - i0;
  if (len <= 16) return;

  const panAngle = ((pan + 1) * 0.25) * Math.PI;
  const gainL = Math.cos(panAngle) * amp;
  const gainR = Math.sin(panAngle) * amp;

  const atk = Math.min(len * 0.35, instr === 'strings' || instr === 'choir' || instr === 'sax' ? 0.045 * sr : 0.006 * sr);
  const rel = Math.min(len * 0.45, 0.04 * sr);

  let phase = 0;
  const dPhase = (TWO_PI * freqHz) / sr;

  for (let k = 0; k < len; k++) {
    const t = k / sr;
    // Smooth click-free envelope
    let env = 1.0;
    if (k < atk) env = k / atk;
    else if (k > len - rel) env = (len - k) / rel;

    let s = 0;
    switch (instr) {
      case 'piano':
      case 'tackpiano': {
        const decay = Math.exp(-t * (instr === 'tackpiano' ? 4.8 : 3.2));
        const det = instr === 'tackpiano' ? 1.004 : 1.0005;
        s =
          (Math.sin(phase) * 0.65 +
            Math.sin(phase * 2 * det) * 0.24 * Math.exp(-t * 5) +
            Math.sin(phase * 3) * 0.11 * Math.exp(-t * 8)) *
          decay;
        break;
      }
      case 'toypiano':
      case 'celesta':
      case 'glock': {
        const dec = Math.exp(-t * (instr === 'glock' ? 4.2 : 6.5));
        s = (Math.sin(phase) * 0.7 + Math.sin(phase * 2.756) * 0.22 * Math.exp(-t * 11) + Math.sin(phase * 4) * 0.12) * dec;
        break;
      }
      case 'xylophone': {
        const dec = Math.exp(-t * 11.5);
        s = (Math.sin(phase) * 0.8 + Math.sin(phase * 3.0) * 0.28 * Math.exp(-t * 22)) * dec;
        break;
      }
      case 'brass': {
        const mod = Math.sin(phase) * (1.8 * Math.exp(-t * 3.5) + 0.7);
        s = Math.sin(phase + mod) * Math.exp(-t * 1.4);
        break;
      }
      case 'strings': {
        const vib = Math.sin(TWO_PI * 5.2 * t) * 0.004;
        const p2 = phase * (1 + vib);
        // Band-limited rich saw approximation (4 harmonics)
        s = (Math.sin(p2) + 0.5 * Math.sin(2 * p2) + 0.33 * Math.sin(3 * p2) + 0.2 * Math.sin(4 * p2)) * 0.55;
        break;
      }
      case 'choir': {
        const vib = Math.sin(TWO_PI * 4.6 * t) * 0.005;
        const p2 = phase * (1 + vib);
        s = (Math.sin(p2) * 0.5 + Math.sin(2 * p2) * 0.38 + Math.sin(3 * p2) * 0.25) * 0.65;
        break;
      }
      case 'flute':
      case 'dizi':
      case 'shakuhachi':
      case 'whistle': {
        const vibRate = instr === 'whistle' ? 6.2 : 5.0;
        const vib = Math.sin(TWO_PI * vibRate * t) * (instr === 'shakuhachi' ? 0.012 : 0.006);
        const breath = instr === 'whistle' ? 0.03 : 0.09;
        s = Math.sin(phase * (1 + vib)) * 0.82 + Math.sin(phase * 2) * 0.14 + noiseAt(i0 + k) * breath * Math.exp(-t * 4);
        break;
      }
      case 'guqin': {
        // Plucked string with subtle guqin pitch glide (吟猱)
        const bend = 1 + 0.008 * Math.sin(TWO_PI * 3.2 * t) * Math.exp(-t * 1.5);
        const dec = Math.exp(-t * 2.4);
        s = (Math.sin(phase * bend) * 0.68 + Math.sin(phase * 2 * bend) * 0.25 + Math.sin(phase * 3) * 0.12) * dec;
        break;
      }
      case 'shamisen':
      case 'ukulele':
      case 'harp': {
        const rate = instr === 'shamisen' ? 8.5 : instr === 'ukulele' ? 6.5 : 3.6;
        const dec = Math.exp(-t * rate);
        const buzz = instr === 'shamisen' ? Math.sin(phase * 5) * 0.24 * Math.exp(-t * 18) : 0;
        s = (Math.sin(phase) * 0.62 + Math.sin(phase * 2) * 0.28 + Math.sin(phase * 3) * 0.14 + buzz) * dec;
        break;
      }
      case 'accordion':
      case 'organ': {
        s = (Math.sin(phase) * 0.5 + Math.sin(phase * 2.003) * 0.35 + Math.sin(phase * 3) * 0.22 + Math.sin(phase * 4) * 0.12) * 0.65;
        break;
      }
      case 'surfguitar':
      case 'postrock': {
        const trem = instr === 'postrock' ? 0.72 + 0.28 * Math.sin(TWO_PI * 12 * t) : 1.0;
        const raw = Math.sin(phase + Math.sin(phase * 2) * 1.2) * Math.exp(-t * 2.8);
        s = Math.tanh(raw * 2.1) * 0.7 * trem;
        break;
      }
      case 'epiano': {
        // Classic 80s DX7 FM Electric Piano!
        const mod = Math.sin(phase * 14) * 0.35 * Math.exp(-t * 9) + Math.sin(phase) * 0.9 * Math.exp(-t * 2.5);
        s = Math.sin(phase + mod) * Math.exp(-t * 2.0);
        break;
      }
      case 'sax': {
        const vib = Math.sin(TWO_PI * 5.3 * t) * 0.008;
        const p2 = phase * (1 + vib);
        s = Math.tanh((Math.sin(p2) + 0.45 * Math.sin(2 * p2) + 0.25 * Math.sin(3 * p2)) * 1.4) * 0.65;
        break;
      }
      case 'square': {
        // Authentic 8/16-bit Chiptune Pulse Wave
        s = (phase % TWO_PI < Math.PI * 0.5 ? 0.75 : -0.75) * Math.exp(-t * 1.5);
        break;
      }
      case 'triangle': {
        // Quantized 4-bit NES/16-bit Triangle Wave
        const uPhase = (phase % TWO_PI) / TWO_PI;
        const tri = uPhase < 0.5 ? 4 * uPhase - 1 : 3 - 4 * uPhase;
        s = Math.round(tri * 8) / 8;
        break;
      }
      case 'cyberlead':
      case 'bass':
      default: {
        const drive = instr === 'cyberlead' ? 1.8 : 1.3;
        const mod = Math.sin(phase * (instr === 'cyberlead' ? 1.006 : 1)) * drive * Math.exp(-t * 2.2);
        s = Math.tanh(Math.sin(phase + mod) * 1.4) * Math.exp(-t * (instr === 'bass' ? 3.5 : 1.8));
        break;
      }
    }

    phase += dPhase;
    const out = s * env;
    L[i0 + k] += out * gainL;
    R[i0 + k] += out * gainR;
  }
}

/**
 * Percussion, Bicycle Chain, Brass Bicycle Bell, & World Foley Synthesizer
 */
function addPercOrSfx(L, R, startSec, type, amp = 0.16, pan = 0) {
  const sr = SAMPLE_RATE;
  const durMap = {
    kick: 0.22,
    snare: 0.16,
    hat: 0.055,
    chain: 0.028,
    bell: 0.65,
    woodblock: 0.08,
    taiko: 0.34,
    clap: 0.13,
    boing: 0.48,
    stamp: 0.28,
    scratch: 0.22,
    spray: 0.32,
    chip1up: 0.55,
    jump: 0.22,
    typewriter: 0.04,
  };
  const dur = durMap[type] || 0.18;
  const i0 = Math.max(0, Math.floor(startSec * sr));
  const i1 = Math.min(L.length, Math.floor((startSec + dur) * sr));
  const len = i1 - i0;
  if (len <= 8) return;

  const panAngle = ((pan + 1) * 0.25) * Math.PI;
  const gL = Math.cos(panAngle) * amp;
  const gR = Math.sin(panAngle) * amp;

  let ph = 0;
  for (let k = 0; k < len; k++) {
    const t = k / sr;
    let s = 0;

    if (type === 'kick' || type === 'taiko') {
      const f = type === 'taiko' ? 68 + 95 * Math.exp(-t * 18) : 52 + 130 * Math.exp(-t * 28);
      ph += (TWO_PI * f) / sr;
      s = Math.sin(ph) * Math.exp(-t * (type === 'taiko' ? 9 : 14));
    } else if (type === 'snare' || type === 'clap') {
      const n = noiseAt(i0 + k);
      ph += (TWO_PI * 185) / sr;
      s = (n * 0.78 + Math.sin(ph) * (type === 'clap' ? 0.1 : 0.3)) * Math.exp(-t * 20);
    } else if (type === 'hat' || type === 'chain' || type === 'typewriter') {
      // Crisp metallic bicycle chain click / hi-hat / typewriter key!
      const n = noiseAt(i0 + k) - noiseAt(i0 + k - 1);
      const dec = type === 'chain' ? 95 : type === 'typewriter' ? 80 : 55;
      s = n * 0.6 * Math.exp(-t * dec);
    } else if (type === 'bell') {
      // Authentic double-strike brass bicycle bell ("ding-ring!") with metallic inharmonic partials!
      const strike2 = t > 0.085 ? Math.exp(-(t - 0.085) * 5.2) : 0;
      const envBell = Math.exp(-t * 5.0) + strike2 * 0.85;
      const f0 = 1568; // G6 bright brass bell!
      s =
        (Math.sin(TWO_PI * f0 * t) * 0.55 +
          Math.sin(TWO_PI * f0 * 2.756 * t) * 0.3 +
          Math.sin(TWO_PI * f0 * 5.404 * t) * 0.15 * Math.exp(-t * 12)) *
        envBell;
    } else if (type === 'woodblock') {
      s = Math.sin(TWO_PI * 820 * t) * Math.exp(-t * 45);
    } else if (type === 'boing') {
      // 1930s Cartoon Coiled Spring BOING!
      const f = 220 + 340 * Math.pow(t / dur, 1.4) + Math.sin(TWO_PI * 26 * t) * 55;
      ph += (TWO_PI * f) / sr;
      s = Math.sin(ph) * Math.exp(-t * 5.5);
    } else if (type === 'stamp') {
      ph += (TWO_PI * (90 + 180 * Math.exp(-t * 35))) / sr;
      s = (Math.sin(ph) * 0.7 + noiseAt(i0 + k) * 0.5 * Math.exp(-t * 30)) * Math.exp(-t * 12);
    } else if (type === 'scratch') {
      // Turntable vinyl scratch "wikka-wikka"
      const f = 320 + Math.sin(TWO_PI * 11 * t) * 240;
      ph += (TWO_PI * f) / sr;
      s = Math.tanh(Math.sin(ph) * 1.6) * Math.exp(-t * 8);
    } else if (type === 'spray') {
      s = (noiseAt(i0 + k) - 0.5 * noiseAt(i0 + k - 1)) * 0.45 * Math.exp(-t * 6);
    } else if (type === 'jump') {
      const f = 260 + t * 1400;
      ph += (TWO_PI * f) / sr;
      s = (ph % TWO_PI < Math.PI ? 0.6 : -0.6) * Math.exp(-t * 7);
    } else if (type === 'chip1up') {
      // Classic 6-note rising 1UP square-wave arpeggio (E5-G5-E6-C6-D6-G6)!
      const notes = [76, 79, 88, 84, 86, 91];
      const idx = Math.min(5, Math.floor((t / dur) * 6));
      const f = midiToHz(notes[idx]);
      ph += (TWO_PI * f) / sr;
      s = ph % TWO_PI < Math.PI ? 0.65 : -0.65;
    }

    L[i0 + k] += s * gL;
    R[i0 + k] += s * gR;
  }
}

//Genre configuration table for all 22 Worlds
const WORLD_GENRES = [
  null,
  { lead: 'brass', harmony: 'piano', bass: 'bass', mode: 'blues', root: 72, drums: 'jazzrock' }, // 01 Red-Black Collage
  { lead: 'glock', harmony: 'choir', bass: 'strings', mode: 'major', root: 72, drums: 'train' }, // 02 Interstellar Railway
  { lead: 'flute', harmony: 'strings', bass: 'brass', mode: 'major', root: 74, drums: 'orch' }, // 03 Fantasy Adventure
  { lead: 'piano', harmony: 'epiano', bass: 'bass', mode: 'major', root: 72, drums: 'pop' }, // 04 Bright Campus
  { lead: 'piano', harmony: 'strings', bass: 'epiano', mode: 'major', root: 75, drums: 'gentle' }, // 05 Galgame
  { lead: 'whistle', harmony: 'ukulele', bass: 'toypiano', mode: 'major', root: 72, drums: 'toy' }, // 06 Chibi
  { lead: 'cyberlead', harmony: 'epiano', bass: 'bass', mode: 'major', root: 74, drums: 'dance' }, // 07 Idol Rhythm Game
  { lead: 'tackpiano', harmony: 'brass', bass: 'tackpiano', mode: 'major', root: 72, drums: 'ragtime' }, // 08 1930s Rubber Hose
  { lead: 'piano', harmony: 'postrock', bass: 'strings', mode: 'major', root: 72, drums: 'postrock' }, // 09 Modern Digital Anime
  { lead: 'accordion', harmony: 'tackpiano', bass: 'bass', mode: 'minor', root: 69, drums: 'gramophone' }, // 10 Retro Occult Print
  { lead: 'cyberlead', harmony: 'bass', bass: 'bass', mode: 'minor', root: 67, drums: 'industrial' }, // 11 Industrial Tech
  { lead: 'xylophone', harmony: 'celesta', bass: 'toypiano', mode: 'major', root: 72, drums: 'typewriter' }, // 12 Blueprint
  { lead: 'dizi', harmony: 'guqin', bass: 'guqin', mode: 'pentatonic', root: 72, drums: 'ink' }, // 13 Chinese Ink
  { lead: 'shamisen', harmony: 'shakuhachi', bass: 'shamisen', mode: 'miyako', root: 72, drums: 'taiko' }, // 14 Ukiyo-e
  { lead: 'xylophone', harmony: 'harp', bass: 'celesta', mode: 'major', root: 74, drums: 'chimes' }, // 15 Paper Cut
  { lead: 'piano', harmony: 'harp', bass: 'strings', mode: 'wholetone', root: 72, drums: 'impression' }, // 16 Impressionism
  { lead: 'surfguitar', harmony: 'organ', bass: 'bass', mode: 'major', root: 72, drums: 'surf' }, // 17 Pop Art
  { lead: 'brass', harmony: 'epiano', bass: 'bass', mode: 'minor', root: 70, drums: 'hiphop' }, // 18 Graffiti
  { lead: 'square', harmony: 'square', bass: 'triangle', mode: 'major', root: 72, drums: 'chiptune' }, // 19 Pixel Art
  { lead: 'cyberlead', harmony: 'strings', bass: 'bass', mode: 'minor', root: 69, drums: 'cyberpunk' }, // 20 Cyberpunk
  { lead: 'sax', harmony: 'epiano', bass: 'bass', mode: 'major', root: 74, drums: 'malljazz' }, // 21 Vaporwave (pre-tape!)
  { lead: 'square', harmony: 'cyberlead', bass: 'bass', mode: 'minor', root: 72, drums: 'glitch' }, // 22 Glitch Art
];

/**
 * Post-processes World 21 (Vaporwave: 125.0s - 131.0s) directly in the stereo buffer:
 * - Tape varispeed deceleration on entry + lowered tape pitch/muffled low-pass filter + cassette hiss + wow/flutter
 * - Exact 4x half-beat (0.25s) buffer stutter loop at u in [3.40 .. 4.40] matching the nodding marble bust!
 * - Tape speed ramp-up on exit into the strong downbeat at 131.0s!
 */
function applyVaporwaveTapeDsp(L, R, sliceStartSec, sliceEndSec) {
  const wStart = 125.0;
  const wEnd = 131.0;
  if (sliceEndSec <= wStart || sliceStartSec >= wEnd) return;

  const sr = SAMPLE_RATE;
  const s0 = Math.max(0, Math.floor((wStart - sliceStartSec) * sr));
  const s1 = Math.min(L.length, Math.floor((wEnd - sliceStartSec) * sr));
  const count = s1 - s0;
  if (count <= 64) return;

  const srcL = L.slice(s0, s1);
  const srcR = R.slice(s0, s1);

  let lpL = 0;
  let lpR = 0;
  const alpha = 0.23; // Muffled ~2.4kHz cassette tape high-cut!
  let readHead = 0;

  for (let i = 0; i < count; i++) {
    const localOffSec = (s0 + i) / sr + sliceStartSec - wStart; // 0..6.0
    // Varispeed curve: decelerates from 1.0 -> 0.84 on entry, ramps back 0.84 -> 1.08 on exit beat!
    let rate = 0.85;
    if (localOffSec < 0.7) {
      rate = 1.0 - (localOffSec / 0.7) * 0.15;
    } else if (localOffSec > 5.3) {
      rate = 0.85 + ((localOffSec - 5.3) / 0.7) * 0.28;
    }
    // Tape wow & flutter LFO
    rate += Math.sin(TWO_PI * 1.3 * localOffSec) * 0.006 + Math.sin(TWO_PI * 5.8 * localOffSec) * 0.002;
    readHead += rate;

    const idx = Math.min(count - 2, Math.max(0, Math.floor(readHead)));
    const frac = readHead - idx;
    const rawL = srcL[idx] * (1 - frac) + srcL[idx + 1] * frac;
    const rawR = srcR[idx] * (1 - frac) + srcR[idx + 1] * frac;

    // Warm cassette low-pass + subtle tape hiss
    const hiss = noiseAt(i * 3) * 0.011;
    lpL += alpha * (rawL - lpL);
    lpR += alpha * (rawR - lpR);
    L[s0 + i] = lpL * 1.08 + hiss;
    R[s0 + i] = lpR * 1.08 - hiss;
  }

  // Exact 4x Half-Beat Vinyl/Tape Stutter Loop at u in [3.40 .. 4.40] (t in [128.40 .. 129.40])!
  const stStart = Math.floor((128.4 - sliceStartSec) * sr);
  const loopLen = Math.floor(0.25 * sr);
  if (stStart >= 0 && stStart + loopLen * 4 <= L.length) {
    for (let rep = 1; rep < 4; rep++) {
      for (let j = 0; j < loopLen; j++) {
        // Tiny crossfade at loop seam so stutter sounds like a physical record skip
        L[stStart + rep * loopLen + j] = L[stStart + j];
        R[stStart + rep * loopLen + j] = R[stStart + j];
      }
    }
  }
}

/**
 * Post-processes World 22 (Glitch Art: 131.0s - 137.0s) with Bitcrushing, Sample-Rate Decimation,
 * and Hard Buffer-Freeze Buzz during the 「信件无法投递」 Error Modal (u in [2.05 .. 3.15])!
 */
function applyGlitchDsp(L, R, sliceStartSec, sliceEndSec) {
  const wStart = 131.0;
  const wEnd = 137.0;
  if (sliceEndSec <= wStart || sliceStartSec >= wEnd) return;

  const sr = SAMPLE_RATE;
  const s0 = Math.max(0, Math.floor((wStart - sliceStartSec) * sr));
  const s1 = Math.min(L.length, Math.floor((wEnd - sliceStartSec) * sr));

  let holdL = 0;
  let holdR = 0;
  for (let i = s0; i < s1; i++) {
    const u = i / sr + sliceStartSec - wStart;
    if (u >= 2.05 && u < 3.15) {
      // Frozen video player deadlock buzz: repeats tiny 28ms grain buffer!
      const grain = Math.floor(0.028 * sr);
      const base = Math.max(s0, Math.floor((wStart + 2.02 - sliceStartSec) * sr));
      const gIdx = base + ((i - base) % grain);
      if (gIdx < L.length) {
        L[i] = Math.round(L[gIdx] * 6) / 6;
        R[i] = Math.round(R[gIdx] * 6) / 6;
      }
    } else if (u < 3.45) {
      // Bitcrushed & decimated before melody reassembles cleanly after breakout!
      if (i % 7 === 0) {
        holdL = Math.round(L[i] * 8) / 8;
        holdR = Math.round(R[i] * 8) / 8;
      }
      L[i] = holdL;
      R[i] = holdR;
    }
  }
}

/**
 * Synthesizes stereo PCM for any slice [startSec, endSec] (defaults to full 149.0s film).
 */
export function synthesizeScoreSlice(startSec = 0, endSec = TOTAL_SEC) {
  const dur = Math.max(0.1, endSec - startSec);
  const totalSamples = Math.floor(dur * SAMPLE_RATE);
  const L = new Float32Array(totalSamples);
  const R = new Float32Array(totalSamples);

  const inSlice = (tSec, noteDur = 1.0) => tSec + noteDur >= startSec && tSec <= endSec;
  const relT = (tSec) => tSec - startSec;

  // =========================================================================
  // 1. PROLOGUE (0.0s - 5.0s, 2.5 bars = 10 beats): Solo Felt Piano + Letter Flutter + Strong Beat 4.0s!
  // =========================================================================
  if (inSlice(0, 5.5)) {
    const introNotes = [
      [0.25, 0.5, 67],
      [0.75, 0.75, 72],
      [1.5, 0.5, 74],
      [2.0, 0.75, 76],
      [2.75, 1.1, 79],
    ];
    introNotes.forEach(([t, d, m]) => {
      if (inSlice(t, d)) addNote(L, R, relT(t), d, midiToHz(m), 'piano', 0.2, (m - 72) * 0.03);
    });
    // Typewriter clicks for prompt line 1
    for (let k = 0; k < 11; k++) {
      const tk = 0.18 + k * 0.1;
      if (inSlice(tk, 0.1)) addPercOrSfx(L, R, relT(tk), 'typewriter', 0.09, -0.15);
    }
    // Strong Downbeat at t = 4.0s ("把这封信送到画风的尽头。") + Bike Bell + Pedaling Chain!
    if (inSlice(4.0, 1.0)) {
      [60, 67, 72, 76, 79].forEach((m, idx) =>
        addNote(L, R, relT(4.0), 1.05, midiToHz(m), 'piano', 0.13, (idx - 2) * 0.15)
      );
      addPercOrSfx(L, R, relT(4.0), 'bell', 0.22, 0.2);
      for (let c = 0; c < 8; c++) {
        addPercOrSfx(L, R, relT(4.0 + c * 0.125), 'chain', 0.09, 0.1);
      }
    }
  }

  // =========================================================================
  // 2. ALL 22 WORLDS (5.0s - 137.0s, each 6.0s = 12 beats = 3 bars at 120 BPM)
  // =========================================================================
  for (let wIdx = 1; wIdx <= 22; wIdx++) {
    const wStart = INTRO_SEC + (wIdx - 1) * WORLD_SEC;
    if (!inSlice(wStart - 0.2, WORLD_SEC + 0.5)) continue;

    const g = WORLD_GENRES[wIdx];

    // Strong-Beat Transition Bicycle Bell & Pickup Sweep on Beat 0!
    addPercOrSfx(L, R, relT(wStart), 'bell', 0.16, 0.25);

    // Lead Leitmotif & Style-Specific Harmony Counterpoint
    MOTIF_MAJOR.forEach(([beat, durBeats, semi, vel], nIdx) => {
      const noteStart = wStart + beat * 0.5;
      const noteDur = durBeats * 0.5;
      // Pause/accent handling matching each world's Bar 2 highlight!
      if (wIdx === 13 && beat >= 5.5 && beat < 7.0) return; // Ink painting breathing room (留白)
      if (wIdx === 14 && beat >= 5.5 && beat < 7.0) return; // Ukiyo-e Great Wave freeze pause!
      if (wIdx === 7 && nIdx === MOTIF_MAJOR.length - 1) {
        // Idol Rhythm Game comical final MISS buzzer!
        addNote(L, R, relT(noteStart), 0.38, midiToHz(53), 'square', 0.14, 0);
        return;
      }

      const adjSemi = adaptSemitone(semi, g.mode);
      const midi = g.root + adjSemi;
      const pan = wIdx === 17 && beat >= 6.5 ? ((nIdx % 4) - 1.5) * 0.55 : Math.sin(nIdx) * 0.25;

      addNote(L, R, relT(noteStart), noteDur, midiToHz(midi), g.lead, 0.15 * vel, pan);

      //Impressionism half-beat delayed reflection echo!
      if (wIdx === 16) {
        addNote(L, R, relT(noteStart + 0.25), noteDur * 1.1, midiToHz(midi + 12), 'harp', 0.08 * vel, -pan);
      }
      // Chiptune 2nd square-wave harmony channel!
      if (wIdx === 19) {
        addNote(L, R, relT(noteStart), noteDur * 0.8, midiToHz(midi - 5), 'square', 0.08 * vel, -0.35);
      }
    });

    // Bar-by-Bar Chord Progression (I - IV - V/I) + Bassline + Genre Percussion + Bicycle Chain!
    const barChords =
      g.mode === 'minor' || g.mode === 'blues'
        ? [
            [0, 3, 7],
            [5, 8, 12],
            [7, 10, 14],
          ]
        : [
            [0, 4, 7],
            [5, 9, 12],
            [7, 11, 14],
          ];

    for (let bar = 0; bar < 3; bar++) {
      const bStart = wStart + bar * 2.0;
      const triad = barChords[bar];

      // Lush chord pad or rhythmic arpeggio
      if (wIdx === 15 || wIdx === 16 || wIdx === 3) {
        // Harp / Impressionist flowing 16th arpeggios
        for (let s = 0; s < 16; s++) {
          const m = g.root - 12 + triad[s % 3] + (s >= 8 ? 12 : 0);
          addNote(L, R, relT(bStart + s * 0.125), 0.28, midiToHz(m), g.harmony, 0.075, ((s % 5) - 2) * 0.25);
        }
      } else if (wIdx !== 13 && wIdx !== 19) {
        triad.forEach((iv, ci) => {
          addNote(L, R, relT(bStart), 1.92, midiToHz(g.root - 12 + iv), g.harmony, 0.068, (ci - 1) * 0.35);
        });
      }

      // Beat-locked Bassline + Genre Drums + Continuous Bicycle Chain Clicks!
      for (let bt = 0; bt < 4; bt++) {
        const tBeat = bStart + bt * 0.5;
        const localU = bar * 2.0 + bt * 0.5;

        // Bass note on beats
        const bassMidi = g.root - 24 + triad[bt % 3];
        if (wIdx !== 13 || bt === 0) {
          addNote(L, R, relT(tBeat), 0.42, midiToHz(bassMidi), g.bass, wIdx === 19 ? 0.16 : 0.13, 0);
        }

        // Bicycle Chain Clicks (pauses automatically when Pelican stops in Bar 2!)
        const stoppedInBar2 =
          bar === 1 && [3, 4, 9, 11, 13, 14, 16, 20, 22].includes(wIdx);
        if (!stoppedInBar2) {
          addPercOrSfx(L, R, relT(tBeat), 'chain', 0.07, 0.12);
          addPercOrSfx(L, R, relT(tBeat + 0.25), 'chain', 0.055, -0.12);
        }

        // Style-specific Drum & Foley Groove
        if (['jazzrock', 'pop', 'dance', 'surf', 'hiphop', 'cyberpunk', 'malljazz', 'glitch'].includes(g.drums)) {
          if (bt === 0 || bt === 2 || g.drums === 'dance') {
            addPercOrSfx(L, R, relT(tBeat), 'kick', 0.2, 0);
          }
          if (bt === 1 || bt === 3) {
            addPercOrSfx(L, R, relT(tBeat), g.drums === 'surf' ? 'clap' : 'snare', 0.15, 0.08);
          }
          addPercOrSfx(L, R, relT(tBeat + 0.25), 'hat', 0.07, -0.2);
        } else if (g.drums === 'ragtime') {
          // 1930s Woodblock bounce on every single beat!
          addPercOrSfx(L, R, relT(tBeat), 'woodblock', 0.16, bt % 2 === 0 ? -0.2 : 0.2);
        } else if (g.drums === 'taiko') {
          if (bt === 0 || (bar !== 1 && bt === 2)) addPercOrSfx(L, R, relT(tBeat), 'taiko', 0.22, 0);
          if (bt === 3) addPercOrSfx(L, R, relT(tBeat), 'woodblock', 0.15, 0.3);
        } else if (g.drums === 'typewriter') {
          addPercOrSfx(L, R, relT(tBeat), 'typewriter', 0.12, -0.2);
          addPercOrSfx(L, R, relT(tBeat + 0.25), 'typewriter', 0.1, 0.2);
        } else if (g.drums === 'train') {
          // Rhythmic chugging astral train percussion
          for (let sub = 0; sub < 4; sub++) {
            addPercOrSfx(L, R, relT(tBeat + sub * 0.125), 'hat', sub === 0 ? 0.1 : 0.045, -0.15);
          }
        } else if (g.drums === 'chiptune') {
          if (bt === 0 || bt === 2) addPercOrSfx(L, R, relT(tBeat), 'kick', 0.16, 0);
          if (bt === 1 || bt === 3) addPercOrSfx(L, R, relT(tBeat), 'hat', 0.12, 0.15);
        }

        // Gramophone crackle (World 10) & Cyberpunk rain hiss (World 20)
        if (wIdx === 10 || wIdx === 20) {
          addPercOrSfx(L, R, relT(tBeat), 'spray', wIdx === 20 ? 0.06 : 0.035, (bt - 1.5) * 0.25);
        }
        if (localU >= 3.2 && localU < 3.7 && bt === 2) {
          // Postmark stamp musical accent!
          addPercOrSfx(L, R, relT(tBeat), 'stamp', 0.14, 0.1);
        }
      }
    }

    // World-Specific Iconic Highlight Foley Accents (§6: "每个世界里那件事的关键动作，在音乐里有对应的重音或停顿")
    if (wIdx === 1) addPercOrSfx(L, R, relT(wStart + 3.4), 'stamp', 0.28, 0); // Giant Red Stamp SLAM!
    if (wIdx === 2) addPercOrSfx(L, R, relT(wStart + 2.9), 'bell', 0.2, 0.3); // Star Ticket Punch!
    if (wIdx === 4) {
      // School chime F5 - A5 - G5 - C5
      [77, 81, 79, 72].forEach((m, i) =>
        addNote(L, R, relT(wStart + 1.6 + i * 0.32), 0.4, midiToHz(m), 'celesta', 0.16, 0)
      );
    }
    if (wIdx === 8) addPercOrSfx(L, R, relT(wStart + 3.0), 'boing', 0.26, -0.2); // Postman Cat Spring BOING!
    if (wIdx === 9) {
      // Emotional Anime Climax Chord Swell as Pelican Leaps Into Backlit Sky!
      [60, 67, 72, 74, 76, 79, 84].forEach((m, i) =>
        addNote(L, R, relT(wStart + 3.55), 1.9, midiToHz(m), 'strings', 0.1, (i - 3) * 0.2)
      );
    }
    if (wIdx === 12) {
      // Quizzical rising '?' pluck at end of Bill of Materials
      addNote(L, R, relT(wStart + 3.5), 0.2, midiToHz(79), 'celesta', 0.18, 0.3);
      addNote(L, R, relT(wStart + 3.68), 0.35, midiToHz(85), 'celesta', 0.2, 0.35);
    }
    if (wIdx === 17) addPercOrSfx(L, R, relT(wStart + 1.85), 'bell', 0.3, 0); // Giant Pop-Art 「叮！」
    if (wIdx === 18) {
      addPercOrSfx(L, R, relT(wStart + 1.5), 'scratch', 0.2, -0.3);
      addPercOrSfx(L, R, relT(wStart + 2.5), 'spray', 0.18, 0.25);
      addPercOrSfx(L, R, relT(wStart + 3.5), 'scratch', 0.2, 0.3);
    }
    if (wIdx === 19) {
      addPercOrSfx(L, R, relT(wStart + 1.8), 'jump', 0.16, -0.1);
      addPercOrSfx(L, R, relT(wStart + 3.5), 'chip1up', 0.22, 0.15); // Strong-beat 1UP jingle!
    }
  }

  // =========================================================================
  // 3. EPILOGUE (137.0s - 149.0s, 6 bars = 24 beats):
  //    Bars 1-2: Piano + 22 Postmark Sparkles -> Bars 3-5: Grand 22-World Tutti -> Bar 6: Cut to 23 Unison Bicycle Bells!
  // =========================================================================
  if (inSlice(OUTRO_START - 0.2, 12.2)) {
    const o0 = OUTRO_START;
    // Bar 1: Returning gentle felt piano
    [
      [0.0, 0.5, 67],
      [0.5, 0.75, 72],
      [1.25, 0.75, 76],
    ].forEach(([u, d, m]) => addNote(L, R, relT(o0 + u), d, midiToHz(m), 'piano', 0.18, 0));

    // Bar 2 (u in [2.0 .. 4.0]): 22 shimmering glockenspiel sparkles lighting up the 22 postmarks!
    for (let i = 0; i < 22; i++) {
      const st = o0 + 2.05 + (i / 22) * 1.85;
      const scaleSteps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      const m = 67 + scaleSteps[i % scaleSteps.length];
      addNote(L, R, relT(st), 0.25, midiToHz(m), 'glock', 0.11, ((i % 7) - 3) * 0.24);
    }

    // Bars 3-5 (u in [4.0 .. 10.0], 12 beats): GRAND TUTTI FINALE (All World Instruments Play Motif Together!)
    const tuttiStart = o0 + 4.0;
    const tuttiVoices = [
      ['strings', 0, 0.11, -0.45],
      ['brass', 0, 0.09, 0.45],
      ['piano', 0, 0.11, -0.15],
      ['flute', 12, 0.08, 0.3],
      ['dizi', 12, 0.06, -0.3],
      ['guqin', -12, 0.08, 0.2],
      ['square', 0, 0.045, -0.55],
      ['glock', 12, 0.07, 0.55],
    ];
    MOTIF_MAJOR.forEach(([beat, durBeats, semi, vel]) => {
      const ns = tuttiStart + beat * 0.5;
      // Clean orchestral cutoff right at u = 10.0s (147.0s)!
      const nd = Math.min(durBeats * 0.5, o0 + 10.0 - ns);
      if (nd <= 0.02) return;
      tuttiVoices.forEach(([inst, oct, gain, pan]) => {
        addNote(L, R, relT(ns), nd, midiToHz(72 + semi + oct), inst, gain * vel, pan);
      });
    });

    for (let bt = 0; bt < 12; bt++) {
      const tb = tuttiStart + bt * 0.5;
      addNote(L, R, relT(tb), 0.45, midiToHz(bt < 4 ? 48 : bt < 8 ? 53 : 55), 'bass', 0.15, 0);
      if (bt % 2 === 0) addPercOrSfx(L, R, relT(tb), 'taiko', 0.18, 0);
      else addPercOrSfx(L, R, relT(tb), 'snare', 0.13, 0.1);
      addPercOrSfx(L, R, relT(tb), 'chain', 0.07, -0.15);
    }

    // Bar 6 (u in [10.0 .. 12.0], t in [147.0 .. 149.0s]):
    // "信送到时收住，只留齐响的车铃。" — Orchestra stops cleanly; 23 Stereo Bicycle Bells Ring in Unison!
    for (let b = 0; b < 23; b++) {
      const microSpread = (b / 23) * 0.075; // realistic human unison ensemble spread!
      const pan = ((b % 9) - 4) * 0.21;
      addPercOrSfx(L, R, relT(o0 + 10.0 + microSpread), 'bell', 0.095, pan);
      // Warm harmonic bell shimmer overtones (C6-G6-E7)
      if (b < 4) {
        const bellHarm = [84, 91, 96, 100][b];
        addNote(L, R, relT(o0 + 10.02), 1.85, midiToHz(bellHarm), 'glock', 0.08, (b - 1.5) * 0.4);
      }
    }
  }

  // Apply World 21 Vaporwave Slowed Mall-Tape & 4x Stutter DSP + World 22 Glitch Bitcrush/Freeze DSP!
  applyVaporwaveTapeDsp(L, R, startSec, endSec);
  applyGlitchDsp(L, R, startSec, endSec);

  // Subtle Stereo Room Reverb / Cross-Delay & Soft Limiter for Polished Cinema Master
  const delaySamplesL = Math.floor(0.115 * SAMPLE_RATE);
  const delaySamplesR = Math.floor(0.165 * SAMPLE_RATE);
  for (let i = 0; i < totalSamples; i++) {
    if (i >= delaySamplesL) L[i] += R[i - delaySamplesL] * 0.16;
    if (i >= delaySamplesR) R[i] += L[i - delaySamplesR] * 0.14;
  }
  for (let i = 0; i < totalSamples; i++) {
    L[i] = Math.tanh(L[i] * 0.92);
    R[i] = Math.tanh(R[i] * 0.92);
  }

  return { left: L, right: R, sampleRate: SAMPLE_RATE };
}
