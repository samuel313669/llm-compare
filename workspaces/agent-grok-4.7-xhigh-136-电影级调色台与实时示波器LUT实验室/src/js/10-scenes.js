/**
 * CineGrade Studio — procedural cinematic test plates.
 * Pure Canvas 2D, deterministic in t (seconds). No images, no external assets.
 *
 * ColorChecker layout (chart plate), given canvas size w × h:
 *   m      = round(min(w,h) * 0.032)
 *   gap    = max(3, round(min(w,h) * 0.0065))
 *   lumaH  = max(26, round(h * 0.068))
 *   lumaY  = h - m - lumaH
 *   rightW = round(w * 0.292)
 *   chartX = m
 *   chartY = m + round(h * 0.038)
 *   chartW = w - 2*m - rightW - round(w * 0.018)
 *   chartH = lumaY - chartY - round(h * 0.028)
 *   cols=6, rows=4
 *   pw = (chartW - gap*(cols-1)) / cols
 *   ph = (chartH - gap*(rows-1)) / rows
 *   patch i (row-major):
 *     col = i % 6, row = floor(i / 6)
 *     x0 = round(chartX + col * (pw + gap))
 *     y0 = round(chartY + row * (ph + gap))
 *     x1 = round(chartX + col * (pw + gap) + pw)
 *     y1 = round(chartY + row * (ph + gap) + ph)
 *     rect = { x:x0, y:y0, w:x1-x0, h:y1-y0 }
 * Patches are integer-aligned solid fills so scope tests can sample centers.
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var lastChartW = 1280;
  var lastChartH = 720;
  var noiseCache = { w: 0, h: 0, canvas: null };

  var CHECKER = [
    { name: 'Dark Skin', r: 115, g: 82, b: 68 },
    { name: 'Light Skin', r: 194, g: 150, b: 130 },
    { name: 'Blue Sky', r: 98, g: 122, b: 157 },
    { name: 'Foliage', r: 87, g: 108, b: 67 },
    { name: 'Blue Flower', r: 133, g: 128, b: 177 },
    { name: 'Bluish Green', r: 103, g: 189, b: 170 },
    { name: 'Orange', r: 214, g: 126, b: 44 },
    { name: 'Purplish Blue', r: 80, g: 91, b: 166 },
    { name: 'Moderate Red', r: 193, g: 90, b: 99 },
    { name: 'Purple', r: 94, g: 60, b: 108 },
    { name: 'Yellow Green', r: 157, g: 188, b: 64 },
    { name: 'Orange Yellow', r: 224, g: 163, b: 46 },
    { name: 'Blue', r: 56, g: 61, b: 150 },
    { name: 'Green', r: 70, g: 148, b: 73 },
    { name: 'Red', r: 175, g: 54, b: 60 },
    { name: 'Yellow', r: 231, g: 199, b: 31 },
    { name: 'Magenta', r: 187, g: 86, b: 149 },
    { name: 'Cyan', r: 8, g: 133, b: 161 },
    { name: 'White', r: 243, g: 243, b: 242 },
    { name: 'Neutral 8', r: 200, g: 200, b: 200 },
    { name: 'Neutral 6.5', r: 160, g: 160, b: 160 },
    { name: 'Neutral 5', r: 122, g: 122, b: 121 },
    { name: 'Neutral 3.5', r: 85, g: 85, b: 85 },
    { name: 'Black', r: 52, g: 52, b: 52 }
  ];

  var SKIN_BARS = [
    [72, 48, 40],
    [98, 68, 54],
    [128, 90, 72],
    [158, 112, 90],
    [186, 138, 112],
    [210, 164, 138],
    [228, 188, 164],
    [168, 118, 96]
  ];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function hash1(n) {
    return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
  }

  function hash2(x, y) {
    return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123);
  }

  function rgb(r, g, b, a) {
    if (a == null) return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
    return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')';
  }

  function hsl(h, s, l, a) {
    h = ((h % 360) + 360) % 360;
    if (a == null) return 'hsl(' + h + ',' + s + '%,' + l + '%)';
    return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')';
  }

  function fillAll(ctx, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
  }

  function radialGlow(ctx, x, y, r, c0, c1) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r), 0, TAU);
    ctx.fill();
  }

  function vignette(ctx, w, h, strength) {
    var g = ctx.createRadialGradient(
      w * 0.5, h * 0.48, Math.min(w, h) * 0.16,
      w * 0.5, h * 0.52, Math.max(w, h) * 0.74
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + strength + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function ensureNoise(w, h) {
    w = Math.max(1, w | 0);
    h = Math.max(1, h | 0);
    if (noiseCache.canvas && noiseCache.w === w && noiseCache.h === h) {
      return noiseCache.canvas;
    }
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var nctx = c.getContext('2d');
    var img = nctx.createImageData(w, h);
    var d = img.data;
    var i;
    var p;
    var n;
    for (i = 0, p = 0; i < w * h; i++, p += 4) {
      n = (hash2(i % w, (i / w) | 0) * 255) | 0;
      d[p] = n;
      d[p + 1] = n;
      d[p + 2] = n;
      d[p + 3] = 255;
    }
    nctx.putImageData(img, 0, 0);
    noiseCache.w = w;
    noiseCache.h = h;
    noiseCache.canvas = c;
    return c;
  }

  function overlayNoise(ctx, w, h, alpha, ox, oy) {
    var n = ensureNoise(w, h);
    if (!n) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(n, ox || 0, oy || 0);
    ctx.restore();
  }

  function chartMetrics(w, h) {
    var m = Math.round(Math.min(w, h) * 0.032);
    var gap = Math.max(3, Math.round(Math.min(w, h) * 0.0065));
    var lumaH = Math.max(26, Math.round(h * 0.068));
    var lumaY = h - m - lumaH;
    var rightW = Math.round(w * 0.292);
    var chartX = m;
    var chartY = m + Math.round(h * 0.038);
    var chartW = w - 2 * m - rightW - Math.round(w * 0.018);
    var chartH = lumaY - chartY - Math.round(h * 0.028);
    var cols = 6;
    var rows = 4;
    var pw = (chartW - gap * (cols - 1)) / cols;
    var ph = (chartH - gap * (rows - 1)) / rows;
    return {
      m: m,
      gap: gap,
      lumaH: lumaH,
      lumaY: lumaY,
      rightW: rightW,
      chartX: chartX,
      chartY: chartY,
      chartW: chartW,
      chartH: chartH,
      cols: cols,
      rows: rows,
      pw: pw,
      ph: ph,
      rightX: chartX + chartW + Math.round(w * 0.018)
    };
  }

  function colorCheckerLayout(w, h) {
    if (w == null || h == null) {
      w = lastChartW;
      h = lastChartH;
    }
    w = Math.max(1, w | 0);
    h = Math.max(1, h | 0);
    var mtr = chartMetrics(w, h);
    var out = [];
    var i;
    var col;
    var row;
    var x0;
    var y0;
    var x1;
    var y1;
    var p;
    for (i = 0; i < 24; i++) {
      col = i % 6;
      row = (i / 6) | 0;
      x0 = Math.round(mtr.chartX + col * (mtr.pw + mtr.gap));
      y0 = Math.round(mtr.chartY + row * (mtr.ph + mtr.gap));
      x1 = Math.round(mtr.chartX + col * (mtr.pw + mtr.gap) + mtr.pw);
      y1 = Math.round(mtr.chartY + row * (mtr.ph + mtr.gap) + mtr.ph);
      p = CHECKER[i];
      out.push({
        name: p.name,
        x: x0,
        y: y0,
        w: Math.max(1, x1 - x0),
        h: Math.max(1, y1 - y0),
        r: p.r,
        g: p.g,
        b: p.b
      });
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Rain night neon portrait                                            */
  /* ------------------------------------------------------------------ */

  function drawRainSky(ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#050814');
    g.addColorStop(0.42, '#0a1224');
    g.addColorStop(0.7, '#0c1420');
    g.addColorStop(1, '#07090f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var haze = ctx.createRadialGradient(w * 0.72, h * 0.38, 10, w * 0.7, h * 0.42, h * 0.55);
    haze.addColorStop(0, 'rgba(30,90,120,0.22)');
    haze.addColorStop(1, 'rgba(8,12,20,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    var warm = ctx.createRadialGradient(w * 0.16, h * 0.42, 8, w * 0.18, h * 0.46, h * 0.4);
    warm.addColorStop(0, 'rgba(180,90,40,0.16)');
    warm.addColorStop(1, 'rgba(20,10,8,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
  }

  function drawRainSkyline(ctx, t, w, h) {
    var horizon = h * 0.60;
    var i;
    var x;
    var bw;
    var bh;
    var y;
    var wx;
    var wy;
    var cols;
    var rows;
    var flicker;
    var tone;

    ctx.fillStyle = '#070b12';
    ctx.beginPath();
    ctx.moveTo(0, horizon + 8);
    for (i = 0; i <= 28; i++) {
      x = (i / 28) * w;
      bh = h * (0.08 + hash1(i * 2.7) * 0.26);
      ctx.lineTo(x, horizon - bh);
    }
    ctx.lineTo(w, horizon + 8);
    ctx.closePath();
    ctx.fill();

    for (i = 0; i < 16; i++) {
      bw = w * (0.05 + hash1(i + 20) * 0.055);
      bh = h * (0.18 + hash1(i + 41) * 0.30);
      x = (i / 16) * w + hash1(i + 7) * 18 - 10;
      y = horizon - bh;
      tone = 8 + hash1(i) * 10;
      ctx.fillStyle = rgb(tone, tone + 4, tone + 12);
      ctx.fillRect(x, y, bw, bh + 6);
      ctx.fillStyle = 'rgba(20,40,60,0.35)';
      ctx.fillRect(x, y, 3, bh);
      cols = 3 + ((hash1(i + 9) * 2) | 0);
      rows = 6 + ((hash1(i + 11) * 8) | 0);
      for (wy = 0; wy < rows; wy++) {
        for (wx = 0; wx < cols; wx++) {
          if (hash2(i * 17 + wx, wy) < 0.42) continue;
          flicker = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.6 + hash1(i * 13 + wx) * 1.6) + hash1(i + wy) * 8));
          ctx.fillStyle = hash2(wx + i, wy) > 0.58
            ? 'rgba(255,186,110,' + (0.16 + 0.38 * flicker) + ')'
            : 'rgba(90,210,230,' + (0.10 + 0.30 * flicker) + ')';
          ctx.fillRect(
            x + 5 + wx * ((bw - 10) / cols),
            y + 10 + wy * ((bh - 18) / rows),
            Math.max(2, bw * 0.10),
            Math.max(2, bh * 0.028)
          );
        }
      }
    }

    var fog = ctx.createLinearGradient(0, horizon - h * 0.18, 0, horizon + h * 0.08);
    fog.addColorStop(0, 'rgba(10,16,28,0)');
    fog.addColorStop(1, 'rgba(8,12,20,0.55)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizon - h * 0.2, w, h * 0.3);
  }

  function drawNeonSign(ctx, x, y, ww, hh, hue, pulse, vertical) {
    var bloom = hsl(hue, 95, 55, 0.28 * pulse);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, x + ww * 0.5, y + hh * 0.5, Math.max(ww, hh) * 1.55, bloom, 'rgba(0,0,0,0)');
    ctx.restore();

    ctx.fillStyle = 'rgba(6,8,14,0.88)';
    ctx.fillRect(x, y, ww, hh);
    ctx.strokeStyle = hsl(hue, 85, 68, 0.45 + 0.4 * pulse);
    ctx.lineWidth = Math.max(2, Math.min(ww, hh) * 0.08);
    ctx.strokeRect(x + 2, y + 2, ww - 4, hh - 4);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hsl(hue, 90, 62, 0.75 + 0.2 * pulse);
    if (vertical) {
      ctx.fillRect(x + ww * 0.38, y + hh * 0.12, ww * 0.24, hh * 0.76);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.22 + 0.28 * pulse) + ')';
      ctx.fillRect(x + ww * 0.44, y + hh * 0.18, ww * 0.10, hh * 0.28);
    } else {
      ctx.fillRect(x + ww * 0.12, y + hh * 0.38, ww * 0.76, hh * 0.22);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.20 + 0.30 * pulse) + ')';
      ctx.fillRect(x + ww * 0.16, y + hh * 0.42, ww * 0.30, hh * 0.08);
    }
    ctx.restore();
  }

  function drawRainBokeh(ctx, t, w, h, count, y0, y1, scale, seed) {
    var i;
    var x;
    var y;
    var r;
    var hue;
    var a;
    var drift;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < count; i++) {
      drift = t * (6 + hash1(i + seed) * 16);
      x = fract(hash1(i * 1.7 + seed) + drift / w) * w;
      y = y0 + hash1(i * 2.3 + seed) * (y1 - y0) + Math.sin(t * 0.35 + i) * h * 0.01;
      r = (14 + hash1(i * 4.1 + seed) * 52) * scale;
      hue = hash1(i + 50 + seed) > 0.55 ? 186 + hash1(i + seed) * 22 : (hash1(i + 9 + seed) > 0.5 ? 318 : 28);
      a = 0.07 + hash1(i + 12 + seed) * 0.18;
      radialGlow(ctx, x, y, r, hsl(hue, 90, 62, a), hsl(hue, 90, 50, 0));
      radialGlow(ctx, x - r * 0.2, y - r * 0.18, r * 0.26, 'rgba(255,255,255,' + (a * 0.65) + ')', 'rgba(255,255,255,0)');
    }
    ctx.restore();
  }

  function drawWetStreet(ctx, t, w, h) {
    var y0 = h * 0.60;
    var g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, '#10161f');
    g.addColorStop(0.28, '#0b1018');
    g.addColorStop(1, '#06080d');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, h - y0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, w, h - y0);
    ctx.clip();
    ctx.globalAlpha = 0.42;
    ctx.translate(0, y0 * 2);
    ctx.scale(1, -1);
    drawRainBokeh(ctx, t * 0.9, w, h, 16, h * 0.18, h * 0.52, 0.9, 90);
    ctx.restore();

    var i;
    var rx;
    var smear;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 7; i++) {
      rx = w * (0.08 + hash1(i + 70) * 0.84);
      smear = ctx.createLinearGradient(rx, y0, rx, h);
      smear.addColorStop(0, hash1(i) > 0.5 ? 'rgba(40,210,230,0.16)' : 'rgba(255,140,70,0.12)');
      smear.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = smear;
      ctx.fillRect(rx, y0, 10 + hash1(i + 3) * 18, h - y0);
    }
    ctx.restore();

    var sheen = ctx.createLinearGradient(0, y0, w, h);
    sheen.addColorStop(0, 'rgba(40,180,210,0.00)');
    sheen.addColorStop(0.32 + 0.08 * Math.sin(t * 0.4), 'rgba(60,200,220,0.12)');
    sheen.addColorStop(0.68, 'rgba(255,140,80,0.07)');
    sheen.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, y0, w, h - y0);

    ctx.strokeStyle = 'rgba(180,220,240,0.07)';
    ctx.lineWidth = 1;
    for (i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + 10 + i * ((h - y0) / 14));
      ctx.bezierCurveTo(
        w * 0.3, y0 + 12 + i * ((h - y0) / 14) + Math.sin(t + i) * 2,
        w * 0.7, y0 + 8 + i * ((h - y0) / 14),
        w, y0 + 11 + i * ((h - y0) / 14)
      );
      ctx.stroke();
    }
  }

  function drawRainStreaks(ctx, t, w, h) {
    var i;
    var x;
    var y;
    var len;
    var spd;
    ctx.save();
    ctx.strokeStyle = 'rgba(200,226,245,0.38)';
    ctx.lineCap = 'round';
    for (i = 0; i < 180; i++) {
      spd = 260 + hash1(i + 5) * 320;
      x = fract(hash1(i * 1.31) + t * 0.035) * (w + 50) - 25;
      y = fract(hash1(i * 2.17) + t * spd / h) * (h + 50) - 25;
      len = 12 + hash1(i + 8) * 26;
      ctx.globalAlpha = 0.16 + hash1(i + 3) * 0.34;
      ctx.lineWidth = 0.8 + hash1(i + 6) * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4.2, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLensDrops(ctx, t, w, h) {
    var i;
    var x;
    var y;
    var r;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 18; i++) {
      x = fract(hash1(i + 200) + t * (0.010 + hash1(i) * 0.018)) * w;
      y = fract(hash1(i + 240) + t * (0.007 + hash1(i + 2) * 0.016)) * h;
      r = 7 + hash1(i + 11) * 18;
      radialGlow(ctx, x, y, r * 2.4, 'rgba(180,230,255,0.12)', 'rgba(180,230,255,0)');
      ctx.strokeStyle = 'rgba(220,240,255,0.32)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.40)';
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.22, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function pathHead(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx - 0.102 * s, cy - 0.018 * s);
    ctx.bezierCurveTo(cx - 0.122 * s, cy - 0.092 * s, cx - 0.070 * s, cy - 0.150 * s, cx - 0.006 * s, cy - 0.154 * s);
    ctx.bezierCurveTo(cx + 0.052 * s, cy - 0.158 * s, cx + 0.092 * s, cy - 0.118 * s, cx + 0.098 * s, cy - 0.058 * s);
    ctx.bezierCurveTo(cx + 0.104 * s, cy - 0.022 * s, cx + 0.128 * s, cy - 0.006 * s, cx + 0.148 * s, cy + 0.014 * s);
    ctx.bezierCurveTo(cx + 0.128 * s, cy + 0.034 * s, cx + 0.100 * s, cy + 0.038 * s, cx + 0.094 * s, cy + 0.056 * s);
    ctx.bezierCurveTo(cx + 0.104 * s, cy + 0.086 * s, cx + 0.074 * s, cy + 0.124 * s, cx + 0.026 * s, cy + 0.140 * s);
    ctx.bezierCurveTo(cx - 0.024 * s, cy + 0.152 * s, cx - 0.074 * s, cy + 0.122 * s, cx - 0.098 * s, cy + 0.070 * s);
    ctx.bezierCurveTo(cx - 0.118 * s, cy + 0.024 * s, cx - 0.114 * s, cy - 0.002 * s, cx - 0.102 * s, cy - 0.018 * s);
    ctx.closePath();
  }

  function pathHair(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx - 0.132 * s, cy + 0.040 * s);
    ctx.bezierCurveTo(cx - 0.176 * s, cy - 0.050 * s, cx - 0.136 * s, cy - 0.196 * s, cx - 0.016 * s, cy - 0.210 * s);
    ctx.bezierCurveTo(cx + 0.086 * s, cy - 0.222 * s, cx + 0.158 * s, cy - 0.154 * s, cx + 0.142 * s, cy - 0.052 * s);
    ctx.bezierCurveTo(cx + 0.160 * s, cy + 0.006 * s, cx + 0.126 * s, cy + 0.048 * s, cx + 0.092 * s, cy + 0.010 * s);
    ctx.bezierCurveTo(cx + 0.118 * s, cy - 0.070 * s, cx + 0.070 * s, cy - 0.118 * s, cx + 0.018 * s, cy - 0.108 * s);
    ctx.bezierCurveTo(cx - 0.020 * s, cy - 0.078 * s, cx - 0.070 * s, cy - 0.086 * s, cx - 0.108 * s, cy - 0.052 * s);
    ctx.bezierCurveTo(cx - 0.136 * s, cy - 0.028 * s, cx - 0.140 * s, cy + 0.010 * s, cx - 0.132 * s, cy + 0.040 * s);
    ctx.closePath();
  }

  function pathBust(ctx, cx, cy, s, h) {
    ctx.beginPath();
    ctx.moveTo(cx - 0.38 * s, h + 4);
    ctx.bezierCurveTo(cx - 0.36 * s, cy + 0.34 * s, cx - 0.24 * s, cy + 0.22 * s, cx - 0.10 * s, cy + 0.195 * s);
    ctx.quadraticCurveTo(cx + 0.00 * s, cy + 0.168 * s, cx + 0.08 * s, cy + 0.198 * s);
    ctx.bezierCurveTo(cx + 0.22 * s, cy + 0.23 * s, cx + 0.34 * s, cy + 0.36 * s, cx + 0.40 * s, h + 4);
    ctx.closePath();
  }

  function drawPortrait(ctx, t, w, h) {
    var s = Math.min(w, h) * 1.16;
    var cx = w * 0.395;
    var cy = h * 0.34;
    var keyPulse = 0.92 + 0.08 * Math.sin(t * 0.7);
    var rimPulse = 0.86 + 0.14 * Math.sin(t * 1.15 + 0.6);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, cx + 0.18 * s, cy - 0.02 * s, 0.34 * s, 'rgba(40,210,230,' + (0.20 * rimPulse) + ')', 'rgba(40,210,230,0)');
    radialGlow(ctx, cx - 0.22 * s, cy - 0.04 * s, 0.36 * s, 'rgba(255,160,100,' + (0.16 * keyPulse) + ')', 'rgba(255,160,100,0)');
    ctx.restore();

    pathBust(ctx, cx, cy, s, h);
    var coat = ctx.createLinearGradient(cx - 0.3 * s, cy, cx + 0.3 * s, h);
    coat.addColorStop(0, '#241c1e');
    coat.addColorStop(0.4, '#101218');
    coat.addColorStop(1, '#141820');
    ctx.fillStyle = coat;
    ctx.fill();

    ctx.save();
    pathBust(ctx, cx, cy, s, h);
    ctx.clip();
    var coatKey = ctx.createRadialGradient(cx - 0.14 * s, cy + 0.26 * s, 4, cx - 0.02 * s, cy + 0.36 * s, 0.32 * s);
    coatKey.addColorStop(0, 'rgba(210,140,90,' + (0.24 * keyPulse) + ')');
    coatKey.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coatKey;
    ctx.fillRect(cx - 0.42 * s, cy + 0.14 * s, 0.84 * s, h);
    var coatRim = ctx.createLinearGradient(cx + 0.04 * s, cy, cx + 0.40 * s, cy);
    coatRim.addColorStop(0, 'rgba(0,0,0,0)');
    coatRim.addColorStop(1, 'rgba(50,210,230,' + (0.34 * rimPulse) + ')');
    ctx.fillStyle = coatRim;
    ctx.fillRect(cx, cy + 0.16 * s, 0.44 * s, h);
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(cx - 0.118 * s, cy + 0.168 * s);
    ctx.quadraticCurveTo(cx - 0.02 * s, cy + 0.148 * s, cx + 0.090 * s, cy + 0.176 * s);
    ctx.lineTo(cx + 0.070 * s, cy + 0.230 * s);
    ctx.quadraticCurveTo(cx - 0.01 * s, cy + 0.210 * s, cx - 0.096 * s, cy + 0.226 * s);
    ctx.closePath();
    ctx.fillStyle = '#1a1416';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx - 0.046 * s, cy + 0.118 * s);
    ctx.lineTo(cx + 0.040 * s, cy + 0.126 * s);
    ctx.lineTo(cx + 0.056 * s, cy + 0.206 * s);
    ctx.lineTo(cx - 0.062 * s, cy + 0.202 * s);
    ctx.closePath();
    ctx.fillStyle = '#7a4c40';
    ctx.fill();
    ctx.save();
    ctx.clip();
    var neckG = ctx.createLinearGradient(cx - 0.06 * s, cy, cx + 0.06 * s, cy);
    neckG.addColorStop(0, 'rgba(236,172,132,' + (0.55 * keyPulse) + ')');
    neckG.addColorStop(0.55, 'rgba(110,64,54,0.28)');
    neckG.addColorStop(1, 'rgba(30,70,84,0.45)');
    ctx.fillStyle = neckG;
    ctx.fillRect(cx - 0.08 * s, cy + 0.11 * s, 0.18 * s, 0.12 * s);
    ctx.restore();

    pathHair(ctx, cx, cy, s);
    ctx.fillStyle = '#2a1c20';
    ctx.fill();

    ctx.fillStyle = '#8a5648';
    ctx.beginPath();
    ctx.ellipse(cx - 0.112 * s, cy + 0.022 * s, 0.020 * s, 0.036 * s, 0.20, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,150,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    pathHead(ctx, cx, cy, s);
    ctx.fillStyle = '#8a5648';
    ctx.fill();

    ctx.save();
    pathHead(ctx, cx, cy, s);
    ctx.clip();

    var base = ctx.createLinearGradient(cx - 0.13 * s, cy, cx + 0.15 * s, cy);
    base.addColorStop(0, '#d09074');
    base.addColorStop(0.34, '#b4745c');
    base.addColorStop(0.68, '#6e4038');
    base.addColorStop(1, '#2e2228');
    ctx.fillStyle = base;
    ctx.fillRect(cx - 0.18 * s, cy - 0.18 * s, 0.38 * s, 0.38 * s);

    var key = ctx.createRadialGradient(
      cx - 0.052 * s, cy - 0.020 * s, 0.01 * s,
      cx - 0.02 * s, cy + 0.02 * s, 0.16 * s
    );
    key.addColorStop(0, 'rgba(255,214,172,' + (0.88 * keyPulse) + ')');
    key.addColorStop(0.40, 'rgba(236,158,118,' + (0.42 * keyPulse) + ')');
    key.addColorStop(1, 'rgba(80,40,30,0)');
    ctx.fillStyle = key;
    ctx.fillRect(cx - 0.18 * s, cy - 0.18 * s, 0.38 * s, 0.38 * s);

    var cheek = ctx.createRadialGradient(cx - 0.034 * s, cy + 0.042 * s, 2, cx - 0.034 * s, cy + 0.042 * s, 0.060 * s);
    cheek.addColorStop(0, 'rgba(220,112,90,0.32)');
    cheek.addColorStop(1, 'rgba(220,112,90,0)');
    ctx.fillStyle = cheek;
    ctx.fillRect(cx - 0.13 * s, cy - 0.02 * s, 0.18 * s, 0.13 * s);

    var shadow = ctx.createLinearGradient(cx + 0.01 * s, cy, cx + 0.15 * s, cy);
    shadow.addColorStop(0, 'rgba(16,14,22,0)');
    shadow.addColorStop(1, 'rgba(12,10,18,0.62)');
    ctx.fillStyle = shadow;
    ctx.fillRect(cx + 0.01 * s, cy - 0.16 * s, 0.18 * s, 0.34 * s);

    ctx.fillStyle = 'rgba(36,20,18,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - 0.040 * s, cy - 0.016 * s, 0.024 * s, 0.011 * s, -0.18, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 0.040 * s, cy - 0.020 * s, 0.016 * s, 0.008 * s, 0.16, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(28,18,16,0.92)';
    ctx.beginPath();
    ctx.ellipse(cx - 0.038 * s, cy - 0.015 * s, 0.009 * s, 0.007 * s, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 0.039 * s, cy - 0.019 * s, 0.006 * s, 0.005 * s, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,210,0.55)';
    ctx.beginPath();
    ctx.arc(cx - 0.035 * s, cy - 0.017 * s, 0.0024 * s, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(62,34,30,0.70)';
    ctx.lineWidth = Math.max(1.6, s * 0.0045);
    ctx.beginPath();
    ctx.moveTo(cx - 0.060 * s, cy - 0.038 * s);
    ctx.quadraticCurveTo(cx - 0.038 * s, cy - 0.048 * s, cx - 0.014 * s, cy - 0.036 * s);
    ctx.moveTo(cx + 0.024 * s, cy - 0.040 * s);
    ctx.quadraticCurveTo(cx + 0.042 * s, cy - 0.048 * s, cx + 0.058 * s, cy - 0.036 * s);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,198,166,0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + 0.092 * s, cy + 0.008 * s, 0.012 * s, 0.030 * s, 0.28, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,24,22,0.40)';
    ctx.beginPath();
    ctx.ellipse(cx + 0.100 * s, cy + 0.048 * s, 0.018 * s, 0.009 * s, 0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,40,36,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + 0.108 * s, cy + 0.040 * s, 0.006 * s, 0.004 * s, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(162,76,74,0.78)';
    ctx.beginPath();
    ctx.ellipse(cx + 0.034 * s, cy + 0.086 * s, 0.034 * s, 0.012 * s, 0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(92,40,42,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx + 0.034 * s, cy + 0.092 * s, 0.028 * s, 0.006 * s, 0.12, 0, TAU);
    ctx.fill();

    var rimFace = ctx.createLinearGradient(cx + 0.05 * s, cy, cx + 0.16 * s, cy);
    rimFace.addColorStop(0, 'rgba(0,0,0,0)');
    rimFace.addColorStop(1, 'rgba(80,230,245,' + (0.38 * rimPulse) + ')');
    ctx.fillStyle = rimFace;
    ctx.fillRect(cx + 0.05 * s, cy - 0.16 * s, 0.14 * s, 0.34 * s);
    ctx.restore();

    ctx.save();
    pathHair(ctx, cx, cy, s);
    ctx.clip();
    ctx.fillStyle = '#2a1c20';
    ctx.fillRect(cx - 0.20 * s, cy - 0.24 * s, 0.40 * s, 0.158 * s);
    ctx.restore();

    ctx.save();
    pathHair(ctx, cx, cy, s);
    ctx.clip();
    var hairKey = ctx.createRadialGradient(cx - 0.06 * s, cy - 0.15 * s, 2, cx - 0.01 * s, cy - 0.08 * s, 0.18 * s);
    hairKey.addColorStop(0, 'rgba(196,124,88,0.30)');
    hairKey.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hairKey;
    ctx.fillRect(cx - 0.20 * s, cy - 0.24 * s, 0.40 * s, 0.30 * s);
    var hairRim = ctx.createLinearGradient(cx + 0.02 * s, cy, cx + 0.16 * s, cy);
    hairRim.addColorStop(0, 'rgba(0,0,0,0)');
    hairRim.addColorStop(1, 'rgba(70,220,240,' + (0.42 * rimPulse) + ')');
    ctx.fillStyle = hairRim;
    ctx.fillRect(cx, cy - 0.22 * s, 0.20 * s, 0.30 * s);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(90,230,245,' + (0.28 * rimPulse) + ')';
    ctx.lineWidth = Math.max(1.8, s * 0.0045);
    ctx.beginPath();
    ctx.moveTo(cx + 0.096 * s, cy - 0.070 * s);
    ctx.bezierCurveTo(cx + 0.118 * s, cy - 0.010 * s, cx + 0.150 * s, cy + 0.010 * s, cx + 0.132 * s, cy + 0.050 * s);
    ctx.bezierCurveTo(cx + 0.110 * s, cy + 0.100 * s, cx + 0.070 * s, cy + 0.132 * s, cx + 0.030 * s, cy + 0.142 * s);
    ctx.stroke();
    ctx.restore();
  }

  function drawRain(ctx, t, w, h) {
    var pulseA = 0.70 + 0.30 * (0.5 + 0.5 * Math.sin(t * 1.7));
    var pulseB = 0.66 + 0.34 * (0.5 + 0.5 * Math.sin(t * 2.3 + 1.2));
    var pulseC = 0.74 + 0.26 * (0.5 + 0.5 * Math.sin(t * 1.1 + 0.4));

    drawRainSky(ctx, w, h);
    drawRainSkyline(ctx, t, w, h);
    drawRainBokeh(ctx, t, w, h, 34, h * 0.06, h * 0.58, 1.05, 1);

    drawNeonSign(ctx, w * 0.60, h * 0.14, w * 0.18, h * 0.065, 188, pulseA, false);
    drawNeonSign(ctx, w * 0.80, h * 0.26, w * 0.13, h * 0.052, 318, pulseB, false);
    drawNeonSign(ctx, w * 0.06, h * 0.20, w * 0.11, h * 0.048, 28, pulseC, false);
    drawNeonSign(ctx, w * 0.72, h * 0.34, w * 0.045, h * 0.16, 168, pulseA * 0.92, true);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, w * 0.12, h * 0.46, h * 0.24, 'rgba(255,150,80,0.18)', 'rgba(255,150,80,0)');
    radialGlow(ctx, w * 0.84, h * 0.32, h * 0.30, 'rgba(40,210,230,0.20)', 'rgba(40,210,230,0)');
    ctx.restore();

    drawWetStreet(ctx, t, w, h);
    drawPortrait(ctx, t, w, h);
    drawRainStreaks(ctx, t, w, h);
    drawLensDrops(ctx, t, w, h);
    overlayNoise(ctx, w, h, 0.12, Math.sin(t * 0.7) * 2, Math.cos(t * 0.5) * 2);
    vignette(ctx, w, h, 0.66);

    var lift = ctx.createLinearGradient(0, h * 0.72, 0, h);
    lift.addColorStop(0, 'rgba(0,0,0,0)');
    lift.addColorStop(1, 'rgba(4,6,10,0.30)');
    ctx.fillStyle = lift;
    ctx.fillRect(0, 0, w, h);
  }

  /* ------------------------------------------------------------------ */
  /* Golden hour desert highway                                          */
  /* ------------------------------------------------------------------ */

  function drawDesertSky(ctx, t, w, h, sunX, sunY) {
    var g = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    g.addColorStop(0, '#171f54');
    g.addColorStop(0.26, '#3a3274');
    g.addColorStop(0.50, '#8a4a78');
    g.addColorStop(0.72, '#e07858');
    g.addColorStop(1, '#f0b06a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var i;
    var cx;
    var cy;
    var rw;
    ctx.save();
    ctx.globalAlpha = 0.30;
    for (i = 0; i < 8; i++) {
      cx = fract(hash1(i + 3) + t * (0.007 + hash1(i) * 0.01)) * (w + 90) - 45;
      cy = h * (0.09 + hash1(i + 8) * 0.22);
      rw = w * (0.11 + hash1(i + 4) * 0.18);
      ctx.fillStyle = i % 2 ? 'rgba(255,214,186,0.58)' : 'rgba(186,164,214,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, h * (0.016 + hash1(i) * 0.016), 0.08 * Math.sin(t * 0.2 + i), 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + rw * 0.38, cy + 5, rw * 0.52, h * 0.013, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bloomR = h * (0.46 + 0.035 * Math.sin(t * 0.55));
    radialGlow(ctx, sunX, sunY, bloomR, 'rgba(255,210,120,0.58)', 'rgba(255,160,60,0)');
    radialGlow(ctx, sunX, sunY, h * 0.20, 'rgba(255,240,200,0.72)', 'rgba(255,200,100,0)');
    radialGlow(ctx, sunX, sunY, h * 0.08, 'rgba(255,255,245,0.96)', 'rgba(255,230,180,0)');
    ctx.fillStyle = '#fff8e8';
    ctx.beginPath();
    ctx.arc(sunX, sunY, h * 0.040, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.90)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, h * 0.022, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawDuneLayer(ctx, w, h, y, amp, c0, c1, seed, t, shadow) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, y + Math.sin(seed) * amp * 0.2);
    ctx.bezierCurveTo(w * 0.12, y - amp * 0.9, w * 0.22, y + amp * 0.35, w * 0.36, y - amp * 0.15);
    ctx.bezierCurveTo(w * 0.48, y - amp * 0.7, w * 0.58, y + amp * 0.45, w * 0.72, y - amp * 0.25);
    ctx.bezierCurveTo(w * 0.84, y - amp * 0.85, w * 0.92, y + amp * 0.2, w, y - amp * 0.05 + Math.sin(t * 0.12 + seed) * 2);
    ctx.lineTo(w, h);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, y - amp, 0, y + amp * 3.2);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.moveTo(0, y + amp * 0.4);
    ctx.bezierCurveTo(w * 0.3, y + amp * 1.4, w * 0.55, y + amp * 0.2, w, y + amp * 0.8);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.restore();
  }

  function drawHighway(ctx, t, w, h, sunX) {
    var vpX = w * 0.50;
    var vpY = h * 0.505;
    var roadL = w * 0.16;
    var roadR = w * 0.84;
    var shimmer = Math.sin(t * 2.4) * 4.2;

    ctx.beginPath();
    ctx.moveTo(roadL, h);
    ctx.lineTo(vpX - 7 + shimmer * 0.15, vpY);
    ctx.lineTo(vpX + 7 + shimmer * 0.15, vpY);
    ctx.lineTo(roadR, h);
    ctx.closePath();
    var asphalt = ctx.createLinearGradient(0, vpY, 0, h);
    asphalt.addColorStop(0, '#6e5648');
    asphalt.addColorStop(0.22, '#3c342e');
    asphalt.addColorStop(1, '#1a1614');
    ctx.fillStyle = asphalt;
    ctx.fill();

    ctx.save();
    ctx.clip();
    var bounce = ctx.createLinearGradient(sunX, vpY, w * 0.38, h);
    bounce.addColorStop(0, 'rgba(255,190,110,0.32)');
    bounce.addColorStop(0.4, 'rgba(180,90,40,0.10)');
    bounce.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bounce;
    ctx.fillRect(0, vpY, w, h - vpY);

    var i;
    var p;
    var y;
    var half;
    ctx.strokeStyle = 'rgba(236,214,164,0.62)';
    for (i = 0; i < 16; i++) {
      p = (i + fract(t * 0.32)) / 16;
      y = lerp(vpY + 6, h, p * p);
      half = lerp(3, w * 0.011, p);
      ctx.globalAlpha = 0.22 + p * 0.65;
      ctx.beginPath();
      ctx.moveTo(vpX + shimmer * (1 - p), y);
      ctx.lineTo(vpX + shimmer * (1 - p), y + lerp(5, 30, p));
      ctx.lineWidth = half;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(220,200,170,0.30)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(roadL + 12, h);
    ctx.lineTo(vpX - 9, vpY);
    ctx.moveTo(roadR - 12, h);
    ctx.lineTo(vpX + 9, vpY);
    ctx.stroke();

    for (i = 0; i < 14; i++) {
      y = vpY + 6 + i * 8 + Math.sin(t * 3.2 + i * 0.85) * 2.1;
      ctx.fillStyle = 'rgba(255,210,150,' + (0.03 + 0.025 * Math.sin(t * 2 + i)) + ')';
      ctx.fillRect(0, y, w, 3.2);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(40,24,16,0.40)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(roadL, h);
    ctx.lineTo(vpX - 7, vpY);
    ctx.moveTo(roadR, h);
    ctx.lineTo(vpX + 7, vpY);
    ctx.stroke();
  }

  function drawDust(ctx, t, w, h) {
    var i;
    var x;
    var y;
    var r;
    ctx.save();
    for (i = 0; i < 70; i++) {
      x = fract(hash1(i + 30) + t * (0.018 + hash1(i) * 0.045)) * w;
      y = h * (0.46 + hash1(i + 9) * 0.48) + Math.sin(t * 0.8 + i) * 7;
      r = 0.8 + hash1(i + 4) * 2.4;
      ctx.fillStyle = 'rgba(255,214,160,' + (0.10 + hash1(i + 2) * 0.18) + ')';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDesert(ctx, t, w, h) {
    var sunX = w * 0.70;
    var sunY = h * 0.395 + Math.sin(t * 0.25) * 2;
    fillAll(ctx, w, h, '#171f54');
    drawDesertSky(ctx, t, w, h, sunX, sunY);

    ctx.fillStyle = 'rgba(86,48,68,0.38)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.50);
    ctx.lineTo(w * 0.16, h * 0.455);
    ctx.lineTo(w * 0.30, h * 0.492);
    ctx.lineTo(w * 0.46, h * 0.468);
    ctx.lineTo(w * 0.64, h * 0.498);
    ctx.lineTo(w, h * 0.472);
    ctx.lineTo(w, h * 0.54);
    ctx.lineTo(0, h * 0.54);
    ctx.fill();

    drawDuneLayer(ctx, w, h, h * 0.50, 22 * (h / 720), '#d09252', '#8a4e2c', 1.2, t, 'rgba(70,28,14,0.18)');
    drawDuneLayer(ctx, w, h, h * 0.57, 30 * (h / 720), '#dc9a52', '#7a3e22', 2.5, t, 'rgba(60,24,12,0.22)');
    drawDuneLayer(ctx, w, h, h * 0.66, 38 * (h / 720), '#e0a05a', '#6a321c', 3.9, t, 'rgba(50,20,10,0.26)');
    drawDuneLayer(ctx, w, h, h * 0.76, 46 * (h / 720), '#c47a3c', '#4a2414', 5.2, t, 'rgba(36,14,8,0.30)');

    drawHighway(ctx, t, w, h, sunX);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, sunX, sunY, h * 0.58, 'rgba(255,170,80,0.14)', 'rgba(255,170,80,0)');
    ctx.restore();

    var haze = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.58);
    haze.addColorStop(0, 'rgba(255,190,130,0)');
    haze.addColorStop(0.5, 'rgba(255,180,120,' + (0.12 + 0.05 * Math.sin(t * 0.9)) + ')');
    haze.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.43, w, h * 0.18);

    drawDust(ctx, t, w, h);
    overlayNoise(ctx, w, h, 0.07, 0, 0);
    vignette(ctx, w, h, 0.46);

    var ground = ctx.createLinearGradient(0, h * 0.82, 0, h);
    ground.addColorStop(0, 'rgba(40,16,8,0)');
    ground.addColorStop(1, 'rgba(30,12,6,0.32)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
  }

  /* ------------------------------------------------------------------ */
  /* Cyber warm/cool interior window                                     */
  /* ------------------------------------------------------------------ */

  function drawCityExterior(ctx, t, w, h, wx, wy, ww, wh) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(wx, wy, ww, wh);
    ctx.clip();

    var sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, '#071226');
    sky.addColorStop(0.55, '#0e2a4c');
    sky.addColorStop(1, '#16385c');
    ctx.fillStyle = sky;
    ctx.fillRect(wx, wy, ww, wh);

    radialGlow(ctx, wx + ww * 0.74, wy + wh * 0.20, wh * 0.30, 'rgba(150,186,230,0.24)', 'rgba(150,186,230,0)');
    ctx.fillStyle = 'rgba(214,228,245,0.72)';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.74, wy + wh * 0.18, wh * 0.042, 0, TAU);
    ctx.fill();

    var i;
    var bx;
    var bw;
    var bh;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 22; i++) {
      radialGlow(
        ctx,
        wx + hash1(i + 4) * ww,
        wy + wh * (0.35 + hash1(i + 9) * 0.5),
        10 + hash1(i) * 22,
        hash1(i + 2) > 0.5 ? 'rgba(255,190,110,0.16)' : 'rgba(80,190,230,0.14)',
        'rgba(0,0,0,0)'
      );
    }
    ctx.restore();

    for (i = 0; i < 10; i++) {
      bw = ww * (0.08 + hash1(i + 4) * 0.09);
      bh = wh * (0.30 + hash1(i + 9) * 0.48);
      bx = wx + hash1(i + 2) * (ww - bw);
      ctx.fillStyle = rgb(8 + hash1(i) * 10, 16 + hash1(i + 1) * 14, 34 + hash1(i + 3) * 18);
      ctx.fillRect(bx, wy + wh - bh, bw, bh);
    }

    var wyi;
    var wxi;
    var flick;
    for (i = 0; i < 10; i++) {
      bw = ww * (0.08 + hash1(i + 4) * 0.09);
      bh = wh * (0.30 + hash1(i + 9) * 0.48);
      bx = wx + hash1(i + 2) * (ww - bw);
      for (wyi = 0; wyi < 7; wyi++) {
        for (wxi = 0; wxi < 3; wxi++) {
          if (hash2(i * 9 + wxi, wyi) < 0.42) continue;
          flick = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.1 + hash1(i + wxi) * 2.2) + wyi + i));
          ctx.fillStyle = hash2(wxi, i + wyi) > 0.5
            ? 'rgba(255,196,120,' + (0.22 * flick) + ')'
            : 'rgba(90,200,230,' + (0.20 * flick) + ')';
          ctx.fillRect(
            bx + 4 + wxi * (bw / 3.3),
            wy + wh - bh + 8 + wyi * (bh / 8.2),
            Math.max(2, bw * 0.14),
            Math.max(2, bh * 0.045)
          );
        }
      }
    }

    var haze = ctx.createLinearGradient(0, wy, 0, wy + wh);
    haze.addColorStop(0, 'rgba(20,50,90,0.08)');
    haze.addColorStop(1, 'rgba(10,24,48,0.28)');
    ctx.fillStyle = haze;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.restore();
  }

  function drawWindowFrame(ctx, wx, wy, ww, wh) {
    var cols = 3;
    var rows = 2;
    var i;
    ctx.strokeStyle = '#14100c';
    ctx.lineWidth = Math.max(10, ww * 0.020);
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.lineWidth = Math.max(6, ww * 0.013);
    for (i = 1; i < cols; i++) {
      ctx.beginPath();
      ctx.moveTo(wx + (ww * i) / cols, wy);
      ctx.lineTo(wx + (ww * i) / cols, wy + wh);
      ctx.stroke();
    }
    for (i = 1; i < rows; i++) {
      ctx.beginPath();
      ctx.moveTo(wx, wy + (wh * i) / rows);
      ctx.lineTo(wx + ww, wy + (wh * i) / rows);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,230,190,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx + 4, wy + 4, ww - 8, wh - 8);
  }

  function drawLightShafts(ctx, t, w, h, wx, wy, ww, wh) {
    var pulse = 0.82 + 0.18 * Math.sin(t * 0.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var i;
    var x0;
    var x1;
    for (i = 0; i < 3; i++) {
      x0 = wx + ww * (0.06 + i * 0.31);
      x1 = wx + ww * (0.28 + i * 0.31);
      ctx.beginPath();
      ctx.moveTo(x0, wy + wh);
      ctx.lineTo(x1, wy + wh);
      ctx.lineTo(x1 + w * 0.12, h * 0.94);
      ctx.lineTo(x0 - w * 0.05, h * 0.94);
      ctx.closePath();
      var g = ctx.createLinearGradient(0, wy + wh, 0, h * 0.94);
      g.addColorStop(0, 'rgba(190,220,255,' + (0.34 * pulse) + ')');
      g.addColorStop(0.40, 'rgba(255,196,130,' + (0.18 * pulse) + ')');
      g.addColorStop(1, 'rgba(255,180,100,0)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCurtain(ctx, t, wx, wy, ww, wh) {
    var i;
    var x;
    var sway;
    ctx.save();
    ctx.beginPath();
    ctx.rect(wx - ww * 0.10, wy - 10, ww * 0.30, wh + 20);
    ctx.clip();
    for (i = 0; i < 12; i++) {
      sway = Math.sin(t * 0.85 + i * 0.5) * 7;
      x = wx - ww * 0.08 + i * (ww * 0.024);
      var g = ctx.createLinearGradient(x, wy, x + 20, wy);
      g.addColorStop(0, 'rgba(70,28,26,0.18)');
      g.addColorStop(0.5, 'rgba(168,78,58,' + (0.34 + 0.10 * Math.sin(t + i)) + ')');
      g.addColorStop(1, 'rgba(36,16,14,0.42)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x + sway, wy - 8);
      ctx.quadraticCurveTo(x + 12 + sway * 0.4, wy + wh * 0.5, x + sway * 0.6, wy + wh + 10);
      ctx.lineTo(x + 18 + sway * 0.6, wy + wh + 10);
      ctx.quadraticCurveTo(x + 24 + sway * 0.4, wy + wh * 0.5, x + 18 + sway, wy - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWoodTable(ctx, w, h) {
    var y0 = h * 0.62;
    var g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, '#9a5c30');
    g.addColorStop(0.16, '#734422');
    g.addColorStop(1, '#3a2212');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, h - y0);

    var i;
    ctx.save();
    ctx.globalAlpha = 0.20;
    ctx.strokeStyle = '#2a160c';
    ctx.lineWidth = 1.3;
    for (i = 0; i < 20; i++) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + 10 + i * ((h - y0) / 20));
      ctx.bezierCurveTo(
        w * 0.3, y0 + 8 + i * ((h - y0) / 20) + Math.sin(i) * 3,
        w * 0.7, y0 + 14 + i * ((h - y0) / 20),
        w, y0 + 10 + i * ((h - y0) / 20)
      );
      ctx.stroke();
    }
    ctx.restore();

    var lit = ctx.createLinearGradient(w * 0.32, y0, w * 0.82, h);
    lit.addColorStop(0, 'rgba(255,210,150,0.18)');
    lit.addColorStop(0.5, 'rgba(80,140,200,0.08)');
    lit.addColorStop(1, 'rgba(0,0,0,0.20)');
    ctx.fillStyle = lit;
    ctx.fillRect(0, y0, w, h - y0);

    ctx.fillStyle = 'rgba(16,8,4,0.40)';
    ctx.fillRect(0, y0, w, 7);
  }

  function drawCup(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(16,8,6,0.40)';
    ctx.beginPath();
    ctx.ellipse(x, y + s * 0.44, s * 0.30, s * 0.08, 0, 0, TAU);
    ctx.fill();
    var g = ctx.createLinearGradient(x - s * 0.22, y, x + s * 0.22, y);
    g.addColorStop(0, '#d8c8b4');
    g.addColorStop(0.38, '#f4eee6');
    g.addColorStop(1, '#7e7064');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.20, y);
    ctx.lineTo(x - s * 0.16, y + s * 0.38);
    ctx.quadraticCurveTo(x, y + s * 0.47, x + s * 0.16, y + s * 0.38);
    ctx.lineTo(x + s * 0.20, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2418';
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.20, s * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#d4c8ba';
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.arc(x + s * 0.22, y + s * 0.16, s * 0.12, -0.9, 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fillRect(x - s * 0.12, y + s * 0.08, s * 0.04, s * 0.22);
  }

  function drawBook(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(10,6,4,0.32)';
    ctx.fillRect(x + 5, y + 7, s * 0.74, s * 0.16);
    ctx.fillStyle = '#6e2632';
    ctx.fillRect(x, y, s * 0.74, s * 0.15);
    ctx.fillStyle = '#eadcc8';
    ctx.fillRect(x + 5, y + 3, s * 0.65, s * 0.09);
    ctx.fillStyle = '#3c1820';
    ctx.fillRect(x, y, s * 0.06, s * 0.15);
    ctx.fillStyle = '#8c3242';
    ctx.fillRect(x + 2, y - s * 0.05, s * 0.72, s * 0.06);
  }

  function drawPlant(ctx, t, x, y, s) {
    ctx.fillStyle = 'rgba(12,6,4,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + s * 0.30, s * 0.20, s * 0.05, 0, 0, TAU);
    ctx.fill();
    var pot = ctx.createLinearGradient(x - s * 0.16, y, x + s * 0.16, y);
    pot.addColorStop(0, '#a05834');
    pot.addColorStop(0.5, '#c47244');
    pot.addColorStop(1, '#6a3420');
    ctx.fillStyle = pot;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.16, y);
    ctx.lineTo(x - s * 0.12, y + s * 0.28);
    ctx.lineTo(x + s * 0.12, y + s * 0.28);
    ctx.lineTo(x + s * 0.16, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a301c';
    ctx.fillRect(x - s * 0.17, y - s * 0.03, s * 0.34, s * 0.05);

    var i;
    var ang;
    var sway;
    var lx;
    var ly;
    for (i = 0; i < 7; i++) {
      sway = Math.sin(t * 0.8 + i) * 0.10;
      ang = -1.55 + i * 0.42 + sway;
      lx = x + Math.cos(ang) * s * 0.16;
      ly = y - s * 0.04 + Math.sin(ang) * s * 0.18;
      ctx.fillStyle = i % 2 ? '#3f8e4c' : '#2c6a38';
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.01);
      ctx.quadraticCurveTo(lx + Math.cos(ang + 1.2) * s * 0.08, ly, lx + Math.cos(ang) * s * 0.16, ly + Math.sin(ang) * s * 0.16);
      ctx.quadraticCurveTo(lx + Math.cos(ang - 1.2) * s * 0.08, ly, x, y - s * 0.01);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(18,46,22,0.40)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(lx + Math.cos(ang) * s * 0.14, ly + Math.sin(ang) * s * 0.14);
      ctx.stroke();
    }
  }

  function drawDustMotes(ctx, t, w, h, wx, wy, ww, wh) {
    var i;
    var x;
    var y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 56; i++) {
      x = wx + hash1(i + 5) * ww + Math.sin(t * 0.4 + i) * 12;
      y = wy + wh * 0.15 + fract(hash1(i + 17) + t * (0.028 + hash1(i) * 0.04)) * (h * 0.72 - wy);
      ctx.fillStyle = 'rgba(255,230,190,' + (0.16 + hash1(i) * 0.28) + ')';
      ctx.beginPath();
      ctx.arc(x, y, 0.9 + hash1(i + 3) * 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawInterior(ctx, t, w, h) {
    var wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, '#120e0c');
    wall.addColorStop(0.55, '#1c1612');
    wall.addColorStop(1, '#140e0c');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    var leftWall = ctx.createLinearGradient(0, 0, w * 0.30, 0);
    leftWall.addColorStop(0, 'rgba(48,24,16,0.50)');
    leftWall.addColorStop(1, 'rgba(48,24,16,0)');
    ctx.fillStyle = leftWall;
    ctx.fillRect(0, 0, w * 0.32, h);

    var wx = w * 0.33;
    var wy = h * 0.07;
    var ww = w * 0.58;
    var wh = h * 0.51;

    ctx.fillStyle = '#0a0e16';
    ctx.fillRect(wx - 12, wy - 12, ww + 24, wh + 24);
    drawCityExterior(ctx, t, w, h, wx, wy, ww, wh);
    drawWindowFrame(ctx, wx, wy, ww, wh);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, wx + ww * 0.5, wy + wh * 0.42, ww * 0.58, 'rgba(90,150,220,0.18)', 'rgba(90,150,220,0)');
    ctx.restore();

    drawCurtain(ctx, t, wx, wy, ww, wh);
    drawLightShafts(ctx, t, w, h, wx, wy, ww, wh);

    ctx.fillStyle = '#241c16';
    ctx.fillRect(0, h * 0.575, w, h * 0.05);

    drawWoodTable(ctx, w, h);
    drawBook(ctx, w * 0.16, h * 0.70, Math.min(w, h) * 0.22);
    drawCup(ctx, w * 0.42, h * 0.675, Math.min(w, h) * 0.21);
    drawPlant(ctx, t, w * 0.70, h * 0.655, Math.min(w, h) * 0.27);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    radialGlow(ctx, w * 0.11, h * 0.40, h * 0.30, 'rgba(255,150,70,' + (0.18 + 0.05 * Math.sin(t * 0.8)) + ')', 'rgba(255,150,70,0)');
    ctx.fillStyle = 'rgba(255,196,120,0.70)';
    ctx.beginPath();
    ctx.ellipse(w * 0.10, h * 0.385, w * 0.020, h * 0.052, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(w * 0.092, h * 0.43, w * 0.016, h * 0.16);

    drawDustMotes(ctx, t, w, h, wx, wy, ww, wh);
    overlayNoise(ctx, w, h, 0.09, 0, 0);
    vignette(ctx, w, h, 0.58);
  }

  /* ------------------------------------------------------------------ */
  /* ColorChecker calibration plate                                      */
  /* ------------------------------------------------------------------ */

  function drawHueRing(ctx, cx, cy, rOuter, rInner, t) {
    var i;
    var a0;
    var a1;
    var rot = t * 0.55;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineWidth = rOuter - rInner;
    for (i = 0; i < 180; i++) {
      a0 = (i / 180) * TAU + rot;
      a1 = ((i + 1.15) / 180) * TAU + rot;
      ctx.strokeStyle = hsl((i / 180) * 360, 88, 52);
      ctx.beginPath();
      ctx.arc(cx, cy, (rOuter + rInner) * 0.5, a0, a1);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#101014';
    ctx.beginPath();
    ctx.arc(cx, cy, rInner - 1, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter + 1, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rInner - 1, 0, TAU);
    ctx.stroke();
  }

  function drawLumaBar(ctx, x, y, ww, hh, t) {
    var i;
    var n = Math.max(64, ww | 0);
    var shift = 0.5 + 0.5 * Math.sin(t * 0.45);
    var u;
    var v;
    var c;
    for (i = 0; i < n; i++) {
      u = i / (n - 1);
      v = clamp(u + (shift - 0.5) * 0.18, 0, 1);
      v = v * v * (3 - 2 * v);
      c = Math.round(v * 255);
      ctx.fillStyle = rgb(c, c, c);
      ctx.fillRect(x + (i * ww) / n, y, ww / n + 0.6, hh);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
  }

  function drawChart(ctx, t, w, h) {
    lastChartW = w;
    lastChartH = h;
    fillAll(ctx, w, h, '#0c0c10');

    var mtr = chartMetrics(w, h);
    var patches = colorCheckerLayout(w, h);
    var i;
    var p;
    ctx.fillStyle = '#16161c';
    ctx.fillRect(
      mtr.chartX - 8,
      mtr.chartY - 8,
      mtr.chartW + 16,
      mtr.chartH + 16
    );

    for (i = 0; i < patches.length; i++) {
      p = patches[i];
      ctx.fillStyle = rgb(p.r, p.g, p.b);
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }

    var rx = mtr.rightX;
    var rw = w - mtr.m - rx;
    var ringR = Math.min(rw, h) * 0.20;
    var ringCx = rx + rw * 0.50;
    var ringCy = mtr.chartY + ringR + 8;
    drawHueRing(ctx, ringCx, ringCy, ringR, ringR * 0.62, t);

    ctx.fillStyle = '#d8d8de';
    ctx.font = Math.max(10, Math.round(h * 0.018)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HUE', ringCx, ringCy + 4);

    var barX = rx;
    var barW = rw;
    var skinY = ringCy + ringR + Math.round(h * 0.04);
    var skinH = Math.max(10, Math.round(h * 0.028));
    var gap = 4;
    for (i = 0; i < SKIN_BARS.length; i++) {
      ctx.fillStyle = rgb(SKIN_BARS[i][0], SKIN_BARS[i][1], SKIN_BARS[i][2]);
      ctx.fillRect(barX, skinY + i * (skinH + gap), barW, skinH);
    }

    var grayY = skinY + SKIN_BARS.length * (skinH + gap) + Math.round(h * 0.02);
    var steps = 11;
    var gw = barW / steps;
    var grayH = Math.max(18, Math.round(h * 0.045));
    var gv;
    for (i = 0; i < steps; i++) {
      gv = Math.round((i / (steps - 1)) * 255);
      ctx.fillStyle = rgb(gv, gv, gv);
      ctx.fillRect(Math.round(barX + i * gw), grayY, Math.ceil(gw), grayH);
    }

    ctx.fillStyle = '#9a9aa4';
    ctx.font = Math.max(9, Math.round(h * 0.016)) + 'px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SKIN TONE BARS', barX, skinY - 6);
    ctx.fillText('GRAYSCALE WEDGE', barX, grayY - 6);

    ctx.fillStyle = '#c8c8d0';
    ctx.textAlign = 'left';
    ctx.font = Math.max(11, Math.round(h * 0.020)) + 'px sans-serif';
    ctx.fillText('COLORCHECKER CLASSIC 24', mtr.chartX, mtr.m + Math.round(h * 0.012));

    drawLumaBar(ctx, mtr.m, mtr.lumaY, w - 2 * mtr.m, mtr.lumaH, t);
    ctx.fillStyle = '#9a9aa4';
    ctx.font = Math.max(9, Math.round(h * 0.015)) + 'px sans-serif';
    ctx.fillText('LUMINANCE', mtr.m, mtr.lumaY - 5);
  }

  function draw(ctx, id, t, w, h) {
    if (!ctx) return;
    if (w == null) w = ctx.canvas ? ctx.canvas.width : 1280;
    if (h == null) h = ctx.canvas ? ctx.canvas.height : 720;
    w = Math.max(1, w);
    h = Math.max(1, h);
    t = +t;
    if (!isFinite(t)) t = 0;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;

    if (id === 'desert') drawDesert(ctx, t, w, h);
    else if (id === 'interior') drawInterior(ctx, t, w, h);
    else if (id === 'chart') drawChart(ctx, t, w, h);
    else drawRain(ctx, t, w, h);

    ctx.restore();
  }

  var api = {
    list: [
      {
        id: 'rain',
        name: '雨夜霓虹人像',
        desc: '暖肤色主光与冷青霓虹背光对撞的夜景人像，含城市散景、湿街反射与流动雨滴高光。'
      },
      {
        id: 'desert',
        name: '黄金时刻荒漠公路',
        desc: '低角度夕阳逆光与高光溢出，蓝紫天空、暖橙沙丘层次与透视公路热浪尘埃。'
      },
      {
        id: 'interior',
        name: '赛博暖冷室内窗景',
        desc: '高对比窗格体积光、暖木桌面与冷蓝夜城景深，窗帘微动与空气尘埃。'
      },
      {
        id: 'chart',
        name: 'ColorChecker 24 色卡',
        desc: '标准 24 色块、肤色条、灰阶楔、旋转色环与动态亮度梯度，供示波器校准采样。'
      }
    ],
    draw: draw,
    colorCheckerLayout: colorCheckerLayout,
    patchRects: colorCheckerLayout,
    checkerPatches: CHECKER
  };

  global.CineScenes = api;
})(typeof window !== 'undefined' ? window : this);
