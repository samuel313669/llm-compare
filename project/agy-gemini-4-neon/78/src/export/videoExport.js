import { TOUR_DURATION } from '../camera/tour.js';

/**
 * Deterministic frame-by-frame video export interface (`window.videoExport`)
 * conforming strictly to docs/plan.md §14.3:
 *
 *   window.videoExport.runs                         // ['tour']
 *   await window.videoExport.begin('tour', { fps }) // returns { frames }
 *   await window.videoExport.frame(i)               // renders exact t = i / fps
 *   window.videoExport.end()                        // restores interactive state
 */
export function registerVideoExport({
  camera,
  cameraController,
  tourDirector,
  animator,
  renderNow,
  onExportModeChange,
}) {
  let exporting = false;
  let currentFps = 60;
  let totalFrames = Math.round(TOUR_DURATION * 60);
  let savedPos = camera.position.clone();
  let savedTarget = cameraController.controls.target.clone();
  let savedFov = camera.fov;

  const api = {
    runs: ['tour'],

    async begin(runName = 'tour', options = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unknown videoExport run "${runName}". Available runs: tour`);
      }
      const fps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
      currentFps = fps;
      totalFrames = Math.round(TOUR_DURATION * fps);

      if (!exporting) {
        savedPos = camera.position.clone();
        savedTarget = cameraController.controls.target.clone();
        savedFov = camera.fov;
      }

      exporting = true;
      document.body.classList.add('export-mode');
      cameraController.setEnabled(false);
      onExportModeChange(true);

      // Position cleanly at frame 0 start
      animator.update(0);
      tourDirector.apply(0, camera);
      renderNow();

      return { frames: totalFrames };
    },

    async frame(i) {
      if (!exporting) {
        throw new Error('videoExport.frame(i) called before begin()');
      }
      const t = i / currentFps;
      animator.update(t);
      tourDirector.apply(t, camera);
      renderNow();
      // Yield a microtask to ensure GPU command buffer flush before capture
      await Promise.resolve();
    },

    end() {
      if (!exporting) return;
      exporting = false;
      document.body.classList.remove('export-mode');

      camera.fov = savedFov;
      camera.position.copy(savedPos);
      camera.updateProjectionMatrix();
      cameraController.controls.target.copy(savedTarget);
      cameraController.controls.update();
      cameraController.setEnabled(true);
      onExportModeChange(false);
      renderNow();
    },
  };

  window.videoExport = api;
  return api;
}
