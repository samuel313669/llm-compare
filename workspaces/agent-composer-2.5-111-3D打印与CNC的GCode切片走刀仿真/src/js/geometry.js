/* ============================================================================
 * SliceFlow 3D — geometry.js
 * Pure-JS 2D computational geometry toolkit + parametric industrial test models.
 * No external dependencies. Runs in both browser and Node (ES module).
 *
 * Coordinate convention:
 *   - Model local XY is centered at (0, 0); Z is up. Slicer translates by
 *     (+100, +100) to the center of the 200x200mm heatbed.
 *   - Loop orientation: outer loops are CCW (positive signed area), holes CW.
 *     Therefore "material" always lies on the LEFT side of a directed edge,
 *     and an inward offset is p + leftNormal * d for every loop.
 * ========================================================================== */

export const BED_SIZE = 200;
export const LINE_WIDTH = 0.45;           // extrusion width (mm)
export const LAYER_HEIGHT = 0.3;          // default layer height (mm)
export const FILAMENT_DIAMETER = 1.75;    // mm
export const FILAMENT_DENSITY = 1.24;     // g/cm^3 (PLA)
export const FILAMENT_AREA = Math.PI * (FILAMENT_DIAMETER / 2) ** 2; // mm^2

const EPS = 1e-9;
const TAU = Math.PI * 2;

/* ----------------------------------------------------------------------------
 * Basic polygon helpers
 * -------------------------------------------------------------------------- */

export function cleanLoop(pts, minDist = 1e-5) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (!out.length) { out.push([p[0], p[1]]); continue; }
    const q = out[out.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > minDist) out.push([p[0], p[1]]);
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= minDist) out.pop();
  }
  return out;
}

export function polygonArea(pts) {
  let s = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function polygonPerimeter(pts) {
  let s = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
}

export function loopsBounds(loops) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, count = 0;
  for (const lp of loops) {
    for (const p of lp) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      count++;
    }
  }
  if (!count) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, depth: 0 };
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
}

export function ensureCCW(pts) {
  const c = cleanLoop(pts);
  if (polygonArea(c) < 0) c.reverse();
  return c;
}

export function ensureCW(pts) {
  const c = cleanLoop(pts);
  if (polygonArea(c) > 0) c.reverse();
  return c;
}

export function translateLoop(pts, ox, oy) {
  return pts.map(p => [p[0] + ox, p[1] + oy]);
}

export function rotatePoint(x, y, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [x * c - y * s, x * s + y * c];
}

export function circle(cx, cy, r, segs = 48, startAngle = 0) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = startAngle + (i / segs) * TAU;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function roundedRect(w, h, r, segsPerCorner = 6) {
  const hw = w / 2, hh = h / 2;
  const rr = Math.min(r, hw - 1e-4, hh - 1e-4);
  const pts = [];
  const corners = [
    [hw - rr, -hh + rr, -Math.PI / 2],
    [hw - rr, hh - rr, 0],
    [-hw + rr, hh - rr, Math.PI / 2],
    [-hw + rr, -hh + rr, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= segsPerCorner; k++) {
      const a = a0 + (Math.PI / 2) * (k / segsPerCorner);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  }
  return cleanLoop(pts);
}

/* ----------------------------------------------------------------------------
 * Point-in-polygon / distance / intersection helpers
 * -------------------------------------------------------------------------- */

export function buildEdgeContext(loops) {
  const edges = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const lp of loops) {
    const n = lp.length;
    for (let i = 0; i < n; i++) {
      const a = lp[i], b = lp[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-14) continue;
      edges.push({
        ax: a[0], ay: a[1], bx: b[0], by: b[1], dx, dy, len2,
        minx: Math.min(a[0], b[0]), maxx: Math.max(a[0], b[0]),
        miny: Math.min(a[1], b[1]), maxy: Math.max(a[1], b[1]),
      });
      if (a[0] < minX) minX = a[0]; if (a[0] > maxX) maxX = a[0];
      if (a[1] < minY) minY = a[1]; if (a[1] > maxY) maxY = a[1];
      if (b[0] < minX) minX = b[0]; if (b[0] > maxX) maxX = b[0];
      if (b[1] < minY) minY = b[1]; if (b[1] > maxY) maxY = b[1];
    }
  }
  return { loops, edges, bbox: { minX, minY, maxX, maxY } };
}

