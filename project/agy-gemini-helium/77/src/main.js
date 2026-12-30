// Main film controller, deterministic SVG render loop, interactive playback UI,
// 22-postmark atlas drawer, keyboard shortcuts, and window.videoExport contract.

import {
  INTRO_DUR, WORLD_DUR, OUTRO_START, TOTAL_DUR, WORLDS, WORLD_COUNT,
  clamp, getSegmentAt, getTransitionInfo, formatMMSS,
} from './constants.js';
import { buildSharedDefs, clear, el } from './svg_util.js';
import { drawPostmark } from './pelican_rig.js';
import {
  renderIntro, renderOutro, drawTransition, drawPassportBadge,
} from './bookends.js';
import {
  renderCollage, renderStarRail, renderFantasy,
  renderCampus, renderGalgame, renderChibi,
} from './worlds_01_06.js';
import {
  renderIdol, renderRubberHose, renderAnime,
  renderOccult, renderIndustrial, renderBlueprint,
} from './worlds_07_12.js';
import {
  renderInk, renderUkiyoe, renderPapercut,
  renderImpression, renderPopArt,
} from './worlds_13_17.js';
import {
  renderGraffiti, renderPixel, renderCyberpunk,
  renderVaporwave, renderGlitch,
} from './worlds_18_22.js';
import { LiveAudioEngine, renderFullWavBlob } from './audio_score.js';

const WORLD_RENDERERS = {
  collage: renderCollage,
  starrail: renderStarRail,
  fantasy: renderFantasy,
  campus: renderCampus,
  galgame: renderGalgame,
  chibi: renderChibi,
  idol: renderIdol,
  rubberhose: renderRubberHose,
  anime: renderAnime,
  occult: renderOccult,
  industrial: renderIndustrial,
  blueprint: renderBlueprint,
  ink: renderInk,
  ukiyoe: renderUkiyoe,
  papercut: renderPapercut,
  impression: renderImpression,
  popart: renderPopArt,
  graffiti: renderGraffiti,
  pixel: renderPixel,
  cyberpunk: renderCyberpunk,
  vaporwave: renderVaporwave,
  glitch: renderGlitch,
};

// DOM references
const stage = document.getElementById('stage');
const sharedDefs = document.getElementById('sharedDefs');
const layerWorld = document.getElementById('layerWorld');
const layerHud = document.getElementById('layerHud');
const layerTransition = document.getElementById('layerTransition');

const heroPlayBtn = document.getElementById('heroPlayBtn');
const controlBar = document.getElementById('controlBar');
const timelineSlider = document.getElementById('timelineSlider');
const chapterTicks = document.getElementById('chapterTicks');
const playPauseBtn = document.getElementById('playPauseBtn');
const playIcon = document.getElementById('playIcon');
const prevChapterBtn = document.getElementById('prevChapterBtn');
const nextChapterBtn = document.getElementById('nextChapterBtn');
const timeReadout = document.getElementById('timeReadout');
const worldIndexEl = document.getElementById('worldIndex');
const worldTitleEl = document.getElementById('worldTitle');
const worldEnEl = document.getElementById('worldEn');
const speedBtn = document.getElementById('speedBtn');
const muteBtn = document.getElementById('muteBtn');
const muteIcon = document.getElementById('muteIcon');

const atlasBtn = document.getElementById('atlasBtn');
const atlasDrawer = document.getElementById('atlasDrawer');
const closeAtlasBtn = document.getElementById('closeAtlasBtn');
const atlasGrid = document.getElementById('atlasGrid');

const infoBtn = document.getElementById('infoBtn');
const infoDrawer = document.getElementById('infoDrawer');
const closeInfoBtn = document.getElementById('closeInfoBtn');
const currentWorldMeta = document.getElementById('currentWorldMeta');

// Build shared pure-SVG procedural defs once
buildSharedDefs(sharedDefs);

