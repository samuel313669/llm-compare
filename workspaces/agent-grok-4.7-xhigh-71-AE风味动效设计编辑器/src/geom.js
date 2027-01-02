import { add, sub, mul, dist, lerp, lerp2, clamp, cross2, nearly, bezier2, norm } from "./math.js";

export function vert(x, y, ix = x, iy = y, ox = x, oy = y) {
  return { x, y, ix, iy, ox, oy };
}
export function clonePath(p) {
  return { closed: !!p.closed, verts: p.verts.map((v) => ({ ...v })) };
}
export function clonePaths(ps) { return (ps || []).map(clonePath); }

export function rectPath(x, y, w, h) {
  return {
    closed: true,
    verts: [vert(x, y), vert(x + w, y), vert(x + w, y + h), vert(x, y + h)],
  };
}
export function ellipsePath(cx, cy, rx, ry) {
  const k = 0.5522847498;
  return {
    closed: true,
    verts: [
      vert(cx, cy - ry, cx - rx * k, cy - ry, cx + rx * k, cy - ry),
      vert(cx + rx, cy, cx + rx, cy - ry * k, cx + rx, cy + ry * k),
      vert(cx, cy + ry, cx + rx * k, cy + ry, cx - rx * k, cy + ry),
      vert(cx - rx, cy, cx - rx, cy + ry * k, cx - rx, cy - ry * k),
    ],
  };
}

export function pathFromPoints(pts, closed = true) {
  return { closed, verts: pts.map((p) => vert(p[0], p[1])) };
}

function cubicPoint(p0, p1, p2, p3, t) {
  return bezier2(t, p0, p1, p2, p3);
}

export function flattenPath(path, tol = 0.6) {
  const pts = [];
  const vs = path.verts;
  if (!vs.length) return pts;
  const n = vs.length;
  const last = path.closed ? n : n - 1;
  pts.push([vs[0].x, vs[0].y]);
  for (let i = 0; i < last; i++) {
    const a = vs[i], b = vs[(i + 1) % n];
    const p0 = [a.x, a.y], p1 = [a.ox, a.oy], p2 = [b.ix, b.iy], p3 = [b.x, b.y];
    const straight = nearly(p0[0], p1[0]) && nearly(p0[1], p1[1]) && nearly(p3[0], p2[0]) && nearly(p3[1], p2[1]);
    if (straight) pts.push(p3);
    else subdivide(p0, p1, p2, p3, tol, pts, 0);
  }
  if (path.closed && pts.length > 1 && dist(pts[0], pts[pts.length - 1]) < 1e-6) pts.pop();
  return pts;
}

function subdivide(p0, p1, p2, p3, tol, out, depth) {
  const d1 = dist(p0, p1) + dist(p1, p2) + dist(p2, p3);
  const d0 = dist(p0, p3);
  if (depth > 10 || d1 - d0 < tol) { out.push(p3); return; }
  const p01 = lerp2(p0, p1, 0.5), p12 = lerp2(p1, p2, 0.5), p23 = lerp2(p2, p3, 0.5);
  const p012 = lerp2(p01, p12, 0.5), p123 = lerp2(p12, p23, 0.5);
  const mid = lerp2(p012, p123, 0.5);
  subdivide(p0, p01, p012, mid, tol, out, depth + 1);
  subdivide(mid, p123, p23, p3, tol, out, depth + 1);
}

export function flattenPaths(paths, tol = 0.6) {
  return (paths || []).map((p) => ({ closed: p.closed, pts: flattenPath(p, tol) }));
}

export function polylineLength(pts, closed) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  if (closed && pts.length > 1) L += dist(pts[pts.length - 1], pts[0]);
  return L;
}

export function pointAtLength(pts, closed, s) {
  if (!pts.length) return [0, 0];
  const L = polylineLength(pts, closed) || 1;
  let t = closed ? ((s % L) + L) % L : clamp(s, 0, L);
  const n = pts.length;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const d = dist(a, b);
    if (t <= d || i === segs - 1) return lerp2(a, b, d ? t / d : 0);
    t -= d;
  }
  return pts[pts.length - 1];
}

