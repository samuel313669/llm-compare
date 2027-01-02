import { dot, scale, add, EPS, normalize } from './geom.js';

/**
 * @param {{ x: number, y: number }} dir incident unit
 * @param {{ x: number, y: number }} normal unit, facing incident
 * @returns {{ x: number, y: number }}
 */
export function reflect(dir, normal) {
  const d = dot(dir, normal);
  return add(dir, scale(normal, -2 * d));
}

/**
 * @param {{ x: number, y: number }} dir incident unit (toward surface)
 * @param {{ x: number, y: number }} normal unit facing incident
 * @param {number} n1
 * @param {number} n2
 * @returns {{ kind: 'refract', dir: {x,y} } | { kind: 'tir', dir: {x,y} }}
 */
export function refractOrTIR(dir, normal, n1, n2) {
  const cosi = -dot(normal, dir);
  let n = normal;
  let eta = n1 / n2;
  if (cosi < 0) {
    n = scale(normal, -1);
    eta = n2 / n1;
  }
  const cost2 = 1 - eta * eta * (1 - cosi * cosi);
  if (cost2 < -EPS) {
    return { kind: 'tir', dir: normalize(reflect(dir, normal)) };
  }
  const k = eta * cosi - Math.sqrt(Math.max(0, cost2));
  const refracted = add(scale(dir, eta), scale(n, k));
  return { kind: 'refract', dir: normalize(refracted) };
}

/**
 * Angle between vectors in radians [0, pi/2]
 */
export function angleBetween(a, b) {
  const c = Math.min(1, Math.max(-1, dot(a, b)));
  return Math.acos(Math.abs(c));
}

/**
 * Snell check: n1*sin(theta1) = n2*sin(theta2)
 */
export function snellHolds(n1, theta1, n2, theta2, tol = 1e-4) {
  const lhs = n1 * Math.sin(theta1);
  const rhs = n2 * Math.sin(theta2);
  return Math.abs(lhs - rhs) < tol;
}