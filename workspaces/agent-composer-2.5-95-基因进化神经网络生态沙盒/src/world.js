// ───────────────────────── 生态世界：地形、湖泊、植物、岩石、季节、事件 ─────────────────────────
const S = {
  ready: false,
  seed: 'evo-2026',
  W: CFG.WORLD_W,
  H: 1350,
  rng: mulberry32(1),
  simRng: mulberry32(2),
  simTime: 0,
  world: null,
  plants: [],
  rocks: [],
  creatures: [],
  particles: [],
  floaters: [],
  coldZones: [],
  blooms: [],
  weather: { snow: [], rain: [] },
  events: { foodRain: { t: 0, dur: 0 }, iceAge: { t: 0, dur: 0 } },
  iceStrength: 0,
  params: { mutation: 1, growth: 1, metabolism: 1 },
  lineage: { nodes: [], byId: new Map(), nextUid: 1, nextFam: 1, nextPlantId: 1, counters: { herb: 0, carn: 0 } },
  series: { t: [], plant: [], herb: [], carn: [] },
  sampleAcc: 0,
  growthDebt: 0,
  rainDebt: 0,
  witherDebt: 0,
  rockSeq: 1,
  stats: { births: 0, deathsStarve: 0, deathsPredation: 0, deathsAge: 0, deathsCold: 0, killsTotal: 0 }
};

// ───────── 地形生成 ─────────
function computeWorldHeight(vw, vh) {
  const ratio = clamp(vh / Math.max(1, vw), 0.52, 0.9);
  return Math.round(clamp(CFG.WORLD_W * ratio, 1120, 1560));
}

function makeLakes(seedNum, W, H, rng) {
  function makeLake(cx, cy, rx, ry, lobes, n) {
    const ellipses = [{ cx, cy, rx, ry }];
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * TAU + rng() * 0.9;
      const d = 0.55 + rng() * 0.22;
      ellipses.push({
        cx: cx + Math.cos(a) * rx * d,
        cy: cy + Math.sin(a) * ry * d,
        rx: rx * (0.42 + rng() * 0.24),
        ry: ry * (0.42 + rng() * 0.24)
      });
    }
    return { cx, cy, rx, ry, ellipses, n };
  }
  const s = seedNum & 0xffff;
  const jx = ((s % 97) / 97 - 0.5) * 0.035, jy = (((s >> 5) % 89) / 89 - 0.5) * 0.035;
  return [
    makeLake(0.305 * W + jx * W, 0.42 * H + jy * H, 0.098 * W, 0.105 * H, 5, 1),
    makeLake(0.695 * W - jy * W, 0.555 * H - jx * H, 0.102 * W, 0.10 * H, 5, 2),
    makeLake(0.525 * W + jy * W, 0.235 * H + jx * H, 0.048 * W, 0.062 * H, 2, 3)
  ];
}

function waterAnalytic(world, x, y) {
  if (x < 30 || y < 30 || x > world.W - 30 || y > world.H - 30) return false;
  const warp = (fbm(x * 0.0065, y * 0.0065, world.seedNum + 31, 2) - 0.5) * 0.34;
  for (const lake of world.lakes) {
    for (const e of lake.ellipses) {
      const dx = (x - e.cx) / e.rx, dy = (y - e.cy) / e.ry;
      if (dx * dx + dy * dy < 1 + warp) return true;
    }
  }
  return false;
}

function lakeQMin(world, x, y) {
  let qmin = 99;
  for (const lake of world.lakes) {
    for (const e of lake.ellipses) {
      const dx = (x - e.cx) / e.rx, dy = (y - e.cy) / e.ry;
      const q = dx * dx + dy * dy;
      if (q < qmin) qmin = q;
    }
  }
  return qmin;
}

function fertAnalytic(world, x, y) {
  const raw = fbm(x * 0.00205, y * 0.00205, world.seedNum + 11, 4);
  const patch = fbm(x * 0.0042 + 37.7, y * 0.0042 - 12.1, world.seedNum + 53, 3);
  let f = smoothstep(0.30, 0.70, raw) * 0.78 + smoothstep(0.42, 0.74, patch) * 0.34;
  // 湖畔湿润带更肥沃
  const q = lakeQMin(world, x, y);
  if (q > 0.995 && q < 2.0) f += 0.18 * (1 - (Math.sqrt(q) - 1) / 1.0);
  return clamp(f, 0, 1);
}

