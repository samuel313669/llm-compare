// Main Game Orchestrator (Stage 3 / Full Standalone Game)
// Manages state machine: title -> playing <-> paused -> victory / gameover -> restart.
(function () {
  const { RENDER_W, RENDER_H, HUD_H } = G.CONST;
  const VIEW_H = RENDER_H - HUD_H; // 236px crisp 3D viewport + 34px retro DOOM HUD bar

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const overlayTitle = document.getElementById('overlay-title');
  const overlayPaused = document.getElementById('overlay-paused');
  const overlayVictory = document.getElementById('overlay-victory');
  const overlayGameover = document.getElementById('overlay-gameover');
  const victoryStatsEl = document.getElementById('victory-stats');
  const gameoverStatsEl = document.getElementById('gameover-stats');
  const lockHint = document.getElementById('lock-hint');
  const muteBtn = document.getElementById('mute-btn');
  const scanlines = document.getElementById('crt-scanlines');

  const btnStart = document.getElementById('btn-start');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnVictoryRestart = document.getElementById('btn-victory-restart');
  const btnGameoverRestart = document.getElementById('btn-gameover-restart');

  // Pre-generate all deterministic procedural textures and sprites once at boot
  const map = G.Map;
  const textures = G.Textures.generateAll();
  const spritePack = G.Sprites.generateAll();
  const totalEnemies = map.enemies.length;
  const totalTreasures = map.pickups.filter((p) => p.type === 'treasure').length;

  let mode = 'title'; // 'title' | 'playing' | 'paused' | 'victory' | 'gameover'
  let player = null;
  let enemies = [];
  let pickups = [];
  let particles = [];
  let fog = null;
  let weapon = null;
  let elapsedPlay = 0;
  let hitMarkerTimer = 0;
  let scanlinesOn = true;

  let fpsAccum = 0;
  let fpsFrames = 0;
  let fpsDisplay = 60;
  let lastT = performance.now();
  let frameCount = 0;
  let lastMinimapRect = null;

  const input = {
    forward: false,
    backward: false,
    strafeLeft: false,
    strafeRight: false,
    turnLeft: false,
    turnRight: false,
    fireHeld: false,
    mouseDeltaX: 0,
  };

  function resetInput() {
    input.forward = false;
    input.backward = false;
    input.strafeLeft = false;
    input.strafeRight = false;
    input.turnLeft = false;
    input.turnRight = false;
    input.fireHeld = false;
    input.mouseDeltaX = 0;
  }

  function resetGameWorld() {
    player = G.Player.createPlayer(map.spawn);
    enemies = G.Entities.initEnemies(map);
    pickups = G.Entities.initPickups(map);
    particles = [];
    fog = G.Minimap.createFogMap(map);
    G.Minimap.updateFog(fog, map, player);
    weapon = G.Weapon.createWeapon();
    elapsedPlay = 0;
    hitMarkerTimer = 0;
    resetInput();
  }

  function syncMuteButton() {
    muteBtn.textContent = G.Audio.isMuted() ? 'SFX: OFF' : 'SFX: ON';
  }

  function updateOverlays() {
    overlayTitle.classList.toggle('hidden', mode !== 'title');
    overlayPaused.classList.toggle('hidden', mode !== 'paused');
    overlayVictory.classList.toggle('hidden', mode !== 'victory');
    overlayGameover.classList.toggle('hidden', mode !== 'gameover');

    const inActivePlay = mode === 'playing';
    lockHint.classList.toggle('hidden', !inActivePlay);
    muteBtn.classList.toggle('hidden', mode === 'title');

    if (inActivePlay) {
      lockHint.textContent =
        document.pointerLockElement === canvas
          ? '视角已锁定 · WASD 移动 · 左键/空格 射击 · ESC 暂停'
          : 'WASD 移动 · ←→/鼠标转向 · 点击锁定视角 · 左键/空格 射击';
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function buildStatsHTML() {
    const acc =
      player.shotsFired > 0
        ? Math.round((player.shotsHit / player.shotsFired) * 100)
        : 0;
    return [
      ['TIME', formatTime(elapsedPlay)],
      ['SCORE', `${player.score}`],
      ['KILLS', `${player.kills} / ${totalEnemies}`],
      ['ACCURACY', `${acc}%`],
    ]
      .map(
        ([k, v]) =>
          `<div class="stat-box"><div class="stat-label">${k}</div><div class="stat-value">${v}</div></div>`
      )
      .join('');
  }

  function releasePointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch (_) {}
  }

  function requestPointerLock() {
    try {
      if (canvas.requestPointerLock && document.pointerLockElement !== canvas) {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }

  function startGame() {
    G.Audio.unlock();
    resetGameWorld();
    mode = 'playing';
    updateOverlays();
    requestPointerLock();
  }

  function pauseGame() {
    if (mode !== 'playing') return;
    mode = 'paused';
    resetInput();
    releasePointerLock();
    updateOverlays();
  }

  function resumeGame() {
    if (mode !== 'paused') return;
    G.Audio.unlock();
    mode = 'playing';
    updateOverlays();
    requestPointerLock();
  }

  function triggerVictory() {
    if (mode !== 'playing') return;
    // Slight bonus for clearing quickly and surviving with high HP
    player.score += 500 + player.hp * 5;
    mode = 'victory';
    resetInput();
    releasePointerLock();
    victoryStatsEl.innerHTML = buildStatsHTML();
    G.Audio.playVictory();
    updateOverlays();
  }

  function triggerGameOver() {
    if (mode !== 'playing') return;
    player.hp = 0;
    mode = 'gameover';
    resetInput();
    releasePointerLock();
    gameoverStatsEl.innerHTML = buildStatsHTML();
    G.Audio.playGameOver();
    updateOverlays();
  }

  function attemptFire() {
    if (mode !== 'playing') return;
    if (!G.Weapon.canFire(weapon)) return;
    G.Audio.unlock();

    if (player.ammo <= 0) {
      G.Weapon.triggerEmpty(weapon);
      G.Audio.playEmpty();
      return;
    }

    player.ammo -= 1;
    G.Weapon.triggerFire(weapon);
    G.Audio.playShot();

    const res = G.Entities.fireHitscan(player, enemies, map, particles);
    if (res.hit) {
      hitMarkerTimer = 0.16;
      if (res.killed) G.Audio.playEnemyDeath();
      else G.Audio.playEnemyHit();
    }
  }

  // Event bindings
  btnStart.addEventListener('click', startGame);
  btnResume.addEventListener('click', resumeGame);
  btnPauseRestart.addEventListener('click', startGame);
  btnVictoryRestart.addEventListener('click', startGame);
  btnGameoverRestart.addEventListener('click', startGame);

  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    G.Audio.unlock();
    G.Audio.toggleMute();
    syncMuteButton();
  });

  function setKey(code, down) {
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = down;
    else if (code === 'KeyS' || code === 'ArrowDown') input.backward = down;
    else if (code === 'KeyA') input.strafeLeft = down;
    else if (code === 'KeyD') input.strafeRight = down;
    else if (code === 'ArrowLeft' || code === 'KeyQ') input.turnLeft = down;
    else if (code === 'ArrowRight' || code === 'KeyE') input.turnRight = down;
    else if (code === 'Space') input.fireHeld = down;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'KeyM' && !e.repeat) {
      G.Audio.unlock();
      G.Audio.toggleMute();
      syncMuteButton();
      return;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      scanlinesOn = !scanlinesOn;
      scanlines.style.display = scanlinesOn ? 'block' : 'none';
      return;
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (mode === 'playing') pauseGame();
      else if (mode === 'paused') resumeGame();
      return;
    }
    if (e.code === 'Enter' && !e.repeat) {
      if (mode === 'title' || mode === 'victory' || mode === 'gameover') {
        startGame();
        return;
      }
      if (mode === 'paused') {
        resumeGame();
        return;
      }
    }

    if (mode !== 'playing') return;
    setKey(e.code, true);
    if (e.code === 'Space' && !e.repeat) {
      attemptFire();
    }
  });

  window.addEventListener('keyup', (e) => setKey(e.code, false));
  window.addEventListener('blur', () => resetInput());

  let dragging = false;
  let lastMouseX = 0;

  canvas.addEventListener('mousedown', (e) => {
    if (mode !== 'playing') return;
    G.Audio.unlock();
    if (e.button === 0) {
      input.fireHeld = true;
      attemptFire();
      requestPointerLock();
    }
    dragging = true;
    lastMouseX = e.clientX;
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.fireHeld = false;
    dragging = false;
  });

  window.addEventListener('mousemove', (e) => {
    if (mode !== 'playing') return;
    if (document.pointerLockElement === canvas) {
      input.mouseDeltaX += e.movementX || 0;
    } else if (dragging) {
      input.mouseDeltaX += (e.clientX - lastMouseX) * 1.4;
      lastMouseX = e.clientX;
    }
  });

  document.addEventListener('pointerlockchange', () => {
    updateOverlays();
  });

  function checkExitCondition(hitExitWall) {
    if (hitExitWall) return true;
    if (!map.exitZone) return false;
    const dist = Math.hypot(player.x - map.exitZone.x, player.y - map.exitZone.y);
    return dist <= map.exitZone.radius;
  }

  function stepPlaying(dt) {
    elapsedPlay += dt;

    const moveInfo = G.Player.updatePlayer(player, input, map, dt);
    if (moveInfo.stepped) G.Audio.playStep();

    if (input.fireHeld && G.Weapon.canFire(weapon)) {
      attemptFire();
    }

    G.Weapon.update(weapon, dt, player);
    if (hitMarkerTimer > 0) hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);

    G.Minimap.updateFog(fog, map, player);

    G.Entities.updatePickups(pickups, player, {
      onPickup: (kind) => {
        if (kind === 'medkit') G.Audio.playPickupMedkit();
        else if (kind === 'ammo') G.Audio.playPickupAmmo();
        else G.Audio.playPickupTreasure();
      },
    });

    G.Entities.updateEnemies(enemies, player, map, particles, dt, {
      onEnemyAlert: () => G.Audio.playEnemyAlert(),
      onEnemyAttack: () => G.Audio.playEnemyAttack(),
      onPlayerHurt: (dmg) => {
        if (mode !== 'playing') return;
        player.hp = Math.max(0, player.hp - dmg);
        player.hurtFlash = 1.0;
        G.Audio.playPlayerHurt();
        if (player.hp <= 0) {
          triggerGameOver();
        }
      },
    });

    G.Entities.updateParticles(particles, dt);

    if (mode === 'playing' && checkExitCondition(moveInfo.hitExit)) {
      triggerVictory();
    }
  }

  function renderFrame(timeSec) {
    let cam = player;
    let renderViewH = mode === 'title' ? RENDER_H : VIEW_H;
    let bobOffset = player.bobOffset;
    let flashBoost = player.muzzleFlash;

    // Animated live dungeon camera pan behind the Title screen!
    if (mode === 'title') {
      const a = -Math.PI / 2 + Math.sin(timeSec * 0.42) * 0.28;
      cam = {
        x: map.spawn.x + Math.sin(timeSec * 0.27) * 0.16,
        y: 13.8 + Math.sin(timeSec * 0.35) * 0.45,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        planeX: -Math.sin(a) * G.CONST.FOV_SCALE,
        planeY: Math.cos(a) * G.CONST.FOV_SCALE,
      };
      bobOffset = 0;
      flashBoost = 0;
    }

    G.Raycaster.renderScene(ctx, renderViewH, map, cam, textures, {
      time: timeSec,
      flashBoost,
      bobOffset,
      renderSprites: (pixelBuf, zBuffer, vw, vh, horizon, activeCam, t, fb) => {
        G.Entities.renderSprites(
          pixelBuf,
          zBuffer,
          vw,
          vh,
          horizon,
          activeCam,
          t,
          fb,
          enemies,
          pickups,
          particles,
          spritePack
        );
      },
    });

    if (mode !== 'title') {
      G.HUD.renderScreenFlashes(ctx, RENDER_W, VIEW_H, player);
      G.Weapon.render(ctx, weapon, RENDER_W, VIEW_H, player.muzzleFlash);
      G.HUD.renderCrosshair(ctx, RENDER_W, VIEW_H, hitMarkerTimer);
      lastMinimapRect = G.Minimap.renderMinimap(ctx, map, player, {
        fog,
        enemies,
        pickups,
        time: timeSec,
      });
      G.HUD.renderStatusBar(
        ctx,
        RENDER_W,
        VIEW_H,
        HUD_H,
        player,
        totalEnemies,
        totalTreasures,
        timeSec,
        fpsDisplay
      );
    }
  }

  function loop(now) {
    const rawDt = (now - lastT) * 0.001;
    lastT = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.4) {
      fpsDisplay = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }

    if (mode === 'playing') {
      stepPlaying(dt);
    }
    renderFrame(now * 0.001);
    frameCount += 1;

    requestAnimationFrame(loop);
  }

  // Boot into Title screen showing the live animated 3D dungeon corridor
  resetGameWorld();
  syncMuteButton();
  updateOverlays();

  // Diagnostic / automated verification hook (non-intrusive during normal play)
  window.__RAYCASTER_TEST__ = {
    stage: 3,
    getState: () => ({
      mode,
      frameCount,
      fps: fpsDisplay,
      elapsedPlay,
      player: {
        x: player.x,
        y: player.y,
        angle: player.angle,
        dirX: player.dirX,
        dirY: player.dirY,
        planeX: player.planeX,
        planeY: player.planeY,
        hp: player.hp,
        ammo: player.ammo,
        score: player.score,
        kills: player.kills,
        treasures: player.treasures,
        shotsFired: player.shotsFired,
        shotsHit: player.shotsHit,
        muzzleFlash: player.muzzleFlash,
      },
      weaponFrame: G.Weapon.getCurrentFrameName(weapon),
      enemies: enemies.map((e) => ({
        id: e.id,
        type: e.type,
        x: e.x,
        y: e.y,
        hp: e.hp,
        state: e.state,
        alerted: e.alerted,
      })),
      pickups: pickups.map((pk) => ({
        id: pk.id,
        type: pk.type,
        x: pk.x,
        y: pk.y,
        collected: pk.collected,
      })),
      minimapRect: lastMinimapRect,
      muted: G.Audio.isMuted(),
      zBufferCenter: G.Raycaster.getZBuffer()[Math.floor(RENDER_W / 2)],
    }),
    getZBuffer: () => Array.from(G.Raycaster.getZBuffer()),
    startGame,
    pauseGame,
    resumeGame,
    setPlayer: (x, y, angle) => {
      player.x = x;
      player.y = y;
      G.Player.setAngle(player, angle);
      G.Minimap.updateFog(fog, map, player);
      renderFrame(performance.now() * 0.001);
    },
    setEnemy: (idx, x, y, hp) => {
      const e = enemies[idx];
      if (!e) return;
      e.x = x;
      e.y = y;
      if (hp !== undefined) e.hp = hp;
      e.state = 'chase';
      e.alerted = true;
      renderFrame(performance.now() * 0.001);
    },
    damagePlayer: (dmg) => {
      player.hp = Math.max(0, player.hp - dmg);
      player.hurtFlash = 1.0;
      if (player.hp <= 0) triggerGameOver();
      renderFrame(performance.now() * 0.001);
    },
    setPlayerStats: (opts) => {
      if (opts.hp !== undefined) player.hp = opts.hp;
      if (opts.ammo !== undefined) player.ammo = opts.ammo;
      renderFrame(performance.now() * 0.001);
    },
    fireNow: () => {
      attemptFire();
      renderFrame(performance.now() * 0.001);
    },
    stepDt: (dt, steps) => {
      for (let i = 0; i < (steps || 1); i++) {
        if (mode === 'playing') stepPlaying(dt);
      }
      renderFrame(performance.now() * 0.001);
    },
    renderNow: () => renderFrame(performance.now() * 0.001),
    getMap: () => map,
    hasLineOfSight: G.Raycaster.hasLineOfSight,
    castWallRay: G.Raycaster.castWallRay,
    getSpriteInfo: () => ({
      trooperKeys: Object.keys(spritePack.enemies.trooper),
      enforcerKeys: Object.keys(spritePack.enemies.enforcer),
      pickupKeys: Object.keys(spritePack.pickups),
    }),
  };

  requestAnimationFrame(loop);
})();
