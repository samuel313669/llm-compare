/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 主应用装配入口
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.ElevatorSim;

  function boot() {
    const engine = new Sim.SimulatorEngine();
    const renderer = new Sim.BuildingRenderer();
    const dashboard = new Sim.DashboardView();

    renderer.init();
    dashboard.init();

    let controls = null;

    function renderAll() {
      const snap = engine.getSnapshot();
      const selectedId = controls ? controls.getSelectedElevatorId() : null;
      const viewOpts = { selectedElevatorId: selectedId };

      renderer.render(snap, viewOpts);
      dashboard.render(snap, viewOpts);
      if (controls) {
        controls.render(snap);
      }
    }

    controls = new Sim.ControlsController(engine, renderAll);
    controls.init();

    // 暴露调试与测试挂钩
    Sim.engine = engine;
    Sim.renderer = renderer;
    Sim.dashboard = dashboard;
    Sim.controls = controls;
    Sim.renderAll = renderAll;
    Sim.renderPreviewSnapshot = function (snapshot, options) {
      renderer.render(snapshot, options);
    };

    renderAll();

    let lastTs = 0;
    function frame(ts) {
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;

      engine.step(dt);
      renderAll();
      global.requestAnimationFrame(frame);
    }

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
