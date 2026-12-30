// anim.js — Keyframe interpolation, spatial bezier paths w/ arc-length uniform speed,
//           expression evaluation with cycle detection, parenting hierarchy & world matrices
import { clamp, lerp, lerpVec, m4, makeKf, uid, getLayer, v3 } from './core.js';
import { evaluateExpression } from './expr.js';

// Cubic Bezier solver for 1D easing (u in [0,1] from x(s) = u)
function solveCubicBezierY(u, x1, y1, x2, y2) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  // Newton-Raphson + bisection fallback
  let s = u;
  for (let i = 0; i < 7; i++) {
    const inv = 1 - s;
    const x = 3 * inv * inv * s * x1 + 3 * inv * s * s * x2 + s * s * s;
    const dx = 3 * inv * inv * x1 + 6 * inv * s * (x2 - x1) + 3 * s * s * (1 - x2);
    const err = x - u;
    if (Math.abs(err) < 1e-6) break;
    if (Math.abs(dx) < 1e-6) break;
    s = clamp(s - err / dx, 0, 1);
  }
  const inv = 1 - s;
  return 3 * inv * inv * s * y1 + 3 * inv * s * s * y2 + s * s * s;
}

// Spatial cubic Bezier evaluation for 2D/3D Position motion path
export function evalSpatialSegment(k0, k1, s) {
  const p0 = k0.v;
  const p3 = k1.v;
  const dim = Math.max(p0.length, p3.length);
  const out = new Array(dim);
  const c1 = k0.outTan || [0, 0, 0];
  const c2 = k1.inTan || [0, 0, 0];
  const inv = 1 - s;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * s;
  const b2 = 3 * inv * s * s;
  const b3 = s * s * s;
  for (let i = 0; i < dim; i++) {
    const v0 = p0[i] ?? 0;
    const v3 = p3[i] ?? 0;
    const p1 = v0 + (c1[i] ?? 0);
    const p2 = v3 + (c2[i] ?? 0);
    out[i] = b0 * v0 + b1 * p1 + b2 * p2 + b3 * v3;
  }
  return out;
}

function isSpatialCurved(k0, k1) {
  const t1 = k0.outTan, t2 = k1.inTan;
  const has1 = t1 && (Math.abs(t1[0] || 0) + Math.abs(t1[1] || 0) + Math.abs(t1[2] || 0) > 1e-5);
  const has2 = t2 && (Math.abs(t2[0] || 0) + Math.abs(t2[1] || 0) + Math.abs(t2[2] || 0) > 1e-5);
  return has1 || has2;
}

// Arc-length lookup table for uniform speed along curved spatial paths
function buildArcTable(k0, k1, samples = 32) {
  const pts = [];
  const lens = [0];
  let total = 0;
  let prev = evalSpatialSegment(k0, k1, 0);
  pts.push(prev);
  for (let i = 1; i <= samples; i++) {
    const s = i / samples;
    const cur = evalSpatialSegment(k0, k1, s);
    total += Math.hypot((cur[0] || 0) - (prev[0] || 0), (cur[1] || 0) - (prev[1] || 0), (cur[2] || 0) - (prev[2] || 0));
    pts.push(cur);
    lens.push(total);
    prev = cur;
  }
  return { pts, lens, total, samples };
}

function arcFractionToS(table, frac) {
  if (table.total < 1e-7) return frac;
  const target = clamp(frac, 0, 1) * table.total;
  const lens = table.lens;
  let lo = 0, hi = lens.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (lens[mid] < target) lo = mid; else hi = mid;
  }
  const segLen = lens[hi] - lens[lo];
  const local = segLen > 1e-8 ? (target - lens[lo]) / segLen : 0;
  return (lo + local) / table.samples;
}

export function getSegmentLength(k0, k1) {
  if (!Array.isArray(k0.v)) return Math.abs((k1.v ?? 0) - (k0.v ?? 0));
  if (!isSpatialCurved(k0, k1)) {
    return Math.hypot((k1.v[0] || 0) - (k0.v[0] || 0), (k1.v[1] || 0) - (k0.v[1] || 0), (k1.v[2] || 0) - (k0.v[2] || 0));
  }
  return buildArcTable(k0, k1, 24).total;
}

