export function makeNoise2D(seed) {
  const N = 128;
  const grid = new Float32Array(N * N);
  let s = (seed * 9301 + 49297) >>> 0;
  for (let i = 0; i < N * N; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    grid[i] = (s & 0xffff) / 65536;
  }
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % N) + N) % N;
    const x1 = (x0 + 1) % N;
    const y0 = ((yi % N) + N) % N;
    const y1 = (y0 + 1) % N;
    const a = grid[y0 * N + x0];
    const b = grid[y0 * N + x1];
    const c = grid[y1 * N + x0];
    const d = grid[y1 * N + x1];
    return a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v;
  };
}

export function fbm(nFn, x, y, oct = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < oct; i++) {
    val += amp * nFn(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function fineClamp(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function fineClamp255(x) {
  return x < 0 ? 0 : x > 255 ? 255 : Math.round(x);
}