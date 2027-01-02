const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function heuristic(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function isWalkableCell(grid, x, y) {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return false;
  return grid[y][x] === 1;
}

/**
 * A* on grid (floor = 1)
 * @param {Uint8Array[]} grid
 */
export function findPath(grid, sx, sy, tx, ty, blocked = () => false) {
  const W = grid[0].length;
  const H = grid.length;
  if (!isWalkableCell(grid, tx, ty)) return null;
  if (sx === tx && sy === ty) return [];
  const start = sy * W + sx;
  const goal = ty * W + tx;
  const g = new Float64Array(W * H).fill(Infinity);
  const parent = new Int32Array(W * H).fill(-1);
  const open = [start];
  g[start] = 0;

  while (open.length) {
    open.sort(
      (a, b) =>
        g[a] + heuristic(a % W, (a / W) | 0, tx, ty) - (g[b] + heuristic(b % W, (b / W) | 0, tx, ty)),
    );
    const cur = open.shift();
    if (cur === goal) break;
    const cx = cur % W;
    const cy = (cur / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkableCell(grid, nx, ny)) continue;
      const ni = ny * W + nx;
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
    path.push({ x: c % W, y: (c / W) | 0 });
    c = parent[c];
  }
  path.reverse();
  return path;
}

export function bfsDistance(grid, sx, sy) {
  const W = grid[0].length;
  const H = grid.length;
  const dist = new Int32Array(W * H).fill(-1);
  const q = [[sx, sy]];
  dist[sy * W + sx] = 0;
  let qi = 0;
  while (qi < q.length) {
    const [x, y] = q[qi++];
    const d = dist[y * W + x];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkableCell(grid, nx, ny)) continue;
      const ni = ny * W + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = d + 1;
      q.push([nx, ny]);
    }
  }
  return dist;
}