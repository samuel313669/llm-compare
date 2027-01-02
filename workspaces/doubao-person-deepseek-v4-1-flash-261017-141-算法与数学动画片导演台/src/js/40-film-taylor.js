/* ============================================================================
 * MathAnim Studio · 40-film-taylor
 * 影片 03：《泰勒级数：用多项式逼近 sin x》
 *   Scene 1  intro：sin x 曲线 + 无穷级数目标
 *   Scene 2+ 按 maxOrder ∈ {3,5,7,9,11} 决定出现 1,3,5,7,9,11 阶逐幕：
 *            每次加入 ±x^k/k! 一项 → 新多项式从原点向两侧铺开贴合，
 *            旧多项式虚线保留，误差区域 / 误差竖线实时显示
 *   Scene N  finale：最佳多项式 + 拟合误差 < 0.1 的贴合区间高亮 + 余项上界
 * 所有误差、贴合半径、余项上界都随 maxOrder 实时重算。
 * ========================================================================== */

const TAYLOR_ORDERS = [1, 3, 5, 7, 9, 11];

function taylorParams(params) {
  const p = params || {};
  let m = Math.round(Number(p.maxOrder));
  if (!isFinite(m)) m = 9;
  if (TAYLOR_ORDERS.indexOf(m) < 0) {
    // 取不超过给定值的最大合法阶数（至少 3）
    let best = 3;
    for (const o of TAYLOR_ORDERS) if (o <= m) best = o;
    m = best;
  }
  return { maxOrder: m };
}

function taylorFactorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function taylorTerms(order) {
  const arr = [];
  for (let k = 1; k <= order; k += 2) {
    const sign = (((k - 1) / 2) % 2 === 0) ? 1 : -1;
    arr.push({ k, sign, coef: sign / taylorFactorial(k) });
  }
  return arr;
}

/** 计算 sin x 的麦克劳林多项式 P_order(x)（order 为奇数） */
function taylorEval(order, x) {
  if (!(order > 0)) return 0;
  let s = 0;
  let xp = x;
  const x2 = x * x;
  for (let k = 1; k <= order; k += 2) {
    const sign = (((k - 1) / 2) % 2 === 0) ? 1 : -1;
    s += sign * xp / taylorFactorial(k);
    xp *= x2;
  }
  return s;
}

function taylorSeries(params) {
  const P = taylorParams(params);
  const orders = TAYLOR_ORDERS.filter((n) => n <= P.maxOrder);
  return { maxOrder: P.maxOrder, orders };
}

/** 从幕 id 反解出当前多项式的阶数（引擎 resolveScenes 只保留 id/title/duration/subtitle） */
function taylorSceneOrder(sceneId, maxOrder) {
  if (sceneId === 't_intro') return { kind: 'intro', order: 0 };
  if (sceneId === 't_finale') return { kind: 'finale', order: maxOrder };
  const m = /^t_n(\d+)$/.exec(sceneId || '');
  if (m) return { kind: 'order', order: clamp(parseInt(m[1], 10), 1, maxOrder) };
  return { kind: 'order', order: 1 };
}

/** 误差首次超过 tol 的半径：连续贴合区间 |x| ≤ r */
function taylorFitRadius(order, tol) {
  if (!(order > 0)) return 0;
  const eps = tol === undefined ? 0.1 : tol;
  let r = 0;
  for (let x = 0.02; x <= 7.0; x += 0.02) {
    const err = Math.abs(Math.sin(x) - taylorEval(order, x));
    if (err > eps) break;
    r = x;
  }
  return r;
}

function taylorErrors(order) {
  if (!(order > 0)) return null;
  const r2 = Math.abs(Math.sin(2) - taylorEval(order, 2));
  const rPi = Math.abs(Math.sin(Math.PI) - taylorEval(order, Math.PI));
  const bound2 = Math.pow(2, order + 1) / taylorFactorial(order + 1);
  return { r2, rPi, bound2 };
}

function taylorErrTex(v) {
  if (!(v > 0)) return '0';
  if (v < 0.001) {
    const s = v.toExponential(1);
    const parts = s.split('e');
    const exp = parseInt(parts[1], 10);
    return `${parts[0]} \\times 10^{${exp}}`;
  }
  return fmtNum(v, 4);
}

function taylorCoefStr(coef) {
  const a = Math.abs(coef);
  const sign = coef < 0 ? '−' : '+';
  if (a >= 0.001) return sign + fmtNum(a, 5);
  return sign + a.toExponential(2).replace('e-', 'e−');
}

