// geometry.js — 2D vector primitives, Trim, Repeater, exact Boolean ops (with holes),
//               Morph w/ hole correspondence, CJK Glyph Outline Extraction (Marching Squares + RDP),
//               Hole-aware Earcut Triangulation, Spatial Fields, Puppet Pins, 3D Extrusion & Deformation
import { clamp, lerp, deg2rad, noise3, fbm3, v3 } from './core.js';

// ---------- Polygon Utility Helpers ----------

export function signedArea(ring) {
  let a = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    a += (p.x * q.y - q.x * p.y);
  }
  return a * 0.5;
}

export function ensureCCW(ring) {
  return signedArea(ring) < 0 ? [...ring].reverse() : ring;
}

export function ensureCW(ring) {
  return signedArea(ring) > 0 ? [...ring].reverse() : ring;
}

export function ringCentroid(ring) {
  if (!ring.length) return { x: 0, y: 0 };
  let x = 0, y = 0;
  for (const p of ring) { x += p.x; y += p.y; }
  return { x: x / ring.length, y: y / ring.length };
}

export function ringLength(ring, closed = true) {
  let len = 0;
  const n = ring.length;
  const lim = closed ? n : n - 1;
  for (let i = 0; i < lim; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

export function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, yi = ring[i].y;
    const xj = ring[j].x, yj = ring[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInShapeGroups(px, py, groups) {
  for (const g of groups) {
    if (pointInRing(px, py, g.outer)) {
      let inHole = false;
      for (const h of g.holes) {
        if (pointInRing(px, py, h)) { inHole = true; break; }
      }
      if (!inHole) return true;
    }
  }
  return false;
}

export function pointInContoursEvenOdd(px, py, contours) {
  let inside = false;
  for (const c of contours) {
    if (c.closed !== false && c.pts && c.pts.length >= 3) {
      if (pointInRing(px, py, c.pts)) inside = !inside;
    }
  }
  return inside;
}

// Nest flat list of closed rings into [{ outer (CCW), holes: [CW...] }]
export function nestRingsToGroups(rings) {
  const valid = rings
    .filter(r => r && r.length >= 3 && Math.abs(signedArea(r)) > 1e-5)
    .map(r => ({ pts: r, area: Math.abs(signedArea(r)) }))
    .sort((a, b) => b.area - a.area);

  const depth = new Array(valid.length).fill(0);
  const parent = new Array(valid.length).fill(-1);
  for (let i = 0; i < valid.length; i++) {
    const test = valid[i].pts[0];
    for (let j = i - 1; j >= 0; j--) {
      if (pointInRing(test.x, test.y, valid[j].pts)) {
        depth[i] = depth[j] + 1;
        parent[i] = j;
        break;
      }
    }
  }
  const groups = [];
  const outerMap = new Map();
  for (let i = 0; i < valid.length; i++) {
    if (depth[i] % 2 === 0) {
      const g = { outer: ensureCCW(valid[i].pts), holes: [] };
      groups.push(g);
      outerMap.set(i, g);
    } else {
      const p = parent[i];
      if (outerMap.has(p)) {
        outerMap.get(p).holes.push(ensureCW(valid[i].pts));
      }
    }
  }
  return groups;
}

export function groupsToContours(groups) {
  const out = [];
  for (const g of groups) {
    out.push({ closed: true, isHole: false, pts: g.outer });
    for (const h of g.holes) {
      out.push({ closed: true, isHole: true, pts: h });
    }
  }
  return out;
}

// ---------- 2D Vector Primitives & Bezier Flattening ----------

export function makeRectContours(w, h, r = 0) {
  const hw = Math.max(0.01, w * 0.5), hh = Math.max(0.01, h * 0.5);
  const rr = clamp(r, 0, Math.min(hw, hh));
  const pts = [];
  if (rr <= 0.001) {
    pts.push({ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh });
  } else {
    const segs = 5;
    const corners = [
      { cx: hw - rr, cy: hh - rr, a0: 0, a1: Math.PI / 2 },
      { cx: -hw + rr, cy: hh - rr, a0: Math.PI / 2, a1: Math.PI },
      { cx: -hw + rr, cy: -hh + rr, a0: Math.PI, a1: Math.PI * 1.5 },
      { cx: hw - rr, cy: -hh + rr, a0: Math.PI * 1.5, a1: Math.PI * 2 },
    ];
    for (const c of corners) {
      for (let i = 0; i <= segs; i++) {
        const a = lerp(c.a0, c.a1, i / segs);
        pts.push({ x: c.cx + Math.cos(a) * rr, y: c.cy + Math.sin(a) * rr });
      }
    }
  }
  return [{ closed: true, isHole: false, pts }];
}

export function makeEllipseContours(rx, ry, segs = 32) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
  }
  return [{ closed: true, isHole: false, pts }];
}

export function makePolygonContours(radius, sides = 6) {
  const pts = [];
  const n = Math.max(3, Math.round(sides));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
  }
  return [{ closed: true, isHole: false, pts }];
}

export function makeStarContours(outerR, innerR, points = 5) {
  const pts = [];
  const n = Math.max(3, Math.round(points));
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return [{ closed: true, isHole: false, pts }];
}

export function flattenBezierContour(contour, segsPerCurve = 10) {
  if (!contour?.points) return contour;
  const src = contour.points;
  const n = src.length;
  if (n < 2) return { closed: !!contour.closed, pts: src.map(p => ({ x: p.x, y: p.y })) };
  const pts = [];
  const segCount = contour.closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = src[i];
    const p1 = src[(i + 1) % n];
    const hasOut = Math.abs(p0.outX || 0) + Math.abs(p0.outY || 0) > 1e-4;
    const hasIn = Math.abs(p1.inX || 0) + Math.abs(p1.inY || 0) > 1e-4;
    if (!hasOut && !hasIn) {
      pts.push({ x: p0.x, y: p0.y });
    } else {
      const c1x = p0.x + (p0.outX || 0), c1y = p0.y + (p0.outY || 0);
      const c2x = p1.x + (p1.inX || 0), c2y = p1.y + (p1.inY || 0);
      for (let s = 0; s < segsPerCurve; s++) {
        const t = s / segsPerCurve;
        const u = 1 - t;
        const x = u * u * u * p0.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * p1.x;
        const y = u * u * u * p0.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * p1.y;
        pts.push({ x, y });
      }
    }
  }
  if (!contour.closed) {
    const last = src[n - 1];
    pts.push({ x: last.x, y: last.y });
  }
  return { closed: !!contour.closed, pts };
}

export function normalizeContours(contours) {
  return (contours || []).map(c => c.points ? flattenBezierContour(c) : c).filter(c => c?.pts?.length >= 2);
}

// ---------- Shape Operators: Trim, Repeater, Boolean, Morph ----------

