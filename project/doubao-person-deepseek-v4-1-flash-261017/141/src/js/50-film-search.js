/* ============================================================================
 * MathAnim Studio · 50-film-search
 * 影片 04：《二分查找与快速排序》
 *   Scene 1 有序数组 · 16 个整数（固定升序数组）
 *   Scene 2 二分查找：按 target 实时预计算 trace，逐步骤折半、淘汰半区
 *   Scene 3 快速排序：对同一组数的乱序排列，Lomuto 分区（pivot / i / j）
 *   Scene 4 快速排序：递归划分左右两半，分区快照逐帧重放直至全部就位
 * 任意 target 均可编辑：命中 / 未命中 / 区间为空 都走真实二分轨迹。
 * ========================================================================== */

const SEARCH_ARRAY = [3, 7, 12, 18, 25, 31, 40, 48, 57, 65, 73, 82, 90, 96, 104, 113];
const QS_START = [73, 18, 90, 3, 104, 25, 48, 96, 12, 65, 31, 82, 7, 113, 40, 57];

function searchParams(params) {
  const p = params || {};
  let target = Math.round(Number(p.target));
  if (!isFinite(target)) target = 57;
  target = clamp(target, -999, 9999);
  return { target };
}

/** 预计算二分查找 trace：每步记录 lo / hi / mid / 比较结果；未命中时追加空区间步骤 */
function searchBinaryTrace(arr, target) {
  const n = arr.length;
  const steps = [];
  let lo = 0;
  let hi = n - 1;
  let found = false;
  let guard = 0;
  while (lo <= hi && guard < 24) {
    guard++;
    const mid = (lo + hi) >> 1;
    const val = arr[mid];
    let cmp;
    if (val === target) cmp = 'eq';
    else if (val < target) cmp = 'less';
    else cmp = 'greater';
    const step = { lo, hi, mid, val, cmp, found: val === target };
    if (cmp === 'less') step.loNext = mid + 1;
    if (cmp === 'greater') step.hiNext = mid - 1;
    steps.push(step);
    if (cmp === 'eq') {
      found = true;
      break;
    }
    if (cmp === 'less') lo = mid + 1;
    else hi = mid - 1;
  }
  if (!found) {
    steps.push({ lo, hi, mid: -1, val: null, cmp: 'empty', found: false, insertPos: lo });
  }
  return { steps, found, insertPos: lo, comparisons: steps.filter((s) => s.cmp !== 'empty').length };
}

/** Lomuto 分区详细动作（用于 Scene 3 慢放）：15 次扫描 + 1 次 pivot 归位 */
function searchFirstPartition(arr) {
  const a = arr.slice();
  const lo = 0;
  const hi = a.length - 1;
  const pivot = a[hi];
  let i = lo;
  const actions = [];
  for (let j = lo; j < hi; j++) {
    const value = a[j];
    const less = value <= pivot;
    const before = a.slice();
    const iBefore = i;
    let swapped = false;
    if (less) {
      if (i !== j) {
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
        swapped = true;
      }
      i++;
    }
    actions.push({
      type: 'scan', j, iBefore, iAfter: i, swapped, less, value, pivot,
      arrayBefore: before, arrayAfter: a.slice(), lo, hi
    });
  }
  const beforePlace = a.slice();
  const pivotIndex = i;
  if (i !== hi) {
    const t = a[i];
    a[i] = a[hi];
    a[hi] = t;
  }
  actions.push({
    type: 'place', pivotIndex, pivot, lo, hi,
    arrayBefore: beforePlace, arrayAfter: a.slice()
  });
  return { actions, pivot, pivotIndex, finalArray: a.slice() };
}

/** 完整递归快排快照：每个分区完成后记录数组状态与 pivot 最终下标 */
function searchQuicksortTraces(startArr) {
  const a = startArr.slice();
  const snaps = [];
  const part = (lo, hi) => {
    if (lo >= hi) return;
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      if (a[j] <= pivot) {
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
        i++;
      }
    }
    const t = a[i];
    a[i] = a[hi];
    a[hi] = t;
    snaps.push({ lo, hi, p: i, pivot, arrayAfter: a.slice(), size: hi - lo + 1 });
    part(lo, i - 1);
    part(i + 1, hi);
  };
  part(0, a.length - 1);
  return { snaps, sorted: a.slice() };
}

/* --------------------------------- 布局 ---------------------------------- */
function searchLayout(env) {
  const portrait = env.portrait;
  const n = SEARCH_ARRAY.length;
  if (portrait) {
    const gap = 6;
    const cellW = 46;
    const cellH = 60;
    const totalW = n * cellW + (n - 1) * gap; // 826
    return {
      portrait, n, gap, cellW, cellH, totalW,
      x0: (env.W - totalW) / 2,
      cellsY: 472, indexY: 550, pointerLabelY: 432, bracketY: 456, tagY: 568,
      topCard: { x: 64, y: 280, w: 772, h: 106 },
      traceCard: { x: 44, y: 650, w: 812, h: 544 },
      stmtY: 612,
      formulaY: 1262,
      valSize: 22
    };
  }
  const gap = 12;
  const cellW = 62;
  const cellH = 64;
  const totalW = n * cellW + (n - 1) * gap; // 1172
  return {
    portrait, n, gap, cellW, cellH, totalW,
    x0: (env.W - totalW) / 2,
    cellsY: 348, indexY: 432, pointerLabelY: 296, bracketY: 322, tagY: 456,
    topCardL: { x: 64, y: 86, w: 470, h: 122 },
    topCardR: { x: env.W - 64 - 470, y: 86, w: 470, h: 122 },
    traceCard: { x: 64, y: 482, w: env.W - 128, h: 178 },
    stmtY: 690,
    formulaY: 748,
    valSize: 25
  };
}

function searchCellRect(lay, i) {
  const x = lay.x0 + i * (lay.cellW + lay.gap);
  return { x, y: lay.cellsY, w: lay.cellW, h: lay.cellH, cx: x + lay.cellW / 2, cy: lay.cellsY + lay.cellH / 2 };
}

function searchDrawCell(ctx, lay, i, value, opt = {}) {
  const r = searchCellRect(lay, i);
  const alpha = opt.alpha === undefined ? 1 : clamp01(opt.alpha);
  if (alpha <= 0.004) return r;
  const grow = opt.grow || 0;
  const x = r.x - grow;
  const y = r.y - grow;
  const w = r.w + grow * 2;
  const h = r.h + grow * 2;
  const fill = opt.fill || 'rgba(15,24,40,0.88)';
  const border = opt.border || rgba(COLORS.cyan, 0.3);
  const borderW = opt.borderW || 2;
  const glow = opt.glow || 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (glow > 0) {
    ctx.save();
    ctx.shadowColor = opt.glowColor || COLORS.gold;
    ctx.shadowBlur = glow;
    fillRoundRect(ctx, x, y, w, h, 12, fill, border, borderW);
    ctx.restore();
  }
  fillRoundRect(ctx, x, y, w, h, 12, fill, border, borderW);
  // 顶部微高光
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 3);
  ctx.lineTo(x + w - 10, y + 3);
  ctx.stroke();
  ctx.restore();
  drawText(ctx, String(value), r.cx, r.cy + 1, {
    size: opt.valSize || lay.valSize, weight: 700, color: opt.valueColor || COLORS.white,
    align: 'center', baseline: 'middle', glow: glow > 0 ? 6 : 0, glowColor: opt.glowColor || COLORS.gold
  });
  drawText(ctx, String(i), r.cx, lay.indexY, {
    size: lay.portrait ? 15 : 14, kind: 'mono', weight: 500,
    color: opt.indexColor || rgba(COLORS.muted, 0.82), align: 'center', baseline: 'middle'
  });
  ctx.restore();
  return r;
}

function searchArrayBackdrop(ctx, lay) {
  const x = lay.x0 - 22;
  const y = lay.cellsY - 14;
  const w = lay.totalW + 44;
  const h = lay.cellH + 68;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  fillRoundRect(ctx, x, y, w, h, 22, 'rgba(9,15,26,0.46)', rgba(COLORS.cyan, 0.09), 1.2);
  ctx.restore();
}

