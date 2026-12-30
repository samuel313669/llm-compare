import { CASE, VIEW } from './constants.js';

const DEG = Math.PI / 180;

export function degToRad(deg) {
  return deg * DEG;
}

export function radToDeg(rad) {
  return rad / DEG;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function wrapDeg(deg) {
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

export function nearlyEqual(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

/**
 * 表盘极坐标 → SVG 直角坐标。
 * watchDeg = 0 指向 12 点，顺时针增加；内部换算为 SVG 角 watchDeg - 90。
 */
export function polarToCartesian(cx, cy, radius, watchDeg) {
  const svgRad = degToRad(watchDeg - 90);
  return {
    x: cx + radius * Math.cos(svgRad),
    y: cy + radius * Math.sin(svgRad),
  };
}

export function cartesianToWatchDeg(cx, cy, x, y) {
  const svgDeg = radToDeg(Math.atan2(y - cy, x - cx));
  return wrapDeg(svgDeg + 90);
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointOnWatch(radius, watchDeg, origin = VIEW) {
  return polarToCartesian(origin.cx, origin.cy, radius, watchDeg);
}

export function minuteTicks(count = 60) {
  return Array.from({ length: count }, (_, index) => {
    const watchDeg = index * (360 / count);
    const major = index % 5 === 0;
    const inner = major ? CASE.minuteInner - 6 : CASE.minuteInner;
    return {
      index,
      watchDeg,
      major,
      inner: polarToCartesian(VIEW.cx, VIEW.cy, inner, watchDeg),
      outer: polarToCartesian(VIEW.cx, VIEW.cy, CASE.minuteOuter, watchDeg),
    };
  });
}

export function hourMarkers(count = 12) {
  return Array.from({ length: count }, (_, index) => {
    const watchDeg = index * (360 / count);
    const inner = polarToCartesian(VIEW.cx, VIEW.cy, CASE.hourMarkerInner, watchDeg);
    const outer = polarToCartesian(VIEW.cx, VIEW.cy, CASE.hourMarkerOuter, watchDeg);
    const mid = polarToCartesian(
      VIEW.cx,
      VIEW.cy,
      (CASE.hourMarkerInner + CASE.hourMarkerOuter) / 2,
      watchDeg,
    );
    return { index, watchDeg, inner, outer, mid, lume: true };
  });
}

export function featureCenter(distance, watchDeg) {
  return polarToCartesian(VIEW.cx, VIEW.cy, distance, watchDeg);
}

export function angularSeparation(aDeg, bDeg) {
  const delta = Math.abs(wrapDeg(aDeg) - wrapDeg(bDeg)) % 360;
  return delta > 180 ? 360 - delta : delta;
}
