import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { createVoxelMaterialSet } from './voxel/materials.js';
import { createVoxelFloatMeshes, createAnimatedPalmCrownTemplate } from './voxel/prefabs.js';
import { SkyAndEnvironment } from './sky/SkyAndEnv.js';
import { WaterSystem } from './water/WaterSystem.js';
import { LAZY_RIVER_POINTS, buildParkBaseTerrain } from './park/layout.js';
import { buildFrontZones } from './park/frontZones.js';
import { buildMidZones } from './park/midZones.js';
import { buildBackZones } from './park/backZones.js';
import { ViewpointController, VIEWPOINTS } from './camera/viewpoints.js';
import { TOUR_DURATION, applyTourCameraAt } from './camera/tour.js';

// Feature-detect native Popover support only if missing
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

const canvas = document.getElementById('park-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.10;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const glCtx = renderer.getContext();
const dbgExt = glCtx.getExtension('WEBGL_debug_renderer_info');
const glRendererName = dbgExt ? String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '') : '';
const isSoftwareGL = /swiftshader|llvmpipe|software/i.test(glRendererName);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcff2ff);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 2200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.95;
controls.panSpeed = 0.8;
controls.maxPolarAngle = Math.PI * 0.475;
controls.minPolarAngle = 0.08;

function handleResize() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const rawDpr = window.devicePixelRatio || 1;
  const maxDpr = w * h > 2560 * 1440 ? 1 : Math.min(rawDpr, 2);
  renderer.setPixelRatio(maxDpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
handleResize();
window.addEventListener('resize', handleResize);

// ============================================================================
// Summer Early-Afternoon Anime Lighting (High Warm Sun + Sky Fill + Bounce)
// ============================================================================
const hemiLight = new THREE.HemisphereLight(0x88dcff, 0xa8f1ff, 1.25);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffdf2, 2.05);
sunLight.position.set(112, 168, 82);
sunLight.castShadow = true;
const shadowRes = isSoftwareGL ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 520;
sunLight.shadow.camera.left = -195;
sunLight.shadow.camera.right = 195;
sunLight.shadow.camera.top = 175;
sunLight.shadow.camera.bottom = -175;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.04;
scene.add(sunLight);

// ============================================================================
// Assemble World, Voxel Zones, Water System, Animated Palms & Rides
// ============================================================================
const materialSet = createVoxelMaterialSet(0.25);
const floatMeshes = createVoxelFloatMeshes(materialSet);

const skyEnv = new SkyAndEnvironment(scene, materialSet);
scene.add(buildParkBaseTerrain(materialSet));

const waterSystem = new WaterSystem(scene, LAZY_RIVER_POINTS);
const palmCrownAnchors = [];

const frontZone = buildFrontZones(scene, materialSet, waterSystem, palmCrownAnchors);
const midZone = buildMidZones(scene, materialSet, waterSystem, floatMeshes, palmCrownAnchors);
const backZone = buildBackZones(scene, materialSet, waterSystem, floatMeshes, palmCrownAnchors);

// Instantiate gently swaying voxel palm crowns across the whole park
const palmCrownTemplate = createAnimatedPalmCrownTemplate(materialSet, 3.2);
const animatedPalms = [];
for (const anchor of palmCrownAnchors) {
  const crown = palmCrownTemplate.clone();
  crown.position.set(anchor.x, anchor.y, anchor.z);
  crown.scale.setScalar(anchor.scale);
  crown.rotation.y = (anchor.seed * 1.37) % (Math.PI * 2);
  scene.add(crown);
  animatedPalms.push({ mesh: crown, seed: anchor.seed });
}

// ============================================================================
// Viewpoints & Deterministic Scene Simulation Clock
// ============================================================================
const viewpoints = new ViewpointController(camera, controls);

function updateSceneAt(t) {
  skyEnv.update(t);
  waterSystem.update(t);
  frontZone.update(t);
  midZone.update(t);
  backZone.update(t);

  for (let i = 0; i < animatedPalms.length; i++) {
    const p = animatedPalms[i];
    p.mesh.rotation.x = Math.sin(t * 1.6 + p.seed) * 0.045;
    p.mesh.rotation.z = Math.cos(t * 1.35 + p.seed * 0.7) * 0.045;
  }
}

