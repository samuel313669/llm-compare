/**
 * 2D Vector Geometry Engine:
 * - Parametric & Bezier contour flattening
 * - Order-sensitive Shape Operators: Trim Paths, Repeater, 2D Boolean (Union/Subtract/Intersect)
 * - Keyshape Path Morphing (preserving contours and holes)
 * - Hole-preserving Ear-Clipping Triangulation + Adaptive Longest-Edge Mesh Refinement
 */

import { clamp, lerp } from './math.js';
import { registerShapeMorphFn } from './keyframes.js';

// --- Contour Helpers & Signed Area ---

export function signedArea2D(pts) {
  let area = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

export function pointInRing2D(pt, ring) {
  const x = pt[0], y = pt[1];
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInPolygonsEvenOdd(pt, polys) {
  let inside = false;
  for (const poly of polys) {
    if (!poly.closed || poly.pts.length < 3) continue;
    if (pointInRing2D(pt, poly.pts)) inside = !inside;
  }
  return inside;
}

export function computePolysBBox(polys) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polys) {
    for (const p of poly.pts) {
      if (p[0] < minX) minX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxY) maxY = p[1];
    }
  }
  if (minX === Infinity) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

// --- Bezier Flattening ---

function flattenQuad(x0, y0, cx, cy, x1, y1, out, tol = 0.75) {
  const mx = (x0 + 2 * cx + x1) * 0.25;
  const my = (y0 + 2 * cy + y1) * 0.25;
  const lx = (x0 + x1) * 0.5;
  const ly = (y0 + y1) * 0.5;
  const err = Math.hypot(mx - lx, my - ly);
  const steps = clamp(Math.ceil(Math.sqrt(err / tol) * 2), 2, 16);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
}

function flattenCubic(x0, y0, c1x, c1y, c2x, c2y, x1, y1, out, tol = 0.65) {
  const d1 = Math.abs((c1x - x0) * (y1 - y0) - (c1y - y0) * (x1 - x0));
  const d2 = Math.abs((c2x - x0) * (y1 - y0) - (c2y - y0) * (x1 - x0));
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const err = (d1 + d2) / len;
  const steps = clamp(Math.ceil(Math.sqrt(err / tol) * 2.2), 2, 20);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const b0 = u * u * u;
    const b1 = 3 * u * u * t;
    const b2 = 3 * u * t * t;
    const b3 = t * t * t;
    out.push([
      b0 * x0 + b1 * c1x + b2 * c2x + b3 * x1,
      b0 * y0 + b1 * c1y + b2 * c2y + b3 * y1,
    ]);
  }
}

/**
 * Converts font command contours (`M/L/Q/C`) transformed into comp local coords into clean polylines.
 */
export function flattenFontCommands(cmds, baseX, lineY, scale, tol = 0.8) {
  const pts = [];
  let cx = 0, cy = 0;
  for (const cmd of cmds) {
    if (cmd.op === 'M') {
      cx = baseX + cmd.x * scale;
      cy = lineY - cmd.y * scale;
      pts.push([cx, cy]);
    } else if (cmd.op === 'L') {
      const nx = baseX + cmd.x * scale;
      const ny = lineY - cmd.y * scale;
      if (Math.hypot(nx - cx, ny - cy) > 0.05) {
        pts.push([nx, ny]);
        cx = nx; cy = ny;
      }
    } else if (cmd.op === 'Q') {
      const qx = baseX + cmd.cx * scale;
      const qy = lineY - cmd.cy * scale;
      const nx = baseX + cmd.x * scale;
      const ny = lineY - cmd.y * scale;
      flattenQuad(cx, cy, qx, qy, nx, ny, pts, tol);
      cx = nx; cy = ny;
    } else if (cmd.op === 'C') {
      const c1x = baseX + cmd.c1x * scale;
      const c1y = lineY - cmd.c1y * scale;
      const c2x = baseX + cmd.c2x * scale;
      const c2y = lineY - cmd.c2y * scale;
      const nx = baseX + cmd.x * scale;
      const ny = lineY - cmd.y * scale;
      flattenCubic(cx, cy, c1x, c1y, c2x, c2y, nx, ny, pts, tol);
      cx = nx; cy = ny;
    }
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.1) {
    pts.pop();
  }
  return dedupClosePoints(pts);
}

function dedupClosePoints(pts, eps = 0.05) {
  if (pts.length === 0) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) > eps) {
      out.push(pts[i]);
    }
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= eps) {
    out.pop();
  }
  return out;
}

/**
 * Converts editable AE Bezier ShapeData (`contours: [{ closed, points: [{x,y,inX,inY,outX,outY}] }]`)
 * into flattened polylines.
 */
