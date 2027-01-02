// 属性、关键帧与插值（时间插值：线性 / 贝塞尔 / 定格；空间插值：直线 / 曲线 / 尖角）

import { clamp, lerp, lerpArray, deepClone, isVec } from './util.js';
import { flattenContour, samplePolyline, polylineLength } from './bezier.js';

let _propSeq = 1;
export function nextPropId() { return 'p' + (_propSeq++); }
export function resetPropSeq(n = 1) { _propSeq = n; }

export const PROP_DEFAULTS = {
  number: 0, vec2: [0, 0], vec3: [0, 0, 0], color: [1, 1, 1, 1], path: null, bool: false, string: '', enum: ''
};

export function makeProp(type, value, opts = {}) {
  const prop = {
    id: opts.id || nextPropId(),
    type,
    value: value !== undefined ? coerceValue(type, value) : defaultForType(type),
    keyframes: [],
    expr: '',
    exprEnabled: false,
    ...opts
  };
  delete prop.id_dup;
  if (prop.id && opts.id) registerPropId(prop.id);
  return prop;
}

export function registerPropId(id) {
  const m = /^p(\d+)$/.exec(id || '');
  if (m) { const n = parseInt(m[1], 10) + 1; if (n > _propSeq) _propSeq = n; }
}

export function defaultForType(type) {
  if (type === 'path') return { closed: true, vertices: [] };
  return deepClone(PROP_DEFAULTS[type] ?? 0);
}

export function coerceValue(type, v) {
  switch (type) {
    case 'number': {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    }
    case 'vec2': {
      if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1] ?? v[0]) || 0];
      const n = Number(v) || 0; return [n, n];
    }
    case 'vec3': {
      if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1] ?? v[0]) || 0, Number(v[2]) || 0];
      const n = Number(v) || 0; return [n, n, n];
    }
    case 'color': {
      if (Array.isArray(v)) return [v[0] ?? 1, v[1] ?? 1, v[2] ?? 1, v[3] ?? 1].map(x => Number(x) || 0);
      const n = Array.isArray(v) ? v[0] : 1; return [n, n, n, 1];
    }
    case 'path': return v && v.vertices ? v : { closed: true, vertices: [] };
    case 'bool': return !!v;
    case 'string': return String(v ?? '');
    case 'enum': return v ?? '';
    default: return v;
  }
}

export function cloneValue(type, v) {
  if (type === 'number' || type === 'bool' || type === 'string' || type === 'enum') return v;
  if (v === null || v === undefined) return v;
  return deepClone(v);
}

export function createKeyframe(t, value, type, opts = {}) {
  const dim = type === 'vec3' || type === 'color' ? 3 : (type === 'vec2' ? 2 : 0);
  const zero = dim ? new Array(dim).fill(0) : 0;
  return {
    t,
    value: coerceValue(type, cloneValue(type, value)),
    interpOut: opts.interpOut || 'linear',
    interpIn: opts.interpIn || 'linear',
    easeOut: opts.easeOut ? [...opts.easeOut] : [0.333, 0],
    easeIn: opts.easeIn ? [...opts.easeIn] : [0.667, 1],
    spatialOut: opts.spatialOut || { type: 'linear', offset: Array.isArray(zero) ? [...zero] : 0 },
    spatialIn: opts.spatialIn || { type: 'linear', offset: Array.isArray(zero) ? [...zero] : 0 },
    ...opts
  };
}

// 三次贝塞尔缓动：给定 x 求 y
export function cubicBezierEase(x1, y1, x2, y2, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const xt = sampleX(t) - x;
    if (Math.abs(xt) < 1e-7) break;
    const d = sampleDX(t);
    if (Math.abs(d) < 1e-7) break;
    t -= xt / d;
  }
  if (t < 0 || t > 1) { // 二分兜底
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 24; i++) {
      const xt = sampleX(t);
      if (xt < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
  }
  return ((ay * t + by) * t + cy) * t;
}

