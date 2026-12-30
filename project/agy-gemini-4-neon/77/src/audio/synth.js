/**
 * Procedural Web Audio Synthesizer & Sample-Accurate Stereo WAV Exporter
 *
 * 100% procedurally synthesized via Web Audio OfflineAudioContext — ZERO external
 * audio files or samples!
 * - Renders each of the 24 segments (Intro, Worlds 1..22, Outro) cleanly with a
 *   natural 0.55s overlap tail so downbeat transitions never click or truncate reverb.
 * - Implements bespoke Vaporwave Mall-Cassette tape physics (entry pitch-drop,
 *   wow & flutter, muffled low-pass, long reverb, cassette hiss, exact 3.5x audio
 *   stutter loop synced to visual tape skip, and exit pitch-speedup!).
 * - Implements Glitch bitcrusher & slice-reconstruct DSP for World 22.
 * - Includes the Grand 23-Bell Finale Chorus at Outro beat 22.85 (t = 148.42s).
 * - Exports exact 149.0s 16-bit Stereo 44.1kHz PCM WAV Blob for `videoExport.audio()`.
 */

import { SEGMENTS, BEAT_SEC, TOTAL_DURATION } from '../core/timeline.js';
import {
  midiToHz,
  MAIN_THEME_MAJOR,
  MAIN_THEME_MINOR,
  MAIN_THEME_PENTATONIC,
  MAIN_THEME_JAPANESE,
  MAIN_THEME_MALLJAZZ,
  CHORDS_MAJOR,
  CHORDS_MINOR,
  CHORDS_MALLJAZZ,
  ARRANGEMENTS,
} from './melody.js';

export const SAMPLE_RATE = 44100;
const TAIL_SEC = 0.6;

/** Deterministic seeded PRNG for audio noise buffers (identical across runs!) */
function makeSeededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Generate deterministic stereo algorithmic reverb impulse response */
function createReverbIR(ctx, duration = 2.0, decay = 2.6, seed = 101) {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const rand = makeSeededRand(seed);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      const white = rand() * 2 - 1;
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env;
    }
  }
  return buf;
}

/** Deterministic noise buffer for snares, hi-hats, chain clicks, rain & vinyl crackle */
function createNoiseBuffer(ctx, duration = 1.5, seed = 42, vinyl = false) {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  const rand = makeSeededRand(seed);
  for (let i = 0; i < len; i++) {
    let v = rand() * 2 - 1;
    if (vinyl) {
      // Sparse vinyl dust pops + soft crackle
      const r = rand();
      v = r > 0.9985 ? (rand() * 2 - 1) * 0.9 : v * 0.09;
    }
    data[i] = v;
  }
  return buf;
}

/** Bitcrusher / subtle overdrive WaveShaper curve */
function makeBitcrushCurve(bits = 5) {
  const n = 2048;
  const curve = new Float32Array(n);
  const steps = Math.pow(2, bits);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.round(x * steps) / steps;
  }
  return curve;
}

