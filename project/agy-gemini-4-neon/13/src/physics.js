(function(MB) {
  'use strict';

  // =========================================================================
  // 1. CONSTANTS & SAFE FALLBACK DATA
  // =========================================================================
  var LOGICAL_W = 520;
  var LOGICAL_H = 480;
  var COUNTER_Y = 408;
  var COASTER_CX = 260;
  var COASTER_CY = 414;

  var FALLBACK_GLASSES = {
    highball: { id: 'highball', nameZh: '高球杯', maxVolumeMl: 300 },
    rocks: { id: 'rocks', nameZh: '古典杯', maxVolumeMl: 260 },
    coupe: { id: 'coupe', nameZh: '鸡尾酒杯', maxVolumeMl: 240 }
  };

  var FALLBACK_INGREDIENTS = {
    gin: { id: 'gin', nameZh: '金酒', shortLabel: 'GIN', rgba: [230, 244, 248, 0.32], density: 0.94, carbonated: false, pourRateMlPerSec: 38, bottleStyle: 'gin' },
    white_rum: { id: 'white_rum', nameZh: '白朗姆酒', shortLabel: 'RUM', rgba: [245, 241, 230, 0.30], density: 0.95, carbonated: false, pourRateMlPerSec: 38, bottleStyle: 'rum' },
    bourbon: { id: 'bourbon', nameZh: '波本威士忌', shortLabel: 'BOURBON', rgba: [200, 109, 28, 0.78], density: 0.95, carbonated: false, pourRateMlPerSec: 36, bottleStyle: 'bourbon' },
    tequila: { id: 'tequila', nameZh: '龙舌兰', shortLabel: 'TEQUILA', rgba: [238, 240, 216, 0.34], density: 0.95, carbonated: false, pourRateMlPerSec: 38, bottleStyle: 'tequila' },
    campari: { id: 'campari', nameZh: '金巴利', shortLabel: 'CAMPARI', rgba: [217, 30, 54, 0.84], density: 1.04, carbonated: false, pourRateMlPerSec: 34, bottleStyle: 'campari' },
    sweet_vermouth: { id: 'sweet_vermouth', nameZh: '甜味美思', shortLabel: 'VERMOUTH', rgba: [109, 20, 36, 0.88], density: 1.03, carbonated: false, pourRateMlPerSec: 34, bottleStyle: 'vermouth' },
    cointreau: { id: 'cointreau', nameZh: '君度橙皮利口酒', shortLabel: 'COINTREAU', rgba: [246, 236, 208, 0.38], density: 1.04, carbonated: false, pourRateMlPerSec: 34, bottleStyle: 'cointreau' },
    angostura_bitters: { id: 'angostura_bitters', nameZh: '安格斯图拉苦精', shortLabel: 'BITTERS', rgba: [74, 20, 12, 0.94], density: 1.02, carbonated: false, pourRateMlPerSec: 10, bottleStyle: 'bitters' },
    tonic_water: { id: 'tonic_water', nameZh: '汤力水', shortLabel: 'TONIC', rgba: [220, 243, 255, 0.34], density: 1.02, carbonated: true, pourRateMlPerSec: 55, bottleStyle: 'tonic' },
    soda_water: { id: 'soda_water', nameZh: '苏打水', shortLabel: 'SODA', rgba: [237, 248, 255, 0.26], density: 1.00, carbonated: true, pourRateMlPerSec: 55, bottleStyle: 'soda' },
    cola: { id: 'cola', nameZh: '可乐', shortLabel: 'COLA', rgba: [46, 19, 9, 0.90], density: 1.04, carbonated: true, pourRateMlPerSec: 52, bottleStyle: 'cola' },
    lime_juice: { id: 'lime_juice', nameZh: '青柠汁', shortLabel: 'LIME', rgba: [164, 214, 72, 0.72], density: 1.03, carbonated: false, pourRateMlPerSec: 28, bottleStyle: 'lime_juice' },
    simple_syrup: { id: 'simple_syrup', nameZh: '糖浆', shortLabel: 'SYRUP', rgba: [240, 223, 158, 0.48], density: 1.32, carbonated: false, pourRateMlPerSec: 22, bottleStyle: 'syrup' }
  };

  var VALID_GARNISHES = {
    lime: true,
    mint: true,
    orange_peel: true,
    cherry: true
  };

  // Exact inner cavity specifications for the 3 bar glasses
  var GLASS_SPECS = {
    highball: {
      id: 'highball',
      cx: 260,
      topY: 138,
      bottomY: 382,
      topHalfW: 66,
      bottomHalfW: 54,
      baseBottomY: 404,
      wallThickness: 5,
      rimRy: 10,
      baseRy: 11,
      defaultMaxMl: 300
    },
    rocks: {
      id: 'rocks',
      cx: 260,
      topY: 205,
      bottomY: 378,
      topHalfW: 80,
      bottomHalfW: 68,
      baseBottomY: 404,
      wallThickness: 6.5,
      rimRy: 12,
      baseRy: 13,
      defaultMaxMl: 260
    },
    coupe: {
      id: 'coupe',
      cx: 260,
      topY: 162,
      bottomY: 286,
      topHalfW: 96,
      bottomHalfW: 36,
      stemTopY: 294,
      stemBottomY: 398,
      footY: 406,
      footRx: 58,
      footRy: 11,
      wallThickness: 4,
      rimRy: 13,
      defaultMaxMl: 240
    }
  };

  // Bottle visual palette overrides for realistic tilted pour silhouette
  var BOTTLE_PALETTES = {
    gin: { body: '#274d54', highlight: '#7ed5e0', labelBg: '#f3ebd8', labelInk: '#1b363c', cap: '#c9a252', shape: 'tall' },
    rum: { body: '#3f524c', highlight: '#b8e0d2', labelBg: '#f7f1e0', labelInk: '#4a2618', cap: '#b58d42', shape: 'tall' },
    bourbon: { body: '#6b3210', highlight: '#e69845', labelBg: '#efe2c6', labelInk: '#2c170b', cap: '#402010', shape: 'decanter' },
    tequila: { body: '#3b4a42', highlight: '#c9e0b8', labelBg: '#f2e8cc', labelInk: '#2b3e2e', cap: '#a67b45', shape: 'bulb' },
    campari: { body: '#8f1224', highlight: '#ff5268', labelBg: '#faf3e4', labelInk: '#8f1224', cap: '#c92338', shape: 'tall' },
    vermouth: { body: '#3d0e16', highlight: '#b83c4e', labelBg: '#f2e4c4', labelInk: '#59121e', cap: '#b88c3e', shape: 'tall' },
    cointreau: { body: '#703d14', highlight: '#f2af63', labelBg: '#f8eed9', labelInk: '#6e2c0b', cap: '#1e1612', shape: 'decanter' },
    bitters: { body: '#3b150c', highlight: '#9c4c30', labelBg: '#f4e6c1', labelInk: '#4a180d', cap: '#d4b34a', shape: 'dasher' },
    tonic: { body: '#254c63', highlight: '#9be2ff', labelBg: '#e8f6ff', labelInk: '#163c52', cap: '#c2a04e', shape: 'mixer' },
    soda: { body: '#2c4857', highlight: '#d6f2ff', labelBg: '#eff9ff', labelInk: '#1d4459', cap: '#a8b8c2', shape: 'mixer' },
    cola: { body: '#240f08', highlight: '#8a4626', labelBg: '#a61c24', labelInk: '#fdf5e6', cap: '#b8252d', shape: 'mixer' },
    lime_juice: { body: '#496e1d', highlight: '#b5e858', labelBg: '#eef6da', labelInk: '#2f4f10', cap: '#3b5c14', shape: 'carafe' },
    syrup: { body: '#856c2c', highlight: '#f5df93', labelBg: '#fbf2d8', labelInk: '#5c4110', cap: '#b88f46', shape: 'carafe' }
  };

  // =========================================================================
  // 2. UTILITY HELPERS
  // =========================================================================
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function rgbaStr(arr, alphaScale) {
    var a = clamp((arr[3] !== undefined ? arr[3] : 1) * (alphaScale !== undefined ? alphaScale : 1), 0, 1);
    return 'rgba(' + Math.round(arr[0]) + ',' + Math.round(arr[1]) + ',' + Math.round(arr[2]) + ',' + a.toFixed(3) + ')';
  }

  function createRng(seed) {
    var s = seed >>> 0;
    return function() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function getGlassData(glassId) {
    var id = GLASS_SPECS[glassId] ? glassId : 'highball';
    var spec = GLASS_SPECS[id];
    var external = (MB.GLASSES && MB.GLASSES[id]) ? MB.GLASSES[id] : FALLBACK_GLASSES[id];
    var maxVol = (external && typeof external.maxVolumeMl === 'number' && external.maxVolumeMl > 0)
      ? external.maxVolumeMl
      : spec.defaultMaxMl;
    return {
      spec: spec,
      maxVolumeMl: maxVol,
      nameZh: (external && external.nameZh) ? external.nameZh : id
    };
  }

  function getIngredientData(ingredientId) {
    if (!ingredientId) {
      return null;
    }
    var src = (MB.INGREDIENTS && MB.INGREDIENTS[ingredientId])
      ? MB.INGREDIENTS[ingredientId]
      : FALLBACK_INGREDIENTS[ingredientId];
    if (!src) {
      return null;
    }
    return {
      id: src.id || ingredientId,
      nameZh: src.nameZh || ingredientId,
      shortLabel: src.shortLabel || String(ingredientId).toUpperCase(),
      rgba: Array.isArray(src.rgba) && src.rgba.length >= 4 ? src.rgba : [220, 220, 220, 0.5],
      density: typeof src.density === 'number' ? src.density : 1.0,
      carbonated: Boolean(src.carbonated),
      pourRateMlPerSec: typeof src.pourRateMlPerSec === 'number' && src.pourRateMlPerSec > 0 ? src.pourRateMlPerSec : 35,
      bottleStyle: src.bottleStyle || ingredientId
    };
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // =========================================================================
  // 3. BAR ENGINE CLASS
  // =========================================================================
  function BarEngine(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    this.callbacks = callbacks || {};

    this.logicalWidth = LOGICAL_W;
    this.logicalHeight = LOGICAL_H;
    this._dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1, 2);

    if (this.canvas) {
      var targetW = Math.round(LOGICAL_W * this._dpr);
      var targetH = Math.round(LOGICAL_H * this._dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    // Internal simulation & visual clocks
    this.time = 0;
    this._rafId = null;
    this._lastFrameMs = 0;
    this._rng = createRng(20260719);

    // Pre-generate deterministic bar atmosphere & decorative details
    this._initStageDecor();

    // Initialize state with default highball glass
    this.glassId = 'highball';
    this.glassSpec = GLASS_SPECS.highball;
    this.maxVolumeMl = getGlassData('highball').maxVolumeMl;

    // Visual animation states
    this._bottlePresence = 0;
    this._bottleTilt = 0;
    this._visualBottleId = null;
    this._pourSessionMl = 0;
    this._overflowFlash = 0;
    this._spillPuddleAlpha = 0;
    this._spillPuddleScale = 0;
    this._garnishPop = {};
    this._stateNotifyTimer = 0;
    this._pourSoundTimer = 0;
    this._clinkCooldown = 0;
    this._bubbleSpawnAcc = 0;

    this.reset(true);
  }

  // -------------------------------------------------------------------------
  // Stage Atmosphere Setup (Dust motes, bokeh lights, wood grain, salt grains)
  // -------------------------------------------------------------------------
  BarEngine.prototype._initStageDecor = function() {
    var rng = createRng(918273);

    // Floating warm golden dust motes inside the tungsten spotlight cone
    this._dustMotes = [];
    for (var i = 0; i < 26; i++) {
      this._dustMotes.push({
        x: 75 + rng() * 370,
        y: 18 + rng() * 370,
        r: 0.7 + rng() * 1.6,
        vx: (rng() - 0.5) * 6.5,
        vy: -2.2 - rng() * 4.5,
        phase: rng() * Math.PI * 2,
        speed: 0.8 + rng() * 1.4,
        front: i >= 18
      });
    }

    // Subtle out-of-focus back-bar jazz bottle bokeh orbs
    this._bokehOrbs = [
      { x: 64, y: 120, r: 44, color: 'rgba(218, 128, 42, 0.08)' },
      { x: 118, y: 168, r: 30, color: 'rgba(186, 46, 56, 0.065)' },
      { x: 442, y: 112, r: 48, color: 'rgba(224, 146, 54, 0.085)' },
      { x: 396, y: 178, r: 32, color: 'rgba(72, 168, 118, 0.055)' },
      { x: 82, y: 262, r: 36, color: 'rgba(235, 168, 72, 0.05)' },
      { x: 458, y: 256, r: 38, color: 'rgba(198, 74, 48, 0.06)' }
    ];

    // Subtle walnut counter wood grain paths
    this._woodGrains = [];
    for (var w = 0; w < 14; w++) {
      this._woodGrains.push({
        y: COUNTER_Y + 6 + w * 5.2 + (rng() - 0.5) * 2.5,
        amp: 1.2 + rng() * 2.4,
        freq: 0.008 + rng() * 0.014,
        phase: rng() * Math.PI * 2,
        alpha: 0.06 + rng() * 0.08,
        light: rng() > 0.55
      });
    }

    // Deterministic salt-rim crystal layout (normalized along [-1..1] angle)
    this._saltCrystals = [];
    for (var s = 0; s < 78; s++) {
      var u = -1 + (2 * s) / 77 + (rng() - 0.5) * 0.03;
      this._saltCrystals.push({
        angle: Math.asin(clamp(u, -0.995, 0.995)),
        yOff: (rng() - 0.25) * 7.5,
        size: 1.2 + rng() * 2.1,
        alpha: 0.52 + rng() * 0.44,
        rot: rng() * Math.PI
      });
    }
  };

  // -------------------------------------------------------------------------
  // Callback Helpers
  // -------------------------------------------------------------------------
  BarEngine.prototype._emitSound = function(event, payload) {
    if (this.callbacks && typeof this.callbacks.onSound === 'function') {
      this.callbacks.onSound(event, payload || {});
    }
  };

  BarEngine.prototype._emitStateChange = function() {
    if (this.callbacks && typeof this.callbacks.onStateChange === 'function') {
      this.callbacks.onStateChange(this.getDrinkState());
    }
  };

  // -------------------------------------------------------------------------
  // Glass Geometry: Exact Inner Cavity & Clipping Path
  // -------------------------------------------------------------------------
  BarEngine.prototype.getInnerHalfWidthAtY = function(y) {
    var g = this.glassSpec;
    var cy = clamp(y, g.topY, g.bottomY);
    var t = (cy - g.topY) / Math.max(1, g.bottomY - g.topY);

    if (g.id === 'coupe') {
      // Smooth curved saucer-coupe profile matching traceInnerPath exactly
      var curve = Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), 0.52);
      return g.bottomHalfW + (g.topHalfW - g.bottomHalfW) * curve;
    }

    // Tapered linear profile for highball and rocks
    return g.topHalfW + (g.bottomHalfW - g.topHalfW) * t;
  };

  BarEngine.prototype.traceInnerPath = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;

    ctx.beginPath();
    if (g.id === 'coupe') {
      var steps = 26;
      ctx.moveTo(cx - g.topHalfW, g.topY);
      for (var i = 1; i <= steps; i++) {
        var yL = g.topY + (g.bottomY - g.topY) * (i / steps);
        var hwL = this.getInnerHalfWidthAtY(yL);
        ctx.lineTo(cx - hwL, yL);
      }
      // Smooth inner saucer floor
      ctx.quadraticCurveTo(cx, g.bottomY + 4, cx + g.bottomHalfW, g.bottomY);
      for (var j = steps - 1; j >= 0; j--) {
        var yR = g.topY + (g.bottomY - g.topY) * (j / steps);
        var hwR = this.getInnerHalfWidthAtY(yR);
        ctx.lineTo(cx + hwR, yR);
      }
      ctx.closePath();
      return;
    }

    // Highball & Rocks: exact tapered inner cavity with subtly rounded interior floor
    ctx.moveTo(cx - g.topHalfW, g.topY);
    ctx.lineTo(cx - g.bottomHalfW, g.bottomY - 3);
    ctx.quadraticCurveTo(cx - g.bottomHalfW, g.bottomY + 2, cx - g.bottomHalfW + 8, g.bottomY + 2);
    ctx.lineTo(cx + g.bottomHalfW - 8, g.bottomY + 2);
    ctx.quadraticCurveTo(cx + g.bottomHalfW, g.bottomY + 2, cx + g.bottomHalfW, g.bottomY - 3);
    ctx.lineTo(cx + g.topHalfW, g.topY);
    ctx.closePath();
  };

  BarEngine.prototype.getSurfaceY = function() {
    var g = this.glassSpec;
    var fillRatio = this.maxVolumeMl > 0 ? clamp(this.totalVolumeMl / this.maxVolumeMl, 0, 1) : 0;
    // Leave strict 10px rim safety margin so wave crests NEVER exceed topY - 2
    return g.bottomY - fillRatio * (g.bottomY - g.topY - 10);
  };

  BarEngine.prototype._getWaveOffsetAt = function(x) {
    if (this.totalVolumeMl <= 0.5) {
      return 0;
    }
    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    var halfW = Math.max(12, this.getInnerHalfWidthAtY(surfY));
    var u = clamp((x - g.cx) / halfW, -1.2, 1.2);
    var fillFactor = clamp(this.totalVolumeMl / 12, 0, 1);
    var amp = Math.min(6.2, (0.75 + this.waveEnergy * 4.8) * fillFactor);
    var w =
      0.56 * Math.sin(u * 2.8 + this._wavePhase1) +
      0.29 * Math.sin(u * 5.4 - this._wavePhase2) +
      0.15 * Math.sin(u * 8.6 + this._wavePhase3);
    var slosh = this._sloshTilt * u * 3.8 * fillFactor;
    return clamp(amp * w + slosh, -7.2, 7.2);
  };

  // -------------------------------------------------------------------------
  // Public State Control Methods
  // -------------------------------------------------------------------------
  BarEngine.prototype.setGlass = function(glassId) {
    var info = getGlassData(glassId);
    this.glassId = info.spec.id;
    this.glassSpec = info.spec;
    this.maxVolumeMl = info.maxVolumeMl;
    this.reset(false);
    this._emitSound('glass_change', { glassId: this.glassId });
  };

  BarEngine.prototype.reset = function(silent) {
    this.pours = {};
    this.layers = [];
    this.totalVolumeMl = 0;

    this.iceType = 'none';
    this.iceBodies = [];
    this.garnishes = [];
    this.saltRim = false;

    this.stirred = false;
    this.shaken = false;
    this.mixingProgress = 0;

    this.overflowed = false;
    this.overflowCount = 0;

    this.pouringIngredientId = null;
    this._pourSessionMl = 0;
    this._bottlePresence = 0;
    this._bottleTilt = 0;
    this._visualBottleId = null;

    this.animMode = 'idle';
    this.animTime = 0;
    this.animDuration = 0;
    this._mixStart = 0;

    this.waveEnergy = 0;
    this._wavePhase1 = 0;
    this._wavePhase2 = 1.3;
    this._wavePhase3 = 2.7;
    this._sloshTilt = 0;
    this.foamThickness = 0;

    this.bubbles = [];
    this.fizzSparkles = [];
    this.splashDroplets = [];
    this.spillDroplets = [];
    this.ripples = [];
    this.frostSparkles = [];

    this._overflowFlash = 0;
    this._spillPuddleAlpha = 0;
    this._spillPuddleScale = 0;
    this._garnishPop = {};
    this._bubbleSpawnAcc = 0;
    this._stateNotifyTimer = 0;
    this._pourSoundTimer = 0;
    this._clinkCooldown = 0;

    if (!silent) {
      this._emitStateChange();
    }
  };

  BarEngine.prototype._triggerOverflowEvent = function(ingredient) {
    this.overflowed = true;
    this.overflowCount += 1;
    this._overflowFlash = 1.0;
    this._spillPuddleAlpha = Math.min(1, this._spillPuddleAlpha + 0.55);
    this._spillPuddleScale = Math.min(1, Math.max(this._spillPuddleScale, 0.45) + 0.25);
    this.waveEnergy = Math.min(1.15, this.waveEnergy + 0.45);

    this._spawnRimSpillDroplets(ingredient);

    var payload = {
      totalVolumeMl: this.totalVolumeMl,
      maxVolumeMl: this.maxVolumeMl,
      overflowCount: this.overflowCount
    };
    if (this.callbacks && typeof this.callbacks.onOverflow === 'function') {
      this.callbacks.onOverflow(payload);
    }
    this._emitSound('overflow', payload);
  };

  BarEngine.prototype.startPour = function(ingredientId) {
    var ing = getIngredientData(ingredientId);
    if (!ing) {
      return false;
    }

    // If shaking, wait until shaker uncaps
    if (this.animMode === 'shake') {
      return false;
    }

    // Gracefully conclude stir if user immediately begins pouring
    if (this.animMode === 'stir') {
      this.animMode = 'idle';
      this.animTime = 0;
    }

    this._visualBottleId = ing.id;

    // Immediate full-glass overflow guard (no liquid added!)
    if (this.totalVolumeMl >= this.maxVolumeMl - 0.01) {
      this.pouringIngredientId = null;
      this._pourSessionMl = 0;
      this._bottlePresence = Math.max(this._bottlePresence, 0.85);
      this._bottleTilt = Math.max(this._bottleTilt, 0.75);
      this._triggerOverflowEvent(ing);
      this._emitStateChange();
      return false;
    }

    if (this.pouringIngredientId === ing.id) {
      return true;
    }

    this.pouringIngredientId = ing.id;
    this._pourSessionMl = 0;
    this._pourSoundTimer = 0;

    var fillRatio = this.maxVolumeMl > 0 ? clamp(this.totalVolumeMl / this.maxVolumeMl, 0, 1) : 0;
    this._emitSound('pour_start', {
      ingredientId: ing.id,
      fillRatio: fillRatio,
      carbonated: ing.carbonated
    });
    this._emitStateChange();
    return true;
  };

  BarEngine.prototype.stopPour = function() {
    if (!this.pouringIngredientId) {
      return;
    }
    var prevId = this.pouringIngredientId;
    this.pouringIngredientId = null;
    this._emitSound('pour_stop', { ingredientId: prevId });
    this._emitStateChange();
  };

  BarEngine.prototype.setIce = function(iceType) {
    var normalized = (iceType === 'cube' || iceType === 'large_cube' || iceType === 'crushed')
      ? iceType
      : 'none';

    this.iceType = normalized;
    this.iceBodies = [];

    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    var hasLiquid = this.totalVolumeMl > 5;
    var rng = this._rng;

    if (normalized === 'cube') {
      var count = 5;
      for (var i = 0; i < count; i++) {
        var size = 24 + rng() * 4;
        var half = size * 0.5;
        var baseY = hasLiquid
          ? clamp(surfY + half * 0.5 + (i % 2) * 14, g.topY + half + 1, g.bottomY - half - 1)
          : clamp(g.bottomY - half - 2 - Math.floor(i / 2) * (size * 0.85), g.topY + half + 1, g.bottomY - half - 1);
        var maxDx = Math.max(0, this.getInnerHalfWidthAtY(baseY) - half - 2);
        var spread = (i - (count - 1) * 0.5) / Math.max(1, (count - 1) * 0.5);
        var x = g.cx + spread * maxDx * 0.82 + (rng() - 0.5) * 6;
        this.iceBodies.push({
          kind: 'cube',
          x: clamp(x, g.cx - maxDx, g.cx + maxDx),
          y: baseY,
          vx: (rng() - 0.5) * 18,
          vy: hasLiquid ? 48 + rng() * 24 : 18 + rng() * 14,
          size: size,
          radius: size * 0.5,
          angle: (rng() - 0.5) * 0.6,
          angVel: (rng() - 0.5) * 1.4,
          mass: 1.0,
          glintPhase: rng() * Math.PI * 2
        });
      }
    } else if (normalized === 'large_cube') {
      var kingSize = Math.min(54, g.bottomHalfW * 1.52);
      var kHalf = kingSize * 0.5;
      var kY = hasLiquid
        ? clamp(surfY + kHalf * 0.65, g.topY + kHalf + 1, g.bottomY - kHalf - 1)
        : clamp(g.bottomY - kHalf - 2, g.topY + kHalf + 1, g.bottomY - kHalf - 1);
      this.iceBodies.push({
        kind: 'large_cube',
        x: g.cx,
        y: kY,
        vx: 0,
        vy: hasLiquid ? 55 : 22,
        size: kingSize,
        radius: kingSize * 0.5,
        angle: (rng() - 0.5) * 0.14,
        angVel: (rng() - 0.5) * 0.45,
        mass: 3.8,
        glintPhase: rng() * Math.PI * 2
      });
    } else if (normalized === 'crushed') {
      var shardCount = 26;
      var liquidSpan = Math.max(24, g.bottomY - surfY);
      for (var c = 0; c < shardCount; c++) {
        var sSize = 10 + rng() * 5;
        var sHalf = sSize * 0.5;
        var targetY;
        if (hasLiquid) {
          // Clump buoyantly across upper 55% of liquid
          targetY = surfY + sHalf + 1 + rng() * Math.min(liquidSpan * 0.55, 86);
        } else {
          targetY = g.bottomY - sHalf - 2 - rng() * Math.min(58, (g.bottomY - g.topY) * 0.45);
        }
        targetY = clamp(targetY, g.topY + sHalf + 1, g.bottomY - sHalf - 1);
        var sMaxDx = Math.max(0, this.getInnerHalfWidthAtY(targetY) - sHalf - 1.5);
        var sx = g.cx + (rng() * 2 - 1) * sMaxDx * 0.92;

        // Precompute faceted crystal polygon vertices (5 or 6 sides)
        var verts = [];
        var sides = rng() > 0.45 ? 5 : 6;
        for (var v = 0; v < sides; v++) {
          var theta = (v / sides) * Math.PI * 2 + (rng() - 0.5) * 0.35;
          var rad = sHalf * (0.76 + rng() * 0.24);
          verts.push({ x: Math.cos(theta) * rad, y: Math.sin(theta) * rad });
        }

        this.iceBodies.push({
          kind: 'crushed',
          x: clamp(sx, g.cx - sMaxDx, g.cx + sMaxDx),
          y: targetY,
          vx: (rng() - 0.5) * 24,
          vy: hasLiquid ? 26 + rng() * 22 : 12 + rng() * 16,
          size: sSize,
          radius: sSize * 0.5,
          angle: rng() * Math.PI * 2,
          angVel: (rng() - 0.5) * 2.2,
          mass: 0.28,
          verts: verts,
          glintPhase: rng() * Math.PI * 2
        });
      }
    }

    // Resolve any initial overlaps & enforce strict glass bounds immediately
    this._solveIceCollisions(0.016, true);
    this._clampAllIceBodies();

    if (normalized !== 'none') {
      if (hasLiquid) {
        this.waveEnergy = Math.min(1.0, this.waveEnergy + (normalized === 'large_cube' ? 0.55 : 0.38));
      }
      this._emitSound('ice_clink', { intensity: normalized === 'large_cube' ? 0.9 : 0.65 });
    }
    this._emitStateChange();
  };

  BarEngine.prototype.toggleGarnish = function(garnishId) {
    if (!VALID_GARNISHES[garnishId]) {
      return false;
    }
    var idx = this.garnishes.indexOf(garnishId);
    var added;
    if (idx !== -1) {
      this.garnishes.splice(idx, 1);
      added = false;
    } else {
      this.garnishes.push(garnishId);
      this._garnishPop[garnishId] = 1.0;
      added = true;
      if (this.totalVolumeMl > 5) {
        this.waveEnergy = Math.min(1.0, this.waveEnergy + 0.14);
      }
    }
    this._emitSound('garnish', { garnishId: garnishId, added: added });
    this._emitStateChange();
    return added;
  };

  BarEngine.prototype.toggleSaltRim = function() {
    this.saltRim = !this.saltRim;
    this._emitSound('salt_rim', { enabled: this.saltRim });
    this._emitStateChange();
    return this.saltRim;
  };

  BarEngine.prototype.triggerStir = function() {
    if (this.animMode !== 'idle') {
      return false;
    }
    if (this.pouringIngredientId) {
      this.stopPour();
    }
    this.animMode = 'stir';
    this.animTime = 0;
    this.animDuration = 1.5;
    this._mixStart = this.mixingProgress;
    this._emitSound('stir', { duration: this.animDuration });
    return true;
  };

  BarEngine.prototype.triggerShake = function() {
    if (this.animMode !== 'idle') {
      return false;
    }
    if (this.pouringIngredientId) {
      this.stopPour();
    }
    this.animMode = 'shake';
    this.animTime = 0;
    this.animDuration = 1.6;
    this._mixStart = this.mixingProgress;
    this._emitSound('shake', { duration: this.animDuration });
    return true;
  };

  // -------------------------------------------------------------------------
  // State & Debug Getters
  // -------------------------------------------------------------------------
  BarEngine.prototype.getDrinkState = function() {
    var poursCopy = {};
    var keys = Object.keys(this.pours);
    for (var i = 0; i < keys.length; i++) {
      poursCopy[keys[i]] = this.pours[keys[i]];
    }
    return {
      glassId: this.glassId,
      pours: poursCopy,
      totalVolumeMl: this.totalVolumeMl,
      maxVolumeMl: this.maxVolumeMl,
      iceType: this.iceType,
      iceCount: this.iceBodies.length,
      garnishes: this.garnishes.slice(),
      saltRim: this.saltRim,
      stirred: this.stirred,
      shaken: this.shaken,
      mixingProgress: this.mixingProgress,
      overflowed: this.overflowed,
      overflowCount: this.overflowCount
    };
  };

  BarEngine.prototype._checkAllIceInsideBounds = function() {
    var g = this.glassSpec;
    for (var i = 0; i < this.iceBodies.length; i++) {
      var b = this.iceBodies[i];
      var half = b.size * 0.5;
      if (b.y < g.topY + half - 0.01 || b.y > g.bottomY - half + 0.01) {
        return false;
      }
      var maxDx = this.getInnerHalfWidthAtY(b.y) - half;
      if (Math.abs(b.x - g.cx) > maxDx + 0.01) {
        return false;
      }
    }
    return true;
  };

  BarEngine.prototype._checkAllBubblesInsideBounds = function() {
    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    for (var i = 0; i < this.bubbles.length; i++) {
      var b = this.bubbles[i];
      if (b.y < surfY + 2 || b.y > g.bottomY - 2) {
        return false;
      }
      var maxDx = this.getInnerHalfWidthAtY(b.y) - 3;
      if (Math.abs(b.x - g.cx) > maxDx + 0.01) {
        return false;
      }
    }
    return true;
  };

  BarEngine.prototype.getDebugMetrics = function() {
    var g = this.glassSpec;
    return {
      activePourId: this.pouringIngredientId,
      streamActive: Boolean(this.pouringIngredientId),
      bubbleCount: this.bubbles.length,
      iceBodiesCount: this.iceBodies.length,
      allIceInsideBounds: this._checkAllIceInsideBounds(),
      allBubblesInsideBounds: this._checkAllBubblesInsideBounds(),
      surfaceY: this.getSurfaceY(),
      glassTopY: g.topY,
      glassBottomY: g.bottomY,
      waveEnergy: this.waveEnergy,
      animMode: this.animMode,
      mixingProgress: this.mixingProgress
    };
  };

  // -------------------------------------------------------------------------
  // Simulation Loop Controls
  // -------------------------------------------------------------------------
  BarEngine.prototype.start = function() {
    if (this._rafId !== null) {
      return;
    }
    var self = this;
    this._lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    function tick(nowMs) {
      self._rafId = requestAnimationFrame(tick);
      var dt = (nowMs - self._lastFrameMs) / 1000;
      self._lastFrameMs = nowMs;
      if (!isFinite(dt) || dt < 0) {
        dt = 0.016;
      }
      self.step(dt);
      self.render();
    }
    this._rafId = requestAnimationFrame(tick);
  };

  BarEngine.prototype.stop = function() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  };

  BarEngine.prototype.advance = function(totalSeconds, stepSize) {
    var stepDt = (typeof stepSize === 'number' && stepSize > 0) ? Math.min(stepSize, 0.05) : 0.016;
    var remaining = Math.max(0, Number(totalSeconds) || 0);
    while (remaining > 1e-6) {
      var dt = remaining >= stepDt ? stepDt : remaining;
      this.step(dt);
      remaining -= dt;
    }
    this._emitStateChange();
  };

  // -------------------------------------------------------------------------
  // Physics Simulation Step (Deterministic, clamped dt <= 0.05)
  // -------------------------------------------------------------------------
  BarEngine.prototype.step = function(rawDt) {
    var dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (dt <= 0) {
      return;
    }

    this.time += dt;
    if (this._clinkCooldown > 0) {
      this._clinkCooldown = Math.max(0, this._clinkCooldown - dt);
    }
    if (this._overflowFlash > 0) {
      this._overflowFlash = Math.max(0, this._overflowFlash - dt * 0.45);
    }

    // Decay garnish drop pop animations
    var gPopKeys = Object.keys(this._garnishPop);
    for (var gp = 0; gp < gPopKeys.length; gp++) {
      var gk = gPopKeys[gp];
      this._garnishPop[gk] = Math.max(0, this._garnishPop[gk] - dt * 3.4);
    }

    // 1. Update Dust Motes
    this._updateDustMotes(dt);

    // 2. Update Bottle Presence & Pouring Physics
    this._updatePouring(dt);

    // 3. Update Stir / Shake Animations
    this._updateAnimations(dt);

    // 4. Update Wave Harmonics & Foam
    this._wavePhase1 += dt * (4.2 + this.waveEnergy * 4.4);
    this._wavePhase2 += dt * (6.8 + this.waveEnergy * 5.2);
    this._wavePhase3 += dt * (10.5 + this.waveEnergy * 6.0);
    this.waveEnergy *= Math.exp(-2.1 * dt);
    this._sloshTilt *= Math.exp(-4.5 * dt);
    if (this.foamThickness > 0 && this.animMode !== 'shake') {
      this.foamThickness = Math.max(0, this.foamThickness - dt * 0.008);
    }

    // 5. Update Carbonation Bubbles & Fizz Sparkles
    this._updateCarbonation(dt);

    // 6. Update Buoyant Colliding Ice Bodies
    this._updateIcePhysics(dt);

    // 7. Update Ripples, Splash Droplets, Rim-Spill Droplets & Frost Sparkles
    this._updateParticles(dt);
  };

  BarEngine.prototype._updateDustMotes = function(dt) {
    for (var i = 0; i < this._dustMotes.length; i++) {
      var m = this._dustMotes[i];
      m.x += (m.vx + Math.sin(this.time * m.speed + m.phase) * 3.2) * dt;
      m.y += m.vy * dt;
      if (m.y < 10) {
        m.y = 388;
        m.x = 90 + ((m.x * 1.37) % 340);
      }
      if (m.x < 55) m.x = 465;
      if (m.x > 465) m.x = 55;
    }
  };

  BarEngine.prototype._addLiquidAmount = function(ing, amountMl) {
    if (amountMl <= 0) {
      return;
    }
    var prevTotal = this.totalVolumeMl;
    this.pours[ing.id] = (this.pours[ing.id] || 0) + amountMl;
    this.totalVolumeMl = Math.min(this.maxVolumeMl, prevTotal + amountMl);
    this._pourSessionMl += amountMl;

    // Merge into last layer if same ingredient; otherwise push new stratified layer
    if (this.layers.length > 0 && this.layers[this.layers.length - 1].id === ing.id) {
      this.layers[this.layers.length - 1].amountMl += amountMl;
    } else {
      this.layers.push({
        id: ing.id,
        amountMl: amountMl,
        rgba: ing.rgba.slice(),
        density: ing.density
      });
    }

    // Adding unmixed liquid proportionally dilutes prior mixing progress (keeps stratification vivid)
    if (this.layers.length > 1 && this.mixingProgress > 0) {
      this.mixingProgress = this.mixingProgress * (prevTotal / Math.max(0.001, this.totalVolumeMl));
    }
  };

  BarEngine.prototype._updatePouring = function(dt) {
    var pouring = Boolean(this.pouringIngredientId);

    // Animate tilted bottle silhouette smoothly in/out
    if (pouring) {
      this._bottlePresence = Math.min(1, this._bottlePresence + dt * 5.8);
      this._bottleTilt = Math.min(1, this._bottleTilt + dt * 5.4);
    } else {
      this._bottleTilt = Math.max(0, this._bottleTilt - dt * 5.2);
      if (this._bottleTilt < 0.35) {
        this._bottlePresence = Math.max(0, this._bottlePresence - dt * 4.4);
      }
      if (this._bottlePresence <= 0.001) {
        this._visualBottleId = null;
      }
      return;
    }

    var ing = getIngredientData(this.pouringIngredientId);
    if (!ing) {
      this.stopPour();
      return;
    }

    var deltaMl = ing.pourRateMlPerSec * dt;
    var prevTotal = this.totalVolumeMl;

    if (prevTotal + deltaMl >= this.maxVolumeMl) {
      // STRICT CAPACITY CLAMP: credit ONLY remaining space up to maxVolumeMl
      var remaining = Math.max(0, this.maxVolumeMl - prevTotal);
      if (remaining > 0) {
        this._addLiquidAmount(ing, remaining);
      }
      this.totalVolumeMl = this.maxVolumeMl;
      this._triggerOverflowEvent(ing);
      this.stopPour();
      return;
    }

    // Normal pour below capacity limit
    this._addLiquidAmount(ing, deltaMl);

    // Excite surface waves & impact splash
    var targetWave = ing.bottleStyle === 'bitters' ? 0.24 : 0.48;
    this.waveEnergy = Math.max(this.waveEnergy, Math.min(targetWave, this.waveEnergy + dt * 2.2));

    var hit = this._getStreamHitPoint();
    if (this._rng() < dt * 16) {
      this.ripples.push({
        x: hit.x,
        y: hit.y,
        r: 2,
        maxR: 16 + this._rng() * 14,
        alpha: 0.72,
        color: ing.rgba
      });
    }
    if (this._rng() < dt * 24) {
      this.splashDroplets.push({
        x: hit.x + (this._rng() - 0.5) * 6,
        y: hit.y - 1,
        vx: (this._rng() - 0.5) * 62,
        vy: -(38 + this._rng() * 56),
        r: 1.1 + this._rng() * 1.4,
        life: 0.32 + this._rng() * 0.2,
        maxLife: 0.52,
        color: ing.rgba
      });
    }

    // Periodic audio & UI state updates while holding
    this._pourSoundTimer += dt;
    if (this._pourSoundTimer >= 0.08) {
      this._pourSoundTimer = 0;
      this._emitSound('pour_update', {
        ingredientId: ing.id,
        fillRatio: clamp(this.totalVolumeMl / this.maxVolumeMl, 0, 1)
      });
    }

    this._stateNotifyTimer += dt;
    if (this._stateNotifyTimer >= 0.05) {
      this._stateNotifyTimer = 0;
      this._emitStateChange();
    }
  };

  BarEngine.prototype._updateAnimations = function(dt) {
    if (this.animMode === 'idle') {
      return;
    }

    this.animTime += dt;
    var p = clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1);

    if (this.animMode === 'stir') {
      var blend = smoothstep(0.10, 0.92, p);
      this.mixingProgress = Math.max(this.mixingProgress, lerp(this._mixStart, 1.0, blend));
      this.waveEnergy = Math.max(this.waveEnergy, 0.44 * Math.sin(p * Math.PI));
      this._sloshTilt = Math.sin(p * Math.PI * 7.0) * 0.45 * Math.sin(p * Math.PI);

      if (this.animTime >= this.animDuration) {
        this.animMode = 'idle';
        this.animTime = 0;
        this.mixingProgress = 1.0;
        this.stirred = true;
        if (this.callbacks && typeof this.callbacks.onActionComplete === 'function') {
          this.callbacks.onActionComplete('stir');
        }
        this._emitStateChange();
      }
    } else if (this.animMode === 'shake') {
      var shakeBlend = smoothstep(0.14, 0.90, p);
      this.mixingProgress = Math.max(this.mixingProgress, lerp(this._mixStart, 1.0, shakeBlend));
      this.waveEnergy = Math.max(this.waveEnergy, 0.88 * Math.sin(p * Math.PI));
      this._sloshTilt = Math.sin(p * Math.PI * 14.0) * 0.95 * Math.sin(p * Math.PI);

      if (this.totalVolumeMl > 10) {
        this.foamThickness = Math.max(this.foamThickness, smoothstep(0.25, 0.88, p) * 0.92);
      }

      // Emit chill frost sparkles around active shaker
      if (p > 0.16 && p < 0.84 && this._rng() < dt * 36) {
        var g = this.glassSpec;
        this.frostSparkles.push({
          x: g.cx + (this._rng() - 0.5) * 190,
          y: g.topY - 25 + (this._rng() - 0.5) * 140,
          vx: (this._rng() - 0.5) * 44,
          vy: -(12 + this._rng() * 34),
          size: 2.2 + this._rng() * 3.4,
          life: 0.42 + this._rng() * 0.35,
          maxLife: 0.77
        });
      }

      if (this.animTime >= this.animDuration) {
        this.animMode = 'idle';
        this.animTime = 0;
        this.mixingProgress = 1.0;
        this.shaken = true;
        if (this.totalVolumeMl > 10) {
          this.foamThickness = Math.max(this.foamThickness, 0.9);
        }
        // Shaking a carbonated drink destroys 80% of its bubbles immediately
        if (this._getCarbonatedRatio() > 0.05 && this.bubbles.length > 6) {
          this.bubbles.length = Math.max(2, Math.floor(this.bubbles.length * 0.2));
        }
        if (this.callbacks && typeof this.callbacks.onActionComplete === 'function') {
          this.callbacks.onActionComplete('shake');
        }
        this._emitStateChange();
      }
    }
  };

  BarEngine.prototype._getCarbonatedRatio = function() {
    if (this.totalVolumeMl <= 0.5) {
      return 0;
    }
    var carbMl = 0;
    var keys = Object.keys(this.pours);
    for (var i = 0; i < keys.length; i++) {
      var ing = getIngredientData(keys[i]);
      if (ing && ing.carbonated) {
        carbMl += this.pours[keys[i]];
      }
    }
    return clamp(carbMl / Math.max(1, this.totalVolumeMl), 0, 1);
  };

  BarEngine.prototype._updateCarbonation = function(dt) {
    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    var liquidHeight = g.bottomY - surfY;
    var carbRatio = this._getCarbonatedRatio();
    var fizzStrength = carbRatio > 0.05 ? carbRatio * (this.shaken ? 0.20 : 1.0) : 0;

    // Spawn fine effervescent rising bubbles strictly inside the liquid cavity
    if (fizzStrength > 0 && liquidHeight >= 14) {
      var fillRatio = clamp(this.totalVolumeMl / Math.max(1, this.maxVolumeMl), 0, 1);
      var maxBubbles = Math.max(3, Math.round(58 * fizzStrength * (0.48 + 0.52 * fillRatio)));
      var spawnRate = (48 * fizzStrength) * (this.pouringIngredientId ? 1.45 : 1.0);
      this._bubbleSpawnAcc += spawnRate * dt;

      while (this._bubbleSpawnAcc >= 1) {
        this._bubbleSpawnAcc -= 1;
        if (this.bubbles.length < maxBubbles) {
          var spawnMinY = surfY + 5;
          var spawnMaxY = g.bottomY - 4;
          if (spawnMaxY > spawnMinY) {
            // Bias spawn toward glass floor and lower nucleation walls
            var tFloor = Math.pow(this._rng(), 0.45);
            var by = lerp(spawnMinY, spawnMaxY, tFloor);
            var maxDx = Math.max(0, this.getInnerHalfWidthAtY(by) - 5);
            var bx = g.cx + (this._rng() * 2 - 1) * maxDx;
            var r = 1.0 + this._rng() * 2.1;
            this.bubbles.push({
              x: clamp(bx, g.cx - maxDx, g.cx + maxDx),
              y: clamp(by, spawnMinY, spawnMaxY),
              r: r,
              vy: -(24 + r * 14 + this._rng() * 14),
              wobbleAmp: 4 + this._rng() * 9,
              wobbleFreq: 2.5 + this._rng() * 3.5,
              phase: this._rng() * Math.PI * 2
            });
          }
        }
      }
    } else {
      this._bubbleSpawnAcc = 0;
    }

    // Advance bubbles & enforce strict cavity boundaries
    var minY = surfY + 4;
    var maxY = g.bottomY - 4;
    for (var i = this.bubbles.length - 1; i >= 0; i--) {
      var b = this.bubbles[i];
      b.y += b.vy * dt;
      b.x += Math.sin(this.time * b.wobbleFreq + b.phase) * b.wobbleAmp * dt;

      // Pop into tiny fizz sparkles at surface
      if (b.y <= minY || liquidHeight < 10) {
        if (liquidHeight >= 10 && this.fizzSparkles.length < 48) {
          var popMaxDx = Math.max(0, this.getInnerHalfWidthAtY(surfY) - 5);
          this.fizzSparkles.push({
            x: clamp(b.x, g.cx - popMaxDx, g.cx + popMaxDx),
            y: surfY + this._getWaveOffsetAt(b.x),
            vx: (this._rng() - 0.5) * 18,
            vy: -(12 + this._rng() * 22),
            r: 0.8 + this._rng() * 1.1,
            life: 0.22 + this._rng() * 0.16,
            maxLife: 0.38
          });
        }
        this.bubbles.splice(i, 1);
        continue;
      }

      // Strict containment inside [surfY + 4, bottomY - 4] and ±(halfW - 5)
      b.y = clamp(b.y, minY, maxY);
      var allowedDx = Math.max(0, this.getInnerHalfWidthAtY(b.y) - 5);
      b.x = clamp(b.x, g.cx - allowedDx, g.cx + allowedDx);
    }
  };

  BarEngine.prototype._updateIcePhysics = function(dt) {
    if (this.iceBodies.length === 0) {
      return;
    }

    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    var hasLiquid = this.totalVolumeMl > 5;
    var gravity = 410;
    var stirProgress = this.animMode === 'stir' ? clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1) : 0;
    var shakeProgress = this.animMode === 'shake' ? clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1) : 0;

    for (var i = 0; i < this.iceBodies.length; i++) {
      var b = this.iceBodies[i];
      var half = b.size * 0.5;
      var localSurf = surfY + this._getWaveOffsetAt(b.x);

      // Gravity
      b.vy += gravity * dt;

      if (hasLiquid) {
        // Submerged fraction [0..1]
        var submerged = clamp((b.y + half - localSurf) / Math.max(4, b.size), 0, 1);
        if (submerged > 0) {
          // Real ice density ~0.917: buoyant force exceeds gravity when >~82% submerged
          var buoyMul = b.kind === 'crushed' ? 1.55 : (b.kind === 'large_cube' ? 1.38 : 1.44);
          b.vy -= gravity * buoyMul * submerged * dt;

          // Gentle restoring pull near target floating depth so ice sits smoothly on waves
          var targetDepth = b.kind === 'crushed'
            ? localSurf + half * 0.85
            : localSurf + half * 0.55;
          if (b.y > targetDepth + 24 && b.kind === 'crushed') {
            b.vy -= 140 * dt;
          }

          // Wave slope pushes & gently rocks floating ice
          var slope = (this._getWaveOffsetAt(b.x + 5) - this._getWaveOffsetAt(b.x - 5)) / 10;
          b.vx += slope * 95 * submerged * dt;
          b.angVel += (slope * 2.2 - b.angle * 0.45) * submerged * dt;

          // Fluid hydrodynamic damping
          var drag = Math.exp(-3.4 * submerged * dt);
          b.vx *= drag;
          b.vy *= drag;
          b.angVel *= Math.exp(-3.2 * submerged * dt);
        }
      } else {
        // Air drag when glass is empty
        b.vx *= Math.exp(-1.5 * dt);
        b.angVel *= Math.exp(-2.8 * dt);
      }

      // Pouring stream gently nudges nearby ice cubes
      if (this.pouringIngredientId) {
        var hit = this._getStreamHitPoint();
        var dxH = b.x - hit.x;
        var dyH = b.y - hit.y;
        var distH = Math.sqrt(dxH * dxH + dyH * dyH);
        if (distH < b.size + 26) {
          var push = (1 - distH / (b.size + 26)) * 180 * dt;
          b.vx += (dxH >= 0 ? 1 : -1) * push;
          b.vy += push * 0.7;
          b.angVel += (dxH >= 0 ? 1 : -1) * 1.6 * dt;
        }
      }

      // Stir animation swirls ice smoothly around the glass center
      if (this.animMode === 'stir' && stirProgress > 0.12 && stirProgress < 0.88) {
        var env = Math.sin(((stirProgress - 0.12) / 0.76) * Math.PI);
        var relX = b.x - g.cx;
        var swirlTargetX = Math.cos(this.time * 9.5 + i * 1.1) * (this.getInnerHalfWidthAtY(b.y) - half) * 0.55;
        b.vx += (swirlTargetX - relX) * 5.2 * env * dt;
        b.vy += Math.sin(this.time * 7.2 + i * 1.4) * 55 * env * dt;
        b.angVel += 2.4 * env * dt;
      }

      // Shake animation tumbles ice vigorously
      if (this.animMode === 'shake' && shakeProgress > 0.14 && shakeProgress < 0.84) {
        var sEnv = Math.sin(((shakeProgress - 0.14) / 0.70) * Math.PI);
        b.vx += Math.sin(this.time * 28 + i * 1.7) * 520 * sEnv * dt;
        b.vy += Math.cos(this.time * 26 + i * 2.1) * 460 * sEnv * dt;
        b.angVel += Math.sin(this.time * 18 + i) * 7.5 * sEnv * dt;
      }

      // Integrate positions
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
    }

    // Pairwise circle-separation collisions (2 iterations for clean stacking)
    this._solveIceCollisions(dt, false);
    this._solveIceCollisions(dt, true);

    // STRICT final glass inner-cavity clamp
    this._clampAllIceBodies();
  };

  BarEngine.prototype._solveIceCollisions = function(dt, silentSound) {
    var bodies = this.iceBodies;
    var n = bodies.length;
    if (n < 2) {
      return;
    }

    var notableImpact = 0;
    for (var i = 0; i < n; i++) {
      var a = bodies[i];
      for (var j = i + 1; j < n; j++) {
        var b = bodies[j];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var distSq = dx * dx + dy * dy;
        var minDist = (a.radius + b.radius) * 0.92;
        if (distSq < minDist * minDist) {
          var dist = Math.sqrt(distSq);
          var nx, ny;
          if (dist < 1e-4) {
            nx = (i % 2 === 0 ? 1 : -1);
            ny = 0.1;
            dist = 0.01;
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          var overlap = minDist - dist;
          var invMa = 1 / a.mass;
          var invMb = 1 / b.mass;
          var invSum = invMa + invMb;

          // Separate overlap proportionally to inverse mass
          a.x -= nx * overlap * (invMa / invSum);
          a.y -= ny * overlap * (invMa / invSum);
          b.x += nx * overlap * (invMb / invSum);
          b.y += ny * overlap * (invMb / invSum);

          // Apply collision velocity impulse
          var rvx = b.vx - a.vx;
          var rvy = b.vy - a.vy;
          var velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            var restitution = 0.28;
            var impulse = -(1 + restitution) * velAlongNormal / invSum;
            a.vx -= impulse * nx * invMa;
            a.vy -= impulse * ny * invMa;
            b.vx += impulse * nx * invMb;
            b.vy += impulse * ny * invMb;

            a.angVel -= (velAlongNormal * 0.012) * (nx > 0 ? 1 : -1);
            b.angVel += (velAlongNormal * 0.012) * (nx > 0 ? 1 : -1);

            var impactSpeed = Math.abs(velAlongNormal);
            if (impactSpeed > notableImpact) {
              notableImpact = impactSpeed;
            }
          }
        }
      }
    }

    if (!silentSound && notableImpact > 34 && this._clinkCooldown <= 0) {
      this._clinkCooldown = 0.13;
      this._emitSound('ice_clink', {
        intensity: clamp(notableImpact / 150, 0.18, 0.9)
      });
    }
  };

  BarEngine.prototype._clampAllIceBodies = function() {
    var g = this.glassSpec;
    for (var i = 0; i < this.iceBodies.length; i++) {
      var b = this.iceBodies[i];
      var half = b.size * 0.5;
      var minY = g.topY + half + 1;
      var maxY = g.bottomY - half - 1;

      if (b.y < minY) {
        b.y = minY;
        if (b.vy < 0) b.vy *= -0.25;
      } else if (b.y > maxY) {
        b.y = maxY;
        if (b.vy > 0) b.vy *= -0.22;
        b.vx *= 0.88;
      }

      var maxDx = Math.max(0, this.getInnerHalfWidthAtY(b.y) - half - 1);
      if (b.x < g.cx - maxDx) {
        b.x = g.cx - maxDx;
        if (b.vx < 0) b.vx *= -0.32;
      } else if (b.x > g.cx + maxDx) {
        b.x = g.cx + maxDx;
        if (b.vx > 0) b.vx *= -0.32;
      }
    }
  };

  BarEngine.prototype._spawnRimSpillDroplets = function(ingredient) {
    var g = this.glassSpec;
    var color = ingredient ? ingredient.rgba : this._computeMixedRgba();
    var count = 16;
    for (var i = 0; i < count; i++) {
      var side = i % 2 === 0 ? 1 : -1;
      var edgeX = g.cx + side * (g.topHalfW + 1);
      var edgeY = g.topY + 4 + this._rng() * 5;
      this.spillDroplets.push({
        x: clamp(edgeX, 14, LOGICAL_W - 14),
        y: clamp(edgeY, 14, LOGICAL_H - 14),
        vx: side * (16 + this._rng() * 36),
        vy: -(18 + this._rng() * 28),
        r: 1.8 + this._rng() * 2.2,
        color: color.slice(),
        landed: false,
        life: 1.15 + this._rng() * 0.45,
        maxLife: 1.6
      });
    }
  };

  BarEngine.prototype._updateParticles = function(dt) {
    var g = this.glassSpec;
    var surfY = this.getSurfaceY();

    // Expanding surface ripples
    for (var r = this.ripples.length - 1; r >= 0; r--) {
      var rp = this.ripples[r];
      rp.r += 48 * dt;
      rp.alpha -= dt * 1.4;
      rp.y = surfY + this._getWaveOffsetAt(rp.x);
      if (rp.alpha <= 0 || rp.r >= rp.maxR) {
        this.ripples.splice(r, 1);
      }
    }

    // Fizz pop sparkles
    for (var f = this.fizzSparkles.length - 1; f >= 0; f--) {
      var sp = this.fizzSparkles[f];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 65 * dt;
      sp.life -= dt;
      if (sp.life <= 0) {
        this.fizzSparkles.splice(f, 1);
      }
    }

    // Impact splash micro-droplets inside glass
    for (var d = this.splashDroplets.length - 1; d >= 0; d--) {
      var sd = this.splashDroplets[d];
      sd.x += sd.vx * dt;
      sd.y += sd.vy * dt;
      sd.vy += 280 * dt;
      sd.life -= dt;
      var allowed = Math.max(0, this.getInnerHalfWidthAtY(clamp(sd.y, g.topY, g.bottomY)) - 3);
      sd.x = clamp(sd.x, g.cx - allowed, g.cx + allowed);
      if (sd.y < g.topY + 3) {
        sd.y = g.topY + 3;
        sd.vy = Math.abs(sd.vy) * 0.3;
      }
      if (sd.life <= 0 || sd.y > surfY + 4) {
        this.splashDroplets.splice(d, 1);
      }
    }

    // Controlled rim-spill droplets falling toward coaster (strictly clamped to canvas!)
    for (var k = this.spillDroplets.length - 1; k >= 0; k--) {
      var drop = this.spillDroplets[k];
      drop.life -= dt;
      if (!drop.landed) {
        drop.vy += 520 * dt;
        drop.x = clamp(drop.x + drop.vx * dt, 10, LOGICAL_W - 10);
        drop.y = clamp(drop.y + drop.vy * dt, 10, COASTER_CY + 10);
        if (drop.y >= COASTER_CY - 2) {
          drop.y = COASTER_CY + (this._rng() - 0.5) * 10;
          drop.landed = true;
          drop.vx = 0;
          drop.vy = 0;
          this._spillPuddleAlpha = Math.min(1, this._spillPuddleAlpha + 0.05);
          this._spillPuddleScale = Math.min(1, this._spillPuddleScale + 0.04);
        }
      }
      if (drop.life <= 0) {
        this.spillDroplets.splice(k, 1);
      }
    }

    // Shaker chill frost sparkles
    for (var fs = this.frostSparkles.length - 1; fs >= 0; fs--) {
      var fr = this.frostSparkles[fs];
      fr.x = clamp(fr.x + fr.vx * dt, 8, LOGICAL_W - 8);
      fr.y = clamp(fr.y + fr.vy * dt, 8, LOGICAL_H - 8);
      fr.life -= dt;
      if (fr.life <= 0) {
        this.frostSparkles.splice(fs, 1);
      }
    }
  };

  // -------------------------------------------------------------------------
  // Color Mixing & Stratification Computation
  // -------------------------------------------------------------------------
  BarEngine.prototype._computeMixedRgba = function() {
    if (this.layers.length === 0 || this.totalVolumeMl <= 0.001) {
      return [220, 232, 238, 0.32];
    }
    var r = 0, gr = 0, b = 0, a = 0, wSum = 0;
    for (var i = 0; i < this.layers.length; i++) {
      var lay = this.layers[i];
      var w = lay.amountMl;
      // Weight tint slightly stronger by opacity so vivid liqueurs/bitters color clear spirits realistically
      var colorW = w * (0.45 + 0.85 * lay.rgba[3]);
      r += lay.rgba[0] * colorW;
      gr += lay.rgba[1] * colorW;
      b += lay.rgba[2] * colorW;
      a += lay.rgba[3] * w;
      wSum += colorW;
    }
    var totalVol = Math.max(0.001, this.totalVolumeMl);
    var denom = Math.max(0.001, wSum);
    return [
      clamp(r / denom, 0, 255),
      clamp(gr / denom, 0, 255),
      clamp(b / denom, 0, 255),
      clamp(Math.max(0.36, a / totalVol), 0.34, 0.94)
    ];
  };

  BarEngine.prototype._buildLiquidGradient = function(ctx, surfY, bottomY) {
    var mixed = this._computeMixedRgba();
    var grad = ctx.createLinearGradient(0, surfY, 0, bottomY);

    if (this.layers.length <= 1 || this.mixingProgress >= 0.995) {
      // Unified glossy cocktail with subtle top highlight & bottom depth
      var topCol = [
        Math.min(255, mixed[0] + 22),
        Math.min(255, mixed[1] + 22),
        Math.min(255, mixed[2] + 20),
        Math.max(0.34, mixed[3] * 0.88)
      ];
      var botCol = [
        Math.max(0, mixed[0] * 0.78),
        Math.max(0, mixed[1] * 0.78),
        Math.max(0, mixed[2] * 0.80),
        Math.min(0.96, mixed[3] * 1.12)
      ];
      grad.addColorStop(0, rgbaStr(topCol));
      grad.addColorStop(0.45, rgbaStr(mixed));
      grad.addColorStop(1, rgbaStr(botCol));
      return grad;
    }

    // Aggregate by ingredient for clean density-stratified vertical bands
    var grouped = [];
    var byId = {};
    for (var i = 0; i < this.layers.length; i++) {
      var L = this.layers[i];
      if (byId[L.id]) {
        byId[L.id].amountMl += L.amountMl;
      } else {
        var entry = {
          id: L.id,
          amountMl: L.amountMl,
          rgba: L.rgba,
          density: L.density,
          order: i
        };
        byId[L.id] = entry;
        grouped.push(entry);
      }
    }

    // Lightest density at top (stop 0), heaviest density at bottom (stop 1)
    grouped.sort(function(a, b) {
      if (Math.abs(a.density - b.density) > 0.001) {
        return a.density - b.density;
      }
      return b.order - a.order;
    });

    var blend = smoothstep(0, 1, this.mixingProgress);
    var totalVol = Math.max(0.001, this.totalVolumeMl);
    var acc = 0;

    for (var k = 0; k < grouped.length; k++) {
      var band = grouped[k];
      var frac = band.amountMl / totalVol;
      var startStop = clamp(acc, 0, 1);
      var endStop = clamp(acc + frac, 0, 1);
      var midStop = (startStop + endStop) * 0.5;

      var col = [
        lerp(band.rgba[0], mixed[0], blend),
        lerp(band.rgba[1], mixed[1], blend),
        lerp(band.rgba[2], mixed[2], blend),
        clamp(Math.max(0.35, lerp(band.rgba[3], mixed[3], blend)), 0.34, 0.95)
      ];

      if (k === 0) {
        grad.addColorStop(0, rgbaStr(col));
      }
      grad.addColorStop(clamp(midStop, 0.001, 0.999), rgbaStr(col));
      if (k === grouped.length - 1) {
        var deepCol = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.84, Math.min(0.96, col[3] * 1.1)];
        grad.addColorStop(1, rgbaStr(deepCol));
      }
      acc += frac;
    }

    return grad;
  };

  BarEngine.prototype._getSpoutPosition = function() {
    var g = this.glassSpec;
    var baseX = g.cx + Math.min(34, g.topHalfW * 0.44);
    var baseY = g.topY - 46;
    var slideOut = (1 - this._bottlePresence) * 65;
    return {
      x: baseX + slideOut,
      y: baseY - slideOut * 0.55
    };
  };

  BarEngine.prototype._getStreamHitPoint = function() {
    var g = this.glassSpec;
    var sway = Math.sin(this.time * 3.4) * Math.min(6, g.topHalfW * 0.12);
    var hx = g.cx + 4 + sway;
    var surfY = this.getSurfaceY();
    var hy = surfY + this._getWaveOffsetAt(hx);
    return { x: hx, y: clamp(hy, g.topY + 6, g.bottomY) };
  };

  // =========================================================================
  // 4. MASTER CANVAS RENDERING PIPELINE
  // =========================================================================
  BarEngine.prototype.render = function() {
    if (!this.ctx) {
      return;
    }
    var ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);

    // 1. Warm Mahogany Speakeasy Backdrop & Tungsten Spotlight
    this._drawBackdrop(ctx);

    // 2. Background Dust Motes
    this._drawDustMotes(ctx, false);

    // 3. Walnut Bar Counter & Glossy Under-Glass Reflection
    this._drawBarCounter(ctx);

    // 4. Stitched Dark Leather Coaster & Spill Wet-Ring Puddle
    this._drawCoaster(ctx);

    // 5. Glass Back Silhouette, Stem/Foot & Heavy Crystal Base
    this._drawGlassBack(ctx);

    // 6. Clipped Liquid Interior: Stratified Fluid, Quinine Glow, Ice, Bubbles, Stir Spoon
    this._drawClippedInterior(ctx);

    // 7. Glass Front Crystal Highlights, Condensation, Rim & Salt Crust
    this._drawGlassFront(ctx);

    // 8. Upper Barspoon Handle (during Stir) & Rim Garnishes
    if (this.animMode === 'stir') {
      this._drawBarspoon(ctx, true);
    }
    this._drawGarnishes(ctx);

    // 9. Parabolic Pouring Stream & Animated Tilted Bottle
    this._drawPourStreamAndBottle(ctx);

    // 10. Shaker Overlay (during Shake)
    if (this.animMode === 'shake') {
      this._drawShakerOverlay(ctx);
    }

    // 11. Rim Overflow Spill Droplets & Frost Sparkles
    this._drawExternalParticles(ctx);

    // 12. Etched ML Ruler & Live Translucent Meniscus Tag
    this._drawGraduatedRuler(ctx);
    this._drawFloatingMeniscusTag(ctx);

    // 13. Foreground Ambient Dust Motes
    this._drawDustMotes(ctx, true);

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 1 & 2: Mahogany Backdrop, Bokeh, Spotlight & Dust Motes
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawBackdrop = function(ctx) {
    var W = LOGICAL_W;
    var H = COUNTER_Y;

    // Rich dark mahogany wall gradient
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#120806');
    bgGrad.addColorStop(0.42, '#21100a');
    bgGrad.addColorStop(0.82, '#190c08');
    bgGrad.addColorStop(1, '#100705');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle Art Deco fluted wood paneling lines on the back wall
    ctx.save();
    ctx.strokeStyle = 'rgba(218, 162, 92, 0.045)';
    ctx.lineWidth = 1;
    for (var x = 28; x < W; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    // Horizontal brass trim molding across the mid-wall
    ctx.strokeStyle = 'rgba(204, 152, 78, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 326);
    ctx.lineTo(W, 326);
    ctx.stroke();
    ctx.restore();

    // Soft blurred back-bar bottle bokeh lights
    for (var i = 0; i < this._bokehOrbs.length; i++) {
      var orb = this._bokehOrbs[i];
      var bGrad = ctx.createRadialGradient(orb.x, orb.y, 2, orb.x, orb.y, orb.r);
      bGrad.addColorStop(0, orb.color);
      bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm tungsten top spotlight radial cone with gentle ambient breathing
    var pulse = 0.94 + 0.06 * Math.sin(this.time * 0.7);
    ctx.save();
    var coneGrad = ctx.createRadialGradient(260, -10, 12, 260, 210, 320);
    coneGrad.addColorStop(0, 'rgba(255, 206, 128, ' + (0.28 * pulse).toFixed(3) + ')');
    coneGrad.addColorStop(0.38, 'rgba(232, 162, 78, ' + (0.14 * pulse).toFixed(3) + ')');
    coneGrad.addColorStop(0.75, 'rgba(176, 98, 38, ' + (0.045 * pulse).toFixed(3) + ')');
    coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(175, 0);
    ctx.lineTo(345, 0);
    ctx.lineTo(485, H);
    ctx.lineTo(35, H);
    ctx.closePath();
    ctx.fill();

    // Soft vignette framing the edges for cozy jazz intimacy
    var vig = ctx.createRadialGradient(260, 225, 130, 260, 235, 360);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(6, 2, 1, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  BarEngine.prototype._drawDustMotes = function(ctx, isFront) {
    ctx.save();
    for (var i = 0; i < this._dustMotes.length; i++) {
      var m = this._dustMotes[i];
      if (m.front !== isFront) {
        continue;
      }
      // Brighter inside the center tungsten beam
      var distFromBeam = Math.abs(m.x - 260) / (95 + m.y * 0.42);
      var beamFactor = clamp(1.15 - distFromBeam, 0.08, 1);
      var twinkle = 0.55 + 0.45 * Math.sin(this.time * m.speed * 1.8 + m.phase);
      var alpha = (isFront ? 0.34 : 0.24) * beamFactor * twinkle;
      ctx.fillStyle = 'rgba(255, 222, 156, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 3 & 4: Walnut Wood Counter, Reflection & Stitched Leather Coaster
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawBarCounter = function(ctx) {
    var W = LOGICAL_W;
    var H = LOGICAL_H;

    // Polished walnut wood counter surface
    var woodGrad = ctx.createLinearGradient(0, COUNTER_Y, 0, H);
    woodGrad.addColorStop(0, '#462616');
    woodGrad.addColorStop(0.18, '#361c10');
    woodGrad.addColorStop(0.62, '#241109');
    woodGrad.addColorStop(1, '#140905');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(0, COUNTER_Y, W, H - COUNTER_Y);

    // Subtle organic horizontal walnut wood grain waves
    ctx.save();
    for (var i = 0; i < this._woodGrains.length; i++) {
      var wg = this._woodGrains[i];
      ctx.strokeStyle = wg.light
        ? 'rgba(186, 118, 66, ' + wg.alpha.toFixed(3) + ')'
        : 'rgba(16, 6, 3, ' + (wg.alpha * 1.4).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 26) {
        var gy = wg.y + Math.sin(x * wg.freq + wg.phase) * wg.amp;
        if (x === 0) ctx.moveTo(x, gy);
        else ctx.lineTo(x, gy);
      }
      ctx.stroke();
    }

    // Warm tungsten spotlight sheen pooled across the polished bar top
    var poolGrad = ctx.createRadialGradient(COASTER_CX, COUNTER_Y + 14, 18, COASTER_CX, COUNTER_Y + 26, 210);
    poolGrad.addColorStop(0, 'rgba(255, 206, 130, 0.20)');
    poolGrad.addColorStop(0.55, 'rgba(218, 146, 72, 0.08)');
    poolGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = poolGrad;
    ctx.fillRect(0, COUNTER_Y, W, H - COUNTER_Y);

    // Subtle glossy liquid-tinted caustic reflection on the walnut front counter
    var reflCol = this.totalVolumeMl > 4 ? this._computeMixedRgba() : [230, 210, 175, 0.22];
    var reflGrad = ctx.createRadialGradient(COASTER_CX, COUNTER_Y + 34, 8, COASTER_CX, COUNTER_Y + 42, 86);
    reflGrad.addColorStop(0, rgbaStr(reflCol, 0.16));
    reflGrad.addColorStop(0.65, rgbaStr(reflCol, 0.05));
    reflGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = reflGrad;
    ctx.beginPath();
    ctx.ellipse(COASTER_CX, COUNTER_Y + 38, 86, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chamfered brass-kissed back edge highlight at y = 408
    var edgeGrad = ctx.createLinearGradient(0, COUNTER_Y, W, COUNTER_Y);
    edgeGrad.addColorStop(0, 'rgba(160, 100, 50, 0.08)');
    edgeGrad.addColorStop(0.5, 'rgba(255, 214, 148, 0.34)');
    edgeGrad.addColorStop(1, 'rgba(160, 100, 50, 0.08)');
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, COUNTER_Y + 0.5);
    ctx.lineTo(W, COUNTER_Y + 0.5);
    ctx.stroke();
    ctx.restore();
  };

  BarEngine.prototype._drawCoaster = function(ctx) {
    var cx = COASTER_CX;
    var cy = COASTER_CY;
    var rx = 96;
    var ry = 18;

    ctx.save();
    // Soft ambient shadow under coaster
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, rx + 5, ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Leather thickness side bevel
    ctx.fillStyle = '#1b0d07';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stitched dark saddle-leather top surface
    var leatherGrad = ctx.createRadialGradient(cx - 22, cy - 6, 8, cx, cy, rx);
    leatherGrad.addColorStop(0, '#4c2b1c');
    leatherGrad.addColorStop(0.55, '#31190f');
    leatherGrad.addColorStop(1, '#1f0f09');
    ctx.fillStyle = leatherGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle leather bevel border
    ctx.strokeStyle = 'rgba(178, 126, 74, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Saddle stitching dashed ring
    ctx.save();
    ctx.setLineDash([4.5, 4]);
    ctx.strokeStyle = 'rgba(196, 152, 94, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 8, ry - 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner debossed brass emblem ring
    ctx.strokeStyle = 'rgba(218, 174, 102, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 28, ry - 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Overflow spill wet-ring puddle on the coaster
    if (this.overflowed || this._spillPuddleAlpha > 0.01) {
      var pAlpha = Math.max(this.overflowed ? 0.72 : 0, this._spillPuddleAlpha);
      var pScale = Math.max(this.overflowed ? 0.85 : 0.4, this._spillPuddleScale);
      var mixed = this._computeMixedRgba();

      // Main glossy wet ring spreading around glass foot
      var puddleGrad = ctx.createRadialGradient(cx, cy + 1, 22 * pScale, cx, cy + 2, 106 * pScale);
      puddleGrad.addColorStop(0, rgbaStr(mixed, 0.28 * pAlpha));
      puddleGrad.addColorStop(0.55, rgbaStr(mixed, 0.44 * pAlpha));
      puddleGrad.addColorStop(0.88, 'rgba(255, 232, 196, ' + (0.26 * pAlpha).toFixed(3) + ')');
      puddleGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = puddleGrad;
      ctx.beginPath();
      ctx.ellipse(cx + 4, cy + 3, 104 * pScale, 20 * pScale, 0.02, 0, Math.PI * 2);
      ctx.fill();

      // Secondary side puddle tongue on counter
      ctx.fillStyle = rgbaStr(mixed, 0.36 * pAlpha);
      ctx.beginPath();
      ctx.ellipse(cx + 76 * pScale, cy + 8, 28 * pScale, 6.5 * pScale, 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Wet specular highlight arc
      ctx.strokeStyle = 'rgba(255, 240, 215, ' + (0.42 * pAlpha).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 3, 82 * pScale, 14.5 * pScale, 0, 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 5: Glass Back Wall, Crystal Base & Coupe Stem/Foot
  // -------------------------------------------------------------------------
  BarEngine.prototype._traceOuterGlassWall = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;
    var wt = g.wallThickness;

    ctx.beginPath();
    if (g.id === 'coupe') {
      var steps = 26;
      ctx.moveTo(cx - g.topHalfW - wt, g.topY);
      for (var i = 1; i <= steps; i++) {
        var yL = g.topY + (g.bottomY - g.topY) * (i / steps);
        var hwL = this.getInnerHalfWidthAtY(yL) + wt;
        ctx.lineTo(cx - hwL, yL);
      }
      ctx.quadraticCurveTo(cx, g.bottomY + 12, cx + g.bottomHalfW + wt, g.bottomY);
      for (var j = steps - 1; j >= 0; j--) {
        var yR = g.topY + (g.bottomY - g.topY) * (j / steps);
        var hwR = this.getInnerHalfWidthAtY(yR) + wt;
        ctx.lineTo(cx + hwR, yR);
      }
      ctx.closePath();
      return;
    }

    ctx.moveTo(cx - g.topHalfW - wt, g.topY);
    ctx.lineTo(cx - g.bottomHalfW - wt, g.baseBottomY - 5);
    ctx.quadraticCurveTo(cx - g.bottomHalfW - wt, g.baseBottomY + 4, cx - g.bottomHalfW + 8, g.baseBottomY + 5);
    ctx.lineTo(cx + g.bottomHalfW - 8, g.baseBottomY + 5);
    ctx.quadraticCurveTo(cx + g.bottomHalfW + wt, g.baseBottomY + 4, cx + g.bottomHalfW + wt, g.baseBottomY - 5);
    ctx.lineTo(cx + g.topHalfW + wt, g.topY);
    ctx.closePath();
  };

  BarEngine.prototype._drawGlassBack = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;

    ctx.save();

    // Contact shadow of glass foot on leather coaster
    var shadowRx = g.id === 'coupe' ? g.footRx + 3 : (g.bottomHalfW + g.wallThickness + 2);
    var shadowY = g.id === 'coupe' ? g.footY + 3 : g.baseBottomY + 6;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, shadowY, shadowRx, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coupe slender crystal stem & broad circular foot
    if (g.id === 'coupe') {
      // Circular crystal foot
      var footGrad = ctx.createRadialGradient(cx - 12, g.footY - 3, 4, cx, g.footY, g.footRx);
      footGrad.addColorStop(0, 'rgba(255, 250, 240, 0.34)');
      footGrad.addColorStop(0.55, 'rgba(210, 224, 232, 0.16)');
      footGrad.addColorStop(1, 'rgba(255, 245, 228, 0.28)');
      ctx.fillStyle = footGrad;
      ctx.beginPath();
      ctx.ellipse(cx, g.footY, g.footRx, g.footRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 248, 236, 0.42)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Slender flared stem
      var stemGrad = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
      stemGrad.addColorStop(0, 'rgba(255, 250, 240, 0.38)');
      stemGrad.addColorStop(0.32, 'rgba(230, 240, 246, 0.16)');
      stemGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.42)');
      stemGrad.addColorStop(1, 'rgba(180, 200, 215, 0.22)');
      ctx.fillStyle = stemGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 14, g.bottomY + 2);
      ctx.quadraticCurveTo(cx - 5, g.bottomY + 18, cx - 4.2, g.stemBottomY - 12);
      ctx.quadraticCurveTo(cx - 5, g.footY - 4, cx - 22, g.footY);
      ctx.lineTo(cx + 22, g.footY);
      ctx.quadraticCurveTo(cx + 5, g.footY - 4, cx + 4.2, g.stemBottomY - 12);
      ctx.quadraticCurveTo(cx + 5, g.bottomY + 18, cx + 14, g.bottomY + 2);
      ctx.closePath();
      ctx.fill();

      // Stem vertical specular glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 1.5, g.bottomY + 14);
      ctx.lineTo(cx - 1.5, g.stemBottomY - 8);
      ctx.stroke();
    }

    // Subtle translucent glass body silhouette behind liquid
    this._traceOuterGlassWall(ctx);
    var glassBg = ctx.createLinearGradient(cx - g.topHalfW - 8, 0, cx + g.topHalfW + 8, 0);
    glassBg.addColorStop(0, 'rgba(255, 248, 236, 0.14)');
    glassBg.addColorStop(0.22, 'rgba(220, 235, 244, 0.04)');
    glassBg.addColorStop(0.78, 'rgba(220, 235, 244, 0.04)');
    glassBg.addColorStop(1, 'rgba(255, 244, 224, 0.14)');
    ctx.fillStyle = glassBg;
    ctx.fill();

    // Thick solid crystal base for highball & rocks
    if (g.id !== 'coupe') {
      var bTop = g.bottomY;
      var bBot = g.baseBottomY;
      var bHw = g.bottomHalfW + g.wallThickness - 1;
      var baseGrad = ctx.createLinearGradient(cx - bHw, bTop, cx + bHw, bBot);
      baseGrad.addColorStop(0, 'rgba(255, 252, 244, 0.30)');
      baseGrad.addColorStop(0.28, 'rgba(205, 222, 234, 0.12)');
      baseGrad.addColorStop(0.55, 'rgba(255, 246, 230, 0.24)');
      baseGrad.addColorStop(0.82, 'rgba(180, 198, 212, 0.14)');
      baseGrad.addColorStop(1, 'rgba(255, 250, 240, 0.32)');
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.moveTo(cx - g.bottomHalfW - g.wallThickness + 0.5, bTop);
      ctx.lineTo(cx - bHw, bBot - 4);
      ctx.quadraticCurveTo(cx, bBot + 10, cx + bHw, bBot - 4);
      ctx.lineTo(cx + g.bottomHalfW + g.wallThickness - 0.5, bTop);
      ctx.quadraticCurveTo(cx, bTop + 7, cx - g.bottomHalfW - g.wallThickness + 0.5, bTop);
      ctx.closePath();
      ctx.fill();

      // Refracted liquid tint inside the thick crystal base
      if (this.totalVolumeMl > 4) {
        var mix = this._computeMixedRgba();
        ctx.fillStyle = rgbaStr(mix, 0.28);
        ctx.beginPath();
        ctx.ellipse(cx, (bTop + bBot) * 0.5 + 1, g.bottomHalfW * 0.88, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner crystal floor ellipse reflection
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, bTop + 1, g.bottomHalfW - 2, 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Bottom beveled crystal rim
      ctx.strokeStyle = 'rgba(255, 248, 234, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, bBot - 1, bHw - 1, g.baseRy * 0.65, 0, 0.08, Math.PI - 0.08);
      ctx.stroke();
    }

    // Back half of top rim ellipse
    ctx.strokeStyle = 'rgba(255, 248, 234, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, g.topY, g.topHalfW + g.wallThickness * 0.5, g.rimRy, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 6: Clipped Liquid, Quinine Glow, Ice, Bubbles, Foam & Submerged Spoon
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawClippedInterior = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;
    var surfY = this.getSurfaceY();

    ctx.save();
    this.traceInnerPath(ctx);
    ctx.clip();

    // Draw ice resting in empty glass if no liquid yet
    if (this.totalVolumeMl <= 0.5) {
      this._drawIceBodies(ctx);
      if (this.animMode === 'stir') {
        this._drawBarspoon(ctx, false);
      }
      ctx.restore();
      return;
    }

    // 1. Stratified-to-Mixed Fluid Body with Multi-Harmonic Wave Surface
    var spanLeft = cx - g.topHalfW - 12;
    var spanRight = cx + g.topHalfW + 12;
    var waveSteps = 36;

    ctx.beginPath();
    for (var s = 0; s <= waveSteps; s++) {
      var wx = spanLeft + (spanRight - spanLeft) * (s / waveSteps);
      var wy = surfY + this._getWaveOffsetAt(wx);
      if (s === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.lineTo(spanRight, g.bottomY + 10);
    ctx.lineTo(spanLeft, g.bottomY + 10);
    ctx.closePath();

    ctx.fillStyle = this._buildLiquidGradient(ctx, surfY, g.bottomY);
    ctx.fill();

    // 2. Warm Internal Glass-Core Transmission Glow (backlit speakeasy jewel effect)
    var mixed = this._computeMixedRgba();
    var coreY = lerp(surfY, g.bottomY, 0.48);
    var coreR = Math.max(24, (g.bottomY - surfY) * 0.55);
    var glowGrad = ctx.createRadialGradient(cx, coreY, 4, cx, coreY, coreR);
    glowGrad.addColorStop(0, 'rgba(' + Math.min(255, Math.round(mixed[0] + 65)) + ',' + Math.min(255, Math.round(mixed[1] + 55)) + ',' + Math.min(255, Math.round(mixed[2] + 35)) + ',0.20)');
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(spanLeft, surfY - 8, spanRight - spanLeft, g.bottomY - surfY + 16);

    // 3. Luminous Blue-Silver Quinine Sheen when Tonic Water is present!
    var tonicMl = this.pours.tonic_water || 0;
    if (tonicMl > 3) {
      var tonicRatio = clamp(tonicMl / Math.max(1, this.totalVolumeMl), 0, 1);
      var qGrad = ctx.createRadialGradient(cx, surfY + 14, 6, cx, surfY + 34, g.topHalfW * 1.15);
      qGrad.addColorStop(0, 'rgba(176, 236, 255, ' + (0.28 * tonicRatio).toFixed(3) + ')');
      qGrad.addColorStop(0.55, 'rgba(130, 214, 255, ' + (0.14 * tonicRatio).toFixed(3) + ')');
      qGrad.addColorStop(1, 'rgba(110, 196, 255, 0)');
      ctx.fillStyle = qGrad;
      ctx.fillRect(spanLeft, surfY - 6, spanRight - spanLeft, g.bottomY - surfY + 12);
    }

    // 4. Subtle Stir Vortex Swirl Lines
    if (this.animMode === 'stir') {
      this._drawStirVortex(ctx, surfY);
    }

    // 5. Buoyant Colliding Ice Bodies
    this._drawIceBodies(ctx);

    // 6. Submerged Barspoon Bowl & Lower Shaft (during Stir)
    if (this.animMode === 'stir') {
      this._drawBarspoon(ctx, false);
    }

    // 7. Rising Carbonation Bubbles
    this._drawBubbles(ctx);

    // 8. 3D Liquid Surface Meniscus & Aerated Shake Froth Collar
    this._drawSurfaceMeniscusAndFoam(ctx, surfY, mixed);

    // 9. Surface Impact Ripples, Splash Droplets & Fizz Pop Sparkles
    this._drawInteriorParticles(ctx);

    // Subtle curved edge shading inside glass walls for cylindrical depth
    var sideShade = ctx.createLinearGradient(cx - g.topHalfW, 0, cx + g.topHalfW, 0);
    sideShade.addColorStop(0, 'rgba(10, 4, 2, 0.26)');
    sideShade.addColorStop(0.14, 'rgba(0, 0, 0, 0)');
    sideShade.addColorStop(0.86, 'rgba(0, 0, 0, 0)');
    sideShade.addColorStop(1, 'rgba(10, 4, 2, 0.24)');
    ctx.fillStyle = sideShade;
    ctx.fillRect(spanLeft, g.topY, spanRight - spanLeft, g.bottomY - g.topY + 6);

    ctx.restore();
  };

  BarEngine.prototype._drawStirVortex = function(ctx, surfY) {
    var g = this.glassSpec;
    var p = clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1);
    var alpha = Math.sin(p * Math.PI) * 0.34;
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 245, 224, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    for (var k = 0; k < 3; k++) {
      var y = lerp(surfY + 16, g.bottomY - 18, (k + 0.5) / 3);
      var hw = this.getInnerHalfWidthAtY(y) * 0.65;
      var phase = this.time * 10 + k * 2.1;
      ctx.beginPath();
      ctx.ellipse(g.cx, y, hw, 5.5, 0, phase, phase + Math.PI * 1.15);
      ctx.stroke();
    }
    ctx.restore();
  };

  BarEngine.prototype._drawIceBodies = function(ctx) {
    if (this.iceBodies.length === 0) {
      return;
    }

    ctx.save();
    for (var i = 0; i < this.iceBodies.length; i++) {
      var b = this.iceBodies[i];
      var half = b.size * 0.5;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);

      if (b.kind === 'crushed' && b.verts) {
        // Faceted shimmering crushed ice shard
        ctx.beginPath();
        for (var v = 0; v < b.verts.length; v++) {
          if (v === 0) ctx.moveTo(b.verts[v].x, b.verts[v].y);
          else ctx.lineTo(b.verts[v].x, b.verts[v].y);
        }
        ctx.closePath();

        var sGrad = ctx.createLinearGradient(-half, -half, half, half);
        sGrad.addColorStop(0, 'rgba(248, 253, 255, 0.62)');
        sGrad.addColorStop(0.5, 'rgba(210, 238, 252, 0.34)');
        sGrad.addColorStop(1, 'rgba(170, 212, 235, 0.24)');
        ctx.fillStyle = sGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Inner crystal facet line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(b.verts[0].x * 0.5, b.verts[0].y * 0.5);
        ctx.lineTo(b.verts[2].x * 0.6, b.verts[2].y * 0.6);
        ctx.stroke();
      } else {
        // Beveled translucent ice cube or carved king crystal block
        var corner = b.kind === 'large_cube' ? 8 : 5;
        traceRoundedRect(ctx, -half, -half, b.size, b.size, corner);

        var cGrad = ctx.createLinearGradient(-half, -half, half, half);
        cGrad.addColorStop(0, 'rgba(252, 255, 255, 0.48)');
        cGrad.addColorStop(0.45, 'rgba(218, 242, 255, 0.26)');
        cGrad.addColorStop(1, 'rgba(162, 208, 232, 0.18)');
        ctx.fillStyle = cGrad;
        ctx.fill();

        // Crisp frost-beveled edge highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
        ctx.lineWidth = b.kind === 'large_cube' ? 1.5 : 1.1;
        ctx.stroke();

        // Inner beveled crystal prism frame
        var inset = b.kind === 'large_cube' ? 7 : 4.2;
        traceRoundedRect(ctx, -half + inset, -half + inset, b.size - inset * 2, b.size - inset * 2, corner * 0.55);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Top-left diagonal prism sheen
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(-half + 3, -half + corner);
        ctx.lineTo(-half + corner + 6, -half + 3);
        ctx.lineTo(-half + corner + 12, -half + 3);
        ctx.lineTo(-half + 3, -half + corner + 6);
        ctx.closePath();
        ctx.fill();

        // Extra hand-carved crystal refraction detail for king ice block
        if (b.kind === 'large_cube') {
          ctx.strokeStyle = 'rgba(240, 250, 255, 0.24)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-half + inset, -half + inset);
          ctx.lineTo(-half + 2, -half + 2);
          ctx.moveTo(half - inset, -half + inset);
          ctx.lineTo(half - 2, -half + 2);
          ctx.moveTo(-half + inset, half - inset);
          ctx.lineTo(-half + 2, half - 2);
          ctx.moveTo(half - inset, half - inset);
          ctx.lineTo(half - 2, half - 2);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  };

  BarEngine.prototype._drawBubbles = function(ctx) {
    if (this.bubbles.length === 0) {
      return;
    }
    ctx.save();
    for (var i = 0; i < this.bubbles.length; i++) {
      var b = this.bubbles[i];
      ctx.fillStyle = 'rgba(235, 249, 255, 0.24)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Tiny bright bubble glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.45, b.r * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  BarEngine.prototype._drawSurfaceMeniscusAndFoam = function(ctx, surfY, mixed) {
    var g = this.glassSpec;
    var cx = g.cx;
    var hw = this.getInnerHalfWidthAtY(surfY);
    var rimRy = Math.max(4, g.rimRy * (hw / g.topHalfW) * 0.75);

    ctx.save();
    // 3D elliptical top liquid surface plane
    var menGrad = ctx.createRadialGradient(cx - hw * 0.2, surfY - 1, 2, cx, surfY, hw);
    menGrad.addColorStop(0, 'rgba(' + Math.min(255, Math.round(mixed[0] + 62)) + ',' + Math.min(255, Math.round(mixed[1] + 62)) + ',' + Math.min(255, Math.round(mixed[2] + 55)) + ',0.55)');
    menGrad.addColorStop(0.75, rgbaStr(mixed, 0.42));
    menGrad.addColorStop(1, 'rgba(255, 250, 240, 0.48)');
    ctx.fillStyle = menGrad;
    ctx.beginPath();
    ctx.ellipse(cx, surfY + this._getWaveOffsetAt(cx) * 0.5, hw + 1, rimRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Aerated frothy shaken top sheen
    if (this.foamThickness > 0.03) {
      var fAlpha = clamp(this.foamThickness, 0, 1);
      var foamH = 4 + fAlpha * 5.5;
      var steps = 28;
      var leftX = cx - hw - 4;
      var rightX = cx + hw + 4;

      ctx.beginPath();
      for (var i = 0; i <= steps; i++) {
        var fx = leftX + (rightX - leftX) * (i / steps);
        var fy = surfY + this._getWaveOffsetAt(fx) - 2.5;
        if (i === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      for (var j = steps; j >= 0; j--) {
        var bx = leftX + (rightX - leftX) * (j / steps);
        var by = surfY + this._getWaveOffsetAt(bx) + foamH;
        ctx.lineTo(bx, by);
      }
      ctx.closePath();

      var foamGrad = ctx.createLinearGradient(0, surfY - 3, 0, surfY + foamH + 2);
      foamGrad.addColorStop(0, 'rgba(255, 252, 244, ' + (0.76 * fAlpha).toFixed(3) + ')');
      foamGrad.addColorStop(0.55, 'rgba(250, 242, 224, ' + (0.48 * fAlpha).toFixed(3) + ')');
      foamGrad.addColorStop(1, 'rgba(250, 242, 224, 0)');
      ctx.fillStyle = foamGrad;
      ctx.fill();

      // Micro-bubbles along froth collar
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.65 * fAlpha).toFixed(3) + ')';
      for (var m = 0; m < 14; m++) {
        var mx = cx + ((m / 13) * 2 - 1) * (hw - 6);
        var my = surfY + this._getWaveOffsetAt(mx) + Math.sin(m * 2.7) * 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 1.0 + (m % 3) * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp luminous meniscus highlight wave ribbon
    var ribbonSteps = 28;
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.56)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (var k = 0; k <= ribbonSteps; k++) {
      var rx = (cx - hw) + (hw * 2) * (k / ribbonSteps);
      var ry = surfY + this._getWaveOffsetAt(rx) + Math.sin((k / ribbonSteps) * Math.PI) * rimRy * 0.45;
      if (k === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
    ctx.restore();
  };

  BarEngine.prototype._drawInteriorParticles = function(ctx) {
    ctx.save();
    // Ripples
    for (var i = 0; i < this.ripples.length; i++) {
      var rp = this.ripples[i];
      ctx.strokeStyle = 'rgba(255, 250, 238, ' + clamp(rp.alpha, 0, 1).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Impact splash droplets
    for (var d = 0; d < this.splashDroplets.length; d++) {
      var sd = this.splashDroplets[d];
      var da = clamp(sd.life / sd.maxLife, 0, 1);
      ctx.fillStyle = rgbaStr(sd.color, 0.85 * da);
      ctx.beginPath();
      ctx.arc(sd.x, sd.y, sd.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fizz pop sparkles
    for (var f = 0; f < this.fizzSparkles.length; f++) {
      var sp = this.fizzSparkles[f];
      var fa = clamp(sp.life / sp.maxLife, 0, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.85 * fa).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 7: Glass Front Crystal Highlights, Frost Condensation & Salt Rim
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawGlassFront = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;
    var wt = g.wallThickness;

    ctx.save();

    // Subtle cold condensation haze when chilled with ice or shaken
    if ((this.iceBodies.length > 0 || this.shaken) && this.totalVolumeMl > 8) {
      ctx.save();
      this._traceOuterGlassWall(ctx);
      ctx.clip();
      var surfY = this.getSurfaceY();
      var frostGrad = ctx.createLinearGradient(0, surfY - 12, 0, g.bottomY);
      frostGrad.addColorStop(0, 'rgba(230, 246, 255, 0)');
      frostGrad.addColorStop(0.25, 'rgba(232, 246, 255, 0.08)');
      frostGrad.addColorStop(1, 'rgba(218, 238, 250, 0.13)');
      ctx.fillStyle = frostGrad;
      ctx.fillRect(cx - g.topHalfW - wt, surfY - 12, (g.topHalfW + wt) * 2, g.bottomY - surfY + 20);
      ctx.restore();
    }

    // Crisp outer glass contour outline
    this._traceOuterGlassWall(ctx);
    ctx.strokeStyle = 'rgba(255, 248, 234, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Vertical curved specular crystal highlights on left and right walls
    if (g.id === 'coupe') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - g.topHalfW + 14, g.topY + 14);
      ctx.quadraticCurveTo(cx - g.topHalfW + 18, g.topY + 62, cx - g.bottomHalfW - 8, g.bottomY - 14);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 234, 198, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + g.topHalfW - 14, g.topY + 18);
      ctx.quadraticCurveTo(cx + g.topHalfW - 18, g.topY + 64, cx + g.bottomHalfW + 10, g.bottomY - 16);
      ctx.stroke();
    } else {
      // Main bright left reflection ribbon
      var leftRef = ctx.createLinearGradient(0, g.topY, 0, g.bottomY);
      leftRef.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      leftRef.addColorStop(0.55, 'rgba(255, 252, 244, 0.16)');
      leftRef.addColorStop(1, 'rgba(255, 255, 255, 0.28)');
      ctx.strokeStyle = leftRef;
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - g.topHalfW + 10, g.topY + 16);
      ctx.lineTo(cx - g.bottomHalfW + 9, g.bottomY - 12);
      ctx.stroke();

      // Secondary crisp thin highlight beside left ribbon
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - g.topHalfW + 18, g.topY + 22);
      ctx.lineTo(cx - g.bottomHalfW + 17, g.bottomY - 18);
      ctx.stroke();

      // Warm tungsten right rim highlight
      ctx.strokeStyle = 'rgba(255, 224, 174, 0.24)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx + g.topHalfW - 9, g.topY + 18);
      ctx.lineTo(cx + g.bottomHalfW - 8, g.bottomY - 14);
      ctx.stroke();
    }

    // Front half of top crystal rim ellipse
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.66)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(cx, g.topY, g.topHalfW + wt * 0.5, g.rimRy, 0, 0, Math.PI);
    ctx.stroke();

    // Inner lip subtle edge
    ctx.strokeStyle = 'rgba(255, 245, 228, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, g.topY + 1, g.topHalfW - 1, g.rimRy * 0.85, 0, 0, Math.PI);
    ctx.stroke();

    // Frosted Crystalline Sea-Salt Rim Crust
    if (this.saltRim) {
      this._drawSaltRim(ctx);
    }

    ctx.restore();
  };

  BarEngine.prototype._drawSaltRim = function(ctx) {
    var g = this.glassSpec;
    var cx = g.cx;
    var rx = g.topHalfW + g.wallThickness * 0.5;
    var ry = g.rimRy;

    ctx.save();
    // Base translucent frosted salt band hugging front arc of rim
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.52)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, g.topY + 2, rx, ry, 0, 0.03, Math.PI - 0.03);
    ctx.stroke();

    // Individual faceted crystalline sea-salt grains
    for (var i = 0; i < this._saltCrystals.length; i++) {
      var c = this._saltCrystals[i];
      var sx = cx + Math.sin(c.angle) * (rx + 0.5);
      var sy = g.topY + Math.cos(c.angle) * ry + c.yOff;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(c.rot);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + c.alpha.toFixed(3) + ')';
      ctx.fillRect(-c.size * 0.5, -c.size * 0.5, c.size, c.size * 0.82);
      ctx.restore();
    }
    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 8: Barspoon (Stir) & Artisanal Rim Garnishes
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawBarspoon = function(ctx, drawUpperOnly) {
    var g = this.glassSpec;
    var p = clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1);

    // Entry (0..0.15), Orbit (0.15..0.85), Exit (0.85..1.0)
    var liftOffset = 0;
    if (p < 0.15) {
      liftOffset = (1 - smoothstep(0, 0.15, p)) * 125;
    } else if (p > 0.85) {
      liftOffset = smoothstep(0.85, 1.0, p) * 125;
    }

    var orbitPhase = this.animTime * 15.0;
    var orbitScale = (p >= 0.12 && p <= 0.88) ? Math.sin(((p - 0.12) / 0.76) * Math.PI) : 0;
    var midY = lerp(g.topY + 26, g.bottomY - 24, 0.55);
    var orbitRx = this.getInnerHalfWidthAtY(midY) * 0.52 * orbitScale;

    var bowlX = g.cx + Math.cos(orbitPhase) * orbitRx;
    var bowlY = g.bottomY - 22 + Math.sin(orbitPhase) * 6 - liftOffset;
    var topX = g.cx - Math.cos(orbitPhase) * (orbitRx * 0.45) + 12;
    var topY = g.topY - 96 - liftOffset;

    ctx.save();
    if (drawUpperOnly) {
      // Clip to area above glass rim so submerged portion doesn't double-paint
      ctx.beginPath();
      ctx.rect(0, 0, LOGICAL_W, g.topY + 4);
      ctx.clip();
    }

    // Sleek brass barspoon shaft
    var brassGrad = ctx.createLinearGradient(topX - 4, topY, bowlX + 4, bowlY);
    brassGrad.addColorStop(0, '#f3d48c');
    brassGrad.addColorStop(0.5, '#c9933c');
    brassGrad.addColorStop(1, '#ffe4a3');

    ctx.strokeStyle = brassGrad;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(bowlX, bowlY);
    ctx.stroke();

    // Spiral twisted handle texture notches
    ctx.strokeStyle = 'rgba(82, 46, 12, 0.48)';
    ctx.lineWidth = 1.1;
    for (var s = 0.12; s < 0.78; s += 0.045) {
      var sx = lerp(topX, bowlX, s);
      var sy = lerp(topY, bowlY, s);
      ctx.beginPath();
      ctx.moveTo(sx - 2, sy - 1);
      ctx.lineTo(sx + 2, sy + 1.5);
      ctx.stroke();
    }

    // Weighted teardrop brass finial at top of handle
    ctx.fillStyle = '#e5be6a';
    ctx.beginPath();
    ctx.ellipse(topX, topY - 4, 4.5, 7, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Concave spoon bowl at bottom
    if (!drawUpperOnly) {
      ctx.fillStyle = '#d9a44a';
      ctx.beginPath();
      ctx.ellipse(bowlX, bowlY + 4, 8.5, 11, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 244, 210, 0.55)';
      ctx.beginPath();
      ctx.ellipse(bowlX - 2, bowlY + 2, 3.5, 5.5, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  BarEngine.prototype._drawGarnishes = function(ctx) {
    if (this.garnishes.length === 0) {
      return;
    }
    var g = this.glassSpec;
    for (var i = 0; i < this.garnishes.length; i++) {
      var id = this.garnishes[i];
      var pop = this._garnishPop[id] || 0;
      var bounceY = -Math.sin(pop * Math.PI) * 10;

      ctx.save();
      ctx.translate(0, bounceY);
      if (id === 'lime') {
        this._drawLimeWedge(ctx, g);
      } else if (id === 'mint') {
        this._drawMintSprig(ctx, g);
      } else if (id === 'orange_peel') {
        this._drawOrangePeel(ctx, g);
      } else if (id === 'cherry') {
        this._drawCherryPick(ctx, g);
      }
      ctx.restore();
    }
  };

  BarEngine.prototype._drawLimeWedge = function(ctx, g) {
    var x = g.cx - g.topHalfW - 2;
    var y = g.topY + 2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.55);

    var r = 27;
    // Outer deep-emerald lime rind semicircle
    ctx.fillStyle = '#2d7a22';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Pale citrus pith layer
    ctx.fillStyle = '#e7f2d0';
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.5, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Juicy translucent emerald-chartreuse citrus flesh
    var fleshGrad = ctx.createRadialGradient(0, -4, 2, 0, 0, r - 6);
    fleshGrad.addColorStop(0, '#c8ef68');
    fleshGrad.addColorStop(0.75, '#78c934');
    fleshGrad.addColorStop(1, '#5ca822');
    ctx.fillStyle = fleshGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, Math.PI + 0.06, Math.PI * 2 - 0.06);
    ctx.closePath();
    ctx.fill();

    // Radial citrus segments
    ctx.strokeStyle = 'rgba(235, 248, 206, 0.85)';
    ctx.lineWidth = 1.3;
    for (var s = 1; s <= 4; s++) {
      var a = Math.PI + (s / 5) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(Math.cos(a) * (r - 5.5), Math.sin(a) * (r - 5.5));
      ctx.stroke();
    }

    // Moist juicy specular glint
    ctx.fillStyle = 'rgba(255, 255, 240, 0.36)';
    ctx.beginPath();
    ctx.ellipse(-6, -11, 7, 3, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Rim notch shadow where wedge perches on glass
    ctx.strokeStyle = 'rgba(20, 48, 12, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -9);
    ctx.stroke();

    ctx.restore();
  };

  BarEngine.prototype._drawMintSprig = function(ctx, g) {
    var baseX = g.cx + g.topHalfW * 0.56;
    var baseY = g.topY + 10;
    var sway = Math.sin(this.time * 2.1) * 0.035;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(0.24 + sway);

    // Slender herb stem dipping into glass
    ctx.strokeStyle = '#1f6e38';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, 16);
    ctx.quadraticCurveTo(1, -6, 6, -34);
    ctx.stroke();

    var leaves = [
      { x: -1, y: -6, rot: -0.78, len: 22, wid: 10, col1: '#2ea858', col2: '#1b6d38' },
      { x: 2, y: -12, rot: 0.62, len: 23, wid: 10.5, col1: '#3ac468', col2: '#1e7a3f' },
      { x: 1, y: -22, rot: -0.52, len: 20, wid: 9, col1: '#49cf74', col2: '#238545' },
      { x: 5, y: -26, rot: 0.42, len: 19, wid: 8.5, col1: '#52d97e', col2: '#278d4a' },
      { x: 6, y: -34, rot: -0.04, len: 17, wid: 7.5, col1: '#65e38c', col2: '#2f9e53' }
    ];

    for (var i = 0; i < leaves.length; i++) {
      var lf = leaves[i];
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);

      var lg = ctx.createLinearGradient(0, 0, 0, -lf.len);
      lg.addColorStop(0, lf.col2);
      lg.addColorStop(1, lf.col1);
      ctx.fillStyle = lg;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-lf.wid, -lf.len * 0.32, -lf.wid * 0.85, -lf.len * 0.82, 0, -lf.len);
      ctx.bezierCurveTo(lf.wid * 0.85, -lf.len * 0.82, lf.wid, -lf.len * 0.32, 0, 0);
      ctx.closePath();
      ctx.fill();

      // Central leaf vein & side ribs
      ctx.strokeStyle = 'rgba(182, 248, 198, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, -lf.len * 0.86);
      ctx.moveTo(0, -lf.len * 0.35);
      ctx.lineTo(-lf.wid * 0.45, -lf.len * 0.52);
      ctx.moveTo(0, -lf.len * 0.45);
      ctx.lineTo(lf.wid * 0.45, -lf.len * 0.62);
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  };

  BarEngine.prototype._drawOrangePeel = function(ctx, g) {
    var x = g.cx + g.topHalfW * 0.32;
    var y = g.topY + 4;

    ctx.save();
    ctx.translate(x, y);

    // Creamy inner pith edge shadow
    ctx.strokeStyle = '#f5dcad';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-20, 12);
    ctx.bezierCurveTo(-24, -14, -2, -22, 8, -8);
    ctx.bezierCurveTo(18, 6, 30, -14, 24, -26);
    ctx.stroke();

    // Rich tangerine orange outer zest twist ribbon
    var peelGrad = ctx.createLinearGradient(-20, 10, 26, -24);
    peelGrad.addColorStop(0, '#c8500c');
    peelGrad.addColorStop(0.45, '#f2821c');
    peelGrad.addColorStop(0.8, '#ff9c32');
    peelGrad.addColorStop(1, '#d45a10');
    ctx.strokeStyle = peelGrad;
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(-19, 11);
    ctx.bezierCurveTo(-23, -15, -1, -23, 9, -9);
    ctx.bezierCurveTo(19, 5, 31, -15, 25, -27);
    ctx.stroke();

    // Glossy citrus oil highlight & subtle aromatic mist glints
    ctx.strokeStyle = 'rgba(255, 232, 184, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.quadraticCurveTo(-5, -16, 4, -10);
    ctx.stroke();

    var shimmer = 0.45 + 0.45 * Math.sin(this.time * 3.1);
    ctx.fillStyle = 'rgba(255, 212, 112, ' + (0.55 * shimmer).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(10, -24, 1.3, 0, Math.PI * 2);
    ctx.arc(18, -32, 1.0, 0, Math.PI * 2);
    ctx.arc(-4, -26, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  BarEngine.prototype._drawCherryPick = function(ctx, g) {
    var x1 = g.cx - g.topHalfW * 0.72;
    var y1 = g.topY + 26;
    var x2 = g.cx + g.topHalfW * 0.78;
    var y2 = g.topY - 22;

    // Skewered cherry rests nestled inside upper-left area of the rim
    var chX = lerp(x1, x2, 0.34);
    var chY = lerp(y1, y2, 0.34);

    ctx.save();
    // Slender brushed-brass cocktail pick
    var pickGrad = ctx.createLinearGradient(x1, y1, x2, y2);
    pickGrad.addColorStop(0, '#b58232');
    pickGrad.addColorStop(0.5, '#f2d07e');
    pickGrad.addColorStop(1, '#c7933e');
    ctx.strokeStyle = pickGrad;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Ornate brass sphere finial on upper-right end of pick
    ctx.fillStyle = '#e8be66';
    ctx.beginPath();
    ctx.arc(x2 + 2, y2 - 1, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 224, 0.75)';
    ctx.beginPath();
    ctx.arc(x2 + 0.8, y2 - 2.3, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Glossy crimson Maraschino cherry
    var chGrad = ctx.createRadialGradient(chX - 3.5, chY - 3.5, 1.5, chX, chY, 11.5);
    chGrad.addColorStop(0, '#ff4764');
    chGrad.addColorStop(0.38, '#b8102b');
    chGrad.addColorStop(0.85, '#690616');
    chGrad.addColorStop(1, '#3b020b');
    ctx.fillStyle = chGrad;
    ctx.beginPath();
    ctx.arc(chX, chY, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Crisp glossy specular highlight on cherry
    ctx.fillStyle = 'rgba(255, 240, 244, 0.84)';
    ctx.beginPath();
    ctx.ellipse(chX - 3.8, chY - 3.8, 3.2, 1.8, -0.55, 0, Math.PI * 2);
    ctx.fill();

    // Secondary warm rim reflection
    ctx.fillStyle = 'rgba(255, 162, 178, 0.35)';
    ctx.beginPath();
    ctx.arc(chX + 3.5, chY + 4.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 9: Curved Parabolic Pour Stream & Animated Tilted Bottle Silhouette
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawPourStreamAndBottle = function(ctx) {
    var ingId = this.pouringIngredientId || this._visualBottleId;
    if (!ingId || this._bottlePresence <= 0.01) {
      return;
    }
    var ing = getIngredientData(ingId);
    if (!ing) {
      return;
    }

    var spout = this._getSpoutPosition();

    // 1. Draw smooth curved parabolic liquid stream when actively pouring
    if (this.pouringIngredientId && this._bottleTilt > 0.15) {
      var hit = this._getStreamHitPoint();
      var x0 = spout.x;
      var y0 = spout.y;
      var x1 = hit.x;
      var y1 = hit.y;

      var pts = [];
      var segs = 22;
      for (var i = 0; i <= segs; i++) {
        var t = i / segs;
        // Parabolic gravity trajectory (horizontal drift decelerates, vertical accelerates)
        var px = x0 + (x1 - x0) * (1 - Math.pow(1 - t, 1.48));
        var py = y0 + (y1 - y0) * (0.16 * t + 0.84 * t * t);
        pts.push({ x: px, y: py, t: t });
      }

      ctx.save();
      // Boost alpha slightly so clear spirits (gin/rum/soda) shine clearly as liquid glass streams
      var streamColor = [
        ing.rgba[0],
        ing.rgba[1],
        ing.rgba[2],
        Math.max(0.68, ing.rgba[3])
      ];
      var isBitters = ing.bottleStyle === 'bitters';

      // Outer liquid stream with tapered width
      for (var j = 0; j < segs; j++) {
        var pA = pts[j];
        var pB = pts[j + 1];
        if (isBitters && (j + Math.floor(this.time * 18)) % 3 === 0) {
          continue; // Delicate dasher drops for Angostura Bitters
        }
        var shimmer = 0.45 * Math.sin(pA.t * 14 - this.time * 28);
        var w = (isBitters ? 3.0 : 6.2) * (1.12 - 0.44 * pA.t) + shimmer;

        ctx.strokeStyle = rgbaStr(streamColor, 0.88);
        ctx.lineWidth = Math.max(1.6, w);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();

        // Inner glossy specular filament
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.lineWidth = Math.max(0.8, w * 0.28);
        ctx.beginPath();
        ctx.moveTo(pA.x - 0.8, pA.y);
        ctx.lineTo(pB.x - 0.8, pB.y);
        ctx.stroke();
      }

      // Splash impact glow crown right where stream strikes surface
      var crownGrad = ctx.createRadialGradient(x1, y1, 1, x1, y1, 12);
      crownGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      crownGrad.addColorStop(0.5, rgbaStr(streamColor, 0.45));
      crownGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = crownGrad;
      ctx.beginPath();
      ctx.ellipse(x1, y1, 12, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Draw animated tilted bottle silhouette hovering upper-right
    this._drawTiltedBottle(ctx, ing, spout);
  };

  BarEngine.prototype._drawTiltedBottle = function(ctx, ing, spout) {
    var pal = BOTTLE_PALETTES[ing.bottleStyle] || BOTTLE_PALETTES.gin;
    var alpha = smoothstep(0, 1, this._bottlePresence);
    // Rotate smoothly from upright-angled (-0.52 rad) into pour angle (-2.12 rad)
    var angle = lerp(-0.62, -2.16, smoothstep(0, 1, this._bottleTilt));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(spout.x, spout.y);
    ctx.rotate(angle);

    // Coordinates relative to spout tip at (0, 0): bottle extends downward along +Y
    // Metal speed-pourer nozzle
    ctx.fillStyle = '#d4d9de';
    ctx.beginPath();
    ctx.moveTo(-2.5, 0);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(4.5, 16);
    ctx.lineTo(-4.5, 16);
    ctx.closePath();
    ctx.fill();

    // Rubber collar / cap
    ctx.fillStyle = pal.cap;
    traceRoundedRect(ctx, -6.5, 15, 13, 10, 2.5);
    ctx.fill();

    // Bottle neck & body silhouette based on bottle style
    var bodyW = pal.shape === 'decanter' ? 46 : (pal.shape === 'dasher' ? 30 : (pal.shape === 'mixer' ? 34 : 40));
    var bodyH = pal.shape === 'dasher' ? 68 : (pal.shape === 'decanter' ? 86 : 98);
    var neckH = pal.shape === 'decanter' ? 22 : 34;

    var bodyGrad = ctx.createLinearGradient(-bodyW * 0.5, 0, bodyW * 0.5, 0);
    bodyGrad.addColorStop(0, '#0f0a08');
    bodyGrad.addColorStop(0.24, pal.body);
    bodyGrad.addColorStop(0.65, pal.highlight);
    bodyGrad.addColorStop(0.92, pal.body);
    bodyGrad.addColorStop(1, '#0c0806');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-6, 24);
    ctx.lineTo(-6, 24 + neckH * 0.65);
    ctx.quadraticCurveTo(-bodyW * 0.5, 24 + neckH, -bodyW * 0.5, 24 + neckH + 14);
    ctx.lineTo(-bodyW * 0.5, 24 + neckH + bodyH);
    ctx.quadraticCurveTo(-bodyW * 0.5, 24 + neckH + bodyH + 6, -bodyW * 0.5 + 6, 24 + neckH + bodyH + 6);
    ctx.lineTo(bodyW * 0.5 - 6, 24 + neckH + bodyH + 6);
    ctx.quadraticCurveTo(bodyW * 0.5, 24 + neckH + bodyH + 6, bodyW * 0.5, 24 + neckH + bodyH);
    ctx.lineTo(bodyW * 0.5, 24 + neckH + 14);
    ctx.quadraticCurveTo(bodyW * 0.5, 24 + neckH, 6, 24 + neckH * 0.65);
    ctx.lineTo(6, 24);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 244, 224, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Vintage parchment bottle label with crisp short name
    var lblY = 24 + neckH + 18;
    var lblH = Math.min(48, bodyH * 0.55);
    var lblW = bodyW - 6;
    ctx.fillStyle = pal.labelBg;
    traceRoundedRect(ctx, -lblW * 0.5, lblY, lblW, lblH, 3);
    ctx.fill();

    ctx.strokeStyle = 'rgba(182, 140, 68, 0.72)';
    ctx.lineWidth = 1;
    traceRoundedRect(ctx, -lblW * 0.5 + 2.5, lblY + 2.5, lblW - 5, lblH - 5, 2);
    ctx.stroke();

    // Rotate text upright-ish for readable label badge
    ctx.save();
    ctx.translate(0, lblY + lblH * 0.5);
    ctx.rotate(Math.PI * 0.5);
    ctx.fillStyle = pal.labelInk;
    ctx.font = 'bold 8.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ing.shortLabel.slice(0, 9), 0, 0);
    ctx.restore();

    // Specular bottle glass highlight streak
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.28, 24 + neckH + 14);
    ctx.lineTo(bodyW * 0.28, 24 + neckH + bodyH - 12);
    ctx.stroke();

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 10: Brushed Steel Shaker Overlay (Shake Animation)
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawShakerOverlay = function(ctx) {
    var g = this.glassSpec;
    var p = clamp(this.animTime / Math.max(0.01, this.animDuration), 0, 1);

    var alpha = 1;
    var liftY = 0;
    var dx = 0;
    var dy = 0;
    var rot = 0;

    if (p < 0.16) {
      var tIn = smoothstep(0, 0.16, p);
      alpha = tIn;
      liftY = -(1 - tIn) * 90;
    } else if (p > 0.82) {
      var tOut = smoothstep(0.82, 1.0, p);
      alpha = 1 - tOut;
      liftY = -tOut * 95;
    } else {
      var tMid = (p - 0.16) / 0.66;
      var env = Math.sin(tMid * Math.PI);
      var osc = Math.sin(tMid * Math.PI * 10);
      dx = osc * 30 * env;
      dy = -34 * env + Math.cos(tMid * Math.PI * 10) * 16 * env;
      rot = -0.20 * env + osc * 0.24 * env;
    }

    var cx = g.cx + dx;
    var cy = (g.id === 'coupe' ? g.topY + 14 : (g.topY + g.bottomY) * 0.5 - 24) + dy + liftY;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    // Motion-arc speed blur lines during peak shaking
    if (p >= 0.16 && p <= 0.82) {
      var arcEnv = Math.sin(((p - 0.16) / 0.66) * Math.PI);
      ctx.strokeStyle = 'rgba(220, 240, 255, ' + (0.34 * arcEnv).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (var a = 0; a < 3; a++) {
        ctx.beginPath();
        ctx.arc(g.cx, cy + 8, 92 + a * 18, -Math.PI * 0.82, -Math.PI * 0.52);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(g.cx, cy + 8, 92 + a * 18, -Math.PI * 0.48, -Math.PI * 0.18);
        ctx.stroke();
      }
    }

    ctx.translate(cx, cy);
    ctx.rotate(rot);

    // Subtle soft shadow behind shaker for clear depth separation
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(6, 12, 58, 84, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main brushed stainless-steel Boston/Cobbler shaker tin
    var tinWTop = 62;
    var tinWBot = 46;
    var tinH = 154;

    var steelGrad = ctx.createLinearGradient(-tinWTop, 0, tinWTop, 0);
    steelGrad.addColorStop(0, '#444d56');
    steelGrad.addColorStop(0.22, '#9aa7b4');
    steelGrad.addColorStop(0.42, '#eef5fa');
    steelGrad.addColorStop(0.62, '#7d8a96');
    steelGrad.addColorStop(0.84, '#c8d4de');
    steelGrad.addColorStop(1, '#39414a');

    // Lower tin body
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.moveTo(-tinWTop, -24);
    ctx.lineTo(-tinWBot, tinH * 0.5);
    ctx.quadraticCurveTo(0, tinH * 0.5 + 10, tinWBot, tinH * 0.5);
    ctx.lineTo(tinWTop, -24);
    ctx.closePath();
    ctx.fill();

    // Domed strainer shoulder
    ctx.beginPath();
    ctx.moveTo(-tinWTop - 2, -24);
    ctx.quadraticCurveTo(-tinWTop, -68, -26, -78);
    ctx.lineTo(26, -78);
    ctx.quadraticCurveTo(tinWTop, -68, tinWTop + 2, -24);
    ctx.closePath();
    ctx.fill();

    // Top shaker cap
    ctx.beginPath();
    traceRoundedRect(ctx, -23, -104, 46, 28, 6);
    ctx.fill();

    // Art Deco brass accent seam band
    var bandGrad = ctx.createLinearGradient(-tinWTop, 0, tinWTop, 0);
    bandGrad.addColorStop(0, '#805a1e');
    bandGrad.addColorStop(0.45, '#f2d07e');
    bandGrad.addColorStop(1, '#75501a');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(-tinWTop - 2, -28, (tinWTop + 2) * 2, 7);

    // Subtle shaker edge outline & vertical highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-22, -76);
    ctx.lineTo(-18, tinH * 0.5 - 6);
    ctx.stroke();

    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 11: External Rim-Spill Droplets & Frost Sparkles
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawExternalParticles = function(ctx) {
    ctx.save();
    for (var i = 0; i < this.spillDroplets.length; i++) {
      var d = this.spillDroplets[i];
      var a = clamp(d.life / d.maxLife, 0, 1);
      ctx.fillStyle = rgbaStr(d.color, 0.85 * a);
      ctx.beginPath();
      if (d.landed) {
        ctx.ellipse(d.x, d.y, d.r * 2.1, d.r * 0.6, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(d.x, d.y, d.r * 0.85, d.r * 1.45, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Crisp 4-point chill frost diamond sparkles during Shake
    for (var f = 0; f < this.frostSparkles.length; f++) {
      var s = this.frostSparkles[f];
      var fa = clamp(s.life / s.maxLife, 0, 1);
      ctx.fillStyle = 'rgba(224, 246, 255, ' + (0.85 * fa).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.size);
      ctx.lineTo(s.x + s.size * 0.35, s.y - s.size * 0.35);
      ctx.lineTo(s.x + s.size, s.y);
      ctx.lineTo(s.x + s.size * 0.35, s.y + s.size * 0.35);
      ctx.lineTo(s.x, s.y + s.size);
      ctx.lineTo(s.x - s.size * 0.35, s.y + s.size * 0.35);
      ctx.lineTo(s.x - s.size, s.y);
      ctx.lineTo(s.x - s.size * 0.35, s.y - s.size * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Layer 12: Etched Graduated ML Ruler & Floating Live Meniscus Tag
  // -------------------------------------------------------------------------
  BarEngine.prototype._drawGraduatedRuler = function(ctx) {
    var g = this.glassSpec;
    var maxMl = this.maxVolumeMl;
    var maxY = g.topY + 10;
    var minY = g.bottomY;
    var rulerX = g.cx - g.topHalfW - (g.id === 'coupe' ? 38 : 42);
    var fillRatio = clamp(this.totalVolumeMl / Math.max(1, maxMl), 0, 1);
    var curY = this.getSurfaceY();

    ctx.save();
    // Vertical etched hairline scale track
    ctx.strokeStyle = 'rgba(218, 174, 102, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rulerX, maxY);
    ctx.lineTo(rulerX, minY);
    ctx.stroke();

    // Active illuminated volume gauge bar along ruler
    if (fillRatio > 0.005) {
      var nearFull = fillRatio >= 0.88 || this.overflowed;
      ctx.strokeStyle = nearFull ? 'rgba(242, 108, 76, 0.88)' : 'rgba(244, 198, 112, 0.82)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rulerX, minY);
      ctx.lineTo(rulerX, curY);
      ctx.stroke();
    }

    // Graduated ticks at 50ml intervals (plus 25ml half-ticks)
    ctx.font = '10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (var ml = 0; ml <= maxMl; ml += 25) {
      var frac = ml / maxMl;
      var ty = minY - frac * (minY - maxY);
      var isMajor = (ml % 50 === 0);
      var tickLen = isMajor ? 8 : 4.5;

      ctx.strokeStyle = isMajor ? 'rgba(232, 192, 124, 0.64)' : 'rgba(218, 174, 102, 0.30)';
      ctx.lineWidth = isMajor ? 1.2 : 0.9;
      ctx.beginPath();
      ctx.moveTo(rulerX - tickLen, ty);
      ctx.lineTo(rulerX + 2, ty);
      ctx.stroke();

      if (isMajor && maxMl - ml >= 18) {
        ctx.fillStyle = 'rgba(235, 206, 156, 0.68)';
        ctx.fillText(String(ml), rulerX - 11, ty);
      }
    }

    // Glowing Gold-Crimson MAX limit line near rim
    var warnPulse = (fillRatio >= 0.88 || this.overflowed)
      ? (0.72 + 0.28 * Math.sin(this.time * 7.5))
      : 0.72;
    ctx.strokeStyle = 'rgba(240, 102, 74, ' + warnPulse.toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rulerX - 10, maxY);
    ctx.lineTo(rulerX + 10, maxY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 166, 128, ' + warnPulse.toFixed(3) + ')';
    ctx.font = 'bold 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('MAX ' + Math.round(maxMl), rulerX - 12, maxY);

    ctx.restore();
  };

  BarEngine.prototype._drawFloatingMeniscusTag = function(ctx) {
    var g = this.glassSpec;
    var surfY = this.getSurfaceY();
    var isPouring = Boolean(this.pouringIngredientId);
    var activeIng = isPouring ? getIngredientData(this.pouringIngredientId) : null;
    var showOverflowWarn = this._overflowFlash > 0.05;

    if (this.totalVolumeMl < 0.4 && !isPouring && !showOverflowWarn) {
      return;
    }

    var tagY = clamp(surfY, g.topY + 14, g.bottomY - 14);
    var glassOuterRight = g.cx + this.getInnerHalfWidthAtY(tagY) + g.wallThickness;
    var tagX = Math.min(LOGICAL_W - 116, Math.max(glassOuterRight + 16, g.cx + g.topHalfW + 14));

    ctx.save();

    // Pointer line from meniscus level to floating tag
    ctx.strokeStyle = showOverflowWarn
      ? 'rgba(248, 104, 82, 0.85)'
      : 'rgba(242, 198, 118, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(glassOuterRight + 2, tagY);
    ctx.lineTo(tagX - 2, tagY);
    ctx.stroke();

    ctx.fillStyle = showOverflowWarn ? '#ff745c' : '#f5ca78';
    ctx.beginPath();
    ctx.arc(glassOuterRight + 2, tagY, 2.6, 0, Math.PI * 2);
    ctx.fill();

    var mainText = Math.round(this.totalVolumeMl) + ' ml';
    var subText = '';
    if (showOverflowWarn) {
      subText = '满杯溢出!';
    } else if (isPouring && activeIng) {
      subText = '+' + Math.round(this._pourSessionMl) + 'ml ' + activeIng.nameZh;
    }

    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    var mainW = ctx.measureText(mainText).width;
    ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
    var subW = subText ? ctx.measureText(subText).width : 0;

    var boxW = Math.min(LOGICAL_W - tagX - 8, Math.max(58, Math.max(mainW, subW) + 18));
    var boxH = subText ? 38 : 24;
    var boxY = clamp(tagY - boxH * 0.5, 12, COUNTER_Y - boxH - 8);

    // Translucent dark-amber glass pill
    ctx.fillStyle = showOverflowWarn
      ? 'rgba(58, 14, 12, 0.88)'
      : 'rgba(22, 12, 8, 0.82)';
    traceRoundedRect(ctx, tagX, boxY, boxW, boxH, 7);
    ctx.fill();

    ctx.strokeStyle = showOverflowWarn
      ? 'rgba(255, 116, 92, 0.88)'
      : 'rgba(226, 178, 98, 0.56)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Primary volume readout
    ctx.fillStyle = '#fdf3dc';
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(mainText, tagX + 9, subText ? boxY + 13 : boxY + boxH * 0.5);

    // Active pour ingredient increment or overflow notice
    if (subText) {
      ctx.fillStyle = showOverflowWarn ? '#ff9682' : '#f4c66e';
      ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(subText, tagX + 9, boxY + 28, boxW - 16);
    }

    ctx.restore();
  };

  // =========================================================================
  // 5. EXPORT TO NAMESPACE
  // =========================================================================
  MB.BarEngine = BarEngine;
})(window.MB = window.MB || {});
