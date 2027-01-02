'use strict';
/* ==========================================================================
 * ThreeBody Orbit — 04-render.js
 * Canvas 2D 深空渲染：多层视差星场 / 星云底图 / 有效势热力图与等势线 /
 * 速度渐变轨道飘带 / 恒星日冕与耀斑 / 矢量与预测轨迹 / 特效。
 * 所有视觉素材均由代码程序化生成，无任何外部图片或字体。
 * ========================================================================== */
const TBR = {};

/* ------------------------------ 坐标变换 ------------------------------ */
TBR.framePoint = function (S, wx, wy, out) {
  out = out || [0, 0];
  const b = S.blend;
  const pair = S.pair;
  if (b <= 1e-5 || !pair) { out[0] = wx; out[1] = wy; return out; }
  const ang = -b * pair.phi;
  const c = Math.cos(ang), s = Math.sin(ang);
  const dx = wx - b * pair.Cx, dy = wy - b * pair.Cy;
  out[0] = c * dx - s * dy; out[1] = s * dx + c * dy;
  return out;
};

TBR.framePointToWorld = function (S, fx, fy, out) {
  out = out || [0, 0];
  const b = S.blend;
  const pair = S.pair;
  if (b <= 1e-5 || !pair) { out[0] = fx; out[1] = fy; return out; }
  const ang = b * pair.phi;
  const c = Math.cos(ang), s = Math.sin(ang);
  out[0] = c * fx - s * fy + b * pair.Cx;
  out[1] = s * fx + c * fy + b * pair.Cy;
  return out;
};

TBR.frameVecToWorld = function (S, vx, vy, out) {
  out = out || [0, 0];
  const b = S.blend;
  const pair = S.pair;
  if (b <= 1e-5 || !pair) { out[0] = vx; out[1] = vy; return out; }
  const ang = b * pair.phi;
  const c = Math.cos(ang), s = Math.sin(ang);
  out[0] = c * vx - s * vy; out[1] = s * vx + c * vy;
  if (pair.b1 && pair.b2) {
    const vcx = (pair.b1.m * pair.b1.vx + pair.b2.m * pair.b2.vx) / pair.Mt;
    const vcy = (pair.b1.m * pair.b1.vy + pair.b2.m * pair.b2.vy) / pair.Mt;
    out[0] += b * vcx; out[1] += b * vcy;
  }
  return out;
};

TBR.frameToScreen = function (S, fx, fy, out) {
  out = out || [0, 0];
  out[0] = S.cx + S.zoom * (fx - S.panX);
  out[1] = S.cy + S.zoom * (fy - S.panY);
  return out;
};

TBR.worldToScreen = function (S, wx, wy, out) {
  out = out || [0, 0];
  const f = TBR.framePoint(S, wx, wy, _tmpA);
  out[0] = S.cx + S.zoom * (f[0] - S.panX);
  out[1] = S.cy + S.zoom * (f[1] - S.panY);
  return out;
};

TBR.screenToFrame = function (S, sx, sy, out) {
  out = out || [0, 0];
  out[0] = S.panX + (sx - S.cx) / S.zoom;
  out[1] = S.panY + (sy - S.cy) / S.zoom;
  return out;
};

TBR.screenToWorld = function (S, sx, sy, out) {
  out = out || [0, 0];
  const fx = S.panX + (sx - S.cx) / S.zoom;
  const fy = S.panY + (sy - S.cy) / S.zoom;
  return TBR.framePointToWorld(S, fx, fy, out);
};

const _tmpA = [0, 0], _tmpB = [0, 0], _tmpC = [0, 0], _tmpD = [0, 0];

/* ------------------------------ 程序化精灵 ------------------------------ */
TBR.sprites = new Map();

TBR.getSprite = function (kind, col) {
  const key = kind + ':' + col[0] + ',' + col[1] + ',' + col[2];
  let sp = TBR.sprites.get(key);
  if (sp) return sp;
  const cv = document.createElement('canvas');
  const S = kind === 'flare' ? 192 : 128;
  cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const half = S / 2;
  const r = col[0], gg = col[1], b = col[2];
  const rgb = r + ',' + gg + ',' + b;
  if (kind === 'glow') {
    const grd = g.createRadialGradient(half, half, 0, half, half, half);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.08, 'rgba(' + rgb + ',0.88)');
    grd.addColorStop(0.22, 'rgba(' + rgb + ',0.46)');
    grd.addColorStop(0.48, 'rgba(' + rgb + ',0.14)');
    grd.addColorStop(0.75, 'rgba(' + rgb + ',0.035)');
    grd.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
  } else if (kind === 'core') {
    const grd = g.createRadialGradient(half, half, 0, half, half, half);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.32, 'rgba(255,252,244,0.95)');
    grd.addColorStop(0.55, 'rgba(' + Math.min(255, r + 80) + ',' + Math.min(255, gg + 80) + ',' + Math.min(255, b + 80) + ',0.78)');
    grd.addColorStop(0.82, 'rgba(' + rgb + ',0.22)');
    grd.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
  } else {
    /* flare：x 形十字星芒 + 短斜芒 */
    g.translate(half, half);
    g.globalCompositeOperation = 'lighter';
    function ray(angle, len, width, alpha) {
      g.save(); g.rotate(angle);
      const grd = g.createLinearGradient(-len, 0, len, 0);
      grd.addColorStop(0, 'rgba(' + rgb + ',0)');
      grd.addColorStop(0.42, 'rgba(' + rgb + ',' + (alpha * 0.55) + ')');
      grd.addColorStop(0.5, 'rgba(255,255,255,' + alpha + ')');
      grd.addColorStop(0.58, 'rgba(' + rgb + ',' + (alpha * 0.55) + ')');
      grd.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(0, 0, len, width, 0, 0, TB.TAU); g.fill();
      g.restore();
    }
    ray(0, half * 0.95, half * 0.045, 0.95);
    ray(Math.PI / 2, half * 0.95, half * 0.045, 0.95);
    ray(Math.PI / 4, half * 0.62, half * 0.03, 0.6);
    ray(-Math.PI / 4, half * 0.62, half * 0.03, 0.6);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, half * 0.5);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.4, 'rgba(' + rgb + ',0.18)');
    grd.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grd; g.fillRect(-half, -half, S, S);
  }
  TBR.sprites.set(key, cv);
  return cv;
};

