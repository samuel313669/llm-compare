/* ============================================================================
 * MathAnim Studio · 20-film-pythagoras
 * 影片 01：《勾股定理的动态剪切证明》
 *   Scene 1 构造直角三角形三边正方形
 *   Scene 2 辅助线：垂足把斜边大正方形分成 a² 与 b² 两个矩形
 *   Scene 3 a² 正方形 → 等底等高平行剪切 ×2 → 旋转拼入右侧矩形
 *   Scene 4 b² 正方形 → 等底等高平行剪切 ×2 → 旋转拼入左侧矩形
 *   Scene 5 严丝合缝填满斜边大正方形，高亮 a² + b² = c²
 * 全部几何推导均为 (a, b, t) 的纯函数，可任意拖放 / 倒放。
 * ========================================================================== */

function pythGeom(a, b) {
  const c2 = a * a + b * b;
  const c = Math.sqrt(c2);
  const C = P(0, 0);
  const B = P(a, 0);
  const A = P(0, b);
  const Q = P(a + b, a);
  const Ptop = P(b, a + b);
  // 从直角顶点 C 向斜边 AB 作垂线，垂足 D；BD = a²/c，AD = b²/c
  const D = P((a * b * b) / c2, (a * a * b) / c2);
  const M = P(D.x + b, D.y + a);
  return {
    a, b, c, c2,
    C, B, A, Q, P: Ptop, D, M,
    phi: Math.atan2(a, b),
    tri: [C, B, A, C],
    sqA: [C, B, P(a, -a), P(0, -a), C],
    sqB: [C, A, P(-b, b), P(-b, 0), C],
    sqC: [A, B, Q, Ptop, A],
    stripA: [B, Q, M, D, B],
    stripB: [A, Ptop, M, D, A]
  };
}

