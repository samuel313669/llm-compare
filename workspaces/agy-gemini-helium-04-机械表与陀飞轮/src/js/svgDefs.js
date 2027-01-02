(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  function addStops(grad, stops) {
    for (var i = 0; i < stops.length; i++) {
      var s = stops[i];
      var attrs = { offset: s.offset, 'stop-color': s.color };
      if (s.opacity !== undefined) attrs['stop-opacity'] = s.opacity;
      el('stop', attrs, grad);
    }
    return grad;
  }

  function setStop(id, color, opacity) {
    var node = document.getElementById(id);
    if (!node) return;
    node.setAttribute('stop-color', color);
    if (opacity !== undefined) {
      node.setAttribute('stop-opacity', String(opacity));
    }
  }

  function makeLinear(defs, id, x1, y1, x2, y2, stops, userSpace) {
    var attrs = { id: id, x1: x1, y1: y1, x2: x2, y2: y2 };
    if (userSpace) attrs.gradientUnits = 'userSpaceOnUse';
    var g = el('linearGradient', attrs, defs);
    for (var i = 0; i < stops.length; i++) {
      var s = stops[i];
      var sa = {
        id: id + '-s' + i,
        offset: s[0],
        'stop-color': s[1]
      };
      if (s[2] !== undefined) sa['stop-opacity'] = s[2];
      el('stop', sa, g);
    }
    return g;
  }

  function makeRadial(defs, id, cx, cy, r, stops, fx, fy) {
    var attrs = { id: id, cx: cx, cy: cy, r: r };
    if (fx !== undefined) attrs.fx = fx;
    if (fy !== undefined) attrs.fy = fy;
    var g = el('radialGradient', attrs, defs);
    for (var i = 0; i < stops.length; i++) {
      var s = stops[i];
      var sa = {
        id: id + '-s' + i,
        offset: s[0],
        'stop-color': s[1]
      };
      if (s[2] !== undefined) sa['stop-opacity'] = s[2];
      el('stop', sa, g);
    }
    return g;
  }

  function buildDefs(svg, theme) {
    var G = ns.Geometry;
    var defs = svg.querySelector('#watch-defs');
    if (!defs) {
      defs = el('defs', { id: 'watch-defs' }, svg);
    } else {
      defs.innerHTML = '';
    }

    // --- Gradients ---
    makeLinear(defs, 'grad-strap-body', '0%', '0%', '100%', '0%', [
      ['0%', theme.strap.shadow],
      ['16%', theme.strap.base],
      ['46%', theme.strap.ridge],
      ['56%', theme.strap.base],
      ['84%', theme.strap.base],
      ['100%', theme.strap.shadow]
    ]);
    makeLinear(defs, 'grad-strap-center', '0%', '0%', '100%', '0%', [
      ['0%', theme.strap.shadow, 0.45],
      ['50%', theme.strap.ridge, 0.35],
      ['100%', theme.strap.shadow, 0.45]
    ]);

    makeLinear(defs, 'grad-case-outer', '14%', '12%', '86%', '88%', [
      ['0%', theme.case.outerLight],
      ['24%', theme.case.outerMid],
      ['44%', theme.case.outerLight],
      ['68%', theme.case.outerDark],
      ['85%', theme.case.outerMid],
      ['100%', theme.case.outerDark]
    ]);
    makeLinear(defs, 'grad-lug-left', '0%', '0%', '100%', '100%', [
      ['0%', theme.case.lugLight],
      ['48%', theme.case.outerMid],
      ['100%', theme.case.lugDark]
    ]);
    makeLinear(defs, 'grad-lug-right', '100%', '0%', '0%', '100%', [
      ['0%', theme.case.lugLight],
      ['48%', theme.case.outerMid],
      ['100%', theme.case.lugDark]
    ]);
    makeLinear(defs, 'grad-bezel-outer', '18%', '10%', '82%', '90%', [
      ['0%', theme.case.bezelHighlight],
      ['22%', theme.case.bezelMid],
      ['46%', theme.case.bezelHighlight],
      ['62%', theme.case.bezelShadow],
      ['82%', theme.case.bezelMid],
      ['100%', theme.case.bezelShadow]
    ]);
    makeLinear(defs, 'grad-bezel-inner', '85%', '12%', '15%', '88%', [
      ['0%', theme.case.bezelShadow],
      ['36%', theme.case.bezelHighlight],
      ['60%', theme.case.bezelMid],
      ['100%', theme.case.bezelShadow]
    ]);
    makeLinear(defs, 'grad-crown-body', '0%', '0%', '0%', '100%', [
      ['0%', theme.case.crownDark],
      ['20%', theme.case.crownLight],
      ['42%', theme.case.crownBase],
      ['62%', theme.case.crownLight],
      ['82%', theme.case.crownDark],
      ['100%', theme.case.crownDark]
    ]);
    makeRadial(defs, 'grad-crown-cap', '38%', '35%', '65%', [
      ['0%', theme.case.crownLight],
      ['60%', theme.case.crownBase],
      ['100%', theme.case.crownDark]
    ]);

    makeRadial(defs, 'grad-dial-sunray', '42%', '36%', '64%', [
      ['0%', theme.dial.bgCenter],
      ['56%', theme.dial.bgMid],
      ['100%', theme.dial.bgEdge]
    ], '40%', '34%');
    makeLinear(defs, 'grad-rehaut', '15%', '0%', '85%', '100%', [
      ['0%', theme.dial.rehautTop],
      ['48%', theme.dial.bgEdge],
      ['100%', theme.dial.rehautBottom]
    ]);
    makeRadial(defs, 'grad-plate-bg', '50%', '46%', '58%', [
      ['0%', theme.dial.plateBg],
      ['72%', theme.dial.plateShadow],
      ['100%', theme.dial.rehautBottom]
    ]);
    makeLinear(defs, 'grad-bridge-main', '12%', '8%', '88%', '92%', [
      ['0%', theme.dial.bridgeLight],
      ['45%', theme.dial.bridgeMid],
      ['100%', theme.dial.bridgeDark]
    ]);
    makeLinear(defs, 'grad-bridge-edge', '0%', '0%', '100%', '100%', [
      ['0%', theme.dial.bridgeEdge],
      ['50%', theme.dial.bridgeLight],
      ['100%', theme.dial.bridgeDark]
    ]);

    // Gear metallic gradients
    makeRadial(defs, 'grad-gear-barrel', '36%', '32%', '68%', [
      ['0%', theme.gears.barrelLight],
      ['55%', theme.gears.barrelMid],
      ['100%', theme.gears.barrelDark]
    ]);
    makeLinear(defs, 'grad-gear-gold', '10%', '10%', '90%', '90%', [
      ['0%', theme.gears.goldLight],
      ['38%', theme.gears.goldMid],
      ['58%', theme.gears.goldLight],
      ['100%', theme.gears.goldDark]
    ]);
    makeLinear(defs, 'grad-gear-steel', '15%', '10%', '85%', '90%', [
      ['0%', theme.gears.steelLight],
      ['35%', theme.gears.steelMid],
      ['55%', theme.gears.steelLight],
      ['100%', theme.gears.steelDark]
    ]);
    makeRadial(defs, 'grad-gear-pinion', '35%', '35%', '68%', [
      ['0%', theme.gears.steelLight],
      ['55%', theme.gears.pinion],
      ['100%', theme.gears.steelDark]
    ]);
    makeLinear(defs, 'grad-screw', '15%', '15%', '85%', '85%', [
      ['0%', theme.gears.screwHighlight],
      ['50%', theme.gears.screw],
      ['100%', '#0a1426']
    ]);
    makeRadial(defs, 'grad-jewel', '36%', '32%', '68%', [
      ['0%', theme.gears.jewelHighlight],
      ['32%', theme.gears.jewelCenter],
      ['100%', theme.gears.jewelEdge]
    ], '32%', '30%');

    // Tourbillon gradients
    makeRadial(defs, 'grad-tourb-cavity', '50%', '48%', '56%', [
      ['0%', theme.tourbillon.cavityCenter],
      ['78%', theme.tourbillon.cavityEdge],
      ['100%', '#020408']
    ]);
    makeLinear(defs, 'grad-tourb-cage', '10%', '10%', '90%', '90%', [
      ['0%', theme.tourbillon.cageLight],
      ['48%', theme.tourbillon.cageMid],
      ['100%', theme.tourbillon.cageDark]
    ]);
    makeLinear(defs, 'grad-tourb-balance', '12%', '12%', '88%', '88%', [
      ['0%', theme.tourbillon.balanceLight],
      ['55%', theme.tourbillon.balanceDark],
      ['100%', theme.tourbillon.balanceLight]
    ]);
    makeLinear(defs, 'grad-tourb-escape', '0%', '0%', '100%', '100%', [
      ['0%', theme.tourbillon.escapeLight],
      ['100%', theme.tourbillon.escapeDark]
    ]);
    makeLinear(defs, 'grad-tourb-bridge', '0%', '0%', '0%', '100%', [
      ['0%', theme.tourbillon.bridgeLight],
      ['50%', theme.tourbillon.cageMid],
      ['100%', theme.tourbillon.bridgeDark]
    ]);

    // Hands & Indices
    makeLinear(defs, 'grad-hand-hour-light', '0%', '0%', '100%', '0%', [
      ['0%', theme.hands.hourLight],
      ['100%', theme.hands.hourDark]
    ]);
    makeLinear(defs, 'grad-hand-min-light', '0%', '0%', '100%', '0%', [
      ['0%', theme.hands.minLight],
      ['100%', theme.hands.minDark]
    ]);
    makeRadial(defs, 'grad-pinion-cap', '36%', '34%', '66%', [
      ['0%', theme.hands.pinionLight],
      ['65%', theme.hands.pinionDark],
      ['100%', '#0c0f15']
    ]);
    makeLinear(defs, 'grad-index-light', '0%', '0%', '100%', '100%', [
      ['0%', theme.indices.metalLight],
      ['50%', theme.indices.metalMid],
      ['100%', theme.indices.metalDark]
    ]);

    // Complications
    makeLinear(defs, 'grad-date-bg', '0%', '0%', '0%', '100%', [
      ['0%', theme.complications.dateBgTop],
      ['48%', theme.complications.dateBgCenter],
      ['100%', theme.complications.dateBgBottom]
    ]);
    makeLinear(defs, 'grad-date-frame', '0%', '0%', '100%', '100%', [
      ['0%', theme.complications.dateFrameLight],
      ['50%', theme.case.bezelMid],
      ['100%', theme.complications.dateFrameDark]
    ]);
    makeRadial(defs, 'grad-power-bg', '50%', '50%', '60%', [
      ['0%', theme.complications.powerBg],
      ['100%', theme.dial.plateShadow]
    ]);
    makeLinear(defs, 'grad-cyclops-glare', '15%', '10%', '85%', '90%', [
      ['0%', '#ffffff', 0.42],
      ['45%', '#ffffff', 0.08],
      ['100%', '#ffffff', 0]
    ]);

    // Sapphire crystal dome reflections
    makeRadial(defs, 'grad-crystal-ar', '34%', '28%', '76%', [
      ['0%', theme.crystal.arTint, 0.16],
      ['58%', theme.crystal.arTint, 0.04],
      ['100%', '#000000', 0.24]
    ], '32%', '26%');
    makeLinear(defs, 'grad-crystal-glare', '14%', '6%', '76%', '72%', [
      ['0%', theme.crystal.glareTop, theme.crystal.glareOpacity],
      ['36%', theme.crystal.glareMid, theme.crystal.glareOpacity * 0.48],
      ['62%', theme.crystal.glareBottom, 0],
      ['100%', theme.crystal.glareBottom, 0]
    ]);
    makeLinear(defs, 'grad-crystal-rim', '0%', '0%', '100%', '100%', [
      ['0%', theme.crystal.rimSheen, 0.42],
      ['28%', theme.crystal.rimSheen, 0.05],
      ['72%', theme.crystal.rimSheen, 0.0],
      ['100%', theme.crystal.rimSheen, 0.26]
    ]);
    makeRadial(defs, 'grad-lume-fill', '50%', '50%', '70%', [
      ['0%', theme.lume.core],
      ['65%', theme.lume.fill],
      ['100%', theme.lume.fill]
    ]);

    // Strap vertical fade mask
    var mask = el('mask', { id: 'mask-strap-fade', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1000, height: 1000 }, defs);
    var mg = makeLinear(defs, 'grad-strap-mask', '0%', '0%', '0%', '100%', [
      ['0%', '#000000'],
      ['6%', '#ffffff'],
      ['94%', '#ffffff'],
      ['100%', '#000000']
    ]);
    el('rect', { x: 0, y: 0, width: 1000, height: 1000, fill: 'url(#' + mg.id + ')' }, mask);

    // --- Procedural SVG Patterns (zero external images) ---
    var geneva = el('pattern', {
      id: 'pat-geneva-stripes',
      width: 24,
      height: 24,
      patternUnits: 'userSpaceOnUse'
    }, defs);
    var gsGrad = makeLinear(defs, 'grad-geneva-stripe', '0%', '0%', '100%', '0%', [
      ['0%', theme.dial.genevaDark, 0.22],
      ['42%', theme.dial.genevaLight, 0.16],
      ['56%', theme.dial.genevaLight, 0.24],
      ['100%', theme.dial.genevaDark, 0.22]
    ]);
    el('rect', { x: 0, y: 0, width: 24, height: 24, fill: 'url(#' + gsGrad.id + ')' }, geneva);
    el('line', { id: 'pat-geneva-seam', x1: 0, y1: 0, x2: 0, y2: 24, stroke: theme.dial.genevaDark, 'stroke-width': 0.8, 'stroke-opacity': 0.25 }, geneva);

    var perlage = el('pattern', {
      id: 'pat-perlage',
      width: 26,
      height: 26,
      patternUnits: 'userSpaceOnUse'
    }, defs);
    var prRing = el('circle', { id: 'pat-perlage-c1', cx: 13, cy: 13, r: 11, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 1.1, 'stroke-opacity': 0.15 }, perlage);
    el('circle', { id: 'pat-perlage-c2', cx: 13, cy: 13, r: 7.4, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 0.8, 'stroke-opacity': 0.1 }, perlage);
    el('circle', { id: 'pat-perlage-c3', cx: 0, cy: 0, r: 11, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 0.9, 'stroke-opacity': 0.12 }, perlage);
    el('circle', { id: 'pat-perlage-c4', cx: 26, cy: 0, r: 11, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 0.9, 'stroke-opacity': 0.12 }, perlage);
    el('circle', { id: 'pat-perlage-c5', cx: 0, cy: 26, r: 11, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 0.9, 'stroke-opacity': 0.12 }, perlage);
    el('circle', { id: 'pat-perlage-c6', cx: 26, cy: 26, r: 11, fill: 'none', stroke: theme.dial.perlageColor, 'stroke-width': 0.9, 'stroke-opacity': 0.12 }, perlage);
    void prRing;

    var satin = el('pattern', {
      id: 'pat-satin-brush',
      width: 12,
      height: 6,
      patternUnits: 'userSpaceOnUse'
    }, defs);
    el('line', { x1: 0, y1: 1, x2: 12, y2: 1, stroke: '#ffffff', 'stroke-width': 0.5, 'stroke-opacity': 0.08 }, satin);
    el('line', { x1: 0, y1: 3, x2: 12, y2: 3, stroke: '#000000', 'stroke-width': 0.5, 'stroke-opacity': 0.09 }, satin);
    el('line', { x1: 0, y1: 5, x2: 12, y2: 5, stroke: '#ffffff', 'stroke-width': 0.4, 'stroke-opacity': 0.05 }, satin);

    var strapGrain = el('pattern', {
      id: 'pat-strap-grain',
      width: 44,
      height: 22,
      patternUnits: 'userSpaceOnUse'
    }, defs);
    el('path', {
      d: 'M1,1 Q22,3 43,1 L43,10 Q22,12 1,10 Z',
      fill: 'none',
      stroke: theme.strap.shadow,
      'stroke-width': 1.2,
      'stroke-opacity': 0.55
    }, strapGrain);
    el('path', {
      d: 'M1,11 Q22,13 43,11 L43,21 Q22,23 1,21 Z',
      fill: 'none',
      stroke: theme.strap.shadow,
      'stroke-width': 1.2,
      'stroke-opacity': 0.45
    }, strapGrain);

    // --- Filters ---
    var fCase = el('filter', { id: 'filter-case-shadow', x: '-16%', y: '-16%', width: '132%', height: '136%' }, defs);
    el('feDropShadow', { dx: 0, dy: 22, stdDeviation: 24, 'flood-color': '#000000', 'flood-opacity': 0.58 }, fCase);

    var fBridge = el('filter', { id: 'filter-bridge-shadow', x: '-12%', y: '-12%', width: '124%', height: '128%' }, defs);
    el('feDropShadow', { dx: 0, dy: 3, stdDeviation: 3.5, 'flood-color': '#000000', 'flood-opacity': 0.55 }, fBridge);

    var fHand = el('filter', { id: 'filter-hand-shadow', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
    el('feDropShadow', { dx: 4, dy: 7, stdDeviation: 3.8, 'flood-color': '#000000', 'flood-opacity': theme.hands.shadowOpacity }, fHand);

    var fLume = el('filter', { id: 'filter-lume-glow', x: '-80%', y: '-80%', width: '260%', height: '260%' }, defs);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 3.8, result: 'blur1' }, fLume);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 8.5, result: 'blur2' }, fLume);
    var fm1 = el('feMerge', {}, fLume);
    el('feMergeNode', { in: 'blur2' }, fm1);
    el('feMergeNode', { in: 'blur1' }, fm1);
    el('feMergeNode', { in: 'SourceGraphic' }, fm1);

    var fLumeSoft = el('filter', { id: 'filter-lume-soft', x: '-60%', y: '-60%', width: '220%', height: '220%' }, defs);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 2.4, result: 'sb1' }, fLumeSoft);
    var fm2 = el('feMerge', {}, fLumeSoft);
    el('feMergeNode', { in: 'sb1' }, fm2);
    el('feMergeNode', { in: 'SourceGraphic' }, fm2);

    // --- ClipPaths ---
    var clipDial = el('clipPath', { id: 'clip-dial' }, defs);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.rehautInner }, clipDial);

    var clipPlate = el('clipPath', { id: 'clip-plate' }, defs);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.hourInner }, clipPlate);

    var clipTourb = el('clipPath', { id: 'clip-tourbillon' }, defs);
    el('circle', { cx: G.TOURBILLON.cx, cy: G.TOURBILLON.cy, r: G.TOURBILLON.apertureRadius }, clipTourb);

    var clipDate = el('clipPath', { id: 'clip-date' }, defs);
    el('rect', {
      x: G.DATE_WINDOW.cx - G.DATE_WINDOW.width / 2,
      y: G.DATE_WINDOW.cy - G.DATE_WINDOW.height / 2,
      width: G.DATE_WINDOW.width,
      height: G.DATE_WINDOW.height,
      rx: G.DATE_WINDOW.rx
    }, clipDate);

    var clipCrystal = el('clipPath', { id: 'clip-crystal' }, defs);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.bezelInner }, clipCrystal);
  }

  function updateThemeStops(theme) {
    setStop('grad-strap-body-s0', theme.strap.shadow);
    setStop('grad-strap-body-s1', theme.strap.base);
    setStop('grad-strap-body-s2', theme.strap.ridge);
    setStop('grad-strap-body-s3', theme.strap.base);
    setStop('grad-strap-body-s4', theme.strap.base);
    setStop('grad-strap-body-s5', theme.strap.shadow);
    setStop('grad-strap-center-s0', theme.strap.shadow, 0.45);
    setStop('grad-strap-center-s1', theme.strap.ridge, 0.35);
    setStop('grad-strap-center-s2', theme.strap.shadow, 0.45);

    setStop('grad-case-outer-s0', theme.case.outerLight);
    setStop('grad-case-outer-s1', theme.case.outerMid);
    setStop('grad-case-outer-s2', theme.case.outerLight);
    setStop('grad-case-outer-s3', theme.case.outerDark);
    setStop('grad-case-outer-s4', theme.case.outerMid);
    setStop('grad-case-outer-s5', theme.case.outerDark);
    setStop('grad-lug-left-s0', theme.case.lugLight);
    setStop('grad-lug-left-s1', theme.case.outerMid);
    setStop('grad-lug-left-s2', theme.case.lugDark);
    setStop('grad-lug-right-s0', theme.case.lugLight);
    setStop('grad-lug-right-s1', theme.case.outerMid);
    setStop('grad-lug-right-s2', theme.case.lugDark);
    setStop('grad-bezel-outer-s0', theme.case.bezelHighlight);
    setStop('grad-bezel-outer-s1', theme.case.bezelMid);
    setStop('grad-bezel-outer-s2', theme.case.bezelHighlight);
    setStop('grad-bezel-outer-s3', theme.case.bezelShadow);
    setStop('grad-bezel-outer-s4', theme.case.bezelMid);
    setStop('grad-bezel-outer-s5', theme.case.bezelShadow);
    setStop('grad-bezel-inner-s0', theme.case.bezelShadow);
    setStop('grad-bezel-inner-s1', theme.case.bezelHighlight);
    setStop('grad-bezel-inner-s2', theme.case.bezelMid);
    setStop('grad-bezel-inner-s3', theme.case.bezelShadow);
    setStop('grad-crown-body-s0', theme.case.crownDark);
    setStop('grad-crown-body-s1', theme.case.crownLight);
    setStop('grad-crown-body-s2', theme.case.crownBase);
    setStop('grad-crown-body-s3', theme.case.crownLight);
    setStop('grad-crown-body-s4', theme.case.crownDark);
    setStop('grad-crown-body-s5', theme.case.crownDark);
    setStop('grad-crown-cap-s0', theme.case.crownLight);
    setStop('grad-crown-cap-s1', theme.case.crownBase);
    setStop('grad-crown-cap-s2', theme.case.crownDark);

    setStop('grad-dial-sunray-s0', theme.dial.bgCenter);
    setStop('grad-dial-sunray-s1', theme.dial.bgMid);
    setStop('grad-dial-sunray-s2', theme.dial.bgEdge);
    setStop('grad-rehaut-s0', theme.dial.rehautTop);
    setStop('grad-rehaut-s1', theme.dial.bgEdge);
    setStop('grad-rehaut-s2', theme.dial.rehautBottom);
    setStop('grad-plate-bg-s0', theme.dial.plateBg);
    setStop('grad-plate-bg-s1', theme.dial.plateShadow);
    setStop('grad-plate-bg-s2', theme.dial.rehautBottom);
    setStop('grad-bridge-main-s0', theme.dial.bridgeLight);
    setStop('grad-bridge-main-s1', theme.dial.bridgeMid);
    setStop('grad-bridge-main-s2', theme.dial.bridgeDark);
    setStop('grad-bridge-edge-s0', theme.dial.bridgeEdge);
    setStop('grad-bridge-edge-s1', theme.dial.bridgeLight);
    setStop('grad-bridge-edge-s2', theme.dial.bridgeDark);

    setStop('grad-geneva-stripe-s0', theme.dial.genevaDark, 0.22);
    setStop('grad-geneva-stripe-s1', theme.dial.genevaLight, 0.16);
    setStop('grad-geneva-stripe-s2', theme.dial.genevaLight, 0.24);
    setStop('grad-geneva-stripe-s3', theme.dial.genevaDark, 0.22);
    var gsSeam = document.getElementById('pat-geneva-seam');
    if (gsSeam) gsSeam.setAttribute('stroke', theme.dial.genevaDark);
    for (var pi = 1; pi <= 6; pi++) {
      var pc = document.getElementById('pat-perlage-c' + pi);
      if (pc) pc.setAttribute('stroke', theme.dial.perlageColor);
    }

    setStop('grad-gear-barrel-s0', theme.gears.barrelLight);
    setStop('grad-gear-barrel-s1', theme.gears.barrelMid);
    setStop('grad-gear-barrel-s2', theme.gears.barrelDark);
    setStop('grad-gear-gold-s0', theme.gears.goldLight);
    setStop('grad-gear-gold-s1', theme.gears.goldMid);
    setStop('grad-gear-gold-s2', theme.gears.goldLight);
    setStop('grad-gear-gold-s3', theme.gears.goldDark);
    setStop('grad-gear-steel-s0', theme.gears.steelLight);
    setStop('grad-gear-steel-s1', theme.gears.steelMid);
    setStop('grad-gear-steel-s2', theme.gears.steelLight);
    setStop('grad-gear-steel-s3', theme.gears.steelDark);
    setStop('grad-gear-pinion-s0', theme.gears.steelLight);
    setStop('grad-gear-pinion-s1', theme.gears.pinion);
    setStop('grad-gear-pinion-s2', theme.gears.steelDark);
    setStop('grad-screw-s0', theme.gears.screwHighlight);
    setStop('grad-screw-s1', theme.gears.screw);
    setStop('grad-jewel-s0', theme.gears.jewelHighlight);
    setStop('grad-jewel-s1', theme.gears.jewelCenter);
    setStop('grad-jewel-s2', theme.gears.jewelEdge);

    setStop('grad-tourb-cavity-s0', theme.tourbillon.cavityCenter);
    setStop('grad-tourb-cavity-s1', theme.tourbillon.cavityEdge);
    setStop('grad-tourb-cage-s0', theme.tourbillon.cageLight);
    setStop('grad-tourb-cage-s1', theme.tourbillon.cageMid);
    setStop('grad-tourb-cage-s2', theme.tourbillon.cageDark);
    setStop('grad-tourb-balance-s0', theme.tourbillon.balanceLight);
    setStop('grad-tourb-balance-s1', theme.tourbillon.balanceDark);
    setStop('grad-tourb-balance-s2', theme.tourbillon.balanceLight);
    setStop('grad-tourb-escape-s0', theme.tourbillon.escapeLight);
    setStop('grad-tourb-escape-s1', theme.tourbillon.escapeDark);
    setStop('grad-tourb-bridge-s0', theme.tourbillon.bridgeLight);
    setStop('grad-tourb-bridge-s1', theme.tourbillon.cageMid);
    setStop('grad-tourb-bridge-s2', theme.tourbillon.bridgeDark);

    setStop('grad-hand-hour-light-s0', theme.hands.hourLight);
    setStop('grad-hand-hour-light-s1', theme.hands.hourDark);
    setStop('grad-hand-min-light-s0', theme.hands.minLight);
    setStop('grad-hand-min-light-s1', theme.hands.minDark);
    setStop('grad-pinion-cap-s0', theme.hands.pinionLight);
    setStop('grad-pinion-cap-s1', theme.hands.pinionDark);
    setStop('grad-index-light-s0', theme.indices.metalLight);
    setStop('grad-index-light-s1', theme.indices.metalMid);
    setStop('grad-index-light-s2', theme.indices.metalDark);

    setStop('grad-date-bg-s0', theme.complications.dateBgTop);
    setStop('grad-date-bg-s1', theme.complications.dateBgCenter);
    setStop('grad-date-bg-s2', theme.complications.dateBgBottom);
    setStop('grad-date-frame-s0', theme.complications.dateFrameLight);
    setStop('grad-date-frame-s1', theme.case.bezelMid);
    setStop('grad-date-frame-s2', theme.complications.dateFrameDark);
    setStop('grad-power-bg-s0', theme.complications.powerBg);
    setStop('grad-power-bg-s1', theme.dial.plateShadow);

    setStop('grad-crystal-ar-s0', theme.crystal.arTint, 0.16);
    setStop('grad-crystal-ar-s1', theme.crystal.arTint, 0.04);
    setStop('grad-crystal-glare-s0', theme.crystal.glareTop, theme.crystal.glareOpacity);
    setStop('grad-crystal-glare-s1', theme.crystal.glareMid, theme.crystal.glareOpacity * 0.48);
    setStop('grad-crystal-glare-s2', theme.crystal.glareBottom, 0);
    setStop('grad-crystal-glare-s3', theme.crystal.glareBottom, 0);
    setStop('grad-crystal-rim-s0', theme.crystal.rimSheen, 0.42);
    setStop('grad-crystal-rim-s1', theme.crystal.rimSheen, 0.05);
    setStop('grad-crystal-rim-s2', theme.crystal.rimSheen, 0);
    setStop('grad-crystal-rim-s3', theme.crystal.rimSheen, 0.26);

    setStop('grad-lume-fill-s0', theme.lume.core);
    setStop('grad-lume-fill-s1', theme.lume.fill);
    setStop('grad-lume-fill-s2', theme.lume.fill);
  }

  ns.SvgDefs = {
    SVG_NS: SVG_NS,
    el: el,
    addStops: addStops,
    buildDefs: buildDefs,
    updateThemeStops: updateThemeStops
  };
})(typeof window !== 'undefined' ? window : globalThis);
