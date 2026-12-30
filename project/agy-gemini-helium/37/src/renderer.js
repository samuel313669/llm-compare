/*
 * CyberPinball — High-Contrast Arcade Neon Canvas 2D Renderer.
 * Zero-dependency browser JS module exposing `window.CyberRenderer` (and `module.exports` when present).
 */
(function (root) {
  'use strict';

  var DEFAULT_W = 520;
  var DEFAULT_H = 880;
  var PLAY_CX_DEFAULT = 235;
  var ARCH_CX_DEFAULT = 260;
  var ARCH_CY_DEFAULT = 260;
  var ARCH_R_OUTER_DEFAULT = 242;
  var OUTER_LEFT_DEFAULT = 18;
  var OUTER_RIGHT_DEFAULT = 502;
  var BALL_SAVE_X = 235;
  var BALL_SAVE_Y = 650;
  var TWO_PI = Math.PI * 2;

  var PALETTE = {
    voidBg: '#030208',
    cyan: '#00f5ff',
    cyanHot: '#d8ffff',
    magenta: '#ff2bd6',
    magentaHot: '#ffd9f7',
    violet: '#8b5cf6',
    purple: '#a855f7',
    violetHot: '#ece0ff',
    gold: '#ffe600',
    amber: '#ff9900',
    goldHot: '#fff9cc',
    danger: '#ff2a6d',
    white: '#ffffff',
  };

  var rgbCache = Object.create(null);
  var glowSpriteCache = Object.create(null);

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') {
      return { r: 0, g: 245, b: 255 };
    }
    if (rgbCache[hex]) {
      return rgbCache[hex];
    }
    var clean = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (clean.length === 3) {
      clean =
        clean.charAt(0) + clean.charAt(0) +
        clean.charAt(1) + clean.charAt(1) +
        clean.charAt(2) + clean.charAt(2);
    }
    var num = parseInt(clean, 16);
    var rgb = isFinite(num) && clean.length === 6
      ? { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
      : { r: 0, g: 245, b: 255 };
    rgbCache[hex] = rgb;
    return rgb;
  }

  function rgba(hex, alpha) {
    var c = hexToRgb(hex);
    var a = clamp(alpha, 0, 1);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a.toFixed(3) + ')';
  }

  function mixHex(hexA, hexB, t) {
    var k = clamp(t, 0, 1);
    var a = hexToRgb(hexA);
    var b = hexToRgb(hexB);
    var r = Math.round(lerp(a.r, b.r, k));
    var g = Math.round(lerp(a.g, b.g, k));
    var bl = Math.round(lerp(a.b, b.b, k));
    return (
      '#' +
      (r < 16 ? '0' : '') + r.toString(16) +
      (g < 16 ? '0' : '') + g.toString(16) +
      (bl < 16 ? '0' : '') + bl.toString(16)
    );
  }

  function makeCanvas(w, h) {
    if (typeof document !== 'undefined' && document.createElement) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    return null;
  }

  function getGlowSprite(hex) {
    var key = hex || PALETTE.cyan;
    if (glowSpriteCache[key]) {
      return glowSpriteCache[key];
    }
    var size = 64;
    var c = makeCanvas(size, size);
    if (!c) {
      return null;
    }
    var g = c.getContext('2d');
    var half = size * 0.5;
    var grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, rgba(key, 1));
    grad.addColorStop(0.18, rgba(key, 0.72));
    grad.addColorStop(0.42, rgba(key, 0.24));
    grad.addColorStop(0.72, rgba(key, 0.06));
    grad.addColorStop(1, rgba(key, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    glowSpriteCache[key] = c;
    return c;
  }

  function drawGlow(ctx, x, y, radius, color, alpha) {
    if (alpha <= 0.005 || radius <= 0.5) {
      return;
    }
    var sprite = getGlowSprite(color);
    if (!sprite) {
      return;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function getCoreColor(hex) {
    if (!hex) return PALETTE.cyanHot;
    var low = hex.toLowerCase();
    if (low === '#ff2bd6' || low === '#ff2a6d') return PALETTE.magentaHot;
    if (low === '#a855f7' || low === '#8b5cf6' || low === '#7c3aed') return PALETTE.violetHot;
    if (low === '#ffe600' || low === '#ff9900') return PALETTE.goldHot;
    return PALETTE.cyanHot;
  }

  function neonStrokePath(ctx, drawPath, color, width, coreColor, glowScale, alphaScale) {
    var gs = glowScale == null ? 1 : glowScale;
    var as = alphaScale == null ? 1 : alphaScale;
    var core = coreColor || getCoreColor(color);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    drawPath(ctx);
    ctx.strokeStyle = rgba(color, 0.14 * as);
    ctx.lineWidth = width + 14 * gs;
    ctx.stroke();

    ctx.beginPath();
    drawPath(ctx);
    ctx.strokeStyle = rgba(color, 0.28 * as);
    ctx.lineWidth = width + 6 * gs;
    ctx.stroke();

    ctx.beginPath();
    drawPath(ctx);
    ctx.strokeStyle = rgba(color, 0.92 * as);
    ctx.lineWidth = width;
    ctx.stroke();

    ctx.beginPath();
    drawPath(ctx);
    ctx.strokeStyle = rgba(core, 0.92 * as);
    ctx.lineWidth = Math.max(1.15, width * 0.34);
    ctx.stroke();

    ctx.restore();
  }

  function getTableConst() {
    var ct = root && root.CyberTable && root.CyberTable.CONST;
    return {
      archCx: (ct && ct.ARCH_CX) || ARCH_CX_DEFAULT,
      archCy: (ct && ct.ARCH_CY) || ARCH_CY_DEFAULT,
      archR: (ct && ct.ARCH_R_OUTER) || ARCH_R_OUTER_DEFAULT,
      outerLeft: (ct && ct.OUTER_LEFT) || OUTER_LEFT_DEFAULT,
      outerRight: (ct && ct.OUTER_RIGHT) || OUTER_RIGHT_DEFAULT,
      shooterDividerX: (ct && ct.SHOOTER_DIVIDER_X) || 452,
      shooterX: (ct && ct.SHOOTER_X) || 477,
      drainY: (ct && ct.DRAIN_Y) || 858,
      plungerFloorY: (ct && ct.PLUNGER_FLOOR_Y) || 824,
      wallR: (ct && ct.WALL_R) || 4,
    };
  }

  function tracePlayfieldContour(ctx, pad) {
    var p = pad || 0;
    var c = getTableConst();
    var left = c.outerLeft - p;
    var right = c.outerRight + p;
    var archR = c.archR + p;
    var bottom = c.drainY + 8 + p;
    var rBot = Math.min(18 + p, 24);
    ctx.beginPath();
    ctx.moveTo(left + rBot, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - rBot);
    ctx.lineTo(left, c.archCy);
    ctx.arc(c.archCx, c.archCy, archR, Math.PI, TWO_PI, false);
    ctx.lineTo(right, bottom - rBot);
    ctx.quadraticCurveTo(right, bottom, right - rBot, bottom);
    ctx.closePath();
  }

  function drawChevron(ctx, x, y, w, h, dirY) {
    // dirY = -1 points upward, +1 points downward
    var dy = dirY * h;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y - dy * 0.5);
    ctx.lineTo(x, y + dy * 0.5);
    ctx.lineTo(x + w * 0.5, y - dy * 0.5);
  }

  function drawDiamond(ctx, x, y, rx, ry) {
    ctx.beginPath();
    ctx.moveTo(x, y - ry);
    ctx.lineTo(x + rx, y);
    ctx.lineTo(x, y + ry);
    ctx.lineTo(x - rx, y);
    ctx.closePath();
  }

  function drawShield(ctx, x, y, hw, topH, botH) {
    ctx.beginPath();
    ctx.moveTo(x, y - topH);
    ctx.lineTo(x + hw, y - topH * 0.42);
    ctx.lineTo(x + hw * 0.78, y + botH * 0.36);
    ctx.lineTo(x, y + botH);
    ctx.lineTo(x - hw * 0.78, y + botH * 0.36);
    ctx.lineTo(x - hw, y - topH * 0.42);
    ctx.closePath();
  }

  function drawRoundedPill(ctx, x, y, w, h, r) {
    var hw = w * 0.5;
    var hh = h * 0.5;
    var rad = Math.min(r, hw, hh);
    ctx.beginPath();
    ctx.moveTo(x - hw + rad, y - hh);
    ctx.lineTo(x + hw - rad, y - hh);
    ctx.quadraticCurveTo(x + hw, y - hh, x + hw, y - hh + rad);
    ctx.lineTo(x + hw, y + hh - rad);
    ctx.quadraticCurveTo(x + hw, y + hh, x + hw - rad, y + hh);
    ctx.lineTo(x - hw + rad, y + hh);
    ctx.quadraticCurveTo(x - hw, y + hh, x - hw, y + hh - rad);
    ctx.lineTo(x - hw, y - hh + rad);
    ctx.quadraticCurveTo(x - hw, y - hh, x - hw + rad, y - hh);
    ctx.closePath();
  }

  function traceTaperedCapsule(ctx, len, rRoot, rTip) {
    var sinA = clamp((rRoot - rTip) / Math.max(1, len), -0.95, 0.95);
    var alpha = Math.asin(sinA);
    ctx.beginPath();
    ctx.arc(0, 0, rRoot, Math.PI * 0.5 - alpha, Math.PI * 1.5 + alpha, false);
    ctx.arc(len, 0, rTip, -Math.PI * 0.5 + alpha, Math.PI * 0.5 - alpha, false);
    ctx.closePath();
  }

  function drawHexMesh(ctx, x0, y0, x1, y1, radius) {
    var dx = radius * 1.5;
    var dy = radius * Math.sqrt(3);
    ctx.beginPath();
    for (var col = 0, x = x0; x <= x1 + radius; col++, x += dx) {
      var offset = (col % 2) * (dy * 0.5);
      for (var y = y0 + offset; y <= y1 + radius; y += dy) {
        for (var i = 0; i < 6; i++) {
          var a = (Math.PI / 3) * i;
          var hx = x + Math.cos(a) * radius;
          var hy = y + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
      }
    }
    ctx.stroke();
  }

  function drawCircuitBranch(ctx, pts, color, nodeColor) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    var end = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(end[0], end[1], 2.5, 0, TWO_PI);
    ctx.fillStyle = nodeColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(end[0], end[1], 5, 0, TWO_PI);
    ctx.strokeStyle = rgba(nodeColor, 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function buildPolylineGroups(walls) {
    var groups = {
      archOuter: [],
      archInner: [],
      singles: [],
    };
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      if (!w || w.hidden) continue;
      if (w.id && w.id.indexOf('arch_outer_') === 0) {
        groups.archOuter.push(w);
      } else if (w.id && w.id.indexOf('arch_inner_') === 0) {
        groups.archInner.push(w);
      } else {
        groups.singles.push(w);
      }
    }
    return groups;
  }

  function traceWallPolyline(ctx, segs) {
    if (!segs.length) return;
    ctx.moveTo(segs[0].x1, segs[0].y1);
    for (var i = 0; i < segs.length; i++) {
      ctx.lineTo(segs[i].x2, segs[i].y2);
    }
  }

  function renderStaticPlayfield(ctx, table) {
    var W = table.width || DEFAULT_W;
    var H = table.height || DEFAULT_H;
    var cx = table.playCx || PLAY_CX_DEFAULT;
    var c = getTableConst();
    var mirror = function (x) { return cx * 2 - x; };

    ctx.clearRect(0, 0, W, H);

    // 1. Subtle outer dark cabinet housing silhouette + rim trim
    ctx.save();
    tracePlayfieldContour(ctx, 10);
    var bezelGrad = ctx.createLinearGradient(0, 0, 0, H);
    bezelGrad.addColorStop(0, '#0d0921');
    bezelGrad.addColorStop(0.5, '#070512');
    bezelGrad.addColorStop(1, '#11071f');
    ctx.fillStyle = bezelGrad;
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.violet, 0.35);
    ctx.lineWidth = 2;
    ctx.stroke();

    tracePlayfieldContour(ctx, 7);
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.2);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 2. Clip inside playfield contour
    ctx.save();
    tracePlayfieldContour(ctx, 0);
    ctx.clip();

    // Deep obsidian cyber-cabinet floor gradient
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#0b0724');
    bgGrad.addColorStop(0.28, '#050310');
    bgGrad.addColorStop(0.68, '#060417');
    bgGrad.addColorStop(1, '#100422');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Ambient radial lighting pools
    var pools = [
      { x: cx, y: 296, r: 215, color: PALETTE.violet, a: 0.20 },
      { x: cx, y: 138, r: 145, color: PALETTE.magenta, a: 0.12 },
      { x: cx, y: 492, r: 175, color: PALETTE.cyan, a: 0.14 },
      { x: cx, y: 690, r: 170, color: PALETTE.violet, a: 0.12 },
      { x: cx, y: 856, r: 155, color: PALETTE.danger, a: 0.22 },
      { x: c.shooterX, y: 510, r: 190, color: PALETTE.cyan, a: 0.08 },
    ];
    for (var pi = 0; pi < pools.length; pi++) {
      var p = pools[pi];
      var pg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      pg.addColorStop(0, rgba(p.color, p.a));
      pg.addColorStop(0.55, rgba(p.color, p.a * 0.32));
      pg.addColorStop(1, rgba(p.color, 0));
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, W, H);
    }

    // Hexagonal tech mesh
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.042);
    ctx.lineWidth = 0.85;
    drawHexMesh(ctx, 10, 12, c.shooterDividerX + 8, 860, 21);
    ctx.restore();

    // Subtle crisp wireframe grid
    ctx.save();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = rgba(PALETTE.violet, 0.09);
    ctx.beginPath();
    for (var gx = 27; gx < c.shooterDividerX; gx += 26) {
      ctx.moveTo(gx, 18);
      ctx.lineTo(gx, 860);
    }
    for (var gy = 40; gy < 860; gy += 26) {
      ctx.moveTo(18, gy);
      ctx.lineTo(c.shooterDividerX, gy);
    }
    ctx.stroke();

    // Perspective horizon fan rays originating below drain
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.055);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (var ri = -5; ri <= 5; ri++) {
      ctx.moveTo(cx + ri * 24, 862);
      ctx.lineTo(cx + ri * 78, 380);
    }
    ctx.stroke();
    ctx.restore();

    // Subtle shooter lane recessed trough housing
    ctx.save();
    var troughGrad = ctx.createLinearGradient(c.shooterDividerX, 0, c.outerRight, 0);
    troughGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
    troughGrad.addColorStop(0.5, 'rgba(12,24,44,0.28)');
    troughGrad.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = troughGrad;
    ctx.fillRect(c.shooterDividerX, 260, c.outerRight - c.shooterDividerX, c.plungerFloorY - 260);

    // Subtle vertical center rail track & guide chevrons inside shooter lane
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.14);
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    ctx.moveTo(c.shooterX, 278);
    ctx.lineTo(c.shooterX, 742);
    ctx.stroke();
    ctx.setLineDash([]);

    // Calibrated tick marks near plunger range
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.28);
    ctx.lineWidth = 1;
    for (var ty = 640; ty <= 816; ty += 11) {
      var major = ((ty - 640) % 33 === 0);
      var tickLen = major ? 5.5 : 3;
      ctx.beginPath();
      ctx.moveTo(c.shooterDividerX + 4, ty);
      ctx.lineTo(c.shooterDividerX + 4 + tickLen, ty);
      ctx.moveTo(c.outerRight - 4, ty);
      ctx.lineTo(c.outerRight - 4 - tickLen, ty);
      ctx.stroke();
    }

    // Shooter lane exit throat direction arc
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.amber, 0.16);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(c.archCx, c.archCy, 217, -Math.PI * 0.48, -Math.PI * 0.18, false);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Symmetrical cyber circuit traces pointing toward bumpers & targets
    ctx.save();
    var cTrace = rgba(PALETTE.cyan, 0.17);
    var vTrace = rgba(PALETTE.magenta, 0.15);
    drawCircuitBranch(ctx, [[160, 178], [134, 204], [110, 204], [90, 224], [90, 326]], cTrace, PALETTE.cyan);
    drawCircuitBranch(ctx, [[mirror(160), 178], [mirror(134), 204], [mirror(110), 204], [mirror(90), 224], [mirror(90), 326]], cTrace, PALETTE.cyan);
    drawCircuitBranch(ctx, [[146, 396], [108, 434], [86, 434], [74, 446]], vTrace, PALETTE.magenta);
    drawCircuitBranch(ctx, [[mirror(146), 396], [mirror(108), 434], [mirror(86), 434], [mirror(74), 446]], vTrace, PALETTE.magenta);
    drawCircuitBranch(ctx, [[184, 536], [140, 566], [140, 588]], cTrace, PALETTE.cyan);
    drawCircuitBranch(ctx, [[mirror(184), 536], [mirror(140), 566], [mirror(140), 588]], cTrace, PALETTE.cyan);
    drawCircuitBranch(ctx, [[122, 502], [122, 540], [104, 558]], rgba(PALETTE.violet, 0.22), PALETTE.violet);
    drawCircuitBranch(ctx, [[mirror(122), 502], [mirror(122), 540], [mirror(104), 558]], rgba(PALETTE.violet, 0.22), PALETTE.violet);
    drawCircuitBranch(ctx, [[196, 396], [196, 424], [214, 442]], cTrace, PALETTE.cyan);
    drawCircuitBranch(ctx, [[mirror(196), 396], [mirror(196), 424], [mirror(214), 442]], cTrace, PALETTE.cyan);
    ctx.restore();

    // Faint bumper diamond linking geometry on floor
    ctx.save();
    drawDiamond(ctx, cx, 297, 81, 66);
    ctx.fillStyle = rgba(PALETTE.violet, 0.055);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.16);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawDiamond(ctx, cx, 297, 62, 50);
    ctx.strokeStyle = rgba(PALETTE.magenta, 0.14);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Center cyber core emblem ring framing multiplierLights & lockLights
    ctx.save();
    var coreY = 486;
    var cg = ctx.createRadialGradient(cx, coreY, 12, cx, coreY, 82);
    cg.addColorStop(0, rgba(PALETTE.cyan, 0.08));
    cg.addColorStop(0.55, rgba(PALETTE.violet, 0.06));
    cg.addColorStop(1, rgba(PALETTE.cyan, 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, coreY, 82, 0, TWO_PI);
    ctx.fill();

    // Outer segmented radar arcs
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.2);
    ctx.lineWidth = 1.4;
    for (var ai = 0; ai < 4; ai++) {
      var a0 = ai * Math.PI * 0.5 + 0.18;
      var a1 = (ai + 1) * Math.PI * 0.5 - 0.18;
      ctx.beginPath();
      ctx.arc(cx, coreY, 68, a0, a1);
      ctx.stroke();
    }

    ctx.strokeStyle = rgba(PALETTE.violet, 0.24);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, coreY, 57, 0, TWO_PI);
    ctx.stroke();

    // Subtle diamond backing crest
    drawDiamond(ctx, cx, coreY, 52, 49);
    ctx.fillStyle = 'rgba(6, 4, 18, 0.52)';
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.magenta, 0.16);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Delicate crosshair ticks
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.18);
    ctx.beginPath();
    ctx.moveTo(cx - 80, coreY);
    ctx.lineTo(cx - 60, coreY);
    ctx.moveTo(cx + 60, coreY);
    ctx.lineTo(cx + 80, coreY);
    ctx.stroke();

    // Recessed deck label lines
    ctx.fillStyle = rgba(PALETTE.cyan, 0.24);
    ctx.font = '700 8px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MULTIPLIER', cx, 434);
    ctx.fillStyle = rgba(PALETTE.magenta, 0.26);
    ctx.fillText('MULTIBALL LOCK', cx, 536);
    ctx.restore();

    // Static etched guide chevrons around (235, 560..618) pointing upward
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ci = 0; ci < 3; ci++) {
      var chy = 566 + ci * 18;
      drawChevron(ctx, cx, chy, 36 - ci * 4, 11, -1);
      ctx.strokeStyle = rgba(PALETTE.cyan, 0.12 - ci * 0.02);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();

    // Static recessed rings for rollover lanes, multiplier lamps, lock lamps, and BALL SAVE shield
    ctx.save();
    if (table.rollovers) {
      for (var roi = 0; roi < table.rollovers.length; roi++) {
        var ro = table.rollovers[roi];
        drawRoundedPill(ctx, ro.x, ro.y, 26, 36, 13);
        ctx.fillStyle = 'rgba(4, 3, 12, 0.72)';
        ctx.fill();
        ctx.strokeStyle = rgba(ro.color || PALETTE.cyan, 0.24);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    if (table.multiplierLights) {
      for (var mli = 0; mli < table.multiplierLights.length; mli++) {
        var ml = table.multiplierLights[mli];
        ctx.beginPath();
        ctx.arc(ml.x, ml.y, ml.r + 3, 0, TWO_PI);
        ctx.fillStyle = 'rgba(4, 3, 12, 0.78)';
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.cyan, 0.18);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (table.lockLights) {
      // Static unlit linking track between lock diamonds
      ctx.beginPath();
      for (var li = 0; li < table.lockLights.length; li++) {
        var lk = table.lockLights[li];
        if (li === 0) ctx.moveTo(lk.x, lk.y);
        else ctx.lineTo(lk.x, lk.y);
      }
      ctx.strokeStyle = rgba(PALETTE.magenta, 0.15);
      ctx.lineWidth = 2;
      ctx.stroke();
      for (var lj = 0; lj < table.lockLights.length; lj++) {
        var lkj = table.lockLights[lj];
        drawDiamond(ctx, lkj.x, lkj.y, lkj.r + 3, lkj.r + 3);
        ctx.fillStyle = 'rgba(4, 3, 12, 0.8)';
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.magenta, 0.2);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    drawShield(ctx, BALL_SAVE_X, BALL_SAVE_Y, 27, 22, 22);
    ctx.fillStyle = 'rgba(5, 4, 15, 0.72)';
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.18);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Recessed dark metallic apron corners beneath drain funnel walls
    ctx.save();
    var drawApron = function (isLeft) {
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(c.outerLeft, 764);
        ctx.lineTo(116, 842);
        ctx.lineTo(116, 872);
        ctx.lineTo(c.outerLeft, 872);
      } else {
        ctx.moveTo(c.shooterDividerX, 764);
        ctx.lineTo(mirror(116), 842);
        ctx.lineTo(mirror(116), 872);
        ctx.lineTo(c.shooterDividerX, 872);
      }
      ctx.closePath();
      ctx.fillStyle = '#090616';
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = rgba(PALETTE.violet, 0.15);
      ctx.lineWidth = 6;
      for (var si = -40; si < 180; si += 18) {
        var sx = isLeft ? c.outerLeft + si : c.shooterDividerX - si;
        ctx.beginPath();
        ctx.moveTo(sx, 760);
        ctx.lineTo(sx + (isLeft ? -36 : 36), 876);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawApron(true);
    drawApron(false);

    // Subtle dark apron beneath plunger floor
    ctx.fillStyle = '#070412';
    ctx.fillRect(c.shooterDividerX, c.plungerFloorY, c.outerRight - c.shooterDividerX, 50);

    // Subtle crimson drain danger rim glow along bottom gap (x=118..352)
    var drainGrad = ctx.createLinearGradient(0, 836, 0, 868);
    drainGrad.addColorStop(0, rgba(PALETTE.danger, 0));
    drainGrad.addColorStop(0.65, rgba(PALETTE.danger, 0.18));
    drainGrad.addColorStop(1, rgba(PALETTE.danger, 0.42));
    ctx.fillStyle = drainGrad;
    ctx.fillRect(116, 836, mirror(116) - 116, 34);

    // Crisp dashed drain warning line
    ctx.strokeStyle = rgba(PALETTE.danger, 0.34);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(124, 855);
    ctx.lineTo(mirror(124), 855);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Subtle slingshot translucent base pads (active edge rendered dynamically)
    if (table.slingshots) {
      for (var sli = 0; sli < table.slingshots.length; sli++) {
        var sl = table.slingshots[sli];
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sl.ax, sl.ay);
        ctx.lineTo(sl.bx, sl.by);
        ctx.lineTo(sl.cx, sl.cy);
        ctx.closePath();
        var sGrad = ctx.createLinearGradient(sl.ax, sl.ay, sl.cx, sl.cy);
        sGrad.addColorStop(0, rgba(PALETTE.purple, 0.16));
        sGrad.addColorStop(1, rgba(PALETTE.magenta, 0.08));
        ctx.fillStyle = sGrad;
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. Static walls rendered with smooth multi-pass neon tube bloom
    var groups = buildPolylineGroups(table.walls || []);
    if (groups.archOuter.length) {
      neonStrokePath(
        ctx,
        function (k) { traceWallPolyline(k, groups.archOuter); },
        groups.archOuter[0].color || PALETTE.cyan,
        (groups.archOuter[0].r || 4) * 2,
        PALETTE.cyanHot,
        1.0,
        1.0
      );
    }
    if (groups.archInner.length) {
      neonStrokePath(
        ctx,
        function (k) { traceWallPolyline(k, groups.archInner); },
        groups.archInner[0].color || PALETTE.purple,
        (groups.archInner[0].r || 4) * 2,
        PALETTE.violetHot,
        0.95,
        0.95
      );
    }

    for (var wi = 0; wi < groups.singles.length; wi++) {
      var w = groups.singles[wi];
      var wallColor = w.color || PALETTE.cyan;
      var lineW = (w.r || 4) * 2;
      var glowScale = w.kind === 'guide' ? 1.15 : w.kind === 'funnel' ? 0.9 : 0.95;
      if (w.kind === 'funnel') {
        wallColor = '#9333ea';
      }
      if (w.kind === 'guide') {
        // Vertical rollover divider capsules get crisp dark core rim then blazing neon
        neonStrokePath(
          ctx,
          function (k) {
            k.moveTo(w.x1, w.y1);
            k.lineTo(w.x2, w.y2);
          },
          wallColor,
          lineW,
          PALETTE.magentaHot,
          glowScale,
          1.0
        );
      } else {
        neonStrokePath(
          ctx,
          function (k) {
            k.moveTo(w.x1, w.y1);
            k.lineTo(w.x2, w.y2);
          },
          wallColor,
          lineW,
          getCoreColor(wallColor),
          glowScale,
          w.kind === 'slingshot_body' ? 0.92 : 1.0
        );
      }
    }

    // 4. Machined glowing post caps aligned with table wall vertices
    if (table.decorPosts) {
      for (var dpi = 0; dpi < table.decorPosts.length; dpi++) {
        var dp = table.decorPosts[dpi];
        var dCol = dp.color || PALETTE.cyan;
        ctx.save();
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, dp.r + 1.5, 0, TWO_PI);
        ctx.fillStyle = '#09061a';
        ctx.fill();
        ctx.strokeStyle = rgba(dCol, 0.85);
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(dp.x, dp.y, Math.max(1.8, dp.r * 0.42), 0, TWO_PI);
        ctx.fillStyle = getCoreColor(dCol);
        ctx.fill();
        ctx.restore();
      }
    }

    // 5. Ultra-subtle tempered glass reflection diagonal sweep
    var sheen = ctx.createLinearGradient(0, 0, W, H * 0.72);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.32, 'rgba(180,240,255,0.025)');
    sheen.addColorStop(0.38, 'rgba(255,255,255,0.042)');
    sheen.addColorStop(0.45, 'rgba(180,240,255,0.015)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();
  }

  function drawDynamicFloorDecals(ctx, table, state, t) {
    var cx = table.playCx || PLAY_CX_DEFAULT;
    var multiball = Boolean(state.multiballActive);
    var combo = state.combo || 0;
    var waitingLaunch = Boolean(state.waitingLaunch);
    var ballSaveTimer = state.ballSaveTimer || 0;
    var currentMult = state.multiplier != null ? state.multiplier : 1;
    var lockCount = state.lockCount != null ? state.lockCount : 0;

    // 1. Subtle combo aura radiating from center cyber core
    if (combo >= 3 || multiball) {
      var auraColor = multiball
        ? mixHex(PALETTE.cyan, PALETTE.magenta, 0.5 + 0.5 * Math.sin(t * 7))
        : combo >= 10 ? PALETTE.gold : combo >= 6 ? PALETTE.magenta : PALETTE.cyan;
      var auraAlpha = multiball
        ? 0.24 + 0.1 * Math.sin(t * 8)
        : clamp(0.08 + (combo - 2) * 0.025, 0.08, 0.26);
      drawGlow(ctx, cx, 486, multiball ? 130 : 95, auraColor, auraAlpha);
    }

    // 2. Animated floor chase chevrons (center playfield leading up to bumpers)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var chaseSpeed = multiball ? 8.5 : 3.2;
    var chaseCol = multiball
      ? (Math.sin(t * 10) > 0 ? PALETTE.magenta : PALETTE.gold)
      : PALETTE.cyan;
    for (var i = 0; i < 3; i++) {
      var phase = ((t * chaseSpeed + i * 0.85) % 3) / 3;
      var alpha = 0.08 + Math.pow(Math.max(0, Math.sin(phase * Math.PI)), 2) * (multiball ? 0.52 : 0.34);
      var cy = 602 - i * 18;
      drawChevron(ctx, cx, cy, 28 + i * 4, 10, -1);
      ctx.strokeStyle = rgba(chaseCol, alpha);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Rollover entry cue chevrons below lanes (brighter when lane is unlit)
    if (table.rollovers) {
      for (var ri = 0; ri < table.rollovers.length; ri++) {
        var ro = table.rollovers[ri];
        var pulse = 0.5 + 0.5 * Math.sin(t * 4.5 - ri * 1.1);
        var roAlpha = ro.lit ? 0.16 : (0.14 + pulse * 0.32);
        drawChevron(ctx, ro.x, 182, 16, 7, -1);
        ctx.strokeStyle = rgba(ro.color || PALETTE.cyan, roAlpha);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Drop target bank target-arrows pointing outward toward standing targets
    var leftStanding = false;
    var rightStanding = false;
    if (table.dropTargets) {
      for (var dti = 0; dti < table.dropTargets.length; dti++) {
        var dt = table.dropTargets[dti];
        if (!dt.down) {
          if (dt.bank === 'left') leftStanding = true;
          else rightStanding = true;
        }
      }
    }
    var bankPulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    if (leftStanding) {
      ctx.save();
      ctx.translate(82, 424);
      ctx.rotate(-Math.PI * 0.54);
      drawChevron(ctx, 0, 0, 16, 8, -1);
      ctx.strokeStyle = rgba(PALETTE.cyan, 0.18 + bankPulse * 0.32);
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }
    if (rightStanding) {
      ctx.save();
      ctx.translate(cx * 2 - 82, 424);
      ctx.rotate(Math.PI * 0.54);
      drawChevron(ctx, 0, 0, 16, 8, -1);
      ctx.strokeStyle = rgba(PALETTE.magenta, 0.18 + bankPulse * 0.32);
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // Shooter launch arrow chase chevrons when ball waits for launch
    if (waitingLaunch) {
      var c = getTableConst();
      for (var si = 0; si < 5; si++) {
        var sPhase = ((t * 4.8 - si * 0.45) % 2.2 + 2.2) % 2.2;
        var sGlow = Math.max(0, 1 - sPhase / 0.85);
        var sy = 640 - si * 48;
        drawChevron(ctx, c.shooterX, sy, 20, 10, -1);
        ctx.strokeStyle = rgba(sGlow > 0.65 ? PALETTE.gold : PALETTE.cyan, 0.16 + sGlow * 0.78);
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      drawGlow(ctx, c.shooterX, 720, 32, PALETTE.cyan, 0.18 + 0.12 * Math.sin(t * 6));
    }
    ctx.restore();

    // 3. Multiplier Deck Lights (1X / 2X / 3X)
    if (table.multiplierLights) {
      for (var mi = 0; mi < table.multiplierLights.length; mi++) {
        var m = table.multiplierLights[mi];
        var val = m.value || (mi + 1);
        var isCurrent = state.multiplier != null ? val === currentMult : Boolean(m.lit);
        var isLit = state.multiplier != null ? val <= currentMult : Boolean(m.lit);
        var mColor = val === 3 ? PALETTE.gold : val === 2 ? PALETTE.magenta : PALETTE.cyan;

        ctx.save();
        if (isCurrent) {
          var mPulse = 0.85 + 0.15 * Math.sin(t * (val === 3 ? 9 : 5));
          drawGlow(ctx, m.x, m.y, m.r * 2.5, mColor, 0.55 * mPulse);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, TWO_PI);
          ctx.fillStyle = rgba(mColor, 0.34 + 0.12 * mPulse);
          ctx.fill();
          ctx.strokeStyle = rgba(mColor, 1);
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r + 3.5 + 1.5 * Math.sin(t * 7), 0, TWO_PI);
          ctx.strokeStyle = rgba(getCoreColor(mColor), 0.55 * mPulse);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (isLit) {
          drawGlow(ctx, m.x, m.y, m.r * 1.6, mColor, 0.24);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, TWO_PI);
          ctx.fillStyle = rgba(mColor, 0.16);
          ctx.fill();
          ctx.strokeStyle = rgba(mColor, 0.65);
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, TWO_PI);
          ctx.strokeStyle = rgba(mColor, 0.22);
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

        ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (isCurrent) {
          ctx.lineJoin = 'round';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(4, 2, 12, 0.72)';
          ctx.strokeText(m.label || (val + 'X'), m.x, m.y + 0.5);
        }
        ctx.fillStyle = isCurrent
          ? PALETTE.white
          : isLit
            ? rgba(getCoreColor(mColor), 0.85)
            : rgba(mColor, 0.36);
        ctx.fillText(m.label || (val + 'X'), m.x, m.y + 0.5);
        ctx.restore();
      }
    }

    // 4. Multiball Lock Pips (3 diamond-orbs)
    if (table.lockLights) {
      var rainbow = [PALETTE.cyan, PALETTE.magenta, PALETTE.gold, PALETTE.violet];
      var litFlags = [];
      for (var li = 0; li < table.lockLights.length; li++) {
        var isLkLit = multiball || (state.lockCount != null ? li < lockCount : Boolean(table.lockLights[li].lit));
        litFlags.push(isLkLit);
      }

      // Glowing energy conduits between lit lock pips
      ctx.save();
      for (var cj = 0; cj < table.lockLights.length - 1; cj++) {
        if (litFlags[cj] && litFlags[cj + 1]) {
          var aNode = table.lockLights[cj];
          var bNode = table.lockLights[cj + 1];
          var conduitCol = multiball ? rainbow[(Math.floor(t * 10) + cj) % rainbow.length] : PALETTE.magenta;
          ctx.beginPath();
          ctx.moveTo(aNode.x, aNode.y);
          ctx.lineTo(bNode.x, bNode.y);
          ctx.strokeStyle = rgba(conduitCol, 0.78);
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.strokeStyle = rgba(PALETTE.white, 0.7);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      ctx.restore();

      for (var lkIdx = 0; lkIdx < table.lockLights.length; lkIdx++) {
        var lk = table.lockLights[lkIdx];
        var lit = litFlags[lkIdx];
        ctx.save();
        if (lit) {
          var lColor;
          var lPulse = 1;
          if (multiball) {
            var rPos = (t * 6.5 + lkIdx * 0.9) % rainbow.length;
            var r0 = Math.floor(rPos);
            lColor = mixHex(rainbow[r0], rainbow[(r0 + 1) % rainbow.length], rPos - r0);
            lPulse = 0.8 + 0.25 * Math.sin(t * 14 + lkIdx * 1.7);
          } else if (lockCount >= 2) {
            lColor = mixHex(PALETTE.cyan, PALETTE.magenta, 0.5 + 0.5 * Math.sin(t * 11 + lkIdx));
            lPulse = 0.72 + 0.35 * Math.sin(t * 12);
          } else {
            lColor = lkIdx === 1 ? PALETTE.magenta : PALETTE.cyan;
            lPulse = 0.88 + 0.12 * Math.sin(t * 4.5 + lkIdx);
          }

          drawGlow(ctx, lk.x, lk.y, lk.r * 2.8, lColor, 0.6 * lPulse);
          drawDiamond(ctx, lk.x, lk.y, lk.r + 1.2, lk.r + 1.2);
          ctx.fillStyle = rgba(lColor, 0.88);
          ctx.fill();
          ctx.strokeStyle = PALETTE.white;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          drawDiamond(ctx, lk.x, lk.y, lk.r * 0.45, lk.r * 0.45);
          ctx.fillStyle = PALETTE.white;
          ctx.fill();
        } else {
          drawDiamond(ctx, lk.x, lk.y, lk.r, lk.r);
          ctx.fillStyle = 'rgba(10, 8, 26, 0.72)';
          ctx.fill();
          ctx.strokeStyle = rgba(PALETTE.magenta, 0.28);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 5. BALL SAVE Shield badge at (235, 650) above flipper gap
    ctx.save();
    if (ballSaveTimer > 0) {
      var urgent = ballSaveTimer < 2.0;
      var blinkFreq = urgent ? 16 : 4.2;
      var blinkWave = 0.5 + 0.5 * Math.sin(t * blinkFreq);
      var shieldAlpha = urgent ? (blinkWave > 0.32 ? 1 : 0.22) : (0.72 + 0.28 * blinkWave);
      var shieldColor = urgent
        ? mixHex(PALETTE.cyan, PALETTE.gold, 0.5 + 0.5 * Math.sin(t * 14))
        : PALETTE.cyan;

      drawGlow(ctx, BALL_SAVE_X, BALL_SAVE_Y, 44, shieldColor, 0.48 * shieldAlpha);

      drawShield(ctx, BALL_SAVE_X, BALL_SAVE_Y, 26, 21, 21);
      ctx.fillStyle = rgba(shieldColor, 0.24 * shieldAlpha);
      ctx.fill();
      ctx.strokeStyle = rgba(shieldColor, 0.95 * shieldAlpha);
      ctx.lineWidth = 2.4;
      ctx.stroke();

      drawShield(ctx, BALL_SAVE_X, BALL_SAVE_Y, 21, 16.5, 16.5);
      ctx.strokeStyle = rgba(PALETTE.white, 0.72 * shieldAlpha);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(PALETTE.white, 0.96 * shieldAlpha);
      ctx.fillText('BALL', BALL_SAVE_X, BALL_SAVE_Y - 5);
      ctx.fillText('SAVE', BALL_SAVE_X, BALL_SAVE_Y + 5);

      // Compact remaining timer arc bar right below shield tip
      var frac = clamp(ballSaveTimer / 6, 0, 1);
      var barW = 36;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(BALL_SAVE_X - barW * 0.5, BALL_SAVE_Y + 26, barW, 3);
      ctx.fillStyle = rgba(shieldColor, 0.9 * shieldAlpha);
      ctx.fillRect(BALL_SAVE_X - barW * 0.5, BALL_SAVE_Y + 26, barW * frac, 3);
    } else {
      ctx.font = '700 8px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(PALETTE.cyan, 0.16);
      ctx.fillText('BALL', BALL_SAVE_X, BALL_SAVE_Y - 4.5);
      ctx.fillText('SAVE', BALL_SAVE_X, BALL_SAVE_Y + 4.5);
    }
    ctx.restore();
  }

  function drawRollovers(ctx, rollovers, t) {
    if (!rollovers) return;
    for (var i = 0; i < rollovers.length; i++) {
      var r = rollovers[i];
      var col = r.color || PALETTE.cyan;
      var flash = clamp(r.flash || 0, 0, 1);
      var lit = Boolean(r.lit);

      ctx.save();
      if (lit || flash > 0.02) {
        var strength = lit ? (0.85 + 0.15 * Math.sin(t * 5.2 + i)) : flash;
        // Vertical neon column halo inside lane
        drawGlow(ctx, r.x, r.y, 28 + flash * 14, col, 0.45 * strength + flash * 0.35);

        ctx.save();
        var colGrad = ctx.createLinearGradient(r.x, r.y - 28, r.x, r.y + 28);
        colGrad.addColorStop(0, rgba(col, 0));
        colGrad.addColorStop(0.5, rgba(col, 0.24 * strength + flash * 0.2));
        colGrad.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = colGrad;
        ctx.fillRect(r.x - 13, r.y - 28, 26, 56);
        ctx.restore();

        drawRoundedPill(ctx, r.x, r.y, 22, 32, 11);
        ctx.fillStyle = rgba(col, 0.34 + flash * 0.45);
        ctx.fill();
        ctx.strokeStyle = flash > 0.35 ? PALETTE.white : col;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(4, 2, 12, 0.72)';
        ctx.strokeText(r.label || '', r.x, r.y + 0.5);
        ctx.fillStyle = PALETTE.white;
        ctx.fillText(r.label || '', r.x, r.y + 0.5);
      } else {
        drawRoundedPill(ctx, r.x, r.y, 22, 32, 11);
        ctx.strokeStyle = rgba(col, 0.35);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = rgba(col, 0.45);
        ctx.fillText(r.label || '', r.x, r.y + 0.5);
      }
      ctx.restore();
    }
  }

  function drawDropTargets(ctx, table, t) {
    var targets = table.dropTargets;
    if (!targets) return;
    var timers = table.bankResetTimers || {};

    for (var i = 0; i < targets.length; i++) {
      var tg = targets[i];
      var col = tg.color || PALETTE.cyan;
      var flash = clamp(tg.flash || 0, 0, 1);
      var r = tg.r || 5;
      var nx = tg.nx || 0;
      var ny = tg.ny || 0;

      // Always draw dark recessed target slot so player knows where knocked targets return
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tg.x1, tg.y1);
      ctx.lineTo(tg.x2, tg.y2);
      ctx.strokeStyle = 'rgba(4, 3, 12, 0.9)';
      ctx.lineWidth = r * 2 + 2;
      ctx.stroke();

      var resetting = tg.down && (timers[tg.bank] || 0) > 0;
      var slotAlpha = resetting ? (0.35 + 0.35 * Math.sin(t * 22)) : 0.24;
      ctx.strokeStyle = rgba(col, slotAlpha);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Upright standing blade (or retracting animation while dropAnim > 0)
      var vis = tg.down ? clamp(tg.dropAnim || 0, 0, 1) : 1;
      if (vis > 0.04) {
        var offset = (1 - vis) * -4.5;
        var sx1 = tg.x1 + nx * offset;
        var sy1 = tg.y1 + ny * offset;
        var sx2 = tg.x2 + nx * offset;
        var sy2 = tg.y2 + ny * offset;
        var mx = (sx1 + sx2) * 0.5;
        var my = (sy1 + sy2) * 0.5;

        drawGlow(ctx, mx, my, 18 + flash * 14, flash > 0.3 ? PALETTE.white : col, 0.28 * vis + flash * 0.45);

        neonStrokePath(
          ctx,
          function (k) {
            k.moveTo(sx1, sy1);
            k.lineTo(sx2, sy2);
          },
          flash > 0.45 ? mixHex(col, PALETTE.white, flash * 0.7) : col,
          r * 2 * (0.55 + 0.45 * vis),
          PALETTE.white,
          0.75 + flash * 0.5,
          vis
        );

        // Directional front highlight strip facing the center playfield
        if (vis > 0.4) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx1 + nx * (r * 0.62), sy1 + ny * (r * 0.62));
          ctx.lineTo(sx2 + nx * (r * 0.62), sy2 + ny * (r * 0.62));
          ctx.strokeStyle = rgba(PALETTE.white, 0.85 * vis);
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawSlingshots(ctx, slingshots, t) {
    if (!slingshots) return;
    for (var i = 0; i < slingshots.length; i++) {
      var s = slingshots[i];
      var col = s.color || PALETTE.magenta;
      var flash = clamp(s.flash || 0, 0, 1);

      // Triangle body energy wash
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
      ctx.lineTo(s.cx, s.cy);
      ctx.closePath();

      var washGrad = ctx.createLinearGradient(s.ax, s.ay, s.cx, s.cy);
      washGrad.addColorStop(0, rgba(col, 0.08 + flash * 0.42));
      washGrad.addColorStop(1, rgba(PALETTE.purple, 0.05 + flash * 0.28));
      ctx.fillStyle = washGrad;
      ctx.fill();

      // Subtle inner neon triangle echo
      var icx = (s.ax + s.bx + s.cx) / 3;
      var icy = (s.ay + s.by + s.cy) / 3;
      ctx.beginPath();
      ctx.moveTo(lerp(icx, s.ax, 0.56), lerp(icy, s.ay, 0.56));
      ctx.lineTo(lerp(icx, s.bx, 0.56), lerp(icy, s.by, 0.56));
      ctx.lineTo(lerp(icx, s.cx, 0.56), lerp(icy, s.cy, 0.56));
      ctx.closePath();
      ctx.strokeStyle = rgba(col, 0.24 + flash * 0.6);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Active elastic rubber edge A -> C with juicy snap bow on flash
      var mx = (s.x1 + s.x2) * 0.5;
      var my = (s.y1 + s.y2) * 0.5;
      var vibrate = flash > 0.02 ? Math.sin(t * 95 + i * 2) * flash * 4.5 : 0;
      var cpx = mx + (s.nx || 0) * vibrate;
      var cpy = my + (s.ny || 0) * vibrate;

      if (flash > 0.04) {
        drawGlow(ctx, mx, my, 42, col, flash * 0.65);
      }

      var edgeColor = flash > 0.2 ? mixHex(col, PALETTE.white, flash * 0.65) : col;
      neonStrokePath(
        ctx,
        function (k) {
          k.moveTo(s.x1, s.y1);
          k.quadraticCurveTo(cpx, cpy, s.x2, s.y2);
        },
        edgeColor,
        (s.r || 4) * 2 + flash * 1.8,
        PALETTE.white,
        1.0 + flash * 0.65,
        1.0
      );

      // Machined pin caps on corners of active face
      var corners = [[s.x1, s.y1], [s.x2, s.y2]];
      for (var ci = 0; ci < corners.length; ci++) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(corners[ci][0], corners[ci][1], 5.5, 0, TWO_PI);
        ctx.fillStyle = '#0c0820';
        ctx.fill();
        ctx.strokeStyle = flash > 0.3 ? PALETTE.white : col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(corners[ci][0], corners[ci][1], 2, 0, TWO_PI);
        ctx.fillStyle = PALETTE.white;
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawBumpers(ctx, bumpers, t) {
    if (!bumpers) return;
    for (var i = 0; i < bumpers.length; i++) {
      var b = bumpers[i];
      var col = b.color || PALETTE.cyan;
      var flash = clamp(b.flash || 0, 0, 1);
      var scale = typeof b.scale === 'number' && isFinite(b.scale) ? b.scale : 1;
      var r = b.r || 23;

      // Hit shockwave halo & ambient pool
      drawGlow(ctx, b.x, b.y, r * (1.85 + flash * 0.85), col, 0.24 + flash * 0.58);
      if (flash > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * (1.05 + (1 - flash) * 0.72), 0, TWO_PI);
        ctx.strokeStyle = rgba(flash > 0.5 ? PALETTE.white : col, flash * 0.65);
        ctx.lineWidth = 3 * flash;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(scale, scale);

      // Subtle grounded drop shadow
      ctx.beginPath();
      ctx.arc(0, 3, r + 1, 0, TWO_PI);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.fill();

      // Outer glowing rubber skirt
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      var skirtGrad = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
      skirtGrad.addColorStop(0, '#09061a');
      skirtGrad.addColorStop(0.75, rgba(col, 0.35 + flash * 0.55));
      skirtGrad.addColorStop(1, rgba(flash > 0.4 ? PALETTE.white : col, 0.96));
      ctx.fillStyle = skirtGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.strokeStyle = flash > 0.45 ? PALETTE.white : col;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Counter-rotating segmented energy ring
      ctx.save();
      ctx.rotate(t * (i % 2 === 0 ? 1.2 : -1.2) + i * 0.9);
      ctx.strokeStyle = rgba(getCoreColor(col), 0.72 + flash * 0.28);
      ctx.lineWidth = 2.2;
      for (var seg = 0; seg < 6; seg++) {
        var sa0 = seg * (TWO_PI / 6) + 0.14;
        var sa1 = (seg + 1) * (TWO_PI / 6) - 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.77, sa0, sa1);
        ctx.stroke();
      }
      ctx.restore();

      // Brushed dark inner dome cap
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, TWO_PI);
      var capGrad = ctx.createRadialGradient(-r * 0.18, -r * 0.2, 1, 0, 0, r * 0.64);
      capGrad.addColorStop(0, flash > 0.2 ? mixHex(col, PALETTE.white, 0.65) : '#251e45');
      capGrad.addColorStop(0.65, '#0f0b24');
      capGrad.addColorStop(1, '#060412');
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Geometric center emblem (rotating diamond/star)
      ctx.save();
      ctx.rotate(-t * (i % 2 === 0 ? 0.8 : -0.8));
      drawDiamond(ctx, 0, 0, r * 0.34, r * 0.34);
      ctx.fillStyle = flash > 0.25 ? PALETTE.white : rgba(col, 0.88);
      ctx.fill();
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Center hot pinpoint core
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, TWO_PI);
      ctx.fillStyle = PALETTE.white;
      ctx.fill();

      // Crisp white-hot hit flash overlay
      if (flash > 0.04) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TWO_PI);
        ctx.fillStyle = rgba(PALETTE.white, flash * 0.48);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawOneWayGate(ctx, gate, t) {
    if (!gate) return;
    var open = clamp(gate.open || 0, 0, 1);
    var dx = gate.x2 - gate.x1;
    var dy = gate.y2 - gate.y1;
    var len = Math.hypot(dx, dy) || 50;
    var baseAngle = Math.atan2(dy, dx);
    // Swing counter-clockwise into the main playfield along allowN when opened.
    var flapAngle = baseAngle - open * 1.22;
    var fx = gate.x1 + Math.cos(flapAngle) * len;
    var fy = gate.y1 + Math.sin(flapAngle) * len;

    // Subtle directional chevron signifier when gate is mostly closed
    if (open < 0.35) {
      var mx = (gate.x1 + gate.x2) * 0.5 + (gate.allowNx || -0.47) * 14;
      var my = (gate.y1 + gate.y2) * 0.5 + (gate.allowNy || -0.88) * 14;
      var nAngle = Math.atan2(gate.allowNy || -0.88, gate.allowNx || -0.47);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(nAngle + Math.PI * 0.5);
      drawChevron(ctx, 0, 0, 14, 7, -1);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.25 + 0.22 * Math.sin(t * 4.5));
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    var gateColor = open > 0.2 ? PALETTE.cyan : PALETTE.amber;
    neonStrokePath(
      ctx,
      function (k) {
        k.moveTo(gate.x1, gate.y1);
        k.lineTo(fx, fy);
      },
      gateColor,
      3.4,
      PALETTE.goldHot,
      0.55 + open * 0.4,
      0.92
    );

    // Hinge socket & outer latch post
    ctx.save();
    ctx.beginPath();
    ctx.arc(gate.x1, gate.y1, 4.2, 0, TWO_PI);
    ctx.fillStyle = '#1b1430';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(gate.x2, gate.y2, 3.2, 0, TWO_PI);
    ctx.fillStyle = rgba(PALETTE.cyan, 0.45);
    ctx.fill();
    ctx.restore();
  }

  function getPlungerColor(charge, t) {
    if (charge < 0.45) {
      return mixHex(PALETTE.cyan, PALETTE.purple, charge / 0.45);
    }
    if (charge < 0.85) {
      return mixHex(PALETTE.purple, PALETTE.magenta, (charge - 0.45) / 0.4);
    }
    var flash = 0.5 + 0.5 * Math.sin(t * 28);
    return mixHex(PALETTE.magenta, PALETTE.gold, 0.55 + 0.45 * flash);
  }

  function drawPlunger(ctx, plunger, t) {
    if (!plunger) return;
    var c = getTableConst();
    var px = plunger.x || c.shooterX;
    var curY = plunger.currentY != null ? plunger.currentY : (plunger.restY || 758);
    var floorY = (plunger.floorY || c.plungerFloorY) - 4;
    var charge = clamp(plunger.charge || 0, 0, 1);
    var pCol = getPlungerColor(charge, t);

    // 1. Side LED power gauge tick bars tucked cleanly in the 10px side clearance
    var segments = 12;
    var meterBottom = 814;
    var meterTop = 646;
    var step = (meterBottom - meterTop) / segments;
    for (var s = 0; s < segments; s++) {
      var frac = (s + 1) / segments;
      var sy = meterBottom - s * step - 8;
      var lit = charge >= frac - 0.04;
      var segCol = frac <= 0.42
        ? PALETTE.cyan
        : frac <= 0.72
          ? PALETTE.purple
          : frac < 0.94
            ? PALETTE.magenta
            : (Math.sin(t * 26) > 0 ? PALETTE.white : PALETTE.gold);

      ctx.save();
      ctx.fillStyle = lit ? rgba(segCol, 0.95) : rgba(PALETTE.cyan, 0.11);
      ctx.fillRect(c.shooterDividerX + 5.5, sy, 3.8, 6.5);
      ctx.fillRect(c.outerRight - 9.3, sy, 3.8, 6.5);
      ctx.restore();
    }

    if (charge > 0.08) {
      drawGlow(ctx, px, curY + 8, 22 + charge * 20, pCol, 0.25 + charge * 0.42);
    }

    // 2. Central steel plunger rod
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - 2.5, curY + 6, 5, Math.max(0, floorY - curY + 12));
    ctx.fillStyle = rgba(PALETTE.white, 0.3);
    ctx.fillRect(px - 1, curY + 6, 1.5, Math.max(0, floorY - curY + 12));
    ctx.restore();

    // 3. Authentic zigzag metallic glowing coil spring
    var springTop = curY + 10;
    var springBot = floorY - 2;
    var span = Math.max(6, springBot - springTop);
    var coils = 11;
    var halfW = 10.5 + charge * 2.2;

    var traceCoil = function (k) {
      k.moveTo(px, springTop);
      for (var ci = 0; ci < coils; ci++) {
        var yMid = springTop + ((ci + 0.5) / coils) * span;
        var yNext = springTop + ((ci + 1) / coils) * span;
        var dir = ci % 2 === 0 ? -1 : 1;
        k.lineTo(px + dir * halfW, yMid);
        if (ci === coils - 1) {
          k.lineTo(px, springBot);
        } else {
          k.lineTo(px - dir * halfW * 0.18, yNext);
        }
      }
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    traceCoil(ctx);
    ctx.strokeStyle = rgba(pCol, 0.25 + charge * 0.35);
    ctx.lineWidth = 6.5;
    ctx.stroke();

    ctx.beginPath();
    traceCoil(ctx);
    ctx.strokeStyle = charge > 0.92 && Math.sin(t * 28) > 0 ? PALETTE.white : pCol;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.beginPath();
    traceCoil(ctx);
    ctx.strokeStyle = rgba(PALETTE.white, 0.65);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 4. Bottom anchor collar
    ctx.save();
    ctx.fillStyle = '#1b1636';
    ctx.strokeStyle = rgba(PALETTE.violet, 0.8);
    ctx.lineWidth = 1.4;
    ctx.fillRect(px - 15, floorY - 3, 30, 6);
    ctx.strokeRect(px - 15, floorY - 3, 30, 6);
    ctx.restore();

    // 5. Beveled striker cap — top surface sits EXACTLY at plunger.currentY
    ctx.save();
    var capW = 28;
    var capH = 10;
    var capX = px - capW * 0.5;
    var capY = curY;

    var bodyGrad = ctx.createLinearGradient(capX, capY, capX + capW, capY);
    bodyGrad.addColorStop(0, '#1e293b');
    bodyGrad.addColorStop(0.5, '#64748b');
    bodyGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(capX + 1, capY + 3, capW - 2, capH - 3);
    ctx.strokeStyle = rgba(pCol, 0.9);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(capX + 1, capY + 3, capW - 2, capH - 3);

    // Rubber neon striker top pad flush with curY
    ctx.fillStyle = charge > 0.92 && Math.sin(t * 28) > 0 ? PALETTE.white : pCol;
    ctx.fillRect(capX, capY, capW, 3.6);
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(capX + 4, capY + 0.5, capW - 8, 1.4);

    // Pull handle nub below floor line
    ctx.fillStyle = pCol;
    ctx.fillRect(px - 8, floorY + 8, 16, 4);
    ctx.restore();
  }

  function drawFlippers(ctx, flippers) {
    if (!flippers) return;
    for (var i = 0; i < flippers.length; i++) {
      var fl = flippers[i];
      var isLeft = fl.side === 'left' || fl.id === 'left';
      var baseColor = isLeft ? PALETTE.cyan : PALETTE.magenta;
      var hotColor = isLeft ? PALETTE.cyanHot : PALETTE.magentaHot;
      var len = fl.len || 74;
      var rRoot = fl.rRoot || 10;
      var rTip = fl.rTip || 6.5;

      var activeDist = Math.abs((fl.angle || 0) - (fl.activeAngle || 0));
      var swingPower = clamp(Math.abs(fl.omega || 0) / 18, 0, 1);
      var flash = clamp(fl.flash || 0, 0, 1);
      var energized = Math.max(activeDist < 0.25 ? 0.65 : 0, swingPower, flash);

      ctx.save();
      ctx.translate(fl.px, fl.py);
      ctx.rotate(fl.angle || 0);

      // Motion sweep glow when flipping fast
      if (swingPower > 0.25 || flash > 0.2) {
        drawGlow(ctx, len * 0.55, 0, 32, baseColor, 0.22 * Math.max(swingPower, flash));
      }

      // Soft drop shadow for physical height
      ctx.save();
      ctx.translate(0, 4);
      traceTaperedCapsule(ctx, len, rRoot, rTip);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fill();
      ctx.restore();

      // Outer neon rubber glow halo
      traceTaperedCapsule(ctx, len, rRoot, rTip);
      ctx.strokeStyle = rgba(baseColor, 0.2 + energized * 0.28);
      ctx.lineWidth = 7 + energized * 3;
      ctx.stroke();

      // Brushed dark metallic flipper body
      traceTaperedCapsule(ctx, len, rRoot, rTip);
      var metalGrad = ctx.createLinearGradient(0, -rRoot, 0, rRoot);
      metalGrad.addColorStop(0, energized > 0.4 ? '#2c2552' : '#1b1636');
      metalGrad.addColorStop(0.5, '#0b081a');
      metalGrad.addColorStop(1, '#1a1434');
      ctx.fillStyle = metalGrad;
      ctx.fill();

      // Razor-crisp neon rubber rim matching EXACT collider boundary
      traceTaperedCapsule(ctx, len, rRoot, rTip);
      ctx.strokeStyle = energized > 0.55 ? mixHex(baseColor, PALETTE.white, 0.55) : baseColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Inner crisp hot highlight rim
      traceTaperedCapsule(ctx, len, rRoot - 1.5, Math.max(3, rTip - 1.5));
      ctx.strokeStyle = rgba(hotColor, 0.55 + energized * 0.4);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Inner structural spine glow bar
      ctx.beginPath();
      ctx.moveTo(rRoot * 0.85, 0);
      ctx.lineTo(len - rTip * 0.5, 0);
      ctx.strokeStyle = rgba(baseColor, 0.55 + energized * 0.45);
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rRoot * 0.95, 0);
      ctx.lineTo(len - rTip * 0.65, 0);
      ctx.strokeStyle = rgba(PALETTE.white, 0.65 + energized * 0.35);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Crisp pivot bolt ring
      ctx.beginPath();
      ctx.arc(0, 0, rRoot * 0.56, 0, TWO_PI);
      ctx.fillStyle = '#09061a';
      ctx.fill();
      ctx.strokeStyle = energized > 0.5 ? PALETTE.white : baseColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, TWO_PI);
      ctx.fillStyle = PALETTE.white;
      ctx.fill();

      // Tiny tip rivet dot
      ctx.beginPath();
      ctx.arc(len, 0, 2, 0, TWO_PI);
      ctx.fillStyle = rgba(PALETTE.white, 0.85);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawBallTrails(ctx, balls, t) {
    if (!balls) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (var bi = 0; bi < balls.length; bi++) {
      var b = balls[bi];
      if (!b || b.active === false) continue;
      var trail = b.trail;
      if (!trail || trail.length < 2) continue;

      var r = b.r || 11;
      var isMulti = Boolean(b.isMultiball);
      var n = trail.length;

      for (var i = 1; i < n; i++) {
        var p0 = trail[i - 1];
        var p1 = trail[i];
        var k = i / (n - 1); // 0 -> tail, 1 -> right behind ball
        var col = isMulti
          ? (k > 0.68 ? PALETTE.gold : k > 0.35 ? PALETTE.magenta : PALETTE.cyan)
          : (k > 0.72 ? PALETTE.cyanHot : PALETTE.cyan);

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = rgba(col, k * k * (isMulti ? 0.42 : 0.30));
        ctx.lineWidth = Math.max(1.2, r * 1.45 * k);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = rgba(PALETTE.white, k * k * 0.28);
        ctx.lineWidth = Math.max(0.8, r * 0.5 * k);
        ctx.stroke();
      }

      // Connect newest trail point cleanly to current ball center
      var last = trail[n - 1];
      if (last && Math.hypot(b.x - last.x, b.y - last.y) < 60) {
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = rgba(isMulti ? PALETTE.gold : PALETTE.cyan, 0.32 + 0.08 * Math.sin(t * 20));
        ctx.lineWidth = r * 1.25;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawBalls(ctx, balls, t) {
    if (!balls) return;
    for (var bi = 0; bi < balls.length; bi++) {
      var b = balls[bi];
      if (!b || b.active === false) continue;
      var x = b.x;
      var y = b.y;
      var r = b.r || 11;
      var isMulti = Boolean(b.isMultiball);
      var glow = clamp(b.glow || 0, 0, 1);

      // Ambient energy glow behind ball
      if (isMulti) {
        var mPulse = 0.5 + 0.5 * Math.sin(t * 14 + bi * 2);
        var auraCol = mixHex(PALETTE.magenta, PALETTE.gold, mPulse);
        drawGlow(ctx, x, y, r * 3.1, auraCol, 0.52 + glow * 0.25);

        // Pulsing radiant outer energy ring
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(x, y, r + 3.2 + mPulse * 2.5, 0, TWO_PI);
        ctx.strokeStyle = rgba(auraCol, 0.85);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      } else {
        drawGlow(ctx, x, y, r * 2.35, PALETTE.cyan, 0.24 + glow * 0.35);
      }

      // Grounded drop shadow for crisp floating depth
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + 2, y + 4.5, r * 0.96, 0, TWO_PI);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fill();

      // Mirror-chrome steel pinball reflecting neon cyan (top-left) & magenta (bottom-right)
      var chrome = ctx.createRadialGradient(x - r * 0.34, y - r * 0.36, r * 0.08, x, y, r);
      if (isMulti) {
        chrome.addColorStop(0, '#ffffff');
        chrome.addColorStop(0.28, '#fff3cc');
        chrome.addColorStop(0.55, '#e879f9');
        chrome.addColorStop(0.82, '#3b0764');
        chrome.addColorStop(1, '#1e0a3c');
      } else {
        chrome.addColorStop(0, '#ffffff');
        chrome.addColorStop(0.24, '#e2faff');
        chrome.addColorStop(0.48, '#94a3b8');
        chrome.addColorStop(0.76, '#334155');
        chrome.addColorStop(1, '#0f172a');
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fillStyle = chrome;
      ctx.fill();

      // Subtle opposite-side magenta/cyan cabinet rim reflection
      var refl = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      refl.addColorStop(0, rgba(isMulti ? PALETTE.gold : PALETTE.cyan, 0.45));
      refl.addColorStop(0.5, 'rgba(255,255,255,0)');
      refl.addColorStop(1, rgba(isMulti ? PALETTE.cyan : PALETTE.magenta, 0.5));
      ctx.beginPath();
      ctx.arc(x, y, r - 0.8, 0, TWO_PI);
      ctx.fillStyle = refl;
      ctx.fill();

      // Crisp dark rim for strong figure-ground separation over bright neon floors
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.strokeStyle = isMulti ? PALETTE.gold : 'rgba(8, 12, 24, 0.85)';
      ctx.lineWidth = isMulti ? 1.5 : 1.3;
      ctx.stroke();

      // Sharp pinpoint specular highlight
      ctx.beginPath();
      ctx.ellipse(x - r * 0.34, y - r * 0.36, r * 0.28, r * 0.19, -0.65, 0, TWO_PI);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fill();

      // Secondary tiny bottom-right bounce specular
      ctx.beginPath();
      ctx.arc(x + r * 0.42, y + r * 0.4, r * 0.1, 0, TWO_PI);
      ctx.fillStyle = rgba(isMulti ? PALETTE.cyan : PALETTE.magentaHot, 0.85);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawParticles(ctx, particles) {
    if (!particles || !particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!p) continue;
      var maxLife = p.maxLife > 0 ? p.maxLife : 1;
      var lifeRatio = clamp((p.life || 0) / maxLife, 0, 1);
      if (lifeRatio <= 0.005) continue;

      var col = p.color || PALETTE.cyan;
      var size = p.size || 3;
      var kind = p.kind || p.type || 'spark';

      if (kind === 'ring') {
        var progress = 1 - lifeRatio;
        var ringR = typeof p.maxSize === 'number' && isFinite(p.maxSize)
          ? lerp(size, p.maxSize, progress)
          : size * (0.4 + progress * 2.2);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, ringR), 0, TWO_PI);
        ctx.strokeStyle = rgba(col, lifeRatio * 0.88);
        ctx.lineWidth = Math.max(0.8, 3.8 * lifeRatio);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, ringR), 0, TWO_PI);
        ctx.strokeStyle = rgba(PALETTE.white, lifeRatio * 0.45);
        ctx.lineWidth = Math.max(0.5, 1.3 * lifeRatio);
        ctx.stroke();
      } else if (kind === 'streak') {
        var vx = p.vx || 0;
        var vy = p.vy || 0;
        var spd = Math.hypot(vx, vy);
        var tailLen = clamp(spd * 0.032, size * 1.6, 26) * lifeRatio;
        var nx = spd > 1 ? vx / spd : 0;
        var ny = spd > 1 ? vy / spd : -1;

        ctx.beginPath();
        ctx.moveTo(p.x - nx * tailLen, p.y - ny * tailLen);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = rgba(col, lifeRatio * 0.9);
        ctx.lineWidth = Math.max(1, size * 0.85 * lifeRatio);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.x - nx * tailLen * 0.45, p.y - ny * tailLen * 0.45);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = rgba(PALETTE.white, lifeRatio * 0.85);
        ctx.lineWidth = Math.max(0.6, size * 0.35 * lifeRatio);
        ctx.stroke();
      } else {
        var sprite = getGlowSprite(col);
        var rad = size * (1.8 + (1 - lifeRatio) * 0.8);
        if (sprite) {
          ctx.globalAlpha = lifeRatio * 0.9;
          ctx.drawImage(sprite, p.x - rad, p.y - rad, rad * 2, rad * 2);
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, size * 0.52 * lifeRatio), 0, TWO_PI);
        ctx.fillStyle = rgba(PALETTE.white, lifeRatio * 0.95);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    if (!popups || !popups.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < popups.length; i++) {
      var pop = popups[i];
      if (!pop || !pop.text) continue;
      var maxLife = pop.maxLife > 0 ? pop.maxLife : 1;
      var ratio = clamp((pop.life || 0) / maxLife, 0, 1);
      if (ratio <= 0.01) continue;

      var age = 1 - ratio;
      var popPunch = age < 0.14 ? lerp(0.55, 1.24, age / 0.14) : lerp(1.24, 1.0, clamp((age - 0.14) / 0.25, 0, 1));
      var sc = (pop.scale || 1) * popPunch;
      var alpha = ratio < 0.28 ? ratio / 0.28 : 1;
      var col = pop.color || PALETTE.cyan;

      ctx.save();
      ctx.translate(pop.x, pop.y);
      ctx.scale(sc, sc);
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = '900 17px "Segoe UI", system-ui, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(4, 2, 12, 0.92)';
      ctx.strokeText(pop.text, 0, 0);

      // Subtle colored neon halo stroke right behind crisp fill
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(col, 0.72);
      ctx.strokeText(pop.text, 0, 0);

      ctx.fillStyle = mixHex(col, PALETTE.white, 0.55);
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCabinetPolish(ctx, table, state, t) {
    var W = table.width || DEFAULT_W;
    var H = table.height || DEFAULT_H;
    var cx = table.playCx || PLAY_CX_DEFAULT;

    // 1. Multiball pulsing neon rim border
    if (state.multiballActive) {
      var mPulse = 0.5 + 0.5 * Math.sin(t * 9);
      var rimCol = mixHex(PALETTE.cyan, PALETTE.magenta, mPulse);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      tracePlayfieldContour(ctx, 2);
      ctx.strokeStyle = rgba(rimCol, 0.28 + 0.24 * mPulse);
      ctx.lineWidth = 6 + 4 * mPulse;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Clipped interior vignette + screen flash + TILT warning wash
    ctx.save();
    tracePlayfieldContour(ctx, 0);
    ctx.clip();

    // Gentle edge vignette for arcade CRT/glass depth
    var vig = ctx.createRadialGradient(cx, H * 0.48, H * 0.28, cx, H * 0.5, H * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,1,8,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Neon screen burst flash
    var flashAlpha = clamp(state.flashAlpha || 0, 0, 1);
    if (flashAlpha > 0.008) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(state.flashColor || PALETTE.cyan, flashAlpha * 0.34);
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Subtle amber-red warning edge wash on tiltWarning / tiltLock
    if (state.tiltLock) {
      var tp = 0.5 + 0.5 * Math.sin(t * 14);
      ctx.fillStyle = rgba(PALETTE.danger, 0.14 + 0.08 * tp);
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(10, 0, 8, 0.85)';
      ctx.strokeText('TILT', cx, 420);
      ctx.fillStyle = rgba(PALETTE.danger, 0.72 + 0.28 * tp);
      ctx.fillText('TILT', cx, 420);
      ctx.restore();
    } else if ((state.tiltWarning || 0) > 0) {
      var rawTw = state.tiltWarning;
      var tw = rawTw > 1 ? clamp(rawTw / 3, 0, 1) : clamp(rawTw, 0, 1);
      var edgeGrad = ctx.createRadialGradient(cx, H * 0.5, H * 0.22, cx, H * 0.5, H * 0.56);
      edgeGrad.addColorStop(0, 'rgba(255,100,0,0)');
      edgeGrad.addColorStop(1, rgba(PALETTE.amber, tw * 0.28));
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  function createRenderer(canvas, initialTable) {
    if (!canvas) {
      throw new Error('CyberRenderer.createRenderer requires a valid <canvas> element.');
    }
    var ctx = canvas.getContext('2d');
    var table = initialTable || (root.CyberTable && root.CyberTable.createTable ? root.CyberTable.createTable() : { width: DEFAULT_W, height: DEFAULT_H });
    var staticCanvas = null;
    var staticDpr = 0;
    var staticTableRef = null;

    var renderer = {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      dpr: 1,
      cssW: table.width || DEFAULT_W,
      cssH: table.height || DEFAULT_H,
      tableW: table.width || DEFAULT_W,
      tableH: table.height || DEFAULT_H,
    };

    function getDpr() {
      var raw = (root && typeof root.devicePixelRatio === 'number') ? root.devicePixelRatio : 1;
      return clamp(raw || 1, 1, 2);
    }

    function ensureStaticCache(tbl, dpr) {
      var tw = tbl.width || DEFAULT_W;
      var th = tbl.height || DEFAULT_H;
      var targetW = Math.round(tw * dpr);
      var targetH = Math.round(th * dpr);

      if (
        staticCanvas &&
        staticTableRef === tbl &&
        staticDpr === dpr &&
        staticCanvas.width === targetW &&
        staticCanvas.height === targetH
      ) {
        return;
      }

      if (!staticCanvas) {
        staticCanvas = makeCanvas(targetW, targetH);
      } else {
        staticCanvas.width = targetW;
        staticCanvas.height = targetH;
      }
      if (!staticCanvas) {
        return;
      }

      var sCtx = staticCanvas.getContext('2d');
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStaticPlayfield(sCtx, tbl);
      staticDpr = dpr;
      staticTableRef = tbl;
    }

    function updateTransform(cssW, cssH) {
      var w = Math.max(1, cssW);
      var h = Math.max(1, cssH);
      var dpr = getDpr();
      var tw = table.width || DEFAULT_W;
      var th = table.height || DEFAULT_H;
      var pad = Math.min(8, w * 0.02, h * 0.015);
      var availW = Math.max(1, w - pad * 2);
      var availH = Math.max(1, h - pad * 2);
      var scale = Math.min(availW / tw, availH / th);

      renderer.dpr = dpr;
      renderer.cssW = w;
      renderer.cssH = h;
      renderer.tableW = tw;
      renderer.tableH = th;
      renderer.scale = scale;
      renderer.offsetX = (w - tw * scale) * 0.5;
      renderer.offsetY = (h - th * scale) * 0.5;

      var pxW = Math.round(w * dpr);
      var pxH = Math.round(h * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
    }

    function resize(cssW, cssH) {
      var w = typeof cssW === 'number' && isFinite(cssW) && cssW > 0
        ? cssW
        : (canvas.clientWidth || renderer.cssW || table.width || DEFAULT_W);
      var h = typeof cssH === 'number' && isFinite(cssH) && cssH > 0
        ? cssH
        : (canvas.clientHeight || renderer.cssH || table.height || DEFAULT_H);
      updateTransform(w, h);
      ensureStaticCache(table, renderer.dpr);
      return renderer;
    }

    function render(state) {
      var st = state || {};
      var tbl = st.table || table;
      if (tbl !== table) {
        table = tbl;
      }

      var curDpr = getDpr();
      if (curDpr !== renderer.dpr) {
        updateTransform(renderer.cssW, renderer.cssH);
      }
      ensureStaticCache(table, renderer.dpr);

      var t = typeof st.time === 'number' && isFinite(st.time) ? st.time : 0;
      var shakeX = clamp(st.shakeX || 0, -14, 14);
      var shakeY = clamp(st.shakeY || 0, -14, 14);

      ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);

      // Outer deep void background + subtle ambient cabinet glow
      ctx.fillStyle = PALETTE.voidBg;
      ctx.fillRect(0, 0, renderer.cssW, renderer.cssH);

      var ambGrad = ctx.createRadialGradient(
        renderer.cssW * 0.5,
        renderer.cssH * 0.48,
        Math.min(renderer.cssW, renderer.cssH) * 0.1,
        renderer.cssW * 0.5,
        renderer.cssH * 0.5,
        Math.max(renderer.cssW, renderer.cssH) * 0.72
      );
      ambGrad.addColorStop(0, rgba(st.multiballActive ? PALETTE.magenta : PALETTE.violet, 0.14));
      ambGrad.addColorStop(0.55, rgba(PALETTE.cyan, 0.05));
      ambGrad.addColorStop(1, 'rgba(3,2,8,0)');
      ctx.fillStyle = ambGrad;
      ctx.fillRect(0, 0, renderer.cssW, renderer.cssH);

      // Transform into logical table coordinates with camera micro-shake
      ctx.save();
      ctx.translate(renderer.offsetX + shakeX * renderer.scale, renderer.offsetY + shakeY * renderer.scale);
      ctx.scale(renderer.scale, renderer.scale);

      // 1. Pre-rendered static playfield cache
      if (staticCanvas) {
        ctx.drawImage(staticCanvas, 0, 0, table.width || DEFAULT_W, table.height || DEFAULT_H);
      } else {
        renderStaticPlayfield(ctx, table);
      }

      // 2. Dynamic playfield floor decals (multiplier, lock pips, ball save, chevrons)
      drawDynamicFloorDecals(ctx, table, st, t);

      // 3. Rollover lanes (C-Y-B)
      drawRollovers(ctx, table.rollovers, t);

      // 4. Drop targets (2 banks of 3)
      drawDropTargets(ctx, table, t);

      // 5. Slingshots (active faces + glow wash)
      drawSlingshots(ctx, table.slingshots, t);

      // 6. Pop bumpers (4 diamond cluster)
      drawBumpers(ctx, table.bumpers, t);

      // 7. One-way gate
      drawOneWayGate(ctx, table.oneWayGate, t);

      // 8. Coiled spring plunger + side power bars
      drawPlunger(ctx, table.plunger, t);

      // 9. Tapered rotating flippers
      drawFlippers(ctx, table.flippers);

      // 10. Luminous comet trails & mirror-chrome pinballs
      drawBallTrails(ctx, st.balls, t);
      drawBalls(ctx, st.balls, t);

      // 11. Additive sparks, streaks & shockwave rings
      drawParticles(ctx, st.particles);

      // 12. Crisp outlined floating score popups
      drawPopups(ctx, st.popups);

      // 13. Cabinet polish (multiball rim, vignette, burst flash, tilt overlay)
      drawCabinetPolish(ctx, table, st, t);

      ctx.restore();
    }

    // Initial sizing & cache bake
    resize(canvas.clientWidth || table.width || DEFAULT_W, canvas.clientHeight || table.height || DEFAULT_H);

    renderer.resize = resize;
    renderer.render = render;
    return renderer;
  }

  var CyberRenderer = {
    createRenderer: createRenderer,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CyberRenderer;
  }
  if (root) {
    root.CyberRenderer = CyberRenderer;
  }
})(typeof window !== 'undefined' ? window : globalThis);
