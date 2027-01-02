// ============================================================================
// Module 8: Application Orchestrator (Main Loop, Canvas Interaction & State)
// Ties together TrafficGeo, Renderer, Signals, AdaptiveController, Physics,
// Metrics, and UI into a single self-contained lab application.
// ============================================================================
(function (global) {
  'use strict';

  function boot() {
    const canvas = document.getElementById('simCanvas');
    if (
      !canvas ||
      !global.TrafficGeo ||
      !global.IntersectionRenderer ||
      !global.VehicleRenderer ||
      !global.TrafficSignals ||
      !global.TrafficPhysics ||
      !global.TrafficMetrics ||
      !global.TrafficUI
    ) {
      return;
    }

    const ctx = canvas.getContext('2d');
    const G = global.TrafficGeo;
    const IR = global.IntersectionRenderer;

    IR.createStaticLayer();

    const appState = {
      mode: 'adaptive',
      speed: 1,
      paused: false,
      showSensors: true,
      ew: 1.0,
      ns: 1.0,
      leftRatio: 0.28,
      presetKey: 'balanced'
    };

    const controller = global.TrafficSignals.createController({ mode: appState.mode });
    const sim = global.TrafficPhysics.createSimulation(controller, {
      seed: 2026,
      ew: appState.ew,
      ns: appState.ns,
      leftRatio: appState.leftRatio
    });
    const tracker = global.TrafficMetrics.createTracker();

    let hoveredSignalId = null;

    function renderAll() {
      const snap = controller.getSnapshot();
      const simStats = sim.getStats();
      const tele = sim.getSnapshot();
      const summary = tracker.getSummary();

      IR.drawScene(ctx, {
        simTime: simStats.simTime,
        vehicles: tele.vehicles,
        signalSnapshot: snap,
        hoveredSignalId: hoveredSignalId,
        laneStats: tele.laneStats,
        showSensors: appState.showSensors,
        mode: snap.mode
      });

      ui.update(simStats, snap, tele.phaseDemand, summary, appState);
    }

    function advanceSim(dt) {
      if (dt <= 0) return;
      sim.step(dt);
      tracker.record(sim.getStats(), controller.getSnapshot(), dt);
    }

    function setMode(newMode) {
      if (newMode !== 'fixed' && newMode !== 'adaptive') return;
      if (appState.mode === newMode) return;
      appState.mode = newMode;
      controller.setMode(newMode);
      tracker.onModeChange(sim.getStats().simTime, newMode);
      ui.syncControls(appState);
      renderAll();
    }

    function setSpeed(speedVal) {
      if (speedVal !== 1 && speedVal !== 2 && speedVal !== 4) return;
      appState.speed = speedVal;
      ui.syncControls(appState);
    }

    function setPaused(p) {
      appState.paused = Boolean(p);
      ui.syncControls(appState);
      renderAll();
    }

    function togglePause() {
      setPaused(!appState.paused);
    }

    function setFlows(flows, presetKey) {
      const prevEw = appState.ew;
      const prevNs = appState.ns;
      const prevLr = appState.leftRatio;
      if (flows) {
        if (typeof flows.ew === 'number' && isFinite(flows.ew)) appState.ew = flows.ew;
        if (typeof flows.ns === 'number' && isFinite(flows.ns)) appState.ns = flows.ns;
        if (typeof flows.leftRatio === 'number' && isFinite(flows.leftRatio)) appState.leftRatio = flows.leftRatio;
      }
      if (presetKey !== undefined) {
        appState.presetKey = presetKey;
      }
      const changed =
        Math.abs(appState.ew - prevEw) > 1e-4 ||
        Math.abs(appState.ns - prevNs) > 1e-4 ||
        Math.abs(appState.leftRatio - prevLr) > 1e-4;
      sim.setFlowRates({
        ew: appState.ew,
        ns: appState.ns,
        leftRatio: appState.leftRatio
      });
      if (changed && typeof tracker.resetComparison === 'function') {
        tracker.resetComparison();
      }
    }

    function resetSimulation() {
      controller.reset({ mode: appState.mode });
      sim.reset();
      sim.setFlowRates({
        ew: appState.ew,
        ns: appState.ns,
        leftRatio: appState.leftRatio
      });
      tracker.reset();
      tracker.record(sim.getStats(), controller.getSnapshot(), 0);
      ui.syncControls(appState);
      renderAll();
    }

    const ui = global.TrafficUI.createUI({
      onModeChange: setMode,
      onSpeedChange: setSpeed,
      onTogglePause: togglePause,
      onReset: resetSimulation,
      onFlowChange: function (flows) {
        setFlows(flows);
      },
      onPresetSelect: function (key, preset) {
        setFlows(preset, key);
      },
      onPhaseClick: function (phaseId) {
        controller.requestPhase(phaseId);
        renderAll();
      },
      onToggleSensors: function (enabled) {
        appState.showSensors = Boolean(enabled);
        renderAll();
      }
    });

    ui.syncControls(appState);

    // Canvas hover & click hit-testing for the 8 interactive signal heads
    function getCanvasWorldPos(e) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { x: -999, y: -999 };
      return {
        x: (e.clientX - rect.left) * (G.WORLD_SIZE / rect.width),
        y: (e.clientY - rect.top) * (G.WORLD_SIZE / rect.height)
      };
    }

    canvas.addEventListener('mousemove', function (e) {
      const pos = getCanvasWorldPos(e);
      const hit = G.hitTestSignalHead(pos.x, pos.y);
      const nextId = hit ? hit.id : null;
      if (nextId !== hoveredSignalId) {
        hoveredSignalId = nextId;
        canvas.style.cursor = hit ? 'pointer' : 'default';
        if (appState.paused) renderAll();
      }
    });

    canvas.addEventListener('mouseleave', function () {
      if (hoveredSignalId !== null) {
        hoveredSignalId = null;
        canvas.style.cursor = 'default';
        if (appState.paused) renderAll();
      }
    });

    canvas.addEventListener('click', function (e) {
      const pos = getCanvasWorldPos(e);
      const hit = G.hitTestSignalHead(pos.x, pos.y);
      if (hit) {
        controller.requestPhase(hit.phaseId);
        renderAll();
      }
    });

    // Keyboard shortcuts for smooth lab control
    document.addEventListener('keydown', function (e) {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
      } else if (e.key === '1') {
        setSpeed(1);
      } else if (e.key === '2') {
        setSpeed(2);
      } else if (e.key === '4') {
        setSpeed(4);
      } else if (e.key === 'f' || e.key === 'F') {
        setMode('fixed');
      } else if (e.key === 'a' || e.key === 'A') {
        setMode('adaptive');
      } else if (e.key === 'r' || e.key === 'R') {
        resetSimulation();
      }
    });

    // Record initial baseline sample and render frame 0
    tracker.record(sim.getStats(), controller.getSnapshot(), 0);
    renderAll();

    // Main 60 FPS loop with speed scaling
    let lastTs = performance.now();
    let uiThrottle = 0;

    function frame(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!appState.paused) {
        const simDt = rawDt * appState.speed;
        advanceSim(simDt);

        const snap = controller.getSnapshot();
        const tele = sim.getSnapshot();
        IR.drawScene(ctx, {
          simTime: tele.simTime,
          vehicles: tele.vehicles,
          signalSnapshot: snap,
          hoveredSignalId: hoveredSignalId,
          laneStats: tele.laneStats,
          showSensors: appState.showSensors,
          mode: snap.mode
        });

        uiThrottle += rawDt;
        if (uiThrottle >= 0.08) {
          uiThrottle = 0;
          ui.update(tele.stats, snap, tele.phaseDemand, tracker.getSummary(), appState);
        }
      }

      requestAnimationFrame(frame);
    }

    // Deterministic fast-forward helper for automated testing & scripted demos
    function fastForward(seconds) {
      const stepDt = 0.05;
      const steps = Math.max(0, Math.round(seconds / stepDt));
      for (let i = 0; i < steps; i++) {
        advanceSim(stepDt);
      }
      renderAll();
    }

    global.TrafficApp = {
      controller: controller,
      sim: sim,
      tracker: tracker,
      ui: ui,
      state: appState,
      setMode: setMode,
      setSpeed: setSpeed,
      setPaused: setPaused,
      isPaused: function () { return appState.paused; },
      reset: resetSimulation,
      fastForward: fastForward,
      renderAll: renderAll
    };

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
