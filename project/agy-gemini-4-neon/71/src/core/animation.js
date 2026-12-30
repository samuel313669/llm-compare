// Keyframe animation evaluator:
// - Linear, Hold, Cubic Bezier temporal interpolation (separate out/in ease influence & speed)
// - Spatial Cubic Bezier motion path for 2D/3D positions with arc-length uniform parameterization
//   so linear temporal easing yields constant speed along curved motion paths!
// - True scalar / spatial arc-length speed calculation for the Speed Graph
// - Keyframe sorting, insertion, updating, Easy Ease (F9), time stretching

import { clamp, lerp } from './math.js';

export function cloneVal(v) {
  if (Array.isArray(v)) return v.map(cloneVal);
  if (v && typeof v === 'object') return JSON.parse(JSON.stringify(v));
  return v;
}

export function isVecVal(v) {
  return Array.isArray(v) && typeof v[0] === 'number';
}

export function makeProp(value, opts = {}) {
  return {
    value: cloneVal(value),
    animated: !!opts.animated,
    keyframes: opts.keyframes ? opts.keyframes.map(normalizeKeyframe) : [],
    expression: opts.expression || '',
    spatial: !!opts.spatial,
    min: opts.min,
    max: opts.max,
    step: opts.step,
    label: opts.label || '',
    unit: opts.unit || '',
  };
}

export function normalizeKeyframe(kf) {
  return {
    id: kf.id || ('kf_' + Math.random().toString(36).slice(2, 9)),
    t: Number(kf.t) || 0,
    value: cloneVal(kf.value),
    // Temporal interpolation for segment leaving this keyframe (outType) and entering this keyframe (inType)
    // Types: 'linear' | 'bezier' | 'hold'
    inType: kf.inType || kf.interp || 'linear',
    outType: kf.outType || kf.interp || 'linear',
    // Normalized cubic bezier handles in [0..1] time, relative value/easing space
    // outEase: { influence: 0..1 (x), speed: slope factor (y = influence * speed) }
    // Default easy-ease: influence=0.38, y=0 (zero velocity at keyframe)
    inEase: kf.inEase ? { x: clamp(kf.inEase.x ?? 0.38, 0.01, 0.99), y: kf.inEase.y ?? 0 } : { x: 0.33, y: 0.33 },
    outEase: kf.outEase ? { x: clamp(kf.outEase.x ?? 0.38, 0.01, 0.99), y: kf.outEase.y ?? 0 } : { x: 0.33, y: 0.33 },
    // Spatial tangents (relative offsets from keyframe value, for 2D/3D positions)
    inTangent: kf.inTangent ? cloneVal(kf.inTangent) : null,
    outTangent: kf.outTangent ? cloneVal(kf.outTangent) : null,
    spatialMode: kf.spatialMode || 'linear', // 'linear' | 'bezier' | 'corner'
  };
}

export function sortKeyframes(prop) {
  if (!prop.keyframes) prop.keyframes = [];
  prop.keyframes.sort((a, b) => a.t - b.t);
}

// Cubic Bezier curve helper for temporal easing: P0=(0,0), P1=(x1,y1), P2=(x2,y2), P3=(1,1)
function cubicVal(a, b, c, t) {
  const mt = 1 - t;
  return 3 * mt * mt * t * a + 3 * mt * t * t * b + t * t * t * c;
}

function cubicDeriv(a, b, c, t) {
  const mt = 1 - t;
  return 3 * mt * mt * a + 6 * mt * t * (b - a) + 3 * t * t * (c - b);
}

export function solveCubicBezierEasing(u, x1, y1, x2, y2) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  // Solve B_x(s) = u via Newton-Raphson + bisection fallback
  let s = u;
  for (let i = 0; i < 8; i++) {
    const x = cubicVal(x1, x2, 1, s) - u;
    if (Math.abs(x) < 1e-6) break;
    const dx = cubicDeriv(x1, x2, 1, s);
    if (Math.abs(dx) < 1e-6) break;
    s = clamp(s - x / dx, 0, 1);
  }
  // Bisection guard if Newton overshot
  let lo = 0, hi = 1;
  if (Math.abs(cubicVal(x1, x2, 1, s) - u) > 1e-4) {
    s = 0.5;
    for (let i = 0; i < 16; i++) {
      const x = cubicVal(x1, x2, 1, s);
      if (x < u) lo = s; else hi = s;
      s = (lo + hi) * 0.5;
    }
  }
  return cubicVal(y1, y2, 1, s);
}

