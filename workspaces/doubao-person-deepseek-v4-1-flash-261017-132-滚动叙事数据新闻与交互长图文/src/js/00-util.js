/* ============================================================
   00 · 基础工具
   ============================================================ */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}
function fmtNum(n, digits) {
  if (!isFinite(n)) return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 确定性 0..1 哈希（FNV-1a + xorshift），用于可复现的年度微扰 */
function hash01(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2d);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function gauss(y, center, width) {
  const z = (y - center) / width;
  return Math.exp(-z * z);
}

function debounce(fn, ms) {
  let t = 0;
  return function () {
    const args = arguments;
    clearTimeout(t);
    t = setTimeout(() => fn.apply(null, args), ms);
  };
}

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

let toastTimer = 0;
function toast(msg, ms) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms || 2600);
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 400);
}

/** 生成 SVG 路径的数值格式化（保留 2 位小数，压缩体积） */
function n2(v) {
  if (!isFinite(v)) return '0';
  return (Math.round(v * 100) / 100).toString();
}

/** Catmull-Rom 闭合曲线 → 三次贝塞尔 SVG path */
function closedCurvePath(pts) {
  const n = pts.length;
  let d = 'M' + n2(pts[0][0]) + ',' + n2(pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += 'C' + n2(c1x) + ',' + n2(c1y) + ' ' + n2(c2x) + ',' + n2(c2y) + ' ' + n2(p2[0]) + ',' + n2(p2[1]);
  }
  return d + 'Z';
}

/** Catmull-Rom 开放曲线（用于时间轨迹） */
function openCurvePath(pts) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return 'M' + n2(pts[0][0]) + ',' + n2(pts[0][1]);
  if (n === 2) return 'M' + n2(pts[0][0]) + ',' + n2(pts[0][1]) + 'L' + n2(pts[1][0]) + ',' + n2(pts[1][1]);
  let d = 'M' + n2(pts[0][0]) + ',' + n2(pts[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += 'C' + n2(c1x) + ',' + n2(c1y) + ' ' + n2(c2x) + ',' + n2(c2y) + ' ' + n2(p2[0]) + ',' + n2(p2[1]);
  }
  return d;
}

/** 16 点圆（顺时针：左 → 上 → 右 → 下） */
function circlePoints(cx, cy, r, n) {
  const N = n || 16;
  const pts = new Array(N);
  for (let k = 0; k < N; k++) {
    const a = Math.PI + (k * Math.PI * 2) / N;
    pts[k] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  }
  return pts;
}

function lerpPoints(a, b, t) {
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const ta = a[i];
    const tb = b[i];
    out[i] = [ta[0] + (tb[0] - ta[0]) * t, ta[1] + (tb[1] - ta[1]) * t];
  }
  return out;
}

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return [120, 120, 120];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
function rgba(hex, a) {
  const c = hexToRgb(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
function mixHex(h1, h2, t) {
  const a = hexToRgb(h1);
  const b = hexToRgb(h2);
  const c = a.map((v, i) => Math.round(lerp(v, b[i], t)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** 读取当前主题的 CSS 变量（用于 Canvas/内联色或 JS 混色） */
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function palette() {
  return {
    paper: cssVar('--panel-solid') || '#fbf8f2',
    bg: cssVar('--bg') || '#f1ebdf',
    ink: cssVar('--ink') || '#1b1916',
    ink2: cssVar('--ink-2') || '#39342d',
    muted: cssVar('--muted') || '#6d6457',
    muted2: cssVar('--muted-2') || '#958a79',
    line: cssVar('--line-strong') || 'rgba(0,0,0,.3)',
    lineSoft: cssVar('--line') || 'rgba(0,0,0,.12)',
    grid: cssVar('--grid') || 'rgba(0,0,0,.1)',
    gold: cssVar('--gold') || '#a8781f',
    red: cssVar('--red') || '#bf3f2b',
    teal: cssVar('--teal') || '#187f74',
    cont: {
      asia: cssVar('--c-asia') || '#c8452f',
      europe: cssVar('--c-europe') || '#2f6f8f',
      africa: cssVar('--c-africa') || '#cf8e24',
      americas: cssVar('--c-americas') || '#7857a3',
      oceania: cssVar('--c-oceania') || '#1a9082',
      other: cssVar('--c-other') || '#8b857a'
    }
  };
}