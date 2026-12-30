// 工程数据模型：合成、图层、属性、蒙版、效果、材质、变形、粒子与音色配置

import { makeProp, registerPropId, coerceValue, cloneValue } from './property.js';
import { createFieldConfig } from './fields.js';
import { deepClone, hexToRgb } from './util.js';

export const LAYER_TYPE_NAMES = {
  shape: '形状', text: '文字', null: '空对象', adjustment: '调整', precomp: '预合成',
  camera: '摄像机', light: '灯光', solid3d: '三维几何', particles: '粒子', tone: '音色', field: '场'
};
export const BLEND_MODE_NAMES = { normal: '正常', add: '相加', screen: '滤色', multiply: '正片叠底', overlay: '叠加' };

let _uid = 1;
export function uid(prefix = 'u') { return prefix + (_uid++) + '_' + Math.floor(Math.random() * 46656).toString(36); }

export function createProject() {
  return {
    version: 1,
    name: '未命名工程',
    comps: [],
    activeCompId: null,
    nextId: 1
  };
}

export function attachProject(project) {
  let maxId = project.nextId || 1;
  for (const comp of project.comps) {
    Object.defineProperty(comp, '_project', { value: project, enumerable: false, writable: true, configurable: true });
    if (!comp.workArea) comp.workArea = { start: 0, end: comp.duration };
    for (const layer of comp.layers) {
      Object.defineProperty(layer, '_comp', { value: comp, enumerable: false, writable: true, configurable: true });
      const m = /^l(\d+)$/.exec(layer.id || '');
      if (m) maxId = Math.max(maxId, parseInt(m[1], 10) + 1);
      walkProps(layer, (p) => registerPropId(p.id));
    }
  }
  project.nextId = Math.max(maxId, project.nextId || 1);
  if (!project.activeCompId && project.comps[0]) project.activeCompId = project.comps[0].id;
  return project;
}

export function nid(project, prefix = 'l') {
  let id;
  do { id = prefix + (project.nextId++); } while (findLayerById(project, id));
  return id;
}

export function walkProps(obj, cb, seen = new Set()) {
  if (!obj || typeof obj !== 'object' || seen.has(obj)) return;
  seen.add(obj);
  if (isProp(obj)) { cb(obj); return; }
  if (Array.isArray(obj)) { for (const it of obj) walkProps(it, cb, seen); return; }
  for (const k of Object.keys(obj)) {
    if (k.startsWith('_')) continue;
    walkProps(obj[k], cb, seen);
  }
}
export function isProp(o) {
  return o && typeof o === 'object' && typeof o.id === 'string' && /^p\d+$/.test(o.id) &&
    typeof o.type === 'string' && Array.isArray(o.keyframes) && 'value' in o && !Array.isArray(o);
}

export function createTransform(project, defaults = {}) {
  const d = defaults;
  return {
    anchor: makeProp('vec3', d.anchor ?? [0, 0, 0], { key: 'anchor', label: '锚点' }),
    position: makeProp('vec3', d.position ?? [960, 540, 0], { key: 'position', label: '位置', spatial: true }),
    scale: makeProp('vec3', d.scale ?? [100, 100, 100], { key: 'scale', label: '缩放' }),
    rotation: makeProp('number', d.rotation ?? 0, { key: 'rotation', label: '旋转', unit: '°' }),
    rotationX: makeProp('number', d.rotationX ?? 0, { key: 'rotationX', label: 'X 旋转', unit: '°' }),
    rotationY: makeProp('number', d.rotationY ?? 0, { key: 'rotationY', label: 'Y 旋转', unit: '°' }),
    opacity: makeProp('number', d.opacity ?? 100, { key: 'opacity', label: '不透明度', min: 0, max: 100, unit: '%' })
  };
}

export function createMaterial() {
  return {
    baseColor: makeProp('color', [0.72, 0.74, 0.78, 1], { key: 'baseColor', label: '基础色' }),
    metalness: makeProp('number', 0.85, { key: 'metalness', label: '金属度', min: 0, max: 1 }),
    roughness: makeProp('number', 0.32, { key: 'roughness', label: '粗糙度', min: 0.02, max: 1 }),
    emission: makeProp('color', [1, 0.36, 0.08, 1], { key: 'emission', label: '发光颜色' }),
    emissionStrength: makeProp('number', 0, { key: 'emissionStrength', label: '发光强度', min: 0, max: 20 }),
    opacity: makeProp('number', 100, { key: 'materialOpacity', label: '材质不透明度', min: 0, max: 100, unit: '%' })
  };
}