// State
const SPEEDS = [0.5, 1, 1.5, 2];
let speedIdx = 1;
let currentTime = 3.6; // Attractive initial poster frame showing drawn pelican + letter
let hasStartedFromZero = false;
let isPlaying = false;
let isExportMode = false;
let exportFps = 60;
let lastRafMs = 0;
let uiHideTimer = null;
let forceUiHidden = false;
let lastActiveWorldIdx = -999;

const audioEngine = new LiveAudioEngine();

// Pure deterministic frame renderer: identical `timeSec` ALWAYS produces identical SVG.
function renderAt(timeSec) {
  const t = clamp(timeSec, 0, TOTAL_DUR);
  const seg = getSegmentAt(t);

  clear(layerWorld);
  clear(layerHud);
  clear(layerTransition);

  if (seg.kind === 'intro') {
    renderIntro(layerWorld, seg.localT);
  } else if (seg.kind === 'outro') {
    renderOutro(layerWorld, seg.localT);
  } else if (seg.world) {
    const fn = WORLD_RENDERERS[seg.world.id];
    if (fn) fn(layerWorld, seg.localT, seg.world);
    drawPassportBadge(layerHud, seg.worldIdx);
  }

  // Unified downbeat Envelope-Fold Postmark Transition
  const trans = getTransitionInfo(t);
  if (trans.active) {
    drawTransition(layerTransition, trans);
  }

  if (!isExportMode) {
    syncControlsUI(t, seg);
  }
}

function syncControlsUI(t, seg) {
  const valStr = t.toFixed(2);
  timelineSlider.value = valStr;
  timelineSlider.style.setProperty('--attr-min', '0');
  timelineSlider.style.setProperty('--attr-max', String(TOTAL_DUR));
  timelineSlider.style.setProperty('--control-value', valStr);

  timeReadout.textContent = `${formatMMSS(t)} / ${formatMMSS(TOTAL_DUR)}`;

  let idxText = '片头';
  let cnText = '一封信';
  let enText = 'A Letter';
  let metaText = '片头：一封信 · 朴素线稿 · 单乐器主旋律引子';

  if (seg.kind === 'outro') {
    idxText = '片尾';
    cnText = '送达';
    enText = 'Delivered';
    metaText = '片尾：送达 · 22 枚邮戳齐亮 · 22 只画风鹈鹕合影 · 所有车铃齐鸣';
  } else if (seg.world) {
    const w = seg.world;
    idxText = `${String(w.num).padStart(2, '0')}/22`;
    cnText = w.cn;
    enText = w.en;
    metaText = `#${String(w.num).padStart(2, '0')} ${w.cn}（${w.en}） · 媒介：${w.medium} · 配乐：${w.music} · 邮戳：${w.stamp}`;
  }

  worldIndexEl.textContent = idxText;
  worldTitleEl.textContent = cnText;
  worldEnEl.textContent = enText;
  currentWorldMeta.textContent = metaText;
  timelineSlider.setAttribute('aria-valuetext', `${formatMMSS(t)} ${idxText} ${cnText}`);

  if (seg.worldIdx !== lastActiveWorldIdx) {
    lastActiveWorldIdx = seg.worldIdx;
    atlasGrid.querySelectorAll('.atlas-item').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === seg.worldIdx);
    });
  }
}

