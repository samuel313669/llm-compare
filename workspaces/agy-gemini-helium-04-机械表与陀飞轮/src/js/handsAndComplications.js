/**
 * WatchApp.HandsAndComplications
 * Renders and animates:
 *  - 3 o'clock real date window (#date-window, #date-window-value) with beveled frame & Cyclops glare
 *  - 9 o'clock 72h power-reserve fan indicator (#power-reserve, #power-reserve-needle)
 *  - Faceted Dauphine hour/minute hands (#hand-hour, #hand-minute) with Super-LumiNova inlays
 *  - High-beat 8Hz sweeping second hand (#hand-second) with ring counterweight & lollipop lume
 *  - Multi-layered brushed center pinion with heat-blued screw (#center-pinion)
 *
 * Pure browser IIFE with zero external dependencies.
 * Exposed as window.WatchApp.HandsAndComplications (and globalThis.WatchApp.HandsAndComplications).
 */
(function (root) {
  'use strict';

  var ns = (root.WatchApp = root.WatchApp || {});

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function finiteOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }

  function fmt(num, decimals) {
    var d = typeof decimals === 'number' ? decimals : 3;
    var factor = Math.pow(10, d);
    var rounded = Math.round(num * factor) / factor;
    return rounded === 0 ? '0' : String(rounded);
  }

  function describeArc(G, cx, cy, r, startSvgDeg, endSvgDeg) {
    var start = G.svgPolarToCartesian(cx, cy, r, startSvgDeg);
    var end = G.svgPolarToCartesian(cx, cy, r, endSvgDeg);
    var delta = endSvgDeg - startSvgDeg;
    var largeArc = Math.abs(delta) > 180 ? 1 : 0;
    var sweep = delta >= 0 ? 1 : 0;
    return (
      'M ' + fmt(start.x) + ' ' + fmt(start.y) +
      ' A ' + fmt(r) + ' ' + fmt(r) + ' 0 ' + largeArc + ' ' + sweep + ' ' +
      fmt(end.x) + ' ' + fmt(end.y)
    );
  }

  function buildPowerFanPath(G, cx, cy, outerR, startRimDeg, endRimDeg, lobeHalfH, lobeRightX) {
    var pBot = G.svgPolarToCartesian(cx, cy, outerR, startRimDeg);
    var pTop = G.svgPolarToCartesian(cx, cy, outerR, endRimDeg);
    var capCx = lobeRightX - lobeHalfH;
    var topShoulderX = cx + 4;
    var topY = cy - lobeHalfH;
    var botY = cy + lobeHalfH;
    var sweep = endRimDeg - startRimDeg >= 0 ? 1 : 0;
    var largeArc = Math.abs(endRimDeg - startRimDeg) > 180 ? 1 : 0;

    return (
      'M ' + fmt(pBot.x) + ' ' + fmt(pBot.y) +
      ' A ' + fmt(outerR) + ' ' + fmt(outerR) + ' 0 ' + largeArc + ' ' + sweep + ' ' +
      fmt(pTop.x) + ' ' + fmt(pTop.y) +
      ' Q ' + fmt(cx - 2) + ' ' + fmt(topY - 2) + ' ' + fmt(topShoulderX) + ' ' + fmt(topY) +
      ' L ' + fmt(capCx) + ' ' + fmt(topY) +
      ' A ' + fmt(lobeHalfH) + ' ' + fmt(lobeHalfH) + ' 0 0 1 ' + fmt(capCx) + ' ' + fmt(botY) +
      ' L ' + fmt(topShoulderX) + ' ' + fmt(botY) +
      ' Q ' + fmt(cx - 2) + ' ' + fmt(botY + 2) + ' ' + fmt(pBot.x) + ' ' + fmt(pBot.y) +
      ' Z'
    );
  }

  function mount(compLayer, handsLayer, initialTheme) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    var CX = G.CX;
    var CY = G.CY;
    var DW = G.DATE_WINDOW;
    var PR = G.POWER_RESERVE;
    var theme = initialTheme;

    if (!compLayer || !handsLayer) {
      return {
        update: function () {},
        applyTheme: function () {}
      };
    }

    compLayer.innerHTML = '';
    handsLayer.innerHTML = '';

    // Collect references for direct, zero-query theme updates.
    var refs = {
      themeFills: [],
      themeStrokes: [],
      shadowNodes: []
    };

    function trackFill(node, section, key, mult) {
      refs.themeFills.push({ node: node, section: section, key: key, mult: mult });
      return node;
    }

    function trackStroke(node, section, key, mult) {
      refs.themeStrokes.push({ node: node, section: section, key: key, mult: mult });
      return node;
    }

    function trackShadow(node, scale, isStrokedOnly) {
      refs.shadowNodes.push({ node: node, scale: scale, isStrokedOnly: !!isStrokedOnly });
      return node;
    }

    // -------------------------------------------------------------------------
    // 1. 3 o'clock Real Date Window (#date-window)
    // -------------------------------------------------------------------------
    var dwX = DW.cx - DW.width / 2;
    var dwY = DW.cy - DW.height / 2;
    var dwW = DW.width;
    var dwH = DW.height;
    var dwRx = DW.rx;

    var dateGroup = el('g', { id: 'date-window' }, compLayer);

    // Subtle outer drop shadow for stepped aperture bezel
    el('rect', {
      x: fmt(dwX - 3.5),
      y: fmt(dwY - 2.2),
      width: fmt(dwW + 7.5),
      height: fmt(dwH + 7),
      rx: fmt(dwRx + 2.8),
      fill: '#000000',
      opacity: 0.46
    }, dateGroup);

    // Outer stepped chamfered metallic frame
    el('rect', {
      x: fmt(dwX - 4.2),
      y: fmt(dwY - 4.2),
      width: fmt(dwW + 8.4),
      height: fmt(dwH + 8.4),
      rx: fmt(dwRx + 2.6),
      fill: 'url(#grad-date-frame)',
      stroke: '#000000',
      'stroke-opacity': 0.36,
      'stroke-width': 0.85
    }, dateGroup);

    // Top-left bevel specular highlight
    el('rect', {
      x: fmt(dwX - 3.1),
      y: fmt(dwY - 3.1),
      width: fmt(dwW + 6.2),
      height: fmt(dwH + 6.2),
      rx: fmt(dwRx + 1.9),
      fill: 'none',
      stroke: '#ffffff',
      'stroke-opacity': 0.38,
      'stroke-width': 0.85
    }, dateGroup);

    // Inner recessed dark lip framing the calendar disc
    el('rect', {
      x: fmt(dwX - 1.5),
      y: fmt(dwY - 1.5),
      width: fmt(dwW + 3),
      height: fmt(dwH + 3),
      rx: fmt(dwRx + 0.9),
      fill: '#000000',
      opacity: 0.56
    }, dateGroup);

    // Recessed date wheel clipped strictly to #clip-date
    var dateClip = el('g', { 'clip-path': 'url(#clip-date)' }, dateGroup);
    el('rect', {
      x: fmt(dwX),
      y: fmt(dwY),
      width: fmt(dwW),
      height: fmt(dwH),
      rx: fmt(dwRx),
      fill: 'url(#grad-date-bg)'
    }, dateClip);

    // Top & bottom curved inner shadows suggesting a rotating sunken calendar disc
    el('path', {
      d: 'M ' + fmt(dwX) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + 11) +
         ' Q ' + fmt(DW.cx) + ' ' + fmt(dwY + 5.5) + ' ' + fmt(dwX) + ' ' + fmt(dwY + 11) + ' Z',
      fill: '#000000',
      opacity: 0.24
    }, dateClip);
    el('path', {
      d: 'M ' + fmt(dwX) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + 5.8) +
         ' Q ' + fmt(DW.cx) + ' ' + fmt(dwY + 2.4) + ' ' + fmt(dwX) + ' ' + fmt(dwY + 5.8) + ' Z',
      fill: '#000000',
      opacity: 0.28
    }, dateClip);
    el('path', {
      d: 'M ' + fmt(dwX) + ' ' + fmt(dwY + dwH) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + dwH) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + dwH - 10.5) +
         ' Q ' + fmt(DW.cx) + ' ' + fmt(dwY + dwH - 5.2) + ' ' + fmt(dwX) + ' ' + fmt(dwY + dwH - 10.5) + ' Z',
      fill: '#000000',
      opacity: 0.22
    }, dateClip);
    el('path', {
      d: 'M ' + fmt(dwX) + ' ' + fmt(dwY + dwH) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + dwH) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + dwH - 5.2) +
         ' Q ' + fmt(DW.cx) + ' ' + fmt(dwY + dwH - 2.1) + ' ' + fmt(dwX) + ' ' + fmt(dwY + dwH - 5.2) + ' Z',
      fill: '#000000',
      opacity: 0.24
    }, dateClip);

    // Subtle side wall shadows
    el('rect', {
      x: fmt(dwX), y: fmt(dwY), width: 3.4, height: fmt(dwH),
      fill: '#000000', opacity: 0.2
    }, dateClip);
    el('rect', {
      x: fmt(dwX + dwW - 3.4), y: fmt(dwY), width: 3.4, height: fmt(dwH),
      fill: '#000000', opacity: 0.2
    }, dateClip);

    // Crisp large tabular-nums date numeral
    var dateValueEl = el('text', {
      id: 'date-window-value',
      x: fmt(DW.cx),
      y: fmt(DW.cy + 0.5),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 23,
      'font-weight': 700,
      'letter-spacing': '0.5px',
      'font-family': '"Segoe UI", "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
      style: 'font-variant-numeric: tabular-nums;',
      fill: theme.complications.dateText,
      'data-date-day': '1'
    }, dateClip);
    dateValueEl.textContent = '1';
    trackFill(dateValueEl, 'complications', 'dateText');

    // Subtle convex Cyclops sapphire magnifier arc glare over top-right corner
    el('path', {
      d: 'M ' + fmt(DW.cx - 18) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY) +
         ' L ' + fmt(dwX + dwW) + ' ' + fmt(dwY + dwH * 0.64) +
         ' Q ' + fmt(DW.cx + 12) + ' ' + fmt(dwY + 13) + ' ' + fmt(DW.cx - 18) + ' ' + fmt(dwY) + ' Z',
      fill: 'url(#grad-cyclops-glare)',
      opacity: 0.78
    }, dateClip);
    el('path', {
      d: 'M ' + fmt(dwX + dwW - 22) + ' ' + fmt(dwY + 2) +
         ' Q ' + fmt(dwX + dwW - 2) + ' ' + fmt(dwY + 2) + ' ' + fmt(dwX + dwW - 2) + ' ' + fmt(dwY + 17),
      fill: 'none',
      stroke: '#ffffff',
      'stroke-opacity': 0.28,
      'stroke-width': 0.95,
      'stroke-linecap': 'round'
    }, dateClip);

    // Crisp hairline metallic edge ring right on top of the aperture
    el('rect', {
      x: fmt(dwX),
      y: fmt(dwY),
      width: fmt(dwW),
      height: fmt(dwH),
      rx: fmt(dwRx),
      fill: 'none',
      stroke: 'url(#grad-date-frame)',
      'stroke-width': 0.95,
      opacity: 0.68
    }, dateGroup);

    // -------------------------------------------------------------------------
    // 2. 9 o'clock 72h Power Reserve Fan Indicator (#power-reserve)
    // -------------------------------------------------------------------------
    var prSweep = PR.endDeg - PR.startDeg; // 116 deg (122° -> 238° CW)
    var lowEndDeg = PR.startDeg + (12 / PR.maxHours) * prSweep; // 141.333°
    var fanPath = buildPowerFanPath(G, PR.cx, PR.cy, 66, PR.startDeg - 14, PR.endDeg + 14, 14, PR.cx + 49);

    var prGroup = el('g', {
      id: 'power-reserve',
      'data-power-hours': String(PR.maxHours),
      'data-power-ratio': '1',
      'data-power-angle': fmt(PR.endDeg, 2)
    }, compLayer);

    // Soft cast drop shadow beneath fan aperture
    el('path', {
      d: fanPath,
      transform: 'translate(1.5, 2.5)',
      fill: '#000000',
      opacity: 0.44
    }, prGroup);

    // Recessed fan surface background
    el('path', {
      d: fanPath,
      fill: 'url(#grad-power-bg)'
    }, prGroup);

    // Subtle recessed outer groove arc inside the sector rim
    el('path', {
      d: describeArc(G, PR.cx, PR.cy, 62.2, PR.startDeg - 10, PR.endDeg + 10),
      fill: 'none',
      stroke: '#000000',
      'stroke-opacity': 0.34,
      'stroke-width': 2.4,
      'stroke-linecap': 'round'
    }, prGroup);

    // Outer metallic chamfered border around unified fan & nameplate contour
    el('path', {
      d: fanPath,
      fill: 'none',
      stroke: 'url(#grad-date-frame)',
      'stroke-width': 1.55,
      'stroke-linejoin': 'round'
    }, prGroup);

    // Fine inner top highlight sheen along upper rim
    el('path', {
      d: describeArc(G, PR.cx, PR.cy, 65, 198, PR.endDeg + 10),
      fill: 'none',
      stroke: '#ffffff',
      'stroke-opacity': 0.24,
      'stroke-width': 0.75,
      'stroke-linecap': 'round'
    }, prGroup);

    // Faint inner guide arc framing radial ticks
    var innerGuideArc = el('path', {
      d: describeArc(G, PR.cx, PR.cy, PR.radius - 9.5, PR.startDeg, PR.endDeg),
      fill: 'none',
      stroke: theme.complications.powerTrack,
      'stroke-width': 0.85,
      'stroke-opacity': 0.55,
      'stroke-linecap': 'round'
    }, prGroup);
    trackStroke(innerGuideArc, 'complications', 'powerTrack');

    // Main track arc (122° -> 238°)
    var mainTrackArc = el('path', {
      d: describeArc(G, PR.cx, PR.cy, PR.radius, PR.startDeg, PR.endDeg),
      fill: 'none',
      stroke: theme.complications.powerTrack,
      'stroke-width': 2.2,
      'stroke-linecap': 'round'
    }, prGroup);
    trackStroke(mainTrackArc, 'complications', 'powerTrack');

    // Low-power warning arc (0..12h -> 122°..141.333°)
    var lowArc = el('path', {
      id: 'power-reserve-low-arc',
      d: describeArc(G, PR.cx, PR.cy, PR.radius, PR.startDeg, lowEndDeg),
      fill: 'none',
      stroke: theme.complications.powerLow,
      'stroke-width': 3.5,
      'stroke-linecap': 'round'
    }, prGroup);
    trackStroke(lowArc, 'complications', 'powerLow');

    // 9 uniform graduation ticks (0, 9, 18, 27, 36, 45, 54, 63, 72h)
    var ticksGroup = el('g', { id: 'power-reserve-ticks' }, prGroup);
    for (var ti = 0; ti <= 8; ti += 1) {
      var frac = ti / 8;
      var tickDeg = PR.startDeg + frac * prSweep;
      var isMajor = ti === 0 || ti === 4 || ti === 8;
      var isLowZone = ti <= 1; // 0h & 9h lie strictly inside 0..12h low-power zone
      var rIn = isMajor ? PR.radius - 11 : PR.radius - 6.5;
      var rOut = isMajor ? PR.radius + 1.2 : PR.radius;
      var p1 = G.svgPolarToCartesian(PR.cx, PR.cy, rIn, tickDeg);
      var p2 = G.svgPolarToCartesian(PR.cx, PR.cy, rOut, tickDeg);
      var tickEl = el('line', {
        x1: fmt(p1.x),
        y1: fmt(p1.y),
        x2: fmt(p2.x),
        y2: fmt(p2.y),
        stroke: isLowZone ? theme.complications.powerLow : theme.complications.powerText,
        'stroke-width': isMajor ? 2.2 : 1.25,
        'stroke-opacity': isMajor || isLowZone ? 1 : 0.78,
        'stroke-linecap': 'round',
        'data-tick-hours': String(ti * 9)
      }, ticksGroup);
      trackStroke(tickEl, 'complications', isLowZone ? 'powerLow' : 'powerText');
    }

    // Crisp micro labels: E (0h bottom), F (72h top), POWER / 72H right of pivot
    var posE = G.svgPolarToCartesian(PR.cx, PR.cy, 34, PR.startDeg);
    var labelE = el('text', {
      x: fmt(posE.x),
      y: fmt(posE.y),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 9.2,
      'font-weight': 700,
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.complications.powerLow
    }, prGroup);
    labelE.textContent = 'E';
    trackFill(labelE, 'complications', 'powerLow');

    var posF = G.svgPolarToCartesian(PR.cx, PR.cy, 34, PR.endDeg);
    var labelF = el('text', {
      x: fmt(posF.x),
      y: fmt(posF.y),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 9.2,
      'font-weight': 700,
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.complications.powerText
    }, prGroup);
    labelF.textContent = 'F';
    trackFill(labelF, 'complications', 'powerText');

    var labelPower = el('text', {
      x: fmt(PR.cx + 27),
      y: fmt(PR.cy - 3.6),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 6.1,
      'font-weight': 700,
      'letter-spacing': '0.9px',
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.complications.powerText
    }, prGroup);
    labelPower.textContent = 'POWER';
    trackFill(labelPower, 'complications', 'powerText');

    var label72h = el('text', {
      x: fmt(PR.cx + 27),
      y: fmt(PR.cy + 5.2),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 5.8,
      'font-weight': 600,
      'letter-spacing': '0.8px',
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.complications.powerText,
      opacity: 0.78
    }, prGroup);
    label72h.textContent = '72H';
    trackFill(label72h, 'complications', 'powerText');

    // Low-power indicator warning jewel dot positioned outside 0h tick
    var lowDotPos = G.svgPolarToCartesian(PR.cx, PR.cy, 61.5, PR.startDeg);
    var lowDotRing = el('circle', {
      id: 'power-reserve-low-ring',
      cx: fmt(lowDotPos.x),
      cy: fmt(lowDotPos.y),
      r: 4.4,
      fill: theme.complications.powerLow,
      opacity: 0
    }, prGroup);
    trackFill(lowDotRing, 'complications', 'powerLow');

    var lowDot = el('circle', {
      id: 'power-reserve-low-dot',
      cx: fmt(lowDotPos.x),
      cy: fmt(lowDotPos.y),
      r: 2.3,
      fill: theme.complications.powerLow,
      opacity: 0.26
    }, prGroup);
    trackFill(lowDot, 'complications', 'powerLow');

    // Winding ripple halo centered at power-reserve pivot (332, 500)
    var windHalo = el('circle', {
      id: 'power-reserve-wind-halo',
      cx: fmt(PR.cx),
      cy: fmt(PR.cy),
      r: 7.5,
      fill: 'none',
      stroke: theme.complications.powerNeedle,
      'stroke-width': 1.8,
      opacity: 0
    }, prGroup);
    trackStroke(windHalo, 'complications', 'powerNeedle');

    // Dynamic power-reserve needle (initially drawn pointing +X / 0°)
    var needleShape =
      'M ' + fmt(PR.cx - 10) + ' ' + fmt(PR.cy) +
      ' L ' + fmt(PR.cx + 2) + ' ' + fmt(PR.cy - 2.6) +
      ' L ' + fmt(PR.cx + 52.5) + ' ' + fmt(PR.cy) +
      ' L ' + fmt(PR.cx + 2) + ' ' + fmt(PR.cy + 2.6) + ' Z';

    var prNeedle = el('g', {
      id: 'power-reserve-needle',
      transform: 'rotate(' + fmt(PR.endDeg, 2) + ' ' + PR.cx + ' ' + PR.cy + ')',
      'data-angle-deg': fmt(PR.endDeg, 2),
      'data-power-angle': fmt(PR.endDeg, 2)
    }, prGroup);

    // Subtle needle drop shadow
    el('path', {
      d: needleShape,
      transform: 'translate(1.2, 2.2)',
      fill: '#000000',
      opacity: 0.42
    }, prNeedle);

    // Primary metallic needle blade
    var prNeedleBody = el('path', {
      d: needleShape,
      fill: theme.complications.powerNeedle,
      stroke: '#000000',
      'stroke-opacity': 0.28,
      'stroke-width': 0.55
    }, prNeedle);
    trackFill(prNeedleBody, 'complications', 'powerNeedle');

    // Center highlight ridge along needle blade
    el('line', {
      x1: fmt(PR.cx + 1),
      y1: fmt(PR.cy - 0.35),
      x2: fmt(PR.cx + 49),
      y2: fmt(PR.cy),
      stroke: '#ffffff',
      'stroke-opacity': 0.44,
      'stroke-width': 0.65,
      'stroke-linecap': 'round'
    }, prNeedle);

    // Delicate counterweight ring finial at rear tail
    var prTailDot = el('circle', {
      cx: fmt(PR.cx - 8.5),
      cy: fmt(PR.cy),
      r: 2.2,
      fill: theme.complications.powerCap,
      stroke: theme.complications.powerNeedle,
      'stroke-width': 0.85
    }, prNeedle);
    trackFill(prTailDot, 'complications', 'powerCap');
    trackStroke(prTailDot, 'complications', 'powerNeedle');

    // Warm brightening feedback overlay during winding
    var needlePulse = el('path', {
      id: 'power-reserve-needle-pulse',
      d: needleShape,
      fill: '#fff5dc',
      opacity: 0
    }, prNeedle);

    // Static metallic center cap covering needle pivot
    el('circle', {
      cx: fmt(PR.cx + 0.8),
      cy: fmt(PR.cy + 1.4),
      r: 6.4,
      fill: '#000000',
      opacity: 0.42
    }, prGroup);
    var prCap = el('circle', {
      cx: fmt(PR.cx),
      cy: fmt(PR.cy),
      r: 5.7,
      fill: theme.complications.powerCap,
      stroke: 'url(#grad-date-frame)',
      'stroke-width': 0.9
    }, prGroup);
    trackFill(prCap, 'complications', 'powerCap');
    el('circle', {
      cx: fmt(PR.cx - 1.5),
      cy: fmt(PR.cy - 1.5),
      r: 1.8,
      fill: '#ffffff',
      opacity: 0.4
    }, prGroup);
    var capPulse = el('circle', {
      id: 'power-reserve-cap-pulse',
      cx: fmt(PR.cx),
      cy: fmt(PR.cy),
      r: 5.7,
      fill: '#fff5dc',
      opacity: 0
    }, prGroup);

    // -------------------------------------------------------------------------
    // 3. Faceted Dauphine Hour Hand (#hand-hour)
    //    Pivot (500, 500), tip y=352 (len 148), tail y=532, shoulder width 21
    // -------------------------------------------------------------------------
    var hourGroup = el('g', {
      id: 'hand-hour',
      transform: 'rotate(0 ' + CX + ' ' + CY + ')',
      'data-angle-deg': '0'
    }, handsLayer);

    var hourFullD = 'M 500 352 L 489.5 500 L 500 532 L 510.5 500 Z';
    var hourLeftD = 'M 500 352 L 489.5 500 L 500 532 Z';
    var hourRightD = 'M 500 352 L 510.5 500 L 500 532 Z';
    var hourLumeD = 'M 498.5 392 L 501.5 392 L 503.2 472 L 496.8 472 Z';

    // Independent drop shadow group
    var hourShadowG = el('g', { transform: 'translate(3, 5)' }, hourGroup);
    var hourShadowSoft = el('path', {
      d: hourFullD,
      fill: theme.hands.shadowColor,
      stroke: theme.hands.shadowColor,
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
      opacity: fmt(theme.hands.shadowOpacity * 0.28)
    }, hourShadowG);
    var hourShadowCore = el('path', {
      d: hourFullD,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.68)
    }, hourShadowG);
    trackShadow(hourShadowSoft, 0.28, false);
    trackShadow(hourShadowCore, 0.68, false);

    // Left lit bevel facet
    el('path', { d: hourLeftD, fill: 'url(#grad-hand-hour-light)' }, hourGroup);

    // Right shaded bevel facet
    var hourDarkFacet = el('path', { d: hourRightD, fill: theme.hands.hourDark }, hourGroup);
    trackFill(hourDarkFacet, 'hands', 'hourDark');

    // Outer hairline bevel definition for maximum contrast on all themes
    var hourOutline = el('path', {
      d: hourFullD,
      fill: 'none',
      stroke: theme.hands.hourDark,
      'stroke-width': 0.7,
      'stroke-opacity': 0.62,
      'stroke-linejoin': 'round'
    }, hourGroup);
    trackStroke(hourOutline, 'hands', 'hourDark');

    // Razor center ridge line + left facet specular edge
    el('line', {
      x1: 500, y1: 353, x2: 500, y2: 531,
      stroke: '#ffffff', 'stroke-opacity': 0.45, 'stroke-width': 0.8,
      'stroke-linecap': 'round'
    }, hourGroup);
    el('line', {
      x1: 500, y1: 355, x2: 491.2, y2: 499,
      stroke: '#ffffff', 'stroke-opacity': 0.28, 'stroke-width': 0.65
    }, hourGroup);

    // Recessed groove & Super-LumiNova inlay
    var hourLumeWell = el('path', {
      d: hourLumeD,
      fill: '#000000',
      'fill-opacity': 0.28,
      stroke: theme.hands.hourDark,
      'stroke-width': 0.9,
      'stroke-linejoin': 'round'
    }, hourGroup);
    trackStroke(hourLumeWell, 'hands', 'hourDark');

    var hourLumeGroup = el('g', { class: 'lume-group' }, hourGroup);
    var hourLumeInlay = el('path', {
      d: hourLumeD,
      class: 'lume-inlay',
      fill: 'url(#grad-lume-fill)',
      stroke: theme.hands.hourDark,
      'stroke-width': 0.35,
      'stroke-opacity': 0.42
    }, hourLumeGroup);
    trackStroke(hourLumeInlay, 'hands', 'hourDark');

    // -------------------------------------------------------------------------
    // 4. Faceted Dauphine Minute Hand (#hand-minute)
    //    Pivot (500, 500), tip y=276 (len 224), tail y=538, shoulder width 15.5
    // -------------------------------------------------------------------------
    var minGroup = el('g', {
      id: 'hand-minute',
      transform: 'rotate(0 ' + CX + ' ' + CY + ')',
      'data-angle-deg': '0'
    }, handsLayer);

    var minFullD = 'M 500 276 L 492.25 500 L 500 538 L 507.75 500 Z';
    var minLeftD = 'M 500 276 L 492.25 500 L 500 538 Z';
    var minRightD = 'M 500 276 L 507.75 500 L 500 538 Z';
    var minLumeD = 'M 498.95 342 L 501.05 342 L 502.55 472 L 497.45 472 Z';

    // Independent drop shadow group (slightly offset further for vertical stack depth)
    var minShadowG = el('g', { transform: 'translate(3.5, 5.5)' }, minGroup);
    var minShadowSoft = el('path', {
      d: minFullD,
      fill: theme.hands.shadowColor,
      stroke: theme.hands.shadowColor,
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
      opacity: fmt(theme.hands.shadowOpacity * 0.28)
    }, minShadowG);
    var minShadowCore = el('path', {
      d: minFullD,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.68)
    }, minShadowG);
    trackShadow(minShadowSoft, 0.28, false);
    trackShadow(minShadowCore, 0.68, false);

    // Left lit bevel facet
    el('path', { d: minLeftD, fill: 'url(#grad-hand-min-light)' }, minGroup);

    // Right shaded bevel facet
    var minDarkFacet = el('path', { d: minRightD, fill: theme.hands.minDark }, minGroup);
    trackFill(minDarkFacet, 'hands', 'minDark');

    // Outer hairline bevel definition
    var minOutline = el('path', {
      d: minFullD,
      fill: 'none',
      stroke: theme.hands.minDark,
      'stroke-width': 0.65,
      'stroke-opacity': 0.62,
      'stroke-linejoin': 'round'
    }, minGroup);
    trackStroke(minOutline, 'hands', 'minDark');

    // Razor center ridge line + left facet specular edge
    el('line', {
      x1: 500, y1: 277, x2: 500, y2: 537,
      stroke: '#ffffff', 'stroke-opacity': 0.48, 'stroke-width': 0.75,
      'stroke-linecap': 'round'
    }, minGroup);
    el('line', {
      x1: 500, y1: 279, x2: 493.5, y2: 499,
      stroke: '#ffffff', 'stroke-opacity': 0.3, 'stroke-width': 0.6
    }, minGroup);

    // Recessed groove & Super-LumiNova inlay
    var minLumeWell = el('path', {
      d: minLumeD,
      fill: '#000000',
      'fill-opacity': 0.28,
      stroke: theme.hands.minDark,
      'stroke-width': 0.85,
      'stroke-linejoin': 'round'
    }, minGroup);
    trackStroke(minLumeWell, 'hands', 'minDark');

    var minLumeGroup = el('g', { class: 'lume-group' }, minGroup);
    var minLumeInlay = el('path', {
      d: minLumeD,
      class: 'lume-inlay',
      fill: 'url(#grad-lume-fill)',
      stroke: theme.hands.minDark,
      'stroke-width': 0.35,
      'stroke-opacity': 0.42
    }, minLumeGroup);
    trackStroke(minLumeInlay, 'hands', 'minDark');

    // -------------------------------------------------------------------------
    // 5. High-Frequency 8Hz Sweeping Second Hand (#hand-second)
    //    Pivot (500, 500), tip y=228 (len 272), lollipop y=266, tail y=582
    // -------------------------------------------------------------------------
    var secGroup = el('g', {
      id: 'hand-second',
      transform: 'rotate(0 ' + CX + ' ' + CY + ')',
      'data-angle-deg': '0'
    }, handsLayer);

    var secBladeD = 'M 499.35 228 L 500.65 228 L 501.6 500 L 498.4 500 Z';
    var secTailStemD = 'M 498.35 500 L 501.65 500 L 501.4 553 L 498.6 553 Z';
    var secFinialD = 'M 498.7 570.2 L 501.3 570.2 L 500.55 582 L 499.45 582 Z';
    var secTipD = 'M 499.35 228 L 500.65 228 L 501.05 247 L 498.95 247 Z';

    // Independent drop shadow group
    var secShadowG = el('g', { transform: 'translate(4, 6.5)' }, secGroup);
    var secShadowBlade = el('path', {
      d: secBladeD,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.6)
    }, secShadowG);
    var secShadowStem = el('path', {
      d: secTailStemD,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.56)
    }, secShadowG);
    var secShadowRing = el('circle', {
      cx: 500, cy: 562, r: 8.1,
      fill: 'none',
      stroke: theme.hands.shadowColor,
      'stroke-width': 2.8,
      opacity: fmt(theme.hands.shadowOpacity * 0.56)
    }, secShadowG);
    var secShadowFinial = el('path', {
      d: secFinialD,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.56)
    }, secShadowG);
    var secShadowLolli = el('circle', {
      cx: 500, cy: 266, r: 6.4,
      fill: theme.hands.shadowColor,
      opacity: fmt(theme.hands.shadowOpacity * 0.6)
    }, secShadowG);
    trackShadow(secShadowBlade, 0.6, false);
    trackShadow(secShadowStem, 0.56, false);
    trackShadow(secShadowRing, 0.56, true);
    trackShadow(secShadowFinial, 0.56, false);
    trackShadow(secShadowLolli, 0.6, false);

    // Main sweeping needle blade
    var secBlade = el('path', { d: secBladeD, fill: theme.hands.sec }, secGroup);
    trackFill(secBlade, 'hands', 'sec');

    // Counterweight stem, openworked ring & tapered tail finial
    var secStem = el('path', { d: secTailStemD, fill: theme.hands.counterweight }, secGroup);
    trackFill(secStem, 'hands', 'counterweight');

    var secRing = el('circle', {
      cx: 500, cy: 562, r: 8.1,
      fill: 'none',
      stroke: theme.hands.counterweight,
      'stroke-width': 2.8
    }, secGroup);
    trackStroke(secRing, 'hands', 'counterweight');
    el('circle', {
      cx: 500, cy: 562, r: 8.1,
      fill: 'none',
      stroke: '#ffffff',
      'stroke-opacity': 0.24,
      'stroke-width': 0.6
    }, secGroup);

    var secFinial = el('path', { d: secFinialD, fill: theme.hands.counterweight }, secGroup);
    trackFill(secFinial, 'hands', 'counterweight');

    // High-contrast painted needle tip accent
    var secTip = el('path', { d: secTipD, fill: theme.hands.secTip }, secGroup);
    trackFill(secTip, 'hands', 'secTip');

    // Circular lollipop lume collar & Super-LumiNova dot at y = 266
    var secLolliCollar = el('circle', {
      cx: 500, cy: 266, r: 6.4,
      fill: theme.hands.sec,
      stroke: '#000000',
      'stroke-opacity': 0.3,
      'stroke-width': 0.55
    }, secGroup);
    trackFill(secLolliCollar, 'hands', 'sec');

    el('circle', {
      cx: 500, cy: 266, r: 4.9,
      fill: '#000000',
      opacity: 0.3
    }, secGroup);

    var secLumeGroup = el('g', { class: 'lume-group' }, secGroup);
    var secLumeDot = el('circle', {
      cx: 500, cy: 266, r: 4.55,
      class: 'lume-inlay',
      fill: 'url(#grad-lume-fill)',
      stroke: theme.hands.sec,
      'stroke-width': 0.35,
      'stroke-opacity': 0.4
    }, secLumeGroup);
    trackStroke(secLumeDot, 'hands', 'sec');

    // -------------------------------------------------------------------------
    // 6. Multi-Layered Brushed Center Pinion & Heat-Blued Screw (#center-pinion)
    // -------------------------------------------------------------------------
    var pinionGroup = el('g', { id: 'center-pinion' }, handsLayer);

    // Contact shadow
    el('circle', {
      cx: CX + 1.5, cy: CY + 2.5, r: 15.8,
      fill: '#000000', opacity: 0.44
    }, pinionGroup);

    // Outer stepped metallic bushing (r=14.5)
    el('circle', {
      cx: CX, cy: CY, r: 14.5,
      fill: 'url(#grad-pinion-cap)',
      stroke: '#000000', 'stroke-opacity': 0.38, 'stroke-width': 0.85
    }, pinionGroup);

    // Subtle concentric brushed groove
    el('circle', {
      cx: CX, cy: CY, r: 12.1,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.32, 'stroke-width': 0.75
    }, pinionGroup);

    // Highlighted chamfered inner bevel (r=10)
    el('circle', {
      cx: CX, cy: CY, r: 10,
      fill: 'url(#grad-pinion-cap)',
      stroke: '#ffffff', 'stroke-opacity': 0.38, 'stroke-width': 0.9
    }, pinionGroup);

    // Recessed screw seat
    el('circle', {
      cx: CX, cy: CY, r: 5.5,
      fill: '#050a14', opacity: 0.68
    }, pinionGroup);

    // Heat-blued center screw (r=4.6)
    el('circle', {
      cx: CX, cy: CY, r: 4.6,
      fill: 'url(#grad-screw)'
    }, pinionGroup);

    // Milled screw slot & specular glint
    el('line', {
      x1: fmt(CX - 3.1), y1: fmt(CY + 1.65),
      x2: fmt(CX + 3.1), y2: fmt(CY - 1.65),
      stroke: '#02060d', 'stroke-width': 1.35, 'stroke-linecap': 'round'
    }, pinionGroup);
    el('circle', {
      cx: fmt(CX - 1.3), cy: fmt(CY - 1.45), r: 1.0,
      fill: '#ffffff', opacity: 0.44
    }, pinionGroup);

    // -------------------------------------------------------------------------
    // Cached state for smooth, low-churn DOM updates
    // -------------------------------------------------------------------------
    var lastDayStr = null;
    var lastPowerKey = null;
    var lastIsLow = null;
    var wasWinding = false;

    function applyTheme(nextTheme) {
      if (!nextTheme) return;
      theme = nextTheme;

      for (var i = 0; i < refs.themeFills.length; i += 1) {
        var f = refs.themeFills[i];
        var fVal = theme[f.section] && theme[f.section][f.key];
        if (fVal !== undefined) {
          f.node.setAttribute('fill', fVal);
        }
      }

      for (var j = 0; j < refs.themeStrokes.length; j += 1) {
        var s = refs.themeStrokes[j];
        var sVal = theme[s.section] && theme[s.section][s.key];
        if (sVal !== undefined) {
          s.node.setAttribute('stroke', sVal);
        }
      }

      var baseShadowOpacity = finiteOr(theme.hands && theme.hands.shadowOpacity, 0.55);
      for (var k = 0; k < refs.shadowNodes.length; k += 1) {
        var sh = refs.shadowNodes[k];
        if (sh.isStrokedOnly) {
          sh.node.setAttribute('fill', 'none');
          sh.node.setAttribute('stroke', theme.hands.shadowColor);
        } else {
          sh.node.setAttribute('fill', theme.hands.shadowColor);
        }
        sh.node.setAttribute('opacity', fmt(baseShadowOpacity * sh.scale));
      }
      hourShadowSoft.setAttribute('stroke', theme.hands.shadowColor);
      minShadowSoft.setAttribute('stroke', theme.hands.shadowColor);
    }

    function update(frame) {
      if (!frame) return;

      // Update hands rotation & telemetry attributes
      var hDeg = finiteOr(frame.hourAngleDeg, 0);
      var mDeg = finiteOr(frame.minuteAngleDeg, 0);
      var sDeg = finiteOr(frame.secondAngleDeg, 0);

      var hStr = fmt(hDeg, 3);
      var mStr = fmt(mDeg, 3);
      var sStr = fmt(sDeg, 3);

      hourGroup.setAttribute('transform', 'rotate(' + hStr + ' ' + CX + ' ' + CY + ')');
      hourGroup.setAttribute('data-angle-deg', hStr);

      minGroup.setAttribute('transform', 'rotate(' + mStr + ' ' + CX + ' ' + CY + ')');
      minGroup.setAttribute('data-angle-deg', mStr);

      secGroup.setAttribute('transform', 'rotate(' + sStr + ' ' + CX + ' ' + CY + ')');
      secGroup.setAttribute('data-angle-deg', sStr);

      // Update date window only when calendar day string changes
      if (frame.dayOfMonth !== undefined && frame.dayOfMonth !== null) {
        var dayNum = clamp(Math.round(finiteOr(frame.dayOfMonth, 1)), 1, 31);
        var dayStr = String(dayNum);
        if (dayStr !== lastDayStr) {
          dateValueEl.textContent = dayStr;
          dateValueEl.setAttribute('data-date-day', dayStr);
          lastDayStr = dayStr;
        }
      }

      // Update 72h power-reserve needle & data attributes
      var rawHours = finiteOr(frame.powerReserveHours, PR.maxHours);
      var pHours = clamp(rawHours, 0, PR.maxHours);
      var pRatio = frame.powerReserveRatio !== undefined
        ? clamp(finiteOr(frame.powerReserveRatio, pHours / PR.maxHours), 0, 1)
        : clamp(pHours / PR.maxHours, 0, 1);
      var pAngle = PR.startDeg + pRatio * prSweep;

      var hPrStr = fmt(pHours, 2);
      var rPrStr = fmt(pRatio, 4);
      var aPrStr = fmt(pAngle, 2);
      var powerKey = hPrStr + '|' + rPrStr + '|' + aPrStr;

      if (powerKey !== lastPowerKey) {
        prGroup.setAttribute('data-power-hours', hPrStr);
        prGroup.setAttribute('data-power-ratio', rPrStr);
        prGroup.setAttribute('data-power-angle', aPrStr);

        prNeedle.setAttribute('transform', 'rotate(' + aPrStr + ' ' + PR.cx + ' ' + PR.cy + ')');
        prNeedle.setAttribute('data-angle-deg', aPrStr);
        prNeedle.setAttribute('data-power-angle', aPrStr);
        lastPowerKey = powerKey;
      }

      // Low-power indicator dot glow state
      var isLow = !!frame.isLowPower;
      if (isLow !== lastIsLow) {
        lowDot.setAttribute('opacity', isLow ? '1' : '0.26');
        lowDotRing.setAttribute('opacity', isLow ? '0.42' : '0');
        lastIsLow = isLow;
      }

      // Winding pulse luminous feedback on needle, cap & ripple halo
      var windPulse = frame.justWound ? clamp(finiteOr(frame.windPulse, 0), 0, 1) : 0;
      if (windPulse > 0.001) {
        needlePulse.setAttribute('opacity', fmt(0.76 * windPulse, 3));
        capPulse.setAttribute('opacity', fmt(0.74 * windPulse, 3));
        windHalo.setAttribute('opacity', fmt(0.68 * windPulse, 3));
        windHalo.setAttribute('r', fmt(6.6 + (1 - windPulse) * 7.8, 2));
        wasWinding = true;
      } else if (wasWinding) {
        needlePulse.setAttribute('opacity', '0');
        capPulse.setAttribute('opacity', '0');
        windHalo.setAttribute('opacity', '0');
        windHalo.setAttribute('r', '7.5');
        wasWinding = false;
      }
    }

    return {
      update: update,
      applyTheme: applyTheme
    };
  }

  ns.HandsAndComplications = {
    mount: mount
  };
})(typeof window !== 'undefined' ? window : globalThis);
