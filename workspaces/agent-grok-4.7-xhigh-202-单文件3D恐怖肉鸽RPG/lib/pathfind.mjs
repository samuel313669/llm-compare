const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const TILE = { WALL: 0, FLOOR: 1, DOOR: 2, PILLAR: 3 };

export function isWalkableCell(grid, x, y, allowDoor = false) {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return false;
  const t = grid[y][x];
  if (t === TILE.FLOOR) return true;
  if (allowDoor && t === TILE.DOOR) return true;
  return false;
}

function heuristic(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * A* on a 4-connected grid.
 * @param {number[][]|Uint8Array[]} grid
 */
export function findPath(grid, sx, sy, tx, ty, blocked = () => false, allowDoor = false) {
  const W = grid[0].length;
  const H = grid.length;
  if (!isWalkableCell(grid, tx, ty, allowDoor) && !(tx === sx && ty === sy)) return null;
  if (sx === tx && sy === ty) return [];
  if (!isWalkableCell(grid, sx, sy, allowDoor) && grid[sy]?.[sx] !== TILE.DOOR) return null;

  const start = sy * W + sx;
  const goal = ty * W + tx;
  const gScore = new Float64Array(W * H).fill(Infinity);
  const parent = new Int32Array(W * H).fill(-1);
  const open = [start];
  const inOpen = new Uint8Array(W * H);
  gScore[start] = 0;
  inOpen[start] = 1;

  while (open.length) {
    let bestI = 0;
    let bestF = Infinity;
    for (let i = 0; i < open.length; i++) {
      const id = open[i];
      const f = gScore[id] + heuristic(id % W, (id / W) | 0, tx, ty);
      if (f < bestF) {
        bestF = f;
        bestI = i;
      }
    }
    const cur = open[bestI];
    open[bestI] = open[open.length - 1];
    open.pop();
    inOpen[cur] = 0;
    if (cur === goal) break;

    const cx = cur % W;
    const cy = (cur / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkableCell(grid, nx, ny, allowDoor)) continue;
      const ni = ny * W + nx;
      if (blocked(nx, ny) && ni !== goal) continue;
      const ng = gScore[cur] + 1;
      if (ng >= gScore[ni]) continue;
      gScore[ni] = ng;
      parent[ni] = cur;
      if (!inOpen[ni]) {
        open.push(ni);
        inOpen[ni] = 1;
      }
    }
  }

  if (parent[goal] === -1) return null;
  const path = [];
  let c = goal;
  while (c !== start && c !== -1) {
    path.push({ x: c % W, y: (c / W) | 0 });
    c = parent[c];
  }
  path.reverse();
  return path;
}

export function bfsDistance(grid, sx, sy, allowDoor = false) {
  const W = grid[0].length;
  const H = grid.length;
  const dist = new Int32Array(W * H).fill(-1);
  if (!isWalkableCell(grid, sx, sy, allowDoor)) return dist;
  const q = [[sx, sy]];
  dist[sy * W + sx] = 0;
  let qi = 0;
  while (qi < q.length) {
    const [x, y] = q[qi++];
    const d = dist[y * W + x];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkableCell(grid, nx, ny, allowDoor)) continue;
      const ni = ny * W + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = d + 1;
      q.push([nx, ny]);
    }
  }
  return dist;
}

export function lineOfSight(grid, x0, y0, x1, y1, allowDoor = false) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (true) {
    if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) {
      if (!isWalkableCell(grid, x, y, allowDoor)) return false;
    }
    if (x === x1 && y === y1) return true;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}
