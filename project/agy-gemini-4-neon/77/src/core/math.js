/**
 * Deterministic Math, PRNG, Easing & Zero-Slip Bicycle Kinematics
 *
 * Every function is 100% pure and deterministic with respect to time `t` / `u`,
 * guaranteeing identical frames when scrubbing or exporting at 3fps / 60fps.
 */

export const TAU = Math.PI * 2;

export function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return a === b ? 0 : clamp((v - a) / (b - a), 0, 1);
}

export function remap(v, inMin, inMax, outMin, outMax) {
  return lerp(outMin, outMax, invLerp(inMin, inMax, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = invLerp(edge0, edge1, x);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t) {
  const u = 1 - clamp(t);
  return 1 - u * u * u;
}

export function easeInCubic(t) {
  const u = clamp(t);
  return u * u * u;
}

export function easeInOutCubic(t) {
  const u = clamp(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutBack(t, s = 1.70158) {
  const u = clamp(t) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

export function easeOutElastic(t) {
  const u = clamp(t);
  if (u === 0 || u === 1) return u;
  return Math.pow(2, -10 * u) * Math.sin(((u * 10 - 0.75) * TAU) / 3) + 1;
}

export function easeOutBounce(t) {
  let x = clamp(t);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

/** Deterministic float in [0, 1) from integer or float seed */
export function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function hash2(x, y) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

/** Deterministic stepped time for choppy animation styles (Red-Black, Pixel, Glitch) */
export function steppedTime(u, fps) {
  return Math.floor(u * fps) / fps;
}

/**
 * Analytic Zero-Slip Bicycle Kinematics
 *
 * `keyframes` is an array of [time, rate] pairs defining a piecewise-linear
 * cadence rate r(τ) (where r = 1 means 1 pedal revolution per 2 beats = 1.0s).
 *
 * Returns exact closed-form:
 * - `s`: effective pedal revolutions ∫_0^u r(τ) dτ
 * - `rate`: instantaneous cadence r(u)
 * - `pedalRad`: 2π * s  (crank angle)
 * - `wheelRad(gear)`: 2π * s * gear
 * - `distance(wheelR, gear)`: exact rolling arc length 2π * wheelR * gear * s (ZERO SLIP!)
 */
export function evalRideProfile(u, keyframes) {
  const t = Math.max(0, u);
  let s = 0;
  let rate = keyframes[0][1];

  for (let i = 0; i < keyframes.length - 1; i++) {
    const [t0, r0] = keyframes[i];
    const [t1, r1] = keyframes[i + 1];
    if (t <= t0) {
      rate = r0;
      break;
    }
    if (t >= t1) {
      s += 0.5 * (r0 + r1) * (t1 - t0);
      rate = r1;
    } else {
      const frac = (t - t0) / (t1 - t0);
      const rt = r0 + (r1 - r0) * frac;
      s += 0.5 * (r0 + rt) * (t - t0);
      rate = rt;
      break;
    }
  }
  const last = keyframes[keyframes.length - 1];
  if (t > last[0]) {
    s += last[1] * (t - last[0]);
    rate = last[1];
  }

  return {
    s,
    rate,
    pedalRad: s * TAU,
    wheelRad(gear = 1.0) {
      return s * TAU * gear;
    },
    distance(wheelR, gear = 1.0) {
      return s * TAU * wheelR * gear;
    },
  };
}

/** Vaporwave tape-skip time warper: loops [start, start + len] count times */
export function applyTapeStutter(u, start = 2.5, chunk = 0.25, repeats = 3.5) {
  const totalStutter = chunk * repeats;
  if (u < start) return { uEff: u, stuttering: false, repIdx: 0 };
  if (u < start + totalStutter) {
    const rel = u - start;
    const repIdx = Math.floor(rel / chunk);
    return { uEff: start + (rel % chunk), stuttering: true, repIdx };
  }
  return { uEff: u - totalStutter + chunk, stuttering: false, repIdx: 0 };
}

/** SVG formatting helper to keep DOM strings ultra-clean and compact */
export function f(n) {
  return Math.round(n * 100) / 100;
}

/** Build a regular N-point star polygon string */
export function starPoints(cx, cy, rOuter, rInner, points = 5, rotDeg = -90) {
  const pts = [];
  const step = Math.PI / points;
  const start = (rotDeg * Math.PI) / 180;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = start + i * step;
    pts.push(`${f(cx + Math.cos(a) * r)},${f(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

/** Spoked bicycle wheel SVG helper synced strictly to wheelRad */
export function svgSpokes(cx, cy, r, wheelRad, count = 8, stroke = '#222', strokeWidth = 2, opacity = 1) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = wheelRad + (i * TAU) / count;
    const x2 = cx + Math.cos(a) * r;
    const y2 = cy + Math.sin(a) * r;
    out += `<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${opacity}"/>`;
  }
  return out;
}

/** Escape XML special characters for safe SVG text */
export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Typewriter substring helper deterministic with progress [0, 1] */
export function typeText(str, progress) {
  const chars = Array.from(str);
  const count = Math.floor(clamp(progress) * chars.length + 0.0001);
  return chars.slice(0, count).join('');
}
