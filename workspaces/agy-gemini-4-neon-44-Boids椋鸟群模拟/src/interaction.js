(function (root) {
  'use strict';

  var BoidsSim = root.BoidsSim = root.BoidsSim || {};

  var TWO_PI = Math.PI * 2;
  var DEFAULT_OBSTACLE_RADIUS = 34;
  var MAX_OBSTACLES = 24;
  var OBSTACLE_REMOVE_PADDING = 8;
  var OBSTACLE_AVOID_BUFFER = 48;
  var OBSTACLE_CLEARANCE_PAD = 3.5;
  var OBSTACLE_LOOKAHEAD_STEPS = 9;
  var DEFAULT_PREDATOR_RADIUS = 165;
  var DEFAULT_PREDATOR_WEIGHT = 3.8;
  var DEFAULT_ATTRACTOR_RADIUS = 300;
  var DEFAULT_ATTRACTOR_WEIGHT = 1.45;
  var DEFAULT_OBSTACLE_WEIGHT = 3.2;
  var DEFAULT_MAX_FORCE = 0.115;
  var ATTRACTOR_ORBIT_RADIUS = 64;

  function isValidMode(mode) {
    return mode === 'predator' || mode === 'attractor' || mode === 'obstacle';
  }

  function clampCoord(value, min, max) {
    if (min > max) {
      return (min + max) * 0.5;
    }
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeAngleDelta(delta) {
    if (delta > Math.PI) {
      delta -= TWO_PI;
      if (delta > Math.PI) {
        delta = ((delta + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
      }
    } else if (delta < -Math.PI) {
      delta += TWO_PI;
      if (delta < -Math.PI) {
        delta = ((delta + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
      }
    }
    return delta;
  }

  function nowTimestamp() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Interactive mouse roles (Predator hawk, Attractor lure) and cylindrical
   * obstacle physics for the Boids Starling Murmuration simulation.
   */
  class InteractionManager {
    constructor(width, height) {
      var safeW = Math.max(1, Number(width) || 800);
      var safeH = Math.max(1, Number(height) || 600);

      this.width = safeW;
      this.height = safeH;
      this.mode = 'predator';

      this.pointer = {
        x: safeW * 0.5,
        y: safeH * 0.5,
        active: false,
        down: false
      };

      this.predator = {
        x: safeW * 0.5,
        y: safeH * 0.5,
        vx: 0,
        vy: 0,
        heading: 0,
        wingPhase: 0,
        active: false,
        alpha: 0,
        pulsePhase: 0,
        swoopIntensity: 0
      };

      this.attractor = {
        x: safeW * 0.5,
        y: safeH * 0.5,
        active: false,
        alpha: 0,
        pulsePhase: 0,
        swirlDir: 1
      };

      this.obstacles = [];
      this._nextObstacleId = 1;
    }

    resize(width, height) {
      var safeW = Math.max(1, Number(width) || this.width);
      var safeH = Math.max(1, Number(height) || this.height);
      this.width = safeW;
      this.height = safeH;

      this.pointer.x = clampCoord(this.pointer.x, 0, safeW);
      this.pointer.y = clampCoord(this.pointer.y, 0, safeH);
      this.predator.x = clampCoord(this.predator.x, 0, safeW);
      this.predator.y = clampCoord(this.predator.y, 0, safeH);
      this.attractor.x = clampCoord(this.attractor.x, 0, safeW);
      this.attractor.y = clampCoord(this.attractor.y, 0, safeH);

      var obstacles = this.obstacles;
      for (var i = 0; i < obstacles.length; i++) {
        var obs = obstacles[i];
        var r = obs.radius;
        obs.x = clampCoord(obs.x, r, safeW - r);
        obs.y = clampCoord(obs.y, r, safeH - r);
      }
    }

    setMode(mode) {
      if (!isValidMode(mode)) {
        return this.mode;
      }

      this.mode = mode;

      if (mode !== 'predator') {
        this.predator.active = false;
        this.predator.alpha = 0;
        this.predator.vx = 0;
        this.predator.vy = 0;
        this.predator.swoopIntensity = 0;
      } else if (this.pointer.active) {
        this.predator.x = this.pointer.x;
        this.predator.y = this.pointer.y;
        this.predator.vx = 0;
        this.predator.vy = 0;
        this.predator.swoopIntensity = 0;
        this.predator.active = true;
      }

      if (mode !== 'attractor') {
        this.attractor.active = false;
        this.attractor.alpha = 0;
      } else if (this.pointer.active) {
        this.attractor.x = this.pointer.x;
        this.attractor.y = this.pointer.y;
        this.attractor.active = true;
      }

      return this.mode;
    }

    setPointer(x, y, active, snap) {
      var isActive = active === undefined ? true : !!active;
      var shouldSnap = !!snap;
      var wasActive = this.pointer.active;

      var px = Number.isFinite(x) ? x : this.pointer.x;
      var py = Number.isFinite(y) ? y : this.pointer.y;
      px = clampCoord(px, 0, this.width);
      py = clampCoord(py, 0, this.height);

      this.pointer.x = px;
      this.pointer.y = py;
      this.pointer.active = isActive;

      if (isActive && (shouldSnap || !wasActive)) {
        this.predator.x = px;
        this.predator.y = py;
        this.predator.vx = 0;
        this.predator.vy = 0;
        this.predator.swoopIntensity = 0;
        if (this.mode === 'predator') {
          this.predator.active = true;
        }

        this.attractor.x = px;
        this.attractor.y = py;
        if (this.mode === 'attractor') {
          this.attractor.active = true;
        }
      }
    }

    clearPointer() {
      this.pointer.active = false;
      this.pointer.down = false;
    }

    addObstacle(x, y, radius) {
      var r = (typeof radius === 'number' && Number.isFinite(radius) && radius > 0)
        ? Math.max(4, radius)
        : DEFAULT_OBSTACLE_RADIUS;

      var rawX = Number.isFinite(x) ? x : this.width * 0.5;
      var rawY = Number.isFinite(y) ? y : this.height * 0.5;
      var cx = clampCoord(rawX, r, this.width - r);
      var cy = clampCoord(rawY, r, this.height - r);

      var obstacle = {
        id: this._nextObstacleId++,
        x: cx,
        y: cy,
        radius: r,
        createdAt: nowTimestamp(),
        hitGlow: 0
      };

      this.obstacles.push(obstacle);
      while (this.obstacles.length > MAX_OBSTACLES) {
        this.obstacles.shift();
      }

      return obstacle;
    }

    removeObstacleAt(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return false;
      }

      var obstacles = this.obstacles;
      for (var i = obstacles.length - 1; i >= 0; i--) {
        var obs = obstacles[i];
        var dx = x - obs.x;
        var dy = y - obs.y;
        var hitRadius = obs.radius + OBSTACLE_REMOVE_PADDING;
        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          obstacles.splice(i, 1);
          return true;
        }
      }

      return false;
    }

    clearObstacles() {
      this.obstacles.length = 0;
    }

    handleCanvasClick(x, y, engine, opts) {
      var options = opts || {};

      if (options.button === 2) {
        var removed = this.removeObstacleAt(x, y);
        return { action: removed ? 'obstacle-removed' : 'none' };
      }

      if (this.mode === 'obstacle') {
        var obstacle = this.addObstacle(x, y, options.radius || DEFAULT_OBSTACLE_RADIUS);
        return { action: 'obstacle-added', obstacle: obstacle };
      }

      if (engine && engine.config && engine.config.debugMode) {
        if (typeof engine.selectNearestBoid === 'function') {
          engine.selectNearestBoid(x, y, 75);
        }
        return { action: 'boid-selected', boidIndex: engine.config.debugBoidIndex };
      }

      return { action: 'none' };
    }

    update(dtNorm) {
      var dt = (typeof dtNorm === 'number' && Number.isFinite(dtNorm)) ? dtNorm : 1;
      if (dt < 0.25) dt = 0.25;
      else if (dt > 2.0) dt = 2.0;

      // 1. Animate Predator raptor state
      var pred = this.predator;
      if (this.mode === 'predator' && this.pointer.active) {
        pred.active = true;
        pred.alpha += (1 - pred.alpha) * Math.min(1, 0.28 * dt);
        if (pred.alpha > 0.995) pred.alpha = 1;

        var pdx = this.pointer.x - pred.x;
        var pdy = this.pointer.y - pred.y;
        var desiredVx = pdx * 0.24;
        var desiredVy = pdy * 0.24;
        var desiredSpdSq = desiredVx * desiredVx + desiredVy * desiredVy;
        var maxPredSpd = 24;
        if (desiredSpdSq > maxPredSpd * maxPredSpd) {
          var spdScale = maxPredSpd / Math.sqrt(desiredSpdSq);
          desiredVx *= spdScale;
          desiredVy *= spdScale;
        }

        var velLerp = Math.min(1, 0.36 * dt);
        pred.vx += (desiredVx - pred.vx) * velLerp;
        pred.vy += (desiredVy - pred.vy) * velLerp;

        pred.x = clampCoord(pred.x + pred.vx * dt, 0, this.width);
        pred.y = clampCoord(pred.y + pred.vy * dt, 0, this.height);

        var pSpd = Math.sqrt(pred.vx * pred.vx + pred.vy * pred.vy);
        if (pSpd > 0.25) {
          var targetHeading = Math.atan2(pred.vy, pred.vx);
          var headingDelta = normalizeAngleDelta(targetHeading - pred.heading);
          pred.heading += headingDelta * Math.min(1, 0.25 * dt);
        } else {
          // Subtle thermal soaring drift when hovering in place
          pred.heading += 0.008 * dt;
        }
        if (pred.heading > Math.PI || pred.heading < -Math.PI) {
          pred.heading = normalizeAngleDelta(pred.heading);
        }

        var targetSwoop = pSpd / 10;
        if (targetSwoop > 1) targetSwoop = 1;
        pred.swoopIntensity += (targetSwoop - pred.swoopIntensity) * Math.min(1, 0.18 * dt);

        pred.wingPhase += (0.11 + pred.swoopIntensity * 0.14) * dt;
        if (pred.wingPhase > TWO_PI * 1000) {
          pred.wingPhase %= TWO_PI;
        }

        pred.pulsePhase += (0.065 + pred.swoopIntensity * 0.045) * dt;
        if (pred.pulsePhase > TWO_PI * 1000) {
          pred.pulsePhase %= TWO_PI;
        }
      } else if (pred.alpha > 0) {
        var fadePred = Math.max(0, 1 - 0.14 * dt);
        var dampPred = Math.max(0, 1 - 0.18 * dt);
        pred.alpha *= fadePred;
        pred.vx *= dampPred;
        pred.vy *= dampPred;
        pred.x = clampCoord(pred.x + pred.vx * dt, 0, this.width);
        pred.y = clampCoord(pred.y + pred.vy * dt, 0, this.height);
        pred.swoopIntensity *= dampPred;
        pred.wingPhase += 0.08 * dt;
        pred.pulsePhase += 0.05 * dt;

        if (pred.alpha < 0.01) {
          pred.alpha = 0;
          pred.active = false;
          pred.vx = 0;
          pred.vy = 0;
          pred.swoopIntensity = 0;
        }
      } else {
        pred.active = false;
      }

      // 2. Animate Attractor lure state
      var attr = this.attractor;
      if (this.mode === 'attractor' && this.pointer.active) {
        attr.active = true;
        attr.alpha += (1 - attr.alpha) * Math.min(1, 0.26 * dt);
        if (attr.alpha > 0.995) attr.alpha = 1;

        var attrLerp = Math.min(1, 0.32 * dt);
        attr.x = clampCoord(attr.x + (this.pointer.x - attr.x) * attrLerp, 0, this.width);
        attr.y = clampCoord(attr.y + (this.pointer.y - attr.y) * attrLerp, 0, this.height);

        attr.pulsePhase += 0.07 * dt;
        if (attr.pulsePhase > TWO_PI * 1000) {
          attr.pulsePhase %= TWO_PI;
        }
      } else if (attr.alpha > 0) {
        attr.alpha *= Math.max(0, 1 - 0.14 * dt);
        attr.pulsePhase += 0.04 * dt;
        if (attr.alpha < 0.01) {
          attr.alpha = 0;
          attr.active = false;
        }
      } else {
        attr.active = false;
      }

      // 3. Smoothly decay obstacle hitGlow
      var obstacles = this.obstacles;
      var glowDecay = Math.max(0, 1 - 0.10 * dt);
      for (var i = 0; i < obstacles.length; i++) {
        var obs = obstacles[i];
        if (obs.hitGlow > 0) {
          obs.hitGlow *= glowDecay;
          if (obs.hitGlow < 0.005) {
            obs.hitGlow = 0;
          }
        }
      }
    }

    /**
     * Zero-allocation per-boid interaction force evaluation called from
     * FlockingEngine._computeBoidSteering.
     */
    computeBoidInteraction(boid, config, out) {
      if (!boid || !out) return;

      out.predX = 0;
      out.predY = 0;
      out.attrX = 0;
      out.attrY = 0;
      out.obsX = 0;
      out.obsY = 0;
      out.panic = 0;
      out.urgencyBoost = 1;

      var bx = boid.x;
      var by = boid.y;
      var bvx = boid.vx;
      var bvy = boid.vy;
      var boidId = boid.id | 0;
      var maxForce = (config && config.maxForce > 0) ? config.maxForce : DEFAULT_MAX_FORCE;

      // 1. Predator avoidance + outer wake regrouping
      if (this.mode === 'predator' && this.predator.alpha > 0.04) {
        var pred = this.predator;
        var pR = (config && config.predatorRadius > 0) ? config.predatorRadius : DEFAULT_PREDATOR_RADIUS;
        var pW = ((config && config.predatorWeight > 0) ? config.predatorWeight : DEFAULT_PREDATOR_WEIGHT) * pred.alpha;
        var outerR = pR * 1.65;

        var pdx = bx - pred.x;
        var pdy = by - pred.y;
        var pDistSq = pdx * pdx + pdy * pdy;

        if (pDistSq < outerR * outerR) {
          var pDist = Math.sqrt(pDistSq);

          // Predator forward unit vector and right-flank perpendicular
          var phx, phy;
          var pVelSq = pred.vx * pred.vx + pred.vy * pred.vy;
          if (pVelSq > 0.04) {
            var invPVel = 1 / Math.sqrt(pVelSq);
            phx = pred.vx * invPVel;
            phy = pred.vy * invPVel;
          } else {
            phx = Math.cos(pred.heading);
            phy = Math.sin(pred.heading);
          }
          var latX = -phy;
          var latY = phx;

          var sideCross = phx * pdy - phy * pdx;
          var flankSide;
          if (sideCross > 1e-4) {
            flankSide = 1;
          } else if (sideCross < -1e-4) {
            flankSide = -1;
          } else {
            flankSide = (boidId & 1) ? 1 : -1;
          }

          var rxP, ryP;
          if (pDist > 1e-4) {
            var invPD = 1 / pDist;
            rxP = pdx * invPD;
            ryP = pdy * invPD;
          } else {
            rxP = latX * flankSide;
            ryP = latY * flankSide;
          }

          var ahead = phx * rxP + phy * ryP;

          if (pDist < pR) {
            var tFlee = 1 - pDist / pR;
            var intensity = Math.pow(tFlee, 1.35);

            // Strong radial flee + fountain-effect lateral flank split
            var latBlend = 0.42 + (ahead > 0 ? ahead * 0.38 : 0);
            var fxP = rxP + latX * flankSide * latBlend;
            var fyP = ryP + latY * flankSide * latBlend;
            var fLenP = Math.sqrt(fxP * fxP + fyP * fyP);
            if (fLenP > 1e-6) {
              var invFLenP = 1 / fLenP;
              fxP *= invFLenP;
              fyP *= invFLenP;
            }

            var pForceMag = maxForce * pW * intensity;
            out.predX += fxP * pForceMag;
            out.predY += fyP * pForceMag;

            if (intensity > out.panic) {
              out.panic = intensity;
            }
            var pBoost = 1 + intensity * 2.2;
            if (pBoost > out.urgencyBoost) {
              out.urgencyBoost = pBoost;
            }
          } else {
            // Outer wake band [R, 1.65R]: gentle curl back together around flanks/wake
            var bandT = (pDist - pR) / (outerR - pR);
            var bandEnv = Math.sin(bandT * Math.PI);
            var wakeBias = 0.55 - 0.45 * ahead;

            var cxP = -rxP * 0.58 - latX * flankSide * 0.42 - phx * 0.18;
            var cyP = -ryP * 0.58 - latY * flankSide * 0.42 - phy * 0.18;
            var cLenP = Math.sqrt(cxP * cxP + cyP * cyP);
            if (cLenP > 1e-6) {
              var invCLenP = 1 / cLenP;
              cxP *= invCLenP;
              cyP *= invCLenP;
            }

            var wakeMag = maxForce * (0.28 * pred.alpha) * bandEnv * wakeBias;
            out.predX += cxP * wakeMag;
            out.predY += cyP * wakeMag;
          }
        }
      }

      // 2. Attractor swirling orbital vortex (Craig Reynolds orbital steering)
      if (this.mode === 'attractor' && this.attractor.alpha > 0.04) {
        var attr = this.attractor;
        var aR = (config && config.attractorRadius > 0) ? config.attractorRadius : DEFAULT_ATTRACTOR_RADIUS;
        var aW = ((config && config.attractorWeight > 0) ? config.attractorWeight : DEFAULT_ATTRACTOR_WEIGHT) * attr.alpha;
        var maxRange = Math.max(aR * 2.4, 540);
        var maxSpd = (config && config.maxSpeed > 0) ? config.maxSpeed : 3.6;

        var atx = attr.x - bx;
        var aty = attr.y - by;
        var aDistSq = atx * atx + aty * aty;

        if (aDistSq < maxRange * maxRange) {
          var aDist = Math.sqrt(aDistSq);
          var rxA, ryA;
          if (aDist > 1e-4) {
            var invAD = 1 / aDist;
            rxA = atx * invAD;
            ryA = aty * invAD;
          } else {
            var hA = Number.isFinite(boid.heading) ? boid.heading : 0;
            rxA = -Math.cos(hA);
            ryA = -Math.sin(hA);
          }

          var swirlDir = attr.swirlDir < 0 ? -1 : 1;
          var tangX = -ryA * swirlDir;
          var tangY = rxA * swirlDir;

          // Smooth falloff that still beckons distant flocks across the dusk sky
          var rangeFalloff = 1;
          if (aDist > aR) {
            var extT = (aDist - aR) / Math.max(1, maxRange - aR);
            rangeFalloff = Math.max(0.22, 1 - extT * 0.78);
          }

          // Desired orbital velocity direction: inward spiral outside orbitR, smooth circling at orbitR, gentle push-out if too close
          var orbitR = 78;
          var radialCoeff;
          var tangCoeff;
          if (aDist > orbitR) {
            var distRatio = Math.min(1, (aDist - orbitR) / 95);
            radialCoeff = 0.28 + 0.68 * distRatio;
            tangCoeff = 0.96 - 0.56 * distRatio;
          } else {
            // Keep a glowing luminous ring instead of collapsing into a single dot
            var innerErr = (aDist - orbitR) / orbitR; // negative inside orbitR
            radialCoeff = innerErr * 1.1;
            tangCoeff = 1.0;
          }

          var dirX = rxA * radialCoeff + tangX * tangCoeff;
          var dirY = ryA * radialCoeff + tangY * tangCoeff;
          var dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
          if (dirLen > 1e-6) {
            var invDir = 1 / dirLen;
            dirX *= invDir;
            dirY *= invDir;
          }

          // Craig Reynolds steering: desiredVelocity - currentVelocity
          var desiredVxA = dirX * maxSpd;
          var desiredVyA = dirY * maxSpd;
          var steerAx = desiredVxA - bvx;
          var steerAy = desiredVyA - bvy;
          var steerALen = Math.sqrt(steerAx * steerAx + steerAy * steerAy);
          // Allow sufficient centripetal force (v^2 / orbitR) for silky tight swirling
          var attrCap = maxForce * aW * 1.35 * rangeFalloff;
          if (steerALen > attrCap && steerALen > 1e-8) {
            var scaleA = attrCap / steerALen;
            steerAx *= scaleA;
            steerAy *= scaleA;
          }

          out.attrX += steerAx;
          out.attrY += steerAy;

          // Headroom so centripetal acceleration can hold tight graceful orbits at high maxSpeed
          var aBoost = 1 + 0.95 * rangeFalloff;
          if (aBoost > out.urgencyBoost) {
            out.urgencyBoost = aBoost;
          }
        }
      }

      // 3. Cylindrical pillar obstacle avoidance with velocity lookahead
      var obstacles = this.obstacles;
      var obsCount = obstacles.length;
      if (obsCount > 0) {
        var obsWeight = (config && config.obstacleAvoidWeight > 0)
          ? config.obstacleAvoidWeight
          : DEFAULT_OBSTACLE_WEIGHT;

        var lx = bx + bvx * OBSTACLE_LOOKAHEAD_STEPS;
        var ly = by + bvy * OBSTACLE_LOOKAHEAD_STEPS;

        var spdSq = bvx * bvx + bvy * bvy;
        var hx, hy;
        if (spdSq > 1e-8) {
          var invSpd = 1 / Math.sqrt(spdSq);
          hx = bvx * invSpd;
          hy = bvy * invSpd;
        } else {
          var bh = Number.isFinite(boid.heading) ? boid.heading : 0;
          hx = Math.cos(bh);
          hy = Math.sin(bh);
        }

        for (var i = 0; i < obsCount; i++) {
          var obs = obstacles[i];
          var ox = obs.x;
          var oy = obs.y;
          var oR = obs.radius;
          var avoidR = oR + OBSTACLE_AVOID_BUFFER;
          var avoidRSq = avoidR * avoidR;

          var odx = bx - ox;
          var ody = by - oy;
          var oDistSq = odx * odx + ody * ody;

          var ldx = lx - ox;
          var ldy = ly - oy;
          var lDistSq = ldx * ldx + ldy * ldy;

          if (oDistSq >= avoidRSq && lDistSq >= avoidRSq) {
            continue;
          }

          var oDist = Math.sqrt(oDistSq);
          var lDist = Math.sqrt(lDistSq);

          var nxO, nyO;
          if (oDist > 1e-4) {
            var invOD = 1 / oDist;
            nxO = odx * invOD;
            nyO = ody * invOD;
          } else {
            nxO = -hy;
            nyO = hx;
          }

          // Choose tangent aligning with the bird's flight direction (nearer flank)
          var otx = -nyO;
          var oty = nxO;
          var tangDot = otx * hx + oty * hy;
          if (tangDot < -0.05) {
            otx = -otx;
            oty = -oty;
          } else if (tangDot <= 0.05) {
            // Head-on tie-breaker splits flock cleanly left and right
            if ((boidId & 1) === 0) {
              otx = -otx;
              oty = -oty;
            }
          }

          var approaching = -(nxO * hx + nyO * hy);
          var proxCurr = oDist < avoidR ? (avoidR - oDist) / OBSTACLE_AVOID_BUFFER : 0;
          if (proxCurr > 1.5) proxCurr = 1.5;

          var proxLook = (lDist < avoidR && approaching > -0.2)
            ? (avoidR - lDist) / OBSTACLE_AVOID_BUFFER
            : 0;
          if (proxLook > 1.5) proxLook = 1.5;

          var prox = proxCurr > proxLook * 0.85 ? proxCurr : proxLook * 0.85;
          var innerBand = oR + 10;
          var closeProx = oDist < innerBand ? (innerBand - oDist) / 10 : 0;
          if (closeProx > 1.5) closeProx = 1.5;

          var strength = prox * prox * 1.15 + closeProx * 1.65;
          if (approaching < -0.15 && oDist > oR + 12) {
            strength *= 0.35;
          }

          var outW = 0.58 + closeProx * 1.25;
          var tangW = 0.82 - closeProx * 0.12;
          if (tangW < 0.55) tangW = 0.55;

          var dirX = nxO * outW + otx * tangW;
          var dirY = nyO * outW + oty * tangW;
          var dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
          if (dirLen > 1e-6) {
            var invDirLen = 1 / dirLen;
            dirX *= invDirLen;
            dirY *= invDirLen;
          }

          var obsMag = maxForce * obsWeight * strength;
          out.obsX += dirX * obsMag;
          out.obsY += dirY * obsMag;

          var oBoost = 1 + strength * 1.35;
          if (oBoost > 2.8) oBoost = 2.8;
          if (oBoost > out.urgencyBoost) {
            out.urgencyBoost = oBoost;
          }

          if (oDist < oR + 24 || lDist < oR + 12) {
            var nextGlow = obs.hitGlow + 0.06;
            obs.hitGlow = nextGlow > 1 ? 1 : nextGlow;
          }
        }
      }
    }

    /**
     * Post-step safety pass ensuring zero boids ever clip inside a pillar.
     */
    enforceObstacleClearance(boids) {
      if (!boids || boids.length === 0 || this.obstacles.length === 0) {
        return;
      }

      var obstacles = this.obstacles;
      var obsCount = obstacles.length;
      var boidCount = boids.length;
      var minX = Math.min(2, this.width * 0.5);
      var maxX = Math.max(minX, this.width - 2);
      var minY = Math.min(2, this.height * 0.5);
      var maxY = Math.max(minY, this.height - 2);
      var maxPasses = obsCount > 1 ? 2 : 1;

      for (var i = 0; i < boidCount; i++) {
        var b = boids[i];
        if (!b) continue;

        var touched = false;
        for (var pass = 0; pass < maxPasses; pass++) {
          var hitThisPass = false;

          for (var k = 0; k < obsCount; k++) {
            var obs = obstacles[k];
            var minR = obs.radius + OBSTACLE_CLEARANCE_PAD;
            var dx = b.x - obs.x;
            var dy = b.y - obs.y;
            var dSq = dx * dx + dy * dy;

            if (dSq >= minR * minR) {
              continue;
            }

            hitThisPass = true;
            touched = true;

            var nx, ny;
            if (dSq > 1e-8) {
              var d = Math.sqrt(dSq);
              nx = dx / d;
              ny = dy / d;
            } else {
              var fallbackAng = Number.isFinite(b.heading) ? b.heading : ((b.id | 0) * 1.6180339);
              nx = Math.cos(fallbackAng);
              ny = Math.sin(fallbackAng);
            }

            var px = clampCoord(obs.x + nx * minR, minX, maxX);
            var py = clampCoord(obs.y + ny * minR, minY, maxY);
            b.x = px;
            b.y = py;

            var vx = b.vx;
            var vy = b.vy;
            var vDotN = vx * nx + vy * ny;
            if (vDotN < 0) {
              var origSpd = Math.sqrt(vx * vx + vy * vy);
              var nvx = vx - (vDotN * 1.05) * nx;
              var nvy = vy - (vDotN * 1.05) * ny;
              var nSpdSq = nvx * nvx + nvy * nvy;

              if (nSpdSq < 1e-6) {
                var sgn = ((b.id | 0) & 1) ? 1 : -1;
                var fallbackSpd = origSpd > 0.1 ? origSpd : 1.5;
                nvx = (-ny * sgn + nx * 0.25) * fallbackSpd;
                nvy = (nx * sgn + ny * 0.25) * fallbackSpd;
                nSpdSq = nvx * nvx + nvy * nvy;
              }

              if (origSpd > 1e-6 && nSpdSq > 1e-10) {
                var scale = origSpd / Math.sqrt(nSpdSq);
                nvx *= scale;
                nvy *= scale;
              }

              b.vx = nvx;
              b.vy = nvy;
              b.speed = Math.sqrt(nvx * nvx + nvy * nvy);
              b.heading = Math.atan2(nvy, nvx);
            }

            var nextGlow = obs.hitGlow + 0.14;
            obs.hitGlow = nextGlow > 1 ? 1 : nextGlow;
          }

          if (!hitThisPass) {
            break;
          }
        }

        if (touched && b.trailCount > 0 && b.trailX && b.trailY) {
          b.trailX[b.trailHead] = b.x;
          b.trailY[b.trailHead] = b.y;
        }
      }
    }
  }

  BoidsSim.InteractionManager = InteractionManager;
})(typeof window !== 'undefined' ? window : globalThis);
