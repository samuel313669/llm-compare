(() => {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const els = {
    algo: document.getElementById("algoSelect"),
    heuristic: document.getElementById("heuristicSelect"),
    diagonal: document.getElementById("diagonalToggle"),
    start: document.getElementById("btnStart"),
    pause: document.getElementById("btnPause"),
    clearPath: document.getElementById("btnClearPath"),
    clearAll: document.getElementById("btnClearAll"),
    speed: document.getElementById("speedSlider"),
    speedLabel: document.getElementById("speedLabel"),
    explored: document.getElementById("statExplored"),
    length: document.getElementById("statLength"),
    cost: document.getElementById("statCost"),
    time: document.getElementById("statTime"),
    status: document.getElementById("statusText"),
  };

  const state = {
    grid: PathLab.createGrid(),
    layout: null,
    brush: "wall",
    status: "idle",
    paused: false,
    player: null,
    result: null,
    mazeSteps: null,
    mazeIndex: 0,
    pendingGrid: null,
    drag: null,
    painting: false,
    lastTick: 0,
    visitOrder: new Map(),
    visitSeq: 0,
    flowTime: 0,
  };

  function options() {
    return {
      algorithm: els.algo.value,
      heuristic: els.heuristic.value,
      allowDiagonal: els.diagonal.checked,
    };
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function clearSearchVisual() {
    state.player = null;
    state.result = null;
    state.visitOrder = new Map();
    state.visitSeq = 0;
    if (state.status === "searching" || state.status === "done" || state.status === "paused") {
      state.status = "idle";
    }
    state.paused = false;
    els.pause.textContent = "暂停";
    updateStats(null);
  }

  function updateStats(result, exploredOverride) {
    const explored = exploredOverride != null ? exploredOverride : result ? result.explored : 0;
    els.explored.textContent = String(explored);
    if (!result || !result.found) {
      els.length.textContent = result && result.found === false && state.status === "done" ? "无路" : "—";
      els.cost.textContent = "—";
    } else {
      els.length.textContent = String(result.length);
      els.cost.textContent = LabLogic.formatCost(result.cost);
    }
    els.time.textContent = result ? `${result.timeMs.toFixed(2)} ms` : "—";
  }

  function syncHeuristicEnabled() {
    els.heuristic.disabled = !LabLogic.usesHeuristic(els.algo.value);
  }

  function resizeCanvas() {
    const wrap = canvas.parentElement;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cssW = Math.max(280, wrap.clientWidth);
    let cssH = Math.max(240, wrap.clientHeight);
    if (window.innerWidth <= 980) {
      cssH = Math.max(220, Math.round(cssW * (PathLab.DEFAULT_ROWS / PathLab.DEFAULT_COLS)) + 20);
    }
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.layout = PathLab.computeLayout(cssW, cssH, state.grid.cols, state.grid.rows);
    draw();
  }

  function cellRect(x, y) {
    const { layout } = state;
    return {
      px: layout.offsetX + x * layout.cell,
      py: layout.offsetY + y * layout.cell,
      size: layout.cell,
    };
  }

  function drawCell(x, y, color) {
    const { px, py, size } = cellRect(x, y);
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  }

  function terrainColor(type) {
    if (type === PathLab.CELL.WALL) return "#05080d";
    if (type === PathLab.CELL.MUD) return "#a56a38";
    return "#1a3344";
  }

  function draw() {
    const layout = state.layout;
    if (!layout) return;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = "#0b1822";
    ctx.fillRect(0, 0, cssW, cssH);

    const grid = state.grid;
    const snap = state.player ? LabLogic.playerSnapshot(state.player) : null;
    const open = new Set(snap ? snap.open : []);
    const closed = new Set(snap ? snap.closed : []);
    const path = snap && snap.done && snap.found ? snap.path : [];
    const pathSet = new Set(path.map((p) => p.x + "," + p.y));
    const t = state.flowTime;

    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        const k = x + "," + y;
        drawCell(x, y, terrainColor(PathLab.getCell(grid, x, y)));
        if (closed.has(k) && !pathSet.has(k)) {
          const order = state.visitOrder.get(k) || 0;
          const wave = 0.38 + 0.18 * Math.sin(t * 0.006 + order * 0.18);
          drawOverlay(x, y, `rgba(91, 77, 255, ${wave})`);
        } else if (open.has(k) && !pathSet.has(k)) {
          const pulse = 0.5 + 0.22 * Math.sin(t * 0.01 + x * 0.3 + y * 0.2);
          drawOverlay(x, y, `rgba(62, 198, 255, ${pulse})`);
        }
      }
    }

    if (path.length) {
      for (let i = 0; i < path.length; i++) {
        const p = path[i];
        const glow = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.012 - i * 0.45));
        drawOverlay(p.x, p.y, `rgba(255, 211, 106, ${0.55 + glow * 0.4})`);
      }
    }

    drawMarker(grid.start, "#3dff9a", "S");
    drawMarker(grid.end, "#ff5d6c", "E");
  }

  function drawOverlay(x, y, color) {
    const { px, py, size } = cellRect(x, y);
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  }

  function drawMarker(point, color, label) {
    const { layout } = state;
    const px = layout.offsetX + point.x * layout.cell;
    const py = layout.offsetY + point.y * layout.cell;
    ctx.fillStyle = color;
    ctx.beginPath();
    const r = Math.max(3, layout.cell * 0.22);
    if (ctx.roundRect) ctx.roundRect(px + 2, py + 2, layout.cell - 4, layout.cell - 4, r);
    else ctx.rect(px + 2, py + 2, layout.cell - 4, layout.cell - 4);
    ctx.fill();
    if (layout.cell >= 16) {
      ctx.fillStyle = "#062016";
      ctx.font = `700 ${Math.floor(layout.cell * 0.48)}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px + layout.cell / 2, py + layout.cell / 2 + 0.5);
    }
  }

  function pointerCell(event) {
    const rect = canvas.getBoundingClientRect();
    return PathLab.cellFromPoint(state.layout, event.clientX - rect.left, event.clientY - rect.top);
  }

  function applyInstantResult() {
    const result = Pathfinding.search(state.grid, options());
    state.result = result;
    state.player = LabLogic.createSearchPlayer(result);
    LabLogic.finishPlayer(state.player);
    state.visitOrder = new Map();
    state.visitSeq = 0;
    for (const cell of result.closed) {
      state.visitOrder.set(cell.x + "," + cell.y, state.visitSeq++);
    }
    state.status = "done";
    state.paused = false;
    updateStats(result);
    setStatus(result.found ? "已即时重算最短路径与探索范围" : "即时重算：终点不可达");
    draw();
  }

  function beginSearch() {
    if (state.status === "generating") return;
    const result = Pathfinding.search(state.grid, options());
    state.result = result;
    state.player = LabLogic.createSearchPlayer(result);
    state.visitOrder = new Map();
    state.visitSeq = 0;
    state.status = "searching";
    state.paused = false;
    els.pause.textContent = "暂停";
    updateStats(null, 0);
    els.time.textContent = `${result.timeMs.toFixed(2)} ms`;
    setStatus("正在演示搜索过程…");
    state.lastTick = 0;
  }

  function beginMaze(kind) {
    const work = LabLogic.cloneGrid(state.grid);
    const generated = MazeGen.generate(work, kind);
    state.pendingGrid = generated.grid;
    state.mazeSteps = generated.steps;
    state.mazeIndex = 0;
    state.grid = PathLab.createGrid(state.grid.cols, state.grid.rows);
    LabLogic.resetGrid(state.grid);
    clearSearchVisual();
    state.status = "generating";
    state.paused = false;
    setStatus("正在生成地图…");
  }

  function finishMaze() {
    state.grid = state.pendingGrid;
    state.pendingGrid = null;
    state.mazeSteps = null;
    state.status = "idle";
    setStatus("地图已生成，可开始搜索或继续编辑地形");
    draw();
  }

  function tick(now) {
    state.flowTime = now;
    const speed = Number(els.speed.value);
    const interval = LabLogic.tickIntervalMs(speed);
    if (!state.paused && now - state.lastTick >= interval) {
      state.lastTick = now;
      let budget = LabLogic.stepsPerTick(speed);
      if (state.status === "generating") budget = Math.max(budget * 6, 18);
      if (state.status === "generating" && state.mazeSteps) {
        for (let i = 0; i < budget && state.mazeIndex < state.mazeSteps.length; i++) {
          LabLogic.applyMazeStep(state.grid, state.mazeSteps[state.mazeIndex++]);
        }
        if (state.mazeIndex >= state.mazeSteps.length) finishMaze();
      } else if (state.status === "searching" && state.player) {
        const before = state.player.index;
        LabLogic.advancePlayer(state.player, budget);
        const events = state.player.result.events;
        for (let i = before; i < state.player.index; i++) {
          const ev = events[i];
          if (ev.type === "close") {
            state.visitOrder.set(ev.x + "," + ev.y, state.visitSeq++);
          }
        }
        updateStats(null, state.player.closed.size);
        els.time.textContent = `${state.result.timeMs.toFixed(2)} ms`;
        if (state.player.done) {
          state.status = "done";
          updateStats(state.result);
          setStatus(state.result.found ? "搜索完成：金色流光为最终路径" : "搜索完成：终点不可达");
        }
      }
    }
    draw();
    requestAnimationFrame(tick);
  }

  function onPointerDown(event) {
    if (state.status === "generating" || state.status === "searching") return;
    const cell = pointerCell(event);
    if (!cell) return;
    canvas.setPointerCapture(event.pointerId);
    const terminal = LabLogic.hitTerminal(state.grid, cell.x, cell.y);
    if (terminal) {
      state.drag = terminal;
      state.painting = false;
      return;
    }
    state.drag = null;
    state.painting = true;
    LabLogic.paintBrush(state.grid, cell.x, cell.y, state.brush);
    if (LabLogic.shouldInstantRecompute(state.status)) applyInstantResult();
    else {
      clearSearchVisual();
      draw();
    }
  }

  function onPointerMove(event) {
    if (!state.drag && !state.painting) return;
    const cell = pointerCell(event);
    if (!cell) return;
    if (state.drag) {
      if (LabLogic.moveTerminal(state.grid, state.drag, cell.x, cell.y)) {
        if (LabLogic.shouldInstantRecompute(state.status)) applyInstantResult();
        else {
          clearSearchVisual();
          draw();
        }
      }
      return;
    }
    if (state.painting) {
      LabLogic.paintBrush(state.grid, cell.x, cell.y, state.brush);
      if (LabLogic.shouldInstantRecompute(state.status)) applyInstantResult();
      else draw();
    }
  }

  function onPointerUp() {
    state.drag = null;
    state.painting = false;
  }

  document.querySelectorAll("[data-maze]").forEach((btn) => {
    btn.addEventListener("click", () => beginMaze(btn.getAttribute("data-maze")));
  });
  document.querySelectorAll("[data-brush]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.brush = btn.getAttribute("data-brush");
      document.querySelectorAll("[data-brush]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  els.start.addEventListener("click", beginSearch);
  els.pause.addEventListener("click", () => {
    if (state.status !== "searching" && state.status !== "generating" && state.status !== "paused") return;
    state.paused = !state.paused;
    if (state.paused) {
      state.status = state.mazeSteps ? "generating" : "searching";
      els.pause.textContent = "继续";
      setStatus("已暂停");
    } else {
      els.pause.textContent = "暂停";
      setStatus(state.mazeSteps ? "正在生成地图…" : "正在演示搜索过程…");
    }
  });
  els.clearPath.addEventListener("click", () => {
    if (state.status === "generating") return;
    clearSearchVisual();
    setStatus("已清除路径与探索痕迹");
    draw();
  });
  els.clearAll.addEventListener("click", () => {
    state.pendingGrid = null;
    state.mazeSteps = null;
    LabLogic.resetGrid(state.grid);
    clearSearchVisual();
    state.status = "idle";
    setStatus("已清空全图");
    draw();
  });
  els.algo.addEventListener("change", syncHeuristicEnabled);
  els.speed.addEventListener("input", () => {
    els.speedLabel.textContent = LabLogic.speedLabel(els.speed.value);
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("resize", resizeCanvas);

  syncHeuristicEnabled();
  els.speedLabel.textContent = LabLogic.speedLabel(els.speed.value);
  setStatus("绘制墙壁或泥地，选择算法后点击开始");
  resizeCanvas();
  requestAnimationFrame(tick);
})();
