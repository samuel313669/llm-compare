import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeSharedUniforms, createSkyMaterial } from './materials.js';
import { buildPark } from './park.js';
import { buildWater, collectFoamSites } from './water.js';
import { createLife } from './life.js';
import { VIEWS } from './views.js';
import { tourPose, TOUR_DURATION } from './tour.js';

const loading = document.getElementById('loading');
const viewsEl = document.getElementById('views');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.2, 900);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.49;
controls.screenSpacePanning = false;

const shared = makeSharedUniforms();
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), createSkyMaterial(shared.uTime));
scene.add(sky);

const hemi = new THREE.HemisphereLight(0xcfe9ff, 0xb8e0c8, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d2, 1.15);
sun.position.set(80, 140, 60);
scene.add(sun);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.12, 0.4, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let park, water, life, foamSites;
let simTime = 0;
let last = performance.now();
let exportMode = false;
let currentView = 0;
let fly = null;

function applyView(i, instant = false) {
  currentView = (i + VIEWS.length) % VIEWS.length;
  const v = VIEWS[currentView];
  controls.minDistance = v.min;
  controls.maxDistance = v.max;
  if (instant) {
    camera.position.set(...v.pos);
    controls.target.set(...v.target);
    controls.update();
  } else {
    fly = {
      t: 0,
      dur: 1.4,
      p0: camera.position.toArray(),
      t0: controls.target.toArray(),
      p1: v.pos,
      t1: v.target,
    };
  }
  [...viewsEl.children].forEach((b, idx) => b.classList.toggle('active', idx === currentView));
}

function buildUI() {
  VIEWS.forEach((v, i) => {
    const b = document.createElement('button');
    b.textContent = v.name;
    b.addEventListener('click', () => applyView(i, false));
    viewsEl.appendChild(b);
  });
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
window.addEventListener('resize', resize);

window.addEventListener('keydown', (e) => {
  if (exportMode) return;
  if (e.key === ']' || e.key === 'ArrowRight') applyView(currentView + 1);
  if (e.key === '[' || e.key === 'ArrowLeft') applyView(currentView - 1);
  const n = Number(e.key);
  if (n >= 1 && n <= 9) applyView(n - 1);
});

function renderFrame() {
  shared.uCamPos.value.copy(camera.position);
  shared.uTime.value = simTime;
  sky.position.copy(camera.position);
  composer.render();
}

function updateWorld(dt) {
  if (life) life.update(simTime, dt);
  if (water) {
    water.waveMat.uniforms.uWaveAmp.value = life && life.state.wavePhase > 0 ? 0.35 + life.state.wavePhase * 0.7 : 0.08;
    water.waveMat.uniforms.uTime.value = simTime;
  }
}

function tick(now) {
  if (!exportMode) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    simTime += dt;
    if (fly) {
      fly.t += dt;
      const u = Math.min(1, fly.t / fly.dur);
      const k = u * u * (3 - 2 * u);
      camera.position.set(
        fly.p0[0] + (fly.p1[0] - fly.p0[0]) * k,
        fly.p0[1] + (fly.p1[1] - fly.p0[1]) * k,
        fly.p0[2] + (fly.p1[2] - fly.p0[2]) * k
      );
      controls.target.set(
        fly.t0[0] + (fly.t1[0] - fly.t0[0]) * k,
        fly.t0[1] + (fly.t1[1] - fly.t0[1]) * k,
        fly.t0[2] + (fly.t1[2] - fly.t0[2]) * k
      );
      if (u >= 1) fly = null;
    }
    controls.update();
    updateWorld(dt);
    renderFrame();
  }
  requestAnimationFrame(tick);
}

async function boot() {
  await new Promise((r) => requestAnimationFrame(r));
  park = buildPark(shared);
  scene.add(park.group);
  water = buildWater(shared);
  scene.add(water.group);
  foamSites = collectFoamSites(park.grid);
  life = createLife(scene, park.rides, foamSites, park.falls);
  buildUI();
  applyView(0, true);
  loading.classList.add('hidden');
  last = performance.now();
  requestAnimationFrame(tick);
}

window.videoExport = {
  runs: ['tour'],
  async begin(name, opts = {}) {
    const fps = opts.fps || 60;
    exportMode = true;
    viewsEl.classList.add('hidden');
    controls.enabled = false;
    fly = null;
    simTime = 0;
    last = performance.now();
    const frames = Math.round(TOUR_DURATION * fps);
    this._fps = fps;
    this._frames = frames;
    updateWorld(0);
    const pose = tourPose(0);
    camera.position.set(...pose.pos);
    camera.lookAt(...pose.target);
    renderFrame();
    return { frames };
  },
  async frame(i) {
    const fps = this._fps || 60;
    simTime = i / fps;
    const pose = tourPose(simTime);
    camera.position.set(...pose.pos);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
    updateWorld(1 / fps);
    renderFrame();
  },
  end() {
    exportMode = false;
    controls.enabled = true;
    viewsEl.classList.remove('hidden');
    applyView(currentView, true);
    last = performance.now();
  },
};

boot().catch((err) => {
  console.error(err);
  loading.textContent = '场景加载失败：' + err.message;
});
