/* 《勾股定理的动态剪切证明》 · deterministic 4-scene film */
(function (MA) {
  const C = MA.colors;

  function span(u, t0, t1) {
    return MA.clamp((u - t0) / Math.max(1e-6, t1 - t0), 0, 1);
  }

  function closed(pts) {
    return pts.concat([pts[0]]);
  }

  function readAB(params) {
    const a = MA.clamp(Number(params && params.a) || 3, 1.2, 12);
    const b = MA.clamp(Number(params && params.b) || 4, 1.2, 12);
    return { a, b, c: Math.hypot(a, b) };
  }

  function geom(params) {
    const { a, b, c } = readAB(params);
    const A = MA.v(0, b);
    const B = MA.v(a, 0);
    const O = MA.v(0, 0);
    const perp = MA.v(b, a);
    const nHat = MA.mul(perp, 1 / c);
    const D = MA.add(B, perp);
    const E = MA.add(A, perp);
    const hA = (a * a) / c;
    const nA = MA.mul(nHat, hA);
    const sqA = [O, B, MA.v(a, -a), MA.v(0, -a)];
    const sqB = [O, A, MA.v(-b, b), MA.v(-b, 0)];
    const sqC = [A, B, D, E];
    const shearA = MA.v(-b, 0);
    const shearB = MA.v(0, a);
    const paraA = [O, B, MA.add(sqA[2], shearA), MA.add(sqA[3], shearA)];
    const paraB = [O, A, MA.add(sqB[2], shearB), MA.add(sqB[3], shearB)];
    const stripA = [B, A, MA.add(A, nA), MA.add(B, nA)];
    const stripB = [MA.add(A, nA), MA.add(B, nA), D, E];
    return {
      a, b, c, A, B, O, D, E, perp, nHat, hA, nA,
      sqA, sqB, sqC, shearA, shearB, paraA, paraB, stripA, stripB,
    };
  }

  function allWorldPoints(g) {
    return []
      .concat(g.sqA, g.sqB, g.sqC, g.paraA, g.paraB, g.stripA, g.stripB)
      .concat([
        MA.v(-g.b - 0.95, g.b * 0.5),
        MA.v(g.a + 0.95, -g.a * 0.5),
        MA.v(g.a / 3, g.b / 3),
        MA.v(-g.b * 0.5, -g.a - 0.7),
        MA.v(g.a + g.b + 0.35, g.a + g.b + 0.35),
      ]);
  }

  function makeCam(frame, g) {
    const box = MA.boundsOf(allWorldPoints(g));
    return MA.cameraFit(frame.layout.plot, box.minX, box.maxX, box.minY, box.maxY, frame.layout.portrait ? 0.18 : 0.14);
  }

  function sizes(frame) {
    const p = frame.layout.portrait;
    return {
      title: p ? 40 : 32,
      side: p ? 38 : 30,
      area: p ? 40 : 32,
      small: p ? 28 : 22,
      formula: p ? 56 : 48,
      stroke: p ? 3.6 : 3.1,
    };
  }

  function drawTitle(ctx, frame, u) {
    MA.WriteText(ctx, "勾股定理的动态剪切证明", frame.width / 2, frame.layout.titleY + (frame.layout.portrait ? 36 : 28), u, {
      size: sizes(frame).title,
      color: C.ink,
      glow: 10,
    });
  }

  function drawDot(ctx, p, color, r) {
    MA.withGlow(ctx, color, 12, () => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r || 4.2, 0, MA.TAU);
      ctx.fill();
    });
  }

  function fillStroke(ctx, cam, pts, fill, stroke, alpha, width) {
    const scr = cam.poly(pts);
    MA.fillPoly(ctx, scr, fill, alpha);
    MA.strokePoly(ctx, scr, { color: stroke, width: width || 3, glow: 14, close: true });
  }

  function strokeClosed(ctx, cam, pts, u, style) {
    MA.StrokeDraw(ctx, cam.poly(closed(pts)), u, style);
  }

  function labelWorld(ctx, cam, p, text, u, style) {
    const q = cam.vp(p);
    MA.WriteText(ctx, text, q.x, q.y, u, style);
  }

  function mathWorld(ctx, cam, p, node, u, style) {
    const q = cam.vp(p);
    MA.drawMath(ctx, node, q.x, q.y, u, style);
  }

  function mid(p, q) {
    return MA.lerpV(p, q, 0.5);
  }

  function shearPoly(base, shearVec, t) {
    return [base[0], base[1], MA.add(base[2], MA.mul(shearVec, t)), MA.add(base[3], MA.mul(shearVec, t))];
  }

  function rightAngle(g, s) {
    const k = s || 0.32;
    return [MA.v(k, 0), MA.v(k, k), MA.v(0, k)];
  }

  function drawTriangle(ctx, cam, g, uLegs, uHyp, style) {
    const w = style.width;
    MA.StrokeDraw(ctx, cam.poly([g.O, g.B]), uLegs, { color: C.cyan, width: w, glow: 14 });
    MA.StrokeDraw(ctx, cam.poly([g.O, g.A]), uLegs, { color: C.cyan, width: w, glow: 14 });
    MA.StrokeDraw(ctx, cam.poly([g.A, g.B]), uHyp, { color: C.gold, width: w + 0.3, glow: 16 });
    if (uLegs > 0.85) {
      MA.strokePoly(ctx, cam.poly(rightAngle(g)), { color: C.ink, width: 2, glow: 8 });
    }
    if (uHyp > 0.92) {
      drawDot(ctx, cam.vp(g.O), C.ink, 4);
      drawDot(ctx, cam.vp(g.A), C.ink, 4);
      drawDot(ctx, cam.vp(g.B), C.ink, 4);
    }
  }

  function sideLabels(ctx, cam, g, frame, u) {
    const sz = sizes(frame);
    const gap = frame.layout.portrait ? 26 : 18;
    const aEdge = cam.vp(MA.v(g.a, -g.a * 0.5));
    const bEdge = cam.vp(MA.v(-g.b, g.b * 0.5));
    const cPos = cam.vp(MA.v(g.a / 3, g.b / 3));
    MA.WriteText(ctx, "a = " + MA.formatNum(g.a), aEdge.x + gap, aEdge.y, u, {
      size: sz.side,
      color: C.coral,
      glow: 8,
      align: "left",
    });
    MA.WriteText(ctx, "b = " + MA.formatNum(g.b), bEdge.x - gap, bEdge.y, u, {
      size: sz.side,
      color: C.emerald,
      glow: 8,
      align: "right",
    });
    MA.WriteText(ctx, "c = " + MA.formatNum(g.c), cPos.x, cPos.y, u, {
      size: sz.side,
      color: C.gold,
      glow: 8,
    });
  }

  function areaLabel(ctx, cam, pts, node, u, color, frame) {
    mathWorld(ctx, cam, MA.centroid(pts), node, u, { size: sizes(frame).area, color: color });
  }

  function drawStaticSquares(ctx, cam, g, frame, opt) {
    const sz = sizes(frame);
    const o = opt || {};
    if (o.a !== false) fillStroke(ctx, cam, g.sqA, C.coral, C.coral, o.alphaA == null ? 0.16 : o.alphaA, sz.stroke);
    if (o.b !== false) fillStroke(ctx, cam, g.sqB, C.emerald, C.emerald, o.alphaB == null ? 0.16 : o.alphaB, sz.stroke);
    if (o.c !== false) fillStroke(ctx, cam, g.sqC, C.gold, C.gold, o.alphaC == null ? 0.1 : o.alphaC, sz.stroke);
  }

  function drawGhost(ctx, cam, pts, color) {
    MA.strokePoly(ctx, cam.poly(pts), { color: color, width: 1.6, glow: 4, close: true, dash: [8, 8] });
  }

  function drawFixedSide(ctx, cam, p, q, color) {
    MA.strokePoly(ctx, cam.poly([p, q]), { color: color, width: 5.2, glow: 18 });
    drawDot(ctx, cam.vp(p), C.ink, 4.4);
    drawDot(ctx, cam.vp(q), C.ink, 4.4);
  }

  function drawSlideArrow(ctx, cam, from, to, u, color) {
    MA.drawArrow(ctx, cam.vp(from), cam.vp(to), u, { color: color, width: 2.6, head: 12 });
  }

  function renderConstruct(ctx, frame) {
    const g = geom(frame.params);
    const cam = makeCam(frame, g);
    const u = frame.u;
    const sz = sizes(frame);
    drawTitle(ctx, frame, span(u, 0.0, 0.18));

    const uLegs = span(u, 0.04, 0.28);
    const uHyp = span(u, 0.2, 0.4);
    drawTriangle(ctx, cam, g, uLegs, uHyp, sz);

    const uA = span(u, 0.34, 0.58);
    const uB = span(u, 0.42, 0.66);
    const uC = span(u, 0.5, 0.76);
    if (uA > 0) {
      if (uA >= 1) MA.fillPoly(ctx, cam.poly(g.sqA), C.coral, 0.16);
      strokeClosed(ctx, cam, g.sqA, uA, { color: C.coral, width: sz.stroke, glow: 16 });
    }
    if (uB > 0) {
      if (uB >= 1) MA.fillPoly(ctx, cam.poly(g.sqB), C.emerald, 0.16);
      strokeClosed(ctx, cam, g.sqB, uB, { color: C.emerald, width: sz.stroke, glow: 16 });
    }
    if (uC > 0) {
      if (uC >= 1) MA.fillPoly(ctx, cam.poly(g.sqC), C.gold, 0.1);
      strokeClosed(ctx, cam, g.sqC, uC, { color: C.gold, width: sz.stroke, glow: 16 });
    }

    sideLabels(ctx, cam, g, frame, span(u, 0.62, 0.82));
    areaLabel(ctx, cam, g.sqA, MA.M.sup(MA.M.t("a", { italic: true, color: C.coral }), "2"), span(u, 0.74, 0.92), C.coral, frame);
    areaLabel(ctx, cam, g.sqB, MA.M.sup(MA.M.t("b", { italic: true, color: C.emerald }), "2"), span(u, 0.78, 0.94), C.emerald, frame);
    areaLabel(ctx, cam, g.sqC, MA.M.sup(MA.M.t("c", { italic: true, color: C.gold }), "2"), span(u, 0.82, 0.98), C.gold, frame);
  }

  function drawAux(ctx, cam, g, frame, u) {
    const sz = sizes(frame);
    const splitU = span(u, 0.04, 0.32);
    const guideAU = span(u, 0.22, 0.52);
    const guideBU = span(u, 0.34, 0.64);
    const ghostU = span(u, 0.5, 0.78);
    const labU = span(u, 0.7, 0.92);

    const P = MA.add(g.A, g.nA);
    const Q = MA.add(g.B, g.nA);
    MA.StrokeDraw(ctx, cam.poly([P, Q]), splitU, { color: C.gold, width: 2.4, glow: 12, dash: [10, 8] });

    const aFrom0 = g.sqA[3];
    const aFrom1 = g.sqA[2];
    const aTo0 = g.paraA[3];
    const aTo1 = g.paraA[2];
    MA.StrokeDraw(ctx, cam.poly([aFrom0, aTo0]), guideAU, { color: C.coral, width: 2.2, glow: 10, dash: [7, 7] });
    MA.StrokeDraw(ctx, cam.poly([aFrom1, aTo1]), guideAU, { color: C.coral, width: 2.2, glow: 10, dash: [7, 7] });
    drawSlideArrow(ctx, cam, mid(aFrom0, aFrom1), mid(aTo0, aTo1), guideAU, C.coral);

    const bFrom0 = g.sqB[3];
    const bFrom1 = g.sqB[2];
    const bTo0 = g.paraB[3];
    const bTo1 = g.paraB[2];
    MA.StrokeDraw(ctx, cam.poly([bFrom0, bTo0]), guideBU, { color: C.emerald, width: 2.2, glow: 10, dash: [7, 7] });
    MA.StrokeDraw(ctx, cam.poly([bFrom1, bTo1]), guideBU, { color: C.emerald, width: 2.2, glow: 10, dash: [7, 7] });
    drawSlideArrow(ctx, cam, mid(bFrom0, bFrom1), mid(bTo0, bTo1), guideBU, C.emerald);

    if (ghostU > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * ghostU;
      strokeClosed(ctx, cam, g.paraA, ghostU, { color: C.coral, width: 2, glow: 8, dash: [8, 7] });
      strokeClosed(ctx, cam, g.paraB, ghostU, { color: C.emerald, width: 2, glow: 8, dash: [8, 7] });
      ctx.restore();
    }

    if (labU > 0) {
      const midStripA = MA.centroid(g.stripA);
      const midStripB = MA.centroid(g.stripB);
      labelWorld(ctx, cam, midStripA, "高 a²/c", labU, { size: sz.small, color: C.coral, glow: 6 });
      labelWorld(ctx, cam, midStripB, "高 b²/c", labU, { size: sz.small, color: C.emerald, glow: 6 });
      labelWorld(ctx, cam, MA.v(-g.b * 0.5, -g.a - 0.55), "对边平行滑动", labU, {
        size: sz.small,
        color: C.muted,
      });
    }
  }

  function renderAux(ctx, frame) {
    const g = geom(frame.params);
    const cam = makeCam(frame, g);
    const sz = sizes(frame);
    drawTitle(ctx, frame, 1);
    drawStaticSquares(ctx, cam, g, frame, { alphaC: 0.08 });
    drawTriangle(ctx, cam, g, 1, 1, sz);
    sideLabels(ctx, cam, g, frame, 1);
    areaLabel(ctx, cam, g.sqA, MA.M.sup(MA.M.t("a", { italic: true, color: C.coral }), "2"), 1, C.coral, frame);
    areaLabel(ctx, cam, g.sqB, MA.M.sup(MA.M.t("b", { italic: true, color: C.emerald }), "2"), 1, C.emerald, frame);
    areaLabel(ctx, cam, g.sqC, MA.M.sup(MA.M.t("c", { italic: true, color: C.gold }), "2"), 1, C.gold, frame);
    drawAux(ctx, cam, g, frame, frame.u);
  }

  function pieceState(g, u) {
    const shearT = MA.easeInOut(span(u, 0.06, 0.46));
    const flyT = span(u, 0.52, 0.9);
    const shearedA = shearPoly(g.sqA, g.shearA, shearT);
    const shearedB = shearPoly(g.sqB, g.shearB, shearT);
    let ptsA = shearedA;
    let ptsB = shearedB;
    if (flyT > 0) {
      ptsA = MA.morphRigid(g.paraA, g.stripA, flyT);
      ptsB = MA.morphRigid(g.paraB, g.stripB, flyT);
    }
    return { shearT, flyT, ptsA, ptsB, shearedA, shearedB };
  }

  function renderShear(ctx, frame) {
    const g = geom(frame.params);
    const cam = makeCam(frame, g);
    const u = frame.u;
    const sz = sizes(frame);
    const st = pieceState(g, u);
    drawTitle(ctx, frame, 1);

    fillStroke(ctx, cam, g.sqC, C.gold, C.gold, 0.07, sz.stroke);
    MA.strokePoly(ctx, cam.poly([MA.add(g.A, g.nA), MA.add(g.B, g.nA)]), {
      color: C.gold,
      width: 1.8,
      glow: 8,
      dash: [9, 7],
    });

    drawGhost(ctx, cam, g.sqA, C.coral);
    drawGhost(ctx, cam, g.sqB, C.emerald);

    const fillA = 0.18 + 0.1 * st.flyT;
    const fillB = 0.18 + 0.1 * st.flyT;
    fillStroke(ctx, cam, st.ptsA, C.coral, C.coral, fillA, sz.stroke);
    fillStroke(ctx, cam, st.ptsB, C.emerald, C.emerald, fillB, sz.stroke);

    if (st.flyT <= 0) {
      drawFixedSide(ctx, cam, g.O, g.B, C.coral);
      drawFixedSide(ctx, cam, g.O, g.A, C.emerald);
      const slideA0 = st.shearedA[3];
      const slideA1 = st.shearedA[2];
      const slideB0 = st.shearedB[3];
      const slideB1 = st.shearedB[2];
      MA.strokePoly(ctx, cam.poly([slideA0, slideA1]), { color: C.gold, width: 3.4, glow: 14 });
      MA.strokePoly(ctx, cam.poly([slideB0, slideB1]), { color: C.gold, width: 3.4, glow: 14 });
    }

    drawTriangle(ctx, cam, g, 1, 1, sz);
    sideLabels(ctx, cam, g, frame, st.flyT > 0.15 ? 1 - span(st.flyT, 0.15, 0.55) : 1);

    areaLabel(ctx, cam, st.ptsA, MA.M.sup(MA.M.t("a", { italic: true, color: C.coral }), "2"), 1, C.coral, frame);
    areaLabel(ctx, cam, st.ptsB, MA.M.sup(MA.M.t("b", { italic: true, color: C.emerald }), "2"), 1, C.emerald, frame);

    if (st.flyT > 0.82) {
      const done = span(st.flyT, 0.82, 1);
      labelWorld(ctx, cam, MA.centroid(g.sqC), "恰好铺满", done, { size: sz.side, color: C.gold, glow: 10 });
    }
  }

  function renderFinale(ctx, frame) {
    const g = geom(frame.params);
    const cam = makeCam(frame, g);
    const u = frame.u;
    const sz = sizes(frame);
    drawGhost(ctx, cam, g.sqA, C.coral);
    drawGhost(ctx, cam, g.sqB, C.emerald);
    fillStroke(ctx, cam, g.stripA, C.coral, C.coral, 0.28, sz.stroke);
    fillStroke(ctx, cam, g.stripB, C.emerald, C.emerald, 0.28, sz.stroke);
    fillStroke(ctx, cam, g.sqC, C.gold, C.gold, 0.06, sz.stroke + 0.4);
    drawTriangle(ctx, cam, g, 1, 1, sz);

    areaLabel(ctx, cam, g.stripA, MA.M.sup(MA.M.t("a", { italic: true, color: C.coral }), "2"), 1, C.coral, frame);
    areaLabel(ctx, cam, g.stripB, MA.M.sup(MA.M.t("b", { italic: true, color: C.emerald }), "2"), 1, C.emerald, frame);

    const hi = span(u, 0.08, 0.72);
    if (hi > 0) MA.Indicate(ctx, cam.poly(g.sqC), hi, { color: C.gold, cycles: 2.4 });

    const formula = MA.M.row(
      MA.M.sup(MA.M.t("a", { italic: true, color: C.coral }), "2"),
      MA.M.t("  +  "),
      MA.M.sup(MA.M.t("b", { italic: true, color: C.emerald }), "2"),
      MA.M.t("  =  "),
      MA.M.sup(MA.M.t("c", { italic: true, color: C.gold }), "2")
    );
    const fy = frame.layout.portrait ? frame.layout.titleY + 52 : frame.layout.titleY + 22;
    MA.drawMath(ctx, formula, frame.width / 2, fy, span(u, 0.18, 0.48), { size: sz.formula, color: C.ink });

    const nums =
      MA.formatNum(g.a * g.a) +
      "  +  " +
      MA.formatNum(g.b * g.b) +
      "  =  " +
      MA.formatNum(g.c * g.c);
    const numY = frame.layout.portrait ? fy + 62 : frame.layout.plot.y + frame.layout.plot.h - 52;
    MA.WriteText(ctx, nums, frame.width / 2, numY, span(u, 0.4, 0.52) > 0 ? 1 : 0, {
      size: sz.side,
      color: C.gold,
      glow: 10,
    });

    const note = "面积守恒：剪切不改变 a² 与 b²，它们正好填满 c²";
    MA.WriteText(ctx, note, frame.width / 2, frame.layout.plot.y + frame.layout.plot.h - 18, span(u, 0.55, 0.82), {
      size: sz.small,
      color: C.muted,
    });
  }

  MA.films.pythagoras = {
    id: "pythagoras",
    title: "勾股定理",
    defaultParams: { a: 3, b: 4 },
    paramFields: [
      { key: "a", label: "直角边 a", type: "number", min: 1.2, max: 12, step: 0.1 },
      { key: "b", label: "直角边 b", type: "number", min: 1.2, max: 12, step: 0.1 },
    ],
    build() {
      return {
        scenes: [
          {
            id: "construct",
            title: "三边正方形",
            duration: 4.8,
            caption: "直角边 a、b 与斜边 c 向外张开，三座发光正方形依次立起。面积，就是边长的平方。",
            render: renderConstruct,
          },
          {
            id: "aux",
            title: "剪切辅助线",
            duration: 3.6,
            caption: "平行导轨已经就位：对边将沿着底边滑开，斜边正方形也被分成高为 a²/c 与 b²/c 的两层。",
            render: renderAux,
          },
          {
            id: "shear",
            title: "剪切与拼合",
            duration: 6.4,
            caption: "底边固定，对边平行滑动，面积始终不变。两块平行四边形旋转落入斜边正方形，严丝合缝。",
            render: renderShear,
          },
          {
            id: "finale",
            title: "面积等式",
            duration: 3.2,
            caption: "两座小正方形的面积合在一起，恰好等于斜边上的那一座。这就是 a² + b² = c²。",
            render: renderFinale,
          },
        ],
      };
    },
  };
})(window.MathAnimCore);
