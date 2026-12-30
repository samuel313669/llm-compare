/* =====================================================================
 * GeneLab Stages 1 & 2 — Canvas 分子动态舞台
 *   第一幕：旋转 3D 感 DNA 双螺旋 · RNA 聚合酶 · 转录泡 · 核苷酸飞入 · 发光 mRNA
 *   第二幕：核糖体大/小亚基 · tRNA 反密码子进位 · 氨基酸串珠 · 终止解离释放
 * ===================================================================== */
(function () {
  'use strict';
  const GL = window.GeneLab;
  const E = window.GeneEngine;
  if (!GL || !E) return;
  const $ = (id) => document.getElementById(id);
  const W1 = 1180, H1 = 360;
  const W2 = 1180, H2 = 380;
  const FONT_SANS = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  const FONT_MONO = 'Consolas, "Cascadia Code", monospace';

  const stage1 = { progress: 0, playing: true, speed: 1, complete: false, n: 0 };
  const stage2 = { progress: 0, playing: true, speed: 1, complete: false, released: false, total: 0 };
  let lastKey = '';
  let timeGlobal = 0;
  let lastTs = 0;
  let rafId = 0;
  let inited = false;

  /* ---------- 基础工具 ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  function baseColor(b) { return (E.BASE_STYLE[b] || { color: '#cbd5e1' }).color; }
  function propMeta(prop) { return E.PROP_META[prop] || E.PROP_META.stop; }

  function prepCanvas(canvas, W, H) {
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || canvas.parentElement && canvas.parentElement.clientWidth || W;
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssW * (H / W) * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(pxW / W, 0, 0, pxH / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    return ctx;
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function smoothPath(ctx, pts) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) { ctx.lineTo(pts[0].x + 0.01, pts[0].y); return; }
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const mx = (p0.x + p1.x) / 2;
      ctx.bezierCurveTo(mx, p0.y, mx, p1.y, p1.x, p1.y);
    }
  }
  function drawPill(ctx, x, y, text, opts) {
    opts = opts || {};
    const size = opts.size || 11;
    ctx.save();
    ctx.font = (opts.weight || 600) + ' ' + size + 'px ' + (opts.mono ? FONT_MONO : FONT_SANS);
    const w = ctx.measureText(text).width + (opts.padX || 14);
    const h = opts.height || (size + 12);
    const px = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x;
    roundRectPath(ctx, px, y - h / 2, w, h, h / 2);
    ctx.fillStyle = opts.bg || 'rgba(8,22,38,.86)';
    ctx.fill();
    if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = opts.color || '#cfe5fa';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + (opts.padX || 14) / 2, y + 0.5);
    ctx.restore();
    return { x: px, y: y - h / 2, w: w, h: h };
  }
  function drawSparkle(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.8;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.55, y - size * 0.55); ctx.lineTo(x + size * 0.55, y + size * 0.55);
    ctx.moveTo(x + size * 0.55, y - size * 0.55); ctx.lineTo(x - size * 0.55, y + size * 0.55);
    ctx.stroke();
    ctx.restore();
  }
  function drawBackground(ctx, W, H) {
    const bg = ctx.createRadialGradient(W / 2, H * 0.42, 30, W / 2, H * 0.42, W * 0.62);
    bg.addColorStop(0, 'rgba(20,54,88,0.38)');
    bg.addColorStop(0.62, 'rgba(8,24,43,0.14)');
    bg.addColorStop(1, 'rgba(3,9,18,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = 'rgba(125,211,252,0.045)';
    ctx.lineWidth = 1;
    for (let y = 50; y < H; y += 42) {
      ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(W - 34, y); ctx.stroke();
    }
    ctx.restore();
  }

  /* =====================================================================
   * 第一幕 · DNA 双螺旋解旋与 RNA 聚合酶转录
   * ===================================================================== */
  function drawBaseLetter(ctx, x, y, base, size, alpha) {
    const st = E.BASE_STYLE[base];
    if (!st) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 ' + size.toFixed(1) + 'px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = st.color;
    ctx.fillText(base, x, y);
    ctx.restore();
  }
  function drawStage1(time) {
    const canvas = $('transcriptionCanvas');
    if (!canvas) return;
    const ctx = prepCanvas(canvas, W1, H1);
    if (!ctx) return;
    drawBackground(ctx, W1, H1);
    const state = GL.state;
    const tpl = state.template || '';
    const coding = state.analysis.coding || '';
    const mrna = state.analysis.mrna || '';
    const n = tpl.length;
    if (!n) {
      ctx.fillStyle = '#8fa8c2';
      ctx.font = '600 14px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.fillText('暂无 DNA 序列，请输入模板链。', W1 / 2, H1 / 2);
      return;
    }
    const x0 = 96, x1 = 1082, cy = 136;
    const dx = n > 1 ? (x1 - x0) / (n - 1) : 0;
    const amp = 40;
    const p = clamp(stage1.progress, 0, n);
    const done = p >= n;
    const curBaseIdx = Math.min(n - 1, Math.floor(p + 1e-6));
    const frac = p - Math.floor(p + 1e-6);
    const bx = x0 + (n > 1 ? clamp(p, 0, n - 1) * dx : 0);
    const halfBubble = Math.min(5.2, Math.max(1.7, n * 0.14));
    const stride = n > 170 ? Math.ceil(n / 170) : 1;

    /* 环境中的游离核糖核苷酸 */
    ctx.save();
    for (let j = 0; j < 9; j++) {
      const rx = 110 + ((j * 137.5 + 40 * Math.sin(time * 0.55 + j * 1.9)) % (W1 - 220) + (W1 - 220)) % (W1 - 220);
      const ry = 48 + ((j * 61) % 70) + 10 * Math.cos(time * 0.8 + j);
      const rb = ['A', 'U', 'C', 'G'][j % 4];
      const st = E.BASE_STYLE[rb];
      ctx.globalAlpha = 0.3 + 0.12 * Math.sin(time * 1.7 + j);
      ctx.beginPath();
      ctx.arc(rx, ry, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = st.soft;
      ctx.fill();
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = st.color;
      ctx.font = '800 9.5px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rb, rx, ry);
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = 'rgba(125,211,252,0.12)';
      ctx.beginPath();
      ctx.moveTo(rx + 14, ry);
      ctx.lineTo(rx + 26, ry - 6);
      ctx.stroke();
    }
    ctx.restore();

    /* 转录泡光晕（位于双螺旋后方） */
    if (!done) {
      const rx = Math.max(62, halfBubble * dx + 38);
      const bubbleGlow = ctx.createRadialGradient(bx, cy, 8, bx, cy, rx + 36);
      bubbleGlow.addColorStop(0, 'rgba(155,140,255,0.24)');
      bubbleGlow.addColorStop(0.58, 'rgba(56,189,248,0.08)');
      bubbleGlow.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = bubbleGlow;
      ctx.beginPath();
      ctx.ellipse(bx, cy, rx + 36, 116, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 计算双螺旋各点（3D 感：旋转相位 + 深度 cos） */
    const ptsA = [], ptsB = [], rungs = [];
    for (let i = 0; i < n; i += stride) {
      const x = x0 + i * dx;
      const a = i * 0.58 + time * 1.05;
      const wave = Math.sin(a);
      const depth = Math.cos(a);
      const dist = Math.abs(i - clamp(p, 0, n - 1));
      let open = 0;
      if (!done && dist < halfBubble) open = 0.5 + 0.5 * Math.cos(Math.PI * dist / halfBubble);
      const yA0 = cy + wave * amp;
      const yB0 = cy - wave * amp;
      const yA = lerp(yA0, cy - 54, open);
      const yB = lerp(yB0, cy + 54, open);
      ptsA.push({ x: x, y: yA, depth: depth, open: open, i: i });
      ptsB.push({ x: x, y: yB, depth: -depth, open: open, i: i });
      if (open < 0.24) rungs.push({ i: i, x: x, yA: yA, yB: yB, depth: depth });
    }

    /* 碱基对横档（由远及近） */
    rungs.sort((u, v) => u.depth - v.depth);
    for (let k = 0; k < rungs.length; k++) {
      const r = rungs[k];
      const front = (r.depth + 1) / 2;
      const alpha = 0.16 + 0.46 * front;
      const grad = ctx.createLinearGradient(r.x, r.yA, r.x, r.yB);
      grad.addColorStop(0, baseColor(coding[r.i]));
      grad.addColorStop(1, baseColor(tpl[r.i]));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2 + 1.9 * front;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x, r.yA);
      ctx.lineTo(r.x, r.yB);
      ctx.stroke();
      ctx.fillStyle = baseColor(coding[r.i]);
      ctx.beginPath(); ctx.arc(r.x, r.yA, 2.5 + 1.5 * front, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = baseColor(tpl[r.i]);
      ctx.beginPath(); ctx.arc(r.x, r.yB, 2.5 + 1.5 * front, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /* 两条磷酸-核糖骨架（旋转 3D 深度由透明度与粗细表达） */
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(56,189,248,0.55)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = 'rgba(100,196,255,0.88)';
    ctx.lineWidth = 3.4;
    smoothPath(ctx, ptsA);
    ctx.stroke();
    ctx.shadowColor = 'rgba(255,179,64,0.55)';
    ctx.strokeStyle = 'rgba(255,196,100,0.9)';
    smoothPath(ctx, ptsB);
    ctx.stroke();
    ctx.restore();

    /* 螺旋上的碱基字母（正面可见） */
    const letterSize = clamp(7, 10.5, dx * 0.62);
    const showLetters = dx >= 8.5;
    for (let k = 0; k < ptsA.length; k++) {
      const a = ptsA[k], b = ptsB[k], bi = a.i;
      if (a.open < 0.18) {
        const fa = clamp((a.depth + 1) / 2, 0, 1);
        drawBaseLetter(ctx, a.x, a.y, coding[bi], letterSize, 0.25 + 0.7 * fa);
      }
      if (b.open < 0.18) {
        const fb = clamp((b.depth + 1) / 2, 0, 1);
        drawBaseLetter(ctx, b.x, b.y, tpl[bi], letterSize, 0.25 + 0.7 * fb);
      }
    }

    /* RNA 聚合酶（夹在转录泡上下两侧的半透明复合体） */
    if (!done) {
      const pulse = 1 + 0.025 * Math.sin(time * 3.2);
      const rx = Math.max(64, halfBubble * dx + 34);
      ctx.save();
      ctx.shadowColor = 'rgba(155,140,255,0.6)';
      ctx.shadowBlur = 24;
      const topGrad = ctx.createLinearGradient(bx - rx, cy - 96, bx + rx, cy - 56);
      topGrad.addColorStop(0, 'rgba(155,140,255,0.34)');
      topGrad.addColorStop(0.55, 'rgba(56,189,248,0.3)');
      topGrad.addColorStop(1, 'rgba(46,230,160,0.22)');
      ctx.fillStyle = topGrad;
      ctx.strokeStyle = 'rgba(185,176,255,0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(bx, cy - 74, rx * pulse, 27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(bx, cy + 75, (rx + 8) * pulse, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      /* 酶内部装饰小珠 */
      for (let q = -2; q <= 2; q++) {
        ctx.fillStyle = 'rgba(230,244,255,0.5)';
        ctx.beginPath();
        ctx.arc(bx + q * rx * 0.34, cy - 76 + Math.sin(q * 1.7 + time * 2) * 5, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawPill(ctx, bx, cy - 108, 'RNA 聚合酶', { align: 'center', size: 10.5, mono: false, bg: 'rgba(28,28,68,0.86)', border: 'rgba(155,140,255,0.55)', color: '#dcd6ff', padX: 14, height: 22 });
    }

    /* 已合成的 mRNA 单链（发光） */
    const my = 292;
    const synthCount = Math.min(n, Math.floor(p + 1e-6));
    const mrnaPts = [];
    for (let i = 0; i < synthCount; i++) {
      if (i % stride !== 0 && i !== synthCount - 1) continue;
      mrnaPts.push({ x: x0 + i * dx, y: my + Math.sin(i * 0.45) * 5 });
    }
    if (p > 0 && p < n) {
      const beamTargetX = x0 + curBaseIdx * dx;
      const beamTargetY = my + Math.sin(curBaseIdx * 0.45) * 5;
      ctx.save();
      const beam = ctx.createLinearGradient(bx, cy + 42, beamTargetX, beamTargetY);
      beam.addColorStop(0, 'rgba(155,140,255,0.5)');
      beam.addColorStop(1, 'rgba(46,230,160,0.35)');
      ctx.strokeStyle = beam;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(bx, cy + 42);
      ctx.quadraticCurveTo(bx + 8, (cy + 42 + beamTargetY) / 2, beamTargetX, beamTargetY);
      ctx.stroke();
      ctx.restore();
    }
    if (mrnaPts.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(46,230,160,0.75)';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = 'rgba(120,245,205,0.88)';
      ctx.lineWidth = 3.2;
      smoothPath(ctx, mrnaPts);
      ctx.stroke();
      ctx.restore();
    } else if (mrnaPts.length === 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(120,245,205,0.9)';
      ctx.beginPath();
      ctx.arc(mrnaPts[0].x, mrnaPts[0].y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const labelStride = dx < 10 ? Math.ceil(10 / Math.max(dx, 1)) : 1;
    for (let i = 0; i < synthCount; i++) {
      if (i % labelStride !== 0 && i !== synthCount - 1) continue;
      const x = x0 + i * dx;
      const y = my + Math.sin(i * 0.45) * 5;
      const st = E.BASE_STYLE[mrna[i]];
      const rr = clamp(6.4, 10.5, dx * 0.44);
      ctx.save();
      ctx.shadowColor = st.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fillStyle = st.color;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#05121f';
      ctx.font = '800 ' + clamp(8, 11, rr * 1.15).toFixed(1) + 'px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mrna[i], x, y + 0.5);
    }
    if (synthCount > 0) {
      const lastX = x0 + (synthCount - 1) * dx;
      ctx.fillStyle = '#8fe9ce';
      ctx.font = '700 11px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('5′', x0 - 22, my);
      if (p >= n) ctx.fillText('3′', Math.min(W1 - 50, lastX + 22), my);
    } else {
      ctx.fillStyle = 'rgba(143,233,206,0.7)';
      ctx.font = '700 11px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.fillText('5′', x0 - 22, my);
    }
    ctx.save();
    ctx.fillStyle = 'rgba(143,233,206,0.72)';
    ctx.font = '600 11px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.fillText('mRNA 5′→3′ · 发光单链', 40, my - 26);
    ctx.restore();

    /* 游离核糖核苷酸飞入 + 当前模板碱基 ↔ mRNA 碱基互补配对 */
    if (!done) {
      const k = curBaseIdx;
      const targetX = x0 + k * dx;
      const targetY = my + Math.sin(k * 0.45) * 5;
      const side = k % 2 === 0 ? 1 : -1;
      const sx = clamp(bx + side * 168, 80, W1 - 80);
      const sy = 48 + 12 * Math.sin(k * 1.4);
      const moveT = easeInOut(clamp(frac / 0.72, 0, 1));
      const cpx = (sx + targetX) / 2 + side * 26;
      const cpy = Math.min(sy, targetY) - 55;
      const fx = (1 - moveT) * (1 - moveT) * sx + 2 * (1 - moveT) * moveT * cpx + moveT * moveT * targetX;
      const fy = (1 - moveT) * (1 - moveT) * sy + 2 * (1 - moveT) * moveT * cpy + moveT * moveT * targetY;
      ctx.save();
      ctx.strokeStyle = 'rgba(125,211,252,0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cpx, cpy, fx, fy);
      ctx.stroke();
      ctx.restore();
      if (moveT < 0.985) {
        const st = E.BASE_STYLE[mrna[k]];
        ctx.save();
        ctx.shadowColor = st.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(fx, fy, 12.5, 0, Math.PI * 2);
        ctx.fillStyle = st.color;
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#05121f';
        ctx.font = '800 12px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mrna[k], fx, fy + 0.5);
      } else {
        const pulse = 1 + 0.16 * Math.sin((frac - 0.72) * Math.PI / 0.28);
        ctx.save();
        ctx.strokeStyle = E.BASE_STYLE[mrna[k]].color;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(targetX, targetY, 11 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      /* 转录泡内的互补配对示意：模板碱基 ↔ 新生 RNA 碱基 */
      const tBase = tpl[k], rBase = mrna[k];
      const stT = E.BASE_STYLE[tBase], stR = E.BASE_STYLE[rBase];
      const pairX = clamp(bx, 88, W1 - 88);
      const pairGlow = 0.5 + 0.5 * Math.sin(time * 4 + frac * 3);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pairX, cy - 8);
      ctx.lineTo(pairX, cy + 22);
      ctx.stroke();
      ctx.restore();
      function pairTile(cx2, cy2, base, style) {
        ctx.save();
        ctx.shadowColor = style.color;
        ctx.shadowBlur = 10 + 8 * pairGlow;
        roundRectPath(ctx, cx2 - 15, cy2 - 15, 30, 30, 8);
        ctx.fillStyle = 'rgba(5,16,30,0.92)';
        ctx.fill();
        ctx.strokeStyle = style.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = style.color;
        ctx.font = '800 14px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(base, cx2, cy2 + 0.5);
      }
      pairTile(pairX, cy + 36, tBase, stT);
      pairTile(pairX, cy + 4, rBase, stR);
      ctx.fillStyle = 'rgba(200,224,248,0.78)';
      ctx.font = '600 9.5px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.fillText('模板 ' + tBase + ' ↔ mRNA ' + rBase + ' · 互补配对', pairX, cy + 62);
    }

    /* 画布角标 */
    ctx.save();
    ctx.fillStyle = 'rgba(143,168,194,0.85)';
    ctx.font = '600 11px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('DNA 双螺旋 · 编码链 5′→3′ / 模板链 3′→5′', 36, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(207,229,250,0.9)';
    ctx.font = '700 12px ' + FONT_MONO;
    ctx.fillText(synthCount + ' / ' + n + ' nt 已转录', W1 - 36, 28);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(143,168,194,0.7)';
    ctx.font = '500 10.5px ' + FONT_SANS;
    ctx.fillText('模板链 A→U · T→A · C→G · G→C ｜ 游离核糖核苷酸逐个飞入并互补配对，合成发光 mRNA 单链', 36, H1 - 22);
    ctx.restore();
    if (done) {
      drawPill(ctx, W1 / 2, 32, '转录完成 · mRNA 单链合成完毕', { align: 'center', size: 11.5, bg: 'rgba(8,40,36,0.9)', border: 'rgba(46,230,160,0.55)', color: '#a8f5d8', padX: 18, height: 26 });
    }
  }

  /* =====================================================================
   * 第二幕 · 核糖体滑动翻译
   * ===================================================================== */
  function anticodonOf(codon) {
    const map = { A: 'U', U: 'A', C: 'G', G: 'C' };
    let out = '';
    for (let i = 0; i < codon.length; i++) out += map[codon[i]] || '?';
    return out;
  }
  function drawRibosome(ctx, x, my, sep, alpha, time) {
    const largeY = my - 68 - sep * 36;
    const smallY = my + 32 + sep * 22;
    ctx.save();
    ctx.globalAlpha = alpha;
    /* 大亚基光晕 */
    ctx.save();
    ctx.shadowColor = 'rgba(155,140,255,0.6)';
    ctx.shadowBlur = 22;
    const lg = ctx.createLinearGradient(x - 44, largeY - 34, x + 44, largeY + 34);
    lg.addColorStop(0, 'rgba(155,140,255,0.88)');
    lg.addColorStop(0.55, 'rgba(96,132,255,0.82)');
    lg.addColorStop(1, 'rgba(56,150,235,0.8)');
    ctx.fillStyle = lg;
    ctx.strokeStyle = 'rgba(200,220,255,0.62)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, largeY, 34, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 24, largeY - 6, 19, 22, -0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + 23, largeY - 8, 19, 22, 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    /* 可爱表情 */
    const blink = Math.sin(time * 1.35 + 0.5) > 0.955 ? 0.18 : 1;
    ctx.save();
    ctx.fillStyle = '#f4fbff';
    ctx.beginPath(); ctx.ellipse(x - 10, largeY + 2, 4.3, 5.2 * blink, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 10, largeY + 2, 4.3, 5.2 * blink, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0a1a2c';
    const look = Math.sin(time * 1.6) * 1.2;
    ctx.beginPath(); ctx.arc(x - 10 + look, largeY + 3, 2.1 * Math.max(0.3, blink), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 10 + look, largeY + 3, 2.1 * Math.max(0.3, blink), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,26,44,0.85)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, largeY + 9, 5.5, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    /* 腮红 */
    ctx.fillStyle = 'rgba(255,120,160,0.35)';
    ctx.beginPath(); ctx.ellipse(x - 17, largeY + 10, 4, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 17, largeY + 10, 4, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    /* 小亚基 */
    ctx.save();
    ctx.shadowColor = 'rgba(56,189,248,0.55)';
    ctx.shadowBlur = 16;
    const sg = ctx.createLinearGradient(x - 34, smallY - 15, x + 34, smallY + 15);
    sg.addColorStop(0, 'rgba(56,189,248,0.9)');
    sg.addColorStop(1, 'rgba(46,230,160,0.78)');
    ctx.fillStyle = sg;
    ctx.strokeStyle = 'rgba(200,245,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, smallY, 31, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    /* 标注 */
    ctx.fillStyle = 'rgba(220,236,255,0.78)';
    ctx.font = '600 9.5px ' + FONT_SANS;
    ctx.textAlign = 'center';
    ctx.fillText('大亚基', x, largeY - 34);
    ctx.fillText('小亚基', x, smallY + 23);
    ctx.restore();
  }
  function drawTrna(ctx, x, y, codon, residue, alpha, glow, time, showBead) {
    const anti = anticodonOf(codon);
    const pm = propMeta(residue.prop);
    ctx.save();
    ctx.globalAlpha = alpha;
    /* 氨基酸珠子（肽键形成后转移到多肽链，tRNA 变为空载） */
    const beadY = y - 72;
    if (showBead !== false) {
      const pulse = 1 + 0.05 * Math.sin(time * 4);
      ctx.save();
      ctx.shadowColor = pm.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(x, beadY, 13.5 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = pm.color;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#05111d';
      ctx.font = '800 13px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(residue.aa, x, beadY + 0.5);
      ctx.fillStyle = '#d9e9fb';
      ctx.font = '600 8.5px ' + FONT_MONO;
      ctx.fillText(residue.abbr, x, beadY - 21);
    }
    /* 连接线（仅携带氨基酸时） */
    if (showBead !== false) {
      ctx.strokeStyle = 'rgba(255,196,100,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, beadY + 13);
      ctx.lineTo(x, y - 46);
      ctx.stroke();
    }
    /* 茎环结构 */
    ctx.fillStyle = 'rgba(255,179,64,0.16)';
    ctx.strokeStyle = 'rgba(255,196,100,0.86)';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, x - 11, y - 46, 22, 36, 8);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 11, y - 50, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 11, y - 50, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 59, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    /* 反密码子小盒 */
    ctx.save();
    if (glow > 0) { ctx.shadowColor = 'rgba(255,179,64,0.9)'; ctx.shadowBlur = 14 * glow; }
    roundRectPath(ctx, x - 22, y - 12, 44, 24, 7);
    ctx.fillStyle = 'rgba(5,16,30,0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,100,0.92)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    for (let k = 0; k < 3; k++) {
      const ch = anti[k] || '?';
      const st = E.BASE_STYLE[ch] || { color: '#fff' };
      ctx.fillStyle = st.color;
      ctx.font = '800 12px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, x - 13 + k * 13, y + 0.5);
    }
    ctx.fillStyle = 'rgba(255,205,130,0.8)';
    ctx.font = '600 8.5px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.fillText('tRNA', x + 17, y - 30);
    ctx.restore();
  }
  function drawStage2(time) {
    const canvas = $('translationCanvas');
    if (!canvas) return;
    const ctx = prepCanvas(canvas, W2, H2);
    if (!ctx) return;
    drawBackground(ctx, W2, H2);
    const state = GL.state;
    const tr = state.analysis.translation;
    const steps = tr.steps;
    const residues = tr.residues;
    const total = steps.length;
    const my = 284;

    ctx.save();
    ctx.fillStyle = 'rgba(143,168,194,0.85)';
    ctx.font = '600 11px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('mRNA 5′→3′ · 三联体密码子阅读框', 36, 28);
    ctx.restore();

    if (!tr.hasStart || total === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,77,109,0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      roundRectPath(ctx, W2 / 2 - 250, H2 / 2 - 46, 500, 92, 18);
      ctx.fillStyle = 'rgba(255,77,109,0.07)';
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffb3c0';
      ctx.font = '700 16px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.fillText('未检测到起始密码子 AUG', W2 / 2, H2 / 2 - 12);
      ctx.fillStyle = '#8fa8c2';
      ctx.font = '500 12.5px ' + FONT_SANS;
      ctx.fillText('核糖体无法组装起始复合体 — 请保留模板链 TAC（对应 AUG）', W2 / 2, H2 / 2 + 16);
      ctx.restore();
      return;
    }

    const p = clamp(stage2.progress, 0, total);
    const isComplete = p >= total - 1e-9;
    const curIdx = Math.min(total - 1, Math.floor(p + 1e-6));
    const frac = isComplete ? 1 : p - Math.floor(p + 1e-6);
    const currentStep = steps[curIdx];
    const isStopStep = !!currentStep.isStop;
    const maxVisible = 26;
    const visibleCount = Math.min(total, maxVisible);
    const codonW = Math.min(54, 1010 / visibleCount);
    let windowStart = 0;
    if (total > maxVisible) windowStart = Math.max(0, Math.min(total - maxVisible, Math.floor(p) - 6));
    const xStart = (W2 - visibleCount * codonW) / 2;
    const xEnd = xStart + visibleCount * codonW;

    /* 背景 mRNA 光带 */
    ctx.save();
    roundRectPath(ctx, xStart - 18, my - 21, xEnd - xStart + 36, 42, 21);
    ctx.fillStyle = 'rgba(46,230,160,0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46,230,160,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(143,233,206,0.78)';
    ctx.font = '700 10.5px ' + FONT_MONO;
    ctx.textAlign = 'right';
    ctx.fillText('5′', xStart - 26, my + 0.5);
    ctx.textAlign = 'left';
    ctx.fillText('3′', xEnd + 26, my + 0.5);
    ctx.restore();

    if (windowStart > 0) drawPill(ctx, xStart - 16, my - 36, '… 前 ' + windowStart + ' 个密码子', { size: 9.5, mono: false, padX: 10, height: 19, bg: 'rgba(8,22,38,.7)' });
    if (windowStart + visibleCount < total) drawPill(ctx, xEnd + 16, my - 36, '后 ' + (total - windowStart - visibleCount) + ' 个 …', { size: 9.5, mono: false, padX: 10, height: 19, bg: 'rgba(8,22,38,.7)', align: 'right' });

    /* mRNA 密码子格 */
    for (let j = 0; j < visibleCount; j++) {
      const g = windowStart + j;
      const step = steps[g];
      const bx = xStart + (j + 0.5) * codonW;
      const bw = codonW - 6;
      const bh = 29;
      const isCur = !isComplete && g === curIdx;
      const isStop = step.isStop;
      const isStart = step.isStart;
      ctx.save();
      roundRectPath(ctx, bx - bw / 2, my - bh / 2, bw, bh, 8);
      if (isCur) {
        ctx.shadowColor = 'rgba(56,189,248,0.8)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(56,189,248,0.24)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
      } else if (isStop) {
        ctx.fillStyle = 'rgba(148,163,184,0.14)';
        ctx.strokeStyle = 'rgba(180,196,214,0.6)';
        ctx.lineWidth = 1.3;
      } else if (isStart) {
        ctx.fillStyle = 'rgba(46,230,160,0.15)';
        ctx.strokeStyle = 'rgba(46,230,160,0.65)';
        ctx.lineWidth = 1.4;
      } else {
        ctx.fillStyle = 'rgba(5,16,30,0.72)';
        ctx.strokeStyle = 'rgba(125,211,252,0.16)';
        ctx.lineWidth = 1;
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      const lp = Math.min(13.5, (bw - 8) / 2);
      const fs = clamp(8.5, 12, codonW * 0.26);
      for (let kk = 0; kk < 3; kk++) {
        const base = step.codon[kk];
        const st = E.BASE_STYLE[base];
        ctx.save();
        ctx.fillStyle = isStop ? '#b8c6d6' : st.color;
        ctx.font = '800 ' + fs.toFixed(1) + 'px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(base, bx + (kk - 1) * lp, my + 0.5);
        ctx.restore();
      }
      /* 密码子编号（小字，位于 mRNA 上方，避开核糖体） */
      ctx.save();
      ctx.fillStyle = isCur ? 'rgba(190,232,255,0.9)' : 'rgba(96,121,143,0.8)';
      ctx.font = '600 8px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.fillText(String(g + 1), bx, my - 24);
      ctx.restore();
    }

    /* 位移 / 释放进度 */
    const releaseT = isComplete ? 1 : (isStopStep ? easeInOut(clamp((frac - 0.30) / 0.55, 0, 1)) : 0);
    const translocate = (!isStopStep && !isComplete) ? easeInOut(clamp((frac - 0.60) / 0.36, 0, 1)) : 0;
    const riboGlobal = Math.min(total - 1, curIdx + translocate);
    const riboLocal = riboGlobal - windowStart;
    const riboX = xStart + (riboLocal + 0.5) * codonW;
    const riboAlpha = 1 - 0.38 * releaseT;
    const sep = releaseT;

    /* 多肽链长度与位置 */
    let chainCount = 0;
    if (isComplete) chainCount = residues.length;
    else if (isStopStep) chainCount = residues.length;
    else chainCount = Math.min(residues.length, curIdx + (frac >= 0.44 ? 1 : 0));

    const anchorX = riboX - 36;
    const anchorY = 168;
    const spacing = Math.max(12, Math.min(21, (anchorX - 60) / Math.max(1, chainCount)));
    const chainPts = [];
    for (let k = 0; k < chainCount; k++) {
      const t = chainCount - 1 - k;
      const x = anchorX - 14 - t * spacing - releaseT * 34;
      const y = anchorY - 14 - Math.min(64, t * 3.0) - 9 * Math.sin(t * 0.62) - releaseT * 58;
      const r = residues[k];
      const pm = propMeta(r.prop);
      chainPts.push({ x: x, y: y, r: r, pm: pm, br: Math.max(6.5, Math.min(10, spacing * 0.43)) });
    }
    /* 多肽链骨架与氨基酸珠子 */
    if (chainPts.length >= 2) {
      const pathPts = chainPts.map((pt) => ({ x: pt.x, y: pt.y }));
      ctx.save();
      ctx.strokeStyle = 'rgba(206,233,255,0.34)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      smoothPath(ctx, pathPts);
      ctx.stroke();
      ctx.restore();
    }
    if (chainPts.length === 1 && chainPts[0].pm) {
      /* 单个珠子无需骨架 */
    }
    const newestIdx = chainCount - 1;
    for (let k = 0; k < chainPts.length; k++) {
      const pt = chainPts[k];
      const isNewest = k === newestIdx && !isComplete && !isStopStep;
      const pulse = isNewest ? 1 + 0.22 * Math.max(0, Math.sin(clamp((frac - 0.44) / 0.22, 0, 1) * Math.PI)) : 1;
      ctx.save();
      ctx.shadowColor = pt.pm.color;
      ctx.shadowBlur = isNewest ? 16 : 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.br * pulse, 0, Math.PI * 2);
      ctx.fillStyle = pt.pm.color;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#05111d';
      ctx.font = '800 ' + Math.max(7.5, pt.br * 1.12).toFixed(1) + 'px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.r.aa, pt.x, pt.y + 0.5);
    }
    if (chainPts.length > 0) {
      const newest = chainPts[chainPts.length - 1];
      /* 从核糖体出口通道连到最新珠子 */
      ctx.save();
      ctx.strokeStyle = 'rgba(206,233,255,0.28)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(riboX - 24, 184);
      ctx.lineTo(Math.max(riboX - 40, newest.x + 8), newest.y + 4);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = releaseT > 0.4 ? '#a8f5d8' : 'rgba(190,220,246,0.82)';
      ctx.font = '600 10.5px ' + FONT_SANS;
      ctx.textAlign = 'left';
      ctx.fillText(releaseT > 0.4 ? ('成熟多肽链已释放 · ' + residues.length + ' aa · N端→C端') : ('新生多肽链 · ' + chainCount + ' aa'), 42, 58);
      ctx.restore();
    }

    /* 核糖体大小亚基 */
    drawRibosome(ctx, riboX, my, sep, riboAlpha, time);

    /* 进位 tRNA / 终止释放因子（A 位位于核糖体右侧，避免遮挡大亚基与当前密码子） */
    const dock = { x: riboX + Math.min(44, Math.max(30, codonW * 0.72)), y: my - 34 };
    if (!isComplete) {
      if (!isStopStep) {
        const residue = residues[curIdx] || currentStep;
        const a = easeOutCubic(clamp(frac / 0.30, 0, 1));
        const startX = Math.min(W2 - 46, riboX + 168);
        const startY = 88;
        let tx = lerp(startX, dock.x, a);
        let ty = lerp(startY, dock.y, a);
        let ta = 1;
        if (frac > 0.64) {
          const e = clamp((frac - 0.64) / 0.34, 0, 1);
          tx += e * 82;
          ty -= e * 44;
          ta = 1 - e * 0.72;
        }
        if (a > 0.55) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,196,100,' + (0.36 * clamp((a - 0.55) / 0.45, 0, 1)).toFixed(2) + ')';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(tx - 6, ty + 13);
          ctx.lineTo(riboX, my - 15);
          ctx.stroke();
          ctx.restore();
        }
        const glow = clamp(1 - Math.abs(frac - 0.45) / 0.22, 0, 1);
        drawTrna(ctx, tx, ty, currentStep.codon, residue, ta, glow, time, frac < 0.44);
        if (frac >= 0.42 && frac <= 0.58) {
          const s = Math.sin(clamp((frac - 0.42) / 0.16, 0, 1) * Math.PI);
          drawSparkle(ctx, riboX - 20, 174, 7 + 6 * s, '#fff2b0', 0.9 * s);
          drawSparkle(ctx, riboX - 6, 188, 5 + 5 * s, '#9cf5d6', 0.85 * s);
        }
      } else {
        /* 释放因子 RF */
        const a = easeOutCubic(clamp(frac / 0.30, 0, 1));
        const rx = lerp(Math.min(W2 - 46, riboX + 118), dock.x, a);
        const ry = lerp(112, dock.y - 26, a);
        const ra = 1 - 0.4 * releaseT;
        ctx.save();
        ctx.globalAlpha = ra;
        ctx.translate(rx, ry);
        ctx.shadowColor = 'rgba(255,120,150,0.6)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(255,77,109,0.2)';
        ctx.strokeStyle = 'rgba(255,150,170,0.9)';
        ctx.lineWidth = 1.8;
        roundRectPath(ctx, -19, -16, 38, 32, 10);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffd2da';
        ctx.font = '800 14px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('RF', 0, 0);
        ctx.fillStyle = 'rgba(255,180,195,0.85)';
        ctx.font = '600 8.5px ' + FONT_SANS;
        ctx.fillText('释放因子', 0, -24);
        ctx.restore();
        if (frac > 0.32 && frac < 0.7) {
          const s = Math.sin(clamp((frac - 0.32) / 0.38, 0, 1) * Math.PI);
          drawSparkle(ctx, riboX - 8, my - 24, 8 + 6 * s, '#ffd0da', 0.9 * s);
        }
      }
    }

    /* 释放阶段的光芒散点 */
    if (releaseT > 0.15) {
      for (let k = 0; k < 7; k++) {
        const ang = k * 0.9 + 0.4;
        const rad = 26 + 22 * ((k % 3) + 1) * releaseT;
        const sx = (chainPts.length ? chainPts[Math.max(0, chainPts.length - 1 - k)].x : riboX - 60) + Math.cos(ang) * rad * 0.4;
        const sy = (chainPts.length ? chainPts[Math.max(0, chainPts.length - 1 - k)].y : 130) + Math.sin(ang) * rad * 0.4;
        drawSparkle(ctx, sx, sy, 6 + 3 * releaseT, k % 2 ? '#8ff0cd' : '#ffe2a0', 0.7 * releaseT * (0.6 + 0.4 * Math.sin(time * 3 + k)));
      }
    }

    /* 底部终态提示 */
    if (isComplete) {
      const label = tr.stop
        ? ('终止密码子 ' + tr.stop.codon + ' · 肽链释放 · 核糖体解离（' + residues.length + ' aa）')
        : ('到达 mRNA 3′ 末端（未遇终止密码子）· 释放 ' + residues.length + ' aa 肽链');
      drawPill(ctx, W2 / 2, H2 - 28, label, { align: 'center', size: 11.5, bg: 'rgba(8,40,36,0.9)', border: 'rgba(46,230,160,0.5)', color: '#a8f5d8', padX: 20, height: 27 });
    } else if (currentStep.isStop) {
      drawPill(ctx, W2 / 2, H2 - 28, '遇到终止密码子 ' + currentStep.codon + ' → 释放因子进入，肽链即将释放', { align: 'center', size: 11, bg: 'rgba(48,18,26,0.88)', border: 'rgba(255,77,109,0.5)', color: '#ffb3c0', padX: 18, height: 25 });
    }
  }

  /* =====================================================================
   * DOM 控件同步
   * ===================================================================== */
  let cache1 = {}, cache2 = {};
  function setTextCached(cache, key, el, text) {
    if (!el) return;
    if (cache[key] !== text) { el.textContent = text; cache[key] = text; }
  }
  function syncStage1Controls(force) {
    const n = stage1.n;
    const playBtn = $('st1PlayBtn'), stepBtn = $('st1StepBtn'), resetBtn = $('st1ResetBtn'), scrub = $('st1Scrub'), prog = $('st1Progress'), badge = $('st1Badge');
    const disabled = n === 0;
    if (playBtn) {
      if (playBtn.disabled !== disabled) playBtn.disabled = disabled;
      const label = stage1.playing ? '暂停转录' : (stage1.complete ? '重播转录' : '播放转录');
      setTextCached(cache1, 'play', playBtn, label);
    }
    if (stepBtn && stepBtn.disabled !== disabled) stepBtn.disabled = disabled;
    if (scrub) {
      if (disabled) scrub.disabled = true; else scrub.disabled = false;
      if (scrub.max !== String(Math.max(1, n))) scrub.max = String(Math.max(1, n));
      if (document.activeElement !== scrub && (force || Math.abs(Number(scrub.value) - stage1.progress) > 0.005)) scrub.value = String(stage1.progress);
    }
    const completed = Math.min(n, Math.floor(stage1.progress + 1e-6));
    setTextCached(cache1, 'prog', prog, '已转录 ' + completed + ' / ' + n + ' nt');
    if (badge) {
      badge.textContent = stage1.playing ? 'RNA 聚合酶 · 转录中' : (stage1.complete ? '转录完成 · mRNA 全长' : '已暂停');
      badge.className = 'stage-badge' + (stage1.complete ? ' tone-ok' : '');
    }
  }
  function syncStage2Controls(force) {
    const total = stage2.total;
    const tr = GL.state.analysis.translation;
    const playBtn = $('st2PlayBtn'), stepBtn = $('st2StepBtn'), resetBtn = $('st2ResetBtn'), scrub = $('st2Scrub'), prog = $('st2Progress'), badge = $('st2Badge'), status = $('st2Status');
    const disabled = total === 0;
    if (playBtn) {
      if (playBtn.disabled !== disabled) playBtn.disabled = disabled;
      const label = stage2.playing ? '暂停翻译' : (stage2.complete ? '重播翻译' : '播放翻译');
      setTextCached(cache2, 'play', playBtn, label);
    }
    if (stepBtn && stepBtn.disabled !== disabled) stepBtn.disabled = disabled;
    if (resetBtn && resetBtn.disabled !== disabled) resetBtn.disabled = disabled;
    if (scrub) {
      scrub.disabled = disabled;
      if (scrub.max !== String(Math.max(1, total))) scrub.max = String(Math.max(1, total));
      if (document.activeElement !== scrub && (force || Math.abs(Number(scrub.value) - stage2.progress) > 0.01)) scrub.value = String(stage2.progress);
    }
    if (disabled) {
      setTextCached(cache2, 'prog', prog, '无起始密码子');
      if (badge) { badge.textContent = '核糖体 · 未组装'; badge.className = 'stage-badge tone-danger'; }
      if (status) {
        status.textContent = '未检测到起始密码子 AUG：核糖体无法组装起始复合体，翻译不会启动。';
        status.className = 'stage-status tone-danger';
      }
      return;
    }
    const curIdx = Math.min(total - 1, Math.floor(stage2.progress + 1e-6));
    const step = tr.steps[curIdx];
    if (stage2.complete) {
      setTextCached(cache2, 'prog', prog, '已释放 ' + tr.residues.length + ' aa 肽链');
      if (badge) {
        badge.textContent = tr.stop ? '终止 · 肽链释放' : '到达 3′ 末端 · 释放';
        badge.className = 'stage-badge tone-ok';
      }
      if (status) {
        const html = tr.stop
          ? '遇到终止密码子 ' + tr.stop.codon + ' → 释放因子进入，核糖体大、小亚基解离，释放 ' + tr.residues.length + ' aa 成熟多肽链。'
          : '已翻译至 mRNA 3′ 末端（未遇到终止密码子），释放 ' + tr.residues.length + ' aa 多肽链。';
        setTextCached(cache2, 'status', status, html);
        status.className = 'stage-status tone-ok';
      }
    } else {
      setTextCached(cache2, 'prog', prog, '密码子 ' + (curIdx + 1) + ' / ' + total + ' · ' + step.codon);
      if (badge) {
        badge.textContent = stage2.playing ? '核糖体 · 翻译中' : '已暂停';
        badge.className = 'stage-badge';
      }
      if (status) {
        const html = step.isStop
          ? '第 ' + step.codonNumber + ' 个密码子为终止密码子 ' + step.codon + '：没有对应 tRNA，释放因子（RF）进入，触发肽链释放与核糖体解离。'
          : '核糖体位于第 ' + step.codonNumber + ' 个密码子 ' + step.codon + '（' + step.abbr + ' · ' + step.cn + '）' + (step.isStart ? ' · 起始密码子 AUG，tRNA 携 Met 进位' : ' · 反密码子 tRNA 携 ' + step.abbr + ' 进位');
        setTextCached(cache2, 'status', status, html);
        status.className = 'stage-status' + (step.isStop ? ' tone-danger' : '');
      }
    }
  }

  /* =====================================================================
   * 重置与事件
   * ===================================================================== */
  function resetStage1(autoPlay) {
    stage1.n = (GL.state.analysis.mrna || '').length;
    stage1.progress = 0;
    stage1.complete = false;
    stage1.playing = !!autoPlay && stage1.n > 0;
    cache1 = {};
    syncStage1Controls(true);
  }
  function resetStage2(autoPlay) {
    const tr = GL.state.analysis.translation;
    stage2.total = tr.steps.length;
    stage2.progress = 0;
    stage2.complete = false;
    stage2.released = false;
    stage2.playing = !!autoPlay && stage2.total > 0;
    cache2 = {};
    syncStage2Controls(true);
  }
  function resetBoth(autoPlay) {
    resetStage1(autoPlay);
    resetStage2(autoPlay);
  }
  function onState(state, opts) {
    const key = state.template + '||' + state.referenceTemplate;
    if (key !== lastKey || (opts && opts.reason === 'preset')) {
      lastKey = key;
      resetBoth(true);
    } else {
      // 序列未变化（例如仅刷新）：同步一次文本与尺寸
      syncStage1Controls(true);
      syncStage2Controls(true);
    }
  }

  function bindControls() {
    const s1Play = $('st1PlayBtn');
    if (s1Play) s1Play.addEventListener('click', () => {
      if (stage1.n === 0) return;
      if (stage1.complete) { stage1.progress = 0; stage1.complete = false; stage1.playing = true; }
      else stage1.playing = !stage1.playing;
      syncStage1Controls(true);
    });
    const s1Step = $('st1StepBtn');
    if (s1Step) s1Step.addEventListener('click', () => {
      if (stage1.n === 0) return;
      stage1.playing = false;
      stage1.progress = Math.min(stage1.n, Math.floor(stage1.progress + 1e-6) + 1);
      stage1.complete = stage1.progress >= stage1.n;
      syncStage1Controls(true);
      drawStage1(timeGlobal);
    });
    const s1Reset = $('st1ResetBtn');
    if (s1Reset) s1Reset.addEventListener('click', () => { resetStage1(true); drawStage1(timeGlobal); });
    const s1Speed = $('st1Speed');
    if (s1Speed) s1Speed.addEventListener('change', () => { stage1.speed = Number(s1Speed.value) || 1; });
    const s1Scrub = $('st1Scrub');
    if (s1Scrub) s1Scrub.addEventListener('input', () => {
      stage1.playing = false;
      stage1.progress = clamp(Number(s1Scrub.value) || 0, 0, stage1.n);
      stage1.complete = stage1.progress >= stage1.n && stage1.n > 0;
      syncStage1Controls(true);
      drawStage1(timeGlobal);
    });

    const s2Play = $('st2PlayBtn');
    if (s2Play) s2Play.addEventListener('click', () => {
      if (stage2.total === 0) return;
      if (stage2.complete) { stage2.progress = 0; stage2.complete = false; stage2.released = false; stage2.playing = true; }
      else stage2.playing = !stage2.playing;
      syncStage2Controls(true);
    });
    const s2Step = $('st2StepBtn');
    if (s2Step) s2Step.addEventListener('click', () => {
      if (stage2.total === 0) return;
      stage2.playing = false;
      stage2.progress = Math.min(stage2.total, Math.floor(stage2.progress + 1e-6) + 1);
      stage2.complete = stage2.progress >= stage2.total;
      stage2.released = stage2.complete;
      syncStage2Controls(true);
      drawStage2(timeGlobal);
    });
    const s2Reset = $('st2ResetBtn');
    if (s2Reset) s2Reset.addEventListener('click', () => { resetStage2(true); drawStage2(timeGlobal); });
    const s2Speed = $('st2Speed');
    if (s2Speed) s2Speed.addEventListener('change', () => { stage2.speed = Number(s2Speed.value) || 1; });
    const s2Scrub = $('st2Scrub');
    if (s2Scrub) s2Scrub.addEventListener('input', () => {
      stage2.playing = false;
      stage2.progress = clamp(Number(s2Scrub.value) || 0, 0, stage2.total);
      stage2.complete = stage2.progress >= stage2.total && stage2.total > 0;
      stage2.released = stage2.complete;
      syncStage2Controls(true);
      drawStage2(timeGlobal);
    });
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.08) dt = 0.08;
    timeGlobal += dt;
    if (stage1.playing && stage1.n > 0 && stage1.progress < stage1.n) {
      stage1.progress += dt * stage1.speed * 4.6;
      if (stage1.progress >= stage1.n) {
        stage1.progress = stage1.n;
        stage1.playing = false;
        stage1.complete = true;
      }
      syncStage1Controls(false);
    }
    if (stage2.playing && stage2.total > 0 && stage2.progress < stage2.total) {
      stage2.progress += dt * stage2.speed * 1.25;
      if (stage2.progress >= stage2.total) {
        stage2.progress = stage2.total;
        stage2.playing = false;
        stage2.complete = true;
        stage2.released = true;
      }
      syncStage2Controls(false);
    }
    drawStage1(timeGlobal);
    drawStage2(timeGlobal);
    rafId = requestAnimationFrame(tick);
  }

  function init() {
    if (inited) return;
    inited = true;
    bindControls();
    rafId = requestAnimationFrame(tick);
  }

  GL.registerModule('stages12', {
    init: init,
    onState: onState,
    /* 测试 / 调试 API */
    getStage1: () => Object.assign({}, stage1),
    getStage2: () => Object.assign({}, stage2),
    setStage1Progress: (v) => { stage1.playing = false; stage1.progress = clamp(Number(v) || 0, 0, stage1.n); stage1.complete = stage1.progress >= stage1.n; syncStage1Controls(true); drawStage1(timeGlobal); },
    setStage2Progress: (v) => { stage2.playing = false; stage2.progress = clamp(Number(v) || 0, 0, stage2.total); stage2.complete = stage2.progress >= stage2.total; stage2.released = stage2.complete; syncStage2Controls(true); drawStage2(timeGlobal); },
    setPlaying: (which, playing) => {
      if (which === 1) stage1.playing = !!playing; else stage2.playing = !!playing;
      syncStage1Controls(true); syncStage2Controls(true);
    },
    setSpeed: (which, speed) => { if (which === 1) stage1.speed = speed; else stage2.speed = speed; },
    redraw: () => { drawStage1(timeGlobal); drawStage2(timeGlobal); }
  });
})();