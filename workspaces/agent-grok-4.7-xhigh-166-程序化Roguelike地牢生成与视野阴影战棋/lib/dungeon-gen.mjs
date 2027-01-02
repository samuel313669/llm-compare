import { createRng, normalizeSeed, stringSeed } from "./rng.mjs";
import {
  MAP_W,
  MAP_H,
  TILE,
  GEN_MODE,
  isWalkable,
  createEmptyGrid,
  cloneGrid,
  countWalkable,
} from "./tiles.mjs";
import {
  connectAllRegions,
  ensureBorderWalls,
  collectRegions,
  walkableCells,
  floodReachable,
} from "./connectivity.mjs";

export { stringSeed, normalizeSeed };

function snapshot(label, grid, extra = {}) {
  return {
    label,
    grid: cloneGrid(grid),
    bspLines: extra.bspLines ? extra.bspLines.map((l) => ({ ...l })) : [],
    rooms: extra.rooms ? extra.rooms.map((r) => ({ ...r })) : [],
    markers: extra.markers ? extra.markers.map((m) => ({ ...m })) : [],
  };
}

function makeStepper(steps) {
  let i = 0;
  return {
    length: steps.length,
    reset() {
      i = 0;
      return steps[0];
    },
    next() {
      if (i < steps.length - 1) i++;
      return steps[i];
    },
    prev() {
      if (i > 0) i--;
      return steps[i];
    },
    current() {
      return steps[i];
    },
    index() {
      return i;
    },
    atEnd() {
      return i >= steps.length - 1;
    },
  };
}

function carveRect(grid, x, y, w, h, tile = TILE.FLOOR) {
  const H = grid.length;
  const W = grid[0].length;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (xx <= 0 || yy <= 0 || xx >= W - 1 || yy >= H - 1) continue;
      grid[yy][xx] = tile;
    }
  }
}

function carveCorridor(grid, x0, y0, x1, y1, horizFirst) {
  const stamp = (x, y) => {
    if (x <= 0 || y <= 0 || x >= grid[0].length - 1 || y >= grid.length - 1) return;
    if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.FLOOR;
  };
  let x = x0;
  let y = y0;
  stamp(x, y);
  if (horizFirst) {
    while (x !== x1) {
      x += x < x1 ? 1 : -1;
      stamp(x, y);
    }
    while (y !== y1) {
      y += y < y1 ? 1 : -1;
      stamp(x, y);
    }
  } else {
    while (y !== y1) {
      y += y < y1 ? 1 : -1;
      stamp(x, y);
    }
    while (x !== x1) {
      x += x < x1 ? 1 : -1;
      stamp(x, y);
    }
  }
}

function bspPartition(rng, x, y, w, h, depth, leaves, lines) {
  const minLeaf = 9;
  const canSplitH = h >= minLeaf * 2;
  const canSplitV = w >= minLeaf * 2;
  if (depth <= 0 || (!canSplitH && !canSplitV)) {
    leaves.push({ x, y, w, h });
    return;
  }
  let splitH;
  if (canSplitH && canSplitV) splitH = h > w ? true : w > h ? false : rng.chance(0.5);
  else splitH = canSplitH;
  if (splitH) {
    const split = rng.int(minLeaf, h - minLeaf);
    lines.push({ x1: x, y1: y + split, x2: x + w, y2: y + split });
    bspPartition(rng, x, y, w, split, depth - 1, leaves, lines);
    bspPartition(rng, x, y + split, w, h - split, depth - 1, leaves, lines);
  } else {
    const split = rng.int(minLeaf, w - minLeaf);
    lines.push({ x1: x + split, y1: y, x2: x + split, y2: y + h });
    bspPartition(rng, x, y, split, h, depth - 1, leaves, lines);
    bspPartition(rng, x + split, y, w - split, h, depth - 1, leaves, lines);
  }
}

function roomInLeaf(rng, leaf) {
  const maxW = Math.max(4, leaf.w - 2);
  const maxH = Math.max(4, leaf.h - 2);
  const rw = rng.int(4, Math.min(maxW, Math.max(4, leaf.w - 3)));
  const rh = rng.int(4, Math.min(maxH, Math.max(4, leaf.h - 3)));
  const rx = leaf.x + rng.int(1, Math.max(1, leaf.w - rw - 1));
  const ry = leaf.y + rng.int(1, Math.max(1, leaf.h - rh - 1));
  return {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    cx: rx + Math.floor(rw / 2),
    cy: ry + Math.floor(rh / 2),
  };
}