function buildWorld(seedStr, W, H) {
  const seedNum = hashStr(String(seedStr));
  const rng = mulberry32(seedNum ^ 0x9e3779b9);
  const world = { W, H, seedNum, lakes: null, terrain: null };
  world.lakes = makeLakes(seedNum, W, H, rng);
  const wCell = 24, wCols = Math.ceil(W / wCell), wRows = Math.ceil(H / wCell);
  const water = new Uint8Array(wCols * wRows);
  for (let cy = 0; cy < wRows; cy++) for (let cx = 0; cx < wCols; cx++) {
    if (waterAnalytic(world, (cx + 0.5) * wCell, (cy + 0.5) * wCell)) water[cy * wCols + cx] = 1;
  }
  const cell = CFG.PLANT_CELL, cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
  const fert = new Float32Array(cols * rows);
  const baseCap = new Float32Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = (cx + 0.5) * cell, y = (cy + 0.5) * cell;
    let f = 0;
    if (!waterCheckRaw(world, water, wCols, wRows, wCell, x, y)) f = fertAnalytic(world, x, y);
    fert[cy * cols + cx] = f;
    baseCap[cy * cols + cx] = f > 0.27 ? Math.max(1, Math.floor(0.8 + f * 3.6)) : 0;
  }
  world.wCell = wCell; world.wCols = wCols; world.wRows = wRows; world.water = water;
  world.cell = cell; world.cols = cols; world.rows = rows;
  world.fert = fert; world.baseCap = baseCap; world.boost = new Float32Array(cols * rows);
  world.occ = new Int16Array(cols * rows);
  S.world = world; // renderTerrain 内的 isWater / fertAt 依赖全局世界引用
  world.terrain = renderTerrain(world, rng);
  return world;
}

function waterCheckRaw(world, water, wCols, wRows, wCell, x, y) {
  const cx = Math.floor(x / wCell), cy = Math.floor(y / wCell);
  if (cx < 0 || cy < 0 || cx >= wCols || cy >= wRows) return true;
  return water[cy * wCols + cx] === 1;
}

function isWater(x, y) {
  return waterCheckRaw(S.world, S.world.water, S.world.wCols, S.world.wRows, S.world.wCell, x, y);
}
function fertAt(x, y) {
  const w = S.world;
  if (!w) return 0;
  const cx = clamp(Math.floor(x / w.cell), 0, w.cols - 1), cy = clamp(Math.floor(y / w.cell), 0, w.rows - 1);
  return w.fert[cy * w.cols + cx];
}
function cellIndex(x, y) {
  const w = S.world;
  const cx = clamp(Math.floor(x / w.cell), 0, w.cols - 1), cy = clamp(Math.floor(y / w.cell), 0, w.rows - 1);
  return cy * w.cols + cx;
}

