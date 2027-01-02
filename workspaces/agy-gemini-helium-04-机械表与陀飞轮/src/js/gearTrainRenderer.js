/**
 * WatchApp.GearTrainRenderer
 * High-contrast, 60fps SVG renderer for the 6-gear involute movement train.
 * Renders a skeletonized mainspring barrel with exposed spiral coils,
 * spoked gold/steel/pinion involute wheels with chamfered rims, satin brushing,
 * gold chatons, ruby jewel bearings, and thermally blued micro screws.
 *
 * Pure browser IIFE with zero external dependencies.
 * Exposed as window.WatchApp.GearTrainRenderer (and globalThis.WatchApp.GearTrainRenderer).
 */
(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});

  var DEG2RAD = Math.PI / 180;

  function fmt(num) {
    var rounded = Math.round(num * 1000) / 1000;
    return rounded === 0 ? '0' : String(rounded);
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function getFinishGradient(finish) {
    if (finish === 'barrel') return 'url(#grad-gear-barrel)';
    if (finish === 'gold') return 'url(#grad-gear-gold)';
    if (finish === 'pinion') return 'url(#grad-gear-pinion)';
    return 'url(#grad-gear-steel)';
  }

  /**
   * Derive crisp non-gradient strokes, shadow tints, and barrel interior colors
   * tuned for high legibility across classic-blue-gold, obsidian-steel, and vintage-ivory.
   */
  function getThemeTokens(theme) {
    var id = theme && theme.id ? theme.id : 'classic-blue-gold';
    var gears = (theme && theme.gears) || {};
    var dial = (theme && theme.dial) || {};

    if (id === 'vintage-ivory') {
      return {
        gearStroke: '#2c2013',
        gearStrokeOpacity: 0.68,
        bevelHighlight: '#fff6e3',
        bevelHighlightOpacity: 0.56,
        bevelShadow: '#3a2915',
        bevelShadowOpacity: 0.48,
        shadowFill: '#2b1e0e',
        shadowOpacity: 0.34,
        barrelCavity: '#2b2219',
        springCoil: '#536273',
        springHighlight: '#c4cfdc',
        rayLight: '#fff8ea',
        rayLightOpacity: 0.16,
        rayDark: '#261a0c',
        rayDarkOpacity: 0.22,
        screwSlot: '#081426',
        socketFill: '#2c2013',
        collarStroke: gears.goldDark || '#52300a',
        pivotStroke: '#2b1e0e'
      };
    }

    if (id === 'obsidian-steel') {
      return {
        gearStroke: '#05070a',
        gearStrokeOpacity: 0.84,
        bevelHighlight: '#f0f5fa',
        bevelHighlightOpacity: 0.42,
        bevelShadow: '#05070a',
        bevelShadowOpacity: 0.62,
        shadowFill: '#000000',
        shadowOpacity: 0.62,
        barrelCavity: '#0c0f14',
        springCoil: '#525f70',
        springHighlight: '#a5b3c4',
        rayLight: '#ffffff',
        rayLightOpacity: 0.12,
        rayDark: '#000000',
        rayDarkOpacity: 0.26,
        screwSlot: '#0e131a',
        socketFill: '#05070a',
        collarStroke: gears.steelDark || '#3c434e',
        pivotStroke: '#090c10'
      };
    }

    // Default: classic-blue-gold
    return {
      gearStroke: '#030914',
      gearStrokeOpacity: 0.76,
      bevelHighlight: '#f7e5cc',
      bevelHighlightOpacity: 0.44,
      bevelShadow: '#030a16',
      bevelShadowOpacity: 0.54,
      shadowFill: '#01050d',
      shadowOpacity: 0.56,
      barrelCavity: '#0a1220',
      springCoil: '#465d78',
      springHighlight: '#96b4d9',
      rayLight: dial.brandColor || '#f3d1af',
      rayLightOpacity: 0.12,
      rayDark: '#020712',
      rayDarkOpacity: 0.26,
      screwSlot: '#040a14',
      socketFill: '#040a14',
      collarStroke: dial.bridgeEdge || '#cfa076',
      pivotStroke: '#040a14'
    };
  }

  function registerThemeAttr(registry, node, attr, tokenKey, opacityKey, opacityScale) {
    registry.push({
      node: node,
      attr: attr,
      tokenKey: tokenKey,
      opacityKey: opacityKey || null,
      opacityScale: opacityScale !== undefined ? opacityScale : 1
    });
  }

  function createMicroScrew(parent, x, y, r, slotAngleDeg, tokens, registry) {
    var el = ns.SvgDefs.el;
    var sg = el('g', {
      transform: 'translate(' + fmt(x) + ',' + fmt(y) + ') rotate(' + slotAngleDeg + ')'
    }, parent);

    var socket = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(r + 0.55),
      fill: tokens.socketFill,
      opacity: 0.55
    }, sg);
    registerThemeAttr(registry, socket, 'fill', 'socketFill');

    el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(r),
      fill: 'url(#grad-screw)'
    }, sg);

    var slot = el('line', {
      x1: fmt(-r * 0.72),
      y1: 0,
      x2: fmt(r * 0.72),
      y2: 0,
      stroke: tokens.screwSlot,
      'stroke-width': fmt(Math.max(0.85, r * 0.30)),
      'stroke-linecap': 'round'
    }, sg);
    registerThemeAttr(registry, slot, 'stroke', 'screwSlot');

    el('circle', {
      cx: fmt(-r * 0.28),
      cy: fmt(-r * 0.28),
      r: fmt(r * 0.22),
      fill: '#ffffff',
      opacity: 0.38
    }, sg);

    return sg;
  }

  function createRadialRaysPath(rInner, rOuter, count, phaseOffsetDeg) {
    var parts = [];
    var step = 360 / count;
    var offset = phaseOffsetDeg || 0;
    for (var i = 0; i < count; i++) {
      var rad = (i * step + offset) * DEG2RAD;
      var cos = Math.cos(rad);
      var sin = Math.sin(rad);
      parts.push(
        'M ' + fmt(rInner * cos) + ' ' + fmt(rInner * sin) +
        ' L ' + fmt(rOuter * cos) + ' ' + fmt(rOuter * sin)
      );
    }
    return parts.join(' ');
  }

  function buildMainspringBarrel(rotGroup, gear, gearGeo, tokens, registry) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;

    var rootR = gear.rootRadius;
    var rimWidth = 7.6;
    var hubCoverR = 23.0;
    var windowOuterR = rootR - rimWidth;
    var cutouts = G.generateSpokedInnerCutout(rootR, hubCoverR, gear.spokes || 5, rimWidth);
    var coverPath = [gearGeo.path].concat(cutouts).join(' ');

    // 1. Recessed barrel drum cavity visible beneath the openworked sector windows
    var cavity = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(rootR - 1.2),
      fill: tokens.barrelCavity
    }, rotGroup);
    registerThemeAttr(registry, cavity, 'fill', 'barrelCavity');

    // Subtle concentric interior drum wall steps
    var drumWall = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(windowOuterR + 1.2),
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 2.2
    }, rotGroup);
    registerThemeAttr(registry, drumWall, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    // 2. Coiled dark tempered mainspring spiral visible through the sector windows
    var springInnerR = hubCoverR - 0.6;
    var springOuterR = windowOuterR - 1.0;
    var springPathD = G.generateHairspringPath(6.5, springInnerR, springOuterR, 0, 28);
    var springGlowD = G.generateHairspringPath(6.5, springInnerR - 0.55, springOuterR - 0.55, 0, 28);

    var springCoils = el('path', {
      d: springPathD,
      fill: 'none',
      stroke: tokens.springCoil,
      'stroke-width': 2.45,
      'stroke-linecap': 'round',
      opacity: 0.92
    }, rotGroup);
    registerThemeAttr(registry, springCoils, 'stroke', 'springCoil');

    var springSheen = el('path', {
      d: springGlowD,
      fill: 'none',
      stroke: tokens.springHighlight,
      'stroke-width': 0.65,
      'stroke-linecap': 'round',
      opacity: 0.44
    }, rotGroup);
    registerThemeAttr(registry, springSheen, 'stroke', 'springHighlight');

    // 3. Outer involute barrel gear + openworked sector lid (evenodd cutout)
    var body = el('path', {
      d: coverPath,
      fill: 'url(#grad-gear-barrel)',
      'fill-rule': 'evenodd',
      stroke: tokens.gearStroke,
      'stroke-opacity': tokens.gearStrokeOpacity,
      'stroke-width': 1.05,
      'stroke-linejoin': 'round'
    }, rotGroup);
    registerThemeAttr(registry, body, 'stroke', 'gearStroke', 'gearStrokeOpacity');

    // Subtle satin-brush metal grain across lid and teeth
    el('path', {
      d: coverPath,
      fill: 'url(#pat-satin-brush)',
      'fill-rule': 'evenodd',
      opacity: 0.72
    }, rotGroup);

    // 4. Radial sunburst brushing lines on outer rim & central flange (no clipPath overhead)
    var outerRayLight = el('path', {
      d: createRadialRaysPath(windowOuterR + 0.6, rootR - 0.8, 72, 0),
      fill: 'none',
      stroke: tokens.rayLight,
      'stroke-opacity': tokens.rayLightOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, outerRayLight, 'stroke', 'rayLight', 'rayLightOpacity');

    var outerRayDark = el('path', {
      d: createRadialRaysPath(windowOuterR + 0.6, rootR - 0.8, 72, 2.5),
      fill: 'none',
      stroke: tokens.rayDark,
      'stroke-opacity': tokens.rayDarkOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, outerRayDark, 'stroke', 'rayDark', 'rayDarkOpacity');

    var flangeRayLight = el('path', {
      d: createRadialRaysPath(12.2, hubCoverR - 0.6, 48, 0),
      fill: 'none',
      stroke: tokens.rayLight,
      'stroke-opacity': tokens.rayLightOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, flangeRayLight, 'stroke', 'rayLight', 'rayLightOpacity');

    var flangeRayDark = el('path', {
      d: createRadialRaysPath(12.2, hubCoverR - 0.6, 48, 3.75),
      fill: 'none',
      stroke: tokens.rayDark,
      'stroke-opacity': tokens.rayDarkOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, flangeRayDark, 'stroke', 'rayDark', 'rayDarkOpacity');

    // 5. Machined chamfer / anglage bevel highlights framing the rims and sector windows
    if (cutouts.length > 0) {
      var cutoutBevel = el('path', {
        d: cutouts.join(' '),
        fill: 'none',
        stroke: tokens.bevelHighlight,
        'stroke-opacity': tokens.bevelHighlightOpacity,
        'stroke-width': 0.85,
        'stroke-linejoin': 'round'
      }, rotGroup);
      registerThemeAttr(registry, cutoutBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');
    }

    var outerRimBevel = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(rootR - 1.25),
      fill: 'none',
      stroke: tokens.bevelHighlight,
      'stroke-opacity': tokens.bevelHighlightOpacity,
      'stroke-width': 0.8
    }, rotGroup);
    registerThemeAttr(registry, outerRimBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');

    var outerWinGroove = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(windowOuterR + 1.8),
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 0.75
    }, rotGroup);
    registerThemeAttr(registry, outerWinGroove, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    // 6. Stepped chamfered pressure ring (retaining collar around ratchet arbor)
    var flangeRim = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(hubCoverR - 0.5),
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 0.85
    }, rotGroup);
    registerThemeAttr(registry, flangeRim, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    el('circle', {
      cx: 0,
      cy: 0,
      r: 19.6,
      fill: 'none',
      stroke: 'url(#grad-bridge-edge)',
      'stroke-width': 1.65
    }, rotGroup);

    var pressureGroove = el('circle', {
      cx: 0,
      cy: 0,
      r: 18.6,
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, pressureGroove, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    // 7. Three micro screws spaced symmetrically (120°) on the retaining flange
    var microAngles = [0, 120, 240];
    var microSlots = [24, -38, 66];
    var microOrbit = 15.6;
    for (var s = 0; s < microAngles.length; s++) {
      var rad = microAngles[s] * DEG2RAD;
      createMicroScrew(
        rotGroup,
        microOrbit * Math.cos(rad),
        microOrbit * Math.sin(rad),
        2.15,
        microSlots[s],
        tokens,
        registry
      );
    }

    // 8. Center grand sunburst ratchet screw
    var seat = el('circle', {
      cx: 0,
      cy: 0,
      r: 11.9,
      fill: tokens.socketFill,
      opacity: 0.72
    }, rotGroup);
    registerThemeAttr(registry, seat, 'fill', 'socketFill');

    var ratchetRim = el('circle', {
      cx: 0,
      cy: 0,
      r: 10.7,
      fill: 'url(#grad-gear-steel)',
      stroke: tokens.gearStroke,
      'stroke-opacity': tokens.gearStrokeOpacity,
      'stroke-width': 0.75
    }, rotGroup);
    registerThemeAttr(registry, ratchetRim, 'stroke', 'gearStroke', 'gearStrokeOpacity');

    var ratchetFace = el('circle', {
      cx: 0,
      cy: 0,
      r: 8.85,
      fill: 'url(#grad-gear-barrel)',
      stroke: tokens.bevelHighlight,
      'stroke-opacity': tokens.bevelHighlightOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, ratchetFace, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');

    var soleilLight = el('path', {
      d: createRadialRaysPath(2.0, 8.5, 24, 0),
      fill: 'none',
      stroke: tokens.rayLight,
      'stroke-opacity': tokens.rayLightOpacity * 1.4,
      'stroke-width': 0.55
    }, rotGroup);
    registerThemeAttr(registry, soleilLight, 'stroke', 'rayLight', 'rayLightOpacity', 1.4);

    var soleilDark = el('path', {
      d: createRadialRaysPath(2.0, 8.5, 24, 7.5),
      fill: 'none',
      stroke: tokens.rayDark,
      'stroke-opacity': tokens.rayDarkOpacity * 1.1,
      'stroke-width': 0.55
    }, rotGroup);
    registerThemeAttr(registry, soleilDark, 'stroke', 'rayDark', 'rayDarkOpacity', 1.1);

    // Machined flat-head ratchet slot with top-edge glint
    var slotGroup = el('g', { transform: 'rotate(-28)' }, rotGroup);
    el('line', {
      x1: -7.5,
      y1: -1.35,
      x2: 7.5,
      y2: -1.35,
      stroke: '#ffffff',
      'stroke-opacity': 0.28,
      'stroke-width': 0.75,
      'stroke-linecap': 'round'
    }, slotGroup);

    var ratchetSlot = el('line', {
      x1: -7.6,
      y1: 0,
      x2: 7.6,
      y2: 0,
      stroke: tokens.screwSlot,
      'stroke-width': 2.15,
      'stroke-linecap': 'round'
    }, slotGroup);
    registerThemeAttr(registry, ratchetSlot, 'stroke', 'screwSlot');

    el('circle', {
      cx: -3.2,
      cy: -3.4,
      r: 1.5,
      fill: '#ffffff',
      opacity: 0.22
    }, rotGroup);
  }

  function buildSpokedWheel(rotGroup, gear, combinedPath, cutouts, rimWidth, tokens, registry) {
    var el = ns.SvgDefs.el;
    var rootR = gear.rootRadius;
    var hubR = gear.hubRadius;
    var finishGrad = getFinishGradient(gear.finish);

    // 1. Razor-sharp involute wheel body with evenodd spoked cutouts
    var body = el('path', {
      d: combinedPath,
      fill: finishGrad,
      'fill-rule': 'evenodd',
      stroke: tokens.gearStroke,
      'stroke-opacity': tokens.gearStrokeOpacity,
      'stroke-width': 0.95,
      'stroke-linejoin': 'round'
    }, rotGroup);
    registerThemeAttr(registry, body, 'stroke', 'gearStroke', 'gearStrokeOpacity');

    // 2. Subtle satin-brush metallic grain overlay
    el('path', {
      d: combinedPath,
      fill: 'url(#pat-satin-brush)',
      'fill-rule': 'evenodd',
      opacity: gear.finish === 'pinion' ? 0.65 : 0.78
    }, rotGroup);

    // 3. Hand-beveled anglage rim & cutout accent lines
    if (cutouts.length > 0) {
      var spokeBevel = el('path', {
        d: cutouts.join(' '),
        fill: 'none',
        stroke: tokens.bevelHighlight,
        'stroke-opacity': tokens.bevelHighlightOpacity,
        'stroke-width': 0.62,
        'stroke-linejoin': 'round'
      }, rotGroup);
      registerThemeAttr(registry, spokeBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');
    }

    var outerBevel = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(rootR - 1.15),
      fill: 'none',
      stroke: tokens.bevelHighlight,
      'stroke-opacity': tokens.bevelHighlightOpacity,
      'stroke-width': 0.68
    }, rotGroup);
    registerThemeAttr(registry, outerBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');

    var midBevel = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(rootR - rimWidth * 0.52),
      fill: 'none',
      stroke: tokens.bevelHighlight,
      'stroke-opacity': tokens.bevelHighlightOpacity * 0.68,
      'stroke-width': 0.5
    }, rotGroup);
    registerThemeAttr(registry, midBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity', 0.68);

    var innerRimShadow = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(rootR - rimWidth + 0.55),
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 0.72
    }, rotGroup);
    registerThemeAttr(registry, innerRimShadow, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    var hubOuterBevel = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(hubR + 0.35),
      fill: 'none',
      stroke: tokens.bevelShadow,
      'stroke-opacity': tokens.bevelShadowOpacity,
      'stroke-width': 0.65
    }, rotGroup);
    registerThemeAttr(registry, hubOuterBevel, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

    var hubInnerBevel = el('circle', {
      cx: 0,
      cy: 0,
      r: fmt(hubR - 0.65),
      fill: 'none',
      stroke: tokens.bevelHighlight,
      'stroke-opacity': tokens.bevelHighlightOpacity,
      'stroke-width': 0.68
    }, rotGroup);
    registerThemeAttr(registry, hubInnerBevel, 'stroke', 'bevelHighlight', 'bevelHighlightOpacity');

    // 4. Central bearing assembly
    if (gear.finish === 'pinion') {
      // Pinion center: chamfered collar + thermally blued small screw
      var pinSocket = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(hubR * 0.74),
        fill: tokens.socketFill,
        opacity: 0.72
      }, rotGroup);
      registerThemeAttr(registry, pinSocket, 'fill', 'socketFill');

      var pinCollar = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(hubR * 0.66),
        fill: 'url(#grad-gear-steel)',
        stroke: tokens.collarStroke,
        'stroke-width': 0.55
      }, rotGroup);
      registerThemeAttr(registry, pinCollar, 'stroke', 'collarStroke');

      createMicroScrew(rotGroup, 0, 0, hubR * 0.52, 32, tokens, registry);
    } else {
      // Gold & Steel wheels: gold chaton setting + ruby jewel bearing + steel pivot + specular glint
      var chatonR = hubR * 0.62;
      var rubyR = chatonR * 0.70;

      var socket = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(chatonR + 0.9),
        fill: tokens.socketFill,
        opacity: 0.68
      }, rotGroup);
      registerThemeAttr(registry, socket, 'fill', 'socketFill');

      var chaton = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(chatonR),
        fill: 'url(#grad-gear-gold)',
        stroke: tokens.collarStroke,
        'stroke-width': 0.55
      }, rotGroup);
      registerThemeAttr(registry, chaton, 'stroke', 'collarStroke');

      var bezelEdge = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(chatonR * 0.77),
        fill: 'none',
        stroke: tokens.bevelShadow,
        'stroke-opacity': tokens.bevelShadowOpacity,
        'stroke-width': 0.55
      }, rotGroup);
      registerThemeAttr(registry, bezelEdge, 'stroke', 'bevelShadow', 'bevelShadowOpacity');

      el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(rubyR),
        fill: 'url(#grad-jewel)'
      }, rotGroup);

      // Polished wheel arbor pivot emerging through jewel center
      var pivot = el('circle', {
        cx: 0,
        cy: 0,
        r: fmt(chatonR * 0.24),
        fill: 'url(#grad-gear-steel)',
        stroke: tokens.pivotStroke,
        'stroke-width': 0.45
      }, rotGroup);
      registerThemeAttr(registry, pivot, 'stroke', 'pivotStroke');

      // Crisp specular jewel glint
      el('circle', {
        cx: fmt(-rubyR * 0.34),
        cy: fmt(-rubyR * 0.36),
        r: fmt(Math.max(0.85, rubyR * 0.25)),
        fill: '#ffffff',
        opacity: 0.80
      }, rotGroup);
    }
  }

  function applyTokens(registry, tokens) {
    for (var i = 0; i < registry.length; i++) {
      var item = registry[i];
      if (!item || !item.node) continue;
      if (tokens[item.tokenKey] !== undefined) {
        item.node.setAttribute(item.attr, String(tokens[item.tokenKey]));
      }
      if (item.opacityKey && tokens[item.opacityKey] !== undefined) {
        var opAttr = item.attr === 'stroke' ? 'stroke-opacity' : 'opacity';
        var opVal = Math.min(1, tokens[item.opacityKey] * item.opacityScale);
        item.node.setAttribute(opAttr, String(opVal));
      }
    }
  }

  function mount(layer, gearTrain, theme) {
    if (!layer || !Array.isArray(gearTrain)) {
      return {
        update: function () {},
        applyTheme: function () {}
      };
    }

    var el = ns.SvgDefs.el;
    var G = ns.Geometry;

    layer.innerHTML = '';

    var tokens = getThemeTokens(theme);
    var themeRegistry = [];
    var entries = [];

    // Sort a shallow copy by zOrder ascending so higher wheels layer cleanly above lower ones
    var sorted = gearTrain.slice().sort(function (a, b) {
      return (a.zOrder || 0) - (b.zOrder || 0);
    });

    for (var i = 0; i < sorted.length; i++) {
      var g = sorted[i];
      var isBarrel = g.finish === 'barrel';
      var gearGeo = G.generateInvoluteGearPath(g.teeth, g.module, 20);
      var rimWidth = isBarrel ? 7.6 : clamp(g.rootRadius * 0.145, 3.6, 6.0);
      var cutouts = isBarrel
        ? []
        : G.generateSpokedInnerCutout(g.rootRadius, g.hubRadius, g.spokes, rimWidth);
      var combinedPath = isBarrel
        ? gearGeo.path
        : [gearGeo.path].concat(cutouts).join(' ');

      var phaseAngle = typeof g.phaseOffsetDeg === 'number' ? g.phaseOffsetDeg : 0;
      var phaseFixed = phaseAngle.toFixed(4);

      // Outer non-rotating assembly holds the fixed-offset shadow anchor + rotating wheel group
      var assembly = el('g', {
        class: 'gear-assembly',
        'data-gear-assembly': g.id
      }, layer);

      // Lightweight non-blurred drop shadow fixed at offset (+2, +3) in dial coordinates
      var shadowAnchor = el('g', {
        class: 'gear-shadow-anchor',
        transform: 'translate(' + g.x + ',' + g.y + ')'
      }, assembly);

      var shadowEl = el('path', {
        class: 'gear-shadow',
        d: combinedPath,
        fill: tokens.shadowFill,
        'fill-rule': 'evenodd',
        opacity: tokens.shadowOpacity,
        transform: 'translate(2, 3) rotate(' + phaseFixed + ')'
      }, shadowAnchor);
      registerThemeAttr(themeRegistry, shadowEl, 'fill', 'shadowFill', 'shadowOpacity');

      // Rotating gear group strictly matching positioning & diagnostic attributes
      var rotGroup = el('g', {
        id: 'gear-' + g.id,
        class: 'movement-gear',
        'data-gear-id': g.id,
        'data-teeth': g.teeth,
        'data-direction': g.direction,
        'data-speed-ratio': g.speedRatio,
        'data-parent-id': g.parentId || '',
        'data-phase-offset': phaseAngle,
        'data-current-angle': phaseFixed,
        transform: 'translate(' + g.x + ',' + g.y + ') rotate(' + phaseAngle + ')'
      }, assembly);

      if (isBarrel) {
        buildMainspringBarrel(rotGroup, g, gearGeo, tokens, themeRegistry);
      } else {
        buildSpokedWheel(rotGroup, g, combinedPath, cutouts, rimWidth, tokens, themeRegistry);
      }

      entries.push({
        gear: g,
        rotGroup: rotGroup,
        shadowEl: shadowEl
      });
    }

    function update(baseAngleDeg) {
      var angles = G.computeGearAngles(gearTrain, baseAngleDeg);
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        var g = entry.gear;
        var angle = typeof angles[g.id] === 'number' ? angles[g.id] : (g.phaseOffsetDeg || 0);
        var angleFixed = angle.toFixed(4);
        entry.rotGroup.setAttribute(
          'transform',
          'translate(' + g.x + ',' + g.y + ') rotate(' + angleFixed + ')'
        );
        entry.rotGroup.setAttribute('data-current-angle', angleFixed);
        entry.shadowEl.setAttribute(
          'transform',
          'translate(2, 3) rotate(' + angleFixed + ')'
        );
      }
    }

    function applyTheme(nextTheme) {
      var nextTokens = getThemeTokens(nextTheme);
      applyTokens(themeRegistry, nextTokens);
    }

    return {
      update: update,
      applyTheme: applyTheme
    };
  }

  ns.GearTrainRenderer = {
    mount: mount
  };
})(typeof window !== 'undefined' ? window : globalThis);