/* ------------------------------ 星云底图 ------------------------------ */
TBR.nebula = null; TBR.nebulaW = 0; TBR.nebulaH = 0;

TBR.buildNebula = function (W, H) {
  if (TBR.nebula && TBR.nebulaW === W && TBR.nebulaH === H) return;
  const qw = 360, qh = Math.max(180, Math.round(360 * H / W));
  const cv = document.createElement('canvas'); cv.width = qw; cv.height = qh;
  const g = cv.getContext('2d');
  const base = g.createLinearGradient(0, 0, qw, qh);
  base.addColorStop(0, '#03050f'); base.addColorStop(0.5, '#050a1c'); base.addColorStop(1, '#02040c');
  g.fillStyle = base; g.fillRect(0, 0, qw, qh);
  const rng = TB.rng(0x3b0d7);
  const blobs = [
    { x: 0.16, y: 0.24, r: 0.62, c: [44, 62, 178, 0.30] },
    { x: 0.84, y: 0.18, r: 0.55, c: [128, 44, 168, 0.22] },
    { x: 0.72, y: 0.80, r: 0.66, c: [14, 104, 140, 0.20] },
    { x: 0.28, y: 0.86, r: 0.5, c: [150, 62, 104, 0.12] },
    { x: 0.5, y: 0.5, r: 0.62, c: [12, 26, 78, 0.35] },
    { x: 0.44, y: 0.12, r: 0.34, c: [96, 120, 255, 0.10] }
  ];
  g.globalCompositeOperation = 'lighter';
  for (const bl of blobs) {
    const cx = bl.x * qw, cy = bl.y * qh, R = bl.r * Math.max(qw, qh);
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    grd.addColorStop(0, 'rgba(' + bl.c[0] + ',' + bl.c[1] + ',' + bl.c[2] + ',' + bl.c[3] + ')');
    grd.addColorStop(0.45, 'rgba(' + bl.c[0] + ',' + bl.c[1] + ',' + bl.c[2] + ',' + (bl.c[3] * 0.42) + ')');
    grd.addColorStop(1, 'rgba(' + bl.c[0] + ',' + bl.c[1] + ',' + bl.c[2] + ',0)');
    g.fillStyle = grd; g.fillRect(0, 0, qw, qh);
  }
  /* 极淡的星云颗粒 */
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < 900; i++) {
    const x = rng() * qw, y = rng() * qh, rr = 0.6 + rng() * 1.6;
    g.fillStyle = 'rgba(' + (120 + Math.floor(rng() * 80)) + ',' + (150 + Math.floor(rng() * 70)) + ',255,' + (0.015 + rng() * 0.035) + ')';
    g.beginPath(); g.arc(x, y, rr, 0, TB.TAU); g.fill();
  }
  TBR.nebula = cv; TBR.nebulaW = W; TBR.nebulaH = H;
};

/* ------------------------------ 多层视差星场 ------------------------------ */
TBR.buildStars = function () {
  if (TBR.stars) return TBR.stars;
  const rng = TB.rng(0xC0FFEE);
  const layers = [
    { count: 190, size: [0.45, 1.0], alpha: [0.22, 0.55], parallax: 0.10, tw: [0.4, 1.6], stars: [] },
    { count: 120, size: [0.7, 1.5], alpha: [0.38, 0.8], parallax: 0.26, tw: [0.7, 2.2], stars: [] },
    { count: 44, size: [1.1, 2.1], alpha: [0.62, 1.0], parallax: 0.50, tw: [0.9, 2.8], stars: [] }
  ];
  for (const lay of layers) {
    for (let i = 0; i < lay.count; i++) {
      const rad = 0.06 + Math.sqrt(rng()) * 1.45;
      const ang = rng() * TB.TAU;
      const tint = rng();
      const col = tint < 0.62 ? [222, 236, 255] : (tint < 0.82 ? [150, 205, 255] : (tint < 0.94 ? [255, 226, 190] : [255, 180, 215]));
      lay.stars.push({
        x: rad * Math.cos(ang), y: rad * Math.sin(ang),
        s: lay.size[0] + rng() * (lay.size[1] - lay.size[0]),
        a: lay.alpha[0] + rng() * (lay.alpha[1] - lay.alpha[0]),
        tw: lay.tw[0] + rng() * (lay.tw[1] - lay.tw[0]),
        ph: rng() * TB.TAU, col
      });
    }
  }
  TBR.stars = layers;
  return layers;
};

function drawStarfield(ctx, S, now) {
  const layers = TBR.buildStars();
  const rot = -S.blend * (S.pair ? S.pair.phi : 0);
  const c = Math.cos(rot), s = Math.sin(rot);
  const scale = Math.max(S.W, S.H) * 0.62;
  const t = now * 0.001;
  for (let li = 0; li < layers.length; li++) {
    const lay = layers[li];
    const ox = -S.panX * lay.parallax * S.zoom * 0.055;
    const oy = -S.panY * lay.parallax * S.zoom * 0.055;
    for (let i = 0; i < lay.stars.length; i++) {
      const st = lay.stars[i];
      const qx = c * st.x - s * st.y, qy = s * st.x + c * st.y;
      const sx = S.cx + qx * scale + ox, sy = S.cy + qy * scale + oy;
      if (sx < -4 || sx > S.W + 4 || sy < -4 || sy > S.H + 4) continue;
      const tw = 0.66 + 0.34 * Math.sin(t * st.tw + st.ph);
      ctx.fillStyle = 'rgba(' + st.col[0] + ',' + st.col[1] + ',' + st.col[2] + ',' + (st.a * tw).toFixed(3) + ')';
      if (li === 2 && st.s > 1.6) {
        const r = st.s * 1.15;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, TB.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(' + st.col[0] + ',' + st.col[1] + ',' + st.col[2] + ',' + (st.a * tw * 0.32).toFixed(3) + ')';
        ctx.fillRect(sx - r * 4.2, sy - 0.45, r * 8.4, 0.9);
        ctx.fillRect(sx - 0.45, sy - r * 4.2, 0.9, r * 8.4);
      } else {
        ctx.fillRect(sx - st.s * 0.5, sy - st.s * 0.5, st.s, st.s);
      }
    }
  }
}