export function sortKeyframes(prop) {
  if (!prop?.keyframes) return [];
  prop.keyframes.sort((a, b) => a.t - b.t);
  return prop.keyframes;
}

// Evaluate keyframe value ONLY (without expression)
export function evalPropKeyframes(prop, t) {
  if (!prop) return 0;
  const kfs = prop.keyframes;
  if (!kfs || kfs.length === 0) {
    return Array.isArray(prop.value) ? [...prop.value] : prop.value;
  }
  // Ensure sorted copy when needed (without mutating every frame if already sorted)
  let sorted = kfs;
  for (let i = 1; i < kfs.length; i++) {
    if (kfs[i].t < kfs[i - 1].t) {
      sorted = [...kfs].sort((a, b) => a.t - b.t);
      break;
    }
  }
  if (t <= sorted[0].t) {
    return Array.isArray(sorted[0].v) ? [...sorted[0].v] : sorted[0].v;
  }
  const last = sorted[sorted.length - 1];
  if (t >= last.t) {
    return Array.isArray(last.v) ? [...last.v] : last.v;
  }
  // Binary search segment
  let lo = 0, hi = sorted.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid].t <= t) lo = mid; else hi = mid;
  }
  const k0 = sorted[lo];
  const k1 = sorted[hi];
  if (k0.interpOut === 'hold') {
    return Array.isArray(k0.v) ? [...k0.v] : k0.v;
  }
  const dt = k1.t - k0.t;
  const uLinear = dt > 1e-8 ? clamp((t - k0.t) / dt, 0, 1) : 1;
  let u = uLinear;
  if (k0.interpOut === 'bezier' || k1.interpIn === 'bezier') {
    const x1 = k0.interpOut === 'linear' ? 0.0 : clamp(k0.easeOut?.[0] ?? 0.33, 0.01, 0.99);
    const y1 = k0.interpOut === 'linear' ? 0.0 : clamp(k0.easeOut?.[1] ?? 0.0, -0.5, 1.5);
    const x2 = k1.interpIn === 'linear' ? 1.0 : clamp(1 - (k1.easeIn?.[0] ?? 0.33), 0.01, 0.99);
    const y2 = k1.interpIn === 'linear' ? 1.0 : clamp(k1.easeIn?.[1] ?? 1.0, -0.5, 1.5);
    u = solveCubicBezierY(uLinear, x1, y1, x2, y2);
  }
  // Spatial motion path (uniform arc-length parameterization under linear time!)
  if (prop.spatial && Array.isArray(k0.v) && Array.isArray(k1.v) && isSpatialCurved(k0, k1)) {
    const table = buildArcTable(k0, k1, 32);
    const s = arcFractionToS(table, u);
    return evalSpatialSegment(k0, k1, s);
  }
  // Color string lerp
  if (typeof k0.v === 'string' && typeof k1.v === 'string' && k0.v.startsWith('#') && k1.v.startsWith('#')) {
    const r0 = parseInt(k0.v.slice(1, 3), 16), g0 = parseInt(k0.v.slice(3, 5), 16), b0 = parseInt(k0.v.slice(5, 7), 16);
    const r1 = parseInt(k1.v.slice(1, 3), 16), g1 = parseInt(k1.v.slice(3, 5), 16), b1 = parseInt(k1.v.slice(5, 7), 16);
    const rr = clamp(Math.round(lerp(r0, r1, u)), 0, 255).toString(16).padStart(2, '0');
    const gg = clamp(Math.round(lerp(g0, g1, u)), 0, 255).toString(16).padStart(2, '0');
    const bb = clamp(Math.round(lerp(b0, b1, u)), 0, 255).toString(16).padStart(2, '0');
    return `#${rr}${gg}${bb}`;
  }
  return lerpVec(k0.v, k1.v, u);
}

