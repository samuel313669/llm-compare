import { STRATEGIES } from "./strategies.js";

function prep(canvas) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = canvas.clientHeight || Number(canvas.getAttribute("height")) || 180;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: cssW, h: cssH };
}

export function heatColor(value, min, max) {
  const t = max === min ? 0.5 : (value - min) / (max - min);
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(186 - clamped * 120);
  const g = Math.round(92 + clamped * 90);
  const b = Math.round(78 + clamped * 40);
  return `rgb(${r},${g},${b})`;
}

export function drawScoreRace(canvas, trace, colorA, colorB) {
  const { ctx, w, h } = prep(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fbf7ef";
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 36, r: 12, t: 14, b: 24 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const n = Math.max(1, trace.length);
  const maxScore = Math.max(
    6,
    ...trace.map((r) => Math.max(r.cumA, r.cumB))
  );

  ctx.strokeStyle = "#e6dccb";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (innerH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = "#8a7b68";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(String(Math.round(maxScore * (1 - i / 4))), 6, y + 4);
  }

  function plot(key, color) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    trace.forEach((row, i) => {
      const x = pad.l + (innerW * (i + 1)) / n;
      const y = pad.t + innerH * (1 - row[key] / maxScore);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    if (trace.length) {
      const last = trace[trace.length - 1];
      const x = pad.l + innerW;
      const y = pad.t + innerH * (1 - last[key] / maxScore);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (trace.length) {
    plot("cumA", colorA);
    plot("cumB", colorB);
  }

  ctx.fillStyle = "#8a7b68";
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.fillText("回合", w - 36, h - 6);
}

export function drawStackedArea(canvas, history, uptoGen) {
  const { ctx, w, h } = prep(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fbf7ef";
  ctx.fillRect(0, 0, w, h);
  if (!history.length) return;

  const last = Math.max(0, Math.min(uptoGen, history.length - 1));
  const slice = history.slice(0, last + 1);
  const pad = { l: 40, r: 14, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const total = slice[0].total || 1;
  const gens = Math.max(1, history.length - 1);

  ctx.strokeStyle = "#e6dccb";
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (innerH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = "#8a7b68";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(String(Math.round(total * (1 - i / 4))), 8, y + 4);
  }

  const stacks = STRATEGIES.map(() => slice.map(() => 0));
  slice.forEach((snap, gi) => {
    let acc = 0;
    STRATEGIES.forEach((s, si) => {
      acc += snap.counts[s.id] || 0;
      stacks[si][gi] = acc;
    });
  });

  for (let si = STRATEGIES.length - 1; si >= 0; si--) {
    ctx.beginPath();
    slice.forEach((_, gi) => {
      const x = pad.l + (innerW * gi) / gens;
      const y = pad.t + innerH * (1 - stacks[si][gi] / total);
      if (gi === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    for (let gi = slice.length - 1; gi >= 0; gi--) {
      const x = pad.l + (innerW * gi) / gens;
      const lower = si === 0 ? 0 : stacks[si - 1][gi];
      const y = pad.t + innerH * (1 - lower / total);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = STRATEGIES[si].color;
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const markerX = pad.l + (innerW * last) / gens;
  ctx.strokeStyle = "#1f2933";
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(markerX, pad.t);
  ctx.lineTo(markerX, pad.t + innerH);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#8a7b68";
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.fillText("第 0 代", pad.l, h - 8);
  ctx.fillText(`第 ${gens} 代`, w - pad.r - 48, h - 8);
}

export function drawDonut(canvas, counts) {
  const { ctx, w, h } = prep(canvas);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.38;
  const inner = radius * 0.58;
  const total = STRATEGIES.reduce((s, st) => s + (counts[st.id] || 0), 0) || 1;
  let angle = -Math.PI / 2;

  STRATEGIES.forEach((st) => {
    const value = counts[st.id] || 0;
    const sweep = (value / total) * Math.PI * 2;
    if (sweep <= 0) return;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, angle, angle + sweep);
    ctx.closePath();
    ctx.fillStyle = st.color;
    ctx.fill();
    angle += sweep;
  });

  ctx.beginPath();
  ctx.fillStyle = "#fffdf8";
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1f2933";
  ctx.font = "600 16px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(total), cx, cy - 2);
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.fillStyle = "#8a7b68";
  ctx.fillText("总人口", cx, cy + 14);
  ctx.textAlign = "left";
}
