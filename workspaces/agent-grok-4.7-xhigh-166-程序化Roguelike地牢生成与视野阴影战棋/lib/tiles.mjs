export const MAP_W = 70;
export const MAP_H = 45;

export const TILE = {
  WALL: 0,
  FLOOR: 1,
  STAIRS: 2,
  OIL: 3,
  SPIKES: 4,
  CHEST: 5,
  TORCH: 6,
  BARREL: 7,
  GOLD: 8,
};

export const GEN_MODE = {
  BSP: "bsp",
  CA: "ca",
  HYBRID: "hybrid",
};

export function isWalkable(t) {
  return (
    t === TILE.FLOOR ||
    t === TILE.STAIRS ||
    t === TILE.OIL ||
    t === TILE.SPIKES ||
    t === TILE.CHEST ||
    t === TILE.TORCH ||
    t === TILE.BARREL ||
    t === TILE.GOLD
  );
}

export function isOpaque(t) {
  return t === TILE.WALL;
}

/** Static terrain remembered by fog — never leaks live actors. */
export function baseTerrain(t) {
  if (t === TILE.OIL) return TILE.OIL;
  if (t === TILE.SPIKES) return TILE.SPIKES;
  if (t === TILE.STAIRS) return TILE.STAIRS;
  if (t === TILE.CHEST) return TILE.CHEST;
  if (t === TILE.TORCH) return TILE.TORCH;
  if (t === TILE.BARREL) return TILE.BARREL;
  if (isWalkable(t)) return TILE.FLOOR;
  return TILE.WALL;
}

export function createEmptyGrid(fill = TILE.WALL, w = MAP_W, h = MAP_H) {
  const g = new Array(h);
  for (let y = 0; y < h; y++) {
    g[y] = new Uint8Array(w).fill(fill);
  }
  return g;
}

export function cloneGrid(grid) {
  return grid.map((row) => new Uint8Array(row));
}

export function inBounds(x, y, w = MAP_W, h = MAP_H) {
  return x >= 0 && y >= 0 && x < w && y < h;
}

export function idx(x, y, w = MAP_W) {
  return y * w + x;
}

export function countWalkable(grid) {
  let n = 0;
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      if (isWalkable(row[x])) n++;
    }
  }
  return n;
}

export const DIRS4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const DIRS8 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
