/**
 * Stage 1: World State & Bidirectional Pheromone Grid (Stigmergy)
 *
 * Uses flat Float32Array grids for high-performance bidirectional pheromones:
 * - toHome: blue/cyan pheromone laid by searching ants (strongest near nest)
 * - toFood: orange/gold pheromone laid by returning ants (strongest near food)
 *
 * Also manages obstacle walls (Uint8Array), depletable food density (Uint8Array),
 * and smooth circular brush tools for interactive god-mode editing.
 */

const CELL_EMPTY = 0;
const CELL_ROCK = 1;

const DEFAULT_WORLD_CONFIG = {
  width: 450,
  height: 300,
  nestRadius: 16,
  maxPheromone: 1.0,
  evaporationRate: 0.0024,
  diffusionRate: 0.04,
  minPheromoneThreshold: 0.002,
  maxFoodPerCell: 3,
};

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

class AntWorld {
  constructor(options = {}) {
    const cfg = { ...DEFAULT_WORLD_CONFIG, ...options };
    this.width = cfg.width;
    this.height = cfg.height;
    this.size = this.width * this.height;

    this.nestX = Math.floor(this.width * 0.5);
    this.nestY = Math.floor(this.height * 0.5);
    this.nestRadius = cfg.nestRadius;

    this.maxPheromone = cfg.maxPheromone;
    this.evaporationRate = cfg.evaporationRate;
    this.diffusionRate = cfg.diffusionRate;
    this.minPheromoneThreshold = cfg.minPheromoneThreshold;
    this.maxFoodPerCell = cfg.maxFoodPerCell;

    // Bidirectional stigmergy grids (Float32Array)
    this.toHome = new Float32Array(this.size);
    this.toFood = new Float32Array(this.size);

    // Scratch buffers for diffusion (allocated once, zero GC per frame)
    this._scratchHome = new Float32Array(this.size);
    this._scratchFood = new Float32Array(this.size);

    // World terrain & resource layers
    this.obstacles = new Uint8Array(this.size);
    this.food = new Uint8Array(this.size);
    // Optional rock variant texture seed per cell for organic stone shading
    this.rockNoise = new Uint8Array(this.size);
    this._initRockNoise();

    // Accounting & dirty flags for rendering optimization
    this.totalFood = 0;
    this.initialFood = 0;
    this.deliveredFood = 0;
    this.obstaclesDirty = true;
    this.foodDirty = true;
    this.stepCount = 0;
  }

  _initRockNoise() {
    // Deterministic fast hash for tactile rock grain
    let seed = 1337;
    for (let i = 0; i < this.size; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      this.rockNoise[i] = (seed >>> 24) & 255;
    }
  }

  index(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  isBlocked(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return true;
    }
    return this.obstacles[iy * this.width + ix] === CELL_ROCK;
  }

  isInsideNest(x, y, margin = 0) {
    const dx = x - this.nestX;
    const dy = y - this.nestY;
    const r = this.nestRadius + margin;
    return dx * dx + dy * dy <= r * r;
  }

  clearAll() {
    this.toHome.fill(0);
    this.toFood.fill(0);
    this.obstacles.fill(CELL_EMPTY);
    this.food.fill(0);
    this.totalFood = 0;
    this.initialFood = 0;
    this.deliveredFood = 0;
    this.obstaclesDirty = true;
    this.foodDirty = true;
    this.stepCount = 0;
  }

  clearPheromones() {
    this.toHome.fill(0);
    this.toFood.fill(0);
  }