export function pointInLoops(x, y, ctxOrLoops) {
  const loops = ctxOrLoops.loops || ctxOrLoops;
  let inside = false;
  for (let li = 0; li < loops.length; li++) {
    const lp = loops[li];
    for (let i = 0, j = lp.length - 1; i < lp.length; j = i++) {
      const xi = lp[i][0], yi = lp[i][1], xj = lp[j][0], yj = lp[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
  }
  return inside;
}

export function distPointSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 1e-14 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function distToLoops(x, y, loops) {
  let best = Infinity;
  for (const lp of loops) {
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i], b = lp[(i + 1) % lp.length];
      const d = distPointSegment(x, y, a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
  }
  return best;
}

function _cross(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function _onSeg(ax, ay, bx, by, px, py) {
  return px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9 &&
         py >= Math.min(ay, by) - 1e-9 && py <= Math.max(ay, by) + 1e-9;
}

export function segmentsIntersect(a, b, c, d) {
  const ax = a[0], ay = a[1], bx = b[0], by = b[1], cx = c[0], cy = c[1], dx = d[0], dy = d[1];
  const d1 = _cross(cx, cy, dx, dy, ax, ay);
  const d2 = _cross(cx, cy, dx, dy, bx, by);
  const d3 = _cross(ax, ay, bx, by, cx, cy);
  const d4 = _cross(ax, ay, bx, by, dx, dy);
  const e = 1e-9;
  if (((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e))) return true;
  if (Math.abs(d1) <= e && _onSeg(cx, cy, dx, dy, ax, ay)) return true;
  if (Math.abs(d2) <= e && _onSeg(cx, cy, dx, dy, bx, by)) return true;
  if (Math.abs(d3) <= e && _onSeg(ax, ay, bx, by, cx, cy)) return true;
  if (Math.abs(d4) <= e && _onSeg(ax, ay, bx, by, dx, dy)) return true;
  return false;
}

export function isSelfIntersecting(pts) {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      if (segmentsIntersect(a, b, pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

/* ----------------------------------------------------------------------------
 * Polyline simplification (Douglas–Peucker)
 * -------------------------------------------------------------------------- */

export function simplifyPolyline(pts, eps = 0.02) {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const eps2 = eps * eps;
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b <= a + 1) continue;
    const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      let d;
      if (len2 < 1e-14) {
        d = (pts[i][0] - ax) ** 2 + (pts[i][1] - ay) ** 2;
      } else {
        let t = ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = ax + dx * t, py = ay + dy * t;
        d = (pts[i][0] - px) ** 2 + (pts[i][1] - py) ** 2;
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps2 && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx]);
      stack.push([idx, b]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push([pts[i][0], pts[i][1]]);
  return out;
}

export function simplifyClosed(points, eps = 0.02) {
  let pts = cleanLoop(points, 1e-4);
  if (pts.length <= 3) return pts;
  // split ring on the vertex farthest from pts[0]
  let idx = 1, maxD = -1;
  const p0 = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2;
    if (d > maxD) { maxD = d; idx = i; }
  }
  const chain1 = pts.slice(0, idx + 1);
  const chain2 = pts.slice(idx).concat([[p0[0], p0[1]]]);
  const s1 = simplifyPolyline(chain1, eps);
  const s2 = simplifyPolyline(chain2, eps);
  const res = s1.concat(s2.slice(1, -1));
  return cleanLoop(res, 1e-4);
}

/* ----------------------------------------------------------------------------
 * Robust polygon offset via normal sampling + distance-field validation
 *
 * For every input loop we walk its edges, sample points at `step` spacing and
 * push each sample along the MATERIAL-side normal by distance d. A sample is
 * kept only if the shifted point is inside the material region and its
 * distance to the whole boundary is >= d (within tolerance). This naturally
 * trims collapsed features, trims self-overlapping corners and works for both
 * outer loops (CCW) and holes (CW) without a heavy clipping library.
 * -------------------------------------------------------------------------- */

function _pointMeetsMinDist(x, y, ctx, lim) {
  const lim2 = lim * lim;
  const edges = ctx.edges;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (x < e.minx - lim || x > e.maxx + lim || y < e.miny - lim || y > e.maxy + lim) continue;
    let t = ((x - e.ax) * e.dx + (y - e.ay) * e.dy) / e.len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (e.ax + e.dx * t), dy = y - (e.ay + e.dy * t);
    if (dx * dx + dy * dy < lim2) return false;
  }
  return true;
}

function _validateOffsetPoint(x, y, ctx, d, tol) {
  const bb = ctx.bbox;
  if (x < bb.minX - 1e-6 || x > bb.maxX + 1e-6 || y < bb.minY - 1e-6 || y > bb.maxY + 1e-6) return false;
  const edges = ctx.edges;
  const lim = Math.max(0, d - tol);
  const lim2 = lim * lim;
  let inside = false;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if ((e.ay > y) !== (e.by > y)) {
      const xx = e.ax + ((y - e.ay) * (e.bx - e.ax)) / (e.by - e.ay);
      if (x < xx) inside = !inside;
    }
    if (lim > 0 && x >= e.minx - lim && x <= e.maxx + lim && y >= e.miny - lim && y <= e.maxy + lim) {
      let t = ((x - e.ax) * e.dx + (y - e.ay) * e.dy) / e.len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (e.ax + e.dx * t), dy = y - (e.ay + e.dy * t);
      if (dx * dx + dy * dy < lim2) return false;
    }
  }
  return inside;
}

function _bridgeOK(a, b, ctx, lim) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1e-6) return true;
  const steps = Math.max(2, Math.ceil(len / 0.45));
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    if (!pointInLoops(x, y, ctx)) return false;
    if (!_pointMeetsMinDist(x, y, ctx, lim)) return false;
  }
  return true;
}

