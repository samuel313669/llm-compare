/**
 * Stage 3: Application Controller, Event Wiring & Simulation Loop
 *
 * Orchestrates AntWorld, map presets, AntColony, AntRenderer, responsive 3:2
 * canvas fitting, pointer/touch brush strokes, parameter controls, keyboard
 * shortcuts, throttled live telemetry, and window.__ANT_SIM__ inspection API.
 */

const EVAP_MIN_RATE = 0.0006;
const EVAP_MAX_RATE = 0.0105;
const EVAP_CURVE_EXP = 1.17;

function sliderToEvaporationRate(sliderVal) {
  const num = Number(sliderVal);
  const clamped = Number.isFinite(num) ? Math.max(1, Math.min(100, num)) : 24;
  const t = (clamped - 1) / 99;
  const rate = EVAP_MIN_RATE + (EVAP_MAX_RATE - EVAP_MIN_RATE) * Math.pow(t, EVAP_CURVE_EXP);
  return Math.round(rate * 10000) / 10000;
}

function updateSliderFill(inputEl) {
  if (!inputEl) return;
  const min = parseFloat(inputEl.min);
  const max = parseFloat(inputEl.max);
  const val = parseFloat(inputEl.value);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return;
  const pct = ((val - min) / (max - min)) * 100;
  inputEl.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(2) + '%');
}

function fallbackMapClientToGrid(clientX, clientY, rect, worldWidth, worldHeight) {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0, inside: false };
  }
  const rx = (clientX - rect.left) / rect.width;
  const ry = (clientY - rect.top) / rect.height;
  const inside = rx >= 0 && rx <= 1 && ry >= 0 && ry <= 1;
  const x = Math.max(0, Math.min(worldWidth - 1, rx * worldWidth));
  const y = Math.max(0, Math.min(worldHeight - 1, ry * worldHeight));
  return { x, y, inside };
}

