/* ============================================================================
 * MathAnim Studio · 30-film-matrix
 * 影片 02：《2D 矩阵线性变换与特征向量》
 *   Scene 1 完整笛卡尔坐标网格与基向量 î、ĵ
 *   Scene 2 剧本 / 实时滑块驱动整个二维空间网格平滑线性扭曲至矩阵 A = [a b; c d]
 *   Scene 3 实时计算并金光突出方向不偏转的特征向量与特征值
 *   Scene 4 特征值 = 沿特征方向的伸缩倍数（单位圆 → 椭圆）
 *   Scene 5 面积缩放因子 det(A) 的阴影平行四边形变形
 * 所有线性代数结论均由当前矩阵参数实时解析计算。
 * ========================================================================== */

function matParams(params) {
  const p = params || {};
  const num = (v, d) => (isFinite(Number(v)) ? Number(v) : d);
  return {
    a: clamp(num(p.a, 2), -4, 4),
    b: clamp(num(p.b, 1), -4, 4),
    c: clamp(num(p.c, 1), -4, 4),
    d: clamp(num(p.d, 2), -4, 4),
    manual: !!p.manual,
    morph: clamp(num(p.morph, 1), 0, 1)
  };
}

function matBlend(M, u) {
  const k = clamp01(u);
  return {
    a: lerp(1, M.a, k),
    b: lerp(0, M.b, k),
    c: lerp(0, M.c, k),
    d: lerp(1, M.d, k)
  };
}
function matApply(M, x, y) {
  return { x: M.a * x + M.b * y, y: M.c * x + M.d * y };
}
function matDet(M) {
  return M.a * M.d - M.b * M.c;
}

/** 解析求 2×2 实矩阵的特征值 / 特征向量（含复特征值、重根、标量矩阵等全部情形） */
function matEigen(A) {
  const tr = A.a + A.d;
  const det = matDet(A);
  const disc = tr * tr - 4 * det;
  const out = {
    tr, det, disc,
    real: disc >= -1e-7,
    distinct: false,
    repeated: false,
    scalar: false,
    complex: false,
    eigenvalues: [],
    items: [],
    complexValue: null
  };
  if (disc < -1e-7) {
    out.complex = true;
    const alpha = tr / 2;
    const beta = Math.sqrt(-disc) / 2;
    out.complexValue = { alpha, beta };
    return out;
  }
  const sq = Math.sqrt(Math.max(0, disc));
  let l1 = (tr + sq) / 2;
  let l2 = (tr - sq) / 2;
  if (Math.abs(l1) < Math.abs(l2)) {
    const tmp = l1;
    l1 = l2;
    l2 = tmp;
  }
  out.eigenvalues = sq < 1e-6 ? [l1] : [l1, l2];
  out.repeated = sq < 1e-6;
  out.scalar = out.repeated && Math.abs(A.a - A.d) < 1e-7 && Math.abs(A.b) < 1e-7 && Math.abs(A.c) < 1e-7;
  out.distinct = !out.repeated;
  const vecFor = (lam) => {
    const m11 = A.a - lam;
    const m12 = A.b;
    const m21 = A.c;
    const m22 = A.d - lam;
    let vx = 0;
    let vy = 0;
    if (Math.abs(m11) > 1e-9 || Math.abs(m12) > 1e-9) {
      vx = m12;
      vy = -m11;
    } else if (Math.abs(m21) > 1e-9 || Math.abs(m22) > 1e-9) {
      vx = m22;
      vy = -m21;
    } else {
      vx = 1;
      vy = 0;
    }
    const len = Math.hypot(vx, vy) || 1;
    vx /= len;
    vy /= len;
    // 统一朝向：让方向箭头指向右侧 / 上侧，便于阅读
    if (vx < -1e-9 || (Math.abs(vx) < 1e-9 && vy < 0)) {
      vx = -vx;
      vy = -vy;
    }
    return { x: vx, y: vy };
  };
  if (out.scalar) {
    out.items = [
      { v: { x: 1, y: 0 }, lam: l1, color: COLORS.gold },
      { v: { x: 0, y: 1 }, lam: l1, color: '#ffb454' }
    ];
  } else if (out.repeated) {
    out.items = [{ v: vecFor(l1), lam: l1, color: COLORS.gold }];
  } else {
    out.items = [
      { v: vecFor(l1), lam: l1, color: COLORS.gold },
      { v: vecFor(l2), lam: l2, color: '#ffb454' }
    ];
  }
  return out;
}

function matView(env) {
  const portrait = env.portrait;
  const unit = (portrait ? 62 : 54) * env.world.s;
  const origin = portrait ? { x: env.W / 2, y: 688 } : { x: env.W / 2, y: 430 };
  const clip = portrait
    ? { x: 16, y: 300, w: env.W - 32, h: 708 }
    : { x: 104, y: 92, w: env.W - 208, h: 664 };
  return { unit, origin, clip, portrait };
}

function matMapper(view, M) {
  const { origin, unit } = view;
  return (x, y) => {
    const t = matApply(M, x, y);
    return { x: origin.x + t.x * unit, y: origin.y - t.y * unit };
  };
}

function matMathToScreen(view, p) {
  return { x: view.origin.x + p.x * view.unit, y: view.origin.y - p.y * view.unit };
}