/* ------------------------------ 有效势热力图 + 等势线 ------------------------------ */
TBR.heat = { key: '', cv: null, contours: [], hills: [] };

const HEAT_STOPS = [
  [0.00, 4, 6, 26], [0.22, 13, 22, 74], [0.42, 18, 58, 122], [0.58, 22, 122, 142],
  [0.72, 46, 172, 152], [0.83, 214, 188, 92], [0.92, 250, 148, 76], [1.00, 255, 242, 206]
];

function heatColor(t) {
  t = TB.clamp(t, 0, 1);
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    if (t <= HEAT_STOPS[i][0]) {
      const a = HEAT_STOPS[i - 1], b = HEAT_STOPS[i];
      const k = (t - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
    }
  }
  const l = HEAT_STOPS[HEAT_STOPS.length - 1];
  return [l[1], l[2], l[3]];
}

function marchingSquares(grid, cols, rows, W, H, level, path) {
  const cw = W / cols, ch = H / rows;
  const step = cols + 1;
  for (let y = 0; y < rows; y++) {
    const row = y * step;
    for (let x = 0; x < cols; x++) {
      const i00 = row + x, i10 = i00 + 1, i01 = i00 + step, i11 = i01 + 1;
      const v00 = grid[i00], v10 = grid[i10], v11 = grid[i11], v01 = grid[i01];
      let idx = 0;
      if (v00 > level) idx |= 1;
      if (v10 > level) idx |= 2;
      if (v11 > level) idx |= 4;
      if (v01 > level) idx |= 8;
      if (idx === 0 || idx === 15) continue;
      const x0 = x * cw, x1 = x0 + cw, y0 = y * ch, y1 = y0 + ch;
      const top = [x0 + (v10 === v00 ? 0.5 : (level - v00) / (v10 - v00)) * cw, y0];
      const right = [x1, y0 + (v11 === v10 ? 0.5 : (level - v10) / (v11 - v10)) * ch];
      const bottom = [x0 + (v11 === v01 ? 0.5 : (level - v01) / (v11 - v01)) * cw, y1];
      const left = [x0, y0 + (v01 === v00 ? 0.5 : (level - v00) / (v01 - v00)) * ch];
      const seg = function (a, b) { path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]); };
      switch (idx) {
        case 1: case 14: seg(left, top); break;
        case 2: case 13: seg(top, right); break;
        case 3: case 12: seg(left, right); break;
        case 4: case 11: seg(right, bottom); break;
        case 6: case 9: seg(top, bottom); break;
        case 7: case 8: seg(left, bottom); break;
        case 5: seg(left, top); seg(right, bottom); break;
        case 10: seg(top, right); seg(bottom, left); break;
      }
    }
  }
}