/* --------------------------------- 坐标系 --------------------------------- */
function taylorView(env) {
  const portrait = env.portrait;
  const xMax = 7.2;
  const yMax = 2.65;
  if (portrait) {
    const clip = { x: 14, y: 300, w: env.W - 28, h: 560 };
    const origin = { x: env.W / 2, y: clip.y + clip.h / 2 };
    return {
      clip, origin, xMax, yMax, portrait,
      sx: (clip.w / 2 - 10) / xMax,
      sy: (clip.h / 2 - 10) / yMax
    };
  }
  const clip = { x: 62, y: 96, w: 1034, h: 656 };
  const origin = { x: clip.x + clip.w / 2, y: clip.y + clip.h / 2 };
  return {
    clip, origin, xMax, yMax, portrait,
    sx: (clip.w / 2 - 16) / xMax,
    sy: (clip.h / 2 - 12) / yMax
  };
}

function taylorMap(view, x, y) {
  return { x: view.origin.x + x * view.sx, y: view.origin.y - y * view.sy };
}

function taylorSample(view, fn, xFrom, xTo, n, clampY) {
  const pts = [];
  const lim = clampY === undefined ? 5 : clampY;
  for (let i = 0; i <= n; i++) {
    const x = xFrom + (xTo - xFrom) * (i / n);
    const y = clamp(fn(x), -lim, lim);
    pts.push(taylorMap(view, x, y));
  }
  return pts;
}

function taylorDrawGrid(ctx, env, view, alpha) {
  if (alpha <= 0.003) return;
  const { clip, origin, sx, sy } = view;
  const portrait = view.portrait;
  ctx.save();
  roundRectPath(ctx, clip.x, clip.y, clip.w, clip.h, 24);
  ctx.clip();
  const bg = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, Math.max(clip.w, clip.h) * 0.55);
  bg.addColorStop(0, 'rgba(34,26,62,0.30)');
  bg.addColorStop(1, 'rgba(8,12,20,0.0)');
  ctx.fillStyle = bg;
  ctx.fillRect(clip.x, clip.y, clip.w, clip.h);

  // 横向网格
  const hGrid = new Path2D();
  for (let k = -2; k <= 2; k++) {
    if (k === 0) continue;
    const y = origin.y - k * sy;
    hGrid.moveTo(clip.x, y);
    hGrid.lineTo(clip.x + clip.w, y);
  }
  for (const k of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
    const y = origin.y - k * sy;
    if (y < clip.y + 4 || y > clip.y + clip.h - 4) continue;
    hGrid.moveTo(clip.x, y);
    hGrid.lineTo(clip.x + clip.w, y);
  }
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = rgba(COLORS.violet, 0.11 * alpha);
  ctx.stroke(hGrid);

  // 纵向网格：每 π/2 一条
  const vGrid = new Path2D();
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const x = origin.x + k * (PI / 2) * sx;
    vGrid.moveTo(x, clip.y);
    vGrid.lineTo(x, clip.y + clip.h);
  }
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = rgba(COLORS.cyan, 0.12 * alpha);
  ctx.stroke(vGrid);

  // 坐标轴
  strokePoly(ctx, [{ x: clip.x, y: origin.y }, { x: clip.x + clip.w, y: origin.y }], { u: 1, color: COLORS.cyan, width: 2.0, glow: 8, alpha: 0.55 * alpha });
  strokePoly(ctx, [{ x: origin.x, y: clip.y }, { x: origin.x, y: clip.y + clip.h }], { u: 1, color: COLORS.cyan, width: 2.0, glow: 8, alpha: 0.55 * alpha });

  // π/2 刻度标签
  const tickSize = portrait ? 16 : 16;
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const x = origin.x + k * (PI / 2) * sx;
    const yTick = origin.y;
    ctx.strokeStyle = rgba(COLORS.cyan, 0.55 * alpha);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, yTick - 4);
    ctx.lineTo(x, yTick + 4);
    ctx.stroke();
    let src;
    if (k === 2) src = '\\pi';
    else if (k === -2) src = '-\\pi';
    else if (k === 4) src = '2\\pi';
    else if (k === -4) src = '-2\\pi';
    else if (k === 1) src = '\\frac{\\pi}{2}';
    else if (k === -1) src = '-\\frac{\\pi}{2}';
    else if (k === 3) src = '\\frac{3\\pi}{2}';
    else src = '-\\frac{3\\pi}{2}';
    drawMathCentered(ctx, src, x, yTick + 24, { size: tickSize, color: rgba(COLORS.soft, 0.72), alpha, glow: 0, reveal: 1 });
  }
  // y 轴刻度
  for (const k of [-2, -1, 1, 2]) {
    const y = origin.y - k * sy;
    drawText(ctx, k < 0 ? `−${-k}` : `${k}`, origin.x - 14, y, { size: portrait ? 19 : 16, kind: 'mono', weight: 500, color: rgba(COLORS.soft, 0.62), align: 'right', baseline: 'middle', alpha });
  }
  drawText(ctx, 'O', origin.x - 12, origin.y + 16, { size: portrait ? 22 : 17, kind: 'math', italic: true, color: rgba(COLORS.soft, 0.72), align: 'right', baseline: 'middle', alpha });
  ctx.restore();
}

