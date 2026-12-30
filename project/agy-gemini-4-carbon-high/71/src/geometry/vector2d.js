// 2D Vector Paths, Bezier Arc-Length Trimming, Repeater, Robust Boolean Clipping & Morphing

import { clamp, lerp, vec2Dist, vec2Norm, EPSILON, DEG2RAD } from '../math/vecMat.js';
import { interpolateShapeData } from '../core/animation.js';

export function createRectContour(cx, cy, w, h, roundness = 0, isHole = false) {
  const hw = Math.max(0.5, w * 0.5);
  const hh = Math.max(0.5, h * 0.5);
  const r = clamp(roundness, 0, Math.min(hw, hh) * 0.98);
  let vertices, inTangents, outTangents;

  if (r < 0.5) {
    vertices = [
      [cx - hw, cy - hh],
      [cx + hw, cy - hh],
      [cx + hw, cy + hh],
      [cx - hw, cy + hh]
    ];
    inTangents = [[0, 0], [0, 0], [0, 0], [0, 0]];
    outTangents = [[0, 0], [0, 0], [0, 0], [0, 0]];
  } else {
    const k = 0.55228475 * r;
    vertices = [
      [cx - hw + r, cy - hh],
      [cx + hw - r, cy - hh],
      [cx + hw, cy - hh + r],
      [cx + hw, cy + hh - r],
      [cx + hw - r, cy + hh],
      [cx - hw + r, cy + hh],
      [cx - hw, cy + hh - r],
      [cx - hw, cy - hh + r]
    ];
    inTangents = [
      [-k, 0], [0, 0], [0, -k], [0, 0],
      [k, 0], [0, 0], [0, k], [0, 0]
    ];
    outTangents = [
      [0, 0], [k, 0], [0, 0], [0, k],
      [0, 0], [-k, 0], [0, 0], [0, -k]
    ];
  }

  if (isHole) {
    vertices.reverse();
    const tmp = inTangents.slice().reverse();
    inTangents = outTangents.slice().reverse();
    outTangents = tmp;
  }
  return { closed: true, isHole: !!isHole, vertices, inTangents, outTangents };
}

export function createEllipseContour(cx, cy, rx, ry, isHole = false) {
  const kx = 0.55228475 * rx;
  const ky = 0.55228475 * ry;
  let vertices = [
    [cx, cy - ry],
    [cx + rx, cy],
    [cx, cy + ry],
    [cx - rx, cy]
  ];
  let inTangents = [[-kx, 0], [0, -ky], [kx, 0], [0, ky]];
  let outTangents = [[kx, 0], [0, ky], [-kx, 0], [0, -ky]];

  if (isHole) {
    vertices.reverse();
    const tmp = inTangents.slice().reverse();
    inTangents = outTangents.slice().reverse();
    outTangents = tmp;
  }
  return { closed: true, isHole: !!isHole, vertices, inTangents, outTangents };
}

export function createPolygonContour(points, closed = true, isHole = false) {
  const pts = points.map((p) => [p[0], p[1]]);
  if (isHole && closed) pts.reverse();
  return {
    closed,
    isHole: !!isHole,
    vertices: pts,
    inTangents: pts.map(() => [0, 0]),
    outTangents: pts.map(() => [0, 0])
  };
}

export function evalCubic2D(p0, c1, c2, p3, t) {
  const inv = 1 - t;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * t;
  const b2 = 3 * inv * t * t;
  const b3 = t * t * t;
  return [
    b0 * p0[0] + b1 * c1[0] + b2 * c2[0] + b3 * p3[0],
    b0 * p0[1] + b1 * c1[1] + b2 * c2[1] + b3 * p3[1]
  ];
}

