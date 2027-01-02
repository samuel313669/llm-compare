/* ============================================================================
 * MathAnim Studio · 00-core
 * 数学基础 / 缓动 / 颜色 / 几何 / 通用 Canvas 绘制
 * 一切几何状态都只是时间 t 的纯函数，绝不保存跨帧累加状态。
 * ========================================================================== */

const COLORS = Object.freeze({
  bg: '#0d1117',
  bgDeep: '#070b12',
  panel: '#111827',
  cyan: '#58c4dd',
  gold: '#ffd166',
  coral: '#ff6b6b',
  green: '#4ade80',
  blue: '#7aa2f7',
  violet: '#b794f6',
  white: '#eef4fb',
  soft: '#c7d3e3',
  muted: '#8796aa',
  dim: '#42506a'
});

const FONT = Object.freeze({
  sans: '"Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif',
  math: '"Cambria Math", "STIX Two Math", "Times New Roman", Georgia, serif',
  mono: '"Cascadia Mono", "Consolas", "SFMono-Regular", Menlo, monospace'
});

const TAU = Math.PI * 2;
const PI = Math.PI;

/* --------------------------------- 标量工具 -------------------------------- */
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));
const remap = (v, a, b, c, d) => lerp(c, d, clamp01(invLerp(a, b, v)));

/** 归一化时间段 [start, end] → 进度 [0,1]，可附带缓动函数 */
const seg = (t, start, end, easeFn) => {
  const u = clamp01((t - start) / (Math.abs(end - start) < 1e-9 ? 1e-9 : end - start));
  return easeFn ? easeFn(u) : u;
};

/** 钟形包络：0 → 1 → 0 */
const bell = (u) => {
  const x = clamp01(u);
  return Math.sin(PI * x);
};

/** 平滑窗口：进入 fadeIn 秒淡入、结束前 fadeOut 秒淡出 */
const windowAlpha = (lt, dur, fadeIn = 0.35, fadeOut = 0.35) =>
  Math.min(smoothstep(0, fadeIn, lt), 1 - smoothstep(dur - fadeOut, dur, lt));

function smoothstep(a, b, x) {
  const t = clamp01(invLerp(a, b, x));
  return t * t * (3 - 2 * t);
}

/** 双曲正切式软限幅，用于 Matrix 防溢出等场景 */
const softClamp = (v, lim) => lim * Math.tanh(v / lim);

/* --------------------------------- 缓动函数 -------------------------------- */
const Ease = {
  linear: (u) => u,
  inQuad: (u) => u * u,
  outQuad: (u) => 1 - (1 - u) * (1 - u),
  inOutQuad: (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2),
  inCubic: (u) => u * u * u,
  outCubic: (u) => 1 - Math.pow(1 - u, 3),
  inOutCubic: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  inQuart: (u) => u * u * u * u,
  outQuart: (u) => 1 - Math.pow(1 - u, 4),
  inOutQuart: (u) => (u < 0.5 ? 8 * u * u * u * u : 1 - Math.pow(-2 * u + 2, 4) / 2),
  inQuint: (u) => u * u * u * u * u,
  outQuint: (u) => 1 - Math.pow(1 - u, 5),
  inOutQuint: (u) => (u < 0.5 ? 16 * u ** 5 : 1 - Math.pow(-2 * u + 2, 5) / 2),
  inSine: (u) => 1 - Math.cos((u * PI) / 2),
  outSine: (u) => Math.sin((u * PI) / 2),
  inOutSine: (u) => -(Math.cos(PI * u) - 1) / 2,
  inExpo: (u) => (u <= 0 ? 0 : Math.pow(2, 10 * u - 10)),
  outExpo: (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u)),
  inOutExpo: (u) =>
    u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? Math.pow(2, 20 * u - 10) / 2 : (2 - Math.pow(2, -20 * u + 10)) / 2,
  outBack: (u) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  },
  inOutBack: (u) => {
    const c1 = 1.70158;
    const c2 = c1 * 1.525;
    return u < 0.5
      ? (Math.pow(2 * u, 2) * ((c2 + 1) * 2 * u - c2)) / 2
      : (Math.pow(2 * u - 2, 2) * ((c2 + 1) * (u * 2 - 2) + c2) + 2) / 2;
  }
};

/* --------------------------------- 颜色工具 -------------------------------- */
const _rgbCache = new Map();
function hexToRgb(hex) {
  let c = _rgbCache.get(hex);
  if (c) return c;
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  c = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  _rgbCache.set(hex, c);
  return c;
}
function rgba(hex, a = 1) {
  const c = hexToRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${clamp01(a)})`;
}
function rgbaRaw(r, g, b, a = 1) {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${clamp01(a)})`;
}
function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const k = clamp01(t);
  const to = (v) => ('0' + Math.round(v).toString(16)).slice(-2);
  return '#' + to(lerp(A.r, B.r, k)) + to(lerp(A.g, B.g, k)) + to(lerp(A.b, B.b, k));
}
function lighten(hex, amt) {
  return mixHex(hex, '#ffffff', amt);
}
function darken(hex, amt) {
  return mixHex(hex, '#000000', amt);
}

