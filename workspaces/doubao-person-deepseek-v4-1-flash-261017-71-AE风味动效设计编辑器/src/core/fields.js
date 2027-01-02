// 空间场：距离衰减、旋涡、噪声；可多场混合；同时驱动几何顶点与粒子

import { makeProp } from './property.js';
import { evaluateProperty, createEvalEnv } from './expression.js';
import { clamp, noise1, hash1, TAU } from './util.js';

export const FIELD_TYPE_NAMES = { falloff: '距离衰减', vortex: '旋涡', noise: '噪声' };

export function createFieldConfig(project) {
  const mk = (key, label, prop) => { prop.key = key; prop.label = label; return prop; };
  return {
    fieldType: 'falloff', // falloff | vortex | noise
    radius: mk('fieldRadius', '影响半径', makeProp('number', 420, { min: 1, max: 6000 })),
    strength: mk('fieldStrength', '场强度', makeProp('number', 220, { min: -6000, max: 6000 })),
    falloff: 'smooth', // smooth | linear | constant
    directionMode: 'radial', // radial | directional
    direction: mk('fieldDirection', '方向', makeProp('vec2', [0, -1])),
    frequency: mk('fieldFrequency', '噪声频率', makeProp('number', 1.4, { min: 0.05, max: 30 })),
    speed: mk('fieldSpeed', '噪声流速', makeProp('number', 0.7, { min: 0, max: 30 })),
    blendMode: 'add', // add | max | sub
    weight: mk('fieldWeight', '权重', makeProp('number', 1, { min: 0, max: 5 })),
    affectsGeometry: true,
    affectsParticles: true
  };
}

export function falloffCurve(kind, t) {
  t = clamp(t, 0, 1);
  if (kind === 'linear') return t;
  if (kind === 'constant') return 1;
  return t * t * (3 - 2 * t);
}

// 解析场配置，供重复采样（粒子模拟/顶点变形）使用
export function resolveField(comp, layer, compTime, env) {
  if (!layer || layer.type !== 'field') return null;
  const local = compTime - (layer.startTime || 0);
  const cfg = layer.field;
  const ev = (p) => evaluateProperty(p, layer, comp, local, env);
  const pos = ev(layer.transform.position);
  return {
    id: layer.id, name: layer.name,
    x: pos[0], y: pos[1], z: pos[2] || 0,
    type: cfg.fieldType || 'falloff',
    radius: Math.max(1e-3, ev(cfg.radius)),
    strength: ev(cfg.strength),
    falloff: cfg.falloff || 'smooth',
    directionMode: cfg.directionMode || 'radial',
    direction: ev(cfg.direction),
    frequency: ev(cfg.frequency),
    speed: ev(cfg.speed),
    blendMode: cfg.blendMode || 'add',
    weight: ev(cfg.weight),
    affectsGeometry: cfg.affectsGeometry !== false,
    affectsParticles: cfg.affectsParticles !== false,
    seed: Math.floor(hash1(parseInt(String(layer.id).replace(/\D/g, '')) || 7) * 100000),
    time: local
  };
}

export function sampleResolvedField(f, point) {
  const dx = point[0] - f.x, dy = point[1] - f.y;
  const d = Math.hypot(dx, dy);
  if (d > f.radius) return [0, 0];
  const att = falloffCurve(f.falloff, 1 - d / f.radius) * f.weight;
  if (f.type === 'vortex') {
    if (d < 1e-5) return [0, 0];
    // 切向（逆时针）
    return [(-dy / d) * f.strength * att, (dx / d) * f.strength * att];
  }
  if (f.type === 'noise') {
    const fx = point[0] * f.frequency * 0.01, fy = point[1] * f.frequency * 0.01;
    const tt = f.time * f.speed;
    const nx = noise1(f.seed + 11, fx + tt) * 0.7 + noise1(f.seed + 23, fy * 1.7 - tt) * 0.3;
    const ny = noise1(f.seed + 37, fy - tt * 0.8) * 0.7 + noise1(f.seed + 53, fx * 1.3 + tt * 0.6) * 0.3;
    return [nx * f.strength * att, ny * f.strength * att];
  }
  // falloff
  let dirx, diry;
  if (f.directionMode === 'directional') {
    const dl = Math.hypot(f.direction[0], f.direction[1]) || 1;
    dirx = f.direction[0] / dl; diry = f.direction[1] / dl;
  } else {
    if (d < 1e-5) return [0, 0];
    dirx = dx / d; diry = dy / d;
  }
  return [dirx * f.strength * att, diry * f.strength * att];
}

export function combineFieldSamples(samples) {
  // samples: [{vec:[x,y], blendMode}]，支持 add / max / sub 混合
  let tx = 0, ty = 0;
  for (const s of samples) {
    const [x, y] = s.vec;
    if (s.blendMode === 'max') {
      if (Math.hypot(x, y) > Math.hypot(tx, ty)) { tx = x; ty = y; }
    } else if (s.blendMode === 'sub') { tx -= x; ty -= y; }
    else { tx += x; ty += y; }
  }
  return [tx, ty];
}

// 对当前合成所有可见场在 point（合成世界坐标 x,y）处采样
export function sampleFieldsAt(comp, compTime, point, env, filter = 'particles') {
  const samples = [];
  for (const layer of comp.layers) {
    if (layer.type !== 'field' || layer.visible === false) continue;
    if (compTime < layer.inPoint || compTime > layer.outPoint) continue;
    const f = resolveField(comp, layer, compTime, env);
    if (!f) continue;
    if (filter === 'particles' && !f.affectsParticles) continue;
    if (filter === 'geometry' && !f.affectsGeometry) continue;
    const vec = sampleResolvedField(f, point);
    if (vec[0] || vec[1]) samples.push({ vec, blendMode: f.blendMode });
  }
  return combineFieldSamples(samples);
}

export function listFieldLayers(comp) { return comp.layers.filter(l => l.type === 'field'); }