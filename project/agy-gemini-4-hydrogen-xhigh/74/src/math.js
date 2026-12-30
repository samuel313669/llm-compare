// Deterministic math, PRNG, 3D noise, splines, and 4x4 matrix utilities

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

export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function pulseWindow(t, start, end, fadeIn = 0.25, fadeOut = 0.35) {
  if (t <= start || t >= end) return 0;
  const a = smoothstep(start, start + fadeIn, t);
  const b = 1 - smoothstep(end - fadeOut, end, t);
  return a * b;
}

export function hash3(ix, iy, iz, seed = 1337) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 2147483647) ^ Math.imul(seed, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise3D(x, y, z, seed = 1337) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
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

  const nx00 = lerp(n000, n100, ux);
  const nx10 = lerp(n010, n110, ux);
  const nx01 = lerp(n001, n101, ux);
  const nx11 = lerp(n011, n111, ux);
  const nxy0 = lerp(nx00, nx10, uy);
  const nxy1 = lerp(nx01, nx11, uy);
  return lerp(nxy0, nxy1, uz);
}

export function fbm3D(x, y, z, octaves = 3, seed = 1337) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3D(x * freq, y * freq, z * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function v3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function v3Add(a, b, out = [0, 0, 0]) {
  out[0] = a[0] + b[0];
  out[1] = a[1] + b[1];
  out[2] = a[2] + b[2];
  return out;
}

export function v3Sub(a, b, out = [0, 0, 0]) {
  out[0] = a[0] - b[0];
  out[1] = a[1] - b[1];
  out[2] = a[2] - b[2];
  return out;
}

export function v3Scale(a, s, out = [0, 0, 0]) {
  out[0] = a[0] * s;
  out[1] = a[1] * s;
  out[2] = a[2] * s;
  return out;
}

export function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function v3Norm(a, out = [0, 0, 0]) {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  out[0] = a[0] / len;
  out[1] = a[1] / len;
  out[2] = a[2] / len;
  return out;
}

export function v3Cross(a, b, out = [0, 0, 0]) {
  const ax = a[0], ay = a[1], az = a[2];
  const bx = b[0], by = b[1], bz = b[2];
  out[0] = ay * bz - az * by;
  out[1] = az * bx - ax * bz;
  out[2] = ax * by - ay * bx;
  return out;
}

export function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function v3Lerp(a, b, t, out = [0, 0, 0]) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

// Column-major 4x4 matrices matching WebGL conventions
export function m4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

export function m4Multiply(a, b, out = new Float32Array(16)) {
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

export function m4LookAt(eye, target, up, out = new Float32Array(16)) {
  const zx = eye[0] - target[0];
  const zy = eye[1] - target[1];
  const zz = eye[2] - target[2];
  const zLen = Math.hypot(zx, zy, zz) || 1;
  const fz0 = zx / zLen, fz1 = zy / zLen, fz2 = zz / zLen;

  let xx = up[1] * fz2 - up[2] * fz1;
  let xy = up[2] * fz0 - up[0] * fz2;
  let xz = up[0] * fz1 - up[1] * fz0;
  let xLen = Math.hypot(xx, xy, xz);
  if (xLen < 1e-6) {
    xx = 1; xy = 0; xz = 0; xLen = 1;
  }
  xx /= xLen; xy /= xLen; xz /= xLen;

  const yx = fz1 * xz - fz2 * xy;
  const yy = fz2 * xx - fz0 * xz;
  const yz = fz0 * xy - fz1 * xx;

  out[0] = xx; out[4] = xy; out[8] = xz; out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[1] = yx; out[5] = yy; out[9] = yz; out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[2] = fz0; out[6] = fz1; out[10] = fz2; out[14] = -(fz0 * eye[0] + fz1 * eye[1] + fz2 * eye[2]);
  out[3] = 0; out[7] = 0; out[11] = 0; out[15] = 1;
  return out;
}

export function m4FromTRS(pos, yaw, pitch, roll, scale = 1, out = new Float32Array(16)) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  // Y (yaw) * X (pitch) * Z (roll)
  const m00 = cy * cr + sy * sp * sr;
  const m01 = cp * sr;
  const m02 = -sy * cr + cy * sp * sr;

  const m10 = -cy * sr + sy * sp * cr;
  const m11 = cp * cr;
  const m12 = sy * sr + cy * sp * cr;

  const m20 = sy * cp;
  const m21 = -sp;
  const m22 = cy * cp;

  const sx = typeof scale === 'number' ? scale : scale[0];
  const syS = typeof scale === 'number' ? scale : scale[1];
  const sz = typeof scale === 'number' ? scale : scale[2];

  out[0] = m00 * sx; out[4] = m10 * syS; out[8] = m20 * sz; out[12] = pos[0];
  out[1] = m01 * sx; out[5] = m11 * syS; out[9] = m21 * sz; out[13] = pos[1];
  out[2] = m02 * sx; out[6] = m12 * syS; out[10] = m22 * sz; out[14] = pos[2];
  out[3] = 0;        out[7] = 0;         out[11] = 0;       out[15] = 1;
  return out;
}

// Construct model matrix aligning +Z forward to dir vector with minimal twist
export function m4FromDir(pos, dir, roll = 0, scale = 1, out = new Float32Array(16)) {
  const f = v3Norm(dir);
  const refUp = Math.abs(f[1]) > 0.96 ? [0, 0, 1] : [0, 1, 0];
  const r = v3Norm(v3Cross(refUp, f));
  const u = v3Cross(f, r);

  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rx = r[0] * cr + u[0] * sr;
  const ry = r[1] * cr + u[1] * sr;
  const rz = r[2] * cr + u[2] * sr;
  const ux = u[0] * cr - r[0] * sr;
  const uy = u[1] * cr - r[1] * sr;
  const uz = u[2] * cr - r[2] * sr;

  const sx = typeof scale === 'number' ? scale : scale[0];
  const syS = typeof scale === 'number' ? scale : scale[1];
  const sz = typeof scale === 'number' ? scale : scale[2];

  out[0] = rx * sx; out[4] = ux * syS; out[8] = f[0] * sz;  out[12] = pos[0];
  out[1] = ry * sx; out[5] = uy * syS; out[9] = f[1] * sz;  out[13] = pos[1];
  out[2] = rz * sx; out[6] = uz * syS; out[10] = f[2] * sz; out[14] = pos[2];
  out[3] = 0;       out[7] = 0;        out[11] = 0;         out[15] = 1;
  return out;
}

// Catmull-Rom spline with non-uniform time keyframes [{ t, pos, target, fov, roll }]
export function evalCatmullKeyframes(keys, t) {
  if (t <= keys[0].t) {
    return {
      pos: [...keys[0].pos],
      target: [...keys[0].target],
      fov: keys[0].fov,
      roll: keys[0].roll || 0,
    };
  }
  const last = keys.length - 1;
  if (t >= keys[last].t) {
    return {
      pos: [...keys[last].pos],
      target: [...keys[last].target],
      fov: keys[last].fov,
      roll: keys[last].roll || 0,
    };
  }

  let idx = 0;
  for (let i = 0; i < last; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) {
      idx = i;
      break;
    }
  }

  const k0 = keys[Math.max(0, idx - 1)];
  const k1 = keys[idx];
  const k2 = keys[idx + 1];
  const k3 = keys[Math.min(last, idx + 2)];

  const span = Math.max(1e-5, k2.t - k1.t);
  const u = (t - k1.t) / span;
  const u2 = u * u;
  const u3 = u2 * u;

  const crScalar = (p0, p1, p2, p3) =>
    0.5 * (
      2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3
    );

  const crVec = (v0, v1, v2, v3Out) => [
    crScalar(v0[0], v1[0], v2[0], v3Out[0]),
    crScalar(v0[1], v1[1], v2[1], v3Out[1]),
    crScalar(v0[2], v1[2], v2[2], v3Out[2]),
  ];

  // Smooth linear/hermite blend on FOV & roll to prevent overshoot
  const su = u * u * (3 - 2 * u);
  return {
    pos: crVec(k0.pos, k1.pos, k2.pos, k3.pos),
    target: crVec(k0.target, k1.target, k2.target, k3.target),
    fov: lerp(k1.fov, k2.fov, su),
    roll: lerp(k1.roll || 0, k2.roll || 0, su),
  };
}
