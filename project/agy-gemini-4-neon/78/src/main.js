import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createTextureLibrary } from './core/textures.js';
import { createSharedUniforms, createMaterialLibrary } from './core/materials.js';
import { mergeStaticSubtree } from './core/geometryHelpers.js';
import { buildAtmosphere } from './world/atmosphere.js';
import { buildMainIslandRock } from './world/mainIslandRock.js';
import { buildCityWalls } from './world/cityWalls.js';
import { buildLowerCity } from './world/lowerCity.js';
import { buildCathedralAndTerrace } from './world/cathedral.js';
import { buildWaterSystem } from './world/waterSystem.js';
import { buildSatelliteIslands } from './world/satelliteIslands.js';
import { buildBridgesAndRingRoad } from './world/bridgesAndRingRoad.js';
import { createSceneAnimator } from './animation/sceneAnimator.js';
import { createCameraController } from './camera/viewpoints.js';
import { createTourDirector } from './camera/tour.js';
import { registerVideoExport } from './export/videoExport.js';
import { initViewpointUI } from './ui/viewpointUI.js';

function bootstrap() {
  const container = document.getElementById('viewport');

  // 1) WebGLRenderer with ACES Filmic tone mapping & soft shadows (supports up to 4K 3840x2160)
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  // 2) Scene & Perspective Camera (strictly perspective for all viewpoints and tour)
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.8, 1600);

  // 3) Procedural Textures & Shared Shader Materials
  const sharedUniforms = createSharedUniforms();
  const textures = createTextureLibrary();
  const materials = createMaterialLibrary(textures, sharedUniforms);

  // 4) Build the Entire Celestial Citadel World
  const atmosphere = buildAtmosphere(scene, renderer, sharedUniforms);
  const rockSystem = buildMainIslandRock(materials, textures);
  const cityWalls = buildCityWalls(materials);
  const lowerCity = buildLowerCity(materials);
  const cathedral = buildCathedralAndTerrace(materials, textures);
  const waterSystem = buildWaterSystem(materials, textures);
  const satellites = buildSatelliteIslands(materials, textures);
  const bridgesAndRingRoad = buildBridgesAndRingRoad(materials);

  scene.add(
    rockSystem.group,
    cityWalls.group,
    lowerCity.group,
    cathedral.group,
    waterSystem.group,
    satellites.group,
    bridgesAndRingRoad.group
  );

  // Collapse thousands of static architectural meshes into minimal draw calls while keeping all animated rigs intact
  const dynamicObjects = new Set([
    ...rockSystem.vines.map((v) => v.mesh),
    ...rockSystem.debrisList.map((d) => d.mesh),
    ...lowerCity.swayTrees.map((t) => t.group),
    ...lowerCity.smokePuffs.map((s) => s.mesh),
    ...lowerCity.fountainDrops.map((f) => f.mesh),
    cathedral.orbAssembly,
    satellites.airshipRig.airshipGroup,
    satellites.craneRig.cranePivot,
    satellites.bellRig.bellPivot,
    satellites.bellRig.weathervane,
    satellites.bellRig.chimeRing,
    satellites.waterwheelRig.wheelPivot,
    ...satellites.waterwheelRig.wheelDrops.map((w) => w.mesh),
    satellites.lighthouseRig.beamPivot,
    ...satellites.swayVines.map((v) => v.group),
    ...satellites.islets.map((i) => i.mesh),
  ]);
  const skipMaterials = new Set([
    materials.flagTeal,
    materials.flagCrimson,
    materials.flagGold,
    materials.flagCream,
    materials.flagBlue,
  ]);
  for (const grp of [
    rockSystem.group,
    cityWalls.group,
    lowerCity.group,
    cathedral.group,
    waterSystem.group,
    satellites.group,
    bridgesAndRingRoad.group,
  ]) {
    mergeStaticSubtree(grp, dynamicObjects, skipMaterials);
  }

  // 5) Post-Processing Pipeline: RenderPass -> tuned UnrealBloomPass -> OutputPass
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
    0.26, // refined magical bloom strength
    0.45, // soft radius
    1.02  // high threshold so only luminous crystals, orb, lighthouse & gold specular glints bloom
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function renderNow() {
    composer.render();
  }

  // 6) Deterministic Animator, Camera Viewpoints, UI, Cinematic Tour & Video Export API
  const animator = createSceneAnimator({
    sharedUniforms,
    atmosphere,
    rockSystem,
    lowerCity,
    cathedral,
    waterSystem,
    satellites,
  });

  const cameraController = createCameraController(camera, renderer.domElement);
  initViewpointUI(cameraController);

  const tourDirector = createTourDirector();

  let isExportMode = false;
  registerVideoExport({
    camera,
    cameraController,
    tourDirector,
    animator,
    renderNow,
    onExportModeChange: (active) => {
      isExportMode = active;
    },
  });

  // 7) Responsive Resize Handling (up to 3840x2160)
  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    if (isExportMode) renderNow();
  }
  window.addEventListener('resize', handleResize);

  // 8) Interactive Animation Loop (automatically pauses during deterministic videoExport)
  let simTime = 0;
  let lastNow = performance.now();
  let firstFrameDone = false;

  animator.update(0);

  function tick(now) {
    requestAnimationFrame(tick);
    if (isExportMode) {
      lastNow = now;
      return;
    }
    const dt = firstFrameDone ? Math.min(0.05, (now - lastNow) * 0.001) : 0;
    lastNow = now;
    simTime += dt;

    animator.update(simTime);
    cameraController.update(dt);
    renderNow();
    firstFrameDone = true;
    window.__CITADEL_READY__ = true;
  }

  requestAnimationFrame(tick);
}

bootstrap();
