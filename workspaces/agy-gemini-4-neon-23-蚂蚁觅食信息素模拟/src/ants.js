/**
 * Stage 2: Ant 3-Antenna Sensing & Stigmergy State Machine
 *
 * Simulates 400-800+ autonomous ants with:
 * - Two states: SEARCHING (0, 觅食) and RETURNING (1, 运粮返巢)
 * - 3-antenna forward sensing at left (-35°), center (0°), right (+35°)
 * - Decaying pheromone deposition strength forming natural gradients back to source
 * - Smooth obstacle deflection & wall ejection when walls are painted over ants
 * - Granular food biting with immediate 180° turnaround and nest delivery accounting
 */

const ANT_SEARCHING = 0;
const ANT_RETURNING = 1;

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

const DEFAULT_COLONY_CONFIG = {
  antCount: 600,
  speed: 1.08,
  sensorAngleDeg: 35,
  sensorDistance: 9.5,
  sensorRadius: 1,
  turnSpeed: 0.24,
  randomness: 0.35, // 0..1 UI normalized exploration jitter
  pheromoneDecayPerStep: 0.996, // Gradual gradient falloff spanning large maps & mazes
  depositBaseStrength: 0.96,
  minDepositStrength: 0.025,
  nestAuraRadiusOffset: 2,
  diffuseInterval: 2,
};

function normalizeAngle(a) {
  a = a % TWO_PI;
  return a < 0 ? a + TWO_PI : a;
}

class AntColony {
  constructor(world, options = {}) {
    this.world = world;
    this.config = { ...DEFAULT_COLONY_CONFIG, ...options };
    this.rng = typeof options.rng === 'function' ? options.rng : Math.random;

    this.sensorAngle = this.config.sensorAngleDeg * DEG_TO_RAD;

    this.ants = [];
    this.searchingCount = 0;
    this.returningCount = 0;
    this.tickCount = 0;

    // Recent delivery pulse events for renderer feedback: [{ tick, intensity }]
    this.deliveryPulse = 0;

    this.resetAnts(this.config.antCount);
  }

  _rand() {
    return this.rng();
  }

  _spawnSingleAnt(spreadOut = false) {
    const angle = this._rand() * TWO_PI;
    const baseDist = spreadOut
      ? this.world.nestRadius * (0.2 + this._rand() * 0.75)
      : this.world.nestRadius * (0.15 + this._rand() * 0.45);
    const x = this.world.nestX + Math.cos(angle) * baseDist;
    const y = this.world.nestY + Math.sin(angle) * baseDist;

    return {
      x,
      y,
      angle,
      state: ANT_SEARCHING,
      pheromoneStrength: 1.0,
      stepsSinceAnchor: 0,
      legPhase: this._rand() * TWO_PI,
    };
  }

  resetAnts(count = this.config.antCount) {
    this.config.antCount = Math.max(10, Math.round(count));
    this.ants = [];
    for (let i = 0; i < this.config.antCount; i++) {
      this.ants.push(this._spawnSingleAnt(true));
    }
    this.searchingCount = this.ants.length;
    this.returningCount = 0;
    this.tickCount = 0;
    this.deliveryPulse = 0;
  }

  /**
   * Dynamically adjust population without wiping pheromones or map state.
   */
  setAntCount(targetCount) {
    const nextCount = Math.max(10, Math.round(targetCount));
    this.config.antCount = nextCount;
    while (this.ants.length < nextCount) {
      this.ants.push(this._spawnSingleAnt(false));
    }
    if (this.ants.length > nextCount) {
      this.ants.length = nextCount;
    }
    this._recountStates();
  }

  setRandomness(value) {
    this.config.randomness = value < 0 ? 0 : value > 1 ? 1 : value;
  }

  _recountStates() {
    let searching = 0;
    let returning = 0;
    for (let i = 0; i < this.ants.length; i++) {
      if (this.ants[i].state === ANT_SEARCHING) searching++;
      else returning++;
    }
    this.searchingCount = searching;
    this.returningCount = returning;
  }

