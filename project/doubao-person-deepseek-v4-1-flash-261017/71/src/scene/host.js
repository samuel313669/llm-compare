// 场景求值层：把工程数据在指定时刻解析为可渲染的几何/材质/粒子/灯光/摄像机
// 所有结果为 (project, comp, time) 的纯函数（缓存只用于加速，可随时清空）

import {
  evaluateProperty, createEvalEnv
} from '../core/expression.js';
import {
  mat4Identity, mat4Multiply, mat4Translate, mat4Scale, mat4RotateX, mat4RotateY, mat4RotateZ,
  mat4Perspective, mat4LookAt, mat4Invert, transformPoint, normalize3, sub3, add3, dot3, cross3,
  DEG, clamp, deepClone, smoothstep
} from '../core/util.js';
import { cloneValue } from '../core/property.js';
import { flattenContour, contourBounds, cloneContour } from '../core/bezier.js';
import {
  rectContour, ellipseContour, booleanContours, applyTrim, applyRepeater, morphContours,
  boundsOfContours, cloneContours
} from '../core/geometry.js';
import { layoutText, applyTextAnimators, getFont } from '../core/text.js';
import { extrudeContours, deformMesh, flatMeshFromContours, boxMesh, cylinderMesh, transformMesh, computeBounds } from '../core/mesh.js';
import { resolveField, sampleResolvedField, combineFieldSamples } from '../core/fields.js';
import { evalNodeGeo, ensureNodeGraph } from '../core/nodes.js';
import { simulateParticles } from '../core/particles.js';
import { walkProps, addComp, createLayer, nid, duplicateLayer } from '../core/project.js';

const ID4 = mat4Identity();

export function decomposeMatrix(m) {
  // L = T * Rz * Ry * Rx * S（列主序 4x4）
  const tx = m[12], ty = m[13], tz = m[14];
  const c0 = [m[0], m[1], m[2]], c1 = [m[4], m[5], m[6]], c2 = [m[8], m[9], m[10]];
  let sx = Math.hypot(c0[0], c0[1], c0[2]);
  const sy = Math.hypot(c1[0], c1[1], c1[2]);
  const sz = Math.hypot(c2[0], c2[1], c2[2]);
  if (sx < 1e-9) sx = 1;
  // 旋转矩阵列 = c0/sx, c1/sy, c2/sz
  const r00 = c0[0] / sx, r10 = c0[1] / sx, r20 = c0[2] / sx;
  const r01 = c1[0] / sy, r11 = c1[1] / sy, r21 = c1[2] / sy;
  const r02 = c2[0] / sz, r12 = c2[1] / sz, r22 = c2[2] / sz;
  let ry = Math.asin(clamp(-r20, -1, 1));
  let rx, rz;
  if (Math.abs(r20) < 0.9999) {
    rx = Math.atan2(r21, r22);
    rz = Math.atan2(r10, r00);
  } else {
    rx = Math.atan2(-r12, r11);
    rz = 0;
  }
  return {
    position: [tx, ty, tz],
    rotationX: rx / DEG,
    rotationY: ry / DEG,
    rotation: rz / DEG,
    scale: [sx * 100, sy * 100, sz * 100]
  };
}

function localMatrixFromValues(anchor, position, scale, rotation, rotationX, rotationY) {
  let m = mat4Translate(position[0], position[1], position[2] || 0);
  m = mat4Multiply(m, mat4RotateZ((rotation || 0) * DEG));
  m = mat4Multiply(m, mat4RotateY((rotationY || 0) * DEG));
  m = mat4Multiply(m, mat4RotateX((rotationX || 0) * DEG));
  m = mat4Multiply(m, mat4Scale((scale[0] ?? 100) / 100, (scale[1] ?? 100) / 100, (scale[2] ?? 100) / 100));
  m = mat4Multiply(m, mat4Translate(-(anchor[0] || 0), -(anchor[1] || 0), -(anchor[2] || 0)));
  return m;
}

function lruSet(map, key, val, max = 160) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > max) {
    const k = map.keys().next().value;
    map.delete(k);
  }
}

export class SceneHost {
  constructor(project) {
    this.project = project;
    this.rev = 0;
    this._matCache = new Map();
    this._meshCache = new Map();
    this._meshWorldCache = new Map();
    this._particleCache = new Map();
    this._layoutCache = new Map();
    this._fieldCache = new Map();
    this._frameCache = new Map();
  }
  setProject(project) { this.project = project; this.invalidate(); }
  invalidate() {
    this.rev++;
    this._matCache.clear(); this._meshCache.clear(); this._meshWorldCache.clear();
    this._particleCache.clear(); this._layoutCache.clear(); this._fieldCache.clear(); this._frameCache.clear();
  }
  getFont() { return getFont('ForgeSerif'); }
  env() { return createEvalEnv(); }

  compOf(layer) { return layer && layer._comp ? layer._comp : null; }

  layerActive(layer, compTime) {
    if (!layer || layer.visible === false) return false;
    const eps = 1e-6;
    return compTime >= (layer.inPoint ?? 0) - eps && compTime <= (layer.outPoint ?? 1e9) + eps;
  }
  localTimeOf(layer, compTime) { return compTime - (layer.startTime || 0); }

  evalProp(prop, layer, comp, localTime, env) {
    if (!prop) return 0;
    if (env && env.__host) { /* 外层缓存由调用方控制 */ }
    return evaluateProperty(prop, layer, comp, localTime, env || this.env());
  }

