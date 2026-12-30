(function (root) {
  'use strict';

  var BoidsSim = root.BoidsSim = root.BoidsSim || {};

  var MODE_META = {
    predator: {
      label: '老鹰捕食',
      hint: '移动鼠标驱动老鹰俯冲，鸟群惊恐四散并在边缘重新合拢',
      cursorClass: 'mode-predator'
    },
    attractor: {
      label: '食物吸引',
      hint: '移动鼠标投放微光食物，鸟群围绕光点盘旋飞舞',
      cursorClass: 'mode-attractor'
    },
    obstacle: {
      label: '柱状障碍',
      hint: '点击画布放置柱状障碍物，右键点击障碍物可移除',
      cursorClass: 'mode-obstacle'
    }
  };

  var CURSOR_CLASSES = ['mode-predator', 'mode-attractor', 'mode-obstacle'];

  var SLIDER_SPECS = [
    {
      id: 'slider-separation',
      valId: 'val-separation',
      key: 'separationWeight',
      format: function (v) { return Number(v).toFixed(2); }
    },
    {
      id: 'slider-alignment',
      valId: 'val-alignment',
      key: 'alignmentWeight',
      format: function (v) { return Number(v).toFixed(2); }
    },
    {
      id: 'slider-cohesion',
      valId: 'val-cohesion',
      key: 'cohesionWeight',
      format: function (v) { return Number(v).toFixed(2); }
    },
    {
      id: 'slider-perception',
      valId: 'val-perception',
      key: 'perceptionRadius',
      format: function (v) { return Math.round(Number(v)) + ' px'; }
    },
    {
      id: 'slider-speed',
      valId: 'val-speed',
      key: 'maxSpeed',
      format: function (v) { return Number(v).toFixed(1); }
    },
    {
      id: 'slider-trail',
      valId: 'val-trail',
      key: 'trailLength',
      format: function (v) { return String(Math.round(Number(v))); }
    },
    {
      id: 'slider-count',
      valId: 'val-count',
      key: 'boidCount',
      format: function (v) { return Math.round(Number(v)) + ' 只'; }
    }
  ];

  var STOP_PROPAGATION_EVENTS = [
    'pointerdown',
    'pointermove',
    'pointerup',
    'mousedown',
    'mousemove',
    'mouseup',
    'click',
    'dblclick',
    'contextmenu',
    'touchstart',
    'touchmove',
    'touchend',
    'wheel'
  ];

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function updateSliderTrackFill(inputEl, numericVal) {
    if (!inputEl || !inputEl.style) return;
    var min = parseFloat(inputEl.min);
    var max = parseFloat(inputEl.max);
    if (!Number.isFinite(min)) min = 0;
    if (!Number.isFinite(max) || max <= min) max = min + 1;
    var val = Number.isFinite(numericVal) ? numericVal : parseFloat(inputEl.value);
    if (!Number.isFinite(val)) val = min;
    var pct = ((val - min) / (max - min)) * 100;
    if (pct < 0) pct = 0;
    else if (pct > 100) pct = 100;
    inputEl.style.setProperty('--pct', pct.toFixed(2) + '%');
  }

  function stopEventPropagation(e) {
    e.stopPropagation();
  }

  /**
   * Real-time twilight HUD & Control Panel controller.
   */
  class UIController {
    constructor(options) {
      var opts = options || {};
      this.engine = opts.engine || null;
      this.interaction = opts.interaction || null;
      this.onReset = typeof opts.onReset === 'function' ? opts.onReset : null;
      this.onPauseToggle = typeof opts.onPauseToggle === 'function' ? opts.onPauseToggle : null;

      this._paused = false;
      this._collapsed = false;
      this._currentMode = 'predator';

      // Cached DOM strings to avoid redundant writes & layout thrashing at 60 FPS
      this._lastFpsText = null;
      this._lastCountText = null;
      this._lastObstacleText = null;
      this._lastObstacleEmpty = null;
      this._lastDebugText = null;

      this._boundKeyDown = this._handleKeyDown.bind(this);
      this._els = this._queryElements();

      this._bindPanelIsolation();
      this._bindControls();

      if (typeof document !== 'undefined') {
        document.addEventListener('keydown', this._boundKeyDown);
      }

      this.syncFromState();
    }

    _queryElements() {
      var modeButtons = [];
      var panel = byId('control-panel');
      var ids = ['mode-predator', 'mode-attractor', 'mode-obstacle'];
      for (var i = 0; i < ids.length; i++) {
        var btn = byId(ids[i]);
        if (btn) modeButtons.push(btn);
      }
      if (modeButtons.length === 0 && panel && typeof panel.querySelectorAll === 'function') {
        var found = panel.querySelectorAll('[data-mode]');
        for (var j = 0; j < found.length; j++) {
          modeButtons.push(found[j]);
        }
      }

      var sliders = [];
      for (var s = 0; s < SLIDER_SPECS.length; s++) {
        var spec = SLIDER_SPECS[s];
        sliders.push({
          spec: spec,
          inputEl: byId(spec.id),
          valEl: byId(spec.valId)
        });
      }

      var hudTelemetry = typeof document !== 'undefined'
        ? document.querySelector('.hud-telemetry')
        : null;

      return {
        canvas: byId('sky-canvas'),
        hudTelemetry: hudTelemetry,
        hudFps: byId('hud-fps'),
        hudCount: byId('hud-count'),
        hudModeLabel: byId('hud-mode-label'),
        panel: panel,
        btnTogglePanel: byId('btn-toggle-panel'),
        modeButtons: modeButtons,
        modeHint: byId('mode-hint'),
        obstacleBadge: byId('obstacle-count-badge'),
        btnClearObstacles: byId('btn-clear-obstacles'),
        btnDebugMode: byId('btn-debug-mode'),
        debugLegend: byId('debug-legend'),
        debugReadout: byId('debug-readout'),
        btnPause: byId('btn-pause'),
        btnReset: byId('btn-reset'),
        sliders: sliders
      };
    }

    _bindPanelIsolation() {
      var targets = [this._els.panel, this._els.hudTelemetry];
      for (var t = 0; t < targets.length; t++) {
        var el = targets[t];
        if (!el) continue;
        for (var i = 0; i < STOP_PROPAGATION_EVENTS.length; i++) {
          el.addEventListener(STOP_PROPAGATION_EVENTS[i], stopEventPropagation);
        }
      }
    }

    _bindControls() {
      var self = this;
      var els = this._els;

      // Collapse / expand panel toggle
      if (els.btnTogglePanel) {
        els.btnTogglePanel.addEventListener('click', function () {
          self.togglePanel();
        });
      }

      // Segmented interaction mode buttons
      for (var m = 0; m < els.modeButtons.length; m++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var mode = btn.getAttribute('data-mode');
            if (mode) {
              self.setMode(mode);
            }
          });
        })(els.modeButtons[m]);
      }

      // Clear obstacles button
      if (els.btnClearObstacles) {
        els.btnClearObstacles.addEventListener('click', function () {
          self._handleClearObstacles();
        });
      }

      // Real-time physics sliders
      for (var s = 0; s < els.sliders.length; s++) {
        (function (entry) {
          if (!entry.inputEl) return;
          entry.inputEl.addEventListener('input', function () {
            var num = parseFloat(entry.inputEl.value);
            if (!Number.isFinite(num)) return;
            updateSliderTrackFill(entry.inputEl, num);

            if (entry.valEl) {
              entry.valEl.textContent = entry.spec.format(num);
            }

            if (self.engine && typeof self.engine.updateConfig === 'function') {
              var patch = {};
              patch[entry.spec.key] = num;
              self.engine.updateConfig(patch);
            }

            if (entry.spec.key === 'boidCount') {
              var liveCount = (self.engine && Array.isArray(self.engine.boids))
                ? self.engine.boids.length
                : num;
              self._renderBoidCount(liveCount);
            }
          });
        })(els.sliders[s]);
      }

      // Educational debug mode toggle
      if (els.btnDebugMode) {
        els.btnDebugMode.addEventListener('click', function () {
          var current = !!(self.engine && self.engine.config && self.engine.config.debugMode);
          self.setDebugMode(!current);
        });
      }

      // Pause / resume button
      if (els.btnPause) {
        els.btnPause.addEventListener('click', function () {
          self._handlePauseClick();
        });
      }

      // Reset button
      if (els.btnReset) {
        els.btnReset.addEventListener('click', function () {
          self._handleResetClick();
        });
      }
    }

    _handleClearObstacles() {
      if (this.interaction && typeof this.interaction.clearObstacles === 'function') {
        this.interaction.clearObstacles();
      }
      this._renderObstacleCount(this._getObstacleCount());
    }

    _handlePauseClick() {
      if (this.onPauseToggle) {
        var result = this.onPauseToggle();
        if (typeof result === 'boolean') {
          this.setPaused(result);
        }
      } else {
        this.setPaused(!this._paused);
      }
    }

    _handleResetClick() {
      if (this.onReset) {
        this.onReset();
      } else {
        if (this.engine) {
          var defaults = BoidsSim.DEFAULT_CONFIG;
          if (defaults && typeof this.engine.updateConfig === 'function') {
            this.engine.updateConfig(defaults);
          }
          if (typeof this.engine.resetFlock === 'function') {
            this.engine.resetFlock();
          }
        }
        if (this.interaction) {
          if (typeof this.interaction.clearObstacles === 'function') {
            this.interaction.clearObstacles();
          }
          if (typeof this.interaction.setMode === 'function') {
            this.interaction.setMode('predator');
          }
        }
      }
      this.syncFromState();
    }

    _handleKeyDown(e) {
      if (!e || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      var target = e.target;
      var tag = target && target.tagName ? target.tagName.toUpperCase() : '';
      var isEditable = !!(target && (target.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT'));
      var isInput = tag === 'INPUT';
      var isRangeInput = isInput && target.type === 'range';

      if (e.key === 'Escape') {
        if ((isInput || isEditable || tag === 'BUTTON') && target && typeof target.blur === 'function') {
          target.blur();
        }
        return;
      }

      if (isEditable) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (isInput && !isRangeInput) {
          return;
        }
        e.preventDefault();
        this._handlePauseClick();
        return;
      }

      if (isInput) {
        return;
      }

      switch (e.key) {
        case '1':
          this.setMode('predator');
          break;
        case '2':
          this.setMode('attractor');
          break;
        case '3':
          this.setMode('obstacle');
          break;
        case 'd':
        case 'D': {
          var currentDebug = !!(this.engine && this.engine.config && this.engine.config.debugMode);
          this.setDebugMode(!currentDebug);
          break;
        }
        case 'h':
        case 'H':
          this.togglePanel();
          break;
        case 'c':
        case 'C':
          this._handleClearObstacles();
          break;
        default:
          break;
      }
    }

    _getObstacleCount() {
      if (!this.interaction) return 0;
      if (typeof this.interaction.getObstacleCount === 'function') {
        return Math.max(0, Math.round(Number(this.interaction.getObstacleCount()) || 0));
      }
      if (Array.isArray(this.interaction.obstacles)) {
        return this.interaction.obstacles.length;
      }
      return 0;
    }

    _applyModeUI(mode) {
      var nextMode = MODE_META[mode] ? mode : 'predator';
      var meta = MODE_META[nextMode];
      var els = this._els;
      this._currentMode = nextMode;

      for (var i = 0; i < els.modeButtons.length; i++) {
        var btn = els.modeButtons[i];
        var isActive = btn.getAttribute('data-mode') === nextMode;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }

      if (els.modeHint && els.modeHint.textContent !== meta.hint) {
        els.modeHint.textContent = meta.hint;
      }

      if (els.hudModeLabel && els.hudModeLabel.textContent !== meta.label) {
        els.hudModeLabel.textContent = meta.label;
      }

      if (els.hudTelemetry) {
        els.hudTelemetry.setAttribute('data-mode', nextMode);
      }

      if (els.canvas && els.canvas.classList) {
        for (var c = 0; c < CURSOR_CLASSES.length; c++) {
          els.canvas.classList.remove(CURSOR_CLASSES[c]);
        }
        els.canvas.classList.add(meta.cursorClass);
      }
    }

    setMode(mode) {
      var nextMode = MODE_META[mode] ? mode : 'predator';
      if (this.interaction && typeof this.interaction.setMode === 'function') {
        this.interaction.setMode(nextMode);
      }
      this._applyModeUI(nextMode);
    }

    _applyDebugUI(enabled) {
      var flag = !!enabled;
      var els = this._els;

      if (els.btnDebugMode) {
        els.btnDebugMode.classList.toggle('active', flag);
        els.btnDebugMode.setAttribute('aria-pressed', flag ? 'true' : 'false');
      }

      var wasHidden = els.debugLegend ? !!els.debugLegend.hidden : false;
      if (els.debugLegend) {
        els.debugLegend.hidden = !flag;
        els.debugLegend.classList.toggle('is-open', flag);
      }

      if (flag && this.engine) {
        var snap = typeof this.engine.getDebugSnapshot === 'function'
          ? this.engine.getDebugSnapshot(this.interaction)
          : this.engine.debugSnapshot;
        this._renderDebugReadout(snap);
      }

      if (flag && wasHidden && els.debugLegend && typeof els.debugLegend.scrollIntoView === 'function') {
        els.debugLegend.scrollIntoView({ block: 'nearest' });
      }
    }

    setDebugMode(enabled) {
      var flag = !!enabled;
      if (this.engine) {
        if (typeof this.engine.updateConfig === 'function') {
          this.engine.updateConfig({ debugMode: flag });
        } else if (this.engine.config) {
          this.engine.config.debugMode = flag;
        }
      }
      this._applyDebugUI(flag);
    }

    setPanelCollapsed(collapsed) {
      var next = !!collapsed;
      var els = this._els;
      this._collapsed = next;

      if (els.panel) {
        els.panel.classList.toggle('collapsed', next);
      }
      if (els.btnTogglePanel) {
        els.btnTogglePanel.setAttribute('aria-expanded', next ? 'false' : 'true');
        els.btnTogglePanel.setAttribute('title', next ? '展开面板 (H)' : '收起面板 (H)');
      }
    }

    togglePanel() {
      this.setPanelCollapsed(!this._collapsed);
    }

    setPaused(paused) {
      var isPaused = !!paused;
      var els = this._els;
      this._paused = isPaused;

      if (!els.btnPause) return;

      els.btnPause.classList.toggle('active', isPaused);
      els.btnPause.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
      els.btnPause.setAttribute('title', isPaused ? '继续模拟 (Space)' : '暂停模拟 (Space)');

      var labelEl = els.btnPause.querySelector('.btn-label');
      var labelText = isPaused ? '继续' : '暂停';
      if (labelEl) {
        if (labelEl.textContent !== labelText) {
          labelEl.textContent = labelText;
        }
      } else if (els.btnPause.textContent !== labelText) {
        els.btnPause.textContent = labelText;
      }
    }

    _renderBoidCount(boidCount) {
      if (typeof boidCount !== 'number' || !Number.isFinite(boidCount)) return;
      var countText = Math.max(0, Math.round(boidCount)) + ' 只';
      if (countText !== this._lastCountText && this._els.hudCount) {
        this._lastCountText = countText;
        this._els.hudCount.textContent = countText;
      }
    }

    _renderObstacleCount(obstacleCount) {
      if (typeof obstacleCount !== 'number' || !Number.isFinite(obstacleCount)) return;
      var n = Math.max(0, Math.round(obstacleCount));
      var badgeText = '障碍物 · ' + n;
      if (badgeText !== this._lastObstacleText && this._els.obstacleBadge) {
        this._lastObstacleText = badgeText;
        this._els.obstacleBadge.textContent = badgeText;
      }
      var isEmpty = n === 0;
      if (isEmpty !== this._lastObstacleEmpty && this._els.btnClearObstacles) {
        this._lastObstacleEmpty = isEmpty;
        this._els.btnClearObstacles.classList.toggle('is-empty', isEmpty);
      }
    }

    _renderDebugReadout(debugSnapshot) {
      if (!this._els.debugReadout) return;
      var text;
      if (debugSnapshot && typeof debugSnapshot === 'object') {
        var boidIdx = typeof debugSnapshot.boidIndex === 'number' && Number.isFinite(debugSnapshot.boidIndex)
          ? Math.max(0, Math.round(debugSnapshot.boidIndex))
          : 0;
        var neighborCount = Array.isArray(debugSnapshot.neighborIndices)
          ? debugSnapshot.neighborIndices.length
          : 0;
        text = '追踪 #' + (boidIdx + 1) + ' · 视野邻鸟 ' + neighborCount + ' 只 · 点击任意鸟只可切换追踪对象';
      } else {
        var fallbackIdx = (this.engine && this.engine.config && Number.isFinite(this.engine.config.debugBoidIndex))
          ? Math.max(0, Math.round(this.engine.config.debugBoidIndex))
          : 0;
        text = '追踪 #' + (fallbackIdx + 1) + ' · 视野邻鸟 0 只 · 点击任意鸟只可切换追踪对象';
      }

      if (text !== this._lastDebugText) {
        this._lastDebugText = text;
        this._els.debugReadout.textContent = text;
      }
    }

    syncFromState() {
      var cfg = (this.engine && this.engine.config)
        ? this.engine.config
        : (BoidsSim.DEFAULT_CONFIG || {});
      var els = this._els;

      for (var i = 0; i < els.sliders.length; i++) {
        var entry = els.sliders[i];
        var val = cfg[entry.spec.key];
        if (val === undefined || val === null) continue;
        var num = Number(val);
        if (!Number.isFinite(num)) continue;

        if (entry.inputEl) {
          entry.inputEl.value = String(num);
          updateSliderTrackFill(entry.inputEl, num);
        }
        if (entry.valEl) {
          entry.valEl.textContent = entry.spec.format(num);
        }
      }

      var mode = this._currentMode;
      if (this.interaction) {
        if (typeof this.interaction.getMode === 'function') {
          mode = this.interaction.getMode();
        } else if (typeof this.interaction.mode === 'string') {
          mode = this.interaction.mode;
        }
      }
      this._applyModeUI(mode);

      this._applyDebugUI(!!cfg.debugMode);

      var liveBoidCount = (this.engine && Array.isArray(this.engine.boids))
        ? this.engine.boids.length
        : (Number.isFinite(Number(cfg.boidCount)) ? Number(cfg.boidCount) : 420);
      this._renderBoidCount(liveBoidCount);

      this._renderObstacleCount(this._getObstacleCount());
    }

    updateTelemetry(fps, boidCount, obstacleCount, debugSnapshot) {
      if (typeof fps === 'number' && Number.isFinite(fps)) {
        var fpsText = Math.max(0, Math.round(fps)) + ' FPS';
        if (fpsText !== this._lastFpsText && this._els.hudFps) {
          this._lastFpsText = fpsText;
          this._els.hudFps.textContent = fpsText;
        }
      }

      if (typeof boidCount === 'number' && Number.isFinite(boidCount)) {
        this._renderBoidCount(boidCount);
      }

      if (typeof obstacleCount === 'number' && Number.isFinite(obstacleCount)) {
        this._renderObstacleCount(obstacleCount);
      }

      var debugActive = !!(this.engine && this.engine.config && this.engine.config.debugMode);
      if (debugActive || debugSnapshot) {
        this._renderDebugReadout(debugSnapshot);
      }
    }

    destroy() {
      if (typeof document !== 'undefined') {
        document.removeEventListener('keydown', this._boundKeyDown);
      }
      var targets = [this._els.panel, this._els.hudTelemetry];
      for (var t = 0; t < targets.length; t++) {
        var el = targets[t];
        if (!el) continue;
        for (var i = 0; i < STOP_PROPAGATION_EVENTS.length; i++) {
          el.removeEventListener(STOP_PROPAGATION_EVENTS[i], stopEventPropagation);
        }
      }
    }
  }

  BoidsSim.UIController = UIController;
})(typeof window !== 'undefined' ? window : globalThis);
