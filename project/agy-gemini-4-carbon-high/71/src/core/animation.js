// Keyframe Animation, Temporal/Spatial Bezier Interpolation, Arc-Length LUT & Path Morphing

import { clamp, lerp, vec2Dist, vec3Add, vec3Dist, vec3Lerp, vec3Sub, EPSILON } from '../math/vecMat.js';

let _kfUid = 1;
export function nextKfId() {
  return `kf_${_kfUid++}`;
}

export function cloneValue(val) {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(cloneValue);
  if (val.contours) {
    return {
      contours: val.contours.map((c) => ({
        closed: !!c.closed,
        isHole: !!c.isHole,
        vertices: c.vertices.map((v) => [v[0], v[1]]),
        inTangents: (c.inTangents || c.vertices.map(() => [0, 0])).map((v) => [v[0], v[1]]),
        outTangents: (c.outTangents || c.vertices.map(() => [0, 0])).map((v) => [v[0], v[1]])
      }))
    };
  }
  const out = {};
  for (const k of Object.keys(val)) {
    out[k] = cloneValue(val[k]);
  }
  return out;
}

export function createAnimProp(value, opts = {}) {
  return {
    value: cloneValue(value),
    animated: !!opts.animated,
    isSpatial: !!opts.isSpatial,
    isShape: !!opts.isShape,
    min: opts.min ?? null,
    max: opts.max ?? null,
    keyframes: (opts.keyframes || []).map((k) => normalizeKeyframe(k, !!opts.isSpatial)),
    expression: opts.expression || '',
    expressionEnabled: !!(opts.expressionEnabled && opts.expression),
    expressionError: null
  };
}

export function normalizeKeyframe(kf, isSpatial = false) {
  return {
    id: kf.id || nextKfId(),
    time: Number(kf.time) || 0,
    value: cloneValue(kf.value),
    inInterp: kf.inInterp || 'linear',   // 'linear' | 'bezier' | 'hold'
    outInterp: kf.outInterp || 'linear', // 'linear' | 'bezier' | 'hold'
    // Normalized cubic bezier handles in [0..1] time x [unbounded] value progress:
    // outEase: [dx1, dy1] from (0,0), inEase: [dx2, dy2] relative to (0,0)->(1,1)
    outEase: kf.outEase ? [kf.outEase[0], kf.outEase[1]] : [0.3333, 0.3333],
    inEase: kf.inEase ? [kf.inEase[0], kf.inEase[1]] : [0.6667, 0.6667],
    spatialIn: isSpatial ? (kf.spatialIn ? [...kf.spatialIn] : [0, 0, 0]) : null,
    spatialOut: isSpatial ? (kf.spatialOut ? [...kf.spatialOut] : [0, 0, 0]) : null,
    spatialContinuous: kf.spatialContinuous !== undefined ? !!kf.spatialContinuous : true
  };
}

export function sortKeyframes(prop) {
  prop.keyframes.sort((a, b) => a.time - b.time);
}

export function setPropValueAtTime(prop, newVal, time, opts = {}) {
  const cloned = cloneValue(newVal);
  if (!prop.animated) {
    prop.value = cloned;
    return null;
  }
  const tol = 1e-4;
  let existing = prop.keyframes.find((k) => Math.abs(k.time - time) <= tol);
  if (existing) {
    existing.value = cloned;
    return existing;
  }
  const kf = normalizeKeyframe(
    {
      time,
      value: cloned,
      inInterp: opts.inInterp || 'linear',
      outInterp: opts.outInterp || 'linear',
      outEase: opts.outEase,
      inEase: opts.inEase,
      spatialIn: opts.spatialIn || [0, 0, 0],
      spatialOut: opts.spatialOut || [0, 0, 0]
    },
    prop.isSpatial
  );
  prop.keyframes.push(kf);
  sortKeyframes(prop);
  prop.value = cloned;
  return kf;
}

export function togglePropAnimation(prop, enable, currentTime) {
  const curVal = evaluateKeyframesOnly(prop, currentTime);
  prop.animated = !!enable;
  if (prop.animated) {
    if (prop.keyframes.length === 0) {
      setPropValueAtTime(prop, curVal, currentTime);
    }
  } else {
    prop.value = cloneValue(curVal);
    prop.keyframes = [];
  }
}