export function createExtrude() {
  return {
    enabled: false,
    depth: makeProp('number', 70, { key: 'depth', label: '挤出深度', min: 0, max: 600 }),
    bevel: makeProp('number', 6, { key: 'bevel', label: '倒角厚度', min: 0, max: 80 }),
    bevelSize: makeProp('number', 4, { key: 'bevelSize', label: '倒角尺寸', min: 0, max: 40 })
  };
}

export function createPin(name = '图钉 1') {
  return {
    id: uid('pin'), name, enabled: true,
    position: makeProp('vec2', [0, 0], { key: 'pinPosition', label: '图钉位置' }),
    rotation: makeProp('number', 0, { key: 'pinRotation', label: '旋转', unit: '°' }),
    scale: makeProp('number', 100, { key: 'pinScale', label: '缩放', unit: '%' }),
    radius: makeProp('number', 180, { key: 'pinRadius', label: '作用半径', min: 1, max: 5000 }),
    falloff: 'smooth'
  };
}

export function createDeform() {
  return {
    pins: [],
    bend: makeProp('number', 0, { key: 'bend', label: '弯曲', min: -360, max: 360, unit: '°' }),
    twist: makeProp('number', 0, { key: 'twist', label: '扭转', min: -720, max: 720, unit: '°' }),
    fieldDeform: {
      fieldLayerId: null,
      strength: makeProp('number', 0, { key: 'fieldStrength', label: '场驱动强度', min: -2000, max: 2000 }),
      axis: 'normal'
    }
  };
}

export function makeEffect(project, type) {
  const base = { id: nid(project, 'e'), type, enabled: true };
  const mk = (key, label, prop) => { prop.key = key; prop.label = label; return prop; };
  switch (type) {
    case 'blur':
      return { ...base, name: '高斯模糊', params: { radius: mk('radius', '模糊度', makeProp('number', 18, { min: 0, max: 400 })) } };
    case 'glow':
      return {
        ...base, name: '发光', params: {
          threshold: mk('threshold', '发光阈值', makeProp('number', 0.45, { min: 0, max: 1 })),
          radius: mk('radius', '发光半径', makeProp('number', 36, { min: 0, max: 400 })),
          intensity: mk('intensity', '发光强度', makeProp('number', 1.2, { min: 0, max: 10 })),
          color: mk('color', '发光染色', makeProp('color', [1, 1, 1, 1]))
        }
      };
    case 'shadow':
      return {
        ...base, name: '投影', params: {
          offset: mk('offset', '投影位移', makeProp('vec2', [16, 18])),
          softness: mk('softness', '柔和度', makeProp('number', 20, { min: 0, max: 300 })),
          opacity: mk('opacity', '投影不透明度', makeProp('number', 0.65, { min: 0, max: 1 })),
          color: mk('color', '投影颜色', makeProp('color', [0, 0, 0, 1]))
        }
      };
    case 'hsl':
      return {
        ...base, name: '色相/饱和度/亮度', params: {
          hue: mk('hue', '色相', makeProp('number', 0, { min: -180, max: 180, unit: '°' })),
          saturation: mk('saturation', '饱和度', makeProp('number', 0, { min: -100, max: 100 })),
          lightness: mk('lightness', '亮度', makeProp('number', 0, { min: -100, max: 100 }))
        }
      };
    case 'bloom':
      return {
        ...base, name: '辉光溢出', params: {
          threshold: mk('threshold', '阈值', makeProp('number', 0.7, { min: 0, max: 1 })),
          radius: mk('radius', '半径', makeProp('number', 60, { min: 0, max: 500 })),
          intensity: mk('intensity', '强度', makeProp('number', 0.8, { min: 0, max: 10 }))
        }
      };
    default: throw new Error('未知效果类型 ' + type);
  }
}