/* --------------------------------- 伪随机 --------------------------------- */
/** 确定性哈希，输入整数返回 [0,1)，用于星空 / 粒子等纯函数装饰 */
function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------------- 点与折线 -------------------------------- */
const P = (x, y) => ({ x, y });
const vSub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const vAdd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const vScale = (a, k) => ({ x: a.x * k, y: a.y * k });
const vLen = (a) => Math.hypot(a.x, a.y);
const vDot = (a, b) => a.x * b.x + a.y * b.y;
const vNorm = (a) => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};
const vLerp = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const vRot = (p, ang, cx = 0, cy = 0) => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
};
const vMid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function gLine(x1, y1, x2, y2) {
  return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
}
function gRect(x, y, w, h) {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y }
  ];
}
function gRoundRectPts(x, y, w, h, r, n = 6) {
  const rr = Math.min(r, w / 2, h / 2);
  const pts = [];
  const corner = (cx, cy, a0) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (PI / 2);
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }
  };
  corner(x + w - rr, y + rr, -PI / 2);
  corner(x + w - rr, y + h - rr, 0);
  corner(x + rr, y + h - rr, PI / 2);
  corner(x + rr, y + rr, PI);
  pts.push({ x: pts[0].x, y: pts[0].y });
  return pts;
}
function gCircle(cx, cy, r, n = 96, start = -PI / 2, sweep = TAU) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * sweep;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}
function gEllipse(cx, cy, rx, ry, n = 96, start = -PI / 2, sweep = TAU) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * sweep;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}
function gFunc(fn, x0, x1, n = 160) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n);
    pts.push({ x, y: fn(x) });
  }
  return pts;
}
function gMap(pts, fn) {
  return pts.map((p, i) => {
    const q = fn(p, i);
    return { x: q.x, y: q.y };
  });
}
function gAffine(pts, a, b, c, d, e, f) {
  return pts.map((p) => ({ x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f }));
}

function polyLength(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return total;
}

/** 沿折线弧长截取 [0, u] 的部分，返回用于描边的点列与终点信息（纯函数） */
function partialPolyline(pts, u) {
  if (!pts || pts.length === 0) return { pts: [], total: 0, drawn: 0, end: null };
  const k = clamp01(u);
  const total = polyLength(pts);
  if (k <= 0) return { pts: [pts[0]], total, drawn: 0, end: pts[0] };
  if (k >= 1 || total < 1e-9) return { pts: pts.slice(), total, drawn: total, end: pts[pts.length - 1] };
  const target = total * k;
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + d >= target) {
      const t = d < 1e-12 ? 0 : (target - acc) / d;
      const end = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
      out.push(end);
      return { pts: out, total, drawn: target, end };
    }
    acc += d;
    out.push(b);
  }
  return { pts: out, total, drawn: total, end: out[out.length - 1] };
}

