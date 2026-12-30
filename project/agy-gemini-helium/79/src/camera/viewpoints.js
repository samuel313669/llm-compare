// 17 named perspective viewpoints + smooth fly-to transitions + mouse orbit/pan/zoom controller
// with ground/mountain/bounds clamping so the camera never clips into terrain or interiors.

import { clamp, lerp, smootherstep } from '../math.js';

export const VIEWPOINTS = [
  { id: 'overview',      code: '01', name: '全景',           dot: '#31B2F4', quick: true,  target: [0, 14, -12],      dist: 238, yaw: 0.38,  pitch: 0.30, fov: 48, minD: 55, maxD: 390 },
  { id: 'entrance',      code: '02', name: '入口大门与广场', dot: '#31B2F4', quick: true,  target: [0, 8, 92],        dist: 62,  yaw: 0.24,  pitch: 0.27, fov: 48, minD: 16, maxD: 150 },
  { id: 'wave-pool',     code: '03', name: '超级造浪池',     dot: '#48DDB0', quick: true,  target: [0, 4, 14],        dist: 76,  yaw: 0.34,  pitch: 0.34, fov: 48, minD: 18, maxD: 160 },
  { id: 'lazy-river',    code: '04', name: '漂流河·瀑布隧道',dot: '#31B2F4', quick: false, target: [-28, 5, -24],     dist: 52,  yaw: -0.45, pitch: 0.30, fov: 50, minD: 14, maxD: 140 },
  { id: 'sky-tower',     code: '05', name: '晴空塔与滑道山', dot: '#FFE14D', quick: true,  target: [-4, 24, -64],     dist: 108, yaw: 0.32,  pitch: 0.26, fov: 46, minD: 24, maxD: 220 },
  { id: 'vertical-drop', code: '06', name: '垂直高速滑道',   dot: '#FF7A66', quick: false, target: [-3, 24, -62],     dist: 54,  yaw: 0.62,  pitch: 0.20, fov: 48, minD: 16, maxD: 130 },
  { id: 'loop-helix',    code: '07', name: '回环与双螺旋',   dot: '#41DFB1', quick: false, target: [-22, 18, -55],    dist: 54,  yaw: 0.48,  pitch: 0.24, fov: 48, minD: 16, maxD: 130 },
  { id: 'rainbow-racer', code: '08', name: '彩虹竞速滑道',   dot: '#FF8EB3', quick: true,  target: [17, 15, -52],     dist: 56,  yaw: -0.35, pitch: 0.34, fov: 48, minD: 16, maxD: 130 },
  { id: 'extreme-zone',  code: '09', name: '极限滑道区',     dot: '#FF8EB3', quick: true,  target: [-86, 17, -56],    dist: 76,  yaw: 0.42,  pitch: 0.28, fov: 48, minD: 20, maxD: 160 },
  { id: 'family-zone',   code: '10', name: '家庭滑道区',     dot: '#FFE14D', quick: false, target: [84, 15, -54],     dist: 74,  yaw: -0.45, pitch: 0.30, fov: 48, minD: 20, maxD: 160 },
  { id: 'water-coaster', code: '11', name: '水上过山车',     dot: '#31B2F4', quick: false, target: [120, 12, -16],    dist: 84,  yaw: 0.92,  pitch: 0.32, fov: 48, minD: 20, maxD: 180 },
  { id: 'surf-sim',      code: '12', name: '冲浪模拟器',     dot: '#41DFB1', quick: false, target: [92, 5, -2],       dist: 34,  yaw: -0.68, pitch: 0.36, fov: 48, minD: 12, maxD: 100 },
  { id: 'splash-castle', code: '13', name: '儿童戏水城堡',   dot: '#FFE14D', quick: true,  target: [-90, 9, 83],      dist: 48,  yaw: 0.48,  pitch: 0.30, fov: 48, minD: 14, maxD: 120 },
  { id: 'action-pool',   code: '14', name: '活动池·浮板跳跳',dot: '#41DFB1', quick: false, target: [-83, 5, 21],      dist: 48,  yaw: 0.56,  pitch: 0.42, fov: 48, minD: 14, maxD: 120 },
  { id: 'onsen',         code: '15', name: '温泉与私人凉亭', dot: '#B49DF7', quick: false, target: [-74, 4, -2],      dist: 44,  yaw: 0.42,  pitch: 0.46, fov: 48, minD: 14, maxD: 110 },
  { id: 'dining',        code: '16', name: '美食街',         dot: '#FFAE52', quick: true,  target: [92, 8, 90],       dist: 58,  yaw: -0.45, pitch: 0.34, fov: 48, minD: 16, maxD: 130 },
  { id: 'tower-top',     code: '17', name: '塔顶俯瞰',       dot: '#31B2F4', quick: true,  target: [0, 6, 6],         dist: 138, yaw: 0.08,  pitch: 0.56, fov: 50, minD: 40, maxD: 260 },
];

