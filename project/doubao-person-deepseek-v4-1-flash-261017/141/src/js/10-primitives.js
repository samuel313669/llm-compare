/* ============================================================================
 * MathAnim Studio · 10-primitives
 * 3Blue1Brown 风格舞台背景 + 确定性动画原语库
 *   Create / StrokeDraw   沿路径长度逐笔描画
 *   WriteText / Reveal    优雅显现文字与数学公式
 *   Transform / Morph     形状 / 点集之间平滑插值变形
 *   Highlight / Indicate  金色脉冲描边放大提示
 * 所有原语均只依赖归一化进度 u ∈ [0,1]，无任何跨帧状态。
 * ========================================================================== */

const FILM_ACCENT = {
  pythagoras: COLORS.gold,
  matrix: COLORS.cyan,
  taylor: COLORS.violet,
  search: COLORS.green,
  primitives: COLORS.cyan
};

/** 逻辑画布尺寸（内部按 1.2x 高清像素渲染） */
const CANVAS_SPEC = {
  landscape: { W: 1600, H: 900, scale: 1.2 },
  portrait: { W: 900, H: 1600, scale: 1.2 }
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** 构造渲染环境：逻辑尺寸、画幅、世界坐标系（虚拟 1000×560 居中适配） */
function makeEnv(film, aspect) {
  const spec = aspect === '9:16' ? CANVAS_SPEC.portrait : CANVAS_SPEC.landscape;
  const W = spec.W;
  const H = spec.H;
  const portrait = aspect === '9:16';
  let world;
  if (portrait) {
    const x0 = 40, x1 = 860, y0 = 330, y1 = 1205;
    const s = Math.min((x1 - x0) / 1000, (y1 - y0) / 560);
    world = { cx: W / 2, cy: (y0 + y1) / 2, s };
  } else {
    const x0 = 80, x1 = 1520, y0 = 104, y1 = 750;
    const s = Math.min((x1 - x0) / 1000, (y1 - y0) / 560);
    world = { cx: W / 2, cy: (y0 + y1) / 2, s };
  }
  return {
    W,
    H,
    portrait,
    aspect,
    pixelScale: spec.scale,
    world,
    accent: (film && FILM_ACCENT[film.id]) || COLORS.cyan,
    film
  };
}

/** 世界坐标 [-500,500]×[-280,280] → 逻辑屏幕坐标 */
function wpt(env, x, y) {
  const w = env.world;
  return { x: w.cx + x * w.s, y: w.cy + y * w.s };
}

/** 以世界坐标为中心、在屏幕空间绘制标签（字号保持逻辑像素，不在世界缩放中变小） */
function worldLabel(ctx, env, wx, wy, text, opts = {}) {
  const p = wpt(env, wx, wy);
  return drawText(ctx, text, p.x + (opts.ox || 0), p.y + (opts.oy || 0), opts);
}

/* ----------------------------- 背景：深石板蓝黑舞台 --------------------------- */
function drawBackdrop(ctx, env, t) {
  const { W, H, portrait, accent } = env;
  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  // 柔和的中心冷光 + 四周压暗
  const cx = W * 0.5;
  const cy = H * (portrait ? 0.46 : 0.44);
  const rad = Math.max(W, H) * (portrait ? 0.62 : 0.78);
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0, 'rgba(31, 56, 88, 0.48)');
  g.addColorStop(0.42, 'rgba(19, 33, 54, 0.30)');
  g.addColorStop(1, 'rgba(6, 9, 15, 0.78)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 主题色微光（左上 + 右下）
  const gA = ctx.createRadialGradient(W * 0.12, H * 0.08, 0, W * 0.12, H * 0.08, Math.min(W, H) * 0.55);
  gA.addColorStop(0, rgba(accent, 0.085));
  gA.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = gA;
  ctx.fillRect(0, 0, W, H);
  const gB = ctx.createRadialGradient(W * 0.92, H * 0.9, 0, W * 0.92, H * 0.9, Math.min(W, H) * 0.55);
  gB.addColorStop(0, rgba(COLORS.cyan, 0.06));
  gB.addColorStop(1, rgba(COLORS.cyan, 0));
  ctx.fillStyle = gB;
  ctx.fillRect(0, 0, W, H);

  // 柔和坐标网格底纹（中心对齐，每 4 格加亮）
  const step = portrait ? 50 : 52;
  const breatheK = 0.88 + 0.12 * Math.sin(t * 0.6);
  ctx.save();
  ctx.lineWidth = 1;
  const minor = new Path2D();
  const major = new Path2D();
  const ox = W / 2 - Math.floor(W / 2 / step) * step;
  const oy = H / 2 - Math.floor(H / 2 / step) * step;
  let col = 0;
  for (let x = ox; x <= W + 1; x += step) {
    const path = Math.abs(col) % 4 === 0 ? major : minor;
    path.moveTo(x + 0.5, 0);
    path.lineTo(x + 0.5, H);
    col++;
  }
  let row = 0;
  for (let y = oy; y <= H + 1; y += step) {
    const path = Math.abs(row) % 4 === 0 ? major : minor;
    path.moveTo(0, y + 0.5);
    path.lineTo(W, y + 0.5);
    row++;
  }
  ctx.strokeStyle = rgba(COLORS.cyan, 0.045 * breatheK);
  ctx.stroke(minor);
  ctx.strokeStyle = rgba(COLORS.cyan, 0.085 * breatheK);
  ctx.stroke(major);
  // 主网格交点微光点
  ctx.fillStyle = rgba(COLORS.cyan, 0.14 * breatheK);
  for (let x = ox; x <= W; x += step * 4) {
    for (let y = oy; y <= H; y += step * 4) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // 慢速流动的极光
  const ax = cx + Math.cos(t * 0.19) * W * 0.16;
  const ay = cy + Math.sin(t * 0.15) * H * 0.1;
  const gC = ctx.createRadialGradient(ax, ay, 0, ax, ay, Math.min(W, H) * 0.4);
  gC.addColorStop(0, rgba(accent, 0.05));
  gC.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = gC;
  ctx.fillRect(0, 0, W, H);

  // 确定性星尘（位置与闪烁均为时间纯函数）
  const count = portrait ? 54 : 64;
  for (let i = 0; i < count; i++) {
    const px = hash01(i * 7.13 + 1.7) * W;
    const py = hash01(i * 5.37 + 2.9) * H;
    const r = 0.7 + hash01(i * 3.77 + 4.1) * 1.7;
    const sp = 0.35 + hash01(i * 9.1 + 5.5) * 0.8;
    const ph = hash01(i * 2.3 + 6.6) * TAU;
    const tw = 0.5 + 0.5 * Math.sin(t * sp + ph);
    const a = 0.07 + 0.28 * tw * tw;
    const tint = i % 9 === 0 ? COLORS.gold : i % 3 === 0 ? COLORS.cyan : '#dfe9f6';
    ctx.fillStyle = rgba(tint, a);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }

  // 四周暗角
  const gV = ctx.createRadialGradient(cx, H * 0.48, Math.min(W, H) * 0.28, cx, H * 0.48, Math.max(W, H) * 0.72);
  gV.addColorStop(0, 'rgba(0,0,0,0)');
  gV.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = gV;
  ctx.fillRect(0, 0, W, H);

  // 底部字幕区渐变遮罩
  const gS = ctx.createLinearGradient(0, H - 170, 0, H);
  gS.addColorStop(0, 'rgba(5,8,13,0)');
  gS.addColorStop(1, 'rgba(5,8,13,0.55)');
  ctx.fillStyle = gS;
  ctx.fillRect(0, H - 170, W, 170);
  ctx.restore();
}

/* ------------------------------- 顶部章节角标 ------------------------------- */
function drawChapterBadge(ctx, env, film, scene, sceneIdx, total, lt, dur) {
  const inA = smoothstep(0, 0.55, lt);
  const outA = 1 - smoothstep(Math.max(0, dur - 0.18), dur, lt);
  const a = inA * outA;
  if (a <= 0.004) return;
  const portrait = env.portrait;
  const fLabel = portrait ? 23 : 18;
  const fTitle = portrait ? 26 : 21;
  const fontLabel = fontStr(fLabel, 'mono', 700);
  const fontTitle = fontStr(fTitle, 'sans', 600);
  const label = `SCENE ${pad2(sceneIdx + 1)} / ${pad2(total)}`;
  const title = scene.title || '';
  const wLabel = measureTextWidth(label, fontLabel);
  let wTitle = measureTextWidth(title, fontTitle);
  const padL = portrait ? 22 : 18;
  const padR = portrait ? 24 : 20;
  const dotR = portrait ? 5 : 4.2;
  const gap1 = 11;
  const gap2 = 22;
  const h = portrait ? 54 : 44;
  const x = portrait ? 30 : 38;
  const y = (portrait ? 42 : 28) + (1 - inA) * -12;
  const maxW = env.W - x * 2;
  const baseW = padL + dotR * 2 + gap1 + wLabel + gap2 + wTitle + padR;
  const overflow = baseW > maxW;
  const w = overflow ? maxW : baseW;
  const accent = env.accent;

  ctx.save();
  ctx.globalAlpha *= a;
  // 背板
  fillRoundRect(ctx, x, y, w, h, h / 2, 'rgba(9,13,22,0.72)', rgba(accent, 0.42), 1.4);
  // 顶部高光
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.clip();
  const gg = ctx.createLinearGradient(x, y, x, y + h);
  gg.addColorStop(0, 'rgba(255,255,255,0.09)');
  gg.addColorStop(0.45, 'rgba(255,255,255,0.015)');
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  const cy = y + h / 2;
  let cur = x + padL;
  // 发光圆点
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 12;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cur + dotR, cy, dotR, 0, TAU);
  ctx.fill();
  ctx.restore();
  cur += dotR * 2 + gap1;
  drawText(ctx, label, cur, cy + 0.5, { font: fontLabel, color: accent, align: 'left', baseline: 'middle', letterSpacing: 1 });
  cur += wLabel + gap2;
  // 竖分隔线
  ctx.strokeStyle = rgba(accent, 0.35);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cur - gap2 / 2, y + h * 0.28);
  ctx.lineTo(cur - gap2 / 2, y + h * 0.72);
  ctx.stroke();
  // 标题（仅在角标超出画幅时裁切省略）
  if (overflow) {
    const avail = w - (cur - x) - padR;
    let t = title;
    while (t.length > 1 && measureTextWidth(t + '…', fontTitle) > avail) t = t.slice(0, -1);
    drawText(ctx, t + '…', cur, cy + 0.5, { font: fontTitle, color: COLORS.white, align: 'left', baseline: 'middle' });
  } else {
    drawText(ctx, title, cur, cy + 0.5, { font: fontTitle, color: COLORS.white, align: 'left', baseline: 'middle' });
  }
  ctx.restore();
}

