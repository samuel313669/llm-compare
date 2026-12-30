/* ============================================================================
 * CyberPinball — neon canvas renderer (pure Canvas 2D, zero external assets)
 *
 * CyberRenderer.create(canvas, ctx, game, opts) -> Renderer
 *   opts: { effects, audio, table }
 *   render(game)   — draw one full frame (logical 720 × 1280)
 *   onGameEvent()  — optional hook (reserved; visuals live in CyberEffects)
 *
 * Architecture:
 *   - a static background + playfield layer is pre-rendered once to an
 *     offscreen canvas (glows, grid, rails, sockets, scanlines)
 *   - every frame blits that layer, then draws animated neon devices, ball
 *     trails, flippers, plunger, particles, floating scores, HUD, controls,
 *     and the GAME OVER overlay on top.
 *   - animation clock = game.time (fixed 60 Hz) so screenshots are
 *     deterministic in tests.
 * ========================================================================== */
(function (root) {
  'use strict';

  var W = 720, H = 1280, TAU = Math.PI * 2;
  var FONT = '"Bahnschrift", "Segoe UI", "Arial", sans-serif';
  var FONT_CJK = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Bahnschrift", "Segoe UI", sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hexToRgb(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!isFinite(n)) return { r: 255, g: 255, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }
  function fmt(n) {
    n = Math.round(n || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r);
    c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h);
    c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
    c.closePath();
  }
  function hexPath(c, cx, cy, r, rot) {
    rot = rot || 0;
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = rot + i * TAU / 6;
      var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }
  function tracePath(c, pathFn) { c.beginPath(); pathFn(c); }

  /* neon path: translucent wide halo passes + saturated core + white hot hairline */
  function neonPath(c, pathFn, color, coreW, glowW, alpha, blur) {
    alpha = alpha == null ? 1 : alpha;
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = rgba(color, 0.16 * alpha); c.lineWidth = glowW * 1.5;
    tracePath(c, pathFn); c.stroke();
    c.strokeStyle = rgba(color, 0.34 * alpha); c.lineWidth = glowW * 0.75;
    tracePath(c, pathFn); c.stroke();
    c.globalCompositeOperation = 'source-over';
    if (blur) { c.shadowColor = color; c.shadowBlur = blur; }
    c.strokeStyle = rgba(color, alpha); c.lineWidth = coreW;
    tracePath(c, pathFn); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255,255,255,' + (0.55 * alpha) + ')';
    c.lineWidth = Math.max(0.8, coreW * 0.36);
    tracePath(c, pathFn); c.stroke();
    c.restore();
  }

  /* ======================================================================
   * Renderer
   * ==================================================================== */
  function Renderer(canvas, ctx, game, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = ctx;
    this.table = opts.table || (game && game.table) || (root.CyberTable && root.CyberTable.createTable());
    this.effects = opts.effects || null;
    this.audio = opts.audio || null;
    this.staticCanvas = document.createElement('canvas');
    this.staticCanvas.width = W;
    this.staticCanvas.height = H;
    this._glowCache = {};
    this._built = false;
    this._buildStatic();
  }

  Renderer.prototype._buildStatic = function () {
    if (this._built) return;
    this._built = true;
    var s = this.staticCanvas.getContext('2d');
    var t = this.table, dome = t.playfield.dome, L = t.launch;

    /* ---------- base backdrop ---------- */
    var bg = s.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070318'); bg.addColorStop(0.45, '#05030f'); bg.addColorStop(1, '#08041a');
    s.fillStyle = bg; s.fillRect(0, 0, W, H);
    this._radial(s, 360, 380, 460, 'rgba(124,70,255,0.20)', 'rgba(124,70,255,0)');
    this._radial(s, 100, 900, 340, 'rgba(255,43,214,0.09)', 'rgba(255,43,214,0)');
    this._radial(s, 630, 900, 320, 'rgba(34,243,255,0.08)', 'rgba(34,243,255,0)');

    // grid
    s.save();
    s.strokeStyle = 'rgba(122,96,255,0.055)'; s.lineWidth = 1;
    for (var gx = 18; gx <= W; gx += 36) { s.beginPath(); s.moveTo(gx + 0.5, 0); s.lineTo(gx + 0.5, H); s.stroke(); }
    for (var gy = 18; gy <= H; gy += 36) { s.beginPath(); s.moveTo(0, gy + 0.5); s.lineTo(W, gy + 0.5); s.stroke(); }
    s.restore();

    // side tech rails
    s.save();
    s.lineWidth = 1.5; s.setLineDash([14, 10]);
    s.strokeStyle = 'rgba(34,243,255,0.26)'; s.beginPath(); s.moveTo(18, 116); s.lineTo(18, 1168); s.stroke();
    s.strokeStyle = 'rgba(176,107,255,0.26)'; s.beginPath(); s.moveTo(702, 116); s.lineTo(702, 1168); s.stroke();
    s.setLineDash([]);
    for (var ny = 140; ny < 1160; ny += 120) {
      s.fillStyle = 'rgba(34,243,255,0.55)'; s.fillRect(15, ny, 6, 6);
      s.fillStyle = 'rgba(176,107,255,0.55)'; s.fillRect(699, ny + 60, 6, 6);
    }
    s.restore();

    // cabinet border
    s.save();
    roundRect(s, 8.5, 8.5, W - 17, H - 17, 26);
    s.strokeStyle = 'rgba(34,243,255,0.30)'; s.lineWidth = 2; s.shadowColor = '#22f3ff'; s.shadowBlur = 12; s.stroke();
    roundRect(s, 14.5, 14.5, W - 29, H - 29, 22);
    s.strokeStyle = 'rgba(176,107,255,0.20)'; s.shadowColor = '#b06bff'; s.shadowBlur = 8; s.lineWidth = 1.2; s.stroke();
    s.restore();

    /* ---------- HUD strip ---------- */
    var hg = s.createLinearGradient(0, 0, 0, 88);
    hg.addColorStop(0, 'rgba(12,6,34,0.97)'); hg.addColorStop(1, 'rgba(5,3,15,0.93)');
    s.fillStyle = hg; s.fillRect(0, 0, W, 88);
    var hl = s.createLinearGradient(0, 0, W, 0);
    hl.addColorStop(0, '#22f3ff'); hl.addColorStop(0.5, '#b06bff'); hl.addColorStop(1, '#ff2bd6');
    s.save();
    s.strokeStyle = hl; s.lineWidth = 2; s.shadowColor = '#b06bff'; s.shadowBlur = 12;
    s.beginPath(); s.moveTo(16, 88); s.lineTo(W - 16, 88); s.stroke();
    s.shadowBlur = 0; s.fillStyle = 'rgba(34,243,255,0.5)'; s.fillRect(24, 95, 34, 2);
    s.fillStyle = 'rgba(255,43,214,0.5)'; s.fillRect(W - 58, 95, 34, 2);
    s.restore();

    /* ---------- controls strip ---------- */
    s.fillStyle = 'rgba(7,3,20,0.97)'; s.fillRect(0, 1188, W, H - 1188);
    s.save();
    s.strokeStyle = hl; s.lineWidth = 1.8; s.shadowColor = '#22f3ff'; s.shadowBlur = 10;
    s.beginPath(); s.moveTo(16, 1188); s.lineTo(W - 16, 1188); s.stroke();
    s.restore();
    s.save();
    s.strokeStyle = 'rgba(255,138,61,0.10)'; s.lineWidth = 2;
    for (var k = 0; k < 16; k++) { s.beginPath(); s.moveTo(544 + k * 12, 1276); s.lineTo(556 + k * 12, 1192); s.stroke(); }
    s.restore();

    /* ---------- playfield static art ---------- */
    // launch lane floor
    var lg = s.createLinearGradient(L.laneX1, 440, L.laneX2, L.baseY);
    lg.addColorStop(0, 'rgba(176,107,255,0.11)'); lg.addColorStop(1, 'rgba(34,243,255,0.07)');
    s.fillStyle = lg; s.fillRect(L.laneX1, 440, L.laneX2 - L.laneX1, L.baseY - 440);

    // dome glow pool
    this._radial(s, 360, 330, 330, 'rgba(96,60,255,0.13)', 'rgba(96,60,255,0)');

    // faint orbit rings
    s.save();
    s.setLineDash([3, 9]);
    s.strokeStyle = 'rgba(176,107,255,0.16)'; s.lineWidth = 1.5;
    s.beginPath(); s.arc(dome.x, dome.y, 214, 0, TAU); s.stroke();
    s.strokeStyle = 'rgba(34,243,255,0.11)';
    s.beginPath(); s.arc(dome.x, dome.y, 156, 0, TAU); s.stroke();
    s.restore();

    // watermark decals
    s.save();
    s.textAlign = 'center'; s.textBaseline = 'middle';
    s.font = '800 96px ' + FONT;
    s.fillStyle = 'rgba(140,100,255,0.045)';
    s.fillText('CYBER', 360, 764);
    s.font = '800 74px ' + FONT;
    s.fillText('PINBALL', 360, 1006);
    s.restore();

    // dome & walls
    neonPath(s, function (c) { c.arc(dome.x, dome.y, dome.rOut, Math.PI, 0, false); }, '#22f3ff', 4, 18, 0.95, 16);
    neonPath(s, function (c) { c.moveTo(40, 440); c.lineTo(40, 860); }, '#22f3ff', 3.6, 16, 0.9, 12);
    neonPath(s, function (c) { c.moveTo(636, 440); c.lineTo(636, 860); }, '#22f3ff', 3.6, 16, 0.9, 12);
    neonPath(s, function (c) { c.arc(dome.x, dome.y, dome.rIn, L.exitAngle, 0, false); }, '#b06bff', 3.2, 14, 0.9, 12);
    neonPath(s, function (c) { c.moveTo(680, 440); c.lineTo(680, L.baseY); }, '#22f3ff', 3.2, 14, 0.85, 10);
    neonPath(s, function (c) { c.moveTo(636, L.baseY); c.lineTo(680, L.baseY); }, '#22f3ff', 3.4, 14, 0.85, 10);
    neonPath(s, function (c) { c.moveTo(636, 1000); c.lineTo(636, L.baseY); }, '#22f3ff', 3.2, 14, 0.85, 10);

    // slingshot static bodies (two sides + fill)
    for (var i = 0; i < t.slingshots.length; i++) {
      var sl = t.slingshots[i];
      var sc = i === 0 ? '#ff2bd6' : '#ff6ad8';
      var sg = s.createLinearGradient(sl.a.x, sl.a.y, sl.c.x, sl.c.y);
      sg.addColorStop(0, 'rgba(255,43,214,0.17)'); sg.addColorStop(1, 'rgba(176,107,255,0.05)');
      s.save();
      s.beginPath(); s.moveTo(sl.a.x, sl.a.y); s.lineTo(sl.b.x, sl.b.y); s.lineTo(sl.c.x, sl.c.y); s.closePath();
      s.fillStyle = sg; s.fill();
      // inner tech inset
      var mx = (sl.a.x + sl.b.x + sl.c.x) / 3, my = (sl.a.y + sl.b.y + sl.c.y) / 3;
      s.beginPath();
      s.moveTo(mx + (sl.a.x - mx) * 0.62, my + (sl.a.y - my) * 0.62);
      s.lineTo(mx + (sl.b.x - mx) * 0.62, my + (sl.b.y - my) * 0.62);
      s.lineTo(mx + (sl.c.x - mx) * 0.62, my + (sl.c.y - my) * 0.62);
      s.closePath();
      s.strokeStyle = rgba(sc, 0.35); s.lineWidth = 1.4; s.stroke();
      s.restore();
      (function (sl2) {
        neonPath(s, function (c) { c.moveTo(sl2.a.x, sl2.a.y); c.lineTo(sl2.b.x, sl2.b.y); c.lineTo(sl2.c.x, sl2.c.y); }, '#7f8cff', 2.2, 8, 0.62, 6);
      })(sl);
    }

    // funnels
    neonPath(s, function (c) { c.moveTo(40, 1000); c.lineTo(196, 1092); c.lineTo(262, 1158); }, '#22f3ff', 3.2, 14, 0.85, 10);
    neonPath(s, function (c) { c.moveTo(636, 1000); c.lineTo(480, 1092); c.lineTo(414, 1158); }, '#22f3ff', 3.2, 14, 0.85, 10);

    // drain mouth
    s.save();
    var dg = s.createLinearGradient(0, 1158, 0, 1196);
    dg.addColorStop(0, 'rgba(255,77,109,0.05)'); dg.addColorStop(1, 'rgba(255,43,214,0.34)');
    s.beginPath(); s.moveTo(262, 1158); s.lineTo(414, 1158); s.lineTo(384, 1196); s.lineTo(292, 1196); s.closePath();
    s.fillStyle = dg; s.fill();
    s.strokeStyle = 'rgba(255,77,109,0.75)'; s.lineWidth = 2; s.shadowColor = '#ff4d6d'; s.shadowBlur = 10; s.stroke();
    s.shadowBlur = 0;
    s.strokeStyle = 'rgba(255,130,150,0.40)'; s.lineWidth = 3; s.lineJoin = 'round';
    for (var hx = 300; hx <= 378; hx += 19) { s.beginPath(); s.moveTo(hx - 6, 1178); s.lineTo(hx, 1170); s.lineTo(hx + 6, 1178); s.stroke(); }
    s.restore();

    // rollover lane wells
    for (var li = 0; li < t.lanes.length; li++) {
      var ln = t.lanes[li];
      s.save();
      roundRect(s, ln.x1 + 4, 208, ln.x2 - ln.x1 - 8, 28, 9);
      s.fillStyle = rgba(ln.color, 0.05); s.fill();
      s.strokeStyle = rgba(ln.color, 0.36); s.lineWidth = 1.4; s.stroke();
      s.restore();
    }

    // bumper sockets
    for (var bi = 0; bi < t.bumpers.length; bi++) {
      var bp = t.bumpers[bi];
      s.save();
      s.strokeStyle = rgba(bp.color, 0.24); s.lineWidth = 1.5;
      s.beginPath(); s.arc(bp.x, bp.y, 45, 0, TAU); s.stroke();
      s.setLineDash([4, 8]); s.strokeStyle = rgba(bp.color, 0.18);
      s.beginPath(); s.arc(bp.x, bp.y, 51, 0, TAU); s.stroke();
      s.restore();
    }

    // drop target housings
    s.save();
    roundRect(s, 34, 548, 26, 164, 7); s.strokeStyle = 'rgba(34,243,255,0.24)'; s.lineWidth = 1.4; s.stroke();
    roundRect(s, 660, 548, 26, 164, 7); s.strokeStyle = 'rgba(255,43,214,0.24)'; s.lineWidth = 1.4; s.stroke();
    for (var ti = 0; ti < t.dropTargets.length; ti++) {
      var dt = t.dropTargets[ti];
      var tx = dt.side === 'left' ? 40 : 680, dirx = dt.side === 'left' ? -1 : 1;
      s.strokeStyle = rgba(dt.color, 0.45); s.lineWidth = 1.5;
      s.beginPath(); s.moveTo(tx, dt.y2 + 2); s.lineTo(tx + dirx * 14, dt.y2 + 2); s.stroke();
    }
    s.restore();

    // posts & pivots sockets
    for (var pi = 0; pi < t.posts.length; pi++) {
      var po = t.posts[pi];
      s.save();
      s.strokeStyle = rgba(po.color, 0.30); s.lineWidth = 1.4;
      s.beginPath(); s.arc(po.x, po.y, 14, 0, TAU); s.stroke();
      s.setLineDash([2, 5]); s.beginPath(); s.arc(po.x, po.y, 19, 0, TAU); s.stroke();
      s.restore();
    }
    ['left', 'right'].forEach(function (side) {
      var f = t.flippers[side];
      s.save();
      s.strokeStyle = 'rgba(255,210,63,0.20)'; s.lineWidth = 1.4;
      s.beginPath(); s.arc(f.px, f.py, 18, 0, TAU); s.stroke();
      s.setLineDash([2, 5]);
      s.beginPath(); s.arc(f.px, f.py, 23, 0, TAU); s.stroke();
      s.restore();
    });

    // gate sockets
    s.save();
    [L.gateInner, L.gateOuter].forEach(function (p) {
      s.fillStyle = 'rgba(8,4,20,0.9)'; s.strokeStyle = 'rgba(255,77,109,0.7)'; s.lineWidth = 1.6;
      s.beginPath(); s.arc(p.x, p.y, 5, 0, TAU); s.fill(); s.stroke();
    });
    s.restore();

    // lane chevrons + LAUNCH label
    s.save();
    s.strokeStyle = 'rgba(176,107,255,0.36)'; s.lineWidth = 2.5; s.lineJoin = 'round';
    for (var cy = 1040; cy >= 780; cy -= 52) {
      s.beginPath(); s.moveTo(648, cy + 6); s.lineTo(658, cy - 4); s.lineTo(668, cy + 6); s.stroke();
    }
    s.translate(658, 650); s.rotate(-Math.PI / 2);
    s.textAlign = 'center'; s.textBaseline = 'middle';
    s.font = '700 13px ' + FONT; s.fillStyle = 'rgba(34,243,255,0.34)';
    s.fillText('L A U N C H', 0, 0);
    s.restore();

    // drain label
    s.save();
    s.textAlign = 'center'; s.textBaseline = 'middle';
    s.font = '700 11px ' + FONT; s.fillStyle = 'rgba(255,130,150,0.55)';
    s.fillText('D R A I N', 338, 1188);
    s.restore();

    // CRT scanlines + vignette
    s.save();
    s.fillStyle = 'rgba(0,0,0,0.10)';
    for (var sy = 0; sy < H; sy += 4) s.fillRect(0, sy, W, 1);
    s.restore();
    var vg = s.createRadialGradient(360, 640, 330, 360, 640, 780);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    s.fillStyle = vg; s.fillRect(0, 0, W, H);
  };

  Renderer.prototype._radial = function (s, x, y, r, c0, c1) {
    var g = s.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    s.save(); s.fillStyle = g; s.fillRect(x - r, y - r, r * 2, r * 2); s.restore();
  };

  Renderer.prototype._glowSprite = function (color) {
    var sp = this._glowCache[color];
    if (sp) return sp;
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var g = cv.getContext('2d');
    var rgb = hexToRgb(color);
    var grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.85)');
    grad.addColorStop(0.28, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.42)');
    grad.addColorStop(0.62, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.12)');
    grad.addColorStop(1, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    this._glowCache[color] = cv;
    return cv;
  };

  /* additive radial glow sprite */
  Renderer.prototype._drawGlow = function (ctx, x, y, radius, color, alpha) {
    if (!(alpha > 0.003) || !(radius > 0)) return;
    var sp = this._glowSprite(color);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sp, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  };

  /* ======================================================================
   * Dynamic layer: table devices
   * ==================================================================== */
  Renderer.prototype._drawAmbient = function (ctx, game, t) {
    this._drawGlow(ctx, 360, 360, 320, '#7a4dff', 0.10 + 0.035 * Math.sin(t * 1.7));
    this._drawGlow(ctx, 338, 1050, 250, '#22f3ff', 0.07 + 0.025 * Math.sin(t * 1.3 + 1.1));
    this._drawGlow(ctx, 96, 930, 150, '#ff2bd6', 0.07 + 0.03 * Math.sin(t * 2.1 + 0.4));
    this._drawGlow(ctx, 580, 930, 150, '#ff2bd6', 0.07 + 0.03 * Math.sin(t * 2.1 + 2.0));
    // rolling scanner line inside dome
    var scan = (t * 26) % 300;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(34,243,255,0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(360, 440, 250, Math.PI + scan / 300 * Math.PI * 0.85, Math.PI + scan / 300 * Math.PI * 0.85 + 0.22);
    ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype._drawLanes = function (ctx, game, t, snap) {
    var lanes = this.table.lanes;
    var lit = snap.lanes.lit, flash = snap.lanes.flash, flashAll = snap.lanes.flashAll || 0;
    for (var i = 0; i < lanes.length; i++) {
      var ln = lanes[i];
      var color = ln.color;
      var isLit = !!lit[i];
      var fl = Math.max(flash && flash[i] != null ? flash[i] : 0, flashAll * 0.85);
      var inten = clamp((isLit ? 0.75 : 0.15) + fl * 0.6, 0, 1.35);
      var cx = ln.cx, y = ln.y;
      if (isLit || fl > 0.02) this._drawGlow(ctx, cx, y, isLit ? 64 : 48, color, 0.30 * inten);
      ctx.save();
      ctx.lineCap = 'round';
      // beam across lane
      var x1 = ln.x1 + 8, x2 = ln.x2 - 8;
      if (isLit || fl > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(color, 0.26 * Math.min(1.2, inten));
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
      }
      ctx.strokeStyle = rgba(color, isLit ? 0.95 : 0.35);
      ctx.lineWidth = isLit ? 5 : 2.5;
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
      if (isLit || fl > 0.05) {
        ctx.strokeStyle = rgba('#ffffff', 0.75 * Math.min(1, inten));
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x1 + 2, y); ctx.lineTo(x2 - 2, y); ctx.stroke();
      }
      // chevron arrow pointing down just above the beam
      var ax = cx, ay = y - 17;
      ctx.fillStyle = rgba(color, isLit ? 0.95 : 0.4);
      ctx.beginPath(); ctx.moveTo(ax - 6, ay - 5); ctx.lineTo(ax + 6, ay - 5); ctx.lineTo(ax, ay + 4); ctx.closePath(); ctx.fill();
      // diamond rollover lamp at cx
      var dr = (ln.x2 - ln.x1 < 60 ? 7.5 : 9.5) + (fl > 0.05 ? 2.5 * fl : 0) + (isLit ? 1.0 : 0);
      ctx.beginPath();
      ctx.moveTo(cx, y - dr); ctx.lineTo(cx + dr, y); ctx.lineTo(cx, y + dr); ctx.lineTo(cx - dr, y); ctx.closePath();
      ctx.fillStyle = isLit ? rgba(color, 0.92) : 'rgba(10,7,28,0.9)';
      ctx.fill();
      ctx.strokeStyle = isLit ? '#ffffff' : rgba(color, 0.55);
      ctx.lineWidth = isLit ? 2 : 1.5; ctx.stroke();
      if (fl > 0.05) {
        ctx.strokeStyle = rgba('#ffffff', 0.65 * Math.min(1, fl));
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, y - dr - 3); ctx.lineTo(cx + dr + 3, y); ctx.lineTo(cx, y + dr + 3); ctx.lineTo(cx - dr - 3, y); ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
    }
  };

  Renderer.prototype._drawGate = function (ctx, game, t, snap) {
    var L = this.table.launch, gi = L.gateInner, go = L.gateOuter;
    var mx = (gi.x + go.x) / 2, my = (gi.y + go.y) / 2;
    if (snap.gateOpen) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(255,77,109,0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gi.x, gi.y); ctx.lineTo(go.x, go.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(34,243,255,0.85)';
      ctx.beginPath(); ctx.arc(gi.x, gi.y, 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(go.x, go.y, 3, 0, TAU); ctx.fill();
      ctx.restore();
      return;
    }
    var pulse = 0.75 + 0.25 * Math.sin(t * 4.5);
    this._drawGlow(ctx, mx, my, 34, '#ff4d6d', 0.38 * pulse);
    neonPath(ctx, function (c) { c.moveTo(gi.x, gi.y); c.lineTo(go.x, go.y); }, '#ff4d6d', 5, 14, 0.95, 0);
    // lock brackets at both ends
    ctx.save();
    ctx.fillStyle = rgba('#ff4d6d', 0.9);
    [gi, go].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(p.x - 1, p.y - 1, 2, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ff4d6d', 0.9);
    });
    ctx.restore();
  };

  Renderer.prototype._drawDrain = function (ctx, game, t) {
    var pulse = 0.5 + 0.5 * Math.sin(t * 4.0);
    this._drawGlow(ctx, 338, 1178, 78, '#ff4d6d', 0.18 + 0.12 * pulse);
    ctx.save();
    ctx.strokeStyle = rgba('#ff4d6d', 0.55 + 0.25 * pulse);
    ctx.lineWidth = 2.2;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -t * 34;
    ctx.beginPath(); ctx.moveTo(274, 1158); ctx.lineTo(402, 1158); ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype._drawTargets = function (ctx, game, t, snap) {
    var defs = this.table.dropTargets;
    var byId = {};
    for (var i = 0; i < snap.targets.length; i++) byId[snap.targets[i].id] = snap.targets[i];
    for (var k = 0; k < defs.length; k++) {
      var d = defs[k], st = byId[d.id];
      if (!st) continue;
      var anim = clamp(st.anim, 0, 1);
      var color = d.side === 'left' ? '#22f3ff' : '#ff2bd6';
      var x1 = d.x1, x2 = d.x2, y1 = d.y1, y2 = d.y2, h = y2 - y1;
      var visH = 8 + (h - 8) * anim;
      var top = y2 - visH;
      var cx = (x1 + x2) / 2;
      if (anim > 0.06) this._drawGlow(ctx, cx + (d.side === 'left' ? 8 : -8), (top + y2) / 2, 34, color, 0.28 * anim);
      ctx.save();
      var g = ctx.createLinearGradient(x1, 0, x2, 0);
      if (d.side === 'left') { g.addColorStop(0, rgba(color, 0.20 + 0.4 * anim)); g.addColorStop(1, rgba(color, 0.65 + 0.3 * anim)); }
      else { g.addColorStop(0, rgba(color, 0.65 + 0.3 * anim)); g.addColorStop(1, rgba(color, 0.20 + 0.4 * anim)); }
      roundRect(ctx, x1, top, x2 - x1, visH, 3.5);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.30 + 0.55 * anim); ctx.lineWidth = 1.4; ctx.stroke();
      ctx.strokeStyle = rgba(color, 0.55 + 0.45 * anim); ctx.lineWidth = 2.2; ctx.stroke();
      // front-facing hot stripe (toward playfield)
      var fx = d.side === 'left' ? x2 - 3.6 : x1 + 3.6;
      ctx.strokeStyle = rgba('#ffffff', 0.35 + 0.6 * anim); ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fx, top + 5); ctx.lineTo(fx, y2 - 5); ctx.stroke();
      // inner tech ticks
      ctx.strokeStyle = rgba('#05030f', 0.55); ctx.lineWidth = 1.5;
      for (var ty = top + 10; ty < y2 - 6; ty += 12) { ctx.beginPath(); ctx.moveTo(x1 + 4, ty); ctx.lineTo(x2 - 4, ty); ctx.stroke(); }
      if (st.down && anim < 0.3) {
        ctx.fillStyle = rgba(color, 0.45);
        roundRect(ctx, x1, y2 - 5, x2 - x1, 5, 2); ctx.fill();
      }
      ctx.restore();
    }
  };

  Renderer.prototype._drawSlings = function (ctx, game, t, snap) {
    var defs = this.table.slingshots;
    for (var i = 0; i < defs.length && i < snap.slingshots.length; i++) {
      var sl = defs[i], st = snap.slingshots[i];
      var fl = clamp(st.flash || 0, 0, 1);
      var color = i === 0 ? '#ff2bd6' : '#ff6ad8';
      var mx = (sl.a.x + sl.c.x) / 2, my = (sl.a.y + sl.c.y) / 2;
      if (fl > 0.02) {
        this._drawGlow(ctx, mx, my, 86, '#ff2bd6', 0.55 * fl);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(sl.a.x, sl.a.y); ctx.lineTo(sl.b.x, sl.b.y); ctx.lineTo(sl.c.x, sl.c.y); ctx.closePath();
        ctx.fillStyle = rgba('#ff2bd6', 0.26 * fl); ctx.fill();
        ctx.restore();
      }
      // kicker face a-c
      var faceCol = fl > 0.04 ? '#ffffff' : color;
      neonPath(ctx, function (c) { c.moveTo(sl.a.x, sl.a.y); c.lineTo(sl.c.x, sl.c.y); }, faceCol, 4.2 + 1.8 * fl, 16 + 8 * fl, 0.9, 0);
      if (fl > 0.04) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba('#ff2bd6', 0.6 * fl);
        ctx.lineCap = 'round';
        ctx.lineWidth = 12 + 8 * fl;
        ctx.beginPath(); ctx.moveTo(sl.a.x, sl.a.y); ctx.lineTo(sl.c.x, sl.c.y); ctx.stroke();
        ctx.restore();
      }
    }
  };

  Renderer.prototype._drawBumpers = function (ctx, game, t, snap) {
    var defs = this.table.bumpers;
    for (var i = 0; i < defs.length; i++) {
      var b = defs[i];
      var st = snap.bumpers[i];
      var fl = st ? clamp(st.flash || 0, 0, 1) : 0;
      var color = b.color;
      var x = b.x, y = b.y;
      var scale = 1 + 0.22 * fl;
      this._drawGlow(ctx, x, y, 62 * (1 + 0.35 * fl), color, 0.32 + 0.55 * fl);

      // rotating segmented outer ring
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (0.75 + i * 0.16) * (i % 2 ? -1 : 1));
      ctx.strokeStyle = rgba(color, 0.82);
      ctx.lineWidth = 2.6;
      for (var k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(0, 0, 39.5 + 4 * fl, k * TAU / 4 + 0.20, k * TAU / 4 + TAU / 4 - 0.20);
        ctx.stroke();
      }
      ctx.rotate(-t * (0.75 + i * 0.16) * (i % 2 ? -1 : 1) * 2.4);
      ctx.strokeStyle = rgba(color, 0.38);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.arc(0, 0, 47, 0, TAU); ctx.stroke();
      ctx.restore();

      // body disc
      var r = 27 * scale;
      var g = ctx.createRadialGradient(x - 8, y - 9, 2, x, y, r + 3);
      g.addColorStop(0, rgba('#ffffff', 0.96));
      g.addColorStop(0.22, rgba(b.color2 || '#ffffff', 0.95));
      g.addColorStop(0.52, rgba(color, 0.88));
      g.addColorStop(0.84, rgba(color, 0.38));
      g.addColorStop(1, 'rgba(7,4,22,0.96)');
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(color, 0.95); ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.42 + 0.5 * fl); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, r + 3.5 + 2 * fl, 0, TAU); ctx.stroke();

      // inner hex cap
      hexPath(ctx, x, y, 12.5 * scale, Math.PI / 6);
      ctx.fillStyle = fl > 0.05 ? rgba('#ffffff', 0.65 * fl + 0.2) : 'rgba(8,6,26,0.55)';
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.78); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = rgba('#ffffff', 0.85);
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill();

      // name label beneath bumper
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 12px ' + FONT;
      ctx.fillStyle = rgba(color, 0.9);
      ctx.fillText(b.name, x, y + 58);
      ctx.restore();
    }
  };

  Renderer.prototype._drawPosts = function (ctx, game, t) {
    var posts = this.table.posts;
    for (var i = 0; i < posts.length; i++) {
      var p = posts[i];
      var color = p.color;
      this._drawGlow(ctx, p.x, p.y, 26, color, 0.35);
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU);
      var g = ctx.createRadialGradient(p.x - 3, p.y - 3, 1, p.x, p.y, p.r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, rgba(color, 0.9)); g.addColorStop(1, 'rgba(8,6,24,0.95)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(color, 0.9); ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 4.5, t * 1.6 + i * 2, t * 1.6 + i * 2 + 2.1); ctx.stroke();
      ctx.restore();
    }
  };

  Renderer.prototype._drawDividers = function (ctx) {
    var cols = [['#7f8cff', 333], ['#b06bff', 387]];
    for (var i = 0; i < cols.length; i++) {
      var col = cols[i][0], x = cols[i][1];
      neonPath(ctx, function (c) { c.moveTo(x, 172); c.lineTo(x, 258); }, col, 4.4, 12, 0.9, 0);
      ctx.save();
      ctx.fillStyle = rgba('#ffffff', 0.55);
      ctx.beginPath(); ctx.arc(x, 172, 3.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x, 258, 3.2, 0, TAU); ctx.fill();
      ctx.restore();
    }
  };

  Renderer.prototype._drawLaunchLane = function (ctx, game, t, snap) {
    var L = this.table.launch;
    var charge = clamp(snap.plunger.charge || 0, 0, 1);
    var rel = clamp(snap.plunger.releaseAnim || 0, 0, 1);
    var serving = snap.mode === 'serve';
    var cx = L.laneCenterX;

    // lane charge wash
    if (chargingOrCharged(charge, snap)) {
      ctx.save();
      var wash = ctx.createLinearGradient(0, L.restY - 180, 0, L.baseY);
      var wc = charge > 0.66 ? '#ffd23f' : (charge > 0.33 ? '#ff2bd6' : '#22f3ff');
      wash.addColorStop(0, rgba(wc, 0));
      wash.addColorStop(1, rgba(wc, 0.22 * Math.max(0.25, charge)));
      ctx.fillStyle = wash;
      ctx.fillRect(L.laneX1 + 3, L.restY - 180, L.laneX2 - L.laneX1 - 6, L.baseY - (L.restY - 180));
      ctx.restore();
      this._drawGlow(ctx, cx, L.restY, 62, wc, 0.25 + 0.35 * charge);
    }

    // spring geometry
    var ballY = L.restY + charge * L.chargeDepth;
    var plateTop = (serving ? ballY + this.table.ballRadius + 2.5 : L.restY + this.table.ballRadius + 8) - rel * 9;
    var plateH = 7;
    var springTop = plateTop + plateH + 1;
    var springBot = L.baseY - 5;
    var springCol = charge > 0.66 ? '#ffd23f' : (charge > 0.33 ? '#ff2bd6' : (charge > 0.02 ? '#22f3ff' : '#6b7cff'));
    var springAlpha = charge > 0.02 ? 0.95 : 0.6;

    // rod (behind base)
    ctx.save();
    ctx.strokeStyle = 'rgba(150,170,230,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, plateTop + plateH); ctx.lineTo(cx, L.baseY + 26); ctx.stroke();
    ctx.strokeStyle = 'rgba(230,240,255,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 1.2, plateTop + plateH); ctx.lineTo(cx - 1.2, L.baseY + 24); ctx.stroke();
    ctx.restore();

    // coil spring (zigzag between two rails)
    if (springBot > springTop + 4) {
      var coils = 7, x1 = cx - 15, x2 = cx + 15;
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      var sp = function (c) {
        c.moveTo(x1, springTop);
        var segs = coils * 2;
        for (var i = 1; i <= segs; i++) {
          var yy = springTop + (springBot - springTop) * (i / (segs + 1));
          c.lineTo(i % 2 === 1 ? x2 : x1, yy);
        }
        c.lineTo(cx, springBot);
      };
      neonPath(ctx, sp, springCol, 2.6, 7, springAlpha, 0);
      ctx.restore();
    }

    // plunger plate
    ctx.save();
    var pg = ctx.createLinearGradient(0, plateTop, 0, plateTop + plateH);
    pg.addColorStop(0, '#eef5ff'); pg.addColorStop(0.5, '#9fb3e8'); pg.addColorStop(1, '#3a4a80');
    roundRect(ctx, L.laneX1 + 3, plateTop, L.laneX2 - L.laneX1 - 6, plateH, 3);
    ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = rgba(springCol, 0.95); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();

    // base bar
    ctx.save();
    roundRect(ctx, L.laneX1, L.baseY - 4, L.laneX2 - L.laneX1, 8, 3);
    ctx.fillStyle = '#131a3a'; ctx.fill();
    ctx.strokeStyle = 'rgba(34,243,255,0.75)'; ctx.lineWidth = 1.8; ctx.stroke();
    // rod handle knob
    ctx.beginPath(); ctx.arc(cx, L.baseY + 26, 7.5, 0, TAU);
    ctx.fillStyle = '#1a2450'; ctx.fill();
    ctx.strokeStyle = rgba(springCol, 0.9); ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    // power meter (right margin)
    var mx = 688, mw = 15, my = 912, mh = 236;
    ctx.save();
    roundRect(ctx, mx, my, mw, mh, 6);
    ctx.fillStyle = 'rgba(10,7,30,0.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(140,170,255,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    var fillH = Math.max(0, (mh - 4) * charge);
    if (fillH > 0.5) {
      var mg = ctx.createLinearGradient(0, my + mh, 0, my);
      mg.addColorStop(0, '#22f3ff'); mg.addColorStop(0.55, '#ff2bd6'); mg.addColorStop(1, '#ffd23f');
      ctx.save();
      roundRect(ctx, mx + 2, my + 2 + (mh - 4 - fillH), mw - 4, fillH, 4);
      ctx.fillStyle = mg; ctx.fill();
      ctx.restore();
      this._drawGlow(ctx, mx + mw / 2, my + 2 + (mh - 4 - fillH) + fillH / 2, 34, charge > 0.66 ? '#ffd23f' : '#ff2bd6', 0.28 + 0.25 * charge);
    }
    ctx.strokeStyle = 'rgba(200,220,255,0.35)'; ctx.lineWidth = 1;
    for (var tk = 1; tk <= 3; tk++) {
      var tyy = my + mh - (mh * tk / 4);
      ctx.beginPath(); ctx.moveTo(mx + 2, tyy); ctx.lineTo(mx + mw - 2, tyy); ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 10px ' + FONT;
    ctx.fillStyle = 'rgba(160,190,255,0.8)';
    ctx.fillText('PWR', mx + mw / 2, my - 10);
    if (charge > 0.01 || snap.plunger.held) {
      ctx.font = '700 11px ' + FONT;
      ctx.fillStyle = charge > 0.66 ? '#ffd23f' : (charge > 0.33 ? '#ff9bea' : '#7df9ff');
      ctx.fillText(Math.round(charge * 100) + '%', mx + mw / 2, my + mh + 14);
    }
    ctx.restore();
  };

  function chargingOrCharged(charge, snap) {
    return snap.mode === 'serve' && (charge > 0.01 || snap.plunger.held);
  }

  Renderer.prototype._drawFlippers = function (ctx, game, t) {
    var sides = ['left', 'right'];
    for (var i = 0; i < sides.length; i++) {
      var side = sides[i];
      var f = game.flippers[side];
      if (!f) continue;
      var color = side === 'left' ? '#22f3ff' : '#ff2bd6';
      var pressed = !!f.pressed;
      var omega = f.omega || 0;
      var ex = f.px + Math.cos(f.angle) * f.length;
      var ey = f.py + Math.sin(f.angle) * f.length;
      var mx = (f.px + ex) / 2, my = (f.py + ey) / 2;
      var glowA = 0.26 + (pressed ? 0.28 : 0) + Math.min(0.25, Math.abs(omega) / 40);
      this._drawGlow(ctx, mx, my, 84, color, glowA);

      // motion ghost when swinging fast
      if (Math.abs(omega) > 3.5) {
        var gAng = f.angle - omega * 0.022;
        var gex = f.px + Math.cos(gAng) * f.length, gey = f.py + Math.sin(gAng) * f.length;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round'; ctx.lineWidth = 22;
        ctx.strokeStyle = rgba(color, Math.min(0.28, Math.abs(omega) / 60));
        ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(gex, gey); ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.lineCap = 'round';
      // outer halo
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(color, pressed ? 0.34 : 0.20);
      ctx.lineWidth = 32;
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.restore();
      // dark metal body
      ctx.strokeStyle = '#0c1230'; ctx.lineWidth = 22;
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = rgba(color, 0.90); ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', pressed ? 0.95 : 0.62); ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(f.px + Math.cos(f.angle) * 8, f.py + Math.sin(f.angle) * 8);
      ctx.lineTo(ex - Math.cos(f.angle) * 6, ey - Math.sin(f.angle) * 6);
      ctx.stroke();
      // tip cap
      ctx.beginPath(); ctx.arc(ex, ey, 5.2, 0, TAU);
      ctx.fillStyle = pressed ? '#ffffff' : rgba(color, 0.95); ctx.fill();
      // pivot hub
      ctx.beginPath(); ctx.arc(f.px, f.py, 15, 0, TAU);
      ctx.fillStyle = '#0a0f26'; ctx.fill();
      ctx.strokeStyle = rgba(color, 0.95); ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(f.px, f.py, 6.5, 0, TAU);
      ctx.fillStyle = rgba(color, 0.9); ctx.fill();
      ctx.beginPath(); ctx.arc(f.px - 2, f.py - 2, 2.2, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      ctx.restore();
    }
  };

  Renderer.prototype._drawBalls = function (ctx, game, t, snap) {
    var balls = snap.activeBalls;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      var r = b.r;
      var bonus = !!b.isBonus;
      this._drawGlow(ctx, b.x, b.y, bonus ? 52 : 44, bonus ? '#ffd23f' : '#7df9ff',
        (bonus ? 0.72 : 0.52) + 0.08 * Math.sin(t * 7 + b.id));

      // chrome sphere
      var g = ctx.createRadialGradient(b.x - r * 0.36, b.y - r * 0.42, r * 0.08, b.x, b.y, r * 1.08);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.32, '#eef6ff');
      g.addColorStop(0.66, '#93a9d8');
      g.addColorStop(0.88, '#4b5c8e');
      g.addColorStop(1, '#232e55');
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = bonus ? rgba('#ffd23f', 0.95) : 'rgba(180,240,255,0.85)';
      ctx.lineWidth = 1.7; ctx.stroke();
      // specular
      ctx.beginPath();
      ctx.ellipse(b.x - r * 0.32, b.y - r * 0.38, r * 0.34, r * 0.19, -0.62, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
      // bottom rim bounce light
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.74, 0.25, 1.25);
      ctx.strokeStyle = bonus ? 'rgba(255,210,63,0.45)' : 'rgba(120,220,255,0.42)';
      ctx.lineWidth = 1.5; ctx.stroke();

      if (bonus) {
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(t * 3.2);
        ctx.strokeStyle = 'rgba(255,210,63,0.8)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.arc(0, 0, r + 5.5, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
  };

  Renderer.prototype._drawLaunchOverlay = function (ctx, game, t, snap) {
    if (snap.mode !== 'serve') return;
    var charge = clamp(snap.plunger.charge || 0, 0, 1);
    var held = !!snap.plunger.held;
    var pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    var cx = 338, cy = 928, w = 372, h = 74;
    ctx.save();
    // glow behind pill
    this._drawGlow(ctx, cx, cy, 190, '#22f3ff', 0.10 + 0.07 * pulse);
    roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 18);
    ctx.fillStyle = 'rgba(4,3,14,0.86)'; ctx.fill();
    ctx.strokeStyle = rgba(held ? (charge > 0.66 ? '#ffd23f' : '#ff2bd6') : '#22f3ff', 0.55 + 0.4 * pulse);
    ctx.lineWidth = 2.2; ctx.stroke();
    roundRect(ctx, cx - w / 2 + 5, cy - h / 2 + 5, w - 10, h - 10, 14);
    ctx.strokeStyle = rgba('#b06bff', 0.28); ctx.lineWidth = 1; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!held && charge <= 0.01) {
      ctx.font = '700 22px ' + FONT_CJK;
      ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#e9f8ff';
      ctx.fillText('按住 空格 / 右半屏 蓄力', cx, cy - 9);
      ctx.shadowBlur = 0;
      ctx.font = '500 14px ' + FONT_CJK;
      ctx.fillStyle = 'rgba(165,195,255,0.9)';
      ctx.fillText('松开发射 · 沿顶部弧形导轨滑入球台', cx, cy + 18);
    } else {
      var pcol = charge > 0.66 ? '#ffd23f' : (charge > 0.33 ? '#ff2bd6' : '#22f3ff');
      ctx.font = '800 26px ' + FONT;
      ctx.shadowColor = pcol; ctx.shadowBlur = 14;
      ctx.fillStyle = pcol;
      ctx.fillText('POWER  ' + Math.round(charge * 100) + '%', cx, cy - 11);
      ctx.shadowBlur = 0;
      // mini bar
      var bx = cx - 140, by = cy + 14, bw = 280, bh = 7;
      roundRect(ctx, bx, by, bw, bh, 3.5);
      ctx.fillStyle = 'rgba(30,26,70,0.9)'; ctx.fill();
      if (charge > 0.01) {
        var pg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        pg.addColorStop(0, '#22f3ff'); pg.addColorStop(0.6, '#ff2bd6'); pg.addColorStop(1, '#ffd23f');
        roundRect(ctx, bx + 1, by + 1, Math.max(2, (bw - 2) * charge), bh - 2, 3);
        ctx.fillStyle = pg; ctx.fill();
      }
    }
    ctx.restore();
  };

  /* ======================================================================
   * HUD, controls, game over
   * ==================================================================== */
  Renderer.prototype._drawHud = function (ctx, game, t, snap) {
    var ui = this.table.ui;
    ctx.save();

    // SCORE
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 11px ' + FONT;
    ctx.fillStyle = 'rgba(34,243,255,0.78)';
    ctx.fillText('S C O R E', 26, 20);
    ctx.font = '800 38px ' + FONT;
    ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#ecfdff';
    ctx.fillText(fmt(snap.score), 26, 62);

    // BEST
    ctx.font = '700 10px ' + FONT;
    ctx.fillStyle = 'rgba(255,43,214,0.82)';
    ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 6;
    ctx.fillText('B E S T', 318, 24);
    ctx.font = '700 22px ' + FONT;
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ffc0f2';
    ctx.fillText(fmt(snap.highScore), 318, 52);
    if (snap.newRecord) {
      ctx.font = '700 11px ' + FONT;
      ctx.fillStyle = rgba('#ffd23f', 0.65 + 0.35 * Math.sin(t * 7));
      ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8;
      ctx.fillText('NEW RECORD', 318, 72);
    }

    // MULTIPLIER hex badge
    var mult = snap.multiplier || 1;
    var mcol = mult >= 3 ? '#ffd23f' : (mult === 2 ? '#ff2bd6' : '#22f3ff');
    var mcx = 494, mcy = 44;
    this._drawGlow(ctx, mcx, mcy, 46, mcol, 0.34 + (mult > 1 ? 0.22 + 0.1 * Math.sin(t * 5) : 0));
    hexPath(ctx, mcx, mcy, 28, Math.PI / 6);
    ctx.fillStyle = 'rgba(10,6,30,0.92)'; ctx.fill();
    ctx.strokeStyle = mcol; ctx.lineWidth = 2.6; ctx.stroke();
    if (mult > 1) {
      ctx.strokeStyle = rgba(mcol, 0.45 + 0.3 * Math.sin(t * 5));
      ctx.lineWidth = 1.4;
      hexPath(ctx, mcx, mcy, 33 + 1.5 * Math.sin(t * 5), Math.PI / 6); ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 25px ' + FONT;
    ctx.shadowColor = mcol; ctx.shadowBlur = 10;
    ctx.fillStyle = mcol;
    ctx.fillText('×' + mult, mcx, mcy + 1);

    // BALLS remaining
    ctx.shadowBlur = 0;
    ctx.font = '700 9px ' + FONT;
    ctx.fillStyle = 'rgba(160,190,255,0.7)';
    ctx.fillText('BALLS', 578, 18);
    for (var i = 0; i < 3; i++) {
      var bx = 556 + i * 21, by = 37;
      if (i < snap.ballsLeft) {
        this._drawGlow(ctx, bx, by, 15, '#22f3ff', 0.35);
        var bg = ctx.createRadialGradient(bx - 2.5, by - 2.5, 0.5, bx, by, 7.5);
        bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#c9e4ff'); bg.addColorStop(1, '#4a5d92');
        ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, TAU); ctx.fillStyle = bg; ctx.fill();
        ctx.strokeStyle = 'rgba(180,240,255,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, TAU);
        ctx.strokeStyle = 'rgba(120,150,255,0.28)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    // multiball progress pips
    var mbCount = snap.multiballUsed ? 2 : Math.min(2, snap.bankClearCount || 0);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '700 9px ' + FONT;
    ctx.fillStyle = 'rgba(255,210,63,0.7)';
    ctx.fillText('MULTIBALL', 546, 64);
    for (var p = 0; p < 2; p++) {
      var px = 606 + p * 12;
      ctx.beginPath(); ctx.arc(px, 64, 3.6, 0, TAU);
      if (p < mbCount) { ctx.fillStyle = '#ffd23f'; ctx.fill(); } else { ctx.strokeStyle = 'rgba(255,210,63,0.4)'; ctx.lineWidth = 1.3; ctx.stroke(); }
    }

    // mute button (aligned with ui.mute)
    var mr = ui.mute;
    var muted = !!(this.audio && this.audio.isMuted);
    var mxc = mr.x + mr.w / 2, myc = mr.y + mr.h / 2;
    if (!muted) this._drawGlow(ctx, mxc, myc, 44, '#22f3ff', 0.16);
    roundRect(ctx, mr.x + 4, mr.y + 2, mr.w - 8, mr.h - 4, 12);
    ctx.fillStyle = 'rgba(12,8,36,0.92)'; ctx.fill();
    ctx.strokeStyle = muted ? 'rgba(255,77,109,0.9)' : 'rgba(34,243,255,0.62)';
    ctx.lineWidth = 2; ctx.stroke();
    // speaker icon
    ctx.save();
    ctx.translate(mxc, myc - 3);
    ctx.fillStyle = muted ? 'rgba(255,120,145,0.95)' : '#bdf6ff';
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, -5); ctx.lineTo(-6, -5); ctx.lineTo(3, -12); ctx.lineTo(3, 12); ctx.lineTo(-6, 5); ctx.lineTo(-13, 5); ctx.closePath();
    ctx.fill();
    if (!muted) {
      ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(4, 0, 7, -0.85, 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(4, 0, 13, -0.8, 0.8); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -13); ctx.lineTo(14, 13); ctx.stroke();
    }
    ctx.restore();
    ctx.font = '700 10px ' + FONT;
    ctx.fillStyle = 'rgba(220,235,255,0.62)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('M', mr.x + mr.w - 13, mr.y + mr.h - 8);

    // combo pill (centered just under the HUD line, above dome)
    if (snap.combo >= 2) {
      var cc = snap.combo;
      var ccol = cc >= 8 ? '#ffd23f' : (cc >= 5 ? '#ff2bd6' : '#22f3ff');
      var cw = 148;
      roundRect(ctx, 360 - cw / 2, 98, cw, 26, 13);
      ctx.fillStyle = 'rgba(6,3,20,0.9)'; ctx.fill();
      ctx.strokeStyle = rgba(ccol, 0.7); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 15px ' + FONT;
      ctx.fillStyle = ccol;
      ctx.fillText('COMBO ×' + cc, 360, 111);
      // timer bar
      var tf = clamp((snap.comboTimer || 0) / 3.2, 0, 1);
      ctx.fillStyle = rgba(ccol, 0.9);
      roundRect(ctx, 360 - 58, 119, 116 * tf, 2.5, 1.2); ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype._keycap = function (ctx, x, y, w, h, label) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 6);
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#223066'); g.addColorStop(1, '#0d1538');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(34,243,255,0.65)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 2.5); ctx.lineTo(x + w - 4, y + 2.5); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 12px ' + FONT;
    ctx.fillStyle = '#eaf7ff';
    ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
    ctx.restore();
  };

  Renderer.prototype._drawControls = function (ctx, game, t, snap) {
    ctx.save();
    // keycap row
    var rowY = 1206;
    var labelStyle = '600 14px ' + FONT_CJK;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    this._keycap(ctx, 18, rowY - 12, 58, 24, 'A / ←');
    this._keycap(ctx, 152, rowY - 12, 58, 24, 'D / →');
    this._keycap(ctx, 286, rowY - 12, 62, 24, 'SPACE');
    this._keycap(ctx, 430, rowY - 12, 26, 24, 'Z');
    ctx.font = labelStyle; ctx.fillStyle = 'rgba(205,228,255,0.88)';
    ctx.fillText('左挡板', 82, rowY + 1);
    ctx.fillText('右挡板', 216, rowY + 1);
    ctx.fillText('蓄力', 354, rowY + 1);
    ctx.fillText('轻摇', 462, rowY + 1);

    // second row: mobile hint
    ctx.font = '500 13px ' + FONT_CJK;
    ctx.fillStyle = 'rgba(150,175,230,0.82)';
    ctx.fillText('移动端：左右半屏拍打挡板 · 发射时按住右半屏蓄力 · 顶部三通道全亮升倍率', 18, 1246);

    // nudge button (aligned with ui.nudge)
    var nr = this.table.ui.nudge;
    var cd = game.nudgeCooldown > 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 5.5);
    if (!cd) this._drawGlow(ctx, nr.x + nr.w / 2, nr.y + nr.h / 2, 76, '#ff8a3d', 0.18 + 0.08 * pulse);
    roundRect(ctx, nr.x, nr.y, nr.w, nr.h, 12);
    var ng = ctx.createLinearGradient(nr.x, nr.y, nr.x + nr.w, nr.y + nr.h);
    ng.addColorStop(0, '#2a1030'); ng.addColorStop(1, '#140a26');
    ctx.fillStyle = ng; ctx.fill();
    ctx.strokeStyle = cd ? 'rgba(140,120,180,0.45)' : rgba('#ff8a3d', 0.75 + 0.25 * pulse);
    ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 15px ' + FONT_CJK;
    ctx.fillStyle = cd ? 'rgba(190,180,220,0.5)' : '#ffe0c2';
    ctx.fillText('NUDGE 轻摇', nr.x + nr.w / 2, nr.y + nr.h / 2 + 1);
    if (cd) {
      var frac = clamp(game.nudgeCooldown / 0.45, 0, 1);
      ctx.fillStyle = 'rgba(255,138,61,0.8)';
      roundRect(ctx, nr.x + 8, nr.y + nr.h - 6, (nr.w - 16) * (1 - frac), 3, 1.5); ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype._drawGameOver = function (ctx, game, t, snap) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,1,10,0.80)';
    ctx.fillRect(0, 0, W, H);

    var px = 84, py = 344, pw = 552, ph = 572;
    this._drawGlow(ctx, 360, py + ph / 2, 330, '#b06bff', 0.26);
    roundRect(ctx, px, py, pw, ph, 24);
    var pg = ctx.createLinearGradient(0, py, 0, py + ph);
    pg.addColorStop(0, 'rgba(16,8,40,0.96)'); pg.addColorStop(1, 'rgba(6,3,16,0.97)');
    ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 2.6; ctx.stroke();
    roundRect(ctx, px + 7, py + 7, pw - 14, ph - 14, 18);
    ctx.strokeStyle = 'rgba(34,243,255,0.28)'; ctx.lineWidth = 1.2; ctx.stroke();
    // top accent
    var ag = ctx.createLinearGradient(px + 40, 0, px + pw - 40, 0);
    ag.addColorStop(0, 'rgba(34,243,255,0)'); ag.addColorStop(0.2, '#22f3ff'); ag.addColorStop(0.5, '#b06bff'); ag.addColorStop(0.8, '#ff2bd6'); ag.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = ag; ctx.fillRect(px + 40, py + 20, pw - 80, 3);

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // GAME OVER
    ctx.font = '800 58px ' + FONT;
    ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 26;
    ctx.fillStyle = '#ffe8fb';
    ctx.fillText('GAME OVER', 360, py + 98);
    ctx.shadowBlur = 0;

    // FINAL SCORE
    ctx.font = '700 12px ' + FONT;
    ctx.fillStyle = 'rgba(255,210,63,0.82)';
    ctx.fillText('F I N A L   S C O R E', 360, py + 144);
    ctx.font = '800 56px ' + FONT;
    ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 22;
    ctx.fillStyle = '#fff3c4';
    ctx.fillText(fmt(snap.score), 360, py + 206);

    // BEST
    ctx.font = '700 12px ' + FONT;
    ctx.fillStyle = 'rgba(34,243,255,0.82)';
    ctx.fillText('B E S T', 360, py + 240);
    ctx.font = '700 28px ' + FONT;
    ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#cdfbff';
    ctx.fillText(fmt(snap.highScore), 360, py + 276);
    ctx.shadowBlur = 0;

    // NEW RECORD banner
    if (snap.newRecord) {
      var np = 0.6 + 0.4 * Math.sin(t * 6);
      roundRect(ctx, 360 - 132, py + 294, 264, 36, 18);
      ctx.fillStyle = rgba('#ffd23f', 0.12); ctx.fill();
      ctx.strokeStyle = rgba('#ffd23f', 0.65 + 0.35 * np); ctx.lineWidth = 2; ctx.stroke();
      ctx.textBaseline = 'middle';
      ctx.font = '800 18px ' + FONT;
      ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 12;
      ctx.fillStyle = rgba('#ffd23f', 0.8 + 0.2 * np);
      ctx.fillText('★  NEW RECORD  ★', 360, py + 313);
      ctx.shadowBlur = 0;
    }

    // stats line (per-game values only)
    var bankClears = (snap.banks && snap.banks.left ? snap.banks.left.clears : 0) + (snap.banks && snap.banks.right ? snap.banks.right.clears : 0);
    ctx.textBaseline = 'alphabetic';
    ctx.font = '500 15px ' + FONT_CJK;
    ctx.fillStyle = 'rgba(190,212,255,0.85)';
    ctx.fillText('最佳连击 ×' + (snap.comboBest || 0) + '   ·   清空靶组 ' + bankClears + '   ·   倍率 ×' + (snap.multiplier || 1) +
      (snap.multiballUsed ? '   ·   MULTIBALL' : ''), 360, py + 368);

    // divider
    var lg = ctx.createLinearGradient(px + 60, 0, px + pw - 60, 0);
    lg.addColorStop(0, 'rgba(34,243,255,0)'); lg.addColorStop(0.5, 'rgba(176,107,255,0.6)'); lg.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.strokeStyle = lg; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px + 60, py + 394); ctx.lineTo(px + pw - 60, py + 394); ctx.stroke();

    // restart prompt
    var rp = 0.55 + 0.45 * Math.sin(t * 4.2);
    roundRect(ctx, 360 - 196, py + 420, 392, 58, 29);
    ctx.fillStyle = 'rgba(26,11,52,0.92)'; ctx.fill();
    ctx.strokeStyle = rgba('#22f3ff', 0.5 + 0.4 * rp); ctx.lineWidth = 2.2; ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = '700 20px ' + FONT_CJK;
    ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#eaf9ff';
    ctx.fillText('按 ENTER / 点击屏幕 重新开始', 360, py + 450);
    ctx.shadowBlur = 0;

    ctx.font = '500 13px ' + FONT_CJK;
    ctx.fillStyle = 'rgba(150,172,232,0.78)';
    ctx.fillText('最高分自动保存到本地存档', 360, py + 520);
    ctx.restore();
  };

  Renderer.prototype._drawFlashes = function (ctx) {
    var fx = this.effects;
    if (!fx || !fx.flashes || !fx.flashes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < fx.flashes.length; i++) {
      var f = fx.flashes[i];
      var a = clamp(f.life / f.maxLife, 0, 1) * (f.strength || 0.25) * 0.55;
      ctx.fillStyle = rgba(f.color, a);
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  };

  /* ======================================================================
   * Main render
   * ==================================================================== */
  Renderer.prototype.render = function (game) {
    var ctx = this.ctx;
    var t = game.time || 0;
    var snap = game.getSnapshot();
    var fx = this.effects;
    var shake = fx ? fx.shake || 0 : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.drawImage(this.staticCanvas, 0, 0);

    var sx = 0, sy = 0;
    if (shake > 0.05) {
      sx = Math.sin(t * 61) * shake * 0.55 + Math.sin(t * 127 + 1.3) * shake * 0.35;
      sy = Math.cos(t * 53) * shake * 0.5 + Math.cos(t * 109 + 0.7) * shake * 0.35;
    }

    /* ---------- playfield layer (clipped + shaken) ---------- */
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 89, W, 1098); ctx.clip();
    ctx.translate(sx, sy);

    this._drawAmbient(ctx, game, t);
    if (fx && fx.drawRings) fx.drawRings(ctx);
    if (fx && fx.drawTrails) fx.drawTrails(ctx, game);

    this._drawLanes(ctx, game, t, snap);
    this._drawGate(ctx, game, t, snap);
    this._drawDrain(ctx, game, t);
    this._drawTargets(ctx, game, t, snap);
    this._drawSlings(ctx, game, t, snap);
    this._drawBumpers(ctx, game, t, snap);
    this._drawPosts(ctx, game, t);
    this._drawDividers(ctx);
    this._drawLaunchLane(ctx, game, t, snap);
    this._drawFlippers(ctx, game, t);
    this._drawBalls(ctx, game, t, snap);
    this._drawLaunchOverlay(ctx, game, t, snap);
    if (fx && fx.drawParticles) fx.drawParticles(ctx);
    if (fx && fx.drawFloaters) fx.drawFloaters(ctx);
    ctx.restore();

    // additive screen flashes
    this._drawFlashes(ctx);

    // HUD + controls stay steady (not shaken)
    this._drawHud(ctx, game, t, snap);
    this._drawControls(ctx, game, t, snap);

    if (snap.mode === 'gameover') this._drawGameOver(ctx, game, t, snap);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    return snap;
  };

  Renderer.prototype.onGameEvent = function (evt) { /* effects layer handles all event visuals */ };

  function create(canvas, ctx, game, opts) {
    return new Renderer(canvas, ctx, game, opts);
  }

  var api = { create: create, Renderer: Renderer };
  root.CyberRenderer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);