function buildChapterTicksAndAtlas() {
  clear(chapterTicks);
  const boundaries = [INTRO_DUR];
  for (let i = 1; i <= WORLD_COUNT; i++) boundaries.push(INTRO_DUR + i * WORLD_DUR);
  boundaries.forEach((b) => {
    const tick = document.createElement('div');
    tick.className = 'chapter-tick';
    tick.style.left = `${(b / TOTAL_DUR) * 100}%`;
    chapterTicks.appendChild(tick);
  });

  clear(atlasGrid);
  WORLDS.forEach((w, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'atlas-item';
    btn.dataset.jump = String(INTRO_DUR + idx * WORLD_DUR + 2.8);
    const svgThumb = el('svg', {
      viewBox: '-56 -44 112 88',
      class: 'atlas-stamp',
      'aria-hidden': 'true',
    });
    drawPostmark(w.id, svgThumb, 0, 0, 1.0, 0);
    btn.appendChild(svgThumb);

    const num = document.createElement('span');
    num.className = 'atlas-num';
    num.textContent = `${String(w.num).padStart(2, '0')} · ${formatMMSS(INTRO_DUR + idx * WORLD_DUR)}`;
    btn.appendChild(num);

    const name = document.createElement('span');
    name.className = 'atlas-name';
    name.textContent = w.cn;
    btn.appendChild(name);

    btn.addEventListener('click', () => {
      jumpTo(INTRO_DUR + idx * WORLD_DUR + 0.05);
      atlasDrawer.hidden = true;
    });
    atlasGrid.appendChild(btn);
  });
}

function updatePlayButtonUI() {
  playIcon.textContent = isPlaying ? '❚❚' : '▶';
  playPauseBtn.setAttribute('aria-label', isPlaying ? '暂停' : '播放');
  heroPlayBtn.classList.toggle('is-hidden', isPlaying || hasStartedFromZero);
}

function setPlaying(nextPlaying) {
  if (isExportMode) return;
  if (nextPlaying && !hasStartedFromZero) {
    hasStartedFromZero = true;
    currentTime = 0;
  }
  if (nextPlaying && currentTime >= TOTAL_DUR - 0.05) {
    currentTime = 0;
  }
  isPlaying = nextPlaying;
  if (isPlaying) {
    audioEngine.ensureContext();
    audioEngine.resetCursor(currentTime);
    lastRafMs = performance.now();
    scheduleUiAutoHide();
  } else {
    showControls();
  }
  updatePlayButtonUI();
}

function jumpTo(tSec) {
  hasStartedFromZero = true;
  currentTime = clamp(tSec, 0, TOTAL_DUR);
  audioEngine.resetCursor(currentTime);
  renderAt(currentTime);
  updatePlayButtonUI();
}

function stepChapter(dir) {
  const stops = [0];
  for (let i = 0; i < WORLD_COUNT; i++) stops.push(INTRO_DUR + i * WORLD_DUR);
  stops.push(OUTRO_START);
  if (dir > 0) {
    const next = stops.find((s) => s > currentTime + 0.25);
    jumpTo(next !== undefined ? next : OUTRO_START);
  } else {
    const prev = [...stops].reverse().find((s) => s < currentTime - 0.35);
    jumpTo(prev !== undefined ? prev : 0);
  }
}

function showControls() {
  if (forceUiHidden || isExportMode) return;
  controlBar.classList.remove('is-idle');
  scheduleUiAutoHide();
}

function scheduleUiAutoHide() {
  clearTimeout(uiHideTimer);
  if (!isPlaying || !atlasDrawer.hidden || !infoDrawer.hidden) return;
  uiHideTimer = setTimeout(() => {
    if (isPlaying && atlasDrawer.hidden && infoDrawer.hidden) {
      controlBar.classList.add('is-idle');
    }
  }, 2600);
}

function tick(nowMs) {
  if (!isExportMode && isPlaying) {
    const dt = Math.min(0.1, (nowMs - lastRafMs) / 1000);
    lastRafMs = nowMs;
    const speed = SPEEDS[speedIdx];
    currentTime += dt * speed;
    if (currentTime >= TOTAL_DUR) {
      currentTime = TOTAL_DUR;
      isPlaying = false;
      updatePlayButtonUI();
      showControls();
    } else {
      audioEngine.tick(currentTime, speed);
    }
    renderAt(currentTime);
  } else {
    lastRafMs = nowMs;
  }
  requestAnimationFrame(tick);
}

// Event Wiring
heroPlayBtn.addEventListener('click', () => setPlaying(true));
playPauseBtn.addEventListener('click', () => setPlaying(!isPlaying));
prevChapterBtn.addEventListener('click', () => stepChapter(-1));
nextChapterBtn.addEventListener('click', () => stepChapter(1));

