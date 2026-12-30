import { createRng } from '../timeline.js';
import {
  midiToFreq, playTone, playPiano, playPluck, playNoise,
  playKick, playSnare, playHat, playWoodblock, playChainTick, playBikeBell,
} from './instruments.js';

const TWO_PI = Math.PI * 2;

// Precompute deterministic 1.0s noise table (44100 samples)
const NOISE_LEN = 44100;
const NOISE_TABLE = new Float32Array(NOISE_LEN);
{
  const rng = createRng(99991);
  for (let i = 0; i < NOISE_LEN; i++) {
    NOISE_TABLE[i] = rng() * 2 - 1;
  }
}

function addToneToMix(outL, outR, wetL, wetR, sampleRate, startOffsetSec, totalFrames, {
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
  pan = 0,
  wet = 0.18,
  detune = 0,
}) {
  if (dur <= 0 || gain <= 0 || freq <= 15) return;

  const relStart = time - startOffsetSec;
  const fullDur = dur + 0.03;
  const s0 = Math.max(0, Math.floor(relStart * sampleRate));
  const s1 = Math.min(totalFrames, Math.ceil((relStart + fullDur) * sampleRate));
  if (s1 <= s0) return;

  const detMul = detune ? Math.pow(2, detune / 1200) : 1;
  const f0 = freq * detMul;
  const f1 = (endFreq && endFreq !== freq ? Math.max(20, endFreq) : freq) * detMul;
  const logRatio = f1 !== f0 ? Math.log(f1 / f0) : 0;

  const atkSamples = Math.max(1, Math.min(attack, dur * 0.45) * sampleRate);
  const relStartSample = Math.max(atkSamples, (dur - Math.min(decay, dur * 0.6)) * sampleRate);
  const durSamples = Math.max(relStartSample + 1, fullDur * sampleRate);
  const fadeSamples = Math.max(1, durSamples - relStartSample);
  const invSr = 1 / sampleRate;

  const panL = 0.5 * (1 - Math.max(-1, Math.min(1, pan)));
  const panR = 0.5 * (1 + Math.max(-1, Math.min(1, pan)));

  // Fast 1-pole filter coefficient
  let lpAlpha = 0;
  if (filterFreq) {
    const rc = 1 / (TWO_PI * Math.min(sampleRate * 0.45, Math.max(30, filterFreq)));
    lpAlpha = invSr / (rc + invSr);
  }

  let phase = 0;
  let lp = 0;
  let lp2 = 0;

  // Compute initial phase if s0 > relStart * sampleRate (chunk boundary alignment)
  const localOrigin = relStart * sampleRate;
  if (s0 > localOrigin) {
    phase = ((s0 - localOrigin) * invSr * f0) % 1;
  }

  for (let i = s0; i < s1; i++) {
    const k = i - localOrigin;
    const tFrac = Math.min(1, k / (dur * sampleRate));
    const curFreq = logRatio !== 0 ? f0 * Math.exp(logRatio * tFrac) : f0;
    phase += curFreq * invSr;
    if (phase >= 1) phase -= Math.floor(phase);

    let wave;
    if (type === 'sine') {
      wave = Math.sin(phase * TWO_PI);
    } else if (type === 'triangle') {
      wave = 1 - 4 * Math.abs(phase - 0.5);
    } else if (type === 'sawtooth') {
      wave = 2 * phase - 1;
    } else {
      wave = phase < 0.5 ? 1 : -1;
    }

    if (lpAlpha > 0) {
      lp += lpAlpha * (wave - lp);
      if (filterType === 'highpass') {
        wave = wave - lp;
      } else if (filterType === 'bandpass') {
        lp2 += lpAlpha * 0.65 * (lp - lp2);
        wave = lp - lp2;
      } else {
        wave = lp;
      }
    }

    let env;
    if (k < atkSamples) {
      env = k / atkSamples;
    } else if (k < relStartSample) {
      const midP = (k - atkSamples) / Math.max(1, relStartSample - atkSamples);
      env = 1 - 0.22 * midP;
    } else {
      const tailP = Math.min(1, (k - relStartSample) / fadeSamples);
      env = 0.78 * Math.pow(1 - tailP, 2.2);
    }

    const v = wave * env * gain;
    const vl = v * panL;
    const vr = v * panR;
    outL[i] += vl;
    outR[i] += vr;
    if (wet > 0) {
      wetL[i] += vl * wet;
      wetR[i] += vr * wet;
    }
  }
}

