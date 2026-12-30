/* ============================================================================
 * CyberPinball — visual effects layer (pure math + Canvas 2D draw helpers)
 *
 * Effects.create(game, table) -> Effects
 *   onGameEvent(evt) — spawn particles / rings / floating scores / shake
 *   update(dt)       — advance simulation (fixed 60 Hz step, deterministic RNG)
 *   clear()          — reset everything (new game)
 *   drawTrails(ctx) / drawRings(ctx) / drawParticles(ctx) / drawFloaters(ctx)
 *   getFlashAlpha() / shake
 *
 * No timers, no DOM dependencies besides the passed ctx; all RNG is seeded so
 * screenshots stay reproducible for tests.
 * ========================================================================== */
(function (root) {
  'use strict';

  var TAU = Math.PI * 2;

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
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  /* ======================================================================
   * Effects
   * ==================================================================== */
  function Effects(game, table) {
    this.game = game;
    this.table = table || (game && game.table);
    this.time = 0;
    this.particles = [];
    this.rings = [];
    this.floaters = [];
    this.flashes = [];
    this.trails = {};
    this.shake = 0;
    this._seed = 0x2545f491;
    this.maxParticles = 260;
    this.stats = { bursts: 0, particlesSpawned: 0, floatersSpawned: 0, ringsSpawned: 0 };
  }

  Effects.prototype._rand = function () {
    var s = this._seed;
    s ^= (s << 13); s >>>= 0;
    s ^= (s >>> 17);
    s ^= (s << 5); s >>>= 0;
    this._seed = s || 1;
    return s / 4294967296;
  };
  Effects.prototype._range = function (a, b) { return a + (b - a) * this._rand(); };

  /* ---- spawners --------------------------------------------------------- */
  Effects.prototype.addShake = function (a) {
    if (!(a > 0)) return;
    this.shake = Math.min(16, Math.max(this.shake, a));
  };
  Effects.prototype.addFlash = function (color, strength, life) {
    this.flashes.push({ color: color || '#ffffff', strength: strength || 0.25, life: life || 0.3, maxLife: life || 0.3 });
  };
  Effects.prototype.addRing = function (x, y, color, maxR, life, width) {
    if (this.rings.length > 28) this.rings.shift();
    life = life || 0.45;
    this.rings.push({ x: x, y: y, color: color || '#22f3ff', maxR: maxR || 90, life: life, maxLife: life, width: width || 3 });
    this.stats.ringsSpawned++;
  };
  Effects.prototype.addFloater = function (x, y, text, color, size, opts) {
    opts = opts || {};
    if (this.floaters.length > 24) this.floaters.shift();
    var life = opts.life || 0.95;
    this.floaters.push({
      x: x, y: y, text: String(text), color: color || '#22f3ff', size: size || 22,
      life: life, maxLife: life, vy: opts.vy != null ? opts.vy : -58, vx: opts.vx || 0,
      delay: opts.delay || 0
    });
    this.stats.floatersSpawned++;
  };
  Effects.prototype.addParticle = function (p) {
    if (this.particles.length >= this.maxParticles) this.particles.shift();
    this.particles.push(p);
    this.stats.particlesSpawned++;
  };
  Effects.prototype.burst = function (x, y, count, color, opts) {
    opts = opts || {};
    var speedMin = opts.speedMin != null ? opts.speedMin : 90;
    var speedMax = opts.speedMax != null ? opts.speedMax : 420;
    var life = opts.life || 0.55;
    var size = opts.size || 2.4;
    var gravity = opts.gravity != null ? opts.gravity : 420;
    var drag = opts.drag != null ? opts.drag : 2.2;
    var spread = opts.spread != null ? opts.spread : TAU;
    var dir = opts.dir != null ? opts.dir : 0;
    var colors = opts.colors || [color || '#ffffff'];
    var shape = opts.shape || 'spark';
    for (var i = 0; i < count; i++) {
      var ang = spread >= TAU ? this._rand() * TAU : dir + (this._rand() - 0.5) * spread;
      var sp = this._range(speedMin, speedMax);
      var l = life * this._range(0.65, 1.25);
      this.addParticle({
        x: x + this._range(-2, 2), y: y + this._range(-2, 2),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: l, maxLife: l, size: size * this._range(0.7, 1.35),
        color: colors[Math.floor(this._rand() * colors.length)],
        gravity: gravity, drag: drag, shape: shape,
        rot: this._rand() * TAU, vrot: this._range(-10, 10)
      });
    }
    this.stats.bursts++;
  };

  /* ---- simulation ------------------------------------------------------- */
  Effects.prototype.update = function (dt) {
    if (!(dt > 0)) dt = 1 / 60;
    this.time += dt;

    // ---- ball trails (sample live balls, keep last 18 positions) ----
    var balls = (this.game && typeof this.game._activeBalls === 'function') ? this.game._activeBalls() : [];
    var seen = {};
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      seen[b.id] = true;
      var tr = this.trails[b.id];
      if (!tr) { tr = []; this.trails[b.id] = tr; }
      if (!tr.length) {
        tr.push({ x: b.x, y: b.y });
      } else {
        var last = tr[tr.length - 1];
        var d = Math.sqrt((b.x - last.x) * (b.x - last.x) + (b.y - last.y) * (b.y - last.y));
        if (d > 110) { // teleported / re-served: start clean
          tr.length = 0;
          tr.push({ x: b.x, y: b.y });
        } else if (d > 0.6) {
          tr.push({ x: b.x, y: b.y });
          if (tr.length > 18) tr.shift();
        } else if (tr.length > 1 && this._rand() < 0.35) {
          tr.shift();
        }
      }
    }
    for (var k in this.trails) if (!seen[k]) delete this.trails[k];

    // ---- particles ----
    for (var pi = this.particles.length - 1; pi >= 0; pi--) {
      var p = this.particles[pi];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(pi, 1); continue; }
      p.vy += (p.gravity || 0) * dt;
      var dr = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot = (p.rot || 0) + (p.vrot || 0) * dt;
    }

    // ---- rings ----
    for (var ri = this.rings.length - 1; ri >= 0; ri--) {
      var r = this.rings[ri];
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(ri, 1);
    }

    // ---- floaters ----
    for (var fi = this.floaters.length - 1; fi >= 0; fi--) {
      var f = this.floaters[fi];
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.life -= dt;
      if (f.life <= 0) { this.floaters.splice(fi, 1); continue; }
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      f.vy *= Math.max(0, 1 - 1.6 * dt);
    }

    // ---- flash veils ----
    for (var fl = this.flashes.length - 1; fl >= 0; fl--) {
      var f2 = this.flashes[fl];
      f2.life -= dt;
      if (f2.life <= 0) this.flashes.splice(fl, 1);
    }

    // ---- screen shake decay ----
    if (this.shake > 0) {
      this.shake *= Math.max(0, 1 - dt * 8.5);
      if (this.shake < 0.05) this.shake = 0;
    }
  };

  Effects.prototype.clear = function () {
    this.particles.length = 0;
    this.rings.length = 0;
    this.floaters.length = 0;
    this.flashes.length = 0;
    for (var k in this.trails) delete this.trails[k];
    this.shake = 0;
    this.time = 0;
  };

  /* ---- event mapping ---------------------------------------------------- */
  Effects.prototype._bumper = function (id) {
    var bs = this.table && this.table.bumpers ? this.table.bumpers : [];
    for (var i = 0; i < bs.length; i++) if (bs[i].id === id) return bs[i];
    return null;
  };

  Effects.prototype.onGameEvent = function (evt) {
    if (!evt || !evt.type) return;
    var t = this.table || {};
    switch (evt.type) {
      case 'bumper': {
        var b = this._bumper(evt.id);
        var col = b ? b.color : '#22f3ff';
        var x = evt.x != null ? evt.x : (b ? b.x : 360);
        var y = evt.y != null ? evt.y : (b ? b.y : 360);
        var combo = evt.combo || 1;
        this.burst(x, y, 14, col, { speedMin: 120, speedMax: 470, life: 0.5, size: 2.6, gravity: 260, colors: [col, '#ffffff'] });
        this.addRing(x, y, col, 58 + 10 * Math.min(combo, 8), 0.38, 3.5);
        this.addFloater(x, y - 48, '+' + (evt.points || 0), col, 21 + Math.min(combo, 6));
        this.addShake(2.6 + Math.min(combo * 0.25, 2));
        break;
      }
      case 'sling': {
        var sc = evt.side === 'left' ? '#ff2bd6' : '#ff8ae2';
        var sx = evt.x != null ? evt.x : 120;
        var sy = evt.y != null ? evt.y : 940;
        this.burst(sx, sy, 10, sc, { speedMin: 100, speedMax: 380, life: 0.42, size: 2.2, gravity: 300, colors: [sc, '#22f3ff'] });
        this.addRing(sx, sy, sc, 46, 0.3, 3);
        this.addFloater(sx, sy - 28, '+' + (evt.points || 0), '#ffd8f7', 19);
        this.addShake(2.4);
        break;
      }
      case 'target': {
        var tc = evt.side === 'left' ? '#22f3ff' : '#ff2bd6';
        var tx = evt.x != null ? evt.x : 48;
        var ty = evt.y != null ? evt.y : 630;
        var fx = evt.side === 'left' ? tx + 34 : tx - 34;
        this.burst(fx, ty, 12, tc, { speedMin: 100, speedMax: 420, life: 0.46, size: 2.3, gravity: 320, colors: [tc, '#ffd23f', '#ffffff'] });
        this.addRing(fx, ty, '#ffd23f', 44, 0.3, 3);
        this.addFloater(evt.side === 'left' ? tx + 72 : tx - 72, ty - 4, '+' + (evt.points || 0), '#ffd23f', 22);
        this.addShake(2.8);
        break;
      }
      case 'lane': {
        var lc = ['#22f3ff', '#ff2bd6', '#b06bff'][evt.index] || '#22f3ff';
        var lx = evt.x != null ? evt.x : 360;
        var ly = evt.y != null ? evt.y : 222;
        this.burst(lx, ly - 4, 8, lc, { speedMin: 60, speedMax: 220, life: 0.5, size: 2.2, gravity: -60, colors: [lc, '#ffffff'] });
        this.addRing(lx, ly, lc, 34, 0.34, 3);
        this.addFloater(lx, ly - 40, '+' + (evt.points || 0), lc, 21);
        this.addShake(1.4);
        break;
      }
      case 'lanesComplete': {
        var cols = ['#22f3ff', '#ff2bd6', '#b06bff', '#ffd23f'];
        var lanes = t.lanes || [];
        for (var li = 0; li < lanes.length; li++) {
          var ln = lanes[li];
          this.burst(ln.cx, ln.y, 12, cols[li], { speedMin: 80, speedMax: 340, life: 0.75, size: 2.8, gravity: 180, colors: [cols[li], '#ffffff'] });
        }
        this.burst(360, 232, 26, '#ffd23f', { speedMin: 120, speedMax: 520, life: 0.85, size: 3.0, gravity: 220, colors: cols, shape: 'confetti' });
        this.addRing(360, 222, '#ffd23f', 170, 0.6, 5);
        this.addRing(360, 222, '#ff2bd6', 120, 0.45, 3);
        this.addFloater(360, 288, 'LANES CLEAR  +' + (evt.points || 0), '#ffd23f', 27, { life: 1.25 });
        if (evt.multiplier > evt.previousMultiplier) {
          this.addFloater(360, 330, 'MULTIPLIER ×' + evt.multiplier + ' !', '#ff2bd6', 33, { life: 1.45, delay: 0.16, vy: -42 });
        }
        this.addFlash('#ffd23f', 0.30, 0.35);
        this.addShake(5.5);
        break;
      }
      case 'bankClear': {
        var bc = evt.side === 'left' ? '#22f3ff' : '#ff2bd6';
        var bx0 = evt.x != null ? evt.x : 110;
        var by0 = evt.y != null ? evt.y : 630;
        var bx = evt.side === 'left' ? bx0 + 42 : bx0 - 42;
        this.burst(bx, by0, 28, bc, { speedMin: 140, speedMax: 560, life: 0.85, size: 3.0, gravity: 260, colors: [bc, '#ffd23f', '#ffffff'], shape: 'confetti' });
        this.addRing(bx, by0, bc, 110, 0.55, 4.5);
        this.addRing(bx, by0, '#ffd23f', 76, 0.42, 3);
        this.addFloater(evt.side === 'left' ? 232 : 488, by0 - 60, 'BANK CLEAR  +' + (evt.points || 0), bc, 24, { life: 1.3 });
        this.addFlash(bc, 0.26, 0.3);
        this.addShake(6.5);
        break;
      }
      case 'multiball': {
        var cx = evt.x != null ? evt.x : 360;
        var cy = evt.y != null ? evt.y : 268;
        var mcols = ['#ffd23f', '#ff2bd6', '#22f3ff', '#b06bff', '#ffffff'];
        this.burst(cx, cy, 40, '#ffd23f', { speedMin: 150, speedMax: 620, life: 1.0, size: 3.2, gravity: 220, colors: mcols, shape: 'confetti' });
        this.addRing(cx, cy, '#ffd23f', 200, 0.75, 6);
        this.addRing(cx, cy, '#ff2bd6', 140, 0.6, 4);
        this.addRing(cx, cy, '#22f3ff', 95, 0.45, 3);
        this.addFloater(360, 366, 'MULTIBALL !', '#ffd23f', 46, { life: 1.6, vy: -34 });
        if (evt.points) this.addFloater(360, 408, '+' + evt.points + ' BONUS', '#ffffff', 24, { life: 1.4, delay: 0.1, vy: -40 });
        this.addFlash('#ffd23f', 0.44, 0.45);
        this.addShake(9);
        break;
      }
      case 'multiballJackpot': {
        var jx = evt.x != null ? evt.x : 360;
        var jy = evt.y != null ? evt.y : 360;
        this.burst(jx, jy, 24, '#ffd23f', { speedMin: 120, speedMax: 480, life: 0.8, size: 3.0, gravity: 260, colors: ['#ffd23f', '#ffffff', '#ff2bd6'] });
        this.addRing(jx, jy, '#ffd23f', 130, 0.55, 4);
        this.addFloater(jx, jy - 48, 'JACKPOT +' + (evt.points || 0), '#ffd23f', 29, { life: 1.35 });
        this.addFlash('#ffd23f', 0.28, 0.3);
        this.addShake(6);
        break;
      }
      case 'comboMilestone': {
        var mx = evt.x != null ? evt.x : 360;
        var my = evt.y != null ? evt.y : 360;
        this.addFloater(mx, my - 70, 'COMBO ×' + (evt.combo || 0), '#ffd23f', 24, { life: 0.95, vy: -46 });
        this.addRing(mx, my, '#ffd23f', 70, 0.4, 3);
        break;
      }
      case 'drain': {
        var dx = evt.x != null ? evt.x : 338;
        this.burst(dx, 1168, 12, '#ff4d6d', { speedMin: 50, speedMax: 220, life: 0.5, size: 2.4, gravity: -120, colors: ['#ff4d6d', '#b06bff', '#ffffff'] });
        this.addRing(dx, 1168, '#ff4d6d', 60, 0.4, 3);
        this.addShake(3.2);
        break;
      }
      case 'ballLost': {
        this.addFloater(338, 1094, 'BALL LOST', '#ff4d6d', 28, { life: 1.0 });
        this.addFlash('#ff4d6d', 0.22, 0.4);
        this.addShake(4.5);
        break;
      }
      case 'gameOver': {
        this.addFlash('#ff2bd6', 0.40, 0.6);
        this.addRing(360, 560, '#ff2bd6', 320, 0.9, 6);
        this.addShake(10);
        break;
      }
      case 'nudge':
      case 'autoNudge': {
        this.addShake(3.2);
        var nx = evt.x != null ? evt.x : 360;
        var ny = evt.y != null ? evt.y : 1120;
        this.burst(nx, ny, 6, '#8f9bff', { speedMin: 40, speedMax: 160, life: 0.35, size: 2, gravity: 150 });
        if (evt.type === 'autoNudge') this.addFloater(nx, ny - 34, 'AUTO NUDGE', '#8f9bff', 17, { life: 0.9 });
        break;
      }
      case 'launch': {
        var lx = evt.x != null ? evt.x : 658;
        var ly = evt.y != null ? evt.y : 1100;
        this.burst(lx, ly - 6, 14, '#22f3ff', { speedMin: 120, speedMax: 520, life: 0.4, size: 2.4, gravity: 80, dir: -Math.PI / 2, spread: 0.7, colors: ['#22f3ff', '#b06bff', '#ffffff'] });
        this.addShake(2.2);
        break;
      }
      case 'gateClose': {
        this.addRing(evt.x != null ? evt.x : 102, evt.y != null ? evt.y : 291, '#ff4d6d', 30, 0.32, 2.5);
        break;
      }
      case 'newHighScore': {
        this.burst(360, 300, 30, '#ffd23f', { speedMin: 100, speedMax: 460, life: 0.9, size: 3.0, gravity: 160, colors: ['#ffd23f', '#ff2bd6', '#22f3ff', '#ffffff'], shape: 'confetti' });
        this.addFloater(360, 700, 'NEW HIGH SCORE !', '#ffd23f', 32, { life: 1.5, delay: 0.28 });
        this.addFlash('#ffd23f', 0.22, 0.35);
        break;
      }
      case 'flipperHit': {
        if (evt.impact > 350 && evt.x != null) {
          this.burst(evt.x, evt.y, 4, '#ffd23f', { speedMin: 60, speedMax: 220, life: 0.25, size: 1.8, gravity: 200, colors: ['#ffd23f', '#ffffff'] });
          this.addShake(1.2);
        }
        break;
      }
      case 'flipper': {
        if (evt.down && this.game && this.game.flippers) {
          var f = this.game.flippers[evt.side];
          if (f) {
            var ex = f.px + Math.cos(f.angle) * f.length;
            var ey = f.py + Math.sin(f.angle) * f.length;
            this.burst((f.px + ex) / 2, (f.py + ey) / 2, 3, evt.side === 'left' ? '#22f3ff' : '#ff2bd6', { speedMin: 30, speedMax: 110, life: 0.22, size: 1.6, gravity: 100 });
          }
        }
        break;
      }
      default: break;
    }
  };

  /* ======================================================================
   * Draw helpers (called by renderer, inside its clipped/shaken transform)
   * ==================================================================== */
  Effects.prototype.drawTrails = function (ctx, game) {
    var balls = [];
    if (game && game.world && game.world.balls) {
      for (var i = 0; i < game.world.balls.length; i++) if (game.world.balls[i].active) balls.push(game.world.balls[i]);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var bi = 0; bi < balls.length; bi++) {
      var b = balls[bi];
      var tr = this.trails[b.id];
      if (!tr || tr.length < 2) continue;
      var col = b.isBonus ? '#ffd23f' : '#7df9ff';
      var n = tr.length;
      for (var k = 1; k < n; k++) {
        var frac = k / (n - 1);
        var alpha = Math.pow(frac, 1.6) * (b.isBonus ? 0.6 : 0.5);
        ctx.strokeStyle = rgba(col, alpha);
        ctx.lineWidth = 1.5 + 11 * frac;
        ctx.beginPath();
        ctx.moveTo(tr[k - 1].x, tr[k - 1].y);
        ctx.lineTo(tr[k].x, tr[k].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  Effects.prototype.drawRings = function (ctx) {
    if (!this.rings.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.rings.length; i++) {
      var r = this.rings[i];
      var prog = clamp(1 - r.life / r.maxLife, 0, 1);
      var rad = r.maxR * easeOutCubic(prog);
      var alpha = (r.life / r.maxLife) * 0.9;
      ctx.strokeStyle = rgba(r.color, alpha);
      ctx.lineWidth = Math.max(0.6, r.width * (1 - prog * 0.65));
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.5, rad), 0, TAU);
      ctx.stroke();
      // bright inner hairline
      ctx.strokeStyle = rgba('#ffffff', alpha * 0.35);
      ctx.lineWidth = Math.max(0.5, r.width * 0.3);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.5, rad * 0.96), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  };

  Effects.prototype.drawParticles = function (ctx) {
    if (!this.particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var a = clamp(p.life / p.maxLife, 0, 1);
      if (p.shape === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        var w = p.size * 2.2, h = p.size * 1.1;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
        var tail = 0.02;
        ctx.strokeStyle = rgba(p.color, a);
        ctx.lineWidth = Math.max(0.8, p.size * (0.5 + a * 0.6));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * tail, p.y - p.vy * tail);
        ctx.stroke();
        ctx.fillStyle = rgba('#ffffff', a * 0.75);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * 0.55), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  Effects.prototype.drawFloaters = function (ctx) {
    if (!this.floaters.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (var i = 0; i < this.floaters.length; i++) {
      var f = this.floaters[i];
      if (f.delay > 0) continue;
      var age = 1 - f.life / f.maxLife;
      var alpha = clamp(f.life / 0.32, 0, 1);
      var pop = age < 0.16 ? 1.28 - 0.28 * (age / 0.16) : 1;
      var size = Math.round(f.size * pop);
      ctx.globalAlpha = alpha;
      ctx.font = '800 ' + size + 'px "Bahnschrift", "Segoe UI", "Arial Black", sans-serif';
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = Math.max(3, size * 0.16);
      ctx.strokeStyle = 'rgba(4,2,12,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(f.text, f.x, f.y - 1);
    }
    ctx.restore();
  };

  /* ---- factory ---------------------------------------------------------- */
  function create(game, table) { return new Effects(game, table); }

  var api = { create: create, Effects: Effects };
  root.CyberEffects = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);