import { createRng } from "./rng.mjs";
import {
  MAP_W,
  MAP_H,
  TILE,
  GEN_MODE,
  createEmptyGrid,
  cloneGrid,
  isWalkable,
} from "./tiles.mjs";
import { floodReachable, carveCorridor, ensureConnectivity } from "./connectivity.mjs";

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Room
 * @typedef {{ label: string, grid: Uint8Array[] }} GenStep
 */

export class DungeonStepper {
  /** @param {GenStep[]} steps */
  constructor(steps, result) {
    this.steps = steps;
    this.result = result;
    this.index = 0;
  }

  get length() {
    return this.steps.length;
  }

  current() {
    return this.steps[this.index] ?? null;
  }

  reset() {
    this.index = 0;
    return this.current();
  }

  next() {
    if (this.index < this.steps.length - 1) this.index++;
    return this.current();
  }

  prev() {
    if (this.index > 0) this.index--;
    return this.current();
  }
}

function countWallNeighbors(grid, x, y) {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) {
        n++;
        continue;
      }
      if (grid[ny][nx] === TILE.WALL) n++;
    }
  }
  return n;
}

/** @param {Uint8Array[]} grid */
function carveRoom(grid, room) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      grid[y][x] = TILE.FLOOR;
    }
  }
}

function roomCenter(room) {
  return {
    x: Math.floor(room.x + room.w / 2),
    y: Math.floor(room.y + room.h / 2),
  };
}

/** BSP partition leaves */
function bspRooms(rng, steps) {
  const grid = createEmptyGrid(TILE.WALL);
  steps.push({ label: "实心岩壁", grid: cloneGrid(grid) });

  const MIN = 6;
  const regions = [{ x: 1, y: 1, w: MAP_W - 2, h: MAP_H - 2 }];
  const rooms = [];

  while (regions.length) {
    const r = regions.pop();
    const canH = r.w >= MIN * 2;
    const canV = r.h >= MIN * 2;
    if (!canH && !canV) {
      const rw = rng.int(MIN, Math.max(MIN, r.w - 2));
      const rh = rng.int(MIN, Math.max(MIN, r.h - 2));
      const rx = r.x + rng.int(1, Math.max(1, r.w - rw - 1));
      const ry = r.y + rng.int(1, Math.max(1, r.h - rh - 1));
      const room = { x: rx, y: ry, w: rw, h: rh };
      rooms.push(room);
      continue;
    }
    const splitH = canH && (!canV || rng.next() < 0.5);
    if (splitH) {
      const cut = rng.int(r.x + MIN, r.x + r.w - MIN);
      regions.push({ x: r.x, y: r.y, w: cut - r.x, h: r.h });
      regions.push({ x: cut, y: r.y, w: r.x + r.w - cut, h: r.h });
      steps.push({
        label: `BSP 垂直切割 x=${cut}`,
        grid: cloneGrid(grid),
      });
    } else {
      const cut = rng.int(r.y + MIN, r.y + r.h - MIN);
      regions.push({ x: r.x, y: r.y, w: r.w, h: cut - r.y });
      regions.push({ x: r.x, y: cut, w: r.w, h: r.y + r.h - cut });
      steps.push({
        label: `BSP 水平切割 y=${cut}`,
        grid: cloneGrid(grid),
      });
    }
  }

  for (const room of rooms) {
    carveRoom(grid, room);
  }
  steps.push({ label: "雕琢矩形厅堂", grid: cloneGrid(grid) });

  const centers = rooms.map(roomCenter);
  if (centers.length === 0) {
    const fallback = { x: MAP_W >> 1, y: MAP_H >> 1, w: 8, h: 6 };
    carveRoom(grid, fallback);
    rooms.push(fallback);
    centers.push(roomCenter(fallback));
  }

  const connected = new Set([0]);
  const edges = [];
  for (let i = 0; i < centers.length; i++) {
    for (let j = i + 1; j < centers.length; j++) {
      const a = centers[i];
      const b = centers[j];
      const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      edges.push({ i, j, d });
    }
  }
  edges.sort((a, b) => a.d - b.d);
  const ufParent = centers.map((_, i) => i);
  function find(x) {
    while (ufParent[x] !== x) x = ufParent[x];
    return x;
  }
  function unite(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    ufParent[rb] = ra;
    return true;
  }

  for (const e of edges) {
    if (unite(e.i, e.j)) {
      const a = centers[e.i];
      const b = centers[e.j];
      carveCorridor(grid, a.x, a.y, b.x, b.y, TILE.FLOOR);
    }
  }
  steps.push({ label: "最小生成树走廊", grid: cloneGrid(grid) });

  for (const e of edges) {
    if (rng.next() < 0.22) {
      const a = centers[e.i];
      const b = centers[e.j];
      carveCorridor(grid, a.x, a.y, b.x, b.y, TILE.FLOOR);
    }
  }
  steps.push({ label: "回环支路", grid: cloneGrid(grid) });

  return { grid, rooms, centers };
}

function cellularGenerate(rng, steps) {
  const grid = createEmptyGrid(TILE.WALL);
  steps.push({ label: "实心岩壁", grid: cloneGrid(grid) });
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      grid[y][x] = rng.next() < 0.42 ? TILE.FLOOR : TILE.WALL;
    }
  }
  steps.push({ label: "随机噪点种子", grid: cloneGrid(grid) });

  for (let iter = 0; iter < 5; iter++) {
    const next = cloneGrid(grid);
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 1; x < MAP_W - 1; x++) {
        const walls = countWallNeighbors(grid, x, y);
        next[y][x] = walls > 4 ? TILE.WALL : TILE.FLOOR;
      }
    }
    for (let y = 0; y < MAP_H; y++) grid[y].set(next[y]);
    steps.push({ label: `元胞平滑 第 ${iter + 1} 轮`, grid: cloneGrid(grid) });
  }

  const rooms = [];
  const centers = [];
  return { grid, rooms, centers };
}