  evalTransform(layer, comp, compTime, env) {
    const lt = this.localTimeOf(layer, compTime);
    const t = layer.transform;
    return {
      anchor: this.evalProp(t.anchor, layer, comp, lt, env),
      position: this.evalProp(t.position, layer, comp, lt, env),
      scale: this.evalProp(t.scale, layer, comp, lt, env),
      rotation: this.evalProp(t.rotation, layer, comp, lt, env),
      rotationX: this.evalProp(t.rotationX, layer, comp, lt, env),
      rotationY: this.evalProp(t.rotationY, layer, comp, lt, env),
      opacity: this.evalProp(t.opacity, layer, comp, lt, env)
    };
  }

  // ---- 变换与父级 ----
  localMatrix(layer, comp, compTime, env) {
    const tr = this.evalTransform(layer, comp, compTime, env);
    return localMatrixFromValues(tr.anchor, tr.position, tr.scale, tr.rotation, tr.rotationX, tr.rotationY);
  }
  parentMatrix(layer, comp, compTime, env, stack = []) {
    if (!layer.parentId) return ID4;
    if (stack.includes(layer.id)) return ID4;
    const comp2 = comp || this.compOf(layer);
    const parent = comp2 ? comp2.layers.find(l => l.id === layer.parentId) : null;
    if (!parent) return ID4;
    return this.worldMatrix(parent, comp2, compTime, env, stack.concat(layer.id));
  }
  worldMatrix(layer, comp, compTime, env, stack = []) {
    if (!layer) return ID4;
    const comp2 = comp || this.compOf(layer);
    const key = (comp2 ? comp2.id : '?') + '|' + layer.id + '|' + compTime.toFixed(4);
    const hit = this._matCache.get(key);
    if (hit && !stack.length) return hit;
    const local = this.localMatrix(layer, comp2, compTime, env);
    let m = local;
    if (layer.parentId && !stack.includes(layer.id)) {
      const parent = comp2 ? comp2.layers.find(l => l.id === layer.parentId) : null;
      if (parent) m = mat4Multiply(this.worldMatrix(parent, comp2, compTime, env, stack.concat(layer.id)), local);
    }
    if (!stack.length) lruSet(this._matCache, key, m, 3000);
    return m;
  }

  // ---- 文字 ----
  evalTextConfig(layer, comp, compTime, env) {
    const lt = this.localTimeOf(layer, compTime);
    const cfg = layer.text;
    const ev = (p) => this.evalProp(p, layer, comp, lt, env);
    const fontSize = ev(cfg.fontSize);
    const lineHeight = ev(cfg.lineHeight);
    const tracking = ev(cfg.tracking);
    const font = this.getFont();
    const lkey = [cfg.content, fontSize.toFixed(2), lineHeight.toFixed(3), tracking.toFixed(2), cfg.align].join('|');
    let layout = this._layoutCache.get(lkey);
    if (!layout) {
      layout = layoutText(font, cfg.content, { fontSize, lineHeight, tracking, align: cfg.align });
      lruSet(this._layoutCache, lkey, layout, 48);
    }
    const animators = (cfg.animators || []).filter(a => a && a.enabled !== false).map(a => ({
      enabled: true, range: a.range || 'char',
      start: ev(a.start), end: ev(a.end), offset: ev(a.offset), softness: ev(a.softness),
      position: ev(a.position), rotation: ev(a.rotation), scale: ev(a.scale), opacity: ev(a.opacity)
    }));
    const out = animators.length ? applyTextAnimators(layout, animators) : layout;
    const glyphs = out.glyphs || [];
    const contours = glyphs.flatMap(g => g.contours || []);
    const bounds = contours.length ? boundsOfContours(contours) : (out.bounds || { x: 0, y: 0, w: 0, h: 0 });
    return {
      layout: out, glyphs, contours, bounds,
      fill: { enabled: true, color: ev(cfg.fill) },
      stroke: { enabled: !!cfg.stroke?.enabled, color: cfg.stroke ? ev(cfg.stroke.color) : [1, 1, 1, 1], width: cfg.stroke ? ev(cfg.stroke.width) : 0 },
      extrude: cfg.extrude, material: cfg.material, deform: cfg.deform
    };
  }

  // ---- 形状 ----
  evalShapeItemContours(item, env) {
    if (!item || item.enabled === false) return [];
    if (item.type === 'rect') {
      const size = env.ev(item.size), pos = env.ev(item.position), r = env.ev(item.roundness), rot = env.ev(item.rotation);
      return [rectContour(size[0], size[1], r, pos[0], pos[1], rot)];
    }
    if (item.type === 'ellipse') {
      const size = env.ev(item.size), pos = env.ev(item.position), rot = env.ev(item.rotation);
      return [ellipseContour(size[0], size[1], pos[0], pos[1], rot)];
    }
    if (item.type === 'path') {
      const p = env.ev(item.path);
      return p && p.vertices && p.vertices.length ? [cloneContour(p)] : [];
    }
    return [];
  }

