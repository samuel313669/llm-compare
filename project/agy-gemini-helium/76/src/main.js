// Bootstraps SiliconArtScene, synchronized inline SVG overlay, keyboard/pointer interactions,
// scrollspy navigation, and deterministic window.videoExport frame capture API.

import { clamp, lerp } from './math.js';
import { SiliconArtScene } from './scene.js';
import { createOverlaySvg } from './overlaySvg.js';

const canvas = document.getElementById('gl-canvas');
const svgLayerEl = document.getElementById('svg-layer');
const progressFill = document.getElementById('progress-fill');
const navLinks = Array.from(document.querySelectorAll('.chapter-nav a'));
const sections = Array.from(document.querySelectorAll('#scroll-track .chapter'));
const copies = Array.from(document.querySelectorAll('.chapter-copy'));
const controlDock = document.querySelector('.control-dock');
const hintEl = document.getElementById('interaction-hint');

const btnExplode = document.getElementById('btn-explode');
const btnCut = document.getElementById('btn-cut');
const btnFeed = document.getElementById('btn-feed');
const feedLabel = document.getElementById('feed-label');
const btnQuant = document.getElementById('btn-quant');
const quantLabel = document.getElementById('quant-label');
const btnLoupe = document.getElementById('btn-loupe');
const btnBurst = document.getElementById('btn-burst');
const btnPause = document.getElementById('btn-pause');

const slidersBox = document.getElementById('contextual-sliders');
const wrapCut = document.getElementById('wrap-cut-slider');
const wrapCurtain = document.getElementById('wrap-curtain-slider');
const rangeCut = document.getElementById('range-cut');
const rangeCurtain = document.getElementById('range-curtain');

const overlaySvg = createOverlaySvg(svgLayerEl);
const scene = new SiliconArtScene(canvas, (info) => {
  overlaySvg.update(info);
  updateChapterTypography(info.scroll);
  progressFill.style.transform = `scaleX(${clamp(info.scroll, 0, 1).toFixed(4)})`;
  controlDock.classList.toggle('quiet', info.scroll > 0.935);
});

const chapterRanges = sections.map((sec) => {
  const [a, b] = (sec.dataset.range || '0-1').split('-').map(Number);
  return { sec, a, b, copy: sec.querySelector('.chapter-copy') };
});

let lastActiveIndex = -1;
function updateChapterTypography(scroll) {
  let activeIdx = 0;
  for (let i = 0; i < chapterRanges.length; i++) {
    const cr = chapterRanges[i];
    if (scroll >= cr.a - 0.002) activeIdx = i;
    if (cr.copy) {
      // Show crisp poetic title inside chapter's scenic span, silent during Ch 08 Ouroboros ending
      const inside = i === 0
        ? scroll < 0.125
        : scroll >= cr.a + 0.006 && scroll < cr.b - 0.018;
      cr.copy.classList.toggle('is-visible', inside);
    }
  }
  if (activeIdx !== lastActiveIndex) {
    lastActiveIndex = activeIdx;
    syncScrollspyState(activeIdx);
  }
}

// Accessible single-source scrollspy state (guarantees zero duplicate active dots!)
function syncScrollspyState(idx) {
  navLinks.forEach((link, i) => {
    const active = i === idx;
    link.setAttribute('aria-current', active ? 'true' : 'false');
    link.classList.toggle('target-current', active);
  });
}

function getMaxScroll() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function getScrollProgress() {
  return clamp(window.scrollY / getMaxScroll(), 0, 1);
}

// Smooth resize tracking
window.addEventListener('resize', () => {
  scene.resize();
  if (scene.state.exportMode) {
    scene.stepAndRender(0, true);
  }
});

// Keep scroll synced natively (stop scrolling = stop right there; scroll back = rewind seamlessly)
let rafId = null;
let lastTs = performance.now();

function handleScroll() {
  if (scene.state.exportMode) return;
  scene.state.scrollTarget = getScrollProgress();
}
window.addEventListener('scroll', handleScroll, { passive: true });
scene.state.scroll = scene.state.scrollTarget = getScrollProgress();

