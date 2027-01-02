import { clamp, clipPolygonRect, polygonArea, polygonCentroid } from "./utils.js";
import { solveMicro } from "./micro.js";

let dwlPattern = null;

function getDwlPattern(ctx) {
  if (dwlPattern) return dwlPattern;
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 8;
  const p = c.getContext("2d");
  p.fillStyle = "rgba(185, 28, 28, 0.16)";
  p.fillRect(0, 0, 8, 8);
  p.strokeStyle = "rgba(185, 28, 28, 0.72)";
  p.lineWidth = 1.2;
  p.beginPath();
  p.moveTo(0, 8);
  p.lineTo(8, 0);
  p.moveTo(-2, 2);
  p.lineTo(2, -2);
  p.moveTo(6, 10);
  p.lineTo(10, 6);
  p.stroke();
  dwlPattern = ctx.createPattern(c, "repeat");
  return dwlPattern;
}

export function resizeHiDPICanvas(canvas) {
  const parent = canvas.parentElement;
  const rect = parent.getBoundingClientRect();
  const w = Math.floor(rect.width);
  const h = Math.floor(rect.height);
  if (w < 12 || h < 12) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h, dpr };
}

function curveSegment(fn, qMax, pMax) {
  const samples = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const q = (qMax * i) / n;
    const p = fn(q);
    if (p >= -8 && p <= pMax + 8) samples.push([q, p]);
  }
  return samples;
}

export function computeCurveHandles(sol, qMax, pMax) {
  const dPts = [];
  const sPts = [];
  for (let q = 0; q <= qMax; q += 1) {
    const pd = sol.Pd(q);
    const ps = sol.Ps(q);
    if (pd >= 0 && pd <= pMax) dPts.push([q, pd]);
    if (ps >= 0 && ps <= pMax) sPts.push([q, ps]);
  }
  const pick = (pts) => {
    if (!pts.length) return { h0: [0, 0], h1: [qMax, 0], mid: [qMax / 2, pMax / 2] };
    return { h0: pts[0], h1: pts[pts.length - 1], mid: pts[Math.floor(pts.length / 2)] };
  };
  return { D: pick(dPts), S: pick(sPts) };
}

export function hitTestMicro(layout, x, y) {
  if (!layout) return null;
  const { toX, toY, handles, sol, qMax } = layout;
  const handleR = 14;
  for (const curve of ["D", "S"]) {
    for (const key of ["h0", "h1"]) {
      const [q, p] = handles[curve][key];
      if (Math.hypot(x - toX(q), y - toY(p)) <= handleR) return `${curve}-${key}`;
    }
  }
  const nearCurve = (fn) => {
    let best = 1e9;
    for (let q = 0; q <= qMax; q += 1.5) {
      const d = Math.hypot(x - toX(q), y - toY(fn(q)));
      if (d < best) best = d;
    }
    return best;
  };
  const dD = nearCurve(sol.Pd);
  const dS = nearCurve(sol.Ps);
  if (dD < 14 && dD <= dS) return "D";
  if (dS < 14) return "S";
  return null;
}