export function temporalSegmentControls(k0, k1) {
  // Out handle leaves k0: (x1, y1)
  const x1 = k0.outType === 'bezier' ? clamp(k0.outEase?.x ?? 0.38, 0.01, 0.99) : 0.3333;
  const y1 = k0.outType === 'bezier' ? (k0.outEase?.y ?? 0) : 0.3333;
  // In handle enters k1: stored as offset back from (1,1)
  const ix = k1.inType === 'bezier' ? clamp(k1.inEase?.x ?? 0.38, 0.01, 0.99) : 0.3333;
  const iy = k1.inType === 'bezier' ? (k1.inEase?.y ?? 0) : 0.3333;
  return { x1, y1, x2: 1 - ix, y2: 1 - iy };
}

export function evalTemporalProgress(k0, k1, t) {
  if (k0.outType === 'hold') return 0;
  const dt = k1.t - k0.t;
  if (dt <= 1e-8) return 1;
  const u = clamp((t - k0.t) / dt, 0, 1);
  if (k0.outType === 'linear' && k1.inType === 'linear') return u;
  const { x1, y1, x2, y2 } = temporalSegmentControls(k0, k1);
  return solveCubicBezierEasing(u, x1, y1, x2, y2);
}

// Spatial cubic bezier point & arc-length lookup table
export function hasSpatialCurve(k0, k1) {
  const t0 = k0.outTangent;
  const t1 = k1.inTangent;
  if (!t0 && !t1) return false;
  const m0 = t0 ? Math.hypot(t0[0] || 0, t0[1] || 0, t0[2] || 0) : 0;
  const m1 = t1 ? Math.hypot(t1[0] || 0, t1[1] || 0, t1[2] || 0) : 0;
  return m0 > 1e-4 || m1 > 1e-4;
}

export function evalSpatialCubicRaw(p0, outT, inT, p1, s) {
  const dims = p0.length;
  const mt = 1 - s;
  const mt2 = mt * mt, s2 = s * s;
  const b0 = mt2 * mt, b1 = 3 * mt2 * s, b2 = 3 * mt * s2, b3 = s2 * s;
  const res = new Array(dims);
  for (let i = 0; i < dims; i++) {
    const c0 = p0[i] + (outT ? (outT[i] || 0) : 0);
    const c1 = p1[i] + (inT ? (inT[i] || 0) : 0);
    res[i] = b0 * p0[i] + b1 * c0 + b2 * c1 + b3 * p1[i];
  }
  return res;
}

// Build arc-length table for uniform speed along curved spatial path
const ARC_STEPS = 48;
export function buildSpatialArcTable(k0, k1) {
  const p0 = k0.value, p1 = k1.value;
  const outT = k0.outTangent, inT = k1.inTangent;
  const lengths = new Float32Array(ARC_STEPS + 1);
  let prev = p0;
  let total = 0;
  for (let i = 1; i <= ARC_STEPS; i++) {
    const s = i / ARC_STEPS;
    const pt = evalSpatialCubicRaw(p0, outT, inT, p1, s);
    let d2 = 0;
    for (let d = 0; d < p0.length; d++) {
      const diff = pt[d] - prev[d];
      d2 += diff * diff;
    }
    total += Math.sqrt(d2);
    lengths[i] = total;
    prev = pt;
  }
  return { lengths, total };
}

export function sampleSpatialArcLength(k0, k1, progress) {
  const p0 = k0.value, p1 = k1.value;
  if (!hasSpatialCurve(k0, k1)) {
    return p0.map((v, i) => lerp(v, p1[i], progress));
  }
  const { lengths, total } = buildSpatialArcTable(k0, k1);
  if (total < 1e-6) return cloneVal(p0);
  const targetLen = clamp(progress, 0, 1) * total;
  // Binary search in lengths[]
  let lo = 0, hi = ARC_STEPS;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid] < targetLen) lo = mid; else hi = mid;
  }
  const segLen = lengths[hi] - lengths[lo];
  const frac = segLen > 1e-6 ? (targetLen - lengths[lo]) / segLen : 0;
  const s = (lo + frac) / ARC_STEPS;
  return evalSpatialCubicRaw(p0, k0.outTangent, k1.inTangent, p1, s);
}