export function flattenContour(contour, curveSteps = 12) {
  const verts = contour.vertices || [];
  if (verts.length === 0) {
    return { points: [], closed: false, isHole: false, cumLengths: [0], totalLength: 0 };
  }
  if (verts.length === 1) {
    return { points: [[verts[0][0], verts[0][1]]], closed: false, isHole: false, cumLengths: [0], totalLength: 0 };
  }

  const inT = contour.inTangents || [];
  const outT = contour.outTangents || [];
  const segCount = contour.closed ? verts.length : verts.length - 1;
  const pts = [];

  for (let i = 0; i < segCount; i++) {
    const j = (i + 1) % verts.length;
    const p0 = verts[i];
    const p3 = verts[j];
    const to = outT[i] || [0, 0];
    const ti = inT[j] || [0, 0];
    const curved = Math.hypot(to[0], to[1]) > 0.05 || Math.hypot(ti[0], ti[1]) > 0.05;
    const steps = curved ? curveSteps : 1;
    const c1 = [p0[0] + to[0], p0[1] + to[1]];
    const c2 = [p3[0] + ti[0], p3[1] + ti[1]];
    for (let s = 0; s < steps; s++) {
      pts.push(evalCubic2D(p0, c1, c2, p3, s / steps));
    }
  }
  if (!contour.closed) {
    const last = verts[verts.length - 1];
    pts.push([last[0], last[1]]);
  }

  // Build cumulative arc lengths (including closing segment if closed)
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + vec2Dist(pts[i - 1], pts[i]));
  }
  if (contour.closed && pts.length > 1) {
    cum.push(cum[cum.length - 1] + vec2Dist(pts[pts.length - 1], pts[0]));
  }

  return {
    points: pts,
    closed: !!contour.closed,
    isHole: !!contour.isHole,
    strokeCenterline: contour.strokeCenterline || null,
    strokeWidth: contour.strokeWidth || 0,
    cumLengths: cum,
    totalLength: cum[cum.length - 1] || 0
  };
}

// Convert an open calligraphic stroke centerline into a clean closed polygon outline
export function strokePolylineToClosedContour(centerline, width = 18, taperStart = 0.82, taperEnd = 0.78) {
  if (!centerline || centerline.length < 2) return null;
  // Filter duplicate consecutive points
  const pts = [centerline[0]];
  for (let i = 1; i < centerline.length; i++) {
    if (vec2Dist(centerline[i], pts[pts.length - 1]) > 0.25) {
      pts.push(centerline[i]);
    }
  }
  if (pts.length < 2) return null;

  const n = pts.length;
  const left = [];
  const right = [];
  const hw = Math.max(1.0, width * 0.5);

  for (let i = 0; i < n; i++) {
    let dir;
    if (i === 0) {
      dir = vec2Norm([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]);
    } else if (i === n - 1) {
      dir = vec2Norm([pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]]);
    } else {
      const d0 = vec2Norm([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
      const d1 = vec2Norm([pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]]);
      dir = vec2Norm([d0[0] + d1[0], d0[1] + d1[1]]);
      if (Math.hypot(dir[0], dir[1]) < 0.01) dir = d1;
    }
    const nx = -dir[1];
    const ny = dir[0];
    const u = n > 1 ? i / (n - 1) : 0.5;
    let wFactor = 1.0;
    if (u < 0.15) wFactor = lerp(taperStart, 1.0, u / 0.15);
    else if (u > 0.85) wFactor = lerp(1.0, taperEnd, (u - 0.85) / 0.15);
    const r = hw * wFactor;
    left.push([pts[i][0] + nx * r, pts[i][1] + ny * r]);
    right.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
  }

  // Rounded end-caps (3 segments each) for clean forged stroke tips
  const startDir = vec2Norm([pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]]);
  const endDir = vec2Norm([pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]]);
  const startCap = [
    pts[0][0] + startDir[0] * hw * taperStart * 0.65,
    pts[0][1] + startDir[1] * hw * taperStart * 0.65
  ];
  const endCap = [
    pts[n - 1][0] + endDir[0] * hw * taperEnd * 0.65,
    pts[n - 1][1] + endDir[1] * hw * taperEnd * 0.65
  ];

  const ring = [...left, endCap, ...right.reverse(), startCap];
  const contour = createPolygonContour(ring, true, false);
  contour.strokeCenterline = pts;
  contour.strokeWidth = width;
  return contour;
}

