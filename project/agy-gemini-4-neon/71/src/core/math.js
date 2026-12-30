// Core math, 3D matrices (AE right-handed coordinate system: +X right, +Y down, +Z into screen),
// deterministic PRNG, and 1D/3D procedural noise.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function hexToRgb01(hex) {
  if (Array.isArray(hex)) return [hex[0] ?? 1, hex[1] ?? 1, hex[2] ?? 1];
  const s = String(hex || '#ffffff').replace('#', '');
  const full = s.length === 3 ? s.split('').map(c => c + c).join('') : s.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgb01ToHex(rgb) {
  const c = (v) => clamp(Math.round((v || 0) * 255), 0, 255).toString(16).padStart(2, '0');
  return '#' + c(rgb[0]) + c(rgb[1]) + c(rgb[2]);
}

// --- Vec3 helpers ---
export function v3Add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function v3Scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
export function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function v3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function v3Len(a) { return Math.hypot(a[0], a[1], a[2]); }
export function v3Dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
export function v3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}
export function v3Lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// --- Mat4 (column-major Float32Array(16)) ---
export function m4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function m4Clone(a) {
  return new Float32Array(a);
}

export function m4Multiply(a, b, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  let b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
  out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
  out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
  out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
  out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  return out;
}

export function m4Invert(a, out = new Float32Array(16)) {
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
  if (Math.abs(det) < 1e-12) return m4Identity(out);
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

export function m4NormalMat3(m, out = new Float32Array(9)) {
  const inv = m4Invert(m);
  // transpose of upper-left 3x3 of inverse
  out[0] = inv[0]; out[1] = inv[4]; out[2] = inv[8];
  out[3] = inv[1]; out[4] = inv[5]; out[5] = inv[9];
  out[6] = inv[2]; out[7] = inv[6]; out[8] = inv[10];
  return out;
}

export function m4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function m4Ortho(left, right, bottom, top, near, far, out = new Float32Array(16)) {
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

// AE World Space: +X right, +Y down, +Z into screen.
// Pass up = [0, -1, 0] for upright AE cameras!
export function m4LookAt(eye, target, up = [0, -1, 0], out = new Float32Array(16)) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz);
  if (len < 1e-6) { zx = 0; zy = 0; zz = -1; } else { zx /= len; zy /= len; zz /= len; }

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-6) {
    // fallback up if looking vertically along Y
    const fb = [0, 0, 1];
    xx = fb[1] * zz - fb[2] * zy;
    xy = fb[2] * zx - fb[0] * zz;
    xz = fb[0] * zy - fb[1] * zx;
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

export function m4Translate(x, y, z, out = new Float32Array(16)) {
  m4Identity(out);
  out[12] = x; out[13] = y; out[14] = z;
  return out;
}

export function m4Scale(x, y, z, out = new Float32Array(16)) {
  m4Identity(out);
  out[0] = x; out[5] = y; out[10] = z;
  return out;
}

export function m4RotateX(rad, out = new Float32Array(16)) {
  m4Identity(out);
  const c = Math.cos(rad), s = Math.sin(rad);
  out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
  return out;
}

export function m4RotateY(rad, out = new Float32Array(16)) {
  m4Identity(out);
  const c = Math.cos(rad), s = Math.sin(rad);
  out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
  return out;
}

export function m4RotateZ(rad, out = new Float32Array(16)) {
  m4Identity(out);
  const c = Math.cos(rad), s = Math.sin(rad);
  out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
  return out;
}

// Build AE Layer local matrix: T(position) * Rz * Ry * Rx * S(scale/100) * T(-anchor)
export function m4FromAETransform(tf) {
  const pos = tf.position || [0, 0, 0];
  const anc = tf.anchor || [0, 0, 0];
  const scl = tf.scale || [100, 100, 100];
  const rx = (tf.rotationX || 0) * DEG2RAD;
  const ry = (tf.rotationY || 0) * DEG2RAD;
  const rz = (tf.rotation || 0) * DEG2RAD;

  const tPos = m4Translate(pos[0] || 0, pos[1] || 0, pos[2] || 0);
  const rZ = m4RotateZ(rz);
  const rY = m4RotateY(ry);
  const rX = m4RotateX(rx);
  const sc = m4Scale((scl[0] ?? 100) / 100, (scl[1] ?? 100) / 100, (scl[2] ?? 100) / 100);
  const tAnc = m4Translate(-(anc[0] || 0), -(anc[1] || 0), -(anc[2] || 0));

  let m = m4Multiply(tPos, rZ);
  m = m4Multiply(m, rY);
  m = m4Multiply(m, rX);
  m = m4Multiply(m, sc);
  m = m4Multiply(m, tAnc);
  return m;
}

// Decompose a local matrix (assuming anchor = [0,0,0] or preserving existing anchor) back to AE TRS.
export function decomposeToAETransform(mat, anchor = [0, 0, 0]) {
  // First undo T(-anchor): M_noAnchor = M * T(anchor)
  const m = m4Multiply(mat, m4Translate(anchor[0] || 0, anchor[1] || 0, anchor[2] || 0));
  const px = m[12], py = m[13], pz = m[14];

  let sx = Math.hypot(m[0], m[1], m[2]);
  let sy = Math.hypot(m[4], m[5], m[6]);
  let sz = Math.hypot(m[8], m[9], m[10]);

  // Check determinant sign for negative scale
  const det = m[0] * (m[5] * m[10] - m[6] * m[9])
            - m[4] * (m[1] * m[10] - m[2] * m[9])
            + m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (det < 0) sx = -sx;

  const isx = Math.abs(sx) > 1e-6 ? 1 / sx : 0;
  const isy = Math.abs(sy) > 1e-6 ? 1 / sy : 0;
  const isz = Math.abs(sz) > 1e-6 ? 1 / sz : 0;

  // Rotation matrix R = Rz * Ry * Rx (column-major: r_row_col = m[col*4 + row])
  const r00 = m[0] * isx, r10 = m[1] * isx, r20 = m[2] * isx;
  const r01 = m[4] * isy, r11 = m[5] * isy, r21 = m[6] * isy;
  const r02 = m[8] * isz, r12 = m[9] * isz, r22 = m[10] * isz;

  // For R = Rz * Ry * Rx:
  // r20 = -sin(ry), r21 = cos(ry)*sin(rx), r22 = cos(ry)*cos(rx)
  // r10 = sin(rz)*cos(ry), r00 = cos(rz)*cos(ry)
  const sy_val = clamp(-r20, -1, 1);
  const ry = Math.asin(sy_val);
  let rx = 0, rz = 0;
  if (Math.abs(Math.cos(ry)) > 1e-5) {
    rx = Math.atan2(r21, r22);
    rz = Math.atan2(r10, r00);
  } else {
    rx = Math.atan2(-r12, r11);
    rz = 0;
  }

  return {
    position: [px, py, pz],
    scale: [sx * 100, sy * 100, sz * 100],
    rotationX: rx * RAD2DEG,
    rotationY: ry * RAD2DEG,
    rotation: rz * RAD2DEG,
  };
}

export function m4TransformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2] || 0;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  const iw = Math.abs(w) > 1e-8 ? 1 / w : 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) * iw,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) * iw,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) * iw,
  ];
}

