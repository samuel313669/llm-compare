// Smooth damped orbital camera controller (PC mouse + touch fallback) and deterministic 60s cinematic tour storyboard.

import { v3, lerp, clamp, smootherstep } from './math.js';
import { TOUR_DURATION } from './dynamics.js';

// Curated 12-shot 60s tour sequence (matches docs/plan.md Section 10.7!)
export const TOUR_SHOTS = [
  { t0: 0,  t1: 6,  e0: [12.8, 10.6, 20.4], e1: [9.8, 8.6, 16.5],   p0: [-0.2, 1.15, -1.0], p1: [-0.1, 1.1, -1.2], f0: 0.62, f1: 0.60 },
  { t0: 6,  t1: 11, e0: [6.8, 3.8, 8.2],    e1: [-2.8, 3.2, 3.2],   p0: [1.8, 0.8, -0.4],   p1: [0.4, 1.0, -2.0],  f0: 0.64, f1: 0.62 },
  { t0: 11, t1: 15, e0: [-0.8, 2.55, 8.6],  e1: [-2.3, 2.25, 7.25], p0: [-3.8, 1.85, 6.2],  p1: [-3.2, 2.2, 5.7],  f0: 0.56, f1: 0.52 },
  { t0: 15, t1: 20, e0: [-1.8, 2.65, 5.9],  e1: [-2.7, 2.15, 4.1],  p0: [-5.1, 1.25, 2.9],  p1: [-4.1, 1.25, 2.0], f0: 0.58, f1: 0.56 },
  { t0: 20, t1: 24, e0: [-6.65, 0.92, 7.72], e1: [-6.90, 0.90, 7.48], p0: [-7.55, 0.92, 7.16], p1: [-7.55, 0.92, 7.16], f0: 0.56, f1: 0.52 },
  { t0: 24, t1: 29, e0: [-5.2, 3.6, 4.2],   e1: [-4.8, 2.8, 2.2],    p0: [-8.1, 2.2, 0.7],    p1: [-8.1, 2.1, 0.7],   f0: 0.60, f1: 0.58 },
  { t0: 29, t1: 34, e0: [-0.85, 1.16, -1.96],e1: [-0.18, 1.10, -2.0], p0: [1.18, 0.94, -2.04], p1: [1.18, 0.92, -2.04], f0: 0.58, f1: 0.54 },
  { t0: 34, t1: 39, e0: [-7.8, 2.65, -1.5], e1: [-5.4, 2.25, -3.55], p0: [-5.6, 2.05, -7.2],  p1: [-5.6, 2.1, -8.2],  f0: 0.64, f1: 0.60 },
  { t0: 39, t1: 44, e0: [0.55, 2.55, -3.65],e1: [1.45, 2.45, -3.95], p0: [0.65, 2.22, -7.4],  p1: [0.75, 2.2, -7.4],  f0: 0.60, f1: 0.58 },
  { t0: 44, t1: 49, e0: [6.4, 2.8, 13.8],   e1: [3.2, -0.95, 14.5],  p0: [2.4, -0.6, 7.6],    p1: [2.8, -1.25, 7.8],  f0: 0.60, f1: 0.60 },
  { t0: 49, t1: 54, e0: [15.4, 5.4, 8.6],   e1: [14.2, 4.8, 6.8],    p0: [8.1, 3.8, 1.1],     p1: [8.1, 3.6, 1.1],    f0: 0.62, f1: 0.60 },
  { t0: 54, t1: 60, e0: [14.8, 8.2, 14.2],  e1: [15.8, 10.6, 18.8],  p0: [7.2, 0.8, 2.8],     p1: [3.8, 0.8, 0.6],    f0: 0.62, f1: 0.64 },
];

export const PRESET_VIEWS = [
  { eye: [11.2, 9.2, 18.8], target: [-0.2, 1.15, -1.0], fov: 0.62 }, // 1: Hero diorama 3/4
  { eye: [2.4, 2.8, 14.8],  target: [2.8, -0.9, 6.8],   fov: 0.58 }, // 2: Cutaway underwater wall
  { eye: [-5.6, 2.35, -3.2],target: [-5.6, 2.05, -8.2], fov: 0.60 }, // 3: Warehouse interior
  { eye: [0.95, 2.5, -3.8], target: [0.7, 2.2, -7.4],   fov: 0.60 }, // 4: Waiting room glass
  { eye: [-0.72, 1.14, -1.98],target: [1.18, 0.94, -2.04],fov: 0.58 }, // 5: Wheelhouse open doorway
  { eye: [-6.75, 0.92, 7.65],target: [-7.55, 0.92, 7.16],fov: 0.56 }, // 6: Sampan arch & harbor cat
];

