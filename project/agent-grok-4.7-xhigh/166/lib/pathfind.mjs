import { isWalkable, DIRS4 } from "./tiles.mjs";

function key(x, y) {
  return `${x},${y}`;
}

function heuristic(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * A* on a 4-connected grid. Returns steps excluding start, including goal.
 * `blocked(x,y)` marks extra occupancy (units), walls still come from the grid.
 */
export function findPath(grid, x0, y0, x1, y1, blocked) {
  const h = grid.length;
  const w = grid[0].length;
  if (x0 === x1 && y0 === y1) return [];
  if (x1 < 0 || y1 < 0 || x1 >= w || y1 >= h) return null;
  if (!isWalkable(grid[y1][x1]) && !(x1 === x0 && y1 === y0)) {
    if (!isWalkable(grid[y1][x1])) return null;
  }

  const open = [{ x: x0, y: y0, g: 0, f: heuristic(x0, y0, x1, y1) }];
  const came = new Map();
  const gScore = new Map([[key(x0, y0), 0]]);
  const closed = new Set();

  while (open.length) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestI].f) bestI = i;
    }
    const cur = open.splice(bestI, 1)[0];
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.x === x1 && cur.y === y1) {
      const path = [];
      let k = ck;
      let node = { x: x1, y: y1 };
      while (!(node.x === x0 && node.y === y0)) {
        path.push({ x: node.x, y: node.y });
        const prev = came.get(k);
        if (!prev) break;
        node = prev;
        k = key(node.x, node.y);
      }
      path.reverse();
      return path;
    }
    for (const [dx, dy] of DIRS4) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!isWalkable(grid[ny][nx])) continue;
      if (blocked && blocked(nx, ny) && !(nx === x1 && ny === y1)) continue;
      const nk = key(nx, ny);
      const tentative = cur.g + 1;
      if (tentative >= (gScore.get(nk) ?? Infinity)) continue;
      came.set(nk, { x: cur.x, y: cur.y });
      gScore.set(nk, tentative);
      open.push({ x: nx, y: ny, g: tentative, f: tentative + heuristic(nx, ny, x1, y1) });
    }
  }
  return null;
}

/** Dijkstra distance map from a source; Infinity if unreachable. */
export function dijkstraMap(grid, sx, sy, blocked) {
  const h = grid.length;
  const w = grid[0].length;
  const dist = new Float64Array(w * h);
  dist.fill(Infinity);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return dist;
  const qx = [sx];
  const qy = [sy];
  dist[sy * w + sx] = 0;
  let qi = 0;
  while (qi < qx.length) {
    const x = qx[qi];
    const y = qy[qi];
    qi++;
    const base = dist[y * w + x];
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!isWalkable(grid[ny][nx])) continue;
      if (blocked && blocked(nx, ny) && !(nx === sx && ny === sy)) continue;
      const i = ny * w + nx;
      if (base + 1 < dist[i]) {
        dist[i] = base + 1;
        qx.push(nx);
        qy.push(ny);
      }
    }
  }
  return dist;
}

export function stepToward(grid, x, y, tx, ty, blocked) {
  const path = findPath(grid, x, y, tx, ty, blocked);
  if (!path || !path.length) return null;
  return path[0];
}

export function lineCells(x0, y0, x1, y1) {
  const cells = [];
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (!(x === x1 && y === y1)) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    cells.push({ x, y });
    if (cells.length > 64) break;
  }
  return cells;
}

export function hasLos(grid, x0, y0, x1, y1) {
  const cells = lineCells(x0, y0, x1, y1);
  for (let i = 0; i < cells.length - 1; i++) {
    const c = cells[i];
    if (!isWalkable(grid[c.y][c.x])) return false;
  }
  return true;
}
