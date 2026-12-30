(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  /**
   * Canonical dial coordinate geometry (centered at (0, 0)).
   */
  var DIAL_GEOMETRY = Object.freeze({
    center: Object.freeze({ x: 0, y: 0 }),
    dialInnerRadius: 176,
    maxGearRadius: 174,
    chapterRingInner: 176,
    chapterRingOuter: 204,
    tourbillon: Object.freeze({ x: 0, y: 102, radius: 54 }),
    dateWindow: Object.freeze({ x: 124, y: 0, halfWidth: 22, halfHeight: 16 }),
    powerReserve: Object.freeze({ x: -96, y: -54 })
  });

  /**
   * Standard horological involute gear parameters.
   */
  var GEAR_DEFAULTS = Object.freeze({
    moduleSize: 3.0,
    pressureAngleDeg: 20,
    addendumFactor: 0.90,
    dedendumFactor: 1.15,
    backlashRatio: 0.03,
    flankSteps: 6,
    minRootRadius: 4,
    minNonAdjacentClearance: 1.5,
    baseCenterOmega: Math.PI / 60 // +3.0 deg/s clockwise
  });

  /**
   * Cache of precomputed involute contours and Path2D objects, keyed by
   * "<teeth>|<moduleSize>|<pressureAngleDeg>".
   */
  var geometryCache = Object.create(null);

  /**
   * Normalize an angle into [0, 2*PI).
   * @param {number} rad
   * @returns {number}
   */
  function normalizeAnglePositive(rad) {
    return ((rad % TWO_PI) + TWO_PI) % TWO_PI;
  }

  /**
   * Compute fundamental pitch/base/addendum/dedendum/root dimensions for an involute gear.
   * @param {number} teeth
   * @param {number} [moduleSize=3.0]
   * @param {number} [pressureAngleDeg=20]
   */
  function computeGearDimensions(teeth, moduleSize, pressureAngleDeg) {
    var z = Math.max(4, Math.round(teeth));
    var m = moduleSize > 0 ? moduleSize : GEAR_DEFAULTS.moduleSize;
    var paDeg = pressureAngleDeg > 0 && pressureAngleDeg < 45
      ? pressureAngleDeg
      : GEAR_DEFAULTS.pressureAngleDeg;
    var pressureAngle = paDeg * DEG_TO_RAD;

    var pitchRadius = (m * z) / 2;
    var baseRadius = pitchRadius * Math.cos(pressureAngle);
    var addendum = GEAR_DEFAULTS.addendumFactor * m;
    var dedendum = GEAR_DEFAULTS.dedendumFactor * m;
    var outerRadius = pitchRadius + addendum;
    var rootRadius = Math.max(GEAR_DEFAULTS.minRootRadius, pitchRadius - dedendum);
    var pitchAngle = TWO_PI / z;
    var backlashAngle = GEAR_DEFAULTS.backlashRatio * pitchAngle;
    var invPressureAngle = Math.tan(pressureAngle) - pressureAngle;
    var halfToothPitchAngle = 0.25 * pitchAngle - 0.5 * backlashAngle;
    var halfToothBaseAngle = halfToothPitchAngle + invPressureAngle;

    return {
      teeth: z,
      moduleSize: m,
      pressureAngleDeg: paDeg,
      pressureAngle: pressureAngle,
      pitchRadius: pitchRadius,
      baseRadius: baseRadius,
      addendum: addendum,
      dedendum: dedendum,
      outerRadius: outerRadius,
      rootRadius: rootRadius,
      pitchAngle: pitchAngle,
      backlashAngle: backlashAngle,
      invPressureAngle: invPressureAngle,
      halfToothPitchAngle: halfToothPitchAngle,
      halfToothBaseAngle: halfToothBaseAngle
    };
  }

  /**
   * Solve for the maximum involute roll parameter t such that
   * inv(t) = t - atan(t) <= maxInv, preventing tooth tip self-intersection
   * on very small pinions.
   * @param {number} tCandidate
   * @param {number} maxInv
   * @returns {number}
   */
  function clampInvoluteRollParam(tCandidate, maxInv) {
    if (tCandidate <= 0) {
      return 0;
    }
    if (tCandidate - Math.atan(tCandidate) <= maxInv) {
      return tCandidate;
    }
    var lo = 0;
    var hi = tCandidate;
    for (var i = 0; i < 24; i++) {
      var mid = 0.5 * (lo + hi);
      if (mid - Math.atan(mid) > maxInv) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return lo;
  }

  /**
   * Compute (or retrieve from cache) the full involute gear contour vertices
   * and cached Path2D in local gear coordinates centered at (0, 0).
   *
   * Phase convention:
   * - At rotation theta = 0, tooth #0 is strictly symmetric about angle 0 (+X axis),
   *   with its tip centerline vertex at exactly (outerRadius, 0).
   * - Valley #0 (between tooth #0 and tooth #1) is strictly centered at angle PI / teeth.
   *
   * @param {number} teeth
   * @param {number} [moduleSize=3.0]
   * @param {number} [pressureAngleDeg=20]
   */
  function getOrBuildGeometry(teeth, moduleSize, pressureAngleDeg) {
    var dims = computeGearDimensions(teeth, moduleSize, pressureAngleDeg);
    var cacheKey = dims.teeth + '|' + dims.moduleSize + '|' + dims.pressureAngleDeg;
    if (geometryCache[cacheKey]) {
      return geometryCache[cacheKey];
    }

    var z = dims.teeth;
    var rb = dims.baseRadius;
    var ro = dims.outerRadius;
    var rr = dims.rootRadius;
    var pitchAngle = dims.pitchAngle;
    var halfPitch = 0.5 * pitchAngle;
    var betaB = dims.halfToothBaseAngle;
    var flankSteps = GEAR_DEFAULTS.flankSteps;

    // Involute roll parameter t = sqrt((r / rb)^2 - 1), where
    // r(t) = rb * sqrt(1 + t^2) and polar roll offset psi(t) = t - atan(t).
    var tStart = rr > rb ? Math.sqrt((rr / rb) * (rr / rb) - 1) : 0;
    var tOuterRaw = ro > rb ? Math.sqrt((ro / rb) * (ro / rb) - 1) : 0;
    var maxTipInv = Math.max(0.0005, betaB - 0.002);
    var tOuter = clampInvoluteRollParam(tOuterRaw, maxTipInv);
    var effectiveOuterR = rb * Math.sqrt(1 + tOuter * tOuter);
    if (Math.abs(effectiveOuterR - ro) < 1e-9) {
      effectiveOuterR = ro;
    }

    // Precompute single-tooth ascending flank in polar form (r, negative local angle).
    var flankPolar = new Array(flankSteps + 1);
    for (var s = 0; s <= flankSteps; s++) {
      var u = s / flankSteps;
      var t = tStart + (tOuter - tStart) * u;
      var r = rb * Math.sqrt(1 + t * t);
      var psi = t - Math.atan(t);
      // Negative-angle flank ascends from base/root toward tip centerline at angle 0.
      var theta = -(betaB - psi);
      flankPolar[s] = { r: r, theta: theta };
    }
    // Snap outermost flank endpoint exactly to effectiveOuterR for numerical cleanliness.
    flankPolar[flankSteps].r = effectiveOuterR;

    // Concave root fillet between root circle and base circle when rootRadius < baseRadius.
    var hasFillet = rr < rb - 1e-6;
    var rootFilletHalfAngle;
    var filletMidR = rr;
    var filletMidAngle = betaB;

    if (hasFillet) {
      var filletWiden = Math.min(0.022 * pitchAngle, (0.30 * (rb - rr)) / rr);
      rootFilletHalfAngle = Math.min(halfPitch - 0.06 * pitchAngle, betaB + filletWiden);
      filletMidR = rr + 0.35 * (rb - rr);
      filletMidAngle = betaB + 0.32 * (rootFilletHalfAngle - betaB);
    } else {
      rootFilletHalfAngle = -flankPolar[0].theta;
    }

    var negRootMidAngle = -0.5 * (halfPitch + rootFilletHalfAngle);
    var posRootMidAngle = -negRootMidAngle;

    var points = [];

    function pushPolar(radius, angle) {
      points.push({
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle)
      });
    }

    for (var k = 0; k < z; k++) {
      var centerAngle = k * pitchAngle;

      // 1. Valley center before tooth k (at k=1, this is valley #0 at exact angle PI / z).
      pushPolar(rr, centerAngle - halfPitch);

      // 2. Root circle arc approaching tooth k's negative-side fillet.
      pushPolar(rr, centerAngle + negRootMidAngle);

      // 3. Concave root fillet transition (only when root circle lies inside base circle).
      if (hasFillet) {
        pushPolar(rr, centerAngle - rootFilletHalfAngle);
        pushPolar(filletMidR, centerAngle - filletMidAngle);
      }

      // 4. Ascending involute flank from base/root circle up to tip corner.
      for (var i = 0; i <= flankSteps; i++) {
        pushPolar(flankPolar[i].r, centerAngle + flankPolar[i].theta);
      }

      // 5. Tooth tip centerline vertex (at k=0, strictly (effectiveOuterR, 0)).
      pushPolar(effectiveOuterR, centerAngle);

      // 6. Descending involute flank (exact mirror of ascending flank across centerAngle).
      for (var j = flankSteps; j >= 0; j--) {
        pushPolar(flankPolar[j].r, centerAngle - flankPolar[j].theta);
      }

      // 7. Symmetric positive-side root fillet transition.
      if (hasFillet) {
        pushPolar(filletMidR, centerAngle + filletMidAngle);
        pushPolar(rr, centerAngle + rootFilletHalfAngle);
      }

      // 8. Root circle arc exiting tooth k toward valley k center.
      pushPolar(rr, centerAngle + posRootMidAngle);
    }

    // Build and cache native Path2D when running in a Canvas-capable browser.
    var path2D = null;
    if (typeof Path2D !== 'undefined') {
      path2D = new Path2D();
      if (points.length > 0) {
        path2D.moveTo(points[0].x, points[0].y);
        for (var pIdx = 1; pIdx < points.length; pIdx++) {
          path2D.lineTo(points[pIdx].x, points[pIdx].y);
        }
        path2D.closePath();
      }
    }

    var entry = {
      key: cacheKey,
      dimensions: dims,
      points: points,
      path2D: path2D
    };
    geometryCache[cacheKey] = entry;
    return entry;
  }

  /**
   * Compute (and cache) the parametric involute contour vertices for a gear
   * centered at (0, 0) with tooth #0 centered strictly on angle 0 (+X axis)
   * and valley #0 centered at angle PI / teeth.
   *
   * @param {number} teeth
   * @param {number} [moduleSize=3.0]
   * @param {number} [pressureAngleDeg=20]
   * @returns {Array<{x: number, y: number}>}
   */
  function computeInvoluteToothPoints(teeth, moduleSize, pressureAngleDeg) {
    return getOrBuildGeometry(teeth, moduleSize, pressureAngleDeg).points;
  }

  /**
   * Build or retrieve the cached involute gear path in local gear coordinates.
   * - If `ctx` is provided, traces the cached involute silhouette onto `ctx`
   *   (starting with `ctx.beginPath()` and ending with `ctx.closePath()`), so
   *   subsequent `ctx.fill()` / `ctx.stroke()` calls work immediately.
   * - Always returns the cached `Path2D` (when `Path2D` is available) so
   *   renderers can also call `ctx.fill(path)` / `ctx.stroke(path)` directly
   *   for zero-overhead 60fps Canvas drawing.
   *
   * @param {CanvasRenderingContext2D|null|undefined} ctx
   * @param {{teeth?: number, z?: number, moduleSize?: number, module?: number, pressureAngleDeg?: number}} gear
   * @returns {Path2D|null}
   */
  function buildInvoluteGearPath(ctx, gear) {
    if (!gear) {
      return null;
    }
    var teeth = gear.teeth != null ? gear.teeth : gear.z;
    var moduleSize = gear.moduleSize != null
      ? gear.moduleSize
      : (gear.module != null ? gear.module : GEAR_DEFAULTS.moduleSize);
    var pressureAngleDeg = gear.pressureAngleDeg != null
      ? gear.pressureAngleDeg
      : GEAR_DEFAULTS.pressureAngleDeg;

    var entry = getOrBuildGeometry(teeth, moduleSize, pressureAngleDeg);

    if (ctx && typeof ctx.beginPath === 'function') {
      var pts = entry.points;
      ctx.beginPath();
      if (pts.length > 0) {
        ctx.moveTo(pts[0].x, pts[0].y);
        for (var i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.closePath();
      }
    }

    return entry.path2D;
  }

  /**
   * Retrieve the full cached geometry bundle ({ dimensions, points, path2D })
   * for a gear specification.
   *
   * @param {number} teeth
   * @param {number} [moduleSize=3.0]
   * @param {number} [pressureAngleDeg=20]
   */
  function getGearGeometry(teeth, moduleSize, pressureAngleDeg) {
    return getOrBuildGeometry(teeth, moduleSize, pressureAngleDeg);
  }

  /**
   * Default 7-gear interconnected horological gear train layout.
   * Every child's center, angular speed, and initial phase are derived strictly
   * from its parent's pitch radius, tooth count, and mesh angle.
   */
  var DEFAULT_GEAR_SPECS = [
    {
      id: 'center_wheel',
      name: 'Center Wheel',
      teeth: 28,
      parentId: null,
      meshAngleDeg: null,
      metal: 'rose',
      spokes: 5,
      isBarrel: false,
      hasJewel: true,
      layer: 2
    },
    {
      id: 'barrel_wheel',
      name: 'Mainspring Barrel',
      teeth: 36,
      parentId: 'center_wheel',
      meshAngleDeg: -74,
      metal: 'gold',
      spokes: 5,
      isBarrel: true,
      hasJewel: true,
      layer: 0
    },
    {
      id: 'winding_wheel',
      name: 'Crown Winding Wheel',
      teeth: 18,
      parentId: 'barrel_wheel',
      meshAngleDeg: 28,
      metal: 'steel',
      spokes: 5,
      isBarrel: false,
      hasJewel: true,
      layer: 1
    },
    {
      id: 'third_wheel',
      name: 'Third Wheel',
      teeth: 20,
      parentId: 'center_wheel',
      meshAngleDeg: 150,
      metal: 'steel',
      spokes: 5,
      isBarrel: false,
      hasJewel: true,
      layer: 1
    },
    {
      id: 'fourth_wheel',
      name: 'Fourth Wheel',
      teeth: 14,
      parentId: 'third_wheel',
      meshAngleDeg: 112,
      metal: 'gold',
      spokes: 4,
      isBarrel: false,
      hasJewel: true,
      layer: 2
    },
    {
      id: 'fifth_wheel',
      name: 'Fifth Wheel',
      teeth: 16,
      parentId: 'center_wheel',
      meshAngleDeg: 30,
      metal: 'gold',
      spokes: 4,
      isBarrel: false,
      hasJewel: true,
      layer: 1
    },
    {
      id: 'relay_wheel',
      name: 'Tourbillon Relay Wheel',
      teeth: 12,
      parentId: 'fifth_wheel',
      meshAngleDeg: 58,
      metal: 'rose',
      spokes: 4,
      isBarrel: false,
      hasJewel: true,
      layer: 2
    }
  ];

  /**
   * Interconnected 7-gear involute watch movement gear train with exact
   * center-distance, counter-rotating speed ratio, and tooth-to-valley
   * phase interlocking kinematics.
   */
  class GearTrain {
    /**
     * @param {object} [options]
     * @param {number} [options.moduleSize=3.0]
     * @param {number} [options.pressureAngleDeg=20]
     * @param {number} [options.baseOmega=Math.PI/60]
     * @param {number} [options.rootInitialAngle=0]
     */
    constructor(options) {
      var opts = options || {};
      this.moduleSize = opts.moduleSize > 0 ? opts.moduleSize : GEAR_DEFAULTS.moduleSize;
      this.pressureAngleDeg = opts.pressureAngleDeg > 0
        ? opts.pressureAngleDeg
        : GEAR_DEFAULTS.pressureAngleDeg;
      this.baseOmega = typeof opts.baseOmega === 'number' && opts.baseOmega !== 0
        ? opts.baseOmega
        : GEAR_DEFAULTS.baseCenterOmega;
      this.rootInitialAngle = typeof opts.rootInitialAngle === 'number'
        ? opts.rootInitialAngle
        : 0;

      this.elapsedSimSeconds = 0;
      this.gears = [];
      this.gearMap = Object.create(null);
      this.meshingPairs = [];
      this.adjacentKeySet = Object.create(null);

      this._buildTrain(DEFAULT_GEAR_SPECS);
    }

    /**
     * Construct all gears and parent-child meshing edges from declarative specs.
     * @param {Array<object>} specs
     */
    _buildTrain(specs) {
      for (var i = 0; i < specs.length; i++) {
        var spec = specs[i];
        var geom = getOrBuildGeometry(spec.teeth, this.moduleSize, this.pressureAngleDeg);
        var dims = geom.dimensions;

        var x = 0;
        var y = 0;
        var omega = this.baseOmega;
        var initialAngle = this.rootInitialAngle;
        var alpha = null;
        var parent = null;

        if (spec.parentId) {
          parent = this.gearMap[spec.parentId];
          if (!parent) {
            throw new Error('GearTrain: parent gear "' + spec.parentId + '" not found before "' + spec.id + '".');
          }
          alpha = spec.meshAngleDeg * DEG_TO_RAD;
          var centerDist = parent.pitchRadius + dims.pitchRadius;

          // Exact meshing placement, angular velocity, and tooth-to-valley phase equations:
          x = parent.x + centerDist * Math.cos(alpha);
          y = parent.y + centerDist * Math.sin(alpha);
          omega = -parent.omega * (parent.teeth / dims.teeth);
          initialAngle = alpha + Math.PI + (parent.teeth * (alpha - parent.initialAngle) - Math.PI) / dims.teeth;
        }

        // Openworked visual proportions (rim, central collet/hub, synthetic ruby jewel)
        var rimThickness = spec.isBarrel
          ? Math.max(5.5, dims.rootRadius * 0.14)
          : Math.max(3.6, dims.rootRadius * 0.17);
        var rimInnerRadius = Math.max(4, dims.rootRadius - rimThickness);
        var hubRadius = spec.isBarrel
          ? Math.max(10, dims.rootRadius * 0.30)
          : Math.max(4.5, Math.min(rimInnerRadius - 2.5, dims.rootRadius * 0.28));
        var jewelRadius = spec.hasJewel
          ? Math.max(2.2, Math.min(5.0, hubRadius * 0.44))
          : 0;

        var gear = {
          id: spec.id,
          name: spec.name,
          teeth: dims.teeth,
          module: dims.moduleSize,
          moduleSize: dims.moduleSize,
          pressureAngleDeg: dims.pressureAngleDeg,
          pitchRadius: dims.pitchRadius,
          baseRadius: dims.baseRadius,
          addendum: dims.addendum,
          dedendum: dims.dedendum,
          outerRadius: dims.outerRadius,
          rootRadius: dims.rootRadius,
          pitchAngle: dims.pitchAngle,
          backlashAngle: dims.backlashAngle,
          rimInnerRadius: rimInnerRadius,
          hubRadius: hubRadius,
          jewelRadius: jewelRadius,
          x: x,
          y: y,
          omega: omega,
          direction: omega >= 0 ? 1 : -1,
          initialAngle: initialAngle,
          angle: initialAngle,
          metal: spec.metal,
          spokes: spec.spokes,
          isBarrel: !!spec.isBarrel,
          hasJewel: !!spec.hasJewel,
          layer: spec.layer,
          parentId: spec.parentId,
          meshAngleDeg: spec.meshAngleDeg,
          meshAngle: alpha,
          toothPoints: geom.points,
          path2D: geom.path2D
        };

        this.gears.push(gear);
        this.gearMap[gear.id] = gear;

        if (parent) {
          var pair = {
            parent: parent,
            child: gear,
            parentId: parent.id,
            childId: gear.id,
            alpha: alpha,
            meshAngleDeg: spec.meshAngleDeg,
            centerDistance: parent.pitchRadius + gear.pitchRadius,
            pitchPoint: {
              x: parent.x + parent.pitchRadius * Math.cos(alpha),
              y: parent.y + parent.pitchRadius * Math.sin(alpha)
            }
          };
          this.meshingPairs.push(pair);
          this.adjacentKeySet[parent.id + '|' + gear.id] = true;
          this.adjacentKeySet[gear.id + '|' + parent.id] = true;
        }
      }
    }

    /**
     * Advance all gears deterministically to the given simulated time in seconds.
     * @param {number} elapsedSimSeconds
     */
    update(elapsedSimSeconds) {
      var t = typeof elapsedSimSeconds === 'number' && isFinite(elapsedSimSeconds)
        ? elapsedSimSeconds
        : 0;
      this.elapsedSimSeconds = t;

      for (var i = 0; i < this.gears.length; i++) {
        var g = this.gears[i];
        g.angle = g.initialAngle + g.omega * t;
      }
    }

    /**
     * Return all gears in the train.
     * @returns {Array<object>}
     */
    getGears() {
      return this.gears;
    }

    /**
     * Lookup a gear by its string id.
     * @param {string} id
     * @returns {object|null}
     */
    getGearById(id) {
      return this.gearMap[id] || null;
    }

    /**
     * Return all parent-child meshing pairs.
     * @returns {Array<object>}
     */
    getMeshingPairs() {
      return this.meshingPairs;
    }

    /**
     * Programmatically verify all 6 kinematic and geometric invariants at time `t`
     * (without mutating live gear angles):
     *   1. Every meshing pair center distance error < 1e-9
     *   2. Every meshing pair rotates in strictly opposite directions (p.omega * c.omega < 0)
     *   3. Every meshing pair obeys |c.omega / p.omega + p.teeth / c.teeth| < 1e-12
     *   4. Every meshing pair tooth-to-valley phase sum equals PI within 1e-9
     *   5. Zero non-adjacent gear collisions (dist > outerRadius_i + outerRadius_j + 1.5)
     *   6. Zero overlap with tourbillon aperture (0, 102, r=54) or date window
     *      (124, 0, hw=22, hh=16), and every gear fits within r <= 174 of (0, 0)
     *
     * @param {number} [t=0]
     * @returns {object} Detailed verification report with top-level `ok` boolean.
     */
    verifyKinematics(t) {
      var evalTime = typeof t === 'number' && isFinite(t) ? t : 0;
      var errors = [];

      var centerDistDetails = [];
      var directionDetails = [];
      var ratioDetails = [];
      var phaseDetails = [];
      var nonAdjacentDetails = [];
      var boundsDetails = [];

      var maxCenterDistError = 0;
      var maxRatioError = 0;
      var maxPhaseError = 0;
      var minNonAdjacentClearance = Infinity;
      var maxOuterReach = 0;
      var minTourbillonClearance = Infinity;
      var minDateWindowClearance = Infinity;

      var centerDistPassed = true;
      var directionPassed = true;
      var ratioPassed = true;
      var phasePassed = true;
      var nonAdjacentPassed = true;
      var boundsPassed = true;

      // Checks 1 - 4: Meshing pair invariants
      for (var i = 0; i < this.meshingPairs.length; i++) {
        var pair = this.meshingPairs[i];
        var p = pair.parent;
        var c = pair.child;
        var alpha = pair.alpha;
        var label = p.id + ' -> ' + c.id;

        // 1. Center distance error < 1e-9
        var actualDist = Math.hypot(c.x - p.x, c.y - p.y);
        var expectedDist = p.pitchRadius + c.pitchRadius;
        var distErr = Math.abs(actualDist - expectedDist);
        if (distErr > maxCenterDistError) {
          maxCenterDistError = distErr;
        }
        var distOk = distErr < 1e-9;
        if (!distOk) {
          centerDistPassed = false;
          errors.push('Center distance error on ' + label + ': ' + distErr);
        }
        centerDistDetails.push({
          pair: label,
          actualDistance: actualDist,
          expectedDistance: expectedDist,
          error: distErr,
          passed: distOk
        });

        // 2. Strictly opposite rotational directions
        var omegaProduct = p.omega * c.omega;
        var dirOk = omegaProduct < 0;
        if (!dirOk) {
          directionPassed = false;
          errors.push('Opposite direction check failed on ' + label + ': p.omega * c.omega = ' + omegaProduct);
        }
        directionDetails.push({
          pair: label,
          parentOmega: p.omega,
          childOmega: c.omega,
          product: omegaProduct,
          passed: dirOk
        });

        // 3. Inverse tooth-count speed ratio error < 1e-12
        var ratioErr = Math.abs((c.omega / p.omega) + (p.teeth / c.teeth));
        if (ratioErr > maxRatioError) {
          maxRatioError = ratioErr;
        }
        var ratioOk = ratioErr < 1e-12;
        if (!ratioOk) {
          ratioPassed = false;
          errors.push('Speed ratio error on ' + label + ': ' + ratioErr);
        }
        ratioDetails.push({
          pair: label,
          omegaRatio: c.omega / p.omega,
          expectedRatio: -(p.teeth / c.teeth),
          error: ratioErr,
          passed: ratioOk
        });

        // 4. Exact tooth-to-valley phase invariant at time t
        var pAngle = p.initialAngle + p.omega * evalTime;
        var cAngle = c.initialAngle + c.omega * evalTime;
        var rawPhase = p.teeth * (alpha - pAngle) + c.teeth * (alpha + Math.PI - cAngle);
        var normPhase = normalizeAnglePositive(rawPhase);
        var phaseErr = Math.abs(normPhase - Math.PI);
        if (phaseErr > maxPhaseError) {
          maxPhaseError = phaseErr;
        }
        var phaseOk = phaseErr < 1e-9;
        if (!phaseOk) {
          phasePassed = false;
          errors.push('Phase invariant error on ' + label + ' at t=' + evalTime + ': normPhase=' + normPhase + ', err=' + phaseErr);
        }
        phaseDetails.push({
          pair: label,
          normalizedPhase: normPhase,
          expectedPhase: Math.PI,
          error: phaseErr,
          passed: phaseOk
        });
      }

      // Check 5: Non-adjacent gear clearances (dist > outerRadius_i + outerRadius_j + 1.5)
      for (var a = 0; a < this.gears.length; a++) {
        for (var b = a + 1; b < this.gears.length; b++) {
          var ga = this.gears[a];
          var gb = this.gears[b];
          if (this.adjacentKeySet[ga.id + '|' + gb.id]) {
            continue;
          }
          var sep = Math.hypot(ga.x - gb.x, ga.y - gb.y);
          var sumOuter = ga.outerRadius + gb.outerRadius;
          var clearance = sep - sumOuter;
          if (clearance < minNonAdjacentClearance) {
            minNonAdjacentClearance = clearance;
          }
          var clearOk = sep > sumOuter + GEAR_DEFAULTS.minNonAdjacentClearance;
          if (!clearOk) {
            nonAdjacentPassed = false;
            errors.push('Non-adjacent collision/clearance violation between ' + ga.id + ' and ' + gb.id + ': clearance=' + clearance);
          }
          nonAdjacentDetails.push({
            pair: ga.id + ' <-> ' + gb.id,
            distance: sep,
            sumOuterRadii: sumOuter,
            clearance: clearance,
            passed: clearOk
          });
        }
      }

      // Check 6: Dial boundary (r <= 174), tourbillon aperture, and date window clearances
      var tourb = DIAL_GEOMETRY.tourbillon;
      var dateWin = DIAL_GEOMETRY.dateWindow;
      var dateMinX = dateWin.x - dateWin.halfWidth;
      var dateMaxX = dateWin.x + dateWin.halfWidth;
      var dateMinY = dateWin.y - dateWin.halfHeight;
      var dateMaxY = dateWin.y + dateWin.halfHeight;

      for (var gIdx = 0; gIdx < this.gears.length; gIdx++) {
        var g = this.gears[gIdx];

        var outerReach = Math.hypot(g.x, g.y) + g.outerRadius;
        if (outerReach > maxOuterReach) {
          maxOuterReach = outerReach;
        }
        var insideDial = outerReach <= DIAL_GEOMETRY.maxGearRadius;

        var tourbClearance = Math.hypot(g.x - tourb.x, g.y - tourb.y) - (g.outerRadius + tourb.radius);
        if (tourbClearance < minTourbillonClearance) {
          minTourbillonClearance = tourbClearance;
        }
        var clearsTourbillon = tourbClearance > 0;

        var closestDateX = Math.max(dateMinX, Math.min(g.x, dateMaxX));
        var closestDateY = Math.max(dateMinY, Math.min(g.y, dateMaxY));
        var dateClearance = Math.hypot(g.x - closestDateX, g.y - closestDateY) - g.outerRadius;
        if (dateClearance < minDateWindowClearance) {
          minDateWindowClearance = dateClearance;
        }
        var clearsDateWindow = dateClearance > 0;

        var gearBoundsOk = insideDial && clearsTourbillon && clearsDateWindow;
        if (!gearBoundsOk) {
          boundsPassed = false;
          if (!insideDial) {
            errors.push('Gear ' + g.id + ' exceeds dial radius 174: outerReach=' + outerReach);
          }
          if (!clearsTourbillon) {
            errors.push('Gear ' + g.id + ' overlaps tourbillon aperture: clearance=' + tourbClearance);
          }
          if (!clearsDateWindow) {
            errors.push('Gear ' + g.id + ' overlaps date window: clearance=' + dateClearance);
          }
        }

        boundsDetails.push({
          gearId: g.id,
          outerReach: outerReach,
          insideDial: insideDial,
          tourbillonClearance: tourbClearance,
          clearsTourbillon: clearsTourbillon,
          dateWindowClearance: dateClearance,
          clearsDateWindow: clearsDateWindow,
          passed: gearBoundsOk
        });
      }

      var allPassed = centerDistPassed
        && directionPassed
        && ratioPassed
        && phasePassed
        && nonAdjacentPassed
        && boundsPassed;

      return {
        ok: allPassed,
        time: evalTime,
        gearCount: this.gears.length,
        pairCount: this.meshingPairs.length,
        maxCenterDistanceError: maxCenterDistError,
        maxRatioError: maxRatioError,
        maxPhaseError: maxPhaseError,
        minNonAdjacentClearance: minNonAdjacentClearance,
        maxOuterReach: maxOuterReach,
        minTourbillonClearance: minTourbillonClearance,
        minDateWindowClearance: minDateWindowClearance,
        checks: {
          centerDistance: {
            passed: centerDistPassed,
            maxError: maxCenterDistError,
            details: centerDistDetails
          },
          oppositeDirection: {
            passed: directionPassed,
            details: directionDetails
          },
          speedRatio: {
            passed: ratioPassed,
            maxError: maxRatioError,
            details: ratioDetails
          },
          phaseInvariant: {
            passed: phasePassed,
            maxError: maxPhaseError,
            details: phaseDetails
          },
          nonAdjacentClearance: {
            passed: nonAdjacentPassed,
            minClearance: minNonAdjacentClearance,
            details: nonAdjacentDetails
          },
          dialAndApertureBounds: {
            passed: boundsPassed,
            maxOuterReach: maxOuterReach,
            minTourbillonClearance: minTourbillonClearance,
            minDateWindowClearance: minDateWindowClearance,
            details: boundsDetails
          }
        },
        errors: errors
      };
    }
  }

  // Export public API onto window.WatchApp
  WatchApp.DIAL_GEOMETRY = DIAL_GEOMETRY;
  WatchApp.GEAR_DEFAULTS = GEAR_DEFAULTS;
  WatchApp.computeGearDimensions = computeGearDimensions;
  WatchApp.computeInvoluteToothPoints = computeInvoluteToothPoints;
  WatchApp.buildInvoluteGearPath = buildInvoluteGearPath;
  WatchApp.getGearGeometry = getGearGeometry;
  WatchApp.GearTrain = GearTrain;
})(typeof window !== 'undefined' ? window : globalThis);
