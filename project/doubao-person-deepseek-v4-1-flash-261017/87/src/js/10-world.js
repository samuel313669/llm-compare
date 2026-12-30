'use strict';

/* ============================================================
 * TerraGlow · 10 程序化世界生成 与 RGB BFS 光照引擎
 * ============================================================ */

let world = null;
let lighting = null;

function inWorldTile(x, y) {
  return x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H;
}

function getTile(x, y) {
  if (x < 0 || x >= WORLD_W) return T.BEDROCK;
  if (y < 0) return T.AIR;
  if (y >= WORLD_H) return T.BEDROCK;
  return world.tiles[y * WORLD_W + x];
}

function setTileRaw(x, y, tile) {
  if (!inWorldTile(x, y)) return;
  world.tiles[y * WORLD_W + x] = tile;
}

function solidAt(x, y) {
  return !!TILES[getTile(x, y)].solid;
}

function hasBackwall(tx, ty) {
  return inWorldTile(tx, ty) && ty > world.origSurf[tx];
}

function hasSolidNeighbor(tx, ty) {
  return solidAt(tx - 1, ty) || solidAt(tx + 1, ty) || solidAt(tx, ty - 1) || solidAt(tx, ty + 1);
}

function isSkyAirCell(tx, ty) {
  return inWorldTile(tx, ty) && !TILES[getTile(tx, ty)].solid && ty <= world.origSurf[tx];
}