/* ------------------------------ 网格 / 基向量绘制 ---------------------------- */
function matDrawGrid(ctx, env, view, M, opts = {}) {
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  if (alpha <= 0.003) return;
  const { origin, unit, clip } = view;
  const mapP = matMapper(view, M);
  ctx.save();
  roundRectPath(ctx, clip.x, clip.y, clip.w, clip.h, 22);
  ctx.clip();
  // 轻微内发光底板，让变换后的网格更有空间感
  const bgGrad = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, Math.max(clip.w, clip.h) * 0.55);
  bgGrad.addColorStop(0, 'rgba(26,48,78,0.26)');
  bgGrad.addColorStop(1, 'rgba(8,12,20,0.0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(clip.x, clip.y, clip.w, clip.h);

  const minor = new Path2D();
  for (let k = -16; k <= 16; k++) {
    const p1 = mapP(k, -9);
    const p2 = mapP(k, 9);
    minor.moveTo(p1.x, p1.y);
    minor.lineTo(p2.x, p2.y);
  }
  for (let k = -9; k <= 9; k++) {
    const p1 = mapP(-16, k);
    const p2 = mapP(16, k);
    minor.moveTo(p1.x, p1.y);
    minor.lineTo(p2.x, p2.y);
  }
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = rgba(COLORS.cyan, 0.115 * alpha);
  ctx.stroke(minor);

  const major = new Path2D();
  for (let k = -15; k <= 15; k += 5) {
    const p1 = mapP(k, -9);
    const p2 = mapP(k, 9);
    major.moveTo(p1.x, p1.y);
    major.lineTo(p2.x, p2.y);
  }
  for (let k = -9; k <= 9; k += 5) {
    const p1 = mapP(-16, k);
    const p2 = mapP(16, k);
    major.moveTo(p1.x, p1.y);
    major.lineTo(p2.x, p2.y);
  }
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = rgba(COLORS.cyan, 0.2 * alpha);
  ctx.stroke(major);

  // 坐标轴
  strokePoly(ctx, [mapP(-16, 0), mapP(16, 0)], { u: 1, color: COLORS.cyan, width: 2.0, glow: 8, alpha: 0.55 * alpha });
  strokePoly(ctx, [mapP(0, -9), mapP(0, 9)], { u: 1, color: COLORS.cyan, width: 2.0, glow: 8, alpha: 0.55 * alpha });
  ctx.restore();
}

function matMathTag(ctx, src, cx, cy, opts = {}) {
  const size = opts.size || 24;
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0.003) return;
  const color = opts.color || COLORS.gold;
  const L = mathLayout(src, size);
  const w = L.w + (opts.padX === undefined ? 22 : opts.padX) * 2;
  const h = size * 1.42;
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillRoundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2, opts.fill || 'rgba(8,12,20,0.78)', rgba(color, 0.42), 1.2);
  drawMathCentered(ctx, src, cx, cy, { size, color, alpha: 1, glow: opts.glow === undefined ? 6 : opts.glow });
  ctx.restore();
}

function matDrawBasis(ctx, env, view, M, opts = {}) {
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  if (alpha <= 0.003) return;
  const mapP = matMapper(view, M);
  const o = view.origin;
  const uI = opts.uI === undefined ? 1 : clamp01(opts.uI);
  const uJ = opts.uJ === undefined ? 1 : clamp01(opts.uJ);
  // 单位正方形（仿射后成为基向量张成的平行四边形）
  const sq = [mapP(0, 0), mapP(1, 0), mapP(1, 1), mapP(0, 1), mapP(0, 0)];
  fillPoly(ctx, sq, COLORS.cyan, 0.095 * alpha * Math.min(1, uI * 0.5 + uJ * 0.5));
  strokePoly(ctx, sq, { u: 1, color: COLORS.cyan, width: 1.9, glow: 6, alpha: 0.5 * alpha });
  // 基向量
  const iTip = mapP(1, 0);
  const jTip = mapP(0, 1);
  drawArrow(ctx, o, iTip, { u: uI, color: COLORS.green, width: 4.8, glow: 16, head: 15, alpha });
  drawArrow(ctx, o, jTip, { u: uJ, color: COLORS.coral, width: 4.8, glow: 16, head: 15, alpha });
  drawDot(ctx, o.x, o.y, 4.2, COLORS.white, { glow: 8, alpha });

  // 基向量标签
  const labSize = view.portrait ? 40 : 30;
  const placeLabel = (tip, src, color, u, prefer) => {
    if (u <= 0.55) return;
    const dir = vNorm(vSub(tip, o));
    let pos = { x: tip.x + dir.x * (labSize * 0.9), y: tip.y + dir.y * (labSize * 0.9) };
    const dx = tip.x - o.x, dy = tip.y - o.y;
    if (Math.hypot(dx, dy) < labSize * 1.6) {
      pos = prefer === 'i' ? { x: tip.x + labSize * 0.85, y: tip.y + labSize * 0.5 } : { x: tip.x - labSize * 0.85, y: tip.y - labSize * 0.55 };
    }
    drawMathCentered(ctx, src, pos.x, pos.y, { size: labSize, color, alpha: alpha * smoothstep(0.55, 1, u), glow: 8, reveal: 1 });
  };
  placeLabel(iTip, '\\hat{i}', COLORS.green, uI, 'i');
  placeLabel(jTip, '\\hat{j}', COLORS.coral, uJ, 'j');
}

