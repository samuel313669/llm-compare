/* Zero-dependency multi-substep 2D rigid-body circle physics engine for Suika Merge. */
(function (global) {
  'use strict';

  const MERGE_EPSILON = 0.35;
  const COINCIDENT_EPSILON = 1e-6;
  const SOLVER_ITERS = 3;
  const FLOOR_IMPACT_THRESHOLD = 95;
  const WALL_IMPACT_THRESHOLD = 95;
  const FRUIT_IMPACT_THRESHOLD = 110;
  const DANGER_HYSTERESIS_DURATION = 0.06;
  const ACCUMULATOR_EPSILON = 1e-9;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function resolveConfig(customConfig) {
    const base =
      global.SuikaConfig ||
      (typeof require === 'function' ? require('./fruits.js') : null);
    if (!base && !customConfig) {
      throw new Error('SuikaConfig must be loaded before SuikaPhysics.');
    }
    if (!customConfig) {
      return { config: base, physics: base.PHYSICS_CONFIG };
    }
    if (!base) {
      return { config: customConfig, physics: customConfig.PHYSICS_CONFIG };
    }
    const config = { ...base, ...customConfig };
    const physics = customConfig.PHYSICS_CONFIG
      ? { ...base.PHYSICS_CONFIG, ...customConfig.PHYSICS_CONFIG }
      : base.PHYSICS_CONFIG;
    config.PHYSICS_CONFIG = physics;
    return { config, physics };
  }

  function deterministicNormal(aId, bId) {
    return {
      nx: (aId + bId) % 2 === 0 ? 1 : -1,
      ny: 0,
    };
  }

  function clampBodySpeed(body, maxSpeed, maxAngularSpeed) {
    const speedSq = body.vx * body.vx + body.vy * body.vy;
    if (speedSq > maxSpeed * maxSpeed) {
      const scale = maxSpeed / Math.sqrt(speedSq);
      body.vx *= scale;
      body.vy *= scale;
    }
    if (body.angularVel > maxAngularSpeed) {
      body.angularVel = maxAngularSpeed;
    } else if (body.angularVel < -maxAngularSpeed) {
      body.angularVel = -maxAngularSpeed;
    }
  }

  function recordImpact(impactMap, key, impact) {
    const prev = impactMap.get(key);
    if (!prev || impact.speed > prev.speed) {
      impactMap.set(key, impact);
    }
  }

  function applyRadialPush(bodies, cx, cy, radius, maxSpeed, phys, skipBody) {
    if (radius <= 0 || maxSpeed <= 0) return;
    const radiusSq = radius * radius;
    for (let i = 0; i < bodies.length; i++) {
      const other = bodies[i];
      if (other === skipBody || other.merging) continue;
      let dx = other.x - cx;
      let dy = other.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq >= radiusSq) continue;

      const dist = Math.sqrt(distSq);
      if (dist < COINCIDENT_EPSILON) {
        dx = other.id % 2 === 0 ? 1 : -1;
        dy = -0.35;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy);
        dx *= inv;
        dy *= inv;
      } else {
        dx /= dist;
        dy /= dist;
      }

      const falloff = 1 - dist / radius;
      const speed = Math.min(maxSpeed, maxSpeed * falloff);
      other.vx += dx * speed;
      other.vy += dy * speed;
      clampBodySpeed(other, phys.maxSpeed, phys.maxAngularSpeed);
    }
  }

  function createEmptyEvents(overflowed) {
    return {
      merges: [],
      grandSlams: [],
      impacts: [],
      dangerTick: null,
      overflowed: Boolean(overflowed),
    };
  }

  class PhysicsWorld {
    constructor(customConfig) {
      const resolved = resolveConfig(customConfig);
      this.config = resolved.config;
      this.physics = resolved.physics;
      this.maxLevel = this.config.FRUITS.length;
      this.reset();
    }

    reset() {
      this.bodies = [];
      this.nextId = 1;
      this.accumulator = 0;
      this.dangerTimer = 0;
      this.dangerHysteresis = 0;
      this.overflowed = false;
      this.lastTickSecond = null;
    }

    clampDropX(level, x) {
      const def = this.config.getFruitDef(level);
      const r = def.radius;
      const safeX = Number.isFinite(x) ? x : this.config.BOX_WIDTH * 0.5;
      return clamp(safeX, r, this.config.BOX_WIDTH - r);
    }

    spawnBody(level, x, y, opts) {
      const def = this.config.getFruitDef(level);
      const r = def.radius;
      const mass = def.mass;
      const invMass = mass > 0 ? 1 / mass : 0;
      const inertia = 0.5 * mass * r * r;
      const invInertia = inertia > 0 ? 1 / inertia : 0;

      const options = opts || {};
      const safeX = Number.isFinite(x) ? x : this.config.BOX_WIDTH * 0.5;
      const safeY = Number.isFinite(y) ? y : this.config.SPAWN_Y;

      const body = {
        id: this.nextId++,
        level: def.level,
        x: clamp(safeX, r, this.config.BOX_WIDTH - r),
        y: Math.min(safeY, this.config.BOX_HEIGHT - r),
        vx: Number.isFinite(options.vx) ? options.vx : 0,
        vy: Number.isFinite(options.vy) ? options.vy : 0,
        r,
        mass,
        invMass,
        angle: Number.isFinite(options.angle) ? options.angle : 0,
        angularVel: Number.isFinite(options.angularVel) ? options.angularVel : 0,
        inertia,
        invInertia,
        age: Number.isFinite(options.age) ? options.age : 0,
        hasContact: Boolean(options.hasContact),
        landedTime: Number.isFinite(options.landedTime) ? options.landedTime : 0,
        inDanger: false,
        merging: false,
      };

      this.bodies.push(body);
      return body;
    }

    dropFruit(level, x) {
      return this.spawnBody(level, x, this.config.SPAWN_Y, {
        vx: 0,
        vy: 0,
        age: 0,
        hasContact: false,
        landedTime: 0,
      });
    }

    predictDropY(level, x) {
      const def = this.config.getFruitDef(level);
      const r = def.radius;
      const cx = this.clampDropX(def.level, x);
      let bestY = this.config.BOX_HEIGHT - r;

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (b.merging) continue;
        const dx = cx - b.x;
        const rSum = r + b.r;
        if (Math.abs(dx) < rSum) {
          const dy = Math.sqrt(Math.max(0, rSum * rSum - dx * dx));
          const candidateY = b.y - dy;
          if (candidateY < bestY) {
            bestY = candidateY;
          }
        }
      }

      return bestY;
    }

    step(dt) {
      const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 0;
      const fixedDt = this.physics.fixedDt;
      const mergedEvents = createEmptyEvents(this.overflowed);

      this.accumulator += safeDt;

      while (this.accumulator + ACCUMULATOR_EPSILON >= fixedDt) {
        this.accumulator = Math.max(0, this.accumulator - fixedDt);
        const stepEvents = this.stepFixed(fixedDt);

        if (stepEvents.merges.length > 0) {
          for (let i = 0; i < stepEvents.merges.length; i++) {
            mergedEvents.merges.push(stepEvents.merges[i]);
          }
        }
        if (stepEvents.grandSlams.length > 0) {
          for (let i = 0; i < stepEvents.grandSlams.length; i++) {
            mergedEvents.grandSlams.push(stepEvents.grandSlams[i]);
          }
        }
        if (stepEvents.impacts.length > 0) {
          for (let i = 0; i < stepEvents.impacts.length; i++) {
            mergedEvents.impacts.push(stepEvents.impacts[i]);
          }
        }
        if (stepEvents.dangerTick !== null) {
          mergedEvents.dangerTick = stepEvents.dangerTick;
        }
        if (stepEvents.overflowed) {
          mergedEvents.overflowed = true;
        }
      }

      mergedEvents.overflowed = this.overflowed;
      return mergedEvents;
    }

    stepFixed(dt) {
      const phys = this.physics;
      const cfg = this.config;
      const boxW = cfg.BOX_WIDTH;
      const boxH = cfg.BOX_HEIGHT;
      const substeps = phys.substeps;
      const subDt = dt / substeps;
      const linearDamp = Math.max(0, 1 - phys.linearDamping * subDt);
      const angularDamp = Math.max(0, 1 - phys.angularDamping * subDt);

      const events = createEmptyEvents(this.overflowed);
      const mergeQueue = [];
      const impactMap = new Map();

      // 1. Multi-substep rigid-body integration and collision resolution.
      for (let s = 0; s < substeps; s++) {
        const count = this.bodies.length;

        // 1a. Gravity, mild air damping, semi-implicit Euler integration, speed clamp.
        for (let i = 0; i < count; i++) {
          const b = this.bodies[i];
          b.vy += phys.gravity * subDt;
          b.vx *= linearDamp;
          b.vy *= linearDamp;
          b.angularVel *= angularDamp;
          clampBodySpeed(b, phys.maxSpeed, phys.maxAngularSpeed);

          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
          b.angle += b.angularVel * subDt;
        }

        // 1b. Multi-iteration constraint solver (circles then walls/floor)
        // so floor reaction forces propagate cleanly up tall stacks with minimal residual speed.
        for (let it = 0; it < SOLVER_ITERS; it++) {
          if ((s + it) % 2 === 0) {
            for (let i = 0; i < count; i++) {
              const a = this.bodies[i];
              for (let j = i + 1; j < count; j++) {
                this._resolveCirclePair(a, this.bodies[j], phys, mergeQueue, impactMap);
              }
            }
          } else {
            for (let i = count - 2; i >= 0; i--) {
              const a = this.bodies[i];
              for (let j = count - 1; j > i; j--) {
                this._resolveCirclePair(a, this.bodies[j], phys, mergeQueue, impactMap);
              }
            }
          }

          // Floor and side-wall collisions (no ceiling so overflow works naturally).
          for (let i = 0; i < count; i++) {
            this._resolveWallCollisions(this.bodies[i], boxW, boxH, phys, impactMap);
          }
        }
      }

      if (impactMap.size > 0) {
        impactMap.forEach((impact) => {
          events.impacts.push(impact);
        });
      }

      // 2. Process queued merges cleanly after substeps.
      if (mergeQueue.length > 0) {
        this._processMerges(mergeQueue, events, phys, cfg);
      }

      // 3. Extra position-only relaxation passes with hard wall/floor clamp.
      const positionPasses = phys.positionPasses;
      for (let p = 0; p < positionPasses; p++) {
        const count = this.bodies.length;
        if (p % 2 === 0) {
          for (let i = 0; i < count; i++) {
            const a = this.bodies[i];
            for (let j = i + 1; j < count; j++) {
              this._relaxCirclePair(a, this.bodies[j], phys);
            }
          }
        } else {
          for (let i = count - 2; i >= 0; i--) {
            const a = this.bodies[i];
            for (let j = count - 1; j > i; j--) {
              this._relaxCirclePair(a, this.bodies[j], phys);
            }
          }
        }

        for (let i = 0; i < count; i++) {
          const b = this.bodies[i];
          if (b.x < b.r) b.x = b.r;
          else if (b.x > boxW - b.r) b.x = boxW - b.r;
          if (b.y > boxH - b.r) {
            b.y = boxH - b.r;
            b.hasContact = true;
          }
        }
      }

      // 4. Calm stabilization to prevent micro-jitter in resting stacks.
      const sleepLinSq = phys.sleepLinearSpeed * phys.sleepLinearSpeed;
      const sleepAng = phys.sleepAngularSpeed;
      const sleepDamp = phys.sleepDampFactor;
      const settleGrace = cfg.SETTLE_GRACE;
      const dangerThresholdY = cfg.DANGER_Y - 1;
      let anyInDanger = false;

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (b.hasContact) {
          const speedSq = b.vx * b.vx + b.vy * b.vy;
          if (speedSq < sleepLinSq && Math.abs(b.angularVel) < sleepAng) {
            b.vx *= sleepDamp;
            b.vy *= sleepDamp;
            b.angularVel *= sleepDamp;
          }
        }

        // 5. Update age, landedTime, and per-body danger flag.
        b.age += dt;
        if (b.hasContact) {
          b.landedTime += dt;
        }
        b.inDanger =
          b.landedTime >= settleGrace &&
          b.age >= settleGrace &&
          b.y - b.r < dangerThresholdY;

        if (b.inDanger) {
          anyInDanger = true;
        }
      }

      // 6. Danger timer with brief hysteresis to prevent single-frame flicker.
      const dangerDuration = cfg.DANGER_DURATION;
      if (anyInDanger) {
        this.dangerHysteresis = 0;
        this.dangerTimer = Math.min(dangerDuration, this.dangerTimer + dt);
        const remaining = dangerDuration - this.dangerTimer;
        if (remaining > 0) {
          const remainingSec = Math.ceil(remaining);
          if (this.lastTickSecond === null || remainingSec < this.lastTickSecond) {
            this.lastTickSecond = remainingSec;
            events.dangerTick = remainingSec;
          }
        }
        if (this.dangerTimer >= dangerDuration) {
          this.overflowed = true;
        }
      } else if (this.dangerTimer > 0) {
        this.dangerHysteresis += dt;
        if (this.dangerHysteresis >= DANGER_HYSTERESIS_DURATION) {
          this.dangerTimer = 0;
          this.dangerHysteresis = 0;
          this.lastTickSecond = null;
        }
      } else {
        this.dangerHysteresis = 0;
        this.lastTickSecond = null;
      }

      events.overflowed = this.overflowed;
      return events;
    }

    _resolveWallCollisions(b, boxW, boxH, phys, impactMap) {
      const r = b.r;
      const invMassEffT = b.invMass + r * r * b.invInertia;

      // Floor collision (marks hasContact = true).
      if (b.y + r > boxH) {
        b.y = boxH - r;
        b.hasContact = true;
        const vn = b.vy;
        if (vn > 0) {
          if (vn > FLOOR_IMPACT_THRESHOLD) {
            recordImpact(impactMap, 'fl:' + b.id, {
              type: 'floor',
              bodyId: b.id,
              level: b.level,
              x: b.x,
              y: boxH,
              speed: vn,
              nx: 0,
              ny: -1,
            });
          }
          const e = vn > phys.restitutionThreshold ? phys.restitution : 0;
          const jn = (1 + e) * vn * b.mass;
          b.vy -= jn * b.invMass;

          // Contact offset (0, +r), tangent (1, 0): vt = vx - omega * r.
          const vt = b.vx - b.angularVel * r;
          const maxFriction = phys.wallFriction * jn;
          const jt = clamp(-vt / invMassEffT, -maxFriction, maxFriction);
          b.vx += jt * b.invMass;
          b.angularVel -= jt * r * b.invInertia;
        }
      }

      // Left wall collision (does NOT set hasContact so falling grazes don't count as landed).
      if (b.x - r < 0) {
        b.x = r;
        const vn = -b.vx;
        if (vn > 0) {
          if (vn > WALL_IMPACT_THRESHOLD) {
            recordImpact(impactMap, 'w:' + b.id, {
              type: 'wall',
              bodyId: b.id,
              level: b.level,
              x: 0,
              y: b.y,
              speed: vn,
              nx: 1,
              ny: 0,
            });
          }
          const e = vn > phys.restitutionThreshold ? phys.restitution : 0;
          const jn = (1 + e) * vn * b.mass;
          b.vx += jn * b.invMass;

          // Contact offset (-r, 0), tangent (0, 1): vt = vy - omega * r.
          const vt = b.vy - b.angularVel * r;
          const maxFriction = phys.wallFriction * jn;
          const jt = clamp(-vt / invMassEffT, -maxFriction, maxFriction);
          b.vy += jt * b.invMass;
          b.angularVel -= jt * r * b.invInertia;
        }
      } else if (b.x + r > boxW) {
        // Right wall collision (does NOT set hasContact).
        b.x = boxW - r;
        const vn = b.vx;
        if (vn > 0) {
          if (vn > WALL_IMPACT_THRESHOLD) {
            recordImpact(impactMap, 'w:' + b.id, {
              type: 'wall',
              bodyId: b.id,
              level: b.level,
              x: boxW,
              y: b.y,
              speed: vn,
              nx: -1,
              ny: 0,
            });
          }
          const e = vn > phys.restitutionThreshold ? phys.restitution : 0;
          const jn = (1 + e) * vn * b.mass;
          b.vx -= jn * b.invMass;

          // Contact offset (+r, 0), tangent (0, 1): vt = vy + omega * r.
          const vt = b.vy + b.angularVel * r;
          const maxFriction = phys.wallFriction * jn;
          const jt = clamp(-vt / invMassEffT, -maxFriction, maxFriction);
          b.vy += jt * b.invMass;
          b.angularVel += jt * r * b.invInertia;
        }
      }
    }

    _resolveCirclePair(a, b, phys, mergeQueue, impactMap) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      const rSum = a.r + b.r;
      const mergeDist = rSum + MERGE_EPSILON;

      if (distSq > mergeDist * mergeDist) return;

      const dist = Math.sqrt(distSq);

      // Immediate merge flagging prevents triple-contact simultaneous duplicate merges.
      if (!a.merging && !b.merging && a.level === b.level && dist <= mergeDist) {
        a.merging = true;
        b.merging = true;
        mergeQueue.push({
          a,
          b,
          mx: (a.x + b.x) * 0.5,
          my: (a.y + b.y) * 0.5,
        });
        return;
      }

      if (dist >= rSum) return;

      let nx;
      let ny;
      if (dist < COINCIDENT_EPSILON) {
        const fallback = deterministicNormal(a.id, b.id);
        nx = fallback.nx;
        ny = fallback.ny;
      } else {
        nx = dx / dist;
        ny = dy / dist;
      }

      const invMassSum = a.invMass + b.invMass;
      if (invMassSum <= 0) return;

      // Position overlap correction weighted by inverse mass.
      const overlap = rSum - dist;
      const corrMag =
        (Math.max(overlap - phys.slop, 0) / invMassSum) * phys.correctionFactor;
      if (corrMag > 0) {
        const cx = nx * corrMag;
        const cy = ny * corrMag;
        a.x -= cx * a.invMass;
        a.y -= cy * a.invMass;
        b.x += cx * b.invMass;
        b.y += cy * b.invMass;
      }

      a.hasContact = true;
      b.hasContact = true;

      // Relative velocity impulse with Coulomb tangential friction coupled to angularVel.
      const tx = -ny;
      const ty = nx;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      if (velAlongNormal < 0) {
        const approachSpeed = -velAlongNormal;
        if (approachSpeed > FRUIT_IMPACT_THRESHOLD) {
          const minId = a.id < b.id ? a.id : b.id;
          const maxId = a.id < b.id ? b.id : a.id;
          recordImpact(impactMap, 'f:' + minId + ':' + maxId, {
            type: 'fruit',
            aId: a.id,
            bId: b.id,
            bodyId: a.id,
            level: a.level > b.level ? a.level : b.level,
            x: a.x + nx * a.r,
            y: a.y + ny * a.r,
            speed: approachSpeed,
            nx,
            ny,
          });
        }

        const e = approachSpeed > phys.restitutionThreshold ? phys.restitution : 0;
        const jn = (-(1 + e) * velAlongNormal) / invMassSum;
        const jnx = jn * nx;
        const jny = jn * ny;
        a.vx -= jnx * a.invMass;
        a.vy -= jny * a.invMass;
        b.vx += jnx * b.invMass;
        b.vy += jny * b.invMass;

        // Tangent contact velocity: (vb - va)·t - omegaB*rB - omegaA*rA.
        const vt = rvx * tx + rvy * ty - b.angularVel * b.r - a.angularVel * a.r;
        const invMassEffT =
          invMassSum + a.r * a.r * a.invInertia + b.r * b.r * b.invInertia;
        const maxFriction = phys.fruitFriction * jn;
        const jt = clamp(-vt / invMassEffT, -maxFriction, maxFriction);
        const jtx = jt * tx;
        const jty = jt * ty;
        a.vx -= jtx * a.invMass;
        a.vy -= jty * a.invMass;
        b.vx += jtx * b.invMass;
        b.vy += jty * b.invMass;
        a.angularVel -= jt * a.r * a.invInertia;
        b.angularVel -= jt * b.r * b.invInertia;
      }
    }

    _relaxCirclePair(a, b, phys) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      const rSum = a.r + b.r;
      if (distSq >= rSum * rSum) return;

      const dist = Math.sqrt(distSq);
      let nx;
      let ny;
      if (dist < COINCIDENT_EPSILON) {
        const fallback = deterministicNormal(a.id, b.id);
        nx = fallback.nx;
        ny = fallback.ny;
      } else {
        nx = dx / dist;
        ny = dy / dist;
      }

      const invMassSum = a.invMass + b.invMass;
      if (invMassSum <= 0) return;

      const overlap = rSum - dist;
      const corrMag =
        (Math.max(overlap - phys.slop, 0) / invMassSum) * phys.correctionFactor;
      if (corrMag > 0) {
        const cx = nx * corrMag;
        const cy = ny * corrMag;
        a.x -= cx * a.invMass;
        a.y -= cy * a.invMass;
        b.x += cx * b.invMass;
        b.y += cy * b.invMass;
      }

      a.hasContact = true;
      b.hasContact = true;
    }

    _processMerges(mergeQueue, events, phys, cfg) {
      const surviving = [];
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (!b.merging) surviving.push(b);
      }
      this.bodies = surviving;

      for (let i = 0; i < mergeQueue.length; i++) {
        const { a, b, mx, my } = mergeQueue[i];
        const level = a.level;

        if (level < this.maxLevel) {
          const newLevel = level + 1;
          const newDef = cfg.getFruitDef(newLevel);
          const newR = newDef.radius;
          const spawnX = clamp(mx, newR, cfg.BOX_WIDTH - newR);
          const spawnY = Math.min(my, cfg.BOX_HEIGHT - newR);
          const inheritedVx = (a.vx + b.vx) * 0.25;
          const inheritedVy = (a.vy + b.vy) * 0.25 - 35;

          const merged = this.spawnBody(newLevel, spawnX, spawnY, {
            vx: inheritedVx,
            vy: inheritedVy,
            angle: 0,
            angularVel: 0,
            age: 0,
            hasContact: false,
            landedTime: 0,
          });
          clampBodySpeed(merged, phys.maxSpeed, phys.maxAngularSpeed);

          applyRadialPush(
            this.bodies,
            merged.x,
            merged.y,
            newR * phys.mergePushRadiusMult,
            phys.mergePushMaxSpeed,
            phys,
            merged
          );

          events.merges.push({
            id: merged.id,
            level,
            newLevel,
            x: merged.x,
            y: merged.y,
            aId: a.id,
            bId: b.id,
            radius: newR,
            isGrandSlam: false,
          });
        } else {
          // Level 11 + Level 11 Grand Slam: vanish with radial shockwave.
          applyRadialPush(
            this.bodies,
            mx,
            my,
            phys.grandSlamPushRadius,
            phys.grandSlamPushSpeed,
            phys,
            null
          );

          events.grandSlams.push({
            x: mx,
            y: my,
            aId: a.id,
            bId: b.id,
            baseScore: cfg.GRAND_SLAM_BASE_SCORE,
          });
        }
      }
    }

    getState() {
      const dangerFruits = [];
      for (let i = 0; i < this.bodies.length; i++) {
        if (this.bodies[i].inDanger) {
          dangerFruits.push(this.bodies[i]);
        }
      }
      const dangerDuration = this.config.DANGER_DURATION;
      return {
        bodies: this.bodies,
        dangerTimer: this.dangerTimer,
        dangerActive: this.dangerTimer > 0,
        dangerProgress: dangerDuration > 0 ? this.dangerTimer / dangerDuration : 0,
        dangerFruits,
        overflowed: this.overflowed,
      };
    }
  }

  const api = { PhysicsWorld };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.SuikaPhysics = api;
})(typeof window !== 'undefined' ? window : globalThis);
