import { CELL_EMPTY, CELL_WALL, CELL_MUD } from './constants.js';
import { setCell, getCell } from './grid.js';

export function brushToCellType(brush) {
  if (brush === 'wall') return CELL_WALL;
  if (brush === 'mud') return CELL_MUD;
  return CELL_EMPTY;
}

export function applyBrush(grid, x, y, brush, start, end) {
  if (x === start.x && y === start.y) return false;
  if (x === end.x && y === end.y) return false;
  const next = brushToCellType(brush);
  if (getCell(grid, x, y) === next) return false;
  setCell(grid, x, y, next);
  return true;
}

export function moveMarker(marker, x, y, grid, other, cols, rows) {
  if (x < 0 || x >= cols || y < 0 || y >= rows) return false;
  if (x === other.x && y === other.y) return false;
  const cell = getCell(grid, x, y);
  if (cell === CELL_WALL) return false;
  marker.x = x;
  marker.y = y;
  return true;
}