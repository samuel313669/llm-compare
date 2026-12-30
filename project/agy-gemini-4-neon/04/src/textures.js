/**
 * Procedural Haute-Horlogerie Offscreen Canvas Textures
 * Openworked Tourbillon Mechanical Watch Simulator
 *
 * Pure vanilla JS IIFE attaching `WatchApp.Textures` onto `window.WatchApp`:
 *   - createPerlageCanvas(theme, size = 380)
 *   - createGenevaStripesCanvas(theme, size = 380)
 *   - createBrushedBezelCanvas(size = 500)
 *   - createChapterSunburstCanvas(theme, size = 440)
 *   - getThemeTextures(theme)
 *   - clearCache()
 *   - DEFAULT_SIZES
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  /**
   * Default offscreen canvas dimensions tuned to canonical watch dial geometry.
   */
  var DEFAULT_SIZES = Object.freeze({
    perlage: 380,
    genevaStripes: 380,
    brushedBezel: 500,
    chapterSunburst: 440
  });

  /**
   * Consistent studio key-light angle (~10:45 / top-left in Canvas coordinates).
   */
  var KEY_LIGHT_ANGLE = -128 * DEG_TO_RAD;
  var KEY_LIGHT_X = Math.cos(KEY_LIGHT_ANGLE);
  var KEY_LIGHT_Y = Math.sin(KEY_LIGHT_ANGLE);

  /**
   * Fallback dial tokens if a minimal or partial theme object is supplied.
   */
  var FALLBACK_DIAL = {
    cavityBg: '#071022',
    cavityEdge: '#030812',
    perlageLight: '#162a50',
    perlageDark: '#081226',
    chapterOuter: '#152a54',
    chapterMid: '#0f2042',
    chapterInner: '#0a1630',
    chapterBorder: '#d89d74',
    bridgeBase: '#102145',
    bridgeStripeLight: '#1c366b',
    bridgeStripeDark: '#0b1833'
  };

  /**
   * Texture caches: per-theme bundles keyed by `theme.id` + shared bezel sheen.
   */
  var themeCache = Object.create(null);
  var sharedBrushedBezel = null;

  /* ------------------------------------------------------------------------ *
   * Internal Utilities (Deterministic PRNG, Color Math, Canvas Primitives)
   * ------------------------------------------------------------------------ */

  /**
   * Sanitize texture canvas size to a safe integer >= 32.
   * @param {number} size
   * @param {number} fallback
   * @returns {number}
   */
  function sanitizeSize(size, fallback) {
    if (typeof size === 'number' && isFinite(size) && size > 0) {
      return Math.max(32, Math.round(size));
    }
    return fallback;
  }

  /**
   * Create a square offscreen HTMLCanvasElement.
   * @param {number} size
   * @returns {HTMLCanvasElement}
   */
  function createOffscreenCanvas(size) {
    var canvas = global.document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  /**
   * Fast deterministic Mulberry32 PRNG (avoids flicker/drift across reloads).
   * @param {number} seed
   * @returns {function(): number}
   */
  function createPRNG(seed) {
    var a = seed >>> 0;
    return function nextRand() {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Resolve theme argument (object, theme ID string, or undefined) safely.
   * @param {object|string} theme
   * @returns {object}
   */
  function resolveTheme(theme) {
    if (typeof theme === 'string' && typeof WatchApp.getTheme === 'function') {
      return WatchApp.getTheme(theme);
    }
    if (theme && typeof theme === 'object') {
      return theme;
    }
    if (typeof WatchApp.getTheme === 'function') {
      return WatchApp.getTheme('blue-gold');
    }
    return {
      id: 'blue-gold',
      isLightDial: false,
      dial: FALLBACK_DIAL
    };
  }

  /**
   * Retrieve a dial color token with safe fallback.
   * @param {object} theme
   * @param {string} key
   * @returns {string}
   */
  function dialToken(theme, key) {
    if (theme && theme.dial && typeof theme.dial[key] === 'string') {
      return theme.dial[key];
    }
    return FALLBACK_DIAL[key];
  }

  /**
   * Clamp a numeric value into [min, max].
   * @param {number} v
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /**
   * Parse CSS hex / rgb() / rgba() string into { r, g, b, a }.
   * @param {string} color
   * @param {{r:number,g:number,b:number,a?:number}} [fallback]
   * @returns {{r:number,g:number,b:number,a:number}}
   */
  function parseColor(color, fallback) {
    var def = fallback || { r: 24, g: 36, b: 60, a: 1 };
    if (typeof color !== 'string') {
      return { r: def.r, g: def.g, b: def.b, a: def.a !== undefined ? def.a : 1 };
    }
    var s = color.trim();
    if (s.charAt(0) === '#') {
      var hex = s.slice(1);
      if (hex.length === 3) {
        return {
          r: parseInt(hex.charAt(0) + hex.charAt(0), 16),
          g: parseInt(hex.charAt(1) + hex.charAt(1), 16),
          b: parseInt(hex.charAt(2) + hex.charAt(2), 16),
          a: 1
        };
      }
      if (hex.length === 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: 1
        };
      }
    }
    var match = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
    if (match) {
      return {
        r: clamp(Math.round(parseFloat(match[1])), 0, 255),
        g: clamp(Math.round(parseFloat(match[2])), 0, 255),
        b: clamp(Math.round(parseFloat(match[3])), 0, 255),
        a: match[4] !== undefined ? clamp(parseFloat(match[4]), 0, 1) : 1
      };
    }
    return { r: def.r, g: def.g, b: def.b, a: def.a !== undefined ? def.a : 1 };
  }

  /**
   * Format an { r, g, b } color object as an rgba(...) CSS string.
   * @param {{r:number,g:number,b:number,a?:number}} c
   * @param {number} [alpha]
   * @returns {string}
   */
  function toRgba(c, alpha) {
    var a = alpha !== undefined ? clamp(alpha, 0, 1) : (c.a !== undefined ? clamp(c.a, 0, 1) : 1);
    return (
      'rgba(' +
      clamp(Math.round(c.r), 0, 255) + ',' +
      clamp(Math.round(c.g), 0, 255) + ',' +
      clamp(Math.round(c.b), 0, 255) + ',' +
      (Math.round(a * 1000) / 1000) + ')'
    );
  }

  /**
   * Linearly blend two RGB colors.
   * @param {{r:number,g:number,b:number}} a
   * @param {{r:number,g:number,b:number}} b
   * @param {number} t
   * @returns {{r:number,g:number,b:number,a:number}}
   */
  function mixRgb(a, b, t) {
    var k = clamp(t, 0, 1);
    return {
      r: a.r + (b.r - a.r) * k,
      g: a.g + (b.g - a.g) * k,
      b: a.b + (b.b - a.b) * k,
      a: 1
    };
  }

  /**
   * Lift a color toward a clean highlight (white or subtle warm ivory).
   * @param {{r:number,g:number,b:number}} c
   * @param {number} amount
   * @param {{r:number,g:number,b:number}} [target]
   * @returns {{r:number,g:number,b:number,a:number}}
   */
  function liftRgb(c, amount, target) {
    return mixRgb(c, target || { r: 255, g: 255, b: 255 }, amount);
  }

  /**
   * Deepen a color toward a clean metallic shadow.
   * @param {{r:number,g:number,b:number}} c
   * @param {number} amount
   * @returns {{r:number,g:number,b:number,a:number}}
   */
  function shadeRgb(c, amount) {
    return mixRgb(c, { r: 3, g: 4, b: 7 }, amount);
  }

  /**
   * Perceptual luminance in [0, 1].
   * @param {{r:number,g:number,b:number}} c
   * @returns {number}
   */
  function luminance(c) {
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  }

  /**
   * Interpolate parsed color stops at normalized position u in [0, 1].
   * @param {Array<{pos:number,color:{r:number,g:number,b:number,a:number}}>} stops
   * @param {number} u
   * @returns {{r:number,g:number,b:number,a:number}}
   */
  function sampleStops(stops, u) {
    if (u <= stops[0].pos) return stops[0].color;
    var last = stops[stops.length - 1];
    if (u >= last.pos) return last.color;
    for (var i = 0; i < stops.length - 1; i++) {
      var s0 = stops[i];
      var s1 = stops[i + 1];
      if (u >= s0.pos && u <= s1.pos) {
        var span = s1.pos - s0.pos;
        var t = span > 0 ? (u - s0.pos) / span : 0;
        return {
          r: s0.color.r + (s1.color.r - s0.color.r) * t,
          g: s0.color.g + (s1.color.g - s0.color.g) * t,
          b: s0.color.b + (s1.color.b - s0.color.b) * t,
          a: s0.color.a + (s1.color.a - s0.color.a) * t
        };
      }
    }
    return last.color;
  }

  /**
   * Fill a circular area with an angular conic gradient (with automatic fallback
   * for environments lacking CanvasRenderingContext2D.createConicGradient).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {number} startAngleRad
   * @param {Array<[number, string]>} stops
   */
  function fillConicDisc(ctx, cx, cy, radius, startAngleRad, stops) {
    if (typeof ctx.createConicGradient === 'function') {
      var grad = ctx.createConicGradient(startAngleRad, cx, cy);
      for (var i = 0; i < stops.length; i++) {
        grad.addColorStop(stops[i][0], stops[i][1]);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TWO_PI);
      ctx.fill();
      return;
    }

    // Fallback: smooth 240-sector angular interpolation
    var parsed = [];
    for (var j = 0; j < stops.length; j++) {
      parsed.push({ pos: stops[j][0], color: parseColor(stops[j][1]) });
    }
    var steps = 240;
    var stepAngle = TWO_PI / steps;
    var overlap = stepAngle * 0.12;
    for (var k = 0; k < steps; k++) {
      var u = (k + 0.5) / steps;
      var c = sampleStops(parsed, u);
      if (c.a <= 0.002) continue;
      var a0 = startAngleRad + k * stepAngle;
      var a1 = a0 + stepAngle + overlap;
      ctx.fillStyle = toRgba(c, c.a);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
  }

  /**
   * Build a single reusable crisp circular engine-turned Perlage stamp sprite.
   * @param {number} spotRadius
   * @param {{r:number,g:number,b:number}} lightRgb
   * @param {{r:number,g:number,b:number}} darkRgb
   * @param {{r:number,g:number,b:number}} edgeRgb
   * @param {boolean} isWarm
   * @returns {HTMLCanvasElement}
   */
  function createPerlageStamp(spotRadius, lightRgb, darkRgb, edgeRgb, isWarm) {
    var pad = 2;
    var stampSize = Math.ceil((spotRadius + pad) * 2);
    var stamp = createOffscreenCanvas(stampSize);
    var ctx = stamp.getContext('2d');
    var c = stampSize / 2;
    var r = spotRadius;

    var highlightTint = isWarm
      ? { r: 255, g: 244, b: 222 }
      : { r: 235, g: 244, b: 255 };
    var peakRgb = liftRgb(lightRgb, isWarm ? 0.30 : 0.28, highlightTint);
    var midRgb = mixRgb(lightRgb, darkRgb, 0.46);

    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TWO_PI);
    ctx.clip();

    // 1. Metallic circular base with subtle off-center top-left catchlight
    var baseGrad = ctx.createRadialGradient(
      c + KEY_LIGHT_X * r * 0.26,
      c + KEY_LIGHT_Y * r * 0.26,
      r * 0.04,
      c,
      c,
      r
    );
    baseGrad.addColorStop(0.0, toRgba(peakRgb, 0.94));
    baseGrad.addColorStop(0.36, toRgba(lightRgb, 0.90));
    baseGrad.addColorStop(0.76, toRgba(midRgb, 0.88));
    baseGrad.addColorStop(1.0, toRgba(darkRgb, 0.92));
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, stampSize, stampSize);

    // 2. Anisotropic circular-brushed bowtie sheen inside each overlapping spot
    fillConicDisc(ctx, c, c, r, KEY_LIGHT_ANGLE, [
      [0.00, toRgba(peakRgb, 0.34)],
      [0.10, toRgba(lightRgb, 0.08)],
      [0.25, toRgba(edgeRgb, 0.26)],
      [0.39, toRgba(lightRgb, 0.05)],
      [0.50, toRgba(peakRgb, 0.22)],
      [0.62, toRgba(lightRgb, 0.05)],
      [0.75, toRgba(edgeRgb, 0.28)],
      [0.90, toRgba(lightRgb, 0.08)],
      [1.00, toRgba(peakRgb, 0.34)]
    ]);

    // 3. Ultra-fine concentric abrasive swirl hairlines inside the spot
    var ringRatios = [0.24, 0.45, 0.66, 0.85];
    ctx.lineWidth = Math.max(0.55, r * 0.055);
    ctx.lineCap = 'round';

    // Bright upper-left swirl crescents
    ctx.strokeStyle = toRgba(peakRgb, 0.28);
    ctx.beginPath();
    for (var i = 0; i < ringRatios.length; i++) {
      var rr = r * ringRatios[i];
      var aStart = KEY_LIGHT_ANGLE - 1.18;
      var aEnd = KEY_LIGHT_ANGLE + 1.18;
      ctx.moveTo(c + Math.cos(aStart) * rr, c + Math.sin(aStart) * rr);
      ctx.arc(c, c, rr, aStart, aEnd);
    }
    ctx.stroke();

    // Soft opposing lower-right counter-glint
    ctx.strokeStyle = toRgba(peakRgb, 0.14);
    ctx.beginPath();
    for (var j = 0; j < ringRatios.length; j++) {
      var rr2 = r * ringRatios[j];
      var bStart = KEY_LIGHT_ANGLE + Math.PI - 0.82;
      var bEnd = KEY_LIGHT_ANGLE + Math.PI + 0.82;
      ctx.moveTo(c + Math.cos(bStart) * rr2, c + Math.sin(bStart) * rr2);
      ctx.arc(c, c, rr2, bStart, bEnd);
    }
    ctx.stroke();

    // Subtle dark recessed micro-grooves between highlights
    ctx.strokeStyle = toRgba(edgeRgb, 0.26);
    ctx.beginPath();
    for (var k = 0; k < ringRatios.length; k++) {
      var rr3 = r * (ringRatios[k] + 0.09);
      if (rr3 >= r * 0.96) continue;
      ctx.moveTo(c + rr3, c);
      ctx.arc(c, c, rr3, 0, TWO_PI);
    }
    ctx.stroke();

    // 4. Crisp fish-scale perimeter highlight & recessed edge shadow
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = toRgba(peakRgb, 0.26);
    ctx.beginPath();
    ctx.arc(c, c, r - 0.45, KEY_LIGHT_ANGLE - 1.35, KEY_LIGHT_ANGLE + 1.35);
    ctx.stroke();

    ctx.strokeStyle = toRgba(edgeRgb, 0.48);
    ctx.beginPath();
    ctx.arc(c, c, r - 0.45, KEY_LIGHT_ANGLE + 1.45, KEY_LIGHT_ANGLE + TWO_PI - 1.45);
    ctx.stroke();

    ctx.restore();
    return stamp;
  }

  /* ------------------------------------------------------------------------ *
   * 1. Perlage (Circular Engine-Turned Mainplate Graining)
   * ------------------------------------------------------------------------ */

  /**
   * Generate an offscreen canvas with overlapping staggered concentric Perlage
   * circular engine-turning matched to `theme.dial.cavityBg`, `perlageLight`,
   * and `perlageDark`.
   *
   * @param {object} theme
   * @param {number} [size=380]
   * @returns {HTMLCanvasElement}
   */
  function createPerlageCanvas(theme, size) {
    var t = resolveTheme(theme);
    var s = sanitizeSize(size, DEFAULT_SIZES.perlage);
    var canvas = createOffscreenCanvas(s);
    var ctx = canvas.getContext('2d');
    var half = s / 2;

    var cavityBg = parseColor(dialToken(t, 'cavityBg'));
    var cavityEdge = parseColor(dialToken(t, 'cavityEdge'));
    var perlageLight = parseColor(dialToken(t, 'perlageLight'));
    var perlageDark = parseColor(dialToken(t, 'perlageDark'));
    var isWarm = Boolean(t.isLightDial || t.id === 'ivory-vintage');

    // 1. Deep recessed mainplate cavity base
    var baseGrad = ctx.createRadialGradient(
      half + KEY_LIGHT_X * half * 0.24,
      half + KEY_LIGHT_Y * half * 0.24,
      half * 0.05,
      half,
      half,
      half * 1.12
    );
    baseGrad.addColorStop(0.0, toRgba(mixRgb(cavityBg, perlageLight, 0.14), 1));
    baseGrad.addColorStop(0.62, toRgba(cavityBg, 1));
    baseGrad.addColorStop(1.0, toRgba(cavityEdge, 1));
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    // 2. Build reusable crisp circular perlage stamp
    var spotRadius = Math.max(6, s * 0.036);
    var stamp = createPerlageStamp(spotRadius, perlageLight, perlageDark, cavityEdge, isWarm);
    var stampHalf = stamp.width / 2;

    // 3. Stamp overlapping staggered concentric rings from outermost inward
    var ringStep = spotRadius * 1.02; // ~49% radial overlap
    var arcStep = spotRadius * 1.08;  // ~46% tangential overlap
    var maxRingRadius = Math.hypot(half, half) + spotRadius;
    var maxRings = Math.ceil(maxRingRadius / ringStep);

    for (var ring = maxRings; ring >= 1; ring--) {
      var ringR = ring * ringStep;
      var count = Math.max(6, Math.round((TWO_PI * ringR) / arcStep));
      var dTheta = TWO_PI / count;
      var phaseOffset = (ring % 2 === 1 ? 0.5 : 0) * dTheta;

      for (var i = 0; i < count; i++) {
        var theta = phaseOffset + i * dTheta;
        var x = half + Math.cos(theta) * ringR;
        var y = half + Math.sin(theta) * ringR;

        // Skip spots completely outside the canvas bounds
        if (
          x + stampHalf < 0 || x - stampHalf > s ||
          y + stampHalf < 0 || y - stampHalf > s
        ) {
          continue;
        }

        // Gentle studio directional lighting modulation (brighter top-left)
        var nx = (x - half) / half;
        var ny = (y - half) / half;
        var lightProj = nx * KEY_LIGHT_X + ny * KEY_LIGHT_Y;
        ctx.globalAlpha = clamp(0.84 + lightProj * 0.14, 0.68, 0.98);
        ctx.drawImage(stamp, x - stampHalf, y - stampHalf);
      }
    }

    // Center rosette stamp
    ctx.globalAlpha = 0.92;
    ctx.drawImage(stamp, half - stampHalf, half - stampHalf);
    ctx.globalAlpha = 1;

    // 4. Subtle unifying directional studio sheen across the plate
    var sheenGrad = ctx.createLinearGradient(0, 0, s, s);
    sheenGrad.addColorStop(0.0, toRgba(liftRgb(perlageLight, 0.25), 0.12));
    sheenGrad.addColorStop(0.48, 'rgba(0,0,0,0)');
    sheenGrad.addColorStop(1.0, toRgba(cavityEdge, 0.28));
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, 0, s, s);

    // 5. Recessed perimeter depth vignette inside the circular cavity rim
    var vignette = ctx.createRadialGradient(half, half, half * 0.66, half, half, half);
    vignette.addColorStop(0.0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.76, toRgba(cavityEdge, 0.16));
    vignette.addColorStop(1.0, toRgba(cavityEdge, 0.52));
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, s, s);

    return canvas;
  }

  /* ------------------------------------------------------------------------ *
   * 2. Côtes de Genève (Geneva Stripes)
   * ------------------------------------------------------------------------ */

  /**
   * Generate an offscreen canvas featuring authentic vertical Côtes de Genève
   * ribbons (~18px at 380px) with asymmetric cross-ribbon metallic gradients
   * and repeating curved horizontal micro-machining arcs inside each stripe.
   *
   * @param {object} theme
   * @param {number} [size=380]
   * @returns {HTMLCanvasElement}
   */
  function createGenevaStripesCanvas(theme, size) {
    var t = resolveTheme(theme);
    var s = sanitizeSize(size, DEFAULT_SIZES.genevaStripes);
    var canvas = createOffscreenCanvas(s);
    var ctx = canvas.getContext('2d');

    var baseRgb = parseColor(dialToken(t, 'bridgeBase'));
    var lightRgb = parseColor(dialToken(t, 'bridgeStripeLight'));
    var darkRgb = parseColor(dialToken(t, 'bridgeStripeDark'));
    var isLightBridge = luminance(baseRgb) > 0.42 || Boolean(t.isLightDial);

    var highlightTarget = isLightBridge
      ? { r: 255, g: 250, b: 234 }
      : { r: 235, g: 244, b: 255 };
    var crestRgb = liftRgb(lightRgb, isLightBridge ? 0.22 : 0.16, highlightTarget);
    var shoulderRgb = mixRgb(baseRgb, lightRgb, 0.48);
    var seamDarkRgb = shadeRgb(darkRgb, isLightBridge ? 0.26 : 0.34);

    // Fill clean base substrate
    ctx.fillStyle = toRgba(baseRgb, 1);
    ctx.fillRect(0, 0, s, s);

    // Proportioned ribbon width (~18px at default 380px) aligned symmetrically to center
    var stripeW = Math.max(10, Math.round(s * (18 / 380)));
    var half = s / 2;
    var firstX = half - Math.ceil(half / stripeW) * stripeW;

    // Curved micro-machining arc geometry
    var arcRadius = stripeW * 1.18;
    var halfChord = stripeW * 0.56;
    var halfAngle = Math.asin(Math.min(0.92, halfChord / arcRadius));
    var startArcA = Math.PI * 0.5 - halfAngle;
    var endArcA = Math.PI * 0.5 + halfAngle;
    var arcStep = Math.max(2.5, stripeW * 0.175);

    var stripeIndex = 0;
    for (var x0 = firstX; x0 < s; x0 += stripeW) {
      var x1 = x0 + stripeW;
      var xMid = x0 + stripeW * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, stripeW, s);
      ctx.clip();

      // A. Asymmetric cross-ribbon metallic sheen (luminous left-center crest -> deep right trough)
      var ribbonGrad = ctx.createLinearGradient(x0, 0, x1, 0);
      ribbonGrad.addColorStop(0.00, toRgba(seamDarkRgb, 1));
      ribbonGrad.addColorStop(0.06, toRgba(shoulderRgb, 1));
      ribbonGrad.addColorStop(0.24, toRgba(crestRgb, 1));
      ribbonGrad.addColorStop(0.44, toRgba(lightRgb, 1));
      ribbonGrad.addColorStop(0.72, toRgba(baseRgb, 1));
      ribbonGrad.addColorStop(0.94, toRgba(darkRgb, 1));
      ribbonGrad.addColorStop(1.00, toRgba(seamDarkRgb, 1));
      ctx.fillStyle = ribbonGrad;
      ctx.fillRect(x0, 0, stripeW, s);

      // B. Repeating curved horizontal micro-machining arcs inside the stripe
      var yStart = -stripeW + (stripeIndex % 2) * (arcStep * 0.5);
      var yEnd = s + stripeW;

      // Horizontal taper gradient so arcs gleam brightest over the metallic crest
      var hiArcGrad = ctx.createLinearGradient(x0, 0, x1, 0);
      var hiPeakAlpha = isLightBridge ? 0.34 : 0.25;
      hiArcGrad.addColorStop(0.00, toRgba(crestRgb, 0.04));
      hiArcGrad.addColorStop(0.24, toRgba(crestRgb, hiPeakAlpha));
      hiArcGrad.addColorStop(0.55, toRgba(lightRgb, hiPeakAlpha * 0.62));
      hiArcGrad.addColorStop(1.00, toRgba(lightRgb, 0.04));

      var shArcGrad = ctx.createLinearGradient(x0, 0, x1, 0);
      var shPeakAlpha = isLightBridge ? 0.22 : 0.30;
      shArcGrad.addColorStop(0.00, toRgba(seamDarkRgb, shPeakAlpha * 0.55));
      shArcGrad.addColorStop(0.32, toRgba(seamDarkRgb, shPeakAlpha * 0.50));
      shArcGrad.addColorStop(0.76, toRgba(seamDarkRgb, shPeakAlpha));
      shArcGrad.addColorStop(1.00, toRgba(seamDarkRgb, shPeakAlpha * 0.55));

      ctx.lineWidth = Math.max(0.7, stripeW * 0.044);

      // Batched highlight micro-arcs
      ctx.strokeStyle = hiArcGrad;
      ctx.beginPath();
      for (var y = yStart; y <= yEnd; y += arcStep) {
        var cyArc = y - arcRadius;
        ctx.moveTo(
          xMid + Math.cos(startArcA) * arcRadius,
          cyArc + Math.sin(startArcA) * arcRadius
        );
        ctx.arc(xMid, cyArc, arcRadius, startArcA, endArcA);
      }
      ctx.stroke();

      // Batched recessed shadow micro-arcs offset slightly below highlight arcs
      var shadowOffset = arcStep * 0.34;
      ctx.strokeStyle = shArcGrad;
      ctx.beginPath();
      for (var y2 = yStart + shadowOffset; y2 <= yEnd + shadowOffset; y2 += arcStep) {
        var cyArc2 = y2 - arcRadius;
        ctx.moveTo(
          xMid + Math.cos(startArcA) * arcRadius,
          cyArc2 + Math.sin(startArcA) * arcRadius
        );
        ctx.arc(xMid, cyArc2, arcRadius, startArcA, endArcA);
      }
      ctx.stroke();

      // C. Crisp razor-thin machined boundary lip between adjacent ribbons
      ctx.fillStyle = toRgba(crestRgb, isLightBridge ? 0.24 : 0.14);
      ctx.fillRect(x0 + 0.5, 0, 0.75, s);

      ctx.fillStyle = toRgba(seamDarkRgb, isLightBridge ? 0.28 : 0.36);
      ctx.fillRect(x1 - 0.85, 0, 0.85, s);

      ctx.restore();
      stripeIndex++;
    }

    // D. Broad studio metallic lighting sweep unifying all ribbons
    var macroSheen = ctx.createLinearGradient(0, 0, s, s);
    macroSheen.addColorStop(0.0, toRgba(crestRgb, isLightBridge ? 0.15 : 0.11));
    macroSheen.addColorStop(0.46, 'rgba(255,255,255,0)');
    macroSheen.addColorStop(1.0, toRgba(seamDarkRgb, isLightBridge ? 0.16 : 0.22));
    ctx.fillStyle = macroSheen;
    ctx.fillRect(0, 0, s, s);

    return canvas;
  }

  /* ------------------------------------------------------------------------ *
   * 3. Anisotropic Circular Satin-Brushed Bezel Sheen Overlay (Transparent)
   * ------------------------------------------------------------------------ */

  /**
   * Generate a transparent-background circular satin-brushed metallic sheen
   * overlay (anisotropic X-cone reflection + ultra-fine concentric brushed
   * micro-lines) that composites photorealistically over any gold/steel bezel.
   *
   * @param {number} [size=500]
   * @returns {HTMLCanvasElement}
   */
  function createBrushedBezelCanvas(size) {
    var s = sanitizeSize(size, DEFAULT_SIZES.brushedBezel);
    var canvas = createOffscreenCanvas(s);
    var ctx = canvas.getContext('2d');
    var half = s / 2;
    var rand = createPRNG(0x42e7a11f ^ s);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half, 0, TWO_PI);
    ctx.clip();

    // 1. Signature anisotropic radial X-cone specular / absorption reflection
    //    Primary highlight cone aligned to 10:45 (-128 deg), secondary counter-cone at 4:45 (+52 deg),
    //    silky dark absorption cones at 1:45 (-38 deg) and 7:45 (+142 deg).
    fillConicDisc(ctx, half, half, half, KEY_LIGHT_ANGLE, [
      [0.000, 'rgba(255,255,255,0.44)'],
      [0.032, 'rgba(255,255,255,0.30)'],
      [0.088, 'rgba(255,255,255,0.10)'],
      [0.145, 'rgba(255,255,255,0.00)'],
      [0.195, 'rgba(8,10,14,0.14)'],
      [0.250, 'rgba(8,10,14,0.29)'],
      [0.312, 'rgba(8,10,14,0.14)'],
      [0.365, 'rgba(255,255,255,0.00)'],
      [0.425, 'rgba(255,255,255,0.12)'],
      [0.478, 'rgba(255,255,255,0.28)'],
      [0.500, 'rgba(255,255,255,0.34)'],
      [0.525, 'rgba(255,255,255,0.24)'],
      [0.585, 'rgba(255,255,255,0.07)'],
      [0.640, 'rgba(8,10,14,0.00)'],
      [0.695, 'rgba(8,10,14,0.16)'],
      [0.750, 'rgba(8,10,14,0.32)'],
      [0.812, 'rgba(8,10,14,0.16)'],
      [0.870, 'rgba(255,255,255,0.00)'],
      [0.925, 'rgba(255,255,255,0.13)'],
      [0.968, 'rgba(255,255,255,0.32)'],
      [1.000, 'rgba(255,255,255,0.44)']
    ]);

    // 2. Softly erase the central pinch singularity while leaving bezel/rehaut rings untouched
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    var centerClear = ctx.createRadialGradient(half, half, 0, half, half, half * 0.14);
    centerClear.addColorStop(0.0, 'rgba(0,0,0,1)');
    centerClear.addColorStop(0.55, 'rgba(0,0,0,0.65)');
    centerClear.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = centerClear;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.14, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 3. Ultra-fine concentric circular satin-brushed micro-lines (batched into opacity buckets)
    var rStart = half * 0.15;
    var rEnd = half - 0.5;
    var radialStep = Math.max(0.85, s / 520);

    var ringBuckets = [
      { stroke: 'rgba(255,255,255,0.022)', width: 0.55, radii: [] },
      { stroke: 'rgba(255,255,255,0.042)', width: 0.65, radii: [] },
      { stroke: 'rgba(255,255,255,0.062)', width: 0.72, radii: [] },
      { stroke: 'rgba(6,8,12,0.020)', width: 0.55, radii: [] },
      { stroke: 'rgba(6,8,12,0.038)', width: 0.68, radii: [] },
      { stroke: 'rgba(6,8,12,0.056)', width: 0.75, radii: [] }
    ];

    var arcLightLow = [];
    var arcLightHigh = [];
    var arcDark = [];

    for (var r = rStart; r <= rEnd; r += radialStep) {
      var pick = rand();
      var bucketIdx;
      if (pick < 0.24) bucketIdx = 0;
      else if (pick < 0.42) bucketIdx = 1;
      else if (pick < 0.52) bucketIdx = 2;
      else if (pick < 0.74) bucketIdx = 3;
      else if (pick < 0.90) bucketIdx = 4;
      else bucketIdx = 5;

      ringBuckets[bucketIdx].radii.push(r + (rand() - 0.5) * 0.25);

      // Directional anisotropic micro-brushed glints along specular & shadow cones
      if (rand() < 0.62) {
        var coneAxis = rand() < 0.56 ? KEY_LIGHT_ANGLE : KEY_LIGHT_ANGLE + Math.PI;
        var centerOffset = (rand() - 0.5) * 0.92;
        var halfSpan = 0.18 + rand() * 0.36;
        var a0 = coneAxis + centerOffset - halfSpan;
        var a1 = coneAxis + centerOffset + halfSpan;
        if (rand() < 0.42) {
          arcLightHigh.push([r, a0, a1]);
        } else {
          arcLightLow.push([r, a0, a1]);
        }
      }

      if (rand() < 0.48) {
        var darkAxis = rand() < 0.5 ? (KEY_LIGHT_ANGLE + Math.PI * 0.5) : (KEY_LIGHT_ANGLE - Math.PI * 0.5);
        var dOffset = (rand() - 0.5) * 0.85;
        var dSpan = 0.18 + rand() * 0.32;
        arcDark.push([r, darkAxis + dOffset - dSpan, darkAxis + dOffset + dSpan]);
      }
    }

    // Stroke full-circle brushed grooves
    for (var b = 0; b < ringBuckets.length; b++) {
      var bucket = ringBuckets[b];
      if (!bucket.radii.length) continue;
      ctx.strokeStyle = bucket.stroke;
      ctx.lineWidth = bucket.width;
      ctx.beginPath();
      for (var i = 0; i < bucket.radii.length; i++) {
        var rr = bucket.radii[i];
        ctx.moveTo(half + rr, half);
        ctx.arc(half, half, rr, 0, TWO_PI);
      }
      ctx.stroke();
    }

    // Stroke directional bright & dark brushed fiber glints
    var arcGroups = [
      { items: arcLightLow, stroke: 'rgba(255,255,255,0.068)', width: 0.60 },
      { items: arcLightHigh, stroke: 'rgba(255,255,255,0.125)', width: 0.72 },
      { items: arcDark, stroke: 'rgba(6,8,12,0.072)', width: 0.65 }
    ];
    for (var g = 0; g < arcGroups.length; g++) {
      var grp = arcGroups[g];
      if (!grp.items.length) continue;
      ctx.strokeStyle = grp.stroke;
      ctx.lineWidth = grp.width;
      ctx.beginPath();
      for (var k = 0; k < grp.items.length; k++) {
        var item = grp.items[k];
        ctx.moveTo(half + Math.cos(item[1]) * item[0], half + Math.sin(item[1]) * item[0]);
        ctx.arc(half, half, item[0], item[1], item[2]);
      }
      ctx.stroke();
    }

    ctx.restore();
    return canvas;
  }

  /* ------------------------------------------------------------------------ *
   * 4. Chapter Ring Sunburst / Vintage Guilloché Flinqué Texture
   * ------------------------------------------------------------------------ */

  /**
   * Draw dark metallic anisotropic radial sunburst + concentric chapter-ring grain.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} s
   * @param {object} palette
   */
  function drawDarkChapterSunburst(ctx, s, palette) {
    var half = s / 2;
    var rand = createPRNG(0x5a7b9c31 ^ s);

    var outerRgb = palette.outer;
    var midRgb = palette.mid;
    var innerRgb = palette.inner;

    var rayLightRgb = liftRgb(outerRgb, 0.34, { r: 238, g: 246, b: 255 });
    var rayPeakRgb = liftRgb(outerRgb, 0.52, { r: 248, g: 252, b: 255 });
    var rayShadowRgb = shadeRgb(innerRgb, 0.52);

    // 1. Rich radial base depth
    var baseGrad = ctx.createRadialGradient(half, half, half * 0.10, half, half, half);
    baseGrad.addColorStop(0.00, toRgba(innerRgb, 1));
    baseGrad.addColorStop(0.68, toRgba(innerRgb, 1));
    baseGrad.addColorStop(0.84, toRgba(midRgb, 1));
    baseGrad.addColorStop(0.95, toRgba(outerRgb, 1));
    baseGrad.addColorStop(1.00, toRgba(shadeRgb(midRgb, 0.24), 1));
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    // 2. Hue-tinted anisotropic sunburst conic reflection (Soleillage)
    fillConicDisc(ctx, half, half, half, KEY_LIGHT_ANGLE, [
      [0.000, toRgba(rayPeakRgb, 0.32)],
      [0.065, toRgba(rayLightRgb, 0.16)],
      [0.145, toRgba(midRgb, 0.00)],
      [0.250, toRgba(rayShadowRgb, 0.38)],
      [0.365, toRgba(midRgb, 0.00)],
      [0.455, toRgba(rayLightRgb, 0.14)],
      [0.500, toRgba(rayPeakRgb, 0.24)],
      [0.555, toRgba(rayLightRgb, 0.12)],
      [0.640, toRgba(midRgb, 0.00)],
      [0.750, toRgba(rayShadowRgb, 0.42)],
      [0.865, toRgba(midRgb, 0.00)],
      [0.940, toRgba(rayLightRgb, 0.18)],
      [1.000, toRgba(rayPeakRgb, 0.32)]
    ]);

    // 3. Fine radial sunburst light rays modulated by anisotropic lighting lobes
    var rayCount = 360;
    var rIn = half * 0.14;
    var rOut = half;
    var rayBuckets = [
      { stroke: toRgba(rayPeakRgb, 0.095), width: 0.72, rays: [] },
      { stroke: toRgba(rayLightRgb, 0.055), width: 0.62, rays: [] },
      { stroke: toRgba(rayLightRgb, 0.028), width: 0.55, rays: [] },
      { stroke: toRgba(rayShadowRgb, 0.055), width: 0.62, rays: [] },
      { stroke: toRgba(rayShadowRgb, 0.095), width: 0.70, rays: [] }
    ];

    for (var i = 0; i < rayCount; i++) {
      var theta = (i / rayCount) * TWO_PI + (rand() - 0.5) * 0.006;
      var cosDelta = Math.cos(theta - KEY_LIGHT_ANGLE);
      var lobe = cosDelta * cosDelta; // 1 along bright cones, 0 along shadow cones
      var jitter = (rand() - 0.5) * 0.38;
      var intensity = lobe + jitter;

      var bIdx;
      if (intensity > 0.84) bIdx = 0;
      else if (intensity > 0.56) bIdx = 1;
      else if (intensity > 0.34) bIdx = 2;
      else if (intensity > 0.12) bIdx = 3;
      else bIdx = 4;

      rayBuckets[bIdx].rays.push(theta);
    }

    for (var b = 0; b < rayBuckets.length; b++) {
      var bucket = rayBuckets[b];
      if (!bucket.rays.length) continue;
      ctx.strokeStyle = bucket.stroke;
      ctx.lineWidth = bucket.width;
      ctx.beginPath();
      for (var k = 0; k < bucket.rays.length; k++) {
        var ang = bucket.rays[k];
        var ca = Math.cos(ang);
        var sa = Math.sin(ang);
        ctx.moveTo(half + ca * rIn, half + sa * rIn);
        ctx.lineTo(half + ca * rOut, half + sa * rOut);
      }
      ctx.stroke();
    }

    // 4. Delicate concentric chapter-ring azurage (snailing grain)
    var grainStart = half * 0.66;
    var grainStep = Math.max(1.35, s / 300);
    ctx.lineWidth = 0.55;

    ctx.strokeStyle = toRgba(rayLightRgb, 0.036);
    ctx.beginPath();
    for (var r1 = grainStart; r1 < half - 0.5; r1 += grainStep * 2) {
      ctx.moveTo(half + r1, half);
      ctx.arc(half, half, r1, 0, TWO_PI);
    }
    ctx.stroke();

    ctx.strokeStyle = toRgba(rayShadowRgb, 0.052);
    ctx.beginPath();
    for (var r2 = grainStart + grainStep; r2 < half - 0.5; r2 += grainStep * 2) {
      ctx.moveTo(half + r2, half);
      ctx.arc(half, half, r2, 0, TWO_PI);
    }
    ctx.stroke();
  }

  /**
   * Draw warm Grand Feu ivory / champagne circular Guilloché Flinqué ripple
   * texture with delicate translucent sunburst glaze & concentric grain.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} s
   * @param {object} palette
   */
  function drawLightGuillocheChapter(ctx, s, palette) {
    var half = s / 2;
    var rand = createPRNG(0x9f1e4c27 ^ s);

    var outerRgb = palette.outer;
    var midRgb = palette.mid;
    var innerRgb = palette.inner;
    var borderRgb = palette.border;

    var warmHighlight = { r: 255, g: 253, b: 245 };
    var warmEngrave = mixRgb(borderRgb, { r: 94, g: 68, b: 34 }, 0.45);
    var warmShadow = mixRgb(innerRgb, { r: 112, g: 84, b: 44 }, 0.42);

    // 1. Warm Grand Feu ivory enamel base radial gradient
    var baseGrad = ctx.createRadialGradient(
      half + KEY_LIGHT_X * half * 0.18,
      half + KEY_LIGHT_Y * half * 0.18,
      half * 0.08,
      half,
      half,
      half
    );
    baseGrad.addColorStop(0.00, toRgba(innerRgb, 1));
    baseGrad.addColorStop(0.60, toRgba(midRgb, 1));
    baseGrad.addColorStop(0.86, toRgba(outerRgb, 1));
    baseGrad.addColorStop(0.96, toRgba(midRgb, 1));
    baseGrad.addColorStop(1.00, toRgba(mixRgb(innerRgb, borderRgb, 0.24), 1));
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, s, s);

    // 2. Subtle rose-engine circular Guilloché Flinqué wave-ripple engraving
    //    84 harmonic waves (7 per hour) with alternating phase creates refined
    //    braided barleycorn / flinqué ripples that catch light softly.
    var waveCount = 84;
    var samplesPerWave = 6;
    var totalSamples = waveCount * samplesPerWave;
    var dTheta = TWO_PI / totalSamples;
    var ringStep = Math.max(2.5, s * 0.0068);
    var rInnerGuilloche = half * 0.16;
    var rOuterGuilloche = half * 0.99;

    // Precompute unit trig & wave table for smooth, fast dual-pass relief drawing
    var cosTable = new Float32Array(totalSamples);
    var sinTable = new Float32Array(totalSamples);
    var waveSinTable = new Float32Array(totalSamples);
    for (var i = 0; i < totalSamples; i++) {
      var th = i * dTheta;
      cosTable[i] = Math.cos(th);
      sinTable[i] = Math.sin(th);
      waveSinTable[i] = Math.sin(waveCount * th);
    }

    var strokeRelief = function (offsetX, offsetY, strokeStyle, lineWidth) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      var ringIdx = 0;
      for (var rBase = rInnerGuilloche; rBase <= rOuterGuilloche; rBase += ringStep) {
        var phaseSign = (ringIdx & 1) === 0 ? 1 : -1;
        var amp = clamp(rBase * 0.0082, 0.42, 1.62);
        for (var j = 0; j <= totalSamples; j++) {
          var idx = j === totalSamples ? 0 : j;
          var rr = rBase + phaseSign * amp * waveSinTable[idx];
          var px = half + offsetX + cosTable[idx] * rr;
          var py = half + offsetY + sinTable[idx] * rr;
          if (j === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        ringIdx++;
      }
      ctx.stroke();
    };

    // Engraved warm-sepia groove pass + lifted cream-ivory relief highlight pass
    strokeRelief(0.35, 0.40, toRgba(warmEngrave, 0.155), 0.78);
    strokeRelief(-0.35, -0.38, toRgba(warmHighlight, 0.38), 0.68);

    // 3. Translucent Flinqué sunburst glaze over the guilloché relief
    fillConicDisc(ctx, half, half, half, KEY_LIGHT_ANGLE, [
      [0.000, toRgba(warmHighlight, 0.28)],
      [0.080, toRgba(warmHighlight, 0.10)],
      [0.160, toRgba(outerRgb, 0.00)],
      [0.250, toRgba(warmShadow, 0.15)],
      [0.360, toRgba(outerRgb, 0.00)],
      [0.455, toRgba(warmHighlight, 0.09)],
      [0.500, toRgba(warmHighlight, 0.20)],
      [0.560, toRgba(warmHighlight, 0.07)],
      [0.645, toRgba(outerRgb, 0.00)],
      [0.750, toRgba(warmShadow, 0.17)],
      [0.865, toRgba(outerRgb, 0.00)],
      [0.935, toRgba(warmHighlight, 0.12)],
      [1.000, toRgba(warmHighlight, 0.28)]
    ]);

    // 4. Whisper-fine warm sunburst rays for subtle silk luster
    var rayCount = 288;
    var rInRay = half * 0.18;
    var lightRays = [];
    var warmRays = [];
    for (var m = 0; m < rayCount; m++) {
      var ang = (m / rayCount) * TWO_PI + (rand() - 0.5) * 0.006;
      var cDelta = Math.cos(ang - KEY_LIGHT_ANGLE);
      if (cDelta * cDelta + (rand() - 0.5) * 0.35 > 0.55) {
        lightRays.push(ang);
      } else if (rand() < 0.55) {
        warmRays.push(ang);
      }
    }

    ctx.lineWidth = 0.58;
    ctx.strokeStyle = toRgba(warmHighlight, 0.085);
    ctx.beginPath();
    for (var p = 0; p < lightRays.length; p++) {
      var aL = lightRays[p];
      ctx.moveTo(half + Math.cos(aL) * rInRay, half + Math.sin(aL) * rInRay);
      ctx.lineTo(half + Math.cos(aL) * half, half + Math.sin(aL) * half);
    }
    ctx.stroke();

    ctx.strokeStyle = toRgba(warmEngrave, 0.036);
    ctx.beginPath();
    for (var q = 0; q < warmRays.length; q++) {
      var aW = warmRays[q];
      ctx.moveTo(half + Math.cos(aW) * rInRay, half + Math.sin(aW) * rInRay);
      ctx.lineTo(half + Math.cos(aW) * half, half + Math.sin(aW) * half);
    }
    ctx.stroke();

    // 5. Delicate concentric chapter-ring satin grain & warm enamel studio depth
    var grainStep = Math.max(1.5, s / 270);
    ctx.strokeStyle = toRgba(warmEngrave, 0.042);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (var rg = half * 0.74; rg < half - 0.5; rg += grainStep) {
      ctx.moveTo(half + rg, half);
      ctx.arc(half, half, rg, 0, TWO_PI);
    }
    ctx.stroke();

    var enamelSweep = ctx.createLinearGradient(0, 0, s, s);
    enamelSweep.addColorStop(0.0, toRgba(warmHighlight, 0.16));
    enamelSweep.addColorStop(0.5, 'rgba(255,252,244,0)');
    enamelSweep.addColorStop(1.0, toRgba(warmShadow, 0.14));
    ctx.fillStyle = enamelSweep;
    ctx.fillRect(0, 0, s, s);
  }

  /**
   * Generate an offscreen canvas with fine anisotropic radial sunburst light rays
   * and delicate concentric chapter-ring grain (or circular Guilloché Flinqué
   * ripple texture with warm cream depth for light/ivory dials).
   *
   * @param {object} theme
   * @param {number} [size=440]
   * @returns {HTMLCanvasElement}
   */
  function createChapterSunburstCanvas(theme, size) {
    var t = resolveTheme(theme);
    var s = sanitizeSize(size, DEFAULT_SIZES.chapterSunburst);
    var canvas = createOffscreenCanvas(s);
    var ctx = canvas.getContext('2d');
    var half = s / 2;

    var palette = {
      outer: parseColor(dialToken(t, 'chapterOuter')),
      mid: parseColor(dialToken(t, 'chapterMid')),
      inner: parseColor(dialToken(t, 'chapterInner')),
      border: parseColor(dialToken(t, 'chapterBorder'))
    };

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half, 0, TWO_PI);
    ctx.clip();

    if (t.isLightDial || t.id === 'ivory-vintage') {
      drawLightGuillocheChapter(ctx, s, palette);
    } else {
      drawDarkChapterSunburst(ctx, s, palette);
    }

    ctx.restore();
    return canvas;
  }

  /* ------------------------------------------------------------------------ *
   * 5. Theme Texture Cache Management
   * ------------------------------------------------------------------------ */

  /**
   * Retrieve (and lazily generate/cache) the complete texture bundle for a theme:
   * `{ perlage, genevaStripes, brushedBezel, chapterSunburst }`.
   * Reuses `brushedBezel` across all themes for zero 60fps overhead.
   *
   * @param {object|string} theme
   * @returns {{
   *   perlage: HTMLCanvasElement,
   *   genevaStripes: HTMLCanvasElement,
   *   brushedBezel: HTMLCanvasElement,
   *   chapterSunburst: HTMLCanvasElement
   * }}
   */
  function getThemeTextures(theme) {
    var t = resolveTheme(theme);
    var key = typeof t.id === 'string' && t.id.length > 0 ? t.id : 'default';

    if (Object.prototype.hasOwnProperty.call(themeCache, key)) {
      return themeCache[key];
    }

    if (!sharedBrushedBezel) {
      sharedBrushedBezel = createBrushedBezelCanvas(DEFAULT_SIZES.brushedBezel);
    }

    var bundle = {
      perlage: createPerlageCanvas(t, DEFAULT_SIZES.perlage),
      genevaStripes: createGenevaStripesCanvas(t, DEFAULT_SIZES.genevaStripes),
      brushedBezel: sharedBrushedBezel,
      chapterSunburst: createChapterSunburstCanvas(t, DEFAULT_SIZES.chapterSunburst)
    };

    themeCache[key] = bundle;
    return bundle;
  }

  /**
   * Clear all cached offscreen textures (both per-theme and shared bezel).
   */
  function clearCache() {
    themeCache = Object.create(null);
    sharedBrushedBezel = null;
  }

  /* ------------------------------------------------------------------------ *
   * Public API Export
   * ------------------------------------------------------------------------ */

  WatchApp.Textures = {
    DEFAULT_SIZES: DEFAULT_SIZES,
    createPerlageCanvas: createPerlageCanvas,
    createGenevaStripesCanvas: createGenevaStripesCanvas,
    createBrushedBezelCanvas: createBrushedBezelCanvas,
    createChapterSunburstCanvas: createChapterSunburstCanvas,
    getThemeTextures: getThemeTextures,
    clearCache: clearCache
  };
})(window);