// ───────── 地形绘制（半分辨率像素材质 + 全分辨率细节） ─────────
function renderTerrain(world, rng) {
  const W = world.W, H = world.H;
  const half = document.createElement('canvas');
  const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
  half.width = hw; half.height = hh;
  const hctx = half.getContext('2d');
  const img = hctx.createImageData(hw, hh);
  const data = img.data;
  const sd = world.seedNum;
  for (let y = 0; y < hh; y++) {
    const wy = y * 2 + 1;
    for (let x = 0; x < hw; x++) {
      const wx = x * 2 + 1;
      const idx = (y * hw + x) * 4;
      // 先算到湖心的最小归一化距离，只有近湖像素才做噪声扰动与岸线
      let q = 99;
      for (const lake of world.lakes) {
        for (const e of lake.ellipses) {
          const dx = (wx - e.cx) / e.rx, dy = (wy - e.cy) / e.ry;
          const qq = dx * dx + dy * dy;
          if (qq < q) q = qq;
        }
      }
      let warp = 0;
      if (q < 1.4) warp = (fbm(wx * 0.0065, wy * 0.0065, sd + 31, 2) - 0.5) * 0.36;
      const inside = (wx > 30 && wy > 30 && wx < W - 30 && wy < H - 30) && q < 1 + warp;
      let r, g, b;
      if (inside) {
        // 湖水：浅滩碧绿 → 湖心深青
        const depth = clamp01((1 + warp - q) / 0.92);
        const sd2 = Math.pow(depth, 0.72);
        const wave = fbm(wx * 0.012, wy * 0.012, sd + 71, 2);
        const n = (wave - 0.5) * 20;
        r = lerp(96, 8, sd2) + n * 0.45;
        g = lerp(168, 54, sd2) + n * 0.9;
        b = lerp(152, 82, sd2) + n * 1.1;
        if (depth < 0.055) {
          const k = 1 - depth / 0.055;
          r = lerp(r, 176, 0.5 * k); g = lerp(g, 190, 0.38 * k); b = lerp(b, 150, 0.3 * k);
        }
        // 湖面柔光（左上方受光）
        const light = clamp01(1 - Math.hypot((wx - (world.lakes[0].cx - 120)) / 520, (wy - (world.lakes[0].cy - 90)) / 300)) * 0.10;
        r += 120 * light; g += 150 * light; b += 150 * light;
      } else {
        const f = fertAnalytic(world, wx, wy);
        const shore = q < 1 + warp + 0.16 ? clamp01(1 - (q - (1 + warp)) / 0.16) : 0;
        const n1 = fbm(wx * 0.009, wy * 0.009, sd + 13, 3);
        const n2 = fbm(wx * 0.032, wy * 0.032, sd + 29, 2);
        const dapple = fbm(wx * 0.0034 + 9.1, wy * 0.0034 - 4.7, sd + 89, 2);
        const speck = hash2(x, y, sd + 7) - 0.5;
        // 低肥力：深苔土；高肥力：饱满翠绿草甸
        let br = lerp(34, 56, f), bg = lerp(54, 114, f), bb = lerp(38, 60, f);
        br += (n1 - 0.5) * 24; bg += (n1 - 0.5) * 30; bb += (n2 - 0.5) * 10;
        const dl = (dapple - 0.5) * 26; br += dl * 0.8; bg += dl; bb += dl * 0.4;
        // 偏金黄的沃土草甸
        const meadow = smoothstep(0.5, 0.76, f) * smoothstep(0.42, 0.68, n1);
        br = lerp(br, 122, meadow * 0.44); bg = lerp(bg, 132, meadow * 0.34); bb = lerp(bb, 52, meadow * 0.4);
        // 近岸湿润带
        if (shore > 0) {
          br = lerp(br, 138, shore * 0.66); bg = lerp(bg, 132, shore * 0.55); bb = lerp(bb, 96, shore * 0.6);
        }
        // 等高线式细纹
        const band = (f * 9 + n1 * 2.4) % 1;
        if (band < 0.07) { const k = 1 - band / 0.07; bg += 13 * k; bb += 7 * k; br += 4 * k; }
        r = br + speck * 15; g = bg + speck * 17; b = bb + speck * 10;
        const edge = Math.min(wx, wy, W - wx, H - wy);
        if (edge < 90) { const k = 0.72 + 0.28 * (edge / 90); r *= k; g *= k; b *= k; }
      }
      data[idx] = clamp(r, 0, 255);
      data[idx + 1] = clamp(g, 0, 255);
      data[idx + 2] = clamp(b, 0, 255);
      data[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);

  const cvs = document.createElement('canvas');
  cvs.width = W; cvs.height = H;
  const ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(half, 0, 0, hw, hh, 0, 0, W, H);

  // 全分辨率细节：草簇、高光、野花、岸线、水面纹理
  const trng = mulberry32(sd ^ 0x51ed270b);
  ctx.lineCap = 'round';
  for (let i = 0; i < 1900; i++) {
    const x = trng() * W, y = trng() * H;
    if (isWater(x, y)) continue;
    const f = fertAt(x, y);
    if (f < 0.22) continue;
    const cnt = 2 + Math.floor(f * 3);
    const len = 3 + f * 6 + trng() * 3;
    ctx.strokeStyle = `rgba(${118 + Math.floor(trng() * 46)},${178 + Math.floor(trng() * 48)},${88 + Math.floor(trng() * 34)},${0.12 + f * 0.24})`;
    ctx.lineWidth = 1.1;
    for (let k = 0; k < cnt; k++) {
      const a = -Math.PI / 2 + (k - (cnt - 1) / 2) * 0.42 + (trng() - 0.5) * 0.25;
      ctx.beginPath();
      ctx.moveTo(x + (k - cnt / 2) * 1.6, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }
  // 野花（高肥力草甸上的彩色小点）
  const flowerCols = ['rgba(253,230,138,0.75)', 'rgba(255,255,255,0.62)', 'rgba(253,186,196,0.62)', 'rgba(196,181,253,0.6)'];
  for (let i = 0; i < 260; i++) {
    const x = trng() * W, y = trng() * H;
    if (isWater(x, y) || fertAt(x, y) < 0.5) continue;
    const col = flowerCols[Math.floor(trng() * flowerCols.length)];
    const rr = 1.1 + trng() * 1.1;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,170,0.5)';
    ctx.beginPath(); ctx.arc(x, y, rr * 0.42, 0, TAU); ctx.fill();
  }
  // 水面静态纹理：受光渐变与波纹
  for (const lake of world.lakes) {
    ctx.save();
    ctx.beginPath();
    for (const e of lake.ellipses) { ctx.moveTo(e.cx + e.rx, e.cy); ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, TAU); }
    ctx.clip();
    const g = ctx.createRadialGradient(lake.cx - lake.rx * 0.25, lake.cy - lake.ry * 0.3, 10, lake.cx, lake.cy, Math.max(lake.rx, lake.ry) * 1.35);
    g.addColorStop(0, 'rgba(190, 245, 228, 0.18)');
    g.addColorStop(0.5, 'rgba(70, 150, 156, 0.04)');
    g.addColorStop(1, 'rgba(2, 18, 28, 0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(lake.cx - lake.rx * 2.2, lake.cy - lake.ry * 2.2, lake.rx * 4.4, lake.ry * 4.4);
    ctx.strokeStyle = 'rgba(205, 245, 235, 0.11)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 11; i++) {
      const yy = lake.cy - lake.ry * 0.7 + trng() * lake.ry * 1.4;
      const xx = lake.cx - lake.rx * 0.7 + trng() * lake.rx * 1.4;
      const ww = 22 + trng() * 54;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.quadraticCurveTo(xx + ww * 0.5, yy - 3, xx + ww, yy);
      ctx.stroke();
    }
    // 荷叶/浮萍小点
    ctx.fillStyle = 'rgba(64, 130, 92, 0.36)';
    for (let i = 0; i < 16; i++) {
      const a = trng() * TAU, d = trng() * 0.62;
      const px = lake.cx + Math.cos(a) * lake.rx * d, py = lake.cy + Math.sin(a) * lake.ry * d;
      ctx.beginPath(); ctx.ellipse(px, py, 3 + trng() * 4, 2 + trng() * 2.5, trng() * 3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  return cvs;
}

// ───────── 粒子特效 ─────────
function addParticle(p) {
  if (S.particles.length >= CFG.MAX_PARTICLES) S.particles.splice(0, Math.max(1, S.particles.length - CFG.MAX_PARTICLES + 1));
  S.particles.push(p);
}
function ringFx(x, y, rMax, color, lw = 2, dur = 0.55) {
  addParticle({ type: 'ring', x, y, r0: 3, rMax, color, lw, life: dur, maxLife: dur });
}
function sparkBurst(x, y, n, color, speed = 60, size = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = speed * (0.3 + Math.random() * 0.9);
    addParticle({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, size: size * (0.6 + Math.random() * 0.8), life: 0.45 + Math.random() * 0.5, maxLife: 0.95, drag: 2.2 });
  }
}
function addFloater(x, y, text, color) {
  if (S.floaters.length > 24) S.floaters.shift();
  S.floaters.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
}

// ───────── 植物 ─────────
function spawnPlant(x, y, opts = {}) {
  const w = S.world;
  if (!w || S.plants.length >= CFG.MAX_PLANTS) return null;
  if (x < 12 || y < 12 || x > S.W - 12 || y > S.H - 12) return null;
  if (isWater(x, y)) return null;
  const f = fertAt(x, y);
  const ci = cellIndex(x, y);
  const mature = opts.mature !== false;
  const size = opts.size || (0.82 + S.simRng() * 0.42);
  const p = {
    id: S.lineage.nextPlantId++, x, y,
    r: 3.1 * size + (opts.big ? 1.2 : 0),
    energy: (8.6 + S.simRng() * 3.8 + f * 2.6) * size * (opts.big ? 1.3 : 1),
    grow: mature ? 1 : 0.12,
    alive: true, cell: ci, f, phase: S.simRng() * TAU,
    hue: 86 + S.simRng() * 46, wither: 0
  };
  S.plants.push(p);
  w.occ[ci]++;
  return p;
}

function removePlant(p) {
  if (!p.alive) return;
  p.alive = false;
  if (S.world) S.world.occ[p.cell] = Math.max(0, S.world.occ[p.cell] - 1);
}

function randomLandPoint(rng, minFert = 0.35, maxTries = 80) {
  for (let i = 0; i < maxTries; i++) {
    const x = 40 + rng() * (S.W - 80), y = 40 + rng() * (S.H - 80);
    if (isWater(x, y)) continue;
    if (minFert > 0 && fertAt(x, y) < minFert) continue;
    return { x, y };
  }
  return { x: S.W * 0.5, y: S.H * 0.5 };
}

function pickWeightedCell(rng) {
  const w = S.world;
  let total = 0;
  const cols = w.cols, rows = w.rows;
  // 两遍：先算权重和，再抽取（陆地细胞数 ~ 1600，可接受）
  for (let i = 0; i < cols * rows; i++) {
    if (w.baseCap[i] <= 0) continue;
    const cap = w.baseCap[i] + w.boost[i] * 1.6;
    const room = cap - w.occ[i];
    if (room > 0.05) total += w.fert[i] * room;
  }
  if (total <= 0) return -1;
  let r = rng() * total;
  for (let i = 0; i < cols * rows; i++) {
    if (w.baseCap[i] <= 0) continue;
    const cap = w.baseCap[i] + w.boost[i] * 1.6;
    const room = cap - w.occ[i];
    if (room <= 0.05) continue;
    const wgt = w.fert[i] * room;
    r -= wgt;
    if (r <= 0) return i;
  }
  return -1;
}

function naturalSpawnPlant(mature) {
  const w = S.world;
  const ci = pickWeightedCell(S.simRng);
  if (ci < 0) return null;
  const cx = ci % w.cols, cy = (ci / w.cols) | 0;
  const x = (cx + 0.12 + S.simRng() * 0.76) * w.cell;
  const y = (cy + 0.12 + S.simRng() * 0.76) * w.cell;
  if (x < 24 || y < 24 || x > S.W - 24 || y > S.H - 24 || isWater(x, y)) return null;
  return spawnPlant(x, y, { mature: !!mature });
}

// ───────── 岩石 ─────────
function placeRock(x, y, radius) {
  if (!S.world) return { ok: false, reason: 'no-world' };
  if (x < 46 || y < 46 || x > S.W - 46 || y > S.H - 46) return { ok: false, reason: 'bounds' };
  if (isWater(x, y)) return { ok: false, reason: 'water' };
  if (S.rocks.length >= CFG.MAX_ROCKS) return { ok: false, reason: 'max' };
  const r = radius || (22 + S.simRng() * 13);
  // 不能压住已有岩石
  for (const rk of S.rocks) {
    const d = Math.hypot(rk.x - x, rk.y - y);
    if (d < rk.r + r * 0.65) return { ok: false, reason: 'overlap' };
  }
  const verts = [];
  const n = 8 + Math.floor(S.simRng() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (0.8 + S.simRng() * 0.3);
    verts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.86 });
  }
  const rock = { id: S.rockSeq++, x, y, r, verts, rot: S.simRng() * TAU, moss: S.simRng() };
  S.rocks.push(rock);
  ringFx(x, y, r * 1.7, 'rgba(200,215,225,0.5)', 2, 0.45);
  for (let i = 0; i < 8; i++) {
    const a = S.simRng() * TAU;
    sparkBurst(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, 1, 'rgba(180,190,200,0.75)', 45, 2);
  }
  return { ok: true, rock };
}

// ───────── 寒潮 ─────────
function addColdZone(x, y, r = 150, dur = 2.8) {
  const z = { x, y, r, t: 0, dur, power: 1 };
  // 限制同时存在的局地寒潮数量
  if (S.coldZones.length >= 4) S.coldZones.shift();
  S.coldZones.push(z);
  ringFx(x, y, r * 1.05, 'rgba(150,215,255,0.85)', 2.5, 0.7);
  ringFx(x, y, r * 0.6, 'rgba(200,238,255,0.6)', 2, 0.5);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU, d = Math.random() * r;
    addParticle({ type: 'snow', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (Math.random() - 0.5) * 20, vy: 8 + Math.random() * 24, size: 1.3 + Math.random() * 1.8, life: 0.8 + Math.random() * 0.9, maxLife: 1.7 });
  }
  return z;
}

function coldZoneFactor(x, y) {
  let f = 0;
  for (const z of S.coldZones) {
    const edge = Math.min(1, z.t / 0.25) * Math.min(1, (z.dur - z.t) / 0.5);
    const d = Math.hypot(x - z.x, y - z.y);
    if (d < z.r) f = Math.max(f, edge * (1 - 0.35 * (d / z.r) * (d / z.r)));
  }
  return f;
}

// ───────── 生态事件 ─────────
function triggerFoodRain(silent) {
  S.events.foodRain = { t: 0, dur: 3.8 };
  S.rainDebt = 0;
  let spawned = 0;
  for (let i = 0; i < 46; i++) {
    const p = randomLandPoint(S.simRng, 0.2);
    if (spawnPlant(p.x, p.y, { mature: true, big: S.simRng() < 0.3 })) spawned++;
  }
  if (!silent) notify(`天降食物雨：${spawned} 枚植物能量球破土萌发`, 'warm');
}

function triggerIceAge(silent) {
  S.events.iceAge = { t: 0, dur: 8 };
  if (!silent) notify('冰河寒潮来袭：极寒将持续约 8 秒，植物停止生长，小型个体更易被淘汰', 'ice');
}

function updateEvents(dt) {
  const fr = S.events.foodRain;
  if (fr.dur > 0) {
    fr.t += dt;
    if (fr.t < fr.dur) {
      S.rainDebt += dt * 15;
      while (S.rainDebt >= 1) {
        S.rainDebt -= 1;
        const p = randomLandPoint(S.simRng, 0.15);
        const pl = spawnPlant(p.x, p.y, { mature: S.simRng() < 0.4 });
        if (pl) {
          if (S.simRng() < 0.5) {
            addParticle({ type: 'rain', x: pl.x + (S.simRng() - 0.5) * 8, y: pl.y - 90 - S.simRng() * 120, vx: 0, vy: 260 + S.simRng() * 120, life: 0.55, maxLife: 0.55, targetY: pl.y, color: 'rgba(190,245,160,0.7)' });
          }
          ringFx(pl.x, pl.y, 15, 'rgba(190,240,130,0.6)', 1.5, 0.4);
        }
        if (S.plants.length >= CFG.MAX_PLANTS) break;
      }
    } else fr.dur = 0;
  }
  const ia = S.events.iceAge;
  if (ia.dur > 0) {
    ia.t += dt;
    if (ia.t < ia.dur) {
      S.iceStrength = clamp01(ia.t / 0.9) * clamp01((ia.dur - ia.t) / 1.4);
    } else {
      ia.dur = 0; S.iceStrength = 0;
      notify('冰河寒潮退去，大地缓慢回暖', 'ice');
    }
  }
  // 局地寒潮
  for (let i = S.coldZones.length - 1; i >= 0; i--) {
    const z = S.coldZones[i];
    z.t += dt;
    if (z.t >= z.dur) S.coldZones.splice(i, 1);
  }
}

// ───────── 环境更新（季节、植物生长与凋零） ─────────
function updateEnvironment(dt) {
  const si = seasonInfo(S.simTime, S.iceStrength);
  const w = S.world;

  // 1) 幼苗长大
  for (let i = 0; i < S.plants.length; i++) {
    const p = S.plants[i];
    if (p.grow < 1) p.grow = Math.min(1, p.grow + dt * 0.3);
  }

  // 2) 自然生长：按肥力与空位加权
  const rate = 52 * S.params.growth * si.growth;
  S.growthDebt += dt * rate;
  let guard = 0;
  while (S.growthDebt >= 1 && guard++ < 12) {
    S.growthDebt -= 1;
    if (S.plants.length < CFG.MAX_PLANTS) naturalSpawnPlant(false);
  }
  if (S.growthDebt > 6) S.growthDebt = 6;

  // 3) 冬季与寒潮凋零
  let witherRate = 0;
  if (si.growthBase < 0.42) witherRate += 4.0 * (1 - si.growthBase / 0.42);
  if (S.iceStrength > 0.01) witherRate += 5.5 * S.iceStrength;
  S.witherDebt += dt * witherRate;
  while (S.witherDebt >= 1 && S.plants.length > 0) {
    S.witherDebt -= 1;
    const idx = Math.floor(S.simRng() * S.plants.length);
    const p = S.plants[idx];
    if (!p || !p.alive) continue;
    removePlant(p);
    if (S.simRng() < 0.35) addParticle({ type: 'spark', x: p.x, y: p.y, vx: (S.simRng() - 0.5) * 18, vy: -10 - S.simRng() * 15, color: 'rgba(190,220,200,0.55)', size: 1.6, life: 0.8, maxLife: 0.8, drag: 1 });
  }
  if (S.witherDebt > 4) S.witherDebt = 4;

  // 4) 局地寒潮冻伤植物
  if (S.coldZones.length) {
    for (let i = 0; i < S.plants.length; i++) {
      const p = S.plants[i];
      if (!p.alive) continue;
      const cf = coldZoneFactor(p.x, p.y);
      if (cf > 0.05) {
        p.wither += dt * cf * 1.9;
        if (p.wither >= 1) {
          removePlant(p);
          if (S.simRng() < 0.4) addParticle({ type: 'snow', x: p.x, y: p.y, vx: (S.simRng() - 0.5) * 16, vy: 10 + S.simRng() * 14, size: 1.5, life: 0.6, maxLife: 0.6 });
        }
      }
    }
  }

  // 5) 腐殖养分与细胞增益衰减
  for (let i = S.blooms.length - 1; i >= 0; i--) {
    const b = S.blooms[i];
    b.t += dt;
    if (b.t >= b.dur) S.blooms.splice(i, 1);
  }
  for (let i = 0; i < w.boost.length; i++) {
    if (w.boost[i] > 0) w.boost[i] = Math.max(0, w.boost[i] - dt * 0.06);
  }

  // 6) 清理死亡植物
  if (S.plants.some((p) => !p.alive)) S.plants = S.plants.filter((p) => p.alive);

  // 7) 粒子更新
  updateParticles(dt);
}

function updateParticles(dt) {
  const ps = S.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life -= dt;
    if (p.life <= 0) { ps.splice(i, 1); continue; }
    if (p.type === 'spark' || p.type === 'mist') {
      const drag = p.drag || 0;
      if (drag) { const k = Math.exp(-drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    } else if (p.type === 'rain') {
      p.y += p.vy * dt;
      if (p.y >= p.targetY) { p.life = 0; ps.splice(i, 1); }
    } else if (p.type === 'snow') {
      p.x += (p.vx + Math.sin((S.simTime + i) * 2.2) * 12) * dt;
      p.y += p.vy * dt;
    }
  }
  for (let i = S.floaters.length - 1; i >= 0; i--) {
    const f = S.floaters[i];
    f.life -= dt; f.y -= 22 * dt;
    if (f.life <= 0) S.floaters.splice(i, 1);
  }
}

// ───────── 射线障碍检测 ─────────
function raycastObstacle(x, y, dx, dy, maxDist) {
  // 1) 水体（网格步进）
  let waterDist = maxDist;
  const step = 9;
  for (let d = step; d <= maxDist; d += step) {
    if (isWater(x + dx * d, y + dy * d)) { waterDist = d - step * 0.35; break; }
  }
  // 2) 岩石（解析射线-圆求交）
  let rockDist = maxDist, rockHit = null;
  const rocks = S.rocks;
  if (rocks.length) {
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      const ox = r.x - x, oy = r.y - y;
      if (Math.abs(ox) > maxDist + r.r || Math.abs(oy) > maxDist + r.r) continue;
      const proj = ox * dx + oy * dy;
      if (proj < 0 || proj > rockDist + r.r) continue;
      const perp2 = ox * ox + oy * oy - proj * proj;
      const rr = r.r * 0.94;
      if (perp2 < rr * rr) {
        const t = proj - Math.sqrt(rr * rr - perp2);
        if (t > 0 && t < rockDist) { rockDist = t; rockHit = r; }
      }
    }
  }
  if (waterDist < rockDist && waterDist < maxDist) return { dist: Math.max(0, waterDist), type: 'water', rock: null };
  if (rockHit) return { dist: Math.max(0, rockDist), type: 'rock', rock: rockHit };
  return { dist: maxDist, type: null, rock: null };
}