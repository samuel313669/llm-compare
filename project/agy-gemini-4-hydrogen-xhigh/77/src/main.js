import {
  WORLDS, INTRO_SEC, WORLD_SEC, TOTAL_DURATION,
  getSceneAt, getWorldStart,
} from './timeline.js';
import { el, buildPostmark } from './svg/defs.js';
import { createSvgRenderer } from './svg/renderer.js';
import { createAudioEngine } from './audio/engine.js';

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function init() {
  const theater = document.getElementById('theater');
  const stage = document.getElementById('stage');
  const playPauseBtn = document.getElementById('play-pause-btn');
  const playIconPath = document.getElementById('play-icon-path');
  const worldTitleEl = document.getElementById('world-title');
  const worldSubEl = document.getElementById('world-sub');
  const slider = document.getElementById('timeline-slider');
  const ticksWrap = document.getElementById('chapter-ticks');
  const timecodeEl = document.getElementById('timecode');
  const bellBtn = document.getElementById('bell-btn');
  const muteBtn = document.getElementById('mute-btn');
  const muteIconPath = document.getElementById('mute-icon-path');
  const openPassportBtn = document.getElementById('open-passport-btn');
  const passportDialog = document.getElementById('passport-dialog');
  const passportGrid = document.getElementById('passport-grid');

  const renderer = createSvgRenderer(stage);
  const audio = createAudioEngine();

  // Build chapter tick indicators along timeline slider
  for (let i = 0; i <= WORLDS.length; i++) {
    const boundary = INTRO_SEC + i * WORLD_SEC;
    const pct = (boundary / TOTAL_DURATION) * 100;
    const tick = document.createElement('span');
    tick.className = 'chapter-tick';
    tick.style.left = `${pct.toFixed(3)}%`;
    ticksWrap.appendChild(tick);
  }

  // Build 22 interactive Passport cards with vector postmark SVGs
  const passportCards = [];
  for (let i = 0; i < WORLDS.length; i++) {
    const w = WORLDS[i];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'passport-card';
    card.dataset.worldIndex = String(i);

    const slot = document.createElement('div');
    slot.className = 'passport-stamp-slot';
    const miniSvg = el('svg', { viewBox: '-48 -48 96 96', 'aria-hidden': 'true' });
    miniSvg.appendChild(buildPostmark(i, 1));
    slot.appendChild(miniSvg);

    const meta = document.createElement('div');
    meta.className = 'passport-meta';
    const name = document.createElement('div');
    name.className = 'passport-name';
    name.textContent = `${w.num} ${w.zh}`;
    const en = document.createElement('div');
    en.className = 'passport-en';
    en.textContent = w.en;
    meta.append(name, en);

    card.append(slot, meta);
    card.addEventListener('click', () => {
      jumpAndPlay(getWorldStart(i));
      passportDialog.close();
    });
    passportGrid.appendChild(card);
    passportCards.push(card);
  }

  for (const btn of passportDialog.querySelectorAll('[data-jump-time]')) {
    btn.addEventListener('click', () => {
      const target = Number(btn.getAttribute('data-jump-time') || '0');
      jumpAndPlay(target);
      passportDialog.close();
    });
  }

  // Playback State Machine
  let isPlaying = true;
  let isScrubbing = false;
  let exportMode = false;
  let exportFps = 60;
  let currentTime = 0;
  let lastWallMs = performance.now();
  let bellPulse = 0;
  let idleTimer = null;

  const PLAY_D = 'M8 5v14l11-7z';
  const PAUSE_D = 'M6 5h4v14H6zm8 0h4v14h-4z';
  const VOL_ON_D = 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z';
  const VOL_OFF_D = 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z';

  let lastHudKey = '';
  let lastClockText = '';
  let lastPlayingState = null;

  function syncHud(sceneInfo) {
    if (lastHudKey !== sceneInfo.key) {
      lastHudKey = sceneInfo.key;
      worldTitleEl.textContent = sceneInfo.titleZh;
      worldSubEl.textContent = sceneInfo.titleEn;
    }
    if (!isScrubbing) {
      slider.value = currentTime.toFixed(2);
    }
    const clockText = `${formatClock(currentTime)} / ${formatClock(TOTAL_DURATION)}`;
    if (lastClockText !== clockText) {
      lastClockText = clockText;
      timecodeEl.textContent = clockText;
      slider.setAttribute('aria-valuetext', `${sceneInfo.titleZh} ${clockText}`);
      for (let i = 0; i < passportCards.length; i++) {
        const card = passportCards[i];
        card.classList.toggle('visited', currentTime >= getWorldStart(i));
        card.classList.toggle('current', sceneInfo.worldIndex === i);
      }
    }

    if (lastPlayingState !== isPlaying) {
      lastPlayingState = isPlaying;
      playIconPath.setAttribute('d', isPlaying ? PAUSE_D : PLAY_D);
      playPauseBtn.setAttribute('aria-pressed', String(isPlaying));
    }
  }

  function renderFrameNow(t) {
    currentTime = Math.max(0, Math.min(TOTAL_DURATION, t));
    renderer.setBellPulse(bellPulse);
    const info = renderer.renderAtTime(currentTime, { exportMode });
    if (!exportMode) {
      syncHud(info);
    }
    return info;
  }

  let audioUnlocked = false;
  function ensureAudioUnlocked() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    if (isPlaying && !exportMode) {
      audio.play(currentTime);
    }
  }

  function startPlayback() {
    if (exportMode) return;
    isPlaying = true;
    audioUnlocked = true;
    if (currentTime >= TOTAL_DURATION - 0.05) {
      currentTime = 0;
    }
    lastWallMs = performance.now();
    audio.play(currentTime);
    syncHud(getSceneAt(currentTime));
    wakeChrome();
  }

  function pausePlayback() {
    isPlaying = false;
    audio.pause(currentTime);
    syncHud(getSceneAt(currentTime));
    wakeChrome(false);
  }

  function togglePlay() {
    if (isPlaying) {
      pausePlayback();
    } else {
      startPlayback();
    }
  }

  function jumpAndPlay(t) {
    currentTime = Math.max(0, Math.min(TOTAL_DURATION, t));
    lastWallMs = performance.now();
    audioUnlocked = true;
    audio.seek(currentTime);
    if (!isPlaying) {
      isPlaying = true;
      audio.play(currentTime);
    }
    renderFrameNow(currentTime);
    wakeChrome();
  }

  function seekTo(t) {
    currentTime = Math.max(0, Math.min(TOTAL_DURATION, t));
    lastWallMs = performance.now();
    if (audioUnlocked) {
      audio.seek(currentTime);
    }
    renderFrameNow(currentTime);
  }

  function triggerBellEasterEgg() {
    if (exportMode) return;
    audioUnlocked = true;
    bellPulse = 1.0;
    audio.triggerInteractiveBell();
    renderFrameNow(currentTime);
    wakeChrome();
  }

  // Auto-hide controls when mouse leaves or rests idle while playing
  function wakeChrome(autoHide = true) {
    if (exportMode) return;
    theater.classList.remove('chrome-hidden');
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (autoHide && isPlaying && !isScrubbing && !passportDialog.open) {
      idleTimer = setTimeout(() => {
        if (isPlaying && !isScrubbing && !passportDialog.open) {
          theater.classList.add('chrome-hidden');
        }
      }, 4000);
    }
  }

  theater.addEventListener('mousemove', () => wakeChrome(true));
  theater.addEventListener('mouseleave', () => {
    if (isPlaying && !isScrubbing && !passportDialog.open) {
      theater.classList.add('chrome-hidden');
    }
  });

  // Unlock Web Audio cleanly on first pointer interaction
  stage.addEventListener('click', () => {
    if (exportMode) return;
    if (!audioUnlocked) {
      ensureAudioUnlocked();
    } else if (isPlaying) {
      audio.play(currentTime);
    } else {
      startPlayback();
    }
  });

  playPauseBtn.addEventListener('click', togglePlay);
  bellBtn.addEventListener('click', triggerBellEasterEgg);

  muteBtn.addEventListener('click', () => {
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    muteIconPath.setAttribute('d', nextMuted ? VOL_OFF_D : VOL_ON_D);
    muteBtn.setAttribute('aria-pressed', String(nextMuted));
  });

  openPassportBtn.addEventListener('click', () => {
    wakeChrome(false);
    passportDialog.showModal();
  });

  passportDialog.addEventListener('close', () => {
    wakeChrome(true);
  });

  slider.addEventListener('pointerdown', () => {
    isScrubbing = true;
    wakeChrome(false);
  });

  slider.addEventListener('input', () => {
    seekTo(Number(slider.value));
  });

  slider.addEventListener('change', () => {
    isScrubbing = false;
    seekTo(Number(slider.value));
    wakeChrome(true);
  });

  window.addEventListener('pointerup', () => {
    if (isScrubbing) {
      isScrubbing = false;
      wakeChrome(true);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (exportMode) return;
    if (e.key === ' ' && document.activeElement !== slider && !passportDialog.open) {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekTo(currentTime - 2);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekTo(currentTime + 2);
    } else if (e.key === 'b' || e.key === 'B') {
      triggerBellEasterEgg();
    } else if (e.key === 'm' || e.key === 'M') {
      muteBtn.click();
    } else if (e.key === 'i' || e.key === 'I') {
      if (passportDialog.open) passportDialog.close();
      else openPassportBtn.click();
    }
  });

  // Main deterministic rAF playback loop
  function frameLoop(nowMs) {
    const dt = Math.min(0.1, Math.max(0, (nowMs - lastWallMs) / 1000));
    lastWallMs = nowMs;

    if (bellPulse > 0) {
      bellPulse = Math.max(0, bellPulse - dt * 1.65);
    }

    if (!exportMode && isPlaying && !isScrubbing) {
      currentTime += dt;
      if (currentTime >= TOTAL_DURATION) {
        currentTime = TOTAL_DURATION;
        isPlaying = false;
        audio.pause(TOTAL_DURATION);
        wakeChrome(false);
      }
      renderFrameNow(currentTime);
    } else if (!exportMode && bellPulse > 0) {
      renderFrameNow(currentTime);
    }

    requestAnimationFrame(frameLoop);
  }

  // Initial render at t = 0 & start visual playback immediately (audio unlocks cleanly on interaction)
  renderFrameNow(0);
  if (navigator.userActivation?.hasBeenActive) {
    ensureAudioUnlocked();
  }
  wakeChrome(true);
  requestAnimationFrame(frameLoop);

  // =========================================================================
  // Section 8: window.videoExport Frame-by-Frame & Audio Export Interface
  // =========================================================================
  window.videoExport = {
    runs: ['film'],

    async begin(run = 'film', options = {}) {
      if (run !== 'film') {
        throw new Error(`Unknown videoExport run: ${run}`);
      }
      const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;
      exportMode = true;
      exportFps = fps;
      isPlaying = false;
      bellPulse = 0;
      audio.pause(0);
      if (passportDialog.open) {
        passportDialog.close();
      }
      document.body.classList.add('is-exporting');
      theater.classList.add('chrome-hidden');

      renderFrameNow(0);
      await nextPaint();
      return {
        frames: Math.round(TOTAL_DURATION * fps),
      };
    },

    async frame(i) {
      if (!exportMode) {
        throw new Error('videoExport.frame(i) called before begin()');
      }
      const t = Math.max(0, Math.min(TOTAL_DURATION, i / exportFps));
      renderFrameNow(t);
      stage.getBoundingClientRect();
      await nextPaint();
    },

    async audio() {
      return audio.exportWavBlob();
    },

    end() {
      exportMode = false;
      document.body.classList.remove('is-exporting');
      theater.classList.remove('chrome-hidden');
      isPlaying = false;
      currentTime = 0;
      audio.pause(0);
      renderFrameNow(0);
      wakeChrome(false);
    },
  };
}

init();
