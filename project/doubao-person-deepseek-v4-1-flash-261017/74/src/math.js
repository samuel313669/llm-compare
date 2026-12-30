// 数学工具：向量、矩阵、插值、确定性噪声

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const smootherstep = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - sat(t), 3);
export const easeInCubic = (t) => Math.pow(sat(t), 3);
export const easeInOutQuad = (t) => {
  t = sat(t);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
};
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  // 让 b 朝 a 靠近，s ∈ [0,1]
  mixN: (a, b, t) => {
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  },
};

// 列主序 4x4 矩阵
export function m4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
export function m4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}
export function m4Translate(x, y, z) {
  const m = m4Identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}
export function m4Scale(x, y, z) {
  const m = m4Identity();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}
export function m4RotX(a) {
  const c = Math.cos(a), s = Math.sin(a), m = m4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}
export function m4RotY(a) {
  const c = Math.cos(a), s = Math.sin(a), m = m4Identity();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}
export function m4RotZ(a) {
  const c = Math.cos(a), s = Math.sin(a), m = m4Identity();
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}
export function m4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}
export function m4LookAt(eye, target, up = [0, 1, 0]) {
  let z = v3.norm(v3.sub(eye, target));
  if (Math.abs(v3.dot(z, v3.norm(up))) > 0.999) {
    // 退化时换一个 up
    const alt = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    z = v3.norm(v3.cross(v3.norm(up), alt));
  }
  const x = v3.norm(v3.cross(up, z));
  const y = v3.cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0]; m[3] = 0;
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1]; m[7] = 0;
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2]; m[11] = 0;
  m[12] = -v3.dot(x, eye); m[13] = -v3.dot(y, eye); m[14] = -v3.dot(z, eye); m[15] = 1;
  return m;
}
export function m4Invert(m) {
  const inv = new Float32Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  if (!det) return m4Identity();
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}
// 舰船模型矩阵：位置 + 偏航(Y) + 俯仰(Z) + 滚转(X)
export function m4Ship(pos, yaw = 0, pitch = 0, roll = 0, scale = 1) {
  let m = m4Translate(pos[0], pos[1], pos[2]);
  m = m4Mul(m, m4RotY(yaw));
  m = m4Mul(m, m4RotZ(pitch));
  m = m4Mul(m, m4RotX(roll));
  if (scale !== 1) m = m4Mul(m, m4Scale(scale, scale, scale));
  return m;
}
// 矩阵变换点（含平移），w 默认为 1
export function m4XformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
export function m4XformDir(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}
export function m4Basis(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  return new Float32Array([px, py, pz, 0, ax, ay, az, 0, bx, by, bz, 0, cx, cy, cz, 1]);
}
// 由旋转轴与角度构造 4x4（列主序）
export function m4AxisAngle(axis, angle) {
  const [x, y, z] = v3.norm(axis);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return new Float32Array([
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    0, 0, 0, 1,
  ]);
}

// 确定性随机
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7 + 74.7) * 43758.5453123;
  return s - Math.floor(s);
}
export function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + 19.19) * 43758.5453123;
  return s - Math.floor(s);
}
export function rand01(seed) {
  let x = Math.sin(seed * 91.3458 + 47.853) * 47453.5453;
  return x - Math.floor(x);
}
export function randRange(rng, a, b) {
  return a + (b - a) * rng();
}
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
export function valueNoise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = fade(xf), v = fade(yf), w = fade(zf);
  const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}
export function fbm3(x, y, z, oct = 4) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * valueNoise3(x * f, y * f, z * f);
    n += a; a *= 0.5; f *= 2.03;
  }
  return s / n;
}

// 关键帧轨道（非均匀 Catmull-Rom / Hermite），keys: [{t, p:[x,y,z], l:[x,y,z], fov, roll?}]
export function sampleTrack(keys, t) {
  const n = keys.length;
  if (t <= keys[0].t) {
    const k = keys[0];
    return { p: k.p.slice(), l: k.l.slice(), fov: k.fov, roll: k.roll || 0 };
  }
  if (t >= keys[n - 1].t) {
    const k = keys[n - 1];
    return { p: k.p.slice(), l: k.l.slice(), fov: k.fov, roll: k.roll || 0 };
  }
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  const prev = keys[Math.max(0, i - 1)], next = keys[Math.min(n - 1, i + 2)];
  const h = k1.t - k0.t;
  const s = (t - k0.t) / h;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  // 端点切线按单侧差分，内部按相邻区间割线
  const tan = (keyIdx, field) => {
    const idx = keyIdx * 3;
    if (i === 0 && keyIdx === 0) {
      return (k1[field][idx] - k0[field][idx]) / h;
    }
    if (i === n - 2 && keyIdx === 1) {
      return (k1[field][idx] - k0[field][idx]) / h;
    }
    if (keyIdx === 0) {
      return (k1[field][idx] - prev[field][idx]) / (k1.t - prev.t);
    }
    return (next[field][idx] - k0[field][idx]) / (next.t - k0.t);
  };
  const out = (field) => {
    const r = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const ci = c;
      const m0 = i === 0 ? (k1[field][ci] - k0[field][ci]) / h : (k1[field][ci] - prev[field][ci]) / (k1.t - prev.t);
      const m1 = i === n - 2 ? (k1[field][ci] - k0[field][ci]) / h : (next[field][ci] - k0[field][ci]) / (next.t - k0.t);
      r[c] = h00 * k0[field][ci] + h10 * h * m0 + h01 * k1[field][ci] + h11 * h * m1;
    }
    return r;
  };
  const fov = k0.fov + (k1.fov - k0.fov) * (s * s * (3 - 2 * s));
  const roll = (k0.roll || 0) + ((k1.roll || 0) - (k0.roll || 0)) * s;
  return { p: out('p'), l: out('l'), fov, roll };
}

// 缓入缓出的分段阶跃，用于事件强度包络：t 在 [a,b] 内上升，[b,c] 保持，[c,d] 下降
export function envelope(t, a, b, c, d, peak = 1) {
  if (t <= a || t >= d) return 0;
  if (t < b) return peak * smoothstep(a, b, t);
  if (t <= c) return peak;
  return peak * (1 - smoothstep(c, d, t));
}