  evalShapePipeline(layer, comp, compTime, env) {
    const lt = this.localTimeOf(layer, compTime);
    const sp = layer.shape;
    const evFn = (p) => this.evalProp(p, layer, comp, lt, env);
    const envItems = { ev: evFn };
    const items = sp.items || [];
    const itemMap = new Map();
    for (const it of items) itemMap.set(it.id, this.evalShapeItemContours(it, envItems));
    const ops = (sp.ops || []).filter(o => o && o.enabled !== false);
    const operandIds = new Set();
    for (const op of ops) {
      if (op.type === 'boolean' && op.itemId) operandIds.add(op.itemId);
      if (op.type === 'morph') { if (op.fromItemId) operandIds.add(op.fromItemId); if (op.toItemId) operandIds.add(op.toItemId); }
    }
    let contours = [];
    if (sp.source && sp.source.layerId) {
      const src = comp.layers.find(l => l.id === sp.source.layerId);
      if (src) contours = cloneContours(this.evalLayerContours(src, comp, compTime, env).contours || []);
    }
    for (const it of items) {
      if (it.enabled === false) continue;
      if (operandIds.has(it.id)) continue;
      contours.push(...(itemMap.get(it.id) || []));
    }
    for (const op of ops) {
      if (op.type === 'trim') {
        contours = applyTrim(contours, evFn(op.start) / 100, evFn(op.end) / 100, evFn(op.offset) / 100);
      } else if (op.type === 'repeater') {
        contours = applyRepeater(contours, {
          copies: evFn(op.copies), position: evFn(op.position), rotation: evFn(op.rotation),
          scale: evFn(op.scale), anchor: evFn(op.anchor)
        });
      } else if (op.type === 'boolean') {
        const b = itemMap.get(op.itemId) || [];
        if (b.length || contours.length) contours = booleanContours(contours, b, op.op || 'union');
      } else if (op.type === 'morph') {
        const A = itemMap.get(op.fromItemId) || [];
        const B = itemMap.get(op.toItemId) || [];
        if (A.length || B.length) contours = morphContours(A, B, evFn(op.t));
      }
    }
    const st = sp.style || {};
    const style = {
      fill: { enabled: st.fill ? st.fill.enabled !== false : true, color: st.fill ? evFn(st.fill.color) : [0.9, 0.6, 0.25, 1] },
      stroke: { enabled: !!(st.stroke && st.stroke.enabled), color: st.stroke ? evFn(st.stroke.color) : [1, 1, 1, 1], width: st.stroke ? evFn(st.stroke.width) : 0 }
    };
    return { contours, style, items: itemMap, bounds: contours.length ? boundsOfContours(contours) : { x: 0, y: 0, w: 0, h: 0 } };
  }

  evalLayerContours(layer, comp, compTime, env, depth = 0) {
    if (!layer || depth > 8) return { contours: [], glyphs: null };
    if (layer.type === 'text') {
      const r = this.evalTextConfig(layer, comp, compTime, env);
      return { contours: r.contours, glyphs: r.glyphs, bounds: r.bounds };
    }
    if (layer.type === 'shape') {
      if (layer.shape?.source?.layerId) {
        const src = comp.layers.find(l => l.id === layer.shape.source.layerId);
        if (src) {
          const r = this.evalShapePipeline(layer, comp, compTime, env);
          return { contours: r.contours, glyphs: null, bounds: r.bounds };
        }
      }
      const r = this.evalShapePipeline(layer, comp, compTime, env);
      return { contours: r.contours, glyphs: null, bounds: r.bounds };
    }
    if (layer.type === 'solid3d') {
      const m = this.evalMeshLayer(layer, comp, compTime, env);
      return { contours: m && m.contours ? m.contours : [], glyphs: null };
    }
    return { contours: [], glyphs: null };
  }

  // ---- 遮罩 ----
  evalMaskContours(mask, layer, comp, compTime, env) {
    const lt = this.localTimeOf(layer, compTime);
    const ev = (p) => this.evalProp(p, layer, comp, lt, env);
    if (mask.shape === 'rect') {
      const size = ev(mask.size), pos = ev(mask.position), r = ev(mask.roundness), rot = ev(mask.rotation);
      return [rectContour(size[0], size[1], r, pos[0], pos[1], rot)];
    }
    if (mask.shape === 'ellipse') {
      const size = ev(mask.size), pos = ev(mask.position), rot = ev(mask.rotation);
      return [ellipseContour(size[0], size[1], pos[0], pos[1], rot)];
    }
    const p = ev(mask.path);
    return p && p.vertices && p.vertices.length ? [cloneContour(p)] : [];
  }

  // ---- 场 ----
  fieldFor(layer, comp, compTime, env) {
    if (!layer || layer.type !== 'field') return null;
    const key = 'F|' + layer.id + '|' + compTime.toFixed(4);
    if (this._fieldCache.has(key)) return this._fieldCache.get(key);
    const f = resolveField(comp, layer, compTime, env || this.env());
    lruSet(this._fieldCache, key, f, 256);
    return f;
  }
  activeFields(comp, compTime) {
    return comp.layers.filter(l => l.type === 'field' && this.layerActive(l, compTime));
  }
  sampleFields(comp, compTime, point, env, filter = 'particles') {
    const samples = [];
    for (const fl of this.activeFields(comp, compTime)) {
      const f = this.fieldFor(fl, comp, compTime, env);
      if (!f) continue;
      if (filter === 'particles' && !f.affectsParticles) continue;
      if (filter === 'geometry' && !f.affectsGeometry) continue;
      const v = sampleResolvedField(f, point);
      if (v[0] || v[1]) samples.push({ vec: v, blendMode: f.blendMode });
    }
    return combineFieldSamples(samples);
  }

