import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMaterialLib, PAL } from './core/materials.js';
import { glowTexture, mulberry32, easeInOutCubic, clamp } from './core/utils.js';
import { buildSky, cloudFactor } from './world/sky.js';
import { buildBase } from './world/base.js';
import { buildRoom } from './world/room.js';
import { buildInterior } from './world/interior.js';
import { buildFlowerStall } from './world/flowerStall.js';
import { buildPond } from './world/pond.js';
import { buildGarden } from './world/garden.js';
import { buildShrine } from './world/shrine.js';
import { buildAnimated } from './anim/animated.js';
import { TOUR_DURATION, applyTourAt } from './tour.js';
import { VIEWPOINTS, viewpointById } from './viewpoints.js';
import { initUI } from './ui.js';

const stageEl = document.getElementById('stage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
} catch (err) {
  const sub = document.querySelector('.loading-sub');
  if (sub) sub.textContent = '当前环境无法初始化 WebGL，请更换支持 WebGL 的浏览器。';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.tabIndex = 0;
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.sky);
scene.fog = new THREE.Fog(0xf6e6ca, 48, 145);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.08, 420);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.085;
controls.enablePan = false;
controls.rotateSpeed = 0.68;
controls.zoomSpeed = 0.9;
controls.target.set(0.2, 2.4, 0.8);

/* ------------------------------------------------------------------ */
/* Shared context                                                      */
/* ------------------------------------------------------------------ */
const M = createMaterialLib();
const ctx = {
  THREE, scene, camera, renderer, controls, M, PAL,
  glowTex: glowTexture(),
  updaters: [],
  registry: {},
  rand: mulberry32(20261221),
  state: { time: 0, cloud: 0, manual: false, fps: 60, elapsed: 0 },
  onUpdate(fn) { this.updaters.push(fn); return fn; },
  reg(name, obj) { this.registry[name] = obj; return obj; },
};

/* ------------------------------------------------------------------ */
/* Build world                                                         */
/* ------------------------------------------------------------------ */
buildSky(ctx);
buildBase(ctx);
buildRoom(ctx);
buildInterior(ctx);
buildFlowerStall(ctx);
buildPond(ctx);
buildGarden(ctx);
buildShrine(ctx);
buildAnimated(ctx);

let objectCount = 0;
scene.traverse(() => { objectCount += 1; });

/* ------------------------------------------------------------------ */
/* Viewpoints & camera transitions                                     */
/* ------------------------------------------------------------------ */
let currentVP = VIEWPOINTS[0];
let transition = null;

function applyLimits(vp) {
  controls.minDistance = vp.minD ?? 6;
  controls.maxDistance = vp.maxD ?? 60;
  controls.minPolarAngle = vp.minPolar ?? 0.25;
  controls.maxPolarAngle = vp.maxPolar ?? 1.52;
  if (vp.az) {
    controls.minAzimuthAngle = vp.az[0];
    controls.maxAzimuthAngle = vp.az[1];
  } else {
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  }
}

function snapToViewpoint(vp) {
  camera.position.set(...vp.pos);
  controls.target.set(...vp.target);
  camera.fov = vp.fov ?? 36;
  camera.updateProjectionMatrix();
  applyLimits(vp);
  camera.lookAt(controls.target);
  controls.update();
}

function setViewpoint(id, opts = {}) {
  const vp = viewpointById(id);
  if (!vp) return false;
  const prevId = currentVP.id;
  currentVP = vp;
  ui?.setActive(vp.id);
  if (opts.instant || manual) {
    transition = null;
    controls.enabled = true;
    snapToViewpoint(vp);
    return true;
  }
  if (prevId === id && !opts.force) {
    // still animate back to the authored framing if user has drifted
  }
  transition = {
    t: 0,
    duration: opts.duration ?? 1.5,
    fromPos: camera.position.clone(),
    toPos: new THREE.Vector3(...vp.pos),
    fromTarget: controls.target.clone(),
    toTarget: new THREE.Vector3(...vp.target),
    fromFov: camera.fov,
    toFov: vp.fov ?? 36,
    vp,
  };
  controls.enabled = false;
  return true;
}