export function flattenShapeData(shapeData, tol = 0.65) {
  if (!shapeData) return [];
  if (shapeData.kind === 'rect') {
    return flattenShapeData(parametricRectToShapeData(shapeData), tol);
  }
  if (shapeData.kind === 'ellipse') {
    return flattenShapeData(parametricEllipseToShapeData(shapeData), tol);
  }
  if (shapeData.kind === 'star') {
    return flattenShapeData(parametricStarToShapeData(shapeData), tol);
  }
  const contours = shapeData.contours || [];
  const polys = [];
  for (const c of contours) {
    const verts = c.points || [];
    if (verts.length < 2) continue;
    const pts = [[verts[0].x, verts[0].y]];
    const segCount = c.closed ? verts.length : verts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const oX = a.outX || 0, oY = a.outY || 0;
      const iX = b.inX || 0, iY = b.inY || 0;
      if (Math.abs(oX) < 1e-3 && Math.abs(oY) < 1e-3 && Math.abs(iX) < 1e-3 && Math.abs(iY) < 1e-3) {
        pts.push([b.x, b.y]);
      } else {
        flattenCubic(a.x, a.y, a.x + oX, a.y + oY, b.x + iX, b.y + iY, b.x, b.y, pts, tol);
      }
    }
    const cleaned = dedupClosePoints(pts, 0.05);
    if (cleaned.length >= (c.closed ? 3 : 2)) {
      polys.push({ closed: Boolean(c.closed), pts: cleaned, opacity: 1 });
    }
  }
  return polys;
}

export function parametricRectToShapeData({ width = 260, height = 260, roundness = 16, cx = 0, cy = 0 }) {
  const hw = Math.max(1, width * 0.5);
  const hh = Math.max(1, height * 0.5);
  const r = clamp(roundness || 0, 0, Math.min(hw, hh) - 0.1);
  if (r < 0.5) {
    return {
      contours: [{
        closed: true,
        points: [
          { x: cx - hw, y: cy - hh, inX: 0, inY: 0, outX: 0, outY: 0 },
          { x: cx + hw, y: cy - hh, inX: 0, inY: 0, outX: 0, outY: 0 },
          { x: cx + hw, y: cy + hh, inX: 0, inY: 0, outX: 0, outY: 0 },
          { x: cx - hw, y: cy + hh, inX: 0, inY: 0, outX: 0, outY: 0 },
        ],
      }],
    };
  }
  const k = 0.55228475 * r;
  return {
    contours: [{
      closed: true,
      points: [
        { x: cx - hw + r, y: cy - hh, inX: -k, inY: 0, outX: 0, outY: 0 },
        { x: cx + hw - r, y: cy - hh, inX: 0, inY: 0, outX: k, outY: 0 },
        { x: cx + hw, y: cy - hh + r, inX: 0, inY: -k, outX: 0, outY: 0 },
        { x: cx + hw, y: cy + hh - r, inX: 0, inY: 0, outX: 0, outY: k },
        { x: cx + hw - r, y: cy + hh, inX: k, inY: 0, outX: 0, outY: 0 },
        { x: cx - hw + r, y: cy + hh, inX: 0, inY: 0, outX: -k, outY: 0 },
        { x: cx - hw, y: cy + hh - r, inX: 0, inY: k, outX: 0, outY: 0 },
        { x: cx - hw, y: cy - hh + r, inX: 0, inY: 0, outX: 0, outY: -k },
      ],
    }],
  };
}

export function parametricEllipseToShapeData({ rx = 130, ry = 130, cx = 0, cy = 0 }) {
  const kx = rx * 0.55228475;
  const ky = ry * 0.55228475;
  return {
    contours: [{
      closed: true,
      points: [
        { x: cx, y: cy - ry, inX: -kx, inY: 0, outX: kx, outY: 0 },
        { x: cx + rx, y: cy, inX: 0, inY: -ky, outX: 0, outY: ky },
        { x: cx, y: cy + ry, inX: kx, inY: 0, outX: -kx, outY: 0 },
        { x: cx - rx, y: cy, inX: 0, inY: ky, outX: 0, outY: -ky },
      ],
    }],
  };
}

export function parametricStarToShapeData({ points = 5, outerR = 140, innerR = 62, cx = 0, cy = 0, isPolygon = false }) {
  const n = Math.max(3, Math.round(points));
  const verts = [];
  const total = isPolygon ? n : n * 2;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2 - Math.PI * 0.5;
    const r = isPolygon || i % 2 === 0 ? outerR : innerR;
    verts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, inX: 0, inY: 0, outX: 0, outY: 0 });
  }
  return { contours: [{ closed: true, points: verts }] };
}

// --- Shape Operators ---

function getPolylineCumulativeLengths(poly) {
  const pts = poly.pts;
  const n = pts.length;
  const segs = poly.closed ? n : n - 1;
  const cum = [0];
  let acc = 0;
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(acc);
  }
  return { cum, total: acc };
}

