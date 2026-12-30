// Unified Project Data Model, Layer Factories, Parent-Preserving Reparenting,
// Anchor-Preserving Pan-Behind, In-Place Pre-Compose, Serialization, and Undo/Redo Manager.

import {
  m4FromAETransform, m4Multiply, m4Invert, m4Identity, m4TransformPoint,
  decomposeToAETransform, clamp
} from './math.js';
import { makeProp, cloneVal, evalPropKeyframes } from './animation.js';
import { evaluateProperty } from './expressions.js';

let _uidCounter = 1;
export function nextId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36).slice(-4)}_${(_uidCounter++).toString(36)}`;
}

export const LAYER_TYPE_META = {
  shape:      { label: '形状', color: '#4da3ff', badge: '形' },
  text:       { label: '文字', color: '#ff6b6b', badge: '字' },
  geo3d:      { label: '三维实体', color: '#ff922b', badge: '3D' },
  particle:   { label: '粒子', color: '#ffd43b', badge: '粒' },
  field:      { label: '空间场', color: '#38d9a9', badge: '场' },
  light:      { label: '灯光', color: '#ffe066', badge: '光' },
  camera:     { label: '摄像机', color: '#cc5de8', badge: '镜' },
  null:       { label: '空对象', color: '#adb5bd', badge: '空' },
  adjustment: { label: '调整层', color: '#74c0fc', badge: '调' },
  precomp:    { label: '预合成', color: '#63e6be', badge: '预' },
  audio:      { label: '音色', color: '#f783ac', badge: '音' },
};

export function createBaseTransform(x = 640, y = 360, z = 0) {
  return {
    anchor: makeProp([0, 0, 0], { label: '锚点' }),
    position: makeProp([x, y, z], { label: '位置', spatial: true }),
    scale: makeProp([100, 100, 100], { label: '缩放', unit: '%' }),
    rotation: makeProp(0, { label: 'Z 旋转', unit: '°' }),
    rotationX: makeProp(0, { label: 'X 旋转', unit: '°' }),
    rotationY: makeProp(0, { label: 'Y 旋转', unit: '°' }),
    opacity: makeProp(100, { label: '不透明度', min: 0, max: 100, unit: '%' }),
  };
}

export function createMask(kind = 'ellipse', opts = {}) {
  const w = opts.width ?? 420;
  const h = opts.height ?? 280;
  const cx = opts.cx ?? 0;
  const cy = opts.cy ?? 0;
  let vertices;
  if (kind === 'rect') {
    const hw = w * 0.5, hh = h * 0.5;
    vertices = [
      { p: [cx - hw, cy - hh], inT: [0, 0], outT: [0, 0] },
      { p: [cx + hw, cy - hh], inT: [0, 0], outT: [0, 0] },
      { p: [cx + hw, cy + hh], inT: [0, 0], outT: [0, 0] },
      { p: [cx - hw, cy + hh], inT: [0, 0], outT: [0, 0] },
    ];
  } else {
    const rx = w * 0.5, ry = h * 0.5;
    const k = 0.55228475;
    vertices = [
      { p: [cx, cy - ry], inT: [-rx * k, 0], outT: [rx * k, 0] },
      { p: [cx + rx, cy], inT: [0, -ry * k], outT: [0, ry * k] },
      { p: [cx, cy + ry], inT: [rx * k, 0], outT: [-rx * k, 0] },
      { p: [cx - rx, cy], inT: [0, ry * k], outT: [0, -ry * k] },
    ];
  }
  return {
    id: nextId('mask'),
    name: opts.name || (kind === 'rect' ? '矩形蒙版' : kind === 'path' ? '路径蒙版' : '椭圆蒙版'),
    kind,
    mode: opts.mode || 'add', // 'add' | 'subtract' | 'intersect'
    inverted: !!opts.inverted,
    feather: makeProp(opts.feather ?? 0, { label: '羽化', min: 0, max: 200, unit: 'px' }),
    opacity: makeProp(opts.opacity ?? 100, { label: '蒙版不透明度', min: 0, max: 100, unit: '%' }),
    path: makeProp({ closed: true, vertices }, { label: '蒙版路径' }),
  };
}

export function createEffect(type, opts = {}) {
  if (type === 'gaussianBlur') {
    return {
      id: nextId('fx'),
      type: 'gaussianBlur',
      name: opts.name || '高斯模糊',
      enabled: opts.enabled ?? true,
      params: {
        radius: makeProp(opts.radius ?? 12, { label: '模糊半径', min: 0, max: 80, unit: 'px' }),
      },
    };
  }
  if (type === 'glow') {
    return {
      id: nextId('fx'),
      type: 'glow',
      name: opts.name || '发光',
      enabled: opts.enabled ?? true,
      params: {
        threshold: makeProp(opts.threshold ?? 0.55, { label: '阈值', min: 0, max: 1, step: 0.01 }),
        radius: makeProp(opts.radius ?? 24, { label: '半径', min: 1, max: 96, unit: 'px' }),
        intensity: makeProp(opts.intensity ?? 1.25, { label: '强度', min: 0, max: 5, step: 0.05 }),
        color: opts.color || '#ff8c32',
      },
    };
  }
  if (type === 'dropShadow') {
    return {
      id: nextId('fx'),
      type: 'dropShadow',
      name: opts.name || '投影',
      enabled: opts.enabled ?? true,
      params: {
        offsetX: makeProp(opts.offsetX ?? 10, { label: '水平偏移', min: -200, max: 200, unit: 'px' }),
        offsetY: makeProp(opts.offsetY ?? 14, { label: '垂直偏移', min: -200, max: 200, unit: 'px' }),
        blur: makeProp(opts.blur ?? 18, { label: '柔和度', min: 0, max: 80, unit: 'px' }),
        opacity: makeProp(opts.opacity ?? 0.65, { label: '不透明度', min: 0, max: 1, step: 0.01 }),
        color: opts.color || '#000000',
      },
    };
  }
  // hsl
  return {
    id: nextId('fx'),
    type: 'hsl',
    name: opts.name || '色相/饱和度/亮度',
    enabled: opts.enabled ?? true,
    params: {
      hue: makeProp(opts.hue ?? 0, { label: '色相', min: -180, max: 180, unit: '°' }),
      saturation: makeProp(opts.saturation ?? 0, { label: '饱和度', min: -100, max: 100, unit: '%' }),
      lightness: makeProp(opts.lightness ?? 0, { label: '亮度', min: -100, max: 100, unit: '%' }),
    },
  };
}

export function createShapePathRect(w = 220, h = 140, cx = 0, cy = 0, r = 0) {
  const hw = w * 0.5, hh = h * 0.5;
  const cr = clamp(r, 0, Math.min(hw, hh));
  if (cr < 0.5) {
    return {
      closed: true,
      vertices: [
        { p: [cx - hw, cy - hh], inT: [0, 0], outT: [0, 0] },
        { p: [cx + hw, cy - hh], inT: [0, 0], outT: [0, 0] },
        { p: [cx + hw, cy + hh], inT: [0, 0], outT: [0, 0] },
        { p: [cx - hw, cy + hh], inT: [0, 0], outT: [0, 0] },
      ],
    };
  }
  const k = cr * 0.55228475;
  return {
    closed: true,
    vertices: [
      { p: [cx - hw + cr, cy - hh], inT: [-k, 0], outT: [0, 0] },
      { p: [cx + hw - cr, cy - hh], inT: [0, 0], outT: [k, 0] },
      { p: [cx + hw, cy - hh + cr], inT: [0, -k], outT: [0, 0] },
      { p: [cx + hw, cy + hh - cr], inT: [0, 0], outT: [0, k] },
      { p: [cx + hw - cr, cy + hh], inT: [k, 0], outT: [0, 0] },
      { p: [cx - hw + cr, cy + hh], inT: [0, 0], outT: [-k, 0] },
      { p: [cx - hw, cy + hh - cr], inT: [0, k], outT: [0, 0] },
      { p: [cx - hw, cy - hh + cr], inT: [0, 0], outT: [0, -k] },
    ],
  };
}

export function createShapePathEllipse(rx = 110, ry = 110, cx = 0, cy = 0) {
  const k = 0.55228475;
  return {
    closed: true,
    vertices: [
      { p: [cx, cy - ry], inT: [-rx * k, 0], outT: [rx * k, 0] },
      { p: [cx + rx, cy], inT: [0, -ry * k], outT: [0, ry * k] },
      { p: [cx, cy + ry], inT: [rx * k, 0], outT: [-rx * k, 0] },
      { p: [cx - rx, cy], inT: [0, ry * k], outT: [0, -ry * k] },
    ],
  };
}

export function createShapeItem(kind = 'rect', opts = {}) {
  if (kind === 'ellipse') {
    const rx = opts.rx ?? 100, ry = opts.ry ?? 100;
    return {
      id: nextId('shp'),
      kind: 'ellipse',
      name: opts.name || '椭圆路径',
      path: makeProp(createShapePathEllipse(rx, ry, opts.cx || 0, opts.cy || 0), { label: '路径' }),
    };
  }
  if (kind === 'path') {
    return {
      id: nextId('shp'),
      kind: 'path',
      name: opts.name || '贝塞尔路径',
      path: makeProp(opts.path || {
        closed: opts.closed ?? false,
        vertices: [
          { p: [-140, 30], inT: [0, 0], outT: [60, -90] },
          { p: [0, -40], inT: [-50, 0], outT: [50, 0] },
          { p: [140, 30], inT: [-60, -90], outT: [0, 0] },
        ],
      }, { label: '路径' }),
    };
  }
  return {
    id: nextId('shp'),
    kind: 'rect',
    name: opts.name || '矩形路径',
    path: makeProp(createShapePathRect(opts.width ?? 220, opts.height ?? 140, opts.cx || 0, opts.cy || 0, opts.radius || 0), { label: '路径' }),
  };
}

export function createShapeOp(type, opts = {}) {
  if (type === 'trimPaths') {
    return {
      id: nextId('op'),
      type: 'trimPaths',
      name: opts.name || '修剪路径',
      enabled: opts.enabled ?? true,
      params: {
        start: makeProp(opts.start ?? 0, { label: '起点', min: 0, max: 100, unit: '%' }),
        end: makeProp(opts.end ?? 100, { label: '终点', min: 0, max: 100, unit: '%' }),
        offset: makeProp(opts.offset ?? 0, { label: '偏移', min: -360, max: 360, unit: '°' }),
      },
    };
  }
  if (type === 'repeater') {
    return {
      id: nextId('op'),
      type: 'repeater',
      name: opts.name || '重复器',
      enabled: opts.enabled ?? true,
      params: {
        copies: makeProp(opts.copies ?? 3, { label: '副本数', min: 1, max: 32, step: 1 }),
        offsetX: makeProp(opts.offsetX ?? 60, { label: 'X 偏移', min: -600, max: 600, unit: 'px' }),
        offsetY: makeProp(opts.offsetY ?? 0, { label: 'Y 偏移', min: -600, max: 600, unit: 'px' }),
        rotation: makeProp(opts.rotation ?? 0, { label: '递增旋转', min: -360, max: 360, unit: '°' }),
        scale: makeProp(opts.scale ?? 100, { label: '递增缩放', min: 10, max: 200, unit: '%' }),
      },
    };
  }
  // boolean
  return {
    id: nextId('op'),
    type: 'boolean',
    name: opts.name || '布尔运算',
    enabled: opts.enabled ?? true,
    mode: opts.mode || 'union', // 'union' | 'subtract' | 'intersect'
    params: {
      mix: makeProp(opts.mix ?? 100, { label: '生效强度', min: 0, max: 100, unit: '%' }),
    },
  };
}

export function createPuppetPin(x = 0, y = 0, name = '图钉 1') {
  return {
    id: nextId('pin'),
    name,
    restPos: [x, y],
    position: makeProp([x, y], { label: '图钉位置', spatial: true }),
    rotation: makeProp(0, { label: '图钉旋转', unit: '°' }),
    scale: makeProp(100, { label: '图钉缩放', min: 10, max: 300, unit: '%' }),
    radius: makeProp(160, { label: '影响半径', min: 20, max: 600, unit: 'px' }),
  };
}

export function createDefaultMaterial(opts = {}) {
  return {
    baseColor: opts.baseColor || '#7d8590',
    metallic: makeProp(opts.metallic ?? 0.88, { label: '金属度', min: 0, max: 1, step: 0.01 }),
    roughness: makeProp(opts.roughness ?? 0.28, { label: '粗糙度', min: 0.04, max: 1, step: 0.01 }),
    emissiveColor: opts.emissiveColor || '#ff5e14',
    emissiveIntensity: makeProp(opts.emissiveIntensity ?? 0.0, { label: '自发光强度', min: 0, max: 5, step: 0.05 }),
    opacity: makeProp(opts.opacity ?? 1.0, { label: '材质不透明度', min: 0, max: 1, step: 0.01 }),
    hammerTexture: opts.hammerTexture ?? 0.45, // procedural forged metal grain strength
  };
}

export function createLayer(type, comp, opts = {}) {
  const cx = (comp?.width || 1280) * 0.5;
  const cy = (comp?.height || 720) * 0.5;
  const duration = comp?.duration || 15;

  const base = {
    id: opts.id || nextId(type),
    type,
    name: opts.name || `${LAYER_TYPE_META[type]?.label || type} ${(comp?.layers?.length || 0) + 1}`,
    visible: opts.visible ?? true,
    locked: opts.locked ?? false,
    is3D: opts.is3D ?? (['geo3d', 'camera', 'light', 'particle', 'field'].includes(type)),
    motionBlur: opts.motionBlur ?? false,
    blendMode: opts.blendMode || 'normal', // 'normal' | 'add' | 'screen' | 'multiply' | 'overlay'
    trackMatte: opts.trackMatte || 'none', // 'none' | 'alpha' | 'alphaInverted' | 'luma' | 'lumaInverted'
    parentId: opts.parentId || null,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.outPoint ?? duration,
    expanded: opts.expanded ?? false,
    transform: createBaseTransform(opts.x ?? cx, opts.y ?? cy, opts.z ?? 0),
    masks: opts.masks ? opts.masks.map(cloneVal) : [],
    effects: opts.effects ? opts.effects.map(cloneVal) : [],
  };

  if (type === 'shape') {
    base.shape = {
      sourceLayerId: opts.sourceLayerId || null, // optional: borrow contour from a text layer!
      sourceNodeId: opts.sourceNodeId || null,   // optional: drive contours from node graph!
      items: opts.items || [createShapeItem('rect')],
      ops: opts.ops || [],
      fillEnabled: opts.fillEnabled ?? true,
      fillColor: opts.fillColor || '#ff8a2b',
      fillOpacity: makeProp(opts.fillOpacity ?? 100, { label: '填充不透明度', min: 0, max: 100, unit: '%' }),
      strokeEnabled: opts.strokeEnabled ?? true,
      strokeColor: opts.strokeColor || '#ffd089',
      strokeWidth: makeProp(opts.strokeWidth ?? 4, { label: '描边宽度', min: 0, max: 60, unit: 'px' }),
      strokeCap: opts.strokeCap || 'round',
      puppetEnabled: opts.puppetEnabled ?? false,
      puppetPins: opts.puppetPins || [],
      fieldIds: opts.fieldIds || [],
    };
  } else if (type === 'text') {
    base.text = {
      content: opts.content ?? '锻',
      font: opts.font || 'serif',
      fontSize: makeProp(opts.fontSize ?? 320, { label: '字号', min: 16, max: 900, unit: 'px' }),
      lineHeight: opts.lineHeight ?? 1.18,
      letterSpacing: makeProp(opts.letterSpacing ?? 0, { label: '字距', min: -100, max: 300, unit: 'px' }),
      align: opts.align || 'center',
      fillColor: opts.fillColor || '#ff9933',
      strokeEnabled: opts.strokeEnabled ?? false,
      strokeColor: opts.strokeColor || '#ffe3b3',
      strokeWidth: makeProp(opts.strokeWidth ?? 3, { label: '描边宽度', min: 0, max: 40, unit: 'px' }),
      animator: {
        enabled: opts.animatorEnabled ?? false,
        basedOn: opts.animatorBasedOn || 'character', // 'character' | 'word' | 'line'
        start: makeProp(0, { label: '范围起点', min: 0, max: 100, unit: '%' }),
        end: makeProp(100, { label: '范围终点', min: 0, max: 100, unit: '%' }),
        offset: makeProp(0, { label: '范围偏移', min: -100, max: 100, unit: '%' }),
        softness: makeProp(20, { label: '软边', min: 0, max: 100, unit: '%' }),
        position: makeProp([0, 0], { label: '位移偏移' }),
        rotation: makeProp(0, { label: '字符旋转', unit: '°' }),
        scale: makeProp(100, { label: '字符缩放', min: 0, max: 300, unit: '%' }),
        opacity: makeProp(100, { label: '字符不透明度', min: 0, max: 100, unit: '%' }),
      },
      puppetEnabled: opts.puppetEnabled ?? false,
      puppetPins: opts.puppetPins || [],
    };
  } else if (type === 'geo3d') {
    base.geo3d = {
      sourceType: opts.sourceType || 'layer', // 'layer' | 'node' | 'box' | 'anvil' | 'hammer' | 'sphere' | 'plane'
      sourceLayerId: opts.sourceLayerId || null,
      sourceNodeId: opts.sourceNodeId || null,
      extrudeDepth: makeProp(opts.extrudeDepth ?? 76, { label: '挤出深度', min: 0, max: 400, unit: 'px' }),
      bevelSize: makeProp(opts.bevelSize ?? 8, { label: '倒角尺寸', min: 0, max: 40, unit: 'px' }),
      bevelSegments: opts.bevelSegments ?? 3,
      subdivideStep: opts.subdivideStep ?? 26, // interior Steiner density for smooth deformations
      boxSize: opts.boxSize || [900, 120, 620],
      bend: makeProp(opts.bend ?? 0, { label: '弯曲变形', min: -180, max: 180, unit: '°' }),
      twist: makeProp(opts.twist ?? 0, { label: '扭转变形', min: -360, max: 360, unit: '°' }),
      fieldIds: opts.fieldIds || [],
      castShadow: opts.castShadow ?? true,
      receiveShadow: opts.receiveShadow ?? true,
    };
    base.material = createDefaultMaterial(opts.material || {});
  } else if (type === 'light') {
    base.light = {
      lightType: opts.lightType || 'directional', // 'directional' | 'point'
      color: opts.color || '#fff1de',
      intensity: makeProp(opts.intensity ?? 2.2, { label: '灯光强度', min: 0, max: 15, step: 0.1 }),
      target: makeProp(opts.target || [cx, cy, 0], { label: '照射目标', spatial: true }),
      radius: makeProp(opts.radius ?? 900, { label: '点光衰减半径', min: 50, max: 4000 }),
      castShadow: opts.castShadow ?? (opts.lightType !== 'point'),
    };
  } else if (type === 'camera') {
    base.camera = {
      target: makeProp(opts.target || [cx, cy, 0], { label: '目标点', spatial: true }),
      fov: makeProp(opts.fov ?? 38, { label: '视角 FOV', min: 15, max: 110, unit: '°' }),
      focusDistance: makeProp(opts.focusDistance ?? 1150, { label: '对焦距离', min: 100, max: 5000, unit: 'px' }),
      aperture: makeProp(opts.aperture ?? 0.0, { label: '光圈 (景深)', min: 0, max: 40, step: 0.2 }),
    };
    base.transform.position = makeProp(opts.position || [cx, cy, -1150], { label: '位置', spatial: true });
  } else if (type === 'field') {
    base.field = {
      fieldType: opts.fieldType || 'falloff', // 'falloff' | 'noise' | 'vortex'
      blendMode: opts.blendModeField || 'add', // 'add' | 'max' | 'multiply'
      strength: makeProp(opts.strength ?? 45, { label: '场强度', min: -300, max: 300 }),
      radius: makeProp(opts.radius ?? 220, { label: '影响半径', min: 10, max: 1600, unit: 'px' }),
      falloff: makeProp(opts.falloff ?? 2.0, { label: '衰减指数', min: 0.2, max: 6, step: 0.1 }),
      frequency: makeProp(opts.frequency ?? 0.015, { label: '噪声频率', min: 0.001, max: 0.2, step: 0.001 }),
      direction: makeProp(opts.direction || [0, 0, 1], { label: '作用方向' }),
      seed: opts.seed ?? 71,
    };
  } else if (type === 'particle') {
    base.particle = {
      emitters: opts.emitters || [
        {
          id: nextId('em'),
          name: '主发射器',
          enabled: true,
          sourceType: opts.sourceType || 'point', // 'point' | 'curve' | 'surface'
          sourceLayerId: opts.sourceLayerId || null,
          sourceNodeId: opts.sourceNodeId || null,
          rate: makeProp(opts.rate ?? 60, { label: '发射速率', min: 0, max: 800, unit: '/s' }),
          speed: makeProp(opts.speed ?? 320, { label: '初速度', min: 0, max: 2000 }),
          spread: makeProp(opts.spread ?? 55, { label: '扩散角', min: 0, max: 180, unit: '°' }),
          life: makeProp(opts.life ?? 1.6, { label: '寿命', min: 0.1, max: 8, step: 0.05, unit: 's' }),
          sizeStart: makeProp(opts.sizeStart ?? 7, { label: '初始大小', min: 1, max: 60 }),
          sizeEnd: makeProp(opts.sizeEnd ?? 1.5, { label: '结束大小', min: 0, max: 60 }),
          colorStart: opts.colorStart || '#fff8d6',
          colorMid: opts.colorMid || '#ff8b1f',
          colorEnd: opts.colorEnd || '#b8250a',
          opacityStart: opts.opacityStart ?? 1.0,
          opacityEnd: opts.opacityEnd ?? 0.0,
          emitRegionCenter: opts.emitRegionCenter || null, // optional focal bias [x,y,z]
          emitRegionRadius: opts.emitRegionRadius ?? 0,
        },
      ],
      drag: makeProp(opts.drag ?? 0.45, { label: '空气阻力', min: 0, max: 5, step: 0.05 }),
      gravity: makeProp(opts.gravity || [0, 620, 0], { label: '重力加速度' }),
      directionalForce: makeProp(opts.directionalForce || [0, 0, 0], { label: '方向力' }),
      attractorPos: makeProp(opts.attractorPos || [cx, cy, 0], { label: '吸引/排斥中心', spatial: true }),
      attractorStrength: makeProp(opts.attractorStrength ?? 0, { label: '吸引(+)/排斥(-)', min: -1200, max: 1200 }),
      fieldIds: opts.fieldIds || [],
      colliderLayerIds: opts.colliderLayerIds || [],
      restitution: makeProp(opts.restitution ?? 0.48, { label: '碰撞反弹', min: 0, max: 1, step: 0.02 }),
      friction: makeProp(opts.friction ?? 0.28, { label: '碰撞摩擦', min: 0, max: 1, step: 0.02 }),
      collisionColorShift: opts.collisionColorShift || '#ffcf66',
      collisionLifeMult: opts.collisionLifeMult ?? 0.72,
      secondaryBurstCount: opts.secondaryBurstCount ?? 3,
      trailEnabled: opts.trailEnabled ?? true,
      trailLength: makeProp(opts.trailLength ?? 9, { label: '拖尾长度', min: 0, max: 24, step: 1 }),
      trailWidth: makeProp(opts.trailWidth ?? 3.2, { label: '拖尾宽度', min: 0.5, max: 20, step: 0.2 }),
      trailColor: opts.trailColor || '#ff9b2e',
      trailFade: makeProp(opts.trailFade ?? 0.85, { label: '拖尾消退', min: 0.1, max: 1, step: 0.05 }),
      seed: opts.seed ?? 7101,
    };
  } else if (type === 'precomp') {
    base.precomp = {
      compId: opts.compId || null,
      startTime: opts.startTime ?? 0,
      timeRemapEnabled: opts.timeRemapEnabled ?? false,
      timeRemap: makeProp(opts.timeRemap ?? 0, { label: '时间重映射', min: 0, max: 60, step: 0.01, unit: 's' }),
    };
  } else if (type === 'audio') {
    base.audio = {
      preset: opts.preset || 'forgeDrone', // 'forgeDrone' | 'anvilHit' | 'sparkQuench' | 'pulseBass' | 'bellChord'
      volume: makeProp(opts.volume ?? 0.6, { label: '音量', min: 0, max: 1, step: 0.02 }),
      pitch: makeProp(opts.pitch ?? 110, { label: '基频/音高', min: 30, max: 1600, unit: 'Hz' }),
      filterCutoff: makeProp(opts.filterCutoff ?? 1400, { label: '滤波截止', min: 80, max: 12000, unit: 'Hz' }),
      reverb: makeProp(opts.reverb ?? 0.35, { label: '空间混响', min: 0, max: 1, step: 0.02 }),
      events: opts.events || [
        { t: 0.0, duration: 1.2, velocity: 0.7, note: 110 },
      ],
    };
  }

  return base;
}

export function createComp(opts = {}) {
  return {
    id: opts.id || nextId('comp'),
    name: opts.name || '主合成',
    width: opts.width || 1280,
    height: opts.height || 720,
    fps: opts.fps || 30,
    duration: opts.duration || 15,
    workStart: opts.workStart ?? 0,
    workEnd: opts.workEnd ?? (opts.duration || 15),
    bgColor: opts.bgColor || '#090b0f',
    motionBlur: opts.motionBlur ?? true,
    shutterAngle: opts.shutterAngle ?? 180,
    shutterPhase: opts.shutterPhase ?? -90,
    shutterSamples: opts.shutterSamples ?? 5,
    layers: opts.layers || [],
    nodeGraph: opts.nodeGraph || {
      nodes: [],
      edges: [],
      groups: [],
      pan: [40, 40],
      zoom: 1,
    },
  };
}

export function createEmptyProject(name = '未命名工程') {
  const mainComp = createComp({ name: '主合成', duration: 10, workEnd: 10 });
  return {
    version: 1,
    name,
    activeCompId: mainComp.id,
    comps: [mainComp],
  };
}

// --- Transform Hierarchy Evaluation (supports deep nesting, does NOT inherit opacity) ---
export function evalLayerLocalTransform(comp, layer, t) {
  const tf = layer.transform;
  const evalP = (p, name) => evaluateProperty(comp, layer, p, `transform.${name}`, t);
  const pos = evalP(tf.position, 'position');
  const anc = evalP(tf.anchor, 'anchor');
  const scl = evalP(tf.scale, 'scale');
  const rot = evalP(tf.rotation, 'rotation');
  const rotX = layer.is3D ? evalP(tf.rotationX, 'rotationX') : 0;
  const rotY = layer.is3D ? evalP(tf.rotationY, 'rotationY') : 0;
  const opacity = clamp(evalP(tf.opacity, 'opacity'), 0, 100);
  const val = {
    anchor: [anc[0] || 0, anc[1] || 0, layer.is3D ? (anc[2] || 0) : 0],
    position: [pos[0] || 0, pos[1] || 0, layer.is3D ? (pos[2] || 0) : 0],
    scale: [scl[0] ?? 100, scl[1] ?? 100, layer.is3D ? (scl[2] ?? 100) : 100],
    rotation: rot || 0,
    rotationX: rotX || 0,
    rotationY: rotY || 0,
    opacity,
  };
  return { ...val, localMatrix: m4FromAETransform(val) };
}

export function evalLayerWorldMatrix(comp, layer, t, visited = new Set()) {
  const local = evalLayerLocalTransform(comp, layer, t);
  if (!layer.parentId || visited.has(layer.id)) {
    return { ...local, worldMatrix: local.localMatrix };
  }
  const parent = comp.layers.find(l => l.id === layer.parentId);
  if (!parent) return { ...local, worldMatrix: local.localMatrix };
  visited.add(layer.id);
  const parentRes = evalLayerWorldMatrix(comp, parent, t, visited);
  const worldMatrix = m4Multiply(parentRes.worldMatrix, local.localMatrix);
  return { ...local, worldMatrix, parentWorldMatrix: parentRes.worldMatrix };
}

// Change/set/clear parent while PRESERVING current visual screen transform at time t!
export function setLayerParentPreservingTransform(comp, layer, newParentId, t) {
  // Prevent self-parenting or circular ancestry
  if (newParentId === layer.id) return false;
  let walk = comp.layers.find(l => l.id === newParentId);
  while (walk) {
    if (walk.id === layer.id) return false;
    walk = comp.layers.find(l => l.id === walk.parentId);
  }

  const curWorld = evalLayerWorldMatrix(comp, layer, t).worldMatrix;
  const curAnc = evaluateProperty(comp, layer, layer.transform.anchor, 'transform.anchor', t);
  layer.parentId = newParentId || null;

  let newLocalMat = curWorld;
  if (layer.parentId) {
    const newParent = comp.layers.find(l => l.id === layer.parentId);
    if (newParent) {
      const parentWorld = evalLayerWorldMatrix(comp, newParent, t).worldMatrix;
      newLocalMat = m4Multiply(m4Invert(parentWorld), curWorld);
    }
  }
  const dec = decomposeToAETransform(newLocalMat, curAnc);
  const applyProp = (prop, v) => {
    if (prop.animated) {
      const exist = prop.keyframes.find(k => Math.abs(k.t - t) < 1e-3);
      if (exist) exist.value = cloneVal(v);
      else {
        prop.keyframes.push({
          id: nextId('kf'), t, value: cloneVal(v),
          inType: 'linear', outType: 'linear',
          inEase: { x: 0.33, y: 0.33 }, outEase: { x: 0.33, y: 0.33 },
          inTangent: null, outTangent: null, spatialMode: 'linear',
        });
        prop.keyframes.sort((a, b) => a.t - b.t);
      }
    } else {
      prop.value = cloneVal(v);
    }
  };
  applyProp(layer.transform.position, layer.is3D ? dec.position : [dec.position[0], dec.position[1], 0]);
  applyProp(layer.transform.scale, layer.is3D ? dec.scale : [dec.scale[0], dec.scale[1], 100]);
  applyProp(layer.transform.rotation, dec.rotation);
  if (layer.is3D) {
    applyProp(layer.transform.rotationX, dec.rotationX);
    applyProp(layer.transform.rotationY, dec.rotationY);
  }
  return true;
}

// Move anchor point in local space while compensating position so the layer does NOT move visually on screen!
export function moveAnchorPreservingPosition(comp, layer, newAnchor, t) {
  const oldWorld = evalLayerWorldMatrix(comp, layer, t).worldMatrix;
  // Compute old anchor origin in world vs new anchor offset in local
  const parentWorld = layer.parentId
    ? evalLayerWorldMatrix(comp, comp.layers.find(l => l.id === layer.parentId), t).worldMatrix
    : m4Identity();
  const curLocal = m4Multiply(m4Invert(parentWorld), oldWorld);

  const dec = decomposeToAETransform(curLocal, newAnchor);
  const setP = (prop, v) => {
    if (prop.animated) {
      const k = prop.keyframes.find(kf => Math.abs(kf.t - t) < 1e-3);
      if (k) k.value = cloneVal(v);
      else {
        prop.keyframes.push({
          id: nextId('kf'), t, value: cloneVal(v),
          inType: 'linear', outType: 'linear',
          inEase: { x: 0.33, y: 0.33 }, outEase: { x: 0.33, y: 0.33 },
          inTangent: null, outTangent: null, spatialMode: 'linear',
        });
        prop.keyframes.sort((a, b) => a.t - b.t);
      }
    } else {
      prop.value = cloneVal(v);
    }
  };
  setP(layer.transform.anchor, newAnchor);
  setP(layer.transform.position, dec.position);
}

// In-Place Pre-Compose (Ctrl+Shift+C):
// Moves selected layers into a newly created composition with matching dimensions/fps/duration,
// baking parent transforms if an external parent stays outside, and inserts a precomp layer at exact top index
// so every moment renders identically before and after pre-composing!
export function precomposeLayersInPlace(project, comp, layerIds, name = null) {
  const idSet = new Set(layerIds);
  const selected = comp.layers.filter(l => idSet.has(l.id));
  if (selected.length === 0) return null;

  const subComp = createComp({
    name: name || `预合成 ${project.comps.length + 1}`,
    width: comp.width,
    height: comp.height,
    fps: comp.fps,
    duration: comp.duration,
    workStart: 0,
    workEnd: comp.duration,
    bgColor: 'transparent',
    motionBlur: comp.motionBlur,
    shutterAngle: comp.shutterAngle,
    shutterPhase: comp.shutterPhase,
  });

  // Preserve relative order; if a selected layer's parent is NOT in idSet, also copy a hidden null proxy or sample external parent?
  // Better: clone any external ancestor chain as hidden reference nulls inside subComp so parent animations remain 100% identical at ALL times t!
  const neededExternalParents = new Set();
  const collectExternal = (pid) => {
    if (!pid || idSet.has(pid) || neededExternalParents.has(pid)) return;
    const pl = comp.layers.find(l => l.id === pid);
    if (!pl) return;
    neededExternalParents.add(pid);
    if (pl.parentId) collectExternal(pl.parentId);
  };
  for (const l of selected) if (l.parentId) collectExternal(l.parentId);

  const clonedExternal = [];
  for (const pid of neededExternalParents) {
    const orig = comp.layers.find(l => l.id === pid);
    if (!orig) continue;
    const proxyNull = createLayer('null', subComp, {
      id: orig.id,
      name: `${orig.name} (父级跟随)`,
      is3D: orig.is3D,
      parentId: orig.parentId && (idSet.has(orig.parentId) || neededExternalParents.has(orig.parentId)) ? orig.parentId : null,
      inPoint: orig.inPoint,
      outPoint: orig.outPoint,
    });
    proxyNull.transform = cloneVal(orig.transform);
    clonedExternal.push(proxyNull);
  }

  // Also include active camera/lights if any selected layer is 3D so 3D appearance matches identically!
  const has3D = selected.some(l => l.is3D);
  const envExtras = [];
  if (has3D) {
    for (const l of comp.layers) {
      if (!idSet.has(l.id) && (l.type === 'camera' || l.type === 'light')) {
        envExtras.push(cloneVal(l));
      }
    }
  }

  const firstIndex = comp.layers.findIndex(l => idSet.has(l.id));
  const minIn = Math.min(...selected.map(l => l.inPoint));
  const maxOut = Math.max(...selected.map(l => l.outPoint));

  subComp.layers = [...selected.map(cloneVal), ...clonedExternal, ...envExtras];
  project.comps.push(subComp);

  // Remove selected layers from parent comp & insert precomp layer at firstIndex
  comp.layers = comp.layers.filter(l => !idSet.has(l.id));
  const preLayer = createLayer('precomp', comp, {
    name: subComp.name,
    compId: subComp.id,
    startTime: 0,
    inPoint: minIn,
    outPoint: maxOut,
    x: comp.width * 0.5,
    y: comp.height * 0.5,
    is3D: false,
  });
  preLayer.transform.anchor = makeProp([comp.width * 0.5, comp.height * 0.5, 0], { label: '锚点' });
  comp.layers.splice(firstIndex, 0, preLayer);
  return { subComp, preLayer };
}

// --- Undo/Redo History Stack (one complete drag/edit/wiring = one snapshot) ---
export class HistoryManager {
  constructor(limit = 60) {
    this.limit = limit;
    this.past = [];
    this.future = [];
    this.revision = 1;
  }

  reset(project) {
    this.past = [JSON.stringify(project)];
    this.future = [];
    this.revision++;
  }

  push(project, label = '') {
    const snap = JSON.stringify(project);
    if (this.past.length > 0 && this.past[this.past.length - 1] === snap) return false;
    this.past.push(snap);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.revision++;
    return true;
  }

  canUndo() { return this.past.length > 1; }
  canRedo() { return this.future.length > 0; }

  undo() {
    if (!this.canUndo()) return null;
    const cur = this.past.pop();
    this.future.push(cur);
    this.revision++;
    return JSON.parse(this.past[this.past.length - 1]);
  }

  redo() {
    if (!this.canRedo()) return null;
    const next = this.future.pop();
    this.past.push(next);
    this.revision++;
    return JSON.parse(next);
  }
}

export function serializeProject(project) {
  return JSON.stringify(project, null, 2);
}

export function deserializeProject(jsonStr) {
  const data = JSON.parse(jsonStr);
  if (!data || !Array.isArray(data.comps) || data.comps.length === 0) {
    throw new Error('工程文件格式无效：缺少合成列表');
  }
  return data;
}