function generateWorld(seed) {
  const W = WORLD_W;
  const H = WORLD_H;
  const tiles = new Uint8Array(W * H);
  const origSurf = new Int16Array(W);
  const dirtDepth = new Int16Array(W);
  const rng = mulberry32(seed);

  /* 1. 起伏地表与出生地缓坡 */
  for (let x = 0; x < W; x++) {
    const raw =
      27 +
      Math.sin(x * 0.075 + 0.35) * 1.9 +
      Math.sin(x * 0.19 + 0.9) * 1.15 +
      (noise1(x * 0.27, seed + 1) - 0.5) * 2.4 +
      (noise1(x * 0.075, seed + 88) - 0.5) * 2.2;
    let h = clamp(Math.round(raw), 21, 34);
    const d = Math.abs(x - SPAWN_TX);
    if (d <= 4) h = 27;
    else if (d < 11) h = Math.round(lerp(27, h, smoothstep(4, 11, d)));
    origSurf[x] = h;
    dirtDepth[x] = 4 + Math.floor(noise1(x * 0.36, seed + 2) * 3.99);
  }

  for (let x = 0; x < W; x++) {
    const sy = origSurf[x];
    const dd = dirtDepth[x];
    for (let y = 0; y < H; y++) {
      let t = T.AIR;
      if (y >= H - 3) t = T.BEDROCK;
      else if (y > sy + dd) t = T.STONE;
      else if (y > sy) t = T.DIRT;
      else if (y === sy) t = T.GRASS;
      tiles[y * W + x] = t;
    }
  }

  /* 2. 细胞自动机开凿连绵洞穴 */
  const open = new Uint8Array(W * H);
  for (let y = 8; y < H - 6; y++) {
    for (let x = 3; x < W - 3; x++) {
      if (y <= origSurf[x] + 6) continue;
      const n = fbm2(x * 0.085, y * 0.085, seed + 77, 3);
      let p = 0.43 + (n - 0.5) * 0.22;
      if (y > 58) p += 0.025;
      if (rng() < p) open[y * W + x] = 1;
    }
  }
  let nextOpen = new Uint8Array(W * H);
  for (let iter = 0; iter < 4; iter++) {
    nextOpen.set(open);
    for (let y = 7; y < H - 5; y++) {
      for (let x = 3; x < W - 3; x++) {
        const idx = y * W + x;
        if (y <= origSurf[x] + 6 || y >= H - 5) {
          nextOpen[idx] = 0;
          continue;
        }
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            count += open[(y + dy) * W + x + dx];
          }
        }
        nextOpen[idx] = count >= 5 ? 0 : count <= 3 ? 1 : open[idx];
      }
    }
    open.set(nextOpen);
  }
  for (let y = 7; y < H - 5; y++) {
    for (let x = 3; x < W - 3; x++) {
      if (open[y * W + x] && tiles[y * W + x] !== T.BEDROCK) tiles[y * W + x] = T.AIR;
    }
  }

  /* 3. 局部开凿工具 */
  function carveCircle(cx, cy, radius, rough = 0.22) {
    const x0 = Math.floor(cx - radius - 1);
    const x1 = Math.ceil(cx + radius + 1);
    const y0 = Math.floor(cy - radius - 1);
    const y1 = Math.ceil(cy + radius + 1);
    for (let y = y0; y <= y1; y++) {
      if (y < 2 || y >= H - 4) continue;
      for (let x = x0; x <= x1; x++) {
        if (x < 1 || x >= W - 2) continue;
        if (y <= origSurf[x] - 2) continue;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) + (hash2(x, y, seed + 133) - 0.5) * rough;
        if (dist <= radius) {
          if (y <= origSurf[x]) {
            if (y >= origSurf[x] - 1) tiles[y * W + x] = T.AIR;
          } else {
            tiles[y * W + x] = T.AIR;
          }
        }
      }
    }
  }

  function carveEllipse(cx, cy, rx, ry) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      if (y < 2 || y >= H - 4) continue;
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        if (x < 1 || x >= W - 2 || y <= origSurf[x] + 3) continue;
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const wobble = (hash2(x, y, seed + 221) - 0.5) * 0.22;
        if (nx * nx + ny * ny + wobble <= 1) tiles[y * W + x] = T.AIR;
      }
    }
  }

  function carvePath(points, radius, rough = 0.22) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(2, Math.ceil(dist / 0.42));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        carveCircle(lerp(a[0], b[0], t), lerp(a[1], b[1], t), radius, rough);
      }
    }
  }

  /* 4. 连接地表的蜿蜒洞口（含出生点旁的展示洞穴） */
  const showCx = SPAWN_TX + 11;
  const showCy = origSurf[SPAWN_TX] + 7.5;
  carveEllipse(showCx, showCy, 6.1, 2.75);
  carvePath(
    [
      [SPAWN_TX + 4, origSurf[SPAWN_TX + 4] - 1.4],
      [SPAWN_TX + 4, origSurf[SPAWN_TX + 4] + 1.2],
      [SPAWN_TX + 4.2, origSurf[SPAWN_TX] + 3.5],
      [SPAWN_TX + 5.2, origSurf[SPAWN_TX] + 5.6],
      [SPAWN_TX + 7.4, showCy - 1.4],
      [showCx - 2.4, showCy],
    ],
    1.18,
    0.26
  );

  const entranceCols = [30, 56, 128, 158];
  entranceCols.forEach((ex, ei) => {
    const baseY = origSurf[ex];
    const depth = 24 + (ei % 2) * 5;
    const drift = (ei % 2 === 0 ? 1 : -1) * (2.4 + ei * 0.55);
    const phase = 0.7 + ei * 1.3;
    const pts = [];
    for (let s = 0; s <= 8; s++) {
      const f = s / 8;
      pts.push([
        clamp(ex + Math.sin(f * 5.2 + phase) * 2.5 + drift * f, 2, W - 3),
        baseY - 1.3 + f * depth,
      ]);
    }
    carvePath(pts, 1.22, 0.24);
    carveCircle(pts[pts.length - 1][0], pts[pts.length - 1][1], 2.2, 0.3);
  });

  /* 5. 蜿蜒洞道：把细胞洞穴与矿层串联起来 */
  for (let i = 0; i < 9; i++) {
    let wx = 10 + rng() * (W - 20);
    let wy = origSurf[clamp(Math.round(wx), 0, W - 1)] + 9 + rng() * 26;
    let angle = (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 1.1;
    for (let step = 0; step < 95; step++) {
      const ix = Math.round(wx);
      const iy = Math.round(wy);
      if (ix > 2 && ix < W - 3 && iy > origSurf[clamp(ix, 0, W - 1)] + 5 && iy < H - 4) {
        carveCircle(wx, wy, 1.05 + Math.sin(step * 0.17 + i) * 0.28, 0.3);
      }
      angle += Math.sin(step * 0.19 + i * 1.7) * 0.24 + (rng() - 0.5) * 0.16;
      if (wy > 54) angle *= 0.94;
      wx += Math.cos(angle) * 0.95;
      wy += Math.sin(angle) * 0.62;
      if (wx < 4) angle = Math.PI - angle;
      if (wx > W - 5) angle = Math.PI - angle;
      if (wy < origSurf[clamp(Math.round(wx), 0, W - 1)] + 6) wy += 0.9;
      if (wy > H - 7) wy -= 0.9;
    }
  }

  /* 6. 矿脉散布 */
  function placeVein(sx, sy, type, size, randomWalk = true) {
    let cx = sx;
    let cy = sy;
    const placed = new Set();
    let guard = 0;
    while (placed.size < size && guard++ < size * 7) {
      if (cx > 2 && cx < W - 3 && cy > origSurf[cx] + 4 && cy < H - 4) {
        const idx = cy * W + cx;
        const cur = tiles[idx];
        if ((cur === T.STONE || cur === T.DIRT) && !placed.has(idx)) {
          tiles[idx] = type;
          placed.add(idx);
        }
      }
      if (!randomWalk) break;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]];
      const d = dirs[Math.floor(rng() * dirs.length)];
      cx += d[0];
      cy += d[1];
    }
    return placed.size;
  }

  const oreCounts = { copper: 96, iron: 78, gold: 48, crystal: 24 };
  const oreTile = { copper: T.COPPER, iron: T.IRON, gold: T.GOLD, crystal: T.CRYSTAL };
  const oreMinY = { copper: 31, iron: 39, gold: 52, crystal: 45 };
  let attempts = 0;
  const targetCounts = { copper: 0, iron: 0, gold: 0, crystal: 0 };
  while (attempts++ < 900) {
    const kind = attempts % 9 === 0 ? 'crystal' : attempts % 3 === 0 ? 'gold' : attempts % 2 === 0 ? 'iron' : 'copper';
    if (targetCounts[kind] >= oreCounts[kind]) continue;
    const x = 4 + Math.floor(rng() * (W - 8));
    const y0 = Math.max(oreMinY[kind], origSurf[x] + 8);
    const y = y0 + Math.floor(rng() * (H - 5 - y0));
    const size = kind === 'gold' ? 2 + Math.floor(rng() * 4) : kind === 'crystal' ? 3 + Math.floor(rng() * 4) : 3 + Math.floor(rng() * 5);
    if (placeVein(x, y, oreTile[kind], size, true) > 0) targetCounts[kind]++;
  }

  /* 7. 展示洞穴：把水晶嵌进岩壁，周边埋入铜 / 铁 / 金矿 */
  const chanX = Math.round(showCx);
  const chanY = Math.round(showCy);
  for (let y = chanY - 5; y <= chanY + 4; y++) {
    for (let x = chanX - 8; x <= chanX + 8; x++) {
      if (!inWorldTile(x, y)) continue;
      const idx = y * W + x;
      if (tiles[idx] !== T.AIR) continue;
      const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 2 || nx >= W - 2 || ny < 4 || ny >= H - 4) continue;
        const nidx = ny * W + nx;
        if (tiles[nidx] !== T.STONE && tiles[nidx] !== T.DIRT) continue;
        const onRight = nx > chanX;
        const onTop = ny < chanY - 1;
        const h = hash2(nx, ny, seed + 818);
        if (onRight && h < 0.72) tiles[nidx] = T.CRYSTAL;
        else if (onTop && nx >= chanX - 1 && h < 0.52) tiles[nidx] = T.CRYSTAL;
      }
    }
  }
  // 展示矿脉：沿洞穴外侧找实心岩块嵌入
  const showcaseVeins = [
    [showCx - 7.5, showCy + 2.2, T.COPPER, 4],
    [showCx - 3.5, showCy + 4.4, T.COPPER, 3],
    [showCx + 7.6, showCy + 2.8, T.IRON, 4],
    [showCx + 2.2, showCy + 4.8, T.IRON, 3],
    [showCx + 5.6, showCy + 5.5, T.GOLD, 3],
  ];
  for (const [vx0, vy0, vt, vs] of showcaseVeins) {
    let found = false;
    for (let r = 0; r < 6 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          const x = Math.round(vx0 + dx);
          const y = Math.round(vy0 + dy);
          if (!inWorldTile(x, y)) continue;
          if (tiles[y * W + x] === T.STONE) {
            placeVein(x, y, vt, vs, true);
            found = true;
          }
        }
      }
    }
  }

  /* 8. 基岩最底层 */
  for (let x = 0; x < W; x++) {
    for (let y = H - 3; y < H; y++) tiles[y * W + x] = T.BEDROCK;
    if (hash2(x, 0, seed + 612) < 0.36) tiles[(H - 4) * W + x] = T.BEDROCK;
  }

  /* 9. 可砍伐的树木 */
  const trees = [];
  const treeCols = new Set();
  function canPlantTreeAt(x) {
    if (x < 4 || x > W - 5) return false;
    if (Math.abs(x - SPAWN_TX) <= 7) return false;
    if (Math.abs(x - (SPAWN_TX + 4)) <= 4) return false;
    if (x === CAMP_TX) return false;
    for (const tx of treeCols) if (Math.abs(tx - x) < 3) return false;
    return tiles[origSurf[x] * W + x] === T.GRASS;
  }
  function plantTree(x) {
    if (!canPlantTreeAt(x)) return false;
    const sy = origSurf[x];
    const height = 5 + Math.floor(rng() * 3);
    for (let i = 1; i <= height; i++) {
      if (sy - i < 3 || tiles[(sy - i) * W + x] !== T.AIR) return false;
    }
    for (let i = 1; i <= height; i++) tiles[(sy - i) * W + x] = T.WOOD;
    const top = sy - height;
    const leafPattern = [
      [-1, -2], [0, -2], [1, -2],
      [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1],
      [-2, 0], [-1, 0], [1, 0], [2, 0],
      [-2, 1], [-1, 1], [1, 1], [2, 1],
      [0, 2],
    ];
    for (const [dx, dy] of leafPattern) {
      const lx = x + dx;
      const ly = top + dy;
      if (lx < 1 || lx >= W - 1 || ly < 1 || ly >= H) continue;
      const corner = Math.abs(dx) === 2 && Math.abs(dy) === 1;
      if (corner && hash2(lx, ly, seed + 300) < 0.24) continue;
      if (tiles[ly * W + lx] === T.AIR) tiles[ly * W + lx] = T.LEAVES;
    }
    treeCols.add(x);
    trees.push({ x, baseY: sy, topY: top, height });
    return true;
  }
  for (const fx of [66, 70, 74, 99]) {
    if (fx === 74 && Math.abs(fx - (SPAWN_TX + 4)) <= 3) continue;
    plantTree(fx);
  }
  for (let x = 6; x < W - 5; x += 3 + Math.floor(rng() * 4)) {
    let blocked = false;
    for (const tx of [66, 70, 74, 99]) if (Math.abs(tx - x) <= 3) blocked = true;
    if (!blocked) plantTree(x);
  }

  /* 10. 花草、蘑菇与碎石装饰 */
  const decor = [];
  const surfaceDecor = ['grass', 'grass', 'grass', 'flower', 'flowerYellow', 'flowerCyan', 'pebble'];
  for (let x = 1; x < W - 1; x++) {
    const sy = origSurf[x];
    if (tiles[sy * W + x] === T.GRASS && tiles[(sy - 1) * W + x] === T.AIR) {
      const r = hash2(x, 0, seed + 444);
      if (r < 0.46) {
        const kind = surfaceDecor[Math.floor(hash2(x, 1, seed + 445) * surfaceDecor.length)];
        decor.push({ x, y: sy - 1, kind, v: Math.floor(hash2(x, 2, seed + 446) * 3) });
      }
    }
  }
  let mushPlaced = 0;
  for (let i = 0; i < 260 && mushPlaced < 54; i++) {
    const x = 4 + Math.floor(rng() * (W - 8));
    const y = origSurf[x] + 8 + Math.floor(rng() * (H - 16 - origSurf[x]));
    if (y < 3 || y >= H - 5) continue;
    if (tiles[y * W + x] === T.AIR && TILES[tiles[(y + 1) * W + x]].solid && tiles[(y + 1) * W + x] !== T.BEDROCK) {
      decor.push({ x, y, kind: 'mushroom', v: mushPlaced % 3 });
      mushPlaced++;
    }
  }

  /* 11. 统计信息，用于验收和调试 */
  const stats = {
    width: W,
    height: H,
    grass: 0, dirt: 0, stone: 0, copper: 0, iron: 0, gold: 0, crystal: 0, bedrock: 0,
    wood: 0, leaves: 0, air: 0, solid: 0, trees: trees.length,
  };
  const tileToStat = {
    [T.GRASS]: 'grass', [T.DIRT]: 'dirt', [T.STONE]: 'stone', [T.COPPER]: 'copper', [T.IRON]: 'iron',
    [T.GOLD]: 'gold', [T.CRYSTAL]: 'crystal', [T.BEDROCK]: 'bedrock', [T.WOOD]: 'wood', [T.LEAVES]: 'leaves', [T.AIR]: 'air',
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = tiles[y * W + x];
      if (tileToStat[t]) stats[tileToStat[t]]++;
      if (TILES[t].solid) stats.solid++;
    }
  }

  const spawn = {
    tx: SPAWN_TX,
    ty: origSurf[SPAWN_TX],
    x: SPAWN_TX * TILE + (TILE - PLAYER_W) / 2,
    y: origSurf[SPAWN_TX] * TILE - PLAYER_H,
  };
  const camp = {
    tx: CAMP_TX,
    ty: origSurf[CAMP_TX] - 1,
    x: CAMP_TX * TILE + TILE / 2,
    baseY: origSurf[CAMP_TX] * TILE,
    cellX: CAMP_TX,
    cellY: origSurf[CAMP_TX] - 1,
  };

  return {
    w: W, h: H, tiles, origSurf, dirtDepth, decor, trees, stats, seed,
    spawn, camp,
    showcase: { cx: showCx, cy: showCy, tx: Math.round(showCx), ty: Math.round(showCy) },
  };
}