function taylorDrawLegend(ctx, env, view, order, kind, lt) {
  const items = [{ src: '\\sin x', color: COLORS.cyan }];
  if (order > 0) {
    items.push({ src: `P_{${order}}(x)`, color: COLORS.gold });
    items.push({ src: `|R_{${order}}|`, color: COLORS.coral });
  }
  const size = view.portrait ? 23 : 20;
  let x = view.clip.x + 26;
  const cy = view.clip.y + (view.portrait ? 28 : 26);
  const alpha = smoothstep(0.02, 0.4, lt);
  items.forEach((it) => {
    drawDot(ctx, x + 5, cy, 4.6, it.color, { glow: 8, alpha });
    x += 18;
    drawMathCentered(ctx, it.src, x + mathWidth(it.src, size) / 2, cy, { size, color: it.color, alpha: 0.95 * alpha, glow: 4, reveal: 1 });
    x += mathWidth(it.src, size) + 22;
  });
}

/* --------------------------------- 右侧/底部面板 --------------------------- */
function taylorFormulaTokens(order, kind, maxOrder, size) {
  const isIntro = kind === 'intro';
  const toks = [];
  const terms = isIntro ? taylorTerms(maxOrder) : taylorTerms(order);
  const newK = kind === 'order' ? order : 0;
  toks.push({ src: isIntro ? '\\sin x =' : `P_{${order}}(x) =`, color: isIntro ? COLORS.cyan : COLORS.soft, gapEm: 0.5 });
  terms.forEach((tm) => {
    const isNew = tm.k === newK;
    const color = isIntro ? COLORS.cyan : (kind === 'finale' ? COLORS.gold : COLORS.gold);
    if (tm.k === 1) {
      toks.push({ src: 'x', color, gapEm: 0.28, isTerm: true, k: 1, isNew, alpha: isNew ? 1 : 0.86 });
    } else {
      toks.push({ src: tm.sign > 0 ? '+' : '-', color: isIntro ? rgba(COLORS.cyan, 0.85) : rgba(COLORS.gold, 0.85), gapEm: 0.24, isSign: true });
      toks.push({ src: `\\frac{x^${tm.k}}{${tm.k}!}`, color, gapEm: 0.3, isTerm: true, k: tm.k, isNew, alpha: isNew ? 1 : 0.86 });
    }
  });
  if (isIntro) {
    toks.push({ src: '+', color: COLORS.soft, gapEm: 0.26, isSign: true });
    toks.push({ src: '\\cdots', color: COLORS.muted, gapEm: 0 });
  }
  return toks;
}

function taylorLayoutTokens(tokens, size, maxW) {
  const placed = [];
  let x = 0;
  let line = 0;
  for (const t of tokens) {
    const w = mathWidth(t.src, size);
    if (x > 0 && x + w > maxW) {
      line++;
      x = 0;
    }
    placed.push({ ...t, x, line, w });
    x += w + (t.gapEm || 0) * size;
  }
  return placed;
}

function taylorDrawFormulaTokens(ctx, tokens, x0, baseline0, size, lineH, maxW, opts = {}) {
  const placed = taylorLayoutTokens(tokens, size, maxW);
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  const pulse = 0.5 + 0.5 * Math.sin((opts.lt || 0) * TAU * 1.05);
  const newReveal = opts.newReveal === undefined ? 1 : opts.newReveal;
  // 新项底光胶囊
  placed.forEach((p) => {
    if (!p.isNew) return;
    const a = (newReveal > 0.02 ? 1 : 0) * alpha;
    if (a <= 0.003) return;
    fillRoundRect(ctx, x0 + p.x - 6, baseline0 + p.line * lineH - size * 1.02, p.w + 12, size * 1.86, 11,
      rgba(COLORS.gold, 0.09 + 0.06 * pulse), rgba(COLORS.gold, 0.34 + 0.26 * pulse), 1.4, a);
  });
  placed.forEach((p, i) => {
    const px = x0 + p.x;
    const by = baseline0 + p.line * lineH;
    let rev = 1;
    let a = (p.alpha === undefined ? 1 : p.alpha) * alpha;
    if (p.isNew) {
      rev = newReveal;
      a = alpha;
    } else if (opts.seqU !== undefined) {
      const n = placed.length;
      const t0 = (i / n) * 0.68;
      rev = seg(opts.seqU, t0, t0 + 0.32, Ease.outCubic);
      a = alpha * 0.94;
    }
    if (rev <= 0.004 || a <= 0.004) return;
    drawMath(ctx, p.src, px, by, {
      size, color: p.color, align: 'left', alpha: a, reveal: rev, glow: p.isNew ? 8 : (opts.glow === undefined ? 3 : opts.glow)
    });
  });
  const lastLine = placed.length ? placed[placed.length - 1].line : 0;
  return { lines: lastLine + 1, placed };
}

