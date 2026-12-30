/**
 * Main Entry Point — 《鹈鹕的二十二种画法》
 *
 * Orchestrates:
 * 1) Real-time 60fps SVG Film Playback synchronized tightly to Web Audio clock.
 * 2) Instant deterministic time scrubbing & chapter jumping.
 * 3) Auto-hiding floating cinema controls, interactive Style Bell, Stamp Gallery,
 *    and accessible native <dialog> Director's Notes.
 * 4) Deterministic `window.videoExport` frame-by-frame & stereo WAV export API.
 */

import { SEGMENTS, WORLDS, TOTAL_DURATION, getTimelineState, formatTime } from './core/timeline.js';
import { FilmRenderer } from './core/renderer.js';
import { getStampArtwork } from './core/stamps.js';
import { SoundtrackPlayer } from './audio/player.js';

const svgEl = document.getElementById('stage-svg');
const stageWrap = document.getElementById('stage-wrap');
const controlBar = document.getElementById('control-bar');
const seekSlider = document.getElementById('seek-slider');
const scrubberWrap = document.getElementById('scrubber-wrap');
const segmentTicks = document.getElementById('segment-ticks');
const hoverTip = document.getElementById('hover-tip');
const timeReadout = document.getElementById('time-readout');
const worldIndexEl = document.getElementById('world-index');
const worldNameZhEl = document.getElementById('world-name-zh');
const worldNameEnEl = document.getElementById('world-name-en');
const btnPlay = document.getElementById('btn-play');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnMute = document.getElementById('btn-mute');
const btnBell = document.getElementById('btn-bell');
const btnStamps = document.getElementById('btn-stamps');
const btnNotes = document.getElementById('btn-notes');
const btnAudioHint = document.getElementById('btn-audio-hint');
const dlgStamps = document.getElementById('dlg-stamps');
const dlgNotes = document.getElementById('dlg-notes');
const stampsGrid = document.getElementById('stamps-grid');

const renderer = new FilmRenderer(svgEl);
const audioPlayer = new SoundtrackPlayer();

// Playback State
let currentTime = 0;
let isPlaying = false;
let isExportMode = false;
let exportFps = 60;
let lastFrameWallMs = performance.now();
let rafId = 0;
let isScrubbing = false;
let hideTimer = 0;
let audioUnlocked = false;
let lastActiveSegIdx = -1;

// ============ BUILD TIMELINE TICKS & 22-STAMP COLLECTION GALLERY ============

const tickEls = SEGMENTS.map((seg) => {
  const el = document.createElement('div');
  el.className = 'seg-tick';
  el.style.flex = String(seg.duration);
  el.title = seg.nameZh;
  segmentTicks.appendChild(el);
  return el;
});

const stampTileEls = WORLDS.map((w) => {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'stamp-tile';
  tile.innerHTML = `
    <svg viewBox="-52 -52 104 104" aria-hidden="true">
      <defs>
        <linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FFF2B2"/><stop offset="50%" stop-color="#E5B952"/><stop offset="100%" stop-color="#B88224"/>
        </linearGradient>
        <pattern id="pat-benday-red" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="2.8" fill="#D91E2A" opacity="0.55"/>
        </pattern>
      </defs>
      ${getStampArtwork(w.num)}
    </svg>
    <span class="stamp-tile-num">#${String(w.num).padStart(2, '0')} · ${formatTime(SEGMENTS[w.num].start)}</span>
    <span class="stamp-tile-name">${w.nameZh}</span>
    <span class="stamp-tile-sub">${w.stampLabel}</span>
  `;
  tile.addEventListener('click', () => {
    dlgStamps.close();
    seekTo(SEGMENTS[w.num].start + 0.01, true);
  });
  stampsGrid.appendChild(tile);
  return tile;
});

// Light-dismiss fallback for browsers without native <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of [dlgStamps, dlgNotes]) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

// ============ UI UPDATE & DETERMINISTIC RENDER ============

function updateHud(state) {
  if (!isScrubbing) {
    seekSlider.value = state.t.toFixed(2);
  }
  timeReadout.textContent = `${formatTime(state.t)} / ${formatTime(TOTAL_DURATION)}`;

  if (state.seg.index !== lastActiveSegIdx) {
    lastActiveSegIdx = state.seg.index;
    const seg = state.seg;
    if (seg.type === 'intro') {
      worldIndexEl.textContent = 'PROLOGUE';
    } else if (seg.type === 'outro') {
      worldIndexEl.textContent = 'EPILOGUE';
    } else {
      worldIndexEl.textContent = `${String(seg.num).padStart(2, '0')} / 22`;
    }
    worldNameZhEl.textContent = seg.nameZh;
    worldNameEnEl.textContent = seg.nameEn;

    tickEls.forEach((el, i) => {
      el.classList.toggle('active', i === seg.index);
      el.classList.toggle('passed', i < seg.index);
    });
    stampTileEls.forEach((el, i) => {
      el.classList.toggle('is-current', seg.type === 'world' && seg.worldIndex === i);
    });
  }
}