function mstConnect(rng, rooms) {
  if (rooms.length <= 1) return [];
  const used = new Array(rooms.length).fill(false);
  used[0] = true;
  const edges = [];
  for (let n = 1; n < rooms.length; n++) {
    let best = Infinity;
    let bi = 0;
    let bj = 0;
    for (let i = 0; i < rooms.length; i++) {
      if (!used[i]) continue;
      for (let j = 0; j < rooms.length; j++) {
        if (used[j]) continue;
        const d =
          Math.abs(rooms[i].cx - rooms[j].cx) + Math.abs(rooms[i].cy - rooms[j].cy);
        if (d < best) {
          best = d;
          bi = i;
          bj = j;
        }
      }
    }
    used[bj] = true;
    edges.push({ a: rooms[bi], b: rooms[bj], horizFirst: rng.chance(0.5) });
  }
  return edges;
}

function extraLoops(rng, rooms, mstEdges) {
  const loops = [];
  const linked = new Set(mstEdges.map((e) => `${e.a.cx},${e.a.cy}|${e.b.cx},${e.b.cy}`));
  const candidates = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const key1 = `${rooms[i].cx},${rooms[i].cy}|${rooms[j].cx},${rooms[j].cy}`;
      const key2 = `${rooms[j].cx},${rooms[j].cy}|${rooms[i].cx},${rooms[i].cy}`;
      if (linked.has(key1) || linked.has(key2)) continue;
      const d =
        Math.abs(rooms[i].cx - rooms[j].cx) + Math.abs(rooms[i].cy - rooms[j].cy);
      if (d < 22) candidates.push({ a: rooms[i], b: rooms[j], d });
    }
  }
  candidates.sort((p, q) => p.d - q.d);
  const want = Math.min(candidates.length, Math.max(2, Math.floor(rooms.length / 3)));
  const shuffled = rng.shuffle(candidates.slice(0, Math.min(candidates.length, want + 4)));
  for (let i = 0; i < Math.min(want, shuffled.length); i++) {
    loops.push({ ...shuffled[i], horizFirst: rng.chance(0.5) });
  }
  return loops;
}

function generateBsp(rng, steps, record) {
  const grid = createEmptyGrid(TILE.WALL);
  if (record) steps.push(snapshot("初始实心岩壁", grid));

  const leaves = [];
  const bspLines = [];
  bspPartition(rng, 1, 1, MAP_W - 2, MAP_H - 2, 5, leaves, bspLines);
  if (record) steps.push(snapshot("BSP 二分切割树线框", grid, { bspLines }));

  const rooms = leaves.map((leaf) => roomInLeaf(rng, leaf));
  for (const room of rooms) carveRect(grid, room.x, room.y, room.w, room.h);
  if (record) steps.push(snapshot("房间雕琢", grid, { bspLines, rooms }));

  const mst = mstConnect(rng, rooms);
  for (const e of mst) carveCorridor(grid, e.a.cx, e.a.cy, e.b.cx, e.b.cy, e.horizFirst);
  if (record) steps.push(snapshot("最小生成树走廊打通", grid, { rooms }));

  const loops = extraLoops(rng, rooms, mst);
  for (const e of loops) carveCorridor(grid, e.a.cx, e.a.cy, e.b.cx, e.b.cy, e.horizFirst);
  if (record) steps.push(snapshot("回环走廊打通", grid, { rooms }));

  ensureBorderWalls(grid);
  return { grid, rooms };
}

function caSmooth(src, dst) {
  const h = src.length;
  const w = src[0].length;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        dst[y][x] = TILE.WALL;
        continue;
      }
      let walls = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          if (src[y + oy][x + ox] === TILE.WALL) walls++;
        }
      }
      dst[y][x] = walls >= 5 ? TILE.WALL : TILE.FLOOR;
    }
  }
}

