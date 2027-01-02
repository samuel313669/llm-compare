(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  function showFallbackNotice(message) {
    var el = document.getElementById('fallback-notice');
    if (el) {
      el.textContent = message;
      el.hidden = false;
    }
  }

  function downloadDataUrl(dataUrl, filename) {
    var link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
    }, 1000);
  }

  function boot() {
    var canvas = document.getElementById('fluid-canvas');
    var uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) return;

    var engine;
    try {
      engine = new App.FluidEngine(canvas);
    } catch (err) {
      showFallbackNotice('无法初始化流体引擎：' + (err && err.message ? err.message : '未知错误'));
      return;
    }

    if (!engine.ready) {
      showFallbackNotice('当前浏览器不支持 WebGL，无法启动实时流体模拟。');
      return;
    }

    var ui = null;
    var interaction = null;
    var rafId = 0;
    var lastTime = performance.now();
    var resizeTimer = 0;
    var disposed = false;

    function handlePresetSelect(presetId) {
      engine.setPreset(presetId, { reset: true, burstCount: 4, warmSteps: 6 });
      if (ui) {
        ui.syncFromEngine();
      }
      if (interaction) {
        interaction.triggerOpeningFollowThrough && interaction.triggerOpeningFollowThrough();
      }
    }

    function handleParamChange(key, value) {
      engine.setParam(key, value);
    }

    function handleTogglePause() {
      var nextPaused = !engine.params.paused;
      engine.setParam('paused', nextPaused);
      if (ui) {
        ui.updatePauseButton(nextPaused);
      }
    }

    function handleClear() {
      engine.clear();
      engine.render();
    }

    function handleScreenshot() {
      var result = engine.captureHighResPNG();
      if (!result || !result.dataUrl) {
        if (ui) ui.showToast('当前无法导出壁纸');
        return;
      }
      downloadDataUrl(result.dataUrl, result.filename);
      if (ui) {
        ui.showToast('已保存高清壁纸 ' + result.width + '×' + result.height, 2600);
      }
    }

    ui = new App.UI(uiRoot, engine, {
      onPresetSelect: handlePresetSelect,
      onParamChange: handleParamChange,
      onTogglePause: handleTogglePause,
      onClear: handleClear,
      onScreenshot: handleScreenshot
    });

    interaction = new App.Interaction(canvas, engine, {
      onFirstInteract: function () {
        if (ui) ui.hideHint();
      }
    });

    // Opening visual choreography: immediately erupt 3-5 colliding neon plumes and render frame 1
    interaction.triggerOpeningBurst();
    engine.render();

    function frame(now) {
      if (disposed) return;
      var rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      var dt = Math.min(Math.max(rawDt, 0.001), 0.025);

      if (!engine.contextLost) {
        interaction.tick(dt);
        if (!engine.params.paused) {
          engine.step(dt);
        }
        engine.render();
      }
      rafId = global.requestAnimationFrame(frame);
    }

    rafId = global.requestAnimationFrame(frame);

    function onResize() {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(function () {
        resizeTimer = 0;
        if (!disposed && !engine.contextLost) {
          engine.resize();
        }
      }, 90);
    }

    function onContextLost(e) {
      e.preventDefault();
      engine.handleContextLost();
      if (ui) ui.showToast('WebGL 上下文暂时丢失，正在尝试恢复…', 3200);
    }

    function onContextRestored() {
      engine.handleContextRestored();
      if (interaction) interaction.triggerOpeningBurst();
      engine.render();
      if (ui) {
        ui.syncFromEngine();
        ui.showToast('画面已恢复', 1800);
      }
    }

    global.addEventListener('resize', onResize);
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    global.__FLUID_DEBUG__ = {
      phase: 3,
      engineReady: true,
      engine: engine,
      ui: ui,
      interaction: interaction,
      glInfo: engine.getDebugInfo()
    };

    global.addEventListener('beforeunload', function () {
      disposed = true;
      if (rafId) global.cancelAnimationFrame(rafId);
      if (resizeTimer) global.clearTimeout(resizeTimer);
      global.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (interaction) interaction.dispose();
      if (ui) ui.dispose();
      if (engine) engine.dispose();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
