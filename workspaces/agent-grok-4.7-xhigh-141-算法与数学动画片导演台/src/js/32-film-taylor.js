/* Taylor series film: successive odd-order polynomials embrace sin(x) */
(function (MA) {
  const C = MA.colors;
  const XMIN = -7.2;
  const XMAX = 7.2;
  const YMIN = -2.4;
  const YMAX = 2.4;
  const SAMPLES = 240;
  const TARGET_DURATION = 18;
  const ODDS = [1, 3, 5, 7, 9, 11];
  const YCLIP = 2.55;

  function clampOrder(value) {
    let n = Math.round(Number(value));
    if (!isFinite(n)) n = 11;
    n = MA.clamp(n, 1, 11);
    let best = ODDS[0];
    let bestDist = Math.abs(n - best);
    for (let i = 1; i < ODDS.length; i++) {
      const d = Math.abs(n - ODDS[i]);
      if (d < bestDist || (d === bestDist && ODDS[i] < best)) {
        best = ODDS[i];
        bestDist = d;
      }
    }
    return best;
  }

  function oddOrders(maxOrder) {
    const out = [];
    for (let n = 1; n <= maxOrder; n += 2) out.push(n);
    return out;
  }

  function taylorSin(x, n) {
    const order = Math.max(0, Math.floor(Number(n) || 0));
    if (!isFinite(x) || order < 1) return 0;
    const maxPow = order % 2 === 0 ? order - 1 : order;
    let term = x;
    let sum = term;
    for (let k = 3; k <= maxPow; k += 2) {
      term *= (-x * x) / ((k - 1) * k);
      sum += term;
    }
    return sum;
  }

  function sampleFn(fn) {
    return MA.sampleCurve((x) => {
      const y = fn(x);
      return isFinite(y) ? y : 0;
    }, XMIN, XMAX, SAMPLES);
  }

  function sineCurve() {
    return sampleFn(Math.sin);
  }

  function taylorCurve(order) {
    if (order < 1) return sampleFn(() => 0);
    return sampleFn((x) => taylorSin(x, order));
  }

  function overlapCurve(order, radius) {
    const pts = [];
    const r = Math.max(0.35, radius);
    const n = 180;
    for (let i = 0; i < n; i++) {
      const x = MA.lerp(-r, r, i / (n - 1));
      pts.push({ x, y: taylorSin(x, order) });
    }
    return pts;
  }

  function morphCurves(fromPts, toPts, u) {
    const n = Math.max(fromPts.length, toPts.length, SAMPLES);
    const A = fromPts.length === n ? fromPts : MA.resample(fromPts, n);
    const B = toPts.length === n ? toPts : MA.resample(toPts, n);
    const e = MA.easeInOut(MA.clamp(u, 0, 1));
    const out = [];
    for (let i = 0; i < n; i++) out.push(MA.lerpV(A[i], B[i], e));
    return out;
  }

  function convergeRadius(order, eps) {
    const tol = eps == null ? 0.12 : eps;
    const steps = 220;
    let radius = 0;
    for (let i = 1; i <= steps; i++) {
      const x = (i / steps) * XMAX;
      if (Math.abs(taylorSin(x, order) - Math.sin(x)) > tol) break;
      if (Math.abs(taylorSin(-x, order) - Math.sin(-x)) > tol) break;
      radius = x;
    }
    return radius;
  }

  function filmGeom(frame) {
    const portrait = frame.layout.portrait;
    const w = frame.width;
    const h = frame.height;
    if (portrait) {
      const plot = { x: 44, y: 508, w: w - 88, h: 640 };
      return {
        portrait: true,
        titleY: 148,
        formulaY: 236,
        formulaGap: 68,
        plot,
        legendY: plot.y + plot.h + 50,
        noteY: plot.y + plot.h + 96,
        cam: MA.cameraFit(plot, XMIN, XMAX, YMIN, YMAX, 0.04),
      };
    }
    const plot = { x: 78, y: 198, w: w - 156, h: h - 338 };
    return {
      portrait: false,
      titleY: 52,
      formulaY: 108,
      formulaGap: 46,
      plot,
      legendY: plot.y + plot.h - 26,
      noteY: plot.y + 28,
      cam: MA.cameraFit(plot, XMIN, XMAX, YMIN, YMAX, 0.05),
    };
  }

  function toScreen(cam, worldPts) {
    return cam.poly(worldPts);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPlotChrome(ctx, geom, axisU) {
    const cam = geom.cam;
    const plot = geom.plot;
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 18, 0.55)";
    ctx.strokeStyle = "rgba(88, 196, 221, 0.18)";
    ctx.lineWidth = 1.2;
    roundRect(ctx, plot.x, plot.y, plot.w, plot.h, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x + 1, plot.y + 1, plot.w - 2, plot.h - 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(88, 196, 221, 0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -7; x <= 7; x++) {
      const a = cam.p(x, YMIN);
      const b = cam.p(x, YMAX);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    for (let y = -2; y <= 2; y++) {
      const a = cam.p(XMIN, y);
      const b = cam.p(XMAX, y);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.restore();

    const u = MA.clamp(axisU == null ? 1 : axisU, 0, 1);
    MA.StrokeDraw(ctx, [cam.p(XMIN, 0), cam.p(XMAX, 0)], MA.clamp(u / 0.55, 0, 1), {
      color: "rgba(232, 238, 246, 0.62)",
      width: 1.8,
      glow: 0,
    });
    MA.StrokeDraw(ctx, [cam.p(0, YMIN), cam.p(0, YMAX)], MA.clamp((u - 0.18) / 0.55, 0, 1), {
      color: "rgba(232, 238, 246, 0.62)",
      width: 1.8,
      glow: 0,
    });

    const tickU = MA.clamp((u - 0.42) / 0.4, 0, 1);
    if (tickU <= 0) return;
    const tickSize = geom.portrait ? 20 : 16;
    for (let x = -6; x <= 6; x += 2) {
      if (x === 0) continue;
      const p = cam.p(x, 0);
      MA.strokePoly(ctx, [{ x: p.x, y: p.y - 6 }, { x: p.x, y: p.y + 6 }], {
        color: "rgba(232, 238, 246, 0.45)",
        width: 1.4,
        glow: 0,
      });
      MA.WriteText(ctx, String(x), p.x, p.y + 22, tickU, {
        size: tickSize,
        color: C.muted,
        weight: "500",
      });
    }
    for (let y = -2; y <= 2; y++) {
      if (y === 0) continue;
      const p = cam.p(0, y);
      MA.strokePoly(ctx, [{ x: p.x - 6, y: p.y }, { x: p.x + 6, y: p.y }], {
        color: "rgba(232, 238, 246, 0.45)",
        width: 1.4,
        glow: 0,
      });
      MA.WriteText(ctx, String(y), p.x - 18, p.y, tickU, {
        size: tickSize,
        color: C.muted,
        align: "right",
        weight: "500",
      });
    }
    [
      { x: -2 * Math.PI, label: "−2π" },
      { x: -Math.PI, label: "−π" },
      { x: Math.PI, label: "π" },
      { x: 2 * Math.PI, label: "2π" },
    ].forEach((m) => {
      const p = cam.p(m.x, 0);
      MA.WriteText(ctx, m.label, p.x, p.y - 20, tickU, {
        size: geom.portrait ? 20 : 16,
        color: "rgba(88, 196, 221, 0.78)",
        weight: "600",
      });
    });
    MA.WriteText(ctx, "x", cam.p(XMAX, 0).x + 16, cam.p(XMAX, 0).y + 4, tickU, {
      size: geom.portrait ? 22 : 18,
      color: C.muted,
      align: "left",
    });
    MA.WriteText(ctx, "y", cam.p(0, YMAX).x + 14, cam.p(0, YMAX).y - 8, tickU, {
      size: geom.portrait ? 22 : 18,
      color: C.muted,
      align: "left",
    });
  }

  function xItalic() {
    return MA.M.t("x", { italic: true });
  }

  function termNode(power) {
    if (power === 1) return xItalic();
    return MA.M.frac(MA.M.sup(xItalic(), String(power)), power + "!");
  }

  function formulaParts(order) {
    const parts = [MA.M.t("sin "), xItalic(), MA.M.t("  ≈  ")];
    for (let k = 0; 2 * k + 1 <= order; k++) {
      const power = 2 * k + 1;
      if (k > 0) parts.push(MA.M.t(k % 2 === 1 ? "  −  " : "  +  "));
      parts.push(termNode(power));
    }
    return parts;
  }

  function splitFormula(order) {
    const row1 = [MA.M.t("sin "), xItalic(), MA.M.t("  ≈  ")];
    const row2 = [];
    for (let k = 0; 2 * k + 1 <= order; k++) {
      const power = 2 * k + 1;
      const sign = k === 0 ? null : MA.M.t(k % 2 === 1 ? "  −  " : "  +  ");
      const term = termNode(power);
      if (power <= 5) {
        if (sign) row1.push(sign);
        row1.push(term);
      } else if (!row2.length) {
        row2.push(MA.M.t(k % 2 === 1 ? "−  " : "+  "));
        row2.push(term);
      } else {
        row2.push(sign);
        row2.push(term);
      }
    }
    if (!row2.length) return [MA.M.row.apply(null, row1)];
    return [MA.M.row.apply(null, row1), MA.M.row.apply(null, row2)];
  }

  function fitFormulaSize(ctx, rows, maxW, startSize) {
    let size = startSize;
    for (let i = 0; i < 12; i++) {
      let widest = 0;
      for (let r = 0; r < rows.length; r++) {
        widest = Math.max(widest, MA.measureMath(ctx, rows[r], size).w);
      }
      if (widest <= maxW) return size;
      size *= 0.92;
    }
    return Math.max(18, size);
  }

  function drawFormulaBlock(ctx, frame, geom, order, u, color) {
    if (order < 1 || u <= 0) return;
    const maxW = frame.width * (geom.portrait ? 0.86 : 0.88);
    const full = MA.M.row.apply(null, formulaParts(order));
    const startSize = geom.portrait ? 36 : 28;
    let rows = [full];
    let size = startSize;
    if (MA.measureMath(ctx, full, startSize).w > maxW) {
      rows = splitFormula(order);
      size = fitFormulaSize(ctx, rows, maxW, geom.portrait ? 32 : 26);
    } else {
      size = fitFormulaSize(ctx, rows, maxW, startSize);
    }

    const panelH = rows.length > 1 ? geom.formulaGap + size * 1.85 : size * 2.15;
    const panelY = geom.formulaY - size * 1.18;
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 18, 0.62)";
    roundRect(ctx, frame.width * 0.06, panelY, frame.width * 0.88, panelH, 12);
    ctx.fill();
    ctx.restore();

    const reveal = MA.clamp(u, 0, 1);
    rows.forEach((row, i) => {
      const rowU = rows.length === 1 ? reveal : MA.clamp((reveal - i * 0.16) / 0.84, 0, 1);
      MA.drawMath(ctx, row, frame.width / 2, geom.formulaY + i * geom.formulaGap, rowU, {
        size,
        color: color || C.gold,
      });
    });
  }

  function drawSineLabel(ctx, geom, u) {
    const p = geom.cam.p(2.35, Math.sin(2.35));
    MA.WriteText(ctx, "sin(x)", p.x + 18, p.y - 22, u, {
      size: geom.portrait ? 26 : 22,
      color: C.cyan,
      align: "left",
      glow: 10,
    });
  }

  function drawTaylorLabel(ctx, geom, order, worldPts, u) {
    if (u <= 0 || !worldPts.length) return;
    let best = worldPts[Math.floor(worldPts.length * 0.62)];
    for (let i = 0; i < worldPts.length; i++) {
      if (worldPts[i].x > 1.2 && worldPts[i].x < 3.4 && Math.abs(worldPts[i].y) < 2.1) {
        best = worldPts[i];
      }
    }
    const p = geom.cam.vp(best);
    MA.WriteText(ctx, "T" + order + "(x)", p.x + 16, p.y + 26, u, {
      size: geom.portrait ? 24 : 20,
      color: C.gold,
      align: "left",
      glow: 10,
    });
  }

  function drawLegend(ctx, frame, geom, order, u) {
    const y = geom.legendY;
    const size = geom.portrait ? 24 : 20;
    MA.WriteText(ctx, "●  sin(x)", frame.width * 0.32, y, u, {
      size,
      color: C.cyan,
      glow: 8,
    });
    const right = order > 0 ? "●  T" + order + "(x)  泰勒逼近" : "●  泰勒逼近";
    MA.WriteText(ctx, right, frame.width * 0.68, y, u, {
      size,
      color: C.gold,
      glow: 8,
    });
  }

  function drawInterval(ctx, geom, radius, u, label) {
    if (u <= 0 || radius <= 0.02) return;
    const cam = geom.cam;
    const r = radius * MA.easeOut(MA.clamp(u, 0, 1));
    const left = cam.p(-r, 0);
    const right = cam.p(r, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(geom.plot.x, geom.plot.y, geom.plot.w, geom.plot.h);
    ctx.clip();
    ctx.fillStyle = "rgba(255, 209, 102, 0.07)";
    ctx.fillRect(left.x, cam.y(YMAX), right.x - left.x, cam.y(YMIN) - cam.y(YMAX));
    MA.strokePoly(ctx, [cam.p(-r, YMIN), cam.p(-r, YMAX)], {
      color: "rgba(255, 209, 102, 0.55)",
      width: 1.6,
      glow: 8,
      dash: [7, 7],
    });
    MA.strokePoly(ctx, [cam.p(r, YMIN), cam.p(r, YMAX)], {
      color: "rgba(255, 209, 102, 0.55)",
      width: 1.6,
      glow: 8,
      dash: [7, 7],
    });
    MA.strokePoly(ctx, [left, right], {
      color: C.gold,
      width: 4.2,
      glow: 14,
    });
    ctx.restore();
    if (label) {
      MA.WriteText(ctx, label, geom.plot.x + geom.plot.w / 2, geom.plot.y + 28, u, {
        size: geom.portrait ? 22 : 18,
        color: C.gold,
        glow: 8,
      });
    }
  }

  function strokeWorld(ctx, cam, worldPts, style) {
    MA.strokePoly(ctx, toScreen(cam, worldPts), style);
  }

  function drawCurvesClipped(ctx, geom, drawFn) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(geom.plot.x, geom.plot.y, geom.plot.w, geom.plot.h);
    ctx.clip();
    drawFn();
    ctx.restore();
  }

  function curveRibbon(screenPts, half) {
    if (!screenPts || screenPts.length < 2) return screenPts || [];
    const up = [];
    const dn = [];
    for (let i = 0; i < screenPts.length; i++) {
      const prev = screenPts[Math.max(0, i - 1)];
      const next = screenPts[Math.min(screenPts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = (-ty / len) * half;
      const ny = (tx / len) * half;
      up.push({ x: screenPts[i].x + nx, y: screenPts[i].y + ny });
      dn.push({ x: screenPts[i].x - nx, y: screenPts[i].y - ny });
    }
    return up.concat(dn.reverse());
  }

  function drawTitle(ctx, frame, geom, text, u, color) {
    MA.WriteText(ctx, text, frame.width / 2, geom.titleY, u, {
      size: geom.portrait ? 38 : 30,
      color: color || C.ink,
      glow: 12,
    });
  }

  function renderIntro(ctx, frame) {
    const geom = filmGeom(frame);
    const u = frame.u;
    drawTitle(ctx, frame, geom, "泰勒级数如何逐步拥抱 sin(x)", MA.clamp(u / 0.22, 0, 1), C.cyan);
    drawPlotChrome(ctx, geom, MA.clamp(u / 0.42, 0, 1));
    const sine = sineCurve();
    drawCurvesClipped(ctx, geom, () => {
      MA.StrokeDraw(ctx, toScreen(geom.cam, sine), MA.clamp((u - 0.28) / 0.58, 0, 1), {
        color: C.cyan,
        width: geom.portrait ? 4.2 : 3.6,
        glow: 16,
      });
    });
    drawSineLabel(ctx, geom, MA.clamp((u - 0.72) / 0.22, 0, 1));
    MA.drawMath(
      ctx,
      MA.M.row(MA.M.t("sin "), xItalic()),
      frame.width / 2,
      geom.formulaY,
      MA.clamp((u - 0.58) / 0.28, 0, 1),
      { size: geom.portrait ? 40 : 34, color: C.cyan }
    );
    drawLegend(ctx, frame, geom, 0, MA.clamp((u - 0.78) / 0.18, 0, 1));
  }

  function renderOrder(ctx, frame, order) {
    const geom = filmGeom(frame);
    const u = frame.u;
    const prev = order === 1 ? 0 : order - 2;
    const from = taylorCurve(prev);
    const to = taylorCurve(order);
    const morphU = MA.clamp((u - 0.08) / 0.72, 0, 1);
    const current = morphCurves(from, to, morphU);
    const sine = sineCurve();
    const r0 = prev < 1 ? 0.18 : convergeRadius(prev);
    const r1 = convergeRadius(order);
    const radius = MA.lerp(r0, r1, MA.easeInOut(morphU));

    drawTitle(
      ctx,
      frame,
      geom,
      order === 1 ? "一阶逼近：原点附近的切线" : "升至 " + order + " 阶：曲线继续贴合",
      1,
      C.ink
    );
    drawPlotChrome(ctx, geom, 1);
    drawInterval(ctx, geom, radius, MA.clamp(u / 0.35, 0, 1), "收敛区间向两侧展开");
    drawCurvesClipped(ctx, geom, () => {
      strokeWorld(ctx, geom.cam, sine, {
        color: C.cyan,
        width: geom.portrait ? 4.0 : 3.4,
        glow: 14,
      });
      strokeWorld(ctx, geom.cam, current, {
        color: C.gold,
        width: geom.portrait ? 4.2 : 3.6,
        glow: 16,
      });
    });
    drawSineLabel(ctx, geom, 1);
    drawTaylorLabel(ctx, geom, order, current, MA.clamp((u - 0.55) / 0.25, 0, 1));

    if (u < 0.22 && prev >= 1) {
      drawFormulaBlock(ctx, frame, geom, prev, 1, C.gold);
    } else {
      const formulaU = prev < 1 ? MA.clamp(u / 0.4, 0, 1) : MA.clamp((u - 0.18) / 0.5, 0, 1);
      drawFormulaBlock(ctx, frame, geom, order, formulaU, C.gold);
    }
    drawLegend(ctx, frame, geom, order, 1);
  }

  function renderFinale(ctx, frame, maxOrder) {
    const geom = filmGeom(frame);
    const u = frame.u;
    const sine = sineCurve();
    const taylor = taylorCurve(maxOrder);
    const fullR = Math.max(convergeRadius(maxOrder), 0.4);
    const expandU = MA.clamp(u / 0.48, 0, 1);
    const indicateU = MA.clamp((u - 0.42) / 0.58, 0, 1);
    const shownR = fullR * MA.easeOut(expandU);

    drawTitle(ctx, frame, geom, "收敛区间展开，多项式拥抱正弦", 1, C.gold);
    drawPlotChrome(ctx, geom, 1);
    drawInterval(
      ctx,
      geom,
      fullR,
      expandU,
      "收敛区间  [−" + MA.formatNum(shownR, 2) + ", " + MA.formatNum(shownR, 2) + "]"
    );
    drawCurvesClipped(ctx, geom, () => {
      strokeWorld(ctx, geom.cam, sine, {
        color: C.cyan,
        width: geom.portrait ? 4.0 : 3.4,
        glow: 14,
      });
      strokeWorld(ctx, geom.cam, taylor, {
        color: C.gold,
        width: geom.portrait ? 4.2 : 3.6,
        glow: 16,
      });
      if (indicateU > 0) {
        const ribbon = curveRibbon(toScreen(geom.cam, overlapCurve(maxOrder, fullR)), geom.portrait ? 7 : 5.5);
        MA.Indicate(ctx, ribbon, indicateU, { color: C.gold, cycles: 2.2, close: true });
      }
    });
    drawSineLabel(ctx, geom, 1);
    drawTaylorLabel(ctx, geom, maxOrder, taylor, 1);
    drawFormulaBlock(ctx, frame, geom, maxOrder, 1, C.gold);
    drawLegend(ctx, frame, geom, maxOrder, 1);
    if (geom.portrait) {
      MA.WriteText(
        ctx,
        "最高阶 n = " + maxOrder + "    金线与青线在区间内几乎重合",
        frame.width / 2,
        geom.noteY,
        MA.clamp((u - 0.35) / 0.3, 0, 1),
        { size: 24, color: C.ink, glow: 8 }
      );
    }
  }

  function captionFor(order) {
    if (order === 1) return "一阶泰勒给出 sin(x) ≈ x：金色直线只在原点附近贴住正弦。";
    if (order === 3) return "补上 − x³/3! 后曲线开始弯曲，贴合范围从原点向两侧打开。";
    if (order === 5) return "加入 + x⁵/5!，波峰波谷更接近正弦，收敛区间继续外扩。";
    if (order === 7) return "− x⁷/7! 修正远端偏差，金色逼近曲线进一步拥抱青色正弦。";
    if (order === 9) return "加上 + x⁹/9!，高阶项把贴合带推向更远的两侧。";
    return "− x¹¹/11! 写入公式，十一阶多项式在更大区间内贴近 sin(x)。";
  }

  function round2(x) {
    return Math.round(x * 100) / 100;
  }

  function allocateDurations(orderCount) {
    const intro = 2.45;
    const finale = 2.85;
    const each = 2.12;
    const raw = intro + finale + each * orderCount;
    const scale = TARGET_DURATION / raw;
    const introR = round2(intro * scale);
    const eachR = round2(each * scale);
    const finaleR = round2(TARGET_DURATION - introR - eachR * orderCount);
    return {
      intro: introR,
      each: eachR,
      finale: finaleR,
    };
  }

  MA.films.taylor = {
    id: "taylor",
    title: "泰勒级数",
    defaultParams: { maxOrder: 11 },
    paramFields: [{ key: "maxOrder", label: "泰勒最高阶数", type: "number", min: 1, max: 11, step: 2 }],
    build(params) {
      const maxOrder = clampOrder(params && params.maxOrder);
      const orders = oddOrders(maxOrder);
      const durs = allocateDurations(orders.length);
      const scenes = [
        {
          id: "axes",
          title: "正弦曲线",
          duration: durs.intro,
          caption: "先画出坐标轴与青色正弦曲线 sin(x)，它是泰勒逼近要拥抱的目标。",
          render: renderIntro,
        },
      ];
      orders.forEach((order) => {
        scenes.push({
          id: "order-" + order,
          title: order === 1 ? "一阶直线" : order + " 阶逼近",
          duration: durs.each,
          caption: captionFor(order),
          render(ctx, frame) {
            renderOrder(ctx, frame, order);
          },
        });
      });
      scenes.push({
        id: "converge",
        title: "收敛贴合",
        duration: durs.finale,
        caption: "收敛区间从原点向两侧展开；最高阶逼近与 sin(x) 几乎重合，最后用金光强调这一贴合。",
        render(ctx, frame) {
          renderFinale(ctx, frame, maxOrder);
        },
      });
      return { scenes };
    },
  };
})(window.MathAnimCore);