// Smooth interrupted chapter navigation jumps (faster than wheel scroll, still continuous!)
let jumpAnim = null;
function jumpToChapter(idx, focusTarget = true) {
  const cr = chapterRanges[clamp(idx, 0, chapterRanges.length - 1)];
  if (!cr) return;
  // Cancel any ongoing jump cleanly (new interaction interrupts previous animation!)
  if (jumpAnim) cancelAnimationFrame(jumpAnim);
  const startY = window.scrollY;
  // Jump into the scenic focal sweet spot of the chosen chapter
  const sweet = idx === 0 ? 0.0 : idx === 7 ? 0.992 : cr.a + (cr.b - cr.a) * 0.22;
  const targetY = sweet * getMaxScroll();
  const t0 = performance.now();
  const dur = 820;

  if (focusTarget) {
    cr.sec.focus({ preventScroll: true });
  }

  const tick = (now) => {
    const u = clamp((now - t0) / dur, 0, 1);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    window.scrollTo(0, lerp(startY, targetY, e));
    if (u < 1 && !scene.state.exportMode) {
      jumpAnim = requestAnimationFrame(tick);
    } else {
      jumpAnim = null;
    }
  };
  jumpAnim = requestAnimationFrame(tick);
}

// Cancel active jump if user manually scrolls with wheel or keys
window.addEventListener('wheel', () => {
  if (jumpAnim) {
    cancelAnimationFrame(jumpAnim);
    jumpAnim = null;
  }
}, { passive: true });

navLinks.forEach((link, idx) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    markInteracted();
    jumpToChapter(idx, true);
  });
});

// ---- Persistent Experiential Interactions ----
let interacted = false;
function markInteracted() {
  if (interacted) return;
  interacted = true;
  hintEl.classList.add('faded');
}

function updateContextualSliders() {
  const showCut = scene.state.userCut !== null;
  const showCurtain = scene.state.precisionTier === 3;
  wrapCut.hidden = !showCut;
  wrapCurtain.hidden = !showCurtain;
  slidersBox.hidden = !(showCut || showCurtain);
}

// Explode / Assemble persistent toggle (auto -> exploded -> assembled -> auto)
let explodeCycle = 0;
btnExplode.addEventListener('click', () => {
  markInteracted();
  explodeCycle = (explodeCycle + 1) % 3;
  if (explodeCycle === 1) {
    scene.state.userExplode = 1.0;
    btnExplode.setAttribute('aria-pressed', 'true');
    btnExplode.textContent = '聚合';
  } else if (explodeCycle === 2) {
    scene.state.userExplode = 0.0;
    btnExplode.setAttribute('aria-pressed', 'false');
    btnExplode.textContent = '随卷';
  } else {
    scene.state.userExplode = null;
    btnExplode.setAttribute('aria-pressed', 'false');
    btnExplode.textContent = '拆解';
  }
});

// Live solid cross-section cut plane
btnCut.addEventListener('click', () => {
  markInteracted();
  if (scene.state.userCut === null) {
    scene.state.userCut = 0.5;
    rangeCut.value = '50';
    btnCut.setAttribute('aria-pressed', 'true');
  } else {
    scene.state.userCut = null;
    btnCut.setAttribute('aria-pressed', 'false');
  }
  updateContextualSliders();
});

rangeCut.addEventListener('input', () => {
  markInteracted();
  scene.state.userCut = Number(rangeCut.value) / 100;
});

// Starvation / Balanced / Saturation feed tide
const feedModes = [
  { key: 'auto', label: '自动' },
  { key: 'starve', label: '饥饿' },
  { key: 'balanced', label: '均衡' },
  { key: 'saturate', label: '饱和' },
];
let feedIdx = 0;
btnFeed.addEventListener('click', () => {
  markInteracted();
  feedIdx = (feedIdx + 1) % feedModes.length;
  scene.state.feedMode = feedModes[feedIdx].key;
  feedLabel.textContent = feedModes[feedIdx].label;
  btnFeed.classList.toggle('is-active', feedIdx !== 0);
});

