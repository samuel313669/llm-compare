/** Deterministic 2D value noise used by the procedural timber mill. */

export function makeNoise2D(seed) {
  const N = 256;
  const grid = new Float32Array(N * N);
  let s = (Math.imul(seed | 0, 747796405) + 2891336453) >>> 0;
  for (let i = 0; i < N * N; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    grid[i] = (s >>> 8) / 16777216;
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const v = fade(yf);
    const x0 = ((xi % N) + N) % N;
    const x1 = (x0 + 1) % N;
    const y0 = ((yi % N) + N) % N;
    const y1 = (y0 + 1) % N;
    const a = grid[y0 * N + x0];
    const b = grid[y0 * N + x1];
    const c = grid[y1 * N + x0];
    const d = grid[y1 * N + x1];
    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return ab + (cd - ab) * v;
  };
}

export function fbm(nFn, x, y, oct = 5) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    val += amp * nFn(x * freq, y * freq);
    norm += amp;
    freq *= 2.07;
    amp *= 0.5;
  }
  return val / norm;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function clamp255(x) {
  return x < 0 ? 0 : x > 255 ? 255 : Math.round(x);
}

export function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
