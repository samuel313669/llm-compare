import { clamp, easeInOutCubic, lerp, vec3Lerp } from './math.js';
import { GLOBE_POS, STUDIO_Y, TERRACE_Y, POND_X, POND_Z, TORII_X, TORII_Z } from './world/diorama.js';

/**
 * 16 curated perspective viewpoints matching docs/plan.md Section 12.
 * Each has its own orbit target, initial angles, distance, FOV, and safe clamping bounds.
 */
export const VIEWPOINTS = [
  {
    id: 'overview',
    name: '全景',
    target: [0.15, 2.0, 0.25],
    yaw: 0.34,
    pitch: 0.50,
    dist: 29.2,
    fov: 38,
    minDist: 10,
    maxDist: 42,
    minPitch: 0.14,
    maxPitch: 1.38,
  },
  {
    id: 'cutaway',
    name: '底座剖面',
    target: [0.0, -0.45, 8.2],
    yaw: 0.08,
    pitch: 0.14,
    dist: 13.5,
    fov: 40,
    minDist: 5.5,
    maxDist: 26,
    minPitch: -0.08,
    maxPitch: 0.9,
  },
  {
    id: 'torii',
    name: '鸟居与参道',
    target: [TORII_X, 2.1, 2.2],
    yaw: 0.04,
    pitch: 0.14,
    dist: 11.4,
    fov: 44,
    minDist: 3.5,
    maxDist: 22,
    minPitch: 0.02,
    maxPitch: 1.2,
  },
  {
    id: 'chozuya',
    name: '手水舍',
    target: [2.05, TERRACE_Y + 0.85, -3.75],
    yaw: -0.35,
    pitch: 0.34,
    dist: 5.8,
    fov: 42,
    minDist: 2.8,
    maxDist: 15,
    minPitch: 0.08,
    maxPitch: 1.2,
  },
  {
    id: 'honden',
    name: '社殿',
    target: [TORII_X, TERRACE_Y + 1.35, -5.2],
    yaw: 0.18,
    pitch: 0.24,
    dist: 7.4,
    fov: 42,
    minDist: 3.2,
    maxDist: 18,
    minPitch: 0.05,
    maxPitch: 1.25,
  },
  {
    id: 'inari',
    name: '稻荷小祠',
    target: [7.55, TERRACE_Y + 0.68, -7.25],
    yaw: 0.92,
    pitch: 0.28,
    dist: 5.1,
    fov: 44,
    minDist: 2.5,
    maxDist: 14,
    minPitch: 0.06,
    maxPitch: 1.2,
  },
  {
    id: 'ginkgo',
    name: '御神木与长凳',
    target: [-0.35, 1.95, -2.1],
    yaw: 0.32,
    pitch: 0.26,
    dist: 9.6,
    fov: 44,
    minDist: 4.0,
    maxDist: 20,
    minPitch: 0.05,
    maxPitch: 1.25,
  },
  {
    id: 'stream',
    name: '溪桥与枯山水',
    target: [-0.65, 0.25, 3.85],
    yaw: -0.28,
    pitch: 0.52,
    dist: 8.8,
    fov: 42,
    minDist: 3.8,
    maxDist: 18,
    minPitch: 0.1,
    maxPitch: 1.32,
  },
  {
    id: 'gate',
    name: '庭门与盆景台',
    target: [-4.85, 0.72, 4.15],
    yaw: 0.52,
    pitch: 0.42,
    dist: 9.5,
    fov: 44,
    minDist: 4.0,
    maxDist: 20,
    minPitch: 0.08,
    maxPitch: 1.28,
  },
  {
    id: 'pond',
    name: '甜点水池',
    target: [POND_X, 0.1, POND_Z - 0.15],
    yaw: 0.22,
    pitch: 0.58,
    dist: 7.4,
    fov: 42,
    minDist: 3.2,
    maxDist: 16,
    minPitch: 0.12,
    maxPitch: 1.35,
  },
  {
    id: 'flowerstall',
    name: '檐廊与花摊',
    target: [-3.45, STUDIO_Y + 0.85, 0.15],
    yaw: 0.35,
    pitch: 0.26,
    dist: 5.4,
    fov: 42,
    minDist: 2.6,
    maxDist: 14,
    minPitch: 0.04,
    maxPitch: 1.15,
  },
  {
    id: 'studio',
    name: '画室全貌',
    target: [-5.3, STUDIO_Y + 1.0, -3.9],
    yaw: -0.62,
    pitch: 0.62,
    dist: 8.8,
    fov: 44,
    minDist: 4.0,
    maxDist: 18,
    minPitch: 0.18,
    maxPitch: 1.32,
  },
  {
    id: 'globe',
    name: '观星球',
    target: [GLOBE_POS[0], GLOBE_POS[1] + 0.05, GLOBE_POS[2]],
    yaw: -0.78,
    pitch: 0.28,
    dist: 4.4,
    fov: 42,
    minDist: 2.1,
    maxDist: 10,
    minPitch: 0.04,
    maxPitch: 1.1,
  },
  {
    id: 'arttea',
    name: '画角与茶席',
    target: [-5.15, STUDIO_Y + 0.58, -2.55],
    yaw: -1.85,
    pitch: 0.54,
    dist: 5.6,
    fov: 46,
    minDist: 2.4,
    maxDist: 12,
    minPitch: 0.08,
    maxPitch: 1.2,
  },
  {
    id: 'desk',
    name: '观星书桌',
    target: [-3.95, STUDIO_Y + 0.9, -5.55],
    yaw: -0.95,
    pitch: 0.32,
    dist: 4.8,
    fov: 44,
    minDist: 2.2,
    maxDist: 10,
    minPitch: 0.08,
    maxPitch: 1.1,
  },
  {
    id: 'window_out',
    name: '窗望鸟居',
    target: [0.95, 0.75, 6.2],
    yaw: -2.47,
    pitch: 0.14,
    dist: 10.6,
    fov: 50,
    minDist: 4.5,
    maxDist: 18,
    minPitch: -0.05,
    maxPitch: 0.7,
  },
];

