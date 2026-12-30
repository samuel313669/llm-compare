/**
 * Project Schema, Layer/Comp Factories, Undo/Redo History Manager,
 * Reparenting (preserving visual world transform), In-place Pre-compose, and JSON Serialization.
 */

import { decomposeMat4ToTRS, mat4Invert, mat4Multiply } from './math.js';
import { makeProp, setKeyframeAtTime, sortKeyframes } from './keyframes.js';
import { evaluateLayerHierarchy } from './evalComp.js';
import { parametricRectToShapeData } from './geometry2d.js';

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createComp({
  id = uid('comp'),
  name = '新合成',
  width = 1920,
  height = 1080,
  fps = 60,
  duration = 15,
  bgColor = '#0b0d12',
} = {}) {
  return {
    id,
    name,
    width,
    height,
    fps,
    duration,
    workAreaStart: 0,
    workAreaEnd: duration,
    currentTime: 0,
    bgColor,
    motionBlur: { enabled: true, shutterAngle: 180, shutterPhase: -90, samples: 7 },
    layers: [],
    nodeGraph: { nodes: [], edges: [] },
  };
}

export function createDefaultTransform(comp, is3D = false) {
  const cx = comp ? comp.width * 0.5 : 960;
  const cy = comp ? comp.height * 0.5 : 540;
  return {
    anchor: makeProp([0, 0, 0]),
    position: makeProp([cx, cy, 0]),
    scale: makeProp([100, 100, 100]),
    rotation: makeProp([0, 0, 0]),
    opacity: makeProp(100),
  };
}

export function createEffect(type) {
  const defs = {
    blur: {
      name: '高斯模糊',
      params: { radius: makeProp(12) },
    },
    glow: {
      name: '发光',
      params: { threshold: makeProp(0.55), radius: makeProp(28), intensity: makeProp(0.85) },
    },
    dropShadow: {
      name: '投影',
      params: {
        offsetX: makeProp(14),
        offsetY: makeProp(18),
        blur: makeProp(20),
        opacity: makeProp(65),
        color: makeProp('#000000'),
      },
    },
    hsl: {
      name: '色相/饱和度/亮度',
      params: { hue: makeProp(0), saturation: makeProp(0), lightness: makeProp(0) },
    },
  };
  const d = defs[type] || defs.glow;
  return {
    id: uid('fx'),
    type,
    name: d.name,
    enabled: true,
    params: d.params,
  };
}

export function createMask(comp, kind = 'ellipse') {
  const w = comp ? comp.width * 0.35 : 320;
  const h = comp ? comp.height * 0.35 : 220;
  const shape = kind === 'rect'
    ? parametricRectToShapeData({ width: w * 2, height: h * 2, roundness: 16 })
    : {
        contours: [{
          closed: true,
          points: [
            { x: 0, y: -h, inX: -w * 0.55, inY: 0, outX: w * 0.55, outY: 0 },
            { x: w, y: 0, inX: 0, inY: -h * 0.55, outX: 0, outY: h * 0.55 },
            { x: 0, y: h, inX: w * 0.55, inY: 0, outX: -w * 0.55, outY: 0 },
            { x: -w, y: 0, inX: 0, inY: h * 0.55, outX: 0, outY: -h * 0.55 },
          ],
        }],
      };
  return {
    id: uid('msk'),
    name: '蒙版 1',
    enabled: true,
    inverted: false,
    feather: makeProp(45),
    opacity: makeProp(100),
    path: makeProp(shape),
  };
}

export function createShapeOperator(type) {
  if (type === 'trim') {
    return {
      id: uid('op'),
      type: 'trim',
      name: '修剪路径',
      enabled: true,
      mode: 'sequential',
      start: makeProp(0),
      end: makeProp(100),
      offset: makeProp(0),
    };
  }
  if (type === 'repeater') {
    return {
      id: uid('op'),
      type: 'repeater',
      name: '重复器',
      enabled: true,
      copies: makeProp(3),
      offset: makeProp(0),
      position: makeProp([60, 0]),
      rotation: makeProp(0),
      scale: makeProp([95, 95]),
      startOpacity: 100,
      endOpacity: 65,
    };
  }
  return {
    id: uid('op'),
    type: 'boolean',
    name: '布尔运算',
    enabled: true,
    mode: 'subtract',
    targetLayerId: '',
  };
}

