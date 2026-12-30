// 2D/3D Vector, 4x4 Matrix, Raycasting, Deterministic PRNG & 3D Noise Utilities

export const EPSILON = 1e-6;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  if (Math.abs(edge1 - edge0) < EPSILON) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function vec2Add(a, b) {
  return [a[0] + b[0], a[1] + b[1]];
}

export function vec2Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1]];
}

export function vec2Scale(a, s) {
  return [a[0] * s, a[1] * s];
}

export function vec2Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1];
}

export function vec2Cross(a, b) {
  return a[0] * b[1] - a[1] * b[0];
}

export function vec2Len(a) {
  return Math.hypot(a[0], a[1]);
}

export function vec2Dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function vec2Norm(a) {
  const l = Math.hypot(a[0], a[1]);
  return l > EPSILON ? [a[0] / l, a[1] / l] : [0, 0];
}

export function vec2Lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function vec3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], (a[2] || 0) + (b[2] || 0)];
}

export function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];
}

export function vec3Scale(a, s) {
  return [a[0] * s, a[1] * s, (a[2] || 0) * s];
}

export function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + (a[2] || 0) * (b[2] || 0);
}

export function vec3Cross(a, b) {
  const az = a[2] || 0;
  const bz = b[2] || 0;
  return [
    a[1] * bz - az * b[1],
    az * b[0] - a[0] * bz,
    a[0] * b[1] - a[1] * b[0]
  ];
}

export function vec3Len(a) {
  return Math.hypot(a[0], a[1], a[2] || 0);
}

export function vec3Dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));
}

export function vec3Norm(a) {
  const z = a[2] || 0;
  const l = Math.hypot(a[0], a[1], z);
  return l > EPSILON ? [a[0] / l, a[1] / l, z / l] : [0, 0, 1];
}

export function vec3Lerp(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t
  ];
}

// Column-major 4x4 Matrices (WebGL convention)
export function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
  return m;
}

