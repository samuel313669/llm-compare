import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SHARED_UNIFORMS } from './scene/materials.js';
import { createPostPipeline } from './scene/postprocess.js';
import { buildBaseAndTerrain } from './scene/baseAndTerrain.js';
import { buildAtelier } from './scene/atelier.js';
import { buildAtelierInterior } from './scene/atelierInterior.js';
import { buildShrine } from './scene/shrine.js';
import { buildPondAndGarden } from './scene/pondAndGarden.js';
import { buildFoliageAndSky } from './scene/foliageAndSky.js';
import { buildCreatures } from './scene/creatures.js';
import { createViewpointController } from './camera/viewpoints.js';
import { setupVideoExport } from './camera/tour.js';

const canvas = document.getElementById('scene-canvas');
const host = document.getElementById('scene-host');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd8e8f3, 0.0052);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.15, 220);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.screenSpacePanning = false;
controls.panSpeed = 0.72;
controls.rotateSpeed = 0.75;
controls.zoomSpeed = 0.9;

// =========================================================================
// LIGHTING RIG: LATE AUTUMN OBLIQUE SUN + BLUE-VIOLET SHADOW AMBIENT
// =========================================================================
const hemiLight = new THREE.HemisphereLight(0xbce3ff, 0x675b8c, 0.90);
scene.add(hemiLight);

// Oblique sun from back-left-behind Ginkgo shining onto courtyard & pond
const sunLight = new THREE.DirectionalLight(0xffcb7d, 2.45);
sunLight.position.set(-7.0, 18.5, -23.0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 64;
sunLight.shadow.camera.left = -16.5;
sunLight.shadow.camera.right = 16.5;
sunLight.shadow.camera.top = 16.5;
sunLight.shadow.camera.bottom = -16.5;
sunLight.shadow.bias = -0.00055;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);

SHARED_UNIFORMS.uSunDir.value.copy(sunLight.position).normalize();

// Subtle cool front fill so cutaway soil strata & shaded facades keep crisp cel contrast
const fillLight = new THREE.DirectionalLight(0xa3c9f5, 0.36);
fillLight.position.set(11.0, 7.0, 17.0);
scene.add(fillLight);

// =========================================================================
// BUILD ALL DIORAMA MODULES
// =========================================================================
buildBaseAndTerrain(scene);
const atelier = buildAtelier(scene);
const atelierInterior = buildAtelierInterior(scene);
const shrine = buildShrine(scene);
const pondAndGarden = buildPondAndGarden(scene);
const foliageAndSky = buildFoliageAndSky(scene, sunLight);
const creatures = buildCreatures(scene);

// =========================================================================
// POST-PROCESSING & VIEWPOINT / VIDEO EXPORT CONTROLLERS
// =========================================================================
const post = createPostPipeline(renderer, scene, camera);
const viewpoints = createViewpointController(camera, controls);

function evaluateScene(t, isExport = false) {
  SHARED_UNIFORMS.uTime.value = t;
  foliageAndSky.update(t);
  const gustAtFn = (x, z) => foliageAndSky.gustAt(x, z, t);
  const gustAtStudio = gustAtFn(-8.0, -4.5);
  const cloudCover = foliageAndSky.getCloudState(t).strength;

  atelier.update(t, gustAtStudio, cloudCover);
  atelierInterior.update(t, gustAtStudio);
  shrine.update(t, gustAtFn);
  pondAndGarden.update(t, gustAtFn);
  creatures.update(t, gustAtFn, camera.position, isExport);
}

let lastW = 0;
let lastH = 0;
let lastPr = 0;

function updateSize() {
  const w = Math.max(1, host.clientWidth || window.innerWidth);
  const h = Math.max(1, host.clientHeight || window.innerHeight);
  const pr = w >= 2560 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  if (w === lastW && h === lastH && pr === lastPr) return;
  lastW = w;
  lastH = h;
  lastPr = pr;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  post.setSize(w, h, pr);
}

updateSize();
const ro = new ResizeObserver(() => updateSize());
ro.observe(host);
window.addEventListener('resize', updateSize);

let simTime = 0;
let lastRealMs = performance.now();
let rafId = 0;
let pausedLoop = false;

function renderFrame() {
  updateSize();
  post.render();
}

function tick(nowMs) {
  if (pausedLoop) return;
  const rawDt = (nowMs - lastRealMs) * 0.001;
  lastRealMs = nowMs;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  simTime += dt;

  const tStart = performance.now();
  updateSize();
  viewpoints.update(dt);
  evaluateScene(simTime, false);
  renderFrame();
  const frameMs = performance.now() - tStart;

  if (pausedLoop) return;
  if (frameMs > 45) {
    rafId = setTimeout(() => {
      if (!pausedLoop) rafId = requestAnimationFrame(tick);
    }, 35);
  } else {
    rafId = requestAnimationFrame(tick);
  }
}

function setPausedLoop(pause) {
  pausedLoop = pause;
  if (pause) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      rafId = 0;
    }
  } else {
    lastRealMs = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }
}

setupVideoExport({
  camera,
  controls,
  viewpoints,
  renderer,
  evaluateScene,
  renderFrame,
  setPausedLoop,
});

// Schedule initial render cleanly after module script returns so domcontentloaded never stalls
evaluateScene(0, false);
rafId = requestAnimationFrame(tick);