// Live precision quantization & microscale plate override
const quantModes = [
  { tier: null, label: '随卷' },
  { tier: 0, label: '细腻' },
  { tier: 1, label: '阶梯' },
  { tier: 2, label: '网点' },
  { tier: 3, label: '微尺' },
];
let quantIdx = 0;
btnQuant.addEventListener('click', () => {
  markInteracted();
  quantIdx = (quantIdx + 1) % quantModes.length;
  scene.state.precisionTier = quantModes[quantIdx].tier;
  quantLabel.textContent = quantModes[quantIdx].label;
  btnQuant.classList.toggle('is-active', quantIdx !== 0);
  updateContextualSliders();
});

rangeCurtain.addEventListener('input', () => {
  markInteracted();
  scene.state.curtainTarget = Number(rangeCurtain.value) / 100;
});

// Optical Lithography Loupe ("棱镜观察窗")
btnLoupe.addEventListener('click', () => {
  markInteracted();
  scene.state.loupeEnabled = !scene.state.loupeEnabled;
  btnLoupe.setAttribute('aria-pressed', String(scene.state.loupeEnabled));
});

// Dispatch shattering task wave burst
btnBurst.addEventListener('click', () => {
  markInteracted();
  scene.triggerBurst();
});

// WCAG 2.2.2 motion pause/play toggle
btnPause.addEventListener('click', () => {
  scene.state.paused = !scene.state.paused;
  btnPause.textContent = scene.state.paused ? '播放' : '暂停';
});

// Pointer drag inertial orbit + cursor grazing raking light & loupe tracking
let dragging = false;
let lastX = 0;
let lastY = 0;
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  markInteracted();
  canvas.setPointerCapture?.(e.pointerId);
});

window.addEventListener('pointermove', (e) => {
  const nx = clamp(e.clientX / Math.max(1, window.innerWidth), 0, 1);
  const ny = clamp(1 - e.clientY / Math.max(1, window.innerHeight), 0, 1);
  scene.state.pointerX = nx;
  scene.state.pointerY = ny;
  scene.state.pointerTargetActive = 1.0;

  // Directly scrub microscale curtain if holding drag during Ch 04 precision plate?
  // Keep canvas drag purely for 3D orbit so UX is predictable and clean!
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  scene.state.orbitYawTarget -= dx * 0.0045;
  scene.state.orbitPitchTarget = clamp(scene.state.orbitPitchTarget + dy * 0.0038, -0.55, 0.72);
  scene.state.orbitVelYaw = -dx * 0.03;
  scene.state.orbitVelPitch = dy * 0.025;
});

window.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointerleave', () => {
  scene.state.pointerTargetActive = 0.0;
});

canvas.addEventListener('dblclick', () => {
  markInteracted();
  scene.resetCamera();
});

// Keyboard shortcuts (non-intrusive; respects focused controls)
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'l' || e.key === 'L') {
    btnLoupe.click();
  } else if (e.key === 'e' || e.key === 'E') {
    btnExplode.click();
  } else if (e.key === 'c' || e.key === 'C') {
    btnCut.click();
  } else if (e.key === 'r' || e.key === 'R') {
    scene.resetCamera();
  } else if (e.key >= '1' && e.key <= '8' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    jumpToChapter(Number(e.key) - 1, true);
  }
});

// Reduced motion initial respect
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  scene.state.paused = true;
  btnPause.textContent = '播放';
}

// Main animation loop
function loop(ts) {
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!scene.state.exportMode) {
    scene.stepAndRender(dt, false);
    rafId = requestAnimationFrame(loop);
  } else {
    rafId = null;
  }
}
// Draw crisp frame 0 immediately before rAF cadence
scene.stepAndRender(0.016, true);
rafId = requestAnimationFrame(loop);

// ---- Deterministic Frame-by-Frame Video Export Interface (§5 of prompt) ----
// Total duration = 60.0s (comfortably <= 70s), non-stop rhythmic scrolling from start to finish.
const EXPORT_DURATION_SEC = 60.0;

