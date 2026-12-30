// 通用数学与工具函数

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export function clamp(v, a = 0, b = 1) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function smootherstep(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function mix(a, b, t) { return a + (b - a) * t; }

// 稳定的 32 位哈希，返回 [0,1)
export function hash1(n) {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export function hash2(a, b) { return hash1(Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + 0x9e3779b9); }

// 确定性平滑一维值噪声，范围约 [-1,1]
export function noise1(seed, x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash2(seed, i) * 2 - 1;
  const b = hash2(seed, i + 1) * 2 - 1;
  return a + (b - a) * u;
}
export function fbm1(seed, x, octaves = 2, ampMult = 0.5) {
  let sum = 0, amp = 1, norm = 0, freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += noise1(seed + o * 101, x * freq) * amp;
    norm += amp; amp *= ampMult; freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

// mulberry32 确定性随机数生成器
export function makeRng(seed) {
  let s = (seed | 0) >>> 0 || 1;
  const rng = function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = (a, b) => Math.floor(rng.range(a, b + 1));
  rng.sign = () => (rng() < 0.5 ? -1 : 1);
  return rng;
}

export function deepClone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(deepClone);
  const o = {};
  for (const k in v) o[k] = deepClone(v[k]);
  return o;
}

export function isVec(v) { return Array.isArray(v) && v.every(x => typeof x === 'number'); }

export function lerpArray(a, b, t) {
  const n = Math.max(a.length, b.length);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = lerp(a[i] ?? a[a.length - 1] ?? 0, b[i] ?? b[b.length - 1] ?? 0, t);
  return out;
}

export function hexToRgb(hex) {
  hex = String(hex || '').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const n = parseInt(hex.slice(0, 6), 16);
  if (isNaN(n)) return [1, 1, 1, 1];
  const a = hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
}
export function rgbToHex(c) {
  const h = (v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
  return '#' + h(c[0]) + h(c[1]) + h(c[2]);
}
export function rgbaCss(c, alphaMul = 1) {
  return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${clamp((c[3] ?? 1) * alphaMul, 0, 1)})`;
}

// 3x3 / 4x4 矩阵帮手（列主序，用于 WebGL）
export function mat4Identity() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}
export function mat4Translate(x, y, z = 0) {
  const m = mat4Identity(); m[12] = x; m[13] = y; m[14] = z; return m;
}
export function mat4Scale(x, y = x, z = 1) {
  const m = mat4Identity(); m[0] = x; m[5] = y; m[10] = z; return m;
}
export function mat4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad), m = mat4Identity();
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m;
}
export function mat4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad), m = mat4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m;
}
export function mat4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad), m = mat4Identity();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m;
}
export function mat4Perspective(fovyRad, aspect, near, far) {
  const f = 1 / Math.tan(fovyRad / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far);
  return m;
}
export function mat4LookAt(eye, target, up = [0, -1, 0]) {
  // 世界坐标：X 向右，Y 向下，Z 朝向观众（2D 画布平面为 z=0）
  const zAxis = normalize3([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  let xAxis = cross3(up, zAxis);
  if (len3(xAxis) < 1e-6) xAxis = cross3([0, 0, 1], zAxis);
  xAxis = normalize3(xAxis);
  const yAxis = cross3(zAxis, xAxis);
  const m = new Float32Array(16);
  m[0] = xAxis[0]; m[4] = xAxis[1]; m[8] = xAxis[2];
  m[1] = yAxis[0]; m[5] = yAxis[1]; m[9] = yAxis[2];
  m[2] = zAxis[0]; m[6] = zAxis[1]; m[10] = zAxis[2];
  m[12] = -dot3(xAxis, eye); m[13] = -dot3(yAxis, eye); m[14] = -dot3(zAxis, eye);
  m[15] = 1;
  return m;
}
export function mat4Invert(a) {
  const o = new Float32Array(16);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return mat4Identity();
  det = 1 / det;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
export function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2] ?? 0;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  const iw = w ? 1 / w : 1;
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) * iw, (m[1] * x + m[5] * y + m[9] * z + m[13]) * iw, (m[2] * x + m[6] * y + m[10] * z + m[14]) * iw];
}

export function len3(v) { return Math.hypot(v[0], v[1], v[2] || 0); }
export function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + (a[2] || 0) * (b[2] || 0); }
export function cross3(a, b) {
  const az = a[2] || 0, bz = b[2] || 0;
  return [a[1] * bz - az * b[1], az * b[0] - a[0] * bz, a[0] * b[1] - a[1] * b[0]];
}
export function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2] || 0) || 1;
  return [v[0] / l, v[1] / l, (v[2] || 0) / l];
}
export function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)]; }
export function add3(a, b) { return [a[0] + b[0], a[1] + b[1], (a[2] || 0) + (b[2] || 0)]; }
export function scale3(a, s) { return [a[0] * s, a[1] * s, (a[2] || 0) * s]; }

export function fmtTime(t, fps = 30) {
  if (t < 0) t = 0;
  const totalFrames = Math.round(t * fps);
  const f = totalFrames % Math.round(fps);
  const totalSec = Math.floor(totalFrames / Math.round(fps));
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  return `${pad(m)}:${pad(s)}:${pad(f)}`;
}

// 颜色小工具
export function luma(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
export function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3] ?? 1, b[3] ?? 1, t)];
}