/**
 * Offset every loop towards the material side by distance d.
 * @param {Array<Array<[number,number]>>} loops normalized loops (outer CCW, holes CW)
 * @param {number} d positive offset distance in mm
 * @param {{step?:number,tol?:number,eps?:number,ctx?:object}} [opts]
 * @returns {Array<{pts:Array<[number,number]>, src:number, area:number}>}
 */
export function offsetLoops(loops, d, opts = {}) {
  if (!(d > 0)) {
    return loops.map((lp, i) => ({ pts: lp.map(p => [p[0], p[1]]), src: i, area: Math.abs(polygonArea(lp)) }))
      .filter(o => o.pts.length >= 3 && o.area > 1e-6);
  }
  const step = opts.step ?? 0.6;
  const tol = opts.tol ?? 0.04;
  const eps = opts.eps ?? 0.02;
  const ctx = opts.ctx || buildEdgeContext(loops);
  const bridgeLim = Math.max(0.02, d * 0.42);
  const out = [];

  for (let li = 0; li < loops.length; li++) {
    const loop = loops[li];
    const n = loop.length;
    if (n < 3) continue;

    // 1) normal sampling along each edge (start point inclusive, end exclusive)
    const qx = [], qy = [];
    for (let ei = 0; ei < n; ei++) {
      const a = loop[ei], b = loop[(ei + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      const nx = -dy / len, ny = dx / len;
      const cnt = Math.max(1, Math.ceil(len / step));
      for (let k = 0; k < cnt; k++) {
        const t = k / cnt;
        qx.push(a[0] + dx * t + nx * d);
        qy.push(a[1] + dy * t + ny * d);
      }
    }
    const m = qx.length;
    if (m < 3) continue;

    // 2) validate against the full material region
    const valid = new Uint8Array(m);
    let firstInvalid = -1;
    for (let i = 0; i < m; i++) {
      const ok = _validateOffsetPoint(qx[i], qy[i], ctx, d, tol);
      valid[i] = ok ? 1 : 0;
      if (!ok && firstInvalid < 0) firstInvalid = i;
    }

    if (firstInvalid < 0) {
      const raw = [];
      for (let i = 0; i < m; i++) raw.push([qx[i], qy[i]]);
      const poly = simplifyClosed(raw, eps);
      const area = Math.abs(polygonArea(poly));
      if (poly.length >= 3 && area > 0.03) out.push({ pts: poly, src: li, area });
      continue;
    }

    // 3) collect cyclic runs of valid samples
    const runs = [];
    let cur = null;
    for (let k = 1; k <= m; k++) {
      const i = (firstInvalid + k) % m;
      if (valid[i]) {
        if (!cur) { cur = []; runs.push(cur); }
        cur.push([qx[i], qy[i]]);
      } else {
        cur = null;
      }
    }
    if (!runs.length) continue;

    // 4) merge runs across small gaps when the bridge stays inside valid material
    const groups = [runs[0].slice()];
    for (let r = 1; r < runs.length; r++) {
      const g = groups[groups.length - 1];
      const end = g[g.length - 1];
      const start = runs[r][0];
      if (_bridgeOK(end, start, ctx, bridgeLim)) g.push(...runs[r]);
      else groups.push(runs[r].slice());
    }
    if (groups.length > 1) {
      const last = groups[groups.length - 1];
      if (_bridgeOK(last[last.length - 1], groups[0][0], ctx, bridgeLim)) {
        groups[0] = last.concat(groups[0]);
        groups.pop();
      }
    }

    for (const grp of groups) {
      if (grp.length < 2) continue;
      const poly = simplifyClosed(grp, eps);
      const area = Math.abs(polygonArea(poly));
      if (poly.length >= 3 && area > 0.03) out.push({ pts: poly, src: li, area });
    }
  }
  return out;
}

/* ----------------------------------------------------------------------------
 * Scan-line / segment clipping against an even-odd region (outer + holes)
 * -------------------------------------------------------------------------- */

/**
 * Clip an infinite line P(s) = (ox,oy) + s*(dx,dy) against loops using even-odd.
 * @returns {Array<{s0:number,s1:number}>} inside intervals ordered by s
 */
export function clipInfiniteLine(loops, ox, oy, dx, dy) {
  const px = -dy, py = dx; // perpendicular
  const ts = [];
  for (let li = 0; li < loops.length; li++) {
    const lp = loops[li];
    for (let i = 0, j = lp.length - 1; i < lp.length; j = i++) {
      const ax = lp[j][0] - ox, ay = lp[j][1] - oy;
      const bx = lp[i][0] - ox, by = lp[i][1] - oy;
      const qa = ax * px + ay * py, qb = bx * px + by * py;
      if ((qa > 0) !== (qb > 0)) {
        const sa = ax * dx + ay * dy, sb = bx * dx + by * dy;
        ts.push(sa + (sb - sa) * (-qa) / (qb - qa));
      }
    }
  }
  ts.sort((a, b) => a - b);
  const res = [];
  for (let i = 0; i + 1 < ts.length; i += 2) {
    const s0 = ts[i], s1 = ts[i + 1];
    if (s1 - s0 > 0.05) res.push({ s0, s1 });
  }
  return res;
}

/**
 * Clip a finite segment a->b against loops using even-odd.
 * @returns {Array<[x0,y0,x1,y1]>} sub segments inside the region
 */
export function clipSegmentToLoops(loops, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return [];
  const ts = [0, 1];
  for (let li = 0; li < loops.length; li++) {
    const lp = loops[li];
    for (let i = 0, j = lp.length - 1; i < lp.length; j = i++) {
      const cx = lp[j][0], cy = lp[j][1];
      const rx = lp[i][0] - cx, ry = lp[i][1] - cy;
      const den = dx * ry - dy * rx;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((cx - ax) * ry - (cy - ay) * rx) / den;
      const u = ((cx - ax) * dy - (cy - ay) * dx) / den;
      if (t > 1e-7 && t < 1 - 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) ts.push(t);
    }
  }
  ts.sort((a, b) => a - b);
  const uniq = [];
  for (const t of ts) {
    if (!uniq.length || t - uniq[uniq.length - 1] > 1e-6) uniq.push(t);
  }
  const segs = [];
  for (let i = 0; i + 1 < uniq.length; i++) {
    const t0 = uniq[i], t1 = uniq[i + 1];
    if (t1 - t0 < 1e-6) continue;
    const tm = (t0 + t1) / 2;
    const mx = ax + dx * tm, my = ay + dy * tm;
    if (pointInLoops(mx, my, loops)) {
      segs.push([ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1]);
    }
  }
  return segs;
}

/**
 * Bbox-accelerated segment clipping against a prebuilt edge context.
 * @param {object} ctx result of buildEdgeContext(loops)
 * @returns {Array<[x0,y0,x1,y1]>}
 */
export function clipSegmentToLoopsCtx(ctx, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return [];
  const sminx = Math.min(ax, bx) - 1e-9, smaxx = Math.max(ax, bx) + 1e-9;
  const sminy = Math.min(ay, by) - 1e-9, smaxy = Math.max(ay, by) + 1e-9;
  const ts = [0, 1];
  const edges = ctx.edges;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.maxx < sminx || e.minx > smaxx || e.maxy < sminy || e.miny > smaxy) continue;
    const den = dx * e.dy - dy * e.dx;
    if (Math.abs(den) < 1e-12) continue;
    const cax = e.ax - ax, cay = e.ay - ay;
    const t = (cax * e.dy - cay * e.dx) / den;
    const u = (cax * dy - cay * dx) / den;
    if (t > 1e-7 && t < 1 - 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) ts.push(t);
  }
  ts.sort((a, b) => a - b);
  const uniq = [];
  for (const t of ts) {
    if (!uniq.length || t - uniq[uniq.length - 1] > 1e-6) uniq.push(t);
  }
  const segs = [];
  for (let i = 0; i + 1 < uniq.length; i++) {
    const t0 = uniq[i], t1 = uniq[i + 1];
    if (t1 - t0 < 1e-6) continue;
    const tm = (t0 + t1) / 2;
    if (pointInLoops(ax + dx * tm, ay + dy * tm, ctx)) {
      segs.push([ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1]);
    }
  }
  return segs;
}

