/**
 * Compact WebGL math utilities (column-major Float32Array matrices).
 */

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1 / Math.tan(fovRad / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function mat4Ortho(left, right, bottom, top, near, far, out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 2 / (right - left);
  out[5] = 2 / (top - bottom);
  out[10] = -2 / (far - near);
  out[12] = -(right + left) / (right - left);
  out[13] = -(top + bottom) / (top - bottom);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
  return out;
}

export function mat4LookAt(eye, target, up, out = new Float32Array(16)) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let zlen = Math.hypot(zx, zy, zz) || 1;
  zx /= zlen; zy /= zlen; zz /= zlen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xlen = Math.hypot(xx, xy, xz) || 1;
  xx /= xlen; xy /= xlen; xz /= xlen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[4] = xy; out[8]  = xz; out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[1] = yx; out[5] = yy; out[9]  = yz; out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[2] = zx; out[6] = zy; out[10] = zz; out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[3] = 0;  out[7] = 0;  out[11] = 0;  out[15] = 1;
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
  if (!det) return mat4Identity(out);
  det = 1 / det;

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

/**
 * Build TRS model matrix with Y-axis rotation (standard yaw) plus optional X/Z tilt.
 */
export function mat4TRS(tx, ty, tz, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0, out = new Float32Array(16)) {
  const cy = Math.cos(ry), syA = Math.sin(ry);
  const cx = Math.cos(rx), sxA = Math.sin(rx);
  const cz = Math.cos(rz), szA = Math.sin(rz);

  // R = Ry * Rx * Rz
  const m00 = cy * cz + syA * sxA * szA;
  const m01 = cx * szA;
  const m02 = -syA * cz + cy * sxA * szA;

  const m10 = -cy * szA + syA * sxA * cz;
  const m11 = cx * cz;
  const m12 = syA * szA + cy * sxA * cz;

  const m20 = syA * cx;
  const m21 = -sxA;
  const m22 = cy * cx;

  out[0] = m00 * sx; out[4] = m10 * sy; out[8]  = m20 * sz; out[12] = tx;
  out[1] = m01 * sx; out[5] = m11 * sy; out[9]  = m21 * sz; out[13] = ty;
  out[2] = m02 * sx; out[6] = m12 * sy; out[10] = m22 * sz; out[14] = tz;
  out[3] = 0;        out[7] = 0;        out[11] = 0;        out[15] = 1;
  return out;
}

export function projectPoint(worldX, worldY, worldZ, viewProj, width, height) {
  const x = viewProj[0] * worldX + viewProj[4] * worldY + viewProj[8] * worldZ + viewProj[12];
  const y = viewProj[1] * worldX + viewProj[5] * worldY + viewProj[9] * worldZ + viewProj[13];
  const w = viewProj[3] * worldX + viewProj[7] * worldY + viewProj[11] * worldZ + viewProj[15];
  if (w <= 0.001) return null;
  const ndcX = x / w;
  const ndcY = y / w;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (1 - (ndcY * 0.5 + 0.5)) * height,
    w,
    visible: ndcX >= -1.15 && ndcX <= 1.15 && ndcY >= -1.15 && ndcY <= 1.15,
  };
}

export function unprojectRay(screenX, screenY, width, height, invViewProj) {
  const nx = (screenX / width) * 2 - 1;
  const ny = 1 - (screenY / height) * 2;
  const mul = (z) => {
    const x = invViewProj[0] * nx + invViewProj[4] * ny + invViewProj[8] * z + invViewProj[12];
    const y = invViewProj[1] * nx + invViewProj[5] * ny + invViewProj[9] * z + invViewProj[13];
    const zz = invViewProj[2] * nx + invViewProj[6] * ny + invViewProj[10] * z + invViewProj[14];
    const w = invViewProj[3] * nx + invViewProj[7] * ny + invViewProj[11] * z + invViewProj[15];
    return [x / w, y / w, zz / w];
  };
  const near = mul(-1);
  const far = mul(1);
  let dx = far[0] - near[0];
  let dy = far[1] - near[1];
  let dz = far[2] - near[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { origin: near, dir: [dx / len, dy / len, dz / len] };
}

export function rayPlaneY(ray, planeY = 0) {
  if (Math.abs(ray.dir[1]) < 1e-5) return null;
  const t = (planeY - ray.origin[1]) / ray.dir[1];
  if (t < 0) return null;
  return [
    ray.origin[0] + ray.dir[0] * t,
    planeY,
    ray.origin[2] + ray.dir[2] * t,
  ];
}

export function hexToRgb(hex) {
  const c = hex.replace('#', '');
  const n = parseInt(c, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
