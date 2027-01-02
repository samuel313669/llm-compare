/**
 * @param {number} sampleRate
 * @param {number} durationSec
 */
export function createClapBuffer(sampleRate, durationSec = 0.35) {
  const n = Math.ceil(durationSec * sampleRate);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const burst = Math.exp(-t * 40) * (Math.random() * 2 - 1);
    const click = t < 0.002 ? 1 - t / 0.002 : 0;
    data[i] = (burst * 0.6 + click * 0.8) * Math.exp(-t * 8);
  }
  return { sampleRate, data, channels: 1 };
}

/**
 * @param {number} sampleRate
 */
export function createDrumsBuffer(sampleRate, bars = 2) {
  const bpm = 96;
  const beat = 60 / bpm;
  const durationSec = bars * 4 * beat;
  const n = Math.ceil(durationSec * sampleRate);
  const data = new Float32Array(n);

  const kick = (t) => {
    const env = Math.exp(-t * 28);
    return Math.sin(2 * Math.PI * 55 * t * Math.exp(-t * 6)) * env;
  };
  const snare = (t) => {
    const env = Math.exp(-t * 18);
    return ((Math.random() * 2 - 1) * env * 0.7 + Math.sin(2 * Math.PI * 180 * t) * env * 0.3);
  };
  const hat = (t) => (Math.random() * 2 - 1) * Math.exp(-t * 60) * (t < 0.04 ? 1 : 0);

  for (let i = 0; i < n; i++) {
    const time = i / sampleRate;
    const beatInBar = (time % (4 * beat)) / beat;
    const beatIdx = Math.floor(time / beat);
    let s = 0;
    if (beatIdx % 4 === 0 || beatIdx % 4 === 2) {
      const local = time - beatIdx * beat;
      if (local >= 0 && local < 0.2) s += kick(local) * 0.9;
    }
    if (beatIdx % 4 === 1 || beatIdx % 4 === 3) {
      const local = time - beatIdx * beat;
      if (local >= 0 && local < 0.15) s += snare(local) * 0.55;
    }
    const hatEvery = 0.5 * beat;
    const hatPhase = time % hatEvery;
    if (hatPhase < 0.03) s += hat(hatPhase) * 0.25;
    data[i] = Math.max(-1, Math.min(1, s));
  }
  return { sampleRate, data, channels: 1 };
}

/**
 * @param {number} sampleRate
 */
export function createPianoArpeggioBuffer(sampleRate, durationSec = 4.5) {
  const n = Math.ceil(durationSec * sampleRate);
  const data = new Float32Array(n);
  const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
  const noteDur = durationSec / notes.length;

  for (let i = 0; i < n; i++) {
    const time = i / sampleRate;
    const ni = Math.min(notes.length - 1, Math.floor(time / noteDur));
    const local = time - ni * noteDur;
    const freq = notes[ni];
    const env = Math.exp(-local * 2.2) * (1 - Math.exp(-local * 40));
    const partials =
      Math.sin(2 * Math.PI * freq * local) * 0.55 +
      Math.sin(2 * Math.PI * freq * 2 * local) * 0.2 +
      Math.sin(2 * Math.PI * freq * 3 * local) * 0.08;
    data[i] = partials * env * 0.5;
  }
  return { sampleRate, data, channels: 1 };
}

/**
 * Build stereo IR buffer for ConvolverNode (slight L/R decorrelation).
 * @param {Float32Array} ir
 * @param {number} sampleRate
 */
export function irToStereoAudioBuffer(ir, sampleRate, AudioBufferCtor) {
  const len = ir.length;
  const buffer = new AudioBufferCtor({ length: len, sampleRate, numberOfChannels: 2 });
  const l = buffer.getChannelData(0);
  const r = buffer.getChannelData(1);
  for (let i = 0; i < len; i++) {
    l[i] = ir[i];
    const j = Math.min(len - 1, i + 3);
    r[i] = ir[i] * 0.92 + ir[j] * 0.08;
  }
  return buffer;
}

/**
 * @param {{ sampleRate: number, data: Float32Array, channels: number }} src
 * @param {typeof AudioBuffer} AudioBufferCtor
 */
export function monoToAudioBuffer(src, AudioBufferCtor) {
  const buffer = new AudioBufferCtor({
    length: src.data.length,
    sampleRate: src.sampleRate,
    numberOfChannels: 1,
  });
  buffer.getChannelData(0).set(src.data);
  return buffer;
}

export const SOURCES = [
  { id: 'clap', label: '清脆拍手 (Clap)' },
  { id: 'drums', label: '干净木鼓 (Dry Drums)' },
  { id: 'piano', label: '温柔钢琴 (Piano Arpeggio)' },
];

/**
 * @param {string} id
 * @param {number} sampleRate
 */
export function synthesizeSource(id, sampleRate) {
  if (id === 'drums') return createDrumsBuffer(sampleRate);
  if (id === 'piano') return createPianoArpeggioBuffer(sampleRate);
  return createClapBuffer(sampleRate);
}