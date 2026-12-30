export function heatColor(avgVal, payoff) {
  const low = Math.min(payoff.S, payoff.P);
  const high = Math.max(payoff.T, payoff.R);
  const t = Math.max(0, Math.min(1, (avgVal - low) / Math.max(0.01, high - low)));
  let r;
  let g;
  let b;
  if (t < 0.5) {
    const u = t * 2;
    r = Math.round(220 + (253 - 220) * u);
    g = Math.round(68 + (230 - 68) * u);
    b = Math.round(68 + (138 - 68) * u);
  } else {
    const u = (t - 0.5) * 2;
    r = Math.round(253 + (16 - 253) * u);
    g = Math.round(230 + (185 - 230) * u);
    b = Math.round(138 + (129 - 138) * u);
  }
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return {
    bg: `rgb(${r}, ${g}, ${b})`,
    fg: luminance > 0.62 ? "#141c2f" : "#ffffff",
  };
}

export function drawScoreRace(canvas, hist, colorA, colorB, labelA, labelB) {
  if (!canvas || !hist?.length) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 140;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const pad = { left: 36, right: 12, top: 34, bottom: 22 };
  const maxR = hist[hist.length - 1].round;
  const maxV = Math.max(
    ...hist.map((x) => Math.max(x.cumA, x.cumB)),
    1
  );
  const xOf = (r) => pad.left + ((w - pad.left - pad.right) * r) / Math.max(1, maxR);
  const yOf = (v) => pad.top + (h - pad.top - pad.bottom) * (1 - v / maxV);

  ctx.strokeStyle = "rgba(20,28,47,0.08)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + ((h - pad.top - pad.bottom) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
  }

  const drawLine = (key, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    hist.forEach((pt) => ctx.lineTo(xOf(pt.round), yOf(pt[key])));
    ctx.stroke();
  };
  drawLine("cumA", colorA);
  drawLine("cumB", colorB);

  ctx.font = "600 11px sans-serif";
  ctx.fillStyle = colorA;
  ctx.fillText(`● ${labelA} (${hist[hist.length - 1].cumA})`, pad.left + 4, pad.top - 16);
  ctx.fillStyle = colorB;
  ctx.fillText(`● ${labelB} (${hist[hist.length - 1].cumB})`, pad.left + 4, pad.top - 2);
}

export function drawStackedArea(canvas, history, strategies, inspectedGen) {
  if (!canvas || !history?.length) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 480;
  const h = canvas.clientHeight || 200;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 40, r: 10, t: 10, b: 28 };
  const gens = history.length;
  const n = strategies.length;

  const stacks = history.map((snap) => {
    const row = strategies.map((s) => snap.counts[s.id] || 0);
    return row;
  });

  for (let g = 0; g < gens; g++) {
    const x0 = pad.l + ((w - pad.l - pad.r) * g) / Math.max(1, gens - 1);
    const x1 = pad.l + ((w - pad.l - pad.r) * (g + 1)) / Math.max(1, gens - 1);
    let yBase = h - pad.b;
    for (let s = n - 1; s >= 0; s--) {
      const val = stacks[g][s];
      const yTop = yBase - (val / Math.max(1, snapTotal(stacks[g]))) * (h - pad.t - pad.b);
      ctx.fillStyle = strategies[s].color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x0, yTop, Math.max(1, x1 - x0), yBase - yTop);
      yBase = yTop;
    }
  }
  ctx.globalAlpha = 1;

  if (inspectedGen >= 0 && inspectedGen < gens) {
    const x =
      pad.l + ((w - pad.l - pad.r) * inspectedGen) / Math.max(1, gens - 1);
    ctx.strokeStyle = "#141c2f";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, h - pad.b);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function snapTotal(arr) {
  return arr.reduce((a, b) => a + b, 0);
}

export function drawDonut(canvas, counts, strategies) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const size = canvas.clientWidth || 180;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const outer = size * 0.42;
  const inner = size * 0.26;
  const total = strategies.reduce((acc, s) => acc + (counts[s.id] || 0), 0) || 1;
  let ang = -Math.PI / 2;
  strategies.forEach((s) => {
    const slice = ((counts[s.id] || 0) / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, outer, ang, ang + slice);
    ctx.arc(cx, cy, inner, ang + slice, ang, true);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    ang += slice;
  });
  ctx.fillStyle = "#141c2f";
  ctx.font = "700 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(total), cx, cy - 4);
  ctx.font = "500 10px sans-serif";
  ctx.fillStyle = "#6c778c";
  ctx.fillText("个体", cx, cy + 10);
}