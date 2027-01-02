// 「天穹圣城」 — entry point: renderer, world, camera rig, UI, video export API.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createPalette } from './core/palette.js';
import { buildWorld } from './world/world.js';
import { VIEWPOINTS, VP_INDEX, CameraRig } from './camera/viewpoints.js';
import { createTour } from './camera/tour.js';
import { createVideoExport } from './camera/videoExport.js';
import { createSwitcher } from './ui/switcher.js';
import { activeEvents, EVENTS, PERIOD } from './core/schedule.js';

const canvas = document.getElementById('scene');
const uiRoot = document.getElementById('ui-root');

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  stencil: false,
  depth: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

let gpuName = '';
try {
  const gl = renderer.getContext();
  const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbgInfo) gpuName = String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL));
} catch (e) {
  // ignore
}
const isSoftware = /swiftshader|llvmpipe|software/i.test(gpuName);
const quality = {
  isSoftware,
  gpuName,
  shadowSize: isSoftware ? 1536 : 4096,
  samples: isSoftware ? 0 : 4,
};

// ---------------------------------------------------------------- scene & palette
const scene = new THREE.Scene();
const palette = createPalette();
const { M: materials, textures } = palette;

const camera = new THREE.PerspectiveCamera(42, 1, 0.8, 9000);
camera.position.set(88, 126, 238);

const world = buildWorld({ scene, renderer, materials, textures, quality });

// ---------------------------------------------------------------- controls & camera rig
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.rotateSpeed = 0.52;
controls.zoomSpeed = 0.78;
controls.target.set(0, 74, 0);

const rig = new CameraRig(camera, controls);

// ---------------------------------------------------------------- UI: viewpoint switcher
const switcher = createSwitcher({
  root: uiRoot,
  viewpoints: VIEWPOINTS,
  onSelect: (i) => rig.switchTo(i),
});
rig.onChange = (idx) => switcher.setActive(idx);
switcher.setActive(rig.currentIndex);

window.addEventListener('keydown', (e) => {
  if (videoExport.active) return;
  if (e.key === 'ArrowRight' || e.key === ']' || e.key === 'PageDown') {
    rig.next(1);
    e.preventDefault();
  } else if (e.key === 'ArrowLeft' || e.key === '[' || e.key === 'PageUp') {
    rig.next(-1);
    e.preventDefault();
  } else if (e.key === 'Escape') {
    switcher.setOpen(false);
  }
});

// ---------------------------------------------------------------- composer (bloom + tone mapping)
let pixelRatio = 1;
const rt = new THREE.WebGLRenderTarget(4, 4, {
  type: THREE.HalfFloatType,
  samples: quality.samples,
  depthBuffer: true,
});
const composer = new EffectComposer(renderer, rt);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.42, 0.62, 0.86);
composer.addPass(bloomPass);
const outputPass = new OutputPass();
composer.addPass(outputPass);

function computeRenderSize() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  let pr = Math.min(window.devicePixelRatio || 1, 3840 / w, 2160 / h, isSoftware ? 1.0 : 2.0);
  pr = Math.max(0.5, pr);
  return { w, h, pr };
}

function syncSize() {
  const { w, h, pr } = computeRenderSize();
  pixelRatio = pr;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => {
  syncSize();
  if (!videoExport.active) renderOnce();
});
syncSize();

// ---------------------------------------------------------------- tour & video export
const tour = createTour();
const videoExport = createVideoExport({
  renderer,
  composer,
  camera,
  rig,
  world,
  tour,
  syncSize,
  scene,
});

// ---------------------------------------------------------------- render loop
renderer.info.autoReset = false;
function renderOnce() {
  renderer.info.reset();
  composer.render();
}

let t0 = performance.now();
let lastNow = t0;
let currentT = 0;

function loop(now) {
  requestAnimationFrame(loop);
  if (videoExport.active) {
    lastNow = now;
    return;
  }
  const dt = Math.min(0.06, Math.max(0, (now - lastNow) / 1000));
  lastNow = now;
  currentT = Math.max(0, (now - t0) / 1000);
  rig.update(dt);
  world.setTime(currentT);
  renderOnce();
}

// ---------------------------------------------------------------- debug / test hooks
const debug = {
  ready: false,
  get videoExport() {
    return videoExport;
  },
  info() {
    renderOnce(); // ensure renderer.info reflects a full frame
    return {
      webgl: true,
      gpu: gpuName,
      isSoftware,
      canvasW: canvas.width,
      canvasH: canvas.height,
      cssW: window.innerWidth,
      cssH: window.innerHeight,
      pixelRatio,
      three: THREE.REVISION,
      viewpoints: VIEWPOINTS.length,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      sections: world.sectionNames(),
      bloom: bloomPass.strength,
    };
  },
  viewpoints: VIEWPOINTS.map((v) => ({ id: v.id, name: v.name })),
  state() {
    return {
      ready: debug.ready,
      exporting: videoExport.active,
      vp: rig.currentIndex,
      vpId: VIEWPOINTS[rig.currentIndex].id,
      flying: rig.flying,
      camera: camera.position.toArray(),
      target: controls.target.toArray(),
      fov: camera.fov,
      time: currentT,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      uiVisible: getComputedStyle(uiRoot).display !== 'none',
    };
  },
  switchViewpoint(idOrIdx, instant = false) {
    let idx = typeof idOrIdx === 'number' ? idOrIdx : VP_INDEX[idOrIdx];
    if (idx === undefined) throw new Error('unknown viewpoint ' + idOrIdx);
    if (instant) rig.applyInstant(idx);
    else rig.switchTo(idx);
    return idx;
  },
  finishFlight() {
    if (rig.flying) {
      rig.flyT = 0.9999;
      rig.update(10);
    }
  },
  setTime(t) {
    world.setTime(t);
    renderOnce();
    return true;
  },
  renderAt(t) {
    world.setTime(t);
    renderOnce();
    return true;
  },
  events: activeEvents,
  schedule: EVENTS,
  period: PERIOD,
  sampleSafety: (idx) => rig.sampleSafety(idx),
  world: () => world.debugInfo(),
  worldRef: world,
  cameraRef: camera,
  rigRef: rig,
  switcherRef: switcher,
};

window.__skyCity = debug;
window.videoExport = videoExport;

// first frame, then mark ready
world.setTime(0);
rig.applyInstant(0);
renderOnce();
requestAnimationFrame((ts) => {
  t0 = performance.now();
  lastNow = t0;
  debug.ready = true;
  requestAnimationFrame(loop);
});