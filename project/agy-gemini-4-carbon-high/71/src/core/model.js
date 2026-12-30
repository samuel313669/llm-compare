// Core Project, Composition, Layer Factory, Parenting & Anchor Preservation,
// In-Place Pre-compose, Undo/Redo Transaction History & Project JSON Serialization

import {
  clamp,
  mat4Identity,
  mat4Multiply,
  mat4Invert,
  mat4ComposeLayerTRS,
  mat4DecomposeTRS,
  mat4TransformPoint
} from '../math/vecMat.js';
import { createAnimProp, setPropValueAtTime, cloneValue } from './animation.js';
import { evaluateProp } from './expression.js';
import { layoutTextGlyphs } from '../geometry/glyphs.js';
import { clearAllParticleCaches } from '../simulation/particles.js';

let _uid = 1000;
export function nextId(prefix = 'id') {
  return `${prefix}_${_uid++}`;
}

export function createDefaultTransform(cx = 640, cy = 360, cz = 0) {
  return {
    anchorPoint: createAnimProp([0, 0, 0], { isSpatial: false }),
    position: createAnimProp([cx, cy, cz], { isSpatial: true }),
    scale: createAnimProp([100, 100, 100]),
    rotationX: createAnimProp(0),
    rotationY: createAnimProp(0),
    rotationZ: createAnimProp(0),
    opacity: createAnimProp(100, { min: 0, max: 100 })
  };
}

export function createDefaultMaterial(overrides = {}) {
  return {
    baseColor: createAnimProp(overrides.baseColor || [0.76, 0.79, 0.84]),
    metallic: createAnimProp(overrides.metallic ?? 0.85, { min: 0, max: 1 }),
    roughness: createAnimProp(overrides.roughness ?? 0.28, { min: 0, max: 1 }),
    emissive: createAnimProp(overrides.emissive || [0.0, 0.0, 0.0]),
    emissiveIntensity: createAnimProp(overrides.emissiveIntensity ?? 1.0, { min: 0, max: 10 })
  };
}

export function createMask(opts = {}) {
  return {
    id: opts.id || nextId('mask'),
    name: opts.name || '蒙版 1',
    enabled: opts.enabled !== false,
    shapeType: opts.shapeType || 'rect', // 'rect' | 'ellipse' | 'path'
    mode: opts.mode || 'add',            // 'add' | 'subtract' | 'intersect'
    inverted: !!opts.inverted,
    position: createAnimProp(opts.position || [0, 0]),
    size: createAnimProp(opts.size || [360, 260]),
    path: createAnimProp(opts.path || { contours: [] }, { isShape: true }),
    feather: createAnimProp(opts.feather ?? 16, { min: 0, max: 200 }),
    opacity: createAnimProp(opts.opacity ?? 100, { min: 0, max: 100 })
  };
}

export function createEffect(type = 'glow', opts = {}) {
  const id = opts.id || nextId('fx');
  if (type === 'gaussianBlur') {
    return {
      id,
      type: 'gaussianBlur',
      name: opts.name || '高斯模糊',
      enabled: opts.enabled !== false,
      params: {
        radius: createAnimProp(opts.radius ?? 10, { min: 0, max: 120 })
      }
    };
  }
  if (type === 'dropShadow') {
    return {
      id,
      type: 'dropShadow',
      name: opts.name || '投影',
      enabled: opts.enabled !== false,
      params: {
        color: createAnimProp(opts.color || [0.0, 0.0, 0.0]),
        opacity: createAnimProp(opts.opacity ?? 70, { min: 0, max: 100 }),
        angle: createAnimProp(opts.angle ?? 135),
        distance: createAnimProp(opts.distance ?? 18, { min: 0, max: 200 }),
        softness: createAnimProp(opts.softness ?? 20, { min: 0, max: 120 })
      }
    };
  }
  if (type === 'hsl') {
    return {
      id,
      type: 'hsl',
      name: opts.name || '色相/饱和度/亮度',
      enabled: opts.enabled !== false,
      params: {
        hue: createAnimProp(opts.hue ?? 0, { min: -180, max: 180 }),
        saturation: createAnimProp(opts.saturation ?? 0, { min: -100, max: 100 }),
        lightness: createAnimProp(opts.lightness ?? 0, { min: -100, max: 100 })
      }
    };
  }
  // Default: 'glow'
  return {
    id,
    type: 'glow',
    name: opts.name || '辉光 (发光)',
    enabled: opts.enabled !== false,
    params: {
      threshold: createAnimProp(opts.threshold ?? 0.42, { min: 0, max: 1 }),
      radius: createAnimProp(opts.radius ?? 26, { min: 1, max: 120 }),
      intensity: createAnimProp(opts.intensity ?? 1.15, { min: 0, max: 5 }),
      color: createAnimProp(opts.color || [1.0, 0.58, 0.18])
    }
  };
}