/* ----------------------------------------------------------------------------
 * Model 01 — Through-hole mechanical mounting bracket
 *   z 0..8   : 92x60 rounded base plate with 4 mounting holes + 1 large center hole
 *   z 8..42  : upright wall 68x16 with 3 lightening holes + 2 tapered gusset ribs
 * -------------------------------------------------------------------------- */

function _bracketSection(z) {
  if (z <= 0 || z > 42) return null;
  if (z <= 8) {
    const outer = [ensureCCW(roundedRect(92, 60, 8, 6))];
    const holes = [];
    for (const [cx, cy] of [[-34, -20], [34, -20], [34, 20], [-34, 20]]) {
      holes.push(ensureCW(circle(cx, cy, 4.2, 32)));
    }
    holes.push(ensureCW(circle(0, 3, 12, 48)));
    return { outer, holes };
  }
  // upright wall + two gusset ribs tapering from 16mm (z=8) to 0 (z=40)
  let outerPoly;
  const depth = 16 * (40 - z) / 32;
  if (depth >= 0.8) {
    const yT = -16 + depth;
    outerPoly = [
      [-34, -32], [34, -32], [34, yT], [24, yT], [24, -16],
      [-24, -16], [-24, yT], [-34, yT],
    ];
  } else {
    outerPoly = [[-34, -32], [34, -32], [34, -16], [-34, -16]];
  }
  const holes = [];
  for (const cx of [-18, 0, 18]) holes.push(ensureCW(circle(cx, -24, 4.0, 32)));
  return { outer: [ensureCCW(outerPoly)], holes };
}

