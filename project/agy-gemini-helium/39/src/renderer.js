(function (global) {
  'use strict';

  var C = global.PoolConstants;

  // Deterministic PRNG for repeatable wood grain & baize felt micro-texture
  function createRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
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

  // Build repeatable fine baize woven cloth tile
  function createFeltPatternCanvas() {
    var size = 128;
    var tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    var ctx = tile.getContext('2d');
    if (!ctx) return tile;

    var img = ctx.createImageData(size, size);
    var d = img.data;
    var rng = createRng(948271);

    for (var y = 0; y < size; y++) {
      var rowWeave = (y & 1) === 0 ? 3 : -3;
      for (var x = 0; x < size; x++) {
        var idx = (y * size + x) * 4;
        var colWeave = (x & 3) === 0 ? 2 : -1;
        var grain = (rng() - 0.5) * 18;
        var fine = (rng() - 0.5) * 10;
        var delta = rowWeave + colWeave + grain + fine;
        // Neutral light/dark texture overlaid softly onto emerald baize
        var val = clamp(Math.round(128 + delta * 1.4), 0, 255);
        d[idx] = val;
        d[idx + 1] = clamp(val + 10, 0, 255);
        d[idx + 2] = val;
        d[idx + 3] = 28;
      }
    }
    ctx.putImageData(img, 0, 0);

    // A few delicate diagonal directional wool nap fibers
    ctx.strokeStyle = 'rgba(220, 255, 232, 0.032)';
    ctx.lineWidth = 0.8;
    for (var i = 0; i < 48; i++) {
      var fx = rng() * size;
      var fy = rng() * size;
      var fl = 4 + rng() * 10;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + fl, fy + (rng() - 0.5) * 2.2);
      ctx.stroke();
    }
    return tile;
  }

  // Paint rich directional mahogany/walnut wood grain along a clipped rail trapezoid
  function paintWoodGrain(ctx, x, y, w, h, horizontal, seed) {
    var rng = createRng(seed);
    var grad = horizontal
      ? ctx.createLinearGradient(0, y, 0, y + h)
      : ctx.createLinearGradient(x, 0, x + w, 0);

    grad.addColorStop(0.0, '#2a160c');
    grad.addColorStop(0.18, '#4e2715');
    grad.addColorStop(0.45, '#64331b');
    grad.addColorStop(0.75, '#482212');
    grad.addColorStop(1.0, '#26120a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Layered organic grain fibers
    var count = horizontal ? 44 : 38;
    for (var i = 0; i < count; i++) {
      var t = i / count;
      var isHighlight = rng() > 0.58;
      var alpha = isHighlight ? (0.06 + rng() * 0.11) : (0.08 + rng() * 0.16);
      ctx.strokeStyle = isHighlight
        ? 'rgba(182, 114, 62, ' + alpha.toFixed(3) + ')'
        : 'rgba(18, 8, 4, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.6 + rng() * 1.9;
      ctx.beginPath();

      var amp = 1.2 + rng() * 3.4;
      var freq = 0.004 + rng() * 0.009;
      var phase = rng() * Math.PI * 2;
      var span = horizontal ? w : h;
      var base = horizontal ? (y + t * h) : (x + t * w);
      var steps = 16;

      for (var s = 0; s <= steps; s++) {
        var frac = s / steps;
        var pos = (horizontal ? x : y) + frac * span;
        var wave = Math.sin(pos * freq + phase) * amp + Math.sin(pos * freq * 2.3 + phase * 1.7) * (amp * 0.35);
        if (horizontal) {
          if (s === 0) ctx.moveTo(pos, base + wave);
          else ctx.lineTo(pos, base + wave);
        } else {
          if (s === 0) ctx.moveTo(base + wave, pos);
          else ctx.lineTo(base + wave, pos);
        }
      }
      ctx.stroke();
    }

    // Subtle longitudinal satin pores
    for (var p = 0; p < 24; p++) {
      ctx.fillStyle = 'rgba(12, 5, 2, ' + (0.08 + rng() * 0.12).toFixed(3) + ')';
      if (horizontal) {
        ctx.fillRect(x + rng() * w, y + rng() * h, 14 + rng() * 36, 0.9);
      } else {
        ctx.fillRect(x + rng() * w, y + rng() * h, 0.9, 14 + rng() * 36);
      }
    }
  }

  function createBrassGradient(ctx, x1, y1, x2, y2) {
    var g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0.0, '#624519');
    g.addColorStop(0.22, '#b99044');
    g.addColorStop(0.42, '#ebd088');
    g.addColorStop(0.55, '#c79e4e');
    g.addColorStop(0.80, '#8d6628');
    g.addColorStop(1.0, '#4f3611');
    return g;
  }

  function drawBrassRivet(ctx, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 0.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(26, 16, 4, 0.65)';
    ctx.fill();

    var rg = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    rg.addColorStop(0, '#f5e1a4');
    rg.addColorStop(0.55, '#b68c3e');
    rg.addColorStop(1, '#5d4016');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = rg;
    ctx.fill();

    // Fine recessed screw slot
    ctx.strokeStyle = 'rgba(42, 26, 6, 0.65)';
    ctx.lineWidth = Math.max(0.7, r * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y - r * 0.3);
    ctx.lineTo(x + r * 0.55, y + r * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  function drawDiamondSight(ctx, cx, cy, horizontal) {
    var halfLen = 6.2;
    var halfWid = 3.2;
    ctx.save();
    ctx.translate(cx, cy);
    if (!horizontal) ctx.rotate(Math.PI * 0.5);

    // Subtle dark recessed wood inlay socket
    ctx.beginPath();
    ctx.moveTo(0, -halfWid - 0.9);
    ctx.lineTo(halfLen + 0.9, 0);
    ctx.lineTo(0, halfWid + 0.9);
    ctx.lineTo(-halfLen - 0.9, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(14, 6, 2, 0.72)';
    ctx.fill();

    // Mother-of-pearl / inlaid ivory diamond
    var g = ctx.createLinearGradient(-halfLen, -halfWid, halfLen, halfWid);
    g.addColorStop(0.0, '#fbf6e8');
    g.addColorStop(0.35, '#e8dcc0');
    g.addColorStop(0.65, '#f9f2df');
    g.addColorStop(1.0, '#cbb992');

    ctx.beginPath();
    ctx.moveTo(0, -halfWid);
    ctx.lineTo(halfLen, 0);
    ctx.lineTo(0, halfWid);
    ctx.lineTo(-halfLen, 0);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Top-left pearlescent glint
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.65, 0);
    ctx.lineTo(0, -halfWid * 0.72);
    ctx.lineTo(halfLen * 0.3, -halfWid * 0.15);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 250, 0.55)';
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 86, 48, 0.45)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();
  }

  // Exact polygon path for each of the 6 cushion rubbers matching C.CORNER_GAP, C.SIDE_GAP, C.JAW_RADIUS
  function drawCushionBody(ctx, points, noseStart, noseEnd, highlightColor, shadowColor, gradDir) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.closePath();

    var g = ctx.createLinearGradient(gradDir[0], gradDir[1], gradDir[2], gradDir[3]);
    g.addColorStop(0.0, '#04271a');
    g.addColorStop(0.35, '#07402b');
    g.addColorStop(0.76, '#0d5e3e');
    g.addColorStop(1.0, '#147a51');
    ctx.fillStyle = g;
    ctx.fill();

    // Subtle wool edge shadow on jaw bevel faces
    ctx.strokeStyle = shadowColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Crisp luminous baize highlight along the exact rubber rebound nose
    ctx.beginPath();
    ctx.moveTo(noseStart[0], noseStart[1]);
    ctx.lineTo(noseEnd[0], noseEnd[1]);
    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawCornerBrassPlate(ctx, W, H, R, cornerId) {
    // Draw in top-left local frame, mirror via scale for other 3 corners
    var sx = 1, sy = 1, tx = 0, ty = 0;
    if (cornerId === 'tr') { sx = -1; tx = W; }
    else if (cornerId === 'bl') { sy = -1; ty = H; }
    else if (cornerId === 'br') { sx = -1; sy = -1; tx = W; ty = H; }

    var outer = R + 2; // slight proud wrapping over mahogany frame edge
    var armLen = 68;
    var railEdge = -20; // inner edge of mahogany top rail cap

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);

    // Build contoured brass corner casting path wrapping cleanly BEHIND the corner pocket well
    var wellR = 29;
    var innerStartAng = Math.PI * 0.56; // bottom-left inner side of well (-19, +14)
    var innerEndAng = Math.PI * 1.94;   // top-right inner side of well (+14, -19)

    function traceCasting() {
      ctx.beginPath();
      // Start at top rail right end
      ctx.moveTo(armLen, -outer);
      // Outer top edge toward corner
      ctx.lineTo(-outer + 34, -outer);
      // Rounded outer corner wrap
      ctx.quadraticCurveTo(-outer, -outer, -outer, -outer + 34);
      // Outer left edge down arm
      ctx.lineTo(-outer, armLen);
      // Decorative flared tip inward to rail inner trim
      ctx.quadraticCurveTo(railEdge - 4, armLen - 3, railEdge + 1, armLen - 16);
      // Along inner wood lip up toward pocket rim
      ctx.lineTo(railEdge + 1, 16);
      // Sweep around the OUTER BACK of pocket well (through left/top-left/top, never across mouth!)
      ctx.arc(-14, -14, wellR, innerStartAng, innerEndAng, false);
      // Along top inner wood lip right toward arm end
      ctx.lineTo(armLen - 16, railEdge + 1);
      ctx.quadraticCurveTo(armLen - 3, railEdge - 4, armLen, -outer);
      ctx.closePath();
    }

    // Cast shadow on mahogany wood underneath casting
    ctx.save();
    ctx.translate(1.5, 2.0);
    traceCasting();
    ctx.fillStyle = 'rgba(10, 4, 2, 0.58)';
    ctx.fill();
    ctx.restore();

    // Brushed antique brass fill
    traceCasting();
    ctx.fillStyle = createBrassGradient(ctx, -outer, -outer, armLen, armLen);
    ctx.fill();

    // Clip brushed metallic streaks & beveled highlights inside casting
    ctx.save();
    traceCasting();
    ctx.clip();

    // Subtle concentric brushed finish curving around outer pocket back
    ctx.strokeStyle = 'rgba(255, 240, 188, 0.14)';
    ctx.lineWidth = 0.8;
    for (var rr = 32; rr <= 104; rr += 3.5) {
      ctx.beginPath();
      ctx.arc(-14, -14, rr, innerStartAng - 0.1, innerEndAng + 0.1, false);
      ctx.stroke();
    }

    // Bright corner specular crest
    var sg = ctx.createRadialGradient(-28, -28, 4, -22, -22, 52);
    sg.addColorStop(0, 'rgba(255, 248, 210, 0.48)');
    sg.addColorStop(0.55, 'rgba(255, 232, 168, 0.08)');
    sg.addColorStop(1, 'rgba(60, 40, 12, 0.25)');
    ctx.fillStyle = sg;
    ctx.fillRect(-outer - 4, -outer - 4, armLen + outer + 12, armLen + outer + 12);

    ctx.restore();

    // Crisp outer beveled rim
    traceCasting();
    ctx.strokeStyle = 'rgba(255, 238, 178, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Recessed inner bevel lip facing pocket opening
    ctx.beginPath();
    ctx.arc(-14, -14, wellR + 0.8, innerStartAng, innerEndAng, false);
    ctx.strokeStyle = 'rgba(54, 34, 8, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Small antique slotted brass rivets
    drawBrassRivet(ctx, 44, -39, 2.7);
    drawBrassRivet(ctx, -39, 44, 2.7);
    drawBrassRivet(ctx, -42, -42, 2.6);

    ctx.restore();
  }

  function drawSideBrassPlate(ctx, W, H, R, isBottom) {
    var mid = W * 0.5;
    var outer = R + 2;
    var halfW = 49;
    var railEdge = -20;

    ctx.save();
    if (isBottom) {
      ctx.translate(0, H);
      ctx.scale(1, -1);
    }

    function tracePlate() {
      ctx.beginPath();
      ctx.moveTo(mid - halfW, -outer);
      ctx.lineTo(mid + halfW, -outer);
      ctx.quadraticCurveTo(mid + halfW - 3, railEdge - 4, mid + halfW - 14, railEdge + 1);
      ctx.lineTo(mid + 27, railEdge + 1);
      ctx.arc(mid, -19, 27.5, 0.04, Math.PI - 0.04, true);
      ctx.lineTo(mid - halfW + 14, railEdge + 1);
      ctx.quadraticCurveTo(mid - halfW + 3, railEdge - 4, mid - halfW, -outer);
      ctx.closePath();
    }

    // Cast shadow onto wood rail
    ctx.save();
    ctx.translate(0, 2.2);
    tracePlate();
    ctx.fillStyle = 'rgba(10, 4, 2, 0.56)';
    ctx.fill();
    ctx.restore();

    tracePlate();
    ctx.fillStyle = createBrassGradient(ctx, mid - halfW, -outer, mid + halfW, railEdge);
    ctx.fill();

    ctx.save();
    tracePlate();
    ctx.clip();
    // Subtle vertical specular highlight across side casting crest
    var sg = ctx.createLinearGradient(mid - halfW, -outer, mid + halfW, -outer);
    sg.addColorStop(0.0, 'rgba(50, 32, 8, 0.25)');
    sg.addColorStop(0.32, 'rgba(255, 244, 198, 0.36)');
    sg.addColorStop(0.50, 'rgba(255, 250, 224, 0.16)');
    sg.addColorStop(0.75, 'rgba(220, 180, 96, 0.12)');
    sg.addColorStop(1.0, 'rgba(42, 26, 6, 0.28)');
    ctx.fillStyle = sg;
    ctx.fillRect(mid - halfW - 4, -outer - 4, halfW * 2 + 8, 52);

    ctx.strokeStyle = 'rgba(255, 240, 190, 0.14)';
    ctx.lineWidth = 0.8;
    for (var rr = 29; rr <= 44; rr += 3.5) {
      ctx.beginPath();
      ctx.arc(mid, -19, rr, Math.PI, 0, false);
      ctx.stroke();
    }
    ctx.restore();

    tracePlate();
    ctx.strokeStyle = 'rgba(255, 238, 178, 0.52)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    drawBrassRivet(ctx, mid - 34, -40, 2.5);
    drawBrassRivet(ctx, mid + 34, -40, 2.5);
    drawBrassRivet(ctx, mid, -52, 2.1);

    ctx.restore();
  }

  function drawLeatherPocketLinersAndWell(ctx, pocket) {
    var px = pocket.x;
    var py = pocket.y;
    var vr = pocket.visualRadius;
    var isCorner = pocket.type === 'corner';
    var nx = pocket.entryNx || 0;
    var ny = pocket.entryNy || 0;

    ctx.save();

    // Rich dark stitched saddle leather collar encircling the well & jaw backs
    var collarR = vr + (isCorner ? 4.8 : 4.2);
    var lg = ctx.createRadialGradient(px - nx * 4, py - ny * 4, vr * 0.5, px, py, collarR + 2);
    lg.addColorStop(0.0, '#100a08');
    lg.addColorStop(0.68, '#281a13');
    lg.addColorStop(0.88, '#3f2a1f');
    lg.addColorStop(1.0, '#160d09');
    ctx.beginPath();
    ctx.arc(px, py, collarR, 0, Math.PI * 2);
    ctx.fillStyle = lg;
    ctx.fill();

    // Delicate saddle stitching dashes along the outer leather rim facing away from bed
    var baseAng = Math.atan2(ny, nx);
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 146, 98, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([2.6, 2.8]);
    ctx.beginPath();
    ctx.arc(px, py, collarR - 2.0, baseAng - 1.15, baseAng + 1.15);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Deep recessed pocket well pit
    var wellGrad = ctx.createRadialGradient(px - nx * 5.5, py - ny * 5.5, vr * 0.08, px, py, vr);
    wellGrad.addColorStop(0.0, '#020303');
    wellGrad.addColorStop(0.54, '#050806');
    wellGrad.addColorStop(0.78, '#101412');
    wellGrad.addColorStop(0.93, '#1e201d');
    wellGrad.addColorStop(1.0, '#0a0c0a');
    ctx.beginPath();
    ctx.arc(px, py, vr, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // Subtle woven dark net & ball-return chute ring inside pocket depth
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, vr - 0.5, 0, Math.PI * 2);
    ctx.clip();

    // Subtle dark leather chute rings stepping inward
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(px + nx * 1.5, py + ny * 1.5, vr * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(px + nx * 2.8, py + ny * 2.8, vr * 0.48, 0, Math.PI * 2);
    ctx.stroke();

    // Faint woven mesh lines inside deep dark throat
    ctx.strokeStyle = 'rgba(205, 190, 165, 0.042)';
    ctx.lineWidth = 0.7;
    for (var k = -vr; k <= vr; k += 6) {
      ctx.beginPath();
      ctx.moveTo(px + k - 8, py - vr);
      ctx.lineTo(px + k + 8, py + vr);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px + k + 8, py - vr);
      ctx.lineTo(px + k - 8, py + vr);
      ctx.stroke();
    }

    // Inner lip cast shadow curving across the bed-side entrance
    ctx.beginPath();
    ctx.arc(px - nx * 3.5, py - ny * 3.5, vr + 1.5, baseAng + Math.PI - 1.25, baseAng + Math.PI + 1.25);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 4.2;
    ctx.stroke();

    ctx.restore();

    // Crisp dark rim border around pocket opening
    ctx.beginPath();
    ctx.arc(px, py, vr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  function renderStaticTable(ctx, feltTile) {
    var W = C.TABLE_WIDTH;
    var H = C.TABLE_HEIGHT;
    var R = C.RAIL_WIDTH;
    var P = C.WORLD_PADDING;
    var cg = C.CORNER_GAP;
    var sg = C.SIDE_GAP;
    var jr = C.JAW_RADIUS;
    var mid = W * 0.5;
    var railInner = 20; // mahogany cap starts 20px behind cushion nose

    ctx.save();
    // Shift origin to table playing bed top-left (0, 0)
    ctx.translate(P + R, P + R);

    // 1. Soft warm outer cast shadow on the dark parlor floor/carpet
    for (var sh = 0; sh < 3; sh++) {
      ctx.save();
      var spread = sh === 0 ? 18 : (sh === 1 ? 8 : 2);
      var offY = sh === 0 ? 16 : (sh === 1 ? 9 : 4);
      var alpha = sh === 0 ? 0.34 : (sh === 1 ? 0.36 : 0.42);
      roundedRectPath(ctx, -R - spread, -R - spread * 0.5 + offY, W + R * 2 + spread * 2, H + R * 2 + spread * 1.4, 38 + spread * 0.4);
      ctx.fillStyle = 'rgba(4, 3, 2, ' + alpha + ')';
      ctx.fill();
      ctx.restore();
    }

    // 2. Mahogany / dark walnut wooden rail frame with mitered grain
    ctx.save();
    roundedRectPath(ctx, -R, -R, W + R * 2, H + R * 2, 34);
    ctx.fillStyle = '#361a0e';
    ctx.fill();
    ctx.clip();

    // Top mitered rail
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-R, -R);
    ctx.lineTo(W + R, -R);
    ctx.lineTo(W, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.clip();
    paintWoodGrain(ctx, -R, -R, W + R * 2, R, true, 1011);
    ctx.restore();

    // Bottom mitered rail
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-R, H + R);
    ctx.lineTo(W + R, H + R);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.clip();
    paintWoodGrain(ctx, -R, H, W + R * 2, R, true, 2027);
    ctx.restore();

    // Left mitered rail
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-R, -R);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, H);
    ctx.lineTo(-R, H + R);
    ctx.closePath();
    ctx.clip();
    paintWoodGrain(ctx, -R, -R, R, H + R * 2, false, 3041);
    ctx.restore();

    // Right mitered rail
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(W + R, -R);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H);
    ctx.lineTo(W + R, H + R);
    ctx.closePath();
    ctx.clip();
    paintWoodGrain(ctx, W, -R, R, H + R * 2, false, 4057);
    ctx.restore();

    // Subtle warm top sheen across wooden frame simulating overhead lamp spill
    var woodLight = ctx.createRadialGradient(W * 0.5, H * 0.5, 160, W * 0.5, H * 0.5, W * 0.72);
    woodLight.addColorStop(0.0, 'rgba(255, 212, 150, 0.08)');
    woodLight.addColorStop(0.65, 'rgba(255, 195, 120, 0.02)');
    woodLight.addColorStop(1.0, 'rgba(8, 3, 1, 0.34)');
    ctx.fillStyle = woodLight;
    ctx.fillRect(-R, -R, W + R * 2, H + R * 2);

    ctx.restore();

    // Chamfered outer molding bevel & subtle brass pin-stripe border
    roundedRectPath(ctx, -R, -R, W + R * 2, H + R * 2, 34);
    ctx.strokeStyle = '#180a04';
    ctx.lineWidth = 3.0;
    ctx.stroke();

    roundedRectPath(ctx, -R + 3, -R + 3, W + R * 2 - 6, H + R * 2 - 6, 31.5);
    ctx.strokeStyle = 'rgba(202, 134, 78, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    roundedRectPath(ctx, -R + 6.5, -R + 6.5, W + R * 2 - 13, H + R * 2 - 13, 29);
    ctx.strokeStyle = 'rgba(218, 178, 102, 0.25)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 3. Classic emerald-green baize cloth bed (extends under cushions into jaw throats)
    ctx.save();
    roundedRectPath(ctx, -23, -23, W + 46, H + 46, 20);
    ctx.clip();

    // Radial overhead club lamp spotlight across emerald baize
    var clothGrad = ctx.createRadialGradient(
      W * 0.5, H * 0.47, 40,
      W * 0.5, H * 0.5, W * 0.62
    );
    clothGrad.addColorStop(0.0, '#128558');
    clothGrad.addColorStop(0.32, '#0b6b46');
    clothGrad.addColorStop(0.72, '#085035');
    clothGrad.addColorStop(1.0, '#07452e');
    ctx.fillStyle = clothGrad;
    ctx.fillRect(-26, -26, W + 52, H + 52);

    // Subtle procedural woven felt micro-grain pattern
    if (feltTile) {
      var pat = ctx.createPattern(feltTile, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(-26, -26, W + 52, H + 52);
      }
    }

    // Soft directional inner cushion shadow cast onto felt edges
    var sTop = ctx.createLinearGradient(0, 0, 0, 22);
    sTop.addColorStop(0, 'rgba(2, 16, 10, 0.56)');
    sTop.addColorStop(0.45, 'rgba(2, 18, 11, 0.22)');
    sTop.addColorStop(1, 'rgba(2, 18, 11, 0)');
    ctx.fillStyle = sTop;
    ctx.fillRect(0, 0, W, 22);

    var sBot = ctx.createLinearGradient(0, H, 0, H - 18);
    sBot.addColorStop(0, 'rgba(2, 16, 10, 0.52)');
    sBot.addColorStop(0.45, 'rgba(2, 18, 11, 0.20)');
    sBot.addColorStop(1, 'rgba(2, 18, 11, 0)');
    ctx.fillStyle = sBot;
    ctx.fillRect(0, H - 18, W, 18);

    var sLeft = ctx.createLinearGradient(0, 0, 18, 0);
    sLeft.addColorStop(0, 'rgba(2, 16, 10, 0.48)');
    sLeft.addColorStop(0.5, 'rgba(2, 18, 11, 0.16)');
    sLeft.addColorStop(1, 'rgba(2, 18, 11, 0)');
    ctx.fillStyle = sLeft;
    ctx.fillRect(0, 0, 18, H);

    var sRight = ctx.createLinearGradient(W, 0, W - 18, 0);
    sRight.addColorStop(0, 'rgba(2, 16, 10, 0.48)');
    sRight.addColorStop(0.5, 'rgba(2, 18, 11, 0.16)');
    sRight.addColorStop(1, 'rgba(2, 18, 11, 0)');
    ctx.fillStyle = sRight;
    ctx.fillRect(W - 18, 0, 18, H);

    // 4. Crisp subtle white-chalk markings on felt
    // Head string (baulk line)
    var hsGrad = ctx.createLinearGradient(0, 6, 0, H - 6);
    hsGrad.addColorStop(0.0, 'rgba(242, 246, 236, 0.06)');
    hsGrad.addColorStop(0.08, 'rgba(242, 246, 236, 0.26)');
    hsGrad.addColorStop(0.92, 'rgba(242, 246, 236, 0.26)');
    hsGrad.addColorStop(1.0, 'rgba(242, 246, 236, 0.06)');
    ctx.strokeStyle = hsGrad;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(C.HEAD_STRING_X, 6);
    ctx.lineTo(C.HEAD_STRING_X, H - 6);
    ctx.stroke();

    // Subtle delicate head spot & center spot markers
    ctx.strokeStyle = 'rgba(244, 246, 236, 0.34)';
    ctx.lineWidth = 1.0;
    // Head spot cross + dot
    ctx.beginPath();
    ctx.moveTo(C.HEAD_STRING_X - 5, C.CENTER_SPOT_Y);
    ctx.lineTo(C.HEAD_STRING_X + 5, C.CENTER_SPOT_Y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C.HEAD_STRING_X, C.CENTER_SPOT_Y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(244, 246, 236, 0.32)';
    ctx.fill();

    // Center spot subtle diamond tick
    ctx.beginPath();
    ctx.moveTo(C.CENTER_SPOT_X, C.CENTER_SPOT_Y - 5);
    ctx.lineTo(C.CENTER_SPOT_X + 5, C.CENTER_SPOT_Y);
    ctx.lineTo(C.CENTER_SPOT_X, C.CENTER_SPOT_Y + 5);
    ctx.lineTo(C.CENTER_SPOT_X - 5, C.CENTER_SPOT_Y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(244, 246, 236, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C.CENTER_SPOT_X, C.CENTER_SPOT_Y, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(244, 246, 236, 0.30)';
    ctx.fill();

    // Classic tournament black & ivory foot spot sticker
    ctx.beginPath();
    ctx.arc(C.FOOT_SPOT_X, C.FOOT_SPOT_Y, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 22, 20, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 246, 236, 0.38)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C.FOOT_SPOT_X, C.FOOT_SPOT_Y, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(246, 242, 230, 0.88)';
    ctx.fill();

    // Very soft edge shadow around the bed opening under the wood lip
    ctx.strokeStyle = 'rgba(2, 14, 9, 0.55)';
    ctx.lineWidth = 8;
    ctx.strokeRect(-22, -22, W + 44, H + 44);

    ctx.restore();

    // 5. Darker emerald rubber cushion rails & beveled jaw faces matching EXACT gaps
    var hlTop = 'rgba(54, 174, 122, 0.62)';
    var hlSide = 'rgba(48, 162, 114, 0.54)';
    var jawShadow = 'rgba(3, 24, 15, 0.78)';

    // Top-left cushion
    drawCushionBody(
      ctx,
      [[17, -railInner], [456, -railInner], [mid - sg + 1, -1], [mid - sg, 0], [cg, 0], [cg - 2, -1]],
      [cg + jr * 0.5, 0.2], [mid - sg - jr * 0.5, 0.2], hlTop, jawShadow, [0, -railInner, 0, 0]
    );
    // Top-right cushion
    drawCushionBody(
      ctx,
      [[504, -railInner], [W - 17, -railInner], [W - cg + 2, -1], [W - cg, 0], [mid + sg, 0], [mid + sg - 1, -1]],
      [mid + sg + jr * 0.5, 0.2], [W - cg - jr * 0.5, 0.2], hlTop, jawShadow, [0, -railInner, 0, 0]
    );
    // Bottom-left cushion
    drawCushionBody(
      ctx,
      [[17, H + railInner], [cg - 2, H + 1], [cg, H], [mid - sg, H], [mid - sg + 1, H + 1], [456, H + railInner]],
      [cg + jr * 0.5, H - 0.2], [mid - sg - jr * 0.5, H - 0.2], hlTop, jawShadow, [0, H + railInner, 0, H]
    );
    // Bottom-right cushion
    drawCushionBody(
      ctx,
      [[504, H + railInner], [mid + sg - 1, H + 1], [mid + sg, H], [W - cg, H], [W - cg + 2, H + 1], [W - 17, H + railInner]],
      [mid + sg + jr * 0.5, H - 0.2], [W - cg - jr * 0.5, H - 0.2], hlTop, jawShadow, [0, H + railInner, 0, H]
    );
    // Left cushion
    drawCushionBody(
      ctx,
      [[-railInner, 17], [-1, cg - 2], [0, cg], [0, H - cg], [-1, H - cg + 2], [-railInner, H - 17]],
      [0.2, cg + jr * 0.5], [0.2, H - cg - jr * 0.5], hlSide, jawShadow, [-railInner, 0, 0, 0]
    );
    // Right cushion
    drawCushionBody(
      ctx,
      [[W + railInner, 17], [W + railInner, H - 17], [W + 1, H - cg + 2], [W, H - cg], [W, cg], [W + 1, cg - 2]],
      [W - 0.2, cg + jr * 0.5], [W - 0.2, H - cg - jr * 0.5], hlSide, jawShadow, [W + railInner, 0, W, 0]
    );

    // Draw rounded cushion nose tips matching C.JAW_ARCS smoothly
    for (var j = 0; j < C.JAW_ARCS.length; j++) {
      var arc = C.JAW_ARCS[j];
      ctx.beginPath();
      ctx.arc(arc.x, arc.y, arc.r, 0, Math.PI * 2);
      ctx.fillStyle = '#0c5c3d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 160, 112, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Mahogany inner rail trim bevel strip between cushion rubber and wood top rail
    ctx.strokeStyle = '#180a04';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'butt';
    var trimLines = [
      [18, -railInner, 454, -railInner],
      [506, -railInner, W - 18, -railInner],
      [18, H + railInner, 454, H + railInner],
      [506, H + railInner, W - 18, H + railInner],
      [-railInner, 18, -railInner, H - 18],
      [W + railInner, 18, W + railInner, H - 18]
    ];
    for (var tl = 0; tl < trimLines.length; tl++) {
      var ln = trimLines[tl];
      ctx.beginPath();
      ctx.moveTo(ln[0], ln[1]);
      ctx.lineTo(ln[2], ln[3]);
      ctx.stroke();
    }

    // Warm chamfered wood highlight right along inner trim lip
    ctx.strokeStyle = 'rgba(186, 118, 66, 0.35)';
    ctx.lineWidth = 1.2;
    var hlTrimLines = [
      [20, -railInner - 2, 454, -railInner - 2],
      [506, -railInner - 2, W - 20, -railInner - 2],
      [20, H + railInner + 2, 454, H + railInner + 2],
      [506, H + railInner + 2, W - 20, H + railInner + 2],
      [-railInner - 2, 20, -railInner - 2, H - 20],
      [W + railInner + 2, 20, W + railInner + 2, H - 20]
    ];
    for (var hl = 0; hl < hlTrimLines.length; hl++) {
      var hln = hlTrimLines[hl];
      ctx.beginPath();
      ctx.moveTo(hln[0], hln[1]);
      ctx.lineTo(hln[2], hln[3]);
      ctx.stroke();
    }

    // 6. Dark padded leather pocket jaw liners along C.SEGMENTS jaws
    ctx.lineCap = 'round';
    for (var s = 0; s < C.SEGMENTS.length; s++) {
      var seg = C.SEGMENTS[s];
      if (seg.kind !== 'jaw') continue;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.strokeStyle = '#1b110c';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(104, 70, 48, 0.56)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    // 7. Deep recessed 6 pocket wells & stitched leather liners
    for (var p = 0; p < C.POCKETS.length; p++) {
      drawLeatherPocketLinersAndWell(ctx, C.POCKETS[p]);
    }

    // 8. Brushed antique brass corner & side pocket plates
    drawCornerBrassPlate(ctx, W, H, R, 'tl');
    drawCornerBrassPlate(ctx, W, H, R, 'tr');
    drawCornerBrassPlate(ctx, W, H, R, 'bl');
    drawCornerBrassPlate(ctx, W, H, R, 'br');
    drawSideBrassPlate(ctx, W, H, R, false);
    drawSideBrassPlate(ctx, W, H, R, true);

    // 9. Inlaid ivory / mother-of-pearl diamond aiming sights (3 per half-rail!)
    var railMid = -(R + railInner) * 0.5; // -38
    var railMidBot = H + (R + railInner) * 0.5;
    var railMidLeft = -(R + railInner) * 0.5;
    var railMidRight = W + (R + railInner) * 0.5;

    var xSights = [W * 0.125, W * 0.25, W * 0.375, W * 0.625, W * 0.75, W * 0.875];
    for (var xi = 0; xi < xSights.length; xi++) {
      drawDiamondSight(ctx, xSights[xi], railMid, true);
      drawDiamondSight(ctx, xSights[xi], railMidBot, true);
    }

    var ySights = [H * 0.25, H * 0.5, H * 0.75];
    for (var yi = 0; yi < ySights.length; yi++) {
      drawDiamondSight(ctx, railMidLeft, ySights[yi], false);
      drawDiamondSight(ctx, railMidRight, ySights[yi], false);
    }

    ctx.restore();
  }

  // Analytical 3D spherical cap projection for crisp anti-aliased striped balls at ANY DPR!
  // Pole vector `pole` is a unit 3D vector in screen/table space (+x right, +y down, +z toward viewer).
  function drawIvoryPolarCap(ctx, r, px, py, pz, bandHalf) {
    var s = Math.hypot(px, py);
    var rc = Math.sqrt(Math.max(0, 1 - bandHalf * bandHalf));

    // Completely behind the visible hemisphere
    if (bandHalf * pz + rc * s <= 1e-5) return;

    ctx.save();
    if (s > 1e-5) {
      // Rotate so the pole's 2D projection points directly down (+y)
      ctx.rotate(Math.atan2(py, px) - Math.PI * 0.5);
    }

    ctx.beginPath();
    if (s <= 1e-5 || bandHalf * pz - rc * s >= 0) {
      // Entire cap ellipse is strictly inside the visible front hemisphere
      var cy = bandHalf * s * r;
      var rx = rc * r;
      var ry = rc * Math.abs(pz) * r;
      ctx.ellipse(0, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    } else {
      // Cap straddles the sphere horizon z = 0
      var sinArg = clamp(-(bandHalf * pz) / (rc * s), -1, 1);
      var theta0 = Math.asin(sinArg);
      var theta1 = Math.PI - theta0;
      var steps = 22;

      for (var i = 0; i <= steps; i++) {
        var th = theta1 + (theta0 - theta1) * (i / steps);
        var x = rc * Math.cos(th) * r;
        var y = (bandHalf * s - rc * pz * Math.sin(th)) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      // Close cleanly along the visible outer sphere rim arc centered at +pi/2
      var yEnd = clamp(bandHalf / s, -1, 1);
      var xEnd = Math.sqrt(Math.max(0, 1 - yEnd * yEnd));
      var angRight = Math.atan2(yEnd, xEnd);
      var angLeft = Math.atan2(yEnd, -xEnd);
      ctx.arc(0, 0, r, angRight, angLeft, false);
      ctx.closePath();
    }

    ctx.fillStyle = '#f8f3e6';
    ctx.fill();
    // Tiny crisp painted seam edge between stripe color & ivory cap
    ctx.strokeStyle = 'rgba(20, 16, 10, 0.14)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.restore();
  }

  function getBallRotAxes(rot) {
    if (!rot || rot.length < 9) {
      return {
        ex: [1, 0, 0],
        ey: [0, 1, 0],
        ez: [0, 0, 1]
      };
    }
    var exx = rot[0], exy = rot[3], exz = rot[6];
    var eyx = rot[1], eyy = rot[4], eyz = rot[7];
    var ezx = rot[2], ezy = rot[5], ezz = rot[8];

    var lx = Math.hypot(exx, exy, exz) || 1;
    var ly = Math.hypot(eyx, eyy, eyz) || 1;
    var lz = Math.hypot(ezx, ezy, ezz) || 1;

    return {
      ex: [exx / lx, exy / lx, exz / lx],
      ey: [eyx / ly, eyy / ly, eyz / ly],
      ez: [ezx / lz, ezy / lz, ezz / lz]
    };
  }

  function drawBall(ctx, ball, alpha, sinkFactor, pocketClip) {
    if (!ball || !isFiniteNum(ball.x) || !isFiniteNum(ball.y)) return;
    var rBase = isFiniteNum(ball.r) && ball.r > 0 ? ball.r : C.BALL_RADIUS;
    var scale = sinkFactor > 0 ? (1 - sinkFactor * 0.48) : 1;
    var r = rBase * scale;
    if (r <= 0.5) return;

    var style = C.BALL_STYLES[ball.id] || { number: ball.id, color: '#cccccc', stripe: false };
    var axes = getBallRotAxes(ball.rot);

    // Overhead club lamp position slightly centered for subtle directional specular angle
    var lampDx = (C.TABLE_WIDTH * 0.5 - ball.x) / (C.TABLE_WIDTH * 0.5);
    var lampDy = (C.TABLE_HEIGHT * 0.46 - ball.y) / (C.TABLE_HEIGHT * 0.5);
    var lightX = clamp(lampDx * 0.28 - 0.16, -0.44, 0.22);
    var lightY = clamp(lampDy * 0.24 - 0.24, -0.46, 0.12);

    ctx.save();
    if (pocketClip) {
      ctx.beginPath();
      ctx.arc(pocketClip.x, pocketClip.y, Math.max(2, pocketClip.visualRadius - 1.2), 0, Math.PI * 2);
      ctx.clip();
    }
    if (isFiniteNum(alpha) && alpha < 1) {
      ctx.globalAlpha = alpha;
    }

    ctx.translate(ball.x, ball.y);

    // Clip all painted resin layers to sphere silhouette
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    if (ball.id === 0) {
      // Cue ball: warm phenolic ivory sphere with authentic 3D-rolling red Pro-Cup dots
      ctx.fillStyle = '#f8f4ea';
      ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);

      // 6 subtle Pro-Cup dots along ±ex, ±ey, ±ez so rotation is unmistakably alive
      var cueDots = [
        axes.ex, [-axes.ex[0], -axes.ex[1], -axes.ex[2]],
        axes.ey, [-axes.ey[0], -axes.ey[1], -axes.ey[2]],
        axes.ez, [-axes.ez[0], -axes.ez[1], -axes.ez[2]]
      ];
      for (var d = 0; d < cueDots.length; d++) {
        var dot = cueDots[d];
        if (dot[2] <= 0.12) continue;
        ctx.save();
        ctx.translate(dot[0] * r, dot[1] * r);
        ctx.rotate(Math.atan2(dot[1], dot[0]));
        ctx.scale(Math.max(0.25, dot[2]), 1);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(186, 46, 42, ' + (0.28 + dot[2] * 0.56).toFixed(3) + ')';
        ctx.fill();
        ctx.restore();
      }
    } else if (style.stripe) {
      // Striped ball (9-15): color base + true 3D-projected opposing ivory polar caps
      ctx.fillStyle = style.color;
      ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
      var bandHalf = 0.56;
      drawIvoryPolarCap(ctx, r, axes.ey[0], axes.ey[1], axes.ey[2], bandHalf);
      drawIvoryPolarCap(ctx, r, -axes.ey[0], -axes.ey[1], -axes.ey[2], bandHalf);
    } else {
      // Solid ball (1-7, 8)
      ctx.fillStyle = style.color;
      ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
    }

    // Crisp dual-pole white number badge (always picks closer hemisphere pole, softly clamped for readability)
    if (ball.id >= 1 && ball.id <= 15) {
      var nzRaw = axes.ez[2];
      var sign = nzRaw >= 0 ? 1 : -1;
      var px = axes.ez[0] * sign;
      var py = axes.ez[1] * sign;
      var pz = axes.ez[2] * sign; // >= 0

      var xyLen = Math.hypot(px, py);
      var maxOrbit = 0.35;
      var orbit = Math.min(xyLen, 0.85) / 0.85 * maxOrbit;
      var bx = xyLen > 1e-4 ? (px / xyLen) * orbit * r : 0;
      var by = xyLen > 1e-4 ? (py / xyLen) * orbit * r : 0;
      var badgeRad = r * (ball.id >= 10 ? 0.50 : 0.46);
      var squash = 0.82 + 0.18 * pz;
      var tilt = xyLen > 1e-4 ? Math.atan2(py, px) : 0;

      ctx.save();
      ctx.translate(bx, by);

      // Subtle foreshortened white circle badge
      ctx.save();
      ctx.rotate(tilt);
      ctx.scale(squash, 1);
      ctx.beginPath();
      ctx.arc(0, 0, badgeRad, 0, Math.PI * 2);
      ctx.fillStyle = '#faf7f0';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.restore();

      // Crisp upright bold numeral (always comfortably inside sphere silhouette)
      var fontPx = ball.id >= 10 ? (r * 0.58) : (r * 0.68);
      ctx.font = '800 ' + fontPx.toFixed(2) + 'px "Segoe UI", system-ui, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#141414';
      ctx.fillText(String(style.number), 0, r * 0.04);

      ctx.restore();
    }

    // 3D sphere phenolic resin volume shading
    var shadeGrad = ctx.createRadialGradient(
      lightX * r, lightY * r, r * 0.08,
      0, 0, r * 1.05
    );
    if (ball.id === 8) {
      shadeGrad.addColorStop(0.0, 'rgba(130, 134, 146, 0.28)');
      shadeGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.0)');
      shadeGrad.addColorStop(0.76, 'rgba(0, 0, 0, 0.28)');
      shadeGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.64)');
    } else if (ball.id === 0) {
      shadeGrad.addColorStop(0.0, 'rgba(255, 255, 252, 0.34)');
      shadeGrad.addColorStop(0.42, 'rgba(255, 255, 250, 0.0)');
      shadeGrad.addColorStop(0.76, 'rgba(40, 34, 22, 0.16)');
      shadeGrad.addColorStop(1.0, 'rgba(24, 20, 14, 0.42)');
    } else {
      shadeGrad.addColorStop(0.0, 'rgba(255, 255, 248, 0.22)');
      shadeGrad.addColorStop(0.38, 'rgba(255, 255, 255, 0.0)');
      shadeGrad.addColorStop(0.74, 'rgba(0, 0, 0, 0.20)');
      shadeGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.50)');
    }
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);

    // Subtle green emerald cloth ambient bounce light along lower rim
    var bounceGrad = ctx.createRadialGradient(-lightX * r * 0.4, r * 0.85, r * 0.1, 0, r * 0.65, r * 0.9);
    bounceGrad.addColorStop(0.0, 'rgba(34, 156, 98, 0.24)');
    bounceGrad.addColorStop(1.0, 'rgba(34, 156, 98, 0.0)');
    ctx.fillStyle = bounceGrad;
    ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);

    // Crisp curved overhead chandelier specular glare
    ctx.save();
    ctx.translate(lightX * r * 1.12, lightY * r * 1.05);
    ctx.rotate(-0.55);
    var specGrad = ctx.createRadialGradient(0, 0, 0.2, 0, 0, r * 0.38);
    specGrad.addColorStop(0.0, ball.id === 8 ? 'rgba(255, 255, 252, 0.88)' : 'rgba(255, 255, 252, 0.78)');
    specGrad.addColorStop(0.55, 'rgba(255, 255, 248, 0.24)');
    specGrad.addColorStop(1.0, 'rgba(255, 255, 248, 0.0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.34, r * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Faint pinpoint secondary reflection opposite lamp center
    ctx.beginPath();
    ctx.arc(r * 0.26, -r * 0.34, r * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 240, 0.28)';
    ctx.fill();

    // Darken sinking balls naturally as they drop down into deep pocket well
    if (sinkFactor > 0) {
      ctx.fillStyle = 'rgba(2, 6, 4, ' + (sinkFactor * 0.78).toFixed(3) + ')';
      ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
    }

    ctx.restore(); // end sphere clip

    // Thin dark anti-aliased edge contrast rim so white/yellow balls pop vividly off felt
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = ball.id === 8 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.36)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.restore();
  }

  function drawBallShadows(ctx, balls, skipCueId) {
    var cx = C.TABLE_WIDTH * 0.5;
    var cy = C.TABLE_HEIGHT * 0.48;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b || b.pocketed || b.sinking || !isFiniteNum(b.x) || !isFiniteNum(b.y)) continue;
      if (skipCueId && b.id === 0) continue;
      var r = isFiniteNum(b.r) && b.r > 0 ? b.r : C.BALL_RADIUS;

      // Soft directional cast shadow outward from overhead center lamp
      var ox = clamp(((b.x - cx) / cx) * 4.4, -5.0, 5.0);
      var oy = clamp(((b.y - cy) / cy) * 3.6 + 2.0, -2.5, 6.2);

      var sg = ctx.createRadialGradient(b.x + ox, b.y + oy, r * 0.2, b.x + ox, b.y + oy, r * 1.18);
      sg.addColorStop(0.0, 'rgba(2, 16, 10, 0.44)');
      sg.addColorStop(0.62, 'rgba(2, 16, 10, 0.22)');
      sg.addColorStop(1.0, 'rgba(2, 16, 10, 0.0)');
      ctx.beginPath();
      ctx.arc(b.x + ox, b.y + oy, r * 1.18, 0, Math.PI * 2);
      ctx.fillStyle = sg;
      ctx.fill();

      // Tight contact ambient occlusion shadow directly beneath ball
      var cg = ctx.createRadialGradient(b.x + 0.5, b.y + 1.4, r * 0.1, b.x + 0.5, b.y + 1.4, r * 0.96);
      cg.addColorStop(0.0, 'rgba(1, 12, 7, 0.54)');
      cg.addColorStop(0.7, 'rgba(1, 12, 7, 0.18)');
      cg.addColorStop(1.0, 'rgba(1, 12, 7, 0.0)');
      ctx.beginPath();
      ctx.arc(b.x + 0.5, b.y + 1.4, r * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = cg;
      ctx.fill();
    }
  }

  function drawArrowLine(ctx, x1, y1, x2, y2, strokeStyle, width, dashed, headLen) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle dark backing for razor-sharp contrast over bright lamp center & light balls
    if (dashed) ctx.setLineDash(dashed);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(0, 12, 8, 0.34)';
    ctx.lineWidth = width + 1.8;
    ctx.stroke();

    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);

    if (headLen && headLen > 0) {
      var ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(ang - 0.48) * headLen, y2 - Math.sin(ang - 0.48) * headLen);
      ctx.lineTo(x2 - Math.cos(ang + 0.48) * headLen, y2 - Math.sin(ang + 0.48) * headLen);
      ctx.closePath();
      ctx.fillStyle = strokeStyle;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAimOverlay(ctx, pred, balls) {
    if (!pred || !isFiniteNum(pred.ghostX) || !isFiniteNum(pred.ghostY)) return;
    if (!isFiniteNum(pred.cueStartX) || !isFiniteNum(pred.cueStartY)) return;

    var legal = pred.isLegalTarget !== false;
    var scratch = Boolean(pred.willScratchWarning);
    var r = C.BALL_RADIUS;

    var mainColor = legal ? 'rgba(255, 250, 232, 0.90)' : 'rgba(244, 88, 72, 0.94)';
    var subColor = legal ? 'rgba(202, 240, 255, 0.84)' : 'rgba(244, 118, 98, 0.78)';

    var dx = pred.ghostX - pred.cueStartX;
    var dy = pred.ghostY - pred.cueStartY;
    var dist = Math.hypot(dx, dy);

    // 1. Dashed aim ray from cue ball perimeter to ghost ball perimeter
    if (dist > r * 1.9) {
      var ux = dx / dist;
      var uy = dy / dist;
      var sx = pred.cueStartX + ux * (r + 2);
      var sy = pred.cueStartY + uy * (r + 2);
      var ex = pred.ghostX - ux * r;
      var ey = pred.ghostY - uy * r;
      if ((ex - sx) * ux + (ey - sy) * uy > 2) {
        drawArrowLine(ctx, sx, sy, ex, ey, mainColor, 1.75, [7, 6], 0);
      }
    }

    // 2. Post-collision target ball line & cue ball tangent separation line
    if (pred.hitType === 'ball' && pred.targetBall && isFiniteNum(pred.targetBall.x) && isFiniteNum(pred.targetBall.y)) {
      var tb = pred.targetBall;
      // Subtle lock ring around target object ball
      ctx.save();
      ctx.beginPath();
      ctx.arc(tb.x, tb.y, (tb.r || r) + 2.4, 0, Math.PI * 2);
      ctx.strokeStyle = legal ? 'rgba(255, 248, 224, 0.42)' : 'rgba(244, 88, 72, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      if (isFiniteNum(pred.objectLineLen) && pred.objectLineLen > 6 && isFiniteNum(pred.objectDirX) && isFiniteNum(pred.objectDirY)) {
        var oStartDist = (tb.r || r) + 2;
        var ox1 = tb.x + pred.objectDirX * oStartDist;
        var oy1 = tb.y + pred.objectDirY * oStartDist;
        var ox2 = tb.x + pred.objectDirX * (oStartDist + pred.objectLineLen);
        var oy2 = tb.y + pred.objectDirY * (oStartDist + pred.objectLineLen);
        drawArrowLine(ctx, ox1, oy1, ox2, oy2, mainColor, 2.1, null, 7.5);
      }

      if (isFiniteNum(pred.tangentLineLen) && pred.tangentLineLen > 6 && isFiniteNum(pred.tangentDirX) && isFiniteNum(pred.tangentDirY)) {
        var tx2 = pred.ghostX + pred.tangentDirX * pred.tangentLineLen;
        var ty2 = pred.ghostY + pred.tangentDirY * pred.tangentLineLen;
        var tColor = scratch ? 'rgba(246, 178, 56, 0.94)' : subColor;
        drawArrowLine(ctx, pred.ghostX, pred.ghostY, tx2, ty2, tColor, 1.85, [5, 4], 0);
        ctx.beginPath();
        ctx.arc(tx2, ty2, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = tColor;
        ctx.fill();
      }
    } else if ((pred.hitType === 'rail' || pred.hitType === 'jaw') && isFiniteNum(pred.reflectLineLen) && pred.reflectLineLen > 6) {
      if (isFiniteNum(pred.reflectDirX) && isFiniteNum(pred.reflectDirY)) {
        var rx2 = pred.ghostX + pred.reflectDirX * pred.reflectLineLen;
        var ry2 = pred.ghostY + pred.reflectDirY * pred.reflectLineLen;
        drawArrowLine(ctx, pred.ghostX, pred.ghostY, rx2, ry2, subColor, 1.55, [5, 5], 0);

        ctx.beginPath();
        ctx.arc(rx2, ry2, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = subColor;
        ctx.fill();
      }
    }

    // 3. Ghost cue ball circle
    ctx.save();
    ctx.translate(pred.ghostX, pred.ghostY);

    if (scratch) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.8, 0, Math.PI * 2);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(246, 178, 56, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = legal ? 'rgba(255, 250, 232, 0.13)' : 'rgba(244, 78, 62, 0.22)';
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 12, 8, 0.32)';
    ctx.lineWidth = 3.0;
    ctx.stroke();

    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    if (!legal) {
      // Crisp warning X inside ghost ball for illegal target
      var xr = r * 0.44;
      ctx.beginPath();
      ctx.moveTo(-xr, -xr);
      ctx.lineTo(xr, xr);
      ctx.moveTo(xr, -xr);
      ctx.lineTo(-xr, xr);
      ctx.strokeStyle = 'rgba(255, 110, 96, 0.96)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = mainColor;
      ctx.fill();
    }

    ctx.restore();
  }

  function drawCueStickAndGauge(ctx, cue, aimAngle, pullDistance, power01, isPulling, isCancelZone, strikeOffset) {
    if (!cue || cue.pocketed || cue.sinking || !isFiniteNum(cue.x) || !isFiniteNum(cue.y)) return;

    var pull = isFiniteNum(pullDistance) ? Math.max(0, pullDistance) : 0;
    var follow = isFiniteNum(strikeOffset) ? strikeOffset : 0;
    var p01 = isFiniteNum(power01) ? clamp(power01, 0, 1) : 0;
    var tipOffset = Math.max(C.BALL_RADIUS - 5, C.BALL_RADIUS + 8 + pull - follow);
    var cueLen = 308;

    ctx.save();
    ctx.translate(cue.x, cue.y);
    ctx.rotate(isFiniteNum(aimAngle) ? aimAngle : 0);

    // Coordinates: cue extends leftward along -X from x = -tipOffset to x = -(tipOffset + cueLen)
    var xTip = -tipOffset;
    var xEnd = xTip - cueLen;

    // 1. Soft cast shadow on felt beneath cue shaft
    ctx.save();
    ctx.translate(2, 6);
    ctx.beginPath();
    ctx.moveTo(xTip, -2.2);
    ctx.lineTo(xEnd, -6.0);
    ctx.lineTo(xEnd, 6.0);
    ctx.lineTo(xTip, 2.2);
    ctx.closePath();
    var shGrad = ctx.createLinearGradient(xTip, 0, xEnd, 0);
    shGrad.addColorStop(0.0, 'rgba(1, 14, 8, 0.42)');
    shGrad.addColorStop(0.55, 'rgba(1, 14, 8, 0.24)');
    shGrad.addColorStop(1.0, 'rgba(1, 14, 8, 0.14)');
    ctx.fillStyle = shGrad;
    ctx.fill();
    ctx.restore();

    function shaftHalfW(distFromTip) {
      return 2.55 + (distFromTip / cueLen) * 4.2;
    }

    function drawCueSection(d0, d1, topColor, midColor, botColor) {
      var xa = xTip - d0;
      var xb = xTip - d1;
      var wa = shaftHalfW(d0);
      var wb = shaftHalfW(d1);
      var g = ctx.createLinearGradient(0, -wb, 0, wb);
      g.addColorStop(0.0, topColor);
      g.addColorStop(0.32, midColor);
      g.addColorStop(1.0, botColor);
      ctx.beginPath();
      ctx.moveTo(xa, -wa);
      ctx.lineTo(xb, -wb);
      ctx.lineTo(xb, wb);
      ctx.lineTo(xa, wa);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
    }

    // 2. Chalk-blue rounded leather tip
    ctx.beginPath();
    ctx.arc(xTip - 1.4, 0, 2.5, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(xTip - 4.6, 2.6);
    ctx.lineTo(xTip - 4.6, -2.6);
    ctx.closePath();
    var tipGrad = ctx.createLinearGradient(0, -2.6, 0, 2.6);
    tipGrad.addColorStop(0, '#59a6dc');
    tipGrad.addColorStop(0.5, '#347cb0');
    tipGrad.addColorStop(1, '#1d4d70');
    ctx.fillStyle = tipGrad;
    ctx.fill();

    // 3. Ivory ferrule
    drawCueSection(4.4, 12.2, '#faf5e8', '#e6dec9', '#9f9682');

    // 4. Tapered honey-maple shaft
    drawCueSection(12.2, 160, '#f6dfb0', '#d8a861', '#8e6228');

    // Subtle maple wood grain lines along shaft
    ctx.strokeStyle = 'rgba(130, 84, 30, 0.18)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(xTip - 14, -1.0);
    ctx.lineTo(xTip - 158, -1.8);
    ctx.moveTo(xTip - 24, 1.3);
    ctx.lineTo(xTip - 156, 2.1);
    ctx.stroke();

    // 5. Ebony & brushed brass joint collar
    drawCueSection(160, 163.2, '#38302c', '#181412', '#0a0807');
    drawCueSection(163.2, 169.5, '#f0d791', '#c79b47', '#6c4d19');
    drawCueSection(169.5, 172.7, '#38302c', '#181412', '#0a0807');

    // 6. Rosewood forearm
    drawCueSection(172.7, 222, '#8d4329', '#612817', '#2c0f08');

    // Decorative ivory spear points & diamond inlays on forearm
    ctx.fillStyle = '#eee4cb';
    ctx.beginPath();
    ctx.moveTo(xTip - 179, 0);
    ctx.lineTo(xTip - 193, -2.4);
    ctx.lineTo(xTip - 218, 0);
    ctx.lineTo(xTip - 193, 2.4);
    ctx.closePath();
    ctx.globalAlpha = 0.65;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Accent ring
    drawCueSection(222, 225.2, '#e8cb7e', '#b68937', '#5f4213');

    // 7. Textured dark leather grip wrap
    drawCueSection(225.2, 276, '#2d231e', '#1a1310', '#0b0806');
    ctx.strokeStyle = 'rgba(255, 232, 200, 0.08)';
    ctx.lineWidth = 0.7;
    for (var gx = 229; gx < 274; gx += 4.5) {
      var gw = shaftHalfW(gx);
      ctx.beginPath();
      ctx.moveTo(xTip - gx, -gw);
      ctx.lineTo(xTip - gx - 1.5, gw);
      ctx.stroke();
    }

    // Rear accent ring & rosewood butt sleeve with ivory diamond inlay
    drawCueSection(276, 279.2, '#e8cb7e', '#b68937', '#5f4213');
    drawCueSection(279.2, 301, '#863d25', '#582314', '#260d07');

    ctx.fillStyle = '#f2e8cf';
    ctx.beginPath();
    ctx.moveTo(xTip - 285, 0);
    ctx.lineTo(xTip - 290, -2.5);
    ctx.lineTo(xTip - 295, 0);
    ctx.lineTo(xTip - 290, 2.5);
    ctx.closePath();
    ctx.fill();

    // 8. Rubber bumper cap
    var bw = shaftHalfW(301);
    ctx.fillStyle = '#1b1a1c';
    ctx.beginPath();
    ctx.moveTo(xTip - 301, -bw);
    ctx.lineTo(xTip - 306, -bw + 0.5);
    ctx.quadraticCurveTo(xEnd - 2, 0, xTip - 306, bw - 0.5);
    ctx.lineTo(xTip - 301, bw);
    ctx.closePath();
    ctx.fill();

    // Top specular cylindrical sheen running whole cue length
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(xTip - 5, -1.2);
    ctx.lineTo(xTip - 301, -3.0);
    ctx.stroke();

    // 9. Sleek integrated pullback power gauge beside the shaft
    if (isPulling && pull > 2) {
      var barLen = 108;
      var barH = 6.2;
      var bx0 = -C.BALL_RADIUS - 16 - barLen;
      var by0 = 13.5;
      // Keep gauge upright-ish side near lower half of cue
      if (Math.cos(aimAngle) < 0) by0 = -13.5 - barH;

      ctx.save();
      roundedRectPath(ctx, bx0, by0, barLen, barH, barH * 0.5);
      ctx.fillStyle = 'rgba(10, 14, 12, 0.72)';
      ctx.fill();
      ctx.strokeStyle = isCancelZone ? 'rgba(244, 120, 108, 0.65)' : 'rgba(232, 206, 142, 0.42)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      var fillFrac = isCancelZone ? Math.min(0.14, pull / C.MAX_PULL_DISTANCE) : p01;
      var fw = Math.max(0, (barLen - 2) * fillFrac);
      if (fw > 0.8) {
        ctx.save();
        roundedRectPath(ctx, bx0 + 1, by0 + 1, barLen - 2, barH - 2, (barH - 2) * 0.5);
        ctx.clip();

        if (isCancelZone) {
          ctx.fillStyle = 'rgba(218, 92, 82, 0.58)';
        } else {
          var pg = ctx.createLinearGradient(bx0 + barLen, 0, bx0, 0);
          pg.addColorStop(0.0, '#1fbf75');
          pg.addColorStop(0.52, '#ebb534');
          pg.addColorStop(1.0, '#dc4032');
          ctx.fillStyle = pg;
        }
        // Fill right-to-left (from cue ball outward matching pull direction)
        ctx.fillRect(bx0 + barLen - 1 - fw, by0 + 1, fw, barH - 2);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBallInHandPreview(ctx, preview, time) {
    if (!preview || !isFiniteNum(preview.x) || !isFiniteNum(preview.y)) return;
    var r = C.BALL_RADIUS;
    var pulse = 0.5 + 0.5 * Math.sin((time || 0) * 5.2);
    var valid = Boolean(preview.valid);

    ctx.save();

    if (preview.kitchenOnly) {
      // Softly highlight legal break zone left of head string
      ctx.fillStyle = 'rgba(248, 244, 224, 0.055)';
      ctx.fillRect(0, 0, C.HEAD_STRING_X, C.TABLE_HEIGHT);

      ctx.strokeStyle = 'rgba(255, 248, 224, ' + (0.45 + pulse * 0.25).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(C.HEAD_STRING_X, 2);
      ctx.lineTo(C.HEAD_STRING_X, C.TABLE_HEIGHT - 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Outer pulsing placement halo ring
    ctx.beginPath();
    ctx.arc(preview.x, preview.y, r + 4.5 + pulse * 2.8, 0, Math.PI * 2);
    ctx.strokeStyle = valid
      ? 'rgba(54, 224, 148, ' + (0.48 + pulse * 0.35).toFixed(3) + ')'
      : 'rgba(244, 82, 70, ' + (0.55 + pulse * 0.35).toFixed(3) + ')';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Ghost live cue ball preview
    drawBall(ctx, {
      id: 0,
      x: preview.x,
      y: preview.y,
      r: r,
      rot: C.createIdentityMatrix()
    }, valid ? 0.78 : 0.45, 0, null);

    // Inner crisp status ring & invalid X
    ctx.beginPath();
    ctx.arc(preview.x, preview.y, r + 1.2, 0, Math.PI * 2);
    ctx.strokeStyle = valid ? 'rgba(58, 232, 154, 0.92)' : 'rgba(248, 86, 72, 0.96)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!valid) {
      var xr = r * 0.48;
      ctx.beginPath();
      ctx.moveTo(preview.x - xr, preview.y - xr);
      ctx.lineTo(preview.x + xr, preview.y + xr);
      ctx.moveTo(preview.x + xr, preview.y - xr);
      ctx.lineTo(preview.x - xr, preview.y + xr);
      ctx.strokeStyle = 'rgba(255, 92, 80, 0.96)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawParticles(ctx, particles) {
    if (!particles || particles.length === 0) return;
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!p || !isFiniteNum(p.x) || !isFiniteNum(p.y)) continue;
      var maxLife = isFiniteNum(p.maxLife) && p.maxLife > 0 ? p.maxLife : 0.3;
      var life = isFiniteNum(p.life) ? p.life : 0;
      var alpha = clamp(1 - life / maxLife, 0, 1);
      if (alpha <= 0.01) continue;
      var pr = isFiniteNum(p.r) && p.r > 0 ? p.r * (0.65 + 0.45 * alpha) : 1.5;

      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.fillStyle = p.color || 'rgba(255, 248, 224, 0.75)';
      ctx.fill();
    }
    ctx.restore();
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var feltTile = createFeltPatternCanvas();
    var staticCanvas = document.createElement('canvas');
    var staticCtx = staticCanvas.getContext('2d');
    var cachedEffScale = 0;

    var pocketMap = {};
    for (var i = 0; i < C.POCKETS.length; i++) {
      pocketMap[C.POCKETS[i].id] = C.POCKETS[i];
    }

    var layout = {
      width: 1280,
      height: 720,
      dpr: 1,
      scale: 1,
      worldLeft: 0,
      worldTop: 0,
      worldWidth: C.WORLD_WIDTH,
      worldHeight: C.WORLD_HEIGHT,
      tableLeft: C.WORLD_PADDING + C.RAIL_WIDTH,
      tableTop: C.WORLD_PADDING + C.RAIL_WIDTH,
      tableWidth: C.TABLE_WIDTH,
      tableHeight: C.TABLE_HEIGHT
    };

    function ensureStaticCache() {
      var targetEffScale = layout.scale * layout.dpr;
      if (targetEffScale <= 0) return;

      // Cap offscreen buffer at crisp 2600px max dimension
      var maxAllowedScale = 2600 / Math.max(C.WORLD_WIDTH, C.WORLD_HEIGHT);
      var effScale = Math.min(targetEffScale, maxAllowedScale);

      if (cachedEffScale > 0 && Math.abs(effScale - cachedEffScale) / cachedEffScale <= 0.08) {
        return;
      }

      var bw = Math.max(1, Math.ceil(C.WORLD_WIDTH * effScale));
      var bh = Math.max(1, Math.ceil(C.WORLD_HEIGHT * effScale));
      staticCanvas.width = bw;
      staticCanvas.height = bh;
      if (!staticCtx) return;

      staticCtx.setTransform(effScale, 0, 0, effScale, 0, 0);
      staticCtx.clearRect(0, 0, C.WORLD_WIDTH, C.WORLD_HEIGHT);
      renderStaticTable(staticCtx, feltTile);
      cachedEffScale = effScale;
    }

    function resize(cssWidth, cssHeight, dpr) {
      var w = Math.max(1, Math.floor(cssWidth || canvas.clientWidth || 1280));
      var h = Math.max(1, Math.floor(cssHeight || canvas.clientHeight || 720));
      var ratio = clamp(isFiniteNum(dpr) ? dpr : (global.devicePixelRatio || 1), 1, 2.5);

      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';

      var scale = Math.min(w / C.WORLD_WIDTH, h / C.WORLD_HEIGHT);
      var worldW = C.WORLD_WIDTH * scale;
      var worldH = C.WORLD_HEIGHT * scale;
      var worldLeft = (w - worldW) * 0.5;
      var worldTop = (h - worldH) * 0.5;
      var tableLeft = worldLeft + (C.WORLD_PADDING + C.RAIL_WIDTH) * scale;
      var tableTop = worldTop + (C.WORLD_PADDING + C.RAIL_WIDTH) * scale;

      layout = {
        width: w,
        height: h,
        dpr: ratio,
        scale: scale,
        worldLeft: worldLeft,
        worldTop: worldTop,
        worldWidth: worldW,
        worldHeight: worldH,
        tableLeft: tableLeft,
        tableTop: tableTop,
        tableWidth: C.TABLE_WIDTH * scale,
        tableHeight: C.TABLE_HEIGHT * scale
      };

      ensureStaticCache();
    }

    function screenToTable(cx, cy) {
      var s = layout.scale || 1;
      return {
        x: ((isFiniteNum(cx) ? cx : 0) - layout.tableLeft) / s,
        y: ((isFiniteNum(cy) ? cy : 0) - layout.tableTop) / s
      };
    }

    function getLayout() {
      return {
        width: layout.width,
        height: layout.height,
        dpr: layout.dpr,
        scale: layout.scale,
        worldLeft: layout.worldLeft,
        worldTop: layout.worldTop,
        worldWidth: layout.worldWidth,
        worldHeight: layout.worldHeight,
        tableLeft: layout.tableLeft,
        tableTop: layout.tableTop,
        tableWidth: layout.tableWidth,
        tableHeight: layout.tableHeight
      };
    }

    function render(params) {
      if (!ctx) return;
      var opts = params || {};
      var balls = opts.balls || [];
      var dpr = layout.dpr;

      ensureStaticCache();

      // Clear full canvas in screen space with deep parlor ambient backdrop
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, layout.width, layout.height);

      // Subtle warm parlor lamp pool halo over dark green-charcoal room carpet
      var bgGrad = ctx.createRadialGradient(
        layout.width * 0.5, layout.height * 0.48, Math.min(layout.width, layout.height) * 0.12,
        layout.width * 0.5, layout.height * 0.5, Math.max(layout.width, layout.height) * 0.72
      );
      bgGrad.addColorStop(0.0, 'rgba(32, 46, 36, 0.22)');
      bgGrad.addColorStop(0.65, 'rgba(12, 16, 14, 0.12)');
      bgGrad.addColorStop(1.0, 'rgba(4, 6, 5, 0.48)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, layout.width, layout.height);

      // Blit cached high-craft static billiard table
      if (cachedEffScale > 0) {
        ctx.drawImage(
          staticCanvas,
          layout.worldLeft,
          layout.worldTop,
          layout.worldWidth,
          layout.worldHeight
        );
      }

      // Switch to table bed coordinate system (0..TABLE_WIDTH, 0..TABLE_HEIGHT)
      ctx.save();
      ctx.setTransform(
        layout.scale * dpr, 0,
        0, layout.scale * dpr,
        layout.tableLeft * dpr, layout.tableTop * dpr
      );

      // 1. Sinking balls drawn FIRST clipped inside target pocket well depth mask
      for (var i = 0; i < balls.length; i++) {
        var sb = balls[i];
        if (!sb || !sb.sinking || sb.pocketed) continue;
        var t = clamp(isFiniteNum(sb.sinkProgress) ? sb.sinkProgress : 0, 0, 1);
        var pocket = pocketMap[sb.sinkPocketId] || null;
        drawBall(ctx, sb, clamp(1 - Math.max(0, t - 0.55) / 0.45, 0, 1), t, pocket);
      }

      // 2. Ground shadows & contact occlusion directly on felt under all active balls
      var hideRestingCue = Boolean(opts.isBallInHand && opts.bihPreview);
      drawBallShadows(ctx, balls, hideRestingCue);

      // 3. Aiming prediction overlay (under active balls for clean look, wait — ghost ring over felt, arrows cleanly visible)
      if (opts.showAimLines && opts.showCue && opts.aimPrediction) {
        drawAimOverlay(ctx, opts.aimPrediction, balls);
      }

      // 4. Active balls on felt (draw object balls first, cue ball last so it stays crispest on near contacts)
      var cueBall = null;
      for (var j = 0; j < balls.length; j++) {
        var b = balls[j];
        if (!b || b.pocketed || b.sinking) continue;
        if (b.id === 0) {
          cueBall = b;
          continue;
        }
        drawBall(ctx, b, 1, 0, null);
      }
      if (cueBall && !hideRestingCue) {
        drawBall(ctx, cueBall, 1, 0, null);
      }

      // 5. Ball-in-hand placement zone & pulsing ghost preview
      if (opts.isBallInHand && opts.bihPreview) {
        drawBallInHandPreview(ctx, opts.bihPreview, opts.time);
      }

      // 6. Chalk dust & ivory impact spark particles
      if (opts.particles && opts.particles.length > 0) {
        drawParticles(ctx, opts.particles);
      }

      // 7. Handcrafted wooden cue stick & pullback power gauge
      if (opts.showCue && cueBall) {
        drawCueStickAndGauge(
          ctx,
          cueBall,
          opts.aimAngle,
          opts.pullDistance,
          opts.power01,
          Boolean(opts.isPulling),
          Boolean(opts.isCancelZone),
          opts.cueStrikeOffset
        );
      }

      ctx.restore();
    }

    function destroy() {
      staticCanvas.width = 1;
      staticCanvas.height = 1;
      cachedEffScale = 0;
      if (feltTile) {
        feltTile.width = 1;
        feltTile.height = 1;
      }
    }

    return {
      resize: resize,
      screenToTable: screenToTable,
      getLayout: getLayout,
      render: render,
      destroy: destroy
    };
  }

  global.PoolRenderer = {
    createRenderer: createRenderer
  };
})(typeof window !== 'undefined' ? window : globalThis);
