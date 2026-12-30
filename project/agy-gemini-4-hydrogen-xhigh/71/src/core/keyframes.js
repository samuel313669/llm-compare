/**
 * Property keyframe evaluator:
 * - Linear, Bezier (separate In/Out influence & speed, Easy Ease F9), Hold
 * - Spatial cubic Bezier motion paths with arc-length parameterization (constant speed under linear time)
 * - Analytical temporal & spatial speed derivative for Curve Editor
 * - Shape contour morphing hook
 */

import { clamp, lerp, lerpVec } from './math.js';

export function makeProp(value, extra = {}) {
  return {
    value: structuredClone(value),
    animated: false,
    keyframes: [],
    expression: { enabled: false, code: '', error: null },
    ...extra,
  };
}

export function sortKeyframes(prop) {
  if (!prop || !Array.isArray(prop.keyframes)) return;
  prop.keyframes.sort((a, b) => a.time - b.time);
}

/**
 * Evaluates 1D cubic Bezier P(s) with P0=0, P3=1, P1=c1, P2=c2.
 */
function cubic1D(s, c1, c2) {
  const u = 1 - s;
  return 3 * u * u * s * c1 + 3 * u * s * s * c2 + s * s * s;
}

function cubic1DDeriv(s, c1, c2) {
  const u = 1 - s;
  return 3 * u * u * c1 + 6 * u * s * (c2 - c1) + 3 * s * s * (1 - c2);
}

/**
 * Solves cubic Bezier X(s) = xTarget for s in [0, 1] and returns { y, dydx }.
 */
export function solveCubicBezierSegment(xTarget, x1, y1, x2, y2) {
  const x = clamp(xTarget, 0, 1);
  if (x <= 0) {
    const dx = 3 * x1;
    return { y: 0, dydx: dx > 1e-6 ? (3 * y1) / dx : 0 };
  }
  if (x >= 1) {
    const dx = 3 * (1 - x2);
    return { y: 1, dydx: dx > 1e-6 ? (3 * (1 - y2)) / dx : 0 };
  }

  let lo = 0, hi = 1, s = x;
  for (let i = 0; i < 8; i++) {
    const err = cubic1D(s, x1, x2) - x;
    if (Math.abs(err) < 1e-6) break;
    if (err < 0) lo = s;
    else hi = s;
    const d = cubic1DDeriv(s, x1, x2);
    if (Math.abs(d) > 1e-5) {
      const next = s - err / d;
      s = (next > lo && next < hi) ? next : 0.5 * (lo + hi);
    } else {
      s = 0.5 * (lo + hi);
    }
  }
  const y = cubic1D(s, y1, y2);
  const dx = cubic1DDeriv(s, x1, x2);
  const dy = cubic1DDeriv(s, y1, y2);
  const dydx = Math.abs(dx) > 1e-5 ? dy / dx : (dy >= 0 ? 10 : -10);
  return { y, dydx };
}

export function getSegmentBezierControls(k0, k1) {
  const outType = k0.interpOut || 'linear';
  const inType = k1.interpIn || 'linear';
  if (outType === 'hold') return { mode: 'hold' };
  if (outType === 'linear' && inType === 'linear') return { mode: 'linear', x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };

  const infOut = outType === 'linear' ? 0.05 : clamp(k0.outEase?.influence ?? 0.333, 0.01, 0.98);
  const spdOut = outType === 'linear' ? 1.0 : (k0.outEase?.speed ?? 0.0);

  const infIn = inType === 'linear' ? 0.05 : clamp(k1.inEase?.influence ?? 0.333, 0.01, 0.98);
  const spdIn = inType === 'linear' ? 1.0 : (k1.inEase?.speed ?? 0.0);

  const x1 = infOut;
  const y1 = x1 * spdOut;
  const x2 = 1.0 - infIn;
  const y2 = 1.0 - (1.0 - x2) * spdIn;
  return { mode: 'bezier', x1, y1, x2, y2 };
}

