'use strict';

/* ============================================================
 * TerraGlow · 40 天空昼夜、世界渲染、RGB 光照合成与特效
 * ============================================================ */

let canvas = null;
let ctx = null;
let sceneCanvas = null;
let sceneCtx = null;
let litCanvas = null;
let litCtx = null;
let lightCanvas = null;
let lightCtx = null;
let glowWarm = null;
let glowCrystal = null;
let mapBaseCanvas = null;
let mapBaseCtx = null;
let renderCam = { x: 0, y: 0 };
let skyStars = [];
let skyClouds = [];

const SKY_KEYS = [
  { t: 0.0, top: [5, 9, 23], mid: [11, 21, 49], bot: [26, 40, 74], cloud: [56, 70, 108], far: [24, 36, 68], midM: [15, 25, 50], nearM: [9, 16, 33], sun: [204, 218, 255], haze: [40, 60, 105] },
  { t: 0.2, top: [10, 18, 43], mid: [33, 45, 88], bot: [122, 77, 102], cloud: [94, 86, 118], far: [43, 50, 90], midM: [28, 35, 68], nearM: [17, 25, 48], sun: [230, 205, 205], haze: [96, 72, 104] },
  { t: 0.27, top: [38, 68, 119], mid: [148, 105, 124], bot: [255, 183, 125], cloud: [255, 198, 167], far: [99, 97, 136], midM: [66, 68, 109], nearM: [37, 47, 75], sun: [255, 178, 112], haze: [236, 150, 112] },
  { t: 0.36, top: [48, 122, 202], mid: [108, 186, 232], bot: [248, 230, 187], cloud: [255, 247, 229], far: [123, 167, 197], midM: [85, 135, 162], nearM: [52, 99, 105], sun: [255, 222, 132], haze: [206, 222, 208] },
  { t: 0.5, top: [43, 125, 210], mid: [102, 190, 236], bot: [214, 240, 235], cloud: [255, 255, 250], far: [131, 176, 206], midM: [91, 144, 171], nearM: [56, 108, 115], sun: [255, 228, 122], haze: [214, 237, 229] },
  { t: 0.66, top: [56, 122, 190], mid: [148, 184, 207], bot: [255, 217, 164], cloud: [255, 230, 198], far: [141, 157, 182], midM: [101, 127, 146], nearM: [63, 94, 97], sun: [255, 208, 120], haze: [242, 197, 153] },
  { t: 0.74, top: [66, 73, 146], mid: [208, 111, 101], bot: [255, 186, 106], cloud: [255, 179, 140], far: [122, 98, 139], midM: [85, 70, 113], nearM: [48, 47, 79], sun: [255, 157, 97], haze: [240, 131, 93] },
  { t: 0.82, top: [16, 26, 64], mid: [54, 42, 92], bot: [165, 79, 88], cloud: [128, 88, 121], far: [58, 54, 101], midM: [38, 37, 77], nearM: [23, 26, 53], sun: [255, 145, 115], haze: [123, 62, 91] },
  { t: 0.9, top: [5, 9, 23], mid: [11, 21, 49], bot: [26, 40, 74], cloud: [56, 70, 108], far: [24, 36, 68], midM: [15, 25, 50], nearM: [9, 16, 33], sun: [204, 218, 255], haze: [40, 60, 105] },
  { t: 1.0, top: [5, 9, 23], mid: [11, 21, 49], bot: [26, 40, 74], cloud: [56, 70, 108], far: [24, 36, 68], midM: [15, 25, 50], nearM: [9, 16, 33], sun: [204, 218, 255], haze: [40, 60, 105] },
];

function sampleSkyPalette(t) {
  const tt = mod(t, 1);
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (tt >= SKY_KEYS[i].t && tt <= SKY_KEYS[i + 1].t) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const f = a === b ? 0 : smoothstep(a.t, b.t, tt);
  const out = { t: tt };
  for (const key of ['top', 'mid', 'bot', 'cloud', 'far', 'midM', 'nearM', 'sun', 'haze']) {
    out[key] = mixRgb(a[key], b[key], f);
  }
  return out;
}

function getSkyState(t) {
  const sunAlt = Math.sin((mod(t, 1) - 0.25) * TAU);
  const daylight = smoothstep(-0.08, 0.25, sunAlt);
  const skyLight = lerp(0.22, 1.0, daylight);
  let skyTint = mixRgb([0.58, 0.72, 1.0], [1.0, 0.97, 0.9], daylight);
  const warmBand = clamp(1 - Math.abs(sunAlt - 0.06) / 0.28, 0, 1);
  skyTint = mixRgb(skyTint, [1.0, 0.75, 0.56], warmBand * 0.45);
  const palette = sampleSkyPalette(t);
  const starAlpha = clamp(1 - daylight * 1.35, 0, 1);
  return { sunAlt, daylight, skyLight, skyTint, palette, starAlpha };
}

function makeGlowSprite(r, g, b) {
  const c = makeCanvas(128, 128);
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.9)`);
  grad.addColorStop(0.28, `rgba(${r},${g},${b},0.46)`);
  grad.addColorStop(0.62, `rgba(${r},${g},${b},0.14)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = grad;
  x.fillRect(0, 0, 128, 128);
  return c;
}

function initRenderAssets() {
  canvas = document.getElementById('gameCanvas');
  canvas.width = VIEW_W * RENDER_SCALE;
  canvas.height = VIEW_H * RENDER_SCALE;
  ctx = canvas.getContext('2d');

  sceneCanvas = makeCanvas(VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE);
  sceneCtx = sceneCanvas.getContext('2d');
  litCanvas = makeCanvas(VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE);
  litCtx = litCanvas.getContext('2d');
  lightCanvas = makeCanvas(44, 26);
  lightCtx = lightCanvas.getContext('2d');
  glowWarm = makeGlowSprite(255, 168, 76);
  glowCrystal = makeGlowSprite(84, 206, 255);

  const rng = mulberry32(77123);
  skyStars = [];
  for (let i = 0; i < 126; i++) {
    skyStars.push({
      x: rng() * VIEW_W,
      y: rng() * VIEW_H * 0.68,
      size: rng() < 0.13 ? 3 : 2,
      phase: rng() * TAU,
      speed: 0.6 + rng() * 2.4,
      bright: 0.38 + rng() * 0.62,
      par: 0.1 + rng() * 0.5,
      warm: rng() < 0.16,
    });
  }
  skyClouds = [];
  for (let i = 0; i < 7; i++) {
    skyClouds.push({
      x: rng() * 1700,
      y: 25 + rng() * 170,
      scale: 0.62 + rng() * 0.9,
      speed: 2.2 + rng() * 4.2,
      par: 0.45 + rng() * 0.75,
    });
  }
}

/* ============================================================
 * 地图底图
 * ============================================================ */

function mapColorAt(x, y) {
  const t = getTile(x, y);
  switch (t) {
    case T.GRASS: return [86, 154, 78];
    case T.DIRT: return [117, 78, 55];
    case T.STONE: return [74, 85, 103];
    case T.COPPER: return [214, 122, 73];
    case T.IRON: return [192, 202, 210];
    case T.GOLD: return [245, 197, 69];
    case T.CRYSTAL: return [92, 220, 255];
    case T.BEDROCK: return [27, 29, 43];
    case T.WOOD: return [139, 94, 61];
    case T.LEAVES: return [52, 123, 68];
    case T.PLANK: return [194, 138, 82];
    case T.BRICK: return [141, 152, 169];
    case T.WORKBENCH: return [230, 166, 92];
    case T.FURNACE: return [255, 155, 72];
    case T.TORCH: return [255, 194, 94];
    default:
      if (y <= world.origSurf[x]) return [16, 31, 55];
      if (y > world.origSurf[x] + world.dirtDepth[x]) return [10, 16, 29];
      return [26, 23, 27];
  }
}