function taylorDrawLedger(ctx, x0, yTop, width, maxOrder, curOrder, kind, lt, compact) {
  const rowH = compact ? 31 : 28;
  const size = compact ? 19 : 18;
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 1.05);
  const terms = taylorTerms(maxOrder);
  const labelSize = compact ? 15 : 14;
  drawText(ctx, '逐项账本 · 系数 = ± 1/k!', x0, yTop, { size: labelSize, weight: 700, color: rgba(COLORS.violet, 0.88), align: 'left', letterSpacing: 0.3 });
  terms.forEach((tm, i) => {
    const cy = yTop + (compact ? 30 : 26) + i * rowH;
    const active = curOrder > 0 && tm.k <= curOrder;
    const isNew = kind === 'order' && tm.k === curOrder;
    const a = isNew ? 1 : active ? 0.86 : 0.26;
    if (isNew) {
      fillRoundRect(ctx, x0 - 6, cy - rowH * 0.42, width + 12, rowH * 0.86, 9, rgba(COLORS.gold, 0.1 + 0.07 * pulse), rgba(COLORS.gold, 0.4 + 0.25 * pulse), 1.3, 1);
    }
    drawDot(ctx, x0 + 6, cy, 3.4, active ? (isNew ? COLORS.gold : rgba(COLORS.gold, 0.85)) : rgba(COLORS.muted, 0.5), { glow: isNew ? 8 : 0, alpha: 1 });
    let src;
    if (tm.k === 1) src = 'x';
    else src = `${tm.sign > 0 ? '+' : '-'}x^${tm.k}/${tm.k}!`;
    drawMathCentered(ctx, src, x0 + 26 + mathWidth(src, size) / 2, cy, {
      size, color: isNew ? COLORS.gold : COLORS.gold, alpha: a, glow: isNew ? 7 : 2, reveal: 1
    });
    drawText(ctx, taylorCoefStr(tm.coef), x0 + width, cy, {
      size: compact ? 14 : 13, kind: 'mono', weight: 500,
      color: isNew ? rgba(COLORS.gold, 0.95) : rgba(COLORS.soft, active ? 0.72 : 0.3),
      align: 'right', baseline: 'middle'
    });
  });
}