function updatePotential(S) {
  const H = TBR.heat;
  const lg = S.lagrange, pair = S.pair;
  if (!lg || !pair) { H.contours = []; H.hills = []; H.key = ''; return; }
  const key = [S.W, S.H, Math.round(S.cx), Math.round(S.cy), S.zoom.toFixed(2), S.panX.toFixed(3), S.panY.toFixed(3),
    pair.M1.toFixed(5), pair.M2.toFixed(5), pair.a.toFixed(4), Math.floor(S.now / 320)].join('|');
  if (H.key === key) return;
  H.key = key;
  const pts = lg.points;
  let amin = Infinity, amax = -Infinity;
  for (const p of pts) { if (p.omega < amin) amin = p.omega; if (p.omega > amax) amax = p.omega; }
  const span = Math.max(amax - amin, Math.abs(amax) * 1e-4, 1e-6);
  const hi = amax + span * 0.06;
  const lo = amin - span * 0.26;
  H.hi = hi; H.lo = lo;
  const invZoom = 1 / S.zoom;
  const M1 = lg.M1, M2 = lg.M2, a = lg.a;
  /* ---- 热力图 ---- */
  const gw = 232, gh = Math.max(96, Math.round(232 * S.H / S.W));
  if (!H.cv) H.cv = document.createElement('canvas');
  if (H.cv.width !== gw || H.cv.height !== gh) { H.cv.width = gw; H.cv.height = gh; }
  const hg = H.cv.getContext('2d');
  const img = hg.createImageData(gw, gh);
  const data = img.data;
  let di = 0;
  for (let iy = 0; iy < gh; iy++) {
    const sy = (iy + 0.5) / gh * S.H;
    const fy = S.panY + (sy - S.cy) * invZoom;
    for (let ix = 0; ix < gw; ix++) {
      const sx = (ix + 0.5) / gw * S.W;
      const fx = S.panX + (sx - S.cx) * invZoom;
      const om = TB.effPotential(fx, fy, M1, M2, a, TB.G);
      const t = (om - lo) / (hi - lo);
      const c = heatColor(t);
      data[di++] = c[0]; data[di++] = c[1]; data[di++] = c[2];
      const tc = TB.clamp(t, 0, 1);
      data[di++] = Math.round(255 * (0.10 + 0.66 * Math.pow(tc, 0.75)));
    }
  }
  hg.putImageData(img, 0, 0);
  /* ---- 等势线（marching squares） ---- */
  const cols = 108, rows = Math.max(44, Math.round(108 * S.H / S.W));
  const grid = new Float64Array((cols + 1) * (rows + 1));
  let gi = 0;
  for (let iy = 0; iy <= rows; iy++) {
    const sy = iy / rows * S.H;
    const fy = S.panY + (sy - S.cy) * invZoom;
    for (let ix = 0; ix <= cols; ix++) {
      const sx = ix / cols * S.W;
      const fx = S.panX + (sx - S.cx) * invZoom;
      grid[gi++] = (TB.effPotential(fx, fy, M1, M2, a, TB.G) - lo) / (hi - lo);
    }
  }
  H.contours = [];
  const regLevels = [0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.49, 0.56, 0.63, 0.70, 0.77, 0.84, 0.90];
  for (const lv of regLevels) {
    const path = new Path2D();
    marchingSquares(grid, cols, rows, S.W, S.H, lv, path);
    H.contours.push({ t: lv, path: path, critical: false, r: 176, g: 214, b: 255, a: 0.26, lw: 1 });
  }
  /* 临界等势线：过 L1、L2、L3、L4 的鞍点/极值能级以金/青色高亮 */
  const crit = [
    { name: 'L1', r: 255, g: 204, b: 120, a: 0.62, lw: 1.35 },
    { name: 'L2', r: 255, g: 204, b: 120, a: 0.55, lw: 1.2 },
    { name: 'L3', r: 255, g: 204, b: 120, a: 0.45, lw: 1.05 },
    { name: 'L4', r: 122, g: 232, b: 255, a: 0.58, lw: 1.3 }
  ];
  for (const cr of crit) {
    const p = pts.find(function (q) { return q.name === cr.name; });
    if (!p) continue;
    const lv = (p.omega - lo) / (hi - lo);
    const path = new Path2D();
    marchingSquares(grid, cols, rows, S.W, S.H, lv, path);
    H.contours.push({ t: lv, path: path, critical: true, r: cr.r, g: cr.g, b: cr.b, a: cr.a, lw: cr.lw });
  }
  /* ---- 希尔球 ---- */
  H.hills = [];
  const Mt = lg.M1 + lg.M2;
  const pr = [[-M2 / Mt * a, lg.M1, 'M₁'], [(1 - M2 / Mt) * a, lg.M2, 'M₂']];
  for (const q of pr) {
    const rH = a * Math.cbrt(q[1] / (3 * Mt));
    H.hills.push({ x: q[0], r: rH, label: q[2] + ' 希尔球' });
  }
}

function drawPotential(ctx, S, now) {
  const lg = S.lagrange;
  if (!lg || S.blend < 0.5) return;
  updatePotential(S);
  const H = TBR.heat;
  const fade = TB.smoothstep((S.blend - 0.5) / 0.45);
  if (!H.cv) return;
  ctx.save();
  ctx.globalAlpha = 0.92 * fade;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(H.cv, 0, 0, S.W, S.H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade;
  for (const c of H.contours) {
    ctx.strokeStyle = 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + c.a + ')';
    ctx.lineWidth = c.lw;
    ctx.stroke(c.path);
  }
  /* 希尔球虚线圆 */
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 1.1;
  for (const h of H.hills) {
    const p = TBR.frameToScreen(S, h.x, 0, _tmpA);
    const rp = h.r * S.zoom;
    if (rp < 10 || rp > 3000) continue;
    ctx.strokeStyle = 'rgba(140,220,255,0.42)';
    ctx.beginPath(); ctx.arc(p[0], p[1], rp, 0, TB.TAU); ctx.stroke();
    if (rp > 34) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.font = '600 10px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = 'rgba(160,225,255,0.72)';
      ctx.textAlign = 'center';
      ctx.fillText(h.label, p[0], p[1] - rp - 6);
      ctx.restore();
    }
  }
  ctx.restore();
}

/* ------------------------------ 轨迹飘带 ------------------------------ */
function hueColor(hue, alpha, light) {
  return 'hsla(' + hue.toFixed(0) + ',95%,' + (light || 62) + '%,' + alpha.toFixed(3) + ')';
}

function drawTrails(ctx, S, world, now) {
  const bodies = world.bodies;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  /* 示踪粒子：整条路径单次描边 */
  for (let bi = 0; bi < bodies.length; bi++) {
    const b = bodies[bi];
    if (b.kind !== 1 || !b.trailMax) continue;
    const tr = b.trail;
    const n = tr.length / 3;
    if (n < 2) continue;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const sp = TBR.worldToScreen(S, tr[i * 3], tr[i * 3 + 1], _tmpA);
      if (!started) { ctx.moveTo(sp[0], sp[1]); started = true; } else ctx.lineTo(sp[0], sp[1]);
    }
    const hue = tr[(n - 1) * 3 + 2];
    const lw = TB.clamp(b.R * S.zoom * 0.55, 0.6, 2.4) * (b.tag === 'frag' ? 1.5 : 1.0);
    ctx.strokeStyle = hueColor(hue, b.tag === 'frag' ? 0.62 : 0.46, b.tag === 'frag' ? 58 : 64);
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  /* 有限质量天体：按速度着色的渐变飘带（逐段渐变宽度与透明度） */
  for (let bi = 0; bi < bodies.length; bi++) {
    const b = bodies[bi];
    if (b.kind !== 0 || !b.trailMax) continue;
    const tr = b.trail;
    const n = tr.length / 3;
    if (n < 2) continue;
    let prev = TBR.worldToScreen(S, tr[0], tr[1], [0, 0]);
    for (let i = 1; i < n; i++) {
      const cur = TBR.worldToScreen(S, tr[i * 3], tr[i * 3 + 1], [0, 0]);
      const u = i / (n - 1);
      const hue = tr[i * 3 + 2];
      const a = Math.pow(u, 1.6) * 0.88;
      ctx.strokeStyle = hueColor(hue, a, 60);
      ctx.lineWidth = (0.55 + 2.6 * Math.pow(u, 1.5)) * (b.tag === 'probe' ? 1.15 : 1.0);
      ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(cur[0], cur[1]); ctx.stroke();
      prev = cur;
    }
  }
  ctx.restore();
}

