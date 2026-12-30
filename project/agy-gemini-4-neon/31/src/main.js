import * as THREE from 'three';
import { DIMENSIONS, CAMERA_PRESETS, VINYL_EDITIONS, BUILTIN_TRACKS, RPM_MODES } from './config.js';
import { TextureFactory } from './textures.js';
import { VinylAudioEngine } from './audioEngine.js';
import { TurntableRig } from './turntableModel.js';
import { SceneController } from './scene.js';
import { HardwareInteractor } from './interaction.js';
import { TurntableUI } from './ui.js';

function _appFormatDuration(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/**
 * Full Application Orchestrator:
 * Wires 3D Scene, Procedural Textures, Hardware Model & Tonearm Kinematics,
 * Web Audio Engine, 3D Physical Hardware Raycasting, and Bidirectional Vintage HUD.
 */
function initApp() {
  const container = document.getElementById('scene-container');
  const tempProbe = document.createElement('canvas');
  const gl = tempProbe.getContext('webgl2') || tempProbe.getContext('webgl');
  const maxAniso = gl ? Math.min(8, gl.getParameter(0x84ff) || 4) : 4;

  const textureFactory = new TextureFactory(maxAniso);
  const sceneController = new SceneController(container, textureFactory);

  let pendingStartProgress = null;
  let customLocalLabel = null;

  const audioEngine = new VinylAudioEngine({
    onEnded: () => {
      turntableRig.requestPause();
      syncAllUI();
    },
    onStateChange: () => {
      syncAllUI();
    },
  });

  // Match initial default HUD volume & crackle settings cleanly
  audioEngine.setVolume(0.75);
  audioEngine.setCrackleEnabled(true);
  audioEngine.setCrackleVolume(0.45);

  const turntableRig = new TurntableRig(textureFactory, {
    onStylusLanded: (landedProgress) => {
      audioEngine.playNeedleDrop();
      const targetProg =
        pendingStartProgress !== null
          ? pendingStartProgress
          : typeof landedProgress === 'number'
            ? landedProgress
            : null;
      pendingStartProgress = null;
      audioEngine.play(targetProg).catch(() => {});
      syncAllUI();
    },
    onStylusLifted: (reason) => {
      audioEngine.playNeedleLift();
      if (reason === 'pause') {
        audioEngine.pause();
      } else if (reason === 'seek') {
        audioEngine.pause();
      }
      syncAllUI();
    },
    onParked: () => {
      syncAllUI();
    },
  });

  turntableRig.setVolume(0.75);
  turntableRig.setRpm(33);
  sceneController.add(turntableRig.root);

  function buildUnifiedState() {
    const a = audioEngine.getState();
    const k = turntableRig.getKinematicsState();
    return {
      isPlaying: a.isPlaying,
      isPowered: k.isPowered,
      armState: k.armState,
      sourceType: a.sourceType,
      currentTrackIndex: a.currentTrackIndex,
      trackTitle: a.trackTitle,
      trackSubtitle: a.trackSubtitle,
      hasLocalFile: Boolean(audioEngine.localBuffer),
      localTitle: audioEngine.localTitle || '',
      localDuration: audioEngine.localBuffer ? audioEngine.localBuffer.duration : 0,
      rpm: a.rpm,
      rateMultiplier: a.rateMultiplier,
      volume: a.volume,
      crackleEnabled: a.crackleEnabled,
      crackleVolume: a.crackleVolume,
      currentTime: a.currentTime,
      duration: a.duration,
      progress: a.progress,
      editionId: k.editionId,
      activeCamera: sceneController.getActivePreset(),
    };
  }

  function syncAllUI() {
    if (ui) {
      ui.sync(buildUnifiedState());
    }
  }

  function togglePlay() {
    audioEngine.ensureContext().catch(() => {});
    audioEngine.playSwitchClick();
    if (turntableRig.isPowered) {
      turntableRig.requestPause();
    } else {
      const currentProg = audioEngine.getProgress();
      const startProg = currentProg >= 0.99 ? 0 : currentProg;
      pendingStartProgress = startProg;
      turntableRig.requestPlay(startProg);
    }
    syncAllUI();
  }

  function setRpm(rpm) {
    const normalized = Number(rpm) === 45 ? 45 : 33;
    if (audioEngine.rpm === normalized) return;
    audioEngine.ensureContext().catch(() => {});
    audioEngine.playSwitchClick();
    audioEngine.setRpm(normalized);
    turntableRig.setRpm(normalized);
    syncAllUI();
  }

  function toggleRpm() {
    setRpm(audioEngine.rpm === 33 ? 45 : 33);
  }

  function setVolume(vol01) {
    const clamped = Math.max(0, Math.min(1, Number(vol01) || 0));
    audioEngine.setVolume(clamped);
    turntableRig.setVolume(clamped);
    syncAllUI();
  }

  function seekToProgress(progress01) {
    const clamped = Math.max(0, Math.min(0.995, Number(progress01) || 0));
    audioEngine.ensureContext().catch(() => {});
    pendingStartProgress = clamped;
    if (turntableRig.isPowered) {
      turntableRig.requestSeek(clamped);
    } else {
      audioEngine.seek(clamped);
      turntableRig.requestPlay(clamped);
    }
    syncAllUI();
  }

  function selectBuiltinTrack(index) {
    const track = BUILTIN_TRACKS[index] || BUILTIN_TRACKS[0];
    audioEngine.ensureContext().catch(() => {});
    const wasPowered = turntableRig.isPowered;
    audioEngine.selectBuiltinTrack(index);
    customLocalLabel = null;

    if (track.defaultEdition && track.defaultEdition !== turntableRig.editionId) {
      turntableRig.setVinylEdition(track.defaultEdition, null);
    } else {
      turntableRig.updateRecordLabel(null);
    }

    if (wasPowered) {
      pendingStartProgress = 0;
      turntableRig.requestSeek(0);
    }
    syncAllUI();
  }

  function selectLocalTrack() {
    if (!audioEngine.localBuffer) return;
    audioEngine.ensureContext().catch(() => {});
    const wasPowered = turntableRig.isPowered;
    audioEngine.selectLocalTrack();
    if (customLocalLabel) {
      turntableRig.updateRecordLabel(customLocalLabel);
    }
    if (wasPowered) {
      pendingStartProgress = 0;
      turntableRig.requestSeek(0);
    }
    syncAllUI();
  }

  async function loadLocalFile(file) {
    const meta = await audioEngine.loadLocalFile(file);
    customLocalLabel = {
      albumTitle: meta.title.toUpperCase(),
      artist: 'LOCAL VINYL PRESSING',
      catalog: 'CUSTOM · STEREO',
      bpmText: `${_appFormatDuration(meta.duration)} · LOCAL AUDIO`,
      side: 'SIDE A',
    };
    turntableRig.updateRecordLabel(customLocalLabel);
    pendingStartProgress = 0;
    turntableRig.requestPlay(0);
    syncAllUI();
    return meta;
  }

  function selectEdition(editionId) {
    const override = audioEngine.sourceType === 'local' ? customLocalLabel : null;
    turntableRig.setVinylEdition(editionId, override);
    syncAllUI();
  }

  function toggleCrackle() {
    audioEngine.ensureContext().catch(() => {});
    audioEngine.setCrackleEnabled(!audioEngine.crackleEnabled);
    syncAllUI();
  }

  function setCrackleVolume(v) {
    audioEngine.setCrackleVolume(v);
    syncAllUI();
  }

  function selectCamera(presetKey) {
    sceneController.setCameraPreset(presetKey);
    syncAllUI();
  }

  const interactor = new HardwareInteractor(sceneController, turntableRig, {
    onTogglePower: togglePlay,
    onToggleRpm: toggleRpm,
    onChangeVolume: setVolume,
    onClickGroove: seekToProgress,
    getStatusSnapshot: () => ({
      isPlaying: turntableRig.isPowered,
      rpm: audioEngine.rpm,
      volume: audioEngine.volume,
    }),
  });

  const ui = new TurntableUI({
    onTogglePlay: togglePlay,
    onSeek: seekToProgress,
    onSelectBuiltinTrack: selectBuiltinTrack,
    onSelectLocalTrack: selectLocalTrack,
    onLoadLocalFile: loadLocalFile,
    onSelectRpm: setRpm,
    onChangeVolume: setVolume,
    onToggleCrackle: toggleCrackle,
    onChangeCrackleVolume: setCrackleVolume,
    onSelectEdition: selectEdition,
    onSelectCamera: selectCamera,
  });

  syncAllUI();

  // Main render & synchronization loop
  let uiTickAccum = 0;
  sceneController.startLoop((dt) => {
    const level = audioEngine.getAudioLevel();
    if (audioEngine.isPlaying) {
      turntableRig.setPlaybackProgress(audioEngine.getProgress());
    }
    turntableRig.update(dt, level);

    // Refresh HUD smoothly (~15 Hz) for progress bar & arm status transitions
    uiTickAccum += dt;
    if (uiTickAccum >= 0.065) {
      uiTickAccum = 0;
      syncAllUI();
    }
  });

  // Expose structured inspection & automation handle
  window.__vinylApp = {
    stage: 4,
    ready: true,
    THREE,
    scene: sceneController.scene,
    camera: sceneController.camera,
    renderer: sceneController.renderer,
    controls: sceneController.controls,
    sceneController,
    textureFactory,
    audioEngine,
    turntableRig,
    interactor,
    ui,
    dimensions: DIMENSIONS,
    editions: VINYL_EDITIONS,
    tracks: BUILTIN_TRACKS,
    rpmModes: RPM_MODES,
    getFrameCount: () => sceneController.getFrameCount(),
    getState: buildUnifiedState,
    togglePlay,
    startPlayback: (progress = 0) => {
      audioEngine.ensureContext().catch(() => {});
      pendingStartProgress = progress;
      turntableRig.requestPlay(progress);
      syncAllUI();
    },
    pausePlayback: () => {
      turntableRig.requestPause();
      syncAllUI();
    },
    setRpm,
    setVolume,
    seekToProgress,
    selectBuiltinTrack,
    selectLocalTrack,
    loadLocalFile,
    selectEdition,
    selectCamera,
  };
}

initApp();