// Solve 1D cubic Bezier B(s).x = u for s in [0,1], then return B(s).y
export function solveCubicBezierTemporal(x1, y1, x2, y2, u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const cx1 = clamp(x1, 0.001, 0.999);
  const cx2 = clamp(x2, 0.001, 0.999);

  const sampleX = (s) => {
    const inv = 1 - s;
    return 3 * inv * inv * s * cx1 + 3 * inv * s * s * cx2 + s * s * s;
  };
  const sampleDX = (s) => {
    const inv = 1 - s;
    return 3 * inv * inv * cx1 + 6 * inv * s * (cx2 - cx1) + 3 * s * s * (1 - cx2);
  };
  const sampleY = (s) => {
    const inv = 1 - s;
    return 3 * inv * inv * s * y1 + 3 * inv * s * s * y2 + s * s * s;
  };

  let s = u;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(s) - u;
    if (Math.abs(err) < 1e-6) return sampleY(s);
    const dx = sampleDX(s);
    if (Math.abs(dx) < 1e-6) break;
    s = clamp(s - err / dx, 0, 1);
  }
  let lo = 0, hi = 1;
  s = u;
  for (let i = 0; i < 14; i++) {
    const x = sampleX(s);
    if (Math.abs(x - u) < 1e-6) break;
    if (x < u) lo = s;
    else hi = s;
    s = 0.5 * (lo + hi);
  }
  return sampleY(s);
}

export function computeTemporalFactor(kf0, kf1, rawU) {
  if (kf0.outInterp === 'hold') return 0;
  if (kf0.outInterp === 'linear' && kf1.inInterp === 'linear') {
    return rawU;
  }
  const ox = kf0.outInterp === 'bezier' ? kf0.outEase[0] : 0.3333;
  const oy = kf0.outInterp === 'bezier' ? kf0.outEase[1] : 0.3333;
  const ix = kf1.inInterp === 'bezier' ? kf1.inEase[0] : 0.6667;
  const iy = kf1.inInterp === 'bezier' ? kf1.inEase[1] : 0.6667;
  return solveCubicBezierTemporal(ox, oy, ix, iy, rawU);
}

export function evalSpatialBezier3D(p0, outTan, inTan, p1, s) {
  const c0 = [p0[0] || 0, p0[1] || 0, p0[2] || 0];
  const c3 = [p1[0] || 0, p1[1] || 0, p1[2] || 0];
  const c1 = vec3Add(c0, outTan || [0, 0, 0]);
  const c2 = vec3Add(c3, inTan || [0, 0, 0]);
  const inv = 1 - s;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * s;
  const b2 = 3 * inv * s * s;
  const b3 = s * s * s;
  return [
    b0 * c0[0] + b1 * c1[0] + b2 * c2[0] + b3 * c3[0],
    b0 * c0[1] + b1 * c1[1] + b2 * c2[1] + b3 * c3[1],
    b0 * c0[2] + b1 * c1[2] + b2 * c2[2] + b3 * c3[2]
  ];
}

// Cache arc-length LUT on segment endpoints + tangents for constant-speed motion along curves
const _spatialLutCache = new Map();

function getSpatialSegmentLUT(p0, outTan, inTan, p1) {
  const ox = outTan ? outTan[0] || 0 : 0;
  const oy = outTan ? outTan[1] || 0 : 0;
  const oz = outTan ? outTan[2] || 0 : 0;
  const ix = inTan ? inTan[0] || 0 : 0;
  const iy = inTan ? inTan[1] || 0 : 0;
  const iz = inTan ? inTan[2] || 0 : 0;
  if (
    Math.abs(ox) < 1e-5 && Math.abs(oy) < 1e-5 && Math.abs(oz) < 1e-5 &&
    Math.abs(ix) < 1e-5 && Math.abs(iy) < 1e-5 && Math.abs(iz) < 1e-5
  ) {
    return null; // Straight line: s === u
  }
  const key = `${(p0[0]||0).toFixed(2)},${(p0[1]||0).toFixed(2)},${(p0[2]||0).toFixed(2)}|${ox.toFixed(2)},${oy.toFixed(2)},${oz.toFixed(2)}|${ix.toFixed(2)},${iy.toFixed(2)},${iz.toFixed(2)}|${(p1[0]||0).toFixed(2)},${(p1[1]||0).toFixed(2)},${(p1[2]||0).toFixed(2)}`;
  let lut = _spatialLutCache.get(key);
  if (lut) return lut;

  const STEPS = 64;
  const lengths = new Float32Array(STEPS + 1);
  lengths[0] = 0;
  let prev = [p0[0] || 0, p0[1] || 0, p0[2] || 0];
  let total = 0;
  for (let i = 1; i <= STEPS; i++) {
    const pt = evalSpatialBezier3D(p0, outTan, inTan, p1, i / STEPS);
    total += vec3Dist(prev, pt);
    lengths[i] = total;
    prev = pt;
  }
  lut = { lengths, total, steps: STEPS };
  if (_spatialLutCache.size > 1024) _spatialLutCache.clear();
  _spatialLutCache.set(key, lut);
  return lut;
}

