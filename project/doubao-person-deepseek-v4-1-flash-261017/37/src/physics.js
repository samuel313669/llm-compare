/* ============================================================================
 * CyberPinball — hand-written 2D rigid-body physics engine (no external libs)
 *
 * Zero-tunneling design:
 *   - Every fixed logic frame (1/60 s) runs SUBSTEPS = 8 sub-steps (1/480 s).
 *   - Ball speed is hard-clamped to maxSpeed (3000 px/s) before every integration,
 *     so max displacement per sub-step is 3000 / 480 = 6.25 px — far smaller than
 *     the ball radius (11.5 px) and the flipper capsule thickness (2 × 11 px).
 *     Therefore a ball center can never jump across a wall or flipper centerline.
 *   - Every contact performs immediate Position Projection (push-out + skin) and
 *     a final multi-iteration projection pass closes the frame with zero overlap.
 *   - Rotating flippers are kinematic capsules; contact point velocity ω × r is
 *     transferred into the relative velocity, so tip hits are much stronger than
 *     root hits, and holding a raised flipper can cradle (trap) the ball.
 * ========================================================================== */
(function (root) {
  'use strict';

  var SUBSTEPS = 8;
  var FIXED_DT = 1 / 60;
  var DEFAULT_MAX_SPEED = 3000;
  var TWO_PI = Math.PI * 2;
  var SKIN = 0.001;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function normPositive(a) { a = a % TWO_PI; return a < 0 ? a + TWO_PI : a; }

  /* -------------------------------------------------------------------------
   * Collider factories
   * ---------------------------------------------------------------------- */
  function baseOpts(opts) {
    opts = opts || {};
    return {
      r: opts.r || 0,                              // wall capsule radius (0 = thin wall)
      restitution: opts.restitution != null ? opts.restitution : 0.45,
      friction: opts.friction != null ? opts.friction : 0.05,
      kick: opts.kick || 0,                        // extra outward normal speed (bumpers / slingshots)
      jitter: opts.jitter || 0,                    // deterministic tangential jitter for lively kicks
      tag: opts.tag || 'wall',
      data: opts.data || null,
      enabled: opts.enabled !== false,
      eventMinSpeed: opts.eventMinSpeed != null ? opts.eventMinSpeed : 70,
      eventCooldown: opts.eventCooldown != null ? opts.eventCooldown : 0.06,
      _lastEventAt: -999
    };
  }

  function segment(ax, ay, bx, by, opts) {
    var c = baseOpts(opts);
    c.type = 'segment'; c.ax = ax; c.ay = ay; c.bx = bx; c.by = by;
    return c;
  }

  function arc(cx, cy, radius, a0, a1, opts) {
    var c = baseOpts(opts);
    c.type = 'arc'; c.cx = cx; c.cy = cy; c.radius = radius; c.a0 = a0; c.a1 = a1;
    return c;
  }

  function circle(x, y, radius, opts) {
    var c = baseOpts(opts);
    c.type = 'circle'; c.x = x; c.y = y; c.radius = radius;
    return c;
  }

  function aabb(x1, y1, x2, y2, opts) {
    var c = baseOpts(opts);
    c.type = 'aabb';
    c.x1 = Math.min(x1, x2); c.x2 = Math.max(x1, x2);
    c.y1 = Math.min(y1, y2); c.y2 = Math.max(y1, y2);
    return c;
  }

  function makeFlipper(opts) {
    return {
      type: 'flipper',
      side: opts.side || 'left',
      px: opts.px, py: opts.py,
      length: opts.length != null ? opts.length : 128,
      radius: opts.radius != null ? opts.radius : 11,
      restAngle: opts.restAngle,
      upAngle: opts.upAngle,
      angle: opts.restAngle,
      omega: 0,
      pressed: false,
      maxOmega: opts.maxOmega != null ? opts.maxOmega : 17.5,
      accel: opts.accel != null ? opts.accel : 520,
      releaseMaxOmega: opts.releaseMaxOmega != null ? opts.releaseMaxOmega : 13.5,
      releaseAccel: opts.releaseAccel != null ? opts.releaseAccel : 420,
      restitution: opts.restitution != null ? opts.restitution : 0.28,
      friction: opts.friction != null ? opts.friction : 0.62,
      enabled: opts.enabled !== false,
      _lastEventAt: -999
    };
  }

  /* -------------------------------------------------------------------------
   * Closest point queries
   * ---------------------------------------------------------------------- */
  function closestOnSegment(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay;
    var len2 = vx * vx + vy * vy;
    var t = len2 > 1e-12 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
    t = clamp(t, 0, 1);
    return { qx: ax + vx * t, qy: ay + vy * t, t: t };
  }

  function closestOnArc(px, py, cx, cy, radius, a0, a1) {
    var ang = Math.atan2(py - cy, px - cx);
    var total = normPositive(a1 - a0);
    if (total === 0) total = TWO_PI;
    var d = normPositive(ang - a0);
    if (d <= total + 1e-12) {
      return { qx: cx + radius * Math.cos(ang), qy: cy + radius * Math.sin(ang) };
    }
    var ax = cx + radius * Math.cos(a0), ay = cy + radius * Math.sin(a0);
    var bx = cx + radius * Math.cos(a1), by = cy + radius * Math.sin(a1);
    var da = (px - ax) * (px - ax) + (py - ay) * (py - ay);
    var db = (px - bx) * (px - bx) + (py - by) * (py - by);
    return da <= db ? { qx: ax, qy: ay } : { qx: bx, qy: by };
  }

  function closestOnAABB(px, py, x1, y1, x2, y2) {
    if (px >= x1 && px <= x2 && py >= y1 && py <= y2) {
      var dl = px - x1, dr = x2 - px, dt = py - y1, db = y2 - py;
      var m = Math.min(dl, dr, dt, db);
      if (m === dl) return { qx: x1, qy: py, inside: true, nx: -1, ny: 0, depth: dl };
      if (m === dr) return { qx: x2, qy: py, inside: true, nx: 1, ny: 0, depth: dr };
      if (m === dt) return { qx: px, qy: y1, inside: true, nx: 0, ny: -1, depth: dt };
      return { qx: px, qy: y2, inside: true, nx: 0, ny: 1, depth: db };
    }
    return {
      qx: clamp(px, x1, x2), qy: clamp(py, y1, y2),
      inside: false, nx: 0, ny: 0, depth: 0
    };
  }

  function distPointSegment(px, py, ax, ay, bx, by) {
    var q = closestOnSegment(px, py, ax, ay, bx, by);
    var dx = px - q.qx, dy = py - q.qy;
    return { dist: Math.sqrt(dx * dx + dy * dy), qx: q.qx, qy: q.qy, t: q.t };
  }

  function distPointAABB(px, py, x1, y1, x2, y2) {
    var cx = clamp(px, x1, x2), cy = clamp(py, y1, y2);
    var dx = px - cx, dy = py - cy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* -------------------------------------------------------------------------
   * Contact query: returns {hit, qx, qy, nx, ny, pen, fallback}
   * n always points from collider towards ball (the direction to push the ball).
   * ---------------------------------------------------------------------- */
  function contactWithCollider(ball, c) {
    var br = ball.r;
    var cr = c.r || 0;
    var minDist = br + cr;
    var px = ball.x, py = ball.y;
    var qx, qy, dx, dy, dist, inside = null;

    if (c.type === 'segment') {
      var s = closestOnSegment(px, py, c.ax, c.ay, c.bx, c.by);
      qx = s.qx; qy = s.qy;
      dx = px - qx; dy = py - qy; dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= minDist) return null;
      if (dist > 1e-7) return { qx: qx, qy: qy, nx: dx / dist, ny: dy / dist, pen: minDist - dist };

      // Degenerate: center lies exactly on the segment. Build a deterministic fallback normal.
      var sx = c.bx - c.ax, sy = c.by - c.ay;
      var sl = Math.sqrt(sx * sx + sy * sy) || 1;
      var nx = -sy / sl, ny = sx / sl;
      // Prefer the side where the ball came from (previous position) or against velocity.
      var refx = ball.px - qx, refy = ball.py - qy;
      var refDot = refx * nx + refy * ny;
      if (Math.abs(refDot) < 1e-9) { refx = -ball.vx; refy = -ball.vy; refDot = refx * nx + refy * ny; }
      if (refDot < 0) { nx = -nx; ny = -ny; }
      return { qx: qx, qy: qy, nx: nx, ny: ny, pen: minDist + 1e-4 };
    }

    if (c.type === 'arc') {
      var a = closestOnArc(px, py, c.cx, c.cy, c.radius, c.a0, c.a1);
      qx = a.qx; qy = a.qy;
      dx = px - qx; dy = py - qy; dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= minDist) return null;
      if (dist > 1e-7) return { qx: qx, qy: qy, nx: dx / dist, ny: dy / dist, pen: minDist - dist };
      // Degenerate: on the arc centerline — push radially inward if just inside the circle.
      var rx = px - c.cx, ry = py - c.cy;
      var rl = Math.sqrt(rx * rx + ry * ry) || 1;
      var dir = rl < c.radius ? -1 : 1;
      return { qx: qx, qy: qy, nx: dir * rx / rl, ny: dir * ry / rl, pen: minDist + 1e-4 };
    }

    if (c.type === 'circle') {
      var circleMin = minDist + c.radius; // solid disc radius + optional wall capsule radius
      dx = px - c.x; dy = py - c.y; dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= circleMin) return null;
      qx = c.x + (dist > 1e-7 ? dx / dist * c.radius : 0);
      qy = c.y + (dist > 1e-7 ? dy / dist * c.radius : 0);
      if (dist > 1e-7) return { qx: qx, qy: qy, nx: dx / dist, ny: dy / dist, pen: circleMin - dist };
      return { qx: c.x, qy: c.y, nx: 0, ny: -1, pen: circleMin + 1e-4 };
    }

    if (c.type === 'aabb') {
      var b = closestOnAABB(px, py, c.x1, c.y1, c.x2, c.y2);
      if (b.inside) {
        return {
          qx: b.qx, qy: b.qy, nx: b.nx, ny: b.ny,
          pen: minDist + b.depth + 1e-4
        };
      }
      qx = b.qx; qy = b.qy;
      dx = px - qx; dy = py - qy; dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= minDist) return null;
      if (dist > 1e-7) return { qx: qx, qy: qy, nx: dx / dist, ny: dy / dist, pen: minDist - dist };
      // Center exactly on the boundary: fall back to nearest face.
      var dl = Math.abs(px - c.x1), dr = Math.abs(c.x2 - px), dt = Math.abs(py - c.y1), db = Math.abs(c.y2 - py);
      var m = Math.min(dl, dr, dt, db);
      if (m === dl) return { qx: qx, qy: qy, nx: -1, ny: 0, pen: minDist + 1e-4 };
      if (m === dr) return { qx: qx, qy: qy, nx: 1, ny: 0, pen: minDist + 1e-4 };
      if (m === dt) return { qx: qx, qy: qy, nx: 0, ny: -1, pen: minDist + 1e-4 };
      return { qx: qx, qy: qy, nx: 0, ny: 1, pen: minDist + 1e-4 };
    }
    return null;
  }

  function contactWithFlipper(ball, f) {
    if (!f.enabled) return null;
    var cos = Math.cos(f.angle), sin = Math.sin(f.angle);
    var len = f.length;
    var ex = f.px + cos * len, ey = f.py + sin * len;
    var s = closestOnSegment(ball.x, ball.y, f.px, f.py, ex, ey);
    var dx = ball.x - s.qx, dy = ball.y - s.qy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var minDist = ball.r + f.radius;
    if (dist >= minDist) return null;
    var nx, ny;
    if (dist > 1e-7) {
      nx = dx / dist; ny = dy / dist;
    } else {
      // Push towards the side the ball came from (or upward by default).
      nx = -sin; ny = cos;
      if (ny > 0) { nx = -nx; ny = -ny; }
      var refx = ball.px - s.qx, refy = ball.py - s.qy;
      if (refx * nx + refy * ny < 0) { nx = -nx; ny = -ny; }
    }
    return {
      hit: true, qx: s.qx, qy: s.qy, nx: nx, ny: ny,
      pen: minDist - dist, s: s.t * len, t: s.t
    };
  }

  /* -------------------------------------------------------------------------
   * World
   * ---------------------------------------------------------------------- */
  function World(opts) {
    opts = opts || {};
    this.substeps = SUBSTEPS;
    this.gravity = { x: opts.gravityX || 0, y: opts.gravityY != null ? opts.gravityY : 1500 };
    this.maxSpeed = opts.maxSpeed != null ? opts.maxSpeed : DEFAULT_MAX_SPEED;
    this.linearDrag = opts.linearDrag != null ? opts.linearDrag : 0.07; // per second
    this.colliders = [];
    this.flippers = [];
    this.balls = [];
    this.events = [];
    this.time = 0;
    this.frame = 0;
    this._now = 0;
    this._rng = (opts.seed != null ? opts.seed : 0x51f15e) >>> 0;
    this.stats = {
      substeps: SUBSTEPS,
      substepCalls: 0,
      frames: 0,
      collisionTests: 0,
      events: 0,
      clampCount: 0,
      maxSpeedSeen: 0,
      maxPenetrationFix: 0,
      nanGuard: 0
    };
  }

  World.prototype.nextRandom = function () {
    // xorshift32 — deterministic across platforms
    var x = this._rng;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this._rng = x || 0x9e3779b9;
    return this._rng / 4294967296;
  };

  World.prototype.addCollider = function (c) {
    this.colliders.push(c);
    return c;
  };

  World.prototype.addFlipper = function (f) {
    this.flippers.push(f);
    return f;
  };

  World.prototype.addBall = function (x, y, vx, vy, r, opts) {
    opts = opts || {};
    var ball = {
      id: opts.id != null ? opts.id : this.balls.length,
      x: x, y: y, px: x, py: y,
      vx: vx || 0, vy: vy || 0,
      r: r != null ? r : 11.5,
      active: opts.active !== false,
      tag: opts.tag || 'ball',
      inPlay: opts.inPlay !== false,
      _safeX: x, _safeY: y
    };
    this.balls.push(ball);
    return ball;
  };

  World.prototype.removeBall = function (ball) {
    ball.active = false;
  };

  World.prototype.clearEvents = function () {
    this.events.length = 0;
  };

  World.prototype._emit = function (evt) {
    this.stats.events++;
    this.events.push(evt);
  };

  World.prototype._clampSpeed = function (ball) {
    var vx = ball.vx, vy = ball.vy;
    var sp2 = vx * vx + vy * vy;
    var max = this.maxSpeed;
    if (!isFinite(sp2)) return;
    if (sp2 > max * max) {
      var scale = max / Math.sqrt(sp2);
      ball.vx = vx * scale;
      ball.vy = vy * scale;
      this.stats.clampCount++;
    }
    var sp = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (sp > this.stats.maxSpeedSeen) this.stats.maxSpeedSeen = sp;
  };

  World.prototype._nanGuard = function (ball) {
    if (!isFinite(ball.x) || !isFinite(ball.y) || !isFinite(ball.vx) || !isFinite(ball.vy)) {
      ball.x = ball._safeX; ball.y = ball._safeY;
      ball.px = ball.x; ball.py = ball.y;
      ball.vx = 0; ball.vy = 0;
      this.stats.nanGuard++;
      return true;
    }
    return false;
  };

  World.prototype._updateFlipper = function (f, h) {
    if (!f.enabled) { f.omega = 0; return; }
    var target = f.pressed ? f.upAngle : f.restAngle;
    var delta = target - f.angle;
    if (Math.abs(delta) < 1e-6) {
      f.angle = target;
      f.omega = 0;
      return;
    }
    var dir = delta > 0 ? 1 : -1;
    var maxOmega = f.pressed ? f.maxOmega : f.releaseMaxOmega;
    var accel = f.pressed ? f.accel : f.releaseAccel;
    // Speed profile: quick acceleration + soft landing, never overshooting the stop angle.
    var desired = dir * Math.min(maxOmega, Math.sqrt(2 * accel * Math.abs(delta)) + 1.5);
    var dOmega = desired - f.omega;
    var maxDOmega = accel * h;
    f.omega += clamp(dOmega, -maxDOmega, maxDOmega);
    var next = f.angle + f.omega * h;
    if ((target - next) * dir <= 0) {
      f.angle = target;
      f.omega = 0;
    } else {
      f.angle = next;
    }
  };

  World.prototype._resolveCollider = function (ball, c) {
    this.stats.collisionTests++;
    var ct = contactWithCollider(ball, c);
    if (!ct) return false;

    // --- Position Projection (immediate, strict) ---
    ball.x += ct.nx * (ct.pen + SKIN);
    ball.y += ct.ny * (ct.pen + SKIN);
    if (ct.pen > this.stats.maxPenetrationFix) this.stats.maxPenetrationFix = ct.pen;

    var nx = ct.nx, ny = ct.ny;
    var vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      var impact = -vn;
      var e = impact > 32 ? c.restitution : 0;
      var j = (1 + e) * impact; // unit mass
      ball.vx += j * nx;
      ball.vy += j * ny;

      // Coulomb friction along the tangent (relative to static wall)
      var tx = -ny, ty = nx;
      var vt = ball.vx * tx + ball.vy * ty;
      var maxF = c.friction * j;
      var dvt = clamp(-vt, -maxF, maxF);
      ball.vx += dvt * tx;
      ball.vy += dvt * ty;

      // Active kick (pop bumpers / slingshot faces)
      if (c.kick) {
        var outN = ball.vx * nx + ball.vy * ny;
        if (outN < c.kick) {
          ball.vx += (c.kick - outN) * nx;
          ball.vy += (c.kick - outN) * ny;
        }
        if (c.jitter) {
          var rnd = (this.nextRandom() - 0.5) * 2 * c.jitter;
          ball.vx += tx * rnd;
          ball.vy += ty * rnd;
        }
      }

      this._clampSpeed(ball);

      // Events (cooldown per collider prevents sub-step spam)
      if (impact > c.eventMinSpeed && (this._now - c._lastEventAt) > c.eventCooldown) {
        c._lastEventAt = this._now;
        this._emit({
          type: c.tag, data: c.data, collider: c, ball: ball,
          x: ct.qx, y: ct.qy, nx: nx, ny: ny, impact: impact
        });
      }
    }
    return true;
  };

  World.prototype._resolveFlipper = function (ball, f) {
    this.stats.collisionTests++;
    var ct = contactWithFlipper(ball, f);
    if (!ct) return false;

    // Position projection
    ball.x += ct.nx * (ct.pen + SKIN);
    ball.y += ct.ny * (ct.pen + SKIN);
    if (ct.pen > this.stats.maxPenetrationFix) this.stats.maxPenetrationFix = ct.pen;

    var cos = Math.cos(f.angle), sin = Math.sin(f.angle);
    // Contact point linear velocity: v = ω × r, with r = s * (cosθ, sinθ)
    // d/dt (cosθ, sinθ) = θ' * (-sinθ, cosθ)
    var vpx = f.omega * ct.s * (-sin);
    var vpy = f.omega * ct.s * (cos);

    var rvx = ball.vx - vpx, rvy = ball.vy - vpy;
    var nx = ct.nx, ny = ct.ny;
    var vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      var impact = -vn;
      var e = impact > 32 ? f.restitution : 0;
      var j = (1 + e) * impact;
      ball.vx += j * nx;
      ball.vy += j * ny;

      // Friction relative to the moving surface (rubber grip enables cradling / trapping)
      var tx = -ny, ty = nx;
      var vt = rvx * tx + rvy * ty;
      var maxF = f.friction * j;
      // Static-grip boost: when nearly at rest and relative slide is tiny, kill it fully.
      if (Math.abs(f.omega) < 1.5 && Math.abs(vt) < 28) maxF = Math.max(maxF, Math.abs(vt) + 0.5);
      var dvt = clamp(-vt, -maxF, maxF);
      ball.vx += dvt * tx;
      ball.vy += dvt * ty;

      this._clampSpeed(ball);

      if (impact > 80 && (this._now - f._lastEventAt) > 0.06) {
        f._lastEventAt = this._now;
        this._emit({
          type: 'flipper', side: f.side, data: { side: f.side },
          collider: f, ball: ball, x: ct.qx, y: ct.qy,
          nx: nx, ny: ny, impact: impact, t: ct.t, omega: f.omega
        });
      }
    }
    return true;
  };

  World.prototype._projectOnce = function (ball) {
    for (var i = 0; i < this.colliders.length; i++) {
      var c = this.colliders[i];
      if (!c.enabled) continue;
      var ct = contactWithCollider(ball, c);
      if (ct) {
        ball.x += ct.nx * (ct.pen + SKIN);
        ball.y += ct.ny * (ct.pen + SKIN);
        if (ct.pen > this.stats.maxPenetrationFix) this.stats.maxPenetrationFix = ct.pen;
      }
    }
    for (var j = 0; j < this.flippers.length; j++) {
      var f = this.flippers[j];
      if (!f.enabled) continue;
      var ft = contactWithFlipper(ball, f);
      if (ft) {
        ball.x += ft.nx * (ft.pen + SKIN);
        ball.y += ft.ny * (ft.pen + SKIN);
        if (ft.pen > this.stats.maxPenetrationFix) this.stats.maxPenetrationFix = ft.pen;
      }
    }
  };

  /** Public projection pass: guarantees the ball is pushed out of every active collider. */
  World.prototype.projectBall = function (ball, iterations) {
    iterations = iterations || 3;
    for (var i = 0; i < iterations; i++) this._projectOnce(ball);
    return ball;
  };

  World.prototype._substep = function (h) {
    this.stats.substepCalls++;

    // 1. flippers move (kinematic)
    for (var fi = 0; fi < this.flippers.length; fi++) this._updateFlipper(this.flippers[fi], h);

    // 2. integrate balls
    var drag = Math.exp(-this.linearDrag * h);
    for (var bi = 0; bi < this.balls.length; bi++) {
      var ball = this.balls[bi];
      if (!ball.active) continue;

      ball.px = ball.x; ball.py = ball.y;
      ball.vx *= drag;
      ball.vy *= drag;
      ball.vx += this.gravity.x * h;
      ball.vy += this.gravity.y * h;
      this._clampSpeed(ball);

      ball.x += ball.vx * h;
      ball.y += ball.vy * h;

      // 3. collision solve: two iterations handle wedges / corners robustly
      for (var iter = 0; iter < 2; iter++) {
        for (var ci = 0; ci < this.colliders.length; ci++) {
          var c = this.colliders[ci];
          if (!c.enabled) continue;
          this._resolveCollider(ball, c);
        }
        for (var fj = 0; fj < this.flippers.length; fj++) {
          var f = this.flippers[fj];
          if (!f.enabled) continue;
          this._resolveFlipper(ball, f);
        }
      }

      // 4. strict projection + velocity clamp after all impulses
      this._projectOnce(ball);
      this._projectOnce(ball);
      this._clampSpeed(ball);
      this._nanGuard(ball);
    }
  };

  World.prototype.step = function (dt) {
    dt = dt != null ? dt : FIXED_DT;
    var n = this.substeps;
    var h = dt / n;
    var start = this.time;
    this.stats.frames++;

    for (var s = 0; s < n; s++) {
      this._now = start + (s + 1) * h;
      this._substep(h);
    }

    // Frame-end safety net: projection iterations + clamp + NaN guard.
    for (var i = 0; i < this.balls.length; i++) {
      var ball = this.balls[i];
      if (!ball.active) continue;
      this._projectOnce(ball);
      this._projectOnce(ball);
      this._projectOnce(ball);
      this._clampSpeed(ball);
      if (!this._nanGuard(ball)) {
        // remember a safe position for future recovery
        ball._safeX = ball.x; ball._safeY = ball.y;
      }
    }

    this.time += dt;
    this.frame++;
  };

  /** Minimum clearance (positive = separated) for a ball against everything. */
  World.prototype.measureBall = function (ball) {
    var worst = { clearance: Infinity, tag: 'none', type: 'none' };
    var br = ball.r;
    for (var i = 0; i < this.colliders.length; i++) {
      var c = this.colliders[i];
      if (!c.enabled) continue;
      var cl;
      if (c.type === 'segment') {
        var s = distPointSegment(ball.x, ball.y, c.ax, c.ay, c.bx, c.by);
        cl = s.dist - br - (c.r || 0);
      } else if (c.type === 'arc') {
        var a = closestOnArc(ball.x, ball.y, c.cx, c.cy, c.radius, c.a0, c.a1);
        cl = Math.hypot(ball.x - a.qx, ball.y - a.qy) - br - (c.r || 0);
      } else if (c.type === 'circle') {
        cl = Math.hypot(ball.x - c.x, ball.y - c.y) - br - c.radius - (c.r || 0);
      } else if (c.type === 'aabb') {
        var b = closestOnAABB(ball.x, ball.y, c.x1, c.y1, c.x2, c.y2);
        if (b.inside) cl = -(b.depth + br + (c.r || 0));
        else cl = Math.hypot(ball.x - b.qx, ball.y - b.qy) - br - (c.r || 0);
      } else {
        cl = Infinity;
      }
      if (cl < worst.clearance) worst = { clearance: cl, tag: c.tag, type: c.type };
    }
    for (var j = 0; j < this.flippers.length; j++) {
      var f = this.flippers[j];
      if (!f.enabled) continue;
      var cos = Math.cos(f.angle), sin = Math.sin(f.angle);
      var ex = f.px + cos * f.length, ey = f.py + sin * f.length;
      var d = distPointSegment(ball.x, ball.y, f.px, f.py, ex, ey);
      var clf = d.dist - br - f.radius;
      if (clf < worst.clearance) worst = { clearance: clf, tag: 'flipper-' + f.side, type: 'flipper' };
    }
    return worst;
  };

  World.prototype.getMinClearance = function () {
    var worst = { clearance: Infinity, tag: 'none', type: 'none' };
    for (var i = 0; i < this.balls.length; i++) {
      var b = this.balls[i];
      if (!b.active) continue;
      var m = this.measureBall(b);
      if (m.clearance < worst.clearance) worst = m;
    }
    return worst;
  };

  var api = {
    SUBSTEPS: SUBSTEPS,
    FIXED_DT: FIXED_DT,
    DEFAULT_MAX_SPEED: DEFAULT_MAX_SPEED,
    SKIN: SKIN,
    World: World,
    segment: segment,
    arc: arc,
    circle: circle,
    aabb: aabb,
    makeFlipper: makeFlipper,
    closestOnSegment: closestOnSegment,
    closestOnArc: closestOnArc,
    closestOnAABB: closestOnAABB,
    contactWithCollider: contactWithCollider,
    contactWithFlipper: contactWithFlipper,
    distPointSegment: distPointSegment,
    distPointAABB: distPointAABB
  };

  root.CyberPhysics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);