/* ------------------------------- 2×2 矩阵排印 ------------------------------ */
function drawMatrixBlock(ctx, x, y, rows, opts = {}) {
  const size = opts.size || 26;
  const cellW = opts.cellW || 48;
  const rowH = opts.rowH || 36;
  const color = opts.color || COLORS.white;
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  const cols = rows[0].length;
  const padX = opts.padX === undefined ? 9 : opts.padX;
  const w = cols * cellW + padX * 2;
  const h = rows.length * rowH + 10;
  const bulge = Math.max(6, size * 0.3);
  const lw = opts.lw || 2.2;
  const drawBracket = (bx, dir) => {
    const pts = [
      { x: bx + dir * bulge, y },
      { x: bx, y },
      { x: bx, y: y + h },
      { x: bx + dir * bulge, y: y + h }
    ];
    strokePoly(ctx, pts, { u: 1, color: opts.bracketColor || color, width: lw, glow: 5, alpha });
  };
  drawBracket(x, 1);
  drawBracket(x + w, -1);
  if (opts.bg) fillRoundRect(ctx, x + 4, y + 2, w - 8, h - 4, 8, opts.bg, null, 0, alpha);
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + padX + cellW * (c + 0.5);
      const cy = y + 5 + rowH * (r + 0.5);
      drawMathCentered(ctx, String(rows[r][c]), cx, cy, { size, color, alpha, glow: opts.glow === undefined ? 3 : opts.glow, reveal: 1 });
    }
  }
  return { w, h };
}

/* --------------------------------- 信息卡 --------------------------------- */
function matDrawHud(ctx, env, P, eig, sceneIdx, lt, uProg) {
  const portrait = env.portrait;
  const detS = fmtNum(eig.det, 3);
  const trS = fmtNum(eig.tr, 3);
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 0.95);
  if (!portrait) {
    const x = env.W - 402, y = 86, w = 360, h = 184;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.cyan });
    drawText(ctx, '矩阵 A · LINEAR MAP', x + 22, y + 27, { size: 15, weight: 700, color: rgba(COLORS.cyan, 0.93), align: 'left', letterSpacing: 0.7 });
    if (sceneIdx === 1) {
      drawText(ctx, `u = ${fmtNum(uProg, 2)}`, x + w - 22, y + 27, { size: 14, kind: 'mono', weight: 600, color: rgba(COLORS.gold, 0.92), align: 'right' });
    }
    drawMath(ctx, 'A =', x + 22, y + 104, { size: 25, color: COLORS.soft, align: 'left' });
    drawMatrixBlock(ctx, x + 72, y + 54, [[fmtNum(P.a), fmtNum(P.b)], [fmtNum(P.c), fmtNum(P.d)]], { size: 24, cellW: 46, rowH: 35, color: COLORS.white, bracketColor: COLORS.soft, lw: 2.1 });
    // 右侧实时数表
    const rx = x + 206;
    const rowY = [y + 72, y + 100, y + 128, y + 156];
    const detActive = sceneIdx === 4;
    if (detActive) {
      fillRoundRect(ctx, rx - 10, rowY[0] - 18, w - (rx - x) - 6, 30, 8, rgba(COLORS.cyan, 0.1 + 0.07 * pulse), rgba(COLORS.cyan, 0.35 + 0.2 * pulse), 1);
    }
    drawMath(ctx, `\\det(A) = ${detS}`, rx, rowY[0], { size: 21, color: COLORS.cyan, align: 'left' });
    drawMath(ctx, `\\operatorname{tr}(A) = ${trS}`, rx, rowY[1], { size: 19, color: COLORS.soft, align: 'left' });
    if (eig.complex) {
      drawMath(ctx, `\\lambda = ${fmtNum(eig.complexValue.alpha)}\\pm${fmtNum(eig.complexValue.beta)}i`, rx, rowY[2], { size: 19, color: COLORS.coral, align: 'left' });
      drawText(ctx, '无实特征向量', rx, rowY[3] - 2, { size: 15, weight: 600, color: rgba(COLORS.coral, 0.9), align: 'left' });
    } else if (eig.scalar) {
      drawMath(ctx, `\\lambda_1 = \\lambda_2 = ${fmtNum(eig.eigenvalues[0])}`, rx, rowY[2], { size: 19, color: COLORS.gold, align: 'left' });
      drawText(ctx, '所有方向均为特征向量', rx, rowY[3] - 2, { size: 14, weight: 500, color: rgba(COLORS.gold, 0.9), align: 'left' });
    } else if (eig.repeated) {
      drawMath(ctx, `\\lambda_1 = \\lambda_2 = ${fmtNum(eig.eigenvalues[0])}`, rx, rowY[2], { size: 19, color: COLORS.gold, align: 'left' });
      drawText(ctx, '唯一特征方向（重根）', rx, rowY[3] - 2, { size: 14, weight: 500, color: rgba(COLORS.gold, 0.9), align: 'left' });
    } else {
      drawMath(ctx, `\\lambda_1 = ${fmtNum(eig.eigenvalues[0])}`, rx, rowY[2], { size: 21, color: COLORS.gold, align: 'left' });
      drawMath(ctx, `\\lambda_2 = ${fmtNum(eig.eigenvalues[1])}`, rx, rowY[3], { size: 21, color: '#ffb454', align: 'left' });
    }
  } else {
    const x = 64, y = 1118, w = 772, h = 226;
    drawGlassCard(ctx, x, y, w, h, { accent: COLORS.cyan });
    drawText(ctx, '矩阵 A · LINEAR MAP', x + 30, y + 34, { size: 19, weight: 700, color: rgba(COLORS.cyan, 0.93), align: 'left', letterSpacing: 0.8 });
    if (sceneIdx === 1) {
      drawText(ctx, `u = ${fmtNum(uProg, 2)}`, x + w - 30, y + 34, { size: 18, kind: 'mono', weight: 600, color: rgba(COLORS.gold, 0.92), align: 'right' });
    }
    drawMath(ctx, 'A =', x + 30, y + 132, { size: 36, color: COLORS.soft, align: 'left' });
    drawMatrixBlock(ctx, x + 108, y + 74, [[fmtNum(P.a), fmtNum(P.b)], [fmtNum(P.c), fmtNum(P.d)]], { size: 36, cellW: 62, rowH: 46, color: COLORS.white, bracketColor: COLORS.soft, lw: 2.6 });
    const rx = x + 314;
    if (sceneIdx === 4) {
      fillRoundRect(ctx, rx - 16, y + 62, w - 314 - 30, 54, 12, rgba(COLORS.cyan, 0.1 + 0.07 * pulse), rgba(COLORS.cyan, 0.35 + 0.2 * pulse), 1.3);
    }
    drawMath(ctx, `\\det(A) = ${detS}`, rx, y + 100, { size: 33, color: COLORS.cyan, align: 'left' });
    drawMath(ctx, `\\operatorname{tr}(A) = ${trS}`, rx, y + 142, { size: 25, color: COLORS.soft, align: 'left' });
    if (eig.complex) {
      drawMath(ctx, `\\lambda = ${fmtNum(eig.complexValue.alpha)}\\pm${fmtNum(eig.complexValue.beta)}i`, rx, y + 188, { size: 27, color: COLORS.coral, align: 'left' });
    } else if (eig.repeated) {
      drawMath(ctx, `\\lambda_1 = \\lambda_2 = ${fmtNum(eig.eigenvalues[0])}`, rx, y + 188, { size: 27, color: COLORS.gold, align: 'left' });
    } else {
      drawMath(ctx, `\\lambda_1 = ${fmtNum(eig.eigenvalues[0])}, \\quad \\lambda_2 = ${fmtNum(eig.eigenvalues[1])}`, rx, y + 188, { size: 27, color: COLORS.gold, align: 'left' });
    }
  }
}

