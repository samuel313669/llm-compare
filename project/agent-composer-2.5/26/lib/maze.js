import { CELL_EMPTY, CELL_WALL, CELL_MUD } from './constants.js';
import { setCell, getCell, isWalkable, inBounds } from './grid.js';

/** Fill entire grid with walls, then carve. */
export function prepareWalledGrid(grid) {
  grid.cells.fill(CELL_WALL);
}

export function* carveRecursiveBacktracker(grid, sx = 1, sy = 1) {
  prepareWalledGrid(grid);
  const stack = [{ x: sx, y: sy }];
  setCell(grid, sx, sy, CELL_EMPTY);
  yield { type: 'cell', x: sx, y: sy, cell: CELL_EMPTY };

  const dirs = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
  ];

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const neighbors = [];
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (inBounds(grid, nx, ny) && getCell(grid, nx, ny) === CELL_WALL) {
        neighbors.push({ nx, ny, wx: cur.x + dx / 2, wy: cur.y + dy / 2 });
      }
    }
    if (!neighbors.length) {
      stack.pop();
      continue;
    }
    const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
    setCell(grid, pick.wx, pick.wy, CELL_EMPTY);
    setCell(grid, pick.nx, pick.ny, CELL_EMPTY);
    yield { type: 'cell', x: pick.wx, y: pick.wy, cell: CELL_EMPTY };
    yield { type: 'cell', x: pick.nx, y: pick.ny, cell: CELL_EMPTY };
    stack.push({ x: pick.nx, y: pick.ny });
  }
}

export function* carveRecursiveDivision(grid) {
  prepareWalledGrid(grid);
  for (let y = 1; y < grid.rows - 1; y++) {
    for (let x = 1; x < grid.cols - 1; x++) {
      setCell(grid, x, y, CELL_EMPTY);
    }
  }
  yield { type: 'frame' };

  function* divide(x1, y1, x2, y2) {
    const w = x2 - x1 + 1;
    const h = y2 - y1 + 1;
    if (w < 3 && h < 3) return;

    const horizontal = h > w ? true : w > h ? false : Math.random() < 0.5;

    if (horizontal && h >= 3) {
      const wy = y1 + 1 + Math.floor(Math.random() * (h - 1));
      const gapX = x1 + Math.floor(Math.random() * w);
      for (let x = x1; x <= x2; x++) {
        if (x === gapX) continue;
        setCell(grid, x, wy, CELL_WALL);
        yield { type: 'cell', x, y: wy, cell: CELL_WALL };
      }
      yield* divide(x1, y1, x2, wy - 1);
      yield* divide(x1, wy + 1, x2, y2);
    } else if (w >= 3) {
      const wx = x1 + 1 + Math.floor(Math.random() * (w - 1));
      const gapY = y1 + Math.floor(Math.random() * h);
      for (let y = y1; y <= y2; y++) {
        if (y === gapY) continue;
        setCell(grid, wx, y, CELL_WALL);
        yield { type: 'cell', x: wx, y, cell: CELL_WALL };
      }
      yield* divide(x1, y1, wx - 1, y2);
      yield* divide(wx + 1, y1, x2, y2);
    }
  }

  yield* divide(1, 1, grid.cols - 2, grid.rows - 2);
  mergeComponents(grid);
  yield { type: 'merge' };
}

export function* scatterRandomTerrain(grid, wallDensity = 0.28, mudDensity = 0.12) {
  prepareWalledGrid(grid);
  for (let y = 1; y < grid.rows - 1; y++) {
    for (let x = 1; x < grid.cols - 1; x++) {
      const r = Math.random();
      let cell = CELL_EMPTY;
      if (r < wallDensity) cell = CELL_WALL;
      else if (r < wallDensity + mudDensity) cell = CELL_MUD;
      setCell(grid, x, y, cell);
      yield { type: 'cell', x, y, cell };
    }
  }
}

export function countWalkable(grid) {
  let n = 0;
  for (let i = 0; i < grid.cells.length; i++) {
    if (grid.cells[i] !== CELL_WALL) n++;
  }
  return n;
}

function componentSizes(grid) {
  const seen = new Set();
  const sizes = [];
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      if (!isWalkable(grid, x, y) || seen.has(`${x},${y}`)) continue;
      let size = 0;
      const q = [{ x, y }];
      seen.add(`${x},${y}`);
      while (q.length) {
        const c = q.shift();
        size++;
        for (const [dx, dy] of dirs) {
          const nx = c.x + dx;
          const ny = c.y + dy;
          const k = `${nx},${ny}`;
          if (!inBounds(grid, nx, ny) || seen.has(k) || !isWalkable(grid, nx, ny)) continue;
          seen.add(k);
          q.push({ x: nx, y: ny });
        }
      }
      sizes.push(size);
    }
  }
  return sizes;
}

/** Break walls between disconnected walkable components until one remains. */
export function mergeComponents(grid) {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let guard = 0; guard < 500; guard++) {
    const sizes = componentSizes(grid);
    if (sizes.length <= 1) return;
    const label = labelComponents(grid);
    let merged = false;
    for (let y = 1; y < grid.rows - 1; y++) {
      for (let x = 1; x < grid.cols - 1; x++) {
        if (getCell(grid, x, y) !== CELL_WALL) continue;
        const sides = dirs
          .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
          .filter((p) => inBounds(grid, p.x, p.y) && isWalkable(grid, p.x, p.y));
        if (sides.length < 2) continue;
        const tags = new Set(sides.map((p) => label.get(`${p.x},${p.y}`)));
        if (tags.size < 2) continue;
        setCell(grid, x, y, CELL_EMPTY);
        merged = true;
        break;
      }
      if (merged) break;
    }
    if (!merged) return;
  }
}

function labelComponents(grid) {
  const label = new Map();
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  let id = 0;
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const k = `${x},${y}`;
      if (!isWalkable(grid, x, y) || label.has(k)) continue;
      id++;
      const q = [{ x, y }];
      label.set(k, id);
      while (q.length) {
        const c = q.shift();
        for (const [dx, dy] of dirs) {
          const nx = c.x + dx;
          const ny = c.y + dy;
          const nk = `${nx},${ny}`;
          if (!inBounds(grid, nx, ny) || label.has(nk) || !isWalkable(grid, nx, ny)) continue;
          label.set(nk, id);
          q.push({ x: nx, y: ny });
        }
      }
    }
  }
  return label;
}

export function bfsReachable(grid, start) {
  const q = [start];
  const seen = new Set([`${start.x},${start.y}`]);
  let count = 0;
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  while (q.length) {
    const { x, y } = q.shift();
    if (!isWalkable(grid, x, y)) continue;
    count++;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const k = `${nx},${ny}`;
      if (!inBounds(grid, nx, ny) || seen.has(k) || !isWalkable(grid, nx, ny)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return count;
}