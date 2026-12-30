(function (global) {
  'use strict';

  const MAX_BOIDS = 500;
  const MIN_BOIDS = 300;
  const TRAIL_CAPACITY = 44;

  const DEFAULT_PARAMS = Object.freeze({
    boidCount: 420,
    separationWeight: 1.85,
    alignmentWeight: 1.35,
    cohesionWeight: 0.9,
    perceptionRadius: 78,
    fovDeg: 260,
    maxSpeed: 4.2,
    trailLength: 20,
    debugMode: false,
    mode: 'predator',
    paused: false,
  });

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function angleDiff(target, current) {
    let d = target - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * Zero-GC spatial hash grid using flat Int32Array singly-linked lists.
   * When cellSize >= perceptionRadius, scanning the 3x3 cell block around a
   * boid is mathematically guaranteed to visit every neighbor in range.
   */
  class SpatialGrid {
    constructor(maxItems, width, height, cellSize) {
      this.maxItems = maxItems;
      this.next = new Int32Array(maxItems);
      this.next.fill(-1);
      this.head = new Int32Array(1);
      this.head.fill(-1);
      this.width = 1;
      this.height = 1;
      this.cellSize = 64;
      this.cols = 1;
      this.rows = 1;
      this.totalCells = 1;
      this.configure(width, height, cellSize);
    }

    configure(width, height, cellSize) {
      const w = Math.max(1, width | 0);
      const h = Math.max(1, height | 0);
      const cs = Math.max(24, Math.ceil(cellSize));
      const cols = Math.max(1, Math.ceil(w / cs));
      const rows = Math.max(1, Math.ceil(h / cs));
      const total = cols * rows;

      this.width = w;
      this.height = h;
      this.cellSize = cs;
      this.cols = cols;
      this.rows = rows;
      this.totalCells = total;

      if (this.head.length < total) {
        this.head = new Int32Array(total);
      }
    }

    clear() {
      this.head.fill(-1, 0, this.totalCells);
    }

    insert(index, x, y) {
      const cs = this.cellSize;
      let cx = Math.floor(x / cs);
      let cy = Math.floor(y / cs);
      if (cx < 0) cx = 0;
      else if (cx >= this.cols) cx = this.cols - 1;
      if (cy < 0) cy = 0;
      else if (cy >= this.rows) cy = this.rows - 1;

      const cell = cy * this.cols + cx;
      this.next[index] = this.head[cell];
      this.head[cell] = index;
    }

    /**
     * Convenience query helper returning neighbors within radius (for tests/inspection).
     */
    queryRadius(x, y, radius, outIndices) {
      const out = outIndices || [];
      out.length = 0;
      const cs = this.cellSize;
      const span = Math.ceil(radius / cs);
      let cx = Math.floor(x / cs);
      let cy = Math.floor(y / cs);
      if (cx < 0) cx = 0;
      else if (cx >= this.cols) cx = this.cols - 1;
      if (cy < 0) cy = 0;
      else if (cy >= this.rows) cy = this.rows - 1;

      const minX = cx - span < 0 ? 0 : cx - span;
      const maxX = cx + span >= this.cols ? this.cols - 1 : cx + span;
      const minY = cy - span < 0 ? 0 : cy - span;
      const maxY = cy + span >= this.rows ? this.rows - 1 : cy + span;
      const head = this.head;
      const next = this.next;

      for (let ry = minY; ry <= maxY; ry++) {
        const rowOffset = ry * this.cols;
        for (let rx = minX; rx <= maxX; rx++) {
          let j = head[rowOffset + rx];
          while (j !== -1) {
            out.push(j);
            j = next[j];
          }
        }
      }
      return out;
    }
  }

  /**
   * High-performance SoA Boids murmuration simulation engine.
   */
  class BoidSimulation {
    constructor(width, height, initialParams) {
      this.maxBoids = MAX_BOIDS;
      this.trailCapacity = TRAIL_CAPACITY;
      this.width = Math.max(320, width || 1280);
      this.height = Math.max(240, height || 720);
      this.time = 0;

      this.params = Object.assign({}, DEFAULT_PARAMS, initialParams || {});
      this.params.boidCount = clamp(Math.round(this.params.boidCount), MIN_BOIDS, MAX_BOIDS);
      this.count = this.params.boidCount;

      // Per-boid SoA typed buffers (zero GC per frame)
      this.px = new Float32Array(MAX_BOIDS);
      this.py = new Float32Array(MAX_BOIDS);
      this.vx = new Float32Array(MAX_BOIDS);
      this.vy = new Float32Array(MAX_BOIDS);
      this.ax = new Float32Array(MAX_BOIDS);
      this.ay = new Float32Array(MAX_BOIDS);
      this.nextVx = new Float32Array(MAX_BOIDS);
      this.nextVy = new Float32Array(MAX_BOIDS);
      this.nextPx = new Float32Array(MAX_BOIDS);
      this.nextPy = new Float32Array(MAX_BOIDS);

      this.heading = new Float32Array(MAX_BOIDS);
      this.speed = new Float32Array(MAX_BOIDS);
      this.wingPhase = new Float32Array(MAX_BOIDS);
      this.wingRate = new Float32Array(MAX_BOIDS);
      this.depth = new Float32Array(MAX_BOIDS);
      this.fear = new Float32Array(MAX_BOIDS);
      this.bank = new Float32Array(MAX_BOIDS);

      // Ring buffer trails
      this.trailX = new Float32Array(MAX_BOIDS * TRAIL_CAPACITY);
      this.trailY = new Float32Array(MAX_BOIDS * TRAIL_CAPACITY);
      this.trailHead = new Int32Array(MAX_BOIDS);
      this.trailCount = new Int32Array(MAX_BOIDS);

      // Spatial partition grid
      this.grid = new SpatialGrid(
        MAX_BOIDS,
        this.width,
        this.height,
        Math.max(24, this.params.perceptionRadius)
      );

      // Interactive pointer state (serves both predator & attractor)
      this.pointer = {
        x: this.width * 0.5,
        y: this.height * 0.5,
        vx: 0,
        vy: 0,
        active: false,
        pressed: false,
        heading: -0.25,
        wingPhase: 0,
        smoothedX: this.width * 0.5,
        smoothedY: this.height * 0.5,
      };

      this.obstacles = [];
      this._nextObstacleId = 1;

      this.focalIndex = 0;
      this.debugInfo = null;
      this.lastStepMs = 0;
      this.avgNeighbors = 0;
      this._avgSpeed = this.params.maxSpeed * 0.85;

      // Deterministic PRNG state optional support (default Math.random)
      this._rng = Math.random;

      this.resetFlock();
    }

    resize(width, height) {
      const nextW = Math.max(320, width || this.width);
      const nextH = Math.max(240, height || this.height);
      const scaleX = nextW / this.width;
      const scaleY = nextH / this.height;
      this.width = nextW;
      this.height = nextH;

      // Smoothly map existing boids & obstacles inside the new viewport
      for (let i = 0; i < MAX_BOIDS; i++) {
        this.px[i] = clamp(this.px[i] * scaleX, 16, nextW - 16);
        this.py[i] = clamp(this.py[i] * scaleY, 16, nextH - 16);
        const base = i * TRAIL_CAPACITY;
        for (let k = 0; k < this.trailCount[i]; k++) {
          const idx = base + k;
          this.trailX[idx] = clamp(this.trailX[idx] * scaleX, -40, nextW + 40);
          this.trailY[idx] = clamp(this.trailY[idx] * scaleY, -40, nextH + 40);
        }
      }

      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        ob.x = clamp(ob.x * scaleX, ob.r + 12, nextW - ob.r - 12);
        ob.y = clamp(ob.y * scaleY, ob.r + 12, nextH - ob.r - 12);
      }

      this.pointer.x = clamp(this.pointer.x * scaleX, 0, nextW);
      this.pointer.y = clamp(this.pointer.y * scaleY, 0, nextH);
      this.pointer.smoothedX = clamp(this.pointer.smoothedX * scaleX, 0, nextW);
      this.pointer.smoothedY = clamp(this.pointer.smoothedY * scaleY, 0, nextH);

      this.grid.configure(this.width, this.height, Math.max(24, this.params.perceptionRadius));
    }

    setParams(partial) {
      if (!partial || typeof partial !== 'object') {
        return Object.assign({}, this.params);
      }
      const p = this.params;
      if (partial.boidCount !== undefined) {
        const prevCount = this.count;
        const nextCount = clamp(Math.round(partial.boidCount), MIN_BOIDS, MAX_BOIDS);
        p.boidCount = nextCount;
        this.count = nextCount;
        if (nextCount > prevCount) {
          for (let i = prevCount; i < nextCount; i++) {
            this._spawnBoidNearFlock(i);
          }
        }
        if (this.focalIndex >= nextCount) {
          this.pickNextFocalBoid();
        }
      }
      if (partial.separationWeight !== undefined) {
        p.separationWeight = clamp(Number(partial.separationWeight), 0, 4);
      }
      if (partial.alignmentWeight !== undefined) {
        p.alignmentWeight = clamp(Number(partial.alignmentWeight), 0, 4);
      }
      if (partial.cohesionWeight !== undefined) {
        p.cohesionWeight = clamp(Number(partial.cohesionWeight), 0, 4);
      }
      if (partial.perceptionRadius !== undefined) {
        p.perceptionRadius = clamp(Number(partial.perceptionRadius), 35, 150);
        this.grid.configure(this.width, this.height, Math.max(24, p.perceptionRadius));
      }
      if (partial.fovDeg !== undefined) {
        p.fovDeg = clamp(Number(partial.fovDeg), 60, 360);
      }
      if (partial.maxSpeed !== undefined) {
        p.maxSpeed = clamp(Number(partial.maxSpeed), 1.8, 8.0);
      }
      if (partial.trailLength !== undefined) {
        p.trailLength = clamp(Math.round(Number(partial.trailLength)), 0, 40);
      }
      if (partial.debugMode !== undefined) {
        p.debugMode = Boolean(partial.debugMode);
        if (!p.debugMode) {
          this.debugInfo = null;
        } else {
          if (this.focalIndex < 0 || this.focalIndex >= this.count) {
            this.pickNextFocalBoid();
          }
          // Populate snapshot immediately when toggled on while paused
          this._computeStep(0, true);
        }
      }
      if (partial.mode !== undefined) {
        this.setMode(partial.mode);
      }
      if (partial.paused !== undefined) {
        p.paused = Boolean(partial.paused);
      }
      return Object.assign({}, this.params);
    }

    setMode(mode) {
      if (mode === 'predator' || mode === 'attractor' || mode === 'obstacle') {
        this.params.mode = mode;
      }
      return this.params.mode;
    }

    setPointer(x, y, active, pressed = false) {
      const px = clamp(x, 0, this.width);
      const py = clamp(y, 0, this.height);
      const wasActive = this.pointer.active;
      if (wasActive) {
        this.pointer.vx = px - this.pointer.x;
        this.pointer.vy = py - this.pointer.y;
      } else {
        this.pointer.vx = 0;
        this.pointer.vy = 0;
        this.pointer.smoothedX = px;
        this.pointer.smoothedY = py;
      }
      this.pointer.x = px;
      this.pointer.y = py;
      this.pointer.active = Boolean(active);
      this.pointer.pressed = Boolean(pressed);
    }

    clearPointer() {
      this.pointer.active = false;
      this.pointer.pressed = false;
      this.pointer.vx = 0;
      this.pointer.vy = 0;
    }

    addObstacle(x, y, r = 34) {
      const radius = clamp(Number(r) || 34, 18, 72);
      const ob = {
        id: this._nextObstacleId++,
        x: clamp(x, radius + 12, this.width - radius - 12),
        y: clamp(y, radius + 12, this.height - radius - 12),
        r: radius,
      };
      this.obstacles.push(ob);
      return ob;
    }

    removeObstacleAt(x, y, tolerance = 8) {
      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];
        const dx = x - ob.x;
        const dy = y - ob.y;
        const hitR = ob.r + tolerance;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.obstacles.splice(i, 1);
          return true;
        }
      }
      return false;
    }

    clearObstacles() {
      this.obstacles.length = 0;
    }

    _spawnBoid(index, cx, cy, spreadX, spreadY, baseAngle) {
      const r = this._rng;
      // Gaussian-like soft clustering via sum of two uniforms
      const ux = (r() + r() - 1) * spreadX;
      const uy = (r() + r() - 1) * spreadY;
      const x = clamp(cx + ux, 42, this.width - 42);
      const y = clamp(cy + uy, 42, this.height - 42);

      const angle = baseAngle + (r() - 0.5) * 0.65;
      const spd = this.params.maxSpeed * (0.68 + r() * 0.24);
      const vx = Math.cos(angle) * spd;
      const vy = Math.sin(angle) * spd;

      this.px[index] = x;
      this.py[index] = y;
      this.vx[index] = vx;
      this.vy[index] = vy;
      this.ax[index] = 0;
      this.ay[index] = 0;
      this.heading[index] = angle;
      this.speed[index] = spd;
      this.wingPhase[index] = r() * Math.PI * 2;
      this.wingRate[index] = 0.23 + r() * 0.14;
      this.depth[index] = 0.15 + r() * 0.85;
      this.fear[index] = 0;
      this.bank[index] = 0;

      // Seed short initial trail backward along velocity so opening frame looks silky
      const base = index * TRAIL_CAPACITY;
      const initSamples = 12;
      const stepBack = 1.05;
      for (let k = 0; k < initSamples; k++) {
        const age = initSamples - 1 - k;
        this.trailX[base + k] = x - vx * age * stepBack;
        this.trailY[base + k] = y - vy * age * stepBack;
      }
      this.trailHead[index] = initSamples - 1;
      this.trailCount[index] = initSamples;
    }

    _spawnBoidNearFlock(index) {
      const r = this._rng;
      const refIdx = Math.floor(r() * Math.max(1, index));
      const angle = this.heading[refIdx] + (r() - 0.5) * 0.5;
      const cx = this.px[refIdx] + (r() - 0.5) * 90;
      const cy = this.py[refIdx] + (r() - 0.5) * 70;
      this._spawnBoid(index, cx, cy, 36, 28, angle);
    }

    resetFlock() {
      const w = this.width;
      const h = this.height;
      // Dual murmuration ribbons framed cleanly left-of-center in the open dusk sky
      const primaryCount = Math.floor(MAX_BOIDS * 0.62);
      for (let i = 0; i < MAX_BOIDS; i++) {
        if (i < primaryCount) {
          this._spawnBoid(
            i,
            w * 0.33,
            h * 0.43,
            Math.min(200, w * 0.16),
            Math.min(115, h * 0.16),
            -0.28
          );
        } else {
          this._spawnBoid(
            i,
            w * 0.48,
            h * 0.56,
            Math.min(165, w * 0.14),
            Math.min(95, h * 0.13),
            -0.46
          );
        }
      }
      this.count = this.params.boidCount;
      this.pickNextFocalBoid();
      this.grid.configure(this.width, this.height, Math.max(24, this.params.perceptionRadius));
      if (this.params.debugMode) {
        this._computeStep(0, true);
      } else {
        this.debugInfo = null;
      }
    }

    pickNextFocalBoid() {
      const cx = this.width * 0.46;
      const cy = this.height * 0.48;
      // Build candidate pool near center and advance past current focalIndex
      let bestIdx = (this.focalIndex + 1) % Math.max(1, this.count);
      let bestScore = Infinity;
      const start = (this.focalIndex + 1) % Math.max(1, this.count);
      for (let offset = 0; offset < this.count; offset++) {
        const i = (start + offset) % this.count;
        const dx = this.px[i] - cx;
        const dy = this.py[i] - cy;
        const dist = Math.hypot(dx, dy);
        // Prefer visible mid-foreground birds near center that are not identical to current
        const depthBonus = (1 - this.depth[i]) * 55;
        const score = dist + depthBonus + (i === this.focalIndex ? 1000 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      // Also cycle slightly if clicking repeatedly while birds stay near center
      if (bestIdx === this.focalIndex && this.count > 1) {
        bestIdx = (this.focalIndex + 17) % this.count;
      }
      this.focalIndex = bestIdx;
      if (this.params.debugMode) {
        this._computeStep(0, true);
      }
      return this.focalIndex;
    }

    getNeighborsBruteForce(index) {
      const out = [];
      if (index < 0 || index >= this.count) return out;

      const x = this.px[index];
      const y = this.py[index];
      const spd = this.speed[index] > 1e-6 ? this.speed[index] : 1;
      const dirX = this.vx[index] / spd;
      const dirY = this.vy[index] / spd;

      const percR = this.params.perceptionRadius;
      const percRSq = percR * percR;
      const halfFovCos = Math.cos((this.params.fovDeg * 0.5 * Math.PI) / 180);
      const halfFovCosSq = halfFovCos * halfFovCos;
      const fullCircle = this.params.fovDeg >= 359.5;

      for (let j = 0; j < this.count; j++) {
        if (j === index) continue;
        const dx = this.px[j] - x;
        const dy = this.py[j] - y;
        const dSq = dx * dx + dy * dy;
        if (dSq > percRSq) continue;
        if (!fullCircle && dSq > 1e-10) {
          const proj = dx * dirX + dy * dirY;
          if (halfFovCos >= 0) {
            if (proj < 0 || proj * proj < halfFovCosSq * dSq) continue;
          } else {
            if (proj < 0 && proj * proj > halfFovCosSq * dSq) continue;
          }
        }
        out.push(j);
      }
      return out;
    }

    step(dtSeconds = 1 / 60) {
      if (this.params.paused) {
        return;
      }
      const clampedDt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 1 / 60, 0.001, 0.05);
      const tickScale = clampedDt * 60;
      const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : 0;

      this._computeStep(tickScale, false);

      this.time += clampedDt;
      if (t0 > 0) {
        this.lastStepMs = performance.now() - t0;
      }
    }

    _computeStep(tickScale, inspectOnly) {
      const p = this.params;
      const n = this.count;
      const w = this.width;
      const h = this.height;
      const px = this.px;
      const py = this.py;
      const vx = this.vx;
      const vy = this.vy;
      const axArr = this.ax;
      const ayArr = this.ay;
      const nextVx = this.nextVx;
      const nextVy = this.nextVy;
      const nextPx = this.nextPx;
      const nextPy = this.nextPy;
      const headingArr = this.heading;
      const speedArr = this.speed;
      const fearArr = this.fear;
      const bankArr = this.bank;
      const wingPhaseArr = this.wingPhase;
      const wingRateArr = this.wingRate;

      const percR = p.perceptionRadius;
      const percRSq = percR * percR;
      const sepR = Math.max(24, percR * 0.42);
      const sepRSq = sepR * sepR;
      const fovRad = (p.fovDeg * Math.PI) / 180;
      const halfFovCos = Math.cos(fovRad * 0.5);
      const halfFovCosSq = halfFovCos * halfFovCos;
      const fullCircle = p.fovDeg >= 359.5;

      const maxSpeedBase = p.maxSpeed;
      const minSpeedBase = maxSpeedBase * 0.68;
      const cruiseSpeedBase = maxSpeedBase * 0.88;
      const maxForce = 0.145 * (maxSpeedBase / 4.2);
      const maxTotalForce = maxForce * 1.55;

      const sepWeight = p.separationWeight;
      const aliWeight = p.alignmentWeight;
      const cohWeight = p.cohesionWeight;

      const margin = clamp(Math.min(w, h) * 0.135, 72, 140);
      const turnStrength = maxForce * 2.65;

      // Smooth virtual predator motion
      const ptr = this.pointer;
      if (!inspectOnly) {
        if (ptr.active) {
          const lerp = 1 - Math.pow(1 - 0.18, tickScale);
          const prevSX = ptr.smoothedX;
          const prevSY = ptr.smoothedY;
          ptr.smoothedX += (ptr.x - ptr.smoothedX) * lerp;
          ptr.smoothedY += (ptr.y - ptr.smoothedY) * lerp;
          const mdx = ptr.smoothedX - prevSX;
          const mdy = ptr.smoothedY - prevSY;
          const mSpdSq = mdx * mdx + mdy * mdy;
          if (mSpdSq > 0.04) {
            const targetAngle = Math.atan2(mdy, mdx);
            ptr.heading += angleDiff(targetAngle, ptr.heading) * 0.22;
          }
          ptr.wingPhase += tickScale * (mSpdSq > 9 ? 0.24 : 0.11);
        } else {
          ptr.wingPhase += tickScale * 0.1;
        }
      }

      const mode = p.mode;
      const predatorActive = ptr.active && mode === 'predator';
      const attractorActive = ptr.active && mode === 'attractor';
      const predX = ptr.smoothedX;
      const predY = ptr.smoothedY;
      const panicRadius = Math.max(155, percR * 2.25);
      const panicRadiusSq = panicRadius * panicRadius;
      const attrX = ptr.x;
      const attrY = ptr.y;
      const attrMaxRadius = Math.max(540, Math.min(w, h) * 0.96);
      const attrOrbitRadius = 92;
      const obstacles = this.obstacles;
      const obstacleCount = obstacles.length;

      // Rebuild spatial grid (O(N), zero allocations)
      const grid = this.grid;
      if (grid.cellSize !== Math.max(24, Math.ceil(percR))) {
        grid.configure(w, h, Math.max(24, percR));
      }
      grid.clear();
      for (let i = 0; i < n; i++) {
        grid.insert(i, px[i], py[i]);
      }

      const cs = grid.cellSize;
      const cols = grid.cols;
      const rows = grid.rows;
      const head = grid.head;
      const next = grid.next;

      const wantDebug = p.debugMode;
      const focal = clamp(this.focalIndex, 0, Math.max(0, n - 1));
      let neighborSum = 0;

      for (let i = 0; i < n; i++) {
        const isFocal = wantDebug && i === focal;
        if (inspectOnly && !isFocal) continue;

        const ix = px[i];
        const iy = py[i];
        const ivx = vx[i];
        const ivy = vy[i];
        const iSpd = speedArr[i] > 1e-6 ? speedArr[i] : Math.hypot(ivx, ivy) || 1;
        const dirX = ivx / iSpd;
        const dirY = ivy / iSpd;

        // 3x3 cell traversal guaranteed to cover percR
        let cx = Math.floor(ix / cs);
        let cy = Math.floor(iy / cs);
        if (cx < 0) cx = 0;
        else if (cx >= cols) cx = cols - 1;
        if (cy < 0) cy = 0;
        else if (cy >= rows) cy = rows - 1;

        const minX = cx > 0 ? cx - 1 : 0;
        const maxX = cx + 1 < cols ? cx + 1 : cols - 1;
        const minY = cy > 0 ? cy - 1 : 0;
        const maxY = cy + 1 < rows ? cy + 1 : rows - 1;

        let sepX = 0, sepY = 0, sepCount = 0;
        let aliX = 0, aliY = 0;
        let cohX = 0, cohY = 0;
        let nCount = 0;

        let dbgNeighbors = null;
        let dbgClose = null;
        let dbgCellChecks = 0;
        if (isFocal) {
          dbgNeighbors = [];
          dbgClose = [];
        }

        for (let ry = minY; ry <= maxY; ry++) {
          const rowOff = ry * cols;
          for (let rx = minX; rx <= maxX; rx++) {
            let j = head[rowOff + rx];
            while (j !== -1) {
              if (j !== i) {
                if (isFocal) dbgCellChecks++;
                const dx = px[j] - ix;
                const dy = py[j] - iy;
                const dSq = dx * dx + dy * dy;

                if (dSq <= percRSq) {
                  let inFov = fullCircle;
                  if (!inFov) {
                    if (dSq <= 1e-10) {
                      inFov = true;
                    } else {
                      const proj = dx * dirX + dy * dirY;
                      if (halfFovCos >= 0) {
                        inFov = proj >= 0 && proj * proj >= halfFovCosSq * dSq;
                      } else {
                        inFov = proj >= 0 || proj * proj <= halfFovCosSq * dSq;
                      }
                    }
                  }

                  if (inFov) {
                    nCount++;
                    aliX += vx[j];
                    aliY += vy[j];
                    cohX += px[j];
                    cohY += py[j];

                    if (isFocal) dbgNeighbors.push(j);

                    if (dSq < sepRSq) {
                      sepCount++;
                      if (dSq > 1e-6) {
                        // Inverse-distance weighted push away from neighbor
                        const invDist = 1 / Math.sqrt(dSq);
                        const falloff = (sepR - 1 / invDist) / sepR;
                        const weight = (1 + falloff * 1.4) * invDist * invDist;
                        sepX -= dx * weight;
                        sepY -= dy * weight;
                      } else {
                        const fallbackAngle = ((i * 2.399963 + j) % (Math.PI * 2));
                        sepX += Math.cos(fallbackAngle);
                        sepY += Math.sin(fallbackAngle);
                      }
                      if (isFocal) dbgClose.push(j);
                    }
                  }
                }
              }
              j = next[j];
            }
          }
        }

        neighborSum += nCount;

        // Rule 1: Separation steering
        let sForceX = 0, sForceY = 0;
        if (sepCount > 0) {
          const magSq = sepX * sepX + sepY * sepY;
          if (magSq > 1e-10) {
            const invMag = maxSpeedBase / Math.sqrt(magSq);
            let steerX = sepX * invMag - ivx;
            let steerY = sepY * invMag - ivy;
            const stMagSq = steerX * steerX + steerY * steerY;
            const sepCap = maxForce * 1.35;
            if (stMagSq > sepCap * sepCap) {
              const s = sepCap / Math.sqrt(stMagSq);
              steerX *= s;
              steerY *= s;
            }
            sForceX = steerX * sepWeight;
            sForceY = steerY * sepWeight;
          }
        }

        // Rule 2: Alignment steering
        let aForceX = 0, aForceY = 0;
        // Rule 3: Cohesion steering
        let cForceX = 0, cForceY = 0;
        let cohCenter = null;

        if (nCount > 0) {
          const invN = 1 / nCount;
          const avgVx = aliX * invN;
          const avgVy = aliY * invN;
          const aliMagSq = avgVx * avgVx + avgVy * avgVy;
          if (aliMagSq > 1e-10) {
            const invMag = maxSpeedBase / Math.sqrt(aliMagSq);
            let steerX = avgVx * invMag - ivx;
            let steerY = avgVy * invMag - ivy;
            const stMagSq = steerX * steerX + steerY * steerY;
            if (stMagSq > maxForce * maxForce) {
              const s = maxForce / Math.sqrt(stMagSq);
              steerX *= s;
              steerY *= s;
            }
            aForceX = steerX * aliWeight;
            aForceY = steerY * aliWeight;
          }

          const centerX = cohX * invN;
          const centerY = cohY * invN;
          if (isFocal) {
            cohCenter = { x: centerX, y: centerY };
          }
          const toCX = centerX - ix;
          const toCY = centerY - iy;
          const distCSq = toCX * toCX + toCY * toCY;
          if (distCSq > 1e-8) {
            const distC = Math.sqrt(distCSq);
            // Slight ease when very close to centroid prevents jitter
            const targetSpd = distC < sepR ? maxSpeedBase * (distC / sepR) : maxSpeedBase;
            let steerX = (toCX / distC) * targetSpd - ivx;
            let steerY = (toCY / distC) * targetSpd - ivy;
            const stMagSq = steerX * steerX + steerY * steerY;
            if (stMagSq > maxForce * maxForce) {
              const s = maxForce / Math.sqrt(stMagSq);
              steerX *= s;
              steerY *= s;
            }
            cForceX = steerX * cohWeight;
            cForceY = steerY * cohWeight;
          }
        }

        // Soft boundary avoidance (smooth atmospheric quadratic curve)
        let bForceX = 0, bForceY = 0;
        if (ix < margin) {
          const t = (margin - ix) / margin;
          bForceX += turnStrength * (0.28 + t * t * 1.35);
        } else if (ix > w - margin) {
          const t = (ix - (w - margin)) / margin;
          bForceX -= turnStrength * (0.28 + t * t * 1.35);
        }
        if (iy < margin) {
          const t = (margin - iy) / margin;
          bForceY += turnStrength * (0.28 + t * t * 1.35);
        } else if (iy > h - margin) {
          const t = (iy - (h - margin)) / margin;
          bForceY -= turnStrength * (0.28 + t * t * 1.35);
        }

        // Interactive environment forces (Predator / Attractor / Obstacles)
        let iForceX = 0, iForceY = 0;
        let nextFear = fearArr[i] * Math.pow(0.968, tickScale);

        if (predatorActive) {
          const dx = ix - predX;
          const dy = iy - predY;
          const dSq = dx * dx + dy * dy;
          if (dSq < panicRadiusSq) {
            const d = Math.sqrt(Math.max(dSq, 1e-4));
            const ratio = 1 - d / panicRadius;
            // Flash-expansion escape impulse + slight perpendicular parting
            const panicBurst = ratio * ratio * 1.65 + ratio * 0.45;
            const fleeDirX = dx / d;
            const fleeDirY = dy / d;
            // Split left/right relative to hawk approach for natural flock parting
            const cross = ptr.vx * dy - ptr.vy * dx;
            const sideSign = cross >= 0 ? 1 : -1;
            const tangX = -fleeDirY * sideSign * 0.28;
            const tangY = fleeDirX * sideSign * 0.28;
            let ex = fleeDirX + tangX;
            let ey = fleeDirY + tangY;
            const eLen = Math.hypot(ex, ey) || 1;
            ex /= eLen;
            ey /= eLen;
            const targetSpd = maxSpeedBase * 1.48;
            const steerX = ex * targetSpd - ivx;
            const steerY = ey * targetSpd - ivy;
            iForceX += steerX * panicBurst * 0.34;
            iForceY += steerY * panicBurst * 0.34;
            if (ratio > nextFear) nextFear = clamp(ratio * 1.25, 0, 1);
          }
        } else if (attractorActive) {
          const dx = attrX - ix;
          const dy = attrY - iy;
          const dSq = dx * dx + dy * dy;
          if (dSq < attrMaxRadius * attrMaxRadius && dSq > 1e-4) {
            const d = Math.sqrt(dSq);
            const rx = dx / d;
            const ry = dy / d;
            // Tangential swirl (counter-clockwise vortex orbit)
            const tx = -ry;
            const ty = rx;
            const closeness = 1 - d / attrMaxRadius;
            // Radial spring toward orbital shell so birds dance around cursor
            let radialBias = 0;
            if (d > attrOrbitRadius) {
              radialBias = 0.55 + Math.min(0.65, (d - attrOrbitRadius) / 170);
            } else if (d < attrOrbitRadius * 0.58) {
              radialBias = -0.85 * (1 - d / (attrOrbitRadius * 0.58));
            } else {
              radialBias = ((d - attrOrbitRadius * 0.58) / (attrOrbitRadius * 0.42) - 0.5) * 0.3;
            }
            const swirlWeight = 0.72 + 0.55 * Math.exp(-Math.pow((d - attrOrbitRadius) / 115, 2));
            let desiredX = rx * radialBias + tx * swirlWeight;
            let desiredY = ry * radialBias + ty * swirlWeight;
            const desLen = Math.hypot(desiredX, desiredY) || 1;
            desiredX = (desiredX / desLen) * maxSpeedBase;
            desiredY = (desiredY / desLen) * maxSpeedBase;
            const pullGain = 0.46 + closeness * 0.54;
            iForceX += (desiredX - ivx) * (maxForce / maxSpeedBase) * 2.4 * pullGain;
            iForceY += (desiredY - ivy) * (maxForce / maxSpeedBase) * 2.4 * pullGain;
          }
        }

        // Pillar obstacle look-ahead & smooth tangential bypass
        let nearObstacle = false;
        for (let k = 0; k < obstacleCount; k++) {
          const ob = obstacles[k];
          const toOx = ix - ob.x;
          const toOy = iy - ob.y;
          const dSq = toOx * toOx + toOy * toOy;
          const outerR = ob.r + 66;
          if (dSq > outerR * outerR) continue;
          nearObstacle = true;

          const d = Math.sqrt(Math.max(dSq, 1e-6));
          const nx = toOx / d;
          const ny = toOy / d;
          const approach = -(nx * dirX + ny * dirY);
          const nearT = clamp(1 - (d - ob.r) / 66, 0, 1);

          if (d < ob.r + 22 || approach > -0.15) {
            // Choose tangent direction matching current velocity so birds never stall head-on
            const t1x = -ny, t1y = nx;
            const dotT = t1x * dirX + t1y * dirY;
            const side = dotT >= 0 ? 1 : -1;
            const tangBoost = d < ob.r + 36 ? 0.95 : 0.72;
            let steerDirX = nx * (1.05 + nearT * 0.9) + t1x * side * tangBoost;
            let steerDirY = ny * (1.05 + nearT * 0.9) + t1y * side * tangBoost;
            const sLen = Math.hypot(steerDirX, steerDirY) || 1;
            steerDirX /= sLen;
            steerDirY /= sLen;
            const strength = maxForce * (1.2 + nearT * nearT * 4.4);
            iForceX += steerDirX * strength;
            iForceY += steerDirY * strength;
          }
        }

        // Sum forces (relax cohesion slightly when panicked or very crowded so murmuration flows in ribbons)
        const crowdRelief = nCount > 24 ? clamp(1 - (nCount - 24) / 60, 0.35, 1) : 1;
        const cohScale = (1 - nextFear * 0.45) * crowdRelief;
        let totX = sForceX + aForceX + cForceX * cohScale + bForceX + iForceX;
        let totY = sForceY + aForceY + cForceY * cohScale + bForceY + iForceY;

        // Higher ceiling when reacting to predator or obstacles so curves stay sharp & safe
        const emergencyExtra = predatorActive && nextFear > 0.12 ? 1.55 : nearObstacle ? 1.45 : 1.0;
        const cap = maxTotalForce * emergencyExtra;
        const totMagSq = totX * totX + totY * totY;
        if (totMagSq > cap * cap && totMagSq > 1e-12) {
          const scale = cap / Math.sqrt(totMagSq);
          totX *= scale;
          totY *= scale;
        }

        if (isFocal) {
          this.debugInfo = {
            index: i,
            x: ix,
            y: iy,
            vx: ivx,
            vy: ivy,
            heading: Math.atan2(ivy, ivx),
            speed: iSpd,
            perceptionRadius: percR,
            separationRadius: sepR,
            fovRad,
            halfFovCos,
            neighbors: dbgNeighbors,
            closeNeighbors: dbgClose,
            cohesionCenter: cohCenter,
            forces: {
              separation: { x: sForceX, y: sForceY },
              alignment: { x: aForceX, y: aForceY },
              cohesion: { x: cForceX * cohScale, y: cForceY * cohScale },
              boundary: { x: bForceX, y: bForceY },
              interaction: { x: iForceX, y: iForceY },
              total: { x: totX, y: totY },
            },
            counts: {
              totalNeighbors: nCount,
              closeNeighbors: sepCount,
              cellChecks: dbgCellChecks,
            },
          };
        }

        if (inspectOnly) continue;

        let nvx = ivx + totX * tickScale;
        let nvy = ivy + totY * tickScale;

        const maxSpd = maxSpeedBase * (1 + nextFear * 0.42);
        const minSpd = minSpeedBase * (1 + nextFear * 0.15);
        const cruiseSpd = cruiseSpeedBase * (1 + nextFear * 0.35);
        let nSpdSq = nvx * nvx + nvy * nvy;
        let nSpd;
        if (nSpdSq < 1e-8) {
          const fallbackA = headingArr[i];
          nvx = Math.cos(fallbackA) * cruiseSpd;
          nvy = Math.sin(fallbackA) * cruiseSpd;
          nSpd = cruiseSpd;
        } else {
          nSpd = Math.sqrt(nSpdSq);
          // Smooth aerodynamic speed recovery toward cruising airspeed
          const targetSpd = clamp(nSpd + (cruiseSpd - nSpd) * 0.08 * tickScale, minSpd, maxSpd);
          if (Math.abs(targetSpd - nSpd) > 1e-5) {
            const s = targetSpd / nSpd;
            nvx *= s;
            nvy *= s;
            nSpd = targetSpd;
          }
        }

        let npx = ix + nvx * tickScale;
        let npy = iy + nvy * tickScale;

        // Hard pillar non-penetration projection
        for (let k = 0; k < obstacleCount; k++) {
          const ob = obstacles[k];
          const minDist = ob.r + 7;
          const dx = npx - ob.x;
          const dy = npy - ob.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < minDist * minDist) {
            const d = Math.sqrt(Math.max(dSq, 1e-6));
            const nx = d > 1e-5 ? dx / d : Math.cos(headingArr[i] + Math.PI);
            const ny = d > 1e-5 ? dy / d : Math.sin(headingArr[i] + Math.PI);
            npx = ob.x + nx * minDist;
            npy = ob.y + ny * minDist;
            const vn = nvx * nx + nvy * ny;
            if (vn < 0) {
              nvx -= vn * nx * 1.15;
              nvy -= vn * ny * 1.15;
              const repairedSpd = Math.hypot(nvx, nvy);
              if (repairedSpd < minSpd && repairedSpd > 1e-5) {
                const s = minSpd / repairedSpd;
                nvx *= s;
                nvy *= s;
              }
            }
          }
        }

        // Emergency outer guardrail (soft boundary normally turns birds well before this)
        if (npx < 6) {
          npx = 6;
          if (nvx < 0) nvx = -nvx * 0.65;
        } else if (npx > w - 6) {
          npx = w - 6;
          if (nvx > 0) nvx = -nvx * 0.65;
        }
        if (npy < 6) {
          npy = 6;
          if (nvy < 0) nvy = -nvy * 0.65;
        } else if (npy > h - 6) {
          npy = h - 6;
          if (nvy > 0) nvy = -nvy * 0.65;
        }

        nextPx[i] = npx;
        nextPy[i] = npy;
        nextVx[i] = nvx;
        nextVy[i] = nvy;
        axArr[i] = totX;
        ayArr[i] = totY;
        fearArr[i] = nextFear;
      }

      if (inspectOnly) return;

      // Commit double-buffered state + update visuals metadata & trail ring buffer
      let spdSum = 0;
      const trailCap = TRAIL_CAPACITY;
      for (let i = 0; i < n; i++) {
        const nvx = nextVx[i];
        const nvy = nextVy[i];
        const npx = nextPx[i];
        const npy = nextPy[i];
        const oldHeading = headingArr[i];
        const newHeading = Math.atan2(nvy, nvx);
        const turnDelta = angleDiff(newHeading, oldHeading);
        const nSpd = Math.hypot(nvx, nvy);

        px[i] = npx;
        py[i] = npy;
        vx[i] = nvx;
        vy[i] = nvy;
        headingArr[i] = newHeading;
        speedArr[i] = nSpd;
        spdSum += nSpd;

        // Smoothed banking roll for lifelike turning silhouettes
        const targetBank = clamp(turnDelta * 9.5, -1, 1);
        bankArr[i] += (targetBank - bankArr[i]) * Math.min(1, 0.22 * tickScale);

        // Wing beat speeds up slightly during panic or acceleration
        const flapSpeed = wingRateArr[i] * (0.85 + 0.35 * (nSpd / maxSpeedBase) + fearArr[i] * 0.9);
        wingPhaseArr[i] = (wingPhaseArr[i] + flapSpeed * tickScale) % (Math.PI * 2);

        // Push position into ring buffer
        const nextHead = (this.trailHead[i] + 1) % trailCap;
        const slot = i * trailCap + nextHead;
        this.trailX[slot] = npx;
        this.trailY[slot] = npy;
        this.trailHead[i] = nextHead;
        if (this.trailCount[i] < trailCap) {
          this.trailCount[i]++;
        }
      }

      this._avgSpeed = n > 0 ? spdSum / n : 0;
      this.avgNeighbors = n > 0 ? neighborSum / n : 0;
    }

    getStats() {
      return {
        boidCount: this.count,
        obstacleCount: this.obstacles.length,
        avgSpeed: this._avgSpeed,
        cellSize: this.grid.cellSize,
        gridCols: this.grid.cols,
        gridRows: this.grid.rows,
        lastStepMs: this.lastStepMs,
        focalIndex: this.focalIndex,
        avgNeighbors: this.avgNeighbors,
      };
    }
  }

  global.BoidsSim = {
    DEFAULT_PARAMS,
    MIN_BOIDS,
    MAX_BOIDS,
    TRAIL_CAPACITY,
    SpatialGrid,
    BoidSimulation,
  };
})(typeof window !== 'undefined' ? window : globalThis);
