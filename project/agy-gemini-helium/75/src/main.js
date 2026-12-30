import { SceneBuilder } from './geometry.js';
import { buildAllTextures } from './textures.js';
import { buildDioramaBase } from './world/diorama.js';
import { buildStudio } from './world/studio.js';
import { buildShrine } from './world/shrine.js';
import { buildGarden } from './world/garden.js';
import { buildDessertPond } from './world/pond.js';
import { DioramaRenderer } from './renderer.js';
import { CameraController, VIEWPOINTS } from './camera.js';
import { TOUR_DURATION, sampleTourCamera } from './tour.js';

function init() {
  const canvas = document.getElementById('gl-canvas');
  const errorBox = document.getElementById('webgl-error');

  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    errorBox.hidden = false;
    return;
  }

  // Build scene geometry, textures, foliage instances, water & dynamic actors
  const textures = buildAllTextures(gl);
  const sb = new SceneBuilder();
  const waterMeshes = [];
  const lanternPositions = [];
  const dynamicActors = { shide: [] };
  const foliage = { maple: [], ginkgo: [], needles: [] };

  buildDioramaBase(sb, foliage);
  buildStudio(sb, waterMeshes, dynamicActors, lanternPositions, foliage);
  buildShrine(sb, waterMeshes, dynamicActors, lanternPositions, foliage);
  buildGarden(sb, waterMeshes, dynamicActors, foliage);
  buildDessertPond(sb, waterMeshes, dynamicActors, foliage);

  const batches = sb.finalize();
  const renderer = new DioramaRenderer(
    gl,
    textures,
    batches,
    waterMeshes,
    dynamicActors,
    lanternPositions,
    foliage
  );

  // Build compact viewpoint selector UI
  const viewToggle = document.getElementById('view-toggle');
  const viewPanel = document.getElementById('view-panel');
  const viewList = document.getElementById('view-list');
  const currentViewLabel = document.getElementById('current-view-label');
  const gustBtn = document.getElementById('gust-btn');
  const resetBtn = document.getElementById('reset-btn');
  const moodButtons = Array.from(document.querySelectorAll('.hud-mood'));

  const itemBtns = VIEWPOINTS.map((vp, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'view-item' + (idx === 0 ? ' is-active' : '');
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    btn.innerHTML = `<span class="view-item__idx">${String(idx + 1).padStart(2, '0')}</span><span>${vp.name}</span>`;
    btn.addEventListener('click', () => {
      cam.selectView(idx);
      setPanelOpen(false);
    });
    viewList.appendChild(btn);
    return btn;
  });

  function setPanelOpen(open) {
    viewPanel.hidden = !open;
    viewToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  viewToggle.addEventListener('click', () => setPanelOpen(viewPanel.hidden));

  // Close panel when clicking outside HUD or pressing Escape
  document.addEventListener('pointerdown', (e) => {
    if (!viewPanel.hidden && !e.target.closest('#hud')) {
      setPanelOpen(false);
    }
  });

  const cam = new CameraController(canvas, (idx, vp) => {
    currentViewLabel.textContent = vp.name;
    itemBtns.forEach((b, i) => {
      const active = i === idx;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  });

  function setMood(name, instant = false) {
    if (instant) renderer.snapMood(name);
    else renderer.setMood(name);
    document.body.classList.remove('mood-afternoon', 'mood-dusk', 'mood-night');
    document.body.classList.add(`mood-${name}`);
    moodButtons.forEach((b) => {
      const active = b.dataset.mood === name;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  setMood('afternoon', true);

  moodButtons.forEach((b) => {
    b.addEventListener('click', () => setMood(b.dataset.mood, false));
  });

  let simTime = 0;
  let lastTs = performance.now();
  let exportMode = false;
  let exportFps = 60;

  gustBtn.addEventListener('click', () => {
    renderer.triggerGust(simTime);
  });
  resetBtn.addEventListener('click', () => {
    cam.selectView(0);
    setPanelOpen(false);
  });

  const moodOrder = ['afternoon', 'dusk', 'night'];
  document.addEventListener('keydown', (e) => {
    if (exportMode) return;
    if (e.key === 'Escape') {
      setPanelOpen(false);
    } else if (e.key >= '1' && e.key <= '9') {
      cam.selectView(parseInt(e.key, 10) - 1);
    } else if (e.key === '0') {
      cam.selectView(9);
    } else if (e.key === '[') {
      cam.selectView(cam.activeIdx - 1);
    } else if (e.key === ']') {
      cam.selectView(cam.activeIdx + 1);
    } else if (e.key === 'r' || e.key === 'R') {
      cam.selectView(0);
    } else if (e.key === 'l' || e.key === 'L') {
      const next = moodOrder[(moodOrder.indexOf(renderer.moodName) + 1) % moodOrder.length];
      setMood(next, false);
    } else if (e.key === 'g' || e.key === 'G') {
      renderer.triggerGust(simTime);
    }
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return [w, h];
  }

  window.addEventListener('resize', resize);

  // Deterministic video export interface per docs/plan.md Section 13.8
  window.videoExport = {
    runs: ['tour'],
    async begin(runName = 'tour', { fps = 60 } = {}) {
      if (runName !== 'tour') throw new Error(`Unknown run: ${runName}`);
      exportMode = true;
      exportFps = fps;
      setPanelOpen(false);
      document.body.classList.add('export-mode');
      cam.override = sampleTourCamera(0);
      const frames = Math.round(TOUR_DURATION * fps);
      return { frames };
    },
    async frame(i) {
      const tSec = i / exportFps;
      cam.override = sampleTourCamera(tSec);
      const [w, h] = resize();
      renderer.render(tSec, 1.0, cam.override, w, h);
    },
    end() {
      exportMode = false;
      cam.override = null;
      document.body.classList.remove('export-mode');
      lastTs = performance.now();
    },
  };

  // Expose debug handle for automated checks without cluttering UI
  window.__diorama = {
    viewpoints: VIEWPOINTS.map((v) => v.name),
    selectView: (i, instant = true) => cam.selectView(i, instant),
    setMood: (m, instant = true) => setMood(m, instant),
    triggerGust: () => renderer.triggerGust(simTime),
    getStats: () => ({
      batches: batches.length,
      maple: foliage.maple.length,
      ginkgo: foliage.ginkgo.length,
      needles: foliage.needles.length,
      mood: renderer.moodName,
      view: VIEWPOINTS[cam.activeIdx].name,
    }),
  };

  function loop(now) {
    requestAnimationFrame(loop);
    if (exportMode) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    simTime += dt;
    cam.update(dt);
    const [w, h] = resize();
    renderer.render(simTime, dt, cam.getEyeTargetFov(), w, h);
  }

  // Render first frame synchronously so initial load is immediately crisp
  const [w0, h0] = resize();
  renderer.render(0.5, 1.0, cam.getEyeTargetFov(), w0, h0);
  requestAnimationFrame(loop);
}

init();
