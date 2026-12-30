import { argsortDesc, cumulativeDistribution } from './decode-math.mjs';

export function pickTop(candidates, values, n) {
  const order = argsortDesc(values).slice(0, Math.min(n, candidates.length));
  return order.map((i) => ({
    index: i,
    token: candidates[i].token,
    value: values[i],
  }));
}

export function setupCanvasDpi(canvas) {
  const dpr = Math.max(1, Math.min(2.5, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = canvas.clientHeight || canvas.height;
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width: cssW, height: cssH, dpr };
}

export function layoutBars(count, width, height, pad = { l: 8, r: 8, t: 18, b: 52 }) {
  const innerW = Math.max(1, width - pad.l - pad.r);
  const innerH = Math.max(1, height - pad.t - pad.b);
  const gap = Math.max(1.5, innerW / Math.max(count, 1) * 0.18);
  const barW = Math.max(2, (innerW - gap * (count - 1)) / Math.max(count, 1));
  const bars = [];
  for (let i = 0; i < count; i++) {
    bars.push({
      i,
      x: pad.l + i * (barW + gap),
      w: barW,
      y0: pad.t + innerH,
      innerH,
    });
  }
  return { bars, pad, innerW, innerH, barW, gap };
}

export function hitTestBar(layout, x, y) {
  for (const bar of layout.bars) {
    if (x >= bar.x && x <= bar.x + bar.w && y >= layout.pad.t && y <= bar.y0) {
      return bar.i;
    }
  }
  return -1;
}

export function valueRange(values, { symmetric = false } = {}) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
  if (symmetric) {
    const m = Math.max(Math.abs(min), Math.abs(max), 0.25);
    return { min: -m, max: m };
  }
  if (min === max) return { min: min - 0.5, max: max + 0.5 };
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

export function mapValueToHeight(value, range, innerH) {
  const t = (value - range.min) / (range.max - range.min || 1);
  return Math.max(0, Math.min(1, t)) * innerH;
}

export function nucleusStaircase(probs, mask) {
  const order = argsortDesc(probs);
  const rows = [];
  let cum = 0;
  for (const i of order) {
    if (probs[i] <= 0 && rows.length) break;
    cum += probs[i];
    rows.push({
      index: i,
      prob: probs[i],
      cum,
      kept: !!mask[i],
    });
  }
  return rows;
}

export function wheelSectors(probs) {
  const sectors = [];
  let angle = -Math.PI / 2;
  for (let i = 0; i < probs.length; i++) {
    const sweep = Math.max(0, probs[i]) * Math.PI * 2;
    sectors.push({
      index: i,
      start: angle,
      end: angle + sweep,
      sweep,
      mid: angle + sweep / 2,
      prob: probs[i],
    });
    angle += sweep;
  }
  return sectors;
}

export function angleForRoll(roll, sectors) {
  const target = Math.max(0, Math.min(0.999999, roll)) * Math.PI * 2;
  let acc = 0;
  for (const s of sectors) {
    if (target <= acc + s.sweep || s === sectors[sectors.length - 1]) {
      const local = s.sweep > 0 ? (target - acc) / s.sweep : 0.5;
      return s.start + local * s.sweep;
    }
    acc += s.sweep;
  }
  return -Math.PI / 2;
}

function shortLabel(token) {
  const raw = String(token);
  const t = raw.trim() || '␣';
  const ascii = /^[\x20-\x7E]+$/.test(t);
  const max = ascii ? 5 : 3;
  return t.length > max ? t.slice(0, max) : t;
}

function drawTokenLabel(ctx, text, x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = '10px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(shortLabel(text), 0, 0);
  ctx.restore();
}

export function drawBarStage(canvas, candidates, values, options = {}) {
  const { ctx, width, height } = setupCanvasDpi(canvas);
  ctx.clearRect(0, 0, width, height);
  const topN = Math.min(options.topN ?? 10, candidates.length);
  const ranked = pickTop(candidates, values, topN);
  const layout = layoutBars(ranked.length, width, height);
  const range = options.signed
    ? valueRange(ranked.map((r) => r.value), { symmetric: true })
    : { min: 0, max: Math.max(...ranked.map((r) => r.value), 1e-6) };
  const zeroY = options.signed
    ? layout.pad.t + layout.innerH - mapValueToHeight(0, range, layout.innerH)
    : layout.pad.t + layout.innerH;

  ctx.strokeStyle = 'rgba(142,160,184,0.25)';
  ctx.beginPath();
  ctx.moveTo(layout.pad.l, zeroY);
  ctx.lineTo(width - layout.pad.r, zeroY);
  ctx.stroke();

  ranked.forEach((row, j) => {
    const bar = layout.bars[j];
    const dropped = options.mask && !options.mask[row.index];
    const seen = options.historyMask && options.historyMask[row.index];
    let y;
    let bh;
    if (options.signed) {
      const yVal = layout.pad.t + layout.innerH - mapValueToHeight(row.value, range, layout.innerH);
      y = Math.min(yVal, zeroY);
      bh = Math.max(1, Math.abs(yVal - zeroY));
    } else {
      bh = Math.max(1, mapValueToHeight(row.value, range, layout.innerH));
      y = bar.y0 - bh;
    }

    let fill = options.color || '#3ad4c5';
    if (dropped) fill = 'rgba(110,124,146,0.35)';
    else if (seen) fill = '#ff6d7d';
    else if (options.highlightIndex === row.index) fill = '#e8b84a';

    ctx.fillStyle = fill;
    ctx.fillRect(bar.x, y, bar.w, Math.max(1, bh));
    if (dropped) {
      ctx.strokeStyle = 'rgba(255,109,125,0.7)';
      ctx.beginPath();
      ctx.moveTo(bar.x, y);
      ctx.lineTo(bar.x + bar.w, y + Math.max(1, bh));
      ctx.stroke();
    }
    drawTokenLabel(ctx, row.token, bar.x + bar.w / 2, height - 6, dropped ? '#6e7c92' : '#c5d2e4');
  });

  canvas._viz = { kind: 'bars', ranked, layout, values, candidates };
  return canvas._viz;
}

export function drawNucleusStage(canvas, candidates, probs, mask) {
  const { ctx, width, height } = setupCanvasDpi(canvas);
  ctx.clearRect(0, 0, width, height);
  const rows = nucleusStaircase(probs, mask).slice(0, 10);
  const pad = { l: 28, r: 10, t: 16, b: 52 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const gap = 3;
  const barW = Math.max(3, (innerW - gap * (rows.length - 1)) / Math.max(rows.length, 1));

  ctx.strokeStyle = 'rgba(142,160,184,0.2)';
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, pad.t + innerH);
  ctx.lineTo(pad.l + innerW, pad.t + innerH);
  ctx.stroke();

  ctx.fillStyle = 'rgba(58,212,197,0.12)';
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t + innerH);
  rows.forEach((row, j) => {
    const x = pad.l + j * (barW + gap);
    const y = pad.t + innerH - row.cum * innerH;
    ctx.lineTo(x, y);
    ctx.lineTo(x + barW, y);
  });
  ctx.lineTo(pad.l + innerW, pad.t + innerH);
  ctx.closePath();
  ctx.fill();

  rows.forEach((row, j) => {
    const x = pad.l + j * (barW + gap);
    const h = Math.max(1, row.prob * innerH * 1.8);
    const y = pad.t + innerH - h;
    ctx.fillStyle = row.kept ? '#3ad4c5' : 'rgba(110,124,146,0.4)';
    ctx.fillRect(x, y, barW, h);
    const cy = pad.t + innerH - row.cum * innerH;
    ctx.fillStyle = row.kept ? '#e8b84a' : '#6e7c92';
    ctx.beginPath();
    ctx.arc(x + barW / 2, cy, 2.4, 0, Math.PI * 2);
    ctx.fill();
    drawTokenLabel(ctx, candidates[row.index].token, x + barW / 2, height - 6, row.kept ? '#c5d2e4' : '#6e7c92');
  });

  ctx.fillStyle = '#8ea0b8';
  ctx.font = '10px Consolas, monospace';
  ctx.fillText('1.0', 4, pad.t + 8);
  ctx.fillText('0', 10, pad.t + innerH);

  const layout = layoutBars(rows.length, width, height, pad);
  canvas._viz = {
    kind: 'nucleus',
    ranked: rows.map((r) => ({ index: r.index, token: candidates[r.index].token, value: r.prob, cum: r.cum, kept: r.kept })),
    layout,
    candidates,
    values: probs,
  };
  return canvas._viz;
}

