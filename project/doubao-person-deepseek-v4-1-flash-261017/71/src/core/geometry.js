// 矢量几何：基础形状、修剪路径、重复器、布尔运算、路径形变、三角化

import earcut from '../../vendor/earcut.js';
import polygonClipping from '../../vendor/polygon-clipping.esm.js';
import {
  makeContour, cloneContour, flattenContour, polylineLength, samplePolyline, polygonArea,
  pointInPolygon, contourBounds, trimPolyline, polylineToSmoothContour, transformContour
} from './bezier.js';
import { clamp, lerp } from './util.js';

const KAPPA = 0.5522847498;

export function rectContour(w, h, roundness = 0, cx = 0, cy = 0, rotationDeg = 0) {
  const hw = w / 2, hh = h / 2;
  const r = clamp(roundness, 0, Math.min(Math.abs(hw), Math.abs(hh)));
  let verts;
  if (r < 1e-4) {
    verts = [
      { v: [-hw, -hh], in: [0, 0], out: [0, 0] }, { v: [hw, -hh], in: [0, 0], out: [0, 0] },
      { v: [hw, hh], in: [0, 0], out: [0, 0] }, { v: [-hw, hh], in: [0, 0], out: [0, 0] }
    ];
  } else {
    const k = r * (1 - KAPPA);
    // 每个角两个顶点 + 贝塞尔手柄
    verts = [
      { v: [-hw + r, -hh], in: [-r * KAPPA, 0], out: [0, 0] },
      { v: [hw - r, -hh], in: [0, 0], out: [r * KAPPA, 0] },
      { v: [hw, -hh + r], in: [0, -r * KAPPA], out: [0, 0] },
      { v: [hw, hh - r], in: [0, 0], out: [0, r * KAPPA] },
      { v: [hw - r, hh], in: [r * KAPPA, 0], out: [0, 0] },
      { v: [-hw + r, hh], in: [0, 0], out: [-r * KAPPA, 0] },
      { v: [-hw, hh - r], in: [0, r * KAPPA], out: [0, 0] },
      { v: [-hw, -hh + r], in: [0, 0], out: [0, -r * KAPPA] }
    ];
    void k;
  }
  const c = { closed: true, vertices: verts };
  return transformContourByCenter(c, cx, cy, rotationDeg);
}

function transformContourByCenter(c, cx, cy, rotationDeg) {
  if (!cx && !cy && !rotationDeg) return c;
  const a = rotationDeg * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  const tf = (p) => [cx + p[0] * co - p[1] * si, cy + p[0] * si + p[1] * co];
  return transformContour(c, tf);
}

export function ellipseContour(w, h, cx = 0, cy = 0, rotationDeg = 0) {
  const rx = w / 2, ry = h / 2;
  const kx = rx * KAPPA, ky = ry * KAPPA;
  const verts = [
    { v: [rx, 0], in: [0, ky], out: [0, -ky] },
    { v: [0, -ry], in: [kx, 0], out: [-kx, 0] },
    { v: [-rx, 0], in: [0, -ky], out: [0, ky] },
    { v: [0, ry], in: [-kx, 0], out: [kx, 0] }
  ];
  return transformContourByCenter({ closed: true, vertices: verts }, cx, cy, rotationDeg);
}

export function cloneContours(contours) { return (contours || []).map(cloneContour); }

export function transformContours(contours, fn) {
  return contours.map(c => {
    const vertices = c.vertices.map(v => ({
      v: fn(v.v),
      in: [v.in[0], v.in[1]],
      out: [v.out[0], v.out[1]]
    }));
    // 手柄也需要跟随旋转/缩放：通过差分变换（支持仿射变换）
    vertices.forEach((nv, i) => {
      const ov = c.vertices[i];
      const pin = fn([ov.v[0] + ov.in[0], ov.v[1] + ov.in[1]]);
      const pout = fn([ov.v[0] + ov.out[0], ov.v[1] + ov.out[1]]);
      nv.in = [pin[0] - nv.v[0], pin[1] - nv.v[1]];
      nv.out = [pout[0] - nv.v[0], pout[1] - nv.v[1]];
    });
    return { closed: c.closed !== false, vertices };
  });
}

