// Pure JS 3D math, splines, seeded PRNG and procedural noise utilities

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic value noise 2D / 3D
function hash2(ix, iy, seed = 17) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise2D(x, y, seed = 17) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2D(x, y, octaves = 4, seed = 17) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq, seed + i * 31);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

function hash3(ix, iy, iz, seed = 17) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise3D(x, y, z, seed = 17) {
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
  const x00 = lerp(n000, n100, ux);
  const x10 = lerp(n010, n110, ux);
  const x01 = lerp(n001, n101, ux);
  const x11 = lerp(n011, n111, ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
}

// Vec3 helpers (plain arrays [x,y,z])
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  lenSq: (a) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
  },
};

export function catmullRom3(pts, t) {
  const n = pts.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return pts[0].slice();
  const s = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(Math.floor(s), n - 2);
  const u = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n - 1, i + 2)];
  const u2 = u * u;
  const u3 = u2 * u;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    out[k] = 0.5 * (
      (2 * p1[k]) +
      (-p0[k] + p2[k]) * u +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3
    );
  }
  return out;
}

// Column-major Mat4 (Float32Array length 16)
export const m4 = {
  create: () => {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },
  identity: (out) => {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  },
  multiply: (out, a, b) => {
    const o = out === a || out === b ? new Float32Array(16) : out;
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4 + 0], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    if (o !== out) out.set(o);
    return out;
  },
  perspective: (out, fovyRad, aspect, near, far) => {
    const f = 1.0 / Math.tan(fovyRad * 0.5);
    const nf = 1.0 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = (2 * far * near) * nf;
    return out;
  },
  ortho: (out, l, r, b, t, n, f) => {
    out.fill(0);
    out[0] = 2 / (r - l);
    out[5] = 2 / (t - b);
    out[10] = -2 / (f - n);
    out[12] = -(r + l) / (r - l);
    out[13] = -(t + b) / (t - b);
    out[14] = -(f + n) / (f - n);
    out[15] = 1;
    return out;
  },
  lookAt: (out, eye, target, up = [0, 1, 0]) => {
    const z = v3.norm(v3.sub(eye, target));
    let x = v3.cross(up, z);
    if (v3.lenSq(x) < 1e-8) x = [1, 0, 0];
    x = v3.norm(x);
    const y = v3.cross(z, x);
    out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
    out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
    out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
    out[12] = -v3.dot(x, eye);
    out[13] = -v3.dot(y, eye);
    out[14] = -v3.dot(z, eye);
    out[15] = 1;
    return out;
  },
  fromTRS: (out, tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const cx = Math.cos(rx), sxr = Math.sin(rx);
    const cy = Math.cos(ry), syr = Math.sin(ry);
    const cz = Math.cos(rz), szr = Math.sin(rz);
    // Y * X * Z rotation order
    const m00 = cy * cz + syr * sxr * szr;
    const m01 = cz * syr * sxr - cy * szr;
    const m02 = cx * syr;
    const m10 = cx * szr;
    const m11 = cx * cz;
    const m12 = -sxr;
    const m20 = cy * sxr * szr - cz * syr;
    const m21 = syr * szr + cy * cz * sxr;
    const m22 = cy * cx;
    out[0] = m00 * sx; out[1] = m10 * sx; out[2] = m20 * sx; out[3] = 0;
    out[4] = m01 * sy; out[5] = m11 * sy; out[6] = m21 * sy; out[7] = 0;
    out[8] = m02 * sz; out[9] = m12 * sz; out[10] = m22 * sz; out[11] = 0;
    out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
    return out;
  },
  fromTranslation: (out, x, y, z) => {
    m4.identity(out);
    out[12] = x; out[13] = y; out[14] = z;
    return out;
  },
  fromAxisAngle: (out, axis, angle) => {
    const [x, y, z] = v3.norm(axis);
    const s = Math.sin(angle), c = Math.cos(angle), t = 1 - c;
    out[0] = t * x * x + c;     out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
    out[4] = t * x * y - s * z; out[5] = t * y * y + c;     out[6] = t * y * z + s * x; out[7] = 0;
    out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c;    out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  },
  transformPoint: (m, p) => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ],
  transformDir: (m, d) => [
    m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
    m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
    m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
  ],
};

// Material IDs shared across builders & shaders
export const MAT = {
  STONE: 0,      // Warm white/ivory ashlar stone
  COPPER: 1,     // Verdigris copper roof tiles
  GOLD: 2,       // Gilded metallic ribs, rings, trims
  ROCK: 3,       // Stratified cliff rock + crevice moss
  WOOD: 4,       // Weathered timber
  TERRACOTTA: 5, // Warm clay roof tiles
  FOLIAGE: 6,    // Cypress, olive, vines, grass (wind sway)
  FLAG: 7,       // Cloth banners, awnings, laundry (rippling)
  CRYSTAL: 8,    // Glowing pale-blue translucent crystal clusters
  ORB: 9,        // Main cathedral spire floating crystal orb
  WARM_GLOW: 10, // Warm doorway/window/lantern emission
  DARK_IRON: 11, // Anchor chains, crane fittings, bell bronze
  BRONZE: 12,    // Bells, sundial, weathered copper accents
  STAINED: 13,   // Rose window stained glass
  CLOCK: 14,     // Clock face with Roman numerals
  AIRSHIP_HULL: 15, // Canvas ribbed balloon with patches
  PLAZA: 16,     // Radial star ceremonial stone paving
};
