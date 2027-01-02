import * as THREE from 'three';
import { createCoreScene } from './core/scene.js';
import { BRIDGE_CONFIG, LIGHTING_PRESETS, getCableY } from './config.js';
import { createBridgeMaterials } from './bridge/materials.js';
import { createBridgeTowers } from './bridge/towers.js';
import { createBridgeCables } from './bridge/cables.js';
import { createBridgeDeck } from './bridge/deck.js';
import { createBayWaterAndVessels } from './env/water.js';
import { createEnvironmentAndSky } from './env/terrain_sky.js';
import { createBridgeTraffic } from './env/traffic.js';
import { createLightingController } from './systems/lighting.js';
import { createCameraController } from './systems/camera.js';
import { createHudController } from './ui/hud.js';

export function bootApp() {
  const container = document.getElementById('canvas-container');
  const core = createCoreScene(container);

  // Scene state shared across modules, HUD & debug telemetry
  const state = {
    mood: 'sunset',
    fogMultiplier: 0.65,
    trafficDensity: 0.72,
    flyoverActive: false,
    bridgeLightsIntensity: LIGHTING_PRESETS.sunset.bridgeLightsIntensity,
    modules: {},
  };

  // Phase 2: Procedural Golden Gate Bridge Assembly
  const bridgeMaterials = createBridgeMaterials();
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'GoldenGateBridge';

  const towers = createBridgeTowers(bridgeMaterials);
  const cables = createBridgeCables(bridgeMaterials);
  const deck = createBridgeDeck(bridgeMaterials);

  bridgeGroup.add(towers.group);
  bridgeGroup.add(cables.group);
  bridgeGroup.add(deck.group);
  core.scene.add(bridgeGroup);

  // Phase 3: Living Environment
  const water = createBayWaterAndVessels();
  const envSky = createEnvironmentAndSky();
  const traffic = createBridgeTraffic();

  core.scene.add(envSky.group);
  core.scene.add(water.group);
  core.scene.add(traffic.group);

  state.modules.bridge = { materials: bridgeMaterials, group: bridgeGroup, towers, cables, deck };
  state.modules.water = water;
  state.modules.envSky = envSky;
  state.modules.traffic = traffic;

  // Phase 4: Lighting Atmospheres, Cinematic Flyover Camera & Glassmorphic HUD
  const lighting = createLightingController(core, state, state.modules);
  const cameraController = createCameraController(core, state);
  const hud = createHudController({ state, lighting, cameraController, traffic });

  traffic.setDensity(state.trafficDensity);

  state.modules.lighting = lighting;
  state.modules.cameraController = cameraController;
  state.modules.hud = hud;

  core.updatables.push((dt, elapsed) => {
    lighting.update(dt);
    cameraController.update(dt);
    towers.update(dt, elapsed, state.bridgeLightsIntensity);
    deck.update(dt, elapsed, state.bridgeLightsIntensity);
    water.update(dt, elapsed);
    envSky.update(dt, elapsed);
    traffic.update(dt, elapsed);
  });

  // Expose structured inspection handle for automated tests & interactive tuning
  window.__GGB__ = {
    core,
    state,
    config: BRIDGE_CONFIG,
    presets: LIGHTING_PRESETS,
    getCableY,
    setMood(moodId, instant = false) {
      const ok = lighting.setMood(moodId, instant);
      if (ok) hud.syncMoodUI(moodId);
      return ok;
    },
    setFog(val01, instant = false) {
      const v = lighting.setFogMultiplier(val01, instant);
      hud.syncFogUI(v);
      return v;
    },
    setTraffic(val01) {
      const v = THREE.MathUtils.clamp(Number(val01), 0, 1);
      state.trafficDensity = v;
      traffic.setDensity(v);
      hud.syncTrafficUI(v);
      return traffic.getActiveCount();
    },
    setFlyover(active, options) {
      return cameraController.setFlyover(active, options);
    },
    setFlyoverProgress(t) {
      cameraController.setFlyoverProgress(t);
    },
    getBridgeReport() {
      const box = new THREE.Box3().setFromObject(bridgeGroup);
      let instancedCount = 0;
      let meshCount = 0;
      bridgeGroup.traverse((obj) => {
        if (obj.isInstancedMesh) instancedCount += 1;
        if (obj.isMesh) meshCount += 1;
      });
      return {
        orangeHex: '#' + bridgeMaterials.orangeSteel.color.getHexString().toUpperCase(),
        orangeMetalness: bridgeMaterials.orangeSteel.metalness,
        towerCount: towers.towers.length,
        beaconCount: towers.beacons.length,
        cables: cables.stats,
        deck: deck.stats,
        instancedMeshCount: instancedCount,
        totalMeshCount: meshCount,
        boundsMin: box.min.toArray(),
        boundsMax: box.max.toArray(),
      };
    },
    getEnvSnapshot() {
      const shipPositions = water.ships.map((s) => (s.group ? s.group.position.toArray() : s.position.toArray()));
      const sailboatPositions = water.sailboats.map((s) => (s.group ? s.group.position.toArray() : s.position.toArray()));
      const gullSamples = envSky.seagulls.slice(0, 4).map((g) => ({
        pos: g.position.toArray(),
        wingAngle: g.userData?.wingAngle ?? (g.leftWing ? g.leftWing.rotation.z : 0),
      }));
      const fogXs = envSky.fogLayerGroup.children.slice(0, 5).map((f) => f.position.x);
      const northbound = traffic.vehicles.filter((v) => v.dir < 0).slice(0, 3).map((v) => v.z);
      const southbound = traffic.vehicles.filter((v) => v.dir > 0).slice(0, 3).map((v) => v.z);
      return {
        waterTime: water.waterUniforms.uTime.value,
        skyTime: envSky.skyUniforms.uTime.value,
        shipCount: water.ships.length,
        sailboatCount: water.sailboats.length,
        seagullCount: envSky.seagulls.length,
        fogBankCount: envSky.fogLayerGroup.children.length,
        terrainMeshCount: envSky.terrainMeshes.length,
        activeTraffic: traffic.getActiveCount(),
        maxTraffic: traffic.maxVehicles,
        shipPositions,
        sailboatPositions,
        gullSamples,
        fogXs,
        northbound,
        southbound,
      };
    },
    getStats() {
      const info = core.renderer.info;
      return {
        frameCount: core.frameCount,
        elapsed: core.elapsed,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        mood: state.mood,
        fogMultiplier: state.fogMultiplier,
        fogDensity: core.scene.fog ? core.scene.fog.density : 0,
        trafficDensity: state.trafficDensity,
        activeTraffic: traffic.getActiveCount(),
        flyoverActive: state.flyoverActive,
        flyoverProgress: cameraController.getProgress(),
        lighting: lighting.getCurrentState(),
        cameraPosition: core.camera.position.toArray(),
        cameraTarget: core.controls.target.toArray(),
      };
    },
  };

  let rafId = 0;
  function animate() {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(core.clock.getDelta(), 0.05);
    core.renderFrame(dt);
  }
  animate();

  requestAnimationFrame(() => {
    const loader = document.getElementById('loading-overlay');
    if (loader) {
      loader.classList.add('hidden');
    }
  });

  return { core, state, stop: () => cancelAnimationFrame(rafId) };
}

bootApp();