export function createLayer(type, comp, opts = {}) {
  const w = comp?.width || 1280;
  const h = comp?.height || 720;
  const dur = comp?.duration || 15;
  const isIntrinsic3D = ['extrude3d', 'camera', 'light', 'particle', 'field'].includes(type);

  const base = {
    id: opts.id || nextId('lyr'),
    name: opts.name || defaultLayerName(type),
    type, // 'shape'|'text'|'null'|'adjustment'|'precomp'|'camera'|'light'|'extrude3d'|'particle'|'audio'|'field'
    visible: opts.visible !== false,
    locked: !!opts.locked,
    threeD: opts.threeD !== undefined ? !!opts.threeD : isIntrinsic3D,
    motionBlur: opts.motionBlur !== undefined ? !!opts.motionBlur : ['extrude3d', 'shape', 'particle'].includes(type),
    parentId: opts.parentId || null,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.outPoint ?? dur,
    startTime: opts.startTime ?? 0,
    blendMode: opts.blendMode || 'normal', // 'normal'|'add'|'screen'|'multiply'|'overlay'
    trackMatte: opts.trackMatte || 'none', // 'none'|'alpha'|'alphaInverted'|'luma'|'lumaInverted'
    transform: createDefaultTransform(
      opts.position?.[0] ?? w * 0.5,
      opts.position?.[1] ?? h * 0.5,
      opts.position?.[2] ?? 0
    ),
    masks: opts.masks || [],
    effects: opts.effects || [],
    puppetPins: opts.puppetPins || [],
    nodeOutputRef: opts.nodeOutputRef || null // optional { nodeId, portId }
  };

  if (type === 'shape') {
    base.shapeData = {
      items: opts.items || [
        {
          id: nextId('shp'),
          type: 'rect',
          name: '矩形 1',
          enabled: true,
          isHole: false,
          position: createAnimProp([0, 0]),
          size: createAnimProp([220, 160]),
          roundness: createAnimProp(16)
        }
      ],
      operators: opts.operators || [],
      fillEnabled: opts.fillEnabled !== false,
      fillColor: createAnimProp(opts.fillColor || [0.96, 0.55, 0.16]),
      fillOpacity: createAnimProp(opts.fillOpacity ?? 100),
      strokeEnabled: opts.strokeEnabled !== undefined ? !!opts.strokeEnabled : true,
      strokeColor: createAnimProp(opts.strokeColor || [1.0, 0.85, 0.55]),
      strokeWidth: createAnimProp(opts.strokeWidth ?? 3)
    };
  } else if (type === 'text') {
    base.textData = {
      text: opts.text ?? '锻',
      fontFamily: opts.fontFamily || 'forge-stroke',
      fontSize: createAnimProp(opts.fontSize ?? 220, { min: 8, max: 800 }),
      lineHeight: createAnimProp(opts.lineHeight ?? 1.25),
      letterSpacing: createAnimProp(opts.letterSpacing ?? 0),
      align: opts.align || 'center',
      fillColor: createAnimProp(opts.fillColor || [1.0, 0.72, 0.28]),
      strokeEnabled: !!opts.strokeEnabled,
      strokeColor: createAnimProp(opts.strokeColor || [1.0, 0.9, 0.7]),
      strokeWidth: createAnimProp(opts.strokeWidth ?? 2),
      animators: opts.animators || [
        {
          id: nextId('tanim'),
          name: '范围动画器 1',
          enabled: false,
          unit: 'char', // 'char' | 'word' | 'line'
          start: createAnimProp(0),
          end: createAnimProp(100),
          offset: createAnimProp(0),
          smoothness: createAnimProp(25),
          position: createAnimProp([0, 40]),
          rotation: createAnimProp(0),
          scale: createAnimProp([100, 100]),
          opacity: createAnimProp(100)
        }
      ]
    };
  } else if (type === 'extrude3d') {
    base.extrude = {
      sourceKind: opts.sourceKind || 'node', // 'node' | 'textLayer' | 'shapeLayer' | 'primitive' | 'inlineText'
      sourceLayerId: opts.sourceLayerId || '',
      primitiveKind: opts.primitiveKind || 'anvil', // 'anvil' | 'hammer' | 'plane'
      inlineText: opts.inlineText || '锻',
      depth: createAnimProp(opts.depth ?? 54, { min: 0.5, max: 300 }),
      bevel: createAnimProp(opts.bevel ?? 5.5, { min: 0, max: 30 }),
      bevelSegments: opts.bevelSegments ?? 2,
      bendAngle: createAnimProp(opts.bendAngle ?? 0),
      bendAxis: opts.bendAxis || 'x',
      twistAngle: createAnimProp(opts.twistAngle ?? 0),
      twistAxis: opts.twistAxis || 'y',
      castShadows: opts.castShadows !== false,
      receiveShadows: opts.receiveShadows !== false
    };
    base.material = createDefaultMaterial(opts.material || {});
  } else if (type === 'camera') {
    base.transform.position = createAnimProp(opts.position || [w * 0.5, h * 0.5 - 80, -820], { isSpatial: true });
    base.camera = {
      target: createAnimProp(opts.target || [w * 0.5, h * 0.5, 0], { isSpatial: true }),
      fov: createAnimProp(opts.fov ?? 40, { min: 12, max: 110 }),
      focusDistance: createAnimProp(opts.focusDistance ?? 825, { min: 50, max: 5000 }),
      aperture: createAnimProp(opts.aperture ?? 0, { min: 0, max: 60 })
    };
  } else if (type === 'light') {
    base.transform.position = createAnimProp(opts.position || [w * 0.5 - 320, h * 0.5 - 420, -440], { isSpatial: true });
    base.light = {
      lightType: opts.lightType || 'directional', // 'directional' | 'point'
      color: createAnimProp(opts.color || [1.0, 0.95, 0.88]),
      intensity: createAnimProp(opts.intensity ?? 1.4, { min: 0, max: 10 }),
      target: createAnimProp(opts.target || [w * 0.5, h * 0.5, 0], { isSpatial: true }),
      castShadows: opts.castShadows !== undefined ? !!opts.castShadows : true
    };
  } else if (type === 'particle') {
    base.particleData = {
      seed: opts.seed ?? 2026,
      maxParticles: opts.maxParticles ?? 1100,
      drag: createAnimProp(opts.drag ?? 1.1, { min: 0, max: 10 }),
      gravity: createAnimProp(opts.gravity || [0, 560, 0]),
      directionalForce: createAnimProp(opts.directionalForce || [0, -65, 0]),
      fieldForceScale: opts.fieldForceScale ?? 12.0,
      restitution: opts.restitution ?? 0.52,
      friction: opts.friction ?? 0.24,
      secondaryCount: opts.secondaryCount ?? 2,
      hitLifeMultiplier: opts.hitLifeMultiplier ?? 0.84,
      trailLength: createAnimProp(opts.trailLength ?? 9, { min: 0, max: 24 }),
      trailWidth: createAnimProp(opts.trailWidth ?? 2.6, { min: 0.5, max: 16 }),
      trailFade: opts.trailFade ?? 0.9,
      colorStart: opts.colorStart || [1.0, 0.97, 0.82],
      colorMid: opts.colorMid || [1.0, 0.48, 0.08],
      colorEnd: opts.colorEnd || [0.38, 0.05, 0.01],
      hitColor: opts.hitColor || [1.0, 1.0, 0.94],
      sizeCurve: opts.sizeCurve || [1.0, 0.82, 0.12],
      opacityCurve: opts.opacityCurve || [1.0, 0.92, 0.0],
      attractor: {
        enabled: !!opts.attractorEnabled,
        position: createAnimProp(opts.attractorPos || [w * 0.5, h * 0.5 - 120, 0]),
        strength: createAnimProp(opts.attractorStrength ?? 0),
        radius: createAnimProp(opts.attractorRadius ?? 360)
      },
      colliderLayerIds: opts.colliderLayerIds || [],
      floorPlane: opts.floorPlane || null, // e.g. { y: 470, halfX: 220, halfZ: 130 }
      emitters: opts.emitters || [
        {
          id: nextId('em'),
          name: '主发射器',
          enabled: true,
          sourceType: opts.sourceType || 'surface', // 'point' | 'curve' | 'surface'
          sourceLayerId: opts.sourceLayerId || '',
          rate: createAnimProp(opts.rate ?? 80, { min: 0, max: 3000 }),
          initialSpeed: createAnimProp(opts.initialSpeed ?? 260, { min: 0, max: 2000 }),
          spread: createAnimProp(opts.spread ?? 0.72, { min: 0, max: 2 }),
          lifetime: createAnimProp(opts.lifetime ?? 1.15, { min: 0.05, max: 8 }),
          size: createAnimProp(opts.size ?? 4.6, { min: 0.5, max: 40 }),
          inheritVelocity: opts.inheritVelocity ?? 0.65
        }
      ]
    };
  } else if (type === 'precomp') {
    base.precomp = {
      compId: opts.compId || '',
      timeRemapEnabled: !!opts.timeRemapEnabled,
      timeRemap: createAnimProp(0, {
        animated: !!opts.timeRemapEnabled,
        keyframes: opts.timeRemapKeyframes || [
          { time: 0, value: 0 },
          { time: dur, value: dur }
        ]
      })
    };
  } else if (type === 'field') {
    base.fieldData = {
      fieldType: opts.fieldType || 'radial', // 'radial' | 'impact' | 'noise' | 'vortex'
      radius: createAnimProp(opts.radius ?? 160, { min: 10, max: 1200 }),
      strength: createAnimProp(opts.strength ?? 35, { min: -300, max: 300 }),
      frequency: createAnimProp(opts.frequency ?? 0.015),
      blendMode: opts.blendMode || 'add'
    };
  } else if (type === 'audio') {
    base.threeD = false;
    base.audioData = {
      preset: opts.preset || 'anvil_strike', // 'forge_bgm'|'brush_ember'|'molten_swell'|'anvil_strike'|'quench_cool'|'custom_synth'
      volume: createAnimProp(opts.volume ?? 80, { min: 0, max: 100 }),
      pitch: createAnimProp(opts.pitch ?? 110, { min: 20, max: 2000 }),
      tone: createAnimProp(opts.tone ?? 1800, { min: 80, max: 12000 }),
      decay: createAnimProp(opts.decay ?? 0.65, { min: 0.05, max: 5 }),
      metallic: createAnimProp(opts.metallic ?? 0.75, { min: 0, max: 1 }),
      events: opts.events || [] // [{ time, velocity, pitchMult, duration, label }]
    };
  }

  return base;
}

