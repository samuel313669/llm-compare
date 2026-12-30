import { MAP_W, MAP_H, TILE, isWalkable, inBounds, DIRS4 } from "./tiles.mjs";

export function floodReachable(grid, sx, sy) {
  const h = grid.length;
  const w = grid[0].length;
  const seen = new Uint8Array(w * h);
  if (!inBounds(sx, sy, w, h) || !isWalkable(grid[sy][sx])) return seen;
  const qx = [sx];
  const qy = [sy];
  seen[sy * w + sx] = 1;
  let qi = 0;
  while (qi < qx.length) {
    const x = qx[qi];
    const y = qy[qi];
    qi++;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny, w, h)) continue;
      const i = ny * w + nx;
      if (seen[i] || !isWalkable(grid[ny][nx])) continue;
      seen[i] = 1;
      qx.push(nx);
      qy.push(ny);
    }
  }
  return seen;
}

export function isReachable(grid, x0, y0, x1, y1) {
  const seen = floodReachable(grid, x0, y0);
  const w = grid[0].length;
  if (x1 < 0 || y1 < 0 || y1 >= grid.length || x1 >= w) return false;
  return seen[y1 * w + x1] === 1;
}

export function collectRegions(grid) {
  const h = grid.length;
  const w = grid[0].length;
  const seen = new Uint8Array(w * h);
  const regions = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (seen[i] || !isWalkable(grid[y][x])) continue;
      const cells = [];
      const qx = [x];
      const qy = [y];
      seen[i] = 1;
      let qi = 0;
      while (qi < qx.length) {
        const cx = qx[qi];
        const cy = qy[qi];
        qi++;
        cells.push({ x: cx, y: cy });
        for (const [dx, dy] of DIRS4) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!inBounds(nx, ny, w, h)) continue;
          const ni = ny * w + nx;
          if (seen[ni] || !isWalkable(grid[ny][nx])) continue;
          seen[ni] = 1;
          qx.push(nx);
          qy.push(ny);
        }
      }
      regions.push(cells);
    }
  }
  regions.sort((a, b) => b.length - a.length);
  return regions;
}

function carveLine(grid, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const h = grid.length;
  const w = grid[0].length;
  const stamp = (cx, cy) => {
    if (cx <= 0 || cy <= 0 || cx >= w - 1 || cy >= h - 1) return;
    if (grid[cy][cx] === TILE.WALL) grid[cy][cx] = TILE.FLOOR;
  };
  stamp(x, y);
  while (x !== x1) {
    x += x < x1 ? 1 : -1;
    stamp(x, y);
  }
  while (y !== y1) {
    y += y < y1 ? 1 : -1;
    stamp(x, y);
  }
}

function closestPair(a, b) {
  let best = Infinity;
  let pa = a[0];
  let pb = b[0];
  const stepA = Math.max(1, Math.floor(a.length / 48));
  const stepB = Math.max(1, Math.floor(b.length / 48));
  for (let i = 0; i < a.length; i += stepA) {
    for (let j = 0; j < b.length; j += stepB) {
      const d = Math.abs(a[i].x - b[j].x) + Math.abs(a[i].y - b[j].y);
      if (d < best) {
        best = d;
        pa = a[i];
        pb = b[j];
      }
    }
  }
  return { a: pa, b: pb, dist: best };
}

/** Join every walkable pocket so the dungeon has no sealed vaults. */
export function connectAllRegions(grid, rng) {
  let regions = collectRegions(grid);
  if (regions.length <= 1) return regions[0] || [];
  const main = regions[0].slice();
  for (let r = 1; r < regions.length; r++) {
    const pair = closestPair(main, regions[r]);
    const horizFirst = rng ? rng.chance(0.5) : true;
    if (horizFirst) carveLine(grid, pair.a.x, pair.a.y, pair.b.x, pair.b.y);
    else {
      let x = pair.a.x;
      let y = pair.a.y;
      const stamp = (cx, cy) => {
        if (cx <= 0 || cy <= 0 || cx >= grid[0].length - 1 || cy >= grid.length - 1) return;
        if (grid[cy][cx] === TILE.WALL) grid[cy][cx] = TILE.FLOOR;
      };
      stamp(x, y);
      while (y !== pair.b.y) {
        y += y < pair.b.y ? 1 : -1;
        stamp(x, y);
      }
      while (x !== pair.b.x) {
        x += x < pair.b.x ? 1 : -1;
        stamp(x, y);
      }
    }
    for (const c of regions[r]) main.push(c);
  }
  return collectRegions(grid)[0] || [];
}

export function ensureBorderWalls(grid) {
  const h = grid.length;
  const w = grid[0].length;
  for (let x = 0; x < w; x++) {
    grid[0][x] = TILE.WALL;
    grid[h - 1][x] = TILE.WALL;
  }
  for (let y = 0; y < h; y++) {
    grid[y][0] = TILE.WALL;
    grid[y][w - 1] = TILE.WALL;
  }
}

export function walkableCells(grid) {
  const cells = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[0].length - 1; x++) {
      if (isWalkable(grid[y][x])) cells.push({ x, y });
    }
  }
  return cells;
}

export { MAP_W, MAP_H };