stage.addEventListener('click', () => {
  if (atlasDrawer.hidden && infoDrawer.hidden) {
    setPlaying(!isPlaying);
  } else {
    atlasDrawer.hidden = true;
    infoDrawer.hidden = true;
  }
});

timelineSlider.addEventListener('input', () => {
  const target = parseFloat(timelineSlider.value);
  if (!Number.isNaN(target)) jumpTo(target);
});

speedBtn.addEventListener('click', () => {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  speedBtn.textContent = `${SPEEDS[speedIdx]}×`;
});

muteBtn.addEventListener('click', () => {
  const next = !audioEngine.muted;
  audioEngine.setMuted(next);
  muteIcon.textContent = next ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-label', next ? '取消静音' : '静音');
});

atlasBtn.addEventListener('click', () => {
  infoDrawer.hidden = true;
  atlasDrawer.hidden = !atlasDrawer.hidden;
  if (!atlasDrawer.hidden) showControls();
});
closeAtlasBtn.addEventListener('click', () => { atlasDrawer.hidden = true; });
atlasDrawer.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('click', () => {
    jumpTo(parseFloat(btn.dataset.jump || '0'));
    atlasDrawer.hidden = true;
  });
});

infoBtn.addEventListener('click', () => {
  atlasDrawer.hidden = true;
  infoDrawer.hidden = !infoDrawer.hidden;
  if (!infoDrawer.hidden) showControls();
});
closeInfoBtn.addEventListener('click', () => { infoDrawer.hidden = true; });

window.addEventListener('pointermove', () => {
  if (!forceUiHidden) showControls();
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!isPlaying); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); stepChapter(1); }
  else if (e.code === 'ArrowLeft') { e.preventDefault(); stepChapter(-1); }
  else if (e.code === 'KeyM') { muteBtn.click(); }
  else if (e.code === 'KeyG') { atlasBtn.click(); }
  else if (e.code === 'KeyI') { infoBtn.click(); }
  else if (e.code === 'KeyH') {
    forceUiHidden = !forceUiHidden;
    controlBar.classList.toggle('is-idle', forceUiHidden);
  } else if (e.code === 'Escape') {
    atlasDrawer.hidden = true;
    infoDrawer.hidden = true;
  }
});

// ============================================================================
// Video Export Contract (Section 8)
// ============================================================================
window.videoExport = {
  runs: ['film'],
  async begin(runId = 'film', opts = {}) {
    if (runId !== 'film') throw new Error(`Unknown export run: ${runId}`);
    isExportMode = true;
    isPlaying = false;
    hasStartedFromZero = true;
    exportFps = Number(opts.fps) > 0 ? Number(opts.fps) : 60;
    document.body.classList.add('export-mode');
    atlasDrawer.hidden = true;
    infoDrawer.hidden = true;
    currentTime = 0;
    renderAt(0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { frames: Math.round(TOTAL_DUR * exportFps) };
  },
  async frame(i) {
    const t = clamp(i / exportFps, 0, TOTAL_DUR);
    currentTime = t;
    renderAt(t);
    await new Promise((r) => requestAnimationFrame(r));
  },
  async audio() {
    return await renderFullWavBlob(44100);
  },
  end() {
    isExportMode = false;
    document.body.classList.remove('export-mode');
    updatePlayButtonUI();
    showControls();
    renderAt(currentTime);
  },
};

// Expose tiny read-only inspection hook for deterministic verification scripts
window.__pelicanFilm = {
  TOTAL_DUR,
  INTRO_DUR,
  WORLD_DUR,
  OUTRO_START,
  WORLD_COUNT,
  WORLDS,
  seek: (t) => jumpTo(t),
  getState: () => ({ t: currentTime, isPlaying, worldCount: WORLD_COUNT }),
};

// Initialize!
buildChapterTicksAndAtlas();
renderAt(currentTime);
updatePlayButtonUI();
requestAnimationFrame(tick);