function defaultLayerName(type) {
  const map = {
    shape: '形状图层',
    text: '文字图层',
    null: '空对象控制器',
    adjustment: '调整图层',
    precomp: '预合成图层',
    camera: '三维摄像机',
    light: '场景光源',
    extrude3d: '三维挤出实体',
    particle: '三维粒子系统',
    field: '空间力场',
    audio: '合成音色层'
  };
  return map[type] || '新建图层';
}

export function createComposition(opts = {}) {
  const dur = opts.duration ?? 15;
  return {
    id: opts.id || nextId('comp'),
    name: opts.name || '新建合成',
    width: opts.width ?? 1280,
    height: opts.height ?? 720,
    fps: opts.fps ?? 30,
    duration: dur,
    workAreaStart: opts.workAreaStart ?? 0,
    workAreaEnd: opts.workAreaEnd ?? dur,
    bgColor: opts.bgColor || [0.045, 0.05, 0.065],
    motionBlur: {
      enabled: opts.motionBlurEnabled !== undefined ? !!opts.motionBlurEnabled : true,
      shutterAngle: opts.shutterAngle ?? 180,
      shutterPhase: opts.shutterPhase ?? -90,
      samples: opts.samples ?? 5
    },
    layers: opts.layers || [],
    nodeGraph: opts.nodeGraph || { nodes: [], links: [] }
  };
}

