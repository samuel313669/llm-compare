/**
 * Core Physics Engine & Zero-GC Spatial Grid for Particle Life.
 * Pure vanilla JS, zero external dependencies.
 *
 * Coordinate space: logical CSS pixels [0, width) x [0, height).
 * Boundary modes: 'wrap' (toroidal wrap-around) | 'wall' (elastic walls).
 */
(function (global) {
  'use strict';

  const MAX_SPECIES = 6;
  const MIN_SPECIES = 5;
  const MAX_PARTICLES_CAPACITY = 4096;

  /**
   * Classic Particle Life piecewise radial interaction force factor f(u, a).
   * Returns normalized signed force along unit vector from A to B:
   *   negative => repulsion (push A away from B)
   *   positive => attraction (pull A toward B)
   *
   * @param {number} u     Normalized distance d / rMax in [0, 1)
   * @param {number} beta  Core radius ratio rMin / rMax in (0, 1)
   * @param {number} attr  matrix[colorA][colorB] in [-1, 1]
   * @param {number} coreStrength Multiplier on core repulsion (default 1.0)
   * @returns {number}
   */
  function computePiecewiseForce(u, beta, attr, coreStrength) {
    if (u <= 0 || u >= 1) {
      return 0;
    }
    if (u < beta) {
      // Strong short-range repulsion: hits -coreStrength at u -> 0, 0 at u = beta.
      return (u / beta - 1) * coreStrength;
    }
    // Symmetric triangular force peak in [beta, 1], peaking at attr at u = (1 + beta) / 2.
    const denom = 1 - beta;
    if (denom <= 0) {
      return 0;
    }
    return attr * (1 - Math.abs(2 * u - 1 - beta) / denom);
  }

  /**
   * Uniform spatial grid using flat Int32Array linked lists (zero per-frame GC).
   * Guarantees cellWidth >= rMax and cellHeight >= rMax whenever width, height >= rMax,
   * so inspecting the 3x3 cell neighborhood captures every particle within rMax.
   */
  class SpatialGrid {
    constructor(capacity) {
      this.capacity = capacity || MAX_PARTICLES_CAPACITY;
      this.cols = 1;
      this.rows = 1;
      this.cellCount = 1;
      this.cellWidth = 100;
      this.cellHeight = 100;
      this.invCellWidth = 0.01;
      this.invCellHeight = 0.01;
      this.head = new Int32Array(1);
      this.head[0] = -1;
      this.next = new Int32Array(this.capacity);
      this.next.fill(-1);
    }

    ensureParticleCapacity(count) {
      if (count > this.capacity) {
        let nextCap = this.capacity;
        while (nextCap < count) {
          nextCap *= 2;
        }
        this.capacity = nextCap;
        this.next = new Int32Array(this.capacity);
        this.next.fill(-1);
      }
    }

    configure(width, height, rMax) {
      const safeW = Math.max(1, width);
      const safeH = Math.max(1, height);
      const safeR = Math.max(1, rMax);

      // Floor ensures cellWidth = safeW / cols >= safeR (when safeW >= safeR).
      const cols = Math.max(1, Math.floor(safeW / safeR));
      const rows = Math.max(1, Math.floor(safeH / safeR));
      const total = cols * rows;

      this.cols = cols;
      this.rows = rows;
      this.cellWidth = safeW / cols;
      this.cellHeight = safeH / rows;
      this.invCellWidth = cols / safeW;
      this.invCellHeight = rows / safeH;

      if (total > this.head.length) {
        this.head = new Int32Array(total);
      }
      this.cellCount = total;
    }

    clear() {
      this.head.fill(-1, 0, this.cellCount);
    }

    build(px, py, count, width, height, rMax) {
      this.ensureParticleCapacity(count);
      this.configure(width, height, rMax);
      this.clear();

      const cols = this.cols;
      const rows = this.rows;
      const invCW = this.invCellWidth;
      const invCH = this.invCellHeight;
      const head = this.head;
      const next = this.next;

      for (let i = 0; i < count; i++) {
        let cx = (px[i] * invCW) | 0;
        let cy = (py[i] * invCH) | 0;
        if (cx < 0) cx = 0;
        else if (cx >= cols) cx = cols - 1;
        if (cy < 0) cy = 0;
        else if (cy >= rows) cy = rows - 1;

        const cellIdx = cy * cols + cx;
        next[i] = head[cellIdx];
        head[cellIdx] = i;
      }
    }
  }

  /**
   * Create a zero-filled KxK interaction matrix stored as an array of Float32Array rows.
   */
  function createEmptyMatrix(size) {
    const s = size || MAX_SPECIES;
    const mat = new Array(s);
    for (let i = 0; i < s; i++) {
      mat[i] = new Float32Array(s);
    }
    return mat;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /**
   * SoA Particle Life Simulation.
   */
  class ParticleSimulation {
    constructor(options) {
      const opts = options || {};
      this.width = Math.max(10, opts.width || 1280);
      this.height = Math.max(10, opts.height || 720);
      this.speciesCount = clamp(opts.speciesCount != null ? opts.speciesCount : 6, MIN_SPECIES, MAX_SPECIES);
      this.particleCount = clamp(opts.particleCount != null ? opts.particleCount : 1400, 1, 8000);
      this.rMax = clamp(opts.rMax != null ? opts.rMax : 100, 20, 300);
      this.beta = clamp(opts.beta != null ? opts.beta : 0.28, 0.08, 0.65);
      this.friction = clamp(opts.friction != null ? opts.friction : 0.15, 0.0, 0.85);
      this.timeScale = clamp(opts.timeScale != null ? opts.timeScale : 1.0, 0.05, 4.0);
      this.boundaryMode = opts.boundaryMode === 'wall' ? 'wall' : 'wrap';
      this.forceStrength = opts.forceStrength != null ? opts.forceStrength : 5.2;
      this.coreStrength = opts.coreStrength != null ? opts.coreStrength : 2.2;
      this.wallRestitution = opts.wallRestitution != null ? opts.wallRestitution : 0.82;
      this.maxSpeed = opts.maxSpeed != null ? opts.maxSpeed : 950;
      this.useSpatialGrid = opts.useSpatialGrid !== false;

      // Always store a full 6x6 matrix so toggling 5 <-> 6 preserves existing weights.
      this.matrix = createEmptyMatrix(MAX_SPECIES);
      // Flat matrix mirror (6x6) for cache-friendly hot-loop lookups.
      this._flatMatrix = new Float32Array(MAX_SPECIES * MAX_SPECIES);
      if (opts.matrix) {
        this.setMatrix(opts.matrix);
      } else {
        this._syncFlatMatrix();
      }

      // Optional seeded PRNG for deterministic tests.
      this._rngState = opts.seed != null ? (opts.seed >>> 0) || 1 : null;

      // SoA particle buffers.
      this.capacity = Math.max(MAX_PARTICLES_CAPACITY, this.particleCount);
      this.px = new Float32Array(this.capacity);
      this.py = new Float32Array(this.capacity);
      this.vx = new Float32Array(this.capacity);
      this.vy = new Float32Array(this.capacity);
      this.color = new Uint8Array(this.capacity);

      this.grid = new SpatialGrid(this.capacity);

      // Active pointer force descriptor (set by app controller).
      this.pointer = {
        active: false,
        mode: 'attract', // 'attract' (vortex) | 'repel' (shockwave)
        x: 0,
        y: 0,
        radius: 170,
        strength: 1.0,
        swirl: 0.65,
      };

      // Reused step stats to avoid allocation.
      this.lastStepMs = 0;
      this.neighborChecks = 0;

      if (opts.autoInit !== false) {
        this.respawn();
      }
    }

    _random() {
      if (this._rngState === null) {
        return Math.random();
      }
      // Mulberry32 deterministic PRNG.
      let t = (this._rngState += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    _syncFlatMatrix() {
      const flat = this._flatMatrix;
      for (let i = 0; i < MAX_SPECIES; i++) {
        const row = this.matrix[i];
        const base = i * MAX_SPECIES;
        for (let j = 0; j < MAX_SPECIES; j++) {
          flat[base + j] = row[j];
        }
      }
    }

    _ensureCapacity(count) {
      if (count <= this.capacity) {
        return;
      }
      let nextCap = this.capacity;
      while (nextCap < count) {
        nextCap *= 2;
      }
      const oldCap = this.capacity;
      const newPx = new Float32Array(nextCap);
      const newPy = new Float32Array(nextCap);
      const newVx = new Float32Array(nextCap);
      const newVy = new Float32Array(nextCap);
      const newColor = new Uint8Array(nextCap);
      newPx.set(this.px.subarray(0, oldCap));
      newPy.set(this.py.subarray(0, oldCap));
      newVx.set(this.vx.subarray(0, oldCap));
      newVy.set(this.vy.subarray(0, oldCap));
      newColor.set(this.color.subarray(0, oldCap));
      this.px = newPx;
      this.py = newPy;
      this.vx = newVx;
      this.vy = newVy;
      this.color = newColor;
      this.capacity = nextCap;
      this.grid.ensureParticleCapacity(nextCap);
    }

    setMatrix(inputMatrix) {
      const rows = Math.min(MAX_SPECIES, inputMatrix.length);
      for (let i = 0; i < rows; i++) {
        const srcRow = inputMatrix[i];
        if (!srcRow) continue;
        const cols = Math.min(MAX_SPECIES, srcRow.length);
        for (let j = 0; j < cols; j++) {
          const val = Number(srcRow[j]);
          this.matrix[i][j] = Number.isFinite(val) ? clamp(val, -1, 1) : 0;
        }
      }
      this._syncFlatMatrix();
    }

    setMatrixValue(row, col, value) {
      if (row < 0 || row >= MAX_SPECIES || col < 0 || col >= MAX_SPECIES) {
        return;
      }
      const val = Number(value);
      const clamped = Number.isFinite(val) ? clamp(val, -1, 1) : 0;
      this.matrix[row][col] = clamped;
      this._flatMatrix[row * MAX_SPECIES + col] = clamped;
    }

    getMatrixValue(row, col) {
      if (row < 0 || row >= MAX_SPECIES || col < 0 || col >= MAX_SPECIES) {
        return 0;
      }
      return this.matrix[row][col];
    }

    getMatrixSnapshot() {
      const k = this.speciesCount;
      const out = new Array(k);
      for (let i = 0; i < k; i++) {
        out[i] = Array.from(this.matrix[i].subarray(0, k));
      }
      return out;
    }

    setSpeciesCount(count) {
      const next = clamp(Math.round(count), MIN_SPECIES, MAX_SPECIES);
      if (next === this.speciesCount) {
        return;
      }
      this.speciesCount = next;
      // Reassign only out-of-range particles or balance colors evenly.
      const n = this.particleCount;
      for (let i = 0; i < n; i++) {
        if (this.color[i] >= next) {
          this.color[i] = Math.floor(this._random() * next);
        }
      }
      // If expanding from 5 -> 6, convert ~1/6 of particles to the newly enabled species.
      if (next === MAX_SPECIES) {
        for (let i = 0; i < n; i++) {
          if (i % MAX_SPECIES === MAX_SPECIES - 1) {
            this.color[i] = MAX_SPECIES - 1;
          }
        }
      }
    }

    setParticleCount(count) {
      const next = clamp(Math.round(count), 1, 8000);
      this._ensureCapacity(next);
      const old = this.particleCount;
      if (next > old) {
        const w = this.width;
        const h = this.height;
        const k = this.speciesCount;
        for (let i = old; i < next; i++) {
          this.px[i] = this._random() * w;
          this.py[i] = this._random() * h;
          this.vx[i] = 0;
          this.vy[i] = 0;
          this.color[i] = i % k;
        }
      }
      this.particleCount = next;
    }

    setBoundaryMode(mode) {
      this.boundaryMode = mode === 'wall' ? 'wall' : 'wrap';
    }

    setRadius(rMax) {
      this.rMax = clamp(rMax, 20, 300);
    }

    setFriction(friction) {
      this.friction = clamp(friction, 0.0, 0.85);
    }

    setTimeScale(timeScale) {
      this.timeScale = clamp(timeScale, 0.05, 4.0);
    }

    setPointer(active, mode, x, y, radius, strength, swirl) {
      this.pointer.active = Boolean(active);
      if (mode) this.pointer.mode = mode === 'repel' ? 'repel' : 'attract';
      if (x != null) this.pointer.x = x;
      if (y != null) this.pointer.y = y;
      if (radius != null) this.pointer.radius = radius;
      if (strength != null) this.pointer.strength = strength;
      if (swirl != null) this.pointer.swirl = swirl;
    }

    /**
     * Resize simulation bounds while smoothly preserving relative particle positions.
     */
    resize(newWidth, newHeight) {
      const w = Math.max(10, newWidth);
      const h = Math.max(10, newHeight);
      const scaleX = w / this.width;
      const scaleY = h / this.height;
      const n = this.particleCount;
      for (let i = 0; i < n; i++) {
        this.px[i] = clamp(this.px[i] * scaleX, 0, w - 0.001);
        this.py[i] = clamp(this.py[i] * scaleY, 0, h - 0.001);
      }
      this.width = w;
      this.height = h;
    }

    /**
     * Respawn particles in balanced species distribution.
     * Supports 'uniform' (default), 'disk' (great for Galaxy/Cells), or 'ring'.
     */
    respawn(pattern) {
      const n = this.particleCount;
      const k = this.speciesCount;
      const w = this.width;
      const h = this.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const mode = pattern || 'uniform';

      for (let i = 0; i < n; i++) {
        const c = i % k;
        this.color[i] = c;

        if (mode === 'disk') {
          const angle = this._random() * Math.PI * 2;
          const r = Math.sqrt(this._random()) * Math.min(w, h) * 0.36;
          this.px[i] = clamp(cx + Math.cos(angle) * r, 0, w - 0.001);
          this.py[i] = clamp(cy + Math.sin(angle) * r, 0, h - 0.001);
          // Subtle tangential initial spin so galaxy formations start swirling cleanly.
          const spin = 28 * (r / Math.max(1, Math.min(w, h) * 0.36));
          this.vx[i] = -Math.sin(angle) * spin;
          this.vy[i] = Math.cos(angle) * spin;
        } else if (mode === 'clusters') {
          const sectorAngle = (c / k) * Math.PI * 2;
          const dist = Math.min(w, h) * 0.15;
          const ox = cx + Math.cos(sectorAngle) * dist;
          const oy = cy + Math.sin(sectorAngle) * dist;
          const spread = Math.min(w, h) * 0.13;
          const a = this._random() * Math.PI * 2;
          const r = Math.sqrt(this._random()) * spread;
          let x = ox + Math.cos(a) * r;
          let y = oy + Math.sin(a) * r;
          if (this.boundaryMode === 'wrap') {
            x = ((x % w) + w) % w;
            y = ((y % h) + h) % h;
          } else {
            x = clamp(x, 0, w - 0.001);
            y = clamp(y, 0, h - 0.001);
          }
          this.px[i] = x;
          this.py[i] = y;
          this.vx[i] = 0;
          this.vy[i] = 0;
        } else {
          this.px[i] = this._random() * w;
          this.py[i] = this._random() * h;
          this.vx[i] = 0;
          this.vy[i] = 0;
        }
      }
    }

    /**
     * Trigger an immediate radial repulsive impulse (e.g. initial shockwave click).
     */
    applyImpulse(x, y, radius, strength) {
      const n = this.particleCount;
      const w = this.width;
      const h = this.height;
      const halfW = w * 0.5;
      const halfH = h * 0.5;
      const isWrap = this.boundaryMode === 'wrap';
      const r = radius || 220;
      const rSq = r * r;
      const invR = 1 / r;
      const str = strength != null ? strength : 420;
      const px = this.px;
      const py = this.py;
      const vx = this.vx;
      const vy = this.vy;

      for (let i = 0; i < n; i++) {
        let dx = px[i] - x;
        let dy = py[i] - y;
        if (isWrap) {
          if (dx > halfW) dx -= w;
          else if (dx < -halfW) dx += w;
          if (dy > halfH) dy -= h;
          else if (dy < -halfH) dy += h;
        }
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;
        const d = Math.sqrt(dSq);
        let nx, ny;
        if (d > 1e-4) {
          nx = dx / d;
          ny = dy / d;
        } else {
          const angle = i * 2.399963229728653;
          nx = Math.cos(angle);
          ny = Math.sin(angle);
        }
        const falloff = 1 - d * invR;
        const boost = str * falloff * falloff;
        vx[i] += nx * boost;
        vy[i] += ny * boost;
      }
    }

    /**
     * Advance physics by dt seconds (clamped internally for stability).
     * Scaled by this.timeScale.
     */
    step(rawDt) {
      const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dtBase = clamp(Number.isFinite(rawDt) ? rawDt : 1 / 60, 0.0005, 0.05);
      const dt = dtBase * this.timeScale;

      const n = this.particleCount;
      const w = this.width;
      const h = this.height;
      const halfW = w * 0.5;
      const halfH = h * 0.5;
      const isWrap = this.boundaryMode === 'wrap';
      const rMax = this.rMax;
      const rMaxSq = rMax * rMax;
      const invRMax = 1 / rMax;
      const beta = this.beta;
      const invBeta = 1 / beta;
      const invOneMinusBeta = 1 / (1 - beta);
      const midPoint = 1 + beta; // compared against 2 * u
      const coreStrength = this.coreStrength;
      const forceScale = this.forceStrength * rMax;
      const maxSpeed = this.maxSpeed;
      const maxSpeedSq = maxSpeed * maxSpeed;

      // Frame-rate independent exponential velocity damping.
      // friction=0 -> factor=1 (no drag), higher friction -> stronger damping.
      const damping = Math.pow(Math.max(0.001, 1 - this.friction), dt * 60);

      const px = this.px;
      const py = this.py;
      const vx = this.vx;
      const vy = this.vy;
      const color = this.color;
      const flatMatrix = this._flatMatrix;

      const ptr = this.pointer;
      const ptrActive = ptr.active;
      const ptrRepel = ptr.mode === 'repel';
      const ptrX = ptr.x;
      const ptrY = ptr.y;
      const ptrR = Math.max(10, ptr.radius);
      const ptrRSq = ptrR * ptrR;
      const invPtrR = 1 / ptrR;
      const ptrAccel = (ptrRepel ? 2600 : 1900) * ptr.strength;
      const ptrSwirl = ptr.swirl;

      let checks = 0;

      if (this.useSpatialGrid) {
        const grid = this.grid;
        grid.build(px, py, n, w, h, rMax);

        const cols = grid.cols;
        const rows = grid.rows;
        const invCW = grid.invCellWidth;
        const invCH = grid.invCellHeight;
        const head = grid.head;
        const next = grid.next;

        // Avoid revisiting the same cell when grid has fewer than 3 cols or rows.
        const oxStart = cols === 1 ? 0 : -1;
        const oxEnd = cols <= 2 ? (cols === 1 ? 0 : 1) : 1;
        const oyStart = rows === 1 ? 0 : -1;
        const oyEnd = rows <= 2 ? (rows === 1 ? 0 : 1) : 1;

        for (let i = 0; i < n; i++) {
          const xi = px[i];
          const yi = py[i];
          const rowBase = color[i] * MAX_SPECIES;

          let cx = (xi * invCW) | 0;
          let cy = (yi * invCH) | 0;
          if (cx < 0) cx = 0;
          else if (cx >= cols) cx = cols - 1;
          if (cy < 0) cy = 0;
          else if (cy >= rows) cy = rows - 1;

          let fx = 0;
          let fy = 0;

          for (let oy = oyStart; oy <= oyEnd; oy++) {
            let ny = cy + oy;
            if (isWrap) {
              if (ny < 0) ny += rows;
              else if (ny >= rows) ny -= rows;
              // Guard against cols/rows === 2 wrapping duplicate check
              if (rows === 2 && oy === -1) continue;
            } else {
              if (ny < 0 || ny >= rows) continue;
            }
            const rowOffset = ny * cols;

            for (let ox = oxStart; ox <= oxEnd; ox++) {
              let nx = cx + ox;
              if (isWrap) {
                if (nx < 0) nx += cols;
                else if (nx >= cols) nx -= cols;
                if (cols === 2 && ox === -1) continue;
              } else {
                if (nx < 0 || nx >= cols) continue;
              }

              let j = head[rowOffset + nx];
              while (j !== -1) {
                if (j !== i) {
                  checks++;
                  let dx = px[j] - xi;
                  let dy = py[j] - yi;
                  if (isWrap) {
                    if (dx > halfW) dx -= w;
                    else if (dx < -halfW) dx += w;
                    if (dy > halfH) dy -= h;
                    else if (dy < -halfH) dy += h;
                  }
                  const dSq = dx * dx + dy * dy;
                  if (dSq > 0 && dSq < rMaxSq) {
                    const d = Math.sqrt(dSq);
                    const u = d * invRMax;
                    let f;
                    if (u < beta) {
                      f = (u * invBeta - 1) * coreStrength;
                    } else {
                      const attr = flatMatrix[rowBase + color[j]];
                      const t = 2 * u - midPoint;
                      f = attr * (1 - (t < 0 ? -t : t) * invOneMinusBeta);
                    }
                    const mag = f / d;
                    fx += dx * mag;
                    fy += dy * mag;
                  } else if (dSq === 0) {
                    // Deterministic tiny symmetry breaker when two particles occupy exact same point.
                    const angle = ((i * 73856093) ^ (j * 19349663)) * 0.0001;
                    fx += Math.cos(angle) * coreStrength * 0.5;
                    fy += Math.sin(angle) * coreStrength * 0.5;
                  }
                }
                j = next[j];
              }
            }
          }

          let nvx = vx[i] * damping + fx * forceScale * dt;
          let nvy = vy[i] * damping + fy * forceScale * dt;

          // Pointer vortex (left hold) or repulsive shockwave (right hold).
          if (ptrActive) {
            let pdx = ptrX - xi;
            let pdy = ptrY - yi;
            if (isWrap) {
              if (pdx > halfW) pdx -= w;
              else if (pdx < -halfW) pdx += w;
              if (pdy > halfH) pdy -= h;
              else if (pdy < -halfH) pdy += h;
            }
            const pdSq = pdx * pdx + pdy * pdy;
            if (pdSq > 1e-4 && pdSq < ptrRSq) {
              const pd = Math.sqrt(pdSq);
              const invPd = 1 / pd;
              const rx = pdx * invPd;
              const ry = pdy * invPd;
              const falloff = 1 - pd * invPtrR;
              if (ptrRepel) {
                const push = ptrAccel * (0.35 + falloff * 1.15) * dt;
                nvx -= rx * push;
                nvy -= ry * push;
              } else {
                // Soft inner core keeps vortex swirling instead of collapsing to a dead pixel.
                const coreDamp = pd < 26 ? (pd / 26) * 0.3 : 1;
                const pull = ptrAccel * falloff * coreDamp * dt;
                const tang = ptrAccel * ptrSwirl * (0.45 + 0.55 * falloff) * dt;
                nvx += rx * pull - ry * tang;
                nvy += ry * pull + rx * tang;
              }
            }
          }

          const sSq = nvx * nvx + nvy * nvy;
          if (sSq > maxSpeedSq) {
            const scale = maxSpeed / Math.sqrt(sSq);
            nvx *= scale;
            nvy *= scale;
          }

          vx[i] = nvx;
          vy[i] = nvy;
        }
      } else {
        // Brute-force O(N^2) path used strictly as ground-truth reference in tests.
        for (let i = 0; i < n; i++) {
          const xi = px[i];
          const yi = py[i];
          const rowBase = color[i] * MAX_SPECIES;
          let fx = 0;
          let fy = 0;

          for (let j = 0; j < n; j++) {
            if (j === i) continue;
            checks++;
            let dx = px[j] - xi;
            let dy = py[j] - yi;
            if (isWrap) {
              if (dx > halfW) dx -= w;
              else if (dx < -halfW) dx += w;
              if (dy > halfH) dy -= h;
              else if (dy < -halfH) dy += h;
            }
            const dSq = dx * dx + dy * dy;
            if (dSq > 0 && dSq < rMaxSq) {
              const d = Math.sqrt(dSq);
              const u = d * invRMax;
              const attr = flatMatrix[rowBase + color[j]];
              const f = computePiecewiseForce(u, beta, attr, coreStrength);
              const mag = f / d;
              fx += dx * mag;
              fy += dy * mag;
            } else if (dSq === 0) {
              const angle = ((i * 73856093) ^ (j * 19349663)) * 0.0001;
              fx += Math.cos(angle) * coreStrength * 0.5;
              fy += Math.sin(angle) * coreStrength * 0.5;
            }
          }

          let nvx = vx[i] * damping + fx * forceScale * dt;
          let nvy = vy[i] * damping + fy * forceScale * dt;

          const sSq = nvx * nvx + nvy * nvy;
          if (sSq > maxSpeedSq) {
            const scale = maxSpeed / Math.sqrt(sSq);
            nvx *= scale;
            nvy *= scale;
          }

          vx[i] = nvx;
          vy[i] = nvy;
        }
      }

      // Semi-implicit Euler position integration & boundary enforcement.
      const rest = this.wallRestitution;
      const wallMargin = 1.5;
      const maxX = w - wallMargin;
      const maxY = h - wallMargin;

      if (isWrap) {
        for (let i = 0; i < n; i++) {
          let x = px[i] + vx[i] * dt;
          let y = py[i] + vy[i] * dt;
          if (x < 0) x = ((x % w) + w) % w;
          else if (x >= w) x = x % w;
          if (y < 0) y = ((y % h) + h) % h;
          else if (y >= h) y = y % h;
          // Handle floating-point rounding hitting exactly w/h.
          if (x >= w) x = 0;
          if (y >= h) y = 0;
          px[i] = x;
          py[i] = y;
        }
      } else {
        for (let i = 0; i < n; i++) {
          let x = px[i] + vx[i] * dt;
          let y = py[i] + vy[i] * dt;
          let nvx = vx[i];
          let nvy = vy[i];

          if (x < wallMargin) {
            x = wallMargin + (wallMargin - x) * 0.5;
            if (x > maxX) x = wallMargin;
            nvx = Math.abs(nvx) * rest;
          } else if (x > maxX) {
            x = maxX - (x - maxX) * 0.5;
            if (x < wallMargin) x = maxX;
            nvx = -Math.abs(nvx) * rest;
          }

          if (y < wallMargin) {
            y = wallMargin + (wallMargin - y) * 0.5;
            if (y > maxY) y = wallMargin;
            nvy = Math.abs(nvy) * rest;
          } else if (y > maxY) {
            y = maxY - (y - maxY) * 0.5;
            if (y < wallMargin) y = maxY;
            nvy = -Math.abs(nvy) * rest;
          }

          px[i] = x;
          py[i] = y;
          vx[i] = nvx;
          vy[i] = nvy;
        }
      }

      this.neighborChecks = checks;
      const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.lastStepMs = tEnd - tStart;
    }

    /**
     * Compute basic diagnostic statistics (useful for tests & monitoring).
     */
    getStats() {
      const n = this.particleCount;
      let speedSum = 0;
      let maxV = 0;
      let sumX = 0;
      let sumY = 0;
      let hasNaN = false;
      for (let i = 0; i < n; i++) {
        const x = this.px[i];
        const y = this.py[i];
        const vx = this.vx[i];
        const vy = this.vy[i];
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(vx) || !Number.isFinite(vy)) {
          hasNaN = true;
          continue;
        }
        const s = Math.sqrt(vx * vx + vy * vy);
        speedSum += s;
        if (s > maxV) maxV = s;
        sumX += x;
        sumY += y;
      }
      const meanX = n > 0 ? sumX / n : 0;
      const meanY = n > 0 ? sumY / n : 0;
      let varSum = 0;
      for (let i = 0; i < n; i++) {
        const dx = this.px[i] - meanX;
        const dy = this.py[i] - meanY;
        varSum += dx * dx + dy * dy;
      }
      return {
        particleCount: n,
        speciesCount: this.speciesCount,
        avgSpeed: n > 0 ? speedSum / n : 0,
        maxSpeed: maxV,
        spatialStdDev: n > 0 ? Math.sqrt(varSum / n) : 0,
        hasNaN,
        gridCols: this.grid.cols,
        gridRows: this.grid.rows,
        neighborChecks: this.neighborChecks,
        lastStepMs: this.lastStepMs,
      };
    }
  }

  global.ParticleLifePhysics = {
    MAX_SPECIES,
    MIN_SPECIES,
    computePiecewiseForce,
    createEmptyMatrix,
    SpatialGrid,
    ParticleSimulation,
  };
})(typeof window !== 'undefined' ? window : globalThis);