export function createPuppetPin(name = '图钉 1', restPos = [0, 0, 0]) {
  return {
    id: uid('pin'),
    name,
    enabled: true,
    restPos: [...restPos],
    pos: makeProp([...restPos]),
    rotation: makeProp(0),
    scale: makeProp(100),
    radius: 150,
  };
}

export function createLayer(type, comp, overrides = {}) {
  const is3DDefault = ['mesh3d', 'camera', 'light', 'particle', 'field'].includes(type);
  const base = {
    id: overrides.id || uid('lyr'),
    name: overrides.name || defaultLayerName(type),
    type,
    visible: overrides.visible ?? true,
    locked: overrides.locked ?? false,
    solo: false,
    is3D: overrides.is3D ?? is3DDefault,
    motionBlur: overrides.motionBlur ?? false,
    parentId: overrides.parentId || null,
    inPoint: overrides.inPoint ?? 0,
    outPoint: overrides.outPoint ?? (comp?.duration || 15),
    blendMode: overrides.blendMode || 'normal',
    trackMatte: overrides.trackMatte || 'none',
    transform: overrides.transform || createDefaultTransform(comp, is3DDefault),
    masks: overrides.masks || [],
    effects: overrides.effects || [],
  };

  if (type === 'shape') {
    base.shape = {
      path: makeProp(parametricRectToShapeData({ width: 240, height: 240, roundness: 20 })),
      fillEnabled: true,
      fillColor: makeProp('#3b9eff'),
      strokeEnabled: false,
      strokeColor: makeProp('#ffffff'),
      strokeWidth: makeProp(4),
      operators: [],
      sourceNodeOutputId: '',
      ...(overrides.shape || {}),
    };
  } else if (type === 'text') {
    base.text = {
      content: '动效',
      fontId: 'serif-cjk',
      fontSize: makeProp(220),
      lineHeight: 1.25,
      tracking: makeProp(0),
      align: 'center',
      fillColor: '#f3f6fa',
      strokeColor: '#ff9638',
      strokeWidth: 0,
      animator: {
        enabled: false,
        unit: 'char',
        start: makeProp(0),
        end: makeProp(100),
        offset: makeProp(0),
        softness: 18,
        position: makeProp([0, -40]),
        rotation: makeProp(0),
        scale: makeProp([100, 100]),
        opacity: makeProp(0),
      },
      ...(overrides.text || {}),
    };
  } else if (type === 'precomp') {
    base.precomp = {
      compId: overrides.compId || '',
      startTime: 0,
      timeRemap: makeProp(0),
      ...(overrides.precomp || {}),
    };
  } else if (type === 'camera') {
    const cx = comp ? comp.width * 0.5 : 960;
    const cy = comp ? comp.height * 0.5 : 540;
    base.camera = {
      position: makeProp([cx, cy, -1200]),
      target: makeProp([cx, cy, 0]),
      fov: makeProp(40),
      focusDistance: makeProp(1200),
      aperture: makeProp(0),
      ...(overrides.camera || {}),
    };
  } else if (type === 'light') {
    const cx = comp ? comp.width * 0.5 : 960;
    const cy = comp ? comp.height * 0.5 : 540;
    base.light = {
      lightType: 'point',
      color: makeProp('#ffd9a8'),
      intensity: makeProp(1.8),
      position: makeProp([cx + 350, cy - 380, -650]),
      target: makeProp([cx, cy, 0]),
      castShadows: true,
      ...(overrides.light || {}),
    };
  } else if (type === 'mesh3d') {
    base.mesh3d = {
      sourceType: 'inline',
      sourceLayerId: '',
      sourceNodeOutputId: '',
      inlineShape: parametricRectToShapeData({ width: 240, height: 240, roundness: 18 }),
      extrude: {
        depth: makeProp(60),
        bevelWidth: makeProp(3.5),
        bevelDepth: makeProp(4.5),
        bendAngle: makeProp(0),
        twistAngle: makeProp(0),
      },
      bendAxis: 'y',
      twistAxis: 'y',
      sideSegments: 4,
      maxEdgeLen: 28,
      pins: [],
      receiveFields: true,
      fieldStrength: 1.0,
      fieldIds: null,
      castShadows: true,
      receiveShadows: true,
      material: {
        baseColor: makeProp('#9aa6b8'),
        metallic: makeProp(0.88),
        roughness: makeProp(0.28),
        emissiveColor: makeProp('#ff5511'),
        emissiveIntensity: makeProp(0),
        opacity: makeProp(1),
      },
      ...(overrides.mesh3d || {}),
    };
  } else if (type === 'particle') {
    base.particles = {
      seed: 2026,
      emitters: [
        {
          id: uid('em'),
          name: '主发射器',
          enabled: true,
          sourceType: 'point',
          sourceLayerId: '',
          sourceNodeOutputId: '',
          rate: 80,
          speed: 220,
          direction: [0, 1, 0],
          normalWeight: 0.7,
          spread: 0.8,
          spreadRadius: 20,
          inheritVelocity: 0.3,
          life: 1.3,
          size: 7,
          drag: 0.75,
          colorStart: '#fff2b0',
          colorEnd: '#ff4800',
          opacity: 1,
        },
      ],
      forces: {
        gravity: [0, -450, 0],
        wind: [0, 0, 0],
        attractPos: [0, 0, 0],
        attractStrength: 0,
        fieldStrength: 1.0,
      },
      colliders: [
        {
          id: uid('col'),
          name: '地面碰撞',
          type: 'plane',
          enabled: true,
          y: -210,
          normal: [0, 1, 0],
          bounce: 0.52,
          friction: 0.25,
          colorOnHit: '#ff9638',
          lifeScaleOnHit: 0.75,
          secondaryBurst: 2,
        },
      ],
      trail: {
        enabled: true,
        length: 12,
        width: 3.2,
        fade: 0.85,
        color: '#ffb347',
      },
      ...(overrides.particles || {}),
    };
  } else if (type === 'field') {
    base.field = {
      fieldType: 'falloff',
      directionMode: 'radial',
      direction: [0, 0, -1],
      blendMode: 'add',
      strength: makeProp(24),
      radius: makeProp(240),
      frequency: makeProp(0.014),
      speed: 1.2,
      seed: 42,
      axis: [0, 0, 1],
      inwardPull: -0.25,
      bounded: true,
      ...(overrides.field || {}),
    };
  } else if (type === 'audio') {
    base.audio = {
      preset: 'hammer',
      pitchHz: 110,
      gain: 0.7,
      level: 1.0,
      pan: 0,
      noteDuration: 1.6,
      intervalSec: 0,
      triggers: [0],
      muted: false,
      ...(overrides.audio || {}),
    };
  }

  return base;
}

