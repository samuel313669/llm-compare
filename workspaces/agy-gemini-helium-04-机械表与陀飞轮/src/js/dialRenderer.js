(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});

  function renderStrap(layer, theme) {
    var el = ns.SvgDefs.el;
    layer.innerHTML = '';
    var masked = el('g', { mask: 'url(#mask-strap-fade)' }, layer);

    // Top strap
    el('path', {
      d: 'M368,175 L356,22 Q500,8 644,22 L632,175 Z',
      fill: 'url(#grad-strap-body)',
      stroke: theme.strap.border,
      'stroke-width': 2
    }, masked).setAttribute('data-theme-stroke', 'strap.border');
    el('path', {
      d: 'M372,172 L362,24 Q500,10 638,24 L628,172 Z',
      fill: 'url(#pat-strap-grain)',
      opacity: 0.72
    }, masked);
    el('path', {
      d: 'M424,165 L418,19 Q500,12 582,19 L576,165 Z',
      fill: 'url(#grad-strap-center)'
    }, masked);

    // Bottom strap
    el('path', {
      d: 'M368,825 L356,978 Q500,992 644,978 L632,825 Z',
      fill: 'url(#grad-strap-body)',
      stroke: theme.strap.border,
      'stroke-width': 2
    }, masked).setAttribute('data-theme-stroke', 'strap.border');
    el('path', {
      d: 'M372,828 L362,976 Q500,990 638,976 L628,828 Z',
      fill: 'url(#pat-strap-grain)',
      opacity: 0.72
    }, masked);
    el('path', {
      d: 'M424,835 L418,981 Q500,988 582,981 L576,835 Z',
      fill: 'url(#grad-strap-center)'
    }, masked);

    // Accent saddle stitching
    var stitchPaths = [
      'M386,162 L378,34',
      'M614,162 L622,34',
      'M386,838 L378,966',
      'M614,838 L622,966'
    ];
    for (var i = 0; i < stitchPaths.length; i++) {
      var st = el('path', {
        d: stitchPaths[i],
        fill: 'none',
        stroke: theme.strap.stitch,
        'stroke-width': 2.2,
        'stroke-dasharray': '7 6',
        'stroke-linecap': 'round',
        opacity: 0.85
      }, masked);
      st.setAttribute('data-theme-stroke', 'strap.stitch');
    }
  }

  function renderCaseAndCrown(layer, theme) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    layer.innerHTML = '';

    // Ambient watch drop shadow group
    var shadowGroup = el('g', { filter: 'url(#filter-case-shadow)' }, layer);

    // Sculpted integrated lugs (4 beveled curved horns)
    var lugs = [
      { d: 'M312,184 Q314,96 348,68 L382,66 Q370,118 378,194 Z', fill: 'url(#grad-lug-left)', bevel: 'M348,68 L360,72 Q350,122 356,188' },
      { d: 'M688,184 Q686,96 652,68 L618,66 Q630,118 622,194 Z', fill: 'url(#grad-lug-right)', bevel: 'M652,68 L640,72 Q650,122 644,188' },
      { d: 'M312,816 Q314,904 348,932 L382,934 Q370,882 378,806 Z', fill: 'url(#grad-lug-left)', bevel: 'M348,932 L360,928 Q350,878 356,812' },
      { d: 'M688,816 Q686,904 652,932 L618,934 Q630,882 622,806 Z', fill: 'url(#grad-lug-right)', bevel: 'M652,932 L640,928 Q650,878 644,812' }
    ];
    for (var i = 0; i < lugs.length; i++) {
      var l = lugs[i];
      el('path', { d: l.d, fill: l.fill }, shadowGroup);
      el('path', { d: l.d, fill: 'url(#pat-satin-brush)', opacity: 0.65 }, shadowGroup);
      el('path', { d: l.bevel, fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.28, 'stroke-width': 2 }, shadowGroup);
    }

    // Subtle integrated crown guards at 3 o'clock
    el('path', {
      d: 'M862,402 Q896,418 900,456 L876,460 Q868,434 854,424 Z',
      fill: 'url(#grad-case-outer)'
    }, shadowGroup);
    el('path', {
      d: 'M862,598 Q896,582 900,544 L876,540 Q868,566 854,576 Z',
      fill: 'url(#grad-case-outer)'
    }, shadowGroup);

    // Interactive fluted winding crown at 3 o'clock
    var crown = el('g', {
      id: 'watch-crown',
      class: 'watch-crown',
      role: 'button',
      tabindex: '0',
      'aria-label': '点击表冠手动上链',
      transform: 'translate(888, 500)'
    }, shadowGroup);
    var title = el('title', {}, crown);
    title.textContent = '点击表冠上链 (+18h 动力储存)';

    // Crown stem collar
    el('rect', { x: -10, y: -22, width: 14, height: 44, rx: 3, fill: theme.case.crownDark }, crown)
      .setAttribute('data-theme-fill', 'case.crownDark');
    // Main fluted crown drum
    el('rect', { x: -2, y: -38, width: 36, height: 76, rx: 8, fill: 'url(#grad-crown-body)' }, crown);
    // Fluted ridges group (rotates/slides gently on wind!)
    var flutes = el('g', { id: 'crown-flutes' }, crown);
    for (var fi = -30; fi <= 30; fi += 6) {
      el('line', {
        x1: 2, y1: fi, x2: 30, y2: fi,
        stroke: '#000000',
        'stroke-opacity': 0.34,
        'stroke-width': 1.4
      }, flutes);
      el('line', {
        x1: 2, y1: fi + 1.6, x2: 30, y2: fi + 1.6,
        stroke: '#ffffff',
        'stroke-opacity': 0.24,
        'stroke-width': 0.9
      }, flutes);
    }
    // Rounded crown cap highlight
    el('rect', { x: 26, y: -35, width: 11, height: 70, rx: 5.5, fill: 'url(#grad-crown-cap)' }, crown);
    // Invisible enlarged hit target for effortless clicking
    el('rect', { x: -12, y: -48, width: 60, height: 96, fill: 'transparent' }, crown);

    // Outer main case circle
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.caseOuter, fill: 'url(#grad-case-outer)' }, shadowGroup);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.caseOuter, fill: 'url(#pat-satin-brush)', opacity: 0.4 }, shadowGroup);
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.caseOuter - 1.5,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.22, 'stroke-width': 2
    }, shadowGroup);

    // Recessed stepped case shoulder
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.bezelOuter + 5,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.45, 'stroke-width': 3.5
    }, layer);

    // Multi-tiered 3D domed bezel
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.bezelOuter, fill: 'url(#grad-bezel-outer)' }, layer);
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.bezelMid,
      fill: 'url(#grad-bezel-inner)',
      stroke: '#000000', 'stroke-opacity': 0.35, 'stroke-width': 1.2
    }, layer);
    // Sharp outer bezel highlight ring
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.bezelOuter - 2,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.34, 'stroke-width': 1.6
    }, layer);
    // Inner bezel crystal gasket groove
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.bezelInner + 1.5, fill: '#080b10', opacity: 0.72 }, layer);
  }

  function renderScrew(parent, x, y, r, angleDeg, theme) {
    var el = ns.SvgDefs.el;
    var g = el('g', { transform: 'translate(' + x + ',' + y + ') rotate(' + angleDeg + ')' }, parent);
    el('circle', { cx: 0, cy: 0, r: r + 1, fill: '#000000', opacity: 0.4 }, g);
    el('circle', { cx: 0, cy: 0, r: r, fill: 'url(#grad-screw)' }, g);
    el('line', { x1: -r * 0.72, y1: 0, x2: r * 0.72, y2: 0, stroke: '#02060d', 'stroke-width': Math.max(1.2, r * 0.32), 'stroke-linecap': 'round' }, g);
    el('circle', { cx: -r * 0.25, cy: -r * 0.25, r: r * 0.22, fill: '#ffffff', opacity: 0.28 }, g);
    void theme;
  }

  function renderChatonJewel(parent, x, y, outerR, theme) {
    var el = ns.SvgDefs.el;
    var g = el('g', { transform: 'translate(' + x + ',' + y + ')' }, parent);
    el('circle', { cx: 0, cy: 0, r: outerR + 1.4, fill: '#000000', opacity: 0.42 }, g);
    el('circle', { cx: 0, cy: 0, r: outerR, fill: 'url(#grad-gear-gold)' }, g);
    el('circle', { cx: 0, cy: 0, r: outerR * 0.72, fill: 'url(#grad-jewel)' }, g);
    el('circle', { cx: -outerR * 0.2, cy: -outerR * 0.22, r: outerR * 0.19, fill: '#ffffff', opacity: 0.65 }, g);
    void theme;
  }

  function renderDialBase(layer, upperLayer, theme) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    layer.innerHTML = '';
    upperLayer.innerHTML = '';

    // Sloped inner rehaut chapter ring
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.bezelInner, fill: 'url(#grad-rehaut)' }, layer);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.rehautInner + 1.2, fill: 'none', stroke: '#000000', 'stroke-opacity': 0.55, 'stroke-width': 2.5 }, layer);

    // Outer sunburst dial ring (clipped inside rehaut)
    var dialClip = el('g', { 'clip-path': 'url(#clip-dial)' }, layer);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.rehautInner, fill: 'url(#grad-dial-sunray)' }, dialClip);

    // Concentric fine guilloché grooves on outer chapter ring
    var grooves = el('g', { opacity: 0.14 }, dialClip);
    for (var gr = 250; gr <= 309; gr += 3.5) {
      el('circle', {
        cx: G.CX, cy: G.CY, r: gr,
        fill: 'none',
        stroke: gr % 7 === 0 ? '#ffffff' : '#000000',
        'stroke-width': 0.55
      }, grooves);
    }

    // Fine outer railroad tracks framing the 60 minute ticks
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.minuteOuter + 1.5, fill: 'none', stroke: theme.indices.tickMinor, 'stroke-width': 1, opacity: 0.55 }, dialClip)
      .setAttribute('data-theme-stroke', 'indices.tickMinor');
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.minuteInner - 2, fill: 'none', stroke: theme.indices.tickMinor, 'stroke-width': 0.9, opacity: 0.45 }, dialClip)
      .setAttribute('data-theme-stroke', 'indices.tickMinor');

    // Inner skeleton aperture bevel ring
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.hourInner + 3, fill: 'url(#grad-bezel-outer)' }, dialClip);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.hourInner, fill: 'url(#grad-plate-bg)' }, dialClip);

    // Recessed skeleton movement plate with circular perlage graining
    var plateGroup = el('g', { 'clip-path': 'url(#clip-plate)' }, dialClip);
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.hourInner, fill: 'url(#pat-perlage)', opacity: 0.95 }, plateGroup);

    // Architectural lower mainplate bridges (framed under the gear train for layered depth)
    var lowerBridges = el('g', { filter: 'url(#filter-bridge-shadow)' }, plateGroup);
    // Upper-left barrel bridge arc
    var b1 = 'M242,418 Q326,338 424,296 L486,250 L254,250 Z';
    el('path', { d: b1, fill: 'url(#grad-bridge-main)' }, lowerBridges);
    el('path', { d: b1, fill: 'url(#pat-geneva-stripes)', opacity: 0.85 }, lowerBridges);
    el('path', { d: b1, fill: 'none', stroke: 'url(#grad-bridge-edge)', 'stroke-width': 1.8 }, lowerBridges);

    // Upper-right curved arch bridge
    var b2 = 'M540,248 Q646,282 742,390 L702,442 Q618,370 546,356 Z';
    el('path', { d: b2, fill: 'url(#grad-bridge-main)' }, lowerBridges);
    el('path', { d: b2, fill: 'url(#pat-geneva-stripes)', opacity: 0.85 }, lowerBridges);
    el('path', { d: b2, fill: 'none', stroke: 'url(#grad-bridge-edge)', 'stroke-width': 1.8 }, lowerBridges);

    // Lower-left flanking movement plate (balanced beside power reserve & tourbillon)
    var b3 = 'M260,572 L408,582 L416,690 L338,738 L248,660 Z';
    el('path', { d: b3, fill: 'url(#grad-bridge-main)' }, lowerBridges);
    el('path', { d: b3, fill: 'url(#pat-geneva-stripes)', opacity: 0.78 }, lowerBridges);
    el('path', { d: b3, fill: 'none', stroke: 'url(#grad-bridge-edge)', 'stroke-width': 1.6 }, lowerBridges);

    // Lower-right slender structural strut behind escape pinion
    var b4 = 'M722,566 L748,660 L664,740 L592,692 L598,588 Z';
    el('path', { d: b4, fill: 'url(#grad-bridge-main)', opacity: 0.92 }, lowerBridges);
    el('path', { d: b4, fill: 'url(#pat-geneva-stripes)', opacity: 0.72 }, lowerBridges);
    el('path', { d: b4, fill: 'none', stroke: 'url(#grad-bridge-edge)', 'stroke-width': 1.5 }, lowerBridges);

    // Subtle openworked structural ribs connecting the center pinion toward 12 & 9
    el('path', {
      d: 'M494,250 L506,250 L508,430 L492,430 Z',
      fill: 'url(#grad-bridge-main)',
      opacity: 0.42
    }, plateGroup);
    el('path', {
      d: 'M252,494 L436,492 L436,508 L252,506 Z',
      fill: 'url(#grad-bridge-main)',
      opacity: 0.36
    }, plateGroup);

    // Deep recessed edge ring inside the skeleton plate aperture
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.hourInner - 1.5,
      fill: 'none', stroke: '#000000', 'stroke-opacity': 0.62, 'stroke-width': 5
    }, dialClip);

    // Decorative screws on mainplate bridges
    renderScrew(lowerBridges, 344, 336, 5.2, 35, theme);
    renderScrew(lowerBridges, 656, 336, 5.2, -28, theme);
    renderScrew(lowerBridges, 386, 616, 4.8, 12, theme);
    renderScrew(lowerBridges, 344, 686, 4.8, 64, theme);
    renderScrew(lowerBridges, 656, 692, 4.8, -50, theme);
    renderScrew(lowerBridges, 694, 598, 4.8, 22, theme);

    // Upper plate decorative jewels & crisp engraved brand banner
    var brandGroup = el('g', { id: 'dial-brand', filter: 'url(#filter-bridge-shadow)' }, upperLayer);
    // Subtle curved upper nameplate ribbon perched cleanly above barrel & great-wheel
    el('path', {
      d: 'M424,288 Q500,274 576,288 L568,322 Q500,310 432,322 Z',
      fill: 'url(#grad-bridge-main)',
      opacity: 0.92,
      stroke: 'url(#grad-bridge-edge)',
      'stroke-width': 1.2
    }, brandGroup);

    var brandText = el('text', {
      x: 500,
      y: 302.5,
      'text-anchor': 'middle',
      'font-size': 15.5,
      'font-weight': 700,
      'letter-spacing': '4.6px',
      'font-family': 'Georgia, "Times New Roman", serif',
      fill: theme.dial.brandColor
    }, brandGroup);
    brandText.textContent = 'CHRONOS';
    brandText.setAttribute('data-theme-fill', 'dial.brandColor');

    var subText = el('text', {
      x: 500,
      y: 315,
      'text-anchor': 'middle',
      'font-size': 6.6,
      'font-weight': 600,
      'letter-spacing': '2.1px',
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.dial.brandSubColor
    }, brandGroup);
    subText.textContent = 'SQUELETTE · TOURBILLON';
    subText.setAttribute('data-theme-fill', 'dial.brandSubColor');

    // Micro SWISS MADE inscription seated cleanly on the lower sloped rehaut (r = 323, clear of all ticks)
    var swissLeft = el('text', {
      x: 472,
      y: 822.5,
      'text-anchor': 'end',
      'font-size': 7.4,
      'font-weight': 600,
      'letter-spacing': '2.1px',
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.dial.brandSubColor,
      opacity: 0.92
    }, upperLayer);
    swissLeft.textContent = 'SWISS';
    swissLeft.setAttribute('data-theme-fill', 'dial.brandSubColor');

    var swissRight = el('text', {
      x: 528,
      y: 822.5,
      'text-anchor': 'start',
      'font-size': 7.4,
      'font-weight': 600,
      'letter-spacing': '2.1px',
      'font-family': '"Segoe UI", system-ui, sans-serif',
      fill: theme.dial.brandSubColor,
      opacity: 0.92
    }, upperLayer);
    swissRight.textContent = 'MADE';
    swissRight.setAttribute('data-theme-fill', 'dial.brandSubColor');

    // Twin chaton jewels on left/right lower bridge shoulders for haute horlogerie polish
    renderChatonJewel(upperLayer, 366, 652, 7.2, theme);
    renderChatonJewel(upperLayer, 682, 652, 6.2, theme);
  }

  function renderScaleAndIndices(metalLayer, lumeLayer, theme) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    metalLayer.innerHTML = '';
    lumeLayer.innerHTML = '';

    // 60 strictly polar-uniform minute ticks
    var ticks = G.generateMinuteTicks();
    var ticksGroup = el('g', { id: 'minute-ticks' }, metalLayer);
    for (var i = 0; i < ticks.length; i++) {
      var tk = ticks[i];
      var line = el('line', {
        x1: tk.x1.toFixed(3),
        y1: tk.y1.toFixed(3),
        x2: tk.x2.toFixed(3),
        y2: tk.y2.toFixed(3),
        stroke: tk.isMajor ? theme.indices.tickMajor : theme.indices.tickMinor,
        'stroke-width': tk.isMajor ? 2.6 : 1.25,
        'stroke-linecap': 'round',
        'data-tick-index': tk.index,
        'data-angle-deg': tk.angleDeg
      }, ticksGroup);
      line.setAttribute('data-theme-stroke', tk.isMajor ? 'indices.tickMajor' : 'indices.tickMinor');
    }

    // 12 strictly polar-uniform faceted applied hour indices + matching lume inlays
    var indices = G.generateHourIndices();
    var idxGroup = el('g', { id: 'hour-indices' }, metalLayer);
    var lumeIdxGroup = el('g', { id: 'hour-indices-lume', class: 'lume-group' }, lumeLayer);

    for (var h = 0; h < indices.length; h++) {
      var idx = indices[h];
      // Transform around dial center (500,500) rotated by exact angleDeg (0° = 12 o'clock)
      var xform = 'rotate(' + idx.angleDeg + ' ' + G.CX + ' ' + G.CY + ')';
      var mg = el('g', {
        class: 'hour-index',
        'data-hour-index': idx.index,
        'data-hour-label': idx.hourLabel,
        'data-angle-deg': idx.angleDeg,
        transform: xform
      }, idxGroup);

      var lg = el('g', {
        class: 'hour-index-lume',
        'data-hour-index': idx.index,
        'data-angle-deg': idx.angleDeg,
        transform: xform
      }, lumeIdxGroup);

      var yOuter = G.CY - idx.rOuter; // 216
      var yInner = G.CY - idx.rInner; // 252
      var len = yInner - yOuter;      // 36

      if (idx.isTwelve) {
        // Prestigious twin beveled baton at 12 o'clock
        var offsets = [-9.5, 9.5];
        for (var o = 0; o < offsets.length; o++) {
          var ox = G.CX + offsets[o];
          el('rect', { x: ox - 5.2, y: yOuter - 2, width: 10.4, height: len + 3, rx: 1.5, fill: '#000000', opacity: 0.42 }, mg);
          el('path', {
            d: 'M' + (ox - 5) + ',' + (yOuter - 1) + ' L' + ox + ',' + (yOuter - 1) + ' L' + ox + ',' + (yInner + 1) + ' L' + (ox - 4) + ',' + (yInner - 2) + ' Z',
            fill: 'url(#grad-index-light)'
          }, mg);
          el('path', {
            d: 'M' + ox + ',' + (yOuter - 1) + ' L' + (ox + 5) + ',' + (yOuter - 1) + ' L' + (ox + 4) + ',' + (yInner - 2) + ' L' + ox + ',' + (yInner + 1) + ' Z',
            fill: theme.indices.metalDark
          }, mg).setAttribute('data-theme-fill', 'indices.metalDark');
          el('rect', {
            x: ox - 2.3, y: yOuter + 3, width: 4.6, height: len - 6.5, rx: 1,
            class: 'lume-inlay',
            fill: 'url(#grad-lume-fill)'
          }, lg);
        }
      } else {
        // Sculpted applied trapezoidal baton (wider outer, slightly tapered inner)
        var wOut = idx.isThree || idx.isNine || idx.isSix ? 6.8 : 5.6;
        var wIn = idx.isThree || idx.isNine || idx.isSix ? 4.8 : 3.9;
        var tipY = idx.isSix ? yInner - 3 : yInner; // extra crisp breathing room above tourbillon bezel
        // Subtle cast shadow
        el('path', {
          d: 'M' + (G.CX - wOut + 1.2) + ',' + (yOuter + 2) + ' L' + (G.CX + wOut + 1.2) + ',' + (yOuter + 2) + ' L' + (G.CX + wIn + 1.2) + ',' + (tipY + 2) + ' L' + (G.CX - wIn + 1.2) + ',' + (tipY + 2) + ' Z',
          fill: '#000000',
          opacity: 0.44
        }, mg);
        // Left specular bevel
        el('path', {
          d: 'M' + (G.CX - wOut) + ',' + yOuter + ' L' + G.CX + ',' + yOuter + ' L' + G.CX + ',' + tipY + ' L' + (G.CX - wIn) + ',' + (tipY - 2.5) + ' Z',
          fill: 'url(#grad-index-light)'
        }, mg);
        // Right shaded bevel
        el('path', {
          d: 'M' + G.CX + ',' + yOuter + ' L' + (G.CX + wOut) + ',' + yOuter + ' L' + (G.CX + wIn) + ',' + (tipY - 2.5) + ' L' + G.CX + ',' + tipY + ' Z',
          fill: theme.indices.metalDark
        }, mg).setAttribute('data-theme-fill', 'indices.metalDark');
        // Top highlight edge
        el('line', {
          x1: G.CX - wOut + 0.5, y1: yOuter + 0.8,
          x2: G.CX + wOut - 0.5, y2: yOuter + 0.8,
          stroke: '#ffffff', 'stroke-opacity': 0.55, 'stroke-width': 0.9
        }, mg);
        // Super-LumiNova channel inlay (centered strictly on polar ray!)
        el('path', {
          d: 'M' + (G.CX - wOut * 0.44) + ',' + (yOuter + 4) +
            ' L' + (G.CX + wOut * 0.44) + ',' + (yOuter + 4) +
            ' L' + (G.CX + wIn * 0.42) + ',' + (tipY - 5) +
            ' L' + (G.CX - wIn * 0.42) + ',' + (tipY - 5) + ' Z',
          class: 'lume-inlay',
          fill: 'url(#grad-lume-fill)'
        }, lg);
      }
    }
  }

  function renderCrystalOverlay(layer, theme) {
    var el = ns.SvgDefs.el;
    var G = ns.Geometry;
    layer.innerHTML = '';

    var clipped = el('g', { 'clip-path': 'url(#clip-crystal)' }, layer);

    // Subtle AR-coated domed glass tint + edge vignette
    el('circle', { cx: G.CX, cy: G.CY, r: G.RADII.bezelInner, fill: 'url(#grad-crystal-ar)' }, clipped);

    // Primary diagonal curved sapphire specular glare
    el('path', {
      d: 'M140,390 Q340,145 735,235 Q510,272 248,548 Q166,472 140,390 Z',
      fill: 'url(#grad-crystal-glare)'
    }, clipped);

    // Subtle secondary lower-right curved glass reflection arc
    el('path', {
      d: 'M615,796 Q758,722 812,566 Q836,718 692,812 Z',
      fill: theme.crystal.rimSheen,
      opacity: 0.09
    }, clipped).setAttribute('data-theme-fill', 'crystal.rimSheen');

    // Crisp outer glass bevel edge highlight
    el('circle', {
      cx: G.CX, cy: G.CY, r: G.RADII.bezelInner - 2,
      fill: 'none', stroke: 'url(#grad-crystal-rim)', 'stroke-width': 3.5
    }, clipped);
  }

  function applyThemeAttributes(svg, theme) {
    var fillNodes = svg.querySelectorAll('[data-theme-fill]');
    for (var i = 0; i < fillNodes.length; i++) {
      var key = fillNodes[i].getAttribute('data-theme-fill').split('.');
      if (theme[key[0]] && theme[key[0]][key[1]] !== undefined) {
        fillNodes[i].setAttribute('fill', theme[key[0]][key[1]]);
      }
    }
    var strokeNodes = svg.querySelectorAll('[data-theme-stroke]');
    for (var j = 0; j < strokeNodes.length; j++) {
      var skey = strokeNodes[j].getAttribute('data-theme-stroke').split('.');
      if (theme[skey[0]] && theme[skey[0]][skey[1]] !== undefined) {
        strokeNodes[j].setAttribute('stroke', theme[skey[0]][skey[1]]);
      }
    }
    // Keep veil color aligned with theme lume darkness tint
    var veil = svg.querySelector('#lume-veil');
    if (veil) {
      veil.setAttribute('fill', theme.lume.tintOverlay);
    }
  }

  ns.DialRenderer = {
    renderStrap: renderStrap,
    renderCaseAndCrown: renderCaseAndCrown,
    renderDialBase: renderDialBase,
    renderScaleAndIndices: renderScaleAndIndices,
    renderCrystalOverlay: renderCrystalOverlay,
    renderScrew: renderScrew,
    renderChatonJewel: renderChatonJewel,
    applyThemeAttributes: applyThemeAttributes
  };
})(typeof window !== 'undefined' ? window : globalThis);
