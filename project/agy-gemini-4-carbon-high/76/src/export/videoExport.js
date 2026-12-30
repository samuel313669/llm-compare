/**
 * Deterministic Frame-by-Frame Video Export Interface (§5):
 *   window.videoExport.runs                          // ['page']
 *   await window.videoExport.begin('page', { fps })  // resets to opening state, returns { frames }
 *   await window.videoExport.frame(i)                // renders exact moment i / fps deterministically
 *   window.videoExport.end()                         // restores normal interactive mode
 */

import { EXPORT_DURATION_SEC, evaluateExportScrollCurve } from '../core/timeline.js';
import { clamp } from '../core/math.js';

export function installVideoExport({ state, renderAtExactState, syncViewportSize }) {
  let activeRun = null;
  let currentFps = 60;
  let totalFrames = EXPORT_DURATION_SEC * 60;

  const api = {
    runs: ['page'],

    async begin(runId = 'page', options = {}) {
      if (runId !== 'page') {
        throw new Error(`Unsupported videoExport runId: "${runId}". Expected "page".`);
      }
      const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;
      activeRun = runId;
      currentFps = fps;
      totalFrames = Math.max(1, Math.round(EXPORT_DURATION_SEC * fps));

      // Lock application into deterministic export mode (disable CSS wall-clock transitions)
      document.body.classList.add('is-exporting');
      state.exportMode = true;
      state.navGlideActive = false;
      state.exportTime = 0;
      state.exportScroll = 0;

      // Reset interactive springs to canonical opening choreography
      state.dragOrbitYaw.snap(0);
      state.dragOrbitPitch.snap(0);
      state.pointerNdcX.snap(0.15);
      state.pointerNdcY.snap(0.12);
      state.loomPluckSpring.snap(0);
      state.motifIndex = 1; // Canonical calligraphic '光' crystallization

      // Sync to caller's viewport dimensions (supports up to 3840x2160 4K)
      syncViewportSize();
      window.scrollTo(0, 0);

      // Render opening state (t = 0, p = 0)
      renderAtExactState(0, 0);

      return { frames: totalFrames };
    },

    async frame(i) {
      if (!state.exportMode || !activeRun) {
        await api.begin('page', { fps: currentFps });
      }
      const frameIndex = Math.max(0, Number(i) || 0);
      const simTime = frameIndex / currentFps;

      // Map simTime / EXPORT_DURATION_SEC monotonically across [0, 1] so the page
      // scrolls continuously from start to end without ever pausing (§5)
      const denom = totalFrames > 1 ? Math.min(EXPORT_DURATION_SEC, (totalFrames - 1) / currentFps) : EXPORT_DURATION_SEC;
      const u = clamp(denom > 0 ? simTime / denom : 0, 0, 1);
      const scrollProgress = evaluateExportScrollCurve(u);

      state.exportTime = simTime;
      state.exportScroll = scrollProgress;

      // Keep viewport & DOM scroll genuinely synchronized at every exported frame
      syncViewportSize();
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, scrollProgress * maxScroll);

      renderAtExactState(scrollProgress, simTime);
    },

    end() {
      activeRun = null;
      document.body.classList.remove('is-exporting');
      const resumeProgress = state.exportScroll;
      state.exportMode = false;
      state.rawScroll = resumeProgress;
      state.smoothScroll.snap(resumeProgress);
    }
  };

  window.videoExport = api;
  return api;
}
