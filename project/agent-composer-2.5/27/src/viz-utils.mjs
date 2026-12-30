export function heatColor(weight, maxW = 1) {
  const t = maxW > 0 ? Math.min(1, weight / maxW) : 0;
  const pct = (t * 100).toFixed(1);
  return `color-mix(in srgb, var(--heat-low) ${100 - pct}%, var(--heat-high))`;
}

export function heatTextColor(weight, maxW = 1) {
  const t = maxW > 0 ? weight / maxW : 0;
  return t > 0.55 ? '#fff' : '#1a1d26';
}

export function bezierArc(x1, y1, x2, y2, spread = 0.5) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - Math.abs(x2 - x1) * spread;
  return `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
}

export function formatPct(w) {
  if (w <= 0.0005) return '0%';
  return `${Math.round(w * 100)}%`;
}