import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  LAYOUT,
  PALETTE,
  clamp,
  getEnvironmentState,
} from './scene/constants.js';
import { globalToonUniforms } from './materials/toonMaterials.js';
import { createDioramaBase } from './world/dioramaBase.js';
import { createWaterAndPuddles } from './world/waterAndPuddles.js';
import { createBuildings } from './world/buildings.js';
import { createBoats } from './world/boats.js';
import { createHarborProps } from './world/props.js';
import { createCreatures } from './world/creatures.js';
import { createSunshowerWeather } from './weather/sunshower.js';
import { applyTourCamera } from './camera/tourDirector.js';

const canvas = document.getElementById('harbor-canvas');

function probeSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const glProbe = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!glProbe) return false;
    const baseR = String(glProbe.getParameter(glProbe.RENDERER) || '');
    if (/swiftshader|llvmpipe|software|mesa/i.test(baseR)) return true;
    const ext = glProbe.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const r = String(glProbe.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa/i.test(r)) return true;
    }
  } catch {
    // ignore
  }
  return false;
}
const isSoftwareGL = probeSoftwareWebGL();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isSoftwareGL,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
const gl = renderer.getContext();
const hasFenceSync = typeof gl.fenceSync === 'function' && typeof gl.clientWaitSync === 'function';

renderer.setPixelRatio(isSoftwareGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe3f4f7);
scene.fog = new THREE.FogExp2(0xe6f5f8, 0.0052);

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / Math.max(1, window.innerHeight),
  0.15,
  260
);
const DEFAULT_CAM_POS = new THREE.Vector3(21.5, 14.5, 22.5);
const DEFAULT_CAM_TARGET = new THREE.Vector3(-0.8, 0.9, -0.4);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(DEFAULT_CAM_TARGET);
controls.enableDamping = true;
controls.dampingFactor = isSoftwareGL ? 0.65 : 0.08;
controls.minDistance = 2.4;
controls.maxDistance = 58.0;
controls.maxPolarAngle = Math.PI * 0.57;
controls.minPolarAngle = 0.14;
controls.update();

// High-key, low-contrast sunshower lighting (Section 8.2)
const hemiLight = new THREE.HemisphereLight(0xeef9fc, PALETTE.SHADOW_CYAN, 1.35);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xdaf0f5, 0.44);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(PALETTE.SUN_WARM, 1.48);
sunLight.position.set(19, 25, 14.5);
sunLight.castShadow = true;
const shadowRes = isSoftwareGL ? 512 : 1024;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 75;
sunLight.shadow.camera.left = -21;
sunLight.shadow.camera.right = 21;
sunLight.shadow.camera.top = 21;
sunLight.shadow.camera.bottom = -21;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.022;
scene.add(sunLight);

const skyFillLight = new THREE.DirectionalLight(0xb2e2ee, 0.4);
skyFillLight.position.set(-16, 12, -14);
scene.add(skyFillLight);

// Build Modular Diorama World
const weather = createSunshowerWeather(scene);
const dioramaBase = createDioramaBase(scene);
const waterSystem = createWaterAndPuddles(scene, {
  reflSize: isSoftwareGL ? 96 : 256,
  reflExtraHide: [weather.group],
});
const buildings = createBuildings(scene);
const boats = createBoats(scene);
const props = createHarborProps(scene);
const creatures = createCreatures(scene);

function updateWorldAtTime(t, isExportMode) {
  const env = getEnvironmentState(t);

  globalToonUniforms.uTime.value = t;
  globalToonUniforms.uCloudCenter.value.set(env.cloudFrontX, env.cloudFrontZ);
  globalToonUniforms.uCloudDim.value = env.cloudDim;
  globalToonUniforms.uSunStrength.value = env.sunStrength;
  globalToonUniforms.uWindStrength.value = env.windBase + env.gustStrength * 0.85;
  globalToonUniforms.uGustFrontX.value = env.gustFrontX;
  globalToonUniforms.uGustStrength.value = env.gustStrength;
  globalToonUniforms.uRainIntensity.value = env.rainIntensity;

  // Modulate directional & ambient sunlight gently during cloud shadow pass (10.3)
  sunLight.intensity = 1.48 * env.sunStrength;
  hemiLight.intensity = 1.35 * (0.88 + 0.12 * env.sunStrength);

  if (isExportMode) {
    applyTourCamera(camera, t);
  }

  const boatState = boats.update(t, env, isExportMode);
  dioramaBase.update(t, env);
  props.update(t, env, boatState.wakeInfo);
  creatures.update(t, env, camera.position, isExportMode);
  buildings.update(t, env);
  weather.update(t, env);
  waterSystem.update(t, env, camera.position, isExportMode, boatState.wakeInfo);
}

let lastViewportW = 0;
let lastViewportH = 0;