  // ---- 节点图 ----
  nodeCtx(comp, compTime, env) {
    return {
      comp,
      getFont: () => this.getFont(),
      getLayerGeo: (layerId) => {
        const l = comp.layers.find(x => x.id === layerId);
        if (!l) return null;
        if (l.type === 'mesh') return null;
        const cs = this.evalLayerContours(l, comp, compTime, env).contours;
        if (!cs || !cs.length) return null;
        const mesh = flatMeshFromContours(cs);
        return { contours: cloneContours(cs), mesh, bounds: boundsOfContours(cs) };
      },
      resolveField: (fieldId) => {
        if (!fieldId) return null;
        const fl = comp.layers.find(x => x.id === fieldId && x.type === 'field');
        return fl ? this.fieldFor(fl, comp, compTime, env) : null;
      }
    };
  }
  evalNodeOutput(comp, nodeId, compTime, env) {
    if (!nodeId) return null;
    try {
      if (!comp.nodeGraph) ensureNodeGraph(comp);
      return evalNodeGeo(comp, nodeId, this.nodeCtx(comp, compTime, env));
    } catch (e) {
      return null;
    }
  }

  // ---- 三维实体 ----
  evalDeformPins(layer, comp, lt, env) {
    const d = layer.deform;
    if (!d) return { pins: [], bend: 0, twist: 0, fieldDeform: null };
    const ev = (p) => this.evalProp(p, layer, comp, lt, env);
    const pins = (d.pins || []).filter(p => p && (p.enabled === undefined || p.enabled)).map(p => ({
      enabled: true,
      position: ev(p.position), rotation: ev(p.rotation), scale: ev(p.scale), radius: ev(p.radius)
    }));
    return {
      pins,
      bend: d.bend ? ev(d.bend) : 0,
      twist: d.twist ? ev(d.twist) : 0,
      fieldDeform: d.fieldDeform || null
    };
  }

  makeFieldFn(layer, comp, compTime, env, world, pinsInfo) {
    const fd = pinsInfo.fieldDeform;
    if (!fd) return null;
    const lt = this.localTimeOf(layer, compTime);
    const strength = this.evalProp(fd.strength, layer, comp, lt, env);
    if (Math.abs(strength) < 1e-6) return null;
    const fieldLayer = fd.fieldLayerId ? comp.layers.find(l => l.id === fd.fieldLayerId && l.type === 'field') : null;
    const inv = mat4Invert(world);
    const k = 0.12 * strength / 100;
    return (p) => {
      const w = transformPoint(world, p);
      let vec;
      if (fieldLayer) {
        const f = this.fieldFor(fieldLayer, comp, compTime, env);
        if (!f) return null;
        vec = sampleResolvedField(f, [w[0], w[1]]);
      } else {
        vec = this.sampleFields(comp, compTime, [w[0], w[1]], env, 'geometry');
      }
      if (!vec || (!vec[0] && !vec[1])) return null;
      const l0 = transformPoint(inv, w);
      const l1 = transformPoint(inv, [w[0] + vec[0] * k, w[1] + vec[1] * k, w[2]]);
      return [l1[0] - l0[0], l1[1] - l0[1], l1[2] - l0[2]];
    };
  }

  // 返回图层在 compTime 的局部网格与材质信息；非三维实体返回 null
  evalMeshLayer(layer, comp, compTime, env, opts = {}) {
    if (!layer || !this.layerActive(layer, compTime)) return null;
    const lt = this.localTimeOf(layer, compTime);
    const key = (comp.id || 'c') + '|' + layer.id + '|' + compTime.toFixed(4) + '|' + this.rev;
    if (!opts.noCache && this._meshCache.has(key)) return this._meshCache.get(key);
    const ev = (p) => this.evalProp(p, layer, comp, lt, env);
    let mesh = null, contours = null, material = layer.material, deformCfg = layer.deform;
    if (layer.type === 'shape' && layer.extrude?.enabled) {
      const sp = this.evalShapePipeline(layer, comp, compTime, env);
      contours = sp.contours;
      if (!contours.length) { lruSet(this._meshCache, key, null, 120); return null; }
      const ex = layer.extrude;
      mesh = extrudeContours(contours, ev(ex.depth), ev(ex.bevel), ev(ex.bevelSize));
    } else if (layer.type === 'text' && layer.text?.extrude?.enabled) {
      const tc = this.evalTextConfig(layer, comp, compTime, env);
      contours = tc.contours;
      if (!contours.length) { lruSet(this._meshCache, key, null, 120); return null; }
      const ex = layer.text.extrude;
      mesh = extrudeContours(contours, ev(ex.depth), ev(ex.bevel), ev(ex.bevelSize));
      material = layer.text.material;
      deformCfg = layer.text.deform;
    } else if (layer.type === 'solid3d' && layer.threeD !== false) {
      const src = layer.source || {};
      if (src.kind === 'node') {
        const geo = this.evalNodeOutput(comp, src.nodeId, compTime, env);
        if (!geo || !geo.mesh) { lruSet(this._meshCache, key, null, 120); return null; }
        mesh = geo.mesh;
        contours = geo.contours || null;
      } else if (src.kind === 'box') {
        mesh = boxMesh(200, 200, 200);
      } else if (src.kind === 'cylinder') {
        mesh = cylinderMesh(70, 200, 28, 'y');
      } else {
        // shape / text 来源图层
        const srcLayer = src.layerId ? comp.layers.find(l => l.id === src.layerId) : null;
        if (!srcLayer) { lruSet(this._meshCache, key, null, 120); return null; }
        contours = cloneContours(this.evalLayerContours(srcLayer, comp, compTime, env).contours || []);
        if (!contours.length) { lruSet(this._meshCache, key, null, 120); return null; }
        const ex = layer.extrude;
        const depth = ev(ex.depth);
        if (depth > 0.05) mesh = extrudeContours(contours, depth, ev(ex.bevel), ev(ex.bevelSize));
        else mesh = flatMeshFromContours(contours);
      }
    } else {
      lruSet(this._meshCache, key, null, 120);
      return null;
    }
    if (!mesh || !mesh.positions.length) { lruSet(this._meshCache, key, null, 120); return null; }
    const world = this.worldMatrix(layer, comp, compTime, env);
    const ext = layer.type === 'solid3d' ? layer.extrude : (layer.type === 'text' ? layer.text.extrude : layer.extrude);
    const mat = material || layer.material || layer.text?.material;
    const evMat = this.evalMaterial(mat, layer, comp, lt, env);
    let defInfo = this.evalDeformPins(layer, comp, lt, env);
    // solid3d 与 shape/text 使用图层上的 deform 配置
    if ((layer.type === 'shape') && layer.deform) defInfo = this.evalDeformPins(layer, comp, lt, env);
    let finalMesh = mesh;
    const fd = defInfo.fieldDeform;
    const needField = !!(fd && Math.abs(ev(fd.strength)) > 1e-4 && (fd.fieldLayerId || hasFieldWork(this, layer, comp, compTime, env, fd)));
    if (defInfo.pins.length || Math.abs(defInfo.bend) > 1e-4 || Math.abs(defInfo.twist) > 1e-4 || needField) {
      const fieldFn = needField ? this.makeFieldFn(layer, comp, compTime, env, world, defInfo) : null;
      finalMesh = deformMesh(mesh, {
        pins: defInfo.pins, bendDeg: defInfo.bend, twistDeg: defInfo.twist, fieldFn
      });
    }
    const trOp = ev(layer.transform.opacity);
    const result = {
      layer, mesh: finalMesh, contours, material: evMat,
      world, opacity: clamp((trOp / 100) * (evMat.opacity / 100), 0, 1),
      castShadow: layer.castShadow !== false, receiveShadow: layer.receiveShadow !== false,
      threeD: true, bounds: finalMesh.bounds
    };
    lruSet(this._meshCache, key, result, 120);
    return result;
  }