export function mapArcLengthFractionToBezierS(p0, outTan, inTan, p1, arcFrac) {
  const lut = getSpatialSegmentLUT(p0, outTan, inTan, p1);
  if (!lut || lut.total < EPSILON) return clamp(arcFrac, 0, 1);
  if (arcFrac <= 0) return 0;
  if (arcFrac >= 1) return 1;

  const target = arcFrac * lut.total;
  let lo = 0, hi = lut.steps;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (lut.lengths[mid] < target) lo = mid;
    else hi = mid;
  }
  const l0 = lut.lengths[lo];
  const l1 = lut.lengths[hi];
  const segFrac = l1 > l0 ? (target - l0) / (l1 - l0) : 0;
  return (lo + segFrac) / lut.steps;
}

// Resample a single 2D contour to N evenly-spaced vertices for clean hole-preserving shape morphing
function resampleContourPoints(contour, targetCount) {
  const verts = contour.vertices || [];
  if (verts.length === 0) return Array.from({ length: targetCount }, () => [0, 0]);
  if (verts.length === 1) return Array.from({ length: targetCount }, () => [verts[0][0], verts[0][1]]);

  // Flatten cubic bezier segments first
  const poly = [];
  const count = contour.closed ? verts.length : verts.length - 1;
  const inT = contour.inTangents || [];
  const outT = contour.outTangents || [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % verts.length;
    const p0 = verts[i], p3 = verts[j];
    const tOut = outT[i] || [0, 0];
    const tIn = inT[j] || [0, 0];
    const hasCurve = Math.hypot(tOut[0], tOut[1]) > 0.05 || Math.hypot(tIn[0], tIn[1]) > 0.05;
    const sub = hasCurve ? 10 : 1;
    for (let s = 0; s < sub; s++) {
      const u = s / sub;
      const inv = 1 - u;
      const c1 = [p0[0] + tOut[0], p0[1] + tOut[1]];
      const c2 = [p3[0] + tIn[0], p3[1] + tIn[1]];
      poly.push([
        inv * inv * inv * p0[0] + 3 * inv * inv * u * c1[0] + 3 * inv * u * u * c2[0] + u * u * u * p3[0],
        inv * inv * inv * p0[1] + 3 * inv * inv * u * c1[1] + 3 * inv * u * u * c2[1] + u * u * u * p3[1]
      ]);
    }
  }
  if (!contour.closed) poly.push([verts[verts.length - 1][0], verts[verts.length - 1][1]]);
  else if (poly.length > 0) poly.push([poly[0][0], poly[0][1]]);

  const cum = [0];
  for (let i = 1; i < poly.length; i++) {
    cum.push(cum[i - 1] + vec2Dist(poly[i - 1], poly[i]));
  }
  const totalLen = cum[cum.length - 1];
  if (totalLen < EPSILON) return Array.from({ length: targetCount }, () => [poly[0][0], poly[0][1]]);

  const res = [];
  const denom = contour.closed ? targetCount : Math.max(1, targetCount - 1);
  for (let k = 0; k < targetCount; k++) {
    const d = (k / denom) * totalLen;
    let idx = 0;
    while (idx + 1 < cum.length - 1 && cum[idx + 1] < d) idx++;
    const seg = cum[idx + 1] - cum[idx];
    const f = seg > EPSILON ? (d - cum[idx]) / seg : 0;
    res.push([
      lerp(poly[idx][0], poly[idx + 1][0], f),
      lerp(poly[idx][1], poly[idx + 1][1], f)
    ]);
  }
  return res;
}

function signedArea2D(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
  }
  return a * 0.5;
}

function centroid2D(pts) {
  if (!pts.length) return [0, 0];
  let sx = 0, sy = 0;
  for (const p of pts) {
    sx += p[0]; sy += p[1];
  }
  return [sx / pts.length, sy / pts.length];
}