export function tangentAtLength(pts, closed, s) {
  const a = pointAtLength(pts, closed, s);
  const b = pointAtLength(pts, closed, s + 0.8);
  return norm([b[0] - a[0], b[1] - a[1], 0]);
}

export function trimPolyline(pts, closed, start, end) {
  const L = polylineLength(pts, closed);
  if (L < 1e-6 || pts.length < 2) return { closed: false, pts: pts.slice() };
  let a = start * L, b = end * L;
  if (!closed) {
    a = clamp(a, 0, L); b = clamp(b, 0, L);
    if (b < a) [a, b] = [b, a];
    return { closed: false, pts: extractOpen(pts, a, b) };
  }
  const span = ((end - start) % 1 + 1) % 1;
  if (span < 1e-6) return { closed: false, pts: [pointAtLength(pts, true, a)] };
  if (span > 0.999) return { closed: true, pts: pts.slice() };
  const out = [pointAtLength(pts, true, a)];
  let walked = 0;
  const target = span * L;
  let s = a;
  while (walked < target - 1e-4) {
    const nextS = Math.min(a + target, s + 2);
    const step = Math.min(2, target - walked);
    s += step; walked += step;
    out.push(pointAtLength(pts, true, s));
  }
  return { closed: false, pts: out };
}

function extractOpen(pts, a, b) {
  const out = [pointAtLength(pts, false, a)];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    const nacc = acc + d;
    if (nacc > a && acc < b) {
      if (acc >= a) out.push(pts[i - 1]);
      if (nacc <= b) out.push(pts[i]);
    }
    acc = nacc;
  }
  const end = pointAtLength(pts, false, b);
  if (dist(out[out.length - 1], end) > 1e-4) out.push(end);
  return dedup(out);
}

function dedup(pts) {
  const o = [];
  for (const p of pts) if (!o.length || dist(o[o.length - 1], p) > 1e-4) o.push(p);
  return o;
}

export function trimPaths(paths, start, end, offset, mode = "simultaneous") {
  const flats = flattenPaths(paths, 0.45);
  const s0 = start / 100, e0 = end / 100, off = offset / 100;
  if (mode === "individual") {
    return flats.map((f) => {
      const t = trimPolyline(f.pts, f.closed, s0 + off, e0 + off);
      return pathFromPoints(t.pts, t.closed);
    });
  }
  let total = 0;
  const lens = flats.map((f) => { const L = polylineLength(f.pts, f.closed); total += L; return L; });
  if (total < 1e-6) return [];
  const a = (s0 + off) * total, b = (e0 + off) * total;
  const out = [];
  let acc = 0;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  for (let i = 0; i < flats.length; i++) {
    const L = lens[i];
    const s = acc, e = acc + L;
    const is = Math.max(lo, s), ie = Math.min(hi, e);
    if (ie - is > 1e-4) {
      const t = trimPolyline(flats[i].pts, flats[i].closed, (is - s) / (L || 1), (ie - s) / (L || 1));
      out.push(pathFromPoints(t.pts, t.closed && ie - is > L * 0.999));
    }
    acc = e;
  }
  return out;
}

export function pathBounds(paths) {
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const p of paths || []) for (const v of p.verts) {
    minx = Math.min(minx, v.x, v.ix, v.ox); miny = Math.min(miny, v.y, v.iy, v.oy);
    maxx = Math.max(maxx, v.x, v.ix, v.ox); maxy = Math.max(maxy, v.y, v.iy, v.oy);
  }
  if (!isFinite(minx)) return { minx: 0, miny: 0, maxx: 0, maxy: 0, w: 0, h: 0, cx: 0, cy: 0 };
  return { minx, miny, maxx, maxy, w: maxx - minx, h: maxy - miny, cx: (minx + maxx) / 2, cy: (miny + maxy) / 2 };
}

