import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTrackData, buildTrackGroup } from './track.js';
import { CoasterPhysics, CAR_COUNT } from './physics.js';
import { buildCoasterTrain } from './train.js';
import { buildSunsetEnvironment } from './environment.js';
import { CoasterAudio } from './audio.js';
import { CameraAndHudController } from './cameraAndHud.js';

function initSunsetCoasterApp() {
  const container = document.getElementById('canvas-container');

  // WebGL Renderer tuned for painterly sunset HDR tone mapping & 60 FPS performance
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.12,
    2600
  );

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enabled = false;

  // Stage 1: Precision Closed-Loop Track & Instanced Steel Support Structure
  const track = createTrackData(2200);
  const trackBuild = buildTrackGroup(track);
  scene.add(trackBuild.group);

  // Stage 2: Conservation-of-Energy Physics & 4-Car Articulated Coaster Train
  const physics = new CoasterPhysics(track);
  const train = buildCoasterTrain(CAR_COUNT);
  scene.add(train.group);
  train.updateFromPhysics(physics, 0);

  // Stage 3A: Sunset Skybox, Reflective Lake, Distant Mountains, Trees, Ferris Wheel & Neon Tunnel
  const environment = buildSunsetEnvironment(scene, track);

  // Stage 3B: Procedural Web Audio Sound Synthesizer
  const audio = new CoasterAudio();

  // Stage 3C: Multi-Camera Controller (First-Person / Chase / Free Orbit) & Glassmorphic HUD
  const hud = new CameraAndHudController({
    camera,
    controls,
    train,
    physics,
    audio,
  });

  // Initial sync so the very first rendered frame is fully positioned & populated
  environment.update(0, 0.016, physics);
  hud.update(0, 0.016);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let autoRender = true;

  // Expose read-only diagnostic handle for automated Playwright verification
  window.__THREE__ = THREE;
  window.__COASTER_DEBUG__ = {
    stage: 4,
    scene,
    camera,
    controls,
    renderer,
    track,
    trackBuild,
    physics,
    train,
    environment,
    audio,
    hud,
    setAutoRender(enabled) {
      autoRender = Boolean(enabled);
    },
  };

  let prevTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
    prevTime = now;
    if (!autoRender) return;
    const timeSec = now * 0.001;

    if (!hud.isPaused()) {
      physics.step(dt);
      train.updateFromPhysics(physics, timeSec);
      audio.update(physics, dt);
    }

    environment.update(timeSec, dt, physics);
    hud.update(timeSec, dt);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

initSunsetCoasterApp();
