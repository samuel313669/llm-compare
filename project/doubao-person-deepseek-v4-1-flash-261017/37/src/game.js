/* ============================================================================
 * CyberPinball — game rules & state machine
 *
 * Owns the physics World (8 sub-steps per fixed frame), table devices, scoring,
 * 3-ball lives, rollover-lane multiplier (x2/x3), drop-target banks, multiball
 * easter egg, combo system, nudge + automatic stuck-ball rescue, and the
 * localStorage high score.
 *
 * Modes:
 *   serve      — ball rests on the plunger in the launch lane
 *   inTransit  — ball was launched, travelling up the lane / top arc channel
 *   playing    — ball(s) live in the main playfield, one-way gate closed
 *   drained    — all balls drained, short pause before next serve
 *   gameover   — no lives left; restart() to play again
 * ========================================================================== */
(function (root) {
  'use strict';

  var P = root.CyberPhysics;
  var T = root.CyberTable;
  var FIXED_DT = 1 / 60;

  var MODE = {
    SERVE: 'serve',
    TRANSIT: 'inTransit',
    PLAYING: 'playing',
    DRAINED: 'drained',
    GAMEOVER: 'gameover'
  };

  var HIGHSCORE_KEY = 'cyberpinball.highscore.v1';

  var SCORE = {
    bumper: 100,
    sling: 60,
    lane: 250,
    lanesComplete: 1500,
    target: 300,
    bankClear: 2000,
    multiball: 2000,
    multiballJackpot: 1500,
    comboUnit: 15,
    comboBonusCap: 600,
    comboWindow: 3.2,
    comboMilestoneEvery: 4,
    comboMultiball: 8,
    banksForMultiball: 2
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  function getDefaultStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch (e) { /* ignore */ }
    return null;
  }

  /* -------------------------------------------------------------------------
   * Game
   * ---------------------------------------------------------------------- */
  function Game(opts) {
    opts = opts || {};
    this.table = opts.table || T.createTable();
    this.storage = opts.storage !== undefined ? opts.storage : getDefaultStorage();
    this.hooks = opts.hooks || {};
    this.onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : (this.hooks.onEvent || null);
    this.onCharge = typeof opts.onCharge === 'function' ? opts.onCharge : (this.hooks.onCharge || null);

    this.world = new P.World({
      gravityY: this.table.gravityY,
      maxSpeed: this.table.maxSpeed,
      seed: opts.seed != null ? opts.seed : 0x20261223
    });

    var built = T.buildColliders(P, this.table);
    this.colliders = built.byId;
    this.colliderList = built.colliders;
    for (var i = 0; i < built.colliders.length; i++) this.world.addCollider(built.colliders[i]);
    this.gate = this.colliders.gate;

    // Flippers (kinematic rotating capsules)
    this.flippers = {
      left: P.makeFlipper(this.table.flippers.left),
      right: P.makeFlipper(this.table.flippers.right)
    };
    this.world.addFlipper(this.flippers.left);
    this.world.addFlipper(this.flippers.right);

    // Device runtime states
    this.bumpers = this.table.bumpers.map(function (b) {
      return { id: b.id, name: b.name, x: b.x, y: b.y, r: b.r, color: b.color, flash: 0, hits: 0, lastHitAt: -999 };
    });
    this.slingshots = this.table.slingshots.map(function (s) {
      return { id: s.id, side: s.side, flash: 0, hits: 0 };
    });
    this.lanes = this.table.lanes.map(function (l) {
      return { id: l.id, x1: l.x1, x2: l.x2, y: l.y, cx: l.cx, color: l.color, lit: false };
    });
    this.laneFlash = [0, 0, 0];
    this.laneFlashAll = 0;
    this.laneResetTimer = 0;

    this.targets = this.table.dropTargets.map(function (t) {
      return {
        id: t.id, bank: t.bank, side: t.side, index: t.index,
        x1: t.x1, x2: t.x2, y1: t.y1, y2: t.y2, cx: t.cx, cy: t.cy,
        color: t.color, down: false, anim: 1, hits: 0,
        collider: built.byId['target_' + t.id]
      };
    });
    this.banks = {
      left: { side: 'left', cx: this.table.banks.left.cx, cy: this.table.banks.left.cy, resetTimer: 0, clears: 0 },
      right: { side: 'right', cx: this.table.banks.right.cx, cy: this.table.banks.right.cy, resetTimer: 0, clears: 0 }
    };

    this.stats = {
      steps: 0,
      launches: 0,
      drains: 0,
      ballsLost: 0,
      gamesPlayed: 0,
      restarts: 0,
      nudges: 0,
      autoNudges: 0,
      multiballTriggers: 0,
      laneCompletions: 0,
      bankClears: 0,
      bumperHits: 0,
      slingHits: 0,
      targetHits: 0,
      flipperPresses: 0,
      hookErrors: 0
    };

    this.gameEvents = [];
    this.scoreLog = [];
    this.hookError = null;

    // Persisted record
    this._storageAvailable = !!this.storage;
    this.highScore = this._loadHighScore();
    this.recordAtStart = this.highScore;
    this.newRecord = false;

    // Global mutable state
    this.time = 0;
    this.mode = MODE.SERVE;
    this.score = 0;
    this.ballsLeft = 3;
    this.multiplier = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.comboBest = 0;
    this.multiballUsed = false;
    this.bankClearCount = 0;
    this.serveCount = 0;
    this.serveTimer = 0;
    this.nudgeCooldown = 0;
    this.nudgeDir = -1;
    this.plungerHeld = false;
    this.plungerCharge = 0;
    this.plungerReleaseAnim = 0;
    this.lastLaunch = null;

    this.restart();
  }

  /* -------------------------------------------------------------------------
   * Persistence
   * ---------------------------------------------------------------------- */
  Game.prototype._loadHighScore = function () {
    if (!this.storage) return 0;
    try {
      var raw = this.storage.getItem(HIGHSCORE_KEY);
      var n = parseInt(raw, 10);
      return (isFinite(n) && n > 0) ? Math.min(n, 99999999) : 0;
    } catch (e) { return 0; }
  };

  Game.prototype._saveHighScore = function () {
    if (!this.storage) return false;
    try {
      this.storage.setItem(HIGHSCORE_KEY, String(this.highScore));
      return true;
    } catch (e) { return false; }
  };

  /* -------------------------------------------------------------------------
   * Events hook (audio + visuals listen through hooks.onEvent / hooks.onCharge)
   * ---------------------------------------------------------------------- */
  Game.prototype._emit = function (type, data) {
    var evt = { type: type, at: this.time };
    if (data) for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) evt[k] = data[k];
    var rec = { type: type, at: Math.round(this.time * 1000) / 1000 };
    if (data) {
      for (var rk in data) {
        if (Object.prototype.hasOwnProperty.call(data, rk) && rk !== 'type' && rk !== 'at' && typeof data[rk] !== 'function') rec[rk] = data[rk];
      }
    }
    this.gameEvents.push(rec);
    if (this.gameEvents.length > 48) this.gameEvents.shift();
    if (this.onEvent) {
      try { this.onEvent(evt); } catch (err) {
        this.stats.hookErrors++;
        this.hookError = String(err && err.message ? err.message : err);
      }
    }
  };

  /* -------------------------------------------------------------------------
   * Lifecycle
   * ---------------------------------------------------------------------- */
  Game.prototype.restart = function () {
    this.world.balls.length = 0;
    this.world.clearEvents();
    this.score = 0;
    this.ballsLeft = 3;
    this.multiplier = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.comboBest = 0;
    this.multiballUsed = false;
    this.bankClearCount = 0;
    this.nudgeCooldown = 0;
    this.nudgeDir = -1;
    this.serveTimer = 0;
    this.recordAtStart = this.highScore;
    this.newRecord = false;
    this.lastLaunch = null;
    this.scoreLog.length = 0;
    this.gameEvents.length = 0;
    this.flippers.left.pressed = false;
    this.flippers.right.pressed = false;
    this.flippers.left.angle = this.flippers.left.restAngle;
    this.flippers.left.omega = 0;
    this.flippers.right.angle = this.flippers.right.restAngle;
    this.flippers.right.omega = 0;
    for (var i = 0; i < this.bumpers.length; i++) this.bumpers[i].flash = 0;
    for (var s = 0; s < this.slingshots.length; s++) this.slingshots[s].flash = 0;
    this.stats.restarts++;
    this._emit('restart', {});
    this._serveBall();
  };

  Game.prototype._serveBall = function () {
    var L = this.table.launch;
    this.world.balls.length = 0;
    this.world.clearEvents();
    var b = this.world.addBall(L.laneCenterX, L.restY, 0, 0, this.table.ballRadius, { tag: 'ball' });
    b._prevY = b.y; b.prevY = b.y; b.prevX = b.x; b._slowTime = 0;
    this.mode = MODE.SERVE;
    this.plungerHeld = false;
    this.plungerCharge = 0;
    this.plungerReleaseAnim = 0;
    this.gate.enabled = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.multiballUsed = false;
    this.bankClearCount = 0;
    this.laneResetTimer = 0;
    this.laneFlashAll = 0;
    for (var i = 0; i < this.lanes.length; i++) { this.lanes[i].lit = false; this.laneFlash[i] = 0; }
    this._resetTargetsImmediate();
    this.serveCount++;
    this._emit('serve', { ballsLeft: this.ballsLeft, serveCount: this.serveCount });
  };

  Game.prototype._resetTargetsImmediate = function () {
    for (var i = 0; i < this.targets.length; i++) {
      var t = this.targets[i];
      t.down = false; t.anim = 1; t.hits = 0;
      t.collider.enabled = true;
    }
    this.banks.left.resetTimer = 0;
    this.banks.right.resetTimer = 0;
    this.banks.left.clears = 0;
    this.banks.right.clears = 0;
  };

  /* -------------------------------------------------------------------------
   * Inputs
   * ---------------------------------------------------------------------- */
  Game.prototype.setFlipper = function (side, pressed) {
    var f = this.flippers[side];
    if (!f) return;
    pressed = !!pressed;
    if (f.pressed === pressed) return;
    f.pressed = pressed;
    if (pressed) this.stats.flipperPresses++;
    this._emit('flipper', { side: side, down: pressed });
  };

  Game.prototype.pressPlunger = function () {
    if (this.mode !== MODE.SERVE || this.plungerHeld) return false;
    this.plungerHeld = true;
    this._emit('chargeStart', {});
    return true;
  };

  Game.prototype.releasePlunger = function () {
    if (!this.plungerHeld) return false;
    this.plungerHeld = false;
    if (this.mode === MODE.SERVE) {
      var power = clamp(this.plungerCharge, 0, 1);
      this._launch(power);
    } else {
      this._emit('chargeCancel', {});
    }
    return true;
  };

  Game.prototype.cancelPlunger = function () {
    if (!this.plungerHeld) return false;
    this.plungerHeld = false;
    this.plungerCharge = 0;
    this._emit('chargeCancel', {});
    return true;
  };

  Game.prototype._launch = function (power) {
    var L = this.table.launch;
    var balls = this._activeBalls();
    if (!balls.length) return;
    var b = balls[0];
    var speed = L.minSpeed + clamp(power, 0, 1) * (L.maxSpeed - L.minSpeed);
    b.x = L.laneCenterX; b.y = L.restY;
    b.vx = 0; b.vy = -speed;
    b.prevX = b.x; b.prevY = b.y; b._prevY = b.y; b._slowTime = 0;
    this.plungerCharge = 0;
    this.plungerReleaseAnim = 1;
    this.mode = MODE.TRANSIT;
    this.gate.enabled = false;
    this.stats.launches++;
    this.lastLaunch = { power: power, speed: speed };
    this._emit('launch', { power: power, speed: speed, x: b.x, y: b.y });
  };

  Game.prototype.nudge = function () {
    if (this.mode !== MODE.PLAYING) return false;
    if (this.nudgeCooldown > 0) return false;
    this.nudgeCooldown = 0.45;
    this.nudgeDir = this.nudgeDir === 1 ? -1 : 1;
    var dir = this.nudgeDir;
    var balls = this._activeBalls();
    for (var i = 0; i < balls.length; i++) {
      balls[i].vx += dir * 115;
      balls[i].vy -= 40;
      balls[i]._slowTime = 0;
    }
    this.stats.nudges++;
    this._emit('nudge', { dir: dir, x: 360, y: 640 });
    return true;
  };

  /* -------------------------------------------------------------------------
   * Active ball helpers
   * ---------------------------------------------------------------------- */
  Game.prototype._activeBalls = function () {
    var out = [];
    for (var i = 0; i < this.world.balls.length; i++) if (this.world.balls[i].active) out.push(this.world.balls[i]);
    return out;
  };

  Game.prototype._targetById = function (id) {
    for (var i = 0; i < this.targets.length; i++) if (this.targets[i].id === id) return this.targets[i];
    return null;
  };

  Game.prototype._isInLaunchChannel = function (b) {
    var C = this.table.playfield.dome;
    if (b.x > 630 && b.y > 430) return true; // straight lane
    var dx = b.x - C.x, dy = b.y - C.y;
    var r = hypot(dx, dy);
    var ang = Math.atan2(dy, dx);
    var exitRad = this.table.launch.exitAngle;
    return r > 266 && r < 330 && ang > exitRad - 0.018 && ang <= 0.08;
  };

  /* -------------------------------------------------------------------------
   * Main fixed step (call with dt = 1/60)
   * ---------------------------------------------------------------------- */
  Game.prototype.step = function (dt) {
    dt = dt != null ? dt : FIXED_DT;
    this.time += dt;
    this.stats.steps++;

    // ---- timers ----
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        if (this.combo > 0) {
          this.combo = 0;
          this._emit('comboBreak', {});
        }
      }
    }
    if (this.nudgeCooldown > 0) this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);

    if (this.laneResetTimer > 0) {
      this.laneResetTimer -= dt;
      if (this.laneResetTimer <= 0) {
        this.laneResetTimer = 0;
        for (var li = 0; li < this.lanes.length; li++) this.lanes[li].lit = false;
        this._emit('lanesReset', {});
      }
    }

    // banks: reset timer & raise when clear of balls
    var sides = ['left', 'right'];
    for (var si = 0; si < sides.length; si++) {
      var bank = this.banks[sides[si]];
      if (bank.resetTimer > 0) {
        bank.resetTimer -= dt;
        if (bank.resetTimer <= 0) {
          if (this._bankCanRaise(sides[si])) {
            bank.resetTimer = 0;
            this._raiseBank(sides[si]);
          } else {
            bank.resetTimer = 0.08;
          }
        }
      }
    }

    // visual decay timers
    for (var bi = 0; bi < this.bumpers.length; bi++) {
      if (this.bumpers[bi].flash > 0) this.bumpers[bi].flash = Math.max(0, this.bumpers[bi].flash - dt * 4.4);
    }
    for (var sl = 0; sl < this.slingshots.length; sl++) {
      if (this.slingshots[sl].flash > 0) this.slingshots[sl].flash = Math.max(0, this.slingshots[sl].flash - dt * 5.0);
    }
    for (var lf = 0; lf < 3; lf++) if (this.laneFlash[lf] > 0) this.laneFlash[lf] = Math.max(0, this.laneFlash[lf] - dt * 3.0);
    if (this.laneFlashAll > 0) this.laneFlashAll = Math.max(0, this.laneFlashAll - dt * 1.6);
    if (this.plungerReleaseAnim > 0) this.plungerReleaseAnim = Math.max(0, this.plungerReleaseAnim - dt * 4.5);
    for (var ti = 0; ti < this.targets.length; ti++) {
      var tg = this.targets[ti];
      var goal = tg.down ? 0 : 1;
      var speedAnim = dt * 9;
      if (tg.anim < goal) tg.anim = Math.min(goal, tg.anim + speedAnim);
      else if (tg.anim > goal) tg.anim = Math.max(goal, tg.anim - speedAnim);
    }

    // ---- plunger charging & serve hold ----
    var L = this.table.launch;
    if (this.mode === MODE.SERVE) {
      var sb = this.world.balls[0];
      if (this.plungerHeld) {
        this.plungerCharge = Math.min(1, this.plungerCharge + dt / L.chargeTime);
        if (this.onCharge) {
          try { this.onCharge(this.plungerCharge); } catch (err) { this.stats.hookErrors++; this.hookError = String(err); }
        }
      }
      if (sb) {
        sb.x = L.laneCenterX;
        sb.y = L.restY + this.plungerCharge * L.chargeDepth;
        sb.vx = 0; sb.vy = 0;
        sb.px = sb.x; sb.py = sb.y;
        sb.prevX = sb.x; sb.prevY = sb.y;
        sb._prevY = sb.y;
      }
    } else if (this.plungerHeld) {
      this.plungerHeld = false;
      this.plungerCharge = 0;
    }

    // remember pre-step Y for rollover lane crossing detection
    var activeBefore = this._activeBalls();
    for (var ai = 0; ai < activeBefore.length; ai++) activeBefore[ai]._prevY = activeBefore[ai].y;
    for (var aj = 0; aj < activeBefore.length; aj++) activeBefore[aj].prevX = activeBefore[aj].x;

    // ---- physics (8 sub-steps inside World.step) ----
    this.world.step(dt);

    // keep kinematic ball exactly on the plunger during serve
    if (this.mode === MODE.SERVE) {
      var held = this.world.balls[0];
      if (held) {
        held.x = L.laneCenterX;
        held.y = L.restY + this.plungerCharge * L.chargeDepth;
        held.vx = 0; held.vy = 0; held.px = held.x; held.py = held.y;
      }
    }

    // ---- physics collision events ----
    this._processPhysicsEvents();

    // ---- gameplay sensor / state updates ----
    if (this.mode === MODE.TRANSIT) {
      this._processTransit();
    } else if (this.mode === MODE.PLAYING) {
      this._processLanes();
      this._processDrain();
      if (this.mode === MODE.PLAYING) this._processStuck(dt);
    } else if (this.mode === MODE.DRAINED) {
      this.serveTimer -= dt;
      if (this.serveTimer <= 0) {
        this.serveTimer = 0;
        this._serveBall();
      }
    }
  };

  /* -------------------------------------------------------------------------
   * Physics event handlers
   * ---------------------------------------------------------------------- */
  Game.prototype._processPhysicsEvents = function () {
    var evs = this.world.events;
    if (!evs.length) return;
    var inPlay = this.mode === MODE.PLAYING;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (!inPlay) continue; // transit / serve collisions never score
      if (e.type === 'bumper') this._onBumper(e);
      else if (e.type === 'sling') this._onSling(e);
      else if (e.type === 'target') this._onTarget(e);
      else if (e.type === 'flipper') {
        if (e.impact > 150) this._emit('flipperHit', { side: e.side, impact: e.impact, t: e.t, x: e.x, y: e.y, omega: e.omega });
      } else if (e.type === 'gate') {
        this._emit('gateHit', { x: e.x, y: e.y, impact: e.impact });
      } else if (e.impact > 620) {
        this._emit('wallHit', { tag: e.type, x: e.x, y: e.y, impact: e.impact });
      }
    }
    this.world.clearEvents();
  };

  Game.prototype._onBumper = function (e) {
    var id = e.data && e.data.id;
    var b = this.bumpers[id];
    if (!b) return;
    b.flash = 1;
    b.hits++;
    b.lastHitAt = this.time;
    this.stats.bumperHits++;
    var pts = this._registerHit('bumper', SCORE.bumper, b.x, b.y);
    this._emit('bumper', {
      id: id, x: b.x, y: b.y, points: pts, combo: this.combo,
      impact: e.impact, nx: e.nx, ny: e.ny, multiplier: this.multiplier
    });
  };

  Game.prototype._onSling = function (e) {
    var side = e.data && e.data.side;
    var s = side === 'left' ? this.slingshots[0] : this.slingshots[1];
    if (!s) return;
    s.flash = 1;
    s.hits++;
    this.stats.slingHits++;
    var pts = this._registerHit('sling', SCORE.sling, e.x, e.y);
    this._emit('sling', {
      id: s.id, side: s.side, x: e.x, y: e.y, nx: e.nx, ny: e.ny,
      points: pts, combo: this.combo, impact: e.impact, multiplier: this.multiplier
    });
  };

  Game.prototype._onTarget = function (e) {
    var id = e.data && e.data.id;
    var t = this._targetById(id);
    if (!t || t.down) return;
    t.down = true;
    t.hits++;
    t.collider.enabled = false;
    this.stats.targetHits++;
    var fx = t.side === 'left' ? t.x2 + 26 : t.x1 - 26;
    var pts = this._registerHit('target', SCORE.target, fx, t.cy);
    this._emit('target', {
      id: id, side: t.side, index: t.index, x: t.cx, y: t.cy,
      points: pts, combo: this.combo, impact: e.impact, multiplier: this.multiplier
    });
    // bank cleared?
    var bank = this.banks[t.bank];
    var ids = this.table.banks[t.bank].targets;
    var allDown = true;
    for (var k = 0; k < ids.length; k++) {
      var tt = this._targetById(ids[k]);
      if (!tt || !tt.down) { allDown = false; break; }
    }
    if (allDown) this._onBankClear(t.bank);
  };

  Game.prototype._onBankClear = function (side) {
    var bank = this.banks[side];
    if (!bank || bank.resetTimer > 0) return;
    bank.clears++;
    this.stats.bankClears++;
    this.bankClearCount++;
    bank.resetTimer = 1.35;
    var mult = this.multiplier;
    var bonus = SCORE.bankClear * mult;
    this._addScoreRaw(bonus);
    this.scoreLog.push({ kind: 'bankClear', points: bonus, base: SCORE.bankClear, mult: mult, combo: this.combo, x: Math.round(bank.cx), y: Math.round(bank.cy), t: Math.round(this.time * 100) / 100 });
    if (this.scoreLog.length > 60) this.scoreLog.shift();
    this._emit('bankClear', {
      side: side, points: bonus, clears: bank.clears, bankClearCount: this.bankClearCount,
      x: bank.cx, y: bank.cy, multiplier: mult
    });
    if (this.bankClearCount >= SCORE.banksForMultiball) {
      if (!this.multiballUsed) {
        this._triggerMultiball('banks');
      } else {
        var jackpot = SCORE.multiballJackpot * mult;
        this._addScoreRaw(jackpot);
        this._emit('multiballJackpot', { points: jackpot, x: bank.cx, y: bank.cy, reason: 'banks' });
      }
    }
  };

  Game.prototype._bankCanRaise = function (side) {
    var ids = this.table.banks[side].targets;
    var balls = this._activeBalls();
    var R = this.table.ballRadius;
    for (var i = 0; i < ids.length; i++) {
      var t = this._targetById(ids[i]);
      if (!t) continue;
      for (var j = 0; j < balls.length; j++) {
        var b = balls[j];
        var cx = clamp(b.x, t.x1, t.x2), cy = clamp(b.y, t.y1, t.y2);
        if (hypot(b.x - cx, b.y - cy) < R + 3) return false;
      }
    }
    return true;
  };

  Game.prototype._raiseBank = function (side) {
    var ids = this.table.banks[side].targets;
    for (var i = 0; i < ids.length; i++) {
      var t = this._targetById(ids[i]);
      if (!t) continue;
      t.down = false;
      t.collider.enabled = true;
    }
    this._emit('bankReset', { side: side, x: this.banks[side].cx, y: this.banks[side].cy });
  };

  /* -------------------------------------------------------------------------
   * Scoring & combo
   * ---------------------------------------------------------------------- */
  Game.prototype._addScoreRaw = function (pts) {
    if (!(pts > 0)) return;
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this._saveHighScore();
    }
    if (!this.newRecord && this.score > this.recordAtStart) {
      this.newRecord = true;
      this._emit('newHighScore', { score: this.score, highScore: this.highScore });
    }
  };

  Game.prototype._registerHit = function (kind, base, x, y) {
    this.combo += 1;
    if (this.combo > this.comboBest) this.comboBest = this.combo;
    this.comboTimer = SCORE.comboWindow;
    var mult = this.multiplier;
    var pts = base * mult;
    if (this.combo >= 2) {
      pts += Math.min(SCORE.comboBonusCap, this.combo * SCORE.comboUnit) * mult;
    }
    this._addScoreRaw(pts);
    this.scoreLog.push({
      kind: kind, base: base, points: pts, mult: mult, combo: this.combo,
      x: Math.round(x), y: Math.round(y), t: Math.round(this.time * 100) / 100
    });
    if (this.scoreLog.length > 60) this.scoreLog.shift();

    if (this.combo % SCORE.comboMilestoneEvery === 0) {
      this._emit('comboMilestone', { combo: this.combo, x: x, y: y });
    }
    if (this.combo === SCORE.comboMultiball) {
      if (!this.multiballUsed) this._triggerMultiball('combo');
      else {
        var jackpot = SCORE.multiballJackpot * mult;
        this._addScoreRaw(jackpot);
        this._emit('multiballJackpot', { points: jackpot, x: x, y: y, reason: 'combo' });
      }
    }
    return pts;
  };

  Game.prototype._triggerMultiball = function (reason) {
    var balls = this._activeBalls();
    if (this.multiballUsed || balls.length >= 2) {
      var bonus = SCORE.multiballJackpot * this.multiplier;
      this._addScoreRaw(bonus);
      this._emit('multiballJackpot', { points: bonus, x: this.table.spawn.x, y: this.table.spawn.y, reason: reason });
      return false;
    }
    this.multiballUsed = true;
    this.stats.multiballTriggers++;
    var s = this.table.spawn;
    var dir = this.stats.multiballTriggers % 2 === 1 ? 1 : -1;
    var nb = this.world.addBall(s.x, s.y, dir * 50, 170, this.table.ballRadius, { tag: 'bonus' });
    nb.isBonus = true;
    nb._prevY = nb.y; nb.prevY = nb.y; nb.prevX = nb.x; nb._slowTime = 0;
    var bonusPts = SCORE.multiball * this.multiplier;
    this._addScoreRaw(bonusPts);
    this.scoreLog.push({
      kind: 'multiball', base: SCORE.multiball, points: bonusPts, mult: this.multiplier,
      combo: this.combo, x: s.x, y: s.y, t: Math.round(this.time * 100) / 100
    });
    if (this.scoreLog.length > 60) this.scoreLog.shift();
    this._emit('multiball', {
      x: s.x, y: s.y, points: bonusPts, reason: reason,
      activeBalls: balls.length + 1
    });
    return true;
  };

  /* -------------------------------------------------------------------------
   * Rollover lanes
   * ---------------------------------------------------------------------- */
  Game.prototype._processLanes = function () {
    if (this.laneResetTimer > 0) return;
    var balls = this._activeBalls();
    for (var bi = 0; bi < balls.length; bi++) {
      var b = balls[bi];
      var prevY = b._prevY != null ? b._prevY : b.y;
      var currY = b.y;
      if (prevY === currY) continue;
      for (var i = 0; i < this.lanes.length; i++) {
        var lane = this.lanes[i];
        if (lane.lit) continue;
        if (b.x >= lane.x1 && b.x <= lane.x2 && ((prevY < lane.y) !== (currY < lane.y))) {
          lane.lit = true;
          this.laneFlash[i] = 1;
          var pts = this._registerHit('lane', SCORE.lane, lane.cx, lane.y - 12);
          this._emit('lane', {
            index: i, x: lane.cx, y: lane.y, points: pts, combo: this.combo,
            lit: this.lanes.map(function (l) { return l.lit; }),
            multiplier: this.multiplier
          });
          if (this.lanes[0].lit && this.lanes[1].lit && this.lanes[2].lit) this._completeLanes();
          break; // at most one lane per ball per frame
        }
      }
    }
  };

  Game.prototype._completeLanes = function () {
    var prevMult = this.multiplier;
    var bonus = SCORE.lanesComplete * this.multiplier;
    this._addScoreRaw(bonus);
    this.scoreLog.push({
      kind: 'lanesComplete', base: SCORE.lanesComplete, points: bonus, mult: this.multiplier,
      combo: this.combo, x: 360, y: 230, t: Math.round(this.time * 100) / 100
    });
    if (this.scoreLog.length > 60) this.scoreLog.shift();
    if (this.multiplier < 3) this.multiplier += 1;
    this.laneResetTimer = 0.9;
    this.laneFlashAll = 1;
    this.stats.laneCompletions++;
    // bonus multiplier badge
    for (var i = 0; i < 3; i++) this.laneFlash[i] = 1;
    this._emit('lanesComplete', {
      points: bonus, previousMultiplier: prevMult, multiplier: this.multiplier,
      x: 360, y: 222
    });
  };

  /* -------------------------------------------------------------------------
   * Launch transit & drain
   * ---------------------------------------------------------------------- */
  Game.prototype._processTransit = function () {
    var L = this.table.launch;
    var balls = this._activeBalls();
    if (!balls.length) { this._serveBall(); return; }
    var b = balls[0];
    var sp = hypot(b.vx, b.vy);

    // rolled back to the plunger? -> ready to launch again
    if ((b.y > L.restY + 22 && b.vy > -30 && sp < 110) || (b.y > L.restY + 40)) {
      this.mode = MODE.SERVE;
      this.plungerCharge = 0;
      this.plungerHeld = false;
      this.gate.enabled = false;
      b.x = L.laneCenterX; b.y = L.restY; b.vx = 0; b.vy = 0;
      b.prevX = b.x; b.prevY = b.y; b._prevY = b.y;
      this._emit('relaunchReady', {});
      return;
    }

    if (!this._isInLaunchChannel(b)) {
      this.mode = MODE.PLAYING;
      this.gate.enabled = true;
      b._prevY = b.y; b.prevX = b.x; b.prevY = b.y;
      this._emit('gateClose', { x: L.exitPoint.x, y: L.exitPoint.y });
      this._emit('enterPlayfield', { x: b.x, y: b.y, speed: sp });
    }
  };

  Game.prototype._processDrain = function () {
    var drainY = this.table.drain.y;
    var H = this.table.H;
    var gone = [];
    var balls = this.world.balls;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b.active) continue;
      if (b.y > drainY || b.y > H + 30) gone.push(b);
    }
    if (!gone.length) return;
    var drain = this.table.drain;
    for (var g = 0; g < gone.length; g++) {
      gone[g].active = false;
      this.stats.drains++;
    }
    this.world.balls = this.world.balls.filter(function (b) { return b.active; });
    var remaining = this.world.balls.length;
    for (var k = 0; k < gone.length; k++) {
      this._emit('drain', {
        x: clamp(gone[k].x, drain.centerX - 70, drain.centerX + 70),
        y: 1176, tag: gone[k].tag, remaining: remaining
      });
    }
    if (remaining > 0) {
      this._emit('ballLostPartial', { remaining: remaining });
    } else {
      this._loseBall();
    }
  };

  Game.prototype._loseBall = function () {
    this.ballsLeft -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.stats.ballsLost++;
    this._saveHighScore();
    if (this.ballsLeft <= 0) {
      this.ballsLeft = 0;
      this.mode = MODE.GAMEOVER;
      this.plungerHeld = false;
      this.plungerCharge = 0;
      this.stats.gamesPlayed++;
      this._emit('gameOver', { score: this.score, highScore: this.highScore, newRecord: this.newRecord });
    } else {
      this.mode = MODE.DRAINED;
      this.serveTimer = 0.85;
      this._emit('ballLost', { ballsLeft: this.ballsLeft, score: this.score });
    }
  };

  /* -------------------------------------------------------------------------
   * Stuck-ball rescue (auto nudge) — per ball, never touches a cradled ball
   * ---------------------------------------------------------------------- */
  Game.prototype._nearFlipper = function (b, f) {
    var cos = Math.cos(f.angle), sin = Math.sin(f.angle);
    var ex = f.px + cos * f.length, ey = f.py + sin * f.length;
    var d = P.distPointSegment(b.x, b.y, f.px, f.py, ex, ey).dist;
    return d < b.r + f.radius + 4.5;
  };

  Game.prototype._processStuck = function (dt) {
    var balls = this._activeBalls();
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      var sp = hypot(b.vx, b.vy);
      var cradled = false;
      if (sp < 45) {
        var fl = this.flippers.left, fr = this.flippers.right;
        if (fl.pressed && this._nearFlipper(b, fl)) cradled = true;
        if (fr.pressed && this._nearFlipper(b, fr)) cradled = true;
      }
      if (sp < 22 && !cradled) b._slowTime = (b._slowTime || 0) + dt;
      else b._slowTime = 0;

      if (b._slowTime > 4.0) {
        var dir = this.world.nextRandom() * 2 - 1;
        b.vx += dir * 150 + (b.x < 360 ? 55 : -55);
        b.vy -= 125;
        b._slowTime = 0;
        this.stats.autoNudges++;
        this._emit('autoNudge', { x: b.x, y: b.y, dir: dir });
      }
    }
  };

  /* -------------------------------------------------------------------------
   * Snapshot (JSON-serializable, used by renderer / HUD / tests)
   * ---------------------------------------------------------------------- */
  Game.prototype.getSnapshot = function () {
    var balls = [];
    var wb = this.world.balls;
    for (var i = 0; i < wb.length; i++) {
      var b = wb[i];
      if (!b.active) continue;
      balls.push({
        id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy,
        speed: Math.round(hypot(b.vx, b.vy) * 100) / 100,
        r: b.r, isBonus: !!b.isBonus, tag: b.tag
      });
    }
    var minClear = this.world.getMinClearance();
    return {
      mode: this.mode,
      time: Math.round(this.time * 1000) / 1000,
      score: this.score,
      highScore: this.highScore,
      recordAtStart: this.recordAtStart,
      newRecord: this.newRecord,
      ballsLeft: this.ballsLeft,
      multiplier: this.multiplier,
      combo: this.combo,
      comboTimer: Math.round(this.comboTimer * 1000) / 1000,
      comboBest: this.comboBest,
      multiballUsed: this.multiballUsed,
      bankClearCount: this.bankClearCount,
      activeBalls: balls,
      activeBallCount: balls.length,
      plunger: {
        charge: Math.round(this.plungerCharge * 1000) / 1000,
        held: this.plungerHeld,
        releaseAnim: Math.round(this.plungerReleaseAnim * 1000) / 1000
      },
      gateOpen: !this.gate.enabled,
      lanes: {
        lit: [this.lanes[0].lit, this.lanes[1].lit, this.lanes[2].lit],
        resetTimer: Math.round(this.laneResetTimer * 1000) / 1000,
        flash: [this.laneFlash[0], this.laneFlash[1], this.laneFlash[2]],
        flashAll: this.laneFlashAll
      },
      bumpers: this.bumpers.map(function (x) {
        return { id: x.id, flash: Math.round(x.flash * 1000) / 1000, hits: x.hits };
      }),
      slingshots: this.slingshots.map(function (x) {
        return { id: x.id, side: x.side, flash: Math.round(x.flash * 1000) / 1000, hits: x.hits };
      }),
      targets: this.targets.map(function (x) {
        return { id: x.id, down: x.down, anim: Math.round(x.anim * 1000) / 1000, hits: x.hits, enabled: x.collider.enabled };
      }),
      banks: {
        left: { clears: this.banks.left.clears, resetTimer: Math.round(this.banks.left.resetTimer * 1000) / 1000 },
        right: { clears: this.banks.right.clears, resetTimer: Math.round(this.banks.right.resetTimer * 1000) / 1000 }
      },
      flippers: {
        left: {
          angle: this.flippers.left.angle, pressed: this.flippers.left.pressed,
          omega: Math.round(this.flippers.left.omega * 100) / 100, restAngle: this.flippers.left.restAngle, upAngle: this.flippers.left.upAngle
        },
        right: {
          angle: this.flippers.right.angle, pressed: this.flippers.right.pressed,
          omega: Math.round(this.flippers.right.omega * 100) / 100, restAngle: this.flippers.right.restAngle, upAngle: this.flippers.right.upAngle
        }
      },
      stats: {
        steps: this.stats.steps,
        launches: this.stats.launches,
        drains: this.stats.drains,
        ballsLost: this.stats.ballsLost,
        gamesPlayed: this.stats.gamesPlayed,
        restarts: this.stats.restarts,
        nudges: this.stats.nudges,
        autoNudges: this.stats.autoNudges,
        multiballTriggers: this.stats.multiballTriggers,
        laneCompletions: this.stats.laneCompletions,
        bankClears: this.stats.bankClears,
        bumperHits: this.stats.bumperHits,
        slingHits: this.stats.slingHits,
        targetHits: this.stats.targetHits,
        flipperPresses: this.stats.flipperPresses,
        hookErrors: this.stats.hookErrors
      },
      physics: {
        substeps: this.world.substeps,
        frames: this.world.stats.frames,
        substepCalls: this.world.stats.substepCalls,
        clampCount: this.world.stats.clampCount,
        maxSpeedSeen: Math.round(this.world.stats.maxSpeedSeen * 1000) / 1000,
        maxPenetrationFix: Math.round(this.world.stats.maxPenetrationFix * 1000) / 1000,
        nanGuard: this.world.stats.nanGuard,
        minClearance: minClear && isFinite(minClear.clearance) ? Math.round(minClear.clearance * 10000) / 10000 : null,
        minClearanceTag: minClear ? minClear.tag : null
      },
      lastLaunch: this.lastLaunch,
      serveCount: this.serveCount,
      hookErrors: this.stats.hookErrors,
      hookError: this.hookError,
      events: this.gameEvents.slice(-18),
      scoreLog: this.scoreLog.slice(-12)
    };
  };

  /* -------------------------------------------------------------------------
   * Debug / test helpers (drive deterministic scenarios without real time)
   * ---------------------------------------------------------------------- */
  Game.prototype.debugStartPlaying = function (x, y, vx, vy, opts) {
    opts = opts || {};
    this.world.balls.length = 0;
    this.world.clearEvents();
    var b = this.world.addBall(x, y, vx || 0, vy || 0, this.table.ballRadius, { tag: opts.tag || 'debug' });
    b.isBonus = !!opts.bonus;
    b._prevY = b.y; b.prevY = b.y; b.prevX = b.x; b._slowTime = 0;
    this.mode = MODE.PLAYING;
    this.gate.enabled = true;
    this.plungerHeld = false;
    this.plungerCharge = 0;
    this.plungerReleaseAnim = 0;
    this.combo = 0;
    this.comboTimer = 0;
    if (opts.resetTargets) this._resetTargetsImmediate();
    if (opts.resetLanes) {
      for (var i = 0; i < this.lanes.length; i++) { this.lanes[i].lit = false; this.laneFlash[i] = 0; }
      this.laneResetTimer = 0;
      this.laneFlashAll = 0;
    }
    if (opts.resetMultiplier) this.multiplier = 1;
    if (opts.resetMultiball) { this.multiballUsed = false; this.bankClearCount = 0; }
    return b;
  };

  Game.prototype.debugTeleport = function (x, y, vx, vy, index) {
    var balls = this._activeBalls();
    var b = balls[index || 0];
    if (!b) return false;
    b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0;
    b.px = x; b.py = y; b._safeX = x; b._safeY = y;
    b.prevX = x; b.prevY = y; b._prevY = y; b._slowTime = 0;
    return true;
  };

  Game.prototype.debugSpawnBall = function (x, y, vx, vy, isBonus) {
    var b = this.world.addBall(x, y, vx || 0, vy || 0, this.table.ballRadius, { tag: isBonus ? 'bonus' : 'debug' });
    b.isBonus = !!isBonus;
    b._prevY = b.y; b.prevY = b.y; b.prevX = b.x; b._slowTime = 0;
    return this._activeBalls().length - 1;
  };

  Game.prototype.debugDrainAll = function () {
    var balls = this._activeBalls();
    for (var i = 0; i < balls.length; i++) {
      balls[i].y = this.table.drain.y + 40;
      balls[i].vy = 500;
    }
    return balls.length;
  };

  Game.prototype.debugResetHighScore = function () {
    this.highScore = 0;
    this.recordAtStart = 0;
    this.newRecord = false;
    try { if (this.storage) this.storage.removeItem(HIGHSCORE_KEY); } catch (e) { /* ignore */ }
  };

  Game.prototype.debugTick = function (seconds) {
    var frames = Math.max(1, Math.round((seconds || 1 / 60) / FIXED_DT));
    for (var i = 0; i < frames; i++) this.step(FIXED_DT);
    return frames;
  };

  var api = {
    Game: Game,
    MODE: MODE,
    SCORE: SCORE,
    HIGHSCORE_KEY: HIGHSCORE_KEY,
    FIXED_DT: FIXED_DT
  };

  root.CyberGame = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);