/* ------------------------------ 特征线 / 箭头绘制 ----------------------------- */
function matDrawEigenLine(ctx, view, M, item, u, opts = {}) {
  if (u <= 0.003) return;
  const mapP = matMapper(view, M);
  const v = item.v;
  const color = item.color || COLORS.gold;
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  const ext = 7.5;
  const o = mapP(0, 0);
  const pPos = mapP(v.x * ext, v.y * ext);
  const pNeg = mapP(-v.x * ext, -v.y * ext);
  strokePoly(ctx, [o, pPos], { u, color, width: opts.width || 3.0, glow: 18, alpha });
  strokePoly(ctx, [o, pNeg], { u, color, width: opts.width || 3.0, glow: 18, alpha });
  // 小圆点强调“整条直线方向不变”
  if (u > 0.6) {
    drawDot(ctx, pPos.x, pPos.y, 4.2, color, { glow: 10, alpha: alpha * smoothstep(0.6, 1, u) });
    drawDot(ctx, pNeg.x, pNeg.y, 4.2, color, { glow: 10, alpha: alpha * smoothstep(0.6, 1, u) });
  }
}

function matDrawEigenArrows(ctx, env, view, M, item, uGhost, uArrow, labelAlpha, opts = {}) {
  const mapP = matMapper(view, M);
  const v = item.v;
  const lam = item.lam;
  const color = item.color || COLORS.gold;
  const o = view.origin;
  const size = view.portrait ? 30 : 23;
  // 变换前的原向量（长度 1，在原坐标系中）
  const ghostTip = matMathToScreen(view, v);
  if (uGhost > 0.01) {
    drawArrow(ctx, o, ghostTip, { u: uGhost, color: '#dce7f5', width: 2.6, glow: 4, head: 11, alpha: 0.85 });
    if (uGhost > 0.8) {
      const gp = { x: ghostTip.x + (view.portrait ? 26 : 22), y: ghostTip.y + (view.portrait ? 26 : 22) };
      matMathTag(ctx, item.idx === 1 ? 'v_2' : 'v_1', gp.x, gp.y, { size: size * 0.86, color: '#dce7f5', alpha: 0.9 * smoothstep(0.8, 1, uGhost), padX: 10, glow: 2 });
    }
  }
  // 变换后的向量 A·v = λ·v
  if (uArrow > 0.01) {
    const tipM = matApply(M, v.x, v.y);
    const tip = matMathToScreen(view, tipM);
    const lenPx = Math.hypot(tip.x - o.x, tip.y - o.y);
    if (lenPx > 3) {
      drawArrow(ctx, o, tip, { u: uArrow, color, width: 4.6, glow: 20, head: 16 });
    } else {
      drawDot(ctx, o.x, o.y, 7, color, { glow: 14, alpha: uArrow });
    }
    // 标签：A v_i = λ_i v_i
    const la = smoothstep(0.72, 1, uArrow) * labelAlpha;
    if (la > 0.01) {
      const dir = vNorm(vSub(tip, o));
      let pos = { x: tip.x + dir.x * 68, y: tip.y + dir.y * 62 };
      pos.x = clamp(pos.x, 140, view.portrait ? env.W - 120 : env.W - 500);
      pos.y = clamp(pos.y, view.portrait ? 340 : 114, view.portrait ? 990 : 728);
      const src = `A v_${item.idx === 1 ? 2 : 1} = ${fmtNum(lam, 2)} v_${item.idx === 1 ? 2 : 1}`;
      matMathTag(ctx, src, pos.x, pos.y, { size: view.portrait ? 28 : 21, color, alpha: la });
    }
  }
}

