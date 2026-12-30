import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { createMaterialLibrary } from './textures.js';
import { buildEnvironment } from './environment.js';
import { buildMainIsland } from './mainIsland.js';
import { buildCityWalls } from './cityWalls.js';
import { buildLowerCity } from './lowerCity.js';
import { buildSanctuary } from './sanctuary.js';
import { buildWaterSystem } from './waterSystem.js';
import { buildSatelliteIslands } from './satelliteIslands.js';
import { buildBridgesAndRing } from './bridgesAndRing.js';
import { createViewpointManager } from './viewpoints.js';
import { createAnimationController } from './animation.js';
import { TOUR_DURATION, applyTourCamera } from './tour.js';
import { bakeStaticMeshes } from './bakeStatic.js';

const canvas = document.getElementById('scene-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const gl = renderer.getContext();
const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
const gpuDesc = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '') : '';
const isSoftwareGL = /swiftshader|llvmpipe|software/i.test(gpuDesc);
if (isSoftwareGL) {
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / Math.max(window.innerHeight, 1),
  0.8,
  1800
);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.72;

// Build procedural PBR materials & full world geometry
const mats = createMaterialLibrary();
const env = buildEnvironment(scene, mats);
const mainIsland = buildMainIsland(scene, mats);
const cityWalls = buildCityWalls(scene, mats);
const lowerCity = buildLowerCity(scene, mats);
const sanctuary = buildSanctuary(scene, mats);
const waterSystem = buildWaterSystem(scene, mats);
const satelliteIslands = buildSatelliteIslands(scene, mats);
buildBridgesAndRing(scene, mats);

// Collapse ~3,000 static geometry objects into ~28 batched draw calls
const bakedStats = bakeStaticMeshes(scene);

const animCtrl = createAnimationController({
  env,
  mainIsland,
  cityWalls,
  lowerCity,
  sanctuary,
  waterSystem,
  satelliteIslands,
});

const viewpoints = createViewpointManager(camera, controls);

function handleResize() {
  const w = Math.min(window.innerWidth || 1440, 3840);
  const h = Math.min(window.innerHeight || 900, 2160);
  const dpr = isSoftwareGL || w * h > 2560 * 1440 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', handleResize);
handleResize();

let isExportMode = false;
let exportFps = 60;
let startTimeMs = performance.now();
let savedCameraState = null;
const _syncPixel = new Uint8Array(4);

function renderFrame(syncRaster = false) {
  renderer.render(scene, camera);
  if (syncRaster) {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _syncPixel);
  }
}

// Interactive render loop (halted cleanly during videoExport mode)
function animate(nowMs) {
  if (isExportMode) {
    setTimeout(() => requestAnimationFrame(animate), 220);
    return;
  }
  const t = (nowMs - startTimeMs) * 0.001;
  viewpoints.updateTransition(nowMs);
  animCtrl.evaluateAtTime(t, camera);
  renderFrame(isSoftwareGL);

  if (isSoftwareGL) {
    setTimeout(() => requestAnimationFrame(animate), 80);
  } else {
    requestAnimationFrame(animate);
  }
}

// Initial deterministic frame draw right away
animCtrl.evaluateAtTime(0, camera);
renderFrame(isSoftwareGL);
requestAnimationFrame(animate);

// =============================================================================
// Video Export API (`window.videoExport`) per specification §14.3
// =============================================================================
window.videoExport = {
  runs: ['tour'],

  async begin(run, opts = {}) {
    if (run !== 'tour') {
      throw new Error(`Unsupported videoExport run: ${run}`);
    }
    exportFps = Number(opts.fps) > 0 ? Number(opts.fps) : 60;
    isExportMode = true;
    document.body.classList.add('is-exporting');
    controls.enabled = false;

    savedCameraState = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      vpIndex: viewpoints.getActiveIndex(),
    };

    handleResize();
    const frames = Math.round(TOUR_DURATION * exportFps);
    applyTourCamera(0, camera);
    animCtrl.evaluateAtTime(0, camera);
    renderFrame(true);
    return { frames };
  },

  async frame(i) {
    if (!isExportMode) return;
    const t = i / exportFps;
    applyTourCamera(t, camera);
    animCtrl.evaluateAtTime(t, camera);
    renderFrame(true);
  },

  end() {
    isExportMode = false;
    document.body.classList.remove('is-exporting');
    controls.enabled = true;
    if (savedCameraState) {
      camera.position.copy(savedCameraState.pos);
      controls.target.copy(savedCameraState.target);
      controls.update();
      savedCameraState = null;
    } else {
      viewpoints.selectViewpoint(0, false);
    }
    startTimeMs = performance.now();
  },
};

// Expose minimal read-only inspection helper for verification tests
window.__citadelDebug = {
  getViewpoints: () => viewpoints.getViewpoints().map((v) => v.name),
  selectViewpoint: (idx) => {
    viewpoints.selectViewpoint(idx, false);
    animCtrl.evaluateAtTime(0, camera);
    renderFrame(isSoftwareGL);
  },
  getCameraInfo: () => ({
    isPerspective: camera.isPerspectiveCamera,
    pos: camera.position.toArray(),
    target: controls.target.toArray(),
    bakedStats,
    drawCalls: renderer.info.render.calls,
    isSoftwareGL,
  }),
};
