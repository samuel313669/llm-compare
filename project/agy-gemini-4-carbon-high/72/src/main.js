// Application Bootstrap & Deterministic `window.videoExport` Wiring for《网络安全攻防战》

import { validateAllMaps } from './sim/routing.js';
import { SoundEngine } from './audio/soundEngine.js';
import { GameState } from './sim/gameState.js';
import { GlRenderer } from './render/glRenderer.js';
import { DemoDirector } from './demo/demoDirector.js';
import { HudController } from './ui/hudController.js';

function bootstrap() {
  // Assert mathematical routing guarantees on all 3 maps at startup
  validateAllMaps();

  const glCanvas = document.getElementById('gl-canvas');
  const overlayCanvas = document.getElementById('overlay-canvas');

  const sound = new SoundEngine();
  const game = new GameState(sound);
  const renderer = new GlRenderer(glCanvas, overlayCanvas);
  renderer.resetCamera();
  renderer.snapCameraImmediate();

  let hud = null;
  const demoDirector = new DemoDirector(game, renderer, {
    syncAll: () => hud?.syncAll(false),
    closeModals: () => hud?.closeModals(),
    setSubtitle: (txt) => hud?.setSubtitle(txt),
    setDemoHudState: (active, title) => hud?.setDemoHudState(active, title)
  });

  hud = new HudController(game, renderer, sound, demoDirector);

  // Deterministic Video Export Interface (Section 2.15)
  window.videoExport = {
    runs: ['demo-1', 'demo-2', 'demo-3'],
    async begin(runId, options = {}) {
      return await demoDirector.beginExport(runId, options);
    },
    async frame(i) {
      await demoDirector.renderExportFrame(i);
    },
    end() {
      demoDirector.endExport();
    }
  };

  window.addEventListener('resize', () => {
    renderer.resize();
    if (game.exportMode) {
      renderer.render(game, 0, true);
    }
  });

  let lastTs = performance.now();
  let hudAcc = 0;

  function tick(now) {
    requestAnimationFrame(tick);

    // In videoExport mode, real-time RAF loop NEVER advances the battle!
    if (game.exportMode) {
      lastTs = now;
      return;
    }

    const rawDt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (demoDirector.isActive) {
      demoDirector.updateInteractive(rawDt);
    } else if (!game.paused) {
      game.step(rawDt * (game.speed || 1));
    }

    hudAcc += rawDt;
    if (hudAcc >= 0.1) {
      hudAcc = 0;
      hud.syncAll(false);
    }

    renderer.render(game, rawDt, false);
  }

  // Render initial frame synchronously so page load is immediately crisp
  renderer.render(game, 0.016, true);
  requestAnimationFrame(tick);
}

bootstrap();
