(function (global) {
  'use strict';

  const MazeLab = (global.MazeLab = global.MazeLab || {});
  const { CELL_EMPTY, CELL_WALL, CELL_MUD } = MazeLab;

  const MAZES = [
    {
      id: 'backtracker',
      name: '递归回溯迷宫',
      shortName: '递归回溯',
      description: '深度优先栈式挖掘（Recursive Backtracker），生成蜿蜒曲折的经典完美迷宫。',
    },
    {
      id: 'division',
      name: '递归分割迷宫',
      shortName: '递归分割',
      description: '递归切分空间并留出门洞（Recursive Division），呈现规整的房间与通道结构。',
    },
    {
      id: 'random',
      name: '随机障碍与泥地',
      shortName: '随机地形',
      description: '随机生成墙体障碍与成片加权泥地（代价 = 5），直观对比 A*/Dijkstra 与 BFS。',
    },
  ];

  function createRng(seed) {
    if (typeof seed !== 'number' || !Number.isFinite(seed)) {
      return () => Math.random();
    }
    let s = seed >>> 0;
    return () => {
      s += 0x6d2b79f5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function randInt(min, max, rng) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function lastOddBelow(limit) {
    // Returns largest odd integer strictly less than limit (i.e. inside outer border)
    const maxInterior = limit - 2;
    if (maxInterior <= 1) return 1;
    return maxInterior % 2 === 1 ? maxInterior : maxInterior - 1;
  }

  function isReachable(cells, cols, rows, startIdx, endIdx) {
    if (startIdx === endIdx) return true;
    const size = cols * rows;
    if (cells[startIdx] === CELL_WALL || cells[endIdx] === CELL_WALL) return false;
    const visited = new Uint8Array(size);
    const queue = new Int32Array(size);
    let head = 0;
    let tail = 0;
    visited[startIdx] = 1;
    queue[tail++] = startIdx;

    while (head < tail) {
      const u = queue[head++];
      const c = u % cols;
      const r = (u / cols) | 0;
      if (c > 0) {
        const n = u - 1;
        if (!visited[n] && cells[n] !== CELL_WALL) {
          if (n === endIdx) return true;
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (c + 1 < cols) {
        const n = u + 1;
        if (!visited[n] && cells[n] !== CELL_WALL) {
          if (n === endIdx) return true;
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (r > 0) {
        const n = u - cols;
        if (!visited[n] && cells[n] !== CELL_WALL) {
          if (n === endIdx) return true;
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (r + 1 < rows) {
        const n = u + cols;
        if (!visited[n] && cells[n] !== CELL_WALL) {
          if (n === endIdx) return true;
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    return false;
  }

  function generateBacktracker(grid, rng) {
    const cols = grid.cols;
    const rows = grid.rows;
    const size = cols * rows;
    const cells = new Uint8Array(size);
    cells.fill(CELL_WALL);

    const events = [];
    const maxOddCol = lastOddBelow(cols);
    const maxOddRow = lastOddBelow(rows);

    const startCol = 1;
    const startRow = 1;
    const endCol = maxOddCol;
    const endRow = maxOddRow;

    const visited = new Uint8Array(size);
    const idxOf = (c, r) => r * cols + c;

    const stack = [[startCol, startRow]];
    const firstIdx = idxOf(startCol, startRow);
    visited[firstIdx] = 1;
    cells[firstIdx] = CELL_EMPTY;
    events.push({ type: 'carve', idx: firstIdx });

    const dirs = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ];

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const c = top[0];
      const r = top[1];

      const candidates = [];
      for (let i = 0; i < 4; i++) {
        const nc = c + dirs[i][0];
        const nr = r + dirs[i][1];
        if (nc >= 1 && nc <= maxOddCol && nr >= 1 && nr <= maxOddRow) {
          const nIdx = idxOf(nc, nr);
          if (!visited[nIdx]) {
            candidates.push([nc, nr, c + (dirs[i][0] >> 1), r + (dirs[i][1] >> 1)]);
          }
        }
      }

      if (candidates.length === 0) {
        stack.pop();
        continue;
      }

      const pick = candidates[Math.floor(rng() * candidates.length)];
      const nc = pick[0];
      const nr = pick[1];
      const mc = pick[2];
      const mr = pick[3];

      const midIdx = idxOf(mc, mr);
      const nextIdx = idxOf(nc, nr);

      visited[nextIdx] = 1;
      cells[midIdx] = CELL_EMPTY;
      cells[nextIdx] = CELL_EMPTY;
      events.push({ type: 'carve', idx: midIdx });
      events.push({ type: 'carve', idx: nextIdx });
      stack.push([nc, nr]);
    }

    const startIdx = idxOf(startCol, startRow);
    const endIdx = idxOf(endCol, endRow);
    cells[startIdx] = CELL_EMPTY;
    cells[endIdx] = CELL_EMPTY;

    return {
      type: 'backtracker',
      initialFill: 'wall',
      events,
      finalCells: cells,
      startIdx,
      endIdx,
    };
  }

  function generateDivision(grid, rng) {
    const cols = grid.cols;
    const rows = grid.rows;
    const size = cols * rows;
    const cells = new Uint8Array(size);
    const events = [];
    const idxOf = (c, r) => r * cols + c;

    const maxOddCol = lastOddBelow(cols);
    const maxOddRow = lastOddBelow(rows);

    // Keep user's endpoints if they sit cleanly on interior odd coordinates
    const isInteriorOdd = (idx) => {
      const c = idx % cols;
      const r = (idx / cols) | 0;
      return c >= 1 && c <= maxOddCol && r >= 1 && r <= maxOddRow && c % 2 === 1 && r % 2 === 1;
    };

    let startIdx = isInteriorOdd(grid.startIdx) ? grid.startIdx : idxOf(1, 1);
    let endIdx = isInteriorOdd(grid.endIdx) ? grid.endIdx : idxOf(maxOddCol, maxOddRow);
    if (startIdx === endIdx) {
      startIdx = idxOf(1, 1);
      endIdx = idxOf(maxOddCol, maxOddRow);
    }

    const placeWall = (c, r) => {
      const idx = idxOf(c, r);
      if (idx === startIdx || idx === endIdx) return;
      if (cells[idx] === CELL_WALL) return;
      cells[idx] = CELL_WALL;
      events.push({ type: 'wall', idx });
    };

    // Draw outer border walls around the active odd interior region
    const borderRight = maxOddCol + 1 < cols ? maxOddCol + 1 : cols - 1;
    const borderBottom = maxOddRow + 1 < rows ? maxOddRow + 1 : rows - 1;

    for (let c = 0; c <= borderRight; c++) placeWall(c, 0);
    for (let r = 1; r <= borderBottom; r++) placeWall(borderRight, r);
    for (let c = borderRight - 1; c >= 0; c--) placeWall(c, borderBottom);
    for (let r = borderBottom - 1; r >= 1; r--) placeWall(0, r);

    // Seal trailing col/row on even-sized grids so no disconnected exterior cells remain
    for (let c = borderRight + 1; c < cols; c++) {
      for (let r = 0; r < rows; r++) placeWall(c, r);
    }
    for (let r = borderBottom + 1; r < rows; r++) {
      for (let c = 0; c <= borderRight; c++) placeWall(c, r);
    }

    // Recursively bisect odd-bounded chambers: walls strictly on even lines, passages on odd coords.
    // Stop once a chamber reaches room-scale (<= 4 cells on either side) or occasionally at 5x5
    // to yield crisp room-and-doorway architecture distinct from Backtracker's winding corridors.
    function divide(minC, maxC, minR, maxR) {
      const width = maxC - minC + 1;
      const height = maxR - minR + 1;
      if (width < 5 || height < 5) {
        // Still allow splitting very long 3-wide halls along their long axis
        if (width >= 7 && height >= 3) {
          // continue vertically
        } else if (height >= 7 && width >= 3) {
          // continue horizontally
        } else {
          return;
        }
      }

      let horizontal;
      if (width >= 7 && height < 5) {
        horizontal = false;
      } else if (height >= 7 && width < 5) {
        horizontal = true;
      } else if (width > height) {
        horizontal = false;
      } else if (height > width) {
        horizontal = true;
      } else {
        horizontal = rng() < 0.5;
      }

      if (horizontal) {
        // Choose even row strictly between minR and maxR
        const rowChoices = [];
        for (let r = minR + 1; r <= maxR - 1; r += 2) rowChoices.push(r);
        if (rowChoices.length === 0) return;
        const wallR = rowChoices[Math.floor(rng() * rowChoices.length)];

        // Choose odd column for doorway passage
        const colChoices = [];
        for (let c = minC; c <= maxC; c += 2) colChoices.push(c);
        const passageC = colChoices[Math.floor(rng() * colChoices.length)];

        for (let c = minC; c <= maxC; c++) {
          if (c === passageC) continue;
          placeWall(c, wallR);
        }

        divide(minC, maxC, minR, wallR - 1);
        divide(minC, maxC, wallR + 1, maxR);
      } else {
        // Choose even column strictly between minC and maxC
        const colChoices = [];
        for (let c = minC + 1; c <= maxC - 1; c += 2) colChoices.push(c);
        if (colChoices.length === 0) return;
        const wallC = colChoices[Math.floor(rng() * colChoices.length)];

        // Choose odd row for doorway passage
        const rowChoices = [];
        for (let r = minR; r <= maxR; r += 2) rowChoices.push(r);
        const passageR = rowChoices[Math.floor(rng() * rowChoices.length)];

        for (let r = minR; r <= maxR; r++) {
          if (r === passageR) continue;
          placeWall(wallC, r);
        }

        divide(minC, wallC - 1, minR, maxR);
        divide(wallC + 1, maxC, minR, maxR);
      }
    }

    divide(1, maxOddCol, 1, maxOddRow);

    return {
      type: 'division',
      initialFill: 'empty',
      events,
      finalCells: cells,
      startIdx,
      endIdx,
    };
  }

  function generateRandom(grid, rng, options) {
    const cols = grid.cols;
    const rows = grid.rows;
    const size = cols * rows;
    const wallDensity =
      options && typeof options.wallDensity === 'number' ? options.wallDensity : 0.25;
    const mudDensity =
      options && typeof options.mudDensity === 'number' ? options.mudDensity : 0.22;

    const startIdx = grid.startIdx;
    const endIdx = grid.endIdx;
    const sc = startIdx % cols;
    const sr = (startIdx / cols) | 0;
    const ec = endIdx % cols;
    const er = (endIdx / cols) | 0;
    const idxOf = (c, r) => r * cols + c;

    const isProtected = (idx) => {
      const c = idx % cols;
      const r = (idx / cols) | 0;
      const nearStart = Math.abs(c - sc) <= 1 && Math.abs(r - sr) <= 1;
      const nearEnd = Math.abs(c - ec) <= 1 && Math.abs(r - er) <= 1;
      return nearStart || nearEnd;
    };

    const maxAttempts = 16;
    let bestCells = null;
    let bestEvents = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const cells = new Uint8Array(size);
      const mudList = [];
      const wallList = [];

      // 1. Seed organic mud patches via soft radial/random-walk clusters
      const targetMud = Math.floor(size * mudDensity);
      const clusterCount = Math.max(3, Math.round(size / 210));
      let mudCount = 0;

      for (let k = 0; k < clusterCount && mudCount < targetMud; k++) {
        const cx = randInt(2, Math.max(2, cols - 3), rng);
        const cy = randInt(1, Math.max(1, rows - 2), rng);
        const rx = 2.0 + rng() * 2.8;
        const ry = 1.8 + rng() * 2.5;
        const minC = Math.max(0, Math.floor(cx - rx - 1));
        const maxC = Math.min(cols - 1, Math.ceil(cx + rx + 1));
        const minR = Math.max(0, Math.floor(cy - ry - 1));
        const maxR = Math.min(rows - 1, Math.ceil(cy + ry + 1));

        for (let r = minR; r <= maxR; r++) {
          for (let c = minC; c <= maxC; c++) {
            const idx = idxOf(c, r);
            if (isProtected(idx) || cells[idx] !== CELL_EMPTY) continue;
            const norm = ((c - cx) * (c - cx)) / (rx * rx) + ((r - cy) * (r - cy)) / (ry * ry);
            const jitter = rng() * 0.45;
            if (norm + jitter <= 1.08) {
              cells[idx] = CELL_MUD;
              mudList.push(idx);
              mudCount++;
            }
          }
        }
      }

      // Top up remaining mud density randomly adjacent to existing mud or scattered
      let safety = size * 2;
      while (mudCount < targetMud && safety-- > 0) {
        const idx = Math.floor(rng() * size);
        if (isProtected(idx) || cells[idx] !== CELL_EMPTY) continue;
        cells[idx] = CELL_MUD;
        mudList.push(idx);
        mudCount++;
      }

      // 2. Scatter wall obstacles + short barrier segments
      const targetWalls = Math.floor(size * wallDensity);
      let wallCount = 0;
      const wallCandidates = [];
      for (let i = 0; i < size; i++) {
        if (!isProtected(i)) wallCandidates.push(i);
      }
      shuffleInPlace(wallCandidates, rng);

      for (let i = 0; i < wallCandidates.length && wallCount < targetWalls; i++) {
        const idx = wallCandidates[i];
        if (cells[idx] === CELL_WALL) continue;

        // Place wall (replacing empty or occasional mud edges)
        if (cells[idx] === CELL_MUD && rng() < 0.72) continue;

        const c = idx % cols;
        const r = (idx / cols) | 0;
        cells[idx] = CELL_WALL;
        wallList.push(idx);
        wallCount++;

        // Occasional short 2-3 cell segment for more interesting detours
        if (rng() < 0.35 && wallCount < targetWalls) {
          const horiz = rng() < 0.5;
          const dc = horiz ? (rng() < 0.5 ? 1 : -1) : 0;
          const dr = horiz ? 0 : rng() < 0.5 ? 1 : -1;
          const len = rng() < 0.5 ? 1 : 2;
          let nc = c;
          let nr = r;
          for (let step = 0; step < len && wallCount < targetWalls; step++) {
            nc += dc;
            nr += dr;
            if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) break;
            const nIdx = idxOf(nc, nr);
            if (isProtected(nIdx) || cells[nIdx] === CELL_WALL) break;
            if (cells[nIdx] === CELL_MUD && rng() < 0.75) break;
            cells[nIdx] = CELL_WALL;
            wallList.push(nIdx);
            wallCount++;
          }
        }
      }

      if (isReachable(cells, cols, rows, startIdx, endIdx)) {
        bestCells = cells;
        bestEvents = [];
        for (let i = 0; i < mudList.length; i++) {
          const idx = mudList[i];
          if (cells[idx] === CELL_MUD) bestEvents.push({ type: 'mud', idx });
        }
        for (let i = 0; i < wallList.length; i++) {
          const idx = wallList[i];
          if (cells[idx] === CELL_WALL) bestEvents.push({ type: 'wall', idx });
        }
        break;
      }

      bestCells = cells;
      bestEvents = [];
      for (let i = 0; i < mudList.length; i++) {
        const idx = mudList[i];
        if (cells[idx] === CELL_MUD) bestEvents.push({ type: 'mud', idx });
      }
      for (let i = 0; i < wallList.length; i++) {
        const idx = wallList[i];
        if (cells[idx] === CELL_WALL) bestEvents.push({ type: 'wall', idx });
      }
    }

    // Fallback: guarantee solvability if all random attempts happened to seal endpoints
    if (!isReachable(bestCells, cols, rows, startIdx, endIdx)) {
      let cc = sc;
      let rr = sr;
      while (cc !== ec) {
        cc += cc < ec ? 1 : -1;
        const idx = idxOf(cc, rr);
        if (bestCells[idx] === CELL_WALL) {
          bestCells[idx] = CELL_EMPTY;
        }
      }
      while (rr !== er) {
        rr += rr < er ? 1 : -1;
        const idx = idxOf(cc, rr);
        if (bestCells[idx] === CELL_WALL) {
          bestCells[idx] = CELL_EMPTY;
        }
      }
      // Rebuild events cleanly from finalCells so animation matches final state
      bestEvents = [];
      for (let i = 0; i < size; i++) {
        if (bestCells[i] === CELL_MUD) bestEvents.push({ type: 'mud', idx: i });
      }
      for (let i = 0; i < size; i++) {
        if (bestCells[i] === CELL_WALL) bestEvents.push({ type: 'wall', idx: i });
      }
    }

    return {
      type: 'random',
      initialFill: 'empty',
      events: bestEvents,
      finalCells: bestCells,
      startIdx,
      endIdx,
    };
  }

  function generateMaze(grid, type = 'backtracker', options = {}) {
    const rng = createRng(options.seed);
    switch (type) {
      case 'backtracker':
        return generateBacktracker(grid, rng);
      case 'division':
        return generateDivision(grid, rng);
      case 'random':
        return generateRandom(grid, rng, options);
      default:
        throw new Error(`Unknown maze generator: ${type}`);
    }
  }

  MazeLab.MAZES = MAZES;
  MazeLab.generateMaze = generateMaze;
})(typeof window !== 'undefined' ? window : globalThis);