export function createMask(project, shape = 'rect') {
  return {
    id: nid(project, 'm'), name: '蒙版 ' + (shape === 'rect' ? '矩形' : shape === 'ellipse' ? '椭圆' : '路径'),
    enabled: true, shape, mode: 'add', invert: false,
    position: makeProp('vec2', [0, 0], { key: 'maskPosition', label: '蒙版位置' }),
    size: makeProp('vec2', [500, 400], { key: 'maskSize', label: '蒙版大小' }),
    roundness: makeProp('number', 0, { key: 'maskRoundness', label: '圆角', min: 0, max: 1000 }),
    rotation: makeProp('number', 0, { key: 'maskRotation', label: '蒙版旋转', unit: '°' }),
    path: makeProp('path', {
      closed: true, vertices: [
        { v: [-250, -180], in: [0, 0], out: [0, 0] }, { v: [250, -180], in: [0, 0], out: [0, 0] },
        { v: [250, 180], in: [0, 0], out: [0, 0] }, { v: [-250, 180], in: [0, 0], out: [0, 0] }
      ]
    }, { key: 'maskPath', label: '蒙版路径' }),
    feather: makeProp('number', 12, { key: 'maskFeather', label: '羽化', min: 0, max: 400 }),
    opacity: makeProp('number', 100, { key: 'maskOpacity', label: '蒙版不透明度', min: 0, max: 100, unit: '%' })
  };
}

export function createShapeItem(project, kind = 'rect', name) {
  const base = { id: nid(project, 's'), type: kind, name: name || (kind === 'rect' ? '矩形' : kind === 'ellipse' ? '椭圆' : '路径'), enabled: true };
  if (kind === 'rect') {
    return { ...base, size: makeProp('vec2', [240, 160], { key: 'shapeSize', label: '大小' }), position: makeProp('vec2', [0, 0], { key: 'shapePosition', label: '位置' }), roundness: makeProp('number', 0, { key: 'shapeRoundness', label: '圆角', min: 0, max: 1000 }), rotation: makeProp('number', 0, { key: 'shapeRotation', label: '旋转', unit: '°' }) };
  }
  if (kind === 'ellipse') {
    return { ...base, size: makeProp('vec2', [200, 200], { key: 'shapeSize', label: '大小' }), position: makeProp('vec2', [0, 0], { key: 'shapePosition', label: '位置' }), rotation: makeProp('number', 0, { key: 'shapeRotation', label: '旋转', unit: '°' }) };
  }
  return {
    ...base, path: makeProp('path', {
      closed: true, vertices: [
        { v: [-120, -100], in: [0, 0], out: [40, 0] }, { v: [120, -60], in: [0, -40], out: [0, 40] },
        { v: [80, 110], in: [40, 0], out: [-40, 0] }, { v: [-100, 80], in: [0, 40], out: [0, -40] }
      ]
    }, { key: 'shapePath', label: '路径' })
  };
}

export function createShapePipeline(project) {
  return {
    // 可选：从其他图层（文字 / 形状）获取基础轮廓，再交给 ops 顺序处理
    source: { layerId: null },
    items: [createShapeItem(project, 'rect', '矩形 1')],
    ops: [],
    style: {
      fill: { enabled: true, color: makeProp('color', [0.95, 0.62, 0.25, 1], { key: 'fillColor', label: '填充颜色' }) },
      stroke: { enabled: false, color: makeProp('color', [1, 1, 1, 1], { key: 'strokeColor', label: '描边颜色' }), width: makeProp('number', 4, { key: 'strokeWidth', label: '描边宽度', min: 0, max: 200 }) }
    }
  };
}