/** a² 正方形的连续剪切变形（局部坐标系以 C 为原点，数学 y 向上） */
function pythMorphA(g, t) {
  const { a, b, c2, phi } = g;
  const u1 = seg(t, 0.45, 1.35, Ease.inOutCubic);
  const u2 = seg(t, 1.35, 2.25, Ease.inOutCubic);
  const ur = seg(t, 2.25, 3.35, Ease.inOutCubic);
  const s = P(u1 * b, -a); // 第一次剪切：底边 BC 固定，对边沿 BC 平行滑动
  const e1p = P(a - u2 * a * b * b / c2, u2 * a * a * b / c2); // 第二次剪切：沿斜边 c 平行滑动至矩形
  let pts = [P(0, 0), e1p, vAdd(e1p, s), s];
  if (ur > 0) {
    const ang = ur * 2 * phi;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = ur * a;
    pts = pts.map((p) => {
      const q = P(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
      return P(q.x + tx, q.y);
    });
  }
  return { pts, u1, u2, ur, s, e1p };
}

/** b² 正方形的连续剪切变形（局部坐标系以 C 为原点） */
function pythMorphB(g, t) {
  const { a, b, c2, phi, M } = g;
  const u1 = seg(t, 0.45, 1.35, Ease.inOutCubic);
  const u2 = seg(t, 1.35, 2.25, Ease.inOutCubic);
  const ur = seg(t, 2.25, 3.35, Ease.inOutCubic);
  const s = P(-b, u1 * a); // 第一次剪切：底边 CA 固定，对边沿 CA 平行滑动
  const e1p = P(u2 * a * b * b / c2, b - u2 * a * a * b / c2);
  let pts = [P(0, 0), e1p, vAdd(e1p, s), s];
  if (ur > 0) {
    const ang = ur * 2 * phi;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = ur * M.x;
    const ty = ur * M.y;
    pts = pts.map((p) => {
      const q = P(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
      return P(q.x + tx, q.y + ty);
    });
  }
  return { pts, u1, u2, ur, s, e1p };
}

function pythCentroid(pts) {
  let x = 0, y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return P(x / pts.length, y / pts.length);
}

/** 完整的“三边正方形 + 直角三角形”静态底图 */
function pythDrawComplete(ctx, env, g, map, opts = {}) {
  const lw = opts.lw ?? (env.portrait ? 3.6 : 3.0);
  const alpha = opts.alpha ?? 1;
  fillPoly(ctx, g.sqC.map(map), COLORS.cyan, 0.075 * alpha);
  strokePoly(ctx, g.sqC.map(map), { u: 1, color: COLORS.cyan, width: lw, glow: 15, alpha });
  fillPoly(ctx, g.sqB.map(map), COLORS.green, 0.11 * alpha);
  strokePoly(ctx, g.sqB.map(map), { u: 1, color: COLORS.green, width: lw, glow: 12, alpha });
  fillPoly(ctx, g.sqA.map(map), COLORS.gold, 0.13 * alpha);
  strokePoly(ctx, g.sqA.map(map), { u: 1, color: COLORS.gold, width: lw, glow: 12, alpha });
  fillPoly(ctx, [g.C, g.B, g.A].map(map), COLORS.coral, 0.1 * alpha);
  strokePoly(ctx, [g.C, g.B].map(map), { u: 1, color: COLORS.gold, width: lw, glow: 10, alpha });
  strokePoly(ctx, [g.B, g.A].map(map), { u: 1, color: COLORS.cyan, width: lw, glow: 10, alpha });
  strokePoly(ctx, [g.A, g.C].map(map), { u: 1, color: COLORS.green, width: lw, glow: 10, alpha });
}

/** 三角形三边字母标注 a / b / c（绘制在屏幕逻辑坐标中） */
function pythSideLabels(ctx, env, g, map, alpha = 1, reveal = 1) {
  if (alpha <= 0.003) return;
  const size = env.portrait ? 44 : 32;
  const pC = map(g.C), pB = map(g.B), pA = map(g.A);
  const put = (mid, toward, src, color) => {
    const dir = vNorm(toward);
    const pos = { x: mid.x + dir.x * size * 1.05, y: mid.y + dir.y * size * 1.05 };
    drawMathCentered(ctx, src, pos.x, pos.y, { size, color, alpha, reveal, glow: 5 });
  };
  const mBC = vMid(pB, pC);
  put(mBC, vSub(pA, mBC), 'a', COLORS.gold);
  const mCA = vMid(pC, pA);
  put(mCA, vSub(pB, mCA), 'b', COLORS.green);
  const mAB = vMid(pA, pB);
  put(mAB, vSub(pC, mAB), 'c', COLORS.cyan);
}

function pythDrawHud(ctx, env, g, sceneIdx, lt) {
  const a = g.a, b = g.b;
  const sA = fmtNum(a), sB = fmtNum(b), sA2 = fmtNum(a * a), sB2 = fmtNum(b * b), sC2 = fmtNum(g.c2), sC = fmtNum(g.c);
  const titles = ['面积账本 · AREA LEDGER', '辅助线 · 分割大正方形', 'a² 剪切 · 等底等高', 'b² 剪切 · 等底等高', '严丝合缝 · 面积守恒'];
  const title = titles[sceneIdx] || titles[0];
  const cardA = sceneIdx === 0 ? smoothstep(2.25, 2.9, lt) : 1;
  if (cardA <= 0.003) return;
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 0.9);
  const portrait = env.portrait;
  if (!portrait) {
    const x = env.W - 380;
    const y = 88;
    const w = 340;
    const h = 164;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.cyan, alpha: cardA });
    drawText(ctx, title, x + 22, y + 27, { size: 15, weight: 700, color: rgba(COLORS.cyan, 0.92), align: 'left', letterSpacing: 0.6, alpha: cardA });
    const rows = [
      { src: `a^2 = ${sA}^2 = ${sA2}`, color: COLORS.gold },
      { src: `b^2 = ${sB}^2 = ${sB2}`, color: COLORS.green },
      { src: `c^2 = ${sA2} + ${sB2} = ${sC2}`, color: COLORS.cyan }
    ];
    rows.forEach((r, i) => {
      const by = y + 68 + i * 33;
      const active = (sceneIdx === 2 && i === 0) || (sceneIdx === 3 && i === 1) || sceneIdx === 4;
      if (active) {
        fillRoundRect(ctx, x + 12, by - 22, w - 24, 30, 8, rgba(r.color, 0.09 + 0.06 * pulse), rgba(r.color, 0.3 + 0.25 * pulse), 1, cardA);
      }
      drawDot(ctx, x + 28, by - 7, 4.4, r.color, { glow: 8, alpha: cardA });
      drawMath(ctx, r.src, x + 42, by, { size: 22, color: r.color, align: 'left', alpha: cardA, reveal: 1 });
    });
    drawText(ctx, `c ≈ ${sC}`, x + w - 24, y + 27, { size: 15, kind: 'mono', weight: 600, color: rgba(COLORS.cyan, 0.82), align: 'right', baseline: 'middle', alpha: cardA });
  } else {
    const x = 64, y = 1138, w = 772, h = 216;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.cyan, alpha: cardA });
    drawText(ctx, title, x + 30, y + 36, { size: 19, weight: 700, color: rgba(COLORS.cyan, 0.92), align: 'left', letterSpacing: 0.8, alpha: cardA });
    const cols = [
      { top: `a^2 = ${sA}^2`, val: `= ${sA2}`, foot: `直角边 a = ${sA}`, color: COLORS.gold },
      { top: `b^2 = ${sB}^2`, val: `= ${sB2}`, foot: `直角边 b = ${sB}`, color: COLORS.green },
      { top: `c^2 = ${sC2}`, val: `c ≈ ${sC}`, foot: `斜边 c = √(${sA2}+${sB2})`, color: COLORS.cyan }
    ];
    cols.forEach((c, i) => {
      const cx = x + w * (0.18 + i * 0.32);
      const active = (sceneIdx === 2 && i === 0) || (sceneIdx === 3 && i === 1) || sceneIdx === 4;
      if (active) {
        fillRoundRect(ctx, cx - 112, y + 56, 224, 148, 16, rgba(c.color, 0.09 + 0.06 * pulse), rgba(c.color, 0.32 + 0.22 * pulse), 1.4, cardA);
      }
      if (i > 0) {
        ctx.save();
        ctx.globalAlpha *= 0.25 * cardA;
        ctx.strokeStyle = COLORS.cyan;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + w * (0.02 + i * 0.32), y + 64);
        ctx.lineTo(x + w * (0.02 + i * 0.32), y + h - 22);
        ctx.stroke();
        ctx.restore();
      }
      drawMathCentered(ctx, c.top, cx, y + 92, { size: 35, color: c.color, alpha: cardA, reveal: 1 });
      drawMathCentered(ctx, c.val, cx, y + 148, { size: 50, color: COLORS.white, alpha: cardA, reveal: 1, glow: 6 });
      drawText(ctx, c.foot, cx, y + 194, { size: 19, weight: 500, color: COLORS.muted, alpha: cardA });
    });
  }
}

