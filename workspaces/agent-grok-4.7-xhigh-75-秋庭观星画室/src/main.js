import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { initMaterials, camPosUniform } from './lib.js';
import { buildWorld } from './build.js';
import { createLife } from './life.js';
import { SPOTS, TOUR_DURATION, createView, bindUI } from './view.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9d7e4, 28, 70);

const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 160);
camera.position.set(1.8, 13.6, 25.2);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(...SPOTS[0].target);
controls.maxDistance = SPOTS[0].max;
controls.minDistance = SPOTS[0].min;
controls.minPolarAngle = SPOTS[0].minPol;
controls.maxPolarAngle = SPOTS[0].maxPol;
controls.update();

initMaterials();
const { anim } = buildWorld(scene);

const hemi = new THREE.HemisphereLight(0xb9d4f0, 0x6a5a88, 0.72);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd7a0, 1.55);
sun.position.set(-6, 14, -10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 50;
sun.shadow.camera.left = -18;
sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18;
sun.shadow.camera.bottom = -18;
sun.shadow.bias = -0.0008;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8aa0d8, 0.42);
fill.position.set(8, 6, 10);
scene.add(fill);
const globeLight = new THREE.PointLight(0x8fd4ff, 1.4, 6, 2);
globeLight.position.set(-7.9, 1.55, -4.4);
scene.add(globeLight);
const warm = new THREE.PointLight(0xffc888, 0.45, 5, 2);
warm.position.set(-8.0, 1.8, -4.2);
scene.add(warm);

const life = createLife(anim);
let ui;
const view = createView(camera, controls, {
  setActive(id) { ui && ui.setActive(id); },
});
ui = bindUI(view);
view.applySpot(SPOTS[0], true);

let simTime = 0;
let last = performance.now();
let exportMode = false;
let running = true;

function resize() {
  const w = Math.min(window.innerWidth, 3840);
  const h = Math.min(window.innerHeight, 2160);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function renderFrame(dt) {
  const info = life.update(simTime, camera, dt);
  sun.intensity = 1.15 + 0.4 * info.cloudLight;
  hemi.intensity = 0.5 + 0.22 * info.cloudLight;
  globeLight.intensity = 1.1 + (1 - info.cloudLight) * 1.1;
  camPosUniform.value.copy(camera.position);
  if (!exportMode) {
    view.update(dt);
    if (!view.isTweening) controls.update();
    if (camera.position.y < 0.12 && view.current.id !== 'section') camera.position.y = 0.12;
  }
  renderer.render(scene, camera);
}

function loop(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!exportMode) simTime += dt;
  renderFrame(exportMode ? 0 : dt);
  requestAnimationFrame(loop);
}

window.videoExport = {
  runs: ['tour'],
  async begin(name, { fps } = { fps: 60 }) {
    if (name !== 'tour') throw new Error('unknown run');
    exportMode = true;
    view.setExporting(true);
    ui.setExporting(true);
    simTime = 0;
    view.applyTour(0);
    renderFrame(0);
    const rate = fps || 60;
    return { frames: Math.round(TOUR_DURATION * rate), fps: rate };
  },
  async frame(i) {
    const fps = window.videoExport._fps || 60;
    simTime = i / fps;
    view.applyTour(simTime);
    renderFrame(1 / fps);
  },
  end() {
    exportMode = false;
    view.setExporting(false);
    ui.setExporting(false);
    view.applySpot(SPOTS[0], true);
  },
};

const _begin = window.videoExport.begin;
window.videoExport.begin = async (name, opts = {}) => {
  const res = await _begin(name, opts);
  window.videoExport._fps = res.fps;
  return res;
};

requestAnimationFrame((t) => {
  last = t;
  loop(t);
  document.getElementById('loading').classList.add('hidden');
});