/* ------------------------------ 天体绘制 ------------------------------ */
function drawMassive(ctx, S, b, now) {
  const p = TBR.worldToScreen(S, b.x, b.y, _tmpA);
  const sx = p[0], sy = p[1];
  if (sx < -420 || sx > S.W + 420 || sy < -420 || sy > S.H + 420) return;
  const Rpx = Math.max(1.8, b.R * S.zoom);
  const col = b.col;
  const rgb = col[0] + ',' + col[1] + ',' + col[2];
  const glow = TBR.getSprite('glow', col);
  const core = TBR.getSprite('core', col);
  const flare = TBR.getSprite('flare', col);
  const pulse = b._pulse ? Math.max(0, 1 - (S.now - b._pulse) / 900) : 0;
  const gd = Math.max(30, Rpx * (7.2 + b.glow * 2.4) * (1 + pulse * 0.6));
  const cd = Math.max(6.5, Rpx * 2.5 * (1 + pulse * 0.25));
  ctx.globalAlpha = 0.95;
  ctx.drawImage(glow, sx - gd / 2, sy - gd / 2, gd, gd);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate((b.id * 1.31) % 6.28 + now * 0.000035 * ((b.id % 7) - 3));
  const fd = cd * (5.8 + b.glow);
  ctx.globalAlpha = 0.5 + pulse * 0.4;
  ctx.drawImage(flare, -fd / 2, -fd / 2, fd, fd);
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.drawImage(core, sx - cd / 2, sy - cd / 2, cd, cd);
}

function drawTracer(ctx, S, b, now) {
  const p = TBR.worldToScreen(S, b.x, b.y, _tmpB);
  const sx = p[0], sy = p[1];
  if (sx < -40 || sx > S.W + 40 || sy < -40 || sy > S.H + 40) return;
  const Rpx = Math.max(0.7, b.R * S.zoom);
  const size = Math.max(6, Rpx * 5.4) * (0.85 + (b.glow === undefined ? 0.6 : b.glow) * 0.7);
  const glow = TBR.getSprite('glow', b.col);
  const core = TBR.getSprite('core', b.col);
  const ph = b.seedPhase === undefined ? b.id * 0.7 : b.seedPhase;
  const tw = 0.72 + 0.28 * Math.sin(now * 0.003 * (0.6 + (b.id % 7) * 0.17) + ph);
  ctx.globalAlpha = tw;
  ctx.drawImage(glow, sx - size / 2, sy - size / 2, size, size);
  const cs = Math.max(2.2, size * 0.34);
  ctx.globalAlpha = 0.9 * tw;
  ctx.drawImage(core, sx - cs / 2, sy - cs / 2, cs, cs);
}

/* ------------------------------ 箭头绘制 ------------------------------ */
function drawArrow(ctx, x0, y0, vx, vy, lenPx, color, width, label, dashed) {
  const mag = Math.hypot(vx, vy);
  if (!(mag > 1e-12) || lenPx < 2) return;
  const ux = vx / mag, uy = vy / mag;
  const x1 = x0 + ux * lenPx, y1 = y0 + uy * lenPx;
  const head = Math.min(11, Math.max(5, lenPx * 0.16));
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width || 2;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * head * 0.6, y1 - uy * head * 0.6); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.48, y1 - uy * head + ux * head * 0.48);
  ctx.lineTo(x1 - ux * head + uy * head * 0.48, y1 - uy * head - ux * head * 0.48);
  ctx.closePath(); ctx.fill();
  if (label) {
    ctx.font = '700 11px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x1 + ux * 8 - 4, y1 + uy * 8 - 4);
  }
  ctx.restore();
}

/* ------------------------------ 主绘制入口 ------------------------------ */
TBR.draw = function (S, now, dtReal) {
  const ctx = S.ctx, W = S.W, H = S.H;
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  /* 1. 背景 */
  TBR.buildNebula(W, H);
  ctx.drawImage(TBR.nebula, 0, 0, W, H);
  const bgGlow = ctx.createRadialGradient(W * 0.5, H * 0.52, 0, W * 0.5, H * 0.52, Math.max(W, H) * 0.72);
  bgGlow.addColorStop(0, 'rgba(18,32,84,0.20)');
  bgGlow.addColorStop(0.55, 'rgba(8,14,40,0.06)');
  bgGlow.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = bgGlow; ctx.fillRect(0, 0, W, H);

  /* 2. 多层视差星场 */
  if (S.toggles.stars) drawStarfield(ctx, S, now);

  /* 3. 共转系有效势热力图 + 等势线 */
  if (S.toggles.contours) drawPotential(ctx, S, now);

  const world = S.worlds[S.active];
  const bodies = world.bodies;

  /* 4. 轨迹 */
  if (S.toggles.trails) drawTrails(ctx, S, world, now);

  /* 5. 示踪粒子 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 1) continue;
    drawTracer(ctx, S, b, now);
  }
  ctx.restore();

  /* 6. 有限质量天体 + 洛希极限警示圈 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) continue;
    drawMassive(ctx, S, b, now);
  }
  ctx.restore();

  drawRocheRing(ctx, S, world, bodies, now);

  /* 7. 矢量箭头 */
  if (S.toggles.vectors) drawVectors(ctx, S, world, bodies);

  /* 8. 聚焦 / 悬停高亮环 */
  drawSelection(ctx, S, world, bodies, now);

  /* 9. 弹弓发射预览 */
  if (S.drag && S.drag.mode === 'slingshot') drawSlingGizmo(ctx, S, now);

  /* 10. 拉格朗日点标记 */
  drawLagrangeMarkers(ctx, S, now);

  /* 11. 引力弹弓速度对比叠加 */
  drawAssistOverlay(ctx, S, world, now);

  /* 12. 视觉效果（并合 / 碎裂 / 发射 光环与火花） */
  drawEffects(ctx, S, now, dtReal);

  /* 13. 天体标签（特殊标注 / 悬停） */
  drawLabels(ctx, S, world, bodies);
};