// 形状操作（按 shape.ops 顺序执行）
export function createShapeOp(project, type = 'trim', opts = {}) {
  const base = { id: nid(project, 'so'), type, name: opts.name || ({ trim: '修剪路径', repeater: '重复器', boolean: '布尔运算', morph: '路径形变' }[type] || type), enabled: true };
  if (type === 'trim') {
    return { ...base, start: makeProp('number', 0, { key: 'trimStart', label: '开始', min: 0, max: 100, unit: '%' }), end: makeProp('number', 100, { key: 'trimEnd', label: '结束', min: 0, max: 100, unit: '%' }), offset: makeProp('number', 0, { key: 'trimOffset', label: '偏移', min: -360, max: 360, unit: '%' }) };
  }
  if (type === 'repeater') {
    return { ...base, copies: makeProp('number', 3, { key: 'repCopies', label: '副本数', min: 1, max: 60 }), position: makeProp('vec2', [120, 0], { key: 'repPosition', label: '每份位移' }), rotation: makeProp('number', 0, { key: 'repRotation', label: '每份旋转', unit: '°' }), scale: makeProp('number', 100, { key: 'repScale', label: '每份缩放', unit: '%' }), anchor: makeProp('vec2', [0, 0], { key: 'repAnchor', label: '副本中心' }) };
  }
  if (type === 'boolean') {
    return { ...base, op: opts.op || 'union', itemId: opts.itemId || '' };
  }
  if (type === 'morph') {
    return { ...base, fromItemId: opts.fromItemId || '', toItemId: opts.toItemId || '', t: makeProp('number', 0, { key: 'morphT', label: '形变进度', min: 0, max: 1 }) };
  }
  return base;
}

export function createTextAnimator(project) {
  return {
    id: nid(project, 'ta'), name: '动画器 1', enabled: true, range: 'char',
    start: makeProp('number', 0, { key: 'animStart', label: '起点', unit: '%' }),
    end: makeProp('number', 100, { key: 'animEnd', label: '终点', unit: '%' }),
    offset: makeProp('number', 0, { key: 'animOffset', label: '偏移', unit: '%' }),
    softness: makeProp('number', 0, { key: 'animSoftness', label: '软边', unit: '%' }),
    position: makeProp('vec2', [0, 0], { key: 'animPosition', label: '位置' }),
    rotation: makeProp('number', 0, { key: 'animRotation', label: '旋转', unit: '°' }),
    scale: makeProp('number', 100, { key: 'animScale', label: '缩放', unit: '%' }),
    opacity: makeProp('number', 100, { key: 'animOpacity', label: '不透明度', unit: '%' })
  };
}

export function createTextConfig(project, defaults = {}) {
  return {
    content: defaults.content ?? '锻',
    font: 'ForgeSerif',
    fontSize: makeProp('number', defaults.fontSize ?? 360, { key: 'fontSize', label: '字号', min: 4, max: 2000 }),
    lineHeight: makeProp('number', 1.15, { key: 'lineHeight', label: '行距', min: 0.3, max: 4 }),
    tracking: makeProp('number', 0, { key: 'tracking', label: '字距', min: -200, max: 1000 }),
    align: defaults.align || 'center',
    fill: makeProp('color', defaults.fill ?? [0.95, 0.62, 0.25, 1], { key: 'textFill', label: '填充颜色' }),
    stroke: { enabled: false, color: makeProp('color', [1, 1, 1, 1], { key: 'textStrokeColor', label: '描边颜色' }), width: makeProp('number', 3, { key: 'textStrokeWidth', label: '描边宽度', min: 0, max: 100 }) },
    animators: [],
    extrude: createExtrude(),
    material: createMaterial(),
    deform: createDeform()
  };
}

export function createParticlesConfig(project, defaults = {}) {
  return {
    seed: defaults.seed ?? 7,
    emitters: [createEmitter(project, defaults.emitter)],
    forces: {
      gravity: makeProp('vec3', defaults.gravity ?? [0, 0, 0], { key: 'gravity', label: '重力' }),
      wind: makeProp('vec3', [0, 0, 0], { key: 'wind', label: '方向力' }),
      drag: makeProp('number', 0.2, { key: 'drag', label: '阻力', min: 0, max: 10 }),
      attractor: {
        enabled: false,
        position: makeProp('vec3', [0, 0, 0], { key: 'attractorPos', label: '吸引子位置' }),
        strength: makeProp('number', 0, { key: 'attractorStrength', label: '吸引/排斥强度', min: -5000, max: 5000 })
      }
    },
    fields: [],
    collide: {
      enabled: false,
      targets: [],
      events: { recolor: true, collideColor: makeProp('color', [1, 0.35, 0.1, 1], { key: 'collideColor', label: '碰撞颜色' }), lifeDelta: makeProp('number', -0.35, { key: 'collideLife', label: '碰撞寿命变化', min: -2, max: 2 }), secondary: { enabled: false, count: makeProp('number', 4, { key: 'secCount', label: '次级粒子数', min: 0, max: 30 }), speed: makeProp('number', 160, { key: 'secSpeed', label: '次级速度' }), lifetime: makeProp('number', 0.45, { key: 'secLife', label: '次级寿命' }) } }
    },
    trails: {
      enabled: false,
      length: makeProp('number', 14, { key: 'trailLength', label: '拖尾长度(步)', min: 1, max: 80 }),
      width: makeProp('number', 3, { key: 'trailWidth', label: '拖尾宽度', min: 0.2, max: 40 }),
      color: makeProp('color', [1, 0.9, 0.7, 1], { key: 'trailColor', label: '拖尾颜色' }),
      fade: makeProp('number', 0.88, { key: 'trailFade', label: '消退', min: 0, max: 1 })
    },
    maxParticles: defaults.maxParticles ?? 2600
  };
}