// Lookup prop object by dot path inside a layer
export function getPropByPath(layer, propPath) {
  if (!layer || !propPath) return null;
  const parts = String(propPath).split('.');
  let cur = layer;
  for (const p of parts) {
    if (cur == null) return null;
    if (Array.isArray(cur)) {
      const idx = Number(p);
      cur = Number.isInteger(idx) ? cur[idx] : cur.find(x => x?.id === p || x?.name === p);
    } else {
      cur = cur[p];
    }
  }
  if (cur && typeof cur === 'object' && 'value' in cur) return cur;
  return null;
}

// Evaluate property with expression & cycle detection
export function evalProp(comp, layer, propPath, t, parentCtx = null) {
  const prop = typeof propPath === 'string' ? getPropByPath(layer, propPath) : propPath;
  if (!prop) return 0;
  const pathKey = typeof propPath === 'string' ? propPath : (prop.label || 'p');
  const stackKey = `${comp?.id || 'C'}:${layer?.id || 'L'}:${pathKey}@${t.toFixed(4)}`;
  const evalStack = parentCtx?.evalStack || new Set();

  const kfVal = evalPropKeyframes(prop, t);
  if (!prop.exprEnabled || !prop.expression || !String(prop.expression).trim()) {
    prop.exprError = null;
    return kfVal;
  }

  if (evalStack.has(stackKey)) {
    prop.exprError = `检测到循环引用：${layer?.name}.${pathKey}`;
    return kfVal;
  }
  if (evalStack.size > 24) {
    prop.exprError = '表达式引用层级过深（可能存在循环）';
    return kfVal;
  }

  evalStack.add(stackKey);
  try {
    const layerIdx = comp ? comp.layers.indexOf(layer) : 0;
    const ctx = {
      comp,
      layer,
      layerIndex: layerIdx,
      prop,
      propPath: pathKey,
      time: t,
      keyframeValue: kfVal,
      evalStack,
      evalKeyframeAt: (tt) => evalPropKeyframes(prop, tt),
      evalFinalAt: (tt) => evalProp(comp, layer, propPath, tt, { evalStack }),
    };
    const res = evaluateExpression(prop.expression, ctx, (targetComp, targetLayer, targetPath, targetT, subCtx) => {
      return evalProp(targetComp, targetLayer, targetPath, targetT, { evalStack: subCtx.evalStack });
    });
    prop.exprError = null;
    // Coerce shape to match prop value when expected
    if (Array.isArray(kfVal) && !Array.isArray(res)) {
      return kfVal.map(() => Number(res) || 0);
    }
    if (typeof kfVal === 'number' && Array.isArray(res)) {
      return Number(res[0]) || 0;
    }
    return res;
  } catch (err) {
    prop.exprError = err?.message || '表达式求值错误';
    return kfVal;
  } finally {
    evalStack.delete(stackKey);
  }
}

// Evaluate speed curve (units/sec) at time t; for spatial Position, uses real arc-length speed!
export function evalPropSpeed(comp, layer, propPath, t, component = 0) {
  const dt = 0.008;
  const prop = typeof propPath === 'string' ? getPropByPath(layer, propPath) : propPath;
  const v0 = evalProp(comp, layer, propPath, Math.max(0, t - dt));
  const v1 = evalProp(comp, layer, propPath, t + dt);
  const span = Math.max(1e-5, (t + dt) - Math.max(0, t - dt));
  if (prop?.spatial && Array.isArray(v0) && Array.isArray(v1)) {
    return Math.hypot((v1[0] || 0) - (v0[0] || 0), (v1[1] || 0) - (v0[1] || 0), (v1[2] || 0) - (v0[2] || 0)) / span;
  }
  const a = Array.isArray(v0) ? (v0[component] ?? 0) : Number(v0) || 0;
  const b = Array.isArray(v1) ? (v1[component] ?? 0) : Number(v1) || 0;
  return (b - a) / span;
}

// Set/update property value — auto-creates/updates keyframe at time `t` if animated!
export function setPropValue(prop, newVal, t) {
  const valCopy = Array.isArray(newVal) ? [...newVal] : newVal;
  if (!prop.animated) {
    prop.value = valCopy;
    return null;
  }
  const eps = 0.015;
  let kf = prop.keyframes.find(k => Math.abs(k.t - t) <= eps);
  if (kf) {
    kf.v = valCopy;
  } else {
    kf = makeKf(Number(t.toFixed(4)), valCopy, { interp: 'bezier' });
    prop.keyframes.push(kf);
    sortKeyframes(prop);
  }
  prop.value = valCopy;
  return kf;
}