// ---------------- Transform Hierarchy & Parenting ----------------
export function evalLayerTransformValues(project, comp, layer, time) {
  const tr = layer.transform;
  const ctxBase = { project, comp, layer };
  const anchor = evaluateProp(tr.anchorPoint, time, { ...ctxBase, propKey: 'transform.anchorPoint' });
  const pos = evaluateProp(tr.position, time, { ...ctxBase, propKey: 'transform.position' });
  const scale = evaluateProp(tr.scale, time, { ...ctxBase, propKey: 'transform.scale' });
  const rx = layer.threeD ? evaluateProp(tr.rotationX, time, { ...ctxBase, propKey: 'transform.rotationX' }) : 0;
  const ry = layer.threeD ? evaluateProp(tr.rotationY, time, { ...ctxBase, propKey: 'transform.rotationY' }) : 0;
  const rz = evaluateProp(tr.rotationZ, time, { ...ctxBase, propKey: 'transform.rotationZ' });
  const opacity = clamp(evaluateProp(tr.opacity, time, { ...ctxBase, propKey: 'transform.opacity' }), 0, 100);

  return {
    anchor: [anchor[0] || 0, anchor[1] || 0, layer.threeD ? (anchor[2] || 0) : 0],
    position: [pos[0] || 0, pos[1] || 0, layer.threeD ? (pos[2] || 0) : 0],
    scale: [scale[0] ?? 100, scale[1] ?? 100, layer.threeD ? (scale[2] ?? 100) : 100],
    rotation: [rx || 0, ry || 0, rz || 0],
    opacity
  };
}

