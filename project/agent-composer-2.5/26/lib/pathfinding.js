import { ALGORITHMS, HEURISTICS } from './constants.js';
import { getNeighbors, cellCost, isWalkable } from './grid.js';
import { MinHeap } from './heap.js';

const SQRT2 = Math.SQRT2;

function key(x, y) {
  return `${x},${y}`;
}

export function heuristic(x, y, ex, ey, type, allowDiagonal) {
  const dx = Math.abs(x - ex);
  const dy = Math.abs(y - ey);
  if (type === HEURISTICS.EUCLIDEAN) return Math.hypot(dx, dy);
  if (allowDiagonal) return Math.max(dx, dy);
  return dx + dy;
}

function moveCost(grid, fromX, fromY, toX, toY, allowDiagonal) {
  const base = cellCost(grid, toX, toY);
  if (!Number.isFinite(base)) return Infinity;
  const dx = Math.abs(toX - fromX);
  const dy = Math.abs(toY - fromY);
  const step = dx && dy ? SQRT2 : 1;
  return base * step;
}

function reconstruct(cameFrom, endX, endY) {
  const path = [];
  let cx = endX;
  let cy = endY;
  while (cameFrom.has(key(cx, cy))) {
    path.push({ x: cx, y: cy });
    const prev = cameFrom.get(key(cx, cy));
    cx = prev.x;
    cy = prev.y;
  }
  path.push({ x: cx, y: cy });
  path.reverse();
  return path;
}

/**
 * @returns {{ path: {x,y}[], explored: number, openOrder: string[], closedOrder: string[], found: boolean, cost: number }}
 */
export function runSearch(grid, start, end, options = {}) {
  const {
    algorithm = ALGORITHMS.ASTAR,
    heuristicType = HEURISTICS.MANHATTAN,
    allowDiagonal = false,
  } = options;

  const cols = grid.cols;
  const closed = new Set();
  const closedOrder = [];
  const openOrder = [];
  const cameFrom = new Map();
  const gScore = new Map();

  const startK = key(start.x, start.y);
  gScore.set(startK, 0);

  if (!isWalkable(grid, start.x, start.y) || !isWalkable(grid, end.x, end.y)) {
    return { path: [], explored: 0, openOrder, closedOrder, found: false, cost: Infinity };
  }

  const heap = new MinHeap((a, b) => a.priority - b.priority);

  const pushNode = (x, y, g, p) => {
    heap.push({ x, y, g, priority: p });
    openOrder.push(key(x, y));
  };

  const h0 = heuristic(start.x, start.y, end.x, end.y, heuristicType, allowDiagonal);
  pushNode(start.x, start.y, 0, algorithm === ALGORITHMS.GREEDY ? h0 : gScore.get(startK) + (algorithm === ALGORITHMS.DIJKSTRA || algorithm === ALGORITHMS.BFS ? 0 : h0));

  if (algorithm === ALGORITHMS.BFS || algorithm === ALGORITHMS.DFS) {
    return runUnweighted(grid, start, end, algorithm, allowDiagonal);
  }

  while (heap.size > 0) {
    const cur = heap.pop();
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    closedOrder.push(ck);

    if (cur.x === end.x && cur.y === end.y) {
      const path = reconstruct(cameFrom, end.x, end.y);
      return {
        path,
        explored: closed.size,
        openOrder,
        closedOrder,
        found: true,
        cost: cur.g,
      };
    }

    for (const nb of getNeighbors(grid, cur.x, cur.y, allowDiagonal)) {
      const nk = key(nb.x, nb.y);
      if (closed.has(nk)) continue;
      const tentative = cur.g + moveCost(grid, cur.x, cur.y, nb.x, nb.y, allowDiagonal);
      if (tentative >= (gScore.get(nk) ?? Infinity)) continue;
      cameFrom.set(nk, { x: cur.x, y: cur.y });
      gScore.set(nk, tentative);
      const h = heuristic(nb.x, nb.y, end.x, end.y, heuristicType, allowDiagonal);
      let priority = tentative;
      if (algorithm === ALGORITHMS.ASTAR) priority = tentative + h;
      else if (algorithm === ALGORITHMS.GREEDY) priority = h;
      pushNode(nb.x, nb.y, tentative, priority);
    }
  }

  return { path: [], explored: closed.size, openOrder, closedOrder, found: false, cost: Infinity };
}

function runUnweighted(grid, start, end, algorithm, allowDiagonal) {
  const closed = new Set();
  const closedOrder = [];
  const openOrder = [];
  const cameFrom = new Map();
  const startK = key(start.x, start.y);

  const frontier = algorithm === ALGORITHMS.BFS ? [] : [];
  frontier.push({ x: start.x, y: start.y });
  openOrder.push(startK);
  const seen = new Set([startK]);

  while (frontier.length > 0) {
    const cur = algorithm === ALGORITHMS.BFS ? frontier.shift() : frontier.pop();
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    closedOrder.push(ck);

    if (cur.x === end.x && cur.y === end.y) {
      const path = reconstruct(cameFrom, end.x, end.y);
      let cost = 0;
      for (let i = 1; i < path.length; i++) {
        cost += moveCost(grid, path[i - 1].x, path[i - 1].y, path[i].x, path[i].y, allowDiagonal);
      }
      return { path, explored: closed.size, openOrder, closedOrder, found: true, cost };
    }

    const neighbors = getNeighbors(grid, cur.x, cur.y, allowDiagonal);
    if (algorithm === ALGORITHMS.DFS) neighbors.reverse();
    for (const nb of neighbors) {
      const nk = key(nb.x, nb.y);
      if (seen.has(nk)) continue;
      seen.add(nk);
      cameFrom.set(nk, { x: cur.x, y: cur.y });
      frontier.push(nb);
      openOrder.push(nk);
    }
  }

  return { path: [], explored: closed.size, openOrder, closedOrder, found: false, cost: Infinity };
}

/** Async generator yielding visualization steps */
export async function* searchAnimated(grid, start, end, options = {}, delayFn) {
  const t0 = performance.now();
  const result = runSearch(grid, start, end, options);
  const closedSet = new Set();
  const openSet = new Set(result.openOrder);
  for (const k of result.closedOrder) {
    openSet.delete(k);
    closedSet.add(k);
    yield {
      type: 'step',
      openSet: new Set(openSet),
      closedSet: new Set(closedSet),
    };
    if (delayFn) await delayFn();
  }
  const ms = performance.now() - t0;
  if (result.found) {
    yield { type: 'done', path: result.path, stats: { ...result, ms } };
  } else {
    yield { type: 'fail', stats: { ...result, ms } };
  }
}