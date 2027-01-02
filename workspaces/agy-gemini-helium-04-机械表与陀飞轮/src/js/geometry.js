/**
 * WatchApp.Geometry
 * Unified horological coordinate system, strict polar dial geometry,
 * true involute gear path generator, spoked wheel cutouts, Swiss club-tooth
 * escape wheel, breathing Archimedean hairspring, and collision-free
 * 6-gear meshing movement train.
 *
 * Pure browser IIFE with zero external dependencies.
 * Exposed as window.WatchApp.Geometry (and globalThis.WatchApp.Geometry).
 */
(function (globalScope) {
  'use strict';

  const root = globalScope || (typeof globalThis !== 'undefined' ? globalThis : this);
  root.WatchApp = root.WatchApp || {};

  // ---------------------------------------------------------------------------
  // Coordinate System & Structural Constants
  // ---------------------------------------------------------------------------

  const CX = 500;
  const CY = 500;
  const VIEWBOX = 1000;

  const RADII = Object.freeze({
    caseOuter: 394,
    bezelOuter: 376,
    bezelMid: 356,
    bezelInner: 338,
    rehautInner: 312,
    minuteOuter: 306,
    minuteInner: 294,
    minuteMajorInner: 288,
    hourOuter: 284,
    hourInner: 248,
    dialPlate: 312,
  });

  const TOURBILLON = Object.freeze({
    cx: 500,
    cy: 646,
    apertureRadius: 82,
    bezelRadius: 92,
    balanceRadius: 48,
    escapeRadius: 24,
    escapeTeeth: 15,
  });

  const DATE_WINDOW = Object.freeze({
    cx: 685,
    cy: 500,
    width: 64,
    height: 42,
    rx: 5,
  });

  // SVG angles: 0° = 3 o'clock, 122° = bottom-left (E), 180° = 9 o'clock, 238° = top-left (F)
  const POWER_RESERVE = Object.freeze({
    cx: 332,
    cy: 500,
    radius: 56,
    startDeg: 122,
    endDeg: 238,
    maxHours: 72,
  });

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const TAU = Math.PI * 2;

  // ---------------------------------------------------------------------------
  // Internal Formatting & Math Helpers
  // ---------------------------------------------------------------------------

  function fmt(num) {
    const rounded = Math.round(num * 1000) / 1000;
    return rounded === 0 ? '0' : String(rounded);
  }

  function normalizeDeg(deg) {
    const mod = deg % 360;
    return mod < 0 ? mod + 360 : mod;
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function polarRad(r, rad) {
    return {
      x: r * Math.cos(rad),
      y: r * Math.sin(rad),
    };
  }

  // ---------------------------------------------------------------------------
  // Polar Conversion Utilities
  // ---------------------------------------------------------------------------

  /**
   * Convert watch-face polar coordinates to Cartesian (0° = 12 o'clock, CW).
   */
  function polarToCartesian(cx, cy, r, watchDeg) {
    const rad = (watchDeg - 90) * DEG2RAD;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  /**
   * Convert standard SVG polar coordinates to Cartesian (0° = 3 o'clock, CW).
   */
  function svgPolarToCartesian(cx, cy, r, svgDeg) {
    const rad = svgDeg * DEG2RAD;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  // ---------------------------------------------------------------------------
  // Dial Scale Generators
  // ---------------------------------------------------------------------------

  /**
   * Generate 60 strictly uniform polar minute ticks (every 6°).
   */
  function generateMinuteTicks() {
    const ticks = [];
    for (let i = 0; i < 60; i += 1) {
      const angleDeg = i * 6;
      const isMajor = i % 5 === 0;
      const rInner = isMajor ? RADII.minuteMajorInner : RADII.minuteInner;
      const rOuter = RADII.minuteOuter;
      const p1 = polarToCartesian(CX, CY, rInner, angleDeg);
      const p2 = polarToCartesian(CX, CY, rOuter, angleDeg);
      ticks.push({
        index: i,
        angleDeg,
        isMajor,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      });
    }
    return ticks;
  }

  /**
   * Generate 12 strictly uniform polar hour indices (every 30°).
   */
  function generateHourIndices() {
    const indices = [];
    for (let i = 0; i < 12; i += 1) {
      indices.push({
        index: i,
        hourLabel: i === 0 ? 12 : i,
        angleDeg: i * 30,
        isTwelve: i === 0,
        isThree: i === 3,
        isSix: i === 6,
        isNine: i === 9,
        rInner: RADII.hourInner,
        rOuter: RADII.hourOuter,
      });
    }
    return indices;
  }

  // ---------------------------------------------------------------------------
  // True Involute Gear Generator
  // ---------------------------------------------------------------------------

  /**
   * Generate a closed true-involute gear SVG path centered at (0, 0).
   * Tooth #0 centerline is strictly aligned to local SVG 0° (+X axis).
   * Uses haute-horlogerie clearance: addendum = 0.85 * m, dedendum = 1.15 * m.
   *
   * @param {number} teeth - Number of teeth (integer >= 6).
   * @param {number} module - Gear module (pitch diameter / teeth).
   * @param {number} [pressureAngleDeg=20] - Pressure angle in degrees.
   * @returns {{ path: string, pitchRadius: number, baseRadius: number, outerRadius: number, rootRadius: number }}
   */
  function generateInvoluteGearPath(teeth, module, pressureAngleDeg) {
    const z = Math.max(6, Math.round(teeth));
    const m = module;
    const alphaDeg = typeof pressureAngleDeg === 'number' ? pressureAngleDeg : 20;
    const alpha = alphaDeg * DEG2RAD;

    const pitchRadius = (z * m) / 2;
    const baseRadius = pitchRadius * Math.cos(alpha);
    const addendum = 0.85 * m;
    const dedendum = 1.15 * m;
    let outerRadius = pitchRadius + addendum;
    const rootRadius = Math.max(0.2, pitchRadius - dedendum);

    const invAlpha = Math.tan(alpha) - alpha;
    const pitchAngle = TAU / z;
    const halfToothAnglePitch = Math.PI / (2 * z);
    const beta = halfToothAnglePitch + invAlpha;

    // Involute starts at max(baseRadius, rootRadius).
    const rStart = Math.max(baseRadius, rootRadius);

    // Guard against pointed/self-intersecting tips for very low tooth counts.
    const tTipRaw = outerRadius > baseRadius
      ? Math.sqrt((outerRadius / baseRadius) * (outerRadius / baseRadius) - 1)
      : 0;
    const invTipRaw = tTipRaw - Math.atan(tTipRaw);
    if (beta - invTipRaw < 0.002) {
      // Bisect largest safe outer radius keeping positive tip land.
      let lo = pitchRadius;
      let hi = outerRadius;
      for (let iter = 0; iter < 16; iter += 1) {
        const mid = (lo + hi) * 0.5;
        const tMid = Math.sqrt((mid / baseRadius) * (mid / baseRadius) - 1);
        const invMid = tMid - Math.atan(tMid);
        if (beta - invMid >= 0.002) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      outerRadius = lo;
    }

    const tStart = rStart > baseRadius
      ? Math.sqrt((rStart / baseRadius) * (rStart / baseRadius) - 1)
      : 0;
    const tEnd = outerRadius > baseRadius
      ? Math.sqrt((outerRadius / baseRadius) * (outerRadius / baseRadius) - 1)
      : 0;

    // Angular half-width at rStart (and clamped below half pitch for extreme tooth counts).
    const invStart = tStart - Math.atan(tStart);
    const rawRootHalfAngle = beta - invStart;
    const rootHalfAngle = Math.min(rawRootHalfAngle, pitchAngle * 0.492);
    const needsRadialFlank = rootRadius < baseRadius - 1e-6;

    // Sample involute flank radii/angles once (6 segments => 7 points per flank >= 5).
    const samples = 6;
    const flankOffsets = [];
    for (let s = 0; s <= samples; s += 1) {
      const frac = s / samples;
      const t = tStart + (tEnd - tStart) * frac;
      const r = baseRadius * Math.sqrt(1 + t * t);
      const inv = t - Math.atan(t);
      const halfAng = Math.min(beta - inv, pitchAngle * 0.492);
      flankOffsets.push({ r, halfAng });
    }

    const commands = [];

    for (let k = 0; k < z; k += 1) {
      const centerAng = k * pitchAngle;

      // Start of tooth k on root circle (lower/negative flank side).
      const rootStartPt = polarRad(rootRadius, centerAng - rootHalfAngle);
      if (k === 0) {
        commands.push(`M ${fmt(rootStartPt.x)} ${fmt(rootStartPt.y)}`);
      } else {
        // Root circular arc connecting previous tooth end to this tooth start (CW, sweep=1).
        commands.push(
          `A ${fmt(rootRadius)} ${fmt(rootRadius)} 0 0 1 ${fmt(rootStartPt.x)} ${fmt(rootStartPt.y)}`
        );
      }

      // Lower flank rising from root to tip.
      if (needsRadialFlank) {
        const basePt = polarRad(flankOffsets[0].r, centerAng - flankOffsets[0].halfAng);
        commands.push(`L ${fmt(basePt.x)} ${fmt(basePt.y)}`);
      }
      for (let s = 1; s < flankOffsets.length; s += 1) {
        const pt = polarRad(flankOffsets[s].r, centerAng - flankOffsets[s].halfAng);
        commands.push(`L ${fmt(pt.x)} ${fmt(pt.y)}`);
      }

      // Tip circular arc across tooth crown (CW, sweep=1).
      const tipEndPt = polarRad(outerRadius, centerAng + flankOffsets[flankOffsets.length - 1].halfAng);
      commands.push(
        `A ${fmt(outerRadius)} ${fmt(outerRadius)} 0 0 1 ${fmt(tipEndPt.x)} ${fmt(tipEndPt.y)}`
      );

      // Upper flank descending from tip to root.
      for (let s = flankOffsets.length - 2; s >= 0; s -= 1) {
        const pt = polarRad(flankOffsets[s].r, centerAng + flankOffsets[s].halfAng);
        commands.push(`L ${fmt(pt.x)} ${fmt(pt.y)}`);
      }

      if (needsRadialFlank) {
        const rootEndPt = polarRad(rootRadius, centerAng + rootHalfAngle);
        commands.push(`L ${fmt(rootEndPt.x)} ${fmt(rootEndPt.y)}`);
      }
    }

    // Close root circular arc from last tooth back to tooth #0 start.
    const firstRootPt = polarRad(rootRadius, -rootHalfAngle);
    commands.push(
      `A ${fmt(rootRadius)} ${fmt(rootRadius)} 0 0 1 ${fmt(firstRootPt.x)} ${fmt(firstRootPt.y)}`
    );
    commands.push('Z');

    return {
      path: commands.join(' '),
      pitchRadius,
      baseRadius,
      outerRadius,
      rootRadius,
    };
  }

  // ---------------------------------------------------------------------------
  // Spoked Gear Inner Cutout Generator
  // ---------------------------------------------------------------------------

  /**
   * Generate closed SVG subpath strings for spoked wheel cutouts.
   * Wound counter-clockwise (opposite to CW outer gear contour) so cutouts
   * work cleanly with both fill-rule="evenodd" and fill-rule="nonzero".
   *
   * @param {number} rootRadius - Gear root radius.
   * @param {number} hubRadius - Central hub outer radius.
   * @param {number} spokes - Number of spokes (e.g. 3..6).
   * @param {number} rimWidth - Radial width of outer rim below root circle.
   * @returns {string[]} Array of closed SVG subpath strings.
   */
  function generateSpokedInnerCutout(rootRadius, hubRadius, spokes, rimWidth) {
    const count = Math.floor(spokes || 0);
    const rOuter = rootRadius - rimWidth;
    const rInner = Math.max(1, hubRadius);
    const radialSpan = rOuter - rInner;

    if (count < 2 || radialSpan < 3.5) {
      return [];
    }

    const sectorAngle = TAU / count;
    const halfSector = sectorAngle * 0.5;
    // Target parallel-sided spoke width scaled to wheel geometry.
    const maxSpokeByHub = (TAU * rInner) / (count * 2.7);
    const spokeWidth = clamp(Math.min(radialSpan * 0.28, maxSpokeByHub, 7.5), 2.4, 7.5);
    const halfSpokeW = spokeWidth * 0.5;

    const maxHalfSpokeAngIn = halfSector * 0.62;
    const maxHalfSpokeAngOut = halfSector * 0.55;
    const spokeAngIn = Math.min(Math.asin(clamp(halfSpokeW / rInner, 0, 0.92)), maxHalfSpokeAngIn);
    const spokeAngOut = Math.min(Math.asin(clamp(halfSpokeW / rOuter, 0, 0.92)), maxHalfSpokeAngOut);

    if (halfSector - spokeAngIn < 0.08 || halfSector - spokeAngOut < 0.08) {
      return [];
    }

    // Small bevel/fillet radius along window corners for refined chamfered spokes.
    const cornerR = clamp(radialSpan * 0.14, 0.8, 3.2);
    const dAngOut = Math.min(cornerR / rOuter, (halfSector - spokeAngOut) * 0.35);
    const dAngIn = Math.min(cornerR / rInner, (halfSector - spokeAngIn) * 0.35);
    const rOutFillet = rOuter - cornerR;
    const rInFillet = rInner + cornerR;

    const subpaths = [];

    for (let i = 0; i < count; i += 1) {
      const mid = i * sectorAngle;
      const aInStart = mid - halfSector + spokeAngIn;
      const aInEnd = mid + halfSector - spokeAngIn;
      const aOutStart = mid - halfSector + spokeAngOut;
      const aOutEnd = mid + halfSector - spokeAngOut;

      const pOutEndArc = polarRad(rOuter, aOutEnd - dAngOut);
      const pOutEndCorner = polarRad(rOuter, aOutEnd);
      const pOutEndSide = polarRad(rOutFillet, aOutEnd);

      const pInEndSide = polarRad(rInFillet, aInEnd);
      const pInEndCorner = polarRad(rInner, aInEnd);
      const pInEndArc = polarRad(rInner, aInEnd - dAngIn);

      const pInStartArc = polarRad(rInner, aInStart + dAngIn);
      const pInStartCorner = polarRad(rInner, aInStart);
      const pInStartSide = polarRad(rInFillet, aInStart);

      const pOutStartSide = polarRad(rOutFillet, aOutStart);
      const pOutStartCorner = polarRad(rOuter, aOutStart);
      const pOutStartArc = polarRad(rOuter, aOutStart + dAngOut);

      const largeArcOut = (aOutEnd - dAngOut) - (aOutStart + dAngOut) > Math.PI ? 1 : 0;
      const largeArcIn = (aInEnd - dAngIn) - (aInStart + dAngIn) > Math.PI ? 1 : 0;

      // Winding: outer arc CCW (sweep=0), side inward, inner arc CW (sweep=1), side outward.
      subpaths.push(
        [
          `M ${fmt(pOutEndArc.x)} ${fmt(pOutEndArc.y)}`,
          `A ${fmt(rOuter)} ${fmt(rOuter)} 0 ${largeArcOut} 0 ${fmt(pOutStartArc.x)} ${fmt(pOutStartArc.y)}`,
          `Q ${fmt(pOutStartCorner.x)} ${fmt(pOutStartCorner.y)} ${fmt(pOutStartSide.x)} ${fmt(pOutStartSide.y)}`,
          `L ${fmt(pInStartSide.x)} ${fmt(pInStartSide.y)}`,
          `Q ${fmt(pInStartCorner.x)} ${fmt(pInStartCorner.y)} ${fmt(pInStartArc.x)} ${fmt(pInStartArc.y)}`,
          `A ${fmt(rInner)} ${fmt(rInner)} 0 ${largeArcIn} 1 ${fmt(pInEndArc.x)} ${fmt(pInEndArc.y)}`,
          `Q ${fmt(pInEndCorner.x)} ${fmt(pInEndCorner.y)} ${fmt(pInEndSide.x)} ${fmt(pInEndSide.y)}`,
          `L ${fmt(pOutEndSide.x)} ${fmt(pOutEndSide.y)}`,
          `Q ${fmt(pOutEndCorner.x)} ${fmt(pOutEndCorner.y)} ${fmt(pOutEndArc.x)} ${fmt(pOutEndArc.y)}`,
          'Z',
        ].join(' ')
      );
    }

    return subpaths;
  }

  // ---------------------------------------------------------------------------
  // Swiss Club-Tooth Escape Wheel Generator
  // ---------------------------------------------------------------------------

  /**
   * Generate a closed Swiss club-tooth escape wheel SVG path centered at (0, 0).
   *
   * @param {number} teeth - Number of escape teeth (typically 15).
   * @param {number} outerR - Outer tip radius.
   * @param {number} innerR - Tooth root rim radius.
   * @returns {string} Closed SVG path data string.
   */
  function generateEscapeWheelPath(teeth, outerR, innerR) {
    const z = Math.max(6, Math.round(teeth));
    const rOut = outerR;
    const rIn = Math.min(innerR, outerR * 0.88);
    const span = rOut - rIn;
    const pitch = TAU / z;
    const commands = [];

    for (let k = 0; k < z; k += 1) {
      const base = k * pitch;
      // Forward-raked locking edge -> beveled club impulse tip -> concave undercut back.
      const pRoot = polarRad(rIn, base);
      const pLeadTip = polarRad(rOut, base + pitch * 0.44);
      const pClubFoot = polarRad(rOut - span * 0.08, base + pitch * 0.62);
      const pBackCtrl = polarRad(rIn + span * 0.34, base + pitch * 0.56);
      const pBackRoot = polarRad(rIn + span * 0.12, base + pitch * 0.30);
      const pNextRoot = polarRad(rIn, base + pitch);

      if (k === 0) {
        commands.push(`M ${fmt(pRoot.x)} ${fmt(pRoot.y)}`);
      }
      // Straight raked locking plane
      commands.push(`L ${fmt(pLeadTip.x)} ${fmt(pLeadTip.y)}`);
      // Club-tooth impulse plane at tip
      commands.push(`L ${fmt(pClubFoot.x)} ${fmt(pClubFoot.y)}`);
      // Concave sweeping back flank plunging to slender waist
      commands.push(`Q ${fmt(pBackCtrl.x)} ${fmt(pBackCtrl.y)} ${fmt(pBackRoot.x)} ${fmt(pBackRoot.y)}`);
      // Root undercut curve flowing into the next tooth root
      commands.push(`Q ${fmt(polarRad(rIn, base + pitch * 0.65).x)} ${fmt(polarRad(rIn, base + pitch * 0.65).y)} ${fmt(pNextRoot.x)} ${fmt(pNextRoot.y)}`);
    }

    commands.push('Z');
    return commands.join(' ');
  }

  // ---------------------------------------------------------------------------
  // Breathing Archimedean Hairspring Generator
  // ---------------------------------------------------------------------------

  /**
   * Generate a smooth Archimedean spiral path for the balance hairspring.
   * phaseNorm in [-1, 1] drives radial breathing expansion/contraction while
   * keeping the inner collet anchor fixed and smoothly coupling the outer end.
   *
   * @param {number} turns - Number of spiral coils.
   * @param {number} innerR - Inner fixed anchor radius.
   * @param {number} outerR - Nominal outer coil radius.
   * @param {number} phaseNorm - Normalized oscillation phase in [-1, 1].
   * @param {number} [pointsPerTurn=36] - Angular sampling density per coil.
   * @returns {string} Open SVG path data string.
   */
  function generateHairspringPath(turns, innerR, outerR, phaseNorm, pointsPerTurn) {
    const nTurns = Math.max(1, turns);
    const ppt = Math.max(12, Math.round(typeof pointsPerTurn === 'number' ? pointsPerTurn : 36));
    const phase = clamp(typeof phaseNorm === 'number' ? phaseNorm : 0, -1, 1);
    const totalSteps = Math.round(nTurns * ppt);
    const radialRange = outerR - innerR;
    const pitch = radialRange / nTurns;

    // Limit radial amplitude relative to pitch so adjacent coils never cross.
    const breathAmp = Math.min(pitch * 0.30, (pitch * 0.22 * nTurns) / Math.PI);
    const outerTwistRad = 0.42;

    const pts = [];
    for (let i = 0; i <= totalSteps; i += 1) {
      const u = i / totalSteps;
      const baseR = innerR + radialRange * u;
      // Inner anchor (u = 0) has zero radial and angular displacement.
      const breathEnvelope = Math.sin(Math.PI * u);
      const r = baseR + phase * breathAmp * breathEnvelope;
      const angle = u * nTurns * TAU + phase * outerTwistRad * u * u;
      pts.push(polarRad(r, angle));
    }

    if (pts.length < 2) {
      return '';
    }

    // Midpoint quadratic smoothing preserves exact endpoints with C1 continuity.
    const commands = [`M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`];
    for (let i = 1; i < pts.length - 1; i += 1) {
      const midX = (pts[i].x + pts[i + 1].x) * 0.5;
      const midY = (pts[i].y + pts[i + 1].y) * 0.5;
      commands.push(`Q ${fmt(pts[i].x)} ${fmt(pts[i].y)} ${fmt(midX)} ${fmt(midY)}`);
    }
    const last = pts[pts.length - 1];
    commands.push(`L ${fmt(last.x)} ${fmt(last.y)}`);

    return commands.join(' ');
  }

  // ---------------------------------------------------------------------------
  // 6-Gear Meshing Movement Train
  // ---------------------------------------------------------------------------

  /**
   * Build the 6-gear continuously meshing involute movement train (m = 3.6, α = 20°).
   * Exact polar chaining ensures adjacent center distances equal r_pi + r_pj (< 1e-12 err),
   * while center-wheel (g2) rests coaxial with the hands stack at (500, 500).
   *
   * Verified clearances:
   * - All gears strictly inside r = 246 (min margin ~24.83 px from hourInner = 248)
   * - Tourbillon bezel (500, 646, r = 92) min margin ~7.74 px (>= 6 px)
   * - Date window (653..717, 479..521) min margin ~21.99 px (>= 8 px)
   * - Power reserve (332, 500, r = 56) min margin ~40.18 px (>= 8 px)
   * - All non-adjacent gear pairs min gap ~14.34 px (>= 4 px)
   */
  function buildGearTrain() {
    const MODULE = 3.6;
    const PRESSURE_ANGLE_DEG = 20;
    const ADDENDUM = 0.85 * MODULE;
    const DEDENDUM = 1.15 * MODULE;

    const specs = [
      {
        id: 'barrel',
        role: 'Mainspring Barrel',
        teeth: 36,
        hubRadius: 19,
        spokes: 5,
        finish: 'barrel',
        zOrder: 1,
      },
      {
        id: 'great-wheel',
        role: 'Great Wheel',
        teeth: 22,
        hubRadius: 11,
        spokes: 5,
        finish: 'gold',
        zOrder: 2,
      },
      {
        id: 'center-wheel',
        role: 'Center Wheel',
        teeth: 24,
        hubRadius: 12,
        spokes: 5,
        finish: 'steel',
        zOrder: 3,
      },
      {
        id: 'third-wheel',
        role: 'Third Wheel',
        teeth: 22,
        hubRadius: 11,
        spokes: 5,
        finish: 'gold',
        zOrder: 4,
      },
      {
        id: 'fourth-wheel',
        role: 'Fourth Wheel',
        teeth: 18,
        hubRadius: 9,
        spokes: 4,
        finish: 'steel',
        zOrder: 5,
      },
      {
        id: 'escape-pinion',
        role: 'Escape Drive Pinion',
        teeth: 14,
        hubRadius: 7,
        spokes: 3,
        finish: 'pinion',
        zOrder: 6,
      },
    ];

    // Direction angles (SVG degrees) from gear[i] center to gear[i + 1] center.
    const linkAnglesDeg = [26, 118, 12, 50, 72];
    const pitchRadii = specs.map((s) => (s.teeth * MODULE) / 2);

    // Anchor gear[2] (Center Wheel) strictly at (CX, CY) = (500, 500),
    // then chain outward forward and backward along exact pitch-sum distances.
    const PIVOT_INDEX = 2;
    const positions = new Array(specs.length);
    positions[PIVOT_INDEX] = { x: CX, y: CY };

    for (let i = PIVOT_INDEX; i < specs.length - 1; i += 1) {
      const ang = linkAnglesDeg[i] * DEG2RAD;
      const dist = pitchRadii[i] + pitchRadii[i + 1];
      positions[i + 1] = {
        x: positions[i].x + dist * Math.cos(ang),
        y: positions[i].y + dist * Math.sin(ang),
      };
    }

    for (let i = PIVOT_INDEX - 1; i >= 0; i -= 1) {
      const ang = (linkAnglesDeg[i] + 180) * DEG2RAD;
      const dist = pitchRadii[i] + pitchRadii[i + 1];
      positions[i] = {
        x: positions[i + 1].x + dist * Math.cos(ang),
        y: positions[i + 1].y + dist * Math.sin(ang),
      };
    }

    const train = [];

    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i];
      const pitchRadius = pitchRadii[i];
      const outerRadius = pitchRadius + ADDENDUM;
      const rootRadius = pitchRadius - DEDENDUM;
      const pos = positions[i];

      let parentId = null;
      let speedRatio = 1;
      let phaseOffsetRad = 0;
      let direction = 1;

      if (i > 0) {
        const prev = train[i - 1];
        parentId = prev.id;
        speedRatio = -prev.speedRatio * (prev.teeth / spec.teeth);
        direction = prev.direction === 1 ? -1 : 1;

        const phi = Math.atan2(pos.y - prev.y, pos.x - prev.x);
        const thetaPrev0 = prev.phaseOffsetDeg * DEG2RAD;
        // Strict tooth-tip-to-valley meshing phase lock:
        // theta_j0 = (phi + PI) - PI/Z_j + (Z_i/Z_j) * (phi - theta_i0)
        phaseOffsetRad = (phi + Math.PI) - Math.PI / spec.teeth + (prev.teeth / spec.teeth) * (phi - thetaPrev0);
      }

      train.push({
        id: spec.id,
        role: spec.role,
        teeth: spec.teeth,
        module: MODULE,
        pressureAngleDeg: PRESSURE_ANGLE_DEG,
        x: pos.x,
        y: pos.y,
        pitchRadius,
        outerRadius,
        rootRadius,
        hubRadius: spec.hubRadius,
        spokes: spec.spokes,
        finish: spec.finish,
        parentId,
        speedRatio,
        phaseOffsetDeg: normalizeDeg(phaseOffsetRad * RAD2DEG),
        direction,
        zOrder: spec.zOrder,
      });
    }

    return train;
  }

  /**
   * Compute instantaneous rotation angle (SVG degrees) for every gear in the train.
   *
   * @param {Array<Object>} train - Gear array produced by buildGearTrain().
   * @param {number} baseAngleDeg - Input rotation angle of root gear (degrees).
   * @returns {Object<string, number>} Map of gear.id -> instantaneous angle in degrees.
   */
  function computeGearAngles(train, baseAngleDeg) {
    const base = typeof baseAngleDeg === 'number' ? baseAngleDeg : 0;
    const angles = {};
    for (let i = 0; i < train.length; i += 1) {
      const gear = train[i];
      angles[gear.id] = gear.phaseOffsetDeg + gear.speedRatio * base;
    }
    return angles;
  }

  // ---------------------------------------------------------------------------
  // Public API Export
  // ---------------------------------------------------------------------------

  root.WatchApp.Geometry = {
    CX,
    CY,
    VIEWBOX,
    RADII,
    TOURBILLON,
    DATE_WINDOW,
    POWER_RESERVE,
    polarToCartesian,
    svgPolarToCartesian,
    generateMinuteTicks,
    generateHourIndices,
    generateInvoluteGearPath,
    generateSpokedInnerCutout,
    generateEscapeWheelPath,
    generateHairspringPath,
    buildGearTrain,
    computeGearAngles,
  };
})(typeof window !== 'undefined' ? window : globalThis);
