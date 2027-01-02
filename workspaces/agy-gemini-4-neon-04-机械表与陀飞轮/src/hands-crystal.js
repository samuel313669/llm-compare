/**
 * Luxury Openworked Tourbillon Mechanical Watch Simulator
 * Faceted Metallic Dauphine Hands, 8Hz Sweeping Central Seconds Hand,
 * Super-LumiNova Night Emission & Domed Anti-Reflective Sapphire Crystal.
 *
 * Pure vanilla JS IIFE attaching `WatchApp.HandsCrystal` onto `window.WatchApp`.
 * Canonical dial coordinate system: origin (0, 0), crystal inner radius 210.
 * Angle convention: radians in [0, 2*PI), 0 = 12 o'clock (top / -Y), increasing clockwise.
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;
  var CRYSTAL_RADIUS = 210;

  // Canonical hand & crystal geometry specifications
  var SPECS = Object.freeze({
    crystalRadius: CRYSTAL_RADIUS,
    hour: Object.freeze({
      tipLength: 116,
      tailLength: 24,
      maxHalfWidth: 8.4,
      lumeStart: 26,
      lumeEnd: 86,
      lumeStartHalfW: 2.35,
      lumeEndHalfW: 0.92,
      shadowOffsetX: 3.2,
      shadowOffsetY: 5.2,
      shadowBlur: 4.2
    }),
    minute: Object.freeze({
      tipLength: 169,
      tailLength: 28,
      maxHalfWidth: 6.6,
      lumeStart: 32,
      lumeEnd: 132,
      lumeStartHalfW: 1.82,
      lumeEndHalfW: 0.68,
      shadowOffsetX: 4.6,
      shadowOffsetY: 7.2,
      shadowBlur: 5.4
    }),
    second: Object.freeze({
      tipLength: 189,
      tailLength: 46,
      baseHalfWidth: 1.0,
      tipShaftHalfWidth: 0.375,
      rearBaseHalfWidth: 1.15,
      rearEndHalfWidth: 0.75,
      spearStart: 166,
      spearShoulder: 174.5,
      spearHalfWidth: 2.75,
      spearLumeStart: 168.5,
      spearLumeEnd: 185.0,
      spearLumeHalfW: 1.48,
      counterweightCenterY: 34.0,
      counterweightOuterRx: 7.3,
      counterweightOuterRy: 9.6,
      counterweightInnerCenterY: 31.8,
      counterweightInnerRx: 4.5,
      counterweightInnerRy: 5.6,
      counterweightDotY: 40.6,
      counterweightDotR: 1.6,
      shadowOffsetX: 5.8,
      shadowOffsetY: 9.2,
      shadowBlur: 6.2
    }),
    cap: Object.freeze({
      outerRadius: 8.8,
      domeRadius: 6.0,
      pinRadius: 2.0
    })
  });

  // Memoized RGBA color cache keyed by raw CSS color string
  var colorCache = Object.create(null);

  // =========================================================================
  // Numeric & Color Utilities
  // =========================================================================

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function safeNumber(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  function resolveTheme(theme) {
    if (theme && theme.hands && theme.crystal && theme.lume) {
      return theme;
    }
    if (WatchApp.getTheme) {
      return WatchApp.getTheme('blue-gold');
    }
    return theme || {};
  }

  /**
   * Parse hex (#rgb, #rrggbb) or rgb()/rgba() string into { r, g, b, a }.
   */
  function parseColor(str) {
    if (typeof str !== 'string') {
      return { r: 220, g: 220, b: 220, a: 1 };
    }
    var cached = colorCache[str];
    if (cached) {
      return cached;
    }

    var s = str.trim();
    var r = 220;
    var g = 220;
    var b = 220;
    var a = 1;

    if (s.charAt(0) === '#') {
      var hex = s.slice(1);
      if (hex.length === 3) {
        r = parseInt(hex.charAt(0) + hex.charAt(0), 16);
        g = parseInt(hex.charAt(1) + hex.charAt(1), 16);
        b = parseInt(hex.charAt(2) + hex.charAt(2), 16);
      } else if (hex.length >= 6) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
      }
    } else if (s.indexOf('rgb') === 0) {
      var open = s.indexOf('(');
      var close = s.indexOf(')');
      if (open !== -1 && close > open) {
        var parts = s.slice(open + 1, close).split(',');
        if (parts.length >= 3) {
          r = clamp(parseFloat(parts[0]) || 0, 0, 255);
          g = clamp(parseFloat(parts[1]) || 0, 0, 255);
          b = clamp(parseFloat(parts[2]) || 0, 0, 255);
          if (parts.length >= 4) {
            a = clamp(parseFloat(parts[3]), 0, 1);
            if (!isFinite(a)) a = 1;
          }
        }
      }
    }

    var parsed = {
      r: isFinite(r) ? r : 220,
      g: isFinite(g) ? g : 220,
      b: isFinite(b) ? b : 220,
      a: isFinite(a) ? a : 1
    };
    colorCache[str] = parsed;
    return parsed;
  }

  function toRgba(c, alphaOverride) {
    var alpha = typeof alphaOverride === 'number' ? clamp(alphaOverride, 0, 1) : c.a;
    return (
      'rgba(' +
      Math.round(c.r) +
      ',' +
      Math.round(c.g) +
      ',' +
      Math.round(c.b) +
      ',' +
      alpha.toFixed(4) +
      ')'
    );
  }

  function mixParsed(c1, c2, t) {
    var u = clamp(t, 0, 1);
    return {
      r: c1.r + (c2.r - c1.r) * u,
      g: c1.g + (c2.g - c1.g) * u,
      b: c1.b + (c2.b - c1.b) * u,
      a: c1.a + (c2.a - c1.a) * u
    };
  }

  function mixHex(hexA, hexB, t, alphaOverride) {
    var m = mixParsed(parseColor(hexA), parseColor(hexB), t);
    return toRgba(m, alphaOverride);
  }

  function scaleAlpha(colorStr, factor) {
    var c = parseColor(colorStr);
    return toRgba(c, c.a * clamp(factor, 0, 2));
  }

  function liftSpecular(hexColor, amount) {
    var c = parseColor(hexColor);
    var u = clamp(amount, 0, 1);
    return toRgba(
      {
        r: c.r + (255 - c.r) * u,
        g: c.g + (255 - c.g) * u,
        b: c.b + (255 - c.b) * u,
        a: c.a
      },
      1
    );
  }

  function deepenColor(hexColor, factor) {
    var c = parseColor(hexColor);
    var f = clamp(factor, 0, 1);
    return toRgba(
      {
        r: c.r * f,
        g: c.g * f,
        b: c.b * f,
        a: c.a
      },
      1
    );
  }

  function tanhApprox(x) {
    if (typeof Math.tanh === 'function') {
      return Math.tanh(x);
    }
    var e2 = Math.exp(2 * x);
    return (e2 - 1) / (e2 + 1);
  }

  // =========================================================================
  // Shared Precision Geometry Path Tracers (Used by BOTH Day & Lume Passes)
  // =========================================================================

  /**
   * Trace full diamond-cut Dauphine blade silhouette in local hand space
   * (tip at (0, -tipLength), tail at (0, +tailLength)).
   */
  function traceDauphineSilhouette(ctx, spec) {
    ctx.beginPath();
    ctx.moveTo(0, spec.tailLength);
    ctx.lineTo(-spec.maxHalfWidth, 0);
    ctx.lineTo(0, -spec.tipLength);
    ctx.lineTo(spec.maxHalfWidth, 0);
    ctx.closePath();
  }

  /**
   * Trace either the left (side = -1) or right (side = +1) metallic facet of a Dauphine hand.
   */
  function traceDauphineFacet(ctx, spec, side) {
    ctx.beginPath();
    ctx.moveTo(0, spec.tailLength);
    ctx.lineTo(side * spec.maxHalfWidth, 0);
    ctx.lineTo(0, -spec.tipLength);
    ctx.closePath();
  }

  /**
   * Trace the sculpted tapered obelisk Super-LumiNova inlay bar recessed along
   * the central spine of a Dauphine hand. Shared identically by drawHands and drawLumeHands.
   */
  function traceDauphineLumePath(ctx, spec) {
    var y0 = -spec.lumeStart;
    var y1 = -spec.lumeEnd;
    var bevelIn = Math.min(2.6, (spec.lumeEnd - spec.lumeStart) * 0.08);
    var bevelOut = Math.min(3.6, (spec.lumeEnd - spec.lumeStart) * 0.1);
    var w0 = spec.lumeStartHalfW;
    var w1 = spec.lumeEndHalfW;

    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(-w0, y0 - bevelIn);
    ctx.lineTo(-w1, y1 + bevelOut);
    ctx.lineTo(0, y1);
    ctx.lineTo(w1, y1 + bevelOut);
    ctx.lineTo(w0, y0 - bevelIn);
    ctx.closePath();
  }

  /**
   * Trace the outer diamond/spear head near the outer minute track of the seconds hand.
   */
  function traceSecondSpearPath(ctx) {
    var s = SPECS.second;
    ctx.beginPath();
    ctx.moveTo(0, -s.spearStart);
    ctx.lineTo(-s.spearHalfWidth, -s.spearShoulder);
    ctx.lineTo(0, -s.tipLength);
    ctx.lineTo(s.spearHalfWidth, -s.spearShoulder);
    ctx.closePath();
  }

  /**
   * Trace the luminous diamond core nested inside the seconds hand spear tip.
   */
  function traceSecondTipLumePath(ctx) {
    var s = SPECS.second;
    ctx.beginPath();
    ctx.moveTo(0, -s.spearLumeStart);
    ctx.lineTo(-s.spearLumeHalfW, -s.spearShoulder);
    ctx.lineTo(0, -s.spearLumeEnd);
    ctx.lineTo(s.spearLumeHalfW, -s.spearShoulder);
    ctx.closePath();
  }

  /**
   * Trace the sculpted openworked Breguet/crescent counterweight ring (evenodd rule).
   * Outer oval (y = +24.5..+43.5) with eccentric inner aperture (y = +26.25..+37.75),
   * yielding a weighted crescent belly at the tail end.
   */
  function traceSecondCounterweightRingPath(ctx) {
    var s = SPECS.second;
    ctx.beginPath();
    ctx.ellipse(
      0,
      s.counterweightCenterY,
      s.counterweightOuterRx,
      s.counterweightOuterRy,
      0,
      0,
      TWO_PI,
      false
    );
    ctx.moveTo(s.counterweightInnerRx, s.counterweightInnerCenterY);
    ctx.ellipse(
      0,
      s.counterweightInnerCenterY,
      s.counterweightInnerRx,
      s.counterweightInnerRy,
      0,
      0,
      TWO_PI,
      true
    );
  }

  /**
   * Trace the luminous counterweight dot nestled in the lower thickened crescent lobe.
   */
  function traceSecondCounterweightDotPath(ctx) {
    var s = SPECS.second;
    ctx.beginPath();
    ctx.arc(0, s.counterweightDotY, s.counterweightDotR, 0, TWO_PI);
  }

  /**
   * Trace the tapered lance shaft (rear + forward) and tail finial of the seconds hand.
   */
  function traceSecondShaftPath(ctx) {
    var s = SPECS.second;
    // Forward tapered lance shaft from hub to spear base
    ctx.beginPath();
    ctx.moveTo(-s.baseHalfWidth, 1.5);
    ctx.lineTo(-s.tipShaftHalfWidth, -s.spearStart - 1.5);
    ctx.lineTo(s.tipShaftHalfWidth, -s.spearStart - 1.5);
    ctx.lineTo(s.baseHalfWidth, 1.5);
    ctx.closePath();
  }

  function traceSecondRearShaftPath(ctx) {
    var s = SPECS.second;
    var ringTopY = s.counterweightCenterY - s.counterweightOuterRy + 1.0;
    ctx.beginPath();
    ctx.moveTo(-s.rearBaseHalfWidth, -1.5);
    ctx.lineTo(-s.rearEndHalfWidth, ringTopY);
    ctx.lineTo(s.rearEndHalfWidth, ringTopY);
    ctx.lineTo(s.rearBaseHalfWidth, -1.5);
    ctx.closePath();
  }

  function traceSecondTailFinialPath(ctx) {
    var s = SPECS.second;
    var ringBottomY = s.counterweightCenterY + s.counterweightOuterRy - 0.8;
    ctx.beginPath();
    ctx.moveTo(-1.35, ringBottomY);
    ctx.lineTo(0, s.tailLength);
    ctx.lineTo(1.35, ringBottomY);
    ctx.closePath();
  }

  // =========================================================================
  // Faceted Dauphine Hand Renderer (Hour & Minute)
  // =========================================================================

  /**
   * Build a metallic longitudinal facet gradient modulated smoothly by the hand's
   * physical orientation relative to the top-left (-135 deg) studio key light.
   */
  function buildFacetGradient(ctx, spec, lightHex, darkHex, litAmount, isLeftFacet, isLightDial) {
    var grad = ctx.createLinearGradient(0, spec.tailLength, 0, -spec.tipLength);
    var peakPos = isLeftFacet ? 0.36 : 0.64;

    // Preserve deep rich metallic contrast on heat-blued steel (ivory theme) without washing out
    var highlightLift = isLightDial ? 0.16 : 0.28;
    var shadowDepth = isLightDial ? 0.72 : 0.76;

    var baseT = clamp(litAmount, 0.05, 0.96);
    var tipT = clamp(litAmount + (isLeftFacet ? -0.10 : 0.12), 0.04, 0.98);
    var peakT = clamp(litAmount + 0.18, 0.12, 1.0);
    var tailT = clamp(litAmount + (isLeftFacet ? 0.08 : -0.10), 0.04, 0.96);

    var tailCol = mixHex(darkHex, lightHex, tailT);
    var midCol = mixHex(darkHex, lightHex, baseT);
    var peakCol =
      peakT > 0.82
        ? liftSpecular(lightHex, (peakT - 0.78) * highlightLift * 3.2)
        : mixHex(darkHex, lightHex, peakT);
    var tipCol =
      tipT < 0.16
        ? deepenColor(darkHex, shadowDepth + tipT)
        : mixHex(darkHex, lightHex, tipT);

    grad.addColorStop(0.0, tailCol);
    grad.addColorStop(clamp(peakPos - 0.22, 0.08, 0.45), midCol);
    grad.addColorStop(peakPos, peakCol);
    grad.addColorStop(1.0, tipCol);
    return grad;
  }

  function drawDauphineHand(ctx, angle, spec, lightHex, darkHex, theme, lumeIntensity) {
    var handsTheme = theme.hands || {};
    var shadowCol = handsTheme.shadow || 'rgba(0, 0, 0, 0.58)';
    var lumeFill = handsTheme.lumeInlay || '#eef7fc';
    var isLightDial = Boolean(theme.isLightDial);

    // 1. World-space cast drop shadow (translated BEFORE rotating so shadow always falls bottom-right)
    ctx.save();
    ctx.translate(spec.shadowOffsetX, spec.shadowOffsetY);
    ctx.rotate(angle);
    traceDauphineSilhouette(ctx, spec);
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = spec.shadowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = shadowCol;
    ctx.fill();
    ctx.restore();

    // 2. Sculpted Diamond-Faceted Dauphine Metallic Body
    ctx.save();
    ctx.rotate(angle);

    // Studio key light from top-left (-135 deg):
    // cos(angle + 3*PI/4) = +1 when right facet normal directly faces key light (7:30),
    //                     = -1 when left facet normal directly faces key light (1:30).
    var lightFactor = Math.cos(angle + Math.PI * 0.75);
    var shaped = tanhApprox(lightFactor * 1.4);
    var rightLit = clamp(0.5 + 0.48 * shaped, 0.05, 0.97);
    var leftLit = clamp(0.5 - 0.48 * shaped, 0.05, 0.97);

    // Base seam-seal fill prevents any sub-pixel anti-aliasing bleed along the central ridge
    traceDauphineSilhouette(ctx, spec);
    ctx.fillStyle = mixHex(darkHex, lightHex, 0.45);
    ctx.fill();

    // Left metallic facet (x <= 0)
    traceDauphineFacet(ctx, spec, -1);
    ctx.fillStyle = buildFacetGradient(ctx, spec, lightHex, darkHex, leftLit, true, isLightDial);
    ctx.fill();

    // Right metallic facet (x >= 0)
    traceDauphineFacet(ctx, spec, 1);
    ctx.fillStyle = buildFacetGradient(ctx, spec, lightHex, darkHex, rightLit, false, isLightDial);
    ctx.fill();

    // Crisp micro-bevel outer edge highlight along the sunlit flank
    var sunlitSide = leftLit >= rightLit ? -1 : 1;
    var sunStrength = 0.25 + 0.55 * Math.abs(lightFactor);
    ctx.beginPath();
    ctx.moveTo(0, spec.tailLength);
    ctx.lineTo(sunlitSide * spec.maxHalfWidth, 0);
    ctx.lineTo(0, -spec.tipLength);
    ctx.strokeStyle = toRgba(
      parseColor(liftSpecular(lightHex, isLightDial ? 0.22 : 0.42)),
      sunStrength
    );
    ctx.lineWidth = 0.7;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    // Razor-sharp central faceted ridge crease (tail -> lumeStart and lumeEnd -> tip)
    // Micro shadow crease on shaded side + specular spine highlight on center ridge
    var shadedSide = -sunlitSide;
    ctx.beginPath();
    ctx.moveTo(shadedSide * 0.45, spec.tailLength - 1.5);
    ctx.lineTo(shadedSide * 0.45, -spec.lumeStart + 0.5);
    ctx.moveTo(shadedSide * 0.35, -spec.lumeEnd - 0.5);
    ctx.lineTo(shadedSide * 0.2, -spec.tipLength + 2.0);
    ctx.strokeStyle = toRgba(parseColor(deepenColor(darkHex, 0.38)), 0.42);
    ctx.lineWidth = 0.55;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, spec.tailLength - 1.0);
    ctx.lineTo(0, -spec.lumeStart + 0.5);
    ctx.moveTo(0, -spec.lumeEnd - 0.5);
    ctx.lineTo(0, -spec.tipLength + 1.0);
    ctx.strokeStyle = toRgba(
      parseColor(liftSpecular(lightHex, isLightDial ? 0.34 : 0.62)),
      0.66
    );
    ctx.lineWidth = 0.68;
    ctx.stroke();

    // Hair-thin metallic perimeter definition so hand stays razor-legible over any bridge or enamel
    traceDauphineSilhouette(ctx, spec);
    ctx.strokeStyle = toRgba(parseColor(deepenColor(darkHex, 0.48)), isLightDial ? 0.52 : 0.68);
    ctx.lineWidth = 0.55;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    // 3. Recessed Super-LumiNova Inlay Bar with Crisp Metallic Channel Frame
    // Outer recessed channel bevel wall
    traceDauphineLumePath(ctx, spec);
    ctx.strokeStyle = toRgba(parseColor(deepenColor(darkHex, 0.35)), 0.82);
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    // Subtle day-to-lume tinted Super-LumiNova compound fill
    var dayLumeCol =
      lumeIntensity > 0.05 && theme.lume && theme.lume.coreColor
        ? mixHex(lumeFill, theme.lume.coreColor, lumeIntensity * 0.45)
        : lumeFill;
    var inlayGrad = ctx.createLinearGradient(
      -spec.lumeStartHalfW,
      -spec.lumeStart,
      spec.lumeStartHalfW,
      -spec.lumeStart
    );
    var inlayShade = mixHex(dayLumeCol, darkHex, 0.16);
    if (sunlitSide < 0) {
      inlayGrad.addColorStop(0.0, inlayShade);
      inlayGrad.addColorStop(0.32, dayLumeCol);
      inlayGrad.addColorStop(1.0, liftSpecular(dayLumeCol, 0.25));
    } else {
      inlayGrad.addColorStop(0.0, liftSpecular(dayLumeCol, 0.25));
      inlayGrad.addColorStop(0.68, dayLumeCol);
      inlayGrad.addColorStop(1.0, inlayShade);
    }

    traceDauphineLumePath(ctx, spec);
    ctx.fillStyle = inlayGrad;
    ctx.fill();

    // Crisp bright metallic chamfer lip framing the lume recess
    traceDauphineLumePath(ctx, spec);
    ctx.strokeStyle = toRgba(parseColor(lightHex), isLightDial ? 0.52 : 0.72);
    ctx.lineWidth = 0.55;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // High-Beat 8Hz Sweeping Central Seconds Hand Renderer
  // =========================================================================

  function drawSecondsHand(ctx, angle, theme, lumeIntensity) {
    var s = SPECS.second;
    var handsTheme = theme.hands || {};
    var shadowCol = handsTheme.shadow || 'rgba(0, 0, 0, 0.58)';
    var secondCol = handsTheme.secondColor || '#f2c59c';
    var secondHi = handsTheme.secondHighlight || '#fff3e6';
    var secondTip = handsTheme.secondTip || '#52e5ff';
    var cwCol = handsTheme.counterweight || secondCol;
    var lumeFill = handsTheme.lumeInlay || '#eef7fc';
    var isLightDial = Boolean(theme.isLightDial);

    var lightFactor = Math.cos(angle + Math.PI * 0.75);
    var sunlitSide = lightFactor <= 0 ? -1 : 1;

    // 1. World-space cast drop shadow (highest Z elevation -> largest offset (5.8, 9.2))
    ctx.save();
    ctx.translate(s.shadowOffsetX, s.shadowOffsetY);
    ctx.rotate(angle);
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = s.shadowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = shadowCol;

    // Shadow of shafts, central hub boss, spear tip, finial, and openworked Breguet ring
    traceSecondShaftPath(ctx);
    ctx.fill();
    traceSecondRearShaftPath(ctx);
    ctx.fill();
    traceSecondSpearPath(ctx);
    ctx.fill();
    traceSecondTailFinialPath(ctx);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, 4.3, 0, TWO_PI);
    ctx.fill();

    traceSecondCounterweightRingPath(ctx);
    ctx.fill('evenodd');
    ctx.restore();

    // 2. Sculpted Sweeping Seconds Hand Body
    ctx.save();
    ctx.rotate(angle);

    // Metallic gradient along the shaft
    var shaftGrad = ctx.createLinearGradient(-1.2, 0, 1.2, 0);
    var shaftDark = deepenColor(secondCol, isLightDial ? 0.62 : 0.56);
    if (sunlitSide < 0) {
      shaftGrad.addColorStop(0.0, secondHi);
      shaftGrad.addColorStop(0.45, secondCol);
      shaftGrad.addColorStop(1.0, shaftDark);
    } else {
      shaftGrad.addColorStop(0.0, shaftDark);
      shaftGrad.addColorStop(0.55, secondCol);
      shaftGrad.addColorStop(1.0, secondHi);
    }

    // Rear shaft & tail finial
    traceSecondRearShaftPath(ctx);
    ctx.fillStyle = shaftGrad;
    ctx.fill();

    traceSecondTailFinialPath(ctx);
    ctx.fillStyle = shaftGrad;
    ctx.fill();

    // Openworked Sculpted Crescent / Breguet-Ring Counterweight
    var cwGrad = ctx.createLinearGradient(
      sunlitSide * s.counterweightOuterRx,
      s.counterweightCenterY - s.counterweightOuterRy,
      -sunlitSide * s.counterweightOuterRx,
      s.counterweightCenterY + s.counterweightOuterRy
    );
    cwGrad.addColorStop(0.0, secondHi);
    cwGrad.addColorStop(0.38, secondCol);
    cwGrad.addColorStop(0.75, cwCol);
    cwGrad.addColorStop(1.0, deepenColor(cwCol, 0.54));

    traceSecondCounterweightRingPath(ctx);
    ctx.fillStyle = cwGrad;
    ctx.fill('evenodd');

    // Outer metallic bevel outline on counterweight ring
    ctx.beginPath();
    ctx.ellipse(
      0,
      s.counterweightCenterY,
      s.counterweightOuterRx,
      s.counterweightOuterRy,
      0,
      0,
      TWO_PI
    );
    ctx.strokeStyle = toRgba(parseColor(deepenColor(cwCol, 0.42)), 0.62);
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // Inner chamfer ring inside the openworked crescent aperture
    ctx.beginPath();
    ctx.ellipse(
      0,
      s.counterweightInnerCenterY,
      s.counterweightInnerRx,
      s.counterweightInnerRy,
      0,
      0,
      TWO_PI
    );
    ctx.strokeStyle = toRgba(parseColor(secondHi), 0.45);
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // Specular highlight arc along sunlit outer edge of counterweight crescent
    ctx.beginPath();
    var hiStart = sunlitSide < 0 ? Math.PI * 0.65 : -Math.PI * 0.35;
    var hiEnd = sunlitSide < 0 ? Math.PI * 1.38 : Math.PI * 0.38;
    ctx.ellipse(
      0,
      s.counterweightCenterY,
      s.counterweightOuterRx - 0.65,
      s.counterweightOuterRy - 0.65,
      0,
      hiStart,
      hiEnd
    );
    ctx.strokeStyle = toRgba(parseColor(secondHi), 0.62);
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Embedded micro Super-LumiNova dot inside lower crescent lobe
    traceSecondCounterweightDotPath(ctx);
    ctx.fillStyle =
      lumeIntensity > 0.05 && theme.lume && theme.lume.coreColor
        ? mixHex(lumeFill, theme.lume.coreColor, lumeIntensity * 0.45)
        : lumeFill;
    ctx.fill();
    ctx.strokeStyle = toRgba(parseColor(deepenColor(cwCol, 0.35)), 0.78);
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // Forward ultra-slender tapered lance shaft (2.0px -> 0.75px)
    traceSecondShaftPath(ctx);
    ctx.fillStyle = shaftGrad;
    ctx.fill();

    // Crisp edge catchlight along sunlit edge of the lance shaft
    ctx.beginPath();
    ctx.moveTo(sunlitSide * (s.baseHalfWidth - 0.18), 0);
    ctx.lineTo(sunlitSide * (s.tipShaftHalfWidth - 0.06), -s.spearStart);
    ctx.strokeStyle = toRgba(parseColor(secondHi), 0.55 + 0.35 * Math.abs(lightFactor));
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Sculpted Diamond / Spear Luminous Tip Accent (r = 166..189)
    // Two-facet metallic/accent spear frame
    ctx.beginPath();
    ctx.moveTo(0, -s.spearStart);
    ctx.lineTo(-s.spearHalfWidth, -s.spearShoulder);
    ctx.lineTo(0, -s.tipLength);
    ctx.closePath();
    ctx.fillStyle =
      sunlitSide < 0 ? liftSpecular(secondTip, 0.24) : deepenColor(secondTip, 0.74);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -s.spearStart);
    ctx.lineTo(s.spearHalfWidth, -s.spearShoulder);
    ctx.lineTo(0, -s.tipLength);
    ctx.closePath();
    ctx.fillStyle =
      sunlitSide > 0 ? liftSpecular(secondTip, 0.24) : deepenColor(secondTip, 0.74);
    ctx.fill();

    // Subtle crisp spear outline
    traceSecondSpearPath(ctx);
    ctx.strokeStyle = toRgba(parseColor(deepenColor(secondTip, 0.42)), 0.58);
    ctx.lineWidth = 0.45;
    ctx.stroke();

    // Luminous diamond core inlaid inside spear tip
    traceSecondTipLumePath(ctx);
    ctx.fillStyle =
      lumeIntensity > 0.05 && theme.lume && theme.lume.coreColor
        ? mixHex(lumeFill, theme.lume.coreColor, lumeIntensity * 0.5)
        : lumeFill;
    ctx.fill();
    ctx.strokeStyle = toRgba(parseColor(deepenColor(secondTip, 0.45)), 0.55);
    ctx.lineWidth = 0.4;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // Central Cannon Pinion Cap at (0, 0)
  // =========================================================================

  function drawCannonPinionCap(ctx, theme) {
    var cap = SPECS.cap;
    var handsTheme = theme.hands || {};
    var capLight = handsTheme.capLight || '#fce4cb';
    var capMid = handsTheme.capMid || '#c98b62';
    var capDark = handsTheme.capDark || '#663b22';
    var shadowCol = handsTheme.shadow || 'rgba(0, 0, 0, 0.58)';

    ctx.save();

    // 1. Subtle hub contact shadow over hands
    ctx.save();
    ctx.beginPath();
    ctx.arc(1.7, 2.7, cap.outerRadius + 0.1, 0, TWO_PI);
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = 3.6;
    ctx.fillStyle = scaleAlpha(shadowCol, 0.78);
    ctx.fill();
    ctx.restore();

    // 2. Outer Brushed Metallic Flange (r = 8.8)
    var flangeGrad = ctx.createLinearGradient(
      -cap.outerRadius,
      -cap.outerRadius,
      cap.outerRadius,
      cap.outerRadius
    );
    flangeGrad.addColorStop(0.0, liftSpecular(capLight, 0.28));
    flangeGrad.addColorStop(0.32, capLight);
    flangeGrad.addColorStop(0.68, capMid);
    flangeGrad.addColorStop(1.0, capDark);

    ctx.beginPath();
    ctx.arc(0, 0, cap.outerRadius, 0, TWO_PI);
    ctx.fillStyle = flangeGrad;
    ctx.fill();

    // Delicate circular brushed sheen rings on flange
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, 7.35, 0, TWO_PI);
    ctx.stroke();

    // Outer bevel groove + top-left specular catchlight arc
    ctx.beginPath();
    ctx.arc(0, 0, cap.outerRadius, 0, TWO_PI);
    ctx.strokeStyle = toRgba(parseColor(deepenColor(capDark, 0.5)), 0.72);
    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, cap.outerRadius - 0.55, -162 * DEG_TO_RAD, -68 * DEG_TO_RAD);
    ctx.strokeStyle = toRgba(parseColor(liftSpecular(capLight, 0.55)), 0.62);
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Recessed step groove seating the domed cap
    ctx.beginPath();
    ctx.arc(0, 0, cap.domeRadius + 0.35, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 3. Mirror-Polished Domed Cap (r = 6.0) with top-left radial gradient
    var domeGrad = ctx.createRadialGradient(
      -cap.domeRadius * 0.34,
      -cap.domeRadius * 0.34,
      0.4,
      0,
      0,
      cap.domeRadius * 1.04
    );
    domeGrad.addColorStop(0.0, liftSpecular(capLight, 0.42));
    domeGrad.addColorStop(0.28, capLight);
    domeGrad.addColorStop(0.68, capMid);
    domeGrad.addColorStop(1.0, capDark);

    ctx.beginPath();
    ctx.arc(0, 0, cap.domeRadius, 0, TWO_PI);
    ctx.fillStyle = domeGrad;
    ctx.fill();

    // Soft opposite rim bounce reflection on dome lower-right
    ctx.beginPath();
    ctx.arc(0, 0, cap.domeRadius - 0.7, 14 * DEG_TO_RAD, 76 * DEG_TO_RAD);
    ctx.strokeStyle = toRgba(parseColor(capLight), 0.28);
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // 4. Tiny Central Polished Arbor Pin (r = 2.0)
    ctx.beginPath();
    ctx.arc(0, 0, cap.pinRadius + 0.3, 0, TWO_PI);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();

    var pinGrad = ctx.createRadialGradient(
      -cap.pinRadius * 0.35,
      -cap.pinRadius * 0.35,
      0.15,
      0,
      0,
      cap.pinRadius
    );
    pinGrad.addColorStop(0.0, '#ffffff');
    pinGrad.addColorStop(0.45, liftSpecular(capLight, 0.35));
    pinGrad.addColorStop(1.0, capDark);

    ctx.beginPath();
    ctx.arc(0, 0, cap.pinRadius, 0, TWO_PI);
    ctx.fillStyle = pinGrad;
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // 1. Public API: drawHands(ctx, timeSnap, theme, lumeIntensity = 0)
  // =========================================================================

  function drawHands(ctx, timeSnap, theme, lumeIntensity) {
    if (!ctx) return;

    var t = resolveTheme(theme);
    var snap = timeSnap || {};
    var lume = clamp(safeNumber(lumeIntensity, 0), 0, 1);

    var hourAngle = safeNumber(snap.hourAngle, 0);
    var minuteAngle = safeNumber(snap.minuteAngle, 0);
    var secondAngle = safeNumber(snap.secondAngle, 0);

    var handsTheme = t.hands || {};
    var hourLight = handsTheme.hourLight || '#fde6cf';
    var hourDark = handsTheme.hourDark || '#9a5f3c';
    var minuteLight = handsTheme.minuteLight || '#fff0df';
    var minuteDark = handsTheme.minuteDark || '#a36641';

    ctx.save();

    // Authentic vertical stack order: Hour -> Minute -> Seconds -> Central Cannon Pinion Cap
    drawDauphineHand(ctx, hourAngle, SPECS.hour, hourLight, hourDark, t, lume);
    drawDauphineHand(ctx, minuteAngle, SPECS.minute, minuteLight, minuteDark, t, lume);
    drawSecondsHand(ctx, secondAngle, t, lume);
    drawCannonPinionCap(ctx, t);

    ctx.restore();
  }

  // =========================================================================
  // 2. Public API: drawLumeHands(ctx, timeSnap, theme, lumeIntensity)
  // =========================================================================

  /**
   * Controlled 3-pass photo-luminescent bloom (wide atmospheric halo,
   * saturated Super-LumiNova bloom, razor-sharp incandescent core).
   */
  function fillLumeShape(ctx, traceFn, glowColor, coreColor, secondaryGlow, glowRadius, intensity, scale) {
    var k = typeof scale === 'number' ? scale : 1;

    // Pass 0: Wide soft atmospheric halo
    ctx.save();
    ctx.globalAlpha = 0.36 * intensity * k;
    ctx.fillStyle = secondaryGlow || glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowRadius * 1.45 * intensity * k;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    traceFn(ctx);
    ctx.fill();
    ctx.restore();

    // Pass 1: Saturated Super-LumiNova optical bloom
    ctx.save();
    ctx.globalAlpha = 0.90 * intensity;
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowRadius * 0.78 * intensity * k;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    traceFn(ctx);
    ctx.fill();
    ctx.restore();

    // Pass 2: Razor-sharp luminous core emission
    ctx.save();
    ctx.globalAlpha = 0.98 * intensity;
    ctx.fillStyle = coreColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 4.2 * intensity * k;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    traceFn(ctx);
    ctx.fill();
    ctx.restore();
  }

  function drawLumeHands(ctx, timeSnap, theme, lumeIntensity) {
    if (!ctx) return;
    if (typeof lumeIntensity !== 'number' || !isFinite(lumeIntensity) || lumeIntensity <= 0.01) {
      return;
    }

    var t = resolveTheme(theme);
    var snap = timeSnap || {};
    var intensity = clamp(lumeIntensity, 0, 1);

    var hourAngle = safeNumber(snap.hourAngle, 0);
    var minuteAngle = safeNumber(snap.minuteAngle, 0);
    var secondAngle = safeNumber(snap.secondAngle, 0);

    var lumeCfg = t.lume || {};
    var glowColor = lumeCfg.glowColor || (t.markers && t.markers.lumeGlowColor) || '#52e5ff';
    var coreColor = lumeCfg.coreColor || (t.markers && t.markers.lumeCoreColor) || '#e3fcff';
    var secondaryGlow = lumeCfg.secondaryGlow || glowColor;
    var glowRadius = safeNumber(lumeCfg.glowRadius, 18);

    ctx.save();

    // 1. Hour Hand Super-LumiNova Inlay Bar (r = 26..86)
    ctx.save();
    ctx.rotate(hourAngle);
    fillLumeShape(
      ctx,
      function (c) {
        traceDauphineLumePath(c, SPECS.hour);
      },
      glowColor,
      coreColor,
      secondaryGlow,
      glowRadius,
      intensity,
      1.0
    );
    ctx.restore();

    // 2. Minute Hand Occlusion Mask + Super-LumiNova Inlay Bar (r = 32..132)
    ctx.save();
    ctx.rotate(minuteAngle);
    // Subtle metallic blade occluder so Minute cleanly passes ABOVE Hour lume when overlapping
    ctx.save();
    ctx.globalAlpha = 0.72 * intensity;
    ctx.fillStyle = '#02050b';
    traceDauphineSilhouette(ctx, SPECS.minute);
    ctx.fill();
    ctx.restore();

    fillLumeShape(
      ctx,
      function (c) {
        traceDauphineLumePath(c, SPECS.minute);
      },
      glowColor,
      coreColor,
      secondaryGlow,
      glowRadius,
      intensity,
      1.05
    );
    ctx.restore();

    // 3. Seconds Hand Luminous Spear Tip & Counterweight Dot
    ctx.save();
    ctx.rotate(secondAngle);

    // Primary luminous diamond spear tip near minute track (r = 168.5..185)
    fillLumeShape(
      ctx,
      traceSecondTipLumePath,
      glowColor,
      coreColor,
      secondaryGlow,
      glowRadius,
      intensity,
      1.02
    );

    // Precision needle-point glow extension to outer tip (r = 189) for razor-accurate reading
    ctx.save();
    ctx.globalAlpha = 0.90 * intensity;
    ctx.strokeStyle = coreColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 5.5 * intensity;
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -SPECS.second.spearLumeEnd + 0.5);
    ctx.lineTo(0, -SPECS.second.tipLength + 0.6);
    ctx.stroke();
    ctx.restore();

    // Secondary luminous counterweight dot nestled in tail crescent (distinct yet softer than tip)
    fillLumeShape(
      ctx,
      traceSecondCounterweightDotPath,
      glowColor,
      coreColor,
      secondaryGlow,
      glowRadius,
      intensity * 0.92,
      0.76
    );

    ctx.restore();

    // 4. Subtle dark central pinion silhouette + delicate ambient edge catchlight
    ctx.save();
    ctx.globalAlpha = 0.55 * intensity;
    ctx.beginPath();
    ctx.arc(0, 0, SPECS.cap.domeRadius, 0, TWO_PI);
    ctx.fillStyle = '#040810';
    ctx.fill();
    ctx.strokeStyle = scaleAlpha(glowColor, 0.28);
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // =========================================================================
  // 3. Public API: drawSapphireCrystal(ctx, theme, parallaxX, parallaxY, lumeIntensity)
  // =========================================================================

  function drawSapphireCrystal(ctx, theme, parallaxX, parallaxY, lumeIntensity) {
    if (!ctx) return;

    var t = resolveTheme(theme);
    var crystal = t.crystal || {};
    var arTint = crystal.arTint || 'rgba(56, 130, 246, 0.065)';
    var glareTopLeft = crystal.glareTopLeft || 'rgba(255, 255, 255, 0.22)';
    var glareBottomRight = crystal.glareBottomRight || 'rgba(165, 210, 255, 0.09)';
    var edgeRim = crystal.edgeRim || 'rgba(230, 242, 255, 0.34)';
    var sheenOpacity = safeNumber(crystal.sheenOpacity, 0.16);

    var px = clamp(safeNumber(parallaxX, 0), -1, 1);
    var py = clamp(safeNumber(parallaxY, 0), -1, 1);
    var lume = clamp(safeNumber(lumeIntensity, 0), 0, 1);

    var shiftX = px * 26;
    var shiftY = py * 26;

    // Smooth optical glare attenuation in Lume Mode: never washes out movement or glowing hands
    var glareAtten = 1 - lume * 0.65;
    var arAtten = 1 - lume * 0.55;
    // Scale relative to nominal 0.16 sheenOpacity so ivory dial stays ultra-refined
    var sheenScale = clamp(sheenOpacity / 0.16, 0.6, 1.35);

    ctx.save();

    // Clip cleanly to inner sapphire crystal aperture (r = 210)
    ctx.beginPath();
    ctx.arc(0, 0, CRYSTAL_RADIUS, 0, TWO_PI);
    ctx.clip();

    // -----------------------------------------------------------------------
    // Layer 1: Subtle Anti-Reflective (AR) Coating Sheen
    // -----------------------------------------------------------------------
    var arRadial = ctx.createRadialGradient(
      -58 + shiftX,
      -64 + shiftY,
      12,
      -20 + shiftX * 0.5,
      -20 + shiftY * 0.5,
      CRYSTAL_RADIUS * 1.18
    );
    arRadial.addColorStop(0.0, scaleAlpha(arTint, 1.05 * arAtten));
    arRadial.addColorStop(0.45, scaleAlpha(arTint, 0.58 * arAtten));
    arRadial.addColorStop(0.78, scaleAlpha(arTint, 0.18 * arAtten));
    arRadial.addColorStop(1.0, scaleAlpha(arTint, 0.0));

    ctx.fillStyle = arRadial;
    ctx.fillRect(-CRYSTAL_RADIUS, -CRYSTAL_RADIUS, CRYSTAL_RADIUS * 2, CRYSTAL_RADIUS * 2);

    // Delicate diagonal AR polarization wash shifting subtly with pointer parallax
    var arLinear = ctx.createLinearGradient(
      -CRYSTAL_RADIUS + shiftX * 0.7,
      -CRYSTAL_RADIUS + shiftY * 0.7,
      CRYSTAL_RADIUS * 0.75 + shiftX * 0.7,
      CRYSTAL_RADIUS * 0.75 + shiftY * 0.7
    );
    arLinear.addColorStop(0.0, scaleAlpha(arTint, 0.85 * arAtten));
    arLinear.addColorStop(0.32, scaleAlpha(arTint, 0.34 * arAtten));
    arLinear.addColorStop(0.62, scaleAlpha(arTint, 0.0));
    arLinear.addColorStop(1.0, scaleAlpha(arTint, 0.22 * arAtten));

    ctx.fillStyle = arLinear;
    ctx.fillRect(-CRYSTAL_RADIUS, -CRYSTAL_RADIUS, CRYSTAL_RADIUS * 2, CRYSTAL_RADIUS * 2);

    // -----------------------------------------------------------------------
    // Layer 2: Domed Top-Left Studio Softbox Crescent Glare
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.translate(shiftX * 0.82, shiftY * 0.82);

    var glareAlphaScale = sheenScale * glareAtten;

    // Primary sweeping domed meniscus crescent hugging upper-left arc (~9:20 to ~1:00)
    var outerR = 205;
    var aStart = -168 * DEG_TO_RAD;
    var aEnd = -60 * DEG_TO_RAD;

    ctx.beginPath();
    ctx.arc(0, 0, outerR, aStart, aEnd, false);
    // Smooth asymmetric domed belly clearing dial center, power reserve legibility, and tourbillon
    ctx.bezierCurveTo(
      62,
      -156,
      -42,
      -148,
      -124,
      -106
    );
    ctx.bezierCurveTo(
      -162,
      -86,
      -186,
      -62,
      Math.cos(aStart) * outerR,
      Math.sin(aStart) * outerR
    );
    ctx.closePath();

    var crescentGrad = ctx.createRadialGradient(-136, -142, 16, -108, -118, 198);
    crescentGrad.addColorStop(0.0, scaleAlpha(glareTopLeft, 0.96 * glareAlphaScale));
    crescentGrad.addColorStop(0.34, scaleAlpha(glareTopLeft, 0.54 * glareAlphaScale));
    crescentGrad.addColorStop(0.68, scaleAlpha(glareTopLeft, 0.16 * glareAlphaScale));
    crescentGrad.addColorStop(1.0, scaleAlpha(glareTopLeft, 0.0));

    ctx.fillStyle = crescentGrad;
    ctx.fill();

    // Secondary tight curved studio softbox rib nestled near upper-left bevel curvature
    var ribOuter = 199.5;
    var ribInner = 187.5;
    var ribStart = -152 * DEG_TO_RAD;
    var ribEnd = -84 * DEG_TO_RAD;

    ctx.beginPath();
    ctx.arc(0, 0, ribOuter, ribStart, ribEnd, false);
    ctx.arc(0, 0, ribInner, ribEnd, ribStart, true);
    ctx.closePath();

    var ribGrad = ctx.createRadialGradient(-122, -138, 12, -96, -110, 120);
    ribGrad.addColorStop(0.0, scaleAlpha(glareTopLeft, 0.65 * glareAlphaScale));
    ribGrad.addColorStop(0.55, scaleAlpha(glareTopLeft, 0.24 * glareAlphaScale));
    ribGrad.addColorStop(1.0, scaleAlpha(glareTopLeft, 0.0));

    ctx.fillStyle = ribGrad;
    ctx.fill();

    ctx.restore();

    // -----------------------------------------------------------------------
    // Layer 3: Secondary Bottom-Right Edge Caustic Refraction
    // -----------------------------------------------------------------------
    ctx.save();
    // Subtle counter-coupled parallax evokes internal refraction across domed glass thickness
    ctx.translate(-shiftX * 0.42, -shiftY * 0.42);

    var cOuter = 206.5;
    var cStart = 12 * DEG_TO_RAD;
    var cEnd = 78 * DEG_TO_RAD;

    ctx.beginPath();
    ctx.arc(0, 0, cOuter, cStart, cEnd, false);
    ctx.bezierCurveTo(
      98,
      168,
      154,
      120,
      Math.cos(cStart) * cOuter,
      Math.sin(cStart) * cOuter
    );
    ctx.closePath();

    var causticGrad = ctx.createRadialGradient(148, 142, 8, 134, 130, 96);
    causticGrad.addColorStop(0.0, scaleAlpha(glareBottomRight, 1.12 * sheenScale * glareAtten));
    causticGrad.addColorStop(0.52, scaleAlpha(glareBottomRight, 0.48 * sheenScale * glareAtten));
    causticGrad.addColorStop(1.0, scaleAlpha(glareBottomRight, 0.0));

    ctx.fillStyle = causticGrad;
    ctx.fill();

    ctx.restore();

    // -----------------------------------------------------------------------
    // Layer 4: Sapphire Perimeter Meniscus & 1.8px Refractive Bevel Edge Ring
    // -----------------------------------------------------------------------
    // Subtle inner gasket meniscus shadow giving physical depth at r = 200..210
    var meniscus = ctx.createRadialGradient(0, 0, CRYSTAL_RADIUS - 11, 0, 0, CRYSTAL_RADIUS);
    meniscus.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
    meniscus.addColorStop(0.75, 'rgba(0, 0, 0, 0.04)');
    meniscus.addColorStop(1.0, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = meniscus;
    ctx.fillRect(-CRYSTAL_RADIUS, -CRYSTAL_RADIUS, CRYSTAL_RADIUS * 2, CRYSTAL_RADIUS * 2);

    // Thin crisp 1.8px refractive sapphire edge ring hugging r = 208.5
    var rimGrad = ctx.createLinearGradient(
      -175 + shiftX * 0.35,
      -175 + shiftY * 0.35,
      175 + shiftX * 0.35,
      175 + shiftY * 0.35
    );
    rimGrad.addColorStop(0.0, scaleAlpha(edgeRim, 1.05 * glareAtten));
    rimGrad.addColorStop(0.28, scaleAlpha(edgeRim, 0.42 * glareAtten));
    rimGrad.addColorStop(0.52, scaleAlpha(edgeRim, 0.14 * glareAtten));
    rimGrad.addColorStop(0.78, scaleAlpha(edgeRim, 0.36 * glareAtten));
    rimGrad.addColorStop(1.0, scaleAlpha(edgeRim, 0.72 * glareAtten));

    ctx.beginPath();
    ctx.arc(0, 0, 208.5, 0, TWO_PI);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Crisp hairline top-left crystal chamfer catchlight arc
    ctx.beginPath();
    ctx.arc(0, 0, 207.1, -156 * DEG_TO_RAD, -94 * DEG_TO_RAD);
    ctx.strokeStyle = scaleAlpha(edgeRim, 0.78 * glareAtten);
    ctx.lineWidth = 0.75;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // Export Public API onto window.WatchApp.HandsCrystal
  // =========================================================================

  WatchApp.HandsCrystal = {
    SPECS: SPECS,
    drawHands: drawHands,
    drawLumeHands: drawLumeHands,
    drawSapphireCrystal: drawSapphireCrystal
  };
})(typeof window !== 'undefined' ? window : globalThis);