function slicePolylineByLength(poly, sLen, eLen) {
  const pts = poly.pts;
  const n = pts.length;
  if (n < 2) return null;
  const { cum, total } = getPolylineCumulativeLengths(poly);
  if (total < 1e-5) return null;
  const s = clamp(sLen, 0, total);
  const e = clamp(eLen, 0, total);
  if (e - s <= 1e-4) return null;

  const sampleAt = (dist) => {
    for (let i = 0; i < cum.length - 1; i++) {
      if (dist <= cum[i + 1] + 1e-6) {
        const d0 = cum[i], d1 = cum[i + 1];
        const frac = d1 > d0 ? clamp((dist - d0) / (d1 - d0), 0, 1) : 0;
        const a = pts[i];
        const b = pts[(i + 1) % n];
        return { idx: i, pt: [lerp(a[0], b[0], frac), lerp(a[1], b[1], frac)] };
      }
    }
    const last = poly.closed ? pts[0] : pts[n - 1];
    return { idx: cum.length - 2, pt: [last[0], last[1]] };
  };

  const startInfo = sampleAt(s);
  const endInfo = sampleAt(e);
  const out = [startInfo.pt];
  for (let i = startInfo.idx + 1; i <= endInfo.idx; i++) {
    out.push([...pts[i % n]]);
  }
  out.push(endInfo.pt);
  const cleaned = dedupClosePoints(out, 0.02);
  if (cleaned.length < 2) return null;
  const closed = poly.closed && s <= 1e-3 && e >= total - 1e-3;
  return { closed, pts: cleaned, opacity: poly.opacity ?? 1 };
}

/**
 * Trim Paths operator along exact polyline arc length.
 */
export function applyTrimPaths(polys, { start = 0, end = 100, offset = 0, mode = 'simultaneous' }) {
  if (!polys || polys.length === 0) return [];
  let sPct = clamp(start, 0, 100) / 100;
  let ePct = clamp(end, 0, 100) / 100;
  if (sPct > ePct) [sPct, ePct] = [ePct, sPct];
  if (ePct - sPct <= 1e-5) return [];

  const offNorm = (((offset || 0) / 360) % 1 + 1) % 1;
  const intervals = [];
  const rawS = sPct + offNorm;
  const rawE = ePct + offNorm;
  if (rawE <= 1) {
    intervals.push([rawS, rawE]);
  } else if (rawS >= 1) {
    intervals.push([rawS - 1, rawE - 1]);
  } else {
    intervals.push([rawS, 1]);
    intervals.push([0, rawE - 1]);
  }

  const out = [];
  if (mode === 'sequential') {
    const infos = polys.map((p) => ({ p, ...getPolylineCumulativeLengths(p) }));
    const grandTotal = infos.reduce((sum, x) => sum + x.total, 0);
    if (grandTotal < 1e-5) return [];
    let cursor = 0;
    for (const info of infos) {
      const pStart = cursor / grandTotal;
      const pEnd = (cursor + info.total) / grandTotal;
      for (const [ia, ib] of intervals) {
        const oa = Math.max(pStart, ia);
        const ob = Math.min(pEnd, ib);
        if (ob - oa > 1e-6) {
          const localA = ((oa - pStart) / (pEnd - pStart)) * info.total;
          const localB = ((ob - pStart) / (pEnd - pStart)) * info.total;
          const sliced = slicePolylineByLength(info.p, localA, localB);
          if (sliced) out.push(sliced);
        }
      }
      cursor += info.total;
    }
    return out;
  }

  for (const poly of polys) {
    const { total } = getPolylineCumulativeLengths(poly);
    if (total < 1e-5) continue;
    for (const [ia, ib] of intervals) {
      const sliced = slicePolylineByLength(poly, ia * total, ib * total);
      if (sliced) out.push(sliced);
    }
  }
  return out;
}

/**
 * Repeater operator: creates transformed geometry copies ready for downstream ops.
 */
export function applyRepeater(polys, {
  copies = 3,
  offset = 0,
  position = [40, 0],
  rotation = 0,
  scale = [100, 100],
  startOpacity = 100,
  endOpacity = 100,
}) {
  if (!polys || polys.length === 0) return [];
  const count = Math.max(0, Math.round(copies));
  if (count === 0) return [];
  const out = [];
  const radStep = (rotation || 0) * (Math.PI / 180);
  const sxStep = (scale?.[0] ?? 100) / 100;
  const syStep = (scale?.[1] ?? 100) / 100;
  const px = position?.[0] ?? 0;
  const py = position?.[1] ?? 0;

  for (let c = 0; c < count; c++) {
    const k = c + (offset || 0);
    const tx = px * k;
    const ty = py * k;
    const ang = radStep * k;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const sx = Math.pow(sxStep, k);
    const sy = Math.pow(syStep, k);
    const tNorm = count > 1 ? c / (count - 1) : 0;
    const op = lerp(startOpacity / 100, endOpacity / 100, tNorm);

    for (const poly of polys) {
      const newPts = poly.pts.map(([x, y]) => {
        const xs = x * sx;
        const ys = y * sy;
        return [xs * cos - ys * sin + tx, xs * sin + ys * cos + ty];
      });
      out.push({
        closed: poly.closed,
        pts: newPts,
        opacity: (poly.opacity ?? 1) * clamp(op, 0, 1),
      });
    }
  }
  return out;
}

