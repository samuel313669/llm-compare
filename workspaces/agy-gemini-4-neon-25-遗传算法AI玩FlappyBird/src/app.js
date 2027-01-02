(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module && module.exports && typeof require === 'function';
  const nnMod = isNode ? require('./nn.js') : (root.NeuroFlappy || {});
  const gameMod = isNode ? require('./game.js') : (root.NeuroFlappy || {});
  const gaMod = isNode ? require('./ga.js') : (root.NeuroFlappy || {});
  const gameRendMod = isNode ? require('./gameRenderer.js') : (root.NeuroFlappy || {});
  const labRendMod = isNode ? require('./labRenderer.js') : (root.NeuroFlappy || {});

  const { NeuralNetwork, INPUT_FEATURE_LABELS } = nnMod;
  const { Bird, GameWorld, GAME_CONFIG, extractInputs } = gameMod;
  const { GeneticEvolution } = gaMod;
  const { GameRenderer } = gameRendMod;
  const { BrainRenderer, ChartRenderer } = labRendMod;

  const LOGICAL_WIDTH = (GAME_CONFIG && GAME_CONFIG.width) || 540;
  const LOGICAL_HEIGHT = (GAME_CONFIG && GAME_CONFIG.height) || 620;
  const GAME_ASPECT = LOGICAL_WIDTH / LOGICAL_HEIGHT;

  function clampInt(val, min, max, fallback) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return n < min ? min : (n > max ? max : n);
  }

  function getInnerSize(el) {
    if (!el) return { w: 0, h: 0 };
    let w = el.clientWidth || 0;
    let h = el.clientHeight || 0;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style) {
        const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
        w = Math.max(0, w - padX);
        h = Math.max(0, h - padY);
      }
    }
    return { w, h };
  }

  /**
   * Main browser application controller for the Neuroevolution Flappy Bird Lab.
   * Coordinates simulation worlds, GA lifecycle, high-DPI canvases, real-time X-ray
   * panels, interactive controls, and Human-vs-AI Challenge Mode.
   */
  class NeuroFlappyLab {
    /**
     * @param {Object} [options={}]
     */
    constructor(options = {}) {
      const opts = options && typeof options === 'object' ? options : {};

      // Core neuroevolution & simulation engines
      this.ga = new GeneticEvolution({
        populationSize: opts.populationSize || 90,
        eliteRatio: opts.eliteRatio ?? 0.08,
        mutationRate: opts.mutationRate ?? 0.14,
      });

      this.world = new GameWorld();
      this.world.resetRound(this.ga.createInitialPopulation());

      // Dedicated Challenge Mode world so human play never disrupts flock training
      this.challengeWorld = new GameWorld();

      // Canvas renderers
      this.gameRenderer = new GameRenderer();
      this.brainRenderer = new BrainRenderer({ featureLabels: INPUT_FEATURE_LABELS });
      this.chartRenderer = new ChartRenderer();

      // Application state machine
      this.mode = 'flock'; // 'flock' | 'solo' | 'challenge'
      this.speedMultiplier = 1;
      this.paused = false;

      this.toast = {
        text: '',
        framesLeft: 0,
        maxFrames: 150,
      };

      this.challenge = {
        active: false,
        waitingStart: true,
        humanBird: null,
        aiBird: null,
        finished: false,
        postHumanFrames: 0,
        winner: null,
      };

      // Internal loop & render caches
      this.running = false;
      this.rafId = null;
      this._renderFrame = 0;
      this._inputBuf = new Float64Array(5);
      this._mutationPercent = Math.round(this.ga.mutationRate * 100);

      this._canvasMetrics = {
        game: { w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT, dpr: 1 },
        brain: { w: 440, h: 250, dpr: 1 },
        chart: { w: 440, h: 200, dpr: 1 },
      };

      this._uiCache = {
        gen: '',
        alive: '',
        best: '',
        avg: '',
        hint: '',
      };

      // Reusable render payload containers to keep RAF loop allocation-light
      this._gameStatePayload = {
        mode: 'flock',
        generation: 1,
        totalPopulation: this.ga.populationSize,
        allTimeBestScore: 0,
        speedMultiplier: 1,
        paused: false,
        showSensors: true,
        challengeResult: null,
        toastText: '',
        toastAlpha: 0,
      };
      this._challengeResultPayload = {
        finished: false,
        winner: null,
        humanScore: 0,
        aiScore: 0,
        waitingStart: true,
      };
      this._brainMetaPayload = {
        birdLabel: '',
        score: 0,
        frame: 0,
      };
      this._liveChartPayload = {
        generation: 1,
        bestScore: 0,
        avgSurvivalFrames: 0,
        avgSurvivalSec: 0,
      };

      this._dom = {};
      this._ctx = { game: null, brain: null, chart: null };
      this._resizeObserver = null;
      this._resizeRafId = null;
      this._listeners = [];

      this._boundLoop = this._loop.bind(this);
      this._boundOnResize = this._scheduleResizeSync.bind(this);
      this._boundOnKeyDown = this._onKeyDown.bind(this);
      this._boundOnCanvasPointer = this._onCanvasPointer.bind(this);

      // Prime initial Gen 1 leader brain so frame 0 shows live sensor & activation values
      this._primeWorldLeaderBrain(this.world);

      if (typeof document !== 'undefined') {
        this._bindDOM();
        this._bindEvents();
        this.syncAllCanvases();
        this._updateControlsUI();
        this._updateTelemetryUI(0);
      }
    }

    /**
     * Queries and caches all required DOM elements and 2D contexts.
     */
    _bindDOM() {
      const byId = (id) => document.getElementById(id);
      const gameCanvas = byId('game-canvas');
      const brainCanvas = byId('brain-canvas');
      const chartCanvas = byId('chart-canvas');

      this._dom = {
        gameStage: byId('game-stage') || (gameCanvas ? gameCanvas.parentElement : null) || document.querySelector('.canvas-stage'),
        gameCanvas,
        brainCanvas,
        chartCanvas,
        statGen: byId('stat-gen'),
        statAlive: byId('stat-alive'),
        statBest: byId('stat-best'),
        statAvg: byId('stat-avg'),
        viewportHint: byId('viewport-hint'),
        speedSlider: byId('speed-slider'),
        speedValue: byId('speed-value'),
        presetBtns: Array.from(document.querySelectorAll('.preset-btn[data-speed]')),
        btnSkipGen: byId('btn-skip-gen'),
        mutationSlider: byId('mutation-slider'),
        mutationValue: byId('mutation-value'),
        btnSolo: byId('btn-solo'),
        btnChallenge: byId('btn-challenge'),
        btnPause: byId('btn-pause'),
        btnReset: byId('btn-reset'),
      };

      this._ctx.game = gameCanvas ? gameCanvas.getContext('2d') : null;
      this._ctx.brain = brainCanvas ? brainCanvas.getContext('2d') : null;
      this._ctx.chart = chartCanvas ? chartCanvas.getContext('2d') : null;
    }

    _addListener(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, handler, options);
      this._listeners.push({ target, type, handler, options });
    }

    /**
     * Attaches UI control, keyboard, pointer, and responsive resize listeners.
     */
    _bindEvents() {
      const dom = this._dom;

      // Speed slider & preset buttons
      if (dom.speedSlider) {
        const onSpeedChange = () => this.setSpeed(dom.speedSlider.value);
        this._addListener(dom.speedSlider, 'input', onSpeedChange);
        this._addListener(dom.speedSlider, 'change', onSpeedChange);
      }

      for (let i = 0; i < dom.presetBtns.length; i++) {
        const btn = dom.presetBtns[i];
        this._addListener(btn, 'click', () => {
          this.setSpeed(btn.dataset.speed);
          if (typeof btn.blur === 'function') btn.blur();
        });
      }

      // Skip current generation button
      if (dom.btnSkipGen) {
        this._addListener(dom.btnSkipGen, 'click', () => {
          this.skipCurrentGeneration();
          if (typeof dom.btnSkipGen.blur === 'function') dom.btnSkipGen.blur();
        });
      }

      // Mutation slider
      if (dom.mutationSlider) {
        const onMutationChange = () => this.setMutationPercent(dom.mutationSlider.value);
        this._addListener(dom.mutationSlider, 'input', onMutationChange);
        this._addListener(dom.mutationSlider, 'change', onMutationChange);
      }

      // Mode & lifecycle buttons
      if (dom.btnSolo) {
        this._addListener(dom.btnSolo, 'click', () => {
          this.toggleSoloMode();
          if (typeof dom.btnSolo.blur === 'function') dom.btnSolo.blur();
        });
      }

      if (dom.btnChallenge) {
        this._addListener(dom.btnChallenge, 'click', () => {
          this.toggleChallengeMode();
          if (typeof dom.btnChallenge.blur === 'function') dom.btnChallenge.blur();
        });
      }

      if (dom.btnPause) {
        this._addListener(dom.btnPause, 'click', () => {
          this.togglePause();
          if (typeof dom.btnPause.blur === 'function') dom.btnPause.blur();
        });
      }

      if (dom.btnReset) {
        this._addListener(dom.btnReset, 'click', () => {
          this.resetEvolution();
          if (typeof dom.btnReset.blur === 'function') dom.btnReset.blur();
        });
      }

      // Game canvas pointer/mouse input for Challenge Mode
      if (dom.gameCanvas) {
        const pointerEvent = (typeof window !== 'undefined' && 'PointerEvent' in window)
          ? 'pointerdown'
          : 'mousedown';
        this._addListener(dom.gameCanvas, pointerEvent, this._boundOnCanvasPointer);
      }

      // Global keyboard shortcuts & window resize
      if (typeof window !== 'undefined') {
        this._addListener(window, 'keydown', this._boundOnKeyDown);
        this._addListener(window, 'resize', this._boundOnResize);
      }

      // Responsive ResizeObserver for container layout changes
      if (typeof ResizeObserver === 'function') {
        this._resizeObserver = new ResizeObserver(this._boundOnResize);
        const observed = new Set();
        const targets = [
          dom.gameStage,
          dom.brainCanvas ? dom.brainCanvas.parentElement : null,
          dom.chartCanvas ? dom.chartCanvas.parentElement : null,
        ];
        for (let i = 0; i < targets.length; i++) {
          const el = targets[i];
          if (el && !observed.has(el)) {
            observed.add(el);
            this._resizeObserver.observe(el);
          }
        }
      }
    }

    _scheduleResizeSync() {
      if (typeof requestAnimationFrame !== 'function') {
        this.syncAllCanvases();
        this.render();
        return;
      }
      if (this._resizeRafId !== null) return;
      this._resizeRafId = requestAnimationFrame(() => {
        this._resizeRafId = null;
        this.syncAllCanvases();
        if (this.paused || !this.running) {
          this.render();
        }
      });
    }

    /**
     * Synchronizes a canvas's CSS box and high-DPI backing store cleanly.
     * - Game canvas fits inside `.canvas-stage` preserving exact 540 / 620 aspect ratio.
     * - Lab canvases match their card container's exact CSS dimensions * DPR.
     * @param {HTMLCanvasElement|null} canvas
     * @param {boolean} [isGameCanvas=false]
     * @returns {{ w: number, h: number, dpr: number }}
     */
    syncCanvasSize(canvas, isGameCanvas = false) {
      const dpr = typeof window !== 'undefined'
        ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2)
        : 1;

      if (!canvas) {
        return isGameCanvas
          ? { w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT, dpr }
          : { w: 440, h: 220, dpr };
      }

      const container = isGameCanvas
        ? (this._dom.gameStage || canvas.parentElement)
        : canvas.parentElement;

      const inner = getInnerSize(container);
      let cssW;
      let cssH;

      if (isGameCanvas) {
        const availW = inner.w > 40 ? inner.w : (canvas.clientWidth || LOGICAL_WIDTH);
        const availH = inner.h > 40 ? inner.h : (canvas.clientHeight || LOGICAL_HEIGHT);

        cssW = availW;
        cssH = cssW / GAME_ASPECT;
        if (cssH > availH) {
          cssH = availH;
          cssW = cssH * GAME_ASPECT;
        }
        cssW = Math.max(180, Math.floor(cssW));
        cssH = Math.max(206, Math.floor(cssH));

        const styleW = `${cssW}px`;
        const styleH = `${cssH}px`;
        if (canvas.style.width !== styleW) canvas.style.width = styleW;
        if (canvas.style.height !== styleH) canvas.style.height = styleH;
      } else {
        const fallbackW = 440;
        const fallbackH = canvas === this._dom.brainCanvas ? 250 : 200;
        cssW = inner.w > 40 ? Math.floor(inner.w) : (canvas.clientWidth || fallbackW);
        cssH = inner.h > 40 ? Math.floor(inner.h) : (canvas.clientHeight || fallbackH);
        cssW = Math.max(160, cssW);
        cssH = Math.max(120, cssH);
      }

      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== pixelW) canvas.width = pixelW;
      if (canvas.height !== pixelH) canvas.height = pixelH;

      return { w: cssW, h: cssH, dpr };
    }

    /**
     * Re-syncs all three lab canvases to current container sizes and DPR.
     */
    syncAllCanvases() {
      this._canvasMetrics.game = this.syncCanvasSize(this._dom.gameCanvas, true);
      this._canvasMetrics.brain = this.syncCanvasSize(this._dom.brainCanvas, false);
      this._canvasMetrics.chart = this.syncCanvasSize(this._dom.chartCanvas, false);
    }

    /**
     * Populates a bird's neural network activation cache on frame 0 without triggering physics or flapping.
     * @param {GameWorld} world
     * @param {Bird|null} bird
     */
    _primeBirdBrain(world, bird) {
      if (!world || !bird || !bird.brain) return;
      const nextPipe = typeof world.getNextPipe === 'function'
        ? world.getNextPipe(bird.x)
        : (world.pipes && world.pipes[0]) || null;

      if (typeof extractInputs === 'function') {
        const targetBuf = bird.lastInputs && bird.lastInputs.length >= 5 ? bird.lastInputs : this._inputBuf;
        extractInputs(bird, nextPipe, world.config, targetBuf);
        const out = bird.brain.forward(targetBuf);
        bird.lastOutput = out;
      }
    }

    _primeWorldLeaderBrain(world) {
      if (!world) return;
      const leader = this._getDisplayLeader(world);
      this._primeBirdBrain(world, leader);
    }

    _getDisplayLeader(world) {
      if (!world) return null;
      if (world.leaderBird) return world.leaderBird;
      if (Array.isArray(world.birds) && world.birds.length > 0) {
        return world.birds[0];
      }
      return null;
    }

    /**
     * Displays a transient celebratory or status banner on the game viewport.
     * @param {string} text
     * @param {number} [durationFrames=150]
     */
    showToast(text, durationFrames = 150) {
      const msg = text ? String(text) : '';
      this.toast.text = msg;
      this.toast.maxFrames = Math.max(1, Math.round(durationFrames) || 150);
      this.toast.framesLeft = msg ? this.toast.maxFrames : 0;
    }

    _getToastAlpha() {
      if (!this.toast.text || this.toast.framesLeft <= 0) return 0;
      const elapsed = this.toast.maxFrames - this.toast.framesLeft;
      const fadeIn = Math.min(1, (elapsed + 1) / 10);
      const fadeOut = Math.min(1, this.toast.framesLeft / 28);
      return Math.min(fadeIn, fadeOut);
    }

    /**
     * Starts the requestAnimationFrame simulation & rendering loop.
     */
    start() {
      if (this.running) return;
      this.running = true;
      this.syncAllCanvases();
      this.render();
      if (typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(this._boundLoop);
      }
    }

    /**
     * Stops the animation loop cleanly.
     */
    stop() {
      this.running = false;
      if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    /**
     * Releases all DOM listeners, observers, and timers.
     */
    destroy() {
      this.stop();
      if (this._resizeRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._resizeRafId);
        this._resizeRafId = null;
      }
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
      for (let i = 0; i < this._listeners.length; i++) {
        const { target, type, handler, options } = this._listeners[i];
        target.removeEventListener(type, handler, options);
      }
      this._listeners.length = 0;
    }

    /**
     * Main RAF tick: advances active world physics/evolution and draws all panels.
     */
    _loop() {
      if (!this.running) return;
      this.rafId = null;

      this.tick();
      this.render();

      if (this.running && typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(this._boundLoop);
      }
    }

    /**
     * Advances simulation state by one visual frame.
     */
    tick() {
      this._renderFrame += 1;

      if (this.toast.framesLeft > 0) {
        this.toast.framesLeft -= 1;
        if (this.toast.framesLeft <= 0) {
          this.toast.text = '';
        }
      }

      if (this.mode === 'challenge') {
        this._tickChallenge();
      } else {
        this._tickFlock();
      }
    }

    _tickFlock() {
      if (this.paused) return;

      const substeps = this.speedMultiplier;
      for (let s = 0; s < substeps; s++) {
        const res = this.world.step();
        if (res.allDead) {
          this.handleGenerationEnd(false);
          break;
        }
      }
    }

    _tickChallenge() {
      if (this.paused || this.challenge.waitingStart || this.challenge.finished) {
        return;
      }

      this.challengeWorld.step({ preferAiLeader: true });

      const humanBird = this.challenge.humanBird;
      const aiBird = this.challenge.aiBird;
      const humanAlive = Boolean(humanBird && humanBird.alive);
      const aiAlive = Boolean(aiBird && aiBird.alive);

      if (!humanAlive) {
        this.challenge.postHumanFrames += 1;
        const humanScore = humanBird ? humanBird.pipesPassed : 0;
        const aiScore = aiBird ? aiBird.pipesPassed : 0;

        if (!aiAlive || aiScore > humanScore || this.challenge.postHumanFrames >= 120) {
          if (humanScore > aiScore) {
            this.challenge.winner = 'human';
          } else if (aiScore > humanScore) {
            this.challenge.winner = 'ai';
          } else {
            this.challenge.winner = 'tie';
          }
          this.challenge.finished = true;
        }
      }
    }

    /**
     * Handles end-of-generation evolution, world reset, and milestone notifications.
     * @param {boolean} [capped=false]
     * @returns {Object} Evolution result from GeneticEvolution.evolve
     */
    handleGenerationEnd(capped = false) {
      const prevRecord = this.ga.allTimeBestScore;
      const finishedGen = this.ga.generation;

      const evo = this.ga.evolve(this.world.birds, {
        config: this.world.config,
        capped: Boolean(capped),
      });

      this.world.resetRound(evo.population);
      this._primeWorldLeaderBrain(this.world);

      const genBest = evo.stats ? evo.stats.bestScore : 0;
      if (genBest > prevRecord && genBest > 0) {
        this.showToast(`🏆 刷新历史纪录！第 ${finishedGen} 代通过 ${genBest} 管 → 第 ${this.ga.generation} 代`, 165);
      } else if (finishedGen === 1) {
        this.showToast(`🧬 第 1 代进化完成 · 精英基因已注入第 2 代`, 135);
      }

      return evo;
    }

    /**
     * Renders the Game viewport, Champion Brain X-Ray, Evolution Chart, and header telemetry.
     */
    render() {
      // Compute live flock average survival frames once for both Chart and Telemetry
      const flockBirds = this.world.birds;
      const flockCount = flockBirds.length;
      let totalFlockFrames = 0;
      for (let i = 0; i < flockCount; i++) {
        totalFlockFrames += flockBirds[i].framesSurvived;
      }
      const currentAvgFrames = flockCount > 0 ? totalFlockFrames / flockCount : 0;

      const isChallenge = this.mode === 'challenge';
      const allTimeBest = Math.max(this.ga.allTimeBestScore, this.world.bestScoreThisRound);

      // 1. Render Main Game Viewport (#game-canvas)
      const gameCtx = this._ctx.game;
      if (gameCtx) {
        const gm = this._canvasMetrics.game;
        gameCtx.setTransform(gm.dpr, 0, 0, gm.dpr, 0, 0);

        const state = this._gameStatePayload;
        state.mode = this.mode;
        state.generation = this.ga.generation;
        state.allTimeBestScore = allTimeBest;
        state.paused = this.paused;
        state.showSensors = true;

        if (isChallenge) {
          const humanBird = this.challenge.humanBird;
          const aiBird = this.challenge.aiBird;
          const cr = this._challengeResultPayload;
          cr.finished = this.challenge.finished;
          cr.winner = this.challenge.winner;
          cr.humanScore = humanBird ? humanBird.pipesPassed : 0;
          cr.aiScore = aiBird ? aiBird.pipesPassed : 0;
          cr.waitingStart = this.challenge.waitingStart;

          state.totalPopulation = this.challengeWorld.birds.length;
          state.speedMultiplier = 1;
          state.challengeResult = cr;

          if (this.challenge.waitingStart && !this.challenge.finished) {
            state.toastText = '按 Space / 点击画布 起飞挑战 AI！';
            state.toastAlpha = 0.8 + 0.2 * Math.sin(this._renderFrame * 0.09);
          } else {
            state.toastText = this.toast.text;
            state.toastAlpha = this._getToastAlpha();
          }

          this.gameRenderer.render(gameCtx, gm.w, gm.h, this.challengeWorld, state);
        } else {
          state.totalPopulation = this.ga.populationSize;
          state.speedMultiplier = this.speedMultiplier;
          state.challengeResult = null;
          state.toastText = this.toast.text;
          state.toastAlpha = this._getToastAlpha();

          this.gameRenderer.render(gameCtx, gm.w, gm.h, this.world, state);
        }
      }

      // 2. Render Champion Brain Live Topology (#brain-canvas)
      const brainCtx = this._ctx.brain;
      if (brainCtx) {
        const bm = this._canvasMetrics.brain;
        brainCtx.setTransform(bm.dpr, 0, 0, bm.dpr, 0, 0);

        const meta = this._brainMetaPayload;
        meta.frame = this._renderFrame;

        let snapshot = null;
        if (isChallenge) {
          const aiBird = this.challenge.aiBird;
          if (aiBird && aiBird.brain) {
            if (this.challengeWorld.frameCount === 0) {
              this._primeBirdBrain(this.challengeWorld, aiBird);
            }
            snapshot = aiBird.brain.getSnapshot();
          }
          meta.birdLabel = 'AI 冠军对手';
          meta.score = aiBird ? aiBird.pipesPassed : 0;
        } else {
          const leader = this._getDisplayLeader(this.world);
          if (leader && leader.brain) {
            if (this.world.frameCount === 0) {
              this._primeBirdBrain(this.world, leader);
            }
            snapshot = leader.brain.getSnapshot();
          }
          if (leader) {
            const roleSuffix = leader.isHallOfFame
              ? ' · 卫冕冠军'
              : (leader.isElite ? ' · 精英' : '');
            meta.birdLabel = `领头鸟 #${leader.id}${roleSuffix}`;
            meta.score = leader.pipesPassed;
          } else {
            meta.birdLabel = '当前领头鸟';
            meta.score = 0;
          }
        }

        this.brainRenderer.render(brainCtx, bm.w, bm.h, snapshot, meta);
      }

      // 3. Render Evolution Curve Dual Line Chart (#chart-canvas)
      const chartCtx = this._ctx.chart;
      if (chartCtx) {
        const cm = this._canvasMetrics.chart;
        chartCtx.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);

        const live = this._liveChartPayload;
        live.generation = this.ga.generation;
        live.bestScore = this.world.bestScoreThisRound;
        live.avgSurvivalFrames = currentAvgFrames;
        live.avgSurvivalSec = currentAvgFrames / 60;

        this.chartRenderer.render(chartCtx, cm.w, cm.h, this.ga.history, live);
      }

      // 4. Sync header telemetry & footer hints (diff-checked)
      this._updateTelemetryUI(currentAvgFrames);
    }

    _setTextIfChanged(el, cacheKey, value) {
      if (!el || this._uiCache[cacheKey] === value) return;
      this._uiCache[cacheKey] = value;
      el.textContent = value;
    }

    _updateTelemetryUI(currentAvgFrames) {
      const dom = this._dom;
      if (!dom) return;

      const genText = `第 ${this.ga.generation} 代`;
      const aliveText = this.mode === 'challenge'
        ? `${this.challengeWorld.aliveCount} / ${this.challengeWorld.birds.length}`
        : `${this.world.aliveCount} / ${this.ga.populationSize}`;

      const bestPipes = Math.max(this.ga.allTimeBestScore, this.world.bestScoreThisRound);
      const bestText = `${bestPipes} 管`;

      let avgSec = (currentAvgFrames || 0) / 60;
      if (this.ga.history.length > 0) {
        const lastStats = this.ga.history[this.ga.history.length - 1];
        if (lastStats && Number.isFinite(lastStats.avgSurvivalSec)) {
          avgSec = lastStats.avgSurvivalSec;
        }
      }
      const avgText = `${avgSec.toFixed(1)}s`;

      let hintText;
      if (this.mode === 'challenge') {
        if (this.challenge.finished) {
          hintText = '🏁 本局人机对决结束 · 按 Space / 点击画布 再来一局，或点击按钮返回群鸟训练';
        } else if (this.challenge.waitingStart) {
          hintText = '⚔️ 人机挑战已就绪 · 按 Space / ↑ / 点击画布 起飞对抗当前 AI 冠军（训练进度已保留）';
        } else {
          hintText = '⚔️ 人机对决进行中 · 蓝色 YOU vs 金色 AI 冠军 · 实时右屏透视 AI 神经决策';
        }
      } else if (this.mode === 'solo') {
        hintText = '👑 Solo 冠军观摩中 · 仅显示当前 #1 领头冠军鸟与感知射线（后台仍完整进化群鸟）';
      } else {
        hintText = '百鸟齐飞训练中 · 金红光环为当前 #1 领头冠军 · 淘汰小鸟化作羽毛飘散';
      }

      this._setTextIfChanged(dom.statGen, 'gen', genText);
      this._setTextIfChanged(dom.statAlive, 'alive', aliveText);
      this._setTextIfChanged(dom.statBest, 'best', bestText);
      this._setTextIfChanged(dom.statAvg, 'avg', avgText);
      this._setTextIfChanged(dom.viewportHint, 'hint', hintText);
    }

    _updateControlsUI() {
      const dom = this._dom;
      if (!dom) return;

      // Speed slider, label, and preset buttons
      if (dom.speedSlider) {
        dom.speedSlider.value = String(this.speedMultiplier);
      }
      if (dom.speedValue) {
        dom.speedValue.textContent = `${this.speedMultiplier}x`;
      }
      if (Array.isArray(dom.presetBtns)) {
        for (let i = 0; i < dom.presetBtns.length; i++) {
          const btn = dom.presetBtns[i];
          const isMatch = Number(btn.dataset.speed) === this.speedMultiplier;
          btn.classList.toggle('is-active', isMatch);
          btn.setAttribute('aria-pressed', String(isMatch));
        }
      }

      // Mutation slider & label
      if (dom.mutationSlider) {
        dom.mutationSlider.value = String(this._mutationPercent);
      }
      if (dom.mutationValue) {
        dom.mutationValue.textContent = `${this._mutationPercent}%`;
      }

      // Solo button
      if (dom.btnSolo) {
        const isSolo = this.mode === 'solo';
        dom.btnSolo.classList.toggle('is-active', isSolo);
        dom.btnSolo.setAttribute('aria-pressed', String(isSolo));
        dom.btnSolo.textContent = isSolo
          ? '👑 退出 Solo (显示群鸟)'
          : '👑 只看冠军鸟 (Solo Best)';
      }

      // Challenge button
      if (dom.btnChallenge) {
        const isChallenge = this.mode === 'challenge';
        dom.btnChallenge.classList.toggle('is-active', isChallenge);
        dom.btnChallenge.setAttribute('aria-pressed', String(isChallenge));
        dom.btnChallenge.textContent = isChallenge
          ? '🏃 退出挑战 (返回进化)'
          : '⚔️ 亲自上手挑战 AI';
      }

      // Pause button
      if (dom.btnPause) {
        dom.btnPause.classList.toggle('is-active', this.paused);
        dom.btnPause.setAttribute('aria-pressed', String(this.paused));
        dom.btnPause.textContent = this.paused ? '▶ 继续' : '⏸ 暂停';
      }
    }

    // ==================== Control Handlers ====================

    /**
     * Sets simulation speed multiplier (clamped integer 1..20).
     * @param {number|string} val
     * @returns {number}
     */
    setSpeed(val) {
      this.speedMultiplier = clampInt(val, 1, 20, 1);
      this._updateControlsUI();
      if (this.paused || !this.running) {
        this.render();
      }
      return this.speedMultiplier;
    }

    /**
     * Headlessly fast-forwards the remainder of the current generation and evolves to the next.
     * @returns {{ steps: number, capped: boolean, evolutionResult: Object }}
     */
    skipCurrentGeneration() {
      if (this.mode === 'challenge') {
        this._exitChallengeMode(false);
      }

      const prevRecord = this.ga.allTimeBestScore;
      const skippedGen = this.ga.generation;

      const ff = this.ga.fastForwardGeneration(this.world);
      this._primeWorldLeaderBrain(this.world);

      const genBest = ff.evolutionResult && ff.evolutionResult.stats
        ? ff.evolutionResult.stats.bestScore
        : 0;

      if (ff.capped) {
        this.showToast(
          `🚀 已达大师级单代上限！第 ${skippedGen} 代最高通过 ${genBest} 管 → 进入第 ${this.ga.generation} 代`,
          175
        );
      } else if (genBest > prevRecord && genBest > 0) {
        this.showToast(
          `🏆 极速突破新纪录！第 ${skippedGen} 代通过 ${genBest} 管`,
          165
        );
      } else {
        this.showToast(
          `⚡ 极速跳过第 ${skippedGen} 代（最高 ${genBest} 管）`,
          135
        );
      }

      this._updateControlsUI();
      this.render();
      return ff;
    }

    /**
     * Sets genetic mutation probability from slider percentage (0..40 -> 0.00..0.40).
     * @param {number|string} pct
     * @returns {number}
     */
    setMutationPercent(pct) {
      const clamped = clampInt(pct, 0, 40, 14);
      this._mutationPercent = clamped;
      this.ga.setMutationRate(clamped / 100);
      this._updateControlsUI();
      return clamped;
    }

    /**
     * Toggles Solo Best view mode ('solo' <-> 'flock').
     * @returns {string} Active mode
     */
    toggleSoloMode() {
      if (this.mode === 'challenge') {
        this._exitChallengeMode(false);
      }

      if (this.mode === 'solo') {
        this.mode = 'flock';
        this.showToast('🐦 已切回百鸟齐飞群体视图', 110);
      } else {
        this.mode = 'solo';
        this.showToast('👑 只看冠军鸟 (Solo Best) 模式已开启', 125);
      }

      this._updateControlsUI();
      this.render();
      return this.mode;
    }

    _exitChallengeMode(showBanner = true) {
      this.mode = 'flock';
      this.challenge.active = false;
      this.challenge.waitingStart = true;
      this.challenge.finished = false;
      this.challenge.postHumanFrames = 0;
      this.challenge.winner = null;

      if (showBanner) {
        this.showToast('🐦 已退出挑战，恢复群鸟进化训练', 120);
      }
    }

    /**
     * Initializes or restarts a Human-vs-AI Challenge round in the isolated challengeWorld.
     * @param {boolean} [autoLaunch=false] When true, launches immediately with a human flap.
     */
    startChallengeRound(autoLaunch = false) {
      const championBrain = this.ga.getChampionBrain() || new NeuralNetwork(5, 6, 1);

      const aiBird = new Bird({
        id: 1,
        brain: championBrain,
        isHuman: false,
        isElite: true,
        isHallOfFame: true,
        hue: 42,
        color: '#fbbf24',
      });

      const humanBird = new Bird({
        id: 0,
        brain: null,
        isHuman: true,
        isElite: false,
        isHallOfFame: false,
        hue: 198,
        color: '#38bdf8',
      });

      this.challengeWorld.resetRound([aiBird, humanBird]);
      this.challengeWorld.leaderBird = aiBird;

      this.challenge.active = true;
      this.challenge.waitingStart = !autoLaunch;
      this.challenge.humanBird = humanBird;
      this.challenge.aiBird = aiBird;
      this.challenge.finished = false;
      this.challenge.postHumanFrames = 0;
      this.challenge.winner = null;

      this._primeBirdBrain(this.challengeWorld, aiBird);

      if (autoLaunch) {
        humanBird.flap(this.challengeWorld.config);
      }
    }

    /**
     * Enters or exits Human-vs-AI Challenge Mode without disturbing flock evolution state.
     * @returns {string} Active mode
     */
    toggleChallengeMode() {
      if (this.mode === 'challenge') {
        this._exitChallengeMode(true);
        this._updateControlsUI();
        this.render();
        return this.mode;
      }

      this.mode = 'challenge';
      this.paused = false;
      this.startChallengeRound(false);

      if (this._dom.gameCanvas && typeof this._dom.gameCanvas.focus === 'function') {
        try {
          this._dom.gameCanvas.focus({ preventScroll: true });
        } catch (_err) {
          // Ignore focus errors in non-interactive environments
        }
      }

      this.showToast('⚔️ 人机挑战开始！按 Space / ↑ / 点击画面起飞', 150);
      this._updateControlsUI();
      this.render();
      return this.mode;
    }

    /**
     * Handles human jump / start / instant-rematch input in Challenge Mode.
     * @returns {boolean} True if an action was executed
     */
    triggerHumanAction() {
      if (this.mode !== 'challenge') return false;

      if (this.paused) {
        this.paused = false;
        this._updateControlsUI();
      }

      if (this.challenge.finished) {
        this.startChallengeRound(true);
        this.showToast('⚔️ 新一局人机挑战开始！', 90);
        this.render();
        return true;
      }

      if (this.challenge.waitingStart) {
        this.challenge.waitingStart = false;
        this.showToast('', 0);
        if (this.challenge.humanBird) {
          this.challenge.humanBird.flap(this.challengeWorld.config);
        }
        return true;
      }

      if (this.challenge.humanBird && this.challenge.humanBird.alive) {
        return this.challenge.humanBird.flap(this.challengeWorld.config);
      }

      return false;
    }

    /**
     * Toggles simulation pause state.
     * @returns {boolean} Current paused state
     */
    togglePause() {
      this.paused = !this.paused;
      this.showToast(this.paused ? '⏸ 仿真已暂停' : '▶ 仿真已继续', 85);
      this._updateControlsUI();
      this.render();
      return this.paused;
    }

    /**
     * Resets evolution completely back to Generation 1 in flock mode.
     */
    resetEvolution() {
      this.mode = 'flock';
      this.paused = false;
      this.challenge.active = false;
      this.challenge.waitingStart = true;
      this.challenge.finished = false;
      this.challenge.postHumanFrames = 0;
      this.challenge.winner = null;

      this.world.resetRound(this.ga.createInitialPopulation());
      this._primeWorldLeaderBrain(this.world);

      this.showToast('🔄 已重置，从第 1 代重新开始进化', 145);
      this._updateControlsUI();
      this.render();
    }

    // ==================== Input Listeners ====================

    _onKeyDown(e) {
      if (!e) return;
      const code = e.code || '';
      const activeTag = (typeof document !== 'undefined' && document.activeElement && document.activeElement.tagName)
        ? document.activeElement.tagName.toUpperCase()
        : '';
      const isTextInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        if (this.mode === 'challenge') {
          e.preventDefault();
          if (!e.repeat) {
            this.triggerHumanAction();
          }
        }
        return;
      }

      if (code === 'KeyP' && !isTextInput) {
        e.preventDefault();
        if (!e.repeat) {
          this.togglePause();
        }
        return;
      }

      if (code === 'Escape' && this.mode === 'challenge') {
        e.preventDefault();
        this.toggleChallengeMode();
      }
    }

    _onCanvasPointer(e) {
      if (!e || this.mode !== 'challenge') return;
      if (typeof e.button === 'number' && e.button !== 0) return;
      e.preventDefault();
      this.triggerHumanAction();
    }
  }

  const exportsObj = { NeuroFlappyLab };

  if (isNode) {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }

  // Auto-initialize in browser environments
  if (typeof document !== 'undefined') {
    const initLab = () => {
      if (root.__LAB__) return;
      const lab = new NeuroFlappyLab();
      root.__LAB__ = lab;
      lab.start();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initLab, { once: true });
    } else {
      initLab();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