export function trimContours(contours, startPct = 0, endPct = 100, offsetDeg = 0, mode = 'simultaneous') {
  const s0 = clamp(startPct, 0, 100) / 100;
  const e0 = clamp(endPct, 0, 100) / 100;
  const lo = Math.min(s0, e0), hi = Math.max(s0, e0);
  if (hi - lo <= 1e-5) return [];
  if (lo <= 1e-5 && hi >= 0.9999 && Math.abs(offsetDeg) < 1e-4) return contours;

  const off = ((offsetDeg % 360) + 360) % 360 / 360;
  const trimSingle = (pts, closed, a, b) => {
    if (pts.length < 2) return [];
    const list = closed ? [...pts, pts[0]] : pts;
    const cum = [0];
    for (let i = 1; i < list.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y));
    }
    const total = cum[cum.length - 1];
    if (total < 1e-6) return [];
    const sampleAt = (dist) => {
      dist = clamp(dist, 0, total);
      let loI = 0, hiI = cum.length - 1;
      while (loI < hiI - 1) {
        const mid = (loI + hiI) >> 1;
        if (cum[mid] < dist) loI = mid; else hiI = mid;
      }
      const d = cum[hiI] - cum[loI];
      const f = d > 1e-8 ? (dist - cum[loI]) / d : 0;
      return { x: lerp(list[loI].x, list[hiI].x, f), y: lerp(list[loI].y, list[hiI].y, f) };
    };
    const d0 = a * total, d1 = b * total;
    const out = [sampleAt(d0)];
    for (let i = 1; i < list.length - 1; i++) {
      if (cum[i] > d0 + 1e-5 && cum[i] < d1 - 1e-5) out.push({ x: list[i].x, y: list[i].y });
    }
    out.push(sampleAt(d1));
    return out;
  };

  if (mode === 'sequential') {
    const lens = contours.map(c => ringLength(c.pts, c.closed !== false));
    const totalAll = lens.reduce((a, b) => a + b, 0) || 1;
    const gStart = lo * totalAll, gEnd = hi * totalAll;
    let cursor = 0;
    const out = [];
    for (let i = 0; i < contours.length; i++) {
      const c = contours[i];
      const l = lens[i];
      const segA = Math.max(gStart, cursor);
      const segB = Math.min(gEnd, cursor + l);
      if (segB - segA > 1e-4 && l > 1e-5) {
        const pts = trimSingle(c.pts, c.closed !== false, (segA - cursor) / l, (segB - cursor) / l);
        if (pts.length >= 2) out.push({ closed: false, pts });
      }
      cursor += l;
    }
    return out;
  }

  const out = [];
  for (const c of contours) {
    let a = (lo + off) % 1, b = (hi + off) % 1;
    if (b >= a) {
      const pts = trimSingle(c.pts, c.closed !== false, a, b);
      if (pts.length >= 2) out.push({ closed: false, pts });
    } else {
      const p1 = trimSingle(c.pts, c.closed !== false, a, 1);
      const p2 = trimSingle(c.pts, c.closed !== false, 0, b);
      if (p1.length >= 2) out.push({ closed: false, pts: p1 });
      if (p2.length >= 2) out.push({ closed: false, pts: p2 });
    }
  }
  return out;
}

export function transformContours2D(contours, tx = 0, ty = 0, rotDeg = 0, sx = 1, sy = 1) {
  const rad = deg2rad(rotDeg);
  const cos = Math.cos(rad), sin = Math.sin(rad);
  return contours.map(c => ({
    ...c,
    pts: c.pts.map(p => {
      const x = p.x * sx, y = p.y * sy;
      return { x: x * cos - y * sin + tx, y: x * sin + y * cos + ty };
    }),
  }));
}

export function repeatContours(contours, copies = 3, offsetX = 60, offsetY = 0, rotDeg = 0, scaleStep = 1) {
  const n = Math.max(1, Math.min(48, Math.round(copies)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = Math.pow(scaleStep, i);
    const transformed = transformContours2D(contours, offsetX * i, offsetY * i, rotDeg * i, s, s);
    out.push(...transformed);
  }
  return out;
}

// Robust 2D Polygon Boolean Operations via planar segment-split & winding classification
function segIntersectParams(a1, a2, b1, b2) {
  const r_x = a2.x - a1.x, r_y = a2.y - a1.y;
  const s_x = b2.x - b1.x, s_y = b2.y - b1.y;
  const denom = r_x * s_y - r_y * s_x;
  const eps = 1e-8;
  if (Math.abs(denom) < eps) {
    // Check collinearity & overlap projections
    const cross = (b1.x - a1.x) * r_y - (b1.y - a1.y) * r_x;
    if (Math.abs(cross) > 1e-5) return null;
    const rr = r_x * r_x + r_y * r_y;
    if (rr < 1e-10) return null;
    const t0 = ((b1.x - a1.x) * r_x + (b1.y - a1.y) * r_y) / rr;
    const t1 = ((b2.x - a1.x) * r_x + (b2.y - a1.y) * r_y) / rr;
    const ss = s_x * s_x + s_y * s_y;
    const u0 = ((a1.x - b1.x) * s_x + (a1.y - b1.y) * s_y) / (ss || 1e-10);
    const u1 = ((a2.x - b1.x) * s_x + (a2.y - b1.y) * s_y) / (ss || 1e-10);
    const ts = [];
    if (t0 > eps && t0 < 1 - eps) ts.push(t0);
    if (t1 > eps && t1 < 1 - eps) ts.push(t1);
    const us = [];
    if (u0 > eps && u0 < 1 - eps) us.push(u0);
    if (u1 > eps && u1 < 1 - eps) us.push(u1);
    if (!ts.length && !us.length) return null;
    return { ts, us };
  }
  const qpx = b1.x - a1.x, qpy = b1.y - a1.y;
  const t = (qpx * s_y - qpy * s_x) / denom;
  const u = (qpx * r_y - qpy * r_x) / denom;
  if (t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps) {
    return { ts: [clamp(t, 0, 1)], us: [clamp(u, 0, 1)] };
  }
  return null;
}

export function booleanContours(contoursA, contoursB, op = 'union') {
  const groupsA = nestRingsToGroups(contoursA.filter(c => c.closed !== false).map(c => c.pts));
  const groupsB = nestRingsToGroups(contoursB.filter(c => c.closed !== false).map(c => c.pts));
  if (!groupsA.length) return op === 'union' ? groupsToContours(groupsB) : [];
  if (!groupsB.length) return (op === 'union' || op === 'subtract') ? groupsToContours(groupsA) : [];

  // Tiny deterministic jitter on B avoids exact degenerate vertex-vertex singularities
  const segs = [];
  const pushGroup = (groups, src) => {
    const j = src === 'B' ? 1.37e-4 : 0;
    for (const g of groups) {
      for (const r of [g.outer, ...g.holes]) {
        for (let i = 0; i < r.length; i++) {
          const a = r[i], b = r[(i + 1) % r.length];
          if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-6) continue;
          segs.push({ a: { x: a.x + j, y: a.y - j * 0.7 }, b: { x: b.x + j, y: b.y - j * 0.7 }, src, cuts: [0, 1] });
        }
      }
    }
  };
  pushGroup(groupsA, 'A');
  pushGroup(groupsB, 'B');

  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      if (segs[i].src === segs[j].src) continue;
      const res = segIntersectParams(segs[i].a, segs[i].b, segs[j].a, segs[j].b);
      if (res) {
        for (const t of res.ts) segs[i].cuts.push(t);
        for (const u of res.us) segs[j].cuts.push(u);
      }
    }
  }

  const testOp = (inA, inB) => {
    if (op === 'union') return inA || inB;
    if (op === 'intersect') return inA && inB;
    if (op === 'subtract') return inA && !inB;
    return inA || inB;
  };

  const kept = [];
  const seenKey = new Set();
  const qKey = p => `${Math.round(p.x * 200)},${Math.round(p.y * 200)}`;

  for (const s of segs) {
    s.cuts.sort((x, y) => x - y);
    for (let i = 0; i < s.cuts.length - 1; i++) {
      const t0 = s.cuts[i], t1 = s.cuts[i + 1];
      if (t1 - t0 < 1e-5) continue;
      const p0 = { x: lerp(s.a.x, s.b.x, t0), y: lerp(s.a.y, s.b.y, t0) };
      const p1 = { x: lerp(s.a.x, s.b.x, t1), y: lerp(s.a.y, s.b.y, t1) };
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const nx = -dy / len, ny = dx / len;
      const mx = (p0.x + p1.x) * 0.5, my = (p0.y + p1.y) * 0.5;
      const probe = Math.min(2e-3, len * 0.25);

      const inAL = pointInShapeGroups(mx + nx * probe, my + ny * probe, groupsA);
      const inBL = pointInShapeGroups(mx + nx * probe, my + ny * probe, groupsB);
      const inAR = pointInShapeGroups(mx - nx * probe, my - ny * probe, groupsA);
      const inBR = pointInShapeGroups(mx - nx * probe, my - ny * probe, groupsB);

      const leftIn = testOp(inAL, inBL);
      const rightIn = testOp(inAR, inBR);
      if (leftIn && !rightIn) {
        const key = `${qKey(p0)}->${qKey(p1)}`;
        if (!seenKey.has(key)) { seenKey.add(key); kept.push({ p0, p1, used: false }); }
      } else if (rightIn && !leftIn) {
        const key = `${qKey(p1)}->${qKey(p0)}`;
        if (!seenKey.has(key)) { seenKey.add(key); kept.push({ p0: p1, p1: p0, used: false }); }
      }
    }
  }

  // Stitch directed boundary edges into closed loops
  const outMap = new Map();
  for (let i = 0; i < kept.length; i++) {
    const k = qKey(kept[i].p0);
    if (!outMap.has(k)) outMap.set(k, []);
    outMap.get(k).push(i);
  }

  const loops = [];
  for (let i = 0; i < kept.length; i++) {
    if (kept[i].used) continue;
    const ring = [];
    let curIdx = i;
    let safety = kept.length + 5;
    while (curIdx >= 0 && !kept[curIdx].used && safety-- > 0) {
      const e = kept[curIdx];
      e.used = true;
      ring.push(e.p0);
      const nextKey = qKey(e.p1);
      const cands = (outMap.get(nextKey) || []).filter(idx => !kept[idx].used);
      if (!cands.length) break;
      if (cands.length === 1) {
        curIdx = cands[0];
      } else {
        // Choose sharpest turn to keep inside on the left
        const inAng = Math.atan2(e.p0.y - e.p1.y, e.p0.x - e.p1.x);
        let best = cands[0], bestDelta = Infinity;
        for (const ci of cands) {
          const ne = kept[ci];
          const outAng = Math.atan2(ne.p1.y - ne.p0.y, ne.p1.x - ne.p0.x);
          let delta = inAng - outAng;
          while (delta <= 0) delta += Math.PI * 2;
          if (delta < bestDelta) { bestDelta = delta; best = ci; }
        }
        curIdx = best;
      }
    }
    if (ring.length >= 3 && Math.abs(signedArea(ring)) > 1e-4) loops.push(ring);
  }

  return groupsToContours(nestRingsToGroups(loops));
}

