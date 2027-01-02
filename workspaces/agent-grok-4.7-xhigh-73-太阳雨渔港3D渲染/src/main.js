import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSky } from './sky.js';
import { createWorld } from './world.js';
import { createWater } from './water.js';
import { createBoats } from './boats.js';
import { createBuildings } from './buildings.js';
import { createProps } from './props.js';
import { createLighthouse } from './lighthouse.js';
import { createLife } from './life.js';
import { createWeather } from './weather.js';
import { applyTourCamera, createVideoExport } from './tour.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0xd8f1f2, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 120);
camera.position.set(13.8, 8.2, 16.4);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(-0.8, 0.7, 0.2);
controls.minDistance = 3.2;
controls.maxDistance = 38;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minPolarAngle = 0.12;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.PAN,
};

const sky = createSky(scene);
const world = createWorld(scene);
const water = createWater(scene);
const boats = createBoats(scene);
const buildings = createBuildings(scene);
const props = createProps(scene);
const lighthouse = createLighthouse(scene);
const life = createLife(scene);
const weather = createWeather(scene);

let exportMode = false;
let simTime = 0;
let lastNow = performance.now();
window.__PAUSE = false;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function renderScene(t) {
  const wx = weather.update(t);
  sky.update(t, wx.cloud);
  world.update(t, wx.wind);
  water.update(t, camera, wx.wind, wx.cloud);
  boats.update(t, wx.wind, 0);
  buildings.update(t, wx.cloud);
  props.update(t, wx.wind, wx.rain);
  lighthouse.update(t, wx.cloud);
  life.update(t, wx.rain, wx.wind);
  renderer.render(scene, camera);
}

function renderAt(t) {
  simTime = t;
  if (exportMode) applyTourCamera(camera, controls, t);
  const dist = camera.position.distanceTo(controls.target);
  life.notifyZoom(dist);
  renderScene(t);
}

function setExportMode(on) {
  exportMode = on;
  controls.enabled = !on;
  if (!on) {
    camera.position.set(13.8, 8.2, 16.4);
    controls.target.set(-0.8, 0.7, 0.2);
    controls.update();
    lastNow = performance.now();
  }
}

createVideoExport({ renderAt, setExportMode });

function tick(now) {
  requestAnimationFrame(tick);
  if (exportMode) return;
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  simTime += dt;
  if (window.__PAUSE) {
    renderer.render(scene, camera);
    return;
  }
  controls.update();
  const dist = camera.position.distanceTo(controls.target);
  life.notifyZoom(dist);
  renderScene(simTime);
}

renderScene(0);
requestAnimationFrame(tick);

window.__HARBOR_READY = true;
window.__SCENE = scene;
window.__CAMERA = camera;
window.__CONTROLS = controls;
