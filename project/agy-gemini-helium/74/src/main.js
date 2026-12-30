/**
 * Bootstrap & deterministic videoExport controller for 「星际战舰编队：旗舰与护卫舰」.
 * Zero UI chrome, automatic seamless 76.0s loop, full window.videoExport contract.
 */

import { buildFlagship, buildPulseTurret, buildGuardFrigate, buildCIWSTurret, buildVanguardFrigate, buildShuttle, buildMissile, buildShieldShell } from './ships.js';
import { buildDestructibleAsteroid, buildStaticAsteroid, buildDebrisChunk } from './asteroids.js';
import { buildThroughHangar, buildBridgeHall, buildPowerCoreAtrium, buildConduitGallery } from './interiors.js';
import { createFleetLayout, createAsteroidLayout, EXPORT_RUNS, getRunSpec, LOOP_DURATION } from './timeline.js';
import { FleetRenderer } from './renderer.js';

function init() {
  const canvas = document.getElementById('scene-canvas');
  const fallback = document.getElementById('fallback-msg');

  const fleet = createFleetLayout();
  const asteroids = createAsteroidLayout();

  // Build pure 1.0-unit integer voxel geometry assets once deterministically
  const tBuild0 = performance.now();
  const assets = {
    flagship: buildFlagship(),
    pulseTurret: buildPulseTurret(false),
    pulseHoverTurret: buildPulseTurret(true),
    guard: buildGuardFrigate(),
    ciws: buildCIWSTurret(),
    vanguard: buildVanguardFrigate(),
    shuttle: buildShuttle(),
    missile: buildMissile(),
    shieldShell: buildShieldShell(18, 28),
    heroRocks: asteroids.hero.map((h, i) => buildDestructibleAsteroid(500 + i * 97, h.r[0], h.r[1], h.r[2], h.id === 0 ? 12 : 9)),
    staticRocks: [
      buildStaticAsteroid(101, 28, 22, 26),
      buildStaticAsteroid(202, 34, 24, 30),
      buildStaticAsteroid(303, 22, 20, 24),
      buildStaticAsteroid(404, 38, 26, 28),
    ],
    debris: [buildDebrisChunk(11), buildDebrisChunk(22), buildDebrisChunk(33)],
    hangar: buildThroughHangar(),
    bridge: buildBridgeHall(),
    reactor: buildPowerCoreAtrium(),
    conduit: buildConduitGallery(),
  };
  const buildMs = Math.round(performance.now() - tBuild0);

  let renderer;
  try {
    renderer = new FleetRenderer(canvas, assets, fleet, asteroids);
  } catch (err) {
    console.error(err);
    fallback.hidden = false;
    return;
  }

  // Handle responsive resizing up to 3840x2160
  const handleResize = () => {
    renderer.resize(window.innerWidth || 1280, window.innerHeight || 720);
  };
  window.addEventListener('resize', handleResize);
  handleResize();

  // Playback & export state
  let exporting = false;
  let activeRun = EXPORT_RUNS[0];
  let exportFps = 60;
  let currentT = 0.0;
  let lastWall = performance.now();
  let lastMode = 'space';

  // Expose minimal read-only debug handle (no UI!) for verification inspection
  window.__starfleetDebug = {
    loopDuration: LOOP_DURATION,
    buildMs,
    fleetCounts: {
      flagship: 1,
      guards: fleet.guards.length,
      vanguards: fleet.vanguardStates ? 0 : fleet.vanguards.length,
      shuttles: fleet.shuttles.length,
      totalWarships: 1 + fleet.guards.length + fleet.vanguards.length,
    },
    flagshipDims: {
      length: assets.flagship.length,
      width: assets.flagship.width,
      height: assets.flagship.height,
    },
    guardLength: assets.guard.length,
    vanguardLength: assets.vanguard.length,
    shuttleLength: 26,
    useFloatHDR: renderer.useFloatHDR,
    getState: () => ({ t: currentT, mode: lastMode, exporting, w: renderer.width, h: renderer.height }),
    seek: (t) => {
      currentT = ((t % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
      const r = renderer.render(currentT);
      lastMode = r.mode;
      renderer.gl.finish();
      return r;
    },
  };

  // Fixed contract required by prompt §2.12: window.videoExport
  window.videoExport = {
    runs: EXPORT_RUNS.map((r) => r.id),
    async begin(runId, opts = {}) {
      exporting = true;
      activeRun = getRunSpec(runId);
      exportFps = Math.max(1, Number(opts.fps) || 60);
      const duration = activeRun.end - activeRun.start;
      const frames = Math.max(1, Math.round(duration * exportFps));
      currentT = activeRun.start;
      handleResize();
      const res = renderer.render(currentT);
      lastMode = res.mode;
      renderer.gl.finish();
      return { frames };
    },
    async frame(i) {
      if (!exporting) return;
      const t = activeRun.start + i / exportFps;
      currentT = Math.min(activeRun.end - 1e-4, Math.max(activeRun.start, t));
      const res = renderer.render(currentT);
      lastMode = res.mode;
      renderer.gl.finish();
    },
    end() {
      exporting = false;
      lastWall = performance.now();
    },
  };

  // Start seamless autoplay loop immediately!
  const params = new URLSearchParams(window.location.search);
  const startOffset = Number(params.get('t'));
  if (Number.isFinite(startOffset) && startOffset >= 0) {
    currentT = startOffset % LOOP_DURATION;
  }

  // Render first frame synchronously so landing view is crisp instantly
  const initRes = renderer.render(currentT);
  lastMode = initRes.mode;

  const tick = (now) => {
    requestAnimationFrame(tick);
    if (exporting) return;
    const dt = Math.min(0.1, Math.max(0, (now - lastWall) * 0.001));
    lastWall = now;
    currentT = (currentT + dt) % LOOP_DURATION;
    const res = renderer.render(currentT);
    lastMode = res.mode;
  };
  requestAnimationFrame(tick);
}

init();