/** 数组区间括号 + lo/hi/mid 等指针标签 */
function searchDrawBracket(ctx, lay, lo, hi, labels, opts = {}) {
  const cLo = searchCellRect(lay, clamp(lo, 0, lay.n - 1));
  const cHi = searchCellRect(lay, clamp(hi, 0, lay.n - 1));
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0.004) return;
  const u = opts.u === undefined ? 1 : clamp01(opts.u);
  const color = opts.color || COLORS.cyan;
  const y = lay.bracketY;
  const x1 = cLo.cx;
  const x2 = cHi.cx;
  const xa = x1 + (x2 - x1) * (1 - u) * 0.5;
  const xb = x1 + (x2 - x1) * (1 - u) * 0.5 + (x2 - x1) * u;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = rgba(color, 0.78);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(xa, y);
  ctx.lineTo(xb, y);
  ctx.moveTo(xa, y - 6);
  ctx.lineTo(xa, y + 8);
  ctx.moveTo(xb, y - 6);
  ctx.lineTo(xb, y + 8);
  ctx.stroke();
  ctx.restore();
  if (!labels) return;
  labels.forEach((lab) => {
    const col = searchCellRect(lay, clamp(lab.index, 0, lay.n - 1));
    const cy = lay.pointerLabelY + (lab.dy || 0);
    drawText(ctx, lab.text, col.cx + (lab.dx || 0), cy, {
      size: lay.portrait ? 22 : 18, kind: 'mono', weight: 700,
      color: lab.color || COLORS.cyan, align: 'center', baseline: 'middle', glow: 5, glowColor: lab.color || COLORS.cyan,
      alpha
    });
  });
}

/** 通用指针标注重叠避让：给 lo/mid/hi 生成不重叠标签 */
function searchRangeLabels(lay, lo, hi, mid, extra) {
  const labels = [];
  const m = mid;
  const list = [
    { text: 'lo', index: lo, color: COLORS.cyan, dx: 0, dy: 0 },
    { text: 'hi', index: hi, color: COLORS.cyan, dx: 0, dy: 0 }
  ];
  if (m >= 0) list.push({ text: 'mid', index: m, color: COLORS.gold, dx: 0, dy: -26 });
  // 同一列时左右/上下错开
  list.forEach((lab) => {
    if (lab.text === 'lo' && m >= 0 && lo === mid) lab.dx = -(lay.portrait ? 24 : 22);
    if (lab.text === 'hi' && m >= 0 && hi === mid) lab.dx = lay.portrait ? 24 : 22;
  });
  labels.push(...list);
  if (extra) labels.push(...extra);
  return labels;
}

