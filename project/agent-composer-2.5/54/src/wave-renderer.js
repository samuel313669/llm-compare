/** ImageData Uint32 pixel shaders for WaveEngine.u1 */

export const SCHEME_DEEP = "deep";
export const SCHEME_PHASE = "phase";
export const SCHEME_NEON = "neon";

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function pack(abgr) {
  return (
    ((abgr >>> 0) & 0xff) |
    (((abgr >>> 8) & 0xff) << 8) |
    (((abgr >>> 16) & 0xff) << 16) |
    (255 << 24)
  );
}

/**
 * @param {WaveEngine} eng
 * @param {Uint32Array} outPixels width*height
 * @param {string} scheme
 * @param {{ scale?: number }} opts
 */
export function renderField(eng, outPixels, scheme, opts = {}) {
  const scale = opts.scale ?? 2.8;
  const { width, height } = eng;
  const u = eng.u1;
  const obs = eng.obstacles;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      if (obs[i]) {
        outPixels[i] = pack(0x0a0a0a);
        continue;
      }
      const v = u[i];
      if (scheme === SCHEME_DEEP) {
        const h = clamp01(0.5 + v * scale * 0.5);
        const xl = x > 0 ? u[i - 1] : v;
        const xr = x < width - 1 ? u[i + 1] : v;
        const yu = y > 0 ? u[i - width] : v;
        const yd = y < height - 1 ? u[i + width] : v;
        const nx = (xr - xl) * scale * 0.35;
        const ny = (yd - yu) * scale * 0.35;
        const spec = clamp01(0.35 + (nx * nx + ny * ny) * 2.2);
        const r = (20 + h * 35 + spec * 90) | 0;
        const g = (80 + h * 140 + spec * 70) | 0;
        const b = (140 + h * 100 + spec * 40) | 0;
        outPixels[i] = pack(b | (g << 8) | (r << 16));
      } else if (scheme === SCHEME_PHASE) {
        let t = v * scale * 0.85;
        if (t > 0.02) {
          const k = clamp01(t);
          outPixels[i] = pack(0xff | ((40 * (1 - k)) << 8) | ((40 + 215 * k) << 16));
        } else if (t < -0.02) {
          const k = clamp01(-t);
          outPixels[i] = pack((200 + 55 * k) | (50 << 8) | (20 << 16));
        } else {
          outPixels[i] = pack(0xff000000);
        }
      } else {
        const e = clamp01(Math.abs(v) * scale);
        const r = (e * 255) | 0;
        const g = (e * e * 220) | 0;
        const b = ((1 - e) * 200 + e * 80) | 0;
        outPixels[i] = pack(b | (g << 8) | (r << 16));
      }
    }
  }
}

/**
 * Accumulate intensity along vertical column (for double-slit screen).
 * @param {WaveEngine} eng
 * @param {Float32Array} accum length = height
 * @param {number} x grid column
 * @param {number} weight
 */
export function accumulateColumnIntensity(eng, accum, x, weight = 1) {
  const { height, width } = eng;
  const col = Math.max(1, Math.min(width - 2, x | 0));
  const u = eng.u1;
  for (let y = 0; y < height; y++) {
    const v = u[y * width + col];
    accum[y] += v * v * weight;
  }
}

/**
 * Draw intensity curve into strip pixels (width stripW x height).
 * @param {Float32Array} accum
 * @param {Uint32Array} stripPixels
 * @param {number} stripW
 * @param {number} height
 */
export function drawIntensityStrip(accum, stripPixels, stripW, height) {
  let max = 1e-6;
  for (let y = 0; y < height; y++) if (accum[y] > max) max = accum[y];
  for (let y = 0; y < height; y++) {
    const norm = Math.sqrt(accum[y] / max);
    const bar = (norm * (stripW - 6)) | 0;
    for (let x = 0; x < stripW; x++) {
      const i = y * stripW + x;
      if (x >= stripW - bar) {
        const t = (x - (stripW - bar)) / Math.max(1, bar);
        const r = (180 + 75 * t) | 0;
        const g = (220 - 80 * t) | 0;
        const b = (255 * (1 - t * 0.7)) | 0;
        stripPixels[i] = pack(b | (g << 8) | (r << 16));
      } else {
        stripPixels[i] = pack(0xff121820);
      }
    }
  }
}