export class CameraController {
  constructor(canvas, onViewChange) {
    this.canvas = canvas;
    this.onViewChange = onViewChange;
    this.activeIdx = 0;

    const v0 = VIEWPOINTS[0];
    this.target = [...v0.target];
    this.yaw = v0.yaw;
    this.pitch = v0.pitch;
    this.dist = v0.dist;
    this.fov = v0.fov;

    this.trans = null; // { from, to, t, dur }
    this.override = null; // used by videoExport tour

    this.dragging = false;
    this.rightDrag = false;
    this.lastX = 0;
    this.lastY = 0;

    this._bind();
  }

  _bind() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.override) return;
      this.dragging = true;
      this.rightDrag = e.button === 2 || e.shiftKey;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.trans = null;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.override) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      const vp = VIEWPOINTS[this.activeIdx];
      if (this.rightDrag) {
        const scale = this.dist * 0.0014;
        const rx = Math.cos(this.yaw);
        const rz = -Math.sin(this.yaw);
        this.target[0] = clamp(this.target[0] - dx * rx * scale, -8.5, 8.5);
        this.target[2] = clamp(this.target[2] - dx * rz * scale, -8.5, 8.5);
        this.target[1] = clamp(this.target[1] + dy * scale, -1.6, 5.5);
      } else {
        this.yaw -= dx * 0.0075;
        this.pitch = clamp(this.pitch + dy * 0.0065, vp.minPitch, vp.maxPitch);
      }
    });
    const endDrag = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.override) return;
      e.preventDefault();
      this.trans = null;
      const vp = VIEWPOINTS[this.activeIdx];
      const factor = Math.exp(e.deltaY * 0.0011);
      this.dist = clamp(this.dist * factor, vp.minDist, vp.maxDist);
    }, { passive: false });
  }

  selectView(index, instant = false) {
    const i = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    this.activeIdx = i;
    const vp = VIEWPOINTS[i];
    if (instant) {
      this.target = [...vp.target];
      this.yaw = vp.yaw;
      this.pitch = vp.pitch;
      this.dist = vp.dist;
      this.fov = vp.fov;
      this.trans = null;
    } else {
      this.trans = {
        from: { target: [...this.target], yaw: this.yaw, pitch: this.pitch, dist: this.dist, fov: this.fov },
        to: { target: [...vp.target], yaw: vp.yaw, pitch: vp.pitch, dist: vp.dist, fov: vp.fov },
        t: 0,
        dur: 0.78,
      };
    }
    if (this.onViewChange) this.onViewChange(i, vp);
  }

  update(dt) {
    if (this.override || !this.trans) return;
    this.trans.t += dt;
    const u = clamp(this.trans.t / this.trans.dur, 0, 1);
    const e = easeInOutCubic(u);
    const { from, to } = this.trans;
    this.target = vec3Lerp(from.target, to.target, e);
    // shortest-arc yaw lerp
    let dy = to.yaw - from.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw = from.yaw + dy * e;
    this.pitch = lerp(from.pitch, to.pitch, e);
    this.dist = lerp(from.dist, to.dist, e);
    this.fov = lerp(from.fov, to.fov, e);
    if (u >= 1) this.trans = null;
  }

  getEyeTargetFov() {
    if (this.override) return this.override;
    // Special interior-out eye override for window_out
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const eye = [
      this.target[0] + Math.sin(this.yaw) * cp * this.dist,
      this.target[1] + sp * this.dist,
      this.target[2] + Math.cos(this.yaw) * cp * this.dist,
    ];
    return { eye, target: this.target, fov: this.fov };
  }
}
