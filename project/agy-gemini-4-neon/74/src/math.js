// Deterministic 3D math, curves, transforms, and seeded PRNG utilities.
// Right-handed coordinate convention across the entire engine:
//   +Z = Fleet forward (Bow = +560, Stern = -560)
//   +Y = Dorsal / Up
//   +X = Port (Left when looking toward +Z)
//   -X = Starboard (Right when looking toward +Z)

export const TAU = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;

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

export function fract(x) {
  return x - Math.floor(x);
}

// Fast deterministic Mulberry32 PRNG
export function createRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 3D hash -> [0, 1)
export function hash3(x, y, z) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Value noise 3D for asteroid sculpting & organic strata
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, ux);
  const nx10 = lerp(n010, n110, ux);
  const nx01 = lerp(n001, n101, ux);
  const nx11 = lerp(n011, n111, ux);
  return lerp(lerp(nx00, nx10, uy), lerp(nx01, nx11, uy), uz);
}

export function fbm3(x, y, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// Vec3 helpers
export function vec3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function v3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function v3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function v3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function v3Lerp(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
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

export function v3Dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function v3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}

// Catmull-Rom spline evaluation for smooth cinematic camera & shuttle trajectories
export function catmullRom3(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3),
  ];
}

// Sample a polyline of timed keyframes [{ t, pos, target, fov, roll }] with Catmull-Rom
export function sampleKeyframes(keys, time) {
  const n = keys.length;
  if (time <= keys[0].t) {
    return {
      pos: keys[0].pos.slice(),
      target: keys[0].target.slice(),
      fov: keys[0].fov,
      roll: keys[0].roll || 0,
    };
  }
  if (time >= keys[n - 1].t) {
    return {
      pos: keys[n - 1].pos.slice(),
      target: keys[n - 1].target.slice(),
      fov: keys[n - 1].fov,
      roll: keys[n - 1].roll || 0,
    };
  }
  let idx = 0;
  for (let i = 0; i < n - 1; i++) {
    if (time >= keys[i].t && time <= keys[i + 1].t) {
      idx = i;
      break;
    }
  }
  const k1 = keys[idx];
  const k2 = keys[idx + 1];
  const k0 = keys[Math.max(0, idx - 1)];
  const k3 = keys[Math.min(n - 1, idx + 2)];
  const u = clamp((time - k1.t) / Math.max(1e-6, k2.t - k1.t), 0, 1);

  return {
    pos: catmullRom3(k0.pos, k1.pos, k2.pos, k3.pos, u),
    target: catmullRom3(k0.target, k1.target, k2.target, k3.target, u),
    fov: lerp(k1.fov, k2.fov, smootherstep(0, 1, u)),
    roll: lerp(k1.roll || 0, k2.roll || 0, smootherstep(0, 1, u)),
  };
}

// Quadratic & Cubic Bezier curves for missile arcs and shuttle flight paths
export function bezier3(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const u2 = u * u;
  const u3 = u2 * u;
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    u3 * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t3 * p3[0],
    u3 * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t3 * p3[1],
    u3 * p0[2] + 3 * u2 * t * p1[2] + 3 * u * t2 * p2[2] + t3 * p3[2],
  ];
}

export function bezier3Deriv(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  return [
    3 * u2 * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t2 * (p3[0] - p2[0]),
    3 * u2 * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t2 * (p3[1] - p2[1]),
    3 * u2 * (p1[2] - p0[2]) + 6 * u * t * (p2[2] - p1[2]) + 3 * t2 * (p3[2] - p2[2]),
  ];
}

// Column-major 4x4 matrix math (WebGL standard)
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
    const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
    out[col * 4]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[col * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[col * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[col * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye, target, upHint = [0, 1, 0], rollRad = 0, out = new Float32Array(16)) {
  const z = v3Norm(v3Sub(eye, target)); // camera -forward
  let x = v3Norm(v3Cross(upHint, z));
  let y = v3Cross(z, x);

  if (Math.abs(rollRad) > 1e-6) {
    const cr = Math.cos(rollRad);
    const sr = Math.sin(rollRad);
    const rx = [x[0] * cr + y[0] * sr, x[1] * cr + y[1] * sr, x[2] * cr + y[2] * sr];
    const ry = [-x[0] * sr + y[0] * cr, -x[1] * sr + y[1] * cr, -x[2] * sr + y[2] * cr];
    x = rx;
    y = ry;
  }

  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -v3Dot(x, eye);
  out[13] = -v3Dot(y, eye);
  out[14] = -v3Dot(z, eye);
  out[15] = 1;
  return out;
}

// Build TRS matrix with Euler YXZ (yaw around Y, pitch around X, roll around Z)
export function mat4Compose(pos, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1, out = new Float32Array(16)) {
  const cy = Math.cos(yaw), sy_ = Math.sin(yaw);
  const cx = Math.cos(pitch), sx_ = Math.sin(pitch);
  const cz = Math.cos(roll), sz_ = Math.sin(roll);

  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy_ * sx_ * sz_;
  const r01 = -cy * sz_ + sy_ * sx_ * cz;
  const r02 = sy_ * cx;

  const r10 = cx * sz_;
  const r11 = cx * cz;
  const r12 = -sx_;

  const r20 = -sy_ * cz + cy * sx_ * sz_;
  const r21 = sy_ * sz_ + cy * sx_ * cz;
  const r22 = cy * cx;

  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = pos[0];  out[13] = pos[1];  out[14] = pos[2];  out[15] = 1;
  return out;
}

// Build model matrix orienting local +Z along `dir`, with optional bank roll and scale
export function mat4FromDir(pos, dir, upHint = [0, 1, 0], roll = 0, sx = 1, sy = 1, sz = 1, out = new Float32Array(16)) {
  const f = v3Norm(dir);
  let ref = upHint;
  if (Math.abs(v3Dot(f, ref)) > 0.992) {
    ref = [1, 0, 0];
  }
  let x = v3Norm(v3Cross(ref, f));
  let y = v3Cross(f, x);

  if (Math.abs(roll) > 1e-6) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const rx = [x[0] * cr + y[0] * sr, x[1] * cr + y[1] * sr, x[2] * cr + y[2] * sr];
    const ry = [-x[0] * sr + y[0] * cr, -x[1] * sr + y[1] * cr, -x[2] * sr + y[2] * cr];
    x = rx;
    y = ry;
  }

  out[0] = x[0] * sx; out[1] = x[1] * sx; out[2] = x[2] * sx; out[3] = 0;
  out[4] = y[0] * sy; out[5] = y[1] * sy; out[6] = y[2] * sy; out[7] = 0;
  out[8] = f[0] * sz; out[9] = f[1] * sz; out[10] = f[2] * sz; out[11] = 0;
  out[12] = pos[0];   out[13] = pos[1];   out[14] = pos[2];   out[15] = 1;
  return out;
}

// Build rotation matrix from axis-angle + translation (for tumbling asteroid chunks)
export function mat4FromAxisAngle(pos, axis, angle, out = new Float32Array(16)) {
  const a = v3Norm(axis);
  const x = a[0], y = a[1], z = a[2];
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;

  out[0] = t * x * x + c;     out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
  out[4] = t * x * y - s * z; out[5] = t * y * y + c;     out[6] = t * y * z + s * x; out[7] = 0;
  out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c;    out[11] = 0;
  out[12] = pos[0];           out[13] = pos[1];           out[14] = pos[2];           out[15] = 1;
  return out;
}

// Transform point by column-major 4x4 matrix
export function mat4TransformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}
