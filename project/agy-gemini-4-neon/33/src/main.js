/**
 * SkyVoyager — Main Application Orchestrator & Simulation Loop
 */

import * as THREE from 'three';
import { createWorld } from './world.js';
import { createAircraft } from './aircraft.js';
import { createFlightPhysics } from './flightPhysics.js';
import { createHUD } from './hud.js';
import { createAudioEngine } from './audio.js';

export function bootSkyVoyager() {
  const glCanvas = document.getElementById('gl-canvas');
  const hudCanvas = document.getElementById('hud-canvas');

  // --- Renderer Setup ---
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // --- Scene & Camera ---
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.4,
    7200
  );

  // --- Instantiate Core Modules ---
  const world = createWorld(scene);
  const aircraft = createAircraft(scene);
  const physics = createFlightPhysics();
  const hud = createHUD(hudCanvas);
  const audio = createAudioEngine();

  // --- UI & Session State ---
  const uiState = {
    muted: false,
    showHelp: true,
    scoreFlashTimer: 0,
    lastRingLabel: '',
    elapsedSeconds: 0,
  };

  // --- Keyboard & Input State ---
  const keys = new Set();
  let audioUnlocked = false;

  function unlockAudio() {
    if (!audioUnlocked) {
      audioUnlocked = true;
      audio.init();
      audio.setMuted(uiState.muted);
    }
  }

  function syncToolbarUI(cameraMode) {
    const muteBtn = document.getElementById('btn-mute');
    if (muteBtn) {
      muteBtn.textContent = uiState.muted ? '🔇 静音 [M]' : '🔊 音效 [M]';
      muteBtn.classList.toggle('active-warn', uiState.muted);
    }
    const camBtn = document.getElementById('btn-cam');
    if (camBtn && cameraMode) {
      camBtn.textContent = cameraMode === 'nose' ? '📷 机头视角 [C]' : '🎥 追尾视角 [C]';
    }
    const helpBtn = document.getElementById('btn-help');
    if (helpBtn) {
      helpBtn.classList.toggle('active', uiState.showHelp);
    }
  }

  function handleRespawnRunway() {
    unlockAudio();
    physics.resetToRunway();
    aircraft.reset();
    physics.updateCamera(camera, 0.016);
    syncToolbarUI(physics.state.cameraMode);
  }

  function handleRespawnAir() {
    unlockAudio();
    physics.resetToAir();
    aircraft.reset();
    physics.updateCamera(camera, 0.016);
    syncToolbarUI(physics.state.cameraMode);
  }

  function handleToggleCamera() {
    unlockAudio();
    const mode = physics.toggleCameraMode();
    physics.updateCamera(camera, 0.016);
    syncToolbarUI(mode);
  }

  function handleToggleMute() {
    unlockAudio();
    uiState.muted = audio.toggleMute();
    syncToolbarUI(physics.state.cameraMode);
  }

  function handleResetRings() {
    unlockAudio();
    world.resetRings();
    uiState.scoreFlashTimer = 0;
    uiState.lastRingLabel = '';
  }

  function handleToggleHelp() {
    uiState.showHelp = !uiState.showHelp;
    syncToolbarUI(physics.state.cameraMode);
  }

  const PREVENT_CODES = new Set([
    'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
  ]);

  window.addEventListener('keydown', (e) => {
    unlockAudio();
    if (PREVENT_CODES.has(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'KeyC') {
        handleToggleCamera();
        return;
      }
      if (e.code === 'KeyR') {
        if (e.shiftKey) {
          handleRespawnAir();
        } else {
          handleRespawnRunway();
        }
        return;
      }
      if (e.code === 'KeyB') {
        handleRespawnAir();
        return;
      }
      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }
      if (e.code === 'KeyH') {
        handleToggleHelp();
        return;
      }
    }
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  window.addEventListener('pointerdown', () => {
    unlockAudio();
  });

  // Wire floating quick-control buttons (blur after click so space/enter never re-triggers them)
  function bindButton(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
      el.blur();
    });
  }
  bindButton('btn-mute', handleToggleMute);
  bindButton('btn-cam', handleToggleCamera);
  bindButton('btn-runway', handleRespawnRunway);
  bindButton('btn-air', handleRespawnAir);
  bindButton('btn-rings', handleResetRings);
  bindButton('btn-help', handleToggleHelp);

  // --- Resize Handler ---
  function handleResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    hud.resize(w, h);
  }
  window.addEventListener('resize', handleResize);
  handleResize();

  // Read live flight input vector from active keys
  function readInput() {
    // W = pitch down (-1), S = pull up (+1)
    let pitch = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitch -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1;

    // A = roll left (-1), D = roll right (+1)
    let roll = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;

    // Q = yaw left (-1), E = yaw right (+1)
    let yaw = 0;
    if (keys.has('KeyQ')) yaw -= 1;
    if (keys.has('KeyE')) yaw += 1;

    // Shift = increase throttle (+1), Ctrl = decrease throttle (-1)
    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;

    return { pitch, roll, yaw, throttleDelta };
  }

  // Initial pose sync before first frame
  physics.resetToRunway();
  const initTelemetry = physics.getTelemetry();
  aircraft.update(0.016, {
    position: initTelemetry.position,
    quaternion: initTelemetry.quaternion,
    throttle: initTelemetry.throttle,
    airspeed: initTelemetry.airspeedMps,
    pitchInput: 0,
    rollInput: 0,
    yawInput: 0,
    gLoad: initTelemetry.gLoad,
    turnRate: initTelemetry.turnRate,
    isGrounded: initTelemetry.isGrounded,
    crashed: initTelemetry.crashed,
  });
  physics.updateCamera(camera, 0.016);
  syncToolbarUI(initTelemetry.cameraMode);

  // --- Main Simulation Loop ---
  let lastTimeMs = performance.now();
  let frameCount = 0;

  function stepSimulation(dt, overrideInput = null, renderFrame = true) {
    const safeDt = Math.min(Math.max(dt, 1 / 240), 0.05);
    uiState.elapsedSeconds += safeDt;
    if (uiState.scoreFlashTimer > 0) {
      uiState.scoreFlashTimer = Math.max(0, uiState.scoreFlashTimer - safeDt);
    }

    const input = overrideInput || readInput();

    // 1. Flight physics & exact terrain/sea collision
    const crashEvent = physics.update(safeDt, input);
    if (crashEvent) {
      aircraft.triggerCrash(crashEvent.position, crashEvent.type);
      audio.playCrash(crashEvent.type);
    }

    const telemetry = physics.getTelemetry();

    // 2. Aircraft 3D pose, propeller disc, control surfaces, contrails & crash sparks
    aircraft.update(safeDt, {
      position: telemetry.position,
      quaternion: telemetry.quaternion,
      throttle: telemetry.throttle,
      airspeed: telemetry.airspeedMps,
      pitchInput: input.pitch,
      rollInput: input.roll,
      yawInput: input.yaw,
      gLoad: telemetry.gLoad,
      turnRate: telemetry.turnRate,
      isGrounded: telemetry.isGrounded,
      crashed: telemetry.crashed,
    });

    // 3. World animation (ocean shimmer, clouds, runway strobes, rings & bursts)
    world.update(safeDt, uiState.elapsedSeconds, telemetry.position);

    // 4. Golden ring pass-through scoring
    if (!telemetry.crashed) {
      const ringPass = world.checkRingPass(telemetry.prevPosition, telemetry.position);
      if (ringPass && ringPass.passed) {
        audio.playRingScore(ringPass.collectedCount);
        uiState.scoreFlashTimer = 2.4;
        uiState.lastRingLabel = ringPass.ring ? ringPass.ring.label : '';
      }
    }

    // 5. Dual camera controller (Elastic Chase / First-Person Nose)
    physics.updateCamera(camera, safeDt);

    // 6. Procedural Web Audio propeller engine & stall alert
    audio.update(safeDt, telemetry);

    // 7. Render 3D scene & 2D aviation HUD
    if (renderFrame) {
      renderer.render(scene, camera);
      hud.render(telemetry, world.getProgress(), uiState);
      frameCount++;
    }
    return telemetry;
  }

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = (nowMs - lastTimeMs) * 0.001;
    lastTimeMs = nowMs;
    stepSimulation(dt);
  }
  requestAnimationFrame(animate);

  // Expose structured runtime handle for inspection & E2E automated verification
  const api = {
    THREE,
    scene,
    camera,
    renderer,
    world,
    aircraft,
    physics,
    hud,
    audio,
    uiState,
    getFrameCount: () => frameCount,
    getTelemetry: () => physics.getTelemetry(),
    getProgress: () => world.getProgress(),
    stepSimulation,
    respawnRunway: handleRespawnRunway,
    respawnAir: handleRespawnAir,
    toggleCamera: handleToggleCamera,
    toggleMute: handleToggleMute,
    resetRings: handleResetRings,
  };
  window.__SKYVOYAGER__ = api;
  return api;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => bootSkyVoyager());
  } else {
    bootSkyVoyager();
  }
}
