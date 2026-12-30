import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { SUN_DIR, SKY_HORIZON_COLOR } from './palette.js';
import { createAnimeVoxelMaterial } from './materials.js';
import { buildSkyAndEnvironment } from './skyAndEnv.js';
import { buildTerrainAndPools } from './terrainAndPools.js';
import { buildFrontAndMidZones } from './zonesFrontMid.js';
import { buildSlidesAndTowers } from './slidesAndTowers.js';
import { createParkDynamics } from './dynamics.js';
import { setupCameraAndTour } from './cameraAndTour.js';

function init() {
  const container = document.getElementById('canvas-root');
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 720;

  // 1. Renderer configured for bright high-key summer anime clarity up to 3840x2160
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  container.appendChild(renderer.domElement);

  // 2. Scene & Perspective Camera (never orthographic!)
  const scene = new THREE.Scene();
  scene.background = SKY_HORIZON_COLOR.clone();

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 2200);

  // 3. Summer Early-Afternoon Lighting Rig (§14)
  // High front-right warm-white sun casting short soft afternoon shadows
  const sunLight = new THREE.DirectionalLight(0xfff9ee, 1.98);
  sunLight.position.copy(SUN_DIR).multiplyScalar(240);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  sunLight.shadow.camera.left = -185;
  sunLight.shadow.camera.right = 185;
  sunLight.shadow.camera.top = 155;
  sunLight.shadow.camera.bottom = -155;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  // Uniform sky-blue ambient + cyan-white water bounce hemisphere illumination
  const hemiLight = new THREE.HemisphereLight(0xa4dfff, 0x8beeff, 0.94);
  scene.add(hemiLight);

  // Gentle cool fill light from opposite angle so shaded geometry stays airy & crisp
  const fillLight = new THREE.DirectionalLight(0xc2e6ff, 0.30);
  fillLight.position.set(-140, 80, -120);
  scene.add(fillLight);

  // 4. Unified Anime Voxel Material (shared across all solid voxel geometry!)
  const voxelMat = createAnimeVoxelMaterial({
    useVoxelAttrs: true,
    defaultVoxelSize: 0.25,
  });

  // 5. Assemble the Complete 340m x 240m Voxel Waterpark!
  const skyEnv = buildSkyAndEnvironment(scene, voxelMat);
  const terrainRefs = buildTerrainAndPools(scene, voxelMat);
  const frontRefs = buildFrontAndMidZones(scene, voxelMat);
  const slideRefs = buildSlidesAndTowers(scene, voxelMat);
  const dynamics = createParkDynamics(scene, voxelMat, frontRefs.dynamicRefs, slideRefs.slideData, terrainRefs);

  // 6. Subtle Luminous Summer Sunlight Glow Post-Processing (§14 & §15)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width >> 1), Math.max(1, height >> 1)),
    0.16, // gentle dreamy sunlight halo without washing out colors
    0.42, // smooth soft radius
    0.92  // high threshold: only bright sun glints, white peaks & neon crystals bloom
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // 7. Render helper (used by both interactive loop and deterministic videoExport!)
  function renderFrameAtTime(simTime, flushGPU = false) {
    skyEnv.update(simTime);
    dynamics.update(simTime);
    composer.render();
    if (flushGPU) {
      const gl = renderer.getContext();
      if (gl && typeof gl.finish === 'function') gl.finish();
    }
  }

  // 8. Viewpoints, Safe OrbitControls, Minimal Signage UI & window.videoExport
  const camCtrl = setupCameraAndTour(camera, renderer.domElement, renderFrameAtTime);

  // 9. Responsive Resize Handler (supports up to 3840x2160 seamlessly!)
  function handleResize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }
  window.addEventListener('resize', handleResize);

  // 10. Interactive Real-Time Animation Loop
  // On hardware GPUs: uncapped native VSync (60–144fps).
  // On software WebGL (e.g. SwiftShader headless): pace frames cleanly after GPU completion
  // so the browser compositor, mouse drag, and UI events stay 100% responsive with zero quality loss.
  const glCtx = renderer.getContext();
  const glRendererStr = String(glCtx?.getParameter?.(glCtx.RENDERER) || '');
  const debugExt = glCtx?.getExtension?.('WEBGL_debug_renderer_info');
  const unmaskedStr = debugExt ? String(glCtx.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '') : '';
  const isSoftwareGL = /swiftshader|llvmpipe|software|mesa/i.test(glRendererStr + ' ' + unmaskedStr);

  let lastNow = performance.now();
  let simTime = 14.5; // Start right in the lively Super Wave Pool action!

  function scheduleNext() {
    requestAnimationFrame(animate);
  }

  function animate(now) {
    if (camCtrl.isExporting()) {
      lastNow = now;
      setTimeout(scheduleNext, 100);
      return;
    }
    const frameStart = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    simTime += dt;
    camCtrl.update(dt);
    renderFrameAtTime(simTime, isSoftwareGL);
    const frameMs = performance.now() - frameStart;
    if (isSoftwareGL || frameMs > 90) {
      setTimeout(scheduleNext, Math.min(450, Math.max(160, frameMs)));
    } else {
      scheduleNext();
    }
  }

  scheduleNext();
}

init();
