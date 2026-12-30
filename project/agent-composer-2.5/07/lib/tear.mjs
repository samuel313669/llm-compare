export function shouldBreakLink(dist, restLength, tearSens) {
  const threshold = restLength * tearSens;
  return dist > threshold;
}

export function applyDragPull(point, mx, my, radius, strength) {
  const dx = mx - point.x;
  const dy = my - point.y;
  const d = Math.hypot(dx, dy);
  if (d > radius || d < 1e-6) return 0;
  const t = 1 - d / radius;
  const pull = t * t * strength;
  point.x += (dx / d) * pull;
  point.y += (dy / d) * pull;
  return pull;
}