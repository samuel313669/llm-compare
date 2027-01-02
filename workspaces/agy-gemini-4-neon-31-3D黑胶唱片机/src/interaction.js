import * as THREE from 'three';
import { DIMENSIONS } from './config.js';

const _intClickDragThreshold = 7;
const _intVolumeDragPixels = 160;
const _intVolumeWheelStep = 0.05;
const _intPriorityControls = new Set(['power', 'rpm', 'volume']);
const _intValidControls = new Set(['power', 'rpm', 'volume', 'vinyl']);

function _intClamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function _intFindControlId(object3D) {
  let curr = object3D;
  while (curr) {
    const id = curr.userData && curr.userData.controlId;
    if (id && _intValidControls.has(id)) {
      return id;
    }
    curr = curr.parent;
  }
  return null;
}

function _intComputeGrooveInfo(worldPoint) {
  if (!worldPoint) {
    return { inRange: false, radius: 0, progress: 0 };
  }
  const dx = worldPoint.x - DIMENSIONS.platter.centerX;
  const dz = worldPoint.z - DIMENSIONS.platter.centerZ;
  const radius = Math.hypot(dx, dz);
  const { innerGrooveRadius, outerGrooveRadius } = DIMENSIONS.vinyl;
  const minR = innerGrooveRadius - 0.04;
  const maxR = outerGrooveRadius + 0.06;
  const inRange = radius >= minR && radius <= maxR;
  const span = outerGrooveRadius - innerGrooveRadius;
  const progress = span > 0 ? _intClamp((outerGrooveRadius - radius) / span, 0, 1) : 0;
  return { inRange, radius, progress };
}

/**
 * Handles 3D raycast interaction with the turntable's physical controls
 * (power toggle, RPM switch, rotary volume potentiometer, and clickable vinyl grooves),
 * click-vs-orbit discrimination, volume drag/wheel gestures, hover tooltips,
 * and screen-space coordinate projection.
 */
export class HardwareInteractor {
  constructor(sceneController, turntableRig, callbacks = {}) {
    this.sceneController = sceneController;
    this.turntableRig = turntableRig;
    this.callbacks = callbacks || {};

    this.domElement = sceneController.renderer.domElement;
    this.tooltipEl = document.getElementById('hardware-tooltip');

    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._disposed = false;

    // Hover state
    this._hoveredControl = null;

    // Click vs orbit-drag tracking
    this._downX = 0;
    this._downY = 0;
    this._downPointerId = null;
    this._downControlId = null;
    this._downHitPoint = null;
    this._isPointerDown = false;

    // Volume potentiometer vertical/horizontal drag state
    this._draggingVolume = false;
    this._volumePointerId = null;
    this._volumeStartX = 0;
    this._volumeStartY = 0;
    this._volumeStartValue = 0.75;
    this._hasPointerCapture = false;
    this._windowDragListenersActive = false;
    this._lastHandledEvent = null;

    // Bind handlers
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onPointerCancel = (e) => this._handlePointerCancel(e);
    this._onPointerLeave = () => this._handlePointerLeave();
    this._onWheel = (e) => this._handleWheel(e);

    // Register canvas listeners.
    // pointerdown and wheel use capture: true so they intercept volume-knob gestures
    // BEFORE OrbitControls' bubble-phase listeners on the same domElement.
    this.domElement.addEventListener('pointermove', this._onPointerMove);
    this.domElement.addEventListener('pointerdown', this._onPointerDown, { capture: true });
    this.domElement.addEventListener('pointerup', this._onPointerUp);
    this.domElement.addEventListener('pointercancel', this._onPointerCancel);
    this.domElement.addEventListener('pointerleave', this._onPointerLeave);
    this.domElement.addEventListener('wheel', this._onWheel, { passive: false, capture: true });

    this._setCursor('grab');
  }