// Resample a closed ring uniformly by arc length to N points
export function resampleRing(ring, n = 64) {
  const closed = [...ring, ring[0]];
  const cum = [0];
  for (let i = 1; i < closed.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(closed[i].x - closed[i - 1].x, closed[i].y - closed[i - 1].y));
  }
  const total = cum[cum.length - 1] || 1;
  const out = [];
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo];
    const f = seg > 1e-8 ? (target - cum[lo]) / seg : 0;
    out.push({ x: lerp(closed[lo].x, closed[hi].x, f), y: lerp(closed[lo].y, closed[hi].y, f) });
  }
  return out;
}

function alignRingShift(ref, target) {
  const n = ref.length;
  let bestShift = 0, bestDist = Infinity;
  for (let s = 0; s < n; s += Math.max(1, Math.floor(n / 32))) {
    let d = 0;
    for (let i = 0; i < n; i += 4) {
      const q = target[(i + s) % n];
      d += (ref[i].x - q.x) ** 2 + (ref[i].y - q.y) ** 2;
    }
    if (d < bestDist) { bestDist = d; bestShift = s; }
  }
  return target.map((_, i) => target[(i + bestShift) % n]);
}

// Path morphing preserving outer & hole correspondence!
export function morphContours(fromContours, toContours, t) {
  const u = clamp(t, 0, 1);
  if (u <= 0.001) return fromContours;
  if (u >= 0.999) return toContours;
  const gA = nestRingsToGroups(fromContours.filter(c => c.closed !== false).map(c => c.pts));
  const gB = nestRingsToGroups(toContours.filter(c => c.closed !== false).map(c => c.pts));
  const count = Math.max(gA.length, gB.length);
  const N = 64;
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = gA[i] || { outer: makeCollapsedRing(gB[i].outer), holes: [] };
    const b = gB[i] || { outer: makeCollapsedRing(gA[i].outer), holes: [] };
    const ra = resampleRing(ensureCCW(a.outer), N);
    const rb = alignRingShift(ra, resampleRing(ensureCCW(b.outer), N));
    const morphedOuter = ra.map((p, k) => ({ x: lerp(p.x, rb[k].x, u), y: lerp(p.y, rb[k].y, u) }));
    const hCount = Math.max(a.holes.length, b.holes.length);
    const holes = [];
    for (let h = 0; h < hCount; h++) {
      const ha = a.holes[h] || makeCollapsedRing(b.holes[h] || a.outer);
      const hb = b.holes[h] || makeCollapsedRing(a.holes[h] || b.outer);
      const rha = resampleRing(ensureCW(ha), 40);
      const rhb = alignRingShift(rha, resampleRing(ensureCW(hb), 40));
      holes.push(rha.map((p, k) => ({ x: lerp(p.x, rhb[k].x, u), y: lerp(p.y, rhb[k].y, u) })));
    }
    out.push({ outer: morphedOuter, holes });
  }
  return groupsToContours(out);
}

function makeCollapsedRing(ref) {
  const c = ringCentroid(ref);
  return Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return { x: c.x + Math.cos(a) * 0.002, y: c.y + Math.sin(a) * 0.002 };
  });
}

// ---------- Glyph Outline Extraction (Marching Squares + RDP) ----------

const glyphCache = new Map();

function rdpSimplify(pts, eps) {
  if (pts.length <= 3) return pts;
  const sq = (p, a, b) => {
    let dx = b.x - a.x, dy = b.y - a.y;
    let t = dx === 0 && dy === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
    t = clamp(t, 0, 1);
    return (p.x - (a.x + dx * t)) ** 2 + (p.y - (a.y + dy * t)) ** 2;
  };
  let maxD = 0, idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = sq(pts[i], pts[0], pts[end]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps * eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[end]];
}

function simplifyClosedRing(ring, eps) {
  if (ring.length <= 6) return ring;
  // Find farthest pair to split cleanly
  let i0 = 0, i1 = Math.floor(ring.length / 2);
  const a = rdpSimplify(ring.slice(i0, i1 + 1), eps);
  const b = rdpSimplify([...ring.slice(i1), ring[0]], eps);
  const out = a.slice(0, -1).concat(b.slice(0, -1));
  return out.length >= 3 ? out : ring;
}