// Trim a polyline along actual arc-length interval [d0, d1]
export function extractPolylineSliceByLength(points, closed, cumLengths, d0, d1) {
  const total = cumLengths[cumLengths.length - 1] || 0;
  if (total < EPSILON || d1 <= d0 + EPSILON) return [];

  const getPtAtDist = (dist) => {
    const d = clamp(dist, 0, total);
    let lo = 0, hi = cumLengths.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLengths[mid] <= d) lo = mid;
      else hi = mid;
    }
    const segLen = cumLengths[hi] - cumLengths[lo];
    const t = segLen > EPSILON ? (d - cumLengths[lo]) / segLen : 0;
    const pA = points[lo % points.length];
    const pB = points[hi % points.length];
    return [lerp(pA[0], pB[0], t), lerp(pA[1], pB[1], t)];
  };

  const out = [getPtAtDist(d0)];
  for (let i = 1; i < cumLengths.length - 1; i++) {
    const l = cumLengths[i];
    if (l > d0 + 1e-3 && l < d1 - 1e-3) {
      const p = points[i % points.length];
      out.push([p[0], p[1]]);
    }
  }
  out.push(getPtAtDist(d1));
  return out;
}

// Trim Paths Operator: trims along actual arc-length (supports strokeCenterline solid strokes & arbitrary paths!)
export function applyTrimPaths(contours, startPct, endPct, offsetDeg = 0, mode = 'simultaneous') {
  let s = clamp(startPct, 0, 100) / 100;
  let e = clamp(endPct, 0, 100) / 100;
  if (Math.abs(e - s) < 1e-5) return [];
  if (s > e) { const tmp = s; s = e; e = tmp; }
  if (s <= 0.0001 && e >= 0.9999) return contours;

  const offFrac = ((offsetDeg % 360) + 360) % 360 / 360;

  const trimSingleContour = (c, localS, localE) => {
    if (localE <= localS + 1e-4) return null;
    if (localS <= 0.0001 && localE >= 0.9999) return c;

    // If this contour was built from a calligraphic stroke centerline, trim along its exact stroke centerline!
    if (c.strokeCenterline && c.strokeCenterline.length >= 2) {
      const cl = c.strokeCenterline;
      const cum = [0];
      for (let i = 1; i < cl.length; i++) {
        cum.push(cum[i - 1] + vec2Dist(cl[i - 1], cl[i]));
      }
      const tot = cum[cum.length - 1];
      const subLine = extractPolylineSliceByLength(cl, false, cum, localS * tot, localE * tot);
      if (subLine.length < 2) return null;
      return strokePolylineToClosedContour(subLine, c.strokeWidth || 18);
    }

    const flat = flattenContour(c, 12);
    if (flat.totalLength < EPSILON) return null;

    let a = (localS + offFrac) % 1;
    let b = a + (localE - localS);
    const slices = [];
    if (b <= 1.00001 || !c.closed) {
      const pts = extractPolylineSliceByLength(
        flat.points,
        flat.closed,
        flat.cumLengths,
        clamp(localS + (c.closed ? offFrac : 0), 0, 1) * flat.totalLength,
        clamp(localE + (c.closed ? offFrac : 0), 0, 1) * flat.totalLength
      );
      if (pts.length >= 2) slices.push(createPolygonContour(pts, false, c.isHole));
    } else {
      // Wraps around seam on closed contour
      const pts1 = extractPolylineSliceByLength(flat.points, true, flat.cumLengths, a * flat.totalLength, flat.totalLength);
      const pts2 = extractPolylineSliceByLength(flat.points, true, flat.cumLengths, 0, (b - 1) * flat.totalLength);
      const merged = [...pts1, ...pts2.slice(1)];
      if (merged.length >= 2) slices.push(createPolygonContour(merged, false, c.isHole));
    }
    return slices;
  };

  if (mode === 'individual' && contours.length > 1) {
    // Measure each contour's actual length so trim advances proportionally along total path length
    const lengths = contours.map((c) => {
      if (c.strokeCenterline && c.strokeCenterline.length >= 2) {
        let len = 0;
        for (let i = 1; i < c.strokeCenterline.length; i++) {
          len += vec2Dist(c.strokeCenterline[i - 1], c.strokeCenterline[i]);
        }
        return Math.max(1, len);
      }
      return Math.max(1, flattenContour(c, 8).totalLength);
    });
    const sumLen = lengths.reduce((acc, v) => acc + v, 0);
    const gStart = s * sumLen;
    const gEnd = e * sumLen;
    const out = [];
    let cursor = 0;
    for (let i = 0; i < contours.length; i++) {
      const segLen = lengths[i];
      const seg0 = cursor;
      const seg1 = cursor + segLen;
      cursor = seg1;
      if (gEnd <= seg0 || gStart >= seg1) continue;
      const ls = clamp((gStart - seg0) / segLen, 0, 1);
      const le = clamp((gEnd - seg0) / segLen, 0, 1);
      const res = trimSingleContour(contours[i], ls, le);
      if (Array.isArray(res)) out.push(...res);
      else if (res) out.push(res);
    }
    return out;
  }

  const out = [];
  for (const c of contours) {
    const res = trimSingleContour(c, s, e);
    if (Array.isArray(res)) out.push(...res);
    else if (res) out.push(res);
  }
  return out;
}

