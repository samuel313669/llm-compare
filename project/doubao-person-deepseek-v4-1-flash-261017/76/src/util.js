export const TAU = Math.PI * 2;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const fract = (x) => x - Math.floor(x);
export const sgn = (x) => (x < 0 ? -1 : 1);

export function smoothstep(a, b, x) {
  if (a === b) return x >= b ? 1 : 0;
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function smootherstep(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeInOutCubic(t) {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
  t = clamp(t);
  return 1 - Math.pow(1 - t, 3);
}

export function easeOutExpo(t) {
  t = clamp(t);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function quantizeBitLevel(bits) {
  if (bits > 6) return 8;
  if (bits > 3) return 4;
  if (bits > 1.5) return 2;
  return 1;
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatSigned(v, digits = 3) {
  return (v >= 0 ? "+" : "") + v.toFixed(digits);
}