// Marching Squares on alpha grid -> closed contours in world units (~height 2.5 units)
function traceAlphaContours(alpha, w, h, worldSize = 2.6, threshold = 118) {
  // Cell edge table for 16 cases (tl=8, tr=4, br=2, bl=1)
  // Directed edges keeping inside on the RIGHT (or LEFT — nestRingsToGroups normalizes winding!)
  const val = (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? (alpha[y * w + x] >= threshold ? 1 : 0) : 0;
  const aVal = (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? alpha[y * w + x] : 0;

  const interp = (v0, v1) => {
    const d = v1 - v0;
    return Math.abs(d) > 1e-4 ? clamp((threshold - v0) / d, 0.05, 0.95) : 0.5;
  };

  // Edge codes on cell (cx, cy): top=0, right=1, bottom=2, left=3
  const edgePt = (cx, cy, e) => {
    if (e === 0) return { x: cx + interp(aVal(cx, cy), aVal(cx + 1, cy)), y: cy };
    if (e === 1) return { x: cx + 1, y: cy + interp(aVal(cx + 1, cy), aVal(cx + 1, cy + 1)) };
    if (e === 2) return { x: cx + interp(aVal(cx, cy + 1), aVal(cx + 1, cy + 1)), y: cy + 1 };
    return { x: cx, y: cy + interp(aVal(cx, cy), aVal(cx, cy + 1)) };
  };

  const table = {
    1:  [[3, 2]],
    2:  [[2, 1]],
    3:  [[3, 1]],
    4:  [[1, 0]],
    5:  [[3, 0], [1, 2]],
    6:  [[2, 0]],
    7:  [[3, 0]],
    8:  [[0, 3]],
    9:  [[0, 2]],
    10: [[0, 1], [2, 3]],
    11: [[0, 1]],
    12: [[1, 3]],
    13: [[1, 2]],
    14: [[2, 3]],
  };

  const segs = [];
  const startMap = new Map();
  const ptKey = (cx, cy, e) => {
    // Normalize shared edges between adjacent cells
    if (e === 0) return `H:${cx},${cy}`;
    if (e === 2) return `H:${cx},${cy + 1}`;
    if (e === 3) return `V:${cx},${cy}`;
    return `V:${cx + 1},${cy}`;
  };

  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const code = (val(x, y) << 3) | (val(x + 1, y) << 2) | (val(x + 1, y + 1) << 1) | val(x, y + 1);
      const pairs = table[code];
      if (!pairs) continue;
      for (const [e0, e1] of pairs) {
        const k0 = ptKey(x, y, e0), k1 = ptKey(x, y, e1);
        const idx = segs.length;
        segs.push({ p0: edgePt(x, y, e0), p1: edgePt(x, y, e1), k0, k1, used: false });
        if (!startMap.has(k0)) startMap.set(k0, []);
        startMap.get(k0).push(idx);
      }
    }
  }

  const rings = [];
  const scale = worldSize / Math.max(w, h);
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].used) continue;
    const raw = [];
    let cur = i;
    let guard = segs.length + 10;
    while (cur >= 0 && !segs[cur].used && guard-- > 0) {
      const s = segs[cur];
      s.used = true;
      // Flip Y so canvas top is +Y in 3D world space!
      raw.push({ x: (s.p0.x - w * 0.5) * scale, y: (h * 0.5 - s.p0.y) * scale });
      const cands = startMap.get(s.k1);
      let next = -1;
      if (cands) {
        for (const ci of cands) { if (!segs[ci].used) { next = ci; break; } }
      }
      cur = next;
    }
    if (raw.length >= 8) {
      const simp = simplifyClosedRing(raw, worldSize * 0.0085);
      // Light smoothing pass once to soften stair-stepping
      const smoothed = simp.map((p, k) => {
        const prev = simp[(k - 1 + simp.length) % simp.length];
        const next = simp[(k + 1) % simp.length];
        return { x: p.x * 0.65 + (prev.x + next.x) * 0.175, y: p.y * 0.65 + (prev.y + next.y) * 0.175 };
      });
      if (Math.abs(signedArea(smoothed)) > 0.004) rings.push(smoothed);
    }
  }
  return nestRingsToGroups(rings);
}

export function extractGlyphGroups(text = '钟', fontFamily = '"Noto Serif CJK SC", "Noto Sans CJK SC", serif', fontWeight = 900, worldHeight = 2.6) {
  const txt = String(text || '钟').trim() || '钟';
  const key = `${txt}|${fontFamily}|${fontWeight}|${worldHeight.toFixed(2)}`;
  if (glyphCache.has(key)) return glyphCache.get(key);

  const canvas = document.createElement('canvas');
  const size = txt.length > 1 ? 256 : 168;
  canvas.width = txt.length > 1 ? Math.min(384, size * Math.max(1, txt.length * 0.72)) : size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSize = Math.round(size * 0.76);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;

  // Handle multi-line
  const lines = txt.split('\n');
  const lh = fontSize * 1.1;
  const startY = canvas.height * 0.5 - ((lines.length - 1) * lh) * 0.5 + fontSize * 0.04;
  lines.forEach((line, i) => ctx.fillText(line, canvas.width * 0.5, startY + i * lh));

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const alpha = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = img[i * 4 + 3];

  const worldScale = worldHeight / (fontSize / canvas.height);
  const groups = traceAlphaContours(alpha, canvas.width, canvas.height, worldScale * (Math.max(canvas.width, canvas.height) / canvas.height), 116);

  // Center tightly around bounding box
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const g of groups) {
    for (const p of g.outer) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    }
  }
  if (Number.isFinite(minX)) {
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const h = Math.max(0.1, maxY - minY);
    const normScale = worldHeight / h;
    for (const g of groups) {
      g.outer = g.outer.map(p => ({ x: (p.x - cx) * normScale, y: (p.y - cy) * normScale }));
      g.holes = g.holes.map(hr => hr.map(p => ({ x: (p.x - cx) * normScale, y: (p.y - cy) * normScale })));
    }
  }
  // Fallback if headless font somehow failed to paint
  const finalGroups = groups.length ? groups : nestRingsToGroups(makeRectContours(2.0, 2.0, 0.1).map(c => c.pts));
  glyphCache.set(key, finalGroups);
  return finalGroups;
}

// Hand-crafted authentic stroke order centerlines for 「钟」 (9 strokes) and forge presets
// Normalized inside roughly [-1.25, 1.25] matching extractGlyphGroups('钟') center & height
const BUILTIN_STROKES = {
  '钟': [
    // 钅 (5 strokes, left side)
    [[-0.64, 1.04], [-0.88, 0.62], [-1.14, 0.22]],                               // 1. 撇
    [[-0.78, 0.72], [-0.46, 0.76], [-0.26, 0.80]],                               // 2. 横
    [[-0.90, 0.34], [-0.56, 0.38], [-0.28, 0.42]],                               // 3. 横
    [[-1.08, -0.10], [-0.66, -0.05], [-0.22, 0.00]],                             // 4. 横
    [[-0.64, 0.34], [-0.64, -0.26], [-0.64, -0.82], [-0.62, -0.88], [-0.24, -0.44]], // 5. 竖提
    // 中 (4 strokes, right side)
    [[-0.08, 0.50], [-0.05, 0.08], [-0.02, -0.34]],                              // 6. 竖
    [[-0.08, 0.50], [0.46, 0.54], [1.04, 0.56], [0.98, 0.10], [0.92, -0.28]],    // 7. 横折
    [[-0.02, -0.24], [0.48, -0.22], [0.95, -0.20]],                              // 8. 横
    [[0.46, 1.18], [0.46, 0.48], [0.46, -0.38], [0.46, -1.18]],                  // 9. 竖
  ],
  '炉': [
    [[-0.96, 0.42], [-1.02, 0.06], [-1.08, -0.14]],
    [[-0.24, 0.52], [-0.46, 0.24], [-0.62, 0.08]],
    [[-0.62, 1.12], [-0.62, 0.32], [-0.74, -0.48], [-1.08, -1.04]],
    [[-0.62, -0.18], [-0.38, -0.52], [-0.22, -0.74]],
    [[0.36, 1.16], [0.52, 0.96], [0.64, 0.80]],
    [[0.00, 0.62], [0.54, 0.66], [1.00, 0.66], [0.96, 0.12], [0.90, -0.12]],
    [[0.00, -0.02], [0.52, 0.00], [0.92, 0.00]],
    [[0.00, 0.62], [-0.02, 0.02], [-0.14, -0.62], [-0.42, -1.12]],
  ],
  '金': [
    [[0.00, 1.18], [-0.54, 0.52], [-1.18, 0.04]],
    [[0.00, 1.18], [0.56, 0.52], [1.18, 0.06]],
    [[-0.58, 0.28], [0.58, 0.28]],
    [[-0.80, -0.18], [0.80, -0.18]],
    [[0.00, 0.28], [0.00, -0.96]],
    [[-0.64, -0.46], [-0.36, -0.82]],
    [[0.66, -0.46], [0.38, -0.82]],
    [[-1.02, -0.96], [1.02, -0.96]],
  ],
  '火': [
    [[-0.78, 0.42], [-0.62, 0.08], [-0.50, -0.18]],
    [[0.82, 0.52], [0.56, 0.22], [0.32, 0.02]],
    [[0.00, 1.16], [-0.04, 0.30], [-0.34, -0.52], [-1.04, -1.06]],
    [[-0.04, 0.12], [0.28, -0.44], [0.68, -0.82], [1.08, -1.06]],
  ],
};