/* --------------------------------- 底部公式 -------------------------------- */
function matDrawFormula(ctx, env, P, eig, sceneIdx, lt, uProg) {
  const portrait = env.portrait;
  const size = portrait ? 46 : 32;
  const cx = env.W / 2;
  const cy = portrait ? 1050 : 778;
  const baselineY = cy + 0.28 * size;
  const a = P.a, b = P.b, c = P.c, d = P.d;

  if (sceneIdx === 0) {
    drawMathParts(ctx, [
      { src: 'v = x\\hat{i} + y\\hat{j}', color: COLORS.soft }
    ], cx, baselineY, { size, alpha: 0.9, glow: 5 });
    return;
  }
  if (sceneIdx === 1) {
    const r = seg(lt, 0.35, 1.25, Ease.outCubic);
    const parts = [
      { src: `\\hat{i} \\mapsto (${fmtNum(a)}, ${fmtNum(c)})`, color: COLORS.green, gap: size * 0.85 },
      { src: `\\hat{j} \\mapsto (${fmtNum(b)}, ${fmtNum(d)})`, color: COLORS.coral, gap: 0 }
    ];
    parts.forEach((p, i) => { p.reveal = r >= 1 ? 1 : seg(r, i * 0.28, 0.72 + i * 0.28, Ease.outCubic); });
    drawMathParts(ctx, parts, cx, baselineY, { size, glow: 6 });
    if (P.manual) {
      drawText(ctx, `手动滑块 u = ${fmtNum(uProg, 2)}`, cx, landscapeTopHint(env), { size: portrait ? 30 : 22, weight: 600, color: rgba(COLORS.gold, 0.95) });
    }
    return;
  }
  if (sceneIdx === 2) {
    if (eig.complex) {
      drawText(ctx, '判别式 Δ < 0 · 没有实特征向量（变换包含旋转）', cx, cy, { size: portrait ? 36 : 27, weight: 600, color: COLORS.coral, glow: 6, glowColor: rgba(COLORS.coral, 0.5), alpha: smoothstep(0.1, 0.6, lt) });
      return;
    }
    const r = seg(lt, 1.1, 2.25, Ease.outCubic);
    const parts = [];
    if (eig.scalar) {
      parts.push({ src: `A v = ${fmtNum(eig.eigenvalues[0])} v`, color: COLORS.gold, gap: size * 0.8 });
      parts.push({ src: '\\text{所有方向都是特征向量}', color: COLORS.soft });
    } else if (eig.repeated) {
      parts.push({ src: `A v = ${fmtNum(eig.eigenvalues[0])} v`, color: COLORS.gold, gap: size * 0.8 });
      parts.push({ src: '\\text{唯一特征方向（重根）}', color: COLORS.soft });
    } else {
      parts.push({ src: `A v_1 = ${fmtNum(eig.eigenvalues[0], 2)} v_1`, color: COLORS.gold, gap: size * 1.05 });
      parts.push({ src: `A v_2 = ${fmtNum(eig.eigenvalues[1], 2)} v_2`, color: '#ffb454' });
    }
    parts.forEach((p, i) => { p.reveal = r >= 1 ? 1 : seg(r, i * 0.28, 0.72 + i * 0.28, Ease.outCubic); });
    drawMathParts(ctx, parts, cx, baselineY, { size, glow: 7 });
    return;
  }
  if (sceneIdx === 3) {
    if (eig.complex) {
      drawText(ctx, '复特征值：每个向量都被旋转与缩放', cx, cy, { size: portrait ? 38 : 28, weight: 600, color: COLORS.coral, glow: 6, alpha: smoothstep(0.1, 0.7, lt) });
      return;
    }
    const r = seg(lt, 0.7, 2.0, Ease.outCubic);
    let parts;
    if (eig.scalar) {
      parts = [
        { src: `v \\mapsto ${fmtNum(eig.eigenvalues[0])} v`, color: COLORS.gold, gap: size * 0.9 },
        { src: '\\text{各向同性伸缩}', color: COLORS.soft }
      ];
    } else if (eig.repeated) {
      parts = [{ src: `v \\mapsto ${fmtNum(eig.eigenvalues[0])} v`, color: COLORS.gold }];
    } else {
      parts = [
        { src: `v_1 \\mapsto ${fmtNum(eig.eigenvalues[0], 2)} v_1`, color: COLORS.gold, gap: size * 1.0 },
        { src: `v_2 \\mapsto ${fmtNum(eig.eigenvalues[1], 2)} v_2`, color: '#ffb454' }
      ];
    }
    parts.forEach((p, i) => { p.reveal = r >= 1 ? 1 : seg(r, i * 0.26, 0.74 + i * 0.26, Ease.outCubic); });
    drawMathParts(ctx, parts, cx, baselineY, { size, glow: 7 });
    return;
  }
  // Scene 5：det(A)
  const r = seg(lt, 1.35, 2.5, Ease.outCubic);
  const detColor = eig.det < -1e-9 ? COLORS.coral : COLORS.cyan;
  const parts = [{ src: `\\det(A) = ${fmtNum(eig.det, 3)}`, color: detColor, gap: size * 0.65 }];
  if (eig.real && !eig.scalar) {
    parts.push({ src: `= \\lambda_1 \\cdot \\lambda_2 = ${fmtNum(eig.eigenvalues[0], 2)} \\cdot ${fmtNum(eig.eigenvalues[1], 2)}`, color: COLORS.gold });
  } else if (eig.scalar) {
    parts.push({ src: `= \\lambda^2`, color: COLORS.gold });
  } else {
    parts.push({ src: `\\text{面积缩放 ×}${fmtNum(Math.abs(eig.det), 2)}`, color: COLORS.soft });
  }
  parts.forEach((p, i) => { p.reveal = r >= 1 ? 1 : seg(r, i * 0.2, 0.75 + i * 0.2, Ease.outCubic); });
  drawMathParts(ctx, parts, cx, baselineY, { size, glow: 8 });
  if (eig.det < -1e-9) {
    drawText(ctx, 'det < 0：方向翻转，|det| 为面积缩放倍数', cx, cy - size * 1.15, { size: portrait ? 30 : 22, weight: 600, color: rgba(COLORS.coral, 0.92), alpha: r });
  } else if (Math.abs(eig.det) < 1e-9) {
    drawText(ctx, 'det = 0：平面被压扁降维，面积归零', cx, cy - size * 1.15, { size: portrait ? 30 : 22, weight: 600, color: rgba(COLORS.coral, 0.92), alpha: r });
  }
}

