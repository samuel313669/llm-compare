/**
 * Main application controller for the standalone Fourier Epicycles studio.
 * Phase 3: freehand closed-curve drawing (mouse & touch), equidistant resampling
 * + complex DFT pipeline, preset switching, pause/replay/speed, Follow Tip zoom
 * camera tracking, guide/epicycle toggles, and keyboard shortcuts.
 */
(function (root) {
  'use strict';

  const TWO_PI = Math.PI * 2;
  const TARGET_RADIUS = 180;
  const DEFAULT_SAMPLES = 200;
  const BASE_ANGULAR_SPEED = TWO_PI / 11; // ~11 seconds per full cycle at 1.0x
  const MAX_HARMONICS_CAP = 100;
  const MAX_DT = 0.05; // clamp tab-background jumps
  const MIN_STROKE_POINTS = 5;
  const MIN_STROKE_LENGTH = 40;
  const MIN_STROKE_EXTENT = 16;
  const FOLLOW_ZOOM_MIN = 1.4;
  const FOLLOW_ZOOM_MAX = 8.0;
  const FOLLOW_ZOOM_DEFAULT = 2.8;

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    presetBar: document.getElementById('preset-bar'),
    statShape: document.getElementById('stat-shape'),
    statHarmonics: document.getElementById('stat-harmonics'),
    statEnergy: document.getElementById('stat-energy'),
    statPhase: document.getElementById('stat-phase'),
    followBadge: document.getElementById('follow-badge'),
    followBadgeText: document.getElementById('follow-badge-text'),
    toast: document.getElementById('toast'),
    drawHint: document.getElementById('draw-hint'),
    btnPlay: document.getElementById('btn-play'),
    iconPlay: document.getElementById('icon-play'),
    labelPlay: document.getElementById('label-play'),
    btnReset: document.getElementById('btn-reset'),
    sliderHarmonics: document.getElementById('slider-harmonics'),
    valHarmonics: document.getElementById('val-harmonics'),
    sliderSpeed: document.getElementById('slider-speed'),
    valSpeed: document.getElementById('val-speed'),
    btnFollow: document.getElementById('btn-follow'),
    btnGuide: document.getElementById('btn-guide'),
    btnCircles: document.getElementById('btn-circles'),
    harmonicTickButtons: Array.from(document.querySelectorAll('.tick-btn[data-harmonics]')),
    speedTickButtons: Array.from(document.querySelectorAll('.speed-tick-btn[data-speed]'))
  };

  const state = {
    viewport: { width: 1280, height: 720, dpr: 1, centerYOffset: -18 },
    camera: { x: 0, y: 0, zoom: 1 },
    fitZoom: 1,
    activePresetId: 'heart',
    shapeLabel: '爱心',
    isCustom: false,
    curve: null,
    maxHarmonics: MAX_HARMONICS_CAP,
    harmonicsCount: 48,
    energyRatio: 0,
    t: 0,
    elapsed: 0,
    speed: 1.0,
    isPaused: false,
    trail: [],
    trailLoopComplete: false,
    chain: [],
    tip: { x: 0, y: 0 },
    options: {
      showGuide: true,
      showCircles: true,
      showVectors: true,
      followTip: false
    },
    followZoomFactor: FOLLOW_ZOOM_DEFAULT,
    draftStroke: null,
    activePointerId: null,
    hasDrawnOnce: false,
    toastTimer: 0,
    lastFrameTs: 0,
    rafId: 0
  };

  function showToast(message, durationMs = 2200) {
    if (!ui.toast) return;
    ui.toast.textContent = message;
    ui.toast.classList.add('is-visible');
    if (state.toastTimer) {
      window.clearTimeout(state.toastTimer);
    }
    state.toastTimer = window.setTimeout(() => {
      ui.toast.classList.remove('is-visible');
      state.toastTimer = 0;
    }, durationMs);
  }

  function updateRangeProgress(input) {
    if (!input) return;
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
  }

  function computeCenterYOffset(height) {
    return height < 620 ? -28 : -18;
  }

  function resizeCanvas() {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    state.viewport.width = width;
    state.viewport.height = height;
    state.viewport.dpr = dpr;
    state.viewport.centerYOffset = computeCenterYOffset(height);

    state.fitZoom = root.FourierRenderer.computeFitZoom(state.viewport, TARGET_RADIUS);
    if (!state.options.followTip) {
      state.camera.zoom = state.fitZoom;
      state.camera.x = 0;
      state.camera.y = 0;
    }
  }

  function updateCamera(dt) {
    const targetX = state.options.followTip ? state.tip.x : 0;
    const targetY = state.options.followTip ? state.tip.y : 0;
    const targetZoom = state.options.followTip
      ? state.fitZoom * state.followZoomFactor
      : state.fitZoom;

    const rate = state.options.followTip ? 7.5 : 6.0;
    const alpha = dt > 0 ? 1 - Math.exp(-rate * dt) : 1;

    state.camera.x += (targetX - state.camera.x) * alpha;
    state.camera.y += (targetY - state.camera.y) * alpha;
    state.camera.zoom += (targetZoom - state.camera.zoom) * alpha;

    // Snap cleanly when extremely close to avoid perpetual micro-drift.
    if (Math.abs(targetX - state.camera.x) < 0.02) state.camera.x = targetX;
    if (Math.abs(targetY - state.camera.y) < 0.02) state.camera.y = targetY;
    if (Math.abs(targetZoom - state.camera.zoom) < 0.0005) state.camera.zoom = targetZoom;
  }

  function rebuildTrailUpToCurrentT() {
    state.trail.length = 0;
    if (!state.curve) return;

    const { dc, harmonics } = state.curve;
    const count = state.harmonicsCount;
    const samples = Math.max(240, Math.min(640, 120 + count * 4));

    if (state.trailLoopComplete) {
      for (let i = 0; i <= samples; i++) {
        const theta = state.t + (i / samples) * TWO_PI;
        state.trail.push(root.FourierMath.evaluateTip(dc, harmonics, count, theta));
      }
      return;
    }

    const frac = Math.max(0, Math.min(1, state.t / TWO_PI));
    const steps = Math.max(1, Math.ceil(samples * frac));
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * state.t;
      state.trail.push(root.FourierMath.evaluateTip(dc, harmonics, count, theta));
    }
  }

  function appendSubsteppedTrail(prevT, nextT, wrapped) {
    if (!state.curve) return;
    const { dc, harmonics } = state.curve;
    const count = state.harmonicsCount;
    const delta = wrapped ? (TWO_PI - prevT) + nextT : nextT - prevT;
    if (delta <= 0) return;

    const maxStep = Math.max(0.008, 0.032 / (1 + count * 0.025));
    const substeps = Math.max(1, Math.min(64, Math.ceil(delta / maxStep)));

    if (wrapped) {
      state.trailLoopComplete = true;
    }

    for (let i = 1; i <= substeps; i++) {
      const theta = (prevT + (delta * i) / substeps) % TWO_PI;
      state.trail.push(root.FourierMath.evaluateTip(dc, harmonics, count, theta));
    }

    const maxPoints = Math.max(420, Math.ceil(TWO_PI / maxStep) + 16);
    if (state.trail.length > maxPoints) {
      state.trail.splice(0, state.trail.length - maxPoints);
    }
  }

  function evaluateCurrentState() {
    if (!state.curve) return;
    const ev = root.FourierMath.evaluateEpicycles(
      state.curve.dc,
      state.curve.harmonics,
      state.harmonicsCount,
      state.t,
      state.chain
    );
    state.tip.x = ev.x;
    state.tip.y = ev.y;
  }

  function updatePhaseReadout() {
    if (!ui.statPhase) return;
    const deg = Math.round((((state.t % TWO_PI) + TWO_PI) % TWO_PI) * (180 / Math.PI)) % 360;
    ui.statPhase.textContent = `${deg}°`;
  }

  function updatePlayButtonUI() {
    if (!ui.btnPlay || !ui.iconPlay || !ui.labelPlay) return;
    ui.btnPlay.setAttribute('aria-pressed', state.isPaused ? 'true' : 'false');
    ui.btnPlay.classList.toggle('is-active', state.isPaused);
    if (state.isPaused) {
      ui.labelPlay.textContent = '继续';
      ui.iconPlay.innerHTML = '<polygon points="6,4 20,12 6,20"></polygon>';
    } else {
      ui.labelPlay.textContent = '暂停';
      ui.iconPlay.innerHTML =
        '<rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect>';
    }
  }

  function updateFollowUI() {
    if (ui.btnFollow) {
      ui.btnFollow.classList.toggle('is-active', state.options.followTip);
      ui.btnFollow.setAttribute('aria-pressed', state.options.followTip ? 'true' : 'false');
    }
    if (ui.followBadge) {
      ui.followBadge.classList.toggle('is-visible', state.options.followTip);
      ui.followBadge.setAttribute('aria-hidden', state.options.followTip ? 'false' : 'true');
    }
    if (ui.followBadgeText) {
      ui.followBadgeText.textContent = `追踪视角 · ${state.followZoomFactor.toFixed(1)}×`;
    }
  }

  function updateToggleButtonsUI() {
    if (ui.btnGuide) {
      ui.btnGuide.classList.toggle('is-active', state.options.showGuide);
      ui.btnGuide.setAttribute('aria-pressed', state.options.showGuide ? 'true' : 'false');
    }
    if (ui.btnCircles) {
      const on = state.options.showCircles || state.options.showVectors;
      ui.btnCircles.classList.toggle('is-active', on);
      ui.btnCircles.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function formatEnergyPercent(ratio) {
    if (!Number.isFinite(ratio)) return '0.0%';
    const pct = Math.max(0, Math.min(100, ratio * 100));
    if (pct >= 99.999) return '100%';
    if (pct >= 99) return `${pct.toFixed(2)}%`;
    return `${pct.toFixed(1)}%`;
  }

  function updateHUD() {
    if (ui.statShape) ui.statShape.textContent = state.shapeLabel;
    if (ui.statHarmonics) {
      ui.statHarmonics.textContent = `${state.harmonicsCount} / ${state.maxHarmonics}`;
    }
    if (ui.valHarmonics) ui.valHarmonics.textContent = String(state.harmonicsCount);
    if (ui.statEnergy) {
      ui.statEnergy.textContent = formatEnergyPercent(state.energyRatio);
    }
    updatePhaseReadout();

    if (ui.sliderHarmonics) {
      ui.sliderHarmonics.max = String(state.maxHarmonics);
      ui.sliderHarmonics.value = String(state.harmonicsCount);
      updateRangeProgress(ui.sliderHarmonics);
    }
    ui.harmonicTickButtons.forEach((btn) => {
      const val = Number(btn.dataset.harmonics);
      btn.classList.toggle('is-active', val === state.harmonicsCount);
    });

    if (ui.sliderSpeed) {
      ui.sliderSpeed.value = String(state.speed);
      updateRangeProgress(ui.sliderSpeed);
    }
    if (ui.valSpeed) {
      ui.valSpeed.textContent = `${state.speed.toFixed(2)}×`;
    }
    ui.speedTickButtons.forEach((btn) => {
      const val = Number(btn.dataset.speed);
      btn.classList.toggle('is-active', Math.abs(val - state.speed) < 0.01);
    });

    updatePlayButtonUI();
    updateFollowUI();
    updateToggleButtonsUI();
  }

  function renderPresetBar() {
    if (!ui.presetBar || !root.FourierPresets) return;
    ui.presetBar.innerHTML = '';
    root.FourierPresets.list.forEach((meta) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.presetId = meta.id;
      btn.textContent = meta.label;
      btn.title = `${meta.subtitle} — ${meta.description}`;
      btn.classList.toggle('is-active', !state.isCustom && state.activePresetId === meta.id);
      ui.presetBar.appendChild(btn);
    });
  }

  function setHarmonicsCount(nextCount) {
    if (!state.curve) return;
    const clamped = Math.max(1, Math.min(state.maxHarmonics, Math.round(nextCount)));
    state.harmonicsCount = clamped;
    state.energyRatio = root.FourierMath.computeCumulativeEnergy(state.curve.harmonics, clamped);
    evaluateCurrentState();
    rebuildTrailUpToCurrentT();
    updateHUD();
  }

  function setPaused(paused) {
    state.isPaused = Boolean(paused);
    updatePlayButtonUI();
  }

  function setSpeed(nextSpeed) {
    const clamped = Math.max(0.25, Math.min(4.0, Number(nextSpeed) || 1.0));
    state.speed = clamped;
    updateHUD();
  }

  function setFollowTip(enabled, immediate = false) {
    state.options.followTip = Boolean(enabled);
    updateFollowUI();
    if (immediate) {
      updateCamera(0);
    }
  }

  function setFollowZoom(factor) {
    state.followZoomFactor = Math.max(FOLLOW_ZOOM_MIN, Math.min(FOLLOW_ZOOM_MAX, factor));
    updateFollowUI();
  }

  function resetTrace() {
    state.t = 0;
    state.trail.length = 0;
    state.trailLoopComplete = false;
    evaluateCurrentState();
    state.trail.push({ x: state.tip.x, y: state.tip.y });
    updatePhaseReadout();
    renderFrame();
  }

  function loadCurve(rawPoints, meta) {
    const prepared = root.FourierMath.prepareFourierCurve(rawPoints, {
      sampleCount: DEFAULT_SAMPLES,
      targetRadius: TARGET_RADIUS
    });
    if (!prepared) return false;

    state.curve = prepared;
    state.maxHarmonics = Math.max(1, Math.min(MAX_HARMONICS_CAP, prepared.harmonics.length));
    state.activePresetId = meta.id || null;
    state.shapeLabel = meta.label || '手绘曲线';
    state.isCustom = Boolean(meta.isCustom);

    const desiredH = meta.defaultHarmonics != null ? meta.defaultHarmonics : state.harmonicsCount;
    state.harmonicsCount = Math.max(1, Math.min(state.maxHarmonics, Math.round(desiredH)));
    state.energyRatio = root.FourierMath.computeCumulativeEnergy(
      prepared.harmonics,
      state.harmonicsCount
    );

    state.t = 0;
    state.trail.length = 0;
    state.trailLoopComplete = false;
    evaluateCurrentState();
    state.trail.push({ x: state.tip.x, y: state.tip.y });

    renderPresetBar();
    updateHUD();
    return true;
  }

  function loadPreset(id) {
    const preset = root.FourierPresets.get(id);
    if (!preset) return false;
    const ok = loadCurve(preset.points, {
      id: preset.id,
      label: preset.label,
      defaultHarmonics: preset.defaultHarmonics,
      isCustom: false
    });
    if (ok) {
      state.isPaused = false;
      updatePlayButtonUI();
      renderFrame();
    }
    return ok;
  }

  function getCanvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top
    };
  }

  function isStrokeValid(pts) {
    if (!Array.isArray(pts) || pts.length < MIN_STROKE_POINTS) return false;
    const length = root.FourierMath.computePathLength(pts, true);
    if (length < MIN_STROKE_LENGTH) return false;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return Math.hypot(maxX - minX, maxY - minY) >= MIN_STROKE_EXTENT;
  }

  function cancelDraftStroke() {
    state.draftStroke = null;
    state.activePointerId = null;
    canvas.classList.remove('canvas-drawing');
    if (!state.hasDrawnOnce && ui.drawHint) {
      ui.drawHint.classList.remove('is-hidden');
    }
  }

  function finishDraftStroke() {
    const stroke = state.draftStroke;
    state.draftStroke = null;
    state.activePointerId = null;
    canvas.classList.remove('canvas-drawing');

    if (!stroke || !isStrokeValid(stroke)) {
      if (!state.hasDrawnOnce && ui.drawHint) {
        ui.drawHint.classList.remove('is-hidden');
      }
      showToast('笔迹过短，请画出更大的闭合曲线', 1900);
      renderFrame();
      return;
    }

    const worldPoints = stroke.map((pt) =>
      root.FourierRenderer.screenToWorld(pt.x, pt.y, state.camera, state.viewport)
    );
    const ok = loadCurve(worldPoints, {
      id: null,
      label: '手绘曲线',
      defaultHarmonics: state.harmonicsCount,
      isCustom: true
    });

    if (!ok) {
      showToast('曲线无法解析，请重新手绘', 1900);
      renderFrame();
      return;
    }

    state.hasDrawnOnce = true;
    if (ui.drawHint) {
      ui.drawHint.classList.add('is-hidden');
    }
    if (state.options.followTip) {
      setFollowTip(false, false);
    }
    state.isPaused = false;
    updatePlayButtonUI();
    showToast(`已完成 ${DEFAULT_SAMPLES} 点等距重采样与复数 DFT`, 2300);
    renderFrame();
  }

  function renderFrame() {
    if (!state.curve) return;
    root.FourierRenderer.render(ctx, state.viewport, {
      camera: state.camera,
      dc: state.curve.dc,
      chain: state.chain,
      tip: state.tip,
      trail: state.trail,
      trailLoopComplete: state.trailLoopComplete,
      guidePoints: state.curve.normalization.points,
      draftStroke: state.draftStroke,
      options: state.options,
      time: state.elapsed,
      progress: state.t / TWO_PI
    });
  }

  function tick(ts) {
    if (state.lastFrameTs === 0) {
      state.lastFrameTs = ts;
    }
    const rawDt = (ts - state.lastFrameTs) / 1000;
    state.lastFrameTs = ts;
    const dt = Math.max(0, Math.min(MAX_DT, rawDt));
    state.elapsed += dt;

    if (!state.isPaused && state.curve && !state.draftStroke) {
      const prevT = state.t;
      const step = BASE_ANGULAR_SPEED * state.speed * dt;
      let nextT = prevT + step;
      let wrapped = false;
      if (nextT >= TWO_PI) {
        nextT %= TWO_PI;
        wrapped = true;
      }
      state.t = nextT;
      appendSubsteppedTrail(prevT, nextT, wrapped);
      evaluateCurrentState();
      updatePhaseReadout();
    }

    updateCamera(dt);
    renderFrame();
    state.rafId = window.requestAnimationFrame(tick);
  }

  function bindEvents() {
    window.addEventListener('resize', () => {
      resizeCanvas();
      renderFrame();
    });

    // Preset switching via delegation
    if (ui.presetBar) {
      ui.presetBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.preset-btn');
        if (!btn || !btn.dataset.presetId) return;
        loadPreset(btn.dataset.presetId);
      });
    }

    // Play / Pause
    if (ui.btnPlay) {
      ui.btnPlay.addEventListener('click', () => {
        setPaused(!state.isPaused);
      });
    }

    // Reset trace
    if (ui.btnReset) {
      ui.btnReset.addEventListener('click', () => {
        resetTrace();
      });
    }

    // Harmonics slider & quick ticks
    if (ui.sliderHarmonics) {
      ui.sliderHarmonics.addEventListener('input', (e) => {
        setHarmonicsCount(Number(e.target.value));
        renderFrame();
      });
    }
    ui.harmonicTickButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.harmonics);
        if (Number.isFinite(target)) {
          setHarmonicsCount(target);
          renderFrame();
        }
      });
    });

    // Speed slider & quick ticks
    if (ui.sliderSpeed) {
      ui.sliderSpeed.addEventListener('input', (e) => {
        setSpeed(Number(e.target.value));
      });
    }
    ui.speedTickButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.speed);
        if (Number.isFinite(target)) {
          setSpeed(target);
        }
      });
    });

    // Follow Tip toggle
    if (ui.btnFollow) {
      ui.btnFollow.addEventListener('click', () => {
        setFollowTip(!state.options.followTip, false);
        showToast(
          state.options.followTip ? '追踪视角已开启（滚轮可缩放）' : '已返回全局视角',
          1700
        );
      });
    }

    // Guide outline toggle
    if (ui.btnGuide) {
      ui.btnGuide.addEventListener('click', () => {
        state.options.showGuide = !state.options.showGuide;
        updateToggleButtonsUI();
        renderFrame();
      });
    }

    // Epicycles visibility toggle
    if (ui.btnCircles) {
      ui.btnCircles.addEventListener('click', () => {
        const next = !(state.options.showCircles || state.options.showVectors);
        state.options.showCircles = next;
        state.options.showVectors = next;
        updateToggleButtonsUI();
        renderFrame();
      });
    }

    // Freehand drawing via Pointer Events (works uniformly for mouse, touch, pen)
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (state.activePointerId !== null) return;
      e.preventDefault();

      state.activePointerId = e.pointerId;
      const pt = getCanvasPoint(e);
      state.draftStroke = [pt];
      canvas.classList.add('canvas-drawing');
      if (ui.drawHint) {
        ui.drawHint.classList.add('is-hidden');
      }
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {
        // Synthetic pointer events in automated environments may skip capture.
      }
      renderFrame();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (state.activePointerId !== e.pointerId || !state.draftStroke) return;
      e.preventDefault();
      const pt = getCanvasPoint(e);
      const last = state.draftStroke[state.draftStroke.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.5) {
        state.draftStroke.push(pt);
        renderFrame();
      }
    });

    const handlePointerEnd = (e) => {
      if (state.activePointerId !== e.pointerId) return;
      const pt = getCanvasPoint(e);
      if (state.draftStroke) {
        const last = state.draftStroke[state.draftStroke.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1) {
          state.draftStroke.push(pt);
        }
      }
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if not captured.
      }
      finishDraftStroke();
    };

    canvas.addEventListener('pointerup', handlePointerEnd);
    canvas.addEventListener('pointercancel', (e) => {
      if (state.activePointerId !== e.pointerId) return;
      cancelDraftStroke();
      renderFrame();
    });

    // Mouse wheel zoom when Follow Tip is active
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!state.options.followTip) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
        setFollowZoom(state.followZoomFactor * factor);
      },
      { passive: false }
    );

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const isRange = tag === 'input' && e.target.type === 'range';
      if (tag === 'textarea' || (tag === 'input' && !isRange) || tag === 'select') return;

      if (e.code === 'Space') {
        if (tag === 'button') return;
        e.preventDefault();
        setPaused(!state.isPaused);
      } else if (e.key === 'r' || e.key === 'R') {
        resetTrace();
      } else if (e.key === 'f' || e.key === 'F') {
        setFollowTip(!state.options.followTip, false);
      } else if (e.key === 'g' || e.key === 'G') {
        state.options.showGuide = !state.options.showGuide;
        updateToggleButtonsUI();
        renderFrame();
      } else if (e.key === 'c' || e.key === 'C') {
        const next = !(state.options.showCircles || state.options.showVectors);
        state.options.showCircles = next;
        state.options.showVectors = next;
        updateToggleButtonsUI();
        renderFrame();
      } else if (e.key === 'Escape') {
        if (state.draftStroke) {
          cancelDraftStroke();
          renderFrame();
        } else if (state.options.followTip) {
          setFollowTip(false, false);
        }
      } else if (e.key === '[' || e.key === '-') {
        setHarmonicsCount(state.harmonicsCount - (e.shiftKey ? 10 : 1));
        renderFrame();
      } else if (e.key === ']' || e.key === '=' || e.key === '+') {
        setHarmonicsCount(state.harmonicsCount + (e.shiftKey ? 10 : 1));
        renderFrame();
      } else if (/^[1-9]$/.test(e.key) && root.FourierPresets) {
        const idx = Number(e.key) - 1;
        if (root.FourierPresets.list[idx]) {
          loadPreset(root.FourierPresets.list[idx].id);
        }
      }
    });
  }

  function getSnapshot() {
    return {
      activePresetId: state.activePresetId,
      shapeLabel: state.shapeLabel,
      isCustom: state.isCustom,
      harmonicsCount: state.harmonicsCount,
      maxHarmonics: state.maxHarmonics,
      energyRatio: state.energyRatio,
      t: state.t,
      speed: state.speed,
      isPaused: state.isPaused,
      chainLength: state.chain.length,
      trailLength: state.trail.length,
      trailLoopComplete: state.trailLoopComplete,
      tip: { x: state.tip.x, y: state.tip.y },
      camera: { x: state.camera.x, y: state.camera.y, zoom: state.camera.zoom },
      fitZoom: state.fitZoom,
      followZoomFactor: state.followZoomFactor,
      viewport: {
        width: state.viewport.width,
        height: state.viewport.height,
        dpr: state.viewport.dpr
      },
      options: { ...state.options }
    };
  }

  root.__fourierApp = Object.freeze({
    getSnapshot,
    setHarmonicsCount,
    loadPreset,
    setPaused,
    setSpeed,
    setFollowTip,
    setFollowZoom,
    resetTrace
  });

  resizeCanvas();
  bindEvents();
  const initial = root.FourierPresets.getDefault();
  loadPreset(initial.id);
  state.t = 0.01;
  renderFrame();
  state.rafId = window.requestAnimationFrame(tick);
})(typeof globalThis !== 'undefined' ? globalThis : window);