// Get ordered strokes for ANY character (uses built-in centerlines if available, else orders extracted contour paths!)
export function getCharacterStrokes(text = '钟', fontFamily = '"Noto Serif CJK SC", "Noto Sans CJK SC", serif', fontWeight = 900) {
  const ch = String(text || '钟').trim().charAt(0) || '钟';
  if (BUILTIN_STROKES[ch]) {
    return BUILTIN_STROKES[ch].map(pts => ({ closed: false, pts: pts.map(([x, y]) => ({ x, y })) }));
  }
  // Auto-generate sequential write-on strokes from ANY character's actual extracted contours!
  const groups = extractGlyphGroups(ch, fontFamily, fontWeight, 2.5);
  const strokes = [];
  for (const g of groups) {
    strokes.push({ closed: true, pts: g.outer });
    for (const h of g.holes) strokes.push({ closed: true, pts: h });
  }
  // Sort left-to-right, top-to-bottom for authentic calligraphic progression
  strokes.sort((a, b) => {
    const ca = ringCentroid(a.pts), cb = ringCentroid(b.pts);
    return (ca.x * 0.65 - ca.y * 0.5) - (cb.x * 0.65 - cb.y * 0.5);
  });
  return strokes;
}

// Compute active tip point on strokes for welding spark emitter!
export function evalStrokeTip(strokes, reveal01) {
  if (!strokes.length) return [0, 0, 0];
  const lens = strokes.map(s => ringLength(s.pts, !!s.closed));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let target = clamp(reveal01, 0, 1) * total;
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i], l = lens[i];
    if (target <= l || i === strokes.length - 1) {
      const list = s.closed ? [...s.pts, s.pts[0]] : s.pts;
      let acc = 0;
      for (let k = 1; k < list.length; k++) {
        const d = Math.hypot(list[k].x - list[k - 1].x, list[k].y - list[k - 1].y);
        if (acc + d >= target || k === list.length - 1) {
          const f = d > 1e-6 ? clamp((target - acc) / d, 0, 1) : 0;
          return [lerp(list[k - 1].x, list[k].x, f), lerp(list[k - 1].y, list[k].y, f), 0.14];
        }
        acc += d;
      }
    }
    target -= l;
  }
  return [0, 0, 0.14];
}

// ---------- Hole-Aware Ear Clipping Triangulation ----------

function cross2(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function pointInTri(p, a, b, c) {
  const c1 = cross2(a, b, p), c2 = cross2(b, c, p), c3 = cross2(c, a, p);
  return c1 >= -1e-9 && c2 >= -1e-9 && c3 >= -1e-9;
}

function mergeHoleIntoOuter(outer, hole) {
  // Find rightmost vertex M in hole
  let mIdx = 0;
  for (let i = 1; i < hole.length; i++) {
    if (hole[i].x > hole[mIdx].x || (hole[i].x === hole[mIdx].x && hole[i].y < hole[mIdx].y)) mIdx = i;
  }
  const M = hole[mIdx];

  // Cast +X ray from M to find closest intersection with outer ring edges
  let bestX = Infinity, bestEdge = -1, bestPt = null;
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const a = outer[i], b = outer[(i + 1) % n];
    if ((a.y <= M.y && b.y > M.y) || (b.y <= M.y && a.y > M.y)) {
      const t = (M.y - a.y) / (b.y - a.y);
      const ix = a.x + (b.x - a.x) * t;
      if (ix >= M.x - 1e-7 && ix < bestX) {
        bestX = ix;
        bestEdge = i;
        bestPt = { x: ix, y: M.y };
      }
    }
  }
  if (bestEdge < 0) {
    // Fallback: nearest vertex
    let nearest = 0, nd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = (outer[i].x - M.x) ** 2 + (outer[i].y - M.y) ** 2;
      if (d < nd) { nd = d; nearest = i; }
    }
    bestEdge = nearest;
  } else {
    const a = outer[bestEdge], b = outer[(bestEdge + 1) % n];
    let pIdx = a.x > b.x ? bestEdge : (bestEdge + 1) % n;
    const P = outer[pIdx];
    // Find any reflex vertex inside triangle (M, bestPt, P) with smallest angle
    let minTan = Infinity;
    let pick = pIdx;
    for (let i = 0; i < n; i++) {
      if (i === pIdx) continue;
      const v = outer[i];
      const prev = outer[(i - 1 + n) % n], next = outer[(i + 1) % n];
      const isReflex = cross2(prev, v, next) < 1e-7;
      if (!isReflex) continue;
      const inside = pointInTri(v, M, bestPt, P) || pointInTri(v, M, P, bestPt);
      if (inside) {
        const dx = v.x - M.x, dy = Math.abs(v.y - M.y);
        const tan = dx > 1e-6 ? dy / dx : Infinity;
        if (tan < minTan) { minTan = tan; pick = i; }
      }
    }
    bestEdge = pick;
  }

  // Splice hole into outer at bestEdge <-> mIdx
  const merged = [];
  for (let i = 0; i <= bestEdge; i++) merged.push(outer[i]);
  for (let k = 0; k < hole.length; k++) merged.push(hole[(mIdx + k) % hole.length]);
  merged.push({ x: M.x, y: M.y });
  merged.push({ x: outer[bestEdge].x, y: outer[bestEdge].y });
  for (let i = bestEdge + 1; i < n; i++) merged.push(outer[i]);
  return merged;
}