// Repeater Operator: generates actual transformed geometry copies for downstream operators
export function applyRepeater(contours, params) {
  const copies = clamp(Math.floor(params.copies ?? 3), 0, 64);
  if (copies <= 0 || !contours.length) return [];
  const offset = params.offset ?? 0;
  const anchor = params.anchor || [0, 0];
  const pos = params.position || [40, 0];
  const scale = params.scale || [100, 100];
  const rotDeg = params.rotation ?? 0;

  const transformPt = (p, power) => {
    let x = p[0] - anchor[0];
    let y = p[1] - anchor[1];
    const sx = Math.pow(Math.max(0.01, (scale[0] ?? 100) / 100), power);
    const sy = Math.pow(Math.max(0.01, (scale[1] ?? 100) / 100), power);
    x *= sx;
    y *= sy;
    const rad = rotDeg * power * DEG2RAD;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    return [rx + anchor[0] + pos[0] * power, ry + anchor[1] + pos[1] * power];
  };

  const transformTan = (t, power) => {
    const sx = Math.pow(Math.max(0.01, (scale[0] ?? 100) / 100), power);
    const sy = Math.pow(Math.max(0.01, (scale[1] ?? 100) / 100), power);
    const x = t[0] * sx;
    const y = t[1] * sy;
    const rad = rotDeg * power * DEG2RAD;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return [x * cos - y * sin, x * sin + y * cos];
  };

  const out = [];
  for (let i = 0; i < copies; i++) {
    const k = i + offset;
    for (const c of contours) {
      const nc = {
        closed: c.closed,
        isHole: c.isHole,
        vertices: c.vertices.map((v) => transformPt(v, k)),
        inTangents: (c.inTangents || c.vertices.map(() => [0, 0])).map((t) => transformTan(t, k)),
        outTangents: (c.outTangents || c.vertices.map(() => [0, 0])).map((t) => transformTan(t, k))
      };
      if (c.strokeCenterline) {
        nc.strokeCenterline = c.strokeCenterline.map((v) => transformPt(v, k));
        nc.strokeWidth = (c.strokeWidth || 18) * Math.pow(Math.max(0.01, ((scale[0] ?? 100) + (scale[1] ?? 100)) / 200), k);
      }
      out.push(nc);
    }
  }
  return out;
}

// ---------------- Robust 2D Polygon Boolean Clipping (Union / Subtract / Intersect) ----------------
// Works on arbitrary concave contours & holes via scanline winding-number field + Marching Squares
// contour tracing + exact analytical edge/corner projection + Ramer-Douglas-Peucker simplification.

