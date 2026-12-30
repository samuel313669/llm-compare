import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { createProceduralTextures } from './core/textures.js';
import {
  globalToonUniforms,
  createCelMaterial,
  createAnimeSkyMaterial
} from './materials/toonShader.js';
import { buildBaseAndTerrain } from './world/baseAndTerrain.js';
import { buildDessertPond } from './world/dessertPond.js';
import { buildStudioBuilding } from './world/studioBuilding.js';
import { buildStudioInterior } from './world/studioInterior.js';
import { buildShrineArea } from './world/shrineArea.js';
import { buildCourtyardAndFlora } from './world/courtyardAndFlora.js';
import { buildCreaturesAndDynamics } from './world/creaturesAndDynamics.js';
import {
  VIEWPOINTS,
  TOUR_DURATION,
  clampCameraAboveTerrain,
  evaluateTourCamera
} from './camera/viewpointsAndTour.js';

const canvas = document.getElementById('scene-canvas');
const viewportRoot = document.getElementById('viewport-root');
const dockEl = document.getElementById('viewpoint-dock');
const toolbarEl = document.getElementById('vp-toolbar');
const prevBtn = document.getElementById('vp-prev');
const nextBtn = document.getElementById('vp-next');
const statusEl = document.getElementById('vp-status');

// ===========================================================================
// 1. RENDERER, SCENE, PERSPECTIVE CAMERA & ORBIT CONTROLS
// ===========================================================================
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe2f2);

const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.12, 260);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.85;
controls.panSpeed = 0.68;
controls.screenSpacePanning = false;

let lastWidth = 0;
let lastHeight = 0;
let lastDpr = 0;

function syncRendererSize() {
  const w = Math.max(1, viewportRoot.clientWidth || window.innerWidth || 1280);
  const h = Math.max(1, viewportRoot.clientHeight || window.innerHeight || 720);
  const rawDpr = window.devicePixelRatio || 1;
  // Cap effective resolution cleanly at 3840x2160 max per Section 13.8
  const dprCap = Math.min(rawDpr, 2, 3840 / w, 2160 / h);
  const dpr = Math.max(1, dprCap > 1 ? dprCap : 1);

  if (w !== lastWidth || h !== lastHeight || Math.abs(dpr - lastDpr) > 0.001) {
    lastWidth = w;
    lastHeight = h;
    lastDpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}
syncRendererSize();
window.addEventListener('resize', syncRendererSize);

// ===========================================================================
// 2. LATE-AUTUMN AFTERNOON SKY & THREE-TO-TWO LIGHTING HIERARCHY (Section 10)
// ===========================================================================
// Sun positioned in the rear-west sky so beams filter forward through the Sacred Ginkgo
// onto the courtyard & dessert pond without cutting sideways across the studio front!
globalToonUniforms.uSunDir.value.set(-0.28, 0.55, -0.79).normalize();

const skyDome = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 20), createAnimeSkyMaterial());
skyDome.frustumCulled = false;
skyDome.raycast = () => {};
scene.add(skyDome);

