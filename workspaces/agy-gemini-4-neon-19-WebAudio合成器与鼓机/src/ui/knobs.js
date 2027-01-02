/**
 * TR-808 Workstation — Module 3C: Tactile Rotary Knob Control
 * Pure Vanilla JS (zero external dependencies, zero ES module syntax, single-file safe)
 *
 * Exports on window.TR808:
 *   - TR808.RotaryKnob
 */
(function (global) {
  'use strict';

  var TR808 = (global.TR808 = global.TR808 || {});

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MIN_ANGLE = -135;
  var MAX_ANGLE = 135;
  var ANGLE_SPAN = MAX_ANGLE - MIN_ANGLE; // 270 deg
  var ARC_CX = 32;
  var ARC_CY = 32;
  var ARC_RADIUS = 26;
  var ARC_LENGTH = ARC_RADIUS * Math.PI * 1.5; // 270 deg circumference (~122.522)
  var ARC_LENGTH_STR = ARC_LENGTH.toFixed(3);

  var DRAG_SENSITIVITY = 140;
  var DRAG_FINE_SENSITIVITY = 420;
  var WHEEL_STEP_NORM = 0.03;
  var WHEEL_FINE_STEP_NORM = 0.008;
  var KEY_STEP_NORM = 0.02;
  var KEY_FINE_STEP_NORM = 0.005;
  var KEY_PAGE_NORM = 0.1;

  var COLOR_PALETTE = {
    orange: '#ff6a1a',
    red: '#e53935',
    yellow: '#f5c518',
    amber: '#ffab00',
    green: '#39ff88',
    cream: '#f0e6d2'
  };

  var VALID_SIZES = {
    sm: true,
    md: true,
    lg: true
  };

  var knobInstanceCounter = 0;

  function isFiniteNumber(val) {
    return typeof val === 'number' && Number.isFinite(val);
  }

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function getDecimalPlaces(num) {
    if (!isFiniteNumber(num)) return 0;
    var str = String(num).toLowerCase();
    var expIdx = str.indexOf('e');
    var exp = 0;
    var mantissa = str;
    if (expIdx !== -1) {
      exp = parseInt(str.slice(expIdx + 1), 10) || 0;
      mantissa = str.slice(0, expIdx);
    }
    var dotIdx = mantissa.indexOf('.');
    var fracLen = dotIdx !== -1 ? mantissa.length - dotIdx - 1 : 0;
    return Math.max(0, Math.min(10, fracLen - exp));
  }

  function polarToCartesian(cx, cy, radius, angleDeg) {
    var rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad)
    };
  }

  function buildArcPath(cx, cy, radius, startAngleDeg, endAngleDeg) {
    var start = polarToCartesian(cx, cy, radius, startAngleDeg);
    var end = polarToCartesian(cx, cy, radius, endAngleDeg);
    var largeArcFlag = Math.abs(endAngleDeg - startAngleDeg) > 180 ? 1 : 0;
    return (
      'M ' +
      start.x.toFixed(3) +
      ' ' +
      start.y.toFixed(3) +
      ' A ' +
      radius +
      ' ' +
      radius +
      ' 0 ' +
      largeArcFlag +
      ' 1 ' +
      end.x.toFixed(3) +
      ' ' +
      end.y.toFixed(3)
    );
  }

  var ARC_PATH_D = buildArcPath(ARC_CX, ARC_CY, ARC_RADIUS, MIN_ANGLE, MAX_ANGLE);

  function createSvgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          el.setAttribute(key, String(attrs[key]));
        }
      }
    }
    return el;
  }

  class RotaryKnob {
    constructor(containerEl, options = {}) {
      var target =
        typeof containerEl === 'string'
          ? document.querySelector(containerEl)
          : containerEl;

      if (!target || typeof target.appendChild !== 'function') {
        throw new TypeError('TR808.RotaryKnob requires a valid DOM container element.');
      }

      var opts = options || {};
      knobInstanceCounter += 1;

      this.containerEl = target;
      this.id = opts.id !== undefined && opts.id !== null && String(opts.id) !== ''
        ? String(opts.id)
        : 'knob-' + knobInstanceCounter;
      this.label = opts.label !== undefined && opts.label !== null ? String(opts.label) : '';

      var rawMin = isFiniteNumber(opts.min) ? opts.min : 0;
      var rawMax = isFiniteNumber(opts.max) ? opts.max : 1;
      if (rawMax < rawMin) {
        var tmp = rawMin;
        rawMin = rawMax;
        rawMax = tmp;
      }

      this.min = rawMin;
      this.max = rawMax;
      this.step = isFiniteNumber(opts.step) && opts.step > 0 ? opts.step : null;
      this._stepPrecision = this.step !== null
        ? Math.max(getDecimalPlaces(this.step), getDecimalPlaces(this.min))
        : null;

      this.scale = opts.scale === 'log' ? 'log' : 'linear';
      this._useLogScale = this.scale === 'log' && this.min > 0 && this.max > this.min;

      this.unit = typeof opts.unit === 'string' ? opts.unit : '';
      this.color = Object.prototype.hasOwnProperty.call(COLOR_PALETTE, opts.color)
        ? opts.color
        : 'orange';
      this.size = VALID_SIZES[opts.size] ? opts.size : 'md';

      this.formatValue = typeof opts.formatValue === 'function' ? opts.formatValue : null;
      this.onChange = typeof opts.onChange === 'function' ? opts.onChange : null;

      var initialVal = isFiniteNumber(opts.value) ? opts.value : this.min;
      this.value = this._sanitizeValue(initialVal);

      var defaultVal = isFiniteNumber(opts.defaultValue) ? opts.defaultValue : this.value;
      this.defaultValue = this._sanitizeValue(defaultVal);

      this._isDragging = false;
      this._activePointerId = null;
      this._startY = 0;
      this._lastY = 0;
      this._startNorm = this.getNormalized();
      this._dragNorm = this._startNorm;
      this._destroyed = false;

      this._buildDom();
      this._bindEvents();
      this._updateVisuals();
    }

    _sanitizeValue(val) {
      var num = Number(val);
      if (!Number.isFinite(num)) {
        return isFiniteNumber(this.value) ? this.value : this.min;
      }

      var clamped = clamp(num, this.min, this.max);
      if (this.step !== null) {
        var steps = Math.round((clamped - this.min) / this.step);
        var snapped = this.min + steps * this.step;
        if (this._stepPrecision !== null) {
          snapped = Number(snapped.toFixed(this._stepPrecision));
        }
        clamped = clamp(snapped, this.min, this.max);
      }

      if (clamped === 0) {
        clamped = 0; // avoid -0
      }
      return clamped;
    }

    _valueToNorm(val) {
      if (this.max === this.min) return 0;
      var clamped = clamp(val, this.min, this.max);
      if (this._useLogScale) {
        if (clamped <= this.min) return 0;
        if (clamped >= this.max) return 1;
        return clamp(Math.log(clamped / this.min) / Math.log(this.max / this.min), 0, 1);
      }
      return clamp((clamped - this.min) / (this.max - this.min), 0, 1);
    }

    _normToValue(norm) {
      var t = clamp(Number(norm), 0, 1);
      if (!Number.isFinite(t)) return this.value;
      if (this.max === this.min) return this.min;
      if (t <= 0) return this.min;
      if (t >= 1) return this.max;

      if (this._useLogScale) {
        return this.min * Math.pow(this.max / this.min, t);
      }
      return this.min + t * (this.max - this.min);
    }

    _formatDisplayValue(val) {
      if (this.formatValue) {
        return String(this.formatValue(val));
      }

      var unit = this.unit;
      if (unit === 'Hz') {
        if (Math.abs(val) >= 1000) {
          return (val / 1000).toFixed(1) + 'kHz';
        }
        return Math.round(val) + 'Hz';
      }

      if (this.step !== null) {
        var decimals = getDecimalPlaces(this.step);
        return val.toFixed(decimals) + unit;
      }

      var span = Math.abs(this.max - this.min);
      if (span >= 100) {
        return Math.round(val) + unit;
      }
      if (span >= 10) {
        return val.toFixed(1) + unit;
      }
      if (span >= 1) {
        if (Math.abs(val) > 0 && Math.abs(val) < 0.05) {
          return val.toFixed(3) + unit;
        }
        return val.toFixed(2) + unit;
      }
      return val.toFixed(3) + unit;
    }

    _formatAriaValueNow(val) {
      if (this.step !== null && this._stepPrecision !== null) {
        return String(Number(val.toFixed(this._stepPrecision)));
      }
      var span = Math.abs(this.max - this.min);
      var decimals = span < 0.1 ? 6 : 4;
      return String(Number(val.toFixed(decimals)));
    }

    _buildDom() {
      var accentHex = COLOR_PALETTE[this.color] || COLOR_PALETTE.orange;

      var root = document.createElement('div');
      root.className = 'knob-unit knob-size-' + this.size + ' knob-color-' + this.color;
      root.setAttribute('data-knob-id', this.id);
      root.style.setProperty('--knob-accent', accentHex);

      var dial = document.createElement('div');
      dial.className = 'knob-dial';
      dial.setAttribute('role', 'slider');
      dial.setAttribute('tabindex', '0');
      dial.setAttribute('aria-label', this.label || this.id);
      dial.setAttribute('aria-valuemin', String(this.min));
      dial.setAttribute('aria-valuemax', String(this.max));
      dial.setAttribute('aria-orientation', 'vertical');
      dial.title = (this.label ? this.label + ' — ' : '') +
        'Drag up/down, scroll, Shift for fine control, double-click to reset';
      dial.style.touchAction = 'none';

      var svg = createSvgEl('svg', {
        class: 'knob-svg',
        viewBox: '0 0 64 64',
        focusable: 'false',
        'aria-hidden': 'true'
      });

      // Subtle hardware scale ticks (-135 deg to +135 deg, 11 ticks)
      var ticksGroup = createSvgEl('g', { class: 'knob-ticks' });
      var tickCount = 11;
      for (var i = 0; i < tickCount; i++) {
        var tickAngle = MIN_ANGLE + (ANGLE_SPAN * i) / (tickCount - 1);
        var isMajor = i === 0 || i === 5 || i === tickCount - 1;
        var p1 = polarToCartesian(ARC_CX, ARC_CY, isMajor ? 29.0 : 29.8, tickAngle);
        var p2 = polarToCartesian(ARC_CX, ARC_CY, isMajor ? 31.6 : 31.4, tickAngle);
        var tick = createSvgEl('line', {
          class: isMajor ? 'knob-tick knob-tick-major' : 'knob-tick',
          x1: p1.x.toFixed(2),
          y1: p1.y.toFixed(2),
          x2: p2.x.toFixed(2),
          y2: p2.y.toFixed(2),
          stroke: isMajor ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)',
          'stroke-width': isMajor ? '1.2' : '0.9',
          'stroke-linecap': 'round'
        });
        ticksGroup.appendChild(tick);
      }
      svg.appendChild(ticksGroup);

      // Background dark track arc (270 deg)
      var trackArc = createSvgEl('path', {
        class: 'knob-arc-track',
        d: ARC_PATH_D,
        fill: 'none',
        stroke: 'rgba(255, 255, 255, 0.12)',
        'stroke-width': '3.6',
        'stroke-linecap': 'round'
      });
      svg.appendChild(trackArc);

      // Active illuminated value arc
      var valueArc = createSvgEl('path', {
        class: 'knob-arc-value',
        d: ARC_PATH_D,
        fill: 'none',
        stroke: accentHex,
        'stroke-width': '3.6',
        'stroke-linecap': 'round',
        'stroke-dasharray': ARC_LENGTH_STR,
        'stroke-dashoffset': ARC_LENGTH_STR
      });
      valueArc.style.strokeDasharray = ARC_LENGTH_STR;
      svg.appendChild(valueArc);

      dial.appendChild(svg);

      // Inner knurled rotating cap + indicator line
      var cap = document.createElement('div');
      cap.className = 'knob-cap';

      var pointer = document.createElement('span');
      pointer.className = 'knob-pointer';
      cap.appendChild(pointer);
      dial.appendChild(cap);

      // Silkscreen label & monospace readout
      var labelEl = document.createElement('span');
      labelEl.className = 'knob-label';
      labelEl.textContent = this.label;

      var valueEl = document.createElement('span');
      valueEl.className = 'knob-value';

      root.appendChild(dial);
      root.appendChild(labelEl);
      root.appendChild(valueEl);

      this.containerEl.appendChild(root);

      this._rootEl = root;
      this._dialEl = dial;
      this._svgEl = svg;
      this._trackArcEl = trackArc;
      this._valueArcEl = valueArc;
      this._capEl = cap;
      this._pointerEl = pointer;
      this._labelEl = labelEl;
      this._valueEl = valueEl;

      // Public DOM element references
      this.el = root;
      this.dialEl = dial;
    }

    _updateVisuals() {
      var norm = this.getNormalized();
      var angle = MIN_ANGLE + norm * ANGLE_SPAN;
      var offset = ARC_LENGTH * (1 - norm);
      var offsetStr = offset.toFixed(3);
      var angleStr = angle.toFixed(2);
      var formattedText = this._formatDisplayValue(this.value);

      this._capEl.style.transform = 'rotate(' + angleStr + 'deg)';

      this._valueArcEl.setAttribute('stroke-dashoffset', offsetStr);
      this._valueArcEl.style.strokeDashoffset = offsetStr;
      this._valueArcEl.style.opacity = norm <= 0.0005 ? '0' : '';

      this._rootEl.style.setProperty('--knob-norm', norm.toFixed(4));
      this._rootEl.style.setProperty('--knob-angle', angleStr + 'deg');

      this._valueEl.textContent = formattedText;

      this._dialEl.setAttribute('aria-valuenow', this._formatAriaValueNow(this.value));
      this._dialEl.setAttribute('aria-valuetext', formattedText);
    }

    _bindEvents() {
      var self = this;

      this._onPointerDown = function (e) {
        if (self._destroyed) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;

        e.preventDefault();

        if (typeof self._dialEl.focus === 'function') {
          try {
            self._dialEl.focus({ preventScroll: true });
          } catch (_) {
            self._dialEl.focus();
          }
        }

        self._isDragging = true;
        self._activePointerId = e.pointerId !== undefined ? e.pointerId : null;
        self._startY = e.clientY;
        self._lastY = e.clientY;
        self._startNorm = self.getNormalized();
        self._dragNorm = self._startNorm;

        self._rootEl.classList.add('is-dragging');
        self._dialEl.classList.add('is-dragging');

        if (typeof self._dialEl.setPointerCapture === 'function' && self._activePointerId !== null) {
          try {
            self._dialEl.setPointerCapture(self._activePointerId);
          } catch (_) {}
        }

        global.addEventListener('pointermove', self._onPointerMove);
        global.addEventListener('pointerup', self._onPointerUp);
        global.addEventListener('pointercancel', self._onPointerUp);
        global.addEventListener('blur', self._onWindowBlur);
      };

      this._onPointerMove = function (e) {
        if (!self._isDragging || self._destroyed) return;
        if (
          self._activePointerId !== null &&
          e.pointerId !== undefined &&
          e.pointerId !== self._activePointerId
        ) {
          return;
        }

        var dy = self._lastY - e.clientY; // dragging UP increases value
        self._lastY = e.clientY;
        if (dy === 0) return;

        var sensitivity = e.shiftKey ? DRAG_FINE_SENSITIVITY : DRAG_SENSITIVITY;
        self._dragNorm = clamp(self._dragNorm + dy / sensitivity, 0, 1);
        self.setNormalized(self._dragNorm, true);
      };

      this._onPointerUp = function (e) {
        if (!self._isDragging) return;
        if (
          e &&
          self._activePointerId !== null &&
          e.pointerId !== undefined &&
          e.pointerId !== self._activePointerId
        ) {
          return;
        }
        self._endDrag();
      };

      this._onWindowBlur = function () {
        if (self._isDragging) {
          self._endDrag();
        }
      };

      this._onWheel = function (e) {
        if (self._destroyed) return;
        if (e.deltaY === 0) return;

        e.preventDefault();

        var dir = e.deltaY < 0 ? 1 : -1; // scroll up increases value
        var deltaNorm = e.shiftKey ? WHEEL_FINE_STEP_NORM : WHEEL_STEP_NORM;
        self._nudgeByNormalized(dir * deltaNorm, dir);
      };

      this._onDblClick = function (e) {
        if (self._destroyed) return;
        e.preventDefault();
        self.reset(true);
      };

      this._onKeyDown = function (e) {
        if (self._destroyed) return;

        switch (e.key) {
          case 'ArrowUp':
          case 'ArrowRight':
            e.preventDefault();
            if (self.step !== null) {
              self.setValue(self.value + self.step, true);
            } else {
              var upDelta = e.shiftKey ? KEY_FINE_STEP_NORM : KEY_STEP_NORM;
              self.setNormalized(self.getNormalized() + upDelta, true);
            }
            break;

          case 'ArrowDown':
          case 'ArrowLeft':
            e.preventDefault();
            if (self.step !== null) {
              self.setValue(self.value - self.step, true);
            } else {
              var downDelta = e.shiftKey ? KEY_FINE_STEP_NORM : KEY_STEP_NORM;
              self.setNormalized(self.getNormalized() - downDelta, true);
            }
            break;

          case 'PageUp':
            e.preventDefault();
            self._nudgeByNormalized(KEY_PAGE_NORM, 1);
            break;

          case 'PageDown':
            e.preventDefault();
            self._nudgeByNormalized(-KEY_PAGE_NORM, -1);
            break;

          case 'Home':
            e.preventDefault();
            self.setValue(self.min, true);
            break;

          case 'End':
            e.preventDefault();
            self.setValue(self.max, true);
            break;

          default:
            break;
        }
      };

      this._dialEl.addEventListener('pointerdown', this._onPointerDown);
      this._dialEl.addEventListener('wheel', this._onWheel, { passive: false });
      this._dialEl.addEventListener('dblclick', this._onDblClick);
      this._dialEl.addEventListener('keydown', this._onKeyDown);
    }

    _nudgeByNormalized(deltaNorm, dir) {
      var targetNorm = clamp(this.getNormalized() + deltaNorm, 0, 1);
      var candidate = this._sanitizeValue(this._normToValue(targetNorm));
      // Guarantee stepped knobs never get stuck on coarse steps during wheel/PageUp/PageDown
      if (this.step !== null && candidate === this.value) {
        if (dir > 0 && this.value < this.max) {
          candidate = this._sanitizeValue(this.value + this.step);
        } else if (dir < 0 && this.value > this.min) {
          candidate = this._sanitizeValue(this.value - this.step);
        }
      }
      this.setValue(candidate, true);
    }

    _endDrag() {
      if (!this._isDragging) return;

      if (
        this._dialEl &&
        typeof this._dialEl.releasePointerCapture === 'function' &&
        this._activePointerId !== null
      ) {
        try {
          if (
            typeof this._dialEl.hasPointerCapture !== 'function' ||
            this._dialEl.hasPointerCapture(this._activePointerId)
          ) {
            this._dialEl.releasePointerCapture(this._activePointerId);
          }
        } catch (_) {}
      }

      global.removeEventListener('pointermove', this._onPointerMove);
      global.removeEventListener('pointerup', this._onPointerUp);
      global.removeEventListener('pointercancel', this._onPointerUp);
      global.removeEventListener('blur', this._onWindowBlur);

      if (this._rootEl) {
        this._rootEl.classList.remove('is-dragging');
      }
      if (this._dialEl) {
        this._dialEl.classList.remove('is-dragging');
      }

      this._isDragging = false;
      this._activePointerId = null;
    }

    setValue(val, emitChange = false) {
      if (this._destroyed) return this.value;

      var nextVal = this._sanitizeValue(val);
      var epsilon = 1e-12 * Math.max(1, Math.abs(this.max - this.min));
      var changed = Math.abs(nextVal - this.value) > epsilon;

      this.value = nextVal;
      this._updateVisuals();

      if (emitChange && changed && this.onChange) {
        this.onChange(this.value, this);
      }

      return this.value;
    }

    setNormalized(norm, emitChange = false) {
      if (this._destroyed) return this.value;
      var val = this._normToValue(norm);
      return this.setValue(val, emitChange);
    }

    getValue() {
      return this.value;
    }

    getNormalized() {
      return this._valueToNorm(this.value);
    }

    reset(emitChange = true) {
      if (this._destroyed) return this.value;
      var shouldEmit = emitChange !== undefined ? Boolean(emitChange) : true;
      return this.setValue(this.defaultValue, shouldEmit);
    }

    destroy() {
      if (this._destroyed) return;

      this._endDrag();

      if (this._dialEl) {
        this._dialEl.removeEventListener('pointerdown', this._onPointerDown);
        this._dialEl.removeEventListener('wheel', this._onWheel);
        this._dialEl.removeEventListener('dblclick', this._onDblClick);
        this._dialEl.removeEventListener('keydown', this._onKeyDown);
      }

      if (this._rootEl && this._rootEl.parentNode) {
        this._rootEl.parentNode.removeChild(this._rootEl);
      }

      this._destroyed = true;
    }
  }

  TR808.RotaryKnob = RotaryKnob;
})(typeof window !== 'undefined' ? window : globalThis);