export function getLayerLocalMatrix(project, comp, layer, time) {
  const tv = evalLayerTransformValues(project, comp, layer, time);
  return mat4ComposeLayerTRS(tv.position, tv.rotation, tv.scale, tv.anchor);
}

// Multi-level parenting: child follows position, rotation & scale, does NOT inherit opacity!
export function getLayerWorldMatrix(project, comp, layer, time, visited = new Set()) {
  if (!layer) return mat4Identity();
  const local = getLayerLocalMatrix(project, comp, layer, time);
  if (!layer.parentId || visited.has(layer.id)) {
    return local;
  }
  const parent = comp.layers.find((l) => l.id === layer.parentId);
  if (!parent) return local;
  const nextVisited = new Set(visited);
  nextVisited.add(layer.id);
  const parentWorld = getLayerWorldMatrix(project, comp, parent, time, nextVisited);
  return mat4Multiply(parentWorld, local);
}

// Check if setting parentId would introduce a parenting cycle
export function canSetLayerParent(comp, childId, candidateParentId) {
  if (!candidateParentId) return true;
  if (childId === candidateParentId) return false;
  let cur = comp.layers.find((l) => l.id === candidateParentId);
  const seen = new Set([childId]);
  while (cur) {
    if (seen.has(cur.id)) return false;
    seen.add(cur.id);
    cur = cur.parentId ? comp.layers.find((l) => l.id === cur.parentId) : null;
  }
  return true;
}

