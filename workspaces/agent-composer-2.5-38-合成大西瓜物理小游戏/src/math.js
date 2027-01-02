export const V = {
  add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  },
  sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  },
  dot(a, b) {
    return a.x * b.x + a.y * b.y;
  },
  len(a) {
    return Math.hypot(a.x, a.y);
  },
  norm(a) {
    const l = Math.hypot(a.x, a.y);
    if (l < 1e-8) return { x: 0, y: 0 };
    return { x: a.x / l, y: a.y / l };
  },
  clampLen(v, max) {
    const l = Math.hypot(v.x, v.y);
    if (l <= max) return v;
    const s = max / l;
    return { x: v.x * s, y: v.y * s };
  },
};

export function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}