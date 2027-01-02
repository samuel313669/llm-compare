// 贝塞尔曲线 / 轮廓几何的基础处理

export function makeVertex(x, y) {
  return { v: [x, y], in: [0, 0], out: [0, 0] };
}
export function makeContour(vertices = [], closed = true) {
  return { closed, vertices: vertices.map(v => (Array.isArray(v) ? makeVertex(v[0], v[1]) : cloneVertex(v))) };
}
export function cloneVertex(v) { return { v: [v.v[0], v.v[1]], in: [v.in[0], v.in[1]], out: [v.out[0], v.out[1]] }; }
export function cloneContour(c) { return { closed: c.closed !== false, vertices: c.vertices.map(cloneVertex) }; }

export function cubicAt(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

export function segmentPoints(va, vb) {
  // 两个顶点之间的三次贝塞尔控制点
  const p0 = va.v;
  const p1 = [va.v[0] + va.out[0], va.v[1] + va.out[1]];
  const p2 = [vb.v[0] + vb.in[0], vb.v[1] + vb.in[1]];
  const p3 = vb.v;
  return [p0, p1, p2, p3];
}

// 将一段三次贝塞尔展平为折线（不含起点）
export function flattenCubic(p0, p1, p2, p3, tol = 0.35, out = [], depth = 0) {
  const isLine = (Math.abs(p0[0] - p1[0]) + Math.abs(p0[1] - p1[1]) + Math.abs(p3[0] - p2[0]) + Math.abs(p3[1] - p2[1])) < 1e-6;
  if (isLine || depth > 12) { out.push([p3[0], p3[1]]); return out; }
  // 平直度检测
  const dx = p3[0] - p0[0], dy = p3[1] - p0[1];
  const d1 = Math.abs((p1[0] - p3[0]) * dy - (p1[1] - p3[1]) * dx);
  const d2 = Math.abs((p2[0] - p3[0]) * dy - (p2[1] - p3[1]) * dx);
  const len = Math.sqrt(dx * dx + dy * dy);
  const dist1 = len > 1e-9 ? d1 / len : Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const dist2 = len > 1e-9 ? d2 / len : Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
  if (depth >= 12 || Math.max(dist1, dist2) <= tol) {
    out.push([p3[0], p3[1]]);
    return out;
  }
  // de Casteljau 分割
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const a = m(p0, p1), b = m(p1, p2), c = m(p2, p3);
  const d = m(a, b), e = m(b, c), f = m(d, e);
  flattenCubic(p0, a, d, f, tol, out, depth + 1);
  flattenCubic(f, e, c, p3, tol, out, depth + 1);
  return out;
}

// 展平一个轮廓为闭合/开折线（首点不重复）
export function flattenContour(contour, tol = 0.35) {
  const vs = contour.vertices || [];
  const n = vs.length;
  const out = [];
  if (n === 0) return out;
  out.push([vs[0].v[0], vs[0].v[1]]);
  const closed = contour.closed !== false;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const va = vs[i], vb = vs[(i + 1) % n];
    const [p0, p1, p2, p3] = segmentPoints(va, vb);
    const tmp = flattenCubic(p0, p1, p2, p3, tol, [], 0);
    for (const pt of tmp) {
      const last = out[out.length - 1];
      if (closed && i === segs - 1 && Math.hypot(pt[0] - out[0][0], pt[1] - out[0][1]) < 1e-6) continue;
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 1e-9) out.push(pt);
    }
  }
  return out;
}

export function polylineLength(pts, closed = false) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 1) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return L;
}

export function samplePolyline(pts, count, closed = false, includeEnd = false) {
  const n = pts.length;
  if (n === 0) return [];
  if (n === 1) return Array.from({ length: count }, () => [pts[0][0], pts[0][1]]);
  const segCount = closed ? n : n - 1;
  const cum = [0];
  for (let i = 0; i < segCount; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[segCount];
  const out = [];
  const denom = includeEnd ? Math.max(count - 1, 1) : count;
  for (let k = 0; k < count; k++) {
    let d = total * k / denom;
    if (includeEnd && k === count - 1) d = total;
    if (closed && !includeEnd && d >= total - 1e-9) d = total - 1e-9;
    // 二分查找
    let lo = 0, hi = segCount;
    while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const segLen = cum[lo + 1] - cum[lo];
    const f = segLen > 1e-12 ? (d - cum[lo]) / segLen : 0;
    const a = pts[lo], b = pts[(lo + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

export function polygonArea(pts) {
  let a = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

export function contourBounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// 将任意轮廓（可能自交或多段）沿长度截取 [start,end]（0..1）
export function trimPolyline(pts, start, end, closed) {
  const src = closed ? [...pts, pts[0]] : pts;
  if (src.length < 2) return [];
  const total = polylineLength(src, false);
  if (total < 1e-9) return [];
  start = Math.max(0, Math.min(1, start)); end = Math.max(0, Math.min(1, end));
  // start 可大于 end：视为环形取模（AE 修剪行为：从 start 走到 end，若 start>end 则绕回）
  let s = start * total, e = end * total;
  const sampleAt = (d) => {
    let acc = 0;
    for (let i = 1; i < src.length; i++) {
      const a = src[i - 1], b = src[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + l >= d || i === src.length - 1) {
        const f = l > 1e-12 ? Math.max(0, Math.min(1, (d - acc) / l)) : 0;
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      acc += l;
    }
    return src[src.length - 1];
  };
  const out = [];
  if (e >= s) {
    out.push(sampleAt(s));
    let acc = 0;
    for (let i = 1; i < src.length - 1; i++) {
      const a = src[i - 1], b = src[i];
      acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc > s && acc < e) out.push([b[0], b[1]]);
    }
    out.push(sampleAt(e));
  } else {
    // 环绕：s -> total 再接 0 -> e
    out.push(sampleAt(s));
    let acc = 0;
    for (let i = 1; i < src.length - 1; i++) {
      const a = src[i - 1], b = src[i];
      acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc > s) out.push([b[0], b[1]]);
    }
    out.push(sampleAt(e));
  }
  return out;
}

// 将等距采样的折线点转换为平滑贝塞尔轮廓（Catmull-Rom 近似切线）
export function polylineToSmoothContour(pts, closed = true, tension = 1 / 6) {
  const n = pts.length;
  if (n < 2) return makeContour(pts, closed);
  const vertices = pts.map((p, i) => {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const tx = (next[0] - prev[0]) * tension, ty = (next[1] - prev[1]) * tension;
    return { v: [p[0], p[1]], in: [-tx, -ty], out: [tx, ty] };
  });
  return { closed, vertices };
}

export function transformContour(c, fn) {
  return { closed: c.closed !== false, vertices: c.vertices.map(v => ({ v: fn(v.v), in: [v.in[0], v.in[1]], out: [v.out[0], v.out[1]] })) };
}