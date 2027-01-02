/**
 * Luxury Openworked Tourbillon Mechanical Watch Simulator
 * Haute-Horlogerie Movement Renderer:
 *   - 7-Gear Interlocking Involute Gear Train & Openworked Mainspring Barrel
 *   - 6 o'clock Flying/Bridged Tourbillon (Cavity, Fixed 4th Wheel, Orbiting 15-Tooth
 *     Swiss Club-Tooth Escape Wheel, Rocking Ruby-Jeweled Pallet Fork, Free-Sprung
 *     Balance Wheel with 8 Golden Poising Weights, Breathing Blued-Steel Hairspring,
 *     Sculpted 3-Arm Triskelion Carriage & Openworked Horizontal Tourbillon Bridge)
 *   - Tourbillon Super-LumiNova Nocturnal Emission
 *
 * Pure vanilla JS IIFE attaching `WatchApp.MovementRender` onto `window.WatchApp`.
 * Canonical dial coordinate system: origin (0, 0).
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var HALF_PI = Math.PI * 0.5;
  var THIRD_PI = TWO_PI / 3;

  // Fixed world-space studio key light at -135 deg (top-left)
  var LIGHT_ANGLE = -Math.PI * 0.75;
  var LIGHT_COS = Math.cos(LIGHT_ANGLE); // -0.70710678
  var LIGHT_SIN = Math.sin(LIGHT_ANGLE); // -0.70710678

  // Tourbillon geometry reference constants (aligned with tourbillon.js)
  var POINTER_DOT_RADIUS = 46.6;
  var POINTER_TIP_RADIUS = 49.6;
  var LUME_PIP_RADIUS = 55.6;
  var DIAL_CLIP_RADIUS = 174.6;

  // Geometry caches (built once, zero per-frame allocations)
  var gearShapeCache = Object.create(null);
  var tourbillonPathCache = Object.create(null);
  var sortedGearScratch = [];
  var lastGearsSourceRef = null;
  var lastGearsSourceLen = -1;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function hasPath2D() {
    return typeof Path2D !== 'undefined';
  }

  /**
   * Create a world-space directional linear gradient inside a rotated local frame.
   * By rotating the light vector inversely by `-worldRotation`, the studio highlight
   * remains anchored at -135 deg (top-left) as gears, balance wheels, and cages spin.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} radius
   * @param {number} worldRotation
   * @returns {{lx: number, ly: number, x0: number, y0: number, x1: number, y1: number}}
   */
  function createWorldLitGradient(ctx, radius, worldRotation) {
    var localAngle = LIGHT_ANGLE - worldRotation;
    var lx = Math.cos(localAngle);
    var ly = Math.sin(localAngle);
    return ctx.createLinearGradient(lx * radius, ly * radius, -lx * radius, -ly * radius);
  }

  // =========================================================================
  // Shared Micro-Horological Detail Helpers (Rubies, Chatons, Blued Screws)
  // =========================================================================

  /**
   * Draw a faceted crimson synthetic ruby jewel set in a raised golden chaton
   * with authentic internal refraction and pinpoint top-left specular catchlight.
   */
  function drawRubyJewelAssembly(ctx, x, y, jewelR, theme, opts) {
    var gearsTheme = theme.gears;
    var steelFinish = gearsTheme.finishes.steel;
    var chatonR = jewelR * (opts && opts.chatonScale ? opts.chatonScale : 1.48);
    var jewelBase = (opts && opts.jewelColor) || gearsTheme.rubyBase;
    var jewelGlow = gearsTheme.rubyGlow;
    var jewelHi = gearsTheme.rubyHighlight;
    var chatonColor = gearsTheme.chatonColor;
    var withChatonScrews = Boolean(opts && opts.withChatonScrews);
    var withShockSpring = Boolean(opts && opts.withShockSpring);
    var worldRot = opts && typeof opts.worldRotation === 'number' ? opts.worldRotation : 0;
    var localLight = LIGHT_ANGLE - worldRot;
    var lx = Math.cos(localLight);
    var ly = Math.sin(localLight);

    ctx.save();
    ctx.translate(x, y);

    // Subtle seat recess shadow (world-space offset converted if rotated)
    ctx.beginPath();
    ctx.arc(-lx * 0.65, -ly * 0.75, chatonR + 0.7, 0, TWO_PI);
    ctx.fillStyle = 'rgba(2, 5, 12, 0.45)';
    ctx.fill();

    // Raised golden chaton bezel
    var chatonGrad = ctx.createLinearGradient(
      lx * chatonR,
      ly * chatonR,
      -lx * chatonR,
      -ly * chatonR
    );
    chatonGrad.addColorStop(0.0, '#fff4d4');
    chatonGrad.addColorStop(0.32, chatonColor);
    chatonGrad.addColorStop(0.78, '#6e4e1c');
    chatonGrad.addColorStop(1.0, chatonColor);

    ctx.beginPath();
    ctx.arc(0, 0, chatonR, 0, TWO_PI);
    ctx.fillStyle = chatonGrad;
    ctx.fill();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = 'rgba(30, 18, 6, 0.65)';
    ctx.stroke();

    // Inner bevel seat around the ruby
    ctx.beginPath();
    ctx.arc(0, 0, jewelR + 0.65, 0, TWO_PI);
    ctx.fillStyle = '#2d0611';
    ctx.fill();

    // Faceted crimson synthetic ruby body (light enters top-left, glows internally lower-right)
    var rubyGrad = ctx.createRadialGradient(
      -lx * jewelR * 0.38,
      -ly * jewelR * 0.38,
      jewelR * 0.08,
      0,
      0,
      jewelR
    );
    rubyGrad.addColorStop(0.0, jewelGlow);
    rubyGrad.addColorStop(0.55, jewelBase);
    rubyGrad.addColorStop(0.88, '#6e0924');
    rubyGrad.addColorStop(1.0, '#3a0412');

    ctx.beginPath();
    ctx.arc(0, 0, jewelR, 0, TWO_PI);
    ctx.fillStyle = rubyGrad;
    ctx.fill();

    // Internal luminous refraction crescent on opposite lower-right facet
    var oppAngle = localLight + Math.PI;
    ctx.beginPath();
    ctx.arc(-lx * jewelR * 0.22, -ly * jewelR * 0.22, jewelR * 0.62, oppAngle - 0.62, oppAngle + 0.62);
    ctx.strokeStyle = jewelGlow;
    ctx.lineWidth = Math.max(0.55, jewelR * 0.18);
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Optional Incabloc-style golden shock-absorber lyre spring (for tourbillon capstone)
    if (withShockSpring && jewelR >= 3.5) {
      ctx.save();
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 0.72;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, jewelR * 0.78, -Math.PI * 0.32, Math.PI * 0.32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, jewelR * 0.78, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
      ctx.restore();
    }

    // Central oil sink & polished steel pinion arbor tip
    var arborR = Math.max(0.75, jewelR * 0.31);
    ctx.beginPath();
    ctx.arc(0, 0, arborR + 0.45, 0, TWO_PI);
    ctx.fillStyle = 'rgba(28, 2, 10, 0.72)';
    ctx.fill();

    var arborGrad = ctx.createLinearGradient(
      lx * arborR,
      ly * arborR,
      -lx * arborR,
      -ly * arborR
    );
    arborGrad.addColorStop(0, steelFinish.hubLight);
    arborGrad.addColorStop(0.55, steelFinish.mid);
    arborGrad.addColorStop(1, steelFinish.hubDark);

    ctx.beginPath();
    ctx.arc(0, 0, arborR, 0, TWO_PI);
    ctx.fillStyle = arborGrad;
    ctx.fill();

    // Pinpoint crown specular highlight on top-left of the ruby
    ctx.beginPath();
    ctx.arc(lx * jewelR * 0.48, ly * jewelR * 0.48, Math.max(0.55, jewelR * 0.22), 0, TWO_PI);
    ctx.fillStyle = jewelHi;
    ctx.globalAlpha = 0.92;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx * jewelR * 0.56, ly * jewelR * 0.56, Math.max(0.32, jewelR * 0.11), 0, TWO_PI);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.globalAlpha = 1;

    // Optional miniature blued chaton retaining screws around larger jewels
    if (withChatonScrews) {
      var screwDist = chatonR + 0.55;
      var screwR = Math.max(0.85, jewelR * 0.22);
      var screwCount = opts && opts.chatonScrewCount ? opts.chatonScrewCount : 3;
      var baseAngle = opts && typeof opts.chatonScrewOffset === 'number' ? opts.chatonScrewOffset : -0.5;
      for (var s = 0; s < screwCount; s++) {
        var sa = baseAngle + (s * TWO_PI) / screwCount;
        drawMicroScrew(ctx, Math.cos(sa) * screwDist, Math.sin(sa) * screwDist, screwR, sa + 0.6, theme, worldRot);
      }
    }

    ctx.restore();
  }

  /**
   * Draw a chamfered thermally-blued or polished-steel watchmaker's slotted screw.
   */
  function drawMicroScrew(ctx, x, y, radius, slotAngle, theme, worldRotation) {
    var g = theme.gears;
    var rot = worldRotation || 0;
    var localLight = LIGHT_ANGLE - rot;
    var lx = Math.cos(localLight);
    var ly = Math.sin(localLight);

    ctx.save();
    ctx.translate(x, y);

    // Chamfered countersink recess
    ctx.beginPath();
    ctx.arc(0, 0, radius + 0.55, 0, TWO_PI);
    ctx.fillStyle = 'rgba(2, 6, 14, 0.58)';
    ctx.fill();

    // Domed screw head
    var headGrad = ctx.createLinearGradient(lx * radius, ly * radius, -lx * radius, -ly * radius);
    headGrad.addColorStop(0.0, '#dcebff');
    headGrad.addColorStop(0.22, g.screwLight);
    headGrad.addColorStop(0.74, g.screwDark);
    headGrad.addColorStop(1.0, g.screwLight);

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TWO_PI);
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Precision screw slot
    var cosS = Math.cos(slotAngle);
    var sinS = Math.sin(slotAngle);
    var halfLen = radius * 0.86;
    ctx.beginPath();
    ctx.moveTo(-cosS * halfLen, -sinS * halfLen);
    ctx.lineTo(cosS * halfLen, sinS * halfLen);
    ctx.strokeStyle = g.screwSlot;
    ctx.lineWidth = Math.max(0.55, radius * 0.32);
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Subtle specular glint on screw crown
    ctx.beginPath();
    ctx.arc(lx * radius * 0.34, ly * radius * 0.34, Math.max(0.32, radius * 0.2), 0, TWO_PI);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // 1. Openworked Gear Geometry Caching & Gear Train Renderer
  // =========================================================================

  /**
   * Trace the openworked spoke window cutouts for a gear onto a Path2D or CanvasRenderingContext2D.
   * Windows lie strictly between `hubR = rootRadius * 0.30` and `innerRimR = rootRadius * 0.77`,
   * sculpting tapered horological spokes with smooth rounded corner fillets.
   */
  function traceSpokeWindows(target, spokes, hubR, innerRimR) {
    var count = Math.max(3, Math.round(spokes || 5));
    var radialSpan = innerRimR - hubR;
    if (radialSpan < 2.2) {
      return;
    }

    var sector = TWO_PI / count;
    // Tapered horological spokes: broader at hub, gracefully narrower at inner rim
    var spokeHalfLinearHub = Math.max(1.25, hubR * 0.22);
    var spokeHalfLinearRim = Math.max(0.9, innerRimR * 0.082);
    var halfAngHub = clamp(spokeHalfLinearHub / hubR, 0.09, sector * 0.27);
    var halfAngRim = clamp(spokeHalfLinearRim / innerRimR, 0.055, sector * 0.19);

    var filletR = Math.min(2.3, radialSpan * 0.24);
    var filletAngHub = Math.min((filletR * 0.95) / hubR, (sector - 2 * halfAngHub) * 0.28);
    var filletAngRim = Math.min((filletR * 0.95) / innerRimR, (sector - 2 * halfAngRim) * 0.28);

    var hubStraightR = hubR + filletR;
    var rimStraightR = innerRimR - filletR;

    for (var k = 0; k < count; k++) {
      var aStart = k * sector;
      var aEnd = (k + 1) * sector;

      var hubA0 = aStart + halfAngHub;
      var hubA1 = aEnd - halfAngHub;
      var rimA0 = aStart + halfAngRim;
      var rimA1 = aEnd - halfAngRim;

      if (hubA1 - hubA0 < 0.08 || rimA1 - rimA0 < 0.08) {
        continue;
      }

      var hArc0 = hubA0 + filletAngHub;
      var hArc1 = hubA1 - filletAngHub;
      var rArc0 = rimA0 + filletAngRim;
      var rArc1 = rimA1 - filletAngRim;

      // Start on inner hub arc after first fillet
      target.moveTo(hubR * Math.cos(hArc0), hubR * Math.sin(hArc0));

      // Inner arc along hub (clockwise)
      target.arc(0, 0, hubR, hArc0, hArc1, false);

      // Corner fillet transitioning from hub arc onto spoke k+1 wall
      target.quadraticCurveTo(
        hubR * Math.cos(hubA1),
        hubR * Math.sin(hubA1),
        hubStraightR * Math.cos(hubA1 - (hubA1 - rimA1) * 0.14),
        hubStraightR * Math.sin(hubA1 - (hubA1 - rimA1) * 0.14)
      );

      // Radial spoke k+1 flank rising out to rim fillet
      target.lineTo(
        rimStraightR * Math.cos(rimA1 + (hubA1 - rimA1) * 0.14),
        rimStraightR * Math.sin(rimA1 + (hubA1 - rimA1) * 0.14)
      );

      // Corner fillet onto outer rim arc
      target.quadraticCurveTo(
        innerRimR * Math.cos(rimA1),
        innerRimR * Math.sin(rimA1),
        innerRimR * Math.cos(rArc1),
        innerRimR * Math.sin(rArc1)
      );

      // Outer arc along inner rim (counter-clockwise)
      target.arc(0, 0, innerRimR, rArc1, rArc0, true);

      // Corner fillet descending onto spoke k flank
      target.quadraticCurveTo(
        innerRimR * Math.cos(rimA0),
        innerRimR * Math.sin(rimA0),
        rimStraightR * Math.cos(rimA0 - (rimA0 - hubA0) * 0.14),
        rimStraightR * Math.sin(rimA0 - (rimA0 - hubA0) * 0.14)
      );

      // Radial spoke k flank descending back to hub fillet
      target.lineTo(
        hubStraightR * Math.cos(hubA0 + (rimA0 - hubA0) * 0.14),
        hubStraightR * Math.sin(hubA0 + (rimA0 - hubA0) * 0.14)
      );

      // Corner fillet closing cleanly back onto hub arc
      target.quadraticCurveTo(
        hubR * Math.cos(hubA0),
        hubR * Math.sin(hubA0),
        hubR * Math.cos(hArc0),
        hubR * Math.sin(hArc0)
      );

      target.closePath();
    }
  }

  /**
   * Build and cache openworked Path2D geometry for a gear so 60fps rendering
   * performs zero contour recomputation.
   */
  function getGearRenderBundle(gear) {
    var innerRimR = gear.rootRadius * 0.77;
    var hubR = gear.rootRadius * 0.30;
    var spokes = gear.spokes || 5;
    var key =
      gear.teeth +
      '|' +
      gear.moduleSize +
      '|' +
      gear.rootRadius.toFixed(2) +
      '|' +
      spokes;

    var cached = gearShapeCache[key];
    if (cached) {
      return cached;
    }

    var outerPath = gear.path2D || null;
    var openworkedPath = null;
    var windowsPath = null;

    if (hasPath2D()) {
      openworkedPath = new Path2D();
      var pts = gear.toothPoints;
      if (pts && pts.length > 0) {
        openworkedPath.moveTo(pts[0].x, pts[0].y);
        for (var i = 1; i < pts.length; i++) {
          openworkedPath.lineTo(pts[i].x, pts[i].y);
        }
        openworkedPath.closePath();
      } else if (outerPath && typeof openworkedPath.addPath === 'function') {
        openworkedPath.addPath(outerPath);
      }

      traceSpokeWindows(openworkedPath, spokes, hubR, innerRimR);

      windowsPath = new Path2D();
      traceSpokeWindows(windowsPath, spokes, hubR, innerRimR);

      if (!outerPath && pts && pts.length > 0) {
        outerPath = new Path2D();
        outerPath.moveTo(pts[0].x, pts[0].y);
        for (var j = 1; j < pts.length; j++) {
          outerPath.lineTo(pts[j].x, pts[j].y);
        }
        outerPath.closePath();
      }
    }

    cached = {
      innerRimR: innerRimR,
      hubR: hubR,
      spokes: spokes,
      outerPath: outerPath,
      openworkedPath: openworkedPath,
      windowsPath: windowsPath
    };
    gearShapeCache[key] = cached;
    return cached;
  }

  /**
   * Return gears sorted cleanly in depth order without per-frame array allocation.
   * Lower layers (`barrel_wheel` layer 0 -> `winding`/`third`/`fifth` layer 1 ->
   * `center`/`fourth`/`relay` layer 2) draw bottom-to-top.
   */
  function getDepthSortedGears(gears) {
    if (gears === lastGearsSourceRef && gears.length === lastGearsSourceLen) {
      return sortedGearScratch;
    }

    sortedGearScratch.length = gears.length;
    for (var i = 0; i < gears.length; i++) {
      sortedGearScratch[i] = gears[i];
    }

    sortedGearScratch.sort(function (a, b) {
      var la = typeof a.layer === 'number' ? a.layer : 1;
      var lb = typeof b.layer === 'number' ? b.layer : 1;
      if (la !== lb) {
        return la - lb;
      }
      // Larger gears sit subtly beneath smaller wheels on the same layer
      return b.pitchRadius - a.pitchRadius;
    });

    lastGearsSourceRef = gears;
    lastGearsSourceLen = gears.length;
    return sortedGearScratch;
  }

  /**
   * Render the recessed mainspring barrel drum and coiled multi-turn steel mainspring spiral
   * behind the openworked barrel wheel spokes.
   * Coil radial tension responds organically to `powerReserve` in [0, 1].
   */
  function drawMainspringBarrelInterior(ctx, gear, bundle, theme, powerReserve) {
    var gTheme = theme.gears;
    var pr = clamp(typeof powerReserve === 'number' && isFinite(powerReserve) ? powerReserve : 0.78, 0, 1);
    var drumR = bundle.innerRimR + 1.4;
    var wallInnerR = bundle.innerRimR - 1.1;
    var hubR = bundle.hubR;

    ctx.save();
    ctx.translate(gear.x, gear.y);

    // 1. Deep recessed barrel drum interior cavity
    var cavityGrad = ctx.createRadialGradient(
      -drumR * 0.22,
      -drumR * 0.22,
      hubR * 0.35,
      0,
      0,
      drumR
    );
    cavityGrad.addColorStop(0.0, theme.isLightDial ? '#231b12' : '#091122');
    cavityGrad.addColorStop(0.72, theme.isLightDial ? '#150f0a' : '#050a15');
    cavityGrad.addColorStop(1.0, '#020409');

    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, TWO_PI);
    ctx.fillStyle = cavityGrad;
    ctx.fill();

    // Subtle concentric brushed floor rings inside barrel drum
    ctx.strokeStyle = theme.isLightDial ? 'rgba(220, 185, 130, 0.06)' : 'rgba(150, 180, 225, 0.05)';
    ctx.lineWidth = 0.65;
    for (var gr = hubR + 4; gr < wallInnerR - 2; gr += 4.5) {
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, TWO_PI);
      ctx.stroke();
    }

    // 2. Machined inner barrel drum retaining wall (`barrelWall`)
    var wallGrad = ctx.createLinearGradient(
      -LIGHT_COS * drumR,
      -LIGHT_SIN * drumR,
      LIGHT_COS * drumR,
      LIGHT_SIN * drumR
    );
    wallGrad.addColorStop(0.0, gTheme.barrelWall);
    wallGrad.addColorStop(0.55, '#2b2016');
    wallGrad.addColorStop(1.0, gTheme.barrelWall);

    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, TWO_PI);
    ctx.arc(0, 0, wallInnerR, 0, TWO_PI, true);
    ctx.fillStyle = wallGrad;
    ctx.fill('evenodd');

    // 3. Coiled multi-turn steel mainspring spiral
    // High reserve: more turns tightly cinched inward around the arbor.
    // Low reserve: fewer turns relaxed outward against the outer barrel wall.
    var turns = 3.7 + pr * 2.35;
    var totalAngle = turns * TWO_PI;
    var rStart = hubR * (1.20 - pr * 0.34);
    var rEnd = wallInnerR * (0.965 - pr * 0.115);
    var radialSpan = Math.max(4, rEnd - rStart);
    var radialExp = 0.78 + pr * 0.56; // <1 packs near outer wall; >1 packs tightly around arbor
    var startPhase = gear.angle * 0.35 + pr * Math.PI * 1.6;
    var samples = 160;

    // Helper to trace the spiral directly onto ctx without allocating point objects
    function traceMainspringSpiral(offsetX, offsetY) {
      ctx.beginPath();
      for (var i = 0; i <= samples; i++) {
        var u = i / samples;
        var r = rStart + radialSpan * Math.pow(u, radialExp);
        var theta = startPhase + u * totalAngle;
        var px = offsetX + r * Math.cos(theta);
        var py = offsetY + r * Math.sin(theta);
        if (i === 0) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
    }

    // Pass A: Recessed coil shadow on drum floor
    traceMainspringSpiral(0.65, 0.95);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Pass B: Tempered spring-steel coil ribbon (`mainspringCoil`)
    traceMainspringSpiral(0, 0);
    ctx.strokeStyle = gTheme.mainspringCoil;
    ctx.lineWidth = 1.95;
    ctx.stroke();

    // Pass C: Top-left metallic ribbon highlight (`mainspringHighlight`)
    var coilHiGrad = ctx.createLinearGradient(
      LIGHT_COS * wallInnerR,
      LIGHT_SIN * wallInnerR,
      -LIGHT_COS * wallInnerR,
      -LIGHT_SIN * wallInnerR
    );
    coilHiGrad.addColorStop(0.0, gTheme.mainspringHighlight);
    coilHiGrad.addColorStop(0.55, gTheme.mainspringCoil);
    coilHiGrad.addColorStop(1.0, 'rgba(20, 28, 42, 0.55)');

    traceMainspringSpiral(-0.28, -0.28);
    ctx.strokeStyle = coilHiGrad;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Soft inner lip cast shadow from barrel cover onto coils
    var lipShadow = ctx.createRadialGradient(0, 0, wallInnerR - 4.5, 0, 0, drumR);
    lipShadow.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    lipShadow.addColorStop(0.75, 'rgba(0, 0, 0, 0.35)');
    lipShadow.addColorStop(1.0, 'rgba(0, 0, 0, 0.68)');
    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, TWO_PI);
    ctx.fillStyle = lipShadow;
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw a single involute openworked gear with world-space studio lighting,
   * drop shadow, circular brushed rim, beveled spokes, hub collet, and ruby jewel.
   */
  function drawSingleGear(ctx, gear, theme, powerReserve) {
    var finishes = theme.gears.finishes;
    var finish = finishes[gear.metal] || finishes.gold;
    var bundle = getGearRenderBundle(gear);
    var innerRimR = bundle.innerRimR;
    var hubR = bundle.hubR;
    var outerR = gear.outerRadius;
    var rootR = gear.rootRadius;

    // 1. World-space soft drop shadow offset (+1.5, +2.4) BEFORE rotating gear
    ctx.save();
    ctx.translate(gear.x + 1.5, gear.y + 2.4);
    ctx.rotate(gear.angle);
    ctx.fillStyle = theme.isLightDial ? 'rgba(24, 16, 6, 0.30)' : 'rgba(2, 5, 14, 0.52)';
    if (gear.isBarrel) {
      // Barrel drum casts a solid circular shadow beneath the wheel
      if (bundle.outerPath) {
        ctx.fill(bundle.outerPath);
      } else {
        WatchApp.buildInvoluteGearPath(ctx, gear);
        ctx.fill();
      }
    } else if (bundle.openworkedPath) {
      ctx.fill(bundle.openworkedPath, 'evenodd');
    } else {
      WatchApp.buildInvoluteGearPath(ctx, gear);
      traceSpokeWindows(ctx, bundle.spokes, hubR, innerRimR);
      ctx.fill('evenodd');
    }
    ctx.restore();

    // 2. Openworked mainspring barrel cavity & coiled spiral behind the spokes
    if (gear.isBarrel) {
      drawMainspringBarrelInterior(ctx, gear, bundle, theme, powerReserve);
    }

    // 3. Rotating involute gear body & openworked spoked wheel
    ctx.save();
    ctx.translate(gear.x, gear.y);
    ctx.rotate(gear.angle);

    // Metallic linear gradient rotated inversely by -gear.angle so light stays locked at -135 deg
    var bodyGrad = createWorldLitGradient(ctx, outerR, gear.angle);
    bodyGrad.addColorStop(0.0, finish.light);
    bodyGrad.addColorStop(0.36, finish.mid);
    bodyGrad.addColorStop(0.76, finish.dark);
    bodyGrad.addColorStop(1.0, finish.spoke);

    ctx.fillStyle = bodyGrad;
    if (bundle.openworkedPath) {
      ctx.fill(bundle.openworkedPath, 'evenodd');
    } else {
      WatchApp.buildInvoluteGearPath(ctx, gear);
      traceSpokeWindows(ctx, bundle.spokes, hubR, innerRimR);
      ctx.fill('evenodd');
    }

    // Circular satin brushing (soleillage) micro-grooves along the wheel rim
    var rimMidR = (innerRimR + rootR) * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, rimMidR, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(0.5, (rootR - innerRimR) * 0.24);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, rootR - 0.7, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Crisp outer involute tooth profile stroke
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.68;
    ctx.strokeStyle = finish.stroke;
    if (bundle.outerPath) {
      ctx.stroke(bundle.outerPath);
    } else {
      WatchApp.buildInvoluteGearPath(ctx, gear);
      ctx.stroke();
    }

    // Inner rim & openworked spoke chamfer bevel highlight (world-lit)
    var bevelGrad = createWorldLitGradient(ctx, innerRimR, gear.angle);
    bevelGrad.addColorStop(0.0, finish.light);
    bevelGrad.addColorStop(0.45, finish.spoke);
    bevelGrad.addColorStop(1.0, finish.stroke);

    ctx.lineWidth = 0.85;
    ctx.strokeStyle = bevelGrad;
    if (bundle.windowsPath) {
      ctx.stroke(bundle.windowsPath);
    } else {
      ctx.beginPath();
      traceSpokeWindows(ctx, bundle.spokes, hubR, innerRimR);
      ctx.stroke();
    }

    // Sculpted centerline ridge highlights along each spoke arm
    var spokeCount = bundle.spokes;
    var spokeSector = TWO_PI / spokeCount;
    var ridgeGrad = createWorldLitGradient(ctx, innerRimR, gear.angle);
    ridgeGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.42)');
    ridgeGrad.addColorStop(0.55, finish.light);
    ridgeGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.08)');

    ctx.strokeStyle = ridgeGrad;
    ctx.lineWidth = gear.isBarrel ? 1.05 : 0.72;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var s = 0; s < spokeCount; s++) {
      var sa = s * spokeSector;
      var sc = Math.cos(sa);
      var ss = Math.sin(sa);
      ctx.moveTo(sc * (hubR + 0.8), ss * (hubR + 0.8));
      ctx.lineTo(sc * (innerRimR - 0.6), ss * (innerRimR - 0.6));
    }
    ctx.stroke();

    // Inner rim step accent ring (world-lit specular edge)
    var rimAccentGrad = createWorldLitGradient(ctx, innerRimR, gear.angle);
    rimAccentGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.46)');
    rimAccentGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
    rimAccentGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.28)');
    ctx.beginPath();
    ctx.arc(0, 0, innerRimR + 0.4, 0, TWO_PI);
    ctx.strokeStyle = rimAccentGrad;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Barrel arbor tri-lobe ratchet detail on the large barrel wheel hub
    if (gear.isBarrel) {
      var colletR = hubR * 0.86;
      var colletGrad = createWorldLitGradient(ctx, colletR, gear.angle);
      colletGrad.addColorStop(0.0, theme.gears.finishes.steel.hubLight);
      colletGrad.addColorStop(0.5, theme.gears.finishes.steel.mid);
      colletGrad.addColorStop(1.0, theme.gears.finishes.steel.hubDark);

      ctx.beginPath();
      ctx.arc(0, 0, colletR, 0, TWO_PI);
      ctx.fillStyle = colletGrad;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = theme.gears.finishes.steel.stroke;
      ctx.stroke();

      // Sunburst micro-grooves on barrel ratchet cap
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, colletR * 0.76, 0, TWO_PI);
      ctx.stroke();

      // 3 blued retaining screws on the rotating barrel ratchet cap
      var bScrewR = colletR * 0.66;
      for (var bs = 0; bs < 3; bs++) {
        var bsa = bs * THIRD_PI + 0.35;
        drawMicroScrew(
          ctx,
          Math.cos(bsa) * bScrewR,
          Math.sin(bsa) * bScrewR,
          1.75,
          bsa + 0.7,
          theme,
          gear.angle
        );
      }
    }

    ctx.restore();

    // 4. World-space Central Hub Collar, Golden Chaton & Faceted Synthetic Ruby Jewel
    ctx.save();
    ctx.translate(gear.x, gear.y);

    if (!gear.isBarrel) {
      var collarR = hubR * 0.94;
      var hubGrad = ctx.createLinearGradient(
        LIGHT_COS * collarR,
        LIGHT_SIN * collarR,
        -LIGHT_COS * collarR,
        -LIGHT_SIN * collarR
      );
      hubGrad.addColorStop(0.0, finish.hubLight);
      hubGrad.addColorStop(0.52, finish.mid);
      hubGrad.addColorStop(1.0, finish.hubDark);

      ctx.beginPath();
      ctx.arc(0, 0, collarR, 0, TWO_PI);
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = finish.stroke;
      ctx.stroke();

      // Recessed central pinion seat
      ctx.beginPath();
      ctx.arc(0, 0, collarR * 0.74, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 0.45;
      ctx.stroke();
    }

    if (gear.hasJewel) {
      var jewelR =
        typeof gear.jewelRadius === 'number' && gear.jewelRadius > 0
          ? clamp(gear.jewelRadius, 2.2, 5.2)
          : clamp(hubR * 0.42, 2.2, 5.0);
      drawRubyJewelAssembly(ctx, 0, 0, jewelR, theme, {
        chatonScale: gear.isBarrel ? 1.42 : 1.46,
        withChatonScrews: !gear.isBarrel && hubR >= 7.8,
        chatonScrewCount: hubR >= 10 ? 3 : 2,
        chatonScrewOffset: gear.id === 'center_wheel' ? 0.5 : -0.4
      });
    }

    ctx.restore();
  }

  /**
   * Public Method 1:
   * Render all 7 meshing involute gears with world-space top-left (-135 deg) studio lighting,
   * recessed openworked mainspring barrel, tapered spokes, golden chatons, and crimson rubies.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {WatchApp.GearTrain} gearTrain
   * @param {object} theme
   * @param {object} [timeSnap]
   */
  function drawGearTrain(ctx, gearTrain, theme, timeSnap) {
    if (!ctx || !gearTrain || typeof gearTrain.getGears !== 'function' || !theme) {
      return;
    }

    var gears = gearTrain.getGears();
    if (!gears || gears.length === 0) {
      return;
    }

    var sortedGears = getDepthSortedGears(gears);
    var powerReserve =
      timeSnap && typeof timeSnap.powerReserve === 'number' ? timeSnap.powerReserve : 0.78;

    ctx.save();
    // Clip cleanly inside the openworked movement cavity so shadows never touch the chapter ring
    ctx.beginPath();
    ctx.arc(0, 0, DIAL_CLIP_RADIUS, 0, TWO_PI);
    ctx.clip();

    for (var i = 0; i < sortedGears.length; i++) {
      drawSingleGear(ctx, sortedGears[i], theme, powerReserve);
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. Tourbillon Geometry Path Builders (Cached Once)
  // =========================================================================

  /**
   * Trace a 60-tooth fixed internal 4th-wheel ring around the tourbillon aperture perimeter.
   */
  function traceFixedFourthWheelRing(target, outerR, rootR, tipR, teeth) {
    // Outer perimeter circle (clockwise)
    target.moveTo(outerR, 0);
    target.arc(0, 0, outerR, 0, TWO_PI, false);
    target.closePath();

    // Inner micro-toothed ring (counter-clockwise so even-odd creates a crisp toothed ring)
    var step = TWO_PI / teeth;
    for (var i = teeth; i >= 0; i--) {
      var aBase = i * step;
      var aTip1 = aBase - step * 0.34;
      var aTip0 = aBase - step * 0.54;
      var aRoot = aBase - step * 0.88;

      if (i === teeth) {
        target.moveTo(rootR * Math.cos(aBase), rootR * Math.sin(aBase));
      } else {
        target.lineTo(rootR * Math.cos(aBase), rootR * Math.sin(aBase));
      }
      if (i > 0) {
        target.lineTo(tipR * Math.cos(aTip1), tipR * Math.sin(aTip1));
        target.lineTo(tipR * Math.cos(aTip0), tipR * Math.sin(aTip0));
        target.lineTo(rootR * Math.cos(aRoot), rootR * Math.sin(aRoot));
      }
    }
    target.closePath();
  }

  /**
   * Trace the authentic 15-tooth raked Swiss club-tooth escape wheel + 3 openworked spoke windows.
   */
  function traceEscapeWheel(target, tipR, teeth) {
    var rootR = tipR * 0.64;
    var innerRimR = tipR * 0.50;
    var hubR = tipR * 0.22;
    var pitch = TWO_PI / teeth;

    for (var k = 0; k < teeth; k++) {
      var a = k * pitch;
      var p0x = rootR * Math.cos(a);
      var p0y = rootR * Math.sin(a);
      if (k === 0) {
        target.moveTo(p0x, p0y);
      } else {
        target.lineTo(p0x, p0y);
      }

      // Concave raked leading flank rising to club tooth impulse face
      var midLeadR = rootR + (tipR - rootR) * 0.56;
      target.lineTo(midLeadR * Math.cos(a + pitch * 0.28), midLeadR * Math.sin(a + pitch * 0.28));
      target.lineTo(tipR * Math.cos(a + pitch * 0.50), tipR * Math.sin(a + pitch * 0.50));

      // Angled Swiss club impulse plane
      var trailTipR = tipR - 0.55;
      target.lineTo(trailTipR * Math.cos(a + pitch * 0.64), trailTipR * Math.sin(a + pitch * 0.64));

      // Hollowed trailing flank descending back to root gullet
      var midTrailR = rootR + (tipR - rootR) * 0.44;
      target.lineTo(midTrailR * Math.cos(a + pitch * 0.47), midTrailR * Math.sin(a + pitch * 0.47));
      target.lineTo(rootR * Math.cos(a + pitch * 0.34), rootR * Math.sin(a + pitch * 0.34));
    }
    target.closePath();

    // 3 openworked spokes inside the escape wheel
    var spokeHalfAng = 0.22;
    for (var s = 0; s < 3; s++) {
      var sa0 = s * THIRD_PI + spokeHalfAng;
      var sa1 = (s + 1) * THIRD_PI - spokeHalfAng;
      target.moveTo(hubR * Math.cos(sa0), hubR * Math.sin(sa0));
      target.arc(0, 0, hubR, sa0, sa1, false);
      target.lineTo(innerRimR * Math.cos(sa1), innerRimR * Math.sin(sa1));
      target.arc(0, 0, innerRimR, sa1, sa0, true);
      target.closePath();
    }
  }

  /**
   * Trace the sculpted Swiss lever pallet fork in pivot-local coordinates.
   * Oriented precisely between the escape wheel at (16, -11) and balance roller at (0, 0)
   * relative to pallet pivot (6, -20).
   */
  function buildPalletForkGeometry(palletPivot, escapeOffset) {
    var dxE = escapeOffset.x - palletPivot.x;
    var dyE = escapeOffset.y - palletPivot.y;
    var dirPE = Math.atan2(dyE, dxE); // ~ +42 deg toward escape wheel
    var dirPB = Math.atan2(-palletPivot.y, -palletPivot.x); // ~ +106.7 deg toward balance (0, 0)

    // Entry & exit horn angles straddling the escape wheel tooth circle
    var entryAng = dirPE - 1.08;
    var entryLen = 11.4;
    var exitAng = dirPE + 0.98;
    var exitLen = 9.4;

    var entryTipX = Math.cos(entryAng) * entryLen;
    var entryTipY = Math.sin(entryAng) * entryLen;
    var exitTipX = Math.cos(exitAng) * exitLen;
    var exitTipY = Math.sin(exitAng) * exitLen;

    // Fork lever arm points toward balance staff roller jewel at (0, 0)
    var leverAng = dirPB + 0.14;
    var leverLen = 12.6;

    return {
      dirPE: dirPE,
      dirPB: dirPB,
      entryAng: entryAng,
      entryLen: entryLen,
      entryTipX: entryTipX,
      entryTipY: entryTipY,
      exitAng: exitAng,
      exitLen: exitLen,
      exitTipX: exitTipX,
      exitTipY: exitTipY,
      leverAng: leverAng,
      leverLen: leverLen
    };
  }

  /**
   * Trace the sculpted 3-arm Lyre / Triskelion Upper Tourbillon Carriage in cage-local coords.
   * Arm #0 points straight UP (-PI/2, 12 o'clock at cageAngle = 0) with a sharp seconds pointer.
   */
  function traceUpperTourbillonCage(target, cageRadius) {
    var rimOuterR = cageRadius - 0.8; // 44.2
    var rimInnerR = cageRadius - 4.2; // 40.8
    var hubOuterR = 8.4;
    var hubInnerR = 5.4;
    var pointerBaseHalfAng = 0.068;

    // 1. Outer carriage silhouette (clockwise) with sculpted pillar ears & Arm #0 seconds pointer
    var steps = 240;
    for (var i = 0; i <= steps; i++) {
      var a = -HALF_PI + (i / steps) * TWO_PI;
      var r = rimOuterR;

      // Subtle sculpted outer ears at the 3 pillar screw bosses (-90, +30, +150 deg)
      for (var k = 0; k < 3; k++) {
        var armA = -HALF_PI + k * THIRD_PI;
        var diff = a - armA;
        while (diff > Math.PI) diff -= TWO_PI;
        while (diff < -Math.PI) diff += TWO_PI;
        var absDiff = Math.abs(diff);
        if (absDiff < 0.16) {
          var earBump = 1.25 * Math.cos((absDiff / 0.16) * HALF_PI);
          r = Math.max(r, rimOuterR + earBump);
        }
      }

      // Sharp tourbillon seconds indicator pointer extending from Arm #0 (-PI/2)
      var pDiff = a + HALF_PI;
      while (pDiff > Math.PI) pDiff -= TWO_PI;
      while (pDiff < -Math.PI) pDiff += TWO_PI;
      if (Math.abs(pDiff) < pointerBaseHalfAng) {
        var u = 1 - Math.abs(pDiff) / pointerBaseHalfAng;
        r = rimOuterR + 1.2 + u * (POINTER_TIP_RADIUS - (rimOuterR + 1.2));
      }

      var px = r * Math.cos(a);
      var py = r * Math.sin(a);
      if (i === 0) {
        target.moveTo(px, py);
      } else {
        target.lineTo(px, py);
      }
    }
    target.closePath();

    // 2. Three wide openworked sector windows between hub (8.4) and inner cage ring (40.8)
    // Sculpted slender lyre-curved arms keep the balance wheel and hairspring clearly showcased
    var armHalfHubAng = 0.25;
    var armHalfRimAng = 0.068;
    var armMidR = (hubOuterR + rimInnerR) * 0.5;
    var armMidHalfAng = 0.088;

    for (var w = 0; w < 3; w++) {
      var a0 = -HALF_PI + w * THIRD_PI;
      var a1 = a0 + THIRD_PI;

      var h0 = a0 + armHalfHubAng;
      var h1 = a1 - armHalfHubAng;
      var r0 = a0 + armHalfRimAng;
      var r1 = a1 - armHalfRimAng;

      // Subtle lyre S-curve bend on arm edges for haute-horlogerie elegance
      var midRightAng = a1 - armMidHalfAng;
      var midLeftAng = a0 + armMidHalfAng;

      target.moveTo(hubOuterR * Math.cos(h0), hubOuterR * Math.sin(h0));
      target.arc(0, 0, hubOuterR, h0, h1, false);

      // Right wall curving outward from hub to inner rim
      target.quadraticCurveTo(
        armMidR * Math.cos(midRightAng),
        armMidR * Math.sin(midRightAng),
        rimInnerR * Math.cos(r1),
        rimInnerR * Math.sin(r1)
      );

      // Inner rim arc (counter-clockwise)
      target.arc(0, 0, rimInnerR, r1, r0, true);

      // Left wall curving inward back to hub
      target.quadraticCurveTo(
        armMidR * Math.cos(midLeftAng),
        armMidR * Math.sin(midLeftAng),
        hubOuterR * Math.cos(h0),
        hubOuterR * Math.sin(h0)
      );
      target.closePath();
    }

    // 3. Central open hub bore (exposes balance staff & ruby capstone below)
    target.moveTo(hubInnerR, 0);
    target.arc(0, 0, hubInnerR, 0, TWO_PI, true);
    target.closePath();
  }

  /**
   * Trace the slender horizontal openworked arched tourbillon bridge spanning
   * from (-56.5, 0) to (+56.5, 0) with central jewel boss (r = 10.6) and lancet openings.
   */
  function traceHorizontalTourbillonBridge(target) {
    var bossR = 10.6;
    var bossJoinX = 9.4;
    var bossJoinY = Math.sqrt(bossR * bossR - bossJoinX * bossJoinX); // ~4.90
    var bossAng = Math.atan2(bossJoinY, bossJoinX); // ~0.48 rad

    // Top contour: left foot -> left arm -> central jewel boss -> right arm -> right foot
    target.moveTo(-56.6, 0);
    // Left rounded foot top curve
    target.bezierCurveTo(-56.6, -4.4, -54.0, -6.2, -50.6, -6.0);
    // Slender tapered left bridge arm curving gracefully into center boss
    target.bezierCurveTo(-44.0, -5.6, -34.0, -4.5, -24.0, -4.7);
    target.bezierCurveTo(-17.0, -4.8, -12.6, -5.4, -bossJoinX, -bossJoinY);
    // Top arc of central jewel boss
    target.arc(0, 0, bossR, Math.PI + bossAng, -bossAng, false);
    // Slender tapered right bridge arm curving out to right foot
    target.bezierCurveTo(12.6, -5.4, 17.0, -4.8, 24.0, -4.7);
    target.bezierCurveTo(34.0, -4.5, 44.0, -5.6, 50.6, -6.0);
    // Right rounded foot outer curve
    target.bezierCurveTo(54.0, -6.2, 56.6, -4.4, 56.6, 0);
    target.bezierCurveTo(56.6, 4.4, 54.0, 6.2, 50.6, 6.0);
    // Bottom contour back across right arm -> bottom boss arc -> left arm -> left foot
    target.bezierCurveTo(44.0, 5.6, 34.0, 4.5, 24.0, 4.7);
    target.bezierCurveTo(17.0, 4.8, 12.6, 5.4, bossJoinX, bossJoinY);
    // Bottom arc of central jewel boss
    target.arc(0, 0, bossR, bossAng, Math.PI - bossAng, false);
    // Left arm bottom contour
    target.bezierCurveTo(-12.6, 5.4, -17.0, 4.8, -24.0, 4.7);
    target.bezierCurveTo(-34.0, 4.5, -44.0, 5.6, -50.6, 6.0);
    target.bezierCurveTo(-54.0, 6.2, -56.6, 4.4, -56.6, 0);
    target.closePath();

    // Openworked slender lancet cutouts inside left and right bridge arms
    for (var dir = -1; dir <= 1; dir += 2) {
      var xInner = dir * 15.2;
      var xMid = dir * 28.5;
      var xOuter = dir * 42.8;
      var halfH = 1.65;
      target.moveTo(xInner, 0);
      target.quadraticCurveTo(xMid, -halfH * 1.45, xOuter, 0);
      target.quadraticCurveTo(xMid, halfH * 1.45, xInner, 0);
      target.closePath();
    }
  }

  /**
   * Build or retrieve cached tourbillon Path2D sub-assemblies.
   */
  function getTourbillonPaths(st) {
    var key =
      st.apertureRadius +
      '|' +
      st.cageRadius +
      '|' +
      st.escapeWheelRadius +
      '|' +
      st.escapeTeeth;
    var cached = tourbillonPathCache[key];
    if (cached) {
      return cached;
    }

    var palletGeom = buildPalletForkGeometry(st.palletPivotOffset, st.escapeOffset);

    var fixedRingPath = null;
    var escapeWheelPath = null;
    var upperCagePath = null;
    var bridgePath = null;

    if (hasPath2D()) {
      fixedRingPath = new Path2D();
      traceFixedFourthWheelRing(fixedRingPath, 50.6, 49.0, 47.0, 60);

      escapeWheelPath = new Path2D();
      traceEscapeWheel(escapeWheelPath, st.escapeWheelRadius, st.escapeTeeth);

      upperCagePath = new Path2D();
      traceUpperTourbillonCage(upperCagePath, st.cageRadius);

      bridgePath = new Path2D();
      traceHorizontalTourbillonBridge(bridgePath);
    }

    cached = {
      palletGeom: palletGeom,
      fixedRingPath: fixedRingPath,
      escapeWheelPath: escapeWheelPath,
      upperCagePath: upperCagePath,
      bridgePath: bridgePath
    };
    tourbillonPathCache[key] = cached;
    return cached;
  }

  // =========================================================================
  // 2A. Tourbillon Sub-Renderers
  // =========================================================================

  /**
   * Draw the recessed 6 o'clock aperture cavity, fixed golden 4th wheel ring,
   * and multi-step beveled metallic outer bezel.
   */
  function drawTourbillonAperture(ctx, st, paths, theme) {
    var t = theme.tourbillon;
    var gold = theme.gears.finishes.gold;
    var apR = st.apertureRadius; // 54
    var wellR = apR - 3.6; // 50.4

    // 1. Subtle recessed halo shadow outside the aperture bezel onto surrounding skeleton bridges
    ctx.beginPath();
    ctx.arc(0.9, 1.5, apR + 2.4, 0, TWO_PI);
    ctx.fillStyle = theme.isLightDial ? 'rgba(30, 20, 8, 0.34)' : 'rgba(1, 4, 12, 0.62)';
    ctx.fill();

    // 2. Deep dark recessed well (`apertureBg`)
    var wellGrad = ctx.createRadialGradient(-wellR * 0.18, -wellR * 0.18, 4, 0, 0, wellR);
    wellGrad.addColorStop(0.0, theme.isLightDial ? '#281e14' : '#0b1428');
    wellGrad.addColorStop(0.62, t.apertureBg);
    wellGrad.addColorStop(1.0, '#010308');

    ctx.beginPath();
    ctx.arc(0, 0, wellR + 0.6, 0, TWO_PI);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // Subtle machined circular floor texture (concentric turning & lower jewel base)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, wellR, 0, TWO_PI);
    ctx.clip();

    ctx.strokeStyle = theme.isLightDial
      ? 'rgba(230, 195, 130, 0.07)'
      : 'rgba(140, 175, 230, 0.065)';
    ctx.lineWidth = 0.6;
    for (var fr = 12; fr <= 44; fr += 5.5) {
      ctx.beginPath();
      ctx.arc(0, 0, fr, 0, TWO_PI);
      ctx.stroke();
    }

    // Subtle lower tourbillon base chaton hint on the deep cavity floor
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, TWO_PI);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 175, 115, 0.16)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Cast top-left interior depth shadow from the aperture wall onto the well floor
    var wallShadow = ctx.createRadialGradient(4.2, 4.8, wellR - 11, 0, 0, wellR + 1);
    wallShadow.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    wallShadow.addColorStop(0.72, 'rgba(0, 0, 0, 0.25)');
    wallShadow.addColorStop(1.0, 'rgba(0, 0, 0, 0.78)');
    ctx.fillStyle = wallShadow;
    ctx.fillRect(-wellR, -wellR, wellR * 2, wellR * 2);

    // 3. Fixed golden 4th-wheel internal micro-toothed ring (r ~ 47..50.6)
    var ringGrad = ctx.createLinearGradient(
      LIGHT_COS * 50,
      LIGHT_SIN * 50,
      -LIGHT_COS * 50,
      -LIGHT_SIN * 50
    );
    ringGrad.addColorStop(0.0, gold.light);
    ringGrad.addColorStop(0.42, gold.mid);
    ringGrad.addColorStop(0.78, gold.dark);
    ringGrad.addColorStop(1.0, gold.light);

    ctx.fillStyle = ringGrad;
    if (paths.fixedRingPath) {
      ctx.fill(paths.fixedRingPath, 'evenodd');
      ctx.strokeStyle = gold.stroke;
      ctx.lineWidth = 0.45;
      ctx.stroke(paths.fixedRingPath);
    } else {
      ctx.beginPath();
      traceFixedFourthWheelRing(ctx, 50.6, 49.0, 47.0, 60);
      ctx.fill('evenodd');
      ctx.strokeStyle = gold.stroke;
      ctx.lineWidth = 0.45;
      ctx.stroke();
    }

    ctx.restore();

    // 4. Multi-step beveled outer metallic aperture bezel (`apertureRimLight` -> `apertureRimDark`)
    var outerRimR = apR + 1.8; // 55.8
    var midRimR = apR - 1.2;   // 52.8
    var innerRimR = apR - 3.8; // 50.2

    // Step A: Outer convex chamfer
    var outerBevelGrad = ctx.createLinearGradient(
      LIGHT_COS * outerRimR,
      LIGHT_SIN * outerRimR,
      -LIGHT_COS * outerRimR,
      -LIGHT_SIN * outerRimR
    );
    outerBevelGrad.addColorStop(0.0, t.apertureRimLight);
    outerBevelGrad.addColorStop(0.35, t.bridgeMid);
    outerBevelGrad.addColorStop(0.75, t.apertureRimDark);
    outerBevelGrad.addColorStop(1.0, t.apertureRimLight);

    ctx.beginPath();
    ctx.arc(0, 0, outerRimR, 0, TWO_PI);
    ctx.arc(0, 0, midRimR, 0, TWO_PI, true);
    ctx.fillStyle = outerBevelGrad;
    ctx.fill('evenodd');

    // Step B: Inner concave bevel lip (inverted lighting creates unmistakable recessed depth)
    var innerBevelGrad = ctx.createLinearGradient(
      -LIGHT_COS * midRimR,
      -LIGHT_SIN * midRimR,
      LIGHT_COS * midRimR,
      LIGHT_SIN * midRimR
    );
    innerBevelGrad.addColorStop(0.0, t.apertureRimLight);
    innerBevelGrad.addColorStop(0.45, t.bridgeMid);
    innerBevelGrad.addColorStop(0.85, t.apertureRimDark);
    innerBevelGrad.addColorStop(1.0, '#18100a');

    ctx.beginPath();
    ctx.arc(0, 0, midRimR + 0.15, 0, TWO_PI);
    ctx.arc(0, 0, innerRimR, 0, TWO_PI, true);
    ctx.fillStyle = innerBevelGrad;
    ctx.fill('evenodd');

    // Fine 12-division seconds track micro-ticks along bezel face
    ctx.save();
    ctx.strokeStyle = theme.isLightDial ? 'rgba(42, 28, 12, 0.55)' : 'rgba(255, 245, 232, 0.45)';
    for (var tk = 0; tk < 12; tk++) {
      // Skip 3 and 9 where bridge feet rest
      if (tk === 3 || tk === 9) continue;
      var ta = -HALF_PI + (tk * TWO_PI) / 12;
      var isMajor = tk % 3 === 0;
      var r0 = isMajor ? 51.0 : 51.6;
      var r1 = isMajor ? 54.4 : 53.6;
      ctx.lineWidth = isMajor ? 1.05 : 0.65;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ta) * r0, Math.sin(ta) * r0);
      ctx.lineTo(Math.cos(ta) * r1, Math.sin(ta) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp outer specular catchlight arc (top-left) & lower-right inner lip catchlight
    ctx.beginPath();
    ctx.arc(0, 0, midRimR, -Math.PI * 1.02, -Math.PI * 0.42);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerRimR + 0.3, Math.PI * 0.04, Math.PI * 0.52);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Crisp hairline borders framing bezel
    ctx.beginPath();
    ctx.arc(0, 0, outerRimR, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Subtle daytime lume micro-pip inlays at 12 / 6 (3 / 9 drawn atop bridge tips)
    var lumeFill = theme.markers ? theme.markers.lumeDayFill : '#eef7fc';
    for (var cp = 0; cp < 2; cp++) {
      var cAngle = cp === 0 ? -HALF_PI : HALF_PI;
      var px = Math.cos(cAngle) * LUME_PIP_RADIUS;
      var py = Math.sin(cAngle) * LUME_PIP_RADIUS;
      ctx.beginPath();
      ctx.arc(px, py, 1.35, 0, TWO_PI);
      ctx.fillStyle = t.apertureRimDark;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 0.9, 0, TWO_PI);
      ctx.fillStyle = lumeFill;
      ctx.fill();
    }
  }

  /**
   * Draw the orbiting 15-tooth Swiss club-tooth escape wheel inside the rotating cage.
   */
  function drawEscapeWheel(ctx, st, paths, theme) {
    var t = theme.tourbillon;
    var ex = st.escapeOffset.x;
    var ey = st.escapeOffset.y;
    var er = st.escapeWheelRadius;
    var totalRot = st.cageAngle + st.escapeAngle;

    // World-space drop shadow offset converted to cage-local
    var shAngle = -st.cageAngle;
    var shX = 1.1 * Math.cos(shAngle) - 1.7 * Math.sin(shAngle);
    var shY = 1.1 * Math.sin(shAngle) + 1.7 * Math.cos(shAngle);

    ctx.save();
    ctx.translate(ex + shX, ey + shY);
    ctx.rotate(st.escapeAngle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    if (paths.escapeWheelPath) {
      ctx.fill(paths.escapeWheelPath, 'evenodd');
    } else {
      ctx.beginPath();
      traceEscapeWheel(ctx, er, st.escapeTeeth);
      ctx.fill('evenodd');
    }
    ctx.restore();

    // Metallic 15-tooth club-tooth wheel body
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(st.escapeAngle);

    var escGrad = createWorldLitGradient(ctx, er, totalRot);
    escGrad.addColorStop(0.0, '#ffe6cc');
    escGrad.addColorStop(0.38, t.escapeWheel);
    escGrad.addColorStop(0.82, '#7d4b28');
    escGrad.addColorStop(1.0, t.escapeWheel);

    ctx.fillStyle = escGrad;
    if (paths.escapeWheelPath) {
      ctx.fill(paths.escapeWheelPath, 'evenodd');
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = 'rgba(42, 20, 8, 0.72)';
      ctx.stroke(paths.escapeWheelPath);
    } else {
      ctx.beginPath();
      traceEscapeWheel(ctx, er, st.escapeTeeth);
      ctx.fill('evenodd');
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = 'rgba(42, 20, 8, 0.72)';
      ctx.stroke();
    }

    ctx.restore();

    // Central escape pinion ruby jewel (world-lit)
    drawRubyJewelAssembly(ctx, ex, ey, 1.7, theme, {
      chatonScale: 1.4,
      worldRotation: st.cageAngle
    });
  }

  /**
   * Draw the orbiting Swiss lever pallet fork with twin crimson ruby pallet stones.
   */
  function drawPalletFork(ctx, st, paths, theme) {
    var t = theme.tourbillon;
    var pg = paths.palletGeom;
    var px = st.palletPivotOffset.x;
    var py = st.palletPivotOffset.y;
    var totalRot = st.cageAngle + st.palletAngle;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(st.palletAngle);

    // Subtle world-space cast shadow converted to pallet-local frame
    var shAng = -totalRot;
    var shX = 0.7 * Math.cos(shAng) - 1.1 * Math.sin(shAng);
    var shY = 0.7 * Math.sin(shAng) + 1.1 * Math.cos(shAng);
    ctx.save();
    ctx.translate(shX, shY);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(pg.entryTipX, pg.entryTipY);
    ctx.quadraticCurveTo(Math.cos(pg.entryAng + 0.35) * 4.5, Math.sin(pg.entryAng + 0.35) * 4.5, 0, 0);
    ctx.quadraticCurveTo(Math.cos(pg.exitAng - 0.35) * 4.0, Math.sin(pg.exitAng - 0.35) * 4.0, pg.exitTipX, pg.exitTipY);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(pg.leverAng) * pg.leverLen, Math.sin(pg.leverAng) * pg.leverLen);
    ctx.stroke();
    ctx.restore();

    // World-lit polished steel lever gradient
    var forkGrad = createWorldLitGradient(ctx, 13, totalRot);
    forkGrad.addColorStop(0.0, '#ffffff');
    forkGrad.addColorStop(0.45, t.palletFork);
    forkGrad.addColorStop(1.0, '#5a6575');

    // Sculpted anchor arms (entry & exit horns)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = forkGrad;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(pg.entryTipX, pg.entryTipY);
    ctx.quadraticCurveTo(Math.cos(pg.entryAng + 0.35) * 4.5, Math.sin(pg.entryAng + 0.35) * 4.5, 0, 0);
    ctx.quadraticCurveTo(Math.cos(pg.exitAng - 0.35) * 4.0, Math.sin(pg.exitAng - 0.35) * 4.0, pg.exitTipX, pg.exitTipY);
    ctx.stroke();

    // Slender lever shaft reaching toward balance roller jewel with crisp U-fork notch
    var lCos = Math.cos(pg.leverAng);
    var lSin = Math.sin(pg.leverAng);
    var perpX = -lSin;
    var perpY = lCos;
    var forkBaseR = pg.leverLen - 2.3;
    var forkTipR = pg.leverLen + 0.5;

    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(lCos * forkBaseR, lSin * forkBaseR);
    ctx.stroke();

    // Twin impulse fork horns at the tip of the lever
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(lCos * forkBaseR - perpX * 1.4, lSin * forkBaseR - perpY * 1.4);
    ctx.lineTo(lCos * forkTipR - perpX * 1.9, lSin * forkTipR - perpY * 1.9);
    ctx.moveTo(lCos * forkBaseR + perpX * 1.4, lSin * forkBaseR + perpY * 1.4);
    ctx.lineTo(lCos * forkTipR + perpX * 1.9, lSin * forkTipR + perpY * 1.9);
    ctx.moveTo(lCos * forkBaseR - perpX * 1.4, lSin * forkBaseR - perpY * 1.4);
    ctx.lineTo(lCos * forkBaseR + perpX * 1.4, lSin * forkBaseR + perpY * 1.4);
    ctx.stroke();

    // Tiny guard dart pin in center of fork notch
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(lCos * forkBaseR, lSin * forkBaseR);
    ctx.lineTo(lCos * (forkTipR - 0.4), lSin * (forkTipR - 0.4));
    ctx.stroke();

    // Two crimson ruby impulse pallet stones mounted at the anchor horn tips
    drawPalletRubyStone(ctx, pg.entryTipX, pg.entryTipY, pg.entryAng + 0.42, theme);
    drawPalletRubyStone(ctx, pg.exitTipX, pg.exitTipY, pg.exitAng - 0.42, theme);

    // Central steel pallet pivot boss & tiny jewel pin
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, TWO_PI);
    ctx.fillStyle = forkGrad;
    ctx.fill();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = 'rgba(20, 26, 36, 0.72)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 0.95, 0, TWO_PI);
    ctx.fillStyle = theme.gears.rubyGlow;
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw an individual rectangular synthetic ruby pallet stone at a pallet anchor horn.
   */
  function drawPalletRubyStone(ctx, x, y, angle, theme) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Stone body
    ctx.fillStyle = theme.gears.rubyBase;
    ctx.fillRect(-1.0, -1.65, 2.0, 3.3);

    // Luminous internal glow core
    ctx.fillStyle = theme.gears.rubyGlow;
    ctx.fillRect(-0.55, -1.25, 1.1, 2.5);

    // Beveled impulse plane highlight
    ctx.fillStyle = theme.gears.rubyHighlight;
    ctx.fillRect(-0.85, -1.5, 0.6, 0.8);

    ctx.strokeStyle = 'rgba(40, 4, 14, 0.8)';
    ctx.lineWidth = 0.35;
    ctx.strokeRect(-1.0, -1.65, 2.0, 3.3);

    ctx.restore();
  }

  /**
   * Draw the oscillating free-sprung balance wheel (r = 34) with gleaming metallic rim,
   * 3 slender sculpted cross-spokes, and 8 golden poising / inertia timing weights.
   */
  function drawBalanceWheel(ctx, st, theme) {
    var t = theme.tourbillon;
    var balR = st.balanceRadius; // 34
    var rimInnerR = balR - 3.6;  // 30.4
    var hubR = 6.2;
    var totalRot = st.cageAngle + st.balanceAngle;

    // World-space drop shadow offset transformed into cage-local coordinates
    var shAngle = -st.cageAngle;
    var shX = 1.6 * Math.cos(shAngle) - 2.4 * Math.sin(shAngle);
    var shY = 1.6 * Math.sin(shAngle) + 2.4 * Math.cos(shAngle);

    // 1. Cast shadow of balance rim & 3 spokes onto lower escapement
    ctx.save();
    ctx.translate(shX, shY);
    ctx.rotate(st.balanceAngle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, balR, 0, TWO_PI);
    ctx.arc(0, 0, rimInnerR, 0, TWO_PI, true);
    ctx.fill('evenodd');

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (var ks = 0; ks < 3; ks++) {
      var ksa = ks * THIRD_PI;
      ctx.moveTo(Math.cos(ksa) * hubR, Math.sin(ksa) * hubR);
      ctx.lineTo(Math.cos(ksa) * rimInnerR, Math.sin(ksa) * rimInnerR);
    }
    ctx.stroke();
    ctx.restore();

    // 2. Oscillating balance wheel assembly
    ctx.save();
    ctx.rotate(st.balanceAngle);

    // World-lit metallic rim gradient
    var rimGrad = createWorldLitGradient(ctx, balR, totalRot);
    rimGrad.addColorStop(0.0, t.balanceRimLight);
    rimGrad.addColorStop(0.32, '#e2ba64');
    rimGrad.addColorStop(0.72, t.balanceRimDark);
    rimGrad.addColorStop(1.0, t.balanceRimLight);

    // 3 slender sculpted cross-spokes (tapered horological arms)
    for (var s = 0; s < 3; s++) {
      var sa = s * THIRD_PI;
      ctx.save();
      ctx.rotate(sa);

      ctx.beginPath();
      ctx.moveTo(hubR - 0.5, -1.65);
      ctx.lineTo(rimInnerR + 0.6, -1.05);
      ctx.lineTo(rimInnerR + 0.6, 1.05);
      ctx.lineTo(hubR - 0.5, 1.65);
      ctx.closePath();
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = 'rgba(56, 36, 8, 0.68)';
      ctx.stroke();

      // Crisp specular centerline ridge on spoke
      ctx.beginPath();
      ctx.moveTo(hubR + 0.8, 0);
      ctx.lineTo(rimInnerR - 0.6, 0);
      ctx.strokeStyle = 'rgba(255, 252, 232, 0.52)';
      ctx.lineWidth = 0.55;
      ctx.stroke();

      ctx.restore();
    }

    // Gleaming circular metallic balance rim
    ctx.beginPath();
    ctx.arc(0, 0, balR, 0, TWO_PI);
    ctx.arc(0, 0, rimInnerR, 0, TWO_PI, true);
    ctx.fillStyle = rimGrad;
    ctx.fill('evenodd');

    // Outer & inner rim bevel definitions for cylindrical 3D depth
    var rimHiGrad = createWorldLitGradient(ctx, balR, totalRot);
    rimHiGrad.addColorStop(0.0, 'rgba(255, 255, 245, 0.82)');
    rimHiGrad.addColorStop(0.42, 'rgba(255, 245, 210, 0.15)');
    rimHiGrad.addColorStop(1.0, 'rgba(42, 26, 6, 0.65)');

    ctx.beginPath();
    ctx.arc(0, 0, balR - 0.35, 0, TWO_PI);
    ctx.strokeStyle = rimHiGrad;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, rimInnerR + 0.35, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(48, 30, 8, 0.65)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Satin brushed midline shimmer along balance rim
    ctx.beginPath();
    ctx.arc(0, 0, (balR + rimInnerR) * 0.5, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(255, 252, 235, 0.24)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // 3. Eight gleaming golden poising / inertia timing weights evenly spaced around rim (every 45 deg)
    var weightCount = 8;
    var weightStep = TWO_PI / weightCount;
    for (var w = 0; w < weightCount; w++) {
      var wa = w * weightStep + Math.PI * 0.125; // offset 22.5 deg so weights frame spokes cleanly
      ctx.save();
      ctx.rotate(wa);

      // Recessed Gyromax-style balance inertia mass seat on rim face
      ctx.beginPath();
      ctx.arc(balR - 1.8, 0, 1.35, 0, TWO_PI);
      ctx.fillStyle = 'rgba(45, 28, 6, 0.75)';
      ctx.fill();

      // Protruding golden timing weight / Breguet poising screw
      ctx.beginPath();
      ctx.roundRect
        ? ctx.roundRect(balR - 2.3, -1.25, 4.4, 2.5, 0.9)
        : ctx.rect(balR - 2.3, -1.25, 4.4, 2.5);
      ctx.fillStyle = t.balanceWeight;
      ctx.fill();
      ctx.lineWidth = 0.45;
      ctx.strokeStyle = 'rgba(82, 54, 14, 0.85)';
      ctx.stroke();

      // Tiny inner poise slot & bright specular crown glint
      ctx.beginPath();
      ctx.moveTo(balR - 1.4, 0);
      ctx.lineTo(balR + 1.4, 0);
      ctx.strokeStyle = 'rgba(90, 58, 12, 0.55)';
      ctx.lineWidth = 0.45;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(balR + 0.9, -0.45, 0.55, 0, TWO_PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.restore();
    }

    // Central balance roller table hub
    ctx.beginPath();
    ctx.arc(0, 0, hubR, 0, TWO_PI);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = 'rgba(54, 34, 8, 0.7)';
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw the breathing blued-steel hairspring, inner split brass collet,
   * and fixed outer hairspring stud block (porte-piton).
   */
  function drawBreathingHairspring(ctx, tourbillonEngine, st, theme) {
    var t = theme.tourbillon;
    var points = tourbillonEngine.computeHairspringPoints(4.5, 180);
    if (!points || points.length < 2) {
      return;
    }

    var stud = tourbillonEngine.getHairspringStudPoint();

    // Helper to trace the hairspring polyline cleanly
    function traceHairspring(dx, dy) {
      ctx.beginPath();
      ctx.moveTo(points[0].x + dx, points[0].y + dy);
      for (var i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x + dx, points[i].y + dy);
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Subtle recessed shadow beneath coils
    var shAngle = -st.cageAngle;
    var shX = 0.55 * Math.cos(shAngle) - 0.85 * Math.sin(shAngle);
    var shY = 0.55 * Math.sin(shAngle) + 0.85 * Math.cos(shAngle);
    traceHairspring(shX, shY);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 1.55;
    ctx.stroke();

    // 2. Delicate luminous blued-steel aura (`hairspringGlow`)
    traceHairspring(0, 0);
    ctx.strokeStyle = t.hairspringGlow;
    ctx.lineWidth = 2.05;
    ctx.stroke();

    // 3. Razor-sharp thermally blued steel spiral (`hairspringColor`)
    traceHairspring(0, 0);
    ctx.strokeStyle = t.hairspringColor;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 4. Fine specular edge glint along coils
    traceHairspring(-0.18, -0.18);
    ctx.strokeStyle = 'rgba(215, 240, 255, 0.58)';
    ctx.lineWidth = 0.4;
    ctx.stroke();

    // 5. Inner brass/gold split hairspring collet (rotates with inner hairspring end)
    var colletR = st.hairspringInnerRadius || 5.5;
    var innerTwist = st.balanceAngle * 0.55;
    ctx.save();
    ctx.rotate(innerTwist);
    ctx.beginPath();
    ctx.arc(0, 0, colletR, 0.14, TWO_PI - 0.14);
    ctx.strokeStyle = theme.gears.finishes.gold.light;
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();

    // 6. Pinned outer hairspring stud block (porte-piton) at stud point
    if (stud) {
      ctx.save();
      ctx.translate(stud.x, stud.y);
      ctx.rotate(stud.angle);

      // Stud block carrier extending outward slightly toward cage ring
      ctx.fillStyle = theme.gears.finishes.gold.mid;
      ctx.strokeStyle = theme.gears.finishes.gold.stroke;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.rect(-1.8, -1.7, 5.2, 3.4);
      ctx.fill();
      ctx.stroke();

      // Top highlight on stud block
      ctx.fillStyle = theme.gears.finishes.gold.light;
      ctx.fillRect(-1.4, -1.3, 4.2, 1.0);

      // Miniature pinning stud screw
      ctx.beginPath();
      ctx.arc(0.4, 0, 1.05, 0, TWO_PI);
      ctx.fillStyle = theme.gears.screwLight;
      ctx.fill();
      ctx.strokeStyle = theme.gears.screwSlot;
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.moveTo(0.4, -0.8);
      ctx.lineTo(0.4, 0.8);
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draw the sculpted openworked 3-arm Lyre/Triskelion Upper Tourbillon Carriage,
   * 3 miniature blued pillar screws, and the Arm #0 seconds indicator pointer.
   */
  function drawUpperTourbillonCarriage(ctx, st, paths, theme) {
    var t = theme.tourbillon;
    var cageR = st.cageRadius; // 45

    // World-space drop shadow offset converted to cage-local
    var shAngle = -st.cageAngle;
    var shX = 1.4 * Math.cos(shAngle) - 2.3 * Math.sin(shAngle);
    var shY = 1.4 * Math.sin(shAngle) + 2.3 * Math.cos(shAngle);

    // 1. Cast shadow of 3-arm upper cage onto the balance wheel below
    ctx.save();
    ctx.translate(shX, shY);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    if (paths.upperCagePath) {
      ctx.fill(paths.upperCagePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceUpperTourbillonCage(ctx, cageR);
      ctx.fill('evenodd');
    }
    ctx.restore();

    // 2. Refined rhodium/steel 3-arm architectural cage (`cageLight` -> `cageMid` -> `cageDark`)
    var cageGrad = createWorldLitGradient(ctx, cageR + 2, st.cageAngle);
    cageGrad.addColorStop(0.0, t.cageLight);
    cageGrad.addColorStop(0.4, t.cageMid);
    cageGrad.addColorStop(0.78, t.cageDark);
    cageGrad.addColorStop(1.0, t.cageLight);

    ctx.fillStyle = cageGrad;
    if (paths.upperCagePath) {
      ctx.fill(paths.upperCagePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceUpperTourbillonCage(ctx, cageR);
      ctx.fill('evenodd');
    }

    // 3. Mirror-polished anglage bevel outline around outer ring, arms & bore
    var bevelGrad = createWorldLitGradient(ctx, cageR + 2, st.cageAngle);
    bevelGrad.addColorStop(0.0, '#ffffff');
    bevelGrad.addColorStop(0.45, t.cageLight);
    bevelGrad.addColorStop(0.85, t.cageDark);
    bevelGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.55)');

    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.82;
    ctx.strokeStyle = bevelGrad;
    if (paths.upperCagePath) {
      ctx.stroke(paths.upperCagePath);
    } else {
      ctx.beginPath();
      traceUpperTourbillonCage(ctx, cageR);
      ctx.stroke();
    }

    // 4. Arm #0 Sharp Tourbillon Seconds Pointer Highlight & Reference Lume Dot
    ctx.save();
    // Blued/gilded faceted pointer tip accent along -Y (Arm #0 = 12 o'clock at cageAngle 0)
    ctx.beginPath();
    ctx.moveTo(0, -POINTER_TIP_RADIUS);
    ctx.lineTo(-1.85, -44.6);
    ctx.lineTo(0, -45.6);
    ctx.closePath();
    ctx.fillStyle = theme.hands ? theme.hands.secondHighlight : '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -POINTER_TIP_RADIUS);
    ctx.lineTo(1.85, -44.6);
    ctx.lineTo(0, -45.6);
    ctx.closePath();
    ctx.fillStyle = theme.hands ? theme.hands.secondTip : t.hairspringColor;
    ctx.fill();

    // Subtle Super-LumiNova reference dot on Arm #0 seconds pointer (matches drawTourbillonLume)
    ctx.beginPath();
    ctx.arc(0, -POINTER_DOT_RADIUS, 1.55, 0, TWO_PI);
    ctx.fillStyle = t.cageDark;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, -POINTER_DOT_RADIUS, 1.15, 0, TWO_PI);
    ctx.fillStyle = theme.markers ? theme.markers.lumeDayFill : '#eef7fc';
    ctx.fill();
    ctx.restore();

    // 5. Three miniature blued screws at the 3 carriage pillars (-90, +30, +150 deg)
    var pillarR = cageR - 2.5; // 42.5
    for (var p = 0; p < 3; p++) {
      var pa = -HALF_PI + p * THIRD_PI;
      drawMicroScrew(
        ctx,
        Math.cos(pa) * pillarR,
        Math.sin(pa) * pillarR,
        1.85,
        pa + 0.5,
        theme,
        st.cageAngle
      );
    }
  }

  /**
   * Draw the signature slender horizontal openworked arched tourbillon bridge
   * spanning (-56, 0) to (+56, 0), central ruby capstone jewel, and twin foot mounting screws.
   */
  function drawHorizontalTourbillonBridge(ctx, paths, theme) {
    var t = theme.tourbillon;

    // 1. Elevated drop shadow cast onto the spinning tourbillon cage & cavity floor below
    ctx.save();
    ctx.translate(1.8, 3.8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    if (paths.bridgePath) {
      ctx.fill(paths.bridgePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceHorizontalTourbillonBridge(ctx);
      ctx.fill('evenodd');
    }
    ctx.restore();

    // Soft secondary penumbra shadow for authentic height separation
    ctx.save();
    ctx.translate(2.6, 5.2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    if (paths.bridgePath) {
      ctx.fill(paths.bridgePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceHorizontalTourbillonBridge(ctx);
      ctx.fill('evenodd');
    }
    ctx.restore();

    // 2. Sculpted rounded ("berce") horizontal metallic bridge body
    // Cylindrical vertical + studio top-left reflection creates a hand-rounded mirror bridge
    var bridgeGrad = ctx.createLinearGradient(-18, -10.5, 18, 10.5);
    bridgeGrad.addColorStop(0.0, t.bridgeLight);
    bridgeGrad.addColorStop(0.26, t.bridgeBevel);
    bridgeGrad.addColorStop(0.52, t.bridgeMid);
    bridgeGrad.addColorStop(0.84, t.bridgeDark);
    bridgeGrad.addColorStop(1.0, t.bridgeMid);

    ctx.fillStyle = bridgeGrad;
    if (paths.bridgePath) {
      ctx.fill(paths.bridgePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceHorizontalTourbillonBridge(ctx);
      ctx.fill('evenodd');
    }

    // Subtle specular metallic sheen across the length of the bridge (left-to-right polish)
    ctx.save();
    if (paths.bridgePath) {
      ctx.clip(paths.bridgePath, 'evenodd');
    } else {
      ctx.beginPath();
      traceHorizontalTourbillonBridge(ctx);
      ctx.clip('evenodd');
    }
    var horizSheen = ctx.createLinearGradient(-56, -6, 56, 6);
    horizSheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.22)');
    horizSheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
    horizSheen.addColorStop(0.50, 'rgba(255, 255, 255, 0.26)');
    horizSheen.addColorStop(0.76, 'rgba(0, 0, 0, 0.14)');
    horizSheen.addColorStop(1.0, 'rgba(255, 255, 255, 0.10)');
    ctx.fillStyle = horizSheen;
    ctx.fillRect(-58, -13, 116, 26);
    ctx.restore();

    // 3. Mirror-polished anglage bevel chamfers (`bridgeBevel`)
    var bevelStrokeGrad = ctx.createLinearGradient(-48, -12, 48, 12);
    bevelStrokeGrad.addColorStop(0.0, t.bridgeBevel);
    bevelStrokeGrad.addColorStop(0.45, t.bridgeLight);
    bevelStrokeGrad.addColorStop(0.78, t.bridgeDark);
    bevelStrokeGrad.addColorStop(1.0, t.bridgeBevel);

    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = bevelStrokeGrad;
    if (paths.bridgePath) {
      ctx.stroke(paths.bridgePath);
    } else {
      ctx.beginPath();
      traceHorizontalTourbillonBridge(ctx);
      ctx.stroke();
    }

    // Razor-sharp inner top-left specular catchlight along the bridge crest
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-48, -4.4);
    ctx.quadraticCurveTo(-28, -3.5, -11.5, -4.4);
    ctx.moveTo(11.5, -4.4);
    ctx.quadraticCurveTo(28, -3.5, 48, -4.4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.lineWidth = 0.65;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // 4. Central raised stepped jewel boss, golden chaton & glowing crimson ruby capstone
    ctx.beginPath();
    ctx.arc(0, 0, 8.6, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    drawRubyJewelAssembly(ctx, 0, 0, 4.75, theme, {
      jewelColor: t.jewelColor,
      chatonScale: 1.44,
      withChatonScrews: true,
      chatonScrewCount: 2,
      chatonScrewOffset: -Math.PI * 0.25,
      withShockSpring: true
    });

    // 5. Two blued/steel mounting screws on the left & right bridge feet
    drawMicroScrew(ctx, -51.6, 0, 2.35, -0.45, theme, 0);
    drawMicroScrew(ctx, 51.6, 0, 2.35, 0.45, theme, 0);

    // Subtle 3 & 9 o'clock cardinal lume micro-pip inlays nestled at outer bridge tips (r = 55.6)
    var lumeFill = theme.markers ? theme.markers.lumeDayFill : '#eef7fc';
    for (var side = -1; side <= 1; side += 2) {
      var pipX = side * LUME_PIP_RADIUS;
      ctx.beginPath();
      ctx.arc(pipX, 0, 1.3, 0, TWO_PI);
      ctx.fillStyle = t.bridgeDark;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pipX, 0, 0.85, 0, TWO_PI);
      ctx.fillStyle = lumeFill;
      ctx.fill();
    }
  }

  /**
   * Public Method 2:
   * Render the showpiece 6 o'clock Tourbillon assembly at (st.cx, st.cy) = (0, 102).
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {WatchApp.TourbillonEngine} tourbillonEngine
   * @param {object} theme
   * @param {number} [lumeIntensity=0]
   */
  function drawTourbillon(ctx, tourbillonEngine, theme, lumeIntensity) {
    if (!ctx || !tourbillonEngine || typeof tourbillonEngine.getState !== 'function' || !theme) {
      return;
    }

    var st = tourbillonEngine.getState();
    var paths = getTourbillonPaths(st);
    var lumeAmt = typeof lumeIntensity === 'number' && isFinite(lumeIntensity) ? clamp(lumeIntensity, 0, 1) : 0;

    ctx.save();
    ctx.translate(st.cx, st.cy);

    // (a) Aperture Bevel, Deep Recessed Cavity & Fixed Golden 4th-Wheel Internal Ring
    drawTourbillonAperture(ctx, st, paths, theme);

    // (b) Rotating Tourbillon Carriage (clipped cleanly inside aperture well)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, st.apertureRadius - 3.6, 0, TWO_PI);
    ctx.clip();

    ctx.rotate(st.cageAngle);

    // Subtle lower carriage plate & 3-arm shadow on cavity floor
    var lowerCageR = st.cageRadius - 2.0;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, lowerCageR - 2.5, 0, TWO_PI);
    ctx.stroke();

    var lowerGrad = createWorldLitGradient(ctx, lowerCageR, st.cageAngle);
    lowerGrad.addColorStop(0.0, theme.tourbillon.cageMid);
    lowerGrad.addColorStop(0.55, theme.tourbillon.cageDark);
    lowerGrad.addColorStop(1.0, '#1e2430');

    ctx.strokeStyle = lowerGrad;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, lowerCageR - 2.5, 0, TWO_PI);
    for (var la = 0; la < 3; la++) {
      var lAng = -HALF_PI + la * THIRD_PI;
      ctx.moveTo(Math.cos(lAng) * 8, Math.sin(lAng) * 8);
      ctx.lineTo(Math.cos(lAng) * (lowerCageR - 2.5), Math.sin(lAng) * (lowerCageR - 2.5));
    }
    ctx.stroke();
    ctx.restore();

    // Orbiting 15-tooth Swiss club-tooth escape wheel
    drawEscapeWheel(ctx, st, paths, theme);

    // Orbiting Swiss lever pallet fork with crimson ruby impulse stones
    drawPalletFork(ctx, st, paths, theme);

    // Oscillating free-sprung balance wheel with 8 golden inertia weights
    drawBalanceWheel(ctx, st, theme);

    // Breathing blued-steel hairspring, inner collet & outer stud block
    drawBreathingHairspring(ctx, tourbillonEngine, st, theme);

    // Sculpted openworked 3-arm upper tourbillon carriage + blued screws + seconds pointer
    drawUpperTourbillonCarriage(ctx, st, paths, theme);

    ctx.restore(); // exit rotating cage & aperture clip

    // (c) Signature Horizontal Openworked Arched Tourbillon Bridge + Central Ruby Capstone
    drawHorizontalTourbillonBridge(ctx, paths, theme);

    // Subtle pre-veil nocturnal micro-glint on pointer when transitioning toward lume mode
    if (lumeAmt > 0.05) {
      var pAng = st.cageAngle - HALF_PI;
      ctx.save();
      ctx.globalAlpha = 0.35 * lumeAmt;
      ctx.fillStyle = (theme.lume && theme.lume.glowColor) || '#52e5ff';
      ctx.beginPath();
      ctx.arc(
        Math.cos(pAng) * POINTER_DOT_RADIUS,
        Math.sin(pAng) * POINTER_DOT_RADIUS,
        2.2,
        0,
        TWO_PI
      );
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. Tourbillon Super-LumiNova Nocturnal Emission
  // =========================================================================

  /**
   * Public Method 3:
   * Softly illuminate the rotating tourbillon carriage seconds pointer reference dot
   * on Arm #0 and the 4 subtle 6 o'clock tourbillon perimeter micro-pips at 12/3/6/9
   * when `lumeIntensity > 0.01`.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {WatchApp.TourbillonEngine} tourbillonEngine
   * @param {object} theme
   * @param {number} lumeIntensity
   */
  function drawTourbillonLume(ctx, tourbillonEngine, theme, lumeIntensity) {
    if (
      !ctx ||
      !tourbillonEngine ||
      typeof tourbillonEngine.getState !== 'function' ||
      !theme ||
      typeof lumeIntensity !== 'number' ||
      !isFinite(lumeIntensity) ||
      lumeIntensity <= 0.01
    ) {
      return;
    }

    var intensity = clamp(lumeIntensity, 0, 1);
    var st = tourbillonEngine.getState();
    var lume = theme.lume || {};
    var glowColor = lume.glowColor || (theme.markers && theme.markers.lumeGlowColor) || '#52e5ff';
    var coreColor = lume.coreColor || (theme.markers && theme.markers.lumeCoreColor) || '#e3fcff';
    var glowRadius = typeof lume.glowRadius === 'number' ? lume.glowRadius : 18;

    // World-space coordinates of Arm #0 seconds pointer dot & tip
    var arm0Angle = st.cageAngle - HALF_PI;
    var cosA = Math.cos(arm0Angle);
    var sinA = Math.sin(arm0Angle);
    var dotX = st.cx + cosA * POINTER_DOT_RADIUS;
    var dotY = st.cy + sinA * POINTER_DOT_RADIUS;
    var tipX = st.cx + cosA * POINTER_TIP_RADIUS;
    var tipY = st.cy + sinA * POINTER_TIP_RADIUS;

    ctx.save();

    // Pass 1: Soft Photo-Luminescent Bloom Halo
    ctx.save();
    ctx.globalAlpha = 0.82 * intensity;
    ctx.fillStyle = glowColor;
    ctx.strokeStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowRadius * 0.85 * intensity;

    // Tourbillon carriage seconds pointer reference dot
    ctx.beginPath();
    ctx.arc(dotX, dotY, 2.0, 0, TWO_PI);
    ctx.fill();

    // Delicate luminous trace out to seconds needle tip
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dotX, dotY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Four subtle aperture perimeter micro-pips at 12 / 3 / 6 / 9
    for (var i = 0; i < 4; i++) {
      var pipAng = -HALF_PI + i * HALF_PI;
      var px = st.cx + Math.cos(pipAng) * LUME_PIP_RADIUS;
      var py = st.cy + Math.sin(pipAng) * LUME_PIP_RADIUS;
      ctx.beginPath();
      ctx.arc(px, py, 1.35, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Pass 2: Intense Super-LumiNova Core Emission
    ctx.save();
    ctx.globalAlpha = 0.96 * intensity;
    ctx.fillStyle = coreColor;
    ctx.strokeStyle = coreColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 4.5 * intensity;

    ctx.beginPath();
    ctx.arc(dotX, dotY, 1.25, 0, TWO_PI);
    ctx.fill();

    ctx.lineWidth = 0.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dotX, dotY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    for (var j = 0; j < 4; j++) {
      var pipAngCore = -HALF_PI + j * HALF_PI;
      var pcx = st.cx + Math.cos(pipAngCore) * LUME_PIP_RADIUS;
      var pcy = st.cy + Math.sin(pipAngCore) * LUME_PIP_RADIUS;
      ctx.beginPath();
      ctx.arc(pcx, pcy, 0.85, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  // Export public MovementRender API onto window.WatchApp
  WatchApp.MovementRender = {
    drawGearTrain: drawGearTrain,
    drawTourbillon: drawTourbillon,
    drawTourbillonLume: drawTourbillonLume
  };
})(typeof window !== 'undefined' ? window : globalThis);