// Cool blue-violet sky/shadow hemisphere fill + warm golden slanting afternoon sun
const hemiLight = new THREE.HemisphereLight(0x9dc6ee, 0x6c5c7a, 0.88);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0x7c7698, 0.34);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffe7bd, 7.2);
sunLight.position.copy(globalToonUniforms.uSunDir.value).multiplyScalar(36);
sunLight.target.position.set(0, 0, 1.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -16.5;
sunLight.shadow.camera.right = 16.5;
sunLight.shadow.camera.top = 16.5;
sunLight.shadow.camera.bottom = -16.5;
sunLight.shadow.camera.near = 6.0;
sunLight.shadow.camera.far = 72.0;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.018;
scene.add(sunLight, sunLight.target);

// ===========================================================================
// 3. PROCEDURAL TEXTURES, SHARED CEL MATERIALS & FULL DIORAMA ASSEMBLY
// ===========================================================================
const textures = createProceduralTextures();

const sharedMats = {
  moss: createCelMaterial({
    color: 0x6a9648,
    rimStrength: 0.24
  }),
  stone: createCelMaterial({
    color: 0x92969e,
    rimStrength: 0.20
  }),
  darkWood: createCelMaterial({
    map: textures.woodPlank,
    color: 0x5c3c28,
    rimStrength: 0.18
  }),
  brass: createCelMaterial({
    color: 0xe6bc5c,
    specularStrength: 0.85,
    specularColor: 0xfff6d8,
    shininess: 60,
    rimStrength: 0.35
  }),
  warmPaperGlow: createCelMaterial({
    color: 0xfff3d9,
    emissive: 0xffba66,
    emissiveIntensity: 0.48,
    translucency: 0.65
  })
};

const swayItems = [];

const terrainGroup = buildBaseAndTerrain(textures, sharedMats);
scene.add(terrainGroup);

const pondData = buildDessertPond(textures, sharedMats);
scene.add(pondData.group);

const studioBuildingGroup = buildStudioBuilding(textures, sharedMats, swayItems);
scene.add(studioBuildingGroup);

const interiorData = buildStudioInterior(textures, sharedMats);
scene.add(interiorData.group);

const shrineData = buildShrineArea(textures, sharedMats, swayItems);
scene.add(shrineData.group);

const courtyardData = buildCourtyardAndFlora(textures, sharedMats, swayItems);
scene.add(courtyardData.group);

const dynamics = buildCreaturesAndDynamics({
  textures,
  sharedMats,
  swayItems,
  pondData,
  interiorData,
  shrineData,
  courtyardData,
  sunLight
});
scene.add(dynamics.group);

// ===========================================================================
// 4. VIEWPOINT SWITCHER UI, ACCESSIBLE TOOLBAR & SMOOTH CAMERA TRANSITIONS
// ===========================================================================
let activeVpIndex = 0;
const vpButtons = [];

const transition = {
  active: false,
  elapsed: 0,
  duration: 1.15,
  fromPos: new THREE.Vector3(),
  fromTarget: new THREE.Vector3(),
  fromFov: 40,
  toPos: new THREE.Vector3(),
  toTarget: new THREE.Vector3(),
  toFov: 40
};

// Cancel automatic viewpoint glide immediately if the user grabs the canvas
controls.addEventListener('start', () => {
  transition.active = false;
});

function applyOrbitLimits(vp) {
  controls.minDistance = vp.minDist ?? 1.5;
  controls.maxDistance = vp.maxDist ?? 38.0;
  controls.minPolarAngle = vp.minPolar ?? 0.25;
  controls.maxPolarAngle = vp.maxPolar ?? 1.48;
  controls.minAzimuthAngle = vp.minAzimuth !== undefined ? vp.minAzimuth : -Infinity;
  controls.maxAzimuthAngle = vp.maxAzimuth !== undefined ? vp.maxAzimuth : Infinity;
}

function updateToolbarAriaState(index, announce = false) {
  vpButtons.forEach((btn, i) => {
    btn.setAttribute('aria-pressed', i === index ? 'true' : 'false');
  });
  const activeBtn = vpButtons[index];
  if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
    activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  if (announce && statusEl) {
    statusEl.textContent = `已切换至观景点：${VIEWPOINTS[index].label}`;
  }
}

function applyViewpointImmediate(index) {
  const vp = VIEWPOINTS[index];
  activeVpIndex = index;
  transition.active = false;
  applyOrbitLimits(vp);
  camera.fov = vp.fov ?? 40;
  camera.up.set(0, 1, 0);
  camera.updateProjectionMatrix();
  camera.position.set(vp.pos[0], vp.pos[1], vp.pos[2]);
  controls.target.set(vp.target[0], vp.target[1], vp.target[2]);
  controls.update();
  updateToolbarAriaState(index, false);
}

function selectViewpoint(index, { immediate = false, announce = false } = {}) {
  const clamped = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (immediate || reducedMotion) {
    applyViewpointImmediate(clamped);
    if (announce && statusEl) {
      statusEl.textContent = `已切换至观景点：${VIEWPOINTS[clamped].label}`;
    }
    return;
  }

  const vp = VIEWPOINTS[clamped];
  activeVpIndex = clamped;

  // Release azimuth bounds during flight so interpolation never snaps, then apply on arrival
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  controls.minDistance = 0.5;
  controls.maxDistance = 60.0;

  transition.fromPos.copy(camera.position);
  transition.fromTarget.copy(controls.target);
  transition.fromFov = camera.fov;
  transition.toPos.set(vp.pos[0], vp.pos[1], vp.pos[2]);
  transition.toTarget.set(vp.target[0], vp.target[1], vp.target[2]);
  transition.toFov = vp.fov ?? 40;
  transition.elapsed = 0;
  transition.active = true;

  updateToolbarAriaState(clamped, announce);
}

// Build viewpoint toggle buttons inside #vp-toolbar
VIEWPOINTS.forEach((vp, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vp-btn';
  btn.textContent = vp.label;
  btn.title = `${vp.label}`;
  btn.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false');
  btn.addEventListener('click', () => {
    selectViewpoint(idx, { announce: false });
  });
  toolbarEl.appendChild(btn);
  vpButtons.push(btn);
});

prevBtn.addEventListener('click', () => {
  selectViewpoint(activeVpIndex - 1, { announce: true });
});
nextBtn.addEventListener('click', () => {
  selectViewpoint(activeVpIndex + 1, { announce: true });
});

// Modern Web Guidance roving-tabindex fallback when native `focusgroup` is unavailable
if (dockEl && !('focusGroup' in HTMLElement.prototype)) {
  const allItems = [prevBtn, nextBtn, ...vpButtons];
  allItems.forEach((b, i) => {
    // Start active tab stop on the first selected viewpoint button ("全景")
    b.tabIndex = b === vpButtons[0] ? 0 : -1;
  });
  dockEl.addEventListener('focusin', ({ target }) => {
    if (allItems.includes(target)) {
      allItems.forEach((b) => {
        b.tabIndex = b === target ? 0 : -1;
      });
    }
  });
  dockEl.addEventListener('keydown', (e) => {
    const curIdx = allItems.indexOf(document.activeElement);
    if (curIdx === -1) return;
    const rtl = getComputedStyle(dockEl).direction === 'rtl';
    let nextIdx = -1;
    if (e.key === 'ArrowRight') {
      nextIdx = (curIdx + (rtl ? -1 : 1) + allItems.length) % allItems.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (curIdx + (rtl ? 1 : -1) + allItems.length) % allItems.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = allItems.length - 1;
    }
    if (nextIdx !== -1) {
      e.preventDefault();
      allItems[nextIdx].focus();
    }
  });
}

// Global keyboard shortcuts ([ / ] to step viewpoints; 1..9, 0 for quick jump)
window.addEventListener('keydown', (e) => {
  if (isExporting || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === '[') {
    e.preventDefault();
    selectViewpoint(activeVpIndex - 1, { announce: true });
  } else if (e.key === ']') {
    e.preventDefault();
    selectViewpoint(activeVpIndex + 1, { announce: true });
  } else if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1;
    if (idx < VIEWPOINTS.length) {
      selectViewpoint(idx, { announce: true });
    }
  } else if (e.key === '0' && VIEWPOINTS.length >= 10) {
    selectViewpoint(9, { announce: true });
  }
});

