import { AI, EVOLUTION, STORAGE_BEST } from "./constants.js";
import { TetrisEngine } from "./tetris-engine.js";
import { SevenBag } from "./bag.js";
import { createRng } from "./prng.js";
import {
  decideMove,
  rankPlacements,
  cloneWeights,
  randomWeights,
} from "./ai-evaluator.js";
import { createNextGeneration, createRandomGenome } from "./evolution.js";
import {
  drawBoardState,
  drawPreviewPiece,
  drawFeatureBars,
  drawGeneBarcode,
  drawEvolutionChart,
} from "./render.js";

function loadBest() {
  try {
    return parseInt(localStorage.getItem(STORAGE_BEST) || "0", 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(n) {
  try {
    localStorage.setItem(STORAGE_BEST, String(n));
  } catch {
    /* ignore */
  }
}

export function bootstrapTetriEvo(dom) {
  const state = {
    mode: "master",
    weights: cloneWeights(AI.DEFAULT_WEIGHTS),
    speed: 1,
    best: loadBest(),
    master: null,
    vs: null,
    evolution: null,
    lastFrame: 0,
    acc: 0,
    lastInsight: null,
    topGhosts: [],
  };

  function fmt(n, w = 6) {
    return String(n).padStart(w, "0");
  }

  function updateHud(engine, prefix = "") {
    const scoreEl = dom[`${prefix}score`];
    const linesEl = dom[`${prefix}lines`];
    const levelEl = dom[`${prefix}level`];
    const comboEl = dom[`${prefix}combo`];
    const ppsEl = dom[`${prefix}pps`];
    const tetrisEl = dom[`${prefix}tetris`];
    if (scoreEl) scoreEl.textContent = fmt(engine.score);
    if (linesEl) linesEl.textContent = fmt(engine.lines, 4);
    if (levelEl) levelEl.textContent = fmt(engine.level, 2);
    if (comboEl) comboEl.textContent = engine.combo;
    const tetrisRate =
      engine.lineClearEvents > 0
        ? ((engine.tetrisCount / engine.lineClearEvents) * 100).toFixed(0) + "%"
        : "0%";
    if (tetrisEl) tetrisEl.textContent = tetrisRate;
    if (ppsEl && engine.pieces > 0) {
      const pps = (engine.pieces / Math.max(1, (performance.now() - engine.runStart) / 1000)).toFixed(1);
      ppsEl.textContent = pps;
    }
    if (engine.score > state.best) {
      state.best = engine.score;
      saveBest(state.best);
    }
    if (dom.best) dom.best.textContent = fmt(state.best);
  }

  function createEngine(opts = {}) {
    const eng = new TetrisEngine(opts);
    eng.runStart = performance.now();
    eng.pieceAcc = 0;
    return eng;
  }

  function masterStep(engine) {
    if (!engine.alive || !engine.current) return;
    const move = decideMove(
      {
        board: engine.exportBoard(),
        current: engine.current.type,
        hold: engine.hold,
        holdUsed: engine.holdUsed,
        queue: engine.peekQueue(3),
      },
      state.weights,
    );
    if (!move) {
      engine.alive = false;
      return;
    }
    if (state.mode === "master") {
      state.lastInsight = move;
      state.topGhosts = rankPlacements(engine.exportBoard(), engine.current.type, state.weights, 3);
    }
    if (move.usedHold) engine.tryHold();
    engine.applyAIMove(move.rot, move.x);
  }

  function resetMaster() {
    state.master = createEngine({ seed: 42 });
    state.master.runStart = performance.now();
    masterStep(state.master);
    updateHud(state.master);
  }

  function resetVs() {
    const bag = new SevenBag(createRng(77));
    const pieceSource = { next: () => bag.next() };
    state.vs = {
      bag,
      pieceSource,
      human: createEngine({ pieceSource }),
      ai: createEngine({ pieceSource }),
      humanActive: true,
    };
    state.vs.ai.runStart = performance.now();
    state.vs.human.runStart = performance.now();
    aiStepVs();
    updateHud(state.vs.human, "human");
    updateHud(state.vs.ai, "ai");
  }

  function aiStepVs() {
    const ai = state.vs.ai;
    if (!ai.alive || !ai.current) return;
    const move = decideMove(
      {
        board: ai.exportBoard(),
        current: ai.current.type,
        hold: ai.hold,
        holdUsed: ai.holdUsed,
        queue: ai.peekQueue(3),
      },
      AI.DEFAULT_WEIGHTS,
    );
    if (!move) {
      ai.alive = false;
      return;
    }
    if (move.usedHold) ai.tryHold();
    ai.applyAIMove(move.rot, move.x);
  }

  function initEvolution() {
    const rng = createRng(5);
    state.evolution = {
      generation: 1,
      genomes: Array.from({ length: EVOLUTION.POPULATION_SIZE }, () => createRandomGenome(rng)),
      engines: [],
      history: [],
      turbo: false,
      selected: null,
    };
    spawnEvolutionGeneration();
  }

  function spawnEvolutionGeneration() {
    const evo = state.evolution;
    evo.engines = evo.genomes.map((g, i) => {
      const bag = new SevenBag(createRng(1000 + evo.generation * 31 + i));
      const eng = createEngine({ bag });
      eng.genome = g;
      eng.generationLinesStart = eng.lines;
      return eng;
    });
  }

  function evolutionStepAll(steps = 1) {
    const evo = state.evolution;
    for (let s = 0; s < steps; s++) {
      let allDone = true;
      for (const eng of evo.engines) {
        if (!eng.alive) continue;
        if (eng.lines - eng.generationLinesStart >= EVOLUTION.MAX_LINES_PER_GENERATION) {
          eng.alive = false;
          continue;
        }
        allDone = false;
        const move = decideMove(
          {
            board: eng.exportBoard(),
            current: eng.current.type,
            hold: eng.hold,
            holdUsed: eng.holdUsed,
            queue: eng.peekQueue(3),
          },
          eng.genome,
        );
        if (!move) {
          eng.alive = false;
          continue;
        }
        if (move.usedHold) eng.tryHold();
        eng.applyAIMove(move.rot, move.x);
      }
      if (allDone) finishEvolutionGeneration();
    }
  }

  function finishEvolutionGeneration() {
    const evo = state.evolution;
    const results = evo.engines.map((eng, i) => ({
      genome: evo.genomes[i],
      lines: eng.lines - eng.generationLinesStart,
      fitness: (eng.lines - eng.generationLinesStart) * 1000 + eng.score,
      score: eng.score,
    }));
    const avgLines = results.reduce((s, r) => s + r.lines, 0) / results.length;
    const bestLines = Math.max(...results.map((r) => r.lines));
    const avgGenes = {
      height: results.reduce((s, r) => s + r.genome.height, 0) / results.length,
      lines: results.reduce((s, r) => s + r.genome.lines, 0) / results.length,
      holes: results.reduce((s, r) => s + r.genome.holes, 0) / results.length,
      bumpiness: results.reduce((s, r) => s + r.genome.bumpiness, 0) / results.length,
    };
    evo.history.push({ avgLines, bestLines, ...avgGenes });
    const next = createNextGeneration(results, { rng: createRng(100 + evo.generation) });
    evo.genomes = next.genomes;
    evo.generation++;
    if (dom.evoGen) dom.evoGen.textContent = String(evo.generation);
    spawnEvolutionGeneration();
  }

  function setMode(mode) {
    state.mode = mode;
    dom.tabs?.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    dom.panels?.forEach((p) => {
      p.classList.toggle("hidden", p.dataset.panel !== mode);
    });
    if (mode === "master" && !state.master) resetMaster();
    if (mode === "versus" && !state.vs) resetVs();
    if (mode === "evolution" && !state.evolution) initEvolution();
  }

  function bindWeights() {
    const keys = ["height", "lines", "holes", "bumpiness"];
    keys.forEach((k) => {
      const el = dom.weightSliders?.[k];
      if (!el) return;
      el.addEventListener("input", () => {
        state.weights[k] = Number(el.value);
        if (dom.weightLabels?.[k]) dom.weightLabels[k].textContent = Number(el.value).toFixed(2);
        if (state.master?.current) {
          state.topGhosts = rankPlacements(
            state.master.exportBoard(),
            state.master.current.type,
            state.weights,
            3,
          );
        }
      });
    });
    dom.resetWeights?.addEventListener("click", () => {
      applyWeightsToSliders(AI.DEFAULT_WEIGHTS);
    });
    dom.randomWeights?.addEventListener("click", () => {
      applyWeightsToSliders(randomWeights(Math.random));
    });
  }

  function applyWeightsToSliders(w) {
    state.weights = cloneWeights(w);
    const keys = ["height", "lines", "holes", "bumpiness"];
    keys.forEach((k) => {
      if (dom.weightSliders?.[k]) {
        dom.weightSliders[k].value = w[k];
        if (dom.weightLabels?.[k]) dom.weightLabels[k].textContent = w[k].toFixed(2);
      }
    });
  }

  function renderMaster() {
    const eng = state.master;
    if (!eng) return;
    const cell = 24;
    const ctx = dom.masterCanvas.getContext("2d");
    const ghosts = state.topGhosts.map((g) => ({
      type: g.type,
      rot: g.rot,
      x: g.x,
      y: g.y,
      score: g.score,
    }));
    drawBoardState(ctx, eng.board, cell, {
      current: eng.current,
      ghost: eng.getGhost(),
      ghosts,
      flashRows: eng.lineFlash,
    });
    if (eng.lineFlash.length) {
      setTimeout(() => {
        eng.lineFlash = [];
      }, 220);
    }
    drawPreviewPiece(dom.holdCanvas.getContext("2d"), eng.hold, dom.holdCanvas.width, dom.holdCanvas.height);
    const q = eng.peekQueue(3);
    q.forEach((t, i) => {
      const c = dom.nextCanvases[i];
      if (c) drawPreviewPiece(c.getContext("2d"), t, c.width, c.height);
    });
    if (state.lastInsight) {
      drawFeatureBars(
        dom.featureCanvas.getContext("2d"),
        dom.featureCanvas.width,
        dom.featureCanvas.height,
        state.lastInsight.features,
        state.weights,
      );
    }
    updateHud(eng);
  }

  function renderVs() {
    if (!state.vs) return;
    const cell = 18;
    ["human", "ai"].forEach((side) => {
      const eng = state.vs[side];
      const canvas = side === "human" ? dom.humanCanvas : dom.aiCanvas;
      const ctx = canvas.getContext("2d");
      drawBoardState(ctx, eng.board, cell, {
        current: eng.current,
        ghost: eng.getGhost(),
        flashRows: eng.lineFlash,
      });
      updateHud(eng, side);
    });
  }

  function renderEvolution() {
    const evo = state.evolution;
    if (!evo) return;
    evo.engines.forEach((eng, i) => {
      const canvas = dom.evoBoards[i];
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      drawBoardState(ctx, eng.board, 8, { current: eng.current, mini: true });
      const meta = dom.evoMetas[i];
      if (meta) {
        meta.querySelector("[data-score]").textContent = eng.score;
        meta.querySelector("[data-lines]").textContent = eng.lines - eng.generationLinesStart;
        meta.querySelector("[data-alive]").textContent = eng.alive ? "存活" : "终局";
      }
      const bar = dom.evoBars[i];
      if (bar) drawGeneBarcode(bar.getContext("2d"), bar.width, bar.height, eng.genome);
    });
    drawEvolutionChart(
      dom.evoChart.getContext("2d"),
      dom.evoChart.width,
      dom.evoChart.height,
      evo.history,
    );
    if (evo.selected != null && dom.evoDetail) {
      const g = evo.genomes[evo.selected];
      dom.evoDetail.textContent = `[wH ${g.height.toFixed(3)}] [wL ${g.lines.toFixed(3)}] [holes ${g.holes.toFixed(3)}] [bump ${g.bumpiness.toFixed(3)}]`;
    }
  }

  function frame(ts) {
    const dt = ts - state.lastFrame;
    state.lastFrame = ts;
    state.acc += dt;

    const stepMs = 280 / state.speed;
    if (state.mode === "master" && state.master) {
      while (state.acc >= stepMs) {
        state.acc -= stepMs;
        if (state.master.alive) masterStep(state.master);
        else resetMaster();
      }
      renderMaster();
    } else if (state.mode === "evolution" && state.evolution) {
      const steps = state.evolution.turbo ? 18 : 2;
      evolutionStepAll(steps);
      renderEvolution();
    } else if (state.mode === "versus" && state.vs) {
      while (state.acc >= stepMs) {
        state.acc -= stepMs;
        if (state.vs.ai.alive) aiStepVs();
      }
      renderVs();
    }

    requestAnimationFrame(frame);
  }

  function handleHumanKey(e) {
    if (state.mode !== "versus" || !state.vs?.humanActive) return;
    const h = state.vs.human;
    if (!h.alive) return;
    if (e.code === "ArrowLeft") h.move(-1);
    else if (e.code === "ArrowRight") h.move(1);
    else if (e.code === "ArrowDown") h.softDrop();
    else if (e.code === "Space") {
      e.preventDefault();
      h.hardDrop();
    } else if (e.code === "ArrowUp" || e.code === "KeyX") h.rotate(1);
    else if (e.code === "KeyZ") h.rotate(-1);
    else if (e.code === "KeyC") h.tryHold();
    renderVs();
  }

  dom.tabs?.forEach((btn) => btn.addEventListener("click", () => setMode(btn.dataset.mode)));
  dom.speedSelect?.addEventListener("change", () => {
    state.speed = Number(dom.speedSelect.value);
  });
  dom.evoTurbo?.addEventListener("change", (e) => {
    if (state.evolution) state.evolution.turbo = e.target.checked;
  });
  dom.loadGenomeToMaster?.addEventListener("click", () => {
    const evo = state.evolution;
    if (evo?.selected == null) return;
    applyWeightsToSliders(evo.genomes[evo.selected]);
    setMode("master");
    resetMaster();
  });
  dom.evoBoardWraps?.forEach((wrap, i) => {
    wrap.addEventListener("click", () => {
      if (!state.evolution) return;
      state.evolution.selected = i;
      renderEvolution();
    });
  });

  bindWeights();
  applyWeightsToSliders(state.weights);
  setMode("master");
  resetMaster();
  window.addEventListener("keydown", handleHumanKey);
  requestAnimationFrame(frame);

  return { state, setMode, resetMaster, resetVs };
}