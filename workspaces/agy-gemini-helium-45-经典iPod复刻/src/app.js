/* Apple iPod Classic — Navigation Engine, Click Wheel Gestures & UI Controller */
(function () {
  'use strict';

  var Tracks = window.IPodTracks;
  var Covers = window.IPodCovers;
  var Audio = window.IPodAudio;
  var Brick = window.IPodBrick;

  if (!Tracks || !Covers || !Audio || !Brick) {
    console.error('iPod Classic: missing required module(s).');
    return;
  }

  var PREFS_KEY = 'ipod_classic_prefs_v1';
  var VISIBLE_ROWS = 7;
  var ROW_HEIGHT = 31;
  var WHEEL_STEP_RAD = 0.38; // ~21.8° per click detent (~16.5 steps per circle)
  var DRAG_SLOP_RAD = 0.14;  // ~8° before drag suppresses cardinal button tap
  var LONG_PRESS_MS = 380;
  var MENU_HOME_MS = 680;
  var VOL_OVERLAY_MS = 1800;
  var AUTO_BACKLIGHT_MS = 10000;
  var SCRUB_STEP_SEC = 2.0;
  var FF_RATE = 6;
  var RW_RATE = -6;
  var TRANSITION_MS = 240;

  var BACKLIGHT_OPTIONS = [
    { id: 'on', label: 'Bright' },
    { id: 'dim', label: 'Dim' },
    { id: 'auto10', label: 'Auto (10s)' },
    { id: 'off', label: 'Off' }
  ];

  /* ---------- DOM References ---------- */
  var ipodEl = document.getElementById('ipod');
  var screenEl = document.getElementById('screen');
  var viewportEl = document.getElementById('screenViewport');
  var statusTitleEl = document.getElementById('statusTitle');
  var statusLockEl = document.getElementById('statusLock');
  var statusPlayEl = document.getElementById('statusPlay');
  var statusPauseEl = document.getElementById('statusPause');
  var statusScrubEl = document.getElementById('statusScrub');
  var holdSwitchEl = document.getElementById('holdSwitch');
  var clickWheelEl = document.getElementById('clickWheel');
  var btnMenuEl = document.getElementById('btnMenu');
  var btnPrevEl = document.getElementById('btnPrev');
  var btnNextEl = document.getElementById('btnNext');
  var btnPlayEl = document.getElementById('btnPlay');
  var btnSelectEl = document.getElementById('btnSelect');
  var finishChips = Array.prototype.slice.call(document.querySelectorAll('.finish-chip'));

  /* ---------- State ---------- */
  var prefs = loadPrefs();
  var state = {
    finish: prefs.finish,
    clickEnabled: prefs.clickEnabled,
    backlight: prefs.backlight,
    volume: prefs.volume,
    shuffle: prefs.shuffle,
    repeat: prefs.repeat,
    hold: false,
    queueIds: Tracks.tracks.map(function (t) { return t.id; }),
    queueIndex: 0,
    currentTrackId: Tracks.tracks[0].id,
    scrubMode: false,
    volumeOverlay: false,
    seekDir: 0 // -1 rewind, 0 normal, 1 fast-forward
  };

  var stack = [{ type: 'root', title: 'iPod', index: 0, scrollTop: 0 }];
  var activeViewEl = null;
  var activeRefs = {};
  var transitionSeq = 0;
  var cleanupTimers = [];
  var volumeTimer = null;
  var backlightTimer = null;
  var backlightAsleep = false;
  var progressTimer = null;
  var wheelAccumPx = 0;

  /* Pointer / Long-press tracking */
  var pointerState = {
    active: false,
    pointerId: null,
    lastAngle: 0,
    accumAngle: 0,
    totalAbsAngle: 0,
    isDragging: false,
    pressedAction: null,
    longPressTimer: null,
    menuHomeTimer: null,
    longPressFired: false,
    suppressClickUntil: 0
  };
  var keyHoldState = {
    dir: 0,
    timer: null,
    seeking: false
  };
  var brickHeldDirs = { left: false, right: false };

  /* ---------- Persistence ---------- */
  function loadPrefs() {
    var defaults = {
      finish: 'silver',
      clickEnabled: true,
      backlight: 'on',
      volume: 0.72,
      shuffle: false,
      repeat: 'all'
    };
    try {
      var raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return defaults;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      return {
        finish: parsed.finish === 'black' ? 'black' : 'silver',
        clickEnabled: typeof parsed.clickEnabled === 'boolean' ? parsed.clickEnabled : true,
        backlight: ['on', 'dim', 'auto10', 'off'].indexOf(parsed.backlight) >= 0 ? parsed.backlight : 'on',
        volume: typeof parsed.volume === 'number' && isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.72,
        shuffle: Boolean(parsed.shuffle),
        repeat: ['off', 'all', 'one'].indexOf(parsed.repeat) >= 0 ? parsed.repeat : 'all'
      };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({
        finish: state.finish,
        clickEnabled: state.clickEnabled,
        backlight: state.backlight,
        volume: state.volume,
        shuffle: state.shuffle,
        repeat: state.repeat
      }));
    } catch (_) {
      /* ignore storage errors */
    }
  }

  /* ---------- Utility Helpers ---------- */
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function currentView() {
    return stack[stack.length - 1];
  }

  function getActiveTrack() {
    return Tracks.getTrackById(state.currentTrackId) || Tracks.tracks[0];
  }

  function getBacklightLabel(id) {
    for (var i = 0; i < BACKLIGHT_OPTIONS.length; i++) {
      if (BACKLIGHT_OPTIONS[i].id === id) return BACKLIGHT_OPTIONS[i].label;
    }
    return 'Bright';
  }

  function getBrickHighScore() {
    try {
      var val = parseInt(window.localStorage.getItem('ipod_brick_highscore'), 10);
      return isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  function formatRemaining(cur, dur) {
    var rem = Math.max(0, dur - cur);
    return '-' + Tracks.formatDuration(Math.ceil(rem));
  }

  function clickFeedback() {
    Audio.playClick();
  }

  function wakeBacklight() {
    if (backlightAsleep) {
      backlightAsleep = false;
      screenEl.classList.remove('is-backlight-asleep');
    }
    if (backlightTimer) {
      window.clearTimeout(backlightTimer);
      backlightTimer = null;
    }
    if (state.backlight === 'auto10') {
      backlightTimer = window.setTimeout(function () {
        backlightAsleep = true;
        screenEl.classList.add('is-backlight-asleep');
      }, AUTO_BACKLIGHT_MS);
    }
  }

  function applyFinish(finish) {
    state.finish = finish === 'black' ? 'black' : 'silver';
    document.body.dataset.finish = state.finish;
    ipodEl.dataset.finish = state.finish;
    finishChips.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.setFinish === state.finish);
    });
    savePrefs();
    var view = currentView();
    if (view.type === 'root') updateRootPreview();
    if (view.type === 'settings' || view.type === 'about') renderViewInPlace();
  }

  function applyBacklight(mode) {
    state.backlight = ['on', 'dim', 'auto10', 'off'].indexOf(mode) >= 0 ? mode : 'on';
    backlightAsleep = false;
    screenEl.classList.remove('is-backlight-asleep');
    screenEl.dataset.backlight = state.backlight === 'auto10' ? 'on' : state.backlight;
    wakeBacklight();
    savePrefs();
  }

  function flashLockIcon() {
    statusLockEl.classList.remove('is-flash');
    // Force reflow so rapid presses replay animation
    void statusLockEl.offsetWidth;
    statusLockEl.classList.add('is-flash');
  }

  function toggleHold() {
    state.hold = !state.hold;
    ipodEl.dataset.hold = String(state.hold);
    holdSwitchEl.setAttribute('aria-pressed', String(state.hold));
    if (state.hold) {
      stopSeeking();
      Brick.setMoveDir(0);
    }
    Audio.playHoldClick();
    updateStatusBar();
    wakeBacklight();
  }

  function flashButton(el, ms) {
    if (!el) return;
    el.classList.add('is-pressed');
    window.setTimeout(function () {
      el.classList.remove('is-pressed');
    }, ms || 120);
  }

  function updateStatusBar() {
    var view = currentView();
    var aState = Audio.getState();
    statusTitleEl.textContent = view.title || 'iPod';
    statusLockEl.hidden = !state.hold;

    if (state.seekDir !== 0) {
      statusPlayEl.hidden = true;
      statusPauseEl.hidden = true;
      statusScrubEl.hidden = false;
      statusScrubEl.textContent = state.seekDir > 0 ? '»' : '«';
    } else {
      statusScrubEl.hidden = true;
      statusPlayEl.hidden = !aState.playing;
      statusPauseEl.hidden = aState.playing || aState.currentTime <= 0.05;
    }
  }

  /* ---------- Menu Item Builders ---------- */
  function getMenuItems(view) {
    switch (view.type) {
      case 'root':
        return [
          { id: 'music', label: 'Music', chevron: true },
          { id: 'nowPlaying', label: 'Now Playing', chevron: true },
          { id: 'extras', label: 'Extras', chevron: true },
          { id: 'settings', label: 'Settings', chevron: true },
          { id: 'shuffle', label: 'Shuffle Songs', chevron: true }
        ];
      case 'music':
        return [
          { id: 'songs', label: 'Songs', value: String(Tracks.tracks.length), chevron: true },
          { id: 'playlists', label: 'Playlists', value: String(Tracks.playlists.length), chevron: true },
          { id: 'shuffle', label: 'Shuffle Songs', chevron: true }
        ];
      case 'songs': {
        var playingNow = Audio.getState().playing;
        return Tracks.tracks.map(function (t) {
          var isCur = t.id === state.currentTrackId;
          return {
            id: t.id,
            label: t.title,
            value: Tracks.formatDuration(t.durationSec),
            badge: isCur ? (playingNow ? 'play' : 'pause') : null,
            trackId: t.id
          };
        });
      }
      case 'playlists':
        return Tracks.playlists.map(function (pl) {
          return {
            id: pl.id,
            label: pl.name,
            value: String(pl.trackIds.length),
            chevron: true,
            playlistId: pl.id
          };
        });
      case 'playlistDetail': {
        var plTracks = Tracks.getPlaylistTracks(view.playlistId);
        var isPlaying = Audio.getState().playing;
        return plTracks.map(function (t) {
          var isCur = t.id === state.currentTrackId;
          return {
            id: t.id,
            label: t.title,
            value: Tracks.formatDuration(t.durationSec),
            badge: isCur ? (isPlaying ? 'play' : 'pause') : null,
            trackId: t.id
          };
        });
      }
      case 'extras': {
        var hi = getBrickHighScore();
        return [
          { id: 'brick', label: 'Brick', value: hi > 0 ? 'Best ' + hi : '', chevron: true }
        ];
      }
      case 'settings':
        return [
          {
            id: 'finish',
            label: 'Finish',
            value: state.finish === 'black' ? 'Matte Black' : 'Silver',
            swatch: state.finish
          },
          {
            id: 'clickSound',
            label: 'Click Sound',
            value: state.clickEnabled ? 'On' : 'Off'
          },
          {
            id: 'backlight',
            label: 'Backlight',
            value: getBacklightLabel(state.backlight),
            chevron: true
          },
          {
            id: 'shuffle',
            label: 'Shuffle',
            value: state.shuffle ? 'Songs' : 'Off'
          },
          {
            id: 'repeat',
            label: 'Repeat',
            value: state.repeat === 'one' ? 'One' : (state.repeat === 'all' ? 'All' : 'Off')
          },
          {
            id: 'about',
            label: 'About',
            chevron: true
          }
        ];
      case 'backlight':
        return BACKLIGHT_OPTIONS.map(function (opt) {
          return {
            id: opt.id,
            label: opt.label,
            checked: state.backlight === opt.id
          };
        });
      default:
        return [];
    }
  }

  /* ---------- View DOM Construction ---------- */
  function badgeSvg(kind) {
    if (kind === 'play') {
      return '<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><polygon points="2.2,1.5 10.2,6 2.2,10.5" fill="currentColor"/></svg>';
    }
    return '<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><rect x="2.2" y="1.8" width="2.8" height="8.4" rx="0.6" fill="currentColor"/><rect x="7" y="1.8" width="2.8" height="8.4" rx="0.6" fill="currentColor"/></svg>';
  }

  function speakerSvg(level) {
    if (level === 0) {
      return '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6h2.8l3.5-3v10l-3.5-3H2.5z" fill="currentColor"/><path d="M11 6l3.2 4M14.2 6L11 10" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    }
    return '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 6h2.8l3.5-3v10l-3.5-3H2z" fill="currentColor"/><path d="M10.4 5.4a3.5 3.5 0 0 1 0 5.2M12.5 3.6a6 6 0 0 1 0 8.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  }

  function buildListMarkup(items, view) {
    var total = items.length;
    if (view.index >= total) view.index = Math.max(0, total - 1);
    if (view.index < 0) view.index = 0;

    if (view.index < view.scrollTop) {
      view.scrollTop = view.index;
    } else if (view.index >= view.scrollTop + VISIBLE_ROWS) {
      view.scrollTop = view.index - VISIBLE_ROWS + 1;
    }
    var maxScroll = Math.max(0, total - VISIBLE_ROWS);
    if (view.scrollTop > maxScroll) view.scrollTop = maxScroll;
    if (view.scrollTop < 0) view.scrollTop = 0;

    var slice = items.slice(view.scrollTop, view.scrollTop + VISIBLE_ROWS);
    var html = '<div class="menu-list">';
    for (var i = 0; i < slice.length; i++) {
      var item = slice[i];
      var realIdx = view.scrollTop + i;
      var selected = realIdx === view.index;
      html += '<div class="menu-row' + (selected ? ' is-selected' : '') + '" data-row-index="' + realIdx + '" data-item-id="' + escHtml(item.id) + '">';
      html += '<div class="menu-row-main"><span class="menu-row-label">' + escHtml(item.label) + '</span></div>';
      html += '<div class="menu-row-meta">';
      if (item.swatch) {
        html += '<span class="menu-row-swatch ' + escHtml(item.swatch) + '"></span>';
      }
      if (item.value) {
        html += '<span class="menu-row-value">' + escHtml(item.value) + '</span>';
      }
      if (item.badge) {
        html += '<span class="menu-row-badge">' + badgeSvg(item.badge) + '</span>';
      }
      if (item.checked) {
        html += '<span class="menu-row-check">✓</span>';
      }
      if (item.chevron) {
        html += '<span class="menu-row-chevron"></span>';
      }
      html += '</div></div>';
    }
    html += '</div>';

    if (total > VISIBLE_ROWS) {
      var trackH = VISIBLE_ROWS * ROW_HEIGHT - 4;
      var thumbH = Math.max(18, Math.round((VISIBLE_ROWS / total) * trackH));
      var thumbTop = Math.round((view.scrollTop / maxScroll) * (trackH - thumbH));
      html += '<div class="menu-scrollbar"><div class="menu-scrollbar-thumb" style="height:' + thumbH + 'px;top:' + thumbTop + 'px;"></div></div>';
    }
    return html;
  }

  function buildViewElement(view) {
    var el = document.createElement('div');
    el.className = 'screen-view';
    el.dataset.viewType = view.type;
    var refs = {};

    if (view.type === 'root') {
      var items = getMenuItems(view);
      el.innerHTML =
        '<div class="split-view">' +
          '<div class="split-left" data-ref="listWrap">' + buildListMarkup(items, view) + '</div>' +
          '<div class="split-right" data-ref="preview"></div>' +
        '</div>';
      refs.listWrap = el.querySelector('[data-ref="listWrap"]');
      refs.preview = el.querySelector('[data-ref="preview"]');
      bindListClick(refs.listWrap);
      renderRootPreviewInto(refs.preview, view.index);
    } else if (view.type === 'nowPlaying') {
      var track = getActiveTrack();
      el.innerHTML =
        '<div class="np-view">' +
          '<div class="np-top-meta">' +
            '<span class="np-counter" data-ref="counter"></span>' +
            '<div class="np-badges" data-ref="badges"></div>' +
          '</div>' +
          '<div class="np-hero">' +
            '<div class="np-art-stage">' +
              '<div class="np-art-card" data-ref="artCard">' + Covers.getCoverSvg(track.coverId, 'np-main-' + transitionSeq) + '</div>' +
              '<div class="np-art-reflection" data-ref="artRefl">' + Covers.getCoverSvg(track.coverId, 'np-refl-' + transitionSeq) + '</div>' +
            '</div>' +
            '<div class="np-info">' +
              '<div class="np-title-wrap"><span class="np-title" data-ref="title">' + escHtml(track.title) + '</span></div>' +
              '<div class="np-artist" data-ref="artist">' + escHtml(track.artist) + '</div>' +
              '<div class="np-album" data-ref="album">' + escHtml(track.album) + '</div>' +
              '<div class="np-extra-row">' +
                '<div class="np-eq" data-ref="eq"><span></span><span></span><span></span><span></span></div>' +
                '<span class="np-genre" data-ref="genre">' + escHtml(track.genre) + '</span>' +
                '<span class="np-seek-indicator" data-ref="seekInd" hidden></span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="np-bar-area">' +
            '<div class="np-bar-track-wrap">' +
              '<span class="np-vol-icon" data-ref="volLow" hidden>' + speakerSvg(0) + '</span>' +
              '<div class="np-bar-track" data-ref="barTrack" aria-label="Progress Bar">' +
                '<div class="np-bar-fill" data-ref="barFill"></div>' +
                '<div class="np-scrub-diamond" data-ref="diamond" hidden></div>' +
              '</div>' +
              '<span class="np-vol-icon" data-ref="volHigh" hidden>' + speakerSvg(1) + '</span>' +
            '</div>' +
            '<div class="np-bar-times">' +
              '<span data-ref="timeLeft">0:00</span>' +
              '<span class="np-bar-hint" data-ref="barHint" hidden></span>' +
              '<span data-ref="timeRight">-' + Tracks.formatDuration(track.durationSec) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';

      refs.counter = el.querySelector('[data-ref="counter"]');
      refs.badges = el.querySelector('[data-ref="badges"]');
      refs.artCard = el.querySelector('[data-ref="artCard"]');
      refs.artRefl = el.querySelector('[data-ref="artRefl"]');
      refs.title = el.querySelector('[data-ref="title"]');
      refs.artist = el.querySelector('[data-ref="artist"]');
      refs.album = el.querySelector('[data-ref="album"]');
      refs.eq = el.querySelector('[data-ref="eq"]');
      refs.genre = el.querySelector('[data-ref="genre"]');
      refs.seekInd = el.querySelector('[data-ref="seekInd"]');
      refs.volLow = el.querySelector('[data-ref="volLow"]');
      refs.volHigh = el.querySelector('[data-ref="volHigh"]');
      refs.barTrack = el.querySelector('[data-ref="barTrack"]');
      refs.barFill = el.querySelector('[data-ref="barFill"]');
      refs.diamond = el.querySelector('[data-ref="diamond"]');
      refs.timeLeft = el.querySelector('[data-ref="timeLeft"]');
      refs.timeRight = el.querySelector('[data-ref="timeRight"]');
      refs.barHint = el.querySelector('[data-ref="barHint"]');

      bindProgressBarScrub(refs.barTrack);
      refs.lastTrackId = track.id;
      syncNowPlayingRefs(refs, true);
    } else if (view.type === 'brick') {
      el.innerHTML = '<div class="brick-view"><canvas class="brick-canvas" data-ref="canvas" width="320" height="218"></canvas></div>';
      refs.canvas = el.querySelector('[data-ref="canvas"]');
      refs.canvas.addEventListener('pointerdown', function (e) {
        if (state.hold) {
          flashLockIcon();
          return;
        }
        e.preventDefault();
        Audio.unlock();
        wakeBacklight();
        Brick.primaryAction();
      });
    } else if (view.type === 'about') {
      var hi = getBrickHighScore();
      el.innerHTML =
        '<div class="about-view">' +
          '<div class="about-header">' +
            '<div style="width:36px;height:36px;border-radius:7px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.18);">' +
              Covers.getGraphicSvg(state.finish === 'black' ? 'settings-black' : 'settings-silver', 'about-ico-' + transitionSeq) +
            '</div>' +
            '<div>' +
              '<div class="about-title">iPod Classic</div>' +
              '<div class="about-sub">Web Audio Edition · 160 GB</div>' +
            '</div>' +
          '</div>' +
          '<div class="about-grid">' +
            '<div class="about-row"><span class="about-key">Songs</span><span class="about-val">' + Tracks.tracks.length + '</span></div>' +
            '<div class="about-row"><span class="about-key">Playlists</span><span class="about-val">' + Tracks.playlists.length + '</span></div>' +
            '<div class="about-row"><span class="about-key">Finish</span><span class="about-val">' + (state.finish === 'black' ? 'Matte Black' : 'Silver') + '</span></div>' +
            '<div class="about-row"><span class="about-key">Click Sound</span><span class="about-val">' + (state.clickEnabled ? 'On' : 'Off') + '</span></div>' +
            '<div class="about-row"><span class="about-key">Backlight</span><span class="about-val">' + escHtml(getBacklightLabel(state.backlight)) + '</span></div>' +
            '<div class="about-row"><span class="about-key">Brick Best</span><span class="about-val">' + hi + '</span></div>' +
          '</div>' +
        '</div>';
    } else {
      var listItems = getMenuItems(view);
      el.innerHTML = '<div class="menu-list-wrap" data-ref="listWrap">' + buildListMarkup(listItems, view) + '</div>';
      refs.listWrap = el.querySelector('[data-ref="listWrap"]');
      bindListClick(refs.listWrap);
    }

    return { el: el, refs: refs };
  }

  function bindListClick(container) {
    if (!container) return;
    container.addEventListener('click', function (e) {
      if (state.hold) {
        flashLockIcon();
        return;
      }
      var row = e.target.closest('.menu-row');
      if (!row) return;
      Audio.unlock();
      wakeBacklight();
      var idx = parseInt(row.dataset.rowIndex, 10);
      if (!isFinite(idx)) return;
      var view = currentView();
      if (view.index !== idx) {
        view.index = idx;
        renderViewInPlace();
      }
      clickFeedback();
      handleSelect();
    });
  }

  function bindProgressBarScrub(trackEl) {
    if (!trackEl) return;
    function seekAtClientX(clientX) {
      var rect = trackEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      var pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      var dur = Audio.getState().duration || getActiveTrack().durationSec;
      Audio.seek(pct * dur);
      syncNowPlayingRefs(activeRefs, false);
    }
    var dragging = false;
    trackEl.addEventListener('pointerdown', function (e) {
      if (state.hold || state.volumeOverlay) {
        if (state.hold) flashLockIcon();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      Audio.unlock();
      wakeBacklight();
      dragging = true;
      if (trackEl.setPointerCapture) {
        try { trackEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      seekAtClientX(e.clientX);
    });
    trackEl.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      seekAtClientX(e.clientX);
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      if (trackEl.releasePointerCapture) {
        try { trackEl.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
    }
    trackEl.addEventListener('pointerup', endDrag);
    trackEl.addEventListener('pointercancel', endDrag);
  }

  function renderRootPreviewInto(previewEl, index) {
    if (!previewEl) return;
    var track = getActiveTrack();
    var aState = Audio.getState();
    if (index === 0) {
      previewEl.innerHTML =
        '<div class="preview-stage">' +
          '<div class="preview-art-wrap">' +
            '<div class="preview-art-card">' + Covers.getCoverSvg(track.coverId, 'pv-music-m') + '</div>' +
            '<div class="preview-reflection">' + Covers.getCoverSvg(track.coverId, 'pv-music-r') + '</div>' +
          '</div>' +
          '<div class="preview-caption">' +
            '<div class="preview-caption-title">' + escHtml(Tracks.tracks.length + ' Songs') + '</div>' +
            '<div class="preview-caption-sub">' + escHtml(Tracks.playlists.length + ' Playlists') + '</div>' +
          '</div>' +
        '</div>';
    } else if (index === 1) {
      previewEl.innerHTML =
        '<div class="preview-stage">' +
          '<div class="preview-art-wrap">' +
            '<div class="preview-art-card">' + Covers.getCoverSvg(track.coverId, 'pv-np-m') + '</div>' +
            '<div class="preview-reflection">' + Covers.getCoverSvg(track.coverId, 'pv-np-r') + '</div>' +
          '</div>' +
          '<div class="preview-caption">' +
            '<div class="preview-caption-title">' + escHtml(track.title) + '</div>' +
            '<div class="preview-caption-sub">' + escHtml((aState.playing ? 'Playing · ' : '') + Tracks.formatDuration(aState.currentTime) + ' / ' + Tracks.formatDuration(aState.duration || track.durationSec)) + '</div>' +
          '</div>' +
        '</div>';
    } else if (index === 2) {
      var hi = getBrickHighScore();
      previewEl.innerHTML =
        '<div class="preview-stage">' +
          '<div class="preview-graphic">' + Covers.getGraphicSvg('brick', 'pv-brick') + '</div>' +
          '<div class="preview-caption" style="margin-top:4px;">' +
            '<div class="preview-caption-title">Brick</div>' +
            '<div class="preview-caption-sub">' + (hi > 0 ? 'Best ' + hi : 'Mini-Game') + '</div>' +
          '</div>' +
        '</div>';
    } else if (index === 3) {
      previewEl.innerHTML =
        '<div class="preview-stage">' +
          '<div class="preview-graphic">' + Covers.getGraphicSvg(state.finish === 'black' ? 'settings-black' : 'settings-silver', 'pv-set-' + state.finish) + '</div>' +
          '<div class="preview-caption" style="margin-top:4px;">' +
            '<div class="preview-caption-title">' + (state.finish === 'black' ? 'Matte Black' : 'Silver') + '</div>' +
            '<div class="preview-caption-sub">' + escHtml('Click ' + (state.clickEnabled ? 'On' : 'Off') + ' · ' + getBacklightLabel(state.backlight)) + '</div>' +
          '</div>' +
        '</div>';
    } else {
      previewEl.innerHTML =
        '<div class="preview-stage">' +
          '<div class="preview-graphic">' + Covers.getGraphicSvg('shuffle', 'pv-shuf') + '</div>' +
          '<div class="preview-caption" style="margin-top:4px;">' +
            '<div class="preview-caption-title">Shuffle</div>' +
            '<div class="preview-caption-sub">' + Tracks.tracks.length + ' Nostalgic Tracks</div>' +
          '</div>' +
        '</div>';
    }
  }

  function updateRootPreview() {
    var view = currentView();
    if (view.type === 'root' && activeRefs.preview) {
      renderRootPreviewInto(activeRefs.preview, view.index);
    }
  }

  function renderViewInPlace() {
    var view = currentView();
    if (view.type === 'root' && activeRefs.listWrap) {
      activeRefs.listWrap.innerHTML = buildListMarkup(getMenuItems(view), view);
      renderRootPreviewInto(activeRefs.preview, view.index);
    } else if (view.type === 'nowPlaying') {
      syncNowPlayingRefs(activeRefs, false);
    } else if (view.type === 'brick') {
      /* canvas manages its own frame */
    } else if (view.type === 'about') {
      var built = buildViewElement(view);
      viewportEl.innerHTML = '';
      built.el.classList.add('is-active');
      viewportEl.appendChild(built.el);
      activeViewEl = built.el;
      activeRefs = built.refs;
    } else if (activeRefs.listWrap) {
      activeRefs.listWrap.innerHTML = buildListMarkup(getMenuItems(view), view);
    }
    updateStatusBar();
  }

  function syncNowPlayingRefs(refs, checkMarquee) {
    if (!refs || !refs.barFill) return;
    var track = getActiveTrack();
    var aState = Audio.getState();
    var dur = aState.duration || track.durationSec || 1;
    var cur = Math.max(0, Math.min(dur, aState.currentTime || 0));

    if (refs.lastTrackId !== track.id) {
      transitionSeq++;
      refs.artCard.innerHTML = Covers.getCoverSvg(track.coverId, 'np-main-' + transitionSeq);
      refs.artRefl.innerHTML = Covers.getCoverSvg(track.coverId, 'np-refl-' + transitionSeq);
      refs.title.textContent = track.title;
      refs.artist.textContent = track.artist;
      refs.album.textContent = track.album;
      refs.genre.textContent = track.genre;
      refs.lastTrackId = track.id;
      checkMarquee = true;
    }

    if (checkMarquee) {
      refs.title.classList.remove('is-marquee');
      var wrap = refs.title.parentElement;
      if (wrap && refs.title.scrollWidth > wrap.clientWidth + 2) {
        refs.title.classList.add('is-marquee');
      }
    }

    refs.counter.textContent = (state.queueIndex + 1) + ' of ' + state.queueIds.length;
    var badgeHtml = '';
    if (state.shuffle) badgeHtml += '<span class="np-badge-pill">SHUF</span>';
    if (state.repeat === 'one') badgeHtml += '<span class="np-badge-pill">RPT 1</span>';
    else if (state.repeat === 'all') badgeHtml += '<span class="np-badge-pill">RPT</span>';
    refs.badges.innerHTML = badgeHtml;

    refs.eq.classList.toggle('is-playing', Boolean(aState.playing) && state.seekDir === 0);

    if (state.seekDir !== 0) {
      refs.seekInd.hidden = false;
      refs.seekInd.textContent = state.seekDir > 0 ? 'FF »' : '« RW';
      refs.genre.hidden = true;
    } else {
      refs.seekInd.hidden = true;
      refs.genre.hidden = false;
    }

    if (state.volumeOverlay) {
      var volPct = Math.round(state.volume * 100);
      refs.barFill.classList.add('is-volume');
      refs.barFill.style.width = volPct + '%';
      refs.diamond.hidden = true;
      refs.volLow.hidden = false;
      refs.volHigh.hidden = false;
      refs.timeLeft.textContent = 'Volume';
      refs.timeRight.textContent = volPct + '%';
      refs.barHint.hidden = true;
    } else {
      var pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
      refs.barFill.classList.remove('is-volume');
      refs.barFill.style.width = pct + '%';
      refs.volLow.hidden = true;
      refs.volHigh.hidden = true;
      refs.timeLeft.textContent = Tracks.formatDuration(cur);
      refs.timeRight.textContent = formatRemaining(cur, dur);
      if (state.scrubMode) {
        refs.diamond.hidden = false;
        refs.diamond.style.left = pct + '%';
        refs.barHint.hidden = false;
        refs.barHint.textContent = 'SCRUB';
      } else {
        refs.diamond.hidden = true;
        refs.barHint.hidden = true;
      }
    }
  }

  /* ---------- Screen Transitions ---------- */
  function clearTransitionTimers() {
    while (cleanupTimers.length) {
      window.clearTimeout(cleanupTimers.pop());
    }
    Array.prototype.slice.call(viewportEl.children).forEach(function (child) {
      if (child !== activeViewEl) {
        child.remove();
      } else {
        child.classList.remove('slide-in-right', 'slide-out-left', 'slide-in-left', 'slide-out-right');
      }
    });
  }

  function transitionTo(direction) {
    clearTransitionTimers();
    transitionSeq++;
    var view = currentView();
    var oldEl = activeViewEl;
    var built = buildViewElement(view);
    activeViewEl = built.el;
    activeRefs = built.refs;

    if (direction === 'none' || !oldEl) {
      viewportEl.innerHTML = '';
      built.el.classList.add('is-active');
      viewportEl.appendChild(built.el);
      afterViewMounted(view);
      updateStatusBar();
      return;
    }

    var inCls = direction === 'push' ? 'slide-in-right' : 'slide-in-left';
    var outCls = direction === 'push' ? 'slide-out-left' : 'slide-out-right';

    oldEl.classList.remove('is-active');
    oldEl.classList.add(outCls);
    built.el.classList.add(inCls);
    viewportEl.appendChild(built.el);

    if (view.type === 'brick') {
      afterViewMounted(view);
    }

    var mySeq = transitionSeq;
    var t = window.setTimeout(function () {
      if (oldEl && oldEl.parentNode) oldEl.remove();
      if (mySeq === transitionSeq) {
        built.el.classList.remove(inCls);
        built.el.classList.add('is-active');
        if (view.type === 'nowPlaying') {
          syncNowPlayingRefs(activeRefs, true);
        }
      }
    }, TRANSITION_MS + 15);
    cleanupTimers.push(t);
    updateStatusBar();
  }

  function afterViewMounted(view) {
    if (view.type === 'brick' && activeRefs.canvas) {
      Brick.mount(activeRefs.canvas, {
        onSfx: handleBrickSfx,
        onStateChange: function () { /* score persists inside brick.js */ }
      });
    }
  }

  function handleBrickSfx(type) {
    if (type === 'loseLife') Audio.playSfx('lifeLost');
    else if (type === 'levelClear') Audio.playSfx('levelUp');
    else if (type === 'armor') Audio.playSfx('brick');
    else if (type === 'launch' || type === 'pause' || type === 'resume' || type === 'click') Audio.playClick();
    else Audio.playSfx(type);
  }

  function pushView(viewDesc) {
    var prev = currentView();
    if (prev && prev.type === 'brick') {
      Brick.unmount();
    }
    if (viewDesc.type !== 'nowPlaying') {
      state.scrubMode = false;
      clearVolumeOverlay();
    }
    stack.push({
      type: viewDesc.type,
      title: viewDesc.title,
      index: 0,
      scrollTop: 0,
      playlistId: viewDesc.playlistId || null
    });
    transitionTo('push');
  }

  function popView() {
    if (stack.length <= 1) return false;
    var leaving = stack.pop();
    if (leaving.type === 'brick') {
      Brick.setMoveDir(0);
      Brick.unmount();
    }
    if (leaving.type === 'nowPlaying') {
      stopSeeking();
      state.scrubMode = false;
      clearVolumeOverlay();
    }
    transitionTo('pop');
    return true;
  }

  function popToRoot() {
    if (stack.length <= 1) return;
    var leaving = currentView();
    if (leaving.type === 'brick') {
      Brick.setMoveDir(0);
      Brick.unmount();
    }
    stopSeeking();
    state.scrubMode = false;
    clearVolumeOverlay();
    stack = [stack[0]];
    transitionTo('pop');
  }

  /* ---------- Playback & Queue Logic ---------- */
  function loadTrackById(trackId, queueIds, autoPlay) {
    var track = Tracks.getTrackById(trackId);
    if (!track) return;
    if (Array.isArray(queueIds) && queueIds.length > 0) {
      state.queueIds = queueIds.slice();
    }
    var idx = state.queueIds.indexOf(track.id);
    if (idx < 0) {
      state.queueIds = Tracks.tracks.map(function (t) { return t.id; });
      idx = state.queueIds.indexOf(track.id);
    }
    state.queueIndex = Math.max(0, idx);
    state.currentTrackId = track.id;
    state.scrubMode = false;
    stopSeeking();
    Audio.loadTrack(track, Boolean(autoPlay));
    updateStatusBar();
    if (currentView().type === 'nowPlaying') {
      syncNowPlayingRefs(activeRefs, true);
    } else if (currentView().type === 'root') {
      updateRootPreview();
    } else if (currentView().type === 'songs' || currentView().type === 'playlistDetail') {
      renderViewInPlace();
    }
  }

  function pickShuffleIndex(excludeIdx) {
    if (state.queueIds.length <= 1) return 0;
    var next = excludeIdx;
    var guard = 0;
    while (next === excludeIdx && guard < 12) {
      next = Math.floor(Math.random() * state.queueIds.length);
      guard++;
    }
    return next;
  }

  function advanceNext(forceAutoPlay) {
    var wasPlaying = Audio.getState().playing;
    var shouldPlay = forceAutoPlay || wasPlaying;
    var nextIdx;
    if (state.shuffle) {
      nextIdx = pickShuffleIndex(state.queueIndex);
    } else {
      nextIdx = (state.queueIndex + 1) % state.queueIds.length;
    }
    loadTrackById(state.queueIds[nextIdx], state.queueIds, shouldPlay);
  }

  function advancePrev() {
    var aState = Audio.getState();
    if (aState.currentTime > 3.0) {
      Audio.seek(0);
      if (currentView().type === 'nowPlaying') syncNowPlayingRefs(activeRefs, false);
      updateStatusBar();
      return;
    }
    var wasPlaying = aState.playing;
    var prevIdx = (state.queueIndex - 1 + state.queueIds.length) % state.queueIds.length;
    loadTrackById(state.queueIds[prevIdx], state.queueIds, wasPlaying);
  }

  function handleTrackEnded() {
    if (state.repeat === 'one') {
      Audio.seek(0);
      Audio.play();
    } else if (state.shuffle) {
      advanceNext(true);
    } else if (state.queueIndex < state.queueIds.length - 1) {
      loadTrackById(state.queueIds[state.queueIndex + 1], state.queueIds, true);
    } else if (state.repeat === 'all') {
      loadTrackById(state.queueIds[0], state.queueIds, true);
    } else {
      /* repeat === 'off' at end: remain paused */
    }
    updateStatusBar();
    if (currentView().type === 'nowPlaying') syncNowPlayingRefs(activeRefs, false);
  }

  function clearVolumeOverlay() {
    state.volumeOverlay = false;
    if (volumeTimer) {
      window.clearTimeout(volumeTimer);
      volumeTimer = null;
    }
  }

  function showVolumeOverlay() {
    state.volumeOverlay = true;
    if (volumeTimer) window.clearTimeout(volumeTimer);
    volumeTimer = window.setTimeout(function () {
      state.volumeOverlay = false;
      volumeTimer = null;
      if (currentView().type === 'nowPlaying') {
        syncNowPlayingRefs(activeRefs, false);
      }
    }, VOL_OVERLAY_MS);
  }

  function startSeeking(dir) {
    if (state.seekDir === dir) return;
    state.seekDir = dir;
    var aState = Audio.getState();
    if (!aState.playing && dir > 0) {
      Audio.play();
    } else if (!aState.playing && dir < 0) {
      Audio.play();
    }
    Audio.setScrubRate(dir > 0 ? FF_RATE : RW_RATE);
    updateStatusBar();
    if (currentView().type === 'nowPlaying') syncNowPlayingRefs(activeRefs, false);
  }

  function stopSeeking() {
    if (state.seekDir === 0) return;
    state.seekDir = 0;
    Audio.setScrubRate(1);
    updateStatusBar();
    if (currentView().type === 'nowPlaying') syncNowPlayingRefs(activeRefs, false);
  }

  /* ---------- Action Handlers ---------- */
  function handleWheelSteps(deltaSteps) {
    if (!deltaSteps || state.hold) {
      if (state.hold) flashLockIcon();
      return;
    }
    Audio.unlock();
    wakeBacklight();

    var view = currentView();
    if (view.type === 'brick') {
      Brick.stepWheel(deltaSteps);
      // Light wheel click feedback per detent
      clickFeedback();
      return;
    }

    if (view.type === 'nowPlaying') {
      if (state.scrubMode) {
        var cur = Audio.getState().currentTime;
        Audio.seek(cur + deltaSteps * SCRUB_STEP_SEC);
        clickFeedback();
        syncNowPlayingRefs(activeRefs, false);
      } else {
        var nextVol = Math.max(0, Math.min(1, state.volume + deltaSteps * 0.05));
        if (Math.abs(nextVol - state.volume) > 0.001) {
          state.volume = +nextVol.toFixed(2);
          Audio.setVolume(state.volume);
          savePrefs();
          clickFeedback();
        }
        showVolumeOverlay();
        syncNowPlayingRefs(activeRefs, false);
      }
      return;
    }

    if (view.type === 'about') {
      return;
    }

    var items = getMenuItems(view);
    if (!items.length) return;
    var nextIdx = Math.max(0, Math.min(items.length - 1, view.index + deltaSteps));
    if (nextIdx !== view.index) {
      var ticks = Math.min(4, Math.abs(nextIdx - view.index));
      view.index = nextIdx;
      renderViewInPlace();
      for (var i = 0; i < ticks; i++) {
        clickFeedback();
      }
    }
  }

  function handleSelect() {
    if (state.hold) {
      flashLockIcon();
      return;
    }
    Audio.unlock();
    wakeBacklight();

    var view = currentView();
    if (view.type === 'brick') {
      Brick.primaryAction();
      return;
    }
    if (view.type === 'nowPlaying') {
      clearVolumeOverlay();
      state.scrubMode = !state.scrubMode;
      syncNowPlayingRefs(activeRefs, false);
      return;
    }
    if (view.type === 'about') {
      popView();
      return;
    }

    var items = getMenuItems(view);
    var item = items[view.index];
    if (!item) return;

    if (view.type === 'root') {
      if (item.id === 'music') pushView({ type: 'music', title: 'Music' });
      else if (item.id === 'nowPlaying') pushView({ type: 'nowPlaying', title: 'Now Playing' });
      else if (item.id === 'extras') pushView({ type: 'extras', title: 'Extras' });
      else if (item.id === 'settings') pushView({ type: 'settings', title: 'Settings' });
      else if (item.id === 'shuffle') startShuffleAll();
    } else if (view.type === 'music') {
      if (item.id === 'songs') pushView({ type: 'songs', title: 'Songs' });
      else if (item.id === 'playlists') pushView({ type: 'playlists', title: 'Playlists' });
      else if (item.id === 'shuffle') startShuffleAll();
    } else if (view.type === 'songs') {
      loadTrackById(item.trackId, Tracks.tracks.map(function (t) { return t.id; }), true);
      pushView({ type: 'nowPlaying', title: 'Now Playing' });
    } else if (view.type === 'playlists') {
      var pl = Tracks.getPlaylistById(item.playlistId);
      if (pl) {
        pushView({ type: 'playlistDetail', title: pl.name, playlistId: pl.id });
      }
    } else if (view.type === 'playlistDetail') {
      var plObj = Tracks.getPlaylistById(view.playlistId);
      var qIds = plObj ? plObj.trackIds.slice() : Tracks.tracks.map(function (t) { return t.id; });
      loadTrackById(item.trackId, qIds, true);
      pushView({ type: 'nowPlaying', title: 'Now Playing' });
    } else if (view.type === 'extras') {
      if (item.id === 'brick') pushView({ type: 'brick', title: 'Brick' });
    } else if (view.type === 'settings') {
      if (item.id === 'finish') {
        applyFinish(state.finish === 'silver' ? 'black' : 'silver');
      } else if (item.id === 'clickSound') {
        state.clickEnabled = !state.clickEnabled;
        Audio.setClickEnabled(state.clickEnabled);
        savePrefs();
        renderViewInPlace();
      } else if (item.id === 'backlight') {
        pushView({ type: 'backlight', title: 'Backlight' });
      } else if (item.id === 'shuffle') {
        state.shuffle = !state.shuffle;
        savePrefs();
        renderViewInPlace();
      } else if (item.id === 'repeat') {
        state.repeat = state.repeat === 'off' ? 'all' : (state.repeat === 'all' ? 'one' : 'off');
        savePrefs();
        renderViewInPlace();
      } else if (item.id === 'about') {
        pushView({ type: 'about', title: 'About' });
      }
    } else if (view.type === 'backlight') {
      applyBacklight(item.id);
      renderViewInPlace();
    }
  }

  function startShuffleAll() {
    var allIds = Tracks.tracks.map(function (t) { return t.id; });
    state.shuffle = true;
    savePrefs();
    var idx = Math.floor(Math.random() * allIds.length);
    loadTrackById(allIds[idx], allIds, true);
    pushView({ type: 'nowPlaying', title: 'Now Playing' });
  }

  function handleMenuAction() {
    if (state.hold) {
      flashLockIcon();
      return;
    }
    Audio.unlock();
    wakeBacklight();
    clickFeedback();
    popView();
  }

  function handlePlayPause() {
    if (state.hold) {
      flashLockIcon();
      return;
    }
    Audio.unlock();
    wakeBacklight();
    if (currentView().type === 'brick') {
      Brick.togglePause();
      return;
    }
    Audio.toggle();
    updateStatusBar();
    if (currentView().type === 'nowPlaying') syncNowPlayingRefs(activeRefs, false);
    else if (currentView().type === 'root') updateRootPreview();
    else if (currentView().type === 'songs' || currentView().type === 'playlistDetail') renderViewInPlace();
  }

  function handleCardinalShortPress(action) {
    if (state.hold) {
      flashLockIcon();
      return;
    }
    Audio.unlock();
    wakeBacklight();
    if (action === 'menu') {
      clickFeedback();
      popView();
    } else if (action === 'play') {
      handlePlayPause();
    } else if (action === 'next') {
      clickFeedback();
      advanceNext(false);
    } else if (action === 'prev') {
      clickFeedback();
      advancePrev();
    } else if (action === 'select') {
      clickFeedback();
      handleSelect();
    }
  }

  /* ---------- Click Wheel Pointer & atan2 Gesture Engine ---------- */
  function clearPointerTimers() {
    if (pointerState.longPressTimer) {
      window.clearTimeout(pointerState.longPressTimer);
      pointerState.longPressTimer = null;
    }
    if (pointerState.menuHomeTimer) {
      window.clearTimeout(pointerState.menuHomeTimer);
      pointerState.menuHomeTimer = null;
    }
  }

  function clearPressedButtonClasses() {
    [btnMenuEl, btnPrevEl, btnNextEl, btnPlayEl, btnSelectEl].forEach(function (b) {
      b.classList.remove('is-pressed');
    });
  }

  function getButtonElByAction(action) {
    if (action === 'menu') return btnMenuEl;
    if (action === 'prev') return btnPrevEl;
    if (action === 'next') return btnNextEl;
    if (action === 'play') return btnPlayEl;
    if (action === 'select') return btnSelectEl;
    return null;
  }

  function detectCardinalAction(target, x, y, cx, cy) {
    var btn = target && target.closest ? target.closest('.wheel-btn') : null;
    if (btn && btn.dataset.action) return btn.dataset.action;
    var dx = x - cx;
    var dy = y - cy;
    var angle = Math.atan2(dy, dx); // -PI..PI, right=0, bottom=PI/2, top=-PI/2
    if (angle >= -2.15 && angle <= -0.99) return 'menu';
    if (angle >= -0.58 && angle <= 0.58) return 'next';
    if (angle >= 0.99 && angle <= 2.15) return 'play';
    if (angle >= 2.56 || angle <= -2.56) return 'prev';
    return null;
  }

  function onWheelPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.wheel-center')) {
      return; // handled by center button
    }
    Audio.unlock();
    wakeBacklight();

    var rect = clickWheelEl.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var outerR = rect.width / 2;
    var innerR = btnSelectEl.getBoundingClientRect().width / 2;
    var dist = Math.hypot(e.clientX - cx, e.clientY - cy);

    if (dist < innerR * 0.95 || dist > outerR * 1.12) return;

    e.preventDefault();
    if (state.hold) {
      flashLockIcon();
      return;
    }

    var startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    var action = detectCardinalAction(e.target, e.clientX, e.clientY, cx, cy);

    clearPointerTimers();
    pointerState.active = true;
    pointerState.pointerId = e.pointerId;
    pointerState.lastAngle = startAngle;
    pointerState.accumAngle = 0;
    pointerState.totalAbsAngle = 0;
    pointerState.isDragging = false;
    pointerState.pressedAction = action;
    pointerState.longPressFired = false;

    if (action) {
      var btnEl = getButtonElByAction(action);
      if (btnEl) btnEl.classList.add('is-pressed');

      if (action === 'next' || action === 'prev') {
        pointerState.longPressTimer = window.setTimeout(function () {
          if (!pointerState.active || pointerState.isDragging) return;
          pointerState.longPressFired = true;
          startSeeking(action === 'next' ? 1 : -1);
        }, LONG_PRESS_MS);
      } else if (action === 'menu') {
        pointerState.menuHomeTimer = window.setTimeout(function () {
          if (!pointerState.active || pointerState.isDragging) return;
          pointerState.longPressFired = true;
          clickFeedback();
          popToRoot();
        }, MENU_HOME_MS);
      }
    }

    if (clickWheelEl.setPointerCapture) {
      try { clickWheelEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }
  }

  function onWheelPointerMove(e) {
    if (!pointerState.active || e.pointerId !== pointerState.pointerId) return;

    var rect = clickWheelEl.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var innerR = btnSelectEl.getBoundingClientRect().width / 2;
    var dist = Math.hypot(e.clientX - cx, e.clientY - cy);
    if (dist < innerR * 0.65) return;

    var angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    var delta = angle - pointerState.lastAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;

    pointerState.lastAngle = angle;
    pointerState.accumAngle += delta;
    pointerState.totalAbsAngle += Math.abs(delta);

    if (!pointerState.isDragging && pointerState.totalAbsAngle > DRAG_SLOP_RAD && !pointerState.longPressFired) {
      pointerState.isDragging = true;
      clearPointerTimers();
      clearPressedButtonClasses();
      clickWheelEl.classList.add('is-dragging');
    }

    if (pointerState.isDragging) {
      if (Math.abs(pointerState.accumAngle) >= WHEEL_STEP_RAD) {
        var steps = pointerState.accumAngle > 0
          ? Math.floor(pointerState.accumAngle / WHEEL_STEP_RAD)
          : Math.ceil(pointerState.accumAngle / WHEEL_STEP_RAD);
        pointerState.accumAngle -= steps * WHEEL_STEP_RAD;
        handleWheelSteps(steps);
      }
    }
  }

  function onWheelPointerUp(e) {
    if (!pointerState.active || (e.pointerId !== undefined && e.pointerId !== pointerState.pointerId)) return;

    var wasDragging = pointerState.isDragging;
    var wasLongPress = pointerState.longPressFired;
    var action = pointerState.pressedAction;

    clearPointerTimers();
    clearPressedButtonClasses();
    clickWheelEl.classList.remove('is-dragging');

    pointerState.active = false;
    pointerState.pointerId = null;
    pointerState.isDragging = false;
    pointerState.pressedAction = null;
    pointerState.longPressFired = false;
    pointerState.suppressClickUntil = performance.now() + 260;

    if (clickWheelEl.releasePointerCapture && e.pointerId !== undefined) {
      try { clickWheelEl.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }

    if (state.seekDir !== 0) {
      stopSeeking();
      return;
    }
    if (wasLongPress || wasDragging) {
      return;
    }
    if (action) {
      handleCardinalShortPress(action);
    }
  }

  clickWheelEl.addEventListener('pointerdown', onWheelPointerDown);
  clickWheelEl.addEventListener('pointermove', onWheelPointerMove);
  clickWheelEl.addEventListener('pointerup', onWheelPointerUp);
  clickWheelEl.addEventListener('pointercancel', onWheelPointerUp);

  /* Center Select button */
  btnSelectEl.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();
    Audio.unlock();
    wakeBacklight();
    if (state.hold) {
      flashLockIcon();
      return;
    }
    btnSelectEl.classList.add('is-pressed');
  });
  btnSelectEl.addEventListener('pointerup', function (e) {
    e.stopPropagation();
    btnSelectEl.classList.remove('is-pressed');
    btnSelectEl.blur();
    pointerState.suppressClickUntil = performance.now() + 260;
    if (!state.hold) {
      handleCardinalShortPress('select');
    }
  });
  btnSelectEl.addEventListener('pointercancel', function () {
    btnSelectEl.classList.remove('is-pressed');
  });

  /* Synthetic/accessibility click fallback (skips clicks that already ran via pointerup) */
  [
    [btnMenuEl, 'menu'],
    [btnPrevEl, 'prev'],
    [btnNextEl, 'next'],
    [btnPlayEl, 'play'],
    [btnSelectEl, 'select']
  ].forEach(function (pair) {
    pair[0].addEventListener('click', function (e) {
      if (performance.now() < pointerState.suppressClickUntil) {
        e.preventDefault();
        return;
      }
      if (e.detail === 0 || !pointerState.active) {
        handleCardinalShortPress(pair[1]);
      }
      if (e.detail > 0) pair[0].blur();
    });
  });

  /* Hold switch */
  holdSwitchEl.addEventListener('click', function (e) {
    toggleHold();
    if (e.detail > 0) holdSwitchEl.blur();
  });

  /* Quick finish chips in subtle desk legend */
  finishChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      Audio.unlock();
      wakeBacklight();
      applyFinish(chip.dataset.setFinish);
      clickFeedback();
    });
  });

  /* ---------- Mouse Wheel Support ---------- */
  window.addEventListener('wheel', function (e) {
    e.preventDefault();
    Audio.unlock();
    wakeBacklight();
    if (state.hold) {
      flashLockIcon();
      return;
    }
    var raw = e.deltaY;
    if (e.deltaMode === 1) raw *= 32;
    else if (e.deltaMode === 2) raw *= 180;

    if (Math.abs(raw) >= 40) {
      var steps = raw > 0 ? Math.min(3, Math.round(raw / 60) || 1) : Math.max(-3, Math.round(raw / 60) || -1);
      wheelAccumPx = 0;
      handleWheelSteps(steps);
    } else {
      wheelAccumPx += raw;
      if (Math.abs(wheelAccumPx) >= 34) {
        var dir = wheelAccumPx > 0 ? 1 : -1;
        wheelAccumPx -= dir * 34;
        handleWheelSteps(dir);
      }
    }
  }, { passive: false });

  /* ---------- Keyboard Controls ---------- */
  function syncBrickHeldDir() {
    var d = 0;
    if (brickHeldDirs.left && !brickHeldDirs.right) d = -1;
    else if (brickHeldDirs.right && !brickHeldDirs.left) d = 1;
    Brick.setMoveDir(d);
  }

  window.addEventListener('keydown', function (e) {
    var key = e.key;
    var isNavKey = [
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Enter', ' ', 'Escape', 'Backspace', 'm', 'M'
    ].indexOf(key) >= 0;
    if (!isNavKey) return;

    e.preventDefault();
    Audio.unlock();
    wakeBacklight();

    if (state.hold) {
      flashLockIcon();
      return;
    }

    var view = currentView();

    if (view.type === 'brick') {
      if (key === 'ArrowLeft' || key === 'ArrowUp') {
        brickHeldDirs.left = true;
        syncBrickHeldDir();
        return;
      }
      if (key === 'ArrowRight' || key === 'ArrowDown') {
        brickHeldDirs.right = true;
        syncBrickHeldDir();
        return;
      }
    }

    if (key === 'ArrowUp') {
      if (view.type === 'nowPlaying') {
        handleWheelSteps(1); // Up raises volume / scrubs forward
      } else {
        handleWheelSteps(-1); // Up moves selection up
      }
    } else if (key === 'ArrowDown') {
      if (view.type === 'nowPlaying') {
        handleWheelSteps(-1); // Down lowers volume / scrubs back
      } else {
        handleWheelSteps(1); // Down moves selection down
      }
    } else if (key === 'Enter' && !e.repeat) {
      flashButton(btnSelectEl, 130);
      clickFeedback();
      handleSelect();
    } else if (key === ' ' && !e.repeat) {
      flashButton(btnPlayEl, 130);
      handlePlayPause();
    } else if ((key === 'Escape' || key === 'Backspace' || key === 'm' || key === 'M') && !e.repeat) {
      flashButton(btnMenuEl, 130);
      handleMenuAction();
    } else if ((key === 'ArrowRight' || key === 'ArrowLeft') && !e.repeat) {
      var dir = key === 'ArrowRight' ? 1 : -1;
      if (view.type === 'nowPlaying' && state.scrubMode) {
        handleWheelSteps(dir);
        return;
      }
      flashButton(dir > 0 ? btnNextEl : btnPrevEl, 130);
      keyHoldState.dir = dir;
      keyHoldState.seeking = false;
      if (keyHoldState.timer) window.clearTimeout(keyHoldState.timer);
      keyHoldState.timer = window.setTimeout(function () {
        keyHoldState.seeking = true;
        startSeeking(dir);
      }, LONG_PRESS_MS);
    }
  });

  window.addEventListener('keyup', function (e) {
    var key = e.key;
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      if (brickHeldDirs.left) {
        brickHeldDirs.left = false;
        syncBrickHeldDir();
      }
    }
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      if (brickHeldDirs.right) {
        brickHeldDirs.right = false;
        syncBrickHeldDir();
      }
    }
    if ((key === 'ArrowRight' || key === 'ArrowLeft') && keyHoldState.dir !== 0) {
      var dir = keyHoldState.dir;
      var wasSeeking = keyHoldState.seeking;
      if (keyHoldState.timer) {
        window.clearTimeout(keyHoldState.timer);
        keyHoldState.timer = null;
      }
      keyHoldState.dir = 0;
      keyHoldState.seeking = false;
      if (wasSeeking) {
        stopSeeking();
      } else if (!state.hold) {
        clickFeedback();
        if (dir > 0) advanceNext(false);
        else advancePrev();
      }
    }
  });

  /* ---------- Progress & Status Poll ---------- */
  Audio.onEnded(handleTrackEnded);

  function startProgressLoop() {
    if (progressTimer) window.clearInterval(progressTimer);
    progressTimer = window.setInterval(function () {
      var view = currentView();
      if (view.type === 'nowPlaying') {
        syncNowPlayingRefs(activeRefs, false);
      } else if (view.type === 'root' && view.index === 1 && Audio.getState().playing) {
        updateRootPreview();
      }
      updateStatusBar();
    }, 120);
  }

  /* ---------- Initialization ---------- */
  function init() {
    Audio.setClickEnabled(state.clickEnabled);
    Audio.setVolume(state.volume);
    Audio.loadTrack(getActiveTrack(), false);

    applyFinish(state.finish);
    applyBacklight(state.backlight);

    transitionTo('none');
    startProgressLoop();
  }

  /* Clean read-only/helper API for debugging & automated assertions */
  window.IPodApp = {
    getState: function () {
      var view = currentView();
      return {
        finish: state.finish,
        clickEnabled: state.clickEnabled,
        backlight: state.backlight,
        backlightAsleep: backlightAsleep,
        hold: state.hold,
        shuffle: state.shuffle,
        repeat: state.repeat,
        volume: state.volume,
        scrubMode: state.scrubMode,
        volumeOverlay: state.volumeOverlay,
        seekDir: state.seekDir,
        currentTrackId: state.currentTrackId,
        queueIndex: state.queueIndex,
        queueLength: state.queueIds.length,
        viewType: view.type,
        viewTitle: view.title,
        viewIndex: view.index,
        stackDepth: stack.length,
        audio: Audio.getState(),
        clickCount: Audio.getClickCount(),
        brick: Brick.getState()
      };
    },
    setFinish: applyFinish,
    toggleHold: toggleHold
  };

  init();
})();
