import { IN, SIZE, clamp } from './nn-core.mjs';

export { SIZE };

export const TARGET_BOX = 12;

export function grayFromCanvas(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) {
    g[i] = (0.2126 * img[p] + 0.7152 * img[p + 1] + 0.0722 * img[p + 2]) / 255;
  }
  return g;
}

export function bboxOf(g, w, h, thr = 0.1) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y * w + x] > thr) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { minX, minY, maxX, maxY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

export function sampleBilinear(g, w, h, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const tx = x - x0;
  const ty = y - y0;
  const v = (xx, yy) => {
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) return 0;
    return g[yy * w + xx];
  };
  const a = v(x0, y0);
  const b = v(x1, y0);
  const c = v(x0, y1);
  const d = v(x1, y1);
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

export function preprocessGray(g, w, h) {
  const box = bboxOf(g, w, h, 0.1);
  const out = new Float32Array(IN);
  if (!box) return { x: out, mass: 0, empty: true };

  const scale = TARGET_BOX / Math.max(box.bw, box.bh);
  const dw = Math.max(1, box.bw * scale);
  const dh = Math.max(1, box.bh * scale);
  const ox = (SIZE - dw) / 2;
  const oy = (SIZE - dh) / 2;
  const tmp = new Float32Array(IN);

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = (x + 0.5 - ox) / dw;
      const v = (y + 0.5 - oy) / dh;
      if (u < 0 || v < 0 || u > 1 || v > 1) continue;
      const sx = box.minX + u * (box.bw - 1e-6);
      const sy = box.minY + v * (box.bh - 1e-6);
      tmp[y * SIZE + x] = sampleBilinear(g, w, h, sx, sy);
    }
  }

  let mass = 0;
  let cx = 0;
  let cy = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const val = tmp[y * SIZE + x];
      mass += val;
      cx += x * val;
      cy += y * val;
    }
  }
  if (mass < 1e-4) return { x: out, mass: 0, empty: true };
  cx /= mass;
  cy /= mass;
  const shiftX = (SIZE - 1) / 2 - cx;
  const shiftY = (SIZE - 1) / 2 - cy;

  let mass2 = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const sx = x - shiftX;
      const sy = y - shiftY;
      const val = sampleBilinear(tmp, SIZE, SIZE, sx, sy);
      out[y * SIZE + x] = clamp(val, 0, 1);
      mass2 += out[y * SIZE + x];
    }
  }
  return { x: out, mass: mass2, empty: false };
}

export function preprocessCanvas(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const g = grayFromCanvas(ctx, canvas.width, canvas.height);
  return preprocessGray(g, canvas.width, canvas.height);
}