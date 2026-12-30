/* ============================================================================
 * MathAnim Studio · 15-common-render
 * 影片共用的屏幕坐标 / 数学公式 / 数值格式化小工具
 * ========================================================================== */

/** 以 (cx, cy) 为视觉中心绘制一段数学公式（自动按字形包围盒校正基线） */
function drawMathCentered(ctx, srcOrNode, cx, cy, opts = {}) {
  const size = opts.size || 30;
  const L = typeof srcOrNode === 'string' ? mathLayout(srcOrNode, size) : mathLayoutInternal(srcOrNode, size, null);
  const baseline = cy + (L.asc - L.desc) / 2;
  drawMath(ctx, srcOrNode, cx, baseline, { ...opts, align: 'center' });
  return L;
}

/** 以世界坐标点（虚拟 1000×560）绘制居中数学公式，字号为屏幕逻辑像素 */
function drawMathAtWorld(ctx, env, wx, wy, src, opts = {}) {
  const p = wpt(env, wx, wy);
  return drawMathCentered(ctx, src, p.x + (opts.ox || 0), p.y + (opts.oy || 0), opts);
}

/** 关闭折线：如首尾不重合则补上起点 */
function closePoly(pts) {
  if (!pts || pts.length === 0) return [];
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) return pts.slice();
  return pts.concat([{ x: a.x, y: a.y }]);
}

/** 数值格式化：最多保留 d 位小数并去掉多余的 0 */
function fmtNum(x, d = 2) {
  if (!isFinite(x)) return '∞';
  const v = Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  let s = v.toFixed(d);
  if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s;
}

/** 简单引导线：从主标签引到目标点 */
function drawLeader(ctx, x1, y1, x2, y2, color, alpha = 0.6, width = 1.6) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/** 带底色的小胶囊标签（用于标注 / 图例） */
function drawChip(ctx, x, y, text, opts = {}) {
  const size = opts.size || 20;
  const font = opts.font || fontStr(size, opts.kind || 'sans', opts.weight || 600, false);
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0.003) return { w: 0, h: 0 };
  const w = measureTextWidth(text, font) + (opts.padX === undefined ? size * 1.0 : opts.padX) * 2;
  const h = opts.h || size * 1.9;
  const bx = opts.align === 'left' ? x : opts.align === 'right' ? x - w : x - w / 2;
  const by = y - h / 2;
  const accent = opts.accent || COLORS.cyan;
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillRoundRect(ctx, bx, by, w, h, h / 2, opts.fill || 'rgba(9,13,22,0.78)', rgba(accent, opts.borderAlpha === undefined ? 0.45 : opts.borderAlpha), 1.3);
  drawText(ctx, text, bx + w / 2, y + 0.5, { font, color: opts.color || COLORS.white, align: 'center', baseline: 'middle' });
  ctx.restore();
  return { w, h, x: bx, y: by };
}

/** 点是否在多边形内（射线法，纯函数） */
function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}