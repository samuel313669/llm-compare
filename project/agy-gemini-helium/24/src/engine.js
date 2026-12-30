/**
 * Conway's Game of Life - Double-buffered B3/S23 Evolution Engine
 * Pure vanilla JavaScript, zero external dependencies.
 */
(function (root) {
  'use strict';

  const BOUNDARY_WRAP = 'wrap';
  const BOUNDARY_HARD = 'hard';
  const MAX_AGE = 65535;
  const TRAIL_DECAY_DEFAULT = 0.88;
  const TRAIL_CUTOFF = 0.015;

  class LifeEngine {
    /**
     * @param {number} cols
     * @param {number} rows
     * @param {{ boundary?: 'wrap' | 'hard', trailDecay?: number }} [options]
     */
    constructor(cols = 160, rows = 100, options = {}) {
      this.cols = Math.max(1, Math.floor(cols));
      this.rows = Math.max(1, Math.floor(rows));
      this.size = this.cols * this.rows;

      this.boundary =
        options.boundary === BOUNDARY_WRAP ? BOUNDARY_WRAP : BOUNDARY_HARD;
      this.trailDecay =
        typeof options.trailDecay === 'number'
          ? Math.min(0.99, Math.max(0, options.trailDecay))
          : TRAIL_DECAY_DEFAULT;

      // Double buffers for strictly synchronous B3/S23 evolution
      this.curr = new Uint8Array(this.size);
      this.next = new Uint8Array(this.size);

      // Double buffers for cell survival age (0 = dead, 1 = newborn, >=2 = surviving)
      this.age = new Uint16Array(this.size);
      this.nextAge = new Uint16Array(this.size);

      // Soft afterglow trail intensity for recently died cells (0.0 .. 1.0)
      this.trail = new Float32Array(this.size);

      this.generation = 0;
      this.population = 0;
      this.lastBirths = 0;
      this.lastDeaths = 0;
    }

    _index(x, y) {
      return y * this.cols + x;
    }

    /**
     * Resolve coordinate according to current boundary mode.
     * Returns -1 when outside bounds in hard mode.
     */
    resolveCoord(x, y) {
      if (this.boundary === BOUNDARY_WRAP) {
        const wx = ((x % this.cols) + this.cols) % this.cols;
        const wy = ((y % this.rows) + this.rows) % this.rows;
        return wy * this.cols + wx;
      }
      if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) {
        return -1;
      }
      return y * this.cols + x;
    }

    setBoundary(mode) {
      if (mode !== BOUNDARY_WRAP && mode !== BOUNDARY_HARD) {
        throw new Error('Invalid boundary mode: ' + mode);
      }
      this.boundary = mode;
    }

    getBoundary() {
      return this.boundary;
    }

    setTrailDecay(decay) {
      this.trailDecay = Math.min(0.99, Math.max(0, decay));
    }

    getCell(x, y) {
      const idx = this.resolveCoord(x, y);
      return idx === -1 ? 0 : this.curr[idx];
    }

    getCellRaw(x, y) {
      if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return 0;
      return this.curr[y * this.cols + x];
    }

    getAge(x, y) {
      if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return 0;
      return this.age[y * this.cols + x];
    }

    getTrail(x, y) {
      if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return 0;
      return this.trail[y * this.cols + x];
    }

    /**
     * Set a cell state directly (e.g. drawing/erasing).
     * Returns true if the cell state actually changed.
     */
    setCell(x, y, alive, options = {}) {
      const idx = this.resolveCoord(x, y);
      if (idx === -1) return false;

      const val = alive ? 1 : 0;
      const prev = this.curr[idx];
      if (prev === val) return false;

      this.curr[idx] = val;
      if (val === 1) {
        this.age[idx] = 1;
        this.trail[idx] = 0;
        this.population += 1;
      } else {
        this.age[idx] = 0;
        this.trail[idx] = options.leaveTrail ? 0.6 : 0;
        this.population -= 1;
      }
      return true;
    }

    toggleCell(x, y) {
      const idx = this.resolveCoord(x, y);
      if (idx === -1) return false;
      return this.setCell(x, y, this.curr[idx] === 0);
    }

    /**
     * Draw or erase along a continuous integer line using Bresenham's algorithm
     * so rapid pointer drags never leave gaps.
     */
    setLine(x0, y0, x1, y1, alive, options = {}) {
      let cx = Math.floor(x0);
      let cy = Math.floor(y0);
      const tx = Math.floor(x1);
      const ty = Math.floor(y1);

      const dx = Math.abs(tx - cx);
      const dy = Math.abs(ty - cy);
      const sx = cx < tx ? 1 : -1;
      const sy = cy < ty ? 1 : -1;
      let err = dx - dy;
      let changed = 0;

      while (true) {
        if (this.setCell(cx, cy, alive, options)) {
          changed += 1;
        }
        if (cx === tx && cy === ty) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          cx += sx;
        }
        if (e2 < dx) {
          err += dx;
          cy += sy;
        }
      }
      return changed;
    }

    clear() {
      this.curr.fill(0);
      this.next.fill(0);
      this.age.fill(0);
      this.nextAge.fill(0);
      this.trail.fill(0);
      this.generation = 0;
      this.population = 0;
      this.lastBirths = 0;
      this.lastDeaths = 0;
    }

    /**
     * Randomize the grid with a given live density (0..1).
     * Optional deterministic seed using Mulberry32 PRNG for reproducible tests.
     */
    randomize(density = 0.24, seed = null) {
      this.clear();
      const clamped = Math.min(1, Math.max(0, density));
      let rng = Math.random;
      if (typeof seed === 'number' && Number.isFinite(seed)) {
        let s = seed >>> 0;
        rng = function () {
          s = (s + 0x6d2b79f5) >>> 0;
          let t = Math.imul(s ^ (s >>> 15), 1 | s);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      let pop = 0;
      for (let i = 0; i < this.size; i++) {
        if (rng() < clamped) {
          this.curr[i] = 1;
          this.age[i] = 1;
          pop += 1;
        }
      }
      this.population = pop;
      this.generation = 0;
    }

    /**
     * Stamp an array of [dx, dy] offsets at (originX, originY).
     * If overwriteArea is specified as { width, height }, clears that rectangle first.
     */
    stampCells(cells, originX, originY, options = {}) {
      const ox = Math.floor(originX);
      const oy = Math.floor(originY);

      if (options.clearRect) {
        const w = options.clearRect.width | 0;
        const h = options.clearRect.height | 0;
        for (let dy = 0; dy < h; dy++) {
          for (let dx = 0; dx < w; dx++) {
            this.setCell(ox + dx, oy + dy, 0, { leaveTrail: false });
          }
        }
      }

      let placed = 0;
      for (let i = 0; i < cells.length; i++) {
        const cx = ox + cells[i][0];
        const cy = oy + cells[i][1];
        const idx = this.resolveCoord(cx, cy);
        if (idx === -1) continue;
        if (this.curr[idx] === 0) {
          this.curr[idx] = 1;
          this.age[idx] = 1;
          this.trail[idx] = 0;
          this.population += 1;
        } else if (options.resetAge) {
          this.age[idx] = 1;
          this.trail[idx] = 0;
        }
        placed += 1;
      }
      return placed;
    }

    /**
     * Load live cells strictly from an array of [x, y] coordinates after clearing.
     */
    loadPattern(cells, originX = 0, originY = 0) {
      this.clear();
      return this.stampCells(cells, originX, originY);
    }

    /**
     * Export current live cells as sorted [x, y] pairs (useful for verification).
     */
    getLiveCells() {
      const result = [];
      for (let y = 0; y < this.rows; y++) {
        const rowOffset = y * this.cols;
        for (let x = 0; x < this.cols; x++) {
          if (this.curr[rowOffset + x] === 1) {
            result.push([x, y]);
          }
        }
      }
      return result;
    }

    /**
     * Advance exactly one generation under classic B3/S23 rules using double buffering.
     */
    step() {
      const cols = this.cols;
      const rows = this.rows;
      const curr = this.curr;
      const next = this.next;
      const age = this.age;
      const nextAge = this.nextAge;
      const trail = this.trail;
      const decay = this.trailDecay;
      const wrap = this.boundary === BOUNDARY_WRAP;

      let pop = 0;
      let births = 0;
      let deaths = 0;

      if (wrap) {
        for (let y = 0; y < rows; y++) {
          const yUp = (y === 0 ? rows - 1 : y - 1) * cols;
          const yMid = y * cols;
          const yDn = (y === rows - 1 ? 0 : y + 1) * cols;

          for (let x = 0; x < cols; x++) {
            const xL = x === 0 ? cols - 1 : x - 1;
            const xR = x === cols - 1 ? 0 : x + 1;

            const neighbors =
              curr[yUp + xL] + curr[yUp + x] + curr[yUp + xR] +
              curr[yMid + xL] + curr[yMid + xR] +
              curr[yDn + xL] + curr[yDn + x] + curr[yDn + xR];

            const idx = yMid + x;
            const alive = curr[idx];

            if (alive === 1) {
              if (neighbors === 2 || neighbors === 3) {
                next[idx] = 1;
                const prevAge = age[idx];
                nextAge[idx] = prevAge < MAX_AGE ? prevAge + 1 : MAX_AGE;
                trail[idx] = 0;
                pop += 1;
              } else {
                next[idx] = 0;
                nextAge[idx] = 0;
                trail[idx] = 1.0;
                deaths += 1;
              }
            } else {
              if (neighbors === 3) {
                next[idx] = 1;
                nextAge[idx] = 1;
                trail[idx] = 0;
                pop += 1;
                births += 1;
              } else {
                next[idx] = 0;
                nextAge[idx] = 0;
                const t = trail[idx] * decay;
                trail[idx] = t >= TRAIL_CUTOFF ? t : 0;
              }
            }
          }
        }
      } else {
        for (let y = 0; y < rows; y++) {
          const hasUp = y > 0;
          const hasDn = y < rows - 1;
          const yUp = (y - 1) * cols;
          const yMid = y * cols;
          const yDn = (y + 1) * cols;

          for (let x = 0; x < cols; x++) {
            const hasL = x > 0;
            const hasR = x < cols - 1;

            let neighbors = 0;
            if (hasUp) {
              if (hasL) neighbors += curr[yUp + x - 1];
              neighbors += curr[yUp + x];
              if (hasR) neighbors += curr[yUp + x + 1];
            }
            if (hasL) neighbors += curr[yMid + x - 1];
            if (hasR) neighbors += curr[yMid + x + 1];
            if (hasDn) {
              if (hasL) neighbors += curr[yDn + x - 1];
              neighbors += curr[yDn + x];
              if (hasR) neighbors += curr[yDn + x + 1];
            }

            const idx = yMid + x;
            const alive = curr[idx];

            if (alive === 1) {
              if (neighbors === 2 || neighbors === 3) {
                next[idx] = 1;
                const prevAge = age[idx];
                nextAge[idx] = prevAge < MAX_AGE ? prevAge + 1 : MAX_AGE;
                trail[idx] = 0;
                pop += 1;
              } else {
                next[idx] = 0;
                nextAge[idx] = 0;
                trail[idx] = 1.0;
                deaths += 1;
              }
            } else {
              if (neighbors === 3) {
                next[idx] = 1;
                nextAge[idx] = 1;
                trail[idx] = 0;
                pop += 1;
                births += 1;
              } else {
                next[idx] = 0;
                nextAge[idx] = 0;
                const t = trail[idx] * decay;
                trail[idx] = t >= TRAIL_CUTOFF ? t : 0;
              }
            }
          }
        }
      }

      // Swap double buffers (zero per-frame allocation)
      this.curr = next;
      this.next = curr;
      this.age = nextAge;
      this.nextAge = age;

      this.generation += 1;
      this.population = pop;
      this.lastBirths = births;
      this.lastDeaths = deaths;
      return pop;
    }

    getStats() {
      return {
        generation: this.generation,
        population: this.population,
        births: this.lastBirths,
        deaths: this.lastDeaths,
        cols: this.cols,
        rows: this.rows,
        boundary: this.boundary,
      };
    }

    resize(newCols, newRows, options = {}) {
      const targetCols = Math.max(1, Math.floor(newCols));
      const targetRows = Math.max(1, Math.floor(newRows));
      if (targetCols === this.cols && targetRows === this.rows) return;

      const preserve = options.preserve !== false;
      const oldCols = this.cols;
      const oldRows = this.rows;
      const oldCurr = this.curr;
      const oldAge = this.age;
      const oldTrail = this.trail;

      this.cols = targetCols;
      this.rows = targetRows;
      this.size = targetCols * targetRows;
      this.curr = new Uint8Array(this.size);
      this.next = new Uint8Array(this.size);
      this.age = new Uint16Array(this.size);
      this.nextAge = new Uint16Array(this.size);
      this.trail = new Float32Array(this.size);

      let pop = 0;
      if (preserve) {
        const offX = options.center
          ? Math.floor((targetCols - oldCols) / 2)
          : 0;
        const offY = options.center
          ? Math.floor((targetRows - oldRows) / 2)
          : 0;
        for (let y = 0; y < oldRows; y++) {
          const ny = y + offY;
          if (ny < 0 || ny >= targetRows) continue;
          for (let x = 0; x < oldCols; x++) {
            const nx = x + offX;
            if (nx < 0 || nx >= targetCols) continue;
            const oIdx = y * oldCols + x;
            const nIdx = ny * targetCols + nx;
            const alive = oldCurr[oIdx];
            this.curr[nIdx] = alive;
            this.age[nIdx] = oldAge[oIdx];
            this.trail[nIdx] = oldTrail[oIdx];
            if (alive === 1) pop += 1;
          }
        }
      }
      this.population = pop;
    }
  }

  root.LifeEngine = LifeEngine;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LifeEngine, BOUNDARY_WRAP, BOUNDARY_HARD };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