export function createEmitter(project, defaults = {}) {
  const d = defaults || {};
  const mk = (key, label, prop) => { prop.key = key; prop.label = label; return prop; };
  return {
    id: nid(project, 'em'), name: d.name || '发射器 1', enabled: true,
    sourceType: d.sourceType || 'point', // point | curve | geometry
    layerId: d.layerId || null,
    position: mk('emPosition', '发射位置', makeProp('vec3', d.position ?? [0, 0, 0])),
    curve: mk('emCurve', '发射曲线', makeProp('path', d.curve ?? { closed: false, vertices: [{ v: [-120, 0], in: [0, 0], out: [0, -60] }, { v: [120, 0], in: [0, -60], out: [0, 0] }] })),
    rate: mk('emRate', '发射速率(/秒)', makeProp('number', d.rate ?? 160, { min: 0, max: 5000 })),
    emitStart: mk('emStart', '发射开始(秒)', makeProp('number', d.emitStart ?? 5.6)),
    emitEnd: mk('emEnd', '发射结束(秒)', makeProp('number', d.emitEnd ?? 6.0)),
    burst: mk('emBurst', '瞬时爆发数', makeProp('number', d.burst ?? 0, { min: 0, max: 1000 })),
    speed: mk('emSpeed', '初速度', makeProp('number', d.speed ?? 420)),
    speedVar: mk('emSpeedVar', '速度随机', makeProp('number', 0.6, { min: 0, max: 1 })),
    direction: mk('emDir', '发射方向', makeProp('vec3', d.direction ?? [0, -1, 0])),
    spread: mk('emSpread', '发散角(°)', makeProp('number', d.spread ?? 55, { min: 0, max: 180 })),
    inheritVelocity: mk('emInherit', '继承发射器速度(%)', makeProp('number', 0, { min: 0, max: 200 })),
    lifetime: mk('emLife', '寿命(秒)', makeProp('number', d.lifetime ?? 1.4, { min: 0.05, max: 20 })),
    lifetimeVar: mk('emLifeVar', '寿命随机', makeProp('number', 0.45, { min: 0, max: 1 })),
    size: mk('emSize', '初始大小', makeProp('number', d.size ?? 12, { min: 0.1, max: 400 })),
    sizeEnd: mk('emSizeEnd', '结束大小', makeProp('number', d.sizeEnd ?? 2, { min: 0, max: 400 })),
    colorStart: mk('emColorStart', '起始颜色', makeProp('color', d.colorStart ?? [1, 0.85, 0.45, 1])),
    colorEnd: mk('emColorEnd', '结束颜色', makeProp('color', d.colorEnd ?? [1, 0.18, 0.02, 1])),
    opacityStart: mk('emOpacityStart', '起始不透明度', makeProp('number', 1, { min: 0, max: 1 })),
    opacityEnd: mk('emOpacityEnd', '结束不透明度', makeProp('number', 0, { min: 0, max: 1 }))
  };
}

