/* ============================================================================
 * MathAnim Studio · 55-primitives-film
 * 隐藏开发演示片：?film=primitives —— 用于阶段测试与回归验证四大动画原语
 * ========================================================================== */

function primDraw(ctx, env, st) {
  const lt = st.lt;
  const cx = env.W / 2;
  const cy = env.portrait ? 760 : 420;
  const size = env.portrait ? 1.15 : 1;
  const idx = st.sceneIndex;

  if (idx === 0) {
    // Create / StrokeDraw
    const u1 = seg(lt, 0.15, 1.2, Ease.inOutCubic);
    const u2 = seg(lt, 0.55, 1.7, Ease.inOutCubic);
    const u3 = seg(lt, 1.0, 2.15, Ease.inOutCubic);
    const u4 = seg(lt, 1.4, 2.5, Ease.inOutCubic);
    const circle = gCircle(cx - 330 * size, cy, 105 * size, 140);
    const rect = gRect(cx - 90 * size, cy - 105 * size, 210 * size, 210 * size);
    const wave = gFunc((x) => cy + Math.sin((x - cx - 200 * size) / (52 * size)) * 78 * size, cx + 160 * size, cx + 480 * size, 160);
    strokePoly(ctx, circle, { u: u1, color: COLORS.cyan, width: 4.2, glow: 20 });
    strokePoly(ctx, rect, { u: u2, color: COLORS.gold, width: 4.2, glow: 20 });
    strokePoly(ctx, wave, { u: u3, color: COLORS.violet, width: 4.2, glow: 20 });
    drawArrow(ctx, P(cx - 60 * size, cy + 170 * size), P(cx + 130 * size, cy + 170 * size), { u: u4, color: COLORS.coral, width: 4.4, glow: 18, head: 18 * size });
    drawDot(ctx, circle[0].x, circle[0].y, 6, COLORS.cyan, { glow: 14, alpha: u1 > 0.02 ? 1 : 0 });
    drawMathCentered(ctx, '\\text{StrokeDraw: } u \\in [0, 1]', cx, cy + (env.portrait ? 360 : 280), {
      size: (env.portrait ? 42 : 30), color: COLORS.soft, alpha: 0.95,
      reveal: seg(lt, 1.6, 2.5, Ease.outCubic), glow: 4
    });
    drawMath(ctx, 'u_1 = ' + fmtNum(u1, 2), cx - 330 * size, cy + 150 * size, { size: env.portrait ? 32 : 24, color: COLORS.cyan, align: 'center', alpha: u1 > 0 ? 1 : 0.3 });
    drawMath(ctx, 'u_2 = ' + fmtNum(u2, 2), cx + 15 * size, cy + 150 * size, { size: env.portrait ? 32 : 24, color: COLORS.gold, align: 'center', alpha: u2 > 0 ? 1 : 0.3 });
    drawMath(ctx, 'u_3 = ' + fmtNum(u3, 2), cx + 360 * size, cy + 150 * size, { size: env.portrait ? 32 : 24, color: COLORS.violet, align: 'center', alpha: u3 > 0 ? 1 : 0.3 });
  } else if (idx === 1) {
    // WriteText / Reveal + 数学排版
    const titleA = seg(lt, 0.1, 0.9, Ease.outCubic);
    revealText(ctx, '确定性矢量描边', cx, cy - 150 * size, titleA, {
      size: env.portrait ? 68 : 56, weight: 800, color: COLORS.white, glow: 14, glowColor: rgba(COLORS.cyan, 0.6)
    });
    drawText(ctx, 'REVEAL · MATHTYPE', cx, cy - 88 * size, { size: env.portrait ? 26 : 20, kind: 'mono', color: rgba(COLORS.cyan, 0.85), letterSpacing: 4, alpha: smoothstep(0.4, 1.0, lt) });
    const f1 = seg(lt, 0.55, 1.55, Ease.outCubic);
    drawMath(ctx, 'a^2 + b^2 = c^2', cx, cy + 10 * size, { size: env.portrait ? 64 : 52, align: 'center', color: COLORS.gold, reveal: f1, glow: 10 });
    const f2 = seg(lt, 1.0, 2.1, Ease.outCubic);
    drawMath(ctx, '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', cx, cy + (env.portrait ? 155 : 125) * size, { size: env.portrait ? 62 : 48, align: 'center', color: COLORS.cyan, reveal: f2, glow: 8 });
    const f3 = seg(lt, 1.5, 2.5, Ease.outCubic);
    drawMath(ctx, '\\sin x = \\sum_{k=0}^{\\infty} \\frac{(-1)^k x^{2k+1}}{(2k+1)!}', cx, cy + (env.portrait ? 285 : 220) * size, { size: env.portrait ? 50 : 38, align: 'center', color: COLORS.violet, reveal: f3, glow: 6 });
  } else if (idx === 2) {
    // Transform / Morph
    const u = seg(lt, 0.2, 2.3, Ease.inOutCubic);
    const A = gRoundRectPts(cx - 150 * size, cy - 150 * size, 300 * size, 300 * size, 16 * size, 8);
    const B = gCircle(cx, cy, 145 * size, 96);
    let pts;
    if (u < 0.5) {
      pts = morphPoints(A, B, Ease.inOutCubic(u / 0.5), 120);
    } else {
      const Ctri = [P(cx, cy - 160 * size), P(cx + 165 * size, cy + 125 * size), P(cx - 165 * size, cy + 125 * size), P(cx, cy - 160 * size)];
      pts = morphPoints(B, Ctri, Ease.inOutCubic((u - 0.5) / 0.5), 120);
    }
    const col = mixHex(COLORS.cyan, COLORS.gold, u);
    fillPoly(ctx, pts, col, 0.12);
    strokePoly(ctx, pts, { u: 1, color: col, width: 4.4, glow: 22 });
    drawMathCentered(ctx, `u = ${fmtNum(u, 2)}`, cx, cy + (env.portrait ? 350 : 255), { size: env.portrait ? 46 : 34, color: COLORS.soft, glow: 4 });
  } else {
    // Highlight / Indicate
    const a1 = seg(lt, 0.15, 1.3, Ease.inOutCubic);
    const a2 = seg(lt, 0.55, 1.8, Ease.inOutCubic);
    const cardW = Math.min(env.W - 120, 620 * (env.portrait ? 0.95 : 1));
    const cardH = 150 * (env.portrait ? 1.15 : 1);
    const cardX = cx - cardW / 2;
    const cardY = cy - cardH / 2;
    drawGlassCard(ctx, cardX, cardY, cardW, cardH, { accent: COLORS.gold, alpha: smoothstep(0, 0.3, lt) });
    drawMathCentered(ctx, 'e^{i\\pi} + 1 = 0', cx, cy - 6, { size: env.portrait ? 70 : 56, color: COLORS.gold, reveal: a1, glow: 12 });
    indicateShape(ctx, { type: 'roundRect', x: cardX - 14, y: cardY - 14, w: cardW + 28, h: cardH + 28, r: 24 }, a1, { color: COLORS.gold, width: 3.4, grow: 0.035, rate: 1.3 });
    indicateShape(ctx, { type: 'circle', x: cx - 250 * size, y: cy + (env.portrait ? 290 : 225), r: 44 * size }, a2, { color: COLORS.cyan, width: 3, grow: 0.08, rate: 1.4 });
    indicateShape(ctx, { type: 'circle', x: cx + 250 * size, y: cy + (env.portrait ? 290 : 225), r: 44 * size }, a2, { color: COLORS.coral, width: 3, grow: 0.08, rate: 1.4 });
    drawMathCentered(ctx, '\\pi', cx - 250 * size, cy + (env.portrait ? 290 : 225), { size: env.portrait ? 48 : 38, color: COLORS.cyan, glow: 10 });
    drawMathCentered(ctx, 'e', cx + 250 * size, cy + (env.portrait ? 290 : 225), { size: env.portrait ? 48 : 38, color: COLORS.coral, glow: 10 });
  }
}

const PRIMITIVES_FILM = {
  id: 'primitives',
  index: 0,
  title: '原语演示：确定性矢量动画',
  short: '原语演示',
  en: 'DETERMINISTIC PRIMITIVES SHOWCASE',
  code: 'DEV',
  hue: '#58c4dd',
  defaultParams: {},
  sceneDefs() {
    return [
      { id: 'pr1', title: 'Create / StrokeDraw', duration: 3.0, subtitle: '沿几何路径长度逐笔描画——任意时刻只依赖归一化进度 u。' },
      { id: 'pr2', title: 'WriteText / Reveal', duration: 3.0, subtitle: '优雅显现标题，并清晰排版分式、根式、指数与求和公式。' },
      { id: 'pr3', title: 'Transform / Morph', duration: 3.0, subtitle: '在两个形状之间平滑插值变形，每个顶点都是进度 u 的纯函数。' },
      { id: 'pr4', title: 'Highlight / Indicate', duration: 3.0, subtitle: '对关键结论区域执行柔和的金光脉冲描边放大提示。' }
    ];
  },
  facts() { return { text: '确定性原语 · 4 类' }; },
  draw: primDraw
};