function pythDrawFormula(ctx, env, g, sceneIdx, lt) {
  const portrait = env.portrait;
  const size = portrait ? 56 : 35;
  const cx = env.W / 2;
  const cy = portrait ? 1078 : 777;
  const baselineY = cy + (0.76 - 0.2) * size * 0.5;
  const final = sceneIdx === 4;
  const revealAll = final ? seg(lt, 1.45, 2.35, Ease.outCubic) : 1;
  const alpha = final ? 1 : sceneIdx === 0 ? 0.42 : 0.72;
  const glow = final ? 18 : 5;
  const parts = [
    { src: 'a^2', color: COLORS.gold, gap: size * 0.24 },
    { src: '+', color: COLORS.soft, gap: size * 0.24 },
    { src: 'b^2', color: COLORS.green, gap: size * 0.24 },
    { src: '=', color: COLORS.soft, gap: size * 0.24 },
    { src: 'c^2', color: COLORS.cyan, gap: 0 }
  ];
  parts.forEach((p, i) => {
    p.reveal = revealAll >= 1 ? 1 : seg(revealAll, i * 0.11, 0.55 + i * 0.11, Ease.outCubic);
  });
  drawMathParts(ctx, parts, cx, baselineY, { size, alpha, align: 'center', glow });
  if (final) {
    let total = 0;
    parts.forEach((p) => { total += mathWidth(p.src, size) + (p.gap || 0); });
    const uH = seg(lt, 2.25, 3.7, Ease.outCubic);
    if (uH > 0) {
      indicateShape(ctx, {
        type: 'rect',
        x: cx - total / 2 - (portrait ? 42 : 30),
        y: baselineY - size * 0.94,
        w: total + (portrait ? 84 : 60),
        h: size * 1.42,
        r: portrait ? 26 : 18
      }, uH, { color: COLORS.gold, width: portrait ? 3.6 : 3, grow: 0.025, rate: 1.2 });
    }
  }
  return baselineY;
}

