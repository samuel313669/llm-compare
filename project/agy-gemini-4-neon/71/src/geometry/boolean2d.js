// Exact Planar-Subdivision 2D Polygon Boolean Engine:
// Supports Union ('union'), Subtract ('subtract'), and Intersect ('intersect')
// on ANY two arbitrary multi-contour shapes with concavity and holes!

import { pointInContoursEvenOdd, dedupePoints } from './bezier.js';

const SNAP = 1000; // 0.001 px quantization for deterministic vertex merging
function snapPt(p) {
  return [Math.round(p[0] * SNAP) / SNAP, Math.round(p[1] * SNAP) / SNAP];
}
function ptKey(p) {
  return `${Math.round(p[0] * SNAP)},${Math.round(p[1] * SNAP)}`;
}

// Segment intersection parameters t (on AB) and u (on CD)
function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax, rY = by - ay;
  const sX = dx - cx, sY = dy - cy;
  const denom = rX * sY - rY * sX;
  const qpx = cx - ax, qpy = cy - ay;
  if (Math.abs(denom) < 1e-9) {
    // Collinear check: project endpoints onto each other
    const cross = qpx * rY - qpy * rX;
    if (Math.abs(cross) > 1e-4) return null;
    const rLen2 = rX * rX + rY * rY;
    const sLen2 = sX * sX + sY * sY;
    if (rLen2 < 1e-9 || sLen2 < 1e-9) return null;
    const tC = ((cx - ax) * rX + (cy - ay) * rY) / rLen2;
    const tD = ((dx - ax) * rX + (dy - ay) * rY) / rLen2;
    const uA = ((ax - cx) * sX + (ay - cy) * sY) / sLen2;
    const uB = ((bx - cx) * sX + (by - cy) * sY) / sLen2;
    return { collinear: true, tList: [tC, tD], uList: [uA, uB] };
  }
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return { collinear: false, t: Math.max(0, Math.min(1, t)), u: Math.max(0, Math.min(1, u)) };
  }
  return null;
}

function collectSegments(contours) {
  const segs = [];
  for (const c of contours) {
    if (c.closed === false || c.points.length < 3) continue;
    const pts = dedupePoints(c.points, 0.05, true);
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = snapPt(pts[i]);
      const b = snapPt(pts[(i + 1) % n]);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02) {
        segs.push({ a, b, cuts: [0, 1] });
      }
    }
  }
  return segs;
}