// --- Robust 2D Polygon Boolean Engine (Union / Subtract / Intersect / Xor) ---

function segIntersection2D(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax, rY = by - ay;
  const sX = dx - cx, sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = cx - ax, qpy = cy - ay;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t > -1e-7 && t < 1 + 1e-7 && u > -1e-7 && u < 1 + 1e-7) {
    return { t: clamp(t, 0, 1), u: clamp(u, 0, 1) };
  }
  return null;
}

function projectPointOnSegParam(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return null;
  const cross = Math.abs((px - ax) * dy - (py - ay) * dx) / Math.sqrt(len2);
  if (cross > 1e-4) return null;
  const t = ((px - ax) * dx + (py - ay) * dy) / len2;
  if (t > 1e-6 && t < 1 - 1e-6) return t;
  return null;
}

/**
 * Computes exact 2D polygon boolean operation (`union`, `subtract`, `intersect`, `xor`)
 * between any two closed polygon sets (including concave shapes and holes).
 */
export function applyBoolean2D(polysA, polysB, op = 'union') {
  const closedA = (polysA || []).filter((p) => p.closed && p.pts.length >= 3);
  const closedB = (polysB || []).filter((p) => p.closed && p.pts.length >= 3);

  if (op === 'union' && closedB.length === 0) return closedA;
  if (op === 'union' && closedA.length === 0) return closedB;
  if (op === 'subtract' && closedB.length === 0) return closedA;
  if ((op === 'subtract' || op === 'intersect') && closedA.length === 0) return [];
  if (op === 'intersect' && closedB.length === 0) return [];

  // Build segment lists
  const segsA = [];
  for (const poly of closedA) {
    const n = poly.pts.length;
    for (let i = 0; i < n; i++) {
      const a = poly.pts[i], b = poly.pts[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-5) {
        segsA.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], splits: [0, 1] });
      }
    }
  }
  const segsB = [];
  for (const poly of closedB) {
    const n = poly.pts.length;
    for (let i = 0; i < n; i++) {
      const a = poly.pts[i], b = poly.pts[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-5) {
        segsB.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], splits: [0, 1] });
      }
    }
  }

  // Split all segments at mutual intersections and endpoint collinear touches
  const splitAll = (list1, list2) => {
    for (let i = 0; i < list1.length; i++) {
      const s1 = list1[i];
      const min1x = Math.min(s1.ax, s1.bx) - 1e-3;
      const max1x = Math.max(s1.ax, s1.bx) + 1e-3;
      const min1y = Math.min(s1.ay, s1.by) - 1e-3;
      const max1y = Math.max(s1.ay, s1.by) + 1e-3;

      for (let j = 0; j < list2.length; j++) {
        const s2 = list2[j];
        if (Math.max(s2.ax, s2.bx) < min1x || Math.min(s2.ax, s2.bx) > max1x) continue;
        if (Math.max(s2.ay, s2.by) < min1y || Math.min(s2.ay, s2.by) > max1y) continue;

        const inter = segIntersection2D(s1.ax, s1.ay, s1.bx, s1.by, s2.ax, s2.ay, s2.bx, s2.by);
        if (inter) {
          if (inter.t > 1e-6 && inter.t < 1 - 1e-6) s1.splits.push(inter.t);
          if (inter.u > 1e-6 && inter.u < 1 - 1e-6) s2.splits.push(inter.u);
        } else {
          // Check collinear endpoints
          const tA = projectPointOnSegParam(s2.ax, s2.ay, s1.ax, s1.ay, s1.bx, s1.by);
          const tB = projectPointOnSegParam(s2.bx, s2.by, s1.ax, s1.ay, s1.bx, s1.by);
          if (tA !== null) s1.splits.push(tA);
          if (tB !== null) s1.splits.push(tB);
          const uA = projectPointOnSegParam(s1.ax, s1.ay, s2.ax, s2.ay, s2.bx, s2.by);
          const uB = projectPointOnSegParam(s1.bx, s1.by, s2.ax, s2.ay, s2.bx, s2.by);
          if (uA !== null) s2.splits.push(uA);
          if (uB !== null) s2.splits.push(uB);
        }
      }
    }
  };

  splitAll(segsA, segsB);
  // Also split self-intersections within A and within B
  splitAll(segsA, segsA);
  splitAll(segsB, segsB);

  const pred = (inA, inB) => {
    if (op === 'union') return inA || inB;
    if (op === 'subtract') return inA && !inB;
    if (op === 'intersect') return inA && inB;
    return inA !== inB;
  };

  const snapKey = (x, y) => `${Math.round(x * 1000)}:${Math.round(y * 1000)}`;
  const directedEdges = [];
  const seenUndirected = new Set();

  const collectFrom = (segList) => {
    for (const seg of segList) {
      seg.splits.sort((a, b) => a - b);
      const uniq = [seg.splits[0]];
      for (let i = 1; i < seg.splits.length; i++) {
        if (seg.splits[i] - uniq[uniq.length - 1] > 1e-6) uniq.push(seg.splits[i]);
      }
      for (let i = 0; i < uniq.length - 1; i++) {
        const t0 = uniq[i], t1 = uniq[i + 1];
        const x0 = lerp(seg.ax, seg.bx, t0);
        const y0 = lerp(seg.ay, seg.by, t0);
        const x1 = lerp(seg.ax, seg.bx, t1);
        const y1 = lerp(seg.ay, seg.by, t1);
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 1e-4) continue;

        const k0 = snapKey(x0, y0);
        const k1 = snapKey(x1, y1);
        if (k0 === k1) continue;
        const undir = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
        if (seenUndirected.has(undir)) continue;

        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const nx = (-(y1 - y0) / len) * 2e-3;
        const ny = ((x1 - x0) / len) * 2e-3;

        const inAL = pointInPolygonsEvenOdd([mx + nx, my + ny], closedA);
        const inAR = pointInPolygonsEvenOdd([mx - nx, my - ny], closedA);
        const inBL = pointInPolygonsEvenOdd([mx + nx, my + ny], closedB);
        const inBR = pointInPolygonsEvenOdd([mx - nx, my - ny], closedB);

        const outL = pred(inAL, inBL);
        const outR = pred(inAR, inBR);

        if (outL !== outR) {
          seenUndirected.add(undir);
          if (outL) {
            directedEdges.push({ x0, y0, x1, y1, k0, k1, used: false });
          } else {
            directedEdges.push({ x0: x1, y0: y1, x1: x0, y1: y0, k0: k1, k1: k0, used: false });
          }
        }
      }
    }
  };

  collectFrom(segsA);
  collectFrom(segsB);

  // Chain directed edges into closed loops
  const outMap = new Map();
  for (const e of directedEdges) {
    if (!outMap.has(e.k0)) outMap.set(e.k0, []);
    outMap.get(e.k0).push(e);
  }

  const resultPolys = [];
  for (const startEdge of directedEdges) {
    if (startEdge.used) continue;
    const pts = [];
    let cur = startEdge;
    let safety = 0;
    while (cur && !cur.used && safety < 20000) {
      safety++;
      cur.used = true;
      pts.push([cur.x0, cur.y0]);
      if (cur.k1 === startEdge.k0) break;
      const candidates = (outMap.get(cur.k1) || []).filter((e) => !e.used);
      if (candidates.length === 0) break;
      if (candidates.length === 1) {
        cur = candidates[0];
      } else {
        // Pick sharpest right/left turn deterministically
        const prevAng = Math.atan2(cur.y1 - cur.y0, cur.x1 - cur.x0);
        let best = candidates[0], bestTurn = Infinity;
        for (const cand of candidates) {
          const ang = Math.atan2(cand.y1 - cand.y0, cand.x1 - cand.x0);
          let diff = (ang - prevAng + Math.PI * 3) % (Math.PI * 2);
          if (diff < bestTurn) {
            bestTurn = diff;
            best = cand;
          }
        }
        cur = best;
      }
    }
    const cleaned = dedupClosePoints(pts, 0.05);
    if (cleaned.length >= 3 && Math.abs(signedArea2D(cleaned)) > 0.5) {
      resultPolys.push({ closed: true, pts: cleaned, opacity: 1 });
    }
  }
  return resultPolys;
}