/* ----------------------------------------------------------------------------
 * Model 02 — Twisting spiral vase (lobed thin-wall shell, hollow with solid foot)
 * -------------------------------------------------------------------------- */

const VASE_HEIGHT = 80;
const VASE_CTRL = [[0, 16], [0.12, 20.5], [0.38, 29.5], [0.62, 28.5], [0.84, 16.5], [1, 21]];

function _vaseBaseRadius(u) {
  for (let i = 0; i + 1 < VASE_CTRL.length; i++) {
    const [u0, r0] = VASE_CTRL[i], [u1, r1] = VASE_CTRL[i + 1];
    if (u <= u1 || i === VASE_CTRL.length - 2) {
      const t = Math.max(0, Math.min(1, (u - u0) / (u1 - u0)));
      const s = t * t * (3 - 2 * t);
      return r0 + (r1 - r0) * s;
    }
  }
  return VASE_CTRL[VASE_CTRL.length - 1][1];
}

function _vaseSection(z, params) {
  if (z <= 0 || z > VASE_HEIGHT) return null;
  const u = z / VASE_HEIGHT;
  const wallCount = params?.wallCount ?? 2;
  const lw = LINE_WIDTH;
  // wall thickness = 2 * wallCount * lineWidth  -> 2*wallCount perimeter loops fill it
  const wallT = Math.max(0.9, 2 * wallCount * lw);
  const R0 = _vaseBaseRadius(u);
  const twist = u * 2.618; // 150° total twist across the full height
  const N = 84;
  const outer = [], hole = [];
  const solidFoot = z <= 1.2;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    const lobe = 1 + 0.1 * Math.cos(6 * (th - twist)) + 0.035 * Math.cos(2 * (th - twist * 0.5));
    const r = R0 * lobe;
    outer.push([Math.cos(th) * r, Math.sin(th) * r]);
    if (!solidFoot) {
      // radial approximation of normal offset (lobes are shallow, scale 1.08 compensates slope)
      const rIn = Math.max(1.2, r - wallT * 1.08);
      hole.push([Math.cos(th) * rIn, Math.sin(th) * rIn]);
    }
  }
  return {
    outer: [ensureCCW(outer)],
    holes: solidFoot ? [] : [ensureCW(hole)],
    noInfill: !solidFoot, // thin shell wall is fully occupied by perimeters
  };
}