// ============================================================================
// Video Export Interface: window.videoExport
// ============================================================================
let exportState = {
  active: false,
  fps: 60,
  totalFrames: Math.round(TOUR_DURATION * 60),
  savedPos: new THREE.Vector3(),
  savedTarget: new THREE.Vector3(),
  savedViewpointIndex: 0,
};

window.videoExport = {
  runs: ['tour'],

  async begin(run, { fps = 60 } = {}) {
    if (run !== 'tour') {
      throw new Error(`Unsupported videoExport run: ${run}`);
    }
    exportState.savedPos.copy(camera.position);
    exportState.savedTarget.copy(controls.target);
    exportState.savedViewpointIndex = viewpoints.activeIndex;
    exportState.active = true;
    exportState.fps = fps;
    exportState.totalFrames = Math.round(TOUR_DURATION * fps);

    controls.enabled = false;
    document.body.classList.add('is-exporting');

    const panel = document.getElementById('vp-panel');
    if (panel && typeof panel.hidePopover === 'function' && panel.matches(':popover-open')) {
      panel.hidePopover();
    }

    updateSceneAt(0);
    applyTourCameraAt(camera, 0);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);

    return { frames: exportState.totalFrames };
  },

  async frame(i) {
    if (!exportState.active) {
      throw new Error('videoExport.frame() called before begin()');
    }
    const t = i / exportState.fps;
    updateSceneAt(t);
    applyTourCameraAt(camera, t);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  },

  end() {
    exportState.active = false;
    document.body.classList.remove('is-exporting');
    controls.enabled = true;
    camera.position.copy(exportState.savedPos);
    controls.target.copy(exportState.savedTarget);
    viewpoints.activeIndex = exportState.savedViewpointIndex;
    controls.update();
    viewpoints._syncUI();
    lastNow = performance.now();
    requestAnimationFrame(animate);
  },
};

// Expose read-only inspection hooks for automated testing
window.__WATERPARK_DEBUG__ = {
  viewpointCount: VIEWPOINTS.length,
  getViewpoints: () => VIEWPOINTS.map((v) => ({ id: v.id, code: v.code, name: v.name })),
  getActiveViewpoint: () => VIEWPOINTS[viewpoints.activeIndex],
  selectViewpoint: (idx) => viewpoints.flyTo(idx),
  isFlying: () => viewpoints.flying,
  getCameraState: () => ({
    pos: camera.position.toArray(),
    target: controls.target.toArray(),
    isPerspective: camera.isPerspectiveCamera,
  }),
  getExportState: () => ({ active: exportState.active, fps: exportState.fps, frames: exportState.totalFrames }),
  getRenderInfo: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }),
  tourDuration: TOUR_DURATION,
};

// ============================================================================
// Main Interactive Loop
// ============================================================================
let simTime = 0;
let lastNow = performance.now();
let frameCounter = 0;

// Render initial frame synchronously so first screenshot / paint is ready immediately
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
updateSceneAt(0);
renderer.render(scene, camera);

function animate(now) {
  if (exportState.active) return;

  const rawDt = Math.max(0, (now - lastNow) * 0.001);
  const dt = Math.min(rawDt, 0.05);
  const camDt = isSoftwareGL ? Math.min(rawDt, 0.55) : Math.min(rawDt, 0.1);
  lastNow = now;

  simTime += dt;
  viewpoints.update(camDt);
  updateSceneAt(simTime);
  frameCounter++;
  if (!isSoftwareGL && (frameCounter & 15) === 0) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);

  if (isSoftwareGL) {
    const delayMs = viewpoints.flying ? 160 : 650;
    setTimeout(() => requestAnimationFrame(animate), delayMs);
  } else {
    requestAnimationFrame(animate);
  }
}

requestAnimationFrame(animate);
