// ============================================================================
// Pro 8-Ball Pool — Rigorous Multi-Substep 2D Billiard Physics Engine
// Zero external libraries · Equal-mass elastic collisions · Anti-stick separation
// ============================================================================

class PoolPhysics {
  constructor() {
    this.accumulator = 0;
    this.lastSubstepCount = PHYSICS_CONFIG.BASE_SUBSTEPS;
  }

  /**
   * Checks whether any ball is currently moving or mid-pocket-drop animation.
   */
  isAnyBallMoving(balls) {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state === 'pocketing') return true;
      if (b.state === 'active' && (b.vx !== 0 || b.vy !== 0)) return true;
    }
    return false;
  }

  /**
   * Computes total kinetic energy of all active balls (useful for conservation tests).
   */
  totalKineticEnergy(balls) {
    let ke = 0;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state === 'active') {
        ke += 0.5 * (b.vx * b.vx + b.vy * b.vy);
      }
    }
    return ke;
  }

  /**
   * Advances simulation by dt seconds using fixed-timestep + adaptive multi-substeps.
   * Returns aggregated frame events for audio synthesis & 8-ball rule resolution.
   */
  stepFrame(balls, dt, shotTracker) {
    const events = {
      ballBallCollisions: [],
      cushionCollisions: [],
      pocketEvents: [],
    };
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.accumulator += clampedDt;

    const fixedDt = PHYSICS_CONFIG.FIXED_DT;
    let steps = 0;
    while (this.accumulator >= fixedDt && steps < 4) {
      this.stepFixed(balls, fixedDt, events, shotTracker);
      this.accumulator -= fixedDt;
      steps++;
    }
    return events;
  }

  /**
   * Executes one exact fixed frame (default 1/60s) split into >= 12 sub-steps.
   * Can also be called directly in deterministic physics unit tests.
   */
  stepFixed(balls, dt, events, shotTracker) {
    const out = events || {
      ballBallCollisions: [],
      cushionCollisions: [],
      pocketEvents: [],
    };

    // Determine adaptive substep count (>= BASE_SUBSTEPS = 12) to guarantee no tunneling
    let maxSpeed = 0;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state === 'active') {
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > maxSpeed) maxSpeed = spd;
      }
    }

    const maxStepDist = TABLE.BALL_RADIUS * 0.22;
    const needed = Math.ceil((maxSpeed * dt) / maxStepDist);
    const substeps = Math.max(
      PHYSICS_CONFIG.BASE_SUBSTEPS,
      Math.min(PHYSICS_CONFIG.MAX_SUBSTEPS, needed)
    );
    this.lastSubstepCount = substeps;
    const sdt = dt / substeps;

    // Deduplication maps per fixed frame so audio receives clean distinct impacts
    const pairImpactMap = new Map();
    const cushionImpactMap = new Map();

    for (let s = 0; s < substeps; s++) {
      // 1. Integrate active ball positions & visual rolling
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.state !== 'active') continue;
        if (b.vx === 0 && b.vy === 0) continue;

        const dx = b.vx * sdt;
        const dy = b.vy * sdt;
        b.x += dx;
        b.y += dy;

        // Smooth visual rolling cues (keeps numbers cleanly readable while showing spin)
        const distMoved = Math.hypot(dx, dy);
        if (distMoved > 1e-4) {
          b.stripeAngle = (b.stripeAngle + (dx * 0.018 - dy * 0.012)) % (Math.PI * 2);
          // Subtle bounded rolling parallax for number medallion / cue dot
          const nextRx = (b.rollOffsetX || 0) + (dx / b.r) * 0.35;
          const nextRy = (b.rollOffsetY || 0) + (dy / b.r) * 0.35;
          const mag = Math.hypot(nextRx, nextRy);
          if (mag > 0.72) {
            // Smooth wrap across sphere horizon so cue dot / medallion continuously tumbles
            b.rollOffsetX = -nextRx * 0.65;
            b.rollOffsetY = -nextRy * 0.65;
          } else {
            b.rollOffsetX = nextRx;
            b.rollOffsetY = nextRy;
          }
        }
      }

      // 2. Check pocket capture & gentle lip gravity near pocket throats
      this.checkPocketCaptures(balls, sdt, out, shotTracker);

      // 3. Multi-pass collision resolution (ball-ball + cushion/jaw) for tight rack stability
      const maxPasses = 3;
      for (let pass = 0; pass < maxPasses; pass++) {
        let hadCollision = false;

        // 3a. Equal-mass 2D elastic ball-ball collisions with immediate overlap separation
        if (this.resolveBallBallCollisions(balls, pairImpactMap, shotTracker)) {
          hadCollision = true;
        }

        // 3b. Cushion rails & angled pocket jaw collisions
        if (this.resolveCushionCollisions(balls, cushionImpactMap)) {
          hadCollision = true;
        }

        if (!hadCollision) break;
      }

      // 4. Re-check pocket capture after collision deflections (e.g., jaw deflection into hole)
      this.checkPocketCaptures(balls, sdt, out, shotTracker);

      // 5. Apply realistic felt rolling deceleration & low-speed static friction threshold
      this.applyFeltFriction(balls, sdt);
    }

    // 6. Update pocketing drop animations (smooth shrink & spiral into chute)
    this.updatePocketingBalls(balls, dt);

    // Flush aggregated collision events for audio
    pairImpactMap.forEach((ev) => out.ballBallCollisions.push(ev));
    cushionImpactMap.forEach((ev) => out.cushionCollisions.push(ev));

    return out;
  }

  /**
   * Resolves all active ball-ball overlaps and approaching normal impulses.
   * Uses exact normal-velocity exchange along line-of-centers and immediate positional separation.
   */
  resolveBallBallCollisions(balls, pairImpactMap, shotTracker) {
    const n = balls.length;
    const e = PHYSICS_CONFIG.RESTITUTION_BALL;
    let collided = false;

    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.state !== 'active') continue;

      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.state !== 'active') continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          collided = true;
          let dist = Math.sqrt(distSq);
          let nx, ny;
          if (dist < 1e-7) {
            // Degenerate coincidence guard
            nx = 1;
            ny = 0;
            dist = 0;
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          // Immediate symmetric positional separation (eliminates overlap & sticking)
          const overlap = minDist - dist;
          const sep = overlap * 0.5 + 1e-4;
          a.x -= nx * sep;
          a.y -= ny * sep;
          b.x += nx * sep;
          b.y += ny * sep;

          // Relative velocity of B with respect to A along line-of-centers normal
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;

          // Record first object ball contacted by the cue ball during this shot
          if (shotTracker && shotTracker.firstCueContact === null) {
            if (a.id === 0 && b.id !== 0) shotTracker.firstCueContact = b.id;
            else if (b.id === 0 && a.id !== 0) shotTracker.firstCueContact = a.id;
          }

          // Only apply elastic impulse when balls are approaching (vn < 0)
          if (vn < 0) {
            // Equal-mass 2D elastic collision normal impulse: j = -(1 + e) * vn / 2
            const jImp = -(1 + e) * vn * 0.5;
            const ix = jImp * nx;
            const iy = jImp * ny;
            a.vx -= ix;
            a.vy -= iy;
            b.vx += ix;
            b.vy += iy;

            const impactSpeed = -vn;
            if (impactSpeed > 10) {
              const key = a.id < b.id ? (a.id * 32 + b.id) : (b.id * 32 + a.id);
              const prev = pairImpactMap.get(key);
              if (!prev || impactSpeed > prev.speed) {
                pairImpactMap.set(key, {
                  a: a.id,
                  b: b.id,
                  speed: impactSpeed,
                  x: (a.x + b.x) * 0.5,
                  y: (a.y + b.y) * 0.5,
                });
              }
            }
          }
        }
      }
    }
    return collided;
  }

  /**
   * Resolves collisions against the 6 main wooden cushions and 12 angled pocket jaws.
   * Segment endpoints naturally act as rounded cushion knuckles at pocket mouths.
   */
  resolveCushionCollisions(balls, cushionImpactMap) {
    const segs = TABLE.CUSHION_SEGMENTS;
    const eRail = PHYSICS_CONFIG.RESTITUTION_CUSHION;
    const eJaw = PHYSICS_CONFIG.RESTITUTION_JAW;
    let collided = false;

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state !== 'active') continue;
      const r = b.r;
      const rSq = r * r;

      for (let s = 0; s < segs.length; s++) {
        const seg = segs[s];
        const lenSq = seg.len * seg.len;
        let t = ((b.x - seg.x1) * seg.dx + (b.y - seg.y1) * seg.dy) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;

        const cx = seg.x1 + t * seg.dx;
        const cy = seg.y1 + t * seg.dy;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const distSq = dx * dx + dy * dy;

        if (distSq < rSq) {
          collided = true;
          const dist = Math.sqrt(distSq);
          let nx, ny;

          if (dist > 1e-6) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            // Fallback normal pointing toward table center
            const toMidX = TABLE.MID_X - cx;
            const toMidY = TABLE.MID_Y - cy;
            const mLen = Math.hypot(toMidX, toMidY) || 1;
            nx = toMidX / mLen;
            ny = toMidY / mLen;
          }

          // For main interior rail segments (not endpoints), guarantee normal faces inward
          if (!seg.isJaw && t > 0.001 && t < 0.999) {
            if (Math.abs(seg.dy) < 1e-3) {
              nx = 0;
              ny = seg.y1 < TABLE.MID_Y ? 1 : -1;
            } else if (Math.abs(seg.dx) < 1e-3) {
              nx = seg.x1 < TABLE.MID_X ? 1 : -1;
              ny = 0;
            }
          }

          // Separate penetration immediately
          const pen = r - dist + 1e-4;
          b.x += nx * pen;
          b.y += ny * pen;

          // Reflect normal velocity if moving into cushion
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const isKnuckle = seg.isJaw || t <= 0.001 || t >= 0.999;
            const rest = isKnuckle ? eJaw : eRail;
            const jImp = -(1 + rest) * vn;
            b.vx += jImp * nx;
            b.vy += jImp * ny;

            // Subtle cloth/rubber tangential spin damping on rail contact
            const tx = -ny;
            const ty = nx;
            const vt = b.vx * tx + b.vy * ty;
            b.vx -= vt * 0.02 * tx;
            b.vy -= vt * 0.02 * ty;

            const impactSpeed = -vn;
            if (impactSpeed > 14) {
              const prev = cushionImpactMap.get(b.id);
              if (!prev || impactSpeed > prev.speed) {
                cushionImpactMap.set(b.id, {
                  ballId: b.id,
                  speed: impactSpeed,
                  isJaw: isKnuckle,
                  x: cx,
                  y: cy,
                });
              }
            }
          }
        }
      }
    }
    return collided;
  }

  /**
   * Checks whether any active ball has crossed a pocket's capture arc (or is hanging
   * over the slate drop-off lip) and initiates its smooth drop-into-pocket animation.
   */
  checkPocketCaptures(balls, sdt, out, shotTracker) {
    const pockets = TABLE.POCKETS;
    const outerLeft = TABLE.PLAY_LEFT - 24;
    const outerRight = TABLE.PLAY_RIGHT + 24;
    const outerTop = TABLE.PLAY_TOP - 24;
    const outerBottom = TABLE.PLAY_BOTTOM + 24;

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state !== 'active') continue;

      let capturedPocket = null;
      let nearestPocket = null;
      let nearestDist = Infinity;

      for (let p = 0; p < pockets.length; p++) {
        const pk = pockets[p];
        const dx = pk.x - b.x;
        const dy = pk.y - b.y;
        const dist = Math.hypot(dx, dy);

        if (dist < nearestDist) {
          nearestDist = dist;
          nearestPocket = pk;
        }

        if (dist <= pk.captureR) {
          capturedPocket = pk;
          break;
        }

        // Subtle beveled slate lip gravity when ball center crosses cushion line into throat
        if (dist < pk.captureR + 7.5 && dist > 1e-4) {
          const inThroat =
            b.x < TABLE.PLAY_LEFT + 6 ||
            b.x > TABLE.PLAY_RIGHT - 6 ||
            b.y < TABLE.PLAY_TOP + 6 ||
            b.y > TABLE.PLAY_BOTTOM - 6;
          if (inThroat) {
            const pull = 520 * sdt;
            b.vx += (dx / dist) * pull;
            b.vy += (dy / dist) * pull;
          }
        }
      }

      // Absolute boundary fail-safe: if somehow pushed deep into a pocket chute past rail
      if (!capturedPocket && (b.x < outerLeft || b.x > outerRight || b.y < outerTop || b.y > outerBottom)) {
        capturedPocket = nearestPocket;
      }

      if (capturedPocket) {
        const entrySpeed = Math.hypot(b.vx, b.vy);
        b.state = 'pocketing';
        b.pocketId = capturedPocket.id;
        b.pocketProgress = 0;
        b.pocketStartX = b.x;
        b.pocketStartY = b.y;
        b.vx *= 0.25;
        b.vy *= 0.25;

        const ev = {
          ballId: b.id,
          pocketId: capturedPocket.id,
          speed: entrySpeed,
        };
        out.pocketEvents.push(ev);
        if (shotTracker && shotTracker.pocketedBalls) {
          shotTracker.pocketedBalls.push(b.id);
        }
      }
    }
  }

  /**
   * Applies smooth baize felt rolling resistance + crisp low-speed static friction stop.
   */
  applyFeltFriction(balls, sdt) {
    const decel = PHYSICS_CONFIG.COULOMB_DECEL;
    const dragFactor = Math.exp(-PHYSICS_CONFIG.VISCOUS_DRAG * sdt);
    const stopSpeed = PHYSICS_CONFIG.STOP_SPEED;

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state !== 'active') continue;
      if (b.vx === 0 && b.vy === 0) continue;

      const speed = Math.hypot(b.vx, b.vy);
      if (speed <= stopSpeed) {
        b.vx = 0;
        b.vy = 0;
        continue;
      }

      const nextSpeed = speed * dragFactor - decel * sdt;
      if (nextSpeed <= stopSpeed) {
        b.vx = 0;
        b.vy = 0;
      } else {
        const ratio = nextSpeed / speed;
        b.vx *= ratio;
        b.vy *= ratio;
      }
    }
  }

  /**
   * Smoothly spirals & shrinks pocketing balls down into the dark drop chute.
   */
  updatePocketingBalls(balls, dt) {
    const dur = PHYSICS_CONFIG.POCKET_DROP_DURATION;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state !== 'pocketing') continue;

      b.pocketProgress += dt / dur;
      const t = Math.min(1, b.pocketProgress);
      const ease = 1 - Math.pow(1 - t, 2.2);
      const pk = TABLE.POCKETS[b.pocketId];

      if (pk) {
        // Subtle inward spiral toward pocket drop aperture
        const dx = b.pocketStartX - pk.x;
        const dy = b.pocketStartY - pk.y;
        const swirl = t * 0.45;
        const cosS = Math.cos(swirl);
        const sinS = Math.sin(swirl);
        const rx = dx * cosS - dy * sinS;
        const ry = dx * sinS + dy * cosS;
        b.x = pk.x + rx * (1 - ease);
        b.y = pk.y + ry * (1 - ease);
      }
      b.scale = Math.max(0.28, 1 - ease * 0.68);
      b.stripeAngle += dt * 7.5;

      if (b.pocketProgress >= 1) {
        b.state = 'pocketed';
        b.vx = 0;
        b.vy = 0;
        b.scale = 0;
      }
    }
  }

  /**
   * Validates whether a proposed cue-ball position is legal (inside felt, no ball overlap).
   */
  isValidCuePosition(balls, x, y) {
    const R = TABLE.BALL_RADIUS;
    if (
      x < TABLE.PLAY_LEFT + R + 1 ||
      x > TABLE.PLAY_RIGHT - R - 1 ||
      y < TABLE.PLAY_TOP + R + 1 ||
      y > TABLE.PLAY_BOTTOM - R - 1
    ) {
      return false;
    }
    const minDist = R * 2 + 1.2;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.id === 0 || b.state !== 'active') continue;
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < minDistSq) return false;
    }
    return true;
  }

  /**
   * Finds the closest valid placement spot near (x, y) for Ball-in-Hand fallback.
   */
  findNearestValidCuePosition(balls, startX, startY) {
    const R = TABLE.BALL_RADIUS;
    const cx = Math.max(TABLE.PLAY_LEFT + R + 2, Math.min(TABLE.PLAY_RIGHT - R - 2, startX));
    const cy = Math.max(TABLE.PLAY_TOP + R + 2, Math.min(TABLE.PLAY_BOTTOM - R - 2, startY));
    if (this.isValidCuePosition(balls, cx, cy)) return { x: cx, y: cy };

    for (let rad = 8; rad <= 320; rad += 8) {
      const steps = Math.max(12, Math.round(rad * 0.7));
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * Math.PI * 2;
        const tx = cx + Math.cos(ang) * rad;
        const ty = cy + Math.sin(ang) * rad;
        if (this.isValidCuePosition(balls, tx, ty)) return { x: tx, y: ty };
      }
    }
    return { x: TABLE.HEAD_SPOT.x, y: TABLE.HEAD_SPOT.y };
  }
}
