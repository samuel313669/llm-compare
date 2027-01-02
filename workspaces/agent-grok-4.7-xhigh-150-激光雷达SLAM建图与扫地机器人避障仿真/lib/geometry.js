import { clamp } from "./constants.js";

export { clamp };

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function sampleGaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function intersectRayRect(ox, oy, dx, dy, obj) {
  const tx = ox - obj.x;
  const ty = oy - obj.y;
  const ang = obj.angle || 0;
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  const lx = tx * c - ty * s;
  const ly = tx * s + ty * c;
  const ldx = dx * c - dy * s;
  const ldy = dx * s + dy * c;
  const hw = obj.w * 0.5;
  const hh = obj.h * 0.5;

  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(ldx) < 1e-9) {
    if (lx < -hw || lx > hw) return Infinity;
  } else {
    const t1 = (-hw - lx) / ldx;
    const t2 = (hw - lx) / ldx;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }

  if (Math.abs(ldy) < 1e-9) {
    if (ly < -hh || ly > hh) return Infinity;
  } else {
    const t1 = (-hh - ly) / ldy;
    const t2 = (hh - ly) / ldy;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }

  if (tmax < Math.max(0, tmin)) return Infinity;
  if (tmin >= 0) return tmin;
  if (tmax >= 0) return tmax;
  return Infinity;
}

export function intersectRayCircle(ox, oy, dx, dy, obj) {
  const fx = ox - obj.x;
  const fy = oy - obj.y;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - obj.r * obj.r;
  const disc = b * b - 4 * c;
  if (disc < 0) return Infinity;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) * 0.5;
  if (t1 >= 0) return t1;
  const t2 = (-b + sq) * 0.5;
  return t2 >= 0 ? t2 : Infinity;
}

export function pointInObject(px, py, obj, pad = 0) {
  if (obj.kind === "circle") {
    const rr = obj.r + pad;
    const dx = px - obj.x;
    const dy = py - obj.y;
    return dx * dx + dy * dy <= rr * rr;
  }
  const tx = px - obj.x;
  const ty = py - obj.y;
  const ang = obj.angle || 0;
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  const lx = tx * c - ty * s;
  const ly = tx * s + ty * c;
  return Math.abs(lx) <= obj.w * 0.5 + pad && Math.abs(ly) <= obj.h * 0.5 + pad;
}

export function resolveCircleObject(cx, cy, radius, obj) {
  if (obj.kind === "circle") {
    const dx = cx - obj.x;
    const dy = cy - obj.y;
    const d = Math.hypot(dx, dy);
    const minD = radius + obj.r;
    if (d < minD) {
      if (d < 1e-6) return { nx: 1, ny: 0, pen: minD };
      return { nx: dx / d, ny: dy / d, pen: minD - d };
    }
    return null;
  }
  const tx = cx - obj.x;
  const ty = cy - obj.y;
  const ang = obj.angle || 0;
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  const lx = tx * c - ty * s;
  const ly = tx * s + ty * c;
  const hw = obj.w * 0.5;
  const hh = obj.h * 0.5;
  const qx = clamp(lx, -hw, hw);
  const qy = clamp(ly, -hh, hh);
  const dx = lx - qx;
  const dy = ly - qy;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius) return null;

  let lnx = 0;
  let lny = 0;
  let pen = 0;
  if (dist > 1e-6) {
    lnx = dx / dist;
    lny = dy / dist;
    pen = radius - dist;
  } else {
    const ox = hw - Math.abs(lx);
    const oy = hh - Math.abs(ly);
    if (ox < oy) {
      lnx = lx >= 0 ? 1 : -1;
      pen = ox + radius;
    } else {
      lny = ly >= 0 ? 1 : -1;
      pen = oy + radius;
    }
  }
  const rc = Math.cos(ang);
  const rs = Math.sin(ang);
  return {
    nx: lnx * rc - lny * rs,
    ny: lnx * rs + lny * rc,
    pen,
  };
}
