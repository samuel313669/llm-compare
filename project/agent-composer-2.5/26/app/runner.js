import { HEURISTICS } from '../lib/constants.js';
import { runSearch, searchAnimated } from '../lib/pathfinding.js';
import { state, renderGrid } from './state.js';

export const runState = {
  complete: false,
  running: false,
  paused: false,
  abort: null,
  overlays: { open: new Set(), closed: new Set(), path: new Set() },
};

export function getSearchOptions() {
  const algo = document.getElementById('algo').value;
  return {
    algorithm: algo,
    heuristicType: document.getElementById('heuristic').value || HEURISTICS.MANHATTAN,
    allowDiagonal: document.getElementById('diagonal').checked,
  };
}

function speedDelayMs() {
  const v = +document.getElementById('speed').value;
  return Math.max(1, Math.round(220 * Math.pow(0.92, v)));
}

function overlaysFromSets(open, closed, path = []) {
  const pathSet = new Set(path.map((p) => `${p.x},${p.y}`));
  return { open, closed, path: pathSet };
}

function applyOverlays(o) {
  runState.overlays = o;
  renderGrid({
    open: o.open,
    closed: o.closed,
    path: o.path,
  });
}

function setStats(stats, path) {
  document.getElementById('stat-explored').textContent = String(stats?.explored ?? 0);
  document.getElementById('stat-len').textContent = path?.length ? String(path.length) : '—';
  document.getElementById('stat-cost').textContent = stats?.found ? stats.cost.toFixed(1) : '—';
  document.getElementById('stat-ms').textContent = stats?.ms != null ? stats.ms.toFixed(1) : '—';
}

export function clearPathVisual() {
  runState.overlays = { open: new Set(), closed: new Set(), path: new Set() };
  renderGrid();
  setStats(null, null);
}

export function instantRecalc() {
  if (!runState.complete || runState.running) return;
  const t0 = performance.now();
  const result = runSearch(state.grid, state.start, state.end, getSearchOptions());
  const ms = performance.now() - t0;
  const closed = new Set(result.closedOrder);
  const open = new Set(result.openOrder.filter((k) => !closed.has(k)));
  applyOverlays(overlaysFromSets(open, closed, result.path));
  setStats({ ...result, ms }, result.path);
}

export async function startRun() {
  if (runState.running) return;
  runState.running = true;
  runState.complete = false;
  runState.paused = false;
  let aborted = false;
  runState.abort = () => {
    aborted = true;
  };

  applyOverlays({ open: new Set(), closed: new Set(), path: new Set() });
  setStats({ explored: 0 }, []);

  const delay = () =>
    new Promise((resolve) => {
      const tick = () => {
        if (aborted) return resolve();
        if (runState.paused) {
          requestAnimationFrame(tick);
          return;
        }
        setTimeout(resolve, speedDelayMs());
      };
      tick();
    });

  try {
    for await (const step of searchAnimated(
      state.grid,
      state.start,
      state.end,
      getSearchOptions(),
      delay,
    )) {
      if (aborted) break;
      if (step.type === 'step') {
        applyOverlays(overlaysFromSets(step.openSet, step.closedSet));
        setStats({ explored: step.closedSet.size }, null);
      } else if (step.type === 'done') {
        const pathSet = new Set(step.path.map((p) => `${p.x},${p.y}`));
        applyOverlays({
          open: step.openSet || new Set(),
          closed: step.closedSet || runState.overlays.closed,
          path: pathSet,
        });
        setStats(step.stats, step.path);
        runState.complete = true;
      } else if (step.type === 'fail') {
        setStats(step.stats, []);
        runState.complete = true;
      }
    }
  } finally {
    runState.running = false;
    runState.abort = null;
  }
}

export function togglePause() {
  if (!runState.running) return;
  runState.paused = !runState.paused;
}

export function stopRun() {
  runState.abort?.();
}