// Evaluate raw keyframe value (ignoring expressions)
export function evalPropKeyframes(prop, t, customMorphFn = null) {
  if (!prop) return 0;
  if (!prop.animated || !prop.keyframes || prop.keyframes.length === 0) {
    return cloneVal(prop.value);
  }
  const kfs = prop.keyframes;
  if (kfs.length === 1 || t <= kfs[0].t) return cloneVal(kfs[0].value);
  if (t >= kfs[kfs.length - 1].t) return cloneVal(kfs[kfs.length - 1].value);

  // Find bracketing segment
  let idx = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (t >= kfs[i].t && t <= kfs[i + 1].t) {
      idx = i;
      break;
    }
  }
  const k0 = kfs[idx];
  const k1 = kfs[idx + 1];
  const progress = evalTemporalProgress(k0, k1, t);

  if (customMorphFn) {
    return customMorphFn(k0.value, k1.value, progress);
  }
  if (typeof k0.value === 'number') {
    return lerp(k0.value, k1.value, progress);
  }
  if (isVecVal(k0.value)) {
    if (prop.spatial) {
      return sampleSpatialArcLength(k0, k1, progress);
    }
    return k0.value.map((v, i) => lerp(v, k1.value[i] ?? v, progress));
  }
  return progress < 1 ? cloneVal(k0.value) : cloneVal(k1.value);
}

// Compute instantaneous speed at time t (arc-length speed for spatial/vector, |dv/dt| for scalar)
export function evalPropSpeed(evalFn, t, dt = 1 / 240) {
  const v0 = evalFn(Math.max(0, t - dt));
  const v1 = evalFn(t + dt);
  const span = (t + dt) - Math.max(0, t - dt);
  if (span <= 1e-8) return 0;
  if (typeof v0 === 'number') {
    return (v1 - v0) / span;
  }
  if (isVecVal(v0) && isVecVal(v1)) {
    let sum = 0;
    for (let i = 0; i < v0.length; i++) {
      const d = (v1[i] || 0) - (v0[i] || 0);
      sum += d * d;
    }
    return Math.sqrt(sum) / span;
  }
  return 0;
}

// Set property value at time t: if animated, updates or inserts keyframe at t; otherwise sets static value.
export function setPropValueAtTime(prop, t, newVal, epsilon = 1e-3) {
  const v = cloneVal(newVal);
  if (!prop.animated) {
    prop.value = v;
    return null;
  }
  if (!prop.keyframes) prop.keyframes = [];
  const existing = prop.keyframes.find(k => Math.abs(k.t - t) <= epsilon);
  if (existing) {
    existing.value = v;
    return existing;
  }
  const kf = normalizeKeyframe({ t, value: v, inType: 'linear', outType: 'linear' });
  prop.keyframes.push(kf);
  sortKeyframes(prop);
  return kf;
}

export function togglePropAnimation(prop, t, currentVal) {
  if (prop.animated) {
    prop.value = cloneVal(currentVal ?? evalPropKeyframes(prop, t));
    prop.animated = false;
    prop.keyframes = [];
  } else {
    prop.animated = true;
    prop.keyframes = [normalizeKeyframe({ t, value: cloneVal(currentVal ?? prop.value) })];
  }
}

export function applyEasyEase(kf, mode = 'both') {
  if (mode === 'both' || mode === 'in') {
    kf.inType = 'bezier';
    kf.inEase = { x: 0.42, y: 0.0 };
  }
  if (mode === 'both' || mode === 'out') {
    kf.outType = 'bezier';
    kf.outEase = { x: 0.42, y: 0.0 };
  }
}

// Proportionally scale selected keyframes' timestamps around an anchor timestamp
export function stretchKeyframes(keyframes, anchorTime, factor) {
  const safeFactor = clamp(factor, 0.05, 20);
  for (const kf of keyframes) {
    kf.t = Math.max(0, anchorTime + (kf.t - anchorTime) * safeFactor);
  }
}

export function findAdjacentKeyframeTime(comp, currentTime, dir = 1) {
  const times = new Set();
  for (const layer of comp.layers) {
    collectLayerKeyframeTimes(layer, times);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const eps = 1e-3;
  if (dir > 0) {
    for (const kt of sorted) if (kt > currentTime + eps) return kt;
  } else {
    for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i] < currentTime - eps) return sorted[i];
  }
  return null;
}

export function collectLayerKeyframeTimes(layer, set) {
  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) walk(item);
      return;
    }
    if ('keyframes' in obj && Array.isArray(obj.keyframes) && obj.animated) {
      for (const kf of obj.keyframes) set.add(kf.t);
      return;
    }
    for (const k of Object.keys(obj)) {
      if (k === 'cachedMesh' || k === '_cache') continue;
      walk(obj[k]);
    }
  };
  walk(layer);
}
