// Small deterministic animation & math helpers.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (a === b ? (v >= b ? 1 : 0) : (v - a) / (b - a));
export const norm = (v, a, b) => clamp(invLerp(a, b, v));

export const easeInQuad = (t) => t * t;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeInCubic = (t) => t * t * t;
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const easeOutElastic = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};
export const smoothstep = (a, b, v) => {
  const t = norm(v, a, b);
  return t * t * (3 - 2 * t);
};

/** Ramp 0→1 over [a,b], stay 1, then optionally 1→0 over [c,d]. */
export const pulseWindow = (t, a, b, c = Infinity, d = Infinity) => {
  const up = norm(t, a, b);
  if (t <= b) return easeOutCubic(up);
  const down = norm(t, c, d);
  return 1 - easeInOutCubic(down);
};

/** Appear at a, disappear at b with soft edges. */
export const fade = (t, a, b, c, d) => {
  const tin = easeOutCubic(norm(t, a, b));
  const tout = 1 - easeInOutCubic(norm(t, c, d));
  return Math.min(tin, tout);
};

/** A decaying kick pulse on every whole beat (or every `period` beats). */
export const beatKick = (t, period = 0.5, decay = 8, phase = 0) => {
  const p = (((t - phase) % period) + period) % period;
  return Math.exp(-decay * p);
};

/** Deterministic PRNG (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
export function hash2(a, b) {
  return hash(a * 17.13 + b * 91.7 + 3.3);
}

/** Keyframe helper: sample an array of keys [{t,v}, ...] with cubic easing. */
export function key(t, keys) {
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t <= b.t) {
      const u = norm(t, a.t, b.t);
      const e = b.ease ? b.ease(u) : easeInOutCubic(u);
      if (Array.isArray(a.v)) return a.v.map((av, j) => lerp(av, b.v[j], e));
      return lerp(a.v, b.v, e);
    }
  }
  return keys[keys.length - 1].v;
}

/** Cyclic modulo that is safe for negative values. */
export const mod = (n, m) => ((n % m) + m) % m;

/** Convert a beat number to local seconds. */
export const B = (beats) => beats * 0.5;

/** Four-point bounce for typewriter prefixes. */
export function typed(str, t, start, cps = 16) {
  const chars = Array.from(str);
  const n = clamp(Math.floor((t - start) * cps), 0, chars.length);
  return chars.slice(0, n).join('');
}
export function typedLen(str, t, start, cps = 16) {
  return clamp(Math.floor((t - start) * cps), 0, Array.from(str).length);
}