// --- Spatial Cubic Bezier Arc-Length Parameterization ---

const ARC_SAMPLES = 64;

function evalSpatialCubic3D(p0, p1, p2, p3, s) {
  const u = 1 - s;
  const b0 = u * u * u;
  const b1 = 3 * u * u * s;
  const b2 = 3 * u * s * s;
  const b3 = s * s * s;
  return [
    b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
    b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
    b0 * (p0[2] || 0) + b1 * (p1[2] || 0) + b2 * (p2[2] || 0) + b3 * (p3[2] || 0),
  ];
}

export function buildSpatialSegmentLUT(k0, k1) {
  const p0 = [k0.value[0] || 0, k0.value[1] || 0, k0.value[2] || 0];
  const p3 = [k1.value[0] || 0, k1.value[1] || 0, k1.value[2] || 0];
  const so = k0.spatialOut || [0, 0, 0];
  const si = k1.spatialIn || [0, 0, 0];
  const p1 = [p0[0] + (so[0] || 0), p0[1] + (so[1] || 0), p0[2] + (so[2] || 0)];
  const p2 = [p3[0] + (si[0] || 0), p3[1] + (si[1] || 0), p3[2] + (si[2] || 0)];

  const isStraight =
    Math.hypot(so[0] || 0, so[1] || 0, so[2] || 0) < 1e-4 &&
    Math.hypot(si[0] || 0, si[1] || 0, si[2] || 0) < 1e-4;

  if (isStraight) {
    const totalLen = Math.hypot(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]);
    return { isStraight: true, p0, p1, p2, p3, totalLen, cumLen: null };
  }

  const cumLen = new Float64Array(ARC_SAMPLES + 1);
  let prev = p0;
  let acc = 0;
  for (let i = 1; i <= ARC_SAMPLES; i++) {
    const cur = evalSpatialCubic3D(p0, p1, p2, p3, i / ARC_SAMPLES);
    acc += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    cumLen[i] = acc;
    prev = cur;
  }
  return { isStraight: false, p0, p1, p2, p3, totalLen: acc, cumLen };
}

export function evalSpatialLUT(lut, u) {
  if (lut.isStraight || lut.totalLen < 1e-6) {
    return [
      lerp(lut.p0[0], lut.p3[0], u),
      lerp(lut.p0[1], lut.p3[1], u),
      lerp(lut.p0[2], lut.p3[2], u),
    ];
  }
  if (u <= 0) {
    // Extrapolate smoothly if temporal curve overshoots < 0
    const s = u;
    return evalSpatialCubic3D(lut.p0, lut.p1, lut.p2, lut.p3, s);
  }
  if (u >= 1) {
    return evalSpatialCubic3D(lut.p0, lut.p1, lut.p2, lut.p3, u);
  }
  const targetLen = u * lut.totalLen;
  const cum = lut.cumLen;
  let lo = 0, hi = ARC_SAMPLES;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= targetLen) lo = mid;
    else hi = mid;
  }
  const segLen = cum[hi] - cum[lo];
  const frac = segLen > 1e-8 ? (targetLen - cum[lo]) / segLen : 0;
  const s = (lo + frac) / ARC_SAMPLES;
  return evalSpatialCubic3D(lut.p0, lut.p1, lut.p2, lut.p3, s);
}

// Morph callback injected from geometry2d.js so keyframes stays cleanly decoupled
let shapeMorphFn = null;
export function registerShapeMorphFn(fn) {
  shapeMorphFn = fn;
}

/**
 * Evaluates raw keyframe curve value (without expression) at time `t`.
 * Returns { value, speed, segmentIndex, u }.
 */
