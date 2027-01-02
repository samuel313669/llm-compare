"use strict";

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function hypot(x, y) {
  return Math.hypot(x, y);
}
function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
function nearly(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}
function snapValue(v, grid, enabled) {
  if (!enabled) return v;
  return Math.round(v / grid) * grid;
}
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}
function finite(n, fallback = 0) {
  return Number.isFinite(n) ? n : fallback;
}

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
    y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
  };
}
function cubicDeriv(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}
function cubicDeriv2(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 6 * u * (p2.x - 2 * p1.x + p0.x) + 6 * t * (p3.x - 2 * p2.x + p1.x),
    y: 6 * u * (p2.y - 2 * p1.y + p0.y) + 6 * t * (p3.y - 2 * p2.y + p1.y),
  };
}
function cubicCurvature(p0, p1, p2, p3, t) {
  const d1 = cubicDeriv(p0, p1, p2, p3, t);
  const d2 = cubicDeriv2(p0, p1, p2, p3, t);
  const denom = Math.pow(d1.x * d1.x + d1.y * d1.y, 1.5);
  if (denom < 1e-8) return 0;
  return (d1.x * d2.y - d1.y * d2.x) / denom;
}

function splitCubic(p0, p1, p2, p3, t) {
  const a = { x: lerp(p0.x, p1.x, t), y: lerp(p0.y, p1.y, t) };
  const b = { x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t) };
  const c = { x: lerp(p2.x, p3.x, t), y: lerp(p2.y, p3.y, t) };
  const d = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
  const e = { x: lerp(b.x, c.x, t), y: lerp(b.y, c.y, t) };
  const f = { x: lerp(d.x, e.x, t), y: lerp(d.y, e.y, t) };
  return { left: [p0, a, d, f], right: [f, e, c, p3] };
}

function solveQuadratic(a, b, c) {
  if (Math.abs(a) < 1e-10) {
    if (Math.abs(b) < 1e-10) return [];
    return [-c / b];
  }
  const disc = b * b - 4 * a * c;
  if (disc < 0) return [];
  const s = Math.sqrt(disc);
  return [(-b - s) / (2 * a), (-b + s) / (2 * a)];
}

function cubicExtrema(p0, p1, p2, p3) {
  const ts = [];
  const ax = 3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x);
  const bx = 6 * (p0.x - 2 * p1.x + p2.x);
  const cx = 3 * (p1.x - p0.x);
  const ay = 3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y);
  const by = 6 * (p0.y - 2 * p1.y + p2.y);
  const cy = 3 * (p1.y - p0.y);
  for (const t of solveQuadratic(ax, bx, cx).concat(solveQuadratic(ay, by, cy))) {
    if (t > 0.02 && t < 0.98) ts.push(t);
  }
  return ts;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}
