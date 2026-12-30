/**
 * Main Application Entry — 《双生硅城 · SILICON DIPTYCH》 (NVIDIA B200 Web Art)
 * Initializes WebGL2 3D multi-scale engine, 2D photolithography vector overlay,
 * Swiss poster chapter navigation, spring-damped interactions, optional WebAudio
 * resonance, and deterministic window.videoExport.
 */

import { ExperienceState } from './core/state.js';
import { evaluateTimeline } from './core/timeline.js';
import { clamp } from './core/math.js';
import { WebGLArtRenderer } from './gl/renderer.js';
import { LithographyOverlay } from './overlay/lithography.js';
import { SiliconSoundscape } from './audio/soundscape.js';
import { ChapterNavigationUI } from './ui/navigation.js';
import { ExperientialInteractions } from './ui/interactions.js';
import { installVideoExport } from './export/videoExport.js';

function getNormalizedScroll() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return clamp(window.scrollY / maxScroll, 0, 1);
}

function bootstrap() {
  const glCanvas = document.getElementById('gl-canvas');
  const lithoCanvas = document.getElementById('litho-canvas');
  const stageEl = document.getElementById('visual-stage');

  const state = new ExperienceState();
  const soundscape = new SiliconSoundscape();
  const renderer = new WebGLArtRenderer(glCanvas);
  const lithography = new LithographyOverlay(lithoCanvas);
  const navUI = new ChapterNavigationUI(state, soundscape);
  const interactions = new ExperientialInteractions(stageEl, state, soundscape);

  function syncViewportSize() {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const dpr = window.devicePixelRatio || 1;
    renderer.resize(vw, vh, dpr);
    lithography.resize(vw, vh, dpr);
  }

  window.addEventListener('resize', syncViewportSize, { passive: true });
  syncViewportSize();

  /**
   * Renders one complete, deterministic frame at (scrollProgress, simTimeSec).
   * Used both by the interactive 60/120Hz rAF loop and by window.videoExport.frame(i).
   */
  function renderAtExactState(scrollProgress, simTimeSec) {
    const sceneFrame = evaluateTimeline(scrollProgress, simTimeSec, state);
    renderer.render(sceneFrame, state);
    lithography.render(sceneFrame, state, renderer.viewProjMat);
    navUI.update(sceneFrame);
    interactions.updateVisibilityForEnding(scrollProgress);
    soundscape.update(sceneFrame, state);
    if (state.exportMode) {
      renderer.flushSync();
    }
  }

  // Install deterministic frame-by-frame video export (§5)
  installVideoExport({
    state,
    renderAtExactState,
    syncViewportSize
  });

  // Initial synchronous render on load so Screen 1 is immediately sharp with zero FOUC
  const initialScroll = getNormalizedScroll();
  state.rawScroll = initialScroll;
  state.smoothScroll.snap(initialScroll);
  renderAtExactState(initialScroll, 0);

  // Continuous interactive animation loop (pauses updates automatically during exportMode)
  let lastNow = performance.now();
  let interactiveElapsed = 0;

  function tick(now) {
    const dt = clamp((now - lastNow) * 0.001, 0.001, 0.05);
    lastNow = now;

    if (!state.exportMode) {
      interactiveElapsed += dt;
      const rawScroll = getNormalizedScroll();
      state.step(dt, rawScroll);
      renderAtExactState(state.smoothScroll.value, interactiveElapsed);
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
