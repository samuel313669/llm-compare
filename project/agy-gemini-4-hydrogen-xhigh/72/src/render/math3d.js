// 3D 矩阵运算、Blender 风格轨道相机与射线拾取工具

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Mul(a, b, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col++) {
    const o = col * 4;
    const b0 = b[o], b1 = b[o + 1], b2 = b[o + 2], b3 = b[o + 3];
    out[o] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[o + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[o + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[o + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Ortho(left, right, bottom, top, near, far, out = new Float32Array(16)) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

export function mat4LookAt(eye, target, up, out = new Float32Array(16)) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[4] = xy; out[8] = xz; out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[1] = yx; out[5] = yy; out[9] = yz; out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[2] = zx; out[6] = zy; out[10] = zz; out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[3] = 0;  out[7] = 0;  out[11] = 0;  out[15] = 1;
  return out;
}

export function mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz, out = new Float32Array(16)) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // R = Ry * Rx * Rz
  const r00 = cy * cz + syr * sxr * szr;
  const r01 = cx * szr;
  const r02 = -syr * cz + cy * sxr * szr;

  const r10 = -cy * szr + syr * sxr * cz;
  const r11 = cx * cz;
  const r12 = syr * szr + cy * sxr * cz;

  const r20 = syr * cx;
  const r21 = -sxr;
  const r22 = cy * cx;

  out[0] = r00 * sx; out[4] = r10 * sy; out[8] = r20 * sz; out[12] = tx;
  out[1] = r01 * sx; out[5] = r11 * sy; out[9] = r21 * sz; out[13] = ty;
  out[2] = r02 * sx; out[6] = r12 * sy; out[10] = r22 * sz; out[14] = tz;
  out[3] = 0;        out[7] = 0;        out[11] = 0;        out[15] = 1;
  return out;
}

export function mat4Invert(m, out = new Float32Array(16)) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1.0 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

export class OrbitCamera {
  constructor() {
    this.target = [8.0, 0.25, 5.15];
    this.yaw = 0.24;
    this.pitch = 0.96;
    this.dist = 17.8;
    this.fov = (40 * Math.PI) / 180;
    this.aspect = 16 / 10;

    this.view = new Float32Array(16);
    this.proj = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.invVp = new Float32Array(16);
    this.eye = [8, 12, 16];
  }

  getDefaultParams(aspect = this.aspect) {
    // 根据屏幕长宽比保证整个 17x11 网络与出入口完全落在左右与上下 HUD 安全区之间
    const baseDist = aspect < 1.55 ? 23.8 + (1.55 - aspect) * 7.5 : 22.8;
    return {
      target: [8.15, 0.0, 5.55],
      yaw: 0.14,
      pitch: 1.00,
      dist: baseDist,
    };
  }

  reset(aspect = this.aspect) {
    const d = this.getDefaultParams(aspect);
    this.target[0] = d.target[0];
    this.target[1] = d.target[1];
    this.target[2] = d.target[2];
    this.yaw = d.yaw;
    this.pitch = d.pitch;
    this.dist = d.dist;
  }

  setCue(cue) {
    if (!cue) return;
    this.target[0] = cue.target[0];
    this.target[1] = cue.target[1];
    this.target[2] = cue.target[2];
    this.yaw = cue.yaw;
    this.pitch = cue.pitch;
    this.dist = cue.dist;
  }

  orbit(deltaX, deltaY) {
    this.yaw -= deltaX * 0.0065;
    this.pitch = Math.max(0.32, Math.min(1.42, this.pitch + deltaY * 0.0065));
  }

  pan(deltaX, deltaY) {
    // 沿相机的水平右向与前向平移目标点（与 Blender Shift+中键一致）
    const scale = this.dist * 0.0014;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    // 相机水平右向量 = (cosY, -sinY), 前向量 = (-sinY, -cosY)
    this.target[0] -= (cosY * deltaX + sinY * deltaY) * scale;
    this.target[2] -= (-sinY * deltaX + cosY * deltaY) * scale;
    this.target[0] = Math.max(-2, Math.min(18, this.target[0]));
    this.target[2] = Math.max(-2, Math.min(12, this.target[2]));
  }

  zoom(deltaWheel) {
    const factor = deltaWheel > 0 ? 1.09 : 0.917;
    this.dist = Math.max(6.5, Math.min(34.0, this.dist * factor));
  }

  updateMatrices(width, height) {
    this.aspect = Math.max(0.4, width / Math.max(1, height));
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);

    this.eye[0] = this.target[0] + this.dist * cp * sy;
    this.eye[1] = this.target[1] + this.dist * sp;
    this.eye[2] = this.target[2] + this.dist * cp * cy;

    mat4LookAt(this.eye, this.target, [0, 1, 0], this.view);
    mat4Perspective(this.fov, this.aspect, 0.3, 140.0, this.proj);
    mat4Mul(this.proj, this.view, this.vp);
    mat4Invert(this.vp, this.invVp);
  }

  project(wx, wy, wz, width, height) {
    const m = this.vp;
    const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
    const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (cw <= 0.001) return { x: -9999, y: -9999, visible: false };
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const ndcZ = cz / cw;
    return {
      x: (ndcX * 0.5 + 0.5) * width,
      y: (-ndcY * 0.5 + 0.5) * height,
      depth: ndcZ,
      visible: ndcZ >= -1 && ndcZ <= 1.05,
    };
  }

  screenRayToPlane(clientX, clientY, rect, planeY = 0.2) {
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    const unproj = (zNdc) => {
      const m = this.invVp;
      const x = m[0] * ndcX + m[4] * ndcY + m[8] * zNdc + m[12];
      const y = m[1] * ndcX + m[5] * ndcY + m[9] * zNdc + m[13];
      const z = m[2] * ndcX + m[6] * ndcY + m[10] * zNdc + m[14];
      const w = m[3] * ndcX + m[7] * ndcY + m[11] * zNdc + m[15];
      return [x / w, y / w, z / w];
    };

    const p0 = unproj(-1);
    const p1 = unproj(1);
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (planeY - p0[1]) / dy;
    if (t < 0) return null;
    return {
      x: p0[0] + (p1[0] - p0[0]) * t,
      y: planeY,
      z: p0[2] + (p1[2] - p0[2]) * t,
    };
  }
}