/* ============================================================
 * 光照系统：独立天光 / 暖光 / 水晶缓冲 + 队列 BFS 逐格衰减
 * ============================================================ */

class LightingSystem {
  constructor(wrld) {
    this.w = wrld.w;
    this.h = wrld.h;
    this.n = wrld.w * wrld.h;
    this.skyStrength = new Float32Array(this.n);
    this.warm = new Float32Array(this.n);
    this.crystal = new Float32Array(this.n);
    this.buffers = {
      skyR: new Float32Array(this.n), skyG: new Float32Array(this.n), skyB: new Float32Array(this.n),
      warmR: new Float32Array(this.n), warmG: new Float32Array(this.n), warmB: new Float32Array(this.n),
      crystalR: new Float32Array(this.n), crystalG: new Float32Array(this.n), crystalB: new Float32Array(this.n),
    };
    this.lastMs = 0;
    this.lastSources = { sky: 0, warm: 0, crystal: 0 };
    this.lastTod = START_TOD;
  }

  _propagate(level, seeds, airCost, solidCost) {
    const w = this.w;
    const h = this.h;
    const tiles = world.tiles;
    const TILES_LOCAL = TILES;
    const q = [];
    let head = 0;
    for (let s = 0; s < seeds.length; s++) {
      const sd = seeds[s];
      if (sd.v > level[sd.i]) {
        level[sd.i] = sd.v;
        q.push(sd.i);
      }
    }
    while (head < q.length) {
      const i = q[head++];
      const cur = level[i];
      if (cur <= 0.017) continue;
      const x = i % w;
      const y = (i / w) | 0;

      if (x > 0) {
        const ni = i - 1;
        const nv = cur - (TILES_LOCAL[tiles[ni]].solid ? solidCost : airCost);
        if (nv > 0.017 && nv > level[ni] + 0.0015) { level[ni] = nv; q.push(ni); }
      }
      if (x < w - 1) {
        const ni = i + 1;
        const nv = cur - (TILES_LOCAL[tiles[ni]].solid ? solidCost : airCost);
        if (nv > 0.017 && nv > level[ni] + 0.0015) { level[ni] = nv; q.push(ni); }
      }
      if (y > 0) {
        const ni = i - w;
        const nv = cur - (TILES_LOCAL[tiles[ni]].solid ? solidCost : airCost);
        if (nv > 0.017 && nv > level[ni] + 0.0015) { level[ni] = nv; q.push(ni); }
      }
      if (y < h - 1) {
        const ni = i + w;
        const nv = cur - (TILES_LOCAL[tiles[ni]].solid ? solidCost : airCost);
        if (nv > 0.017 && nv > level[ni] + 0.0015) { level[ni] = nv; q.push(ni); }
      }
    }
  }