export function mat4Clone(a) {
  return new Float32Array(a);
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let i = 0; i < 4; i++) {
    const idx = i * 4;
    const b0 = b[idx], b1 = b[idx + 1], b2 = b[idx + 2], b3 = b[idx + 3];
    out[idx] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[idx + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[idx + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[idx + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}

export function mat4FromTranslation(x, y, z = 0) {
  const m = mat4Identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

export function mat4FromScaling(sx, sy, sz = 1) {
  const m = mat4Identity();
  m[0] = sx; m[5] = sy; m[10] = sz;
  return m;
}

export function mat4FromRotationX(rad) {
  const m = mat4Identity();
  const c = Math.cos(rad), s = Math.sin(rad);
  m[5] = c; m[6] = s;
  m[9] = -s; m[10] = c;
  return m;
}

export function mat4FromRotationY(rad) {
  const m = mat4Identity();
  const c = Math.cos(rad), s = Math.sin(rad);
  m[0] = c; m[2] = -s;
  m[8] = s; m[10] = c;
  return m;
}

export function mat4FromRotationZ(rad) {
  const m = mat4Identity();
  const c = Math.cos(rad), s = Math.sin(rad);
  m[0] = c; m[1] = s;
  m[4] = -s; m[5] = c;
  return m;
}

// Build AE-style TRS * (-Anchor) matrix: T(pos) * Rz * Ry * Rx * S(scale/100) * T(-anchor)
export function mat4ComposeLayerTRS(pos, rotDegXYZ, scalePct, anchor) {
  const px = pos[0] || 0, py = pos[1] || 0, pz = pos[2] || 0;
  const rx = (rotDegXYZ[0] || 0) * DEG2RAD;
  const ry = (rotDegXYZ[1] || 0) * DEG2RAD;
  const rz = (rotDegXYZ[2] || 0) * DEG2RAD;
  const sx = (scalePct[0] ?? 100) / 100;
  const sy = (scalePct[1] ?? 100) / 100;
  const sz = (scalePct[2] ?? 100) / 100;
  const ax = anchor[0] || 0, ay = anchor[1] || 0, az = anchor[2] || 0;

  let m = mat4FromTranslation(px, py, pz);
  if (Math.abs(rz) > 1e-8) m = mat4Multiply(m, mat4FromRotationZ(rz));
  if (Math.abs(ry) > 1e-8) m = mat4Multiply(m, mat4FromRotationY(ry));
  if (Math.abs(rx) > 1e-8) m = mat4Multiply(m, mat4FromRotationX(rx));
  m = mat4Multiply(m, mat4FromScaling(sx, sy, sz));
  if (Math.abs(ax) > 1e-8 || Math.abs(ay) > 1e-8 || Math.abs(az) > 1e-8) {
    m = mat4Multiply(m, mat4FromTranslation(-ax, -ay, -az));
  }
  return m;
}

export function mat4Invert(a) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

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
  if (Math.abs(det) < 1e-12) return mat4Identity();
  det = 1.0 / det;

  const out = new Float32Array(16);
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

// Decompose world 4x4 matrix into approximate TRS (with zero anchor) for parenting preservation
export function mat4DecomposeTRS(m) {
  const pos = [m[12], m[13], m[14]];
  let sx = Math.hypot(m[0], m[1], m[2]);
  let sy = Math.hypot(m[4], m[5], m[6]);
  let sz = Math.hypot(m[8], m[9], m[10]);

  const det =
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[4] * (m[1] * m[10] - m[2] * m[9]) +
    m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (det < 0) sx = -sx;

  const isx = Math.abs(sx) > 1e-8 ? 1 / sx : 0;
  const isy = Math.abs(sy) > 1e-8 ? 1 / sy : 0;
  const isz = Math.abs(sz) > 1e-8 ? 1 / sz : 0;

  const r00 = m[0] * isx, r01 = m[4] * isy, r02 = m[8] * isz;
  const r10 = m[1] * isx, r11 = m[5] * isy, r12 = m[9] * isz;
  const r20 = m[2] * isx, r21 = m[6] * isy, r22 = m[10] * isz;

  // R = Rz * Ry * Rx => r20 = -sin(ry)
  const syClamp = clamp(-r20, -1, 1);
  const ry = Math.asin(syClamp);
  let rx = 0, rz = 0;
  if (Math.abs(syClamp) < 0.99999) {
    rx = Math.atan2(r21, r22);
    rz = Math.atan2(r10, r00);
  } else {
    rx = Math.atan2(-r12, r11);
    rz = 0;
  }

  return {
    position: pos,
    rotation: [rx * RAD2DEG, ry * RAD2DEG, rz * RAD2DEG],
    scale: [sx * 100, sy * 100, sz * 100]
  };
}

export function mat4Perspective(fovYRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovYRad * 0.5);
  const nf = 1.0 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Ortho(left, right, bottom, top, near, far) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

// Note: AE screen space has +X right, +Y down (or in 3D world we keep comp center or AE coords:
// Let's use AE-compatible 3D coordinates where (compW/2, compH/2, 0) is comp center, +X right, +Y down, +Z away or towards camera.
// Using standard right-handed 3D world where (compW/2, compH/2, 0) is screen center, +X right, +Y down, -Z towards viewer (so camera at Z = -1200 looking at Z = 0 with up = [0, -1, 0]) makes 2D (x, y, 0) match 3D (x, y, 0) seamlessly!
export function mat4LookAt(eye, target, up = [0, -1, 0]) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz);
  if (len < EPSILON) {
    zz = -1; len = 1;
  }
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < EPSILON) {
    xx = 1; xy = 0; xz = 0;
  } else {
    xx /= len; xy /= len; xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4TransformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2] || 0;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
  ];
}

export function mat4TransformDir(m, d) {
  const x = d[0], y = d[1], z = d[2] || 0;
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z
  ];
}

