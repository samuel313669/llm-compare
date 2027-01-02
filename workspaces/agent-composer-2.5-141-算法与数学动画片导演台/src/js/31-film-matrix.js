/* 《2D 矩阵线性变换与特征向量》 */
(function (MA) {
  const C = MA.colors;
  const IDENT = { a: 1, b: 0, c: 0, d: 1 };

  function finite(n, fallback) {
    const v = Number(n);
    return isFinite(v) ? v : fallback;
  }

  function matOf(params) {
    const p = params || {};
    return {
      a: finite(p.a, 2),
      b: finite(p.b, 1),
      c: finite(p.c, 1),
      d: finite(p.d, 2),
    };
  }

  function worldR(frame, m) {
    const portrait = !!(frame.layout && frame.layout.portrait);
    const mat = m || IDENT;
    let r = portrait ? 2.85 : 3.2;
    const samples = [
      MA.applyMat(mat, { x: 1, y: 0 }),
      MA.applyMat(mat, { x: 0, y: 1 }),
      MA.applyMat(mat, { x: 1, y: 1 }),
      MA.applyMat(mat, { x: -1, y: 0 }),
      MA.applyMat(mat, { x: 0, y: -1 }),
    ];
    for (let i = 0; i < samples.length; i++) {
      r = Math.max(r, Math.abs(samples[i].x) + 0.9, Math.abs(samples[i].y) + 0.9);
    }
    const eig = MA.eigen2(mat);
    if (eig.real) {
      for (let i = 0; i < eig.vectors.length; i++) {
        const v = eig.vectors[i];
        const reach = 1.9 * Math.max(1, Math.abs(v.lambda || 1));
        r = Math.max(r, Math.abs(v.x) * reach + 0.5, Math.abs(v.y) * reach + 0.5);
      }
    }
    return MA.clamp(r, portrait ? 2.7 : 3.0, portrait ? 5.2 : 5.6);
  }

  function gridSpan(frame) {
    return frame.layout && frame.layout.portrait ? 14 : 16;
  }

  function matrixPlot(frame) {
    if (frame.layout && frame.layout.portrait) {
      return { x: 52, y: 228, w: frame.width - 104, h: 1088 };
    }
    return frame.layout.plot;
  }

  function makeCam(frame, m, rOverride) {
    const r = rOverride != null ? rOverride : worldR(frame, m);
    const pad = frame.layout && frame.layout.portrait ? 0.08 : 0.1;
    return MA.cameraFit(matrixPlot(frame), -r, r, -r, r, pad);
  }

  function basisRange(frame) {
    return frame.layout && frame.layout.portrait ? 2.45 : 2.65;
  }

  function sampleSegment(x0, y0, x1, y1, n) {
    const pts = [];
    const count = Math.max(2, n | 0);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      pts.push({ x: MA.lerp(x0, x1, t), y: MA.lerp(y0, y1, t) });
    }
    return pts;
  }

  function mapPts(m, pts) {
    const out = [];
    for (let i = 0; i < pts.length; i++) out.push(MA.applyMat(m, pts[i]));
    return out;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function withPlotClip(ctx, frame, fn) {
    const plot = matrixPlot(frame);
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x - 4, plot.y - 4, plot.w + 8, plot.h + 8);
    ctx.clip();
    fn();
    ctx.restore();
  }

  function clampLabel(frame, x, y) {
    const top = (frame.layout.titleY || 40) + 36;
    const bot = (frame.layout.subtitleY || frame.height - 80) - 18;
    return {
      x: MA.clamp(x, 36, frame.width - 36),
      y: MA.clamp(y, top, bot),
    };
  }

  function drawWarpedGrid(ctx, cam, m, span, opt) {
    const reveal = opt && opt.reveal != null ? MA.clamp(opt.reveal, 0, 1) : 1;
    if (reveal <= 0) return;
    const samples = (opt && opt.samples) || 64;
    const fade = MA.easeOut(reveal);
    const r = span;
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.82 * fade;
    for (let k = -r; k <= r; k++) {
      const vertical = mapPts(m, sampleSegment(k, -r, k, r, samples));
      const horizontal = mapPts(m, sampleSegment(-r, k, r, k, samples));
      const axis = k === 0;
      const style = axis
        ? { color: "rgba(232, 238, 246, 0.64)", width: 1.9, glow: 7 }
        : {
            color: k % 2 === 0 ? "rgba(88, 196, 221, 0.22)" : "rgba(88, 196, 221, 0.12)",
            width: 1.18,
            glow: 0,
          };
      const vScr = cam.poly(vertical);
      const hScr = cam.poly(horizontal);
      if (axis && reveal < 0.999) {
        MA.StrokeDraw(ctx, vScr, reveal, style);
        MA.StrokeDraw(ctx, hScr, reveal, style);
      } else {
        MA.strokePoly(ctx, vScr, style);
        MA.strokePoly(ctx, hScr, style);
      }
    }
    ctx.restore();
  }

  function drawAxisTicks(ctx, cam, r, u, frame) {
    const appear = MA.clamp(u, 0, 1);
    if (appear <= 0) return;
    const size = frame.layout.portrait ? 20 : 16;
    const lim = Math.floor(r);
    for (let k = -lim; k <= lim; k++) {
      if (k === 0) continue;
      const px = cam.p(k, 0);
      const py = cam.p(0, k);
      MA.strokePoly(ctx, [{ x: px.x, y: px.y - 5 }, { x: px.x, y: px.y + 5 }], {
        color: "rgba(232, 238, 246, 0.45)",
        width: 1.2,
        glow: 0,
      });
      MA.strokePoly(ctx, [{ x: py.x - 5, y: py.y }, { x: py.x + 5, y: py.y }], {
        color: "rgba(232, 238, 246, 0.45)",
        width: 1.2,
        glow: 0,
      });
      if (lim <= 5 || Math.abs(k) % 2 === 0) {
        MA.WriteText(ctx, String(k), px.x, px.y + 16, appear, {
          size,
          color: C.muted,
          weight: "500",
        });
        MA.WriteText(ctx, String(k), py.x - 16, py.y, appear, {
          size,
          color: C.muted,
          weight: "500",
          align: "right",
        });
      }
    }
    const xEnd = cam.p(r * 0.92, 0);
    const yEnd = cam.p(0, r * 0.92);
    MA.WriteText(ctx, "x", xEnd.x + 16, xEnd.y - 14, appear, { size: size + 4, color: C.ink });
    MA.WriteText(ctx, "y", yEnd.x + 14, yEnd.y - 8, appear, { size: size + 4, color: C.ink });
  }

  function tipLabelPos(cam, worldTip, dist) {
    const o = cam.p(0, 0);
    const p = cam.vp(worldTip);
    const d = MA.sub(p, o);
    const L = Math.hypot(d.x, d.y);
    if (L < 8) return { x: p.x + 18, y: p.y - 18 };
    return { x: p.x + (d.x / L) * dist, y: p.y + (d.y / L) * dist };
  }

  function drawBasis(ctx, cam, m, u, frame, opt) {
    const appear = MA.clamp(u, 0, 1);
    if (appear <= 0) return;
    const iHat = MA.applyMat(m, { x: 1, y: 0 });
    const jHat = MA.applyMat(m, { x: 0, y: 1 });
    const o = cam.p(0, 0);
    const iScr = cam.vp(iHat);
    const jScr = cam.vp(jHat);
    const width = frame.layout.portrait ? 5.2 : 4.4;
    const head = frame.layout.portrait ? 22 : 18;
    if (MA.dist(o, iScr) > 2) {
      MA.drawArrow(ctx, o, iScr, appear, { color: C.cyan, width, head });
    }
    if (MA.dist(o, jScr) > 2) {
      MA.drawArrow(ctx, o, jScr, appear, { color: C.coral, width, head });
    }
    MA.withGlow(ctx, C.ink, 10, () => {
      ctx.beginPath();
      ctx.arc(o.x, o.y, 4.2, 0, MA.TAU);
      ctx.fill();
    });
    if (opt && opt.labels !== false && appear > 0.35) {
      const lu = MA.clamp((appear - 0.35) / 0.65, 0, 1);
      const size = frame.layout.portrait ? 34 : 30;
      const ip0 = tipLabelPos(cam, iHat, 26);
      const jp0 = tipLabelPos(cam, jHat, 26);
      const ip = clampLabel(frame, ip0.x, ip0.y);
      const jp = clampLabel(frame, jp0.x, jp0.y);
      MA.WriteText(ctx, "î", ip.x, ip.y, lu, { size, color: C.cyan, glow: 12 });
      MA.WriteText(ctx, "ĵ", jp.x, jp.y, lu, { size, color: C.coral, glow: 12 });
    }
  }

  function paraWorld(m) {
    const iHat = MA.applyMat(m, { x: 1, y: 0 });
    const jHat = MA.applyMat(m, { x: 0, y: 1 });
    return [
      { x: 0, y: 0 },
      iHat,
      { x: iHat.x + jHat.x, y: iHat.y + jHat.y },
      jHat,
    ];
  }

  function drawUnitGhost(ctx, cam, u) {
    const pts = cam.poly([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.45 * MA.clamp(u, 0, 1);
    MA.strokePoly(ctx, pts, {
      color: "rgba(139, 156, 179, 0.9)",
      width: 1.6,
      glow: 0,
      close: true,
      dash: [7, 6],
    });
    ctx.restore();
  }

  function drawParallelogram(ctx, cam, m, u, frame) {
    const appear = MA.clamp(u, 0, 1);
    if (appear <= 0) return [];
    const pts = cam.poly(paraWorld(m));
    const det = MA.det2(m);
    const fill = det < 0 ? C.coral : C.gold;
    MA.fillPoly(ctx, pts, fill, 0.08 + 0.2 * MA.easeOut(appear));
    MA.strokePoly(ctx, pts, {
      color: fill,
      width: frame.layout.portrait ? 3.2 : 2.8,
      glow: 14,
      close: true,
    });
    return pts;
  }

  function panelBox(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 18, 0.78)";
    ctx.strokeStyle = "rgba(88, 196, 221, 0.30)";
    ctx.lineWidth = 1.3;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawMatrixGlyph(ctx, m, cx, cy, u, frame, title) {
    const appear = MA.clamp(u, 0, 1);
    if (appear <= 0) return;
    const portrait = frame.layout.portrait;
    const size = portrait ? 28 : 26;
    const boxW = portrait ? 268 : 250;
    const boxH = portrait ? 150 : 150;
    const x = cx - boxW / 2;
    const y = cy - boxH / 2;
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * MA.easeOut(appear);
    panelBox(ctx, x, y, boxW, boxH);
    ctx.restore();
    MA.WriteText(ctx, title || "矩阵", cx, y + 22, appear, {
      size: portrait ? 20 : 18,
      color: C.muted,
      weight: "600",
    });
    const nums = [
      [MA.formatNum(m.a), MA.formatNum(m.b)],
      [MA.formatNum(m.c), MA.formatNum(m.d)],
    ];
    const colX = [cx - 36, cx + 36];
    const rowY = [cy + 4, cy + 42];
    ctx.save();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = C.cyan;
    ctx.shadowBlur = 8;
    const left = cx - 78;
    const right = cx + 78;
    const top = cy - 20;
    const bot = cy + 58;
    ctx.beginPath();
    ctx.moveTo(left + 12, top);
    ctx.lineTo(left, top);
    ctx.lineTo(left, bot);
    ctx.lineTo(left + 12, bot);
    ctx.moveTo(right - 12, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, bot);
    ctx.lineTo(right - 12, bot);
    ctx.stroke();
    ctx.restore();
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        MA.WriteText(ctx, nums[r][c], colX[c], rowY[r], appear, {
          size,
          color: C.ink,
          glow: 8,
        });
      }
    }
  }

  function hudLayout(frame, cam) {
    const portrait = frame.layout.portrait;
    const plot = matrixPlot(frame);
    if (portrait) {
      const below = plot.y + plot.h;
      return {
        matrixX: frame.width / 2,
        matrixY: below + 86,
        noteX: frame.width / 2,
        noteY: below + 188,
        titleY: frame.layout.titleY + 26,
      };
    }
    const right = plot.x + plot.w;
    const cx = frame.width - right > 280 ? (right + frame.width) / 2 : frame.width * 0.84;
    return {
      matrixX: cx,
      matrixY: plot.y + 108,
      noteX: cx,
      noteY: plot.y + 292,
      titleY: frame.layout.titleY + 22,
    };
  }

  function drawHeading(ctx, frame, text, u, color) {
    const hud = hudLayout(frame, makeCam(frame, IDENT));
    MA.WriteText(ctx, text, frame.width / 2, hud.titleY, MA.clamp(u / 0.22, 0, 1), {
      size: frame.layout.portrait ? 40 : 34,
      color: color || C.cyan,
      glow: 12,
    });
  }

  function stretchPhrase(lam) {
    if (!isFinite(lam)) return "伸缩倍数未知";
    if (Math.abs(lam) < 1e-8) return "压缩到原点（伸缩 0 倍）";
    if (lam < 0) return "反向伸缩 " + MA.formatNum(Math.abs(lam)) + " 倍";
    return "伸缩 " + MA.formatNum(lam) + " 倍";
  }

  function canonVec(v) {
    let x = v.x;
    let y = v.y;
    if (x < -1e-12 || (Math.abs(x) <= 1e-12 && y < 0)) {
      x = -x;
      y = -y;
    }
    return { x, y, lambda: v.lambda };
  }

  function prettyDir(v) {
    const c = canonVec(v);
    const m = Math.max(Math.abs(c.x), Math.abs(c.y)) || 1;
    return "(" + MA.formatNum(c.x / m) + ", " + MA.formatNum(c.y / m) + ")";
  }

  function isScalarMatrix(m) {
    return Math.abs(m.b) < 1e-8 && Math.abs(m.c) < 1e-8 && Math.abs(m.a - m.d) < 1e-8;
  }

  function eigenLineWorld(v, span) {
    const n = MA.norm(v);
    const L = span * 1.55;
    return [
      { x: -n.x * L, y: -n.y * L },
      { x: n.x * L, y: n.y * L },
    ];
  }

  function drawEigenDirection(ctx, cam, vec, u, frame) {
    const appear = MA.clamp(u, 0, 1);
    if (appear <= 0) return;
    const span = gridSpan(frame);
    const line = cam.poly(eigenLineWorld(vec, span));
    const pulse = MA.pulse(appear, 2);
    MA.strokePoly(ctx, line, {
      color: C.gold,
      width: 2.2 + 1.4 * pulse,
      glow: 12 + 14 * pulse,
    });
    const reach = 1.85;
    const tip = { x: vec.x * reach, y: vec.y * reach };
    const o = cam.p(0, 0);
    MA.drawArrow(ctx, o, cam.vp(tip), appear, {
      color: C.gold,
      width: frame.layout.portrait ? 3.8 : 3.3,
      head: 16,
    });
    const stretched = { x: vec.x * reach * vec.lambda, y: vec.y * reach * vec.lambda };
    if (Math.abs(vec.lambda - 1) > 0.04 && Math.abs(vec.lambda) > 1e-6 && appear > 0.45) {
      MA.drawArrow(ctx, o, cam.vp(stretched), MA.clamp((appear - 0.45) / 0.55, 0, 1), {
        color: C.gold,
        width: frame.layout.portrait ? 3.2 : 2.8,
        head: 15,
      });
    }
  }

  function sceneBasis(ctx, f) {
    const range = basisRange(f);
    const cam = makeCam(f, IDENT, range);
    const span = gridSpan(f);
    const hud = hudLayout(f, cam);
    drawHeading(ctx, f, "笛卡尔网格与基向量", f.u, C.cyan);
    withPlotClip(ctx, f, () => {
      drawWarpedGrid(ctx, cam, IDENT, span, { reveal: MA.clamp(f.u / 0.32, 0, 1), samples: 64 });
      drawAxisTicks(ctx, cam, range, MA.clamp((f.u - 0.12) / 0.24, 0, 1), f);
      drawUnitGhost(ctx, cam, MA.clamp((f.u - 0.28) / 0.28, 0, 1));
      drawBasis(ctx, cam, IDENT, MA.clamp((f.u - 0.16) / 0.38, 0, 1), f, { labels: true });
    });
    drawMatrixGlyph(ctx, IDENT, hud.matrixX, hud.matrixY, MA.clamp((f.u - 0.2) / 0.4, 0, 1), f, "单位矩阵 I");
    MA.WriteText(
      ctx,
      "î 沿 x 轴，ĵ 沿 y 轴，二者张成单位正方形",
      hud.noteX,
      hud.noteY,
      MA.clamp((f.u - 0.55) / 0.3, 0, 1),
      { size: f.layout.portrait ? 26 : 20, color: C.muted }
    );
  }

  function sceneWarp(ctx, f) {
    const M = matOf(f.params);
    const cam = makeCam(f, M);
    const span = gridSpan(f);
    const hud = hudLayout(f, cam);
    const morph = MA.easeInOut(MA.clamp((f.u - 0.08) / 0.84, 0, 1));
    const Mu = MA.matLerpI(M, morph);
    drawHeading(ctx, f, "空间随矩阵平滑扭曲", f.u, C.gold);
    withPlotClip(ctx, f, () => {
      drawWarpedGrid(ctx, cam, Mu, span, { reveal: 1, samples: 72 });
      drawBasis(ctx, cam, Mu, 1, f, { labels: true });
    });
    drawMatrixGlyph(ctx, Mu, hud.matrixX, hud.matrixY, 1, f, "实时矩阵 M(u)");
    const col =
      "î → (" +
      MA.formatNum(Mu.a) +
      ", " +
      MA.formatNum(Mu.c) +
      ")    ĵ → (" +
      MA.formatNum(Mu.b) +
      ", " +
      MA.formatNum(Mu.d) +
      ")";
    MA.WriteText(ctx, col, hud.noteX, hud.noteY, MA.clamp((f.u - 0.12) / 0.25, 0, 1), {
      size: f.layout.portrait ? 24 : 20,
      color: C.ink,
    });
    MA.WriteText(
      ctx,
      "M(u) = (1 − u) I + u M，网格每个采样点都经线性变换",
      hud.noteX,
      hud.noteY + (f.layout.portrait ? 34 : 28),
      MA.clamp((f.u - 0.2) / 0.25, 0, 1),
      { size: f.layout.portrait ? 22 : 18, color: C.muted }
    );
  }

  function sceneDet(ctx, f) {
    const M = matOf(f.params);
    const cam = makeCam(f, M);
    const span = gridSpan(f);
    const hud = hudLayout(f, cam);
    const det = MA.det2(M);
    drawHeading(ctx, f, "行列式即面积缩放", f.u, C.emerald);
    withPlotClip(ctx, f, () => {
      drawWarpedGrid(ctx, cam, M, span, { reveal: 1, samples: 64 });
      drawUnitGhost(ctx, cam, 1);
      const para = drawParallelogram(ctx, cam, M, MA.clamp(f.u / 0.38, 0, 1), f);
      drawBasis(ctx, cam, M, 1, f, { labels: true });
      if (para.length && f.u > 0.42) {
        MA.Indicate(ctx, para, (f.u - 0.42) / 0.58, { color: det < 0 ? C.coral : C.gold, cycles: 2 });
      }
    });
    drawMatrixGlyph(ctx, M, hud.matrixX, hud.matrixY, 1, f, "变换矩阵 A");
    const detLine =
      "det(A) = " +
      MA.formatNum(M.a) +
      "·" +
      MA.formatNum(M.d) +
      " − " +
      MA.formatNum(M.b) +
      "·" +
      MA.formatNum(M.c) +
      " = " +
      MA.formatNum(det);
    MA.WriteText(ctx, detLine, hud.noteX, hud.noteY, MA.clamp((f.u - 0.18) / 0.28, 0, 1), {
      size: f.layout.portrait ? 26 : 22,
      color: C.gold,
      glow: 10,
    });
    const areaLine =
      det < 0
        ? "面积变为原来的 " + MA.formatNum(Math.abs(det)) + " 倍，且定向翻转"
        : Math.abs(det) < 1e-8
          ? "det(A) = 0，平面被压到一条直线或一点"
          : "单位正方形面积由 1 变为 |det(A)| = " + MA.formatNum(Math.abs(det));
    MA.WriteText(ctx, areaLine, hud.noteX, hud.noteY + (f.layout.portrait ? 36 : 30), MA.clamp((f.u - 0.32) / 0.28, 0, 1), {
      size: f.layout.portrait ? 24 : 20,
      color: det < 0 ? C.coral : C.ink,
    });
  }

  function sceneEigen(ctx, f) {
    const M = matOf(f.params);
    const cam = makeCam(f, M);
    const span = gridSpan(f);
    const hud = hudLayout(f, cam);
    const eig = MA.eigen2(M);
    const det = MA.det2(M);
    drawHeading(ctx, f, eig.real ? "不转向的特征方向" : "旋转使方向普遍偏转", f.u, C.gold);
    withPlotClip(ctx, f, () => {
      drawWarpedGrid(ctx, cam, M, span, { reveal: 1, samples: 64 });
      const spin = eig.real ? 1 : MA.easeInOut(MA.clamp((f.u - 0.12) / 0.62, 0, 1));
      const shown = eig.real ? M : MA.matLerpI(M, spin);
      const para = drawParallelogram(ctx, cam, shown, 0.85, f);
      if (eig.real) {
        drawBasis(ctx, cam, M, 1, f, { labels: false });
        if (isScalarMatrix(M)) {
          drawEigenDirection(ctx, cam, { x: 1, y: 0, lambda: M.a }, MA.clamp(f.u / 0.45, 0, 1), f);
          drawEigenDirection(ctx, cam, { x: 0, y: 1, lambda: M.a }, MA.clamp((f.u - 0.08) / 0.45, 0, 1), f);
        } else {
          eig.vectors.forEach((v, i) => {
            drawEigenDirection(ctx, cam, canonVec(v), MA.clamp((f.u - 0.06 * i) / 0.5, 0, 1), f);
          });
        }
      } else {
        ctx.save();
        ctx.globalAlpha = 0.38;
        drawBasis(ctx, cam, IDENT, 1, f, { labels: false });
        ctx.restore();
        drawBasis(ctx, cam, shown, 1, f, { labels: true });
      }
      if (para.length && eig.real && f.u > 0.55) {
        MA.Indicate(ctx, para, (f.u - 0.55) / 0.45, { color: C.gold, cycles: 1.6 });
      }
    });
    drawMatrixGlyph(ctx, M, hud.matrixX, hud.matrixY, 1, f, "变换矩阵 A");

    const noteSize = f.layout.portrait ? 24 : 20;
    const y0 = hud.noteY;
    const dy = f.layout.portrait ? 32 : 26;
    if (!eig.real) {
      MA.WriteText(ctx, "判别式 Δ = " + MA.formatNum(eig.disc) + " < 0", hud.noteX, y0, MA.clamp(f.u / 0.25, 0, 1), {
        size: noteSize + 2,
        color: C.coral,
        glow: 10,
      });
      MA.WriteText(ctx, "没有实特征向量：变换含旋转或螺旋，方向普遍偏转", hud.noteX, y0 + dy, MA.clamp((f.u - 0.12) / 0.28, 0, 1), {
        size: noteSize,
        color: C.ink,
      });
      MA.WriteText(
        ctx,
        "仍保留平行四边形，det(A) = " + MA.formatNum(det) + " 表示面积缩放",
        hud.noteX,
        y0 + dy * 2,
        MA.clamp((f.u - 0.24) / 0.28, 0, 1),
        { size: noteSize, color: C.muted }
      );
    } else if (isScalarMatrix(M)) {
      MA.WriteText(ctx, "A 是数量矩阵，任意方向都不偏转", hud.noteX, y0, MA.clamp(f.u / 0.25, 0, 1), {
        size: noteSize + 2,
        color: C.gold,
        glow: 10,
      });
      MA.WriteText(ctx, "特征值 λ = " + MA.formatNum(M.a) + "，" + stretchPhrase(M.a), hud.noteX, y0 + dy, MA.clamp((f.u - 0.16) / 0.28, 0, 1), {
        size: noteSize,
        color: C.ink,
      });
    } else {
      MA.WriteText(ctx, "金色方向在 A 作用下不旋转，只被特征值伸缩", hud.noteX, y0, MA.clamp(f.u / 0.22, 0, 1), {
        size: noteSize,
        color: C.gold,
        glow: 8,
      });
      eig.vectors.forEach((v, i) => {
        const mark = i === 0 ? "₁" : "₂";
        const label = "λ" + mark + " = " + MA.formatNum(v.lambda) + "  " + prettyDir(v) + "  " + stretchPhrase(v.lambda);
        MA.WriteText(ctx, label, hud.noteX, y0 + dy * (i + 1), MA.clamp((f.u - 0.18 - 0.1 * i) / 0.28, 0, 1), {
          size: noteSize,
          color: C.ink,
        });
      });
      if (eig.vectors.length === 1) {
        MA.WriteText(ctx, "重特征值，图中标出一条特征方向", hud.noteX, y0 + dy * 2, MA.clamp((f.u - 0.36) / 0.28, 0, 1), {
          size: noteSize,
          color: C.muted,
        });
      }
      const formula = MA.M.row(
        "A",
        MA.M.t("v", { italic: true }),
        " = ",
        MA.M.t("λ", { italic: true }),
        MA.M.t("v", { italic: true })
      );
      MA.drawMath(ctx, formula, hud.noteX, y0 + dy * (eig.vectors.length + 1) + 10, MA.clamp((f.u - 0.4) / 0.3, 0, 1), {
        size: f.layout.portrait ? 32 : 28,
        color: C.gold,
      });
    }
  }

  MA.films.matrix = {
    id: "matrix",
    title: "矩阵变换",
    defaultParams: { a: 2, b: 1, c: 1, d: 2 },
    paramFields: [
      { key: "matrix", label: "矩阵 [a b; c d]", type: "matrix" },
      { key: "a", label: "a", type: "number", min: -3, max: 3, step: 0.1 },
      { key: "b", label: "b", type: "number", min: -3, max: 3, step: 0.1 },
      { key: "c", label: "c", type: "number", min: -3, max: 3, step: 0.1 },
      { key: "d", label: "d", type: "number", min: -3, max: 3, step: 0.1 },
    ],
    build() {
      return {
        scenes: [
          {
            id: "basis",
            title: "坐标与基向量",
            duration: 4.8,
            caption: "笛卡尔平面铺开：青色基向量 î 与珊瑚色基向量 ĵ 张成单位正方形。",
            render: sceneBasis,
          },
          {
            id: "warp",
            title: "网格线性变换",
            duration: 6.2,
            caption: "整张网格随 M(u)=(1−u)I+uM 平滑扭曲，每个采样点都经矩阵作用。",
            render: sceneWarp,
          },
          {
            id: "det",
            title: "面积与行列式",
            duration: 4.5,
            caption: "变换后的基向量张成平行四边形，面积缩放因子正是 det(A)。",
            render: sceneDet,
          },
          {
            id: "eigen",
            title: "特征向量",
            duration: 4.5,
            caption: "有实特征值时，金色方向只被伸缩而不偏转；若判别式为负，平面发生旋转，没有实特征向量。",
            render: sceneEigen,
          },
        ],
      };
    },
  };
})(window.MathAnimCore);
