/**
 * WatchApp.TourbillonRenderer
 * Haute-horlogerie Flying Tourbillon renderer positioned at 6 o'clock (500, 646).
 * Includes:
 * - Stepped double-beveled outer bezel with 60 uniform small-seconds ticks
 * - Deep openworked cavity with concentric perlage rings and lower support arc
 * - Rotating 3-arm lyre-style openworked cage with luminous small-seconds pointer
 * - Eccentric spoked Swiss club-tooth escape wheel (15 teeth, 8Hz stepping)
 * - Swiss anchor pallet fork with twin ruby pallet stones (±6.5° flip)
 * - Free-sprung balance wheel with 3 slender spokes and 8 gold inertia weights (4Hz)
 * - Dynamic breathing Archimedean spiral hairspring with floating shadow
 * - Fixed ultra-slender horizontal arched bridge with blued screws and gold chaton ruby
 *
 * Pure browser IIFE with zero external dependencies.
 * Exposed as window.WatchApp.TourbillonRenderer (and globalThis.WatchApp.TourbillonRenderer).
 */
(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});

  var DEG2RAD = Math.PI / 180;
  var ESCAPE_POS = Object.freeze({ x: 24, y: -18, outerR: 22, innerR: 13.5, teeth: 15 });
  var PALLET_POS = Object.freeze({ x: 10, y: 4 });
  var PALLET_TO_ESCAPE_DEG = Math.atan2(ESCAPE_POS.y - PALLET_POS.y, ESCAPE_POS.x - PALLET_POS.x) * (180 / Math.PI);

  var BALANCE_OUTER_R = 46;
  var BALANCE_INNER_R = 41.6;
  var CAGE_OUTER_R = 72.4;
  var CAGE_INNER_R = 69.2;

  var HAIRSPRING_TURNS = 4.5;
  var HAIRSPRING_INNER_R = 6.2;
  var HAIRSPRING_OUTER_R = 31.5;
  var HAIRSPRING_PPT = 26;

  function fmt(num) {
    var rounded = Math.round(num * 1000) / 1000;
    return rounded === 0 ? '0' : String(rounded);
  }

  function finiteOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }

  function annulusPath(rOut, rIn) {
    return [
      'M', -rOut, 0,
      'A', rOut, rOut, 0, 1, 0, rOut, 0,
      'A', rOut, rOut, 0, 1, 0, -rOut, 0, 'Z',
      'M', -rIn, 0,
      'A', rIn, rIn, 0, 1, 1, rIn, 0,
      'A', rIn, rIn, 0, 1, 1, -rIn, 0, 'Z'
    ].join(' ');
  }

  function buildBridgePath() {
    // Ultra-slender horizontal arched bridge spanning x = -86..+86 (>88% balance visibility)
    return [
      'M 0 -11.2',
      'C 6.6 -11.2 9.8 -6.8 11.6 -3.2',
      'C 24 -2.0 54 -2.0 72.6 -3.2',
      'C 74.6 -4.9 76.8 -6.4 79.6 -6.4',
      'C 83.2 -6.4 86.0 -3.6 86.0 0',
      'C 86.0 3.6 83.2 6.4 79.6 6.4',
      'C 76.8 6.4 74.6 4.9 72.6 3.2',
      'C 54 2.0 24 2.0 11.6 3.2',
      'C 9.8 6.8 6.6 11.2 0 11.2',
      'C -6.6 11.2 -9.8 6.8 -11.6 3.2',
      'C -24 2.0 -54 2.0 -72.6 3.2',
      'C -74.6 4.9 -76.8 6.4 -79.6 6.4',
      'C -83.2 6.4 -86.0 3.6 -86.0 0',
      'C -86.0 -3.6 -83.2 -6.4 -79.6 -6.4',
      'C -76.8 -6.4 -74.6 -4.9 -72.6 -3.2',
      'C -54 -2.0 -24 -2.0 -11.6 -3.2',
      'C -9.8 -6.8 -6.6 -11.2 0 -11.2',
      'Z'
    ].join(' ');
  }

  function buildLyreArmPath() {
    // Openworked double-blade lyre arm pointing toward -Y (12 o'clock / local -90°)
    return [
      'M -5.8 -69.6',
      'C -11.2 -55.0 -9.4 -36.0 -4.2 -10.4',
      'L -1.8 -10.4',
      'C -5.0 -34.5 -7.4 -52.5 -2.2 -69.6',
      'Z',
      'M 5.8 -69.6',
      'C 11.2 -55.0 9.4 -36.0 4.2 -10.4',
      'L 1.8 -10.4',
      'C 5.0 -34.5 7.4 -52.5 2.2 -69.6',
      'Z'
    ].join(' ');
  }

  function buildBalanceSpokePath() {
    // Ultra-slender beveled spoke pointing along +X with delicate rim/hub fillets
    return [
      'M 6.0 -1.55',
      'Q 10.5 -1.1 13.5 -0.95',
      'L 36.2 -0.95',
      'Q 39.8 -1.05 42.2 -2.65',
      'L 42.2 2.65',
      'Q 39.8 1.05 36.2 0.95',
      'L 13.5 0.95',
      'Q 10.5 1.1 6.0 1.55',
      'Z'
    ].join(' ');
  }

  function renderBridgeScrew(el, parent, x, y, r, angleDeg) {
    var g = el('g', { transform: 'translate(' + fmt(x) + ' ' + fmt(y) + ') rotate(' + fmt(angleDeg) + ')' }, parent);
    el('circle', { cx: 0, cy: 0, r: fmt(r + 0.8), fill: '#000000', opacity: 0.48 }, g);
    el('circle', { cx: 0, cy: 0, r: fmt(r), fill: 'url(#grad-screw)' }, g);
    el('line', {
      x1: fmt(-r * 0.72), y1: 0, x2: fmt(r * 0.72), y2: 0,
      stroke: '#02060d', 'stroke-width': 1.15, 'stroke-linecap': 'round'
    }, g);
    el('circle', { cx: fmt(-r * 0.28), cy: fmt(-r * 0.28), r: fmt(r * 0.22), fill: '#ffffff', opacity: 0.36 }, g);
    return g;
  }

  function renderPalletFork(el, parent) {
    // Positioned at (10, 4); inner static rotation aims +X straight at escape wheel (24, -18)
    var mountGroup = el('g', {
      id: 'tourbillon-pallet-mount',
      transform: 'translate(' + PALLET_POS.x + ' ' + PALLET_POS.y + ')'
    }, parent);

    var forkGroup = el('g', {
      id: 'tourbillon-pallet-fork',
      'data-angle-deg': '0',
      transform: 'rotate(0)'
    }, mountGroup);

    var oriented = el('g', {
      transform: 'rotate(' + fmt(PALLET_TO_ESCAPE_DEG) + ')'
    }, forkGroup);

    // Subtle cast shadow
    el('path', {
      d: 'M -10.2 -2.1 L -7.4 -1.2 L 0.2 -2.0 Q 5.2 -7.4 9.0 -13.6 L 10.6 -12.6 Q 6.8 -6.4 3.2 -0.6 L 3.2 0.6 Q 6.8 6.4 10.6 12.6 L 9.0 13.6 Q 5.2 7.4 0.2 2.0 L -7.4 1.2 L -10.2 2.1 L -8.4 0 Z',
      fill: '#000000',
      opacity: 0.42,
      transform: 'translate(0.5 1.1)'
    }, oriented);

    // Polished Swiss anchor lever body + twin embracing pallet arms + forked tail horns
    el('path', {
      d: [
        'M -10.4 -2.2',
        'L -7.2 -1.0',
        'L -1.2 -1.4',
        'Q 3.8 -6.2 8.2 -13.4',
        'L 10.2 -12.3',
        'Q 6.6 -5.8 3.0 -0.9',
        'L 3.0 0.9',
        'Q 6.6 5.8 10.2 12.3',
        'L 8.2 13.4',
        'Q 3.8 6.2 -1.2 1.4',
        'L -7.2 1.0',
        'L -10.4 2.2',
        'L -8.6 0.6',
        'L -7.5 0',
        'L -8.6 -0.6',
        'Z'
      ].join(' '),
      fill: 'url(#grad-tourb-cage)',
      stroke: '#000000',
      'stroke-opacity': 0.42,
      'stroke-width': 0.45,
      'stroke-linejoin': 'round'
    }, oriented);

    // Tiny safety guard pin (dart) centered in the fork notch
    el('line', {
      x1: -7.5, y1: 0, x2: -9.8, y2: 0,
      stroke: 'url(#grad-gear-gold)',
      'stroke-width': 0.9,
      'stroke-linecap': 'round'
    }, oriented);

    // Twin ruby pallet impulse stones locked into entry & exit arms
    el('rect', {
      x: 7.3, y: -15.4, width: 2.5, height: 4.8, rx: 0.4,
      fill: 'url(#grad-jewel)',
      stroke: '#4d061b',
      'stroke-width': 0.35,
      transform: 'rotate(24 8.55 -13.0)'
    }, oriented);
    el('circle', { cx: 8.1, cy: -13.6, r: 0.45, fill: '#ffffff', opacity: 0.68 }, oriented);

    el('rect', {
      x: 7.3, y: 10.6, width: 2.5, height: 4.8, rx: 0.4,
      fill: 'url(#grad-jewel)',
      stroke: '#4d061b',
      'stroke-width': 0.35,
      transform: 'rotate(-24 8.55 13.0)'
    }, oriented);
    el('circle', { cx: 8.1, cy: 12.4, r: 0.45, fill: '#ffffff', opacity: 0.68 }, oriented);

    // Pallet pivot hub cap
    el('circle', { cx: 0, cy: 0, r: 2.25, fill: 'url(#grad-gear-gold)', stroke: '#000000', 'stroke-opacity': 0.38, 'stroke-width': 0.4 }, oriented);
    el('circle', { cx: 0, cy: 0, r: 0.85, fill: '#0b0e14', opacity: 0.72 }, oriented);

    return forkGroup;
  }

  function mount(layer, theme, lumeLayer) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    var T = G.TOURBILLON;
    var cx = T.cx;
    var cy = T.cy;

    layer.innerHTML = '';
    var tourbLumeMarker = null;
    if (lumeLayer) {
      lumeLayer.innerHTML = '';
      var tlAnchor = el('g', { transform: 'translate(' + cx + ' ' + cy + ')' }, lumeLayer);
      var tlGroup = el('g', { class: 'lume-group' }, tlAnchor);
      tourbLumeMarker = el('g', {
        id: 'tourbillon-lume-marker',
        transform: 'rotate(0)'
      }, tlGroup);
      el('path', {
        d: 'M0,-80.2 L3.1,-72.8 L-3.1,-72.8 Z',
        class: 'lume-inlay',
        fill: 'url(#grad-lume-fill)'
      }, tourbLumeMarker);
      el('circle', {
        cx: 0, cy: 0, r: 2.2,
        class: 'lume-inlay',
        fill: 'url(#grad-lume-fill)',
        opacity: 0.72
      }, tlGroup);
    }

    var root = el('g', { id: 'tourbillon-root' }, layer);
    var bezelLocal = el('g', { id: 'tourbillon-bezel', transform: 'translate(' + cx + ' ' + cy + ')' }, root);

    // -------------------------------------------------------------------------
    // 1. Outer Stepped Bezel Ring (r = 82..92) + 60 Uniform Small-Seconds Ticks
    // -------------------------------------------------------------------------
    el('circle', { cx: 0, cy: 0, r: T.bezelRadius + 2.2, fill: '#000000', opacity: 0.46 }, bezelLocal);
    el('circle', {
      cx: 0, cy: 0, r: T.bezelRadius,
      fill: 'url(#grad-bezel-outer)',
      stroke: '#000000', 'stroke-opacity': 0.5, 'stroke-width': 0.9
    }, bezelLocal);
    // Crisp outer chamfer highlight
    el('circle', {
      cx: 0, cy: 0, r: T.bezelRadius - 1.1,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.34, 'stroke-width': 1.2
    }, bezelLocal);
    // Mid stepped bevel shoulder
    el('circle', {
      cx: 0, cy: 0, r: 89.6,
      fill: 'url(#grad-bezel-inner)',
      stroke: '#000000', 'stroke-opacity': 0.42, 'stroke-width': 0.85
    }, bezelLocal);

    // Recessed dark anodized small-seconds chapter flange for razor-sharp tick contrast
    var trackRing = el('circle', {
      cx: 0, cy: 0, r: 85.1,
      fill: 'none',
      stroke: theme.tourbillon.cavityEdge,
      'stroke-width': 6.2
    }, bezelLocal);
    trackRing.setAttribute('data-theme-stroke', 'tourbillon.cavityEdge');

    // Outer trench & inner polished aperture lip framing the 60-second scale
    el('circle', {
      cx: 0, cy: 0, r: 88.2,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.65, 'stroke-width': 1.2
    }, bezelLocal);
    el('circle', {
      cx: 0, cy: 0, r: 82.1,
      fill: 'none', stroke: 'url(#grad-bezel-outer)', 'stroke-width': 1.4
    }, bezelLocal);

    // 60 uniform polar small-seconds ticks (0° = 12 o'clock)
    var tickNodes = [];
    var ticksGroup = el('g', { id: 'tourbillon-seconds-ticks' }, bezelLocal);
    for (var ti = 0; ti < 60; ti += 1) {
      var tickDeg = ti * 6;
      var rad = (tickDeg - 90) * DEG2RAD;
      var isMajor = ti % 5 === 0;
      var isCardinal = ti % 15 === 0;
      var rIn = isMajor ? 82.9 : 84.1;
      var rOut = isMajor ? 87.5 : 87.0;
      var tick = el('line', {
        x1: fmt(Math.cos(rad) * rIn),
        y1: fmt(Math.sin(rad) * rIn),
        x2: fmt(Math.cos(rad) * rOut),
        y2: fmt(Math.sin(rad) * rOut),
        stroke: theme.tourbillon.trackTick,
        'stroke-width': isCardinal ? 1.65 : (isMajor ? 1.35 : 0.8),
        'stroke-opacity': isMajor ? 0.96 : 0.72,
        'stroke-linecap': 'round',
        'data-tick-index': ti,
        'data-angle-deg': tickDeg
      }, ticksGroup);
      tick.setAttribute('data-theme-stroke', 'tourbillon.trackTick');
      tickNodes.push(tick);
    }

    // -------------------------------------------------------------------------
    // 2. Deep Openworked Inner Cavity (clipped to apertureRadius = 82 in root coords)
    // -------------------------------------------------------------------------
    var cavityClipped = el('g', { id: 'tourbillon-cavity', 'clip-path': 'url(#clip-tourbillon)' }, root);
    var local = el('g', { transform: 'translate(' + cx + ' ' + cy + ')' }, cavityClipped);

    el('circle', { cx: 0, cy: 0, r: T.apertureRadius, fill: 'url(#grad-tourb-cavity)' }, local);

    // Subtle concentric azurage / engine-turned perlage depth rings
    var perlageRingNodes = [];
    var cavityPattern = el('g', { id: 'tourbillon-cavity-perlage' }, local);
    var radii = [16, 26, 36, 46, 56, 66, 74, 79];
    for (var ri = 0; ri < radii.length; ri += 1) {
      el('circle', {
        cx: 0, cy: 0, r: radii[ri],
        fill: 'none',
        stroke: ri % 2 === 0 ? '#ffffff' : '#000000',
        'stroke-opacity': ri % 2 === 0 ? 0.06 : 0.24,
        'stroke-width': 0.65
      }, cavityPattern);
    }
    for (var pi = 0; pi < 12; pi += 1) {
      var prRad = pi * 30 * DEG2RAD;
      var pNode = el('circle', {
        cx: fmt(Math.cos(prRad) * 62),
        cy: fmt(Math.sin(prRad) * 62),
        r: 11.4,
        fill: 'none',
        stroke: theme.dial.perlageColor,
        'stroke-opacity': 0.28,
        'stroke-width': 0.65
      }, cavityPattern);
      perlageRingNodes.push(pNode);
    }

    // Fixed recessed lower support arc for authentic 3D depth separation
    var lowerSupport = el('g', { id: 'tourbillon-lower-support', opacity: 0.72 }, local);
    el('path', {
      d: 'M -74 36 Q 0 60 74 36 L 78 52 Q 0 74 -78 52 Z',
      fill: '#000000', opacity: 0.45
    }, lowerSupport);
    el('path', {
      d: 'M -72 34 Q 0 58 72 34 L 74 44 Q 0 66 -74 44 Z',
      fill: 'url(#grad-tourb-cage)',
      opacity: 0.26,
      stroke: 'url(#grad-tourb-cage)',
      'stroke-opacity': 0.35,
      'stroke-width': 0.7
    }, lowerSupport);
    // Faint fixed bottom cross strut anchoring deep behind center staff
    el('path', {
      d: 'M -82 -2.2 L 82 -2.2 L 82 2.2 L -82 2.2 Z',
      fill: '#000000',
      opacity: 0.28
    }, lowerSupport);
    el('circle', { cx: 0, cy: 0, r: 10.5, fill: 'url(#grad-gear-gold)', opacity: 0.24 }, lowerSupport);

    // Inner vertical well wall shadow giving deep recessed chamber look
    el('circle', {
      cx: 0, cy: 0, r: T.apertureRadius - 0.6,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.68, 'stroke-width': 5.8
    }, local);
    el('path', {
      d: 'M -76 28 A 81 81 0 0 1 76 -28',
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.42, 'stroke-width': 4.5
    }, local);

    // -------------------------------------------------------------------------
    // 3. Rotating 3-Arm Flying Tourbillon Cage (1 rev / min)
    // -------------------------------------------------------------------------
    var cageGroup = el('g', {
      id: 'tourbillon-cage',
      'data-angle-deg': '0',
      transform: 'rotate(0)'
    }, local);

    // 3a. Lower carriage frame depth ring & matched hollow lyre base (keeps center openings pure)
    var lowerArmPath = buildLyreArmPath();
    var armAngles = [0, 120, 240];
    var lowerCage = el('g', { id: 'tourbillon-cage-lower', opacity: 0.38 }, cageGroup);
    el('path', {
      d: annulusPath(CAGE_OUTER_R + 0.5, CAGE_INNER_R - 0.5),
      fill: '#000000',
      'fill-rule': 'evenodd',
      opacity: 0.52,
      transform: 'translate(0 2.0)'
    }, lowerCage);
    for (var la = 0; la < armAngles.length; la += 1) {
      el('path', {
        d: lowerArmPath,
        fill: '#000000',
        opacity: 0.42,
        transform: 'translate(0 2.4) rotate(' + armAngles[la] + ')'
      }, lowerCage);
    }

    // 3b. Eccentric Swiss Club-Tooth Escape Wheel at (24, -18), 15 teeth, 8Hz stepping
    var escapeOuterPath = G.generateEscapeWheelPath(ESCAPE_POS.teeth, ESCAPE_POS.outerR, ESCAPE_POS.innerR);
    var escapeCutouts = G.generateSpokedInnerCutout(ESCAPE_POS.innerR, 4.2, 3, 2.2);
    var escapeFullPath = escapeCutouts && escapeCutouts.length > 0
      ? escapeOuterPath + ' ' + escapeCutouts.join(' ')
      : escapeOuterPath;

    var escapeMount = el('g', {
      id: 'tourbillon-escape-mount',
      transform: 'translate(' + ESCAPE_POS.x + ' ' + ESCAPE_POS.y + ')'
    }, cageGroup);
    var escapeGroup = el('g', {
      id: 'tourbillon-escape-wheel',
      'data-angle-deg': '0',
      transform: 'rotate(0)'
    }, escapeMount);

    el('path', {
      d: escapeFullPath,
      fill: '#000000',
      'fill-rule': 'evenodd',
      opacity: 0.44,
      transform: 'translate(0.6 1.4)'
    }, escapeGroup);
    el('path', {
      d: escapeFullPath,
      fill: 'url(#grad-tourb-escape)',
      'fill-rule': 'evenodd',
      stroke: '#000000',
      'stroke-opacity': 0.36,
      'stroke-width': 0.45,
      'stroke-linejoin': 'round'
    }, escapeGroup);
    el('circle', { cx: 0, cy: 0, r: 4.3, fill: 'url(#grad-tourb-escape)', stroke: '#000000', 'stroke-opacity': 0.32, 'stroke-width': 0.4 }, escapeGroup);
    el('circle', { cx: 0, cy: 0, r: 2.15, fill: 'url(#grad-jewel)' }, escapeGroup);
    el('circle', { cx: -0.65, cy: -0.65, r: 0.6, fill: '#ffffff', opacity: 0.65 }, escapeGroup);

    // 3c. Swiss Lever Pallet Fork at (10, 4) with twin ruby pallet stones
    var forkGroup = renderPalletFork(el, cageGroup);

    // 3d. Free-Sprung Balance Wheel at (0, 0) — r = 46, 3 slender spokes, 8 gold weights
    var balanceGroup = el('g', {
      id: 'tourbillon-balance-wheel',
      'data-angle-deg': '0',
      transform: 'rotate(0)'
    }, cageGroup);

    var balanceRimD = annulusPath(BALANCE_OUTER_R, BALANCE_INNER_R);
    // Cast shadow beneath rim
    el('path', {
      d: balanceRimD,
      fill: '#000000',
      'fill-rule': 'evenodd',
      opacity: 0.46,
      transform: 'translate(0 1.6)'
    }, balanceGroup);

    // 3 ultra-thin skeletonized spokes
    var spokeD = buildBalanceSpokePath();
    for (var sp = 0; sp < 3; sp += 1) {
      var spAng = sp * 120;
      el('path', {
        d: spokeD,
        fill: '#000000',
        opacity: 0.4,
        transform: 'translate(0 1.4) rotate(' + spAng + ')'
      }, balanceGroup);
      el('path', {
        d: spokeD,
        fill: 'url(#grad-tourb-balance)',
        stroke: '#000000',
        'stroke-opacity': 0.32,
        'stroke-width': 0.35,
        transform: 'rotate(' + spAng + ')'
      }, balanceGroup);
    }

    // Metallic chamfered balance rim
    el('path', {
      d: balanceRimD,
      fill: 'url(#grad-tourb-balance)',
      'fill-rule': 'evenodd',
      stroke: '#000000',
      'stroke-opacity': 0.36,
      'stroke-width': 0.45
    }, balanceGroup);
    el('circle', {
      cx: 0, cy: 0, r: BALANCE_OUTER_R - 0.6,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.42, 'stroke-width': 0.7
    }, balanceGroup);
    el('circle', {
      cx: 0, cy: 0, r: (BALANCE_OUTER_R + BALANCE_INNER_R) * 0.5,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.24, 'stroke-width': 0.6
    }, balanceGroup);
    el('circle', {
      cx: 0, cy: 0, r: BALANCE_INNER_R + 0.5,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.28, 'stroke-width': 0.55
    }, balanceGroup);

    // 8 evenly spaced gold micro-inertia regulating screws / timing weights
    for (var wi = 0; wi < 8; wi += 1) {
      var wAng = 22.5 + wi * 45;
      var wg = el('g', { transform: 'rotate(' + fmt(wAng) + ')' }, balanceGroup);
      el('rect', {
        x: 43.2, y: -2.05, width: 4.5, height: 4.1, rx: 0.9,
        fill: '#000000', opacity: 0.42,
        transform: 'translate(0.4 0.9)'
      }, wg);
      el('rect', {
        x: 42.9, y: -2.0, width: 4.7, height: 4.0, rx: 0.85,
        fill: 'url(#grad-gear-gold)',
        stroke: '#000000', 'stroke-opacity': 0.38, 'stroke-width': 0.35
      }, wg);
      el('line', {
        x1: 45.4, y1: -1.75, x2: 45.4, y2: 1.75,
        stroke: '#2a1806', 'stroke-opacity': 0.68, 'stroke-width': 0.65
      }, wg);
      el('rect', {
        x: 43.4, y: -1.5, width: 1.6, height: 1.0, rx: 0.3,
        fill: '#ffffff', opacity: 0.45
      }, wg);
    }

    // Balance hub collet
    el('circle', { cx: 0, cy: 0, r: 6.8, fill: 'url(#grad-tourb-balance)', stroke: '#000000', 'stroke-opacity': 0.38, 'stroke-width': 0.45 }, balanceGroup);
    el('circle', { cx: 0, cy: 0, r: 4.8, fill: 'url(#grad-gear-gold)' }, balanceGroup);

    // 3e. Dynamic Breathing Archimedean Spiral Hairspring (floats above balance wheel)
    var initSpringD = G.generateHairspringPath(HAIRSPRING_TURNS, HAIRSPRING_INNER_R, HAIRSPRING_OUTER_R, 0, HAIRSPRING_PPT);

    var hairspringShadow = el('path', {
      id: 'tourbillon-hairspring-shadow',
      d: initSpringD,
      fill: 'none',
      stroke: '#000000',
      'stroke-opacity': 0.46,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      transform: 'translate(0.5 1.15)'
    }, cageGroup);

    var hairspringPath = el('path', {
      id: 'tourbillon-hairspring',
      d: initSpringD,
      fill: 'none',
      stroke: theme.tourbillon.hairspring,
      'stroke-width': 1.25,
      'stroke-linecap': 'round',
      'data-phase-norm': '0'
    }, cageGroup);
    hairspringPath.setAttribute('data-theme-stroke', 'tourbillon.hairspring');

    // Inner pinned hairspring collet collar anchoring u = 0 cleanly
    el('circle', {
      cx: 0, cy: 0, r: 6.1,
      fill: 'none', stroke: 'url(#grad-gear-gold)', 'stroke-width': 1.4
    }, cageGroup);

    // 3f. Upper 3-Arm Openworked Lyre-Style Carriage Ring + 12 o'clock Small-Seconds Pointer
    var upperCage = el('g', { id: 'tourbillon-cage-upper' }, cageGroup);
    var cageRingD = annulusPath(CAGE_OUTER_R, CAGE_INNER_R);
    var lyreArmD = buildLyreArmPath();

    // Soft cast shadow beneath upper carriage ring
    el('path', {
      d: cageRingD,
      fill: '#000000',
      'fill-rule': 'evenodd',
      opacity: 0.44,
      transform: 'translate(0 1.4)'
    }, upperCage);

    // 3 lyre arms every 120° (arm #0 straight up at -90° SVG / 12 o'clock)
    for (var ua = 0; ua < armAngles.length; ua += 1) {
      var uRot = 'rotate(' + armAngles[ua] + ')';
      el('path', {
        d: lyreArmD,
        fill: '#000000',
        opacity: 0.42,
        transform: 'translate(0 1.4) ' + uRot
      }, upperCage);
      el('path', {
        d: lyreArmD,
        fill: 'url(#grad-tourb-cage)',
        stroke: '#000000',
        'stroke-opacity': 0.36,
        'stroke-width': 0.42,
        'stroke-linejoin': 'round',
        transform: uRot
      }, upperCage);
    }

    // Outer ultra-slim polished carriage ring (r = 69.2..72.4)
    el('path', {
      d: cageRingD,
      fill: 'url(#grad-tourb-cage)',
      'fill-rule': 'evenodd',
      stroke: '#000000',
      'stroke-opacity': 0.38,
      'stroke-width': 0.48
    }, upperCage);
    el('circle', {
      cx: 0, cy: 0, r: CAGE_OUTER_R - 0.55,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.44, 'stroke-width': 0.65
    }, upperCage);

    // Tiny countersunk carriage rivets on outer bosses of arms #1 & #2
    for (var rv = 1; rv < armAngles.length; rv += 1) {
      var rg = el('g', { transform: 'rotate(' + armAngles[rv] + ')' }, upperCage);
      el('circle', { cx: 0, cy: -70.8, r: 1.55, fill: 'url(#grad-gear-gold)', stroke: '#000000', 'stroke-opacity': 0.42, 'stroke-width': 0.35 }, rg);
      el('circle', { cx: -0.45, cy: -71.1, r: 0.45, fill: '#ffffff', opacity: 0.55 }, rg);
    }

    // Central carriage collar ring linking the 3 lyre arms cleanly
    el('path', {
      d: annulusPath(11.1, 7.6),
      fill: '#000000',
      'fill-rule': 'evenodd',
      opacity: 0.42,
      transform: 'translate(0 1.2)'
    }, upperCage);
    el('path', {
      d: annulusPath(11.1, 7.6),
      fill: 'url(#grad-tourb-cage)',
      'fill-rule': 'evenodd',
      stroke: '#000000',
      'stroke-opacity': 0.38,
      'stroke-width': 0.42
    }, upperCage);

    // Small-seconds faceted triangular pointer at 12 o'clock (local -90°)
    var ptrGroup = el('g', { id: 'tourbillon-seconds-pointer' }, upperCage);
    el('path', {
      d: 'M -5.4 -69.5 L 5.4 -69.5 L 0 -80.8 Z',
      fill: '#000000', opacity: 0.45,
      transform: 'translate(0 1.3)'
    }, ptrGroup);
    // Left bright chamfer
    el('path', {
      d: 'M -5.2 -69.6 L 0 -69.6 L 0 -80.8 Z',
      fill: 'url(#grad-tourb-cage)',
      stroke: '#000000', 'stroke-opacity': 0.25, 'stroke-width': 0.25
    }, ptrGroup);
    // Right shaded chamfer
    el('path', {
      d: 'M 0 -69.6 L 5.2 -69.6 L 0 -80.8 Z',
      fill: 'url(#grad-tourb-cage)',
      stroke: '#000000', 'stroke-opacity': 0.32, 'stroke-width': 0.25
    }, ptrGroup);
    el('path', {
      d: 'M 0 -69.6 L 5.2 -69.6 L 0 -80.8 Z',
      fill: '#000000', opacity: 0.24
    }, ptrGroup);
    // Tiny Super-LumiNova inlay inside .lume-group for night-mode tracking
    var ptrLumeGroup = el('g', { class: 'lume-group' }, ptrGroup);
    el('path', {
      d: 'M -2.2 -71.5 L 2.2 -71.5 L 0 -78.3 Z',
      class: 'lume-inlay',
      fill: 'url(#grad-lume-fill)'
    }, ptrLumeGroup);

    // -------------------------------------------------------------------------
    // 4. Fixed Horizontal Arched Openworked Upper Tourbillon Bridge (x = -86..+86)
    // -------------------------------------------------------------------------
    var bridgeLocal = el('g', {
      id: 'tourbillon-bridge',
      transform: 'translate(' + cx + ' ' + cy + ')',
      filter: 'url(#filter-bridge-shadow)'
    }, root);

    var bridgeD = buildBridgePath();
    el('path', {
      d: bridgeD,
      fill: 'url(#grad-tourb-bridge)',
      stroke: '#000000',
      'stroke-opacity': 0.45,
      'stroke-width': 0.65,
      'stroke-linejoin': 'round'
    }, bridgeLocal);
    // Fine horizontal satin-brushed metallic overlay
    el('path', {
      d: bridgeD,
      fill: 'url(#pat-satin-brush)',
      opacity: 0.62
    }, bridgeLocal);
    // Top beveled specular edge highlights along slender arched wings
    el('path', {
      d: 'M -72.0 -2.4 C -54.0 -1.3 -24.0 -1.3 -12.0 -2.4',
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.56, 'stroke-width': 0.85, 'stroke-linecap': 'round'
    }, bridgeLocal);
    el('path', {
      d: 'M 12.0 -2.4 C 24.0 -1.3 54.0 -1.3 72.0 -2.4',
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.56, 'stroke-width': 0.85, 'stroke-linecap': 'round'
    }, bridgeLocal);
    // Subtle lower chamfer shadow lines
    el('path', {
      d: 'M -72.0 2.4 C -54.0 1.3 -24.0 1.3 -12.0 2.4',
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.36, 'stroke-width': 0.65, 'stroke-linecap': 'round'
    }, bridgeLocal);
    el('path', {
      d: 'M 12.0 2.4 C 24.0 1.3 54.0 1.3 72.0 2.4',
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.36, 'stroke-width': 0.65, 'stroke-linecap': 'round'
    }, bridgeLocal);

    // Left & right heat-blued anchor screws
    renderBridgeScrew(el, bridgeLocal, -79.4, 0, 3.6, 32);
    renderBridgeScrew(el, bridgeLocal, 79.4, 0, 3.6, -28);

    // Central gold chaton bezel & faceted ruby bearing cap jewel
    var chaton = el('g', { id: 'tourbillon-bridge-jewel' }, bridgeLocal);
    el('circle', { cx: 0, cy: 0, r: 9.0, fill: '#000000', opacity: 0.48 }, chaton);
    el('circle', { cx: 0, cy: 0, r: 8.2, fill: 'url(#grad-gear-gold)' }, chaton);
    el('circle', { cx: 0, cy: 0, r: 7.4, fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.42, 'stroke-width': 0.6 }, chaton);
    el('circle', { cx: 0, cy: 0, r: 6.2, fill: '#000000', opacity: 0.4 }, chaton);
    el('circle', { cx: 0, cy: 0, r: 5.5, fill: 'url(#grad-jewel)' }, chaton);
    el('circle', { cx: -1.75, cy: -1.9, r: 1.45, fill: '#ffffff', opacity: 0.72 }, chaton);
    el('circle', { cx: 1.45, cy: 1.65, r: 0.55, fill: '#ffd4e4', opacity: 0.55 }, chaton);

    // -------------------------------------------------------------------------
    // Public API: real-time transform/path updates & theme sync (zero DOM rebuild)
    // -------------------------------------------------------------------------
    function update(frame) {
      if (!frame) return;

      var tourbDeg = finiteOr(frame.tourbillonAngleDeg, 0);
      var balDeg = finiteOr(frame.balanceAngleDeg, 0);
      var phaseNorm = finiteOr(frame.balancePhaseNorm, 0);
      var escDeg = finiteOr(frame.escapeWheelAngleDeg, 0);
      var forkDeg = finiteOr(frame.palletForkAngleDeg, 0);

      var tourbStr = fmt(tourbDeg);
      var balStr = fmt(balDeg);
      var escStr = fmt(escDeg);
      var forkStr = fmt(forkDeg);
      var phaseStr = fmt(phaseNorm);

      cageGroup.setAttribute('transform', 'rotate(' + tourbStr + ')');
      cageGroup.setAttribute('data-angle-deg', tourbStr);
      if (tourbLumeMarker) {
        tourbLumeMarker.setAttribute('transform', 'rotate(' + tourbStr + ')');
      }

      balanceGroup.setAttribute('transform', 'rotate(' + balStr + ')');
      balanceGroup.setAttribute('data-angle-deg', balStr);

      escapeGroup.setAttribute('transform', 'rotate(' + escStr + ')');
      escapeGroup.setAttribute('data-angle-deg', escStr);

      forkGroup.setAttribute('transform', 'rotate(' + forkStr + ')');
      forkGroup.setAttribute('data-angle-deg', forkStr);

      var springD = G.generateHairspringPath(
        HAIRSPRING_TURNS,
        HAIRSPRING_INNER_R,
        HAIRSPRING_OUTER_R,
        phaseNorm,
        HAIRSPRING_PPT
      );
      hairspringPath.setAttribute('d', springD);
      hairspringPath.setAttribute('data-phase-norm', phaseStr);
      hairspringShadow.setAttribute('d', springD);
    }

    function applyTheme(nextTheme) {
      if (!nextTheme || !nextTheme.tourbillon) return;

      trackRing.setAttribute('stroke', nextTheme.tourbillon.cavityEdge);
      hairspringPath.setAttribute('stroke', nextTheme.tourbillon.hairspring);

      for (var i = 0; i < tickNodes.length; i += 1) {
        tickNodes[i].setAttribute('stroke', nextTheme.tourbillon.trackTick);
      }
      if (nextTheme.dial && nextTheme.dial.perlageColor) {
        for (var j = 0; j < perlageRingNodes.length; j += 1) {
          perlageRingNodes[j].setAttribute('stroke', nextTheme.dial.perlageColor);
        }
      }
    }

    return {
      update: update,
      applyTheme: applyTheme
    };
  }

  ns.TourbillonRenderer = {
    mount: mount
  };
})(typeof window !== 'undefined' ? window : globalThis);