// 路径线性插值（顶点数不同则按弧长重采样）
export function lerpPath(a, b, k) {
  const na = a?.vertices?.length || 0, nb = b?.vertices?.length || 0;
  if (!na) return deepClone(b);
  if (!nb) return deepClone(a);
  const closed = a.closed !== false && b.closed !== false;
  if (na === nb) {
    const verts = [];
    for (let i = 0; i < na; i++) {
      const va = a.vertices[i], vb = b.vertices[i];
      verts.push({
        v: [lerp(va.v[0], vb.v[0], k), lerp(va.v[1], vb.v[1], k)],
        in: [lerp(va.in[0], vb.in[0], k), lerp(va.in[1], vb.in[1], k)],
        out: [lerp(va.out[0], vb.out[0], k), lerp(va.out[1], vb.out[1], k)]
      });
    }
    return { closed, vertices: verts };
  }
  const n = Math.max(na, nb);
  const fa = samplePolyline(flattenContour(a, 0.5), n, closed);
  const fb = samplePolyline(flattenContour(b, 0.5), n, closed);
  const verts = [];
  for (let i = 0; i < n; i++) {
    verts.push({ v: [lerp(fa[i][0], fb[i][0], k), lerp(fa[i][1], fb[i][1], k)], in: [0, 0], out: [0, 0] });
  }
  return { closed, vertices: verts };
}

export function lerpValue(type, a, b, k) {
  if (k <= 0) return cloneValue(type, a);
  if (k >= 1) return cloneValue(type, b);
  switch (type) {
    case 'number': return lerp(a, b, k);
    case 'vec2': case 'vec3': case 'color': return lerpArray(a, b, k);
    case 'path': return lerpPath(a, b, k);
    default: return cloneValue(type, a);
  }
}

function spatialActive(a, b) {
  return (a.spatialOut && a.spatialOut.type === 'bezier') || (b.spatialIn && b.spatialIn.type === 'bezier');
}

function buildSpatialLUT(a, b) {
  const p0 = a.value, p3 = b.value;
  const dim = p0.length;
  const ch = (v) => [...v, ...new Array(Math.max(0, 3 - v.length)).fill(0)];
  const P0 = ch(p0), P3 = ch(p3);
  const P1 = a.spatialOut?.type === 'bezier' ? [P0[0] + (a.spatialOut.offset?.[0] || 0), P0[1] + (a.spatialOut.offset?.[1] || 0), P0[2] + (a.spatialOut.offset?.[2] || 0)] : [lerp(P0[0], P3[0], 1 / 3), lerp(P0[1], P3[1], 1 / 3), lerp(P0[2], P3[2], 1 / 3)];
  const P2 = b.spatialIn?.type === 'bezier' ? [P3[0] + (b.spatialIn.offset?.[0] || 0), P3[1] + (b.spatialIn.offset?.[1] || 0), P3[2] + (b.spatialIn.offset?.[2] || 0)] : [lerp(P0[0], P3[0], 2 / 3), lerp(P0[1], P3[1], 2 / 3), lerp(P0[2], P3[2], 2 / 3)];
  const N = 128;
  const lens = new Float64Array(N + 1);
  let prev = P0;
  for (let i = 1; i <= N; i++) {
    const t = i / N, mt = 1 - t;
    const pt = [
      mt * mt * mt * P0[0] + 3 * mt * mt * t * P1[0] + 3 * mt * t * t * P2[0] + t * t * t * P3[0],
      mt * mt * mt * P0[1] + 3 * mt * mt * t * P1[1] + 3 * mt * t * t * P2[1] + t * t * t * P3[1],
      mt * mt * mt * P0[2] + 3 * mt * mt * t * P1[2] + 3 * mt * t * t * P2[2] + t * t * t * P3[2]
    ];
    lens[i] = lens[i - 1] + Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]);
    prev = pt;
  }
  return { P0, P1, P2, P3, lens, total: lens[N], dim };
}

function evalSpatial(a, b, u) {
  if (!spatialActive(a, b)) return lerpValue('vec3', a.value, b.value, u).slice(0, a.value.length);
  const key = JSON.stringify([a.value, b.value, a.spatialOut?.type, a.spatialOut?.offset, b.spatialIn?.type, b.spatialIn?.offset]);
  let lut = buildSpatialLUT(a, b);
  lut.key = key;
  if (lut.total < 1e-9) return cloneValue('vec3', a.value).slice(0, a.value.length);
  // 弧长重参数化：以匀速走完曲线
  const target = u * lut.total;
  let lo = 0, hi = 128;
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (lut.lens[mid] <= target) lo = mid; else hi = mid; }
  const segLen = lut.lens[hi] - lut.lens[lo];
  const frac = segLen > 1e-12 ? (target - lut.lens[lo]) / segLen : 0;
  const s = (lo + frac) / 128;
  const mt = 1 - s;
  const { P0, P1, P2, P3, dim } = lut;
  const out = [];
  for (let d = 0; d < dim; d++) {
    out.push(mt * mt * mt * P0[d] + 3 * mt * mt * s * P1[d] + 3 * mt * s * s * P2[d] + s * s * s * P3[d]);
  }
  return out;
}

