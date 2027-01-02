/**
 * CyberPinball — Phase 1: Handwritten 2D Rigid-Body Physics Solver
 * Zero external libraries. 8 sub-steps per frame, iterative position projection,
 * strict velocity clamping, exact rotating flipper (ω × r) velocity transfer,
 * resting-contact trapping stability, and ball-vs-ball elastic collisions.
 */
(function (root) {
  'use strict';

  const SUBSTEPS = 8;
  const POSITION_ITERATIONS = 3;
  const FIXED_DT = 1 / 60;
  const MAX_FRAME_DT = 0.05; // Clamp to 50ms to prevent tab-switch tunneling

  // Ball radius = 10.5px in logical 480x820 playfield.
  // At MAX_SPEED = 1520 px/s and subDt = (1/60)/8 = 0.002083s,
  // max displacement per substep is ~3.16px (~0.30 * BALL_RADIUS) -> mathematically tunnel-proof!
  const DEFAULT_CONFIG = {
    gravity: 980,
    maxSpeed: 1520,
    ballRadius: 10.5,
    wallRestitution: 0.55,
    wallFriction: 0.015,
    airDamping: 0.9994,
    flipperRestitution: 0.45,
    trapSpeedThreshold: 190,
    substeps: SUBSTEPS,
    positionIterations: POSITION_ITERATIONS,
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function dot(ax, ay, bx, by) {
    return ax * bx + ay * by;
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  /**
   * Closest point on line segment AB to point P.
   * Returns { x, y, t, distSq }
   */
  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    let t = 0;
    if (lenSq > 1e-10) {
      t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    }
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return { x: cx, y: cy, t: t, dx: dx, dy: dy, distSq: dx * dx + dy * dy };
  }

  /**
   * Create a pinball rigid body.
   */
  function createBall(opts) {
    const o = opts || {};
    return {
      id: o.id != null ? o.id : 1,
      x: o.x != null ? o.x : 0,
      y: o.y != null ? o.y : 0,
      vx: o.vx != null ? o.vx : 0,
      vy: o.vy != null ? o.vy : 0,
      radius: o.radius != null ? o.radius : DEFAULT_CONFIG.ballRadius,
      mass: o.mass != null ? o.mass : 1,
      isMultiball: !!o.isMultiball,
      active: o.active !== false,
      inShooterLane: o.inShooterLane !== undefined ? !!o.inShooterLane : true,
      trail: [],
      spin: 0,
      lastHitTime: 0,
    };
  }

  /**
   * Create a static/animated wall segment.
   * oneWayNormal: optional { x, y } unit normal; if set and active, blocks ball only when
   * ball approaches from the +normal side (or crosses from blocked side).
   */
  function createSegment(opts) {
    const dx = opts.x2 - opts.x1;
    const dy = opts.y2 - opts.y1;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    // Default left-hand normal
    const nx = -dy / len;
    const ny = dx / len;
    return {
      id: opts.id || '',
      type: opts.type || 'wall', // 'wall' | 'slingshot' | 'dropTarget' | 'oneWayGate' | 'guide' | 'plungerTop'
      x1: opts.x1,
      y1: opts.y1,
      x2: opts.x2,
      y2: opts.y2,
      nx: nx,
      ny: ny,
      thickness: opts.thickness != null ? opts.thickness : 2.5,
      restitution: opts.restitution != null ? opts.restitution : DEFAULT_CONFIG.wallRestitution,
      kickImpulse: opts.kickImpulse || 0,
      kickDirX: opts.kickDirX != null ? opts.kickDirX : 0,
      kickDirY: opts.kickDirY != null ? opts.kickDirY : 0,
      active: opts.active !== false,
      oneWay: !!opts.oneWay,
      // For one-way gates: allowed travel direction unit vector (ball moving along this vector passes freely)
      allowDirX: opts.allowDirX != null ? opts.allowDirX : 0,
      allowDirY: opts.allowDirY != null ? opts.allowDirY : -1,
      color: opts.color || '#00f0ff',
      meta: opts.meta || null,
    };
  }

  /**
   * Generate smooth polyline wall segments along an elliptical/circular arc.
   */
  function createArcSegments(opts) {
    const cx = opts.cx;
    const cy = opts.cy;
    const rx = opts.rx != null ? opts.rx : opts.r;
    const ry = opts.ry != null ? opts.ry : opts.r;
    const startAngle = opts.startAngle;
    const endAngle = opts.endAngle;
    const count = opts.segments || 24;
    const segs = [];
    for (let i = 0; i < count; i++) {
      const a0 = startAngle + ((endAngle - startAngle) * i) / count;
      const a1 = startAngle + ((endAngle - startAngle) * (i + 1)) / count;
      segs.push(
        createSegment({
          id: (opts.idPrefix || 'arc') + '_' + i,
          type: opts.type || 'wall',
          x1: cx + Math.cos(a0) * rx,
          y1: cy + Math.sin(a0) * ry,
          x2: cx + Math.cos(a1) * rx,
          y2: cy + Math.sin(a1) * ry,
          thickness: opts.thickness != null ? opts.thickness : 2.5,
          restitution: opts.restitution != null ? opts.restitution : 0.45,
          color: opts.color || '#a855f7',
          meta: opts.meta || null,
        })
      );
    }
    return segs;
  }

  /**
   * Create a static circular collider (Pop Bumper or Post/Peg).
   */
  function createCircleCollider(opts) {
    return {
      id: opts.id || '',
      type: opts.type || 'bumper', // 'bumper' | 'post'
      x: opts.x,
      y: opts.y,
      radius: opts.radius || 22,
      restitution: opts.restitution != null ? opts.restitution : 0.85,
      kickSpeed: opts.kickSpeed != null ? opts.kickSpeed : 620,
      active: opts.active !== false,
      color: opts.color || '#ff00aa',
      pulse: 0, // visual animation state (0..1)
      hitCount: 0,
      meta: opts.meta || null,
    };
  }

  /**
   * Create a rotating tapered-capsule Flipper.
   * side: 'left' | 'right'
   * Left flipper: pivot on left, extends right; restAngle > 0 (angled down-right), upAngle < 0 (angled up-right).
   * Right flipper: pivot on right, extends left; restAngle < PI (angled down-left), upAngle > PI (angled up-left).
   */
  function createFlipper(opts) {
    const side = opts.side || 'left';
    const restAngle = opts.restAngle != null ? opts.restAngle : (side === 'left' ? 0.50 : Math.PI - 0.50);
    const upAngle = opts.upAngle != null ? opts.upAngle : (side === 'left' ? -0.52 : Math.PI + 0.52);
    return {
      id: opts.id || ('flipper_' + side),
      side: side,
      pivotX: opts.pivotX,
      pivotY: opts.pivotY,
      length: opts.length != null ? opts.length : 78,
      baseRadius: opts.baseRadius != null ? opts.baseRadius : 11.5,
      tipRadius: opts.tipRadius != null ? opts.tipRadius : 6.5,
      restAngle: restAngle,
      upAngle: upAngle,
      angle: restAngle,
      prevAngle: restAngle,
      angularVelocity: 0, // rad/s
      upSpeed: opts.upSpeed != null ? opts.upSpeed : 12.6, // crisp arcade solenoid speed (~80ms travel)
      downSpeed: opts.downSpeed != null ? opts.downSpeed : 10.5,
      pressed: false,
      restitution: opts.restitution != null ? opts.restitution : DEFAULT_CONFIG.flipperRestitution,
      color: opts.color || (side === 'left' ? '#00f0ff' : '#ff00aa'),
      lastFlipTime: 0,
    };
  }

  /**
   * Get tip coordinates of a flipper at a given angle.
   */
  function getFlipperTip(flipper, angle) {
    const a = angle != null ? angle : flipper.angle;
    return {
      x: flipper.pivotX + Math.cos(a) * flipper.length,
      y: flipper.pivotY + Math.sin(a) * flipper.length,
    };
  }

  /**
   * Advance flipper rotation for one substep and record true ω.
   */
  function updateFlipperSubstep(flipper, subDt) {
    flipper.prevAngle = flipper.angle;
    const target = flipper.pressed ? flipper.upAngle : flipper.restAngle;
    const diff = target - flipper.angle;

    if (Math.abs(diff) < 1e-6) {
      flipper.angle = target;
      flipper.angularVelocity = 0;
      return;
    }

    const speed = flipper.pressed ? flipper.upSpeed : flipper.downSpeed;
    const maxStep = speed * subDt;
    if (Math.abs(diff) <= maxStep) {
      flipper.angle = target;
    } else {
      flipper.angle += Math.sign(diff) * maxStep;
    }
    flipper.angularVelocity = (flipper.angle - flipper.prevAngle) / subDt;
  }

  /**
   * PhysicsWorld encapsulates balls, segments, circles, flippers, sensors, and callbacks.
   */
  class PhysicsWorld {
    constructor(config) {
      this.config = Object.assign({}, DEFAULT_CONFIG, config || {});
      this.balls = [];
      this.segments = [];
      this.circles = [];
      this.flippers = [];
      this.sensors = [];
      this.bounds = { width: 480, height: 820 };
      this.time = 0;
      this.accumulator = 0;
      this.onCollision = null; // function(event)
      this.onSensor = null; // function(sensor, ball)
      this._sensorOccupancy = new Map();
    }

    setBounds(width, height) {
      this.bounds.width = width;
      this.bounds.height = height;
    }

    addBall(ball) {
      this.balls.push(ball);
      return ball;
    }

    addSegment(seg) {
      this.segments.push(seg);
      return seg;
    }

    addSegments(segs) {
      for (let i = 0; i < segs.length; i++) {
        this.segments.push(segs[i]);
      }
      return segs;
    }

    addCircle(circle) {
      this.circles.push(circle);
      return circle;
    }

    addFlipper(flipper) {
      this.flippers.push(flipper);
      return flipper;
    }

    addSensor(sensor) {
      // sensor: { id, type, x, y, width, height, radius, meta }
      this.sensors.push(sensor);
      return sensor;
    }

    clampBallSpeed(ball) {
      const maxS = this.config.maxSpeed;
      const speedSq = ball.vx * ball.vx + ball.vy * ball.vy;
      if (speedSq > maxS * maxS) {
        const s = Math.sqrt(speedSq);
        const scale = maxS / s;
        ball.vx *= scale;
        ball.vy *= scale;
      }
      // Guard against any numerical NaN/Infinity
      if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
        ball.x = this.bounds.width * 0.5;
        ball.y = this.bounds.height * 0.3;
      }
      if (!Number.isFinite(ball.vx) || !Number.isFinite(ball.vy)) {
        ball.vx = 0;
        ball.vy = 0;
      }
    }

    /**
     * Apply a gentle table nudge impulse to all active balls in playfield.
     */
    applyNudge(ix, iy) {
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        if (!b.active) continue;
        b.vx += ix;
        b.vy += iy;
        this.clampBallSpeed(b);
      }
    }

    /**
     * Step with fixed-timestep accumulator (safe for arbitrary display refresh rates).
     */
    update(frameDt) {
      const clampedDt = clamp(frameDt, 0, MAX_FRAME_DT);
      this.accumulator += clampedDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 4) {
        this.stepFrame(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      return steps;
    }

    /**
     * Execute exactly one logical frame divided into `substeps` (8) physics sub-steps.
     */
    stepFrame(dt) {
      const frameDt = dt != null ? dt : FIXED_DT;
      const substeps = this.config.substeps;
      const subDt = frameDt / substeps;
      const dampingPerSub = Math.pow(this.config.airDamping, 1 / substeps);

      for (let s = 0; s < substeps; s++) {
        this.time += subDt;

        // 1. Advance flippers and compute angular velocity ω
        for (let f = 0; f < this.flippers.length; f++) {
          updateFlipperSubstep(this.flippers[f], subDt);
        }

        // 2. Integrate ball velocities & positions
        for (let i = 0; i < this.balls.length; i++) {
          const b = this.balls[i];
          if (!b.active) continue;
          b.vy += this.config.gravity * subDt;
          b.vx *= dampingPerSub;
          b.vy *= dampingPerSub;
          this.clampBallSpeed(b);
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
        }

        // 3. Resolve collisions (first pass solves impulses + projection; extra passes strictly resolve residual penetration)
        const posIters = this.config.positionIterations;
        for (let iter = 0; iter < posIters; iter++) {
          const applyImpulse = iter === 0;

          // Ball vs Flippers (check before walls so walls cannot be pushed through by flipper sweep, and again via iter>0)
          for (let i = 0; i < this.balls.length; i++) {
            const b = this.balls[i];
            if (!b.active) continue;
            for (let f = 0; f < this.flippers.length; f++) {
              this._resolveBallFlipper(b, this.flippers[f], applyImpulse, subDt);
            }
          }

          // Ball vs Static Circles (Pop Bumpers & Posts)
          for (let i = 0; i < this.balls.length; i++) {
            const b = this.balls[i];
            if (!b.active) continue;
            for (let c = 0; c < this.circles.length; c++) {
              const circle = this.circles[c];
              if (!circle.active) continue;
              this._resolveBallCircle(b, circle, applyImpulse);
            }
          }

          // Ball vs Segments (Walls, Arches, Slingshots, Drop Targets, One-Way Gate)
          for (let i = 0; i < this.balls.length; i++) {
            const b = this.balls[i];
            if (!b.active) continue;
            for (let k = 0; k < this.segments.length; k++) {
              const seg = this.segments[k];
              if (!seg.active) continue;
              this._resolveBallSegment(b, seg, applyImpulse);
            }
          }

          // Ball vs Ball (Multiball)
          for (let i = 0; i < this.balls.length; i++) {
            const b1 = this.balls[i];
            if (!b1.active) continue;
            for (let j = i + 1; j < this.balls.length; j++) {
              const b2 = this.balls[j];
              if (!b2.active) continue;
              this._resolveBallBall(b1, b2, applyImpulse);
            }
          }

          // Safety outer boundary clamp (left, right, top — bottom open for drain!)
          for (let i = 0; i < this.balls.length; i++) {
            const b = this.balls[i];
            if (!b.active) continue;
            this._enforceOuterSafetyBounds(b, applyImpulse);
          }
        }

        // 4. Final speed clamp after all impulses
        for (let i = 0; i < this.balls.length; i++) {
          const b = this.balls[i];
          if (!b.active) continue;
          this.clampBallSpeed(b);
        }

        // 5. Evaluate sensors
        this._checkSensors();
      }
    }

    _enforceOuterSafetyBounds(ball, applyImpulse) {
      const r = ball.radius;
      const minX = r + 2;
      const maxX = this.bounds.width - r - 2;
      const minY = r + 2;

      if (ball.x < minX) {
        ball.x = minX;
        if (applyImpulse && ball.vx < 0) ball.vx = -ball.vx * 0.5;
      } else if (ball.x > maxX) {
        ball.x = maxX;
        if (applyImpulse && ball.vx > 0) ball.vx = -ball.vx * 0.5;
      }
      if (ball.y < minY) {
        ball.y = minY;
        if (applyImpulse && ball.vy < 0) ball.vy = -ball.vy * 0.5;
      }
    }

    _resolveBallSegment(ball, seg, applyImpulse) {
      const cp = closestPointOnSegment(ball.x, ball.y, seg.x1, seg.y1, seg.x2, seg.y2);
      const minDist = ball.radius + seg.thickness;
      if (cp.distSq >= minDist * minDist) return false;

      // One-way gate logic:
      // Allows ball passing along allowDir (exiting shooter lane into playfield),
      // and allows weak plunges still on the entry side (sideDot < 0) to roll back.
      // Strictly blocks any ball on the playfield side (sideDot >= 0) trying to return!
      if (seg.oneWay) {
        const midX = (seg.x1 + seg.x2) * 0.5;
        const midY = (seg.y1 + seg.y2) * 0.5;
        const sideDot = dot(ball.x - midX, ball.y - midY, seg.allowDirX, seg.allowDirY);
        const velAlongAllow = dot(ball.vx, ball.vy, seg.allowDirX, seg.allowDirY);
        if (velAlongAllow > 10 || sideDot < 0) {
          if (velAlongAllow > 10 && seg.meta) {
            seg.meta.openAmount = 1;
          }
          return false;
        }
      }

      let dist = Math.sqrt(cp.distSq);
      let nx, ny;
      if (dist > 1e-6) {
        nx = cp.dx / dist;
        ny = cp.dy / dist;
      } else {
        // Ball center is right on the segment line; use segment normal directed away from velocity
        nx = seg.nx;
        ny = seg.ny;
        if (dot(ball.vx, ball.vy, nx, ny) > 0) {
          nx = -nx;
          ny = -ny;
        }
        dist = 0;
      }

      // For one-way gate, ensure push normal pushes ball to the allowed (playfield) side
      if (seg.oneWay) {
        if (dot(nx, ny, seg.allowDirX, seg.allowDirY) < 0) {
          nx = seg.allowDirX;
          ny = seg.allowDirY;
        }
      }

      // Strict Position Projection
      const penetration = minDist - dist;
      ball.x += nx * (penetration + 0.01);
      ball.y += ny * (penetration + 0.01);

      if (!applyImpulse) return true;

      const vn = dot(ball.vx, ball.vy, nx, ny);
      if (vn < 0) {
        // Low-speed resting contact damping for smooth rolling & trapping
        const rest = Math.abs(vn) < 45 ? 0.05 : seg.restitution;
        const jn = -(1 + rest) * vn;
        ball.vx += nx * jn;
        ball.vy += ny * jn;

        // Tangential friction
        const tx = -ny;
        const ty = nx;
        const vt = dot(ball.vx, ball.vy, tx, ty);
        const friction = this.config.wallFriction;
        ball.vx -= tx * vt * friction;
        ball.vy -= ty * vt * friction;

        // Active Slingshot Kicker impulse (only when hitting from the active front side of the slingshot!)
        let kicked = false;
        if (seg.type === 'slingshot' && seg.kickImpulse > 0) {
          const hitFront = (seg.kickDirX === 0 && seg.kickDirY === 0)
            ? true
            : dot(nx, ny, seg.kickDirX, seg.kickDirY) > 0.3;
          if (hitFront && Math.abs(vn) > 35) {
            const kDirX = (seg.kickDirX !== 0 || seg.kickDirY !== 0) ? seg.kickDirX : nx;
            const kDirY = (seg.kickDirX !== 0 || seg.kickDirY !== 0) ? seg.kickDirY : ny;
            // Ensure minimum launch speed away from slingshot
            const currentOut = dot(ball.vx, ball.vy, kDirX, kDirY);
            const targetOut = Math.max(currentOut + seg.kickImpulse * 0.45, seg.kickImpulse);
            ball.vx += kDirX * (targetOut - currentOut);
            ball.vy += kDirY * (targetOut - currentOut);
            kicked = true;
          }
        }

        if (this.onCollision) {
          this.onCollision({
            kind: 'segment',
            segment: seg,
            ball: ball,
            x: cp.x,
            y: cp.y,
            nx: nx,
            ny: ny,
            impactSpeed: -vn,
            kicked: kicked,
          });
        }
      }
      return true;
    }

    _resolveBallCircle(ball, circle, applyImpulse) {
      const dx = ball.x - circle.x;
      const dy = ball.y - circle.y;
      const distSq = dx * dx + dy * dy;
      const minDist = ball.radius + circle.radius;
      if (distSq >= minDist * minDist) return false;

      let dist = Math.sqrt(distSq);
      let nx, ny;
      if (dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        nx = 0;
        ny = -1;
        dist = 0;
      }

      // Position projection
      const penetration = minDist - dist;
      ball.x += nx * (penetration + 0.02);
      ball.y += ny * (penetration + 0.02);

      if (!applyImpulse) return true;

      const vn = dot(ball.vx, ball.vy, nx, ny);
      if (circle.type === 'bumper') {
        // High-energy Pop Bumper: always launches ball radially outward with energetic kick speed!
        const outSpeed = Math.max(circle.kickSpeed, Math.abs(vn) * 1.15);
        // Preserve some tangent velocity for natural pinball deflection angles
        const tx = -ny;
        const ty = nx;
        const vt = dot(ball.vx, ball.vy, tx, ty) * 0.65;
        ball.vx = nx * outSpeed + tx * vt;
        ball.vy = ny * outSpeed + ty * vt;
        circle.pulse = 1.0;
        circle.hitCount++;

        if (this.onCollision) {
          this.onCollision({
            kind: 'bumper',
            circle: circle,
            ball: ball,
            x: circle.x + nx * circle.radius,
            y: circle.y + ny * circle.radius,
            nx: nx,
            ny: ny,
            impactSpeed: Math.max(-vn, outSpeed),
          });
        }
      } else {
        // Static post/peg
        if (vn < 0) {
          const rest = Math.abs(vn) < 40 ? 0.1 : circle.restitution;
          const jn = -(1 + rest) * vn;
          ball.vx += nx * jn;
          ball.vy += ny * jn;

          if (this.onCollision) {
            this.onCollision({
              kind: 'post',
              circle: circle,
              ball: ball,
              x: circle.x + nx * circle.radius,
              y: circle.y + ny * circle.radius,
              nx: nx,
              ny: ny,
              impactSpeed: -vn,
            });
          }
        }
      }
      return true;
    }

    /**
     * Exact Circle vs Rotating Tapered-Capsule Flipper solver.
     * Transfers exact tangential linear velocity (v_surface = ω × r) at the contact point!
     * Handles both swept fast snaps (anti-tunneling) and zero-ω resting traps (Trapping).
     */
    _resolveBallFlipper(ball, flipper, applyImpulse, subDt) {
      const tip = getFlipperTip(flipper, flipper.angle);
      const cp = closestPointOnSegment(ball.x, ball.y, flipper.pivotX, flipper.pivotY, tip.x, tip.y);

      // Tapered capsule radius smoothly interpolates from baseRadius (t=0) to tipRadius (t=1)
      const localRadius = flipper.baseRadius + (flipper.tipRadius - flipper.baseRadius) * cp.t;
      const minDist = ball.radius + localRadius;

      if (cp.distSq >= minDist * minDist) return false;

      let dist = Math.sqrt(cp.distSq);
      let nx, ny;
      if (dist > 1e-6) {
        nx = cp.dx / dist;
        ny = cp.dy / dist;
      } else {
        // Fallback normal perpendicular to flipper pointing upward (in sweep direction)
        const dirX = Math.cos(flipper.angle);
        const dirY = Math.sin(flipper.angle);
        // Pick normal pointing generally upward (-y)
        nx = -dirY;
        ny = dirX;
        if (ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        dist = 0;
      }

      // Anti-tunneling side check during high-speed upward swing:
      // If flipper swept rapidly into ball, ensure we push ball out on the leading edge of rotation!
      const rx = cp.x - flipper.pivotX;
      const ry = cp.y - flipper.pivotY;
      // 2D cross product ω × r = (-ω * ry, ω * rx)
      const surfVx = -flipper.angularVelocity * ry;
      const surfVy = flipper.angularVelocity * rx;

      const penetration = minDist - dist;
      ball.x += nx * (penetration + 0.05);
      ball.y += ny * (penetration + 0.05);

      if (!applyImpulse) return true;

      // Exact contact point on flipper surface for leverage radius r
      const contactX = cp.x + nx * localRadius;
      const contactY = cp.y + ny * localRadius;
      const crx = contactX - flipper.pivotX;
      const cry = contactY - flipper.pivotY;
      const cSurfVx = -flipper.angularVelocity * cry;
      const cSurfVy = flipper.angularVelocity * crx;

      // Relative velocity of ball with respect to moving flipper surface at contact point
      const relVx = ball.vx - cSurfVx;
      const relVy = ball.vy - cSurfVy;
      const relVn = dot(relVx, relVy, nx, ny);

      if (relVn < 0) {
        const isFlippingActive = Math.abs(flipper.angularVelocity) > 0.5;
        const isTrappingCondition = !isFlippingActive && Math.abs(relVn) < this.config.trapSpeedThreshold;

        let restitution;
        if (isTrappingCondition) {
          // Near-inelastic resting contact when flipper is stationary & ball arrives gently -> crisp Trapping!
          restitution = 0.04;
        } else if (isFlippingActive) {
          // Energetic arcade impulse transfer proportional to ω × r (tip hits fly faster than root hits!)
          restitution = flipper.restitution;
        } else {
          restitution = 0.22;
        }

        const jn = -(1 + restitution) * relVn;
        ball.vx += nx * jn;
        ball.vy += ny * jn;

        // Add slight tangential grip / spin transfer from flipper rubber
        const tx = -ny;
        const ty = nx;
        const relVt = dot(relVx, relVy, tx, ty);
        const grip = isTrappingCondition ? 0.16 : 0.05;
        ball.vx -= tx * relVt * grip;
        ball.vy -= ty * relVt * grip;

        if (this.onCollision) {
          this.onCollision({
            kind: 'flipper',
            flipper: flipper,
            ball: ball,
            x: contactX,
            y: contactY,
            nx: nx,
            ny: ny,
            t: cp.t,
            impactSpeed: -relVn,
            surfaceSpeed: hypot(cSurfVx, cSurfVy),
          });
        }
      }

      return true;
    }

    _resolveBallBall(b1, b2, applyImpulse) {
      const dx = b2.x - b1.x;
      const dy = b2.y - b1.y;
      const distSq = dx * dx + dy * dy;
      const minDist = b1.radius + b2.radius;
      if (distSq >= minDist * minDist) return false;

      let dist = Math.sqrt(distSq);
      let nx, ny;
      if (dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        nx = 1;
        ny = 0;
        dist = 0;
      }

      const penetration = (minDist - dist) * 0.5 + 0.01;
      b1.x -= nx * penetration;
      b1.y -= ny * penetration;
      b2.x += nx * penetration;
      b2.y += ny * penetration;

      if (!applyImpulse) return true;

      const rvx = b2.vx - b1.vx;
      const rvy = b2.vy - b1.vy;
      const relVn = dot(rvx, rvy, nx, ny);
      if (relVn < 0) {
        const restitution = 0.90;
        const invM1 = 1 / b1.mass;
        const invM2 = 1 / b2.mass;
        const j = (-(1 + restitution) * relVn) / (invM1 + invM2);
        b1.vx -= nx * j * invM1;
        b1.vy -= ny * j * invM1;
        b2.vx += nx * j * invM2;
        b2.vy += ny * j * invM2;

        if (this.onCollision) {
          this.onCollision({
            kind: 'ball',
            ball: b1,
            otherBall: b2,
            x: b1.x + nx * b1.radius,
            y: b1.y + ny * b1.radius,
            nx: nx,
            ny: ny,
            impactSpeed: -relVn,
          });
        }
      }
      return true;
    }

    _checkSensors() {
      for (let s = 0; s < this.sensors.length; s++) {
        const sensor = this.sensors[s];
        for (let i = 0; i < this.balls.length; i++) {
          const b = this.balls[i];
          if (!b.active) continue;
          let inside = false;
          if (sensor.radius != null) {
            const dx = b.x - sensor.x;
            const dy = b.y - sensor.y;
            const r = sensor.radius + b.radius * 0.4;
            inside = dx * dx + dy * dy <= r * r;
          } else {
            inside =
              b.x >= sensor.x &&
              b.x <= sensor.x + sensor.width &&
              b.y >= sensor.y &&
              b.y <= sensor.y + sensor.height;
          }

          const key = sensor.id + ':' + b.id;
          const wasInside = this._sensorOccupancy.get(key) || false;
          if (inside && !wasInside) {
            this._sensorOccupancy.set(key, true);
            if (this.onSensor) {
              this.onSensor({ kind: 'enter', sensor: sensor, ball: b });
            }
          } else if (!inside && wasInside) {
            this._sensorOccupancy.set(key, false);
            if (this.onSensor) {
              this.onSensor({ kind: 'exit', sensor: sensor, ball: b });
            }
          }
        }
      }
    }
  }

  root.CyberPhysics = {
    SUBSTEPS: SUBSTEPS,
    FIXED_DT: FIXED_DT,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    clamp: clamp,
    dot: dot,
    hypot: hypot,
    closestPointOnSegment: closestPointOnSegment,
    createBall: createBall,
    createSegment: createSegment,
    createArcSegments: createArcSegments,
    createCircleCollider: createCircleCollider,
    createFlipper: createFlipper,
    getFlipperTip: getFlipperTip,
    updateFlipperSubstep: updateFlipperSubstep,
    PhysicsWorld: PhysicsWorld,
  };
})(typeof window !== 'undefined' ? window : globalThis);