export function togglePropStopwatch(prop, t, currentEvalVal) {
  if (prop.animated) {
    prop.animated = false;
    prop.value = Array.isArray(currentEvalVal) ? [...currentEvalVal] : currentEvalVal;
    prop.keyframes = [];
  } else {
    prop.animated = true;
    const v = Array.isArray(currentEvalVal) ? [...currentEvalVal] : currentEvalVal;
    prop.keyframes = [makeKf(Number(t.toFixed(4)), v, { interp: 'bezier' })];
  }
}

export function applyEasyEase(kf) {
  kf.interpIn = 'bezier';
  kf.interpOut = 'bezier';
  kf.easeIn = [0.42, 1.0];
  kf.easeOut = [0.42, 0.0];
}

// Compute local transform matrix of a layer at time t
export function evalLayerLocalTransform(comp, layer, t) {
  const tr = layer.transform;
  const anchor = evalProp(comp, layer, 'transform.anchor', t) || [0, 0, 0];
  const pos = evalProp(comp, layer, 'transform.position', t) || [0, 0, 0];
  const scale = evalProp(comp, layer, 'transform.scale', t) || [1, 1, 1];
  const rotZ = Number(evalProp(comp, layer, 'transform.rotation', t)) || 0;
  const rotX = Number(evalProp(comp, layer, 'transform.rotationX', t)) || 0;
  const rotY = Number(evalProp(comp, layer, 'transform.rotationY', t)) || 0;
  const opacity = Number(evalProp(comp, layer, 'transform.opacity', t));
  const rotDeg = [rotX, rotY, rotZ];
  const anchor3 = [anchor[0] || 0, anchor[1] || 0, anchor[2] || 0];
  const pos3 = [pos[0] || 0, pos[1] || 0, pos[2] || 0];
  const scale3 = [scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1];
  const mat = m4.composeTRS(pos3, rotDeg, scale3, anchor3);
  return { anchor: anchor3, pos: pos3, scale: scale3, rotDeg, opacity: Number.isNaN(opacity) ? 100 : opacity, mat };
}

// Compute world matrix following parent chain (inherits Position, Rotation, Scale — NOT opacity!)
export function evalLayerWorldMatrix(comp, layer, t, visited = new Set()) {
  if (!layer || visited.has(layer.id)) return m4.identity();
  visited.add(layer.id);
  const local = evalLayerLocalTransform(comp, layer, t);
  if (layer.parentId) {
    const parent = getLayer(comp, layer.parentId);
    if (parent && parent.id !== layer.id) {
      const pMat = evalLayerWorldMatrix(comp, parent, t, visited);
      return m4.mul(pMat, local.mat);
    }
  }
  return local.mat;
}

export function evalLayerParentMatrix(comp, layer, t) {
  if (!layer?.parentId) return m4.identity();
  const parent = getLayer(comp, layer.parentId);
  if (!parent) return m4.identity();
  return evalLayerWorldMatrix(comp, parent, t, new Set([layer.id]));
}

// Reparent layer while preserving exact world visual transform at time `t`!
export function reparentLayerPreserveTransform(comp, layer, newParentId, t) {
  const worldMat = evalLayerWorldMatrix(comp, layer, t);
  const newParent = newParentId ? getLayer(comp, newParentId) : null;
  // Prevent cycles
  let check = newParent;
  while (check) {
    if (check.id === layer.id) return false;
    check = check.parentId ? getLayer(comp, check.parentId) : null;
  }
  layer.parentId = newParent ? newParent.id : null;
  const parentMat = newParent ? evalLayerWorldMatrix(comp, newParent, t) : m4.identity();
  const localMat = m4.mul(m4.invert(parentMat), worldMat);
  const anchor = evalProp(comp, layer, 'transform.anchor', t) || [0, 0, 0];
  // Compensate anchor offset: localMat = T(p)*R*S*T(-a) -> localNoAnchor = localMat * T(a)
  const localNoAnchor = m4.mul(localMat, m4.translate(anchor[0] || 0, anchor[1] || 0, anchor[2] || 0));
  const dec = m4.decompose(localNoAnchor);
  setPropValue(layer.transform.position, dec.pos, t);
  setPropValue(layer.transform.scale, dec.scale, t);
  setPropValue(layer.transform.rotationX, dec.rotDeg[0], t);
  setPropValue(layer.transform.rotationY, dec.rotDeg[1], t);
  setPropValue(layer.transform.rotation, dec.rotDeg[2], t);
  return true;
}

