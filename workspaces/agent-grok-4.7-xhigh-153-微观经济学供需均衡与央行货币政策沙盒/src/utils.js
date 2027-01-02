export const clamp = (v, lo, hi) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export const safe = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

export const fmt = (v, d = 1) => safe(v).toFixed(d);

export const fmtSign = (v, d = 1) => (safe(v) >= 0 ? "+" : "") + safe(v).toFixed(d);

/** Exact analytical integral of max(0, m*q + k) over [q0, q1] */
export function integrateLinearPos(q0, q1, m, k) {
  if (!(q1 > q0)) return 0;
  const f0 = m * q0 + k;
  const f1 = m * q1 + k;
  if (f0 <= 0 && f1 <= 0) return 0;
  if (f0 >= 0 && f1 >= 0) return 0.5 * (f0 + f1) * (q1 - q0);
  if (Math.abs(m) < 1e-12) return Math.max(0, f0) * (q1 - q0);
  const qr = clamp(-k / m, q0, q1);
  if (f0 > 0) return 0.5 * f0 * (qr - q0);
  return 0.5 * f1 * (q1 - qr);
}

function splitBreaks(q0, q1, a, c) {
  const pts = [q0, q1];
  if (c > q0 && c < q1) pts.push(c);
  if (a > q0 && a < q1) pts.push(a);
  pts.sort((x, y) => x - y);
  return pts;
}

/** ∫ max(0, Pd(q) − max(0, Ps(q))) dq over [q0, q1] */
export function integrateWelfareSlice(q0, q1, a, b, c, d) {
  if (!(q1 > q0) || !(b > 0) || !(d > 0)) return 0;
  const md = -1 / b;
  const kd = a / b;
  const ms = 1 / d;
  const ks = -c / d;
  const pts = splitBreaks(q0, q1, a, c);
  let area = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i];
    const r = pts[i + 1];
    if (r <= l + 1e-9) continue;
    const mid = 0.5 * (l + r);
    const psActive = ms * mid + ks > 0;
    const pdVal = Math.max(0, md * mid + kd);
    const psEffSlope = psActive ? ms : 0;
    const psEffConst = psActive ? ks : 0;
    const pdEffSlope = pdVal > 0 ? md : 0;
    const pdEffConst = pdVal > 0 ? kd : 0;
    area += integrateLinearPos(l, r, pdEffSlope - psEffSlope, pdEffConst - psEffConst);
  }
  return Math.max(0, area);
}

/** ∫ max(0, max(0, Ps(q)) − max(0, Pd(q))) dq over [q0, q1] */
export function integrateOverprodLoss(q0, q1, a, b, c, d) {
  if (!(q1 > q0) || !(b > 0) || !(d > 0)) return 0;
  const md = -1 / b;
  const kd = a / b;
  const ms = 1 / d;
  const ks = -c / d;
  const pts = splitBreaks(q0, q1, a, c);
  let area = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i];
    const r = pts[i + 1];
    if (r <= l + 1e-9) continue;
    const mid = 0.5 * (l + r);
    const psActive = ms * mid + ks > 0;
    const pdActive = md * mid + kd > 0;
    const psSlope = psActive ? ms : 0;
    const psConst = psActive ? ks : 0;
    const pdSlope = pdActive ? md : 0;
    const pdConst = pdActive ? kd : 0;
    area += integrateLinearPos(l, r, psSlope - pdSlope, psConst - pdConst);
  }
  return Math.max(0, area);
}

/** Sutherland–Hodgman clip of a polygon against [xmin,xmax]×[ymin,ymax]. */
export function clipPolygonRect(poly, xmin, xmax, ymin, ymax) {
  if (!poly || poly.length < 3) return [];
  const clipEdge = (pts, inside, intersect) => {
    if (pts.length === 0) return [];
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const cIn = inside(curr);
      const pIn = inside(prev);
      if (cIn) {
        if (!pIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (pIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };
  const lerpX = (a, b, x) => {
    const t = Math.abs(b[0] - a[0]) < 1e-9 ? 0 : (x - a[0]) / (b[0] - a[0]);
    return [x, a[1] + t * (b[1] - a[1])];
  };
  const lerpY = (a, b, y) => {
    const t = Math.abs(b[1] - a[1]) < 1e-9 ? 0 : (y - a[1]) / (b[1] - a[1]);
    return [a[0] + t * (b[0] - a[0]), y];
  };
  let out = poly;
  out = clipEdge(out, (p) => p[0] >= xmin, (a, b) => lerpX(a, b, xmin));
  out = clipEdge(out, (p) => p[0] <= xmax, (a, b) => lerpX(a, b, xmax));
  out = clipEdge(out, (p) => p[1] >= ymin, (a, b) => lerpY(a, b, ymin));
  out = clipEdge(out, (p) => p[1] <= ymax, (a, b) => lerpY(a, b, ymax));
  return out;
}

export function polygonArea(pts) {
  if (!pts || pts.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) * 0.5;
}

export function polygonCentroid(pts) {
  if (!pts || pts.length < 3) return null;
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const cross = p0[0] * p1[1] - p1[0] * p0[1];
    a += cross;
    cx += (p0[0] + p1[0]) * cross;
    cy += (p0[1] + p1[1]) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    const sx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const sy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return [sx, sy];
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

export function assertFiniteObject(obj, path = "root") {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new Error(`NaN at ${path}.${k}`);
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      assertFiniteObject(v, `${path}.${k}`);
    }
  }
}

export function quarterLabel(totalQ) {
  const qIdx = Math.max(1, totalQ | 0);
  const yr = Math.ceil(qIdx / 4) || 1;
  const q = ((qIdx - 1) % 4) + 1;
  return `Y${yr} Q${q}`;
}
