// Main application bootstrap: builds all voxel fleet models, initializes WebGL 2 renderer,
// runs seamless 78s auto-loop playback, and exposes deterministic window.videoExport API.

import { buildFlagship } from './models/flagship.js';
import {
  buildGuardFrigate,
  buildVanguardFrigate,
  buildMissile,
  buildSmallCraft,
} from './models/frigates.js';
import { buildInteriors } from './models/interiors.js';
import { buildAsteroids } from './models/asteroids.js';
import { FleetRenderer } from './renderer.js';
import {
  TOTAL_DURATION,
  EXPORT_RUNS,
  evaluateScene,
} from './timeline.js';

function init() {
  const canvas = document.getElementById('fleet-canvas');
  if (!canvas) return;

  // Build all voxel models on universal VOXEL_SIZE = 1.0 grid
  const models = {
    flagship: buildFlagship(),
    guard: buildGuardFrigate(),
    vanguard: buildVanguardFrigate(),
    missile: buildMissile(),
    craft: buildSmallCraft(),
    interiors: buildInteriors(),
    asteroids: buildAsteroids(),
  };

  const renderer = new FleetRenderer(canvas, models);
  const gl = renderer.gl;

  // Autoplay & deterministic export state
  let isExporting = false;
  let activeRun = null;
  let exportFps = 60;
  let animId = 0;
  let lastWallMs = performance.now();
  let playTime = 0.0;

  let timerId = 0;
  let pendingSync = null;

  function drawAtTime(t) {
    const state = evaluateScene(t, models);
    renderer.render(state);
  }

  function clearPendingSync() {
    if (pendingSync) {
      gl.deleteSync(pendingSync);
      pendingSync = null;
    }
  }

  function tick(nowMs) {
    if (isExporting) return;

    // Never queue a second WebGL frame into the GPU process until the previous fence completes!
    if (pendingSync) {
      const status = gl.clientWaitSync(pendingSync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) {
        timerId = setTimeout(() => {
          if (!isExporting) animId = requestAnimationFrame(tick);
        }, 25);
        return;
      }
      clearPendingSync();
    }

    const dt = Math.min(0.25, Math.max(0, (nowMs - lastWallMs) * 0.001));
    lastWallMs = nowMs;
    playTime = (playTime + dt) % TOTAL_DURATION;
    drawAtTime(playTime);
    pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();

    animId = requestAnimationFrame(tick);
  }

  function startAutoplay() {
    if (animId) cancelAnimationFrame(animId);
    if (timerId) clearTimeout(timerId);
    lastWallMs = performance.now();
    animId = requestAnimationFrame(tick);
  }

  // Handle window resize cleanly up to 3840x2160
  window.addEventListener('resize', () => {
    if (!isExporting) drawAtTime(playTime);
  });

  // Expose fixed deterministic video export API (Plan 2.12)
  const runMap = new Map(EXPORT_RUNS.map((r) => [r.id, r]));

  const _syncPx = new Uint8Array(4);
  function syncGpuFrame() {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _syncPx);
  }

  window.videoExport = {
    runs: EXPORT_RUNS.map((r) => r.id),

    async begin(runId, opts = {}) {
      const run = runMap.get(runId);
      if (!run) {
        throw new Error(`Unknown videoExport runId: ${runId}`);
      }
      const fps = Number(opts && opts.fps) || 60;
      if (!(fps > 0)) {
        throw new Error(`Invalid fps: ${fps}`);
      }

      isExporting = true;
      if (animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
      if (timerId) {
        clearTimeout(timerId);
        timerId = 0;
      }
      clearPendingSync();

      activeRun = run;
      exportFps = fps;
      playTime = run.start;

      // Rebuild & render exact initial global state of this chunk
      drawAtTime(run.start);
      syncGpuFrame();

      const frames = Math.round((run.end - run.start) * exportFps);
      return { frames };
    },

    async frame(i) {
      if (!isExporting || !activeRun) {
        throw new Error('videoExport.frame() called before begin()');
      }
      const t = activeRun.start + i / exportFps;
      playTime = t % TOTAL_DURATION;
      drawAtTime(t);
      syncGpuFrame();
    },

    end() {
      isExporting = false;
      activeRun = null;
      lastWallMs = performance.now();
      startAutoplay();
    },
  };

  // Render frame 0 synchronously so initial canvas is immediately populated
  drawAtTime(0.0);
  syncGpuFrame();
  startAutoplay();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
