/* ==========================================================================
 * DataMotion Studio · Core Engine
 * 确定性时间驱动渲染核心 / 主题 / 缓动 / 数据解析 / 叙事包装
 * ========================================================================== */

const DM = (window.DM = window.DM || {});

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a), 0, 1));
const smoothstep = (a, b, v) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const fract = (x) => x - Math.floor(x);
const mod = (a, n) => ((a % n) + n) % n;
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5);
const easeOutBack = (t) => {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

/* ----------------------------- Color helpers ----------------------------- */

function parseHex(hex) {
  if (typeof hex !== 'string') return null;
  let h = hex.trim();
  if (h[0] === '#') h = h.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function withAlpha(color, a) {
  const c = parseHex(color);
  if (!c) return color;
  return `rgba(${c.r},${c.g},${c.b},${clamp(a, 0, 1).toFixed(4)})`;
}

function mixHex(a, b, t) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return a;
  const k = clamp(t, 0, 1);
  const to = (v) => Math.round(v).toString(16).padStart(2, '0');
  return '#' + to(lerp(ca.r, cb.r, k)) + to(lerp(ca.g, cb.g, k)) + to(lerp(ca.b, cb.b, k));
}

function shadeHex(hex, amt) {
  if (amt >= 0) return mixHex(hex, '#ffffff', amt);
  return mixHex(hex, '#000000', -amt);
}

function hexLuminance(hex) {
  const c = parseHex(hex);
  if (!c) return 0.5;
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

function textOn(hex) {
  return hexLuminance(hex) > 0.58 ? '#0a0e18' : '#ffffff';
}

/* ------------------------------- Easing ---------------------------------- */

function easeCubicInOut(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Under-damped spring step response (with a lively overshoot, lands cleanly on 1)
function easeSpring(t) {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const zeta = 0.42;
  const omega = 11.5;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const v = Math.exp(-zeta * omega * x) * (Math.cos(wd * x) + ((zeta * omega) / wd) * Math.sin(wd * x));
  return 1 - v;
}

// Ease-out elastic with springy overshoot
function easeElastic(t) {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
}

const EASINGS = {
  cubic: {
    id: 'cubic',
    name: 'Cubic Ease',
    zh: '经典三次缓动',
    desc: '稳、准、克制，最通用的电影级运镜节奏',
    fn: easeCubicInOut,
  },
  spring: {
    id: 'spring',
    name: 'Spring 弹性',
    zh: '阻尼弹簧',
    desc: '带阻尼回弹的物理弹簧，卡片入场更有呼吸感',
    fn: easeSpring,
  },
  elastic: {
    id: 'elastic',
    name: 'Elastic',
    zh: '弹性震荡',
    desc: '夸张的回弹震荡，适合高能卡点与潮酷内容',
    fn: easeElastic,
  },
};

function easingPath(id, w, h) {
  const fn = (EASINGS[id] || EASINGS.cubic).fn;
  const padX = 4;
  const padY = 7;
  const minV = -0.28;
  const maxV = 1.3;
  const pts = [];
  const N = 48;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const v = clamp(fn(t), minV, maxV);
    const x = padX + t * (w - padX * 2);
    const y = h - padY - ((v - minV) / (maxV - minV)) * (h - padY * 2);
    pts.push((i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2));
  }
  return pts.join(' ');
}

/* -------------------------------- Themes --------------------------------- */

const FONT_SANS =
  '"Bahnschrift","DIN Alternate","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
const FONT_TEXT =
  '"Segoe UI","PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';
const FONT_MONO = '"Cascadia Code","SFMono-Regular","Consolas","Menlo",monospace';
const FONT_SERIF = '"Georgia","Times New Roman","Songti SC","SimSun",serif';

const THEMES = {
  'deep-space': {
    id: 'deep-space',
    name: '极客深空蓝',
    en: 'DEEP SPACE',
    desc: '深邃宇宙 × 电光青蓝',
    mode: 'dark',
    paper: false,
    flat: false,
    glow: 1,
    swatch: ['#07142b', '#3df2ff', '#5e7bff', '#ffd166'],
    c: {
      bg0: '#030714',
      bg1: '#071327',
      bg2: '#0c2044',
      bgGlow1: '#2c6bff',
      bgGlow2: '#10c8e8',
      ink: '#f2f7ff',
      inkSoft: 'rgba(213,230,255,0.74)',
      inkFaint: 'rgba(154,187,232,0.46)',
      panel: 'rgba(8,21,44,0.66)',
      panelStrong: 'rgba(7,18,39,0.93)',
      panelBorder: 'rgba(102,184,255,0.26)',
      grid: 'rgba(104,165,255,0.12)',
      axis: 'rgba(140,195,255,0.30)',
      accent: '#3ff2ff',
      accent2: '#6a8cff',
      accent3: '#ffd166',
      pos: '#4ef0b8',
      neg: '#ff5b7f',
      series: ['#ffd166', '#3ff2ff', '#8fa4ff', '#ff6fb5', '#5ff0c0', '#c095ff'],
      regions: {
        亚洲: '#3ff2ff',
        欧洲: '#7f8cff',
        北美: '#ffd166',
        拉美: '#ff6fb5',
        非洲: '#5ff0c0',
        大洋洲: '#c095ff',
      },
      sources: ['#7f93b8', '#ff9a5a', '#ffd166', '#3ff2ff', '#5ff0c0', '#ffe873'],
      targets: ['#5e7bff', '#8f6bff', '#ff6fb5', '#3ff2ff'],
      sectors: ['#3ff2ff', '#5e7bff', '#ffd166', '#ff6fb5', '#5ff0c0', '#c095ff'],
      fonts: { heading: FONT_SANS, body: FONT_TEXT, mono: FONT_MONO, serif: FONT_SERIF },
      vignette: 'rgba(0,2,10,0.62)',
      grainAlpha: 0.045,
      scrim: 'rgba(2,6,16,0.78)',
      scrimSoft: 'rgba(2,7,18,0.38)',
    },
  },
  economist: {
    id: 'economist',
    name: '经济学人纸媒',
    en: 'ECONOMIST',
    desc: '经典纸媒 × 红色刊头',
    mode: 'light',
    paper: true,
    flat: true,
    glow: 0,
    swatch: ['#f4ecdd', '#e3120b', '#0b5d75', '#161616'],
    c: {
      bg0: '#f4ecdd',
      bg1: '#efe4d2',
      bg2: '#e6d8c1',
      bgGlow1: '#fffaf0',
      bgGlow2: '#d5c1a0',
      ink: '#161616',
      inkSoft: 'rgba(22,22,22,0.72)',
      inkFaint: 'rgba(22,22,22,0.44)',
      panel: 'rgba(251,246,236,0.92)',
      panelStrong: 'rgba(250,244,233,0.985)',
      panelBorder: 'rgba(22,22,22,0.18)',
      grid: 'rgba(22,22,22,0.12)',
      axis: 'rgba(22,22,22,0.36)',
      accent: '#e3120b',
      accent2: '#0b5d75',
      accent3: '#c99a2e',
      pos: '#0b7a53',
      neg: '#e3120b',
      series: ['#e3120b', '#0b5d75', '#2e6f9e', '#c99a2e', '#6b7f3a', '#8c5a3c'],
      regions: {
        亚洲: '#0b5d75',
        欧洲: '#2e6f9e',
        北美: '#c99a2e',
        拉美: '#e3120b',
        非洲: '#6b7f3a',
        大洋洲: '#8c5a3c',
      },
      sources: ['#5f5f5f', '#8c5a3c', '#c99a2e', '#2e6f9e', '#0b7a53', '#d98b00'],
      targets: ['#161616', '#2e6f9e', '#c99a2e', '#0b5d75'],
      sectors: ['#e3120b', '#0b5d75', '#2e6f9e', '#c99a2e', '#6b7f3a', '#8c5a3c'],
      fonts: { heading: FONT_SERIF, body: FONT_TEXT, mono: FONT_MONO, serif: FONT_SERIF },
      vignette: 'rgba(74,52,24,0.16)',
      grainAlpha: 0.055,
      scrim: 'rgba(244,236,221,0.94)',
      scrimSoft: 'rgba(244,236,221,0.42)',
    },
  },
  'dark-gold': {
    id: 'dark-gold',
    name: '金融暗金',
    en: 'DARK GOLD',
    desc: '黑金质感 × 华尔街日报感',
    mode: 'dark',
    paper: false,
    flat: false,
    glow: 0.8,
    swatch: ['#0c0905', '#f3c860', '#45d6a2', '#ffe9a8'],
    c: {
      bg0: '#070604',
      bg1: '#100c07',
      bg2: '#1d160b',
      bgGlow1: '#8a5c1f',
      bgGlow2: '#3c2a12',
      ink: '#fbf4e2',
      inkSoft: 'rgba(243,225,183,0.74)',
      inkFaint: 'rgba(214,188,130,0.44)',
      panel: 'rgba(23,18,10,0.70)',
      panelStrong: 'rgba(19,14,8,0.94)',
      panelBorder: 'rgba(230,190,105,0.25)',
      grid: 'rgba(230,190,105,0.10)',
      axis: 'rgba(230,190,105,0.28)',
      accent: '#f3c860',
      accent2: '#ffe9a8',
      accent3: '#45d6a2',
      pos: '#45d6a2',
      neg: '#ff6a6a',
      series: ['#f3c860', '#ffe9a8', '#45d6a2', '#ff8c72', '#8ea0c4', '#d49b52'],
      regions: {
        亚洲: '#f3c860',
        欧洲: '#8ea0c4',
        北美: '#ffe9a8',
        拉美: '#ff8c72',
        非洲: '#45d6a2',
        大洋洲: '#d49b52',
      },
      sources: ['#7b7b7b', '#d49b52', '#f3c860', '#8ea0c4', '#45d6a2', '#ffe9a8'],
      targets: ['#f3c860', '#b8892f', '#ff8c72', '#45d6a2'],
      sectors: ['#f3c860', '#45d6a2', '#8ea0c4', '#ff8c72', '#ffe9a8', '#d49b52'],
      fonts: { heading: FONT_SANS, body: FONT_TEXT, mono: FONT_MONO, serif: FONT_SERIF },
      vignette: 'rgba(0,0,0,0.66)',
      grainAlpha: 0.05,
      scrim: 'rgba(8,6,3,0.82)',
      scrimSoft: 'rgba(8,6,3,0.42)',
    },
  },
  'cyber-purple': {
    id: 'cyber-purple',
    name: '荧光赛博紫',
    en: 'CYBER PURPLE',
    desc: '霓虹紫粉 × 未来故障感',
    mode: 'dark',
    paper: false,
    flat: false,
    glow: 1.05,
    swatch: ['#13052c', '#ff44e8', '#7cf6ff', '#c8ff4d'],
    c: {
      bg0: '#080214',
      bg1: '#15052e',
      bg2: '#271049',
      bgGlow1: '#7a24ff',
      bgGlow2: '#ff2bd6',
      ink: '#fbf1ff',
      inkSoft: 'rgba(236,210,255,0.76)',
      inkFaint: 'rgba(195,155,255,0.45)',
      panel: 'rgba(26,9,52,0.70)',
      panelStrong: 'rgba(21,7,44,0.94)',
      panelBorder: 'rgba(214,122,255,0.27)',
      grid: 'rgba(190,120,255,0.13)',
      axis: 'rgba(205,140,255,0.33)',
      accent: '#ff44e8',
      accent2: '#7cf6ff',
      accent3: '#c8ff4d',
      pos: '#c8ff4d',
      neg: '#ff4f7a',
      series: ['#ff44e8', '#7cf6ff', '#b06bff', '#c8ff4d', '#ff9a4d', '#5d8bff'],
      regions: {
        亚洲: '#ff44e8',
        欧洲: '#b06bff',
        北美: '#7cf6ff',
        拉美: '#ff9a4d',
        非洲: '#c8ff4d',
        大洋洲: '#5d8bff',
      },
      sources: ['#7d6b99', '#ff9a4d', '#c8ff4d', '#7cf6ff', '#52ffc5', '#ff44e8'],
      targets: ['#b06bff', '#ff44e8', '#7cf6ff', '#c8ff4d'],
      sectors: ['#ff44e8', '#7cf6ff', '#b06bff', '#c8ff4d', '#ff9a4d', '#5d8bff'],
      fonts: { heading: FONT_SANS, body: FONT_TEXT, mono: FONT_MONO, serif: FONT_SERIF },
      vignette: 'rgba(3,0,12,0.64)',
      grainAlpha: 0.05,
      scrim: 'rgba(8,2,20,0.82)',
      scrimSoft: 'rgba(8,2,20,0.42)',
    },
  },
};

const ASPECTS = {
  '16:9': { id: '16:9', w: 1280, h: 720, label: '16:9 横屏', short: '16:9', vertical: false },
  '9:16': { id: '9:16', w: 720, h: 1280, label: '9:16 竖屏', short: '9:16', vertical: true },
};

/* ------------------------------- Data I/O -------------------------------- */

function tryNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return v;
  const s = v.trim();
  if (s === '') return s;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function parseCSV(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  if (!src.trim()) throw new Error('数据为空，请粘贴 CSV 内容');
  const matrix = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      matrix.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  matrix.push(row);
  const clean = matrix.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (clean.length < 2) throw new Error('CSV 至少需要 1 行表头 + 1 行数据');
  const header = clean[0].map((c) => String(c).trim());
  if (header.some((h) => !h)) throw new Error('CSV 表头存在空列名');
  if (new Set(header).size !== header.length) throw new Error('CSV 表头存在重复列名');
  const rows = [];
  for (let r = 1; r < clean.length; r++) {
    const cells = clean[r];
    if (cells.length !== header.length) {
      throw new Error(`第 ${r + 1} 行有 ${cells.length} 列，表头要求 ${header.length} 列`);
    }
    const obj = {};
    for (let j = 0; j < header.length; j++) obj[header[j]] = tryNumber(String(cells[j]).trim());
    rows.push(obj);
  }
  return rows;
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function rowsToCSV(rows) {
  if (!rows || !rows.length) return '';
  const header = [];
  rows.forEach((r) => {
    Object.keys(r).forEach((k) => {
      if (!header.includes(k)) header.push(k);
    });
  });
  const lines = [header.map(csvCell).join(',')];
  rows.forEach((r) => {
    lines.push(header.map((h) => csvCell(r[h])).join(','));
  });
  return lines.join('\n');
}

function parseJSONData(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error('JSON 解析失败：' + e.message);
  }
  if (!Array.isArray(parsed)) throw new Error('JSON 顶层必须是对象数组（Array of Objects）');
  if (!parsed.length) throw new Error('JSON 数组不能为空');
  const rows = parsed.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`JSON 第 ${idx + 1} 项不是对象`);
    }
    const out = {};
    Object.keys(item).forEach((k) => {
      out[k] = tryNumber(item[k]);
    });
    return out;
  });
  const keys = Object.keys(rows[0]);
  rows.forEach((r, idx) => {
    const rk = Object.keys(r);
    if (rk.length !== keys.length || keys.some((k) => !(k in r))) {
      throw new Error(`JSON 第 ${idx + 1} 项字段与首项不一致`);
    }
  });
  return rows;
}