function hybridErode(rng, grid, steps) {
  const eroded = cloneGrid(grid);
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (eroded[y][x] !== TILE.FLOOR) continue;
      const walls = countWallNeighbors(eroded, x, y);
      if (walls >= 6 && rng.next() < 0.55) eroded[y][x] = TILE.WALL;
      else if (walls <= 3 && rng.next() < 0.08) eroded[y][x] = TILE.FLOOR;
    }
  }
  for (let y = 0; y < MAP_H; y++) grid[y].set(eroded[y]);
  steps.push({ label: "洞穴侵蚀叠层", grid: cloneGrid(grid) });
}

function largestFloorComponent(grid) {
  let best = null;
  let bestSize = 0;
  const seen = new Uint8Array(MAP_W * MAP_H);
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      const id = y * MAP_W + x;
      if (seen[id] || grid[y][x] !== TILE.FLOOR) continue;
      const q = [[x, y]];
      seen[id] = 1;
      const cells = [[x, y]];
      let qi = 0;
      while (qi < q.length) {
        const [cx, cy] = q[qi++];
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
          const nid = ny * MAP_W + nx;
          if (seen[nid] || grid[ny][nx] !== TILE.FLOOR) continue;
          seen[nid] = 1;
          q.push([nx, ny]);
          cells.push([nx, ny]);
        }
      }
      if (cells.length > bestSize) {
        bestSize = cells.length;
        best = cells;
      }
    }
  }
  return best;
}

function pickSpawn(grid, rng, avoid = null) {
  const floors = [];
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (grid[y][x] === TILE.FLOOR) {
        if (avoid && Math.abs(x - avoid.x) + Math.abs(y - avoid.y) < 8) continue;
        floors.push([x, y]);
      }
    }
  }
  if (!floors.length) return { x: MAP_W >> 1, y: MAP_H >> 1 };
  const [x, y] = rng.pick(floors);
  return { x, y };
}

function placeFeatures(grid, rng, start, steps) {
  const specials = [];
  const stairs = pickSpawn(grid, rng, start);
  grid[stairs.y][stairs.x] = TILE.STAIRS;
  specials.push(stairs);

  const featureCount = rng.int(4, 7);
  for (let i = 0; i < featureCount; i++) {
    const p = pickSpawn(grid, rng, start);
    if (grid[p.y][p.x] !== TILE.FLOOR) continue;
    const roll = rng.next();
    if (roll < 0.25) grid[p.y][p.x] = TILE.OIL;
    else if (roll < 0.4) grid[p.y][p.x] = TILE.SPIKES;
    else if (roll < 0.55) grid[p.y][p.x] = TILE.CHEST;
    else if (roll < 0.75) grid[p.y][p.x] = TILE.TORCH;
    else grid[p.y][p.x] = TILE.BARREL;
    specials.push(p);
  }
  steps.push({ label: "陷阱与战利品落位", grid: cloneGrid(grid) });
  return { stairs, specials };
}

/**
 * @param {string} mode
 * @param {number} seed
 * @param {{ recordSteps?: boolean }} [opts]
 */
export function generateDungeon(mode, seed, opts = {}) {
  const recordSteps = opts.recordSteps !== false;
  const rng = createRng(seed);
  /** @type {GenStep[]} */
  const steps = [];
  let grid;
  let rooms = [];
  let centers = [];

  if (mode === GEN_MODE.BSP) {
    ({ grid, rooms, centers } = bspRooms(rng, steps));
  } else if (mode === GEN_MODE.CA) {
    ({ grid, rooms, centers } = cellularGenerate(rng, steps));
    const comp = largestFloorComponent(grid);
    if (comp) {
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) grid[y][x] = TILE.WALL;
      }
      for (const [x, y] of comp) grid[y][x] = TILE.FLOOR;
    }
    steps.push({ label: "保留最大溶洞", grid: cloneGrid(grid) });
  } else {
    ({ grid, rooms, centers } = bspRooms(rng, steps));
    hybridErode(rng, grid, steps);
  }

  const start = centers.length
    ? rng.pick(centers)
    : pickSpawn(grid, rng);
  if (grid[start.y][start.x] === TILE.WALL) {
    grid[start.y][start.x] = TILE.FLOOR;
  }

  const { stairs, specials } = placeFeatures(grid, rng, start, steps);
  ensureConnectivity(grid, start, [stairs, ...specials], TILE.FLOOR);
  steps.push({ label: "连通性校正", grid: cloneGrid(grid) });

  const reachable = floodReachable(grid, start.x, start.y);
  let floorCount = 0;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (isWalkable(grid[y][x]) && reachable[y * MAP_W + x]) floorCount++;
    }
  }

  const result = {
    seed,
    mode,
    grid,
    rooms,
    playerStart: start,
    stairs,
    specials,
    floorCount,
    width: MAP_W,
    height: MAP_H,
  };

  if (!recordSteps) return result;
  return Object.assign(result, {
    stepper: new DungeonStepper(steps, result),
    steps,
  });
}

export function stringSeed(input) {
  let h = 2166136261 >>> 0;
  const s = String(input);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}