export function transformPath(path, fn) {
  return {
    closed: path.closed,
    verts: path.verts.map((v) => {
      const p = fn([v.x, v.y]), i = fn([v.ix, v.iy]), o = fn([v.ox, v.oy]);
      return vert(p[0], p[1], i[0], i[1], o[0], o[1]);
    }),
  };
}

export function translatePaths(paths, dx, dy) {
  return paths.map((p) => transformPath(p, (q) => [q[0] + dx, q[1] + dy]));
}
export function scalePaths(paths, sx, sy, cx = 0, cy = 0) {
  return paths.map((p) => transformPath(p, (q) => [cx + (q[0] - cx) * sx, cy + (q[1] - cy) * sy]));
}
export function rotatePaths(paths, deg, cx = 0, cy = 0) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return paths.map((p) => transformPath(p, (q) => {
    const x = q[0] - cx, y = q[1] - cy;
    return [cx + x * c - y * s, cy + x * s + y * c];
  }));
}

export function signedArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInPoly(pt, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (((a[1] > pt[1]) !== (b[1] > pt[1])) && (pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / ((b[1] - a[1]) || 1e-12) + a[0])) c = !c;
  }
  return c;
}

export function classifyContours(paths) {
  const flats = flattenPaths(paths, 0.5).filter((f) => f.pts.length >= 3);
  const items = flats.map((f, i) => ({ i, pts: f.pts, area: signedArea(f.pts), parent: -1, depth: 0 }));
  items.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < i; j++) {
      if (pointInPoly(items[i].pts[0], items[j].pts)) { items[i].parent = j; items[i].depth = items[j].depth + 1; break; }
    }
  }
  const groups = [];
  for (const it of items) {
    if (it.depth % 2 === 0) groups.push({ outer: it.pts, holes: [] });
  }
  for (const it of items) {
    if (it.depth % 2 === 1) {
      let best = groups[0];
      for (const g of groups) if (pointInPoly(it.pts[0], g.outer)) best = g;
      if (best) best.holes.push(it.pts);
    }
  }
  return groups;
}

export function resampleContour(pts, n, closed = true) {
  const L = polylineLength(pts, closed) || 1;
  const out = [];
  for (let i = 0; i < n; i++) out.push(pointAtLength(pts, closed, (i / n) * L));
  return out;
}

export function morphPaths(aPaths, bPaths, t) {
  const A = classifyContours(aPaths);
  const B = classifyContours(bPaths);
  const n = Math.max(A.length, B.length);
  const out = [];
  for (let i = 0; i < n; i++) {
    const ga = A[Math.min(i, A.length - 1)] || A[0];
    const gb = B[Math.min(i, B.length - 1)] || B[0];
    if (!ga || !gb) continue;
    const count = 64;
    const oa = resampleContour(ga.outer, count, true);
    const ob = resampleContour(gb.outer, count, true);
    out.push(pathFromPoints(oa.map((p, k) => lerp2(p, ob[k], t)), true));
    const hc = Math.max(ga.holes.length, gb.holes.length);
    for (let h = 0; h < hc; h++) {
      const ha = ga.holes[Math.min(h, ga.holes.length - 1)] || ga.holes[0] || ga.outer;
      const hb = gb.holes[Math.min(h, gb.holes.length - 1)] || gb.holes[0] || gb.outer;
      const ra = resampleContour(ha, 48, true);
      const rb = resampleContour(hb, 48, true);
      out.push(pathFromPoints(ra.map((p, k) => lerp2(p, rb[k], t)), true));
    }
  }
  return out;
}

