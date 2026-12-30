import { COLS, ROWS } from '../lib/constants.js';
import { applyBrush, moveMarker } from '../lib/interaction.js';
import { renderGrid, state, paintCell } from './state.js';

let mode = 'paint';
let painting = false;

export function setupInteraction(onMarkersMoved = () => {}) {
  const root = document.getElementById('grid-root');
  root.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    const x = +cell.dataset.x;
    const y = +cell.dataset.y;
    painting = true;
    root.setPointerCapture(e.pointerId);

    if (e.target.classList.contains('start')) mode = 'drag-start';
    else if (e.target.classList.contains('end')) mode = 'drag-end';
    else mode = 'paint';

    handlePointer(x, y, onMarkersMoved);
  });

  root.addEventListener('pointermove', (e) => {
    if (!painting) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.cell');
    if (!cell) return;
    handlePointer(+cell.dataset.x, +cell.dataset.y, onMarkersMoved);
  });

  const stop = () => {
    painting = false;
    mode = 'paint';
  };
  root.addEventListener('pointerup', stop);
  root.addEventListener('pointercancel', stop);
}

function handlePointer(x, y, onMarkersMoved) {
  if (mode === 'drag-start') {
    if (moveMarker(state.start, x, y, state.grid, state.end, COLS, ROWS)) {
      renderGrid();
      onMarkersMoved?.();
    }
    return;
  }
  if (mode === 'drag-end') {
    if (moveMarker(state.end, x, y, state.grid, state.start, COLS, ROWS)) {
      renderGrid();
      onMarkersMoved?.();
    }
    return;
  }
  const brush = document.getElementById('brush').value;
  if (applyBrush(state.grid, x, y, brush, state.start, state.end)) {
    paintCell(x, y);
  }
}