  /**
   * Sense a single antenna position (left, center, or right).
   * Returns { blocked: boolean, signal: number }.
   */
  senseAntenna(ant, angleOffset) {
    const world = this.world;
    const a = ant.angle + angleOffset;
    const dist = this.config.sensorDistance;
    const sx = ant.x + Math.cos(a) * dist;
    const sy = ant.y + Math.sin(a) * dist;

    if (world.isBlocked(sx, sy)) {
      return { blocked: true, signal: -1 };
    }

    // Also verify midpoint isn't blocked so ants don't smell directly through thin walls
    const midX = ant.x + Math.cos(a) * (dist * 0.5);
    const midY = ant.y + Math.sin(a) * (dist * 0.5);
    if (world.isBlocked(midX, midY)) {
      return { blocked: true, signal: -1 };
    }

    if (ant.state === ANT_SEARCHING) {
      let sig = world.samplePheromone('food', sx, sy, this.config.sensorRadius);
      if (sig < 0) return { blocked: true, signal: -1 };

      // Short-range direct food smell so searching ants lock cleanly onto visible food piles
      const directFood = world.senseDirectFood(sx, sy, 2);
      if (directFood > 0) {
        sig += 1.6 + directFood * 0.08;
      }
      return { blocked: false, signal: sig };
    } else {
      let sig = world.samplePheromone('home', sx, sy, this.config.sensorRadius);
      if (sig < 0) return { blocked: true, signal: -1 };

      // Short-range direct nest homing aura only in the immediate entrance vicinity
      const ndx = sx - world.nestX;
      const ndy = sy - world.nestY;
      const nestDetectR = world.nestRadius + 14;
      const d2 = ndx * ndx + ndy * ndy;
      if (d2 <= nestDetectR * nestDetectR) {
        const proximity = 1 - Math.sqrt(d2) / nestDetectR;
        sig += 0.65 * proximity + 0.15;
      }
      return { blocked: false, signal: sig };
    }
  }

  /**
   * Compute steering angle update for an ant using its 3 antennae (-35°, 0°, +35°).
   */
  steerAnt(ant) {
    const left = this.senseAntenna(ant, -this.sensorAngle);
    const center = this.senseAntenna(ant, 0);
    const right = this.senseAntenna(ant, this.sensorAngle);

    const turnSpeed = this.config.turnSpeed;
    const randFactor = this.config.randomness;

    // 1) Proactive wall avoidance when front sensor detects obstacle
    if (center.blocked) {
      if (!left.blocked && right.blocked) {
        ant.angle -= turnSpeed * 1.45;
      } else if (left.blocked && !right.blocked) {
        ant.angle += turnSpeed * 1.45;
      } else if (!left.blocked && !right.blocked) {
        if (left.signal > right.signal + 0.002) {
          ant.angle -= turnSpeed * 1.35;
        } else if (right.signal > left.signal + 0.002) {
          ant.angle += turnSpeed * 1.35;
        } else {
          ant.angle += (this._rand() < 0.5 ? -1 : 1) * turnSpeed * 1.35;
        }
      } else {
        // Surrounded ahead: pivot smoothly away
        ant.angle += (this._rand() < 0.5 ? -1 : 1) * turnSpeed * 2.1;
      }
      ant.angle = normalizeAngle(ant.angle);
      return;
    }

    // Subtle steering nudge if only one side antenna grazes a wall and no stronger scent overrides
    const leftSig = left.blocked ? -0.5 : left.signal;
    const centerSig = center.signal;
    const rightSig = right.blocked ? -0.5 : right.signal;
    const maxSig = Math.max(leftSig, centerSig, rightSig);

    // 2) Pheromone gradient following
    if (maxSig > 0.003) {
      if (centerSig >= leftSig && centerSig >= rightSig) {
        // Stay on trail with minor exploration wobble
        ant.angle += (this._rand() - 0.5) * (0.10 + randFactor * 0.16);
      } else if (leftSig > rightSig) {
        ant.angle -= turnSpeed * (0.85 + this._rand() * 0.35);
        ant.angle += (this._rand() - 0.5) * randFactor * 0.14;
      } else if (rightSig > leftSig) {
        ant.angle += turnSpeed * (0.85 + this._rand() * 0.35);
        ant.angle += (this._rand() - 0.5) * randFactor * 0.14;
      } else {
        // Equal left/right pull -> slight random break
        ant.angle += (this._rand() < 0.5 ? -1 : 1) * turnSpeed * 0.55;
      }
    } else {
      // 3) Free exploration: smooth natural wandering + soft wall margin avoidance
      if (left.blocked && !right.blocked) {
        ant.angle += turnSpeed * 0.7;
      } else if (right.blocked && !left.blocked) {
        ant.angle -= turnSpeed * 0.7;
      }
      const wanderAmplitude = 0.12 + randFactor * 0.44;
      ant.angle += (this._rand() - 0.5) * wanderAmplitude;
    }

    ant.angle = normalizeAngle(ant.angle);
  }

