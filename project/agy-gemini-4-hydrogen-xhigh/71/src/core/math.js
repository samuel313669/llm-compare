/**
 * Core deterministic math, matrix, projection, and procedural noise utilities.
 * All matrices are column-major 4x4 Float64Array / Float32Array compatible with WebGL 2.
 */

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerpVec(a, b, t) {
  if (Array.isArray(a)) {
    const out = new Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = lerp(a[i], b[i] ?? a[i], t);
    return out;
  }
  if (a && typeof a === 'object') {
    const out = { ...a };
    for (const k of Object.keys(a)) {
      if (typeof a[k] === 'number' && typeof b?.[k] === 'number') {
        out[k] = lerp(a[k], b[k], t);
      }
    }
    return out;
  }
  return lerp(a, b, t);
}

// --- Deterministic Hashing & Seeded PRNG ---

export function hashUint(x) {
  let h = (x | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hashFloat(seed, x = 0, y = 0, z = 0) {
  let h = hashUint(seed);
  h = hashUint(h ^ (x | 0));
  h = hashUint(h ^ (y | 0));
  h = hashUint(h ^ (z | 0));
  return (h & 0xffffff) / 0x1000000;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Deterministic 1D / 3D Smooth Value & Gradient Noise ---

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function noise1D(t, seed = 1337) {
  const i0 = Math.floor(t);
  const f = t - i0;
  const u = fade(f);
  const g0 = hashFloat(seed, i0) * 2 - 1;
  const g1 = hashFloat(seed, i0 + 1) * 2 - 1;
  return lerp(g0 * f, g1 * (f - 1), u) * 2;
}

export function wiggleNoise(t, freq, amp, octaves = 1, ampMult = 0.5, seed = 101) {
  let total = 0;
  let curFreq = freq;
  let curAmp = amp;
  for (let o = 0; o < octaves; o++) {
    total += noise1D(t * curFreq, seed + o * 97) * curAmp;
    curFreq *= 2.01;
    curAmp *= ampMult;
  }
  return total;
}

export function noise3D(x, y, z, seed = 42) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);

  const n000 = hashFloat(seed, xi, yi, zi) * 2 - 1;
  const n100 = hashFloat(seed, xi + 1, yi, zi) * 2 - 1;
  const n010 = hashFloat(seed, xi, yi + 1, zi) * 2 - 1;
  const n110 = hashFloat(seed, xi + 1, yi + 1, zi) * 2 - 1;
  const n001 = hashFloat(seed, xi, yi, zi + 1) * 2 - 1;
  const n101 = hashFloat(seed, xi + 1, yi, zi + 1) * 2 - 1;
  const n011 = hashFloat(seed, xi, yi + 1, zi + 1) * 2 - 1;
  const n111 = hashFloat(seed, xi + 1, yi + 1, zi + 1) * 2 - 1;

  const nx00 = lerp(n000, n100, u);
  const nx10 = lerp(n010, n110, u);
  const nx01 = lerp(n001, n101, u);
  const nx11 = lerp(n011, n111, u);

  const nxy0 = lerp(nx00, nx10, v);
  const nxy1 = lerp(nx01, nx11, v);

  return lerp(nxy0, nxy1, w);
}

export function curlNoise3D(x, y, z, seed = 42) {
  const eps = 0.05;
  const dFy_dz = (noise3D(x, y, z + eps, seed + 17) - noise3D(x, y, z - eps, seed + 17)) / (2 * eps);
  const dFz_dy = (noise3D(x, y + eps, z, seed + 53) - noise3D(x, y - eps, z, seed + 53)) / (2 * eps);
  const dFz_dx = (noise3D(x + eps, y, z, seed + 53) - noise3D(x - eps, y, z, seed + 53)) / (2 * eps);
  const dFx_dz = (noise3D(x, y, z + eps, seed) - noise3D(x, y, z - eps, seed)) / (2 * eps);
  const dFx_dy = (noise3D(x, y + eps, z, seed) - noise3D(x, y - eps, z, seed)) / (2 * eps);
  const dFy_dx = (noise3D(x + eps, y, z, seed + 17) - noise3D(x - eps, y, z, seed + 17)) / (2 * eps);
  return [dFz_dy - dFy_dz, dFx_dz - dFz_dx, dFy_dx - dFx_dy];
}

// --- Vec3 Operations ---

export function v3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function v3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function v3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function v3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function v3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}