export function triangulateGroup(group) {
  let poly = ensureCCW(group.outer).map(p => ({ x: p.x, y: p.y }));
  // Sort holes by max X descending
  const holes = (group.holes || [])
    .filter(h => h.length >= 3)
    .map(h => ensureCW(h).map(p => ({ x: p.x, y: p.y })))
    .sort((a, b) => Math.max(...b.map(p => p.x)) - Math.max(...a.map(p => p.x)));

  for (const h of holes) {
    poly = mergeHoleIntoOuter(poly, h);
  }

  // Remove exact consecutive duplicates
  const verts = [];
  for (const p of poly) {
    const prev = verts[verts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6) verts.push(p);
  }
  if (verts.length > 2 && Math.hypot(verts[0].x - verts[verts.length - 1].x, verts[0].y - verts[verts.length - 1].y) < 1e-6) {
    verts.pop();
  }

  const indices = verts.map((_, i) => i);
  const tris = [];
  let guard = verts.length * 4 + 20;

  while (indices.length > 3 && guard-- > 0) {
    let clipped = false;
    const len = indices.length;
    for (let i = 0; i < len; i++) {
      const ia = indices[(i - 1 + len) % len];
      const ib = indices[i];
      const ic = indices[(i + 1) % len];
      const a = verts[ia], b = verts[ib], c = verts[ic];
      if (cross2(a, b, c) <= 1e-7) continue;
      let contains = false;
      for (let j = 0; j < len; j++) {
        const ij = indices[j];
        if (ij === ia || ij === ib || ij === ic) continue;
        if (pointInTri(verts[ij], a, b, c)) { contains = true; break; }
      }
      if (!contains) {
        tris.push([ia, ib, ic]);
        indices.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) {
      // Relaxed collinear pass so concave bridge glitches never stall
      for (let i = 0; i < len; i++) {
        const ia = indices[(i - 1 + len) % len], ib = indices[i], ic = indices[(i + 1) % len];
        if (cross2(verts[ia], verts[ib], verts[ic]) >= -1e-6) {
          tris.push([ia, ib, ic]);
          indices.splice(i, 1);
          clipped = true;
          break;
        }
      }
      if (!clipped) break;
    }
  }
  if (indices.length === 3) tris.push([indices[0], indices[1], indices[2]]);
  return { verts, tris };
}

// ---------- Spatial Fields (Shared by Geometry Deformation & Particle Forces!) ----------

export function evalSpatialFieldsForce(fields, pos, t) {
  let fx = 0, fy = 0, fz = 0;
  let heat = 0;
  if (!fields || !fields.length) return { force: [0, 0, 0], heat: 0 };
  for (const f of fields) {
    if (!f || f.enabled === false) continue;
    const fPos = f._pos || (f.pos?.value || f.pos || [0, 0, 0]);
    const radius = Math.max(0.05, Number(f._radius ?? f.radius?.value ?? f.radius ?? 2.0));
    const strength = Number(f._strength ?? f.strength?.value ?? f.strength ?? 0);
    if (Math.abs(strength) < 1e-5) continue;

    const dx = pos[0] - (fPos[0] || 0);
    const dy = pos[1] - (fPos[1] || 0);
    const dz = pos[2] - (fPos[2] || 0);
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius) continue;
    const falloff = Math.pow(1 - dist / radius, 1.6);

    if (f.type === 'falloff') {
      // Directional push (e.g. hammer indent pushing along dir or radial push)
      const dir = f.dir || [0, 0, -1];
      const mag = strength * falloff;
      if (f.radial) {
        const inv = dist > 1e-4 ? 1 / dist : 0;
        fx += dx * inv * mag;
        fy += dy * inv * mag;
        fz += dz * inv * mag;
      } else {
        fx += dir[0] * mag;
        fy += dir[1] * mag;
        fz += dir[2] * mag;
      }
      heat = Math.max(heat, falloff * Math.abs(strength));
    } else if (f.type === 'noise') {
      const freq = Number(f.frequency ?? 1.4);
      const nx = fbm3(pos[0] * freq + t * 0.6, pos[1] * freq, pos[2] * freq, 17, 2);
      const ny = fbm3(pos[0] * freq, pos[1] * freq + t * 0.6 + 11, pos[2] * freq, 43, 2);
      const nz = fbm3(pos[0] * freq, pos[1] * freq, pos[2] * freq + t * 0.6 + 23, 89, 2);
      fx += nx * strength * falloff;
      fy += ny * strength * falloff;
      fz += nz * strength * falloff;
    } else if (f.type === 'vortex') {
      const axis = v3.norm(f.axis || [0, 1, 0]);
      const rVec = [dx, dy, dz];
      const tangent = v3.cross(axis, rVec);
      const tl = Math.hypot(tangent[0], tangent[1], tangent[2]);
      if (tl > 1e-4) {
        fx += (tangent[0] / tl) * strength * falloff;
        fy += (tangent[1] / tl) * strength * falloff;
        fz += (tangent[2] / tl) * strength * falloff;
      }
    }
  }
  return { force: [fx, fy, fz], heat };
}

// ---------- 3D Mesh Builders & Real-Time Vertex Deformation ----------

function computeMiterOffsets(ring, amount) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    let e1x = curr.x - prev.x, e1y = curr.y - prev.y;
    let e2x = next.x - curr.x, e2y = next.y - curr.y;
    const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
    e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
    // Outward normal for CCW outer (or CW hole points inward to material so offset shrinks contour!)
    const n1x = e1y, n1y = -e1x;
    const n2x = e2y, n2y = -e2x;
    let bx = n1x + n2x, by = n1y + n2y;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-4) {
      out.push({ x: curr.x + n1x * amount, y: curr.y + n1y * amount });
    } else {
      bx /= bl; by /= bl;
      const dot = Math.max(0.35, bx * n1x + by * n1y);
      const scale = clamp(amount / dot, -Math.abs(amount) * 2.2, Math.abs(amount) * 2.2);
      out.push({ x: curr.x + bx * scale, y: curr.y + by * scale });
    }
  }
  return out;
}

// Subdivide long triangles on caps so hammer dents / bend / twist deform smoothly inside faces
function subdivideFlatTris(verts2d, tris, maxEdge = 0.28) {
  if (tris.length > 1400) return { verts: verts2d, tris };
  const pts = verts2d.map(p => ({ x: p.x, y: p.y }));
  let curTris = tris;
  for (let pass = 0; pass < 2; pass++) {
    const edgeMid = new Map();
    const nextTris = [];
    const getMid = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (edgeMid.has(k)) return edgeMid.get(k);
      const idx = pts.length;
      pts.push({ x: (pts[a].x + pts[b].x) * 0.5, y: (pts[a].y + pts[b].y) * 0.5 });
      edgeMid.set(k, idx);
      return idx;
    };
    let didSplit = false;
    for (const [a, b, c] of curTris) {
      const dab = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      const dbc = Math.hypot(pts[b].x - pts[c].x, pts[b].y - pts[c].y);
      const dca = Math.hypot(pts[c].x - pts[a].x, pts[c].y - pts[a].y);
      if (Math.max(dab, dbc, dca) > maxEdge) {
        didSplit = true;
        if (dab >= dbc && dab >= dca) {
          const m = getMid(a, b);
          nextTris.push([a, m, c], [m, b, c]);
        } else if (dbc >= dca) {
          const m = getMid(b, c);
          nextTris.push([a, b, m], [a, m, c]);
        } else {
          const m = getMid(c, a);
          nextTris.push([a, b, m], [m, b, c]);
        }
      } else {
        nextTris.push([a, b, c]);
      }
    }
    curTris = nextTris;
    if (!didSplit || curTris.length > 2600) break;
  }
  return { verts: pts, tris: curTris };
}

