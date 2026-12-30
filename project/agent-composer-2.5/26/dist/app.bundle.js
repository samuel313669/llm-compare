// lib/constants.js
var COLS = 45;
var ROWS = 25;
var CELL_EMPTY = 0;
var CELL_WALL = 1;
var CELL_MUD = 2;
var COST_NORMAL = 1;
var COST_MUD = 5;
var COST_WALL = Infinity;
var ALGORITHMS = {
  ASTAR: "astar",
  DIJKSTRA: "dijkstra",
  BFS: "bfs",
  DFS: "dfs",
  GREEDY: "greedy"
};
var HEURISTICS = {
  MANHATTAN: "manhattan",
  EUCLIDEAN: "euclidean"
};

// lib/grid.js
function createGrid(cols = COLS, rows = ROWS) {
  const cells = new Uint8Array(cols * rows);
  return { cols, rows, cells };
}
function idx(grid, x, y) {
  return y * grid.cols + x;
}
function inBounds(grid, x, y) {
  return x >= 0 && x < grid.cols && y >= 0 && y < grid.rows;
}
function getCell(grid, x, y) {
  return grid.cells[idx(grid, x, y)];
}
function setCell(grid, x, y, type) {
  if (inBounds(grid, x, y)) grid.cells[idx(grid, x, y)] = type;
}
function cellCost(grid, x, y) {
  const t = getCell(grid, x, y);
  if (t === CELL_WALL) return COST_WALL;
  if (t === CELL_MUD) return COST_MUD;
  return COST_NORMAL;
}
function isWalkable(grid, x, y) {
  return inBounds(grid, x, y) && getCell(grid, x, y) !== CELL_WALL;
}
function clearGrid(grid) {
  grid.cells.fill(CELL_EMPTY);
}
function getNeighbors(grid, x, y, allowDiagonal = false) {
  const dirs = allowDiagonal ? [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ] : [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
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

// lib/interaction.js
function brushToCellType(brush) {
  if (brush === "wall") return CELL_WALL;
  if (brush === "mud") return CELL_MUD;
  return CELL_EMPTY;
}
function applyBrush(grid, x, y, brush, start, end) {
  if (x === start.x && y === start.y) return false;
  if (x === end.x && y === end.y) return false;
  const next = brushToCellType(brush);
  if (getCell(grid, x, y) === next) return false;
  setCell(grid, x, y, next);
  return true;
}
function moveMarker(marker, x, y, grid, other, cols, rows) {
  if (x < 0 || x >= cols || y < 0 || y >= rows) return false;
  if (x === other.x && y === other.y) return false;
  const cell = getCell(grid, x, y);
  if (cell === CELL_WALL) return false;
  marker.x = x;
  marker.y = y;
  return true;
}

// app/state.js
var state = {
  grid: createGrid(),
  start: { x: 2, y: Math.floor(ROWS / 2) },
  end: { x: COLS - 3, y: Math.floor(ROWS / 2) }
};
function cellEl(x, y) {
  return document.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`);
}
function paintCell(x, y, overlays = {}) {
  const el = cellEl(x, y);
  if (!el) return;
  el.classList.remove("wall", "mud", "open", "closed", "path", "start", "end");
  const { start, end, grid } = state;
  const key2 = `${x},${y}`;
  if (x === start.x && y === start.y) el.classList.add("start");
  else if (x === end.x && y === end.y) el.classList.add("end");
  else if (overlays.path?.has(key2)) el.classList.add("path");
  else if (overlays.open?.has(key2)) el.classList.add("open");
  else if (overlays.closed?.has(key2)) el.classList.add("closed");
  else {
    const t = grid.cells[y * COLS + x];
    if (t === CELL_WALL) el.classList.add("wall");
    else if (t === CELL_MUD) el.classList.add("mud");
  }
}
function renderGrid(overlays = {}) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) paintCell(x, y, overlays);
  }
}

// app/interaction-ui.js
var mode = "paint";
var painting = false;
function setupInteraction(onMarkersMoved = () => {
}) {
  const root = document.getElementById("grid-root");
  root.addEventListener("pointerdown", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    const x = +cell.dataset.x;
    const y = +cell.dataset.y;
    painting = true;
    root.setPointerCapture(e.pointerId);
    if (e.target.classList.contains("start")) mode = "drag-start";
    else if (e.target.classList.contains("end")) mode = "drag-end";
    else mode = "paint";
    handlePointer(x, y, onMarkersMoved);
  });
  root.addEventListener("pointermove", (e) => {
    if (!painting) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".cell");
    if (!cell) return;
    handlePointer(+cell.dataset.x, +cell.dataset.y, onMarkersMoved);
  });
  const stop = () => {
    painting = false;
    mode = "paint";
  };
  root.addEventListener("pointerup", stop);
  root.addEventListener("pointercancel", stop);
}
function handlePointer(x, y, onMarkersMoved) {
  if (mode === "drag-start") {
    if (moveMarker(state.start, x, y, state.grid, state.end, COLS, ROWS)) {
      renderGrid();
      onMarkersMoved?.();
    }
    return;
  }
  if (mode === "drag-end") {
    if (moveMarker(state.end, x, y, state.grid, state.start, COLS, ROWS)) {
      renderGrid();
      onMarkersMoved?.();
    }
    return;
  }
  const brush = document.getElementById("brush").value;
  if (applyBrush(state.grid, x, y, brush, state.start, state.end)) {
    paintCell(x, y);
  }
}

// lib/heap.js
var MinHeap = class {
  constructor(compare = (a, b) => a - b) {
    this.data = [];
    this.compare = compare;
  }
  push(item) {
    this.data.push(item);
    this.bubbleUp(this.data.length - 1);
  }
  pop() {
    if (this.data.length === 0) return void 0;
    const top = this.data[0];
    const end = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = end;
      this.sinkDown(0);
    }
    return top;
  }
  get size() {
    return this.data.length;
  }
  bubbleUp(i) {
    const { data, compare } = this;
    while (i > 0) {
      const p = i - 1 >> 1;
      if (compare(data[i], data[p]) >= 0) break;
      [data[i], data[p]] = [data[p], data[i]];
      i = p;
    }
  }
  sinkDown(i) {
    const { data, compare } = this;
    const n = data.length;
    while (true) {
      let smallest = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && compare(data[l], data[smallest]) < 0) smallest = l;
      if (r < n && compare(data[r], data[smallest]) < 0) smallest = r;
      if (smallest === i) break;
      [data[i], data[smallest]] = [data[smallest], data[i]];
      i = smallest;
    }
  }
};

// lib/pathfinding.js
var SQRT2 = Math.SQRT2;
function key(x, y) {
  return `${x},${y}`;
}
function heuristic(x, y, ex, ey, type, allowDiagonal) {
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
function runSearch(grid, start, end, options = {}) {
  const {
    algorithm = ALGORITHMS.ASTAR,
    heuristicType = HEURISTICS.MANHATTAN,
    allowDiagonal = false
  } = options;
  const cols = grid.cols;
  const closed = /* @__PURE__ */ new Set();
  const closedOrder = [];
  const openOrder = [];
  const cameFrom = /* @__PURE__ */ new Map();
  const gScore = /* @__PURE__ */ new Map();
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
        cost: cur.g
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
  const closed = /* @__PURE__ */ new Set();
  const closedOrder = [];
  const openOrder = [];
  const cameFrom = /* @__PURE__ */ new Map();
  const startK = key(start.x, start.y);
  const frontier = algorithm === ALGORITHMS.BFS ? [] : [];
  frontier.push({ x: start.x, y: start.y });
  openOrder.push(startK);
  const seen = /* @__PURE__ */ new Set([startK]);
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
async function* searchAnimated(grid, start, end, options = {}, delayFn) {
  const t0 = performance.now();
  const result = runSearch(grid, start, end, options);
  const closedSet = /* @__PURE__ */ new Set();
  const openSet = new Set(result.openOrder);
  for (const k of result.closedOrder) {
    openSet.delete(k);
    closedSet.add(k);
    yield {
      type: "step",
      openSet: new Set(openSet),
      closedSet: new Set(closedSet)
    };
    if (delayFn) await delayFn();
  }
  const ms = performance.now() - t0;
  if (result.found) {
    yield { type: "done", path: result.path, stats: { ...result, ms } };
  } else {
    yield { type: "fail", stats: { ...result, ms } };
  }
}

// app/runner.js
var runState = {
  complete: false,
  running: false,
  paused: false,
  abort: null,
  overlays: { open: /* @__PURE__ */ new Set(), closed: /* @__PURE__ */ new Set(), path: /* @__PURE__ */ new Set() }
};
function getSearchOptions() {
  const algo = document.getElementById("algo").value;
  return {
    algorithm: algo,
    heuristicType: document.getElementById("heuristic").value || HEURISTICS.MANHATTAN,
    allowDiagonal: document.getElementById("diagonal").checked
  };
}
function speedDelayMs() {
  const v = +document.getElementById("speed").value;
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
    path: o.path
  });
}
function setStats(stats, path) {
  document.getElementById("stat-explored").textContent = String(stats?.explored ?? 0);
  document.getElementById("stat-len").textContent = path?.length ? String(path.length) : "\u2014";
  document.getElementById("stat-cost").textContent = stats?.found ? stats.cost.toFixed(1) : "\u2014";
  document.getElementById("stat-ms").textContent = stats?.ms != null ? stats.ms.toFixed(1) : "\u2014";
}
function clearPathVisual() {
  runState.overlays = { open: /* @__PURE__ */ new Set(), closed: /* @__PURE__ */ new Set(), path: /* @__PURE__ */ new Set() };
  renderGrid();
  setStats(null, null);
}
function instantRecalc() {
  if (!runState.complete || runState.running) return;
  const t0 = performance.now();
  const result = runSearch(state.grid, state.start, state.end, getSearchOptions());
  const ms = performance.now() - t0;
  const closed = new Set(result.closedOrder);
  const open = new Set(result.openOrder.filter((k) => !closed.has(k)));
  applyOverlays(overlaysFromSets(open, closed, result.path));
  setStats({ ...result, ms }, result.path);
}
async function startRun() {
  if (runState.running) return;
  runState.running = true;
  runState.complete = false;
  runState.paused = false;
  let aborted = false;
  runState.abort = () => {
    aborted = true;
  };
  applyOverlays({ open: /* @__PURE__ */ new Set(), closed: /* @__PURE__ */ new Set(), path: /* @__PURE__ */ new Set() });
  setStats({ explored: 0 }, []);
  const delay = () => new Promise((resolve) => {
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
      delay
    )) {
      if (aborted) break;
      if (step.type === "step") {
        applyOverlays(overlaysFromSets(step.openSet, step.closedSet));
        setStats({ explored: step.closedSet.size }, null);
      } else if (step.type === "done") {
        const pathSet = new Set(step.path.map((p) => `${p.x},${p.y}`));
        applyOverlays({
          open: step.openSet || /* @__PURE__ */ new Set(),
          closed: step.closedSet || runState.overlays.closed,
          path: pathSet
        });
        setStats(step.stats, step.path);
        runState.complete = true;
      } else if (step.type === "fail") {
        setStats(step.stats, []);
        runState.complete = true;
      }
    }
  } finally {
    runState.running = false;
    runState.abort = null;
  }
}
function togglePause() {
  if (!runState.running) return;
  runState.paused = !runState.paused;
}
function stopRun() {
  runState.abort?.();
}

// lib/maze.js
function prepareWalledGrid(grid) {
  grid.cells.fill(CELL_WALL);
}
function* carveRecursiveBacktracker(grid, sx = 1, sy = 1) {
  prepareWalledGrid(grid);
  const stack = [{ x: sx, y: sy }];
  setCell(grid, sx, sy, CELL_EMPTY);
  yield { type: "cell", x: sx, y: sy, cell: CELL_EMPTY };
  const dirs = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0]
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
    yield { type: "cell", x: pick.wx, y: pick.wy, cell: CELL_EMPTY };
    yield { type: "cell", x: pick.nx, y: pick.ny, cell: CELL_EMPTY };
    stack.push({ x: pick.nx, y: pick.ny });
  }
}
function* carveRecursiveDivision(grid) {
  prepareWalledGrid(grid);
  for (let y = 1; y < grid.rows - 1; y++) {
    for (let x = 1; x < grid.cols - 1; x++) {
      setCell(grid, x, y, CELL_EMPTY);
    }
  }
  yield { type: "frame" };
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
        yield { type: "cell", x, y: wy, cell: CELL_WALL };
      }
      yield* divide(x1, y1, x2, wy - 1);
      yield* divide(x1, wy + 1, x2, y2);
    } else if (w >= 3) {
      const wx = x1 + 1 + Math.floor(Math.random() * (w - 1));
      const gapY = y1 + Math.floor(Math.random() * h);
      for (let y = y1; y <= y2; y++) {
        if (y === gapY) continue;
        setCell(grid, wx, y, CELL_WALL);
        yield { type: "cell", x: wx, y, cell: CELL_WALL };
      }
      yield* divide(x1, y1, wx - 1, y2);
      yield* divide(wx + 1, y1, x2, y2);
    }
  }
  yield* divide(1, 1, grid.cols - 2, grid.rows - 2);
  mergeComponents(grid);
  yield { type: "merge" };
}
function* scatterRandomTerrain(grid, wallDensity = 0.28, mudDensity = 0.12) {
  prepareWalledGrid(grid);
  for (let y = 1; y < grid.rows - 1; y++) {
    for (let x = 1; x < grid.cols - 1; x++) {
      const r = Math.random();
      let cell = CELL_EMPTY;
      if (r < wallDensity) cell = CELL_WALL;
      else if (r < wallDensity + mudDensity) cell = CELL_MUD;
      setCell(grid, x, y, cell);
      yield { type: "cell", x, y, cell };
    }
  }
}
function componentSizes(grid) {
  const seen = /* @__PURE__ */ new Set();
  const sizes = [];
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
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
function mergeComponents(grid) {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
  ];
  for (let guard = 0; guard < 500; guard++) {
    const sizes = componentSizes(grid);
    if (sizes.length <= 1) return;
    const label = labelComponents(grid);
    let merged = false;
    for (let y = 1; y < grid.rows - 1; y++) {
      for (let x = 1; x < grid.cols - 1; x++) {
        if (getCell(grid, x, y) !== CELL_WALL) continue;
        const sides = dirs.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((p) => inBounds(grid, p.x, p.y) && isWalkable(grid, p.x, p.y));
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
  const label = /* @__PURE__ */ new Map();
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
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

// app/maze-ui.js
function mazeDelayMs() {
  const v = +document.getElementById("speed").value;
  return Math.max(0, Math.round(18 * Math.pow(0.9, v)));
}
function pickGenerator(type) {
  if (type === "division") return carveRecursiveDivision(state.grid);
  if (type === "random") return scatterRandomTerrain(state.grid);
  return carveRecursiveBacktracker(state.grid);
}
async function generateMazeAnimated() {
  stopRun();
  clearPathVisual();
  const type = document.getElementById("maze-type").value;
  const gen = pickGenerator(type);
  for (const step of gen) {
    if (step.type === "cell") {
      setCell(state.grid, step.x, step.y, step.cell);
      paintCell(step.x, step.y);
      const d = mazeDelayMs();
      if (d > 0) await new Promise((r) => setTimeout(r, d));
    } else if (step.type === "merge" || step.type === "frame") {
      renderGrid();
    }
  }
  renderGrid();
}

// app/main.js
function initToolbar() {
  const sel = document.getElementById("algo");
  const labels = {
    [ALGORITHMS.ASTAR]: "A* (A-Star)",
    [ALGORITHMS.DIJKSTRA]: "Dijkstra",
    [ALGORITHMS.BFS]: "BFS",
    [ALGORITHMS.DFS]: "DFS",
    [ALGORITHMS.GREEDY]: "Greedy Best-First"
  };
  Object.entries(labels).forEach(([v, t]) => {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = t;
    sel.appendChild(o);
  });
}
function initGridDom() {
  const root = document.getElementById("grid-root");
  root.style.display = "grid";
  root.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  root.style.gap = "var(--cell-gap)";
  root.style.width = "min(100%, 1100px)";
  root.style.aspectRatio = `${COLS} / ${ROWS}`;
  root.style.background = "var(--border)";
  const frag = document.createDocumentFragment();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const cell = document.createElement("div");
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.className = "cell";
      cell.style.minHeight = "0";
      cell.style.aspectRatio = "1";
      frag.appendChild(cell);
    }
  }
  root.appendChild(frag);
  injectCellStyles();
}
function injectCellStyles() {
  if (document.getElementById("cell-styles")) return;
  const s = document.createElement("style");
  s.id = "cell-styles";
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
document.getElementById("btn-clear-all")?.addEventListener("click", () => {
  clearGrid(state.grid);
  clearPathVisual();
  renderGrid();
});
document.getElementById("btn-run")?.addEventListener("click", () => startRun());
document.getElementById("btn-pause")?.addEventListener("click", () => togglePause());
document.getElementById("btn-clear-path")?.addEventListener("click", () => clearPathVisual());
document.getElementById("btn-maze")?.addEventListener("click", () => generateMazeAnimated());
var heuristicRow = document.getElementById("heuristic")?.closest("label");
document.getElementById("algo")?.addEventListener("change", (e) => {
  const needsH = e.target.value === ALGORITHMS.ASTAR || e.target.value === ALGORITHMS.GREEDY;
  if (heuristicRow) heuristicRow.style.display = needsH ? "" : "none";
});
initToolbar();
initGridDom();
renderGrid();
setupInteraction(instantRecalc);
document.getElementById("algo")?.dispatchEvent(new Event("change"));
export {
  renderGrid,
  state
};
