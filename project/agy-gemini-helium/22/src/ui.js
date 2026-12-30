(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  var HINT_AUTO_HIDE_MS = 5500;
  var DEFAULT_TOAST_MS = 2200;

  var SLIDER_SPECS = [
    {
      id: 'slider-density',
      param: 'densityDissipation',
      label: '流体消散速度',
      format: function (v) { return Number(v).toFixed(2); },
      fallback: { min: 0.0, max: 3.5, step: 0.01 }
    },
    {
      id: 'slider-velocity',
      param: 'velocityDissipation',
      label: '速度衰减',
      format: function (v) { return Number(v).toFixed(2); },
      fallback: { min: 0.0, max: 3.5, step: 0.01 }
    },
    {
      id: 'slider-vorticity',
      param: 'curl',
      label: '涡流卷曲强度',
      format: function (v) { return String(Math.round(Number(v))); },
      fallback: { min: 0, max: 60, step: 1 }
    },
    {
      id: 'slider-radius',
      param: 'splatRadius',
      label: '笔刷半径',
      format: function (v) { return Number(v).toFixed(2); },
      fallback: { min: 0.06, max: 0.85, step: 0.01 }
    }
  ];

  var ICON_SLIDERS =
    '<svg class="panel-toggle-icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<line x1="2.5" y1="4.5" x2="15.5" y2="4.5"/>' +
      '<circle class="knob knob-1" cx="6.2" cy="4.5" r="1.7" fill="currentColor" stroke="none"/>' +
      '<line x1="2.5" y1="9" x2="15.5" y2="9"/>' +
      '<circle class="knob knob-2" cx="11.8" cy="9" r="1.7" fill="currentColor" stroke="none"/>' +
      '<line x1="2.5" y1="13.5" x2="15.5" y2="13.5"/>' +
      '<circle class="knob knob-3" cx="7.6" cy="13.5" r="1.7" fill="currentColor" stroke="none"/>' +
    '</svg>';

  var ICON_PAUSE =
    '<svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
      '<rect x="4" y="3" width="2.6" height="10" rx="0.9"/>' +
      '<rect x="9.4" y="3" width="2.6" height="10" rx="0.9"/>' +
    '</svg>';

  var ICON_PLAY =
    '<svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4.6 3.1L12.4 8L4.6 12.9V3.1Z"/>' +
    '</svg>';

  var ICON_CLEAR =
    '<svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2.8 4.4H13.2"/>' +
      '<path d="M6.2 4.4V3.1C6.2 2.75 6.48 2.45 6.85 2.45H9.15C9.52 2.45 9.8 2.75 9.8 3.1V4.4"/>' +
      '<path d="M4.2 4.4L4.8 12.3C4.85 12.98 5.42 13.5 6.1 13.5H9.9C10.58 13.5 11.15 12.98 11.2 12.3L11.8 4.4"/>' +
    '</svg>';

  var ICON_SCREENSHOT =
    '<svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2.4 5.8C2.4 5.14 2.94 4.6 3.6 4.6H5.1L6.05 3.2H9.95L10.9 4.6H12.4C13.06 4.6 13.6 5.14 13.6 5.8V11.6C13.6 12.26 13.06 12.8 12.4 12.8H3.6C2.94 12.8 2.4 12.26 2.4 11.6V5.8Z"/>' +
      '<circle cx="8" cy="8.6" r="2.25"/>' +
    '</svg>';

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function createEl(tag, className, attrs) {
    var el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          el.setAttribute(key, attrs[key]);
        }
      }
    }
    return el;
  }

  function stopEventPropagation(e) {
    e.stopPropagation();
  }

  function getEngineSnapshot(engine) {
    if (!engine) {
      return { params: App.Defaults || {}, preset: App.getPreset ? App.getPreset('aurora') : null };
    }
    if (typeof engine.getParams === 'function') {
      var snap = engine.getParams();
      return {
        params: snap,
        preset: snap.preset || engine.preset || (App.getPreset ? App.getPreset(snap.presetId) : null)
      };
    }
    return {
      params: engine.params || App.Defaults || {},
      preset: engine.preset || (App.getPreset ? App.getPreset((engine.params || {}).presetId) : null)
    };
  }

  class UI {
    constructor(rootEl, engine, callbacks) {
      this.rootEl = rootEl;
      this.engine = engine || null;
      this.callbacks = callbacks || {};

      this._open = false;
      this._theme = 'dark';
      this._hintHidden = false;
      this._disposed = false;
      this._hintTimer = null;
      this._toastTimer = null;
      this._cleanups = [];

      this.toggleBtn = null;
      this.toggleLabel = null;
      this.panelEl = null;
      this.presetButtons = {};
      this.sliders = {};
      this.pauseBtn = null;
      this.pauseIconWrap = null;
      this.pauseLabel = null;
      this.clearBtn = null;
      this.screenshotBtn = null;
      this.hintEl = null;
      this.toastEl = null;

      if (!this.rootEl) {
        return;
      }

      this._build();
      this.syncFromEngine();
      this.setOpen(false);
      this._startHintTimer();
    }

    _listen(target, eventName, handler, options) {
      target.addEventListener(eventName, handler, options);
      this._cleanups.push(function () {
        target.removeEventListener(eventName, handler, options);
      });
    }

    _isolateCanvasEvents(el) {
      this._listen(el, 'mousedown', stopEventPropagation);
      this._listen(el, 'touchstart', stopEventPropagation, { passive: true });
      this._listen(el, 'pointerdown', stopEventPropagation);
      this._listen(el, 'wheel', stopEventPropagation, { passive: true });
    }

    _build() {
      var self = this;
      this.rootEl.textContent = '';

      // 1. Subtle gallery plaque (top-left)
      var plaque = createEl('div', 'brand-plaque', { 'aria-hidden': 'true' });
      var title = createEl('span', 'brand-title');
      title.textContent = '流光烟雾';
      var subtitle = createEl('span', 'brand-subtitle');
      subtitle.textContent = 'NAVIER-STOKES FLUID';
      plaque.appendChild(title);
      plaque.appendChild(subtitle);
      this.rootEl.appendChild(plaque);

      // 2. Floating toggle capsule (top-right)
      this.toggleBtn = createEl('button', 'panel-toggle', {
        id: 'panel-toggle',
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': 'control-panel'
      });
      this.toggleBtn.innerHTML = ICON_SLIDERS;
      this.toggleLabel = createEl('span', 'panel-toggle-label');
      this.toggleLabel.textContent = '控制';
      this.toggleBtn.appendChild(this.toggleLabel);
      this._isolateCanvasEvents(this.toggleBtn);
      this._listen(this.toggleBtn, 'click', function () {
        self.setOpen(!self._open);
        self.toggleBtn.blur();
      });
      this.rootEl.appendChild(this.toggleBtn);

      // 3. Collapsible floating control panel
      this.panelEl = createEl('div', 'control-panel', {
        id: 'control-panel',
        role: 'region',
        'aria-label': '流体控制面板',
        'data-open': 'false',
        'aria-hidden': 'true'
      });
      this._isolateCanvasEvents(this.panelEl);

      // Section 1: 配色预设
      var presetSection = createEl('section', 'panel-section');
      var presetHeading = createEl('h2', 'section-heading');
      presetHeading.textContent = '配色预设';
      presetSection.appendChild(presetHeading);

      var presetGrid = createEl('div', 'preset-grid');
      var presets = Array.isArray(App.Presets) ? App.Presets : [];
      for (var i = 0; i < presets.length; i++) {
        (function (preset) {
          var chip = createEl('button', 'preset-chip', {
            type: 'button',
            'data-preset': preset.id,
            'aria-pressed': 'false'
          });
          var swatch = createEl('span', 'preset-swatch', { 'aria-hidden': 'true' });
          if (preset.swatch) {
            swatch.style.background = preset.swatch;
          }
          var label = createEl('span', 'preset-label');
          label.textContent = preset.name || preset.id;
          chip.appendChild(swatch);
          chip.appendChild(label);

          self._listen(chip, 'click', function () {
            if (typeof self.callbacks.onPresetSelect === 'function') {
              self.callbacks.onPresetSelect(preset.id);
            }
            self.syncFromEngine();
            chip.blur();
          });

          self.presetButtons[preset.id] = chip;
          presetGrid.appendChild(chip);
        })(presets[i]);
      }
      presetSection.appendChild(presetGrid);
      this.panelEl.appendChild(presetSection);

      // Section 2: 流体参数
      var paramSection = createEl('section', 'panel-section');
      var paramHeading = createEl('h2', 'section-heading');
      paramHeading.textContent = '流体参数';
      paramSection.appendChild(paramHeading);

      var sliderList = createEl('div', 'slider-list');
      var limitsMap = App.SliderLimits || {};

      for (var s = 0; s < SLIDER_SPECS.length; s++) {
        (function (spec) {
          var limits = limitsMap[spec.param] || spec.fallback;
          var field = createEl('div', 'slider-field');

          var meta = createEl('div', 'slider-meta');
          var label = createEl('label', 'slider-label', { for: spec.id });
          label.textContent = spec.label;
          var readout = createEl('output', 'slider-value', { for: spec.id });
          readout.textContent = spec.format(limits.min);
          meta.appendChild(label);
          meta.appendChild(readout);

          var input = createEl('input', 'fluid-slider', {
            id: spec.id,
            type: 'range',
            'data-param': spec.param,
            min: String(limits.min),
            max: String(limits.max),
            step: String(limits.step),
            value: String(limits.min)
          });

          self._listen(input, 'input', function () {
            var val = parseFloat(input.value);
            self._updateSliderVisual(spec.param, val);
            if (typeof self.callbacks.onParamChange === 'function') {
              self.callbacks.onParamChange(spec.param, val);
            }
          });

          field.appendChild(meta);
          field.appendChild(input);
          sliderList.appendChild(field);

          self.sliders[spec.param] = {
            spec: spec,
            limits: limits,
            input: input,
            readout: readout
          };
        })(SLIDER_SPECS[s]);
      }

      paramSection.appendChild(sliderList);
      this.panelEl.appendChild(paramSection);

      // Section 3: 操作
      var actionSection = createEl('section', 'panel-section');
      var actionHeading = createEl('h2', 'section-heading');
      actionHeading.textContent = '操作';
      actionSection.appendChild(actionHeading);

      var actionRow = createEl('div', 'action-row');

      this.pauseBtn = createEl('button', 'action-btn', {
        id: 'btn-pause',
        type: 'button',
        'aria-pressed': 'false'
      });
      this.pauseIconWrap = createEl('span', '', { 'aria-hidden': 'true' });
      this.pauseIconWrap.style.display = 'inline-flex';
      this.pauseIconWrap.innerHTML = ICON_PAUSE;
      this.pauseLabel = createEl('span');
      this.pauseLabel.textContent = '暂停';
      this.pauseBtn.appendChild(this.pauseIconWrap);
      this.pauseBtn.appendChild(this.pauseLabel);
      this._listen(this.pauseBtn, 'click', function () {
        if (typeof self.callbacks.onTogglePause === 'function') {
          self.callbacks.onTogglePause();
        }
        self.pauseBtn.blur();
      });

      this.clearBtn = createEl('button', 'action-btn', {
        id: 'btn-clear',
        type: 'button'
      });
      var clearIconWrap = createEl('span', '', { 'aria-hidden': 'true' });
      clearIconWrap.style.display = 'inline-flex';
      clearIconWrap.innerHTML = ICON_CLEAR;
      var clearLabel = createEl('span');
      clearLabel.textContent = '清空画布';
      this.clearBtn.appendChild(clearIconWrap);
      this.clearBtn.appendChild(clearLabel);
      this._listen(this.clearBtn, 'click', function () {
        if (typeof self.callbacks.onClear === 'function') {
          self.callbacks.onClear();
        }
        self.clearBtn.blur();
      });

      this.screenshotBtn = createEl('button', 'action-btn action-btn--primary', {
        id: 'btn-screenshot',
        type: 'button'
      });
      var shotIconWrap = createEl('span', '', { 'aria-hidden': 'true' });
      shotIconWrap.style.display = 'inline-flex';
      shotIconWrap.innerHTML = ICON_SCREENSHOT;
      var shotLabel = createEl('span');
      shotLabel.textContent = '保存壁纸';
      this.screenshotBtn.appendChild(shotIconWrap);
      this.screenshotBtn.appendChild(shotLabel);
      this._listen(this.screenshotBtn, 'click', function () {
        if (typeof self.callbacks.onScreenshot === 'function') {
          self.callbacks.onScreenshot();
        }
        self.screenshotBtn.blur();
      });

      actionRow.appendChild(this.pauseBtn);
      actionRow.appendChild(this.clearBtn);
      actionRow.appendChild(this.screenshotBtn);
      actionSection.appendChild(actionRow);
      this.panelEl.appendChild(actionSection);

      // Subtle footer hint inside panel
      var footer = createEl('div', 'panel-footer');
      footer.textContent = '空格键随机喷射 · 触控多指绘流';
      this.panelEl.appendChild(footer);

      this.rootEl.appendChild(this.panelEl);

      // 4. Transient bottom interaction hint
      this.hintEl = createEl('div', 'interaction-hint', {
        id: 'interaction-hint'
      });
      this.hintEl.textContent = '移动鼠标扰动流体 · 空格键随机喷射';
      this.rootEl.appendChild(this.hintEl);

      // 5. Subtle status toast
      this.toastEl = createEl('div', 'ui-toast', {
        id: 'ui-toast',
        role: 'status',
        'aria-live': 'polite'
      });
      this.rootEl.appendChild(this.toastEl);

      // Close panel cleanly on Escape
      this._listen(global, 'keydown', function (e) {
        if (e.key === 'Escape' && self._open) {
          self.setOpen(false);
        }
      });
    }

    _updateSliderVisual(param, rawValue) {
      var entry = this.sliders[param];
      if (!entry) return;
      var min = entry.limits.min;
      var max = entry.limits.max;
      var num = Number(rawValue);
      if (!isFinite(num)) num = min;
      var clamped = clamp(num, min, max);
      var pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;
      entry.input.value = String(clamped);
      entry.input.style.setProperty('--pct', pct.toFixed(2) + '%');
      entry.readout.textContent = entry.spec.format(clamped);
    }

    _startHintTimer() {
      var self = this;
      if (this._hintTimer) {
        global.clearTimeout(this._hintTimer);
      }
      this._hintTimer = global.setTimeout(function () {
        self.hideHint();
      }, HINT_AUTO_HIDE_MS);
    }

    setOpen(open) {
      this._open = !!open;
      if (this.panelEl) {
        this.panelEl.setAttribute('data-open', this._open ? 'true' : 'false');
        this.panelEl.setAttribute('aria-hidden', this._open ? 'false' : 'true');
      }
      if (this.toggleBtn) {
        this.toggleBtn.setAttribute('aria-expanded', this._open ? 'true' : 'false');
      }
      if (this.toggleLabel) {
        this.toggleLabel.textContent = this._open ? '收起' : '控制';
      }
    }

    isOpen() {
      return this._open;
    }

    setTheme(theme) {
      var normalized = theme === 'light' ? 'light' : 'dark';
      this._theme = normalized;
      if (this.rootEl) {
        this.rootEl.setAttribute('data-theme', normalized);
      }
      if (document.documentElement) {
        document.documentElement.setAttribute('data-theme', normalized);
      }
    }

    updatePauseButton(paused) {
      var isPaused = !!paused;
      if (!this.pauseBtn) return;
      this.pauseBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
      if (this.pauseIconWrap) {
        this.pauseIconWrap.innerHTML = isPaused ? ICON_PLAY : ICON_PAUSE;
      }
      if (this.pauseLabel) {
        this.pauseLabel.textContent = isPaused ? '继续' : '暂停';
      }
    }

    syncFromEngine() {
      var snap = getEngineSnapshot(this.engine);
      var params = snap.params || {};
      var preset = snap.preset;
      var activePresetId = (preset && preset.id) || params.presetId || 'aurora';

      // Sync theme
      var theme = (preset && preset.uiTheme) || (activePresetId === 'ink' ? 'light' : 'dark');
      this.setTheme(theme);

      // Sync preset chips
      for (var id in this.presetButtons) {
        if (Object.prototype.hasOwnProperty.call(this.presetButtons, id)) {
          this.presetButtons[id].setAttribute('aria-pressed', id === activePresetId ? 'true' : 'false');
        }
      }

      // Sync sliders
      for (var i = 0; i < SLIDER_SPECS.length; i++) {
        var key = SLIDER_SPECS[i].param;
        var val = params[key];
        if (typeof val !== 'number' || !isFinite(val)) {
          val = (App.Defaults && typeof App.Defaults[key] === 'number')
            ? App.Defaults[key]
            : this.sliders[key].limits.min;
        }
        this._updateSliderVisual(key, val);
      }

      // Sync pause state
      this.updatePauseButton(!!params.paused);
    }

    hideHint() {
      if (this._hintHidden) return;
      this._hintHidden = true;
      if (this._hintTimer) {
        global.clearTimeout(this._hintTimer);
        this._hintTimer = null;
      }
      if (this.hintEl) {
        this.hintEl.classList.add('is-hidden');
      }
    }

    showToast(message, durationMs) {
      var self = this;
      if (!this.toastEl || this._disposed) return;

      // Avoid overlapping the bottom interaction hint pill
      this.hideHint();

      if (this._toastTimer) {
        global.clearTimeout(this._toastTimer);
        this._toastTimer = null;
      }

      this.toastEl.textContent = String(message == null ? '' : message);
      this.toastEl.classList.add('is-visible');

      var duration = typeof durationMs === 'number' && isFinite(durationMs) && durationMs > 0
        ? durationMs
        : DEFAULT_TOAST_MS;

      this._toastTimer = global.setTimeout(function () {
        if (self.toastEl) {
          self.toastEl.classList.remove('is-visible');
        }
        self._toastTimer = null;
      }, duration);
    }

    dispose() {
      if (this._disposed) return;
      this._disposed = true;

      if (this._hintTimer) {
        global.clearTimeout(this._hintTimer);
        this._hintTimer = null;
      }
      if (this._toastTimer) {
        global.clearTimeout(this._toastTimer);
        this._toastTimer = null;
      }

      for (var i = 0; i < this._cleanups.length; i++) {
        this._cleanups[i]();
      }
      this._cleanups = [];

      if (this.rootEl) {
        this.rootEl.textContent = '';
      }
    }
  }

  App.UI = UI;
})(window);