export function buildExtrudedMesh(groups, depth = 0.85, bevelSize = 0.055, bevelDepth = 0.055, subdivideEdge = 0.28) {
  const halfD = Math.max(0.015, depth * 0.5);
  const bSize = Math.max(0, Math.min(0.25, bevelSize));
  const bDepth = Math.max(0, Math.min(halfD * 0.65, bevelDepth));
  const coreZ = Math.max(0.005, halfD - bDepth);

  const positions = [];
  const uvs = [];
  const indices = [];
  const heatWeights = []; // optional per-vertex heat mask driven by deformation fields!

  const pushVert = (x, y, z, u = x * 0.35 + 0.5, v = y * 0.35 + 0.5) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    heatWeights.push(0);
    return idx;
  };

  for (const g of groups) {
    // 1. Front & back beveled caps
    const outerCCW = ensureCCW(g.outer);
    const holesCW = (g.holes || []).map(ensureCW);

    const triRes = triangulateGroup({ outer: outerCCW, holes: holesCW });
    const capRes = subdivideEdge > 0 ? subdivideFlatTris(triRes.verts, triRes.tris, subdivideEdge) : triRes;

    // Front cap (+halfD)
    const fBase = positions.length / 3;
    for (const p of capRes.verts) pushVert(p.x, p.y, halfD);
    for (const [a, b, c] of capRes.tris) indices.push(fBase + a, fBase + b, fBase + c);

    // Back cap (-halfD, reversed winding)
    const bBase = positions.length / 3;
    for (const p of capRes.verts) pushVert(p.x, p.y, -halfD);
    for (const [a, b, c] of capRes.tris) indices.push(bBase + a, bBase + c, bBase + b);

    // 2. Side walls + optional front/back bevel rings for EVERY contour (outer + holes!)
    const rings = [outerCCW, ...holesCW];
    for (const r of rings) {
      const n = r.length;
      if (n < 3) continue;
      // Bevel profiles: z stops from back cap to front cap
      const outerR = bSize > 0.002 ? computeMiterOffsets(r, bSize) : r;
      const profile = bSize > 0.002 && bDepth > 0.002
        ? [
            { ring: r,      z: -halfD },
            { ring: outerR, z: -coreZ },
            { ring: outerR, z: coreZ },
            { ring: r,      z: halfD },
          ]
        : [
            { ring: r, z: -halfD },
            { ring: r, z: halfD },
          ];

      for (let s = 0; s < profile.length - 1; s++) {
        const A = profile[s], B = profile[s + 1];
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          // Emit separate vertices per quad for crisp metallic bevel / hard-edge shading!
          const a0 = A.ring[i], a1 = A.ring[j];
          const b0 = B.ring[i], b1 = B.ring[j];
          const u0 = i / n, u1 = (i + 1) / n;
          const v0 = (A.z + halfD) / (depth || 1);
          const v1 = (B.z + halfD) / (depth || 1);
          const i0 = pushVert(a0.x, a0.y, A.z, u0, v0);
          const i1 = pushVert(a1.x, a1.y, A.z, u1, v0);
          const i2 = pushVert(b1.x, b1.y, B.z, u1, v1);
          const i3 = pushVert(b0.x, b0.y, B.z, u0, v1);
          indices.push(i0, i1, i2, i0, i2, i3);
        }
      }
    }
  }

  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(uvs),
    heat: new Float32Array(heatWeights),
    indices: new Uint32Array(indices),
    groups,
    depth,
    bevelSize: bSize,
    bounds: computeMeshBounds(positions),
  };
  recomputeMeshNormals(mesh);
  return mesh;
}

export function createBoxMesh(w = 1, h = 1, d = 1, segs = 1) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const positions = [], uvs = [], indices = [];
  const faces = [
    // +Z, -Z, +X, -X, +Y, -Y
    { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1],  p: [-hw, -hh, hd],  su: w, sv: h },
    { u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1], p: [hw, -hh, -hd], su: w, sv: h },
    { u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0],  p: [hw, -hh, hd],  su: d, sv: h },
    { u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0],  p: [-hw, -hh, -hd], su: d, sv: h },
    { u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0],  p: [-hw, hh, hd],  su: w, sv: d },
    { u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0],  p: [-hw, -hh, -hd], su: w, sv: d },
  ];
  for (const f of faces) {
    const base = positions.length / 3;
    for (let iy = 0; iy <= segs; iy++) {
      for (let ix = 0; ix <= segs; ix++) {
        const fu = ix / segs, fv = iy / segs;
        positions.push(
          f.p[0] + f.u[0] * fu * f.su + f.v[0] * fv * f.sv,
          f.p[1] + f.u[1] * fu * f.su + f.v[1] * fv * f.sv,
          f.p[2] + f.u[2] * fu * f.su + f.v[2] * fv * f.sv,
        );
        uvs.push(fu, fv);
      }
    }
    for (let iy = 0; iy < segs; iy++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = base + iy * (segs + 1) + ix;
        const b = a + 1;
        const c = a + segs + 2;
        const dd = a + segs + 1;
        indices.push(a, b, c, a, c, dd);
      }
    }
  }
  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(uvs),
    heat: new Float32Array(positions.length / 3),
    indices: new Uint32Array(indices),
    bounds: computeMeshBounds(positions),
  };
  recomputeMeshNormals(mesh);
  return mesh;
}

export function createPlaneMesh(w = 14, d = 14, segsX = 4, segsZ = 4) {
  const hw = w * 0.5, hd = d * 0.5;
  const positions = [], uvs = [], indices = [];
  for (let iz = 0; iz <= segsZ; iz++) {
    for (let ix = 0; ix <= segsX; ix++) {
      const fu = ix / segsX, fv = iz / segsZ;
      positions.push(lerp(-hw, hw, fu), 0, lerp(-hd, hd, fv));
      uvs.push(fu, fv);
    }
  }
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * (segsX + 1) + ix;
      const b = a + 1;
      const c = a + segsX + 2;
      const dd = a + segsX + 1;
      indices.push(a, dd, c, a, c, b);
    }
  }
  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(uvs),
    heat: new Float32Array(positions.length / 3),
    indices: new Uint32Array(indices),
    bounds: computeMeshBounds(positions),
  };
  recomputeMeshNormals(mesh);
  return mesh;
}

export function mergeMeshes(list) {
  let vCount = 0, iCount = 0;
  for (const m of list) { vCount += m.positions.length / 3; iCount += m.indices.length; }
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const heat = new Float32Array(vCount);
  const indices = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const m of list) {
    positions.set(m.positions, vo * 3);
    normals.set(m.normals, vo * 3);
    uvs.set(m.uvs, vo * 2);
    if (m.heat) heat.set(m.heat, vo);
    for (let k = 0; k < m.indices.length; k++) indices[io + k] = m.indices[k] + vo;
    vo += m.positions.length / 3;
    io += m.indices.length;
  }
  return { positions, normals, uvs, heat, indices, bounds: computeMeshBounds(positions) };
}

export function cloneAndTransformMesh(mesh, tx = 0, ty = 0, tz = 0, sx = 1, sy = 1, sz = 1) {
  const pos = new Float32Array(mesh.positions.length);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = mesh.positions[i] * sx + tx;
    pos[i + 1] = mesh.positions[i + 1] * sy + ty;
    pos[i + 2] = mesh.positions[i + 2] * sz + tz;
  }
  const out = {
    positions: pos,
    normals: new Float32Array(mesh.normals),
    uvs: new Float32Array(mesh.uvs),
    heat: mesh.heat ? new Float32Array(mesh.heat) : new Float32Array(pos.length / 3),
    indices: new Uint32Array(mesh.indices),
    bounds: computeMeshBounds(pos),
  };
  return out;
}

export function computeMeshBounds(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) return { min: [0, 0, 0], max: [0, 0, 0] };
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