const DataIO = {
  parseCSV,
  rowsToCSV,
  parseJSONData,
  parse(text, mode) {
    return mode === 'json' ? parseJSONData(text) : parseCSV(text);
  },
  stringify(rows, mode) {
    if (mode === 'json') return JSON.stringify(rows, null, 2);
    return rowsToCSV(rows);
  },
};

/* -------------------------- Timing & slow motion -------------------------- */

function heatPulse(t, bpm) {
  const beats = (t * (bpm || 120)) / 60;
  const phase = beats - Math.floor(beats);
  return {
    phase,
    beatIndex: Math.floor(beats),
    pulse: Math.exp(-phase * 5.6) * (1 - phase * 0.25),
  };
}

function buildWarp(duration, milestones, easingId) {
  const N = 600;
  const sigma = clamp((duration || 18) * 0.024, 0.24, 0.4);
  const strength = 0.72;
  const centers = (milestones || [])
    .filter((m) => m && m.kind === 'milestone')
    .map((m) => clamp(m.start, 0, duration));
  const rates = new Float64Array(N + 1);
  const cum = new Float64Array(N + 1);
  for (let k = 0; k <= N; k++) {
    const tt = (k / N) * duration;
    let rate = 1;
    for (let j = 0; j < centers.length; j++) {
      const d = (tt - centers[j]) / sigma;
      rate -= strength * Math.exp(-0.5 * d * d);
    }
    rates[k] = Math.max(0.14, rate);
    if (k === 0) cum[0] = 0;
    else cum[k] = cum[k - 1] + ((rates[k - 1] + rates[k]) / 2) * (duration / N);
  }
  const total = cum[N] || 1;
  for (let k = 0; k <= N; k++) cum[k] /= total;
  return {
    duration,
    N,
    sigma,
    rates: Array.from(rates),
    cum: Array.from(cum),
    sample(t) {
      const x = clamp(t / duration, 0, 1) * N;
      const i = Math.min(N - 1, Math.floor(x));
      const f = x - i;
      return lerp(cum[i], cum[i + 1], f);
    },
    rate(t) {
      const x = clamp(t / duration, 0, 1) * N;
      const i = Math.min(N - 1, Math.floor(x));
      return lerp(rates[i], rates[i + 1], x - i);
    },
  };
}