// Set, change, or clear parent while preserving current visual world transform!
export function setLayerParentPreservingWorld(project, comp, layer, newParentId, time) {
  if (!canSetLayerParent(comp, layer.id, newParentId)) return false;
  const curWorld = getLayerWorldMatrix(project, comp, layer, time);
  const curTV = evalLayerTransformValues(project, comp, layer, time);

  // Remove (-anchor) contribution from curWorld so we decompose pure TRS around anchor:
  // curWorld = parentWorld * T(pos) * R * S * T(-anchor) => curWorld * T(+anchor) = newParentWorld * T(newPos) * newR * newS
  const invNegAnchor = mat4ComposeLayerTRS(curTV.anchor, [0, 0, 0], [100, 100, 100], [0, 0, 0]);
  const worldPivotMat = mat4Multiply(curWorld, invNegAnchor);

  let newLocalPivot = worldPivotMat;
  if (newParentId) {
    const newParent = comp.layers.find((l) => l.id === newParentId);
    if (newParent) {
      const pWorld = getLayerWorldMatrix(project, comp, newParent, time);
      newLocalPivot = mat4Multiply(mat4Invert(pWorld), worldPivotMat);
    }
  }

  const decomposed = mat4DecomposeTRS(newLocalPivot);
  layer.parentId = newParentId || null;

  setPropValueAtTime(layer.transform.position, decomposed.position, time);
  setPropValueAtTime(layer.transform.scale, decomposed.scale, time);
  if (layer.threeD) {
    setPropValueAtTime(layer.transform.rotationX, decomposed.rotation[0], time);
    setPropValueAtTime(layer.transform.rotationY, decomposed.rotation[1], time);
  }
  setPropValueAtTime(layer.transform.rotationZ, decomposed.rotation[2], time);
  return true;
}

// Move anchor point independently while keeping the layer visually motionless on screen!
export function moveLayerAnchorPreservingScreen(project, comp, layer, newAnchor, time) {
  const worldBefore = getLayerWorldMatrix(project, comp, layer, time);
  // New anchor point's world coordinate before anchor change MUST become the new world pivot position!
  const newPivotWorld = mat4TransformPoint(worldBefore, [
    newAnchor[0] || 0,
    newAnchor[1] || 0,
    layer.threeD ? (newAnchor[2] || 0) : 0
  ]);

  let newLocalPos = newPivotWorld;
  if (layer.parentId) {
    const parent = comp.layers.find((l) => l.id === layer.parentId);
    if (parent) {
      const pWorld = getLayerWorldMatrix(project, comp, parent, time);
      newLocalPos = mat4TransformPoint(mat4Invert(pWorld), newPivotWorld);
    }
  }

  setPropValueAtTime(layer.transform.anchorPoint, [
    newAnchor[0] || 0,
    newAnchor[1] || 0,
    layer.threeD ? (newAnchor[2] || 0) : 0
  ], time);
  setPropValueAtTime(layer.transform.position, newLocalPos, time);
}

// Convert a Text Layer's current glyph outlines (including interior holes!) into an editable Vector Shape Layer
export function convertTextLayerToShapeLayer(project, comp, textLayer, time) {
  if (!textLayer || textLayer.type !== 'text') return null;
  const td = textLayer.textData;
  const fontSize = evaluateProp(td.fontSize, time, { project, comp, layer: textLayer, propKey: 'textData.fontSize' });
  const lineHeight = evaluateProp(td.lineHeight, time, { project, comp, layer: textLayer, propKey: 'textData.lineHeight' });
  const letterSpacing = evaluateProp(td.letterSpacing, time, { project, comp, layer: textLayer, propKey: 'textData.letterSpacing' });
  const fillColor = evaluateProp(td.fillColor, time, { project, comp, layer: textLayer, propKey: 'textData.fillColor' });

  const layout = layoutTextGlyphs(
    {
      text: td.text,
      fontFamily: td.fontFamily,
      fontSize,
      lineHeight,
      letterSpacing,
      align: td.align
    },
    [],
    'solid'
  );

  const shapeLayer = createLayer('shape', comp, {
    name: `${textLayer.name} 轮廓形状`,
    threeD: textLayer.threeD,
    inPoint: textLayer.inPoint,
    outPoint: textLayer.outPoint,
    parentId: textLayer.parentId,
    fillColor,
    strokeEnabled: true,
    strokeWidth: 2,
    items: [
      {
        id: nextId('shp'),
        type: 'path',
        name: '字形闭合轮廓组',
        enabled: true,
        path: createAnimProp({ contours: cloneValue(layout.contours) }, { isShape: true })
      }
    ]
  });
  shapeLayer.transform = JSON.parse(JSON.stringify(textLayer.transform));

  const idx = comp.layers.indexOf(textLayer);
  comp.layers.splice(Math.max(0, idx), 0, shapeLayer);
  return shapeLayer;
}