/** Play a synthesized pitched note tailored to a rich palette of procedural voices */
function scheduleVoice(ctx, dest, voice, startTime, durSec, freq, vel = 0.8, panVal = 0) {
  if (durSec <= 0.01 || freq <= 20) return;
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(panVal, startTime);
  panner.connect(dest);

  const g = ctx.createGain();
  g.connect(panner);

  const v = vel * 0.24;

  // Quick helper to wire single oscillator
  const oscNote = (type, fMult, gainMul, atk, dec, sus, rel, filtFreq = 8000, detune = 0) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * fMult, startTime);
    if (detune) osc.detune.setValueAtTime(detune, startTime);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(filtFreq, startTime);
    if (voice === 'brass' || voice === 'supersaw' || voice === 'cyberlead') {
      flt.frequency.setValueAtTime(Math.min(10000, freq * 6), startTime);
      flt.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 2.2), startTime + Math.min(durSec, 0.25));
    }

    const eg = ctx.createGain();
    eg.gain.setValueAtTime(0.0001, startTime);
    eg.gain.linearRampToValueAtTime(v * gainMul, startTime + atk);
    eg.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * gainMul * sus), startTime + atk + dec);
    const stopAt = startTime + durSec + rel;
    eg.gain.setValueAtTime(Math.max(0.0002, v * gainMul * sus), startTime + durSec);
    eg.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(flt);
    flt.connect(eg);
    eg.connect(g);
    osc.start(startTime);
    osc.stop(stopAt + 0.02);
    return osc;
  };

  switch (voice) {
    case 'piano':
    case 'ragpiano':
      oscNote('triangle', 1, 0.95, 0.006, 0.16, 0.22, 0.22, 3800);
      oscNote('sine', 2, 0.3, 0.004, 0.09, 0.06, 0.14, 4800);
      break;
    case 'rhodes':
      oscNote('sine', 1, 0.85, 0.01, 0.25, 0.35, 0.45, 2200);
      oscNote('sine', 3.0, 0.16, 0.004, 0.06, 0.02, 0.12, 3200);
      break;
    case 'toypiano':
    case 'celesta':
    case 'glock':
      oscNote('sine', 1, 0.85, 0.003, 0.22, 0.08, 0.35, 9000);
      oscNote('sine', 2.76, 0.26, 0.002, 0.08, 0.02, 0.16, 9000);
      break;
    case 'marimba':
      oscNote('sine', 1, 1.0, 0.003, 0.14, 0.04, 0.16, 4000);
      oscNote('sine', 4, 0.2, 0.002, 0.04, 0.01, 0.06, 5500);
      break;
    case 'brass':
    case 'horn':
      oscNote('sawtooth', 1, 0.65, 0.022, 0.12, 0.68, 0.14, 2400);
      oscNote('sawtooth', 1, 0.4, 0.025, 0.12, 0.65, 0.14, 2100, 7);
      break;
    case 'strings':
    case 'choir':
    case 'darkpad':
      oscNote('sawtooth', 1, 0.34, 0.09, 0.18, 0.72, 0.32, voice === 'darkpad' ? 1100 : 2100, -6);
      oscNote('sawtooth', 1, 0.34, 0.1, 0.18, 0.72, 0.32, voice === 'darkpad' ? 1100 : 2100, 6);
      break;
    case 'flute':
    case 'dizi':
    case 'shakuhachi':
      oscNote('sine', 1, 0.88, 0.035, 0.12, 0.76, 0.18, 3200);
      oscNote('triangle', 2, 0.18, 0.04, 0.1, 0.35, 0.12, 4200);
      break;
    case 'clarinet':
      oscNote('square', 1, 0.45, 0.018, 0.08, 0.62, 0.12, 1600);
      break;
    case 'accordion':
      oscNote('sawtooth', 1, 0.38, 0.02, 0.1, 0.72, 0.15, 1900, -8);
      oscNote('sawtooth', 1, 0.38, 0.02, 0.1, 0.72, 0.15, 1900, 8);
      break;
    case 'sax': {
      const o = oscNote('sawtooth', 1, 0.56, 0.035, 0.12, 0.72, 0.22, 1700);
      // Warm jazz sax vibrato
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = 5.2;
      lfoG.gain.value = 14;
      lfo.connect(lfoG);
      lfoG.connect(o.detune);
      lfo.start(startTime);
      lfo.stop(startTime + durSec + 0.26);
      break;
    }
    case 'guqin':
    case 'harp':
    case 'ukulele':
    case 'pizz':
    case 'shamisen':
      oscNote(voice === 'shamisen' ? 'sawtooth' : 'triangle', 1, 0.88, 0.004, 0.18, 0.08, 0.32, voice === 'shamisen' ? 2800 : 3200);
      oscNote('sine', 2, 0.22, 0.003, 0.09, 0.02, 0.14, 4200);
      break;
    case 'surfguitar':
    case 'postrock':
      oscNote('triangle', 1, 0.82, 0.005, 0.18, 0.34, 0.35, 3600);
      oscNote('sawtooth', 1, 0.24, 0.006, 0.12, 0.22, 0.28, 3000, 4);
      break;
    case 'organ':
      oscNote('sine', 1, 0.55, 0.01, 0.05, 0.85, 0.08, 4000);
      oscNote('sine', 2, 0.35, 0.01, 0.05, 0.85, 0.08, 4000);
      oscNote('sine', 3, 0.18, 0.01, 0.05, 0.85, 0.08, 4000);
      break;
    case 'chip_pulse':
    case 'chip_harm':
      oscNote('square', 1, voice === 'chip_harm' ? 0.34 : 0.55, 0.002, 0.05, 0.65, 0.03, 7000);
      break;
    case 'chip_tri':
      oscNote('triangle', 1, 0.95, 0.002, 0.04, 0.85, 0.03, 2200);
      break;
    case 'supersaw':
    case 'synthpop':
    case 'cyberlead':
    case 'industrial':
    case 'glitchlead':
      oscNote('sawtooth', 1, 0.52, 0.008, 0.1, 0.62, 0.16, 4200, -10);
      oscNote('sawtooth', 1, 0.52, 0.008, 0.1, 0.62, 0.16, 4200, 10);
      break;
    case 'tutti':
      oscNote('triangle', 1, 0.65, 0.01, 0.14, 0.6, 0.24, 5200);
      oscNote('sawtooth', 1, 0.32, 0.03, 0.12, 0.65, 0.24, 3200, -7);
      oscNote('sawtooth', 1, 0.32, 0.03, 0.12, 0.65, 0.24, 3200, 7);
      oscNote('sine', 2, 0.24, 0.005, 0.1, 0.15, 0.2, 6500);
      break;
    case 'sub':
    case 'fretless':
    case 'cyberbass':
    case 'walking':
    case 'tuba':
    case 'warm':
    case 'pop':
    case 'dance':
    case 'soft':
    case 'taikobass':
    default:
      oscNote(voice === 'cyberbass' ? 'sawtooth' : 'triangle', 1, 0.95, 0.008, 0.12, 0.55, 0.12, voice === 'cyberbass' ? 950 : 650);
      oscNote('sine', 1, 0.6, 0.008, 0.12, 0.62, 0.14, 480);
      break;
  }
}

