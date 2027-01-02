// 图层类型元信息、参数清单与内联图标
import { walkProps, isProp } from '../core/project.js';

export const TYPE_META = {
  shape: { label: '形状', color: '#ffb454', short: '形' },
  text: { label: '文字', color: '#ff8a5c', short: '字' },
  null: { label: '空对象', color: '#8a94ab', short: '空' },
  adjustment: { label: '调整层', color: '#c792ea', short: '调' },
  precomp: { label: '预合成', color: '#6cc7ff', short: '合' },
  camera: { label: '摄像机', color: '#f2c14e', short: '机' },
  light: { label: '灯光', color: '#ffe08a', short: '光' },
  solid3d: { label: '三维几何', color: '#56d6a0', short: '体' },
  particles: { label: '粒子', color: '#ff8a70', short: '粒' },
  tone: { label: '音色', color: '#b58cff', short: '音' },
  field: { label: '场', color: '#5fd6cc', short: '场' }
};
export function typeMeta(type) { return TYPE_META[type] || { label: type, color: '#8a94ab', short: '?' }; }

const ICON_PATHS = {
  eye: '<path d="M1.5 8S4 3.6 8 3.6 14.5 8 14.5 8 12 12.4 8 12.4 1.5 8 1.5 8zm6.5 2.2A2.2 2.2 0 1 0 8 5.8a2.2 2.2 0 0 0 0 4.4z"/>',
  eyeOff: '<path d="M2.2 2.2l11.6 11.6-1.1 1.1L10.7 13c-.86.3-1.78.5-2.7.5C4 13.5 1.5 8 1.5 8c.66-1.24 1.63-2.4 2.8-3.35L1.1 3.3zM6.2 6.1a2.2 2.2 0 0 0 3 3.1zM8 3.6c4 0 6.5 4.4 6.5 4.4-.5.95-1.2 1.85-2.05 2.55l-1.4-1.4A5.3 5.3 0 0 0 5.8 5.2L4.7 4.1C5.7 3.75 6.8 3.6 8 3.6z"/>',
  lock: '<path d="M4 7V5a4 4 0 0 1 8 0v2h1v7H3V7zm1.6 0h4.8V5a2.4 2.4 0 0 0-4.8 0z"/>',
  unlock: '<path d="M4 7h8v7H4zM5.6 7V5a2.4 2.4 0 0 1 4.7-.7l-1.5.5A.9.9 0 0 0 7.2 5v2z"/>',
  trash: '<path d="M3 4h10l-.8 10H4.8zM6 2h4l.6 1.4H5.4zM6.3 6v6h1.2V6zm2.2 0v6h1.2V6z"/>',
  copy: '<path d="M5 2h7v9H5zM3 5h1.2v8H11v1.2H3z"/>',
  up: '<path d="M8 3l5 6H3z"/>',
  down: '<path d="M8 13 3 7h10z"/>',
  plus: '<path d="M7 2h2v5h5v2H9v5H7V9H2V7h5z"/>',
  x: '<path d="M3.3 2.2 8 6.9l4.7-4.7 1.1 1.1L9.1 8l4.7 4.7-1.1 1.1L8 9.1l-4.7 4.7-1.1-1.1L6.9 8 2.2 3.3z"/>',
  stop: '<path d="M8 1.5 10 4h4l-4 3 1.5 5L8 9.5 4.5 12 6 7 2 4h4z"/>',
  diamond: '<path d="M8 2.2 13.8 8 8 13.8 2.2 8z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  diamondFill: '<path d="M8 2.2 13.8 8 8 13.8 2.2 8z"/>',
  path: '<path d="M2 12 6 4l4 6 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="4" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="2" cy="12" r="1.3"/><circle cx="14" cy="6" r="1.3"/>',
  comp: '<path d="M2 3h12v10H2zM4 5v6h8V5zm1.5 4.5 1.8-2.6 1.6 2 1.1-1.2 1.5 1.8z"/>',
  folder: '<path d="M1.8 3.5h4.6l1.3 1.5h6.5v7.5H1.8z"/>',
  save: '<path d="M2.5 2h9l2 2v10h-11zM5 2v4h6V2zM5 9h6v4H5z"/>',
  warn: '<path d="M8 1.8 15 14H1zm-.8 4.2v4h1.6V6zm0 5v1.6h1.6V11z"/>',
  cursor: '<path d="M3 1.8 12.6 8 8.5 8.9 7 13.4z"/>',
  key: '<path d="M8 2.2 13.8 8 8 13.8 2.2 8z"/>'
};
export function svgIcon(name, size = 12) {
  const p = ICON_PATHS[name] || ICON_PATHS.diamond;
  return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" style="fill:currentColor">${p}</svg>`;
}

