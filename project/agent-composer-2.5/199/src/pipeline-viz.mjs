export function pickTop(candidates, values, n = 10) {
  return values
    .map((v, i) => ({ v, i, token: candidates[i].token }))
    .sort((a, b) => b.v - a.v)
    .slice(0, n);
}

export function drawBarStage(ctx, candidates, values, options = {}) {
  const { width, height } = ctx.canvas;
  const dpr = options.dpr || 1;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width / dpr, height / dpr);
  const W = width / dpr;
  const H = height / dpr;
  const top = pickTop(candidates, values, options.maxBars || 11);
  if (!top.length) {
    ctx.restore();
    return;
  }
  const maxV = Math.max(...top.map((t) => Math.abs(t.v)), 1e-6);
  const barW = Math.max(6, (W - 24) / top.length - 4);
  const baseY = H - 22;
  top.forEach((row, j) => {
    const x = 12 + j * (barW + 4);
    const norm = row.v / maxV;
    const h = Math.max(2, Math.abs(norm) * (H - 46));
    const isNeg = row.v < 0;
    ctx.fillStyle = options.muted?.(row.i)
      ? 'rgba(80,95,120,0.45)'
      : isNeg
        ? 'rgba(255,107,122,0.75)'
        : options.color || 'rgba(61,214,198,0.85)';
    ctx.fillRect(x, baseY - h, barW, h);
    ctx.fillStyle = 'rgba(200,210,225,0.85)';
    ctx.font = '9px system-ui,sans-serif';
    const label = row.token.length > 4 ? `${row.token.slice(0, 4)}…` : row.token;
    ctx.save();
    ctx.translate(x + barW / 2, baseY + 10);
    ctx.rotate(-0.45);
    ctx.textAlign = 'right';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

export function drawNucleusStage(ctx, candidates, probs, mask, massBefore) {
  drawBarStage(ctx, candidates, probs, {
    maxBars: 12,
    muted: (i) => !mask[i],
    color: 'rgba(240,180,41,0.85)',
  });
  const dpr = ctx.canvas.dataset.dpr || 1;
  const W = ctx.canvas.width / dpr;
  const H = ctx.canvas.height / dpr;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = 'rgba(139,156,179,0.9)';
  ctx.font = '10px ui-monospace,monospace';
  ctx.fillText(`cum≈${massBefore?.toFixed(2) ?? '—'}`, 8, 14);
  ctx.restore();
}

export function drawWheel(ctx, candidates, probs, pointerAngle, highlightIndex) {
  const dpr = ctx.canvas.dataset.dpr ? Number(ctx.canvas.dataset.dpr) : 1;
  const W = ctx.canvas.width / dpr;
  const H = ctx.canvas.height / dpr;
  const cx = W / 2;
  const cy = H / 2 + 4;
  const r = Math.min(W, H) * 0.38;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const top = pickTop(candidates, probs, 14);
  const subset = top.filter((t) => t.v > 1e-6);
  const sum = subset.reduce((a, b) => a + b.v, 0) || 1;
  let ang = -Math.PI / 2;
  subset.forEach((row, idx) => {
    const frac = row.v / sum;
    const a2 = ang + frac * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, ang, a2);
    ctx.closePath();
    const hue = 160 + (idx * 17) % 80;
    ctx.fillStyle =
      row.i === highlightIndex
        ? `hsla(${hue},70%,55%,0.95)`
        : `hsla(${hue},55%,42%,0.82)`;
    ctx.fill();
    ang = a2;
  });
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1118';
  ctx.fill();
  if (typeof pointerAngle === 'number') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pointerAngle);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.2);
    ctx.lineTo(r * 0.88, 0);
    ctx.lineTo(0, r * 0.2);
    ctx.closePath();
    ctx.fillStyle = '#3dd6c6';
    ctx.shadowColor = '#3dd6c6';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function setupCanvasDpi(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(200, Math.floor(rect.width * dpr));
  canvas.height = Math.max(120, Math.floor(rect.height * dpr));
  canvas.dataset.dpr = String(dpr);
  const ctx = canvas.getContext('2d');
  return { ctx, dpr };
}