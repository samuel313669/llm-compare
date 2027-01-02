// ============================================================================
// Pro 8-Ball Pool — Aiming, Cue Pullback Charging & Ball-in-Hand Input Module
// ============================================================================

class PoolInputController {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks || {};

    this.MIN_PULL_PX = 10;
    this.MAX_PULL_PX = 185;
    this.MIN_SHOT_POWER = 0.04;

    this.aimState = {
      angle: 0,
      power: 0,
      isDragging: false,
      showCue: false,
      strikeAnim: 0,
      lastStrikePower: 0,
      dragStartX: 0,
      dragStartY: 0,
    };

    this.ballInHandState = {
      active: false,
      x: TABLE.HEAD_SPOT.x,
      y: TABLE.HEAD_SPOT.y,
      valid: true,
    };

    this._lastCursor = '';
    this._activeTouchId = null;
    this._touchBallInHand = false;
    this._suppressNextContextMenu = false;
    this._suppressContextTimer = null;

    this._powerFillEl = typeof document !== 'undefined' ? document.getElementById('powerFill') : null;
    this._powerTextEl = typeof document !== 'undefined' ? document.getElementById('powerText') : null;

    this._onCanvasMouseDown = this._onCanvasMouseDown.bind(this);
    this._onCanvasMouseMove = this._onCanvasMouseMove.bind(this);
    this._onCanvasContextMenu = this._onCanvasContextMenu.bind(this);
    this._onWindowMouseDown = this._onWindowMouseDown.bind(this);
    this._onWindowMouseMove = this._onWindowMouseMove.bind(this);
    this._onWindowMouseUp = this._onWindowMouseUp.bind(this);
    this._onWindowContextMenu = this._onWindowContextMenu.bind(this);
    this._onWindowKeyDown = this._onWindowKeyDown.bind(this);
    this._onWindowBlur = this._onWindowBlur.bind(this);

    this._onCanvasTouchStart = this._onCanvasTouchStart.bind(this);
    this._onWindowTouchMove = this._onWindowTouchMove.bind(this);
    this._onWindowTouchEnd = this._onWindowTouchEnd.bind(this);
    this._onWindowTouchCancel = this._onWindowTouchCancel.bind(this);