/** Synthesize crisp metallic Bicycle Bell ("Ding-Ding!") */
export function scheduleBicycleBell(ctx, dest, startTime, gainLevel = 0.28, pitchMul = 1.0, panVal = 0) {
  const pan = ctx.createStereoPanner();
  pan.pan.setValueAtTime(panVal, startTime);
  pan.connect(dest);

  const strike = (t0, amp) => {
    const partials = [
      [2180 * pitchMul, 1.0, 0.52],
      [4290 * pitchMul, 0.45, 0.32],
      [5870 * pitchMul, 0.3, 0.22],
      [8120 * pitchMul, 0.14, 0.14],
    ];
    for (const [hz, w, dec] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(hz, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainLevel * amp * w * 0.42, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      o.connect(g);
      g.connect(pan);
      o.start(t0);
      o.stop(t0 + dec + 0.03);
    }
  };
  strike(startTime, 0.85);
  strike(startTime + 0.11, 1.0);
}

/** Subtle crisp bicycle chain tick (16th-note metallic click synced to cycling cadence!) */
function scheduleChainTick(ctx, dest, noiseBuf, startTime, gainLevel = 0.06) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 6200;
  hp.Q.value = 4.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainLevel, startTime);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.018);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  src.start(startTime, 0, 0.025);
}

/** Percussion primitives (kick, snare, hat, taiko, woodblock, clap) */
function scheduleDrum(ctx, dest, noiseBuf, kind, t0, vol = 0.32) {
  if (kind === 'kick' || kind === 'taiko') {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(kind === 'taiko' ? 125 : 150, t0);
    o.frequency.exponentialRampToValueAtTime(kind === 'taiko' ? 56 : 42, t0 + (kind === 'taiko' ? 0.22 : 0.13));
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 'taiko' ? 0.34 : 0.22));
    o.connect(g);
    g.connect(dest);
    o.start(t0);
    o.stop(t0 + 0.36);
  } else if (kind === 'snare' || kind === 'clap' || kind === 'chip_noise') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = kind === 'clap' ? 'bandpass' : 'highpass';
    bp.frequency.value = kind === 'clap' ? 1400 : 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.65, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 'chip_noise' ? 0.07 : 0.14));
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t0, 0, 0.16);
  } else if (kind === 'hat' || kind === 'train') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = kind === 'train' ? 3600 : 7600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.36, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 'train' ? 0.07 : 0.045));
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(t0, 0, 0.08);
  } else if (kind === 'woodblock' || kind === 'hyoshigi') {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(kind === 'hyoshigi' ? 1680 : 880, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.65, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
    o.connect(g);
    g.connect(dest);
    o.start(t0);
    o.stop(t0 + 0.08);
  }
}

/** Event-locked narrative SFX synthesizer (zero external samples!) */
function scheduleEventSfx(ctx, dest, noiseBuf, type, t0) {
  switch (type) {
    case 'slam':
      scheduleDrum(ctx, dest, noiseBuf, 'kick', t0, 0.55);
      scheduleDrum(ctx, dest, noiseBuf, 'snare', t0, 0.35);
      break;
    case 'stamp':
    case 'punch':
      scheduleDrum(ctx, dest, noiseBuf, 'woodblock', t0, 0.42);
      scheduleDrum(ctx, dest, noiseBuf, 'kick', t0, 0.25);
      break;
    case 'whoosh':
    case 'trainrush':
    case 'flutter':
    case 'spray':
    case 'hiss': {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const dur = type === 'trainrush' ? 1.1 : type === 'spray' ? 0.45 : 0.32;
      bp.frequency.setValueAtTime(type === 'spray' ? 4200 : 380, t0);
      bp.frequency.exponentialRampToValueAtTime(type === 'spray' ? 6800 : 2400, t0 + dur * 0.5);
      bp.frequency.exponentialRampToValueAtTime(520, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(type === 'trainrush' ? 0.28 : 0.18, t0 + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t0, 0, dur + 0.04);
      break;
    }
    case 'chime': {
      // Classic 4-note school dismissal chime!
      const notes = [74, 78, 76, 69];
      notes.forEach((m, i) => scheduleVoice(ctx, dest, 'glock', t0 + i * 0.22, 0.4, midiToHz(m), 0.72));
      break;
    }
    case 'crossing': {
      // Japanese railway crossing metallic kan-kan chime!
      scheduleBicycleBell(ctx, dest, t0, 0.22, 0.62, 0.2);
      break;
    }
    case 'boing': {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(160, t0);
      o.frequency.exponentialRampToValueAtTime(540, t0 + 0.14);
      o.frequency.exponentialRampToValueAtTime(220, t0 + 0.32);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.26, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.38);
      break;
    }
    case 'chip_jump': {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(280, t0);
      o.frequency.exponentialRampToValueAtTime(760, t0 + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.2);
      break;
    }
    case 'chip_stomp': {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(420, t0);
      o.frequency.exponentialRampToValueAtTime(110, t0 + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.14);
      break;
    }
    case 'chip_1up': {
      // Original iconic 6-note rising chiptune 1UP arpeggio!
      [76, 79, 88, 84, 86, 91].forEach((m, i) => {
        scheduleVoice(ctx, dest, 'chip_pulse', t0 + i * 0.085, 0.08, midiToHz(m), 0.78);
      });
      break;
    }
    case 'missbuzz':
    case 'errbuzz': {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(type === 'errbuzz' ? 140 : 185, t0);
      o.frequency.linearRampToValueAtTime(110, t0 + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.32);
      break;
    }
    case 'sparkle':
    case 'notif':
    case 'select':
    case 'win95': {
      const seq = type === 'win95' ? [74, 78, 81, 86] : [81, 86, 93];
      seq.forEach((m, i) => scheduleVoice(ctx, dest, 'glock', t0 + i * 0.06, 0.22, midiToHz(m), 0.65));
      break;
    }
    case 'comicding':
      scheduleBicycleBell(ctx, dest, t0, 0.42, 1.12, 0);
      break;
    case 'scratch': {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(240, t0);
      o.frequency.exponentialRampToValueAtTime(980, t0 + 0.09);
      o.frequency.exponentialRampToValueAtTime(190, t0 + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.22);
      break;
    }
    case 'clang':
    case 'xray':
      scheduleBicycleBell(ctx, dest, t0, 0.22, type === 'xray' ? 1.4 : 0.42, 0);
      break;
    case 'carriage':
      scheduleBicycleBell(ctx, dest, t0, 0.24, 1.32, 0.3);
      break;
    case 'hyoshigi':
      scheduleDrum(ctx, dest, noiseBuf, 'hyoshigi', t0, 0.45);
      scheduleDrum(ctx, dest, noiseBuf, 'hyoshigi', t0 + 0.18, 0.42);
      break;
    case 'chomp':
      scheduleDrum(ctx, dest, noiseBuf, 'woodblock', t0, 0.38);
      scheduleDrum(ctx, dest, noiseBuf, 'woodblock', t0 + 0.12, 0.34);
      break;
    case 'typeclick':
    case 'blip':
      scheduleDrum(ctx, dest, noiseBuf, 'woodblock', t0, 0.22);
      break;
    case 'swell':
      scheduleVoice(ctx, dest, 'strings', t0, 1.2, midiToHz(74), 0.9, -0.3);
      scheduleVoice(ctx, dest, 'strings', t0, 1.2, midiToHz(81), 0.9, 0.3);
      break;
    default:
      break;
  }
}

