import * as THREE from 'three';
import { CITY_CONFIG, CAR_CONFIG, SPAWN_CONFIG, CAMERA_MODES, clamp, damp } from './config.js';
import { createCity } from './city.js';
import { createProps } from './props.js';
import { createVfx } from './vfx.js';
import { createCar } from './car.js';
import { createCarPhysics } from './physics.js';
import { createLighting } from './lighting.js';
import { createCameraController } from './camera.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';

function _mainComputeGroundHeight(x, z) {
  const half = (CITY_CONFIG.GRID_SIZE - 1) / 2;
  const col = clamp(Math.round(x / CITY_CONFIG.CELL_PITCH + half), 0, CITY_CONFIG.GRID_SIZE - 1);
  const row = clamp(Math.round(z / CITY_CONFIG.CELL_PITCH + half), 0, CITY_CONFIG.GRID_SIZE - 1);
  const bx = (col - half) * CITY_CONFIG.CELL_PITCH;
  const bz = (row - half) * CITY_CONFIG.CELL_PITCH;
  const halfBlock = CITY_CONFIG.BLOCK_SIZE * 0.5;
  if (Math.abs(x - bx) < halfBlock && Math.abs(z - bz) < halfBlock) {
    return CITY_CONFIG.SIDEWALK_HEIGHT;
  }
  return 0;
}

