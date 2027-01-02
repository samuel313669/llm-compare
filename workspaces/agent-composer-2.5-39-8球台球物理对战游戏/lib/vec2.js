/** @typedef {{ x: number, y: number }} Vec2 */

export function vec(x, y) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function len(v) {
  return Math.hypot(v.x, v.y);
}

export function norm(v) {
  const l = len(v);
  if (l < 1e-12) return { x: 0, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

export function dist(a, b) {
  return len(sub(a, b));
}