/* ----------------------------- Canvas helpers ---------------------------- */

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(typeof r === 'number' ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2));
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

function fillRoundRect(ctx, x, y, w, h, r, fillStyle) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function strokeRoundRect(ctx, x, y, w, h, r, strokeStyle, lw) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lw || 1;
  ctx.stroke();
}

function fontStr(size, weight, family, pal) {
  const fam = (pal && pal.fonts && pal.fonts[family]) || pal.fonts.body;
  return `${weight || 600} ${Math.max(1, size)}px ${fam}`;
}

function setFont(ctx, size, weight, family, pal) {
  ctx.font = fontStr(size, weight, family, pal);
}

function tokenizeText(text) {
  const tokens = [];
  const re = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]|[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]+|\s+/g;
  let m;
  while ((m = re.exec(String(text || '')))) tokens.push(m[0]);
  return tokens;
}

function wrapLines(ctx, text, maxWidth, maxLines, font) {
  if (font) ctx.font = font;
  const raw = String(text === null || text === undefined ? '' : text);
  if (!raw) return [];
  const paragraphs = raw.split('\n');
  const lines = [];
  for (let p = 0; p < paragraphs.length; p++) {
    const tokens = tokenizeText(paragraphs[p]);
    let line = '';
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const candidate = line + token;
      if (ctx.measureText(candidate).width <= maxWidth || !line) {
        if (ctx.measureText(candidate).width > maxWidth && !line) {
          // Very long single token: hard-split by characters
          let chunk = '';
          for (const ch of token) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        } else {
          line = candidate;
        }
      } else {
        lines.push(line.trimEnd());
        line = token.trimStart();
        if (ctx.measureText(line).width > maxWidth) {
          let chunk = '';
          for (const ch of line) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        }
      }
    }
    if (line.trim() !== '' || paragraphs[p] === '') lines.push(line.trimEnd());
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = last.replace(/[，。,.、\s]+$/, '') + '…';
    return kept;
  }
  return lines;
}

function fitTitle(ctx, text, maxWidth, maxLines, baseSize, minSize, weight, family, pal) {
  let size = baseSize;
  let lines = [];
  while (size >= minSize) {
    const f = fontStr(size, weight, family, pal);
    ctx.font = f;
    lines = wrapLines(ctx, text, maxWidth, maxLines, f);
    if (lines.length <= maxLines && ctx.measureText(lines[0] || '').width <= maxWidth + 1) break;
    size -= 2;
  }
  if (!lines.length) lines = [''];
  return { lines, size, lineHeight: size * 1.16, font: fontStr(size, weight, family, pal) };
}

function ellipsisText(ctx, text, maxWidth) {
  let s = String(text || '');
  if (ctx.measureText(s).width <= maxWidth) return s;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
  return s + '…';
}

function fmtTime(sec, withCentis) {
  const s = Math.max(0, sec || 0);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  const base = String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  return withCentis === false ? base : base + '.' + String(cs).padStart(2, '0');
}

