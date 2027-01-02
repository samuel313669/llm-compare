import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SIMULATION_CONFIG } from './data/solarData.js';
import { createSolarSystemScene } from './scene/celestialSystem.js';
import { createHudController } from './ui/hudController.js';

const container = document.getElementById('canvas-container');
const hudRoot = document.getElementById('hud-root');
const labelsLayer = document.getElementById('labels-layer');

const solarScene = createSolarSystemScene(container);

const controls = new OrbitControls(solarScene.camera, solarScene.renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.95;
controls.panSpeed = 0.7;
controls.minDistance = 8;
controls.maxDistance = 680;
controls.target.set(...SIMULATION_CONFIG.overviewTarget);
controls.update();

const simState = {
  paused: false,
  speed: SIMULATION_CONFIG.defaultSpeed,
  simDays: 0,
  orbitsVisible: true,
  labelsVisible: true,
};

const hudController = createHudController({
  solarScene,
  controls,
  simState,
  hudRoot,
  labelsLayer,
});

let lastFrameTime = performance.now();

function animateSolarSystem(now) {
  requestAnimationFrame(animateSolarSystem);
  const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.1);
  lastFrameTime = now;

  const deltaDays = solarScene.update(dt, simState);
  simState.simDays += deltaDays;

  hudController.update(dt);
  solarScene.render();
}

window.addEventListener('resize', () => {
  solarScene.resize(window.innerWidth, window.innerHeight);
  hudController.update(0);
});

requestAnimationFrame(animateSolarSystem);

window.__SOLAR_APP__ = {
  stage: 4,
  THREE,
  threeRevision: THREE.REVISION,
  hasOrbitControls: typeof OrbitControls === 'function',
  solarScene,
  controls,
  simState,
  hudController,
};