export function projectWorldToComp(vpMatrix, worldPos, compW, compH) {
  const x = worldPos[0], y = worldPos[1], z = worldPos[2] || 0;
  const cx = vpMatrix[0] * x + vpMatrix[4] * y + vpMatrix[8] * z + vpMatrix[12];
  const cy = vpMatrix[1] * x + vpMatrix[5] * y + vpMatrix[9] * z + vpMatrix[13];
  const cz = vpMatrix[2] * x + vpMatrix[6] * y + vpMatrix[10] * z + vpMatrix[14];
  const cw = vpMatrix[3] * x + vpMatrix[7] * y + vpMatrix[11] * z + vpMatrix[15];
  if (cw <= 0.001) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  return [
    (ndcX * 0.5 + 0.5) * compW,
    (0.5 - ndcY * 0.5) * compH,
    ndcZ,
    cw
  ];
}

export function unprojectCompRay(invVP, compX, compY, compW, compH) {
  const ndcX = (compX / compW) * 2 - 1;
  const ndcY = 1 - (compY / compH) * 2;
  const nearPt = mat4TransformPoint(invVP, [ndcX, ndcY, -1]);
  const farPt = mat4TransformPoint(invVP, [ndcX, ndcY, 1]);
  const dir = vec3Norm(vec3Sub(farPt, nearPt));
  return { origin: nearPt, dir };
}

// Moller-Trumbore Ray-Triangle Intersection
export function rayIntersectTriangle(rayOrigin, rayDir, v0, v1, v2) {
  const e1 = vec3Sub(v1, v0);
  const e2 = vec3Sub(v2, v0);
  const h = vec3Cross(rayDir, e2);
  const a = vec3Dot(e1, h);
  if (Math.abs(a) < 1e-7) return null;
  const f = 1.0 / a;
  const s = vec3Sub(rayOrigin, v0);
  const u = f * vec3Dot(s, h);
  if (u < 0 || u > 1) return null;
  const q = vec3Cross(s, e1);
  const v = f * vec3Dot(rayDir, q);
  if (v < 0 || u + v > 1) return null;
  const t = f * vec3Dot(e2, q);
  return t > 1e-4 ? t : null;
}

export function rayIntersectPlane(rayOrigin, rayDir, planePoint, planeNormal) {
  const denom = vec3Dot(planeNormal, rayDir);
  if (Math.abs(denom) < 1e-7) return null;
  const t = vec3Dot(vec3Sub(planePoint, rayOrigin), planeNormal) / denom;
  if (t < 0) return null;
  return vec3Add(rayOrigin, vec3Scale(rayDir, t));
}

// Deterministic Hash & Mulberry32 PRNG
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 3D Value/Gradient Smooth Noise & Curl Noise
function hash3(ix, iy, iz, seed = 0) {
  let h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1597334677) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (((h ^ (h >>> 16)) >>> 0) / 2147483647.5) - 1.0;
}

export function noise3D(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return nxy0 + (nxy1 - nxy0) * uz;
}

export function fbm3D(x, y, z, octaves = 3, seed = 0) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return norm > 0 ? sum / norm : 0;
}

export function curlNoise3D(x, y, z, seed = 0) {
  const e = 0.05;
  const dx_y = (noise3D(x, y + e, z, seed + 17) - noise3D(x, y - e, z, seed + 17)) / (2 * e);
  const dx_z = (noise3D(x, y, z + e, seed + 31) - noise3D(x, y, z - e, seed + 31)) / (2 * e);
  const dy_x = (noise3D(x + e, y, z, seed + 31) - noise3D(x - e, y, z, seed + 31)) / (2 * e);
  const dy_z = (noise3D(x, y, z + e, seed + 7) - noise3D(x, y, z - e, seed + 7)) / (2 * e);
  const dz_x = (noise3D(x + e, y, z, seed + 17) - noise3D(x - e, y, z, seed + 17)) / (2 * e);
  const dz_y = (noise3D(x, y + e, z, seed + 7) - noise3D(x, y - e, z, seed + 7)) / (2 * e);
  return [dx_y - dy_z, dy_x - dz_x, dz_y - dx_z];
}