function defaultLayerName(type) {
  const names = {
    shape: '形状图层',
    text: '文字图层',
    null: '空对象',
    adjustment: '调整图层',
    precomp: '预合成图层',
    camera: '摄像机',
    light: '灯光',
    mesh3d: '三维实体',
    particle: '粒子系统',
    field: '空间场',
    audio: '音色图层',
  };
  return names[type] || '图层';
}

export function createEmptyProject() {
  const mainComp = createComp({ id: 'comp_main', name: '主合成 1', width: 1920, height: 1080, fps: 60, duration: 15 });
  return {
    version: 1,
    name: '未命名工程',
    activeCompId: mainComp.id,
    comps: [mainComp],
    selectedLayerIds: [],
    selectedPropPath: 'transform.position',
    selectedNodeIds: [],
    heroCharacter: '锻',
  };
}

/**
 * Sets or clears `layer.parentId` at time `t` while preserving the layer's exact current world screen transform!
 */
export function setLayerParentPreserveTransform(comp, layer, newParentId, t) {
  if (!layer || newParentId === layer.id) return;
  const hierarchy = evaluateLayerHierarchy(comp, t);
  const curEntry = hierarchy.get(layer.id);
  if (!curEntry) return;

  // Prevent cycles
  let walker = newParentId;
  const layerMap = new Map(comp.layers.map((l) => [l.id, l]));
  while (walker) {
    if (walker === layer.id) return;
    walker = layerMap.get(walker)?.parentId || null;
  }

  const oldCompWorldMat = curEntry.compWorldMat;
  const newParentEntry = newParentId ? hierarchy.get(newParentId) : null;
  const parentMat = newParentEntry ? newParentEntry.compWorldMat : new Float64Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  const newLocalMat = mat4Multiply(mat4Invert(parentMat), oldCompWorldMat);
  const anchor = curEntry.vals.anchor || [0, 0, 0];
  const trs = decomposeMat4ToTRS(newLocalMat, anchor);

  layer.parentId = newParentId || null;

  const updatePropPreserve = (prop, newVal) => {
    if (prop.animated && prop.keyframes.length > 0) {
      setKeyframeAtTime(prop, t, newVal);
    } else {
      prop.value = newVal;
    }
  };
  updatePropPreserve(layer.transform.position, trs.position);
  updatePropPreserve(layer.transform.scale, trs.scale);
  updatePropPreserve(layer.transform.rotation, trs.rotation);
}

