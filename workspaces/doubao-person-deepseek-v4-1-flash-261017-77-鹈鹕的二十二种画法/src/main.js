import {
  TOTAL_DURATION, WORLD_COUNT, WORLDS_START, WORLD_DURATION,
  worldStart, locate, formatTime, clamp,
} from './timeline.js';
import { WORLD_META } from './worlds/meta.js';
import { FilmStage } from './stage.js';
import { SCENES } from './scenes/registry.js';
import { createAudioController } from './audio-controller.js';

const body = document.body;
const svg = document.getElementById('film');
const sceneRoot = document.getElementById('scene-root');
const transitionRoot = document.getElementById('transition-root');
const btnPlay = document.getElementById('btn-play');
const iconPlay = document.getElementById('icon-play');
const iconPause = document.getElementById('icon-pause');
const seek = document.getElementById('seek');
const timeNow = document.getElementById('time-now');
const timeTotal = document.getElementById('time-total');
const chapterKicker = document.getElementById('chapter-kicker');
const chapterName = document.getElementById('chapter-name');
const chapterSub = document.getElementById('chapter-sub');
const markersBox = document.getElementById('stamp-markers');
const aboutModal = document.getElementById('about-modal');
const loading = document.getElementById('loading');

const stage = new FilmStage({ svg, sceneRoot, transitionRoot, registry: SCENES });
const audio = createAudioController();

const state = {
  time: 0,
  playing: false,
  dragging: false,
  exportMode: false,
  lastFrame: 0,
  controlsTimer: 0,
  aboutOpen: false,
};

timeTotal.textContent = formatTime(TOTAL_DURATION);
seek.max = String(TOTAL_DURATION);

/* ---------- 22 clickable stamp markers ---------- */
const markerButtons = [];
WORLD_META.forEach((meta, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'stamp-mark';
  b.style.left = `${(worldStart(i) / TOTAL_DURATION) * 100}%`;
  b.title = `${String(i + 1).padStart(2, '0')} · ${meta.zh} / ${meta.en}`;
  b.setAttribute('aria-label', `跳到第 ${i + 1} 个世界：${meta.zh}`);
  b.dataset.world = String(i);
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    jumpTo(worldStart(i) + 0.03, { resume: state.playing });
  });
  markersBox.appendChild(b);
  markerButtons.push(b);
});

/* ---------- Rendering / state ---------- */
function chapterCopy(loc) {
  if (loc.kind === 'intro') {
    return { kicker: '片头 · 2.5 小节', name: '片头 · 一封信', sub: 'Intro · A Letter' };
  }
  if (loc.kind === 'outro') {
    return { kicker: '片尾 · 6 小节', name: '片尾 · 送达', sub: 'Outro · Delivered' };
  }
  const meta = WORLD_META[loc.index];
  return {
    kicker: `第 ${String(loc.index + 1).padStart(2, '0')} / 22 种画法`,
    name: `${String(loc.index + 1).padStart(2, '0')} · ${meta.zh}`,
    sub: `${meta.en} · 邮戳：${meta.stampLabel}`,
  };
}

let lastChapterKey = '';
let lastMarkerIndex = -2;

function updateUI(loc) {
  timeNow.textContent = formatTime(state.time);
  const pct = (state.time / TOTAL_DURATION) * 100;
  seek.style.setProperty('--pct', `${pct.toFixed(3)}%`);
  if (!state.dragging) seek.value = String(state.time);

  if (loc.key !== lastChapterKey) {
    const copy = chapterCopy(loc);
    chapterKicker.textContent = copy.kicker;
    chapterName.textContent = copy.name;
    chapterSub.textContent = copy.sub;
    document.title = `${copy.name} · 鹈鹕的二十二种画法`;
    lastChapterKey = loc.key;
  }

  const idx = loc.kind === 'world' ? loc.index : loc.kind === 'outro' ? WORLD_COUNT : -1;
  if (idx !== lastMarkerIndex) {
    markerButtons.forEach((b, i) => {
      b.classList.toggle('current', i === idx);
      b.classList.toggle('past', i < idx);
    });
    lastMarkerIndex = idx;
  }
}

function renderTime(t, { updateAudio = false } = {}) {
  state.time = clamp(t, 0, TOTAL_DURATION - 1e-5);
  const loc = stage.renderAt(state.time);
  updateUI(loc);
  if (updateAudio) {
    audio.seek(state.time).catch(() => {});
  }
  return loc;
}

/* ---------- Playback ---------- */
function setPlayingIcon(playing) {
  iconPlay.toggleAttribute('hidden', playing);
  iconPause.toggleAttribute('hidden', !playing);
  btnPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
}

function pause() {
  if (!state.playing) return;
  state.playing = false;
  audio.pause();
  setPlayingIcon(false);
  showControls();
  scheduleControlsHide(3500);
}

async function play() {
  if (state.exportMode) return;
  if (state.time >= TOTAL_DURATION - 0.05) {
    renderTime(0, { updateAudio: true });
  }
  state.playing = true;
  state.lastFrame = performance.now();
  setPlayingIcon(true);
  showControls();
  scheduleControlsHide(2600);
  try {
    await audio.play(state.time);
  } catch (err) {
    console.warn('[audio] playback fallback (silent clock):', err);
  }
  if (!state.playing) audio.pause();
}

function togglePlay() {
  if (state.playing) pause();
  else play();
}

function jumpTo(t, { resume = false } = {}) {
  const wasPlaying = state.playing;
  if (wasPlaying) {
    state.playing = false;
    audio.pause();
  }
  renderTime(t, { updateAudio: true });
  if (resume || wasPlaying) {
    play();
  }
}