// 关键帧求值
export function evalKeyframes(prop, t) {
  const kfs = prop.keyframes;
  if (!kfs || kfs.length === 0) return cloneValue(prop.type, prop.value);
  const n = kfs.length;
  if (n === 1 || t <= kfs[0].t) return cloneValue(prop.type, kfs[0].value);
  if (t >= kfs[n - 1].t) return cloneValue(prop.type, kfs[n - 1].value);
  // 二分查找所在段
  let lo = 0, hi = n - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (kfs[mid].t <= t) lo = mid; else hi = mid; }
  const a = kfs[lo], b = kfs[lo + 1];
  return evalSegment(prop, a, b, t);
}

export function evalSegment(prop, a, b, t) {
  const dt = b.t - a.t;
  let u = dt > 1e-9 ? (t - a.t) / dt : 1;
  u = clamp(u, 0, 1);
  if (a.interpOut === 'hold') return cloneValue(prop.type, a.value);
  const oType = a.interpOut || 'linear', iType = b.interpIn || 'linear';
  let eased = u;
  if (oType === 'bezier' || iType === 'bezier') {
    const out = (oType === 'bezier' && a.easeOut) ? a.easeOut : [1 / 3, 1 / 3];
    const inn = (iType === 'bezier' && b.easeIn) ? b.easeIn : [2 / 3, 2 / 3];
    eased = cubicBezierEase(out[0], out[1], inn[0], inn[1], u);
  }
  if (prop.spatial && (prop.type === 'vec2' || prop.type === 'vec3')) {
    return evalSpatial(a, b, eased);
  }
  return lerpValue(prop.type, a.value, b.value, eased);
}

// 按时间查找关键帧
export function findKeyframeIndex(prop, t, eps = 1e-4) {
  const kfs = prop.keyframes;
  for (let i = 0; i < kfs.length; i++) if (Math.abs(kfs[i].t - t) <= eps) return i;
  return -1;
}

export function addKeyframe(prop, t, value, opts = {}) {
  const kfs = prop.keyframes;
  const val = value !== undefined ? value : evalKeyframes(prop, t);
  const idx = findKeyframeIndex(prop, t);
  if (idx >= 0) {
    kfs[idx].value = coerceValue(prop.type, cloneValue(prop.type, val));
    return kfs[idx];
  }
  const kf = createKeyframe(t, val, prop.type, opts);
  // 继承相邻关键帧的插值风格
  let pos = kfs.findIndex(k => k.t > t);
  if (pos < 0) pos = kfs.length;
  kfs.splice(pos, 0, kf);
  return kf;
}

// 属性面板/画布/节点修改：开启动画时只在当前时刻创建或更新关键帧
export function setPropValueAtTime(prop, t, value) {
  if (prop.keyframes && prop.keyframes.length > 0) {
    return addKeyframe(prop, t, value);
  }
  prop.value = coerceValue(prop.type, cloneValue(prop.type, value));
  return null;
}

export function removeKeyframe(prop, t, eps = 1e-4) {
  const idx = findKeyframeIndex(prop, t, eps);
  if (idx >= 0) prop.keyframes.splice(idx, 1);
  return idx >= 0;
}

export function removeKeyframesAt(prop, times) {
  const sorted = [...times].sort((a, b) => b - a);
  for (const t of sorted) removeKeyframe(prop, t);
}

export function toggleAnimation(prop, t) {
  if (prop.keyframes && prop.keyframes.length > 0) {
    // 关闭动画：保留当前时刻的值
    const v = evalKeyframes(prop, t);
    prop.keyframes = [];
    prop.value = coerceValue(prop.type, cloneValue(prop.type, v));
    return false;
  }
  const cur = cloneValue(prop.type, prop.value);
  prop.keyframes = [createKeyframe(t, cur, prop.type)];
  return true;
}