// Move anchor point while keeping layer visually stationary on screen/world!
export function moveAnchorPreservePosition(comp, layer, newAnchor, t) {
  const oldAnchor = evalProp(comp, layer, 'transform.anchor', t) || [0, 0, 0];
  const worldBefore = evalLayerWorldMatrix(comp, layer, t);
  const parentMat = evalLayerParentMatrix(comp, layer, t);
  const scale = evalProp(comp, layer, 'transform.scale', t) || [1, 1, 1];
  const rotZ = Number(evalProp(comp, layer, 'transform.rotation', t)) || 0;
  const rotX = Number(evalProp(comp, layer, 'transform.rotationX', t)) || 0;
  const rotY = Number(evalProp(comp, layer, 'transform.rotationY', t)) || 0;
  const pos = evalProp(comp, layer, 'transform.position', t) || [0, 0, 0];

  const dx = (newAnchor[0] || 0) - (oldAnchor[0] || 0);
  const dy = (newAnchor[1] || 0) - (oldAnchor[1] || 0);
  const dz = (newAnchor[2] || 0) - (oldAnchor[2] || 0);
  const rsMat = m4.composeTRS([0, 0, 0], [rotX, rotY, rotZ], scale, [0, 0, 0]);
  const deltaLocal = m4.transformDir(rsMat, [dx, dy, dz]);
  setPropValue(layer.transform.anchor, [...newAnchor], t);
  setPropValue(layer.transform.position, [pos[0] + deltaLocal[0], pos[1] + deltaLocal[1], (pos[2] || 0) + deltaLocal[2]], t);
  void worldBefore; void parentMat;
}

// Evaluate active camera in composition
export function evalCameraState(comp, t, overrideView = null) {
  const camLayer = comp.layers.find(l => l.type === 'camera' && l.visible && t >= l.inPoint && t <= l.outPoint)
    || comp.layers.find(l => l.type === 'camera');
  if (overrideView) {
    return overrideView;
  }
  if (!camLayer) {
    const eye = [0, 1.8, 8.2];
    const target = [0, 0.2, 0];
    return {
      layer: null,
      eye, target, fov: 36, focusDistance: 8.4, aperture: 0,
      viewMat: m4.lookAt(eye, target, [0, 1, 0]),
    };
  }
  const parentMat = evalLayerParentMatrix(comp, camLayer, t);
  const localPos = evalProp(comp, camLayer, 'transform.position', t) || [0, 2, 8];
  const localTarget = evalProp(comp, camLayer, 'data.target', t) || [0, 0, 0];
  const eye = m4.transformPoint(parentMat, localPos);
  const target = m4.transformPoint(parentMat, localTarget);
  const fov = clamp(Number(evalProp(comp, camLayer, 'data.fov', t)) || 36, 10, 110);
  const focusDistance = Math.max(0.2, Number(evalProp(comp, camLayer, 'data.focusDistance', t)) || v3.dist(eye, target));
  const aperture = clamp(Number(evalProp(comp, camLayer, 'data.aperture', t)) || 0, 0, 2.0);
  return {
    layer: camLayer,
    eye, target, fov, focusDistance, aperture,
    viewMat: m4.lookAt(eye, target, [0, 1, 0]),
  };
}