export function boundsOfContours(contours) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of contours || []) {
    const pts = flattenContour(c, 0.5);
    for (const p of pts) {
      if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1];
    }
  }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function reverseContour(c) {
  const vertices = [...c.vertices].reverse().map(v => ({ v: [v.v[0], v.v[1]], in: [v.out[0], v.out[1]], out: [v.in[0], v.in[1]] }));
  return { closed: c.closed !== false, vertices };
}

// 计算每个轮廓的嵌套深度（偶数深度为外轮廓，奇数深度为孔洞）
export function classifyRings(rings) {
  // rings: [{pts, area, bbox}]
  const items = rings.map((pts, i) => {
    const area = polygonArea(pts);
    const bbox = contourBounds(pts);
    return { i, pts, area, absArea: Math.abs(area), bbox, parent: -1, depth: 0 };
  });
  const order = [...items].sort((a, b) => b.absArea - a.absArea);
  for (const it of order) {
    // 找包含它的最小轮廓作为父级
    let parent = null;
    const testPt = it.pts[0];
    for (const cand of order) {
      if (cand === it) continue;
      if (cand.absArea <= it.absArea) break;
      if (testPt[0] < cand.bbox.x || testPt[0] > cand.bbox.x + cand.bbox.w || testPt[1] < cand.bbox.y || testPt[1] > cand.bbox.y + cand.bbox.h) continue;
      if (pointInPolygon(testPt, cand.pts)) { parent = cand; break; }
    }
    it.parent = parent ? parent.i : -1;
  }
  const computeDepth = (it, guard = 0) => {
    if (it.parent < 0) return 0;
    const p = items[it.parent];
    return 1 + computeDepth(p, guard + 1);
  };
  for (const it of items) it.depth = computeDepth(it);
  return items;
}

// 将轮廓组转换为多边形的环组（外环 + 孔洞），按嵌套奇偶分组
export function contoursToPolygons(contours, tol = 0.4) {
  const flat = contours.map(c => ({ contour: c, pts: flattenContour(c, tol) })).filter(o => o.pts.length >= 3);
  const rings = flat.map(o => o.pts);
  const infos = classifyRings(rings);
  const polygons = [];
  const evenByIndex = new Map();
  for (const info of infos) {
    if (info.depth % 2 === 0) {
      const poly = { outer: flat[info.i], holes: [], info };
      polygons.push(poly);
      evenByIndex.set(info.i, poly);
    }
  }
  for (const info of infos) {
    if (info.depth % 2 === 1) {
      // 找到直接父级（深度为偶数）
      let p = info.parent;
      let guard = 0;
      while (p >= 0 && infos.find(x => x.i === p).depth % 2 !== 0 && guard++ < 64) p = infos.find(x => x.i === p).parent;
      const poly = evenByIndex.get(p);
      if (poly) poly.holes.push(flat[info.i]);
    }
  }
  return polygons;
}

function ringToContour(ring) {
  const pts = ring.map(p => [p[0], p[1]]);
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-7) pts.pop();
  return makeContour(pts, true);
}

function polygonsFromClipping(multiPoly) {
  const contours = [];
  const toMulti = [];
  for (const poly of multiPoly) {
    const ringList = poly.map(r => r.slice());
    toMulti.push(ringList);
    for (let ri = 0; ri < ringList.length; ri++) {
      const pts = ringList[ri];
      const clean = pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-7 ? pts.slice(0, -1) : pts;
      if (clean.length >= 3) contours.push(makeContour(clean, true));
    }
  }
  return { contours, multi: toMulti };
}

function contoursToMulti(contours) {
  const polys = contoursToPolygons(contours, 0.35);
  return polys.map(poly => {
    const rings = [];
    const outer = poly.outer.pts.map(p => [p[0], p[1]]);
    if (outer.length >= 3) rings.push(outer);
    for (const h of poly.holes) if (h.pts.length >= 3) rings.push(h.pts.map(p => [p[0], p[1]]));
    return rings;
  }).filter(r => r.length > 0);
}

