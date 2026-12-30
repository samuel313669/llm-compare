/**
 * Main Orchestrator for NVIDIA B200 Web Art Experience.
 * Manages interruptible spring physics, scroll-driven narrative sync,
 * keyboard/pointer interactions, adaptive 4K WebGL 2 + SVG rendering,
 * and deterministic window.videoExport frame capture.
 */

import {
  EXPORT_DURATION_SEC,
  CHAPTER_RANGES,
  scrollProgressForExportTime,
  evaluateSceneState,
  getActiveChapter,
  smoothstep,
  clamp01,
} from './chapters.js';
import { initWebGL2 } from './gl/context.js';
import { B200Scene } from './gl/scene.js';
import { SvgArtOverlay } from './svg/overlay.js';

const canvas = document.getElementById('gl-canvas');
const svgEl = document.getElementById('art-svg');
const progressFill = document.getElementById('scroll-progress-fill');
const chapterCopies = Array.from(document.querySelectorAll('.chapter-copy'));
const railButtons = Array.from(document.querySelectorAll('.rail-btn'));

const btnExplode = document.getElementById('btn-explode');
const btnCutaway = document.getElementById('btn-cutaway');
const cutRangeWrap = document.getElementById('cut-range-wrap');
const rangeCut = document.getElementById('range-cut');
const rangeScale = document.getElementById('range-scale');
const btnLens = document.getElementById('btn-lens');
const btnReset = document.getElementById('btn-reset');

const gl = initWebGL2(canvas);
const scene = new B200Scene(gl);
const svgOverlay = new SvgArtOverlay(svgEl);

// Persistent interactive target & smoothed spring state
const target = {
  explode: 0,
  cutaway: false,
  cutPlaneX: 0,
  scaleBias: 0,
  lensActive: false,
  orbitYaw: 0,
  orbitPitch: 0,
  orbitVelYaw: 0,
  orbitVelPitch: 0,
  pointerX: 0.52,
  pointerY: 0.48,
  pointerActive: false,
};

const current = {
  explode: 0,
  cutPlaneX: 0,
  scaleBias: 0,
  orbitYaw: 0,
  orbitPitch: 0,
  pointerX: 0.52,
  pointerY: 0.48,
};

// Interruptible chapter jump tween
const scrollTween = {
  active: false,
  startY: 0,
  targetY: 0,
  progress: 0,
  duration: 0.9,
};

let rafId = 0;
let lastTimestamp = 0;
let interactiveAnimTime = 0;
let lastActiveChapter = -1;

// Export mode state
let exportMode = false;
let exportFps = 60;
let exportFrames = Math.round(EXPORT_DURATION_SEC * 60);
let savedUserSnapshot = null;

function getMaxScroll() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function getNormalizedScroll() {
  return clamp01(window.scrollY / getMaxScroll());
}

function syncCanvasResolution() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  const w = Math.min(3840, Math.max(2, Math.round(window.innerWidth * dpr)));
  const h = Math.min(2160, Math.max(2, Math.round(window.innerHeight * dpr)));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h };
}

function updateEditorialDOM(u, activeChapter) {
  progressFill.style.setProperty('--scroll-progress', u.toFixed(5));

  for (let i = 0; i < chapterCopies.length; i++) {
    const ch = CHAPTER_RANGES[i];
    const el = chapterCopies[i];
    let op = 0;
    if (i === 0) {
      op = 1.0 - smoothstep(ch.endU - 0.030, ch.endU - 0.010, u);
    } else if (i === CHAPTER_RANGES.length - 1) {
      const enter = smoothstep(ch.startU - 0.006, ch.startU + 0.018, u);
      const exit = 1.0 - smoothstep(0.970, 0.994, u);
      op = enter * exit;
    } else {
      const enter = smoothstep(ch.startU - 0.006, ch.startU + 0.018, u);
      const exit = 1.0 - smoothstep(ch.endU - 0.030, ch.endU - 0.010, u);
      op = enter * exit;
    }
    const shiftRem = (1 - op) * 1.15;
    el.style.setProperty('--ch-opacity', op.toFixed(3));
    el.style.setProperty('--ch-shift', `${shiftRem.toFixed(3)}rem`);
  }

  if (activeChapter !== lastActiveChapter) {
    lastActiveChapter = activeChapter;
    for (let i = 0; i < railButtons.length; i++) {
      if (i === activeChapter) {
        railButtons[i].setAttribute('aria-current', 'step');
      } else {
        railButtons[i].removeAttribute('aria-current');
      }
    }
  }
}

function renderAt(u, animTime, userSnapshot) {
  const { w, h } = syncCanvasResolution();
  svgOverlay.resize(window.innerWidth, window.innerHeight);
  const state = evaluateSceneState(u, animTime, userSnapshot);
  updateEditorialDOM(u, state.activeChapter);
  const anchors = scene.render(state, w, h);
  svgOverlay.update(state, anchors);
}

