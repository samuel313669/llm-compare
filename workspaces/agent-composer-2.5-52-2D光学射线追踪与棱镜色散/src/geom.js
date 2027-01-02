/** @typedef {{ x: number, y: number }} Vec2 */

export const EPS = 1e-8;

/**
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

/**
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

/**
 * @param {Vec2} v
 * @param {number} s
 */
export function scale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

/**
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

/**
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

/**
 * @param {Vec2} v
 */
export function len(v) {
  return Math.hypot(v.x, v.y);
}

/**
 * @param {Vec2} v
 */
export function normalize(v) {
  const l = len(v);
  if (l < EPS) return { x: 0, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

/**
 * @param {Vec2} v
 */
export function perpLeft(v) {
  return { x: -v.y, y: v.x };
}

/**
 * Ray P + t*d, t >= 0. Segment A-B.
 * @param {Vec2} origin
 * @param {Vec2} dir unit
 * @param {Vec2} a
 * @param {Vec2} b
 * @returns {{ t: number, point: Vec2, normal: Vec2 } | null}
 */
export function raySegmentIntersect(origin, dir, a, b) {
  const seg = sub(b, a);
  const denom = cross(dir, seg);
  if (Math.abs(denom) < EPS) return null;

  const ao = sub(a, origin);
  const t = cross(ao, seg) / denom;
  const u = cross(ao, dir) / denom;

  if (t < EPS || u < -EPS || u > 1 + EPS) return null;

  const point = add(origin, scale(dir, t));
  let normal = normalize(perpLeft(seg));
  if (dot(normal, dir) > 0) normal = scale(normal, -1);
  return { t, point, normal };
}

/**
 * Circular arc from angle a0 to a1 (radians), center C, radius R.
 * @param {Vec2} origin
 * @param {Vec2} dir
 * @param {Vec2} center
 * @param {number} radius
 * @param {number} angleStart
 * @param {number} angleEnd
 * @param {boolean} reflectInside if true, normal points toward center (concave mirror inner)
 */
export function rayArcIntersect(origin, dir, center, radius, angleStart, angleEnd, reflectInside) {
  const oc = sub(origin, center);
  const b = 2 * dot(oc, dir);
  const c = dot(oc, oc) - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;

  const sqrtD = Math.sqrt(disc);
  let t = (-b - sqrtD) / 2;
  if (t < EPS) t = (-b + sqrtD) / 2;
  if (t < EPS) return null;

  const point = add(origin, scale(dir, t));
  const ang = Math.atan2(point.y - center.y, point.x - center.x);
  const inArc = arcContainsAngle(angleStart, angleEnd, ang);
  if (!inArc) return null;

  const radial = normalize(sub(point, center));
  const normal = reflectInside ? scale(radial, -1) : radial;
  const n = dot(normal, dir) > 0 ? scale(normal, -1) : normal;
  return { t, point, normal: n };
}

/**
 * @param {number} a0
 * @param {number} a1
 * @param {number} a
 */
export function arcContainsAngle(a0, a1, a) {
  const twopi = Math.PI * 2;
  const norm = (x) => ((x % twopi) + twopi) % twopi;
  let s = norm(a0);
  let e = norm(a1);
  let x = norm(a);
  if (s <= e) return x >= s - EPS && x <= e + EPS;
  return x >= s - EPS || x <= e + EPS;
}

/**
 * @param {Vec2} origin
 * @param {Vec2} dir
 * @param {Vec2[]} polygon closed or open (edges between consecutive)
 */
export function rayPolygonIntersect(origin, dir, polygon) {
  let best = null;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const hit = raySegmentIntersect(origin, dir, a, b);
    if (!hit) continue;
    if (!best || hit.t < best.t) best = { ...hit, edgeIndex: i };
  }
  return best;
}

/**
 * @param {Vec2} p
 * @param {Vec2[]} polygon
 */
export function cosSin(angle) {
  return { c: Math.cos(angle), s: Math.sin(angle) };
}

/**
 * @param {Vec2} p
 * @param {number} c cos
 * @param {number} s sin
 */
export function rotateVec(p, c, s) {
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

export function pointInPolygon(p, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + EPS) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}