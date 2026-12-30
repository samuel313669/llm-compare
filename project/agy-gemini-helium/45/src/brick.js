/* Apple iPod Classic — Brick Mini-Game (Standalone Canvas Module)
 * Exposes window.IPodBrick with zero external dependencies or ES module syntax.
 * Logical resolution: 320x218 CSS pixels (matches LCD content area below 22px status bar).
 */
(function (global) {
  'use strict';

  var LOGICAL_W = 320;
  var LOGICAL_H = 218;
  var HUD_H = 22;
  var WALL_PAD = 6;
  var PLAY_TOP = HUD_H + 3; // 25

  var BRICK_COLS = 10;
  var BRICK_W = 28;
  var BRICK_H = 11;
  var BRICK_GAP_X = 2;
  var BRICK_GAP_Y = 3;
  var BRICK_OFFSET_X = 11; // 11 + (10*28 + 9*2) = 309 (5px margin inside both walls)
  var BRICK_OFFSET_Y = HUD_H + 14; // 36

  var PADDLE_H = 10;
  var PADDLE_Y = 198;
  var PADDLE_WIDTHS = [60, 58, 56, 54, 52];
  var WHEEL_STEP_PX = 15;
  var PADDLE_KEY_SPEED = 238; // px/s for continuous ArrowLeft / ArrowRight

  var BALL_R = 4.5;
  var TRAIL_MAX = 8;
  var LEVEL_SPEEDS = [160, 172, 185, 198, 212];
  var MAX_BALL_SPEED = 248;
  var MIN_VY_RATIO = 0.35;
  var MAX_PADDLE_ANGLE = (58 * Math.PI) / 180;
  var MAX_DT = 0.05;

  var STARTING_LIVES = 3;
  var HIGH_SCORE_KEY = 'ipod_brick_highscore';
  var ARMOR_CRACK_POINTS = 25;

  var BRICK_PALETTE = {
    R: {
      top: '#ff6b6f',
      bottom: '#d92f3e',
      spec: 'rgba(255, 224, 226, 0.45)',
      bevelLight: 'rgba(255, 194, 196, 0.65)',
      bevelDark: '#7d1924',
      spark: '#ff7a7e',
      points: 60,
      hp: 1
    },
    O: {
      top: '#ffad4d',
      bottom: '#df6c18',
      spec: 'rgba(255, 236, 208, 0.44)',
      bevelLight: 'rgba(255, 218, 168, 0.65)',
      bevelDark: '#873d08',
      spark: '#ffb35c',
      points: 50,
      hp: 1
    },
    Y: {
      top: '#ffe052',
      bottom: '#d6970d',
      spec: 'rgba(255, 250, 214, 0.48)',
      bevelLight: 'rgba(255, 244, 178, 0.72)',
      bevelDark: '#845904',
      spark: '#ffe161',
      points: 40,
      hp: 1
    },
    G: {
      top: '#44dea5',
      bottom: '#0b9366',
      spec: 'rgba(216, 255, 239, 0.42)',
      bevelLight: 'rgba(170, 248, 218, 0.62)',
      bevelDark: '#055a3e',
      spark: '#52e8b0',
      points: 30,
      hp: 1
    },
    B: {
      top: '#4fc7ff',
      bottom: '#0480c4',
      spec: 'rgba(218, 245, 255, 0.44)',
      bevelLight: 'rgba(176, 234, 255, 0.66)',
      bevelDark: '#064f7a',
      spark: '#63ceff',
      points: 20,
      hp: 1
    },
    V: {
      top: '#b59bff',
      bottom: '#6a2bd9',
      spec: 'rgba(237, 228, 255, 0.42)',
      bevelLight: 'rgba(216, 200, 255, 0.62)',
      bevelDark: '#431a8a',
      spark: '#c1abff',
      points: 10,
      hp: 1
    },
    S: {
      top: '#ecf1f7',
      bottom: '#8a97a8',
      spec: 'rgba(255, 255, 255, 0.56)',
      bevelLight: 'rgba(255, 255, 255, 0.85)',
      bevelDark: '#44505f',
      spark: '#dbeafe',
      points: 75,
      hp: 2,
      damagedTop: '#b6c2d1',
      damagedBottom: '#5e6b7c'
    }
  };

  /* Five handcrafted 10-column mirror-symmetric levels */
  var LEVELS = [
    // Level 1: Classic Rainbow Stripes
    [
      'RRRRRRRRRR',
      'OOOOOOOOOO',
      'YYYYYYYYYY',
      'GGGGGGGGGG',
      'BBBBBBBBBB'
    ],
    // Level 2: Pyramid
    [
      '....SS....',
      '...RRRR...',
      '..OOOOOO..',
      '.YYYYYYYY.',
      '.GGGGGGGG.',
      'BBBBBBBBBB'
    ],
    // Level 3: Checkerboard Fortress
    [
      'S.R.RR.R.S',
      '.O.O..O.O.',
      'Y.YS..SY.Y',
      '.G.G..G.G.',
      'B.B.BB.B.B',
      '.V.S..S.V.'
    ],
    // Level 4: Twin Towers
    [
      'SRRS..SRRS',
      'ROOR..ROOR',
      'OYYO..OYYO',
      'YGGY..YGGY',
      'GBBG..GBBG',
      'SVVS..SVVS'
    ],
    // Level 5: Championship Armored Wall
    [
      'SSSSSSSSSS',
      'SROYYYYORS',
      'SOGBBBBGOS',
      'SVVGGGGVVS',
      'SSRRRRRRSS',
      '.SS.SS.SS.'
    ]
  ];

  // Runtime state
  var canvas = null;
  var ctx = null;
  var dpr = 1;
  var callbacks = {};
  var mounted = false;
  var rafId = null;
  var lastTime = 0;
  var elapsed = 0;
  var scanlinePattern = null;

  var mode = 'ready'; // 'ready' | 'playing' | 'paused' | 'levelClear' | 'gameOver' | 'win'
  var score = 0;
  var highScore = 0;
  var level = 1;
  var lives = STARTING_LIVES;
  var bricks = [];
  var totalBricks = 0;
  var bricksRemaining = 0;

  var paddleW = PADDLE_WIDTHS[0];
  var paddleX = (LOGICAL_W - paddleW) / 2;
  var moveDir = 0;

  var ballX = LOGICAL_W / 2;
  var ballY = PADDLE_Y - BALL_R - 1;
  var ballVx = 0;
  var ballVy = 0;
  var trail = [];
  var particles = [];
  var popups = [];
  var loseFlash = 0;
  var paddleGlow = 0;
  var wallSfxCooldown = 0;

  var FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Segoe UI", Arial, sans-serif';

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function loadHighScore() {
    try {
      if (!global.localStorage) return 0;
      var raw = global.localStorage.getItem(HIGH_SCORE_KEY);
      if (raw === null) return 0;
      var parsed = parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveHighScore(val) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(val)));
    } catch (_) {
      // Ignore storage quota or sandbox errors
    }
  }

  function emitSfx(type) {
    if (typeof callbacks.onSfx === 'function') {
      try {
        callbacks.onSfx(type);
      } catch (_) {
        // Keep game loop isolated from host callback errors
      }
    }
  }

  function emitScore() {
    if (typeof callbacks.onScoreChange === 'function') {
      try {
        callbacks.onScoreChange(score);
      } catch (_) {
        // Ignore callback error
      }
    }
  }

  function getState() {
    return {
      mode: mode,
      score: score,
      highScore: highScore,
      level: level,
      lives: lives,
      bricksRemaining: bricksRemaining,
      paddleX: Math.round(paddleX * 100) / 100,
      paddleW: paddleW,
      ballX: Math.round(ballX * 100) / 100,
      ballY: Math.round(ballY * 100) / 100,
      ballVx: Math.round(ballVx * 100) / 100,
      ballVy: Math.round(ballVy * 100) / 100,
      mounted: mounted
    };
  }

  function emitState() {
    if (typeof callbacks.onStateChange === 'function') {
      try {
        callbacks.onStateChange(getState());
      } catch (_) {
        // Ignore callback error
      }
    }
  }

  function addScore(points) {
    score += points;
    if (score > highScore) {
      highScore = score;
      saveHighScore(highScore);
    }
    emitScore();
  }

  function getCurrentTargetSpeed() {
    var base = LEVEL_SPEEDS[clamp(level - 1, 0, LEVEL_SPEEDS.length - 1)];
    var clearedRatio = totalBricks > 0 ? (totalBricks - bricksRemaining) / totalBricks : 0;
    return Math.min(MAX_BALL_SPEED, base * (1 + clearedRatio * 0.14));
  }

  function enforceMinVerticalSpeed(speed) {
    var minVy = speed * MIN_VY_RATIO;
    if (Math.abs(ballVy) < minVy) {
      var signY = ballVy >= 0 ? 1 : -1;
      var signX = ballVx >= 0 ? 1 : -1;
      ballVy = signY * minVy;
      var vxMag = Math.sqrt(Math.max(0, speed * speed - ballVy * ballVy));
      ballVx = signX * vxMag;
    }
  }

  function resetBallOnPaddle() {
    ballX = paddleX + paddleW / 2;
    ballY = PADDLE_Y - BALL_R - 1;
    ballVx = 0;
    ballVy = 0;
    trail = [];
  }

  function clampPaddle() {
    var minX = WALL_PAD;
    var maxX = LOGICAL_W - WALL_PAD - paddleW;
    paddleX = clamp(paddleX, minX, maxX);
  }

  function setupLevel(lvlNum) {
    level = clamp(lvlNum, 1, LEVELS.length);
    var layout = LEVELS[level - 1];
    bricks = [];
    totalBricks = 0;
    bricksRemaining = 0;

    for (var r = 0; r < layout.length; r++) {
      var row = layout[r];
      for (var c = 0; c < BRICK_COLS && c < row.length; c++) {
        var code = row.charAt(c);
        var spec = BRICK_PALETTE[code];
        if (!spec) continue;
        bricks.push({
          x: BRICK_OFFSET_X + c * (BRICK_W + BRICK_GAP_X),
          y: BRICK_OFFSET_Y + r * (BRICK_H + BRICK_GAP_Y),
          w: BRICK_W,
          h: BRICK_H,
          code: code,
          hp: spec.hp,
          maxHp: spec.hp,
          points: spec.points,
          alive: true,
          hitFlash: 0
        });
        totalBricks++;
        bricksRemaining++;
      }
    }

    paddleW = PADDLE_WIDTHS[clamp(level - 1, 0, PADDLE_WIDTHS.length - 1)];
    paddleX = (LOGICAL_W - paddleW) / 2;
    clampPaddle();
    resetBallOnPaddle();
    particles = [];
    popups = [];
    loseFlash = 0;
    paddleGlow = 0;
    wallSfxCooldown = 0;
  }

  function resetFullGame() {
    score = 0;
    lives = STARTING_LIVES;
    moveDir = 0;
    mode = 'ready';
    setupLevel(1);
    emitScore();
    emitState();
    if (mounted) {
      render();
    }
  }

  function launchBall() {
    var speed = getCurrentTargetSpeed();
    var side = Math.random() < 0.5 ? -1 : 1;
    var angle = side * (0.20 + Math.random() * 0.28); // ~11° to ~27° off vertical
    ballVx = Math.sin(angle) * speed;
    ballVy = -Math.cos(angle) * speed;
    enforceMinVerticalSpeed(speed);
    trail = [];
    mode = 'playing';
    lastTime = 0;
    emitSfx('launch');
    emitState();
  }

  function spawnBrickParticles(brick, color, count, speedScale) {
    var cx = brick.x + brick.w / 2;
    var cy = brick.y + brick.h / 2;
    var scale = speedScale || 1;
    for (var i = 0; i < count; i++) {
      if (particles.length >= 96) particles.shift();
      var isChip = i % 3 === 0;
      var angle = Math.random() * Math.PI * 2;
      var spd = (28 + Math.random() * 78) * scale;
      particles.push({
        x: cx + (Math.random() - 0.5) * brick.w * 0.72,
        y: cy + (Math.random() - 0.5) * brick.h * 0.65,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 24,
        size: isChip ? 1.8 : 2.3 + Math.random() * 1.4,
        color: isChip ? '#ffffff' : color,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.22
      });
    }
  }

  function spawnPaddleSparks(x, y) {
    for (var i = 0; i < 4; i++) {
      if (particles.length >= 96) particles.shift();
      var angle = -Math.PI * (0.18 + Math.random() * 0.64);
      var spd = 28 + Math.random() * 44;
      particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 1.6,
        color: i % 2 === 0 ? '#bae6fd' : '#ffffff',
        life: 0,
        maxLife: 0.16 + Math.random() * 0.12
      });
    }
  }

  function spawnPopup(x, y, text, color) {
    if (popups.length >= 16) popups.shift();
    popups.push({
      x: clamp(x, WALL_PAD + 14, LOGICAL_W - WALL_PAD - 14),
      y: y,
      text: text,
      color: color,
      life: 0,
      maxLife: 0.48
    });
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 175 * dt;
      p.vx *= 1 - Math.min(0.9, dt * 1.8);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (var j = popups.length - 1; j >= 0; j--) {
      var pop = popups[j];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        popups.splice(j, 1);
        continue;
      }
      pop.y -= 24 * dt;
    }

    for (var b = 0; b < bricks.length; b++) {
      if (bricks[b].hitFlash > 0) {
        bricks[b].hitFlash = Math.max(0, bricks[b].hitFlash - dt * 5.5);
      }
    }

    if (loseFlash > 0) loseFlash = Math.max(0, loseFlash - dt * 1.8);
    if (paddleGlow > 0) paddleGlow = Math.max(0, paddleGlow - dt * 4.5);
    if (wallSfxCooldown > 0) wallSfxCooldown = Math.max(0, wallSfxCooldown - dt);
  }

  function playWallSfx() {
    if (wallSfxCooldown <= 0) {
      emitSfx('wall');
      wallSfxCooldown = 0.045;
    }
  }

  function stepPhysics(dt) {
    // Update continuous paddle movement when active in 'ready' or 'playing'
    if (moveDir !== 0 && (mode === 'ready' || mode === 'playing')) {
      paddleX += moveDir * PADDLE_KEY_SPEED * dt;
      clampPaddle();
      if (mode === 'ready') {
        ballX = paddleX + paddleW / 2;
      }
    }

    if (mode !== 'playing') {
      if (mode !== 'paused') {
        updateParticles(dt);
      }
      return;
    }

    updateParticles(dt);

    // Record trail point once per frame for clean, consistent tail
    trail.push({ x: ballX, y: ballY });
    if (trail.length > TRAIL_MAX) {
      trail.shift();
    }

    var speed = Math.hypot(ballVx, ballVy);
    if (speed < 1) {
      speed = getCurrentTargetSpeed();
      ballVx = 0;
      ballVy = -speed;
      enforceMinVerticalSpeed(speed);
    }

    var travel = speed * dt;
    var subSteps = Math.max(2, Math.min(8, Math.ceil(travel / (BALL_R * 0.45))));
    var subDt = dt / subSteps;

    for (var s = 0; s < subSteps; s++) {
      var prevX = ballX;
      var prevY = ballY;

      ballX += ballVx * subDt;
      ballY += ballVy * subDt;

      // 1. Wall collisions
      if (ballX - BALL_R < WALL_PAD) {
        ballX = WALL_PAD + BALL_R;
        ballVx = Math.abs(ballVx);
        enforceMinVerticalSpeed(getCurrentTargetSpeed());
        playWallSfx();
      } else if (ballX + BALL_R > LOGICAL_W - WALL_PAD) {
        ballX = LOGICAL_W - WALL_PAD - BALL_R;
        ballVx = -Math.abs(ballVx);
        enforceMinVerticalSpeed(getCurrentTargetSpeed());
        playWallSfx();
      }

      if (ballY - BALL_R < PLAY_TOP) {
        ballY = PLAY_TOP + BALL_R;
        ballVy = Math.abs(ballVy);
        enforceMinVerticalSpeed(getCurrentTargetSpeed());
        playWallSfx();
      }

      // 2. Paddle collision (only when traveling downward)
      if (ballVy > 0) {
        var px = clamp(ballX, paddleX, paddleX + paddleW);
        var py = clamp(ballY, PADDLE_Y, PADDLE_Y + PADDLE_H);
        var pdx = ballX - px;
        var pdy = ballY - py;
        if (pdx * pdx + pdy * pdy <= BALL_R * BALL_R && prevY <= PADDLE_Y + PADDLE_H * 0.65) {
          var targetSpeed = getCurrentTargetSpeed();
          var rel = clamp((ballX - (paddleX + paddleW / 2)) / (paddleW / 2), -1, 1);
          var angle = rel * MAX_PADDLE_ANGLE;

          ballY = PADDLE_Y - BALL_R - 0.1;
          ballVx = Math.sin(angle) * targetSpeed;
          ballVy = -Math.cos(angle) * targetSpeed;
          enforceMinVerticalSpeed(targetSpeed);

          paddleGlow = 1;
          spawnPaddleSparks(clamp(ballX, paddleX + 4, paddleX + paddleW - 4), PADDLE_Y);
          emitSfx('paddle');
        }
      }

      // 3. Brick collision (pick single nearest overlapping brick to avoid seam double-flips)
      var hitIndex = -1;
      var bestDistSq = Infinity;
      var hitDx = 0;
      var hitDy = 0;

      for (var i = 0; i < bricks.length; i++) {
        var b = bricks[i];
        if (!b.alive) continue;
        var cx = clamp(ballX, b.x, b.x + b.w);
        var cy = clamp(ballY, b.y, b.y + b.h);
        var dx = ballX - cx;
        var dy = ballY - cy;
        var distSq = dx * dx + dy * dy;
        if (distSq <= BALL_R * BALL_R && distSq < bestDistSq) {
          bestDistSq = distSq;
          hitIndex = i;
          hitDx = dx;
          hitDy = dy;
        }
      }

      if (hitIndex !== -1) {
        var brick = bricks[hitIndex];
        var cameFromSide = prevX + BALL_R <= brick.x + 0.5 || prevX - BALL_R >= brick.x + brick.w - 0.5;
        var cameFromVert = prevY + BALL_R <= brick.y + 0.5 || prevY - BALL_R >= brick.y + brick.h - 0.5;

        if (cameFromSide && !cameFromVert) {
          ballVx = prevX < brick.x + brick.w / 2 ? -Math.abs(ballVx) : Math.abs(ballVx);
          ballX = ballVx < 0 ? brick.x - BALL_R - 0.1 : brick.x + brick.w + BALL_R + 0.1;
        } else if (cameFromVert && !cameFromSide) {
          ballVy = prevY < brick.y + brick.h / 2 ? -Math.abs(ballVy) : Math.abs(ballVy);
          ballY = ballVy < 0 ? brick.y - BALL_R - 0.1 : brick.y + brick.h + BALL_R + 0.1;
        } else {
          // Corner graze: resolve along the smaller overlap / stronger outward axis
          if (Math.abs(hitDx) > Math.abs(hitDy)) {
            ballVx = hitDx >= 0 ? Math.abs(ballVx) : -Math.abs(ballVx);
            ballX = ballVx < 0 ? brick.x - BALL_R - 0.1 : brick.x + brick.w + BALL_R + 0.1;
          } else {
            ballVy = hitDy >= 0 ? Math.abs(ballVy) : -Math.abs(ballVy);
            ballY = ballVy < 0 ? brick.y - BALL_R - 0.1 : brick.y + brick.h + BALL_R + 0.1;
          }
        }

        // Hit brick state update
        var spec = BRICK_PALETTE[brick.code];
        brick.hp -= 1;
        if (brick.hp <= 0) {
          brick.alive = false;
          bricksRemaining -= 1;
          spawnBrickParticles(brick, spec.spark, 9, 1.0);
          spawnPopup(brick.x + brick.w / 2, brick.y + 2, '+' + brick.points, spec.spark);
          addScore(brick.points);
          emitSfx('brick');
        } else {
          brick.hitFlash = 1;
          spawnBrickParticles(brick, '#cbd5e1', 5, 0.78);
          spawnPopup(brick.x + brick.w / 2, brick.y + 2, '+' + ARMOR_CRACK_POINTS, '#e2e8f0');
          addScore(ARMOR_CRACK_POINTS);
          emitSfx('armor');
        }

        // Gently adjust ball speed to match remaining bricks progression
        var newSpeed = getCurrentTargetSpeed();
        var curMag = Math.hypot(ballVx, ballVy);
        if (curMag > 0.001) {
          ballVx = (ballVx / curMag) * newSpeed;
          ballVy = (ballVy / curMag) * newSpeed;
        }
        enforceMinVerticalSpeed(newSpeed);

        // Check level clear / win
        if (bricksRemaining <= 0) {
          ballVx = 0;
          ballVy = 0;
          trail = [];
          if (level < LEVELS.length) {
            mode = 'levelClear';
            emitSfx('levelClear');
          } else {
            mode = 'win';
            emitSfx('win');
          }
          emitState();
          return;
        }
      }

      // 4. Bottom out check
      if (ballY - BALL_R > LOGICAL_H + 3) {
        lives = Math.max(0, lives - 1);
        trail = [];
        loseFlash = 1;
        if (lives <= 0) {
          ballVx = 0;
          ballVy = 0;
          mode = 'gameOver';
          emitSfx('gameOver');
        } else {
          resetBallOnPaddle();
          mode = 'ready';
          emitSfx('loseLife');
        }
        emitState();
        return;
      }
    }
  }

  /* ---------- Rendering Helpers ---------- */

  function roundedRectPath(targetCtx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    targetCtx.beginPath();
    targetCtx.moveTo(x + rad, y);
    targetCtx.arcTo(x + w, y, x + w, y + h, rad);
    targetCtx.arcTo(x + w, y + h, x, y + h, rad);
    targetCtx.arcTo(x, y + h, x, y, rad);
    targetCtx.arcTo(x, y, x + w, y, rad);
    targetCtx.closePath();
  }

  function createScanlinePattern(targetCtx) {
    try {
      var off = document.createElement('canvas');
      off.width = 4;
      off.height = 4;
      var octx = off.getContext('2d');
      if (!octx) return null;
      octx.fillStyle = 'rgba(255, 255, 255, 0.022)';
      octx.fillRect(0, 0, 4, 1);
      octx.fillStyle = 'rgba(0, 0, 0, 0.11)';
      octx.fillRect(0, 2, 4, 1);
      return targetCtx.createPattern(off, 'repeat');
    } catch (_) {
      return null;
    }
  }

  function drawBackdrop() {
    var bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    bg.addColorStop(0, '#111927');
    bg.addColorStop(0.55, '#0e1522');
    bg.addColorStop(1, '#0c111b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle cool LCD center vignette glow
    var glow = ctx.createRadialGradient(
      LOGICAL_W * 0.5,
      LOGICAL_H * 0.44,
      18,
      LOGICAL_W * 0.5,
      LOGICAL_H * 0.44,
      165
    );
    glow.addColorStop(0, 'rgba(56, 132, 240, 0.09)');
    glow.addColorStop(1, 'rgba(12, 17, 27, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, HUD_H, LOGICAL_W, LOGICAL_H - HUD_H);

    // Brushed horizontal scanlines
    if (scanlinePattern) {
      ctx.fillStyle = scanlinePattern;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Crisp metallic inner playfield border (open at bottom for classic Brick feel)
    var left = WALL_PAD - 1.5;
    var right = LOGICAL_W - WALL_PAD + 1.5;
    var top = PLAY_TOP - 1.5;
    var bottom = LOGICAL_H;

    // Outer recessed shadow groove
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left - 1, bottom);
    ctx.lineTo(left - 1, top - 1);
    ctx.lineTo(right + 1, top - 1);
    ctx.lineTo(right + 1, bottom);
    ctx.stroke();

    // Inner metallic rim highlight
    var rimGrad = ctx.createLinearGradient(0, top, 0, bottom);
    rimGrad.addColorStop(0, 'rgba(203, 224, 248, 0.62)');
    rimGrad.addColorStop(0.65, 'rgba(116, 146, 184, 0.36)');
    rimGrad.addColorStop(1, 'rgba(71, 96, 128, 0.12)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, bottom);
    ctx.stroke();

    // Subtle coral vignette pulse on life loss
    if (loseFlash > 0) {
      var flashGrad = ctx.createLinearGradient(0, LOGICAL_H - 56, 0, LOGICAL_H);
      flashGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      flashGrad.addColorStop(1, 'rgba(244, 63, 94, ' + (loseFlash * 0.38).toFixed(3) + ')');
      ctx.fillStyle = flashGrad;
      ctx.fillRect(WALL_PAD, LOGICAL_H - 56, LOGICAL_W - WALL_PAD * 2, 56);
    }
  }

  function drawHeart(cx, cy, size, filled) {
    ctx.save();
    ctx.translate(cx, cy);
    var s = size / 2;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.15, s * 0.1, -s * 1.18, -s * 0.92, -s * 0.45, -s * 0.92);
    ctx.bezierCurveTo(-s * 0.12, -s * 0.92, 0, -s * 0.56, 0, -s * 0.42);
    ctx.bezierCurveTo(0, -s * 0.56, s * 0.12, -s * 0.92, s * 0.45, -s * 0.92);
    ctx.bezierCurveTo(s * 1.18, -s * 0.92, s * 1.15, s * 0.1, 0, s * 0.85);
    ctx.closePath();

    if (filled) {
      ctx.shadowColor = 'rgba(255, 77, 109, 0.72)';
      ctx.shadowBlur = 4;
      var hg = ctx.createLinearGradient(0, -s, 0, s);
      hg.addColorStop(0, '#ff8599');
      hg.addColorStop(0.5, '#ff4769');
      hg.addColorStop(1, '#c81d44');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Tiny glossy glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-s * 0.38, -s * 0.38, s * 0.18, s * 0.12, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud() {
    // Sleek dark metallic HUD strip (22px)
    var hudGrad = ctx.createLinearGradient(0, 0, 0, HUD_H);
    hudGrad.addColorStop(0, '#222d40');
    hudGrad.addColorStop(0.52, '#172030');
    hudGrad.addColorStop(1, '#101724');
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, LOGICAL_W, HUD_H);

    // Subtle top sheen & crisp divider rule
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 0, LOGICAL_W, 1);
    ctx.fillStyle = 'rgba(148, 179, 214, 0.25)';
    ctx.fillRect(0, HUD_H - 1, LOGICAL_W, 1);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    // SCORE
    ctx.font = '600 7.5px ' + FONT_STACK;
    ctx.fillStyle = '#7e93b0';
    ctx.fillText('SCORE', 8, HUD_H / 2 + 0.5);

    ctx.font = '700 10px ' + FONT_STACK;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(String(score), 39, HUD_H / 2 + 0.5);

    // LVL
    ctx.font = '600 7.5px ' + FONT_STACK;
    ctx.fillStyle = '#7e93b0';
    ctx.fillText('LVL', 102, HUD_H / 2 + 0.5);

    ctx.font = '700 10px ' + FONT_STACK;
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(level + '/' + LEVELS.length, 120, HUD_H / 2 + 0.5);

    // HI
    ctx.font = '600 7.5px ' + FONT_STACK;
    ctx.fillStyle = '#7e93b0';
    ctx.fillText('HI', 166, HUD_H / 2 + 0.5);

    ctx.font = '700 10px ' + FONT_STACK;
    ctx.fillStyle = '#fde68a';
    ctx.fillText(String(highScore), 178, HUD_H / 2 + 0.5);

    // Life icons (3 mini glowing hearts, right-aligned)
    for (var i = 0; i < STARTING_LIVES; i++) {
      var hx = LOGICAL_W - 14 - (STARTING_LIVES - 1 - i) * 13;
      drawHeart(hx, HUD_H / 2 + 0.5, 8.2, i < lives);
    }
  }

  function drawBrick(b) {
    var spec = BRICK_PALETTE[b.code];
    var damaged = b.maxHp > 1 && b.hp < b.maxHp;
    var x = b.x;
    var y = b.y;
    var w = b.w;
    var h = b.h;

    // Subtle bottom drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    roundedRectPath(ctx, x + 0.5, y + 1.5, w, h, 2);
    ctx.fill();

    // Main beveled body gradient
    var grad = ctx.createLinearGradient(x, y, x, y + h);
    if (damaged) {
      grad.addColorStop(0, spec.damagedTop);
      grad.addColorStop(1, spec.damagedBottom);
    } else {
      grad.addColorStop(0, spec.top);
      grad.addColorStop(1, spec.bottom);
    }
    roundedRectPath(ctx, x, y, w, h, 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Glossy top specular sheen
    ctx.save();
    roundedRectPath(ctx, x + 1, y + 0.75, w - 2, h * 0.46, 1.5);
    ctx.fillStyle = damaged ? 'rgba(255, 255, 255, 0.24)' : spec.spec;
    ctx.fill();
    ctx.restore();

    // Armored brick brushed detail & rivets or fracture crack
    if (b.code === 'S') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(x + 2.5, y + h / 2 - 0.6, 1.2, 1.2);
      ctx.fillRect(x + w - 3.7, y + h / 2 - 0.6, 1.2, 1.2);

      if (damaged) {
        // Clear crack lines so 1-hit remaining is immediately readable
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.26, y + 1);
        ctx.lineTo(x + w * 0.42, y + h * 0.48);
        ctx.lineTo(x + w * 0.36, y + h * 0.72);
        ctx.lineTo(x + w * 0.56, y + h - 1);
        ctx.moveTo(x + w * 0.42, y + h * 0.48);
        ctx.lineTo(x + w * 0.68, y + h * 0.36);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.28, y + 1.5);
        ctx.lineTo(x + w * 0.44, y + h * 0.5);
        ctx.stroke();
      }
    }

    // Top/left bright bevel highlight + bottom/right dark rim
    ctx.strokeStyle = spec.bevelLight;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + 1.2, y + h - 1.5);
    ctx.lineTo(x + 1.2, y + 1.2);
    ctx.lineTo(x + w - 1.5, y + 1.2);
    ctx.stroke();

    ctx.strokeStyle = spec.bevelDark;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + h - 0.6);
    ctx.lineTo(x + w - 0.7, y + h - 0.6);
    ctx.lineTo(x + w - 0.7, y + 1.4);
    ctx.stroke();

    // Brief white impact flash on armor hit
    if (b.hitFlash > 0) {
      roundedRectPath(ctx, x, y, w, h, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (b.hitFlash * 0.55).toFixed(3) + ')';
      ctx.fill();
    }
  }

  function drawBricks() {
    for (var i = 0; i < bricks.length; i++) {
      if (bricks[i].alive) {
        drawBrick(bricks[i]);
      }
    }
  }

  function drawPaddle() {
    var x = paddleX;
    var y = PADDLE_Y;
    var w = paddleW;
    var h = PADDLE_H;

    // Soft drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    roundedRectPath(ctx, x + 0.5, y + 2.5, w, h, 4.5);
    ctx.fill();

    // Impact glow halo
    if (paddleGlow > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(125, 211, 252, ' + (0.65 * paddleGlow).toFixed(3) + ')';
      ctx.shadowBlur = 9;
      roundedRectPath(ctx, x, y, w, h, 4.5);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
      ctx.fill();
      ctx.restore();
    }

    // Brushed metallic bevel body
    var pg = ctx.createLinearGradient(x, y, x, y + h);
    pg.addColorStop(0, '#f4f8fc');
    pg.addColorStop(0.24, '#cad5e3');
    pg.addColorStop(0.56, '#7a8a9e');
    pg.addColorStop(0.84, '#9aaac0');
    pg.addColorStop(1, '#58677a');
    roundedRectPath(ctx, x, y, w, h, 4.5);
    ctx.fillStyle = pg;
    ctx.fill();

    // Recessed cyan-blue end cap accents
    ctx.fillStyle = '#0ea5e9';
    roundedRectPath(ctx, x + 3, y + 2.6, 5, h - 5.2, 2);
    ctx.fill();
    roundedRectPath(ctx, x + w - 8, y + 2.6, 5, h - 5.2, 2);
    ctx.fill();

    // End cap inner glint
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.fillRect(x + 4, y + 3.2, 3, 1.3);
    ctx.fillRect(x + w - 7, y + 3.2, 3, 1.3);

    // Subtle crisp cyan/white highlight rim along top edge
    var rimGrad = ctx.createLinearGradient(x + 4, y, x + w - 4, y);
    rimGrad.addColorStop(0, 'rgba(125, 211, 252, 0.55)');
    rimGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.96)');
    rimGrad.addColorStop(1, 'rgba(125, 211, 252, 0.55)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 0.9);
    ctx.lineTo(x + w - 5, y + 0.9);
    ctx.stroke();

    // Subtle bottom metallic edge
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.lineWidth = 0.8;
    roundedRectPath(ctx, x + 0.4, y + 0.4, w - 0.8, h - 0.8, 4.3);
    ctx.stroke();
  }

  function drawBallAndTrail() {
    if (mode === 'gameOver') return;

    // Faint short motion trail
    if (trail.length > 0) {
      for (var i = 0; i < trail.length; i++) {
        var pt = trail[i];
        var t = (i + 1) / (trail.length + 1);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BALL_R * (0.36 + t * 0.52), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(147, 215, 255, ' + (t * 0.28).toFixed(3) + ')';
        ctx.fill();
      }
    }

    // Soft outer glow halo
    var halo = ctx.createRadialGradient(ballX, ballY, BALL_R * 0.3, ballX, ballY, BALL_R * 2.25);
    halo.addColorStop(0, 'rgba(186, 230, 253, 0.42)');
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ballX, ballY, BALL_R * 2.25, 0, Math.PI * 2);
    ctx.fill();

    // Chrome/white sphere
    var sg = ctx.createRadialGradient(
      ballX - BALL_R * 0.34,
      ballY - BALL_R * 0.34,
      BALL_R * 0.14,
      ballX,
      ballY,
      BALL_R
    );
    sg.addColorStop(0, '#ffffff');
    sg.addColorStop(0.45, '#e8f1fb');
    sg.addColorStop(0.85, '#9ab0ca');
    sg.addColorStop(1, '#586c85');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(ballX, ballY, BALL_R, 0, Math.PI * 2);
    ctx.fill();

    // Specular glint dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(ballX - BALL_R * 0.32, ballY - BALL_R * 0.32, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticlesAndPopups() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      var sz = p.size * (0.45 + alpha * 0.55);
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 8.5px ' + FONT_STACK;
    for (var j = 0; j < popups.length; j++) {
      var pop = popups[j];
      var a = clamp(1 - pop.life / pop.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8, 12, 20, 0.8)';
      ctx.fillText(pop.text, pop.x + 0.6, pop.y + 0.8);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawOverlayCard(title, subtitle, hint, accentColor, pulseSubtitle) {
    var bandY = 108;
    var bandH = 72;

    // Frosted dark band across playfield
    var bg = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
    bg.addColorStop(0, 'rgba(13, 20, 34, 0.84)');
    bg.addColorStop(0.5, 'rgba(10, 15, 26, 0.90)');
    bg.addColorStop(1, 'rgba(8, 12, 22, 0.84)');
    ctx.fillStyle = bg;
    ctx.fillRect(WALL_PAD, bandY, LOGICAL_W - WALL_PAD * 2, bandH);

    // Subtle frosted top specular hairline & bottom border
    ctx.fillStyle = 'rgba(226, 238, 255, 0.36)';
    ctx.fillRect(WALL_PAD, bandY, LOGICAL_W - WALL_PAD * 2, 1);
    ctx.fillStyle = 'rgba(125, 165, 212, 0.24)';
    ctx.fillRect(WALL_PAD, bandY + bandH - 1, LOGICAL_W - WALL_PAD * 2, 1);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Title
    ctx.save();
    ctx.font = '800 18.5px ' + FONT_STACK;
    ctx.shadowColor = accentColor || 'rgba(125, 211, 252, 0.45)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(title, LOGICAL_W / 2, bandY + 22);
    ctx.restore();

    // Subtitle
    var subAlpha = pulseSubtitle ? 0.72 + 0.28 * Math.sin(elapsed * 3.6) : 1;
    ctx.globalAlpha = subAlpha;
    ctx.font = '600 10.5px ' + FONT_STACK;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(subtitle, LOGICAL_W / 2, bandY + 44);
    ctx.globalAlpha = 1;

    // Hint / tertiary line
    if (hint) {
      ctx.font = '500 9px ' + FONT_STACK;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(hint, LOGICAL_W / 2, bandY + 60);
    }
  }

  function drawStateOverlay() {
    if (mode === 'ready') {
      drawOverlayCard(
        'BRICK',
        'Press Select or Space',
        'Wheel / \u2190 \u2192 to move',
        'rgba(56, 189, 248, 0.55)',
        true
      );
    } else if (mode === 'paused') {
      drawOverlayCard(
        'PAUSED',
        'Press Select or Play',
        'Level ' + level + ' \u00B7 Score ' + score,
        'rgba(148, 163, 184, 0.45)',
        false
      );
    } else if (mode === 'levelClear') {
      drawOverlayCard(
        'LEVEL ' + level + ' CLEAR!',
        'Press Select for Next',
        'Score ' + score + ' \u00B7 Best ' + highScore,
        'rgba(52, 211, 153, 0.6)',
        true
      );
    } else if (mode === 'gameOver') {
      drawOverlayCard(
        'GAME OVER',
        'Score ' + score + ' \u00B7 Best ' + highScore,
        'Press Select to Retry',
        'rgba(244, 63, 94, 0.62)',
        false
      );
    } else if (mode === 'win') {
      drawOverlayCard(
        'YOU WIN!',
        'Score ' + score + ' \u00B7 Best ' + highScore,
        'Press Select to Play Again',
        'rgba(250, 204, 21, 0.65)',
        true
      );
    }
  }

  function render() {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop();
    drawHud();
    drawBricks();
    drawPaddle();
    drawBallAndTrail();
    drawParticlesAndPopups();
    drawStateOverlay();
  }

  function loop(timestamp) {
    if (!mounted) return;
    if (lastTime === 0) {
      lastTime = timestamp;
    }
    var dt = clamp((timestamp - lastTime) / 1000, 0, MAX_DT);
    lastTime = timestamp;
    elapsed += dt;

    stepPhysics(dt);
    render();

    rafId = global.requestAnimationFrame(loop);
  }

  /* ---------- Public API ---------- */

  function mount(targetCanvas, cbs) {
    if (mounted) {
      unmount();
    }
    if (!targetCanvas || typeof targetCanvas.getContext !== 'function') {
      return;
    }

    canvas = targetCanvas;
    ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas = null;
      return;
    }

    callbacks = cbs && typeof cbs === 'object' ? cbs : {};
    dpr = Math.max(1, global.devicePixelRatio || 1);

    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    canvas.style.width = LOGICAL_W + 'px';
    canvas.style.height = LOGICAL_H + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scanlinePattern = createScanlinePattern(ctx);

    highScore = loadHighScore();
    lastTime = 0;
    elapsed = 0;
    mounted = true;

    resetFullGame();
    rafId = global.requestAnimationFrame(loop);
  }

  function unmount() {
    if (rafId !== null && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(rafId);
    }
    rafId = null;
    mounted = false;
    lastTime = 0;
    moveDir = 0;
    canvas = null;
    ctx = null;
    callbacks = {};
    scanlinePattern = null;
    trail = [];
    particles = [];
    popups = [];
    loseFlash = 0;
    paddleGlow = 0;
    wallSfxCooldown = 0;
  }

  function stepWheel(deltaSteps) {
    if (!mounted) return;
    if (!Number.isFinite(deltaSteps) || deltaSteps === 0) return;
    if (mode !== 'playing' && mode !== 'ready') return;

    paddleX += deltaSteps * WHEEL_STEP_PX;
    clampPaddle();
    if (mode === 'ready') {
      ballX = paddleX + paddleW / 2;
    }
    render();
  }

  function setMoveDir(dir) {
    if (dir < 0) moveDir = -1;
    else if (dir > 0) moveDir = 1;
    else moveDir = 0;
  }

  function primaryAction() {
    if (!mounted) return;
    if (mode === 'ready') {
      launchBall();
    } else if (mode === 'paused') {
      mode = 'playing';
      lastTime = 0;
      emitSfx('resume');
      emitState();
    } else if (mode === 'levelClear') {
      setupLevel(level + 1);
      mode = 'ready';
      emitSfx('click');
      emitState();
    } else if (mode === 'gameOver' || mode === 'win') {
      resetFullGame();
      emitSfx('click');
      return;
    } else if (mode === 'playing') {
      mode = 'paused';
      emitSfx('pause');
      emitState();
    }
    render();
  }

  function togglePause() {
    if (!mounted) return;
    if (mode === 'playing') {
      mode = 'paused';
      emitSfx('pause');
      emitState();
    } else if (mode === 'paused') {
      mode = 'playing';
      lastTime = 0;
      emitSfx('resume');
      emitState();
    } else if (mode === 'ready') {
      launchBall();
    }
    render();
  }

  function reset() {
    resetFullGame();
  }

  global.IPodBrick = {
    mount: mount,
    unmount: unmount,
    stepWheel: stepWheel,
    setMoveDir: setMoveDir,
    primaryAction: primaryAction,
    togglePause: togglePause,
    reset: reset,
    getState: getState
  };
})(window);
