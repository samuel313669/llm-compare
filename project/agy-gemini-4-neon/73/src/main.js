import * as THREE from 'three';
import {
  PALETTE,
  SUN_DIR,
  SHARED_UNIFORMS,
  evalCloudShadowAt,
} from './config.js';
import { createHarborTextures } from './textures/proceduralTextures.js';
import { buildBaseAndQuay } from './scene/baseAndQuay.js';
import { buildWaterAndPuddles } from './scene/waterAndPuddles.js';
import { buildHarborBuildings } from './scene/buildings.js';
import { buildHarborBoats } from './scene/boats.js';
import { buildHarborProps } from './scene/props.js';
import { buildHarborWildlife } from './scene/wildlife.js';
import { buildSunshowerWeather } from './weather/sunshower.js';
import { setupCameraAndExport } from './camera/tourAndExport.js';

function init() {
  const canvas = document.getElementById('scene-canvas');

  // High-key crisp WebGL renderer with preserveDrawingBuffer for rock-solid screenshot/video export
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(PALETTE.skyMid, 1.0);

  const scene = new THREE.Scene();
  // Soft pale cyan-white aerial sunshower haze fading only far-distance elements smoothly
  scene.fog = new THREE.Fog(PALETTE.skyMid, 42, 148);

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 0.12, 260);

  // =========================================================================
  // HIGH-KEY JAPANESE ANIME SUNSHOWER LIGHTING RIG
  // =========================================================================
  // 1. Bright pale cyan-white sky hemisphere + soft sea-teal bounce light (low-contrast watercolor brightness!)
  const hemiLight = new THREE.HemisphereLight(0xf0fafb, 0x79aebc, 1.24);
  hemiLight.position.set(0, 30, 0);
  scene.add(hemiLight);

  // 2. Primary afternoon sun casting clean crisp shadows across the tight 24x24 diorama
  const sunLight = new THREE.DirectionalLight(0xfff5d8, 1.48);
  sunLight.position.copy(SUN_DIR).multiplyScalar(38);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 85;
  const shadowSpan = 16.5;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.028;
  scene.add(sunLight);

  // 3. Soft sky-cyan opposite fill keeping boat undersides & quay shadows luminous sea-teal
  const fillLight = new THREE.DirectionalLight(0xc2eaf2, 0.44);
  fillLight.position.set(22, 16, 18);
  scene.add(fillLight);

  // =========================================================================
  // BUILD ALL SCENE MODULES
  // =========================================================================
  const textures = createHarborTextures();
  const baseAndQuay = buildBaseAndQuay(scene, textures);
  const waterAndPuddles = buildWaterAndPuddles(scene);
  const buildings = buildHarborBuildings(scene, textures);
  const boats = buildHarborBoats(scene, textures);
  const props = buildHarborProps(scene, textures);
  const wildlife = buildHarborWildlife(scene, props.bollardGullSpot);
  const weather = buildSunshowerWeather(scene, props.lampDripPoints);

  // =========================================================================
  // RESPONSIVE SIZING (Supports standard desktop up to full 3840x2160 4K!)
  // =========================================================================
  function handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Keep backing store <= 3840px wide safely while allowing true 3840x2160 4K at DPR 1
    if (w * dpr > 3840) dpr = 3840 / w;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    SHARED_UNIFORMS.uViewportSize.value.set(w * dpr, h * dpr);
    waterAndPuddles.resize(w * dpr, h * dpr);
  }
  handleResize();
  window.addEventListener('resize', handleResize);

  // =========================================================================
  // DETERMINISTIC SIMULATION STEP & RENDER PIPELINE
  // =========================================================================
  let exportMode = false;
  let simTime = 0;

  function resetSimulation() {
    simTime = 0;
    wildlife.resetState();
  }

  const reflectionSkip = [weather.rainMesh];

  function updateAndRender(t) {
    SHARED_UNIFORMS.uTime.value = t;
    const centerCloud = evalCloudShadowAt(0, 0, t);
    SHARED_UNIFORMS.uCloudDimGlobal.value = centerCloud;
    sunLight.intensity = 1.48 * (1.0 - centerCloud * 0.42);
    hemiLight.intensity = 1.24 * (1.0 - centerCloud * 0.14);

    // Update all dynamic subsystems deterministically at exact time t
    weather.update(t);
    baseAndQuay.update(t);
    buildings.update(t);
    const boatResult = boats.update(t);
    props.update(t, boatResult.evalWakeRockAt);
    wildlife.update(t, camera);
    waterAndPuddles.update(t, boatResult.boatPositions, boatResult.tetrapodWakeBoost);

    // Live planar reflection pass -> Main cel-shaded anime harbor render pass
    waterAndPuddles.renderReflection(renderer, scene, camera, reflectionSkip);
    renderer.render(scene, camera);
  }

  const cameraSys = setupCameraAndExport(camera, canvas, {
    setExportMode(flag) {
      exportMode = flag;
      if (!flag) {
        lastTimestamp = performance.now();
        scheduleNextFrame(0);
      }
    },
    resetSimulation,
    updateAndRender,
  });

  // Render clean initial frame immediately on load
  updateAndRender(0);

  // Cooperative real-time loop: pauses cleanly in exportMode and yields gracefully on slow software GPUs
  let lastTimestamp = performance.now();
  let pendingRaf = 0;

  function scheduleNextFrame(delayMs = 0) {
    if (exportMode) return;
    if (delayMs > 0) {
      setTimeout(() => {
        if (!exportMode) pendingRaf = requestAnimationFrame(animate);
      }, delayMs);
    } else {
      pendingRaf = requestAnimationFrame(animate);
    }
  }

  function animate(now) {
    pendingRaf = 0;
    if (exportMode) return;

    const frameStart = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) * 0.001));
    lastTimestamp = now;
    simTime += dt;

    cameraSys.controls.update();
    cameraSys.clampTarget();
    updateAndRender(simTime);

    // If a single frame took >120ms (e.g., software SwiftShader), yield briefly so browser UI/compositor stay snappy
    const elapsed = performance.now() - frameStart;
    scheduleNextFrame(elapsed > 120 ? 32 : 0);
  }

  void pendingRaf;
  scheduleNextFrame(0);
}

init();
