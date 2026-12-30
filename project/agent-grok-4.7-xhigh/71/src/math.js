export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => lerp(x, b[i], t)) : lerp(a, b, t));
export const saturate = (v) => clamp(v, 0, 1);
export const nearly = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
export const uid = (() => { let n = 1; return (p = "id") => `${p}_${(n++).toString(36)}_${Math.random().toString(36).slice(2, 7)}`; })();

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash32(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function v2(x = 0, y = 0) { return [x, y]; }
export function v3(x = 0, y = 0, z = 0) { return [x, y, z]; }
export function add(a, b) { return a.map((x, i) => x + b[i]); }
export function sub(a, b) { return a.map((x, i) => x - b[i]); }
export function mul(a, s) { return a.map((x) => x * s); }
export function mulv(a, b) { return a.map((x, i) => x * b[i]); }
export function dot(a, b) { return a.reduce((s, x, i) => s + x * b[i], 0); }
export function len(a) { return Math.hypot(...a); }
export function dist(a, b) { return len(sub(a, b)); }
export function norm(a) { const l = len(a) || 1; return a.map((x) => x / l); }
export function cross2(a, b) { return a[0] * b[1] - a[1] * b[0]; }
export function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function lerp2(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
export function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

export function mat4() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
export function mat4Copy(m) { return new Float32Array(m); }
export function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
export function mat4Translate(x, y, z) { const m = mat4(); m[12] = x; m[13] = y; m[14] = z; return m; }
export function mat4Scale(x, y, z) { const m = mat4(); m[0] = x; m[5] = y; m[10] = z; return m; }
export function mat4RotX(a) { const c = Math.cos(a), s = Math.sin(a); const m = mat4(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
export function mat4RotY(a) { const c = Math.cos(a), s = Math.sin(a); const m = mat4(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
export function mat4RotZ(a) { const c = Math.cos(a), s = Math.sin(a); const m = mat4(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
export function mat4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
  return m;
}
export function mat4Ortho(l, r, b, t, n, f) {
  const m = mat4();
  m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
  return m;
}
export function mat4LookAt(eye, target, up) {
  const z = norm(sub(eye, target));
  let x = cross3(up, z); if (len(x) < 1e-8) x = [1, 0, 0]; else x = norm(x);
  const y = cross3(z, x);
  const m = mat4();
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0];
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1];
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2];
  m[12] = -dot(x, eye); m[13] = -dot(y, eye); m[14] = -dot(z, eye);
  return m;
}
export function mat4Invert(m) {
  const inv = new Float32Array(16);
  const a = m;
  inv[0] = a[5]*a[10]*a[15]-a[5]*a[11]*a[14]-a[9]*a[6]*a[15]+a[9]*a[7]*a[14]+a[13]*a[6]*a[11]-a[13]*a[7]*a[10];
  inv[4] = -a[4]*a[10]*a[15]+a[4]*a[11]*a[14]+a[8]*a[6]*a[15]-a[8]*a[7]*a[14]-a[12]*a[6]*a[11]+a[12]*a[7]*a[10];
  inv[8] = a[4]*a[9]*a[15]-a[4]*a[11]*a[13]-a[8]*a[5]*a[15]+a[8]*a[7]*a[13]+a[12]*a[5]*a[11]-a[12]*a[7]*a[9];
  inv[12] = -a[4]*a[9]*a[14]+a[4]*a[10]*a[13]+a[8]*a[5]*a[14]-a[8]*a[6]*a[13]-a[12]*a[5]*a[10]+a[12]*a[6]*a[9];
  inv[1] = -a[1]*a[10]*a[15]+a[1]*a[11]*a[14]+a[9]*a[2]*a[15]-a[9]*a[3]*a[14]-a[13]*a[2]*a[11]+a[13]*a[3]*a[10];
  inv[5] = a[0]*a[10]*a[15]-a[0]*a[11]*a[14]-a[8]*a[2]*a[15]+a[8]*a[3]*a[14]+a[12]*a[2]*a[11]-a[12]*a[3]*a[10];
  inv[9] = -a[0]*a[9]*a[15]+a[0]*a[11]*a[13]+a[8]*a[1]*a[15]-a[8]*a[3]*a[13]-a[12]*a[1]*a[11]+a[12]*a[3]*a[9];
  inv[13] = a[0]*a[9]*a[14]-a[0]*a[10]*a[13]-a[8]*a[1]*a[14]+a[8]*a[2]*a[13]+a[12]*a[1]*a[10]-a[12]*a[2]*a[9];
  inv[2] = a[1]*a[6]*a[15]-a[1]*a[7]*a[14]-a[5]*a[2]*a[15]+a[5]*a[3]*a[14]+a[13]*a[2]*a[7]-a[13]*a[3]*a[6];
  inv[6] = -a[0]*a[6]*a[15]+a[0]*a[7]*a[14]+a[4]*a[2]*a[15]-a[4]*a[3]*a[14]-a[12]*a[2]*a[7]+a[12]*a[3]*a[6];
  inv[10] = a[0]*a[5]*a[15]-a[0]*a[7]*a[13]-a[4]*a[1]*a[15]+a[4]*a[3]*a[13]+a[12]*a[1]*a[7]-a[12]*a[3]*a[5];
  inv[14] = -a[0]*a[5]*a[14]+a[0]*a[6]*a[13]+a[4]*a[1]*a[14]-a[4]*a[2]*a[13]-a[12]*a[1]*a[6]+a[12]*a[2]*a[5];
  inv[3] = -a[1]*a[6]*a[11]+a[1]*a[7]*a[10]+a[5]*a[2]*a[11]-a[5]*a[3]*a[10]-a[9]*a[2]*a[7]+a[9]*a[3]*a[6];
  inv[7] = a[0]*a[6]*a[11]-a[0]*a[7]*a[10]-a[4]*a[2]*a[11]+a[4]*a[3]*a[10]+a[8]*a[2]*a[7]-a[8]*a[3]*a[6];
  inv[11] = -a[0]*a[5]*a[11]+a[0]*a[7]*a[9]+a[4]*a[1]*a[11]-a[4]*a[3]*a[9]-a[8]*a[1]*a[7]+a[8]*a[3]*a[5];
  inv[15] = a[0]*a[5]*a[10]-a[0]*a[6]*a[9]-a[4]*a[1]*a[10]+a[4]*a[2]*a[9]+a[8]*a[1]*a[6]-a[8]*a[2]*a[5];
  let det = a[0]*inv[0]+a[1]*inv[4]+a[2]*inv[8]+a[3]*inv[12];
  if (Math.abs(det) < 1e-12) return mat4();
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}
export function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2] || 0;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
}
export function transformDir(m, p) {
  const x = p[0], y = p[1], z = p[2] || 0;
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}

export function composeTRS(pos, rot, scale, anchor = [0, 0, 0], rot3 = [0, 0, 0]) {
  let m = mat4Translate(pos[0], pos[1], pos[2] || 0);
  m = mat4Mul(m, mat4RotZ((rot || 0) * DEG));
  if (rot3[1]) m = mat4Mul(m, mat4RotY(rot3[1] * DEG));
  if (rot3[0]) m = mat4Mul(m, mat4RotX(rot3[0] * DEG));
  if (rot3[2] && rot3[2] !== rot) m = mat4Mul(m, mat4RotZ(rot3[2] * DEG));
  m = mat4Mul(m, mat4Scale(scale[0] / 100, scale[1] / 100, (scale[2] ?? 100) / 100));
  m = mat4Mul(m, mat4Translate(-anchor[0], -anchor[1], -(anchor[2] || 0)));
  return m;
}

export function decompose2(m) {
  const px = m[12], py = m[13];
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[4], m[5]);
  const rot = Math.atan2(m[1], m[0]) * RAD;
  return { position: [px, py], rotation: rot, scale: [sx * 100, sy * 100] };
}

export function bezier1(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}
export function bezier2(t, p0, p1, p2, p3) {
  return [bezier1(t, p0[0], p1[0], p2[0], p3[0]), bezier1(t, p0[1], p1[1], p2[1], p3[1])];
}
export function cubicBezierEase(t, x1, y1, x2, y2) {
  let lo = 0, hi = 1, mid = t;
  for (let i = 0; i < 18; i++) {
    mid = (lo + hi) / 2;
    const x = bezier1(mid, 0, x1, x2, 1);
    if (x < t) lo = mid; else hi = mid;
  }
  return bezier1(mid, 0, y1, y2, 1);
}

export function valueNoise2(x, y, seed = 1) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
export function fbm2(x, y, seed = 1, oct = 4) {
  let a = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { a += valueNoise2(x * f, y * f, seed + i * 19) * amp; n += amp; amp *= 0.5; f *= 2; }
  return a / n;
}

export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex(c) {
  const t = (x) => clamp(Math.round(x * 255), 0, 255).toString(16).padStart(2, "0");
  return `#${t(c[0])}${t(c[1])}${t(c[2])}`;
}
export function clone(o) { return JSON.parse(JSON.stringify(o)); }

export function rayTriangle(orig, dir, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a);
  const p = cross3(dir, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-10) return null;
  const inv = 1 / det;
  const tvec = sub(orig, a);
  const u = dot(tvec, p) * inv;
  if (u < 0 || u > 1) return null;
  const q = cross3(tvec, e1);
  const v = dot(dir, q) * inv;
  if (v < 0 || u + v > 1) return null;
  const t = dot(e2, q) * inv;
  if (t < 1e-5) return null;
  return { t, u, v, point: add(orig, mul(dir, t)) };
}