function landscapeTopHint(env) {
  return env.portrait ? 318 : 110;
}

/* --------------------------------- 主绘制函数 ------------------------------- */
function matDraw(ctx, env, st) {
  const P = matParams(st.params);
  const A = { a: P.a, b: P.b, c: P.c, d: P.d };
  const eig = matEigen(A);
  const view = matView(env);
  const idx = st.sceneIndex;
  const lt = st.lt;
  const portrait = env.portrait;

  if (idx === 0) {
    /* --------------------------- Scene 1：坐标网格与基向量 -------------------- */
    const I = { a: 1, b: 0, c: 0, d: 1 };
    const gridA = smoothstep(0, 0.7, lt);
    matDrawGrid(ctx, env, view, I, { alpha: gridA });
    matDrawBasis(ctx, env, view, I, {
      uI: seg(lt, 0.55, 1.35, Ease.outCubic),
      uJ: seg(lt, 0.95, 1.75, Ease.outCubic),
      alpha: 1
    });
    // 原点标记
    drawText(ctx, 'O', view.origin.x - 16, view.origin.y + 18, { size: portrait ? 24 : 18, kind: 'math', italic: true, color: rgba(COLORS.soft, 0.7), alpha: gridA });
    // 闪烁的整数刻度点
    const mapI = matMapper(view, I);
    for (const [x, y] of [[2, 0], [0, 2], [1, 0], [0, 1]]) {
      const q = mapI(x, y);
      drawDot(ctx, q.x, q.y, 3, COLORS.cyan, { glow: 6, alpha: 0.45 * smoothstep(0.9, 1.6, lt) });
    }
  } else if (idx === 1) {
    /* --------------------------- Scene 2：矩阵驱动网格扭曲 -------------------- */
    const uScript = seg(lt, 0.45, 3.5, Ease.inOutCubic);
    const u = P.manual ? P.morph : uScript;
    const Mu = matBlend(A, u);
    matDrawGrid(ctx, env, view, Mu, { alpha: 1 });
    matDrawBasis(ctx, env, view, Mu, { uI: 1, uJ: 1, alpha: 1 });
    // 变形过程中，用金色脉冲轮廓轻点单位平行四边形的四个顶点
    if (u > 0.05) {
      const mapP = matMapper(view, Mu);
      const c0 = mapP(1, 1);
      if (u > 0.3) {
        indicateShape(ctx, { type: 'circle', x: c0.x, y: c0.y, r: portrait ? 15 : 12 }, seg(lt, 0.45, 3.6, Ease.linear), { color: COLORS.gold, width: 2, grow: 0.12, rate: 1.6, fill: false });
      }
      // 原单位正方形虚影，展示“被拉去哪里”
      const mapI = matMapper(view, { a: 1, b: 0, c: 0, d: 1 });
      const sqI = [mapI(0, 0), mapI(1, 0), mapI(1, 1), mapI(0, 1), mapI(0, 0)];
      strokePoly(ctx, sqI, { u: 1, color: '#dce7f5', width: 1.6, glow: 0, alpha: 0.26 * smoothstep(0.5, 1.3, lt), dash: [5, 6] });
    }
  } else if (idx === 2) {
    /* --------------------------- Scene 3：特征向量 --------------------------- */
    matDrawGrid(ctx, env, view, A, { alpha: 1 });
    matDrawBasis(ctx, env, view, A, { uI: 1, uJ: 1, alpha: 0.72 });
    const items = eig.items.map((it, i) => ({ ...it, idx: i + 1 }));
    if (eig.complex) {
      // 复特征值：展示旋转 + 缩放后的单位圆椭圆
      const mapP = matMapper(view, A);
      const pts = [];
      for (let k = 0; k <= 120; k++) {
        const ang = (k / 120) * TAU;
        const p = mapP(Math.cos(ang), Math.sin(ang));
        pts.push(p);
      }
      strokePoly(ctx, pts, { u: seg(lt, 0.2, 1.5, Ease.inOutCubic), color: COLORS.coral, width: 3.2, glow: 16, alpha: 0.9 });
      matMathTag(ctx, '\\Delta < 0', view.origin.x, view.origin.y - (view.portrait ? 250 : 220), { size: portrait ? 38 : 28, color: COLORS.coral, alpha: smoothstep(0.4, 1.0, lt) });
    } else if (eig.scalar) {
      const mapP = matMapper(view, A);
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * PI;
        const v = { x: Math.cos(ang), y: Math.sin(ang) };
        const lineItem = { v, lam: eig.eigenvalues[0], color: COLORS.gold };
        matDrawEigenLine(ctx, view, A, lineItem, seg(lt, 0.15 + k * 0.12, 1.0 + k * 0.12, Ease.inOutCubic), { alpha: 0.9 });
        matDrawEigenArrows(ctx, env, view, A, { ...lineItem, idx: k + 1 }, 0, 0, 0);
      }
      matMathTag(ctx, '\\text{所有方向都是特征向量}', view.origin.x, view.origin.y - (portrait ? 250 : 218), { size: portrait ? 30 : 22, color: COLORS.gold, alpha: smoothstep(0.8, 1.5, lt) });
    } else {
      items.forEach((it, i) => {
        const t0 = 0.12 + i * 0.85;
        const uLine = seg(lt, t0, t0 + 0.95, Ease.inOutCubic);
        matDrawEigenLine(ctx, view, A, it, uLine, { alpha: 0.95 });
      });
      items.forEach((it, i) => {
        const t0 = 0.7 + i * 0.8;
        const uGhost = seg(lt, t0, t0 + 0.55, Ease.outCubic);
        const uArrow = seg(lt, t0 + 0.28, t0 + 1.15, Ease.outCubic);
        const la = smoothstep(t0 + 0.85, t0 + 1.35, lt);
        matDrawEigenArrows(ctx, env, view, A, it, uGhost, uArrow, la);
      });
      // 柔和金光强调特征线和箭头
      items.forEach((it, i) => {
        const tipM = matApply(A, it.v.x, it.v.y);
        const tip = matMathToScreen(view, tipM);
        const uP = seg(lt, 2.35 + i * 0.35, 3.75 + i * 0.15, Ease.linear);
        if (uP > 0) {
          indicateShape(ctx, { type: 'circle', x: tip.x, y: tip.y, r: portrait ? 26 : 20 }, uP, { color: COLORS.gold, width: 2.6, grow: 0.14, rate: 1.35, fill: false, alpha: 0.9 });
        }
      });
    }
  } else if (idx === 3) {
    /* --------------------------- Scene 4：特征值伸缩 ------------------------- */
    matDrawGrid(ctx, env, view, A, { alpha: 1 });
    matDrawBasis(ctx, env, view, A, { uI: 1, uJ: 1, alpha: 0.55 });
    const mapP = matMapper(view, A);
    // 原单位圆虚影
    const unitCircle = [];
    const ell = [];
    for (let k = 0; k <= 120; k++) {
      const ang = (k / 120) * TAU;
      const cx = Math.cos(ang), sy = Math.sin(ang);
      unitCircle.push({ x: view.origin.x + cx * view.unit, y: view.origin.y - sy * view.unit });
      ell.push(mapP(cx, sy));
    }
    strokePoly(ctx, unitCircle, { u: 1, color: '#dce7f5', width: 1.8, glow: 0, alpha: 0.25, dash: [5, 6] });
    const uEll = seg(lt, 0.12, 1.15, Ease.inOutCubic);
    fillPoly(ctx, ell, COLORS.cyan, 0.06 * uEll);
    strokePoly(ctx, ell, { u: uEll, color: COLORS.cyan, width: 2.8, glow: 14, alpha: 0.85 });
    if (eig.real) {
      const items = eig.items.map((it, i) => ({ ...it, idx: i + 1 }));
      items.forEach((it) => matDrawEigenLine(ctx, view, A, it, 1, { alpha: 0.32 }));
      items.forEach((it, i) => {
        const t0 = 0.55 + i * 0.45;
        const uGhost = seg(lt, t0, t0 + 0.5, Ease.outCubic);
        const uArrow = seg(lt, t0 + 0.25, t0 + 1.1, Ease.outCubic);
        matDrawEigenArrows(ctx, env, view, A, it, uGhost, uArrow, smoothstep(t0 + 0.75, t0 + 1.25, lt));
        // 在 λ 箭头中点附近标注伸缩倍数（λ=±1 时不重复标注）
        const tipM = matApply(A, it.v.x, it.v.y);
        const tip = matMathToScreen(view, tipM);
        const mid = vMid(view.origin, tip);
        const la = smoothstep(t0 + 0.9, t0 + 1.35, lt);
        if (la > 0.01 && Math.abs(Math.abs(it.lam) - 1) > 0.06) {
          matMathTag(ctx, `\\times ${fmtNum(Math.abs(it.lam), 2)}`, mid.x + (portrait ? 74 : 58), mid.y - (portrait ? 30 : 24), { size: portrait ? 27 : 20, color: it.color, alpha: la, padX: 12 });
        }
      });
      // 整条椭圆半轴脉冲
      const uPulse = seg(lt, 2.0, 3.6, Ease.linear);
      if (uPulse > 0) {
        items.forEach((it) => {
          const tipM = matApply(A, it.v.x, it.v.y);
          const tip = matMathToScreen(view, tipM);
          indicateShape(ctx, { type: 'circle', x: tip.x, y: tip.y, r: portrait ? 22 : 17 }, uPulse, { color: COLORS.gold, width: 2.2, grow: 0.15, rate: 1.3, fill: false, alpha: 0.85 });
        });
      }
    } else {
      matMathTag(ctx, '\\text{复特征值：旋转 + 缩放}', view.origin.x, view.origin.y - (portrait ? 250 : 220), { size: portrait ? 30 : 23, color: COLORS.coral, alpha: smoothstep(0.8, 1.5, lt) });
    }
  } else {
    /* --------------------------- Scene 5：det(A) 面积缩放 -------------------- */
    matDrawGrid(ctx, env, view, A, { alpha: 1 });
    matDrawBasis(ctx, env, view, A, { uI: 1, uJ: 1, alpha: 0.55 });
    const uM = seg(lt, 0.25, 1.55, Ease.inOutCubic);
    const Mu = matBlend(A, uM);
    const mapI = matMapper(view, { a: 1, b: 0, c: 0, d: 1 });
    const sqI = [mapI(0, 0), mapI(1, 0), mapI(1, 1), mapI(0, 1), mapI(0, 0)];
    strokePoly(ctx, sqI, { u: 1, color: '#dce7f5', width: 2, glow: 0, alpha: 0.42, dash: [6, 6] });
    const mapU = matMapper(view, Mu);
    const para = [mapU(0, 0), mapU(1, 0), mapU(1, 1), mapU(0, 1), mapU(0, 0)];
    const liveDet = matDet(Mu);
    const detCol = liveDet < -1e-9 ? COLORS.coral : COLORS.gold;
    fillPoly(ctx, para, detCol, 0.26);
    strokePoly(ctx, para, { u: 1, color: detCol, width: 3.4, glow: 18 });
    // 面积读数（随变形实时变化）
    const ctr = mapU(0.5, 0.5);
    const liveA = Math.abs(liveDet);
    matMathTag(ctx, `S = ${fmtNum(liveA, 2)}`, ctr.x, ctr.y, { size: portrait ? 30 : 23, color: detCol, alpha: smoothstep(0.05, 0.3, lt), padX: 14 });
    // 顶点强调
    for (const pt of para.slice(1, 4)) drawDot(ctx, pt.x, pt.y, 4.2, detCol, { glow: 10, alpha: 0.9 });
    // 完成后的金色脉冲 + 高亮面积公式
    const uPulse = seg(lt, 1.65, 3.8, Ease.linear);
    if (uPulse > 0) {
      indicateShape(ctx, { type: 'poly', pts: para }, 0.12 + seg(lt, 1.65, 3.2, Ease.outCubic) * 0.88, { color: detCol, width: 3.2, grow: 0.03, rate: 1.25 });
      // 从原单位正方形到变换后的阴影，单位面积 1 → |det|
      matMathTag(ctx, '\\text{原单位正方形面积} = 1', mapI(0.5, 0.5).x, mapI(0.5, 0.5).y + (portrait ? 54 : 44), { size: portrait ? 26 : 19, color: '#dce7f5', alpha: 0.9 * smoothstep(0, 0.4, lt), padX: 12, glow: 2 });
    }
  }

  matDrawHud(ctx, env, P, eig, idx, lt, idx === 1 ? (P.manual ? P.morph : seg(lt, 0.45, 3.5, Ease.inOutCubic)) : 1);
  matDrawFormula(ctx, env, P, eig, idx, lt, idx === 1 ? (P.manual ? P.morph : seg(lt, 0.45, 3.5, Ease.inOutCubic)) : 1);
}