/* ----------------------------------------------------------------------------
 * Model 03 — Stepped / twisted pyramid (8 tiers, chamfered squares, 11°/tier)
 * -------------------------------------------------------------------------- */

const PYRAMID_TIERS = [56, 49, 42, 35, 28, 21, 14, 8];
const PYRAMID_TIER_H = 8;
const PYRAMID_HEIGHT = PYRAMID_TIERS.length * PYRAMID_TIER_H;
const PYRAMID_TWIST = 11 * Math.PI / 180;

function _pyramidSection(z) {
  if (z <= 0 || z > PYRAMID_HEIGHT) return null;
  const ti = Math.min(PYRAMID_TIERS.length - 1, Math.floor(z / PYRAMID_TIER_H));
  const a = PYRAMID_TIERS[ti];
  const c = a * 0.24;
  const rot = ti * PYRAMID_TWIST;
  const base = [
    [-a + c, -a], [a - c, -a], [a, -a + c], [a, a - c],
    [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c],
  ];
  const outer = base.map(([x, y]) => rotatePoint(x, y, rot));
  return { outer: [ensureCCW(outer)], holes: [] };
}

/* ----------------------------------------------------------------------------
 * Model 04 — Involute-flavor spur gear (18 teeth, keyed bore, lightening holes, hub)
 *   z 0..12  : gear web with keyed bore + 5 lightening holes
 *   z 12..20 : raised hub ring with keyed bore
 * -------------------------------------------------------------------------- */

function _involuteGearOutline() {
  const m = 3, z = 18, alpha = 20 * Math.PI / 180;
  const rp = (m * z) / 2;                 // 27
  const rb = rp * Math.cos(alpha);        // base circle
  const ra = rp + m;                      // addendum 30
  const rf = rp - 1.25 * m;               // dedendum 23.25
  const inv = (a) => Math.tan(a) - a;
  const invP = inv(alpha);
  const thetaAt = (r) => {
    if (r <= rb) return Math.PI / (2 * z) + invP;
    const ar = Math.acos(Math.max(-1, Math.min(1, rb / r)));
    return Math.PI / (2 * z) + invP - inv(ar);
  };
  const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const pitch = TAU / z;
  const thRoot = thetaAt(rb);
  const thTip = thetaAt(ra);
  const pts = [];
  const flankSteps = 8, tipSteps = 3, rootSteps = 3;
  for (let i = 0; i < z; i++) {
    const c = i * pitch;
    // left flank (lower angle) : root -> base (radial) -> tip (involute)
    pts.push(polar(rf, c - thRoot));
    pts.push(polar(rb, c - thRoot));
    for (let k = 1; k <= flankSteps; k++) {
      const r = rb + (ra - rb) * (k / flankSteps);
      pts.push(polar(r, c - thetaAt(r)));
    }
    // tip arc
    for (let k = 1; k < tipSteps; k++) {
      const a = c - thTip + (2 * thTip) * (k / tipSteps);
      pts.push(polar(ra, a));
    }
    pts.push(polar(ra, c + thTip));
    // right flank : tip -> base -> root
    for (let k = flankSteps - 1; k >= 0; k--) {
      const r = rb + (ra - rb) * (k / flankSteps);
      pts.push(polar(r, c + thetaAt(r)));
    }
    pts.push(polar(rf, c + thRoot));
    // root arc toward next tooth
    const aEnd = c + pitch - thRoot;
    for (let k = 1; k < rootSteps; k++) {
      pts.push(polar(rf, c + thRoot + (aEnd - (c + thRoot)) * (k / rootSteps)));
    }
  }
  return ensureCCW(cleanLoop(pts, 1e-4));
}