export function createToneConfig(project, defaults = {}) {
  const mk = (key, label, prop) => { prop.key = key; prop.label = label; return prop; };
  const d = defaults || {};
  return {
    preset: d.preset || 'pad',
    volume: mk('toneVolume', '音量', makeProp('number', d.volume ?? 70, { min: 0, max: 100, unit: '%' })),
    pan: mk('tonePan', '声像', makeProp('number', 0, { min: -100, max: 100 })),
    muted: false,
    params: {},
    events: d.events || []
  };
}

export function createLayer(project, comp, type, opts = {}) {
  const base = {
    id: opts.id || nid(project, 'l'),
    type,
    name: opts.name || LAYER_TYPE_NAMES[type] || type,
    visible: true, locked: false, solo: false, shy: false,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.outPoint ?? comp.duration,
    startTime: opts.startTime ?? 0,
    parentId: null,
    blendMode: 'normal',
    threeD: opts.threeD || false,
    motionBlur: opts.motionBlur || false,
    matte: { sourceId: null, mode: 'alpha', invert: false },
    masks: [],
    effects: [],
    castShadow: true,
    receiveShadow: true,
    transform: createTransform(project, { position: [comp.width / 2, comp.height / 2, 0], ...(opts.transform || {}) })
  };
  if (base.startTime === undefined) base.startTime = 0;
  let layer;
  switch (type) {
    case 'shape':
      layer = { ...base, shape: createShapePipeline(project), extrude: createExtrude(), material: createMaterial(), deform: createDeform(), strokeReveal: null };
      if (opts.shapeItems) layer.shape.items = opts.shapeItems;
      break;
    case 'text':
      layer = { ...base, text: createTextConfig(project, opts.text || {}) };
      break;
    case 'precomp':
      layer = { ...base, source: { compId: opts.compId || null }, timeRemapEnabled: false, timeRemap: makeProp('number', 0, { key: 'timeRemap', label: '时间重映射(秒)' }) };
      break;
    case 'camera':
      layer = {
        ...base, threeD: true,
        transform: createTransform(project, { position: opts.position || [comp.width / 2, comp.height / 2, -1500], ...(opts.transform || {}) }),
        camera: {
          zoom: makeProp('number', opts.fov ?? 45, { key: 'cameraFov', label: '视角(°)', min: 5, max: 150 }),
          target: makeProp('vec3', opts.target || [comp.width / 2, comp.height / 2, 0], { key: 'cameraTarget', label: '目标点', spatial: true }),
          focusDistance: makeProp('number', opts.focusDistance ?? 1500, { key: 'focusDistance', label: '对焦距离', min: 1, max: 20000 }),
          aperture: makeProp('number', opts.aperture ?? 0, { key: 'aperture', label: '光圈', min: 0, max: 80 })
        }
      };
      break;
    case 'light': {
      const defPos = opts.position || [comp.width / 2 - 420, comp.height / 2 - 520, -520];
      layer = {
        ...base,
        threeD: true,
        transform: createTransform(project, { position: defPos, ...(opts.transform || {}) }),
        light: {
          lightType: opts.lightType || 'point',
          color: makeProp('color', opts.color || [1, 0.86, 0.72, 1], { key: 'lightColor', label: '灯光颜色' }),
          intensity: makeProp('number', opts.intensity ?? 100, { key: 'lightIntensity', label: '强度', min: 0, max: 1000 }),
          castShadow: opts.castShadow ?? false,
          shadowSoftness: makeProp('number', 3, { key: 'shadowSoftness', label: '阴影柔和度', min: 0.5, max: 20 }),
          target: makeProp('vec3', opts.target || [comp.width / 2, comp.height / 2, 0], { key: 'lightTarget', label: '方向目标', spatial: true })
        }
      };
      break;
    }
    case 'solid3d':
      layer = {
        ...base, threeD: true,
        source: { kind: opts.sourceKind || 'shape', layerId: opts.sourceLayerId || null, nodeId: opts.nodeId || null },
        nodes: opts.nodes || [], // 内嵌程序节点图（可选）
        extrude: createExtrude(), material: createMaterial(), deform: createDeform()
      };
      break;
    case 'particles':
      layer = { ...base, threeD: opts.threeD ?? true, particles: createParticlesConfig(project, opts.particles || {}) };
      break;
    case 'tone':
      layer = { ...base, tone: createToneConfig(project, opts.tone || {}) };
      break;
    case 'field':
      layer = { ...base, field: createFieldConfig(project) };
      break;
    default:
      layer = { ...base };
  }
  Object.defineProperty(layer, '_comp', { value: comp, enumerable: false, writable: true, configurable: true });
  return layer;
}

