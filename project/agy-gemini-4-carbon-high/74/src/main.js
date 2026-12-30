// Entry bootstrap for "星际战舰编队：旗舰与护卫舰"
// Builds all shared 1x1x1 voxel models, initializes the WebGL 2 HDR renderer,
// wires window.videoExport, and runs the continuous 75.0-second seamless loop.

import {
  buildShuttleModel,
  buildMissileModel,
  buildPulseTurretModel,
  buildCiwsTurretModel,
  buildCloseGuardModel,
  buildVanguardModel,
  buildFlagshipModel,
  buildShieldEnvelopeMesh,
} from './fleetModels.js';

import {
  buildHangarInteriorModel,
  buildMaintenanceArmModel,
  buildBridgeInteriorModel,
  buildBridgeHoloFleetNodeModel,
  buildPowerCoreAtriumModel,
  buildEnergyCorridorModel,
  buildEnergyBlockModel,
  buildLoaderClampModel,
} from './interiorModels.js';

import {
  buildIntactAsteroidModel,
  buildFracturedAsteroidModel,
  buildVoxelShardModels,
} from './asteroidModels.js';

import {
  CYCLE_DURATION,
  createTimelineMetadata,
  evaluateTimeline,
} from './timeline.js';

import { FleetRenderer } from './renderer.js';
import { installVideoExportController } from './videoExport.js';

function buildAllModels() {
  const shuttle = buildShuttleModel();
  const missile = buildMissileModel();
  const pulseTurret = buildPulseTurretModel();
  const ciwsTurret = buildCiwsTurretModel();
  const closeGuard = buildCloseGuardModel();
  const vanguard = buildVanguardModel();
  const flagship = buildFlagshipModel();

  const hangar = buildHangarInteriorModel(shuttle);
  const maintenanceArm = buildMaintenanceArmModel();
  const bridge = buildBridgeInteriorModel();
  const bridgeHoloNode = buildBridgeHoloFleetNodeModel();
  const powerCoreAtrium = buildPowerCoreAtriumModel();
  const energyCorridor = buildEnergyCorridorModel();
  const energyBlock = buildEnergyBlockModel();
  const loaderClamp = buildLoaderClampModel();

  // 3 Intact surrounding voxel asteroid archetypes (Large hollow monolith, Medium stepped boulder, Small rock)
  const ambientAsteroids = [
    buildIntactAsteroidModel(58, 48, 52, 9101, true),
    buildIntactAsteroidModel(36, 32, 34, 9202, true),
    buildIntactAsteroidModel(20, 18, 20, 9303, false),
  ];

  // 4 Breakable Voronoi Target Asteroids matching the 4 weapon roles!
  const targetAsteroids = [
    buildFracturedAsteroidModel({ nx: 70, ny: 58, nz: 62, seed: 4001, mode: 'cleave' }), // A: Main Beam
    buildFracturedAsteroidModel({ nx: 56, ny: 48, nz: 52, seed: 4002, mode: 'spall' }),  // B: Pulse Turrets
    buildFracturedAsteroidModel({ nx: 66, ny: 56, nz: 60, seed: 4003, mode: 'burst' }),  // C: Vanguard Missiles
    buildFracturedAsteroidModel({ nx: 44, ny: 38, nz: 42, seed: 4004, mode: 'shred' }),  // D: Close-Guard CIWS
  ];

  const voxelShards = buildVoxelShardModels();

  // Hull-conforming 3D energy shield envelopes echoing the fleet's dual-prong silhouette
  const shields = {
    flagship: buildShieldEnvelopeMesh(192, 118, 608, 0.24, 44, 30),
    closeGuard: buildShieldEnvelopeMesh(46, 30, 108, 0.20, 28, 20),
    vanguard: buildShieldEnvelopeMesh(56, 26, 122, 0.28, 30, 20),
  };

  return {
    shuttle,
    missile,
    pulseTurret,
    ciwsTurret,
    closeGuard,
    vanguard,
    flagship,
    hangar,
    maintenanceArm,
    bridge,
    bridgeHoloNode,
    powerCoreAtrium,
    energyCorridor,
    energyBlock,
    loaderClamp,
    ambientAsteroids,
    targetAsteroids,
    voxelShards,
    shields,
  };
}

function bootstrap() {
  const canvas = document.getElementById('viewport');
  const models = buildAllModels();
  const timelineMeta = createTimelineMetadata(models);
  const renderer = new FleetRenderer(canvas, models, timelineMeta);

  const syncViewport = () => {
    const cssW = window.innerWidth || canvas.clientWidth || 1280;
    const cssH = window.innerHeight || canvas.clientHeight || 720;
    const dpr = Math.min(2.0, window.devicePixelRatio || 1);
    renderer.resize(cssW, cssH, dpr);
  };

  const renderAtGlobalTime = (globalTime) => {
    const state = evaluateTimeline(timelineMeta, models, globalTime);
    renderer.render(state);
  };

  let isExporting = false;
  let playbackOffsetSec = 0.0;
  let lastPerfSec = performance.now() * 0.001;

  installVideoExportController({
    renderAtGlobalTime,
    syncViewport,
    finishGpu: () => renderer.finish(),
    setExportActive: (active, resumeTime = 0.0) => {
      isExporting = active;
      if (!active) {
        lastPerfSec = performance.now() * 0.001;
        playbackOffsetSec = ((resumeTime % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;
      }
    },
  });

  window.addEventListener('resize', () => {
    syncViewport();
    if (!isExporting) {
      renderAtGlobalTime(playbackOffsetSec);
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      syncViewport();
    });
    ro.observe(canvas);
  }

  // Render initial frame synchronously at t = 0.0
  syncViewport();
  renderAtGlobalTime(0.0);

  function tick(nowMs) {
    const nowSec = nowMs * 0.001;
    const dt = Math.min(0.1, Math.max(0.0, nowSec - lastPerfSec));
    lastPerfSec = nowSec;

    if (!isExporting) {
      playbackOffsetSec = (playbackOffsetSec + dt) % CYCLE_DURATION;
      renderAtGlobalTime(playbackOffsetSec);
    }
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

bootstrap();