function addNoiseToMix(outL, outR, wetL, wetR, sampleRate, startOffsetSec, totalFrames, {
  time,
  dur = 0.15,
  gain = 0.12,
  filterFreq = 2400,
  filterType = 'bandpass',
  attack = 0.004,
  pan = 0,
  wet = 0.1,
}) {
  if (dur <= 0 || gain <= 0) return;
  const relStart = time - startOffsetSec;
  const fullDur = dur + 0.025;
  const s0 = Math.max(0, Math.floor(relStart * sampleRate));
  const s1 = Math.min(totalFrames, Math.ceil((relStart + fullDur) * sampleRate));
  if (s1 <= s0) return;

  const atkSamples = Math.max(1, Math.min(attack, dur * 0.35) * sampleRate);
  const fullSamples = fullDur * sampleRate;
  const invSr = 1 / sampleRate;
  const rc = 1 / (TWO_PI * Math.min(sampleRate * 0.45, Math.max(40, filterFreq)));
  const alpha = invSr / (rc + invSr);

  const panL = 0.5 * (1 - Math.max(-1, Math.min(1, pan)));
  const panR = 0.5 * (1 + Math.max(-1, Math.min(1, pan)));
  const localOrigin = relStart * sampleRate;
  const noiseOffset = Math.floor(time * 7919) % NOISE_LEN;

  let lp = 0;
  let hp = 0;
  let prev = 0;

  for (let i = s0; i < s1; i++) {
    const k = i - localOrigin;
    const raw = NOISE_TABLE[(Math.floor(k) + noiseOffset) % NOISE_LEN];

    let sample;
    lp += alpha * (raw - lp);
    if (filterType === 'highpass') {
      hp = 0.92 * (hp + raw - prev);
      prev = raw;
      sample = hp;
    } else if (filterType === 'bandpass') {
      hp = 0.88 * (hp + lp - prev);
      prev = lp;
      sample = hp * 1.45;
    } else {
      sample = lp;
    }

    let env;
    if (k < atkSamples) {
      env = k / atkSamples;
    } else {
      const p = Math.min(1, (k - atkSamples) / Math.max(1, fullSamples - atkSamples));
      env = Math.pow(1 - p, 2.4);
    }

    const v = sample * env * gain;
    const vl = v * panL;
    const vr = v * panR;
    outL[i] += vl;
    outR[i] += vr;
    if (wet > 0) {
      wetL[i] += vl * wet;
      wetR[i] += vr * wet;
    }
  }
}

/**
 * Lightweight stereo Schroeder reverb (4 parallel damped combs + 2 allpass diffusers)
 */
