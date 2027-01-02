(function (root) {
  'use strict';

  var BoidsSim = root.BoidsSim = root.BoidsSim || {};

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  var MAX_TRAIL_POINTS = 40;

  var DEFAULT_CONFIG = {
    boidCount: 420,
    perceptionRadius: 68,
    separationRadius: 26,
    separationRatio: 0.38,
    fovAngleDeg: 270,
    separationWeight: 1.65,
    alignmentWeight: 1.25,
    cohesionWeight: 1.05,
    maxSpeed: 3.6,
    minSpeedRatio: 0.52,
    maxForce: 0.115,
    trailLength: 18,
    edgeMargin: 85,
    edgeTurnForce: 0.24,
    wanderStrength: 0.018,
    predatorRadius: 165,
    predatorWeight: 3.8,
    attractorRadius: 300,
    attractorWeight: 1.45,
    obstacleAvoidWeight: 3.2,
    debugMode: false,
    debugBoidIndex: 0
  };

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function normalizeAngleDelta(d) {
    if (d > Math.PI) {
      d -= TWO_PI;
      if (d > Math.PI) {
        d = ((d + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
      }
    } else if (d < -Math.PI) {
      d += TWO_PI;
      if (d < -Math.PI) {
        d = ((d + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
      }
    }
    return d;
  }

  /**
   * Core Craig Reynolds Boids Flocking Physics Engine tuned for
   * organic starling murmurations with SpatialGrid acceleration.
   *
   * Trail ring-buffer convention on each boid:
   * - trailX / trailY: pre-allocated Float32Array(MAX_TRAIL_POINTS)
   * - trailHead: index of the most recently recorded position (when trailCount > 0)
   * - trailCount: number of valid recorded samples in [0, MAX_TRAIL_POINTS]
   *   Oldest-to-newest iteration for len = Math.min(b.trailCount, trailLength):
   *     idx = (b.trailHead - len + 1 + k + MAX_TRAIL_POINTS) % MAX_TRAIL_POINTS  (k = 0..len-1)
   */
  class FlockingEngine {
    constructor(width, height, config) {
      this.width = Math.max(1, Number(width) || 800);
      this.height = Math.max(1, Number(height) || 600);

      var cfg = {};
      var key;
      for (key in DEFAULT_CONFIG) {
        if (hasOwn(DEFAULT_CONFIG, key)) {
          cfg[key] = DEFAULT_CONFIG[key];
        }
      }

      this._explicitSepRadius = false;
      if (config && typeof config === 'object') {
        for (key in config) {
          if (hasOwn(config, key) && config[key] !== undefined) {
            cfg[key] = config[key];
          }
        }
        if (hasOwn(config, 'separationRadiusOverride')) {
          if (typeof config.separationRadiusOverride === 'boolean') {
            this._explicitSepRadius = config.separationRadiusOverride;
          } else if (typeof config.separationRadiusOverride === 'number' && Number.isFinite(config.separationRadiusOverride)) {
            this._explicitSepRadius = true;
            cfg.separationRadius = config.separationRadiusOverride;
          }
        } else if (hasOwn(config, 'separationRadius') && config.separationRadius != null && Number.isFinite(Number(config.separationRadius))) {
          this._explicitSepRadius = true;
        }
      }

      this.config = cfg;
      if (!this._explicitSepRadius) {
        this.config.separationRadius = this._computeScaledSeparationRadius();
      }

      this._cosHalfFov = this.config.fovAngleDeg >= 360
        ? -1.0001
        : Math.cos((this.config.fovAngleDeg * 0.5) * DEG_TO_RAD);

      var cellSize = Math.max(4, Number(this.config.perceptionRadius) || DEFAULT_CONFIG.perceptionRadius);
      this.grid = new BoidsSim.SpatialGrid(this.width, this.height, cellSize);

      this._queryBuf = new Int32Array(2048);
      this._extOut = {
        predX: 0,
        predY: 0,
        attrX: 0,
        attrY: 0,
        obsX: 0,
        obsY: 0,
        panic: 0,
        urgencyBoost: 1
      };

      var initialCount = Math.max(0, Math.round(Number(this.config.boidCount) || 0));
      this._nextSteerX = new Float32Array(Math.max(64, initialCount));
      this._nextSteerY = new Float32Array(Math.max(64, initialCount));

      this._simTime = 0;
      this._nextBoidId = 0;
      this.debugSnapshot = null;
      this.boids = [];

      this.initBoids(initialCount);
    }

    _computeScaledSeparationRadius() {
      var pr = Math.max(4, Number(this.config.perceptionRadius) || DEFAULT_CONFIG.perceptionRadius);
      var ratio = (typeof this.config.separationRatio === 'number' && Number.isFinite(this.config.separationRatio) && this.config.separationRatio > 0)
        ? this.config.separationRatio
        : DEFAULT_CONFIG.separationRatio;
      var upper = Math.min(46, pr * 0.9);
      var lower = Math.min(14, upper);
      var scaled = Math.round(pr * ratio);
      if (scaled < lower) return lower;
      if (scaled > upper) return upper;
      return scaled;
    }

    getEffectiveSeparationRadius() {
      if (this._explicitSepRadius && this.config.separationRadius != null) {
        var r = Number(this.config.separationRadius);
        if (Number.isFinite(r) && r > 0) return r;
      }
      return this._computeScaledSeparationRadius();
    }

    getSeparationRadius() {
      return this.getEffectiveSeparationRadius();
    }

    _clampDebugIndex(idx) {
      var len = this.boids.length;
      if (len === 0) return 0;
      var n = Math.floor(Number(idx) || 0);
      if (n < 0) return 0;
      if (n >= len) return len - 1;
      return n;
    }

    _ensureBuffers(count) {
      if (this._nextSteerX.length < count) {
        var nextCap = Math.max(count, this._nextSteerX.length * 2);
        this._nextSteerX = new Float32Array(nextCap);
        this._nextSteerY = new Float32Array(nextCap);
      }
      if (this._queryBuf.length < count) {
        var qCap = Math.max(2048, count);
        this._queryBuf = new Int32Array(qCap);
      }
    }

    _createBoid(x, y, vx, vy) {
      var spd = Math.sqrt(vx * vx + vy * vy);
      var heading = spd > 1e-8 ? Math.atan2(vy, vx) : 0;
      return {
        id: this._nextBoidId++,
        x: x,
        y: y,
        vx: vx,
        vy: vy,
        ax: 0,
        ay: 0,
        speed: spd,
        heading: heading,
        prevHeading: heading,
        turnRate: 0,
        wingPhase: Math.random() * TWO_PI,
        wingSpeed: 0.19 + Math.random() * 0.11,
        size: 0.82 + Math.random() * 0.36,
        shade: Math.random(),
        panicLevel: 0,
        trailX: new Float32Array(MAX_TRAIL_POINTS),
        trailY: new Float32Array(MAX_TRAIL_POINTS),
        trailHead: MAX_TRAIL_POINTS - 1,
        trailCount: 0
      };
    }

    initBoids(count) {
      var target = Math.max(0, Math.round(Number(count) || 0));
      this.config.boidCount = target;
      this.boids = new Array(target);
      this._nextBoidId = 0;
      this.debugSnapshot = null;
      this._ensureBuffers(target);

      if (target === 0) {
        this.config.debugBoidIndex = 0;
        return;
      }

      var w = this.width;
      var h = this.height;
      var maxSpeed = Math.max(0.2, Number(this.config.maxSpeed) || DEFAULT_CONFIG.maxSpeed);
      var minSpeedRatio = Math.max(0.05, Math.min(0.95, Number(this.config.minSpeedRatio) || DEFAULT_CONFIG.minSpeedRatio));
      var minSpeed = maxSpeed * minSpeedRatio;
      var hiInitSpeed = Math.max(minSpeed, maxSpeed * 0.9);
      var speedSpan = Math.max(0, hiInitSpeed - minSpeed);

      var padX = Math.min(Math.max(24, this.config.edgeMargin * 0.75), w * 0.25);
      var padY = Math.min(Math.max(24, this.config.edgeMargin * 0.75), h * 0.25);
      var usableW = Math.max(10, w - padX * 2);
      var usableH = Math.max(10, h - padY * 2);

      // Build 2-3 wide sweeping sky-ribbon sub-flocks that weave across the whole twilight canvas
      var clusterCount = target < 12 ? 1 : (target < 150 ? 2 : 3);
      var clusters = [];
      var baseAngle = -0.18 + (Math.random() - 0.5) * 0.45;

      if (clusterCount === 1) {
        clusters.push({
          cx: w * 0.46,
          cy: h * 0.48,
          heading: baseAngle,
          rx: Math.min(140, usableW * 0.24),
          ry: Math.min(72, usableH * 0.18)
        });
      } else if (clusterCount === 2) {
        clusters.push({
          cx: w * 0.28,
          cy: h * 0.42,
          heading: baseAngle - 0.14,
          rx: Math.min(185, usableW * 0.28),
          ry: Math.min(74, usableH * 0.18)
        });
        clusters.push({
          cx: w * 0.62,
          cy: h * 0.56,
          heading: baseAngle + 0.34,
          rx: Math.min(185, usableW * 0.28),
          ry: Math.min(74, usableH * 0.18)
        });
      } else {
        clusters.push({
          cx: w * 0.22,
          cy: h * 0.36,
          heading: baseAngle + 0.18,
          rx: Math.min(195, usableW * 0.26),
          ry: Math.min(68, usableH * 0.16)
        });
        clusters.push({
          cx: w * 0.48,
          cy: h * 0.58,
          heading: baseAngle - 0.26,
          rx: Math.min(210, usableW * 0.28),
          ry: Math.min(72, usableH * 0.17)
        });
        clusters.push({
          cx: w * 0.68,
          cy: h * 0.32,
          heading: baseAngle + 0.52,
          rx: Math.min(175, usableW * 0.24),
          ry: Math.min(64, usableH * 0.15)
        });
      }

      var minBoundX = Math.min(12, w * 0.25);
      var maxBoundX = Math.max(minBoundX, w - minBoundX);
      var minBoundY = Math.min(12, h * 0.25);
      var maxBoundY = Math.max(minBoundY, h - minBoundY);

      for (var i = 0; i < target; i++) {
        var c = clusters[i % clusterCount];
        // Soft elliptical distribution aligned with the sub-flock's flight axis
        var r = Math.sqrt((Math.random() + Math.random()) * 0.5);
        var theta = Math.random() * TWO_PI;
        var localX = Math.cos(theta) * r * c.rx;
        var localY = Math.sin(theta) * r * c.ry;
        var cosH = Math.cos(c.heading);
        var sinH = Math.sin(c.heading);
        var bx = c.cx + localX * cosH - localY * sinH;
        var by = c.cy + localX * sinH + localY * cosH;

        if (bx < minBoundX) bx = minBoundX + Math.random() * 12;
        else if (bx > maxBoundX) bx = maxBoundX - Math.random() * 12;
        if (by < minBoundY) by = minBoundY + Math.random() * 12;
        else if (by > maxBoundY) by = maxBoundY - Math.random() * 12;

        var angle = c.heading + (Math.random() - 0.5) * 0.46;
        var spd = minSpeed + (0.28 + Math.random() * 0.72) * speedSpan;
        var vx = Math.cos(angle) * spd;
        var vy = Math.sin(angle) * spd;

        this.boids[i] = this._createBoid(bx, by, vx, vy);
      }

      this.config.debugBoidIndex = this._clampDebugIndex(this.config.debugBoidIndex);
    }

    setBoidCount(count) {
      var target = Math.max(0, Math.round(Number(count) || 0));
      this.config.boidCount = target;
      var current = this.boids.length;

      if (target === current) {
        this.config.debugBoidIndex = this._clampDebugIndex(this.config.debugBoidIndex);
        return;
      }

      if (target < current) {
        this.boids.length = target;
      } else {
        this._ensureBuffers(target);
        var w = this.width;
        var h = this.height;
        var maxSpeed = Math.max(0.2, Number(this.config.maxSpeed) || DEFAULT_CONFIG.maxSpeed);
        var minSpeedRatio = Math.max(0.05, Math.min(0.95, Number(this.config.minSpeedRatio) || DEFAULT_CONFIG.minSpeedRatio));
        var minSpeed = maxSpeed * minSpeedRatio;
        var hiInitSpeed = Math.max(minSpeed, maxSpeed * 0.9);
        var speedSpan = Math.max(0, hiInitSpeed - minSpeed);

        var pad = Math.min(16, w * 0.25, h * 0.25);
        var maxX = Math.max(pad, w - pad);
        var maxY = Math.max(pad, h - pad);

        var existingCount = current;
        for (var i = current; i < target; i++) {
          var bx, by, angle;
          if (existingCount > 0) {
            var ref = this.boids[Math.floor(Math.random() * existingCount)];
            var offsetAngle = Math.random() * TWO_PI;
            var offsetDist = 20 + Math.random() * 65;
            bx = ref.x + Math.cos(offsetAngle) * offsetDist;
            by = ref.y + Math.sin(offsetAngle) * offsetDist;
            angle = ref.heading + (Math.random() - 0.5) * 0.5;
          } else {
            bx = w * (0.25 + Math.random() * 0.5);
            by = h * (0.25 + Math.random() * 0.5);
            angle = Math.random() * TWO_PI;
          }
          if (bx < pad) bx = pad;
          else if (bx > maxX) bx = maxX;
          if (by < pad) by = pad;
          else if (by > maxY) by = maxY;

          var spd = minSpeed + (0.3 + Math.random() * 0.7) * speedSpan;
          this.boids.push(this._createBoid(bx, by, Math.cos(angle) * spd, Math.sin(angle) * spd));
        }
      }

      var newDebugIdx = this._clampDebugIndex(this.config.debugBoidIndex);
      if (newDebugIdx !== this.config.debugBoidIndex) {
        this.config.debugBoidIndex = newDebugIdx;
      }
      if (this.debugSnapshot && (target === 0 || this.debugSnapshot.boidIndex >= target)) {
        this.debugSnapshot = null;
      }
    }

    updateConfig(partial) {
      if (!partial || typeof partial !== 'object') return;

      var prevPerception = this.config.perceptionRadius;
      var prevFov = this.config.fovAngleDeg;
      var prevBoidCount = this.config.boidCount;
      var prevDebugIdx = this.config.debugBoidIndex;
      var sepScaleDirty = false;

      if (hasOwn(partial, 'separationRadiusOverride')) {
        if (typeof partial.separationRadiusOverride === 'boolean') {
          this._explicitSepRadius = partial.separationRadiusOverride;
          sepScaleDirty = true;
        } else if (typeof partial.separationRadiusOverride === 'number' && Number.isFinite(partial.separationRadiusOverride)) {
          this._explicitSepRadius = true;
          this.config.separationRadius = partial.separationRadiusOverride;
        }
      }

      if (hasOwn(partial, 'separationRadius')) {
        if (partial.separationRadius == null) {
          this._explicitSepRadius = false;
          sepScaleDirty = true;
        } else if (Number.isFinite(Number(partial.separationRadius))) {
          this._explicitSepRadius = true;
          this.config.separationRadius = Number(partial.separationRadius);
        }
      }

      for (var key in partial) {
        if (!hasOwn(partial, key) || partial[key] === undefined) continue;
        if (key === 'separationRadius' || key === 'separationRadiusOverride') continue;
        this.config[key] = partial[key];
      }

      if (this.config.perceptionRadius !== prevPerception || hasOwn(partial, 'separationRatio') || sepScaleDirty) {
        if (!this._explicitSepRadius) {
          this.config.separationRadius = this._computeScaledSeparationRadius();
        }
      }

      if (this.config.fovAngleDeg !== prevFov) {
        var clampedFov = Math.max(10, Math.min(360, Number(this.config.fovAngleDeg) || DEFAULT_CONFIG.fovAngleDeg));
        this.config.fovAngleDeg = clampedFov;
        this._cosHalfFov = clampedFov >= 360
          ? -1.0001
          : Math.cos((clampedFov * 0.5) * DEG_TO_RAD);
      }

      if (this.config.perceptionRadius !== prevPerception) {
        var newCell = Math.max(4, Number(this.config.perceptionRadius) || DEFAULT_CONFIG.perceptionRadius);
        this.grid.resize(this.width, this.height, newCell);
      }

      if (hasOwn(partial, 'boidCount') && this.config.boidCount !== prevBoidCount) {
        this.setBoidCount(this.config.boidCount);
      }

      this.config.debugBoidIndex = this._clampDebugIndex(this.config.debugBoidIndex);
      if (this.config.debugBoidIndex !== prevDebugIdx) {
        this.debugSnapshot = null;
      }
      if (hasOwn(partial, 'debugMode') && !this.config.debugMode) {
        this.debugSnapshot = null;
      }
    }

    resize(width, height) {
      var w = Math.max(1, Number(width) || this.width);
      var h = Math.max(1, Number(height) || this.height);
      this.width = w;
      this.height = h;
      this.grid.resize(w, h, Math.max(4, Number(this.config.perceptionRadius) || DEFAULT_CONFIG.perceptionRadius));

      var padX = Math.min(8, w * 0.25);
      var padY = Math.min(8, h * 0.25);
      var maxX = Math.max(padX, w - padX);
      var maxY = Math.max(padY, h - padY);

      var boids = this.boids;
      for (var i = 0; i < boids.length; i++) {
        var b = boids[i];
        if (b.x < padX) b.x = padX;
        else if (b.x > maxX) b.x = maxX;
        if (b.y < padY) b.y = padY;
        else if (b.y > maxY) b.y = maxY;
      }
    }

    _computeBoidSteering(i, dt, interaction, captureDebug) {
      var boids = this.boids;
      var count = boids.length;
      var b = boids[i];
      var cfg = this.config;

      var bx = b.x;
      var by = b.y;
      var bvx = b.vx;
      var bvy = b.vy;

      var spdSq = bvx * bvx + bvy * bvy;
      var hx, hy;
      if (spdSq > 1e-10) {
        var invSpd = 1 / Math.sqrt(spdSq);
        hx = bvx * invSpd;
        hy = bvy * invSpd;
      } else {
        var fallbackH = Number.isFinite(b.heading) ? b.heading : 0;
        hx = Math.cos(fallbackH);
        hy = Math.sin(fallbackH);
      }

      var perceptionRadius = Math.max(1, Number(cfg.perceptionRadius) || DEFAULT_CONFIG.perceptionRadius);
      var perceptionRadiusSq = perceptionRadius * perceptionRadius;
      var sepRadius = this.getEffectiveSeparationRadius();
      var emergencySepRadius = sepRadius * 0.5;
      var cosHalfFov = this._cosHalfFov;

      var sepWeight = Number(cfg.separationWeight) || 0;
      var aliWeight = Number(cfg.alignmentWeight) || 0;
      var cohWeight = Number(cfg.cohesionWeight) || 0;
      var maxSpeed = Math.max(0.2, Number(cfg.maxSpeed) || DEFAULT_CONFIG.maxSpeed);
      var maxForce = Math.max(0.001, Number(cfg.maxForce) || DEFAULT_CONFIG.maxForce);
      var maxForceSq = maxForce * maxForce;

      var queryBuf = this._queryBuf;
      var qRes = this.grid.query(bx, by, perceptionRadius, queryBuf);
      var qBuf = queryBuf;
      var qLen = 0;
      if (typeof qRes === 'number') {
        qLen = qRes;
      } else if (qRes && typeof qRes.length === 'number') {
        qBuf = qRes;
        qLen = qRes.length;
      }

      var sepX = 0, sepY = 0, sepCount = 0;
      var aliX = 0, aliY = 0, aliCount = 0;
      var cohX = 0, cohY = 0, cohCount = 0;
      var debugNeighbors = captureDebug ? [] : null;

      for (var k = 0; k < qLen; k++) {
        var j = qBuf[k];
        if (j === i || j < 0 || j >= count) continue;

        var other = boids[j];
        var dx = other.x - bx;
        var dy = other.y - by;
        var distSq = dx * dx + dy * dy;
        if (distSq >= perceptionRadiusSq || distSq < 1e-8) continue;

        var dist = Math.sqrt(distSq);
        var invDist = 1 / dist;
        var dot = (dx * hx + dy * hy) * invDist;

        if (dot >= cosHalfFov) {
          aliX += other.vx;
          aliY += other.vy;
          aliCount++;

          cohX += other.x;
          cohY += other.y;
          cohCount++;

          if (captureDebug) {
            debugNeighbors.push(j);
          }

          if (dist < sepRadius) {
            var falloff = (sepRadius - dist) / sepRadius;
            var repWeight = falloff / (dist > 4 ? dist : 4);
            sepX -= dx * invDist * repWeight;
            sepY -= dy * invDist * repWeight;
            sepCount++;
          }
        } else if (dist < emergencySepRadius) {
          // Gentle anti-overlap separation outside FOV so birds never clip directly on top of each other
          var eFalloff = (emergencySepRadius - dist) / (emergencySepRadius > 1 ? emergencySepRadius : 1);
          var eWeight = (0.45 * eFalloff) / (dist > 4 ? dist : 4);
          sepX -= dx * invDist * eWeight;
          sepY -= dy * invDist * eWeight;
          sepCount++;
        }
      }

      // 1. Separation steering (Craig Reynolds)
      var sepForceX = 0, sepForceY = 0;
      if (sepCount > 0 && sepWeight !== 0) {
        var sepMagSq = sepX * sepX + sepY * sepY;
        if (sepMagSq > 1e-12) {
          var sepScale = maxSpeed / Math.sqrt(sepMagSq);
          var stx = sepX * sepScale - bvx;
          var sty = sepY * sepScale - bvy;
          var stSq = stx * stx + sty * sty;
          if (stSq > maxForceSq) {
            var sClamp = maxForce / Math.sqrt(stSq);
            stx *= sClamp;
            sty *= sClamp;
          }
          sepForceX = stx * sepWeight;
          sepForceY = sty * sepWeight;
        }
      }

      // 2. Alignment steering (Craig Reynolds)
      var aliForceX = 0, aliForceY = 0;
      if (aliCount > 0 && aliWeight !== 0) {
        var avgVx = aliX / aliCount;
        var avgVy = aliY / aliCount;
        var aliMagSq = avgVx * avgVx + avgVy * avgVy;
        if (aliMagSq > 1e-12) {
          var aliScale = maxSpeed / Math.sqrt(aliMagSq);
          var atx = avgVx * aliScale - bvx;
          var aty = avgVy * aliScale - bvy;
          var atSq = atx * atx + aty * aty;
          if (atSq > maxForceSq) {
            var aClamp = maxForce / Math.sqrt(atSq);
            atx *= aClamp;
            aty *= aClamp;
          }
          aliForceX = atx * aliWeight;
          aliForceY = aty * aliWeight;
        }
      }

      // 3. Cohesion steering (Craig Reynolds)
      var cohForceX = 0, cohForceY = 0;
      if (cohCount > 0 && cohWeight !== 0) {
        var toCx = (cohX / cohCount) - bx;
        var toCy = (cohY / cohCount) - by;
        var cohMagSq = toCx * toCx + toCy * toCy;
        if (cohMagSq > 1e-12) {
          var cohScale = maxSpeed / Math.sqrt(cohMagSq);
          var ctx = toCx * cohScale - bvx;
          var cty = toCy * cohScale - bvy;
          var ctSq = ctx * ctx + cty * cty;
          if (ctSq > maxForceSq) {
            var cClamp = maxForce / Math.sqrt(ctSq);
            ctx *= cClamp;
            cty *= cClamp;
          }
          cohForceX = ctx * cohWeight;
          cohForceY = cty * cohWeight;
        }
      }

      // 4. Soft progressive boundary steering
      var bndX = 0, bndY = 0;
      var edgeMargin = Number(cfg.edgeMargin) || 0;
      var edgeTurnForce = Number(cfg.edgeTurnForce) || 0;
      var effMargin = Math.min(edgeMargin, this.width * 0.35, this.height * 0.35);
      if (effMargin > 0 && edgeTurnForce !== 0) {
        var width = this.width;
        var height = this.height;
        if (bx < effMargin) {
          var tL = (effMargin - bx) / effMargin;
          if (tL > 1) tL = 1;
          var fL = edgeTurnForce * (tL * tL * (0.4 + 0.6 * tL));
          bndX += fL;
          if (bvx < 0 && Math.abs(bvy) < maxSpeed * 0.25) {
            bndY += (by < height * 0.5 ? 0.16 : -0.16) * fL;
          }
        } else if (bx > width - effMargin) {
          var tR = (bx - (width - effMargin)) / effMargin;
          if (tR > 1) tR = 1;
          var fR = edgeTurnForce * (tR * tR * (0.4 + 0.6 * tR));
          bndX -= fR;
          if (bvx > 0 && Math.abs(bvy) < maxSpeed * 0.25) {
            bndY += (by < height * 0.5 ? 0.16 : -0.16) * fR;
          }
        }

        if (by < effMargin) {
          var tT = (effMargin - by) / effMargin;
          if (tT > 1) tT = 1;
          var fT = edgeTurnForce * (tT * tT * (0.4 + 0.6 * tT));
          bndY += fT;
          if (bvy < 0 && Math.abs(bvx) < maxSpeed * 0.25) {
            bndX += (bx < width * 0.5 ? 0.16 : -0.16) * fT;
          }
        } else if (by > height - effMargin) {
          var tB = (by - (height - effMargin)) / effMargin;
          if (tB > 1) tB = 1;
          var fB = edgeTurnForce * (tB * tB * (0.4 + 0.6 * tB));
          bndY -= fB;
          if (bvy > 0 && Math.abs(bvx) < maxSpeed * 0.25) {
            bndX += (bx < width * 0.5 ? 0.16 : -0.16) * fB;
          }
        }
      }

      // 5. Subtle low-frequency murmuration wind / wander perpendicular to heading
      var wndX = 0, wndY = 0;
      var wanderStrength = Number(cfg.wanderStrength) || 0;
      if (wanderStrength > 0) {
        var wavePhase = this._simTime * 0.011 + bx * 0.0028 + by * 0.0024 + (b.id % 17) * 0.035;
        var wave = Math.sin(wavePhase) * 0.72 + Math.cos(wavePhase * 0.53 + 1.3) * 0.28;
        var wMag = wanderStrength * wave;
        wndX = -hy * wMag;
        wndY = hx * wMag;
      }

      // 6. External interaction forces (predator, attractor, obstacles)
      var extPredX = 0, extPredY = 0;
      var extAttrX = 0, extAttrY = 0;
      var extObsX = 0, extObsY = 0;
      var urgencyBoost = 1.0;

      if (interaction && typeof interaction.computeBoidInteraction === 'function') {
        var extOut = this._extOut;
        extOut.predX = 0;
        extOut.predY = 0;
        extOut.attrX = 0;
        extOut.attrY = 0;
        extOut.obsX = 0;
        extOut.obsY = 0;
        extOut.panic = 0;
        extOut.urgencyBoost = 1.0;

        interaction.computeBoidInteraction(b, cfg, extOut);

        if (Number.isFinite(extOut.predX)) extPredX = extOut.predX;
        if (Number.isFinite(extOut.predY)) extPredY = extOut.predY;
        if (Number.isFinite(extOut.attrX)) extAttrX = extOut.attrX;
        if (Number.isFinite(extOut.attrY)) extAttrY = extOut.attrY;
        if (Number.isFinite(extOut.obsX)) extObsX = extOut.obsX;
        if (Number.isFinite(extOut.obsY)) extObsY = extOut.obsY;

        var targetPanic = Number.isFinite(extOut.panic) ? extOut.panic : 0;
        if (targetPanic < 0) targetPanic = 0;
        else if (targetPanic > 1) targetPanic = 1;

        if (dt > 0) {
          var panicLerp = targetPanic > b.panicLevel
            ? Math.min(1, 0.28 * dt)
            : Math.min(1, 0.045 * dt);
          b.panicLevel += (targetPanic - b.panicLevel) * panicLerp;
          if (b.panicLevel < 1e-4) b.panicLevel = 0;
        }

        if (Number.isFinite(extOut.urgencyBoost) && extOut.urgencyBoost > 1.0) {
          urgencyBoost = extOut.urgencyBoost;
        }
      } else if (dt > 0 && b.panicLevel > 0) {
        b.panicLevel *= Math.max(0, 1 - 0.05 * dt);
        if (b.panicLevel < 1e-4) b.panicLevel = 0;
      }

      // Selfish-herd periphery regrouping when fleeing predator
      if (b.panicLevel > 0.05 && cohCount > 0) {
        var peripheryFactor = cohCount < 16 ? (1.0 - cohCount / 24) : 0.33;
        var cohBoost = 1.0 + b.panicLevel * 0.55 * peripheryFactor * (urgencyBoost < 2.0 ? urgencyBoost : 2.0);
        cohForceX *= cohBoost;
        cohForceY *= cohBoost;
      }

      // 7. Combine and clamp total steering force
      var totalX = sepForceX + aliForceX + cohForceX + bndX + wndX + extPredX + extAttrX + extObsX;
      var totalY = sepForceY + aliForceY + cohForceY + bndY + wndY + extPredY + extAttrY + extObsY;

      var forceLimit = maxForce * urgencyBoost;
      var totalMagSq = totalX * totalX + totalY * totalY;
      if (totalMagSq > forceLimit * forceLimit) {
        var fClamp = forceLimit / Math.sqrt(totalMagSq);
        totalX *= fClamp;
        totalY *= fClamp;
      }

      if (!Number.isFinite(totalX)) totalX = 0;
      if (!Number.isFinite(totalY)) totalY = 0;

      this._nextSteerX[i] = totalX;
      this._nextSteerY[i] = totalY;

      if (captureDebug) {
        this.debugSnapshot = {
          boidIndex: i,
          x: bx,
          y: by,
          vx: bvx,
          vy: bvy,
          heading: spdSq > 1e-10 ? Math.atan2(bvy, bvx) : (Number.isFinite(b.heading) ? b.heading : 0),
          perceptionRadius: perceptionRadius,
          separationRadius: sepRadius,
          fovAngleDeg: cfg.fovAngleDeg,
          neighborIndices: debugNeighbors,
          forces: {
            separation: { x: sepForceX, y: sepForceY },
            alignment: { x: aliForceX, y: aliForceY },
            cohesion: { x: cohForceX, y: cohForceY },
            predator: { x: extPredX, y: extPredY },
            attractor: { x: extAttrX, y: extAttrY },
            obstacle: { x: extObsX, y: extObsY },
            boundary: { x: bndX, y: bndY },
            wander: { x: wndX, y: wndY },
            net: { x: totalX, y: totalY }
          }
        };
      }
    }

    step(dtNorm, interaction) {
      var dt = (typeof dtNorm === 'number' && Number.isFinite(dtNorm)) ? dtNorm : 1;
      if (dt < 0.25) dt = 0.25;
      else if (dt > 2.0) dt = 2.0;

      this._simTime += dt;

      var boids = this.boids;
      var count = boids.length;
      if (count === 0) {
        this.debugSnapshot = null;
        return;
      }

      this._ensureBuffers(count);

      var grid = this.grid;
      grid.clear();
      for (var g = 0; g < count; g++) {
        var bg = boids[g];
        grid.insert(g, bg.x, bg.y);
      }

      var cfg = this.config;
      var debugEnabled = !!cfg.debugMode;
      var debugIdx = this._clampDebugIndex(cfg.debugBoidIndex);
      var extInteraction = (interaction && typeof interaction.computeBoidInteraction === 'function') ? interaction : null;

      // Pass 1: compute steering forces synchronously from the current frame snapshot
      for (var i = 0; i < count; i++) {
        this._computeBoidSteering(i, dt, extInteraction, debugEnabled && i === debugIdx);
      }

      // Pass 2: integrate velocity, position, heading, wing phase, and flight trail
      var nextSteerX = this._nextSteerX;
      var nextSteerY = this._nextSteerY;
      var maxSpeed = Math.max(0.2, Number(cfg.maxSpeed) || DEFAULT_CONFIG.maxSpeed);
      var minSpeedRatio = Math.max(0.05, Math.min(0.98, Number(cfg.minSpeedRatio) || DEFAULT_CONFIG.minSpeedRatio));
      var minSpeed = maxSpeed * minSpeedRatio;
      var width = this.width;
      var height = this.height;
      var minX = Math.min(2, width * 0.5);
      var maxX = Math.max(minX, width - 2);
      var minY = Math.min(2, height * 0.5);
      var maxY = Math.max(minY, height - 2);
      var invMaxSpeed = 1 / maxSpeed;

      for (var j = 0; j < count; j++) {
        var b = boids[j];
        var ax = nextSteerX[j];
        var ay = nextSteerY[j];

        b.ax = ax;
        b.ay = ay;

        var nvx = b.vx + ax * dt;
        var nvy = b.vy + ay * dt;

        var effectiveMaxSpeed = maxSpeed * (1 + b.panicLevel * 0.45);
        var nSpdSq = nvx * nvx + nvy * nvy;
        var nSpd;
        if (!Number.isFinite(nSpdSq) || nSpdSq < 1e-10) {
          var hFallback = Number.isFinite(b.heading) ? b.heading : 0;
          nvx = Math.cos(hFallback) * minSpeed;
          nvy = Math.sin(hFallback) * minSpeed;
          nSpd = minSpeed;
        } else {
          nSpd = Math.sqrt(nSpdSq);
          if (nSpd > effectiveMaxSpeed) {
            var sHi = effectiveMaxSpeed / nSpd;
            nvx *= sHi;
            nvy *= sHi;
            nSpd = effectiveMaxSpeed;
          } else if (nSpd < minSpeed) {
            var sLo = minSpeed / nSpd;
            nvx *= sLo;
            nvy *= sLo;
            nSpd = minSpeed;
          }
        }

        var nx = b.x + nvx * dt;
        var ny = b.y + nvy * dt;

        if (!Number.isFinite(nx)) nx = width * 0.5;
        if (!Number.isFinite(ny)) ny = height * 0.5;

        // Hard safety clamp inside [2, width - 2] x [2, height - 2]
        if (nx < minX) {
          nx = minX;
          if (nvx < 0) nvx = -nvx;
        } else if (nx > maxX) {
          nx = maxX;
          if (nvx > 0) nvx = -nvx;
        }
        if (ny < minY) {
          ny = minY;
          if (nvy < 0) nvy = -nvy;
        } else if (ny > maxY) {
          ny = maxY;
          if (nvy > 0) nvy = -nvy;
        }

        b.x = nx;
        b.y = ny;
        b.vx = nvx;
        b.vy = nvy;
        b.speed = nSpd;

        var prevH = Number.isFinite(b.heading) ? b.heading : 0;
        var newH = Math.atan2(nvy, nvx);
        b.prevHeading = prevH;
        b.heading = newH;
        b.turnRate = normalizeAngleDelta(newH - prevH);

        b.wingPhase += (b.wingSpeed + (nSpd * invMaxSpeed) * 0.14 + b.panicLevel * 0.18) * dt;
        if (b.wingPhase > TWO_PI * 1000) {
          b.wingPhase %= TWO_PI;
        }

        var head = (b.trailHead + 1) % MAX_TRAIL_POINTS;
        b.trailHead = head;
        b.trailX[head] = nx;
        b.trailY[head] = ny;
        if (b.trailCount < MAX_TRAIL_POINTS) {
          b.trailCount++;
        }
      }

      if (debugEnabled && this.debugSnapshot && this.debugSnapshot.boidIndex === debugIdx) {
        var db = boids[debugIdx];
        this.debugSnapshot.x = db.x;
        this.debugSnapshot.y = db.y;
        this.debugSnapshot.vx = db.vx;
        this.debugSnapshot.vy = db.vy;
        this.debugSnapshot.heading = db.heading;
      }
    }

    selectNearestBoid(x, y, maxDist) {
      var boids = this.boids;
      var count = boids.length;
      if (count === 0) return -1;

      var limit = (maxDist === undefined) ? 60 : Number(maxDist);
      var useLimit = Number.isFinite(limit) && limit > 0;
      var limitSq = useLimit ? limit * limit : Infinity;

      var bestIdx = -1;
      var bestDistSq = limitSq;

      for (var i = 0; i < count; i++) {
        var dx = boids[i].x - x;
        var dy = boids[i].y - y;
        var dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1) {
        this.config.debugBoidIndex = bestIdx;
        this.debugSnapshot = null;
      }
      return bestIdx;
    }

    getDebugSnapshot(interaction) {
      var count = this.boids.length;
      if (count === 0) return null;

      var idx = this._clampDebugIndex(this.config.debugBoidIndex);
      if (this.debugSnapshot && this.debugSnapshot.boidIndex === idx) {
        return this.debugSnapshot;
      }

      if (this.config.debugMode) {
        this._ensureBuffers(count);
        var grid = this.grid;
        grid.clear();
        for (var i = 0; i < count; i++) {
          grid.insert(i, this.boids[i].x, this.boids[i].y);
        }
        var extInteraction = (interaction && typeof interaction.computeBoidInteraction === 'function') ? interaction : null;
        this._computeBoidSteering(idx, 0, extInteraction, true);
        return this.debugSnapshot;
      }

      return this.debugSnapshot;
    }

    clearTrails() {
      var boids = this.boids;
      for (var i = 0; i < boids.length; i++) {
        boids[i].trailCount = 0;
        boids[i].trailHead = MAX_TRAIL_POINTS - 1;
      }
    }

    resetFlock() {
      this._simTime = 0;
      this.debugSnapshot = null;
      this.initBoids(this.config.boidCount);
    }
  }

  BoidsSim.DEFAULT_CONFIG = DEFAULT_CONFIG;
  BoidsSim.MAX_TRAIL_POINTS = MAX_TRAIL_POINTS;
  BoidsSim.FlockingEngine = FlockingEngine;
})(typeof window !== 'undefined' ? window : globalThis);