/** 等底等高辅助标注：从 point 向 base 直线作垂线（虚线 + 小标签） */
function pythDrawHeightHint(ctx, env, map, baseA, baseB, point, labelBase, labelHeight, alpha) {
  if (alpha <= 0.01) return;
  const pA = map(baseA), pB = map(baseB), pP = map(point);
  const dir = vSub(pB, pA);
  const len2 = vDot(dir, dir) || 1;
  const t = clamp01(vDot(vSub(pP, pA), dir) / len2);
  const foot = { x: pA.x + dir.x * t, y: pA.y + dir.y * t };
  // 高亮底边
  strokePoly(ctx, [pA, pB], { u: 1, color: COLORS.white, width: 5.2, glow: 16, alpha: 0.9 * alpha });
  // 垂线（等高）
  strokePoly(ctx, [pP, foot], { u: 1, color: COLORS.cyan, width: 2.4, glow: 8, alpha: 0.9 * alpha, dash: [7, 6] });
  drawDot(ctx, foot.x, foot.y, 4, COLORS.cyan, { glow: 8, alpha });
  const mid = vMid(pP, foot);
  drawChip(ctx, mid.x + (env.portrait ? 46 : 34), mid.y, labelHeight, { size: env.portrait ? 24 : 18, accent: COLORS.cyan, alpha: 0.9 * alpha });
  const midBase = vMid(pA, pB);
  drawChip(ctx, midBase.x, midBase.y + (env.portrait ? 34 : 26), labelBase, { size: env.portrait ? 24 : 18, accent: COLORS.gold, alpha: 0.9 * alpha });
}