/* -------------------------------- 顶部信息卡 ------------------------------- */
function searchDrawTop(ctx, env, lay, info) {
  const { sceneKey, target, stepNo, stepCount, pivot, scanNo, doneParts, totalParts, lockedCount, lt } = info;
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 1.05);
  const portrait = lay.portrait;
  const activeBinary = sceneKey === 's2';
  const activeQuick = sceneKey === 's3' || sceneKey === 's4';

  if (!portrait) {
    // 左卡：现场
    const L = lay.topCardL;
    drawGlassCard(ctx, L.x, L.y, L.w, L.h, { accent: COLORS.green });
    drawText(ctx, '算法现场 · LIVE', L.x + 22, L.y + 27, { size: 15, weight: 700, color: rgba(COLORS.green, 0.95), align: 'left', letterSpacing: 0.7 });
    if (sceneKey === 's1') {
      drawText(ctx, '有序数组 · 16 个元素', L.x + 22, L.y + 68, { size: 23, weight: 700, color: COLORS.white, align: 'left' });
      drawText(ctx, '下标 0 → 15 · 升序排列，作为二分查找的输入', L.x + 22, L.y + 100, { size: 15, weight: 500, color: rgba(COLORS.soft, 0.85), align: 'left' });
    } else if (sceneKey === 's2') {
      drawMath(ctx, `\\mathrm{target} = ${target}`, L.x + 22, L.y + 78, { size: 25, color: COLORS.gold, glow: 4 });
      drawText(ctx, `二分查找 · 第 ${stepNo} / ${stepCount} 步`, L.x + 22, L.y + 103, { size: 16, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    } else if (sceneKey === 's3') {
      drawMath(ctx, `\\mathrm{pivot} = ${pivot}`, L.x + 22, L.y + 78, { size: 25, color: COLORS.gold, glow: 4 });
      drawText(ctx, `Lomuto 分区 · 扫描进度 ${scanNo} / 15`, L.x + 22, L.y + 103, { size: 16, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    } else {
      drawText(ctx, '递归快速排序', L.x + 22, L.y + 68, { size: 23, weight: 700, color: COLORS.white, align: 'left' });
      drawText(ctx, `已完成分区 ${doneParts} / ${totalParts} · 已锁定 ${lockedCount} / 16`, L.x + 22, L.y + 100, { size: 16, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    }
    // 右卡：复杂度
    const R = lay.topCardR;
    drawGlassCard(ctx, R.x, R.y, R.w, R.h, { accent: COLORS.cyan });
    drawText(ctx, '复杂度 · COMPLEXITY', R.x + 22, R.y + 27, { size: 15, weight: 700, color: rgba(COLORS.cyan, 0.95), align: 'left', letterSpacing: 0.7 });
    const rows = [
      { label: '二分查找', src: 'O(\\log n)', active: activeBinary, color: COLORS.cyan, y: R.y + 64 },
      { label: '快速排序', src: 'O(n \\log n)', active: activeQuick, color: COLORS.gold, y: R.y + 98 }
    ];
    rows.forEach((row) => {
      if (row.active) {
        fillRoundRect(ctx, R.x + 12, row.y - 21, R.w - 24, 30, 9, rgba(row.color, 0.09 + 0.06 * pulse), rgba(row.color, 0.32 + 0.24 * pulse), 1.2);
      }
      drawText(ctx, row.label, R.x + 26, row.y, { size: 18, weight: 600, color: row.active ? COLORS.white : rgba(COLORS.soft, 0.65), align: 'left', baseline: 'middle' });
      drawMath(ctx, row.src, R.x + R.w - 26, row.y + 7, { size: 22, color: row.active ? row.color : rgba(COLORS.muted, 0.8), align: 'right', glow: row.active ? 6 : 0, reveal: 1 });
    });
  } else {
    const C = lay.topCard;
    drawGlassCard(ctx, C.x, C.y, C.w, C.h, { accent: COLORS.green });
    drawText(ctx, '算法现场 · LIVE', C.x + 26, C.y + 24, { size: 16, weight: 700, color: rgba(COLORS.green, 0.95), align: 'left', letterSpacing: 0.7 });
    const comp = activeBinary ? { src: activeBinary ? 'O(\\log n)' : 'O(n \\log n)', color: COLORS.cyan } : { src: 'O(n \\log n)', color: COLORS.gold };
    if (activeBinary || activeQuick) {
      drawMath(ctx, comp.src, C.x + C.w - 26, C.y + 32, { size: 26, color: comp.color, align: 'right', glow: 5, reveal: 1 });
    } else {
      drawText(ctx, 'SORTED · 16', C.x + C.w - 26, C.y + 24, { size: 15, kind: 'mono', weight: 600, color: rgba(COLORS.muted, 0.85), align: 'right' });
    }
    if (sceneKey === 's1') {
      drawText(ctx, '有序数组 · 16 个元素', C.x + 26, C.y + 58, { size: 26, weight: 700, color: COLORS.white, align: 'left' });
      drawText(ctx, '下标 0 → 15 · 升序排列，作为二分查找的输入', C.x + 26, C.y + 86, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.85), align: 'left' });
    } else if (sceneKey === 's2') {
      drawMath(ctx, `\\mathrm{target} = ${target}`, C.x + 26, C.y + 64, { size: 29, color: COLORS.gold, glow: 4 });
      drawText(ctx, `二分查找 · 第 ${stepNo} / ${stepCount} 步`, C.x + 26, C.y + 88, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    } else if (sceneKey === 's3') {
      drawMath(ctx, `\\mathrm{pivot} = ${pivot}`, C.x + 26, C.y + 64, { size: 29, color: COLORS.gold, glow: 4 });
      drawText(ctx, `Lomuto 分区 · 扫描进度 ${scanNo} / 15`, C.x + 26, C.y + 88, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    } else {
      drawText(ctx, '递归快速排序', C.x + 26, C.y + 58, { size: 26, weight: 700, color: COLORS.white, align: 'left' });
      drawText(ctx, `已完成分区 ${doneParts} / ${totalParts} · 已锁定 ${lockedCount} / 16`, C.x + 26, C.y + 86, { size: 17, weight: 500, color: rgba(COLORS.soft, 0.88), align: 'left' });
    }
  }
}

/* ------------------------------- 轨迹 / 说明面板 ---------------------------- */
function searchDrawTraceS1(ctx, env, lay, lt) {
  const C = lay.traceCard;
  const portrait = lay.portrait;
  drawGlassCard(ctx, C.x, C.y, C.w, C.h, { accent: COLORS.cyan });
  drawText(ctx, '复杂度直觉 · 为什么先排序？', C.x + 26, C.y + (portrait ? 38 : 28), { size: portrait ? 19 : 15, weight: 700, color: rgba(COLORS.cyan, 0.95), align: 'left', letterSpacing: 0.5 });
  const u = seg(lt, 0.4, 1.7, Ease.outCubic);
  const innerX = C.x + (portrait ? 34 : 28);
  const innerW = C.w - (portrait ? 68 : 56);
  if (!portrait) {
    const rows = [
      { label: '线性扫描', max: 16, widthFrac: 1, color: COLORS.coral, y: C.y + 74, text: '最多 16 次比较' },
      { label: '二分查找', max: 5, widthFrac: 5 / 16, color: COLORS.cyan, y: C.y + 118, text: '最多 5 次比较' }
    ];
    rows.forEach((row, i) => {
      const uu = seg(lt, 0.45 + i * 0.25, 1.45 + i * 0.25, Ease.outCubic);
      drawText(ctx, row.label, innerX, row.y, { size: 19, weight: 600, color: COLORS.soft, align: 'left', baseline: 'middle' });
      const barX = innerX + 128;
      const barW = innerW - 128 - 170;
      fillRoundRect(ctx, barX, row.y - 11, barW, 22, 11, 'rgba(255,255,255,0.055)', null, 0);
      const wRun = Math.max(10, barW * row.widthFrac * uu);
      fillRoundRect(ctx, barX, row.y - 11, wRun, 22, 11, rgba(row.color, 0.32), rgba(row.color, 0.85), 1.4);
      drawText(ctx, row.text, C.x + C.w - 28, row.y, { size: 18, weight: 600, color: row.color, align: 'right', baseline: 'middle', alpha: 0.55 + 0.4 * uu });
    });
    drawText(ctx, '有序性让每次比较都能排除一半候选；乱序时则用快速排序把数组整理成有序。', innerX, C.y + C.h - 20, { size: 15, weight: 500, color: rgba(COLORS.soft, 0.75), align: 'left', baseline: 'middle' });
  } else {
    const rows = [
      { label: '线性扫描', frac: 1, color: COLORS.coral, y: C.y + 118, text: '最坏 16 次比较（O(n)）' },
      { label: '二分查找', frac: 5 / 16, color: COLORS.cyan, y: C.y + 230, text: '最坏 5 次比较（O(log n)）' }
    ];
    rows.forEach((row, i) => {
      const uu = seg(lt, 0.45 + i * 0.25, 1.45 + i * 0.25, Ease.outCubic);
      drawText(ctx, row.label, innerX, row.y - 28, { size: 23, weight: 700, color: COLORS.white, align: 'left', baseline: 'middle' });
      drawText(ctx, row.text, innerX + innerW, row.y - 28, { size: 20, weight: 600, color: row.color, align: 'right', baseline: 'middle', alpha: 0.55 + 0.4 * uu });
      fillRoundRect(ctx, innerX, row.y, innerW, 30, 15, 'rgba(255,255,255,0.055)', null, 0);
      fillRoundRect(ctx, innerX, row.y, Math.max(14, innerW * row.frac * uu), 30, 15, rgba(row.color, 0.32), rgba(row.color, 0.85), 1.5);
    });
    const tx = innerX, ty = C.y + 318;
    const lines = [
      { t: '① 有序：A[0] < A[1] < … < A[15]', c: COLORS.green, s: 22 },
      { t: '② 二分查找：比较中点后，直接丢弃不可能的一半', c: COLORS.soft, s: 21 },
      { t: '③ 快速排序：围绕 pivot 分区，把乱序数组整理成有序', c: COLORS.soft, s: 21 }
    ];
    lines.forEach((ln, i) => {
      drawText(ctx, ln.t, tx, ty + i * 48, { size: ln.s, weight: 600, color: rgba(ln.c, 0.92), align: 'left', baseline: 'middle', alpha: smoothstep(0.7 + i * 0.18, 1.1 + i * 0.18, lt) });
    });
  }
}

function searchDrawTraceS2(ctx, env, lay, info) {
  const C = lay.traceCard;
  const portrait = lay.portrait;
  const { trace, curIdx, stepU, finished } = info;
  const steps = trace.steps;
  const S = steps.length;
  const pulse = 0.5 + 0.5 * Math.sin(info.lt * TAU * 1.05);
  drawGlassCard(ctx, C.x, C.y, C.w, C.h, { accent: COLORS.cyan });
  drawText(ctx, '二分查找轨迹 · BINARY SEARCH TRACE', C.x + 26, C.y + (portrait ? 38 : 28), { size: portrait ? 19 : 15, weight: 700, color: rgba(COLORS.cyan, 0.95), align: 'left', letterSpacing: 0.5 });
  drawMath(ctx, `\\mathrm{target} = ${info.target}`, C.x + C.w - 26, C.y + (portrait ? 46 : 34), { size: portrait ? 27 : 21, color: COLORS.gold, align: 'right', glow: 4, reveal: 1 });

  const cmpText = (stp) => {
    if (stp.cmp === 'less') return `${stp.val} < ${info.target} → 右半区`;
    if (stp.cmp === 'greater') return `${stp.val} > ${info.target} → 左半区`;
    if (stp.cmp === 'eq') return `${stp.val} = ${info.target} → 命中`;
    return `空区间 → 未找到`;
  };
  const cmpColor = (stp) => {
    if (stp.cmp === 'less') return COLORS.cyan;
    if (stp.cmp === 'greater') return COLORS.coral;
    if (stp.cmp === 'eq') return COLORS.green;
    return COLORS.coral;
  };

  const resolved = finished || (curIdx === S - 1 && stepU > 0.62);
  const foundStep = steps.find((s) => s.found);

  if (!portrait) {
    const n = S;
    const innerX = C.x + 22;
    const innerW = C.w - 44;
    const gap = 10;
    const chipW = (innerW - (n - 1) * gap) / n;
    const chipY = C.y + 44;
    const chipH = 86;
    steps.forEach((stp, k) => {
      const x = innerX + k * (chipW + gap);
      const isCur = k === curIdx;
      const isDone = k < curIdx || (resolved && k === curIdx);
      const a = k > curIdx ? 0.34 : 1;
      const borderCol = isCur ? (resolved && k === S - 1 ? (stp.cmp === 'eq' ? COLORS.green : COLORS.coral) : COLORS.gold) : (isDone ? rgba(COLORS.green, 0.45) : rgba(COLORS.cyan, 0.18));
      if (isCur) {
        fillRoundRect(ctx, x, chipY, chipW, chipH, 12, rgba(COLORS.gold, 0.08 + 0.04 * pulse), rgba(borderCol, 0.55 + 0.25 * pulse), 1.8, a);
      } else {
        fillRoundRect(ctx, x, chipY, chipW, chipH, 12, 'rgba(255,255,255,0.03)', borderCol, 1.2, a);
      }
      const cx = x + 14;
      const l1 = stp.cmp === 'empty' ? `#${k + 1}  [${stp.lo}..${stp.hi}] 空` : `#${k + 1}  [${stp.lo}..${stp.hi}]  mid=${stp.mid}`;
      drawText(ctx, l1, cx, chipY + 20, { size: 15, kind: 'mono', weight: 600, color: rgba(COLORS.soft, k === curIdx ? 1 : 0.82), align: 'left', baseline: 'middle', alpha: a });
      const l2 = stp.cmp === 'empty' ? 'lo > hi' : `A[${stp.mid}] = ${stp.val}`;
      drawText(ctx, l2, cx, chipY + 44, { size: 17, weight: 700, color: k === curIdx ? COLORS.white : rgba(COLORS.soft, 0.85), align: 'left', baseline: 'middle', alpha: a });
      drawText(ctx, cmpText(stp), cx, chipY + 68, { size: 15, weight: 600, color: cmpColor(stp), align: 'left', baseline: 'middle', alpha: a });
    });
    // 底部结果行
    const ry = C.y + C.h - 24;
    if (resolved && foundStep) {
      drawText(ctx, `✓ 找到目标：A[${foundStep.mid}] = ${info.target}`, C.x + 26, ry, { size: 20, weight: 700, color: COLORS.green, align: 'left', baseline: 'middle', glow: 6, glowColor: rgba(COLORS.green, 0.6) });
    } else if (resolved) {
      drawText(ctx, `✗ 未找到 ${info.target} · 应插入下标 ${trace.insertPos}`, C.x + 26, ry, { size: 20, weight: 700, color: COLORS.coral, align: 'left', baseline: 'middle', glow: 5 });
    } else {
      drawText(ctx, '每次比较后，候选区间至少缩小一半；mid 处的元素随后被排除。', C.x + 26, ry, { size: 16, weight: 500, color: rgba(COLORS.soft, 0.72), align: 'left', baseline: 'middle' });
    }
  } else {
    const innerX = C.x + 30;
    const innerW = C.w - 60;
    const rowH = S <= 4 ? 84 : 60;
    const startOff = S <= 4 ? (4 - S) * 40 : 0;
    steps.forEach((stp, k) => {
      const y = C.y + 70 + startOff + k * rowH;
      const isCur = k === curIdx;
      const isDone = k < curIdx || (resolved && k === curIdx);
      const a = k > curIdx ? 0.32 : 1;
      const borderCol = isCur ? (resolved && k === S - 1 ? (stp.cmp === 'eq' ? COLORS.green : COLORS.coral) : COLORS.gold) : (isDone ? rgba(COLORS.green, 0.42) : rgba(COLORS.cyan, 0.16));
      if (isCur) {
        fillRoundRect(ctx, innerX, y, innerW, rowH - 8, 14, rgba(COLORS.gold, 0.08 + 0.04 * pulse), rgba(borderCol, 0.55 + 0.25 * pulse), 1.8, a);
      } else {
        fillRoundRect(ctx, innerX, y, innerW, rowH - 8, 14, 'rgba(255,255,255,0.03)', borderCol, 1.1, a);
      }
      drawText(ctx, `${k + 1}`, innerX + 30, y + (rowH - 8) / 2, { size: 21, kind: 'mono', weight: 700, color: isCur ? COLORS.gold : rgba(COLORS.soft, 0.7), align: 'center', baseline: 'middle', alpha: a });
      const l1 = stp.cmp === 'empty' ? `空区间 [${stp.lo}..${stp.hi}]` : `lo=${stp.lo}  hi=${stp.hi}  mid=${stp.mid}  ·  A[${stp.mid}]=${stp.val}`;
      drawText(ctx, l1, innerX + 62, y + 17, { size: 18, kind: 'mono', weight: 600, color: rgba(COLORS.soft, 0.9), align: 'left', baseline: 'middle', alpha: a });
      drawText(ctx, cmpText(stp), innerX + 62, y + 39, { size: 19, weight: 700, color: cmpColor(stp), align: 'left', baseline: 'middle', alpha: a });
    });
    // 结果横幅
    const by = C.y + C.h - 52;
    if (resolved && foundStep) {
      const pulseA = 0.75 + 0.25 * pulse;
      fillRoundRect(ctx, innerX, by - 26, innerW, 52, 16, rgba(COLORS.green, 0.12), rgba(COLORS.green, 0.5 * pulseA), 1.6);
      drawText(ctx, `✓ 找到目标：A[${foundStep.mid}] = ${info.target}`, C.x + C.w / 2, by, { size: 26, weight: 700, color: '#a7f3c4', align: 'center', baseline: 'middle', glow: 6, glowColor: rgba(COLORS.green, 0.5) });
    } else if (resolved) {
      fillRoundRect(ctx, innerX, by - 26, innerW, 52, 16, rgba(COLORS.coral, 0.1), rgba(COLORS.coral, 0.45), 1.6);
      drawText(ctx, `✗ 未找到 ${info.target} · 应插入下标 ${trace.insertPos}`, C.x + C.w / 2, by, { size: 23, weight: 700, color: '#ffc9c9', align: 'center', baseline: 'middle', glow: 5 });
    } else {
      drawText(ctx, '每次比较后，候选区间至少缩小一半', C.x + C.w / 2, by, { size: 21, weight: 500, color: rgba(COLORS.soft, 0.72), align: 'center', baseline: 'middle' });
    }
  }
}

function searchDrawTraceS3(ctx, env, lay, info) {
  const C = lay.traceCard;
  const portrait = lay.portrait;
  const { pivot, placed, smallCount, bigCount, unscanned, lt } = info;
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 1.05);
  drawGlassCard(ctx, C.x, C.y, C.w, C.h, { accent: COLORS.gold });
  drawText(ctx, 'Lomuto 分区 · 循环不变量', C.x + 26, C.y + (portrait ? 38 : 28), { size: portrait ? 19 : 15, weight: 700, color: rgba(COLORS.gold, 0.95), align: 'left', letterSpacing: 0.5 });
  drawMath(ctx, `\\mathrm{pivot} = ${pivot}`, C.x + C.w - 26, C.y + (portrait ? 48 : 34), { size: portrait ? 27 : 21, color: COLORS.gold, align: 'right', glow: 4, reveal: 1 });
  const boxes = [
    { label: '≤ pivot（绿区）', value: String(smallCount), color: COLORS.green },
    { label: '> pivot（红区）', value: String(bigCount), color: COLORS.coral },
    { label: '未扫描（灰区）', value: String(unscanned), color: rgba(COLORS.muted, 0.95) },
    { label: 'pivot 基准', value: String(pivot), color: COLORS.gold }
  ];
  if (!portrait) {
    const innerX = C.x + 26;
    const innerW = C.w - 52;
    const gap = 14;
    const bw = (innerW - 3 * gap) / 4;
    const by = C.y + 58;
    const bh = 76;
    boxes.forEach((b, i) => {
      const x = innerX + i * (bw + gap);
      const active = (placed && i < 2) || (!placed && i < 3);
      if (placed && (i === 0 || i === 1)) {
        fillRoundRect(ctx, x, by, bw, bh, 12, rgba(b.color, 0.08 + 0.04 * pulse), rgba(b.color, 0.35 + 0.2 * pulse), 1.3);
      } else if (!placed && i === 2) {
        fillRoundRect(ctx, x, by, bw, bh, 12, 'rgba(255,255,255,0.035)', rgba(COLORS.cyan, 0.25), 1.2);
      } else {
        fillRoundRect(ctx, x, by, bw, bh, 12, 'rgba(255,255,255,0.028)', rgba(COLORS.cyan, 0.14), 1.1);
      }
      drawText(ctx, b.label, x + 16, by + 22, { size: 14, weight: 600, color: rgba(COLORS.soft, 0.75), align: 'left', baseline: 'middle' });
      drawText(ctx, b.value, x + 16, by + 52, { size: 28, kind: 'mono', weight: 700, color: b.color, align: 'left', baseline: 'middle', glow: 4, glowColor: b.color });
      void active;
    });
    drawText(ctx, 'j 从左向右扫描：A[j] ≤ pivot 就交换到 i 处；扫描结束后把 pivot 换到 i 处，它永久就位。', innerX, C.y + C.h - 20, { size: 15, weight: 500, color: rgba(COLORS.soft, 0.75), align: 'left', baseline: 'middle' });
  } else {
    const innerX = C.x + 30;
    const innerW = C.w - 60;
    const gap = 16;
    const bw = (innerW - gap) / 2;
    const bh = 100;
    boxes.forEach((b, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = innerX + col * (bw + gap);
      const y = C.y + 76 + row * (bh + 16);
      fillRoundRect(ctx, x, y, bw, bh, 16, rgba(b.color, 0.07), rgba(b.color, 0.34 + (placed && i < 2 ? 0.14 * pulse : 0)), 1.4);
      drawText(ctx, b.label, x + 22, y + 28, { size: 19, weight: 600, color: rgba(COLORS.soft, 0.78), align: 'left', baseline: 'middle' });
      drawText(ctx, b.value, x + 22, y + 68, { size: 40, kind: 'mono', weight: 700, color: b.color, align: 'left', baseline: 'middle', glow: 5, glowColor: b.color });
    });
    const ty = C.y + 76 + 2 * (bh + 16) + 32;
    const lines = [
      'j 从左向右扫描：',
      '· A[j] ≤ pivot：交换到 i 位置，i、j 一起右移；',
      '· A[j] > pivot：j 右移，i 不动；',
      '扫描结束后 pivot 换到 i 位置，永久就位。'
    ];
    lines.forEach((t, i) => {
      drawText(ctx, t, innerX, ty + i * 38, { size: 20, weight: i === 0 ? 700 : 500, color: i === 0 ? rgba(COLORS.gold, 0.95) : rgba(COLORS.soft, 0.82), align: 'left', baseline: 'middle' });
    });
  }
}

function searchDrawTraceS4(ctx, env, lay, info) {
  const C = lay.traceCard;
  const portrait = lay.portrait;
  const { allSnaps, curSnapIdx, s4done, lockedCount, lt } = info;
  const pulse = 0.5 + 0.5 * Math.sin(lt * TAU * 1.05);
  drawGlassCard(ctx, C.x, C.y, C.w, C.h, { accent: COLORS.green });
  drawText(ctx, '递归分区日志 · RECURSION LOG', C.x + 26, C.y + (portrait ? 38 : 28), { size: portrait ? 19 : 15, weight: 700, color: rgba(COLORS.green, 0.95), align: 'left', letterSpacing: 0.5 });
  drawText(ctx, `已锁定 ${lockedCount} / 16`, C.x + C.w - 26, C.y + (portrait ? 38 : 28), { size: portrait ? 20 : 16, weight: 700, color: s4done ? COLORS.green : COLORS.gold, align: 'right', baseline: 'middle' });

  const total = allSnaps.length;
  if (!portrait) {
    const cols = 2;
    const rows = 3;
    const perPage = cols * rows;
    const innerX = C.x + 24;
    const innerW = C.w - 48;
    const gap = 12;
    const bw = (innerW - gap) / cols;
    const bh = 34;
    // 让当前项始终落在可视窗口内
    let start = 0;
    if (total > perPage) start = clamp(curSnapIdx - perPage + 2, 0, total - perPage);
    for (let k = 0; k < perPage; k++) {
      const idx = start + k;
      if (idx >= total) break;
      const sn = allSnaps[idx];
      const col = k % cols;
      const row = Math.floor(k / cols);
      const x = innerX + col * (bw + gap);
      const y = C.y + 48 + row * (bh + 8);
      const isCur = idx === curSnapIdx && !s4done;
      const isDone = idx < curSnapIdx || s4done;
      const isNow = s4done && idx === total - 1;
      const a = idx > curSnapIdx && !s4done ? 0.3 : 1;
      if (isCur) {
        fillRoundRect(ctx, x, y, bw, bh, 10, rgba(COLORS.green, 0.1 + 0.05 * pulse), rgba(COLORS.green, 0.5 + 0.25 * pulse), 1.5, a);
      } else if (isNow) {
        fillRoundRect(ctx, x, y, bw, bh, 10, rgba(COLORS.green, 0.12), rgba(COLORS.green, 0.55), 1.5, 1);
      } else {
        fillRoundRect(ctx, x, y, bw, bh, 10, 'rgba(255,255,255,0.028)', isDone ? rgba(COLORS.green, 0.24) : rgba(COLORS.cyan, 0.14), 1.1, a);
      }
      drawText(ctx, `#${idx + 1}`, x + 12, y + bh / 2, { size: 14, kind: 'mono', weight: 700, color: idx <= curSnapIdx ? COLORS.green : rgba(COLORS.muted, 0.8), align: 'left', baseline: 'middle', alpha: a });
      drawText(ctx, `[${sn.lo}..${sn.hi}]`, x + 52, y + bh / 2, { size: 14, kind: 'mono', weight: 600, color: rgba(COLORS.soft, 0.88), align: 'left', baseline: 'middle', alpha: a });
      drawText(ctx, `pivot ${sn.pivot} → p=${sn.p}`, x + bw - 12, y + bh / 2, { size: 14, kind: 'mono', weight: 600, color: idx <= curSnapIdx ? rgba(COLORS.gold, 0.92) : rgba(COLORS.muted, 0.75), align: 'right', baseline: 'middle', alpha: a });
    }
  } else {
    const rows = 8;
    const innerX = C.x + 28;
    const innerW = C.w - 56;
    const rowH = 46;
    const gap = 7;
    let start = Math.max(0, total - rows);
    if (curSnapIdx >= 0 && curSnapIdx < start) start = curSnapIdx;
    for (let k = 0; k < rows; k++) {
      const idx = start + k;
      if (idx >= total) break;
      const sn = allSnaps[idx];
      const y = C.y + 66 + k * (rowH + gap);
      const isCur = idx === curSnapIdx && !s4done;
      const isDone = idx < curSnapIdx || s4done;
      const isNow = s4done && idx === total - 1;
      const a = idx > curSnapIdx && !s4done ? 0.3 : 1;
      if (isCur) {
        fillRoundRect(ctx, innerX, y, innerW, rowH, 12, rgba(COLORS.green, 0.1 + 0.05 * pulse), rgba(COLORS.green, 0.5 + 0.25 * pulse), 1.6, a);
      } else if (isNow) {
        fillRoundRect(ctx, innerX, y, innerW, rowH, 12, rgba(COLORS.green, 0.12), rgba(COLORS.green, 0.55), 1.6, 1);
      } else {
        fillRoundRect(ctx, innerX, y, innerW, rowH, 12, 'rgba(255,255,255,0.028)', isDone ? rgba(COLORS.green, 0.24) : rgba(COLORS.cyan, 0.14), 1.1, a);
      }
      drawText(ctx, `#${idx + 1}`, innerX + 22, y + rowH / 2, { size: 19, kind: 'mono', weight: 700, color: idx <= curSnapIdx ? COLORS.green : rgba(COLORS.muted, 0.8), align: 'center', baseline: 'middle', alpha: a });
      drawText(ctx, `区间 [${sn.lo}..${sn.hi}]`, innerX + 62, y + rowH / 2, { size: 19, kind: 'mono', weight: 600, color: rgba(COLORS.soft, 0.9), align: 'left', baseline: 'middle', alpha: a });
      drawText(ctx, `pivot ${sn.pivot} → 下标 ${sn.p}`, innerX + innerW - 20, y + rowH / 2, { size: 19, kind: 'mono', weight: 600, color: idx <= curSnapIdx ? rgba(COLORS.gold, 0.92) : rgba(COLORS.muted, 0.75), align: 'right', baseline: 'middle', alpha: a });
    }
    drawText(ctx, `共 ${total} 次分区 · 每次分区至少锁定 1 个元素`, C.x + C.w / 2, C.y + C.h - 28, { size: 18, weight: 500, color: rgba(COLORS.soft, 0.68), align: 'center', baseline: 'middle' });
  }
}

/* ------------------------------- 底部陈述与公式 ----------------------------- */
function searchDrawStatementAndFormula(ctx, env, lay, info) {
  const { sceneKey, lt, target, trace, curIdx, stepU, finished, placed, pivot, pIndex, s4done, s3done } = info;
  const portrait = lay.portrait;
  const cx = env.W / 2;
  const sSize = portrait ? 40 : 30;
  const fSize = portrait ? 40 : 30;
  const sBase = lay.stmtY + 0.28 * sSize;
  const fBase = lay.formulaY + 0.28 * fSize;

  if (sceneKey === 's1') {
    drawText(ctx, '16 个互异整数 · 升序排列 · 下标 0 → 15', cx, lay.stmtY, { size: portrait ? 32 : 24, weight: 600, color: rgba(COLORS.soft, 0.9), alpha: smoothstep(0.3, 0.9, lt) });
    const parts = [
      { src: 'A[0] < A[1] < ', color: COLORS.green, gap: fSize * 0.1 },
      { src: '\\cdots', color: COLORS.muted, gap: fSize * 0.1 },
      { src: ' < A[15]', color: COLORS.green }
    ];
    const r = seg(lt, 0.5, 1.8, Ease.outCubic);
    parts.forEach((p, i) => { p.reveal = seg(r, i * 0.1, 0.5 + i * 0.1, Ease.outCubic); });
    drawMathParts(ctx, parts, cx, fBase, { size: fSize, align: 'center', glow: 6 });
    return;
  }

  if (sceneKey === 's2') {
    const stp = trace.steps[Math.max(0, curIdx)];
    const reveal = finished ? 1 : seg(stepU, 0.3, 0.68, Ease.outCubic);
    let parts = [];
    if (stp.cmp === 'less') {
      parts = [
        { src: `A[${stp.mid}] = ${stp.val}`, color: COLORS.white, gap: sSize * 0.16 },
        { src: `< ${target}`, color: COLORS.cyan, gap: sSize * 0.2 },
        { src: '\\Rightarrow', color: COLORS.muted, gap: sSize * 0.2 },
        { src: '\\text{搜索右半区}', color: COLORS.cyan }
      ];
    } else if (stp.cmp === 'greater') {
      parts = [
        { src: `A[${stp.mid}] = ${stp.val}`, color: COLORS.white, gap: sSize * 0.16 },
        { src: `> ${target}`, color: COLORS.coral, gap: sSize * 0.2 },
        { src: '\\Rightarrow', color: COLORS.muted, gap: sSize * 0.2 },
        { src: '\\text{搜索左半区}', color: COLORS.coral }
      ];
    } else if (stp.cmp === 'eq') {
      parts = [
        { src: `A[${stp.mid}] = ${stp.val}`, color: COLORS.white, gap: sSize * 0.16 },
        { src: `= ${target}`, color: COLORS.green, gap: sSize * 0.2 },
        { src: '\\Rightarrow', color: COLORS.muted, gap: sSize * 0.2 },
        { src: '\\text{找到目标}', color: COLORS.green }
      ];
    } else {
      parts = [
        { src: `\\mathrm{lo} = ${stp.lo} > \\mathrm{hi} = ${stp.hi}`, color: COLORS.coral, gap: sSize * 0.25 },
        { src: '\\Rightarrow', color: COLORS.muted, gap: sSize * 0.25 },
        { src: `\\text{未找到 } ${target}`, color: COLORS.coral }
      ];
    }
    parts.forEach((p) => { p.reveal = reveal; });
    drawMathParts(ctx, parts, cx, sBase, { size: sSize, align: 'center', glow: 6 });
    // 复杂度公式带
    const fp = [
      { src: 'T(n) =', color: COLORS.soft, gap: fSize * 0.24 },
      { src: 'O(\\log n)', color: COLORS.cyan, gap: fSize * 0.5 },
      { src: '\\mathrm{lo} \\le \\mathrm{mid} \\le \\mathrm{hi}', color: rgba(COLORS.muted, 0.95), size: fSize * 0.72 }
    ];
    fp.forEach((p) => { p.size = p.size || fSize; });
    drawMathParts(ctx, fp, cx, fBase, { size: fSize, align: 'center', glow: 6, alpha: 0.95 });
    return;
  }

  if (sceneKey === 's3') {
    if (placed) {
      drawText(ctx, `pivot = ${pivot} 已就位：左侧全部 ≤ ${pivot}，右侧全部 > ${pivot}`, cx, lay.stmtY, {
        size: portrait ? 33 : 24, weight: 600, color: '#d7f8e4', glow: 5, glowColor: rgba(COLORS.green, 0.4)
      });
      const parts = [
        { src: `A[0..${pIndex - 1}] \\le ${pivot}`, color: COLORS.green, gap: fSize * 0.8 },
        { src: `A[${pIndex + 1}..15] > ${pivot}`, color: COLORS.coral }
      ];
      drawMathParts(ctx, parts, cx, fBase, { size: fSize, align: 'center', glow: 6 });
    } else {
      const iVal = info.iCur;
      const jVal = info.jCur;
      const parts = [
        { src: `i = ${iVal}`, color: COLORS.gold, gap: sSize * 0.9 },
        { src: `j = ${jVal}`, color: COLORS.cyan, gap: sSize * 0.9 },
        { src: `\\mathrm{pivot} = ${pivot}`, color: COLORS.coral }
      ];
      drawMathParts(ctx, parts, cx, sBase, { size: sSize, align: 'center', glow: 6 });
      const fp = [
        { src: `A[0..i-1] \\le ${pivot}`, color: COLORS.green, gap: fSize * 0.7 },
        { src: `A[i..j-1] > ${pivot}`, color: COLORS.coral }
      ];
      drawMathParts(ctx, fp, cx, fBase, { size: fSize, align: 'center', glow: 5, alpha: 0.95 });
    }
    return;
  }

  // Scene 4
  if (s4done) {
    drawText(ctx, '排序完成：16 个元素全部就位', cx, lay.stmtY, { size: portrait ? 38 : 27, weight: 700, color: '#d7f8e4', glow: 8, glowColor: rgba(COLORS.green, 0.55) });
  } else {
    drawText(ctx, '递归处理左右子数组 · 每完成一次分区就锁定一个元素', cx, lay.stmtY, { size: portrait ? 31 : 23, weight: 600, color: rgba(COLORS.soft, 0.9) });
  }
  const fp = [
    { src: 'T(n) = 2T(n/2) + O(n)', color: COLORS.soft, gap: fSize * 0.3 },
    { src: '= O(n \\log n)', color: COLORS.green }
  ];
  drawMathParts(ctx, fp, cx, fBase, { size: fSize, align: 'center', glow: 6 });
}

/* --------------------------------- 主绘制 -------------------------------- */
function searchDraw(ctx, env, st) {
  const P = searchParams(st.params);
  const target = P.target;
  const lay = searchLayout(env);
  const pulse = 0.5 + 0.5 * Math.sin(st.lt * TAU * 1.05);
  const lt = st.lt;
  const dur = st.dur;
  const sid = (st.scene && st.scene.id) || '';
  const sceneKey = sid === 's2' ? 's2' : sid === 's3' ? 's3' : sid === 's4' ? 's4' : 's1';

  const trace = searchBinaryTrace(SEARCH_ARRAY, target);
  const fp = searchFirstPartition(QS_START);
  const qs = searchQuicksortTraces(QS_START);
  const firstSnap = qs.snaps[0];
  const rest = qs.snaps.slice(1);

  searchArrayBackdrop(ctx, lay);

  const extraInfo = { sceneKey, target, trace, pivot: fp.pivot, lt, dur };

  if (sceneKey === 's1') {
    /* ----------------------------- Scene 1：有序数组 --------------------------- */
    for (let i = 0; i < lay.n; i++) {
      const a = smoothstep(0.05 + i * 0.045, 0.42 + i * 0.045, lt);
      searchDrawCell(ctx, lay, i, SEARCH_ARRAY[i], {
        alpha: a,
        fill: 'rgba(15,24,40,0.88)',
        border: rgba(COLORS.cyan, 0.34),
        valueColor: COLORS.white
      });
    }
    // 有序标记：每两个数值之间的小 < 号（轻量）
    const tagsA = smoothstep(0.85, 1.4, lt);
    for (let i = 0; i < lay.n - 1; i++) {
      const r1 = searchCellRect(lay, i);
      const x = r1.x + r1.w + lay.gap / 2;
      drawText(ctx, '<', x, r1.cy, { size: lay.portrait ? 12 : 11, kind: 'mono', weight: 700, color: rgba(COLORS.green, 0.55), align: 'center', baseline: 'middle', alpha: tagsA });
    }
    const c0 = searchCellRect(lay, 0);
    const cn = searchCellRect(lay, lay.n - 1);
    drawText(ctx, `A[0] = ${SEARCH_ARRAY[0]}`, c0.cx, lay.tagY + 6, { size: lay.portrait ? 17 : 15, kind: 'mono', weight: 500, color: rgba(COLORS.muted, 0.85), alpha: tagsA });
    drawText(ctx, `A[15] = ${SEARCH_ARRAY[15]}`, cn.cx, lay.tagY + 6, { size: lay.portrait ? 17 : 15, kind: 'mono', weight: 500, color: rgba(COLORS.muted, 0.85), alpha: tagsA });
    extraInfo.stepNo = 0;
    extraInfo.stepCount = 0;
    extraInfo.scanNo = 0;
    searchDrawTop(ctx, env, lay, extraInfo);
    searchDrawStatementAndFormula(ctx, env, lay, extraInfo);
    searchDrawTraceS1(ctx, env, lay, lt);
    return;
  }

  if (sceneKey === 's2') {
    /* ----------------------------- Scene 2：二分查找 --------------------------- */
    const steps = trace.steps;
    const S = steps.length;
    const stepDur = clamp((dur - 1.3) / S, 0.55, 1.2);
    let curIdx = 0;
    let stepU = 0;
    let finished = false;
    if (lt >= 0.5) {
      const e = (lt - 0.5) / stepDur;
      if (e >= S) {
        curIdx = S - 1;
        stepU = 1;
        finished = true;
      } else {
        curIdx = Math.floor(e);
        stepU = e - curIdx;
      }
    }
    const stp = steps[curIdx];
    const isLastResolved = (curIdx === S - 1 && stepU > 0.55) || finished;
    const mid = stp.mid;
    const elim = new Set();
    if (stp.cmp === 'empty') {
      for (let i = 0; i < lay.n; i++) elim.add(i);
    } else {
      for (let i = 0; i < lay.n; i++) {
        if (i < stp.lo || i > stp.hi) elim.add(i);
      }
      if (stepU > 0.68) {
        if (stp.cmp === 'less') for (let i = stp.lo; i <= mid; i++) elim.add(i);
        if (stp.cmp === 'greater') for (let i = mid; i <= stp.hi; i++) elim.add(i);
      }
    }
    const foundResolved = isLastResolved && stp.found;
    const bracketA = stp.cmp === 'empty' ? 0 : (lt < 0.5 ? seg(lt, 0.05, 0.45, Ease.outCubic) : 1);

    for (let i = 0; i < lay.n; i++) {
      const val = SEARCH_ARRAY[i];
      const isElim = elim.has(i);
      const isMid = i === mid && stp.cmp !== 'empty';
      const isFound = isMid && foundResolved;
      let fill = 'rgba(15,24,40,0.88)';
      let border = rgba(COLORS.cyan, 0.3);
      let valueColor = COLORS.white;
      let glow = 0;
      let glowColor = COLORS.gold;
      let grow = 0;
      let alpha = 1;
      if (isElim) {
        alpha = 0.2;
        fill = 'rgba(12,18,30,0.75)';
        border = rgba(COLORS.muted, 0.22);
        valueColor = rgba(COLORS.soft, 0.7);
      } else if (isFound) {
        fill = rgba(COLORS.green, 0.2 + 0.06 * pulse);
        border = COLORS.green;
        glow = 18;
        glowColor = COLORS.green;
        valueColor = '#eafff2';
        grow = 3;
      } else if (isMid) {
        fill = rgba(COLORS.gold, 0.17 + 0.05 * pulse);
        border = COLORS.gold;
        glow = 16;
        glowColor = COLORS.gold;
        valueColor = '#fff3cf';
        grow = 3;
      }
      searchDrawCell(ctx, lay, i, val, { alpha, fill, border, valueColor, glow, glowColor, grow, indexColor: rgba(COLORS.muted, isElim ? 0.4 : 0.85) });
    }

    if (stp.cmp === 'empty') {
      drawText(ctx, `lo = ${stp.lo} > hi = ${stp.hi} · 区间为空`, lay.portrait ? env.W / 2 : env.W / 2, lay.pointerLabelY, {
        size: lay.portrait ? 24 : 19, kind: 'mono', weight: 700, color: COLORS.coral, alpha: smoothstep(0.5, 0.9, lt), glow: 4
      });
    } else {
      const labels = searchRangeLabels(lay, stp.lo, stp.hi, mid);
      searchDrawBracket(ctx, lay, stp.lo, stp.hi, labels, { u: bracketA, alpha: 1 });
    }

    if (foundResolved) {
      const r = searchCellRect(lay, mid);
      const uP = finished ? ((lt - 0.5 - S * stepDur) / 1.0) % 1 : (stepU - 0.55) / 0.45;
      const uu = clamp01(uP);
      if (uu > 0) {
        indicateShape(ctx, { type: 'rect', x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12, r: 14 }, 0.12 + uu * 0.88, { color: COLORS.green, width: 2.6, grow: 0.16, rate: 1.3, fill: false });
      }
    }

    extraInfo.curIdx = curIdx;
    extraInfo.stepU = stepU;
    extraInfo.finished = finished;
    extraInfo.resolved = isLastResolved;
    extraInfo.stepNo = curIdx + 1;
    extraInfo.stepCount = S;
    searchDrawTop(ctx, env, lay, extraInfo);
    searchDrawStatementAndFormula(ctx, env, lay, extraInfo);
    searchDrawTraceS2(ctx, env, lay, extraInfo);
    return;
  }

  if (sceneKey === 's3') {
    /* ----------------------------- Scene 3：Lomuto 分区 ------------------------ */
    const actions = fp.actions;
    const N = actions.length;
    const introT = 0.45;
    const holdT = 1.35;
    const stepDur = (dur - introT - holdT) / N;
    let aIdx = -1;
    let aU = 0;
    let s3done = false;
    if (lt >= introT) {
      const e = (lt - introT) / stepDur;
      if (e >= N) {
        s3done = true;
        aIdx = N - 1;
        aU = 1;
      } else {
        aIdx = Math.floor(e);
        aU = e - aIdx;
      }
    }
    const curAct = aIdx >= 0 ? actions[aIdx] : null;
    const placed = s3done || (curAct && curAct.type === 'place');
    let arr = QS_START;
    let iCur = 0;
    let jCur = 0;
    let scanNo = 0;
    if (curAct) {
      arr = curAct.arrayAfter;
      if (curAct.type === 'scan') {
        iCur = curAct.iAfter;
        jCur = curAct.j;
        scanNo = aIdx + 1;
      } else {
        iCur = curAct.pivotIndex;
        jCur = 14;
        scanNo = 15;
      }
    }
    const pIdx = fp.pivotIndex;
    const scanView = !placed;

    // 分区完成后的区域底板
    if (placed) {
      const lR = searchCellRect(lay, 0);
      const lE = searchCellRect(lay, pIdx - 1);
      const rS = searchCellRect(lay, pIdx + 1);
      const rE = searchCellRect(lay, lay.n - 1);
      if (pIdx > 0) {
        fillRoundRect(ctx, lR.x - 8, lay.cellsY - 8, lE.x + lE.w + 8 - (lR.x - 8), lay.cellH + 16, 16, rgba(COLORS.green, 0.055), rgba(COLORS.green, 0.22), 1.2);
      }
      if (pIdx < lay.n - 1) {
        fillRoundRect(ctx, rS.x - 8, lay.cellsY - 8, rE.x + rE.w + 8 - (rS.x - 8), lay.cellH + 16, 16, rgba(COLORS.coral, 0.05), rgba(COLORS.coral, 0.2), 1.2);
      }
    }

    for (let i = 0; i < lay.n; i++) {
      const val = arr[i];
      let fill = 'rgba(15,24,40,0.88)';
      let border = rgba(COLORS.cyan, 0.3);
      let valueColor = COLORS.white;
      let glow = 0;
      let glowColor = COLORS.gold;
      let grow = 0;
      let alpha = 1;
      if (placed) {
        if (i === pIdx) {
          fill = rgba(COLORS.green, 0.22 + 0.06 * pulse);
          border = COLORS.green;
          glow = 16;
          glowColor = COLORS.green;
          valueColor = '#eafff2';
          grow = 3;
        } else if (i < pIdx) {
          fill = rgba(COLORS.green, 0.1);
          border = rgba(COLORS.green, 0.55);
          valueColor = '#e6fff0';
        } else {
          fill = rgba(COLORS.coral, 0.09);
          border = rgba(COLORS.coral, 0.5);
          valueColor = '#fff0f0';
        }
      } else {
        if (i === lay.n - 1) { // pivot 基准（固定在最右端）
          fill = rgba(COLORS.gold, 0.16 + 0.05 * pulse);
          border = COLORS.gold;
          glow = 14;
          glowColor = COLORS.gold;
          valueColor = '#fff3cf';
          grow = 2;
        } else if (curAct && curAct.type === 'scan') {
          const isJ = i === curAct.j;
          const swappedFlash = curAct.swapped && aU < 0.85 && (i === curAct.j || i === curAct.iBefore);
          if (isJ) {
            fill = rgba(COLORS.cyan, 0.18 + 0.06 * pulse);
            border = COLORS.cyan;
            glow = 16;
            glowColor = COLORS.cyan;
            valueColor = '#eafaff';
            grow = 3;
          } else if (swappedFlash) {
            fill = rgba(COLORS.gold, 0.16);
            border = COLORS.gold;
            glow = 12;
            glowColor = COLORS.gold;
            valueColor = '#fff3cf';
          } else if (i < iCur) {
            fill = rgba(COLORS.green, 0.1);
            border = rgba(COLORS.green, 0.5);
            valueColor = '#e6fff0';
          } else if (i < jCur) {
            fill = rgba(COLORS.coral, 0.09);
            border = rgba(COLORS.coral, 0.46);
            valueColor = '#fff0f0';
          } else if (i > jCur) {
            fill = 'rgba(13,20,34,0.82)';
            border = rgba(COLORS.muted, 0.26);
            valueColor = rgba(COLORS.soft, 0.85);
          }
        }
      }
      searchDrawCell(ctx, lay, i, val, { alpha, fill, border, valueColor, glow, glowColor, grow });
    }

    if (scanView) {
      if (aIdx >= 0) {
        // i / j 指针标签
        const cI = searchCellRect(lay, clamp(iCur, 0, lay.n - 1));
        const cJ = searchCellRect(lay, clamp(jCur, 0, lay.n - 1));
        const y0 = lay.pointerLabelY;
        if (iCur === jCur) {
          drawText(ctx, `i / j`, cJ.cx, y0 - 24, { size: lay.portrait ? 23 : 19, kind: 'mono', weight: 700, color: COLORS.gold, align: 'center', baseline: 'middle', glow: 5 });
        } else {
          drawText(ctx, 'i', cI.cx, y0, { size: lay.portrait ? 24 : 20, kind: 'mono', weight: 700, color: COLORS.gold, align: 'center', baseline: 'middle', glow: 5 });
          drawText(ctx, 'j', cJ.cx, y0, { size: lay.portrait ? 24 : 20, kind: 'mono', weight: 700, color: COLORS.cyan, align: 'center', baseline: 'middle', glow: 5 });
        }
        // 指针小三角
        const tri = (x, color) => {
          ctx.save();
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.moveTo(x, lay.bracketY + 2);
          ctx.lineTo(x - 7, lay.bracketY - 9);
          ctx.lineTo(x + 7, lay.bracketY - 9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };
        tri(cI.cx, COLORS.gold);
        tri(cJ.cx, COLORS.cyan);
      }
      drawText(ctx, 'pivot', searchCellRect(lay, lay.n - 1).cx, lay.tagY + 6, { size: lay.portrait ? 18 : 15, kind: 'mono', weight: 700, color: COLORS.gold, align: 'center', baseline: 'middle', glow: 4 });
    } else {
      // 分区完成：上方区域标签，下方 pivot 已就位
      const lMidX = (searchCellRect(lay, 0).cx + searchCellRect(lay, pIdx - 1).cx) / 2;
      const rMidX = (searchCellRect(lay, pIdx + 1).cx + searchCellRect(lay, lay.n - 1).cx) / 2;
      drawChip(ctx, lMidX, lay.pointerLabelY - 4, `≤ pivot · ${pIdx} 个`, { size: lay.portrait ? 22 : 18, accent: COLORS.green, color: '#d7f8e4' });
      drawChip(ctx, rMidX, lay.pointerLabelY - 4, `> pivot · ${lay.n - 1 - pIdx} 个`, { size: lay.portrait ? 22 : 18, accent: COLORS.coral, color: '#ffd8d8' });
      drawText(ctx, 'pivot 已就位', searchCellRect(lay, pIdx).cx, lay.tagY + 8, { size: lay.portrait ? 20 : 16, kind: 'sans', weight: 700, color: COLORS.green, align: 'center', baseline: 'middle', glow: 4 });
    }

    // 状态收集
    let smallCount;
    let bigCount;
    let unscanned;
    if (placed) {
      smallCount = pIdx;
      bigCount = lay.n - 1 - pIdx;
      unscanned = 0;
    } else if (aIdx >= 0) {
      smallCount = iCur;
      bigCount = jCur + 1 - iCur;
      unscanned = 14 - jCur;
    } else {
      smallCount = 0;
      bigCount = 0;
      unscanned = 15;
    }
    extraInfo.scanNo = scanNo;
    extraInfo.placed = placed;
    extraInfo.smallCount = smallCount;
    extraInfo.bigCount = bigCount;
    extraInfo.unscanned = unscanned;
    extraInfo.iCur = iCur;
    extraInfo.jCur = jCur;
    extraInfo.pIndex = pIdx;
    searchDrawTop(ctx, env, lay, extraInfo);
    searchDrawStatementAndFormula(ctx, env, lay, extraInfo);
    searchDrawTraceS3(ctx, env, lay, extraInfo);
    return;
  }

  /* ----------------------------- Scene 4：递归完成 ---------------------------- */
  const R = rest.length;
  const introT = 0.4;
  const holdT = 1.45;
  const stepDur = R > 0 ? (dur - introT - holdT) / R : 1;
  let rIdx = -1;
  let rU = 0;
  let s4done = false;
  if (lt >= introT) {
    const e = (lt - introT) / stepDur;
    if (R === 0 || e >= R) {
      s4done = true;
      rIdx = R - 1;
      rU = 1;
    } else {
      rIdx = Math.floor(e);
      rU = e - rIdx;
    }
  }
  let arr;
  let activeRange = null;
  let curPivot = -1;
  let locked;
  if (s4done) {
    arr = qs.sorted;
    locked = [];
    for (let i = 0; i < lay.n; i++) locked.push(i);
  } else if (rIdx < 0) {
    arr = firstSnap.arrayAfter;
    locked = [firstSnap.p];
    if (R > 0) activeRange = [rest[0].lo, rest[0].hi];
  } else {
    const sn = rest[rIdx];
    arr = sn.arrayAfter;
    activeRange = [sn.lo, sn.hi];
    curPivot = sn.p;
    locked = [firstSnap.p].concat(rest.slice(0, rIdx + 1).map((s) => s.p));
  }
  const lockedSet = new Set(locked);
  const curSnapIdx = s4done ? qs.snaps.length - 1 : (rIdx >= 0 ? rIdx + 1 : 0);

  // 当前活动区间底板
  if (activeRange) {
    const rL = searchCellRect(lay, activeRange[0]);
    const rR = searchCellRect(lay, activeRange[1]);
    fillRoundRect(ctx, rL.x - 7, lay.cellsY - 7, rR.x + rR.w + 7 - (rL.x - 7), lay.cellH + 14, 15, rgba(COLORS.cyan, 0.045), rgba(COLORS.cyan, 0.22), 1.2);
  }

  for (let i = 0; i < lay.n; i++) {
    const val = arr[i];
    const isLocked = lockedSet.has(i);
    const inRange = activeRange && i >= activeRange[0] && i <= activeRange[1];
    let fill = 'rgba(15,24,40,0.88)';
    let border = rgba(COLORS.cyan, 0.3);
    let valueColor = COLORS.white;
    let glow = 0;
    let glowColor = COLORS.green;
    let grow = 0;
    let alpha = 1;
    if (s4done) {
      fill = rgba(COLORS.green, 0.15 + 0.06 * pulse);
      border = rgba(COLORS.green, 0.65 + 0.25 * pulse);
      valueColor = '#f0fff6';
      glow = 10;
      glowColor = COLORS.green;
    } else if (i === curPivot) {
      fill = rgba(COLORS.green, 0.24 + 0.06 * pulse);
      border = COLORS.green;
      glow = 18;
      glowColor = COLORS.green;
      valueColor = '#f0fff6';
      grow = 3;
    } else if (isLocked) {
      fill = rgba(COLORS.green, 0.12);
      border = rgba(COLORS.green, 0.55);
      valueColor = '#e9fff2';
    } else if (inRange) {
      fill = 'rgba(17,28,46,0.92)';
      border = rgba(COLORS.cyan, 0.5);
    } else {
      alpha = 0.62;
      valueColor = rgba(COLORS.soft, 0.9);
    }
    searchDrawCell(ctx, lay, i, val, { alpha, fill, border, valueColor, glow, glowColor, grow });
  }

  if (s4done) {
    const r0 = searchCellRect(lay, 0);
    const rn = searchCellRect(lay, lay.n - 1);
    const holdLocal = lt - (introT + R * stepDur);
    const uP = clamp01(holdLocal / 1.25);
    if (uP > 0.01) {
      const bx0 = r0.x - 4;
      const by0 = lay.cellsY - 4;
      const bw0 = rn.x + rn.w + 4 - bx0;
      const bh0 = lay.cellH + 8;
      indicateShape(ctx, { type: 'rect', x: bx0, y: by0, w: bw0, h: bh0, r: 16 }, 0.1 + seg(holdLocal, 0, 1.25, Ease.outCubic) * 0.9, { color: COLORS.gold, width: 3, grow: 0.012, rate: 1.15, fill: false });
    }
  } else if (activeRange) {
    const extraLabels = [];
    if (curPivot >= 0) extraLabels.push({ text: 'p', index: curPivot, color: COLORS.green, dx: 0, dy: -26 });
    const labels = searchRangeLabels(lay, activeRange[0], activeRange[1], -1, extraLabels);
    searchDrawBracket(ctx, lay, activeRange[0], activeRange[1], labels, { u: seg(lt, 0.05, 0.4, Ease.outCubic) || 1, alpha: 1 });
    if (curPivot >= 0) {
      const r = searchCellRect(lay, curPivot);
      const uu = clamp(rU < 0.7 ? rU / 0.7 : 0.999);
      indicateShape(ctx, { type: 'rect', x: r.x - 5, y: r.y - 5, w: r.w + 10, h: r.h + 10, r: 13 }, 0.12 + uu * 0.88, { color: COLORS.green, width: 2.4, grow: 0.14, rate: 1.35, fill: false });
    }
  }

  extraInfo.allSnaps = qs.snaps;
  extraInfo.curSnapIdx = curSnapIdx;
  extraInfo.s4done = s4done;
  extraInfo.lockedCount = locked.length;
  extraInfo.doneParts = s4done ? qs.snaps.length : curSnapIdx + 1;
  extraInfo.totalParts = qs.snaps.length;
  searchDrawTop(ctx, env, lay, extraInfo);
  searchDrawStatementAndFormula(ctx, env, lay, extraInfo);
  searchDrawTraceS4(ctx, env, lay, extraInfo);
}

const SEARCH_FILM = {
  id: 'search',
  index: 4,
  title: '二分查找与快速排序',
  short: '二分与快排',
  en: 'BINARY SEARCH · QUICKSORT',
  code: 'FILM 04',
  hue: '#4ade80',
  defaultParams: { target: 57 },
  sceneDefs() {
    return [
      {
        id: 's1', title: '有序数组 · 16 个整数', duration: 3.0,
        subtitle: '先看一组升序排列的 16 个整数（下标 0 到 15）：有序性让「每次比较都能排除一半」成为可能。'
      },
      {
        id: 's2', title: '二分查找 · 每次折半', duration: 6.0,
        subtitle: '二分查找锁定区间中点 mid：A[mid] 小于 target 就丢弃左半区，大于则丢弃右半区；16 个元素最多 5 次比较即可判定。'
      },
      {
        id: 's3', title: '快速排序 · 基准与分区', duration: 5.6,
        subtitle: '打乱同样的 16 个数字。快速排序选最后一个数为基准 pivot：扫描一遍，把 ≤ pivot 的换到左边、> pivot 的留在右边，pivot 随即就位。'
      },
      {
        id: 's4', title: '快速排序 · 递归完成', duration: 5.4,
        subtitle: '对 pivot 左右两段递归执行同样的分区：每完成一次分区，就有一个元素永久就位；整体平均时间复杂度为 O(n log n)。'
      }
    ];
  },
  facts(params) {
    const P = searchParams(params);
    const trace = searchBinaryTrace(SEARCH_ARRAY, P.target);
    const qs = searchQuicksortTraces(QS_START);
    const fp = searchFirstPartition(QS_START);
    const foundStep = trace.steps.find((s) => s.found);
    return {
      target: P.target,
      found: trace.found,
      comparisons: trace.comparisons,
      stepCount: trace.steps.length,
      steps: trace.steps,
      foundIndex: foundStep ? foundStep.mid : -1,
      insertPos: trace.insertPos,
      qsPartitions: qs.snaps.length,
      firstPivot: fp.pivot,
      firstPivotIndex: fp.pivotIndex,
      sorted: SEARCH_ARRAY.slice(),
      text: trace.found
        ? `target ${P.target} 命中 A[${foundStep.mid}]（${trace.comparisons} 次比较）`
        : `target ${P.target} 未找到 · 插入位置 ${trace.insertPos}（${trace.steps.length} 步）`
    };
  },
  draw: searchDraw
};