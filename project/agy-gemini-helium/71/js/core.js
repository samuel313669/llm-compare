// core.js — Math, deterministic PRNG, color utils, project/comp/layer model & undo stack

export function uid(prefix = 'id') {
  uid._c = (uid._c || 0) + 1;
  return `${prefix}_${uid._c.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function resetUidCounter(n = 100) {
  uid._c = n;
}

export function deepClone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(deepClone);
  const out = {};
  for (const k of Object.keys(v)) {
    if (k.startsWith('_cache')) continue;
    out[k] = deepClone(v[k]);
  }
  return out;
}

export function clamp(x, a, b) {
  return x < a ? a : (x > b ? b : x);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpVec(a, b, t) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.map((v, i) => v + ((b[i] ?? v) - v) * t);
  }
  return lerp(Number(a) || 0, Number(b) || 0, t);
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / ((b - a) || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function deg2rad(d) { return d * Math.PI / 180; }
export function rad2deg(r) { return r * 180 / Math.PI; }

// Deterministic PRNG (Mulberry32)
export function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hashMix(a, b) {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic value noise 1D/2D/3D
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function hash3(ix, iy, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed | 0, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295 * 2 - 1;
}

export function noise3(x, y, z, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);
  const x00 = lerp(n000, n100, fx);
  const x10 = lerp(n010, n110, fx);
  const x01 = lerp(n001, n101, fx);
  const x11 = lerp(n011, n111, fx);
  const y0 = lerp(x00, x10, fy);
  const y1 = lerp(x01, x11, fy);
  return lerp(y0, y1, fz);
}

export function fbm3(x, y, z, seed = 1, octaves = 3) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x * freq, y * freq, z * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / (norm || 1);
}

// Color helpers
export function hexToRgb(hex) {
  if (Array.isArray(hex)) return [hex[0] ?? 1, hex[1] ?? 1, hex[2] ?? 1];
  const s = String(hex || '#ffffff').replace('#', '');
  const full = s.length === 3 ? s.split('').map(c => c + c).join('') : s.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex(rgb) {
  const c = v => clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

export function rgbToCss(rgb, a = 1) {
  const r = clamp(Math.round(rgb[0] * 255), 0, 255);
  const g = clamp(Math.round(rgb[1] * 255), 0, 255);
  const b = clamp(Math.round(rgb[2] * 255), 0, 255);
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

export function lerpColor(c1, c2, t) {
  const a = Array.isArray(c1) ? c1 : hexToRgb(c1);
  const b = Array.isArray(c2) ? c2 : hexToRgb(c2);
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// Vector 3 operations
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mul: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  lenSq: a => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
  },
  lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};

// Column-major 4x4 matrix helpers (WebGL compatible)
export const m4 = {
  identity() {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
      o[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      o[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      o[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  },
  translate(x, y, z) {
    const o = m4.identity();
    o[12] = x; o[13] = y; o[14] = z;
    return o;
  },
  scale(x, y, z) {
    const o = m4.identity();
    o[0] = x; o[5] = y; o[10] = z;
    return o;
  },
  rotX(rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    return new Float32Array([
      1, 0, 0, 0,
      0, c, s, 0,
      0, -s, c, 0,
      0, 0, 0, 1,
    ]);
  },
  rotY(rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    return new Float32Array([
      c, 0, -s, 0,
      0, 1, 0, 0,
      s, 0, c, 0,
      0, 0, 0, 1,
    ]);
  },
  rotZ(rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    return new Float32Array([
      c, s, 0, 0,
      -s, c, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);
  },
  // T(pos) * Rz * Ry * Rx * S(scale) * T(-anchor)
  composeTRS(pos, rotDeg, scale, anchor = [0, 0, 0]) {
    let mat = m4.translate(pos[0] || 0, pos[1] || 0, pos[2] || 0);
    if (rotDeg[2]) mat = m4.mul(mat, m4.rotZ(deg2rad(rotDeg[2])));
    if (rotDeg[1]) mat = m4.mul(mat, m4.rotY(deg2rad(rotDeg[1])));
    if (rotDeg[0]) mat = m4.mul(mat, m4.rotX(deg2rad(rotDeg[0])));
    mat = m4.mul(mat, m4.scale(scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1));
    if (anchor && (anchor[0] || anchor[1] || anchor[2])) {
      mat = m4.mul(mat, m4.translate(-anchor[0], -anchor[1], -anchor[2]));
    }
    return mat;
  },
  perspective(fovDeg, aspect, near, far) {
    const f = 1 / Math.tan(deg2rad(fovDeg) * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0,
    ]);
  },
  ortho(l, r, b, t, n, f) {
    return new Float32Array([
      2 / (r - l), 0, 0, 0,
      0, 2 / (t - b), 0, 0,
      0, 0, -2 / (f - n), 0,
      -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1,
    ]);
  },
  lookAt(eye, target, up = [0, 1, 0]) {
    const z = v3.norm(v3.sub(eye, target));
    let x = v3.cross(up, z);
    if (v3.lenSq(x) < 1e-8) x = v3.cross([0, 0, 1], z);
    x = v3.norm(x);
    const y = v3.cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1,
    ]);
  },
  invert(m) {
    const out = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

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
    if (!det || Math.abs(det) < 1e-12) return m4.identity();
    det = 1.0 / det;

    out[0]  = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1]  = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2]  = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3]  = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4]  = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5]  = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6]  = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7]  = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8]  = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9]  = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  },
  normalMatrix3(m) {
    const inv = m4.invert(m);
    // Transpose of upper-left 3x3 of inverse
    return new Float32Array([
      inv[0], inv[4], inv[8],
      inv[1], inv[5], inv[9],
      inv[2], inv[6], inv[10],
    ]);
  },
  transformPoint(m, p) {
    const x = p[0] || 0, y = p[1] || 0, z = p[2] || 0;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const iw = Math.abs(w) > 1e-8 ? 1 / w : 1;
    return [
      (m[0] * x + m[4] * y + m[8] * z + m[12]) * iw,
      (m[1] * x + m[5] * y + m[9] * z + m[13]) * iw,
      (m[2] * x + m[6] * y + m[10] * z + m[14]) * iw,
    ];
  },
  transformDir(m, d) {
    const x = d[0] || 0, y = d[1] || 0, z = d[2] || 0;
    return [
      m[0] * x + m[4] * y + m[8] * z,
      m[1] * x + m[5] * y + m[9] * z,
      m[2] * x + m[6] * y + m[10] * z,
    ];
  },
  decompose(m) {
    const pos = [m[12], m[13], m[14]];
    const sx = Math.hypot(m[0], m[1], m[2]) || 1;
    const sy = Math.hypot(m[4], m[5], m[6]) || 1;
    const sz = Math.hypot(m[8], m[9], m[10]) || 1;
    const r00 = m[0] / sx, r01 = m[4] / sy, r02 = m[8] / sz;
    const r10 = m[1] / sx, r11 = m[5] / sy, r12 = m[9] / sz;
    const r20 = m[2] / sx, r21 = m[6] / sy, r22 = m[10] / sz;
    // Rz * Ry * Rx extraction
    const syClamp = clamp(-r20, -1, 1);
    const ry = Math.asin(syClamp);
    let rx, rz;
    if (Math.abs(syClamp) < 0.9999) {
      rx = Math.atan2(r21, r22);
      rz = Math.atan2(r10, r00);
    } else {
      rx = Math.atan2(-r12, r11);
      rz = 0;
    }
    return { pos, rotDeg: [rad2deg(rx), rad2deg(ry), rad2deg(rz)], scale: [sx, sy, sz] };
  },
};

// Animatable property model
export function makeProp(value, opts = {}) {
  return {
    value: Array.isArray(value) ? [...value] : value,
    animated: !!opts.animated || (Array.isArray(opts.keyframes) && opts.keyframes.length > 0),
    keyframes: Array.isArray(opts.keyframes) ? opts.keyframes : [],
    expression: opts.expression || '',
    exprEnabled: !!opts.exprEnabled && !!(opts.expression),
    exprError: null,
    spatial: !!opts.spatial,
    min: opts.min,
    max: opts.max,
    step: opts.step,
    label: opts.label || '',
    kind: opts.kind || (typeof value === 'string' ? 'color' : Array.isArray(value) ? `vec${value.length}` : 'scalar'),
  };
}

export function makeKf(time, value, opts = {}) {
  return {
    id: opts.id || uid('kf'),
    t: time,
    v: Array.isArray(value) ? [...value] : value,
    interpIn: opts.interpIn || opts.interp || 'bezier',   // linear | bezier | hold
    interpOut: opts.interpOut || opts.interp || 'bezier',
    easeIn: opts.easeIn || [0.33, 1],     // [influence, normalizedSlopeOffset] or bezier handle
    easeOut: opts.easeOut || [0.33, 0],
    // Spatial tangents relative to kf value (for Position motion path)
    inTan: opts.inTan ? [...opts.inTan] : [0, 0, 0],
    outTan: opts.outTan ? [...opts.outTan] : [0, 0, 0],
    spatialType: opts.spatialType || 'linear', // linear | curve | corner
  };
}

export const LAYER_TYPE_META = {
  shape:      { label: '形状', color: '#4da6ff', icon: '◇', is3dDefault: false },
  text:       { label: '文字', color: '#f5b841', icon: 'T', is3dDefault: false },
  null:       { label: '空对象', color: '#8e98a8', icon: '┼', is3dDefault: true },
  adjustment: { label: '调整层', color: '#c084fc', icon: '◐', is3dDefault: false },
  precomp:    { label: '预合成', color: '#38bdf8', icon: '▣', is3dDefault: false },
  camera:     { label: '摄像机', color: '#fb7185', icon: '◈', is3dDefault: true },
  light:      { label: '灯光', color: '#fde047', icon: '☼', is3dDefault: true },
  mesh3d:     { label: '三维实体', color: '#ff8133', icon: '⬢', is3dDefault: true },
  particle:   { label: '粒子', color: '#34d399', icon: '✦', is3dDefault: true },
  audio:      { label: '音色', color: '#2dd4bf', icon: '♪', is3dDefault: false },
};

export function createDefaultTransform(overrides = {}) {
  return {
    anchor: makeProp(overrides.anchor || [0, 0, 0], { label: '锚点', kind: 'vec3', step: 1 }),
    position: makeProp(overrides.position || [0, 0, 0], { label: '位置', kind: 'vec3', spatial: true, step: 0.1 }),
    scale: makeProp(overrides.scale || [1, 1, 1], { label: '缩放', kind: 'vec3', step: 0.05 }),
    rotation: makeProp(overrides.rotation ?? 0, { label: 'Z 旋转', kind: 'scalar', step: 1 }),
    rotationX: makeProp(overrides.rotationX ?? 0, { label: 'X 旋转', kind: 'scalar', step: 1 }),
    rotationY: makeProp(overrides.rotationY ?? 0, { label: 'Y 旋转', kind: 'scalar', step: 1 }),
    opacity: makeProp(overrides.opacity ?? 100, { label: '不透明度', kind: 'scalar', min: 0, max: 100, step: 1 }),
  };
}

export function createLayer(type, name, compDuration = 15, opts = {}) {
  const meta = LAYER_TYPE_META[type] || LAYER_TYPE_META.shape;
  const layer = {
    id: opts.id || uid(type),
    type,
    name: name || `${meta.label}图层`,
    visible: opts.visible !== undefined ? opts.visible : true,
    locked: !!opts.locked,
    is3d: opts.is3d !== undefined ? opts.is3d : meta.is3dDefault,
    parentId: opts.parentId || null,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.outPoint ?? compDuration,
    startTime: opts.startTime ?? 0,
    blendMode: opts.blendMode || 'normal', // normal | add | screen | multiply | overlay
    trackMatte: opts.trackMatte || 'none', // none | alpha | alphaInv | luma | lumaInv
    trackMatteLayerId: opts.trackMatteLayerId || null,
    motionBlur: opts.motionBlur !== undefined ? opts.motionBlur : (type === 'mesh3d' || type === 'shape' || type === 'particle'),
    transform: createDefaultTransform(opts.transform || {}),
    masks: opts.masks || [],
    effects: opts.effects || [],
    fields: opts.fields || [],   // optional spatial fields attached/defined by layer
    pins: opts.pins || [],       // puppet pins
    data: opts.data || {},
  };

  if (type === 'shape') {
    layer.data = Object.assign({
      shapeKind: 'rect', // rect | ellipse | path | boolean | node
      size: makeProp([240, 140], { label: '尺寸' }),
      radius: makeProp(16, { label: '圆角' }),
      contours: opts.data?.contours || null, // custom bezier contours [{closed, points:[{x,y,inX,inY,outX,outY}]}]
      fillColor: makeProp('#ff8133', { label: '填充颜色', kind: 'color' }),
      fillOpacity: makeProp(100, { label: '填充不透明', min: 0, max: 100 }),
      strokeColor: makeProp('#ffd8b0', { label: '描边颜色', kind: 'color' }),
      strokeWidth: makeProp(3, { label: '描边宽度', min: 0 }),
      strokeOpacity: makeProp(100, { label: '描边不透明', min: 0, max: 100 }),
      ops: [], // [{type:'trim'|'repeater'|'boolean'|'morph', ...}]
      nodeOutputId: null,
    }, opts.data || {});
  } else if (type === 'text') {
    layer.data = Object.assign({
      text: '铸造未来\n光影动效',
      fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif',
      fontWeight: 900,
      fontSize: makeProp(72, { label: '字号', min: 10, max: 400 }),
      lineHeight: makeProp(1.25, { label: '行距', min: 0.6, max: 3, step: 0.05 }),
      tracking: makeProp(4, { label: '字距', min: -30, max: 120 }),
      align: 'center', // left | center | right
      fillColor: makeProp('#f5e9dc', { label: '填充色', kind: 'color' }),
      strokeColor: makeProp('#ff8133', { label: '描边色', kind: 'color' }),
      strokeWidth: makeProp(0, { label: '描边宽', min: 0 }),
      // Text animator
      animator: {
        enabled: false,
        unit: 'char', // char | word | line
        start: makeProp(0, { label: '范围起点', min: 0, max: 100 }),
        end: makeProp(100, { label: '范围终点', min: 0, max: 100 }),
        offset: makeProp(0, { label: '偏移', min: -100, max: 100 }),
        softness: makeProp(20, { label: '软边', min: 0, max: 100 }),
        position: makeProp([0, -28], { label: '字符位移' }),
        rotation: makeProp(0, { label: '字符旋转' }),
        scale: makeProp(1, { label: '字符缩放' }),
        opacity: makeProp(0, { label: '字符透明', min: 0, max: 100 }),
      },
      // For 3D extraction reuse
      exportGlyphContours: true,
    }, opts.data || {});
  } else if (type === 'mesh3d') {
    layer.data = Object.assign({
      source: 'extrude_text', // extrude_text | extrude_shape | box | plane | node | strokes
      textChar: '钟',
      fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif',
      fontWeight: 900,
      sourceLayerId: null,
      nodeGraphId: null,
      nodePortName: 'geometry',
      planeSize: [14, 10],
      boxSize: [1.5, 1.5, 1.5],
      extrudeDepth: makeProp(0.85, { label: '挤出深度', min: 0.01, max: 6, step: 0.05 }),
      bevelSize: makeProp(0.06, { label: '倒角宽', min: 0, max: 0.35, step: 0.01 }),
      bevelDepth: makeProp(0.06, { label: '倒角深', min: 0, max: 0.35, step: 0.01 }),
      bendAngle: makeProp(0, { label: '弯曲角', min: -180, max: 180, step: 1 }),
      twistAngle: makeProp(0, { label: '扭转角', min: -360, max: 360, step: 1 }),
      subdivide: 2,
      castShadow: true,
      receiveShadow: true,
      useFields: true,
      material: {
        baseColor: makeProp('#b8c2cc', { label: '基础色', kind: 'color' }),
        metallic: makeProp(0.88, { label: '金属度', min: 0, max: 1, step: 0.02 }),
        roughness: makeProp(0.28, { label: '粗糙度', min: 0.04, max: 1, step: 0.02 }),
        emissiveColor: makeProp('#ff6b1a', { label: '发光色', kind: 'color' }),
        emissiveStrength: makeProp(0.0, { label: '发光强度', min: 0, max: 4, step: 0.05 }),
        opacity: makeProp(1.0, { label: '材质透明', min: 0, max: 1, step: 0.02 }),
        textureStyle: 'brushed', // none | brushed | anvil
      },
      // Optional procedural contour/stroke write-on
      strokeReveal: makeProp(1.0, { label: '笔画显现', min: 0, max: 1, step: 0.01 }),
      // Extra geometry ops from node or presets
      customContours: null,
    }, opts.data || {});
  } else if (type === 'camera') {
    layer.transform.position = makeProp(opts.transform?.position || [0, 2.2, 8.2], { label: '位置', kind: 'vec3', spatial: true, step: 0.1 });
    layer.data = Object.assign({
      target: makeProp([0, 0.2, 0], { label: '目标点', kind: 'vec3', spatial: true, step: 0.1 }),
      fov: makeProp(36, { label: '视角 FOV', min: 15, max: 95, step: 1 }),
      focusDistance: makeProp(8.4, { label: '对焦距离', min: 0.5, max: 40, step: 0.1 }),
      aperture: makeProp(0.18, { label: '光圈', min: 0, max: 1.5, step: 0.02 }),
      isActive: true,
    }, opts.data || {});
  } else if (type === 'light') {
    layer.data = Object.assign({
      lightType: 'directional', // directional | point
      color: makeProp('#fff2e0', { label: '光色', kind: 'color' }),
      intensity: makeProp(2.2, { label: '强度', min: 0, max: 12, step: 0.1 }),
      target: makeProp([0, 0, 0], { label: '照射目标', kind: 'vec3', step: 0.1 }),
      castShadow: true,
      shadowBias: 0.0025,
      range: makeProp(20, { label: '照射距离', min: 1, max: 80 }),
    }, opts.data || {});
  } else if (type === 'particle') {
    layer.data = Object.assign({
      seed: 4219,
      emitterType: 'point', // point | curve | surface
      emitterLayerId: null,
      emitRegion: null, // optional [x,y,z,radius] local filter on surface
      emitRate: makeProp(80, { label: '发射速率', min: 0, max: 800, step: 5 }),
      bursts: [], // [{t, count, pos?, radius?, speed?, dir?, spread?}]
      speed: makeProp(3.8, { label: '初速度', min: 0, max: 20, step: 0.1 }),
      speedSpread: 0.45,
      direction: [0, 1, 0],
      spreadAngle: 68, // degrees cone
      life: makeProp(1.4, { label: '寿命(秒)', min: 0.1, max: 6, step: 0.1 }),
      drag: makeProp(0.65, { label: '阻力', min: 0, max: 5, step: 0.05 }),
      gravity: makeProp(-9.2, { label: '重力', min: -30, max: 10, step: 0.2 }),
      wind: makeProp([0, 0, 0], { label: '方向力', kind: 'vec3' }),
      attractorPos: [0, 1, 0],
      attractorStrength: makeProp(0, { label: '吸引/排斥', min: -20, max: 20 }),
      sizeStart: 0.085,
      sizeEnd: 0.015,
      colorStart: '#fff6d1',
      colorMid: '#ff8a24',
      colorEnd: '#5c1908',
      alphaStart: 1.0,
      alphaEnd: 0.0,
      useFields: true,
      colliderLayerIds: [],
      collidePlaneY: null, // optional ground plane fallback if not using mesh
      bounce: 0.48,
      friction: 0.28,
      secondaryCount: 2,
      secondarySpeed: 1.8,
      trailLength: 0.14, // seconds
      trailWidth: 0.032,
      maxParticles: 450,
    }, opts.data || {});
  } else if (type === 'precomp') {
    layer.data = Object.assign({
      compId: null,
      timeRemapEnabled: false,
      timeRemap: makeProp(0, { label: '时间重映射(秒)', min: 0, max: 60, step: 0.03 }),
    }, opts.data || {});
  } else if (type === 'adjustment') {
    layer.effects = opts.effects?.length ? opts.effects : [
      { id: uid('fx'), type: 'glow', enabled: true, threshold: makeProp(0.55), intensity: makeProp(0.45), radius: makeProp(16), color: '#ff8d3a' },
    ];
  } else if (type === 'audio') {
    layer.data = Object.assign({
      synthType: 'anvil', // anvil | furnace | swell | spark | chime
      volume: makeProp(0.75, { label: '音量', min: 0, max: 1, step: 0.02 }),
      pitch: makeProp(1.0, { label: '音高倍率', min: 0.25, max: 4, step: 0.05 }),
      brightness: makeProp(0.7, { label: '明亮度', min: 0, max: 1, step: 0.05 }),
      decay: makeProp(1.6, { label: '衰减时长', min: 0.1, max: 5, step: 0.1 }),
      events: [], // [{t, gain, pitch, kind}]
    }, opts.data || {});
  }

  return layer;
}

export function createComp(name, opts = {}) {
  return {
    id: opts.id || uid('comp'),
    name: name || '主合成',
    width: opts.width || 1280,
    height: opts.height || 720,
    fps: opts.fps || 30,
    duration: opts.duration || 15.0,
    workStart: opts.workStart ?? 0,
    workEnd: opts.workEnd ?? (opts.duration || 15.0),
    bgColor: opts.bgColor || '#0c0e12',
    motionBlur: opts.motionBlur !== undefined ? opts.motionBlur : true,
    shutterAngle: opts.shutterAngle ?? 180,
    shutterPhase: opts.shutterPhase ?? -90,
    layers: opts.layers || [],
    markers: opts.markers || [], // [{t, label, color}]
  };
}

export function createDefaultNodeGraph(id = 'ng_main') {
  return {
    id,
    name: '主几何节点图',
    nodes: [],
    edges: [], // [{id, fromNode, fromPort, toNode, toPort}]
    groups: [],
  };
}

export function createProject(name = '新动效工程', opts = {}) {
  const mainComp = opts.comp || createComp('合成 1', { duration: 15, fps: 30 });
  return {
    version: 1,
    name,
    activeCompId: mainComp.id,
    comps: opts.comps || [mainComp],
    nodeGraphs: opts.nodeGraphs || [createDefaultNodeGraph()],
    activeNodeGraphId: (opts.nodeGraphs && opts.nodeGraphs[0]?.id) || 'ng_main',
    settings: Object.assign({
      showGrid: true,
      showGizmos: true,
      showPaths: true,
      showFields: true,
      previewQuality: 'high',
      snap: true,
    }, opts.settings || {}),
  };
}

export function getComp(project, compId) {
  if (!project) return null;
  return project.comps.find(c => c.id === compId) || project.comps[0] || null;
}

export function getLayer(comp, layerIdOrName) {
  if (!comp || !layerIdOrName) return null;
  return comp.layers.find(l => l.id === layerIdOrName || l.name === layerIdOrName) || null;
}

// Undo / Redo History Stack (with transaction coalescing)
export class UndoStack {
  constructor(limit = 60) {
    this.limit = limit;
    this.past = [];
    this.future = [];
    this._activeTag = null;
  }
  push(snapshotObj, tag = null) {
    const json = JSON.stringify(snapshotObj);
    if (tag && this._activeTag === tag && this.past.length > 0) {
      // Coalesce ongoing drag/input into a single step (keep base snapshot)
      return;
    }
    this._activeTag = tag;
    if (this.past.length > 0 && this.past[this.past.length - 1] === json) return;
    this.past.push(json);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
  endTransaction() {
    this._activeTag = null;
  }
  canUndo() { return this.past.length > 0; }
  canRedo() { return this.future.length > 0; }
  undo(currentObj) {
    if (!this.past.length) return null;
    this._activeTag = null;
    this.future.push(JSON.stringify(currentObj));
    return JSON.parse(this.past.pop());
  }
  redo(currentObj) {
    if (!this.future.length) return null;
    this._activeTag = null;
    this.past.push(JSON.stringify(currentObj));
    return JSON.parse(this.future.pop());
  }
  clear() {
    this.past = [];
    this.future = [];
    this._activeTag = null;
  }
}

export function formatTimecode(sec, fps = 30) {
  const s = Math.max(0, sec || 0);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const frames = Math.floor((s - Math.floor(s)) * fps + 1e-4);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}