  _getSnapshot() {
    let snap = null;
    if (typeof this.callbacks.getStatusSnapshot === 'function') {
      try {
        snap = this.callbacks.getStatusSnapshot();
      } catch (_) {
        snap = null;
      }
    }
    const rig = this.turntableRig;
    const isPlaying =
      snap && typeof snap.isPlaying === 'boolean'
        ? snap.isPlaying
        : Boolean(rig && rig.isPowered);
    const rpm =
      snap && Number.isFinite(snap.rpm)
        ? snap.rpm
        : rig && Number.isFinite(rig.rpm)
          ? rig.rpm
          : 33;
    const rawVol =
      snap && Number.isFinite(snap.volume)
        ? snap.volume
        : rig && Number.isFinite(rig.volume)
          ? rig.volume
          : 0.75;

    return {
      isPlaying,
      rpm,
      volume: _intClamp(rawVol, 0, 1),
    };
  }

  _raycast(clientX, clientY) {
    const meshes = this.turntableRig && this.turntableRig.interactiveMeshes;
    if (!meshes || meshes.length === 0) return null;

    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this._pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointerNdc, this.sceneController.camera);
    const hits = this._raycaster.intersectObjects(meshes, true);
    if (!hits.length) return null;

    let priorityHit = null;
    let vinylHit = null;

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const controlId = _intFindControlId(hit.object);
      if (!controlId) continue;

      // Prioritize physical switches/knob over the large vinyl disc underneath
      if (_intPriorityControls.has(controlId)) {
        priorityHit = {
          controlId,
          point: hit.point,
          object: hit.object,
          distance: hit.distance,
        };
        break;
      }