/* 通过 id 查找天体（world.byId 为 Map） */
function worldBody(world, id) {
  if (!world || !world.byId || id === null || id === undefined) return null;
  return world.byId.get(id) || null;
}

/* ------------------------------ 洛希极限警示圈 ------------------------------ */
function drawRocheRing(ctx, S, world, bodies, now) {
  const r = world.roche;
  if (!r) return;
  const big = worldBody(world, r.bigId);
  if (!big) return;
  const p = TBR.worldToScreen(S, big.x, big.y, _tmpA);
  const rp = r.dR * S.zoom;
  if (rp < 8 || rp > 2600) return;
  const ratio = r.d / r.dR;
  const hot = TB.clamp((1.7 - ratio) / 0.7, 0, 1);
  const rr = 255, gg = Math.round(186 - hot * 108), bb = Math.round(74 - hot * 22);
  const pulse = ratio < 1.25 ? (0.55 + 0.45 * Math.sin(now * 0.014)) : 0.75;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(p[0], p[1], Math.max(0, rp * 0.82), p[0], p[1], rp * 1.12);
  grd.addColorStop(0, 'rgba(' + rr + ',' + gg + ',' + bb + ',0)');
  grd.addColorStop(0.72, 'rgba(' + rr + ',' + gg + ',' + bb + ',' + (0.05 + 0.10 * hot) + ')');
  grd.addColorStop(1, 'rgba(' + rr + ',' + gg + ',' + bb + ',0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(p[0], p[1], rp * 1.12, 0, TB.TAU); ctx.fill();
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = -now * 0.012;
  ctx.lineWidth = 1.6 + hot * 0.9;
  ctx.strokeStyle = 'rgba(' + rr + ',' + gg + ',' + bb + ',' + (pulse * (0.4 + 0.55 * hot)).toFixed(3) + ')';
  ctx.shadowColor = 'rgba(' + rr + ',' + gg + ',' + bb + ',0.8)';
  ctx.shadowBlur = 10 + 8 * hot;
  ctx.beginPath(); ctx.arc(p[0], p[1], rp, 0, TB.TAU); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.font = '700 10px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(' + rr + ',' + gg + ',' + bb + ',' + (0.55 + 0.4 * hot) + ')';
  ctx.fillText('洛希极限  d/d_R = ' + ratio.toFixed(2), p[0], p[1] - rp - 6);
  ctx.restore();
}

/* ------------------------------ 速度 / 加速度矢量 ------------------------------ */
function drawVectors(ctx, S, world, bodies) {
  const G = TB.G, eps2 = S.softening * S.softening;
  /* 参考尺度：场景典型速度与当前最大加速度 */
  let amax = 0;
  const acc = [];
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) { acc.push(0); continue; }
    let ax = 0, ay = 0;
    for (let j = 0; j < bodies.length; j++) {
      const o = bodies[j];
      if (j === i || o.kind !== 0) continue;
      const dx = o.x - b.x, dy = o.y - b.y;
      const r2 = dx * dx + dy * dy + eps2 + 1e-12;
      const inv = G * o.m / (r2 * Math.sqrt(r2));
      ax += dx * inv; ay += dy * inv;
    }
    const am = Math.hypot(ax, ay);
    acc.push({ ax, ay, am });
    if (am > amax) amax = am;
  }
  if (amax <= 0) amax = 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) continue;
    const p = TBR.worldToScreen(S, b.x, b.y, _tmpA);
    if (p[0] < -60 || p[0] > S.W + 60 || p[1] < -60 || p[1] > S.H + 60) continue;
    const v = Math.hypot(b.vx, b.vy);
    const lv = TB.clamp(v / S.vRef, 0, 2.2) * 64;
    drawArrow(ctx, p[0], p[1], b.vx, b.vy, lv, 'rgba(112,228,255,0.85)', 1.8, 'v');
    const a = acc[i];
    if (a && a.am > 0) {
      const la = TB.clamp(a.am / amax, 0.05, 1) * 58;
      drawArrow(ctx, p[0], p[1], a.ax, a.ay, la, 'rgba(255,176,96,0.85)', 1.8, 'a');
    }
  }
  ctx.restore();
}