/** 等弧长重采样为 n 个点（含首尾），用于任意两形状的 Morph */
function gResample(pts, n) {
  const count = Math.max(2, n | 0);
  if (!pts || pts.length === 0) return new Array(count).fill({ x: 0, y: 0 });
  if (pts.length === 1) return new Array(count).fill({ x: pts[0].x, y: pts[0].y });
  const total = polyLength(pts);
  if (total < 1e-9) return new Array(count).fill({ x: pts[0].x, y: pts[0].y });
  const out = [pts[0]];
  let segIdx = 1;
  let acc = 0;
  let segLen = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  for (let i = 1; i < count - 1; i++) {
    const target = (total * i) / (count - 1);
    while (segIdx < pts.length - 1 && acc + segLen < target) {
      acc += segLen;
      segIdx++;
      segLen = Math.hypot(pts[segIdx].x - pts[segIdx - 1].x, pts[segIdx].y - pts[segIdx - 1].y);
    }
    const t = segLen < 1e-12 ? 0 : clamp01((target - acc) / segLen);
    out.push({
      x: lerp(pts[segIdx - 1].x, pts[segIdx].x, t),
      y: lerp(pts[segIdx - 1].y, pts[segIdx].y, t)
    });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** 两个点集 / 形状之间按归一化进度 u 做平滑插值变形 */
function morphPoints(A, B, u, n) {
  const count = n || Math.max(A.length, B.length, 64);
  const RA = gResample(A, count);
  const RB = gResample(B, count);
  const k = clamp01(u);
  return RA.map((p, i) => ({ x: lerp(p.x, RB[i].x, k), y: lerp(p.y, RB[i].y, k) }));
}

function polyBounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/* --------------------------------- 绘制基础 -------------------------------- */
function fontStr(size, kind = 'sans', weight = 600, italic = false) {
  const fam = kind === 'math' ? FONT.math : kind === 'mono' ? FONT.mono : FONT.sans;
  return `${italic ? 'italic ' : ''}${weight} ${size}px ${fam}`;
}

let _measureCanvas = null;
let _measureCtx = null;
function getMeasureCtx() {
  if (!_measureCtx) {
    _measureCanvas = document.createElement('canvas');
    _measureCanvas.width = 8;
    _measureCanvas.height = 8;
    _measureCtx = _measureCanvas.getContext('2d');
  }
  return _measureCtx;
}
function measureTextWidth(text, font) {
  const m = getMeasureCtx();
  m.font = font;
  return m.measureText(String(text)).width;
}

function tracePath(ctx, pts, close = false) {
  if (!pts || pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (close) ctx.closePath();
}

/** 沿折线描边：u 为按弧长截取的归一化进度；glow 生成霓虹外发光 + 高亮芯线 */
function strokePoly(ctx, pts, opts = {}) {
  if (!pts || pts.length === 0) return;
  const u = opts.u === undefined ? 1 : clamp01(opts.u);
  if (u <= 0) return;
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0) return;
  let part;
  if (u >= 1 - 1e-7) part = pts;
  else {
    part = partialPolyline(pts, u).pts;
    if (part.length < 2) {
      if (opts.dot !== false) drawDot(ctx, part[0].x, part[0].y, (opts.width || 3) * 0.6, opts.color || COLORS.cyan, { alpha, glow: opts.glow });
      return;
    }
  }
  const color = opts.color || COLORS.cyan;
  const width = opts.width === undefined ? 3 : opts.width;
  const glow = opts.glow === undefined ? 12 : opts.glow;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = opts.cap || 'round';
  ctx.lineJoin = opts.join || 'round';
  if (opts.dash) {
    ctx.setLineDash(opts.dash);
    ctx.lineDashOffset = opts.dashOffset || 0;
  }
  if (glow > 0) {
    ctx.shadowColor = opts.glowColor || color;
    ctx.shadowBlur = glow;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    tracePath(ctx, part, false);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = opts.core || lighten(color, 0.42);
    ctx.lineWidth = Math.max(0.9, width * 0.46);
    tracePath(ctx, part, false);
    ctx.stroke();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    tracePath(ctx, part, false);
    ctx.stroke();
  }
  ctx.restore();
}

function fillPoly(ctx, pts, color, alpha = 1) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  ctx.fillStyle = color;
  tracePath(ctx, pts, true);
  ctx.fill();
  ctx.restore();
}

function drawDot(ctx, x, y, r, color, opts = {}) {
  const a = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (a <= 0 || r <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  if (opts.glow) {
    ctx.shadowColor = opts.glowColor || color;
    ctx.shadowBlur = opts.glow;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

/** 基础文本绘制（支持 align / baseline / glow / letterSpacing） */
function drawText(ctx, text, x, y, opts = {}) {
  const size = opts.size || 28;
  const font = opts.font || fontStr(size, opts.kind || 'sans', opts.weight || 600, !!opts.italic);
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  if (alpha <= 0 || text === undefined || text === null || text === '') return 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = font;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = opts.baseline || 'middle';
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = (opts.letterSpacing || 0) + 'px';
  if (opts.glow) {
    ctx.shadowColor = opts.glowColor || opts.color || COLORS.white;
    ctx.shadowBlur = opts.glow;
  }
  ctx.fillStyle = opts.color || COLORS.white;
  ctx.fillText(String(text), x + (opts.dx || 0), y + (opts.dy || 0));
  ctx.restore();
  return measureTextWidth(String(text), font);
}

/** 自动换行（中文按字符，英文按单词近似处理），返回行数组 */
function wrapLines(text, font, maxWidth) {
  const m = getMeasureCtx();
  m.font = font;
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (para === '') {
      lines.push('');
      continue;
    }
    const chars = Array.from(para);
    let line = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const candidate = line + ch;
      if (line.length > 0 && m.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = ch === ' ' ? '' : ch;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** 极坐标 / 角度工具 */
const deg = (d) => (d * PI) / 180;
const polar = (cx, cy, r, ang) => ({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });

/** 生成 n 个等距采样，便于序列 stagger */
function staggerAlpha(u, idx, count, spread = 0.6) {
  const c = Math.max(1, count);
  const start = (idx / c) * spread;
  const end = start + (1 - spread) + 1 / c;
  return smoothstep(start, Math.min(1, end), clamp01(u));
}

/** 帧率无关但纯确定性的呼吸脉冲 */
const breathe = (t, freq = 0.55, phase = 0) => 0.5 + 0.5 * Math.sin(t * TAU * freq + phase);