function taylorDrawPanel(ctx, env, info) {
  const { maxOrder, orders, kind, order, lt, err } = info;
  const portrait = env.portrait;
  if (!portrait) {
    const x = 1118, y = 96, w = 446, h = 664;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.violet });
    drawText(ctx, '泰勒多项式 · TAYLOR SERIES', x + 22, y + 30, { size: 15, weight: 700, color: rgba(COLORS.violet, 0.95), align: 'left', letterSpacing: 0.7 });
    drawMath(ctx, 'f(x) = \\sin x', x + 22, y + 70, { size: 26, color: COLORS.cyan, glow: 4 });
    drawText(ctx, `max n = ${maxOrder}`, x + w - 22, y + 66, { size: 13, kind: 'mono', weight: 500, color: rgba(COLORS.muted, 0.85), align: 'right' });
    taylorPanelLine(ctx, x + 22, y + 86, w - 44, 0.22);

    drawText(ctx, kind === 'intro' ? '目标级数 · 逐项匹配导数' : '当前展开式', x + 22, y + 112, { size: 14, weight: 600, color: rgba(COLORS.soft, 0.78), align: 'left' });
    drawText(ctx, order > 0 ? `n = ${order}` : 'n → ∞', x + w - 22, y + 112, { size: 15, kind: 'mono', weight: 700, color: rgba(COLORS.violet, 0.95), align: 'right' });

    const tokens = taylorFormulaTokens(order, kind, maxOrder, 22);
    const seqU = kind === 'intro' ? seg(lt, 0.55, 2.7, Ease.outCubic) : undefined;
    const newReveal = kind === 'order' ? seg(lt, 0.35, 1.0, Ease.outCubic) : 1;
    taylorDrawFormulaTokens(ctx, tokens, x + 24, y + 152, 22, 41, w - 48, {
      lt, seqU, newReveal, oldAlpha: kind === 'order' ? 0.95 : 1, glow: kind === 'finale' ? 6 : 4
    });
    taylorPanelLine(ctx, x + 22, y + 274, w - 44, 0.2);

    // 误差余项
    drawText(ctx, '误差余项 · ERROR & REMAINDER', x + 22, y + 300, { size: 14, weight: 700, color: rgba(COLORS.coral, 0.88), align: 'left', letterSpacing: 0.5 });
    if (kind === 'intro') {
      drawMath(ctx, 'R(x) = \\sin x - P(x)', x + 22, y + 338, { size: 21, color: COLORS.soft, alpha: 0.9 });
      drawText(ctx, '每加入一项，就多匹配一阶导数；', x + 22, y + 372, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.82), align: 'left' });
      drawText(ctx, '阶数越高，误差越小、贴合区间越宽。', x + 22, y + 400, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.82), align: 'left' });
    } else {
      const e = taylorErrors(order);
      drawMath(ctx, `|R_{${order}}(2)| = ${taylorErrTex(e.r2)}`, x + 22, y + 338, { size: 21, color: COLORS.coral, glow: 3 });
      drawMath(ctx, `|R_{${order}}(\\pi)| = ${taylorErrTex(e.rPi)}`, x + 22, y + 370, { size: 21, color: COLORS.coral, glow: 3 });
      drawMath(ctx, `|R_{${order}}(2)| \\le ${taylorErrTex(e.bound2)}`, x + 22, y + 404, { size: 18, color: rgba(COLORS.violet, 0.95), glow: 2 });
    }
    taylorPanelLine(ctx, x + 22, y + 424, w - 44, 0.2);
    taylorDrawLedger(ctx, x + 26, y + 452, w - 54, maxOrder, order, kind, lt, false);
  } else {
    const x = 44, y = 874, w = 812, h = 464;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.violet });
    drawText(ctx, '泰勒多项式 · TAYLOR SERIES', x + 26, y + 29, { size: 15, weight: 700, color: rgba(COLORS.violet, 0.95), align: 'left', letterSpacing: 0.7 });
    drawMath(ctx, 'f(x) = \\sin x', x + 26, y + 70, { size: 25, color: COLORS.cyan, glow: 4 });
    drawText(ctx, order > 0 ? `n = ${order}  /  max ${maxOrder}` : `max n = ${maxOrder}`, x + w - 26, y + 64, { size: 16, kind: 'mono', weight: 600, color: rgba(COLORS.violet, 0.95), align: 'right' });

    const tokens = taylorFormulaTokens(order, kind, maxOrder, 24);
    const seqU = kind === 'intro' ? seg(lt, 0.55, 2.7, Ease.outCubic) : undefined;
    const newReveal = kind === 'order' ? seg(lt, 0.35, 1.0, Ease.outCubic) : 1;
    taylorDrawFormulaTokens(ctx, tokens, x + 28, y + 112, 24, 42, w - 56, {
      lt, seqU, newReveal, oldAlpha: kind === 'order' ? 0.95 : 1, glow: kind === 'finale' ? 6 : 4
    });
    taylorPanelLine(ctx, x + 26, y + 168, w - 52, 0.2);
    // 左：误差
    drawText(ctx, '误差余项 · ERROR & REMAINDER', x + 26, y + 194, { size: 14, weight: 700, color: rgba(COLORS.coral, 0.88), align: 'left', letterSpacing: 0.4 });
    if (kind === 'intro') {
      drawMath(ctx, 'R(x) = \\sin x - P(x)', x + 26, y + 232, { size: 21, color: COLORS.soft, alpha: 0.9 });
      drawText(ctx, '每加入一项，就多匹配一阶导数；', x + 26, y + 266, { size: 18, weight: 500, color: rgba(COLORS.soft, 0.82), align: 'left' });
      drawText(ctx, '阶数越高，误差越小、贴合区间越宽。', x + 26, y + 298, { size: 18, weight: 500, color: rgba(COLORS.soft, 0.82), align: 'left' });
    } else {
      const e = taylorErrors(order);
      drawMath(ctx, `|R_{${order}}(2)| = ${taylorErrTex(e.r2)}`, x + 26, y + 232, { size: 21, color: COLORS.coral, glow: 3 });
      drawMath(ctx, `|R_{${order}}(\\pi)| = ${taylorErrTex(e.rPi)}`, x + 26, y + 266, { size: 21, color: COLORS.coral, glow: 3 });
      drawMath(ctx, `|R_{${order}}(2)| \\le ${taylorErrTex(e.bound2)}`, x + 26, y + 302, { size: 18, color: rgba(COLORS.violet, 0.95), glow: 2 });
    }
    // 竖分隔线
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 418, y + 188);
    ctx.lineTo(x + 418, y + 400);
    ctx.stroke();
    ctx.restore();
    // 右：逐项账本
    taylorDrawLedger(ctx, x + 444, y + 194, w - 444 - 28, maxOrder, order, kind, lt, true);
  }
}

