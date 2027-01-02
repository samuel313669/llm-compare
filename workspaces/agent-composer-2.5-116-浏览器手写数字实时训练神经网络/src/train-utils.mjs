import { IN, mulberry32 } from './nn-core.mjs';

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

export function augmentSample(x, rng) {
  const src = x;
  const out = [{ x: src.slice(), y: 0 }];
  for (let k = 0; k < 5; k++) {
    const dx = ((rng() * 3) | 0) - 1;
    const dy = ((rng() * 3) | 0) - 1;
    const shifted = new Float32Array(IN);
    for (let y = 0; y < 16; y++) {
      for (let x0 = 0; x0 < 16; x0++) {
        const sx = x0 - dx;
        const sy = y - dy;
        shifted[y * 16 + x0] = sx >= 0 && sy >= 0 && sx < 16 && sy < 16 ? src[sy * 16 + sx] : 0;
      }
    }
    out.push({ x: shifted, y: 0 });
  }
  return out;
}

export function splitTrainValPerClass(all, valRatio, rng) {
  const classes = new Map();
  for (const s of all) {
    if (!classes.has(s.y)) classes.set(s.y, []);
    classes.get(s.y).push(s);
  }
  const train = [];
  const val = [];
  for (const cls of classes.values()) {
    shuffle(cls, rng);
    const nVal = Math.round(cls.length * valRatio);
    for (let i = 0; i < cls.length; i++) (i < nVal ? val : train).push(cls[i]);
  }
  shuffle(train, rng);
  shuffle(val, rng);
  return { train, val };
}

/** Node-testable blob patterns — one distinct 5×2 grid cell per digit class. */
export function syntheticDigitDataset(perClass = 40, seed = 42) {
  const rng = mulberry32(seed);
  const all = [];
  for (let d = 0; d < 10; d++) {
    const cx = 3 + (d % 5) * 2;
    const cy = 3 + Math.floor(d / 5) * 6;
    for (let k = 0; k < perClass; k++) {
      const x = new Float32Array(IN);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = cx + dx + Math.round((rng() - 0.5) * 1.4);
          const yy = cy + dy + Math.round((rng() - 0.5) * 1.4);
          if (xx >= 0 && xx < 16 && yy >= 0 && yy < 16) {
            x[yy * 16 + xx] = 0.82 + rng() * 0.18;
          }
        }
      }
      all.push({ x, y: d });
    }
  }
  return splitTrainValPerClass(all, 0.2, rng);
}

export function buildCustomDataset(customSamples) {
  const rng = mulberry32(99 + customSamples.reduce((s, a) => s + a.length, 0));
  const train = [];
  const val = [];
  for (let c = 0; c < 4; c++) {
    const samples = customSamples[c];
    samples.forEach((s, idx) => {
      const copies = augmentSample(s.x, rng);
      copies.forEach((item, j) => {
        const rec = { x: item.x, y: c };
        if (idx === samples.length - 1 && j === 0 && samples.length >= 4) val.push(rec);
        else train.push(rec);
      });
    });
  }
  return { train, val };
}