import { BUILTIN_TRACKS, VINYL_EDITIONS, RPM_MODES } from './config.js';

function _uiClamp01(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function _uiFormatTime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function _uiIsActivePlaybackState(state) {
  const arm = state && state.armState;
  if (
    arm === 'lifting_from_rest' ||
    arm === 'swinging_to_vinyl' ||
    arm === 'lowering_to_vinyl' ||
    arm === 'playing' ||
    arm === 'seeking_lift' ||
    arm === 'seeking_swing'
  ) {
    return true;
  }
  if (
    arm === 'parked' ||
    arm === 'lifting_from_vinyl' ||
    arm === 'returning_to_rest' ||
    arm === 'lowering_to_rest'
  ) {
    return false;
  }
  return Boolean(state && (state.isPowered || state.isPlaying));
}

function _uiFormatStatusText(state) {
  const arm = state && state.armState;
  const fallbackTrack = BUILTIN_TRACKS[(state && state.currentTrackIndex) || 0] || BUILTIN_TRACKS[0];
  const trackTitle = (state && state.trackTitle) || (fallbackTrack && fallbackTrack.title) || 'Midnight Walnut';
  const rpmMode = (state && RPM_MODES[state.rpm]) || RPM_MODES[33];
  const rpmLabel = rpmMode ? rpmMode.label : '33⅓ RPM';

  switch (arm) {
    case 'parked':
      return '待机中 · 点击机身拨杆或播放键落针';
    case 'lifting_from_rest':
    case 'swinging_to_vinyl':
    case 'lowering_to_vinyl':
      return '唱臂自动落针中...';
    case 'playing':
      return `正在播放 · ${trackTitle} (${rpmLabel})`;
    case 'lifting_from_vinyl':
    case 'returning_to_rest':
    case 'lowering_to_rest':
      return '唱臂抬起自动归位中...';
    case 'seeking_lift':
    case 'seeking_swing':
      return '移针定位音槽中...';
    default:
      return state && state.isPlaying
        ? `正在播放 · ${trackTitle} (${rpmLabel})`
        : '待机中 · 点击机身拨杆或播放键落针';
  }
}

function _uiStripFileExt(filename) {
  if (!filename || typeof filename !== 'string') return '本地唱片';
  return filename.replace(/\.[^/.]+$/, '') || filename;
}

function _uiPickDroppedAudioFile(fileList) {
  if (!fileList || fileList.length === 0) return null;
  const files = Array.from(fileList);
  const audioFile = files.find(
    (file) =>
      (file.type && file.type.startsWith('audio/')) ||
      /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name || '')
  );
  return audioFile || files[0];
}

function _uiIsInteractiveElement(el, includeButton) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (includeButton && tag === 'BUTTON') return true;
  if (el.isContentEditable) return true;
  return false;
}

