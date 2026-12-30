/**
 * Atelier No. 7 · 3D 互动黑胶唱片机
 * Application orchestrator connecting 3D scene, turntable hardware, Web Audio engine,
 * raycasted physical controls, drag-and-drop local audio, and minimal glassmorphic HUD.
 */

import * as THREE from 'three';
import { VINYL_EDITIONS } from './textures.js';
import { BUILT_IN_TRACKS, VinylAudioEngine } from './audio.js';
import { createTurntable } from './turntable.js';
import { createScene } from './scene.js';

const INITIAL_VOLUME = 0.72;
const INITIAL_CRACKLE = 0.48;

const ARM_STATE_LABELS = {
  PARKED: '已归位',
  LIFTING_FROM_REST: '抬臂中',
  MOVING_TO_GROOVE: '寻轨中',
  LOWERING_TO_GROOVE: '落针中',
  PLAYING: '播放中',
  LIFTING_TO_PARK: '抬臂中',
  RETURNING_TO_REST: '归位中',
  LOWERING_TO_REST: '落座中',
};

const CONTROL_TOOLTIPS = {
  power: '点击拨动电源 / 播放拨杆',
  rpm: '点击切换 33⅓ / 45 RPM 转速',
  volume: '上下拖拽或滚轮旋转调节音量',
};

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function initApp() {
  const container = document.getElementById('canvas-container');
  const dom = {
    statusLed: document.getElementById('status-led'),
    rpmBadge: document.getElementById('hud-rpm-badge'),
    stateBadge: document.getElementById('hud-state-badge'),
    trackTitle: document.getElementById('hud-track-title'),
    trackArtist: document.getElementById('hud-track-artist'),
    timeReadout: document.getElementById('hud-time-readout'),
    progressFill: document.getElementById('hud-progress-fill'),
    btnResetView: document.getElementById('btn-reset-view'),
    hoverTooltip: document.getElementById('hover-tooltip'),
    toast: document.getElementById('toast'),
    btnPlay: document.getElementById('btn-play'),
    iconPlay: document.getElementById('icon-play'),
    iconPause: document.getElementById('icon-pause'),
    btnPlayLabel: document.getElementById('btn-play-label'),
    swatchBtns: Array.from(document.querySelectorAll('.swatch-btn')),
    btnRpm: document.getElementById('btn-rpm'),
    rpmOpts: Array.from(document.querySelectorAll('.rpm-opt')),
    sliderVolume: document.getElementById('slider-volume'),
    btnCrackle: document.getElementById('btn-crackle'),
    sliderCrackle: document.getElementById('slider-crackle'),
    fileInput: document.getElementById('file-input'),
    btnImport: document.getElementById('btn-import'),
    btnEjectLocal: document.getElementById('btn-eject-local'),
    dropOverlay: document.getElementById('drop-overlay'),
  };

  // --- Toast Helper ---
  let toastTimer = null;
  function showToast(msg, durationMs = 2600) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('visible');
    }, durationMs);
  }

  // --- Core Subsystems ---
  const sceneCtrl = createScene(container);
  const turntable = createTurntable();
  sceneCtrl.scene.add(turntable.root);

  let desiredPlaying = false;
  let currentEdition = 'classic';
  let currentRpm = 33;
  let currentVolume = INITIAL_VOLUME;
  let crackleEnabled = true;
  let crackleLevel = INITIAL_CRACKLE;
  let lastCustomLabel = null;
  let lastHudSyncAt = 0;

  const audio = new VinylAudioEngine({
    onEnded: () => {
      const aState = audio.getState();
      desiredPlaying = false;
      audio.setStylusOnRecord(false, true);
      turntable.setPlaying(false);
      syncHud(true);
      showToast(`「${aState.trackTitle}」已播完，唱臂自动归位`);
    },
    onProgress: () => {
      // Progress synced inside rAF for silky smooth tracking
    },
    onStateChange: () => {
      syncHud(true);
    },
  });

  // Initialize synchronized defaults
  audio.loadBuiltInTrack(currentEdition);
  audio.setVolume(currentVolume);
  audio.setCrackleEnabled(crackleEnabled);
  audio.setCrackleLevel(crackleLevel);
  audio.setRpm(currentRpm);
  audio.setStylusOnRecord(false, false);

  turntable.setVolume(currentVolume);
  turntable.setRpm(currentRpm);
  turntable.setEdition(currentEdition, true);

  // Sync physical tonearm touchdown & parking events directly to audio engine
  turntable.setCallbacks({
    onStylusDown: () => {
      if (!desiredPlaying) return;
      audio.playSwitchClickSfx('needleDrop');
      audio.setStylusOnRecord(true, true);
      audio.play();
      syncHud(true);
    },
    onStylusLift: () => {
      audio.playSwitchClickSfx('needleLift');
      audio.setStylusOnRecord(false, true);
      syncHud(true);
    },
    onArmParked: () => {
      if (!desiredPlaying) {
        audio.setStylusOnRecord(false, false);
      }
      syncHud(true);
    },
  });

  // --- Unified State Actions ---
  function togglePlayback(forceState = null) {
    const next = forceState === null ? !desiredPlaying : Boolean(forceState);
    if (next === desiredPlaying) return;

    audio.ensureContext();
    audio.playSwitchClickSfx('toggle');
    desiredPlaying = next;

    if (desiredPlaying) {
      const aState = audio.getState();
      if (aState.progress >= 0.995 && !aState.isPlaying) {
        audio.seek(0);
        turntable.setProgress(0);
      }
      // Subtle ambient groove hush while arm travels over spinning platter
      audio.setStylusOnRecord(false, true);
      turntable.setPlaying(true);
    } else {
      audio.pause();
      audio.setStylusOnRecord(false, true);
      turntable.setPlaying(false);
    }
    syncHud(true);
  }

  function setRpm(nextRpm) {
    const target = Number(nextRpm) === 45 ? 45 : 33;
    if (target === currentRpm) return;
    currentRpm = target;
    audio.ensureContext();
    audio.playSwitchClickSfx('rpm');
    audio.setRpm(currentRpm);
    turntable.setRpm(currentRpm);
    syncHud(true);
    showToast(`转速已切换至 ${currentRpm === 45 ? '45' : '33⅓'} RPM${currentRpm === 45 ? '（音调/倍速 +35%）' : '（标准转速）'}`, 2000);
  }

  function setVolume(v) {
    const clamped = THREE.MathUtils.clamp(Number(v) || 0, 0, 1);
    currentVolume = clamped;
    audio.setVolume(clamped);
    turntable.setVolume(clamped);
    dom.sliderVolume.value = String(Math.round(clamped * 100));
  }

  function setCrackle(enabled, level = crackleLevel) {
    crackleEnabled = Boolean(enabled);
    crackleLevel = THREE.MathUtils.clamp(Number(level) || 0, 0, 1);
    audio.setCrackleEnabled(crackleEnabled);
    audio.setCrackleLevel(crackleLevel);
    dom.btnCrackle.classList.toggle('active', crackleEnabled);
    dom.btnCrackle.setAttribute('aria-pressed', String(crackleEnabled));
    dom.sliderCrackle.value = String(Math.round(crackleLevel * 100));
  }

  function switchEdition(editionId) {
    if (!VINYL_EDITIONS[editionId]) return;
    const ed = VINYL_EDITIONS[editionId];
    const aState = audio.getState();

    audio.ensureContext();
    audio.playSwitchClickSfx('toggle');
    currentEdition = editionId;

    if (aState.isLocal) {
      // Keep user's local audio playing/loaded, just swap vinyl disc pressing color & keep custom label
      turntable.setEdition(editionId, false);
      showToast(`已换上${ed.nameZh}（保留本地曲目）`);
    } else {
      const wasPlaying = desiredPlaying;
      audio.loadBuiltInTrack(editionId);
      turntable.setCustomLabel(null, true);
      turntable.setEdition(editionId, false);
      turntable.setProgress(0);
      if (wasPlaying) {
        audio.seek(0);
        // Smooth restart once swapped onto the turntable if needle already down
        if (turntable.getState().armState === 'PLAYING') {
          audio.play();
        }
      }
      showToast(`已切换：${ed.nameZh} · ${BUILT_IN_TRACKS[editionId].title}`);
    }
    syncHud(true);
  }

  async function importLocalAudioFile(file) {
    if (!file) return;
    try {
      audio.ensureContext();
      showToast(`正在解码「${file.name}」...`, 4000);
      const wasPlaying = desiredPlaying;
      if (wasPlaying) {
        audio.pause();
      }
      await audio.decodeAndLoadFile(file);
      const st = audio.getState();
      lastCustomLabel = { title: st.trackTitle, subtitle: 'LOCAL PRESSING' };
      turntable.setCustomLabel(lastCustomLabel, false);
      turntable.setProgress(0);
      dom.btnEjectLocal.hidden = false;

      if (!desiredPlaying) {
        desiredPlaying = true;
        audio.setStylusOnRecord(false, true);
        turntable.setPlaying(true);
      } else if (turntable.getState().armState === 'PLAYING') {
        audio.setStylusOnRecord(true, true);
        audio.play();
      }
      syncHud(true);
      showToast(`已放入本地唱片：「${st.trackTitle}」`);
    } catch (err) {
      showToast(err?.message || '音频导入失败，请选择有效的 .mp3 / .wav 文件', 3600);
    }
  }

  function ejectLocalTrack() {
    lastCustomLabel = null;
    const wasPlaying = desiredPlaying;
    audio.ejectLocal(currentEdition);
    turntable.setCustomLabel(null, false);
    turntable.setProgress(0);
    dom.btnEjectLocal.hidden = true;
    if (wasPlaying && turntable.getState().armState === 'PLAYING') {
      audio.play();
    }
    syncHud(true);
    showToast(`已切回内置黑胶：${BUILT_IN_TRACKS[currentEdition].title}`);
  }

  // --- HUD Synchronization ---
  function syncHud(force = false) {
    const now = performance.now();
    if (!force && now - lastHudSyncAt < 80) return;
    lastHudSyncAt = now;

    const aState = audio.getState();
    const tState = turntable.getState();
    const ed = VINYL_EDITIONS[currentEdition] || VINYL_EDITIONS.classic;

    dom.statusLed.classList.toggle('playing', desiredPlaying);
    dom.rpmBadge.textContent = currentRpm === 45 ? '45 RPM' : '33⅓ RPM';
    dom.stateBadge.textContent = ARM_STATE_LABELS[tState.armState] || '待机';

    dom.trackTitle.textContent = aState.trackTitle;
    dom.trackArtist.textContent = aState.isLocal
      ? `本地唱片 · ${ed.nameZh}`
      : `${aState.artist} · ${ed.nameZh}`;
    dom.timeReadout.textContent = `${formatTime(aState.currentTime)} / ${formatTime(aState.duration)}`;
    dom.progressFill.style.width = `${(aState.progress * 100).toFixed(2)}%`;

    dom.iconPlay.toggleAttribute('hidden', desiredPlaying);
    dom.iconPause.toggleAttribute('hidden', !desiredPlaying);
    dom.btnPlayLabel.textContent = desiredPlaying ? '暂停' : '播放';

    dom.swatchBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.edition === currentEdition);
    });
    dom.rpmOpts.forEach((opt) => {
      opt.classList.toggle('active', Number(opt.dataset.rpm) === currentRpm);
    });
    dom.btnEjectLocal.hidden = !aState.isLocal;
  }

  // --- Raycasting for Physical 3D Controls ---
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let hoveredControl = null;
  let draggingVolume = false;
  let dragStartY = 0;
  let dragStartVol = currentVolume;
  let pointerDownPos = null;
  let downHitControl = null;

  function updatePointerNdc(e) {
    const rect = container.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function hitTestControls(e) {
    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, sceneCtrl.camera);
    const hits = raycaster.intersectObjects(turntable.interactiveObjects, false);
    return hits.length > 0 ? hits[0].object.userData.controlId || null : null;
  }

  function setHoverUI(controlId) {
    if (controlId === hoveredControl) return;
    hoveredControl = controlId;
    turntable.setHoveredControl(controlId);
    container.classList.toggle('cursor-pointer', controlId === 'power' || controlId === 'rpm');
    container.classList.toggle('cursor-ns', controlId === 'volume');
    if (controlId && CONTROL_TOOLTIPS[controlId]) {
      dom.hoverTooltip.textContent = CONTROL_TOOLTIPS[controlId];
      dom.hoverTooltip.classList.add('visible');
    } else {
      dom.hoverTooltip.classList.remove('visible');
    }
  }

  const domCanvas = sceneCtrl.renderer.domElement;

  domCanvas.addEventListener('pointermove', (e) => {
    if (draggingVolume) {
      const dy = dragStartY - e.clientY;
      const nextVol = THREE.MathUtils.clamp(dragStartVol + dy * 0.0055, 0, 1);
      setVolume(nextVol);
      dom.hoverTooltip.textContent = `音量 ${Math.round(nextVol * 100)}%`;
      dom.hoverTooltip.classList.add('visible');
      return;
    }
    const ctrl = hitTestControls(e);
    setHoverUI(ctrl);
  });

  domCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const ctrl = hitTestControls(e);
    pointerDownPos = { x: e.clientX, y: e.clientY };
    downHitControl = ctrl;

    if (ctrl === 'volume') {
      draggingVolume = true;
      dragStartY = e.clientY;
      dragStartVol = currentVolume;
      sceneCtrl.controls.enabled = false;
      audio.ensureContext();
      domCanvas.setPointerCapture?.(e.pointerId);
      setHoverUI('volume');
    }
  });

  domCanvas.addEventListener('pointerup', (e) => {
    if (draggingVolume) {
      draggingVolume = false;
      sceneCtrl.controls.enabled = true;
      domCanvas.releasePointerCapture?.(e.pointerId);
      return;
    }
    if (!pointerDownPos || !downHitControl) {
      pointerDownPos = null;
      downHitControl = null;
      return;
    }
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    const ctrl = downHitControl;
    pointerDownPos = null;
    downHitControl = null;

    if (dist < 7) {
      if (ctrl === 'power') {
        togglePlayback();
      } else if (ctrl === 'rpm') {
        setRpm(currentRpm === 33 ? 45 : 33);
      }
    }
  });

  domCanvas.addEventListener('pointerleave', () => {
    if (!draggingVolume) setHoverUI(null);
  });

  // Allow smooth mouse-wheel tuning directly when hovering the 3D volume knob
  domCanvas.addEventListener('wheel', (e) => {
    const ctrl = hitTestControls(e);
    if (ctrl === 'volume') {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY < 0 ? 0.04 : -0.04;
      setVolume(currentVolume + step);
      audio.ensureContext();
      dom.hoverTooltip.textContent = `音量 ${Math.round(currentVolume * 100)}%`;
      dom.hoverTooltip.classList.add('visible');
    }
  }, { passive: false, capture: true });

  // --- HUD Event Bindings ---
  dom.btnPlay.addEventListener('click', () => togglePlayback());
  dom.btnRpm.addEventListener('click', () => setRpm(currentRpm === 33 ? 45 : 33));
  dom.btnResetView.addEventListener('click', () => sceneCtrl.resetCamera(false));

  dom.swatchBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchEdition(btn.dataset.edition));
  });

  dom.sliderVolume.addEventListener('input', (e) => {
    audio.ensureContext();
    setVolume(Number(e.target.value) / 100);
  });

  dom.btnCrackle.addEventListener('click', () => {
    audio.ensureContext();
    audio.playSwitchClickSfx('toggle');
    setCrackle(!crackleEnabled, crackleLevel);
  });

  dom.sliderCrackle.addEventListener('input', (e) => {
    audio.ensureContext();
    const lv = Number(e.target.value) / 100;
    setCrackle(lv > 0.005 ? true : crackleEnabled, lv);
  });

  dom.btnImport.addEventListener('click', () => {
    dom.fileInput.value = '';
    dom.fileInput.click();
  });

  dom.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) importLocalAudioFile(file);
  });

  dom.btnEjectLocal.addEventListener('click', ejectLocalTrack);

  // Drag & Drop audio file anywhere onto window
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepth++;
      dom.dropOverlay.classList.add('visible');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dom.dropOverlay.classList.remove('visible');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dom.dropOverlay.classList.remove('visible');
    const file = e.dataTransfer?.files?.[0];
    if (file) importLocalAudioFile(file);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlayback();
    } else if (e.key === 'r' || e.key === 'R') {
      sceneCtrl.resetCamera(false);
    } else if (e.key === 's' || e.key === 'S') {
      setRpm(currentRpm === 33 ? 45 : 33);
    } else if (e.key === '1') {
      switchEdition('classic');
    } else if (e.key === '2') {
      switchEdition('amber');
    } else if (e.key === '3') {
      switchEdition('cream');
    }
  });

  // --- Main Render Loop ---
  let rafId = null;
  let lastTime = performance.now();
  let elapsed = 0;

  function stepFrame(dt, renderNow = true) {
    elapsed += dt;
    audio.update(dt);
    const aState = audio.getState();
    if (turntable.getState().armState === 'PLAYING') {
      turntable.setProgress(aState.progress);
    }
    turntable.update(dt, elapsed);
    sceneCtrl.update(dt, elapsed, renderNow);
    syncHud(false);
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
    lastTime = now;
    stepFrame(dt, true);
  }

  syncHud(true);
  rafId = requestAnimationFrame(animate);

  // Clean diagnostic handle (read-only state snapshot + deterministic step helper for tests)
  window.__TURNTABLE_APP__ = {
    getState: () => ({
      desiredPlaying,
      edition: currentEdition,
      rpm: currentRpm,
      volume: currentVolume,
      crackleEnabled,
      crackleLevel,
      turntable: turntable.getState(),
      audio: audio.getState(),
      cameraPos: sceneCtrl.camera.position.toArray(),
      cameraTarget: sceneCtrl.controls.target.toArray(),
    }),
    getControlScreenPos: (controlId) => {
      const target = turntable.interactiveObjects.find((m) => m.userData.controlId === controlId);
      if (!target) return null;
      const wp = new THREE.Vector3();
      target.getWorldPosition(wp);
      wp.project(sceneCtrl.camera);
      const rect = container.getBoundingClientRect();
      return {
        x: rect.left + (wp.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-wp.y * 0.5 + 0.5) * rect.height,
      };
    },
    stepTicks: (count, dt = 1 / 30) => {
      for (let i = 0; i < count; i++) stepFrame(dt, false);
      sceneCtrl.renderer.render(sceneCtrl.scene, sceneCtrl.camera);
      syncHud(true);
      return window.__TURNTABLE_APP__.getState();
    },
    seekAudio: (p) => {
      audio.seek(p);
      turntable.setProgress(p);
      syncHud(true);
    },
    setPresetView: (name, immediate = true) => {
      sceneCtrl.setPresetView(name, immediate);
      sceneCtrl.renderer.render(sceneCtrl.scene, sceneCtrl.camera);
    },
    stopRaf: () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    startRaf: () => {
      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
