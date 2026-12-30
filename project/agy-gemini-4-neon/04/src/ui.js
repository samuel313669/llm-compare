/**
 * Luxury Openworked Tourbillon Mechanical Watch Simulator — UI Controller
 *
 * Pure vanilla JS IIFE attaching `WatchApp.UI` onto `window.WatchApp`.
 * Wires theme switches, time mode controls, Super-LumiNova darkroom toggle,
 * bidirectional simulator state sync, direct canvas parallax & crown winding
 * micro-interactions, keyboard shortcuts, and responsive ResizeObserver sizing.
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var WIND_AMOUNT = 0.14;
  var TOAST_DURATION_MS = 1600;
  var CROWN_TOOLTIP = '点击表冠手动上链';
  var DEFAULT_MAX_POWER_HOURS = 72;

  var activeState = null;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function isEditableTarget(target) {
    if (!target || target.nodeType !== 1) return false;
    var tag = target.tagName ? target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (target.isContentEditable) {
      return true;
    }
    return false;
  }

  function hitTestCrownAtClient(sim, clientX, clientY) {
    if (
      !sim ||
      typeof sim.canvasPointToWatchCoords !== 'function' ||
      !WatchApp.CaseDial ||
      typeof WatchApp.CaseDial.hitTestCrown !== 'function'
    ) {
      return false;
    }
    var pt = sim.canvasPointToWatchCoords(clientX, clientY);
    if (!pt) return false;
    return Boolean(WatchApp.CaseDial.hitTestCrown(pt.x, pt.y));
  }

  function getPowerReserveDisplay(sim) {
    var maxHours = DEFAULT_MAX_POWER_HOURS;
    var hours = null;

    if (sim && sim.timeEngine) {
      var snap =
        typeof sim.timeEngine.getSnapshot === 'function'
          ? sim.timeEngine.getSnapshot()
          : null;
      if (
        snap &&
        typeof snap.maxPowerReserveHours === 'number' &&
        isFinite(snap.maxPowerReserveHours) &&
        snap.maxPowerReserveHours > 0
      ) {
        maxHours = snap.maxPowerReserveHours;
      }
      // Prefer post-winding target reserve so the toast immediately reflects the new charge
      if (
        typeof sim.timeEngine._targetPowerReserve === 'number' &&
        isFinite(sim.timeEngine._targetPowerReserve)
      ) {
        hours = sim.timeEngine._targetPowerReserve * maxHours;
      } else if (
        snap &&
        typeof snap.powerReserveHours === 'number' &&
        isFinite(snap.powerReserveHours)
      ) {
        hours = snap.powerReserveHours;
      }
    }

    if (hours === null && sim && typeof sim.getStateSummary === 'function') {
      var summary = sim.getStateSummary();
      if (summary) {
        if (
          typeof summary.powerReserveHours === 'number' &&
          isFinite(summary.powerReserveHours)
        ) {
          hours = summary.powerReserveHours;
        } else if (
          typeof summary.powerReserve === 'number' &&
          isFinite(summary.powerReserve)
        ) {
          hours = summary.powerReserve * maxHours;
        }
      }
    }

    if (hours === null) {
      hours = maxHours;
    }

    var maxRounded = Math.round(maxHours);
    var hoursRounded = clamp(Math.round(hours), 0, maxRounded);
    return {
      hours: hoursRounded,
      maxHours: maxRounded
    };
  }

  function ensureCrownToast(shell) {
    if (!shell || typeof document === 'undefined') return null;
    var existing = shell.querySelector('.crown-toast');
    if (existing) return existing;
    var el = document.createElement('div');
    el.className = 'crown-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.setAttribute('aria-hidden', 'true');
    shell.appendChild(el);
    return el;
  }

  function destroy() {
    if (!activeState) return;
    var st = activeState;
    st.alive = false;

    if (st.toastTimer !== null) {
      global.clearTimeout(st.toastTimer);
      st.toastTimer = null;
    }

    for (var i = 0; i < st.cleanups.length; i++) {
      try {
        st.cleanups[i]();
      } catch (err) {
        // Ignore teardown errors
      }
    }

    if (st.resizeObserver) {
      try {
        st.resizeObserver.disconnect();
      } catch (err) {
        // Ignore observer disconnect errors
      }
      st.resizeObserver = null;
    }

    activeState = null;
  }

  function showCrownToast(message) {
    if (!activeState || !activeState.toastEl) return;
    var st = activeState;
    var toastEl = st.toastEl;

    toastEl.textContent = message;
    toastEl.classList.add('visible');
    toastEl.setAttribute('aria-hidden', 'false');

    if (st.toastTimer !== null) {
      global.clearTimeout(st.toastTimer);
    }

    st.toastTimer = global.setTimeout(function () {
      st.toastTimer = null;
      if (!st.alive) return;
      toastEl.classList.remove('visible');
      toastEl.setAttribute('aria-hidden', 'true');
    }, TOAST_DURATION_MS);
  }

  function init(sim) {
    if (typeof document === 'undefined') return null;

    var simulator = sim || WatchApp.instance || global.__WATCH_SIM__;
    if (!simulator) return null;

    // Avoid duplicate bindings when already initialized for this simulator instance
    if (activeState && activeState.sim === simulator && activeState.alive) {
      if (typeof simulator.getStateSummary === 'function') {
        activeState.syncUI(simulator.getStateSummary());
      }
      return WatchApp.UI;
    }

    if (activeState) {
      destroy();
    }

    var canvas = simulator.canvas || document.getElementById('watch-canvas');
    var shell =
      document.getElementById('watch-shell') ||
      document.querySelector('.watch-shell') ||
      (canvas ? canvas.parentElement : null);

    var themeBtns = Array.prototype.slice.call(
      document.querySelectorAll('.theme-btn[data-theme]')
    );
    var modeBtns = Array.prototype.slice.call(
      document.querySelectorAll('.mode-btn[data-mode]')
    );
    var lumeBtn = document.getElementById('lume-toggle');
    var toastEl = ensureCrownToast(shell);

    var cleanups = [];
    var lastCrownHover = false;

    function addListener(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, handler, options);
      cleanups.push(function () {
        target.removeEventListener(type, handler, options);
      });
    }

    function syncUI(state) {
      if (!state) return;

      for (var i = 0; i < themeBtns.length; i++) {
        var tBtn = themeBtns[i];
        var isThemeActive = tBtn.getAttribute('data-theme') === state.themeId;
        tBtn.classList.toggle('active', isThemeActive);
        tBtn.setAttribute('aria-pressed', isThemeActive ? 'true' : 'false');
      }

      for (var j = 0; j < modeBtns.length; j++) {
        var mBtn = modeBtns[j];
        var isModeActive = mBtn.getAttribute('data-mode') === state.mode;
        mBtn.classList.toggle('active', isModeActive);
        mBtn.setAttribute('aria-pressed', isModeActive ? 'true' : 'false');
      }

      if (lumeBtn) {
        var isLume = Boolean(state.lumeEnabled);
        lumeBtn.classList.toggle('active', isLume);
        lumeBtn.setAttribute('aria-pressed', isLume ? 'true' : 'false');
      }
    }

    function updateCrownHover(hit) {
      var hovering = Boolean(hit);
      if (typeof simulator.setCrownHover === 'function') {
        simulator.setCrownHover(hovering);
      }
      if (canvas && hovering !== lastCrownHover) {
        lastCrownHover = hovering;
        canvas.classList.toggle('crown-hover', hovering);
        if (hovering) {
          canvas.setAttribute('title', CROWN_TOOLTIP);
        } else {
          canvas.removeAttribute('title');
        }
      }
    }

    function performCrownWind() {
      if (typeof simulator.windCrown === 'function') {
        simulator.windCrown(WIND_AMOUNT);
      }
      var info = getPowerReserveDisplay(simulator);
      showCrownToast(
        '表冠上链 · 动力储存 ' + info.hours + 'h / ' + info.maxHours + 'h'
      );
    }

    var st = {
      sim: simulator,
      canvas: canvas,
      shell: shell,
      toastEl: toastEl,
      toastTimer: null,
      resizeObserver: null,
      cleanups: cleanups,
      syncUI: syncUI,
      alive: true
    };
    activeState = st;

    // 1. Theme buttons (.theme-btn[data-theme])
    for (var t = 0; t < themeBtns.length; t++) {
      (function (btn) {
        addListener(btn, 'click', function () {
          var themeId = btn.getAttribute('data-theme');
          if (themeId && typeof simulator.setTheme === 'function') {
            simulator.setTheme(themeId);
          }
        });
      })(themeBtns[t]);
    }

    // 2. Time mode buttons (.mode-btn[data-mode])
    for (var m = 0; m < modeBtns.length; m++) {
      (function (btn) {
        addListener(btn, 'click', function () {
          var mode = btn.getAttribute('data-mode');
          if (mode && typeof simulator.setMode === 'function') {
            simulator.setMode(mode);
          }
        });
      })(modeBtns[m]);
    }

    // 3. Lume Mode toggle (#lume-toggle)
    if (lumeBtn) {
      addListener(lumeBtn, 'click', function () {
        if (typeof simulator.toggleLume === 'function') {
          simulator.toggleLume();
        }
      });
    }

    // 4. Bidirectional synchronization with simulator state
    if (typeof simulator.onChange === 'function') {
      simulator.onChange(function (nextState) {
        if (!st.alive) return;
        syncUI(nextState);
      });
    }
    if (typeof simulator.getStateSummary === 'function') {
      syncUI(simulator.getStateSummary());
    }

    // 5. Direct horological canvas micro-interactions
    if (canvas) {
      addListener(canvas, 'pointermove', function (e) {
        var rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          var nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
          var ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
          if (typeof simulator.setPointerParallax === 'function') {
            simulator.setPointerParallax(nx, ny);
          }
        }
        var hit = hitTestCrownAtClient(simulator, e.clientX, e.clientY);
        updateCrownHover(hit);
      });

      var resetCanvasPointer = function () {
        if (typeof simulator.setPointerParallax === 'function') {
          simulator.setPointerParallax(0, 0);
        }
        updateCrownHover(false);
      };

      addListener(canvas, 'pointerleave', resetCanvasPointer);
      addListener(canvas, 'pointercancel', resetCanvasPointer);

      addListener(canvas, 'click', function (e) {
        if (hitTestCrownAtClient(simulator, e.clientX, e.clientY)) {
          performCrownWind();
        }
      });
    }

    // 6. Keyboard shortcuts
    addListener(document, 'keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      var key = e.key;
      if (key === '1') {
        if (typeof simulator.setTheme === 'function') {
          simulator.setTheme('blue-gold');
        }
      } else if (key === '2') {
        if (typeof simulator.setTheme === 'function') {
          simulator.setTheme('black-steel');
        }
      } else if (key === '3') {
        if (typeof simulator.setTheme === 'function') {
          simulator.setTheme('ivory-vintage');
        }
      } else if (key === ' ' || key === 'Spacebar') {
        e.preventDefault();
        if (e.repeat) return;
        var currentMode =
          typeof simulator.getStateSummary === 'function'
            ? simulator.getStateSummary().mode
            : simulator.timeEngine && typeof simulator.timeEngine.getMode === 'function'
              ? simulator.timeEngine.getMode()
              : 'realtime';
        if (typeof simulator.setMode === 'function') {
          simulator.setMode(currentMode === 'demo' ? 'realtime' : 'demo');
        }
      } else if (key === 'l' || key === 'L') {
        if (e.repeat) return;
        if (typeof simulator.toggleLume === 'function') {
          simulator.toggleLume();
        }
      } else if (key === 'w' || key === 'W') {
        performCrownWind();
      }
    });

    // 7. Responsive ResizeObserver on #watch-shell
    if (shell && typeof global.ResizeObserver === 'function') {
      var ro = new global.ResizeObserver(function () {
        if (!st.alive) return;
        if (typeof simulator.resize === 'function') {
          simulator.resize();
        }
      });
      ro.observe(shell);
      st.resizeObserver = ro;
    }

    return WatchApp.UI;
  }

  WatchApp.UI = {
    init: init,
    destroy: destroy,
    showCrownToast: showCrownToast
  };

  function autoBoot() {
    var sim = WatchApp.instance || global.__WATCH_SIM__;
    if (sim) {
      init(sim);
      return true;
    }
    return false;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        if (!autoBoot()) {
          global.setTimeout(autoBoot, 0);
        }
      });
    } else if (!autoBoot()) {
      global.setTimeout(autoBoot, 0);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
