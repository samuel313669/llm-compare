(function (root) {
  'use strict';

  const NS = root.FlappyNeuroLab || (root.FlappyNeuroLab = {});

  const FIXED_DT_MS = 1000 / 60;
  const MAX_FRAME_DELTA_MS = 80;
  const DEFAULT_POPULATION = 100;

  class SoundSynth {
    constructor() {
      this.enabled = false;
      this.ctx = null;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.enabled) {
        this._ensureCtx();
      }
      return this.enabled;
    }

    _ensureCtx() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    }

    _tone(freqStart, freqEnd, duration, volume, type) {
      if (!this.enabled) return;
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    playFlap() {
      this._tone(320, 520, 0.065, 0.045, 'triangle');
    }

    playScore() {
      this._tone(660, 880, 0.09, 0.045, 'sine');
    }

    playRecord() {
      this._tone(523.25, 1046.5, 0.16, 0.055, 'triangle');
    }

    playEvolve() {
      this._tone(392, 587.33, 0.12, 0.04, 'sine');
    }

    playCrash() {
      this._tone(210, 72, 0.16, 0.06, 'sawtooth');
    }
  }

  function resizeCanvasHiDPI(canvas) {
    if (!canvas) return { width: 0, height: 0, dpr: 1 };
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return { width: cssW, height: cssH, dpr: dpr };
  }

  function setText(el, text) {
    if (el && el.textContent !== text) {
      el.textContent = text;
    }
  }

  function formatFloat(val, digits) {
    if (!Number.isFinite(val)) return '0.00';
    return val.toFixed(digits !== undefined ? digits : 2);
  }

  function createApp() {
    const el = {
      gameCanvas: document.getElementById('gameCanvas'),
      networkCanvas: document.getElementById('networkCanvas'),
      chartCanvas: document.getElementById('chartCanvas'),
      chartTooltip: document.getElementById('chartTooltip'),
      modeBadge: document.getElementById('modeBadge'),
      soundToggle: document.getElementById('soundToggle'),
      kpiGen: document.getElementById('kpiGen'),
      kpiAlive: document.getElementById('kpiAlive'),
      kpiScore: document.getElementById('kpiScore'),
      kpiBest: document.getElementById('kpiBest'),
      kpiAvgLife: document.getElementById('kpiAvgLife'),
      kpiElite: document.getElementById('kpiElite'),
      brainSourceTag: document.getElementById('brainSourceTag'),
      flapStateBadge: document.getElementById('flapStateBadge'),
      outputProbText: document.getElementById('outputProbText'),
      chartGenCount: document.getElementById('chartGenCount'),
      speedSlider: document.getElementById('speedSlider'),
      speedValue: document.getElementById('speedValue'),
      speedButtons: Array.prototype.slice.call(document.querySelectorAll('.speed-btn')),
      skipGenBtn: document.getElementById('skipGenBtn'),
      mutationSlider: document.getElementById('mutationSlider'),
      mutationValue: document.getElementById('mutationValue'),
      soloBestBtn: document.getElementById('soloBestBtn'),
      challengeBtn: document.getElementById('challengeBtn'),
      resetBtn: document.getElementById('resetBtn'),
      sightlineToggle: document.getElementById('sightlineToggle'),
      gameOverlay: document.getElementById('gameOverlay'),
      overlayTitle: document.getElementById('overlayTitle'),
      overlayBody: document.getElementById('overlayBody'),
      overlayRestartBtn: document.getElementById('overlayRestartBtn'),
      overlayExitBtn: document.getElementById('overlayExitBtn'),
      toast: document.getElementById('toast'),
    };

    const gameCtx = el.gameCanvas.getContext('2d');
    const netCtx = el.networkCanvas.getContext('2d');
    const chartCtx = el.chartCanvas.getContext('2d');

    const sim = new NS.FlappySimulation({
      populationSize: DEFAULT_POPULATION,
      elitismRate: 0.08,
      mutationRate: 0.12,
    });
    const sound = new SoundSynth();

    let speed = 1;
    let lastTime = performance.now();
    let accumulator = 0;
    let rafId = 0;
    let hoverIndex = -1;
    let lastHoverX = 0;
    let toastTimer = null;
    let lastRenderedToastText = '';
    let lastOverlaySig = '';

    let gameMetrics = { width: 520, height: 640, dpr: 1 };
    let netMetrics = { width: 520, height: 240, dpr: 1 };
    let chartMetrics = { width: 520, height: 180, dpr: 1 };

    function measureAll() {
      gameMetrics = resizeCanvasHiDPI(el.gameCanvas);
      netMetrics = resizeCanvasHiDPI(el.networkCanvas);
      chartMetrics = resizeCanvasHiDPI(el.chartCanvas);
    }

    function showToast(text, kind) {
      if (!el.toast || !text) return;
      el.toast.textContent = text;
      el.toast.classList.remove('hidden', 'success', 'warning', 'error');
      if (kind && kind !== 'info') {
        el.toast.classList.add(kind);
      }
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        el.toast.classList.add('hidden');
      }, 2800);
    }

    function syncSpeedUI() {
      setText(el.speedValue, speed + 'x');
      if (el.speedSlider && String(el.speedSlider.value) !== String(speed)) {
        el.speedSlider.value = String(speed);
      }
      el.speedButtons.forEach(function (btn) {
        const s = Number(btn.getAttribute('data-speed'));
        const active = s === speed;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function setSpeed(nextSpeed) {
      const val = Math.max(1, Math.min(20, Math.round(Number(nextSpeed) || 1)));
      speed = val;
      syncSpeedUI();
      return speed;
    }

    function syncMutationUI(rate) {
      const pct = Math.round(rate * 100);
      setText(el.mutationValue, pct + '%');
      if (el.mutationSlider && String(el.mutationSlider.value) !== String(pct)) {
        el.mutationSlider.value = String(pct);
      }
    }

    function syncModeButtons(mode) {
      if (el.soloBestBtn) {
        const isSolo = mode === 'solo';
        el.soloBestBtn.classList.toggle('active', isSolo);
        el.soloBestBtn.setAttribute('aria-pressed', isSolo ? 'true' : 'false');
        setText(el.soloBestBtn, isSolo ? '返回百鸟训练' : '只看冠军鸟');
      }
      if (el.challengeBtn) {
        const isChal = mode === 'challenge';
        el.challengeBtn.classList.toggle('active', isChal);
        el.challengeBtn.setAttribute('aria-pressed', isChal ? 'true' : 'false');
        setText(el.challengeBtn, isChal ? '退出挑战' : '亲自上手挑战 AI');
      }
      if (el.modeBadge) {
        el.modeBadge.setAttribute('data-mode', mode);
        el.modeBadge.classList.toggle('mode-solo', mode === 'solo');
        el.modeBadge.classList.toggle('mode-challenge', mode === 'challenge');
        if (mode === 'solo') setText(el.modeBadge, '冠军独飞演示');
        else if (mode === 'challenge') setText(el.modeBadge, '玩家挑战 AI');
        else setText(el.modeBadge, '训练中 · 百鸟齐飞');
      }
    }

    function setToggleLabel(btn, labelText) {
      if (!btn) return;
      for (let i = btn.childNodes.length - 1; i >= 0; i--) {
        const node = btn.childNodes[i];
        if (node.nodeType === 3) {
          node.nodeValue = labelText;
          return;
        }
      }
      btn.appendChild(document.createTextNode(labelText));
    }

    function syncSightlineUI() {
      if (!el.sightlineToggle) return;
      if (el.sightlineToggle.type === 'checkbox') {
        el.sightlineToggle.checked = sim.showSightlines;
      } else {
        el.sightlineToggle.classList.toggle('active', sim.showSightlines);
        el.sightlineToggle.setAttribute('aria-pressed', sim.showSightlines ? 'true' : 'false');
      }
    }

    function syncOverlay(state) {
      if (!el.gameOverlay) return;
      let visible = false;
      let title = '';
      let body = '';
      let showRestart = false;
      let restartText = '再战一局';
      let exitText = '返回训练';

      if (state.mode === 'challenge' && state.challengeState === 'ready') {
        visible = true;
        title = '亲自上手挑战 AI';
        body = '按空格键 / ↑ / W 或点击画面拍打翅膀，与金色 AI 冠军同屏竞速！';
        showRestart = false;
        exitText = '返回训练';
      } else if (state.mode === 'challenge' && state.challengeState === 'ended' && state.challengeResult) {
        visible = true;
        const r = state.challengeResult;
        if (r.winner === 'player') {
          title = '你击败了 AI 冠军!';
        } else if (r.winner === 'ai') {
          title = 'AI 冠军暂时领先';
        } else {
          title = '势均力敌，平局!';
        }
        const rivalText = r.rivalAlive ? r.rivalScore + ' 分（仍存活）' : r.rivalScore + ' 分';
        body = '你的得分: ' + r.playerScore + ' 分  |  AI 冠军: ' + rivalText;
        showRestart = true;
        restartText = '再战一局';
        exitText = '返回训练';
      }

      const sig = visible + '|' + title + '|' + body + '|' + showRestart;
      if (sig === lastOverlaySig) return;
      lastOverlaySig = sig;

      el.gameOverlay.classList.toggle('hidden', !visible);
      el.gameOverlay.classList.toggle('overlay-ready', visible && state.mode === 'challenge' && state.challengeState === 'ready');
      if (visible) {
        setText(el.overlayTitle, title);
        setText(el.overlayBody, body);
        if (el.overlayRestartBtn) {
          el.overlayRestartBtn.classList.toggle('hidden', !showRestart);
          setText(el.overlayRestartBtn, restartText);
        }
        if (el.overlayExitBtn) {
          setText(el.overlayExitBtn, exitText);
        }
      }
    }

    function updateTooltip(state) {
      if (!el.chartTooltip) return;
      if (hoverIndex < 0 || !state.history || hoverIndex >= state.history.length) {
        el.chartTooltip.classList.add('hidden');
        return;
      }
      const entry = state.history[hoverIndex];
      const lines =
        '第 ' + entry.generation + ' 代' +
        ' · 最高 ' + entry.maxScore + ' 分' +
        ' · 均分 ' + formatFloat(entry.avgScore, 1) +
        ' · 平均存活 ' + Math.round(entry.avgFrames) + ' 帧';
      setText(el.chartTooltip, lines);
      el.chartTooltip.classList.remove('hidden');

      const tooltipW = el.chartTooltip.offsetWidth || 210;
      const left = Math.max(46, Math.min(chartMetrics.width - tooltipW - 52, lastHoverX - tooltipW * 0.5));
      el.chartTooltip.style.left = Math.round(left) + 'px';
      el.chartTooltip.style.top = '30px';
    }

    function processSoundEvents() {
      const evs = sim.consumeEvents();
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.type === 'flap') sound.playFlap();
        else if (ev.type === 'score') sound.playScore();
        else if (ev.type === 'record') sound.playRecord();
        else if (ev.type === 'evolve') sound.playEvolve();
        else if (ev.type === 'crash') sound.playCrash();
      }
    }

    function updateTelemetry(state) {
      setText(el.kpiGen, String(state.generation));
      if (state.mode === 'training') {
        setText(el.kpiAlive, state.aliveCount + '/' + state.populationSize);
      } else if (state.mode === 'solo') {
        setText(el.kpiAlive, state.aliveCount + '/1');
      } else {
        const pAlive = state.playerBird && state.playerBird.alive ? '存活' : '已坠';
        setText(el.kpiAlive, pAlive);
      }
      setText(el.kpiScore, String(state.currentScore));
      setText(el.kpiBest, String(state.bestEverScore));
      setText(el.kpiAvgLife, String(state.avgFramesCurrent));
      setText(el.kpiElite, String(state.eliteCount));

      if (state.mode === 'solo') {
        const bestG = sim.population.bestEver ? '冠军 G' + sim.population.bestEver.generation : '领头鸟';
        setText(el.brainSourceTag, bestG);
      } else if (state.mode === 'challenge') {
        const rivalG = sim.population.bestEver ? '对手 G' + sim.population.bestEver.generation : 'AI 对手';
        setText(el.brainSourceTag, rivalG);
      } else {
        setText(el.brainSourceTag, '领头鸟');
      }

      if (state.topology) {
        const prob = state.topology.output;
        setText(el.outputProbText, formatFloat(prob, 2));
        if (el.flapStateBadge) {
          el.flapStateBadge.classList.toggle('flapping', state.topology.flap);
          setText(el.flapStateBadge, state.topology.flap ? '拍翼' : '滑翔');
        }
      }

      const histLen = state.history ? state.history.length : 0;
      setText(el.chartGenCount, histLen + ' 代');

      syncModeButtons(state.mode);
      syncOverlay(state);

      if (state.lastToast && state.lastToast.text !== lastRenderedToastText) {
        lastRenderedToastText = state.lastToast.text;
        showToast(state.lastToast.text, state.lastToast.kind);
      }
    }

    function renderAll() {
      const state = sim.getRenderState();

      // Render left arena
      gameCtx.save();
      gameCtx.setTransform(gameMetrics.dpr, 0, 0, gameMetrics.dpr, 0, 0);
      gameCtx.clearRect(0, 0, gameMetrics.width, gameMetrics.height);
      if (NS.renderGame) {
        NS.renderGame(gameCtx, gameMetrics.width, gameMetrics.height, state);
      }
      gameCtx.restore();

      // Render neural topology
      netCtx.save();
      netCtx.setTransform(netMetrics.dpr, 0, 0, netMetrics.dpr, 0, 0);
      netCtx.clearRect(0, 0, netMetrics.width, netMetrics.height);
      if (NS.renderNetwork) {
        NS.renderNetwork(netCtx, netMetrics.width, netMetrics.height, state);
      }
      netCtx.restore();

      // Render evolution chart
      chartCtx.save();
      chartCtx.setTransform(chartMetrics.dpr, 0, 0, chartMetrics.dpr, 0, 0);
      chartCtx.clearRect(0, 0, chartMetrics.width, chartMetrics.height);
      if (NS.renderChart) {
        NS.renderChart(chartCtx, chartMetrics.width, chartMetrics.height, state, hoverIndex);
      }
      chartCtx.restore();

      updateTelemetry(state);
      if (hoverIndex >= state.history.length) {
        hoverIndex = -1;
      }
      updateTooltip(state);
    }

    function frame(now) {
      const rawDelta = Math.max(0, Math.min(MAX_FRAME_DELTA_MS, now - lastTime));
      lastTime = now;
      accumulator += rawDelta;

      const ticksPerFrame = sim.mode === 'training' ? speed : 1;
      let stepsRun = 0;
      const maxStepsThisRaf = Math.max(20, ticksPerFrame * 2);

      while (accumulator >= FIXED_DT_MS && stepsRun < maxStepsThisRaf) {
        accumulator -= FIXED_DT_MS;
        for (let s = 0; s < ticksPerFrame; s++) {
          sim.step();
          stepsRun += 1;
          // If training evolved mid-burst, avoid running extra leftover ticks in the new generation beyond frame budget
          if (sim.mode !== 'training') break;
        }
      }
      if (stepsRun >= maxStepsThisRaf) {
        accumulator = 0;
      }

      processSoundEvents();
      renderAll();
      rafId = requestAnimationFrame(frame);
    }

    // Event bindings
    el.speedButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setSpeed(btn.getAttribute('data-speed'));
      });
    });

    if (el.speedSlider) {
      el.speedSlider.addEventListener('input', function () {
        setSpeed(el.speedSlider.value);
      });
    }

    if (el.skipGenBtn) {
      el.skipGenBtn.addEventListener('click', function () {
        if (sim.mode !== 'training') {
          sim.enterTrainingMode();
        }
        const res = sim.skipGeneration();
        if (res && res.stats) {
          lastRenderedToastText = sim.lastToast ? sim.lastToast.text : '';
          if (sim.lastToast) showToast(sim.lastToast.text, sim.lastToast.kind);
        }
        renderAll();
      });
    }

    if (el.mutationSlider) {
      el.mutationSlider.addEventListener('input', function () {
        const rate = Number(el.mutationSlider.value) / 100;
        const applied = sim.setMutationRate(rate);
        syncMutationUI(applied);
      });
    }

    if (el.soloBestBtn) {
      el.soloBestBtn.addEventListener('click', function () {
        sim.enterSoloBestMode();
        accumulator = 0;
        renderAll();
      });
    }

    if (el.challengeBtn) {
      el.challengeBtn.addEventListener('click', function () {
        sim.enterChallengeMode();
        accumulator = 0;
        renderAll();
      });
    }

    if (el.resetBtn) {
      el.resetBtn.addEventListener('click', function () {
        hoverIndex = -1;
        sim.reset();
        accumulator = 0;
        syncMutationUI(sim.mutationRate);
        lastRenderedToastText = '';
        if (sim.lastToast) {
          lastRenderedToastText = sim.lastToast.text;
          showToast(sim.lastToast.text, sim.lastToast.kind);
        }
        renderAll();
      });
    }

    if (el.sightlineToggle) {
      el.sightlineToggle.addEventListener('click', function () {
        const next = el.sightlineToggle.type === 'checkbox'
          ? el.sightlineToggle.checked
          : !sim.showSightlines;
        sim.setShowSightlines(next);
        syncSightlineUI();
        renderAll();
      });
    }

    if (el.soundToggle) {
      el.soundToggle.addEventListener('click', function () {
        const next = sound.setEnabled(!sound.enabled);
        el.soundToggle.classList.toggle('active', next);
        el.soundToggle.setAttribute('aria-pressed', next ? 'true' : 'false');
        setToggleLabel(el.soundToggle, next ? ' 音效: 开' : ' 音效: 关');
      });
    }

    if (el.overlayRestartBtn) {
      el.overlayRestartBtn.addEventListener('click', function () {
        if (sim.mode === 'challenge') {
          sim.restartChallenge();
          renderAll();
        }
      });
    }

    if (el.overlayExitBtn) {
      el.overlayExitBtn.addEventListener('click', function () {
        sim.enterTrainingMode();
        accumulator = 0;
        renderAll();
      });
    }

    // Human Challenge controls: Pointer / Touch / Keyboard
    function triggerChallengeAction(e) {
      if (sim.mode !== 'challenge') return;
      if (sim.challengeState === 'ended') return;
      if (e && e.target && e.target.closest('button')) return;
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      sim.playerFlap();
    }

    if (el.gameCanvas) {
      el.gameCanvas.addEventListener('pointerdown', triggerChallengeAction);
    }
    if (el.gameOverlay) {
      el.gameOverlay.addEventListener('pointerdown', triggerChallengeAction);
    }

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (sim.mode === 'challenge') {
          e.preventDefault();
          if (sim.challengeState === 'ended' && e.code === 'Space') {
            sim.restartChallenge();
          } else {
            sim.playerFlap();
          }
          renderAll();
        }
      }
    });

    // Evolution chart hover tooltip
    if (el.chartCanvas) {
      el.chartCanvas.addEventListener('pointermove', function (e) {
        if (!NS.hitTestChart) return;
        const rect = el.chartCanvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const hit = NS.hitTestChart(px, py, chartMetrics.width, chartMetrics.height, sim.population.history);
        hoverIndex = hit ? hit.index : -1;
        lastHoverX = hit ? hit.x : px;
        updateTooltip(sim.getRenderState());
      });
      el.chartCanvas.addEventListener('pointerleave', function () {
        hoverIndex = -1;
        if (el.chartTooltip) el.chartTooltip.classList.add('hidden');
      });
    }

    // Resize handling
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(function () {
        measureAll();
        renderAll();
      });
      [el.gameCanvas, el.networkCanvas, el.chartCanvas].forEach(function (c) {
        if (c && c.parentElement) ro.observe(c.parentElement);
      });
    }
    window.addEventListener('resize', function () {
      measureAll();
      renderAll();
    });

    // Initialize
    measureAll();
    syncSpeedUI();
    syncMutationUI(sim.mutationRate);
    syncSightlineUI();
    syncModeButtons(sim.mode);
    renderAll();

    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);

    const api = {
      sim: sim,
      getSpeed: function () { return speed; },
      setSpeed: setSpeed,
      renderNow: renderAll,
      measureAll: measureAll,
      getHoverIndex: function () { return hoverIndex; },
      stop: function () { cancelAnimationFrame(rafId); },
    };
    root.__FLAPPY_LAB_APP__ = api;
    return api;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createApp);
  } else {
    createApp();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
