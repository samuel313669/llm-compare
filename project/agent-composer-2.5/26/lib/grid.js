import {
  COLS,
  ROWS,
  CELL_EMPTY,
  CELL_WALL,
  CELL_MUD,
  COST_NORMAL,
  COST_MUD,
  COST_WALL,
} from './constants.js';

export function createGrid(cols = COLS, rows = ROWS) {
  const cells = new Uint8Array(cols * rows);
  return { cols, rows, cells };
}

export function idx(grid, x, y) {
  return y * grid.cols + x;
}

export function inBounds(grid, x, y) {
  return x >= 0 && x < grid.cols && y >= 0 && y < grid.rows;
}

export function getCell(grid, x, y) {
  return grid.cells[idx(grid, x, y)];
}

export function setCell(grid, x, y, type) {
  if (inBounds(grid, x, y)) grid.cells[idx(grid, x, y)] = type;
}

export function cellCost(grid, x, y) {
  const t = getCell(grid, x, y);
  if (t === CELL_WALL) return COST_WALL;
  if (t === CELL_MUD) return COST_MUD;
  return COST_NORMAL;
}

export function isWalkable(grid, x, y) {
  return inBounds(grid, x, y) && getCell(grid, x, y) !== CELL_WALL;
}

export function clearGrid(grid) {
  grid.cells.fill(CELL_EMPTY);
}

export function cloneGrid(grid) {
  return { cols: grid.cols, rows: grid.rows, cells: new Uint8Array(grid.cells) };
}

export function getNeighbors(grid, x, y, allowDiagonal = false) {
  const dirs = allowDiagonal
    ? [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
    : [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ];

  const out = [];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (!isWalkable(grid, nx, ny)) continue;
    if (allowDiagonal && dx !== 0 && dy !== 0) {
      if (!isWalkable(grid, x + dx, y) || !isWalkable(grid, x, y + dy)) continue;
    }
    out.push({ x: nx, y: ny });
  }
  return out;
}

export function pathCost(grid, path) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    sum += cellCost(grid, path[i].x, path[i].y);
  }
  return sum;
}