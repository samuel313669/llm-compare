(function (global) {
  'use strict';

  const MazeLab = (global.MazeLab = global.MazeLab || {});
  const {
    DEFAULT_COLS,
    DEFAULT_ROWS,
    CELL_EMPTY,
    CELL_WALL,
    CELL_MUD,
    MUD_COST,
    GridModel,
    ALGORITHMS,
    runAlgorithm,
    generateMaze,
    heuristics,
    MazeRenderer,
  } = MazeLab;

  const ALGO_MAP = Object.create(null);
  for (let i = 0; i < ALGORITHMS.length; i++) {
    ALGO_MAP[ALGORITHMS[i].id] = ALGORITHMS[i];
  }

  function $(id) {
    return document.getElementById(id);
  }

  function formatCost(val, found) {
    if (!found) return '—';
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  }

  function formatMs(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
    if (ms < 1) return `${ms.toFixed(2)} ms`;
    if (ms < 10) return `${ms.toFixed(2)} ms`;
    return `${ms.toFixed(1)} ms`;
  }

  function computeSpeedConfig(sliderVal) {
    const v = Math.max(1, Math.min(100, Number(sliderVal) || 65));
    let label = '中速演示';
    if (v <= 20) label = '极慢教学';
    else if (v <= 45) label = '慢速教学';
    else if (v <= 72) label = '中速演示';
    else if (v <= 90) label = '快速演示';
    else label = '极速展示';

    // Map slider exponentially to events/second (slow ~6 ev/s up to near-instant ~3500 ev/s)
    const t = (v - 1) / 99;
    const eventsPerSec = v >= 98 ? Infinity : Math.round(6 * Math.pow(620, t));
    // Maze generation speed scales nicely so even slow setting completes in reasonable time
    const mazeEventsPerSec = v >= 98 ? Infinity : Math.round(140 * Math.pow(18, t));

    return { value: v, label, eventsPerSec, mazeEventsPerSec };
  }

  function computeMapSignature(grid) {
    // Fast FNV-1a style hash of terrain (excludes start/end so live drag updates nicely)
    let h = 2166136261 >>> 0;
    const cells = grid.cells;
    for (let i = 0; i < cells.length; i++) {
      h ^= cells[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= grid.startIdx;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= grid.endIdx;
    h = Math.imul(h, 16777619) >>> 0;
    return `${grid.cols}x${grid.rows}:${h.toString(16)}`;
  }

  function computeTerrainSignature(grid) {
    let h = 2166136261 >>> 0;
    const cells = grid.cells;
    for (let i = 0; i < cells.length; i++) {
      h ^= cells[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    return `${grid.cols}x${grid.rows}:${h.toString(16)}`;
  }

  function seedShowcaseLayout(grid) {
    // Showcase weighted-terrain lesson:
    // Start (5,11) -> End (39,11) straight line = 34 steps.
    // A central wall spans rows 5..17 except a 3-row mud shortcut (rows 10..12, cols 20..24).
    // BFS takes the 34-step mud shortcut (cost = 54), whereas A* & Dijkstra detour
    // above row 5 (48 steps, cost = 48) — visually proving why weights matter!
    grid.clearAll();
    const midC = Math.floor(grid.cols / 2); // 22 on 45x25
    const startR = grid.rowOf(grid.startIdx); // 11 on 45x25

    // Vertical wall barrier with upper/lower detours and a central mud gap
    for (let r = startR - 6; r <= startR + 6; r++) {
      if (r >= startR - 1 && r <= startR + 1) continue;
      const idx = grid.index(midC, r);
      if (!grid.isEndpoint(idx)) grid.setCell(idx, CELL_WALL);
    }
    // 5-cell-deep weighted mud patch across the direct shortcut opening
    for (let r = startR - 1; r <= startR + 1; r++) {
      for (let c = midC - 2; c <= midC + 2; c++) {
        const idx = grid.index(c, r);
        if (!grid.isEndpoint(idx)) grid.setCell(idx, CELL_MUD);
      }
    }
    // Secondary decorative mud pocket lower-right & subtle guide pillars on left/right
    for (let r = startR + 5; r <= startR + 8; r++) {
      for (let c = midC - 11; c <= midC - 8; c++) {
        const idx = grid.index(c, r);
        if (!grid.isEndpoint(idx)) grid.setCell(idx, CELL_MUD);
      }
    }
    for (let r = 2; r <= 6; r++) {
      const idx = grid.index(midC + 9, r);
      if (!grid.isEndpoint(idx)) grid.setCell(idx, CELL_WALL);
    }
  }

  function init() {
    const canvas = $('grid-canvas');
    const canvasStage = $('canvas-stage');
    const algoSelect = $('algo-select');
    const heuristicGroup = $('heuristic-group');
    const heuristicSelect = $('heuristic-select');
    const heuristicNote = $('heuristic-note');
    const diagonalToggle = $('diagonal-toggle');
    const speedSlider = $('speed-slider');
    const speedLabel = $('speed-label');
    const btnStart = $('btn-start');
    const btnPause = $('btn-pause');
    const btnClearPath = $('btn-clear-path');
    const btnClearAll = $('btn-clear-all');
    const statusBadge = $('status-badge');
    const statVisited = $('stat-visited');
    const statLength = $('stat-length');
    const statCost = $('stat-cost');
    const statTime = $('stat-time');
    const algoDesc = $('algo-desc');
    const algoBadge = $('algo-badge');
    const inspectorReadout = $('inspector-readout');
    const canvasToast = $('canvas-toast');
    const comparisonPanel = $('comparison-panel');
    const comparisonList = $('comparison-list');
    const btnClearHistory = $('btn-clear-history');
    const mazeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-maze]'));
    const brushButtons = Array.prototype.slice.call(document.querySelectorAll('[data-brush]'));

    const grid = new GridModel(DEFAULT_COLS, DEFAULT_ROWS);
    seedShowcaseLayout(grid);

    const renderer = new MazeRenderer(canvas, grid);

    const state = {
      phase: 'idle', // 'idle' | 'generating' | 'searching' | 'revealing' | 'paused' | 'completed'
      algorithmId: algoSelect.value || 'astar',
      heuristic: heuristicSelect.value || 'manhattan',
      allowDiagonal: Boolean(diagonalToggle.checked),
      brush: 'wall',
      speed: computeSpeedConfig(speedSlider.value),

      // Animation buffers
      rafId: null,
      lastFrameTime: 0,
      eventAccumulator: 0,
      searchResult: null,
      searchCursor: 0,
      closedRank: 0,
      totalCloseEvents: 0,
      liveRecalcCount: 0,
      pausedFromPhase: 'searching',

      // Maze generation animation
      mazeJob: null,
      mazeCursor: 0,

      // Pointer drag state
      pointerId: null,
      dragMode: null, // null | 'start' | 'end' | 'paint'
      paintValue: CELL_WALL,
      lastPaintIdx: -1,
      hoverIdx: -1,

      // Comparison history (scoped to current map signature)
      comparisonSignature: computeMapSignature(grid),
      history: [],
      toastTimer: null,
    };

    function scheduleRender() {
      if (state.rafId !== null) return;
      state.rafId = requestAnimationFrame(tick);
    }

    function showToast(msg, durationMs = 2000) {
      if (!canvasToast) return;
      canvasToast.textContent = msg;
      canvasToast.hidden = false;
      if (state.toastTimer !== null) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => {
        canvasToast.hidden = true;
        state.toastTimer = null;
      }, durationMs);
    }

    const statusBadgeText = statusBadge ? statusBadge.querySelector('.status-text') : null;
    const btnStartIcon =
      '<svg class="btn-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.2 2.8a.6.6 0 0 1 .92-.5l8.1 5.2a.6.6 0 0 1 0 1l-8.1 5.2a.6.6 0 0 1-.92-.5V2.8Z"/></svg>';
    const btnPauseIcon =
      '<svg class="btn-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.8" width="3.2" height="10.4" rx="0.8"/><rect x="9.3" y="2.8" width="3.2" height="10.4" rx="0.8"/></svg>';

    function setStatus(text, cssClass) {
      if (statusBadgeText) {
        statusBadgeText.textContent = text;
      } else {
        statusBadge.textContent = text;
      }
      statusBadge.className = `status-badge ${cssClass}`;
    }

    function updateAlgorithmUI() {
      const meta = ALGO_MAP[state.algorithmId] || ALGORITHMS[0];
      if (algoDesc) algoDesc.textContent = meta.description;
      if (algoBadge) {
        if (meta.optimal) {
          algoBadge.textContent = '全局最优';
          algoBadge.className = 'algo-badge is-optimal';
        } else if (meta.id === 'bfs') {
          algoBadge.textContent = '最少步数';
          algoBadge.className = 'algo-badge is-weighted';
        } else {
          algoBadge.textContent = '非最优';
          algoBadge.className = 'algo-badge is-suboptimal';
        }
      }

      if (meta.usesHeuristic) {
        heuristicSelect.disabled = false;
        if (heuristicGroup) heuristicGroup.classList.remove('is-disabled');
        const resolved = heuristics.resolveHeuristic(state.heuristic, state.allowDiagonal);
        if (resolved.corrected && heuristicNote) {
          heuristicNote.textContent = '对角模式自动启用 Octile 保证最优';
          heuristicNote.hidden = false;
        } else if (heuristicNote) {
          heuristicNote.textContent = '';
          heuristicNote.hidden = true;
        }
      } else {
        heuristicSelect.disabled = true;
        if (heuristicGroup) heuristicGroup.classList.add('is-disabled');
        if (heuristicNote) {
          heuristicNote.textContent = '';
          heuristicNote.hidden = true;
        }
      }
    }

    function updateControlButtons() {
      const p = state.phase;
      if (p === 'searching' || p === 'revealing') {
        btnStart.innerHTML = `${btnStartIcon}<span>重新开始</span>`;
        btnStart.disabled = false;
        btnPause.disabled = false;
        btnPause.innerHTML = `${btnPauseIcon}<span>暂停</span>`;
      } else if (p === 'paused') {
        btnStart.innerHTML = `${btnStartIcon}<span>重新开始</span>`;
        btnStart.disabled = false;
        btnPause.disabled = false;
        btnPause.innerHTML = `${btnStartIcon}<span>继续</span>`;
      } else if (p === 'generating') {
        btnStart.innerHTML = `${btnStartIcon}<span>开始寻路</span>`;
        btnStart.disabled = true;
        btnPause.disabled = true;
        btnPause.innerHTML = `${btnPauseIcon}<span>暂停</span>`;
      } else {
        btnStart.innerHTML = `${btnStartIcon}<span>开始寻路</span>`;
        btnStart.disabled = false;
        btnPause.disabled = true;
        btnPause.innerHTML = `${btnPauseIcon}<span>暂停</span>`;
      }
    }

    function updateStats(visited, steps, cost, timeMs, found, isLive = false) {
      if (visited === null) {
        statVisited.textContent = '—';
        statLength.textContent = '—';
        statCost.textContent = '—';
        statTime.textContent = '—';
        return;
      }
      statVisited.textContent = String(visited);
      if (found === null) {
        statLength.textContent = '…';
        statCost.textContent = '…';
      } else if (!found) {
        statLength.textContent = '无路径';
        statCost.textContent = '∞';
      } else {
        statLength.textContent = `${steps} 步`;
        statCost.textContent = formatCost(cost, true);
      }
      statTime.textContent = formatMs(timeMs);
      if (isLive) {
        statTime.title = '实时重算核心耗时（不含绘制）';
      }
    }

    function updateInspector(idx) {
      if (!inspectorReadout) return;
      if (idx < 0 || idx >= grid.size) {
        inspectorReadout.textContent = '悬停网格查看坐标与代价';
        return;
      }
      const c = grid.colOf(idx);
      const r = grid.rowOf(idx);
      let terrain = '空地 (1)';
      if (idx === grid.startIdx) terrain = '起点 (S)';
      else if (idx === grid.endIdx) terrain = '终点 (E)';
      else if (grid.cells[idx] === CELL_WALL) terrain = '墙壁';
      else if (grid.cells[idx] === CELL_MUD) terrain = `泥地 (${MUD_COST})`;

      let extra = '';
      const res = state.searchResult;
      if (
        res &&
        (state.phase === 'completed' || state.phase === 'revealing' || state.phase === 'paused') &&
        res.gScores[idx] !== Infinity
      ) {
        const gTxt = formatCost(res.gScores[idx], true);
        if (state.algorithmId === 'astar' || state.algorithmId === 'greedy') {
          const hTxt = formatCost(res.hScores[idx], true);
          const fTxt = formatCost(res.fScores[idx], true);
          extra = ` · g=${gTxt} h=${hTxt} f=${fTxt}`;
        } else if (state.algorithmId === 'dijkstra') {
          extra = ` · g=${gTxt}`;
        } else {
          const dTxt = formatCost(res.fScores[idx], true);
          extra = ` · depth=${dTxt} g=${gTxt}`;
        }
      }
      inspectorReadout.textContent = `(${c}, ${r}) ${terrain}${extra}`;
    }

    function recordComparison(result) {
      const sig = computeMapSignature(grid);
      if (sig !== state.comparisonSignature) {
        state.comparisonSignature = sig;
        state.history = [];
      }

      const meta = ALGO_MAP[result.algorithmId];
      const hTag = result.effectiveHeuristic
        ? result.effectiveHeuristic.id === 'octile'
          ? 'Octile'
          : result.effectiveHeuristic.id === 'euclidean'
            ? '欧氏'
            : '曼哈顿'
        : '—';
      const key = `${result.algorithmId}|${hTag}|${result.allowDiagonal ? 8 : 4}`;

      const entry = {
        key,
        name: meta ? meta.shortName : result.algorithmId,
        hTag,
        dirTag: result.allowDiagonal ? '8向' : '4向',
        found: result.found,
        visited: result.visitedCount,
        steps: result.pathSteps,
        cost: result.totalCost,
        ms: result.computeTimeMs,
        optimal: Boolean(meta && meta.optimal),
      };

      const existingIdx = state.history.findIndex((item) => item.key === key);
      if (existingIdx !== -1) {
        state.history.splice(existingIdx, 1);
      }
      state.history.unshift(entry);
      if (state.history.length > 6) state.history.length = 6;
      renderComparisonHistory();
    }

    function clearComparisonHistory() {
      state.history = [];
      state.comparisonSignature = computeMapSignature(grid);
      renderComparisonHistory();
    }

    function renderComparisonHistory() {
      if (!comparisonPanel || !comparisonList) return;
      if (state.history.length === 0) {
        comparisonPanel.hidden = true;
        comparisonList.innerHTML = '';
        return;
      }
      comparisonPanel.hidden = false;
      comparisonList.innerHTML = '';

      // Compute best (minimum) cost among found runs for highlight badge
      let minCost = Infinity;
      for (let i = 0; i < state.history.length; i++) {
        if (state.history[i].found && state.history[i].cost < minCost) {
          minCost = state.history[i].cost;
        }
      }

      for (let i = 0; i < state.history.length; i++) {
        const item = state.history[i];
        const chip = document.createElement('div');
        chip.className = 'comparison-chip';
        if (item.found && Math.abs(item.cost - minCost) < 1e-6) {
          chip.classList.add('is-best');
        }
        const metaTxt = item.hTag === '—' ? item.dirTag : `${item.dirTag}·${item.hTag}`;
        const pathTxt = item.found
          ? `${item.steps}步 / 代价${formatCost(item.cost, true)}`
          : '无路径';
        chip.innerHTML = `
          <span class="comp-title">
            <strong>${item.name}</strong>
            <small>${metaTxt}</small>
          </span>
          <span class="comp-metrics">
            <span>探 ${item.visited}</span>
            <span>${pathTxt}</span>
            <span>${formatMs(item.ms)}</span>
          </span>
        `;
        comparisonList.appendChild(chip);
      }
    }

    function finalizeMazeJobImmediately() {
      if (!state.mazeJob) return;
      grid.startIdx = state.mazeJob.startIdx;
      grid.endIdx = state.mazeJob.endIdx;
      grid.copyFromCells(state.mazeJob.finalCells);
      state.mazeJob = null;
      state.mazeCursor = 0;
      state.eventAccumulator = 0;
      state.phase = 'idle';
      clearComparisonHistory();
      updateControlButtons();
      setStatus('就绪', 'status-idle');
      scheduleRender();
    }

    function clearSearchOnly(keepStatus = false) {
      if (state.phase === 'generating') finalizeMazeJobImmediately();
      state.searchResult = null;
      state.searchCursor = 0;
      state.closedRank = 0;
      state.totalCloseEvents = 0;
      state.eventAccumulator = 0;
      state.phase = 'idle';
      renderer.clearSearchState();
      updateStats(null, null, null, null, null);
      updateControlButtons();
      if (!keepStatus) setStatus('就绪', 'status-idle');
      updateInspector(state.hoverIdx);
      scheduleRender();
    }

    function clearAllBoard() {
      state.mazeJob = null;
      state.mazeCursor = 0;
      state.searchResult = null;
      state.searchCursor = 0;
      state.closedRank = 0;
      state.totalCloseEvents = 0;
      state.eventAccumulator = 0;
      state.phase = 'idle';
      grid.clearAll();
      renderer.clearSearchState();
      renderer.clearWallPops();
      clearComparisonHistory();
      updateStats(null, null, null, null, null);
      updateControlButtons();
      setStatus('已清空全图', 'status-idle');
      updateInspector(state.hoverIdx);
      scheduleRender();
    }

    function startSearch() {
      if (state.phase === 'generating') {
        finalizeMazeJobImmediately();
      }
      renderer.clearSearchState();
      const result = runAlgorithm(grid, state.algorithmId, {
        heuristic: state.heuristic,
        allowDiagonal: state.allowDiagonal,
        recordEvents: true,
      });

      state.searchResult = result;
      state.searchCursor = 0;
      state.closedRank = 0;
      state.eventAccumulator = 0;

      let closeCount = 0;
      for (let i = 0; i < result.events.length; i++) {
        if (result.events[i].type === 'close') closeCount++;
      }
      state.totalCloseEvents = Math.max(1, closeCount);

      if (state.speed.eventsPerSec === Infinity) {
        const now = performance.now();
        renderer.applyInstantSearchResult(result, now);
        state.searchCursor = result.events.length;
        state.closedRank = result.visitedCount;
        state.phase = 'completed';
        updateStats(result.visitedCount, result.pathSteps, result.totalCost, result.computeTimeMs, result.found);
        setStatus(result.found ? '完成 · 拖动起终点可实时重算' : '未找到路径', result.found ? 'status-done' : 'status-error');
        recordComparison(result);
        updateControlButtons();
        updateInspector(state.hoverIdx);
        scheduleRender();
        return;
      }

      state.phase = 'searching';
      state.lastFrameTime = performance.now();
      updateStats(0, null, null, result.computeTimeMs, null);
      setStatus(`搜索中 · ${ALGO_MAP[state.algorithmId].shortName}`, 'status-running');
      updateControlButtons();
      scheduleRender();
    }

    function runInstantRecalc(reason) {
      const result = runAlgorithm(grid, state.algorithmId, {
        heuristic: state.heuristic,
        allowDiagonal: state.allowDiagonal,
        recordEvents: false,
      });
      const now = performance.now();
      state.searchResult = result;
      state.searchCursor = 0;
      state.closedRank = result.visitedCount;
      state.totalCloseEvents = Math.max(1, result.visitedCount);
      state.phase = 'completed';
      state.liveRecalcCount++;
      renderer.applyInstantSearchResult(result, now);
      updateStats(
        result.visitedCount,
        result.pathSteps,
        result.totalCost,
        result.computeTimeMs,
        result.found,
        true
      );
      if (result.found) {
        setStatus(`实时重算 · ${ALGO_MAP[state.algorithmId].shortName}`, 'status-live');
      } else {
        setStatus('实时重算 · 目标不可达', 'status-error');
      }
      if (reason === 'config') {
        recordComparison(result);
      } else if (reason === 'terrain') {
        // Terrain changed; refresh comparison baseline cleanly
        state.comparisonSignature = computeMapSignature(grid);
        state.history = [];
        recordComparison(result);
      }
      updateControlButtons();
      updateInspector(state.hoverIdx);
      scheduleRender();
    }

    function togglePause() {
      if (state.phase === 'searching' || state.phase === 'revealing') {
        state.pausedFromPhase = state.phase;
        state.phase = 'paused';
        setStatus('已暂停', 'status-paused');
        updateControlButtons();
        updateInspector(state.hoverIdx);
      } else if (state.phase === 'paused') {
        state.phase = state.pausedFromPhase === 'revealing' ? 'revealing' : 'searching';
        state.lastFrameTime = performance.now();
        setStatus(
          state.phase === 'revealing'
            ? '绘制最短路径…'
            : `搜索中 · ${ALGO_MAP[state.algorithmId].shortName}`,
          'status-running'
        );
        updateControlButtons();
        scheduleRender();
      }
    }

    function startMazeGeneration(type) {
      if (state.phase === 'generating') {
        state.mazeJob = null;
      }
      renderer.clearSearchState();
      renderer.clearWallPops();
      state.searchResult = null;
      state.searchCursor = 0;
      state.closedRank = 0;
      state.eventAccumulator = 0;
      updateStats(null, null, null, null, null);

      const job = generateMaze(grid, type);
      grid.startIdx = job.startIdx;
      grid.endIdx = job.endIdx;
      grid.cells.fill(job.initialFill === 'wall' ? CELL_WALL : CELL_EMPTY);
      grid.cells[grid.startIdx] = CELL_EMPTY;
      grid.cells[grid.endIdx] = CELL_EMPTY;

      clearComparisonHistory();

      if (state.speed.mazeEventsPerSec === Infinity) {
        grid.copyFromCells(job.finalCells);
        state.mazeJob = null;
        state.phase = 'idle';
        setStatus('迷宫已生成', 'status-idle');
        updateControlButtons();
        scheduleRender();
        return;
      }

      state.mazeJob = job;
      state.mazeCursor = 0;
      state.phase = 'generating';
      state.lastFrameTime = performance.now();
      const labels = {
        backtracker: '生成中 · 递归回溯迷宫',
        division: '生成中 · 递归分割迷宫',
        random: '生成中 · 随机障碍与泥地',
      };
      setStatus(labels[type] || '生成迷宫中', 'status-running');
      updateControlButtons();
      scheduleRender();
    }

    function finishSearchPlayback(now) {
      const res = state.searchResult;
      if (!res) return;
      updateStats(res.visitedCount, res.pathSteps, res.totalCost, res.computeTimeMs, res.found);
      recordComparison(res);
      if (res.found && res.path.length > 0) {
        state.phase = 'revealing';
        renderer.startPathReveal(res.path, now);
        setStatus('绘制最短路径…', 'status-running');
        updateControlButtons();
      } else {
        state.phase = 'completed';
        setStatus('未找到路径 · 可调整障碍或拖动起终点', 'status-error');
        updateControlButtons();
        showToast('起点与终点之间没有可达路径', 2400);
      }
      updateInspector(state.hoverIdx);
    }

    function tick(now) {
      state.rafId = null;
      const dt = Math.min(0.06, Math.max(0, (now - state.lastFrameTime) / 1000));
      state.lastFrameTime = now;

      let needsNext = false;

      if (state.phase === 'generating' && state.mazeJob) {
        const job = state.mazeJob;
        const speed = state.speed.mazeEventsPerSec;
        if (speed === Infinity) {
          finalizeMazeJobImmediately();
        } else {
          state.eventAccumulator += dt * speed;
          const steps = Math.min(job.events.length - state.mazeCursor, Math.floor(state.eventAccumulator));
          if (steps > 0) {
            state.eventAccumulator -= steps;
            for (let i = 0; i < steps; i++) {
              const ev = job.events[state.mazeCursor++];
              if (ev.type === 'carve') {
                grid.cells[ev.idx] = CELL_EMPTY;
              } else if (ev.type === 'wall') {
                if (!grid.isEndpoint(ev.idx)) grid.cells[ev.idx] = CELL_WALL;
              } else if (ev.type === 'mud') {
                if (!grid.isEndpoint(ev.idx)) grid.cells[ev.idx] = CELL_MUD;
              }
              renderer.markWallPop(ev.idx, now);
            }
          }
          if (state.mazeCursor >= job.events.length) {
            grid.copyFromCells(job.finalCells);
            state.mazeJob = null;
            state.phase = 'idle';
            state.eventAccumulator = 0;
            clearComparisonHistory();
            setStatus('迷宫已生成 · 点击「开始寻路」', 'status-idle');
            updateControlButtons();
          } else {
            needsNext = true;
          }
        }
      } else if (state.phase === 'searching' && state.searchResult) {
        const res = state.searchResult;
        const speed = state.speed.eventsPerSec;
        if (speed === Infinity) {
          renderer.applyInstantSearchResult(res, now);
          state.searchCursor = res.events.length;
          state.closedRank = res.visitedCount;
          state.phase = 'completed';
          updateStats(res.visitedCount, res.pathSteps, res.totalCost, res.computeTimeMs, res.found);
          recordComparison(res);
          setStatus(res.found ? '完成 · 拖动起终点可实时重算' : '未找到路径', res.found ? 'status-done' : 'status-error');
          updateControlButtons();
        } else {
          state.eventAccumulator += dt * speed;
          // At fast speeds advance multiple events smoothly per frame
          const maxSteps = Math.min(res.events.length - state.searchCursor, Math.floor(state.eventAccumulator));
          if (maxSteps > 0) {
            state.eventAccumulator -= maxSteps;
            for (let i = 0; i < maxSteps; i++) {
              const ev = res.events[state.searchCursor++];
              if (ev.type === 'close') {
                state.closedRank++;
                renderer.applySearchEvent(ev, state.closedRank, state.totalCloseEvents, now);
              } else {
                renderer.applySearchEvent(ev, state.closedRank, state.totalCloseEvents, now);
              }
            }
            statVisited.textContent = String(state.closedRank);
          }

          if (state.searchCursor >= res.events.length) {
            finishSearchPlayback(now);
          }
          needsNext = true;
        }
      } else if (state.phase === 'revealing') {
        const stillAnimating = renderer.render(now);
        if (renderer.pathRevealComplete || !stillAnimating) {
          state.phase = 'completed';
          setStatus('完成 · 拖动起终点可实时重算', 'status-done');
          updateControlButtons();
          updateInspector(state.hoverIdx);
        }
        if (stillAnimating) scheduleRender();
        return;
      }

      const animating = renderer.render(now);
      if (state.phase === 'revealing' && !animating) {
        state.phase = 'completed';
        setStatus('完成 · 拖动起终点可实时重算', 'status-done');
        updateControlButtons();
      }
      if (needsNext || animating) {
        scheduleRender();
      }
    }

    // --- Event wiring ---
    algoSelect.addEventListener('change', () => {
      state.algorithmId = algoSelect.value;
      updateAlgorithmUI();
      if (state.phase === 'completed') {
        runInstantRecalc('config');
      } else if (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing') {
        clearSearchOnly();
      }
    });

    heuristicSelect.addEventListener('change', () => {
      state.heuristic = heuristicSelect.value;
      updateAlgorithmUI();
      if (state.phase === 'completed' && ALGO_MAP[state.algorithmId].usesHeuristic) {
        runInstantRecalc('config');
      } else if (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing') {
        clearSearchOnly();
      }
    });

    diagonalToggle.addEventListener('change', () => {
      state.allowDiagonal = Boolean(diagonalToggle.checked);
      updateAlgorithmUI();
      if (state.phase === 'completed') {
        runInstantRecalc('config');
      } else if (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing') {
        clearSearchOnly();
      }
    });

    speedSlider.addEventListener('input', () => {
      state.speed = computeSpeedConfig(speedSlider.value);
      speedLabel.textContent = state.speed.label;
    });

    btnStart.addEventListener('click', startSearch);
    btnPause.addEventListener('click', togglePause);
    btnClearPath.addEventListener('click', () => clearSearchOnly());
    btnClearAll.addEventListener('click', clearAllBoard);
    if (btnClearHistory) btnClearHistory.addEventListener('click', clearComparisonHistory);

    mazeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-maze');
        if (type) startMazeGeneration(type);
      });
    });

    function setBrush(brush) {
      state.brush = brush;
      brushButtons.forEach((btn) => {
        const active = btn.getAttribute('data-brush') === brush;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    brushButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const brush = btn.getAttribute('data-brush');
        if (brush) setBrush(brush);
      });
    });

    // Pointer interaction on canvas
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    function applyPaintLine(fromIdx, toIdx, value, now) {
      const indices = grid.getLineIndices(fromIdx, toIdx);
      let changed = false;
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        if (grid.isEndpoint(idx)) continue;
        if (grid.setCell(idx, value)) {
          changed = true;
          renderer.markWallPop(idx, now);
        }
      }
      return changed;
    }

    function updateCursorForHover(idx) {
      if (state.dragMode === 'start' || state.dragMode === 'end') {
        canvas.style.cursor = 'grabbing';
      } else if (idx === grid.startIdx || idx === grid.endIdx) {
        canvas.style.cursor = 'grab';
      } else {
        canvas.style.cursor = 'crosshair';
      }
    }

    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.button !== 2) return;
      const idx = renderer.hitTest(ev.clientX, ev.clientY);
      if (idx === -1) return;

      if (state.phase === 'generating') {
        finalizeMazeJobImmediately();
      }

      const wasCompleted = state.phase === 'completed';
      state.pointerId = ev.pointerId;
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch (_) {
        // Ignore capture failure in synthetic tests
      }

      if (ev.button === 0 && idx === grid.startIdx) {
        state.dragMode = 'start';
        renderer.setDraggingEndpoint('start');
        updateCursorForHover(idx);
        if (!wasCompleted && (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing')) {
          clearSearchOnly();
        }
        scheduleRender();
        return;
      }

      if (ev.button === 0 && idx === grid.endIdx) {
        state.dragMode = 'end';
        renderer.setDraggingEndpoint('end');
        updateCursorForHover(idx);
        if (!wasCompleted && (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing')) {
          clearSearchOnly();
        }
        scheduleRender();
        return;
      }

      // Terrain editing (left click uses brush with smart toggle; right click always erases)
      state.dragMode = 'paint';
      if (ev.button === 2 || state.brush === 'erase') {
        state.paintValue = CELL_EMPTY;
      } else if (state.brush === 'wall') {
        state.paintValue = grid.getCell(idx) === CELL_WALL ? CELL_EMPTY : CELL_WALL;
      } else if (state.brush === 'mud') {
        state.paintValue = grid.getCell(idx) === CELL_MUD ? CELL_EMPTY : CELL_MUD;
      }
      state.lastPaintIdx = idx;

      if (!wasCompleted && (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing')) {
        clearSearchOnly();
      }

      const changed = applyPaintLine(idx, idx, state.paintValue, performance.now());
      if (changed) {
        if (wasCompleted) {
          runInstantRecalc('terrain');
        } else {
          scheduleRender();
        }
      }
      updateInspector(idx);
    });

    canvas.addEventListener('pointermove', (ev) => {
      const idx = renderer.hitTest(ev.clientX, ev.clientY);
      if (idx !== state.hoverIdx) {
        state.hoverIdx = idx;
        renderer.setHoverIdx(idx);
        updateInspector(idx);
        scheduleRender();
      }
      updateCursorForHover(idx);

      if (!state.dragMode || (state.pointerId !== null && ev.pointerId !== state.pointerId)) {
        return;
      }
      if (idx === -1) return;

      if (state.dragMode === 'start') {
        if (grid.setStart(idx)) {
          if (state.phase === 'completed') {
            runInstantRecalc('endpoint');
          } else {
            scheduleRender();
          }
          updateInspector(idx);
        }
      } else if (state.dragMode === 'end') {
        if (grid.setEnd(idx)) {
          if (state.phase === 'completed') {
            runInstantRecalc('endpoint');
          } else {
            scheduleRender();
          }
          updateInspector(idx);
        }
      } else if (state.dragMode === 'paint') {
        const from = state.lastPaintIdx === -1 ? idx : state.lastPaintIdx;
        state.lastPaintIdx = idx;
        const changed = applyPaintLine(from, idx, state.paintValue, performance.now());
        if (changed) {
          if (state.phase === 'completed') {
            runInstantRecalc('terrain');
          } else {
            scheduleRender();
          }
        }
      }
    });

    function endDrag(ev) {
      if (state.pointerId !== null && ev && ev.pointerId !== undefined && ev.pointerId !== state.pointerId) {
        return;
      }
      state.dragMode = null;
      state.lastPaintIdx = -1;
      state.pointerId = null;
      renderer.setDraggingEndpoint(null);
      updateCursorForHover(state.hoverIdx);
      scheduleRender();
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => {
      if (!state.dragMode) {
        state.hoverIdx = -1;
        renderer.setHoverIdx(-1);
        updateInspector(-1);
        scheduleRender();
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (ev) => {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const key = ev.key.toLowerCase();
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (state.phase === 'searching' || state.phase === 'paused' || state.phase === 'revealing') {
          togglePause();
        } else if (state.phase !== 'generating') {
          startSearch();
        }
      } else if (key === 'r') {
        clearSearchOnly();
      } else if (key === 'c') {
        clearAllBoard();
      } else if (key === '1') {
        algoSelect.value = 'astar';
        algoSelect.dispatchEvent(new Event('change'));
      } else if (key === '2') {
        algoSelect.value = 'dijkstra';
        algoSelect.dispatchEvent(new Event('change'));
      } else if (key === '3') {
        algoSelect.value = 'bfs';
        algoSelect.dispatchEvent(new Event('change'));
      } else if (key === '4') {
        algoSelect.value = 'dfs';
        algoSelect.dispatchEvent(new Event('change'));
      } else if (key === '5') {
        algoSelect.value = 'greedy';
        algoSelect.dispatchEvent(new Event('change'));
      } else if (key === 'd') {
        diagonalToggle.checked = !diagonalToggle.checked;
        diagonalToggle.dispatchEvent(new Event('change'));
      } else if (key === 'h' && !heuristicSelect.disabled) {
        heuristicSelect.value = heuristicSelect.value === 'manhattan' ? 'euclidean' : 'manhattan';
        heuristicSelect.dispatchEvent(new Event('change'));
      } else if (key === 'w') {
        setBrush('wall');
      } else if (key === 'm') {
        setBrush('mud');
      } else if (key === 'e') {
        setBrush('erase');
      }
    });

    // Responsive resize observer
    function handleResize() {
      renderer.resize();
      renderer.render(performance.now());
      scheduleRender();
    }

    if (typeof ResizeObserver !== 'undefined' && canvasStage) {
      const ro = new ResizeObserver(() => handleResize());
      ro.observe(canvasStage);
    }
    window.addEventListener('resize', handleResize);

    // Initial render
    speedLabel.textContent = state.speed.label;
    updateAlgorithmUI();
    updateControlButtons();
    setStatus('就绪 · 点击「开始寻路」或生成迷宫', 'status-idle');
    updateInspector(-1);
    renderer.resize();
    renderer.render(performance.now());
    scheduleRender();

    // Clean read-only inspection interface for diagnostics & automated tests
    global.MazeLabApp = {
      getState: () => ({
        phase: state.phase,
        algorithmId: state.algorithmId,
        heuristic: state.heuristic,
        allowDiagonal: state.allowDiagonal,
        brush: state.brush,
        speedValue: state.speed.value,
        liveRecalcCount: state.liveRecalcCount,
        historyCount: state.history.length,
        startIdx: grid.startIdx,
        endIdx: grid.endIdx,
        cols: grid.cols,
        rows: grid.rows,
      }),
      getLastResult: () => state.searchResult,
      getHistory: () => state.history.slice(),
      getGrid: () => grid,
      getRenderer: () => renderer,
      getCellClientPos: (col, row) => {
        const rect = canvas.getBoundingClientRect();
        const m = renderer.getMetrics();
        const scaleX = m.width > 0 ? rect.width / m.width : 1;
        const scaleY = m.height > 0 ? rect.height / m.height : 1;
        return {
          x: rect.left + (m.offsetX + (col + 0.5) * m.cellSize) * scaleX,
          y: rect.top + (m.offsetY + (row + 0.5) * m.cellSize) * scaleY,
        };
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
