import * as THREE from './vendor/three.module.min.js';
import {
  SUN_DIR,
  createSunShadowRig,
  createVoxelMaterial,
  createWaterMaterial,
  createSkyDomeMesh,
  createSignageSystem,
} from './materials.js';
import { VoxelBatchBuilder } from './voxelEngine.js';
import { buildTerrainAndRivers } from './world/terrainAndRivers.js';
import { buildRidesAndSlides } from './world/ridesAndSlides.js';
import { buildZonesAndProps } from './world/zonesAndProps.js';
import { createParkDynamics } from './dynamics.js';
import { createCameraAndTourController } from './cameraAndTour.js';

function bootstrap() {
  const canvas = document.getElementById('park-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x8be0ff, 1.0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 1550);

  function syncViewportSize() {
    const w = Math.max(1, window.innerWidth || canvas.clientWidth || 1280);
    const h = Math.max(1, window.innerHeight || canvas.clientHeight || 720);
    // Support up to 3840x2160 cleanly (§17.3)
    const maxDpr = (w >= 2560 || h >= 1440) ? 1.0 : Math.min(window.devicePixelRatio || 1, 2.0);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  syncViewportSize();

  // 1. Sun Shadow Rig, Shared Shader Uniforms & Procedural Signage Atlas
  const sunShadowRig = createSunShadowRig();
  const sharedUniforms = {
    uTime: { value: 0.0 },
    uSunDir: { value: SUN_DIR.clone() },
    uShadowMap: { value: sunShadowRig.target.texture },
    uShadowMatrix: { value: sunShadowRig.shadowMatrix },
    uWaveEventAmp: { value: 0.0 },
    uWaveEventTime: { value: 0.0 },
  };

  const solidVoxelMat = createVoxelMaterial(sharedUniforms, { translucent: false, opacity: 1.0 });
  const transVoxelMat = createVoxelMaterial(sharedUniforms, { translucent: true, opacity: 0.42 });
  const waterMat = createWaterMaterial(sharedUniforms);
  const signage = createSignageSystem();

  // 2. Summer Anime Sky Dome
  const skyDome = createSkyDomeMesh(sharedUniforms);
  scene.add(skyDome);

  // 3. Build Park Terrain, Pools, Lazy River, Crystal Tunnel, Bridges & Water Surface
  const structBuilder = new VoxelBatchBuilder();
  const glassBuilder = new VoxelBatchBuilder();

  const {
    terrain,
    terrainGeo,
    waterGeo,
    lazyRiverCurve,
    waterfalls,
  } = buildTerrainAndRivers(structBuilder, signage);

  const terrainMesh = new THREE.Mesh(terrainGeo, solidVoxelMat);
  scene.add(terrainMesh);

  // 4. Build Sky Tower, Extreme & Family Towers, Tube Conveyors, All 15 Waterslides & Surf Simulator
  const rides = buildRidesAndSlides(structBuilder, terrain, signage, solidVoxelMat, transVoxelMat);
  scene.add(rides.opaqueSlideMesh);
  scene.add(rides.transSlideMesh);
  scene.add(rides.dynamicGroup);

  // 5. Build Entrance Gate, Plaza, Service Buildings, Beach, Kids Water Castle, Activity Pool, Hot Springs, Food Street & Bay
  const props = buildZonesAndProps(structBuilder, glassBuilder, terrain, signage, solidVoxelMat);
  scene.add(props.propGroup);

  const structMesh = new THREE.Mesh(structBuilder.buildGeometry(), solidVoxelMat);
  scene.add(structMesh);

  const glassMesh = new THREE.Mesh(glassBuilder.buildGeometry(), transVoxelMat);
  glassMesh.renderOrder = 3;
  scene.add(glassMesh);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.renderOrder = 2;
  scene.add(waterMesh);

  // 6. Bake 2048x2048 Afternoon Sun Shadow Map across all static solid voxel meshes
  sunShadowRig.bake(renderer, [terrainMesh, structMesh, rides.opaqueSlideMesh]);

  // 7. Create Deterministic Park Dynamics (Swim Rings, Rafts, Mats, Foam, Splash Particles, Ribbons & Big Events)
  const dynamics = createParkDynamics({
    scene,
    sharedUniforms,
    sharedVoxelMat: solidVoxelMat,
    transVoxelMat,
    signage,
    lazyRiverCurve,
    waterfalls,
    rides,
    props,
  });

  function renderAtTime(simSeconds) {
    skyDome.position.copy(camera.position);
    dynamics.update(simSeconds);
    renderer.render(scene, camera);
  }

  // 8. Viewpoint Switcher, OrbitControls, 15-Shot Tour Director & window.videoExport
  const cameraCtrl = createCameraAndTourController({
    camera,
    domElement: canvas,
    terrain,
    renderAtTime,
  });

  window.addEventListener('resize', () => {
    syncViewportSize();
    if (!cameraCtrl.isExporting()) {
      renderer.render(scene, camera);
    }
  });

  // Initial deterministic render at t = 0
  const tStartMs = performance.now();
  renderAtTime(0);

  // Interactive loop (yields completely to deterministic frame(i) during videoExport!)
  function tick(nowMs) {
    requestAnimationFrame(tick);
    if (cameraCtrl.isExporting()) return;
    const elapsedSec = (nowMs - tStartMs) * 0.001;
    cameraCtrl.updateInteractiveCamera(nowMs);
    renderAtTime(elapsedSec);
  }
  requestAnimationFrame(tick);
}

bootstrap();