export function nextKeyframeTime(prop, t, dir = 1, eps = 1e-4) {
  const kfs = prop.keyframes || [];
  if (dir > 0) {
    for (const k of kfs) if (k.t > t + eps) return k.t;
  } else {
    for (let i = kfs.length - 1; i >= 0; i--) if (kfs[i].t < t - eps) return kfs[i].t;
  }
  return null;
}

// 对选中的关键帧设置缓入缓出（F9）
export function applyEasyEase(prop, times) {
  const kfs = prop.keyframes || [];
  let changed = 0;
  for (let i = 0; i < kfs.length; i++) {
    if (!times.some(t => Math.abs(t - kfs[i].t) < 1e-4)) continue;
    const k = kfs[i];
    // 离开该关键帧：控制点朝向下一点 (1/3, 0)；进入该关键帧：控制点 (2/3, 1)
    k.interpOut = 'bezier'; k.easeOut = [0.333, 0];
    k.interpIn = 'bezier'; k.easeIn = [0.667, 1];
    changed++;
  }
  return changed;
}

export function setInterp(prop, times, which, type) {
  const kfs = prop.keyframes || [];
  let changed = 0;
  for (const k of kfs) {
    if (!times.some(t => Math.abs(t - k.t) < 1e-4)) continue;
    if (which === 'out' || which === 'both') {
      k.interpOut = type;
      if (type === 'bezier') { k.easeOut = [0.333, 0]; }
      if (type === 'hold') { /* 定格 */ }
    }
    if (which === 'in' || which === 'both') {
      k.interpIn = type;
      if (type === 'bezier') { k.easeIn = [0.667, 1]; }
    }
    changed++;
  }
  return changed;
}

// 为空间位置关键帧切换为曲线/尖角/直线，并自动生成/清除空间手柄
export function setSpatialType(prop, times, which, type) {
  const kfs = prop.keyframes || [];
  let changed = 0;
  for (let i = 0; i < kfs.length; i++) {
    const k = kfs[i];
    if (!times.some(t => Math.abs(t - k.t) < 1e-4)) continue;
    const prev = kfs[i - 1], next = kfs[i + 1];
    const dim = prop.type === 'vec3' ? 3 : 2;
    if (which === 'out' || which === 'both') {
      k.spatialOut = k.spatialOut || { type: 'linear', offset: new Array(dim).fill(0) };
      k.spatialOut.type = type;
      if (type === 'bezier' && next) {
        const off = new Array(dim).fill(0);
        for (let d = 0; d < dim; d++) off[d] = (next.value[d] - k.value[d]) / 3;
        k.spatialOut.offset = off;
      } else if (type !== 'bezier') {
        k.spatialOut.offset = new Array(dim).fill(0);
      }
    }
    if (which === 'in' || which === 'both') {
      k.spatialIn = k.spatialIn || { type: 'linear', offset: new Array(dim).fill(0) };
      k.spatialIn.type = type;
      if (type === 'bezier' && prev) {
        const off = new Array(dim).fill(0);
        for (let d = 0; d < dim; d++) off[d] = (prev.value[d] - k.value[d]) / 3;
        k.spatialIn.offset = off;
      } else if (type !== 'bezier') {
        k.spatialIn.offset = new Array(dim).fill(0);
      }
    }
    changed++;
  }
  return changed;
}

// 生成运动路径采样点（用于画布显示与速度曲线）
export function samplePropertyPath(prop, t0, t1, count = 64) {
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const t = lerp(t0, t1, i / count);
    pts.push(evalKeyframes(prop, t));
  }
  return pts;
}

// 位置速度（实际沿运动路径速度，单位：像素/秒）
export function evalSpeed(prop, t, dt = 1 / 240) {
  const a = evalKeyframes(prop, t - dt), b = evalKeyframes(prop, t + dt);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += ((b[i] ?? 0) - (a[i] ?? 0)) ** 2;
  return Math.sqrt(s) / (2 * dt);
}

export function serializeProp(prop) {
  const out = {
    id: prop.id, type: prop.type, value: deepClone(prop.value),
    keyframes: prop.keyframes, expr: prop.expr || '', exprEnabled: !!prop.exprEnabled
  };
  if (prop.spatial) out.spatial = true;
  if (prop.min !== undefined) out.min = prop.min;
  if (prop.max !== undefined) out.max = prop.max;
  if (prop.unit) out.unit = prop.unit;
  if (prop.label) out.label = prop.label;
  if (prop.options) out.options = prop.options;
  return out;
}