  evalMaterial(mat, layer, comp, lt, env) {
    if (!mat) return { baseColor: [0.7, 0.72, 0.76, 1], metalness: 0.8, roughness: 0.35, emission: [1, 0.4, 0.1, 1], emissionStrength: 0, opacity: 100 };
    const ev = (p, d) => p ? this.evalProp(p, layer, comp, lt, env) : d;
    return {
      baseColor: ev(mat.baseColor, [0.7, 0.72, 0.76, 1]),
      metalness: clamp(ev(mat.metalness, 0.8), 0, 1),
      roughness: clamp(ev(mat.roughness, 0.35), 0.02, 1),
      emission: ev(mat.emission, [1, 0.4, 0.1, 1]),
      emissionStrength: Math.max(0, ev(mat.emissionStrength, 0)),
      opacity: clamp(ev(mat.opacity, 100), 0, 100)
    };
  }

  meshToWorld(mesh, world) {
    const n = mesh.positions.length;
    const pos = new Float32Array(n);
    for (let i = 0; i < n; i += 3) {
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      pos[i] = world[0] * x + world[4] * y + world[8] * z + world[12];
      pos[i + 1] = world[1] * x + world[5] * y + world[9] * z + world[13];
      pos[i + 2] = world[2] * x + world[6] * y + world[10] * z + world[14];
    }
    return { positions: pos, indices: mesh.indices, normals: mesh.normals, bounds: computeBounds(pos) };
  }

  getMeshWorld(layerId, compTime, compHint, env) {
    // 查找所在合成
    let comp = compHint;
    let layer = comp ? comp.layers.find(l => l.id === layerId) : null;
    if (!layer) {
      for (const c of this.project.comps) {
        const l = c.layers.find(x => x.id === layerId);
        if (l) { layer = l; comp = c; break; }
      }
    }
    if (!layer || !comp) return null;
    const key = (comp.id || 'c') + '|' + layerId + '|' + compTime.toFixed(4) + '|' + this.rev;
    if (this._meshWorldCache.has(key)) return this._meshWorldCache.get(key);
    const ev = env || this.env();
    const info = this.evalMeshLayer(layer, comp, compTime, ev);
    let out = null;
    if (info) out = this.meshToWorld(info.mesh, info.world);
    lruSet(this._meshWorldCache, key, out, 96);
    return out;
  }

  getNodeMeshWorld(comp, nodeId, compTime, env) {
    const geo = this.evalNodeOutput(comp, nodeId, compTime, env || this.env());
    return geo && geo.mesh ? geo.mesh : null;
  }

