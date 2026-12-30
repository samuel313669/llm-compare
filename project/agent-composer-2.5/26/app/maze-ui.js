import {
  carveRecursiveBacktracker,
  carveRecursiveDivision,
  scatterRandomTerrain,
} from '../lib/maze.js';
import { setCell } from '../lib/grid.js';
import { state, paintCell, renderGrid } from './state.js';
import { clearPathVisual, stopRun } from './runner.js';

function mazeDelayMs() {
  const v = +document.getElementById('speed').value;
  return Math.max(0, Math.round(18 * Math.pow(0.9, v)));
}

function pickGenerator(type) {
  if (type === 'division') return carveRecursiveDivision(state.grid);
  if (type === 'random') return scatterRandomTerrain(state.grid);
  return carveRecursiveBacktracker(state.grid);
}

export async function generateMazeAnimated() {
  stopRun();
  clearPathVisual();
  const type = document.getElementById('maze-type').value;
  const gen = pickGenerator(type);
  for (const step of gen) {
    if (step.type === 'cell') {
      setCell(state.grid, step.x, step.y, step.cell);
      paintCell(step.x, step.y);
      const d = mazeDelayMs();
      if (d > 0) await new Promise((r) => setTimeout(r, d));
    } else if (step.type === 'merge' || step.type === 'frame') {
      renderGrid();
    }
  }
  renderGrid();
}