// 不参与参数列表的图层字段
const SKIP_LAYER_KEYS = new Set(['transform', 'id', 'type', 'name', 'visible', 'locked', 'solo', 'shy', 'inPoint', 'outPoint', 'startTime', 'parentId', 'blendMode', 'matte', 'threeD', 'motionBlur', 'castShadow', 'receiveShadow', 'masks', 'effects', 'layerGuide', 'nodeGraph']);
const NAME_MAP = {
  text: '文字', shape: '形状', extrude: '挤出', material: '材质', deform: '变形', pins: '图钉', masks: '蒙版', effects: '效果',
  fill: '填充', stroke: '描边', items: '形状项', ops: '操作', animators: '文字动画器', camera: '摄像机', light: '灯光',
  field: '场', particles: '粒子', emitters: '发射器', forces: '力', trails: '拖尾', collide: '碰撞', targets: '碰撞体', events: '事件',
  tone: '音色', params: '参数', timeRemap: '时间重映射', style: '样式', source: '来源', attractor: '吸引子', secondary: '次级发射', fields: '场驱动'
};
const TRANSFORM_KEYS = ['anchor', 'position', 'scale', 'rotation', 'rotationX', 'rotationY', 'opacity'];

// 图层内所有可动画参数（变换在前，其余按对象遍历）
export function layerPropList(layer) {
  const out = [];
  const seen = new Set();
  const push = (prop, label, group) => {
    if (!prop || !isProp(prop) || seen.has(prop.id)) return;
    seen.add(prop.id);
    out.push({ prop, label: prop.label || label || prop.key || '参数', group: group || '' });
  };
  if (layer && layer.transform) {
    for (const k of TRANSFORM_KEYS) push(layer.transform[k], layer.transform[k]?.label || k, '变换');
  }
  if (!layer) return out;
  const visit = (obj, path, depth, keyHint) => {
    if (!obj || depth > 6) return;
    if (isProp(obj)) { push(obj, obj.label || keyHint, path.slice(0, -1).join(' › ')); return; }
    if (typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      const base = NAME_MAP[keyHint] || keyHint || '';
      obj.forEach((it, i) => {
        if (isProp(it)) { push(it, it.label || `${base} ${i + 1}`, path.join(' › ')); return; }
        if (!it || typeof it !== 'object') return;
        const nm = it.name || `${base} ${i + 1}`;
        visit(it, path.concat(nm), depth + 1, keyHint);
      });
      return;
    }
    for (const k of Object.keys(obj)) {
      if (k.startsWith('_') || k === 'id') continue;
      if (depth === 0 && SKIP_LAYER_KEYS.has(k)) continue;
      const v = obj[k];
      if (isProp(v)) { push(v, v.label || k, path.join(' › ')); continue; }
      if (v && typeof v === 'object') {
        const nm = NAME_MAP[k] || k;
        visit(v, path.concat(nm), depth + 1, k);
      }
    }
  };
  visit(layer, [], 0, null);
  return out;
}

export function findLayerProp(layer, propId) {
  let found = null;
  walkProps(layer, (p) => { if (!found && p.id === propId) found = p; });
  return found;
}

export function collectAllKeyTimes(comp, host) {
  // 返回当前合成中所有图层属性的关键帧时间（合成时间，秒）
  const set = new Set();
  for (const layer of comp.layers || []) {
    const start = layer.startTime || 0;
    for (const item of layerPropList(layer)) {
      const kfs = item.prop.keyframes || [];
      for (const kf of item.prop.keyframes || []) set.add(Math.round((start + kf.t) * 1000) / 1000);
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function isVecProp(p) { return p && (p.type === 'vec2' || p.type === 'vec3' || p.type === 'color'); }
export function animatableProp(p) { return p && ['number', 'vec2', 'vec3', 'color', 'path'].includes(p.type); }