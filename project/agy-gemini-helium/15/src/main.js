// Final integrated entry point: Mini Minecraft 3D Voxel Sandbox
(function () {
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    72,
    window.innerWidth / window.innerHeight,
    0.08,
    260
  );
  const controls = new PointerLockControls(camera, canvas);
  scene.add(controls.object);

  const textures = createTextureBundle(THREE);
  const world = createWorld({ THREE, textures, seed: 20261219 });
  scene.add(world.group);

  const environment = createEnvironment({ THREE, scene, textures, world });

  let isActive = false;
  let lastPhaseText = '';
  let lastDayLocked = false;
  let ui = null;
  let physics = null;
  let interaction = null;

  function enterPointerLock() {
    try {
      controls.lock();
    } catch (_err) {
      // Headless or browser-blocked pointer lock fallback
    }
  }

  function syncDayBadge() {
    if (!ui) return;
    const label = environment.getPhaseLabel();
    const locked = environment.isDayLocked();
    if (label !== lastPhaseText || locked !== lastDayLocked) {
      lastPhaseText = label;
      lastDayLocked = locked;
      ui.setDayStatus({ label, locked });
    }
  }

  let lastShadowSunTime = -1;
  function markShadowDirty() {
    renderer.shadowMap.needsUpdate = true;
  }

  function toggleDayLock() {
    const locked = environment.toggleDayLocked();
    environment.update(0, {
      cameraPos: camera.position,
      headInWater: physics ? physics.isHeadInWater() : false,
      force: true,
    });
    markShadowDirty();
    syncDayBadge();
    ui && ui.showToast(locked ? '已锁定白天光照 (按 T 解除)' : '已恢复动态昼夜循环');
  }

  function resetWorld(customSeed) {
    const nextSeed =
      typeof customSeed === 'number'
        ? customSeed
        : (Math.floor(Math.random() * 9000000) + 100000);
    world.generate(nextSeed);
    interaction && interaction.clearParticles();
    physics && physics.resetToSpawn(world.getSpawnPoint());
    ui && ui.setFlight(false);
    environment.update(0, {
      cameraPos: camera.position,
      headInWater: false,
      force: true,
    });
    markShadowDirty();
    interaction && interaction.update(0);
    ui && ui.showToast('已生成全新体素世界');
  }

  physics = createPlayerPhysics({
    THREE,
    controls,
    world,
    onFlightToggle(flying) {
      ui && ui.setFlight(flying);
      ui &&
        ui.showToast(
          flying
            ? '飞行建造模式已开启 (空格上升 / Shift下降)'
            : '飞行建造模式已关闭'
        );
    },
  });
  physics.resetToSpawn(world.getSpawnPoint());

  interaction = createInteraction({
    THREE,
    scene,
    camera,
    world,
    physics,
    onHotbarChange(idx, blockId) {
      ui && ui.setHotbarSelection(idx, blockId);
    },
    onBlockAction() {
      markShadowDirty();
    },
    onToast(msg) {
      ui && ui.showToast(msg);
    },
  });

  ui = createUI({
    textures,
    onPlay: enterPointerLock,
    onToggleDayLock: toggleDayLock,
    onResetWorld: () => resetWorld(),
    onSelectHotbar(idx) {
      interaction.selectSlot(idx);
    },
  });

  ui.setHotbarSelection(
    interaction.getSelectedIndex(),
    interaction.getSelectedBlock()
  );
  ui.setActive(false);
  environment.update(0, {
    cameraPos: camera.position,
    headInWater: false,
    force: true,
  });
  syncDayBadge();

  controls.addEventListener('lock', () => {
    isActive = true;
    interaction.setHighlightEnabled(true);
    ui.setActive(true);
  });

  controls.addEventListener('unlock', () => {
    isActive = false;
    interaction.setHighlightEnabled(false);
    physics.clearInputs();
    ui.setActive(false);
  });

  // Also allow clicking the canvas directly when not locked
  canvas.addEventListener('click', () => {
    if (!isActive) enterPointerLock();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('contextmenu', (e) => {
    if (isActive) e.preventDefault();
  });

  window.addEventListener('mousedown', (e) => {
    if (!isActive) return;
    if (e.button === 0 || e.button === 2) {
      e.preventDefault();
      interaction.handleMouseDown(e);
    }
  });

  window.addEventListener(
    'wheel',
    (e) => {
      if (!isActive) return;
      interaction.handleWheel(e);
    },
    { passive: true }
  );

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && !e.repeat) {
      e.preventDefault();
      toggleDayLock();
      return;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      e.preventDefault();
      resetWorld();
      return;
    }
    if (interaction.handleKeyDown(e)) return;
    if (!isActive) return;
    physics.handleKeyDown(e);
  });

  window.addEventListener('keyup', (e) => physics.handleKeyUp(e));
  window.addEventListener('blur', () => physics.clearInputs());

  window.__MC_DEBUG__ = {
    ready: true,
    stage: 5,
    textures,
    world,
    physics,
    interaction,
    environment,
    ui,
    controls,
    renderer,
    scene,
    camera,
    resetWorld,
    toggleDayLock,
  };

  let lastTime = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let waterScrollTime = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
    lastTime = now;

    if (isActive) {
      physics.step(dt);
    }
    interaction.update(dt);
    environment.update(dt, {
      cameraPos: camera.position,
      headInWater: physics.isHeadInWater(),
    });
    const curTod = environment.getTimeOfDay();
    if (lastShadowSunTime < 0 || Math.abs(curTod - lastShadowSunTime) > 0.0025) {
      lastShadowSunTime = curTod;
      markShadowDirty();
    }
    syncDayBadge();

    // Subtle shimmering water opacity breath (avoids atlas UV shifting seams)
    waterScrollTime += dt;
    if (textures.materials.water) {
      textures.materials.water.opacity =
        0.86 + Math.sin(waterScrollTime * 1.6) * 0.03;
    }

    fpsAccum += dt;
    fpsFrames++;
    let fpsVal = null;
    if (fpsAccum >= 0.4) {
      fpsVal = fpsFrames / Math.max(fpsAccum, 1e-4);
      fpsAccum = 0;
      fpsFrames = 0;
    }
    ui.updateMetrics({
      fps: fpsVal,
      x: physics.position.x,
      y: physics.position.y,
      z: physics.position.z,
    });

    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
})();
