/* Primitive showcase film used by phase-1 verification */
(function (MA) {
  const C = MA.colors;

  function sceneCreate(ctx, f) {
    const L = f.layout;
    const plot = L.plot;
    MA.WriteText(ctx, "Create  ·  StrokeDraw", f.width / 2, L.titleY + 28, MA.clamp(f.u / 0.25, 0, 1), {
      size: L.portrait ? 42 : 36,
      color: C.cyan,
      glow: 12,
    });
    const cx = plot.x + plot.w * 0.5;
    const cy = plot.y + plot.h * 0.52;
    const rx = Math.min(plot.w, plot.h) * 0.28;
    const curve = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const a = t * MA.TAU * 1.15 - 0.4;
      curve.push({
        x: cx + Math.cos(a) * rx * (0.55 + 0.45 * t),
        y: cy + Math.sin(a * 1.35) * rx * 0.62,
      });
    }
    MA.StrokeDraw(ctx, curve, MA.clamp((f.u - 0.08) / 0.7, 0, 1), { color: C.cyan, width: 4, glow: 16 });
    const arrowU = MA.clamp((f.u - 0.45) / 0.4, 0, 1);
    MA.drawArrow(ctx, { x: plot.x + 80, y: plot.y + plot.h - 70 }, { x: plot.x + plot.w - 90, y: plot.y + 90 }, arrowU, {
      color: C.gold,
      width: 3.2,
    });
    MA.WriteText(ctx, "沿路径长度逐笔描画，进度 u 完全可逆", f.width / 2, plot.y + plot.h - 24, MA.clamp((f.u - 0.55) / 0.3, 0, 1), {
      size: 22,
      color: C.muted,
    });
  }

  function sceneWrite(ctx, f) {
    const L = f.layout;
    MA.WriteText(ctx, "WriteText  ·  Reveal", f.width / 2, L.titleY + 28, MA.clamp(f.u / 0.22, 0, 1), {
      size: L.portrait ? 42 : 36,
      color: C.gold,
      glow: 12,
    });
    const formula = MA.M.row(
      MA.M.sup("a", "2"),
      " + ",
      MA.M.sup("b", "2"),
      " = ",
      MA.M.sup("c", "2")
    );
    MA.drawMath(ctx, formula, f.width / 2, f.height * 0.42, MA.clamp((f.u - 0.12) / 0.4, 0, 1), {
      size: L.portrait ? 72 : 64,
      color: C.ink,
    });
    const taylor = MA.M.row(
      "sin x  ≈  x − ",
      MA.M.frac(MA.M.sup("x", "3"), "3!"),
      " + ",
      MA.M.frac(MA.M.sup("x", "5"), "5!"),
      " − ⋯"
    );
    MA.drawMath(ctx, taylor, f.width / 2, f.height * 0.58, MA.clamp((f.u - 0.38) / 0.42, 0, 1), {
      size: L.portrait ? 40 : 36,
      color: C.cyan,
    });
    MA.WriteText(ctx, "分式、指数与标题按揭示进度优雅显现", f.width / 2, f.height * 0.7, MA.clamp((f.u - 0.62) / 0.28, 0, 1), {
      size: 22,
      color: C.muted,
    });
  }

  function sceneMorph(ctx, f) {
    const L = f.layout;
    MA.WriteText(ctx, "Transform  ·  Morph", f.width / 2, L.titleY + 28, MA.clamp(f.u / 0.22, 0, 1), {
      size: L.portrait ? 42 : 36,
      color: C.emerald,
      glow: 12,
    });
    const cx = f.width / 2;
    const cy = f.height * 0.5;
    const r = Math.min(f.width, f.height) * 0.18;
    const square = MA.regularPoly(cx, cy, r, 4, Math.PI / 4);
    const circle = MA.circlePoly(cx, cy, r, 48);
    const star = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * MA.TAU;
      const rr = i % 2 === 0 ? r * 1.12 : r * 0.48;
      star.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }
    let from = square;
    let to = circle;
    let u = f.u;
    if (f.u < 0.5) {
      from = square;
      to = MA.resample(circle.concat([circle[0]]), 5).slice(0, 4);
      to = circle;
      u = f.u / 0.5;
    } else {
      from = circle;
      to = star;
      u = (f.u - 0.5) / 0.5;
    }
    const pts = MA.lerpPolys(from, to, MA.easeInOut(u));
    MA.fillPoly(ctx, pts, C.emerald, 0.12);
    MA.strokePoly(ctx, pts, { color: C.emerald, width: 3.4, glow: 16, close: true });
    MA.WriteText(ctx, "点集重采样后按缓动插值，任意 u 可重建", f.width / 2, f.height * 0.74, MA.clamp((f.u - 0.2) / 0.3, 0, 1), {
      size: 22,
      color: C.muted,
    });
  }

  function sceneIndicate(ctx, f) {
    const L = f.layout;
    MA.WriteText(ctx, "Highlight  ·  Indicate", f.width / 2, L.titleY + 28, MA.clamp(f.u / 0.22, 0, 1), {
      size: L.portrait ? 42 : 36,
      color: C.gold,
      glow: 12,
    });
    const box = MA.rectPoly(f.width * 0.28, f.height * 0.36, f.width * 0.44, f.height * 0.22);
    MA.fillPoly(ctx, box, C.cyan, 0.08);
    MA.strokePoly(ctx, box, { color: C.cyan, width: 2.4, glow: 10, close: true });
    const formula = MA.M.row("det(A)  =  ", MA.M.t("λ", { italic: true }), MA.M.sub("", "1"), " · ", MA.M.t("λ", { italic: true }), MA.M.sub("", "2"));
    MA.drawMath(ctx, formula, f.width / 2, f.height * 0.47, 1, { size: L.portrait ? 44 : 40, color: C.ink });
    if (f.u > 0.18) MA.Indicate(ctx, box, (f.u - 0.18) / 0.82, { color: C.gold, cycles: 2.2 });
    MA.WriteText(ctx, "金光脉冲只依赖归一化进度，倒放零残影", f.width / 2, f.height * 0.7, MA.clamp((f.u - 0.3) / 0.3, 0, 1), {
      size: 22,
      color: C.muted,
    });
  }

  MA.films.primitives = {
    id: "primitives",
    title: "动画原语",
    defaultParams: {},
    paramFields: [],
    build() {
      return {
        scenes: [
          { id: "create", title: "逐笔描画", duration: 3.2, caption: "Create / StrokeDraw：沿几何路径长度平滑描出曲线与箭头。", render: sceneCreate },
          { id: "write", title: "公式显现", duration: 3.2, caption: "WriteText / Reveal：标题、分式与指数公式按揭示进度出现。", render: sceneWrite },
          { id: "morph", title: "形态变形", duration: 3.2, caption: "Transform / Morph：正方形经圆周过渡到星形，插值完全可逆。", render: sceneMorph },
          { id: "indicate", title: "金光强调", duration: 3.2, caption: "Highlight / Indicate：关键结论以金色脉冲描边放大提示。", render: sceneIndicate },
        ],
      };
    },
  };
})(window.MathAnimCore);