  // ---- 粒子 ----
  evalParticles(layer, comp, compTime, env) {
    if (!layer || layer.type !== 'particles' || !this.layerActive(layer, compTime)) return null;
    const lt = this.localTimeOf(layer, compTime);
    const key = (comp.id || 'c') + '|' + layer.id + '|' + compTime.toFixed(4) + '|' + this.rev;
    if (this._particleCache.has(key)) return this._particleCache.get(key);
    const simEnv = createEvalEnv();
    const hostEval = env || simEnv;
    const fieldResolved = new Map();
    const getFieldsAt = (ct) => {
      const k = ct.toFixed(4);
      let list = fieldResolved.get(k);
      if (!list) {
        list = [];
        for (const fl of comp.layers) {
          if (fl.type !== 'field' || fl.visible === false) continue;
          if (ct < fl.inPoint - 1e-6 || ct > fl.outPoint + 1e-6) continue;
          const f = resolveField(comp, fl, ct, simEnv);
          if (f && f.affectsParticles) list.push(f);
        }
        fieldResolved.set(k, list);
      }
      return list;
    };
    const sampleFieldsAtTime = (ct, pt) => {
      const samples = [];
      for (const f of getFieldsAt(ct)) {
        const v = sampleResolvedField(f, pt);
        if (v[0] || v[1]) samples.push({ vec: v, blendMode: f.blendMode });
      }
      return combineFieldSamples(samples);
    };
    const sampleFieldLayer = (fieldId, ct, pt) => {
      const fl = comp.layers.find(l => l.id === fieldId && l.type === 'field');
      if (!fl) return [0, 0];
      const f = resolveField(comp, fl, ct, simEnv);
      return f ? sampleResolvedField(f, [pt[0], pt[1]]) : [0, 0];
    };
    const host = {
      ev: (prop, ts) => evaluateProperty(prop, layer, comp, ts, simEnv),
      getWorldMatrix: (l, t) => {
        if (typeof l === 'string') {
          const ll = comp.layers.find(x => x.id === l);
          return ll ? this.worldMatrix(ll, comp, t, simEnv) : ID4;
        }
        return this.worldMatrix(l, comp, t + (l.startTime || 0), simEnv);
      },
      getMeshWorld: (lid, ct) => this.getMeshWorld(lid, ct, comp, env),
      getNodeMeshWorld: (nid2, ct) => this.getNodeMeshWorld(comp, nid2, ct, env),
      sampleFieldsAll: sampleFieldsAtTime,
      sampleFieldLayer,
      getSignature: () => this.particleSignature(layer, comp)
    };
    let sim;
    try {
      sim = simulateParticles(layer, lt, host);
    } catch (e) {
      sim = { particles: [], time: lt, step: 0, error: e.message };
    }
    const out = { sim, particles: sim.particles || [], localTime: lt, cfg: layer.particles };
    lruSet(this._particleCache, key, out, 24);
    return out;
  }

  particleSignature(layer, comp) {
    const fields = comp.layers.filter(l => l.type === 'field').map(l => ({ id: l.id, f: l.field, tr: l.transform, ip: l.inPoint, op: l.outPoint, v: l.visible }));
    const geos = comp.layers.filter(l => ['solid3d', 'shape', 'text'].includes(l.type)).map(l => ({
      id: l.id, tr: l.transform, de: l.deform, ex: l.extrude || l.text?.extrude, sh: l.shape ? { items: l.shape.items, ops: l.shape.ops, source: l.shape.source } : null,
      tx: l.text ? { c: l.text.content, fs: l.text.fontSize, lh: l.text.lineHeight, tr: l.text.tracking, al: l.text.align, an: l.text.animators } : null,
      src: l.source, ng: l.type === 'solid3d' ? comp.nodeGraph : null
    }));
    return this.rev + '|' + JSON.stringify(layer.particles) + '|' + JSON.stringify(fields) + '|' + JSON.stringify(geos);
  }

  // ---- 摄像机 / 灯光 ----
  evalCamera(comp, compTime, env) {
    const w = comp.width, h = comp.height;
    let layer = null;
    if (comp.activeCameraId) layer = comp.layers.find(l => l.id === comp.activeCameraId && l.type === 'camera' && l.visible !== false) || null;
    if (!layer) layer = comp.layers.find(l => l.type === 'camera' && l.visible !== false) || null;
    let eye = [w / 2, h / 2, -1500], target = [w / 2, h / 2, 0], fovDeg = 45, focus = 1500, aperture = 0;
    if (layer) {
      const lt = this.localTimeOf(layer, compTime);
      const world = this.worldMatrix(layer, comp, compTime, env);
      eye = [world[12], world[13], world[14]];
      const ev = (p) => this.evalProp(p, layer, comp, lt, env);
      let tgt = ev(layer.camera.target);
      if (layer.parentId) {
        const pm = this.parentMatrix(layer, comp, compTime, env);
        tgt = transformPoint(pm, tgt);
      }
      target = tgt;
      fovDeg = clamp(ev(layer.camera.zoom), 5, 150);
      focus = ev(layer.camera.focusDistance);
      aperture = ev(layer.camera.aperture);
    }
    const aspect = w / Math.max(1, h);
    const near = 10, far = 60000;
    const view = mat4LookAt(eye, target, [0, -1, 0]);
    const proj = mat4Perspective(fovDeg * DEG, aspect, near, far);
    const viewProj = mat4Multiply(proj, view);
    const right = [view[0], view[4], view[8]];
    const up = [view[1], view[5], view[9]];
    const forward = [-view[2], -view[6], -view[10]];
    const focalPx = (h / 2) / Math.tan((fovDeg * DEG) / 2);
    return { layer, eye, target, fovDeg, fovRad: fovDeg * DEG, focus, aperture, near, far, view, proj, viewProj, right, up, forward, focalPx, aspect };
  }