  compute(time, tod, px, py, heldTorch) {
    const t0 = performance.now();
    const w = this.w;
    const h = this.h;
    const n = this.n;
    const tiles = world.tiles;

    /* --- 天光：所有露天空气格为源，向洞口与地下逐格衰减 --- */
    this.skyStrength.fill(0);
    const skySeeds = [];
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const idx = y * w + x;
        if (!TILES[tiles[idx]].solid) {
          skySeeds.push({ i: idx, v: 1 });
        } else break;
      }
    }
    this._propagate(this.skyStrength, skySeeds, 0.055, 0.18);

    /* --- 暖光：火把、熔炉、营火与玩家手持火把，空气衰减轻 / 岩壁衰减重 --- */
    this.warm.fill(0);
    const warmSeeds = [];
    const camp = world.camp;
    warmSeeds.push({ i: camp.cellY * w + camp.cellX, v: 0.76 + Math.sin(time * 9.2) * 0.035 });
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tile = tiles[y * w + x];
        if (tile === T.TORCH) {
          const fl = 0.94 + 0.055 * Math.sin(time * 11.4 + x * 2.31 + y * 1.73);
          warmSeeds.push({ i: y * w + x, v: fl });
        } else if (tile === T.FURNACE) {
          warmSeeds.push({ i: y * w + x, v: 0.56 + 0.03 * Math.sin(time * 7.6 + x + y) });
        }
      }
    }
    const ptx = clamp(Math.floor(px / TILE), 0, w - 1);
    const pty = clamp(Math.floor(py / TILE), 0, h - 1);
    warmSeeds.push({ i: pty * w + ptx, v: heldTorch ? 0.98 : 0.3 });
    this._propagate(this.warm, warmSeeds, 0.031, 0.185);

    /* --- 水晶幽光：冷色、柔和但穿墙能力更弱 --- */
    this.crystal.fill(0);
    const crystalSeeds = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (tiles[y * w + x] === T.CRYSTAL) {
          const fl = 0.67 + 0.04 * Math.sin(time * 3.2 + x * 1.7 + y * 0.9);
          crystalSeeds.push({ i: y * w + x, v: fl });
        }
      }
    }
    this._propagate(this.crystal, crystalSeeds, 0.052, 0.215);

    /* --- 写入独立的 RGB 光照缓冲 --- */
    const skyState = getSkyState(tod);
    const skyLight = skyState.skyLight;
    const tint = skyState.skyTint;
    const b = this.buffers;
    for (let i = 0; i < n; i++) {
      const s = this.skyStrength[i] * skyLight;
      b.skyR[i] = s * tint[0];
      b.skyG[i] = s * tint[1];
      b.skyB[i] = s * tint[2];
      const wv = this.warm[i];
      b.warmR[i] = wv;
      b.warmG[i] = wv * 0.63;
      b.warmB[i] = wv * 0.29;
      const cv = this.crystal[i];
      b.crystalR[i] = cv * 0.27;
      b.crystalG[i] = cv * 0.74;
      b.crystalB[i] = cv;
    }
    this.lastTod = tod;
    this.lastSources = { sky: skySeeds.length, warm: warmSeeds.length, crystal: crystalSeeds.length };
    this.lastMs = performance.now() - t0;
  }

  brightnessAt(tx, ty) {
    if (!inWorldTile(tx, ty)) return 1;
    const i = ty * this.w + tx;
    const b = this.buffers;
    const r = 0.02 + b.skyR[i] + b.warmR[i] + b.crystalR[i];
    const g = 0.025 + b.skyG[i] + b.warmG[i] + b.crystalG[i];
    const bl = 0.038 + b.skyB[i] + b.warmB[i] + b.crystalB[i];
    return clamp(r * 0.3 + g * 0.56 + bl * 0.14, 0, 1.2);
  }

  levelAt(tx, ty) {
    if (!inWorldTile(tx, ty)) return { sky: 0, warm: 0, crystal: 0 };
    const i = ty * this.w + tx;
    return { sky: this.skyStrength[i], warm: this.warm[i], crystal: this.crystal[i] };
  }
}