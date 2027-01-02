import { COLS, ROWS, ALGORITHMS } from '../lib/constants.js';
import { clearGrid } from '../lib/grid.js';
import { setupInteraction } from './interaction-ui.js';
import { state, renderGrid } from './state.js';
import {
  startRun,
  togglePause,
  clearPathVisual,
  instantRecalc,
} from './runner.js';
import { generateMazeAnimated } from './maze-ui.js';

function initToolbar() {
  const sel = document.getElementById('algo');
  const labels = {
    [ALGORITHMS.ASTAR]: 'A* (A-Star)',
    [ALGORITHMS.DIJKSTRA]: 'Dijkstra',
    [ALGORITHMS.BFS]: 'BFS',
    [ALGORITHMS.DFS]: 'DFS',
    [ALGORITHMS.GREEDY]: 'Greedy Best-First',
  };
  Object.entries(labels).forEach(([v, t]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    sel.appendChild(o);
  });
}

function initGridDom() {
  const root = document.getElementById('grid-root');
  root.style.display = 'grid';
  root.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  root.style.gap = 'var(--cell-gap)';
  root.style.width = 'min(100%, 1100px)';
  root.style.aspectRatio = `${COLS} / ${ROWS}`;
  root.style.background = 'var(--border)';

  const frag = document.createDocumentFragment();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const cell = document.createElement('div');
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.className = 'cell';
      cell.style.minHeight = '0';
      cell.style.aspectRatio = '1';
      frag.appendChild(cell);
    }
  }
  root.appendChild(frag);
  injectCellStyles();
}

function injectCellStyles() {
  if (document.getElementById('cell-styles')) return;
  const s = document.createElement('style');
  s.id = 'cell-styles';
  s.textContent = `
    .cell { background: #2a3548; transition: background 0.08s; touch-action: none; }
    .cell.wall { background: var(--wall); }
    .cell.mud { background: var(--mud); }
    .cell.open { background: var(--open); }
    .cell.closed { background: var(--closed); }
    .cell.path {
      background: var(--path);
      background-size: 200% 200%;
      animation: path-flow 1.2s ease infinite;
    }
    .cell.start { box-shadow: inset 0 0 0 2px var(--start); }
    .cell.end { box-shadow: inset 0 0 0 2px var(--end); }
    @keyframes path-flow {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
  `;
  document.head.appendChild(s);
}

document.getElementById('btn-clear-all')?.addEventListener('click', () => {
  clearGrid(state.grid);
  clearPathVisual();
  renderGrid();
});

document.getElementById('btn-run')?.addEventListener('click', () => startRun());
document.getElementById('btn-pause')?.addEventListener('click', () => togglePause());
document.getElementById('btn-clear-path')?.addEventListener('click', () => clearPathVisual());
document.getElementById('btn-maze')?.addEventListener('click', () => generateMazeAnimated());

const heuristicRow = document.getElementById('heuristic')?.closest('label');
document.getElementById('algo')?.addEventListener('change', (e) => {
  const needsH =
    e.target.value === ALGORITHMS.ASTAR || e.target.value === ALGORITHMS.GREEDY;
  if (heuristicRow) heuristicRow.style.display = needsH ? '' : 'none';
});

initToolbar();
initGridDom();
renderGrid();
setupInteraction(instantRecalc);
document.getElementById('algo')?.dispatchEvent(new Event('change'));

export { state, renderGrid };