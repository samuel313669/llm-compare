// main.js — Entry point, WebGL 2 bootstrap & window.videoExport fixed contract
import { ForgeRenderer } from './renderer.js';
import { EditorUI } from './ui.js';
import { buildForgeDemoProject } from './demo.js';

let appUI = null;
let exportFps = 30;

function boot() {
  const glCanvas = document.getElementById('glCanvas');
  try {
    const renderer = new ForgeRenderer(glCanvas);
    appUI = new EditorUI(renderer);
    window.__forgeApp = appUI;
  } catch (err) {
    const frame = document.getElementById('canvasFrame');
    if (frame) {
      frame.innerHTML = `<div style="padding:20px;color:#fca5a5;text-align:center;font-family:sans-serif">
        <div style="font-size:15px;font-weight:700;margin-bottom:6px">WebGL 2 初始化失败</div>
        <div style="font-size:12px;opacity:.85">${err?.message || err}</div>
      </div>`;
    }
    console.error('ForgeAE init error:', err);
  }
}

// Fixed deterministic frame-by-frame export contract (Section 4.2)
window.videoExport = {
  runs: ['demo'],
  async begin(runId = 'demo', opts = {}) {
    if (runId !== 'demo') throw new Error(`未知导出段: ${runId}`);
    if (!appUI) boot();
    exportFps = Math.max(1, Number(opts.fps) || 30);
    appUI.exportMode = true;
    appUI.stopPlay();
    appUI.audio.stopAll();
    // Reload clean demo project if user changed comp/project
    appUI.loadProject(buildForgeDemoProject(), '');
    appUI.currentTime = 0;
    appUI.cameraOverride = null;
    appUI.renderFrame();
    appUI.updateTimeUI();
    appUI._syncInspectorValuesLive();
    const totalFrames = Math.round((appUI.comp?.duration || 15) * exportFps);
    return { frames: totalFrames };
  },
  async frame(i) {
    if (!appUI) return;
    const t = Math.min(appUI.comp.duration, Math.max(0, i / exportFps));
    appUI.currentTime = t;
    appUI.renderFrame();
    appUI.updateTimeUI();
    appUI._syncInspectorValuesLive();
    if (appUI.dockTab === 'curve') appUI.drawCurveEditor();
    if (appUI.dockTab === 'nodes') appUI.renderNodeGraph();
    // Flush GPU pipeline before screenshot capture
    appUI.renderer.gl.finish();
  },
  end() {
    if (!appUI) return;
    appUI.exportMode = false;
    appUI.refreshAll();
    appUI.renderFrame();
  },
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