  setNest(x, y, radius = this.nestRadius) {
    this.nestX = clamp(Math.round(x), radius + 4, this.width - radius - 5);
    this.nestY = clamp(Math.round(y), radius + 4, this.height - radius - 5);
    this.nestRadius = radius;
    // Ensure nest area is free of obstacles and food
    const clearR = radius + 4;
    const minX = Math.max(0, this.nestX - clearR);
    const maxX = Math.min(this.width - 1, this.nestX + clearR);
    const minY = Math.max(0, this.nestY - clearR);
    const maxY = Math.min(this.height - 1, this.nestY + clearR);
    const r2 = clearR * clearR;
    for (let yPos = minY; yPos <= maxY; yPos++) {
      const dy = yPos - this.nestY;
      for (let xPos = minX; xPos <= maxX; xPos++) {
        const dx = xPos - this.nestX;
        if (dx * dx + dy * dy <= r2) {
          const idx = yPos * this.width + xPos;
          if (this.obstacles[idx] !== CELL_EMPTY) {
            this.obstacles[idx] = CELL_EMPTY;
            this.obstaclesDirty = true;
          }
          if (this.food[idx] > 0) {
            this.totalFood -= this.food[idx];
            this.food[idx] = 0;
            this.foodDirty = true;
          }
        }
      }
    }
  }

  /**
   * Deposit pheromone at (x, y) with natural gradient preservation.
   * Uses a smooth max-blended reinforcement so ants fresher from source
   * establish stronger concentrations pointing back to the origin without
   * saturating distant cells to a flat plateau.
   *
   * @param {'home'|'food'} type
   * @param {number} x
   * @param {number} y
   * @param {number} amount Normalized strength in (0, 1]
   */
  depositPheromone(type, x, y, amount) {
    if (amount <= 0) return;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const idx = iy * this.width + ix;
    if (this.obstacles[idx] === CELL_ROCK) return;

    const grid = type === 'home' ? this.toHome : this.toFood;
    const target = Math.min(this.maxPheromone, amount);

    // Gradient-preserving reinforcement: multiple ants rapidly lift a trail up to
    // the distance-graded ceiling `target` without saturating distant cells to 1.0,
    // ensuring a strictly monotonic gradient pointing back to the source.
    const current = grid[idx];
    if (current < target) {
      grid[idx] = Math.min(target, current + target * 0.55);
    } else {
      grid[idx] = Math.min(this.maxPheromone, current + target * 0.015);
    }

    // Soft 4-neighbor splash (helps continuous cloud rendering & smooth 3-antenna sensing)
    const splash = target * 0.42;
    if (ix > 0) {
      const l = idx - 1;
      if (this.obstacles[l] === CELL_EMPTY && grid[l] < splash) {
        grid[l] = Math.min(splash, grid[l] + splash * 0.45);
      }
    }
    if (ix + 1 < this.width) {
      const r = idx + 1;
      if (this.obstacles[r] === CELL_EMPTY && grid[r] < splash) {
        grid[r] = Math.min(splash, grid[r] + splash * 0.45);
      }
    }
    if (iy > 0) {
      const u = idx - this.width;
      if (this.obstacles[u] === CELL_EMPTY && grid[u] < splash) {
        grid[u] = Math.min(splash, grid[u] + splash * 0.45);
      }
    }
    if (iy + 1 < this.height) {
      const d = idx + this.width;
      if (this.obstacles[d] === CELL_EMPTY && grid[d] < splash) {
        grid[d] = Math.min(splash, grid[d] + splash * 0.45);
      }
    }
  }