  evalLights(comp, compTime, env) {
    const out = [];
    for (const layer of comp.layers) {
      if (layer.type !== 'light' || !this.layerActive(layer, compTime)) continue;
      const lt = this.localTimeOf(layer, compTime);
      const world = this.worldMatrix(layer, comp, compTime, env);
      const pos = [world[12], world[13], world[14]];
      const ev = (p) => this.evalProp(p, layer, comp, lt, env);
      let target = ev(layer.light.target);
      if (layer.parentId) target = transformPoint(this.parentMatrix(layer, comp, compTime, env), target);
      const dir = normalize3(sub3(target, pos));
      out.push({
        layerId: layer.id, name: layer.name,
        type: layer.light.lightType === 'directional' ? 'directional' : 'point',
        pos, target, dir,
        color: ev(layer.light.color),
        intensity: Math.max(0, ev(layer.light.intensity)),
        castShadow: !!layer.light.castShadow,
        softness: ev(layer.light.shadowSoftness)
      });
    }
    return out;
  }

  // ---- 局部包围盒（用于选择框、覆盖层、命中测试） ----
  localBounds(layer, comp, compTime, env) {
    if (!layer) return null;
    if (layer.type === 'shape') {
      if (layer.extrude?.enabled) {
        const m = this.evalMeshLayer(layer, comp, compTime, env);
        if (m) return { x: m.bounds.x, y: m.bounds.y, w: m.bounds.w, h: m.bounds.h };
      }
      const sp = this.evalShapePipeline(layer, comp, compTime, env);
      return sp.bounds;
    }
    if (layer.type === 'text') {
      if (layer.text?.extrude?.enabled) {
        const m = this.evalMeshLayer(layer, comp, compTime, env);
        if (m) return { x: m.bounds.x, y: m.bounds.y, w: m.bounds.w, h: m.bounds.h };
      }
      const tc = this.evalTextConfig(layer, comp, compTime, env);
      return tc.bounds;
    }
    if (layer.type === 'solid3d') {
      const m = this.evalMeshLayer(layer, comp, compTime, env);
      if (m) return { x: m.bounds.x, y: m.bounds.y, w: m.bounds.w, h: m.bounds.h };
      return { x: -60, y: -60, w: 120, h: 120 };
    }
    if (layer.type === 'precomp') {
      const src = this.project.comps.find(c => c.id === layer.source?.compId);
      if (src) return { x: 0, y: 0, w: src.width, h: src.height };
      return { x: -100, y: -100, w: 200, h: 200 };
    }
    if (layer.type === 'particles') {
      const p = this.evalParticles(layer, comp, compTime, env);
      const world = this.worldMatrix(layer, comp, compTime, env);
      const inv = mat4Invert(world);
      const pts = p && p.particles ? p.particles : [];
      if (!pts.length) return { x: -60, y: -60, w: 120, h: 120 };
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of pts) {
        const lp = transformPoint(inv, q.pos);
        const r = Math.max(q.radius || 2, 2);
        x0 = Math.min(x0, lp[0] - r); y0 = Math.min(y0, lp[1] - r);
        x1 = Math.max(x1, lp[0] + r); y1 = Math.max(y1, lp[1] + r);
      }
      return { x: x0, y: y0, w: Math.max(10, x1 - x0), h: Math.max(10, y1 - y0) };
    }
    if (layer.type === 'field') {
      const lt = this.localTimeOf(layer, compTime);
      const r = Math.abs(this.evalProp(layer.field.radius, layer, comp, lt, env));
      return { x: -r, y: -r, w: 2 * r, h: 2 * r };
    }
    return { x: -36, y: -36, w: 72, h: 72 };
  }

  maskBounds(layer, comp, compTime, env) {
    if (!layer.masks || !layer.masks.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const m of layer.masks) {
      if (!m.enabled) continue;
      const cs = this.evalMaskContours(m, layer, comp, compTime, env);
      if (!cs.length) continue;
      const b = boundsOfContours(cs);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    if (!isFinite(x0)) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // 预合成内部时间映射
  precompTime(layer, comp, compTime, env) {
    const lt = this.localTimeOf(layer, compTime);
    if (layer.timeRemapEnabled) {
      const v = this.evalProp(layer.timeRemap, layer, comp, lt, env);
      return typeof v === 'number' ? v : lt;
    }
    return lt;
  }
}

function hasFieldWork(host, layer, comp, compTime, env, fd) {
  if (!fd) return false;
  if (fd.fieldLayerId) return true;
  // 没有指定场图层时：存在任意作用于几何的场才启用
  return host.activeFields(comp, compTime).some(fl => {
    const f = host.fieldFor(fl, comp, compTime, env);
    return f && f.affectsGeometry;
  });
}

// ---------------- 编辑操作：父级 / 预合成 ----------------

// 设定、更换或解除父级，并在 compTime 处保留当前画面
export function reparentLayer(project, comp, layerId, newParentId, compTime, host) {
  host = host || new SceneHost(project);
  const layer = comp.layers.find(l => l.id === layerId);
  if (!layer || layerId === newParentId) return false;
  if (newParentId) {
    // 防止父级环
    let p = newParentId, guard = 0;
    while (p && guard++ < 100) {
      if (p === layerId) return false;
      const pl = comp.layers.find(l => l.id === p);
      p = pl ? pl.parentId : null;
    }
  }
  const env = createEvalEnv();
  const W = host.worldMatrix(layer, comp, compTime, env);
  const P = newParentId ? host.worldMatrix(comp.layers.find(l => l.id === newParentId), comp, compTime, env) : ID4;
  const L = mat4Multiply(mat4Invert(P), W);
  const dec = decomposeMatrix(L);
  // 保留锚点不变，写入本地变换（动画属性写入当前时刻关键帧）
  const lt = host.localTimeOf(layer, compTime);
  const t = layer.transform;
  const write = (prop, v) => {
    const cur = host.evalProp(prop, layer, comp, lt, env);
    const val = coerce(prop.type, v);
    const same = Array.isArray(cur)
      ? (Array.isArray(val) && cur.every((x, i) => Math.abs(x - (val[i] ?? 0)) < 1e-3))
      : Math.abs(cur - val) < 1e-3;
    if (same) return;
    setKeyInline(prop, lt, val);
  };
  write(t.position, dec.position);
  write(t.scale, dec.scale);
  write(t.rotation, dec.rotation);
  write(t.rotationX, dec.rotationX);
  write(t.rotationY, dec.rotationY);
  layer.parentId = newParentId || null;
  host.invalidate();
  return true;
}

function coerce(type, v) {
  if (type === 'vec3') return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
  if (type === 'vec2') return [v[0] ?? 0, v[1] ?? 0];
  return Number(v) || 0;
}
function setKeyInline(prop, t, v) {
  if (prop.keyframes && prop.keyframes.length) {
    const eps = 1e-4;
    let idx = prop.keyframes.findIndex(k => Math.abs(k.t - t) <= eps);
    if (idx >= 0) { prop.keyframes[idx].value = coerce(prop.type, v); return; }
    const kf = { t, value: coerce(prop.type, v), interpOut: 'linear', interpIn: 'linear', easeOut: [0.333, 0], easeIn: [0.667, 1], spatialOut: { type: 'linear', offset: prop.type === 'vec3' ? [0, 0, 0] : [0, 0] }, spatialIn: { type: 'linear', offset: prop.type === 'vec3' ? [0, 0, 0] : [0, 0] } };
    prop.keyframes.push(kf);
    prop.keyframes.sort((a, b) => a.t - b.t);
  } else {
    prop.value = coerce(prop.type, v);
  }
}

// 原位预合成：前后各时刻画面保持一致（外部父级以克隆方式带入子合成）
export function precomposeLayers(project, comp, layerIds, name, compTime = 0, host) {
  host = host || new SceneHost(project);
  const ids = new Set(layerIds);
  const selected = comp.layers.filter(l => ids.has(l.id));
  if (!selected.length) return null;
  const sub = addComp(project, {
    name: name || ('预合成 ' + (project.comps.length)),
    width: comp.width, height: comp.height, fps: comp.fps,
    duration: comp.duration, workArea: { ...(comp.workArea || { start: 0, end: comp.duration }) },
    bgColor: comp.bgColor
  });
  sub.layers = [];
  // 找到选中图层的插入点
  const topIndex = Math.min(...selected.map(l => comp.layers.indexOf(l)));
  // 外部父级克隆
  const parentClones = new Map();
  const cloneParentChain = (pid, stack = []) => {
    if (!pid || ids.has(pid) || stack.includes(pid)) return pid && ids.has(pid) ? pid : null;
    if (parentClones.has(pid)) return parentClones.get(pid);
    const orig = comp.layers.find(l => l.id === pid);
    if (!orig) return null;
    const clone = deepCloneSafe(orig);
    clone.id = nid(project, 'l');
    remapPropIds(clone);
    // 先处理其父级
    clone.parentId = orig.parentId ? cloneParentChain(orig.parentId, stack.concat(pid)) : null;
    parentClones.set(pid, clone.id);
    sub.layers.push(clone);
    return clone.id;
  };
  // 保持原有上下顺序
  const moved = [];
  for (const l of [...comp.layers].reverse()) { // 从底层到顶层
    if (!ids.has(l.id)) continue;
    const copy = l; // 原对象移动
    if (copy.parentId && !ids.has(copy.parentId)) copy.parentId = cloneParentChain(copy.parentId);
    moved.push(copy);
  }
  // 外部父级克隆放到子合成最底层
  for (const pc of parentClones.values()) {
    const clone = sub.layers.find(l => l.id === pc);
    if (clone) { sub.layers = sub.layers.filter(x => x !== clone); sub.layers.unshift(clone); }
  }
  sub.layers.unshift(...moved);
  comp.layers = comp.layers.filter(l => !ids.has(l.id));
  // 创建预合成图层
  const srcCenter = [sub.width / 2, sub.height / 2, 0];
  const dstCenter = [comp.width / 2, comp.height / 2, 0];
  const pcLayer = createLayer(project, comp, 'precomp', {
    name: name || sub.name, compId: sub.id,
    transform: { position: dstCenter, anchor: srcCenter }
  });
  pcLayer.inPoint = 0; pcLayer.outPoint = comp.duration;
  Object.defineProperty(pcLayer, '_comp', { value: comp, enumerable: false, writable: true, configurable: true });
  comp.layers.splice(Math.max(0, topIndex), 0, pcLayer);
  host.invalidate();
  return { comp: sub, layer: pcLayer };
}

function deepCloneSafe(obj) {
  return JSON.parse(JSON.stringify(obj, (k, v) => (typeof k === 'string' && k.startsWith('_')) || typeof v === 'function' ? undefined : v));
}
function remapPropIds(obj) {
  let seq = 900000 + Math.floor(Math.random() * 100000);
  walkProps(obj, (p) => { p.id = 'p' + (seq++); });
}

export { duplicateLayer };