export class TurntableUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks || {};
    this._cleanups = [];

    // Internal interaction / transient UI state
    this._isScrubbing = false;
    this._scrubProgress = 0;
    this._scrubPointerId = null;
    this._handledPointerSeek = false;
    this._isDraggingVolume = false;
    this._isDraggingCrackle = false;
    this._dragDepth = 0;
    this._isLoadingLocal = false;
    this._loadSeq = 0;
    this._lastLocalFile = null;
    this._lastLocalTitle = '';
    this._lastDuration = (BUILTIN_TRACKS[0] && BUILTIN_TRACKS[0].duration) || 96;
    this._lastProgress = 0;
    this._lastSourceType = 'builtin';
    this._lastCrackleEnabled = true;

    // Toast management
    this._toastTimer = null;
    this._toastActive = false;
    this._lastStatusText = '待机中 · 点击机身拨杆或播放键落针';

    // DOM diff cache to avoid redundant writes
    this._cache = {};

    // Bind DOM elements
    this.els = {
      statusDot: document.getElementById('status-dot'),
      statusText: document.getElementById('status-text'),
      cameraBtns: Array.from(document.querySelectorAll('[data-camera]')),
      btnToggleDock: document.getElementById('btn-toggle-dock'),
      controlDock: document.getElementById('control-dock'),
      nowTitle: document.getElementById('now-title'),
      nowSub: document.getElementById('now-sub'),
      btnPlay: document.getElementById('btn-play'),
      progressTrack: document.getElementById('progress-track'),
      progressFill: document.getElementById('progress-fill'),
      timeCurrent: document.getElementById('time-current'),
      timeTotal: document.getElementById('time-total'),
      sourceBadge: document.getElementById('source-badge'),
      trackList: document.getElementById('track-list'),
      localAudioInput: document.getElementById('local-audio-input'),
      btnUploadLocal: document.getElementById('btn-upload-local'),
      rpmReadout: document.getElementById('rpm-readout'),
      btnRpm33: document.getElementById('btn-rpm-33'),
      btnRpm45: document.getElementById('btn-rpm-45'),
      volumeReadout: document.getElementById('volume-readout'),
      sliderVolume: document.getElementById('slider-volume'),
      btnCrackleToggle: document.getElementById('btn-crackle-toggle'),
      crackleReadout: document.getElementById('crackle-readout'),
      sliderCrackle: document.getElementById('slider-crackle'),
      editionReadout: document.getElementById('edition-readout'),
      editionGrid: document.getElementById('edition-grid'),
    };

    this._uploadDefaultHtml = this.els.btnUploadLocal
      ? this.els.btnUploadLocal.innerHTML
      : '<span>＋ 放入本地唱片 (.mp3 / .wav)</span>';

    this._trackButtons = [];
    this._localTrackBtn = null;
    this._localTrackTitleEl = null;
    this._localTrackTagEl = null;
    this._editionButtons = new Map();

    this._renderTrackList();
    this._renderEditionGrid();
    this._bindEvents();
  }

  _on(target, type, handler, options) {
    if (!target) return;
    target.addEventListener(type, handler, options);
    this._cleanups.push(() => target.removeEventListener(type, handler, options));
  }

  _renderTrackList() {
    const container = this.els.trackList;
    if (!container) return;
    container.innerHTML = '';
    this._trackButtons = [];
    this._localTrackBtn = null;

    BUILTIN_TRACKS.forEach((track, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = index === 0 ? 'track-item active' : 'track-item';
      btn.dataset.trackIndex = String(index);

      const titleSpan = document.createElement('span');
      titleSpan.textContent = track.title;
      titleSpan.style.overflow = 'hidden';
      titleSpan.style.textOverflow = 'ellipsis';
      titleSpan.style.whiteSpace = 'nowrap';

      const tagSpan = document.createElement('span');
      tagSpan.className = 'track-item-tag';
      tagSpan.textContent = `${track.bpm} BPM · ${_uiFormatTime(track.duration)}`;

      btn.appendChild(titleSpan);
      btn.appendChild(tagSpan);

      this._on(btn, 'click', () => {
        if (typeof this.callbacks.onSelectBuiltinTrack === 'function') {
          this.callbacks.onSelectBuiltinTrack(index);
        }
      });

      container.appendChild(btn);
      this._trackButtons.push(btn);
    });
  }

  _ensureLocalTrackItem(title, duration) {
    const container = this.els.trackList;
    if (!container) return;

    const displayTitle = title || this._lastLocalTitle || '本地黑胶唱片';
    const tagText =
      typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? `本地唱片 · ${_uiFormatTime(duration)}`
        : '本地唱片';

    if (!this._localTrackBtn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'track-item';
      btn.dataset.trackLocal = 'true';

      const titleSpan = document.createElement('span');
      titleSpan.style.overflow = 'hidden';
      titleSpan.style.textOverflow = 'ellipsis';
      titleSpan.style.whiteSpace = 'nowrap';

      const tagSpan = document.createElement('span');
      tagSpan.className = 'track-item-tag';

      btn.appendChild(titleSpan);
      btn.appendChild(tagSpan);

      this._on(btn, 'click', () => {
        if (typeof this.callbacks.onSelectLocalTrack === 'function') {
          this.callbacks.onSelectLocalTrack();
        } else if (this._lastLocalFile && this._lastSourceType !== 'local') {
          this._handleLocalFile(this._lastLocalFile);
        }
      });

      container.appendChild(btn);
      this._localTrackBtn = btn;
      this._localTrackTitleEl = titleSpan;
      this._localTrackTagEl = tagSpan;
    }

    if (this._cache.localRowTitle !== displayTitle && this._localTrackTitleEl) {
      this._localTrackTitleEl.textContent = displayTitle;
      this._cache.localRowTitle = displayTitle;
    }
    if (this._cache.localRowTag !== tagText && this._localTrackTagEl) {
      this._localTrackTagEl.textContent = tagText;
      this._cache.localRowTag = tagText;
    }
  }

  _renderEditionGrid() {
    const grid = this.els.editionGrid;
    if (!grid) return;
    grid.innerHTML = '';
    this._editionButtons.clear();

    VINYL_EDITIONS.forEach((edition, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = index === 0 ? 'edition-btn active' : 'edition-btn';
      btn.dataset.edition = edition.id;
      btn.title = `${edition.name} (${edition.englishName}) · 快捷键 ${index + 1}`;

      const disc = document.createElement('span');
      disc.className = 'edition-disc';
      disc.style.setProperty('--swatch-accent', edition.swatchAccent);
      disc.style.background = `radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.28) 0%, ${edition.swatch} 52%, ${edition.swatch} 80%, rgba(0, 0, 0, 0.42) 100%)`;

      const label = document.createElement('span');
      label.textContent = edition.name;

      btn.appendChild(disc);
      btn.appendChild(label);

      this._on(btn, 'click', () => {
        if (typeof this.callbacks.onSelectEdition === 'function') {
          this.callbacks.onSelectEdition(edition.id);
        }
      });

      grid.appendChild(btn);
      this._editionButtons.set(edition.id, btn);
    });
  }

  _bindEvents() {
    // Camera presets
    this.els.cameraBtns.forEach((btn) => {
      this._on(btn, 'click', () => {
        const key = btn.dataset.camera;
        if (!key) return;
        this._setActiveCamera(key);
        if (typeof this.callbacks.onSelectCamera === 'function') {
          this.callbacks.onSelectCamera(key);
        }
      });
    });

    // Control dock collapse toggle
    if (this.els.btnToggleDock && this.els.controlDock) {
      this._on(this.els.btnToggleDock, 'click', () => {
        const isCollapsed = this.els.controlDock.classList.toggle('collapsed');
        this.els.btnToggleDock.classList.toggle('active', isCollapsed);
        this.els.btnToggleDock.textContent = isCollapsed ? '展开面板' : '面板';
        this.els.btnToggleDock.setAttribute('aria-expanded', String(!isCollapsed));
      });
    }

    // Play / Pause
    if (this.els.btnPlay) {
      this._on(this.els.btnPlay, 'click', () => {
        if (typeof this.callbacks.onTogglePlay === 'function') {
          this.callbacks.onTogglePlay();
        }
      });
    }

    // Scrubbable progress bar (pointer drag + click + keyboard)
    this._bindProgressScrub();

    // Local file upload
    if (this.els.btnUploadLocal && this.els.localAudioInput) {
      this._on(this.els.btnUploadLocal, 'click', () => {
        if (!this._isLoadingLocal) {
          this.els.localAudioInput.click();
        }
      });

      this._on(this.els.localAudioInput, 'change', (e) => {
        const input = e.target;
        const file = input.files && input.files[0];
        input.value = '';
        if (file) {
          this._handleLocalFile(file);
        }
      });
    }

    // Window drag-and-drop audio upload
    this._bindWindowDragDrop();

    // RPM toggles
    if (this.els.btnRpm33) {
      this._on(this.els.btnRpm33, 'click', () => {
        if (typeof this.callbacks.onSelectRpm === 'function') {
          this.callbacks.onSelectRpm(33);
        }
      });
    }
    if (this.els.btnRpm45) {
      this._on(this.els.btnRpm45, 'click', () => {
        if (typeof this.callbacks.onSelectRpm === 'function') {
          this.callbacks.onSelectRpm(45);
        }
      });
    }

    // Master volume slider (bidirectional sync with 3D knob)
    if (this.els.sliderVolume) {
      const slider = this.els.sliderVolume;
      const stopVolDrag = () => {
        this._isDraggingVolume = false;
      };
      this._on(slider, 'pointerdown', () => {
        this._isDraggingVolume = true;
      });
      this._on(window, 'pointerup', stopVolDrag);
      this._on(window, 'pointercancel', stopVolDrag);
      this._on(slider, 'change', stopVolDrag);
      this._on(slider, 'blur', stopVolDrag);
      this._on(slider, 'input', () => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(slider.value) || 0)));
        const vol01 = pct / 100;
        if (this.els.volumeReadout && this._cache.volumeReadout !== `${pct}%`) {
          this.els.volumeReadout.textContent = `${pct}%`;
          this._cache.volumeReadout = `${pct}%`;
        }
        this._cache.volumePct = pct;
        if (typeof this.callbacks.onChangeVolume === 'function') {
          this.callbacks.onChangeVolume(vol01);
        }
      });
    }

    // Vinyl crackle toggle & volume slider
    if (this.els.btnCrackleToggle) {
      this._on(this.els.btnCrackleToggle, 'click', () => {
        if (typeof this.callbacks.onToggleCrackle === 'function') {
          this.callbacks.onToggleCrackle();
        }
      });
    }

    if (this.els.sliderCrackle) {
      const slider = this.els.sliderCrackle;
      const stopCrackleDrag = () => {
        this._isDraggingCrackle = false;
      };
      this._on(slider, 'pointerdown', () => {
        this._isDraggingCrackle = true;
      });
      this._on(window, 'pointerup', stopCrackleDrag);
      this._on(window, 'pointercancel', stopCrackleDrag);
      this._on(slider, 'change', stopCrackleDrag);
      this._on(slider, 'blur', stopCrackleDrag);
      this._on(slider, 'input', () => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(slider.value) || 0)));
        const vol01 = pct / 100;
        this._cache.cracklePct = pct;
        if (this._lastCrackleEnabled && this.els.crackleReadout) {
          const text = `${pct}%`;
          if (this._cache.crackleReadout !== text) {
            this.els.crackleReadout.textContent = text;
            this._cache.crackleReadout = text;
          }
        }
        if (typeof this.callbacks.onChangeCrackleVolume === 'function') {
          this.callbacks.onChangeCrackleVolume(vol01);
        }
      });
    }

    // Global keyboard shortcuts: Space (play/pause) & 1/2/3 (vinyl editions)
    this._on(window, 'keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;

      const activeTarget = document.activeElement || e.target;

      if (e.code === 'Space' || e.key === ' ') {
        if (
          _uiIsInteractiveElement(activeTarget, true) ||
          _uiIsInteractiveElement(e.target, true)
        ) {
          return;
        }
        e.preventDefault();
        if (typeof this.callbacks.onTogglePlay === 'function') {
          this.callbacks.onTogglePlay();
        }
        return;
      }

      if (e.key === '1' || e.key === '2' || e.key === '3') {
        if (
          _uiIsInteractiveElement(activeTarget, false) ||
          _uiIsInteractiveElement(e.target, false)
        ) {
          return;
        }
        const editionIndex = Number(e.key) - 1;
        const edition = VINYL_EDITIONS[editionIndex];
        if (edition && typeof this.callbacks.onSelectEdition === 'function') {
          e.preventDefault();
          this.callbacks.onSelectEdition(edition.id);
        }
      }
    });
  }

  _bindProgressScrub() {
    const track = this.els.progressTrack;
    if (!track) return;

    const computeProgress = (clientX) => {
      const rect = track.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      return _uiClamp01((clientX - rect.left) / rect.width);
    };

    const previewScrub = (progress) => {
      this._scrubProgress = progress;
      const pct = `${(progress * 100).toFixed(2)}%`;
      if (this.els.progressFill) {
        this.els.progressFill.style.width = pct;
      }
      if (this.els.timeCurrent) {
        this.els.timeCurrent.textContent = _uiFormatTime(progress * this._lastDuration);
      }
      track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    };

    const finishScrub = (clientX) => {
      if (!this._isScrubbing) return;
      const finalProgress =
        typeof clientX === 'number' ? computeProgress(clientX) : this._scrubProgress;
      this._isScrubbing = false;
      this._scrubPointerId = null;
      if (this.els.progressFill) {
        this.els.progressFill.style.transition = '';
      }
      previewScrub(finalProgress);
      this._cache.progressWidth = `${(finalProgress * 100).toFixed(2)}%`;
      this._cache.progressAria = Math.round(finalProgress * 100);
      this._cache.timeCurrent = _uiFormatTime(finalProgress * this._lastDuration);

      this._handledPointerSeek = true;
      window.setTimeout(() => {
        this._handledPointerSeek = false;
      }, 0);

      if (typeof this.callbacks.onSeek === 'function') {
        this.callbacks.onSeek(finalProgress);
      }
    };

    this._on(track, 'pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      this._isScrubbing = true;
      this._scrubPointerId = e.pointerId;
      if (this.els.progressFill) {
        this.els.progressFill.style.transition = 'none';
      }
      if (typeof track.setPointerCapture === 'function' && e.pointerId != null) {
        try {
          track.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore synthetic event capture errors
        }
      }
      previewScrub(computeProgress(e.clientX));
    });

    this._on(window, 'pointermove', (e) => {
      if (!this._isScrubbing) return;
      if (this._scrubPointerId != null && e.pointerId != null && e.pointerId !== this._scrubPointerId) {
        return;
      }
      previewScrub(computeProgress(e.clientX));
    });

    this._on(window, 'pointerup', (e) => {
      if (!this._isScrubbing) return;
      if (this._scrubPointerId != null && e.pointerId != null && e.pointerId !== this._scrubPointerId) {
        return;
      }
      finishScrub(e.clientX);
    });

    this._on(window, 'pointercancel', () => {
      if (!this._isScrubbing) return;
      this._isScrubbing = false;
      this._scrubPointerId = null;
      if (this.els.progressFill) {
        this.els.progressFill.style.transition = '';
      }
    });

    // Fallback for synthetic click events without pointerdown/up
    this._on(track, 'click', (e) => {
      if (this._handledPointerSeek) return;
      const progress = computeProgress(e.clientX);
      previewScrub(progress);
      if (typeof this.callbacks.onSeek === 'function') {
        this.callbacks.onSeek(progress);
      }
    });
  }

  _bindWindowDragDrop() {
    const hasFiles = (e) => {
      const dt = e.dataTransfer;
      if (!dt || !dt.types) return false;
      return Array.from(dt.types).includes('Files');
    };

    const setDropHighlight = (active) => {
      if (this.els.btnUploadLocal) {
        this.els.btnUploadLocal.style.borderColor = active ? 'var(--accent-glow)' : '';
        this.els.btnUploadLocal.style.background = active ? 'rgba(230, 157, 69, 0.26)' : '';
      }
    };

    this._on(window, 'dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      this._dragDepth += 1;
      setDropHighlight(true);
    });

    this._on(window, 'dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setDropHighlight(true);
    });

    this._on(window, 'dragleave', (e) => {
      if (!hasFiles(e)) return;
      this._dragDepth = Math.max(0, this._dragDepth - 1);
      if (this._dragDepth === 0) {
        setDropHighlight(false);
      }
    });

    this._on(window, 'drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      this._dragDepth = 0;
      setDropHighlight(false);
      const file = _uiPickDroppedAudioFile(e.dataTransfer && e.dataTransfer.files);
      if (file) {
        this._handleLocalFile(file);
      }
    });
  }

  async _handleLocalFile(file) {
    if (!file || typeof this.callbacks.onLoadLocalFile !== 'function') return;

    const seq = ++this._loadSeq;
    this._isLoadingLocal = true;
    this.showToast('正在解析本地唱片...', false, 0);

    if (this.els.btnUploadLocal) {
      this.els.btnUploadLocal.disabled = true;
      this.els.btnUploadLocal.textContent = '正在解析本地唱片...';
    }

    try {
      const result = await this.callbacks.onLoadLocalFile(file);
      if (seq !== this._loadSeq) return;

      if (result && result.ok === false) {
        throw new Error(result.error || '无法解析该音频文件，请使用有效的 MP3 或 WAV 音频');
      }

      const displayTitle = (result && result.title) || _uiStripFileExt(file.name);
      this._lastLocalFile = file;
      this._lastLocalTitle = displayTitle;
      this.showToast(`已放入本地唱片 · ${displayTitle}`, false, 2500);
    } catch (err) {
      if (seq !== this._loadSeq) return;
      const rawMsg = err && err.message ? String(err.message).trim() : '';
      const friendlyMsg = rawMsg
        ? rawMsg.startsWith('解析失败') || rawMsg.startsWith('音频')
          ? rawMsg
          : `解析失败：${rawMsg}`
        : '解析失败：请上传有效的 MP3 / WAV 音频文件';
      this.showToast(friendlyMsg, true, 3200);
    } finally {
      if (seq === this._loadSeq) {
        this._isLoadingLocal = false;
        if (this.els.btnUploadLocal) {
          this.els.btnUploadLocal.disabled = false;
          this.els.btnUploadLocal.innerHTML = this._uploadDefaultHtml;
        }
      }
    }
  }

  _setActiveCamera(presetKey) {
    if (!presetKey || this._cache.activeCamera === presetKey) return;
    this._cache.activeCamera = presetKey;
    this.els.cameraBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.camera === presetKey);
    });
  }

  showToast(message, isError = false, durationMs = 2500) {
    if (!this.els.statusText) return;

    if (this._toastTimer) {
      window.clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }

    this._toastActive = true;
    this.els.statusText.textContent = message;
    this.els.statusText.style.color = isError ? '#ff8a75' : '#ffbe6b';

    if (durationMs > 0) {
      this._toastTimer = window.setTimeout(() => {
        this._toastTimer = null;
        this._toastActive = false;
        if (this.els.statusText) {
          this.els.statusText.style.color = '';
          this.els.statusText.textContent = this._lastStatusText;
          this._cache.statusText = this._lastStatusText;
        }
      }, durationMs);
    }
  }

  sync(state) {
    if (!state) return;

    const isActivePlayback = _uiIsActivePlaybackState(state);
    const isDotActive = isActivePlayback || Boolean(state.isPowered);

    // 1. Header status dot & text
    if (this.els.statusDot && this._cache.statusDot !== isDotActive) {
      this.els.statusDot.classList.toggle('active', isDotActive);
      this._cache.statusDot = isDotActive;
    }

    const statusText = _uiFormatStatusText(state);
    this._lastStatusText = statusText;
    if (!this._toastActive && this.els.statusText && this._cache.statusText !== statusText) {
      this.els.statusText.textContent = statusText;
      this._cache.statusText = statusText;
    }

    // 2. Camera preset highlight (when controlled externally)
    if (state.activeCamera) {
      this._setActiveCamera(state.activeCamera);
    }

    // 3. Now Playing & Play/Pause button
    const fallbackTrack = BUILTIN_TRACKS[state.currentTrackIndex ?? 0] || BUILTIN_TRACKS[0];
    const nowTitle = state.trackTitle || (fallbackTrack && fallbackTrack.title) || 'Midnight Walnut';
    const rpmMode = RPM_MODES[state.rpm] || RPM_MODES[33];
    const nowSub =
      state.trackSubtitle ||
      `${(fallbackTrack && fallbackTrack.subtitle) || 'Lo-Fi Rhodes Jazz'} · ${rpmMode.label}`;

    if (this.els.nowTitle && this._cache.nowTitle !== nowTitle) {
      this.els.nowTitle.textContent = nowTitle;
      this._cache.nowTitle = nowTitle;
    }
    if (this.els.nowSub && this._cache.nowSub !== nowSub) {
      this.els.nowSub.textContent = nowSub;
      this._cache.nowSub = nowSub;
    }
    if (this.els.btnPlay && this._cache.playActive !== isActivePlayback) {
      this.els.btnPlay.textContent = isActivePlayback ? '❚❚' : '▶';
      this.els.btnPlay.setAttribute('aria-pressed', String(isActivePlayback));
      this.els.btnPlay.title = isActivePlayback ? '暂停并归位唱臂 (Space)' : '落针播放 (Space)';
      this._cache.playActive = isActivePlayback;
    }

    // 4. Progress bar & time readouts
    const duration =
      typeof state.duration === 'number' && Number.isFinite(state.duration) && state.duration >= 0
        ? state.duration
        : this._lastDuration;
    this._lastDuration = duration;

    const totalText = _uiFormatTime(duration);
    if (this.els.timeTotal && this._cache.timeTotal !== totalText) {
      this.els.timeTotal.textContent = totalText;
      this._cache.timeTotal = totalText;
    }

    if (!this._isScrubbing) {
      const progress =
        typeof state.progress === 'number' && Number.isFinite(state.progress)
          ? _uiClamp01(state.progress)
          : duration > 0 && typeof state.currentTime === 'number'
            ? _uiClamp01(state.currentTime / duration)
            : 0;
      this._lastProgress = progress;

      const widthStr = `${(progress * 100).toFixed(2)}%`;
      if (this.els.progressFill && this._cache.progressWidth !== widthStr) {
        this.els.progressFill.style.width = widthStr;
        this._cache.progressWidth = widthStr;
      }

      const ariaVal = Math.round(progress * 100);
      if (this.els.progressTrack && this._cache.progressAria !== ariaVal) {
        this.els.progressTrack.setAttribute('aria-valuenow', String(ariaVal));
        this._cache.progressAria = ariaVal;
      }

      const currentSeconds =
        typeof state.currentTime === 'number' && Number.isFinite(state.currentTime)
          ? state.currentTime
          : progress * duration;
      const currentText = _uiFormatTime(currentSeconds);
      if (this.els.timeCurrent && this._cache.timeCurrent !== currentText) {
        this.els.timeCurrent.textContent = currentText;
        this._cache.timeCurrent = currentText;
      }
    }

    // 5. Source badge & Track list
    const sourceType = state.sourceType === 'local' ? 'local' : 'builtin';
    this._lastSourceType = sourceType;
    const badgeText = sourceType === 'local' ? '本地黑胶音源' : 'Web Audio 实时合成';
    if (this.els.sourceBadge && this._cache.sourceBadge !== badgeText) {
      this.els.sourceBadge.textContent = badgeText;
      this._cache.sourceBadge = badgeText;
    }

    const hasLocal = Boolean(state.hasLocalFile || sourceType === 'local' || state.localTitle);
    if (hasLocal) {
      this._ensureLocalTrackItem(state.localTitle, state.localDuration);
    }

    const activeTrackKey =
      sourceType === 'local' ? 'local' : `builtin:${state.currentTrackIndex ?? 0}`;
    if (this._cache.activeTrackKey !== activeTrackKey) {
      this._trackButtons.forEach((btn, idx) => {
        btn.classList.toggle('active', sourceType !== 'local' && idx === (state.currentTrackIndex ?? 0));
      });
      if (this._localTrackBtn) {
        this._localTrackBtn.classList.toggle('active', sourceType === 'local');
      }
      this._cache.activeTrackKey = activeTrackKey;
    }

    // 6. RPM buttons & readout
    const rpm = state.rpm === 45 ? 45 : 33;
    const rate =
      typeof state.rateMultiplier === 'number' && Number.isFinite(state.rateMultiplier)
        ? state.rateMultiplier
        : rpmMode.rateMultiplier;
    const rpmReadout = `${rpmMode.label} · ${rate.toFixed(2)}×`;

    if (this._cache.rpm !== rpm) {
      if (this.els.btnRpm33) this.els.btnRpm33.classList.toggle('active', rpm === 33);
      if (this.els.btnRpm45) this.els.btnRpm45.classList.toggle('active', rpm === 45);
      this._cache.rpm = rpm;
    }
    if (this.els.rpmReadout && this._cache.rpmReadout !== rpmReadout) {
      this.els.rpmReadout.textContent = rpmReadout;
      this._cache.rpmReadout = rpmReadout;
    }

    // 7. Master volume slider (bidirectionally synced with 3D knob)
    if (typeof state.volume === 'number' && Number.isFinite(state.volume)) {
      const volPct = Math.round(_uiClamp01(state.volume) * 100);
      const volText = `${volPct}%`;
      if (!this._isDraggingVolume && this.els.sliderVolume && this._cache.volumePct !== volPct) {
        this.els.sliderVolume.value = String(volPct);
        this._cache.volumePct = volPct;
      }
      if (this.els.volumeReadout && this._cache.volumeReadout !== volText) {
        this.els.volumeReadout.textContent = volText;
        this._cache.volumeReadout = volText;
      }
    }

    // 8. Vinyl crackle toggle & slider
    const crackleEnabled = state.crackleEnabled !== undefined ? Boolean(state.crackleEnabled) : this._lastCrackleEnabled;
    this._lastCrackleEnabled = crackleEnabled;

    if (this._cache.crackleEnabled !== crackleEnabled) {
      if (this.els.btnCrackleToggle) {
        this.els.btnCrackleToggle.classList.toggle('on', crackleEnabled);
        this.els.btnCrackleToggle.textContent = crackleEnabled ? '已开启' : '已关闭';
      }
      if (this.els.sliderCrackle) {
        this.els.sliderCrackle.style.opacity = crackleEnabled ? '1' : '0.45';
      }
      this._cache.crackleEnabled = crackleEnabled;
    }

    const cracklePct =
      typeof state.crackleVolume === 'number' && Number.isFinite(state.crackleVolume)
        ? Math.round(_uiClamp01(state.crackleVolume) * 100)
        : this._cache.cracklePct ?? 45;

    if (!this._isDraggingCrackle && this.els.sliderCrackle && this._cache.cracklePct !== cracklePct) {
      this.els.sliderCrackle.value = String(cracklePct);
      this._cache.cracklePct = cracklePct;
    }

    const crackleReadout = crackleEnabled ? `${cracklePct}%` : '关闭';
    if (this.els.crackleReadout && this._cache.crackleReadout !== crackleReadout) {
      this.els.crackleReadout.textContent = crackleReadout;
      this._cache.crackleReadout = crackleReadout;
    }

    // 9. Vinyl editions switcher
    if (state.editionId && this._cache.editionId !== state.editionId) {
      const edition = VINYL_EDITIONS.find((item) => item.id === state.editionId);
      if (edition) {
        this._editionButtons.forEach((btn, id) => {
          btn.classList.toggle('active', id === edition.id);
        });
        if (this.els.editionReadout) {
          this.els.editionReadout.textContent = edition.name;
        }
        this._cache.editionId = edition.id;
      }
    }
  }

  dispose() {
    if (this._toastTimer) {
      window.clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    this._toastActive = false;
    this._cleanups.forEach((fn) => fn());
    this._cleanups = [];
  }
}
