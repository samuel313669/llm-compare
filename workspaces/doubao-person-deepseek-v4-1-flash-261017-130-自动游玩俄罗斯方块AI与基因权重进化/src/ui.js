/* =====================================================================
 * TetriEvo AI — Stage 4: UI controller, canvas renderers, charts and modes
 * Pure vanilla JS + Canvas. Depends on TE (engine.js, ai.js, evolution.js).
 * ===================================================================== */
(function (global) {
  'use strict';
  var TE = global.TetriEvo;
  if (!TE || typeof document === 'undefined') return;

  var COLS = TE.COLS, ROWS = TE.ROWS, SHAPES = TE.SHAPES, COLORS = TE.COLORS;
  var GENE_META = TE.GENE_META, TYPE_NAMES = TE.TYPE_NAMES;
  var FONT_MONO = '"Cascadia Mono","JetBrains Mono",Consolas,monospace';
  var FONT_SANS = '"Segoe UI","Microsoft YaHei",sans-serif';
  var HIGH_KEY = 'tetrievo.high.v1';
  var INITIAL_MASTER_SEED = 20261224;
  var INITIAL_VS_SEED = 20261224;

  // ------------------------------------------------------------------ helpers
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function signed(v, digits) { var s = Number(v).toFixed(digits); return (v >= 0 ? '+' : '') + s; }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function seedHex(seed) { return '0x' + ((seed >>> 0).toString(16).toUpperCase().padStart(8, '0')); }
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }
  function rgbOf(hex) {
    var s = hex.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function mixRgb(rgb, target, amt) {
    return [Math.round(rgb[0] + (target[0] - rgb[0]) * amt), Math.round(rgb[1] + (target[1] - rgb[1]) * amt), Math.round(rgb[2] + (target[2] - rgb[2]) * amt)];
  }
  function hexA(hex, a) {
    var c = rgbOf(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function pathRoundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Precomputed block palette (base / bevel highlight / bevel shadow).
  var PALETTE = [null];
  (function () {
    for (var t = 1; t <= 7; t++) {
      var rgb = rgbOf(COLORS[t]);
      var light = mixRgb(rgb, [255, 255, 255], 0.55);
      var dark = mixRgb(rgb, [0, 0, 0], 0.45);
      PALETTE[t] = {
        base: COLORS[t],
        light: 'rgb(' + light[0] + ',' + light[1] + ',' + light[2] + ')',
        dark: 'rgb(' + dark[0] + ',' + dark[1] + ',' + dark[2] + ')'
      };
    }
  })();

  function drawBlock(ctx, x, y, s, type, opts) {
    var p = PALETTE[type];
    if (!p) return;
    var alpha = opts && opts.alpha != null ? opts.alpha : 1;
    if (alpha <= 0.001) return;
    ctx.globalAlpha = alpha;
    if (opts && opts.glow) { ctx.shadowColor = p.base; ctx.shadowBlur = s * 0.42; }
    if (s < 12) {
      // fast path for tiny mini-board cells
      var pad = 0.5, bx = x + pad, by = y + pad, bs = s - pad * 2;
      ctx.fillStyle = p.base;
      ctx.fillRect(bx, by, bs, bs);
      if (ctx.shadowBlur) { ctx.shadowBlur = 0; ctx.fillStyle = p.base; ctx.fillRect(bx, by, bs, bs); }
      ctx.fillStyle = p.light;
      ctx.fillRect(bx, by, bs, Math.max(1, bs * 0.22));
      ctx.fillRect(bx, by, Math.max(1, bs * 0.2), bs);
      ctx.fillStyle = p.dark;
      ctx.fillRect(bx, by + bs - Math.max(1, bs * 0.22), bs, Math.max(1, bs * 0.22));
      ctx.fillRect(bx + bs - Math.max(1, bs * 0.18), by, Math.max(1, bs * 0.18), bs);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, Math.max(1, bs - 1), Math.max(1, bs - 1));
    } else {
      var pad2 = Math.max(1, s * 0.045);
      var bx2 = x + pad2, by2 = y + pad2, bs2 = s - pad2 * 2, r = Math.max(2, s * 0.13);
      ctx.fillStyle = p.base;
      pathRoundRect(ctx, bx2, by2, bs2, bs2, r);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = p.light;
      pathRoundRect(ctx, bx2 + 1.5, by2 + 1.5, bs2 - 3, Math.max(1.5, bs2 * 0.12), r * 0.5);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillRect(bx2 + 1.5, by2 + 1.5, Math.max(1.5, bs2 * 0.1), bs2 - 3);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.dark;
      ctx.fillRect(bx2 + 2, by2 + bs2 - Math.max(1.5, bs2 * 0.14) - 1.5, bs2 - 4, Math.max(1.5, bs2 * 0.14));
      ctx.fillRect(bx2 + bs2 - Math.max(1.5, bs2 * 0.12) - 1.5, by2 + 2, Math.max(1.5, bs2 * 0.12), bs2 - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(bx2 + bs2 * 0.2, by2 + bs2 * 0.16, Math.max(1.5, bs2 * 0.16), Math.max(1, bs2 * 0.08));
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      pathRoundRect(ctx, bx2 + 0.5, by2 + 0.5, bs2 - 1, bs2 - 1, r);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      pathRoundRect(ctx, bx2 + 1.5, by2 + 1.5, bs2 - 3, bs2 - 3, r * 0.7);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 1;
  }

  // Cached board backdrop (gradient + grid).
  var bgCache = {};
  function getBoardBg(w, h, cell, dpr) {
    var key = w + 'x' + h + '@' + cell + 'x' + dpr;
    if (bgCache[key]) return bgCache[key];
    var c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b1529');
    g.addColorStop(0.55, '#070e1d');
    g.addColorStop(1, '#040811');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    for (var col = 0; col < COLS; col += 2) {
      x.fillStyle = 'rgba(96,146,255,0.028)';
      x.fillRect(col * cell, 0, cell, h);
    }
    x.lineWidth = 1;
    x.strokeStyle = 'rgba(112,152,235,0.075)';
    x.beginPath();
    for (var cc = 1; cc < COLS; cc++) {
      var px = Math.round(cc * cell) + 0.5;
      x.moveTo(px, 0); x.lineTo(px, h);
    }
    for (var rr = 1; rr < ROWS; rr++) {
      var py = Math.round(rr * cell) + 0.5;
      x.moveTo(0, py); x.lineTo(w, py);
    }
    x.stroke();
    var gd = x.createLinearGradient(0, h - cell * 3, 0, h);
    gd.addColorStop(0, 'rgba(255,62,165,0)');
    gd.addColorStop(1, 'rgba(255,62,165,0.06)');
    x.fillStyle = gd;
    x.fillRect(0, h - cell * 3, w, cell * 3);
    x.strokeStyle = 'rgba(96,150,255,0.25)';
    x.strokeRect(0.5, 0.5, w - 1, h - 1);
    bgCache[key] = c;
    return c;
  }

  function prepCanvas(canvas, w, h) {
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // ------------------------------------------------------------------ Fx layer
  function Fx() {
    this.particles = [];
    this.flashes = [];
    this.popups = [];
  }
  Fx.prototype.clear = function () {
    this.particles.length = 0;
    this.flashes.length = 0;
    this.popups.length = 0;
  };
  Fx.prototype.addLock = function (ev, o) {
    if (!ev || ev.type !== 'lock') return;
    o = o || {};
    var color = COLORS[ev.pieceType] || '#ffffff';
    var cell = o.cell || 32;
    var w = o.w || cell * COLS;
    var mini = !!o.mini;
    if (ev.count > 0) {
      this.flashes.push({ rows: ev.clearedRows.slice(), t: 0, dur: ev.tetris ? 0.36 : 0.27, tetris: ev.tetris });
      if (this.flashes.length > 5) this.flashes.shift();
      var perRow = mini ? 3 : 9;
      var maxP = mini ? 60 : 420;
      for (var k = 0; k < ev.clearedRows.length; k++) {
        var r = ev.clearedRows[k];
        for (var j = 0; j < perRow; j++) {
          if (this.particles.length >= maxP) break;
          var px = (0.08 + Math.random() * 0.84) * w;
          var py = (r + 0.5) * cell;
          var ang = Math.random() * Math.PI * 2;
          var sp = (mini ? 40 : 90) + Math.random() * (mini ? 90 : 190);
          var pal = [color, '#ffffff', '#ffe36e', color];
          var life = 0.38 + Math.random() * (mini ? 0.3 : 0.48);
          this.particles.push({
            x: px, y: py,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp * 0.7 - (mini ? 30 : 70),
            g: mini ? 260 : 520,
            life: life, maxLife: life,
            size: (mini ? 1.2 : 2.1) + Math.random() * (mini ? 1.4 : 2.9),
            color: pal[(Math.random() * pal.length) | 0]
          });
        }
      }
    }
    if (o.popups && (ev.tetris || ev.count >= 2 || ev.combo >= 2)) {
      var text, dur;
      if (ev.tetris) { text = ev.combo > 1 ? 'TETRIS! ×' + ev.combo : 'TETRIS!'; dur = 1.2; }
      else if (ev.count === 3) { text = 'TRIPLE!'; dur = 0.9; }
      else if (ev.count === 2) { text = 'DOUBLE!'; dur = 0.85; }
      else { text = 'COMBO ×' + ev.combo; dur = 0.8; }
      // Only one callout at a time: a newer clear replaces the previous banner so
      // high-speed bursts (10x / 100x) never stack unreadable overlapping text.
      this.popups.length = 0;
      this.popups.push({ text: text, sub: ev.scoreGained > 0 ? '+' + ev.scoreGained : '', t: 0, dur: dur, tetris: ev.tetris });
    }
  };
  Fx.prototype.update = function (dt) {
    var i, p;
    for (i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].t += dt;
      if (this.flashes[i].t >= this.flashes[i].dur) this.flashes.splice(i, 1);
    }
    for (i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].t += dt;
      if (this.popups[i].t >= this.popups[i].dur) this.popups.splice(i, 1);
    }
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  };
  Fx.prototype.drawFlashes = function (ctx, w, cell) {
    if (!this.flashes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.flashes.length; i++) {
      var f = this.flashes[i];
      var k = 1 - f.t / f.dur;
      var a = Math.max(0, k);
      for (var j = 0; j < f.rows.length; j++) {
        var y = f.rows[j] * cell;
        var g = ctx.createLinearGradient(0, y, 0, y + cell);
        if (f.tetris) {
          g.addColorStop(0, 'rgba(255,210,74,0)');
          g.addColorStop(0.5, 'rgba(255,235,160,' + (0.72 * a).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(255,62,165,0)');
        } else {
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(0.5, 'rgba(215,242,255,' + (0.5 * a).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(56,232,255,0)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, y, w, cell);
      }
    }
    ctx.restore();
  };
  Fx.prototype.drawParticles = function (ctx) {
    if (!this.particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var a = clamp(p.life / p.maxLife * 1.5, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  };
  Fx.prototype.drawPopups = function (ctx, w, h, cell) {
    for (var i = 0; i < this.popups.length; i++) {
      var pop = this.popups[i];
      var t = pop.t / pop.dur;
      var alpha = t < 0.12 ? t / 0.12 : (t > 0.66 ? Math.max(0, (1 - t) / 0.34) : 1);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var size = cell * (pop.tetris ? 1.12 : 0.84);
      ctx.font = '900 italic ' + Math.round(size) + 'px "Segoe UI","Arial Black",sans-serif';
      var y = h * 0.40 - t * cell * 1.5;
      if (pop.tetris) {
        ctx.shadowColor = '#ff3ea5';
        ctx.shadowBlur = 26;
        ctx.lineWidth = Math.max(3, cell * 0.085);
        ctx.strokeStyle = '#ffe36e';
        ctx.strokeText(pop.text, w / 2, y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pop.text, w / 2, y);
      } else {
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 20;
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.strokeStyle = 'rgba(6,20,38,0.85)';
        ctx.strokeText(pop.text, w / 2, y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pop.text, w / 2, y);
      }
      if (pop.sub) {
        ctx.shadowColor = pop.tetris ? '#ffd24a' : '#38e8ff';
        ctx.shadowBlur = 12;
        ctx.font = '800 ' + Math.round(cell * 0.55) + 'px ' + FONT_MONO;
        ctx.fillStyle = '#ffe36e';
        ctx.fillText(pop.sub, w / 2, y + size * 0.86);
      }
      ctx.restore();
    }
  };

  // ------------------------------------------------------------------ board rendering
  function drawPlanGhosts(ctx, top3, cell, w, h) {
    var placed = [];
    for (var i = top3.length - 1; i >= 0; i--) drawGhost(ctx, top3[i], i, cell, w, h, placed);
  }
  function rectsOverlap(a, b) {
    return !(a.x + a.w + 2 <= b.x || b.x + b.w + 2 <= a.x || a.y + a.h + 2 <= b.y || b.y + b.h + 2 <= a.y);
  }
  function drawGhost(ctx, p, rank, cell, w, h, placed) {
    var color = COLORS[p.type] || '#ffffff';
    var best = rank === 0;
    var minC = COLS, maxC = 0, minR = ROWS, maxR = 0;
    var k, idx, c, r;
    for (k = 0; k < p.cells.length; k++) {
      idx = p.cells[k]; r = (idx / COLS) | 0; c = idx % COLS;
      if (c < minC) minC = c; if (c > maxC) maxC = c;
      if (r < minR) minR = r; if (r > maxR) maxR = r;
    }
    ctx.save();
    if (best) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = hexA(color, 0.20);
      for (k = 0; k < p.cells.length; k++) {
        idx = p.cells[k]; r = (idx / COLS) | 0; c = idx % COLS;
        pathRoundRect(ctx, c * cell + 1.5, r * cell + 1.5, cell - 3, cell - 3, Math.max(2, cell * 0.14));
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1.6, cell * 0.065);
      ctx.strokeStyle = hexA(color, 0.98);
      for (k = 0; k < p.cells.length; k++) {
        idx = p.cells[k]; r = (idx / COLS) | 0; c = idx % COLS;
        pathRoundRect(ctx, c * cell + 1.5, r * cell + 1.5, cell - 3, cell - 3, Math.max(2, cell * 0.14));
        ctx.stroke();
      }
      var bx = minC * cell + 1, by = minR * cell + 1, bw = (maxC - minC + 1) * cell - 2, bh = (maxR - minR + 1) * cell - 2;
      var L = Math.min(cell * 0.55, 12);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, by + L); ctx.lineTo(bx, by); ctx.lineTo(bx + L, by);
      ctx.moveTo(bx + bw - L, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + L);
      ctx.moveTo(bx + bw, by + bh - L); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - L, by + bh);
      ctx.moveTo(bx + L, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - L);
      ctx.stroke();
    } else {
      ctx.fillStyle = hexA(color, rank === 1 ? 0.09 : 0.06);
      ctx.strokeStyle = hexA(color, rank === 1 ? 0.72 : 0.5);
      ctx.lineWidth = rank === 1 ? 1.4 : 1.1;
      ctx.setLineDash([Math.max(3, cell * 0.14), Math.max(3, cell * 0.12)]);
      for (k = 0; k < p.cells.length; k++) {
        idx = p.cells[k]; r = (idx / COLS) | 0; c = idx % COLS;
        pathRoundRect(ctx, c * cell + 1.5, r * cell + 1.5, cell - 3, cell - 3, Math.max(2, cell * 0.14));
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    // compact score label pill
    var text = '#' + (rank + 1) + ' ' + signed(p.score, 1);
    var fs = best ? Math.max(10, Math.round(cell * 0.35)) : Math.max(9, Math.round(cell * 0.31));
    ctx.font = '800 ' + fs + 'px ' + FONT_MONO;
    var tw = ctx.measureText(text).width;
    var lw = tw + 12, lh = fs + 8;
    var minLx = clamp(minC * cell, 3, Math.max(3, w - lw - 3));
    var maxLx = clamp(maxC * cell + cell - lw, 3, Math.max(3, w - lw - 3));
    var aboveY = minR * cell - lh - 2;
    var belowY = Math.min(h - lh - 3, (maxR + 1) * cell + 2);
    var cands = [];
    if (aboveY >= 3) cands.push({ x: minLx, y: aboveY });
    cands.push({ x: minLx, y: belowY });
    if (maxLx !== minLx) { if (aboveY >= 3) cands.push({ x: maxLx, y: aboveY }); cands.push({ x: maxLx, y: belowY }); }
    for (var s = 1; s <= 3; s++) {
      var upY = aboveY - s * (lh + 3), dnY = belowY + s * (lh + 3);
      if (upY >= 3) cands.push({ x: minLx, y: upY });
      if (dnY + lh <= h - 3) cands.push({ x: minLx, y: dnY });
    }
    var pick = null;
    for (var ci = 0; ci < cands.length; ci++) {
      var cand = { x: cands[ci].x, y: cands[ci].y, w: lw, h: lh };
      if (cand.y < 2 || cand.y + lh > h - 2) continue;
      var clash = false;
      for (var pi = 0; pi < placed.length; pi++) if (rectsOverlap(cand, placed[pi])) { clash = true; break; }
      if (!clash) { pick = cand; break; }
    }
    if (!pick) pick = { x: minLx, y: clamp(aboveY >= 3 ? aboveY : belowY, 2, Math.max(2, h - lh - 2)), w: lw, h: lh };
    placed.push(pick);
    var lx = pick.x, ly = pick.y;
    ctx.globalAlpha = best ? 1 : 0.88;
    ctx.fillStyle = 'rgba(4,8,18,0.9)';
    pathRoundRect(ctx, lx, ly, lw, lh, 5);
    ctx.fill();
    ctx.strokeStyle = hexA(color, best ? 0.95 : 0.55);
    ctx.lineWidth = 1;
    pathRoundRect(ctx, lx + 0.5, ly + 0.5, lw - 1, lh - 1, 5);
    ctx.stroke();
    ctx.fillStyle = best ? '#ffffff' : hexA(color, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx + lw / 2, ly + lh / 2 + 0.5);
    ctx.restore();
  }
  function drawBoardOverlay(ctx, w, h, title, sub, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,6,14,0.76)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 italic ' + Math.round(w * 0.105) + 'px "Segoe UI","Arial Black",sans-serif';
    ctx.fillStyle = color || '#ff5c7a';
    ctx.shadowColor = color || '#ff5c7a';
    ctx.shadowBlur = 22;
    ctx.fillText(title, w / 2, h * 0.45);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.font = '600 ' + Math.max(10, Math.round(w * 0.042)) + 'px ' + FONT_SANS;
      ctx.fillStyle = '#bdd0f0';
      ctx.fillText(sub, w / 2, h * 0.55);
    }
    ctx.restore();
  }
  function renderBoard(canvas, engine, o) {
    o = o || {};
    var w = o.w, h = o.h, cell = o.cell;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var ctx = prepCanvas(canvas, w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(getBoardBg(w, h, cell, dpr), 0, 0, w, h);
    var board = engine.board, r, c, v, i;
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        v = board[r * COLS + c];
        if (v) drawBlock(ctx, c * cell, r * cell, cell, v, null);
      }
    }
    var alive = !engine.gameOver && engine.current;
    if (alive && o.top3 && o.top3.length) drawPlanGhosts(ctx, o.top3, cell, w, h);
    if (alive && o.ghostPiece) {
      var cur = engine.current, gy = engine.getGhostY(), sh = SHAPES[cur.type][cur.rot];
      ctx.save();
      ctx.fillStyle = hexA(COLORS[cur.type], 0.09);
      ctx.strokeStyle = hexA(COLORS[cur.type], 0.4);
      ctx.lineWidth = 1;
      for (i = 0; i < sh.n; i++) {
        var gx = (cur.x + sh.xs[i]) * cell, gyy = (gy + sh.ys[i]) * cell;
        pathRoundRect(ctx, gx + 2, gyy + 2, cell - 4, cell - 4, Math.max(2, cell * 0.12));
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (alive && o.showCurrent !== false) {
      var cur2 = engine.current;
      var ry = o.renderY != null ? o.renderY : cur2.y;
      var sh2 = SHAPES[cur2.type][cur2.rot];
      for (i = 0; i < sh2.n; i++) {
        var py = ry + sh2.ys[i];
        if (py >= 0) drawBlock(ctx, (cur2.x + sh2.xs[i]) * cell, py * cell, cell, cur2.type, { glow: !o.mini });
      }
    }
    if (o.fx) {
      o.fx.drawFlashes(ctx, w, cell);
      o.fx.drawParticles(ctx);
      if (!o.mini) o.fx.drawPopups(ctx, w, h, cell);
    }
    if (engine.gameOver && o.overlay) drawBoardOverlay(ctx, w, h, o.overlay.title, o.overlay.sub, o.overlay.color);
  }

  function drawPreviewPiece(ctx, type, rot, x0, y0, w, h, cell, alpha) {
    if (!type) return;
    var sh = SHAPES[type][rot || 0];
    var minX = 9, maxX = -1, minY = 9, maxY = -1, i;
    for (i = 0; i < sh.n; i++) {
      if (sh.xs[i] < minX) minX = sh.xs[i];
      if (sh.xs[i] > maxX) maxX = sh.xs[i];
      if (sh.ys[i] < minY) minY = sh.ys[i];
      if (sh.ys[i] > maxY) maxY = sh.ys[i];
    }
    var pw = (maxX - minX + 1) * cell, ph = (maxY - minY + 1) * cell;
    var ox = x0 + (w - pw) / 2 - minX * cell;
    var oy = y0 + (h - ph) / 2 - minY * cell;
    for (i = 0; i < sh.n; i++) {
      drawBlock(ctx, ox + sh.xs[i] * cell, oy + sh.ys[i] * cell, cell, type, { alpha: alpha == null ? 1 : alpha });
    }
  }

  // ------------------------------------------------------------------ global state
  var state = { mode: 'master', master: null, evo: null, versus: null };
  var high = { master: 0, evo: 0, versus: 0 };

  function loadHigh() {
    try {
      var raw = global.localStorage.getItem(HIGH_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          high.master = +o.master || 0;
          high.evo = +o.evo || 0;
          high.versus = +o.versus || 0;
        }
      }
    } catch (e) { /* storage unavailable: keep in-memory records */ }
  }
  var lastSaveAt = 0, saveQueued = false;
  function saveHighNow() {
    lastSaveAt = Date.now();
    try { global.localStorage.setItem(HIGH_KEY, JSON.stringify(high)); } catch (e) { /* ignore */ }
  }
  function saveHigh() {
    var now = Date.now();
    if (now - lastSaveAt < 250) {
      if (!saveQueued) {
        saveQueued = true;
        setTimeout(function () { saveQueued = false; saveHighNow(); }, 270);
      }
      return;
    }
    saveHighNow();
  }
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toast._timer) clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  // ================================================================== MASTER MODE
  function resetMaster(seed) {
    var prev = state.master;
    var weights = prev ? TE.cloneWeights(prev.weights) : TE.cloneWeights(TE.CHAMPION_WEIGHTS);
    var speed = prev ? prev.speed : 1;
    var source = prev && prev.weightsSource ? prev.weightsSource : 'champion';
    var autoCount = prev ? (prev.autoRestartCount || 0) : 0;
    seed = (seed >>> 0) || INITIAL_MASTER_SEED;
    var engine = new TE.TetrisEngine(seed);
    var m = {
      engine: engine, weights: weights, weightsSource: source, speed: speed, seed: seed,
      elapsed: 0, thinkDirty: true, overAt: 0, fx: new Fx(), player: null,
      lastRenderedKey: '', autoRestartCount: autoCount
    };
    state.master = m;
    m.player = new TE.AutoPlayer(engine, function () { return state.master.weights; }, {
      speed: speed, stepMs: 64, fallMs: 150,
      onDecision: function () { state.master.thinkDirty = true; }
    });
    m.thinkDirty = true;
    setText('master-seed', seedHex(engine.seed));
    syncSliders();
    updateWeightsBadge();
    updateMasterSpeedButtons();
  }

  function updateMasterSpeedButtons() {
    var m = state.master;
    if (!m) return;
    $$('#master-speed button').forEach(function (b) {
      b.classList.toggle('active', +b.dataset.speed === m.speed);
    });
  }

  function syncSliders() {
    var m = state.master;
    if (!m) return;
    GENE_META.forEach(function (meta) {
      var input = $('.sl-range[data-gene="' + meta.key + '"]');
      if (!input) return;
      var v = m.weights[meta.key];
      input.value = String(v);
      var p = ((v - meta.min) / (meta.max - meta.min)) * 100;
      input.style.setProperty('--p', clamp(p, 0, 100).toFixed(2) + '%');
      var row = input.closest('.slider-row');
      if (row) {
        var valEl = row.querySelector('.sl-val');
        if (valEl) valEl.textContent = signed(v, 3);
      }
    });
  }
  function updateWeightsBadge() {
    var m = state.master;
    if (!m) return;
    var el = $('#weights-badge');
    if (!el) return;
    var s = m.weightsSource || 'custom';
    if (s === 'champion') { el.textContent = '冠军默认'; el.className = 'chip elite'; }
    else if (s === 'random') { el.textContent = '随机权重'; el.className = 'chip dead'; }
    else if (s.charAt(0) === '#') { el.textContent = '已装载 ' + s; el.className = 'chip offspring'; }
    else { el.textContent = '自定义权重'; el.className = 'chip'; }
  }

  function onSliderInput(key, value) {
    var meta = null;
    for (var i = 0; i < GENE_META.length; i++) if (GENE_META[i].key === key) meta = GENE_META[i];
    if (!meta) return;
    var m = state.master;
    m.weights[key] = Math.round(clamp(value, meta.min, meta.max) * 1000) / 1000;
    m.weightsSource = 'custom';
    updateWeightsBadge();
    m.thinkDirty = true;
    if (m.engine.gameOver) resetMaster((m.seed + 1) >>> 0);
    else m.player.invalidate();
    syncSliders();
  }

  function applyMasterWeights(w, source) {
    var m = state.master;
    var clean = {};
    GENE_META.forEach(function (meta) {
      var v = +w[meta.key];
      if (!isFinite(v)) v = 0;
      clean[meta.key] = Math.round(clamp(v, meta.min, meta.max) * 1000) / 1000;
    });
    m.weights = clean;
    m.weightsSource = source || 'custom';
    syncSliders();
    updateWeightsBadge();
    m.thinkDirty = true;
    if (m.engine.gameOver) resetMaster((m.seed + 1) >>> 0);
    else m.player.invalidate();
  }

  function pieceGlyph(type, rot) {
    var sh = SHAPES[type][rot || 0];
    var minX = 9, maxX = -1, minY = 9, maxY = -1, i, x, y;
    var set = {};
    for (i = 0; i < sh.n; i++) {
      x = sh.xs[i]; y = sh.ys[i];
      set[x + ',' + y] = true;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    var cols = maxX - minX + 1, rows = maxY - minY + 1;
    var cells = '';
    for (y = minY; y <= maxY; y++) {
      for (x = minX; x <= maxX; x++) {
        if (set[x + ',' + y]) cells += '<i style="background:' + COLORS[type] + '"></i>';
        else cells += '<i class="empty"></i>';
      }
    }
    return '<span class="pgrid" style="grid-template-columns:repeat(' + cols + ',7px);grid-template-rows:repeat(' + rows + ',7px)">' + cells + '</span>';
  }

  function top3ItemHTML(c, i) {
    var minC = COLS, maxC = 0;
    for (var k = 0; k < c.cells.length; k++) {
      var col = c.cells[k] % COLS;
      if (col < minC) minC = col;
      if (col > maxC) maxC = col;
    }
    var orient;
    if (c.type === 1) orient = (c.rot % 2 === 0) ? '横放' : '竖放';
    else if (c.type === 2) orient = '方块';
    else orient = '旋转 ' + (c.rot * 90) + '°';
    var title = '<b>' + TYPE_NAMES[c.type] + '</b> ' + orient + ' · 列 ' + minC + (maxC !== minC ? '–' + maxC : '') +
      (c.cleared ? ' · <em>消 ' + c.cleared + ' 行</em>' : '') +
      (c.useHold ? '<span class="hold-tag">HOLD 互换</span>' : '');
    var feat = 'H ' + c.features.height + ' · L ' + c.features.lines + ' · 空洞 ' + c.features.holes + ' · 凹凸 ' + c.features.bumpiness;
    var cls = i === 0 ? 'best' : (i === 1 ? 'second' : 'third');
    return '<div class="top3-item ' + cls + '" style="--pc:' + COLORS[c.type] + '">' +
      '<div class="t3-rank">#' + (i + 1) + '</div>' +
      '<div class="t3-glyph">' + pieceGlyph(c.type, c.rot) + '</div>' +
      '<div class="t3-main"><div class="t3-title">' + title + '</div><div class="t3-feat">' + feat + '</div></div>' +
      '<div class="t3-score"><b>' + signed(c.score, 2) + '</b><span>SCORE</span></div>' +
      '</div>';
  }

  function explainHTML(top3) {
    if (top3.length < 2) return '当前盘面仅 1 个合法落点。';
    var a = top3[0], b = top3[1], fa = a.features, fb = b.features;
    var diff = a.score - b.score;
    var lead = Math.abs(diff) < 0.005
      ? '#1 与 #2 综合得分持平（按枚举顺序优先入选）'
      : '#1 为何胜出？较 #2 综合领先 <b>' + signed(diff, 2) + '</b>';
    return lead + '　高度 <em>' + fa.height + ' vs ' + fb.height +
      '</em> · 消行 <em>' + fa.lines + ' vs ' + fb.lines + '</em> · 空洞 <em>' + fa.holes + ' vs ' + fb.holes +
      '</em> · 凹凸 <em>' + fa.bumpiness + ' vs ' + fb.bumpiness + '</em>';
  }

  function breakdownHTML(plan, weights) {
    var entries = [];
    var maxAbs = 1e-6;
    GENE_META.forEach(function (meta) {
      var val, contrib;
      if (meta.key === 'wH') { val = plan.features.height; contrib = plan.contrib.h; }
      else if (meta.key === 'wL') { val = plan.features.lines; contrib = plan.contrib.l; }
      else if (meta.key === 'wHoles') { val = plan.features.holes; contrib = plan.contrib.holes; }
      else { val = plan.features.bumpiness; contrib = plan.contrib.b; }
      if (Math.abs(contrib) > maxAbs) maxAbs = Math.abs(contrib);
      entries.push({ meta: meta, val: val, contrib: contrib, w: weights[meta.key] });
    });
    return entries.map(function (e) {
      var pct = Math.abs(e.contrib) / maxAbs * 48;
      var left = e.contrib >= 0 ? 50 : 50 - pct;
      return '<div class="bd-row" style="--c:' + e.meta.color + '">' +
        '<div class="bd-name"><i class="dot"></i>' + e.meta.feature + '<em>' + e.meta.symbol + '</em></div>' +
        '<div class="bd-calc"><b>' + e.val + '</b><span>×</span><span>' + signed(e.w, 3) + '</span><span>=</span><strong class="' + (e.contrib < 0 ? 'neg' : '') + '">' + signed(e.contrib, 2) + '</strong></div>' +
        '<div class="bd-bar"><i class="bd-zero"></i><i class="bd-fill" style="left:' + left.toFixed(1) + '%;width:' + pct.toFixed(1) + '%"></i></div>' +
        '</div>';
    }).join('');
  }
  function emptyBreakdownHTML() {
    return GENE_META.map(function (meta) {
      return '<div class="bd-row" style="--c:' + meta.color + '">' +
        '<div class="bd-name"><i class="dot"></i>' + meta.feature + '<em>' + meta.symbol + '</em></div>' +
        '<div class="bd-calc"><b>—</b><span>×</span><span>—</span><span>=</span><strong>—</strong></div>' +
        '<div class="bd-bar"><i class="bd-zero"></i></div></div>';
    }).join('');
  }

  function renderThinkMaster() {
    var m = state.master, p = m.player, top3 = p.top3 || [], plan = p.plan;
    m.thinkDirty = false;
    setText('think-cands', '候选 ' + (p.totalCandidates || 0));
    setText('master-pieces', String(m.engine.pieces));
    setText('master-decisions', String(p.decisionSeq));
    setText('master-cands', String(p.totalCandidates || 0));
    var key = p.decisionSeq + '|' + top3.length + '|' + (m.engine.gameOver ? 'x' : 'a');
    if (key === m.lastRenderedKey) return;
    m.lastRenderedKey = key;
    var listEl = $('#top3-list'), bdEl = $('#feature-breakdown'), exEl = $('#think-explain');
    if (!top3.length || !plan) {
      listEl.innerHTML = '<div class="empty-think">' + (m.engine.gameOver ? 'AI 已顶出 · 即将自动重启（拖动权重可立即重开）' : '等待 AI 枚举落点…') + '</div>';
      bdEl.innerHTML = emptyBreakdownHTML();
      exEl.innerHTML = m.engine.gameOver
        ? '当前权重让 AI 迅速自埋空洞并顶出。把 wHoles / wH / wB 拖回负值区域，或点击「恢复冠军默认权重」。'
        : '正在枚举合法落点…';
      setText('master-caption', m.engine.gameOver ? 'GAME OVER · 即将自动重启' : '等待决策…');
      setText('master-combo-badge', '');
      return;
    }
    listEl.innerHTML = top3.map(function (c, i) { return top3ItemHTML(c, i); }).join('');
    exEl.innerHTML = explainHTML(top3);
    bdEl.innerHTML = breakdownHTML(plan, m.weights);
    setText('master-caption', '决策 #' + p.decisionSeq + ' · 枚举 ' + p.totalCandidates + ' 落点 · 最优 #1 得分 ' + signed(plan.score, 2));
    var badge = '';
    if (m.engine.combo >= 2) badge = 'COMBO ×' + m.engine.combo;
    if (m.engine.tetrisCount > 0) badge = (badge ? badge + ' · ' : '') + 'TETRIS ' + m.engine.tetrisCount;
    setText('master-combo-badge', badge);
  }

  function updateMaster(dt, dtMs, now) {
    var m = state.master;
    m.fx.update(dt);
    if (!m.engine.gameOver) {
      m.elapsed += dt;
      var events = m.player.update(dtMs);
      for (var i = 0; i < events.length; i++) m.fx.addLock(events[i], { cell: 34, w: 340, popups: true });
      if (m.engine.gameOver) { m.overAt = now; m.thinkDirty = true; }
    } else {
      if (!m.overAt) m.overAt = now;
      if (now - m.overAt > 1600) {
        m.autoRestartCount++;
        resetMaster((m.seed + 1) >>> 0);
        m = state.master;
      }
    }
    if (m.thinkDirty) renderThinkMaster();
    var txt;
    if (m.engine.gameOver || !m.engine.current) txt = m.engine.gameOver ? 'AI 顶出 · 即将自动重启' : '等待下一块…';
    else if (m.player.phase === 'actions') txt = '执行 ' + TYPE_NAMES[m.engine.current.type] + ' · 剩余 ' + m.player.actions.length + ' 步动作';
    else if (m.player.phase === 'falling') txt = '硬降锁定 ' + TYPE_NAMES[m.engine.current.type] + ' → Y ' + m.player.fallToY;
    else txt = '思考 ' + TYPE_NAMES[m.engine.current.type] + ' · 枚举 ' + m.player.totalCandidates + ' 候选';
    setText('master-phase', txt);
  }

  function drawMasterSidePreviews(engine) {
    var hm = $('#master-hold');
    var hc = prepCanvas(hm, 112, 80);
    hc.clearRect(0, 0, 112, 80);
    var emptyEl = $('#master-hold-empty');
    if (engine.holdType) {
      if (emptyEl) emptyEl.classList.add('hidden');
      drawPreviewPiece(hc, engine.holdType, 0, 0, 0, 112, 80, 17, engine.holdUsed ? 0.42 : 1);
    } else if (emptyEl) {
      emptyEl.classList.remove('hidden');
    }
    var nc = $('#master-next');
    var nctx = prepCanvas(nc, 112, 206);
    nctx.clearRect(0, 0, 112, 206);
    var next = engine.getNext(3), slot = 206 / 3;
    for (var k = 0; k < next.length; k++) {
      if (k > 0) {
        nctx.strokeStyle = 'rgba(92,140,220,0.12)';
        nctx.beginPath();
        nctx.moveTo(14, k * slot);
        nctx.lineTo(98, k * slot);
        nctx.stroke();
      }
      drawPreviewPiece(nctx, next[k], 0, 0, k * slot, 112, slot, 15, k === 0 ? 1 : 0.86);
    }
  }

  function drawMaster(now) {
    var m = state.master;
    var eng = m.engine;
    renderBoard($('#master-canvas'), eng, {
      w: 340, h: 680, cell: 34, fx: m.fx,
      top3: m.player.top3,
      renderY: m.player.getRenderY(),
      overlay: eng.gameOver ? { title: 'GAME OVER', sub: 'AI 顶出 · 即将自动重启', color: '#ff5c7a' } : null
    });
    drawMasterSidePreviews(eng);
  }

  // ================================================================== EVOLUTION MODE
  function statusText(s) { return s === 'alive' ? '存活' : (s === 'capped' ? '已达标' : '阵亡'); }
  function statusClass(s) { return s === 'alive' ? 'alive' : (s === 'capped' ? 'capped' : 'dead'); }

  function buildEvoCards() {
    var grid = $('#evo-grid');
    grid.innerHTML = '';
    var cards = [];
    for (var i = 0; i < 9; i++) {
      var el = document.createElement('div');
      el.className = 'evo-card';
      el.dataset.index = String(i);
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', '个体 #' + (i + 1));
      var segs = GENE_META.map(function (m) {
        return '<i class="gene-seg" style="--c:' + m.color + '"><b></b></i>';
      }).join('');
      el.innerHTML = '<canvas class="evo-canvas" width="90" height="180"></canvas>' +
        '<div class="evo-card-info">' +
        '<div class="evo-row1"><span class="evo-id">#' + (i + 1) + '</span><span class="evo-tag">初代</span><span class="evo-lines"><b>0</b> 行</span></div>' +
        '<div class="evo-row2"><span class="evo-score">0 分</span><span class="evo-status alive">存活</span></div>' +
        '<div class="evo-barcode">' + segs + '</div>' +
        '</div>';
      grid.appendChild(el);
      var card = {
        index: i, el: el, canvas: el.querySelector('canvas'), fx: new Fx(),
        segs: Array.prototype.slice.call(el.querySelectorAll('.gene-seg b')), cache: {}
      };
      el.addEventListener('click', (function (idx) { return function () { selectEvoIndividual(idx); }; })(i));
      el.addEventListener('keydown', (function (idx) {
        return function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectEvoIndividual(idx); }
        };
      })(i));
      cards.push(card);
    }
    return cards;
  }

  function buildInspGenome() {
    var wrap = $('#insp-genome');
    wrap.innerHTML = '';
    GENE_META.forEach(function (meta) {
      var cell = document.createElement('div');
      cell.className = 'g-cell';
      cell.style.setProperty('--c', meta.color);
      cell.innerHTML = '<div class="g-top"><i class="dot"></i>' + meta.short + '<em>' + meta.feature + ' · ' + meta.symbol + '</em><span class="g-val">0.000</span></div>' +
        '<div class="g-bar"><i class="g-zero"></i><i class="g-fill"></i></div>';
      wrap.appendChild(cell);
      var z = cell.querySelector('.g-zero');
      if (meta.min < 0) z.style.left = (((0 - meta.min) / (meta.max - meta.min)) * 100).toFixed(2) + '%';
      else z.style.display = 'none';
    });
  }

  function setGenomeBars(values) {
    var cells = $('#insp-genome').children;
    GENE_META.forEach(function (meta, idx) {
      var cell = cells[idx];
      if (!cell) return;
      var v = +values[meta.key] || 0;
      var frac = clamp((v - meta.min) / (meta.max - meta.min), 0, 1);
      var fill = cell.querySelector('.g-fill');
      if (meta.min < 0) {
        var zeroFrac = (0 - meta.min) / (meta.max - meta.min);
        var l = Math.min(frac, zeroFrac), w = Math.abs(frac - zeroFrac);
        fill.style.left = (l * 100).toFixed(2) + '%';
        fill.style.width = (w * 100).toFixed(2) + '%';
      } else {
        fill.style.left = '0%';
        fill.style.width = (frac * 100).toFixed(2) + '%';
      }
      cell.querySelector('.g-val').textContent = signed(v, 3);
    });
  }

  function genomeProfile(g) {
    var parts = [];
    parts.push((g.wH < 0 ? '惩罚堆高 ' : '追求堆高 ') + '<b>' + signed(g.wH, 2) + '</b>');
    parts.push((g.wL >= 0.5 ? '重赏消行 ' : '消行奖励偏低 ') + '<b>' + signed(g.wL, 2) + '</b>');
    parts.push((g.wHoles < 0 ? '重罚空洞 ' : '偏爱挖洞 ') + '<b>' + signed(g.wHoles, 2) + '</b>');
    parts.push((g.wB < 0 ? '追求平整 ' : '容忍崎岖 ') + '<b>' + signed(g.wB, 2) + '</b>');
    return '策略画像：' + parts.join(' · ');
  }

  function currentInd() {
    var evo = state.evo, inds = evo.arena.individuals;
    if (evo.selected >= inds.length) evo.selected = inds.length - 1;
    if (evo.selected < 0) evo.selected = 0;
    return inds[evo.selected];
  }

  function updateInspectorNumbers(ind) {
    setText('insp-lines', String(ind.lines));
    setText('insp-score', fmt(ind.score));
    setText('insp-pieces', String(ind.pieces));
    setText('insp-state', ind.status === 'alive' ? '进行中' : (ind.status === 'capped' ? '已达标 ' + state.evo.arena.capLines + ' 行' : '阵亡'));
    var stEl = $('#insp-status');
    if (stEl && stEl.textContent !== statusText(ind.status)) {
      stEl.textContent = statusText(ind.status);
      stEl.className = 'chip ' + statusClass(ind.status);
    }
    var arena = state.evo.arena, inds = arena.individuals;
    var sum = 0, max = 0;
    for (var i = 0; i < inds.length; i++) {
      sum += inds[i].lines;
      if (inds[i].lines > max) max = inds[i].lines;
    }
    setText('insp-avg-lines', inds.length ? (sum / inds.length).toFixed(1) : '0.0');
    setText('insp-max-lines', String(max));
    var be = arena.bestEver;
    setText('insp-best', be ? '第 ' + be.gen + ' 代 · ' + be.lines + ' 行 / ' + fmt(be.score) + ' 分' : '尚无纪录');
  }

  function renderInspectorRank() {
    var evo = state.evo, arena = evo.arena;
    var ranked = arena.rankIndividuals();
    var html = ranked.map(function (ind, r) {
      return '<button type="button" class="rank-row ' + (ind.index === evo.selected ? 'sel' : '') + '" data-index="' + ind.index + '">' +
        '<span class="rk">' + (r + 1) + '</span>' +
        '<span class="ri">#' + (ind.index + 1) + '</span>' +
        '<span class="rtag ' + (ind.elite ? 'elite' : '') + '">' + (ind.gen === 1 ? '随机创始人' : (ind.elite ? '精英 · 保留' : '杂交后代')) + '</span>' +
        '<span class="rstat ' + statusClass(ind.status) + '">' + statusText(ind.status) + '</span>' +
        '<span class="rlines">' + ind.lines + ' 行</span>' +
        '<span class="rscore">' + fmt(ind.score) + ' 分</span>' +
        '</button>';
    }).join('');
    if (html !== evo.lastRankHtml) {
      $('#evo-rank').innerHTML = html;
      evo.lastRankHtml = html;
    }
  }

  function renderInspectorFull() {
    var evo = state.evo, ind = currentInd();
    setText('insp-index', String(ind.index + 1));
    setText('insp-name', '第 ' + ind.gen + ' 代 · ' + (ind.gen === 1 ? '随机创始人' : (ind.elite ? '精英保留 · Top 3' : '锦标赛杂交后代')));
    var roleEl = $('#insp-elite');
    roleEl.textContent = ind.gen === 1 ? '初代随机' : (ind.elite ? '精英保留' : '交叉 + 变异');
    roleEl.className = 'chip ' + (ind.elite ? 'elite' : (ind.gen === 1 ? 'founder' : 'offspring'));
    var stEl = $('#insp-status');
    stEl.textContent = statusText(ind.status);
    stEl.className = 'chip ' + statusClass(ind.status);
    setGenomeBars(ind.genes);
    $('#insp-profile').innerHTML = genomeProfile(ind.genes);
    updateInspectorNumbers(ind);
    evo.cards.forEach(function (card, i) { card.el.classList.toggle('selected', i === ind.index); });
    evo.lastRankHtml = '';
    renderInspectorRank();
  }

  function selectEvoIndividual(idx) {
    var evo = state.evo;
    if (!evo) return;
    if (idx < 0 || idx >= evo.arena.individuals.length) return;
    evo.selected = idx;
    renderInspectorFull();
  }

  function updateEvoCards(arena) {
    var evo = state.evo;
    for (var i = 0; i < evo.cards.length; i++) {
      var card = evo.cards[i], ind = arena.individuals[i];
      if (!ind) continue;
      var c = card.cache;
      var geneKey = ind.gen + '|' + (ind.elite ? '1' : '0');
      if (c.key !== geneKey) {
        c.key = geneKey;
        var tag = card.el.querySelector('.evo-tag');
        tag.textContent = ind.gen === 1 ? '初代' : (ind.elite ? '精英' : '后代');
        tag.className = 'evo-tag ' + (ind.gen === 1 ? 'founder' : (ind.elite ? 'elite' : 'off'));
        card.el.classList.toggle('is-elite', !!ind.elite);
        GENE_META.forEach(function (meta, k) {
          var v = ind.genes[meta.key];
          var frac = clamp((v - meta.min) / (meta.max - meta.min), 0.02, 1);
          card.segs[k].style.width = (frac * 100).toFixed(1) + '%';
        });
      }
      if (c.lines !== ind.lines) {
        c.lines = ind.lines;
        card.el.querySelector('.evo-lines b').textContent = String(ind.lines);
      }
      if (c.score !== ind.score) {
        c.score = ind.score;
        card.el.querySelector('.evo-score').textContent = fmt(ind.score) + ' 分';
      }
      if (c.status !== ind.status) {
        c.status = ind.status;
        var st = card.el.querySelector('.evo-status');
        st.textContent = statusText(ind.status);
        st.className = 'evo-status ' + statusClass(ind.status);
        card.el.classList.toggle('is-dead', ind.status === 'dead');
        card.el.classList.toggle('is-capped', ind.status === 'capped');
        if (!card.el.classList.contains('selected')) card.el.classList.toggle('is-elite', !!ind.elite);
      }
    }
  }

  function updateEvoToolbar() {
    var evo = state.evo, arena = evo.arena;
    setText('evo-gen', pad2(arena.gen));
    setText('evo-alive', arena.aliveCount() + '/' + arena.popSize);
    setText('evo-cap', arena.capLines + ' 行');
    setText('evo-sigma', (arena.lastSigma > 0 ? arena.lastSigma : 0.13).toFixed(3));
    setText('evo-seed', seedHex(arena.currentSeed || 0));
  }

  function updateTurboButton() {
    var evo = state.evo;
    var btn = $('#btn-turbo');
    if (!btn || !evo) return;
    btn.classList.toggle('on', !!evo.turbo);
    btn.setAttribute('aria-pressed', evo.turbo ? 'true' : 'false');
    btn.innerHTML = '<span class="t-dot"></span>Turbo 加速进化 ' + (evo.turbo ? 'ON' : 'OFF');
  }

  function initEvolution() {
    state.evo = {
      arena: new TE.EvolutionArena({ capLines: 100 }),
      selected: 0, turbo: true, stepAcc: 0, genClock: 0, genPauseUntil: 0,
      chartDirty: true, lastChartAt: 0, lastInspectorAt: 0, lastRankHtml: '',
      cards: buildEvoCards()
    };
    updateTurboButton();
    updateEvoToolbar();
    renderInspectorFull();
  }

  function resetEvolution() {
    var evo = state.evo;
    evo.arena = new TE.EvolutionArena({ capLines: 100 });
    evo.selected = 0;
    evo.stepAcc = 0;
    evo.genClock = 0;
    evo.genPauseUntil = 0;
    evo.chartDirty = true;
    evo.lastChartAt = 0;
    evo.lastInspectorAt = 0;
    evo.lastRankHtml = '';
    for (var i = 0; i < evo.cards.length; i++) {
      evo.cards[i].fx.clear();
      evo.cards[i].cache = {};
    }
    updateTurboButton();
    updateEvoToolbar();
    renderInspectorFull();
    drawEvolutionChart();
    toast('遗传进化已重置：第 1 代 · 9 个随机创始人');
  }

  function loadSelectedToMaster() {
    var evo = state.evo, ind = currentInd();
    var genes = { wH: ind.genes.wH, wL: ind.genes.wL, wHoles: ind.genes.wHoles, wB: ind.genes.wB };
    var label = ind.label, gen = ind.gen;
    applyMasterWeights(genes, label);
    switchMode('master');
    toast('已装载 ' + label + '（第 ' + gen + ' 代）基因权重到单盘大师 · AI 立即按新基因重算');
  }

  function updateEvolution(dt, dtMs, now) {
    var evo = state.evo, arena = evo.arena, i;
    for (i = 0; i < evo.cards.length; i++) evo.cards[i].fx.update(dt);
    if (now >= evo.genPauseUntil) {
      if (arena.allDone()) {
        arena.finishGeneration();
        if (arena.bestEver && arena.bestEver.score > high.evo) {
          high.evo = arena.bestEver.score;
          saveHigh();
        }
        evo.genClock = 0;
        evo.stepAcc = 0;
        evo.genPauseUntil = now + (evo.turbo ? 220 : 520);
        evo.lastChartAt = now;
        evo.lastInspectorAt = now;
        for (i = 0; i < evo.cards.length; i++) evo.cards[i].fx.clear();
        renderInspectorFull();
        drawEvolutionChart();
      } else {
        evo.genClock += dt;
        if (evo.turbo) {
          var budgetEnd = performance.now() + 3.6;
          var guard = 0;
          while (performance.now() < budgetEnd && guard++ < 30) {
            var did = false;
            for (i = 0; i < arena.individuals.length; i++) {
              var ind = arena.individuals[i];
              if (!ind.alive) continue;
              var ev = arena.stepIndividual(ind);
              if (ev) evo.cards[i].fx.addLock(ev, { cell: 9, w: 90, mini: true });
              did = true;
              if (performance.now() >= budgetEnd) break;
            }
            if (!did) break;
          }
        } else {
          evo.stepAcc += dt;
          var interval = 0.085, passes = 0;
          while (evo.stepAcc >= interval && passes < 4) {
            evo.stepAcc -= interval;
            passes++;
            for (i = 0; i < arena.individuals.length; i++) {
              var ind2 = arena.individuals[i];
              if (!ind2.alive) continue;
              var ev2 = arena.stepIndividual(ind2);
              if (ev2) evo.cards[i].fx.addLock(ev2, { cell: 9, w: 90, mini: true });
            }
            if (arena.allDone()) break;
          }
        }
      }
    }
    updateEvoCards(arena);
    updateEvoToolbar();
    if (dtMs > 0 && now - evo.lastInspectorAt > 40) {
      evo.lastInspectorAt = now;
      var ind3 = currentInd();
      updateInspectorNumbers(ind3);
      renderInspectorRank();
    }
    if (now - evo.lastChartAt > 240) {
      evo.lastChartAt = now;
      evo.chartDirty = true;
    }
    if (evo.chartDirty) drawEvolutionChart();
  }

  function drawEvolution(now) {
    var evo = state.evo, arena = evo.arena;
    for (var i = 0; i < evo.cards.length; i++) {
      var card = evo.cards[i], ind = arena.individuals[i];
      if (!ind) continue;
      renderBoard(card.canvas, ind.engine, {
        w: 90, h: 180, cell: 9, fx: card.fx, mini: true, showCurrent: ind.alive
      });
    }
  }

  // ----------------------------------------------------------- evolution chart
  function updateChartMeta() {
    var evo = state.evo, arena = evo.arena, hist = arena.history;
    var legendEl = $('#chart-legend');
    if (legendEl) {
      var html = '<span class="lg"><i style="background:#38e8ff"></i>平均消行</span>' +
        '<span class="lg"><i style="background:#ff3ea5"></i>最高消行</span>';
      GENE_META.forEach(function (meta) {
        var last = hist.length ? hist[hist.length - 1].avgGenes[meta.key] : null;
        html += '<span class="lg"><i style="background:' + meta.color + '"></i>' + meta.symbol + (last != null ? ' <b>' + signed(last, 2) + '</b>' : '') + '</span>';
      });
      legendEl.innerHTML = html;
    }
    var sumEl = $('#chart-summary');
    if (sumEl) {
      var txt;
      if (!hist.length) txt = '第 1 代进行中…';
      else {
        var first = hist[0], last2 = hist[hist.length - 1];
        txt = 'G' + first.gen + ' 均 ' + first.avgLines.toFixed(1) + ' → G' + last2.gen + ' 均 ' + last2.avgLines.toFixed(1) + ' · 最佳 ' + arena.bestEver.lines + ' 行';
      }
      sumEl.textContent = txt;
    }
  }

  function drawEvolutionChart() {
    var evo = state.evo;
    if (!evo) return;
    var canvas = $('#evo-chart');
    if (!canvas) return;
    var W = canvas.clientWidth, H = 112;
    if (W < 60) return;
    evo.chartDirty = false;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var arena = evo.arena, hist = arena.history, cap = arena.capLines;
    var plotTop = 17, plotBot = H - 15, plotH = plotBot - plotTop;
    var splitX = Math.round(W * 0.40);
    var leftX0 = 34, leftX1 = splitX - 18;
    var rightX0 = splitX + 36, rightX1 = W - 10;
    var liveGen = hist.length + 1;
    var xMin = liveGen > 21 ? liveGen - 21 : 1;
    var xMax = liveGen > 21 ? liveGen : Math.max(10, liveGen);
    var spanG = xMax - xMin;

    function xLeft(g) { return leftX0 + (g - xMin) / spanG * (leftX1 - leftX0); }
    function xRight(g) { return rightX0 + (g - xMin) / spanG * (rightX1 - rightX0); }
    function yLines(v) { return plotBot - clamp(v, 0, cap) / cap * plotH; }

    ctx.textBaseline = 'alphabetic';
    // subplot titles
    ctx.font = '700 10px ' + FONT_SANS;
    ctx.fillStyle = '#a9bce0';
    ctx.textAlign = 'left';
    ctx.fillText('每代消行数', leftX0 - 22, 10);
    ctx.fillStyle = '#7f95bd';
    ctx.font = '8px ' + FONT_MONO;
    ctx.fillText('LINES', leftX0 + 42, 10);
    ctx.font = '700 10px ' + FONT_SANS;
    ctx.fillStyle = '#a9bce0';
    ctx.fillText('4 项基因权重收敛', rightX0 - 26, 10);
    ctx.fillStyle = '#7f95bd';
    ctx.font = '8px ' + FONT_MONO;
    ctx.fillText('AVG GENOME', rightX0 + 68, 10);
    // divider
    ctx.strokeStyle = 'rgba(92,140,220,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX + 0.5, 6);
    ctx.lineTo(splitX + 0.5, H - 6);
    ctx.stroke();

    // ---- shared x ticks for both plots
    var xStep = spanG <= 14 ? 1 : 2;
    var startTick = Math.ceil(xMin / xStep) * xStep;
    ctx.font = '8px ' + FONT_MONO;
    ctx.fillStyle = '#566b93';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (var g = startTick; g <= xMax; g += xStep) {
      var lx = xLeft(g), rx = xRight(g);
      ctx.fillText(String(g), lx, H - 3);
      ctx.fillText(String(g), rx, H - 3);
    }

    // ---- left plot: lines per generation
    var ticksY = [0, 0.25, 0.5, 0.75, 1];
    for (var ti = 0; ti < ticksY.length; ti++) {
      var yy = plotBot - ticksY[ti] * plotH;
      ctx.strokeStyle = ti === 0 ? 'rgba(110,150,230,0.24)' : 'rgba(110,150,230,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX0, Math.round(yy) + 0.5);
      ctx.lineTo(leftX1, Math.round(yy) + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#566b93';
      ctx.font = '8px ' + FONT_MONO;
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(cap * ticksY[ti])), leftX0 - 5, yy + 2.5);
    }
    // live generation vertical guide
    var lvx = xLeft(liveGen);
    if (lvx > leftX0 - 1 && lvx <= leftX1 + 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(lvx) + 0.5, plotTop);
      ctx.lineTo(Math.round(lvx) + 0.5, plotBot);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // live stats of the in-progress generation
    var inds = arena.individuals || [];
    var liveSum = 0, liveMax = 0;
    for (var ii = 0; ii < inds.length; ii++) {
      liveSum += inds[ii].lines;
      if (inds[ii].lines > liveMax) liveMax = inds[ii].lines;
    }
    var liveAvg = inds.length ? liveSum / inds.length : 0;
    if (hist.length === 0) {
      ctx.fillStyle = '#6b80a9';
      ctx.font = '9.5px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.fillText('第 1 代厮杀中 · 完成后绘制曲线', (leftX0 + leftX1) / 2, plotTop + plotH * 0.5);
    } else {
      // avg area fill
      var grad = ctx.createLinearGradient(0, plotTop, 0, plotBot);
      grad.addColorStop(0, 'rgba(56,232,255,0.26)');
      grad.addColorStop(1, 'rgba(56,232,255,0.01)');
      ctx.beginPath();
      ctx.moveTo(xLeft(hist[0].gen), plotBot);
      for (var hi = 0; hi < hist.length; hi++) ctx.lineTo(xLeft(hist[hi].gen), yLines(hist[hi].avgLines));
      ctx.lineTo(xLeft(hist[hist.length - 1].gen), plotBot);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // max line
      ctx.save();
      ctx.strokeStyle = '#ff3ea5';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = '#ff3ea5';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      for (hi = 0; hi < hist.length; hi++) {
        var mx = xLeft(hist[hi].gen), my = yLines(hist[hi].maxLines);
        if (hi === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
      }
      ctx.stroke();
      ctx.restore();
      // avg line
      ctx.save();
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#38e8ff';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      for (hi = 0; hi < hist.length; hi++) {
        var ax = xLeft(hist[hi].gen), ay = yLines(hist[hi].avgLines);
        if (hi === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      }
      ctx.stroke();
      ctx.restore();
      // points
      for (hi = 0; hi < hist.length; hi++) {
        var pxm = xLeft(hist[hi].gen), pym = yLines(hist[hi].maxLines), pya = yLines(hist[hi].avgLines);
        ctx.fillStyle = '#ff3ea5';
        ctx.beginPath();
        ctx.arc(pxm, pym, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0a1426';
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pxm, pya, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // end labels
      var last = hist[hist.length - 1];
      var la = xLeft(last.gen), ya = yLines(last.avgLines), ym = yLines(last.maxLines);
      var stacked = Math.abs(ya - ym) < 10;
      var below = stacked || Math.min(ya, ym) < plotTop + 14;
      ctx.font = '700 8.5px ' + FONT_MONO;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(last.avgLines.toFixed(1), la - 4, below ? Math.min(plotBot + 1, ya + 10) : ya - 5);
      ctx.fillStyle = '#ff7cc3';
      ctx.fillText(String(last.maxLines), la - 4, stacked ? Math.min(plotBot + 1, ym + 20) : (below ? Math.min(plotBot + 1, ym + 10) : ym - 5));
    }
    // live markers (hollow) for the running generation
    if (arena.gen >= 1) {
      var lpm = yLines(liveMax), lpa = yLines(liveAvg);
      ctx.fillStyle = '#0a1426';
      ctx.strokeStyle = '#ff3ea5';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.arc(lvx, lpm, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#38e8ff';
      ctx.beginPath(); ctx.arc(lvx, lpa, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }

    // ---- right plot: 4 gene weight convergence curves
    var vals = [0], k, hi2, lo, hiV, spanV, loR, hiR;
    for (hi2 = 0; hi2 < hist.length; hi2++) {
      for (k = 0; k < GENE_META.length; k++) vals.push(hist[hi2].avgGenes[GENE_META[k].key]);
    }
    var liveGenes = null;
    if (inds.length) {
      liveGenes = { wH: 0, wL: 0, wHoles: 0, wB: 0 };
      for (hi2 = 0; hi2 < inds.length; hi2++) {
        for (k = 0; k < GENE_META.length; k++) liveGenes[GENE_META[k].key] += inds[hi2].genes[GENE_META[k].key] / inds.length;
      }
      for (k = 0; k < GENE_META.length; k++) vals.push(liveGenes[GENE_META[k].key]);
    }
    lo = Math.min.apply(null, vals);
    hiV = Math.max.apply(null, vals);
    spanV = Math.max(0.4, hiV - lo);
    loR = Math.floor((lo - spanV * 0.16) * 10) / 10;
    hiR = Math.ceil((hiV + spanV * 0.16) * 10) / 10;
    if (hiR - loR < 0.4) hiR = loR + 0.4;
    if (loR > 0) loR = 0;
    if (loR < 0 && hiR < 0) hiR = 0;
    function yGenes(v) { return plotBot - (v - loR) / (hiR - loR) * plotH; }
    // grid + labels
    var gTicks = [loR, 0, hiR];
    for (ti = 0; ti < gTicks.length; ti++) {
      var gt = gTicks[ti], gy = yGenes(gt);
      ctx.strokeStyle = gt === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(110,150,230,0.10)';
      ctx.lineWidth = 1;
      ctx.setLineDash(gt === 0 ? [4, 4] : []);
      ctx.beginPath();
      ctx.moveTo(rightX0, Math.round(gy) + 0.5);
      ctx.lineTo(rightX1, Math.round(gy) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = gt === 0 ? '#7c92bb' : '#566b93';
      ctx.font = '8px ' + FONT_MONO;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(gt.toFixed(1), rightX0 - 5, gy + 2.5);
    }
    var rvx = xRight(liveGen);
    if (rvx > rightX0 - 1 && rvx <= rightX1 + 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(rvx) + 0.5, plotTop);
      ctx.lineTo(Math.round(rvx) + 0.5, plotBot);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (hist.length === 0) {
      ctx.fillStyle = '#6b80a9';
      ctx.font = '9.5px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.fillText('基因均值将从第 1 代收官后开始收敛', (rightX0 + rightX1) / 2, plotTop + plotH * 0.5);
    }
    for (k = 0; k < GENE_META.length; k++) {
      var meta = GENE_META[k];
      if (hist.length) {
        ctx.save();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 1.7;
        ctx.shadowColor = meta.color;
        ctx.shadowBlur = 5;
        ctx.beginPath();
        for (hi2 = 0; hi2 < hist.length; hi2++) {
          var gv = hist[hi2].avgGenes[meta.key];
          var gx = xRight(hist[hi2].gen), gyy2 = yGenes(gv);
          if (hi2 === 0) ctx.moveTo(gx, gyy2); else ctx.lineTo(gx, gyy2);
        }
        ctx.stroke();
        ctx.restore();
        for (hi2 = 0; hi2 < hist.length; hi2++) {
          ctx.fillStyle = meta.color;
          ctx.beginPath();
          ctx.arc(xRight(hist[hi2].gen), yGenes(hist[hi2].avgGenes[meta.key]), 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (liveGenes) {
        ctx.fillStyle = '#0a1426';
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(rvx, yGenes(liveGenes[meta.key]), 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    updateChartMeta();
  }

  // ================================================================== VERSUS MODE
  function setupVersusRound(seed) {
    var vs = state.versus;
    vs.seed = (seed >>> 0) || INITIAL_VS_SEED;
    var engH = new TE.TetrisEngine(vs.seed);
    var engA = new TE.TetrisEngine(vs.seed);
    vs.human = { engine: engH, fallAcc: 0 };
    vs.ai = { engine: engA };
    vs.phase = 'ready';
    vs.elapsed = 0;
    vs.result = null;
    vs.gravityMs = 680;
    vs.fxHuman.clear();
    vs.fxAi.clear();
    vs.player = new TE.AutoPlayer(engA, function () { return TE.CHAMPION_WEIGHTS; }, {
      speed: vs.aiSpeed, stepMs: 64, fallMs: 150
    });
    setText('vs-seed', seedHex(engH.seed));
    var readyEl = $('#vs-ready');
    if (readyEl) {
      readyEl.classList.remove('hide');
      readyEl.innerHTML = '<b>READY?</b><span>按方向键 / 空格接管开局</span><small>与冠军 AI 共用同一组 7-Bag 发牌序列</small>';
    }
    var resEl = $('#vs-result');
    if (resEl) resEl.classList.remove('show', 'lose', 'draw');
    updateVersusDOM(true);
    drawVersus(performance.now());
    updateHud();
  }

  function initVersus() {
    if (state.versus) return;
    state.versus = {
      seed: INITIAL_VS_SEED, phase: 'ready', elapsed: 0, aiSpeed: 1,
      human: null, ai: null, player: null, fxHuman: new Fx(), fxAi: new Fx(),
      gravityMs: 680, result: null
    };
    setupVersusRound(INITIAL_VS_SEED);
  }

  function beginVersus() {
    var vs = state.versus;
    if (!vs || vs.phase !== 'ready') return;
    vs.phase = 'playing';
    vs.elapsed = 0;
    vs.human.fallAcc = 0;
    var readyEl = $('#vs-ready');
    if (readyEl) readyEl.classList.add('hide');
  }

  function onHumanLock(ev) {
    var vs = state.versus;
    if (!ev) return;
    vs.fxHuman.addLock(ev, { cell: 28, w: 280, popups: true });
    if (vs.human.engine.score > high.versus) {
      high.versus = vs.human.engine.score;
      saveHigh();
    }
    if (vs.human.engine.gameOver) endVersus();
  }

  function endVersus() {
    var vs = state.versus;
    if (!vs || vs.phase === 'over') return;
    vs.phase = 'over';
    var engH = vs.human.engine, engA = vs.ai.engine;
    var hs = engH.score, as = engA.score;
    var title, cls;
    if (hs > as) { title = '胜利！'; cls = ''; }
    else if (hs < as) { title = '惜败'; cls = 'lose'; }
    else { title = '平局'; cls = 'draw'; }
    vs.result = { title: title, humanScore: hs, aiScore: as, humanLines: engH.lines, aiLines: engA.lines };
    var resEl = $('#vs-result');
    resEl.classList.remove('show', 'lose', 'draw');
    if (cls) resEl.classList.add(cls);
    resEl.classList.add('show');
    setText('vs-result-title', title);
    setText('vs-result-sub', '你 ' + fmt(hs) + ' 分 / ' + engH.lines + ' 行 · AI ' + fmt(as) + ' 分 / ' + engA.lines + ' 行 · 分差 ' + fmt(Math.abs(hs - as)));
    setText('vs-ai-state', '本局结束 · ' + (hs > as ? '玩家胜出' : (hs < as ? 'AI 胜出' : '平分秋色')) + ' · Enter / R 再来一局');
    var readyEl = $('#vs-ready');
    if (readyEl) readyEl.classList.add('hide');
    updateVersusDOM(true);
    drawVersus(performance.now());
  }

  function updateVersusDOM(force) {
    var vs = state.versus;
    if (!vs || !vs.human) return;
    var engH = vs.human.engine, engA = vs.ai.engine;
    setText('vs-human-lines', String(engH.lines));
    setText('vs-ai-lines', String(engA.lines));
    var elapsed = Math.max(0, vs.elapsed || 0);
    var ppsH = elapsed > 0.001 ? engH.pieces / Math.max(0.25, elapsed) : 0;
    var ppsA = elapsed > 0.001 ? engA.pieces / Math.max(0.25, elapsed) : 0;
    setText('vs-human-pps', ppsH.toFixed(1));
    setText('vs-ai-pps', ppsA.toFixed(1));
    setText('vs-human-score', fmt(engH.score));
    setText('vs-ai-score', fmt(engA.score));
    setText('vs-cmp-hl', String(engH.lines));
    setText('vs-cmp-al', String(engA.lines));
    setText('vs-cmp-ht', String(engH.tetrisCount));
    setText('vs-cmp-at', String(engA.tetrisCount));
    setText('vs-cmp-hp', String(engH.pieces));
    setText('vs-cmp-ap', String(engA.pieces));
    var total = engH.score + engA.score;
    var pw = total > 0 ? engH.score / total * 100 : 50;
    var aw = total > 0 ? engA.score / total * 100 : 50;
    var bh = $('#vs-bar-human'), ba = $('#vs-bar-ai');
    if (bh) bh.style.width = pw.toFixed(1) + '%';
    if (ba) ba.style.width = aw.toFixed(1) + '%';
    var leadEl = $('#vs-lead');
    if (leadEl) {
      var d = engH.score - engA.score;
      if (vs.phase === 'ready') { leadEl.textContent = '同种子发牌 · 公平对决'; leadEl.className = 'vs-lead'; }
      else if (d > 0) { leadEl.textContent = '你领先 +' + fmt(d) + ' 分'; leadEl.className = 'vs-lead human'; }
      else if (d < 0) { leadEl.textContent = 'AI 领先 +' + fmt(-d) + ' 分'; leadEl.className = 'vs-lead ai'; }
      else { leadEl.textContent = engH.score > 0 ? '比分持平 · 继续加油' : '同种子发牌 · 公平对决'; leadEl.className = 'vs-lead'; }
    }
    setText('vs-human-foot', 'Lv.' + engH.level + ' · Combo ' + engH.combo);
    setText('vs-ai-foot', 'Lv.' + engA.level + ' · Combo ' + engA.combo);
    var hCombo = engH.combo >= 2 ? 'COMBO ×' + engH.combo : '';
    var aCombo = engA.combo >= 2 ? 'COMBO ×' + engA.combo : '';
    if (engH.tetrisCount > 0) hCombo = (hCombo ? hCombo + ' · ' : '') + 'TETRIS ' + engH.tetrisCount;
    if (engA.tetrisCount > 0) aCombo = (aCombo ? aCombo + ' · ' : '') + 'TETRIS ' + engA.tetrisCount;
    setText('vs-human-combo', hCombo);
    setText('vs-ai-combo', aCombo);
    if (vs.phase === 'ready') setText('vs-ai-state', 'AI 待命 · 等待开局');
    else if (vs.phase === 'playing') setText('vs-ai-state', engA.gameOver ? 'AI 已顶出 · 你仍可继续刷分' : 'AI 对弈中 · 速度 ' + vs.aiSpeed + 'x · 冠军权重');
    var readyEl = $('#vs-ready');
    if (readyEl) {
      if (vs.phase === 'ready') readyEl.classList.remove('hide');
      else readyEl.classList.add('hide');
    }
  }

  function updateVersus(dt, dtMs, now) {
    var vs = state.versus;
    if (!vs || !vs.human) return;
    vs.fxHuman.update(dt);
    vs.fxAi.update(dt);
    if (vs.phase === 'playing') {
      vs.elapsed += dt;
      var h = vs.human, engH = h.engine;
      if (!engH.gameOver) {
        var g = Math.max(85, 680 - (engH.level - 1) * 55);
        vs.gravityMs = g;
        h.fallAcc += dtMs;
        var guard = 0;
        while (h.fallAcc >= g && guard++ < 4 && vs.phase === 'playing') {
          h.fallAcc -= g;
          if (!engH.tryMove(0, 1)) {
            var evL = engH.lockPiece();
            if (evL) onHumanLock(evL);
          }
        }
      }
      if (vs.phase === 'playing' && !vs.ai.engine.gameOver) {
        var events = vs.player.update(dtMs);
        for (var i = 0; i < events.length; i++) vs.fxAi.addLock(events[i], { cell: 28, w: 280, popups: true });
      }
      if (engH.score > high.versus) {
        high.versus = engH.score;
        saveHigh();
      }
    }
    updateVersusDOM(false);
  }

  function drawAidSet(prefix, engine) {
    var hc = prepCanvas($('#' + prefix + '-hold'), 44, 36);
    hc.clearRect(0, 0, 44, 36);
    if (engine.holdType) drawPreviewPiece(hc, engine.holdType, 0, 0, 0, 44, 36, 8, engine.holdUsed ? 0.42 : 1);
    var nc = prepCanvas($('#' + prefix + '-next'), 108, 36);
    nc.clearRect(0, 0, 108, 36);
    var next = engine.getNext(3);
    for (var k = 0; k < next.length; k++) {
      if (k > 0) {
        nc.strokeStyle = 'rgba(92,140,220,0.14)';
        nc.beginPath();
        nc.moveTo(k * 36, 4);
        nc.lineTo(k * 36, 32);
        nc.stroke();
      }
      drawPreviewPiece(nc, next[k], 0, k * 36, 0, 36, 36, 8, k === 0 ? 1 : 0.86);
    }
  }

  function drawVersus(now) {
    var vs = state.versus;
    if (!vs || !vs.human) return;
    var engH = vs.human.engine, engA = vs.ai.engine;
    renderBoard($('#vs-human-canvas'), engH, {
      w: 280, h: 560, cell: 28, fx: vs.fxHuman, ghostPiece: true,
      overlay: engH.gameOver ? { title: 'GAME OVER', sub: '按 Enter / R 再来一局', color: '#ff5470' } : null
    });
    renderBoard($('#vs-ai-canvas'), engA, {
      w: 280, h: 560, cell: 28, fx: vs.fxAi, ghostPiece: true,
      overlay: (engA.gameOver && vs.phase === 'playing') ? { title: 'AI OUT', sub: '冠军 AI 已顶出', color: '#ff8ac9' } : null
    });
    drawAidSet('vs-human', engH);
    drawAidSet('vs-ai', engA);
  }

  function onKeyDown(e) {
    if (state.mode !== 'versus') return;
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    var code = e.code;
    var handled = false;
    switch (code) {
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowDown': case 'ArrowUp':
      case 'Space': case 'KeyC': case 'KeyZ': case 'KeyX': case 'KeyR': case 'Enter': case 'ShiftLeft':
        handled = true; break;
    }
    if (!handled) return;
    var vs = state.versus;
    if (!vs) return;
    e.preventDefault();
    if (code === 'KeyR') { setupVersusRound(vs.seed); return; }
    if (vs.phase === 'over') { if (code === 'Enter') setupVersusRound(vs.seed); return; }
    if (vs.phase === 'ready') {
      if (code === 'Enter') return;
      beginVersus();
    }
    if (vs.phase !== 'playing') return;
    if (e.repeat && (code === 'Space' || code === 'KeyC' || code === 'ShiftLeft' || code === 'ArrowUp' || code === 'KeyZ' || code === 'KeyX')) return;
    var eng = vs.human.engine;
    switch (code) {
      case 'ArrowLeft': eng.tryMove(-1, 0); break;
      case 'ArrowRight': eng.tryMove(1, 0); break;
      case 'ArrowDown':
        if (eng.softDrop()) vs.human.fallAcc = 0;
        break;
      case 'ArrowUp': case 'KeyX': eng.tryRotate(1); break;
      case 'KeyZ': eng.tryRotate(-1); break;
      case 'KeyC': case 'ShiftLeft': eng.hold(); break;
      case 'Space': {
        var ev = eng.hardDrop();
        if (ev) onHumanLock(ev);
        break;
      }
      case 'Enter': break;
    }
    updateVersusDOM(true);
    if (state.mode === 'versus') drawVersus(performance.now());
  }

  // ================================================================== HUD / MODE SWITCH
  function updateHud() {
    var mode = state.mode;
    var eng = null, elapsed = 0, pieces = 0, best = 0, lines = 0;
    if (mode === 'master' && state.master) {
      eng = state.master.engine;
      elapsed = state.master.elapsed;
      pieces = eng.pieces;
      lines = eng.lines;
      if (eng.score > high.master) { high.master = eng.score; saveHigh(); }
      best = high.master;
    } else if (mode === 'versus' && state.versus && state.versus.human) {
      eng = state.versus.human.engine;
      elapsed = state.versus.elapsed;
      pieces = eng.pieces;
      lines = eng.lines;
      if (eng.score > high.versus) { high.versus = eng.score; saveHigh(); }
      best = high.versus;
    } else if (mode === 'evolution' && state.evo) {
      var ind = currentInd();
      eng = ind.engine;
      elapsed = state.evo.genClock;
      pieces = ind.pieces;
      lines = ind.lines;
      if (state.evo.arena.bestEver && state.evo.arena.bestEver.score > high.evo) {
        high.evo = state.evo.arena.bestEver.score;
        saveHigh();
      }
      best = Math.max(high.evo, state.evo.arena.bestEver ? state.evo.arena.bestEver.score : 0);
    }
    if (!eng) return;
    var pps = elapsed > 0.001 ? pieces / Math.max(0.25, elapsed) : 0;
    setText('hud-score', fmt(eng.score));
    setText('hud-lines', String(lines));
    setText('hud-tetris', (eng.tetrisRate() * 100).toFixed(1) + '%');
    setText('hud-level', 'Lv.' + eng.level + ' · C' + eng.combo);
    setText('hud-pps', pps.toFixed(1));
    setText('hud-best', fmt(best));
  }

  function switchMode(mode) {
    if (mode !== 'master' && mode !== 'evolution' && mode !== 'versus') return;
    if (mode === 'versus' && !state.versus) initVersus();
    state.mode = mode;
    var app = $('#app');
    if (app) app.setAttribute('data-mode', mode);
    $$('.tab').forEach(function (t) {
      var on = t.dataset.mode === mode;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + mode);
    });
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignore */ }
    if (mode === 'master') {
      state.master.thinkDirty = true;
    } else if (mode === 'evolution') {
      state.evo.chartDirty = true;
      state.evo.lastInspectorAt = 0;
      state.evo.lastRankHtml = '';
      renderInspectorFull();
      drawEvolutionChart();
    } else if (mode === 'versus') {
      updateVersusDOM(true);
      drawVersus(performance.now());
    }
    updateHud();
  }

  // ================================================================== EVENT BINDING
  function bindEvents() {
    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { switchMode(tab.dataset.mode); });
    });
    // master
    $('#master-restart').addEventListener('click', function () {
      resetMaster((state.master.seed + 1) >>> 0);
      state.master.thinkDirty = true;
    });
    $('#master-speed').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var s = +btn.dataset.speed;
      if (!s) return;
      state.master.speed = s;
      state.master.player.setSpeed(s);
      updateMasterSpeedButtons();
    });
    $('#btn-reset-weights').addEventListener('click', function () {
      applyMasterWeights(TE.cloneWeights(TE.CHAMPION_WEIGHTS), 'champion');
      toast('已恢复 El-Tetris 冠军默认权重');
    });
    $('#btn-random-weights').addEventListener('click', function () {
      var w = {};
      GENE_META.forEach(function (meta) {
        var v = meta.min + Math.random() * (meta.max - meta.min);
        if (meta.key === 'wL') v = 0.02 + Math.random() * 1.2;
        w[meta.key] = Math.round(v * 1000) / 1000;
      });
      if (TE.weightsEqual(w, TE.CHAMPION_WEIGHTS, 0.03)) w.wHoles = 0.42;
      applyMasterWeights(w, 'random');
      toast('权重已随机打乱 · 观察 AI 策略突变');
    });
    // evolution
    $('#btn-turbo').addEventListener('click', function () {
      state.evo.turbo = !state.evo.turbo;
      state.evo.stepAcc = 0;
      state.evo.genPauseUntil = 0;
      updateTurboButton();
      toast(state.evo.turbo ? 'Turbo 加速进化已开启' : 'Turbo 加速进化已关闭 · 逐块观察');
    });
    $('#btn-evo-reset').addEventListener('click', function () { resetEvolution(); });
    $('#btn-load-master').addEventListener('click', function () { loadSelectedToMaster(); });
    $('#evo-rank').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.rank-row') : null;
      if (!btn) return;
      selectEvoIndividual(+btn.dataset.index);
    });
    // versus
    $('#vs-ai-speed').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var s = +btn.dataset.speed;
      if (!s) return;
      state.versus.aiSpeed = s;
      if (state.versus.player) state.versus.player.setSpeed(s);
      $$('#vs-ai-speed button').forEach(function (b) { b.classList.toggle('active', +b.dataset.speed === s); });
      updateVersusDOM(true);
    });
    $('#vs-restart').addEventListener('click', function () { setupVersusRound(state.versus.seed); });
    $('#vs-result-restart').addEventListener('click', function () { setupVersusRound(state.versus.seed); });
    $('#vs-newseed').addEventListener('click', function () {
      setupVersusRound((state.versus.seed + 0x9E3779B1) >>> 0);
    });
    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('resize', function () {
      if (state.evo) state.evo.chartDirty = true;
    });
    global.addEventListener('beforeunload', saveHighNow);
  }

  // ================================================================== BOOT
  var lastFrameTs = 0;
  function frame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    var dtMs = ts - lastFrameTs;
    if (dtMs < 0) dtMs = 0;
    if (dtMs > 50) dtMs = 50;
    lastFrameTs = ts;
    var dt = dtMs / 1000;
    if (state.mode === 'master') {
      updateMaster(dt, dtMs, ts);
      drawMaster(ts);
    } else if (state.mode === 'evolution') {
      updateEvolution(dt, dtMs, ts);
      drawEvolution(ts);
    } else if (state.mode === 'versus') {
      updateVersus(dt, dtMs, ts);
      drawVersus(ts);
    }
    updateHud();
    global.requestAnimationFrame(frame);
  }

  function init() {
    loadHigh();
    // master sliders (dynamic rows)
    var weightsWrap = $('#weights');
    GENE_META.forEach(function (meta) {
      var row = document.createElement('div');
      row.className = 'slider-row';
      row.style.setProperty('--c', meta.color);
      row.innerHTML = '<div class="sl-head"><span class="sl-name"><i class="dot"></i>' + meta.short + '<em>' + meta.feature + ' ' + meta.symbol + '</em></span><b class="sl-val">0.000</b></div>' +
        '<input type="range" class="sl-range" data-gene="' + meta.key + '" min="' + meta.min + '" max="' + meta.max + '" step="' + meta.step + '" aria-label="' + meta.short + '">' +
        '<div class="sl-foot"><span>' + meta.min.toFixed(1) + '</span><span class="sl-hint">' + meta.hint + '</span><span>' + (meta.max > 0 ? '+' : '') + meta.max.toFixed(1) + '</span></div>';
      weightsWrap.appendChild(row);
      var input = row.querySelector('input');
      input.addEventListener('input', function () { onSliderInput(meta.key, parseFloat(input.value)); });
    });
    buildInspGenome();
    resetMaster(INITIAL_MASTER_SEED);
    initEvolution();
    initVersus();
    bindEvents();
    switchMode('master');
    global.requestAnimationFrame(frame);

    // Expose a read/debug handle for automated tests (not user-facing UI).
    TE.app = {
      state: state,
      high: high,
      switchMode: switchMode,
      resetMaster: resetMaster,
      resetEvolution: resetEvolution,
      selectEvoIndividual: selectEvoIndividual,
      loadSelectedToMaster: loadSelectedToMaster,
      setupVersusRound: setupVersusRound,
      applyMasterWeights: applyMasterWeights,
      drawEvolutionChart: drawEvolutionChart,
      saveHighNow: saveHighNow
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);