export function m4TransformVec4(m, x, y, z, w = 1) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12] * w,
    m[1] * x + m[5] * y + m[9] * z + m[13] * w,
    m[2] * x + m[6] * y + m[10] * z + m[14] * w,
    m[3] * x + m[7] * y + m[11] * z + m[15] * w,
  ];
}

export function m4TransformDir(m, d) {
  const x = d[0], y = d[1], z = d[2] || 0;
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}

// --- Deterministic PRNG & Procedural Noise ---
export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hashInt(n) {
  let x = (n | 0) ^ 0x27d4eb2d;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

// Smooth deterministic 1D noise in [-1, 1] for reproducible wiggle()
export function smoothNoise1D(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hashInt(i + seed * 374761393) * 2 - 1;
  const b = hashInt(i + 1 + seed * 374761393) * 2 - 1;
  return a + (b - a) * u;
}

function hash3(ix, iy, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise3D(x, y, z, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return (y0 + (y1 - y0) * uz) * 2 - 1;
}

export function fbm3D(x, y, z, octaves = 3, seed = 1) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise3D(x * freq, y * freq, z * freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / (norm || 1);
}

export function vectorNoise3D(x, y, z, seed = 1) {
  return [
    fbm3D(x, y, z, 2, seed),
    fbm3D(x + 31.7, y + 17.3, z + 5.1, 2, seed + 101),
    fbm3D(x - 11.4, y + 43.9, z - 27.2, 2, seed + 211),
  ];
}