const WHEEL_COLORS = ['#3ad4c5', '#e8b84a', '#9b8cff', '#ff6d7d', '#5aa7ff', '#7ddea0', '#f0a36b', '#6fd3ef'];

export function drawWheel(canvas, candidates, probs, options = {}) {
  const { ctx, width, height } = setupCanvasDpi(canvas);
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.min(width, height) * 0.36;
  const sectors = wheelSectors(probs);
  const pointer = options.pointerAngle ?? -Math.PI / 2;

  sectors.forEach((s, k) => {
    if (s.sweep <= 0) return;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, s.start, s.end);
    ctx.closePath();
    ctx.fillStyle = WHEEL_COLORS[k % WHEEL_COLORS.length];
    ctx.globalAlpha = options.highlightIndex === s.index ? 1 : 0.86;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (s.sweep > 0.18) {
      const lx = cx + Math.cos(s.mid) * radius * 0.62;
      const ly = cy + Math.sin(s.mid) * radius * 0.62;
      ctx.fillStyle = '#071018';
      ctx.font = '10px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortLabel(candidates[s.index].token), lx, ly);
    }
  });

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(231,238,248,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#101722';
  ctx.fill();
  ctx.strokeStyle = '#e8b84a';
  ctx.stroke();

  const px = cx + Math.cos(pointer) * (radius + 8);
  const py = cy + Math.sin(pointer) * (radius + 8);
  ctx.save();
  ctx.shadowColor = '#e8b84a';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#e8b84a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.restore();

  canvas._viz = { kind: 'wheel', sectors, candidates, values: probs, cx, cy, radius };
  return canvas._viz;
}

