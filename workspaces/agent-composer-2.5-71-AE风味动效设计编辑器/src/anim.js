import { clone, lerp, mix, cubicBezierEase, bezier2, dist, clamp } from "./math.js";
import { key } from "./project.js";

export function isVec(v) { return Array.isArray(v); }

export function sortKeys(prop) {
  prop.k.sort((a, b) => a.t - b.t);
}

export function enableAnim(prop, time, value) {
  if (!prop.a) {
    prop.a = true;
    prop.k = [key(time, value ?? prop.v, { in: "bezier", out: "bezier" })];
  }
}

export function setValueAtTime(prop, time, value, autoKey) {
  if (prop.a || autoKey) {
    enableAnim(prop, time, prop.v);
    const existing = prop.k.find((k) => Math.abs(k.t - time) < 1e-4);
    if (existing) existing.v = clone(value);
    else prop.k.push(key(time, value));
    sortKeys(prop);
  } else {
    prop.v = clone(value);
  }
}

export function interpKeys(prop, time) {
  if (!prop.a || !prop.k.length) return clone(prop.v);
  const ks = prop.k;
  if (time <= ks[0].t) return clone(ks[0].v);
  if (time >= ks[ks.length - 1].t) return clone(ks[ks.length - 1].v);
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t < time) i++;
  const a = ks[i], b = ks[i + 1];
  if (a.out === "hold" || a.hold) return clone(a.v);
  const span = Math.max(1e-6, b.t - a.t);
  let u = (time - a.t) / span;
  if (a.out === "bezier" || b.in === "bezier") {
    const x1 = clamp((a.eo ?? 33.3) / 100, 0.001, 0.999);
    const x2 = 1 - clamp((b.ei ?? 33.3) / 100, 0.001, 0.999);
    u = cubicBezierEase(u, x1, 0, x2, 1);
  }
  if (isVec(a.v) && a.v.length >= 2 && (a.so || b.si)) {
    return spatialInterp(a, b, time, u);
  }
  return mix(a.v, b.v, u);
}

function spatialInterp(a, b, time, uLin) {
  const p0 = a.v, p3 = b.v;
  const p1 = a.so ? [p0[0] + a.so[0], p0[1] + a.so[1], (p0[2] || 0) + (a.so[2] || 0)] : mix(p0, p3, 1 / 3);
  const p2 = b.si ? [p3[0] + b.si[0], p3[1] + b.si[1], (p3[2] || 0) + (b.si[2] || 0)] : mix(p0, p3, 2 / 3);
  const samples = 32;
  const pts = [];
  let L = 0;
  pts.push({ t: 0, p: p0, L: 0 });
  let prev = p0;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const p = bezierPoint(t, p0, p1, p2, p3);
    L += dist(prev, p);
    pts.push({ t, p, L });
    prev = p;
  }
  const target = uLin * L;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].L >= target) {
      const aL = pts[i - 1], bL = pts[i];
      const f = (target - aL.L) / Math.max(1e-6, bL.L - aL.L);
      return mix(aL.p, bL.p, f);
    }
  }
  return clone(p3);
}

function bezierPoint(t, p0, p1, p2, p3) {
  if ((p0[2] || 0) || (p3[2] || 0) || (p1[2] || 0) || (p2[2] || 0)) {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      u * u * u * (p0[2] || 0) + 3 * u * u * t * (p1[2] || 0) + 3 * u * t * t * (p2[2] || 0) + t * t * t * (p3[2] || 0),
    ];
  }
  return bezier2(t, p0, p1, p2, p3);
}

export function speedAt(prop, time, dt = 1 / 60) {
  const a = interpKeys(prop, time);
  const b = interpKeys(prop, time + dt);
  if (isVec(a)) return dist(a, b) / dt;
  return Math.abs(b - a) / dt;
}

export function easyEase(keys) {
  for (const k of keys) { k.in = "bezier"; k.out = "bezier"; k.ei = 33.3; k.eo = 33.3; }
}

export function moveKeys(prop, ids, dt) {
  const set = new Set(ids);
  for (let i = 0; i < prop.k.length; i++) if (set.has(i) || set.has(prop.k[i])) prop.k[i].t += dt;
  sortKeys(prop);
}

export function stretchKeys(keys, t0, t1, scale) {
  for (const k of keys) k.t = t0 + (k.t - t0) * scale;
}

export function copyKeys(prop, times) {
  return prop.k.filter((k) => times.some((t) => Math.abs(t - k.t) < 1e-4)).map((k) => clone(k));
}

export function pasteKeys(prop, keys, atTime) {
  if (!keys.length) return;
  const t0 = Math.min(...keys.map((k) => k.t));
  prop.a = true;
  for (const k of keys) {
    const nk = clone(k);
    nk.t = atTime + (k.t - t0);
    const ex = prop.k.find((x) => Math.abs(x.t - nk.t) < 1e-4);
    if (ex) Object.assign(ex, nk);
    else prop.k.push(nk);
  }
  sortKeys(prop);
}

export function deleteKeysAt(prop, time) {
  prop.k = prop.k.filter((k) => Math.abs(k.t - time) > 1e-4);
  if (!prop.k.length) prop.a = false;
}

export function nearestKey(prop, time, dir) {
  if (!prop.k.length) return null;
  if (dir < 0) {
    const ks = prop.k.filter((k) => k.t < time - 1e-4);
    return ks.length ? ks[ks.length - 1] : prop.k[0];
  }
  const ks = prop.k.filter((k) => k.t > time + 1e-4);
  return ks.length ? ks[0] : prop.k[prop.k.length - 1];
}

export function sampleCurve(prop, t0, t1, n, evalFn) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * (i / n);
    pts.push({ t, v: evalFn ? evalFn(t) : interpKeys(prop, t) });
  }
  return pts;
}