function generateCa(rng, steps, record) {
  let grid = createEmptyGrid(TILE.WALL);
  if (record) steps.push(snapshot("初始实心岩壁", grid));

  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      grid[y][x] = rng.chance(0.46) ? TILE.WALL : TILE.FLOOR;
    }
  }
  if (record) steps.push(snapshot("元胞自动机随机播种", grid));

  for (let iter = 1; iter <= 5; iter++) {
    const next = createEmptyGrid(TILE.WALL);
    caSmooth(grid, next);
    grid = next;
    if (record) steps.push(snapshot(`元胞自动机平滑迭代 ${iter}`, grid));
  }

  const regions = collectRegions(grid);
  if (regions.length) {
    const keep = new Set(regions[0].map((c) => c.y * MAP_W + c.x));
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 1; x < MAP_W - 1; x++) {
        if (isWalkable(grid[y][x]) && !keep.has(y * MAP_W + x) && regions[0].length > 0) {
          if (rng.chance(0.35) && regions.find((r) => r.length > 18 && r.some((c) => c.x === x && c.y === y))) {
            continue;
          }
        }
      }
    }
  }
  connectAllRegions(grid, rng);
  ensureBorderWalls(grid);
  if (record) steps.push(snapshot("溶洞连通与死腔封闭", grid));
  return { grid, rooms: [] };
}

function erodeHalls(rng, grid) {
  const h = grid.length;
  const w = grid[0].length;
  const marks = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (grid[y][x] !== TILE.WALL) continue;
      let floors = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (isWalkable(grid[y + oy][x + ox])) floors++;
        }
      }
      if (floors >= 2 && rng.chance(0.38)) marks.push({ x, y });
    }
  }
  for (const m of marks) grid[m.y][m.x] = TILE.FLOOR;
}

function generateHybrid(rng, steps, record) {
  const bsp = generateBsp(rng, steps, record);
  const grid = bsp.grid;
  if (record) steps.push(snapshot("遗迹厅堂完成，开始洞穴侵蚀", grid, { rooms: bsp.rooms }));
  erodeHalls(rng, grid);
  if (record) steps.push(snapshot("洞穴侵蚀啃噬石壁", grid, { rooms: bsp.rooms }));

  let current = grid;
  for (let iter = 1; iter <= 2; iter++) {
    const next = cloneGrid(current);
    const h = current.length;
    const w = current[0].length;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let walls = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            if (current[y + oy][x + ox] === TILE.WALL) walls++;
          }
        }
        if (walls >= 6) next[y][x] = TILE.WALL;
        else if (walls <= 3) next[y][x] = TILE.FLOOR;
      }
    }
    current = next;
    if (record) steps.push(snapshot(`混合遗迹平滑迭代 ${iter}`, current, { rooms: bsp.rooms }));
  }
  ensureBorderWalls(current);
  connectAllRegions(current, rng);
  return { grid: current, rooms: bsp.rooms };
}

function openness(grid, x, y) {
  let open = 0;
  for (let oy = -2; oy <= 2; oy++) {
    for (let ox = -2; ox <= 2; ox++) {
      const nx = x + ox;
      const ny = y + oy;
      if (ny < 0 || nx < 0 || ny >= grid.length || nx >= grid[0].length) continue;
      if (isWalkable(grid[ny][nx])) open++;
    }
  }
  return open;
}

