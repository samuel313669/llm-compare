/** Shared physics helpers (mirrored in index.html for single-file delivery). */

export const COLS = 45;
export const ROWS = 28;
export const PIN_SPACING = 3;

export function createPoint(x, y, pinned = false) {
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    pinned,
    pinX: x,
    pinY: y,
  };
}

export function verletIntegrate(p, ax, ay, damping) {
  if (p.pinned) {
    p.x = p.pinX;
    p.y = p.pinY;
    p.prevX = p.x;
    p.prevY = p.y;
    return;
  }
  const vx = (p.x - p.prevX) * damping;
  const vy = (p.y - p.prevY) * damping;
  p.prevX = p.x;
  p.prevY = p.y;
  p.x += vx + ax;
  p.y += vy + ay;
}

export function satisfyDistance(a, b, restLength, stiffness = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1e-6;
  const diff = ((dist - restLength) / dist) * stiffness * 0.5;
  const ox = dx * diff;
  const oy = dy * diff;
  if (!a.pinned) {
    a.x += ox;
    a.y += oy;
  }
  if (!b.pinned) {
    b.x -= ox;
    b.y -= oy;
  }
  return dist;
}

export function linkTension(dist, restLength) {
  return Math.max(0, (dist - restLength) / restLength);
}

export function unpinAllTopRow(points, cols) {
  for (let c = 0; c < cols; c++) {
    const p = points[c];
    p.pinned = false;
  }
}