function createSimulationApp(doc = document, win = window) {
  const canvas = doc.getElementById('sim-canvas');
  const stageEl = doc.getElementById('sim-stage');
  if (!canvas) {
    throw new Error('Cannot initialize Ant Colony Simulation: #sim-canvas not found.');
  }

  // DOM references
  const toolButtons = Array.prototype.slice.call(doc.querySelectorAll('button[data-tool]'));
  const speedButtons = Array.prototype.slice.call(doc.querySelectorAll('button[data-speed]'));
  const mapButtons = Array.prototype.slice.call(doc.querySelectorAll('button[data-map]'));

  const brushSlider = doc.getElementById('brush-size');
  const brushValueEl = doc.getElementById('val-brush');

  const deliveredPillEl = doc.getElementById('delivered-pill');
  const deliveredCountEl = doc.getElementById('delivered-count');
  const remainingFoodEl = doc.getElementById('remaining-food');
  const antStatesEl = doc.getElementById('ant-states');
  const fpsValueEl = doc.getElementById('fps-value');

  const pauseBtn = doc.getElementById('btn-pause');
  const pauseLabelEl = doc.getElementById('pause-label');
  const statusBadgeEl = doc.getElementById('status-badge');

  const antsSlider = doc.getElementById('slider-ants');
  const antsValueEl = doc.getElementById('val-ants');
  const evapSlider = doc.getElementById('slider-evap');
  const evapValueEl = doc.getElementById('val-evap');
  const randomSlider = doc.getElementById('slider-random');
  const randomValueEl = doc.getElementById('val-random');

  const pheromonesToggle = doc.getElementById('toggle-pheromones');
  const resetBtn = doc.getElementById('btn-reset');
  const clearPheromonesBtn = doc.getElementById('btn-clear-pheromones');

  const stageTipEl = doc.getElementById('stage-tip');
  const closeTipBtn = doc.getElementById('btn-close-tip');

  // Core simulation modules
  const world = new AntWorld();
  let currentMapId = 'default';
  loadMapPreset(world, currentMapId);

  const initialAntCount = antsSlider ? parseInt(antsSlider.value, 10) || 600 : 600;
  const initialRandomness = randomSlider ? (parseInt(randomSlider.value, 10) || 35) / 100 : 0.35;
  const initialEvapSlider = evapSlider ? parseInt(evapSlider.value, 10) || 24 : 24;
  world.evaporationRate = sliderToEvaporationRate(initialEvapSlider);

  const colony = new AntColony(world, {
    antCount: initialAntCount,
    randomness: initialRandomness,
  });

  const initialShowPheromones = pheromonesToggle ? Boolean(pheromonesToggle.checked) : true;
  const renderer = new AntRenderer(canvas, world, {
    showPheromones: initialShowPheromones,
  });

  // App UI state
  let activeTool = 'wall';
  let brushRadius = brushSlider ? parseInt(brushSlider.value, 10) || 9 : 9;
  let speedMultiplier = 1;
  let paused = false;
  let showPheromones = initialShowPheromones;

  // Pointer drawing state
  let isDrawing = false;
  let activePointerId = null;
  let lastGridX = 0;
  let lastGridY = 0;
  let cursorState = {
    visible: false,
    x: 0,
    y: 0,
    mode: activeTool,
    radius: brushRadius,
  };

  // Loop & telemetry state
  let rafId = null;
  let destroyed = false;
  let frameCounter = 0;
  let fpsFrameCount = 0;
  let fpsWindowStart = 0;
  let currentFps = 60;
  let lastRenderedDelivered = -1;
  let lastRenderedRemaining = -1;
  let tickGlowTimer = null;

  // Helpers
  function mapPointerToGrid(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const mapper = typeof mapClientToGrid === 'function' ? mapClientToGrid : fallbackMapClientToGrid;
    const mapped = mapper(clientX, clientY, rect, world.width, world.height);
    return {
      x: Math.max(0, Math.min(world.width - 1, mapped.x)),
      y: Math.max(0, Math.min(world.height - 1, mapped.y)),
      inside: Boolean(mapped.inside),
    };
  }

  function syncCursorRenderer() {
    if (typeof renderer.setCursor === 'function') {
      renderer.setCursor({
        visible: cursorState.visible,
        x: cursorState.x,
        y: cursorState.y,
        mode: activeTool,
        radius: brushRadius,
      });
    }
  }

  function triggerDeliveredGlow() {
    if (!deliveredPillEl) return;
    deliveredPillEl.classList.add('tick');
    if (tickGlowTimer !== null) {
      win.clearTimeout(tickGlowTimer);
    }
    tickGlowTimer = win.setTimeout(function () {
      deliveredPillEl.classList.remove('tick');
      tickGlowTimer = null;
    }, 180);
  }

  function updateDeliveredCounter(forcePulse) {
    const delivered = world.deliveredFood;
    if (delivered !== lastRenderedDelivered) {
      const increased = lastRenderedDelivered >= 0 && delivered > lastRenderedDelivered;
      lastRenderedDelivered = delivered;
      if (deliveredCountEl) {
        deliveredCountEl.textContent = String(delivered);
      }
      if (increased && forcePulse !== false) {
        triggerDeliveredGlow();
      }
    }
  }

  function updateTelemetry(forceAll) {
    updateDeliveredCounter(true);

    if (forceAll || world.totalFood !== lastRenderedRemaining) {
      lastRenderedRemaining = world.totalFood;
      if (remainingFoodEl) {
        remainingFoodEl.textContent = String(world.totalFood);
      }
    }

    if (antStatesEl) {
      antStatesEl.textContent = colony.searchingCount + ' / ' + colony.returningCount;
    }

    if (fpsValueEl) {
      fpsValueEl.textContent = String(currentFps);
    }
  }

  // Strict 3:2 aspect-locked canvas sizing inside stage
  function resizeCanvas() {
    if (!stageEl) return;
    const style = win.getComputedStyle ? win.getComputedStyle(stageEl) : null;
    const padX = style ? (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) : 32;
    const padY = style ? (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0) : 28;

    const availW = Math.max(240, stageEl.clientWidth - padX - 4);
    const availH = Math.max(160, stageEl.clientHeight - padY - 4);
    const aspect = world.width / world.height; // 450 / 300 = 1.5

    let cssW = availW;
    let cssH = cssW / aspect;
    if (cssH > availH) {
      cssH = availH;
      cssW = cssH * aspect;
    }

    if (Math.abs(aspect - 1.5) < 1e-6) {
      const units = Math.max(80, Math.floor(Math.min(availW / 3, availH / 2)));
      cssW = units * 3;
      cssH = units * 2;
    } else {
      cssW = Math.max(240, Math.floor(cssW));
      cssH = Math.max(160, Math.floor(cssH));
    }

    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';

    const dpr = Math.min(2, Math.max(1, win.devicePixelRatio || 1));
    renderer.resize(cssW, cssH, dpr);
  }

  // Control actions (also exposed on window.__ANT_SIM__)
  function setTool(mode) {
    if (mode !== 'wall' && mode !== 'food' && mode !== 'eraser') return;
    activeTool = mode;
    cursorState.mode = mode;

    for (let i = 0; i < toolButtons.length; i++) {
      const btn = toolButtons[i];
      const isMatch = btn.getAttribute('data-tool') === mode;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }

    syncCursorRenderer();
  }

  function setBrushSize(radius) {
    const num = Math.round(Number(radius));
    if (!Number.isFinite(num)) return;
    brushRadius = Math.max(4, Math.min(20, num));
    cursorState.radius = brushRadius;

    if (brushSlider) {
      brushSlider.value = String(brushRadius);
      updateSliderFill(brushSlider);
    }
    if (brushValueEl) {
      brushValueEl.textContent = String(brushRadius);
    }
    syncCursorRenderer();
  }

  function setSpeed(mult) {
    const val = Number(mult);
    if (val !== 1 && val !== 2 && val !== 4) return;
    speedMultiplier = val;

    for (let i = 0; i < speedButtons.length; i++) {
      const btn = speedButtons[i];
      const isMatch = Number(btn.getAttribute('data-speed')) === val;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (pauseBtn) {
      pauseBtn.classList.toggle('is-paused', paused);
      pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    }
    if (pauseLabelEl) {
      pauseLabelEl.textContent = paused ? '继续' : '暂停';
    }
    if (statusBadgeEl) {
      statusBadgeEl.textContent = paused ? '已暂停' : '运行中';
      statusBadgeEl.classList.toggle('paused', paused);
    }
  }

  function togglePause() {
    setPaused(!paused);
    return paused;
  }

  function setAntCount(count) {
    const num = Math.round(Number(count));
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(200, Math.min(800, num));
    colony.setAntCount(clamped);

    if (antsSlider) {
      antsSlider.value = String(clamped);
      updateSliderFill(antsSlider);
    }
    if (antsValueEl) {
      antsValueEl.textContent = clamped + ' 只';
    }
    updateTelemetry(true);
  }

  function setEvaporation(sliderVal) {
    const num = Math.round(Number(sliderVal));
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(1, Math.min(100, num));
    const rate = sliderToEvaporationRate(clamped);
    world.evaporationRate = rate;

    if (evapSlider) {
      evapSlider.value = String(clamped);
      updateSliderFill(evapSlider);
    }
    if (evapValueEl) {
      evapValueEl.textContent = (rate * 100).toFixed(2) + '%/帧';
    }
  }

  function setRandomness(percentVal) {
    const num = Math.round(Number(percentVal));
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(5, Math.min(90, num));
    colony.setRandomness(clamped / 100);

    if (randomSlider) {
      randomSlider.value = String(clamped);
      updateSliderFill(randomSlider);
    }
    if (randomValueEl) {
      randomValueEl.textContent = clamped + '%';
    }
  }

  function setShowPheromones(visible) {
    showPheromones = Boolean(visible);
    renderer.setShowPheromones(showPheromones);
    if (pheromonesToggle) {
      pheromonesToggle.checked = showPheromones;
    }
  }

  function loadMap(presetId) {
    const id = presetId === 'maze' ? 'maze' : 'default';
    currentMapId = id;
    const meta = loadMapPreset(world, id);
    colony.resetAnts(colony.config.antCount);

    for (let i = 0; i < mapButtons.length; i++) {
      const btn = mapButtons[i];
      const isMatch = btn.getAttribute('data-map') === id;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }

    lastRenderedDelivered = -1;
    lastRenderedRemaining = -1;
    updateDeliveredCounter(false);
    updateTelemetry(true);
    renderer.render(colony, win.performance ? win.performance.now() : Date.now());
    return meta;
  }

  function reset() {
    return loadMap(currentMapId);
  }

  function clearPheromones() {
    world.clearPheromones();
    renderer.render(colony, win.performance ? win.performance.now() : Date.now());
  }

  function getState() {
    return {
      tool: activeTool,
      brushRadius: brushRadius,
      speed: speedMultiplier,
      paused: paused,
      mapId: currentMapId,
      showPheromones: showPheromones,
      antCount: colony.ants.length,
      searchingCount: colony.searchingCount,
      returningCount: colony.returningCount,
      deliveredFood: world.deliveredFood,
      remainingFood: world.totalFood,
      initialFood: world.initialFood,
      evaporationRate: world.evaporationRate,
      randomness: colony.config.randomness,
      tickCount: colony.tickCount,
      fps: currentFps,
    };
  }

  // Event listeners
  const cleanups = [];
  function on(target, type, handler, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, handler, opts);
    cleanups.push(function () {
      target.removeEventListener(type, handler, opts);
    });
  }

  // Toolbar tool switchers
  for (let i = 0; i < toolButtons.length; i++) {
    (function (btn) {
      on(btn, 'click', function () {
        setTool(btn.getAttribute('data-tool'));
      });
    })(toolButtons[i]);
  }

  // Brush size
  on(brushSlider, 'input', function () {
    setBrushSize(brushSlider.value);
  });

  // Speed switchers
  for (let i = 0; i < speedButtons.length; i++) {
    (function (btn) {
      on(btn, 'click', function () {
        setSpeed(btn.getAttribute('data-speed'));
      });
    })(speedButtons[i]);
  }

  // Pause / resume
  on(pauseBtn, 'click', function () {
    togglePause();
  });

  // Biological parameters
  on(antsSlider, 'input', function () {
    setAntCount(antsSlider.value);
  });

  on(evapSlider, 'input', function () {
    setEvaporation(evapSlider.value);
  });

  on(randomSlider, 'input', function () {
    setRandomness(randomSlider.value);
  });

  // Pheromone visibility toggle
  on(pheromonesToggle, 'change', function () {
    setShowPheromones(pheromonesToggle.checked);
  });

  // Map presets
  for (let i = 0; i < mapButtons.length; i++) {
    (function (btn) {
      on(btn, 'click', function () {
        loadMap(btn.getAttribute('data-map'));
      });
    })(mapButtons[i]);
  }

  // Reset & clear pheromones
  on(resetBtn, 'click', function () {
    reset();
  });

  on(clearPheromonesBtn, 'click', function () {
    clearPheromones();
  });

  // Floating tip close button
  on(closeTipBtn, 'click', function () {
    if (stageTipEl) {
      stageTipEl.classList.add('hidden');
    }
  });

  // Canvas pointer drawing (supports mouse, touch, pen smoothly)
  on(canvas, 'pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const pt = mapPointerToGrid(e.clientX, e.clientY);
    isDrawing = true;
    activePointerId = e.pointerId;
    lastGridX = pt.x;
    lastGridY = pt.y;

    try {
      if (typeof canvas.setPointerCapture === 'function' && e.pointerId !== undefined) {
        canvas.setPointerCapture(e.pointerId);
      }
    } catch (_) {
      // Ignore synthetic pointer events without active capture target
    }

    world.applyBrushStroke(activeTool, pt.x, pt.y, pt.x, pt.y, brushRadius);

    cursorState.visible = true;
    cursorState.x = pt.x;
    cursorState.y = pt.y;
    syncCursorRenderer();

    if (world.totalFood !== lastRenderedRemaining) {
      updateTelemetry(true);
    }
    if (paused) {
      renderer.render(colony, win.performance ? win.performance.now() : Date.now());
    }
  });

  on(canvas, 'pointermove', function (e) {
    const pt = mapPointerToGrid(e.clientX, e.clientY);
    cursorState.x = pt.x;
    cursorState.y = pt.y;
    cursorState.visible = isDrawing ? true : pt.inside;
    syncCursorRenderer();

    if (!isDrawing) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }

    world.applyBrushStroke(activeTool, lastGridX, lastGridY, pt.x, pt.y, brushRadius);
    lastGridX = pt.x;
    lastGridY = pt.y;

    if (world.totalFood !== lastRenderedRemaining) {
      updateTelemetry(true);
    }
    if (paused) {
      renderer.render(colony, win.performance ? win.performance.now() : Date.now());
    }
  });

  function endStroke(e) {
    if (!isDrawing) return;
    if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    try {
      if (typeof canvas.releasePointerCapture === 'function' && activePointerId !== null) {
        canvas.releasePointerCapture(activePointerId);
      }
    } catch (_) {
      // Ignore if pointer capture already released
    }
    isDrawing = false;
    activePointerId = null;

    if (e && e.pointerType === 'touch') {
      cursorState.visible = false;
      syncCursorRenderer();
    }
  }

  on(canvas, 'pointerup', endStroke);
  on(canvas, 'pointercancel', endStroke);

  on(canvas, 'pointerleave', function () {
    if (!isDrawing) {
      cursorState.visible = false;
      syncCursorRenderer();
    }
  });

  on(canvas, 'dragstart', function (e) {
    e.preventDefault();
  });

  // Keyboard shortcuts (1/2/3 brush tools, Space pause/resume)
  on(win, 'keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target) {
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || target.isContentEditable) return;
      if (tag === 'INPUT' && target.type !== 'range' && target.type !== 'checkbox') return;
    }

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      togglePause();
    } else if (e.key === '1') {
      setTool('wall');
    } else if (e.key === '2') {
      setTool('food');
    } else if (e.key === '3') {
      setTool('eraser');
    }
  });

  // Responsive canvas sizing
  let resizeObserver = null;
  if (typeof win.ResizeObserver === 'function' && stageEl) {
    resizeObserver = new win.ResizeObserver(function () {
      resizeCanvas();
      if (paused) {
        renderer.render(colony, win.performance ? win.performance.now() : Date.now());
      }
    });
    resizeObserver.observe(stageEl);
  }
  on(win, 'resize', resizeCanvas);

  // Sync initial UI state & slider progress fills
  setTool('wall');
  setBrushSize(brushRadius);
  setSpeed(1);
  setPaused(false);
  setAntCount(initialAntCount);
  setEvaporation(initialEvapSlider);
  setRandomness(Math.round(initialRandomness * 100));
  setShowPheromones(initialShowPheromones);
  resizeCanvas();
  updateDeliveredCounter(false);
  updateTelemetry(true);

  // Main animation & simulation loop
  function frame(timestamp) {
    if (destroyed) return;

    // Rolling FPS meter (updates roughly every 400ms)
    if (fpsWindowStart === 0) {
      fpsWindowStart = timestamp;
    }
    fpsFrameCount++;
    const elapsed = timestamp - fpsWindowStart;
    if (elapsed >= 400) {
      currentFps = Math.max(1, Math.min(240, Math.round((fpsFrameCount * 1000) / elapsed)));
      fpsFrameCount = 0;
      fpsWindowStart = timestamp;
    }

    // Advance simulation steps according to speed multiplier
    if (!paused) {
      for (let s = 0; s < speedMultiplier; s++) {
        colony.step();
      }
    }

    // Render live frame
    renderer.render(colony, timestamp);

    // Immediate delivered counter update + throttled secondary HUD (~10x/sec)
    updateDeliveredCounter(true);
    frameCounter++;
    if (frameCounter % 6 === 0) {
      updateTelemetry(false);
    }

    rafId = win.requestAnimationFrame(frame);
  }

  if (typeof win.requestAnimationFrame === 'function') {
    rafId = win.requestAnimationFrame(frame);
  } else {
    renderer.render(colony, Date.now());
  }

  function destroy() {
    destroyed = true;
    if (rafId !== null && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (tickGlowTimer !== null) {
      win.clearTimeout(tickGlowTimer);
      tickGlowTimer = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    for (let i = 0; i < cleanups.length; i++) {
      cleanups[i]();
    }
    cleanups.length = 0;
  }

  const app = {
    world: world,
    colony: colony,
    renderer: renderer,
    setTool: setTool,
    setBrushSize: setBrushSize,
    setSpeed: setSpeed,
    loadMap: loadMap,
    reset: reset,
    clearPheromones: clearPheromones,
    togglePause: togglePause,
    setPaused: setPaused,
    setAntCount: setAntCount,
    setEvaporation: setEvaporation,
    setRandomness: setRandomness,
    setShowPheromones: setShowPheromones,
    resizeCanvas: resizeCanvas,
    getState: getState,
    destroy: destroy,
  };

  win.__ANT_SIM__ = app;
  return app;
}

// Auto-boot in browser context
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const bootAntSimulation = function () {
    if (!window.__ANT_SIM__ && document.getElementById('sim-canvas')) {
      createSimulationApp(document, window);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAntSimulation, { once: true });
  } else {
    bootAntSimulation();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createSimulationApp: createSimulationApp,
    sliderToEvaporationRate: sliderToEvaporationRate,
  };
}