function initMapBase() {
  mapBaseCanvas = makeCanvas(WORLD_W, WORLD_H);
  mapBaseCtx = mapBaseCanvas.getContext('2d');
  const img = mapBaseCtx.createImageData(WORLD_W, WORLD_H);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const c = mapColorAt(x, y);
      const p = (y * WORLD_W + x) * 4;
      img.data[p] = c[0];
      img.data[p + 1] = c[1];
      img.data[p + 2] = c[2];
      img.data[p + 3] = 255;
    }
  }
  mapBaseCtx.putImageData(img, 0, 0);
}

function updateMapTile(x, y) {
  if (!mapBaseCtx || !inWorldTile(x, y)) return;
  const c = mapColorAt(x, y);
  mapBaseCtx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
  mapBaseCtx.fillRect(x, y, 1, 1);
}

function drawMinimap() {
  const mc = document.getElementById('mapCanvas');
  if (!mc || !mapBaseCanvas) return;
  const mctx = mc.getContext('2d');
  const W = mc.width;
  const H = mc.height;
  mctx.imageSmoothingEnabled = false;
  mctx.clearRect(0, 0, W, H);
  const bg = mctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#10213c');
  bg.addColorStop(1, '#0a111f');
  mctx.fillStyle = bg;
  mctx.fillRect(0, 0, W, H);
  mctx.drawImage(mapBaseCanvas, 0, 0, W, H);
  mctx.fillStyle = 'rgba(6,10,19,0.18)';
  mctx.fillRect(0, 0, W, H);
  const sx = W / WORLD_W;
  const sy = H / WORLD_H;
  // 附近设施与营火
  mctx.fillStyle = '#ffd06a';
  mctx.fillRect((world.camp.tx + 0.5) * sx - 1.5, (world.camp.ty + 0.5) * sy - 1.5, 3, 3);
  for (const m of mobs) {
    if (m.gone) continue;
    const mx = ((m.x + m.w / 2) / TILE) * sx;
    const my = ((m.y + m.h / 2) / TILE) * sy;
    mctx.fillStyle = m.type === 'zombie' ? '#ff766f' : '#ffa65d';
    mctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
  }
  if (player) {
    const px = ((player.x + player.w / 2) / TILE) * sx;
    const py = ((player.y + player.h / 2) / TILE) * sy;
    const pulse = 2.5 + Math.sin(gameTime * 5) * 0.8;
    mctx.fillStyle = 'rgba(255,204,105,0.24)';
    mctx.beginPath();
    mctx.arc(px, py, 6 + pulse, 0, TAU);
    mctx.fill();
    mctx.fillStyle = '#ffd071';
    mctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5);
    mctx.fillStyle = '#fff8e6';
    mctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 2, 2);
  }
  // 细扫描线
  mctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < H; y += 4) mctx.fillRect(0, y, W, 1);
}

/* ============================================================
 * 天空：星月、云、浮岛、群山与季节色温
 * ============================================================ */

function drawPixelSun(c, x, y, color, scale) {
  const s = scale || 1;
  const rows = [[8, 14], [14, 22], [18, 28], [20, 32], [20, 32], [18, 28], [14, 22], [8, 14]];
  c.save();
  c.fillStyle = rgb(color);
  for (let i = 0; i < rows.length; i++) {
    const [w, off] = rows[i];
    const ww = Math.round((w + off) * 0.5 * s);
    c.fillRect(Math.round(x - ww), Math.round(y + (i - 4) * 5 * s), ww * 2, Math.ceil(5 * s) + 1);
  }
  const core = mixRgb(color, [255, 247, 204], 0.42);
  c.fillStyle = rgb(core);
  for (let i = 2; i < 6; i++) {
    const [w] = rows[i];
    const ww = Math.round(w * 0.56 * s);
    c.fillRect(Math.round(x - ww), Math.round(y + (i - 4) * 5 * s), ww * 2, Math.ceil(5 * s) + 1);
  }
  c.restore();
}

function drawPixelMoon(c, x, y) {
  const rows = [[7, 13], [12, 19], [16, 24], [18, 27], [18, 27], [16, 25], [13, 20], [8, 13]];
  c.save();
  c.fillStyle = '#e4eeff';
  for (let i = 0; i < rows.length; i++) {
    const ww = Math.round(rows[i][0] + rows[i][1] * 0.5);
    c.fillRect(Math.round(x - ww * 0.52), Math.round(y + (i - 4) * 4.6), Math.round(ww * 1.04), 5.4);
  }
  c.fillStyle = '#b8c9e6';
  c.fillRect(Math.round(x - 10), Math.round(y - 7), 7, 6);
  c.fillRect(Math.round(x + 3), Math.round(y - 2), 8, 5);
  c.fillRect(Math.round(x - 4), Math.round(y + 6), 6, 5);
  c.fillRect(Math.round(x + 7), Math.round(y - 12), 4, 4);
  c.fillStyle = '#cbd9f2';
  c.fillRect(Math.round(x - 6), Math.round(y - 9), 3, 2);
  c.fillRect(Math.round(x + 5), Math.round(y + 2), 3, 2);
  c.restore();
}

function drawPixelCloud(c, x, y, s, color, alpha) {
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = color;
  const bars = [
    [-72, 14, 144, 16],
    [-52, 5, 104, 17],
    [-22, -5, 62, 18],
    [14, 0, 48, 15],
    [-84, 22, 166, 9],
  ];
  for (const [bx, by, bw, bh] of bars) {
    c.fillRect(Math.round(x + bx * s), Math.round(y + by * s), Math.round(bw * s), Math.round(bh * s));
  }
  c.restore();
}

function drawMountainLayer(c, horizon, layer, color, snowColor, pineColor, rx, wantSnow, wantPines) {
  const step = layer.step;
  const pts = [];
  const count = Math.ceil(VIEW_W / step) + 3;
  for (let i = -1; i <= count; i++) {
    const sx = i * step;
    const u = (sx + rx * layer.par + layer.offset) / layer.scale;
    const n = 0.63 * noise1(u, layer.seed) + 0.27 * noise1(u * 2.13, layer.seed + 5) + 0.1 * noise1(u * 4.3, layer.seed + 9);
    const ridge = Math.pow(clamp((n - 0.16) / 0.7, 0, 1), 1.12);
    const y = horizon + layer.base - ridge * layer.amp - layer.amp * 0.32;
    pts.push([sx, y, ridge]);
  }
  c.save();
  c.beginPath();
  c.moveTo(-step, VIEW_H + 80);
  for (const p of pts) c.lineTo(p[0], p[1]);
  c.lineTo(VIEW_W + step, VIEW_H + 80);
  c.closePath();
  c.fillStyle = rgb(color);
  c.fill();

  if (wantSnow && snowColor) {
    c.fillStyle = snowColor;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (p[1] < pts[i - 1][1] - 2 && p[1] <= pts[i + 1][1] + 2 && p[2] > 0.46) {
        c.beginPath();
        c.moveTo(p[0] - 13, p[1] + 22);
        c.lineTo(p[0], p[1] + 2);
        c.lineTo(p[0] + 14, p[1] + 24);
        c.lineTo(p[0] + 5, p[1] + 17);
        c.lineTo(p[0] + 1, p[1] + 25);
        c.lineTo(p[0] - 5, p[1] + 15);
        c.closePath();
        c.fill();
      }
    }
  }
  if (wantPines && pineColor) {
    c.fillStyle = pineColor;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (p[1] < pts[i - 1][1] - 3 && p[1] <= pts[i + 1][1] + 3 && p[2] > 0.34) {
        for (let j = 0; j < 3; j++) {
          const px = p[0] - 22 + j * 21 + ((j * 13) % 7);
          const py = p[1] + 38 + (j % 2) * 7;
          c.fillRect(px - 1, py - 2, 3, 10);
          c.beginPath();
          c.moveTo(px, py - 24 - j * 3);
          c.lineTo(px + 8 + j * 2, py + 2);
          c.lineTo(px - 8 - j * 2, py + 2);
          c.closePath();
          c.fill();
        }
      }
    }
  }
  c.restore();
}