// Align start vertex & winding of closed loop B to minimize squared distance to loop A
function alignClosedLoop(ptsA, ptsB, wantSameWindingSign = true) {
  const n = ptsA.length;
  let b = ptsB.slice();
  const areaA = signedArea2D(ptsA);
  const areaB = signedArea2D(b);
  if (wantSameWindingSign && areaA * areaB < 0) {
    b.reverse();
  }
  let bestShift = 0;
  let bestCost = Infinity;
  for (let shift = 0; shift < n; shift += 2) {
    let cost = 0;
    for (let i = 0; i < n; i += 2) {
      const pb = b[(i + shift) % n];
      const dx = ptsA[i][0] - pb[0];
      const dy = ptsA[i][1] - pb[1];
      cost += dx * dx + dy * dy;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestShift = shift;
    }
  }
  // Fine search around bestShift
  for (let delta = -1; delta <= 1; delta += 2) {
    const shift = (bestShift + delta + n) % n;
    let cost = 0;
    for (let i = 0; i < n; i++) {
      const pb = b[(i + shift) % n];
      const dx = ptsA[i][0] - pb[0];
      const dy = ptsA[i][1] - pb[1];
      cost += dx * dx + dy * dy;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestShift = shift;
    }
  }
  const aligned = new Array(n);
  for (let i = 0; i < n; i++) {
    aligned[i] = b[(i + bestShift) % n];
  }
  return aligned;
}

// Hole-preserving shape contour morphing between shapeData A and shapeData B
export function interpolateShapeData(shapeA, shapeB, f) {
  if (f <= 0) return cloneValue(shapeA);
  if (f >= 1) return cloneValue(shapeB);
  const contoursA = shapeA?.contours || [];
  const contoursB = shapeB?.contours || [];
  if (!contoursA.length && !contoursB.length) return { contours: [] };

  const N = 48;
  const splitGroups = (list) => {
    const outers = [];
    const holes = [];
    for (const c of list) {
      const pts = resampleContourPoints(c, N);
      const isHole = c.isHole !== undefined ? !!c.isHole : signedArea2D(pts) < 0;
      const item = { raw: c, pts, isHole, center: centroid2D(pts) };
      if (isHole) holes.push(item);
      else outers.push(item);
    }
    return { outers, holes };
  };

  const gA = splitGroups(contoursA);
  const gB = splitGroups(contoursB);

  const morphClass = (listA, listB, isHole) => {
    const maxLen = Math.max(listA.length, listB.length);
    const out = [];
    const usedB = new Set();

    // Sort pairs by nearest centroid so holes match corresponding holes
    for (let i = 0; i < maxLen; i++) {
      const itemA = listA[i] || null;
      let itemB = null;
      if (itemA && listB.length > 0) {
        let bestJ = -1, bestD = Infinity;
        for (let j = 0; j < listB.length; j++) {
          if (usedB.has(j)) continue;
          const d = vec2Dist(itemA.center, listB[j].center);
          if (d < bestD) { bestD = d; bestJ = j; }
        }
        if (bestJ >= 0) {
          usedB.add(bestJ);
          itemB = listB[bestJ];
        }
      } else if (!itemA) {
        for (let j = 0; j < listB.length; j++) {
          if (!usedB.has(j)) {
            usedB.add(j);
            itemB = listB[j];
            break;
          }
        }
      }

      if (!itemA && !itemB) continue;
      let pts0, pts1, closed;
      if (itemA && itemB) {
        closed = itemA.raw.closed && itemB.raw.closed;
        pts0 = itemA.pts;
        pts1 = closed ? alignClosedLoop(pts0, itemB.pts, true) : itemB.pts;
      } else if (itemA) {
        closed = itemA.raw.closed;
        pts0 = itemA.pts;
        pts1 = Array.from({ length: N }, () => [...itemA.center]);
      } else {
        closed = itemB.raw.closed;
        pts1 = itemB.pts;
        pts0 = Array.from({ length: N }, () => [...itemB.center]);
      }

      const verts = new Array(N);
      for (let k = 0; k < N; k++) {
        verts[k] = [lerp(pts0[k][0], pts1[k][0], f), lerp(pts0[k][1], pts1[k][1], f)];
      }
      out.push({
        closed,
        isHole,
        vertices: verts,
        inTangents: verts.map(() => [0, 0]),
        outTangents: verts.map(() => [0, 0])
      });
    }
    return out;
  };

  return {
    contours: [
      ...morphClass(gA.outers, gB.outers, false),
      ...morphClass(gA.holes, gB.holes, true)
    ]
  };
}

