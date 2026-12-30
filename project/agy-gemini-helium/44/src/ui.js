(function () {
  'use strict';

  const MODE_HINTS = Object.freeze({
    predator: '移动鼠标化身苍鹰驱散鸟群，移出画布后自动合拢',
    attractor: '移动鼠标散落暖光，鸟群将围绕盘旋飞舞',
    obstacle: '点击画布放置石柱障碍；右键或双击石柱可移除',
  });

  const SLIDER_SPECS = [
    {
      key: 'boidCount',
      sliderId: 'slider-count',
      valueId: 'val-count',
      format: (v) => String(Math.round(v)),
      parse: (v) => Math.round(Number(v)),
    },
    {
      key: 'separationWeight',
      sliderId: 'slider-separation',
      valueId: 'val-separation',
      format: (v) => Number(v).toFixed(2),
      parse: (v) => Number(v),
    },
    {
      key: 'alignmentWeight',
      sliderId: 'slider-alignment',
      valueId: 'val-alignment',
      format: (v) => Number(v).toFixed(2),
      parse: (v) => Number(v),
    },
    {
      key: 'cohesionWeight',
      sliderId: 'slider-cohesion',
      valueId: 'val-cohesion',
      format: (v) => Number(v).toFixed(2),
      parse: (v) => Number(v),
    },
    {
      key: 'perceptionRadius',
      sliderId: 'slider-perception',
      valueId: 'val-perception',
      format: (v) => `${Math.round(v)} px`,
      parse: (v) => Math.round(Number(v)),
    },
    {
      key: 'maxSpeed',
      sliderId: 'slider-speed',
      valueId: 'val-speed',
      format: (v) => Number(v).toFixed(1),
      parse: (v) => Number(v),
    },
    {
      key: 'trailLength',
      sliderId: 'slider-trail',
      valueId: 'val-trail',
      format: (v) => String(Math.round(v)),
      parse: (v) => Math.round(Number(v)),
    },
  ];

  function updateSliderFill(input) {
    if (!input) return;
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const span = max - min;
    const pct = span > 0 ? Math.max(0, Math.min(100, ((val - min) / span) * 100)) : 0;
    input.style.setProperty('--pct', `${pct.toFixed(2)}%`);
  }

  function vecMag(vec) {
    if (!vec) return 0;
    return Math.hypot(vec.x || 0, vec.y || 0);
  }

  function boot() {
    const canvas = document.getElementById('sky-canvas');
    if (!canvas || !window.BoidsSim || !window.MurmurationRenderer) {
      return;
    }

    const { DEFAULT_PARAMS, BoidSimulation } = window.BoidsSim;
    const MurmurationRenderer = window.MurmurationRenderer;

    const getViewportSize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
      const height = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
      return { width, height, dpr };
    };

    const initial = getViewportSize();
    const sim = new BoidSimulation(initial.width, initial.height, Object.assign({}, DEFAULT_PARAMS));
    const renderer = new MurmurationRenderer(canvas, sim);

    let lastWidth = 0;
    let lastHeight = 0;
    let lastDpr = 0;

    function handleResize(force) {
      const { width, height, dpr } = getViewportSize();
      if (!force && width === lastWidth && height === lastHeight && dpr === lastDpr) {
        return;
      }
      lastWidth = width;
      lastHeight = height;
      lastDpr = dpr;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      sim.resize(width, height);
      renderer.resize(width, height, dpr);
    }

    handleResize(true);

    // Cache DOM elements
    const elFps = document.getElementById('fps-value');
    const elBirdHud = document.getElementById('bird-count-hud');
    const elPanel = document.getElementById('control-panel');
    const elPanelToggle = document.getElementById('panel-toggle');
    const elPanelBody = document.getElementById('panel-body');
    const elToggleDebug = document.getElementById('toggle-debug');
    const elBtnNextFocal = document.getElementById('btn-next-focal');
    const elBtnPause = document.getElementById('btn-pause');
    const elBtnPauseLabel = elBtnPause ? elBtnPause.querySelector('.btn-label') : null;
    const elBtnClearObstacles = document.getElementById('btn-clear-obstacles');
    const elObstacleBadge = document.getElementById('obstacle-count-badge');
    const elBtnReset = document.getElementById('btn-reset');
    const elModeHint = document.getElementById('mode-hint');
    const elDebugLegend = document.getElementById('debug-legend');
    const elDbgFocal = document.getElementById('dbg-focal-label');
    const elDbgNeighbors = document.getElementById('dbg-neighbors');
    const elDbgSep = document.getElementById('dbg-sep');
    const elDbgAli = document.getElementById('dbg-ali');
    const elDbgCoh = document.getElementById('dbg-coh');
    const elDbgInt = document.getElementById('dbg-int');
    const elDbgTotal = document.getElementById('dbg-total');
    const elDbgSpeed = document.getElementById('dbg-speed');

    const modeButtons = Array.from(document.querySelectorAll('#mode-bar [data-mode]'));
    const sliderEntries = SLIDER_SPECS.map((spec) => ({
      spec,
      input: document.getElementById(spec.sliderId),
      output: document.getElementById(spec.valueId),
    }));

    function syncObstacleBadge() {
      if (!elObstacleBadge) return;
      const count = sim.obstacles.length;
      elObstacleBadge.textContent = String(count);
      elObstacleBadge.hidden = count === 0;
    }

    function syncDebugLegend(force) {
      if (!elDebugLegend) return;
      const active = Boolean(sim.params.debugMode);
      elDebugLegend.hidden = !active;
      if (!active) return;

      const info = sim.debugInfo;
      if (!info && !force) return;

      if (elDbgFocal) {
        const idx = info ? info.index : sim.focalIndex;
        elDbgFocal.textContent = `焦点 #${idx}`;
      }
      if (!info) return;

      if (elDbgNeighbors) {
        const nCount = info.counts ? info.counts.totalNeighbors : (info.neighbors ? info.neighbors.length : 0);
        elDbgNeighbors.textContent = String(nCount);
      }
      const f = info.forces || {};
      if (elDbgSep) elDbgSep.textContent = vecMag(f.separation).toFixed(3);
      if (elDbgAli) elDbgAli.textContent = vecMag(f.alignment).toFixed(3);
      if (elDbgCoh) elDbgCoh.textContent = vecMag(f.cohesion).toFixed(3);
      if (elDbgInt) {
        const ix = (f.interaction ? f.interaction.x : 0) + (f.boundary ? f.boundary.x : 0);
        const iy = (f.interaction ? f.interaction.y : 0) + (f.boundary ? f.boundary.y : 0);
        elDbgInt.textContent = Math.hypot(ix, iy).toFixed(3);
      }
      if (elDbgTotal) elDbgTotal.textContent = vecMag(f.total).toFixed(3);
      if (elDbgSpeed) elDbgSpeed.textContent = Number(info.speed || 0).toFixed(2);
    }

    function syncUI() {
      const p = sim.params;

      for (let i = 0; i < sliderEntries.length; i++) {
        const { spec, input, output } = sliderEntries[i];
        const value = p[spec.key];
        if (input && value !== undefined) {
          input.value = String(value);
          updateSliderFill(input);
        }
        if (output && value !== undefined) {
          output.textContent = spec.format(value);
        }
      }

      if (elBirdHud) {
        elBirdHud.textContent = `${sim.count} 只`;
      }

      canvas.dataset.mode = p.mode;
      for (let i = 0; i < modeButtons.length; i++) {
        const btn = modeButtons[i];
        const isActive = btn.dataset.mode === p.mode;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      }

      if (elModeHint && MODE_HINTS[p.mode]) {
        elModeHint.textContent = MODE_HINTS[p.mode];
      }

      if (elToggleDebug) {
        elToggleDebug.setAttribute('aria-pressed', String(Boolean(p.debugMode)));
      }

      if (elBtnPause) {
        const paused = Boolean(p.paused);
        elBtnPause.setAttribute('aria-pressed', String(paused));
        if (elBtnPauseLabel) {
          elBtnPauseLabel.textContent = paused ? '继续' : '暂停';
        }
        document.body.classList.toggle('is-paused', paused);
      }

      syncObstacleBadge();
      syncDebugLegend(true);
    }

    function refreshPausedDebugIfNeeded() {
      if (sim.params.paused && sim.params.debugMode && typeof sim._computeStep === 'function') {
        sim._computeStep(0, true);
      }
    }

    // Panel collapse helper
    function setPanelCollapsed(collapsed) {
      if (!elPanel) return false;
      const next = Boolean(collapsed);
      elPanel.classList.toggle('collapsed', next);
      if (elPanelToggle) {
        elPanelToggle.setAttribute('aria-expanded', String(!next));
      }
      if (elPanelBody) {
        elPanelBody.setAttribute('aria-hidden', String(next));
      }
      return next;
    }

    function togglePanel(forceCollapsed) {
      if (!elPanel) return false;
      const target = typeof forceCollapsed === 'boolean'
        ? forceCollapsed
        : !elPanel.classList.contains('collapsed');
      return setPanelCollapsed(target);
    }

    // Public control actions
    function setParam(keyOrPartial, value) {
      if (keyOrPartial && typeof keyOrPartial === 'object') {
        sim.setParams(keyOrPartial);
      } else if (typeof keyOrPartial === 'string') {
        const partial = {};
        partial[keyOrPartial] = value;
        sim.setParams(partial);
      }
      refreshPausedDebugIfNeeded();
      syncUI();
      return Object.assign({}, sim.params);
    }

    function setMode(mode) {
      sim.setMode(mode);
      refreshPausedDebugIfNeeded();
      syncUI();
      return sim.params.mode;
    }

    function toggleDebug(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !sim.params.debugMode;
      sim.setParams({ debugMode: next });
      syncUI();
      return sim.params.debugMode;
    }

    function togglePause(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !sim.params.paused;
      sim.setParams({ paused: next });
      syncUI();
      return sim.params.paused;
    }

    function clearObstacles() {
      sim.clearObstacles();
      refreshPausedDebugIfNeeded();
      syncObstacleBadge();
      syncDebugLegend(true);
    }

    function resetDefaults() {
      sim.setParams(Object.assign({}, DEFAULT_PARAMS));
      refreshPausedDebugIfNeeded();
      syncUI();
      return Object.assign({}, sim.params);
    }

    function pickFocal() {
      const idx = sim.pickNextFocalBoid();
      syncDebugLegend(true);
      return idx;
    }

    // Initial responsive panel state
    if (window.innerWidth <= 768) {
      setPanelCollapsed(true);
    }

    // Wire sliders
    sliderEntries.forEach(({ spec, input, output }) => {
      if (!input) return;
      input.addEventListener('input', () => {
        const parsed = spec.parse(input.value);
        updateSliderFill(input);
        if (output) {
          output.textContent = spec.format(parsed);
        }
        const partial = {};
        partial[spec.key] = parsed;
        sim.setParams(partial);
        if (spec.key === 'boidCount' && elBirdHud) {
          elBirdHud.textContent = `${sim.count} 只`;
        }
        refreshPausedDebugIfNeeded();
        syncDebugLegend(true);
      });
    });

    function blurOnPointerClick(ev, action) {
      action();
      // Keep keyboard focus rings intact when activated via Enter/Space (detail === 0),
      // while letting Space reliably pause/resume after a mouse click.
      if (ev && ev.detail > 0 && ev.currentTarget && ev.currentTarget.blur) {
        ev.currentTarget.blur();
      }
    }

    // Wire mode buttons
    modeButtons.forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        blurOnPointerClick(ev, () => setMode(btn.dataset.mode));
      });
    });

    // Wire panel toggle & action buttons
    if (elPanelToggle) {
      elPanelToggle.addEventListener('click', (ev) => blurOnPointerClick(ev, () => togglePanel()));
    }
    if (elToggleDebug) {
      elToggleDebug.addEventListener('click', (ev) => blurOnPointerClick(ev, () => toggleDebug()));
    }
    if (elBtnNextFocal) {
      elBtnNextFocal.addEventListener('click', (ev) => blurOnPointerClick(ev, () => pickFocal()));
    }
    if (elBtnPause) {
      elBtnPause.addEventListener('click', (ev) => blurOnPointerClick(ev, () => togglePause()));
    }
    if (elBtnClearObstacles) {
      elBtnClearObstacles.addEventListener('click', (ev) => blurOnPointerClick(ev, () => clearObstacles()));
    }
    if (elBtnReset) {
      elBtnReset.addEventListener('click', (ev) => blurOnPointerClick(ev, () => resetDefaults()));
    }

    // Canvas pointer interactions (isolated from HUD panels)
    let isPointerDown = false;

    function getCanvasCoords(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
      };
    }

    function hitsExistingObstacle(x, y, tolerance) {
      const pad = typeof tolerance === 'number' ? tolerance : 8;
      const list = sim.obstacles;
      for (let i = list.length - 1; i >= 0; i--) {
        const ob = list[i];
        const dx = x - ob.x;
        const dy = y - ob.y;
        const r = ob.r + pad;
        if (dx * dx + dy * dy <= r * r) {
          return true;
        }
      }
      return false;
    }

    canvas.addEventListener('pointermove', (ev) => {
      const { x, y } = getCanvasCoords(ev);
      sim.setPointer(x, y, true, isPointerDown);
    });

    canvas.addEventListener('pointerenter', (ev) => {
      const { x, y } = getCanvasCoords(ev);
      sim.setPointer(x, y, true, isPointerDown);
    });

    canvas.addEventListener('pointerleave', () => {
      isPointerDown = false;
      sim.clearPointer();
    });

    canvas.addEventListener('pointerdown', (ev) => {
      const { x, y } = getCanvasCoords(ev);
      if (ev.button === 0) {
        isPointerDown = true;
      }
      sim.setPointer(x, y, true, isPointerDown);

      if (sim.params.mode === 'obstacle' && ev.button === 0) {
        if (ev.shiftKey) {
          if (sim.removeObstacleAt(x, y, 10)) {
            refreshPausedDebugIfNeeded();
            syncObstacleBadge();
            syncDebugLegend(true);
          }
        } else if (!hitsExistingObstacle(x, y, 8)) {
          sim.addObstacle(x, y, 34);
          refreshPausedDebugIfNeeded();
          syncObstacleBadge();
          syncDebugLegend(true);
        }
      }
    });

    window.addEventListener('pointerup', () => {
      isPointerDown = false;
      if (sim.pointer.active) {
        sim.pointer.pressed = false;
      }
    });

    window.addEventListener('pointercancel', () => {
      isPointerDown = false;
      sim.clearPointer();
    });

    window.addEventListener('blur', () => {
      isPointerDown = false;
      sim.clearPointer();
    });

    canvas.addEventListener('dblclick', (ev) => {
      if (sim.params.mode !== 'obstacle') return;
      const { x, y } = getCanvasCoords(ev);
      if (sim.removeObstacleAt(x, y, 10)) {
        refreshPausedDebugIfNeeded();
        syncObstacleBadge();
        syncDebugLegend(true);
      }
    });

    canvas.addEventListener('contextmenu', (ev) => {
      if (sim.params.mode !== 'obstacle') return;
      ev.preventDefault();
      const { x, y } = getCanvasCoords(ev);
      if (sim.removeObstacleAt(x, y, 10)) {
        refreshPausedDebugIfNeeded();
        syncObstacleBadge();
        syncDebugLegend(true);
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      const target = ev.target;
      const tag = target && target.tagName ? target.tagName.toUpperCase() : '';
      const isRangeInput = tag === 'INPUT' && target.type === 'range';
      const isTextControl =
        (tag === 'INPUT' && !isRangeInput) ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target && target.isContentEditable);

      if (ev.key === 'Escape' && isRangeInput) {
        target.blur();
        return;
      }
      if (isTextControl) return;

      const key = ev.key;
      if (key === ' ') {
        if (tag === 'BUTTON' || tag === 'A') {
          let isKbFocused = false;
          try {
            isKbFocused = target.matches(':focus-visible');
          } catch (_) {
            isKbFocused = true;
          }
          if (isKbFocused) return;
        }
        ev.preventDefault();
        togglePause();
        return;
      }

      switch (key.toLowerCase()) {
        case '1':
          setMode('predator');
          break;
        case '2':
          setMode('attractor');
          break;
        case '3':
          setMode('obstacle');
          break;
        case 'd':
          toggleDebug();
          break;
        case 'h':
          togglePanel();
          break;
        case 'c':
          clearObstacles();
          break;
        case 'r':
          resetDefaults();
          break;
        case 'n':
          pickFocal();
          break;
        default:
          break;
      }
    });

    // Resize observers
    window.addEventListener('resize', () => handleResize(false));
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => handleResize(false));
      ro.observe(document.documentElement);
    }

    // Sync initial UI state from simulation DEFAULT_PARAMS
    syncUI();

    // Animation loop + smoothed FPS + throttled debug legend readout
    let frameCount = 0;
    let lastTime = performance.now();
    let fpsAccumTime = 0;
    let fpsAccumFrames = 0;
    let smoothedFps = 0;
    let debugRefreshAccum = 0;
    let hasPaintedInitialFps = false;

    function tick(now) {
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 1 / 60, 0.001), 0.05);

      sim.step(dt);
      renderer.render(dt);
      frameCount++;

      if (rawDt > 0 && rawDt < 0.5) {
        fpsAccumTime += rawDt;
        fpsAccumFrames++;

        const windowSec = hasPaintedInitialFps ? 0.25 : 0.12;
        if (fpsAccumTime >= windowSec) {
          const instantFps = fpsAccumFrames / fpsAccumTime;
          smoothedFps = smoothedFps > 0
            ? smoothedFps * 0.35 + instantFps * 0.65
            : instantFps;
          fpsAccumTime = 0;
          fpsAccumFrames = 0;
          hasPaintedInitialFps = true;
          if (elFps) {
            elFps.textContent = `${Math.round(smoothedFps)} FPS`;
          }
        }
      }

      if (sim.params.debugMode && !sim.params.paused) {
        debugRefreshAccum += dt;
        if (debugRefreshAccum >= 0.08) {
          debugRefreshAccum = 0;
          syncDebugLegend(false);
        }
      }

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);

    // Debug & test automation handle
    const appHandle = {
      sim,
      renderer,
      getFps: () => Math.round(smoothedFps),
      setParam,
      setMode,
      resetDefaults,
      clearObstacles,
      togglePanel,
      toggleDebug,
      pickFocal,
      getFrameCount: () => frameCount,
    };

    Object.defineProperty(appHandle, 'frameCount', {
      enumerable: true,
      get: () => frameCount,
    });

    window.__BOIDS_APP__ = appHandle;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