function drawFloatingIsland(c, horizon, kp, rx) {
  if (horizon < -120) return;
  const x = mod(760 - rx * 0.11, VIEW_W + 1800) - 150;
  const y = horizon - 228;
  if (x < -120 || x > VIEW_W + 120) return;
  c.save();
  c.globalAlpha = 0.62;
  const rockC = rgb(mixRgb(kp.midM, kp.far, 0.28));
  c.fillStyle = rockC;
  c.fillRect(x - 42, y, 84, 8);
  c.fillRect(x - 32, y + 8, 64, 8);
  c.fillRect(x - 20, y + 16, 40, 8);
  c.fillRect(x - 8, y + 24, 18, 7);
  c.fillStyle = rgb(mixRgb(kp.far, [102, 158, 100], 0.38));
  c.fillRect(x - 46, y - 3, 92, 4);
  c.fillRect(x - 38, y - 5, 70, 2);
  c.fillStyle = rockC;
  c.fillRect(x - 20, y - 27, 3, 23);
  c.fillRect(x - 30, y - 34, 23, 8);
  c.fillRect(x - 28, y - 39, 17, 6);
  c.fillStyle = rgb(mixRgb(kp.far, [102, 172, 102], 0.5));
  c.fillRect(x - 33, y - 42, 22, 7);
  c.fillRect(x - 38, y - 37, 31, 6);
  c.restore();
}

function renderSky(c) {
  const st = getSkyState(tod);
  const kp = st.palette;
  const rcx = renderCam.x;
  const rcy = renderCam.y;
  const g = c.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, rgb(kp.top));
  g.addColorStop(0.46, rgb(kp.mid));
  g.addColorStop(0.78, rgb(kp.bot));
  g.addColorStop(1, rgb(mixRgb(kp.bot, kp.nearM, 0.25)));
  c.fillStyle = g;
  c.fillRect(0, 0, VIEW_W, VIEW_H);

  const horizTx = clamp(Math.floor((rcx + VIEW_W / 2) / TILE), 0, WORLD_W - 1);
  const horizon = clamp(world.origSurf[horizTx] * TILE - rcy, -280, VIEW_H + 420);

  // 地平线氛围光
  const hg = c.createLinearGradient(0, horizon - 150, 0, horizon + 180);
  hg.addColorStop(0, rgb(kp.bot, 0));
  hg.addColorStop(0.58, rgb(kp.bot, 0.3 + st.daylight * 0.12));
  hg.addColorStop(1, rgb(kp.haze, 0.02));
  c.fillStyle = hg;
  c.fillRect(0, horizon - 150, VIEW_W, 340);

  // 繁星（子夜 / 暮色时淡入）
  if (st.starAlpha > 0.02) {
    for (const s of skyStars) {
      const sx = mod(s.x - rcx * 0.018 * s.par, VIEW_W);
      const sy = s.y;
      if (sy > horizon - 20) continue;
      const tw = 0.62 + 0.38 * Math.sin(gameTime * s.speed + s.phase);
      const a = st.starAlpha * s.bright * tw;
      c.fillStyle = s.warm ? `rgba(255,228,184,${a})` : `rgba(208,228,255,${a})`;
      c.fillRect(Math.round(sx), Math.round(sy), s.size, s.size);
      if (s.size >= 3) {
        c.fillStyle = `rgba(230,242,255,${a * 0.55})`;
        c.fillRect(Math.round(sx) - 2, Math.round(sy) + 1, 7, 1);
        c.fillRect(Math.round(sx) + 1, Math.round(sy) - 2, 1, 7);
      }
    }
  }

  // 太阳弧线（06:00 → 18:00）
  const sunProg = (mod(tod, 1) - 0.25) / 0.5;
  if (sunProg > -0.08 && sunProg < 1.08) {
    const p = clamp(sunProg, 0, 1);
    const sx = 185 + p * 915;
    const sy = horizon - 12 - Math.sin(p * Math.PI) * 276;
    c.save();
    c.globalCompositeOperation = 'screen';
    const sg = c.createRadialGradient(sx, sy, 6, sx, sy, 170);
    sg.addColorStop(0, rgb(kp.sun, 0.48));
    sg.addColorStop(0.35, rgb(kp.sun, 0.19));
    sg.addColorStop(1, rgb(kp.sun, 0));
    c.fillStyle = sg;
    c.fillRect(sx - 175, sy - 175, 350, 350);
    c.restore();
    drawPixelSun(c, sx, sy, kp.sun, 1);
  }

  // 月亮弧线（18:00 → 次日 06:00）
  let mt = mod(tod, 1);
  if (mt < 0.25) mt += 1;
  const moonProg = (mt - 0.75) / 0.5;
  if (moonProg > -0.08 && moonProg < 1.08) {
    const p = clamp(moonProg, 0, 1);
    const mx = 235 + p * 810;
    const my = horizon - 8 - Math.sin(p * Math.PI) * 250;
    c.save();
    c.globalCompositeOperation = 'screen';
    const mg = c.createRadialGradient(mx, my, 4, mx, my, 130);
    mg.addColorStop(0, 'rgba(164,196,255,0.4)');
    mg.addColorStop(0.4, 'rgba(132,170,255,0.15)');
    mg.addColorStop(1, 'rgba(132,170,255,0)');
    c.fillStyle = mg;
    c.fillRect(mx - 136, my - 136, 272, 272);
    c.restore();
    drawPixelMoon(c, mx, my);
  }

  // 云层
  if (horizon > -140) {
    const cloudHi = mixRgb(kp.cloud, [255, 255, 255], 0.24);
    for (const cl of skyClouds) {
      const cx = mod(cl.x + gameTime * cl.speed - rcx * 0.075 * cl.par, VIEW_W + 380) - 190;
      const cy = clamp(horizon - 245 + cl.y * 0.84, 18, Math.max(22, horizon - 50));
      drawPixelCloud(c, cx, cy, cl.scale, rgb(kp.cloud, 0.18 + cl.par * 0.1), 0.78);
      drawPixelCloud(c, cx, cy - 4 * cl.scale, cl.scale * 0.9, rgb(cloudHi), 0.42);
    }
  }

  // 浮空岛剪影（致敬《泰拉瑞亚》的天空层）
  drawFloatingIsland(c, horizon, kp, rcx);

  // 三层视差群山
  const snowColor = rgb(mixRgb(kp.far, [238, 246, 255], 0.5 + st.daylight * 0.25), 0.42 + st.daylight * 0.25);
  const pineColor = rgb(mixRgb(kp.nearM, [5, 13, 18], 0.42), 0.92);
  drawMountainLayer(c, horizon, { par: 0.055, base: -42, amp: 118, seed: 11, scale: 255, step: 42, offset: 0 }, kp.far, snowColor, null, rcx, true, false);
  drawMountainLayer(c, horizon, { par: 0.125, base: 4, amp: 98, seed: 37, scale: 205, step: 31, offset: 300 }, kp.midM, null, null, rcx, false, false);
  drawMountainLayer(c, horizon, { par: 0.235, base: 32, amp: 68, seed: 71, scale: 165, step: 23, offset: 700 }, kp.nearM, null, pineColor, rcx, false, true);

  // 近地平线薄雾
  const fog = c.createLinearGradient(0, horizon - 4, 0, horizon + 135);
  fog.addColorStop(0, rgb(kp.bot, 0.22));
  fog.addColorStop(1, rgb(kp.bot, 0));
  c.fillStyle = fog;
  c.fillRect(0, horizon - 4, VIEW_W, 140);
}

