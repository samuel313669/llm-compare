(function (global) {
  'use strict';

  const MazeLab = (global.MazeLab = global.MazeLab || {});

  const DEFAULT_COLS = 45;
  const DEFAULT_ROWS = 25;

  const CELL_EMPTY = 0;
  const CELL_WALL = 1;
  const CELL_MUD = 2;

  const MUD_COST = 5;
  const SQRT2 = Math.SQRT2;
  const EPS = 1e-9;

  // Cardinal directions: Up, Right, Down, Left
  const CARDINAL_DIRS = [
    [0, -1, 1],
    [1, 0, 1],
    [0, 1, 1],
    [-1, 0, 1],
  ];

  // Diagonal directions: Up-Right, Down-Right, Down-Left, Up-Left
  const DIAGONAL_DIRS = [
    [1, -1, SQRT2],
    [1, 1, SQRT2],
    [-1, 1, SQRT2],
    [-1, -1, SQRT2],
  ];

  class MinHeap {
    constructor(compareFn) {
      this._data = [];
      this._compare = compareFn || ((a, b) => a - b);
    }

    get size() {
      return this._data.length;
    }

    clear() {
      this._data.length = 0;
    }

    peek() {
      return this._data.length > 0 ? this._data[0] : undefined;
    }

    push(item) {
      const data = this._data;
      data.push(item);
      this._siftUp(data.length - 1);
    }

    pop() {
      const data = this._data;
      if (data.length === 0) return undefined;
      const top = data[0];
      const last = data.pop();
      if (data.length > 0) {
        data[0] = last;
        this._siftDown(0);
      }
      return top;
    }

    _siftUp(i) {
      const data = this._data;
      const cmp = this._compare;
      const item = data[i];
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (cmp(item, data[parent]) >= 0) break;
        data[i] = data[parent];
        i = parent;
      }
      data[i] = item;
    }

    _siftDown(i) {
      const data = this._data;
      const cmp = this._compare;
      const n = data.length;
      const item = data[i];
      while (true) {
        const left = (i << 1) + 1;
        if (left >= n) break;
        const right = left + 1;
        let smallest = left;
        if (right < n && cmp(data[right], data[left]) < 0) {
          smallest = right;
        }
        if (cmp(data[smallest], item) >= 0) break;
        data[i] = data[smallest];
        i = smallest;
      }
      data[i] = item;
    }
  }

  class GridModel {
    constructor(cols = DEFAULT_COLS, rows = DEFAULT_ROWS) {
      this.cols = cols;
      this.rows = rows;
      this.size = cols * rows;
      this.cells = new Uint8Array(this.size);

      // Default balanced odd coordinates near horizontal quartiles & vertical center
      const defaultStartCol = this._toNearestOdd(Math.max(1, Math.floor(cols * 0.13)), cols);
      const defaultEndCol = this._toNearestOdd(Math.min(cols - 2, Math.floor(cols * 0.87)), cols);
      const defaultMidRow = this._toNearestOdd(Math.floor(rows / 2), rows);

      this.startIdx = this.index(defaultStartCol, defaultMidRow);
      this.endIdx = this.index(defaultEndCol, defaultMidRow);
    }

    _toNearestOdd(v, max) {
      let clamped = Math.max(0, Math.min(max - 1, v));
      if (max >= 3 && clamped % 2 === 0) {
        clamped = clamped > 0 ? clamped - 1 : 1;
      }
      return clamped;
    }

    index(col, row) {
      return row * this.cols + col;
    }

    colOf(idx) {
      return idx % this.cols;
    }

    rowOf(idx) {
      return (idx / this.cols) | 0;
    }

    inBounds(col, row) {
      return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
    }

    isValidIdx(idx) {
      return idx >= 0 && idx < this.size;
    }

    isEndpoint(idx) {
      return idx === this.startIdx || idx === this.endIdx;
    }

    getCell(idx) {
      if (!this.isValidIdx(idx)) return CELL_WALL;
      return this.cells[idx];
    }

    setCell(idx, type) {
      if (!this.isValidIdx(idx)) return false;
      if (this.isEndpoint(idx) && type !== CELL_EMPTY) return false;
      if (this.cells[idx] === type) return false;
      this.cells[idx] = type;
      return true;
    }

    isWall(idx) {
      if (!this.isValidIdx(idx)) return true;
      if (this.isEndpoint(idx)) return false;
      return this.cells[idx] === CELL_WALL;
    }

    isMud(idx) {
      if (!this.isValidIdx(idx) || this.isEndpoint(idx)) return false;
      return this.cells[idx] === CELL_MUD;
    }

    /**
     * Entry traversal cost for stepping into `idx`.
     * Endpoints are treated as normal cost (1) while preserving any underlying mud
     * if the user drags Start/End across a mud patch.
     */
    getCellWeight(idx) {
      if (!this.isValidIdx(idx)) return Infinity;
      if (this.isEndpoint(idx)) return 1;
      const cell = this.cells[idx];
      if (cell === CELL_WALL) return Infinity;
      if (cell === CELL_MUD) return MUD_COST;
      return 1;
    }

    setStart(idx) {
      if (!this.isValidIdx(idx)) return false;
      if (idx === this.startIdx || idx === this.endIdx) return false;
      if (this.cells[idx] === CELL_WALL) return false;
      this.startIdx = idx;
      return true;
    }

    setEnd(idx) {
      if (!this.isValidIdx(idx)) return false;
      if (idx === this.endIdx || idx === this.startIdx) return false;
      if (this.cells[idx] === CELL_WALL) return false;
      this.endIdx = idx;
      return true;
    }

    clearAll() {
      this.cells.fill(CELL_EMPTY);
    }

    copyFromCells(sourceCells) {
      if (sourceCells.length !== this.size) {
        throw new Error('Cell array length mismatch');
      }
      this.cells.set(sourceCells);
      // Ensure endpoints never sit on walls
      this.cells[this.startIdx] = this.cells[this.startIdx] === CELL_WALL ? CELL_EMPTY : this.cells[this.startIdx];
      this.cells[this.endIdx] = this.cells[this.endIdx] === CELL_WALL ? CELL_EMPTY : this.cells[this.endIdx];
    }

    clone() {
      const copy = new GridModel(this.cols, this.rows);
      copy.cells.set(this.cells);
      copy.startIdx = this.startIdx;
      copy.endIdx = this.endIdx;
      return copy;
    }

    /**
     * Returns traversable neighbors from `idx`.
     * Diagonal movement forbids corner cutting when either adjacent orthogonal cell is a wall.
     */
    getNeighbors(idx, allowDiagonal = false, out = null) {
      const result = out || [];
      result.length = 0;

      const cols = this.cols;
      const rows = this.rows;
      const c = idx % cols;
      const r = (idx / cols) | 0;

      for (let i = 0; i < CARDINAL_DIRS.length; i++) {
        const nc = c + CARDINAL_DIRS[i][0];
        const nr = r + CARDINAL_DIRS[i][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        const w = this.getCellWeight(nIdx);
        if (w === Infinity) continue;
        result.push({ idx: nIdx, stepBase: 1, moveCost: w });
      }

      if (allowDiagonal) {
        for (let i = 0; i < DIAGONAL_DIRS.length; i++) {
          const dc = DIAGONAL_DIRS[i][0];
          const dr = DIAGONAL_DIRS[i][1];
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          const nIdx = nr * cols + nc;
          const w = this.getCellWeight(nIdx);
          if (w === Infinity) continue;
          // Prevent diagonal corner cutting across solid walls
          const adjH = r * cols + (c + dc);
          const adjV = (r + dr) * cols + c;
          if (this.isWall(adjH) || this.isWall(adjV)) continue;
          result.push({ idx: nIdx, stepBase: SQRT2, moveCost: SQRT2 * w });
        }
      }

      return result;
    }

    /**
     * Bresenham line rasterization returning inclusive cell indices for gap-free dragging.
     */
    getLineIndices(idxA, idxB) {
      if (!this.isValidIdx(idxA) && !this.isValidIdx(idxB)) return [];
      if (!this.isValidIdx(idxA)) return [idxB];
      if (!this.isValidIdx(idxB)) return [idxA];
      if (idxA === idxB) return [idxA];

      let x0 = this.colOf(idxA);
      let y0 = this.rowOf(idxA);
      const x1 = this.colOf(idxB);
      const y1 = this.rowOf(idxB);

      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;

      const indices = [];
      while (true) {
        indices.push(this.index(x0, y0));
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          x0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          y0 += sy;
        }
      }
      return indices;
    }
  }

  function manhattan(idxA, idxB, cols) {
    const dc = Math.abs((idxA % cols) - (idxB % cols));
    const dr = Math.abs(((idxA / cols) | 0) - ((idxB / cols) | 0));
    return dc + dr;
  }

  function euclidean(idxA, idxB, cols) {
    const dc = (idxA % cols) - (idxB % cols);
    const dr = ((idxA / cols) | 0) - ((idxB / cols) | 0);
    return Math.hypot(dc, dr);
  }

  /**
   * Admissible and consistent diagonal heuristic generalizing Manhattan for 8-direction grids
   * where orthogonal step cost = 1 and diagonal step cost = SQRT2 (min terrain weight = 1).
   */
  function octile(idxA, idxB, cols) {
    const dc = Math.abs((idxA % cols) - (idxB % cols));
    const dr = Math.abs(((idxA / cols) | 0) - ((idxB / cols) | 0));
    const minD = dc < dr ? dc : dr;
    return dc + dr + (SQRT2 - 2) * minD;
  }

  function resolveHeuristic(name = 'manhattan', allowDiagonal = false) {
    if (name === 'euclidean') {
      return {
        id: 'euclidean',
        label: '欧几里得距离',
        fn: euclidean,
        corrected: false,
      };
    }
    if (allowDiagonal) {
      return {
        id: 'octile',
        label: '八方向距离 (Octile)',
        fn: octile,
        corrected: true,
      };
    }
    return {
      id: 'manhattan',
      label: '曼哈顿距离',
      fn: manhattan,
      corrected: false,
    };
  }

  function computePathCost(grid, path) {
    if (!path || path.length <= 1) return 0;
    const cols = grid.cols;
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1];
      const curr = path[i];
      const dc = Math.abs((prev % cols) - (curr % cols));
      const dr = Math.abs(((prev / cols) | 0) - ((curr / cols) | 0));
      const stepBase = dc === 1 && dr === 1 ? SQRT2 : 1;
      total += stepBase * grid.getCellWeight(curr);
    }
    return total;
  }

  MazeLab.DEFAULT_COLS = DEFAULT_COLS;
  MazeLab.DEFAULT_ROWS = DEFAULT_ROWS;
  MazeLab.CELL_EMPTY = CELL_EMPTY;
  MazeLab.CELL_WALL = CELL_WALL;
  MazeLab.CELL_MUD = CELL_MUD;
  MazeLab.MUD_COST = MUD_COST;
  MazeLab.SQRT2 = SQRT2;
  MazeLab.EPS = EPS;
  MazeLab.MinHeap = MinHeap;
  MazeLab.GridModel = GridModel;
  MazeLab.heuristics = {
    manhattan,
    euclidean,
    octile,
    resolveHeuristic,
  };
  MazeLab.computePathCost = computePathCost;
})(typeof window !== 'undefined' ? window : globalThis);
