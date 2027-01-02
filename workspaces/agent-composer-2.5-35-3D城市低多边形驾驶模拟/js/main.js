import * as THREE from 'three';
import { buildCity, spawnCones, spawnCoins } from './city.js';
import { createVehicle, updateVehicle, updateCones, updateCoins, coneCarHits, pushCone } from './vehicle.js';
import { createDriftSmoke, createSkidMarks, createScreenShake } from './effects.js';
import { createLighting } from './lighting.js';
import { createChaseCamera } from './camera.js';
import { bindHud } from './hud.js';
import { DAY_KEY, CAM_KEY, GRID, HALF } from './config.js';

const canvas = document.getElementById('game');
const loading = document.getElementById('loading');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x7ec8f0);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x7ec8f0, 80, 220);

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  400,
);
const chase = createChaseCamera(camera, canvas);

const city = buildCity(scene);
const vehicle = createVehicle();
scene.add(vehicle.mesh);
vehicle.mesh.position.set(0, 0, 25);
vehicle.state.x = 0;
vehicle.state.z = 25;

const cones = spawnCones(scene);
const coins = spawnCoins(scene);

const lighting = createLighting(scene, vehicle.mesh);
lighting.setCityLights(city.windowMeshes, city.neonMeshes);

const smoke = createDriftSmoke(scene);
const skids = createSkidMarks(scene);
const shake = createScreenShake(camera);

const hud = bindHud();
hud.setCoinTotal(coins.length);

const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === DAY_KEY) lighting.toggle();
  if (e.code === CAM_KEY) chase.cycle();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

let driftScore = 0;
let coinsCollected = 0;
let skidTimer = 0;

const clock = new THREE.Clock();

function readInput() {
  const forward = keys.has('KeyW') ? 1 : 0;
  const brake = keys.has('KeyS') ? 1 : 0;
  const steer =
    (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const handbrake = keys.has('Space');
  return { forward, brake, steer, handbrake };
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const input = readInput();

  const drive = updateVehicle(
    vehicle,
    input,
    dt,
    city.colliders,
    () => shake.bump(0.5),
  );

  const hitCone = coneCarHits(cones, vehicle.state.x, vehicle.state.z);
  if (hitCone) pushCone(hitCone, vehicle.state.x, vehicle.state.z, drive.speed);
  updateCones(cones, dt, city.colliders);

  const got = updateCoins(
    coins,
    vehicle.state.x,
    vehicle.state.z,
    dt,
    () => {},
  );
  coinsCollected += got;

  if (drive.drifting) {
    driftScore += Math.abs(drive.speed) * dt * 4;
    for (const p of drive.rearWheelWorld) {
      smoke.emit(p.x, 0.2, p.z);
      skidTimer -= dt;
      if (skidTimer <= 0) {
        skids.add(p.x, p.z, vehicle.state.yaw);
        skidTimer = 0.08;
      }
    }
  }

  smoke.update(dt);
  skids.update(dt);
  lighting.update(dt, renderer);
  chase.update(dt, vehicle.state.x, vehicle.state.y, vehicle.state.z, vehicle.state.yaw);
  shake.update(dt);

  hud.update({
    kmh: drive.kmh,
    driftScore,
    coinsCollected,
    coinTotal: coins.length,
    carX: vehicle.state.x,
    carZ: vehicle.state.z,
    yaw: vehicle.state.yaw,
  });

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

window.__POLYDRIVE__ = {
  ready: true,
  phase: 7,
  GRID,
  HALF,
  get vehicle() {
    return {
      x: vehicle.state.x,
      z: vehicle.state.z,
      speed: vehicle.state.speed,
      kmh: Math.abs(vehicle.state.speed) * 3.6,
    };
  },
  get city() {
    return {
      grid: GRID,
      colliderCount: city.colliders.length,
      coinCount: coins.length,
      coneCount: cones.length,
    };
  },
  get hud() {
    return { driftScore, coinsCollected };
  },
  get lighting() {
    return { isNight: lighting.isNight };
  },
  get cameraMode() {
    return chase.mode;
  },
  api: {
    pressKey(code) {
      keys.add(code);
    },
    releaseKey(code) {
      keys.delete(code);
    },
    toggleNight() {
      return lighting.toggle();
    },
    cycleCamera() {
      return chase.cycle();
    },
    simulateFrame(dt = 0.016) {
      clock.getDelta();
      const input = readInput();
      updateVehicle(vehicle, input, dt, city.colliders, () => {});
      chase.update(dt, vehicle.state.x, vehicle.state.y, vehicle.state.z, vehicle.state.yaw);
    },
  },
};

loading.classList.add('hidden');
hud.show();
tick();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});