/* ============================================================
 * 场景渲染（透明前景，交给光照贴图相乘）
 * ============================================================ */

function getVisibleBounds(rx, ry, margin) {
  const m = margin === undefined ? 1 : margin;
  return {
    tx0: Math.max(0, Math.floor(rx / TILE) - m),
    tx1: Math.min(WORLD_W - 1, Math.floor((rx + VIEW_W) / TILE) + m),
    ty0: Math.max(0, Math.floor(ry / TILE) - m),
    ty1: Math.min(WORLD_H - 1, Math.floor((ry + VIEW_H) / TILE) + m),
  };
}

function drawPlayerArm(ctx2, P) {
  const stack = selectedStack();
  const def = stack ? ITEMS[stack.id] : null;
  const sx = 3;
  const sy = -29;

  const drawToolArm = (ang, itemId, size) => {
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.rotate(ang);
    P(0, -2, 10, 5, '#2b747d');
    P(1, -2, 8, 2, '#3d9498');
    P(10, -2, 4, 5, '#efc39a');
    P(10, 1, 4, 2, '#d59b72');
    ctx2.save();
    ctx2.translate(11, 0);
    ctx2.rotate(Math.PI / 4);
    drawItemSprite(ctx2, itemId, -size * 0.25, -size * 0.75, size);
    ctx2.restore();
    ctx2.restore();
  };

  if (def && def.tool === 'sword' && swordSwing) {
    const p = clamp(swordSwing.t / swordSwing.duration, 0, 1);
    const e = 1 - Math.pow(1 - p, 2.2);
    const ang = lerp(-2.15, 0.98, e);
    drawToolArm(ang, stack.id, 27);
    return;
  }
  if (def && def.tool === 'pick') {
    const swing = player.useAnim > 0 ? Math.sin(player.useAnim * Math.PI * 1.22) * 0.92 : 0;
    const ang = -0.34 + swing * 0.92 - (player.useAnim > 0 ? 0.18 : 0);
    drawToolArm(ang, stack.id, 27);
    return;
  }
  if (def && def.tool === 'sword') {
    drawToolArm(-0.42, stack.id, 26);
    return;
  }

  const ang = -0.24 - player.useAnim * 0.52;
  ctx2.save();
  ctx2.translate(sx, sy);
  ctx2.rotate(ang);
  P(0, -2, 10, 5, '#2b747d');
  P(1, -2, 8, 2, '#3d9498');
  P(10, -2, 4, 5, '#efc39a');
  if (stack) {
    ctx2.save();
    ctx2.translate(11, -3);
    ctx2.rotate(-ang * 0.82);
    if (stack.id === 'torch') drawItemSprite(ctx2, 'torch', -5, -25, 25);
    else if (def.use === 'heal') drawItemSprite(ctx2, stack.id, -3, -21, 20);
    else if (def.place) drawItemSprite(ctx2, stack.id, -2, -18, 18);
    ctx2.restore();
  }
  ctx2.restore();
}

function drawPlayerScene(c, rx, ry) {
  if (!player || player.dead) return;
  const cx = Math.round(player.x + player.w / 2 - rx);
  const bottom = Math.round(player.y + player.h - ry);
  c.save();
  c.globalAlpha = player.onGround ? 0.3 : 0.16;
  c.fillStyle = '#05070c';
  c.beginPath();
  c.ellipse(cx, bottom - 1, player.onGround ? 12 : 8, 4, 0, 0, TAU);
  c.fill();
  c.restore();

  const blink = player.invuln > 0 && Math.floor(gameTime * 15) % 2 === 0;
  const moving = player.onGround && Math.abs(player.vx) > 25;
  const walk = moving ? Math.sin(player.walkPhase) : 0;
  const air = !player.onGround;

  c.save();
  c.globalAlpha = blink ? 0.4 : 1;
  c.translate(cx, bottom);
  c.scale(player.dir, 1);
  if (moving) c.translate(0, -Math.abs(walk) * 1.1);
  const P = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  // 飘动的围巾尾
  const tail = Math.sin(gameTime * 6.2) * 1.5;
  P(-12 + tail * 0.5, -32, 6, 3, '#c47a2e');
  P(-15 + tail, -30, 8, 4, '#ea9a3e');
  P(-14 + tail * 0.7, -27, 5, 3, '#ffb65b');

  // 背包
  P(-11, -28, 5, 12, '#5a3d26');
  P(-11, -28, 5, 2, '#8a623f');
  P(-11, -21, 5, 2, '#3f2a1a');
  P(-10, -25, 3, 3, '#7c5737');

  // 腿与靴子
  if (air) {
    P(-6, -18, 5, 10, '#223547');
    P(1, -18, 5, 8, '#2c455a');
    P(-7, -9, 6, 4, '#533624');
    P(2, -11, 6, 4, '#69452f');
  } else {
    const l1 = walk * 3;
    const l2 = -walk * 3;
    P(-6 + l1 * 0.5, -18, 5, 13, '#223547');
    P(1 + l2 * 0.5, -18, 5, 13, '#2e475c');
    P(-7 + l1, -5, 6, 5, '#4d3222');
    P(-7 + l1, -5, 6, 1, '#765033');
    P(1 + l2, -5, 6, 5, '#5a3a27');
    P(1 + l2, -5, 6, 1, '#805737');
  }

  // 躯干与腰带
  P(-7, -32, 14, 15, '#2c747d');
  P(-7, -32, 5, 13, '#3d9296');
  P(3, -30, 4, 11, '#1e5963');
  P(-7, -20, 14, 3, '#4a301f');
  P(-1, -21, 3, 2, '#f2bd59');
  P(-6, -18, 12, 2, '#245f68');

  // 头部、头发、探险头带
  P(-6, -44, 12, 12, '#efc39a');
  P(-6, -44, 4, 11, '#d39b71');
  P(4, -38, 2, 2, '#f8d6b2');
  P(-7, -46, 13, 5, '#342521');
  P(-7, -42, 5, 5, '#3c2a25');
  P(-2, -46, 8, 2, '#4c352d');
  P(1, -43, 2, 2, '#4c352d');
  P(-6, -42, 11, 2, '#e59d43');
  P(3, -42, 3, 2, '#ffc164');
  P(-7, -42, 2, 4, '#c57d2c');
  P(2, -39, 2, 2, '#2a1d1a');
  P(2, -39, 1, 1, '#fff3dc');
  P(4, -35, 2, 1, '#a4624c');

  drawPlayerArm(c, P);
  c.restore();
}