function renderFrame(t) {
  const state = renderer.render(t, { exportMode: isExportMode });
  if (!isExportMode) {
    updateHud(state);
  }
  return state;
}

// ============ PLAYBACK ENGINE ============

function unlockAudioIfPossible() {
  if (isExportMode) return;
  try {
    const ctx = audioPlayer.ensureContext();
    if (ctx.state === 'running') {
      audioUnlocked = true;
      btnAudioHint.hidden = true;
      if (isPlaying && !audioPlayer.playing) {
        audioPlayer.startAt(currentTime);
      }
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            audioUnlocked = true;
            btnAudioHint.hidden = true;
            if (isPlaying && !audioPlayer.playing) {
              audioPlayer.startAt(currentTime);
            }
          }
        })
        .catch(() => {});
    }
  } catch {
    // Ignore in environments without live audio output
  }
}

function startPlayback(fromUserGesture = false) {
  if (isExportMode) return;
  if (currentTime >= TOTAL_DURATION - 0.05) {
    currentTime = 0;
  }
  isPlaying = true;
  btnPlay.textContent = '⏸ 暂停';
  lastFrameWallMs = performance.now();

  if (fromUserGesture) {
    audioUnlocked = true;
    btnAudioHint.hidden = true;
    audioPlayer.startAt(currentTime);
  } else {
    // Try starting audio immediately; if blocked by autoplay policy, display subtle click-to-unmute pill
    try {
      const ctx = audioPlayer.ensureContext();
      if (ctx.state === 'running') {
        audioUnlocked = true;
        btnAudioHint.hidden = true;
        audioPlayer.startAt(currentTime);
      } else {
        btnAudioHint.hidden = false;
      }
    } catch {
      btnAudioHint.hidden = true;
    }
  }

  scheduleAutoHide(4500);
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tick);
}

function pausePlayback() {
  isPlaying = false;
  btnPlay.textContent = '▶ 播放';
  audioPlayer.pause();
  cancelAnimationFrame(rafId);
  showControls();
}

function togglePlayback() {
  if (isPlaying) {
    pausePlayback();
  } else {
    startPlayback(true);
  }
}

function seekTo(t, resumeIfPlaying = true) {
  currentTime = Math.max(0, Math.min(TOTAL_DURATION, t));
  renderFrame(currentTime);
  if (!isExportMode) showControls();
  if (isPlaying && resumeIfPlaying) {
    lastFrameWallMs = performance.now();
    if (audioUnlocked) {
      audioPlayer.startAt(currentTime);
    }
  }
}

function jumpSegment(delta) {
  const state = getTimelineState(currentTime);
  const nextIdx = Math.max(0, Math.min(SEGMENTS.length - 1, state.seg.index + delta));
  seekTo(SEGMENTS[nextIdx].start + 0.01, true);
}

function tick(nowMs) {
  if (!isPlaying || isExportMode) return;

  if (!isScrubbing) {
    // Lock visual clock gently to Web Audio clock when audio is actively playing!
    if (audioPlayer.playing && audioPlayer.ctx && audioPlayer.ctx.state === 'running') {
      const audioT = audioPlayer.getCurrentFilmTime();
      if (audioT >= 0 && Math.abs(audioT - currentTime) < 1.2) {
        currentTime = audioT;
      } else {
        currentTime += Math.min(0.1, (nowMs - lastFrameWallMs) / 1000);
      }
    } else {
      currentTime += Math.min(0.1, (nowMs - lastFrameWallMs) / 1000);
    }
    lastFrameWallMs = nowMs;

    if (currentTime >= TOTAL_DURATION) {
      currentTime = TOTAL_DURATION;
      renderFrame(currentTime);
      pausePlayback();
      return;
    }
    renderFrame(currentTime);
  }

  rafId = requestAnimationFrame(tick);
}

// ============ AUTO-HIDE CONTROLS ============

function showControls() {
  if (isExportMode) return;
  controlBar.classList.remove('is-hidden');
  clearTimeout(hideTimer);
  if (isPlaying) {
    scheduleAutoHide();
  }
}

function scheduleAutoHide(delayMs = 3000) {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (isPlaying && !isScrubbing && !dlgStamps.open && !dlgNotes.open && !controlBar.matches(':hover')) {
      controlBar.classList.add('is-hidden');
    }
  }, delayMs);
}

document.addEventListener('pointermove', showControls);
document.documentElement.addEventListener('mouseleave', () => {
  if (isPlaying && !isScrubbing && !dlgStamps.open && !dlgNotes.open) {
    controlBar.classList.add('is-hidden');
  }
});

