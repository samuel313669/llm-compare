// Fast math, seeded PRNG, noise, and spline helpers for Clear Sky Water Park.

export const PI = Math.PI;
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2i(x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2i(xi, zi);
  const b = hash2i(xi + 1, zi);
  const c = hash2i(xi, zi + 1);
  const d = hash2i(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm2(x, z, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// Vec3 helpers (plain arrays [x, y, z])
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
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export function v3Lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// Mat4 helpers (column-major Float32Array[16])
export function m4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function m4Multiply(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[i * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[i * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[i * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function m4Perspective(out, fovYRad, aspect, near, far) {
  const f = 1 / Math.tan(fovYRad * 0.5);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function m4Ortho(out, left, right, bottom, top, near, far) {
  out.fill(0);
  const rl = right - left;
  const tb = top - bottom;
  const fn = far - near;
  out[0] = 2 / rl;
  out[5] = 2 / tb;
  out[10] = -2 / fn;
  out[12] = -(right + left) / rl;
  out[13] = -(top + bottom) / tb;
  out[14] = -(far + near) / fn;
  out[15] = 1;
  return out;
}

export function m4LookAt(out, eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-5) {
    xx = 1; xy = 0; xz = 0;
  } else {
    xx /= len; xy /= len; xz /= len;
  }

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

// Catmull-Rom 3D spline sampler with precomputed arc-length lookup
export class CatmullSpline {
  constructor(points, closed = false, samplesPerSeg = 20) {
    this.points = points.map((p) => [p[0], p[1], p[2]]);
    this.closed = closed;
    this.samples = [];
    this.cumLen = [];
    this.totalLen = 0;
    this._build(samplesPerSeg);
  }

  evalRaw(u) {
    const pts = this.points;
    const n = pts.length;
    if (n < 2) return pts[0] ? [...pts[0]] : [0, 0, 0];
    const segs = this.closed ? n : n - 1;
    let s = u * segs;
    let i = Math.floor(s);
    const t = s - i;
    if (this.closed) {
      i = ((i % n) + n) % n;
    } else {
      i = clamp(i, 0, n - 2);
    }
    const get = (k) => {
      if (this.closed) return pts[((k % n) + n) % n];
      return pts[clamp(k, 0, n - 1)];
    };
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      0.5 * (2 * p1[2] + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3),
    ];
  }

  _build(samplesPerSeg) {
    const segs = this.closed ? this.points.length : this.points.length - 1;
    const count = Math.max(8, segs * samplesPerSeg);
    let len = 0;
    let prev = this.evalRaw(0);
    this.samples.push(prev);
    this.cumLen.push(0);
    for (let i = 1; i <= count; i++) {
      const p = this.evalRaw(i / count);
      len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      this.samples.push(p);
      this.cumLen.push(len);
      prev = p;
    }
    this.totalLen = len || 1;
  }

  // Evaluate position by normalized distance s in [0, 1] (wraps if closed)
  sampleDist(dist) {
    let d = dist;
    if (this.closed) {
      d = ((d % this.totalLen) + this.totalLen) % this.totalLen;
    } else {
      d = clamp(d, 0, this.totalLen);
    }
    const cl = this.cumLen;
    let lo = 0;
    let hi = cl.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cl[mid] <= d) lo = mid;
      else hi = mid;
    }
    const span = cl[hi] - cl[lo] || 1;
    const f = (d - cl[lo]) / span;
    const p = v3Lerp(this.samples[lo], this.samples[hi], f);
    const tangent = v3Norm(v3Sub(this.samples[hi], this.samples[lo]));
    return { pos: p, tan: tangent };
  }

  sampleT(t) {
    return this.sampleDist(t * this.totalLen);
  }
}

export function buildFrame(tangent, refUp = [0, 1, 0]) {
  const f = v3Norm(tangent);
  let r = v3Cross(f, refUp);
  if (v3Len(r) < 0.08) {
    r = v3Cross(f, [1, 0, 0]);
  }
  r = v3Norm(r);
  const u = v3Norm(v3Cross(r, f));
  return { forward: f, right: r, up: u };
}