function pickPlayerStart(grid, main, rng) {
  const interior = main.filter(
    (c) => c.x >= 6 && c.y >= 6 && c.x < MAP_W - 6 && c.y < MAP_H - 6,
  );
  const pool = interior.length ? interior : main;
  const scored = pool.map((c) => {
    const edge = Math.min(c.x, c.y, MAP_W - 1 - c.x, MAP_H - 1 - c.y);
    return { c, score: openness(grid, c.x, c.y) * 4 + edge };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, Math.max(1, Math.min(8, scored.length)));
  return { ...rng.pick(top).c };
}

function farthestCell(cells, from) {
  let best = cells[0];
  let bestD = -1;
  for (const c of cells) {
    const d = Math.abs(c.x - from.x) + Math.abs(c.y - from.y);
    if (d > bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

function pickSpread(rng, cells, occupied, count, minDist, origin) {
  const picks = [];
  const pool = rng.shuffle(cells);
  for (const c of pool) {
    if (picks.length >= count) break;
    const key = c.y * MAP_W + c.x;
    if (occupied.has(key)) continue;
    if (origin && Math.abs(c.x - origin.x) + Math.abs(c.y - origin.y) < 4) continue;
    let ok = true;
    for (const p of picks) {
      if (Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < minDist) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    picks.push(c);
    occupied.add(key);
  }
  return picks;
}

function placeOilPools(rng, grid, occupied, origin, pools) {
  const cells = walkableCells(grid).filter((c) => grid[c.y][c.x] === TILE.FLOOR);
  const seeds = pickSpread(rng, cells, occupied, pools, 6, origin);
  const placed = [];
  for (const s of seeds) {
    const blob = [s];
    grid[s.y][s.x] = TILE.OIL;
    placed.push({ x: s.x, y: s.y, kind: "oil" });
    const extra = rng.int(2, 6);
    for (let i = 0; i < extra; i++) {
      const base = blob[rng.int(0, blob.length - 1)];
      const dirs = rng.shuffle([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]);
      for (const [dx, dy] of dirs) {
        const nx = base.x + dx;
        const ny = base.y + dy;
        if (nx <= 0 || ny <= 0 || nx >= MAP_W - 1 || ny >= MAP_H - 1) continue;
        if (grid[ny][nx] !== TILE.FLOOR) continue;
        const key = ny * MAP_W + nx;
        if (occupied.has(key)) continue;
        grid[ny][nx] = TILE.OIL;
        occupied.add(key);
        blob.push({ x: nx, y: ny });
        placed.push({ x: nx, y: ny, kind: "oil" });
        break;
      }
    }
  }
  return placed;
}

function placeWallTorches(rng, grid, rooms) {
  const torches = [];
  const tryPlace = (x, y) => {
    if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return;
    if (grid[y][x] !== TILE.WALL) return;
    let adj = false;
    if (isWalkable(grid[y][x + 1]) || isWalkable(grid[y][x - 1]) || isWalkable(grid[y + 1][x]) || isWalkable(grid[y - 1][x])) {
      adj = true;
    }
    if (!adj) return;
    if (torches.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) < 5)) return;
    torches.push({ x, y });
  };
  if (rooms.length) {
    for (const r of rooms) {
      tryPlace(r.cx, r.y - 1);
      tryPlace(r.x - 1, r.cy);
      tryPlace(r.x + r.w, r.cy);
      tryPlace(r.cx, r.y + r.h);
    }
  }
  const candidates = [];
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (grid[y][x] === TILE.WALL) candidates.push({ x, y });
    }
  }
  for (const c of rng.shuffle(candidates)) {
    if (torches.length >= 18) break;
    tryPlace(c.x, c.y);
  }
  return torches;
}

function placeFeatures(rng, grid, rooms, floor) {
  connectAllRegions(grid, rng);
  ensureBorderWalls(grid);
  const regions = collectRegions(grid);
  const main = regions[0] || [];
  if (!main.length) {
    grid[Math.floor(MAP_H / 2)][Math.floor(MAP_W / 2)] = TILE.FLOOR;
    main.push({ x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2) });
  }

  const playerStart = pickPlayerStart(grid, main, rng);

  const stairsCell = farthestCell(main, playerStart);
  const stairs = { x: stairsCell.x, y: stairsCell.y };
  grid[stairs.y][stairs.x] = TILE.STAIRS;

  const occupied = new Set([
    playerStart.y * MAP_W + playerStart.x,
    stairs.y * MAP_W + stairs.x,
  ]);

  const specials = [{ x: stairs.x, y: stairs.y, kind: "stairs" }];
  const oil = placeOilPools(rng, grid, occupied, playerStart, 3 + Math.min(3, floor));
  specials.push(...oil);

  const floors = walkableCells(grid).filter((c) => grid[c.y][c.x] === TILE.FLOOR);
  const spikes = pickSpread(rng, floors, occupied, 5 + floor, 4, playerStart);
  for (const s of spikes) {
    grid[s.y][s.x] = TILE.SPIKES;
    specials.push({ x: s.x, y: s.y, kind: "spikes" });
  }

  const chests = pickSpread(rng, floors, occupied, 2 + Math.min(3, floor), 7, playerStart);
  for (const c of chests) {
    grid[c.y][c.x] = TILE.CHEST;
    specials.push({ x: c.x, y: c.y, kind: "chest" });
  }

  const barrels = pickSpread(rng, floors, occupied, 3 + Math.min(2, floor), 5, playerStart);
  for (const b of barrels) {
    grid[b.y][b.x] = TILE.BARREL;
    specials.push({ x: b.x, y: b.y, kind: "barrel" });
  }

  const golds = pickSpread(rng, floors, occupied, 4 + floor, 4, playerStart);
  for (const g of golds) {
    grid[g.y][g.x] = TILE.GOLD;
    specials.push({ x: g.x, y: g.y, kind: "gold" });
  }

  const torches = placeWallTorches(rng, grid, rooms);
  connectAllRegions(grid, rng);
  ensureBorderWalls(grid);

  if (!isWalkable(grid[playerStart.y][playerStart.x])) {
    grid[playerStart.y][playerStart.x] = TILE.FLOOR;
  }

  const reach = floodReachable(grid, playerStart.x, playerStart.y);
  for (const p of specials) {
    if (!reach[p.y * MAP_W + p.x]) {
      carveCorridor(grid, playerStart.x, playerStart.y, p.x, p.y, true);
      if (p.kind === "stairs") grid[p.y][p.x] = TILE.STAIRS;
      if (p.kind === "oil") grid[p.y][p.x] = TILE.OIL;
      if (p.kind === "spikes") grid[p.y][p.x] = TILE.SPIKES;
      if (p.kind === "chest") grid[p.y][p.x] = TILE.CHEST;
      if (p.kind === "barrel") grid[p.y][p.x] = TILE.BARREL;
      if (p.kind === "gold") grid[p.y][p.x] = TILE.GOLD;
    }
  }
  ensureBorderWalls(grid);

  return {
    playerStart,
    stairs,
    specials,
    torches,
    barrels: barrels.map((b) => ({ x: b.x, y: b.y })),
    chests: chests.map((c) => ({ x: c.x, y: c.y })),
  };
}