function drawMobScene(c, mob, rx, ry) {
  if (mob.gone) return;
  const sx = Math.round(mob.x + mob.w / 2 - rx);
  const groundY = Math.round(mob.y + mob.h - ry);
  const flash = mob.flash > 0 && Math.floor(gameTime * 60) % 2 === 0;

  c.save();
  c.globalAlpha = mob.onGround ? 0.26 : 0.14;
  c.fillStyle = '#04060b';
  c.beginPath();
  c.ellipse(sx, groundY - 1, mob.w * 0.48, 4, 0, 0, TAU);
  c.fill();
  c.restore();

  if (mob.type === 'slime') {
    const col = SLIME_COLORS[mob.colorIdx];
    const body = flash ? '#ffffff' : col.body;
    const light = flash ? '#ffffff' : col.light;
    const dark = flash ? '#ffffff' : col.dark;
    const eye = flash ? '#888888' : col.eye;
    const sq = mob.onGround ? mob.squash : 0;
    let sxScale = 1 + 0.15 * sq - (mob.onGround ? 0 : 0.07);
    let syScale = 1 - 0.17 * sq + (mob.onGround ? 0 : 0.1);
    const breathe = 1 + Math.sin(gameTime * 3.2 + mob.id) * 0.02;
    c.save();
    c.translate(sx, groundY);
    c.scale(sxScale * breathe, syScale);
    const P = (x, y, w, h, cl) => { c.fillStyle = cl; c.fillRect(x, y, w, h); };
    // 外轮廓
    P(-11, -20, 22, 18, dark);
    P(-13, -16, 26, 12, dark);
    P(-9, -22, 18, 4, dark);
    P(-12, -5, 5, 3, dark);
    P(7, -5, 5, 3, dark);
    // 身体
    P(-10, -19, 20, 16, body);
    P(-12, -15, 24, 10, body);
    P(-8, -21, 16, 3, body);
    P(-11, -5, 4, 3, body);
    P(7, -5, 4, 3, body);
    // 高光与暗面
    P(2, -18, 6, 10, dark);
    P(4, -8, 6, 3, dark);
    P(-8, -19, 6, 3, light);
    P(-10, -16, 3, 5, light);
    P(-6, -17, 3, 2, '#ffffff');
    P(-9, -9, 4, 2, light);
    // 眼睛与表情
    const ed = mob.dir >= 0 ? 2 : -8;
    P(ed + 1, -14, 4, 5, eye);
    P(ed + 7 > 8 ? 8 : ed + 7, -14, 4, 5, eye);
    P(ed + 2, -14, 2, 2, '#ffffff');
    P(ed + 8 > 9 ? 9 : ed + 8, -14, 2, 2, '#ffffff');
    P(-2, -8, 5, 2, dark);
    P(0, -6, 2, 1, dark);
    c.restore();
  } else {
    const wob = Math.sin(mob.anim * 8) * Math.min(1, Math.abs(mob.vx) / 48);
    const skin = flash ? '#ffffff' : '#86aa6b';
    const skinHi = flash ? '#ffffff' : '#a8c989';
    const skinDk = flash ? '#ffffff' : '#5f8050';
    const coat = flash ? '#ffffff' : '#464b59';
    const coatDk = flash ? '#ffffff' : '#333744';
    const pants = flash ? '#ffffff' : '#2f3643';
    const eyeC = flash ? '#ffffff' : '#ff6c58';
    c.save();
    c.translate(sx, groundY);
    c.scale(mob.dir, 1);
    c.rotate(wob * 0.035);
    const P = (x, y, w, h, cl) => { c.fillStyle = cl; c.fillRect(x, y, w, h); };
    const step = wob * 3.2;
    // 破旧长裤与靴子
    P(-7 + step * 0.4, -18, 6, 13, pants);
    P(1 - step * 0.4, -18, 6, 13, flash ? '#ffffff' : '#3a4250');
    P(-8 + step, -5, 7, 5, flash ? '#ffffff' : '#302920');
    P(1 - step, -5, 7, 5, flash ? '#ffffff' : '#3d3328');
    // 外套
    P(-8, -31, 16, 15, coat);
    P(-7, -31, 5, 12, flash ? '#ffffff' : '#555b6a');
    P(3, -29, 5, 11, coatDk);
    P(-6, -17, 4, 3, coatDk);
    P(1, -17, 4, 2, coatDk);
    P(-3, -23, 3, 4, flash ? '#ffffff' : '#6f5542');
    // 前伸的双臂
    P(8, -28, 13, 5, coatDk);
    P(20, -28, 5, 5, skin);
    P(9, -22, 11, 4, coat);
    P(18, -23, 5, 5, skinDk);
    P(20, -27, 2, 2, skinHi);
    // 头部
    P(-6, -42, 13, 12, skin);
    P(-6, -42, 4, 11, skinDk);
    P(3, -36, 4, 4, skinHi);
    P(-7, -45, 14, 5, flash ? '#ffffff' : '#2c2829');
    P(-7, -41, 4, 6, flash ? '#ffffff' : '#2c2829');
    P(4, -44, 3, 3, flash ? '#ffffff' : '#2c2829');
    P(0, -44, 3, 2, flash ? '#ffffff' : '#3a3230');
    // 猩红双眼与下颌
    P(1, -37, 3, 3, eyeC);
    P(6, -37, 3, 3, eyeC);
    P(2, -37, 1, 1, '#fff2d6');
    P(7, -37, 1, 1, '#fff2d6');
    P(2, -32, 6, 2, flash ? '#ffffff' : '#3d3430');
    P(4, -31, 2, 1, skinHi);
    // 破损衣角
    P(-9, -19, 3, 4, coatDk);
    c.restore();
  }

  // 受伤后的血条
  if (mob.hpShow > 0 && mob.hp < mob.maxHp) {
    const bw = 34;
    const bx = Math.round(sx - bw / 2);
    const by = Math.round(mob.y - ry - 11);
    c.fillStyle = 'rgba(8,10,16,0.82)';
    c.fillRect(bx - 1, by - 1, bw + 2, 6);
    c.fillStyle = mob.type === 'zombie' ? '#ff8e6f' : '#82e08c';
    c.fillRect(bx, by, Math.round(bw * clamp(mob.hp / mob.maxHp, 0, 1)), 4);
    c.fillStyle = 'rgba(255,255,255,0.28)';
    c.fillRect(bx, by, Math.round(bw * clamp(mob.hp / mob.maxHp, 0, 1)), 1);
  }
}

