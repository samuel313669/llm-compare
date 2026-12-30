// Perspective orbit/pan/zoom camera with smooth viewpoint fly transitions & anti-clip clamping

import { m4, v3, clamp, lerp, smootherstep, DEG } from './math.js';

export class CameraController {
  constructor(canvas, initialVp) {
    this.canvas = canvas;
    this.view = m4.create();
    this.proj = m4.create();
    this.vp = m4.create();
    this.eye = [0, 40, 180];
    this.target = [0, 3, -4];
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
    this.fovDeg = 45;
    this.aspect = 16 / 9;

    // Spherical orbit state
    this.yaw = 0;
    this.pitch = 0.25;
    this.dist = 180;
    this.minDist = 20;
    this.maxDist = 280;
    this.minPitch = -0.35;
    this.maxPitch = 1.3;

    // Smooth transition state
    this.anim = null;
    this.manualOverride = false;
    this.dragging = false;
    this.panning = false;
    this.lastX = 0;
    this.lastY = 0;

    this.jumpToViewpoint(initialVp);
    this._bindEvents();
  }

  _sphericalFromPos(pos, target) {
    const d = v3.sub(pos, target);
    const dist = Math.max(2, v3.len(d));
    const yaw = Math.atan2(d[0], d[2]);
    const pitch = Math.asin(clamp(d[1] / dist, -0.98, 0.98));
    return { yaw, pitch, dist };
  }

  jumpToViewpoint(vp) {
    const s = this._sphericalFromPos(vp.pos, vp.target);
    this.target = vp.target.slice();
    this.yaw = s.yaw;
    this.pitch = s.pitch;
    this.dist = s.dist;
    this.minDist = vp.minDist || 12;
    this.maxDist = vp.maxDist || 260;
    this.minPitch = vp.minPitch !== undefined ? vp.minPitch : -0.4;
    this.maxPitch = vp.maxPitch !== undefined ? vp.maxPitch : 1.25;
    this.fovDeg = vp.fov || 45;
    this.anim = null;
    this._updateMatrices();
  }

  flyToViewpoint(vp, duration = 1.25) {
    const s = this._sphericalFromPos(vp.pos, vp.target);
    // Shortest angular yaw interpolation
    let dYaw = s.yaw - this.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.anim = {
      elapsed: 0,
      duration,
      fromTarget: this.target.slice(),
      toTarget: vp.target.slice(),
      fromYaw: this.yaw,
      toYaw: this.yaw + dYaw,
      fromPitch: this.pitch,
      toPitch: s.pitch,
      fromDist: this.dist,
      toDist: s.dist,
      fromFov: this.fovDeg,
      toFov: vp.fov || 45,
      endLimits: {
        minDist: vp.minDist || 12,
        maxDist: vp.maxDist || 260,
        minPitch: vp.minPitch !== undefined ? vp.minPitch : -0.4,
        maxPitch: vp.maxPitch !== undefined ? vp.maxPitch : 1.25,
      },
    };
    this.manualOverride = false;
  }

  setDirect(eye, target, fovDeg = 45) {
    this.eye = eye.slice();
    this.target = target.slice();
    this.fovDeg = fovDeg;
    this.anim = null;
    this._computeMatricesFromEyeTarget();
  }

  setAspect(w, h) {
    this.aspect = Math.max(0.25, w / Math.max(1, h));
    this._updateMatrices();
  }

  update(dt) {
    if (this.anim) {
      this.anim.elapsed += dt;
      const u = clamp(this.anim.elapsed / this.anim.duration, 0, 1);
      const t = smootherstep(0, 1, u);
      this.target = v3.lerp(this.anim.fromTarget, this.anim.toTarget, t);
      this.yaw = lerp(this.anim.fromYaw, this.anim.toYaw, t);
      this.pitch = lerp(this.anim.fromPitch, this.anim.toPitch, t);
      this.dist = lerp(this.anim.fromDist, this.anim.toDist, t);
      this.fovDeg = lerp(this.anim.fromFov, this.anim.toFov, t);
      if (u >= 1) {
        Object.assign(this, this.anim.endLimits);
        this.anim = null;
      }
    }
    this._updateMatrices();
  }

  _updateMatrices() {
    this.pitch = clamp(this.pitch, this.minPitch, this.maxPitch);
    this.dist = clamp(this.dist, this.minDist, this.maxDist);

    // Gentle FOV & distance breathing on narrow portrait viewports so mobile frames stay wide!
    const effDist = this.aspect < 1.0 ? this.dist * lerp(1.0, 1.48, clamp((1.0 - this.aspect) / 0.55, 0, 1)) : this.dist;
    const cp = Math.cos(this.pitch);
    const eye = [
      this.target[0] + Math.sin(this.yaw) * cp * effDist,
      this.target[1] + Math.sin(this.pitch) * effDist,
      this.target[2] + Math.cos(this.yaw) * cp * effDist,
    ];
    // Prevent camera from diving deep beneath the sea of clouds
    if (eye[1] < -40) eye[1] = -40;
    this.eye = eye;
    this._computeMatricesFromEyeTarget();
  }

  _computeMatricesFromEyeTarget() {
    m4.lookAt(this.view, this.eye, this.target, [0, 1, 0]);
    const effFov = this.aspect < 0.85 ? Math.min(64, this.fovDeg + (0.85 - this.aspect) * 38) : this.fovDeg;
    m4.perspective(this.proj, effFov * DEG, this.aspect, 0.8, 1200);
    m4.multiply(this.vp, this.proj, this.view);
    this.right = [this.view[0], this.view[4], this.view[8]];
    this.up = [this.view[1], this.view[5], this.view[9]];
  }

  _bindEvents() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.dragging = true;
      this.panning = (e.button === 2 || e.shiftKey);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.anim = null;
      this.manualOverride = true;
      c.setPointerCapture(e.pointerId);
    });

    c.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.panning) {
        const panScale = this.dist * 0.0014;
        this.target[0] -= (this.right[0] * dx - this.up[0] * dy) * panScale;
        this.target[1] -= (this.right[1] * dx - this.up[1] * dy) * panScale;
        this.target[2] -= (this.right[2] * dx - this.up[2] * dy) * panScale;
        this.target[0] = clamp(this.target[0], -115, 115);
        this.target[1] = clamp(this.target[1], -42, 68);
        this.target[2] = clamp(this.target[2], -115, 115);
      } else {
        this.yaw -= dx * 0.0062;
        this.pitch = clamp(this.pitch + dy * 0.0052, this.minPitch, this.maxPitch);
      }
    });

    const endDrag = (e) => {
      this.dragging = false;
      this.panning = false;
      if (e.pointerId !== undefined && c.hasPointerCapture(e.pointerId)) {
        try { c.releasePointerCapture(e.pointerId); } catch {}
      }
    };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', endDrag);

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.anim = null;
      this.manualOverride = true;
      const factor = Math.exp(e.deltaY * 0.00095);
      this.dist = clamp(this.dist * factor, this.minDist, this.maxDist);
    }, { passive: false });
  }
}