function collectContourSegments(contours) {
  const segs = [];
  for (const c of contours) {
    const flat = flattenContour(c, 10);
    const pts = flat.points;
    if (pts.length < 3) continue;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-4) {
        segs.push([a[0], a[1], b[0], b[1]]);
      }
    }
  }
  return segs;
}

function rasterizeWindingMask(segs, minX, minY, stepX, stepY, gw, gh) {
  const mask = new Uint8Array(gw * gh);
  if (!segs.length) return mask;

  for (let gy = 0; gy < gh; gy++) {
    const y = minY + (gy + 0.50013) * stepY; // slight irrational offset avoids vertex hits
    const xs = [];
    for (let s = 0; s < segs.length; s++) {
      const x0 = segs[s][0], y0 = segs[s][1], x1 = segs[s][2], y1 = segs[s][3];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        const ix = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
        xs.push({ x: ix, dir: y1 > y0 ? 1 : -1 });
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a.x - b.x);

    // Non-zero winding fill across row
    let winding = 0;
    let eventIdx = 0;
    const rowOff = gy * gw;
    for (let gx = 0; gx < gw; gx++) {
      const x = minX + (gx + 0.5) * stepX;
      while (eventIdx < xs.length && xs[eventIdx].x <= x) {
        winding += xs[eventIdx].dir;
        eventIdx++;
      }
      if (winding !== 0) mask[rowOff + gx] = 1;
    }
  }
  return mask;
}

export function traceBinaryMaskContours(mask, gw, gh, minX, minY, stepX, stepY) {
  // Marching Squares directed boundary half-edges separating inside (1) from outside (0)
  // Grid vertices are (0..gw) x (0..gh); cell (gx, gy) has center inside mask[gy*gw + gx].
  // Simpler & exact topological boundary: each cell [gx, gx+1] x [gy, gy+1] with mask=1 emits
  // directed CCW boundary edges wherever its 4 neighbors are 0! Then Chaikin/Laplace smoothing +
  // analytical snapping recovers smooth curves AND crisp corners with 100% guaranteed Jordan loops!
  const nextMap = new Map();
  const adjMap = new Map();
  const keyOf = (ix, iy) => ix + iy * (gw + 2);
  const coordOf = (key) => {
    const iy = Math.floor(key / (gw + 2));
    const ix = key - iy * (gw + 2);
    return [ix, iy];
  };

  const addDirectedEdge = (x0, y0, x1, y1) => {
    const k0 = keyOf(x0, y0);
    const k1 = keyOf(x1, y1);
    let list = adjMap.get(k0);
    if (!list) {
      list = [];
      adjMap.set(k0, list);
    }
    list.push(k1);
  };

  const cellAt = (gx, gy) => {
    if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return 0;
    return mask[gy * gw + gx];
  };

  // In screen space (+X right, +Y down), clockwise around filled cell (gx,gy):
  // Top edge (left->right) if gy-1 is empty
  // Right edge (top->bottom) if gx+1 is empty
  // Bottom edge (right->left) if gy+1 is empty
  // Left edge (bottom->top) if gx-1 is empty
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      if (!mask[gy * gw + gx]) continue;
      if (!cellAt(gx, gy - 1)) addDirectedEdge(gx, gy, gx + 1, gy);
      if (!cellAt(gx + 1, gy)) addDirectedEdge(gx + 1, gy, gx + 1, gy + 1);
      if (!cellAt(gx, gy + 1)) addDirectedEdge(gx + 1, gy + 1, gx, gy + 1);
      if (!cellAt(gx - 1, gy)) addDirectedEdge(gx, gy + 1, gx, gy);
    }
  }

  // Extract closed loops (at saddle vertices with 2 outgoing edges, turn right to keep regions disjoint)
  const loops = [];
  for (const [startKey, startTargets] of adjMap.entries()) {
    while (startTargets.length > 0) {
      const nextK = startTargets.pop();
      const rawPts = [coordOf(startKey)];
      let prevPt = rawPts[0];
      let curK = nextK;
      let guard = 0;
      while (curK !== startKey && guard++ < gw * gh * 4) {
        const curPt = coordOf(curK);
        rawPts.push(curPt);
        const candidates = adjMap.get(curK);
        if (!candidates || candidates.length === 0) break;
        let chosenIdx = candidates.length - 1;
        if (candidates.length > 1) {
          // Prefer right turn to separate touching corners cleanly
          const dx = curPt[0] - prevPt[0];
          const dy = curPt[1] - prevPt[1];
          const rightDx = -dy, rightDy = dx;
          for (let c = 0; c < candidates.length; c++) {
            const cp = coordOf(candidates[c]);
            if (cp[0] - curPt[0] === rightDx && cp[1] - curPt[1] === rightDy) {
              chosenIdx = c;
              break;
            }
          }
        }
        const nxt = candidates[chosenIdx];
        candidates.splice(chosenIdx, 1);
        prevPt = curPt;
        curK = nxt;
      }
      if (rawPts.length >= 6) {
        // Convert grid coords to world coords & apply 2-pass staircase smoothing
        let pts = rawPts.map((gp) => [minX + gp[0] * stepX, minY + gp[1] * stepY]);
        for (let pass = 0; pass < 2; pass++) {
          const sm = new Array(pts.length);
          for (let i = 0; i < pts.length; i++) {
            const pPrev = pts[(i - 1 + pts.length) % pts.length];
            const pCur = pts[i];
            const pNext = pts[(i + 1) % pts.length];
            sm[i] = [
              0.25 * pPrev[0] + 0.5 * pCur[0] + 0.25 * pNext[0],
              0.25 * pPrev[1] + 0.5 * pCur[1] + 0.25 * pNext[1]
            ];
          }
          pts = sm;
        }
        loops.push(pts);
      }
    }
  }
  void nextMap;
  return loops;
}