// List all animated/editable properties of a layer for timeline & curve editor
export function listLayerAnimProps(layer) {
  const list = [];
  const add = (path, label, group = '变换') => {
    const p = getPropByPath(layer, path);
    if (p) list.push({ path, label, group, prop: p });
  };
  add('transform.anchor', '锚点');
  add('transform.position', '位置');
  add('transform.scale', '缩放');
  if (layer.is3d) {
    add('transform.rotationX', 'X 旋转');
    add('transform.rotationY', 'Y 旋转');
  }
  add('transform.rotation', layer.is3d ? 'Z 旋转' : '旋转');
  add('transform.opacity', '不透明度');

  if (layer.type === 'mesh3d') {
    add('data.extrudeDepth', '挤出深度', '三维');
    add('data.bevelSize', '倒角宽度', '三维');
    add('data.bendAngle', '弯曲角度', '三维');
    add('data.twistAngle', '扭转角度', '三维');
    add('data.strokeReveal', '笔画显现', '三维');
    add('data.material.baseColor', '基础色', '材质');
    add('data.material.metallic', '金属度', '材质');
    add('data.material.roughness', '粗糙度', '材质');
    add('data.material.emissiveColor', '发光色', '材质');
    add('data.material.emissiveStrength', '发光强度', '材质');
  } else if (layer.type === 'camera') {
    add('data.target', '目标点', '摄像机');
    add('data.fov', '视角 FOV', '摄像机');
    add('data.focusDistance', '对焦距离', '摄像机');
    add('data.aperture', '光圈', '摄像机');
  } else if (layer.type === 'light') {
    add('data.color', '光色', '灯光');
    add('data.intensity', '强度', '灯光');
  } else if (layer.type === 'particle') {
    add('data.emitRate', '发射速率', '粒子');
    add('data.speed', '初速度', '粒子');
    add('data.gravity', '重力', '粒子');
  } else if (layer.type === 'text') {
    add('data.fontSize', '字号', '文字');
    add('data.tracking', '字距', '文字');
    if (layer.data.animator) {
      add('data.animator.start', '动画范围起点', '文字动画');
      add('data.animator.end', '动画范围终点', '文字动画');
      add('data.animator.offset', '动画偏移', '文字动画');
    }
  } else if (layer.type === 'shape') {
    add('data.size', '尺寸', '形状');
    add('data.radius', '圆角', '形状');
    add('data.fillColor', '填充色', '形状');
    add('data.strokeWidth', '描边宽', '形状');
    (layer.data.ops || []).forEach((op, idx) => {
      if (op.type === 'trim') {
        add(`data.ops.${idx}.start`, `修剪起点 #${idx + 1}`, '形状操作');
        add(`data.ops.${idx}.end`, `修剪终点 #${idx + 1}`, '形状操作');
      } else if (op.type === 'repeater') {
        add(`data.ops.${idx}.copies`, `重复次数 #${idx + 1}`, '形状操作');
      } else if (op.type === 'morph') {
        add(`data.ops.${idx}.progress`, `形变进度 #${idx + 1}`, '形状操作');
      }
    });
  } else if (layer.type === 'precomp') {
    add('data.timeRemap', '时间重映射', '预合成');
  } else if (layer.type === 'audio') {
    add('data.volume', '音量', '音色');
    add('data.pitch', '音高', '音色');
  }
  (layer.fields || []).forEach((f, idx) => {
    add(`fields.${idx}.strength`, `场强度 #${idx + 1}`, '空间场');
    add(`fields.${idx}.radius`, `场半径 #${idx + 1}`, '空间场');
    add(`fields.${idx}.pos`, `场位置 #${idx + 1}`, '空间场');
  });
  (layer.effects || []).forEach((fx, idx) => {
    if (fx.intensity) add(`effects.${idx}.intensity`, `${fx.type} 强度`, '效果');
    if (fx.radius) add(`effects.${idx}.radius`, `${fx.type} 半径`, '效果');
  });
  return list;
}

export function copyKeyframes(kfs) {
  return kfs.map(k => ({ ...k, id: uid('kf'), v: Array.isArray(k.v) ? [...k.v] : k.v, inTan: [...(k.inTan || [0,0,0])], outTan: [...(k.outTan || [0,0,0])] }));
}
