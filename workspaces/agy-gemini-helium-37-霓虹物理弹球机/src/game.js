/*
 * CyberPinball — Main Game Loop, State Machine, Input & Arcade Juice Controller.
 * Zero-dependency browser JS module exposing `window.CyberGame` and `window.__CYBER_PINBALL__`.
 */
(function (root) {
  'use strict';

  var BEST_SCORE_KEY = 'cyber_pinball_best_score';
  var MAX_PARTICLES = 240;
  var MAX_POPUPS = 28;
  var MAX_LIVES = 3;
  var BALL_SAVE_DURATION = 6.0;
  var SKILL_SHOT_DURATION = 3.0;
  var COMBO_DURATION = 3.2;
  var BALL_LOST_DURATION = 0.85;
  var PLUNGER_CHARGE_TIME = 0.9;
  var NUDGE_COOLDOWN = 0.38;
  var TILT_THRESHOLD = 3.0;
  var TILT_DECAY_PER_SEC = 0.32;
  var TILT_LOCK_DURATION = 1.6;
  var GAMEOVER_RESTART_GUARD = 0.4;
  var MAX_FRAME_DT = 0.05;
  var MAX_STEPS_PER_FRAME = 3;
  var LAUNCH_BANNER_TEXT = '按住空格 / ↓ 蓄力发射';

  var LEFT_FLIPPER_CODES = {
    KeyA: true,
    ArrowLeft: true,
    ShiftLeft: true,
  };
  var RIGHT_FLIPPER_CODES = {
    KeyD: true,
    ArrowRight: true,
    ShiftRight: true,
  };
  var PLUNGER_CODES = {
    Space: true,
    ArrowDown: true,
  };
  var PREVENT_DEFAULT_CODES = {
    Space: true,
    ArrowLeft: true,
    ArrowRight: true,
    ArrowDown: true,
    ArrowUp: true,
  };

  function safeReadBestScore() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        var raw = localStorage.getItem(BEST_SCORE_KEY);
        var parsed = parseInt(raw, 10);
        if (isFinite(parsed) && parsed > 0) return parsed;
      }
    } catch (e) {
      // Storage may be unavailable in restricted contexts.
    }
    return 0;
  }

  function safeWriteBestScore(value) {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(BEST_SCORE_KEY, String(Math.max(0, Math.floor(value))));
      }
    } catch (e) {
      // Ignore persistence failures.
    }
  }

  function formatNumber(n) {
    var v = Math.max(0, Math.floor(isFinite(n) ? n : 0));
    try {
      return v.toLocaleString('en-US');
    } catch (e) {
      return String(v);
    }
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hasSvgIcon(el) {
    return Boolean(el && typeof el.querySelector === 'function' && el.querySelector('svg'));
  }

  function setVisible(el, visible) {
    if (!el) return;
    var show = Boolean(visible);
    el.hidden = !show;
    el.setAttribute('aria-hidden', show ? 'false' : 'true');
    if (el.classList) {
      el.classList.toggle('hidden', !show);
      el.classList.toggle('is-hidden', !show);
    }
  }

  function createGame() {
    var TableMod = root.CyberTable;
    var PhysicsMod = root.CyberPhysics;
    var AudioMod = root.CyberAudio;
    var RendererMod = root.CyberRenderer;

    var C = (TableMod && TableMod.CONST) || {
      TABLE_W: 520,
      TABLE_H: 880,
      PLAY_CX: 235,
      BALL_R: 11,
      FIXED_DT: 1 / 60,
      SHOOTER_X: 477,
      SHOOTER_DIVIDER_X: 452,
      PLUNGER_REST_Y: 758,
      PLUNGER_MAX_PULL: 56,
      DRAIN_Y: 858,
    };

    var FIXED_DT = C.FIXED_DT || 1 / 60;

    // Runtime state
    var initialized = false;
    var destroyed = false;
    var table = null;
    var renderer = null;
    var resizeObserver = null;
    var rafId = 0;
    var lastFrameTs = 0;
    var accumulator = 0;
    var simTime = 0;

    var phase = 'title'; // 'title' | 'playing' | 'ball_lost' | 'gameover' | 'paused'
    var score = 0;
    var bestScore = safeReadBestScore();
    var roundStartBest = bestScore;
    var isNewRecord = false;
    var ballsLeft = MAX_LIVES;
    var multiplier = 1;
    var combo = 0;
    var comboTimer = 0;
    var maxCombo = 0;
    var comboMultiballUsed = false;
    var lockCount = 0;
    var multiballActive = false;
    var multiballCount = 0;
    var ballSaveTimer = 0;
    var ballSaveArmed = true;
    var skillShotTimer = 0;
    var ballLostTimer = 0;
    var gameOverElapsed = 0;

    var tiltMeter = 0;
    var tiltLock = false;
    var tiltLockTimer = 0;
    var nudgeCooldown = 0;
    var nextNudgeDir = -1;

    var nextBallId = 1;
    var balls = [];
    var particles = [];
    var popups = [];

    var shakeMag = 0;
    var shakeX = 0;
    var shakeY = 0;
    var flashAlpha = 0;
    var flashColor = '#00f0ff';

    var transientBannerText = '';
    var transientBannerTimer = 0;
    var transientBannerTone = 'info';

    // Input sets (prevent stuck/double-fired inputs across overlapping sources)
    var leftKeys = new Set();
    var rightKeys = new Set();
    var plungerKeys = new Set();
    var leftTouchBtns = new Set();
    var rightTouchBtns = new Set();
    var plungerTouchBtns = new Set();
    var canvasTouchSides = new Map(); // pointerId -> 'left' | 'right'
    var prevLeftPressed = false;
    var prevRightPressed = false;

    // Cached DOM refs
    var dom = {};
    var hudCache = {};
    var boundListeners = [];

    function bind(target, type, handler, opts) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, handler, opts);
      boundListeners.push({ target: target, type: type, handler: handler, opts: opts });
    }

    function queryDom() {
      var byId = function (id) {
        return typeof document !== 'undefined' ? document.getElementById(id) : null;
      };
      dom = {
        canvas: byId('game-canvas'),
        stage: byId('canvas-stage'),
        hudScore: byId('hud-score'),
        hudBest: byId('hud-best'),
        hudMultiplier: byId('hud-multiplier'),
        hudCombo: byId('hud-combo'),
        hudBalls: byId('hud-balls'),
        hudLockPips: byId('hud-lock-pips'),
        hudMultiballState: byId('hud-multiball-state'),
        hudTilt: byId('hud-tilt'),
        btnMute: byId('btn-mute'),
        btnPause: byId('btn-pause'),
        btnNudge: byId('btn-nudge'),
        btnReset: byId('btn-reset'),
        btnTouchLeft: byId('btn-touch-left'),
        btnTouchRight: byId('btn-touch-right'),
        btnTouchLaunch: byId('btn-touch-launch'),
        btnTouchNudge: byId('btn-touch-nudge'),
        titleOverlay: byId('title-overlay'),
        btnStart: byId('btn-start'),
        titleBest: byId('title-best'),
        pauseOverlay: byId('pause-overlay'),
        btnResume: byId('btn-resume'),
        btnPauseRestart: byId('btn-pause-restart'),
        gameoverOverlay: byId('gameover-overlay'),
        finalScore: byId('final-score'),
        finalBest: byId('final-best'),
        newRecordBadge: byId('new-record-badge'),
        statMaxCombo: byId('stat-max-combo'),
        statMultiballs: byId('stat-multiballs'),
        btnRestart: byId('btn-restart'),
        statusBanner: byId('status-banner'),
      };
    }

    function clearTableInternals() {
      if (!table) return;
      if (TableMod && typeof TableMod.resetDynamic === 'function') {
        TableMod.resetDynamic(table);
      }
      if (table.rollovers) {
        for (var i = 0; i < table.rollovers.length; i++) {
          table.rollovers[i]._inside = {};
          table.rollovers[i].cooldown = 0;
        }
      }
      if (table.slingshots) {
        for (var j = 0; j < table.slingshots.length; j++) {
          table.slingshots[j]._cooldown = 0;
        }
      }
      if (table.flippers) {
        for (var k = 0; k < table.flippers.length; k++) {
          table.flippers[k].prevAngle = table.flippers[k].restAngle;
          table.flippers[k].pressed = false;
          table.flippers[k].flash = 0;
        }
      }
    }

    function createBall(x, y, vx, vy, opts) {
      var o = opts || {};
      return {
        id: nextBallId++,
        x: x,
        y: y,
        vx: vx || 0,
        vy: vy || 0,
        r: o.r != null ? o.r : C.BALL_R,
        active: o.active !== false,
        escapedShooter: Boolean(o.escapedShooter),
        inShooter: o.inShooter !== undefined ? Boolean(o.inShooter) : !o.escapedShooter,
        isMultiball: Boolean(o.isMultiball),
        glow: o.glow != null ? o.glow : (o.isMultiball ? 1.0 : 0.0),
        spin: 0,
        trail: [],
        stuckTimer: 0,
        _onPlunger: false,
        _trappedOnFlipper: false,
        _gateOpenEmitted: false,
      };
    }

    function spawnShooterBall() {
      var restY = table && table.plunger ? table.plunger.restY : C.PLUNGER_REST_Y;
      var ball = createBall(C.SHOOTER_X, restY - C.BALL_R, 0, 0, {
        escapedShooter: false,
        inShooter: true,
        isMultiball: false,
      });
      ball._onPlunger = true;
      balls = [ball];
      if (table && table.plunger) {
        table.plunger.currentY = table.plunger.restY;
        table.plunger.charge = 0;
        table.plunger.charging = false;
      }
      return ball;
    }

    function getWaitingBall() {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (b && b.active && !b.escapedShooter && Math.abs(b.x - C.SHOOTER_X) < 16 && b.y > 680) {
          return b;
        }
      }
      return null;
    }

    function countActiveBalls() {
      var count = 0;
      for (var i = 0; i < balls.length; i++) {
        if (balls[i] && balls[i].active) count++;
      }
      return count;
    }

    function isLeftPressed() {
      return leftKeys.size > 0 || leftTouchBtns.size > 0 || hasCanvasSide('left');
    }

    function isRightPressed() {
      return rightKeys.size > 0 || rightTouchBtns.size > 0 || hasCanvasSide('right');
    }

    function isPlungerHeld() {
      return plungerKeys.size > 0 || plungerTouchBtns.size > 0;
    }

    function hasCanvasSide(side) {
      var found = false;
      canvasTouchSides.forEach(function (val) {
        if (val === side) found = true;
      });
      return found;
    }

    function releaseAllInputs() {
      leftKeys.clear();
      rightKeys.clear();
      plungerKeys.clear();
      leftTouchBtns.clear();
      rightTouchBtns.clear();
      plungerTouchBtns.clear();
      canvasTouchSides.clear();
      prevLeftPressed = false;
      prevRightPressed = false;
      var touchBtns = [dom.btnTouchLeft, dom.btnTouchRight, dom.btnTouchLaunch];
      for (var i = 0; i < touchBtns.length; i++) {
        if (touchBtns[i] && touchBtns[i].classList) {
          touchBtns[i].classList.remove('pressed', 'is-pressed');
        }
      }
      if (table && table.plunger) {
        table.plunger.charging = false;
        table.plunger.charge = 0;
        table.plunger.currentY = table.plunger.restY;
      }
      if (AudioMod && typeof AudioMod.updateCharge === 'function') {
        AudioMod.updateCharge(0, false);
      }
    }

    function syncTableLights() {
      if (!table) return;
      if (table.lockLights) {
        for (var i = 0; i < table.lockLights.length; i++) {
          table.lockLights[i].lit = multiballActive || i < lockCount;
        }
      }
      if (table.multiplierLights) {
        for (var j = 0; j < table.multiplierLights.length; j++) {
          var ml = table.multiplierLights[j];
          ml.lit = ml.value <= multiplier;
        }
      }
    }

    function addScore(points) {
      var amt = Math.max(0, Math.round(points));
      if (amt <= 0) return 0;
      score += amt;
      if (score > bestScore) {
        bestScore = score;
        if (phase === 'playing') {
          safeWriteBestScore(bestScore);
        }
      }
      return amt;
    }

    function addShake(amount) {
      shakeMag = Math.min(14, Math.max(shakeMag, amount));
    }

    function addFlash(color, alpha) {
      if (alpha >= flashAlpha) {
        flashColor = color || '#00f0ff';
        flashAlpha = clamp(alpha, 0, 0.65);
      }
    }

    function showBanner(text, duration, tone) {
      transientBannerText = text || '';
      transientBannerTimer = duration || 1.6;
      transientBannerTone = tone || 'info';
      syncBanner();
    }

    function spawnSparks(x, y, count, color, speedMin, speedMax, sizeBase) {
      var sMin = speedMin != null ? speedMin : 70;
      var sMax = speedMax != null ? speedMax : 290;
      var baseSz = sizeBase != null ? sizeBase : 2.6;
      for (var i = 0; i < count; i++) {
        if (particles.length >= MAX_PARTICLES) {
          particles.shift();
        }
        var angle = Math.random() * Math.PI * 2;
        var speed = sMin + Math.random() * (sMax - sMin);
        var maxLife = 0.24 + Math.random() * 0.34;
        particles.push({
          type: 'spark',
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: baseSz * (0.65 + Math.random() * 0.85),
          color: color || '#00f0ff',
          life: maxLife,
          maxLife: maxLife,
        });
      }
    }

    function spawnRing(x, y, color, startR, endR, duration) {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift();
      }
      var dur = duration || 0.28;
      particles.push({
        type: 'ring',
        x: x,
        y: y,
        vx: 0,
        vy: 0,
        size: startR || 12,
        maxSize: endR || 56,
        color: color || '#00f0ff',
        life: dur,
        maxLife: dur,
      });
    }

    function spawnPopup(x, y, text, color, scale, big) {
      if (popups.length >= MAX_POPUPS) {
        popups.shift();
      }
      var maxLife = big ? 1.15 : 0.78;
      popups.push({
        x: clamp(x, 54, C.SHOOTER_DIVIDER_X - 42),
        y: clamp(y, 58, C.TABLE_H - 96),
        vy: big ? -48 : -62,
        text: text,
        color: color || '#00f0ff',
        life: maxLife,
        maxLife: maxLife,
        scale: scale || (big ? 1.28 : 1.0),
        big: Boolean(big),
      });
    }

    function updateParticlesAndPopups(dt) {
      var i;
      for (i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        if (p.type === 'ring') {
          var progress = 1 - p.life / p.maxLife;
          p.size += (p.maxSize - p.size) * Math.min(1, dt * 11 + progress * 0.08);
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 180 * dt;
        }
      }

      for (i = popups.length - 1; i >= 0; i--) {
        var pop = popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= 0.94;
      }

      if (shakeMag > 0.05) {
        shakeX = (Math.random() * 2 - 1) * shakeMag;
        shakeY = (Math.random() * 2 - 1) * shakeMag;
        shakeMag *= Math.exp(-15 * dt);
        if (shakeMag <= 0.05) {
          shakeMag = 0;
          shakeX = 0;
          shakeY = 0;
        }
      } else {
        shakeX = 0;
        shakeY = 0;
      }

      if (flashAlpha > 0) {
        flashAlpha = Math.max(0, flashAlpha - dt * 1.45);
      }

      if (transientBannerTimer > 0) {
        transientBannerTimer = Math.max(0, transientBannerTimer - dt);
        if (transientBannerTimer === 0) {
          transientBannerText = '';
          syncBanner();
        }
      }
    }

    function rotateRollovers(dir) {
      if (!table || !table.rollovers || table.rollovers.length < 2) return;
      var ros = table.rollovers;
      var n = ros.length;
      var prevLit = [];
      var i;
      for (i = 0; i < n; i++) {
        prevLit.push(Boolean(ros[i].lit));
      }
      var anyLit = false;
      for (i = 0; i < n; i++) {
        if (prevLit[i]) anyLit = true;
      }
      if (!anyLit) return;

      for (i = 0; i < n; i++) {
        var srcIdx = (i + (dir < 0 ? 1 : -1) + n) % n;
        ros[i].lit = prevLit[srcIdx];
        if (ros[i].lit) {
          ros[i].flash = Math.max(ros[i].flash || 0, 0.35);
        }
      }
    }

    function addCombo() {
      combo += 1;
      comboTimer = COMBO_DURATION;
      if (combo > maxCombo) maxCombo = combo;
      if (phase === 'playing' && !multiballActive && !comboMultiballUsed && combo >= 10) {
        comboMultiballUsed = true;
        triggerMultiball();
      }
    }

    function addLockProgress(amount) {
      if (multiballActive) return;
      lockCount += amount || 1;
      if (lockCount >= 3) {
        triggerMultiball();
      } else {
        syncTableLights();
      }
    }

    function findMultiballSpawnPoint() {
      var candidates = [
        { x: C.PLAY_CX, y: 185 },
        { x: C.PLAY_CX - 30, y: 185 },
        { x: C.PLAY_CX + 30, y: 185 },
        { x: C.PLAY_CX - 50, y: 188 },
        { x: C.PLAY_CX + 50, y: 188 },
      ];
      var minSepSq = (C.BALL_R * 2.4) * (C.BALL_R * 2.4);
      for (var i = 0; i < candidates.length; i++) {
        var pt = candidates[i];
        var clear = true;
        for (var j = 0; j < balls.length; j++) {
          var b = balls[j];
          if (!b || !b.active) continue;
          var dx = b.x - pt.x;
          var dy = b.y - pt.y;
          if (dx * dx + dy * dy < minSepSq) {
            clear = false;
            break;
          }
        }
        if (clear) return pt;
      }
      return candidates[0];
    }

    function triggerMultiball() {
      if (multiballActive) return;
      var pt = findMultiballSpawnPoint();
      var vx = (Math.random() < 0.5 ? -1 : 1) * 220;
      var vy = -120;
      var bonusBall = createBall(pt.x, pt.y, vx, vy, {
        escapedShooter: true,
        inShooter: false,
        isMultiball: true,
        glow: 1.0,
      });
      balls.push(bonusBall);
      // Guarantee at least 2 active balls exist even if a simultaneous drain just cleared the first ball
      var activeAfterMb = 0;
      for (var mbi = 0; mbi < balls.length; mbi++) {
        if (balls[mbi] && balls[mbi].active) activeAfterMb++;
      }
      if (activeAfterMb < 2) {
        var pt2 = findMultiballSpawnPoint();
        balls.push(createBall(pt2.x, pt2.y, -vx, -100, {
          escapedShooter: true,
          inShooter: false,
          isMultiball: true,
          glow: 1.0,
        }));
      }
      multiballActive = true;
      multiballCount += 1;
      lockCount = 0;
      ballSaveArmed = false;
      ballSaveTimer = Math.max(ballSaveTimer, 5.0);
      syncTableLights();

      addShake(10);
      addFlash('#ff2bd6', 0.38);
      spawnSparks(pt.x, pt.y, 40, '#ff2bd6', 90, 420, 3.2);
      spawnSparks(pt.x, pt.y, 20, '#00f0ff', 70, 340, 2.6);
      spawnRing(pt.x, pt.y, '#ff2bd6', 14, 96, 0.45);
      spawnRing(pt.x, pt.y, '#00f0ff', 10, 72, 0.35);
      spawnPopup(C.PLAY_CX, 408, 'MULTIBALL!!', '#ff2bd6', 1.4, true);
      showBanner('MULTIBALL!! 双球狂欢', 2.8, 'multiball');

      if (AudioMod && typeof AudioMod.playMultiball === 'function') {
        AudioMod.playMultiball();
      }
      syncHud(true);
    }

    function countRemainingTargets(bank) {
      if (!table || !table.dropTargets) return 0;
      var rem = 0;
      for (var i = 0; i < table.dropTargets.length; i++) {
        var t = table.dropTargets[i];
        if (t.bank === bank && !t.down) rem++;
      }
      return rem;
    }

    function processEvents(events) {
      if (!events || !events.length) return;
      var drainedAny = false;

      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        if (!ev || !ev.type) continue;

        if (ev.type === 'bumper') {
          addCombo();
          var baseBmp = ev.bumper && ev.bumper.score ? ev.bumper.score : 250;
          var bmpPts = addScore(baseBmp * multiplier + 25 * combo);
          var bmpColor = (ev.bumper && ev.bumper.color) || '#ff2bd6';
          spawnSparks(ev.x, ev.y, 14, bmpColor, 100, 360, 2.8);
          spawnRing(
            ev.bumper ? ev.bumper.x : ev.x,
            ev.bumper ? ev.bumper.y : ev.y,
            bmpColor,
            ev.bumper ? ev.bumper.r : 22,
            (ev.bumper ? ev.bumper.r : 22) + 34,
            0.24
          );
          spawnPopup(ev.x, ev.y - 10, '+' + bmpPts, bmpColor, combo >= 5 ? 1.15 : 1.0, false);
          addShake(3.5);
          if (AudioMod && typeof AudioMod.playBumper === 'function') {
            AudioMod.playBumper(combo);
          }
        } else if (ev.type === 'slingshot') {
          addCombo();
          var baseSl = ev.slingshot && ev.slingshot.score ? ev.slingshot.score : 150;
          var slPts = addScore(baseSl * multiplier);
          var slColor = (ev.slingshot && ev.slingshot.color) || '#ff2bd6';
          spawnSparks(ev.x, ev.y, 10, slColor, 90, 290, 2.5);
          spawnPopup(ev.x, ev.y - 8, '+' + slPts, slColor, 0.96, false);
          addShake(2.2);
          if (AudioMod && typeof AudioMod.playSlingshot === 'function') {
            AudioMod.playSlingshot(combo);
          }
        } else if (ev.type === 'rollover') {
          addCombo();
          var ro = ev.rollover;
          if (ro) ro.lit = true;
          var roBase = ro && ro.score ? ro.score : 300;
          var roPts = addScore(roBase * multiplier);
          var roColor = (ro && ro.color) || '#00f0ff';
          spawnSparks(ev.x, ev.y, 10, roColor, 60, 220, 2.4);
          spawnPopup(ev.x, ev.y - 8, '+' + roPts, roColor, 1.0, false);

          if (skillShotTimer > 0) {
            skillShotTimer = 0;
            var skillBonus = addScore(1000 * multiplier);
            spawnSparks(ev.x, ev.y, 20, '#fde047', 80, 340, 3.0);
            spawnPopup(C.PLAY_CX, 98, 'SKILL SHOT! +' + skillBonus, '#fde047', 1.25, true);
            showBanner('SKILL SHOT! +' + formatNumber(skillBonus), 1.8, 'bonus');
            addFlash('#fde047', 0.2);
          }

          var litCount = 0;
          var ros = table && table.rollovers ? table.rollovers : [];
          for (var r = 0; r < ros.length; r++) {
            if (ros[r].lit) litCount++;
          }

          if (ros.length > 0 && litCount === ros.length) {
            for (var c = 0; c < ros.length; c++) {
              ros[c].lit = false;
              ros[c].flash = 1.0;
              spawnRing(ros[c].x, ros[c].y, ros[c].color || '#a855f7', 12, 42, 0.34);
              spawnSparks(ros[c].x, ros[c].y, 10, ros[c].color || '#a855f7', 70, 250, 2.5);
            }
            var laneBonus = addScore(1500 * multiplier);
            var prevMult = multiplier;
            multiplier = Math.min(3, multiplier + 1);
            syncTableLights();
            var multLabel = multiplier > prevMult ? multiplier + 'X MULTIPLIER!' : '3X MAX +' + laneBonus;
            spawnPopup(C.PLAY_CX, 178, multLabel, '#a855f7', 1.32, true);
            showBanner(
              multiplier > prevMult ? multiplier + 'X 倍率开启！+LOCK' : '3X 满额通道奖！+LOCK',
              2.0,
              'bonus'
            );
            addFlash('#a855f7', 0.24);
            addShake(5.0);
            if (AudioMod && typeof AudioMod.playMultiplierUp === 'function') {
              AudioMod.playMultiplierUp(multiplier);
            }
            addLockProgress(1);
          } else {
            if (AudioMod && typeof AudioMod.playRollover === 'function') {
              AudioMod.playRollover(litCount);
            }
          }
        } else if (ev.type === 'drop_target') {
          addCombo();
          var tgtBase = ev.target && ev.target.score ? ev.target.score : 500;
          var tgtPts = addScore(tgtBase * multiplier);
          var tgtColor = (ev.target && ev.target.color) || '#00f0ff';
          var remaining = countRemainingTargets(ev.bank);
          spawnSparks(ev.x, ev.y, 14, tgtColor, 90, 320, 2.6);
          spawnPopup(ev.x, ev.y - 10, '+' + tgtPts, tgtColor, 1.04, false);
          addShake(2.8);
          if (AudioMod && typeof AudioMod.playDropTarget === 'function') {
            AudioMod.playDropTarget(remaining);
          }
        } else if (ev.type === 'bank_clear') {
          var bankPts = addScore(2500 * multiplier);
          addFlash('#ff2bd6', 0.28);
          addShake(7.5);
          spawnSparks(ev.x, ev.y, 28, '#ff2bd6', 100, 380, 3.0);
          spawnRing(ev.x, ev.y, '#00f0ff', 14, 72, 0.36);
          spawnPopup(C.PLAY_CX, Math.min(440, ev.y), 'BANK CLEAR! +' + bankPts, '#00f0ff', 1.32, true);
          showBanner('靶组全清！+LOCK', 2.0, 'bonus');
          if (AudioMod && typeof AudioMod.playBankClear === 'function') {
            AudioMod.playBankClear();
          }
          addLockProgress(1);
        } else if (ev.type === 'wall') {
          if (ev.speed > 420) {
            spawnSparks(ev.x, ev.y, 4, '#00f0ff', 40, 170, 1.8);
          }
          if (AudioMod && typeof AudioMod.playWallTap === 'function') {
            AudioMod.playWallTap(ev.speed);
          }
        } else if (ev.type === 'flipper_hit') {
          if (ev.speed > 380) {
            spawnSparks(ev.x, ev.y, 6, '#e2e8f0', 70, 240, 2.0);
          }
        } else if (ev.type === 'ball_ball') {
          spawnSparks(ev.x, ev.y, 12, '#fde047', 90, 320, 2.4);
          spawnRing(ev.x, ev.y, '#fde047', 8, 34, 0.22);
          addShake(2.6);
          if (AudioMod && typeof AudioMod.playBallBall === 'function') {
            AudioMod.playBallBall(ev.speed);
          }
        } else if (ev.type === 'gate_open') {
          spawnSparks(ev.x, ev.y, 6, '#a855f7', 40, 160, 2.0);
        } else if (ev.type === 'drain') {
          drainedAny = true;
        }
      }

      // Check Ball Save activation when any ball clears shooter lane
      if (ballSaveArmed) {
        for (var b = 0; b < balls.length; b++) {
          if (balls[b] && balls[b].active && balls[b].escapedShooter) {
            ballSaveArmed = false;
            ballSaveTimer = BALL_SAVE_DURATION;
            showBanner('BALL SAVE 保护开启 (6s)', 1.5, 'save');
            break;
          }
        }
      }

      // Prune inactive balls cleanly while keeping array compact
      var activeBalls = [];
      for (var k = 0; k < balls.length; k++) {
        if (balls[k] && balls[k].active) {
          activeBalls.push(balls[k]);
        }
      }
      if (activeBalls.length !== balls.length) {
        balls = activeBalls;
      }
      var activeCount = balls.length;

      if (multiballActive && activeCount <= 1) {
        multiballActive = false;
        syncTableLights();
      }

      if (drainedAny && activeCount === 0) {
        handleAllBallsDrained();
      }
    }

    function handleAllBallsDrained() {
      multiballActive = false;
      skillShotTimer = 0;
      releaseAllInputs();

      if (ballSaveTimer > 0) {
        ballSaveTimer = 0;
        ballSaveArmed = false;
        spawnShooterBall();
        syncTableLights();
        addFlash('#00f0ff', 0.28);
        addShake(4.0);
        spawnPopup(C.PLAY_CX, 620, 'BALL SAVED!', '#00f0ff', 1.38, true);
        showBanner('BALL SAVED! 保护生效，不扣生命', 2.0, 'save');
        if (AudioMod && typeof AudioMod.playBallSave === 'function') {
          AudioMod.playBallSave();
        }
        syncHud(true);
        return;
      }

      ballsLeft = Math.max(0, ballsLeft - 1);
      combo = 0;
      comboTimer = 0;
      comboMultiballUsed = false;
      multiplier = 1;
      syncTableLights();

      addFlash('#ff2b55', 0.28);
      addShake(6.0);
      if (AudioMod && typeof AudioMod.playDrain === 'function') {
        AudioMod.playDrain();
      }

      if (ballsLeft > 0) {
        phase = 'ball_lost';
        ballLostTimer = BALL_LOST_DURATION;
        balls = [];
        showBanner('失球！剩余 ' + ballsLeft + ' 颗弹球', 1.1, 'warn');
        syncHud(true);
      } else {
        enterGameOver();
      }
    }

    function enterGameOver() {
      phase = 'gameover';
      gameOverElapsed = 0;
      balls = [];
      releaseAllInputs();
      transientBannerText = '';
      transientBannerTimer = 0;

      isNewRecord = score > 0 && score > roundStartBest;
      if (score > bestScore) {
        bestScore = score;
      }
      if (bestScore > 0) {
        safeWriteBestScore(bestScore);
      }

      if (AudioMod && typeof AudioMod.playGameOver === 'function') {
        AudioMod.playGameOver(isNewRecord);
      }

      if (dom.finalScore) dom.finalScore.textContent = formatNumber(score);
      if (dom.finalBest) dom.finalBest.textContent = formatNumber(bestScore);
      if (dom.statMaxCombo) dom.statMaxCombo.textContent = String(maxCombo);
      if (dom.statMultiballs) dom.statMultiballs.textContent = String(multiballCount);
      setVisible(dom.newRecordBadge, isNewRecord);

      syncOverlays();
      syncHud(true);
      syncBanner();
    }

    function performNudge(dirX) {
      if (phase !== 'playing' || nudgeCooldown > 0) return;
      if (AudioMod && typeof AudioMod.unlock === 'function') AudioMod.unlock();

      var dir = dirX;
      if (dir === undefined || dir === 0) {
        dir = nextNudgeDir;
        nextNudgeDir = -nextNudgeDir;
      }

      nudgeCooldown = NUDGE_COOLDOWN;
      tiltMeter += 1.18;

      if (PhysicsMod && typeof PhysicsMod.applyNudge === 'function') {
        PhysicsMod.applyNudge(balls, table, dir, -0.85);
      }

      addShake(5.5);
      shakeX = dir * 6;
      shakeY = -4;

      if (tiltMeter >= TILT_THRESHOLD) {
        tiltMeter = TILT_THRESHOLD;
        tiltLock = true;
        tiltLockTimer = TILT_LOCK_DURATION;
        addShake(8.5);
        addFlash('#ff2b55', 0.24);
        showBanner('TILT! 倾斜锁止', TILT_LOCK_DURATION, 'tilt');
        spawnPopup(C.PLAY_CX, 560, 'TILT!', '#ff2b55', 1.4, true);
        if (AudioMod && typeof AudioMod.playTilt === 'function') {
          AudioMod.playTilt();
        }
      } else {
        if (AudioMod && typeof AudioMod.playNudge === 'function') {
          AudioMod.playNudge();
        }
        if (tiltMeter >= 1.9) {
          showBanner('警告：台面倾斜！', 1.0, 'warn');
        }
      }
      syncHud(true);
    }

    function updatePlunger(dt) {
      if (!table || !table.plunger) return;
      var plunger = table.plunger;
      var held = isPlungerHeld();
      var waitingBall = getWaitingBall();

      if (phase === 'playing' && waitingBall && held) {
        plunger.charging = true;
        plunger.charge = Math.min(1, plunger.charge + dt / PLUNGER_CHARGE_TIME);
        plunger.currentY = plunger.restY + plunger.charge * plunger.maxPull;
        if (AudioMod && typeof AudioMod.updateCharge === 'function') {
          AudioMod.updateCharge(plunger.charge, true);
        }
      } else if (plunger.charging && !held) {
        var releaseCharge = Math.max(0.12, plunger.charge);
        var launched = 0;
        if (phase === 'playing' && waitingBall && PhysicsMod && typeof PhysicsMod.launchFromPlunger === 'function') {
          launched = PhysicsMod.launchFromPlunger(balls, table, releaseCharge);
        }
        plunger.charging = false;
        plunger.charge = 0;
        plunger.currentY = plunger.restY;
        if (AudioMod && typeof AudioMod.updateCharge === 'function') {
          AudioMod.updateCharge(0, false);
        }
        if (launched > 0) {
          skillShotTimer = SKILL_SHOT_DURATION;
          addShake(2.2 + releaseCharge * 2.5);
          spawnSparks(C.SHOOTER_X, plunger.restY - 14, 12 + Math.round(releaseCharge * 12), '#00f0ff', 70, 260, 2.3);
          if (AudioMod && typeof AudioMod.playLaunch === 'function') {
            AudioMod.playLaunch(releaseCharge);
          }
          syncBanner();
        }
      } else if (!waitingBall && plunger.charging) {
        plunger.charging = false;
        plunger.charge = 0;
        plunger.currentY = plunger.restY;
        if (AudioMod && typeof AudioMod.updateCharge === 'function') {
          AudioMod.updateCharge(0, false);
        }
      } else if (plunger.currentY !== plunger.restY && !held) {
        plunger.currentY += (plunger.restY - plunger.currentY) * Math.min(1, dt * 24);
        if (Math.abs(plunger.currentY - plunger.restY) < 0.4) {
          plunger.currentY = plunger.restY;
        }
      }
    }

    function stepSimulation(dt, inputOverride) {
      simTime += dt;

      if (phase === 'title') {
        // Gentle idle lights & ball resting on plunger
        if (table && table.plunger) {
          table.plunger.currentY = table.plunger.restY;
          table.plunger.charge = 0;
        }
        if (balls.length === 0) {
          spawnShooterBall();
        }
        updateParticlesAndPopups(dt);
        return;
      }

      if (phase === 'paused') {
        return;
      }

      if (phase === 'gameover') {
        gameOverElapsed += dt;
        updateParticlesAndPopups(dt);
        return;
      }

      if (phase === 'ball_lost') {
        ballLostTimer -= dt;
        updateParticlesAndPopups(dt);
        if (ballLostTimer <= 0) {
          phase = 'playing';
          ballSaveArmed = true;
          ballSaveTimer = 0;
          spawnShooterBall();
          syncTableLights();
          syncBanner();
          syncHud(true);
        }
        return;
      }

      // phase === 'playing'
      var leftNow = inputOverride ? Boolean(inputOverride.leftFlipper) : isLeftPressed();
      var rightNow = inputOverride ? Boolean(inputOverride.rightFlipper) : isRightPressed();

      if (!inputOverride) {
        if (leftNow && !prevLeftPressed) {
          if (!tiltLock) {
            rotateRollovers(-1);
            if (AudioMod && typeof AudioMod.playFlipper === 'function') {
              AudioMod.playFlipper(true);
            }
          }
        } else if (!leftNow && prevLeftPressed) {
          if (!tiltLock && AudioMod && typeof AudioMod.playFlipper === 'function') {
            AudioMod.playFlipper(false);
          }
        }

        if (rightNow && !prevRightPressed) {
          if (!tiltLock) {
            rotateRollovers(1);
            if (AudioMod && typeof AudioMod.playFlipper === 'function') {
              AudioMod.playFlipper(true);
            }
          }
        } else if (!rightNow && prevRightPressed) {
          if (!tiltLock && AudioMod && typeof AudioMod.playFlipper === 'function') {
            AudioMod.playFlipper(false);
          }
        }

        prevLeftPressed = leftNow;
        prevRightPressed = rightNow;
      }

      if (nudgeCooldown > 0) nudgeCooldown = Math.max(0, nudgeCooldown - dt);

      if (tiltLock) {
        tiltLockTimer -= dt;
        if (tiltLockTimer <= 0) {
          tiltLock = false;
          tiltLockTimer = 0;
          tiltMeter = Math.min(tiltMeter, 1.0);
        }
      } else if (tiltMeter > 0) {
        tiltMeter = Math.max(0, tiltMeter - TILT_DECAY_PER_SEC * dt);
      }

      if (!inputOverride) {
        updatePlunger(dt);
      }

      var waitingBefore = Boolean(getWaitingBall());
      if (skillShotTimer > 0) {
        skillShotTimer = Math.max(0, skillShotTimer - dt);
      }
      if (ballSaveTimer > 0 && !waitingBefore) {
        ballSaveTimer = Math.max(0, ballSaveTimer - dt);
      }

      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          comboTimer = 0;
          combo = 0;
          comboMultiballUsed = false;
        }
      }

      var events = [];
      if (PhysicsMod && typeof PhysicsMod.step === 'function') {
        PhysicsMod.step(
          balls,
          table,
          dt,
          {
            leftFlipper: leftNow,
            rightFlipper: rightNow,
            tiltLock: tiltLock,
          },
          events
        );
      }

      processEvents(events);
      updateParticlesAndPopups(dt);

      var waitingAfter = Boolean(getWaitingBall());
      if (waitingAfter !== waitingBefore) {
        syncBanner();
      }
    }

    function syncOverlays() {
      setVisible(dom.titleOverlay, phase === 'title');
      setVisible(dom.pauseOverlay, phase === 'paused');
      setVisible(dom.gameoverOverlay, phase === 'gameover');
      if (dom.titleBest) {
        dom.titleBest.textContent = formatNumber(bestScore);
      }
    }

    function syncBanner() {
      var el = dom.statusBanner;
      if (!el) return;
      var text = '';
      var mode = '';

      if (transientBannerTimer > 0 && transientBannerText) {
        text = transientBannerText;
        mode = transientBannerTone || 'info';
      } else if (phase === 'playing' && getWaitingBall()) {
        text = LAUNCH_BANNER_TEXT;
        mode = 'launch';
      }

      if (text) {
        if (hudCache.bannerText !== text) {
          el.textContent = text;
          hudCache.bannerText = text;
        }
        el.dataset.mode = mode;
        el.classList.toggle('pulse', mode === 'launch' || mode === 'multiball');
        el.classList.toggle('is-multiball', mode === 'multiball');
        el.classList.toggle('tone-pink', mode === 'multiball' || mode === 'bonus');
        el.classList.toggle('is-save', mode === 'save');
        el.classList.toggle('tone-gold', mode === 'save');
        el.classList.toggle('is-tilt', mode === 'tilt' || mode === 'warn');
        el.classList.toggle('tone-danger', mode === 'tilt');
        setVisible(el, true);
      } else {
        hudCache.bannerText = '';
        el.dataset.mode = '';
        el.classList.remove('pulse', 'is-multiball', 'tone-pink', 'is-save', 'tone-gold', 'is-tilt', 'tone-danger');
        setVisible(el, false);
      }
    }

    function syncPips(container, count, maxCount, activeClass) {
      if (!container) return;
      container.dataset.count = String(count);
      if (container.children.length === 0) {
        for (var i = 0; i < maxCount; i++) {
          var pip = document.createElement('span');
          pip.className = 'pip';
          container.appendChild(pip);
        }
      }
      var len = container.children.length;
      for (var j = 0; j < len; j++) {
        var child = container.children[j];
        var lit = j < count;
        child.classList.toggle('active', lit);
        child.classList.toggle('lit', lit);
        child.classList.toggle('is-active', lit);
        child.classList.toggle('filled', lit);
        child.classList.toggle('empty', !lit);
        if (activeClass) child.classList.toggle(activeClass, lit);
      }
    }

    function syncMuteButton() {
      var muted = AudioMod && typeof AudioMod.isMuted === 'function' ? AudioMod.isMuted() : false;
      if (!dom.btnMute || hudCache.muted === muted) return;
      hudCache.muted = muted;
      dom.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
      dom.btnMute.setAttribute('aria-label', muted ? '开启音效' : '静音');
      dom.btnMute.title = muted ? '开启音效 (M)' : '静音 (M)';
      dom.btnMute.classList.toggle('muted', muted);
      dom.btnMute.classList.toggle('is-muted', muted);
      if (!hasSvgIcon(dom.btnMute)) {
        dom.btnMute.textContent = muted ? '🔇 静音' : '🔊 音效';
      }
    }

    function syncPauseButton() {
      if (!dom.btnPause) return;
      var paused = phase === 'paused';
      if (hudCache.paused === paused) return;
      hudCache.paused = paused;
      dom.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
      dom.btnPause.setAttribute('aria-label', paused ? '继续游戏' : '暂停游戏');
      dom.btnPause.classList.toggle('active', paused);
      dom.btnPause.classList.toggle('is-active', paused);
      if (!hasSvgIcon(dom.btnPause)) {
        dom.btnPause.textContent = paused ? '▶ 继续' : '⏸ 暂停';
      }
    }

    function syncHud(force) {
      if (force || hudCache.score !== score) {
        hudCache.score = score;
        if (dom.hudScore) dom.hudScore.textContent = formatNumber(score);
      }
      if (force || hudCache.bestScore !== bestScore) {
        hudCache.bestScore = bestScore;
        if (dom.hudBest) dom.hudBest.textContent = formatNumber(bestScore);
        if (dom.titleBest) dom.titleBest.textContent = formatNumber(bestScore);
      }
      if (force || hudCache.multiplier !== multiplier) {
        hudCache.multiplier = multiplier;
        if (dom.hudMultiplier) {
          dom.hudMultiplier.textContent = multiplier + 'X';
          dom.hudMultiplier.dataset.mult = String(multiplier);
        }
      }
      if (force || hudCache.combo !== combo) {
        hudCache.combo = combo;
        if (dom.hudCombo) {
          dom.hudCombo.textContent = combo > 0 ? combo + 'x' : '0x';
          dom.hudCombo.classList.toggle('hot', combo >= 5);
          dom.hudCombo.classList.toggle('frenzy', combo >= 10);
        }
      }
      if (force || hudCache.ballsLeft !== ballsLeft) {
        hudCache.ballsLeft = ballsLeft;
        syncPips(dom.hudBalls, ballsLeft, MAX_LIVES, 'life-on');
      }
      var lockDisplay = multiballActive ? 3 : lockCount;
      if (force || hudCache.lockDisplay !== lockDisplay || hudCache.multiballActive !== multiballActive) {
        hudCache.lockDisplay = lockDisplay;
        hudCache.multiballActive = multiballActive;
        syncPips(dom.hudLockPips, lockDisplay, 3, 'lock-on');
        if (dom.hudMultiballState) {
          dom.hudMultiballState.textContent = multiballActive
            ? 'ACTIVE!'
            : lockCount === 2
              ? 'READY'
              : 'LOCK ' + lockCount + '/3';
          dom.hudMultiballState.classList.toggle('active', multiballActive);
          dom.hudMultiballState.classList.toggle('ready', !multiballActive && lockCount === 2);
        }
      }

      var warnLevel = tiltMeter >= 1.9 ? 2 : 1;
      var tiltStateKey = tiltLock ? 'lock' : tiltMeter >= 0.85 ? 'warn_' + warnLevel : 'ok';
      if (force || hudCache.tiltState !== tiltStateKey) {
        hudCache.tiltState = tiltStateKey;
        if (dom.hudTilt) {
          if (tiltLock) {
            dom.hudTilt.textContent = 'TILT!';
            dom.hudTilt.dataset.level = '3';
          } else if (tiltMeter >= 0.85) {
            dom.hudTilt.textContent = 'WARN ' + warnLevel;
            dom.hudTilt.dataset.level = String(warnLevel);
          } else {
            dom.hudTilt.textContent = 'OK';
            dom.hudTilt.dataset.level = '0';
          }
          dom.hudTilt.classList.toggle('warn', tiltMeter >= 0.85 && !tiltLock);
          dom.hudTilt.classList.toggle('tilt', tiltLock);
        }
      }

      syncMuteButton();
      syncPauseButton();
    }

    function renderFrame() {
      if (!renderer || typeof renderer.render !== 'function') return;
      renderer.render({
        table: table,
        balls: balls,
        particles: particles,
        popups: popups,
        shakeX: shakeX,
        shakeY: shakeY,
        score: score,
        multiplier: multiplier,
        combo: combo,
        lockCount: lockCount,
        multiballActive: multiballActive,
        ballSaveTimer: ballSaveTimer,
        tiltWarning: tiltMeter > 0.08 ? clamp(tiltMeter / TILT_THRESHOLD, 0, 1) : 0,
        tiltLock: tiltLock,
        phase: phase,
        flashAlpha: flashAlpha,
        flashColor: flashColor,
        time: simTime,
        waitingLaunch: phase === 'playing' && Boolean(getWaitingBall()),
        ballsLeft: ballsLeft,
      });
    }

    function frameLoop(ts) {
      if (destroyed) return;
      rafId = requestAnimationFrame(frameLoop);

      if (!lastFrameTs) {
        lastFrameTs = ts;
      }
      var dt = (ts - lastFrameTs) / 1000;
      lastFrameTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;

      accumulator += dt;
      var ticks = 0;
      while (accumulator >= FIXED_DT && ticks < MAX_STEPS_PER_FRAME) {
        stepSimulation(FIXED_DT);
        accumulator -= FIXED_DT;
        ticks++;
      }
      if (ticks === MAX_STEPS_PER_FRAME && accumulator > FIXED_DT) {
        accumulator = 0;
      }

      syncHud(false);
      renderFrame();
    }

    function resizeCanvas() {
      if (!renderer || typeof renderer.resize !== 'function') return;
      var host = dom.stage || dom.canvas;
      if (!host) return;
      var rect = host.getBoundingClientRect();
      var w = rect.width || (dom.canvas ? dom.canvas.clientWidth : 0);
      var h = rect.height || (dom.canvas ? dom.canvas.clientHeight : 0);
      if (w > 10 && h > 10) {
        renderer.resize(w, h);
      }
    }

    function startGame() {
      if (AudioMod && typeof AudioMod.unlock === 'function') {
        AudioMod.unlock();
      }
      releaseAllInputs();
      clearTableInternals();

      phase = 'playing';
      score = 0;
      roundStartBest = bestScore;
      isNewRecord = false;
      ballsLeft = MAX_LIVES;
      multiplier = 1;
      combo = 0;
      comboTimer = 0;
      maxCombo = 0;
      comboMultiballUsed = false;
      lockCount = 0;
      multiballActive = false;
      multiballCount = 0;
      ballSaveTimer = 0;
      ballSaveArmed = true;
      skillShotTimer = 0;
      ballLostTimer = 0;
      gameOverElapsed = 0;
      tiltMeter = 0;
      tiltLock = false;
      tiltLockTimer = 0;
      nudgeCooldown = 0;
      particles = [];
      popups = [];
      shakeMag = 0;
      shakeX = 0;
      shakeY = 0;
      flashAlpha = 0;
      transientBannerText = '';
      transientBannerTimer = 0;
      accumulator = 0;
      lastFrameTs = 0;

      spawnShooterBall();
      syncTableLights();
      syncOverlays();
      syncBanner();
      syncHud(true);

      if (AudioMod && typeof AudioMod.playStart === 'function') {
        AudioMod.playStart();
      }
    }

    function togglePause() {
      if (phase === 'playing') {
        phase = 'paused';
        releaseAllInputs();
        syncOverlays();
        syncBanner();
        syncHud(true);
      } else if (phase === 'paused') {
        phase = 'playing';
        lastFrameTs = 0;
        accumulator = 0;
        syncOverlays();
        syncBanner();
        syncHud(true);
      }
    }

    function handleKeyDown(e) {
      var code = e.code || '';
      if (PREVENT_DEFAULT_CODES[code] && (phase === 'playing' || phase === 'title' || phase === 'ball_lost' || phase === 'paused' || phase === 'gameover')) {
        e.preventDefault();
      }

      if (code === 'KeyM' && !e.repeat) {
        if (AudioMod && typeof AudioMod.toggleMute === 'function') {
          AudioMod.unlock();
          AudioMod.toggleMute();
          syncMuteButton();
        }
        return;
      }

      if (code === 'KeyP' && !e.repeat) {
        if (phase === 'playing' || phase === 'paused') {
          togglePause();
        }
        return;
      }

      if (phase === 'title') {
        if ((code === 'Space' || code === 'Enter') && !e.repeat) {
          startGame();
        }
        return;
      }

      if (phase === 'gameover') {
        if ((code === 'KeyR' || code === 'Enter' || code === 'Space') && !e.repeat && gameOverElapsed >= GAMEOVER_RESTART_GUARD) {
          startGame();
        }
        return;
      }

      if (phase !== 'playing') {
        return;
      }

      if (AudioMod && typeof AudioMod.unlock === 'function') {
        AudioMod.unlock();
      }

      if (LEFT_FLIPPER_CODES[code]) {
        leftKeys.add(code);
      } else if (RIGHT_FLIPPER_CODES[code]) {
        rightKeys.add(code);
      } else if (PLUNGER_CODES[code]) {
        plungerKeys.add(code);
      } else if (code === 'KeyZ' && !e.repeat) {
        performNudge(-1);
      } else if (code === 'KeyX' && !e.repeat) {
        performNudge(1);
      }
    }

    function handleKeyUp(e) {
      var code = e.code || '';
      leftKeys.delete(code);
      rightKeys.delete(code);
      plungerKeys.delete(code);
    }

    function handleBlurOrHide() {
      releaseAllInputs();
    }

    function bindHoldButton(btn, targetSet, token, onDownUnlock) {
      if (!btn) return;
      var down = function (e) {
        if (e.cancelable) e.preventDefault();
        if (onDownUnlock && AudioMod && typeof AudioMod.unlock === 'function') {
          AudioMod.unlock();
        }
        targetSet.add(token);
        btn.classList.add('pressed', 'is-pressed');
        try {
          if (typeof btn.setPointerCapture === 'function' && e.pointerId != null) {
            btn.setPointerCapture(e.pointerId);
          }
        } catch (err) {
          // Ignore unsupported capture.
        }
      };
      var up = function (e) {
        targetSet.delete(token);
        btn.classList.remove('pressed', 'is-pressed');
        try {
          if (typeof btn.releasePointerCapture === 'function' && e.pointerId != null && btn.hasPointerCapture && btn.hasPointerCapture(e.pointerId)) {
            btn.releasePointerCapture(e.pointerId);
          }
        } catch (err) {
          // Ignore release errors.
        }
      };
      bind(btn, 'pointerdown', down, { passive: false });
      bind(btn, 'pointerup', up);
      bind(btn, 'pointercancel', up);
      bind(btn, 'pointerleave', up);
      bind(btn, 'lostpointercapture', up);
    }

    function bindCanvasTouch() {
      var canvas = dom.canvas;
      if (!canvas) return;
      var onDown = function (e) {
        if (phase !== 'playing') return;
        if (e.cancelable) e.preventDefault();
        if (AudioMod && typeof AudioMod.unlock === 'function') {
          AudioMod.unlock();
        }
        var rect = canvas.getBoundingClientRect();
        var side = e.clientX < rect.left + rect.width * 0.5 ? 'left' : 'right';
        canvasTouchSides.set(e.pointerId != null ? e.pointerId : 'mouse', side);
        try {
          if (typeof canvas.setPointerCapture === 'function' && e.pointerId != null) {
            canvas.setPointerCapture(e.pointerId);
          }
        } catch (err) {
          // Ignore capture errors.
        }
      };
      var onUp = function (e) {
        var key = e.pointerId != null ? e.pointerId : 'mouse';
        canvasTouchSides.delete(key);
        try {
          if (typeof canvas.releasePointerCapture === 'function' && e.pointerId != null && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId);
          }
        } catch (err) {
          // Ignore release errors.
        }
      };
      bind(canvas, 'pointerdown', onDown, { passive: false });
      bind(canvas, 'pointerup', onUp);
      bind(canvas, 'pointercancel', onUp);
      bind(canvas, 'lostpointercapture', onUp);
    }

    function bindUi() {
      bind(window, 'keydown', handleKeyDown, { passive: false });
      bind(window, 'keyup', handleKeyUp);
      bind(window, 'blur', handleBlurOrHide);
      bind(window, 'resize', resizeCanvas);
      if (typeof document !== 'undefined') {
        bind(document, 'visibilitychange', function () {
          if (document.hidden) handleBlurOrHide();
        });
      }

      bind(dom.btnStart, 'click', function () { startGame(); });
      bind(dom.btnRestart, 'click', function () { startGame(); });
      bind(dom.btnPauseRestart, 'click', function () { startGame(); });
      bind(dom.btnReset, 'click', function () { startGame(); });
      bind(dom.btnResume, 'click', function () { if (phase === 'paused') togglePause(); });
      bind(dom.btnPause, 'click', function () { togglePause(); });
      bind(dom.btnMute, 'click', function () {
        if (AudioMod && typeof AudioMod.toggleMute === 'function') {
          AudioMod.unlock();
          AudioMod.toggleMute();
          syncMuteButton();
        }
      });
      bind(dom.btnNudge, 'click', function () { performNudge(0); });
      bind(dom.btnTouchNudge, 'pointerdown', function (e) {
        if (e.cancelable) e.preventDefault();
        performNudge(0);
      }, { passive: false });

      bindHoldButton(dom.btnTouchLeft, leftTouchBtns, 'touch_left', true);
      bindHoldButton(dom.btnTouchRight, rightTouchBtns, 'touch_right', true);
      bindHoldButton(dom.btnTouchLaunch, plungerTouchBtns, 'touch_launch', true);
      bindCanvasTouch();

      if (typeof ResizeObserver !== 'undefined' && (dom.stage || dom.canvas)) {
        resizeObserver = new ResizeObserver(resizeCanvas);
        resizeObserver.observe(dom.stage || dom.canvas);
      }
    }

    function getSnapshot() {
      var litRollovers = [];
      if (table && table.rollovers) {
        for (var i = 0; i < table.rollovers.length; i++) {
          litRollovers.push(Boolean(table.rollovers[i].lit));
        }
      }
      var droppedTargets = [];
      if (table && table.dropTargets) {
        for (var j = 0; j < table.dropTargets.length; j++) {
          droppedTargets.push(Boolean(table.dropTargets[j].down));
        }
      }
      var ballSnaps = [];
      var activeCount = 0;
      for (var k = 0; k < balls.length; k++) {
        var b = balls[k];
        if (!b) continue;
        if (b.active) activeCount++;
        ballSnaps.push({
          id: b.id,
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          active: Boolean(b.active),
          escapedShooter: Boolean(b.escapedShooter),
          isMultiball: Boolean(b.isMultiball),
        });
      }
      return {
        phase: phase,
        score: score,
        bestScore: bestScore,
        ballsLeft: ballsLeft,
        multiplier: multiplier,
        combo: combo,
        maxCombo: maxCombo,
        lockCount: lockCount,
        multiballActive: multiballActive,
        multiballCount: multiballCount,
        ballSaveTimer: ballSaveTimer,
        tiltWarning: tiltMeter > 0.08 ? clamp(tiltMeter / TILT_THRESHOLD, 0, 1) : 0,
        tiltLock: tiltLock,
        waitingLaunch: phase === 'playing' && Boolean(getWaitingBall()),
        plungerCharge: table && table.plunger ? table.plunger.charge : 0,
        activeBallCount: activeCount,
        balls: ballSnaps,
        gateOpen: Boolean(table && table.oneWayGate && table.oneWayGate.open > 0.05),
        litRollovers: litRollovers,
        droppedTargets: droppedTargets,
        audioMuted: AudioMod && typeof AudioMod.isMuted === 'function' ? AudioMod.isMuted() : false,
      };
    }

    function exposeInspectionHook() {
      root.__CYBER_PINBALL__ = {
        getState: getSnapshot,
        debug: {
          addLock: function (n) {
            if (phase !== 'playing') return getSnapshot();
            addLockProgress(n != null ? n : 1);
            syncHud(true);
            return getSnapshot();
          },
          triggerMultiball: function () {
            if (phase !== 'playing') return getSnapshot();
            triggerMultiball();
            syncHud(true);
            return getSnapshot();
          },
          spawnAt: function (x, y, vx, vy, opts) {
            var b = createBall(x, y, vx || 0, vy || 0, opts || { escapedShooter: true, inShooter: false });
            balls.push(b);
            syncHud(true);
            return b.id;
          },
          setBalls: function (list) {
            balls = (list || []).map(function (item) {
              return createBall(item.x, item.y, item.vx || 0, item.vy || 0, item);
            });
            syncHud(true);
            return getSnapshot();
          },
          setBallSave: function (sec) {
            ballSaveArmed = false;
            ballSaveTimer = Math.max(0, sec || 0);
            syncHud(true);
            return getSnapshot();
          },
          setCombo: function (val) {
            combo = Math.max(0, val | 0);
            comboTimer = combo > 0 ? COMBO_DURATION : 0;
            if (combo > maxCombo) maxCombo = combo;
            syncHud(true);
            return getSnapshot();
          },
          launch: function (charge) {
            var c = clamp(charge != null ? charge : 0.85, 0.12, 1);
            if (PhysicsMod && typeof PhysicsMod.launchFromPlunger === 'function') {
              var n = PhysicsMod.launchFromPlunger(balls, table, c);
              if (n > 0) skillShotTimer = SKILL_SHOT_DURATION;
              syncBanner();
              return n;
            }
            return 0;
          },
          forceDrain: function () {
            if (phase !== 'playing') return getSnapshot();
            if (balls.length === 0) spawnShooterBall();
            for (var i = 0; i < balls.length; i++) {
              balls[i].x = C.PLAY_CX;
              balls[i].y = C.DRAIN_Y + 40;
              balls[i].vx = 0;
              balls[i].vy = 300;
              balls[i].escapedShooter = true;
              balls[i].active = true;
            }
            stepSimulation(FIXED_DT, { leftFlipper: false, rightFlipper: false });
            syncHud(true);
            renderFrame();
            return getSnapshot();
          },
          clearActiveBalls: function () {
            for (var i = 0; i < balls.length; i++) {
              balls[i].active = false;
            }
            return getSnapshot();
          },
          resetTable: function () {
            clearTableInternals();
            syncTableLights();
            return getSnapshot();
          },
          stepFrames: function (n, inputOverride) {
            var count = Math.min(600, Math.max(1, n | 0));
            for (var i = 0; i < count; i++) {
              stepSimulation(FIXED_DT, inputOverride);
            }
            syncHud(true);
            renderFrame();
            return getSnapshot();
          },
        },
      };
    }

    function init() {
      if (initialized) return api;
      initialized = true;
      destroyed = false;

      queryDom();
      table = TableMod && typeof TableMod.createTable === 'function' ? TableMod.createTable() : null;
      if (dom.canvas && RendererMod && typeof RendererMod.createRenderer === 'function' && table) {
        renderer = RendererMod.createRenderer(dom.canvas, table);
      }

      bestScore = safeReadBestScore();
      phase = 'title';
      spawnShooterBall();
      syncTableLights();
      syncOverlays();
      syncBanner();
      syncHud(true);
      bindUi();
      resizeCanvas();
      exposeInspectionHook();
      renderFrame();

      lastFrameTs = 0;
      rafId = requestAnimationFrame(frameLoop);
      return api;
    }

    function destroy() {
      destroyed = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      releaseAllInputs();
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      for (var i = 0; i < boundListeners.length; i++) {
        var rec = boundListeners[i];
        rec.target.removeEventListener(rec.type, rec.handler, rec.opts);
      }
      boundListeners = [];
      initialized = false;
    }

    var api = {
      init: init,
      start: startGame,
      restart: startGame,
      togglePause: togglePause,
      getState: getSnapshot,
      destroy: destroy,
    };

    return api;
  }

  var CyberGame = createGame();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CyberGame;
  }
  if (root) {
    root.CyberGame = CyberGame;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        CyberGame.init();
      });
    } else {
      CyberGame.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