// Smooth monotonic velocity profile: slows over key visual revelations, glides between transitions, NEVER stops!
function mapExportTimeToScroll(u) {
  const knots = [
    { u: 0.00, s: 0.00 },  // Ch 01 hero opening
    { u: 0.14, s: 0.14 },  // Ch 01 explode -> slice -> lit city
    { u: 0.27, s: 0.27 },  // Ch 02 2,048 compute field + task shatter
    { u: 0.40, s: 0.40 },  // Ch 03 HBM data ribbons & starvation tide
    { u: 0.54, s: 0.53 },  // Ch 04 live precision step-down & microscale curtain
    { u: 0.68, s: 0.67 },  // Ch 05 Tensor loom & AI inference forward pass
    { u: 0.82, s: 0.815 }, // Ch 06 1 -> 8 HGX -> GB200 -> NVL72 rear copper spine
    { u: 0.92, s: 0.925 }, // Ch 07 Data Center colonnade & thermal arches
    { u: 1.00, s: 1.00 },  // Ch 08 return seamlessly home to opening B200 monolith
  ];
  const t = clamp(u, 0, 1);
  for (let i = 0; i < knots.length - 1; i++) {
    const k0 = knots[i], k1 = knots[i + 1];
    if (t >= k0.u && t <= k1.u) {
      const local = (t - k0.u) / (k1.u - k0.u);
      // Slight gentle ease-in-out variation mixed with steady linear drift so scroll never pauses
      const smooth = local + 0.08 * Math.sin(local * Math.PI * 2);
      return lerp(k0.s, k1.s, clamp(smooth, 0, 1));
    }
  }
  return t;
}

let exportFps = 60;
let exportFrames = Math.round(EXPORT_DURATION_SEC * 60);
let savedState = null;

window.videoExport = {
  runs: ['page'],
  async begin(name, opts = {}) {
    if (name !== 'page') {
      throw new Error(`Unknown export run: ${name}`);
    }
    if (jumpAnim) {
      cancelAnimationFrame(jumpAnim);
      jumpAnim = null;
    }
    exportFps = Math.max(1, Number(opts.fps) || 60);
    exportFrames = Math.round(EXPORT_DURATION_SEC * exportFps);

    savedState = {
      scrollY: window.scrollY,
      paused: scene.state.paused,
      userExplode: scene.state.userExplode,
      userCut: scene.state.userCut,
      feedMode: scene.state.feedMode,
      precisionTier: scene.state.precisionTier,
      loupeEnabled: scene.state.loupeEnabled,
      orbitYawTarget: scene.state.orbitYawTarget,
      orbitPitchTarget: scene.state.orbitPitchTarget,
    };

    document.documentElement.classList.add('exporting');
    scene.state.exportMode = true;
    scene.state.paused = false;
    scene.state.userExplode = null;
    scene.state.userCut = null;
    scene.state.feedMode = 'auto';
    scene.state.precisionTier = null;
    scene.state.loupeEnabled = false;
    scene.state.orbitYawTarget = 0;
    scene.state.orbitPitchTarget = 0;
    scene.state.pointerTargetActive = 0;
    scene.resize();

    await this.frame(0);
    return { frames: exportFrames };
  },

  async frame(i) {
    if (!scene.state.exportMode) return;
    const clampedIdx = clamp(i, 0, Math.max(0, exportFrames - 1));
    const t = clampedIdx / exportFps;
    const u = exportFrames > 1 ? clampedIdx / (exportFrames - 1) : 0;
    const s = mapExportTimeToScroll(u);

    window.scrollTo(0, s * getMaxScroll());
    scene.state.scrollTarget = s;
    scene.state.scroll = s;
    scene.state.time = t;
    scene.state.burstPhase = (t * 0.35) % 1.0;

    scene.stepAndRender(1 / exportFps, true);
    // Ensure compositor commits WebGL + DOM + SVG before caller captures frame
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  },

  end() {
    document.documentElement.classList.remove('exporting');
    scene.state.exportMode = false;
    if (savedState) {
      scene.state.paused = savedState.paused;
      scene.state.userExplode = savedState.userExplode;
      scene.state.userCut = savedState.userCut;
      scene.state.feedMode = savedState.feedMode;
      scene.state.precisionTier = savedState.precisionTier;
      scene.state.loupeEnabled = savedState.loupeEnabled;
      scene.state.orbitYawTarget = savedState.orbitYawTarget;
      scene.state.orbitPitchTarget = savedState.orbitPitchTarget;
      window.scrollTo(0, savedState.scrollY);
      scene.state.scrollTarget = getScrollProgress();
      savedState = null;
    }
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  },
};