function drawWorldBase(c, rx, ry) {
  const b = getVisibleBounds(rx, ry, 1);
  const ox = -rx;
  const oy = -ry;

  // 洞穴背景墙
  for (let ty = b.ty0; ty <= b.ty1; ty++) {
    for (let tx = b.tx0; tx <= b.tx1; tx++) {
      const sy = world.origSurf[tx];
      if (ty > sy) {
        const kind = ty <= sy + world.dirtDepth[tx] ? 'dirt' : 'stone';
        const list = wallSprites[kind];
        const v = Math.floor(hash2(tx, ty, world.seed + 901) * list.length);
        c.drawImage(list[v], Math.round(tx * TILE + ox), Math.round(ty * TILE + oy));
      }
    }
  }

  // 方块与树木
  for (let ty = b.ty0; ty <= b.ty1; ty++) {
    for (let tx = b.tx0; tx <= b.tx1; tx++) {
      const tile = world.tiles[ty * WORLD_W + tx];
      if (tile === T.AIR) continue;
      const list = tileSprites[tile];
      if (!list) continue;
      const v = list.length > 1 ? Math.floor(hash2(tx, ty, world.seed + 17) * list.length) : 0;
      c.drawImage(list[v], Math.round(tx * TILE + ox), Math.round(ty * TILE + oy));
    }
  }

  // 花草 / 蘑菇 / 碎石
  for (const d of world.decor) {
    if (d.x < b.tx0 || d.x > b.tx1 || d.y < b.ty0 || d.y > b.ty1) continue;
    if (getTile(d.x, d.y) !== T.AIR) continue;
    const list = decorSprites[d.kind];
    if (!list) continue;
    c.drawImage(list[d.v % list.length], Math.round(d.x * TILE + ox), Math.round(d.y * TILE + oy));
  }

  // 掉落物
  for (const d of drops) {
    if (d.gone) continue;
    const dx = Math.round(d.x + 8 - rx);
    const dy = Math.round(d.y + 8 - ry + (d.onGround ? Math.sin(d.bob) * 2 : 0));
    if (dx < -40 || dx > VIEW_W + 40 || dy < -40 || dy > VIEW_H + 40) continue;
    c.save();
    if (d.onGround) {
      c.globalAlpha = 0.26;
      c.fillStyle = '#04060b';
      c.beginPath();
      c.ellipse(dx, dy + 12, 8, 3, 0, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    }
    c.fillStyle = 'rgba(255,246,215,0.09)';
    c.beginPath();
    c.arc(dx, dy, 11, 0, TAU);
    c.fill();
    drawItemSprite(c, d.id, dx - 9, dy - 9, 18);
    c.restore();
  }

  // 怪物与玩家
  for (const mob of mobs) {
    if (mob.gone) continue;
    if (mob.x + mob.w < rx - 80 || mob.x > rx + VIEW_W + 80 || mob.y + mob.h < ry - 120 || mob.y > ry + VIEW_H + 120) continue;
    drawMobScene(c, mob, rx, ry);
  }
  drawPlayerScene(c, rx, ry);
}

/* ============================================================
 * 光照贴图：读取独立 RGB 缓冲并相乘合成
 * ============================================================ */

function buildLightGrid(rx, ry) {
  const tx0 = Math.floor(rx / TILE) - 1;
  const ty0 = Math.floor(ry / TILE) - 1;
  const cols = Math.ceil(VIEW_W / TILE) + 3;
  const rows = Math.ceil(VIEW_H / TILE) + 3;
  if (lightCanvas.width !== cols || lightCanvas.height !== rows) {
    lightCanvas.width = cols;
    lightCanvas.height = rows;
  }
  const img = lightCtx.createImageData(cols, rows);
  const data = img.data;
  const b = lighting.buffers;
  let p = 0;
  for (let j = 0; j < rows; j++) {
    const ty = clamp(ty0 + j, 0, WORLD_H - 1);
    for (let i = 0; i < cols; i++) {
      const tx = clamp(tx0 + i, 0, WORLD_W - 1);
      const idx = ty * WORLD_W + tx;
      const r = 0.018 + b.skyR[idx] + b.warmR[idx] * 1.07 + b.crystalR[idx] * 0.97;
      const g = 0.024 + b.skyG[idx] + b.warmG[idx] * 1.05 + b.crystalG[idx] * 1.0;
      const bl = 0.04 + b.skyB[idx] + b.warmB[idx] * 1.04 + b.crystalB[idx] * 1.05;
      data[p++] = clamp(r, 0, 1) * 255;
      data[p++] = clamp(g, 0, 1) * 255;
      data[p++] = clamp(bl, 0, 1) * 255;
      data[p++] = 255;
    }
  }
  lightCtx.putImageData(img, 0, 0);
  return { tx0, ty0, cols, rows };
}

function composeLighting(rx, ry) {
  const grid = buildLightGrid(rx, ry);
  litCtx.setTransform(1, 0, 0, 1, 0, 0);
  litCtx.globalCompositeOperation = 'source-over';
  litCtx.globalAlpha = 1;
  litCtx.clearRect(0, 0, litCanvas.width, litCanvas.height);
  litCtx.imageSmoothingEnabled = false;
  litCtx.drawImage(sceneCanvas, 0, 0);

  const drawX = (grid.tx0 * TILE - rx) * RENDER_SCALE;
  const drawY = (grid.ty0 * TILE - ry) * RENDER_SCALE;
  litCtx.globalCompositeOperation = 'multiply';
  litCtx.imageSmoothingEnabled = true;
  litCtx.imageSmoothingQuality = 'high';
  litCtx.drawImage(lightCanvas, drawX, drawY, grid.cols * TILE * RENDER_SCALE + 2, grid.rows * TILE * RENDER_SCALE + 2);
  litCtx.imageSmoothingEnabled = false;
  litCtx.globalCompositeOperation = 'destination-in';
  litCtx.drawImage(sceneCanvas, 0, 0);
  litCtx.globalCompositeOperation = 'source-over';
}

/* ============================================================
 * 发光、火焰、挥剑弧光、准星、裂纹、粒子与飘字
 * ============================================================ */

function renderGlows(c, rx, ry) {
  c.save();
  c.globalCompositeOperation = 'screen';
  const b = getVisibleBounds(rx, ry, 1);
  const fl = 0.92 + Math.sin(gameTime * 9.7) * 0.08;
  for (let ty = b.ty0; ty <= b.ty1; ty++) {
    for (let tx = b.tx0; tx <= b.tx1; tx++) {
      const tile = world.tiles[ty * WORLD_W + tx];
      const px = (tx + 0.5) * TILE - rx;
      const py = (ty + 0.5) * TILE - ry;
      if (tile === T.TORCH) {
        const flk = 0.9 + 0.1 * Math.sin(gameTime * 11 + tx * 2.1 + ty);
        c.globalAlpha = 0.28 * flk;
        c.drawImage(glowWarm, px - 82, py - 88, 164, 164);
      } else if (tile === T.CRYSTAL) {
        const tw = 0.55 + 0.25 * Math.sin(gameTime * 2.4 + tx * 1.3 + ty * 0.7);
        c.globalAlpha = 0.12 * tw;
        c.drawImage(glowCrystal, px - 54, py - 54, 108, 108);
      } else if (tile === T.FURNACE) {
        c.globalAlpha = 0.23 * fl;
        c.drawImage(glowWarm, px - 64, py - 68, 128, 128);
      }
    }
  }
  // 营火暖光
  const campX = world.camp.x - rx;
  const campY = world.camp.baseY - 26 - ry;
  c.globalAlpha = 0.32 * (0.92 + Math.sin(gameTime * 7.3) * 0.08);
  c.drawImage(glowWarm, campX - 128, campY - 128, 256, 256);

  // 手持火把 / 角色微光
  if (player && !player.dead) {
    const hx = player.x + player.w / 2 + player.dir * 16 - rx;
    const hy = player.y + 10 - ry;
    if (playerHoldsTorch()) {
      c.globalAlpha = 0.26 * fl;
      c.drawImage(glowWarm, hx - 100, hy - 108, 200, 200);
    } else {
      c.globalAlpha = 0.08;
      c.drawImage(glowWarm, player.x + player.w / 2 - rx - 70, player.y + 4 - ry, 140, 140);
    }
  }
  c.restore();
}

function drawCampfire(c, sx, baseY) {
  const P = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(sx + x), Math.round(baseY + y), w, h); };
  // 石圈
  P(-21, -4, 42, 5, '#2d313c');
  P(-24, -8, 8, 7, '#69717d');
  P(-16, -11, 9, 7, '#838b96');
  P(8, -11, 9, 7, '#727a86');
  P(17, -8, 8, 7, '#5d6571');
  P(-12, -2, 24, 5, '#191c24');
  // 木柴
  P(-15, -8, 30, 5, '#5c3b25');
  P(-12, -9, 24, 2, '#8f5c35');
  P(-9, -12, 20, 4, '#4b2f1e');
  P(-15, -7, 12, 4, '#7b4e2e');
  P(4, -8, 13, 4, '#6c4428');
  // 动态火焰
  const t = gameTime;
  const f1 = Math.sin(t * 10.2) * 2.2;
  const f2 = Math.sin(t * 13.4 + 1.4) * 2.6;
  const flick = Math.sin(t * 17.5 + 0.6) * 1.4;
  P(-8 + f1 * 0.3, -30 - flick, 16, 20, '#ed6a2c');
  P(-5 + f2 * 0.4, -42 - f1, 10, 24, '#ff8e35');
  P(-3 + f1 * 0.25, -49 + f2 * 0.3, 6, 17, '#ffb84c');
  P(-1, -42 - flick * 0.5, 3, 12, '#ffe78b');
  P(-11 + f2 * 0.3, -27, 6, 13, '#ff7b2f');
  P(6 + f1 * 0.4, -26, 6, 12, '#f06b2c');
  P(2, -33 + flick, 4, 9, '#ffd167');
  // 火星
  for (let i = 0; i < 4; i++) {
    const ph = t * (1.1 + i * 0.23) + i * 1.7;
    const ex = Math.sin(ph * 2.3 + i) * 10 + (i - 1.5) * 3;
    const ey = -38 - ((ph * 26) % 46);
    c.fillStyle = i % 2 ? 'rgba(255,200,96,0.85)' : 'rgba(255,140,60,0.75)';
    c.fillRect(Math.round(sx + ex), Math.round(baseY + ey), 2, 2);
  }
}

