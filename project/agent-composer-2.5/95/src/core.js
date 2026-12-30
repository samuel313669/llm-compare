// ───────────────────────── 基础工具与全局配置 ─────────────────────────
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const $ = (id) => document.getElementById(id);
const fmt = (v, d = 0) => Number(v).toFixed(d);

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(TAU * v);
}

// 平滑值噪声（确定性，基于整数哈希）
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, y, seed, oct = 4) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(x * freq, y * freq, seed + o * 101);
    norm += amp;
    amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}

function hslToRgb(h, s, l) {
  h = ((h * 360) % 360 + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
// s、l 采用 0–100 百分比刻度
function hsla(h, s, l, a = 1) {
  h = ((h % 360) + 360) % 360;
  return `hsla(${h.toFixed(0)},${clamp(s, 0, 100).toFixed(0)}%,${clamp(l, 0, 100).toFixed(0)}%,${a})`;
}

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ───────────────────────── 全局配置 ─────────────────────────
const CFG = {
  WORLD_W: 2400,
  SEASON_LEN: 40,            // 每个季节 40 模拟秒（1× 速度下）
  START_SEASON_POS: 0.42,    // 从仲春开始
  PLANT_CELL: 48,
  MAX_PLANTS: 1500,
  MAX_CREATURES: 480,
  INIT_PLANTS: 680,
  INIT_HERB: 64,
  INIT_CARN: 30,
  MAX_ROCKS: 42,
  MAX_PARTICLES: 900,
  MAX_SERIES: 520,
  SAMPLE_DT: 0.5,
  STEP_DT: 1 / 30,
  // 物种基准参数
  HERB: {
    key: 'herb', label: '食草者', prefix: 'H', rays: 5, fanHalf: 66 * DEG,
    baseR: 8.4, baseSpeed: 64, baseTurn: 2.95, senseBase: 102, hueMin: 132, hueMax: 190,
    baseHp: 28, hpPerSize: 30, dmg: 0, capBase: 110, reproBase: 102, baseBasal: 1.55, baseMove: 1.62, speedCostExp: 1.55, matureAge: 5, reproCdBase: 17.0, reproCdVar: 6.0
  },
  CARN: {
    key: 'carn', label: '食肉者', prefix: 'C', rays: 7, fanHalf: 72 * DEG,
    baseR: 8.8, baseSpeed: 80, baseTurn: 3.0, senseBase: 185, hueMin: -28, hueMax: 34,
    baseHp: 34, hpPerSize: 32, dmg: 16, capBase: 190, reproBase: 104, baseBasal: 1.30, baseMove: 1.35, speedCostExp: 0.55, matureAge: 10, reproCdBase: 15.0, reproCdVar: 4.5
  },
  // 基因取值范围 [min, max, initSigma]
  GENE_RANGES: {
    size: [0.62, 1.72, 0.16],
    speed: [0.62, 1.85, 0.13],
    sense: [0.62, 1.65, 0.13],
    turn: [0.62, 1.65, 0.13],
    repro: [0.78, 1.32, 0.08]
  }
};

const UI = {
  paused: false,
  speed: 1,
  tool: 'select',
  selectedId: null,
  dockTab: 'lv',
  dockCollapsed: false,
  leftCollapsed: false,
  followZoomMul: 1.85
};

function seasonInfo(simTime, iceStrength = 0) {
  const sp = ((simTime / CFG.SEASON_LEN + CFG.START_SEASON_POS) % 4 + 4) % 4;
  const year = Math.floor((simTime / CFG.SEASON_LEN + CFG.START_SEASON_POS) / 4) + 1;
  const idx = Math.floor(sp);
  const frac = sp - idx;
  const tempBase = 0.52 + 0.40 * Math.sin((sp - 0.5) * Math.PI / 2);
  const temp = tempBase - 0.34 * iceStrength;
  // 冬季保留 ~0.45 的“常绿基底”（寒温带针叶/常绿植被），让食物网以震荡而非一次性崩盘的方式越冬
  const growthBase = 0.52 + 0.48 * Math.pow(clamp01((tempBase - 0.10) / 0.90), 1.25);
  const growth = growthBase * (1 - 0.93 * iceStrength);
  const names = ['春 · 萌发', '夏 · 繁茂', '秋 · 收敛', '冬 · 蛰伏'];
  const shorts = ['春', '夏', '秋', '冬'];
  const descs = ['万物萌生，草甸缓慢复苏', '光热鼎盛，植物大量生长', '果实累累，生长逐步回落', '天寒地冻，食物稀缺的筛选期'];
  return {
    sp, idx, frac, year, temp, tempBase, growthBase, growth, iceStrength,
    name: names[idx], short: shorts[idx], chars: ['春', '夏', '秋', '冬'][idx], desc: descs[idx],
    tempC: Math.round(-8 + 34 * temp)
  };
}