// Initialize on Default Viewpoint 0: 全景 (Panorama showing the entire square base)
applyViewpointImmediate(0);

// ===========================================================================
// 5. DETERMINISTIC VIDEO EXPORT INTERFACE (Section 13.8: window.videoExport)
// ===========================================================================
let isExporting = false;
let exportFps = 60;
let liveSimTime = 0;
let lastRafMs = performance.now();

function renderExportFrameAt(simTime) {
  evaluateTourCamera(simTime, camera);
  dynamics.update(simTime, camera.position);
  renderer.render(scene, camera);
}

window.videoExport = {
  runs: ['tour'],
  async begin(runId = 'tour', options = {}) {
    if (runId !== 'tour') {
      throw new Error(`Unsupported run "${runId}". Available runs: tour`);
    }
    const fps = Math.max(1, Number(options && options.fps) || 60);
    isExporting = true;
    exportFps = fps;
    transition.active = false;
    controls.enabled = false;
    document.body.classList.add('export-mode');
    syncRendererSize();
    renderExportFrameAt(0.0);
    return { frames: Math.round(TOUR_DURATION * fps) };
  },
  async frame(i) {
    if (!isExporting) {
      await this.begin('tour', { fps: exportFps || 60 });
    }
    const idx = Math.max(0, Number(i) || 0);
    const t = idx / exportFps;
    syncRendererSize();
    renderExportFrameAt(t);
  },
  end() {
    isExporting = false;
    document.body.classList.remove('export-mode');
    controls.enabled = true;
    applyViewpointImmediate(activeVpIndex);
    lastRafMs = performance.now();
  }
};

// ===========================================================================
// 6. INTERACTIVE REAL-TIME RENDER LOOP
// ===========================================================================
function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  if (isExporting) return;

  const dt = Math.min(Math.max((nowMs - lastRafMs) * 0.001, 0.0), 0.05);
  lastRafMs = nowMs;
  liveSimTime += dt;

  syncRendererSize();

  if (transition.active) {
    transition.elapsed += dt;
    const rawU = Math.min(transition.elapsed / transition.duration, 1.0);
    const e = easeInOutCubic(rawU);

    camera.position.lerpVectors(transition.fromPos, transition.toPos, e);
    controls.target.lerpVectors(transition.fromTarget, transition.toTarget, e);
    const fov = THREE.MathUtils.lerp(transition.fromFov, transition.toFov, e);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    controls.update();

    if (rawU >= 1.0) {
      transition.active = false;
      applyOrbitLimits(VIEWPOINTS[activeVpIndex]);
      controls.update();
    }
  } else {
    controls.update();
    clampCameraAboveTerrain(camera);
  }

  dynamics.update(liveSimTime, camera.position);
  renderer.render(scene, camera);
}

// Render initial frame synchronously so the scene is visible immediately on load
dynamics.update(0.0, camera.position);
renderer.render(scene, camera);
requestAnimationFrame(animate);