function updateTransition(dt) {
  if (!transition) return;
  transition.t += dt;
  const k = easeInOutCubic(clamp(transition.t / transition.duration, 0, 1));
  camera.position.lerpVectors(transition.fromPos, transition.toPos, k);
  controls.target.lerpVectors(transition.fromTarget, transition.toTarget, k);
  const fov = transition.fromFov + (transition.toFov - transition.fromFov) * k;
  if (Math.abs(fov - camera.fov) > 1e-3) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(controls.target);
  if (transition.t >= transition.duration) {
    const vp = transition.vp;
    transition = null;
    controls.enabled = true;
    applyLimits(vp);
    controls.update();
  }
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */
const ui = initUI({
  viewpoints: VIEWPOINTS,
  onSelect: (id) => setViewpoint(id),
  getActiveId: () => currentVP.id,
});
ui.setActive(currentVP.id);

/* ------------------------------------------------------------------ */
/* Simulation & render                                                 */
/* ------------------------------------------------------------------ */
let elapsed = 0;
let lastNow = performance.now();
let manual = false;
let manualFps = 60;
let disposed = false;

function stepWorld(t, dt) {
  ctx.state.time = t;
  ctx.state.elapsed = t;
  ctx.state.manual = manual;
  ctx.state.fps = manual ? manualFps : 60;
  ctx.state.cloud = cloudFactor(t);
  const list = ctx.updaters;
  for (let i = 0; i < list.length; i++) list[i](t, dt, ctx.state);
}

function renderNow() {
  renderer.render(scene, camera);
}

function onResize() {
  const w = Math.min(window.innerWidth, 3840);
  const h = Math.min(window.innerHeight, 2160);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
onResize();

function animate(now) {
  if (disposed) return;
  requestAnimationFrame(animate);
  if (manual) return;
  const rawDt = clamp((now - lastNow) / 1000, 0.001, 0.35);
  lastNow = now;
  const dt = Math.min(rawDt, 0.06);
  elapsed += dt;
  if (transition) updateTransition(rawDt);
  else if (controls.enabled) controls.update();
  stepWorld(elapsed, dt);
  renderNow();
}

/* ------------------------------------------------------------------ */
/* Video export interface                                              */
/* ------------------------------------------------------------------ */
let exportTarget = new THREE.Vector3();
const videoExport = {
  runs: ['tour'],
  async begin(run, opts = {}) {
    if (run !== 'tour') throw new Error(`Unknown run: ${run}`);
    const fps = Number(opts.fps) > 0 ? Number(opts.fps) : 30;
    manual = true;
    manualFps = fps;
    ctx.state.manual = true;
    ctx.state.fps = fps;
    document.body.classList.add('export-mode');
    if (ui) ui.closePanel();
    transition = null;
    controls.enabled = false;
    const frames = Math.round(TOUR_DURATION * fps);
    // Place at the very first frame of the tour
    applyManualFrame(0);
    return { frames };
  },
  async frame(i) {
    if (!manual) throw new Error('videoExport.begin() must be called before frame()');
    const idx = Number(i);
    if (!Number.isFinite(idx) || idx < 0) throw new Error('Invalid frame index');
    applyManualFrame(idx);
    return true;
  },
  end() {
    if (!manual) return;
    manual = false;
    manualFps = 60;
    ctx.state.manual = false;
    ctx.state.fps = 60;
    document.body.classList.remove('export-mode');
    transition = null;
    controls.enabled = true;
    snapToViewpoint(currentVP);
    lastNow = performance.now();
    stepWorld(elapsed, 0.016);
    renderNow();
  },
};

function applyManualFrame(i) {
  const t = i / manualFps;
  const fov = applyTourAt(t, camera, exportTarget, ctx);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(exportTarget);
  controls.target.copy(exportTarget);
  stepWorld(t, 1 / manualFps);
  renderNow();
}

window.videoExport = videoExport;

/* ------------------------------------------------------------------ */
/* Debug / test surface                                                */
/* ------------------------------------------------------------------ */
const debug = {
  THREE, scene, camera, renderer, controls, ctx,
  viewpoints: VIEWPOINTS.map((v) => ({ id: v.id, name: v.name })),
  setViewpoint,
  videoExport,
  TOUR_DURATION,
  get ready() { return ready; },
  snapshot() {
    return {
      ready,
      errors: window.__errors || [],
      viewpoint: currentVP.id,
      manual,
      elapsed,
      objectCount,
      updaterCount: ctx.updaters.length,
      renderCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      registry: Object.keys(ctx.registry),
      viewpoints: VIEWPOINTS.map((v) => v.id),
      camera: camera.position.toArray(),
      target: controls.target.toArray(),
      fov: camera.fov,
    };
  },
  renderAt(t) {
    // test helper: render an arbitrary scene time in manual mode
    manual = true;
    ctx.state.manual = true;
    const fov = applyTourAt(t, camera, exportTarget, ctx);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(exportTarget);
    controls.target.copy(exportTarget);
    stepWorld(t, 1 / 60);
    renderNow();
    return true;
  },
  resume() {
    manual = false;
    ctx.state.manual = false;
    controls.enabled = true;
    snapToViewpoint(currentVP);
    lastNow = performance.now();
  },
};
window.__scene = debug;

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
let ready = false;
snapToViewpoint(currentVP);
stepWorld(0, 0.016);
renderNow();

requestAnimationFrame((now) => {
  lastNow = now;
  stepWorld(0, 0.016);
  renderNow();
  ready = true;
  const loading = document.getElementById('loading');
  if (loading) loading.classList.add('hidden');
  requestAnimationFrame(animate);
});