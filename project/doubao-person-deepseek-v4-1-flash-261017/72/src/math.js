// 轻量向量/矩阵与镜头 —— 全部为列主序 mat4，零外部依赖
export const DEG = Math.PI / 180;

export function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mat4Mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function mat4Mult(...ms) {
  let out = ms[0];
  for (let i = 1; i < ms.length; i++) out = mat4Mul(out, ms[i]);
  return out;
}

export function mat4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}

export function mat4Ortho(l, r, b, t, n, f) {
  return [
    2 / (r - l), 0, 0, 0,
    0, 2 / (t - b), 0, 0,
    0, 0, -2 / (f - n), 0,
    -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1,
  ];
}

export function mat4LookAt(eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ];
}

export function mat4Translate(x, y, z) {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

export function mat4Scale(x, y = x, z = x) {
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
}

export function mat4RotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

export function mat4RotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

export function mat4RotZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mat4Invert(a) {
  const m = a;
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return mat4Identity();
  det = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * det,
    (a02 * b10 - a01 * b11 - a03 * b09) * det,
    (a31 * b05 - a32 * b04 + a33 * b03) * det,
    (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det,
    (a00 * b11 - a02 * b08 + a03 * b07) * det,
    (a32 * b02 - a30 * b05 - a33 * b01) * det,
    (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det,
    (a01 * b08 - a00 * b10 - a03 * b06) * det,
    (a30 * b04 - a31 * b02 + a33 * b00) * det,
    (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det,
    (a00 * b09 - a01 * b07 + a02 * b06) * det,
    (a31 * b01 - a30 * b03 - a32 * b00) * det,
    (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ];
}

export function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
    m[3] * x + m[7] * y + m[11] * z + m[15],
  ];
}

export function transformDir(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function shortAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function approachAngle(cur, target, maxStep) {
  const d = shortAngle(target - cur);
  if (Math.abs(d) <= maxStep) return target;
  return cur + Math.sign(d) * maxStep;
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scaleRgb(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

/**
 * 轨道镜头：target 为注视点，yaw 绕 Y 轴，pitch 为仰角（0 水平，PI/2 正俯视）。
 */
export class Camera {
  constructor() {
    this.target = [0, 0.2, 0];
    this.yaw = -0.2;
    this.pitch = 0.94;
    this.dist = 34;
    this.fov = 46 * DEG;
    this.near = 0.2;
    this.far = 260;
    this.aspect = 16 / 9;
    this.width = 1280;
    this.height = 720;
    this.margins = { top: 70, bottom: 120, side: 36 };
    this.anim = null;
  }

  get eye() {
    const cp = Math.cos(this.pitch);
    return [
      this.target[0] + this.dist * cp * Math.sin(this.yaw),
      this.target[1] + this.dist * Math.sin(this.pitch),
      this.target[2] + this.dist * cp * Math.cos(this.yaw),
    ];
  }

  view() {
    return mat4LookAt(this.eye, this.target, [0, 1, 0]);
  }

  proj() {
    return mat4Perspective(this.fov, this.aspect, this.near, this.far);
  }

  viewProj() {
    return mat4Mul(this.proj(), this.view());
  }

  resize(w, h, margins) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.aspect = this.width / this.height;
    if (margins) this.margins = margins;
  }

  /** 当前视角下，让给定世界包围盒全部落在 HUD 留白内所需的距离 */
  fitDistance(cols, rows, extra = 1.6) {
    const hw = (cols * 1.6) / 2 + extra;
    const hd = (rows * 1.6) / 2 + extra;
    const corners = [];
    for (const x of [-hw, hw]) for (const z of [-hd, hd]) for (const y of [-0.4, 3.4]) corners.push([x, y - 0.4, z]);
    const m = this.margins;
    const loX = m.side, hiX = this.width - m.side;
    const loY = m.top, hiY = this.height - m.bottom;
    const ok = (d) => {
      const eye = [
        this.target[0] + d * Math.cos(this.pitch) * Math.sin(this.yaw),
        this.target[1] + d * Math.sin(this.pitch),
        this.target[2] + d * Math.cos(this.pitch) * Math.cos(this.yaw),
      ];
      const vp = mat4Mul(this.proj(), mat4LookAt(eye, this.target, [0, 1, 0]));
      for (const c of corners) {
        const p = transformPoint(vp, c);
        if (p[3] <= 0.01) return false;
        const sx = (p[0] / p[3] * 0.5 + 0.5) * this.width;
        const sy = (0.5 - (p[1] / p[3]) * 0.5) * this.height;
        if (sx < loX || sx > hiX || sy < loY || sy > hiY) return false;
      }
      return true;
    };
    let lo = 10, hi = 120;
    if (!ok(hi)) return hi;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  resetView(cols, rows, immediate = true, extra = 1.6) {
    const t = [0, 0.1, 0.35];
    const yaw = -0.2, pitch = 0.94;
    // 取景距离必须按“复位后的”默认朝向计算，不能沿用当前可能已被环绕/倾斜的视角，
    // 否则 Home 复位或重开演示后的默认镜头距离会随之前视角漂移（也影响导出一致性）。
    const oy = this.yaw, op = this.pitch, ot = this.target;
    this.yaw = yaw; this.pitch = pitch; this.target = t;
    const dist = this.fitDistance(cols, rows, extra);
    this.yaw = oy; this.pitch = op; this.target = ot;
    if (immediate) {
      this.target = t; this.yaw = yaw; this.pitch = pitch; this.dist = dist; this.anim = null;
    } else {
      this.anim = { t: 0, dur: 0.55, from: { target: [...this.target], yaw: this.yaw, pitch: this.pitch, dist: this.dist }, to: { target: t, yaw, pitch, dist } };
    }
  }

  /** 平滑聚焦到世界坐标 (wx, wz)，可选距离 */
  focusOn(wx, wz, dist = null, dur = 0.8, pitch = null, yaw = null) {
    const t = [wx, 0.4, wz];
    this.anim = {
      t: 0,
      dur,
      from: { target: [...this.target], yaw: this.yaw, pitch: this.pitch, dist: this.dist },
      to: { target: t, yaw: yaw ?? this.yaw, pitch: pitch ?? this.pitch, dist: dist ?? this.dist },
    };
  }

  update(dt) {
    if (!this.anim) return;
    const a = this.anim;
    a.t += dt;
    let k = clamp(a.t / a.dur, 0, 1);
    k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    for (let i = 0; i < 3; i++) this.target[i] = lerp(a.from.target[i], a.to.target[i], k);
    this.yaw = lerp(a.from.yaw, a.to.yaw, k);
    this.pitch = lerp(a.from.pitch, a.to.pitch, k);
    this.dist = lerp(a.from.dist, a.to.dist, k);
    if (a.t >= a.dur) this.anim = null;
  }

  orbit(dx, dy) {
    this.anim = null;
    this.yaw -= dx * 0.0075;
    this.pitch = clamp(this.pitch + dy * 0.0065, 0.16, 1.5);
  }

  pan(dx, dy) {
    this.anim = null;
    const scale = this.dist * Math.tan(this.fov / 2) * 2 / this.height;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // 屏幕右方向在地面上的分量
    const rx = cy, rz = -sy;
    // 屏幕下方向在地面上的分量（沿镜头朝向）
    const fx = -sy, fz = -cy;
    const k = scale / Math.max(0.35, Math.sin(this.pitch));
    this.target[0] += (-dx * rx + dy * fx) * k;
    this.target[2] += (-dx * rz + dy * fz) * k;
    const limX = 12 + 8, limZ = 7.2 + 8;
    this.target[0] = clamp(this.target[0], -limX, limX);
    this.target[2] = clamp(this.target[2], -limZ, limZ);
  }

  zoom(deltaY) {
    this.anim = null;
    const k = Math.exp(clamp(deltaY, -400, 400) * 0.0011);
    this.dist = clamp(this.dist * k, 9.5, 92);
  }

  /** 屏幕像素坐标 → 世界射线（y 平面上的落点） */
  screenToWorld(sx, sy, planeY = 0.1) {
    const vp = this.viewProj();
    const inv = mat4Invert(vp);
    const nx = (sx / this.width) * 2 - 1;
    const ny = 1 - (sy / this.height) * 2;
    const p0 = transformPoint(inv, [nx, ny, -1]);
    const p1 = transformPoint(inv, [nx, ny, 1]);
    const a = [p0[0] / p0[3], p0[1] / p0[3], p0[2] / p0[3]];
    const b = [p1[0] / p1[3], p1[1] / p1[3], p1[2] / p1[3]];
    const dy = b[1] - a[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (planeY - a[1]) / dy;
    if (t < 0) return null;
    return [a[0] + (b[0] - a[0]) * t, planeY, a[2] + (b[2] - a[2]) * t];
  }

  project(vp, p) {
    const r = transformPoint(vp, p);
    if (r[3] <= 0.001) return { x: 0, y: 0, z: 0, ok: false };
    return {
      x: (r[0] / r[3] * 0.5 + 0.5) * this.width,
      y: (0.5 - r[1] / r[3] * 0.5) * this.height,
      z: r[2] / r[3],
      ok: true,
    };
  }
}

/** 网格坐标 → 世界坐标（格子中心） */
export function gridToWorld(gx, gy, y = 0, cols = 15, rows = 9) {
  return [(gx - (cols - 1) / 2) * 1.6, y, (gy - (rows - 1) / 2) * 1.6];
}