/**
 * Moves selected layers in-place into a newly created Pre-comp,
 * inserting a matching precomp layer at the same stack position with identical visual frame!
 */
export function precomposeLayersInPlace(project, comp, layerIds, name = '预合成 1', t = 0) {
  const idSet = new Set(layerIds);
  const selected = comp.layers.filter((l) => idSet.has(l.id));
  if (selected.length === 0) return null;

  const topIdx = comp.layers.findIndex((l) => idSet.has(l.id));
  const subComp = createComp({
    name,
    width: comp.width,
    height: comp.height,
    fps: comp.fps,
    duration: comp.duration,
    bgColor: '#000000',
  });
  subComp.transparentBg = true;

  // Bake external parent if needed so subcomp renders identically at every moment
  const extParents = new Set(selected.map((l) => l.parentId).filter((pid) => pid && !idSet.has(pid)));
  let sharedExtParent = null;
  if (extParents.size === 1) {
    const candidate = [...extParents][0];
    if (selected.every((l) => !l.parentId || l.parentId === candidate)) {
      sharedExtParent = candidate;
    }
  }

  for (const l of selected) {
    const cloned = structuredClone(l);
    if (cloned.parentId && !idSet.has(cloned.parentId)) {
      if (sharedExtParent) {
        // Keep relative to shared parent moved to precomp layer
        cloned.parentId = null;
      } else {
        setLayerParentPreserveTransform(comp, cloned, null, t);
      }
    }
    subComp.layers.push(cloned);
  }

  const preLayer = createLayer('precomp', comp, {
    name,
    compId: subComp.id,
    parentId: sharedExtParent,
    is3D: selected.some((l) => l.is3D),
    motionBlur: selected.some((l) => l.motionBlur),
    inPoint: Math.min(...selected.map((l) => l.inPoint ?? 0)),
    outPoint: Math.max(...selected.map((l) => l.outPoint ?? comp.duration)),
  });

  // Remove selected from parent comp and insert precomp layer at topIdx
  comp.layers = comp.layers.filter((l) => !idSet.has(l.id));
  comp.layers.splice(topIdx, 0, preLayer);
  project.comps.push(subComp);
  project.selectedLayerIds = [preLayer.id];
  return { subComp, preLayer };
}

export class HistoryManager {
  constructor(limit = 60) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
    this._pendingBefore = null;
  }

  pushSnapshot(project, label = '编辑') {
    this.undoStack.push({ label, state: JSON.stringify(project) });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  beginAction(project) {
    if (!this._pendingBefore) {
      this._pendingBefore = JSON.stringify(project);
    }
  }

  commitAction(project, label = '拖动编辑') {
    if (!this._pendingBefore) return;
    const after = JSON.stringify(project);
    if (after !== this._pendingBefore) {
      this.undoStack.push({ label, state: this._pendingBefore });
      if (this.undoStack.length > this.limit) this.undoStack.shift();
      this.redoStack = [];
    }
    this._pendingBefore = null;
  }

  cancelAction() {
    this._pendingBefore = null;
  }

  undo(project) {
    if (this.undoStack.length === 0) return null;
    const entry = this.undoStack.pop();
    this.redoStack.push({ label: entry.label, state: JSON.stringify(project) });
    return JSON.parse(entry.state);
  }

  redo(project) {
    if (this.redoStack.length === 0) return null;
    const entry = this.redoStack.pop();
    this.undoStack.push({ label: entry.label, state: JSON.stringify(project) });
    return JSON.parse(entry.state);
  }
}