// --- 4x4 Column-Major Matrix Operations ---

export function mat4Identity(out = new Float64Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Multiply(a, b, out = new Float64Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[col * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[col * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[col * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

/**
 * Composes standard AE-style transform matrix:
 * M = T(position) * Rz(rz) * Ry(ry) * Rx(rx) * S(scale/100) * T(-anchor)
 */
export function mat4ComposeTRS(pos, anchor, scalePct, rotDeg, is3D = true) {
  const px = pos[0] || 0, py = pos[1] || 0, pz = is3D ? (pos[2] || 0) : 0;
  const ax = anchor[0] || 0, ay = anchor[1] || 0, az = is3D ? (anchor[2] || 0) : 0;
  const sx = (scalePct[0] ?? 100) / 100;
  const sy = (scalePct[1] ?? 100) / 100;
  const sz = is3D ? ((scalePct[2] ?? 100) / 100) : 1;

  const rx = is3D ? (rotDeg[0] || 0) * DEG2RAD : 0;
  const ry = is3D ? (rotDeg[1] || 0) * DEG2RAD : 0;
  const rz = (rotDeg[2] || 0) * DEG2RAD;

  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // R = Rz * Ry * Rx
  const r00 = cz * cy;
  const r01 = szr * cy;
  const r02 = -syr;

  const r10 = cz * syr * sxr - szr * cx;
  const r11 = szr * syr * sxr + cz * cx;
  const r12 = cy * sxr;

  const r20 = cz * syr * cx + szr * sxr;
  const r21 = szr * syr * cx - cz * sxr;
  const r22 = cy * cx;

  const m = new Float64Array(16);
  m[0] = r00 * sx;
  m[1] = r01 * sx;
  m[2] = r02 * sx;
  m[3] = 0;

  m[4] = r10 * sy;
  m[5] = r11 * sy;
  m[6] = r12 * sy;
  m[7] = 0;

  m[8] = r20 * sz;
  m[9] = r21 * sz;
  m[10] = r22 * sz;
  m[11] = 0;

  m[12] = px - (m[0] * ax + m[4] * ay + m[8] * az);
  m[13] = py - (m[1] * ax + m[5] * ay + m[9] * az);
  m[14] = pz - (m[2] * ax + m[6] * ay + m[10] * az);
  m[15] = 1;
  return m;
}

/**
 * Extracts local TRS values (position, rotationDeg, scalePct) from a local matrix given an anchor.
 * Used when reparenting layers while preserving exact world frame!
 */
export function decomposeMat4ToTRS(m, anchor = [0, 0, 0]) {
  const c0 = [m[0], m[1], m[2]];
  const c1 = [m[4], m[5], m[6]];
  const c2 = [m[8], m[9], m[10]];

  let sx = v3Len(c0);
  let sy = v3Len(c1);
  let sz = v3Len(c2);
  if (sx < 1e-8) sx = 1e-8;
  if (sy < 1e-8) sy = 1e-8;
  if (sz < 1e-8) sz = 1e-8;

  // Check determinant sign for negative scale
  const r0 = [c0[0] / sx, c0[1] / sx, c0[2] / sx];
  const r1 = [c1[0] / sy, c1[1] / sy, c1[2] / sy];
  let r2 = [c2[0] / sz, c2[1] / sz, c2[2] / sz];
  if (v3Dot(v3Cross(r0, r1), r2) < 0) {
    sx = -sx;
    r0[0] = -r0[0]; r0[1] = -r0[1]; r0[2] = -r0[2];
  }

  // R = Rz * Ry * Rx => r02 = -sin(ry)
  const syr = clamp(-r0[2], -1, 1);
  const ry = Math.asin(syr);
  let rx, rz;
  if (Math.abs(Math.cos(ry)) > 1e-5) {
    rx = Math.atan2(r1[2], r2[2]);
    rz = Math.atan2(r0[1], r0[0]);
  } else {
    rx = Math.atan2(-r2[1], r1[1]);
    rz = 0;
  }

  const ax = anchor[0] || 0, ay = anchor[1] || 0, az = anchor[2] || 0;
  const px = m[12] + m[0] * ax + m[4] * ay + m[8] * az;
  const py = m[13] + m[1] * ax + m[5] * ay + m[9] * az;
  const pz = m[14] + m[2] * ax + m[6] * ay + m[10] * az;

  return {
    position: [px, py, pz],
    scale: [sx * 100, sy * 100, sz * 100],
    rotation: [rx * RAD2DEG, ry * RAD2DEG, rz * RAD2DEG],
  };
}

export function mat4Invert(a, out = new Float64Array(16)) {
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
  if (Math.abs(det) < 1e-12) return mat4Identity(out);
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

export function mat4Perspective(fovYRad, aspect, near, far, out = new Float64Array(16)) {
  const f = 1.0 / Math.tan(fovYRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Ortho(left, right, bottom, top, near, far, out = new Float64Array(16)) {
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

export function mat4LookAt(eye, target, up = [0, 1, 0], out = new Float64Array(16)) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz);
  if (len < 1e-8) {
    zx = 0; zy = 0; zz = 1;
  } else {
    zx /= len; zy /= len; zz /= len;
  }

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-8) {
    // Fallback up vector when collinear
    const altUp = Math.abs(zz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    xx = altUp[1] * zz - altUp[2] * zy;
    xy = altUp[2] * zx - altUp[0] * zz;
    xz = altUp[0] * zy - altUp[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
  }
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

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
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  const invW = Math.abs(w) > 1e-8 ? 1 / w : 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) * invW,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) * invW,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) * invW,
  ];
}

export function mat4TransformDir(m, d) {
  const x = d[0], y = d[1], z = d[2] || 0;
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}

/**
 * Projects a 3D world point to 2D comp pixel coordinates (0..width, 0..height, y-down).
 * Returns null if behind camera near plane.
 */
export function projectWorldToComp(vpMatrix, p, compW, compH) {
  const x = p[0], y = p[1], z = p[2] || 0;
  const cx = vpMatrix[0] * x + vpMatrix[4] * y + vpMatrix[8] * z + vpMatrix[12];
  const cy = vpMatrix[1] * x + vpMatrix[5] * y + vpMatrix[9] * z + vpMatrix[13];
  const cz = vpMatrix[2] * x + vpMatrix[6] * y + vpMatrix[10] * z + vpMatrix[14];
  const cw = vpMatrix[3] * x + vpMatrix[7] * y + vpMatrix[11] * z + vpMatrix[15];
  if (cw <= 1e-4) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * compW,
    y: (0.5 - ndcY * 0.5) * compH,
    depth: ndcZ,
    w: cw,
  };
}

/**
 * Generates a world-space ray { origin, dir } from 2D comp pixel coordinates (y-down).
 */
export function unprojectCompToRay(invVP, compX, compY, compW, compH) {
  const ndcX = (compX / compW) * 2 - 1;
  const ndcY = 1 - (compY / compH) * 2;
  const pNear = mat4TransformPoint(invVP, [ndcX, ndcY, -1]);
  const pFar = mat4TransformPoint(invVP, [ndcX, ndcY, 1]);
  return {
    origin: pNear,
    dir: v3Norm(v3Sub(pFar, pNear)),
  };
}

export function hexToRgb01(hex) {
  if (Array.isArray(hex)) return [hex[0] ?? 1, hex[1] ?? 1, hex[2] ?? 1];
  const clean = String(hex || '#ffffff').replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b];
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [isNaN(r) ? 1 : r, isNaN(g) ? 1 : g, isNaN(b) ? 1 : b];
}

export function rgb01ToHex(rgb) {
  const toByte = (v) => clamp(Math.round((v || 0) * 255), 0, 255).toString(16).padStart(2, '0');
  return `#${toByte(rgb[0])}${toByte(rgb[1])}${toByte(rgb[2])}`;
}