export function repeaterPaths(paths, copies, offset, anchor, pos, rot, scale, startOp, endOp) {
  const out = [];
  const b = pathBounds(paths);
  const ax = anchor?.[0] ?? b.cx, ay = anchor?.[1] ?? b.cy;
  for (let i = 0; i < copies; i++) {
    const k = i + offset;
    let p = clonePaths(paths);
    const sc = [lerp(100, scale[0], k) / 100, lerp(100, scale[1], k) / 100];
    p = scalePaths(p, sc[0], sc[1], ax, ay);
    p = rotatePaths(p, rot * k, ax, ay);
    p = translatePaths(p, pos[0] * k, pos[1] * k);
    out.push({ paths: p, opacity: lerp(startOp, endOp, copies <= 1 ? 0 : i / (copies - 1)) });
  }
  return out;
}

function ensureWinding(pts, ccw) {
  const a = signedArea(pts);
  if ((ccw && a < 0) || (!ccw && a > 0)) return pts.slice().reverse();
  return pts.slice();
}

export function triangulateGroups(groups) {
  const positions = [];
  const indices = [];
  for (const g of groups) {
    const outer = ensureWinding(g.outer, true);
    const holes = (g.holes || []).map((h) => ensureWinding(h, false));
    const merged = bridgeHoles(outer, holes);
    const tris = earClip(merged);
    const base = positions.length / 2;
    for (const p of merged) positions.push(p[0], p[1]);
    for (const t of tris) indices.push(base + t[0], base + t[1], base + t[2]);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

function bridgeHoles(outer, holes) {
  let poly = outer.map((p, i) => ({ p, i }));
  const holesSorted = holes.slice().sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])));
  for (const hole of holesSorted) {
    let hi = 0;
    for (let i = 1; i < hole.length; i++) if (hole[i][0] > hole[hi][0]) hi = i;
    const hp = hole[hi];
    let best = 0, bestD = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const d = dist(poly[i].p, hp);
      if (d < bestD && isVisible(poly, i, hp, hole)) { bestD = d; best = i; }
    }
    const newPoly = [];
    for (let i = 0; i <= best; i++) newPoly.push(poly[i]);
    for (let k = 0; k <= hole.length; k++) {
      const p = hole[(hi + k) % hole.length];
      newPoly.push({ p, i: -1 });
    }
    newPoly.push(poly[best]);
    for (let i = best + 1; i < poly.length; i++) newPoly.push(poly[i]);
    poly = newPoly;
  }
  return poly.map((x) => x.p);
}

function isVisible(poly, i, hp) {
  const a = poly[i].p;
  const mid = [(a[0] + hp[0]) / 2, (a[1] + hp[1]) / 2];
  return pointInPoly(mid, poly.map((x) => x.p)) || true;
}

