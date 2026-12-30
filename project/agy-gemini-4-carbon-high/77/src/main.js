// Main Application Controller & Deterministic window.videoExport Harness
import { TOTAL_SEC, SEGMENTS, clamp } from './data/timeline.js';
import { FilmStage } from './svg/stage.js';
import { FilmAudioEngine } from './audio/player.js';

const svgEl = document.getElementById('film-svg');
const controlBar = document.getElementById('control-bar');
const playBtn = document.getElementById('btn-play');
const muteBtn = document.getElementById('btn-mute');
const slider = document.getElementById('timeline-slider');
const timeReadout = document.getElementById('time-readout');
const worldZhEl = document.getElementById('world-name-zh');
const worldEnEl = document.getElementById('world-name-en');
const worldBadge = document.getElementById('world-badge');
const chaptersGrid = document.getElementById('chapters-grid');
const notesDialog = document.getElementById('notes-dialog');

const stage = new FilmStage(svgEl);
const audio = new FilmAudioEngine();

let exportMode = false;
let exportFps = 60;
let currentFilmTime = 0;
let isScrubbing = false;
let idleTimer = null;

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

// Modern Web Guidance: Sync --attr-min, --attr-max, --control-value & aria-valuetext
function syncSliderProperties(t, seg) {
  const valStr = t.toFixed(2);
  slider.value = valStr;
  slider.style.setProperty('--attr-min', slider.min || '0');
  slider.style.setProperty('--attr-max', slider.max || String(TOTAL_SEC));
  slider.style.setProperty('--control-value', valStr);
  slider.setAttribute(
    'aria-valuetext',
    `${formatTime(t)} / ${formatTime(TOTAL_SEC)} — ${seg ? seg.zh : ''}`
  );
}

function updatePlayButtonUi() {
  playBtn.textContent = audio.playing ? '⏸ 暂停' : '▶ 播放';
  playBtn.setAttribute('aria-label', audio.playing ? '暂停短片' : '播放短片');
}

function updateMuteButtonUi() {
  muteBtn.textContent = audio.muted ? '🔇 静音' : '🔊 配乐';
  muteBtn.setAttribute('aria-pressed', String(audio.muted));
}

function renderFrameAt(t) {
  currentFilmTime = clamp(t, 0, TOTAL_SEC);
  const activeSeg = stage.renderAtTime(currentFilmTime);
  if (!exportMode) {
    if (!isScrubbing) {
      syncSliderProperties(currentFilmTime, activeSeg);
    }
    timeReadout.textContent = `${formatTime(currentFilmTime)} / 02:29`;
    if (activeSeg) {
      worldZhEl.textContent = activeSeg.zh;
      worldEnEl.textContent = activeSeg.en;
      worldBadge.style.setProperty('--world-accent', activeSeg.accent || '#e05a47');
    }
  }
  return activeSeg;
}

// Populate 24 clickable chapter chips inside the Director's Notes & Chapters dialog
if (chaptersGrid) {
  chaptersGrid.innerHTML = SEGMENTS.map(
    (seg) => `
      <button type="button" class="chapter-chip" data-jump-time="${seg.start}">
        <span>${seg.zh}</span>
        <small>${formatTime(seg.start)} · ${seg.en}</small>
      </button>`
  ).join('');

  chaptersGrid.addEventListener('click', (ev) => {
    const chip = ev.target.closest('[data-jump-time]');
    if (!chip) return;
    const targetT = Number(chip.dataset.jumpTime) || 0;
    audio.unlockFromUserGesture();
    audio.seek(targetT);
    renderFrameAt(targetT);
    if (notesDialog?.open) notesDialog.close();
  });
}

// Offline zero-dependency Invoker Commands fallback for browsers without native commandForElement
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[commandfor][command]');
    if (!btn) return;
    const target = document.getElementById(btn.getAttribute('commandfor'));
    const cmd = btn.getAttribute('command');
    if (target instanceof HTMLDialogElement) {
      if (cmd === 'show-modal' && !target.open) target.showModal();
      else if (cmd === 'close' && target.open) target.close();
    }
  });
}

// Close dialog when clicking on the backdrop outside .dialog-inner
notesDialog?.addEventListener('click', (ev) => {
  if (ev.target === notesDialog) {
    notesDialog.close();
  }
});

// Auto-hide bottom control bar when pointer is idle or leaves window
function bumpControlVisibility() {
  controlBar.classList.remove('is-idle');
  if (idleTimer) clearTimeout(idleTimer);
  if (audio.playing && !isScrubbing) {
    idleTimer = setTimeout(() => {
      if (audio.playing && !isScrubbing) {
        controlBar.classList.add('is-idle');
      }
    }, 2400);
  }
}

document.addEventListener('pointermove', bumpControlVisibility, { passive: true });
document.addEventListener('mouseleave', () => {
  if (audio.playing && !isScrubbing) {
    controlBar.classList.add('is-idle');
  }
});