function syncViewportSize() {
  const w = Math.max(1, canvas.clientWidth || window.innerWidth);
  const h = Math.max(1, canvas.clientHeight || window.innerHeight);
  if (w === lastViewportW && h === lastViewportH) return;
  lastViewportW = w;
  lastViewportH = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(isSoftwareGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
}

let liveFrameCounter = 0;

function renderFrame(forceFull = true) {
  syncViewportSize();
  const updateHeavy = !isSoftwareGL || exportState.active || forceFull || (liveFrameCounter % 4 === 0);
  if (updateHeavy) {
    waterSystem.updateReflections(renderer, camera);
    renderer.shadowMap.needsUpdate = true;
  }
  renderer.render(scene, camera);
}

// Live free-view animation loop with WebGL2 fenceSync GPU backpressure
let rafId = null;
let yieldTimerId = null;
let pendingFence = null;
let orbitDirty = false;
let liveTime = 0;
let lastPerfMs = performance.now();

const exportState = {
  active: false,
  fps: 60,
  frames: Math.round(LAYOUT.TOUR_DURATION * 60),
  savedCamPos: new THREE.Vector3(),
  savedTarget: new THREE.Vector3(),
  savedFov: 42,
};

function clearPendingFence() {
  if (pendingFence && hasFenceSync) {
    gl.deleteSync(pendingFence);
    pendingFence = null;
  }
}

function scheduleNextFrame(delayMs = 0) {
  if (exportState.active) return;
  if (yieldTimerId !== null) {
    clearTimeout(yieldTimerId);
    yieldTimerId = null;
  }
  if (delayMs > 0) {
    yieldTimerId = setTimeout(() => {
      yieldTimerId = null;
      if (!exportState.active) rafId = requestAnimationFrame(animate);
    }, delayMs);
  } else {
    rafId = requestAnimationFrame(animate);
  }
}

function wakeOrbitLoop() {
  if (!exportState.active && isSoftwareGL) {
    orbitDirty = true;
    if (yieldTimerId !== null) {
      clearTimeout(yieldTimerId);
      yieldTimerId = null;
      rafId = requestAnimationFrame(animate);
    }
  }
}

controls.addEventListener('change', wakeOrbitLoop);
canvas.addEventListener('pointerup', wakeOrbitLoop);
canvas.addEventListener('wheel', wakeOrbitLoop, { passive: true });

function animate(nowMs) {
  if (exportState.active) return;
  if (pendingFence && hasFenceSync) {
    const status = gl.clientWaitSync(pendingFence, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) {
      scheduleNextFrame(25);
      return;
    }
    gl.deleteSync(pendingFence);
    pendingFence = null;
  }

  const dt = Math.min((nowMs - lastPerfMs) * 0.001, 0.1);
  lastPerfMs = nowMs;
  liveTime += dt;
  const wasOrbitDirty = orbitDirty;
  orbitDirty = false;
  liveFrameCounter++;

  controls.update();
  updateWorldAtTime(liveTime, false);
  renderFrame(wasOrbitDirty);

  if (hasFenceSync) {
    pendingFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
  scheduleNextFrame(isSoftwareGL && !orbitDirty ? 420 : 0);
}

function startLoop() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (yieldTimerId !== null) clearTimeout(yieldTimerId);
  yieldTimerId = null;
  clearPendingFence();
  lastPerfMs = performance.now();
  rafId = requestAnimationFrame(animate);
}

function handleResize() {
  syncViewportSize();
  if (exportState.active) {
    renderFrame(true);
  }
}
window.addEventListener('resize', handleResize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(handleResize).observe(canvas);
}

// Deterministic Video Export Contract (Section 10.7)
window.videoExport = {
  runs: ['tour'],
  async begin(runId, options = {}) {
    if (runId !== 'tour') {
      throw new Error(`Unknown videoExport runId: ${String(runId)}`);
    }
    const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;
    if (!exportState.active) {
      exportState.savedCamPos.copy(camera.position);
      exportState.savedTarget.copy(controls.target);
      exportState.savedFov = camera.fov;
    }
    exportState.active = true;
    exportState.fps = fps;
    exportState.frames = Math.max(1, Math.round(LAYOUT.TOUR_DURATION * fps));

    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (yieldTimerId !== null) {
      clearTimeout(yieldTimerId);
      yieldTimerId = null;
    }
    clearPendingFence();
    controls.enabled = false;

    // Reset and render frame 0 immediately
    await this.frame(0);
    return { frames: exportState.frames };
  },
  async frame(i) {
    if (!exportState.active) {
      throw new Error('videoExport.frame() called before begin()');
    }
    const idx = clamp(Math.floor(i), 0, exportState.frames - 1);
    const t = idx / exportState.fps;
    updateWorldAtTime(t, true);
    renderFrame(true);
    gl.flush();
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  },
  end() {
    if (!exportState.active) return;
    exportState.active = false;
    camera.position.copy(exportState.savedCamPos);
    controls.target.copy(exportState.savedTarget);
    camera.fov = exportState.savedFov;
    camera.updateProjectionMatrix();
    controls.enabled = true;
    controls.update();
    updateWorldAtTime(liveTime, false);
    renderFrame(true);
    startLoop();
  },
};

// Initial deterministic render before starting loop
updateWorldAtTime(0, false);
renderFrame(true);
if (isSoftwareGL) {
  yieldTimerId = setTimeout(() => {
    yieldTimerId = null;
    if (!exportState.active) startLoop();
  }, 850);
} else {
  startLoop();
}