/* --------------------------- 顶部右上角工作室角标 --------------------------- */
function drawStudioMark(ctx, env, film) {
  if (env.portrait) return;
  const text = `MATHANIM STUDIO  ·  ${film.code || 'FILM'}`;
  drawText(ctx, text, env.W - 40, 48, {
    size: 15,
    kind: 'mono',
    weight: 600,
    color: rgba(COLORS.soft, 0.46),
    align: 'right',
    baseline: 'middle',
    letterSpacing: 2
  });
}

/* --------------------------- 竖屏顶部片名主视觉 --------------------------- */
function drawPortraitHeading(ctx, env, film) {
  if (!env.portrait) return;
  const accent = env.accent;
  const cx = env.W / 2;
  drawText(ctx, film.title, cx, 178, {
    size: 52,
    kind: 'sans',
    weight: 800,
    color: COLORS.white,
    align: 'center',
    glow: 16,
    glowColor: rgba(accent, 0.55)
  });
  drawText(ctx, film.en || film.code || '', cx, 238, {
    size: 21,
    kind: 'mono',
    weight: 600,
    color: rgba(accent, 0.85),
    align: 'center',
    letterSpacing: 3.5
  });
  // 装饰细线
  const lw = 120 * smoothstep(0.2, 1.4, env.filmTime || 0);
  if (lw > 1) {
    ctx.save();
    ctx.strokeStyle = rgba(accent, 0.65);
    ctx.lineWidth = 2;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(cx - lw, 268);
    ctx.lineTo(cx + lw, 268);
    ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------- 底部字幕条 ------------------------------- */
function drawSubtitle(ctx, env, scene, lt, dur) {
  const text = (scene.subtitle || '').trim();
  if (!text) return;
  const a = windowAlpha(lt, dur, 0.26, 0.22);
  if (a <= 0.003) return;
  const portrait = env.portrait;
  const size = portrait ? 39 : 27;
  const weight = 500;
  const font = fontStr(size, 'sans', weight);
  const maxTextW = portrait ? env.W - 130 : env.W - 360;
  let lines = wrapLines(text, font, maxTextW);
  if (lines.length > 3) {
    lines = lines.slice(0, 3);
    lines[2] = lines[2].slice(0, Math.max(1, lines[2].length - 1)) + '…';
  }
  const m = getMeasureCtx();
  m.font = font;
  let textW = 0;
  for (const line of lines) textW = Math.max(textW, m.measureText(line).width);
  const lineH = Math.round(size * 1.4);
  const padX = portrait ? 36 : 30;
  const padY = portrait ? 19 : 13;
  const boxW = Math.min(env.W - 44, Math.max(portrait ? 380 : 300, textW + padX * 2));
  const boxH = lines.length * lineH + padY * 2 - (lineH - size) * 0.35;
  const cx = env.W / 2;
  const bottomMargin = portrait ? 56 : 24;
  const bx = cx - boxW / 2;
  const by = env.H - bottomMargin - boxH;
  const ease = Ease.outCubic(clamp01(lt / 0.34));
  const slide = (1 - ease) * 12;

  ctx.save();
  ctx.globalAlpha *= a;
  const yy = by + slide;
  // 字幕条背板
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  roundRectPath(ctx, bx, yy, boxW, boxH, portrait ? 24 : 18);
  ctx.fillStyle = 'rgba(8,12,20,0.82)';
  ctx.fill();
  ctx.restore();
  roundRectPath(ctx, bx, yy, boxW, boxH, portrait ? 24 : 18);
  ctx.strokeStyle = 'rgba(255,255,255,0.085)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 左侧主题色小竖条
  ctx.save();
  ctx.fillStyle = env.accent;
  ctx.shadowColor = env.accent;
  ctx.shadowBlur = 8;
  roundRectPath(ctx, bx + (portrait ? 15 : 12), yy + boxH * 0.24, portrait ? 4 : 3.2, boxH * 0.52, 2);
  ctx.fill();
  ctx.restore();
  // 字幕文字
  const textNoBarW = boxW - padX * 2;
  void textNoBarW;
  lines.forEach((line, i) => {
    const ly = yy + padY - (lineH - size) * 0.175 + i * lineH + lineH / 2 + (portrait ? 0 : 1);
    drawText(ctx, line, cx, ly, { font, color: '#f2f6fb', align: 'center', baseline: 'middle' });
  });
  ctx.restore();
}

/* --------------------------------- 箭头 ---------------------------------- */
function drawArrow(ctx, from, to, opts = {}) {
  const u = opts.u === undefined ? 1 : clamp01(opts.u);
  if (u <= 0.001) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return;
  const ux = dx / L;
  const uy = dy / L;
  const color = opts.color || COLORS.cyan;
  const width = opts.width === undefined ? 4 : opts.width;
  const head = opts.head === undefined ? 16 : opts.head;
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  const tip = { x: from.x + dx * u, y: from.y + dy * u };
  strokePoly(ctx, [from, tip], {
    u: 1,
    color,
    width,
    glow: opts.glow === undefined ? 12 : opts.glow,
    alpha,
    cap: 'round'
  });
  // 箭头头部
  const ha = smoothstep(0.72, 1, u) * (opts.headAlpha === undefined ? 1 : opts.headAlpha);
  if (ha > 0.01) {
    const ang = Math.atan2(dy, dx);
    const hl = head * (0.55 + 0.45 * ha);
    const spread = opts.headSpread || 0.46;
    const p1 = { x: tip.x - Math.cos(ang - spread) * hl, y: tip.y - Math.sin(ang - spread) * hl };
    const p2 = { x: tip.x - Math.cos(ang + spread) * hl, y: tip.y - Math.sin(ang + spread) * hl };
    ctx.save();
    ctx.globalAlpha *= alpha * ha;
    if (opts.glow !== 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = opts.glow === undefined ? 12 : opts.glow;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/* ------------------------------ 玻璃拟态信息卡 ------------------------------ */
function drawGlassCard(ctx, x, y, w, h, opts = {}) {
  const accent = opts.accent || COLORS.cyan;
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRectPath(ctx, x, y, w, h, opts.r === undefined ? 16 : opts.r);
  ctx.fillStyle = opts.fill || 'rgba(10,15,25,0.76)';
  ctx.fill();
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, opts.r === undefined ? 16 : opts.r);
  ctx.strokeStyle = rgba(accent, 0.34);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 顶部细高光
  ctx.save();
  roundRectPath(ctx, x, y, w, h, opts.r === undefined ? 16 : opts.r);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h * 0.55);
  g.addColorStop(0, 'rgba(255,255,255,0.075)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h * 0.55);
  // 左侧主题色光条
  ctx.fillStyle = rgba(accent, 0.9);
  ctx.fillRect(x, y + 12, 3, h - 24);
  ctx.restore();
  ctx.restore();
}

/* -------------------------- 直角标记 / 括号等图形 -------------------------- */
function drawRightAngleMark(ctx, corner, dirA, dirB, size, color, opts = {}) {
  const u = opts.u === undefined ? 1 : clamp01(opts.u);
  const a = vNorm(dirA);
  const b = vNorm(dirB);
  const p1 = { x: corner.x + a.x * size, y: corner.y + a.y * size };
  const p2 = { x: corner.x + a.x * size + b.x * size, y: corner.y + a.y * size + b.y * size };
  const p3 = { x: corner.x + b.x * size, y: corner.y + b.y * size };
  strokePoly(ctx, [p1, p2, p3], { u, color, width: opts.width || 2.4, glow: opts.glow === undefined ? 6 : opts.glow, alpha: opts.alpha === undefined ? 1 : opts.alpha });
}

/* ============================================================================
 * 确定性动画原语库
 * ========================================================================== */
function revealText(ctx, text, x, y, u, opts = {}) {
  const size = opts.size || 32;
  const font = opts.font || fontStr(size, opts.kind || 'sans', opts.weight || 700, !!opts.italic);
  const k = clamp01(opts.ease ? opts.ease(clamp01(u)) : u);
  if (k <= 0) return 0;
  const str = String(text);
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0) return 0;
  if (k >= 1 - 1e-6) {
    return drawText(ctx, str, x, y, { ...opts, font, alpha, size });
  }
  const chars = Array.from(str);
  const m = getMeasureCtx();
  m.font = font;
  const widths = chars.map((c) => m.measureText(c).width);
  const totalW = widths.reduce((a, b) => a + b, 0);
  const align = opts.align || 'center';
  let cur = align === 'left' ? x : align === 'right' ? x - totalW : x - totalW / 2;
  const spread = opts.stagger === undefined ? 0.58 : opts.stagger;
  const rise = opts.rise === undefined ? size * 0.34 : opts.rise;
  const color = opts.color || COLORS.white;
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = opts.baseline || 'middle';
  ctx.textAlign = 'left';
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = (opts.letterSpacing || 0) + 'px';
  if (opts.glow) {
    ctx.shadowColor = opts.glowColor || color;
    ctx.shadowBlur = opts.glow;
  }
  ctx.fillStyle = color;
  for (let i = 0; i < chars.length; i++) {
    const a = staggerAlpha(k, i, chars.length, spread);
    if (a > 0.004) {
      ctx.globalAlpha = alpha * a;
      ctx.fillText(chars[i], cur, y + (1 - a) * rise);
    }
    cur += widths[i];
  }
  ctx.restore();
  return totalW;
}

/** 金色脉冲描边放大提示：shape = {type:'rect'|'roundRect'|'poly'|'circle', ...} */
function indicateShape(ctx, shape, u, opts = {}) {
  const k = clamp01(u);
  if (k <= 0) return 0;
  const color = opts.color || COLORS.gold;
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  const gate = smoothstep(0, 0.09, k) * alpha;
  if (gate <= 0.003) return 0;
  const wave = Math.sin(k * TAU * (opts.rate || 1.5));
  const pulse = 0.68 + 0.32 * wave;
  const scale = 1 + (opts.grow === undefined ? 0.045 : opts.grow) * (0.55 + 0.45 * pulse);
  const width = opts.width === undefined ? 3 : opts.width;
  const glow = opts.glow === undefined ? 24 : opts.glow;

  const strokeWithGlow = (drawFn) => {
    // 柔光宽描边
    ctx.save();
    ctx.globalAlpha *= gate * pulse * 0.42;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * 3.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawFn();
    ctx.stroke();
    ctx.restore();
    // 高亮芯线
    ctx.save();
    ctx.globalAlpha *= gate;
    ctx.strokeStyle = lighten(color, 0.28);
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    drawFn();
    ctx.stroke();
    ctx.restore();
  };

  if (shape.type === 'circle') {
    const r = shape.r * scale;
    if (opts.fill !== false) {
      ctx.save();
      ctx.globalAlpha *= gate * (0.05 + 0.06 * pulse);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(shape.x, shape.y, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    strokeWithGlow(() => {
      ctx.beginPath();
      ctx.arc(shape.x, shape.y, r, 0, TAU);
    });
  } else if (shape.type === 'poly') {
    const b = polyBounds(shape.pts);
    const pts = shape.pts.map((p) => ({
      x: b.cx + (p.x - b.cx) * scale,
      y: b.cy + (p.y - b.cy) * scale
    }));
    if (opts.fill !== false) {
      ctx.save();
      ctx.globalAlpha *= gate * (0.05 + 0.05 * pulse);
      ctx.fillStyle = color;
      tracePath(ctx, pts, true);
      ctx.fill();
      ctx.restore();
    }
    strokeWithGlow(() => {
      tracePath(ctx, pts, true);
    });
  } else {
    const x = shape.x;
    const y = shape.y;
    const w = shape.width === undefined ? shape.w : shape.width;
    const h = shape.height === undefined ? shape.h : shape.height;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const sw = w * scale;
    const sh = h * scale;
    const r = (shape.r === undefined ? 16 : shape.r) * scale;
    if (opts.fill !== false) {
      ctx.save();
      ctx.globalAlpha *= gate * (0.05 + 0.05 * pulse);
      ctx.fillStyle = color;
      roundRectPath(ctx, cx - sw / 2, cy - sh / 2, sw, sh, r);
      ctx.fill();
      ctx.restore();
    }
    strokeWithGlow(() => {
      roundRectPath(ctx, cx - sw / 2, cy - sh / 2, sw, sh, r);
    });
  }
  return gate * pulse;
}

/** 原语库对外封装：Create / StrokeDraw / WriteText / Reveal / Transform / Morph / Highlight / Indicate */
const Primitives = {
  Create(ctx, pts, u, opts = {}) {
    const uu = opts.ease ? opts.ease(clamp01(u)) : clamp01(u);
    strokePoly(ctx, pts, { ...opts, u: uu });
  },
  StrokeDraw(ctx, pts, u, opts = {}) {
    this.Create(ctx, pts, u, opts);
  },
  WriteText(ctx, text, x, y, u, opts = {}) {
    return revealText(ctx, text, x, y, u, opts);
  },
  Reveal(ctx, text, x, y, u, opts = {}) {
    return revealText(ctx, text, x, y, u, opts);
  },
  RevealMath(ctx, srcOrNode, x, baselineY, u, opts = {}) {
    return drawMath(ctx, srcOrNode, x, baselineY, { ...opts, reveal: clamp01(u) });
  },
  Transform(ctx, A, B, u, opts = {}) {
    const k = opts.ease ? opts.ease(clamp01(u)) : clamp01(u);
    const pts = morphPoints(A, B, k, opts.samples);
    const alpha = opts.alpha === undefined ? 1 : opts.alpha;
    if (opts.fill) fillPoly(ctx, pts, opts.fill, (opts.fillAlpha === undefined ? 0.14 : opts.fillAlpha) * alpha);
    strokePoly(ctx, pts, { ...opts, u: opts.drawU === undefined ? 1 : opts.drawU, alpha });
    return pts;
  },
  Morph(ctx, A, B, u, opts = {}) {
    return this.Transform(ctx, A, B, u, opts);
  },
  Highlight(ctx, shape, u, opts = {}) {
    return indicateShape(ctx, shape, u, opts);
  },
  Indicate(ctx, shape, u, opts = {}) {
    return indicateShape(ctx, shape, u, opts);
  }
};

window.MA = window.MA || {};
window.MA.Primitives = Primitives;
window.MA.Ease = Ease;
window.MA.geom = { partialPolyline, gResample, morphPoints, polyLength, gCircle, gRect, gLine, gFunc };