function earClip(pts) {
  const n0 = pts.length;
  if (n0 < 3) return [];
  const idx = pts.map((_, i) => i);
  const tris = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < n0 * n0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      const a = pts[i0], b = pts[i1], c = pts[i2];
      if (cross2(sub(b, a), sub(c, b)) <= 1e-10) continue;
      let ear = true;
      for (let j = 0; j < idx.length; j++) {
        const k = idx[j];
        if (k === i0 || k === i1 || k === i2) continue;
        if (pointInTri(pts[k], a, b, c)) { ear = false; break; }
      }
      if (!ear) continue;
      tris.push([i0, i1, i2]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

function pointInTri(p, a, b, c) {
  const v0 = sub(c, a), v1 = sub(b, a), v2 = sub(p, a);
  const den = v0[0] * v1[1] - v1[0] * v0[1];
  if (Math.abs(den) < 1e-12) return false;
  const u = (v2[0] * v1[1] - v1[0] * v2[1]) / den;
  const v = (v0[0] * v2[1] - v2[0] * v0[1]) / den;
  return u >= 0 && v >= 0 && u + v <= 1;
}

export function strokeMesh(paths, width) {
  const positions = [];
  const indices = [];
  const hw = Math.max(0.2, width / 2);
  for (const path of paths) {
    const pts = flattenPath(path, 0.4);
    if (pts.length < 2) continue;
    const closed = path.closed;
    const n = pts.length;
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
      let d0 = closed || i > 0 ? norm([cur[0] - prev[0], cur[1] - prev[1]]) : norm([next[0] - cur[0], next[1] - cur[1]]);
      let d1 = closed || i < n - 1 ? norm([next[0] - cur[0], next[1] - cur[1]]) : d0;
      if (!closed && i === 0) d0 = d1;
      if (!closed && i === n - 1) d1 = d0;
      let nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      const miter = Math.min(4, 1 / Math.max(0.2, Math.abs(nx * -d1[1] + ny * d1[0])));
      left.push([cur[0] + nx * hw * miter, cur[1] + ny * hw * miter]);
      right.push([cur[0] - nx * hw * miter, cur[1] - ny * hw * miter]);
    }
    const base = positions.length / 2;
    for (let i = 0; i < n; i++) { positions.push(left[i][0], left[i][1], right[i][0], right[i][1]); }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2, b = base + ((i + 1) % n) * 2;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

export function rasterBoolean(pathsA, pathsB, op, res = 420) {
  const ba = pathBounds(pathsA), bb = pathBounds(pathsB);
  const pad = 4;
  const minx = Math.min(ba.minx, bb.minx) - pad, miny = Math.min(ba.miny, bb.miny) - pad;
  const maxx = Math.max(ba.maxx, bb.maxx) + pad, maxy = Math.max(ba.maxy, bb.maxy) + pad;
  const w = Math.max(8, maxx - minx), h = Math.max(8, maxy - miny);
  const sx = res / Math.max(w, h), W = Math.max(8, Math.ceil(w * sx)), H = Math.max(8, Math.ceil(h * sx));
  const A = rasterize(pathsA, minx, miny, sx, W, H);
  const B = rasterize(pathsB, minx, miny, sx, W, H);
  const O = new Uint8Array(W * H);
  for (let i = 0; i < O.length; i++) {
    const a = A[i], b = B[i];
    O[i] = op === "union" ? (a | b) : op === "intersect" ? (a & b) : (a & (1 - b));
  }
  const contours = traceContours(O, W, H);
  return contours.map((c) => pathFromPoints(c.map((p) => [minx + p[0] / sx, miny + p[1] / sx]), true));
}

function rasterize(paths, minx, miny, sx, W, H) {
  const mask = new Uint8Array(W * H);
  const groups = classifyContours(paths);
  for (const g of groups) {
    fillPoly(mask, W, H, g.outer.map((p) => [(p[0] - minx) * sx, (p[1] - miny) * sx]), 1);
    for (const h of g.holes) fillPoly(mask, W, H, h.map((p) => [(p[0] - minx) * sx, (p[1] - miny) * sx]), 0);
  }
  return mask;
}

function fillPoly(mask, W, H, pts, val) {
  if (pts.length < 3) return;
  let miny = H, maxy = 0;
  for (const p of pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  miny = clamp(Math.floor(miny), 0, H - 1); maxy = clamp(Math.ceil(maxy), 0, H - 1);
  for (let y = miny; y <= maxy; y++) {
    const ys = y + 0.5;
    const xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > ys) !== (b[1] > ys)) xs.push(a[0] + (ys - a[1]) * (b[0] - a[0]) / ((b[1] - a[1]) || 1e-12));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = clamp(Math.ceil(xs[k]), 0, W - 1), x1 = clamp(Math.floor(xs[k + 1]), 0, W - 1);
      for (let x = x0; x <= x1; x++) mask[y * W + x] = val;
    }
  }
}

function traceContours(mask, W, H) {
  const seen = new Uint8Array(W * H);
  const contours = [];
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x] || seen[y * W + x]) continue;
    if (inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1)) { seen[y * W + x] = 1; continue; }
    const cont = [];
    let cx = x, cy = y, dir = 0, guard = 0;
    do {
      cont.push([cx + 0.5, cy + 0.5]);
      seen[cy * W + cx] = 1;
      let found = false;
      for (let k = 0; k < 8; k++) {
        const nd = (dir + 6 + k) % 8;
        const nx = cx + dirs[nd][0], ny = cy + dirs[nd][1];
        if (inside(nx, ny) && (!inside(nx - 1, ny) || !inside(nx + 1, ny) || !inside(nx, ny - 1) || !inside(nx, ny + 1))) {
          cx = nx; cy = ny; dir = nd; found = true; break;
        }
      }
      if (!found) break;
    } while ((cx !== x || cy !== y) && guard++ < W * H);
    if (cont.length > 8) contours.push(simplify(cont, 0.8));
    for (let yy = y; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (mask[yy * W + xx]) {
      // flood fill mark interior of this component roughly
    }
    flood(mask, seen, W, H, x, y);
  }
  return contours;
}