function pythDraw(ctx, env, st) {
  const params = st.params || {};
  const a = clamp(Number(params.a) || 3, 0.5, 12);
  const b = clamp(Number(params.b) || 4, 0.5, 12);
  const g = pythGeom(a, b);
  const k = 540 / (a + 2 * b);
  const map = (q) => wpt(env, (q.x - a / 2) * k, -(q.y - b / 2) * k);
  const lw = env.portrait ? 3.8 : 3.2;
  const sideSize = env.portrait ? 46 : 34;
  const areaSize = env.portrait ? 46 : 34;
  const idx = st.sceneIndex;
  const lt = st.lt;
  const out = (pts) => pts.map(map);

  if (idx === 0) {
    /* ------------------------- Scene 1：构造三边正方形 ------------------------ */
    const uBC = seg(lt, 0.1, 0.62, Ease.inOutCubic);
    const uBA = seg(lt, 0.55, 1.18, Ease.inOutCubic);
    const uAC = seg(lt, 1.08, 1.6, Ease.inOutCubic);
    const triFill = smoothstep(1.15, 1.75, lt) * 0.1;
    if (triFill > 0) fillPoly(ctx, out([g.C, g.B, g.A]), COLORS.coral, triFill);
    strokePoly(ctx, out([g.C, g.B]), { u: uBC, color: COLORS.gold, width: lw + 0.8, glow: 18 });
    strokePoly(ctx, out([g.B, g.A]), { u: uBA, color: COLORS.cyan, width: lw + 0.8, glow: 18 });
    strokePoly(ctx, out([g.A, g.C]), { u: uAC, color: COLORS.green, width: lw + 0.8, glow: 18 });
    const uRA = seg(lt, 1.55, 1.9, Ease.outCubic);
    const pC = map(g.C), pB = map(g.B), pA = map(g.A);
    drawRightAngleMark(ctx, pC, vSub(pB, pC), vSub(pA, pC), env.portrait ? 18 : 14, COLORS.white, { u: uRA, width: 2.2, glow: 4, alpha: 0.82 });

    const squares = [
      { pts: g.sqC, color: COLORS.cyan, fill: 0.09, s: 1.7, e: 2.38 },
      { pts: g.sqB, color: COLORS.green, fill: 0.13, s: 2.0, e: 2.7 },
      { pts: g.sqA, color: COLORS.gold, fill: 0.15, s: 2.3, e: 2.98 }
    ];
    for (const sq of squares) {
      const u = seg(lt, sq.s, sq.e, Ease.inOutCubic);
      const sp = out(sq.pts);
      const fa = sq.fill * smoothstep(0.4, 1, u);
      if (fa > 0) fillPoly(ctx, sp, sq.color, fa);
      strokePoly(ctx, sp, { u, color: sq.color, width: lw + 0.4, glow: 16 });
    }

    // 边长标注 a / b / c
    const labA = smoothstep(1.15, 1.7, lt);
    pythSideLabels(ctx, env, g, map, labA, seg(lt, 1.1, 1.85, Ease.outCubic));

    // 三个正方形的面积标注
    const areaSize = env.portrait ? 48 : 36;
    const apos = map(P(a / 2, -a / 2));
    const bpos = map(P(-b / 2, b / 2));
    const cpos = map(P((a + b) / 2, (a + b) / 2));
    drawMathCentered(ctx, 'a^2', apos.x, apos.y, { size: areaSize, color: COLORS.gold, reveal: seg(lt, 2.75, 3.25, Ease.outCubic), glow: 8 });
    drawMathCentered(ctx, 'b^2', bpos.x, bpos.y, { size: areaSize, color: COLORS.green, reveal: seg(lt, 2.48, 2.98, Ease.outCubic), glow: 8 });
    drawMathCentered(ctx, 'c^2', cpos.x, cpos.y, { size: areaSize, color: COLORS.cyan, reveal: seg(lt, 2.2, 2.7, Ease.outCubic), glow: 8 });
  } else if (idx === 1) {
    /* --------------------------- Scene 2：辅助线分割 -------------------------- */
    pythDrawComplete(ctx, env, g, map, { lw, alpha: 0.92 });
    pythSideLabels(ctx, env, g, map, 0.9, 1);

    // 垂线 CD（虚线）
    const uCD = seg(lt, 0.3, 1.0, Ease.inOutCubic);
    strokePoly(ctx, out([g.C, g.D]), { u: uCD, color: '#dbe7f5', width: 2.8, glow: 8, dash: [7, 7], alpha: 0.92 });
    if (uCD > 0.95) drawDot(ctx, map(g.D).x, map(g.D).y, 4.5, COLORS.white, { glow: 10 });
    // 分割线 DM 把大正方形分成两个等面积矩形
    const uDM = seg(lt, 0.88, 1.55, Ease.inOutCubic);
    strokePoly(ctx, out([g.D, g.M]), { u: uDM, color: '#dbe7f5', width: 2.8, glow: 8, dash: [9, 6], alpha: 0.92 });

    const r = smoothstep(1.3, 1.95, lt);
    if (r > 0) {
      fillPoly(ctx, out(g.stripA), COLORS.gold, 0.18 * r);
      fillPoly(ctx, out(g.stripB), COLORS.green, 0.16 * r);
      strokePoly(ctx, out(g.stripA), { u: 1, color: COLORS.gold, width: 2.6, glow: 10, alpha: 0.7 * r });
      strokePoly(ctx, out(g.stripB), { u: 1, color: COLORS.green, width: 2.6, glow: 10, alpha: 0.7 * r });
    }
    // 垂足处的直角标记
    const pD = map(g.D), pC = map(g.C), pB = map(g.B);
    drawRightAngleMark(ctx, pD, vSub(pC, pD), vSub(pB, pD), env.portrait ? 17 : 13, COLORS.white, {
      u: seg(lt, 1.48, 1.85, Ease.outCubic), width: 2.1, glow: 4, alpha: 0.8
    });

    const areaSize = env.portrait ? 46 : 34;
    const ctrA = map(pythCentroid([g.B, g.Q, g.M, g.D]));
    const ctrB = map(pythCentroid([g.A, g.P, g.M, g.D]));
    drawMathCentered(ctx, 'a^2', ctrA.x, ctrA.y, { size: areaSize, color: COLORS.gold, reveal: seg(lt, 1.55, 2.1, Ease.outCubic), glow: 8 });
    drawMathCentered(ctx, 'b^2', ctrB.x, ctrB.y, { size: areaSize, color: COLORS.green, reveal: seg(lt, 1.75, 2.3, Ease.outCubic), glow: 8 });
    // 大正方形仍是 c² 的淡淡注记
    const cNote = map(P((g.P.x + g.Q.x) / 2 - (b / g.c) * 0.7, (g.P.y + g.Q.y) / 2 - (a / g.c) * 0.7));
    drawMathCentered(ctx, 'c^2', cNote.x, cNote.y, { size: sideSize * 0.86, color: COLORS.cyan, alpha: 0.62 * smoothstep(1.8, 2.4, lt), reveal: 1 });
  } else if (idx === 2) {
    /* ------------------------ Scene 3：a² 平行剪切变形 ------------------------ */
    pythDrawComplete(ctx, env, g, map, { lw, alpha: 0.55 });
    // 保持 b² 正方形清晰
    fillPoly(ctx, out(g.sqB), COLORS.green, 0.11);
    strokePoly(ctx, out(g.sqB), { u: 1, color: COLORS.green, width: lw, glow: 12, alpha: 0.92 });
    const pc = pythMorphA(g, lt);

    // 目标区域：大正方形右侧矩形 B-Q-M-D
    const tgt = smoothstep(0.1, 0.45, lt);
    fillPoly(ctx, out(g.stripA), COLORS.gold, 0.06 * tgt + 0.16 * pc.ur);
    strokePoly(ctx, out(g.stripA), { u: 1, color: COLORS.gold, width: 2.4, glow: 10, alpha: 0.55 * tgt + 0.35 * pc.ur, dash: [8, 6] });

    // 原正方形虚影
    strokePoly(ctx, out(g.sqA), { u: 1, color: COLORS.gold, width: 2, glow: 0, alpha: 0.32 * (1 - 0.4 * pc.ur), dash: [5, 6] });

    // 等底等高提示
    const hintA = smoothstep(0.45, 0.62, lt) * (1 - smoothstep(2.08, 2.25, lt));
    if (hintA > 0.01) {
      if (pc.u2 <= 0.001) {
        const topMid = P(pc.u1 * b + a / 2, -a);
        pythDrawHeightHint(ctx, env, map, g.C, g.B, topMid, '等底', '等高', hintA);
      } else {
        const mid = vLerp(pc.e1p, vAdd(pc.e1p, pc.s), 0.5);
        pythDrawHeightHint(ctx, env, map, P(0, 0), pc.s, mid, '等底', '等高', hintA);
      }
    }

    // 正在变形的 a² 正方形（等底等高剪切 → 旋转平移）
    const pp = closePoly(pc.pts).map(map);
    fillPoly(ctx, pp, COLORS.gold, 0.26);
    strokePoly(ctx, pp, { u: 1, color: COLORS.gold, width: lw + 0.9, glow: 20 });
    const ctr = map(pythCentroid(pc.pts));
    drawMathCentered(ctx, 'a^2', ctr.x, ctr.y, { size: areaSize, color: COLORS.gold, alpha: smoothstep(0.05, 0.3, lt), glow: 10, reveal: 1 });

    // 完成时刻给目标矩形一个柔和金光收束
    if (pc.ur >= 1) {
      indicateShape(ctx, { type: 'poly', pts: out(g.stripA) }, 0.1 + seg(lt, 3.35, 3.8, Ease.outCubic) * 0.9, { color: COLORS.gold, width: 3, grow: 0.02, rate: 1.2 });
    }
  } else if (idx === 3) {
    /* ------------------------ Scene 4：b² 平行剪切变形 ------------------------ */
    pythDrawComplete(ctx, env, g, map, { lw, alpha: 0.55 });
    // 已拼入的 a² 矩形
    fillPoly(ctx, out(g.stripA), COLORS.gold, 0.25);
    strokePoly(ctx, out(g.stripA), { u: 1, color: COLORS.gold, width: lw, glow: 14, alpha: 0.95 });
    const ctrA = map(pythCentroid([g.B, g.Q, g.M, g.D]));
    drawMathCentered(ctx, 'a^2', ctrA.x, ctrA.y, { size: areaSize, color: COLORS.gold, glow: 10, reveal: 1 });

    const pc = pythMorphB(g, lt);
    // 目标区域：左侧矩形 A-P-M-D
    const tgt = smoothstep(0.1, 0.45, lt);
    fillPoly(ctx, out(g.stripB), COLORS.green, 0.055 * tgt + 0.17 * pc.ur);
    strokePoly(ctx, out(g.stripB), { u: 1, color: COLORS.green, width: 2.4, glow: 10, alpha: 0.55 * tgt + 0.35 * pc.ur, dash: [8, 6] });

    // 原 b² 正方形虚影
    strokePoly(ctx, out(g.sqB), { u: 1, color: COLORS.green, width: 2, glow: 0, alpha: 0.32 * (1 - 0.4 * pc.ur), dash: [5, 6] });

    const hintB = smoothstep(0.45, 0.62, lt) * (1 - smoothstep(2.08, 2.25, lt));
    if (hintB > 0.01) {
      if (pc.u2 <= 0.001) {
        const mid = P(-b, b / 2 + pc.u1 * a);
        pythDrawHeightHint(ctx, env, map, g.C, g.A, mid, '等底', '等高', hintB);
      } else {
        const mid = vLerp(pc.e1p, vAdd(pc.e1p, pc.s), 0.5);
        pythDrawHeightHint(ctx, env, map, P(0, 0), pc.s, mid, '等底', '等高', hintB);
      }
    }

    // 正在变形的 b² 正方形
    const pp = closePoly(pc.pts).map(map);
    fillPoly(ctx, pp, COLORS.green, 0.26);
    strokePoly(ctx, pp, { u: 1, color: COLORS.green, width: lw + 0.9, glow: 20 });
    const ctr = map(pythCentroid(pc.pts));
    drawMathCentered(ctx, 'b^2', ctr.x, ctr.y, { size: areaSize, color: COLORS.green, alpha: smoothstep(0.05, 0.3, lt), glow: 10, reveal: 1 });

    if (pc.ur >= 1) {
      indicateShape(ctx, { type: 'poly', pts: out(g.stripB) }, 0.1 + seg(lt, 3.35, 3.8, Ease.outCubic) * 0.9, { color: COLORS.green, width: 3, grow: 0.02, rate: 1.2 });
    }
  } else {
    /* ----------------------- Scene 5：严丝合缝 + 结论公式 ---------------------- */
    const sqCw = out(g.sqC);
    // 大正方形底
    fillPoly(ctx, sqCw, COLORS.cyan, 0.06);
    strokePoly(ctx, sqCw, { u: 1, color: COLORS.cyan, width: lw + 0.6, glow: 18 });
    // 两块拼图
    fillPoly(ctx, out(g.stripA), COLORS.gold, 0.3);
    strokePoly(ctx, out(g.stripA), { u: 1, color: COLORS.gold, width: lw + 0.3, glow: 14 });
    fillPoly(ctx, out(g.stripB), COLORS.green, 0.27);
    strokePoly(ctx, out(g.stripB), { u: 1, color: COLORS.green, width: lw + 0.3, glow: 14 });
    // 拼缝
    strokePoly(ctx, out([g.D, g.M]), { u: 1, color: '#f5fbff', width: 2.2, glow: 6, alpha: 0.55 });
    // 三角形
    fillPoly(ctx, out([g.C, g.B, g.A]), COLORS.coral, 0.1);
    strokePoly(ctx, out([g.C, g.B]), { u: 1, color: COLORS.gold, width: lw + 0.4, glow: 12 });
    strokePoly(ctx, out([g.B, g.A]), { u: 1, color: COLORS.cyan, width: lw + 0.4, glow: 12 });
    strokePoly(ctx, out([g.A, g.C]), { u: 1, color: COLORS.green, width: lw + 0.4, glow: 12 });
    const pC = map(g.C), pB = map(g.B), pA = map(g.A);
    drawRightAngleMark(ctx, pC, vSub(pB, pC), vSub(pA, pC), env.portrait ? 17 : 13, COLORS.white, { u: 1, width: 2.1, glow: 4, alpha: 0.8 });

    // 面积标签
    const ctrSA = map(pythCentroid([g.B, g.Q, g.M, g.D]));
    const ctrSB = map(pythCentroid([g.A, g.P, g.M, g.D]));
    drawMathCentered(ctx, 'a^2', ctrSA.x, ctrSA.y, { size: areaSize, color: COLORS.gold, glow: 10, reveal: 1 });
    drawMathCentered(ctx, 'b^2', ctrSB.x, ctrSB.y, { size: areaSize, color: COLORS.green, glow: 10, reveal: 1 });
    pythSideLabels(ctx, env, g, map, 1, 1);

    // 依次高亮：a² 块 → b² 块 → 整个大正方形
    const uHlA = seg(lt, 0.15, 1.05, Ease.outCubic);
    const uHlB = seg(lt, 0.65, 1.55, Ease.outCubic);
    const uHlAll = seg(lt, 1.35, 2.3, Ease.outCubic);
    if (uHlA > 0 && lt < 1.7) indicateShape(ctx, { type: 'poly', pts: out(g.stripA) }, uHlA, { color: COLORS.gold, width: 3.2, grow: 0.035, rate: 1.35 });
    if (uHlB > 0 && lt < 2.1) indicateShape(ctx, { type: 'poly', pts: out(g.stripB) }, uHlB, { color: COLORS.gold, width: 3.2, grow: 0.035, rate: 1.35 });
    if (uHlAll > 0) indicateShape(ctx, { type: 'poly', pts: sqCw }, uHlAll, { color: COLORS.gold, width: 3.4, grow: 0.028, rate: 1.05 });

    // 扫过整个大正方形的柔光
    const sh = seg(lt, 2.45, 3.45, Ease.inOutCubic);
    if (sh > 0 && sh < 1) {
      ctx.save();
      tracePath(ctx, sqCw, true);
      ctx.clip();
      const bb = polyBounds(sqCw);
      const gx = lerp(bb.minX - 140, bb.maxX + 140, sh);
      const grd = ctx.createLinearGradient(gx - 110, 0, gx + 110, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.5, 'rgba(255,244,214,0.2)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(bb.minX, bb.minY, bb.w, bb.h);
      ctx.restore();
    }
  }

  pythDrawFormula(ctx, env, g, idx, lt);
  pythDrawHud(ctx, env, g, idx, lt);
}

const PYTHAGORAS_FILM = {
  id: 'pythagoras',
  index: 1,
  title: '勾股定理的动态剪切证明',
  short: '勾股定理',
  en: 'PYTHAGOREAN THEOREM · SHEAR PROOF',
  code: 'FILM 01',
  hue: '#ffd166',
  defaultParams: { a: 3, b: 4 },
  sceneDefs() {
    return [
      {
        id: 'p1', title: '构造三边正方形', duration: 3.4,
        subtitle: '以直角三角形三条边为边长，向外各作一个发光的正方形：a²、b² 与 c²。'
      },
      {
        id: 'p2', title: '辅助线：垂线分割大正方形', duration: 3.2,
        subtitle: '从直角顶点向斜边作垂线并延长：斜边上的大正方形恰好被分成面积为 a² 与 b² 的两个矩形。'
      },
      {
        id: 'p3', title: 'a² 的等底等高剪切', duration: 3.8,
        subtitle: '先把 a² 正方形沿底边平行剪切，再沿长为 c 的斜边剪切——等底等高，面积始终不变。'
      },
      {
        id: 'p4', title: 'b² 的等底等高剪切', duration: 3.8,
        subtitle: 'b² 正方形也经历两次平行剪切变形，再旋转 2φ 的角度，飞入大正方形的另一侧。'
      },
      {
        id: 'p5', title: '严丝合缝：a² + b² = c²', duration: 3.8,
        subtitle: '两块拼图严丝合缝地填满斜边大正方形——所以 a² + b² = c²，勾股定理得证。'
      }
    ];
  },
  /** 面板与测试用的实时数学事实 */
  facts(params) {
    const a = clamp(Number(params.a) || 3, 0.5, 12);
    const b = clamp(Number(params.b) || 4, 0.5, 12);
    const c2 = a * a + b * b;
    const c = Math.sqrt(c2);
    return {
      a, b, c, c2,
      a2: a * a, b2: b * b,
      text: `${fmtNum(a * a)} + ${fmtNum(b * b)} = ${fmtNum(c2)}`,
      cText: `c = ${fmtNum(c, 3)}`
    };
  },
  draw: pythDraw
};