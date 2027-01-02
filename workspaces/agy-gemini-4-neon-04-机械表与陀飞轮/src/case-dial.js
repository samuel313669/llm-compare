/**
 * Luxury Openworked Tourbillon Mechanical Watch Simulator
 * Haute-Horlogerie Case, Lugs, Bezel, Rehaut, Chapter Ring, Polar Indices,
 * Openworked Skeleton Bridges, Fluted Winding Crown, Date Aperture,
 * Retrograde Power Reserve & Super-LumiNova Emission Renderer.
 *
 * Pure vanilla JS IIFE attaching `WatchApp.CaseDial` onto `window.WatchApp`.
 * Canonical coordinate system: center (0, 0), logical half-extent 310 ([-310, 310]).
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var HALF_PI = Math.PI * 0.5;
  var DEG_TO_RAD = Math.PI / 180;

  // Fixed studio key-light unit vector (top-left, ~10:30 direction)
  var LIGHT_X = -0.70710678;
  var LIGHT_Y = -0.70710678;

  // Canonical watch geometry layout (aligned 100% with gears.js & tourbillon.js)
  var LAYOUT = Object.freeze({
    viewRadius: 310,
    caseRadius: 236,
    bezelOuter: 234,
    bezelInner: 210,
    rehautInner: 202,
    chapterInner: 174,
    tourbillon: Object.freeze({ cx: 0, cy: 102, apertureRadius: 54 }),
    dateWindow: Object.freeze({ cx: 124, cy: 0, width: 38, height: 26, framePad: 4 }),
    powerReserve: Object.freeze({
      cx: -96,
      cy: -54,
      radius: 37,
      startAngle: (-152 * Math.PI) / 180,
      endAngle: (-22 * Math.PI) / 180
    }),
    crown: Object.freeze({ cx: 248, cy: 0, width: 22, height: 50 })
  });

  // Exact movement arbor anchors matching WatchApp.GearTrain defaults
  var BARREL_CENTER = { x: 26.46, y: -92.28, clearR: 61.0 };

  // Pattern cache per CanvasRenderingContext2D to avoid per-frame allocations
  var patternCacheByCtx = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  // Cached Path2D geometry for skeleton bridges
  var cachedBridgePaths = null;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // =========================================================================
  // Polar Layout (60 Minute Ticks + 12 Applied Hour Indices)
  // =========================================================================

  function buildPolarLayout() {
    var minuteTicks = new Array(60);
    for (var i = 0; i < 60; i++) {
      var mAngle = (i / 60) * TWO_PI - HALF_PI;
      var mCos = Math.cos(mAngle);
      var mSin = Math.sin(mAngle);
      var isFiveMin = i % 5 === 0;
      var mInner = isFiveMin ? 191 : 194;
      var mOuter = 200;
      minuteTicks[i] = Object.freeze({
        index: i,
        angleRad: mAngle,
        angleDeg: i * 6,
        isFiveMin: isFiveMin,
        rInner: mInner,
        rOuter: mOuter,
        innerX: mInner * mCos,
        innerY: mInner * mSin,
        outerX: mOuter * mCos,
        outerY: mOuter * mSin
      });
    }

    var hourMarkers = new Array(12);
    for (var h = 0; h < 12; h++) {
      var hAngle = (h / 12) * TWO_PI - HALF_PI;
      var hCos = Math.cos(hAngle);
      var hSin = Math.sin(hAngle);
      var isDouble = h === 0;
      var isCompact = h === 3 || h === 6;
      var hInner = isCompact ? 179 : 172;
      var hOuter = 191;
      var hMid = (hInner + hOuter) * 0.5;
      hourMarkers[h] = Object.freeze({
        index: h,
        hour: h === 0 ? 12 : h,
        angleRad: hAngle,
        angleDeg: h * 30,
        isDouble: isDouble,
        isCompact: isCompact,
        rInner: hInner,
        rOuter: hOuter,
        innerX: hInner * hCos,
        innerY: hInner * hSin,
        outerX: hOuter * hCos,
        outerY: hOuter * hSin,
        centerX: hMid * hCos,
        centerY: hMid * hSin
      });
    }

    return Object.freeze({
      minuteTicks: Object.freeze(minuteTicks),
      hourMarkers: Object.freeze(hourMarkers)
    });
  }

  var POLAR_LAYOUT = buildPolarLayout();

  /**
   * Return the canonical strict-polar layout of all 60 minute ticks and 12 applied hour markers.
   */
  function getPolarLayout() {
    return POLAR_LAYOUT;
  }

  // =========================================================================
  // Resilient Texture Compositing Helpers (Pattern / Canvas / Wrapper / Fallback)
  // =========================================================================

  function unwrapTexture(tex) {
    if (!tex) return null;
    if (typeof CanvasPattern !== 'undefined' && tex instanceof CanvasPattern) {
      return { kind: 'pattern', value: tex };
    }
    if (typeof tex.width === 'number' && typeof tex.height === 'number' && tex.width > 0) {
      return { kind: 'image', value: tex };
    }
    if (tex.pattern && (typeof CanvasPattern === 'undefined' || tex.pattern instanceof CanvasPattern)) {
      return { kind: 'pattern', value: tex.pattern };
    }
    if (tex.canvas && typeof tex.canvas.width === 'number' && tex.canvas.width > 0) {
      return { kind: 'image', value: tex.canvas };
    }
    return null;
  }

  function getCachedRepeatPattern(ctx, img) {
    if (!patternCacheByCtx) {
      return ctx.createPattern(img, 'repeat');
    }
    var inner = patternCacheByCtx.get(ctx);
    if (!inner) {
      inner = new WeakMap();
      patternCacheByCtx.set(ctx, inner);
    }
    var pat = inner.get(img);
    if (!pat) {
      pat = ctx.createPattern(img, 'repeat');
      if (pat) {
        inner.set(img, pat);
      }
    }
    return pat;
  }

  /**
   * Apply a radial texture (brushedBezel / chapterSunburst) into the currently clipped region.
   * Returns true if a provided texture was applied, false if caller should draw procedural fallback.
   */
  function applyRadialTexture(ctx, texObj, radius, alpha) {
    var unwrapped = unwrapTexture(texObj);
    if (!unwrapped) return false;
    ctx.save();
    ctx.globalAlpha = typeof alpha === 'number' ? alpha : 1;
    if (unwrapped.kind === 'image') {
      ctx.drawImage(unwrapped.value, -radius, -radius, radius * 2, radius * 2);
    } else {
      ctx.fillStyle = unwrapped.value;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
    return true;
  }

  /**
   * Apply a surface finish texture (perlage / genevaStripes) into the currently clipped region.
   * Handles small seamless tiles via cached CanvasPattern and large plate canvases via centered drawImage.
   */
  function applySurfaceTexture(ctx, texObj, extentRadius, alpha) {
    var unwrapped = unwrapTexture(texObj);
    if (!unwrapped) return false;
    ctx.save();
    ctx.globalAlpha = typeof alpha === 'number' ? alpha : 1;
    if (unwrapped.kind === 'pattern') {
      ctx.fillStyle = unwrapped.value;
      ctx.fillRect(-extentRadius, -extentRadius, extentRadius * 2, extentRadius * 2);
    } else {
      var img = unwrapped.value;
      if (img.width <= 260 && img.height <= 260) {
        var pat = getCachedRepeatPattern(ctx, img);
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(-extentRadius, -extentRadius, extentRadius * 2, extentRadius * 2);
        } else {
          ctx.drawImage(img, -extentRadius, -extentRadius, extentRadius * 2, extentRadius * 2);
        }
      } else {
        ctx.drawImage(img, -extentRadius, -extentRadius, extentRadius * 2, extentRadius * 2);
      }
    }
    ctx.restore();
    return true;
  }

  // =========================================================================
  // Procedural Fallbacks (used only if WatchApp.Textures is absent)
  // =========================================================================

  function drawProceduralPerlage(ctx, theme, radius) {
    ctx.save();
    var step = 15;
    var swirlR = 9.5;
    ctx.lineWidth = 0.7;
    for (var y = -radius; y <= radius; y += step * 0.86) {
      var rowOffset = Math.round(y / step) % 2 === 0 ? 0 : step * 0.5;
      for (var x = -radius; x <= radius; x += step) {
        var px = x + rowOffset;
        if (px * px + y * y > (radius + swirlR) * (radius + swirlR)) continue;
        var g = ctx.createRadialGradient(px - 2.2, y - 2.2, 0.8, px, y, swirlR);
        g.addColorStop(0, theme.dial.perlageLight);
        g.addColorStop(0.55, theme.dial.perlageDark);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, y, swirlR, 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = theme.isLightDial ? 'rgba(255, 244, 214, 0.14)' : 'rgba(255, 255, 255, 0.065)';
        ctx.beginPath();
        ctx.arc(px, y, swirlR * 0.72, -Math.PI * 0.85, Math.PI * 0.15);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawProceduralGenevaStripes(ctx, theme, extent) {
    ctx.save();
    var stripeW = 16;
    for (var x = -extent - stripeW; x <= extent + stripeW; x += stripeW) {
      var g = ctx.createLinearGradient(x, 0, x + stripeW, 0);
      g.addColorStop(0, theme.dial.bridgeStripeDark);
      g.addColorStop(0.28, theme.dial.bridgeStripeLight);
      g.addColorStop(0.55, theme.dial.bridgeBase);
      g.addColorStop(0.92, theme.dial.bridgeStripeDark);
      g.addColorStop(1, theme.dial.bridgeStripeLight);
      ctx.fillStyle = g;
      ctx.fillRect(x, -extent, stripeW, extent * 2);
    }
    ctx.restore();
  }

  function drawProceduralRadialBrush(ctx, innerR, outerR, isLight) {
    ctx.save();
    ctx.lineWidth = 0.7;
    var count = 180;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * TWO_PI;
      var wave = Math.sin(a * 2 + 0.7) * 0.5 + 0.5;
      ctx.strokeStyle = isLight
        ? 'rgba(255, 252, 240, ' + (0.04 + wave * 0.09).toFixed(3) + ')'
        : 'rgba(255, 255, 255, ' + (0.03 + wave * 0.07).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // Curved Micro-Typography Helper
  // =========================================================================

  function drawCurvedText(ctx, text, radius, centerAngleRad, charStepRad, upsideDownBottom) {
    if (!text) return;
    var n = text.length;
    var totalSpan = (n - 1) * charStepRad;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < n; i++) {
      var offset = i - (n - 1) * 0.5;
      var angle = upsideDownBottom
        ? centerAngleRad - offset * charStepRad
        : centerAngleRad + offset * charStepRad;
      var x = Math.cos(angle) * radius;
      var y = Math.sin(angle) * radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(upsideDownBottom ? angle - HALF_PI : angle + HALF_PI);
      ctx.fillText(text.charAt(i), 0, 0);
      ctx.restore();
    }
    ctx.restore();
    return totalSpan;
  }

  // =========================================================================
  // Sculpted Haute-Horlogerie Lugs
  // =========================================================================

  function drawSingleLug(ctx, theme, sx, sy) {
    // sx in {-1, +1} (left/right), sy in {-1, +1} (top/bottom)
    // Drawn in canonical coordinates by mirroring cleanly via sign multipliers
    function px(x) { return sx * x; }
    function py(y) { return sy * y; }

    // Lug silhouette points extending to y = +/-284
    // Inner flank: (86, 210) -> (93, 250) -> (97, 282)
    // Tip chamfer: (97, 282) -> (101, 284) -> (116, 284) -> (120, 281)
    // Outer horn curve: (120, 281) -> cp(132, 242) -> (145, 186)
    ctx.save();

    // Soft cast shadow under lug
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 9;
    ctx.beginPath();
    ctx.moveTo(px(86), py(208));
    ctx.quadraticCurveTo(px(93), py(248), px(97), py(281));
    ctx.quadraticCurveTo(px(98), py(284), px(102), py(284));
    ctx.lineTo(px(116), py(284));
    ctx.quadraticCurveTo(px(120), py(284), px(122), py(280));
    ctx.bezierCurveTo(px(131), py(250), px(140), py(218), px(148), py(184));
    ctx.closePath();
    ctx.fillStyle = theme.case.outerEdge;
    ctx.fill();
    ctx.restore();

    // Base lug metallic body gradient tuned to light direction
    var gradX0 = sx < 0 ? px(148) : px(86);
    var gradY0 = sy < 0 ? py(284) : py(184);
    var gradX1 = sx < 0 ? px(86) : px(148);
    var gradY1 = sy < 0 ? py(184) : py(284);
    var lugGrad = ctx.createLinearGradient(gradX0, gradY0, gradX1, gradY1);
    if (sy < 0 && sx < 0) {
      // Top-left lug receives brightest studio key light
      lugGrad.addColorStop(0, theme.case.bezelHighlight);
      lugGrad.addColorStop(0.28, theme.case.lugLight);
      lugGrad.addColorStop(0.7, theme.case.lugMid);
      lugGrad.addColorStop(1, theme.case.lugDark);
    } else if (sy > 0 && sx > 0) {
      // Bottom-right lug sits deeper in shadow with warm bounce rim
      lugGrad.addColorStop(0, theme.case.lugDark);
      lugGrad.addColorStop(0.55, theme.case.lugMid);
      lugGrad.addColorStop(0.88, theme.case.lugLight);
      lugGrad.addColorStop(1, theme.case.lugDark);
    } else {
      // Top-right & bottom-left cross-lit lugs
      lugGrad.addColorStop(0, theme.case.lugLight);
      lugGrad.addColorStop(0.45, theme.case.lugMid);
      lugGrad.addColorStop(0.85, theme.case.lugDark);
      lugGrad.addColorStop(1, theme.case.lugMid);
    }

    ctx.beginPath();
    ctx.moveTo(px(86), py(208));
    ctx.quadraticCurveTo(px(93), py(248), px(97), py(281));
    ctx.quadraticCurveTo(px(98), py(284), px(102), py(284));
    ctx.lineTo(px(116), py(284));
    ctx.quadraticCurveTo(px(120), py(284), px(122), py(280));
    ctx.bezierCurveTo(px(131), py(250), px(140), py(218), px(148), py(184));
    ctx.closePath();
    ctx.fillStyle = lugGrad;
    ctx.fill();

    // Clip to lug for longitudinal brushed grain & crisp chamfer facets
    ctx.save();
    ctx.clip();

    // Longitudinal satin grain on top face
    ctx.strokeStyle = theme.isLightDial ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 0.7;
    for (var gx = 92; gx <= 142; gx += 3.2) {
      ctx.beginPath();
      ctx.moveTo(px(gx), py(184));
      ctx.lineTo(px(gx - 8), py(286));
      ctx.stroke();
    }

    // Outer polished bevel chamfer facet (catches crisp studio specular strip)
    var outerChamferGrad = ctx.createLinearGradient(px(148), py(184), px(116), py(284));
    if (sx < 0) {
      outerChamferGrad.addColorStop(0, theme.case.bezelHighlight);
      outerChamferGrad.addColorStop(0.55, theme.case.lugLight);
      outerChamferGrad.addColorStop(1, theme.case.lugMid);
    } else {
      outerChamferGrad.addColorStop(0, theme.case.lugDark);
      outerChamferGrad.addColorStop(0.55, theme.case.lugMid);
      outerChamferGrad.addColorStop(1, theme.case.lugLight);
    }
    ctx.beginPath();
    ctx.moveTo(px(148), py(184));
    ctx.bezierCurveTo(px(140), py(218), px(131), py(250), px(122), py(280));
    ctx.lineTo(px(114), py(280));
    ctx.bezierCurveTo(px(122), py(250), px(131), py(219), px(138), py(190));
    ctx.closePath();
    ctx.fillStyle = outerChamferGrad;
    ctx.fill();

    // Inner strap-side chamfer bevel
    var innerChamferGrad = ctx.createLinearGradient(px(86), py(208), px(98), py(284));
    if (sx > 0) {
      innerChamferGrad.addColorStop(0, theme.case.lugLight);
      innerChamferGrad.addColorStop(0.6, theme.case.bezelHighlight);
      innerChamferGrad.addColorStop(1, theme.case.lugMid);
    } else {
      innerChamferGrad.addColorStop(0, theme.case.lugDark);
      innerChamferGrad.addColorStop(0.6, theme.case.outerEdge);
      innerChamferGrad.addColorStop(1, theme.case.lugDark);
    }
    ctx.beginPath();
    ctx.moveTo(px(86), py(208));
    ctx.quadraticCurveTo(px(93), py(248), px(97), py(281));
    ctx.lineTo(px(103), py(281));
    ctx.quadraticCurveTo(px(99), py(248), px(92), py(210));
    ctx.closePath();
    ctx.fillStyle = innerChamferGrad;
    ctx.fill();

    // Tip end bevel cap
    ctx.fillStyle = sy < 0 ? theme.case.bezelHighlight : theme.case.outerEdge;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(px(96) < px(122) ? px(96) : px(122), sy < 0 ? py(284) : py(280), 26, 4);
    ctx.globalAlpha = 1;

    // Subtle recessed lug-to-case shadow seam where case edge meets lug
    ctx.beginPath();
    ctx.arc(0, 0, LAYOUT.caseRadius + 1.5, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.restore(); // end clip

    // Crisp outer contour hairline
    ctx.beginPath();
    ctx.moveTo(px(86), py(208));
    ctx.quadraticCurveTo(px(93), py(248), px(97), py(281));
    ctx.quadraticCurveTo(px(98), py(284), px(102), py(284));
    ctx.lineTo(px(116), py(284));
    ctx.quadraticCurveTo(px(120), py(284), px(122), py(280));
    ctx.bezierCurveTo(px(131), py(250), px(140), py(218), px(148), py(184));
    ctx.strokeStyle = theme.case.outerEdge;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // Applied Faceted Hour Marker Geometry (Shared by Daytime + Lume Passes!)
  // =========================================================================

  /**
   * Draw one diamond-cut tapered trapezoidal metallic baton in local marker frame:
   * radial axis = +X (from rInner to rOuter), tangential axis = Y (centered at yOffset).
   */
  function drawFacetedBaton(ctx, theme, angleRad, rInner, rOuter, halfWInner, halfWOuter, yOffset) {
    var cosA = Math.cos(angleRad);
    var sinA = Math.sin(angleRad);
    // Tangent unit vector pointing along +Y in rotated frame
    var tanX = -sinA;
    var tanY = cosA;

    // Dot product of tangential bevel face normals with studio key light
    var posSideDot = tanX * LIGHT_X + tanY * LIGHT_Y;
    var radDot = cosA * LIGHT_X + sinA * LIGHT_Y;

    var posSideColor = posSideDot >= 0 ? theme.markers.bezelLight : theme.markers.bezelDark;
    var negSideColor = posSideDot >= 0 ? theme.markers.bezelDark : theme.markers.bezelLight;
    var outerCapColor = radDot >= 0 ? theme.markers.bezelLight : theme.markers.bezelDark;
    var innerCapColor = radDot >= 0 ? theme.markers.bezelDark : theme.markers.bezelLight;

    var y0 = yOffset;
    var rTipIn = rInner;
    var rTipOut = rOuter;
    var rMidIn = rInner + 2.2;
    var rMidOut = rOuter - 2.0;

    ctx.save();
    ctx.rotate(angleRad);

    // 1. Cast drop shadow on chapter ring (offset fixed in world bottom-right, transformed to local)
    var shadowWorldX = 1.6;
    var shadowWorldY = 2.4;
    var sLocX = shadowWorldX * cosA + shadowWorldY * sinA;
    var sLocY = -shadowWorldX * sinA + shadowWorldY * cosA;
    ctx.save();
    ctx.translate(sLocX, sLocY);
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 - halfWInner);
    ctx.lineTo(rTipOut, y0 - halfWOuter);
    ctx.lineTo(rTipOut, y0 + halfWOuter);
    ctx.lineTo(rTipIn, y0 + halfWInner);
    ctx.closePath();
    ctx.fillStyle = theme.markers.shadowColor;
    ctx.fill();
    ctx.restore();

    // 2. Base metallic silhouette
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 - halfWInner);
    ctx.lineTo(rTipOut, y0 - halfWOuter);
    ctx.lineTo(rTipOut, y0 + halfWOuter);
    ctx.lineTo(rTipIn, y0 + halfWInner);
    ctx.closePath();
    ctx.fillStyle = theme.markers.bezelMid;
    ctx.fill();

    // 3. Negative-Y diamond facet
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 - halfWInner);
    ctx.lineTo(rTipOut, y0 - halfWOuter);
    ctx.lineTo(rMidOut, y0);
    ctx.lineTo(rMidIn, y0);
    ctx.closePath();
    ctx.fillStyle = negSideColor;
    ctx.fill();

    // 4. Positive-Y diamond facet
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 + halfWInner);
    ctx.lineTo(rTipOut, y0 + halfWOuter);
    ctx.lineTo(rMidOut, y0);
    ctx.lineTo(rMidIn, y0);
    ctx.closePath();
    ctx.fillStyle = posSideColor;
    ctx.fill();

    // 5. Inner sloped end-cap facet
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 - halfWInner);
    ctx.lineTo(rTipIn, y0 + halfWInner);
    ctx.lineTo(rMidIn, y0);
    ctx.closePath();
    ctx.fillStyle = innerCapColor;
    ctx.fill();

    // 6. Outer sloped end-cap facet
    ctx.beginPath();
    ctx.moveTo(rTipOut, y0 - halfWOuter);
    ctx.lineTo(rTipOut, y0 + halfWOuter);
    ctx.lineTo(rMidOut, y0);
    ctx.closePath();
    ctx.fillStyle = outerCapColor;
    ctx.fill();

    // 7. Crisp outer metallic outline
    ctx.beginPath();
    ctx.moveTo(rTipIn, y0 - halfWInner);
    ctx.lineTo(rTipOut, y0 - halfWOuter);
    ctx.lineTo(rTipOut, y0 + halfWOuter);
    ctx.lineTo(rTipIn, y0 + halfWInner);
    ctx.closePath();
    ctx.strokeStyle = theme.markers.bezelDark;
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // 8. Daytime Super-LumiNova inset channel
    var lumeIn = rInner + 2.3;
    var lumeOut = rOuter - 2.3;
    var lumeHalfIn = Math.max(0.75, halfWInner - 1.15);
    var lumeHalfOut = Math.max(0.95, halfWOuter - 1.35);

    ctx.beginPath();
    ctx.moveTo(lumeIn, y0 - lumeHalfIn);
    ctx.lineTo(lumeOut, y0 - lumeHalfOut);
    ctx.lineTo(lumeOut, y0 + lumeHalfOut);
    ctx.lineTo(lumeIn, y0 + lumeHalfIn);
    ctx.closePath();
    ctx.fillStyle = theme.markers.lumeDayFill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 0.45;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Trace the Super-LumiNova inset bar of a single baton (in local rotated coordinates).
   */
  function traceBatonLumePath(ctx, rInner, rOuter, halfWInner, halfWOuter, yOffset) {
    var lumeIn = rInner + 2.3;
    var lumeOut = rOuter - 2.3;
    var lumeHalfIn = Math.max(0.75, halfWInner - 1.15);
    var lumeHalfOut = Math.max(0.95, halfWOuter - 1.35);
    ctx.beginPath();
    ctx.moveTo(lumeIn, yOffset - lumeHalfIn);
    ctx.lineTo(lumeOut, yOffset - lumeHalfOut);
    ctx.lineTo(lumeOut, yOffset + lumeHalfOut);
    ctx.lineTo(lumeIn, yOffset + lumeHalfIn);
    ctx.closePath();
  }

  function getMarkerBatonSpecs(marker) {
    if (marker.isDouble) {
      return [
        { halfWInner: 1.85, halfWOuter: 2.35, yOffset: -3.5 },
        { halfWInner: 1.85, halfWOuter: 2.35, yOffset: 3.5 }
      ];
    }
    if (marker.isCompact) {
      return [{ halfWInner: 2.25, halfWOuter: 2.9, yOffset: 0 }];
    }
    return [{ halfWInner: 2.15, halfWOuter: 3.05, yOffset: 0 }];
  }

  // =========================================================================
  // 1. drawStaticBase(ctx, theme, textures)
  // =========================================================================

  function drawStaticBase(ctx, theme, textures) {
    var tex = textures || {};
    var caseR = LAYOUT.caseRadius;
    var bezelOuter = LAYOUT.bezelOuter;
    var bezelInner = LAYOUT.bezelInner;
    var rehautInner = LAYOUT.rehautInner;
    var chapterInner = LAYOUT.chapterInner;

    ctx.save();

    // -----------------------------------------------------------------------
    // A. Deep Ambient Contact Shadow beneath Case & Lugs
    // -----------------------------------------------------------------------
    var ambShadow = ctx.createRadialGradient(4, 14, caseR * 0.62, 4, 14, caseR + 46);
    ambShadow.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    ambShadow.addColorStop(0.72, 'rgba(0, 0, 0, 0.42)');
    ambShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ambShadow;
    ctx.beginPath();
    ctx.arc(4, 14, caseR + 46, 0, TWO_PI);
    ctx.fill();

    // Tighter contact shadow directly under watch case
    var contactShadow = ctx.createRadialGradient(2, 6, caseR * 0.85, 2, 6, caseR + 18);
    contactShadow.addColorStop(0, 'rgba(0, 0, 0, 0.80)');
    contactShadow.addColorStop(0.7, 'rgba(0, 0, 0, 0.32)');
    contactShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = contactShadow;
    ctx.beginPath();
    ctx.arc(2, 6, caseR + 18, 0, TWO_PI);
    ctx.fill();

    // -----------------------------------------------------------------------
    // B. Sculpted Haute-Horlogerie Curved Lugs (Top Pair & Bottom Pair)
    // -----------------------------------------------------------------------
    drawSingleLug(ctx, theme, -1, -1); // Top-left
    drawSingleLug(ctx, theme, 1, -1);  // Top-right
    drawSingleLug(ctx, theme, -1, 1);  // Bottom-left
    drawSingleLug(ctx, theme, 1, 1);   // Bottom-right

    // -----------------------------------------------------------------------
    // C. 3D Multi-Layered Round Watch Case & Stepped Bezel
    // -----------------------------------------------------------------------
    // Outer dark contour & case middle rim (r = 236)
    ctx.beginPath();
    ctx.arc(0, 0, caseR, 0, TWO_PI);
    var caseOuterGrad = ctx.createLinearGradient(-caseR, -caseR, caseR, caseR);
    caseOuterGrad.addColorStop(0, theme.case.outerLight);
    caseOuterGrad.addColorStop(0.32, theme.case.outerMid);
    caseOuterGrad.addColorStop(0.76, theme.case.outerDark);
    caseOuterGrad.addColorStop(0.94, theme.case.outerMid);
    caseOuterGrad.addColorStop(1, theme.case.outerEdge);
    ctx.fillStyle = caseOuterGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = theme.case.outerEdge;
    ctx.stroke();

    // Primary Stepped Bezel Annulus (r = 210..234)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, bezelOuter, 0, TWO_PI, false);
    ctx.arc(0, 0, bezelInner, 0, TWO_PI, true);
    ctx.closePath();

    var bezelGrad = ctx.createLinearGradient(-bezelOuter, -bezelOuter, bezelOuter, bezelOuter);
    bezelGrad.addColorStop(0.0, theme.case.bezelHighlight);
    bezelGrad.addColorStop(0.20, theme.case.bezelLight);
    bezelGrad.addColorStop(0.48, theme.case.bezelMid);
    bezelGrad.addColorStop(0.76, theme.case.bezelDark);
    bezelGrad.addColorStop(0.92, theme.case.bezelMid);
    bezelGrad.addColorStop(1.0, theme.case.bezelLight);
    ctx.fillStyle = bezelGrad;
    ctx.fill();

    // Clip to bezel annulus for anisotropic radial satin brushed texture
    ctx.clip();

    if (!applyRadialTexture(ctx, tex.brushedBezel, bezelOuter, 0.88)) {
      if (typeof ctx.createConicGradient === 'function') {
        var conic = ctx.createConicGradient(-Math.PI * 0.75, 0, 0);
        conic.addColorStop(0.0, 'rgba(255, 255, 255, 0.24)');
        conic.addColorStop(0.14, 'rgba(255, 255, 255, 0.02)');
        conic.addColorStop(0.28, 'rgba(0, 0, 0, 0.22)');
        conic.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
        conic.addColorStop(0.56, 'rgba(255, 255, 255, 0.02)');
        conic.addColorStop(0.74, 'rgba(0, 0, 0, 0.26)');
        conic.addColorStop(0.90, 'rgba(255, 255, 255, 0.12)');
        conic.addColorStop(1.0, 'rgba(255, 255, 255, 0.24)');
        ctx.fillStyle = conic;
        ctx.fillRect(-bezelOuter, -bezelOuter, bezelOuter * 2, bezelOuter * 2);
      }
      drawProceduralRadialBrush(ctx, bezelInner, bezelOuter, theme.isLightDial);
    }

    // Subtle domed curvature shading across bezel width
    var bezelDome = ctx.createRadialGradient(0, 0, bezelInner, 0, 0, bezelOuter);
    bezelDome.addColorStop(0.0, 'rgba(0, 0, 0, 0.24)');
    bezelDome.addColorStop(0.18, 'rgba(255, 255, 255, 0.14)');
    bezelDome.addColorStop(0.65, 'rgba(255, 255, 255, 0.02)');
    bezelDome.addColorStop(0.88, 'rgba(255, 255, 255, 0.18)');
    bezelDome.addColorStop(1.0, 'rgba(0, 0, 0, 0.34)');
    ctx.fillStyle = bezelDome;
    ctx.fillRect(-bezelOuter, -bezelOuter, bezelOuter * 2, bezelOuter * 2);

    ctx.restore(); // end bezel clip

    // Outer polished bezel chamfer ring (r = 232.2)
    var outerChamferStroke = ctx.createLinearGradient(-bezelOuter, -bezelOuter, bezelOuter, bezelOuter);
    outerChamferStroke.addColorStop(0, theme.case.bezelHighlight);
    outerChamferStroke.addColorStop(0.42, theme.case.bezelLight);
    outerChamferStroke.addColorStop(0.72, theme.case.bezelDark);
    outerChamferStroke.addColorStop(1, theme.case.bezelLight);
    ctx.beginPath();
    ctx.arc(0, 0, bezelOuter - 1.4, 0, TWO_PI);
    ctx.strokeStyle = outerChamferStroke;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Precision outer bezel step groove
    ctx.beginPath();
    ctx.arc(0, 0, bezelOuter - 3.3, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Inner polished bezel chamfer ring (r = 211.4, inverted light angle for realistic 3D bevel!)
    var innerChamferStroke = ctx.createLinearGradient(-bezelInner, -bezelInner, bezelInner, bezelInner);
    innerChamferStroke.addColorStop(0, theme.case.bezelDark);
    innerChamferStroke.addColorStop(0.45, theme.case.bezelMid);
    innerChamferStroke.addColorStop(0.85, theme.case.bezelHighlight);
    innerChamferStroke.addColorStop(1, theme.case.bezelLight);
    ctx.beginPath();
    ctx.arc(0, 0, bezelInner + 1.4, 0, TWO_PI);
    ctx.strokeStyle = innerChamferStroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // -----------------------------------------------------------------------
    // D. Recessed Inner Rehaut Flange (r = 202..210)
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, bezelInner, 0, TWO_PI, false);
    ctx.arc(0, 0, rehautInner, 0, TWO_PI, true);
    ctx.closePath();

    var rehautGrad = ctx.createLinearGradient(-bezelInner, -bezelInner, bezelInner, bezelInner);
    rehautGrad.addColorStop(0.0, theme.case.innerRehautDark);
    rehautGrad.addColorStop(0.46, theme.case.innerRehautLight);
    rehautGrad.addColorStop(0.82, theme.case.innerRehautLight);
    rehautGrad.addColorStop(1.0, theme.case.innerRehautDark);
    ctx.fillStyle = rehautGrad;
    ctx.fill();

    // Recessed overhang drop shadow inside bezel edge
    ctx.clip();
    ctx.beginPath();
    ctx.arc(2.5, 3.2, bezelInner + 1, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Delicate concentric rehaut micro-groove
    ctx.beginPath();
    ctx.arc(0, 0, (bezelInner + rehautInner) * 0.5, 0, TWO_PI);
    ctx.strokeStyle = theme.isLightDial ? 'rgba(60, 42, 18, 0.14)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();

    // Crisp crystal-seat hairline at r = 210
    ctx.beginPath();
    ctx.arc(0, 0, bezelInner, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // -----------------------------------------------------------------------
    // E. Recessed Circular Skeleton Mainplate Cavity (r <= 174)
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, chapterInner + 1, 0, TWO_PI);
    ctx.clip();

    // Deep recessed base fill
    var cavityGrad = ctx.createRadialGradient(-28, -28, 12, 0, 0, chapterInner + 2);
    cavityGrad.addColorStop(0, theme.dial.cavityBg);
    cavityGrad.addColorStop(0.78, theme.dial.cavityBg);
    cavityGrad.addColorStop(1, theme.dial.cavityEdge);
    ctx.fillStyle = cavityGrad;
    ctx.fillRect(-chapterInner - 2, -chapterInner - 2, (chapterInner + 2) * 2, (chapterInner + 2) * 2);

    // Circular engine-turning (Perlage) finish
    if (!applySurfaceTexture(ctx, tex.perlage, chapterInner + 2, 0.90)) {
      drawProceduralPerlage(ctx, theme, chapterInner + 2);
    }

    // Subtle machined sub-plate circular recesses behind Mainspring Barrel, Center & Gears
    var recesses = [
      { x: 26.46, y: -92.28, r: 58.5, depth: 0.42 }, // Mainspring barrel pocket
      { x: 0, y: 0, r: 46.5, depth: 0.34 },          // Center wheel pocket
      { x: 97.98, y: -54.25, r: 31.5, depth: 0.30 }, // Winding wheel pocket
      { x: -62.35, y: 36.0, r: 34.5, depth: 0.30 },  // Third wheel pocket
      { x: 57.16, y: 33.0, r: 28.5, depth: 0.30 }    // Fifth wheel pocket
    ];
    for (var ri = 0; ri < recesses.length; ri++) {
      var rec = recesses[ri];
      var recGrad = ctx.createRadialGradient(rec.x - 4, rec.y - 4, rec.r * 0.2, rec.x, rec.y, rec.r);
      recGrad.addColorStop(0, 'rgba(0, 0, 0, ' + (rec.depth * 0.45).toFixed(2) + ')');
      recGrad.addColorStop(0.84, 'rgba(0, 0, 0, ' + rec.depth.toFixed(2) + ')');
      recGrad.addColorStop(1, 'rgba(0, 0, 0, ' + (rec.depth * 1.15).toFixed(2) + ')');
      ctx.fillStyle = recGrad;
      ctx.beginPath();
      ctx.arc(rec.x, rec.y, rec.r, 0, TWO_PI);
      ctx.fill();

      // Fine milled pocket chamfer highlight on bottom-right edge
      ctx.beginPath();
      ctx.arc(rec.x, rec.y, rec.r, 0.15, Math.PI * 0.72);
      ctx.strokeStyle = theme.isLightDial ? 'rgba(255, 240, 200, 0.18)' : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    // Deep recessed 6 o'clock Tourbillon Well (cx=0, cy=102, r=54)
    var tb = LAYOUT.tourbillon;
    var tbWellGrad = ctx.createRadialGradient(tb.cx, tb.cy, 8, tb.cx, tb.cy, tb.apertureRadius);
    tbWellGrad.addColorStop(0, theme.tourbillon.apertureBg);
    tbWellGrad.addColorStop(0.82, theme.tourbillon.apertureBg);
    tbWellGrad.addColorStop(1, 'rgba(0, 0, 0, 0.94)');
    ctx.fillStyle = tbWellGrad;
    ctx.beginPath();
    ctx.arc(tb.cx, tb.cy, tb.apertureRadius, 0, TWO_PI);
    ctx.fill();

    // Subtle beveled seat rim around the tourbillon well
    var tbSeatGrad = ctx.createLinearGradient(
      tb.cx - tb.apertureRadius,
      tb.cy - tb.apertureRadius,
      tb.cx + tb.apertureRadius,
      tb.cy + tb.apertureRadius
    );
    tbSeatGrad.addColorStop(0, theme.tourbillon.apertureRimDark);
    tbSeatGrad.addColorStop(0.5, theme.dial.chapterBorder);
    tbSeatGrad.addColorStop(1, theme.tourbillon.apertureRimLight);
    ctx.beginPath();
    ctx.arc(tb.cx, tb.cy, tb.apertureRadius + 1.2, 0, TWO_PI);
    ctx.strokeStyle = tbSeatGrad;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Deep Radial Inner Ambient Occlusion under the chapter ring shelf
    var innerAO = ctx.createRadialGradient(0, 0, chapterInner - 26, 0, 0, chapterInner + 1);
    innerAO.addColorStop(0, 'rgba(0, 0, 0, 0)');
    innerAO.addColorStop(0.62, 'rgba(0, 0, 0, 0.28)');
    innerAO.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
    ctx.fillStyle = innerAO;
    ctx.fillRect(-chapterInner - 2, -chapterInner - 2, (chapterInner + 2) * 2, (chapterInner + 2) * 2);

    // Directional top-left inner wall cast shadow onto mainplate
    ctx.beginPath();
    ctx.arc(3.5, 4.5, chapterInner + 2, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 9;
    ctx.stroke();

    ctx.restore(); // end cavity clip

    // -----------------------------------------------------------------------
    // F. Chapter Ring (r = 174..202) with Sunburst, Minute Railway & Typography
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, rehautInner, 0, TWO_PI, false);
    ctx.arc(0, 0, chapterInner, 0, TWO_PI, true);
    ctx.closePath();

    var chapGrad = ctx.createRadialGradient(-30, -30, chapterInner * 0.7, 0, 0, rehautInner);
    chapGrad.addColorStop(0.0, theme.dial.chapterInner);
    chapGrad.addColorStop(0.55, theme.dial.chapterMid);
    chapGrad.addColorStop(1.0, theme.dial.chapterOuter);
    ctx.fillStyle = chapGrad;
    ctx.fill();

    ctx.clip();

    // Sunburst / Guilloche Flinque chapter texture (full fidelity from WatchApp.Textures)
    if (!applyRadialTexture(ctx, tex.chapterSunburst, rehautInner, 0.96)) {
      drawProceduralRadialBrush(ctx, chapterInner, rehautInner, theme.isLightDial);
    }

    // Subtle studio cross-sheen across chapter ring
    var chapSheen = ctx.createLinearGradient(-rehautInner, -rehautInner, rehautInner, rehautInner);
    chapSheen.addColorStop(0, theme.isLightDial ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.11)');
    chapSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    chapSheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = chapSheen;
    ctx.fillRect(-rehautInner, -rehautInner, rehautInner * 2, rehautInner * 2);

    // Soft outer rim shadow where rehaut meets chapter ring
    ctx.beginPath();
    ctx.arc(1.5, 2.0, rehautInner + 0.5, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.restore(); // end chapter clip

    // Outer chapter metallic bevel hairline (r = 202)
    var outerChapRim = ctx.createLinearGradient(-rehautInner, -rehautInner, rehautInner, rehautInner);
    outerChapRim.addColorStop(0, theme.dial.bridgeBevelDark);
    outerChapRim.addColorStop(0.5, theme.dial.chapterBorder);
    outerChapRim.addColorStop(1, theme.dial.bridgeBevelLight);
    ctx.beginPath();
    ctx.arc(0, 0, rehautInner, 0, TWO_PI);
    ctx.strokeStyle = outerChapRim;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Inner stepped metallic chapter ring bezel framing the skeleton cavity (r = 174)
    var innerChapRim = ctx.createLinearGradient(-chapterInner, -chapterInner, chapterInner, chapterInner);
    innerChapRim.addColorStop(0, theme.dial.bridgeBevelLight);
    innerChapRim.addColorStop(0.45, theme.dial.chapterBorder);
    innerChapRim.addColorStop(0.85, theme.dial.bridgeBevelDark);
    innerChapRim.addColorStop(1, theme.dial.chapterBorder);
    ctx.beginPath();
    ctx.arc(0, 0, chapterInner, 0, TWO_PI);
    ctx.strokeStyle = innerChapRim;
    ctx.lineWidth = 2.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, chapterInner + 1.6, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // -----------------------------------------------------------------------
    // G. Precision Minute Railway & All 60 Strictly Polar Minute Ticks
    // -----------------------------------------------------------------------
    // Outer & inner hairline railway tracks
    ctx.save();
    ctx.strokeStyle = theme.dial.minuteTick;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.arc(0, 0, 200.4, 0, TWO_PI);
    ctx.stroke();

    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.arc(0, 0, 193.8, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // Draw all 60 minute ticks strictly from POLAR_LAYOUT
    var ticks = POLAR_LAYOUT.minuteTicks;
    ctx.save();
    ctx.lineCap = 'butt';
    for (var ti = 0; ti < ticks.length; ti++) {
      var tk = ticks[ti];
      ctx.beginPath();
      ctx.moveTo(tk.innerX, tk.innerY);
      ctx.lineTo(tk.outerX, tk.outerY);
      if (tk.isFiveMin) {
        ctx.strokeStyle = theme.dial.fiveMinTick;
        ctx.lineWidth = 1.75;
      } else {
        ctx.strokeStyle = theme.dial.minuteTick;
        ctx.lineWidth = 0.95;
      }
      ctx.stroke();
    }
    ctx.restore();

    // Crisp five-minute Arabic numerals on the sloped rehaut (r = 206, zero tick overlap)
    var fiveMinLabels = ['60', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
    ctx.save();
    ctx.fillStyle = theme.dial.numeralColor;
    ctx.font = '600 6.3px "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var numR = 206;
    for (var ni = 0; ni < 12; ni++) {
      var nAngle = (ni / 12) * TWO_PI - HALF_PI;
      var nx = Math.cos(nAngle) * numR;
      var ny = Math.sin(nAngle) * numR;
      var isBottomHalf = ni >= 4 && ni <= 8;
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(isBottomHalf ? nAngle - HALF_PI : nAngle + HALF_PI);
      ctx.globalAlpha = ni % 3 === 0 ? 0.94 : 0.72;
      ctx.fillText(fiveMinLabels[ni], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // -----------------------------------------------------------------------
    // H. Curved Micro-Typography on Chapter Ring (Zero Marker Collision)
    // -----------------------------------------------------------------------
    ctx.save();
    // Upper arc flanking 12 o'clock: AURELIUS (-105.5 deg) & GENEVE (-74.5 deg)
    ctx.fillStyle = theme.dial.brandColor;
    ctx.font = '600 6.6px "Cinzel", "Didot", "Bodoni MT", "Times New Roman", Georgia, serif';
    drawCurvedText(ctx, 'AURELIUS', 181.8, -105.5 * DEG_TO_RAD, 0.030, false);
    drawCurvedText(ctx, 'GENÈVE', 181.8, -74.5 * DEG_TO_RAD, 0.032, false);

    // Subtle decorative gold/steel diamond dots separating brand & city from 12/11/1 markers
    var dotAngles = [-115.6 * DEG_TO_RAD, -95.4 * DEG_TO_RAD, -84.6 * DEG_TO_RAD, -64.4 * DEG_TO_RAD];
    ctx.fillStyle = theme.dial.chapterBorder;
    for (var di = 0; di < dotAngles.length; di++) {
      ctx.beginPath();
      ctx.arc(Math.cos(dotAngles[di]) * 181.8, Math.sin(dotAngles[di]) * 181.8, 0.95, 0, TWO_PI);
      ctx.fill();
    }

    // Lower arc flanking 6 o'clock: CHRONOMETRE (+106.5 deg) & TOURBILLON (+73.5 deg)
    ctx.fillStyle = theme.dial.subtextColor;
    ctx.font = '600 5.2px "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    drawCurvedText(ctx, 'CHRONOMÈTRE', 182.2, 106.8 * DEG_TO_RAD, 0.0228, true);
    drawCurvedText(ctx, 'TOURBILLON', 182.2, 73.2 * DEG_TO_RAD, 0.0238, true);

    // Subtle SWISS MADE micro-signature cleanly seated inside r=189.2 (zero overlap with minute ticks r>=194)
    ctx.fillStyle = theme.dial.swissColor;
    ctx.font = '600 4.0px "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    drawCurvedText(ctx, 'SWISS', 189.2, 94.8 * DEG_TO_RAD, 0.0145, true);
    drawCurvedText(ctx, 'MADE', 189.2, 85.2 * DEG_TO_RAD, 0.0145, true);
    ctx.restore();

    // -----------------------------------------------------------------------
    // I. All 12 Applied Multi-Faceted Metallic Hour Indices & Cardinal Pips
    // -----------------------------------------------------------------------
    var markers = POLAR_LAYOUT.hourMarkers;
    for (var mi = 0; mi < markers.length; mi++) {
      var m = markers[mi];
      var specs = getMarkerBatonSpecs(m);
      for (var si = 0; si < specs.length; si++) {
        var sp = specs[si];
        drawFacetedBaton(
          ctx,
          theme,
          m.angleRad,
          m.rInner,
          m.rOuter,
          sp.halfWInner,
          sp.halfWOuter,
          sp.yOffset
        );
      }

      // Applied jewel-like daytime outer luminous pearl at r = 193.0 on every hour axis
      var pipR = 193.0;
      var pipX = Math.cos(m.angleRad) * pipR;
      var pipY = Math.sin(m.angleRad) * pipR;
      ctx.beginPath();
      ctx.arc(pipX, pipY, 1.55, 0, TWO_PI);
      ctx.fillStyle = theme.markers.bezelMid;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pipX, pipY, 1.05, 0, TWO_PI);
      ctx.fillStyle = theme.markers.lumeDayFill;
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. drawCrown(ctx, theme, windPhase = 0, hoverAmount = 0)
  // =========================================================================

  function drawCrown(ctx, theme, windPhase, hoverAmount) {
    var phase = typeof windPhase === 'number' && isFinite(windPhase) ? windPhase : 0;
    var hover = typeof hoverAmount === 'number' && isFinite(hoverAmount) ? clamp(hoverAmount, 0, 1) : 0;

    var c = LAYOUT.crown;
    var left = c.cx - c.width * 0.5;   // 237
    var right = c.cx + c.width * 0.5;  // 259
    var halfH = c.height * 0.5;        // 25

    ctx.save();

    // Soft cast shadow behind crown & crown guards
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 6;
    roundedRectPath(ctx, left - 2, -halfH, c.width + 3, c.height, 4.5);
    ctx.fillStyle = theme.case.outerEdge;
    ctx.fill();
    ctx.restore();

    // Sculpted Crown Guard Shoulders (top & bottom, blending seamlessly from case flank)
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(216, s * 46);
      ctx.quadraticCurveTo(234, s * 40, 243, s * 29);
      ctx.quadraticCurveTo(245, s * 26.5, 241, s * 25);
      ctx.lineTo(228, s * 24);
      ctx.lineTo(216, s * 32);
      ctx.closePath();

      var guardGrad = ctx.createLinearGradient(220, s * 44, 244, s * 24);
      if (s < 0) {
        guardGrad.addColorStop(0, theme.case.outerLight);
        guardGrad.addColorStop(0.55, theme.case.outerMid);
        guardGrad.addColorStop(1, theme.case.outerDark);
      } else {
        guardGrad.addColorStop(0, theme.case.outerDark);
        guardGrad.addColorStop(0.6, theme.case.outerMid);
        guardGrad.addColorStop(1, theme.case.outerEdge);
      }
      ctx.fillStyle = guardGrad;
      ctx.fill();
      ctx.strokeStyle = theme.case.outerEdge;
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Top chamfer specular accent on upper crown guard
      if (s < 0) {
        ctx.beginPath();
        ctx.moveTo(222, -42);
        ctx.quadraticCurveTo(235, -37, 242, -28.5);
        ctx.strokeStyle = theme.case.bezelHighlight;
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Crown Stem Tube Collar connecting case (230) to crown body (238)
    var tubeGrad = ctx.createLinearGradient(0, -9, 0, 9);
    tubeGrad.addColorStop(0, theme.case.crownDark);
    tubeGrad.addColorStop(0.32, theme.case.crownLight);
    tubeGrad.addColorStop(0.7, theme.case.crownMid);
    tubeGrad.addColorStop(1, theme.case.crownGroove);
    ctx.fillStyle = tubeGrad;
    ctx.fillRect(228, -8.5, 11, 17);

    // Subtle hover radiance halo around crown when interactive pointer hovers
    if (hover > 0.01) {
      ctx.save();
      ctx.shadowColor = theme.case.bezelHighlight;
      ctx.shadowBlur = 14 * hover;
      roundedRectPath(ctx, left, -halfH, c.width, c.height, 4.2);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.08 * hover).toFixed(3) + ')';
      ctx.fill();
      ctx.restore();
    }

    // Main Fluted Crown Silhouette with rounded dome cap on the right end
    ctx.beginPath();
    ctx.moveTo(left + 2, -halfH);
    ctx.lineTo(right - 4, -halfH);
    ctx.quadraticCurveTo(right + 1.5, -halfH + 1, right + 2, -halfH + 7);
    ctx.lineTo(right + 2, halfH - 7);
    ctx.quadraticCurveTo(right + 1.5, halfH - 1, right - 4, halfH);
    ctx.lineTo(left + 2, halfH);
    ctx.quadraticCurveTo(left - 1, halfH, left - 1, halfH - 3.5);
    ctx.lineTo(left - 1, -halfH + 3.5);
    ctx.quadraticCurveTo(left - 1, -halfH, left + 2, -halfH);
    ctx.closePath();

    // Cylindrical vertical metallic shading
    var bodyGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
    bodyGrad.addColorStop(0.0, theme.case.crownDark);
    bodyGrad.addColorStop(0.16, theme.case.crownLight);
    bodyGrad.addColorStop(0.32, theme.case.bezelHighlight);
    bodyGrad.addColorStop(0.55, theme.case.crownMid);
    bodyGrad.addColorStop(0.84, theme.case.crownDark);
    bodyGrad.addColorStop(0.95, theme.case.crownMid);
    bodyGrad.addColorStop(1.0, theme.case.crownGroove);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Clip to crown body to draw animated 3D foreshortened fluted knurling ridges
    ctx.save();
    ctx.clip();

    // Subtle horizontal axial gradient (brighter on chamfered right shoulder)
    var axialGrad = ctx.createLinearGradient(left - 1, 0, right + 2, 0);
    axialGrad.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
    axialGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.06)');
    axialGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.14)');
    axialGrad.addColorStop(0.90, 'rgba(0, 0, 0, 0.16)');
    axialGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.38)');
    ctx.fillStyle = axialGrad;
    ctx.fillRect(left - 2, -halfH - 1, c.width + 6, c.height + 2);

    // Animated fluted knurling ridges mapped over a cylindrical profile (-PI/2 .. +PI/2)
    var numFlutes = 14;
    var fluteStep = Math.PI / numFlutes;
    var shifted = ((phase % fluteStep) + fluteStep) % fluteStep;
    var knurlLeft = left + 1.5;
    var knurlRight = right - 3.0;
    var cylR = halfH - 0.5;

    for (var fi = -numFlutes; fi <= numFlutes; fi++) {
      var phi = fi * fluteStep + shifted;
      if (phi <= -HALF_PI + 0.08 || phi >= HALF_PI - 0.08) continue;

      var yFlute = cylR * Math.sin(phi);
      var cosPhi = Math.cos(phi);
      var grooveH = Math.max(0.75, 2.0 * cosPhi);

      // Dark milled flute valley
      ctx.fillStyle = theme.case.crownGroove;
      ctx.globalAlpha = 0.42 + 0.38 * (1 - cosPhi * 0.4);
      ctx.fillRect(knurlLeft, yFlute - grooveH * 0.5, knurlRight - knurlLeft, grooveH);

      // Adjacent specular ridge highlight just below/above valley catching top light
      ctx.fillStyle = theme.case.bezelHighlight;
      ctx.globalAlpha = clamp((0.26 + 0.36 * cosPhi) * (1 + hover * 0.45), 0, 0.85);
      ctx.fillRect(knurlLeft, yFlute + grooveH * 0.45, knurlRight - knurlLeft, Math.max(0.6, grooveH * 0.48));
    }
    ctx.globalAlpha = 1;

    // Right-hand polished crown end-cap bevel step
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.fillRect(knurlRight, -halfH, 1.1, c.height);
    ctx.fillStyle = theme.case.bezelHighlight;
    ctx.globalAlpha = 0.36 + 0.28 * hover;
    ctx.fillRect(knurlRight + 1.1, -halfH + 4, 1.2, c.height - 8);

    // Interactive specular brightening wash on hover
    if (hover > 0.01) {
      var hoverSheen = ctx.createLinearGradient(left, -halfH, right, halfH);
      hoverSheen.addColorStop(0, 'rgba(255, 255, 255, ' + (0.26 * hover).toFixed(3) + ')');
      hoverSheen.addColorStop(0.5, 'rgba(255, 255, 255, ' + (0.10 * hover).toFixed(3) + ')');
      hoverSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = hoverSheen;
      ctx.fillRect(left - 2, -halfH, c.width + 6, c.height);
    }

    ctx.restore(); // end crown body clip

    // Crisp outer crown outline
    ctx.beginPath();
    ctx.moveTo(left + 2, -halfH);
    ctx.lineTo(right - 4, -halfH);
    ctx.quadraticCurveTo(right + 1.5, -halfH + 1, right + 2, -halfH + 7);
    ctx.lineTo(right + 2, halfH - 7);
    ctx.quadraticCurveTo(right + 1.5, halfH - 1, right - 4, halfH);
    ctx.lineTo(left + 2, halfH);
    ctx.quadraticCurveTo(left - 1, halfH, left - 1, halfH - 3.5);
    ctx.lineTo(left - 1, -halfH + 3.5);
    ctx.quadraticCurveTo(left - 1, -halfH, left + 2, -halfH);
    ctx.closePath();
    ctx.strokeStyle = theme.case.outerEdge;
    ctx.lineWidth = 1.05;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 3. drawUpperSkeletonBridges(ctx, theme, textures)
  // =========================================================================

  /**
   * Trace the 4 sculptural openworked skeleton bridges.
   * Every contour & cutout is mathematically verified clear of:
   *   - all 6 gear meshing pitch zones (center-barrel, barrel-winding, center-third,
   *     third-fourth, center-fifth, fifth-relay)
   *   - 6 o'clock tourbillon aperture (0, 102, r=54)
   *   - 3 o'clock date window (124, 0, frame 101..147 x -17..17)
   *   - 10 o'clock power reserve (-96, -54, r=37)
   */
  function traceBridge1Upper(p) {
    // Unified Upper Main Skeleton Y-Bridge: concentric arch over Mainspring Barrel,
    // seamless tapered Barrel-Arbor Cock, and sweeping Center-Arbor Y-Arm.
    var rOuter = 176.5;
    var aStart = -126 * DEG_TO_RAD;
    var aEnd = -47 * DEG_TO_RAD;
    var bx = BARREL_CENTER.x;
    var by = BARREL_CENTER.y;
    var bClear = BARREL_CENTER.clearR; // 61.0 (+4.3px outside barrel teeth)
    var bColR = 10.2;
    var bColRight = -66 * DEG_TO_RAD;
    var bColLeft = -114 * DEG_TO_RAD;

    p.moveTo(Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.arc(0, 0, rOuter, aStart, aEnd, false);

    // Right anchor shoulder sweeping inward to barrel concentric clearance arc (-34 deg)
    var bRightAng = -34 * DEG_TO_RAD;
    var bFingerRightAng = -83 * DEG_TO_RAD;
    var bFingerLeftAng = -97 * DEG_TO_RAD;
    var bLeftAng = -146 * DEG_TO_RAD;
    var bRightX = bx + bClear * Math.cos(bRightAng);
    var bRightY = by + bClear * Math.sin(bRightAng);
    p.quadraticCurveTo(106, -124, bRightX, bRightY);

    // Right segment of concentric clearance arc around barrel up to barrel-arbor finger root
    p.arc(bx, by, bClear, bRightAng, bFingerRightAng, true);

    // Seamless tapered barrel-arbor cock descending to barrel bearing collar at (26.46, -92.28)
    p.quadraticCurveTo(31.5, -130, bx + bColR * Math.cos(bColRight), by + bColR * Math.sin(bColRight));
    p.arc(bx, by, bColR, bColRight, bColLeft, false);
    p.quadraticCurveTo(21.0, -130, bx + bClear * Math.cos(bFingerLeftAng), by + bClear * Math.sin(bFingerLeftAng));

    // Left segment of concentric clearance arc around barrel
    p.arc(bx, by, bClear, bFingerLeftAng, bLeftAng, true);

    // Smoothly transition into the Center-Arbor Y-Arm (keeping clear of all mesh zones & barrel)
    p.quadraticCurveTo(-34, -92, -31, -56);
    p.quadraticCurveTo(-24, -28, -4.5, -10.5);

    // Sculpted circular center bearing collar around (0, 0), r = 11.4
    var cR = 11.4;
    var cAng1 = Math.atan2(-10.5, -4.5);
    var cAng2 = Math.atan2(-3.5, -10.8);
    p.arc(0, 0, cR, cAng1, cAng2, false);

    // Return up the left edge of the Center-Arbor Y-Arm (keeping +15px clear of Power Reserve)
    p.quadraticCurveTo(-32, -32, -46, -64);
    p.quadraticCurveTo(-60, -98, -74, -122);
    p.quadraticCurveTo(-88, -135, Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.closePath();

    // Openworked center jewel bearing hole at (0, 0), r = 6.2
    p.moveTo(6.2, 0);
    p.arc(0, 0, 6.2, 0, TWO_PI, true);
    p.closePath();

    // Open barrel ratchet jewel hole at (26.46, -92.28), r = 5.4
    p.moveTo(bx + 5.4, by);
    p.arc(bx, by, 5.4, 0, TWO_PI, true);
    p.closePath();

    // Architectural curved lightening cutout window in the broad upper-left shoulder
    traceCurvedSlotCutout(p, 0, 0, 142, 155.5, -114.5 * DEG_TO_RAD, -101.5 * DEG_TO_RAD);
  }

  /**
   * Trace a crisp concentric rounded-slot skeleton cutout between innerR and outerR
   * from angle a0 to angle a1 (a1 > a0) around (cx, cy).
   */
  function traceCurvedSlotCutout(p, cx, cy, innerR, outerR, a0, a1) {
    var midR = (innerR + outerR) * 0.5;
    var halfW = (outerR - innerR) * 0.5;
    var capAng = halfW / midR;
    var s0 = a0 + capAng;
    var s1 = a1 - capAng;
    if (s1 <= s0) {
      s0 = (a0 + a1) * 0.5 - 0.01;
      s1 = (a0 + a1) * 0.5 + 0.01;
    }
    p.moveTo(cx + Math.cos(s0) * outerR, cy + Math.sin(s0) * outerR);
    p.arc(cx, cy, outerR, s0, s1, false);
    p.arc(cx + Math.cos(s1) * midR, cy + Math.sin(s1) * midR, halfW, s1, s1 + Math.PI, false);
    p.arc(cx, cy, innerR, s1, s0, true);
    p.arc(cx + Math.cos(s0) * midR, cy + Math.sin(s0) * midR, halfW, s0 + Math.PI, s0 + TWO_PI, false);
    p.closePath();
  }

  function traceBridge2LowerLeft(p) {
    // Lower-Left Escapement & Tourbillon Cradle Bridge (8:25 to 6:50)
    var rOuter = 176.5;
    var aStart = 115 * DEG_TO_RAD;
    var aEnd = 169 * DEG_TO_RAD;
    var tx = LAYOUT.tourbillon.cx;
    var ty = LAYOUT.tourbillon.cy;
    var tR = 57.5; // +3.5px concentric cradle outside tourbillon aperture (54)

    p.moveTo(Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.arc(0, 0, rOuter, aStart, aEnd, false);

    // Sweeps inward well below Power Reserve and cleanly outside Third & Fourth wheels
    p.quadraticCurveTo(-150, 34, -124, 52);
    p.quadraticCurveTo(-114, 72, -114, 92);
    p.quadraticCurveTo(-112, 118, -82, 117);
    p.quadraticCurveTo(-66, 116, tx + tR * Math.cos(171 * DEG_TO_RAD), ty + tR * Math.sin(171 * DEG_TO_RAD));

    // Concentric arc cradling the left flank of the 6 o'clock Tourbillon aperture
    p.arc(tx, ty, tR, 171 * DEG_TO_RAD, 144 * DEG_TO_RAD, true);

    p.quadraticCurveTo(-60, 144, Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.closePath();

    // Precision concentric skeleton slot cutout cleanly centered inside lower-left flank
    traceCurvedSlotCutout(p, 0, 0, 149.5, 161.5, 141.5 * DEG_TO_RAD, 155.5 * DEG_TO_RAD);
  }

  function traceBridge3LowerRight(p) {
    // Lower-Right Relay & Tourbillon Cradle Bridge (3:40 to 5:10, mirror counterpart)
    var rOuter = 176.5;
    var aStart = 12 * DEG_TO_RAD;
    var aEnd = 65 * DEG_TO_RAD;
    var tx = LAYOUT.tourbillon.cx;
    var ty = LAYOUT.tourbillon.cy;
    var tR = 57.5;

    p.moveTo(Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.arc(0, 0, rOuter, aStart, aEnd, false);

    // Sweep to right tourbillon cradle shoulder (36 deg -> 9 deg)
    p.quadraticCurveTo(60, 144, tx + tR * Math.cos(36 * DEG_TO_RAD), ty + tR * Math.sin(36 * DEG_TO_RAD));
    p.arc(tx, ty, tR, 36 * DEG_TO_RAD, 9 * DEG_TO_RAD, true);

    // Sweeps cleanly beneath Relay Wheel and outside Fifth Wheel, well below Date Window (y >= 26)
    p.quadraticCurveTo(68, 115, 86, 114);
    p.quadraticCurveTo(114, 112, 115, 84);
    p.quadraticCurveTo(116, 62, 130, 46);
    p.quadraticCurveTo(148, 34, Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.closePath();

    // Mirror-symmetric precision concentric skeleton slot cutout cleanly inside flank
    traceCurvedSlotCutout(p, 0, 0, 149.5, 161.5, 24.5 * DEG_TO_RAD, 38.5 * DEG_TO_RAD);
  }

  function traceBridge4UpperRight(p) {
    // Upper-Right Winding Cheek Bridge (1:45 to 2:35, outside Winding Wheel, above Date Window)
    var rOuter = 176.5;
    var aStart = -41 * DEG_TO_RAD;
    var aEnd = -12 * DEG_TO_RAD;

    p.moveTo(Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.arc(0, 0, rOuter, aStart, aEnd, false);
    p.quadraticCurveTo(154, -27, 142, -32);
    p.quadraticCurveTo(141, -68, 126, -98);
    p.quadraticCurveTo(122, -110, Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    p.closePath();
  }

  function getBridgeDefinitions() {
    if (cachedBridgePaths) return cachedBridgePaths;
    var traces = [
      traceBridge1Upper,
      traceBridge2LowerLeft,
      traceBridge3LowerRight,
      traceBridge4UpperRight
    ];
    if (typeof Path2D !== 'undefined') {
      cachedBridgePaths = traces.map(function (fn) {
        var path = new Path2D();
        fn(path);
        return { path2D: path, traceFn: fn };
      });
    } else {
      cachedBridgePaths = traces.map(function (fn) {
        return { path2D: null, traceFn: fn };
      });
    }
    return cachedBridgePaths;
  }

  function drawSlottedScrew(ctx, theme, x, y, radius, slotAngleRad) {
    ctx.save();

    // Chamfered countersunk screw sink recessed into the bridge
    var sinkR = radius + 1.5;
    var sinkGrad = ctx.createLinearGradient(x - sinkR, y - sinkR, x + sinkR, y + sinkR);
    sinkGrad.addColorStop(0, theme.dial.bridgeBevelDark);
    sinkGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.55)');
    sinkGrad.addColorStop(1, theme.dial.bridgeBevelLight);
    ctx.beginPath();
    ctx.arc(x, y, sinkR, 0, TWO_PI);
    ctx.fillStyle = sinkGrad;
    ctx.fill();

    // Deep recess gap
    ctx.beginPath();
    ctx.arc(x, y, radius + 0.45, 0, TWO_PI);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fill();

    // Domed heat-blued / polished steel screw head
    var headGrad = ctx.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.35,
      radius * 0.1,
      x,
      y,
      radius
    );
    headGrad.addColorStop(0, theme.gears.screwLight);
    headGrad.addColorStop(0.55, theme.gears.screwDark);
    headGrad.addColorStop(1, theme.gears.screwSlot);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TWO_PI);
    ctx.fillStyle = headGrad;
    ctx.fill();

    // Precision milled screw slot
    var dx = Math.cos(slotAngleRad) * (radius * 0.88);
    var dy = Math.sin(slotAngleRad) * (radius * 0.88);
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
    ctx.strokeStyle = theme.gears.screwSlot;
    ctx.lineWidth = Math.max(0.85, radius * 0.32);
    ctx.stroke();

    // Tiny specular edge gleam along slot lip
    ctx.beginPath();
    ctx.moveTo(x - dx * 0.85, y - dy * 0.85 + 0.5);
    ctx.lineTo(x + dx * 0.85, y + dy * 0.85 + 0.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.45;
    ctx.stroke();

    ctx.restore();
  }

  // Verified mounting screw locations cleanly centered on the 4 bridges
  var BRIDGE_SCREWS = [
    { x: -82, y: -136, r: 3.0, angle: 0.45 },
    { x: -10, y: -162, r: 2.9, angle: -0.6 },
    { x: 26, y: -162, r: 2.8, angle: 0.2 },
    { x: 76, y: -144, r: 3.0, angle: 1.15 },
    { x: -152, y: 46, r: 2.9, angle: -0.35 },
    { x: -108, y: 124, r: 3.0, angle: 0.8 },
    { x: -72, y: 145, r: 2.9, angle: -1.1 },
    { x: 148, y: 44, r: 2.9, angle: 0.55 },
    { x: 106, y: 122, r: 3.0, angle: -0.7 },
    { x: 72, y: 145, r: 2.9, angle: 0.95 },
    { x: 140, y: -88, r: 2.9, angle: -0.45 },
    { x: 155, y: -44, r: 2.8, angle: 0.72 }
  ];

  function drawUpperSkeletonBridges(ctx, theme, textures) {
    var tex = textures || {};
    var defs = getBridgeDefinitions();
    var cavityR = LAYOUT.chapterInner;

    ctx.save();

    // Clip all bridges cleanly inside r = chapterInner - 0.8 so anchors tuck flush under chapter bevel
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, cavityR - 0.8, 0, TWO_PI);
    ctx.clip();

    // Shared directional anglage chamfer gradient
    var anglageGrad = ctx.createLinearGradient(-cavityR, -cavityR, cavityR, cavityR);
    anglageGrad.addColorStop(0.0, theme.dial.bridgeBevelLight);
    anglageGrad.addColorStop(0.42, theme.dial.chapterBorder);
    anglageGrad.addColorStop(0.76, theme.dial.bridgeBevelDark);
    anglageGrad.addColorStop(1.0, theme.dial.bridgeBevelLight);

    var sheenGrad = ctx.createLinearGradient(-cavityR, -cavityR, cavityR, cavityR);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    sheenGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');

    for (var i = 0; i < defs.length; i++) {
      var b = defs[i];

      // 1. Recessed Elevation Drop Shadow cast onto gears & perlage mainplate
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
      ctx.shadowBlur = 7.5;
      ctx.shadowOffsetX = 2.4;
      ctx.shadowOffsetY = 3.8;
      ctx.fillStyle = theme.dial.bridgeBase;
      if (b.path2D) {
        ctx.fill(b.path2D, 'evenodd');
      } else {
        ctx.beginPath();
        b.traceFn(ctx);
        ctx.fill('evenodd');
      }
      ctx.restore();

      // 2. Bridge Body Fill + Côtes de Genève Striping + Studio Sheen
      ctx.save();
      if (b.path2D) {
        ctx.clip(b.path2D, 'evenodd');
      } else {
        ctx.beginPath();
        b.traceFn(ctx);
        ctx.clip('evenodd');
      }

      ctx.fillStyle = theme.dial.bridgeBase;
      ctx.fillRect(-cavityR, -cavityR, cavityR * 2, cavityR * 2);

      if (!applySurfaceTexture(ctx, tex.genevaStripes, cavityR, 0.94)) {
        drawProceduralGenevaStripes(ctx, theme, cavityR);
      }

      ctx.fillStyle = sheenGrad;
      ctx.fillRect(-cavityR, -cavityR, cavityR * 2, cavityR * 2);
      ctx.restore();

      // 3. Mirror-Polished Metallic Anglage Chamfer Border (2-pass bevel highlight)
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = anglageGrad;
      ctx.lineWidth = 2.2;
      if (b.path2D) {
        ctx.stroke(b.path2D);
      } else {
        ctx.beginPath();
        b.traceFn(ctx);
        ctx.stroke();
      }

      // Razor-sharp inner bevel specular catchlight
      ctx.translate(-0.4, -0.4);
      ctx.strokeStyle = theme.dial.bridgeBevelLight;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 0.7;
      if (b.path2D) {
        ctx.stroke(b.path2D);
      } else {
        ctx.beginPath();
        b.traceFn(ctx);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Polished Gold/Rhodium Bearing Chaton Rings around Barrel & Center Arbors
    var chatons = [
      { x: BARREL_CENTER.x, y: BARREL_CENTER.y, rOuter: 7.4, rInner: 5.5 },
      { x: 0, y: 0, rOuter: 8.2, rInner: 6.3 }
    ];
    for (var ci = 0; ci < chatons.length; ci++) {
      var ch = chatons[ci];
      ctx.beginPath();
      ctx.arc(ch.x, ch.y, (ch.rOuter + ch.rInner) * 0.5, 0, TWO_PI);
      ctx.strokeStyle = theme.gears.chatonColor;
      ctx.lineWidth = ch.rOuter - ch.rInner;
      ctx.stroke();
    }

    // 5. Heat-Blued / Polished Steel Slotted Mounting Screws
    for (var si = 0; si < BRIDGE_SCREWS.length; si++) {
      var sc = BRIDGE_SCREWS[si];
      drawSlottedScrew(ctx, theme, sc.x, sc.y, sc.r, sc.angle);
    }

    ctx.restore(); // end bridge cavity clip

    // 6. Re-render inner chapter ring rim & overhanging hour indices so applied indices
    //    physically float above the skeleton bridge anchors with crisp cast drop shadows!
    var innerRim = ctx.createLinearGradient(-cavityR, -cavityR, cavityR, cavityR);
    innerRim.addColorStop(0, theme.dial.bridgeBevelLight);
    innerRim.addColorStop(0.45, theme.dial.chapterBorder);
    innerRim.addColorStop(0.85, theme.dial.bridgeBevelDark);
    innerRim.addColorStop(1, theme.dial.chapterBorder);
    ctx.beginPath();
    ctx.arc(0, 0, cavityR, 0, TWO_PI);
    ctx.strokeStyle = innerRim;
    ctx.lineWidth = 2.1;
    ctx.stroke();

    var markers = POLAR_LAYOUT.hourMarkers;
    for (var mi = 0; mi < markers.length; mi++) {
      var m = markers[mi];
      if (m.rInner >= cavityR) continue; // Only overhanging standard/double indices dip inside cavityR
      var specs = getMarkerBatonSpecs(m);
      for (var bi = 0; bi < specs.length; bi++) {
        var sp = specs[bi];
        drawFacetedBaton(
          ctx,
          theme,
          m.angleRad,
          m.rInner,
          m.rOuter,
          sp.halfWInner,
          sp.halfWOuter,
          sp.yOffset
        );
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // 4. drawDateWindow(ctx, theme, dayOfMonth, dateRollProgress = 0, nextDayOfMonth = null)
  // =========================================================================

  function drawDateWindow(ctx, theme, dayOfMonth, dateRollProgress, nextDayOfMonth) {
    var dw = LAYOUT.dateWindow;
    var day = typeof dayOfMonth === 'number' && isFinite(dayOfMonth) ? Math.max(1, Math.min(31, Math.round(dayOfMonth))) : 1;
    var roll = typeof dateRollProgress === 'number' && isFinite(dateRollProgress) ? clamp(dateRollProgress, 0, 1) : 0;
    var nextDay =
      typeof nextDayOfMonth === 'number' && isFinite(nextDayOfMonth)
        ? Math.max(1, Math.min(31, Math.round(nextDayOfMonth)))
        : (day % 31) + 1;

    var innerW = dw.width;
    var innerH = dw.height;
    var pad = dw.framePad;
    var outerW = innerW + pad * 2;
    var outerH = innerH + pad * 2;

    var ox = dw.cx - outerW * 0.5;
    var oy = dw.cy - outerH * 0.5;
    var ix = dw.cx - innerW * 0.5;
    var iy = dw.cy - innerH * 0.5;

    ctx.save();

    // 1. Cast drop shadow beneath applied date window frame
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3.2;
    roundedRectPath(ctx, ox, oy, outerW, outerH, 4.5);
    ctx.fillStyle = theme.dateWindow.frameInner;
    ctx.fill();
    ctx.restore();

    // 2. Outer metallic step frame base
    roundedRectPath(ctx, ox, oy, outerW, outerH, 4.5);
    var frameGrad = ctx.createLinearGradient(ox, oy, ox + outerW, oy + outerH);
    frameGrad.addColorStop(0.0, theme.dateWindow.frameHighlight);
    frameGrad.addColorStop(0.35, theme.dateWindow.frameOuter);
    frameGrad.addColorStop(0.78, theme.dateWindow.frameInner);
    frameGrad.addColorStop(1.0, theme.dateWindow.frameOuter);
    ctx.fillStyle = frameGrad;
    ctx.fill();

    // 3. Mitered 4-trapezoid inward bevel slopes (inverted lighting creates deep 3D recess)
    ctx.save();
    roundedRectPath(ctx, ox, oy, outerW, outerH, 4.5);
    ctx.clip();

    // Top inner slope (in shadow)
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + outerW, oy);
    ctx.lineTo(ix + innerW, iy);
    ctx.lineTo(ix, iy);
    ctx.closePath();
    ctx.fillStyle = theme.dateWindow.frameInner;
    ctx.fill();

    // Left inner slope (mid-dark)
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ix, iy);
    ctx.lineTo(ix, iy + innerH);
    ctx.lineTo(ox, oy + outerH);
    ctx.closePath();
    ctx.fillStyle = theme.dateWindow.frameInner;
    ctx.globalAlpha = 0.78;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Bottom inner slope (catches top-left studio light brightly!)
    ctx.beginPath();
    ctx.moveTo(ox, oy + outerH);
    ctx.lineTo(ix, iy + innerH);
    ctx.lineTo(ix + innerW, iy + innerH);
    ctx.lineTo(ox + outerW, oy + outerH);
    ctx.closePath();
    ctx.fillStyle = theme.dateWindow.frameHighlight;
    ctx.fill();

    // Right inner slope (bright metallic catchlight)
    ctx.beginPath();
    ctx.moveTo(ox + outerW, oy);
    ctx.lineTo(ox + outerW, oy + outerH);
    ctx.lineTo(ix + innerW, iy + innerH);
    ctx.lineTo(ix + innerW, iy);
    ctx.closePath();
    ctx.fillStyle = theme.dateWindow.frameOuter;
    ctx.fill();

    ctx.restore();

    // Outer frame crisp bevel rim
    roundedRectPath(ctx, ox, oy, outerW, outerH, 4.5);
    ctx.strokeStyle = theme.dateWindow.frameInner;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Top-left outer bevel highlight catchlight
    ctx.beginPath();
    ctx.moveTo(ox + 3, oy + outerH - 4);
    ctx.lineTo(ox + 3, oy + 3);
    ctx.quadraticCurveTo(ox + 3, oy + 0.6, ox + 5.5, oy + 0.6);
    ctx.lineTo(ox + outerW - 4, oy + 0.6);
    ctx.strokeStyle = theme.dateWindow.frameHighlight;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 4. Recessed Calendar Disc Aperture (clipped strictly inside innerW x innerH)
    ctx.save();
    roundedRectPath(ctx, ix, iy, innerW, innerH, 2.0);
    ctx.clip();

    // Calendar disc background with subtle cylindrical shading
    var discGrad = ctx.createLinearGradient(0, iy, 0, iy + innerH);
    discGrad.addColorStop(0, theme.dateWindow.recessBg);
    discGrad.addColorStop(0.5, theme.dateWindow.recessBg);
    discGrad.addColorStop(1, theme.dateWindow.recessBg);
    ctx.fillStyle = discGrad;
    ctx.fillRect(ix, iy, innerW, innerH);

    // Subtle matte finish sheen across date disc
    var discSheen = ctx.createLinearGradient(ix, iy, ix + innerW, iy + innerH);
    discSheen.addColorStop(0, 'rgba(0, 0, 0, 0.16)');
    discSheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
    discSheen.addColorStop(1, 'rgba(0, 0, 0, 0.10)');
    ctx.fillStyle = discSheen;
    ctx.fillRect(ix, iy, innerW, innerH);

    // Crisp tabular date numeral(s) with smooth vertical midnight roll
    ctx.fillStyle = theme.dateWindow.textColor;
    ctx.font = '700 16.5px "SF Mono", "JetBrains Mono", "Consolas", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (roll > 0.001) {
      var eased = easeInOutCubic(roll);
      var offset = eased * (innerH + 2);
      ctx.globalAlpha = clamp(1 - eased * 0.45, 0.25, 1);
      ctx.fillText(String(day), dw.cx, dw.cy + 0.8 - offset);
      ctx.globalAlpha = clamp(0.55 + eased * 0.45, 0.25, 1);
      ctx.fillText(String(nextDay), dw.cx, dw.cy + 0.8 + (innerH + 2) - offset);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillText(String(day), dw.cx, dw.cy + 0.8);
    }

    // Recessed inner cast shadows from top & left aperture walls
    var topShadow = ctx.createLinearGradient(0, iy, 0, iy + 7.5);
    topShadow.addColorStop(0, theme.dateWindow.recessShadow);
    topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topShadow;
    ctx.fillRect(ix, iy, innerW, 7.5);

    var leftShadow = ctx.createLinearGradient(ix, 0, ix + 6.0, 0);
    leftShadow.addColorStop(0, theme.dateWindow.recessShadow);
    leftShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftShadow;
    ctx.fillRect(ix, iy, 6.0, innerH);

    // Subtle bottom recess bounce shadow
    var botShadow = ctx.createLinearGradient(0, iy + innerH - 3.5, 0, iy + innerH);
    botShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botShadow.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
    ctx.fillStyle = botShadow;
    ctx.fillRect(ix, iy + innerH - 3.5, innerW, 3.5);

    ctx.restore(); // end inner aperture clip

    // 5. Delicate Inner Hairline Border
    roundedRectPath(ctx, ix, iy, innerW, innerH, 2.0);
    ctx.strokeStyle = theme.dateWindow.borderLine;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 5. drawPowerReserve(ctx, theme, powerReserve, lumeIntensity = 0)
  // =========================================================================

  function tracePowerReserveFan(ctx, cx, cy, outerR, hubR, aStart, aEnd) {
    var padA = 0.15;
    var s = aStart - padA;
    var e = aEnd + padA;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, s, e, false);
    ctx.arc(cx, cy, hubR, e + 0.35, s - 0.35, false);
    ctx.closePath();
  }

  function drawPowerReserve(ctx, theme, powerReserve, lumeIntensity) {
    var prCfg = LAYOUT.powerReserve;
    var pr = typeof powerReserve === 'number' && isFinite(powerReserve) ? clamp(powerReserve, 0, 1) : 0.78;
    var lume = typeof lumeIntensity === 'number' && isFinite(lumeIntensity) ? clamp(lumeIntensity, 0, 1) : 0;

    var cx = prCfg.cx;
    var cy = prCfg.cy;
    var outerR = prCfg.radius;
    var hubBaseR = 11.2;
    var aStart = prCfg.startAngle;
    var aEnd = prCfg.endAngle;
    var aSpan = aEnd - aStart;
    var lowEndAngle = aStart + aSpan * 0.20;
    var needleAngle = aStart + aSpan * pr;

    ctx.save();

    // 1. Cast Shadow beneath Fan-Shaped Complication Plate
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 1.8;
    ctx.shadowOffsetY = 2.8;
    tracePowerReserveFan(ctx, cx, cy, outerR, hubBaseR, aStart, aEnd);
    ctx.fillStyle = theme.powerReserve.trackBg;
    ctx.fill();
    ctx.restore();

    // 2. Sculpted Recessed Fan Plate
    ctx.save();
    tracePowerReserveFan(ctx, cx, cy, outerR, hubBaseR, aStart, aEnd);
    ctx.fillStyle = theme.powerReserve.trackBg;
    ctx.fill();
    ctx.clip();

    // Subtle concentric guilloche / recessed radial shading inside fan
    var fanShade = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy, outerR);
    fanShade.addColorStop(0, theme.isLightDial ? 'rgba(255, 252, 242, 0.14)' : 'rgba(255, 255, 255, 0.06)');
    fanShade.addColorStop(0.75, 'rgba(0, 0, 0, 0.04)');
    fanShade.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    ctx.fillStyle = fanShade;
    ctx.fillRect(cx - outerR - 2, cy - outerR - 2, (outerR + 2) * 2, (outerR + 2) * 2);

    // Subtle engraved concentric engine-turned rings inside fan
    ctx.strokeStyle = theme.isLightDial ? 'rgba(90, 68, 32, 0.10)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 0.6;
    for (var gr = 14; gr <= outerR - 5; gr += 4.5) {
      ctx.beginPath();
      ctx.arc(cx, cy, gr, aStart - 0.12, aEnd + 0.12);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Sculpted Metallic Rim Border
    var rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + hubBaseR);
    rimGrad.addColorStop(0, theme.dial.bridgeBevelLight);
    rimGrad.addColorStop(0.45, theme.dial.chapterBorder);
    rimGrad.addColorStop(0.85, theme.dial.bridgeBevelDark);
    rimGrad.addColorStop(1, theme.dial.bridgeBevelLight);
    tracePowerReserveFan(ctx, cx, cy, outerR, hubBaseR, aStart, aEnd);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.65;
    ctx.stroke();

    // 4. Graduated Arc Track (Low 20% Crimson Zone + Normal 80% Metallic Zone)
    var trackR = outerR - 6.8;

    // Crimson low-power warning arc (0..20%)
    ctx.beginPath();
    ctx.arc(cx, cy, trackR, aStart, lowEndAngle, false);
    ctx.strokeStyle = theme.powerReserve.arcLow;
    ctx.lineWidth = 2.9;
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Normal power reserve arc (20..100%)
    ctx.beginPath();
    ctx.arc(cx, cy, trackR, lowEndAngle, aEnd, false);
    ctx.strokeStyle = theme.powerReserve.arcNormal;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner companion fine track hairline
    ctx.beginPath();
    ctx.arc(cx, cy, trackR - 3.6, aStart, aEnd, false);
    ctx.strokeStyle = theme.powerReserve.tickColor;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 13 Precision Graduated Ticks (every 6 hours from 0H to 72H)
    var numSteps = 12;
    for (var ti = 0; ti <= numSteps; ti++) {
      var frac = ti / numSteps;
      var tAngle = aStart + aSpan * frac;
      var isMajor = ti % 3 === 0;
      var r0 = isMajor ? trackR - 5.2 : trackR - 3.4;
      var r1 = isMajor ? trackR + 2.4 : trackR + 1.4;
      var inLow = frac <= 0.21;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(tAngle) * r0, cy + Math.sin(tAngle) * r0);
      ctx.lineTo(cx + Math.cos(tAngle) * r1, cy + Math.sin(tAngle) * r1);
      ctx.strokeStyle = inLow ? theme.powerReserve.arcLow : theme.powerReserve.tickColor;
      ctx.lineWidth = isMajor ? 1.25 : 0.75;
      ctx.stroke();
    }

    // 5. Crisp Micro-Labels ('E', 'F', '72H', 'RESERVE')
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 'E' (Empty) at left end & 'F' (Full) at right end
    ctx.font = '700 5.8px "SF Pro Display", "Segoe UI", Arial, sans-serif';
    var eAngle = aStart + 0.02;
    var fAngle = aEnd - 0.02;
    ctx.fillStyle = theme.powerReserve.arcLow;
    ctx.fillText('E', cx + Math.cos(eAngle) * (trackR - 9.8), cy + Math.sin(eAngle) * (trackR - 9.8));
    ctx.fillStyle = theme.powerReserve.labelColor;
    ctx.fillText('F', cx + Math.cos(fAngle) * (trackR - 9.8), cy + Math.sin(fAngle) * (trackR - 9.8));

    // Centered '72H' & 'RESERVE'
    ctx.fillStyle = theme.powerReserve.labelColor;
    ctx.font = '700 5.5px "SF Mono", "Segoe UI", Arial, sans-serif';
    ctx.fillText('72H', cx, cy - 17.6);
    ctx.font = '600 4.2px "SF Pro Display", "Segoe UI", Arial, sans-serif';
    ctx.globalAlpha = 0.86;
    ctx.fillText('RESERVE', cx, cy - 11.4);
    ctx.restore();

    // 6. Sculpted Faceted Tapered Power Reserve Indicator Needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);

    // Cast shadow beneath needle
    ctx.save();
    ctx.translate(1.1, 1.7);
    ctx.beginPath();
    ctx.moveTo(-7.2, 0);
    ctx.lineTo(-1.5, -2.3);
    ctx.lineTo(trackR + 1.2, 0);
    ctx.lineTo(-1.5, 2.3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();
    ctx.restore();

    // Upper bright facet of needle
    ctx.beginPath();
    ctx.moveTo(-7.2, 0);
    ctx.lineTo(-1.5, -2.25);
    ctx.lineTo(trackR + 1.2, 0);
    ctx.closePath();
    ctx.fillStyle = theme.powerReserve.handLight;
    ctx.fill();

    // Lower shadowed facet of needle
    ctx.beginPath();
    ctx.moveTo(-7.2, 0);
    ctx.lineTo(-1.5, 2.25);
    ctx.lineTo(trackR + 1.2, 0);
    ctx.closePath();
    ctx.fillStyle = theme.powerReserve.handDark;
    ctx.fill();

    // Vivid accent tip
    ctx.beginPath();
    ctx.moveTo(trackR - 5.5, -0.75);
    ctx.lineTo(trackR + 1.2, 0);
    ctx.lineTo(trackR - 5.5, 0.75);
    ctx.closePath();
    ctx.fillStyle = theme.powerReserve.handTip;
    ctx.fill();

    // Tiny daytime lume dot near tip
    ctx.beginPath();
    ctx.arc(trackR - 4.0, 0, 0.95, 0, TWO_PI);
    ctx.fillStyle = lume > 0.2 ? theme.lume.coreColor : theme.markers.lumeDayFill;
    ctx.fill();

    ctx.restore();

    // 7. Central Metallic Pivot Hub
    var hubGrad = ctx.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, 4.9);
    hubGrad.addColorStop(0, theme.case.bezelHighlight);
    hubGrad.addColorStop(0.55, theme.powerReserve.hubColor);
    hubGrad.addColorStop(1, theme.dial.bridgeBevelDark);
    ctx.beginPath();
    ctx.arc(cx, cy, 4.7, 0, TWO_PI);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Inner polished arbor pin
    ctx.beginPath();
    ctx.arc(cx, cy, 1.55, 0, TWO_PI);
    ctx.fillStyle = theme.case.bezelHighlight;
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // 6. drawLumeIndices(ctx, theme, lumeIntensity, powerReserve)
  // =========================================================================

  function drawStaticLumeIndices(ctx, theme) {
    var glowColor = (theme.lume && theme.lume.glowColor) || theme.markers.lumeGlowColor;
    var coreColor = (theme.lume && theme.lume.coreColor) || theme.markers.lumeCoreColor;
    var glowRadius = (theme.lume && theme.lume.glowRadius) || 18;
    var markers = POLAR_LAYOUT.hourMarkers;

    ctx.save();

    // Pass 0: Soft Ambient Optical Halo (wide atmospheric photo-luminescence)
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowRadius * 1.55;

    for (var k = 0; k < markers.length; k++) {
      var mk = markers[k];
      var specsK = getMarkerBatonSpecs(mk);
      ctx.save();
      ctx.rotate(mk.angleRad);
      for (var sk = 0; sk < specsK.length; sk++) {
        var spK = specsK[sk];
        traceBatonLumePath(ctx, mk.rInner, mk.rOuter, spK.halfWInner, spK.halfWOuter, spK.yOffset);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // Pass 1: Wide Photo-Luminescent Optical Bloom Halo
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowRadius;

    for (var i = 0; i < markers.length; i++) {
      var m = markers[i];
      var specs = getMarkerBatonSpecs(m);
      ctx.save();
      ctx.rotate(m.angleRad);
      for (var si = 0; si < specs.length; si++) {
        var sp = specs[si];
        traceBatonLumePath(ctx, m.rInner, m.rOuter, sp.halfWInner, sp.halfWOuter, sp.yOffset);
        ctx.fill();
      }
      ctx.restore();

      // 12 cardinal outer luminous pips
      var pipR = 193.0;
      ctx.beginPath();
      ctx.arc(Math.cos(m.angleRad) * pipR, Math.sin(m.angleRad) * pipR, 1.55, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Pass 2: Intense Super-LumiNova Core Emission
    ctx.save();
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = coreColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 5.5;

    for (var j = 0; j < markers.length; j++) {
      var mj = markers[j];
      var specsJ = getMarkerBatonSpecs(mj);
      ctx.save();
      ctx.rotate(mj.angleRad);
      for (var sj = 0; sj < specsJ.length; sj++) {
        var spJ = specsJ[sj];
        traceBatonLumePath(ctx, mj.rInner, mj.rOuter, spJ.halfWInner, spJ.halfWOuter, spJ.yOffset);
        ctx.fill();
      }
      ctx.restore();

      var pipRJ = 193.0;
      ctx.beginPath();
      ctx.arc(Math.cos(mj.angleRad) * pipRJ, Math.sin(mj.angleRad) * pipRJ, 1.05, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // Subtle luminous scale end dots at E and F on power reserve
    var prCfg = LAYOUT.powerReserve;
    var trackR = prCfg.radius - 6.8;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(prCfg.cx + Math.cos(prCfg.startAngle) * trackR, prCfg.cy + Math.sin(prCfg.startAngle) * trackR, 1.25, 0, TWO_PI);
    ctx.arc(prCfg.cx + Math.cos(prCfg.endAngle) * trackR, prCfg.cy + Math.sin(prCfg.endAngle) * trackR, 1.25, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawPowerReserveLume(ctx, theme, lumeIntensity, powerReserve) {
    if (typeof lumeIntensity !== 'number' || !isFinite(lumeIntensity) || lumeIntensity <= 0.01) {
      return;
    }
    var intensity = clamp(lumeIntensity, 0, 1);
    var glowColor = (theme.lume && theme.lume.glowColor) || theme.markers.lumeGlowColor;
    var coreColor = (theme.lume && theme.lume.coreColor) || theme.markers.lumeCoreColor;
    var pr = typeof powerReserve === 'number' && isFinite(powerReserve) ? clamp(powerReserve, 0, 1) : 0.78;
    var prCfg = LAYOUT.powerReserve;
    var aSpan = prCfg.endAngle - prCfg.startAngle;
    var needleAngle = prCfg.startAngle + aSpan * pr;
    var trackR = prCfg.radius - 6.8;
    var tipR = trackR - 4.0;
    var tipX = prCfg.cx + Math.cos(needleAngle) * tipR;
    var tipY = prCfg.cy + Math.sin(needleAngle) * tipR;

    ctx.save();
    ctx.globalAlpha = 0.92 * intensity;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10 * intensity;
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 1.9, 0, TWO_PI);
    ctx.fill();

    ctx.shadowBlur = 3.5 * intensity;
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 1.15, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawLumeIndices(ctx, theme, lumeIntensity, powerReserve) {
    if (typeof lumeIntensity !== 'number' || !isFinite(lumeIntensity) || lumeIntensity <= 0.01) {
      return;
    }
    var intensity = clamp(lumeIntensity, 0, 1);
    ctx.save();
    ctx.globalAlpha = intensity;
    drawStaticLumeIndices(ctx, theme);
    ctx.restore();
    drawPowerReserveLume(ctx, theme, intensity, powerReserve);
  }

  // =========================================================================
  // 7. hitTestCrown(watchX, watchY)
  // =========================================================================

  /**
   * Returns true if canonical watch coordinate (watchX, watchY) hits the 3 o'clock
   * interactive winding crown box: x in [230, 272], y in [-34, 34].
   */
  function hitTestCrown(watchX, watchY) {
    if (typeof watchX !== 'number' || typeof watchY !== 'number' || !isFinite(watchX) || !isFinite(watchY)) {
      return false;
    }
    return watchX >= 230 && watchX <= 272 && watchY >= -34 && watchY <= 34;
  }

  // =========================================================================
  // Export Public API onto window.WatchApp.CaseDial
  // =========================================================================

  WatchApp.CaseDial = {
    LAYOUT: LAYOUT,
    getPolarLayout: getPolarLayout,
    drawStaticBase: drawStaticBase,
    drawCrown: drawCrown,
    drawUpperSkeletonBridges: drawUpperSkeletonBridges,
    drawDateWindow: drawDateWindow,
    drawPowerReserve: drawPowerReserve,
    drawStaticLumeIndices: drawStaticLumeIndices,
    drawPowerReserveLume: drawPowerReserveLume,
    drawLumeIndices: drawLumeIndices,
    hitTestCrown: hitTestCrown
  };
})(typeof window !== 'undefined' ? window : globalThis);
