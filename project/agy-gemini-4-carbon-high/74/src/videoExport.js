// Deterministic Video Export Interface (Section 2.12 specification)
// window.videoExport = { runs, async begin(runId, { fps }), async frame(i), end() }

import { CYCLE_DURATION } from './timeline.js';

export const EXPORT_RUN_DEFS = [
  { id: 'act1_fleet_reveal',   tStart: 0.0,  tEnd: 15.0 },
  { id: 'act2_hangar_bridge',  tStart: 15.0, tEnd: 30.0 },
  { id: 'act3_core_corridor',  tStart: 30.0, tEnd: 45.0 },
  { id: 'act4_fleet_assault',  tStart: 45.0, tEnd: 60.0 },
  { id: 'act5_shields_cruise', tStart: 60.0, tEnd: 75.0 },
];

export function installVideoExportController({
  renderAtGlobalTime,
  syncViewport,
  setExportActive,
  finishGpu,
}) {
  const runMap = new Map(EXPORT_RUN_DEFS.map((r) => [r.id, r]));
  runMap.set('tour', { id: 'tour', tStart: 0.0, tEnd: CYCLE_DURATION });

  let activeRun = EXPORT_RUN_DEFS[0];
  let activeFps = 60;
  let activeStartFrame = 0;
  let activeFrames = 900;
  let lastRenderedTime = 0.0;

  const api = {
    runs: EXPORT_RUN_DEFS.map((r) => r.id),

    async begin(runId, opts = {}) {
      const def = runMap.get(runId);
      if (!def) {
        throw new Error(
          `Unknown videoExport runId "${runId}". Expected one of: ${EXPORT_RUN_DEFS.map((r) => r.id).join(', ')}`
        );
      }
      const fps = Number(opts.fps) > 0 ? Number(opts.fps) : 60;
      activeRun = def;
      activeFps = fps;
      activeStartFrame = Math.round(def.tStart * fps);
      const endFrame = Math.round(def.tEnd * fps);
      activeFrames = Math.max(1, endFrame - activeStartFrame);

      setExportActive(true);
      syncViewport();
      lastRenderedTime = activeStartFrame / activeFps;
      renderAtGlobalTime(lastRenderedTime);
      finishGpu();

      return { frames: activeFrames };
    },

    async frame(i) {
      const frameIndex = Number(i) || 0;
      syncViewport();
      lastRenderedTime = (activeStartFrame + frameIndex) / activeFps;
      renderAtGlobalTime(lastRenderedTime);
      finishGpu();
    },

    end() {
      setExportActive(false, lastRenderedTime);
    },
  };

  window.videoExport = api;
  return api;
}