    this._bindEvents();
  }

  _bindEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener('mousedown', this._onCanvasMouseDown);
    this.canvas.addEventListener('mousemove', this._onCanvasMouseMove);
    this.canvas.addEventListener('contextmenu', this._onCanvasContextMenu);

    window.addEventListener('mousedown', this._onWindowMouseDown);
    window.addEventListener('mousemove', this._onWindowMouseMove);
    window.addEventListener('mouseup', this._onWindowMouseUp);
    window.addEventListener('contextmenu', this._onWindowContextMenu);
    window.addEventListener('keydown', this._onWindowKeyDown);
    window.addEventListener('blur', this._onWindowBlur);

    this.canvas.addEventListener('touchstart', this._onCanvasTouchStart, { passive: false });
    window.addEventListener('touchmove', this._onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', this._onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', this._onWindowTouchCancel, { passive: false });
  }

  destroy() {
    if (this._suppressContextTimer) {
      clearTimeout(this._suppressContextTimer);
      this._suppressContextTimer = null;
    }
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this._onCanvasMouseDown);
      this.canvas.removeEventListener('mousemove', this._onCanvasMouseMove);
      this.canvas.removeEventListener('contextmenu', this._onCanvasContextMenu);
      this.canvas.removeEventListener('touchstart', this._onCanvasTouchStart);
    }
    window.removeEventListener('mousedown', this._onWindowMouseDown);
    window.removeEventListener('mousemove', this._onWindowMouseMove);
    window.removeEventListener('mouseup', this._onWindowMouseUp);
    window.removeEventListener('contextmenu', this._onWindowContextMenu);
    window.removeEventListener('keydown', this._onWindowKeyDown);
    window.removeEventListener('blur', this._onWindowBlur);
    window.removeEventListener('touchmove', this._onWindowTouchMove);
    window.removeEventListener('touchend', this._onWindowTouchEnd);
    window.removeEventListener('touchcancel', this._onWindowTouchCancel);
  }

  // --------------------------------------------------------------------------
  // Coordinate Mapping & Helper Guards
  // --------------------------------------------------------------------------
  clientToCanvas(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: TABLE.MID_X, y: TABLE.MID_Y };
    }
    return {
      x: ((clientX - rect.left) * TABLE.CANVAS_W) / rect.width,
      y: ((clientY - rect.top) * TABLE.CANVAS_H) / rect.height,
    };
  }

  clampBallInHand(x, y) {
    const R = TABLE.BALL_RADIUS;
    const minX = TABLE.PLAY_LEFT + R + 1;
    const maxX = TABLE.PLAY_RIGHT - R - 1;
    const minY = TABLE.PLAY_TOP + R + 1;
    const maxY = TABLE.PLAY_BOTTOM - R - 1;
    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }

  _getCueBall() {
    return typeof this.hooks.getCueBall === 'function' ? this.hooks.getCueBall() : null;
  }

  _getPhase() {
    return typeof this.hooks.getPhase === 'function' ? this.hooks.getPhase() : '';
  }

  _isHumanTurn() {
    return typeof this.hooks.isHumanTurn === 'function' ? Boolean(this.hooks.isHumanTurn()) : false;
  }

  _isValidCuePosition(x, y) {
    if (typeof this.hooks.isValidCuePosition === 'function') {
      return Boolean(this.hooks.isValidCuePosition(x, y));
    }
    return true;
  }

  _canHumanAim() {
    if (this._getPhase() !== 'aiming' || !this._isHumanTurn()) return false;
    const cue = this._getCueBall();
    return Boolean(cue && cue.state === 'active');
  }

  _isHumanBallInHand() {
    return this._getPhase() === 'ball_in_hand' && this._isHumanTurn();
  }

  syncPowerUI(powerValue) {
    const p = Math.max(0, Math.min(1, powerValue || 0));
    const pct = Math.round(p * 100);
    if (this._powerFillEl) {
      this._powerFillEl.style.width = `${pct}%`;
    }
    if (this._powerTextEl) {
      this._powerTextEl.textContent = `力度 ${pct}%`;
    }
  }

  // --------------------------------------------------------------------------
  // Core Aiming, Pullback & Ball-in-Hand Logic
  // --------------------------------------------------------------------------
  _updateAimAngle(x, y) {
    const cue = this._getCueBall();
    if (!cue || cue.state !== 'active') return;
    const dx = x - cue.x;
    const dy = y - cue.y;
    if (dx * dx + dy * dy > 1e-4) {
      this.aimState.angle = Math.atan2(dy, dx);
    }
  }

  _startDrag(x, y) {
    const cue = this._getCueBall();
    if (!cue || cue.state !== 'active') return;
    const dx = x - cue.x;
    const dy = y - cue.y;
    if (dx * dx + dy * dy > 4) {
      this.aimState.angle = Math.atan2(dy, dx);
    }
    this.aimState.isDragging = true;
    this.aimState.dragStartX = x;
    this.aimState.dragStartY = y;
    this.aimState.power = 0;
    this.syncPowerUI(0);
  }

  _updateDragPull(x, y) {
    if (!this.aimState.isDragging) return;
    if (!this._canHumanAim()) {
      this.cancelDrag(false);
      return;
    }
    const angle = this.aimState.angle;
    const pullDist =
      (x - this.aimState.dragStartX) * -Math.cos(angle) +
      (y - this.aimState.dragStartY) * -Math.sin(angle);

    if (pullDist <= this.MIN_PULL_PX) {
      this.aimState.power = 0;
    } else {
      this.aimState.power = Math.min(
        1,
        (pullDist - this.MIN_PULL_PX) / (this.MAX_PULL_PX - this.MIN_PULL_PX)
      );
    }
    this.syncPowerUI(this.aimState.power);
  }

  _finishDrag() {
    if (!this.aimState.isDragging) return;

    if (!this._canHumanAim()) {
      this.cancelDrag(false);
      return;
    }

    const angle = this.aimState.angle;
    const firedPower = this.aimState.power;
    this.aimState.isDragging = false;
    this.aimState.power = 0;
    this.syncPowerUI(0);

    if (firedPower >= this.MIN_SHOT_POWER) {
      const clampedPower = Math.min(1, firedPower);
      this.aimState.lastStrikePower = clampedPower;
      this.aimState.strikeAnim = 1.0;
      this.aimState.showCue = true;
      if (typeof this.hooks.onShoot === 'function') {
        this.hooks.onShoot(angle, clampedPower);
      }
    } else {
      if (typeof this.hooks.onCancelShot === 'function') {
        this.hooks.onCancelShot();
      }
    }
  }

  _updateBallInHandPreview(x, y) {
    const clamped = this.clampBallInHand(x, y);
    this.ballInHandState.active = true;
    this.ballInHandState.x = clamped.x;
    this.ballInHandState.y = clamped.y;
    this.ballInHandState.valid = this._isValidCuePosition(clamped.x, clamped.y);
  }

  _tryPlaceCueBall(x, y) {
    this._updateBallInHandPreview(x, y);
    if (!this.ballInHandState.valid) return false;

    const px = this.ballInHandState.x;
    const py = this.ballInHandState.y;
    this.ballInHandState.active = false;

    const dx = TABLE.FOOT_SPOT.x - px;
    const dy = TABLE.FOOT_SPOT.y - py;
    this.aimState.angle = dx * dx + dy * dy > 16 ? Math.atan2(dy, dx) : 0;
    this.aimState.power = 0;
    this.aimState.isDragging = false;
    this.syncPowerUI(0);

    if (typeof this.hooks.onPlaceCueBall === 'function') {
      this.hooks.onPlaceCueBall(px, py);
    }
    return true;
  }

  // --------------------------------------------------------------------------
  // Mouse & Keyboard Event Handlers
  // --------------------------------------------------------------------------
  _onCanvasMouseDown(e) {
    if (e.button === 2) {
      if (this.aimState.isDragging) {
        e.preventDefault();
        this._markSuppressContextMenu();
        this.cancelDrag(true);
      }
      return;
    }

    if (e.button !== 0) return;

    const pt = this.clientToCanvas(e.clientX, e.clientY);

    if (this._isHumanBallInHand()) {
      e.preventDefault();
      this._tryPlaceCueBall(pt.x, pt.y);
      return;
    }

    if (this._canHumanAim()) {
      e.preventDefault();
      this._startDrag(pt.x, pt.y);
    }
  }

  _onCanvasMouseMove(e) {
    if (this.aimState.isDragging) return;

    const pt = this.clientToCanvas(e.clientX, e.clientY);

    if (this._isHumanBallInHand()) {
      this._updateBallInHandPreview(pt.x, pt.y);
      return;
    }

    if (this._canHumanAim()) {
      this._updateAimAngle(pt.x, pt.y);
    }
  }

  _onCanvasContextMenu(e) {
    e.preventDefault();
    if (this.aimState.isDragging) {
      this.cancelDrag(true);
    }
  }

  _onWindowMouseDown(e) {
    if (e.button === 2 && this.aimState.isDragging) {
      e.preventDefault();
      this._markSuppressContextMenu();
      this.cancelDrag(true);
    }
  }

  _onWindowMouseMove(e) {
    if (!this.aimState.isDragging) return;
    const pt = this.clientToCanvas(e.clientX, e.clientY);
    this._updateDragPull(pt.x, pt.y);
  }

  _onWindowMouseUp(e) {
    if (e.button !== 0) return;
    if (!this.aimState.isDragging) return;
    this._finishDrag();
  }

  _onWindowContextMenu(e) {
    if (this._suppressNextContextMenu) {
      e.preventDefault();
      this._suppressNextContextMenu = false;
      if (this._suppressContextTimer) {
        clearTimeout(this._suppressContextTimer);
        this._suppressContextTimer = null;
      }
    }
  }

  _markSuppressContextMenu() {
    this._suppressNextContextMenu = true;
    if (this._suppressContextTimer) {
      clearTimeout(this._suppressContextTimer);
    }
    this._suppressContextTimer = setTimeout(() => {
      this._suppressNextContextMenu = false;
      this._suppressContextTimer = null;
    }, 350);
  }

  _onWindowKeyDown(e) {
    if (e.key === 'Escape') {
      if (this.aimState.isDragging) {
        e.preventDefault();
        this.cancelDrag(true);
      }
      return;
    }

    if ((e.key === 'g' || e.key === 'G' || e.code === 'KeyG') && !e.repeat) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (typeof this.hooks.onToggleAssist === 'function') {
        this.hooks.onToggleAssist();
      }
    }
  }

  _onWindowBlur() {
    if (this.aimState.isDragging) {
      this.cancelDrag(true);
    }
  }

  // --------------------------------------------------------------------------
  // Touch Event Handlers (mapped cleanly without double-firing mouse events)
  // --------------------------------------------------------------------------
  _findTouch(touchList, id) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  _onCanvasTouchStart(e) {
    if (e.touches.length >= 2) {
      if (this.aimState.isDragging) {
        e.preventDefault();
        this._activeTouchId = null;
        this.cancelDrag(true);
      }
      return;
    }

    if (this._activeTouchId !== null || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const pt = this.clientToCanvas(touch.clientX, touch.clientY);

    if (this._isHumanBallInHand()) {
      e.preventDefault();
      this._activeTouchId = touch.identifier;
      this._touchBallInHand = true;
      this._updateBallInHandPreview(pt.x, pt.y);
      return;
    }

    if (this._canHumanAim()) {
      e.preventDefault();
      this._activeTouchId = touch.identifier;
      this._touchBallInHand = false;
      this._startDrag(pt.x, pt.y);
    }
  }

  _onWindowTouchMove(e) {
    if (this._activeTouchId === null) return;
    const touch = this._findTouch(e.changedTouches, this._activeTouchId);
    if (!touch) return;

    const pt = this.clientToCanvas(touch.clientX, touch.clientY);

    if (this._touchBallInHand) {
      if (this._isHumanBallInHand()) {
        e.preventDefault();
        this._updateBallInHandPreview(pt.x, pt.y);
      } else {
        this._touchBallInHand = false;
        this._activeTouchId = null;
      }
      return;
    }

    if (this.aimState.isDragging) {
      e.preventDefault();
      this._updateDragPull(pt.x, pt.y);
    }
  }

  _onWindowTouchEnd(e) {
    if (this._activeTouchId === null) return;
    const touch = this._findTouch(e.changedTouches, this._activeTouchId);
    if (!touch) return;

    const pt = this.clientToCanvas(touch.clientX, touch.clientY);
    const wasBallInHand = this._touchBallInHand;
    this._activeTouchId = null;
    this._touchBallInHand = false;

    if (wasBallInHand) {
      if (this._isHumanBallInHand()) {
        e.preventDefault();
        this._tryPlaceCueBall(pt.x, pt.y);
      }
      return;
    }

    if (this.aimState.isDragging) {
      e.preventDefault();
      this._updateDragPull(pt.x, pt.y);
      this._finishDrag();
    }
  }

  _onWindowTouchCancel(e) {
    if (this._activeTouchId === null) return;
    const touch = this._findTouch(e.changedTouches, this._activeTouchId);
    if (!touch) return;

    this._activeTouchId = null;
    this._touchBallInHand = false;
    if (this.aimState.isDragging) {
      this.cancelDrag(true);
    }
  }

  // --------------------------------------------------------------------------
  // Frame Update & Clean State Reset API
  // --------------------------------------------------------------------------
  cancelDrag(notify = true) {
    const wasDragging = this.aimState.isDragging;
    this.aimState.isDragging = false;
    this.aimState.power = 0;
    this.syncPowerUI(0);
    if (wasDragging && notify && typeof this.hooks.onCancelShot === 'function') {
      this.hooks.onCancelShot();
    }
  }

  resetForTurn() {
    this.aimState.isDragging = false;
    this.aimState.power = 0;
    this.aimState.strikeAnim = 0;
    this.aimState.lastStrikePower = 0;
    this.aimState.showCue = false;
    this._activeTouchId = null;
    this._touchBallInHand = false;
    this.syncPowerUI(0);

    const clamped = this.clampBallInHand(TABLE.HEAD_SPOT.x, TABLE.HEAD_SPOT.y);
    this.ballInHandState.x = clamped.x;
    this.ballInHandState.y = clamped.y;
    this.ballInHandState.valid = this._isValidCuePosition(clamped.x, clamped.y);
    this.ballInHandState.active = this._isHumanBallInHand();

    const cue = this._getCueBall();
    if (cue && cue.state === 'active') {
      const dx = TABLE.FOOT_SPOT.x - cue.x;
      const dy = TABLE.FOOT_SPOT.y - cue.y;
      this.aimState.angle = dx * dx + dy * dy > 16 ? Math.atan2(dy, dx) : 0;
    } else {
      this.aimState.angle = 0;
    }
  }

  update(dt) {
    const safeDt = typeof dt === 'number' && dt > 0 ? Math.min(dt, 0.1) : 0;

    if (this.aimState.strikeAnim > 0) {
      this.aimState.strikeAnim = Math.max(0, this.aimState.strikeAnim - safeDt / 0.11);
      if (this.aimState.strikeAnim === 0) {
        this.aimState.lastStrikePower = 0;
      }
    }

    const cue = this._getCueBall();
    const cueActive = Boolean(cue && cue.state === 'active');
    const canAim = this._canHumanAim();
    const isHumanBallInHand = this._isHumanBallInHand();

    if (this.aimState.isDragging && !canAim) {
      this.cancelDrag(false);
    }

    this.aimState.showCue = canAim || (this.aimState.strikeAnim > 0 && cueActive);

    if (isHumanBallInHand) {
      if (!this.ballInHandState.active) {
        this.ballInHandState.active = true;
        const clamped = this.clampBallInHand(this.ballInHandState.x, this.ballInHandState.y);
        this.ballInHandState.x = clamped.x;
        this.ballInHandState.y = clamped.y;
      }
      this.ballInHandState.valid = this._isValidCuePosition(
        this.ballInHandState.x,
        this.ballInHandState.y
      );
    } else {
      this.ballInHandState.active = false;
    }

    let nextCursor = 'default';
    if (this.aimState.isDragging) {
      nextCursor = 'grabbing';
    } else if (isHumanBallInHand) {
      nextCursor = this.ballInHandState.valid ? 'grab' : 'not-allowed';
    } else if (canAim) {
      nextCursor = 'crosshair';
    }

    if (this.canvas && nextCursor !== this._lastCursor) {
      this._lastCursor = nextCursor;
      this.canvas.style.cursor = nextCursor;
    }
  }
}