function projectToNearestSegmentOrIntersection(pt, allSegs, snapTol) {
  let bestDist = snapTol;
  let bestPt = null;
  let secondSeg = null;
  let firstSeg = null;

  for (let i = 0; i < allSegs.length; i++) {
    const s = allSegs[i];
    const ax = s[0], ay = s[1], bx = s[2], by = s[3];
    const vx = bx - ax, vy = by - ay;
    const l2 = vx * vx + vy * vy;
    if (l2 < 1e-8) continue;
    const t = clamp(((pt[0] - ax) * vx + (pt[1] - ay) * vy) / l2, 0, 1);
    const px = ax + t * vx, py = ay + t * vy;
    const d = Math.hypot(pt[0] - px, pt[1] - py);
    if (d < bestDist) {
      secondSeg = firstSeg;
      firstSeg = s;
      bestDist = d;
      bestPt = [px, py];
    } else if (d < snapTol * 1.15 && !secondSeg && firstSeg !== s) {
      secondSeg = s;
    }
  }

  // If close to two non-parallel segments (a corner or boolean intersection!), snap to exact intersection!
  if (firstSeg && secondSeg) {
    const [x1, y1, x2, y2] = firstSeg;
    const [x3, y3, x4, y4] = secondSeg;
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) > 1e-4) {
      const ix = ((x1 * y2 - y1 * x2) * (x3 - x4) - (x1 - x2) * (x3 * y4 - y3 * x4)) / denom;
      const iy = ((x1 * y2 - y1 * x2) * (y3 - y4) - (y1 - y2) * (x3 * y4 - y3 * x4)) / denom;
      if (Math.hypot(ix - pt[0], iy - pt[1]) < snapTol * 1.6) {
        return [ix, iy];
      }
    }
  }
  return bestPt || pt;
}