export function renderMicroChart(canvas, micro, ui) {
  const sized = resizeHiDPICanvas(canvas);
  if (!sized) return null;
  const { ctx, w, h } = sized;
  const sol = solveMicro(micro);
  const qMax = micro.qMax;
  const pMax = micro.pMax;
  const padL = w < 440 ? 38 : 46;
  const padR = w < 440 ? 14 : 18;
  const padT = w < 440 ? 20 : 22;
  const padB = w < 440 ? 30 : 34;
  const availW = Math.max(40, w - padL - padR);
  const availH = Math.max(40, h - padT - padB);
  const plot = Math.min(availW, availH);
  const padL2 = padL + (availW - plot) / 2;
  const padT2 = padT + (availH - plot) / 2;
  const pw = plot;
  const ph = plot;
  const toX = (q) => padL2 + (q / qMax) * pw;
  const toY = (p) => padT2 + ph - (p / pMax) * ph;
  const toQ = (x) => ((x - padL2) / pw) * qMax;
  const toP = (y) => ((padT2 + ph - y) / ph) * pMax;
  const handles = computeCurveHandles(sol, qMax, pMax);
  const layout = { w, h, padL: padL2, padR, padT: padT2, padB, pw, ph, qMax, pMax, toX, toY, toQ, toP, sol, handles };

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#ece7dc";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let v = 0; v <= 100; v += 20) {
    ctx.moveTo(toX(v), padT2);
    ctx.lineTo(toX(v), padT2 + ph);
    ctx.moveTo(padL2, toY(v));
    ctx.lineTo(padL2 + pw, toY(v));
  }
  ctx.stroke();

  const drawPoly = (rawPts, fill, stroke, label, labelColor) => {
    const clipped = clipPolygonRect(rawPts, 0, qMax, 0, pMax);
    if (clipped.length < 3) return;
    if (polygonArea(clipped) < 0.35) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(toX(clipped[0][0]), toY(clipped[0][1]));
    for (let i = 1; i < clipped.length; i++) ctx.lineTo(toX(clipped[i][0]), toY(clipped[i][1]));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.restore();
    if (label && polygonArea(clipped) > 18) {
      const cen = polygonCentroid(clipped);
      if (cen) {
        const lx = clamp(toX(cen[0]), padL2 + 16, padL2 + pw - 16);
        const ly = clamp(toY(cen[1]), padT2 + 10, padT2 + ph - 8);
        ctx.save();
        ctx.font = "700 10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = labelColor || "#1e3a8a";
        ctx.fillText(label, lx, ly);
        ctx.restore();
      }
    }
  };

  if (sol.qt > 0.1) {
    const qDZero = Math.max(0, sol.a);
    const qTopCS = Math.min(sol.qt, qDZero);
    if (sol.Pd(0) > sol.pb && qTopCS > 0.05) {
      drawPoly(
        [
          [0, sol.pb],
          [0, sol.Pd(0)],
          [qTopCS, Math.max(sol.pb, sol.Pd(qTopCS))],
          [qTopCS, sol.pb],
        ],
        "rgba(29, 78, 216, 0.17)",
        "rgba(29, 78, 216, 0.25)",
        "CS",
        "#1e3a8a"
      );
    }

    const psPoly = [];
    psPoly.push([0, sol.ps]);
    psPoly.push([sol.qt, sol.ps]);
    const qSCross = sol.c;
    if (qSCross > 0 && qSCross < sol.qt) {
      psPoly.push([sol.qt, Math.max(0, sol.Ps(sol.qt))]);
      psPoly.push([qSCross, 0]);
      psPoly.push([0, 0]);
    } else if (qSCross >= sol.qt) {
      psPoly.push([sol.qt, 0]);
      psPoly.push([0, 0]);
    } else {
      psPoly.push([sol.qt, Math.max(0, sol.Ps(sol.qt))]);
      psPoly.push([0, Math.max(0, sol.Ps(0))]);
    }
    drawPoly(psPoly, "rgba(15, 118, 110, 0.18)", "rgba(15, 118, 110, 0.25)", "PS", "#0b5d56");

    if (Math.abs(sol.pb - sol.ps) > 0.3) {
      const pLo = Math.min(sol.pb, sol.ps);
      const pHi = Math.max(sol.pb, sol.ps);
      const govPoly = [
        [0, pLo],
        [sol.qt, pLo],
        [sol.qt, pHi],
        [0, pHi],
      ];
      if (sol.pb > sol.ps) {
        drawPoly(govPoly, "rgba(180, 83, 9, 0.22)", "rgba(180, 83, 9, 0.55)", "税收", "#92400e");
      } else {
        drawPoly(govPoly, "rgba(67, 56, 202, 0.16)", "rgba(67, 56, 202, 0.45)", "补贴", "#3730a3");
      }
    }
  }

  if (!sol.marketClosed && sol.dwl > 0.5) {
    const qLo = Math.min(sol.qt, sol.qStar);
    const qHi = Math.max(sol.qt, sol.qStar);
    const dwlPts = [[qLo, Math.max(0, sol.Pd(qLo))]];
    const nSamp = 14;
    for (let i = 1; i <= nSamp; i++) {
      const q = qLo + ((qHi - qLo) * i) / nSamp;
      dwlPts.push([q, Math.max(0, sol.Pd(q))]);
    }
    for (let i = nSamp; i >= 0; i--) {
      const q = qLo + ((qHi - qLo) * i) / nSamp;
      dwlPts.push([q, Math.max(0, sol.Ps(q))]);
    }
    drawPoly(dwlPts, getDwlPattern(ctx), "rgba(185, 28, 28, 0.65)", "DWL", "#8f1616");
  }

  ctx.save();
  ctx.beginPath();
    ctx.rect(padL2, padT2, pw, ph);
  ctx.clip();

  const strokeCurve = (fn, color, width, dash, glow) => {
    ctx.save();
    ctx.beginPath();
    let started = false;
    for (let q = 0; q <= qMax; q += 0.8) {
      const x = toX(q);
      const y = toY(fn(q));
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    }
    if (glow) {
      ctx.strokeStyle = glow;
      ctx.lineWidth = width + 5;
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.restore();
  };

  if (!sol.marketClosed && sol.qStar >= 0 && sol.qStar <= qMax && sol.pStar >= 0 && sol.pStar <= pMax) {
    ctx.save();
    ctx.strokeStyle = "rgba(71, 85, 105, 0.45)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
      ctx.moveTo(padL2, toY(sol.pStar));
      ctx.lineTo(toX(sol.qStar), toY(sol.pStar));
      ctx.lineTo(toX(sol.qStar), padT2 + ph);
    ctx.stroke();
    ctx.restore();
  }

  if (Math.abs(sol.pb - sol.ps) > 0.3 && sol.qt > 0.1) {
    ctx.save();
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(toX(sol.qt), toY(sol.pb));
    ctx.lineTo(toX(sol.qt), toY(sol.ps));
    ctx.stroke();
    ctx.restore();
  }

  const hover = ui.microHover;
  const drag = ui.microDrag;
  const dHover = hover === "D" || (hover && hover.startsWith("D-")) || (drag && String(drag.kind).startsWith("D"));
  const sHover = hover === "S" || (hover && hover.startsWith("S-")) || (drag && String(drag.kind).startsWith("S"));
  strokeCurve(sol.Pd, "#1d4ed8", dHover ? 3.2 : 2.6, null, dHover ? "rgba(29,78,216,0.16)" : null);
  strokeCurve(sol.Ps, "#b91c1c", sHover ? 3.2 : 2.6, null, sHover ? "rgba(185,28,28,0.16)" : null);

  if (Math.abs(sol.t) > 0.5 && !sol.marketClosed) {
    strokeCurve((q) => sol.Ps(q) + sol.t, "rgba(185, 28, 28, 0.5)", 1.4, [5, 4]);
  }

  if (micro.pcMode !== "none") {
    ctx.save();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 1.7;
    ctx.setLineDash([6, 3]);
    ctx.beginPath();
    ctx.moveTo(padL2, toY(sol.pc));
    ctx.lineTo(padL2 + pw, toY(sol.pc));
    ctx.stroke();
    ctx.restore();

    if (sol.binding) {
      const qd = Math.max(0, sol.Qd(micro.pcMode === "ceiling" ? sol.pb : sol.pb));
      const qs = Math.max(0, sol.Qs(micro.pcMode === "ceiling" ? sol.ps : sol.ps));
      const yBar = toY(sol.pc) + (micro.pcMode === "ceiling" ? 10 : -10);
      ctx.save();
      ctx.strokeStyle = micro.pcMode === "ceiling" ? "#b91c1c" : "#0f766e";
      ctx.fillStyle = micro.pcMode === "ceiling" ? "#b91c1c" : "#0f766e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(Math.min(qd, qs)), yBar);
      ctx.lineTo(toX(Math.max(qd, qs)), yBar);
      ctx.stroke();
      ctx.font = "700 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      const gap = micro.pcMode === "ceiling" ? sol.shortage : sol.surplus;
      const label = micro.pcMode === "ceiling" ? `短缺 ${gap.toFixed(1)}` : `过剩 ${gap.toFixed(1)}`;
      ctx.fillText(label, toX(0.5 * (qd + qs)), yBar + (micro.pcMode === "ceiling" ? 12 : -6));
      ctx.restore();
    }
  }

  if (!sol.marketClosed) {
    ctx.save();
    ctx.fillStyle = "#172033";
    ctx.beginPath();
    ctx.arc(toX(sol.qStar), toY(sol.pStar), 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "700 10px ui-monospace, monospace";
    ctx.fillStyle = "#1e3a8a";
    ctx.fillText(`P* ${sol.pStar.toFixed(1)}`, toX(sol.qStar) + 8, toY(sol.pStar) - 8);
    ctx.fillText(`Q* ${sol.qStar.toFixed(1)}`, toX(sol.qStar) + 8, padT2 + ph - 8);
    ctx.restore();
  }

  const drawHandle = (pt, color, active) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(toX(pt[0]), toY(pt[1]), active ? 6.2 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  };
  drawHandle(handles.D.h0, "#1d4ed8", hover === "D-h0" || (drag && drag.kind === "D-h0"));
  drawHandle(handles.D.h1, "#1d4ed8", hover === "D-h1" || (drag && drag.kind === "D-h1"));
  drawHandle(handles.S.h0, "#b91c1c", hover === "S-h0" || (drag && drag.kind === "S-h0"));
  drawHandle(handles.S.h1, "#b91c1c", hover === "S-h1" || (drag && drag.kind === "S-h1"));

  ctx.restore();

  ctx.fillStyle = "#3c4a5d";
  ctx.font = "600 11px ui-sans-serif, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("产量 Q", padL2 + pw / 2, Math.min(h - 8, padT2 + ph + 28));
  ctx.save();
  ctx.translate(Math.max(12, padL2 - 28), padT2 + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("价格 P", 0, 0);
  ctx.restore();

  ctx.font = "10px ui-monospace, monospace";
  ctx.fillStyle = "#667385";
  ctx.textAlign = "center";
  for (let v = 0; v <= 100; v += 20) {
    ctx.fillText(String(v), toX(v), padT2 + ph + 14);
    ctx.textAlign = "right";
    ctx.fillText(String(v), padL2 - 6, toY(v) + 3);
    ctx.textAlign = "center";
  }

  ctx.font = "700 11px ui-sans-serif, sans-serif";
  ctx.fillStyle = "#1d4ed8";
  ctx.textAlign = "left";
  const dLab = curveSegment(sol.Pd, qMax, pMax);
  if (dLab.length) ctx.fillText("D", toX(dLab[dLab.length - 1][0]) - 14, toY(dLab[dLab.length - 1][1]) - 6);
  ctx.fillStyle = "#b91c1c";
  const sLab = curveSegment(sol.Ps, qMax, pMax);
  if (sLab.length) ctx.fillText("S", toX(sLab[sLab.length - 1][0]) - 14, toY(sLab[sLab.length - 1][1]) - 6);

  return layout;
}

export function applyMicroDrag(micro, layout, drag, x, y) {
  if (!layout || !drag) return;
  const q = clamp(layout.toQ(x), 0, layout.qMax);
  const p = clamp(layout.toP(y), 0.4, layout.pMax);
  if (drag.kind === "D") {
    const pOn = micro.a / micro.b - q / micro.b;
    micro.a = clamp(micro.a + (p - pOn) * micro.b, 35, 170);
  } else if (drag.kind === "S") {
    const pOn = (q - micro.c) / micro.d;
    micro.c = clamp(micro.c + (pOn - p) * micro.d, -60, 60);
  } else if (drag.kind === "D-h0" || drag.kind === "D-h1") {
    const qFix = drag.kind === "D-h0" ? layout.handles.D.h1[0] : layout.handles.D.h0[0];
    const pFix = drag.kind === "D-h0" ? layout.handles.D.h1[1] : layout.handles.D.h0[1];
    const dq = q - qFix;
    if (Math.abs(dq) > 0.8) {
      const slope = (pFix - p) / dq;
      if (slope > 0.05) micro.b = clamp(1 / slope, 0.25, 3.0);
    }
    micro.a = clamp(qFix + micro.b * pFix, 35, 170);
  } else if (drag.kind === "S-h0" || drag.kind === "S-h1") {
    const qFix = drag.kind === "S-h0" ? layout.handles.S.h1[0] : layout.handles.S.h0[0];
    const pFix = drag.kind === "S-h0" ? layout.handles.S.h1[1] : layout.handles.S.h0[1];
    const dq = q - qFix;
    if (Math.abs(dq) > 0.8) {
      const slope = (p - pFix) / dq;
      if (slope > 0.05) micro.d = clamp(1 / slope, 0.25, 3.0);
    }
    micro.c = clamp(qFix - micro.d * pFix, -60, 60);
  }
}
