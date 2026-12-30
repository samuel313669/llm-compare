(function (root) {
  "use strict";

  const CELL = Object.freeze({ EMPTY: 0, WALL: 1, MUD: 2 });
  const MUD_COST = 5;
  const SQRT2 = Math.SQRT2;
  const DIRS4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const DIRS8 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  function nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  }

  function idx(grid, x, y) {
    return y * grid.cols + x;
  }

  function inBounds(grid, x, y) {
    return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
  }

  function getCell(grid, x, y) {
    if (!inBounds(grid, x, y)) return CELL.WALL;
    return grid.cells[idx(grid, x, y)];
  }

  function isWalkable(grid, x, y) {
    return inBounds(grid, x, y) && getCell(grid, x, y) !== CELL.WALL;
  }

  function enterCost(grid, x, y) {
    return getCell(grid, x, y) === CELL.MUD ? MUD_COST : 1;
  }

  function moveCost(grid, x, y, nx, ny) {
    const diagonal = x !== nx && y !== ny;
    return enterCost(grid, nx, ny) * (diagonal ? SQRT2 : 1);
  }

  function neighbors(grid, x, y, allowDiagonal) {
    const dirs = allowDiagonal ? DIRS8 : DIRS4;
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const dx = dirs[i][0];
      const dy = dirs[i][1];
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkable(grid, nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        if (!isWalkable(grid, x + dx, y) || !isWalkable(grid, x, y + dy)) continue;
      }
      out.push({ x: nx, y: ny, cost: moveCost(grid, x, y, nx, ny) });
    }
    return out;
  }

  function heuristic(kind, ax, ay, bx, by, allowDiagonal) {
    const dx = Math.abs(ax - bx);
    const dy = Math.abs(ay - by);
    if (kind === "euclidean") return Math.hypot(dx, dy);
    if (allowDiagonal) return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
    return dx + dy;
  }

  function MinHeap(less) {
    this.a = [];
    this.less = less;
  }

  MinHeap.prototype.push = function (item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      const tmp = a[i];
      a[i] = a[p];
      a[p] = tmp;
      i = p;
    }
  };

  MinHeap.prototype.pop = function () {
    const a = this.a;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let s = i;
        if (l < a.length && this.less(a[l], a[s])) s = l;
        if (r < a.length && this.less(a[r], a[s])) s = r;
        if (s === i) break;
        const tmp = a[i];
        a[i] = a[s];
        a[s] = tmp;
        i = s;
      }
    }
    return top;
  };

  MinHeap.prototype.size = function () {
    return this.a.length;
  };

  function pointOf(grid, i) {
    return { x: i % grid.cols, y: (i / grid.cols) | 0 };
  }

  function pathCost(grid, path) {
    let cost = 0;
    for (let i = 1; i < path.length; i++) {
      cost += moveCost(grid, path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
    }
    return cost;
  }

  function reconstruct(grid, parent, endIndex) {
    const path = [];
    let i = endIndex;
    while (i !== -1) {
      path.push(pointOf(grid, i));
      i = parent[i];
    }
    path.reverse();
    return path;
  }

  function collectPoints(grid, flags) {
    const out = [];
    for (let i = 0; i < flags.length; i++) {
      if (flags[i]) out.push(pointOf(grid, i));
    }
    return out;
  }

  function emptyResult(timeMs) {
    return {
      found: false,
      path: [],
      cost: Infinity,
      length: 0,
      explored: 0,
      timeMs: timeMs,
      events: [],
      closed: [],
      open: [],
    };
  }

  function finishResult(grid, found, path, closedFlags, openFlags, events, explored, t0) {
    const cost = found ? pathCost(grid, path) : Infinity;
    return {
      found: found,
      path: found ? path : [],
      cost: cost,
      length: found && path.length ? path.length - 1 : 0,
      explored: explored,
      timeMs: nowMs() - t0,
      events: events,
      closed: collectPoints(grid, closedFlags),
      open: collectPoints(grid, openFlags),
    };
  }

  function normalizeOptions(options) {
    const opts = options || {};
    const algorithm = String(opts.algorithm || opts.algo || "astar").toLowerCase();
    const heuristicKind = opts.heuristic === "euclidean" ? "euclidean" : "manhattan";
    return {
      algorithm: algorithm,
      heuristic: heuristicKind,
      allowDiagonal: !!opts.allowDiagonal,
    };
  }

  function canSearch(grid) {
    if (!grid || !grid.start || !grid.end) return false;
    return isWalkable(grid, grid.start.x, grid.start.y) && isWalkable(grid, grid.end.x, grid.end.y);
  }

  function searchAStarLike(grid, opts, mode) {
    const t0 = nowMs();
    if (!canSearch(grid)) return emptyResult(nowMs() - t0);

    const n = grid.cols * grid.rows;
    const startI = idx(grid, grid.start.x, grid.start.y);
    const endI = idx(grid, grid.end.x, grid.end.y);
    const allowDiagonal = opts.allowDiagonal;
    const hKind = opts.heuristic;
    const useG = mode !== "greedy";
    const useH = mode !== "dijkstra";

    const gScore = new Float64Array(n);
    gScore.fill(Infinity);
    const parent = new Int32Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const opened = new Uint8Array(n);
    const events = [];
    let explored = 0;

    function hOf(i) {
      if (!useH) return 0;
      const x = i % grid.cols;
      const y = (i / grid.cols) | 0;
      return heuristic(hKind, x, y, grid.end.x, grid.end.y, allowDiagonal);
    }

    function priority(i, g) {
      if (mode === "greedy") return hOf(i);
      if (mode === "dijkstra") return g;
      return g + hOf(i);
    }

    const heap = new MinHeap(function (a, b) {
      if (a.f !== b.f) return a.f < b.f;
      if (a.h !== b.h) return a.h < b.h;
      return a.seq < b.seq;
    });
    let seq = 0;

    gScore[startI] = 0;
    opened[startI] = 1;
    events.push({ type: "open", x: grid.start.x, y: grid.start.y });
    heap.push({
      i: startI,
      g: 0,
      h: hOf(startI),
      f: priority(startI, 0),
      seq: seq++,
    });

    while (heap.size() > 0) {
      const node = heap.pop();
      const i = node.i;
      if (closed[i]) continue;
      if (useG && node.g !== gScore[i]) continue;

      closed[i] = 1;
      opened[i] = 0;
      explored += 1;
      const cx = i % grid.cols;
      const cy = (i / grid.cols) | 0;
      events.push({ type: "close", x: cx, y: cy });

      if (i === endI) {
        return finishResult(
          grid,
          true,
          reconstruct(grid, parent, endI),
          closed,
          opened,
          events,
          explored,
          t0
        );
      }

      const neigh = neighbors(grid, cx, cy, allowDiagonal);
      for (let k = 0; k < neigh.length; k++) {
        const nb = neigh[k];
        const ni = idx(grid, nb.x, nb.y);
        if (closed[ni]) continue;

        if (mode === "greedy") {
          if (opened[ni] || parent[ni] !== -1 || ni === startI) continue;
          parent[ni] = i;
          opened[ni] = 1;
          events.push({ type: "open", x: nb.x, y: nb.y });
          const hh = hOf(ni);
          heap.push({ i: ni, g: 0, h: hh, f: hh, seq: seq++ });
          continue;
        }

        const tentative = gScore[i] + nb.cost;
        if (tentative + 1e-12 < gScore[ni]) {
          gScore[ni] = tentative;
          parent[ni] = i;
          if (!opened[ni]) {
            opened[ni] = 1;
            events.push({ type: "open", x: nb.x, y: nb.y });
          }
          const hh = hOf(ni);
          heap.push({
            i: ni,
            g: tentative,
            h: hh,
            f: priority(ni, tentative),
            seq: seq++,
          });
        }
      }
    }

    return finishResult(grid, false, [], closed, opened, events, explored, t0);
  }

  function searchUnweighted(grid, opts, depthFirst) {
    const t0 = nowMs();
    if (!canSearch(grid)) return emptyResult(nowMs() - t0);

    const n = grid.cols * grid.rows;
    const startI = idx(grid, grid.start.x, grid.start.y);
    const endI = idx(grid, grid.end.x, grid.end.y);
    const allowDiagonal = opts.allowDiagonal;

    const parent = new Int32Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const opened = new Uint8Array(n);
    const seen = new Uint8Array(n);
    const events = [];
    let explored = 0;

    const bag = [startI];
    seen[startI] = 1;
    opened[startI] = 1;
    events.push({ type: "open", x: grid.start.x, y: grid.start.y });

    while (bag.length > 0) {
      const i = depthFirst ? bag.pop() : bag.shift();
      if (closed[i]) continue;

      closed[i] = 1;
      opened[i] = 0;
      explored += 1;
      const cx = i % grid.cols;
      const cy = (i / grid.cols) | 0;
      events.push({ type: "close", x: cx, y: cy });

      if (i === endI) {
        return finishResult(
          grid,
          true,
          reconstruct(grid, parent, endI),
          closed,
          opened,
          events,
          explored,
          t0
        );
      }

      const neigh = neighbors(grid, cx, cy, allowDiagonal);
      if (depthFirst) {
        for (let k = neigh.length - 1; k >= 0; k--) {
          const nb = neigh[k];
          const ni = idx(grid, nb.x, nb.y);
          if (seen[ni]) continue;
          seen[ni] = 1;
          parent[ni] = i;
          opened[ni] = 1;
          events.push({ type: "open", x: nb.x, y: nb.y });
          bag.push(ni);
        }
      } else {
        for (let k = 0; k < neigh.length; k++) {
          const nb = neigh[k];
          const ni = idx(grid, nb.x, nb.y);
          if (seen[ni]) continue;
          seen[ni] = 1;
          parent[ni] = i;
          opened[ni] = 1;
          events.push({ type: "open", x: nb.x, y: nb.y });
          bag.push(ni);
        }
      }
    }

    return finishResult(grid, false, [], closed, opened, events, explored, t0);
  }

  function search(grid, options) {
    const opts = normalizeOptions(options);
    switch (opts.algorithm) {
      case "astar":
      case "a*":
      case "a-star":
        return searchAStarLike(grid, opts, "astar");
      case "dijkstra":
        return searchAStarLike(grid, opts, "dijkstra");
      case "greedy":
      case "bestfirst":
      case "best-first":
        return searchAStarLike(grid, opts, "greedy");
      case "bfs":
        return searchUnweighted(grid, opts, false);
      case "dfs":
        return searchUnweighted(grid, opts, true);
      default:
        throw new Error("Unknown algorithm: " + opts.algorithm);
    }
  }

  const api = {
    CELL: CELL,
    MUD_COST: MUD_COST,
    SQRT2: SQRT2,
    idx: idx,
    inBounds: inBounds,
    getCell: getCell,
    isWalkable: isWalkable,
    enterCost: enterCost,
    moveCost: moveCost,
    neighbors: neighbors,
    heuristic: heuristic,
    search: search,
    astar: function (grid, options) {
      return search(grid, Object.assign({}, options, { algorithm: "astar" }));
    },
    dijkstra: function (grid, options) {
      return search(grid, Object.assign({}, options, { algorithm: "dijkstra" }));
    },
    bfs: function (grid, options) {
      return search(grid, Object.assign({}, options, { algorithm: "bfs" }));
    },
    dfs: function (grid, options) {
      return search(grid, Object.assign({}, options, { algorithm: "dfs" }));
    },
    greedy: function (grid, options) {
      return search(grid, Object.assign({}, options, { algorithm: "greedy" }));
    },
  };

  root.Pathfinding = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