export function evalKeyframedProperty(prop, t, options = {}) {
  if (!prop) return { value: 0, speed: 0 };
  const kfs = prop.keyframes;
  if (!prop.animated || !kfs || kfs.length === 0) {
    return { value: prop.value, speed: 0 };
  }
  if (kfs.length === 1 || t <= kfs[0].time) {
    return { value: kfs[0].value, speed: 0 };
  }
  const last = kfs[kfs.length - 1];
  if (t >= last.time) {
    return { value: last.value, speed: 0 };
  }

  // Binary search segment
  let lo = 0, hi = kfs.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (kfs[mid].time <= t) lo = mid;
    else hi = mid;
  }
  const k0 = kfs[lo];
  const k1 = kfs[hi];
  const dt = k1.time - k0.time;
  if (dt <= 1e-7) return { value: k1.value, speed: 0 };

  const xNorm = (t - k0.time) / dt;
  const ctrl = getSegmentBezierControls(k0, k1);

  if (ctrl.mode === 'hold') {
    return { value: k0.value, speed: 0, segmentIndex: lo, u: 0 };
  }

  let u = xNorm;
  let dudt = 1 / dt;
  if (ctrl.mode === 'bezier') {
    const sol = solveCubicBezierSegment(xNorm, ctrl.x1, ctrl.y1, ctrl.x2, ctrl.y2);
    u = sol.y;
    dudt = sol.dydx / dt;
  }

  // Shape path morphing
  if (options.isShapePath && shapeMorphFn && k0.value?.contours && k1.value?.contours) {
    const morphed = shapeMorphFn(k0.value, k1.value, clamp(u, 0, 1));
    return { value: morphed, speed: Math.abs(dudt), segmentIndex: lo, u };
  }

  // Spatial position interpolation with arc-length parameterization
  if (options.isSpatial && Array.isArray(k0.value)) {
    const lut = buildSpatialSegmentLUT(k0, k1);
    const pos = evalSpatialLUT(lut, u);
    const speed = lut.totalLen * Math.abs(dudt);
    return { value: pos, speed, segmentIndex: lo, u };
  }

  // Standard scalar / vector / color interpolation
  const val = lerpVec(k0.value, k1.value, u);
  let speed = 0;
  if (typeof k0.value === 'number') {
    speed = Math.abs((k1.value - k0.value) * dudt);
  } else if (Array.isArray(k0.value)) {
    let dist2 = 0;
    for (let i = 0; i < k0.value.length; i++) {
      const d = (k1.value[i] || 0) - (k0.value[i] || 0);
      dist2 += d * d;
    }
    speed = Math.sqrt(dist2) * Math.abs(dudt);
  }
  return { value: val, speed, segmentIndex: lo, u };
}

/**
 * Inserts or updates a keyframe on `prop` at time `t`.
 */
export function setKeyframeAtTime(prop, t, value, template = {}) {
  sortKeyframes(prop);
  const eps = 1e-4;
  const existing = prop.keyframes.find((k) => Math.abs(k.time - t) < eps);
  if (existing) {
    existing.value = structuredClone(value);
    return existing;
  }
  const kf = {
    id: `kf_${Math.random().toString(36).slice(2, 9)}`,
    time: Number(t.toFixed(4)),
    value: structuredClone(value),
    interpIn: template.interpIn || 'bezier',
    interpOut: template.interpOut || 'bezier',
    inEase: template.inEase ? { ...template.inEase } : { influence: 0.333, speed: 0 },
    outEase: template.outEase ? { ...template.outEase } : { influence: 0.333, speed: 0 },
    spatialIn: template.spatialIn ? [...template.spatialIn] : [0, 0, 0],
    spatialOut: template.spatialOut ? [...template.spatialOut] : [0, 0, 0],
    spatialBroken: Boolean(template.spatialBroken),
  };
  prop.keyframes.push(kf);
  sortKeyframes(prop);
  prop.animated = true;
  return kf;
}

export function applyEasyEase(kf, influence = 0.333) {
  kf.interpIn = 'bezier';
  kf.interpOut = 'bezier';
  kf.inEase = { influence, speed: 0 };
  kf.outEase = { influence, speed: 0 };
}