function _keyedBore(r, halfW, keyDepth, segs = 44) {
  const a0 = Math.asin(Math.min(0.95, halfW / r));
  const x0 = Math.sqrt(r * r - halfW * halfW);
  const pts = [];
  const aStart = a0, aEnd = TAU - a0;
  const n = segs;
  for (let i = 0; i <= n; i++) {
    const a = aStart + (aEnd - aStart) * (i / n);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // note: last circle point is (x0, -halfW)
  pts.push([r + keyDepth, -halfW], [r + keyDepth, halfW]);
  return pts; // CCW outline, caller reverses for hole
}

const _GEAR_OUTLINE = _involuteGearOutline();
const _GEAR_BORE = ensureCW(_keyedBore(7.0, 2.2, 2.2));
const _GEAR_WEB_HOLES = (() => {
  const arr = [];
  for (let k = 0; k < 5; k++) {
    const a = (Math.PI / 2) + k * (TAU / 5);
    arr.push(ensureCW(circle(Math.cos(a) * 15.2, Math.sin(a) * 15.2, 3.8, 30)));
  }
  return arr;
})();
const _HUB_OUTER = ensureCCW(circle(0, 0, 13.5, 56));

function _gearSection(z) {
  if (z <= 0 || z > 20) return null;
  if (z <= 12) {
    return { outer: [_GEAR_OUTLINE], holes: [_GEAR_BORE, ..._GEAR_WEB_HOLES] };
  }
  return { outer: [_HUB_OUTER], holes: [_GEAR_BORE] };
}

/* ----------------------------------------------------------------------------
 * Model registry / metadata
 * -------------------------------------------------------------------------- */

export const PRESET_META = [
  {
    id: 'bracket', num: '01', name: '带通孔机械安装支架', short: 'MOUNTING BRACKET',
    tag: '5 通孔 · 加强筋', height: 42, dims: [92, 60, 42],
  },
  {
    id: 'vase', num: '02', name: '扭转螺旋花瓶', short: 'SPIRAL VASE',
    tag: '6 瓣扭转 · 薄壁壳体', height: 80, dims: [62, 62, 80],
  },
  {
    id: 'pyramid', num: '03', name: '阶梯金字塔', short: 'STEPPED PYRAMID',
    tag: '8 层台阶 · 逐层收缩', height: 64, dims: [112, 112, 64],
  },
  {
    id: 'gear', num: '04', name: '渐开线风味直齿齿轮', short: 'SPUR GEAR · 18T',
    tag: '18 齿 · 键槽轴孔', height: 20, dims: [60, 60, 20],
  },
];

export function getPresetMeta(id) {
  return PRESET_META.find(m => m.id === id) || PRESET_META[0];
}

/**
 * Build a preset model object.
 * @param {'bracket'|'vase'|'pyramid'|'gear'} id
 */
export function buildPresetModel(id) {
  const meta = getPresetMeta(id);
  let section, bounds, dims = meta.dims.slice();
  if (id === 'vase') {
    section = (z, params) => _vaseSection(z, params);
    bounds = { minX: -31, maxX: 31, minY: -31, maxY: 31, width: 62, depth: 62, height: 80 };
  } else if (id === 'pyramid') {
    section = (z) => _pyramidSection(z);
    bounds = { minX: -71, maxX: 71, minY: -71, maxY: 71, width: 142, depth: 142, height: 64 };
    dims = [112, 112, 64];
  } else if (id === 'gear') {
    section = (z) => _gearSection(z);
    bounds = { minX: -30, maxX: 30, minY: -30, maxY: 30, width: 60, depth: 60, height: 20 };
  } else {
    section = (z) => _bracketSection(z);
    bounds = { minX: -46, maxX: 46, minY: -30, maxY: 30, width: 92, depth: 60, height: 42 };
  }
  return {
    id: meta.id, num: meta.num, name: meta.name, short: meta.short, tag: meta.tag,
    height: meta.height, dims, bounds, section, isCustom: false,
  };
}

/* ----------------------------------------------------------------------------
 * Custom 2D polygon extrusion model
 * -------------------------------------------------------------------------- */

export function validateCustomPolygon(points) {
  const pts = cleanLoop(points || [], 1e-6);
  if (pts.length < 3) return { ok: false, error: '至少需要 3 个顶点', pts };
  const area = polygonArea(pts);
  if (Math.abs(area) < 25) return { ok: false, error: '轮廓面积过小（至少 25 mm²）', pts };
  if (isSelfIntersecting(pts)) return { ok: false, error: '轮廓存在自相交，请调整顶点', pts };
  return { ok: true, error: null, pts: ensureCCW(pts), area: Math.abs(area), perimeter: polygonPerimeter(pts) };
}

/**
 * Build an extruded body from a closed 2D polygon.
 * wallThickness > 0 produces a hollow shell (inner cavity = inward offset),
 * wallThickness = 0 produces a solid extrusion.
 */
export function buildCustomModel(data) {
  const raw = ensureCCW(cleanLoop(data.points || [], 1e-4));
  const height = Math.max(2, Math.min(140, Number(data.height) || 30));
  const wallThickness = Math.max(0, Math.min(20, Number(data.wallThickness) || 0));

  // center the polygon on origin
  const b = loopsBounds([raw]);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const outer = raw.map(([x, y]) => [x - cx, y - cy]);
  const outerArea = Math.abs(polygonArea(outer));

  let hole = null;
  if (wallThickness > 0.05) {
    const res = offsetLoops([outer], wallThickness, { step: 0.35, eps: 0.02 });
    if (res.length) {
      // pick the largest resulting loop that still leaves a sensible cavity
      res.sort((a, c) => c.area - a.area);
      const cand = res[0];
      if (cand.pts.length >= 3 && cand.area > 4 && cand.area < outerArea * 0.985) {
        hole = ensureCW(cand.pts);
      }
    }
  }

  const bOuter = loopsBounds([outer]);
  const dims = [Math.round(bOuter.width * 100) / 100, Math.round(bOuter.depth * 100) / 100, height];
  const bounds = {
    minX: bOuter.minX, maxX: bOuter.maxX, minY: bOuter.minY, maxY: bOuter.maxY,
    width: bOuter.width, depth: bOuter.depth, height,
  };
  const section = (z) => {
    if (z <= 0 || z > height) return null;
    return { outer: [outer], holes: hole ? [[...hole]] : [] };
  };
  return {
    id: 'custom', num: '05', name: '手绘截面拉伸体', short: 'CUSTOM EXTRUSION',
    tag: `手绘 ${outer.length} 顶点 · 壁厚 ${wallThickness} mm`,
    height, dims, bounds, section, isCustom: true,
    custom: { points: outer.map(p => [p[0], p[1]]), height, wallThickness, outerArea, holeArea: hole ? Math.abs(polygonArea(hole)) : 0 },
  };
}

export function computeModelBounds(model) {
  if (model.bounds && !model.isCustom) return model.bounds;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const steps = Math.max(8, Math.ceil(model.height / 1.5));
  for (let i = 0; i <= steps; i++) {
    const z = Math.min(model.height - 1e-4, (i + 0.5) / (steps + 1) * model.height);
    const sec = model.section(z, { wallCount: 2 });
    if (!sec) continue;
    for (const lp of sec.outer) for (const p of lp) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, depth: 0, height: model.height };
  return { minX, maxX, minY, maxY, width: maxX - minX, depth: maxY - minY, height: model.height };
}