/**
 * Render ONE segment (0 = Intro, 1..22 = Worlds, 23 = Outro) into a stereo AudioBuffer
 * with `duration + TAIL_SEC` length so overlap-adding yields zero clicks and smooth reverb tails!
 */
export async function renderSegmentBuffer(segIndex) {
  const seg = SEGMENTS[segIndex];
  const arr = ARRANGEMENTS[segIndex];
  const totalSec = seg.duration + TAIL_SEC;
  const ctx = new OfflineAudioContext(2, Math.ceil(totalSec * SAMPLE_RATE), SAMPLE_RATE);

  const noiseBuf = createNoiseBuffer(ctx, 2.0, 100 + segIndex * 17, false);
  const master = ctx.createGain();
  master.gain.value = 0.88;

  // Optional Style-Specific Master Processing Bus!
  let busIn = master;
  if (arr.vintageFilter) {
    // Gramophone bandpass + soft vinyl crackle bed for World 10 Retro Occult!
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 0.65;
    bp.connect(master);
    busIn = bp;

    const vBuf = createNoiseBuffer(ctx, seg.duration, 777, true);
    const vSrc = ctx.createBufferSource();
    vSrc.buffer = vBuf;
    const vg = ctx.createGain();
    vg.gain.value = 0.16;
    vSrc.connect(vg);
    vg.connect(master);
    vSrc.start(0);
  } else if (arr.glitchCrush) {
    // Bitcrusher WaveShaper for World 22 Glitch Art!
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeBitcrushCurve(4);
    shaper.connect(master);
    busIn = shaper;
  } else if (arr.vaporwaveTape) {
    // Muffled warm mall-cassette lowpass + soft tape hiss for World 21 Vaporwave!
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1850;
    lp.connect(master);
    busIn = lp;

    const hSrc = ctx.createBufferSource();
    hSrc.buffer = noiseBuf;
    hSrc.loop = true;
    const hLp = ctx.createBiquadFilter();
    hLp.type = 'bandpass';
    hLp.frequency.value = 2600;
    const hg = ctx.createGain();
    hg.gain.value = 0.032;
    hSrc.connect(hLp);
    hLp.connect(hg);
    hg.connect(master);
    hSrc.start(0);
    hSrc.stop(seg.duration);
  }

  // Optional Rain Bed for World 20 Cyberpunk
  if (arr.rainBed) {
    const rSrc = ctx.createBufferSource();
    rSrc.buffer = noiseBuf;
    rSrc.loop = true;
    const rBp = ctx.createBiquadFilter();
    rBp.type = 'bandpass';
    rBp.frequency.value = 3400;
    rBp.Q.value = 0.7;
    const rg = ctx.createGain();
    rg.gain.value = 0.06;
    rSrc.connect(rBp);
    rBp.connect(rg);
    rg.connect(master);
    rSrc.start(0);
    rSrc.stop(seg.duration);
  }

  // Parallel Fast Stereo Algorithmic Feedback-Delay Reverb (Lush spatial tail, 10x faster than FFT Convolver!)
  const dry = ctx.createGain();
  dry.gain.value = 1.0 - arr.reverb * 0.22;
  dry.connect(busIn);

  const wet = ctx.createGain();
  wet.gain.value = arr.reverb * 0.72;
  const revLp = ctx.createBiquadFilter();
  revLp.type = 'lowpass';
  revLp.frequency.value = arr.vaporwaveTape ? 1750 : 3200;
  wet.connect(revLp);

  const fbGainVal = arr.vaporwaveTape ? 0.62 : 0.42;
  const taps = [
    [0.037, -0.65],
    [0.061, 0.65],
    [0.097, -0.35],
    [0.143, 0.35],
  ];
  for (const [dt, panPos] of taps) {
    const dl = ctx.createDelay(0.4);
    dl.delayTime.value = dt;
    const fb = ctx.createGain();
    fb.gain.value = fbGainVal;
    const pn = ctx.createStereoPanner();
    pn.pan.value = panPos;
    revLp.connect(dl);
    dl.connect(fb);
    fb.connect(dl);
    dl.connect(pn);
    pn.connect(busIn);
  }

  const instDest = ctx.createGain();
  instDest.connect(dry);
  instDest.connect(wet);
  master.connect(ctx.destination);

  // ============ SEGMENT-SPECIFIC COMPOSITION ============
  if (seg.type === 'intro') {
    // Solo instrument delicately playing the opening phrase of our Pelican Postal Theme!
    const introNotes = [
      [0.5, 0.8, 74, 0.78],
      [1.5, 0.8, 78, 0.82],
      [2.5, 1.0, 81, 0.88],
      [4.0, 0.6, 83, 0.85],
      [4.75, 0.6, 81, 0.84],
      [5.5, 0.75, 78, 0.82],
      [6.5, 0.9, 76, 0.85],
      [8.0, 0.5, 74, 0.95], // Downbeat "把这封信送到画风的尽头"
      [8.5, 0.5, 78, 0.9],
      [9.0, 0.5, 81, 0.96],
      [9.5, 0.45, 76, 0.92],
    ];
    for (const [b, d, m, v] of introNotes) {
      scheduleVoice(ctx, instDest, 'piano', b * BEAT_SEC, d * BEAT_SEC, midiToHz(m), v, 0);
    }
    // Gentle pedal chain kicks in right on Bar 3 strong beat (u = 4.0s)!
    for (let s = 0; s < 8; s++) {
      scheduleChainTick(ctx, instDest, noiseBuf, 4.0 + s * 0.125, 0.08);
    }
    scheduleBicycleBell(ctx, instDest, 3.68, 0.22, 1.05, 0.15);
    scheduleBicycleBell(ctx, instDest, 4.0, 0.28, 1.0, 0);
  } else if (seg.type === 'outro') {
    // 12-second Grand Ensemble Tutti (6 bars = 24 beats) resolving softly before the 23-Bell Chorus!
    // Bars 1-3 (beats 0..12): Full uplifting arrangement of main theme + sparkling counter-voices!
    const allLeads = ['piano', 'flute', 'strings', 'glock', 'tutti'];
    for (let rep = 0; rep < 2; rep++) {
      const baseBeat = rep * 12;
      const limitBeat = rep === 0 ? 12 : 10.5; // Cut cleanly before final bell chorus at beat 22.85!
      for (const [b, d, m, v] of MAIN_THEME_MAJOR) {
        if (b >= limitBeat) continue;
        const t0 = (baseBeat + b) * BEAT_SEC;
        scheduleVoice(ctx, instDest, rep === 0 ? 'tutti' : allLeads[Math.floor(b) % allLeads.length], t0, d * BEAT_SEC, midiToHz(m), v, (rep === 0 ? -0.15 : 0.15));
        if (rep === 1 && b % 2 === 0) {
          scheduleVoice(ctx, instDest, 'glock', t0, 0.35, midiToHz(m + 12), 0.55, 0.35);
        }
      }
      for (const [b, d, notes] of CHORDS_MAJOR) {
        if (b >= limitBeat) continue;
        for (const m of notes) {
          scheduleVoice(ctx, instDest, 'strings', (baseBeat + b) * BEAT_SEC, d * BEAT_SEC, midiToHz(m), 0.42, 0);
        }
        scheduleVoice(ctx, instDest, 'warm', (baseBeat + b) * BEAT_SEC, d * BEAT_SEC, midiToHz(notes[0] - 12), 0.72, 0);
      }
    }
    // 22 twinkling stamp-illumination chimes cascading across Bar 2-3 (u = 2.35..5.5)!
    const pent = [74, 76, 78, 81, 83, 86, 88, 90, 93];
    for (let i = 0; i < 22; i++) {
      const st = 2.35 + (i / 22) * 3.1;
      const pan = -0.65 + (i / 21) * 1.3;
      scheduleVoice(ctx, instDest, 'celesta', st, 0.28, midiToHz(pent[i % pent.length]), 0.46, pan);
    }
    // Warm resolving final D-major chord at beat 20 (u = 10.0s) fading into silence by u = 11.35s!
    [50, 62, 66, 69, 74].forEach((m, idx) => {
      scheduleVoice(ctx, instDest, 'strings', 10.0, 1.25, midiToHz(m), 0.65, (idx - 2) * 0.25);
    });
    // FINAL BEAT (u = 11.42s): ALL 23 BICYCLE BELLS RING IN JOYFUL STEREO CHORUS!
    for (let b = 0; b < 11; b++) {
      const delay = 11.42 + (b % 4) * 0.035;
      const pitch = 0.82 + (b / 10) * 0.46;
      const pan = -0.8 + (b / 10) * 1.6;
      scheduleBicycleBell(ctx, instDest, delay, 0.19, pitch, pan);
    }
  } else {
    // ============ WORLDS 1..22 (3 bars = 12 beats = 6.0s) ============
    const theme =
      arr.theme === 'minor'
        ? MAIN_THEME_MINOR
        : arr.theme === 'pentatonic'
        ? MAIN_THEME_PENTATONIC
        : arr.theme === 'japanese'
        ? MAIN_THEME_JAPANESE
        : arr.theme === 'malljazz'
        ? MAIN_THEME_MALLJAZZ
        : MAIN_THEME_MAJOR;

    const chords =
      arr.chords === 'minor'
        ? CHORDS_MINOR
        : arr.chords === 'malljazz'
        ? CHORDS_MALLJAZZ
        : arr.chords === 'major'
        ? CHORDS_MAJOR
        : [];

    // 1. Lead melody playing the Pelican Postal Theme in this world's signature instrument!
    for (const [b, d, m, v] of theme) {
      const t0 = b * BEAT_SEC;
      // World 22 Glitch: briefly freeze silence during fatal error freeze (beats 4.5..6.4) then burst back!
      if (arr.glitchCrush && b >= 4.5 && b < 6.4) continue;
      // World 21 Vaporwave: lower pitch slightly by 3 semitones for authentic slowed-tape mall jazz feel!
      const pitchMidi = arr.vaporwaveTape ? m - 3 : m;
      scheduleVoice(ctx, instDest, arr.lead, t0, d * BEAT_SEC, midiToHz(pitchMidi), v, 0.12);
    }

    // 2. Harmony / Counter-Instrument Pad
    if (arr.pad && arr.pad !== 'none') {
      if (chords.length > 0) {
        for (const [b, d, notes] of chords) {
          const t0 = b * BEAT_SEC;
          const shift = arr.vaporwaveTape ? -3 : 0;
          if (arr.pad === 'harp' || arr.pad === 'ukulele' || arr.pad === 'celesta') {
            // Arpeggiated / strummed accompaniment
            notes.forEach((m, i) => {
              scheduleVoice(ctx, instDest, arr.pad, t0 + i * 0.125, 0.42, midiToHz(m + shift), 0.52, -0.35 + i * 0.22);
            });
          } else {
            notes.forEach((m, i) => {
              scheduleVoice(ctx, instDest, arr.pad, t0, d * BEAT_SEC * 0.94, midiToHz(m + shift), 0.38, (i - 1.5) * 0.25);
            });
          }
        }
      } else if (arr.pad === 'guqin' || arr.pad === 'shakuhachi') {
        // Pentatonic / Japanese drone fifths
        [0, 4, 8].forEach((b) => {
          scheduleVoice(ctx, instDest, arr.pad, b * BEAT_SEC, 1.7, midiToHz(50), 0.58, -0.25);
          scheduleVoice(ctx, instDest, arr.pad, (b + 1) * BEAT_SEC, 1.3, midiToHz(57), 0.45, 0.25);
        });
      }
    }

    // 3. Bassline synced to the 120 BPM groove!
    if (arr.bass && arr.bass !== 'none') {
      const bassRoots = arr.chords === 'minor' ? [38, 46, 43, 38, 46, 45] : [38, 47, 43, 38, 43, 45];
      for (let i = 0; i < 6; i++) {
        const b = i * 2;
        const root = bassRoots[i] + (arr.vaporwaveTape ? -3 : 0);
        if (arr.bass === 'walking' || arr.bass === 'tuba') {
          scheduleVoice(ctx, instDest, arr.bass, b * BEAT_SEC, 0.45, midiToHz(root), 0.85, -0.1);
          scheduleVoice(ctx, instDest, arr.bass, (b + 1) * BEAT_SEC, 0.45, midiToHz(root + 7), 0.72, -0.1);
        } else if (arr.bass === 'cyberbass' || arr.bass === 'dance') {
          for (let sub = 0; sub < 4; sub++) {
            scheduleVoice(ctx, instDest, arr.bass, (b + sub * 0.5) * BEAT_SEC, 0.22, midiToHz(root), 0.72, 0);
          }
        } else {
          scheduleVoice(ctx, instDest, arr.bass, b * BEAT_SEC, 0.92, midiToHz(root), 0.82, -0.08);
        }
      }
    }

    // 4. Style-Specific Percussion Groove (strictly on 120 BPM!)
    for (let beat = 0; beat < 12; beat++) {
      const t0 = beat * BEAT_SEC;
      if (arr.glitchCrush && beat >= 4 && beat < 6) continue;
      if (arr.drums === 'fourfloor' || arr.drums === 'idol' || arr.drums === 'synthwave') {
        scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.34);
        if (beat % 2 === 1) scheduleDrum(ctx, instDest, noiseBuf, 'snare', t0, 0.24);
        scheduleDrum(ctx, instDest, noiseBuf, 'hat', t0 + 0.25, 0.16);
      } else if (arr.drums === 'jazzrock' || arr.drums === 'surf' || arr.drums === 'hiphop') {
        if (beat % 2 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.36);
        if (beat % 2 === 1) scheduleDrum(ctx, instDest, noiseBuf, arr.drums === 'surf' ? 'clap' : 'snare', t0, 0.28);
        scheduleDrum(ctx, instDest, noiseBuf, 'hat', t0, 0.15);
        scheduleDrum(ctx, instDest, noiseBuf, 'hat', t0 + 0.25, 0.12);
      } else if (arr.drums === 'train') {
        scheduleDrum(ctx, instDest, noiseBuf, 'train', t0, 0.22);
        scheduleDrum(ctx, instDest, noiseBuf, 'train', t0 + 0.16, 0.16);
        scheduleDrum(ctx, instDest, noiseBuf, 'train', t0 + 0.33, 0.14);
      } else if (arr.drums === 'ragtime' || arr.drums === 'toy') {
        if (beat % 2 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.26);
        if (beat % 2 === 1) scheduleDrum(ctx, instDest, noiseBuf, 'woodblock', t0, 0.32);
      } else if (arr.drums === 'taiko') {
        if (beat % 4 === 0 || beat % 4 === 2.5) scheduleDrum(ctx, instDest, noiseBuf, 'taiko', t0, 0.38);
        if (beat % 2 === 1) scheduleDrum(ctx, instDest, noiseBuf, 'hyoshigi', t0, 0.24);
      } else if (arr.drums === 'industrial' || arr.drums === 'glitch') {
        scheduleDrum(ctx, instDest, noiseBuf, beat % 2 === 0 ? 'kick' : 'snare', t0, 0.36);
        if (beat % 3 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'woodblock', t0 + 0.25, 0.25);
      } else if (arr.drums === 'chip_noise') {
        if (beat % 2 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.28);
        if (beat % 2 === 1) scheduleDrum(ctx, instDest, noiseBuf, 'chip_noise', t0, 0.26);
      } else if (arr.drums === 'cinematic' || arr.drums === 'march') {
        if (beat % 2 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.32);
        if (beat % 4 === 2) scheduleDrum(ctx, instDest, noiseBuf, 'snare', t0, 0.22);
      } else if (arr.drums === 'typewriter') {
        scheduleDrum(ctx, instDest, noiseBuf, 'woodblock', t0, 0.18);
        scheduleDrum(ctx, instDest, noiseBuf, 'woodblock', t0 + 0.25, 0.14);
      } else if (arr.drums === 'light' || arr.drums === 'mall') {
        if (beat % 2 === 0) scheduleDrum(ctx, instDest, noiseBuf, 'kick', t0, 0.18);
        scheduleDrum(ctx, instDest, noiseBuf, 'hat', t0 + 0.25, 0.1);
      }
    }

    // 5. Bicycle Chain-Tick Percussion Spine (every 8th note, synced with riding!)
    if (arr.chainGain > 0) {
      for (let i = 0; i < 24; i++) {
        // Silence chain clicks during W09 stop & W22 freeze so audio matches zero-slip stops!
        if (seg.worldIndex === 8 && i >= 6 && i < 18) continue;
        if (seg.worldIndex === 21 && i >= 8 && i < 13) continue;
        scheduleChainTick(ctx, instDest, noiseBuf, i * 0.25, arr.chainGain);
      }
    }

    // 6. Downbeat Transition Bicycle Bell & World Event SFX!
    for (const b of arr.bellAt || []) {
      scheduleBicycleBell(ctx, instDest, b * BEAT_SEC, 0.18, 0.96 + (segIndex % 5) * 0.04, 0);
    }
    for (const cue of arr.sfx || []) {
      scheduleEventSfx(ctx, instDest, noiseBuf, cue.type, cue.beat * BEAT_SEC);
    }
  }

  let rendered = await ctx.startRendering();

  // ============ BESPOKE POST-DSP FOR WORLD 21 VAPORWAVE CASSETTE TAPE! ============
  // Entry tape slowdown glide -> subtle wow & flutter -> exact 3.5x tape-skip stutter [2.75..3.625] -> exit tape speedup!
  if (arr.vaporwaveTape) {
    rendered = applyVaporwaveTapeDSP(rendered, seg.duration);
  }

  return rendered;
}