// Recompute exact weighted normals per vertex (keeping separate cap/wall vertices sharp!)
export function recomputeMeshNormals(mesh) {
  const p = mesh.positions;
  const n = mesh.normals;
  const idx = mesh.indices;
  n.fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
    const ax = p[i1] - p[i0], ay = p[i1 + 1] - p[i0 + 1], az = p[i1 + 2] - p[i0 + 2];
    const bx = p[i2] - p[i0], by = p[i2 + 1] - p[i0 + 1], bz = p[i2 + 2] - p[i0 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    n[i0] += nx; n[i0 + 1] += ny; n[i0 + 2] += nz;
    n[i1] += nx; n[i1 + 1] += ny; n[i1 + 2] += nz;
    n[i2] += nx; n[i2 + 1] += ny; n[i2 + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (l > 1e-8) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    else { n[i] = 0; n[i + 1] = 0; n[i + 2] = 1; }
  }
}

// Real 3D deformation: Bend + Twist + Puppet Pins + Spatial Fields (mutates a cloned mesh!)
export function deformMesh(srcMesh, opts = {}) {
  const bend = Number(opts.bendAngle || 0);
  const twist = Number(opts.twistAngle || 0);
  const fields = opts.fields || [];
  const pins = opts.pins || [];
  const t = Number(opts.time || 0);
  const hasBend = Math.abs(bend) > 0.05;
  const hasTwist = Math.abs(twist) > 0.05;
  const hasFields = fields.length > 0;
  const hasPins = pins.length > 0;
  if (!hasBend && !hasTwist && !hasFields && !hasPins) return srcMesh;

  const pos = new Float32Array(srcMesh.positions);
  const heat = new Float32Array(pos.length / 3);
  const bounds = srcMesh.bounds || computeMeshBounds(pos);
  const hSpan = Math.max(0.5, bounds.max[1] - bounds.min[1]);
  const wSpan = Math.max(0.5, bounds.max[0] - bounds.min[0]);
  const bendRad = deg2rad(bend);
  const twistRad = deg2rad(twist);

  for (let i = 0; i < pos.length; i += 3) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2];

    if (hasTwist) {
      const a = (y / hSpan) * twistRad;
      const c = Math.cos(a), s = Math.sin(a);
      const nx = x * c - z * s, nz = x * s + z * c;
      x = nx; z = nz;
    }
    if (hasBend) {
      const u = x / wSpan;
      const a = u * bendRad;
      const r = wSpan / (Math.abs(bendRad) > 1e-4 ? bendRad : 1e-4);
      const c = Math.cos(a), s = Math.sin(a);
      x = Math.sin(a) * (r + z);
      z = (r + z) * c - r;
      void s;
    }
    if (hasPins) {
      let wx = 0, wy = 0, wz = 0, wSum = 0;
      for (const pin of pins) {
        if (!pin.enabled && pin.enabled !== undefined) continue;
        const ox = pin.origPos[0], oy = pin.origPos[1], oz = pin.origPos[2] || 0;
        const tx = pin._pos ? pin._pos[0] : pin.pos.value[0];
        const ty = pin._pos ? pin._pos[1] : pin.pos.value[1];
        const tz = pin._pos ? pin._pos[2] : (pin.pos.value[2] || 0);
        const radius = pin.radius || 1.2;
        const d2 = (x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2;
        const w = Math.exp(-d2 / (radius * radius * 0.55));
        const rot = deg2rad(pin._rot ?? pin.rot?.value ?? 0);
        const sc = pin._scale ?? pin.scale?.value ?? 1;
        const rx = (x - ox) * sc, ry = (y - oy) * sc;
        const px = tx + rx * Math.cos(rot) - ry * Math.sin(rot);
        const py = ty + rx * Math.sin(rot) + ry * Math.cos(rot);
        const pz = tz + (z - oz);
        wx += (px - x) * w; wy += (py - y) * w; wz += (pz - z) * w;
        wSum += w;
      }
      if (wSum > 1e-5) {
        const norm = Math.max(1.0, wSum);
        x += wx / norm; y += wy / norm; z += wz / norm;
      }
    }
    if (hasFields) {
      const fRes = evalSpatialFieldsForce(fields, [x, y, z], t);
      x += fRes.force[0];
      y += fRes.force[1];
      z += fRes.force[2];
      heat[i / 3] = clamp(fRes.heat, 0, 1.5);
    }
    pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
  }

  const out = {
    positions: pos,
    normals: new Float32Array(pos.length),
    uvs: srcMesh.uvs,
    heat,
    indices: srcMesh.indices,
    bounds: computeMeshBounds(pos),
  };
  recomputeMeshNormals(out);
  return out;
}

// Compute triangle areas CDF for area-weighted surface particle emission!
export function buildTriangleAreaCDF(mesh) {
  const p = mesh.positions, idx = mesh.indices;
  const nTri = idx.length / 3;
  const cdf = new Float32Array(nTri);
  let total = 0;
  for (let i = 0; i < nTri; i++) {
    const i0 = idx[i * 3] * 3, i1 = idx[i * 3 + 1] * 3, i2 = idx[i * 3 + 2] * 3;
    const ax = p[i1] - p[i0], ay = p[i1 + 1] - p[i0 + 1], az = p[i1 + 2] - p[i0 + 2];
    const bx = p[i2] - p[i0], by = p[i2 + 1] - p[i0 + 1], bz = p[i2 + 2] - p[i0 + 2];
    const area = 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    total += area;
    cdf[i] = total;
  }
  return { cdf, total };
}

export function samplePointOnMesh(mesh, cdfObj, rng, region = null) {
  const p = mesh.positions, n = mesh.normals, idx = mesh.indices;
  const { cdf, total } = cdfObj;
  const nTri = idx.length / 3;
  if (!nTri || total <= 1e-8) return { pos: [0, 0, 0], normal: [0, 1, 0] };

  for (let tries = 0; tries < (region ? 16 : 1); tries++) {
    const r = rng() * total;
    let lo = 0, hi = nTri - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1; else hi = mid;
    }
    let u = rng(), v = rng();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const i0 = idx[lo * 3] * 3, i1 = idx[lo * 3 + 1] * 3, i2 = idx[lo * 3 + 2] * 3;
    const px = p[i0] * w + p[i1] * u + p[i2] * v;
    const py = p[i0 + 1] * w + p[i1 + 1] * u + p[i2 + 1] * v;
    const pz = p[i0 + 2] * w + p[i1 + 2] * u + p[i2 + 2] * v;
    if (region) {
      const d = Math.hypot(px - region[0], py - region[1], pz - region[2]);
      if (d > region[3] && tries < 15) continue;
    }
    const nx = n[i0] * w + n[i1] * u + n[i2] * v;
    const ny = n[i0 + 1] * w + n[i1 + 1] * u + n[i2 + 1] * v;
    const nz = n[i0 + 2] * w + n[i1 + 2] * u + n[i2 + 2] * v;
    return { pos: [px, py, pz], normal: v3.norm([nx, ny, nz]) };
  }
  return { pos: [0, 0, 0], normal: [0, 1, 0] };
}

// Ray-triangle Möller–Trumbore for accurate 3D picking!
export function raycastMeshWorld(rayOrigin, rayDir, mesh, worldMat) {
  const p = mesh.positions, idx = mesh.indices;
  const inv = null;
  void inv;
  let closest = Infinity;
  let hitPoint = null;
  for (let i = 0; i < idx.length; i += 3) {
    const a = transformPtInline(worldMat, p[idx[i] * 3], p[idx[i] * 3 + 1], p[idx[i] * 3 + 2]);
    const b = transformPtInline(worldMat, p[idx[i + 1] * 3], p[idx[i + 1] * 3 + 1], p[idx[i + 1] * 3 + 2]);
    const c = transformPtInline(worldMat, p[idx[i + 2] * 3], p[idx[i + 2] * 3 + 1], p[idx[i + 2] * 3 + 2]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const h = v3.cross(rayDir, e2);
    const det = v3.dot(e1, h);
    if (Math.abs(det) < 1e-6) continue;
    const f = 1 / det;
    const s = v3.sub(rayOrigin, a);
    const u = f * v3.dot(s, h);
    if (u < 0 || u > 1) continue;
    const q = v3.cross(s, e1);
    const v = f * v3.dot(rayDir, q);
    if (v < 0 || u + v > 1) continue;
    const t = f * v3.dot(e2, q);
    if (t > 0.05 && t < closest) {
      closest = t;
      hitPoint = [rayOrigin[0] + rayDir[0] * t, rayOrigin[1] + rayDir[1] * t, rayOrigin[2] + rayDir[2] * t];
    }
  }
  return hitPoint ? { t: closest, point: hitPoint } : null;
}

function transformPtInline(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
