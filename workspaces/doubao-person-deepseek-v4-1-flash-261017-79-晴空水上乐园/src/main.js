import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { VoxelBuilder } from './core/voxel.js';
import { createSky, createClouds, SUN_DIR } from './world/sky.js';
import { createSea, buildEnvironment } from './world/environment.js';
import { buildGrounds } from './world/grounds.js';
import { buildEntrance } from './world/entrance.js';
import { buildFoodStreet } from './world/food.js';
import { buildLandscape } from './world/landscape.js';

const app = document.getElementById('app');

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

// ---------------------------------------------------------------------------
// Scene & camera
// ---------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfefff, 320, 1250);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.25, 2800);
camera.position.set(158, 122, 262);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 6, -12);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.enablePan = false;
controls.minDistance = 10;
controls.maxDistance = 560;
controls.maxPolarAngle = Math.PI * 0.487;
controls.minPolarAngle = 0.12;
controls.update();

// ---------------------------------------------------------------------------
// Lighting — high summer afternoon, soft shadows, cool bounce
// ---------------------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xcdeeff, 0xffedd2, 0.72);
scene.add(hemi);

const ambient = new THREE.AmbientLight(0x9bd8ff, 0.14);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff1d4, 1.6);
sun.position.copy(SUN_DIR).multiplyScalar(360);
sun.target.position.set(0, 0, -10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 40;
sun.shadow.camera.far = 760;
sun.shadow.camera.left = -205;
sun.shadow.camera.right = 205;
sun.shadow.camera.top = 205;
sun.shadow.camera.bottom = -205;
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.075;
scene.add(sun);
scene.add(sun.target);

// soft bounce fill from the white/water side (front-right low)
const bounce = new THREE.DirectionalLight(0xb8f1ff, 0.24);
bounce.position.set(160, 60, 180);
bounce.target.position.set(0, 12, -10);
scene.add(bounce, bounce.target);

// Sky environment for glossy reflections
function makeEnvMap() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#168ee7');
  g.addColorStop(0.38, '#5fcfff');
  g.addColorStop(0.5, '#e8fbff');
  g.addColorStop(0.56, '#9cefe9');
  g.addColorStop(1, '#2bb6cf');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // sun patch
  const sg = ctx.createRadialGradient(270, 150, 4, 270, 150, 110);
  sg.addColorStop(0, 'rgba(255,255,240,1)');
  sg.addColorStop(0.35, 'rgba(255,246,205,0.7)');
  sg.addColorStop(1, 'rgba(255,246,205,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(120, 0, 300, 300);
  // soft white cloud bands near horizon
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 9; i++) {
    const x = i * 125 + 30;
    ctx.beginPath();
    ctx.ellipse(x, 238 + (i % 2) * 10, 58, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  return rt.texture;
}
scene.environment = makeEnvMap();
if ('environmentIntensity' in scene) scene.environmentIntensity = 0.28;

// ---------------------------------------------------------------------------
// World assembly (phase 1: terrain, mountain, bay, skyline, sky, sea, clouds)
// ---------------------------------------------------------------------------
const sky = createSky(scene);
const clouds = createClouds(scene);
const sea = createSea(scene);

const world = new VoxelBuilder();
const colliders = [];
const envDynamics = buildEnvironment(world, scene);
buildGrounds(world);
buildEntrance(world, scene, colliders);
buildFoodStreet(world, scene, colliders);
buildLandscape(world);

const staticGroup = world.toGroup();
scene.add(staticGroup);

const worldStats = {
  boxes: world.boxCount,
  byMaterial: Object.fromEntries(
    [...world.buckets.entries()].map(([k, b]) => [k, b.pos.length / 9])
  ),
};

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
let sceneTime = 0;
let lastFrame = performance.now();
let frames = 0;

function update(t) {
  sky.update(t);
  clouds.update(t);
  sea.update(t);
  envDynamics.update(t);
}

function renderFrame() {
  renderer.render(scene, camera);
  frames++;
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  sceneTime += dt;
  update(sceneTime);
  controls.update();
  renderFrame();
  requestAnimationFrame(tick);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// initial render + start
update(0);
renderFrame();
renderer.shadowMap.autoUpdate = false;
window.__park = {
  ready: true,
  scene,
  camera,
  renderer,
  controls,
  stats: worldStats,
  get time() { return sceneTime; },
  get frames() { return frames; },
};
window.__APP_READY__ = true;
requestAnimationFrame((now) => {
  lastFrame = now;
  tick(now);
});