export function addComp(project, opts = {}) {
  const comp = {
    id: opts.id || nid(project, 'c'),
    name: opts.name || ('合成 ' + (project.comps.length + 1)),
    width: opts.width ?? 1920,
    height: opts.height ?? 1080,
    fps: opts.fps ?? 30,
    duration: opts.duration ?? 15,
    workArea: { start: opts.workArea?.start ?? 0, end: opts.workArea?.end ?? opts.duration ?? 15 },
    bgColor: opts.bgColor ?? [0.035, 0.032, 0.04, 1],
    motionBlur: { enabled: false, shutterAngle: 180, shutterPhase: -90, samples: 6 },
    layers: []
  };
  Object.defineProperty(comp, '_project', { value: project, enumerable: false, writable: true, configurable: true });
  project.comps.push(comp);
  if (!project.activeCompId) project.activeCompId = comp.id;
  return comp;
}

export function addLayer(project, comp, type, opts = {}) {
  const layer = createLayer(project, comp, type, opts);
  comp.layers.unshift(layer); // layers[0] 在最上层
  return layer;
}

export function deleteLayer(project, comp, layerId) {
  const idx = comp.layers.findIndex(l => l.id === layerId);
  if (idx < 0) return null;
  const [removed] = comp.layers.splice(idx, 1);
  // 解除子层父级与遮罩引用
  for (const l of comp.layers) {
    if (l.parentId === layerId) l.parentId = null;
    if (l.matte?.sourceId === layerId) l.matte.sourceId = null;
  }
  return removed;
}

export function findComp(project, compId) { return project.comps.find(c => c.id === compId) || null; }
export function activeComp(project) { return findComp(project, project.activeCompId) || project.comps[0] || null; }
export function findLayerById(project, layerId) {
  for (const comp of project.comps) {
    const layer = comp.layers.find(l => l.id === layerId);
    if (layer) return { comp, layer, index: comp.layers.indexOf(layer) };
  }
  return null;
}
export function findLayerInComp(comp, layerId) { return comp.layers.find(l => l.id === layerId) || null; }

export function regenerateIds(project, obj) {
  walkProps(obj, (p) => { p.id = 'p' + (project.nextId++); p._exprError = null; });
  if (obj.id) obj.id = nid(project, obj.type === 'shape' || obj.type === 'text' ? 's' : 'd');
  return obj;
}

export function duplicateLayer(project, comp, layerId) {
  const idx = comp.layers.findIndex(l => l.id === layerId);
  if (idx < 0) return null;
  const src = comp.layers[idx];
  const copy = deepClone(src);
  clearRuntime(copy);
  copy.id = nid(project, 'l');
  copy.name = src.name + ' 副本';
  // 重新分配属性 / 蒙版 / 效果 id
  walkProps(copy, (p) => {
    const np = makeProp(p.type, p.value, { label: p.label, key: p.key });
    p.id = np.id;
  });
  {
    let mSeq = 1, eSeq = 1;
    void mSeq; void eSeq;
  }
  for (const m of copy.masks) m.id = nid(project, 'm');
  for (const e of copy.effects) e.id = nid(project, 'e');
  if (copy.matte) copy.matte.sourceId = null;
  if (copy.parentId === layerId) copy.parentId = src.parentId || null;
  Object.defineProperty(copy, '_comp', { value: comp, enumerable: false, writable: true, configurable: true });
  comp.layers.splice(idx, 0, copy);
  return copy;
}

export function clearRuntime(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const k of Object.keys(obj)) {
    if (typeof k === 'string' && k.startsWith('_')) delete obj[k];
  }
}

// 序列化（排除运行时字段）
export function serializeProject(project) {
  return JSON.stringify(project, (k, v) => (typeof k === 'string' && k.startsWith('_')) || typeof v === 'function' ? undefined : v);
}

export function deserializeProject(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : deepClone(json);
  return attachProject(data);
}