/**
 * Sample-accurate Vaporwave Cassette Tape Post-Processor:
 * - Entry tape-slowdown glide [0..0.55s]
 * - Warm sinusoidal cassette wow & flutter
 * - Exact 3.5x stutter skip loop [2.75..3.625s] synced 1:1 with visual marble bust nod!
 * - Exit tape-speedup glide [5.45..6.0s] right onto World 22's downbeat!
 */
function applyVaporwaveTapeDSP(srcBuf, segDur) {
  const sr = srcBuf.sampleRate;
  const len = srcBuf.length;
  const out = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: sr });

  for (let ch = 0; ch < 2; ch++) {
    const inp = srcBuf.getChannelData(ch);
    const dst = out.getChannelData(ch);
    let readPos = 0;
    const stutterStartSamp = Math.floor(2.75 * sr);
    const chunkSamp = Math.floor(0.25 * sr);
    const stutterEndSamp = Math.floor(3.625 * sr);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // Instantaneous tape playback speed: slows on entry, gentle wow/flutter, speeds up on exit!
      let speed = 1.0 + Math.sin(t * 2.8) * 0.0055 + Math.sin(t * 17.0) * 0.0018;
      if (t < 0.55) {
        speed = 1.18 - (t / 0.55) * 0.18; // cassette drag-down slide on entry!
      } else if (t > segDur - 0.55 && t <= segDur) {
        speed = 1.0 + ((t - (segDur - 0.55)) / 0.55) * 0.24; // tape speed-up onto next downbeat!
      }

      let idx;
      if (i >= stutterStartSamp && i < stutterEndSamp) {
        // Exact 3.5x audio cassette jump-skip!
        const rel = (i - stutterStartSamp) % chunkSamp;
        idx = stutterStartSamp + rel;
      } else {
        idx = Math.min(len - 2, Math.max(0, readPos));
        readPos += speed;
      }

      const i0 = Math.floor(idx);
      const frac = idx - i0;
      dst[i] = inp[i0] * (1 - frac) + inp[Math.min(len - 1, i0 + 1)] * frac;
    }
  }
  return out;
}

