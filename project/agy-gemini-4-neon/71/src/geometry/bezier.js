// 2D Bezier contour math, topological outer/hole classification,
// arc-length Trim Paths, Repeater, and hole-preserving Path Morphing.

import { clamp, lerp } from '../core/math.js';

export function signedArea(pts) {
  let a = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % n];
    a += p0[0] * p1[1] - p1[0] * p0[1];
  }
  return a * 0.5;
}

export function pointInPolygon(pt, poly) {
  let inside = false;
  const x = pt[0], y = pt[1];
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

export function pointInContoursEvenOdd(pt, contours) {
  let inside = false;
  for (const c of contours) {
    if (c.closed !== false && c.points.length >= 3 && pointInPolygon(pt, c.points)) {
      inside = !inside;
    }
  }
  return inside;
}

// Flatten a Bezier path object `{ closed, vertices: [{ p:[x,y], inT:[x,y], outT:[x,y] }] }` into polyline points
export function flattenBezierPath(pathObj, stepsPerSeg = 14) {
  if (!pathObj || !pathObj.vertices || pathObj.vertices.length === 0) {
    return { points: [], closed: false };
  }
  const verts = pathObj.vertices;
  const closed = pathObj.closed !== false;
  const n = verts.length;
  if (n === 1) return { points: [[verts[0].p[0], verts[0].p[1]]], closed: false };

  const segCount = closed ? n : n - 1;
  const pts = [[verts[0].p[0], verts[0].p[1]]];

  for (let i = 0; i < segCount; i++) {
    const v0 = verts[i];
    const v1 = verts[(i + 1) % n];
    const p0 = v0.p, p3 = v1.p;
    const ot = v0.outT || [0, 0];
    const it = v1.inT || [0, 0];
    const isStraight = (Math.hypot(ot[0], ot[1]) < 1e-4 && Math.hypot(it[0], it[1]) < 1e-4);
    if (isStraight) {
      if (!(closed && i === segCount - 1)) {
        pts.push([p3[0], p3[1]]);
      }
    } else {
      const p1 = [p0[0] + ot[0], p0[1] + ot[1]];
      const p2 = [p3[0] + it[0], p3[1] + it[1]];
      const endS = (closed && i === segCount - 1) ? stepsPerSeg - 1 : stepsPerSeg;
      for (let s = 1; s <= endS; s++) {
        const t = s / stepsPerSeg, mt = 1 - t;
        const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
        const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
        pts.push([x, y]);
      }
    }
  }
  return { points: dedupePoints(pts, 1e-3, closed), closed };
}

export function dedupePoints(pts, eps = 1e-3, closed = true) {
  const out = [];
  for (const p of pts) {
    if (out.length === 0 || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > eps) {
      out.push([p[0], p[1]]);
    }
  }
  if (closed && out.length > 2) {
    const f = out[0], l = out[out.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) <= eps) out.pop();
  }
  return out;
}

// Group flat closed contours into `{ outer: [[x,y],...], holes: [[[x,y],...], ...] }`
// using exact nesting depth parity (even depth = outer solid, odd depth = hole of immediate outer).
// Normalizes winding in Y-down screen space: outer = CW (signedArea > 0), hole = CCW (signedArea < 0).
export function classifyContoursWithHoles(contours) {
  const closedList = [];
  for (const c of contours) {
    if (c.closed === false) continue;
    const pts = dedupePoints(c.points, 0.05, true);
    if (pts.length < 3) continue;
    const area = signedArea(pts);
    if (Math.abs(area) < 1e-2) continue;
    closedList.push({ pts, absArea: Math.abs(area), area, opacity: c.opacity ?? 1 });
  }
  if (closedList.length === 0) return [];

  // Sort largest area first so any parent outer precedes its children
  closedList.sort((a, b) => b.absArea - a.absArea);

  const n = closedList.length;
  const parent = new Array(n).fill(-1);
  const depth = new Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    // Pick a sample point guaranteed on polygon boundary or interior centroid fallback
    const testPt = closedList[i].pts[0];
    let bestParent = -1;
    let d = 0;
    for (let j = 0; j < i; j++) {
      if (pointInPolygon(testPt, closedList[j].pts)) {
        d++;
        bestParent = j; // Since sorted descending by area, last containing j is tightest parent
      }
    }
    parent[i] = bestParent;
    depth[i] = d;
  }

  const shapes = [];
  const shapeByIdx = new Map();
  for (let i = 0; i < n; i++) {
    if (depth[i] % 2 === 0) {
      // Outer: ensure positive signedArea in Y-down coords
      const pts = closedList[i].area < 0 ? [...closedList[i].pts].reverse() : closedList[i].pts;
      const entry = { outer: pts, holes: [], opacity: closedList[i].opacity };
      shapes.push(entry);
      shapeByIdx.set(i, entry);
    }
  }
  for (let i = 0; i < n; i++) {
    if (depth[i] % 2 === 1) {
      const pIdx = parent[i];
      const host = shapeByIdx.get(pIdx);
      if (host) {
        // Hole: ensure negative signedArea in Y-down coords
        const pts = closedList[i].area > 0 ? [...closedList[i].pts].reverse() : closedList[i].pts;
        host.holes.push(pts);
      }
    }
  }
  return shapes;
}