// ============ INTERACTIVE CONTROLS & KEYBOARD SHORTCUTS ============

stageWrap.addEventListener('click', () => {
  if (!audioUnlocked && isPlaying) {
    unlockAudioIfPossible();
  } else {
    togglePlayback();
  }
});

btnAudioHint.addEventListener('click', (e) => {
  e.stopPropagation();
  unlockAudioIfPossible();
});

btnPlay.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePlayback();
});

btnPrev.addEventListener('click', () => jumpSegment(-1));
btnNext.addEventListener('click', () => jumpSegment(1));

btnMute.addEventListener('click', () => {
  unlockAudioIfPossible();
  const nextMuted = !audioPlayer.muted;
  audioPlayer.setMuted(nextMuted);
  btnMute.textContent = nextMuted ? '🔇' : '🔊';
});

function triggerStyleBell() {
  unlockAudioIfPossible();
  const state = getTimelineState(currentTime);
  audioPlayer.ringBell(state.seg.bellType || 'classic');
  renderer.triggerVisualBell(state.seg.accent || '#E5B952');
  if (!isPlaying) {
    renderFrame(currentTime);
  }
}

btnBell.addEventListener('click', triggerStyleBell);
btnStamps.addEventListener('click', () => dlgStamps.showModal());
btnNotes.addEventListener('click', () => dlgNotes.showModal());
dlgStamps.addEventListener('close', showControls);
dlgNotes.addEventListener('close', showControls);

// Scrubber Input & Hover Preview Tooltip
seekSlider.addEventListener('pointerdown', () => {
  isScrubbing = true;
  audioPlayer.pause();
});

seekSlider.addEventListener('input', () => {
  currentTime = parseFloat(seekSlider.value) || 0;
  renderFrame(currentTime);
});

const finishScrub = () => {
  if (!isScrubbing) return;
  isScrubbing = false;
  unlockAudioIfPossible();
  seekTo(parseFloat(seekSlider.value) || 0, true);
};
seekSlider.addEventListener('pointerup', finishScrub);
seekSlider.addEventListener('change', finishScrub);

scrubberWrap.addEventListener('pointermove', (e) => {
  const rect = scrubberWrap.getBoundingClientRect();
  const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const hoverT = frac * TOTAL_DURATION;
  const st = getTimelineState(hoverT);
  hoverTip.textContent = `${formatTime(hoverT)} · ${st.seg.nameZh}`;
  hoverTip.style.left = `${Math.max(8, Math.min(92, frac * 100))}%`;
  hoverTip.classList.add('visible');
});

scrubberWrap.addEventListener('pointerleave', () => {
  hoverTip.classList.remove('visible');
});

document.addEventListener('keydown', (e) => {
  if (isExportMode) return;
  if (dlgStamps.open || dlgNotes.open) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayback();
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault();
    jumpSegment(-1);
  } else if (e.code === 'ArrowRight') {
    e.preventDefault();
    jumpSegment(1);
  } else if (e.key === 'b' || e.key === 'B') {
    triggerStyleBell();
  } else if (e.key === 'm' || e.key === 'M') {
    btnMute.click();
  } else if (e.key === 'g' || e.key === 'G') {
    dlgStamps.showModal();
  }
});

// ============ DETERMINISTIC VIDEO EXPORT API (Section 8 Contract) ============

function waitNextPaint() {
  return new Promise((resolve) => {
    // Force layout settle + wait one compositor frame so SVG rasterization completes
    void svgEl.getBoundingClientRect();
    requestAnimationFrame(() => resolve());
  });
}

window.videoExport = {
  runs: ['film'],

  async begin(runName = 'film', options = {}) {
    if (runName !== 'film') {
      throw new Error(`Unknown export run: ${runName}`);
    }
    pausePlayback();
    if (dlgStamps.open) dlgStamps.close();
    if (dlgNotes.open) dlgNotes.close();

    isExportMode = true;
    exportFps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
    document.body.classList.add('export-mode');

    currentTime = 0;
    renderFrame(0);
    await waitNextPaint();

    return {
      frames: Math.round(TOTAL_DURATION * exportFps),
    };
  },

  async frame(i) {
    const idx = Math.max(0, Number(i) || 0);
    currentTime = Math.min(TOTAL_DURATION, idx / exportFps);
    renderFrame(currentTime);
    await waitNextPaint();
  },

  async audio() {
    return audioPlayer.exportWavBlob();
  },

  end() {
    isExportMode = false;
    document.body.classList.remove('export-mode');
    showControls();
    renderFrame(currentTime);
  },
};

// ============ INITIAL BOOT ============
renderFrame(0);
startPlayback(false);
