import { resizeHiDPICanvas } from "./render-micro.js";
import { MACRO_CONST } from "./constants.js";
import { clamp, quarterLabel } from "./utils.js";
import { phillipsSeries } from "./macro.js";

function seriesRange(values, pad, fallback) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return fallback;
  if (hi - lo < 0.8) {
    lo -= 0.6;
    hi += 0.6;
  }
  const span = hi - lo;
  return [lo - span * pad, hi + span * pad];
}

function drawPanel(ctx, box, title, series, color, extras) {
  const { x, y, w, h } = box;
  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#ece7dc";
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  const padL = 34;
  const padR = 8;
  const padT = 16;
  const padB = 14;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const vals = series.map((s) => s.v);
  const overlayVals = extras.overlay ? extras.overlay.map((s) => s.v) : [];
  const [lo, hi] = seriesRange(vals.concat(extras.refs || []).concat(overlayVals), 0.12, [-1, 5]);
  const toX = (i, n) => x + padL + (n <= 1 ? 0 : (i / (n - 1)) * pw);
  const toY = (v) => y + padT + ph - ((v - lo) / (hi - lo)) * ph;

  ctx.strokeStyle = "#f0ebe2";
  ctx.beginPath();
  for (let g = 0; g < 3; g++) {
    const gy = y + padT + (ph * g) / 2;
    ctx.moveTo(x + padL, gy);
    ctx.lineTo(x + padL + pw, gy);
  }
  ctx.stroke();

  (extras.refs || []).forEach((ref, idx) => {
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = extras.refColors ? extras.refColors[idx] : "#94a3b8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + padL, toY(ref));
    ctx.lineTo(x + padL + pw, toY(ref));
    ctx.stroke();
    ctx.restore();
  });

  if (series.length) {
    ctx.beginPath();
    series.forEach((s, i) => {
      const px = toX(i, series.length);
      const py = toY(s.v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (extras.overlay && extras.overlay.length) {
    ctx.beginPath();
    extras.overlay.forEach((s, i) => {
      const px = toX(i, extras.overlay.length);
      const py = toY(s.v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = extras.overlayColor || "#b45309";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (extras.hoverIndex != null && extras.hoverIndex >= 0 && extras.hoverIndex < series.length) {
    const hx = toX(extras.hoverIndex, series.length);
    ctx.strokeStyle = "rgba(30, 58, 138, 0.55)";
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(hx, y + padT);
    ctx.lineTo(hx, y + padT + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(hx, toY(series[extras.hoverIndex].v), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#3c4a5d";
  ctx.font = "700 10px ui-sans-serif, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(title, x + 6, y + 11);
  ctx.font = "9px ui-monospace, monospace";
  ctx.fillStyle = "#667385";
  ctx.textAlign = "right";
  ctx.fillText(hi.toFixed(1), x + padL - 4, y + padT + 8);
  ctx.fillText(lo.toFixed(1), x + padL - 4, y + padT + ph);
  ctx.restore();
  return { toX, toY, padL, padT, pw, ph, lo, hi };
}

export function renderTimeSeries(canvas, macro, hoverIndex) {
  const sized = resizeHiDPICanvas(canvas);
  if (!sized) return null;
  const { ctx, w, h } = sized;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const hist = macro.history;
  const gap = 5;
  const panelH = (h - gap * 3 - 4) / 4;
  const panels = [
    {
      title: "实际 GDP 增长率 %",
      series: hist.map((s) => ({ v: s.gdp, q: s.q })),
      color: "#1d4ed8",
      refs: [MACRO_CONST.gPot],
      refColors: ["#94a3b8"],
    },
    {
      title: "CPI 通货膨胀率 %  ·  虚线 = 2% 目标",
      series: hist.map((s) => ({ v: s.cpi, q: s.q })),
      color: "#b91c1c",
      refs: [MACRO_CONST.piStar],
      refColors: ["#b91c1c"],
    },
    {
      title: "失业率 %  ·  虚线 = 自然失业率",
      series: hist.map((s) => ({ v: s.unemp, q: s.q })),
      color: "#0f766e",
      refs: [MACRO_CONST.uStar],
      refColors: ["#0f766e"],
    },
    {
      title: "政策利率 %（实线）与财政赤字率 %（虚线）",
      series: hist.map((s) => ({ v: s.rate, q: s.q })),
      color: "#4338ca",
      overlay: hist.map((s) => ({ v: s.deficit, q: s.q })),
      overlayColor: "#b45309",
    },
  ];

  const layouts = [];
  panels.forEach((p, i) => {
    const box = { x: 2, y: 2 + i * (panelH + gap), w: w - 4, h: panelH };
    layouts.push(
      drawPanel(ctx, box, p.title, p.series, p.color, {
        refs: p.refs,
        refColors: p.refColors,
        overlay: p.overlay,
        overlayColor: p.overlayColor,
        hoverIndex,
      })
    );
  });

  ctx.fillStyle = "#667385";
  ctx.font = "9px ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.fillText("Y1", 38, h - 2);
  ctx.textAlign = "right";
  ctx.fillText("Y20", w - 10, h - 2);

  return { layouts, hist, w, h, panelH, gap };
}

export function hitTestTimeSeries(layout, x, y) {
  if (!layout || !layout.hist.length) return null;
  const n = layout.hist.length;
  const padL = 34;
  const pw = layout.w - 4 - padL - 8;
  const t = clamp((x - 2 - padL) / Math.max(1, pw), 0, 1);
  const idx = Math.round(t * (n - 1));
  return { index: idx, snap: layout.hist[idx] };
}

export function formatSnapshot(snap) {
  if (!snap) return "";
  return [
    quarterLabel(snap.q),
    `GDP ${snap.gdp.toFixed(2)}%`,
    `CPI ${snap.cpi.toFixed(2)}%`,
    `失业 ${snap.unemp.toFixed(2)}%`,
    `利率 ${snap.rate.toFixed(2)}%`,
    `赤字 ${snap.deficit.toFixed(2)}%`,
    `缺口 ${snap.yGap.toFixed(2)}%`,
  ].join("<br>");
}

export function renderPhillips(canvas, macro, timeSec, hover) {
  const sized = resizeHiDPICanvas(canvas);
  if (!sized) return null;
  const { ctx, w, h } = sized;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const padL = 34;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const pts = phillipsSeries(macro.history);
  const us = pts.map((p) => p.u).concat([MACRO_CONST.uStar]);
  const pis = pts.map((p) => p.pi).concat([MACRO_CONST.piStar, 0]);
  const [uLo, uHi] = seriesRange(us, 0.18, [2, 10]);
  const [pLo, pHi] = seriesRange(pis, 0.18, [-1, 8]);
  const toX = (u) => padL + ((u - uLo) / (uHi - uLo)) * pw;
  const toY = (pi) => padT + ph - ((pi - pLo) / (pHi - pLo)) * ph;

  ctx.strokeStyle = "#ece7dc";
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const gx = padL + (pw * i) / 4;
    const gy = padT + (ph * i) / 4;
    ctx.moveTo(gx, padT);
    ctx.lineTo(gx, padT + ph);
    ctx.moveTo(padL, gy);
    ctx.lineTo(padL + pw, gy);
  }
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = "rgba(15, 118, 110, 0.7)";
  ctx.beginPath();
  ctx.moveTo(toX(MACRO_CONST.uStar), padT);
  ctx.lineTo(toX(MACRO_CONST.uStar), padT + ph);
  ctx.stroke();
  ctx.strokeStyle = "rgba(185, 28, 28, 0.7)";
  ctx.beginPath();
  ctx.moveTo(padL, toY(MACRO_CONST.piStar));
  ctx.lineTo(padL + pw, toY(MACRO_CONST.piStar));
  ctx.stroke();
  ctx.restore();

  const supplyShift = clamp(macro.shockSupply * 0.35 + Math.max(0, -macro.shockTfp) * 0.25, -1.2, 3.2);
  ctx.save();
  ctx.strokeStyle = "rgba(67, 56, 202, 0.35)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const u = uLo + ((uHi - uLo) * i) / 24;
    const pi = MACRO_CONST.piStar + 1.15 * (MACRO_CONST.uStar - u) + supplyShift;
    const x = toX(u);
    const y = toY(pi);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  if (pts.length > 1) {
    for (let i = 1; i < pts.length; i++) {
      const t = i / (pts.length - 1);
      const r = Math.round(30 + 160 * t);
      const g = Math.round(80 + 40 * (1 - t));
      const b = Math.round(180 - 80 * t);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.35 + 0.6 * t})`;
      ctx.lineWidth = 1.2 + 1.1 * t;
      ctx.beginPath();
      ctx.moveTo(toX(pts[i - 1].u), toY(pts[i - 1].pi));
      ctx.lineTo(toX(pts[i].u), toY(pts[i].pi));
      ctx.stroke();
    }
  }

  pts.forEach((p, i) => {
    const t = pts.length <= 1 ? 1 : i / (pts.length - 1);
    ctx.fillStyle = `rgba(30, 58, 138, ${0.18 + 0.7 * t})`;
    ctx.beginPath();
    ctx.arc(toX(p.u), toY(p.pi), 1.6 + 1.2 * t, 0, Math.PI * 2);
    ctx.fill();
  });

  if (pts.length) {
    const last = pts[pts.length - 1];
    const pulse = 4.2 + 1.8 * Math.sin(timeSec * 4.2);
    ctx.beginPath();
    ctx.strokeStyle = "rgba(185, 28, 28, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.arc(toX(last.u), toY(last.pi), pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = "#b91c1c";
    ctx.arc(toX(last.u), toY(last.pi), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hover && pts[hover.index]) {
    const p = pts[hover.index];
    ctx.strokeStyle = "rgba(30,58,138,0.45)";
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(toX(p.u), padT);
    ctx.lineTo(toX(p.u), padT + ph);
    ctx.moveTo(padL, toY(p.pi));
    ctx.lineTo(padL + pw, toY(p.pi));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = "#3c4a5d";
  ctx.font = "600 10px ui-sans-serif, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("失业率 u %", padL + pw / 2, h - 7);
  ctx.save();
  ctx.translate(11, padT + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("通胀 π %", 0, 0);
  ctx.restore();

  ctx.font = "9px ui-monospace, monospace";
  ctx.fillStyle = "#667385";
  ctx.fillText(uLo.toFixed(1), padL, h - 16);
  ctx.fillText(uHi.toFixed(1), padL + pw, h - 16);

  return { pts, toX, toY, padL, padT, pw, ph, uLo, uHi, pLo, pHi };
}

export function hitTestPhillips(layout, x, y) {
  if (!layout || !layout.pts.length) return null;
  let best = 12;
  let idx = -1;
  layout.pts.forEach((p, i) => {
    const d = Math.hypot(x - layout.toX(p.u), y - layout.toY(p.pi));
    if (d < best) {
      best = d;
      idx = i;
    }
  });
  if (idx < 0) return null;
  return { index: idx, point: layout.pts[idx] };
}