function applyStereoReverb(outL, outR, wetL, wetR, sampleRate) {
  const n = outL.length;
  const scale = sampleRate / 44100;
  const combDelays = [1310, 1637, 1811, 1927].map((d) => Math.max(32, Math.round(d * scale)));
  const combDelayR = [1361, 1693, 1867, 1987].map((d) => Math.max(32, Math.round(d * scale)));
  const apDelays = [221, 77].map((d) => Math.max(16, Math.round(d * scale)));

  const combsL = combDelays.map((d) => ({ buf: new Float32Array(d), idx: 0, lp: 0, d }));
  const combsR = combDelayR.map((d) => ({ buf: new Float32Array(d), idx: 0, lp: 0, d }));
  const apL = apDelays.map((d) => ({ buf: new Float32Array(d), idx: 0, d }));
  const apR = apDelays.map((d) => ({ buf: new Float32Array(d), idx: 0, d }));

  const fb = 0.78;
  const damp = 0.35;
  const wetLevel = 0.32;

  for (let i = 0; i < n; i++) {
    const inL = wetL[i];
    const inR = wetR[i];
    let accL = 0;
    let accR = 0;

    for (let c = 0; c < 4; c++) {
      const cL = combsL[c];
      const yL = cL.buf[cL.idx];
      cL.lp = yL * (1 - damp) + cL.lp * damp;
      cL.buf[cL.idx] = inL + cL.lp * fb;
      cL.idx = (cL.idx + 1) % cL.d;
      accL += yL;

      const cR = combsR[c];
      const yR = cR.buf[cR.idx];
      cR.lp = yR * (1 - damp) + cR.lp * damp;
      cR.buf[cR.idx] = inR + cR.lp * fb;
      cR.idx = (cR.idx + 1) % cR.d;
      accR += yR;
    }

    let rL = accL * 0.25;
    let rR = accR * 0.25;
    for (let a = 0; a < 2; a++) {
      const aL = apL[a];
      const bL = aL.buf[aL.idx];
      const oL = -rL + bL;
      aL.buf[aL.idx] = rL + bL * 0.5;
      aL.idx = (aL.idx + 1) % aL.d;
      rL = oL;

      const aR = apR[a];
      const bR = aR.buf[aR.idx];
      const oR = -rR + bR;
      aR.buf[aR.idx] = rR + bR * 0.5;
      aR.idx = (aR.idx + 1) % aR.d;
      rR = oR;
    }

    // Soft-knee saturation limiter preventing any clipping
    const mixedL = (outL[i] + rL * wetLevel) * 0.9;
    const mixedR = (outR[i] + rR * wetLevel) * 0.9;
    outL[i] = Math.abs(mixedL) > 0.78 ? Math.tanh(mixedL) : mixedL;
    outR[i] = Math.abs(mixedR) > 0.78 ? Math.tanh(mixedR) : mixedR;
  }
}