// --- Interactive UI Controls ---
function syncControlUI() {
  btnExplode.setAttribute('aria-pressed', String(target.explode > 0.5));
  btnCutaway.setAttribute('aria-pressed', String(target.cutaway));
  btnLens.setAttribute('aria-pressed', String(target.lensActive));
  cutRangeWrap.hidden = !target.cutaway;
  rangeCut.value = String(Math.round(target.cutPlaneX * 100));
  rangeScale.value = String(Math.round(target.scaleBias * 100));
}

function toggleExplode() {
  target.explode = target.explode > 0.5 ? 0 : 1;
  syncControlUI();
}

function toggleCutaway() {
  target.cutaway = !target.cutaway;
  syncControlUI();
}

function toggleLens() {
  target.lensActive = !target.lensActive;
  syncControlUI();
}

function resetInteractions() {
  target.explode = 0;
  target.cutaway = false;
  target.cutPlaneX = 0;
  target.scaleBias = 0;
  target.lensActive = false;
  target.orbitYaw = 0;
  target.orbitPitch = 0;
  target.orbitVelYaw = 0;
  target.orbitVelPitch = 0;
  syncControlUI();
}

function jumpToChapter(index) {
  const ch = CHAPTER_RANGES[index];
  if (!ch) return;
  const maxScroll = getMaxScroll();
  scrollTween.startY = window.scrollY;
  scrollTween.targetY = ch.jumpU * maxScroll;
  scrollTween.progress = 0;
  const distNorm = Math.abs(scrollTween.targetY - scrollTween.startY) / maxScroll;
  scrollTween.duration = Math.max(0.35, Math.min(0.85, 0.35 + distNorm * 0.65));
  scrollTween.active = true;
}

btnExplode.addEventListener('click', toggleExplode);
btnCutaway.addEventListener('click', toggleCutaway);
btnLens.addEventListener('click', toggleLens);
btnReset.addEventListener('click', resetInteractions);

rangeCut.addEventListener('input', () => {
  target.cutPlaneX = Number(rangeCut.value) / 100;
});

rangeScale.addEventListener('input', () => {
  target.scaleBias = Number(rangeScale.value) / 100;
});

for (const btn of railButtons) {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.jump);
    jumpToChapter(idx);
  });
}

// Interrupt automated chapter jump immediately if user scrolls manually
window.addEventListener('wheel', () => {
  scrollTween.active = false;
}, { passive: true });
window.addEventListener('touchstart', () => {
  scrollTween.active = false;
}, { passive: true });

// Pointer spotlight & spring-damped inertial drag orbit
let isDragging = false;
let lastPtrX = 0;
let lastPtrY = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (exportMode) return;
  isDragging = true;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;
  target.orbitVelYaw = 0;
  target.orbitVelPitch = 0;
  canvas.setPointerCapture(e.pointerId);
});

window.addEventListener('pointermove', (e) => {
  if (exportMode) return;
  const rect = canvas.getBoundingClientRect();
  target.pointerX = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
  target.pointerY = clamp01((e.clientY - rect.top) / Math.max(1, rect.height));
  target.pointerActive = true;

  if (isDragging) {
    const dx = (e.clientX - lastPtrX) / Math.max(400, window.innerWidth);
    const dy = (e.clientY - lastPtrY) / Math.max(400, window.innerHeight);
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;

    target.orbitYaw -= dx * 3.2;
    target.orbitPitch = Math.max(-0.65, Math.min(0.65, target.orbitPitch + dy * 2.2));
    target.orbitVelYaw = -dx * 12.0;
    target.orbitVelPitch = dy * 8.0;
  }
});

const stopDrag = () => { isDragging = false; };
window.addEventListener('pointerup', stopDrag);
window.addEventListener('pointercancel', stopDrag);
canvas.addEventListener('dblclick', () => {
  target.orbitYaw = 0;
  target.orbitPitch = 0;
  target.orbitVelYaw = 0;
  target.orbitVelPitch = 0;
});

// Keyboard accessibility & shortcuts
window.addEventListener('keydown', (e) => {
  if (exportMode) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' && e.key !== 'Escape') return;

  if (e.key >= '1' && e.key <= '8') {
    jumpToChapter(Number(e.key) - 1);
  } else if (e.key === 'e' || e.key === 'E') {
    toggleExplode();
  } else if (e.key === 'c' || e.key === 'C') {
    toggleCutaway();
  } else if (e.key === 'l' || e.key === 'L') {
    toggleLens();
  } else if (e.key === 'r' || e.key === 'R') {
    resetInteractions();
  } else if (e.key === 'j' || e.key === 'J') {
    jumpToChapter(Math.min(CHAPTER_RANGES.length - 1, getActiveChapter(getNormalizedScroll()) + 1));
  } else if (e.key === 'k' || e.key === 'K') {
    jumpToChapter(Math.max(0, getActiveChapter(getNormalizedScroll()) - 1));
  }
});