function initApp() {
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 680);

  // 1. Instantiate all modular subsystems
  const lighting = createLighting(scene);
  const city = createCity(scene);
  const props = createProps(scene, city.colliders);
  const vfx = createVfx(scene);
  const car = createCar(scene);
  const physics = createCarPhysics(city.colliders);
  const camCtrl = createCameraController(camera);
  const audio = createAudio();

  const nightTargets = { city, car, props, vfx };

  // Synchronize initial pose, lighting, and camera
  physics.state.y = _mainComputeGroundHeight(physics.state.x, physics.state.z);
  let prevTargetGroundY = physics.state.y;
  car.updateVisuals(physics.state, 0.016);
  lighting.setNightMode(false, true);
  lighting.applyNow(nightTargets);
  camCtrl.snapToCar(physics.state);

  // 2. Controls & Actions
  const controls = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    handbrake: false,
  };

  function toggleDayNight(instant = false) {
    audio.unlock();
    const isNight = lighting.toggleNightMode(instant);
    if (instant) {
      lighting.applyNow(nightTargets);
    }
    hud.setNightModeUI(isNight);
    hud.showToast(isNight ? '🌙 赛博霓虹夜景 — 前大灯已开启' : '☀️ 阳光晴日模式', 2.1);
    audio.playClick();
    return isNight;
  }

  function setDayNight(isNight, instant = false) {
    lighting.setNightMode(Boolean(isNight), instant);
    if (instant) {
      lighting.applyNow(nightTargets);
    }
    hud.setNightModeUI(Boolean(isNight));
    return lighting.isNight();
  }

  function cycleCameraMode() {
    audio.unlock();
    const mode = camCtrl.cycleMode();
    hud.setCameraModeUI(mode);
    hud.showToast(`📷 视角切换：${mode.label}`, 1.8);
    audio.playClick();
    return mode;
  }

  function toggleSoundMute() {
    audio.unlock();
    const muted = audio.toggleMute();
    hud.setSoundMutedUI(muted);
    hud.showToast(muted ? '🔇 音效已静音' : '🔊 音效已开启', 1.4);
    if (!muted) audio.playClick();
    return muted;
  }

  function resetGame(silent = false) {
    physics.reset();
    physics.state.y = _mainComputeGroundHeight(physics.state.x, physics.state.z);
    prevTargetGroundY = physics.state.y;
    props.reset();
    vfx.reset();
    car.updateVisuals(physics.state, 0.016);
    camCtrl.snapToCar(physics.state);
    if (!silent) {
      hud.showToast('↺ 已重置车辆与赛道道具', 1.6);
    }
  }

  const hud = createHud(city.minimapData, {
    onToggleDayNight: () => toggleDayNight(false),
    onCycleCamera: () => cycleCameraMode(),
    onToggleSound: () => toggleSoundMute(),
    onReset: () => resetGame(),
  });
  hud.setNightModeUI(false);
  hud.setCameraModeUI(camCtrl.getMode());
  hud.setSoundMutedUI(audio.isMuted());

  function clearControls() {
    controls.forward = false;
    controls.backward = false;
    controls.left = false;
    controls.right = false;
    controls.handbrake = false;
  }

  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') controls.forward = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') controls.backward = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') controls.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') controls.right = true;
    if (e.code === 'Space') controls.handbrake = true;

    if (!e.repeat) {
      if (e.code === 'KeyC') cycleCameraMode();
      if (e.code === 'KeyN') toggleDayNight(false);
      if (e.code === 'KeyM') toggleSoundMute();
      if (e.code === 'KeyR') resetGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') controls.forward = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') controls.backward = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') controls.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') controls.right = false;
    if (e.code === 'Space') controls.handbrake = false;
  });

  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('blur', clearControls);

  // 3. Unified Event Pipeline
  const events = [];
  let elapsed = 0;
  let frameCount = 0;
  let lastTime = performance.now();

  function onSimEvent(ev) {
    events.push(ev);
    if (events.length > 200) events.shift();

    if (ev.type === 'collision') {
      camCtrl.addShake(ev.intensity * 0.92);
      vfx.emitCollisionSparks(ev.x, (physics.state.y || 0) + 0.55, ev.z, ev.normalX, ev.normalZ, ev.intensity);
      audio.playCollision(ev.intensity);
    } else if (ev.type === 'coin') {
      vfx.emitCoinBurst(ev.x, ev.y, ev.z);
      audio.playCoin();
      if (ev.coinsCollected === ev.totalCoins) {
        hud.showToast('🏆 恭喜！已收集全城所有金币！', 3.4);
      }
    } else if (ev.type === 'cone') {
      vfx.emitConePuff(ev.x, ev.y, ev.z);
      audio.playCone(ev.intensity);
    } else if (ev.type === 'drift_banked' && ev.points >= 25) {
      hud.showToast(`🔥 漂移结算 +${ev.points} 分！`, 1.8);
      audio.playDriftBank(ev.points);
    }
  }

  // 4. Simulation Step & Main Loop
  function stepSimulation(dt, overrideControls = null) {
    const activeControls = overrideControls || controls;
    elapsed += dt;

    physics.step(dt, activeControls, onSimEvent);

    // Smoothly elevate car onto raised sidewalks / Central Park with a crisp curb bounce
    const targetGroundY = _mainComputeGroundHeight(physics.state.x, physics.state.z);
    if (targetGroundY > prevTargetGroundY + 0.05) {
      physics.state.bounceVel += 0.42;
    }
    prevTargetGroundY = targetGroundY;
    physics.state.y = damp(physics.state.y || 0, targetGroundY, 22, dt);

    car.updateVisuals(physics.state, dt);

    const rearWheels = car.getRearWheelWorldPositions();
    vfx.update(dt, physics.state, rearWheels);
    city.update(dt, elapsed);
    props.update(dt, elapsed, physics.state, city.colliders, onSimEvent);
    lighting.update(dt, elapsed, physics.state, nightTargets);
    camCtrl.update(dt, elapsed, physics.state);
    audio.update(dt, physics.state);

    const propStats = props.getStats();
    const lightingDiag = lighting.getDiagnostics();
    hud.update(dt, physics.state, propStats, lightingDiag, camCtrl.getMode(), props.getMinimapCoins());
  }

  // Initial HUD draw
  stepSimulation(0.016);

  function animate(now) {
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
    lastTime = now;
    stepSimulation(dt);
    frameCount++;
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // Expose full telemetry & controls handle for inspection and automated tests
  window.__POLYDRIVE__ = {
    phase: 3,
    threeRevision: THREE.REVISION,
    cityConfig: CITY_CONFIG,
    carConfig: CAR_CONFIG,
    cameraModes: CAMERA_MODES,
    city,
    props,
    car,
    physics,
    vfx,
    lighting,
    camCtrl,
    audio,
    hud,
    camera,
    scene,
    controls,
    events,
    toggleDayNight,
    setDayNight,
    cycleCameraMode,
    toggleSoundMute,
    getCameraShake: () => camCtrl.getShake(),
    resetGame,
    stepSimulation,
    renderNow: () => renderer.render(scene, camera),
    getFrameCount: () => frameCount,
  };
}

initApp();
