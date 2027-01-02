import { MAP_W, MAP_H, isWalkable } from "./tiles.mjs";

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * @param {Uint8Array[]} grid
 * @param {number} sx
 * @param {number} sy
 */
export function floodReachable(grid, sx, sy) {
  const seen = new Uint8Array(MAP_W * MAP_H);
  if (!isWalkable(grid[sy][sx])) return seen;
  const q = [[sx, sy]];
  seen[sy * MAP_W + sx] = 1;
  let qi = 0;
  while (qi < q.length) {
    const [x, y] = q[qi++];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const id = ny * MAP_W + nx;
      if (seen[id]) continue;
      if (!isWalkable(grid[ny][nx])) continue;
      seen[id] = 1;
      q.push([nx, ny]);
    }
  }
  return seen;
}

export function isReachable(grid, sx, sy, tx, ty) {
  const seen = floodReachable(grid, sx, sy);
  return !!seen[ty * MAP_W + tx];
}

/**
 * Carve L-shaped corridor between two points.
 * @param {Uint8Array[]} grid
 */
export function carveCorridor(grid, x1, y1, x2, y2, floorVal) {
  let x = x1;
  let y = y1;
  while (x !== x2) {
    if (isWalkable(grid[y][x]) || grid[y][x] === floorVal) grid[y][x] = floorVal;
    else grid[y][x] = floorVal;
    x += x2 > x ? 1 : -1;
  }
  while (y !== y2) {
    grid[y][x] = floorVal;
    y += y2 > y ? 1 : -1;
  }
  grid[y][x] = floorVal;
}

/**
 * Ensure all walkable special tiles connect to start.
 * @param {{x:number,y:number}[]} points
 */
export function ensureConnectivity(grid, start, points, floorVal) {
  let reachable = floodReachable(grid, start.x, start.y);
  for (const p of points) {
    if (reachable[p.y * MAP_W + p.x]) continue;
    carveCorridor(grid, start.x, start.y, p.x, p.y, floorVal);
    reachable = floodReachable(grid, start.x, start.y);
  }
}