// --- Main Interactive Animation Loop ---
let breatheTimer = 0;
function tick(ts) {
  if (exportMode) return;
  const t0 = performance.now();
  const dt = lastTimestamp ? Math.min(0.05, Math.max(0.001, (ts - lastTimestamp) / 1000)) : 0.016;
  lastTimestamp = ts;
  interactiveAnimTime += dt;

  // Interruptible scroll tween
  if (scrollTween.active) {
    scrollTween.progress = Math.min(1, scrollTween.progress + dt / scrollTween.duration);
    const t = scrollTween.progress;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const nextY = scrollTween.startY + (scrollTween.targetY - scrollTween.startY) * ease;
    window.scrollTo({ top: nextY, behavior: 'instant' });
    if (scrollTween.progress >= 1) {
      scrollTween.active = false;
    }
  }

  // Inertial drag momentum & spring smoothing
  if (!isDragging) {
    target.orbitYaw += target.orbitVelYaw * dt;
    target.orbitPitch = Math.max(-0.65, Math.min(0.65, target.orbitPitch + target.orbitVelPitch * dt));
    const damp = Math.exp(-6.0 * dt);
    target.orbitVelYaw *= damp;
    target.orbitVelPitch *= damp;
  }

  const k = 1 - Math.exp(-10.0 * dt);
  current.explode += (target.explode - current.explode) * k;
  current.cutPlaneX += (target.cutPlaneX - current.cutPlaneX) * k;
  current.scaleBias += (target.scaleBias - current.scaleBias) * k;
  current.orbitYaw += (target.orbitYaw - current.orbitYaw) * k;
  current.orbitPitch += (target.orbitPitch - current.orbitPitch) * k;
  current.pointerX += (target.pointerX - current.pointerX) * k;
  current.pointerY += (target.pointerY - current.pointerY) * k;

  const u = getNormalizedScroll();
  renderAt(u, interactiveAnimTime, {
    explode: current.explode,
    cutaway: target.cutaway,
    cutPlaneX: current.cutPlaneX,
    scaleBias: current.scaleBias,
    lensActive: target.lensActive,
    orbitYaw: current.orbitYaw,
    orbitPitch: current.orbitPitch,
    pointer: { x: current.pointerX, y: current.pointerY, active: target.pointerActive },
  });

  const renderMs = performance.now() - t0;
  if (renderMs > 32) {
    // Allow main-thread IPC/compositor breathing room on software rasterizers
    breatheTimer = setTimeout(() => {
      if (!exportMode) rafId = requestAnimationFrame(tick);
    }, 40);
  } else {
    rafId = requestAnimationFrame(tick);
  }
}

// --- Deterministic Video Export API (Section 5) ---
const EXPORT_CLEAN_USER = {
  explode: 0,
  cutaway: false,
  cutPlaneX: 0,
  scaleBias: 0,
  lensActive: false,
  orbitYaw: 0,
  orbitPitch: 0,
  pointer: { x: 0.54, y: 0.46, active: false },
};

window.videoExport = {
  runs: ['page'],

  async begin(runId, opts = {}) {
    if (runId !== 'page') {
      throw new Error(`Unsupported export run: ${runId}`);
    }
    const fps = Number(opts.fps) || 60;
    exportFps = fps;
    exportFrames = Math.max(1, Math.round(EXPORT_DURATION_SEC * fps));

    // Save user state & enter deterministic frozen-clock mode
    savedUserSnapshot = { ...target };
    exportMode = true;
    scrollTween.active = false;
    isDragging = false;
    clearTimeout(breatheTimer);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    document.documentElement.dataset.exportMode = 'true';
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Render frame 0 deterministically
    await this.frame(0);
    return { frames: exportFrames };
  },

  async frame(i) {
    if (!exportMode) {
      throw new Error('videoExport.frame() called outside begin/end session');
    }
    const clampedIdx = Math.max(0, Math.min(exportFrames - 1, Number(i) || 0));
    const t = clampedIdx / exportFps;
    const u = scrollProgressForExportTime(t);
    const maxScroll = getMaxScroll();
    window.scrollTo({ top: u * maxScroll, behavior: 'instant' });

    renderAt(u, t, EXPORT_CLEAN_USER);
    gl.finish();

    // Yield until browser compositor commits the painted DOM + SVG + WebGL frame
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  },

  end() {
    exportMode = false;
    delete document.documentElement.dataset.exportMode;
    if (savedUserSnapshot) {
      Object.assign(target, savedUserSnapshot);
      savedUserSnapshot = null;
      syncControlUI();
    }
    lastTimestamp = 0;
    rafId = requestAnimationFrame(tick);
  },
};

syncControlUI();
renderAt(getNormalizedScroll(), 0, EXPORT_CLEAN_USER);
rafId = requestAnimationFrame(tick);
