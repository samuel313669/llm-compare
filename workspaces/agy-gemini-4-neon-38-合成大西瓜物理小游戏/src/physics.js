(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  class PhysicsWorld {
    constructor(callbacks) {
      this.callbacks = callbacks || {};
      this.bodies = [];
      this.nextId = 1;
      this.time = 0;
      this.dangerTimer = 0;
      this.dangerActive = false;
      this.dangerBodyIds = new Set();
      this.gameOverTriggered = false;
      this.mergeEnabled = true;
    }

    reset() {
      this.bodies = [];
      this.nextId = 1;
      this.time = 0;
      this.dangerTimer = 0;
      this.dangerActive = false;
      this.dangerBodyIds.clear();
      this.gameOverTriggered = false;
    }

    /**
     * Spawns a fruit rigid body inside the container bounds.
     */
    spawnFruit(level, x, y, opts) {
      const cfg = Suika.CONFIG;
      const def = Suika.FRUITS[level];
      const o = opts || {};
      const r = def.radius;
      const clampedX = clamp(x, cfg.WALL_LEFT + r, cfg.WALL_RIGHT - r);
      const clampedY = Math.min(y, cfg.FLOOR_Y - r);

      // Mass scales with area (r^2); solid disk moment of inertia I = 0.5 * m * r^2
      const mass = Math.max(1, (r * r) / 256);
      const inertia = 0.5 * mass * r * r;

      const body = {
        id: this.nextId++,
        level,
        x: clampedX,
        y: clampedY,
        prevX: clampedX,
        prevY: clampedY,
        vx: o.vx || 0,
        vy: o.vy || 0,
        angle: o.angle || 0,
        omega: o.omega || 0,
        r,
        mass,
        invMass: 1 / mass,
        inertia,
        invInertia: 1 / inertia,
        age: o.age || 0,
        merged: false,
        lastImpactTime: -1,
        // Visual animation properties (never alter physics collider radius)
        scaleAnim: o.fromMerge ? 0.001 : 0, // 0 = inactive, >0 advances 0..0.42s
        expr: o.expr || (level === Suika.FRUITS.length - 1 ? 'happy' : 'normal'),
        exprTimer: o.exprTimer || 0,
        blinkTimer: 1.8 + Math.random() * 3.5,
        blinkDuration: 0,
      };

      this.bodies.push(body);
      return body;
    }

    /**
     * Advances the physics simulation by one fixed step (default 1/60s)
     * using 8 substeps + position relaxation passes for rock-solid stacking.
     */
    step(dt) {
      const cfg = Suika.CONFIG;
      const stepDt = dt == null ? cfg.FIXED_DT : dt;
      const substeps = cfg.SUBSTEPS;
      const subDt = stepDt / substeps;
      const bodies = this.bodies;

      // Record frame start positions for calm-stack micro-jitter settling
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].prevX = bodies[i].x;
        bodies[i].prevY = bodies[i].y;
      }

      this.time += stepDt;

      for (let s = 0; s < substeps; s++) {
        this._substep(subDt, s);
      }

      // Per-frame timers, visual expression state, and calm resting deadzone
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        b.age += stepDt;

        // Advance jelly squash-and-stretch merge animation
        if (b.scaleAnim > 0) {
          b.scaleAnim += stepDt;
          if (b.scaleAnim >= 0.44) b.scaleAnim = 0;
        }

        // Advance expression timers & natural blinking
        if (b.exprTimer > 0) {
          b.exprTimer -= stepDt;
          if (b.exprTimer <= 0) {
            b.exprTimer = 0;
            b.expr = b.level === Suika.FRUITS.length - 1 ? 'happy' : 'normal';
          }
        } else {
          if (b.blinkDuration > 0) {
            b.blinkDuration -= stepDt;
          } else {
            b.blinkTimer -= stepDt;
            if (b.blinkTimer <= 0) {
              b.blinkDuration = 0.14;
              b.blinkTimer = 2.4 + Math.random() * 4.0;
            }
          }
        }

        // Reconcile phantom constraint velocity & settle deeply resting stacks cleanly
        const dxFrame = b.x - b.prevX;
        const dyFrame = b.y - b.prevY;
        const moved = Math.hypot(dxFrame, dyFrame);
        const actualSpeed = moved / stepDt;
        if (moved < 0.065 && actualSpeed < 4.0) {
          b.vx = (dxFrame / stepDt) * 0.5;
          b.vy = (dyFrame / stepDt) * 0.5;
          if (actualSpeed < 1.5) {
            b.vx = 0;
            b.vy = 0;
          }
          if (Math.abs(b.omega) < 0.6) {
            b.omega *= 0.6;
            if (Math.abs(b.omega) < 0.025) b.omega = 0;
          }
        }
      }

      this._evaluateDanger(stepDt);
    }

    _substep(subDt, substepIndex) {
      const cfg = Suika.CONFIG;
      const bodies = this.bodies;
      const count = bodies.length;
      if (count === 0) return;

      // 1. Integrate gravity, position & rotation
      for (let i = 0; i < count; i++) {
        const b = bodies[i];
        b.vy += cfg.GRAVITY * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.angle += b.omega * subDt;
      }

      // 2. Multi-iteration contact impulse + boundary solver
      // Running 2 impulse passes per substep propagates floor support cleanly up tall 30+ stacks
      const pendingMerges = [];
      const reverse = (substepIndex & 1) === 1;
      const start = reverse ? count - 1 : 0;
      const end = reverse ? -1 : count;
      const dir = reverse ? -1 : 1;

      for (let iter = 0; iter < 2; iter++) {
        for (let i = 0; i < count; i++) {
          if (!bodies[i].merged) this._resolveBoundaries(bodies[i], true);
        }

        for (let i = start; i !== end; i += dir) {
          const a = bodies[i];
          if (a.merged) continue;

          for (let j = i + dir; j !== end; j += dir) {
            const b = bodies[j];
            if (b.merged) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              if (this.mergeEnabled && a.level === b.level) {
                // Anti-triple-merge guard: mark both merged immediately before continuing!
                a.merged = true;
                b.merged = true;
                pendingMerges.push({
                  a,
                  b,
                  level: a.level,
                  x: (a.x + b.x) * 0.5,
                  y: (a.y + b.y) * 0.5,
                  vx: (a.vx + b.vx) * 0.24,
                  vy: (a.vy + b.vy) * 0.24,
                  omega: (a.omega + b.omega) * 0.25,
                });
                break; // `a` is now merged; stop testing `a` against further bodies
              }

              this._resolvePairImpulseAndPosition(a, b, dx, dy, distSq, minDist);
            }
          }
        }

        for (let i = 0; i < count; i++) {
          if (!bodies[i].merged) this._resolveBoundaries(bodies[i], true);
        }
      }

      // 3. Process all merges cleanly after pairwise scan
      if (pendingMerges.length > 0) {
        this._processMerges(pendingMerges);
      }

      // 4. Extra position-only relaxation passes to eliminate penetration & wall/floor clipping
      const activeBodies = this.bodies;
      const n = activeBodies.length;
      for (let pass = 0; pass < cfg.RELAX_PASSES; pass++) {
        for (let i = 0; i < n; i++) {
          const a = activeBodies[i];
          for (let j = i + 1; j < n; j++) {
            const b = activeBodies[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;
            if (distSq < minDist * minDist) {
              this._resolvePairPositionOnly(a, b, dx, dy, distSq, minDist);
            }
          }
          this._resolveBoundaries(a, false);
        }
      }

      // 6. Gentle linear & angular damping per substep
      for (let i = 0; i < n; i++) {
        const b = activeBodies[i];
        b.vx *= cfg.LINEAR_DAMPING;
        b.vy *= cfg.LINEAR_DAMPING;
        b.omega *= cfg.ANGULAR_DAMPING;
      }
    }

    _resolveBoundaries(b, applyImpulse) {
      const cfg = Suika.CONFIG;
      const mu = cfg.FRICTION_WALL;

      // Floor
      if (b.y + b.r > cfg.FLOOR_Y) {
        b.y = cfg.FLOOR_Y - b.r;
        if (applyImpulse && b.vy > 0) {
          const impactSpeed = b.vy;
          if (impactSpeed > 180 && this.time - b.lastImpactTime > 0.12) {
            b.lastImpactTime = this.time;
            if (this.callbacks.onImpact) {
              this.callbacks.onImpact({ body: b, speed: impactSpeed });
            }
          }
          const e = impactSpeed > cfg.RESTITUTION_THRESHOLD ? cfg.RESTITUTION : 0;
          const jn = (1 + e) * impactSpeed * b.mass;
          b.vy = -impactSpeed * e;

          // Floor contact at (0, +r): contact tangent speed along +x is vx - omega * r
          const vt = b.vx - b.omega * b.r;
          const invMassT = b.invMass + b.r * b.r * b.invInertia;
          const jt = clamp(-vt / invMassT, -mu * jn, mu * jn);
          b.vx += jt * b.invMass;
          b.omega -= jt * b.r * b.invInertia;
        } else if (!applyImpulse && b.vy > 0) {
          b.vy = 0;
        }
      }

      // Left wall
      if (b.x - b.r < cfg.WALL_LEFT) {
        b.x = cfg.WALL_LEFT + b.r;
        if (applyImpulse && b.vx < 0) {
          const impactSpeed = -b.vx;
          const e = impactSpeed > cfg.RESTITUTION_THRESHOLD ? cfg.RESTITUTION : 0;
          const jn = (1 + e) * impactSpeed * b.mass;
          b.vx = impactSpeed * e;

          // Left wall contact at (-r, 0): tangent speed along +y is vy - omega * r
          const vt = b.vy - b.omega * b.r;
          const invMassT = b.invMass + b.r * b.r * b.invInertia;
          const jt = clamp(-vt / invMassT, -mu * jn, mu * jn);
          b.vy += jt * b.invMass;
          b.omega -= jt * b.r * b.invInertia;
        } else if (!applyImpulse && b.vx < 0) {
          b.vx = 0;
        }
      }

      // Right wall
      if (b.x + b.r > cfg.WALL_RIGHT) {
        b.x = cfg.WALL_RIGHT - b.r;
        if (applyImpulse && b.vx > 0) {
          const impactSpeed = b.vx;
          const e = impactSpeed > cfg.RESTITUTION_THRESHOLD ? cfg.RESTITUTION : 0;
          const jn = (1 + e) * impactSpeed * b.mass;
          b.vx = -impactSpeed * e;

          // Right wall contact at (+r, 0): tangent speed along +y is vy + omega * r
          const vt = b.vy + b.omega * b.r;
          const invMassT = b.invMass + b.r * b.r * b.invInertia;
          const jt = clamp(-vt / invMassT, -mu * jn, mu * jn);
          b.vy += jt * b.invMass;
          b.omega += jt * b.r * b.invInertia;
        } else if (!applyImpulse && b.vx > 0) {
          b.vx = 0;
        }
      }
    }

    _resolvePairImpulseAndPosition(a, b, dx, dy, distSq, minDist) {
      const cfg = Suika.CONFIG;
      let dist = Math.sqrt(distSq);
      let nx, ny;

      if (dist < 1e-6) {
        const bias = a.id < b.id ? -1 : 1;
        nx = bias * 0.05;
        ny = -0.9987;
        dist = 0;
      } else {
        nx = dx / dist;
        ny = dy / dist;
      }

      const invMassSum = a.invMass + b.invMass;

      // Slop-stabilized positional separation
      const pen = minDist - dist;
      if (pen > cfg.POSITION_SLOP) {
        const corr = ((pen - cfg.POSITION_SLOP) / invMassSum) * cfg.POSITION_PERCENT;
        a.x -= nx * corr * a.invMass;
        a.y -= ny * corr * a.invMass;
        b.x += nx * corr * b.invMass;
        b.y += ny * corr * b.invMass;
      }

      // Relative velocity at contact point (including spin)
      const rAx = nx * a.r;
      const rAy = ny * a.r;
      const rBx = -nx * b.r;
      const rBy = -ny * b.r;

      const vAx = a.vx - a.omega * rAy;
      const vAy = a.vy + a.omega * rAx;
      const vBx = b.vx - b.omega * rBy;
      const vBy = b.vy + b.omega * rBx;

      const rvx = vBx - vAx;
      const rvy = vBy - vAy;
      const vn = rvx * nx + rvy * ny;

      if (vn < 0) {
        const impactSpeed = -vn;
        if (impactSpeed > 220 && this.time - Math.max(a.lastImpactTime, b.lastImpactTime) > 0.14) {
          a.lastImpactTime = this.time;
          b.lastImpactTime = this.time;
          if (this.callbacks.onImpact) {
            this.callbacks.onImpact({ body: a, other: b, speed: impactSpeed });
          }
        }

        const e = impactSpeed > cfg.RESTITUTION_THRESHOLD ? cfg.RESTITUTION : 0;
        const jn = (-(1 + e) * vn) / invMassSum;

        const jnx = jn * nx;
        const jny = jn * ny;
        a.vx -= jnx * a.invMass;
        a.vy -= jny * a.invMass;
        b.vx += jnx * b.invMass;
        b.vy += jny * b.invMass;

        // Tangential friction + realistic rolling angular impulse
        const tx = -ny;
        const ty = nx;
        const vt = rvx * tx + rvy * ty;
        const invMassT =
          invMassSum + a.r * a.r * a.invInertia + b.r * b.r * b.invInertia;
        const jt = clamp(-vt / invMassT, -cfg.FRICTION_PAIR * jn, cfg.FRICTION_PAIR * jn);

        const jtx = jt * tx;
        const jty = jt * ty;
        a.vx -= jtx * a.invMass;
        a.vy -= jty * a.invMass;
        b.vx += jtx * b.invMass;
        b.vy += jty * b.invMass;

        a.omega -= a.r * jt * a.invInertia;
        b.omega -= b.r * jt * b.invInertia;
      }
    }

    _resolvePairPositionOnly(a, b, dx, dy, distSq, minDist) {
      const cfg = Suika.CONFIG;
      let dist = Math.sqrt(distSq);
      let nx, ny;

      if (dist < 1e-6) {
        const bias = a.id < b.id ? -1 : 1;
        nx = bias * 0.05;
        ny = -0.9987;
        dist = 0;
      } else {
        nx = dx / dist;
        ny = dy / dist;
      }

      const pen = minDist - dist;
      if (pen <= cfg.POSITION_SLOP * 0.5) return;

      const invMassSum = a.invMass + b.invMass;
      const corr = ((pen - cfg.POSITION_SLOP * 0.5) / invMassSum) * 0.78;
      a.x -= nx * corr * a.invMass;
      a.y -= ny * corr * a.invMass;
      b.x += nx * corr * b.invMass;
      b.y += ny * corr * b.invMass;
    }

    _processMerges(pendingMerges) {
      const cfg = Suika.CONFIG;
      const maxIndex = Suika.FRUITS.length - 1;

      // Remove merged source bodies cleanly
      this.bodies = this.bodies.filter((b) => !b.merged);

      for (let i = 0; i < pendingMerges.length; i++) {
        const m = pendingMerges[i];

        if (m.level === maxIndex) {
          // Two Lv 11 Ultimate Watermelons met -> Ultimate Double-Watermelon Grand Slam!
          this._applyRadialPush(m.x, m.y, Suika.FRUITS[maxIndex].radius, 240, 155, null);
          if (this.callbacks.onMerge) {
            this.callbacks.onMerge({
              isGrandSlam: true,
              level: maxIndex,
              prevLevel: maxIndex,
              x: m.x,
              y: m.y,
              newFruit: null,
            });
          }
        } else {
          const nextLevel = m.level + 1;
          const nextDef = Suika.FRUITS[nextLevel];
          const nr = nextDef.radius;

          // Keep newly grown fruit cleanly inside walls & above floor (never wedged in wall!)
          const spawnX = clamp(m.x, cfg.WALL_LEFT + nr, cfg.WALL_RIGHT - nr);
          const spawnY = Math.min(m.y, cfg.FLOOR_Y - nr);

          const newFruit = this.spawnFruit(nextLevel, spawnX, spawnY, {
            vx: clamp(m.vx, -120, 120),
            vy: clamp(Math.min(m.vy, -36), -140, 80),
            omega: clamp(m.omega, -3, 3),
            age: 0,
            fromMerge: true,
            expr: nextLevel === maxIndex ? 'happy' : 'surprised',
            exprTimer: nextLevel === maxIndex ? 1.8 : 0.55,
          });

          // Gentle natural outward expansion push to part surrounding fruits smoothly
          this._applyRadialPush(spawnX, spawnY, nr, nr + 72, 78 + nr * 0.85, newFruit.id);

          if (this.callbacks.onMerge) {
            this.callbacks.onMerge({
              isGrandSlam: false,
              level: nextLevel,
              prevLevel: m.level,
              x: spawnX,
              y: spawnY,
              newFruit,
            });
          }
        }
      }
    }

    _applyRadialPush(cx, cy, sourceRadius, reach, baseStrength, excludeId) {
      const cfg = Suika.CONFIG;
      for (let i = 0; i < this.bodies.length; i++) {
        const other = this.bodies[i];
        if (other.id === excludeId) continue;

        const dx = other.x - cx;
        const dy = other.y - cy;
        const dist = Math.hypot(dx, dy);
        const maxDist = reach + other.r;

        if (dist < maxDist) {
          let nx, ny;
          if (dist < 1e-4) {
            nx = other.x < (cfg.WALL_LEFT + cfg.WALL_RIGHT) * 0.5 ? -0.5 : 0.5;
            ny = -0.866;
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          const falloff = 1 - dist / maxDist;
          const massFactor = clamp(Math.sqrt(sourceRadius / other.r), 0.5, 1.35);
          const impulseSpeed = clamp(baseStrength * falloff * massFactor, 0, 145);

          other.vx += nx * impulseSpeed;
          // Damp upward push slightly so neighbors don't catapult above the box
          other.vy += ny * impulseSpeed * (ny < 0 ? 0.62 : 0.9);
        }
      }
    }

    /**
     * Checks danger line rule:
     * Only fruits with age >= DANGER_GRACE_AGE (1.5s) whose top edge (y - r)
     * protrudes above DANGER_Y start the 3.0s flashing countdown warning.
     */
    _evaluateDanger(dt) {
      const cfg = Suika.CONFIG;
      this.dangerBodyIds.clear();

      if (this.gameOverTriggered) return;

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (b.age >= cfg.DANGER_GRACE_AGE && b.y - b.r < cfg.DANGER_Y) {
          this.dangerBodyIds.add(b.id);
        }
      }

      if (this.dangerBodyIds.size > 0) {
        this.dangerActive = true;
        this.dangerTimer += dt;
        if (this.dangerTimer >= cfg.DANGER_COUNTDOWN) {
          this.dangerTimer = cfg.DANGER_COUNTDOWN;
          this.gameOverTriggered = true;
          if (this.callbacks.onGameOver) {
            this.callbacks.onGameOver();
          }
        }
      } else {
        this.dangerActive = false;
        this.dangerTimer = 0;
      }
    }

    /**
     * Computes visual expression for a body at render time.
     */
    getVisualExpression(b) {
      if (this.dangerBodyIds.has(b.id)) return 'nervous';
      if (b.exprTimer > 0) return b.expr;
      if (b.blinkDuration > 0) return 'blink';
      return b.level === Suika.FRUITS.length - 1 ? 'happy' : 'normal';
    }

    /**
     * Computes elastic jelly squash-and-stretch (scaleX, scaleY) for a newly merged fruit.
     */
    getJellyScale(b) {
      if (!b.scaleAnim || b.scaleAnim <= 0) return { scaleX: 1, scaleY: 1 };
      const t = b.scaleAnim / 0.44; // 0..1
      // Damped harmonic bounce starting slightly compact -> pop overshoot -> settle
      const decay = Math.exp(-5.4 * t);
      const wave = Math.cos(t * Math.PI * 3.1);
      const pop = 1 - 0.38 * decay * wave;
      const squash = 0.16 * decay * Math.sin(t * Math.PI * 3.5);
      return {
        scaleX: clamp(pop + squash, 0.62, 1.24),
        scaleY: clamp(pop - squash, 0.62, 1.24),
      };
    }
  }

  Suika.PhysicsWorld = PhysicsWorld;
})(window);
