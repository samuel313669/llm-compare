import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { globalUniforms } from './materials/toonMaterials.js';
import { createSkyAndAtmosphere } from './shaders/waterShader.js';
import { AnimePostProcessor } from './shaders/postProcess.js';
import { buildBaseAndUnderwater } from './scene/buildBaseAndUnderwater.js';
import { buildBuildings } from './scene/buildBuildings.js';
import { buildBoats } from './scene/buildBoats.js';
import { buildProps } from './scene/buildProps.js';
import { WorldDirector } from './dynamics/worldDirector.js';
import { TourDirector } from './camera/tourDirector.js';

const canvas = document.getElementById('harbor-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0xe6f4f6, 1.0);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xe8f6f7, 0.0038);

const camera = new THREE.PerspectiveCamera(41, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 260.0);
camera.position.set(21.4, 12.5, 22.8);

const controls = new OrbitControls(camera, canvas);
controls.target.set(-2.2, 1.25, -1.5);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.minDistance = 2.0;
controls.maxDistance = 68.0;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI * 0.62;
controls.update();

// ---------------------------------------------------------------------------
// High-Key Anime Sunshower Lighting (高调、通透、低对比水彩光感)
// ---------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0xe9f8fa, 0x4b828f, 1.55);
hemiLight.position.set(0, 40, 0);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xdff2f5, 0.56);
scene.add(ambientLight);

const sunDir = globalUniforms.uSunDir.value.clone().normalize();
const sunLight = new THREE.DirectionalLight(0xfff4d8, 2.15);
sunLight.position.copy(sunDir).multiplyScalar(44.0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 6.0;
sunLight.shadow.camera.far = 96.0;
sunLight.shadow.camera.left = -25.0;
sunLight.shadow.camera.right = 25.0;
sunLight.shadow.camera.top = 25.0;
sunLight.shadow.camera.bottom = -25.0;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.022;
scene.add(sunLight);

// Soft cool sky back-rim fill so sea-teal shadows remain luminous and readable
const rimFillLight = new THREE.DirectionalLight(0xbce7ef, 0.58);
rimFillLight.position.set(-22.0, 16.0, 24.0);
scene.add(rimFillLight);

// ---------------------------------------------------------------------------
// Assemble the Miniature Harbor Diorama
// ---------------------------------------------------------------------------
const sky = createSkyAndAtmosphere(scene);
const base = buildBaseAndUnderwater(scene);
const buildings = buildBuildings(scene);
const boats = buildBoats(scene);
const props = buildProps(scene);

const worldDirector = new WorldDirector(scene, {
  sky,
  base,
  buildings,
  boats,
  props,
  sunLight,
});
const tourDirector = new TourDirector();

// ---------------------------------------------------------------------------
// Post-Processor & Dynamic Viewport Sizing (Supports up to 3840x2160 4K export)
// ---------------------------------------------------------------------------
const postProcessor = new AnimePostProcessor(renderer, window.innerWidth, window.innerHeight);

let lastCssW = 0;
let lastCssH = 0;
let lastDpr = 0;

function syncViewportSize() {
  const cssW = Math.max(1, window.innerWidth || canvas.clientWidth || 1280);
  const cssH = Math.max(1, window.innerHeight || canvas.clientHeight || 720);
  const maxTex = renderer.capabilities.maxTextureSize || 4096;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cssW * dpr > maxTex || cssH * dpr > maxTex) {
    dpr = Math.min(maxTex / cssW, maxTex / cssH);
  }

  if (cssW !== lastCssW || cssH !== lastCssH || Math.abs(dpr - lastDpr) > 1e-4) {
    lastCssW = cssW;
    lastCssH = cssH;
    lastDpr = dpr;

    renderer.setPixelRatio(dpr);
    renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / cssH;
    camera.updateProjectionMatrix();
    postProcessor.setSize(Math.round(cssW * dpr), Math.round(cssH * dpr));
  }
}

window.addEventListener('resize', syncViewportSize);
syncViewportSize();

// ---------------------------------------------------------------------------
// Real-Time Loop & Deterministic Video Export Interface (Section 10.7)
// ---------------------------------------------------------------------------
const exportState = {
  active: false,
  fps: 30,
  totalFrames: 1800,
  savedCamPos: new THREE.Vector3(),
  savedTarget: new THREE.Vector3(),
  savedFov: 41,
};

let realtimeSimClock = 0.0;
let lastPerfNow = performance.now();

function renderSceneAt(simTime, isExportTour = false) {
  syncViewportSize();
  if (isExportTour) {
    tourDirector.applyToCamera(simTime, camera);
    worldDirector.update(simTime, camera, (subT) => tourDirector.sampleCameraPosition(subT));
  } else {
    controls.update();
    worldDirector.update(simTime, camera, null);
  }
  postProcessor.render(scene, camera);
}

// Render initial frame immediately so first paint is complete
renderSceneAt(0.0, false);

function animate(now) {
  requestAnimationFrame(animate);
  if (exportState.active) {
    lastPerfNow = now;
    return;
  }
  const dt = Math.min(0.1, Math.max(0.0, (now - lastPerfNow) * 0.001));
  lastPerfNow = now;
  realtimeSimClock += dt;
  renderSceneAt(realtimeSimClock, false);
}

requestAnimationFrame(animate);

window.videoExport = {
  runs: ['tour'],

  async begin(runId = 'tour', { fps = 30 } = {}) {
    if (runId !== 'tour') {
      throw new Error(`Unsupported videoExport runId: ${runId}`);
    }
    const validFps = Number(fps) > 0 ? Number(fps) : 30;

    if (!exportState.active) {
      exportState.savedCamPos.copy(camera.position);
      exportState.savedTarget.copy(controls.target);
      exportState.savedFov = camera.fov;
    }

    exportState.active = true;
    exportState.fps = validFps;
    exportState.totalFrames = Math.max(1, Math.round(tourDirector.duration * validFps));
    controls.enabled = false;

    worldDirector.resetReactiveState();
    renderSceneAt(0.0, true);
    const gl = renderer.getContext();
    if (gl && typeof gl.finish === 'function') gl.finish();

    return { frames: exportState.totalFrames };
  },

  async frame(i) {
    if (!exportState.active) {
      await this.begin('tour', { fps: exportState.fps });
    }
    const frameIndex = Math.max(0, Number(i) || 0);
    const simTime = frameIndex / exportState.fps;

    renderSceneAt(simTime, true);
    const gl = renderer.getContext();
    if (gl && typeof gl.finish === 'function') gl.finish();
  },

  end() {
    if (!exportState.active) return;
    exportState.active = false;

    camera.position.copy(exportState.savedCamPos);
    camera.fov = exportState.savedFov;
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
    controls.target.copy(exportState.savedTarget);
    controls.enabled = true;
    controls.update();

    worldDirector.resetReactiveState();
    realtimeSimClock = 0.0;
    lastPerfNow = performance.now();
    renderSceneAt(realtimeSimClock, false);
  },
};
