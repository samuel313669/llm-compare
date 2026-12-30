/* Standalone Inline SVG Album Cover & Split-Screen Artwork Generator
 * Exposes window.IPodCovers = { getCoverSvg, getPlaylistSvg, getGraphicSvg, coverIds }
 * Zero external dependencies, URLs, images, scripts, or ES module syntax.
 */
(function (global) {
  'use strict';

  var uidCounter = 0;

  var COVER_IDS = Object.freeze([
    'midnight-drive',
    'starlight-promenade',
    'neon-arcade',
    'rainy-bay',
    'sunlit-strings',
    'paper-lanterns',
    'velvet-horizon'
  ]);

  function makePrefix(uidPrefix) {
    if (typeof uidPrefix === 'string') {
      var cleaned = uidPrefix.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
    uidCounter += 1;
    return 'ipod-cov-' + uidCounter;
  }

  function createRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fmt(n) {
    return Number(n).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  function star4Path(cx, cy, rOuter, rInner) {
    var pts = [];
    for (var i = 0; i < 8; i += 1) {
      var angle = (Math.PI / 4) * i - Math.PI / 2;
      var r = i % 2 === 0 ? rOuter : rInner;
      pts.push(fmt(cx + Math.cos(angle) * r) + ',' + fmt(cy + Math.sin(angle) * r));
    }
    return 'M' + pts.join(' L') + ' Z';
  }

  function buildGearPath(cx, cy, outerR, rootR, holeR, teeth) {
    var step = (Math.PI * 2) / teeth;
    var parts = [];
    for (var i = 0; i < teeth; i += 1) {
      var a0 = i * step - Math.PI / 2;
      var a1 = a0 + step * 0.14;
      var a2 = a0 + step * 0.24;
      var a3 = a0 + step * 0.50;
      var a4 = a0 + step * 0.60;
      var p0x = cx + Math.cos(a0) * rootR;
      var p0y = cy + Math.sin(a0) * rootR;
      var p1x = cx + Math.cos(a1) * rootR;
      var p1y = cy + Math.sin(a1) * rootR;
      var p2x = cx + Math.cos(a2) * outerR;
      var p2y = cy + Math.sin(a2) * outerR;
      var p3x = cx + Math.cos(a3) * outerR;
      var p3y = cy + Math.sin(a3) * outerR;
      var p4x = cx + Math.cos(a4) * rootR;
      var p4y = cy + Math.sin(a4) * rootR;
      parts.push(
        (i === 0 ? 'M' : 'L') + fmt(p0x) + ',' + fmt(p0y) +
        ' L' + fmt(p1x) + ',' + fmt(p1y) +
        ' L' + fmt(p2x) + ',' + fmt(p2y) +
        ' L' + fmt(p3x) + ',' + fmt(p3y) +
        ' L' + fmt(p4x) + ',' + fmt(p4y)
      );
    }
    parts.push('Z');
    // Counter-clockwise inner hole for evenodd / nonzero cutout
    parts.push(
      'M' + fmt(cx + holeR) + ',' + fmt(cy) +
      ' A' + fmt(holeR) + ',' + fmt(holeR) + ' 0 1,0 ' + fmt(cx - holeR) + ',' + fmt(cy) +
      ' A' + fmt(holeR) + ',' + fmt(holeR) + ' 0 1,0 ' + fmt(cx + holeR) + ',' + fmt(cy) + ' Z'
    );
    return parts.join(' ');
  }

  function wrapSvg(p, defs, body) {
    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
        '<defs>' +
          '<clipPath id="' + p + '-frame"><rect x="0" y="0" width="200" height="200"/></clipPath>' +
          defs +
        '</defs>' +
        '<g clip-path="url(#' + p + '-frame)">' +
          body +
        '</g>' +
      '</svg>'
    );
  }

  function renderGlossSheen(p, opacity) {
    var op = opacity === undefined ? 0.14 : opacity;
    return {
      defs:
        '<linearGradient id="' + p + '-sheen" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="' + op + '"/>' +
          '<stop offset="48%" stop-color="#ffffff" stop-opacity="' + fmt(op * 0.25) + '"/>' +
          '<stop offset="52%" stop-color="#ffffff" stop-opacity="0"/>' +
        '</linearGradient>',
      body:
        '<polygon points="0,0 138,0 0,118" fill="url(#' + p + '-sheen)"/>' +
        '<rect x="0.5" y="0.5" width="199" height="199" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1"/>'
    };
  }

  /* =====================================================================
   * 1. MIDNIGHT DRIVE — Retro Synthwave Sunset
   * ===================================================================== */
  function buildMidnightDrive(p) {
    var rng = createRng(198407);
    var stars = [];
    for (var i = 0; i < 36; i += 1) {
      var sx = rng() * 196 + 2;
      var sy = rng() * 82 + 3;
      var sr = rng() < 0.2 ? 1.45 : (rng() * 0.75 + 0.45);
      var sop = rng() * 0.55 + 0.35;
      var sc = sy > 58 ? '#ffd3ef' : (rng() < 0.35 ? '#a8f0ff' : '#ffffff');
      stars.push('<circle cx="' + fmt(sx) + '" cy="' + fmt(sy) + '" r="' + fmt(sr) + '" fill="' + sc + '" opacity="' + fmt(sop) + '"/>');
    }
    stars.push('<path d="' + star4Path(34, 24, 5.2, 1.1) + '" fill="#fff8ff" opacity="0.92"/>');
    stars.push('<path d="' + star4Path(166, 31, 4.6, 1.0) + '" fill="#bdf6ff" opacity="0.88"/>');
    stars.push('<path d="' + star4Path(72, 16, 3.3, 0.75) + '" fill="#ffe2f4" opacity="0.78"/>');
    stars.push('<path d="' + star4Path(136, 48, 3.0, 0.7) + '" fill="#ffffff" opacity="0.72"/>');

    // Segmented sunset horizontal cutouts (positioned above horizon y=114)
    var slices = [
      [74, 1.4],
      [81, 2.1],
      [89, 3.0],
      [98, 4.0],
      [107.5, 4.8]
    ];
    var maskBars = [];
    for (var k = 0; k < slices.length; k += 1) {
      maskBars.push('<rect x="44" y="' + slices[k][0] + '" width="112" height="' + slices[k][1] + '" fill="#000000"/>');
    }

    // Perspective vertical grid rays converging at horizon (100, 114)
    var gridGlow = [];
    var gridCore = [];
    var xs = [-170, -110, -60, -20, 12, 40, 64, 84, 100, 116, 136, 160, 188, 220, 260, 310, 370];
    for (var g = 0; g < xs.length; g += 1) {
      var bx = xs[g];
      var col = (bx === 40 || bx === 160 || bx === -20 || bx === 220) ? '#27f0ff' : '#ff32a8';
      gridGlow.push('<line x1="100" y1="114" x2="' + bx + '" y2="200" stroke="' + col + '" stroke-width="3.2" opacity="0.22"/>');
      gridCore.push('<line x1="100" y1="114" x2="' + bx + '" y2="200" stroke="' + col + '" stroke-width="1" opacity="0.82"/>');
    }
    var hLines = [117, 121, 126, 132, 139, 148, 159, 172, 187];
    for (var h = 0; h < hLines.length; h += 1) {
      var hy = hLines[h];
      var hc = h >= 5 ? '#27f0ff' : '#ff47b6';
      var hop = 0.42 + h * 0.06;
      gridGlow.push('<line x1="0" y1="' + hy + '" x2="200" y2="' + hy + '" stroke="' + hc + '" stroke-width="3" opacity="0.2"/>');
      gridCore.push('<line x1="0" y1="' + hy + '" x2="200" y2="' + hy + '" stroke="' + hc + '" stroke-width="' + fmt(0.75 + h * 0.08) + '" opacity="' + fmt(Math.min(0.95, hop)) + '"/>');
    }

    // Center sun shimmer bars on road/water grid
    var shimmer = [];
    for (var s = 0; s < 10; s += 1) {
      var sy2 = 117 + s * 7.8;
      var sw = 48 - s * 2.2 + (s % 2 === 0 ? 6 : -4);
      shimmer.push('<rect x="' + fmt(100 - sw / 2) + '" y="' + fmt(sy2) + '" width="' + fmt(sw) + '" height="' + fmt(1.6 + s * 0.12) + '" rx="1" fill="#ffc46b" opacity="' + fmt(0.45 - s * 0.036) + '"/>');
    }

    var sheen = renderGlossSheen(p, 0.12);

    var defs =
      '<linearGradient id="' + p + '-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#090420"/>' +
        '<stop offset="28%" stop-color="#200948"/>' +
        '<stop offset="56%" stop-color="#5a1368"/>' +
        '<stop offset="82%" stop-color="#c22974"/>' +
        '<stop offset="100%" stop-color="#ff6961"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-sun-halo" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#ffcf70" stop-opacity="0.72"/>' +
        '<stop offset="40%" stop-color="#ff4893" stop-opacity="0.38"/>' +
        '<stop offset="72%" stop-color="#b81e82" stop-opacity="0.14"/>' +
        '<stop offset="100%" stop-color="#5a1368" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-sun" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#fff9a8"/>' +
        '<stop offset="26%" stop-color="#ffd046"/>' +
        '<stop offset="52%" stop-color="#ff7936"/>' +
        '<stop offset="78%" stop-color="#f22284"/>' +
        '<stop offset="100%" stop-color="#9e127f"/>' +
      '</linearGradient>' +
      '<mask id="' + p + '-sun-mask">' +
        '<circle cx="100" cy="92" r="46" fill="#ffffff"/>' +
        maskBars.join('') +
      '</mask>' +
      '<linearGradient id="' + p + '-floor" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#230740"/>' +
        '<stop offset="28%" stop-color="#14042b"/>' +
        '<stop offset="100%" stop-color="#070214"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-mist" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ff6ac2" stop-opacity="0"/>' +
        '<stop offset="50%" stop-color="#ff85c8" stop-opacity="0.5"/>' +
        '<stop offset="100%" stop-color="#27f0ff" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-refglow" cx="50%" cy="0%" r="72%">' +
        '<stop offset="0%" stop-color="#ff9955" stop-opacity="0.45"/>' +
        '<stop offset="45%" stop-color="#ff2e97" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="#14042b" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-mtn-near" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#2c0b4e"/>' +
        '<stop offset="100%" stop-color="#0e0321"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-mtn-rim" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0%" stop-color="#27f0ff" stop-opacity="0.8"/>' +
        '<stop offset="50%" stop-color="#ff58b5" stop-opacity="0.95"/>' +
        '<stop offset="100%" stop-color="#27f0ff" stop-opacity="0.8"/>' +
      '</linearGradient>' +
      '<clipPath id="' + p + '-sky-clip"><rect x="0" y="0" width="200" height="114"/></clipPath>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="116" fill="url(#' + p + '-sky)"/>' +
      stars.join('') +
      // Faint atmospheric synth clouds
      '<ellipse cx="42" cy="64" rx="46" ry="8" fill="#a82c7d" opacity="0.22"/>' +
      '<ellipse cx="164" cy="54" rx="42" ry="7" fill="#9c287c" opacity="0.20"/>' +
      '<g clip-path="url(#' + p + '-sky-clip)">' +
        '<circle cx="100" cy="92" r="82" fill="url(#' + p + '-sun-halo)"/>' +
        '<circle cx="100" cy="92" r="46" fill="url(#' + p + '-sun)" mask="url(#' + p + '-sun-mask)"/>' +
      '</g>' +
      // Distant purple mountain range
      '<path d="M0,114 L0,96 L18,86 L34,94 L56,74 L74,97 L88,104 L100,114 L118,102 L132,92 L150,72 L169,92 L185,84 L200,98 L200,114 Z" fill="#320c57" opacity="0.85"/>' +
      // Foreground sharp twin ridges flanking the valley
      '<path d="M0,114 L0,84 L22,68 L41,92 L58,83 L76,107 L90,114 Z" fill="url(#' + p + '-mtn-near)"/>' +
      '<path d="M110,114 L126,106 L146,78 L164,95 L182,66 L200,82 L200,114 Z" fill="url(#' + p + '-mtn-near)"/>' +
      '<polyline points="0,84 22,68 41,92 58,83 76,107 90,114" fill="none" stroke="url(#' + p + '-mtn-rim)" stroke-width="1.2" opacity="0.85"/>' +
      '<polyline points="110,114 126,106 146,78 164,95 182,66 200,82" fill="none" stroke="url(#' + p + '-mtn-rim)" stroke-width="1.2" opacity="0.85"/>' +
      // Floor & perspective grid
      '<rect x="0" y="114" width="200" height="86" fill="url(#' + p + '-floor)"/>' +
      '<rect x="0" y="114" width="200" height="86" fill="url(#' + p + '-refglow)"/>' +
      shimmer.join('') +
      '<g>' + gridGlow.join('') + gridCore.join('') + '</g>' +
      // Horizon glow & flare line
      '<rect x="0" y="104" width="200" height="20" fill="url(#' + p + '-mist)"/>' +
      '<line x1="0" y1="114" x2="200" y2="114" stroke="#ffb3e6" stroke-width="1.5" opacity="0.9"/>' +
      '<line x1="48" y1="114" x2="152" y2="114" stroke="#fff9c4" stroke-width="2" opacity="0.72"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 2. STARLIGHT PROMENADE — Enchanted Music Box Night
   * ===================================================================== */
  function buildStarlightPromenade(p) {
    var rng = createRng(200912);
    var stars = [];
    for (var i = 0; i < 48; i += 1) {
      var sx = rng() * 194 + 3;
      var sy = rng() * 124 + 4;
      var sr = rng() * 0.95 + 0.35;
      var op = rng() * 0.65 + 0.25;
      var col = rng() < 0.28 ? '#ffeeb3' : (rng() < 0.5 ? '#c7e3ff' : '#ffffff');
      stars.push('<circle cx="' + fmt(sx) + '" cy="' + fmt(sy) + '" r="' + fmt(sr) + '" fill="' + col + '" opacity="' + fmt(op) + '"/>');
    }

    // Sweeping constellation (lyrical music-box arc)
    var conPts = [
      [26, 76, 4.4],
      [48, 48, 6.2],
      [76, 32, 4.8],
      [100, 56, 5.4],
      [66, 86, 4.0],
      [114, 92, 3.6]
    ];
    var conLines =
      '<polyline points="26,76 48,48 76,32 100,56 66,86 48,48" fill="none" stroke="#f7da84" stroke-width="0.9" stroke-opacity="0.42"/>' +
      '<line x1="100" y1="56" x2="114" y2="92" stroke="#f7da84" stroke-width="0.8" stroke-opacity="0.34" stroke-dasharray="2,2.5"/>';
    var conStars = [];
    for (var c = 0; c < conPts.length; c += 1) {
      var pt = conPts[c];
      conStars.push('<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="' + fmt(pt[2] * 1.4) + '" fill="#fff2b8" opacity="0.22"/>');
      conStars.push('<path d="' + star4Path(pt[0], pt[1], pt[2], pt[2] * 0.23) + '" fill="#fffbe3"/>');
    }

    // Stylized pine trees along framing hills
    function pine(x, y, s) {
      return (
        '<path d="M' + fmt(x) + ',' + fmt(y - 18 * s) +
        ' L' + fmt(x + 4.5 * s) + ',' + fmt(y - 10 * s) +
        ' L' + fmt(x + 2.2 * s) + ',' + fmt(y - 10 * s) +
        ' L' + fmt(x + 6 * s) + ',' + fmt(y - 4 * s) +
        ' L' + fmt(x + 3 * s) + ',' + fmt(y - 4 * s) +
        ' L' + fmt(x + 7.2 * s) + ',' + fmt(y + 2 * s) +
        ' L' + fmt(x - 7.2 * s) + ',' + fmt(y + 2 * s) +
        ' L' + fmt(x - 3 * s) + ',' + fmt(y - 4 * s) +
        ' L' + fmt(x - 6 * s) + ',' + fmt(y - 4 * s) +
        ' L' + fmt(x - 2.2 * s) + ',' + fmt(y - 10 * s) +
        ' L' + fmt(x - 4.5 * s) + ',' + fmt(y - 10 * s) + ' Z" fill="#050b1c"/>'
      );
    }

    var pines = [
      pine(10, 134, 1.3),
      pine(24, 137, 1.0),
      pine(37, 141, 0.78),
      pine(168, 140, 0.85),
      pine(182, 135, 1.15),
      pine(194, 133, 1.35)
    ].join('');

    // Golden lake shimmer beneath moon (x=144)
    var ripples = [];
    for (var r = 0; r < 11; r += 1) {
      var ry = 143 + r * 4.8;
      var rw = 34 - r * 1.4 + (r % 3 === 0 ? 12 : (r % 2 === 0 ? -4 : 5));
      var rx = 144 - rw / 2 + (Math.sin(r * 1.7) * 3.5);
      ripples.push('<rect x="' + fmt(rx) + '" y="' + fmt(ry) + '" width="' + fmt(rw) + '" height="' + fmt(1.4 + r * 0.14) + '" rx="1" fill="' + (r < 4 ? '#fff3bd' : '#f0c769') + '" opacity="' + fmt(0.66 - r * 0.048) + '"/>');
    }
    // Faint scattered star glints in lake
    var lakeStars = [
      '<rect x="44" y="156" width="8" height="1" rx="0.5" fill="#d7ebff" opacity="0.32"/>',
      '<rect x="66" y="164" width="12" height="1.1" rx="0.5" fill="#fff0b3" opacity="0.35"/>',
      '<rect x="92" y="151" width="9" height="1" rx="0.5" fill="#d7ebff" opacity="0.28"/>',
      '<rect x="78" y="182" width="16" height="1.2" rx="0.6" fill="#fff0b3" opacity="0.26"/>',
      '<rect x="30" y="176" width="10" height="1" rx="0.5" fill="#b8d6ff" opacity="0.22"/>'
    ].join('');

    var sheen = renderGlossSheen(p, 0.12);

    var defs =
      '<linearGradient id="' + p + '-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#04081a"/>' +
        '<stop offset="38%" stop-color="#0d1e4a"/>' +
        '<stop offset="76%" stop-color="#1d3b75"/>' +
        '<stop offset="100%" stop-color="#315896"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-milky" x1="0" y1="1" x2="1" y2="0">' +
        '<stop offset="0%" stop-color="#6ca2f0" stop-opacity="0"/>' +
        '<stop offset="48%" stop-color="#a5c4ff" stop-opacity="0.16"/>' +
        '<stop offset="100%" stop-color="#e8d6ff" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-moon-halo" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#fff4bd" stop-opacity="0.68"/>' +
        '<stop offset="36%" stop-color="#b9dcff" stop-opacity="0.28"/>' +
        '<stop offset="72%" stop-color="#4e79c7" stop-opacity="0.08"/>' +
        '<stop offset="100%" stop-color="#1d3b75" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-moon-fill" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#ffffed"/>' +
        '<stop offset="55%" stop-color="#fff0ad"/>' +
        '<stop offset="100%" stop-color="#e8be63"/>' +
      '</linearGradient>' +
      '<mask id="' + p + '-moon-mask">' +
        '<circle cx="144" cy="54" r="24" fill="#ffffff"/>' +
        '<circle cx="134" cy="46" r="20" fill="#000000"/>' +
      '</mask>' +
      '<linearGradient id="' + p + '-lake" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#274b85"/>' +
        '<stop offset="30%" stop-color="#122752"/>' +
        '<stop offset="100%" stop-color="#050b1d"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-lake-glow" cx="72%" cy="0%" r="55%">' +
        '<stop offset="0%" stop-color="#ffe794" stop-opacity="0.34"/>' +
        '<stop offset="55%" stop-color="#6b94d9" stop-opacity="0.1"/>' +
        '<stop offset="100%" stop-color="#050b1d" stop-opacity="0"/>' +
      '</radialGradient>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="142" fill="url(#' + p + '-sky)"/>' +
      '<polygon points="-10,130 120,-10 180,-10 45,140" fill="url(#' + p + '-milky)"/>' +
      stars.join('') +
      conLines +
      conStars.join('') +
      // Crescent moon & halo
      '<circle cx="144" cy="54" r="56" fill="url(#' + p + '-moon-halo)"/>' +
      '<circle cx="144" cy="54" r="24" fill="url(#' + p + '-moon-fill)" mask="url(#' + p + '-moon-mask)"/>' +
      // Delicate misty far hills
      '<path d="M0,140 L0,118 Q40,104 82,126 Q118,144 156,120 Q180,108 200,116 L200,140 Z" fill="#132652" opacity="0.88"/>' +
      '<path d="M0,140 Q32,122 68,136 Q98,144 134,132 Q170,120 200,130 L200,140 Z" fill="#0a1636"/>' +
      // Lake
      '<rect x="0" y="139" width="200" height="61" fill="url(#' + p + '-lake)"/>' +
      '<rect x="0" y="139" width="200" height="61" fill="url(#' + p + '-lake-glow)"/>' +
      '<line x1="0" y1="139" x2="200" y2="139" stroke="#8bb8f0" stroke-width="0.9" opacity="0.38"/>' +
      ripples.join('') +
      lakeStars +
      // Foreground framing silhouettes & pine trees
      '<path d="M0,152 Q26,136 58,146 L0,156 Z" fill="#050b1c"/>' +
      '<path d="M200,150 Q176,134 148,145 L200,156 Z" fill="#050b1c"/>' +
      pines +
      // Floating stardust motes above water
      '<circle cx="58" cy="120" r="1.4" fill="#ffeaa1" opacity="0.85"/>' +
      '<circle cx="96" cy="126" r="1.1" fill="#fff7d6" opacity="0.72"/>' +
      '<circle cx="122" cy="116" r="1.5" fill="#ffe694" opacity="0.8"/>' +
      '<path d="' + star4Path(112, 128, 3.2, 0.7) + '" fill="#fff6cc" opacity="0.85"/>' +
      '<path d="' + star4Path(46, 118, 2.8, 0.65) + '" fill="#d6ecff" opacity="0.8"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 3. NEON ARCADE — Retro 1989 Arcade
   * ===================================================================== */
  function buildNeonArcade(p) {
    // Crisp violet orthographic grid backdrop
    var bgGrid = [];
    for (var x = 20; x < 200; x += 20) {
      bgGrid.push('<line x1="' + x + '" y1="0" x2="' + x + '" y2="200" stroke="#7d2ae8" stroke-width="0.8" opacity="0.28"/>');
    }
    for (var y = 20; y < 200; y += 20) {
      bgGrid.push('<line x1="0" y1="' + y + '" x2="200" y2="' + y + '" stroke="#7d2ae8" stroke-width="0.8" opacity="0.28"/>');
    }

    // Bottom arcade hyperspace floor strip
    var floorLines = [];
    var fxs = [-80, -30, 10, 44, 74, 100, 126, 156, 190, 230, 280];
    for (var f = 0; f < fxs.length; f += 1) {
      floorLines.push('<line x1="100" y1="158" x2="' + fxs[f] + '" y2="200" stroke="#00f0ff" stroke-width="0.9" opacity="0.5"/>');
    }
    var fhys = [164, 171, 179, 189];
    for (var fh = 0; fh < fhys.length; fh += 1) {
      floorLines.push('<line x1="0" y1="' + fhys[fh] + '" x2="200" y2="' + fhys[fh] + '" stroke="#ff3da6" stroke-width="0.9" opacity="' + fmt(0.38 + fh * 0.14) + '"/>');
    }

    // Crisp 11x10 pixel-art arcade heart emblem
    var heartGrid = [
      '00110001100',
      '01111011110',
      '11111111111',
      '11111111111',
      '11111111111',
      '01111111110',
      '00111111100',
      '00011111000',
      '00001110000',
      '00000100000'
    ];
    var pxSize = 8;
    var startX = 100 - (11 * pxSize) / 2;
    var startY = 92 - (10 * pxSize) / 2;
    var shadowPixels = [];
    var heartPixels = [];
    var specPixels = [];
    for (var r = 0; r < heartGrid.length; r += 1) {
      for (var c = 0; c < heartGrid[r].length; c += 1) {
        if (heartGrid[r][c] === '1') {
          var hx = startX + c * pxSize;
          var hy = startY + r * pxSize;
          shadowPixels.push('<rect x="' + fmt(hx + 3.5) + '" y="' + fmt(hy + 3.5) + '" width="' + fmt(pxSize - 0.8) + '" height="' + fmt(pxSize - 0.8) + '" rx="1.1" fill="#00f0ff"/>');
          heartPixels.push('<rect x="' + fmt(hx) + '" y="' + fmt(hy) + '" width="' + fmt(pxSize - 0.8) + '" height="' + fmt(pxSize - 0.8) + '" rx="1.1"/>');
          // Classic specular pixel glint on upper-left lobe
          if ((r === 1 && c === 2) || (r === 2 && (c === 1 || c === 2)) || (r === 3 && c === 1)) {
            specPixels.push('<rect x="' + fmt(hx + 1) + '" y="' + fmt(hy + 1) + '" width="' + fmt(pxSize - 2.8) + '" height="' + fmt(pxSize - 2.8) + '" rx="0.6" fill="#fff9d6" opacity="0.92"/>');
          }
        }
      }
    }

    // Mini pixel diamond & pixel stars
    function pixelStar(cx, cy, s, col) {
      return (
        '<rect x="' + fmt(cx - s / 2) + '" y="' + fmt(cy - s * 1.5) + '" width="' + fmt(s) + '" height="' + fmt(s * 3) + '" fill="' + col + '"/>' +
        '<rect x="' + fmt(cx - s * 1.5) + '" y="' + fmt(cy - s / 2) + '" width="' + fmt(s * 3) + '" height="' + fmt(s) + '" fill="' + col + '"/>'
      );
    }

    var sheen = renderGlossSheen(p, 0.08);

    var defs =
      '<radialGradient id="' + p + '-bg" cx="50%" cy="46%" r="68%">' +
        '<stop offset="0%" stop-color="#330b66"/>' +
        '<stop offset="52%" stop-color="#190538"/>' +
        '<stop offset="100%" stop-color="#070114"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-heart" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ff8ae2"/>' +
        '<stop offset="35%" stop-color="#ff2e97"/>' +
        '<stop offset="75%" stop-color="#e31279"/>' +
        '<stop offset="100%" stop-color="#8b0fa8"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-heart-halo" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#ff2e97" stop-opacity="0.58"/>' +
        '<stop offset="50%" stop-color="#a832ff" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="#190538" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<filter id="' + p + '-glow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feGaussianBlur stdDeviation="2.6" result="blur"/>' +
        '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
      '<pattern id="' + p + '-scan" width="4" height="4" patternUnits="userSpaceOnUse">' +
        '<rect x="0" y="0" width="4" height="1.5" fill="#000000" fill-opacity="0.24"/>' +
      '</pattern>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-bg)"/>' +
      bgGrid.join('') +
      '<g>' + floorLines.join('') + '</g>' +
      '<line x1="0" y1="158" x2="200" y2="158" stroke="#00f0ff" stroke-width="1.2" opacity="0.65"/>' +
      // Diagonal glowing laser beams
      '<line x1="-10" y1="18" x2="210" y2="162" stroke="#ff2e97" stroke-width="7" opacity="0.24"/>' +
      '<line x1="-10" y1="18" x2="210" y2="162" stroke="#ff5eb5" stroke-width="2" opacity="0.92"/>' +
      '<line x1="-10" y1="18" x2="210" y2="162" stroke="#ffffff" stroke-width="0.7" opacity="0.9"/>' +
      '<line x1="210" y1="14" x2="-10" y2="168" stroke="#00f0ff" stroke-width="7" opacity="0.24"/>' +
      '<line x1="210" y1="14" x2="-10" y2="168" stroke="#3af5ff" stroke-width="2" opacity="0.92"/>' +
      '<line x1="210" y1="14" x2="-10" y2="168" stroke="#ffffff" stroke-width="0.7" opacity="0.9"/>' +
      // Accent thin violet lasers
      '<line x1="-10" y1="126" x2="178" y2="-8" stroke="#a64dff" stroke-width="3.5" opacity="0.28"/>' +
      '<line x1="-10" y1="126" x2="178" y2="-8" stroke="#d59eff" stroke-width="1" opacity="0.75"/>' +
      '<line x1="24" y1="208" x2="208" y2="74" stroke="#ffe45e" stroke-width="3.2" opacity="0.22"/>' +
      '<line x1="24" y1="208" x2="208" y2="74" stroke="#ffe985" stroke-width="0.9" opacity="0.68"/>' +
      // Double diamond arcade emblem frame
      '<polygon points="100,26 164,90 100,154 36,90" fill="#1b0536" fill-opacity="0.52" stroke="#00f0ff" stroke-width="2.4" filter="url(#' + p + '-glow)"/>' +
      '<polygon points="100,34 156,90 100,146 44,90" fill="none" stroke="#ff3da6" stroke-width="1.2" opacity="0.88"/>' +
      // Central heart neon bloom + pixel emblem
      '<circle cx="100" cy="92" r="54" fill="url(#' + p + '-heart-halo)"/>' +
      '<g opacity="0.88">' + shadowPixels.join('') + '</g>' +
      '<g fill="url(#' + p + '-heart)" filter="url(#' + p + '-glow)">' + heartPixels.join('') + '</g>' +
      specPixels.join('') +
      // Orbiting pixel stars & diamonds
      pixelStar(32, 38, 3.6, '#00f0ff') +
      pixelStar(170, 42, 3.2, '#ffe45e') +
      pixelStar(166, 140, 2.8, '#ff5db1') +
      pixelStar(34, 138, 2.6, '#ffe45e') +
      '<polygon points="100,12 106,18 100,24 94,18" fill="#00f0ff" opacity="0.95"/>' +
      // Corner HUD framing ticks
      '<path d="M12,28 L12,12 L28,12" fill="none" stroke="#00f0ff" stroke-width="1.6" opacity="0.72"/>' +
      '<path d="M172,12 L188,12 L188,28" fill="none" stroke="#ff3da6" stroke-width="1.6" opacity="0.72"/>' +
      '<path d="M12,172 L12,188 L28,188" fill="none" stroke="#ff3da6" stroke-width="1.6" opacity="0.72"/>' +
      '<path d="M172,188 L188,188 L188,172" fill="none" stroke="#00f0ff" stroke-width="1.6" opacity="0.72"/>' +
      // Subtle CRT scanline texture
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-scan)"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 4. RAINY BAY — Moody Lo-Fi Harbor
   * ===================================================================== */
  function buildRainyBay(p) {
    var rng = createRng(994411);

    // Distant warm golden & coral harbor lamp bokeh
    var bokehData = [
      [18, 126, 8, '#ff9f43', 0.24],
      [32, 122, 5.5, '#ffd166', 0.42],
      [48, 127, 11, '#ff7b6b', 0.22],
      [62, 124, 4.5, '#ffe599', 0.56],
      [78, 126, 9, '#ffb347', 0.26],
      [94, 125, 5, '#ff8e72', 0.48],
      [112, 127, 7, '#ffd166', 0.34],
      [126, 128, 4.2, '#ffe89a', 0.5],
      // Soft atmospheric higher out-of-focus bokeh orbs
      [24, 98, 15, '#ffaa5e', 0.09],
      [58, 104, 12, '#ff7f6e', 0.08],
      [88, 112, 9, '#ffd166', 0.11],
      [176, 106, 14, '#79d0d6', 0.07]
    ];
    var bokeh = [];
    for (var b = 0; b < bokehData.length; b += 1) {
      var bk = bokehData[b];
      bokeh.push('<circle cx="' + bk[0] + '" cy="' + bk[1] + '" r="' + bk[2] + '" fill="' + bk[3] + '" opacity="' + bk[4] + '"/>');
      if (bk[2] <= 6) {
        bokeh.push('<circle cx="' + bk[0] + '" cy="' + bk[1] + '" r="' + fmt(bk[2] * 0.42) + '" fill="#fff6cc" opacity="' + fmt(bk[4] * 1.1) + '"/>');
      }
    }

    // Horizontal shimmering water reflections matching the harbor lamps
    var reflections = [];
    var refSources = [
      [32, '#ffd166', 14],
      [48, '#ff7b6b', 18],
      [62, '#ffe599', 16],
      [78, '#ffb347', 20],
      [94, '#ff8e72', 14],
      [112, '#ffd166', 16],
      [148, '#ffe999', 24]
    ];
    for (var rs = 0; rs < refSources.length; rs += 1) {
      var src = refSources[rs];
      for (var row = 0; row < 6; row += 1) {
        var ry = 139 + row * 7.8 + (rs % 2) * 2;
        var rw = src[2] * (1.1 - row * 0.1) * (0.72 + rng() * 0.45);
        var rx = src[0] - rw / 2 + (rng() - 0.5) * 4;
        reflections.push(
          '<rect x="' + fmt(rx) + '" y="' + fmt(ry) + '" width="' + fmt(rw) + '" height="' + fmt(1.6 + row * 0.12) + '" rx="0.9" fill="' + src[1] + '" opacity="' + fmt(0.44 - row * 0.055) + '"/>'
        );
      }
    }

    // Delicate diagonal rain streaks
    var rain = [];
    for (var i = 0; i < 44; i += 1) {
      var rx1 = rng() * 230 - 10;
      var ry1 = rng() * 195 - 15;
      var len = rng() * 24 + 14;
      var op = rng() * 0.28 + 0.12;
      rain.push(
        '<line x1="' + fmt(rx1) + '" y1="' + fmt(ry1) + '" x2="' + fmt(rx1 - len * 0.32) + '" y2="' + fmt(ry1 + len) + '" stroke="#d9f2f7" stroke-width="' + fmt(rng() < 0.2 ? 1.0 : 0.65) + '" stroke-linecap="round" opacity="' + fmt(op) + '"/>'
      );
    }

    var sheen = renderGlossSheen(p, 0.1);

    var defs =
      '<linearGradient id="' + p + '-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#091a24"/>' +
        '<stop offset="36%" stop-color="#143242"/>' +
        '<stop offset="72%" stop-color="#275061"/>' +
        '<stop offset="100%" stop-color="#4c757d"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-water" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#224957"/>' +
        '<stop offset="28%" stop-color="#122b38"/>' +
        '<stop offset="100%" stop-color="#06121a"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-beam" x1="1" y1="0.5" x2="0" y2="0.2">' +
        '<stop offset="0%" stop-color="#fff4bd" stop-opacity="0.62"/>' +
        '<stop offset="45%" stop-color="#ffe599" stop-opacity="0.18"/>' +
        '<stop offset="100%" stop-color="#cce8ed" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-mist" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#8ab3b8" stop-opacity="0"/>' +
        '<stop offset="50%" stop-color="#9dc3c7" stop-opacity="0.26"/>' +
        '<stop offset="100%" stop-color="#224957" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-lamp" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#fffbe0" stop-opacity="0.98"/>' +
        '<stop offset="36%" stop-color="#ffd56b" stop-opacity="0.55"/>' +
        '<stop offset="100%" stop-color="#ffd56b" stop-opacity="0"/>' +
      '</radialGradient>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="136" fill="url(#' + p + '-sky)"/>' +
      // Low moody clouds
      '<path d="M0,48 Q34,34 68,46 Q104,30 144,44 Q174,36 200,48 L200,72 L0,72 Z" fill="#102734" opacity="0.45"/>' +
      '<ellipse cx="52" cy="76" rx="64" ry="12" fill="#3e6873" opacity="0.22"/>' +
      '<ellipse cx="148" cy="68" rx="58" ry="10" fill="#3c6370" opacity="0.18"/>' +
      // Distant foggy harbor bank
      '<path d="M0,134 L0,118 Q28,112 52,120 Q84,114 114,124 L138,134 Z" fill="#152c38"/>' +
      '<rect x="0" y="122" width="200" height="22" fill="url(#' + p + '-mist)"/>' +
      bokeh.join('') +
      // Harbor water
      '<rect x="0" y="134" width="200" height="66" fill="url(#' + p + '-water)"/>' +
      '<line x1="0" y1="134" x2="200" y2="134" stroke="#8cb6bd" stroke-width="0.9" opacity="0.34"/>' +
      reflections.join('') +
      // Lighthouse beam sweeping across twilight sky
      '<polygon points="148,74 0,32 0,94" fill="url(#' + p + '-beam)"/>' +
      // Minimalist wooden pier & pilings
      '<rect x="108" y="132" width="92" height="5" fill="#0b171f"/>' +
      '<rect x="114" y="137" width="3.5" height="15" fill="#0b171f"/>' +
      '<rect x="132" y="137" width="3.5" height="17" fill="#0b171f"/>' +
      '<rect x="158" y="137" width="4" height="18" fill="#0b171f"/>' +
      '<rect x="180" y="137" width="4" height="19" fill="#0b171f"/>' +
      // Tiny bollard on pier end
      '<rect x="112" y="127" width="3.2" height="5.5" rx="0.8" fill="#0b171f"/>' +
      // Rocky jetty mound beneath lighthouse
      '<path d="M126,136 Q142,121 162,123 Q182,118 200,126 L200,137 L126,137 Z" fill="#08121a"/>' +
      // Tapered minimalist lighthouse silhouette
      '<path d="M140,126 L143.5,82 L152.5,82 L156,126 Z" fill="#0b1720"/>' +
      // Subtle warm reflection edge on left wall of lighthouse
      '<line x1="143.5" y1="83" x2="140.4" y2="125" stroke="#5b7f87" stroke-width="0.8" opacity="0.48"/>' +
      // Gallery balcony & lantern room
      '<rect x="140.5" y="79" width="15" height="3.2" rx="0.6" fill="#0b1720"/>' +
      '<rect x="143" y="69" width="10" height="10" fill="#0b1720"/>' +
      '<rect x="144.4" y="71" width="7.2" height="6.2" rx="0.6" fill="#ffe799"/>' +
      // Dome roof & lightning spire
      '<path d="M142,69.5 Q148,60 154,69.5 Z" fill="#08121a"/>' +
      '<line x1="148" y1="60" x2="148" y2="55" stroke="#08121a" stroke-width="1.2"/>' +
      // Lantern warm halo glow
      '<circle cx="148" cy="74" r="18" fill="url(#' + p + '-lamp)"/>' +
      // Tiny window glow halfway down tower
      '<rect x="146.7" y="102" width="2.6" height="4.2" rx="0.5" fill="#ffd97d" opacity="0.88"/>' +
      // Gentle water ripples near pier pilings
      '<line x1="106" y1="152" x2="144" y2="152" stroke="#7eaab3" stroke-width="0.8" opacity="0.28"/>' +
      '<line x1="140" y1="156" x2="192" y2="156" stroke="#7eaab3" stroke-width="0.9" opacity="0.24"/>' +
      // Diagonal rain overlay
      rain.join('') +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 5. SUNLIT STRINGS — Iconic 2007 iPod-Commercial Golden Hour
   * ===================================================================== */
  function buildSunlitStrings(p) {
    // Alternating vivid golden-hour sunburst wedges centered at (96, 126)
    var rays = [];
    var cx = 96;
    var cy = 126;
    var rayR = 230;
    var numRays = 16;
    for (var i = 0; i < numRays; i += 1) {
      var a1 = (Math.PI * 2 * i) / numRays;
      var a2 = a1 + (Math.PI * 2) / (numRays * 2);
      var x1 = cx + Math.cos(a1) * rayR;
      var y1 = cy + Math.sin(a1) * rayR;
      var x2 = cx + Math.cos(a2) * rayR;
      var y2 = cy + Math.sin(a2) * rayR;
      rays.push(
        '<polygon points="' + cx + ',' + cy + ' ' + fmt(x1) + ',' + fmt(y1) + ' ' + fmt(x2) + ',' + fmt(y2) + '" fill="' + (i % 2 === 0 ? '#fff099' : '#d93232') + '" opacity="' + (i % 2 === 0 ? '0.20' : '0.12') + '"/>'
      );
    }

    // Minimalist silhouette acoustic guitar built in local coords centered on body waist, rotated cleanly
    var guitarBody =
      'M0,-40 ' +
      'C16,-40 24,-28 21,-14 ' +
      'C19,-5 14,-2 14,3 ' +
      'C14,9 28,16 30,31 ' +
      'C32,50 18,62 0,62 ' +
      'C-18,62 -32,50 -30,31 ' +
      'C-28,16 -14,9 -14,3 ' +
      'C-14,-2 -19,-5 -21,-14 ' +
      'C-24,-28 -16,-40 0,-40 Z';

    var sheen = renderGlossSheen(p, 0.14);

    var defs =
      '<radialGradient id="' + p + '-sunburst" cx="48%" cy="63%" r="74%">' +
        '<stop offset="0%" stop-color="#fff8b8"/>' +
        '<stop offset="22%" stop-color="#ffd247"/>' +
        '<stop offset="50%" stop-color="#ff8524"/>' +
        '<stop offset="80%" stop-color="#ed4037"/>' +
        '<stop offset="100%" stop-color="#b51c48"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-ribbon1" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0%" stop-color="#fff8d6" stop-opacity="0.1"/>' +
        '<stop offset="30%" stop-color="#fff8d6" stop-opacity="0.82"/>' +
        '<stop offset="72%" stop-color="#ffd966" stop-opacity="0.72"/>' +
        '<stop offset="100%" stop-color="#ff884d" stop-opacity="0.12"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-ribbon2" x1="0" y1="1" x2="1" y2="0">' +
        '<stop offset="0%" stop-color="#ff5e78" stop-opacity="0.16"/>' +
        '<stop offset="48%" stop-color="#fff2b2" stop-opacity="0.76"/>' +
        '<stop offset="100%" stop-color="#ff6b6b" stop-opacity="0.18"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-sil" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#2e0d1a"/>' +
        '<stop offset="50%" stop-color="#17060d"/>' +
        '<stop offset="100%" stop-color="#0b0206"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-hole" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#fff099"/>' +
        '<stop offset="68%" stop-color="#ff9933"/>' +
        '<stop offset="100%" stop-color="#e33e32"/>' +
      '</radialGradient>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-sunburst)"/>' +
      rays.join('') +
      // Flowing soundwave ribbons curving dynamically across golden sky
      '<path d="M-12,138 C36,92 64,158 112,110 C148,74 176,84 214,42 L214,56 C178,96 150,88 116,122 C66,170 36,106 -12,148 Z" fill="url(#' + p + '-ribbon1)"/>' +
      '<path d="M-12,158 C38,118 76,172 126,126 C158,96 182,110 214,74 L214,82 C182,118 160,104 128,136 C78,184 38,128 -12,166 Z" fill="url(#' + p + '-ribbon2)"/>' +
      '<path d="M-8,116 C38,76 74,132 122,86 C158,52 184,58 210,22" fill="none" stroke="#fff7cc" stroke-width="1.6" opacity="0.68"/>' +
      // Subtle floating bokeh orbs for golden-hour warmth
      '<circle cx="42" cy="54" r="14" fill="#fff4bd" opacity="0.22"/>' +
      '<circle cx="162" cy="144" r="20" fill="#ffe180" opacity="0.18"/>' +
      '<circle cx="152" cy="64" r="8" fill="#ffffff" opacity="0.24"/>' +
      // Acoustic Guitar Silhouette tilted at iconic dynamic angle
      '<g transform="translate(88, 128) rotate(28)">' +
        // Warm sun rim halo behind body
        '<path d="' + guitarBody + '" fill="#fff099" opacity="0.24" transform="translate(-2.2, -1.5)"/>' +
        // Guitar body
        '<path d="' + guitarBody + '" fill="url(#' + p + '-sil)"/>' +
        // Delicate golden edge catchlight along upper-left curve
        '<path d="M-1,-40 C-16,-40 -24,-28 -21,-14 C-19,-5 -14,-2 -14,3 C-14,9 -28,16 -30,31" fill="none" stroke="#ffd873" stroke-width="1.2" opacity="0.72"/>' +
        // Sound hole glowing with sunburst
        '<circle cx="0" cy="-1" r="10.5" fill="url(#' + p + '-hole)"/>' +
        '<circle cx="0" cy="-1" r="12.6" fill="none" stroke="#ffd970" stroke-width="0.9" stroke-opacity="0.68"/>' +
        // Sleek acoustic bridge
        '<rect x="-11" y="36" width="22" height="4.8" rx="1.2" fill="#2e0d1a" stroke="#ffbd59" stroke-width="0.5" stroke-opacity="0.55"/>' +
        // Fretboard neck
        '<path d="M-4.6,-38 L-3.6,-94 L3.6,-94 L4.6,-38 Z" fill="url(#' + p + '-sil)"/>' +
        // Classic headstock & 6 tuning pegs
        '<path d="M-3.8,-94 L-6.2,-112 L-5.2,-115 L5.2,-115 L6.2,-112 L3.8,-94 Z" fill="#17060d"/>' +
        '<rect x="-8.6" y="-111" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        '<rect x="-8.8" y="-105" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        '<rect x="-8.4" y="-99" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        '<rect x="5.8" y="-111" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        '<rect x="6.0" y="-105" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        '<rect x="5.6" y="-99" width="2.8" height="1.8" rx="0.6" fill="#2b0c18"/>' +
        // Hair-thin glistening strings
        '<line x1="-2.4" y1="37" x2="-2.2" y2="-96" stroke="#ffdf80" stroke-width="0.45" opacity="0.62"/>' +
        '<line x1="-0.8" y1="37" x2="-0.7" y2="-96" stroke="#fff2bf" stroke-width="0.42" opacity="0.66"/>' +
        '<line x1="0.8" y1="37" x2="0.7" y2="-96" stroke="#fff2bf" stroke-width="0.42" opacity="0.66"/>' +
        '<line x1="2.4" y1="37" x2="2.2" y2="-96" stroke="#ffdf80" stroke-width="0.45" opacity="0.62"/>' +
      '</g>' +
      // Crisp floating music note & sparkle accents
      '<g transform="translate(154, 42) rotate(-10)" fill="#1d0711" opacity="0.88">' +
        '<rect x="0" y="0" width="2.4" height="16" rx="0.8"/>' +
        '<rect x="11" y="-3" width="2.4" height="16" rx="0.8"/>' +
        '<polygon points="0,0 13.4,-3 13.4,1 0,4"/>' +
        '<ellipse cx="-2.2" cy="16.5" rx="4.1" ry="2.9" transform="rotate(-18 -2.2 16.5)"/>' +
        '<ellipse cx="8.8" cy="13.5" rx="4.1" ry="2.9" transform="rotate(-18 8.8 13.5)"/>' +
      '</g>' +
      '<path d="' + star4Path(46, 82, 8.2, 1.8) + '" fill="#fffce0" opacity="0.95"/>' +
      '<path d="' + star4Path(162, 92, 6.2, 1.4) + '" fill="#fff6bf" opacity="0.9"/>' +
      '<path d="' + star4Path(132, 28, 4.6, 1.0) + '" fill="#ffffff" opacity="0.88"/>' +
      '<path d="' + star4Path(28, 138, 4.8, 1.1) + '" fill="#fff7cc" opacity="0.85"/>' +
      '<circle cx="174" cy="70" r="2.2" fill="#fffce0" opacity="0.82"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 6. PAPER LANTERNS — Twilight River Lanterns
   * ===================================================================== */
  function buildPaperLanterns(p) {
    function lantern(x, y, s, idx) {
      var haloR = 30 * s;
      return (
        '<g transform="translate(' + fmt(x) + ',' + fmt(y) + ') scale(' + fmt(s) + ')">' +
          '<circle cx="0" cy="0" r="' + fmt(haloR / s) + '" fill="url(#' + p + '-halo)"/>' +
          // Paper lantern body tapered gently like a traditional sky lantern
          '<path d="M-11,-14 Q-12,-17 0,-17 Q12,-17 11,-14 L13.5,6 Q13.5,11 8,14 L-8,14 Q-13.5,11 -13.5,6 Z" fill="url(#' + p + '-lant' + idx + ')"/>' +
          // Subtle inner vertical bamboo ribs
          '<path d="M-4.5,-16.2 Q-6,0 -4,13.8" fill="none" stroke="#a63c14" stroke-width="0.65" opacity="0.28"/>' +
          '<path d="M4.5,-16.2 Q6,0 4,13.8" fill="none" stroke="#a63c14" stroke-width="0.65" opacity="0.28"/>' +
          // Bottom glowing rim & warm core flame
          '<ellipse cx="0" cy="13.5" rx="7.2" ry="1.8" fill="#5e1b18" opacity="0.55"/>' +
          '<ellipse cx="0" cy="12" rx="4.6" ry="2.2" fill="#fff9cc"/>' +
        '</g>'
      );
    }

    var lanternsSpec = [
      [74, 88, 1.05, 0],
      [146, 62, 0.72, 1],
      [118, 108, 0.56, 0],
      [36, 54, 0.48, 1],
      [166, 102, 0.42, 0],
      [98, 32, 0.34, 1]
    ];
    var lanternEls = [];
    var pondRipples = [];
    for (var i = 0; i < lanternsSpec.length; i += 1) {
      var l = lanternsSpec[i];
      lanternEls.push(lantern(l[0], l[1], l[2], l[3]));
      // Mirror glow ripples onto quiet pond beneath each lantern
      var count = l[2] > 0.7 ? 7 : 4;
      for (var r = 0; r < count; r += 1) {
        var ry = 140 + r * (l[2] > 0.7 ? 7.2 : 8.5) + (i % 2) * 2;
        if (ry > 196) {
          continue;
        }
        var rw = (22 * l[2]) * (1.15 - r * 0.1) + (r % 2 === 0 ? 4 : -2);
        pondRipples.push(
          '<rect x="' + fmt(l[0] - rw / 2) + '" y="' + fmt(ry) + '" width="' + fmt(rw) + '" height="' + fmt(1.5 + l[2] * 0.8) + '" rx="1" fill="' + (r < 2 ? '#ffe082' : '#f27c38') + '" opacity="' + fmt((0.58 - r * 0.075) * Math.min(1, l[2] + 0.35)) + '"/>'
        );
      }
    }

    var stars = [
      '<circle cx="24" cy="18" r="0.9" fill="#ffe6f0" opacity="0.65"/>',
      '<circle cx="58" cy="24" r="0.7" fill="#ffffff" opacity="0.52"/>',
      '<circle cx="128" cy="16" r="1.0" fill="#ffd9e8" opacity="0.62"/>',
      '<circle cx="176" cy="24" r="0.85" fill="#ffffff" opacity="0.58"/>',
      '<circle cx="188" cy="46" r="0.65" fill="#ffe4b5" opacity="0.48"/>',
      '<circle cx="14" cy="40" r="0.7" fill="#ffffff" opacity="0.46"/>'
    ].join('');

    var embers = [
      '<circle cx="64" cy="60" r="1.1" fill="#ffe082" opacity="0.82"/>',
      '<circle cx="88" cy="52" r="0.9" fill="#fff3b0" opacity="0.7"/>',
      '<circle cx="134" cy="84" r="1.0" fill="#ffb84d" opacity="0.76"/>',
      '<circle cx="156" cy="42" r="0.85" fill="#ffe694" opacity="0.72"/>',
      '<circle cx="48" cy="108" r="1.0" fill="#ffd166" opacity="0.66"/>',
      '<circle cx="104" cy="76" r="0.8" fill="#fff2b8" opacity="0.62"/>'
    ].join('');

    var sheen = renderGlossSheen(p, 0.11);

    var defs =
      '<linearGradient id="' + p + '-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#0b102d"/>' +
        '<stop offset="36%" stop-color="#1e1c4a"/>' +
        '<stop offset="68%" stop-color="#4e2352"/>' +
        '<stop offset="88%" stop-color="#8c3252"/>' +
        '<stop offset="100%" stop-color="#cf5c55"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-pond" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#5c2842"/>' +
        '<stop offset="35%" stop-color="#211333"/>' +
        '<stop offset="100%" stop-color="#090717"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-halo" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#ffd966" stop-opacity="0.64"/>' +
        '<stop offset="38%" stop-color="#ff7833" stop-opacity="0.26"/>' +
        '<stop offset="72%" stop-color="#d93b3b" stop-opacity="0.08"/>' +
        '<stop offset="100%" stop-color="#4e2352" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + p + '-lant0" cx="50%" cy="74%" r="72%">' +
        '<stop offset="0%" stop-color="#fffbe0"/>' +
        '<stop offset="36%" stop-color="#ffd159"/>' +
        '<stop offset="72%" stop-color="#ff772e"/>' +
        '<stop offset="100%" stop-color="#c7322a"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + p + '-lant1" cx="50%" cy="72%" r="72%">' +
        '<stop offset="0%" stop-color="#fff6cc"/>' +
        '<stop offset="40%" stop-color="#ffb84d"/>' +
        '<stop offset="76%" stop-color="#ed5933"/>' +
        '<stop offset="100%" stop-color="#a82630"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-mist" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#f29b82" stop-opacity="0"/>' +
        '<stop offset="50%" stop-color="#f29b82" stop-opacity="0.28"/>' +
        '<stop offset="100%" stop-color="#4e2352" stop-opacity="0"/>' +
      '</linearGradient>' +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="136" fill="url(#' + p + '-sky)"/>' +
      stars +
      // Soft plum dusk cloud wisps
      '<ellipse cx="48" cy="44" rx="52" ry="7" fill="#6b2e5e" opacity="0.26"/>' +
      '<ellipse cx="152" cy="78" rx="46" ry="6" fill="#9c3c58" opacity="0.22"/>' +
      // Misty layered mountain silhouettes
      '<path d="M0,136 L0,108 Q36,92 66,112 Q98,128 134,102 Q166,86 200,104 L200,136 Z" fill="#3a1e47" opacity="0.72"/>' +
      '<rect x="0" y="114" width="200" height="22" fill="url(#' + p + '-mist)"/>' +
      '<path d="M0,136 L0,120 Q28,108 60,124 Q102,138 144,120 Q176,110 200,118 L200,136 Z" fill="#211233" opacity="0.9"/>' +
      // Pond
      '<rect x="0" y="135" width="200" height="65" fill="url(#' + p + '-pond)"/>' +
      '<line x1="0" y1="135" x2="200" y2="135" stroke="#e38878" stroke-width="0.8" opacity="0.34"/>' +
      pondRipples.join('') +
      // Dark curving shoreline tufts framing pond edges
      '<path d="M0,144 Q24,132 48,140 L0,148 Z" fill="#0d081c"/>' +
      '<path d="M200,146 Q178,131 154,140 L200,149 Z" fill="#0d081c"/>' +
      embers +
      lanternEls.join('') +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * 7. VELVET HORIZON — Dream Pop Afterglow
   * ===================================================================== */
  function buildVelvetHorizon(p) {
    // Ocean soft shimmering sun path
    var oceanLines = [];
    for (var i = 0; i < 9; i += 1) {
      var oy = 142 + i * 6.2;
      var ow = 76 - i * 5.2 + (i % 2 === 0 ? 8 : -4);
      oceanLines.push(
        '<rect x="' + fmt(100 - ow / 2) + '" y="' + fmt(oy) + '" width="' + fmt(ow) + '" height="' + fmt(1.8 + i * 0.14) + '" rx="1" fill="' + (i < 4 ? '#ffe4cc' : '#f2a7be') + '" opacity="' + fmt(0.62 - i * 0.055) + '"/>'
      );
    }

    var defs =
      '<linearGradient id="' + p + '-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#2c3a75"/>' +
        '<stop offset="28%" stop-color="#695b9e"/>' +
        '<stop offset="56%" stop-color="#b884b5"/>' +
        '<stop offset="80%" stop-color="#f2a7a8"/>' +
        '<stop offset="100%" stop-color="#ffd5b8"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-sun-halo" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#fff9f0" stop-opacity="0.98"/>' +
        '<stop offset="28%" stop-color="#ffd2b0" stop-opacity="0.72"/>' +
        '<stop offset="58%" stop-color="#f29cb5" stop-opacity="0.28"/>' +
        '<stop offset="100%" stop-color="#b884b5" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-cloud-l" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#5a5c96"/>' +
        '<stop offset="55%" stop-color="#a582b5"/>' +
        '<stop offset="100%" stop-color="#ffc4bd"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-cloud-r" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#7c6ea8"/>' +
        '<stop offset="55%" stop-color="#d69bb8"/>' +
        '<stop offset="100%" stop-color="#ffdec4"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-cloud-low" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ffd4c4"/>' +
        '<stop offset="100%" stop-color="#f09db0"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-ocean" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#d994ad"/>' +
        '<stop offset="32%" stop-color="#80649e"/>' +
        '<stop offset="72%" stop-color="#3e3f73"/>' +
        '<stop offset="100%" stop-color="#1e244d"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-glass" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>' +
        '<stop offset="55%" stop-color="#ffffff" stop-opacity="0.1"/>' +
        '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<clipPath id="' + p + '-sky-clip"><rect x="0" y="0" width="200" height="138"/></clipPath>';

    var body =
      '<rect x="0" y="0" width="200" height="140" fill="url(#' + p + '-sky)"/>' +
      // Evening twilight star
      '<path d="' + star4Path(156, 36, 4.4, 1.0) + '" fill="#fff8f0" opacity="0.92"/>' +
      '<circle cx="48" cy="24" r="1" fill="#fff8f0" opacity="0.65"/>' +
      '<circle cx="122" cy="18" r="0.85" fill="#fff8f0" opacity="0.58"/>' +
      // Luminous sun halo sinking behind horizon
      '<g clip-path="url(#' + p + '-sky-clip)">' +
        '<circle cx="100" cy="138" r="88" fill="url(#' + p + '-sun-halo)"/>' +
        '<circle cx="100" cy="138" r="32" fill="#fff8ef" opacity="0.9"/>' +
      '</g>' +
      // Smooth sculpted pastel cloud layers
      '<path d="M-12,78 Q6,56 30,66 Q48,44 76,58 Q96,54 112,72 Q124,78 118,86 L-12,86 Z" fill="url(#' + p + '-cloud-l)" opacity="0.92"/>' +
      '<path d="M108,82 Q126,64 148,70 Q168,50 192,62 L212,62 L212,92 L108,92 Z" fill="url(#' + p + '-cloud-r)" opacity="0.88"/>' +
      '<path d="M-8,118 Q18,98 48,108 Q70,96 92,114 L92,122 L-8,122 Z" fill="url(#' + p + '-cloud-low)" opacity="0.78"/>' +
      '<path d="M118,120 Q140,100 166,108 Q186,98 210,114 L210,124 L118,124 Z" fill="url(#' + p + '-cloud-low)" opacity="0.82"/>' +
      // Serene dream-pop ocean
      '<rect x="0" y="138" width="200" height="62" fill="url(#' + p + '-ocean)"/>' +
      '<line x1="0" y1="138" x2="200" y2="138" stroke="#fff2e6" stroke-width="1.2" opacity="0.8"/>' +
      oceanLines.join('') +
      // Calm gentle side wave ribbons
      '<path d="M8,162 Q28,159 48,162" fill="none" stroke="#ffd9c9" stroke-width="0.9" opacity="0.34"/>' +
      '<path d="M148,170 Q170,167 192,170" fill="none" stroke="#f5bfd0" stroke-width="0.9" opacity="0.3"/>' +
      '<path d="M16,184 Q42,181 66,184" fill="none" stroke="#c9a9d9" stroke-width="0.9" opacity="0.26"/>' +
      // Crisp thin diagonal glass catchlight reflection
      '<polygon points="0,48 48,0 74,0 0,74" fill="url(#' + p + '-glass)"/>' +
      '<polygon points="0,84 84,0 90,0 0,90" fill="#ffffff" opacity="0.14"/>' +
      '<line x1="0" y1="98" x2="98" y2="0" stroke="#ffffff" stroke-width="1" opacity="0.24"/>' +
      '<rect x="0.5" y="0.5" width="199" height="199" fill="none" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1"/>';

    return { defs: defs, body: body };
  }

  var COVER_BUILDERS = {
    'midnight-drive': buildMidnightDrive,
    'starlight-promenade': buildStarlightPromenade,
    'neon-arcade': buildNeonArcade,
    'rainy-bay': buildRainyBay,
    'sunlit-strings': buildSunlitStrings,
    'paper-lanterns': buildPaperLanterns,
    'velvet-horizon': buildVelvetHorizon
  };

  /* =====================================================================
   * SPLIT-SCREEN PREVIEW GRAPHICS
   * ===================================================================== */
  function buildGraphicBrick(p) {
    var rowColors = [
      ['#ff5c6c', '#d12c43'],
      ['#ff9b3d', '#d46617'],
      ['#ffd94a', '#cf9c15'],
      ['#4cd97b', '#1fa651'],
      ['#3dc8ff', '#1685c9']
    ];
    var bricks = [];
    var bw = 22;
    var bh = 9.5;
    var gap = 2.6;
    var startX = 15;
    var startY = 38;
    for (var r = 0; r < 5; r += 1) {
      for (var c = 0; c < 7; c += 1) {
        // Leave 3 knocked-out spaces for lively mid-game feel
        if ((r === 4 && (c === 3 || c === 4)) || (r === 3 && c === 4)) {
          continue;
        }
        var bx = startX + c * (bw + gap);
        var by = startY + r * (bh + gap);
        bricks.push(
          '<rect x="' + fmt(bx) + '" y="' + fmt(by) + '" width="' + bw + '" height="' + bh + '" rx="2" fill="url(#' + p + '-br' + r + ')"/>' +
          '<rect x="' + fmt(bx + 1.2) + '" y="' + fmt(by + 1) + '" width="' + fmt(bw - 2.4) + '" height="3.2" rx="1" fill="#ffffff" opacity="0.38"/>'
        );
      }
    }

    var brickDefs = [];
    for (var d = 0; d < rowColors.length; d += 1) {
      brickDefs.push(
        '<linearGradient id="' + p + '-br' + d + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="' + rowColors[d][0] + '"/>' +
          '<stop offset="100%" stop-color="' + rowColors[d][1] + '"/>' +
        '</linearGradient>'
      );
    }

    var sheen = renderGlossSheen(p, 0.14);
    var defs =
      '<linearGradient id="' + p + '-bg" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#0b1730"/>' +
        '<stop offset="58%" stop-color="#11284f"/>' +
        '<stop offset="100%" stop-color="#081226"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-paddle" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ffffff"/>' +
        '<stop offset="48%" stop-color="#8ae2ff"/>' +
        '<stop offset="100%" stop-color="#1e88d4"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-trail" x1="0" y1="1" x2="1" y2="0">' +
        '<stop offset="0%" stop-color="#3dc8ff" stop-opacity="0"/>' +
        '<stop offset="100%" stop-color="#b8f4ff" stop-opacity="0.65"/>' +
      '</linearGradient>' +
      '<radialGradient id="' + p + '-ball-glow" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>' +
        '<stop offset="40%" stop-color="#6ce2ff" stop-opacity="0.45"/>' +
        '<stop offset="100%" stop-color="#3dc8ff" stop-opacity="0"/>' +
      '</radialGradient>' +
      brickDefs.join('') +
      sheen.defs;

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-bg)"/>' +
      // Subtle recessed inner arcade frame
      '<rect x="7" y="7" width="186" height="186" rx="10" fill="none" stroke="#5da8e6" stroke-opacity="0.28" stroke-width="1.5"/>' +
      // Mini retro HUD bar
      '<rect x="15" y="18" width="44" height="7" rx="3.5" fill="#3dc8ff" opacity="0.3"/>' +
      '<rect x="17" y="20" width="28" height="3" rx="1.5" fill="#8ae8ff" opacity="0.85"/>' +
      '<circle cx="163" cy="21.5" r="3" fill="#ff5c6c"/>' +
      '<circle cx="172" cy="21.5" r="3" fill="#ff5c6c"/>' +
      '<circle cx="181" cy="21.5" r="3" fill="#ff5c6c"/>' +
      bricks.join('') +
      // Glowing ball trail rising off paddle toward bricks
      '<polygon points="94,162 128,118 119,112 88,162" fill="url(#' + p + '-trail)"/>' +
      '<circle cx="124" cy="116" r="14" fill="url(#' + p + '-ball-glow)"/>' +
      '<circle cx="124" cy="116" r="5.6" fill="#ffffff"/>' +
      '<circle cx="122.4" cy="114.2" r="1.8" fill="#dcf7ff"/>' +
      // Glossy paddle + ambient bounce glow
      '<ellipse cx="96" cy="176" rx="34" ry="5" fill="#3dc8ff" opacity="0.22"/>' +
      '<rect x="64" y="164" width="64" height="10" rx="5" fill="url(#' + p + '-paddle)"/>' +
      '<rect x="69" y="165.8" width="54" height="2.8" rx="1.4" fill="#ffffff" opacity="0.72"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  function buildGraphicSettings(p, isBlack) {
    var gearOuter = buildGearPath(100, 86, 52, 40, 17, 10);
    var sheen = renderGlossSheen(p, isBlack ? 0.08 : 0.22);

    var defs =
      '<radialGradient id="' + p + '-bg" cx="50%" cy="38%" r="72%">' +
        (isBlack
          ? '<stop offset="0%" stop-color="#323741"/><stop offset="56%" stop-color="#181b21"/><stop offset="100%" stop-color="#090a0d"/>'
          : '<stop offset="0%" stop-color="#f7f9fc"/><stop offset="56%" stop-color="#d4dae3"/><stop offset="100%" stop-color="#a5aebc"/>') +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-gear" x1="0" y1="0" x2="1" y2="1">' +
        (isBlack
          ? '<stop offset="0%" stop-color="#626b78"/><stop offset="48%" stop-color="#30353e"/><stop offset="100%" stop-color="#14171c"/>'
          : '<stop offset="0%" stop-color="#ffffff"/><stop offset="44%" stop-color="#cbd2dc"/><stop offset="100%" stop-color="#7c8594"/>') +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-bevel" x1="0" y1="1" x2="0" y2="0">' +
        (isBlack
          ? '<stop offset="0%" stop-color="#8b95a5" stop-opacity="0.45"/><stop offset="100%" stop-color="#0a0c10" stop-opacity="0.8"/>'
          : '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="100%" stop-color="#5d6675" stop-opacity="0.5"/>') +
      '</linearGradient>' +
      '<pattern id="' + p + '-brush" width="8" height="3" patternUnits="userSpaceOnUse">' +
        '<line x1="0" y1="0.5" x2="8" y2="0.5" stroke="' + (isBlack ? '#ffffff' : '#000000') + '" stroke-opacity="' + (isBlack ? '0.035' : '0.03') + '" stroke-width="0.6"/>' +
      '</pattern>' +
      '<linearGradient id="' + p + '-knob" x1="0" y1="0" x2="0" y2="1">' +
        (isBlack
          ? '<stop offset="0%" stop-color="#757e8c"/><stop offset="100%" stop-color="#22262d"/>'
          : '<stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#a2aab8"/>') +
      '</linearGradient>' +
      sheen.defs;

    var accentTrack = isBlack ? '#4ba3ff' : '#2d8be8';
    var trackBg = isBlack ? '#0b0d12' : '#7b8494';
    var knobX = isBlack ? 124 : 84;

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-bg)"/>' +
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-brush)"/>' +
      // Soft machined drop shadow under gear
      '<path d="' + gearOuter + '" fill="#000000" fill-rule="evenodd" opacity="' + (isBlack ? '0.52' : '0.24') + '" transform="translate(0, 4)"/>' +
      // Main metallic gear
      '<path d="' + gearOuter + '" fill="url(#' + p + '-gear)" fill-rule="evenodd" stroke="' + (isBlack ? '#8a94a6' : '#5e6775') + '" stroke-opacity="' + (isBlack ? '0.5' : '0.35') + '" stroke-width="1"/>' +
      // Satin recessed inner chamfer ring
      '<circle cx="100" cy="86" r="28" fill="none" stroke="url(#' + p + '-bevel)" stroke-width="4.2"/>' +
      '<circle cx="100" cy="86" r="17" fill="none" stroke="' + (isBlack ? '#9aa4b5' : '#ffffff') + '" stroke-opacity="' + (isBlack ? '0.32' : '0.78') + '" stroke-width="1"/>' +
      // Precision horizontal slider control representing finish/settings
      '<rect x="42" y="156" width="116" height="10" rx="5" fill="' + trackBg + '" opacity="' + (isBlack ? '0.88' : '0.52') + '"/>' +
      '<rect x="43" y="157" width="' + (knobX - 43) + '" height="8" rx="4" fill="' + accentTrack + '"/>' +
      '<circle cx="' + knobX + '" cy="161" r="10.5" fill="#000000" opacity="0.24"/>' +
      '<circle cx="' + knobX + '" cy="160" r="10" fill="url(#' + p + '-knob)" stroke="' + (isBlack ? '#9ca6b8' : '#6f7887') + '" stroke-width="0.9" stroke-opacity="0.5"/>' +
      '<circle cx="' + knobX + '" cy="157" r="3" fill="#ffffff" opacity="' + (isBlack ? '0.28' : '0.7') + '"/>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  function buildGraphicShuffle(p) {
    var defs =
      '<linearGradient id="' + p + '-bg" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#33dcff"/>' +
        '<stop offset="48%" stop-color="#0a99eb"/>' +
        '<stop offset="100%" stop-color="#0450b5"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-aqua" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.46"/>' +
        '<stop offset="100%" stop-color="#ffffff" stop-opacity="0.06"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-arrow" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ffffff"/>' +
        '<stop offset="100%" stop-color="#d9f0ff"/>' +
      '</linearGradient>';

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-bg)"/>' +
      // Classic iPod Aqua top-dome gloss reflection
      '<ellipse cx="100" cy="24" rx="118" ry="62" fill="url(#' + p + '-aqua)"/>' +
      // Soft shadows underneath crossed arrows
      '<path d="M36,132 L64,132 C84,132 94,74 118,74 L144,74" fill="none" stroke="#02367d" stroke-width="14" stroke-linecap="round" opacity="0.34" transform="translate(0, 4)"/>' +
      '<path d="M36,74 L64,74 C84,74 94,132 118,132 L144,132" fill="none" stroke="#02367d" stroke-width="14" stroke-linecap="round" opacity="0.34" transform="translate(0, 4)"/>' +
      // Bottom-left to top-right stroke
      '<path d="M36,132 L64,132 C84,132 94,74 118,74 L144,74" fill="none" stroke="url(#' + p + '-arrow)" stroke-width="13" stroke-linecap="round"/>' +
      '<polygon points="140,56 170,74 140,92" fill="url(#' + p + '-arrow)"/>' +
      // Subtle gap shadow at crossover so interlocking reads crisp
      '<path d="M36,74 L64,74 C84,74 94,132 118,132 L144,132" fill="none" stroke="#076cc4" stroke-width="20" stroke-linecap="round" stroke-dasharray="32 200" stroke-dashoffset="-52" opacity="0.48"/>' +
      // Top-left to bottom-right stroke
      '<path d="M36,74 L64,74 C84,74 94,132 118,132 L144,132" fill="none" stroke="url(#' + p + '-arrow)" stroke-width="13" stroke-linecap="round"/>' +
      '<polygon points="140,114 170,132 140,150" fill="url(#' + p + '-arrow)"/>' +
      '<rect x="0.5" y="0.5" width="199" height="199" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1"/>';

    return { defs: defs, body: body };
  }

  function buildGraphicMusic(p) {
    var sheen = renderGlossSheen(p, 0.14);
    var defs =
      '<radialGradient id="' + p + '-bg" cx="50%" cy="40%" r="72%">' +
        '<stop offset="0%" stop-color="#314170"/>' +
        '<stop offset="56%" stop-color="#19213d"/>' +
        '<stop offset="100%" stop-color="#0b0f1f"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + p + '-vinyl" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#2c313b"/>' +
        '<stop offset="48%" stop-color="#14171c"/>' +
        '<stop offset="100%" stop-color="#08090c"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + p + '-label" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#ff8566"/>' +
        '<stop offset="55%" stop-color="#e83f62"/>' +
        '<stop offset="100%" stop-color="#a81d52"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + p + '-note" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#ffffff"/>' +
        '<stop offset="100%" stop-color="#cfe4ff"/>' +
      '</linearGradient>' +
      sheen.defs;

    var grooves = [];
    var radii = [42, 49, 56, 63];
    for (var i = 0; i < radii.length; i += 1) {
      grooves.push('<circle cx="90" cy="106" r="' + radii[i] + '" fill="none" stroke="#ffffff" stroke-opacity="0.08" stroke-width="0.9"/>');
    }

    var body =
      '<rect x="0" y="0" width="200" height="200" fill="url(#' + p + '-bg)"/>' +
      // Glossy vinyl disc behind note emblem
      '<circle cx="90" cy="109" r="70" fill="#000000" opacity="0.34"/>' +
      '<circle cx="90" cy="106" r="70" fill="url(#' + p + '-vinyl)"/>' +
      // Specular vinyl reflection wedges
      '<path d="M90,106 L34,64 A70,70 0 0,1 66,40 Z" fill="#ffffff" opacity="0.1"/>' +
      '<path d="M90,106 L146,148 A70,70 0 0,1 114,172 Z" fill="#ffffff" opacity="0.09"/>' +
      grooves.join('') +
      '<circle cx="90" cy="106" r="26" fill="url(#' + p + '-label)"/>' +
      '<circle cx="90" cy="106" r="5" fill="#131724"/>' +
      // Crisp floating beamed music note icon
      '<g transform="translate(106, 46)">' +
        '<path d="M20,16 L20,76 C16,72 9,70 2,72 C-7,74 -12,81 -10,88 C-8,94 0,97 9,95 C19,93 26,86 26,77 L26,26 L62,16 L62,64 C58,60 51,58 44,60 C35,62 30,69 32,76 C34,82 42,85 51,83 C61,81 68,74 68,65 L68,2 Z" fill="#000000" opacity="0.32" transform="translate(2, 4)"/>' +
        '<path d="M20,16 L20,76 C16,72 9,70 2,72 C-7,74 -12,81 -10,88 C-8,94 0,97 9,95 C19,93 26,86 26,77 L26,26 L62,16 L62,64 C58,60 51,58 44,60 C35,62 30,69 32,76 C34,82 42,85 51,83 C61,81 68,74 68,65 L68,2 Z" fill="url(#' + p + '-note)"/>' +
      '</g>' +
      sheen.body;

    return { defs: defs, body: body };
  }

  /* =====================================================================
   * PUBLIC API
   * ===================================================================== */
  function getCoverBuilder(coverId) {
    return Object.prototype.hasOwnProperty.call(COVER_BUILDERS, coverId)
      ? COVER_BUILDERS[coverId]
      : COVER_BUILDERS['midnight-drive'];
  }

  function getCoverSvg(coverId, uidPrefix) {
    var p = makePrefix(uidPrefix);
    var built = getCoverBuilder(coverId)(p);
    return wrapSvg(p, built.defs, built.body);
  }

  function getPlaylistSvg(coverIds, uidPrefix) {
    var p = makePrefix(uidPrefix);
    var list = Array.isArray(coverIds) && coverIds.length > 0
      ? coverIds
      : ['midnight-drive', 'starlight-promenade', 'neon-arcade', 'rainy-bay'];

    var coords = [
      [0, 0],
      [100, 0],
      [0, 100],
      [100, 100]
    ];
    var defsParts = [];
    var bodyParts = [];

    for (var i = 0; i < 4; i += 1) {
      var id = list[i % list.length];
      var subPrefix = p + '-q' + i;
      var built = getCoverBuilder(id)(subPrefix);
      var qx = coords[i][0];
      var qy = coords[i][1];
      defsParts.push(
        '<clipPath id="' + p + '-qc' + i + '"><rect x="' + qx + '" y="' + qy + '" width="100" height="100"/></clipPath>' +
        built.defs
      );
      bodyParts.push(
        '<g clip-path="url(#' + p + '-qc' + i + ')">' +
          '<g transform="translate(' + qx + ',' + qy + ') scale(0.5)">' +
            built.body +
          '</g>' +
        '</g>'
      );
    }

    // Crisp subtle 1px dark+light divider seams across 2x2 grid
    bodyParts.push(
      '<line x1="100" y1="0" x2="100" y2="200" stroke="#000000" stroke-opacity="0.55" stroke-width="2"/>' +
      '<line x1="0" y1="100" x2="200" y2="100" stroke="#000000" stroke-opacity="0.55" stroke-width="2"/>' +
      '<line x1="100" y1="0" x2="100" y2="200" stroke="#ffffff" stroke-opacity="0.62" stroke-width="1"/>' +
      '<line x1="0" y1="100" x2="200" y2="100" stroke="#ffffff" stroke-opacity="0.62" stroke-width="1"/>'
    );

    return wrapSvg(p, defsParts.join(''), bodyParts.join(''));
  }

  function getGraphicSvg(kind, uidPrefix) {
    var p = makePrefix(uidPrefix);
    var built;
    if (kind === 'brick') {
      built = buildGraphicBrick(p);
    } else if (kind === 'settings-silver') {
      built = buildGraphicSettings(p, false);
    } else if (kind === 'settings-black') {
      built = buildGraphicSettings(p, true);
    } else if (kind === 'shuffle') {
      built = buildGraphicShuffle(p);
    } else {
      built = buildGraphicMusic(p);
    }
    return wrapSvg(p, built.defs, built.body);
  }

  global.IPodCovers = {
    getCoverSvg: getCoverSvg,
    getPlaylistSvg: getPlaylistSvg,
    getGraphicSvg: getGraphicSvg,
    coverIds: COVER_IDS
  };
})(window);