// --- Keyshape Morphing (Preserving Contours & Holes) ---

function resampleClosedRing(pts, count) {
  if (pts.length === 0) return [];
  const cum = [0];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  if (total < 1e-5) return Array.from({ length: count }, () => [...pts[0]]);
  const out = [];
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    let lo = 0;
    while (lo < pts.length - 1 && cum[lo + 1] < target) lo++;
    const seg = cum[lo + 1] - cum[lo];
    const f = seg > 1e-7 ? (target - cum[lo]) / seg : 0;
    const a = pts[lo], b = pts[(lo + 1) % pts.length];
    out.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]);
  }
  return out;
}

function classifyContours(polys) {
  const items = polys.map((poly, idx) => {
    const cx = poly.pts.reduce((s, p) => s + p[0], 0) / poly.pts.length;
    const cy = poly.pts.reduce((s, p) => s + p[1], 0) / poly.pts.length;
    let depth = 0;
    for (let j = 0; j < polys.length; j++) {
      if (j !== idx && polys[j].closed && pointInRing2D(poly.pts[0], polys[j].pts)) {
        depth++;
      }
    }
    return {
      poly,
      isHole: depth % 2 === 1,
      area: Math.abs(signedArea2D(poly.pts)),
      centroid: [cx, cy],
    };
  });
  return {
    outers: items.filter((x) => !x.isHole),
    holes: items.filter((x) => x.isHole),
  };
}

function alignRingShift(ringA, ringB) {
  const n = ringA.length;
  let bestShift = 0, bestCost = Infinity;
  for (let s = 0; s < n; s++) {
    let cost = 0;
    for (let i = 0; i < n; i++) {
      const a = ringA[i];
      const b = ringB[(i + s) % n];
      const dx = a[0] - b[0], dy = a[1] - b[1];
      cost += dx * dx + dy * dy;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestShift = s;
    }
  }
  return ringB.map((_, i) => ringB[(i + bestShift) % n]);
}

