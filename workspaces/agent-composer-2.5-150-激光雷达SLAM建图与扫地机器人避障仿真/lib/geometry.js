export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function intersectRayRect(ox, oy, dx, dy, obj) {
  const tx = ox - obj.x;
  const ty = oy - obj.y;
  const c = Math.cos(-obj.angle);
  const s = Math.sin(-obj.angle);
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
  return tmin >= 0 ? tmin : tmax >= 0 ? tmax : Infinity;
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
  const c = Math.cos(-obj.angle);
  const s = Math.sin(-obj.angle);
  const lx = tx * c - ty * s;
  const ly = tx * s + ty * c;
  return (
    Math.abs(lx) <= obj.w * 0.5 + pad && Math.abs(ly) <= obj.h * 0.5 + pad
  );
}