function enemySlots(rng, grid, playerStart, stairs, floor) {
  const occupied = new Set([
    playerStart.y * MAP_W + playerStart.x,
    stairs.y * MAP_W + stairs.x,
  ]);
  const floors = walkableCells(grid).filter((c) => {
    const t = grid[c.y][c.x];
    return t === TILE.FLOOR || t === TILE.OIL;
  });
  const count = 5 + floor * 2;
  return pickSpread(rng, floors, occupied, count, 4, playerStart);
}

/**
 * Generate a fully connected dungeon.
 * @param {"bsp"|"ca"|"hybrid"} mode
 * @param {number|string} seed
 * @param {{recordSteps?: boolean, floor?: number}} opts
 */
export function generateDungeon(mode, seed, opts = {}) {
  const record = opts.recordSteps !== false;
  const floor = opts.floor || 1;
  const numeric = normalizeSeed(seed);
  const rng = createRng((numeric + floor * 9973) >>> 0);
  const steps = [];
  const genMode = mode === GEN_MODE.CA || mode === GEN_MODE.HYBRID ? mode : GEN_MODE.BSP;

  let built;
  if (genMode === GEN_MODE.CA) built = generateCa(rng, steps, record);
  else if (genMode === GEN_MODE.HYBRID) built = generateHybrid(rng, steps, record);
  else built = generateBsp(rng, steps, record);

  const grid = built.grid;
  connectAllRegions(grid, rng);
  ensureBorderWalls(grid);

  const placed = placeFeatures(rng, grid, built.rooms, floor);
  const enemies = enemySlots(rng, grid, placed.playerStart, placed.stairs, floor);

  if (record) {
    steps.push(
      snapshot("火把油桶敌人宝箱落位", grid, {
        rooms: built.rooms,
        markers: [
          { ...placed.playerStart, kind: "player" },
          { ...placed.stairs, kind: "stairs" },
          ...placed.torches.map((t) => ({ ...t, kind: "torch" })),
          ...enemies.map((e) => ({ ...e, kind: "enemy" })),
        ],
      }),
    );
  }

  const floorCount = countWalkable(grid);
  const stepper = makeStepper(steps.length ? steps : [snapshot("完成", grid)]);

  return {
    grid,
    width: MAP_W,
    height: MAP_H,
    mode: genMode,
    seed: numeric,
    floor,
    rooms: built.rooms,
    playerStart: placed.playerStart,
    stairs: placed.stairs,
    specials: placed.specials,
    torches: placed.torches,
    barrels: placed.barrels,
    chests: placed.chests,
    enemySlots: enemies,
    floorCount,
    steps,
    stepper,
  };
}

export { GEN_MODE, MAP_W, MAP_H };