function polyToShapeData(polys) {
  return {
    contours: polys.map((p) => ({
      closed: p.closed,
      points: p.pts.map(([x, y]) => ({ x, y, inX: 0, inY: 0, outX: 0, outY: 0 })),
    })),
  };
}

export function morphShapeData(shapeA, shapeB, t) {
  const polysA = flattenShapeData(shapeA, 0.8);
  const polysB = flattenShapeData(shapeB, 0.8);
  const clsA = classifyContours(polysA);
  const clsB = classifyContours(polysB);
  const N = 64;

  const morphGroup = (listA, listB, ccwTarget) => {
    const out = [];
    const usedB = new Set();
    const pairs = [];
    for (const a of listA) {
      let bestIdx = -1, bestDist = Infinity;
      for (let j = 0; j < listB.length; j++) {
        if (usedB.has(j)) continue;
        const b = listB[j];
        const d = Math.hypot(a.centroid[0] - b.centroid[0], a.centroid[1] - b.centroid[1]);
        if (d < bestDist) { bestDist = d; bestIdx = j; }
      }
      if (bestIdx >= 0) {
        usedB.add(bestIdx);
        pairs.push([a, listB[bestIdx]]);
      } else {
        pairs.push([a, null]);
      }
    }
    for (let j = 0; j < listB.length; j++) {
      if (!usedB.has(j)) pairs.push([null, listB[j]]);
    }

    for (const [a, b] of pairs) {
      let ptsA, ptsB;
      if (a && b) {
        let ra = [...a.poly.pts];
        let rb = [...b.poly.pts];
        if ((signedArea2D(ra) > 0) !== ccwTarget) ra.reverse();
        if ((signedArea2D(rb) > 0) !== ccwTarget) rb.reverse();
        ptsA = resampleClosedRing(ra, N);
        ptsB = alignRingShift(ptsA, resampleClosedRing(rb, N));
      } else if (a) {
        ptsA = resampleClosedRing(a.poly.pts, N);
        ptsB = ptsA.map(() => [...a.centroid]);
      } else {
        ptsB = resampleClosedRing(b.poly.pts, N);
        ptsA = ptsB.map(() => [...b.centroid]);
      }
      const morphed = ptsA.map((p, i) => [lerp(p[0], ptsB[i][0], t), lerp(p[1], ptsB[i][1], t)]);
      if (Math.abs(signedArea2D(morphed)) > 0.25) {
        out.push({ closed: true, pts: morphed, opacity: 1 });
      }
    }
    return out;
  };

  const outers = morphGroup(clsA.outers, clsB.outers, true);
  const holes = morphGroup(clsA.holes, clsB.holes, false);
  return polyToShapeData([...outers, ...holes]);
}

registerShapeMorphFn(morphShapeData);

// --- Ear-Clipping + Hole-Bridging + Longest-Edge Mesh Refinement ---

function normalizeOrientationsAndGroup(polys) {
  const closed = polys.filter((p) => p.closed && p.pts.length >= 3 && Math.abs(signedArea2D(p.pts)) > 0.5);
  const nodes = closed.map((p, i) => ({
    pts: p.pts.map((pt) => [pt[0], pt[1]]),
    area: Math.abs(signedArea2D(p.pts)),
    parent: -1,
    depth: 0,
  }));

  // Determine immediate parent for each ring
  for (let i = 0; i < nodes.length; i++) {
    let bestParent = -1;
    let bestArea = Infinity;
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      if (nodes[j].area > nodes[i].area && pointInRing2D(nodes[i].pts[0], nodes[j].pts)) {
        if (nodes[j].area < bestArea) {
          bestArea = nodes[j].area;
          bestParent = j;
        }
      }
    }
    nodes[i].parent = bestParent;
  }

  // Compute depth
  for (let i = 0; i < nodes.length; i++) {
    let d = 0, p = nodes[i].parent;
    while (p >= 0 && d < 32) {
      d++;
      p = nodes[p].parent;
    }
    nodes[i].depth = d;
    const wantCCW = d % 2 === 0;
    const isCCW = signedArea2D(nodes[i].pts) > 0;
    if (isCCW !== wantCCW) nodes[i].pts.reverse();
  }

  // Group each outer ring (even depth) with its direct child holes (depth + 1)
  const groups = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].depth % 2 === 0) {
      const holes = [];
      for (let j = 0; j < nodes.length; j++) {
        if (nodes[j].parent === i && nodes[j].depth === nodes[i].depth + 1) {
          holes.push(nodes[j].pts);
        }
      }
      groups.push({ outer: nodes[i].pts, holes });
    }
  }
  return { groups, normalizedLoops: nodes.map((n) => ({ closed: true, pts: n.pts, isHole: n.depth % 2 === 1 })) };
}

function pointInTriangle2D(p, a, b, c) {
  const cross1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const cross2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const cross3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return cross1 >= -1e-6 && cross2 >= -1e-6 && cross3 >= -1e-6;
}

