import { MAP_W, MAP_H, isWalkable } from "./tiles.mjs";

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function heuristic(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * @param {Uint8Array[]} grid
 * @param {number} sx
 * @param {number} sy
 * @param {number} tx
 * @param {number} ty
 * @param {(x:number,y:number)=>boolean} [blocked] extra blocked cells (units)
 */
export function findPath(grid, sx, sy, tx, ty, blocked = () => false) {
  if (!isWalkable(grid[ty]?.[tx])) return null;
  if (sx === tx && sy === ty) return [];
  const start = sy * MAP_W + sx;
  const goal = ty * MAP_W + tx;
  const g = new Float64Array(MAP_W * MAP_H).fill(Infinity);
  const parent = new Int32Array(MAP_W * MAP_H).fill(-1);
  const open = [start];
  g[start] = 0;

  while (open.length) {
    open.sort((a, b) => g[a] + heuristic(a % MAP_W, (a / MAP_W) | 0, tx, ty) - (g[b] + heuristic(b % MAP_W, (b / MAP_W) | 0, tx, ty)));
    const cur = open.shift();
    if (cur === goal) break;
    const cx = cur % MAP_W;
    const cy = (cur / MAP_W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const ni = ny * MAP_W + nx;
      if (!isWalkable(grid[ny][nx])) continue;
      if (blocked(nx, ny) && ni !== goal) continue;
      const ng = g[cur] + 1;
      if (ng >= g[ni]) continue;
      g[ni] = ng;
      parent[ni] = cur;
      if (!open.includes(ni)) open.push(ni);
    }
  }

  if (parent[goal] === -1 && start !== goal) return null;
  const path = [];
  let c = goal;
  while (c !== start && c !== -1) {
    path.push({ x: c % MAP_W, y: (c / MAP_W) | 0 });
    c = parent[c];
  }
  path.reverse();
  return path;
}

export function nextStepToward(grid, sx, sy, tx, ty, blocked) {
  const path = findPath(grid, sx, sy, tx, ty, blocked);
  if (!path || path.length === 0) return null;
  return path[0];
}