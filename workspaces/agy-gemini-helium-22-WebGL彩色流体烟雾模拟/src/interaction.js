(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  var SEGMENT_SPLIT_THRESHOLD = 0.012;
  var SEGMENT_STEP_SPACING = 0.011;
  var MIN_MOVE_DIST = 0.0005;
  var MAX_SUBDIVISIONS = 8;
  var MAX_VEL_FLOAT = 680.0;
  var MAX_VEL_PACKED = 115.0;
  var TOUCH_MOUSE_GUARD_MS = 450;
  var TOUCH_HUE_OFFSET = 0.21;
  var HOLD_FORCE_MULT = 1.35;
  var HOLD_BRIGHTNESS_MULT = 1.18;

  function clamp(val, minVal, maxVal) {
    if (val < minVal) return minVal;
    if (val > maxVal) return maxVal;
    return val;
  }

  function finiteOr(val, fallback) {
    return typeof val === 'number' && isFinite(val) ? val : fallback;
  }

  function isEditableTarget(target) {
    if (!target || typeof target !== 'object') return false;
    var tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    return !!target.isContentEditable;
  }

  function wrapHue(h) {
    var m = h % 1.0;
    return m < 0 ? m + 1.0 : m;
  }

  function randomBurstCount() {
    return 3 + Math.floor(Math.random() * 3);
  }

  function Interaction(canvas, engine, options) {
    if (!(this instanceof Interaction)) {
      return new Interaction(canvas, engine, options);
    }

    this.canvas = canvas;
    this.engine = engine;
    this.options = options || {};

    this._disposed = false;
    this._hasInteracted = false;
    this._lastTouchTime = 0;

    this._mouseHue = Math.random();
    this._baseTouchHue = (this._mouseHue + 0.17) % 1.0;

    this._mouse = {
      isDown: false,
      hasPrev: false,
      lastX: 0.5,
      lastY: 0.5
    };

    this._touches = Object.create(null);
    this._followQueue = [];

    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onMouseLeave = this._handleMouseLeave.bind(this);

    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchMove = this._handleTouchMove.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);
    this._onTouchCancel = this._handleTouchCancel.bind(this);

    this._onKeyDown = this._handleKeyDown.bind(this);

    this._attachListeners();
  }

  Interaction.prototype._attachListeners = function () {
    if (this.canvas) {
      this.canvas.addEventListener('mousedown', this._onMouseDown);
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);

      this.canvas.addEventListener('touchstart', this._onTouchStart, { passive: false });
      this.canvas.addEventListener('touchmove', this._onTouchMove, { passive: false });
      this.canvas.addEventListener('touchend', this._onTouchEnd, { passive: false });
      this.canvas.addEventListener('touchcancel', this._onTouchCancel, { passive: false });
    }

    global.addEventListener('mouseup', this._onMouseUp);
    global.addEventListener('keydown', this._onKeyDown);
  };

  Interaction.prototype._canInject = function () {
    if (this._disposed || !this.engine) return false;
    if (!this.engine.ready || this.engine.contextLost) return false;
    if (this.engine.params && this.engine.params.paused) return false;
    return true;
  };

  Interaction.prototype._isPacked = function () {
    return !!(this.engine && this.engine.ext && this.engine.ext.usePackedUByte);
  };

  Interaction.prototype._isInkMode = function () {
    return !!(this.engine && this.engine.preset && this.engine.preset.mode === 'ink');
  };

  Interaction.prototype._sampleColor = function (hue, brightness) {
    var preset = this.engine && this.engine.preset;
    if (preset && typeof App.samplePresetColor === 'function') {
      return App.samplePresetColor(preset, hue, brightness);
    }
    return [0.2 * brightness, 0.8 * brightness, 1.0 * brightness];
  };

  Interaction.prototype._markFirstInteract = function () {
    if (this._hasInteracted || this._disposed) return;
    this._hasInteracted = true;
    if (typeof this.options.onFirstInteract === 'function') {
      this.options.onFirstInteract();
    }
  };

  Interaction.prototype._notifyBurst = function (count) {
    if (this._disposed) return;
    if (typeof this.options.onBurst === 'function') {
      this.options.onBurst(count);
    }
  };

  Interaction.prototype._toUV = function (clientX, clientY) {
    var rect = this.canvas ? this.canvas.getBoundingClientRect() : null;
    var w = rect && rect.width ? rect.width : (this.canvas && this.canvas.clientWidth ? this.canvas.clientWidth : 1);
    var h = rect && rect.height ? rect.height : (this.canvas && this.canvas.clientHeight ? this.canvas.clientHeight : 1);
    var left = rect ? rect.left : 0;
    var top = rect ? rect.top : 0;
    return {
      x: clamp((clientX - left) / w, 0.0, 1.0),
      y: clamp(1.0 - (clientY - top) / h, 0.0, 1.0),
      aspect: w / Math.max(1.0, h)
    };
  };

  Interaction.prototype._isSyntheticMouse = function () {
    return (Date.now() - this._lastTouchTime) < TOUCH_MOUSE_GUARD_MS;
  };

  Interaction.prototype._clampVelocity = function (vx, vy) {
    var maxVel = this._isPacked() ? MAX_VEL_PACKED : MAX_VEL_FLOAT;
    var mag = Math.sqrt(vx * vx + vy * vy);
    if (mag > maxVel && mag > 0.0) {
      var scale = maxVel / mag;
      return { vx: vx * scale, vy: vy * scale };
    }
    return { vx: vx, vy: vy };
  };

  Interaction.prototype._emitPointPop = function (x, y, hue, isBoosted) {
    if (!this._canInject()) return;
    var angle = Math.random() * Math.PI * 2.0;
    var speed = this._isPacked() ? 42.0 : 110.0;
    if (isBoosted) {
      speed *= 1.2;
    }
    var vel = this._clampVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    var baseBright = this._isInkMode() ? 0.56 : 0.48;
    var brightness = isBoosted ? baseBright * 1.15 : baseBright;
    var color = this._sampleColor(hue, brightness);
    this.engine.splat(x, y, vel.vx, vel.vy, color, isBoosted ? 0.92 : 0.78);
  };

  Interaction.prototype._emitSegment = function (prevX, prevY, currX, currY, aspect, hueRef, isBoosted) {
    if (!this._canInject()) return;

    var dx = currX - prevX;
    var dy = currY - prevY;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < MIN_MOVE_DIST) return;

    var steps = 1;
    if (dist > SEGMENT_SPLIT_THRESHOLD) {
      steps = Math.max(2, Math.min(MAX_SUBDIVISIONS, Math.ceil(dist / SEGMENT_STEP_SPACING)));
    }

    var baseForce = this.engine.params ? finiteOr(this.engine.params.splatForce, 6200.0) : 6200.0;
    var force = baseForce * (isBoosted ? HOLD_FORCE_MULT : 1.0);
    // Keep fast multi-step ribbons energetic without stacking full velocity N times.
    var velStepScale = steps > 1 ? 1.0 / Math.pow(steps, 0.55) : 1.0;
    var vel = this._clampVelocity(dx * force * aspect * velStepScale, dy * force * velStepScale);

    var baseBright = this._isInkMode() ? 0.50 : 0.42;
    var dyeStepScale = steps > 1 ? (1.0 / Math.pow(steps, 0.68)) : 1.0;
    var brightness = (isBoosted ? baseBright * 1.18 : baseBright) * dyeStepScale;
    var radiusScale = isBoosted ? 0.92 : 0.78;
    var stepDist = dist / steps;

    for (var i = 1; i <= steps; i++) {
      var t = i / steps;
      var sx = prevX + dx * t;
      var sy = prevY + dy * t;
      hueRef.hue = wrapHue(hueRef.hue + stepDist * 0.75);
      var color = this._sampleColor(hueRef.hue, brightness);
      this.engine.splat(sx, sy, vel.vx, vel.vy, color, radiusScale);
    }
  };

  Interaction.prototype._allocateTouchSlot = function () {
    var used = Object.create(null);
    for (var id in this._touches) {
      if (Object.prototype.hasOwnProperty.call(this._touches, id)) {
        used[this._touches[id].slot] = true;
      }
    }
    var slot = 0;
    while (used[slot]) {
      slot++;
    }
    return slot;
  };

  Interaction.prototype._handleMouseDown = function (e) {
    if (this._disposed || this._isSyntheticMouse()) return;
    if (typeof e.button === 'number' && e.button !== 0) return;

    this._mouse.isDown = true;
    var pos = this._toUV(e.clientX, e.clientY);
    this._mouse.lastX = pos.x;
    this._mouse.lastY = pos.y;
    this._mouse.hasPrev = true;

    this._markFirstInteract();
    this._mouseHue = wrapHue(this._mouseHue + 0.04);
    this._emitPointPop(pos.x, pos.y, this._mouseHue, true);
  };

  Interaction.prototype._handleMouseMove = function (e) {
    if (this._disposed || this._isSyntheticMouse()) return;

    var pos = this._toUV(e.clientX, e.clientY);
    if (!this._mouse.hasPrev) {
      this._mouse.lastX = pos.x;
      this._mouse.lastY = pos.y;
      this._mouse.hasPrev = true;
      return;
    }

    var prevX = this._mouse.lastX;
    var prevY = this._mouse.lastY;
    this._mouse.lastX = pos.x;
    this._mouse.lastY = pos.y;

    var dx = pos.x - prevX;
    var dy = pos.y - prevY;
    if (dx * dx + dy * dy < MIN_MOVE_DIST * MIN_MOVE_DIST) return;

    this._markFirstInteract();

    var hueRef = { hue: this._mouseHue };
    this._emitSegment(prevX, prevY, pos.x, pos.y, pos.aspect, hueRef, this._mouse.isDown);
    this._mouseHue = hueRef.hue;
  };

  Interaction.prototype._handleMouseUp = function () {
    this._mouse.isDown = false;
  };

  Interaction.prototype._handleMouseLeave = function () {
    this._mouse.hasPrev = false;
  };

  Interaction.prototype._handleTouchStart = function (e) {
    if (this._disposed) return;
    if (e.cancelable) {
      e.preventDefault();
    }
    this._lastTouchTime = Date.now();
    this._markFirstInteract();

    var list = e.changedTouches;
    if (!list) return;

    for (var i = 0; i < list.length; i++) {
      var touch = list[i];
      var id = String(touch.identifier);
      var slot = this._allocateTouchSlot();
      var pos = this._toUV(touch.clientX, touch.clientY);
      var hue = wrapHue(this._baseTouchHue + slot * TOUCH_HUE_OFFSET);
      this._touches[id] = {
        x: pos.x,
        y: pos.y,
        hue: hue,
        slot: slot
      };
      this._emitPointPop(pos.x, pos.y, hue, true);
    }
  };

  Interaction.prototype._handleTouchMove = function (e) {
    if (this._disposed) return;
    if (e.cancelable) {
      e.preventDefault();
    }
    this._lastTouchTime = Date.now();
    this._markFirstInteract();

    var list = e.changedTouches;
    if (!list) return;

    for (var i = 0; i < list.length; i++) {
      var touch = list[i];
      var id = String(touch.identifier);
      var pos = this._toUV(touch.clientX, touch.clientY);
      var state = this._touches[id];

      if (!state) {
        var slot = this._allocateTouchSlot();
        this._touches[id] = {
          x: pos.x,
          y: pos.y,
          hue: wrapHue(this._baseTouchHue + slot * TOUCH_HUE_OFFSET),
          slot: slot
        };
        continue;
      }

      var prevX = state.x;
      var prevY = state.y;
      state.x = pos.x;
      state.y = pos.y;

      this._emitSegment(prevX, prevY, pos.x, pos.y, pos.aspect, state, true);
    }
  };

  Interaction.prototype._handleTouchEnd = function (e) {
    if (this._disposed) return;
    this._lastTouchTime = Date.now();
    var list = e.changedTouches;
    if (!list) return;

    for (var i = 0; i < list.length; i++) {
      delete this._touches[String(list[i].identifier)];
    }
  };

  Interaction.prototype._handleTouchCancel = function (e) {
    this._handleTouchEnd(e);
  };

  Interaction.prototype._handleKeyDown = function (e) {
    if (this._disposed) return;
    if (e.code !== 'Space' && e.key !== ' ') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;

    e.preventDefault();
    if (e.repeat) return;

    this._markFirstInteract();
    this.triggerRandomBurst({ warmSteps: 3 });
  };

  Interaction.prototype.triggerOpeningBurst = function () {
    if (this._disposed || !this.engine || !this.engine.ready || this.engine.contextLost) {
      return 0;
    }

    var count = randomBurstCount();
    this.engine.multipleSplats(count, { warmSteps: 6 });

    // Schedule 1-2 gentle trailing wisps near the center swirl over ~0.35s
    this._followQueue = [];
    var wispCount = 1 + Math.floor(Math.random() * 2);
    var swirlDir = Math.random() < 0.5 ? 1.0 : -1.0;
    var baseAngle = Math.random() * Math.PI * 2.0;
    var isPacked = this._isPacked();
    var isInk = this._isInkMode();

    for (var i = 0; i < wispCount; i++) {
      var angle = baseAngle + i * (Math.PI * 0.92 + (Math.random() - 0.5) * 0.4);
      var r = 0.09 + Math.random() * 0.10;
      var x = clamp(0.5 + Math.cos(angle) * r, 0.25, 0.75);
      var y = clamp(0.5 + Math.sin(angle) * r, 0.25, 0.75);

      var inX = -Math.cos(angle);
      var inY = -Math.sin(angle);
      var tanX = -inY * swirlDir;
      var tanY = inX * swirlDir;
      var dirX = tanX * 0.85 + inX * 0.35;
      var dirY = tanY * 0.85 + inY * 0.35;
      var len = Math.sqrt(dirX * dirX + dirY * dirY) || 1.0;
      var speed = isPacked ? (62.0 + Math.random() * 24.0) : (145.0 + Math.random() * 75.0);

      this._followQueue.push({
        delay: i === 0 ? 0.14 : 0.31,
        elapsed: 0.0,
        x: x,
        y: y,
        dx: (dirX / len) * speed,
        dy: (dirY / len) * speed,
        hue: wrapHue(this._mouseHue + 0.18 + i * 0.36 + Math.random() * 0.08),
        brightness: isInk ? 0.72 : 0.80,
        radiusScale: 0.62 + Math.random() * 0.18
      });
    }

    return count;
  };

  Interaction.prototype.triggerRandomBurst = function (options) {
    if (this._disposed || !this.engine || !this.engine.ready || this.engine.contextLost) {
      return 0;
    }

    var opts = options || {};
    var warmSteps = typeof opts.warmSteps === 'number' && isFinite(opts.warmSteps)
      ? Math.max(0, Math.round(opts.warmSteps))
      : 3;
    var count = randomBurstCount();

    this.engine.multipleSplats(count, { warmSteps: warmSteps });
    if (this.engine.params && this.engine.params.paused && typeof this.engine.render === 'function') {
      this.engine.render();
    }

    this._notifyBurst(count);
    return count;
  };

  Interaction.prototype.tick = function (dt) {
    if (this._disposed || !this._followQueue.length) return;
    if (!this._canInject()) return;

    var stepDt = typeof dt === 'number' && isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    if (stepDt <= 0) return;

    var remaining = [];
    for (var i = 0; i < this._followQueue.length; i++) {
      var item = this._followQueue[i];
      item.elapsed += stepDt;
      if (item.elapsed >= item.delay) {
        var color = this._sampleColor(item.hue, item.brightness);
        this.engine.splat(item.x, item.y, item.dx, item.dy, color, item.radiusScale);
      } else {
        remaining.push(item);
      }
    }
    this._followQueue = remaining;
  };

  Interaction.prototype.dispose = function () {
    if (this._disposed) return;
    this._disposed = true;
    this._followQueue = [];
    this._touches = Object.create(null);

    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this._onMouseDown);
      this.canvas.removeEventListener('mousemove', this._onMouseMove);
      this.canvas.removeEventListener('mouseup', this._onMouseUp);
      this.canvas.removeEventListener('mouseleave', this._onMouseLeave);

      this.canvas.removeEventListener('touchstart', this._onTouchStart, { passive: false });
      this.canvas.removeEventListener('touchmove', this._onTouchMove, { passive: false });
      this.canvas.removeEventListener('touchend', this._onTouchEnd, { passive: false });
      this.canvas.removeEventListener('touchcancel', this._onTouchCancel, { passive: false });
    }

    global.removeEventListener('mouseup', this._onMouseUp);
    global.removeEventListener('keydown', this._onKeyDown);
  };

  App.Interaction = Interaction;
})(window);