function bridgeHoles(outer, holes) {
  let loop = outer.map((p) => [p[0], p[1]]);
  if (!holes || holes.length === 0) return loop;

  // Sort holes by rightmost X descending
  const sortedHoles = holes
    .map((h) => {
      let maxIdx = 0;
      for (let i = 1; i < h.length; i++) {
        if (h[i][0] > h[maxIdx][0]) maxIdx = i;
      }
      return { pts: h, maxIdx, maxX: h[maxIdx][0] };
    })
    .sort((a, b) => b.maxX - a.maxX);

  for (const hole of sortedHoles) {
    const hPts = hole.pts;
    const hIdx = hole.maxIdx;
    const M = hPts[hIdx];

    // Ray cast +X from M against all edges of `loop`
    let bestT = Infinity;
    let bestEdgeIdx = -1;
    let bestX = Infinity;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      if ((a[1] <= M[1] && b[1] > M[1]) || (b[1] <= M[1] && a[1] > M[1])) {
        const t = (M[1] - a[1]) / (b[1] - a[1]);
        const ix = a[0] + t * (b[0] - a[0]);
        if (ix >= M[0] - 1e-6 && ix < bestT) {
          bestT = ix;
          bestEdgeIdx = i;
          bestX = ix;
        }
      } else if (Math.abs(a[1] - M[1]) < 1e-6 && a[0] >= M[0] - 1e-6 && a[0] < bestT) {
        bestT = a[0];
        bestEdgeIdx = i;
        bestX = a[0];
      }
    }
    if (bestEdgeIdx < 0) continue;

    const a = loop[bestEdgeIdx];
    const b = loop[(bestEdgeIdx + 1) % loop.length];
    let P_idx = a[0] >= b[0] ? bestEdgeIdx : (bestEdgeIdx + 1) % loop.length;
    const P = loop[P_idx];
    const I = [bestX, M[1]];

    // Check if any reflex vertex of `loop` lies inside triangle (M, I, P)
    let bestAngle = Infinity;
    let candIdx = P_idx;
    for (let i = 0; i < loop.length; i++) {
      const v = loop[i];
      if (v[0] < M[0] - 1e-6) continue;
      if (i === P_idx) continue;
      if (pointInTriangle2D(v, M, I, P)) {
        const ang = Math.abs(Math.atan2(v[1] - M[1], v[0] - M[0]));
        if (ang < bestAngle) {
          bestAngle = ang;
          candIdx = i;
        }
      }
    }

    // Splice hole into loop at candIdx <-> hIdx
    const before = loop.slice(0, candIdx + 1);
    const holeSeq = [];
    for (let k = 0; k <= hPts.length; k++) {
      holeSeq.push([...hPts[(hIdx + k) % hPts.length]]);
    }
    const after = [[...loop[candIdx]], ...loop.slice(candIdx + 1)];
    loop = [...before, ...holeSeq, ...after];
  }

  return loop;
}

function earClipSimplePolygon(poly) {
  const n = poly.length;
  if (n < 3) return [];
  const indices = Array.from({ length: n }, (_, i) => i);
  const tris = [];

  const isEar = (prevIdx, curIdx, nextIdx) => {
    const a = poly[prevIdx], b = poly[curIdx], c = poly[nextIdx];
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross <= 1e-8) return false;
    for (const testIdx of indices) {
      if (testIdx === prevIdx || testIdx === curIdx || testIdx === nextIdx) continue;
      const p = poly[testIdx];
      // Skip duplicate bridge vertices at exact same coordinates
      if (
        (Math.abs(p[0] - a[0]) < 1e-6 && Math.abs(p[1] - a[1]) < 1e-6) ||
        (Math.abs(p[0] - b[0]) < 1e-6 && Math.abs(p[1] - b[1]) < 1e-6) ||
        (Math.abs(p[0] - c[0]) < 1e-6 && Math.abs(p[1] - c[1]) < 1e-6)
      ) continue;
      if (pointInTriangle2D(p, a, b, c)) return false;
    }
    return true;
  };

  let guard = 0;
  let i = 0;
  while (indices.length > 3 && guard < n * n + 100) {
    guard++;
    const m = indices.length;
    const prevIdx = indices[(i - 1 + m) % m];
    const curIdx = indices[i % m];
    const nextIdx = indices[(i + 1) % m];
    if (isEar(prevIdx, curIdx, nextIdx)) {
      tris.push([prevIdx, curIdx, nextIdx]);
      indices.splice(i % m, 1);
      i = i % indices.length;
    } else {
      i = (i + 1) % m;
    }
  }
  if (indices.length === 3) {
    tris.push([indices[0], indices[1], indices[2]]);
  }
  return tris;
}

/**
 * Refines triangle mesh via longest-edge midpoint splitting (Rivara / conforming edge split)
 * so large flat faces get dense interior vertices for smooth 3D bending, twisting, and Puppet Pins!
 */
