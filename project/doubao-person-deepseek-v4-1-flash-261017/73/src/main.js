import * as THREE from 'three';
import { createSky } from './sky.js';
import { createCameraRig } from './camera.js';
import { RenderPipeline } from './post.js';
import { createPier } from './pier.js';
import { createHill } from './hill.js';
import { createWater } from './water.js';
import { createLighthouse } from './lighthouse.js';
import { createPuddles } from './puddles.js';
import { createWeather } from './weather.js';
import { rainIntensity, sunFactor, cloudCover } from './timeline.js';

const app = {
  time: 0,
  exportMode: false,
  paused: false,
  modules: {},
};

function init() {
  const container = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe3f5f1, 52, 130);
  const sky = createSky(scene);
  const rig = createCameraRig(renderer.domElement);
  const pipeline = new RenderPipeline(renderer);

  const pier = createPier(scene);
  const hill = createHill(scene);
  const water = createWater(scene, pipeline);
  const lighthouse = createLighthouse(scene);
  const puddles = createPuddles(scene, pipeline);
  const weather = createWeather(scene);

  const modules = { pier, hill, water, lighthouse, puddles, weather };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    rig.camera.aspect = w / h;
    rig.camera.updateProjectionMatrix();
    pipeline.resize(w * dpr, h * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  let lastT = 0;
  function update(t, dt) {
    sky.update(t);
    water.update(t, rig.camera, dt);
    lighthouse.update(t);
    const env = { rain: rainIntensity(t), sun: sunFactor(t), cover: cloudCover(t) };
    puddles.update(t, rig.camera, env);
    weather.update(t, rig.camera, env);
  }

  function renderFrame(t, dt = 0.016) {
    update(t, dt);
    rig.controls.update();
    pipeline.render(scene, rig.camera);
  }

  let start = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    if (app.paused || app.exportMode) return;
    const t = (now - start) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, t - lastT));
    lastT = t;
    app.time = t;
    renderFrame(t, dt);
  }

  app.renderer = renderer;
  app.scene = scene;
  app.sky = sky;
  app.rig = rig;
  app.camera = rig.camera;
  app.pipeline = pipeline;
  app.modules = modules;
  app.update = update;
  app.renderFrame = renderFrame;
  app.setTime = (t) => { app.paused = true; app.time = t; renderFrame(t, 0.016); };
  app.resume = () => { app.paused = false; app.restartClock(); };
  app.restartClock = () => { start = performance.now() - app.time * 1000; lastT = app.time; };

  window.__APP = app;
  requestAnimationFrame(animate);

  renderFrame(0, 0.016);
  window.__APP_READY = true;
}

try {
  init();
} catch (err) {
  console.error('[init error]', err);
  window.__APP_ERROR = String(err && err.stack || err);
  throw err;
}