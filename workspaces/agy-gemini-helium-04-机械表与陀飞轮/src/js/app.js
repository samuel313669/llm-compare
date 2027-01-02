(function (global) {
  'use strict';

  var ns = (global.WatchApp = global.WatchApp || {});

  function applyCssVars(theme) {
    var root = document.documentElement;
    if (!root || !theme || !theme.ui) return;
    root.style.setProperty('--bg-outer', theme.ui.bgOuter);
    root.style.setProperty('--bg-mid', theme.ui.bgMid);
    root.style.setProperty('--bg-inner', theme.ui.bgInner);
    root.style.setProperty('--dock-bg', theme.ui.dockBg);
    root.style.setProperty('--dock-border', theme.ui.dockBorder);
    root.style.setProperty('--text-primary', theme.ui.textPrimary);
    root.style.setProperty('--text-muted', theme.ui.textMuted);
    root.style.setProperty('--accent', theme.ui.accent);
    root.style.setProperty('--accent-soft', theme.ui.accentSoft);
    root.style.setProperty('--active-text', theme.ui.activeText);
    root.style.setProperty('--lume-color', theme.lume.fill);
    root.style.setProperty('--lume-glow', theme.lume.glow);
    root.style.setProperty('--lume-dim-opacity', String(theme.lume.dimOpacity));
    document.body.setAttribute('data-theme', theme.id);
  }

  function boot() {
    var svg = document.getElementById('watch-svg');
    if (!svg || !ns.Geometry || !ns.Themes || !ns.SvgDefs || !ns.DialRenderer) {
      return;
    }

    var currentTheme = ns.Themes.getTheme(ns.Themes.DEFAULT_THEME);
    applyCssVars(currentTheme);
    ns.SvgDefs.buildDefs(svg, currentTheme);

    var layers = {
      strap: svg.querySelector('#layer-strap'),
      watchCase: svg.querySelector('#layer-case'),
      dialBase: svg.querySelector('#layer-dial-base'),
      gearTrain: svg.querySelector('#layer-gear-train'),
      bridgesUpper: svg.querySelector('#layer-bridges-upper'),
      complications: svg.querySelector('#layer-complications'),
      tourbillon: svg.querySelector('#layer-tourbillon'),
      scaleMetal: svg.querySelector('#layer-scale-metal'),
      scaleLume: svg.querySelector('#layer-scale-lume'),
      tourbillonLume: svg.querySelector('#layer-tourbillon-lume'),
      hands: svg.querySelector('#layer-hands'),
      crystal: svg.querySelector('#layer-crystal')
    };

    ns.DialRenderer.renderStrap(layers.strap, currentTheme);
    ns.DialRenderer.renderCaseAndCrown(layers.watchCase, currentTheme);
    ns.DialRenderer.renderDialBase(layers.dialBase, layers.bridgesUpper, currentTheme);
    ns.DialRenderer.renderScaleAndIndices(layers.scaleMetal, layers.scaleLume, currentTheme);
    ns.DialRenderer.renderCrystalOverlay(layers.crystal, currentTheme);
    ns.DialRenderer.applyThemeAttributes(svg, currentTheme);

    var gearTrainData = ns.Geometry.buildGearTrain();
    var gearApi = ns.GearTrainRenderer
      ? ns.GearTrainRenderer.mount(layers.gearTrain, gearTrainData, currentTheme)
      : null;
    var tourbApi = ns.TourbillonRenderer
      ? ns.TourbillonRenderer.mount(layers.tourbillon, currentTheme, layers.tourbillonLume)
      : null;
    var compHandsApi = ns.HandsAndComplications
      ? ns.HandsAndComplications.mount(layers.complications, layers.hands, currentTheme)
      : null;

    var engine = ns.TimeEngine ? ns.TimeEngine.createTimeEngine({ initialMode: 'realtime' }) : null;

    var state = {
      theme: currentTheme,
      lume: false,
      mode: 'realtime',
      crownTwistDeg: 0,
      lastWindPulse: 0
    };

    function applyTheme(themeId) {
      var next = ns.Themes.getTheme(themeId);
      state.theme = next;
      applyCssVars(next);
      ns.SvgDefs.updateThemeStops(next);
      ns.DialRenderer.applyThemeAttributes(svg, next);
      if (gearApi && gearApi.applyTheme) gearApi.applyTheme(next);
      if (tourbApi && tourbApi.applyTheme) tourbApi.applyTheme(next);
      if (compHandsApi && compHandsApi.applyTheme) compHandsApi.applyTheme(next);
      return next;
    }

    function setLume(enabled) {
      state.lume = !!enabled;
      document.body.classList.toggle('lume-active', state.lume);
      return state.lume;
    }

    function setMode(mode) {
      if (!engine) return state.mode;
      state.mode = engine.setMode(mode);
      return state.mode;
    }

    function windCrown(amount) {
      if (!engine) return 0;
      var hours = engine.wind(amount !== undefined ? amount : 18);
      state.crownTwistDeg += 45;
      var flutes = svg.querySelector('#crown-flutes');
      if (flutes) {
        flutes.style.transition = 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)';
        var shift = ((state.crownTwistDeg / 45) % 2 === 0) ? 0 : 3;
        flutes.setAttribute('transform', 'translate(0, ' + shift + ')');
      }
      return hours;
    }

    var latestFrame = null;
    function renderFrame(nowMs) {
      if (!engine) return;
      var frame = engine.step(nowMs, new Date());
      latestFrame = frame;
      if (gearApi && gearApi.update) {
        gearApi.update(frame.gearBaseAngleDeg);
      }
      if (tourbApi && tourbApi.update) {
        tourbApi.update(frame);
      }
      if (compHandsApi && compHandsApi.update) {
        compHandsApi.update(frame);
      }
      if (controllerApi && controllerApi.onFrame) {
        controllerApi.onFrame(frame);
      }
    }

    var rafId = 0;
    function loop(nowMs) {
      renderFrame(nowMs);
      rafId = global.requestAnimationFrame(loop);
    }

    var controllerApi = ns.Controller
      ? ns.Controller.init({
          svg: svg,
          state: state,
          applyTheme: applyTheme,
          setMode: setMode,
          setLume: setLume,
          windCrown: windCrown,
          getEngine: function () { return engine; },
          getLatestFrame: function () { return latestFrame; }
        })
      : null;

    if (engine) {
      renderFrame(global.performance ? global.performance.now() : Date.now());
      rafId = global.requestAnimationFrame(loop);
    }

    // Expose safe diagnostic handle for automated verification & inspection
    ns.runtime = {
      svg: svg,
      gearTrain: gearTrainData,
      engine: engine,
      applyTheme: applyTheme,
      setMode: setMode,
      setLume: setLume,
      windCrown: windCrown,
      getState: function () {
        return {
          theme: state.theme.id,
          mode: state.mode,
          lume: state.lume,
          frame: latestFrame
        };
      },
      destroy: function () {
        if (rafId) global.cancelAnimationFrame(rafId);
      }
    };
  }

  ns.boot = boot;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
