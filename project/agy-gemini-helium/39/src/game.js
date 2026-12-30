(function (global) {
  'use strict';

  var C = global.PoolConstants;
  var P = global.PoolPhysics;
  var A = global.PoolAiming;
  var R = global.PoolRules;
  var AI = global.PoolAI;
  var AU = global.PoolAudio;

  function boot() {
    var canvas = document.getElementById('pool-canvas');
    if (!canvas) return;

    var renderer = global.PoolRenderer.createRenderer(canvas);
    var audio = AU.createAudioEngine();

    // DOM references
    var elP0Card = document.getElementById('player0-card');
    var elP1Card = document.getElementById('player1-card');
    var elP0Name = document.getElementById('p0-name');
    var elP1Name = document.getElementById('p1-name');
    var elP0Group = document.getElementById('p0-group');
    var elP1Group = document.getElementById('p1-group');
    var elP0Balls = document.getElementById('p0-balls');
    var elP1Balls = document.getElementById('p1-balls');
    var elP0Stats = document.getElementById('p0-stats');
    var elP1Stats = document.getElementById('p1-stats');
    var elTurnBadge = document.getElementById('turn-badge');
    var elBtnPvp = document.getElementById('btn-mode-pvp');
    var elBtnAi = document.getElementById('btn-mode-ai');
    var elBtnAim = document.getElementById('btn-aim-toggle');
    var elBtnMute = document.getElementById('btn-mute');
    var elBtnRestart = document.getElementById('btn-restart');
    var elBihBanner = document.getElementById('bih-banner');
    var elToast = document.getElementById('status-toast');
    var elPowerHud = document.getElementById('power-hud');
    var elPowerFill = document.getElementById('power-fill');
    var elPowerPct = document.getElementById('power-pct');
    var elWinModal = document.getElementById('win-modal');
    var elWinTitle = document.getElementById('win-title');
    var elWinReason = document.getElementById('win-reason');
    var elWinStats = document.getElementById('win-stats');
    var elBtnRematch = document.getElementById('btn-rematch');
    var elBtnModalSwitch = document.getElementById('btn-modal-switch');
    var elStage = document.getElementById('stage');

    // Game runtime state
    var balls = C.createRackBalls(false);
    var state = R.createGameState('ai'); // default fun mode: Player vs AI? Wait: PvP or AI toggle clearly visible
    var showAimLines = true;
    var aimAngle = 0; // pointing straight right at rack apex
    var pullDistance = 0;
    var power01 = 0;
    var isPulling = false;
    var isCancelZone = false;
    var pullStartTable = null;
    var pointerDownId = null;

    var shotInProgress = false;
    var shotEvents = [];
    var ballsBeforeShot = null;

    var cueStrikeAnim = {
      active: false,
      elapsed: 0,
      duration: 0.14,
      startPull: 0,
      offset: 0,
      pendingDirX: 0,
      pendingDirY: 0,
      pendingSpeed: 0,
      pendingPower: 0,
      fired: false
    };

    var aiTurn = {
      active: false,
      phase: 'idle', // 'thinking' | 'aiming' | 'pulling' | 'wait'
      timer: 0,
      plan: null,
      startAngle: 0,
      targetAngle: 0,
      targetPull: 0,
      bihStartX: 0,
      bihStartY: 0,
      bihTargetX: 0,
      bihTargetY: 0
    };

    var bihPreview = null;
    var toastTimer = 0;
    var particles = [];
    var totalTime = 0;
    var lastFrameTs = 0;
    var rafId = null;
    var lastPointerTable = { x: C.FOOT_SPOT_X, y: C.FOOT_SPOT_Y };

    function isHumanTurn() {
      if (state.gameOver) return false;
      var player = state.players[state.currentPlayer];
      return Boolean(player && !player.isAI);
    }

    function legalChecker(ballId) {
      return R.isLegalTargetBall(state, balls, ballId, state.currentPlayer);
    }

    function showToast(msg, kind, durationSec) {
      if (!elToast) return;
      elToast.textContent = msg;
      elToast.className = 'status-toast toast-' + (kind || 'info');
      toastTimer = durationSec || 2.8;
    }

    function hideToast() {
      if (!elToast) return;
      elToast.className = 'status-toast hidden';
      toastTimer = 0;
    }

    function spawnParticles(x, y, count, color, speedMin, speedMax, sizeMin, sizeMax, lifeSec) {
      for (var i = 0; i < count; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = speedMin + Math.random() * (speedMax - speedMin);
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: lifeSec * (0.65 + Math.random() * 0.5),
          r: sizeMin + Math.random() * (sizeMax - sizeMin),
          color: color
        });
      }
    }

    function updateParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.08, dt);
        p.vy *= Math.pow(0.08, dt);
      }
    }

    function normalizeAngle(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }

    function lerpAngle(from, to, t) {
      return from + normalizeAngle(to - from) * t;
    }

    function updatePowerHud() {
      if (!elPowerHud || !elPowerFill || !elPowerPct) return;
      if (isPulling && pullDistance > 2) {
        elPowerHud.classList.remove('hidden');
        var pct = Math.round(power01 * 100);
        elPowerFill.style.width = pct + '%';
        if (isCancelZone) {
          elPowerFill.classList.add('cancel');
          elPowerPct.textContent = '取消';
        } else {
          elPowerFill.classList.remove('cancel');
          elPowerPct.textContent = pct + '%';
        }
      } else {
        elPowerHud.classList.add('hidden');
      }
    }

    function buildMiniBallsHtml(group, activeSet, onEight, eightActive) {
      if (!group) {
        return '<span class="group-placeholder">等待开球定花色</span>';
      }
      var start = group === 'solids' ? 1 : 9;
      var html = '';
      for (var id = start; id < start + 7; id++) {
        var style = C.BALL_STYLES[id];
        var pocketed = !activeSet[id];
        var cls = 'mini-ball ' + (style.stripe ? 'stripe' : 'solid') + (pocketed ? ' pocketed' : '');
        var bg = style.stripe
          ? 'linear-gradient(180deg, #f8f5ec 0%, #f8f5ec 22%, ' + style.color + ' 23%, ' + style.color + ' 77%, #f8f5ec 78%, #f8f5ec 100%)'
          : style.color;
        html += '<span class="' + cls + '" style="background:' + bg + '" title="' + id + '号球"><span>' + id + '</span></span>';
      }
      if (onEight || !eightActive) {
        var eCls = 'mini-ball eight' + (!eightActive ? ' pocketed' : ' target-pulse');
        html += '<span class="' + eCls + '" title="8号球"><span>8</span></span>';
      }
      return html;
    }

    function updateScoreboard() {
      var snap = R.getScoreboardSnapshot(state, balls);
      var activeMap = {};
      for (var i = 0; i < balls.length; i++) {
        if (!balls[i].pocketed && !balls[i].sinking) {
          activeMap[balls[i].id] = true;
        }
      }
      var eightActive = Boolean(activeMap[8]);

      var p0 = snap.players[0];
      var p1 = snap.players[1];

      if (elP0Name) elP0Name.textContent = p0.name;
      if (elP1Name) elP1Name.textContent = p1.name;

      if (elP0Card) elP0Card.classList.toggle('active', !state.gameOver && state.currentPlayer === 0);
      if (elP1Card) elP1Card.classList.toggle('active', !state.gameOver && state.currentPlayer === 1);

      function groupLabel(pl) {
        if (pl.onEight) return '目标: 黑 8';
        if (pl.group === 'solids') return '全色 1–7';
        if (pl.group === 'stripes') return '花色 9–15';
        return '未定';
      }

      if (elP0Group) {
        elP0Group.textContent = groupLabel(p0);
        elP0Group.className = 'group-badge ' + (p0.onEight ? 'badge-eight' : (p0.group || 'badge-open'));
      }
      if (elP1Group) {
        elP1Group.textContent = groupLabel(p1);
        elP1Group.className = 'group-badge ' + (p1.onEight ? 'badge-eight' : (p1.group || 'badge-open'));
      }

      if (elP0Balls) elP0Balls.innerHTML = buildMiniBallsHtml(p0.group, activeMap, p0.onEight, eightActive);
      if (elP1Balls) elP1Balls.innerHTML = buildMiniBallsHtml(p1.group, activeMap, p1.onEight, eightActive);

      if (elP0Stats) elP0Stats.textContent = '进 ' + p0.pocketedCount + ' · 犯 ' + p0.fouls;
      if (elP1Stats) elP1Stats.textContent = '进 ' + p1.pocketedCount + ' · 犯 ' + p1.fouls;

      if (elTurnBadge) {
        var cur = snap.players[snap.currentPlayer];
        if (state.gameOver) {
          var winP = state.winner !== null ? snap.players[state.winner] : null;
          elTurnBadge.textContent = winP ? (winP.name + ' 获胜') : '对局结束';
          elTurnBadge.className = 'turn-badge badge-win';
        } else if (state.ballInHand) {
          elTurnBadge.textContent = cur.name + ' 自由球';
          elTurnBadge.className = 'turn-badge badge-foul';
        } else if (state.isBreakShot) {
          elTurnBadge.textContent = cur.name + ' 开球';
          elTurnBadge.className = 'turn-badge';
        } else if (cur.isAI && (aiTurn.active || shotInProgress)) {
          elTurnBadge.textContent = cur.name + (shotInProgress ? ' 出杆中' : ' 思考中');
          elTurnBadge.className = 'turn-badge badge-ai';
        } else {
          elTurnBadge.textContent = cur.name + ' 回合';
          elTurnBadge.className = 'turn-badge';
        }
      }

      if (elBihBanner) {
        var showBih = state.ballInHand && !state.gameOver && !shotInProgress && isHumanTurn();
        elBihBanner.classList.toggle('hidden', !showBih);
      }

      if (elBtnPvp && elBtnAi) {
        elBtnPvp.classList.toggle('active', state.mode === 'pvp');
        elBtnAi.classList.toggle('active', state.mode === 'ai');
      }
      if (elBtnAim) {
        elBtnAim.classList.toggle('active', showAimLines);
        elBtnAim.textContent = showAimLines ? '辅助线: 开' : '辅助线: 关';
      }
      if (elBtnMute) {
        var muted = audio.isMuted();
        elBtnMute.classList.toggle('active', !muted);
        elBtnMute.textContent = muted ? '静音' : '音效: 开';
      }
    }

    function showWinModal() {
      if (!elWinModal) return;
      var winner = state.winner !== null ? state.players[state.winner] : null;
      var p0 = state.players[0];
      var p1 = state.players[1];

      if (elWinTitle) elWinTitle.textContent = winner ? (winner.name + ' 获胜！') : '对局结束';
      if (elWinReason) elWinReason.textContent = state.winReason || state.lastEventMessage || '';
      if (elWinStats) {
        elWinStats.innerHTML =
          '<div class="stat-head">选手</div><div class="stat-head">出杆</div><div class="stat-head">进球</div><div class="stat-head">犯规</div>' +
          '<div class="stat-name">' + p0.name + '</div><div>' + p0.shots + '</div><div>' + p0.pocketedCount + '</div><div>' + p0.fouls + '</div>' +
          '<div class="stat-name">' + p1.name + '</div><div>' + p1.shots + '</div><div>' + p1.pocketedCount + '</div><div>' + p1.fouls + '</div>';
      }
      elWinModal.classList.remove('hidden');
    }

    function hideWinModal() {
      if (elWinModal) elWinModal.classList.add('hidden');
    }

    function ensureCueBallReadyForBallInHand() {
      var cue = P.getCueBall(balls);
      if (!cue) return;
      if (cue.pocketed || cue.sinking) {
        // Place cue ball back in play visually at first open spot
        cue.pocketed = false;
        cue.sinking = false;
        cue.sinkProgress = 0;
        cue.vx = 0;
        cue.vy = 0;
        var def = { x: C.HEAD_STRING_X, y: C.TABLE_HEIGHT * 0.5 };
        if (!P.isValidCuePlacement(balls, def.x, def.y, state.kitchenOnly)) {
          def = findFallbackCueSpot(state.kitchenOnly);
        }
        cue.x = def.x;
        cue.y = def.y;
      }
    }

    function findFallbackCueSpot(kitchenOnly) {
      var maxX = kitchenOnly ? C.HEAD_STRING_X - C.BALL_RADIUS - 2 : C.TABLE_WIDTH - C.BALL_RADIUS - 2;
      for (var y = C.TABLE_HEIGHT * 0.5; y >= C.BALL_RADIUS + 4; y -= 14) {
        for (var x = C.HEAD_STRING_X; x <= maxX; x += 16) {
          if (P.isValidCuePlacement(balls, x, y, kitchenOnly)) return { x: x, y: y };
        }
        for (var x2 = C.HEAD_STRING_X; x2 >= C.BALL_RADIUS + 4; x2 -= 16) {
          if (P.isValidCuePlacement(balls, x2, y, kitchenOnly)) return { x: x2, y: y };
        }
      }
      for (var y2 = C.TABLE_HEIGHT * 0.5; y2 <= C.TABLE_HEIGHT - C.BALL_RADIUS - 4; y2 += 14) {
        for (var x3 = C.BALL_RADIUS + 4; x3 <= maxX; x3 += 16) {
          if (P.isValidCuePlacement(balls, x3, y2, kitchenOnly)) return { x: x3, y: y2 };
        }
      }
      return { x: C.HEAD_STRING_X, y: C.TABLE_HEIGHT * 0.5 };
    }

    function resetGame(mode) {
      var nextMode = mode || state.mode || 'ai';
      balls = C.createRackBalls(false);
      state = R.createGameState(nextMode);
      aimAngle = 0;
      pullDistance = 0;
      power01 = 0;
      isPulling = false;
      isCancelZone = false;
      pullStartTable = null;
      pointerDownId = null;
      shotInProgress = false;
      shotEvents = [];
      ballsBeforeShot = null;
      cueStrikeAnim.active = false;
      cueStrikeAnim.offset = 0;
      aiTurn.active = false;
      aiTurn.phase = 'idle';
      bihPreview = null;
      particles = [];
      hideWinModal();
      updatePowerHud();
      updateScoreboard();
      showToast(nextMode === 'ai' ? '挑战 AI 开始 · P1 开球' : '双人对战开始 · P1 开球', 'info', 2.4);
    }

    function executeShot(dirX, dirY, speed, power) {
      var cue = P.getCueBall(balls);
      if (!cue || cue.pocketed || cue.sinking || shotInProgress || cueStrikeAnim.active) return false;
      var len = Math.hypot(dirX, dirY);
      if (len < 1e-6) return false;
      var ndx = dirX / len;
      var ndy = dirY / len;

      aimAngle = Math.atan2(ndy, ndx);
      isPulling = false;
      isCancelZone = false;
      pullStartTable = null;
      updatePowerHud();

      cueStrikeAnim.active = true;
      cueStrikeAnim.elapsed = 0;
      cueStrikeAnim.startPull = pullDistance;
      cueStrikeAnim.offset = 0;
      cueStrikeAnim.pendingDirX = ndx;
      cueStrikeAnim.pendingDirY = ndy;
      cueStrikeAnim.pendingSpeed = Math.max(C.MIN_SHOT_SPEED, Math.min(C.MAX_SHOT_SPEED, speed));
      cueStrikeAnim.pendingPower = Math.max(0, Math.min(1, power));
      cueStrikeAnim.fired = false;
      return true;
    }

    function finishCueStrikeFire() {
      var cue = P.getCueBall(balls);
      if (!cue) return;
      ballsBeforeShot = C.cloneBalls(balls);
      shotEvents = [];
      shotInProgress = true;
      P.strikeCueBall(balls, cueStrikeAnim.pendingDirX, cueStrikeAnim.pendingDirY, cueStrikeAnim.pendingSpeed);
      audio.playCueStrike(cueStrikeAnim.pendingPower);

      // Subtle blue chalk puff right at cue tip contact
      spawnParticles(
        cue.x - cueStrikeAnim.pendingDirX * cue.r,
        cue.y - cueStrikeAnim.pendingDirY * cue.r,
        6 + Math.round(cueStrikeAnim.pendingPower * 8),
        'rgba(182, 224, 245, 0.72)',
        18, 68 + cueStrikeAnim.pendingPower * 55,
        1.2, 2.8,
        0.38
      );

      pullDistance = 0;
      power01 = 0;
      updateScoreboard();
    }

    function maybeStartAiTurn() {
      if (state.gameOver || shotInProgress || cueStrikeAnim.active) return;
      var player = state.players[state.currentPlayer];
      if (!player || !player.isAI) return;
      if (aiTurn.active) return;

      aiTurn.active = true;
      aiTurn.timer = 0.45;
      aiTurn.startAngle = aimAngle;

      if (state.ballInHand) {
        ensureCueBallReadyForBallInHand();
        var cue = P.getCueBall(balls);
        var targetPos = AI.chooseBallInHandPosition(balls, state, { rules: R, physics: P, aiming: A });
        aiTurn.phase = 'bih';
        aiTurn.bihStartX = cue.x;
        aiTurn.bihStartY = cue.y;
        aiTurn.bihTargetX = targetPos.x;
        aiTurn.bihTargetY = targetPos.y;
      } else {
        aiTurn.phase = 'thinking';
      }
      updateScoreboard();
    }

    function updateAiTurn(dt) {
      if (!aiTurn.active) return;
      if (state.gameOver || !state.players[state.currentPlayer].isAI) {
        aiTurn.active = false;
        aiTurn.phase = 'idle';
        return;
      }

      aiTurn.timer -= dt;

      if (aiTurn.phase === 'bih') {
        var cue = P.getCueBall(balls);
        var t = Math.max(0, Math.min(1, 1 - aiTurn.timer / 0.45));
        var ease = t * t * (3 - 2 * t);
        if (cue) {
          cue.x = aiTurn.bihStartX + (aiTurn.bihTargetX - aiTurn.bihStartX) * ease;
          cue.y = aiTurn.bihStartY + (aiTurn.bihTargetY - aiTurn.bihStartY) * ease;
        }
        if (aiTurn.timer <= 0) {
          if (cue) {
            cue.x = aiTurn.bihTargetX;
            cue.y = aiTurn.bihTargetY;
          }
          state.ballInHand = false;
          state.kitchenOnly = false;
          aiTurn.phase = 'thinking';
          aiTurn.timer = 0.35;
          updateScoreboard();
        }
        return;
      }

      if (aiTurn.phase === 'thinking') {
        if (aiTurn.timer <= 0) {
          var plan = AI.chooseShot(balls, state, { difficulty: 'club', rules: R, physics: P, aiming: A });
          aiTurn.plan = plan;
          aiTurn.startAngle = aimAngle;
          aiTurn.targetAngle = Math.atan2(plan.dirY, plan.dirX);
          aiTurn.targetPull = Math.max(18, Math.pow(plan.power01 || 0.5, 0.9) * C.MAX_PULL_DISTANCE);
          aiTurn.phase = 'aiming';
          aiTurn.timer = 0.72;
        }
        return;
      }

      if (aiTurn.phase === 'aiming') {
        var aimT = Math.max(0, Math.min(1, 1 - aiTurn.timer / 0.72));
        var aimEase = 1 - Math.pow(1 - aimT, 3);
        aimAngle = lerpAngle(aiTurn.startAngle, aiTurn.targetAngle, aimEase);
        if (aiTurn.timer <= 0) {
          aimAngle = aiTurn.targetAngle;
          aiTurn.phase = 'pulling';
          aiTurn.timer = 0.52;
        }
        return;
      }

      if (aiTurn.phase === 'pulling') {
        var pT = Math.max(0, Math.min(1, 1 - aiTurn.timer / 0.52));
        var pEase = pT * pT * (3 - 2 * pT);
        pullDistance = aiTurn.targetPull * pEase;
        power01 = pullDistance / C.MAX_PULL_DISTANCE;
        if (aiTurn.timer <= 0) {
          var p = aiTurn.plan;
          aiTurn.active = false;
          aiTurn.phase = 'idle';
          executeShot(p.dirX, p.dirY, p.speed, p.power01);
        }
      }
    }

    function onShotSettled() {
      shotInProgress = false;
      var summary = R.evaluateShot(state, balls, shotEvents, ballsBeforeShot);
      ballsBeforeShot = null;
      shotEvents = [];

      if (state.gameOver) {
        if (summary.foul && summary.winner !== null) {
          audio.playFoul();
        }
        setTimeout(function () {
          if (state.gameOver) audio.playWin();
        }, 120);
        updateScoreboard();
        showToast(summary.message, summary.kind, 4.0);
        showWinModal();
        return;
      }

      if (summary.foul) {
        audio.playFoul();
        ensureCueBallReadyForBallInHand();
        var cue = P.getCueBall(balls);
        if (cue && isHumanTurn()) {
          bihPreview = {
            x: cue.x,
            y: cue.y,
            valid: P.isValidCuePlacement(balls, cue.x, cue.y, state.kitchenOnly),
            kitchenOnly: state.kitchenOnly
          };
        }
      }

      showToast(summary.message, summary.kind, summary.foul ? 3.4 : 2.5);
      updateScoreboard();
      maybeStartAiTurn();
    }

    // Canvas DPR resizing
    function handleResize() {
      if (!elStage) return;
      var rect = elStage.getBoundingClientRect();
      var w = Math.max(320, Math.floor(rect.width));
      var h = Math.max(200, Math.floor(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.resize(w, h, dpr);
    }

    function pointerToTable(ev) {
      var rect = canvas.getBoundingClientRect();
      var cx = ev.clientX - rect.left;
      var cy = ev.clientY - rect.top;
      return renderer.screenToTable(cx, cy);
    }

    function cancelPull() {
      if (!isPulling) return;
      isPulling = false;
      isCancelZone = false;
      pullDistance = 0;
      power01 = 0;
      pullStartTable = null;
      pointerDownId = null;
      updatePowerHud();
      showToast('已取消击球', 'info', 1.2);
    }

    function updateAimFromPoint(pt) {
      var cue = P.getCueBall(balls);
      if (!cue || cue.pocketed || cue.sinking) return;
      var dx = pt.x - cue.x;
      var dy = pt.y - cue.y;
      if (Math.hypot(dx, dy) > 4) {
        aimAngle = Math.atan2(dy, dx);
      }
    }

    function onPointerMove(ev) {
      var pt = pointerToTable(ev);
      lastPointerTable = pt;

      if (!isHumanTurn() || shotInProgress || cueStrikeAnim.active) return;

      if (state.ballInHand) {
        var clamped = P.clampCuePlacement(pt.x, pt.y, state.kitchenOnly);
        var valid = P.isValidCuePlacement(balls, clamped.x, clamped.y, state.kitchenOnly);
        bihPreview = {
          x: clamped.x,
          y: clamped.y,
          valid: valid,
          kitchenOnly: state.kitchenOnly
        };
        canvas.style.cursor = valid ? 'grabbing' : 'not-allowed';
        return;
      }

      if (isPulling && pullStartTable) {
        var cue = P.getCueBall(balls);
        if (!cue) return;
        // Project drag displacement onto opposite of aim direction (-dirX, -dirY)
        var backX = -Math.cos(aimAngle);
        var backY = -Math.sin(aimAngle);
        var moveX = pt.x - pullStartTable.x;
        var moveY = pt.y - pullStartTable.y;
        var projected = moveX * backX + moveY * backY;

        if (projected < C.CANCEL_PULL_DISTANCE) {
          pullDistance = Math.max(0, projected);
          power01 = 0;
          isCancelZone = true;
        } else {
          pullDistance = Math.min(C.MAX_PULL_DISTANCE, projected);
          power01 = (pullDistance - C.CANCEL_PULL_DISTANCE) / (C.MAX_PULL_DISTANCE - C.CANCEL_PULL_DISTANCE);
          power01 = Math.max(0, Math.min(1, power01));
          isCancelZone = false;
        }
        updatePowerHud();
        canvas.style.cursor = 'grabbing';
        return;
      }

      canvas.style.cursor = 'crosshair';
      updateAimFromPoint(pt);
    }

    function onPointerDown(ev) {
      audio.unlock();
      if (ev.button === 2) {
        if (isPulling) cancelPull();
        return;
      }
      if (ev.button !== 0) return;
      if (!isHumanTurn() || shotInProgress || cueStrikeAnim.active) return;

      var pt = pointerToTable(ev);
      lastPointerTable = pt;

      if (state.ballInHand) {
        var clamped = P.clampCuePlacement(pt.x, pt.y, state.kitchenOnly);
        if (P.isValidCuePlacement(balls, clamped.x, clamped.y, state.kitchenOnly)) {
          ensureCueBallReadyForBallInHand();
          var cue = P.getCueBall(balls);
          cue.x = clamped.x;
          cue.y = clamped.y;
          state.ballInHand = false;
          state.kitchenOnly = false;
          bihPreview = null;
          canvas.style.cursor = 'crosshair';
          updateScoreboard();
          showToast('母球已摆放，请瞄准击球', 'info', 1.4);
        } else {
          showToast('此处与其他球重叠或越界，请另选位置', 'foul', 1.5);
        }
        return;
      }

      // Lock aim angle at click start and enter pullback蓄力 mode
      updateAimFromPoint(pt);
      isPulling = true;
      isCancelZone = true;
      pullDistance = 0;
      power01 = 0;
      pullStartTable = { x: pt.x, y: pt.y };
      pointerDownId = ev.pointerId;
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch (e) {}
      updatePowerHud();
      canvas.style.cursor = 'grabbing';
    }

    function onPointerUp(ev) {
      if (ev.button !== 0 && ev.pointerId !== pointerDownId) return;
      if (!isPulling) return;

      try {
        if (pointerDownId !== null) canvas.releasePointerCapture(pointerDownId);
      } catch (e) {}
      pointerDownId = null;

      if (isCancelZone || power01 <= 0.01) {
        isPulling = false;
        isCancelZone = false;
        pullDistance = 0;
        power01 = 0;
        pullStartTable = null;
        updatePowerHud();
        canvas.style.cursor = 'crosshair';
        return;
      }

      // Slight smooth power curve for delicate slow safeties AND explosive max break shots
      var easedPower = Math.pow(power01, 1.25);
      var speed = C.MIN_SHOT_SPEED + easedPower * (C.MAX_SHOT_SPEED - C.MIN_SHOT_SPEED);
      var dx = Math.cos(aimAngle);
      var dy = Math.sin(aimAngle);
      executeShot(dx, dy, speed, power01);
      canvas.style.cursor = 'default';
    }

    function onContextMenu(ev) {
      ev.preventDefault();
      if (isPulling) cancelPull();
    }

    function onKeyDown(ev) {
      if (ev.key === 'Escape' && isPulling) {
        cancelPull();
      } else if (ev.key === 'a' || ev.key === 'A') {
        showAimLines = !showAimLines;
        updateScoreboard();
      } else if (ev.key === 'm' || ev.key === 'M') {
        audio.toggleMute();
        updateScoreboard();
      }
    }

    // Bind canvas & window listeners
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', handleResize);

    // Bind toolbar buttons
    if (elBtnPvp) {
      elBtnPvp.addEventListener('click', function () {
        audio.unlock();
        if (state.mode !== 'pvp') {
          resetGame('pvp');
        }
      });
    }
    if (elBtnAi) {
      elBtnAi.addEventListener('click', function () {
        audio.unlock();
        if (state.mode !== 'ai') {
          resetGame('ai');
        }
      });
    }
    if (elBtnAim) {
      elBtnAim.addEventListener('click', function () {
        audio.unlock();
        showAimLines = !showAimLines;
        updateScoreboard();
      });
    }
    if (elBtnMute) {
      elBtnMute.addEventListener('click', function () {
        audio.unlock();
        audio.toggleMute();
        updateScoreboard();
      });
    }
    if (elBtnRestart) {
      elBtnRestart.addEventListener('click', function () {
        audio.unlock();
        resetGame(state.mode);
      });
    }
    if (elBtnRematch) {
      elBtnRematch.addEventListener('click', function () {
        audio.unlock();
        resetGame(state.mode);
      });
    }
    if (elBtnModalSwitch) {
      elBtnModalSwitch.addEventListener('click', function () {
        audio.unlock();
        resetGame(state.mode === 'ai' ? 'pvp' : 'ai');
      });
    }

    // Main simulation & rendering loop
    function frame(ts) {
      if (!lastFrameTs) lastFrameTs = ts;
      var dt = Math.min(0.04, Math.max(0.001, (ts - lastFrameTs) / 1000));
      lastFrameTs = ts;
      totalTime += dt;

      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) hideToast();
      }

      // Cue strike follow-through animation
      if (cueStrikeAnim.active) {
        cueStrikeAnim.elapsed += dt;
        var strikeTime = 0.065;
        if (!cueStrikeAnim.fired) {
          var tHit = Math.min(1, cueStrikeAnim.elapsed / strikeTime);
          pullDistance = cueStrikeAnim.startPull * (1 - tHit * tHit);
          if (tHit >= 1) {
            cueStrikeAnim.fired = true;
            pullDistance = 0;
            finishCueStrikeFire();
          }
        } else {
          var tFollow = Math.min(1, (cueStrikeAnim.elapsed - strikeTime) / 0.09);
          cueStrikeAnim.offset = Math.sin(tFollow * Math.PI) * 18 * (0.45 + 0.55 * cueStrikeAnim.pendingPower);
          if (tFollow >= 1) {
            cueStrikeAnim.active = false;
            cueStrikeAnim.offset = 0;
          }
        }
      }

      // Step physics
      if (shotInProgress) {
        var tickEvents = [];
        P.step(balls, dt, { events: tickEvents, substeps: C.SUBSTEPS });
        if (tickEvents.length > 0) {
          for (var i = 0; i < tickEvents.length; i++) {
            shotEvents.push(tickEvents[i]);
            var ev = tickEvents[i];
            if (ev.type === 'ballHit' && ev.speed > 180) {
              var intensity = Math.min(1, ev.speed / 950);
              spawnParticles(ev.x, ev.y, 2 + Math.round(intensity * 4), 'rgba(255, 248, 224, 0.78)', 25, 90 * intensity + 30, 1.0, 2.2, 0.24);
            }
          }
          audio.playEvents(tickEvents);
        }

        if (P.areBallsStationary(balls, true)) {
          onShotSettled();
        }
      } else {
        // Handle AI choreography when balls are completely stationary
        if (state.players[state.currentPlayer].isAI && !state.gameOver && !cueStrikeAnim.active) {
          if (!aiTurn.active) maybeStartAiTurn();
          updateAiTurn(dt);
        }
      }

      updateParticles(dt);

      // Compute prediction & cue visibility
      var allStill = !shotInProgress && P.areBallsStationary(balls, true);
      var cue = P.getCueBall(balls);
      var cueAvailable = Boolean(cue && !cue.pocketed && !cue.sinking);
      var showCue = allStill && cueAvailable && !state.ballInHand && !state.gameOver && (!cueStrikeAnim.active || !cueStrikeAnim.fired || cueStrikeAnim.offset > 0.5);
      // During follow-through keep cue briefly visible, hide as soon as balls are rolling past follow-through
      if (shotInProgress && !(cueStrikeAnim.active && cueStrikeAnim.fired)) {
        showCue = false;
      }

      var aimPrediction = null;
      if (showCue && cueAvailable) {
        aimPrediction = A.predictShot(balls, Math.cos(aimAngle), Math.sin(aimAngle), legalChecker);
      }

      renderer.render({
        balls: balls,
        state: state,
        aimAngle: aimAngle,
        aimPrediction: aimPrediction,
        showAimLines: showAimLines && !state.ballInHand,
        showCue: showCue,
        pullDistance: pullDistance,
        power01: power01,
        isPulling: isPulling || (aiTurn.active && aiTurn.phase === 'pulling'),
        isCancelZone: isCancelZone,
        cueStrikeOffset: cueStrikeAnim.active ? cueStrikeAnim.offset : 0,
        isBallInHand: state.ballInHand && !state.gameOver && allStill && isHumanTurn(),
        bihPreview: bihPreview,
        legalChecker: legalChecker,
        particles: particles,
        time: totalTime
      });

      rafId = window.requestAnimationFrame(frame);
    }

    // Expose clean API for debugging & automated E2E verification
    global.ProPoolApp = {
      getState: function () { return state; },
      getBalls: function () { return balls; },
      getLayout: function () { return renderer.getLayout(); },
      getCanvas: function () { return canvas; },
      isAimLinesOn: function () { return showAimLines; },
      setAimLines: function (v) { showAimLines = Boolean(v); updateScoreboard(); },
      setAimAngle: function (rad) { aimAngle = rad; },
      getAimAngle: function () { return aimAngle; },
      isPulling: function () { return isPulling; },
      getPower01: function () { return power01; },
      isShotInProgress: function () { return shotInProgress; },
      reset: function (mode) { resetGame(mode); },
      shoot: function (dirX, dirY, speed) {
        var p01 = Math.max(0, Math.min(1, (speed - C.MIN_SHOT_SPEED) / (C.MAX_SHOT_SPEED - C.MIN_SHOT_SPEED)));
        return executeShot(dirX, dirY, speed, p01);
      },
      placeCueBall: function (x, y) {
        if (!state.ballInHand) return false;
        if (!P.isValidCuePlacement(balls, x, y, state.kitchenOnly)) return false;
        ensureCueBallReadyForBallInHand();
        var cue = P.getCueBall(balls);
        cue.x = x;
        cue.y = y;
        state.ballInHand = false;
        state.kitchenOnly = false;
        bihPreview = null;
        updateScoreboard();
        return true;
      },
      getPreview: function () {
        return A.predictShot(balls, Math.cos(aimAngle), Math.sin(aimAngle), legalChecker);
      },
      forceCueStateForTest: function (setupFn) {
        aiTurn.active = false;
        shotInProgress = false;
        cueStrikeAnim.active = false;
        setupFn({ balls: balls, state: state, rules: R, physics: P, constants: C });
        updateScoreboard();
        if (state.ballInHand) {
          hideToast();
          ensureCueBallReadyForBallInHand();
          var cue = P.getCueBall(balls);
          bihPreview = {
            x: cue.x,
            y: cue.y,
            valid: P.isValidCuePlacement(balls, cue.x, cue.y, state.kitchenOnly),
            kitchenOnly: state.kitchenOnly
          };
        }
        if (state.gameOver) showWinModal();
        else hideWinModal();
      },
      tableToClient: function (tx, ty) {
        var rect = canvas.getBoundingClientRect();
        var lay = renderer.getLayout();
        return {
          x: rect.left + lay.tableLeft + tx * lay.scale,
          y: rect.top + lay.tableTop + ty * lay.scale
        };
      }
    };

    // Initial boot
    handleResize();
    updateScoreboard();
    showToast('挑战 AI 开始 · 按住左键向后拖拽拉杆蓄力', 'info', 3.0);
    rafId = window.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
