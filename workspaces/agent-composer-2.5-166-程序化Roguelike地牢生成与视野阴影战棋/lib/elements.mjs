import { MAP_W, TILE } from "./tiles.mjs";

/** @typedef {{ x:number, y:number, turns:number, dmg:number }} Cloud */

export const CELL_FLAG = {
  FIRE: 1,
  BURNING_GROUND: 2,
};

/**
 * Ignite oil and propagate fire each turn.
 * @param {Uint8Array[]} grid
 * @param {Uint8Array} cellFlags bitmap MAP_W*MAP_H
 * @param {Cloud[]} clouds
 */
export function tickFireSpread(grid, cellFlags, clouds, turn = 0) {
  const toIgnite = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      const id = y * MAP_W + x;
      if (!(cellFlags[id] & CELL_FLAG.FIRE)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (grid[ny]?.[nx] === TILE.OIL) toIgnite.push([nx, ny]);
      }
    }
  }
  for (const [x, y] of toIgnite) {
    const id = y * MAP_W + x;
    grid[y][x] = TILE.FLOOR;
    cellFlags[id] |= CELL_FLAG.FIRE | CELL_FLAG.BURNING_GROUND;
  }
  for (let i = cellFlags.length - 1; i >= 0; i--) {
    if (cellFlags[i] & CELL_FLAG.FIRE) {
      cellFlags[i] &= ~CELL_FLAG.FIRE;
      cellFlags[i] |= CELL_FLAG.BURNING_GROUND;
    } else if (cellFlags[i] & CELL_FLAG.BURNING_GROUND) {
      if ((turn + i) % 3 === 0) cellFlags[i] &= ~CELL_FLAG.BURNING_GROUND;
    }
  }
}

export function igniteCell(grid, cellFlags, x, y) {
  const id = y * MAP_W + x;
  if (grid[y][x] === TILE.OIL) {
    grid[y][x] = TILE.FLOOR;
    cellFlags[id] |= CELL_FLAG.FIRE | CELL_FLAG.BURNING_GROUND;
    return true;
  }
  if (grid[y][x] === TILE.BARREL) {
    grid[y][x] = TILE.FLOOR;
    cellFlags[id] |= CELL_FLAG.FIRE | CELL_FLAG.BURNING_GROUND;
    return true;
  }
  return false;
}

export function addPoisonCloud(clouds, x, y, turns = 4, dmg = 2) {
  clouds.push({ x, y, turns, dmg, r: 2 });
}

export function tickPoisonClouds(clouds) {
  for (const c of clouds) c.turns -= 1;
  return clouds.filter((c) => c.turns > 0);
}

export function poisonAt(clouds, x, y) {
  for (const c of clouds) {
    if (Math.abs(c.x - x) + Math.abs(c.y - y) <= c.r) return c.dmg;
  }
  return 0;
}

export function spikeDamage(tile) {
  return tile === TILE.SPIKES ? 3 : 0;
}