function frameLoop(now) {
  if (state.exportMode) {
    requestAnimationFrame(frameLoop);
    return;
  }
  if (state.playing) {
    const dt = Math.min(0.12, Math.max(0, (now - state.lastFrame) / 1000));
    state.lastFrame = now;
    let next = state.time + dt;
    const audioTime = audio.getTime ? audio.getTime() : null;
    if (audioTime !== null && Number.isFinite(audioTime)) {
      // Audio clock is authoritative while a buffer is actually sounding.
      next = audioTime;
    }
    if (next >= TOTAL_DURATION - 0.002) {
      renderTime(TOTAL_DURATION - 1e-4);
      state.playing = false;
      audio.pause();
      setPlayingIcon(false);
      showControls();
      scheduleControlsHide(4000);
    } else if (next >= 0) {
      renderTime(next);
    }
  }
  requestAnimationFrame(frameLoop);
}

/* ---------- Controls events ---------- */
btnPlay.addEventListener('click', () => {
  togglePlay();
});

let seekWasPlaying = false;
seek.addEventListener('pointerdown', () => {
  state.dragging = true;
  seekWasPlaying = state.playing;
  if (state.playing) {
    state.playing = false;
    audio.pause();
  }
});
seek.addEventListener('input', () => {
  renderTime(parseFloat(seek.value), { updateAudio: false });
});
seek.addEventListener('change', () => {
  state.dragging = false;
  renderTime(parseFloat(seek.value), { updateAudio: true });
  if (seekWasPlaying) play();
  seekWasPlaying = false;
});
window.addEventListener('pointerup', () => {
  if (state.dragging) {
    // pointerup outside the slider still finishes the drag cleanly.
    state.dragging = false;
    state.lastFrame = performance.now();
  }
});

function openAbout() {
  state.aboutOpen = true;
  aboutModal.hidden = false;
  showControls();
  clearTimeout(state.controlsTimer);
}
function closeAbout() {
  state.aboutOpen = false;
  aboutModal.hidden = true;
  scheduleControlsHide(2200);
  btnAbout.focus({ preventScroll: true });
}
const btnAbout = document.getElementById('btn-about');
const btnCloseAbout = document.getElementById('btn-close-about');
btnAbout.addEventListener('click', openAbout);
btnCloseAbout.addEventListener('click', closeAbout);
aboutModal.addEventListener('click', (ev) => {
  if (ev.target === aboutModal) closeAbout();
});

document.addEventListener('keydown', (ev) => {
  if (state.exportMode) return;
  if (ev.key === 'Escape' && state.aboutOpen) {
    closeAbout();
    return;
  }
  if (state.aboutOpen) return;
  if (ev.target && ['INPUT', 'TEXTAREA'].includes(ev.target.tagName)) {
    if (ev.key === ' ' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') ev.preventDefault();
    else return;
  }
  if (ev.key === ' ') {
    ev.preventDefault();
    togglePlay();
    pulseControls();
  } else if (ev.key === 'ArrowLeft') {
    ev.preventDefault();
    jumpTo(state.time - 1, { resume: state.playing });
    pulseControls();
  } else if (ev.key === 'ArrowRight') {
    ev.preventDefault();
    jumpTo(state.time + 1, { resume: state.playing });
    pulseControls();
  }
});

/* ---------- Auto-hiding controls ---------- */
function showControls() {
  body.classList.remove('controls-hidden');
}
function scheduleControlsHide(delay = 2500) {
  clearTimeout(state.controlsTimer);
  if (state.exportMode || state.aboutOpen) return;
  state.controlsTimer = setTimeout(() => {
    if (state.aboutOpen || state.exportMode) return;
    body.classList.add('controls-hidden');
  }, delay);
}
function pulseControls() {
  showControls();
  scheduleControlsHide(2600);
}
['pointermove', 'pointerdown', 'keydown', 'mousemove'].forEach((evName) => {
  window.addEventListener(evName, () => {
    if (state.exportMode) return;
    showControls();
    scheduleControlsHide(2500);
  }, { passive: true });
});
document.getElementById('controls').addEventListener('pointerenter', () => {
  clearTimeout(state.controlsTimer);
  showControls();
});
document.getElementById('controls').addEventListener('focusin', () => {
  clearTimeout(state.controlsTimer);
  showControls();
});
document.getElementById('controls').addEventListener('pointerleave', () => {
  scheduleControlsHide(1000);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.exportMode) pause();
});

/* ---------- Boot ---------- */
function boot() {
  renderTime(0);
  loading.classList.add('fade-out');
  setTimeout(() => { loading.hidden = true; }, 520);
  scheduleControlsHide(4200);
  requestAnimationFrame(frameLoop);
  audio.preload().catch(() => {});
}

Promise.race([
  document.fonts ? document.fonts.ready : Promise.resolve(),
  new Promise((r) => setTimeout(r, 1800)),
]).then(boot);

/* ---------- Public hooks for tests and the exporter ---------- */
window.__film = {
  total: TOTAL_DURATION,
  stage,
  audio,
  get state() { return { ...state }; },
  get time() { return state.time; },
  locate: (t) => locate(t),
  seek(t, { resume = false } = {}) {
    state.playing = false;
    audio.pause();
    renderTime(t, { updateAudio: true });
    setPlayingIcon(false);
    if (resume) play();
  },
  renderOnly(t) { return stage.renderAt(t); },
  play,
  pause,
  togglePlay,
  jumpTo,
  meta: WORLD_META,
  worldStart,
  WORLDS_START,
  WORLD_DURATION,
  WORLD_COUNT,
};