export class OrbitCameraController {
  constructor(canvas, onIndexChange) {
    this.canvas = canvas;
    this.onIndexChange = onIndexChange;
    this.index = 0;

    const first = VIEWPOINTS[0];
    this.cur = {
      target: [...first.target],
      dist: first.dist,
      yaw: first.yaw,
      pitch: first.pitch,
      fov: first.fov,
    };
    this.goal = { ...this.cur, target: [...this.cur.target] };
    this.anim = null;
    this.minD = first.minD;
    this.maxD = first.maxD;

    this.dragging = null;
    this.lastX = 0;
    this.lastY = 0;
    this._bindEvents();
  }

  _bindEvents() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      this.anim = null;
      this.dragging = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.dragging === 'orbit') {
        this.goal.yaw -= dx * 0.0055;
        this.goal.pitch = clamp(this.goal.pitch + dy * 0.0048, 0.12, 1.38);
      } else {
        const scale = this.goal.dist * 0.0014;
        const rx = Math.cos(this.goal.yaw);
        const rz = -Math.sin(this.goal.yaw);
        this.goal.target[0] = clamp(this.goal.target[0] - (dx * rx) * scale, -180, 180);
        this.goal.target[2] = clamp(this.goal.target[2] - (dx * rz) * scale, -135, 140);
        this.goal.target[1] = clamp(this.goal.target[1] + dy * scale * 0.8, 2.5, 65);
      }
    });
    const endDrag = () => { this.dragging = null; };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', endDrag);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.anim = null;
      const factor = Math.exp(e.deltaY * 0.0011);
      this.goal.dist = clamp(this.goal.dist * factor, this.minD, this.maxD);
    }, { passive: false });
  }

  select(idx, instant = false) {
    const n = VIEWPOINTS.length;
    this.index = ((idx % n) + n) % n;
    const vp = VIEWPOINTS[this.index];
    this.minD = vp.minD;
    this.maxD = vp.maxD;
    if (instant) {
      this.cur.target = [...vp.target];
      this.cur.dist = vp.dist;
      this.cur.yaw = vp.yaw;
      this.cur.pitch = vp.pitch;
      this.cur.fov = vp.fov;
      this.goal = { ...this.cur, target: [...this.cur.target] };
      this.anim = null;
    } else {
      // Shortest yaw wrap
      let dYaw = vp.yaw - this.cur.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.anim = {
        t: 0,
        dur: 1.05,
        from: { ...this.cur, target: [...this.cur.target] },
        to: { target: [...vp.target], dist: vp.dist, yaw: this.cur.yaw + dYaw, pitch: vp.pitch, fov: vp.fov },
      };
      this.goal = { target: [...vp.target], dist: vp.dist, yaw: this.cur.yaw + dYaw, pitch: vp.pitch, fov: vp.fov };
    }
    if (this.onIndexChange) this.onIndexChange(this.index, vp);
  }

  update(dt) {
    if (this.anim) {
      this.anim.t += dt;
      const u = clamp(this.anim.t / this.anim.dur, 0, 1);
      const e = smootherstep(0, 1, u);
      for (let i = 0; i < 3; i++) {
        this.cur.target[i] = lerp(this.anim.from.target[i], this.anim.to.target[i], e);
      }
      this.cur.dist = lerp(this.anim.from.dist, this.anim.to.dist, e);
      this.cur.yaw = lerp(this.anim.from.yaw, this.anim.to.yaw, e);
      this.cur.pitch = lerp(this.anim.from.pitch, this.anim.to.pitch, e);
      this.cur.fov = lerp(this.anim.from.fov, this.anim.to.fov, e);
      if (u >= 1) this.anim = null;
    } else {
      const k = 1 - Math.exp(-dt * 12);
      for (let i = 0; i < 3; i++) this.cur.target[i] = lerp(this.cur.target[i], this.goal.target[i], k);
      this.cur.dist = lerp(this.cur.dist, this.goal.dist, k);
      this.cur.yaw = lerp(this.cur.yaw, this.goal.yaw, k);
      this.cur.pitch = lerp(this.cur.pitch, this.goal.pitch, k);
      this.cur.fov = lerp(this.cur.fov, this.goal.fov, k);
    }

    const cp = Math.cos(this.cur.pitch);
    const sp = Math.sin(this.cur.pitch);
    const eye = [
      this.cur.target[0] + Math.sin(this.cur.yaw) * cp * this.cur.dist,
      this.cur.target[1] + sp * this.cur.dist,
      this.cur.target[2] + Math.cos(this.cur.yaw) * cp * this.cur.dist,
    ];
    // Prevent clipping under ground deck or mountain summit
    const minGround = (eye[2] < -42 && Math.abs(eye[0]) < 120) ? 18.5 : 4.2;
    if (eye[1] < minGround) eye[1] = minGround;

    return { eye, target: this.cur.target, fov: this.cur.fov };
  }
}