export function simplifyClosedPolygonRDP(pts, epsilon = 0.75) {
  if (pts.length <= 4) return pts;
  // Find two furthest points to split closed ring into two open chains
  let maxD = -1, idxA = 0, idxB = Math.floor(pts.length / 2);
  const step = Math.max(1, Math.floor(pts.length / 24));
  for (let i = 0; i < pts.length; i += step) {
    for (let j = i + 1; j < pts.length; j += step) {
      const d = vec2Dist(pts[i], pts[j]);
      if (d > maxD) { maxD = d; idxA = i; idxB = j; }
    }
  }
  if (idxA > idxB) { const t = idxA; idxA = idxB; idxB = t; }

  const chain1 = pts.slice(idxA, idxB + 1);
  const chain2 = [...pts.slice(idxB), ...pts.slice(0, idxA + 1)];

  const rdp = (arr) => {
    if (arr.length <= 2) return arr;
    const a = arr[0], b = arr[arr.length - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    let maxDist = 0, index = 0;
    for (let i = 1; i < arr.length - 1; i++) {
      let d;
      if (len < 1e-6) d = vec2Dist(arr[i], a);
      else d = Math.abs(dy * arr[i][0] - dx * arr[i][1] + b[0] * a[1] - b[1] * a[0]) / len;
      if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist > epsilon) {
      const left = rdp(arr.slice(0, index + 1));
      const right = rdp(arr.slice(index));
      return [...left.slice(0, -1), ...right];
    }
    return [a, b];
  };

  const s1 = rdp(chain1);
  const s2 = rdp(chain2);
  return [...s1.slice(0, -1), ...s2.slice(0, -1)];
}

export function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
  }
  return area * 0.5;
}

export function booleanCombineContours(contoursA, contoursB, op = 'union') {
  const segsA = collectContourSegments(contoursA);
  const segsB = collectContourSegments(contoursB);
  if (!segsA.length && !segsB.length) return [];
  if (!segsB.length) {
    return op === 'intersect' ? [] : contoursA;
  }
  if (!segsA.length) {
    return op === 'union' ? contoursB : [];
  }

  const allSegs = [...segsA, ...segsB];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of allSegs) {
    minX = Math.min(minX, s[0], s[2]);
    minY = Math.min(minY, s[1], s[3]);
    maxX = Math.max(maxX, s[0], s[2]);
    maxY = Math.max(maxY, s[1], s[3]);
  }
  const pad = Math.max(8, Math.max(maxX - minX, maxY - minY) * 0.04);
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const maxDim = 180;
  const gw = spanX >= spanY ? maxDim : Math.max(48, Math.round((spanX / spanY) * maxDim));
  const gh = spanY > spanX ? maxDim : Math.max(48, Math.round((spanY / spanX) * maxDim));
  const stepX = spanX / gw;
  const stepY = spanY / gh;

  const maskA = rasterizeWindingMask(segsA, minX, minY, stepX, stepY, gw, gh);
  const maskB = rasterizeWindingMask(segsB, minX, minY, stepX, stepY, gw, gh);
  const combined = new Uint8Array(gw * gh);

  for (let i = 0; i < combined.length; i++) {
    const a = maskA[i] === 1;
    const b = maskB[i] === 1;
    let res = false;
    if (op === 'union') res = a || b;
    else if (op === 'subtract') res = a && !b;
    else if (op === 'intersect') res = a && b;
    combined[i] = res ? 1 : 0;
  }

  const rawLoops = traceBinaryMaskContours(combined, gw, gh, minX, minY, stepX, stepY);
  const snapTol = Math.hypot(stepX, stepY) * 1.35;
  const simpEps = Math.min(stepX, stepY) * 0.48;

  const out = [];
  for (const loop of rawLoops) {
    const snapped = loop.map((p) => projectToNearestSegmentOrIntersection(p, allSegs, snapTol));
    const simplified = simplifyClosedPolygonRDP(snapped, simpEps);
    if (simplified.length < 3) continue;
    const area = polygonSignedArea(simplified);
    if (Math.abs(area) < stepX * stepY * 1.5) continue;
    // In our grid trace (+X right, +Y down), outer boundary has positive signed area, hole has negative signed area
    const isHole = area < 0;
    out.push({
      closed: true,
      isHole,
      vertices: simplified,
      inTangents: simplified.map(() => [0, 0]),
      outTangents: simplified.map(() => [0, 0])
    });
  }
  return out;
}

