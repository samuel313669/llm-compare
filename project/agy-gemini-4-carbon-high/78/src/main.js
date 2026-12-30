import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createProceduralTextures } from './utils/textures.js';
import { createMaterials } from './utils/materials.js';
import { createEnvironment } from './world/environment.js';
import { createMainRock } from './world/mainRock.js';
import { createCityWall } from './world/cityWall.js';
import { createLowerCity } from './world/lowerCity.js';
import { createSanctuary } from './world/sanctuary.js';
import { createSatelliteIslands } from './world/satelliteIslands.js';
import { createBridgesAndRingRoad } from './world/bridges.js';
import { createWaterSystem } from './world/waterSystem.js';
import { createDynamicsSystem } from './world/dynamics.js';
import { createViewpointController } from './camera/viewpoints.js';
import { installVideoExport } from './camera/tour.js';
import { createViewpointSwitcher } from './ui/switcher.js';

function detectSoftwareRenderer(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function bootstrap() {
  const canvas = document.getElementById('scene-canvas');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });

  const gl = renderer.getContext();
  const isSoftwareRenderer = detectSoftwareRenderer(gl);

  const getEffectivePixelRatio = () =>
    isSoftwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 2);

  renderer.setPixelRatio(getEffectivePixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  // PerspectiveCamera only (Section 13: 所有观景点和 tour 镜头组都使用透视相机)
  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.8,
    3800
  );

  // Post-processing pipeline: RenderPass + refined UnrealBloomPass (for Crystal Orb, Bottom Crystals & Lighthouse) + OutputPass
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.34, // strength
    0.58, // radius
    0.86  // threshold so warm stone stays crisp while emissive crystals/orb/lantern glow softly
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // Shared global shader uniforms
  const sharedUniforms = {
    uTime: { value: 0 },
    uCloudSweep: { value: 3.5 },
  };

  // Build Textures, Shared Materials & All Architectural/Natural Subsystems
  const textures = createProceduralTextures();
  const materials = createMaterials(textures, sharedUniforms);
  const flagAnchors = [];

  const envRefs = createEnvironment(scene, sharedUniforms, { isSoftwareRenderer });
  const rockRefs = createMainRock(scene, materials);
  createCityWall(scene, materials, flagAnchors);
  const lowerCityRefs = createLowerCity(scene, materials, flagAnchors);
  const sanctuaryRefs = createSanctuary(scene, materials, flagAnchors);
  const satRefs = createSatelliteIslands(scene, materials, flagAnchors);
  createBridgesAndRingRoad(scene, materials);
  const waterRefs = createWaterSystem(scene, materials, textures, sharedUniforms);

  const dynamics = createDynamicsSystem(
    scene,
    materials,
    sharedUniforms,
    flagAnchors,
    envRefs,
    rockRefs,
    lowerCityRefs,
    sanctuaryRefs,
    satRefs,
    waterRefs
  );

  // Viewpoint Controller & Compact UI Switcher
  let switcherUI = null;
  const viewpointCtrl = createViewpointController(camera, canvas, (vp, idx) => {
    if (switcherUI) {
      switcherUI.updateActiveViewpoint(vp, idx);
    }
  });
  switcherUI = createViewpointSwitcher(viewpointCtrl);

  function renderAtTime(timeSeconds) {
    dynamics.update(timeSeconds);
    composer.render();
  }

  // Deterministic Video Export Interface (Section 14.3)
  let liveTime = 0;
  let lastPerfNow = performance.now();

  const exportController = installVideoExport({
    camera,
    renderer,
    viewpointCtrl,
    setExportModeUI: (isExporting) => switcherUI.setExportMode(isExporting),
    renderAtTime,
    onEndExport: () => {
      lastPerfNow = performance.now();
    },
  });

  // Responsive Viewport Resize (supports up to 3840x2160 4K video export)
  function onResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getEffectivePixelRatio());
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  // Initial synchronous first render
  renderAtTime(0);

  // Main Interactive Animation Loop
  function animate(now) {
    requestAnimationFrame(animate);
    if (exportController.isExporting()) {
      return; // In videoExport mode, simulation time & rendering are driven solely by frame(i)!
    }
    const dt = Math.min(0.1, Math.max(0.0001, (now - lastPerfNow) * 0.001));
    lastPerfNow = now;
    liveTime += dt;

    viewpointCtrl.update(dt);
    renderAtTime(liveTime);
  }

  requestAnimationFrame(animate);
}

bootstrap();