// Compute polyline arc length & cumulative length table
export function polylineLengthTable(pts, closed = false) {
  const n = pts.length;
  if (n < 2) return { cum: [0], total: 0 };
  const segs = closed ? n : n - 1;
  const cum = new Float64Array(segs + 1);
  let total = 0;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum[i + 1] = total;
  }
  return { cum, total };
}

export function slicePolylineByArcLength(pts, closed, len0, len1) {
  const { cum, total } = polylineLengthTable(pts, closed);
  if (total < 1e-6 || len1 <= len0) return [];
  const a = clamp(len0, 0, total);
  const b = clamp(len1, 0, total);
  if (b - a < 1e-5) return [];

  const n = pts.length;
  const segs = closed ? n : n - 1;
  const sampleAt = (dist) => {
    let lo = 0, hi = segs;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < dist) lo = mid; else hi = mid;
    }
    const segLen = cum[hi] - cum[lo];
    const t = segLen > 1e-8 ? (dist - cum[lo]) / segLen : 0;
    const p0 = pts[lo % n], p1 = pts[hi % n];
    return [lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)];
  };

  const out = [sampleAt(a)];
  for (let i = 1; i < segs; i++) {
    if (cum[i] > a + 1e-5 && cum[i] < b - 1e-5) {
      out.push([pts[i][0], pts[i][1]]);
    }
  }
  out.push(sampleAt(b));
  return out;
}

// Trim Paths operator advancing sequentially along true combined arc length across all contours!
export function trimContours(contours, startPct = 0, endPct = 100, offsetDeg = 0) {
  if (!contours || contours.length === 0) return [];
  const s0 = clamp(Math.min(startPct, endPct) / 100, 0, 1);
  const e0 = clamp(Math.max(startPct, endPct) / 100, 0, 1);
  if (e0 - s0 <= 1e-5) return [];
  if (s0 <= 1e-5 && e0 >= 1 - 1e-5 && Math.abs(offsetDeg % 360) < 1e-4) {
    return contours;
  }

  const tables = contours.map(c => polylineLengthTable(c.points, c.closed !== false));
  const totalLen = tables.reduce((acc, tb) => acc + tb.total, 0);
  if (totalLen < 1e-5) return [];

  const offNorm = (((offsetDeg / 360) % 1) + 1) % 1;
  const span = e0 - s0;
  const uStart = (s0 + offNorm) % 1;
  const uEnd = uStart + span;

  // Handle wrapped intervals [uStart, 1] and [0, uEnd - 1]
  const intervals = uEnd <= 1
    ? [[uStart * totalLen, uEnd * totalLen]]
    : [[uStart * totalLen, totalLen], [0, (uEnd - 1) * totalLen]];

  const result = [];
  for (const [gA, gB] of intervals) {
    let cursor = 0;
    for (let i = 0; i < contours.length; i++) {
      const c = contours[i];
      const len = tables[i].total;
      const cStart = cursor;
      const cEnd = cursor + len;
      cursor = cEnd;
      if (gB <= cStart + 1e-5 || gA >= cEnd - 1e-5) continue;
      const localA = Math.max(0, gA - cStart);
      const localB = Math.min(len, gB - cStart);
      if (localB - localA >= len - 1e-4 && c.closed !== false) {
        result.push({ points: c.points.map(p => [p[0], p[1]]), closed: true, opacity: c.opacity ?? 1 });
      } else {
        const sliced = slicePolylineByArcLength(c.points, c.closed !== false, localA, localB);
        if (sliced.length >= 2) {
          result.push({ points: sliced, closed: false, opacity: c.opacity ?? 1 });
        }
      }
    }
  }
  return result;
}

// Repeater operator producing full geometric copies that downstream ops (Boolean / Trim / Extrude) can keep processing!
export function repeatContours(contours, copies = 3, offsetX = 60, offsetY = 0, rotDeg = 0, scalePct = 100) {
  const n = clamp(Math.round(copies), 1, 64);
  const out = [];
  const baseScale = scalePct / 100;
  for (let i = 0; i < n; i++) {
    const rad = (rotDeg * i) * Math.PI / 180;
    const cosR = Math.cos(rad), sinR = Math.sin(rad);
    const sc = Math.pow(baseScale, i);
    const tx = offsetX * i;
    const ty = offsetY * i;
    for (const c of contours) {
      const pts = c.points.map(([x, y]) => {
        const sx = x * sc, sy = y * sc;
        return [sx * cosR - sy * sinR + tx, sx * sinR + sy * cosR + ty];
      });
      out.push({ points: pts, closed: c.closed, opacity: c.opacity ?? 1 });
    }
  }
  return out;
}

