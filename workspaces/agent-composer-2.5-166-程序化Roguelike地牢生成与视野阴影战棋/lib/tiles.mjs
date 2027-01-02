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
};

export const GEN_MODE = {
  BSP: "bsp",
  CA: "ca",
  HYBRID: "hybrid",
};

/** @param {number} t */
export function isWalkable(t) {
  return (
    t === TILE.FLOOR ||
    t === TILE.STAIRS ||
    t === TILE.OIL ||
    t === TILE.SPIKES ||
    t === TILE.CHEST ||
    t === TILE.TORCH ||
    t === TILE.BARREL
  );
}

/** Base terrain for memory fog (hides dynamic entities). */
export function baseTerrain(t) {
  if (t === TILE.OIL) return TILE.OIL;
  if (t === TILE.SPIKES) return TILE.SPIKES;
  if (t === TILE.STAIRS) return TILE.STAIRS;
  if (isWalkable(t)) return TILE.FLOOR;
  return TILE.WALL;
}

export function createEmptyGrid(fill = TILE.WALL) {
  const g = new Array(MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    g[y] = new Uint8Array(MAP_W).fill(fill);
  }
  return g;
}

export function cloneGrid(grid) {
  return grid.map((row) => new Uint8Array(row));
}