// In-Place Pre-compose selected layers (Ctrl+Shift+C):
// Preserves visual appearance across ALL timestamps including external animated parents, soft edges & alpha!
export function precomposeSelectedLayers(project, comp, selectedLayerIds, newCompName = '预合成 1') {
  const selSet = new Set(selectedLayerIds);
  const selectedLayers = comp.layers.filter((l) => selSet.has(l.id));
  if (!selectedLayers.length) return null;

  const firstIdx = comp.layers.findIndex((l) => selSet.has(l.id));
  let minIn = Infinity, maxOut = -Infinity;
  for (const l of selectedLayers) {
    minIn = Math.min(minIn, l.inPoint ?? 0);
    maxOut = Math.max(maxOut, l.outPoint ?? comp.duration);
  }
  if (!Number.isFinite(minIn)) minIn = 0;
  if (!Number.isFinite(maxOut) || maxOut <= minIn) maxOut = comp.duration;

  // Collect any external parent ancestors so animated parent chains continue working identically inside subcomp!
  const carrierClones = [];
  const carrierIdMap = new Map();

  const ensureAncestorCarrier = (parentId) => {
    if (!parentId || selSet.has(parentId)) return parentId;
    if (carrierIdMap.has(parentId)) return carrierIdMap.get(parentId);
    const extParent = comp.layers.find((l) => l.id === parentId);
    if (!extParent) return null;
    const clonedParentAncestorId = extParent.parentId ? ensureAncestorCarrier(extParent.parentId) : null;
    const newCarrierId = nextId('pcarrier');
    carrierIdMap.set(parentId, newCarrierId);

    const carrier = createLayer('null', comp, {
      id: newCarrierId,
      name: `[父级跟随] ${extParent.name}`,
      visible: false,
      threeD: extParent.threeD,
      parentId: clonedParentAncestorId,
      inPoint: 0,
      outPoint: comp.duration
    });
    carrier.transform = JSON.parse(JSON.stringify(extParent.transform));
    carrierClones.push(carrier);
    return newCarrierId;
  };

  // Also clone active camera & lights as hidden/reference context if 3D layers are precomposed without camera
  const has3D = selectedLayers.some((l) => l.threeD && l.type !== 'camera' && l.type !== 'light');
  const contextClones = [];
  if (has3D) {
    const cam = comp.layers.find((l) => l.type === 'camera' && !selSet.has(l.id));
    if (cam) {
      const camCopy = JSON.parse(JSON.stringify(cam));
      camCopy.id = nextId('cam_ref');
      if (camCopy.parentId) camCopy.parentId = ensureAncestorCarrier(camCopy.parentId);
      contextClones.push(camCopy);
    }
    for (const lt of comp.layers.filter((l) => l.type === 'light' && !selSet.has(l.id))) {
      const ltCopy = JSON.parse(JSON.stringify(lt));
      ltCopy.id = nextId('lgt_ref');
      if (ltCopy.parentId) ltCopy.parentId = ensureAncestorCarrier(ltCopy.parentId);
      contextClones.push(ltCopy);
    }
  }

  const movedLayers = selectedLayers.map((l) => {
    const copy = JSON.parse(JSON.stringify(l));
    if (copy.parentId && !selSet.has(copy.parentId)) {
      copy.parentId = ensureAncestorCarrier(copy.parentId);
    }
    return copy;
  });

  const subComp = createComposition({
    name: newCompName,
    width: comp.width,
    height: comp.height,
    fps: comp.fps,
    duration: comp.duration,
    workAreaStart: 0,
    workAreaEnd: comp.duration,
    bgColor: [0, 0, 0], // Transparent alpha background for subcomp!
    motionBlurEnabled: comp.motionBlur.enabled,
    shutterAngle: comp.motionBlur.shutterAngle,
    shutterPhase: comp.motionBlur.shutterPhase,
    layers: [...contextClones, ...movedLayers, ...carrierClones],
    nodeGraph: JSON.parse(JSON.stringify(comp.nodeGraph || { nodes: [], links: [] }))
  });
  subComp.transparentBg = true;
  project.comps.push(subComp);

  const precompLayer = createLayer('precomp', comp, {
    name: newCompName,
    threeD: false,
    compId: subComp.id,
    inPoint: minIn,
    outPoint: maxOut,
    startTime: 0,
    timeRemapEnabled: false
  });
  // Precomp layer centered on comp with anchor at center [w/2, h/2, 0]
  precompLayer.transform.anchorPoint.value = [comp.width * 0.5, comp.height * 0.5, 0];
  precompLayer.transform.position.value = [comp.width * 0.5, comp.height * 0.5, 0];

  const remaining = comp.layers.filter((l) => !selSet.has(l.id));
  // Any unselected child that pointed to a moved layer gets current world preserved
  for (const rem of remaining) {
    if (rem.parentId && selSet.has(rem.parentId)) {
      rem.parentId = null;
    }
  }
  remaining.splice(Math.min(firstIdx, remaining.length), 0, precompLayer);
  comp.layers = remaining;

  return { subComp, precompLayer };
}