function taylorPanelLine(ctx, x, y, w, alpha) {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.15, `rgba(255,255,255,${alpha})`);
  g.addColorStop(0.85, `rgba(255,255,255,${alpha})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

/* --------------------------------- 主绘制 --------------------------------- */
function taylorDraw(ctx, env, st) {
  const series = taylorSeries(st.params);
  const maxOrder = series.maxOrder;
  const sid = st.scene && st.scene.id;
  const so = taylorSceneOrder(sid, maxOrder);
  const kind = so.kind;
  const order = so.order;
  const prevOrder = order > 1 ? order - 2 : 0;
  const view = taylorView(env);
  const { clip, origin } = view;
  const lt = st.lt;
  const portrait = env.portrait;
  const errInfo = taylorErrors(order);

  // 1) 坐标网格
  const gridA = smoothstep(0, 0.55, lt);
  taylorDrawGrid(ctx, env, view, gridA);

  // 2) 曲线绘制（全部裁剪在绘图区内）
  ctx.save();
  roundRectPath(ctx, clip.x, clip.y, clip.w, clip.h, 24);
  ctx.clip();

  // sin x 基础曲线
  const sinRight = taylorSample(view, Math.sin, 0, view.xMax, 110, 5);
  const sinLeft = taylorSample(view, Math.sin, 0, -view.xMax, 110, 5);
  const uSin = kind === 'intro' ? seg(lt, 0.2, 1.55, Ease.inOutCubic) : 1;
  fillPoly(ctx, taylorSample(view, Math.sin, -view.xMax, view.xMax, 160, 5), COLORS.cyan, 0.045 * uSin);
  strokePoly(ctx, sinRight, { u: uSin, color: COLORS.cyan, width: portrait ? 4.0 : 3.6, glow: 18 });
  strokePoly(ctx, sinLeft, { u: uSin, color: COLORS.cyan, width: portrait ? 4.0 : 3.6, glow: 18 });

  if (order > 0) {
    const polyFn = (x) => taylorEval(order, x);
    // 上一阶多项式虚影
    if (kind === 'order' && prevOrder > 0) {
      const ghost = taylorSample(view, (x) => taylorEval(prevOrder, x), -view.xMax, view.xMax, 200, 5);
      strokePoly(ctx, ghost, { u: 1, color: '#dce7f5', width: 2.0, glow: 0, alpha: 0.34, dash: [6, 6] });
    }
    // 新多项式曲线
    const uPoly = kind === 'order' ? seg(lt, 0.1, 1.18, Ease.inOutCubic) : 1;
    const polyRight = taylorSample(view, polyFn, 0, view.xMax, 110, 5);
    const polyLeft = taylorSample(view, polyFn, 0, -view.xMax, 110, 5);
    strokePoly(ctx, polyRight, { u: uPoly, color: COLORS.gold, width: portrait ? 4.2 : 3.8, glow: 20 });
    strokePoly(ctx, polyLeft, { u: uPoly, color: COLORS.gold, width: portrait ? 4.2 : 3.8, glow: 20 });

    // 误差带 & 误差竖线
    const errA = kind === 'finale' ? 1 : seg(lt, 0.9, 1.45, Ease.outCubic);
    if (errA > 0.01) {
      const nFill = 200;
      const fPts = [];
      const pPts = [];
      for (let i = 0; i <= nFill; i++) {
        const x = -view.xMax * 0.985 + (i / nFill) * view.xMax * 1.97;
        fPts.push(taylorMap(view, x, clamp(Math.sin(x), -2.8, 2.8)));
        pPts.push(taylorMap(view, x, clamp(polyFn(x), -2.8, 2.8)));
      }
      const band = fPts.concat(pPts.slice().reverse());
      fillPoly(ctx, band, COLORS.coral, 0.105 * errA);
      // 误差竖线
      const bars = new Path2D();
      for (let xi = -6.8; xi <= 6.8001; xi += 0.4) {
        const yf = clamp(Math.sin(xi), -2.55, 2.55);
        const yp = clamp(polyFn(xi), -2.55, 2.55);
        if (Math.abs(yp - yf) < 0.012) continue;
        const a = taylorMap(view, xi, yf);
        const b = taylorMap(view, xi, yp);
        bars.moveTo(a.x, a.y);
        bars.lineTo(b.x, b.y);
      }
      ctx.save();
      ctx.strokeStyle = rgba(COLORS.coral, 0.55 * errA);
      ctx.lineWidth = portrait ? 1.7 : 1.4;
      ctx.lineCap = 'round';
      ctx.stroke(bars);
      ctx.restore();
    }

    // 原点匹配点
    const dotA = kind === 'order' ? smoothstep(0.55, 1.0, lt) : 1;
    drawDot(ctx, origin.x, origin.y, 5.4, COLORS.gold, { glow: 14, alpha: dotA });
  } else {
    drawDot(ctx, origin.x, origin.y, 5, COLORS.cyan, { glow: 12, alpha: smoothstep(0.2, 0.8, lt) });
  }

  // 3) 终幕：贴合区间高亮
  if (kind === 'finale') {
    const rFit = Math.max(0.15, taylorFitRadius(order, 0.1));
    const uBand = seg(lt, 0.6, 1.65, Ease.inOutCubic);
    const rw = rFit * uBand;
    if (rw > 0.01) {
      const xL = origin.x - rw * view.sx;
      const xR = origin.x + rw * view.sx;
      ctx.save();
      const g = ctx.createLinearGradient(xL, 0, xR, 0);
      g.addColorStop(0, rgba(COLORS.green, 0.03));
      g.addColorStop(0.5, rgba(COLORS.green, 0.13));
      g.addColorStop(1, rgba(COLORS.green, 0.03));
      ctx.fillStyle = g;
      ctx.fillRect(xL, clip.y + 6, xR - xL, clip.h - 12);
      ctx.restore();
      strokePoly(ctx, [{ x: xL, y: clip.y + 60 }, { x: xL, y: clip.y + clip.h - 12 }], { u: 1, color: COLORS.green, width: 2.0, glow: 8, alpha: 0.65, dash: [6, 7] });
      strokePoly(ctx, [{ x: xR, y: clip.y + 60 }, { x: xR, y: clip.y + clip.h - 12 }], { u: 1, color: COLORS.green, width: 2.0, glow: 8, alpha: 0.65, dash: [6, 7] });
    }
    drawDot(ctx, origin.x, origin.y, 6.2, COLORS.gold, { glow: 16 });
  }

  ctx.restore(); // 解除绘图区裁剪

  // 4) 图内图例 / 标签 / 贴合区间胶囊
  taylorDrawLegend(ctx, env, view, order, kind, lt);
  // sin 曲线标签
  const sinLabA = smoothstep(0.7, 1.3, lt) * (kind === 'intro' ? 1 : 0.9);
  const sinLabPos = taylorMap(view, -4.45, 1.58);
  drawMathCentered(ctx, '\\sin x', sinLabPos.x, sinLabPos.y, { size: portrait ? 28 : 23, color: COLORS.cyan, alpha: sinLabA, glow: 6, reveal: 1 });

  if (kind === 'finale') {
    const rFit = Math.max(0.15, taylorFitRadius(order, 0.1));
    const aChip = smoothstep(0.85, 1.35, lt);
    const cy = clip.y + clip.h - (portrait ? 30 : 25);
    drawChip(ctx, origin.x, cy, `贴合区间 |x| ≤ ${fmtNum(rFit, 2)} · |误差| < 0.1`, {
      size: portrait ? 22 : 18, accent: COLORS.green, color: '#d7f8e4', alpha: aChip, borderAlpha: 0.5, fill: 'rgba(8,16,14,0.82)'
    });
    const uPulse = seg(lt, 1.9, 3.7, Ease.linear);
    if (uPulse > 0) {
      const xL = origin.x - rFit * view.sx;
      const wBand = rFit * 2 * view.sx;
      indicateShape(ctx, {
        type: 'rect', x: xL, y: clip.y + 58, w: wBand, h: clip.h - 70, r: 18
      }, 0.12 + seg(lt, 1.9, 3.4, Ease.outCubic) * 0.88, { color: COLORS.green, width: 2.6, grow: 0.015, rate: 1.2, fill: false });
    }
  }

  // 原点匹配脉冲（逐阶幕）
  if (kind === 'order') {
    const uP = seg(lt, 0.95, 2.0, Ease.outCubic);
    if (uP > 0.01) {
      indicateShape(ctx, { type: 'circle', x: origin.x, y: origin.y, r: portrait ? 17 : 14 }, uP, { color: COLORS.gold, width: 2.4, grow: 0.18, rate: 1.3, fill: false });
    }
  }
  // 终幕：引导注视远离原点的误差竖线
  if (kind === 'finale' && order > 0) {
    const xProbe = 4.55;
    const yf = Math.sin(xProbe);
    const yp = clamp(taylorEval(order, xProbe), -2.5, 2.5);
    const aP = smoothstep(1.15, 1.8, lt);
    if (aP > 0.01 && Math.abs(yp - yf) > 0.08) {
      const p1 = taylorMap(view, xProbe, yf);
      const p2 = taylorMap(view, xProbe, yp);
      const midY = (p1.y + p2.y) / 2;
      const tx = clamp(p1.x + (portrait ? 12 : 20), clip.x + 110, clip.x + clip.w - 110);
      taylorMathTag(ctx, `R_{${order}}(4.55) = ${taylorErrTex(Math.abs(Math.sin(xProbe) - taylorEval(order, xProbe)))}`, tx, clamp(midY, clip.y + 50, clip.y + clip.h - 110), {
        size: portrait ? 22 : 18, color: COLORS.coral, alpha: aP, padX: 12, fill: 'rgba(20,8,12,0.82)'
      });
    }
  }

  // 5) 面板
  taylorDrawPanel(ctx, env, { maxOrder, orders: series.orders, kind, order, lt, err: errInfo });
}

function taylorMathTag(ctx, src, cx, cy, opts = {}) {
  const size = opts.size || 20;
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0.003) return;
  const color = opts.color || COLORS.coral;
  const L = mathLayout(src, size);
  const w = L.w + (opts.padX === undefined ? 20 : opts.padX) * 2;
  const h = size * 1.5;
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillRoundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2, opts.fill || 'rgba(8,12,20,0.8)', rgba(color, 0.45), 1.2);
  drawMathCentered(ctx, src, cx, cy, { size, color, alpha: 1, glow: 4, reveal: 1 });
  ctx.restore();
}

const TAYLOR_FILM = {
  id: 'taylor',
  index: 3,
  title: '泰勒级数：用多项式逼近 sin x',
  short: '泰勒级数',
  en: 'TAYLOR SERIES · APPROXIMATING SIN X',
  code: 'FILM 03',
  hue: '#b794f6',
  defaultParams: { maxOrder: 9 },
  sceneDefs(params) {
    const { maxOrder, orders } = taylorSeries(params);
    const sup = { 1: '', 3: '³', 5: '⁵', 7: '⁷', 9: '⁹', 11: '¹¹' };
    const defs = [];
    defs.push({
      id: 't_intro', title: 'sin x 与多项式逼近', duration: 3.4,
      subtitle: '正弦曲线光滑而周期，却无法只用有限次加乘精确算出。泰勒的想法：从 x = 0 出发，用多项式一层层逼近它。'
    });
    orders.forEach((n) => {
      if (n === 1) {
        defs.push({
          id: 't_n1', title: 'n = 1 · 一阶近似 P₁(x) = x', duration: 2.6,
          subtitle: '一阶近似就是 x：它在原点与 sin x 相切，但稍一偏离，两条曲线就迅速分叉。'
        });
        return;
      }
      const tm = taylorTerms(n)[taylorTerms(n).length - 1];
      const sign = tm.sign > 0 ? '+' : '−';
      const idx = (n - 1) / 2;
      defs.push({
        id: `t_n${n}`, title: `n = ${n} · 加入 ${sign}x${sup[n]}/${n}!`, duration: 2.6,
        subtitle: `加入第 ${idx} 项（系数 ${tm.sign > 0 ? '+' : '−'}1/${n}!）：多项式在原点与 sin x 匹配到 ${n} 阶导数，贴合区间随之向两侧扩展。`
      });
    });
    defs.push({
      id: 't_finale', title: `P ${maxOrder} 阶 · 余项与贴合区间`, duration: 4.2,
      subtitle: `${maxOrder} 阶多项式在原点附近几乎与正弦曲线重合；离原点越远，余项 R(x) = sin x − P(x) 越不可忽略——多项式只能在局部逼近。`
    });
    return defs;
  },
  facts(params) {
    const { maxOrder, orders } = taylorSeries(params);
    const terms = taylorTerms(maxOrder).map((t) => ({ k: t.k, coef: t.coef, coefStr: taylorCoefStr(t.coef) }));
    const e = taylorErrors(maxOrder);
    const fitRadius = taylorFitRadius(maxOrder, 0.1);
    return {
      maxOrder, orders, terms,
      sceneCount: orders.length + 2,
      fitRadius,
      errorAt2: e ? e.r2 : 0,
      errorAtPi: e ? e.rPi : 0,
      remainderBound2: e ? e.bound2 : 0,
      text: `P_${maxOrder}(x)：共 ${taylorTerms(maxOrder).length} 项 · 贴合区间 |x| ≤ ${fmtNum(fitRadius, 2)}`
    };
  },
  draw: taylorDraw
};