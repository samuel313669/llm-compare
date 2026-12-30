/**
 * Canvas visualization helpers (browser + node-canvas optional in tests).
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawBars(ctx, array, options) {
  const {
    width,
    height,
    padding = 8,
    highlights = {},
    sortedSet = new Set(),
    verifyIndex = -1,
    maxVal,
  } = options;
  const n = array.length;
  ctx.clearRect(0, 0, width, height);
  if (n === 0) return;
  const max = maxVal || Math.max(...array, 1);
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const gap = Math.max(1, innerW / n * 0.15);
  const barW = (innerW - gap * (n - 1)) / n;

  for (let i = 0; i < n; i++) {
    const v = array[i];
    const h = (v / max) * innerH;
    const x = padding + i * (barW + gap);
    const y = padding + innerH - h;
    let color = hueForValue(v, max);
    if (sortedSet.has(i) || (verifyIndex >= 0 && i <= verifyIndex)) color = '#24e39b';
    if (highlights.pivot?.includes(i)) color = '#a78bfa';
    else if (highlights.swap?.includes(i)) color = '#ffd43b';
    else if (highlights.compare?.includes(i)) color = '#ff4d5e';
    ctx.fillStyle = color;
    const r = Math.min(4, barW / 3);
    roundRect(ctx, x, y, barW, h, r);
    ctx.fill();
  }
}

export function drawScatter(ctx, array, options) {
  const { width, height, padding = 12, highlights = {}, sortedSet = new Set(), maxVal } = options;
  const n = array.length;
  ctx.clearRect(0, 0, width, height);
  if (n === 0) return;
  const max = maxVal || Math.max(...array, 1);
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const dotR = Math.max(2, Math.min(6, innerW / n / 2));
  for (let i = 0; i < n; i++) {
    const v = array[i];
    const x = padding + (i / Math.max(1, n - 1)) * innerW;
    const y = padding + innerH - (v / max) * innerH;
    let color = hueForValue(v, max);
    if (sortedSet.has(i)) color = '#24e39b';
    if (highlights.compare?.includes(i)) color = '#ff4d5e';
    if (highlights.swap?.includes(i)) color = '#ffd43b';
    ctx.beginPath();
    ctx.arc(x, y, dotR, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function drawDisk(ctx, array, options) {
  const { width, height, highlights = {}, sortedSet = new Set(), maxVal } = options;
  const n = array.length;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.42;
  ctx.clearRect(0, 0, width, height);
  if (n === 0) return;
  const max = maxVal || Math.max(...array, 1);
  for (let i = 0; i < n; i++) {
    const v = array[i];
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
    const len = (v / max) * radius;
    const x2 = cx + Math.cos(angle) * len;
    const y2 = cy + Math.sin(angle) * len;
    let color = hueForValue(v, max);
    if (sortedSet.has(i)) color = '#24e39b';
    if (highlights.pivot?.includes(i)) color = '#a78bfa';
    if (highlights.compare?.includes(i)) color = '#ff4d5e';
    if (highlights.swap?.includes(i)) color = '#ffd43b';
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, radius / n);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.12, 0, Math.PI * 2);
  ctx.fill();
}

function hueForValue(v, max) {
  const h = (v / max) * 280 + 20;
  return `hsl(${h}, 78%, 58%)`;
}

function roundRect(ctx, x, y, w, h, r) {
  if (h <= 0) return;
  const rr = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function stepToHighlights(step) {
  const h = { compare: [], swap: [], pivot: [] };
  if (!step) return h;
  const idx = step.indices || [];
  if (step.kind === 'compare') h.compare = idx;
  else if (step.kind === 'swap' || step.kind === 'write') h.swap = idx;
  else if (step.kind === 'pivot') h.pivot = idx;
  return h;
}