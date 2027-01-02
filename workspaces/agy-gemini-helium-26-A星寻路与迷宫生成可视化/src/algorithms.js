(function (global) {
  'use strict';

  const MazeLab = (global.MazeLab = global.MazeLab || {});
  const { MinHeap, EPS, computePathCost, heuristics } = MazeLab;

  const ALGORITHMS = [
    {
      id: 'astar',
      name: 'A* 启发式搜索',
      shortName: 'A*',
      weighted: true,
      optimal: true,
      usesHeuristic: true,
      description: 'f(n) = g(n) + h(n)，使用可采纳启发函数兼顾搜索效率与严格全局最优。',
    },
    {
      id: 'dijkstra',
      name: 'Dijkstra 迪杰斯特拉',
      shortName: 'Dijkstra',
      weighted: true,
      optimal: true,
      usesHeuristic: false,
      description: '按已知最小代价 g(n) 均匀扩散，严格处理加权泥地并保证全局最优。',
    },
    {
      id: 'bfs',
      name: 'BFS 广度优先搜索',
      shortName: 'BFS',
      weighted: false,
      optimal: false,
      usesHeuristic: false,
      description: '按层队列扩展，忽略泥地权重，保证最少步数但不一定最低代价。',
    },
    {
      id: 'dfs',
      name: 'DFS 深度优先搜索',
      shortName: 'DFS',
      weighted: false,
      optimal: false,
      usesHeuristic: false,
      description: '沿单分支栈式深入探索并回溯，不保证最短步数或最低代价。',
    },
    {
      id: 'greedy',
      name: '贪心最佳优先搜索',
      shortName: 'Greedy',
      weighted: false,
      optimal: false,
      usesHeuristic: true,
      description: '仅按启发距离 h(n) 冲向终点，开阔地极快但易受障碍和泥地误导。',
    },
  ];

  function getNow() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function reconstructPath(parents, startIdx, endIdx) {
    if (startIdx === endIdx) return [startIdx];
    if (parents[endIdx] === -1) return [];
    const path = [];
    let cur = endIdx;
    let guard = parents.length + 1;
    while (cur !== -1 && guard-- > 0) {
      path.push(cur);
      if (cur === startIdx) break;
      cur = parents[cur];
    }
    if (path[path.length - 1] !== startIdx) return [];
    path.reverse();
    return path;
  }

  function buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder) {
    const openSet = [];
    for (let i = 0; i < size; i++) {
      if (discoveredFlags[i] === 1 && closedFlags[i] === 0) {
        openSet.push(i);
      }
    }
    return { openSet, closedSet: closedOrder };
  }

  function runAStar(grid, options, recordEvents) {
    const size = grid.size;
    const cols = grid.cols;
    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const allowDiagonal = Boolean(options.allowDiagonal);
    const heuristicSpec = heuristics.resolveHeuristic(options.heuristic || 'manhattan', allowDiagonal);
    const hFn = heuristicSpec.fn;

    const parents = new Int32Array(size).fill(-1);
    const gScores = new Float64Array(size).fill(Infinity);
    const hScores = new Float64Array(size);
    const fScores = new Float64Array(size).fill(Infinity);
    const closedFlags = new Uint8Array(size);
    const discoveredFlags = new Uint8Array(size);
    const closedOrder = [];
    const events = recordEvents ? [] : null;
    const neighbors = [];

    let seqCounter = 0;
    // Tie-break on smaller h so A* focuses cleanly toward goal on open plateaus without losing optimality
    const openHeap = new MinHeap((a, b) => {
      const df = a.f - b.f;
      if (Math.abs(df) > EPS) return df;
      const dh = a.h - b.h;
      if (Math.abs(dh) > EPS) return dh;
      return a.seq - b.seq;
    });

    const startH = hFn(startIdx, endIdx, cols);
    gScores[startIdx] = 0;
    hScores[startIdx] = startH;
    fScores[startIdx] = startH;
    discoveredFlags[startIdx] = 1;
    openHeap.push({ idx: startIdx, g: 0, h: startH, f: startH, seq: seqCounter++ });
    if (recordEvents) {
      events.push({ type: 'open', idx: startIdx, g: 0, h: startH, f: startH, parent: -1 });
    }

    let found = false;
    while (openHeap.size > 0) {
      const current = openHeap.pop();
      const u = current.idx;
      if (closedFlags[u] === 1) continue;
      if (current.g > gScores[u] + EPS) continue;

      closedFlags[u] = 1;
      closedOrder.push(u);
      if (recordEvents) {
        events.push({
          type: 'close',
          idx: u,
          g: gScores[u],
          h: hScores[u],
          f: fScores[u],
          parent: parents[u],
        });
      }

      if (u === endIdx) {
        found = true;
        break;
      }

      grid.getNeighbors(u, allowDiagonal, neighbors);
      for (let i = 0; i < neighbors.length; i++) {
        const nb = neighbors[i];
        const v = nb.idx;
        if (closedFlags[v] === 1) continue;

        const tentativeG = gScores[u] + nb.moveCost;
        if (tentativeG < gScores[v] - EPS) {
          const h = discoveredFlags[v] === 1 ? hScores[v] : hFn(v, endIdx, cols);
          const f = tentativeG + h;
          parents[v] = u;
          gScores[v] = tentativeG;
          hScores[v] = h;
          fScores[v] = f;
          discoveredFlags[v] = 1;
          openHeap.push({ idx: v, g: tentativeG, h, f, seq: seqCounter++ });
          if (recordEvents) {
            events.push({ type: 'open', idx: v, g: tentativeG, h, f, parent: u });
          }
        }
      }
    }

    const path = found ? reconstructPath(parents, startIdx, endIdx) : [];
    const { openSet, closedSet } = buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder);
    return {
      found,
      path,
      events: events || [],
      openSet,
      closedSet,
      parents,
      gScores,
      hScores,
      fScores,
      effectiveHeuristic: heuristicSpec,
      isOptimal: true,
    };
  }

  function runDijkstra(grid, options, recordEvents) {
    const size = grid.size;
    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const allowDiagonal = Boolean(options.allowDiagonal);

    const parents = new Int32Array(size).fill(-1);
    const gScores = new Float64Array(size).fill(Infinity);
    const hScores = new Float64Array(size);
    const fScores = new Float64Array(size).fill(Infinity);
    const closedFlags = new Uint8Array(size);
    const discoveredFlags = new Uint8Array(size);
    const closedOrder = [];
    const events = recordEvents ? [] : null;
    const neighbors = [];

    let seqCounter = 0;
    const openHeap = new MinHeap((a, b) => {
      const dg = a.g - b.g;
      if (Math.abs(dg) > EPS) return dg;
      return a.seq - b.seq;
    });

    gScores[startIdx] = 0;
    fScores[startIdx] = 0;
    discoveredFlags[startIdx] = 1;
    openHeap.push({ idx: startIdx, g: 0, seq: seqCounter++ });
    if (recordEvents) {
      events.push({ type: 'open', idx: startIdx, g: 0, h: 0, f: 0, parent: -1 });
    }

    let found = false;
    while (openHeap.size > 0) {
      const current = openHeap.pop();
      const u = current.idx;
      if (closedFlags[u] === 1) continue;
      if (current.g > gScores[u] + EPS) continue;

      closedFlags[u] = 1;
      closedOrder.push(u);
      if (recordEvents) {
        events.push({
          type: 'close',
          idx: u,
          g: gScores[u],
          h: 0,
          f: gScores[u],
          parent: parents[u],
        });
      }

      if (u === endIdx) {
        found = true;
        break;
      }

      grid.getNeighbors(u, allowDiagonal, neighbors);
      for (let i = 0; i < neighbors.length; i++) {
        const nb = neighbors[i];
        const v = nb.idx;
        if (closedFlags[v] === 1) continue;

        const tentativeG = gScores[u] + nb.moveCost;
        if (tentativeG < gScores[v] - EPS) {
          parents[v] = u;
          gScores[v] = tentativeG;
          fScores[v] = tentativeG;
          discoveredFlags[v] = 1;
          openHeap.push({ idx: v, g: tentativeG, seq: seqCounter++ });
          if (recordEvents) {
            events.push({ type: 'open', idx: v, g: tentativeG, h: 0, f: tentativeG, parent: u });
          }
        }
      }
    }

    const path = found ? reconstructPath(parents, startIdx, endIdx) : [];
    const { openSet, closedSet } = buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder);
    return {
      found,
      path,
      events: events || [],
      openSet,
      closedSet,
      parents,
      gScores,
      hScores,
      fScores,
      effectiveHeuristic: null,
      isOptimal: true,
    };
  }

  function runBFS(grid, options, recordEvents) {
    const size = grid.size;
    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const allowDiagonal = Boolean(options.allowDiagonal);

    const parents = new Int32Array(size).fill(-1);
    const gScores = new Float64Array(size).fill(Infinity);
    const hScores = new Float64Array(size);
    const fScores = new Float64Array(size).fill(Infinity);
    const closedFlags = new Uint8Array(size);
    const discoveredFlags = new Uint8Array(size);
    const closedOrder = [];
    const events = recordEvents ? [] : null;
    const neighbors = [];

    const queue = new Int32Array(size);
    let head = 0;
    let tail = 0;

    gScores[startIdx] = 0;
    fScores[startIdx] = 0;
    discoveredFlags[startIdx] = 1;
    queue[tail++] = startIdx;
    if (recordEvents) {
      events.push({ type: 'open', idx: startIdx, g: 0, h: 0, f: 0, parent: -1 });
    }

    let found = false;
    while (head < tail) {
      const u = queue[head++];
      closedFlags[u] = 1;
      closedOrder.push(u);
      if (recordEvents) {
        events.push({
          type: 'close',
          idx: u,
          g: gScores[u],
          h: 0,
          f: fScores[u],
          parent: parents[u],
        });
      }

      if (u === endIdx) {
        found = true;
        break;
      }

      grid.getNeighbors(u, allowDiagonal, neighbors);
      for (let i = 0; i < neighbors.length; i++) {
        const nb = neighbors[i];
        const v = nb.idx;
        if (discoveredFlags[v] === 1) continue;

        discoveredFlags[v] = 1;
        parents[v] = u;
        const stepDepth = fScores[u] + 1;
        // Track actual accumulated terrain cost in gScores for teaching inspection,
        // while BFS expansion strictly follows unweighted hop depth in FIFO order.
        const actualG = gScores[u] + nb.moveCost;
        gScores[v] = actualG;
        fScores[v] = stepDepth;
        queue[tail++] = v;
        if (recordEvents) {
          events.push({ type: 'open', idx: v, g: actualG, h: 0, f: stepDepth, parent: u });
        }
      }
    }

    const path = found ? reconstructPath(parents, startIdx, endIdx) : [];
    const { openSet, closedSet } = buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder);
    return {
      found,
      path,
      events: events || [],
      openSet,
      closedSet,
      parents,
      gScores,
      hScores,
      fScores,
      effectiveHeuristic: null,
      isOptimal: false,
    };
  }

  function runDFS(grid, options, recordEvents) {
    const size = grid.size;
    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const allowDiagonal = Boolean(options.allowDiagonal);

    const parents = new Int32Array(size).fill(-1);
    const gScores = new Float64Array(size).fill(Infinity);
    const hScores = new Float64Array(size);
    const fScores = new Float64Array(size).fill(Infinity);
    const closedFlags = new Uint8Array(size);
    const discoveredFlags = new Uint8Array(size);
    const closedOrder = [];
    const events = recordEvents ? [] : null;
    const neighbors = [];

    const stack = [{ idx: startIdx, parent: -1, g: 0, depth: 0 }];
    discoveredFlags[startIdx] = 1;
    gScores[startIdx] = 0;
    fScores[startIdx] = 0;
    if (recordEvents) {
      events.push({ type: 'open', idx: startIdx, g: 0, h: 0, f: 0, parent: -1 });
    }

    let found = false;
    while (stack.length > 0) {
      const current = stack.pop();
      const u = current.idx;
      if (closedFlags[u] === 1) continue;

      closedFlags[u] = 1;
      parents[u] = current.parent;
      gScores[u] = current.g;
      fScores[u] = current.depth;
      closedOrder.push(u);
      if (recordEvents) {
        events.push({
          type: 'close',
          idx: u,
          g: current.g,
          h: 0,
          f: current.depth,
          parent: current.parent,
        });
      }

      if (u === endIdx) {
        found = true;
        break;
      }

      grid.getNeighbors(u, allowDiagonal, neighbors);
      // Reverse push so first cardinal direction (Up, Right, Down, Left) is explored first
      for (let i = neighbors.length - 1; i >= 0; i--) {
        const nb = neighbors[i];
        const v = nb.idx;
        if (closedFlags[v] === 1) continue;

        const actualG = current.g + nb.moveCost;
        const depth = current.depth + 1;
        stack.push({ idx: v, parent: u, g: actualG, depth });
        if (discoveredFlags[v] === 0) {
          discoveredFlags[v] = 1;
          parents[v] = u;
          gScores[v] = actualG;
          fScores[v] = depth;
          if (recordEvents) {
            events.push({ type: 'open', idx: v, g: actualG, h: 0, f: depth, parent: u });
          }
        }
      }
    }

    const path = found ? reconstructPath(parents, startIdx, endIdx) : [];
    const { openSet, closedSet } = buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder);
    return {
      found,
      path,
      events: events || [],
      openSet,
      closedSet,
      parents,
      gScores,
      hScores,
      fScores,
      effectiveHeuristic: null,
      isOptimal: false,
    };
  }

  function runGreedy(grid, options, recordEvents) {
    const size = grid.size;
    const cols = grid.cols;
    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const allowDiagonal = Boolean(options.allowDiagonal);
    const heuristicSpec = heuristics.resolveHeuristic(options.heuristic || 'manhattan', allowDiagonal);
    const hFn = heuristicSpec.fn;

    const parents = new Int32Array(size).fill(-1);
    const gScores = new Float64Array(size).fill(Infinity);
    const hScores = new Float64Array(size);
    const fScores = new Float64Array(size).fill(Infinity);
    const closedFlags = new Uint8Array(size);
    const discoveredFlags = new Uint8Array(size);
    const closedOrder = [];
    const events = recordEvents ? [] : null;
    const neighbors = [];

    let seqCounter = 0;
    const openHeap = new MinHeap((a, b) => {
      const dh = a.h - b.h;
      if (Math.abs(dh) > EPS) return dh;
      return a.seq - b.seq;
    });

    const startH = hFn(startIdx, endIdx, cols);
    gScores[startIdx] = 0;
    hScores[startIdx] = startH;
    fScores[startIdx] = startH;
    discoveredFlags[startIdx] = 1;
    openHeap.push({ idx: startIdx, h: startH, seq: seqCounter++ });
    if (recordEvents) {
      events.push({ type: 'open', idx: startIdx, g: 0, h: startH, f: startH, parent: -1 });
    }

    let found = false;
    while (openHeap.size > 0) {
      const current = openHeap.pop();
      const u = current.idx;
      if (closedFlags[u] === 1) continue;

      closedFlags[u] = 1;
      closedOrder.push(u);
      if (recordEvents) {
        events.push({
          type: 'close',
          idx: u,
          g: gScores[u],
          h: hScores[u],
          f: fScores[u],
          parent: parents[u],
        });
      }

      if (u === endIdx) {
        found = true;
        break;
      }

      grid.getNeighbors(u, allowDiagonal, neighbors);
      for (let i = 0; i < neighbors.length; i++) {
        const nb = neighbors[i];
        const v = nb.idx;
        if (discoveredFlags[v] === 1) continue;

        discoveredFlags[v] = 1;
        parents[v] = u;
        const actualG = gScores[u] + nb.moveCost;
        const h = hFn(v, endIdx, cols);
        gScores[v] = actualG;
        hScores[v] = h;
        fScores[v] = h;
        openHeap.push({ idx: v, h, seq: seqCounter++ });
        if (recordEvents) {
          events.push({ type: 'open', idx: v, g: actualG, h, f: h, parent: u });
        }
      }
    }

    const path = found ? reconstructPath(parents, startIdx, endIdx) : [];
    const { openSet, closedSet } = buildOpenAndClosedLists(size, closedFlags, discoveredFlags, closedOrder);
    return {
      found,
      path,
      events: events || [],
      openSet,
      closedSet,
      parents,
      gScores,
      hScores,
      fScores,
      effectiveHeuristic: heuristicSpec,
      isOptimal: false,
    };
  }

  function runAlgorithm(grid, algorithmId = 'astar', options = {}) {
    const recordEvents = options.recordEvents !== false;
    const allowDiagonal = Boolean(options.allowDiagonal);

    const t0 = getNow();
    let core;
    switch (algorithmId) {
      case 'astar':
        core = runAStar(grid, options, recordEvents);
        break;
      case 'dijkstra':
        core = runDijkstra(grid, options, recordEvents);
        break;
      case 'bfs':
        core = runBFS(grid, options, recordEvents);
        break;
      case 'dfs':
        core = runDFS(grid, options, recordEvents);
        break;
      case 'greedy':
        core = runGreedy(grid, options, recordEvents);
        break;
      default:
        throw new Error(`Unknown algorithm: ${algorithmId}`);
    }
    const computeTimeMs = getNow() - t0;

    const pathSteps = core.path.length > 0 ? core.path.length - 1 : 0;
    const totalCost = core.found ? computePathCost(grid, core.path) : 0;

    return {
      algorithmId,
      found: core.found,
      path: core.path,
      events: core.events,
      openSet: core.openSet,
      closedSet: core.closedSet,
      parents: core.parents,
      gScores: core.gScores,
      hScores: core.hScores,
      fScores: core.fScores,
      visitedCount: core.closedSet.length,
      pathSteps,
      totalCost,
      computeTimeMs,
      effectiveHeuristic: core.effectiveHeuristic,
      allowDiagonal,
      isOptimal: core.isOptimal,
    };
  }

  MazeLab.ALGORITHMS = ALGORITHMS;
  MazeLab.runAlgorithm = runAlgorithm;
})(typeof window !== 'undefined' ? window : globalThis);
