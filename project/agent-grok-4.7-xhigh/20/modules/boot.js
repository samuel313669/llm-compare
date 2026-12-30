(function () {
  'use strict';

  const canvas = document.getElementById('game');
  const overlayStart = document.getElementById('overlay-start');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayOver = document.getElementById('overlay-over');
  const bestStart = document.getElementById('best-start');
  const overScore = document.getElementById('over-score');
  const overBest = document.getElementById('over-best');
  const muteBtn = document.getElementById('btn-mute');
  const touchRoot = document.getElementById('touch');

  const storage = {
    getItem: function (key) {
      try {
        return window.localStorage.getItem(key);
      } catch (err) {
        return null;
      }
    },
    setItem: function (key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (err) {}
    },
  };

  const game = NeonTetris.createGame({ storage: storage });
  const renderer = NeonTetris.createRenderer(canvas);
  const audio = NeonTetris.createAudio({ muted: game.getState().muted });

  const DAS_MS = 140;
  const ARR_MS = 32;
  const SOFT_MS = 36;

  const held = {
    left: false,
    right: false,
    down: false,
  };
  let dasDir = 0;
  let dasTimer = 0;
  let arrTimer = 0;
  let softTimer = 0;
  let lastTs = 0;

  function pad(n, w) {
    let s = String(Math.max(0, n | 0));
    while (s.length < w) s = '0' + s;
    return s;
  }

  function syncMuteButton(muted) {
    muteBtn.textContent = muted ? 'MUTED' : 'SOUND';
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.classList.toggle('is-muted', muted);
  }

  function setMuted(muted) {
    game.setMuted(muted);
    audio.setMuted(muted);
    syncMuteButton(muted);
  }

  function show(el, on) {
    el.hidden = !on;
    el.classList.toggle('is-open', on);
  }

  function syncOverlays(state) {
    show(overlayStart, state.status === 'menu');
    show(overlayPause, state.status === 'paused');
    show(overlayOver, state.status === 'gameover');
    bestStart.textContent = pad(state.highScore, 6);
    overScore.textContent = pad(state.score, 6);
    overBest.textContent = pad(state.highScore, 6);
    syncMuteButton(state.muted);
    touchRoot.hidden = state.status === 'menu';
  }

  function unlockAudio() {
    audio.unlock();
    audio.setMuted(game.getState().muted);
  }

  function startGame() {
    unlockAudio();
    game.start();
    held.left = held.right = held.down = false;
    dasDir = 0;
  }

  function togglePause() {
    const status = game.getState().status;
    if (status === 'playing' || status === 'clearing' || status === 'paused') {
      unlockAudio();
      game.togglePause();
    }
  }

  function act(fn) {
    const status = game.getState().status;
    if (status !== 'playing') return;
    unlockAudio();
    fn();
  }

  function beginDas(dir) {
    dasDir = dir;
    dasTimer = 0;
    arrTimer = 0;
    if (dir < 0) act(function () { game.moveLeft(); });
    else act(function () { game.moveRight(); });
  }

  function handleHolds(dt) {
    if (game.getState().status !== 'playing') return;
    if (held.left && !held.right) {
      if (dasDir !== -1) beginDas(-1);
      else {
        dasTimer += dt;
        if (dasTimer >= DAS_MS) {
          arrTimer += dt;
          while (arrTimer >= ARR_MS) {
            arrTimer -= ARR_MS;
            game.moveLeft();
          }
        }
      }
    } else if (held.right && !held.left) {
      if (dasDir !== 1) beginDas(1);
      else {
        dasTimer += dt;
        if (dasTimer >= DAS_MS) {
          arrTimer += dt;
          while (arrTimer >= ARR_MS) {
            arrTimer -= ARR_MS;
            game.moveRight();
          }
        }
      }
    } else {
      dasDir = 0;
    }

    if (held.down) {
      softTimer += dt;
      while (softTimer >= SOFT_MS) {
        softTimer -= SOFT_MS;
        game.softDrop();
      }
    } else {
      softTimer = 0;
    }
  }

  function onKeyDown(ev) {
    const code = ev.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'KeyZ', 'KeyX', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape', 'KeyM', 'Enter'].indexOf(code) !== -1) {
      ev.preventDefault();
    }
    if (ev.repeat && (code === 'ArrowUp' || code === 'KeyX' || code === 'KeyZ' || code === 'Space' || code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyP' || code === 'Escape' || code === 'Enter' || code === 'KeyM')) {
      return;
    }

    if (code === 'KeyM') {
      unlockAudio();
      setMuted(!game.getState().muted);
      return;
    }

    const status = game.getState().status;
    if (code === 'Enter' && (status === 'menu' || status === 'gameover')) {
      startGame();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (status === 'menu') return;
      if (status === 'gameover') return;
      togglePause();
      return;
    }
    if (status === 'paused' && (code === 'Enter' || code === 'KeyP' || code === 'Escape')) {
      togglePause();
      return;
    }
    if (status !== 'playing') return;

    unlockAudio();
    if (code === 'ArrowLeft') {
      held.left = true;
      beginDas(-1);
    } else if (code === 'ArrowRight') {
      held.right = true;
      beginDas(1);
    } else if (code === 'ArrowDown') {
      held.down = true;
      game.softDrop();
    } else if (code === 'ArrowUp' || code === 'KeyX') {
      game.rotateCW();
    } else if (code === 'KeyZ') {
      game.rotateCCW();
    } else if (code === 'Space') {
      game.hardDrop();
    } else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
      game.hold();
    }
  }

  function onKeyUp(ev) {
    if (ev.code === 'ArrowLeft') held.left = false;
    if (ev.code === 'ArrowRight') held.right = false;
    if (ev.code === 'ArrowDown') held.down = false;
    if (!held.left && !held.right) dasDir = 0;
  }

  function bindTouch(btn, onDown, onUp) {
    const down = function (ev) {
      ev.preventDefault();
      btn.classList.add('is-hot');
      unlockAudio();
      onDown();
    };
    const up = function (ev) {
      ev.preventDefault();
      btn.classList.remove('is-hot');
      if (onUp) onUp();
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  bindTouch(document.getElementById('t-left'), function () {
    held.left = true;
    beginDas(-1);
  }, function () {
    held.left = false;
    if (!held.right) dasDir = 0;
  });
  bindTouch(document.getElementById('t-right'), function () {
    held.right = true;
    beginDas(1);
  }, function () {
    held.right = false;
    if (!held.left) dasDir = 0;
  });
  bindTouch(document.getElementById('t-down'), function () {
    held.down = true;
    act(function () { game.softDrop(); });
  }, function () {
    held.down = false;
  });
  bindTouch(document.getElementById('t-rotate'), function () {
    act(function () { game.rotateCW(); });
  });
  bindTouch(document.getElementById('t-ccw'), function () {
    act(function () { game.rotateCCW(); });
  });
  bindTouch(document.getElementById('t-drop'), function () {
    act(function () { game.hardDrop(); });
  });
  bindTouch(document.getElementById('t-hold'), function () {
    act(function () { game.hold(); });
  });
  bindTouch(document.getElementById('t-pause'), function () {
    togglePause();
  });

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart').addEventListener('click', startGame);
  muteBtn.addEventListener('click', function () {
    unlockAudio();
    setMuted(!game.getState().muted);
  });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', function () {
    renderer.resize();
  });
  window.addEventListener('blur', function () {
    held.left = held.right = held.down = false;
    dasDir = 0;
    const status = game.getState().status;
    if (status === 'playing' || status === 'clearing') game.pause();
  });

  syncMuteButton(game.getState().muted);
  audio.setMuted(game.getState().muted);

  function frame(ts) {
    const now = ts || 0;
    const dt = lastTs ? Math.min(40, now - lastTs) : 16;
    lastTs = now;
    handleHolds(dt);
    game.tick(dt);
    audio.playEvents(game.drainEvents());
    const state = game.getState();
    renderer.draw(state, now);
    syncOverlays(state);
    requestAnimationFrame(frame);
  }

  renderer.resize();
  requestAnimationFrame(frame);
})();