export function hitTestCanvas(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const viz = canvas._viz;
  if (!viz) return null;
  if (viz.kind === 'wheel') {
    const dx = x - viz.cx;
    const dy = y - viz.cy;
    const r = Math.hypot(dx, dy);
    if (r > viz.radius) return null;
    let ang = Math.atan2(dy, dx);
    for (const s of viz.sectors) {
      let a0 = s.start;
      let a1 = s.end;
      let aa = ang;
      while (aa < a0) aa += Math.PI * 2;
      if (aa >= a0 && aa <= a1) {
        return { index: s.index, token: viz.candidates[s.index].token, value: s.prob };
      }
    }
    return null;
  }
  const idx = hitTestBar(viz.layout, x, y);
  if (idx < 0) return null;
  const row = viz.ranked[idx];
  return { index: row.index, token: row.token, value: row.value, cum: row.cum, kept: row.kept };
}

export function formatHover(candidates, pipeline, hit, stage) {
  if (!hit) return '';
  const i = hit.index;
  const token = candidates[i].token;
  const raw = pipeline.rawLogits[i];
  const best = Math.max(...pipeline.rawLogits);
  if (stage === 'raw') {
    return `${token}  logit=${raw.toFixed(3)}  Δ=${(raw - best).toFixed(3)}`;
  }
  if (stage === 'temp') {
    return `${token}  z/T=${pipeline.scaledLogits[i].toFixed(3)}  p=${(pipeline.tempProbs[i] * 100).toFixed(2)}%`;
  }
  if (stage === 'nucleus') {
    const kept = pipeline.nucleusMask[i] ? '保留' : '截断';
    return `${token}  p=${(pipeline.tempProbs[i] * 100).toFixed(2)}%  ${kept}`;
  }
  if (stage === 'rep') {
    const seen = pipeline.historyMask[i] ? '历史重复' : '未见';
    return `${token}  ${seen}  p=${(pipeline.finalProbs[i] * 100).toFixed(2)}%`;
  }
  return `${token}  p=${((pipeline.finalProbs[i] || 0) * 100).toFixed(2)}%`;
}

export { cumulativeDistribution };