function refineTriMesh(vertices, tris, maxEdgeLen = 28, maxPasses = 3) {
  let curTris = tris;
  for (let pass = 0; pass < maxPasses; pass++) {
    const edgeMid = new Map();
    const edgeKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
    let splitAny = false;

    const getMid = (a, b) => {
      const k = edgeKey(a, b);
      if (edgeMid.has(k)) return edgeMid.get(k);
      const va = vertices[a], vb = vertices[b];
      if (Math.hypot(vb[0] - va[0], vb[1] - va[1]) <= maxEdgeLen) return -1;
      const idx = vertices.length;
      vertices.push([(va[0] + vb[0]) * 0.5, (va[1] + vb[1]) * 0.5]);
      edgeMid.set(k, idx);
      splitAny = true;
      return idx;
    };

    // First mark long edges
    for (const [a, b, c] of curTris) {
      const lab = Math.hypot(vertices[b][0] - vertices[a][0], vertices[b][1] - vertices[a][1]);
      const lbc = Math.hypot(vertices[c][0] - vertices[b][0], vertices[c][1] - vertices[b][1]);
      const lca = Math.hypot(vertices[a][0] - vertices[c][0], vertices[a][1] - vertices[c][1]);
      if (lab > maxEdgeLen) getMid(a, b);
      if (lbc > maxEdgeLen) getMid(b, c);
      if (lca > maxEdgeLen) getMid(c, a);
    }
    if (!splitAny) break;

    const nextTris = [];
    for (const [a, b, c] of curTris) {
      const mab = edgeMid.get(edgeKey(a, b)) ?? -1;
      const mbc = edgeMid.get(edgeKey(b, c)) ?? -1;
      const mca = edgeMid.get(edgeKey(c, a)) ?? -1;
      const cnt = (mab >= 0 ? 1 : 0) + (mbc >= 0 ? 1 : 0) + (mca >= 0 ? 1 : 0);

      if (cnt === 0) {
        nextTris.push([a, b, c]);
      } else if (cnt === 3) {
        nextTris.push([a, mab, mca], [mab, b, mbc], [mca, mbc, c], [mab, mbc, mca]);
      } else if (cnt === 1) {
        if (mab >= 0) nextTris.push([a, mab, c], [mab, b, c]);
        else if (mbc >= 0) nextTris.push([a, b, mbc], [a, mbc, c]);
        else nextTris.push([a, b, mca], [mca, b, c]);
      } else {
        // 2 split edges: split into 3 triangles
        if (mab >= 0 && mbc >= 0) nextTris.push([mab, b, mbc], [a, mab, mbc], [a, mbc, c]);
        else if (mbc >= 0 && mca >= 0) nextTris.push([mbc, c, mca], [a, b, mbc], [a, mbc, mca]);
        else nextTris.push([a, mab, mca], [mab, b, c], [mab, c, mca]);
      }
    }
    curTris = nextTris;
    if (curTris.length > 8500) break;
  }
  return curTris;
}

/**
 * Triangulates arbitrary 2D closed polylines (with concave contours and holes)
 * into clean 2D vertices + triangle indices + normalized boundary loops for 3D extrusion.
 */
export function triangulatePolygons(polys, { maxEdgeLen = 28, refinePasses = 3 } = {}) {
  const { groups, normalizedLoops } = normalizeOrientationsAndGroup(polys);
  const vertices = [];
  const indices = [];

  for (const grp of groups) {
    const bridged = bridgeHoles(grp.outer, grp.holes);
    const localTris = earClipSimplePolygon(bridged);
    if (localTris.length === 0) continue;

    // Weld identical vertex coordinates inside this group so refinement splits shared edges seamlessly
    const localVerts = [];
    const remap = new Array(bridged.length);
    const coordMap = new Map();
    for (let i = 0; i < bridged.length; i++) {
      const k = `${Math.round(bridged[i][0] * 1000)}:${Math.round(bridged[i][1] * 1000)}`;
      if (coordMap.has(k)) {
        remap[i] = coordMap.get(k);
      } else {
        const idx = localVerts.length;
        localVerts.push([bridged[i][0], bridged[i][1]]);
        coordMap.set(k, idx);
        remap[i] = idx;
      }
    }
    let cleanTris = [];
    for (const [a, b, c] of localTris) {
      const ia = remap[a], ib = remap[b], ic = remap[c];
      if (ia !== ib && ib !== ic && ic !== ia) {
        cleanTris.push([ia, ib, ic]);
      }
    }
    if (refinePasses > 0 && maxEdgeLen > 0) {
      cleanTris = refineTriMesh(localVerts, cleanTris, maxEdgeLen, refinePasses);
    }

    const baseOffset = vertices.length;
    for (const v of localVerts) vertices.push(v);
    for (const [a, b, c] of cleanTris) {
      indices.push(baseOffset + a, baseOffset + b, baseOffset + c);
    }
  }

  return {
    vertices,
    indices,
    loops: normalizedLoops,
    bbox: computePolysBBox(normalizedLoops),
  };
}
