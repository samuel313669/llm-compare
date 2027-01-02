// Stage 2 bootstrap: WASD movement, Arrow/PointerLock turning, sliding wall collision, live minimap.
(function () {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const banner = document.getElementById('stage-banner');
  banner.textContent = 'STAGE 2 · CONTROLS, WALL-SLIDING & MINIMAP';
  banner.classList.remove('hidden');

  const lockHint = document.getElementById('lock-hint');
  lockHint.textContent = 'WASD 移动 · ←→/鼠标转向 · 点击锁定视角';
  lockHint.classList.remove('hidden');

  const textures = G.Textures.generateAll();
  const map = G.Map;
  const player = G.Player.createPlayer(map.spawn);
  const fog = G.Minimap.createFogMap(map);
  G.Minimap.updateFog(fog, map, player);

  const input = {
    forward: false,
    backward: false,
    strafeLeft: false,
    strafeRight: false,
    turnLeft: false,
    turnRight: false,
    mouseDeltaX: 0,
  };

  function setKey(code, down) {
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = down;
    else if (code === 'KeyS' || code === 'ArrowDown') input.backward = down;
    else if (code === 'KeyA') input.strafeLeft = down;
    else if (code === 'KeyD') input.strafeRight = down;
    else if (code === 'ArrowLeft' || code === 'KeyQ') input.turnLeft = down;
    else if (code === 'ArrowRight' || code === 'KeyE') input.turnRight = down;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    setKey(e.code, true);
  });
  window.addEventListener('keyup', (e) => setKey(e.code, false));

  let dragging = false;
  let lastMouseX = 0;

  canvas.addEventListener('click', () => {
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    dragging = true;
    lastMouseX = e.clientX;
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      input.mouseDeltaX += e.movementX || 0;
    } else if (dragging) {
      input.mouseDeltaX += (e.clientX - lastMouseX) * 1.4;
      lastMouseX = e.clientX;
    }
  });
  document.addEventListener('pointerlockchange', () => {
    lockHint.textContent =
      document.pointerLockElement === canvas
        ? '视角已锁定 · ESC 释放鼠标 · WASD 移动'
        : 'WASD 移动 · ←→/拖动/点击锁定转向';
  });

  let lastT = performance.now();
  let lastMinimapRect = null;
  let frameCount = 0;

  function renderOne(t) {
    G.Raycaster.renderScene(ctx, G.CONST.RENDER_H, map, player, textures, {
      time: t,
      flashBoost: 0,
      bobOffset: player.bobOffset,
    });
    lastMinimapRect = G.Minimap.renderMinimap(ctx, map, player, {
      fog,
      time: t,
      pickups: map.pickups,
    });
  }

  function tick(now) {
    const dt = Math.min((now - lastT) * 0.001, 0.05);
    lastT = now;
    G.Player.updatePlayer(player, input, map, dt);
    G.Minimap.updateFog(fog, map, player);
    renderOne(now * 0.001);
    frameCount++;
    requestAnimationFrame(tick);
  }

  window.__RAYCASTER_TEST__ = {
    stage: 2,
    getState: () => ({
      player: {
        x: player.x,
        y: player.y,
        angle: player.angle,
        dirX: player.dirX,
        dirY: player.dirY,
        planeX: player.planeX,
        planeY: player.planeY,
        isMoving: player.isMoving,
        bobOffset: player.bobOffset,
      },
      frameCount,
      minimapRect: lastMinimapRect,
      exploredCells: fog.reduce((acc, v) => acc + v, 0),
    }),
    setPlayer: (x, y, angle) => {
      player.x = x;
      player.y = y;
      G.Player.setAngle(player, angle);
      G.Minimap.updateFog(fog, map, player);
      renderOne(0);
    },
    stepSimulation: (overrideInput, dt, count) => {
      for (let i = 0; i < count; i++) {
        G.Player.updatePlayer(player, overrideInput, map, dt);
        G.Minimap.updateFog(fog, map, player);
      }
      renderOne(0);
    },
    tryMoveCircle: (x, y, dx, dy, r) => G.Player.tryMoveCircle(map, x, y, dx, dy, r),
    checkCircleWalls: (x, y, r) => G.Player.checkCircleWalls(map, x, y, r),
    getMap: () => map,
  };

  requestAnimationFrame(tick);
})();
