(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});
  var STORAGE_KEY = 'chronos_watch_theme';

  function safeReadStorage(key) {
    try {
      return global.localStorage ? global.localStorage.getItem(key) : null;
    } catch (_err) {
      return null;
    }
  }

  function safeWriteStorage(key, val) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, val);
    } catch (_err) {
      // ignore storage errors on restricted file:// contexts
    }
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function init(ctx) {
    var Themes = ns.Themes;
    var themeGroup = document.getElementById('theme-group');
    var modeGroup = document.getElementById('mode-group');
    var btnLume = document.getElementById('btn-lume');
    var statusBar = document.getElementById('status-bar');
    var windToast = document.getElementById('wind-toast');
    var crown = ctx.svg ? ctx.svg.querySelector('#watch-crown') : null;

    var toastTimer = 0;
    var lastStatusText = '';

    function showToast(text) {
      if (!windToast) return;
      windToast.textContent = text;
      windToast.classList.add('is-visible');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () {
        windToast.classList.remove('is-visible');
      }, 1600);
    }

    function syncThemeButtons(activeId) {
      if (!themeGroup) return;
      var btns = themeGroup.querySelectorAll('[data-theme-id]');
      for (var i = 0; i < btns.length; i++) {
        var active = btns[i].getAttribute('data-theme-id') === activeId;
        btns[i].classList.toggle('is-active', active);
        btns[i].setAttribute('aria-pressed', String(active));
      }
    }

    function syncModeButtons(activeMode) {
      if (!modeGroup) return;
      var btns = modeGroup.querySelectorAll('[data-mode]');
      for (var i = 0; i < btns.length; i++) {
        var active = btns[i].getAttribute('data-mode') === activeMode;
        btns[i].classList.toggle('is-active', active);
        btns[i].setAttribute('aria-pressed', String(active));
      }
    }

    function syncLumeButton(enabled) {
      if (!btnLume) return;
      btnLume.classList.toggle('is-active', !!enabled);
      btnLume.setAttribute('aria-pressed', String(!!enabled));
    }

    function chooseTheme(themeId) {
      var applied = ctx.applyTheme(themeId);
      syncThemeButtons(applied.id);
      safeWriteStorage(STORAGE_KEY, applied.id);
    }

    function chooseMode(mode) {
      var next = ctx.setMode(mode);
      syncModeButtons(next);
      if (next === 'demo') {
        showToast('已开启 60x 加速演示');
      } else {
        showToast('已同步系统实时时间');
      }
    }

    function toggleLume() {
      var next = ctx.setLume(!ctx.state.lume);
      syncLumeButton(next);
    }

    function handleWind() {
      var prev = ctx.getEngine() ? ctx.getEngine().getPowerReserve().hours : 0;
      var next = ctx.windCrown(18);
      if (next >= 71.95 && prev >= 71.95) {
        showToast('发条已满链 · 72h');
      } else {
        showToast('手动上链 · 动力 ' + next.toFixed(0) + 'h / 72h');
      }
    }

    // Build theme buttons dynamically from Themes registry
    if (themeGroup && Themes) {
      themeGroup.innerHTML = '';
      for (var i = 0; i < Themes.ORDER.length; i++) {
        var th = Themes.getTheme(Themes.ORDER[i]);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dock-btn';
        btn.setAttribute('data-theme-id', th.id);
        btn.setAttribute('title', th.subtitle || th.label);
        btn.setAttribute('aria-pressed', 'false');

        var swatch = document.createElement('span');
        swatch.className = 'theme-swatch';
        swatch.style.background = th.swatch;
        btn.appendChild(swatch);

        var label = document.createElement('span');
        label.textContent = th.label;
        btn.appendChild(label);

        (function (id) {
          btn.addEventListener('click', function () {
            chooseTheme(id);
          });
        })(th.id);

        themeGroup.appendChild(btn);
      }
    }

    // Wire mode buttons
    if (modeGroup) {
      var mBtns = modeGroup.querySelectorAll('[data-mode]');
      for (var m = 0; m < mBtns.length; m++) {
        (function (el) {
          el.addEventListener('click', function () {
            chooseMode(el.getAttribute('data-mode'));
          });
        })(mBtns[m]);
      }
    }

    // Wire lume toggle
    if (btnLume) {
      btnLume.addEventListener('click', toggleLume);
    }

    // Wire interactive crown winding
    if (crown) {
      crown.addEventListener('click', handleWind);
      crown.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          handleWind();
        }
      });
    }

    // Restore saved theme if valid
    var saved = safeReadStorage(STORAGE_KEY);
    if (saved && Themes && Object.prototype.hasOwnProperty.call(Themes.MAP, saved)) {
      ctx.applyTheme(saved);
    }
    syncThemeButtons(ctx.state.theme.id);
    syncModeButtons(ctx.state.mode);
    syncLumeButton(ctx.state.lume);

    // Subtle keyboard shortcuts (non-intrusive)
    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (ev.key === '1' && Themes && Themes.ORDER[0]) {
        chooseTheme(Themes.ORDER[0]);
      } else if (ev.key === '2' && Themes && Themes.ORDER[1]) {
        chooseTheme(Themes.ORDER[1]);
      } else if (ev.key === '3' && Themes && Themes.ORDER[2]) {
        chooseTheme(Themes.ORDER[2]);
      } else if (ev.key === 'l' || ev.key === 'L') {
        toggleLume();
      } else if (ev.key === 'f' || ev.key === 'F') {
        chooseMode(ctx.state.mode === 'demo' ? 'realtime' : 'demo');
      } else if (ev.key === 'w' || ev.key === 'W') {
        handleWind();
      }
    });

    function onFrame(frame) {
      if (!statusBar || !frame) return;
      var text;
      if (frame.mode === 'demo') {
        text = '60× 演示 · ' + frame.year + '-' + pad2(frame.month) + '-' + pad2(frame.dayOfMonth) +
          ' ' + pad2(frame.hours) + ':' + pad2(frame.minutes) + ':' + pad2(frame.seconds) +
          ' · 动力 ' + Math.round(frame.powerReserveHours) + 'H';
      } else {
        text = 'CHRONOS · SQUELETTE TOURBILLON';
      }
      if (text !== lastStatusText) {
        statusBar.textContent = text;
        lastStatusText = text;
      }
    }

    return {
      chooseTheme: chooseTheme,
      chooseMode: chooseMode,
      toggleLume: toggleLume,
      wind: handleWind,
      onFrame: onFrame
    };
  }

  ns.Controller = {
    init: init
  };
})(typeof window !== 'undefined' ? window : globalThis);