function dispatchEventToDsp(outL, outR, wetL, wetR, sampleRate, startOffsetSec, totalFrames, ev) {
  const p = ev.params;
  const time = ev.time;
  const tone = (opts) => addToneToMix(outL, outR, wetL, wetR, sampleRate, startOffsetSec, totalFrames, { ...opts, time });
  const noise = (opts) => addNoiseToMix(outL, outR, wetL, wetR, sampleRate, startOffsetSec, totalFrames, { ...opts, time });

  if (ev.fn === playTone) {
    tone(p);
  } else if (ev.fn === playPiano) {
    const dur = p.dur ?? 0.5;
    const gain = p.gain ?? 0.2;
    const felt = Boolean(p.felt);
    const pan = p.pan ?? 0;
    const wet = p.wet ?? 0.26;
    const f = midiToFreq(p.midi ?? 62);
    tone({ dur, freq: f, type: 'triangle', gain, attack: felt ? 0.025 : 0.008, decay: dur * 0.75, filterFreq: felt ? 1400 : 3800, pan, wet });
    tone({ dur: dur * 0.65, freq: f * 2, type: 'sine', gain: gain * (felt ? 0.22 : 0.38), attack: 0.006, decay: dur * 0.5, pan, wet: wet * 0.5 });
  } else if (ev.fn === playPluck) {
    const dur = p.dur ?? 0.45;
    const gain = p.gain ?? 0.2;
    const style = p.style ?? 'harp';
    const pan = p.pan ?? 0;
    const f = midiToFreq(p.midi ?? 62);
    const ef = p.endMidi ? midiToFreq(p.endMidi) : null;
    if (style === 'shamisen') {
      tone({ dur: Math.min(0.28, dur), freq: f, type: 'sawtooth', gain: gain * 0.85, attack: 0.003, decay: 0.18, filterFreq: 2600, pan, wet: 0.14 });
      tone({ dur: 0.05, freq: 1800, endFreq: 500, type: 'triangle', gain: gain * 0.35, attack: 0.002, decay: 0.04, pan, wet: 0 });
    } else if (style === 'guqin') {
      tone({ dur: dur * 1.4, freq: f, endFreq: ef, type: 'triangle', gain, attack: 0.015, decay: dur * 1.1, filterFreq: 1650, pan, wet: 0.42 });
      tone({ dur: dur * 0.9, freq: f * 2, endFreq: ef ? ef * 2 : null, type: 'sine', gain: gain * 0.35, attack: 0.01, decay: dur * 0.6, pan, wet: 0.4 });
    } else {
      tone({ dur, freq: f, type: 'triangle', gain, attack: 0.004, decay: dur * 0.85, filterFreq: 2800, pan, wet: 0.3 });
    }
  } else if (ev.fn === playNoise) {
    noise(p);
  } else if (ev.fn === playKick) {
    const dur = p.dur ?? 0.22;
    tone({ dur, freq: p.pitch ?? 135, endFreq: p.endPitch ?? 46, type: 'sine', gain: p.gain ?? 0.42, attack: 0.003, decay: dur * 0.9, wet: 0.04 });
  } else if (ev.fn === playSnare) {
    const gain = p.gain ?? 0.22;
    tone({ dur: 0.11, freq: 195, endFreq: 110, type: 'triangle', gain: gain * 0.8, attack: 0.002, decay: 0.09, wet: 0.08 });
    noise({ dur: 0.14, gain: gain * 0.9, filterFreq: p.bright ?? 2400, filterType: 'highpass', wet: 0.14 });
  } else if (ev.fn === playHat) {
    noise({ dur: p.dur ?? 0.045, gain: p.gain ?? 0.08, filterFreq: 7500, filterType: 'highpass', pan: p.pan ?? 0.15, wet: 0.05 });
  } else if (ev.fn === playWoodblock) {
    const freq = p.freq ?? 860;
    tone({ dur: 0.08, freq, endFreq: freq * 0.94, type: 'sine', gain: p.gain ?? 0.22, attack: 0.002, decay: 0.06, wet: 0.12 });
  } else if (ev.fn === playChainTick) {
    noise({ dur: 0.025, gain: p.gain ?? 0.055, filterFreq: 4800, filterType: 'bandpass', pan: -0.1, wet: 0.04 });
  } else if (ev.fn === playBikeBell) {
    const baseFreq = p.baseFreq ?? 1980;
    const gain = p.gain ?? 0.18;
    const pan = p.pan ?? 0;
    const dur = p.dur ?? 0.72;
    tone({ dur, freq: baseFreq, type: 'sine', gain, attack: 0.002, decay: dur * 0.9, pan, wet: 0.3 });
    tone({ dur: dur * 0.7, freq: baseFreq * 2.02, type: 'sine', gain: gain * 0.55, attack: 0.002, decay: dur * 0.65, pan, wet: 0.25 });
    tone({ dur: dur * 0.35, freq: baseFreq * 3.17, type: 'sine', gain: gain * 0.25, attack: 0.002, decay: dur * 0.3, pan, wet: 0.2 });
  }
}

/**
 * Pure-JS Stereo DSP Renderer: renders the full 149s score into stereo Float32Arrays in ~1 second!
 */
export function renderScoreToStereoPcm(events, startSec = 0, durationSec = 149, sampleRate = 44100) {
  const totalFrames = Math.round(durationSec * sampleRate);
  const outL = new Float32Array(totalFrames);
  const outR = new Float32Array(totalFrames);
  const wetL = new Float32Array(totalFrames);
  const wetR = new Float32Array(totalFrames);

  const endSec = startSec + durationSec;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.time >= endSec) break;
    const maxDur = (ev.params.dur ?? 0.5) * 1.5 + 0.1;
    if (ev.time + maxDur < startSec) continue;
    dispatchEventToDsp(outL, outR, wetL, wetR, sampleRate, startSec, totalFrames, ev);
  }

  applyStereoReverb(outL, outR, wetL, wetR, sampleRate);
  return { left: outL, right: outR, sampleRate, length: totalFrames };
}

export function encodeStereoPcmToWavBlob({ left, right, sampleRate, length }) {
  const dataBytes = length * 4;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
