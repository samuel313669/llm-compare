/** @typedef {{ x: number, y: number }} Vec2 */

export const EPS = 1e-8;
export const SPEED_OF_SOUND = 343;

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
 * Reflect incident direction idir across normal n (both unit-ish).
 * @param {Vec2} idir incoming unit direction toward surface
 * @param {Vec2} normal outward-facing or inward — must point against incoming
 */
export function reflect(idir, normal) {
  const d = dot(idir, normal);
  return sub(idir, scale(normal, 2 * d));
}

/**
 * Ray origin + t*dir, t >= 0. Segment a-b.
 * @param {Vec2} origin
 * @param {Vec2} dir
 * @param {Vec2} a
 * @param {Vec2} b
 * @returns {{ t: number, point: Vec2, normal: Vec2, u: number } | null}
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
  return { t, point, normal, u };
}

/**
 * Closest point on segment AB to point P.
 * @param {Vec2} p
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function closestPointOnSegment(p, a, b) {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 < EPS) return { ...a };
  let u = dot(sub(p, a), ab) / len2;
  u = Math.max(0, Math.min(1, u));
  return add(a, scale(ab, u));
}

/**
 * @param {Vec2} p
 * @param {Vec2} a
 * @param {Vec2} b
 */
export function distPointToSegment(p, a, b) {
  return len(sub(p, closestPointOnSegment(p, a, b)));
}

/**
 * Shoelace signed area; positive if CCW.
 * @param {Vec2[]} poly
 */
export function polygonArea(poly) {
  let s = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  return s / 2;
}

/**
 * @param {Vec2[]} poly
 */
export function polygonPerimeter(poly) {
  let p = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    p += len(sub(poly[j], poly[i]));
  }
  return p;
}

/**
 * @param {Vec2[]} poly
 */
export function polygonCentroid(poly) {
  const a = polygonArea(poly);
  if (Math.abs(a) < EPS) {
    let cx = 0;
    let cy = 0;
    for (const v of poly) {
      cx += v.x;
      cy += v.y;
    }
    return { x: cx / poly.length, y: cy / poly.length };
  }
  let cx = 0;
  let cy = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const crossTerm = poly[i].x * poly[j].y - poly[j].x * poly[i].y;
    cx += (poly[i].x + poly[j].x) * crossTerm;
    cy += (poly[i].y + poly[j].y) * crossTerm;
  }
  const f = 1 / (6 * a);
  return { x: cx * f, y: cy * f };
}

/**
 * @param {Vec2} p
 * @param {Vec2[]} poly
 */
export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + EPS) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Axis-aligned bounds.
 * @param {Vec2[]} poly
 */
export function polygonBounds(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of poly) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Map polygon from canvas space to meters using max(width,height) = roomExtentM.
 * @param {Vec2[]} poly canvas coords
 * @param {number} roomExtentM largest interior dimension in meters
 */
export function canvasToMetersScale(poly, roomExtentM) {
  const b = polygonBounds(poly);
  const maxDim = Math.max(b.width, b.height);
  if (maxDim < EPS) return 1;
  return roomExtentM / maxDim;
}