function fmtNum(v, decimals) {
  if (!isFinite(v)) return '0';
  if (decimals !== undefined) {
    return Number(v).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  const abs = Math.abs(v);
  if (abs >= 1000) return Math.round(v).toLocaleString('en-US');
  if (abs >= 100) return v.toFixed(0);
  if (abs >= 10) return v.toFixed(1);
  return v.toFixed(1);
}

function catmullRomPath(ctx, pts, tension, move) {
  if (!pts.length) return;
  const t = tension === undefined ? 0.5 : tension;
  if (move !== false) ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) return;
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const cp1x = p1.x + ((p2.x - p0.x) / 6) * t * 2;
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * t * 2;
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * t * 2;
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * t * 2;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }
}

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function drawPill(ctx, text, x, y, opts) {
  const o = Object.assign(
    {
      font: null,
      bg: 'rgba(0,0,0,.5)',
      fg: '#fff',
      border: null,
      padX: 14,
      padY: 8,
      radius: 999,
      align: 'left',
      baseline: 'middle',
      lw: 1,
      dot: null,
      letterSpacing: 0,
    },
    opts || {}
  );
  if (o.font) ctx.font = o.font;
  const tw = ctx.measureText(text).width;
  const h = o.height || 30;
  const w = tw + o.padX * 2 + (o.dot ? 16 : 0);
  let px = x;
  if (o.align === 'center') px = x - w / 2;
  else if (o.align === 'right') px = x - w;
  const py = o.baseline === 'middle' ? y - h / 2 : y;
  if (o.bg) fillRoundRect(ctx, px, py, w, h, o.radius, o.bg);
  if (o.border) strokeRoundRect(ctx, px, py, w, h, o.radius, o.border, o.lw);
  let textX = px + o.padX;
  if (o.dot) {
    ctx.fillStyle = o.dot;
    ctx.beginPath();
    ctx.arc(px + o.padX + 4, py + h / 2, 3.5, 0, TAU);
    ctx.fill();
    textX += 15;
  }
  ctx.fillStyle = o.fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (o.letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = o.letterSpacing;
  ctx.fillText(text, textX, py + h / 2 + 0.5);
  if (o.letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return { x: px, y: py, w, h };
}

/* ---------------------------- Template registry --------------------------- */

const TEMPLATE_REGISTRY = new Map();
DM.registerTemplate = (def) => {
  TEMPLATE_REGISTRY.set(def.id, def);
};
DM.getTemplate = (id) => TEMPLATE_REGISTRY.get(id);
DM.listTemplates = () => Array.from(TEMPLATE_REGISTRY.values());

/* ---------------------------- Deterministic bits -------------------------- */

const grainCache = {};
function getGrainPattern(ctx) {
  if (grainCache.canvas) return ctx.createPattern(grainCache.canvas, 'repeat');
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 220;
  c.height = 220;
  const cx = c.getContext('2d');
  const img = cx.createImageData(220, 220);
  const rand = mulberry32(99173);
  for (let i = 0; i < 220 * 220; i++) {
    const v = Math.floor(rand() * 255);
    const a = Math.floor(rand() * 95);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = a;
  }
  cx.putImageData(img, 0, 0);
  grainCache.canvas = c;
  return ctx.createPattern(c, 'repeat');
}

function drawBackdrop(ctx, env) {
  const { W, H, pal, theme, t, vertical } = env;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, pal.bg0);
  g.addColorStop(0.55, pal.bg1);
  g.addColorStop(1, pal.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const glow = (x, y, r, color, alpha) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, withAlpha(color, alpha));
    rg.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  };

  if (pal.paper) {
    glow(W * 0.16, H * 0.1, Math.max(W, H) * 0.62, '#fffaf0', 0.6);
    glow(W * 0.9, H * 0.92, Math.max(W, H) * 0.58, '#cfb892', 0.32);
    ctx.save();
    ctx.strokeStyle = 'rgba(22,22,22,0.07)';
    ctx.lineWidth = 1;
    for (let x = 72; x < W; x += vertical ? 72 : 84) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 28);
      ctx.lineTo(x + 0.5, H - 28);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(22,22,22,0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = 'rgba(227,18,11,0.9)';
    ctx.lineWidth = 5;
    ctx.fillStyle = 'rgba(227,18,11,0.92)';
    ctx.fillRect(20, 20, vertical ? 140 : 176, 5);
    ctx.restore();
  } else {
    const seeds = [
      [0.16 + Math.sin(t * 0.19) * 0.05, 0.2 + Math.cos(t * 0.16) * 0.04, pal.bgGlow1, 0.55, 0.6],
      [0.84 + Math.cos(t * 0.14) * 0.05, 0.8 + Math.sin(t * 0.17) * 0.04, pal.bgGlow2, 0.5, 0.48],
      [0.62 + Math.sin(t * 0.11 + 1) * 0.04, 0.12, pal.accent, 0.28, 0.3],
      [0.1, 0.88 + Math.cos(t * 0.13) * 0.03, pal.accent2, 0.3, 0.28],
    ];
    seeds.forEach((s) => glow(W * s[0], H * s[1], Math.max(W, H) * s[3], s[2], s[4]));

    ctx.save();
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    const step = vertical ? 72 : 84;
    ctx.beginPath();
    for (let x = (W % step) / 2; x < W; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
    }
    for (let y = (H % step) / 2; y < H; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 46; i++) {
      const rx = fract(Math.sin(i * 127.1 + 1.3) * 43758.5453);
      const ry = fract(Math.sin(i * 311.7 + 7.7) * 24634.6345);
      const x = rx * W + Math.sin(t * (0.08 + rx * 0.07) + i) * 22;
      const y = ry * H + Math.cos(t * (0.07 + ry * 0.05) + i * 1.9) * 18;
      const r = (i % 6 === 0 ? 2.1 : 1.05) * (0.7 + 0.4 * pal.glow);
      const a = 0.1 + 0.12 * Math.sin(t * 0.7 + i * 1.3);
      ctx.fillStyle = withAlpha(i % 4 === 0 ? pal.accent : pal.ink, Math.max(0.02, a));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }

    if (theme.id === 'cyber-purple') {
      ctx.save();
      ctx.globalAlpha = 0.09;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.2;
      const off = mod(t * 26, 150);
      for (let k = -H; k < W + H; k += 150) {
        ctx.beginPath();
        ctx.moveTo(k + off, 0);
        ctx.lineTo(k - H + off, H);
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme.id === 'dark-gold') {
      ctx.save();
      ctx.strokeStyle = withAlpha(pal.accent, 0.075);
      ctx.lineWidth = 1;
      for (let y = 88; y < H; y += 118) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme.id === 'deep-space') {
      ctx.save();
      ctx.strokeStyle = withAlpha(pal.accent, 0.08);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(W * 0.82, H * 0.2, Math.min(W, H) * 0.3 + Math.sin(t * 0.3) * 7, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(pal.accent2, 0.06);
      ctx.beginPath();
      ctx.arc(W * 0.82, H * 0.2, Math.min(W, H) * 0.42 + Math.cos(t * 0.25) * 9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  const vg = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.34,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.76
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, pal.vignette);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  const pat = getGrainPattern(ctx);
  if (pat) {
    ctx.save();
    ctx.globalAlpha = pal.grainAlpha;
    ctx.fillStyle = pat;
    const f = Math.floor(t * 30);
    const ox = (f * 97) % 220;
    const oy = (f * 53) % 220;
    ctx.translate(ox, oy);
    ctx.fillRect(-ox, -oy, W + 220, H + 220);
    ctx.restore();
  }
}

/* --------------------------- Narrative overlays --------------------------- */

function cardPhase(t, marker, inDur, outDur) {
  const start = marker.start;
  const end = marker.start + marker.duration;
  if (t < start || t > end) return null;
  const tin = clamp((t - start) / inDur, 0, 1);
  const tout = clamp((t - (end - outDur)) / outDur, 0, 1);
  return { tin, tout, start, end };
}

function drawTitleCard(ctx, env, marker) {
  const { W, H, vertical, pal, story, t, easing } = env;
  const inDur = Math.min(0.8, Math.max(0.35, marker.duration * 0.45));
  const outDur = Math.min(0.52, Math.max(0.28, marker.duration * 0.35));
  const ph = cardPhase(t, marker, inDur, outDur);
  if (!ph) return;
  const e = easing(ph.tin);
  const eClamped = clamp(e, 0, 1.25);
  const outE = clamp(easing(ph.tout), 0, 1);
  const alpha = clamp(ph.tin * 3.2, 0, 1) * (1 - clamp(ph.tout * 1.45, 0, 1));
  if (alpha <= 0.002) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  const badge = story.badge || 'DATA STORY · 2026';
  const title = story.title || 'DataMotion Studio';
  const subtitle = story.subtitle || '';

  if (pal.paper) {
    // Economist-style editorial title card
    ctx.fillStyle = withAlpha(pal.bg0, 0.9 * clamp(ph.tin * 2.2, 0, 1));
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    const reveal = clamp(e, 0, 1);
    ctx.beginPath();
    ctx.rect(0, 0, W * reveal, H);
    ctx.clip();
    const x = vertical ? 52 : 86;
    const maxW = W - x * 2;
    const baseY = vertical ? H * 0.29 : H * 0.3;
    const slideX = (1 - reveal) * -26;
    ctx.translate(slideX, 0);

    // red masthead block
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x, baseY - 8, vertical ? 12 : 14, 18);
    ctx.fillStyle = pal.accent;
    setFont(ctx, vertical ? 15 : 16, 800, 'heading', pal);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2.5px';
    ctx.fillText(badge.toUpperCase(), x + (vertical ? 26 : 28), baseY + 2);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    const fit = fitTitle(
      ctx,
      title,
      maxW,
      2,
      vertical ? 54 : 78,
      vertical ? 34 : 48,
      800,
      'heading',
      pal
    );
    let y = baseY + (vertical ? 54 : 70);
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = fit.font;
    fit.lines.forEach((line) => {
      ctx.fillText(line, x, y);
      y += fit.lineHeight;
    });
    y += vertical ? 14 : 18;
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x, y, (vertical ? 64 : 84) * reveal, 5);
    y += vertical ? 24 : 28;
    setFont(ctx, vertical ? 21 : 24, 500, 'body', pal);
    const subLines = wrapLines(ctx, subtitle, maxW - 20, 2, fontStr(vertical ? 21 : 24, 500, 'body', pal));
    ctx.fillStyle = pal.inkSoft;
    ctx.textBaseline = 'top';
    subLines.forEach((line) => {
      ctx.fillText(line, x, y);
      y += (vertical ? 21 : 24) * 1.5;
    });
    // footer rule + issue mark
    const fy = vertical ? H * 0.84 : H - 104;
    ctx.strokeStyle = 'rgba(22,22,22,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, fy);
    ctx.lineTo(W - x, fy);
    ctx.stroke();
    setFont(ctx, vertical ? 13 : 13, 700, 'body', pal);
    ctx.fillStyle = pal.inkSoft;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    ctx.fillText('DATAMOTION · VISUAL REPORT', x, fy + 20);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  } else {
    // Cinematic title
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, withAlpha(pal.bg0, 0.42));
    scrim.addColorStop(0.5, withAlpha(pal.bg1, 0.8));
    scrim.addColorStop(1, withAlpha(pal.bg0, 0.88));
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);

    // central glow
    const cx = W / 2;
    const cy = vertical ? H * 0.43 : H * 0.46;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.62);
    rg.addColorStop(0, withAlpha(pal.accent, 0.16));
    rg.addColorStop(0.55, withAlpha(pal.accent2, 0.07));
    rg.addColorStop(1, withAlpha(pal.accent, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    const maxW = vertical ? W - 92 : W - 260;
    const fit = fitTitle(ctx, title, maxW, 2, vertical ? 54 : 78, vertical ? 34 : 46, 800, 'heading', pal);
    setFont(ctx, vertical ? 22 : 23, 500, 'body', pal);
    const subLines = wrapLines(ctx, subtitle, maxW - 60, 2, fontStr(vertical ? 22 : 23, 500, 'body', pal));
    const badgeH = 34;
    const titleLH = fit.lineHeight;
    const subLH = (vertical ? 22 : 23) * 1.5;
    const totalH = badgeH + 24 + fit.lines.length * titleLH + 22 + 4 + 20 + subLines.length * subLH;
    const startY = cy - totalH / 2;

    const scale = 0.8 + 0.2 * eClamped;
    const ty = (1 - eClamped) * 34 - outE * 26;
    ctx.save();
    ctx.translate(W / 2, cy + ty);
    ctx.scale(scale * (1 + outE * 0.035), scale * (1 + outE * 0.035));
    ctx.translate(-W / 2, -cy);

    let y = startY;
    // badge
    const badgeText = badge.toUpperCase();
    setFont(ctx, vertical ? 12 : 13, 700, 'body', pal);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    const bw = ctx.measureText(badgeText).width;
    const pillW = bw + 42;
    fillRoundRect(ctx, cx - pillW / 2, y, pillW, badgeH, badgeH / 2, withAlpha(pal.bg0, 0.55));
    strokeRoundRect(ctx, cx - pillW / 2, y, pillW, badgeH, badgeH / 2, withAlpha(pal.accent, 0.45), 1);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(cx - pillW / 2 + 16, y + badgeH / 2, 3.5 + 0.8 * env.beat.pulse, 0, TAU);
    ctx.fill();
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, cx + 4, y + badgeH / 2 + 1);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    y += badgeH + 24;

    // title with gradient
    const grad = ctx.createLinearGradient(cx - maxW / 2, y, cx + maxW / 2, y + fit.lines.length * titleLH);
    grad.addColorStop(0, pal.ink);
    grad.addColorStop(0.55, pal.ink);
    grad.addColorStop(1, pal.accent2);
    ctx.font = fit.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = grad;
    if (pal.glow > 0) {
      ctx.shadowColor = withAlpha(pal.accent, 0.35);
      ctx.shadowBlur = 26;
    }
    fit.lines.forEach((line, i) => {
      ctx.fillText(line, cx, y + titleLH * (i + 0.5));
    });
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    y += fit.lines.length * titleLH + 22;

    // accent bar
    const barW = (vertical ? 120 : 150) * clamp(e, 0, 1);
    const barGrad = ctx.createLinearGradient(cx - barW / 2, 0, cx + barW / 2, 0);
    barGrad.addColorStop(0, pal.accent);
    barGrad.addColorStop(1, pal.accent2);
    fillRoundRect(ctx, cx - barW / 2, y, barW, 4, 2, barGrad);
    y += 4 + 20;

    // subtitle
    setFont(ctx, vertical ? 22 : 23, 500, 'body', pal);
    ctx.fillStyle = pal.inkSoft;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    subLines.forEach((line, i) => {
      ctx.fillText(line, cx, y + subLH * (i + 0.5));
    });
    ctx.restore();

    // corner ornaments
    ctx.strokeStyle = withAlpha(pal.accent, 0.4 * clamp(e, 0, 1));
    ctx.lineWidth = 1.5;
    const m = vertical ? 44 : 64;
    const len = 26;
    ctx.beginPath();
    ctx.moveTo(m, m + len);
    ctx.lineTo(m, m);
    ctx.lineTo(m + len, m);
    ctx.moveTo(W - m - len, H - m);
    ctx.lineTo(W - m, H - m);
    ctx.lineTo(W - m, H - m - len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOutroCard(ctx, env, marker) {
  const { W, H, vertical, pal, story, t, easing, beat } = env;
  const inDur = Math.min(0.72, Math.max(0.32, marker.duration * 0.42));
  const outDur = Math.min(0.32, Math.max(0.2, marker.duration * 0.2));
  const ph = cardPhase(t, marker, inDur, outDur);
  if (!ph) return;
  const e = clamp(easing(ph.tin), 0, 1.2);
  const outE = clamp(easing(ph.tout), 0, 1);
  const alpha = clamp(ph.tin * 3, 0, 1) * (1 - clamp(ph.tout * 1.5, 0, 1));
  if (alpha <= 0.002) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (pal.paper) {
    ctx.fillStyle = withAlpha(pal.bg0, 0.93 * clamp(ph.tin * 2, 0, 1));
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H * 0.45;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.88 + 0.12 * e, 0.88 + 0.12 * e);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = pal.accent;
    const bw = vertical ? 190 : 240;
    const bh = vertical ? 44 : 48;
    ctx.fillRect(cx - bw / 2, cy - (vertical ? 150 : 168), bw, bh);
    ctx.fillStyle = '#fff';
    setFont(ctx, vertical ? 14 : 15, 800, 'body', pal);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2.5px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THANKS FOR WATCHING', cx, cy - (vertical ? 150 : 168) + bh / 2 + 1);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    const fit = fitTitle(ctx, story.outroTitle || '感谢观看', W - (vertical ? 90 : 200), 2, vertical ? 50 : 68, vertical ? 32 : 44, 800, 'heading', pal);
    ctx.font = fit.font;
    ctx.fillStyle = pal.ink;
    ctx.textBaseline = 'middle';
    let y = cy - (vertical ? 66 : 76);
    fit.lines.forEach((line) => {
      ctx.fillText(line, cx, y);
      y += fit.lineHeight;
    });
    ctx.fillStyle = pal.ink;
    ctx.fillRect(cx - 34, y + 16, 68, 4);
    y += 52;
    setFont(ctx, vertical ? 20 : 22, 500, 'body', pal);
    ctx.fillStyle = pal.inkSoft;
    const subLines = wrapLines(ctx, story.outroSubtitle || '', W - (vertical ? 100 : 260), 2, fontStr(vertical ? 20 : 22, 500, 'body', pal));
    subLines.forEach((line) => {
      ctx.fillText(line, cx, y);
      y += (vertical ? 20 : 22) * 1.5;
    });
    ctx.restore();
  } else {
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, withAlpha(pal.bg0, 0.86));
    scrim.addColorStop(0.5, withAlpha(pal.bg1, 0.91));
    scrim.addColorStop(1, withAlpha(pal.bg0, 0.94));
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2;
    const cy = vertical ? H * 0.43 : H * 0.45;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.6);
    rg.addColorStop(0, withAlpha(pal.accent, 0.15));
    rg.addColorStop(0.6, withAlpha(pal.accent2, 0.06));
    rg.addColorStop(1, withAlpha(pal.accent, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    const s = 0.84 + 0.16 * e;
    ctx.translate(cx, cy + (1 - clamp(e, 0, 1)) * 26 - outE * 12);
    ctx.scale(s, s);
    ctx.translate(-cx, -cy);

    // Monogram emblem
    const ringR = vertical ? 42 : 44;
    const ey = cy - (vertical ? 170 : 176);
    ctx.save();
    ctx.strokeStyle = withAlpha(pal.accent, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, ey, ringR + 5 * beat.pulse, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(pal.accent2, 0.35);
    ctx.beginPath();
    ctx.arc(cx, ey, ringR - 6, 0, TAU);
    ctx.stroke();
    ctx.rotate(0);
    ctx.fillStyle = pal.accent;
    const dr = 9;
    ctx.beginPath();
    ctx.moveTo(cx, ey - dr);
    ctx.lineTo(cx + dr, ey);
    ctx.lineTo(cx, ey + dr);
    ctx.lineTo(cx - dr, ey);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    setFont(ctx, vertical ? 13 : 13, 700, 'body', pal);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillStyle = pal.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THANKS FOR WATCHING', cx, ey + ringR + 28);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    const fit = fitTitle(ctx, story.outroTitle || '感谢观看', W - (vertical ? 86 : 200), 2, vertical ? 50 : 66, vertical ? 32 : 42, 800, 'heading', pal);
    ctx.font = fit.font;
    const grad = ctx.createLinearGradient(cx - 300, 0, cx + 300, 0);
    grad.addColorStop(0, pal.ink);
    grad.addColorStop(1, pal.accent2);
    ctx.fillStyle = grad;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (pal.glow > 0) {
      ctx.shadowColor = withAlpha(pal.accent, 0.32);
      ctx.shadowBlur = 24;
    }
    let y = ey + ringR + 72;
    fit.lines.forEach((line) => {
      ctx.fillText(line, cx, y);
      y += fit.lineHeight;
    });
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    const barW = 100 * clamp(e, 0, 1);
    const bg = ctx.createLinearGradient(cx - barW / 2, 0, cx + barW / 2, 0);
    bg.addColorStop(0, pal.accent);
    bg.addColorStop(1, pal.accent2);
    fillRoundRect(ctx, cx - barW / 2, y + 8, barW, 3.5, 2, bg);
    y += 38;

    setFont(ctx, vertical ? 20 : 21, 500, 'body', pal);
    ctx.fillStyle = pal.inkSoft;
    const subLines = wrapLines(ctx, story.outroSubtitle || '', W - (vertical ? 96 : 260), 2, fontStr(vertical ? 20 : 21, 500, 'body', pal));
    subLines.forEach((line) => {
      ctx.fillText(line, cx, y);
      y += (vertical ? 20 : 21) * 1.55;
    });
    y += 12;

    // social chips
    const chips = ['关注', '点赞', '分享'];
    setFont(ctx, vertical ? 14 : 14, 600, 'body', pal);
    const cw = 74;
    const gap = 12;
    const startX = cx - (chips.length * cw + (chips.length - 1) * gap) / 2;
    chips.forEach((c, i) => {
      const px = startX + i * (cw + gap);
      fillRoundRect(ctx, px, y, cw, 32, 16, withAlpha(pal.accent, i === 0 ? 0.2 : 0.08));
      strokeRoundRect(ctx, px, y, cw, 32, 16, withAlpha(pal.accent, 0.35), 1);
      ctx.fillStyle = i === 0 ? pal.accent : pal.inkSoft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c, px + cw / 2, y + 17);
    });
    ctx.restore();
  }
  ctx.restore();
}

function drawMilestoneCallout(ctx, env, anchors) {
  const { W, H, vertical, pal, t, easing, beat } = env;
  const m = env.activeMilestone;
  if (!m) return;
  const appear = m.start - 0.5;
  const end = m.start + (m.duration || 2.2);
  if (t < appear || t > end) return;
  const enterRaw = clamp((t - appear) / 0.48, 0, 1);
  const exitRaw = clamp((t - (end - 0.42)) / 0.42, 0, 1);
  const e = clamp(easing(enterRaw), 0, 1.2);
  const outE = clamp(easing(exitRaw), 0, 1);
  const alpha = clamp(enterRaw * 3.2, 0, 1) * (1 - clamp(exitRaw * 1.36, 0, 1));
  if (alpha <= 0.002) return;

  const anchor = anchors[m.target] || anchors.leader || anchors.center || { x: W * 0.5, y: H * 0.48 };
  const cardW = vertical ? Math.min(W - 72, 580) : 430;
  const pad = 25;
  const titleFontSize = vertical ? 26 : 25;
  const descFontSize = vertical ? 17 : 16;
  const titleFit = fitTitle(ctx, m.title || '关键转折点', cardW - pad * 2, 2, titleFontSize, 17, 800, 'heading', pal);
  const descFont = fontStr(descFontSize, 500, 'body', pal);
  const descLines = wrapLines(ctx, m.desc || '', cardW - pad * 2, 3, descFont);
  const descLH = descFontSize * 1.55;
  const cardH = pad + 24 + 13 + titleFit.lines.length * titleFit.lineHeight + 10 + descLines.length * descLH + pad;

  // Card placement
  let cx;
  let cy;
  if (vertical) {
    cx = (W - cardW) / 2;
    cy = anchor.y > H * 0.56 ? anchor.y - cardH - 96 : anchor.y + 96;
    cy = clamp(cy, 278, H - cardH - 180);
    if (anchor.y > cy - 24 && anchor.y < cy + cardH + 24) {
      cy = anchor.y > H * 0.5 ? Math.max(260, anchor.y - cardH - 110) : Math.min(H - cardH - 170, anchor.y + 110);
    }
  } else {
    const preferRight = anchor.x < W * 0.55;
    cx = preferRight ? anchor.x + 136 : anchor.x - 136 - cardW;
    cy = clamp(anchor.y - cardH * 0.56, 124, H - cardH - 98);
    const overlapX = anchor.x > cx - 26 && anchor.x < cx + cardW + 26;
    const overlapY = anchor.y > cy - 26 && anchor.y < cy + cardH + 26;
    if (overlapX && overlapY) {
      cx = preferRight ? Math.max(48, anchor.x - 136 - cardW) : Math.min(W - cardW - 48, anchor.x + 136);
      cx = clamp(cx, 48, W - cardW - 48);
    }
  }

  // scrim
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pal.paper ? 'rgba(244,236,221,0.36)' : 'rgba(2,5,14,0.34)';
  ctx.fillRect(0, 0, W, H);

  // anchor rings
  const ringR = 14 + 34 * easeOutCubic(enterRaw);
  ctx.save();
  ctx.strokeStyle = withAlpha(pal.accent, 0.72 * (1 - enterRaw * 0.35));
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, ringR, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(pal.accent, 0.28);
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, 14 + 7 * beat.pulse, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, 4.2 + 1.2 * beat.pulse, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Connector
  let ax;
  let ay;
  if (vertical) {
    ax = clamp(anchor.x, cx + 28, cx + cardW - 28);
    ay = cy > anchor.y ? cy : cy + cardH;
  } else if (cx > anchor.x) {
    ax = cx;
    ay = cy + cardH * 0.42;
  } else {
    ax = cx + cardW;
    ay = cy + cardH * 0.42;
  }
  let p1;
  let p2;
  if (vertical) {
    p1 = { x: anchor.x, y: anchor.y + (ay - anchor.y) * 0.45 };
    p2 = { x: ax, y: ay - (ay - anchor.y) * 0.35 };
  } else {
    p1 = { x: anchor.x + (ax - anchor.x) * 0.48, y: anchor.y };
    p2 = { x: ax - (ax - anchor.x) * 0.4, y: ay };
  }
  const lineT = clamp(easeOutCubic(clamp(enterRaw * 1.35, 0, 1)), 0, 1);
  ctx.save();
  ctx.strokeStyle = withAlpha(pal.accent, 0.82);
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * lineT;
    const pt = cubicPoint(anchor, p1, p2, { x: ax, y: ay }, u);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(ax, ay, 3.2, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Card transform
  const midX = cx + cardW / 2;
  const midY = cy + cardH / 2;
  const scale = 0.9 + 0.1 * e;
  const slide = (1 - clamp(e, 0, 1)) * (vertical ? 20 : cx > anchor.x ? 24 : -24) + outE * (vertical ? 8 : 12);
  ctx.save();
  ctx.translate(midX + slide, midY);
  ctx.scale(scale, scale);
  ctx.translate(-midX, -midY);

  // Card surface
  if (pal.paper) {
    ctx.save();
    ctx.fillStyle = 'rgba(22,22,22,0.16)';
    ctx.fillRect(cx + 6, cy + 7, cardW, cardH);
    fillRoundRect(ctx, cx, cy, cardW, cardH, 3, pal.panelStrong);
    strokeRoundRect(ctx, cx, cy, cardW, cardH, 3, 'rgba(22,22,22,0.35)', 1.4);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(cx, cy, 7, cardH);
    ctx.restore();
  } else {
    ctx.save();
    if (pal.glow > 0) {
      ctx.shadowColor = withAlpha(pal.accent, 0.26);
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 10;
    }
    const cg = ctx.createLinearGradient(cx, cy, cx + cardW * 0.4, cy + cardH);
    cg.addColorStop(0, pal.panelStrong);
    cg.addColorStop(1, mixHex(pal.bg1, pal.bg2, 0.4));
    ctx.globalAlpha = alpha * 0.97;
    fillRoundRect(ctx, cx, cy, cardW, cardH, 18, cg);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowColor = 'transparent';
    strokeRoundRect(ctx, cx, cy, cardW, cardH, 18, withAlpha(pal.accent, 0.42), 1.2);
    const tg = ctx.createLinearGradient(cx + 18, 0, cx + cardW - 18, 0);
    tg.addColorStop(0, pal.accent);
    tg.addColorStop(1, withAlpha(pal.accent2, 0.1));
    fillRoundRect(ctx, cx + 18, cy, cardW - 36, 3, 2, tg);
    ctx.restore();
  }

  // Kicker row
  const kx = cx + (pal.paper ? pad + 6 : pad);
  let y = cy + pad;
  ctx.fillStyle = pal.accent;
  ctx.save();
  ctx.translate(kx + 5, y + 10);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
  setFont(ctx, 12, 800, 'body', pal);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
  ctx.fillStyle = pal.accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('KEY MILESTONE · 关键转折点', kx + 20, y + 11);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  const rate = env.timing ? env.timing.rate(t) : 1;
  if (rate < 0.86) {
    const slowText = '慢放 ' + Math.max(0.2, rate).toFixed(1) + '×';
    setFont(ctx, 11, 700, 'body', pal);
    const sw = ctx.measureText(slowText).width + 18;
    const sx = cx + cardW - pad - sw;
    fillRoundRect(ctx, sx, y + 1, sw, 22, 11, withAlpha(pal.accent, 0.16));
    ctx.fillStyle = pal.accent;
    ctx.textAlign = 'center';
    ctx.fillText(slowText, sx + sw / 2, y + 12.5);
  }
  y += 24 + 13;

  // title
  ctx.font = titleFit.font;
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleFit.lines.forEach((line) => {
    ctx.fillText(line, kx, y);
    y += titleFit.lineHeight;
  });
  y += 10;

  // description
  ctx.font = descFont;
  ctx.fillStyle = pal.inkSoft;
  ctx.textBaseline = 'top';
  descLines.forEach((line) => {
    ctx.fillText(line, kx, y);
    y += descLH;
  });

  ctx.restore();
  ctx.restore();
}

function drawWatermarkAndProgress(ctx, env) {
  const { W, H, vertical, pal, t, duration, story, dataProgress } = env;
  // film progress rail
  const railH = 3;
  const railY = H - railH;
  ctx.fillStyle = withAlpha(pal.ink, 0.08);
  ctx.fillRect(0, railY, W, railH);
  const pw = W * clamp(t / duration, 0, 1);
  if (pw > 0.5) {
    const pg = ctx.createLinearGradient(0, 0, Math.max(pw, W * 0.3), 0);
    pg.addColorStop(0, pal.accent2);
    pg.addColorStop(1, pal.accent);
    ctx.fillStyle = pg;
    ctx.fillRect(0, railY, pw, railH);
    if (pal.glow > 0) {
      ctx.save();
      ctx.shadowColor = pal.accent;
      ctx.shadowBlur = 10;
      ctx.fillRect(Math.max(0, pw - 20), railY, 20, railH);
      ctx.restore();
    }
  }
  // chapter dots on rail
  const chapterCount = 6;
  for (let i = 1; i < chapterCount; i++) {
    const x = (i / chapterCount) * W;
    ctx.fillStyle = t / duration >= i / chapterCount ? pal.accent : withAlpha(pal.ink, 0.22);
    ctx.beginPath();
    ctx.arc(x, railY + railH / 2, 2, 0, TAU);
    ctx.fill();
  }

  // watermark badge
  const text = story.watermark || '@DataMotion Studio';
  const wmFont = fontStr(vertical ? 14 : 13, 650, 'body', pal);
  ctx.font = wmFont;
  const tw = ctx.measureText(text).width;
  const h = vertical ? 28 : 28;
  const padX = 12;
  const w = tw + padX * 2 + 16;
  const x = W - (vertical ? 26 : 40) - w;
  const y = H - (vertical ? 48 : 42) - h;
  ctx.save();
  fillRoundRect(ctx, x, y, w, h, 14, pal.paper ? 'rgba(251,246,236,0.86)' : withAlpha(pal.bg0, 0.58));
  strokeRoundRect(ctx, x, y, w, h, 14, withAlpha(pal.ink, 0.18), 1);
  ctx.save();
  ctx.translate(x + padX + 4, y + h / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-3.5, -3.5, 7, 7);
  ctx.restore();
  ctx.fillStyle = pal.paper ? pal.ink : pal.ink;
  ctx.globalAlpha = 0.86;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + 16, y + h / 2 + 0.5);
  ctx.restore();
}

function drawStoryOverlays(ctx, env, anchors) {
  const { ws, t } = env;
  const markers = ws.markers || {};
  if (env.activeMilestone) drawMilestoneCallout(ctx, env, anchors || {});
  if (markers.title) drawTitleCard(ctx, env, markers.title);
  if (markers.outro) drawOutroCard(ctx, env, markers.outro);
}

DM.u = {
  TAU,
  clamp,
  lerp,
  invLerp,
  smoothstep,
  fract,
  mod,
  easeOutCubic,
  easeOutQuint,
  easeOutBack,
  hashStr,
  mulberry32,
  parseHex,
  withAlpha,
  mixHex,
  shadeHex,
  hexLuminance,
  textOn,
  fmtNum,
  fmtTime,
  roundRectPath,
  fillRoundRect,
  strokeRoundRect,
  fontStr,
  setFont,
  wrapLines,
  fitTitle,
  ellipsisText,
  catmullRomPath,
  cubicPoint,
  drawPill,
};
DM.EASINGS = EASINGS;
DM.easingPath = easingPath;
DM.THEMES = THEMES;
DM.ASPECTS = ASPECTS;
DM.DataIO = DataIO;
DM.heatPulse = heatPulse;
DM.buildWarp = buildWarp;
DM.drawBackdrop = drawBackdrop;
DM.drawStoryOverlays = drawStoryOverlays;
DM.drawWatermarkAndProgress = drawWatermarkAndProgress;
DM.easings = EASINGS;