import { COLS, ROWS, CELL_WALL, CELL_MUD } from '../lib/constants.js';
import { createGrid } from '../lib/grid.js';

export const state = {
  grid: createGrid(),
  start: { x: 2, y: Math.floor(ROWS / 2) },
  end: { x: COLS - 3, y: Math.floor(ROWS / 2) },
};

export function cellEl(x, y) {
  return document.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`);
}

export function paintCell(x, y, overlays = {}) {
  const el = cellEl(x, y);
  if (!el) return;
  el.classList.remove('wall', 'mud', 'open', 'closed', 'path', 'start', 'end');
  const { start, end, grid } = state;
  const key = `${x},${y}`;
  if (x === start.x && y === start.y) el.classList.add('start');
  else if (x === end.x && y === end.y) el.classList.add('end');
  else if (overlays.path?.has(key)) el.classList.add('path');
  else if (overlays.open?.has(key)) el.classList.add('open');
  else if (overlays.closed?.has(key)) el.classList.add('closed');
  else {
    const t = grid.cells[y * COLS + x];
    if (t === CELL_WALL) el.classList.add('wall');
    else if (t === CELL_MUD) el.classList.add('mud');
  }
}

export function renderGrid(overlays = {}) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) paintCell(x, y, overlays);
  }
}