/* ------------------------------ 选择 / 悬停 ------------------------------ */
function drawSelection(ctx, S, world, bodies, now) {
  ctx.save();
  const pulse = 0.55 + 0.45 * Math.sin(now * 0.005);
  if (S.focusId !== null && S.focusId !== undefined) {
    const b = worldBody(world, S.focusId);
    if (b) {
      const p = TBR.worldToScreen(S, b.x, b.y, _tmpA);
      const r = Math.max(18, b.R * S.zoom * 3.4 + 10);
      ctx.strokeStyle = 'rgba(120,235,255,' + (0.5 + 0.35 * pulse).toFixed(3) + ')';
      ctx.lineWidth = 1.4; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -now * 0.02;
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TB.TAU); ctx.stroke();
      ctx.setLineDash([]);
      // 四角括号
      for (let k = 0; k < 4; k++) {
        const ang = k * Math.PI / 2 + Math.PI / 4;
        const cx = p[0] + Math.cos(ang) * r, cy = p[1] + Math.sin(ang) * r;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, ang - 0.16, ang + 0.16); ctx.strokeStyle = 'rgba(160,245,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }
  if (S.hoverBodyId !== null && S.hoverBodyId !== undefined && S.hoverBodyId !== S.focusId) {
    const b = worldBody(world, S.hoverBodyId);
    if (b) {
      const p = TBR.worldToScreen(S, b.x, b.y, _tmpA);
      const r = Math.max(15, b.R * S.zoom * 3.0 + 8);
      ctx.strokeStyle = 'rgba(180,230,255,0.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TB.TAU); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------ 弹弓发射预览 ------------------------------ */
function drawSlingGizmo(ctx, S, now) {
  const d = S.drag;
  const x0 = d.sx0, y0 = d.sy0, x1 = d.sx1, y1 = d.sy1;
  const vfx = d.vFrame[0], vfy = d.vFrame[1];
  const speed = Math.hypot(vfx, vfy);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  /* 预测轨迹（虚线） */
  if (d.pred && d.pred.length >= 4) {
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -now * 0.02;
    const n = d.pred.length / 2;
    const grd = ctx.createLinearGradient(x0, y0, x0 + (d.pred[(n - 1) * 2] - d.pred[0]) * 1, y0);
    grd.addColorStop(0, 'rgba(140,240,255,0.85)');
    grd.addColorStop(1, 'rgba(255,190,110,0.35)');
    ctx.strokeStyle = 'rgba(140,240,255,0.72)';
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const wx = d.pred[i * 2], wy = d.pred[i * 2 + 1];
      const sp = TBR.worldToScreen(S, wx, wy, _tmpA);
      if (!started) { ctx.moveTo(sp[0], sp[1]); started = true; } else ctx.lineTo(sp[0], sp[1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    /* 末端小圆点 */
    const ep = TBR.worldToScreen(S, d.pred[(n - 1) * 2], d.pred[(n - 1) * 2 + 1], _tmpA);
    ctx.fillStyle = 'rgba(255,196,120,0.55)';
    ctx.beginPath(); ctx.arc(ep[0], ep[1], 2.5, 0, TB.TAU); ctx.fill();
  }

  /* 拖拽反向拉伸线 */
  ctx.strokeStyle = 'rgba(170,210,255,0.38)';
  ctx.lineWidth = 1.4; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.setLineDash([]);

  /* 发射点预览天体 */
  const col = S.launch.col;
  const Rpx = Math.max(5, S.launch.radius * S.zoom);
  const glow = TBR.getSprite('glow', col);
  const gd = Math.max(26, Rpx * 9);
  ctx.globalAlpha = 0.95;
  ctx.drawImage(glow, x0 - gd / 2, y0 - gd / 2, gd, gd);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x0, y0, Rpx, 0, TB.TAU); ctx.stroke();

  /* 速度箭头 */
  const len = TB.clamp(speed * 78, 14, 160);
  drawArrow(ctx, x0, y0, vfx, vfy, len, 'rgba(255,196,110,0.95)', 2.4, '');
  ctx.font = '700 11px "Cascadia Mono","Consolas","PingFang SC",monospace';
  ctx.fillStyle = 'rgba(255,225,170,0.95)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  const tipX = x0 + (speed > 1e-9 ? vfx / speed : 0) * (len + 14);
  const tipY = y0 + (speed > 1e-9 ? vfy / speed : 0) * (len + 14);
  ctx.fillText('v = ' + speed.toFixed(2) + '  松开注入', tipX, tipY);
  ctx.restore();
}

/* ------------------------------ 拉格朗日点标记 ------------------------------ */
function drawLagrangeMarkers(ctx, S, now) {
  S.lHits = [];
  const lg = S.lagrange;
  if (!lg || S.blend < 0.9) return;
  const fade = TB.smoothstep((S.blend - 0.9) / 0.1);
  ctx.save();
  ctx.globalAlpha = fade;
  for (const p of lg.points) {
    const sp = TBR.frameToScreen(S, p.x, p.y, _tmpA);
    const sx = sp[0], sy = sp[1];
    if (sx < -40 || sx > S.W + 40 || sy < -40 || sy > S.H + 40) continue;
    S.lHits.push({ name: p.name, sx: sx, sy: sy });
    const hover = S.hoverL === p.name;
    const open = S.popup && S.popup.name === p.name;
    const col = p.kind === 'collinear' ? [255, 204, 122] : [124, 232, 255];
    const R = (hover || open) ? 9.5 : 6.5;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (hover || open ? 0.98 : 0.82) + ')';
    ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.20)';
    ctx.lineWidth = hover || open ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -R); ctx.lineTo(R, 0); ctx.lineTo(0, R); ctx.lineTo(-R, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TB.TAU);
    ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',1)'; ctx.fill();
    if (open) {
      ctx.beginPath(); ctx.arc(0, 0, 15 + 3 * Math.sin(now * 0.006), 0, TB.TAU);
      ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.restore();
    ctx.font = '800 12px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,14,32,0.72)';
    const tw = ctx.measureText(p.name).width;
    ctx.fillRect(sx + 11, sy - 18, tw + 10, 16);
    ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',1)';
    ctx.fillText(p.name, sx + 16, sy - 9.5);
  }
  ctx.restore();
}

/* ------------------------------ 引力弹弓叠加 ------------------------------ */
function drawAssistOverlay(ctx, S, world, now) {
  const a = world.assist;
  if (!a) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pxPerV = 74;
  if (a.peri) {
    const p = TBR.worldToScreen(S, a.peri.x, a.peri.y, _tmpA);
    /* 入射速度矢量（白，虚线）：相遇前的日心速度 */
    const spIn = Math.hypot(a.vIn[0], a.vIn[1]);
    const l0 = TB.clamp(spIn * 74, 20, 120);
    drawArrow(ctx, p[0], p[1], a.vIn[0], a.vIn[1], l0, 'rgba(235,244,255,0.88)', 2, 'v 入 ' + spIn.toFixed(2), true);
    if (a.phase === 'done') {
      const spOut = Math.hypot(a.vOut[0], a.vOut[1]);
      const l1 = TB.clamp(spOut * 74, 20, 150);
      drawArrow(ctx, p[0], p[1], a.vOut[0], a.vOut[1], l1, 'rgba(120,236,255,0.98)', 2.6, 'v 出 ' + spOut.toFixed(2), false);
      /* 偏转角弧线 */
      const a0 = Math.atan2(a.vIn[1], a.vIn[0]), a1 = Math.atan2(a.vOut[1], a.vOut[0]);
      let diff = a1 - a0;
      while (diff > Math.PI) diff -= TB.TAU; while (diff < -Math.PI) diff += TB.TAU;
      const r = 34;
      ctx.strokeStyle = 'rgba(255,206,120,0.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(p[0], p[1], r, a0, a0 + diff, diff < 0); ctx.stroke();
      const mid = a0 + diff * 0.5;
      ctx.font = '700 11px "Cascadia Mono","Consolas",monospace';
      ctx.fillStyle = 'rgba(255,214,140,0.95)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Δθ ' + Math.abs(a.deflect).toFixed(0) + '°', p[0] + Math.cos(mid) * (r + 26), p[1] + Math.sin(mid) * (r + 26));
      /* 近日点十字 */
      ctx.strokeStyle = 'rgba(255,220,150,0.75)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p[0] - 5, p[1]); ctx.lineTo(p[0] + 5, p[1]); ctx.moveTo(p[0], p[1] - 5); ctx.lineTo(p[0], p[1] + 5); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------ 特效（光环 + 火花） ------------------------------ */
TBR.spawnFX = function (S, kind, wx, wy, col, strength) {
  const now = S.now;
  const k = strength || 1;
  const fxs = { kind: kind, wx: wx, wy: wy, t0: now, dur: kind === 'burst' ? 1400 : 900, col: col, k: k, sparks: [] };
  if (kind === 'burst' || kind === 'merge' || kind === 'launch') {
    const n = kind === 'burst' ? 42 : (kind === 'merge' ? 26 : 12);
    const rng = TB.rng((Math.floor(now * 13) ^ (Math.floor(wx * 997) * 31 + Math.floor(wy * 991))) >>> 0 || 7);
    for (let i = 0; i < n; i++) {
      const ang = rng() * TB.TAU;
      const sp = (40 + rng() * 190) * k * (kind === 'launch' ? 0.5 : 1);
      const c2 = kind === 'burst' ? (rng() < 0.5 ? [255, 180, 96] : [255, 110, 70]) : (kind === 'merge' ? [255, 226, 170] : col);
      fxs.sparks.push({ vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 1.2 + rng() * 2.2, col: c2 });
    }
  }
  S.fx.push(fxs);
  if (S.fx.length > 24) S.fx.shift();
};

function drawEffects(ctx, S, now, dtReal) {
  if (!S.fx.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = S.fx.length - 1; i >= 0; i--) {
    const fx = S.fx[i];
    const age = now - fx.t0;
    if (age > fx.dur) { S.fx.splice(i, 1); continue; }
    const u = age / fx.dur;
    const p = TBR.worldToScreen(S, fx.wx, fx.wy, _tmpA);
    const ease = 1 - Math.pow(1 - u, 3);
    const c = fx.col;
    const alpha = Math.pow(1 - u, 1.6);
    /* 冲击环 */
    const R = (fx.kind === 'burst' ? 16 + 120 * ease * fx.k : (fx.kind === 'merge' ? 10 + 84 * ease * fx.k : 8 + 46 * ease)) * 1.0;
    ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (alpha * 0.85).toFixed(3) + ')';
    ctx.lineWidth = (fx.kind === 'burst' ? 3.2 : 2) * (1 - u * 0.6);
    ctx.shadowColor = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.9)';
    ctx.shadowBlur = 14 * (1 - u);
    ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(0.5, R), 0, TB.TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    if (fx.kind === 'burst') {
      const R2 = 6 + 58 * ease * fx.k;
      ctx.strokeStyle = 'rgba(255,244,220,' + (alpha * 0.6).toFixed(3) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(0.5, R2), 0, TB.TAU); ctx.stroke();
    }
    /* 火花 */
    const tsec = age / 1000;
    for (let j = 0; j < fx.sparks.length; j++) {
      const sp = fx.sparks[j];
      const dist = 1 - Math.exp(-tsec * 3.2);
      const x = p[0] + sp.vx * dist / 3.2, y = p[1] + sp.vy * dist / 3.2;
      const sa = alpha;
      ctx.fillStyle = 'rgba(' + sp.col[0] + ',' + sp.col[1] + ',' + sp.col[2] + ',' + sa.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, sp.r * (0.6 + 0.4 * (1 - u)), 0, TB.TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------ 标签 ------------------------------ */
const SPECIAL_TAGS = { probe: 1, assistPlanet: 1, moon: 1, core: 1, star: 0 };
function drawLabels(ctx, S, world, bodies) {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) continue;
    const special = (b.tag === 'probe' || b.tag === 'assistPlanet' || b.tag === 'moon' || b.tag === 'core' || (b.tag === 'star' && S.scene.id === 'roche'));
    const hovered = S.hoverBodyId === b.id || S.focusId === b.id;
    if (!special && !hovered) continue;
    const p = TBR.worldToScreen(S, b.x, b.y, _tmpA);
    if (p[0] < -40 || p[0] > S.W + 40 || p[1] < -40 || p[1] > S.H + 40) continue;
    const rpx = Math.max(10, b.R * S.zoom * 1.2 + 12);
    const label = b.name;
    ctx.font = '600 11px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(label).width;
    const ly = p[1] + rpx + 6;
    ctx.fillStyle = 'rgba(6,10,26,0.58)';
    ctx.fillRect(p[0] - tw / 2 - 5, ly - 2, tw + 10, 16);
    ctx.fillStyle = 'rgba(214,236,255,' + (hovered ? 0.98 : 0.78) + ')';
    ctx.fillText(label, p[0], ly);
  }
  ctx.restore();
}