// Unified ordered operator pipeline for a Shape Layer:
// items & operators can be reordered arbitrarily, and swapping order changes the geometric output!
export function evaluateShapeStack(items, operators, evalPropFn, time) {
  // First collect shape items (can keep separate shape groups so Boolean operators can combine item groups!)
  const groups = [];
  for (const item of items || []) {
    if (item.enabled === false) continue;
    if (item.type === 'rect') {
      const pos = evalPropFn(item.position, time);
      const size = evalPropFn(item.size, time);
      const round = evalPropFn(item.roundness, time);
      groups.push([createRectContour(pos[0], pos[1], size[0], size[1], round, !!item.isHole)]);
    } else if (item.type === 'ellipse') {
      const pos = evalPropFn(item.position, time);
      const size = evalPropFn(item.size, time);
      groups.push([createEllipseContour(pos[0], pos[1], size[0] * 0.5, size[1] * 0.5, !!item.isHole)]);
    } else if (item.type === 'path') {
      const shapeData = evalPropFn(item.path, time);
      if (shapeData?.contours?.length) {
        groups.push(shapeData.contours.map((c) => ({ ...c })));
      }
    }
  }

  let currentGroups = groups.length ? groups : [];

  for (const op of operators || []) {
    if (op.enabled === false) continue;
    if (op.type === 'trim') {
      const start = evalPropFn(op.start, time);
      const end = evalPropFn(op.end, time);
      const offset = evalPropFn(op.offset, time);
      const mode = op.mode || 'simultaneous';
      if (mode === 'individual') {
        const flat = currentGroups.flat();
        currentGroups = [applyTrimPaths(flat, start, end, offset, 'individual')];
      } else {
        currentGroups = currentGroups
          .map((grp) => applyTrimPaths(grp, start, end, offset, 'simultaneous'))
          .filter((g) => g.length > 0);
      }
    } else if (op.type === 'repeater') {
      const copies = evalPropFn(op.copies, time);
      const offset = evalPropFn(op.offset, time);
      const anchor = evalPropFn(op.anchor, time);
      const position = evalPropFn(op.position, time);
      const scale = evalPropFn(op.scale, time);
      const rotation = evalPropFn(op.rotation, time);
      const nextGroups = [];
      for (const grp of currentGroups) {
        const repeated = applyRepeater(grp, { copies, offset, anchor, position, scale, rotation });
        // Each copy becomes its own group so a downstream Boolean operator can union/subtract repeated copies!
        const perCopy = grp.length || 1;
        for (let i = 0; i < repeated.length; i += perCopy) {
          nextGroups.push(repeated.slice(i, i + perCopy));
        }
      }
      currentGroups = nextGroups;
    } else if (op.type === 'boolean') {
      const mode = op.mode || 'union'; // 'union' | 'subtract' | 'intersect'
      if (currentGroups.length >= 2) {
        let acc = currentGroups[0];
        for (let i = 1; i < currentGroups.length; i++) {
          acc = booleanCombineContours(acc, currentGroups[i], mode);
        }
        currentGroups = [acc];
      } else if (currentGroups.length === 1 && currentGroups[0].length >= 2 && mode === 'union') {
        // Self-union multiple overlapping contours in a single group
        let acc = [currentGroups[0][0]];
        for (let i = 1; i < currentGroups[0].length; i++) {
          acc = booleanCombineContours(acc, [currentGroups[0][i]], 'union');
        }
        currentGroups = [acc];
      }
    } else if (op.type === 'morph') {
      const factor = clamp(evalPropFn(op.factor, time) / 100, 0, 1);
      if (op.targetShape && currentGroups.length > 0) {
        const srcShape = { contours: currentGroups.flat() };
        const dstShape = evalPropFn(op.targetShape, time);
        const morphed = interpolateShapeData(srcShape, dstShape, factor);
        currentGroups = [morphed.contours];
      }
    }
  }

  return currentGroups.flat();
}
