(function (global) {
  'use strict';

  /**
   * Zero-allocation uniform Spatial Grid using a flat intrusive linked list.
   *
   * Storage layout:
   * - `heads` (Int32Array of length `cols * rows`): head boid index per cell, or -1 if empty.
   * - `next`  (Int32Array of length >= max boid index + 1): next boid index in the same cell, or -1.
   *
   * Each boid index must be inserted at most once between `clear()` calls.
   */
  class SpatialGrid {
    /**
     * @param {number} width           World width in pixels (sanitized to >= 1)
     * @param {number} height          World height in pixels (sanitized to >= 1)
     * @param {number} [cellSize=64]   Square cell dimension in pixels (sanitized to >= 8)
     * @param {number} [initialCapacity=1024] Initial boid index capacity for `next`
     */
    constructor(width, height, cellSize = 64, initialCapacity = 1024) {
      const cap =
        Number.isFinite(initialCapacity) && initialCapacity >= 1
          ? Math.floor(initialCapacity)
          : 1024;

      this.width = 1;
      this.height = 1;
      this.cellSize = 64;
      this.cols = 1;
      this.rows = 1;

      this.heads = new Int32Array(0);
      this.next = new Int32Array(cap);
      this.next.fill(-1);
      this._count = 0;

      this.resize(width, height, cellSize);
    }

    /**
     * Update grid dimensions and/or cell size.
     * Reallocates `heads` only when `cols * rows` changes. Always resets all cells to empty.
     *
     * @param {number} width
     * @param {number} height
     * @param {number} [cellSize]
     */
    resize(width, height, cellSize) {
      const safeWidth = Number.isFinite(width) ? Math.max(1, width) : this.width;
      const safeHeight = Number.isFinite(height) ? Math.max(1, height) : this.height;
      const rawCellSize = cellSize === undefined ? this.cellSize : cellSize;
      const safeCellSize = Number.isFinite(rawCellSize)
        ? Math.max(8, rawCellSize)
        : this.cellSize;

      const cols = Math.max(1, Math.ceil(safeWidth / safeCellSize));
      const rows = Math.max(1, Math.ceil(safeHeight / safeCellSize));
      const totalCells = cols * rows;

      this.width = safeWidth;
      this.height = safeHeight;
      this.cellSize = safeCellSize;
      this.cols = cols;
      this.rows = rows;

      if (this.heads.length !== totalCells) {
        this.heads = new Int32Array(totalCells);
      }
      this.heads.fill(-1);
      this._count = 0;
    }

    /**
     * Reset all cells for a new frame with zero heap allocations.
     */
    clear() {
      this.heads.fill(-1);
      this._count = 0;
    }

    /**
     * Insert a boid index at world coordinates (x, y).
     * Out-of-bounds and NaN coordinates are clamped safely into [0, cols - 1] x [0, rows - 1].
     * Auto-grows `next` by 2x if `index >= next.length`.
     *
     * @param {number} index Non-negative integer boid index
     * @param {number} x
     * @param {number} y
     */
    insert(index, x, y) {
      if (index < 0 || (index | 0) !== index) {
        return;
      }

      if (index >= this.next.length) {
        let newCapacity = this.next.length > 0 ? this.next.length : 16;
        while (newCapacity <= index) {
          newCapacity *= 2;
        }
        const grown = new Int32Array(newCapacity);
        grown.set(this.next);
        this.next = grown;
      }

      const cellSize = this.cellSize;
      const cols = this.cols;
      const rows = this.rows;

      let cx = Math.floor(x / cellSize);
      if (!(cx > 0)) {
        cx = 0;
      } else if (cx >= cols) {
        cx = cols - 1;
      }

      let cy = Math.floor(y / cellSize);
      if (!(cy > 0)) {
        cy = 0;
      } else if (cy >= rows) {
        cy = rows - 1;
      }

      const cell = cy * cols + cx;
      this.next[index] = this.heads[cell];
      this.heads[cell] = index;
      this._count++;
    }

    /**
     * Query all candidate boid indices whose cells intersect the AABB
     * [x - radius, x + radius] x [y - radius, y + radius].
     *
     * Guarantees a 100% superset of all inserted boids within `radius` (including radius === 0)
     * with zero duplicates and zero per-call heap allocations.
     *
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {Int32Array|Array<number>} outBuffer Destination buffer
     * @returns {number} Number of candidate indices written into `outBuffer`
     */
    query(x, y, radius, outBuffer) {
      if (
        !outBuffer ||
        radius < 0 ||
        Number.isNaN(radius) ||
        Number.isNaN(x) ||
        Number.isNaN(y)
      ) {
        return 0;
      }

      const cellSize = this.cellSize;
      const cols = this.cols;
      const rows = this.rows;

      let minX = Math.floor((x - radius) / cellSize);
      if (!(minX > 0)) {
        minX = 0;
      } else if (minX >= cols) {
        minX = cols - 1;
      }

      let maxX = Math.floor((x + radius) / cellSize);
      if (!(maxX > 0)) {
        maxX = 0;
      } else if (maxX >= cols) {
        maxX = cols - 1;
      }

      let minY = Math.floor((y - radius) / cellSize);
      if (!(minY > 0)) {
        minY = 0;
      } else if (minY >= rows) {
        minY = rows - 1;
      }

      let maxY = Math.floor((y + radius) / cellSize);
      if (!(maxY > 0)) {
        maxY = 0;
      } else if (maxY >= rows) {
        maxY = rows - 1;
      }

      const heads = this.heads;
      const next = this.next;
      let count = 0;

      if (ArrayBuffer.isView(outBuffer)) {
        const maxLen = outBuffer.length;
        if (maxLen <= 0) {
          return 0;
        }
        for (let cy = minY; cy <= maxY; cy++) {
          const rowOffset = cy * cols;
          for (let cx = minX; cx <= maxX; cx++) {
            let idx = heads[rowOffset + cx];
            while (idx !== -1) {
              outBuffer[count++] = idx;
              if (count >= maxLen) {
                return count;
              }
              idx = next[idx];
            }
          }
        }
      } else {
        for (let cy = minY; cy <= maxY; cy++) {
          const rowOffset = cy * cols;
          for (let cx = minX; cx <= maxX; cx++) {
            let idx = heads[rowOffset + cx];
            while (idx !== -1) {
              outBuffer[count++] = idx;
              idx = next[idx];
            }
          }
        }
      }

      return count;
    }

    /**
     * Query boid indices strictly within Euclidean distance `radius` (dx^2 + dy^2 <= radius^2),
     * using parallel coordinate arrays `xs` and `ys`. Zero per-call heap allocations.
     *
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {ArrayLike<number>} xs
     * @param {ArrayLike<number>} ys
     * @param {Int32Array|Array<number>} outBuffer
     * @returns {number} Number of matching indices written into `outBuffer`
     */
    queryExact(x, y, radius, xs, ys, outBuffer) {
      if (
        !outBuffer ||
        !xs ||
        !ys ||
        radius < 0 ||
        Number.isNaN(radius) ||
        Number.isNaN(x) ||
        Number.isNaN(y)
      ) {
        return 0;
      }

      const cellSize = this.cellSize;
      const cols = this.cols;
      const rows = this.rows;

      let minX = Math.floor((x - radius) / cellSize);
      if (!(minX > 0)) {
        minX = 0;
      } else if (minX >= cols) {
        minX = cols - 1;
      }

      let maxX = Math.floor((x + radius) / cellSize);
      if (!(maxX > 0)) {
        maxX = 0;
      } else if (maxX >= cols) {
        maxX = cols - 1;
      }

      let minY = Math.floor((y - radius) / cellSize);
      if (!(minY > 0)) {
        minY = 0;
      } else if (minY >= rows) {
        minY = rows - 1;
      }

      let maxY = Math.floor((y + radius) / cellSize);
      if (!(maxY > 0)) {
        maxY = 0;
      } else if (maxY >= rows) {
        maxY = rows - 1;
      }

      const heads = this.heads;
      const next = this.next;
      const rSq = radius * radius;
      let count = 0;

      if (ArrayBuffer.isView(outBuffer)) {
        const maxLen = outBuffer.length;
        if (maxLen <= 0) {
          return 0;
        }
        for (let cy = minY; cy <= maxY; cy++) {
          const rowOffset = cy * cols;
          for (let cx = minX; cx <= maxX; cx++) {
            let idx = heads[rowOffset + cx];
            while (idx !== -1) {
              const dx = xs[idx] - x;
              const dy = ys[idx] - y;
              if (dx * dx + dy * dy <= rSq) {
                outBuffer[count++] = idx;
                if (count >= maxLen) {
                  return count;
                }
              }
              idx = next[idx];
            }
          }
        }
      } else {
        for (let cy = minY; cy <= maxY; cy++) {
          const rowOffset = cy * cols;
          for (let cx = minX; cx <= maxX; cx++) {
            let idx = heads[rowOffset + cx];
            while (idx !== -1) {
              const dx = xs[idx] - x;
              const dy = ys[idx] - y;
              if (dx * dx + dy * dy <= rSq) {
                outBuffer[count++] = idx;
              }
              idx = next[idx];
            }
          }
        }
      }

      return count;
    }

    /**
     * Collect grid occupancy statistics for testing and diagnostics.
     *
     * @returns {{ cols: number, rows: number, cellSize: number, totalCells: number, occupiedCells: number, maxPerCell: number, insertedCount: number }}
     */
    getStats() {
      const heads = this.heads;
      const next = this.next;
      const totalCells = heads.length;
      let occupiedCells = 0;
      let maxPerCell = 0;

      for (let c = 0; c < totalCells; c++) {
        let idx = heads[c];
        if (idx !== -1) {
          occupiedCells++;
          let cellCount = 0;
          while (idx !== -1) {
            cellCount++;
            idx = next[idx];
          }
          if (cellCount > maxPerCell) {
            maxPerCell = cellCount;
          }
        }
      }

      return {
        cols: this.cols,
        rows: this.rows,
        cellSize: this.cellSize,
        totalCells: totalCells,
        occupiedCells: occupiedCells,
        maxPerCell: maxPerCell,
        insertedCount: this._count
      };
    }
  }

  global.BoidsSim = global.BoidsSim || {};
  global.BoidsSim.SpatialGrid = SpatialGrid;
})(typeof window !== 'undefined' ? window : globalThis);