  /**
   * Sample average pheromone concentration in a small neighborhood around (x, y).
   * Returns -1 if the sample center hits a rock wall or out-of-bounds.
   */
  samplePheromone(type, x, y, radius = 1) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) {
      return -1;
    }
    const centerIdx = cy * this.width + cx;
    if (this.obstacles[centerIdx] === CELL_ROCK) {
      return -1;
    }

    const grid = type === 'home' ? this.toHome : this.toFood;
    if (radius <= 0) {
      return grid[centerIdx];
    }

    let sum = 0;
    let count = 0;
    const minX = cx - radius < 0 ? 0 : cx - radius;
    const maxX = cx + radius >= this.width ? this.width - 1 : cx + radius;
    const minY = cy - radius < 0 ? 0 : cy - radius;
    const maxY = cy + radius >= this.height ? this.height - 1 : cy + radius;

    for (let py = minY; py <= maxY; py++) {
      const rowOffset = py * this.width;
      for (let px = minX; px <= maxX; px++) {
        const idx = rowOffset + px;
        if (this.obstacles[idx] === CELL_EMPTY) {
          sum += grid[idx];
          count++;
        }
      }
    }
    return count > 0 ? sum / count : 0;
  }

  /**
   * Advance pheromones by one simulation step:
   * - Subtle diffusion into neighboring open cells (creates organic glowing clouds)
   * - Natural exponential evaporation decay
   * - Zeroing sub-threshold values and blocked cells
   */
  stepPheromones(doDiffuse = true) {
    this.stepCount++;
    const w = this.width;
    const h = this.height;
    const obs = this.obstacles;
    const decay = 1 - clamp(this.evaporationRate, 0.0002, 0.15);
    const minT = this.minPheromoneThreshold;

    if (!doDiffuse || this.diffusionRate <= 0) {
      const home = this.toHome;
      const food = this.toFood;
      for (let i = 0; i < this.size; i++) {
        if (obs[i] === CELL_ROCK) {
          home[i] = 0;
          food[i] = 0;
          continue;
        }
        const hv = home[i] * decay;
        home[i] = hv > minT ? hv : 0;
        const fv = food[i] * decay;
        food[i] = fv > minT ? fv : 0;
      }
      return;
    }

    const diff = clamp(this.diffusionRate, 0, 0.25);
    const keep = 1 - diff;
    const neighborWeight = diff * 0.25;

    const srcH = this.toHome;
    const dstH = this._scratchHome;
    const srcF = this.toFood;
    const dstF = this._scratchFood;

    // Clear top/bottom border rows cleanly with evaporation only
    for (let x = 0; x < w; x++) {
      const top = x;
      const bot = (h - 1) * w + x;
      if (obs[top] === CELL_ROCK) {
        dstH[top] = 0;
        dstF[top] = 0;
      } else {
        const th = srcH[top] * decay;
        const tf = srcF[top] * decay;
        dstH[top] = th > minT ? th : 0;
        dstF[top] = tf > minT ? tf : 0;
      }
      if (obs[bot] === CELL_ROCK) {
        dstH[bot] = 0;
        dstF[bot] = 0;
      } else {
        const bh = srcH[bot] * decay;
        const bf = srcF[bot] * decay;
        dstH[bot] = bh > minT ? bh : 0;
        dstF[bot] = bf > minT ? bf : 0;
      }
    }

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      // Left and right edge columns
      const leftIdx = row;
      const rightIdx = row + w - 1;
      if (obs[leftIdx] === CELL_ROCK) {
        dstH[leftIdx] = 0;
        dstF[leftIdx] = 0;
      } else {
        const lh = srcH[leftIdx] * decay;
        const lf = srcF[leftIdx] * decay;
        dstH[leftIdx] = lh > minT ? lh : 0;
        dstF[leftIdx] = lf > minT ? lf : 0;
      }
      if (obs[rightIdx] === CELL_ROCK) {
        dstH[rightIdx] = 0;
        dstF[rightIdx] = 0;
      } else {
        const rh = srcH[rightIdx] * decay;
        const rf = srcF[rightIdx] * decay;
        dstH[rightIdx] = rh > minT ? rh : 0;
        dstF[rightIdx] = rf > minT ? rf : 0;
      }

      // Interior cells: 4-neighbor obstacle-aware diffusion + decay
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        if (obs[i] === CELL_ROCK) {
          dstH[i] = 0;
          dstF[i] = 0;
          continue;
        }

        const cH = srcH[i];
        const cF = srcF[i];
        const lH = srcH[i - 1];
        const rH = srcH[i + 1];
        const uH = srcH[i - w];
        const dH = srcH[i + w];

        const lF = srcF[i - 1];
        const rF = srcF[i + 1];
        const uF = srcF[i - w];
        const dF = srcF[i + w];

        // Fast skip if cell and all 4 neighbors are completely empty
        if (
          cH === 0 && lH === 0 && rH === 0 && uH === 0 && dH === 0 &&
          cF === 0 && lF === 0 && rF === 0 && uF === 0 && dF === 0
        ) {
          dstH[i] = 0;
          dstF[i] = 0;
          continue;
        }

        const nextH = (cH * keep + (lH + rH + uH + dH) * neighborWeight) * decay;
        const nextF = (cF * keep + (lF + rF + uF + dF) * neighborWeight) * decay;
        dstH[i] = nextH > minT ? nextH : 0;
        dstF[i] = nextF > minT ? nextF : 0;
      }
    }

    // Swap buffers (zero allocation)
    this.toHome = dstH;
    this._scratchHome = srcH;
    this.toFood = dstF;
    this._scratchFood = srcF;
  }

  /**
   * Paint rock obstacle circle at (cx, cy).
   * Protects nest core, removes any food & pheromones under the wall.
   */
  paintObstacle(cx, cy, radius = 9) {
    const r = Math.max(1, Math.round(radius));
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(this.width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(this.height - 1, Math.ceil(cy + r));
    const r2 = r * r;
    const protectR2 = (this.nestRadius + 5) * (this.nestRadius + 5);

    let changed = false;
    let foodChanged = false;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const ndy = y - this.nestY;
      const row = y * this.width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy > r2) continue;
        // Protect nest perimeter so player cannot bury the nest completely
        const ndx = x - this.nestX;
        if (ndx * ndx + ndy * ndy <= protectR2) continue;

        const idx = row + x;
        if (this.obstacles[idx] !== CELL_ROCK) {
          this.obstacles[idx] = CELL_ROCK;
          changed = true;
        }
        if (this.food[idx] > 0) {
          this.totalFood -= this.food[idx];
          this.food[idx] = 0;
          foodChanged = true;
        }
        this.toHome[idx] = 0;
        this.toFood[idx] = 0;
      }
    }

    if (changed) this.obstaclesDirty = true;
    if (foodChanged) this.foodDirty = true;
    return changed;
  }

  /**
   * Paint an organic food pile circle at (cx, cy).
   * Higher density at the center, gently tapered toward the edges so
   * ants visibly nibble away the outer ring into the lush core.
   */
  paintFood(cx, cy, radius = 14, density = this.maxFoodPerCell) {
    const r = Math.max(2, Math.round(radius));
    const minX = Math.max(1, Math.floor(cx - r));
    const maxX = Math.min(this.width - 2, Math.ceil(cx + r));
    const minY = Math.max(1, Math.floor(cy - r));
    const maxY = Math.min(this.height - 2, Math.ceil(cy + r));
    const r2 = r * r;
    const protectR2 = (this.nestRadius + 8) * (this.nestRadius + 8);
    const maxD = clamp(Math.round(density), 1, this.maxFoodPerCell);

    let added = 0;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const ndy = y - this.nestY;
      const row = y * this.width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;

        const ndx = x - this.nestX;
        if (ndx * ndx + ndy * ndy <= protectR2) continue;

        const idx = row + x;
        if (this.obstacles[idx] === CELL_ROCK) continue;

        // Organic slightly irregular edge using deterministic cell noise
        const normDist = Math.sqrt(d2) / r;
        const edgeNoise = (this.rockNoise[idx] / 255) * 0.24;
        if (normDist + edgeNoise > 1.06) continue;

        let targetAmount = maxD;
        if (normDist > 0.72) {
          targetAmount = 1;
        } else if (normDist > 0.42) {
          targetAmount = Math.max(1, Math.min(maxD, maxD - 1));
        }

        if (this.food[idx] < targetAmount) {
          const delta = targetAmount - this.food[idx];
          this.food[idx] = targetAmount;
          this.totalFood += delta;
          added += delta;
        }
      }
    }

    if (added > 0) {
      this.foodDirty = true;
    }
    return added;
  }

  /**
   * Erase rock obstacles in a circular brush at (cx, cy).
   */
  eraseObstacles(cx, cy, radius = 12) {
    const r = Math.max(1, Math.round(radius));
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(this.width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(this.height - 1, Math.ceil(cy + r));
    const r2 = r * r;

    let cleared = 0;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy > r2) continue;
        const idx = row + x;
        if (this.obstacles[idx] === CELL_ROCK) {
          this.obstacles[idx] = CELL_EMPTY;
          cleared++;
        }
      }
    }

    if (cleared > 0) {
      this.obstaclesDirty = true;
    }
    return cleared;
  }

  /**
   * Draw a continuous stroke between (x0, y0) and (x1, y1) using the given brush mode
   * so rapid pointer drags never leave gaps in obstacle walls.
   */
  applyBrushStroke(mode, x0, y0, x1, y1, radius) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const stepSize = Math.max(1.5, radius * 0.35);
    const steps = Math.max(1, Math.ceil(dist / stepSize));

    let totalEffect = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + dx * t;
      const y = y0 + dy * t;
      if (mode === 'wall') {
        if (this.paintObstacle(x, y, radius)) totalEffect++;
      } else if (mode === 'food') {
        totalEffect += this.paintFood(x, y, radius);
      } else if (mode === 'eraser') {
        totalEffect += this.eraseObstacles(x, y, radius);
      }
    }
    return totalEffect;
  }

  /**
   * Consume 1 unit of food at or immediately near (x, y).
   * Returns { consumed: boolean, fx: number, fy: number }.
   */
  takeFoodAt(x, y, searchRadius = 2) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const minX = Math.max(0, cx - searchRadius);
    const maxX = Math.min(this.width - 1, cx + searchRadius);
    const minY = Math.max(0, cy - searchRadius);
    const maxY = Math.min(this.height - 1, cy + searchRadius);

    // Prefer taking from the closest non-empty food cell so edges visibly erode cleanly
    let bestIdx = -1;
    let bestD2 = Infinity;
    let bestX = cx;
    let bestY = cy;

    for (let py = minY; py <= maxY; py++) {
      const dy = py - cy;
      const row = py * this.width;
      for (let px = minX; px <= maxX; px++) {
        const idx = row + px;
        if (this.food[idx] > 0) {
          const dx = px - cx;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
            bestX = px;
            bestY = py;
          }
        }
      }
    }

    if (bestIdx === -1) {
      return { consumed: false, fx: -1, fy: -1 };
    }

    this.food[bestIdx] -= 1;
    this.totalFood = Math.max(0, this.totalFood - 1);
    this.foodDirty = true;
    return { consumed: true, fx: bestX, fy: bestY };
  }

  /**
   * Count nearby food concentration in a small radius around (x, y)
   * so searching ants close to food lock straight onto it.
   */
  senseDirectFood(x, y, radius = 2) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) return 0;
    const minX = cx - radius < 0 ? 0 : cx - radius;
    const maxX = cx + radius >= this.width ? this.width - 1 : cx + radius;
    const minY = cy - radius < 0 ? 0 : cy - radius;
    const maxY = cy + radius >= this.height ? this.height - 1 : cy + radius;

    let sum = 0;
    for (let py = minY; py <= maxY; py++) {
      const row = py * this.width;
      for (let px = minX; px <= maxX; px++) {
        sum += this.food[row + px];
      }
    }
    return sum;
  }

  recordDelivery(amount = 1) {
    this.deliveredFood += amount;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AntWorld,
    CELL_EMPTY,
    CELL_ROCK,
    DEFAULT_WORLD_CONFIG,
    clamp,
  };
}