// Resample a closed or open polyline to exact N evenly spaced points by arc length (with consistent top-left start alignment for morphing)
export function resampleContour(pts, closed, count = 64) {
  const { cum, total } = polylineLengthTable(pts, closed);
  if (pts.length === 0) return [];
  if (total < 1e-6) return Array.from({ length: count }, () => [pts[0][0], pts[0][1]]);

  const n = pts.length;
  const segs = closed ? n : n - 1;
  const sampleAt = (dist) => {
    const d = clamp(dist, 0, total);
    let lo = 0, hi = segs;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < d) lo = mid; else hi = mid;
    }
    const segLen = cum[hi] - cum[lo];
    const f = segLen > 1e-8 ? (d - cum[lo]) / segLen : 0;
    const p0 = pts[lo % n], p1 = pts[hi % n];
    return [lerp(p0[0], p1[0], f), lerp(p0[1], p1[1], f)];
  };

  const out = [];
  const denom = closed ? count : Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    out.push(sampleAt((i / denom) * total));
  }
  if (closed && out.length > 2) {
    // Rotate starting index to canonical top-most then left-most point so morphing does not twist!
    let best = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i][1] < out[best][1] - 1e-3 || (Math.abs(out[i][1] - out[best][1]) <= 1e-3 && out[i][0] < out[best][0])) {
        best = i;
      }
    }
    if (best > 0) {
      return [...out.slice(best), ...out.slice(0, best)];
    }
  }
  return out;
}

// Hole-preserving Path Morphing between two Bezier paths or two contour arrays!
// Preserves outer-to-outer and hole-to-hole correspondence so shapes with holes morph cleanly.
export function morphBezierPaths(pathA, pathB, t) {
  const fA = flattenBezierPath(pathA, 12);
  const fB = flattenBezierPath(pathB, 12);
  const closed = fA.closed !== false && fB.closed !== false;
  const count = Math.max(32, Math.max(fA.points.length, fB.points.length));
  const rA = resampleContour(fA.points, closed, count);
  const rB = resampleContour(fB.points, closed, count);
  const pts = rA.map((p, i) => [lerp(p[0], rB[i][0], t), lerp(p[1], rB[i][1], t)]);
  return {
    closed,
    vertices: pts.map(p => ({ p, inT: [0, 0], outT: [0, 0] })),
  };
}

export function morphContourSets(contoursA, contoursB, t, sampleCount = 72) {
  const grpA = classifyContoursWithHoles(contoursA);
  const grpB = classifyContoursWithHoles(contoursB);
  const maxShapes = Math.max(grpA.length, grpB.length);
  const result = [];

  const centroid = (pts) => {
    let x = 0, y = 0;
    for (const p of pts) { x += p[0]; y += p[1]; }
    return pts.length ? [x / pts.length, y / pts.length] : [0, 0];
  };

  for (let i = 0; i < maxShapes; i++) {
    const sA = grpA[i];
    const sB = grpB[i];
    let outerA, outerB;
    if (sA && sB) {
      outerA = resampleContour(sA.outer, true, sampleCount);
      outerB = resampleContour(sB.outer, true, sampleCount);
    } else if (sA) {
      outerA = resampleContour(sA.outer, true, sampleCount);
      const c = centroid(outerA);
      outerB = outerA.map(() => [c[0], c[1]]);
    } else {
      outerB = resampleContour(sB.outer, true, sampleCount);
      const c = centroid(outerB);
      outerA = outerB.map(() => [c[0], c[1]]);
    }
    const morphedOuter = outerA.map((p, k) => [lerp(p[0], outerB[k][0], t), lerp(p[1], outerB[k][1], t)]);
    result.push({ points: morphedOuter, closed: true, opacity: 1 });

    // Corresponding holes!
    const holesA = sA ? sA.holes : [];
    const holesB = sB ? sB.holes : [];
    const maxHoles = Math.max(holesA.length, holesB.length);
    for (let h = 0; h < maxHoles; h++) {
      let hA, hB;
      if (holesA[h] && holesB[h]) {
        hA = resampleContour(holesA[h], true, Math.max(32, sampleCount >> 1));
        hB = resampleContour(holesB[h], true, Math.max(32, sampleCount >> 1));
      } else if (holesA[h]) {
        hA = resampleContour(holesA[h], true, Math.max(32, sampleCount >> 1));
        const c = centroid(hA);
        hB = hA.map(() => [c[0], c[1]]);
      } else {
        hB = resampleContour(holesB[h], true, Math.max(32, sampleCount >> 1));
        const c = centroid(hB);
        hA = hB.map(() => [c[0], c[1]]);
      }
      const morphedHole = hA.map((p, k) => [lerp(p[0], hB[k][0], t), lerp(p[1], hB[k][1], t)]);
      result.push({ points: morphedHole, closed: true, opacity: 1 });
    }
  }
  return result;
}

// Compute 2D bounding box of contours
export function computeContoursBounds(contours) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) {
    for (const p of c.points) {
      if (p[0] < minX) minX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxY) maxY = p[1];
    }
  }
  if (!Number.isFinite(minX)) return { minX: -50, minY: -50, maxX: 50, maxY: 50, width: 100, height: 100 };
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