// 布尔运算：union / subtract / intersect / xor
export function booleanContours(aContours, bContours, op = 'union') {
  const a = contoursToMulti(aContours || []);
  const b = contoursToMulti(bContours || []);
  if (!a.length && !b.length) return [];
  let res;
  try {
    if (op === 'union') res = polygonClipping.union(a, b);
    else if (op === 'subtract' || op === 'difference') res = polygonClipping.difference(a, b);
    else if (op === 'intersect' || op === 'intersection') res = polygonClipping.intersection(a, b);
    else if (op === 'xor') res = polygonClipping.xor(a, b);
    else res = a;
  } catch (e) {
    res = a;
  }
  return polygonsFromClipping(res).contours;
}

// 修剪路径：沿所有轮廓的实际总长度推进；start / end ∈ [0,1]，offset 平移范围（可环绕）
export function applyTrim(contours, start, end, offset = 0) {
  const eps = 1e-5;
  const items = [];
  for (const c of contours) {
    const closed = c.closed !== false;
    const pts = flattenContour(c, 0.3);
    if (pts.length < 2) continue;
    items.push({ c, pts, closed, len: polylineLength(pts, closed) });
  }
  const total = items.reduce((s, it) => s + it.len, 0);
  if (total < 1e-9) return [];
  let span = end - start;
  if (span <= eps) return [];
  span = Math.min(span, 1);
  let s = start + offset;
  s = ((s % 1) + 1) % 1;
  const w0 = s * total, w1 = w0 + span * total;
  const windows = w1 <= total + 1e-7 ? [[w0, Math.min(w1, total)]] : [[w0, total], [0, w1 - total]];
  const out = [];
  let base = 0;
  for (const it of items) {
    const c0 = base, c1 = base + it.len;
    base = c1;
    if (it.len < 1e-9) continue;
    for (const [a, b] of windows) {
      const lo = Math.max(c0, a) - c0, hi = Math.min(c1, b) - c0;
      if (hi - lo <= eps * it.len) continue;
      const f0 = clamp(lo / it.len, 0, 1), f1 = clamp(hi / it.len, 0, 1);
      if (f0 <= 1e-6 && f1 >= 1 - 1e-6) { out.push(cloneContour(it.c)); continue; }
      let seg;
      if (!it.closed) seg = trimPolyline(it.pts, f0, f1, false);
      else {
        // 闭合轮廓局部区间：先按闭合取模，不跨越起点时可直接裁剪
        seg = trimPolyline(it.pts, f0, f1, true);
      }
      if (seg.length >= 2) out.push(makeContour(seg, false));
    }
  }
  return out;
}