function flood(mask, seen, W, H, x, y) {
  const st = [[x, y]];
  while (st.length) {
    const [cx, cy] = st.pop();
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
    const i = cy * W + cx;
    if (!mask[i] || seen[i] === 2) continue;
    seen[i] = 2;
    st.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
}

function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const A = pts[a], B = pts[b];
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - A[0]) * dy - (pts[i][1] - A[1]) * dx) / L;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx >= 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function offsetContour(pts, distOff) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const d0 = norm([cur[0] - prev[0], cur[1] - prev[1]]);
    const d1 = norm([next[0] - cur[0], next[1] - cur[1]]);
    let nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    out.push([cur[0] + nx * distOff, cur[1] + ny * distOff]);
  }
  return out;
}

export function commandsToPaths(commands, yFlip = true) {
  const paths = [];
  let cur = null;
  let cx = 0, cy = 0;
  const Y = (y) => (yFlip ? -y : y);
  const start = () => { cur = { closed: false, verts: [] }; paths.push(cur); };
  for (const cmd of commands) {
    if (cmd.type === "M") {
      start();
      cx = cmd.x; cy = Y(cmd.y);
      cur.verts.push(vert(cx, cy));
    } else if (cmd.type === "L") {
      cx = cmd.x; cy = Y(cmd.y);
      cur.verts.push(vert(cx, cy));
    } else if (cmd.type === "C") {
      const x1 = cmd.x1, y1 = Y(cmd.y1), x2 = cmd.x2, y2 = Y(cmd.y2), x = cmd.x, y = Y(cmd.y);
      const last = cur.verts[cur.verts.length - 1];
      last.ox = x1; last.oy = y1;
      cur.verts.push(vert(x, y, x2, y2, x, y));
      cx = x; cy = y;
    } else if (cmd.type === "Q") {
      const x1 = cmd.x1, y1 = Y(cmd.y1), x = cmd.x, y = Y(cmd.y);
      const c1x = cx + 2 / 3 * (x1 - cx), c1y = cy + 2 / 3 * (y1 - cy);
      const c2x = x + 2 / 3 * (x1 - x), c2y = y + 2 / 3 * (y1 - y);
      const last = cur.verts[cur.verts.length - 1];
      last.ox = c1x; last.oy = c1y;
      cur.verts.push(vert(x, y, c2x, c2y, x, y));
      cx = x; cy = y;
    } else if (cmd.type === "Z") {
      if (cur) cur.closed = true;
    }
  }
  return paths.filter((p) => p.verts.length >= 2);
}

export function sampleEmitterCurve(paths, count, rand) {
  const flats = flattenPaths(paths, 0.6);
  const lens = flats.map((f) => polylineLength(f.pts, f.closed));
  const total = lens.reduce((s, x) => s + x, 0) || 1;
  const samples = [];
  for (let i = 0; i < count; i++) {
    let s = rand() * total;
    for (let k = 0; k < flats.length; k++) {
      if (s <= lens[k] || k === flats.length - 1) {
        const p = pointAtLength(flats[k].pts, flats[k].closed, s);
        const t = tangentAtLength(flats[k].pts, flats[k].closed, s);
        samples.push({ p, n: [-t[1], t[0], 0] });
        break;
      }
      s -= lens[k];
    }
  }
  return samples;
}