// Unlock WebAudio seamlessly on first user gesture if browser started AudioContext suspended
const unlockOnce = () => {
  audio.unlockFromUserGesture();
};
window.addEventListener('pointerdown', unlockOnce, { passive: true });
window.addEventListener('keydown', unlockOnce);

// Play / Pause controls & clicking stage canvas to toggle
playBtn.addEventListener('click', () => {
  audio.unlockFromUserGesture();
  if (audio.playing) {
    audio.pause();
    controlBar.classList.remove('is-idle');
  } else {
    audio.play(currentFilmTime >= TOTAL_SEC - 0.05 ? 0 : currentFilmTime);
    bumpControlVisibility();
  }
  updatePlayButtonUi();
});

svgEl.addEventListener('click', () => {
  if (exportMode) return;
  audio.unlockFromUserGesture();
  if (audio.playing) {
    audio.pause();
    controlBar.classList.remove('is-idle');
  } else {
    audio.play(currentFilmTime >= TOTAL_SEC - 0.05 ? 0 : currentFilmTime);
    bumpControlVisibility();
  }
  updatePlayButtonUi();
});

muteBtn.addEventListener('click', () => {
  audio.unlockFromUserGesture();
  audio.setMuted(!audio.muted);
  updateMuteButtonUi();
});

// Instant deterministic timeline scrubbing
slider.addEventListener('pointerdown', () => {
  isScrubbing = true;
});

slider.addEventListener('input', () => {
  const t = clamp(Number(slider.value) || 0, 0, TOTAL_SEC);
  audio.unlockFromUserGesture();
  audio.seek(t);
  const seg = renderFrameAt(t);
  syncSliderProperties(t, seg);
});

window.addEventListener('pointerup', () => {
  if (isScrubbing) {
    isScrubbing = false;
    bumpControlVisibility();
  }
});

// Keyboard navigation: Space (play/pause), Left/Right (seek +-2s / 1 bar), M (mute)
window.addEventListener('keydown', (ev) => {
  if (exportMode || notesDialog?.open) return;
  if (ev.code === 'Space' && document.activeElement?.tagName !== 'BUTTON') {
    ev.preventDefault();
    playBtn.click();
  } else if (ev.code === 'ArrowRight' && document.activeElement !== slider) {
    ev.preventDefault();
    const nextT = clamp(currentFilmTime + 2.0, 0, TOTAL_SEC);
    audio.seek(nextT);
    renderFrameAt(nextT);
    bumpControlVisibility();
  } else if (ev.code === 'ArrowLeft' && document.activeElement !== slider) {
    ev.preventDefault();
    const prevT = clamp(currentFilmTime - 2.0, 0, TOTAL_SEC);
    audio.seek(prevT);
    renderFrameAt(prevT);
    bumpControlVisibility();
  } else if (ev.code === 'KeyM') {
    muteBtn.click();
  }
});

// Main 60fps real-time animation loop (suspended automatically during window.videoExport)
function tick() {
  if (!exportMode && audio.playing && !isScrubbing) {
    const t = audio.getCurrentTime();
    renderFrameAt(t);
    if (!audio.playing) {
      updatePlayButtonUi();
      controlBar.classList.remove('is-idle');
    }
  }
  requestAnimationFrame(tick);
}

function waitNextPaint() {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    requestAnimationFrame(done);
    setTimeout(done, 34);
  });
}

// ============================================================================
// Deterministic Frame-by-Frame Video & Stereo WAV Export Interface (§8)
// ============================================================================
window.videoExport = {
  runs: ['film'],

  async begin(runId = 'film', options = {}) {
    if (runId !== 'film') {
      throw new Error(`Unsupported runId: ${runId}`);
    }
    const fps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
    exportFps = fps;
    exportMode = true;

    audio.pause();
    if (notesDialog?.open) {
      notesDialog.close();
    }
    document.documentElement.dataset.exportMode = 'true';

    renderFrameAt(0);
    await waitNextPaint();

    return {
      frames: Math.round(TOTAL_SEC * exportFps),
    };
  },

  async frame(i) {
    const frameIndex = Math.max(0, Number(i) || 0);
    const t = clamp(frameIndex / exportFps, 0, TOTAL_SEC);
    renderFrameAt(t);
    await waitNextPaint();
  },

  async audio() {
    return audio.exportWavBlob();
  },

  end() {
    exportMode = false;
    delete document.documentElement.dataset.exportMode;
    renderFrameAt(0);
    audio.seek(0);
    updatePlayButtonUi();
    controlBar.classList.remove('is-idle');
  },
};

// Initial mount & autoplay into the short film
renderFrameAt(0);
audio.play(0);
updatePlayButtonUi();
updateMuteButtonUi();
bumpControlVisibility();
requestAnimationFrame(tick);