function drawTorchFlame(c, x, y) {
  const t = gameTime;
  const w1 = Math.sin(t * 12 + x * 0.11 + y * 0.07) * 1.4;
  const w2 = Math.sin(t * 16 + x * 0.07) * 1.1;
  c.fillStyle = '#f27931';
  c.fillRect(Math.round(x - 5 + w1 * 0.4), Math.round(y - 8), 10, 8);
  c.fillStyle = '#ffb347';
  c.fillRect(Math.round(x - 3 + w2 * 0.5), Math.round(y - 13), 6, 9);
  c.fillStyle = '#ffe78d';
  c.fillRect(Math.round(x - 1), Math.round(y - 10 + w1 * 0.3), 3, 6);
  if (Math.sin(t * 5 + x) > 0.55) {
    c.fillStyle = 'rgba(255,190,90,0.9)';
    c.fillRect(Math.round(x + w2 * 2), Math.round(y - 17 - (t * 9 % 8)), 2, 2);
  }
}

function drawWorldFx(c, rx, ry) {
  const t = gameTime;
  const b = getVisibleBounds(rx, ry, 1);

  // 水晶闪烁星芒
  for (let ty = b.ty0; ty <= b.ty1; ty++) {
    for (let tx = b.tx0; tx <= b.tx1; tx++) {
      if (world.tiles[ty * WORLD_W + tx] !== T.CRYSTAL) continue;
      const ph = hash2(tx, ty, world.seed + 771) * TAU;
      const tw = Math.max(0, Math.sin(t * 2.1 + ph));
      if (tw < 0.45) continue;
      const x = tx * TILE + 8 + hash2(tx, ty, 12) * 16 - rx;
      const y = ty * TILE + 8 + hash2(tx, ty, 13) * 16 - ry;
      const a = (tw - 0.45) / 0.55;
      c.fillStyle = `rgba(205,250,255,${0.75 * a})`;
      c.fillRect(Math.round(x) - 3, Math.round(y), 7, 1);
      c.fillRect(Math.round(x), Math.round(y) - 3, 1, 7);
      c.fillStyle = `rgba(255,255,255,${0.8 * a})`;
      c.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  // 营火
  const campSX = world.camp.x - rx;
  const campSY = world.camp.baseY - ry;
  if (campSX > -80 && campSX < VIEW_W + 80 && campSY > -80 && campSY < VIEW_H + 80) drawCampfire(c, campSX, campSY);

  // 火把火舌
  for (let ty = b.ty0; ty <= b.ty1; ty++) {
    for (let tx = b.tx0; tx <= b.tx1; tx++) {
      if (world.tiles[ty * WORLD_W + tx] === T.TORCH) {
        drawTorchFlame(c, tx * TILE + 16 - rx, ty * TILE + 9 - ry);
      }
    }
  }

  // 手持火把的火舌
  if (player && !player.dead && playerHoldsTorch()) {
    const hx = player.x + player.w / 2 + player.dir * 26 - rx;
    const hy = player.y + 5 - ry;
    drawTorchFlame(c, hx, hy);
  }

  // 萤火 / 洞穴浮尘
  const depth = currentDepthInfo().depth;
  if (depth <= 2) {
    const nightBlend = clamp(1 - getSkyState(tod).daylight * 1.1, 0, 1);
    const count = 7 + Math.floor(nightBlend * 10);
    for (let i = 0; i < count; i++) {
      const bx = mod(i * 197 + Math.sin(t * 0.45 + i * 2.1) * 90 + t * 7 * (i % 2 ? 1 : -0.6) - camera.x * 0.9, VIEW_W + 180) - 90;
      const by = mod(i * 83 + Math.cos(t * 0.6 + i * 1.3) * 30 + Math.sin(t * 0.27 + i) * 55, 300) + (VIEW_H * 0.33);
      const isCaveMote = false;
      const pulse = 0.5 + 0.5 * Math.sin(t * (2 + (i % 3)) + i * 1.9);
      c.fillStyle = i % 3 === 0 ? `rgba(255,218,132,${(0.22 + nightBlend * 0.55) * pulse})` : `rgba(160,232,202,${(0.16 + nightBlend * 0.42) * pulse})`;
      c.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const bx = mod(i * 173 + t * (i % 2 ? 9 : -6) + Math.sin(t * 0.7 + i) * 20 - rx, VIEW_W + 80) - 40;
      const by = mod(i * 97 + t * 5 + Math.cos(t * 0.5 + i * 2.2) * 24 - ry, VIEW_H + 80) - 40;
      const pulse = 0.35 + 0.65 * Math.sin(t * 1.6 + i * 2.3) ** 2;
      const bri = lighting.brightnessAt(clamp(Math.floor((bx + rx) / TILE), 0, WORLD_W - 1), clamp(Math.floor((by + ry) / TILE), 0, WORLD_H - 1));
      if (bri < 0.08) continue;
      c.fillStyle = i % 4 === 0 ? `rgba(255,207,122,${0.28 * pulse})` : `rgba(150,222,246,${0.22 * pulse})`;
      c.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
  }

  // 挥剑弧光
  if (swordSwing && player && !player.dead) {
    const p = clamp(swordSwing.t / swordSwing.duration, 0, 1);
    const e = 1 - Math.pow(1 - p, 2.2);
    const cx = player.x + player.w / 2 - rx;
    const cy = player.y + player.h * 0.42 - ry;
    const cur = lerp(-2.18, 0.95, e);
    const a0 = Math.max(-2.18, cur - 0.98);
    const heavy = swordSwing.heavy;
    c.save();
    c.translate(cx, cy);
    c.scale(swordSwing.dir, 1);
    c.globalCompositeOperation = 'screen';
    c.lineCap = 'round';
    const fade = Math.sin(Math.min(1, p * 1.3) * Math.PI) * 0.8 + 0.15;
    const passes = [
      { r: 61, lw: 14, a: 0.12 * fade, col: heavy ? '255,220,110' : '255,236,196' },
      { r: 57, lw: 9, a: 0.28 * fade, col: heavy ? '255,231,140' : '255,243,216' },
      { r: 54, lw: 4, a: 0.82 * fade, col: '255,252,238' },
    ];
    for (const ps of passes) {
      c.strokeStyle = `rgba(${ps.col},${ps.a})`;
      c.lineWidth = ps.lw;
      c.beginPath();
      c.arc(0, 0, ps.r, a0, cur);
      c.stroke();
    }
    // 前端亮刃
    const ex = Math.cos(cur) * 58;
    const ey = Math.sin(cur) * 58;
    c.fillStyle = `rgba(255,255,255,${0.75 * fade})`;
    c.fillRect(Math.round(ex) - 3, Math.round(ey) - 3, 6, 6);
    c.restore();
  }

  // 光标目标与放置预览 / 裂纹
  if (!pausedByOverlay && player && !player.dead && mouse.inside) {
    const { tx, ty } = mouseTile();
    if (inWorldTile(tx, ty)) {
      const sx = tx * TILE - rx;
      const sy = ty * TILE - ry;
      const tile = getTile(tx, ty);
      const stack = selectedStack();
      const def = stack ? ITEMS[stack.id] : null;
      const inReach = tileDistanceToPlayer(tx, ty) <= REACH_TILES * TILE + 10;
      const isSword = def && def.tool === 'sword';
      if (!isSword && inReach) {
        let ok = true;
        if (tile === T.AIR) {
          if (!def || !def.place) ok = false;
          else if (def.place === T.TORCH) ok = hasBackwall(tx, ty) || hasSolidNeighbor(tx, ty);
          else ok = hasBackwall(tx, ty) || hasSolidNeighbor(tx, ty);
          if (ok && TILES[def.place].solid) {
            if (rectsOverlap(tx * TILE, ty * TILE, TILE, TILE, player.x - 1, player.y - 1, player.w + 2, player.h + 2)) ok = false;
          }
        } else {
          ok = !TILES[tile].unbreakable && toolInfo().tier >= TILES[tile].tier;
        }
        const line = ok ? 'rgba(255,211,128,0.95)' : 'rgba(255,116,112,0.9)';
        const fill = tile === T.AIR && ok && def && def.place ? 'rgba(255,214,140,0.10)' : 'rgba(255,255,255,0.035)';
        c.fillStyle = fill;
        c.fillRect(sx, sy, TILE, TILE);
        c.strokeStyle = 'rgba(4,7,12,0.65)';
        c.lineWidth = 4;
        drawBrackets(c, sx, sy, TILE, TILE, 8);
        c.strokeStyle = line;
        c.lineWidth = 2;
        drawBrackets(c, sx, sy, TILE, TILE, 8);
        if (tile === T.AIR && ok && def && def.place) {
          c.save();
          c.globalAlpha = 0.56;
          if (def.place === T.TORCH) drawItemSprite(c, 'torch', sx + 5, sy + 5, 22);
          else drawItemSprite(c, stack.id, sx + 4, sy + 4, 24);
          c.restore();
        }
      }
      if (mining.active && mining.progress > 0 && Math.floor(mining.tx) === tx && Math.floor(mining.ty) === ty) {
        const stage = clamp(Math.floor(mining.progress * 4), 0, 3);
        c.drawImage(crackSprites[stage], Math.round(sx), Math.round(sy));
        const pw = 30;
        const px = Math.round(sx + TILE / 2 - pw / 2);
        const py = Math.round(sy - 10);
        c.fillStyle = 'rgba(7,10,16,0.82)';
        c.fillRect(px - 1, py - 1, pw + 2, 6);
        c.fillStyle = '#ffbf62';
        c.fillRect(px, py, Math.round(pw * clamp(mining.progress, 0, 1)), 4);
        c.fillStyle = 'rgba(255,255,255,0.36)';
        c.fillRect(px, py, Math.round(pw * clamp(mining.progress, 0, 1)), 1);
      }
    }
  }

  // 粒子
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    const px = Math.round(p.x - rx);
    const py = Math.round(p.y - ry);
    if (px < -20 || px > VIEW_W + 20 || py < -20 || py > VIEW_H + 20) continue;
    c.globalAlpha = Math.min(1, a * 1.4);
    c.fillStyle = p.color;
    c.fillRect(px, py, p.size, p.size);
  }
  c.globalAlpha = 1;

  // 角色受伤描边
  if (player && player.hurtFlash > 0) {
    c.strokeStyle = `rgba(255,96,106,${0.5 * (player.hurtFlash / 0.3)})`;
    c.lineWidth = 2;
    c.strokeRect(Math.round(player.x - rx) - 2, Math.round(player.y - ry) - 2, player.w + 4, player.h + 4);
  }

  // 飘字伤害
  for (const dt of damageTexts) {
    const a = clamp(dt.life / 0.3, 0, 1);
    c.save();
    c.globalAlpha = a;
    c.font = `800 ${dt.big ? 20 : 15}px "Microsoft YaHei UI","Microsoft YaHei",sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(10,8,15,0.86)';
    const tx = Math.round(dt.x - rx);
    const ty = Math.round(dt.y - ry);
    c.strokeText(dt.text, tx, ty);
    c.fillStyle = dt.color;
    c.fillText(dt.text, tx, ty);
    c.restore();
  }
}

function drawBrackets(c, x, y, w, h, len) {
  c.beginPath();
  c.moveTo(x, y + len); c.lineTo(x, y); c.lineTo(x + len, y);
  c.moveTo(x + w - len, y); c.lineTo(x + w, y); c.lineTo(x + w, y + len);
  c.moveTo(x + w, y + h - len); c.lineTo(x + w, y + h); c.lineTo(x + w - len, y + h);
  c.moveTo(x + len, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h - len);
  c.stroke();
}

/* ============================================================
 * 主渲染入口
 * ============================================================ */

function renderFrame() {
  if (!ctx) return;
  const shakeX = camera.shake > 0 ? (Math.random() * 2 - 1) * camera.shake : 0;
  const shakeY = camera.shake > 0 ? (Math.random() * 2 - 1) * camera.shake * 0.65 : 0;
  renderCam.x = Math.round(camera.x + shakeX);
  renderCam.y = Math.round(camera.y + shakeY);
  const rx = renderCam.x;
  const ry = renderCam.y;

  // 透明前景场景
  sceneCtx.setTransform(1, 0, 0, 1, 0, 0);
  sceneCtx.globalCompositeOperation = 'source-over';
  sceneCtx.globalAlpha = 1;
  sceneCtx.clearRect(0, 0, sceneCanvas.width, sceneCanvas.height);
  sceneCtx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
  sceneCtx.imageSmoothingEnabled = false;
  drawWorldBase(sceneCtx, rx, ry);

  // 将前景像素与光照贴图相乘，保持天空通透
  composeLighting(rx, ry);

  // 主画面
  ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
  renderSky(ctx);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(litCanvas, 0, 0, VIEW_W, VIEW_H);
  renderGlows(ctx, rx, ry);
  drawWorldFx(ctx, rx, ry);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}