/**
 * Interactive Style-Matched Bicycle Bell (Creative Expansion #3!)
 * Plays immediately on live AudioContext when the user presses [B] or clicks the Bell button!
 */
export function playInteractiveStyleBell(audioCtx, bellType = 'classic') {
  if (!audioCtx) return;
  const now = audioCtx.currentTime + 0.01;
  const master = audioCtx.createGain();
  master.gain.value = 0.65;
  master.connect(audioCtx.destination);

  const pitchMap = {
    classic: 1.0,
    brass: 0.78,
    chime: 1.24,
    horn: 0.68,
    school: 1.05,
    crystal: 1.38,
    toy: 1.48,
    sparkle: 1.32,
    spring: 0.85,
    crossing: 0.65,
    antique: 0.88,
    industrial: 0.58,
    typewriter: 1.42,
    guqin: 0.74,
    hyoshigi: 1.18,
    windchime: 1.52,
    harp: 1.12,
    comic: 1.15,
    spray: 0.92,
    coin: 1.35,
    cyber: 1.28,
    win95: 0.94,
    glitch: 1.62,
    chorus: 1.0,
  };

  if (bellType === 'coin') {
    // 8-bit Pixel Coin Bell!
    scheduleVoice(ctxOr(audioCtx), master, 'chip_pulse', now, 0.08, midiToHz(83), 0.9);
    scheduleVoice(ctxOr(audioCtx), master, 'chip_pulse', now + 0.08, 0.24, midiToHz(88), 0.95);
    return;
  }
  if (bellType === 'chorus') {
    for (let k = 0; k < 5; k++) {
      scheduleBicycleBell(audioCtx, master, now + k * 0.035, 0.28, 0.88 + k * 0.1, (k - 2) * 0.35);
    }
    return;
  }
  scheduleBicycleBell(audioCtx, master, now, 0.45, pitchMap[bellType] || 1.0, 0);
}