  /**
   * Estimate obstacle surface normal around (x, y) for smooth reflection.
   */
  _estimateWallNormal(x, y) {
    const world = this.world;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let nx = 0;
    let ny = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (world.isBlocked(ix + dx, iy + dy)) {
          nx -= dx;
          ny -= dy;
        }
      }
    }
    const len = Math.hypot(nx, ny);
    if (len < 1e-4) return null;
    return { x: nx / len, y: ny / len };
  }

  /**
   * If an ant ends up inside a freshly drawn rock wall, gently push it out
   * to the nearest open cell (or respawn at nest if completely sealed in).
   */
  _ejectIfTrapped(ant) {
    const world = this.world;
    if (!world.isBlocked(ant.x, ant.y)) return;

    const cx = Math.floor(ant.x);
    const cy = Math.floor(ant.y);

    for (let r = 1; r <= 18; r++) {
      const samples = Math.max(8, r * 6);
      for (let k = 0; k < samples; k++) {
        const a = (k / samples) * TWO_PI;
        const tx = cx + Math.cos(a) * r;
        const ty = cy + Math.sin(a) * r;
        if (!world.isBlocked(tx, ty)) {
          ant.x = tx;
          ant.y = ty;
          ant.angle = normalizeAngle(a);
          return;
        }
      }
    }

    // Completely buried inside solid rock: safely return to nest entrance
    const a = this._rand() * TWO_PI;
    ant.x = world.nestX + Math.cos(a) * (world.nestRadius * 0.4);
    ant.y = world.nestY + Math.sin(a) * (world.nestRadius * 0.4);
    ant.angle = a;
  }

  /**
   * Advance ant movement with smooth wall reflection / obstacle avoidance.
   */
  moveAnt(ant) {
    const world = this.world;
    const speed = this.config.speed;

    // Handle case where user painted a rock directly on top of this ant
    this._ejectIfTrapped(ant);

    const vx = Math.cos(ant.angle);
    const vy = Math.sin(ant.angle);
    const nx = ant.x + vx * speed;
    const ny = ant.y + vy * speed;

    if (!world.isBlocked(nx, ny)) {
      ant.x = nx;
      ant.y = ny;
      ant.legPhase += 0.42;
      return;
    }

    // Smooth boundary bounce first if hitting world edges
    let bounced = false;
    let newVx = vx;
    let newVy = vy;

    if (nx < 1 || nx >= world.width - 1) {
      newVx = -newVx;
      bounced = true;
    }
    if (ny < 1 || ny >= world.height - 1) {
      newVy = -newVy;
      bounced = true;
    }

    if (bounced) {
      const reflectedAngle = Math.atan2(newVy, newVx) + (this._rand() - 0.5) * 0.25;
      const rx = ant.x + Math.cos(reflectedAngle) * speed;
      const ry = ant.y + Math.sin(reflectedAngle) * speed;
      if (!world.isBlocked(rx, ry)) {
        ant.angle = normalizeAngle(reflectedAngle);
        ant.x = rx;
        ant.y = ry;
        ant.legPhase += 0.42;
        return;
      }
    }

    // Rock obstacle collision: reflect smoothly against local rock surface normal
    const normal = this._estimateWallNormal(nx, ny);
    if (normal) {
      const dot = vx * normal.x + vy * normal.y;
      if (dot < 0) {
        const rxv = vx - 2 * dot * normal.x;
        const ryv = vy - 2 * dot * normal.y;
        const reflAngle = Math.atan2(ryv, rxv) + (this._rand() - 0.5) * 0.32;
        const rx = ant.x + Math.cos(reflAngle) * speed;
        const ry = ant.y + Math.sin(reflAngle) * speed;
        if (!world.isBlocked(rx, ry)) {
          ant.angle = normalizeAngle(reflAngle);
          ant.x = rx;
          ant.y = ry;
          ant.legPhase += 0.42;
          return;
        }
      }
    }

    // Fallback: sweep candidate deflection angles symmetrically to escape corners cleanly
    const sign = this._rand() < 0.5 ? 1 : -1;
    const offsets = [0.65, -0.65, 1.25, -1.25, 1.9, -1.9, 2.55, -2.55, Math.PI];
    for (let i = 0; i < offsets.length; i++) {
      const candAngle = normalizeAngle(ant.angle + offsets[i] * sign);
      const cx = ant.x + Math.cos(candAngle) * speed;
      const cy = ant.y + Math.sin(candAngle) * speed;
      if (!world.isBlocked(cx, cy)) {
        ant.angle = candAngle;
        ant.x = cx;
        ant.y = cy;
        ant.legPhase += 0.42;
        return;
      }
    }

    // Tight pocket fallback: turn around in place
    ant.angle = normalizeAngle(ant.angle + Math.PI + (this._rand() - 0.5) * 0.5);
  }

  /**
   * Maintain a faint colony scent ring around the nest perimeter so returning ants
   * reliably sense the final steps home and outward gradients remain well-anchored.
   */
  _refreshNestScent() {
    const world = this.world;
    const r = world.nestRadius + this.config.nestAuraRadiusOffset;
    const samples = 20;
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * TWO_PI;
      const x = world.nestX + Math.cos(a) * r;
      const y = world.nestY + Math.sin(a) * r;
      world.depositPheromone('home', x, y, 0.55);
    }
  }

  /**
   * Execute one simulation tick for all ants + pheromone evolution.
   */
  step() {
    this.tickCount++;
    const world = this.world;
    const ants = this.ants;
    const decay = this.config.pheromoneDecayPerStep;
    const baseDeposit = this.config.depositBaseStrength;
    const minDeposit = this.config.minDepositStrength;

    if (this.deliveryPulse > 0) {
      this.deliveryPulse = Math.max(0, this.deliveryPulse - 0.04);
    }

    if (this.tickCount % 6 === 1) {
      this._refreshNestScent();
    }

    let searching = 0;
    let returning = 0;

    for (let i = 0; i < ants.length; i++) {
      const ant = ants[i];

      // 1) Deposit pheromone corresponding to current journey (gradient strongest near source)
      const depositVal = Math.max(minDeposit, ant.pheromoneStrength * baseDeposit);
      if (ant.state === ANT_SEARCHING) {
        world.depositPheromone('home', ant.x, ant.y, depositVal);
      } else {
        world.depositPheromone('food', ant.x, ant.y, depositVal);
      }

      // 2) 3-antenna sensing & steering
      this.steerAnt(ant);

      // 3) Advance position with smooth obstacle collision & avoidance
      this.moveAnt(ant);

      // Decay pheromone release strength with distance walked from source
      ant.stepsSinceAnchor++;
      ant.pheromoneStrength *= decay;
      if (ant.pheromoneStrength < minDeposit) {
        ant.pheromoneStrength = minDeposit;
      }

      // 4) State transitions: Food pickup vs Nest delivery
      if (ant.state === ANT_SEARCHING) {
        // Re-anchor home pheromone if searching ant passes back through nest
        if (world.isInsideNest(ant.x, ant.y, 0)) {
          ant.pheromoneStrength = 1.0;
          ant.stepsSinceAnchor = 0;
        } else {
          // Check if touching food -> take a visible bite & turn 180° immediately!
          const bite = world.takeFoodAt(ant.x, ant.y, 2);
          if (bite.consumed) {
            ant.state = ANT_RETURNING;
            ant.angle = normalizeAngle(ant.angle + Math.PI + (this._rand() - 0.5) * 0.18);
            ant.pheromoneStrength = 1.0;
            ant.stepsSinceAnchor = 0;
            // Immediate rich food-origin pheromone anchor
            world.depositPheromone('food', ant.x, ant.y, 1.0);
          }
        }
      } else {
        // RETURNING: check arrival at nest
        if (world.isInsideNest(ant.x, ant.y, 1)) {
          world.recordDelivery(1);
          this.deliveryPulse = 1.0;
          ant.state = ANT_SEARCHING;
          ant.angle = normalizeAngle(ant.angle + Math.PI + (this._rand() - 0.5) * 0.22);
          ant.pheromoneStrength = 1.0;
          ant.stepsSinceAnchor = 0;
          world.depositPheromone('home', ant.x, ant.y, 1.0);
        }
      }

      if (ant.state === ANT_SEARCHING) searching++;
      else returning++;
    }

    this.searchingCount = searching;
    this.returningCount = returning;

    // 5) Evolve bidirectional pheromones (diffuse periodically for glowing clouds + evaporate every step)
    const doDiffuse = this.tickCount % this.config.diffuseInterval === 0;
    world.stepPheromones(doDiffuse);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AntColony,
    ANT_SEARCHING,
    ANT_RETURNING,
    DEFAULT_COLONY_CONFIG,
    normalizeAngle,
  };
}