// 重复器：生成 copies 份，逐份累乘变换
export function applyRepeater(contours, opts = {}) {
  const copies = Math.max(1, Math.min(400, Math.round(opts.copies ?? 3)));
  const pos = opts.position || [0, 0];
  const rot = (opts.rotation ?? 0) * Math.PI / 180;
  const scale = (opts.scale ?? 100) / 100;
  const anchor = opts.anchor || [0, 0];
  if (copies <= 1 && pos[0] === 0 && pos[1] === 0 && rot === 0 && scale === 1) return cloneContours(contours);
  // 单步仿射矩阵（2D 齐次）：T(anchor + pos) * R * S * T(-anchor)
  const co = Math.cos(rot), si = Math.sin(rot);
  const a0 = co * scale, b0 = si * scale, c0 = -si * scale, d0 = co * scale;
  const ax = anchor[0], ay = anchor[1];
  const step = {
    a: a0, b: b0, c: c0, d: d0,
    e: ax + pos[0] - (a0 * ax + c0 * ay),
    f: ay + pos[1] - (b0 * ax + d0 * ay)
  };
  const mul = (m, n) => ({
    a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f
  });
  let cur = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const out = [];
  const applyMat = (m, p) => [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
  for (let k = 0; k < copies; k++) {
    for (const c of contours) {
      const vertices = c.vertices.map(v => {
        const nv = applyMat(cur, v.v);
        const pin = applyMat(cur, [v.v[0] + v.in[0], v.v[1] + v.in[1]]);
        const pout = applyMat(cur, [v.v[0] + v.out[0], v.v[1] + v.out[1]]);
        return { v: nv, in: [pin[0] - nv[0], pin[1] - nv[1]], out: [pout[0] - nv[0], pout[1] - nv[1]] };
      });
      out.push({ closed: c.closed !== false, vertices });
    }
    cur = mul(step, cur);
  }
  return out;
}

// 轮廓配对（主轮廓 + 孔洞）
function orderContoursForMorph(contours) {
  const flat = contours.map(c => ({ c, pts: flattenContour(c, 0.4) })).filter(o => o.pts.length >= 3);
  if (!flat.length) return [];
  const infos = classifyRings(flat.map(o => o.pts));
  const items = flat.map((o, i) => {
    const info = infos[i];
    const cx = o.pts.reduce((s, p) => s + p[0], 0) / o.pts.length;
    const cy = o.pts.reduce((s, p) => s + p[1], 0) / o.pts.length;
    return { c: o.c, pts: o.pts, depth: info.depth, absArea: info.absArea, cx, cy };
  });
  items.sort((a, b) => {
    if (a.depth !== b.depth) return a.depth - b.depth;
    if (a.depth === 0) return b.absArea - a.absArea;
    return (a.cx - b.cx) || (a.cy - b.cy) || (b.absArea - a.absArea);
  });
  return items;
}

function morphPair(a, b, k, closed) {
  const ptsA = a.pts.slice(), ptsB = b.pts.slice();
  if (closed) {
    // 统一方向
    if ((polygonArea(ptsA) > 0) !== (polygonArea(ptsB) > 0)) ptsB.reverse();
  }
  const N = Math.max(64, Math.min(240, Math.max(a.c.vertices.length, b.c.vertices.length) * 3));
  const sa = samplePolyline(ptsA, N, closed);
  let sb = samplePolyline(ptsB, N, closed);
  // 对齐起点（仅闭合轮廓）
  if (closed) {
    let bestShift = 0, bestCost = Infinity;
    const stride = N > 96 ? Math.ceil(N / 64) : 1;
    for (let s = 0; s < N; s += stride) {
      let cost = 0;
      for (let i = 0; i < N; i += 4) {
        const q = sb[(i + s) % N];
        const p = sa[i];
        cost += (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      }
      if (cost < bestCost) { bestCost = cost; bestShift = s; }
    }
    if (bestShift) sb = [...sb.slice(bestShift), ...sb.slice(0, bestShift)];
  } else {
    // 开放轮廓比较正向/反向
    let c1 = 0, c2 = 0;
    for (let i = 0; i < N; i += 4) { c1 += (sb[i][0] - sa[i][0]) ** 2 + (sb[i][1] - sa[i][1]) ** 2; const q = sb[N - 1 - i]; c2 += (q[0] - sa[i][0]) ** 2 + (q[1] - sa[i][1]) ** 2; }
    if (c2 < c1) sb = sb.slice().reverse();
  }
  const outPts = [];
  for (let i = 0; i < N; i++) outPts.push([lerp(sa[i][0], sb[i][0], k), lerp(sa[i][1], sb[i][1], k)]);
  return makeContour(outPts, closed);
}

function collapseContourAt(cx, cy) {
  return makeContour([[cx - 0.01, cy], [cx + 0.01, cy], [cx, cy + 0.01]], true);
}

// 路径形变（支持多轮廓与孔洞保持对应）
export function morphContours(aContours, bContours, k) {
  k = clamp(k, 0, 1);
  if (k <= 0.0001) return cloneContours(aContours);
  if (k >= 0.9999) return cloneContours(bContours);
  const da = orderContoursForMorph(aContours || []);
  const db = orderContoursForMorph(bContours || []);
  if (!da.length) return cloneContours(bContours);
  if (!db.length) return cloneContours(aContours);
  const n = Math.max(da.length, db.length);
  const out = [];
  for (let i = 0; i < n; i++) {
    let A = da[Math.min(i, da.length - 1)];
    let B = db[Math.min(i, db.length - 1)];
    if (i >= da.length) A = { c: collapseContourAt(B.cx, B.cy), pts: B.pts.map(() => [B.cx, B.cy]), depth: B.depth };
    if (i >= db.length) B = { c: collapseContourAt(A.cx, A.cy), pts: A.pts.map(() => [A.cx, A.cy]), depth: A.depth };
    // 否则按深度排序配对：如果数量不同，简单取主轮廓对齐、其余顺序对应
    const closed = i === 0 || (i < da.length && i < db.length ? (A.c.closed !== false && B.c.closed !== false) : (i < da.length ? A.c.closed !== false : B.c.closed !== false));
    out.push(morphPair(A, B, k, closed));
  }
  return out;
}

// 三角化（凹部、孔洞有效）
export function triangulateGeo(contours, tol = 0.35) {
  const polys = contoursToPolygons(contours || [], tol);
  const positions = [];
  const indices = [];
  for (const poly of polys) {
    const outer = poly.outer.pts;
    if (outer.length < 3) continue;
    const flat = [];
    for (const p of outer) flat.push(p[0], p[1]);
    const holeIndices = [];
    for (const h of poly.holes) {
      if (h.pts.length < 3) continue;
      holeIndices.push(flat.length / 2);
      for (const p of h.pts) flat.push(p[0], p[1]);
    }
    const tris = earcut(flat, holeIndices, 2);
    const base = positions.length / 2;
    for (let i = 0; i < flat.length; i++) positions.push(flat[i]);
    for (let i = 0; i < tris.length; i++) indices.push(base + tris[i]);
  }
  return { positions, indices };
}

// 2D 多边形总面积（外轮廓减孔洞）
export function areaOfContours(contours, tol = 0.4) {
  const polys = contoursToPolygons(contours, tol);
  let area = 0;
  for (const poly of polys) {
    area += Math.abs(polygonArea(poly.outer.pts));
    for (const h of poly.holes) area -= Math.abs(polygonArea(h.pts));
  }
  return area;
}

// 在轮廓表面按面积均匀采样（用于发射器）
export function sampleContoursArea(contours, rng, count = 1) {
  const polys = contoursToPolygons(contours, 0.5);
  const tris = [];
  for (const poly of polys) {
    const f = poly.outer.pts;
    for (const h of poly.holes) f.push(...h.pts);
    // 简单：取外轮廓包围盒面积权重，外轮廓重心 + 内部随机点（拒绝在孔洞内外的点需判断）
    const bb = contourBounds(poly.outer.pts);
    const area = Math.abs(polygonArea(poly.outer.pts)) - poly.holes.reduce((s, h) => s + Math.abs(polygonArea(h.pts)), 0);
    tris.push({ poly, bb, area: Math.max(area, 1) });
  }
  const total = tris.reduce((s, t) => s + t.area, 0) || 1;
  const out = [];
  for (let k = 0; k < count; k++) {
    let r = rng() * total;
    let pick = tris[0];
    for (const t of tris) { r -= t.area; if (r <= 0) { pick = t; break; } }
    // 在轮廓内随机点：拒绝采样
    let pt = null;
    for (let tries = 0; tries < 24; tries++) {
      const x = pick.bb.x + rng() * pick.bb.w, y = pick.bb.y + rng() * pick.bb.h;
      if (!pointInPolygon([x, y], pick.poly.outer.pts)) continue;
      let inHole = false;
      for (const h of pick.poly.holes) if (pointInPolygon([x, y], h.pts)) { inHole = true; break; }
      if (!inHole) { pt = [x, y]; break; }
    }
    if (!pt) pt = [pick.bb.x + pick.bb.w / 2, pick.bb.y + pick.bb.h / 2];
    out.push(pt);
  }
  return out;
}