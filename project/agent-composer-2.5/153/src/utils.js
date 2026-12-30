export const clamp = (v, lo, hi) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export const safe = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

export const fmt = (v, d = 1) => safe(v).toFixed(d);

export const fmtSign = (v, d = 1) => (safe(v) >= 0 ? "+" : "") + safe(v).toFixed(d);

/** Exact analytical integral of max(0, m*q + k) over [q0, q1] */
export function integrateLinearPos(q0, q1, m, k) {
  if (q1 <= q0) return 0;
  const f0 = m * q0 + k;
  const f1 = m * q1 + k;
  if (f0 <= 0 && f1 <= 0) return 0;
  if (f0 >= 0 && f1 >= 0) return 0.5 * (f0 + f1) * (q1 - q0);
  const qr = clamp(-k / m, q0, q1);
  if (f0 > 0) return 0.5 * f0 * (qr - q0);
  return 0.5 * f1 * (q1 - qr);
}

export function integrateWelfareSlice(q0, q1, a, b, c, d) {
  if (q1 <= q0) return 0;
  const md = -1 / b;
  const kd = a / b;
  const ms = 1 / d;
  const ks = -c / d;
  const pts = [q0, q1];
  if (c > q0 && c < q1) pts.push(c);
  if (a > q0 && a < q1) pts.push(a);
  pts.sort((x, y) => x - y);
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
  return area;
}

export function integrateOverprodLoss(q0, q1, a, b, c, d) {
  if (q1 <= q0) return 0;
  const md = -1 / b;
  const kd = a / b;
  const ms = 1 / d;
  const ks = -c / d;
  const pts = [q0, q1];
  if (c > q0 && c < q1) pts.push(c);
  if (a > q0 && a < q1) pts.push(a);
  pts.sort((x, y) => x - y);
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
  return area;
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