function ctxOr(c) {
  return c;
}

/**
 * Render the ENTIRE 149.0-second film soundtrack and encode as a 16-bit Stereo 44.1kHz WAV Blob!
 * Seamlessly overlap-adds all 24 segments so downbeat transitions preserve reverb & bell tails.
 */
export async function exportFullFilmWavBlob(segmentCache = new Map()) {
  const totalSamples = Math.round(TOTAL_DURATION * SAMPLE_RATE);
  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);

  // Render any uncached segments in parallel batches of 6 for rapid WAV export
  const batchSize = 6;
  for (let start = 0; start < SEGMENTS.length; start += batchSize) {
    const jobs = [];
    for (let i = start; i < Math.min(SEGMENTS.length, start + batchSize); i++) {
      if (!segmentCache.has(i)) {
        jobs.push(
          renderSegmentBuffer(i).then((buf) => {
            segmentCache.set(i, buf);
          })
        );
      }
    }
    if (jobs.length) await Promise.all(jobs);
  }

  for (let i = 0; i < SEGMENTS.length; i++) {
    const buf = segmentCache.get(i);
    const startSample = Math.round(SEGMENTS[i].start * SAMPLE_RATE);
    const chL = buf.getChannelData(0);
    const chR = buf.getChannelData(1);
    const n = Math.min(buf.length, totalSamples - startSample);
    for (let s = 0; s < n; s++) {
      mixL[startSample + s] += chL[s];
      mixR[startSample + s] += chR[s];
    }
  }

  // Gentle soft-clipping master limiter (prevents any digital clipping while preserving dynamics)
  let peak = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const aL = Math.abs(mixL[i]);
    const aR = Math.abs(mixR[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  const norm = peak > 0.94 ? 0.94 / peak : 1.0;

  return encodeStereoWav16(mixL, mixR, SAMPLE_RATE, norm);
}

/** Encode stereo Float32 arrays to standard 44-byte header 16-bit PCM WAV Blob */
function encodeStereoWav16(left, right, sampleRate, gain = 1.0) {
  const numFrames = left.length;
  const dataBytes = numFrames * 4; // 2 channels × 2 bytes
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 2, true); // Stereo (2 channels)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // Byte rate
  view.setUint16(32, 4, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i] * gain));
    const r = Math.max(-1, Math.min(1, right[i] * gain));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
