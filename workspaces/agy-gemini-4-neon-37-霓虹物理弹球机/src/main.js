/**
 * CyberPinball — Main Application Loop, Keyboard/Multi-Touch Input & Arcade HUD
 * Connects CyberPhysics, CyberTable, CyberRules, CyberAudio, and CyberRenderer
 * into a cohesive, responsive 60fps arcade pinball cabinet experience.
 */
(function (root) {
  'use strict';

  function formatScore(n) {
    const val = Math.max(0, Math.floor(Number(n) || 0));
    return val.toLocaleString('en-US');
  }

  function initCyberPinball() {
    const P = root.CyberPhysics;
    const T = root.CyberTable;
    const R = root.CyberRules;
    const A = root.CyberAudio;
    const V = root.CyberRenderer;

    const canvas = document.getElementById('pinball-canvas');
    if (!canvas || !P || !T || !R || !A || !V) {
      throw new Error('CyberPinball initialization failed: missing required module or canvas.');
    }

    // Core subsystems
    const audio = new A.SoundEngine();
    const renderer = new V.NeonRenderer(canvas);
    const world = new P.PhysicsWorld();
    const table = T.buildTable(world);

    // DOM HUD references
    const els = {
      score: document.getElementById('hud-score'),
      highScore: document.getElementById('hud-highscore'),
      newRecordBadge: document.getElementById('hud-new-record'),
      multiplier: document.getElementById('hud-multiplier'),
      combo: document.getElementById('hud-combo'),
      comboFill: document.getElementById('hud-combo-fill'),
      ballsText: document.getElementById('hud-balls-text'),
      ballOrbs: document.querySelectorAll('.ball-orb'),
      dropPips: document.querySelectorAll('.lock-pip'),
      multiballStatus: document.getElementById('hud-multiball-status'),
      // Mobile compact HUD mirrors
      mScore: document.getElementById('m-score'),
      mHighScore: document.getElementById('m-highscore'),
      mMult: document.getElementById('m-mult'),
      mBalls: document.getElementById('m-balls'),
      // Overlays
      startOverlay: document.getElementById('start-overlay'),
      gameoverOverlay: document.getElementById('gameover-overlay'),
      goScore: document.getElementById('go-score'),
      goHighScore: document.getElementById('go-highscore'),
      goNewRecord: document.getElementById('go-new-record'),
      goMaxCombo: document.getElementById('go-max-combo'),
      goBumpers: document.getElementById('go-bumpers'),
      goMultiballs: document.getElementById('go-multiballs'),
      // Controls & Buttons
      btnStart: document.getElementById('btn-start'),
      btnRestartOverlay: document.getElementById('btn-restart-overlay'),
      btnMute: document.getElementById('btn-mute'),
      btnMuteMobile: document.getElementById('btn-mute-mobile'),
      btnNudge: document.getElementById('btn-nudge'),
      btnRestart: document.getElementById('btn-restart'),
      touchLeft: document.getElementById('touch-left'),
      touchRight: document.getElementById('touch-right'),
      touchLaunch: document.getElementById('touch-launch'),
      touchNudge: document.getElementById('touch-nudge'),
      cabinetFrame: document.getElementById('cabinet-frame'),
      stageWrap: document.getElementById('stage-wrap'),
    };

    const engine = new R.GameEngine(world, table, {
      onAudio: function (cue, payload) {
        audio.play(cue, payload);
      },
      onEffect: function (fx) {
        renderer.triggerEffect(fx);
      },
      onStateChange: function (nextState) {
        syncOverlays(nextState);
        syncHUD(true);
      },
    });

    // Input tracking sets (prevents multi-key release conflicts)
    const leftSources = new Set();
    const rightSources = new Set();
    const plungerSources = new Set();
    const activeCanvasPointers = new Map(); // pointerId -> 'left' | 'right'

    function updateFlipperInputs() {
      engine.setFlipper('left', leftSources.size > 0);
      engine.setFlipper('right', rightSources.size > 0);
      if (els.touchLeft) els.touchLeft.classList.toggle('active', leftSources.size > 0);
      if (els.touchRight) els.touchRight.classList.toggle('active', rightSources.size > 0);
    }

    function updatePlungerInputs() {
      const holding = plungerSources.size > 0;
      engine.setPlungerHold(holding);
      if (els.touchLaunch) els.touchLaunch.classList.toggle('active', holding);
    }

    function releaseAllInputs() {
      leftSources.clear();
      rightSources.clear();
      plungerSources.clear();
      activeCanvasPointers.clear();
      updateFlipperInputs();
      updatePlungerInputs();
    }

    function unlockAudioSafe() {
      audio.unlock();
    }

    function blurFocusedButton() {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    }

    function startNewGame() {
      blurFocusedButton();
      unlockAudioSafe();
      releaseAllInputs();
      renderer.clearEffects();
      engine.startGame();
      syncOverlays(engine.state);
      syncHUD(true);
    }

    function syncMuteUI() {
      const muted = audio.isMuted();
      const label = muted ? '🔇 静音' : '🔊 音效开';
      if (els.btnMute) {
        els.btnMute.textContent = label;
        els.btnMute.setAttribute('aria-pressed', String(muted));
        els.btnMute.classList.toggle('is-muted', muted);
      }
      if (els.btnMuteMobile) {
        els.btnMuteMobile.textContent = muted ? '🔇' : '🔊';
        els.btnMuteMobile.setAttribute('aria-pressed', String(muted));
      }
    }

    function syncOverlays(state) {
      if (els.startOverlay) {
        els.startOverlay.classList.toggle('visible', state === R.STATE.ATTRACT);
      }
      if (els.gameoverOverlay) {
        const isOver = state === R.STATE.GAME_OVER;
        els.gameoverOverlay.classList.toggle('visible', isOver);
        if (isOver) {
          if (els.goScore) els.goScore.textContent = formatScore(engine.score);
          if (els.goHighScore) els.goHighScore.textContent = formatScore(engine.highScore);
          if (els.goNewRecord) els.goNewRecord.classList.toggle('visible', !!engine.isNewHighScore);
          if (els.goMaxCombo) els.goMaxCombo.textContent = engine.maxCombo + 'x';
          if (els.goBumpers) els.goBumpers.textContent = String(engine.stats.bumperHits || 0);
          if (els.goMultiballs) els.goMultiballs.textContent = String(engine.multiballCount || 0);
        }
      }
    }

    let lastHudSignature = '';
    function syncHUD(force) {
      let droppedCount = 0;
      for (let i = 0; i < table.dropTargets.length; i++) {
        if (table.dropTargets[i].dropped) droppedCount++;
      }
      const comboPct = engine.combo > 0
        ? Math.max(0, Math.min(100, Math.round((engine.comboTimer / R.COMBO_WINDOW) * 100)))
        : 0;
      const canLaunch =
        engine.state === R.STATE.READY_TO_LAUNCH ||
        world.balls.some(function (b) { return b.active && b.x > 425 && b.y > 500; });

      const sig = [
        engine.score,
        engine.highScore,
        engine.isNewHighScore ? 1 : 0,
        engine.multiplier,
        engine.combo,
        comboPct,
        engine.ballsLeft,
        engine.currentBallNumber,
        droppedCount,
        engine.multiballActive ? 1 : 0,
        canLaunch ? 1 : 0,
        engine.tilted ? 1 : 0,
      ].join('|');

      if (!force && sig === lastHudSignature) return;
      lastHudSignature = sig;

      const scoreStr = formatScore(engine.score);
      const hiStr = formatScore(engine.highScore);

      if (els.score) els.score.textContent = scoreStr;
      if (els.highScore) els.highScore.textContent = hiStr;
      if (els.newRecordBadge) els.newRecordBadge.classList.toggle('visible', !!engine.isNewHighScore);
      if (els.multiplier) {
        els.multiplier.textContent = engine.multiplier + 'X';
        els.multiplier.classList.toggle('boosted', engine.multiplier > 1);
      }
      if (els.combo) {
        els.combo.textContent = engine.combo > 0 ? (engine.combo + 'X') : '0';
        els.combo.classList.toggle('hot', engine.combo >= 3);
      }
      if (els.comboFill) {
        els.comboFill.style.width = comboPct + '%';
      }
      if (els.ballsText) {
        els.ballsText.textContent = engine.ballsLeft > 0
          ? ('BALL ' + Math.min(R.INITIAL_BALLS, engine.currentBallNumber) + '/' + R.INITIAL_BALLS)
          : 'GAME OVER';
      }
      if (els.ballOrbs) {
        for (let i = 0; i < els.ballOrbs.length; i++) {
          els.ballOrbs[i].classList.toggle('active', i < engine.ballsLeft);
        }
      }
      if (els.dropPips) {
        for (let i = 0; i < els.dropPips.length; i++) {
          els.dropPips[i].classList.toggle('lit', engine.multiballActive || i < droppedCount);
        }
      }
      if (els.multiballStatus) {
        if (engine.multiballActive) {
          els.multiballStatus.textContent = 'MULTIBALL ACTIVE!!';
          els.multiballStatus.classList.add('active');
        } else {
          els.multiballStatus.textContent = 'LOCK ' + droppedCount + '/4 靶牌解锁双球';
          els.multiballStatus.classList.remove('active');
        }
      }

      // Mobile compact HUD
      if (els.mScore) els.mScore.textContent = scoreStr;
      if (els.mHighScore) els.mHighScore.textContent = hiStr;
      if (els.mMult) els.mMult.textContent = engine.multiplier + 'X';
      if (els.mBalls) els.mBalls.textContent = String(engine.ballsLeft);

      if (els.touchLaunch) {
        els.touchLaunch.classList.toggle('ready', canLaunch);
      }
      if (els.cabinetFrame) {
        els.cabinetFrame.classList.toggle('multiball-glow', !!engine.multiballActive);
        els.cabinetFrame.classList.toggle('tilted', !!engine.tilted);
      }
    }

    // -------------------------------------------------------------------------
    // Keyboard Controls
    // -------------------------------------------------------------------------
    function isLeftKey(e) {
      return e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'ShiftLeft' || e.key === 'a' || e.key === 'A';
    }
    function isRightKey(e) {
      return e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'ShiftRight' || e.key === 'd' || e.key === 'D';
    }
    function isPlungerKey(e) {
      return e.code === 'Space' || e.code === 'ArrowDown' || e.key === ' ';
    }

    window.addEventListener('keydown', function (e) {
      unlockAudioSafe();
      const preventCodes = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'];
      if (preventCodes.indexOf(e.code) !== -1) {
        e.preventDefault();
      }

      // Start or Restart from overlays via Enter / Space
      if (engine.state === R.STATE.ATTRACT || engine.state === R.STATE.GAME_OVER) {
        if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
          startNewGame();
          return;
        }
      }

      if (isLeftKey(e)) {
        leftSources.add('key:' + e.code);
        updateFlipperInputs();
        return;
      }
      if (isRightKey(e)) {
        rightSources.add('key:' + e.code);
        updateFlipperInputs();
        return;
      }
      if (isPlungerKey(e)) {
        plungerSources.add('key:' + e.code);
        updatePlungerInputs();
        return;
      }

      if (!e.repeat) {
        if (e.code === 'KeyZ' || e.code === 'KeyX' || e.code === 'ArrowUp') {
          const dir = e.code === 'KeyZ' ? -1 : (e.code === 'KeyX' ? 1 : 0);
          engine.nudge(dir);
        } else if (e.code === 'KeyM') {
          audio.toggleMute();
          syncMuteUI();
        } else if (e.code === 'KeyR') {
          startNewGame();
        }
      }
    });

    window.addEventListener('keyup', function (e) {
      if (isLeftKey(e)) {
        leftSources.delete('key:' + e.code);
        updateFlipperInputs();
      }
      if (isRightKey(e)) {
        rightSources.delete('key:' + e.code);
        updateFlipperInputs();
      }
      if (isPlungerKey(e)) {
        plungerSources.delete('key:' + e.code);
        updatePlungerInputs();
      }
    });

    window.addEventListener('blur', releaseAllInputs);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) releaseAllInputs();
    });

    // -------------------------------------------------------------------------
    // Half-Screen Touch / Pointer Controls on Canvas (supports multi-touch!)
    // -------------------------------------------------------------------------
    function bindCanvasHalfTouch() {
      const target = els.stageWrap || canvas;

      function getSideFromClientX(clientX) {
        const rect = target.getBoundingClientRect();
        const mid = rect.left + rect.width * 0.5;
        return clientX < mid ? 'left' : 'right';
      }

      function onPointerDown(e) {
        if (engine.state === R.STATE.ATTRACT || engine.state === R.STATE.GAME_OVER) return;
        // Ignore clicks on overlay buttons inside stageWrap
        if (e.target && e.target.closest && e.target.closest('button')) return;
        unlockAudioSafe();

        // If ball is waiting in plunger lane and user touches right plunger lane directly on canvas, charge plunger!
        const rect = canvas.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / (rect.width || 1);
        const relY = (e.clientY - rect.top) / (rect.height || 1);
        const ballWaiting = engine.state === R.STATE.READY_TO_LAUNCH;
        if (ballWaiting && relX > 0.84 && relY > 0.55) {
          activeCanvasPointers.set(e.pointerId, 'plunger');
          plungerSources.add('ptr:' + e.pointerId);
          updatePlungerInputs();
          if (target.setPointerCapture) {
            try { target.setPointerCapture(e.pointerId); } catch (_err) {}
          }
          return;
        }

        const side = getSideFromClientX(e.clientX);
        activeCanvasPointers.set(e.pointerId, side);
        if (side === 'left') {
          leftSources.add('ptr:' + e.pointerId);
        } else {
          rightSources.add('ptr:' + e.pointerId);
        }
        updateFlipperInputs();
        if (target.setPointerCapture) {
          try { target.setPointerCapture(e.pointerId); } catch (_err) {}
        }
      }

      function onPointerUp(e) {
        const kind = activeCanvasPointers.get(e.pointerId);
        if (!kind) return;
        activeCanvasPointers.delete(e.pointerId);
        if (kind === 'left') {
          leftSources.delete('ptr:' + e.pointerId);
          updateFlipperInputs();
        } else if (kind === 'right') {
          rightSources.delete('ptr:' + e.pointerId);
          updateFlipperInputs();
        } else if (kind === 'plunger') {
          plungerSources.delete('ptr:' + e.pointerId);
          updatePlungerInputs();
        }
      }

      target.addEventListener('pointerdown', onPointerDown);
      target.addEventListener('pointerup', onPointerUp);
      target.addEventListener('pointercancel', onPointerUp);
      target.addEventListener('lostpointercapture', onPointerUp);
    }

    bindCanvasHalfTouch();

    // Dedicated Touch Bar & Side Panel Button Bindings
    function bindHoldButton(btn, sourceSet, onChange) {
      if (!btn) return;
      const key = 'btn:' + btn.id;
      function down(e) {
        e.preventDefault();
        unlockAudioSafe();
        sourceSet.add(key);
        onChange();
      }
      function up(e) {
        if (e) e.preventDefault();
        sourceSet.delete(key);
        onChange();
      }
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    }

    bindHoldButton(els.touchLeft, leftSources, updateFlipperInputs);
    bindHoldButton(els.touchRight, rightSources, updateFlipperInputs);
    bindHoldButton(els.touchLaunch, plungerSources, updatePlungerInputs);

    if (els.btnStart) els.btnStart.addEventListener('click', startNewGame);
    if (els.btnRestartOverlay) els.btnRestartOverlay.addEventListener('click', startNewGame);
    if (els.btnRestart) els.btnRestart.addEventListener('click', startNewGame);

    function handleMuteClick() {
      blurFocusedButton();
      unlockAudioSafe();
      audio.toggleMute();
      syncMuteUI();
    }
    if (els.btnMute) els.btnMute.addEventListener('click', handleMuteClick);
    if (els.btnMuteMobile) els.btnMuteMobile.addEventListener('click', handleMuteClick);

    function handleNudgeClick() {
      blurFocusedButton();
      unlockAudioSafe();
      engine.nudge(0);
    }
    if (els.btnNudge) els.btnNudge.addEventListener('click', handleNudgeClick);
    if (els.touchNudge) els.touchNudge.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      handleNudgeClick();
    });

    // Resize DPR awareness
    window.addEventListener('resize', function () {
      renderer.resize();
    });

    // Initial HUD & Overlay Sync
    syncMuteUI();
    syncOverlays(engine.state);
    syncHUD(true);

    // -------------------------------------------------------------------------
    // Main 60fps requestAnimationFrame Loop
    // -------------------------------------------------------------------------
    let lastTs = performance.now();
    function loop(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (engine.state !== R.STATE.ATTRACT) {
        engine.update(dt);
      }
      renderer.render(world, table, engine, dt);
      syncHUD(false);

      root.requestAnimationFrame(loop);
    }
    root.requestAnimationFrame(loop);

    // Expose safe handle for verification & console debugging
    root.__CYBER_PINBALL__ = {
      world: world,
      table: table,
      engine: engine,
      audio: audio,
      renderer: renderer,
      startGame: startNewGame,
      restartGame: startNewGame,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCyberPinball);
  } else {
    initCyberPinball();
  }
})(typeof window !== 'undefined' ? window : globalThis);
