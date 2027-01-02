// ============================================================================
// Pro 8-Ball Pool — Main Entry Point & Full Game Coordinator
// ============================================================================

function initGame() {
  const canvas = document.getElementById('poolCanvas');
  const renderer = new PoolRenderer(canvas);
  const physics = new PoolPhysics();
  const rules = new PoolRulesEngine();
  const ai = new PoolAI();
  const audio = new PoolAudioEngine();

  let balls = createRackBalls();

  const state = {
    mode: 'pvp',          // 'pvp' | 'ai'
    phase: 'aiming',      // 'aiming' | 'shooting' | 'ball_in_hand' | 'ai_thinking' | 'ai_aiming' | 'game_over'
    assistEnabled: true,
    soundEnabled: true,
    pocketedOrder: [],
    lastCancelCount: 0,
    shotCount: 0,
    lastShotResult: null,
    fastAI: false,
  };

  let shotTracker = null;
  let pendingAIBallInHand = false;

  // AI turn animation state
  const aiAnim = {
    timer: 0,
    thinkDuration: 0.42,
    aimDuration: 0.50,
    pullDuration: 0.42,
    startAngle: 0,
    plan: null,
    cueState: {
      angle: 0,
      power: 0,
      isDragging: false,
      showCue: false,
      strikeAnim: 0,
      lastStrikePower: 0,
    },
  };

  function unlockAudioOnce() {
    audio.unlock();
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('mousedown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  // --------------------------------------------------------------------------
  // HUD Controller
  // --------------------------------------------------------------------------
  const hud = new PoolHUD({
    onModeChange: (nextMode) => {
      switchMode(nextMode);
    },
    onToggleAssist: () => {
      toggleAssist();
    },
    onToggleSound: () => {
      toggleSound();
    },
    onRestart: () => {
      resetMatch(state.mode);
    },
  });

  function syncHUD() {
    hud.render(rules.getSnapshot(), balls, state.pocketedOrder, {
      assistEnabled: state.assistEnabled,
      soundEnabled: state.soundEnabled,
      phase: state.phase,
    });
  }

  function toggleAssist() {
    state.assistEnabled = !state.assistEnabled;
    syncHUD();
    hud.showToast(
      state.assistEnabled ? '瞄准预测辅助线已开启' : '硬核盲打模式（辅助线已隐藏）',
      false,
      1800
    );
  }

  function toggleSound() {
    state.soundEnabled = audio.toggle();
    if (state.soundEnabled) audio.unlock();
    syncHUD();
    hud.showToast(state.soundEnabled ? '拟真音效已开启' : '音效已静音', false, 1500);
  }

  function switchMode(nextMode) {
    const targetMode = nextMode === 'ai' ? 'ai' : 'pvp';
    state.mode = targetMode;
    resetMatch(targetMode);
    hud.showToast(
      targetMode === 'ai'
        ? '已切换至挑战 AI 模式 · 玩家 1 先手开球'
        : '已切换至本地双人对战 · 玩家 1 先手开球',
      false,
      2400
    );
  }

  // --------------------------------------------------------------------------
  // Ball-in-Hand & Turn Transition Helpers
  // --------------------------------------------------------------------------
  function enterHumanBallInHand(initialX, initialY) {
    const cue = balls[0];
    const startX = initialX !== undefined ? initialX : TABLE.HEAD_SPOT.x;
    const startY = initialY !== undefined ? initialY : TABLE.HEAD_SPOT.y;
    const validSpot = physics.findNearestValidCuePosition(balls, startX, startY);

    // Hide cue ball on felt while player freely drags placement ghost
    if (cue) {
      cue.state = 'pocketed';
      cue.vx = 0;
      cue.vy = 0;
      cue.scale = 0;
    }

    state.phase = 'ball_in_hand';
    input.cancelDrag(false);
    input.ballInHandState.active = true;
    input.ballInHandState.x = validSpot.x;
    input.ballInHandState.y = validSpot.y;
    input.ballInHandState.valid = true;
    syncHUD();
  }

  function startAITurn(withBallInHand) {
    pendingAIBallInHand = Boolean(withBallInHand);
    state.phase = 'ai_thinking';
    aiAnim.timer = 0;
    aiAnim.plan = null;
    aiAnim.cueState.showCue = false;
    aiAnim.cueState.power = 0;
    aiAnim.cueState.isDragging = false;
    aiAnim.cueState.strikeAnim = 0;
    input.cancelDrag(false);
    hud.setPower(0);
    syncHUD();
  }

  function shortestAngleDiff(from, to) {
    let diff = (to - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  // --------------------------------------------------------------------------
  // Shot Execution & Post-Shot 8-Ball Rule Evaluation
  // --------------------------------------------------------------------------
  function executeShot(angle, power) {
    const cue = balls[0];
    if (!cue || cue.state !== 'active') return;
    const clampedPower = Math.max(0.04, Math.min(1, power));
    const curved = Math.pow(clampedPower, 1.15);
    const speed =
      PHYSICS_CONFIG.MIN_SHOT_SPEED +
      curved * (PHYSICS_CONFIG.MAX_BALL_SPEED - PHYSICS_CONFIG.MIN_SHOT_SPEED);

    shotTracker = rules.createShotTracker(balls);
    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;

    audio.playCueStrike(clampedPower);
    state.phase = 'shooting';
    state.shotCount += 1;
    hud.setPower(0);
    syncHUD();
  }

  function finalizeShot() {
    if (!shotTracker) {
      state.phase = 'aiming';
      syncHUD();
      return;
    }

    const result = rules.evaluateShot(balls, shotTracker);
    state.lastShotResult = result;
    shotTracker = null;

    if (result.outcome === 'game_over') {
      state.phase = 'game_over';
      input.cancelDrag(false);
      aiAnim.cueState.showCue = false;
      const winnerObj = rules.getPlayer(result.winner);
      const winnerName = winnerObj ? winnerObj.name : '获胜者';
      if (result.foul) {
        audio.playFoul();
      } else {
        audio.playVictory();
      }
      hud.showToast(result.message, result.foul, 0);
      hud.showGameOver(`${winnerName} 获胜！`, result.winReason);
      syncHUD();
      return;
    }

    if (result.outcome === 'foul') {
      audio.playFoul();
      hud.showToast(result.message, true, 0);
      if (rules.isCurrentPlayerAI()) {
        startAITurn(true);
      } else {
        const cue = balls[0];
        const refX = cue && cue.state === 'active' ? cue.x : TABLE.HEAD_SPOT.x;
        const refY = cue && cue.state === 'active' ? cue.y : TABLE.HEAD_SPOT.y;
        enterHumanBallInHand(refX, refY);
      }
      return;
    }

    // Legal 'continue' or 'switch'
    hud.showToast(result.message, false, 2600);
    if (rules.isCurrentPlayerAI()) {
      startAITurn(false);
    } else {
      state.phase = 'aiming';
      input.resetForTurn();
      syncHUD();
    }
  }

  // --------------------------------------------------------------------------
  // Input Controller (Human Aiming, Pullback Charging, Cancel & Ball-in-Hand)
  // --------------------------------------------------------------------------
  const input = new PoolInputController(canvas, {
    getCueBall: () => balls[0],
    getPhase: () => state.phase,
    isHumanTurn: () => !rules.isCurrentPlayerAI(),
    isValidCuePosition: (x, y) => physics.isValidCuePosition(balls, x, y),
    onShoot: (angle, power) => {
      audio.unlock();
      executeShot(angle, power);
    },
    onCancelShot: () => {
      state.lastCancelCount += 1;
      hud.showToast('已取消击球', false, 1200);
    },
    onPlaceCueBall: (x, y) => {
      audio.unlock();
      const cue = balls[0];
      if (!cue) return;
      cue.x = x;
      cue.y = y;
      cue.vx = 0;
      cue.vy = 0;
      cue.scale = 1;
      cue.state = 'active';
      cue.pocketId = null;
      cue.pocketProgress = 0;
      state.phase = 'aiming';
      hud.showToast(`${rules.getCurrentPlayer().name} 已摆放自由球，请瞄准击球`, false, 1800);
      syncHUD();
    },
    onToggleAssist: toggleAssist,
  });

  // --------------------------------------------------------------------------
  // Reset / New Match
  // --------------------------------------------------------------------------
  function resetMatch(mode, rng) {
    const resolvedMode = mode !== undefined ? mode : state.mode;
    state.mode = resolvedMode === 'ai' ? 'ai' : 'pvp';
    rules.reset(state.mode);
    balls = createRackBalls(rng);
    state.phase = 'aiming';
    state.pocketedOrder = [];
    state.shotCount = 0;
    state.lastShotResult = null;
    shotTracker = null;
    pendingAIBallInHand = false;
    aiAnim.plan = null;
    aiAnim.cueState.showCue = false;
    aiAnim.cueState.power = 0;
    aiAnim.cueState.strikeAnim = 0;
    physics.accumulator = 0;
    hud.hideGameOver();
    hud.setPower(0);
    input.resetForTurn();
    input.update(0);
    syncHUD();
    hud.showToast('开球回合 · 玩家 1 (P1) 请瞄准击球', false, 2400);
    renderFrame();
  }

  // --------------------------------------------------------------------------
  // AI Frame Update (Smooth Thinking -> Cue Aim -> Pullback -> Strike)
  // --------------------------------------------------------------------------
  function updateAI(dt) {
    const speedMul = state.fastAI ? 6 : 1;

    if (state.phase === 'ai_thinking') {
      aiAnim.timer += dt * speedMul;
      if (aiAnim.timer >= aiAnim.thinkDuration) {
        const legalIds = rules.getLegalTargetIds(balls, rules.currentPlayer);

        // If AI received Ball-in-Hand, place cue ball intelligently first
        if (pendingAIBallInHand) {
          const pos = ai.chooseBallInHandPosition(balls, legalIds, physics);
          const cue = balls[0];
          cue.x = pos.x;
          cue.y = pos.y;
          cue.vx = 0;
          cue.vy = 0;
          cue.scale = 1;
          cue.state = 'active';
          cue.pocketId = null;
          cue.pocketProgress = 0;
          pendingAIBallInHand = false;
          hud.showToast('AI 大师已摆放自由球，正在瞄准...', false, 1600);
        }

        const plan = ai.computeShot(balls, legalIds, rules.isBreakShot, {
          deterministic: state.fastAI,
        });
        aiAnim.plan = plan;
        aiAnim.startAngle = aiAnim.cueState.angle || 0;
        aiAnim.timer = 0;
        aiAnim.cueState.showCue = true;
        aiAnim.cueState.power = 0;
        aiAnim.cueState.isDragging = false;
        aiAnim.cueState.strikeAnim = 0;
        state.phase = 'ai_aiming';
        syncHUD();
      }
      return;
    }

    if (state.phase === 'ai_aiming' && aiAnim.plan) {
      aiAnim.timer += dt * speedMul;
      const aimDur = aiAnim.aimDuration;
      const pullDur = aiAnim.pullDuration;

      if (aiAnim.timer <= aimDur) {
        // Phase A: smoothly sweep cue angle onto target line
        const t = Math.min(1, aiAnim.timer / aimDur);
        const ease = 1 - Math.pow(1 - t, 3);
        const diff = shortestAngleDiff(aiAnim.startAngle, aiAnim.plan.angle);
        aiAnim.cueState.angle = aiAnim.startAngle + diff * ease;
        aiAnim.cueState.power = 0;
        aiAnim.cueState.isDragging = false;
        hud.setPower(0);
      } else if (aiAnim.timer <= aimDur + pullDur) {
        // Phase B: smoothly pull cue stick backward and charge power gauge
        const t = Math.min(1, (aiAnim.timer - aimDur) / pullDur);
        const ease = t * t * (3 - 2 * t);
        aiAnim.cueState.angle = aiAnim.plan.angle;
        aiAnim.cueState.power = aiAnim.plan.power * ease;
        aiAnim.cueState.isDragging = true;
        hud.setPower(aiAnim.cueState.power);
      } else {
        // Phase C: strike!
        const firedAngle = aiAnim.plan.angle;
        const firedPower = aiAnim.plan.power;
        aiAnim.cueState.angle = firedAngle;
        aiAnim.cueState.lastStrikePower = firedPower;
        aiAnim.cueState.strikeAnim = 1.0;
        aiAnim.cueState.power = 0;
        aiAnim.cueState.isDragging = false;
        aiAnim.plan = null;
        executeShot(firedAngle, firedPower);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Prediction & Rendering
  // --------------------------------------------------------------------------
  function getCurrentPrediction() {
    if (state.phase === 'aiming' && !rules.isCurrentPlayerAI()) {
      const cue = balls[0];
      if (!cue || cue.state !== 'active') return null;
      const legalIds = rules.getLegalTargetIds(balls, rules.currentPlayer);
      return computeShotPrediction(balls, input.aimState.angle, legalIds);
    }
    if (state.phase === 'ai_aiming') {
      const cue = balls[0];
      if (!cue || cue.state !== 'active') return null;
      const legalIds = rules.getLegalTargetIds(balls, rules.currentPlayer);
      return computeShotPrediction(balls, aiAnim.cueState.angle, legalIds);
    }
    return null;
  }

  function renderFrame() {
    const activeCueState =
      state.phase === 'ai_aiming' || aiAnim.cueState.strikeAnim > 0
        ? aiAnim.cueState
        : input.aimState;

    const prediction = state.assistEnabled ? getCurrentPrediction() : null;

    renderer.render(balls, {
      aimState: activeCueState,
      prediction,
      assistEnabled: state.assistEnabled,
      ballInHand: state.phase === 'ball_in_hand' ? input.ballInHandState : null,
    });
  }

  // --------------------------------------------------------------------------
  // Main 60FPS Game Loop
  // --------------------------------------------------------------------------
  resetMatch('pvp');

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Decay AI strike follow-through animation if active
    if (aiAnim.cueState.strikeAnim > 0) {
      aiAnim.cueState.strikeAnim = Math.max(0, aiAnim.cueState.strikeAnim - dt / 0.11);
      if (aiAnim.cueState.strikeAnim === 0 && state.phase !== 'ai_aiming') {
        aiAnim.cueState.showCue = false;
      }
    }

    if (state.phase === 'shooting') {
      const events = physics.stepFrame(balls, dt, shotTracker);
      audio.playPhysicsEvents(events);

      if (events.pocketEvents.length > 0) {
        let added = false;
        for (let i = 0; i < events.pocketEvents.length; i++) {
          const bid = events.pocketEvents[i].ballId;
          if (bid !== 0 && !state.pocketedOrder.includes(bid)) {
            state.pocketedOrder.push(bid);
            added = true;
          }
        }
        if (added) syncHUD();
      }

      if (!physics.isAnyBallMoving(balls)) {
        finalizeShot();
      }
    } else if (state.phase === 'ai_thinking' || state.phase === 'ai_aiming') {
      updateAI(dt);
    }

    input.update(dt);
    renderFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Clean namespace for deterministic tests & inspection
  window.Pro8Ball = {
    TABLE,
    PHYSICS_CONFIG,
    BALL_SPECS,
    createRackBalls,
    createBall,
    computeShotPrediction,
    raycastCircleSweep,
    physics,
    renderer,
    input,
    rules,
    ai,
    audio,
    hud,
    getBalls: () => balls,
    setBalls: (nextBalls) => {
      balls = nextBalls;
      syncHUD();
    },
    getState: () => state,
    getPrediction: () => getCurrentPrediction(),
    toggleAssist,
    toggleSound,
    switchMode,
    executeShot,
    resetRack: (rng) => resetMatch(state.mode, rng),
    resetMatch,
    enterHumanBallInHand,
    startAITurn,
    finalizeShot,
    syncHUD,
    renderNow: () => {
      input.update(0);
      syncHUD();
      renderFrame();
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGame);
} else {
  initGame();
}