export function interpolateValues(v0, v1, factor, prop) {
  if (typeof v0 === 'number' && typeof v1 === 'number') {
    return lerp(v0, v1, factor);
  }
  if (prop?.isShape || (v0 && v0.contours && v1 && v1.contours)) {
    return interpolateShapeData(v0, v1, factor);
  }
  if (Array.isArray(v0) && Array.isArray(v1)) {
    const len = Math.max(v0.length, v1.length);
    const out = new Array(len);
    for (let i = 0; i < len; i++) {
      const a = v0[i] ?? 0;
      const b = v1[i] ?? 0;
      out[i] = typeof a === 'number' && typeof b === 'number' ? lerp(a, b, factor) : (factor < 0.5 ? a : b);
    }
    return out;
  }
  return factor < 0.5 ? cloneValue(v0) : cloneValue(v1);
}

export function evaluateKeyframesOnly(prop, time) {
  if (!prop) return 0;
  if (!prop.animated || !prop.keyframes || prop.keyframes.length === 0) {
    return cloneValue(prop.value);
  }
  const kfs = prop.keyframes;
  if (kfs.length === 1 || time <= kfs[0].time) {
    return cloneValue(kfs[0].value);
  }
  const last = kfs[kfs.length - 1];
  if (time >= last.time) {
    return cloneValue(last.value);
  }

  // Binary search segment [kf0, kf1]
  let lo = 0, hi = kfs.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (kfs[mid].time <= time) lo = mid;
    else hi = mid;
  }
  const kf0 = kfs[lo];
  const kf1 = kfs[hi];
  const dt = kf1.time - kf0.time;
  if (dt <= EPSILON) return cloneValue(kf1.value);

  const rawU = clamp((time - kf0.time) / dt, 0, 1);
  const easedFactor = computeTemporalFactor(kf0, kf1, rawU);

  if (prop.isSpatial && Array.isArray(kf0.value) && Array.isArray(kf1.value)) {
    if (kf0.outInterp === 'hold') return cloneValue(kf0.value);
    const s = mapArcLengthFractionToBezierS(
      kf0.value,
      kf0.spatialOut,
      kf1.spatialIn,
      kf1.value,
      easedFactor
    );
    const pt3 = evalSpatialBezier3D(kf0.value, kf0.spatialOut, kf1.spatialIn, kf1.value, s);
    return kf0.value.length === 2 ? [pt3[0], pt3[1]] : pt3;
  }

  return interpolateValues(kf0.value, kf1.value, easedFactor, prop);
}

// Compute actual speed for Speed Curve View (for spatial position: true 3D arc-length speed!)
export function evaluatePropSpeed(evalFn, prop, time) {
  const h = 1 / 240;
  const vA = evalFn(prop, Math.max(0, time - h));
  const vB = evalFn(prop, time + h);
  const dt = time - Math.max(0, time - h) + h;
  if (typeof vA === 'number' && typeof vB === 'number') {
    return (vB - vA) / dt;
  }
  if (Array.isArray(vA) && Array.isArray(vB)) {
    if (prop?.isSpatial) {
      return vec3Dist([vA[0] || 0, vA[1] || 0, vA[2] || 0], [vB[0] || 0, vB[1] || 0, vB[2] || 0]) / dt;
    }
    let sumSq = 0;
    for (let i = 0; i < vA.length; i++) {
      const d = (vB[i] || 0) - (vA[i] || 0);
      sumSq += d * d;
    }
    return Math.sqrt(sumSq) / dt;
  }
  return 0;
}

export function applyEasyEaseToKeyframes(keyframes, mode = 'both') {
  for (const kf of keyframes) {
    if (mode === 'both' || mode === 'in') {
      kf.inInterp = 'bezier';
      kf.inEase = [0.6667, 1.0];
    }
    if (mode === 'both' || mode === 'out') {
      kf.outInterp = 'bezier';
      kf.outEase = [0.3333, 0.0];
    }
  }
}

export function setKeyframesInterpMode(keyframes, mode) {
  for (const kf of keyframes) {
    kf.inInterp = mode;
    kf.outInterp = mode;
    if (mode === 'bezier') {
      kf.outEase = [0.3333, 0.0];
      kf.inEase = [0.6667, 1.0];
    } else if (mode === 'linear') {
      kf.outEase = [0.3333, 0.3333];
      kf.inEase = [0.6667, 0.6667];
    }
  }
}

export function stretchSelectedKeyframes(prop, selectedIdsSet, anchorTime, scaleFactor) {
  if (!prop?.keyframes?.length) return;
  for (const kf of prop.keyframes) {
    if (selectedIdsSet.has(kf.id)) {
      kf.time = Math.max(0, anchorTime + (kf.time - anchorTime) * scaleFactor);
    }
  }
  sortKeyframes(prop);
}