const MATRIX_FILM = {
  id: 'matrix',
  index: 2,
  title: '2D 矩阵线性变换与特征向量',
  short: '矩阵变换',
  en: 'LINEAR TRANSFORMATIONS · EIGENVECTORS',
  code: 'FILM 02',
  hue: '#58c4dd',
  defaultParams: { a: 2, b: 1, c: 1, d: 2, manual: false, morph: 1 },
  sceneDefs() {
    return [
      {
        id: 'm1', title: '坐标网格与基向量 î、ĵ', duration: 3.2,
        subtitle: '整个二维平面由基向量 î 与 ĵ 张成：平面上任意一点，都是它们的一个线性组合。'
      },
      {
        id: 'm2', title: '矩阵 A：整个平面网格平滑扭曲', duration: 4.6,
        subtitle: '矩阵 A 的两列正是变换后的基向量：网格线保持平行且等距，整个平面被旋转、拉伸与剪切。'
      },
      {
        id: 'm3', title: '特征向量：方向始终不偏转', duration: 4.2,
        subtitle: '实时求解 Av = λv：满足该式的特征向量在变换后仍落在同一条过原点的直线上，只改变长度与朝向。'
      },
      {
        id: 'm4', title: '特征值 = 伸缩倍数', duration: 3.8,
        subtitle: '把单位圆变换成椭圆：沿特征向量方向的半径恰好被拉伸 λ 倍——特征值的绝对值就是伸缩倍数。'
      },
      {
        id: 'm5', title: '面积缩放因子 det(A)', duration: 4.2,
        subtitle: '单位正方形被映成一个阴影平行四边形，其有向面积正是 det(A) = ad − bc，也等于两个特征值之积。'
      }
    ];
  },
  facts(params) {
    const P = matParams(params);
    const eig = matEigen(P);
    return {
      P, a: P.a, b: P.b, c: P.c, d: P.d,
      tr: eig.tr, det: eig.det, disc: eig.disc,
      real: eig.real, complex: eig.complex, scalar: eig.scalar, repeated: eig.repeated,
      eigenvalues: eig.eigenvalues,
      eigenvectors: eig.items.map((it) => ({ x: it.v.x, y: it.v.y, lam: it.lam })),
      complexValue: eig.complexValue,
      text: `det(A) = ${fmtNum(eig.det, 3)} · tr(A) = ${fmtNum(eig.tr, 3)}`
    };
  },
  draw: matDraw
};