// ---------------- Undo / Redo Transaction Manager ----------------
export class HistoryManager {
  constructor(maxSteps = 60) {
    this.maxSteps = maxSteps;
    this.undoStack = [];
    this.redoStack = [];
    this._pendingSnapshot = null;
    this._pendingLabel = '';
  }

  captureSnapshot(project) {
    return JSON.stringify(project);
  }

  beginTransaction(project, label = '编辑工程') {
    if (!this._pendingSnapshot) {
      this._pendingSnapshot = this.captureSnapshot(project);
      this._pendingLabel = label;
    }
  }

  commitTransaction(project, label = null) {
    if (!this._pendingSnapshot) return false;
    const currentSnap = this.captureSnapshot(project);
    const prevSnap = this._pendingSnapshot;
    const finalLabel = label || this._pendingLabel || '编辑工程';
    this._pendingSnapshot = null;
    this._pendingLabel = '';

    if (currentSnap === prevSnap) return false;
    this.undoStack.push({ label: finalLabel, snapshot: prevSnap });
    if (this.undoStack.length > this.maxSteps) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
    clearAllParticleCaches();
    return true;
  }

  recordImmediate(project, mutatorFn, label = '编辑操作') {
    const before = this.captureSnapshot(project);
    mutatorFn();
    const after = this.captureSnapshot(project);
    if (before !== after) {
      this.undoStack.push({ label, snapshot: before });
      if (this.undoStack.length > this.maxSteps) this.undoStack.shift();
      this.redoStack.length = 0;
      clearAllParticleCaches();
    }
  }

  undo(currentProject) {
    if (!this.undoStack.length) return null;
    const entry = this.undoStack.pop();
    this.redoStack.push({
      label: entry.label,
      snapshot: this.captureSnapshot(currentProject)
    });
    clearAllParticleCaches();
    return JSON.parse(entry.snapshot);
  }

  redo(currentProject) {
    if (!this.redoStack.length) return null;
    const entry = this.redoStack.pop();
    this.undoStack.push({
      label: entry.label,
      snapshot: this.captureSnapshot(currentProject)
    });
    clearAllParticleCaches();
    return JSON.parse(entry.snapshot);
  }
}

export function serializeProject(project) {
  return JSON.stringify(
    {
      format: 'ae-forge-editor-v1',
      savedAt: new Date().toISOString(),
      project
    },
    null,
    2
  );
}

export function deserializeProject(jsonText) {
  const parsed = JSON.parse(jsonText);
  const proj = parsed.project ? parsed.project : parsed;
  if (!proj || !Array.isArray(proj.comps) || proj.comps.length === 0) {
    throw new Error('无效的工程文件：缺少合成列表');
  }
  clearAllParticleCaches();
  return proj;
}