export function booleanContours(contoursA, contoursB, op = 'union') {
  if (!contoursA || contoursA.length === 0) {
    return op === 'union' ? (contoursB || []) : [];
  }
  if (!contoursB || contoursB.length === 0) {
    return op === 'intersect' ? [] : contoursA;
  }

  const segsA = collectSegments(contoursA);
  const segsB = collectSegments(contoursB);
  const allSegs = [...segsA, ...segsB];

  // Pairwise split at all crossings (including intra-shape self crossings for robustness)
  const n = allSegs.length;
  for (let i = 0; i < n; i++) {
    const s1 = allSegs[i];
    const minX1 = Math.min(s1.a[0], s1.b[0]) - 0.1, maxX1 = Math.max(s1.a[0], s1.b[0]) + 0.1;
    const minY1 = Math.min(s1.a[1], s1.b[1]) - 0.1, maxY1 = Math.max(s1.a[1], s1.b[1]) + 0.1;
    for (let j = i + 1; j < n; j++) {
      const s2 = allSegs[j];
      if (Math.max(s2.a[0], s2.b[0]) < minX1 || Math.min(s2.a[0], s2.b[0]) > maxX1) continue;
      if (Math.max(s2.a[1], s2.b[1]) < minY1 || Math.min(s2.a[1], s2.b[1]) > maxY1) continue;

      const hit = segIntersect(s1.a[0], s1.a[1], s1.b[0], s1.b[1], s2.a[0], s2.a[1], s2.b[0], s2.b[1]);
      if (!hit) continue;
      if (hit.collinear) {
        for (const t of hit.tList) if (t > 1e-5 && t < 1 - 1e-5) s1.cuts.push(t);
        for (const u of hit.uList) if (u > 1e-5 && u < 1 - 1e-5) s2.cuts.push(u);
      } else {
        if (hit.t > 1e-5 && hit.t < 1 - 1e-5) s1.cuts.push(hit.t);
        if (hit.u > 1e-5 && hit.u < 1 - 1e-5) s2.cuts.push(hit.u);
      }
    }
  }

  // Build deduplicated atomic undirected segments
  const atomicMap = new Map();
  for (const s of allSegs) {
    s.cuts.sort((x, y) => x - y);
    for (let k = 0; k < s.cuts.length - 1; k++) {
      const t0 = s.cuts[k], t1 = s.cuts[k + 1];
      if (t1 - t0 < 1e-6) continue;
      const p0 = snapPt([s.a[0] + (s.b[0] - s.a[0]) * t0, s.a[1] + (s.b[1] - s.a[1]) * t0]);
      const p1 = snapPt([s.a[0] + (s.b[0] - s.a[0]) * t1, s.a[1] + (s.b[1] - s.a[1]) * t1]);
      if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.02) continue;
      const k0 = ptKey(p0), k1 = ptKey(p1);
      if (k0 === k1) continue;
      const uKey = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
      if (!atomicMap.has(uKey)) {
        atomicMap.set(uKey, [p0, p1]);
      }
    }
  }

  const evalOp = (pt) => {
    const a = pointInContoursEvenOdd(pt, contoursA);
    const b = pointInContoursEvenOdd(pt, contoursB);
    if (op === 'union') return a || b;
    if (op === 'subtract') return a && !b;
    if (op === 'intersect') return a && b;
    return a || b;
  };

  // Filter boundary half-edges where the two sides have opposite membership in result!
  // In Y-down coords, right side of directed edge p0->p1 is (-dy, dx) (CW interior), left is (dy, -dx).
  const directedEdges = [];
  for (const [p0, p1] of atomicMap.values()) {
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const eps = Math.min(0.08, len * 0.15);
    const nx = -dy / len, ny = dx / len; // points to right in Y-down (interior of CW outer)
    const inRight = evalOp([mx + nx * eps, my + ny * eps]);
    const inLeft = evalOp([mx - nx * eps, my - ny * eps]);
    if (inRight === inLeft) continue;

    // Orient edge so interior is ALWAYS on its right side (-dy, dx) -> outer loops are CW, holes are CCW!
    if (inRight && !inLeft) {
      directedEdges.push({ from: p0, to: p1, fromKey: ptKey(p0), toKey: ptKey(p1), angle: Math.atan2(dy, dx), used: false });
    } else {
      directedEdges.push({ from: p1, to: p0, fromKey: ptKey(p1), toKey: ptKey(p0), angle: Math.atan2(-dy, -dx), used: false });
    }
  }

  // Adjacency map from vertex key -> outgoing directed edges
  const outgoing = new Map();
  for (const e of directedEdges) {
    if (!outgoing.has(e.fromKey)) outgoing.set(e.fromKey, []);
    outgoing.get(e.fromKey).push(e);
  }

  // Trace closed polygons; at multi-degree vertices pick minimal right-interior turn so holes/pinches don't tangle
  const loops = [];
  for (const startEdge of directedEdges) {
    if (startEdge.used) continue;
    const poly = [startEdge.from];
    let cur = startEdge;
    cur.used = true;
    const startKey = startEdge.fromKey;

    for (let guard = 0; guard < 10000; guard++) {
      if (cur.toKey === startKey) break;
      poly.push(cur.to);
      const candidates = (outgoing.get(cur.toKey) || []).filter(e => !e.used);
      if (candidates.length === 0) break;
      let next = candidates[0];
      if (candidates.length > 1) {
        const backAngle = Math.atan2(cur.from[1] - cur.to[1], cur.from[0] - cur.to[0]);
        let bestDelta = Infinity;
        for (const cand of candidates) {
          let delta = cand.angle - backAngle;
          while (delta <= 0) delta += Math.PI * 2;
          if (delta < bestDelta) {
            bestDelta = delta;
            next = cand;
          }
        }
      }
      next.used = true;
      cur = next;
    }

    if (poly.length >= 3) {
      // Remove collinear midpoints
      const cleaned = [];
      for (let i = 0; i < poly.length; i++) {
        const prev = poly[(i - 1 + poly.length) % poly.length];
        const pt = poly[i];
        const nxt = poly[(i + 1) % poly.length];
        const cross = Math.abs((pt[0] - prev[0]) * (nxt[1] - pt[1]) - (pt[1] - prev[1]) * (nxt[0] - pt[0]));
        const len = Math.hypot(nxt[0] - prev[0], nxt[1] - prev[1]);
        if (len > 1e-4 && cross / len > 0.01) {
          cleaned.push(pt);
        }
      }
      if (cleaned.length >= 3) {
        loops.push({ points: cleaned, closed: true, opacity: 1 });
      }
    }
  }
  return loops;
}
