export function cubicBezierPoint(t, p0, p1, p2, p3) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

export function wireControlPoints(from, to) {
  const dx = Math.abs(to.x - from.x);
  const bend = Math.min(120, Math.max(40, dx * 0.45));
  return {
    c1: { x: from.x + bend, y: from.y },
    c2: { x: to.x - bend, y: to.y },
  };
}

export function snapToGrid(v, grid = 20) {
  return Math.round(v / grid) * grid;
}

export function bezierPathD(p0, c1, c2, p3) {
  return `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p3.x} ${p3.y}`;
}