      if (controlId === 'vinyl' && !vinylHit) {
        const groove = _intComputeGrooveInfo(hit.point);
        if (groove.inRange) {
          vinylHit = {
            controlId: 'vinyl',
            point: hit.point,
            object: hit.object,
            distance: hit.distance,
            grooveProgress: groove.progress,
          };
        }
      }
    }

    return priorityHit || vinylHit;
  }

  _formatTooltip(controlId, hit, snapshot) {
    if (controlId === 'power') {
      return snapshot.isPlaying
        ? '电源 / 启停拨杆 · 运行中（点击停机归臂）'
        : '电源 / 启停拨杆 · 待机（点击启动落针）';
    }
    if (controlId === 'rpm') {
      return snapshot.rpm === 45
        ? '转速拨杆 · 当前 45 RPM（点击切换 33⅓ RPM）'
        : '转速拨杆 · 当前 33⅓ RPM（点击切换 45 RPM）';
    }
    if (controlId === 'volume') {
      const pct = Math.round(snapshot.volume * 100);
      return `音量电位器 · ${pct}%（上下拖拽或滚轮调节）`;
    }
    if (controlId === 'vinyl') {
      const pct = hit && Number.isFinite(hit.grooveProgress)
        ? Math.round(hit.grooveProgress * 100)
        : 0;
      return `黑胶沟槽 · 点击移针至 ${pct}%`;
    }
    return '';
  }

  _setCursor(cursorValue) {
    if (this.domElement && this.domElement.style.cursor !== cursorValue) {
      this.domElement.style.cursor = cursorValue;
    }
  }

  _showTooltip(text, clientX, clientY) {
    if (!this.tooltipEl || !text) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const clampedX = _intClamp(clientX, 96, Math.max(96, vw - 96));
    const clampedY = _intClamp(clientY, 48, Math.max(48, vh - 16));

    this.tooltipEl.textContent = text;
    this.tooltipEl.style.left = `${clampedX}px`;
    this.tooltipEl.style.top = `${clampedY}px`;
    this.tooltipEl.classList.add('visible');
  }

  _hideTooltip() {
    if (!this.tooltipEl) return;
    this.tooltipEl.classList.remove('visible');
  }

  _setHovered(controlId) {
    if (this._hoveredControl === controlId) return;
    this._hoveredControl = controlId;
    if (this.turntableRig && typeof this.turntableRig.setHoveredControl === 'function') {
      this.turntableRig.setHoveredControl(controlId);
    }
  }

  _cursorForControl(controlId) {
    if (controlId === 'volume') return 'ns-resize';
    if (controlId === 'power' || controlId === 'rpm' || controlId === 'vinyl') return 'pointer';
    return 'grab';
  }

  _updateHoverAt(clientX, clientY) {
    const hit = this._raycast(clientX, clientY);
    const controlId = hit ? hit.controlId : null;

    this._setHovered(controlId);
    this._setCursor(this._cursorForControl(controlId));

    if (controlId) {
      const snapshot = this._getSnapshot();
      const text = this._formatTooltip(controlId, hit, snapshot);
      this._showTooltip(text, clientX, clientY);
    } else {
      this._hideTooltip();
    }
  }

  _attachWindowDragListeners() {
    if (this._windowDragListenersActive) return;
    this._windowDragListenersActive = true;
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerCancel);
  }

  _detachWindowDragListeners() {
    if (!this._windowDragListenersActive) return;
    this._windowDragListenersActive = false;
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerCancel);
  }

  _endVolumeDrag() {
    if (!this._draggingVolume) return;

    const pointerId = this._volumePointerId;
    this._draggingVolume = false;
    this._volumePointerId = null;

    this._detachWindowDragListeners();

    if (
      this._hasPointerCapture &&
      pointerId != null &&
      typeof this.domElement.releasePointerCapture === 'function'
    ) {
      try {
        if (
          typeof this.domElement.hasPointerCapture !== 'function' ||
          this.domElement.hasPointerCapture(pointerId)
        ) {
          this.domElement.releasePointerCapture(pointerId);
        }
      } catch (_) {
        // Ignore if capture was already released by the browser
      }
    }
    this._hasPointerCapture = false;

    if (this.sceneController && typeof this.sceneController.setOrbitEnabled === 'function') {
      this.sceneController.setOrbitEnabled(true);
    }
  }

  _handlePointerDown(e) {
    if (this._disposed) return;
    // Respond only to primary mouse button or touch/pen contact
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const hit = this._raycast(e.clientX, e.clientY);

    if (hit && hit.controlId === 'volume') {
      const snapshot = this._getSnapshot();
      this._draggingVolume = true;
      this._volumePointerId = e.pointerId;
      this._volumeStartX = e.clientX;
      this._volumeStartY = e.clientY;
      this._volumeStartValue = snapshot.volume;
      this._isPointerDown = false;
      this._downControlId = null;
      this._downHitPoint = null;
      this._downPointerId = null;

      if (this.sceneController && typeof this.sceneController.setOrbitEnabled === 'function') {
        this.sceneController.setOrbitEnabled(false);
      }

      if (typeof this.domElement.setPointerCapture === 'function' && e.pointerId != null) {
        try {
          this.domElement.setPointerCapture(e.pointerId);
          this._hasPointerCapture = true;
        } catch (_) {
          this._hasPointerCapture = false;
        }
      }

      this._attachWindowDragListeners();
      this._setHovered('volume');
      this._setCursor('ns-resize');
      this._showTooltip(
        `音量电位器 · ${Math.round(this._volumeStartValue * 100)}%`,
        e.clientX,
        e.clientY
      );

      // Prevent OrbitControls from starting a camera orbit drag
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.cancelable) {
        e.preventDefault();
      }
      return;
    }

    // Multi-touch gesture (e.g. pinch-to-zoom) should not trigger a hardware tap
    if (this._isPointerDown && e.pointerId != null && this._downPointerId != null && e.pointerId !== this._downPointerId) {
      this._downControlId = null;
      this._downHitPoint = null;
      return;
    }

    this._isPointerDown = true;
    this._downX = e.clientX;
    this._downY = e.clientY;
    this._downPointerId = e.pointerId;
    this._downControlId = hit ? hit.controlId : null;
    this._downHitPoint = hit && hit.point ? hit.point.clone() : null;
  }

  _handlePointerMove(e) {
    if (this._disposed) return;
    if (e === this._lastHandledEvent) return;
    this._lastHandledEvent = e;

    if (this._draggingVolume) {
      if (this._volumePointerId != null && e.pointerId != null && e.pointerId !== this._volumePointerId) {
        return;
      }
      const delta =
        (this._volumeStartY - e.clientY + (e.clientX - this._volumeStartX) * 0.45) /
        _intVolumeDragPixels;
      const newVol = _intClamp(this._volumeStartValue + delta, 0, 1);

      if (typeof this.callbacks.onChangeVolume === 'function') {
        this.callbacks.onChangeVolume(newVol);
      }

      this._setHovered('volume');
      this._setCursor('ns-resize');
      this._showTooltip(`音量电位器 · ${Math.round(newVol * 100)}%`, e.clientX, e.clientY);
      return;
    }

    // Skip hover raycast while a mouse button is held down for OrbitControls dragging
    const isOrbitDragging =
      this._isPointerDown || (e.pointerType === 'mouse' && e.buttons !== 0);
    if (isOrbitDragging) {
      const travel = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
      if (travel >= 4) {
        this._setHovered(null);
        this._hideTooltip();
        this._setCursor('grabbing');
      }
      return;
    }

    this._updateHoverAt(e.clientX, e.clientY);
  }

  _handlePointerUp(e) {
    if (this._disposed) return;
    if (e === this._lastHandledEvent) return;
    this._lastHandledEvent = e;

    if (this._draggingVolume) {
      if (this._volumePointerId != null && e.pointerId != null && e.pointerId !== this._volumePointerId) {
        return;
      }
      this._endVolumeDrag();
      const topEl =
        typeof document.elementFromPoint === 'function'
          ? document.elementFromPoint(e.clientX, e.clientY)
          : this.domElement;
      if (e.pointerType === 'mouse' && (!topEl || topEl === this.domElement)) {
        this._updateHoverAt(e.clientX, e.clientY);
      } else {
        this._setHovered(null);
        this._hideTooltip();
        this._setCursor('grab');
      }
      return;
    }

    if (
      this._downPointerId != null &&
      e.pointerId != null &&
      e.pointerId !== this._downPointerId
    ) {
      return;
    }

    const controlId = this._downControlId;
    const hitPoint = this._downHitPoint;
    const downX = this._downX;
    const downY = this._downY;
    const wasDown = this._isPointerDown;

    this._isPointerDown = false;
    this._downControlId = null;
    this._downHitPoint = null;
    this._downPointerId = null;

    if (wasDown && controlId) {
      const travel = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (travel < _intClickDragThreshold) {
        if (controlId === 'power') {
          if (typeof this.callbacks.onTogglePower === 'function') {
            this.callbacks.onTogglePower();
          }
        } else if (controlId === 'rpm') {
          if (typeof this.callbacks.onToggleRpm === 'function') {
            this.callbacks.onToggleRpm();
          }
        } else if (controlId === 'vinyl' && hitPoint) {
          const groove = _intComputeGrooveInfo(hitPoint);
          if (groove.inRange && typeof this.callbacks.onClickGroove === 'function') {
            this.callbacks.onClickGroove(groove.progress);
          }
        }
      }
    }

    const topEl =
      typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(e.clientX, e.clientY)
        : this.domElement;
    if (e.pointerType === 'mouse' && (!topEl || topEl === this.domElement)) {
      this._updateHoverAt(e.clientX, e.clientY);
    } else {
      this._setHovered(null);
      this._hideTooltip();
      this._setCursor('grab');
    }
  }

  _handlePointerCancel(e) {
    if (this._disposed) return;
    if (e === this._lastHandledEvent) return;
    this._lastHandledEvent = e;

    if (this._draggingVolume) {
      this._endVolumeDrag();
    }

    this._isPointerDown = false;
    this._downControlId = null;
    this._downHitPoint = null;
    this._downPointerId = null;
    this._setHovered(null);
    this._hideTooltip();
    this._setCursor('grab');
  }

  _handlePointerLeave() {
    if (this._disposed || this._draggingVolume) return;
    this._isPointerDown = false;
    this._downControlId = null;
    this._downHitPoint = null;
    this._downPointerId = null;
    this._setHovered(null);
    this._hideTooltip();
    this._setCursor('grab');
  }

  _handleWheel(e) {
    if (this._disposed) return;

    const hasCoords =
      Number.isFinite(e.clientX) &&
      Number.isFinite(e.clientY) &&
      (e.clientX !== 0 || e.clientY !== 0);
    const hit = hasCoords ? this._raycast(e.clientX, e.clientY) : null;
    const isOnVolume =
      (hit && hit.controlId === 'volume') ||
      this._draggingVolume ||
      (!hasCoords && this._hoveredControl === 'volume');

    if (!isOnVolume) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();

    if (e.deltaY === 0) return;

    const snapshot = this._getSnapshot();
    const step = e.deltaY < 0 ? _intVolumeWheelStep : -_intVolumeWheelStep;
    const newVol = Math.round(_intClamp(snapshot.volume + step, 0, 1) * 1000) / 1000;

    if (typeof this.callbacks.onChangeVolume === 'function') {
      this.callbacks.onChangeVolume(newVol);
    }

    this._setHovered('volume');
    this._setCursor('ns-resize');
    if (hasCoords) {
      this._showTooltip(
        `音量电位器 · ${Math.round(newVol * 100)}%（上下拖拽或滚轮调节）`,
        e.clientX,
        e.clientY
      );
    }
  }

  /**
   * Projects a 3D turntable control anchor ('power' | 'rpm' | 'volume' | 'vinyl' | 'stylus' | 'platter')
   * into viewport pixel coordinates { x, y, visible }.
   */
  projectControlToScreen(controlId) {
    if (
      this._disposed ||
      !this.turntableRig ||
      typeof this.turntableRig.getControlWorldPosition !== 'function'
    ) {
      return { x: 0, y: 0, visible: false };
    }

    const worldPos = this.turntableRig.getControlWorldPosition(controlId);
    if (!worldPos) {
      return { x: 0, y: 0, visible: false };
    }

    const camera = this.sceneController.camera;
    camera.updateMatrixWorld();

    const projected = worldPos.clone().project(camera);
    const rect = this.domElement.getBoundingClientRect();

    const x = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;

    const inFrustum =
      projected.z >= -1 &&
      projected.z <= 1 &&
      projected.x >= -1 &&
      projected.x <= 1 &&
      projected.y >= -1 &&
      projected.y <= 1;
    const visible = Boolean(inFrustum && rect.width > 0 && rect.height > 0);

    return { x, y, visible };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    this._endVolumeDrag();

    if (this.domElement) {
      this.domElement.removeEventListener('pointermove', this._onPointerMove);
      this.domElement.removeEventListener('pointerdown', this._onPointerDown, { capture: true });
      this.domElement.removeEventListener('pointerup', this._onPointerUp);
      this.domElement.removeEventListener('pointercancel', this._onPointerCancel);
      this.domElement.removeEventListener('pointerleave', this._onPointerLeave);
      this.domElement.removeEventListener('wheel', this._onWheel, { capture: true });
      this.domElement.style.cursor = '';
    }

    this._isPointerDown = false;
    this._downControlId = null;
    this._downHitPoint = null;
    this._downPointerId = null;

    this._setHovered(null);
    this._hideTooltip();
    if (this.tooltipEl) {
      this.tooltipEl.textContent = '';
    }
  }
}
