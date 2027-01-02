/**
 * Main Application Controller for Particle Life Simulator.
 * Connects ParticleSimulation, CanvasRenderer, ParticleLifePresets, and ColorMatrixEditor.
 */
(function (global) {
  'use strict';

  const { ParticleSimulation } = global.ParticleLifePhysics;
  const Presets = global.ParticleLifePresets;
  const { CanvasRenderer } = global.ParticleLifeRenderer;
  const { ColorMatrixEditor } = global.ParticleLifeMatrixUI;

  function byId(id) {
    return document.getElementById(id);
  }

  function updateRangeProgress(input) {
    if (!input) return;
    const min = parseFloat(input.min);
    const max = parseFloat(input.max);
    const val = parseFloat(input.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--range-progress', pct.toFixed(2) + '%');
  }

  function setSwitchState(btn, on) {
    if (!btn) return;
    const active = Boolean(on);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
    btn.classList.toggle('is-on', active);
  }

  function boot() {
    const canvas = byId('sim-canvas');
    const panel = byId('control-panel');
    const fpsEl = byId('fps-value');
    const frameMsEl = byId('frame-ms-value');
    const hudCountEl = byId('hud-particle-count');
    const presetGrid = byId('preset-grid');
    const activePresetHint = byId('active-preset-hint');
    const matrixHost = byId('matrix-host');

    const btnHudPause = byId('btn-hud-pause');
    const btnHudRandom = byId('btn-hud-random');
    const btnPanelExpand = byId('btn-panel-expand');
    const btnPanelCollapse = byId('btn-panel-collapse');
    const btnRespawn = byId('btn-respawn');
    const btnRespawnMain = byId('btn-respawn-main');
    const btnPause = byId('btn-pause');
    const btnRandomize = byId('btn-randomize');
    const btnMatSym = byId('btn-mat-sym');
    const btnMatInv = byId('btn-mat-inv');
    const btnMatClear = byId('btn-mat-clear');

    const sliderCount = byId('slider-count');
    const sliderFriction = byId('slider-friction');
    const sliderRadius = byId('slider-radius');
    const sliderTimeScale = byId('slider-timescale');
    const valCount = byId('val-count');
    const valFriction = byId('val-friction');
    const valRadius = byId('val-radius');
    const valTimeScale = byId('val-timescale');

    const toggleTrail = byId('toggle-trail');
    const toggleGlow = byId('toggle-glow');

    const boundaryButtons = Array.from(document.querySelectorAll('[data-boundary]'));
    const speciesButtons = Array.from(document.querySelectorAll('[data-species]'));

    const initialW = Math.max(320, window.innerWidth || 1280);
    const initialH = Math.max(240, window.innerHeight || 720);
    const defaultPreset = Presets.PRESETS[0];

    const state = {
      paused: false,
      panelCollapsed: initialW <= 720,
      activePresetId: defaultPreset.id,
      spawnPattern: defaultPreset.spawnPattern,
      trailEnabled: true,
      glowEnabled: true,
      randomCounter: 0,
      fps: 60,
      frameMs: 0,
    };

    const sim = new ParticleSimulation({
      width: initialW,
      height: initialH,
      speciesCount: 6,
      particleCount: 1400,
      rMax: defaultPreset.recommended.rMax,
      beta: defaultPreset.recommended.beta,
      friction: defaultPreset.recommended.friction,
      timeScale: defaultPreset.recommended.timeScale,
      forceStrength: defaultPreset.recommended.forceStrength,
      coreStrength: defaultPreset.recommended.coreStrength,
      boundaryMode: defaultPreset.recommended.boundaryMode,
      matrix: Presets.getMatrixForSpecies(defaultPreset, 6),
      autoInit: false,
    });
    sim.respawn(defaultPreset.spawnPattern);

    const renderer = new CanvasRenderer(canvas, {
      palette: Presets.SPECIES_PALETTE,
      trailEnabled: state.trailEnabled,
      glowEnabled: state.glowEnabled,
      trailFade: 0.22,
    });
    renderer.resize(initialW, initialH, window.devicePixelRatio || 1);

    const matrixEditor = new ColorMatrixEditor(matrixHost, {
      speciesCount: sim.speciesCount,
      palette: Presets.SPECIES_PALETTE,
      matrix: sim.matrix,
      onChange: function (row, col, value) {
        sim.setMatrixValue(row, col, value);
        if (state.activePresetId !== 'custom') {
          state.activePresetId = 'custom';
          syncPresetButtons();
        }
      },
    });

    // Build preset buttons dynamically from PresetRegistry
    const presetButtons = Presets.PRESETS.map(function (preset) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.presetId = preset.id;
      btn.title = preset.subtitle;

      const cn = document.createElement('span');
      cn.className = 'preset-cn';
      cn.textContent = preset.name;

      const en = document.createElement('span');
      en.className = 'preset-en';
      en.textContent = preset.en;

      btn.appendChild(cn);
      btn.appendChild(en);
      btn.addEventListener('click', function () {
        applyPreset(preset.id);
      });
      presetGrid.appendChild(btn);
      return btn;
    });

    function syncPresetButtons() {
      for (let i = 0; i < presetButtons.length; i++) {
        const btn = presetButtons[i];
        btn.classList.toggle('is-active', btn.dataset.presetId === state.activePresetId);
      }
      if (state.activePresetId === 'custom') {
        activePresetHint.textContent = 'Custom';
      } else {
        const p = Presets.getPresetById(state.activePresetId);
        activePresetHint.textContent = p ? p.en : '';
      }
    }

    function syncControlsFromSim() {
      sliderCount.value = String(sim.particleCount);
      valCount.textContent = String(sim.particleCount);
      hudCountEl.textContent = String(sim.particleCount);
      updateRangeProgress(sliderCount);

      sliderFriction.value = sim.friction.toFixed(2);
      valFriction.textContent = sim.friction.toFixed(2);
      updateRangeProgress(sliderFriction);

      sliderRadius.value = String(Math.round(sim.rMax));
      valRadius.textContent = Math.round(sim.rMax) + ' px';
      updateRangeProgress(sliderRadius);

      sliderTimeScale.value = sim.timeScale.toFixed(2);
      valTimeScale.textContent = sim.timeScale.toFixed(2) + '×';
      updateRangeProgress(sliderTimeScale);

      for (let i = 0; i < boundaryButtons.length; i++) {
        const btn = boundaryButtons[i];
        btn.classList.toggle('is-active', btn.dataset.boundary === sim.boundaryMode);
      }
      for (let i = 0; i < speciesButtons.length; i++) {
        const btn = speciesButtons[i];
        btn.classList.toggle('is-active', Number(btn.dataset.species) === sim.speciesCount);
      }
      setSwitchState(toggleTrail, state.trailEnabled);
      setSwitchState(toggleGlow, state.glowEnabled);
      syncPresetButtons();
    }

    function syncPauseUI() {
      const paused = state.paused;
      btnHudPause.textContent = paused ? '继续' : '暂停';
      btnHudPause.classList.toggle('is-paused', paused);
      btnPause.textContent = paused ? '继续模拟' : '暂停模拟';
      btnPause.classList.toggle('is-active', paused);
    }

    function setPanelCollapsed(collapsed) {
      state.panelCollapsed = Boolean(collapsed);
      panel.classList.toggle('is-collapsed', state.panelCollapsed);
      btnPanelExpand.hidden = !state.panelCollapsed;
      panel.setAttribute('aria-hidden', state.panelCollapsed ? 'true' : 'false');
    }

    function applyPreset(presetId) {
      const preset = Presets.getPresetById(presetId);
      if (!preset) return;
      state.activePresetId = preset.id;
      state.spawnPattern = preset.spawnPattern || 'uniform';

      const rec = preset.recommended;
      sim.setRadius(rec.rMax);
      sim.beta = rec.beta;
      sim.setFriction(rec.friction);
      sim.setTimeScale(rec.timeScale);
      sim.forceStrength = rec.forceStrength;
      sim.coreStrength = rec.coreStrength;
      // Preserve user boundary toggle only? Actually apply preset's recommended mode if user didn't lock it.
      sim.setBoundaryMode(rec.boundaryMode);

      const mat = Presets.getMatrixForSpecies(preset, sim.speciesCount);
      sim.setMatrix(mat);
      matrixEditor.setMatrix(mat);

      sim.respawn(state.spawnPattern);
      renderer.clear(true);
      syncControlsFromSim();
    }

    function randomizeRules(preferredStyle) {
      const styles = ['balanced', 'cyclic', 'balanced', 'symmetric'];
      const style = preferredStyle || styles[state.randomCounter % styles.length];
      state.randomCounter++;
      const mat = Presets.randomizeMatrix(sim.speciesCount, { style: style });
      state.activePresetId = 'custom';
      sim.setMatrix(mat);
      matrixEditor.setMatrix(mat);
      // Ensure healthy energetic baseline if user was stuck at extreme friction
      if (sim.friction > 0.30) {
        sim.setFriction(0.14);
      }
      syncControlsFromSim();
    }

    function respawnParticles() {
      sim.respawn(state.spawnPattern);
      renderer.clear(true);
    }

    function setPaused(next) {
      state.paused = Boolean(next);
      syncPauseUI();
    }

    // Bind UI controls
    btnPanelCollapse.addEventListener('click', function () {
      setPanelCollapsed(true);
    });
    btnPanelExpand.addEventListener('click', function () {
      setPanelCollapsed(false);
    });
    btnRandomize.addEventListener('click', function () {
      randomizeRules();
    });
    btnHudRandom.addEventListener('click', function () {
      randomizeRules();
    });
    btnHudPause.addEventListener('click', function () {
      setPaused(!state.paused);
    });
    btnPause.addEventListener('click', function () {
      setPaused(!state.paused);
    });
    btnRespawn.addEventListener('click', respawnParticles);
    btnRespawnMain.addEventListener('click', respawnParticles);

    btnMatSym.addEventListener('click', function () {
      const sym = Presets.symmetrizeMatrix(sim.matrix, sim.speciesCount);
      state.activePresetId = 'custom';
      sim.setMatrix(sym);
      matrixEditor.setMatrix(sym);
      syncPresetButtons();
    });
    btnMatInv.addEventListener('click', function () {
      const inv = Presets.invertMatrix(sim.matrix, sim.speciesCount);
      state.activePresetId = 'custom';
      sim.setMatrix(inv);
      matrixEditor.setMatrix(inv);
      syncPresetButtons();
    });
    btnMatClear.addEventListener('click', function () {
      const clr = Presets.clearMatrix();
      state.activePresetId = 'custom';
      sim.setMatrix(clr);
      matrixEditor.setMatrix(clr);
      syncPresetButtons();
    });

    sliderCount.addEventListener('input', function () {
      const count = parseInt(sliderCount.value, 10);
      sim.setParticleCount(count);
      valCount.textContent = String(sim.particleCount);
      hudCountEl.textContent = String(sim.particleCount);
      updateRangeProgress(sliderCount);
    });

    sliderFriction.addEventListener('input', function () {
      const f = parseFloat(sliderFriction.value);
      sim.setFriction(f);
      valFriction.textContent = sim.friction.toFixed(2);
      updateRangeProgress(sliderFriction);
    });

    sliderRadius.addEventListener('input', function () {
      const r = parseFloat(sliderRadius.value);
      sim.setRadius(r);
      valRadius.textContent = Math.round(sim.rMax) + ' px';
      updateRangeProgress(sliderRadius);
    });

    sliderTimeScale.addEventListener('input', function () {
      const ts = parseFloat(sliderTimeScale.value);
      sim.setTimeScale(ts);
      valTimeScale.textContent = sim.timeScale.toFixed(2) + '×';
      updateRangeProgress(sliderTimeScale);
    });

    for (let i = 0; i < boundaryButtons.length; i++) {
      boundaryButtons[i].addEventListener('click', function (ev) {
        const mode = ev.currentTarget.dataset.boundary;
        sim.setBoundaryMode(mode);
        syncControlsFromSim();
      });
    }

    for (let i = 0; i < speciesButtons.length; i++) {
      speciesButtons[i].addEventListener('click', function (ev) {
        const nextK = parseInt(ev.currentTarget.dataset.species, 10);
        if (nextK === sim.speciesCount) return;
        sim.setSpeciesCount(nextK);
        if (state.activePresetId !== 'custom') {
          const preset = Presets.getPresetById(state.activePresetId);
          const mat = Presets.getMatrixForSpecies(preset, nextK);
          sim.setMatrix(mat);
          matrixEditor.setSpeciesCount(nextK);
          matrixEditor.setMatrix(mat);
        } else {
          matrixEditor.setSpeciesCount(nextK);
          matrixEditor.setMatrix(sim.matrix);
        }
        syncControlsFromSim();
      });
    }

    toggleTrail.addEventListener('click', function () {
      state.trailEnabled = !state.trailEnabled;
      renderer.setTrailEnabled(state.trailEnabled);
      if (!state.trailEnabled) {
        renderer.clear(false);
      }
      setSwitchState(toggleTrail, state.trailEnabled);
    });

    toggleGlow.addEventListener('click', function () {
      state.glowEnabled = !state.glowEnabled;
      renderer.setGlowEnabled(state.glowEnabled);
      setSwitchState(toggleGlow, state.glowEnabled);
    });

    // Pointer interaction on Canvas: Left-hold = Gravity Vortex, Right-hold = Repulsive Shockwave
    const pointerUI = {
      active: false,
      pointerId: null,
      mode: 'attract',
      x: 0,
      y: 0,
      radius: 175,
      rippleTimer: 0,
    };

    function getCanvasCoords(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
      };
    }

    function releasePointer() {
      pointerUI.active = false;
      pointerUI.pointerId = null;
      sim.setPointer(false);
    }

    canvas.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
    });

    canvas.addEventListener('pointerdown', function (ev) {
      // Only handle primary (left/touch) or secondary (right) mouse button
      if (ev.button !== 0 && ev.button !== 2) return;
      if (ev.button === 2) {
        ev.preventDefault();
      }
      const pos = getCanvasCoords(ev);
      const mode = ev.button === 2 ? 'repel' : 'attract';
      pointerUI.active = true;
      pointerUI.pointerId = ev.pointerId;
      pointerUI.mode = mode;
      pointerUI.x = pos.x;
      pointerUI.y = pos.y;
      pointerUI.radius = mode === 'repel' ? 200 : 175;
      pointerUI.rippleTimer = 0;

      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch (_) {}

      sim.setPointer(true, mode, pos.x, pos.y, pointerUI.radius, 1.0, mode === 'attract' ? 0.68 : 0);

      if (mode === 'repel') {
        // Immediate satisfying radial shockwave blast on right-click press
        sim.applyImpulse(pos.x, pos.y, 240, 440);
        renderer.addRipple(pos.x, pos.y, 'repel', 240);
      } else {
        renderer.addRipple(pos.x, pos.y, 'attract', 155);
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!pointerUI.active || pointerUI.pointerId !== ev.pointerId) return;
      const pos = getCanvasCoords(ev);
      pointerUI.x = pos.x;
      pointerUI.y = pos.y;
      sim.setPointer(true, pointerUI.mode, pos.x, pos.y, pointerUI.radius);
    });

    canvas.addEventListener('pointerup', function (ev) {
      if (pointerUI.pointerId === ev.pointerId) {
        try {
          if (canvas.hasPointerCapture && canvas.hasPointerCapture(ev.pointerId)) {
            canvas.releasePointerCapture(ev.pointerId);
          }
        } catch (_) {}
        releasePointer();
      }
    });

    canvas.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releasePointer);

    // Keyboard shortcuts
    window.addEventListener('keydown', function (ev) {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      if (ev.code === 'Space') {
        ev.preventDefault();
        setPaused(!state.paused);
      } else if (ev.key === 'r' || ev.key === 'R') {
        if (ev.shiftKey) {
          respawnParticles();
        } else {
          randomizeRules();
        }
      } else if (ev.key === 'h' || ev.key === 'H') {
        setPanelCollapsed(!state.panelCollapsed);
      } else if (ev.key >= '1' && ev.key <= '4') {
        const idx = parseInt(ev.key, 10) - 1;
        if (Presets.PRESETS[idx]) {
          applyPreset(Presets.PRESETS[idx].id);
        }
      }
    });

    // Resize handling preserving simulation particles
    let resizeRaf = 0;
    window.addEventListener('resize', function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        const w = Math.max(240, window.innerWidth || 1280);
        const h = Math.max(200, window.innerHeight || 720);
        sim.resize(w, h);
        renderer.resize(w, h, window.devicePixelRatio || 1);
      });
    });

    // Initial UI sync
    syncControlsFromSim();
    syncPauseUI();
    setPanelCollapsed(state.panelCollapsed);

    // Main animation loop
    let lastTime = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;
    let fpsTimer = 0;
    let smoothedFrameMs = 16.6;

    function tick(now) {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = rawDt > 0 ? Math.min(rawDt, 0.05) : 1 / 60;

      const tWorkStart = performance.now();
      if (!state.paused) {
        if (pointerUI.active) {
          pointerUI.rippleTimer += dt;
          const interval = pointerUI.mode === 'repel' ? 0.36 : 0.62;
          if (pointerUI.rippleTimer >= interval) {
            pointerUI.rippleTimer = 0;
            renderer.addRipple(
              pointerUI.x,
              pointerUI.y,
              pointerUI.mode,
              pointerUI.mode === 'repel' ? 225 : 150
            );
          }
        }
        sim.step(dt);
      }

      renderer.render(sim, pointerUI, state.paused ? 0 : dt);
      const workMs = performance.now() - tWorkStart;
      smoothedFrameMs = smoothedFrameMs * 0.88 + workMs * 0.12;
      state.frameMs = smoothedFrameMs;

      fpsAccum += rawDt > 0 ? rawDt : 1 / 60;
      fpsFrames++;
      fpsTimer += rawDt > 0 ? rawDt : 1 / 60;
      if (fpsTimer >= 0.25) {
        const instantFps = fpsFrames / Math.max(0.001, fpsAccum);
        state.fps = Math.round(Math.min(240, Math.max(0, instantFps)));
        fpsEl.textContent = String(state.fps);
        frameMsEl.textContent = smoothedFrameMs.toFixed(1);
        fpsAccum = 0;
        fpsFrames = 0;
        fpsTimer = 0;
      }

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);

    // Expose clean handle for automated verification & inspection
    global.__particleLife = {
      sim: sim,
      renderer: renderer,
      matrixEditor: matrixEditor,
      applyPreset: applyPreset,
      randomizeRules: randomizeRules,
      respawnParticles: respawnParticles,
      setPaused: setPaused,
      setPanelCollapsed: setPanelCollapsed,
      getState: function () {
        return {
          paused: state.paused,
          panelCollapsed: state.panelCollapsed,
          activePresetId: state.activePresetId,
          trailEnabled: state.trailEnabled,
          glowEnabled: state.glowEnabled,
          fps: state.fps,
          frameMs: state.frameMs,
          boundaryMode: sim.boundaryMode,
          speciesCount: sim.speciesCount,
          particleCount: sim.particleCount,
          rMax: sim.rMax,
          friction: sim.friction,
          timeScale: sim.timeScale,
        };
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
