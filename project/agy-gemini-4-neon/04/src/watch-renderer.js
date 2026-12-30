/**
 * Luxury Mechanical Watch Simulator — Master Canvas Orchestrator & Render Loop
 *
 * Pure vanilla JS IIFE attaching `WatchApp.WatchSimulator` and instantiating
 * `window.__WATCH_SIM__` automatically when `#watch-canvas` is present.
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function daysInMonth(year, month1Based) {
    return new Date(year, month1Based, 0).getDate();
  }

  class WatchSimulator {
    constructor(canvas, options) {
      var opts = options || {};
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      this.timeEngine = new WatchApp.TimekeepingEngine(opts.timeOptions);
      this.gearTrain = new WatchApp.GearTrain(opts.gearOptions);
      this.tourbillon = new WatchApp.TourbillonEngine(opts.tourbillonOptions);

      this.themeId = opts.themeId || 'blue-gold';
      this.theme = WatchApp.getTheme(this.themeId);

      this.lumeEnabled = Boolean(opts.lumeEnabled);
      this.lumeIntensity = this.lumeEnabled ? 1 : 0;

      this.parallaxX = 0;
      this.parallaxY = 0;
      this.targetParallaxX = 0;
      this.targetParallaxY = 0;

      this.crownHover = false;
      this.crownHoverAmount = 0;
      this.crownWindPhase = 0;
      this.crownWindVelocity = 0;

      this.viewRadius = (WatchApp.CaseDial && WatchApp.CaseDial.LAYOUT && WatchApp.CaseDial.LAYOUT.viewRadius) || 310;
      this.cssSize = 620;
      this.dpr = 1;

      this._staticCache = null;
      this._staticCacheKey = '';
      this._bridgesCache = null;
      this._bridgesCacheKey = '';
      this._lumeIndicesCache = null;
      this._lumeIndicesCacheKey = '';
      this._rafId = null;
      this._running = false;
      this._lastFramePerf = null;
      this._frameCount = 0;
      this._listeners = [];

      this._lastTimeSnap = this.timeEngine.getSnapshot();
      this._lastTourbState = this.tourbillon.getState();

      this.resize();
    }

    onChange(cb) {
      if (typeof cb === 'function') {
        this._listeners.push(cb);
      }
    }

    _emitChange() {
      var state = this.getStateSummary();
      for (var i = 0; i < this._listeners.length; i++) {
        try {
          this._listeners[i](state);
        } catch (err) {
          // Keep render loop resilient
        }
      }
    }

    setTheme(themeId) {
      var next = WatchApp.getTheme(themeId);
      this.themeId = next.id;
      this.theme = next;
      this._staticCacheKey = '';
      this._bridgesCacheKey = '';
      this._lumeIndicesCacheKey = '';
      this._applyPageBackground();
      this._emitChange();
      if (!this._running) {
        this.renderFrame();
      }
    }

    setMode(mode) {
      this._lastTimeSnap = this.timeEngine.setMode(mode);
      this._emitChange();
      if (!this._running) {
        this.renderFrame();
      }
    }

    setLume(enabled, immediate) {
      this.lumeEnabled = Boolean(enabled);
      if (immediate) {
        this.lumeIntensity = this.lumeEnabled ? 1 : 0;
      }
      this._applyPageBackground();
      this._emitChange();
      if (!this._running) {
        this.renderFrame();
      }
    }

    toggleLume() {
      this.setLume(!this.lumeEnabled, false);
    }

    windCrown(amount) {
      this._lastTimeSnap = this.timeEngine.wind(typeof amount === 'number' ? amount : 0.14);
      this.crownWindVelocity = Math.min(18, this.crownWindVelocity + 9.5);
      this._emitChange();
    }

    setPointerParallax(nx, ny) {
      this.targetParallaxX = clamp(nx, -1, 1);
      this.targetParallaxY = clamp(ny, -1, 1);
    }

    setCrownHover(isHovering) {
      this.crownHover = Boolean(isHovering);
    }

    canvasPointToWatchCoords(clientX, clientY) {
      var rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return { x: 0, y: 0 };
      }
      var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      var ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      return {
        x: nx * this.viewRadius,
        y: ny * this.viewRadius,
      };
    }

    _applyPageBackground() {
      if (typeof document === 'undefined' || !document.documentElement) return;
      var root = document.documentElement;
      var t = this.theme;
      var bg = this.lumeEnabled ? t.pageBg.lume : t.pageBg.normal;
      root.style.setProperty('--bg-inner', bg[0]);
      root.style.setProperty('--bg-mid', bg[1]);
      root.style.setProperty('--bg-outer', bg[2]);
      root.style.setProperty('--ui-panel-bg', t.ui.panelBg);
      root.style.setProperty('--ui-panel-border', t.ui.panelBorder);
      root.style.setProperty('--ui-text-primary', t.ui.textPrimary);
      root.style.setProperty('--ui-text-muted', t.ui.textMuted);
      root.style.setProperty('--ui-accent', t.ui.accent);
      root.style.setProperty('--ui-active-bg', t.ui.activeBg);
      root.style.setProperty('--ui-active-border', t.ui.activeBorder);
      root.style.setProperty('--ui-active-text', t.ui.activeText);
      root.style.setProperty('--ui-lume-glow', t.ui.lumeButtonGlow);
      root.dataset.theme = t.id;
      root.dataset.lume = this.lumeEnabled ? 'on' : 'off';
    }

    resize() {
      var parent = this.canvas.parentElement;
      var availW = parent ? parent.clientWidth : global.innerWidth || 720;
      var availH = parent ? parent.clientHeight : global.innerHeight || 720;

      // Keep crisp square presentation filling stage without clipping
      var target = Math.floor(Math.min(availW || 640, availH || 640));
      if (target < 240) {
        target = Math.min(620, Math.max(240, Math.min(global.innerWidth || 620, (global.innerHeight || 720) - 96)));
      }
      target = clamp(target, 260, 820);

      var dpr = clamp(global.devicePixelRatio || 1, 1, 2.5);
      var pixelSize = Math.round(target * dpr);

      if (this.cssSize !== target || this.dpr !== dpr || this.canvas.width !== pixelSize) {
        this.cssSize = target;
        this.dpr = dpr;
        this.canvas.style.width = target + 'px';
        this.canvas.style.height = target + 'px';
        this.canvas.width = pixelSize;
        this.canvas.height = pixelSize;
        this._staticCacheKey = '';
        this._bridgesCacheKey = '';
        this._lumeIndicesCacheKey = '';
      }
      this._applyPageBackground();
    }

    _ensureStaticCache(textures) {
      if (!WatchApp.CaseDial || typeof WatchApp.CaseDial.drawStaticBase !== 'function') {
        return null;
      }
      var pixelSize = this.canvas.width;
      var key = this.theme.id + '@' + pixelSize;
      if (this._staticCache && this._staticCacheKey === key) {
        return this._staticCache;
      }

      var off = this._staticCache || document.createElement('canvas');
      off.width = pixelSize;
      off.height = pixelSize;
      var octx = off.getContext('2d');
      octx.clearRect(0, 0, pixelSize, pixelSize);

      var scale = pixelSize / (this.viewRadius * 2);
      octx.save();
      octx.translate(pixelSize * 0.5, pixelSize * 0.5);
      octx.scale(scale, scale);
      WatchApp.CaseDial.drawStaticBase(octx, this.theme, textures);
      octx.restore();

      this._staticCache = off;
      this._staticCacheKey = key;
      return off;
    }

    _ensureBridgesCache(textures) {
      if (!WatchApp.CaseDial || typeof WatchApp.CaseDial.drawUpperSkeletonBridges !== 'function') {
        return null;
      }
      var pixelSize = this.canvas.width;
      var key = this.theme.id + '@' + pixelSize;
      if (this._bridgesCache && this._bridgesCacheKey === key) {
        return this._bridgesCache;
      }

      var off = this._bridgesCache || document.createElement('canvas');
      off.width = pixelSize;
      off.height = pixelSize;
      var octx = off.getContext('2d');
      octx.clearRect(0, 0, pixelSize, pixelSize);

      var scale = pixelSize / (this.viewRadius * 2);
      octx.save();
      octx.translate(pixelSize * 0.5, pixelSize * 0.5);
      octx.scale(scale, scale);
      WatchApp.CaseDial.drawUpperSkeletonBridges(octx, this.theme, textures);
      octx.restore();

      this._bridgesCache = off;
      this._bridgesCacheKey = key;
      return off;
    }

    _ensureLumeIndicesCache() {
      if (!WatchApp.CaseDial || typeof WatchApp.CaseDial.drawStaticLumeIndices !== 'function') {
        return null;
      }
      var pixelSize = this.canvas.width;
      var key = this.theme.id + '@' + pixelSize;
      if (this._lumeIndicesCache && this._lumeIndicesCacheKey === key) {
        return this._lumeIndicesCache;
      }

      var off = this._lumeIndicesCache || document.createElement('canvas');
      off.width = pixelSize;
      off.height = pixelSize;
      var octx = off.getContext('2d');
      octx.clearRect(0, 0, pixelSize, pixelSize);

      var scale = pixelSize / (this.viewRadius * 2);
      octx.save();
      octx.translate(pixelSize * 0.5, pixelSize * 0.5);
      octx.scale(scale, scale);
      WatchApp.CaseDial.drawStaticLumeIndices(octx, this.theme);
      octx.restore();

      this._lumeIndicesCache = off;
      this._lumeIndicesCacheKey = key;
      return off;
    }

    renderFrame(nowPerfMs) {
      var perfNow =
        typeof nowPerfMs === 'number' && Number.isFinite(nowPerfMs)
          ? nowPerfMs
          : typeof performance !== 'undefined'
            ? performance.now()
            : Date.now();

      var dtRealSec = 0;
      if (this._lastFramePerf !== null) {
        dtRealSec = clamp((perfNow - this._lastFramePerf) / 1000, 0, 0.1);
      }
      this._lastFramePerf = perfNow;

      // 1. Advance horological engines
      var timeSnap = this.timeEngine.update(perfNow);
      this._lastTimeSnap = timeSnap;

      this.gearTrain.update(timeSnap.elapsedSimSeconds);
      this.tourbillon.update(timeSnap);
      this._lastTourbState = this.tourbillon.getState();

      // 2. Smooth UI / optical animations
      var lumeTarget = this.lumeEnabled ? 1 : 0;
      if (dtRealSec > 0) {
        var lumeLerp = 1 - Math.exp(-dtRealSec * 8.5);
        this.lumeIntensity += (lumeTarget - this.lumeIntensity) * lumeLerp;
        if (Math.abs(lumeTarget - this.lumeIntensity) < 0.002) {
          this.lumeIntensity = lumeTarget;
        }

        var parLerp = 1 - Math.exp(-dtRealSec * 7.0);
        this.parallaxX += (this.targetParallaxX - this.parallaxX) * parLerp;
        this.parallaxY += (this.targetParallaxY - this.parallaxY) * parLerp;

        var hoverTarget = this.crownHover ? 1 : 0;
        this.crownHoverAmount += (hoverTarget - this.crownHoverAmount) * (1 - Math.exp(-dtRealSec * 12));

        if (this.crownWindVelocity > 0.01) {
          this.crownWindPhase += this.crownWindVelocity * dtRealSec;
          this.crownWindVelocity *= Math.exp(-dtRealSec * 5.2);
        } else {
          this.crownWindVelocity = 0;
        }
      }

      // 3. Draw watch frame
      var ctx = this.ctx;
      var pixelSize = this.canvas.width;
      var scale = pixelSize / (this.viewRadius * 2);
      var theme = this.theme;
      var textures = WatchApp.Textures ? WatchApp.Textures.getThemeTextures(theme) : null;

      ctx.clearRect(0, 0, pixelSize, pixelSize);

      // Layer A: Crown (sits behind case outer bevel)
      ctx.save();
      ctx.translate(pixelSize * 0.5, pixelSize * 0.5);
      ctx.scale(scale, scale);
      if (WatchApp.CaseDial && WatchApp.CaseDial.drawCrown) {
        WatchApp.CaseDial.drawCrown(ctx, theme, this.crownWindPhase, this.crownHoverAmount);
      }
      ctx.restore();

      // Layer B: High-DPI Cached Static Watch Base (lugs, case, bezel, perlage cavity, chapter ring, 60 ticks, 12 indices)
      var staticBase = this._ensureStaticCache(textures);
      if (staticBase) {
        ctx.drawImage(staticBase, 0, 0);
      }

      // Enter canonical watch coordinates [-310, 310]
      ctx.save();
      ctx.translate(pixelSize * 0.5, pixelSize * 0.5);
      ctx.scale(scale, scale);

      // Layer C: 7-Gear Meshing Involute Gear Train & Openworked Mainspring Barrel (Phase 3)
      if (WatchApp.MovementRender && WatchApp.MovementRender.drawGearTrain) {
        WatchApp.MovementRender.drawGearTrain(ctx, this.gearTrain, theme, timeSnap);
      }

      // Layer D: High-DPI Cached Sculpted Upper Skeleton Bridges with Côtes de Genève & Anglage
      var bridgesCache = this._ensureBridgesCache(textures);
      if (bridgesCache) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(bridgesCache, 0, 0);
        ctx.restore();
      }

      // Layer E: 10 o'clock Retrograde Power Reserve Gauge
      if (WatchApp.CaseDial && WatchApp.CaseDial.drawPowerReserve) {
        WatchApp.CaseDial.drawPowerReserve(ctx, theme, timeSnap.powerReserve, this.lumeIntensity);
      }

      // Layer F: 3 o'clock Chamfered Date Window (with midnight calendar roll)
      if (WatchApp.CaseDial && WatchApp.CaseDial.drawDateWindow) {
        var totalDays = daysInMonth(timeSnap.year, timeSnap.month);
        var nextDay = (timeSnap.dayOfMonth % totalDays) + 1;
        WatchApp.CaseDial.drawDateWindow(ctx, theme, timeSnap.dayOfMonth, timeSnap.dateRollProgress, nextDay);
      }

      // Layer G: 6 o'clock Flying/Bridged Tourbillon (Rotating Carriage, Escape Wheel, Pallet Fork, Balance & Breathing Hairspring)
      if (WatchApp.MovementRender && WatchApp.MovementRender.drawTourbillon) {
        WatchApp.MovementRender.drawTourbillon(ctx, this.tourbillon, theme, this.lumeIntensity);
      }

      // Layer H: Faceted Metallic Dauphine Hands & 8Hz Sweeping Seconds Hand
      if (WatchApp.HandsCrystal && WatchApp.HandsCrystal.drawHands) {
        WatchApp.HandsCrystal.drawHands(ctx, timeSnap, theme, this.lumeIntensity);
      }

      // Layer I: Lume Mode Darkness Veil (dims entire watch including lugs & crown!) & Photo-Luminescent Super-LumiNova Emission
      if (this.lumeIntensity > 0.004) {
        var dimAlpha = (theme.lume && theme.lume.ambientDimAlpha ? theme.lume.ambientDimAlpha : 0.84) * this.lumeIntensity;
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        var dimGrad = ctx.createRadialGradient(0, 0, 40, 0, 0, this.viewRadius);
        dimGrad.addColorStop(0, 'rgba(1, 4, 10, ' + (dimAlpha * 0.96).toFixed(3) + ')');
        dimGrad.addColorStop(0.75, 'rgba(1, 4, 10, ' + (dimAlpha * 0.99).toFixed(3) + ')');
        dimGrad.addColorStop(1, 'rgba(1, 3, 8, ' + Math.min(0.95, dimAlpha * 1.04).toFixed(3) + ')');
        ctx.fillStyle = dimGrad;
        ctx.fillRect(-this.viewRadius, -this.viewRadius, this.viewRadius * 2, this.viewRadius * 2);
        ctx.restore();

        var lumeIdxCache = this._ensureLumeIndicesCache();
        if (lumeIdxCache) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = this.lumeIntensity;
          ctx.drawImage(lumeIdxCache, 0, 0);
          ctx.restore();
          if (WatchApp.CaseDial && WatchApp.CaseDial.drawPowerReserveLume) {
            WatchApp.CaseDial.drawPowerReserveLume(ctx, theme, this.lumeIntensity, timeSnap.powerReserve);
          }
        } else if (WatchApp.CaseDial && WatchApp.CaseDial.drawLumeIndices) {
          WatchApp.CaseDial.drawLumeIndices(ctx, theme, this.lumeIntensity, timeSnap.powerReserve);
        }
        if (WatchApp.MovementRender && WatchApp.MovementRender.drawTourbillonLume) {
          WatchApp.MovementRender.drawTourbillonLume(ctx, this.tourbillon, theme, this.lumeIntensity);
        }
        if (WatchApp.HandsCrystal && WatchApp.HandsCrystal.drawLumeHands) {
          WatchApp.HandsCrystal.drawLumeHands(ctx, timeSnap, theme, this.lumeIntensity);
        }
      }

      // Layer J: Domed Sapphire Crystal AR Coating & Dynamic Specular Glare
      if (WatchApp.HandsCrystal && WatchApp.HandsCrystal.drawSapphireCrystal) {
        WatchApp.HandsCrystal.drawSapphireCrystal(ctx, theme, this.parallaxX, this.parallaxY, this.lumeIntensity);
      }

      ctx.restore();
      this._frameCount += 1;
    }

    start() {
      if (this._running) return;
      this._running = true;
      var self = this;
      function loop(ts) {
        if (!self._running) return;
        self.renderFrame(ts);
        self._rafId = global.requestAnimationFrame(loop);
      }
      this._rafId = global.requestAnimationFrame(loop);
    }

    stop() {
      this._running = false;
      if (this._rafId !== null && typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    getStateSummary() {
      return {
        themeId: this.themeId,
        themeName: this.theme.name,
        mode: this.timeEngine.getMode(),
        lumeEnabled: this.lumeEnabled,
        lumeIntensity: this.lumeIntensity,
        powerReserve: this._lastTimeSnap.powerReserve,
        powerReserveHours: this._lastTimeSnap.powerReserveHours,
      };
    }

    getTelemetry() {
      return {
        themeId: this.themeId,
        themeName: this.theme.name,
        mode: this.timeEngine.getMode(),
        lumeEnabled: this.lumeEnabled,
        lumeIntensity: this.lumeIntensity,
        frameCount: this._frameCount,
        canvasCssSize: this.cssSize,
        canvasPixelSize: this.canvas.width,
        dpr: this.dpr,
        time: this._lastTimeSnap,
        tourbillon: this._lastTourbState,
        gears: this.gearTrain.getGears().map(function (g) {
          return {
            id: g.id,
            teeth: g.teeth,
            x: g.x,
            y: g.y,
            pitchRadius: g.pitchRadius,
            outerRadius: g.outerRadius,
            omega: g.omega,
            angle: g.angle,
          };
        }),
        gearKinematics: this.gearTrain.verifyKinematics(this._lastTimeSnap.elapsedSimSeconds),
        polarLayout: WatchApp.CaseDial && WatchApp.CaseDial.getPolarLayout ? WatchApp.CaseDial.getPolarLayout() : null,
      };
    }
  }

  WatchApp.WatchSimulator = WatchSimulator;

  function boot() {
    var canvas = document.getElementById('watch-canvas');
    if (!canvas) return;
    if (WatchApp.instance) return;
    var sim = new WatchSimulator(canvas);
    WatchApp.instance = sim;
    global.__WATCH_SIM__ = sim;
    sim.start();
    global.addEventListener('resize', function () {
      sim.resize();
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(window);
