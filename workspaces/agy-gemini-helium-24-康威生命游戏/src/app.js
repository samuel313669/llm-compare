/**
 * Conway's Game of Life Interactive Lab - Application Controller
 * Connects LifeEngine, LifePatterns, and LifeRenderer to the DOM & pointer/keyboard controls.
 */
(function (root) {
  'use strict';

  const GRID_COLS = 160;
  const GRID_ROWS = 100;
  const DEFAULT_SPEED = 16;
  const BASE_CELL_SIZE = 10;

  function createPatternMiniSvg(pattern) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const pad = 1;
    const vw = pattern.width + pad * 2;
    const vh = pattern.height + pad * 2;
    const maxW = pattern.width > 18 ? 30 : 14;
    const h = 12;
    const dotSize = pattern.width > 18 ? '1.35' : '0.92';
    svg.setAttribute('width', String(maxW));
    svg.setAttribute('height', String(h));
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    svg.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < pattern.cells.length; i++) {
      const [x, y] = pattern.cells[i];
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(x + pad));
      rect.setAttribute('y', String(y + pad));
      rect.setAttribute('width', dotSize);
      rect.setAttribute('height', dotSize);
      rect.setAttribute('rx', '0.22');
      rect.setAttribute('fill', 'currentColor');
      svg.appendChild(rect);
    }
    return svg;
  }

  function initApp() {
    const canvas = document.getElementById('life-canvas');
    const statGen = document.getElementById('stat-gen');
    const statPop = document.getElementById('stat-pop');
    const zoomReadout = document.getElementById('zoom-readout');
    const ageLegend = document.getElementById('age-legend');
    const hintWhisper = document.getElementById('hint-whisper');

    const btnBoundaryHard = document.getElementById('btn-boundary-hard');
    const btnBoundaryWrap = document.getElementById('btn-boundary-wrap');
    const btnAgeHeat = document.getElementById('btn-age-heat');
    const btnGrid = document.getElementById('btn-grid');
    const btnFit = document.getElementById('btn-fit');

    const toolDraw = document.getElementById('tool-draw');
    const stampButtonsWrap = document.getElementById('stamp-buttons');
    const btnRotate = document.getElementById('btn-rotate');
    const rotateLabel = document.getElementById('rotate-label');

    const btnPlay = document.getElementById('btn-play');
    const iconPlay = document.getElementById('icon-play');
    const iconPause = document.getElementById('icon-pause');
    const playLabel = document.getElementById('play-label');
    const btnStep = document.getElementById('btn-step');
    const btnRandom = document.getElementById('btn-random');
    const btnClear = document.getElementById('btn-clear');
    const speedSlider = document.getElementById('speed-slider');
    const speedValue = document.getElementById('speed-value');

    const engine = new root.LifeEngine(GRID_COLS, GRID_ROWS, {
      boundary: 'hard',
      trailDecay: 0.88,
    });
    const renderer = new root.LifeRenderer(canvas, engine, {
      ageHeat: true,
      showGrid: true,
    });

    const state = {
      running: true,
      speed: DEFAULT_SPEED,
      activePatternId: null,
      quarterTurns: 0,
      hoverCell: null,
      pointerMode: null, // null | 'draw' | 'erase' | 'pan'
      lastCell: null,
      panAnchor: null,
      spaceHeld: false,
      activePointerId: null,
    };

    const stampChipMap = new Map();
    let toastTimer = null;

    function showWhisper(html, persist = false) {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (!html) {
        hintWhisper.classList.remove('visible');
        return;
      }
      hintWhisper.innerHTML = html;
      hintWhisper.classList.add('visible');
      if (!persist) {
        toastTimer = setTimeout(() => {
          hintWhisper.classList.remove('visible');
          toastTimer = null;
        }, 2200);
      }
    }

    function updateCursor() {
      canvas.classList.remove('mode-stamp', 'mode-pan-ready', 'mode-panning', 'mode-erase');
      if (state.pointerMode === 'pan') {
        canvas.classList.add('mode-panning');
      } else if (state.spaceHeld) {
        canvas.classList.add('mode-pan-ready');
      } else if (state.pointerMode === 'erase') {
        canvas.classList.add('mode-erase');
      } else if (state.activePatternId) {
        canvas.classList.add('mode-stamp');
      }
    }

    function updateTelemetry() {
      const stats = engine.getStats();
      statGen.textContent = String(stats.generation);
      statPop.textContent = String(stats.population);
    }

    function updateZoomReadout() {
      const pct = Math.round((renderer.cellSize / BASE_CELL_SIZE) * 100);
      zoomReadout.textContent = `${pct}%`;
    }

    function updatePlayUI() {
      btnPlay.setAttribute('aria-pressed', String(state.running));
      btnPlay.classList.toggle('paused', !state.running);
      iconPlay.toggleAttribute('hidden', state.running);
      iconPause.toggleAttribute('hidden', !state.running);
      playLabel.textContent = state.running ? '暂停' : '播放';
    }

    function updateBoundaryUI() {
      const isHard = engine.getBoundary() === 'hard';
      btnBoundaryHard.classList.toggle('active', isHard);
      btnBoundaryHard.setAttribute('aria-pressed', String(isHard));
      btnBoundaryWrap.classList.toggle('active', !isHard);
      btnBoundaryWrap.setAttribute('aria-pressed', String(!isHard));
    }

    function updateVisualUI() {
      const opts = renderer.getOptions();
      btnAgeHeat.classList.toggle('active', opts.ageHeat);
      btnAgeHeat.setAttribute('aria-pressed', String(opts.ageHeat));
      ageLegend.classList.toggle('dimmed', !opts.ageHeat);

      btnGrid.classList.toggle('active', opts.showGrid);
      btnGrid.setAttribute('aria-pressed', String(opts.showGrid));
    }

    function getTransformedActive() {
      if (!state.activePatternId) return null;
      return root.LifePatterns.getTransformed(state.activePatternId, state.quarterTurns);
    }

    function selectPattern(patternId) {
      if (!patternId) {
        state.activePatternId = null;
        state.quarterTurns = 0;
        toolDraw.classList.add('active');
        toolDraw.setAttribute('aria-pressed', 'true');
        stampChipMap.forEach((btn) => {
          btn.classList.remove('active');
          btn.setAttribute('aria-pressed', 'false');
        });
        btnRotate.hidden = true;
        showWhisper('');
      } else {
        const pat = root.LifePatterns.getById(patternId);
        if (!pat) return;
        state.activePatternId = patternId;
        state.quarterTurns = 0;
        toolDraw.classList.remove('active');
        toolDraw.setAttribute('aria-pressed', 'false');
        stampChipMap.forEach((btn, id) => {
          const active = id === patternId;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
        btnRotate.hidden = false;
        rotateLabel.textContent = '旋转 0°';
        showWhisper(
          `印章模式：<strong>${pat.name}</strong>（${pat.width}×${pat.height} · ${pat.population} 细胞） · 左键放置 · R 旋转 · Esc 退出`,
          true
        );
      }
      updateCursor();
      renderNow();
    }

    function rotateActivePattern() {
      if (!state.activePatternId) return;
      state.quarterTurns = (state.quarterTurns + 1) % 4;
      rotateLabel.textContent = `旋转 ${state.quarterTurns * 90}°`;
      renderNow();
    }

    function buildStampButtons() {
      const patterns = root.LifePatterns.PATTERNS;
      for (let i = 0; i < patterns.length; i++) {
        const pat = patterns[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stamp-chip';
        btn.dataset.pattern = pat.id;
        btn.setAttribute('aria-pressed', 'false');
        btn.title = `${pat.name} (${pat.enName}) — ${pat.description}`;
        btn.appendChild(createPatternMiniSvg(pat));
        const label = document.createElement('span');
        label.textContent = pat.id === 'gosper_glider_gun' ? '高斯帕滑翔机枪' : pat.name;
        btn.appendChild(label);
        btn.addEventListener('click', () => {
          if (state.activePatternId === pat.id) {
            selectPattern(null);
          } else {
            selectPattern(pat.id);
          }
        });
        stampButtonsWrap.appendChild(btn);
        stampChipMap.set(pat.id, btn);
      }
    }

    function canvasLocalPoint(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        sx: event.clientX - rect.left,
        sy: event.clientY - rect.top,
      };
    }

    function getStampPreviewState() {
      if (!state.activePatternId || !state.hoverCell || state.spaceHeld || state.pointerMode === 'pan') {
        return null;
      }
      const pat = getTransformedActive();
      if (!pat) return null;
      return {
        cells: pat.cells,
        width: pat.width,
        height: pat.height,
        gx: Math.floor(state.hoverCell.x - Math.floor(pat.width / 2)),
        gy: Math.floor(state.hoverCell.y - Math.floor(pat.height / 2)),
      };
    }

    function renderNow() {
      const hoverState =
        state.hoverCell && !state.spaceHeld && state.pointerMode !== 'pan' && !state.activePatternId
          ? {
              x: state.hoverCell.x,
              y: state.hoverCell.y,
              mode: state.pointerMode === 'erase' ? 'erase' : 'draw',
            }
          : null;
      renderer.render({
        hoverCell: hoverState,
        stampPreview: getStampPreviewState(),
      });
    }

    function frameInitialShowcase() {
      const gun = root.LifePatterns.getById('gosper_glider_gun');
      engine.loadPattern(gun.cells, 18, 14);
      // Pre-warm so the canvas immediately showcases bright cyan newborns, purple-gold core & neon diagonal stream
      for (let i = 0; i < 120; i++) {
        engine.step();
      }
      updateTelemetry();
      resetViewToShowcase();
    }

    function resetViewToShowcase() {
      renderer.resize();
      // Frame the upper-left gun and its diagonal glider stream generously balanced inside the viewport
      const viewW = Math.max(320, renderer.width);
      const viewH = Math.max(240, renderer.height - 140);
      const ideal = Math.min(viewW / 90, viewH / 58);
      const targetCellSize = Math.max(6, Math.min(13.5, ideal));
      renderer.focusCell(52, 36, targetCellSize);
      renderer.offsetY -= 18;
      updateZoomReadout();
      renderNow();
    }

    function setRunning(nextRunning) {
      state.running = Boolean(nextRunning);
      updatePlayUI();
      if (state.running) {
        lastTimestamp = performance.now();
        accumulator = 0;
      }
    }

    function stepOnce() {
      engine.step();
      updateTelemetry();
      renderNow();
    }

    // ---------- Event Listeners ----------
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    canvas.addEventListener('pointerdown', (e) => {
      const { sx, sy } = canvasLocalPoint(e);
      const gridPos = renderer.screenPointToGrid(sx, sy);
      state.hoverCell = gridPos;

      // Middle click OR Space + left click -> pan
      if (e.button === 1 || (e.button === 0 && state.spaceHeld)) {
        e.preventDefault();
        state.pointerMode = 'pan';
        state.panAnchor = { x: e.clientX, y: e.clientY };
        state.activePointerId = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        updateCursor();
        renderNow();
        return;
      }

      // Right click -> exit stamp mode if active, else erase continuously
      if (e.button === 2) {
        e.preventDefault();
        if (state.activePatternId) {
          selectPattern(null);
          return;
        }
        state.pointerMode = 'erase';
        state.lastCell = gridPos;
        state.activePointerId = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        engine.setCell(gridPos.x, gridPos.y, 0, { leaveTrail: false });
        updateTelemetry();
        updateCursor();
        renderNow();
        return;
      }

      // Left click -> stamp pattern OR draw continuously
      if (e.button === 0) {
        if (state.activePatternId) {
          const pat = getTransformedActive();
          if (pat) {
            const ox = Math.floor(gridPos.x - Math.floor(pat.width / 2));
            const oy = Math.floor(gridPos.y - Math.floor(pat.height / 2));
            engine.stampCells(pat.cells, ox, oy, { resetAge: true });
            updateTelemetry();
            renderNow();
          }
          return;
        }
        state.pointerMode = 'draw';
        state.lastCell = gridPos;
        state.activePointerId = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        engine.setCell(gridPos.x, gridPos.y, 1);
        updateTelemetry();
        updateCursor();
        renderNow();
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const { sx, sy } = canvasLocalPoint(e);
      const gridPos = renderer.screenPointToGrid(sx, sy);
      state.hoverCell = gridPos;

      if (state.pointerMode === 'pan' && state.panAnchor) {
        const dx = e.clientX - state.panAnchor.x;
        const dy = e.clientY - state.panAnchor.y;
        state.panAnchor = { x: e.clientX, y: e.clientY };
        renderer.panBy(dx, dy);
        renderNow();
        return;
      }

      if (state.pointerMode === 'draw' && state.lastCell) {
        engine.setLine(state.lastCell.x, state.lastCell.y, gridPos.x, gridPos.y, 1);
        state.lastCell = gridPos;
        updateTelemetry();
        renderNow();
        return;
      }

      if (state.pointerMode === 'erase' && state.lastCell) {
        engine.setLine(state.lastCell.x, state.lastCell.y, gridPos.x, gridPos.y, 0, {
          leaveTrail: false,
        });
        state.lastCell = gridPos;
        updateTelemetry();
        renderNow();
        return;
      }

      renderNow();
    });

    function endPointer(e) {
      if (state.activePointerId !== null && e.pointerId === state.activePointerId) {
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch (_) {
          // ignore if already released
        }
        state.activePointerId = null;
      }
      state.pointerMode = null;
      state.lastCell = null;
      state.panAnchor = null;
      updateCursor();
      renderNow();
    }

    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', () => {
      if (state.pointerMode === null) {
        state.hoverCell = null;
        renderNow();
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const { sx, sy } = canvasLocalPoint(e);
        const factor = Math.exp(-e.deltaY * 0.0014);
        renderer.zoomAt(sx, sy, factor);
        updateZoomReadout();
        renderNow();
      },
      { passive: false }
    );

    // Keyboard shortcuts (Space strictly activates pan mode so holding+dragging never accidentally toggles play!)
    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        if (!state.spaceHeld) {
          state.spaceHeld = true;
          updateCursor();
          showWhisper('按住<strong>空格</strong>并拖拽鼠标以平移视野', true);
          renderNow();
        }
        return;
      }

      if (inInput) return;

      if (e.code === 'Escape') {
        if (state.activePatternId) {
          selectPattern(null);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (state.activePatternId) {
          rotateActivePattern();
        }
      } else if (e.key === 'p' || e.key === 'P') {
        setRunning(!state.running);
      } else if (e.key === 's' || e.key === 'S') {
        setRunning(false);
        stepOnce();
      } else if (e.key === 'f' || e.key === 'F') {
        renderer.fitGrid(48);
        updateZoomReadout();
        renderNow();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && state.spaceHeld) {
        state.spaceHeld = false;
        if (state.pointerMode === 'pan') {
          state.pointerMode = null;
          state.panAnchor = null;
        }
        updateCursor();
        if (state.activePatternId) {
          const pat = root.LifePatterns.getById(state.activePatternId);
          if (pat) {
            showWhisper(
              `印章模式：<strong>${pat.name}</strong>（${pat.width}×${pat.height} · ${pat.population} 细胞） · 左键放置 · R 旋转 · Esc 退出`,
              true
            );
          }
        } else {
          showWhisper('');
        }
        renderNow();
      }
    });

    window.addEventListener('blur', () => {
      if (state.spaceHeld || state.pointerMode !== null) {
        state.spaceHeld = false;
        state.pointerMode = null;
        state.panAnchor = null;
        state.lastCell = null;
        updateCursor();
      }
    });

    // Toolbar buttons
    btnPlay.addEventListener('click', () => {
      setRunning(!state.running);
    });

    btnStep.addEventListener('click', () => {
      if (state.running) {
        setRunning(false);
      }
      stepOnce();
    });

    btnRandom.addEventListener('click', () => {
      engine.randomize(0.24);
      updateTelemetry();
      renderNow();
      showWhisper('已随机播种（24% 初始密度）');
    });

    btnClear.addEventListener('click', () => {
      engine.clear();
      updateTelemetry();
      renderNow();
      showWhisper('画布已清空');
    });

    speedSlider.addEventListener('input', () => {
      const val = Math.max(1, Math.min(60, parseInt(speedSlider.value, 10) || DEFAULT_SPEED));
      state.speed = val;
      speedValue.textContent = `${val} 代/秒`;
    });

    btnBoundaryHard.addEventListener('click', () => {
      engine.setBoundary('hard');
      updateBoundaryUI();
      renderNow();
      showWhisper('已切换为<strong>硬边界</strong>（边缘吸收）');
    });

    btnBoundaryWrap.addEventListener('click', () => {
      engine.setBoundary('wrap');
      updateBoundaryUI();
      renderNow();
      showWhisper('已切换为<strong>环面无缝边界</strong>（首尾贯通）');
    });

    btnAgeHeat.addEventListener('click', () => {
      const next = !renderer.getOptions().ageHeat;
      renderer.setAgeHeat(next);
      updateVisualUI();
      renderNow();
    });

    btnGrid.addEventListener('click', () => {
      const next = !renderer.getOptions().showGrid;
      renderer.setShowGrid(next);
      updateVisualUI();
      renderNow();
    });

    btnFit.addEventListener('click', () => {
      renderer.fitGrid(48);
      updateZoomReadout();
      renderNow();
    });

    toolDraw.addEventListener('click', () => {
      selectPattern(null);
    });

    btnRotate.addEventListener('click', () => {
      rotateActivePattern();
    });

    window.addEventListener('resize', () => {
      renderer.resize();
      renderNow();
    });

    // ---------- Build & Boot ----------
    buildStampButtons();
    updatePlayUI();
    updateBoundaryUI();
    updateVisualUI();
    speedSlider.value = String(DEFAULT_SPEED);
    speedValue.textContent = `${DEFAULT_SPEED} 代/秒`;
    frameInitialShowcase();

    // ---------- Main RAF Loop ----------
    let lastTimestamp = performance.now();
    let accumulator = 0;

    function loop(now) {
      const dt = Math.min(0.25, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      if (state.running) {
        accumulator += dt;
        const interval = 1 / state.speed;
        let stepped = 0;
        const maxStepsPerFrame = 6;
        while (accumulator >= interval && stepped < maxStepsPerFrame) {
          engine.step();
          accumulator -= interval;
          stepped += 1;
        }
        if (stepped === maxStepsPerFrame && accumulator > interval * 2) {
          accumulator = 0;
        }
        if (stepped > 0) {
          updateTelemetry();
          renderNow();
        }
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);

    // Expose read/inspection handle for debugging & automated verification
    root.GolApp = {
      engine,
      renderer,
      getState: () => ({
        running: state.running,
        speed: state.speed,
        activePatternId: state.activePatternId,
        quarterTurns: state.quarterTurns,
        cellSize: renderer.cellSize,
        offsetX: renderer.offsetX,
        offsetY: renderer.offsetY,
        boundary: engine.getBoundary(),
        ageHeat: renderer.getOptions().ageHeat,
        showGrid: renderer.getOptions().showGrid,
        ...engine.getStats(),
      }),
      selectPattern,
      setRunning,
      stepOnce,
      refreshTelemetry: updateTelemetry,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