export function sampleTourCamera(t) {
  const cyc = clamp(t, 0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (const s of TOUR_SHOTS) {
    if (cyc >= s.t0 && cyc <= s.t1) {
      shot = s;
      break;
    }
  }
  const u = smootherstep(0, 1, (cyc - shot.t0) / Math.max(shot.t1 - shot.t0, 1e-4));
  return {
    eye: v3.lerp(shot.e0, shot.e1, u),
    target: v3.lerp(shot.p0, shot.p1, u),
    fov: lerp(shot.f0, shot.f1, u),
  };
}

export class OrbitCamera {
  constructor(canvas) {
    this.canvas = canvas;
    this.target = PRESET_VIEWS[0].target.slice();
    this.tgtTarget = PRESET_VIEWS[0].target.slice();
    this.fov = PRESET_VIEWS[0].fov;

    const diff = v3.sub(PRESET_VIEWS[0].eye, this.target);
    this.radius = v3.len(diff);
    this.theta = Math.atan2(diff[0], diff[2]);
    this.phi = Math.acos(clamp(diff[1] / this.radius, -0.99, 0.99));

    this.tgtRadius = this.radius;
    this.tgtTheta = this.theta;
    this.tgtPhi = this.phi;

    this.eye = PRESET_VIEWS[0].eye.slice();
    this.dragging = false;
    this.panMode = false;
    this.lastX = 0;
    this.lastY = 0;
    this.pinchDist = 0;

    this._bindEvents();
  }

  setView(view) {
    this.tgtTarget = view.target.slice();
    const diff = v3.sub(view.eye, view.target);
    this.tgtRadius = v3.len(diff);
    this.tgtTheta = Math.atan2(diff[0], diff[2]);
    this.tgtPhi = Math.acos(clamp(diff[1] / this.tgtRadius, -0.98, 0.98));
    this.fov = view.fov ?? this.fov;
  }

  snapToView(view) {
    this.setView(view);
    this.target = this.tgtTarget.slice();
    this.radius = this.tgtRadius;
    this.theta = this.tgtTheta;
    this.phi = this.tgtPhi;
    this._computeEye();
  }

  _computeEye() {
    const sp = Math.sin(this.phi), cp = Math.cos(this.phi);
    this.eye = [
      this.target[0] + this.radius * sp * Math.sin(this.theta),
      this.target[1] + this.radius * cp,
      this.target[2] + this.radius * sp * Math.cos(this.theta),
    ];
  }

  update(dt) {
    const k = 1 - Math.exp(-dt * 8.5);
    this.theta = lerp(this.theta, this.tgtTheta, k);
    this.phi = lerp(this.phi, this.tgtPhi, k);
    this.radius = lerp(this.radius, this.tgtRadius, k);
    this.target = v3.lerp(this.target, this.tgtTarget, k);
    this._computeEye();
  }

  getState() {
    return { eye: this.eye, target: this.target, fov: this.fov };
  }

  _bindEvents() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.dragging = true;
      this.panMode = e.button === 2 || e.button === 1 || e.shiftKey;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerType === 'touch') return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.panMode) {
        const fwd = v3.normalize(v3.sub(this.target, this.eye));
        const right = v3.normalize(v3.cross(fwd, [0, 1, 0]));
        const up = v3.normalize(v3.cross(right, fwd));
        const scale = this.tgtRadius * 0.0014;
        this.tgtTarget = v3.add(this.tgtTarget, v3.add(v3.scale(right, -dx * scale), v3.scale(up, dy * scale)));
        this.tgtTarget[0] = clamp(this.tgtTarget[0], -10, 10);
        this.tgtTarget[1] = clamp(this.tgtTarget[1], -2.5, 6);
        this.tgtTarget[2] = clamp(this.tgtTarget[2], -10, 10);
      } else {
        this.tgtTheta -= dx * 0.0068;
        this.tgtPhi = clamp(this.tgtPhi - dy * 0.0062, 0.14, 1.82);
      }
    });
    const endDrag = () => { this.dragging = false; };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', endDrag);

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = Math.exp(clamp(e.deltaY, -120, 120) * 0.0012);
      this.tgtRadius = clamp(this.tgtRadius * factor, 2.2, 42.0);
    }, { passive: false });

    // Touch fallback (single finger orbit, two-finger pinch zoom)
    c.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        this.lastX = e.touches[0].clientX;
        this.lastY = e.touches[0].clientY;
        this.dragging = true;
      } else if (e.touches.length === 2) {
        this.dragging = false;
        this.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });
    c.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && this.dragging) {
        const dx = e.touches[0].clientX - this.lastX;
        const dy = e.touches[0].clientY - this.lastY;
        this.lastX = e.touches[0].clientX;
        this.lastY = e.touches[0].clientY;
        this.tgtTheta -= dx * 0.0075;
        this.tgtPhi = clamp(this.tgtPhi - dy * 0.0068, 0.14, 1.82);
      } else if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (this.pinchDist > 4) {
          this.tgtRadius = clamp(this.tgtRadius * (this.pinchDist / d), 2.2, 42.0);
        }
        this.pinchDist = d;
      }
    }, { passive: true });
    c.addEventListener('touchend', () => { this.dragging = false; this.pinchDist = 0; }, { passive: true });
  }
}
