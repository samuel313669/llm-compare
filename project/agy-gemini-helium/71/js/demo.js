// demo.js — Generates the complete 15-second 「锻字」 demo as a normal, fully editable project
//           Hero character: 「钟」 (default, editable via Text source layer or TextGlyph node!)
import {
  createProject, createComp, createLayer, createDefaultNodeGraph,
  makeProp, makeKf, uid, resetUidCounter,
} from './core.js';
import { createNode, connectNodes } from './nodes.js';

export function buildForgeDemoProject() {
  resetUidCounter(500);

  // ---------- 1. Reusable Precomp: 「预合成 · 锻印徽记」 ----------
  const emblemComp = createComp('预合成 · 锻印徽记', {
    id: 'comp_emblem',
    width: 1280,
    height: 720,
    fps: 30,
    duration: 15.0,
    bgColor: '#000000',
    motionBlur: false,
  });

  const emblemRing = createLayer('shape', '印章外环', 15.0, {
    id: 'emb_ring',
    is3d: false,
    transform: { position: [0, 0, 0], scale: [1, 1, 1], opacity: 90 },
    data: {
      shapeKind: 'ellipse',
      size: makeProp([74, 74]),
      fillColor: makeProp('#ff7a2f'),
      fillOpacity: makeProp(0),
      strokeColor: makeProp('#ff964f'),
      strokeWidth: makeProp(2.5),
      strokeOpacity: makeProp(85),
      ops: [
        {
          type: 'trim',
          enabled: true,
          mode: 'simultaneous',
          start: makeProp(0),
          end: makeProp(100, {
            animated: true,
            keyframes: [
              makeKf(0.0, 12, { interp: 'bezier' }),
              makeKf(1.6, 100, { interp: 'bezier' }),
            ],
          }),
          offset: makeProp(0),
        },
      ],
    },
  });

  const emblemChar = createLayer('text', '印文 · 匠', 15.0, {
    id: 'emb_txt',
    is3d: false,
    transform: { position: [0, 2, 0], opacity: 92 },
    data: {
      text: '匠',
      fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif',
      fontWeight: 900,
      fontSize: makeProp(34),
      fillColor: makeProp('#ffb37a'),
      strokeWidth: makeProp(0),
    },
  });
  emblemComp.layers.push(emblemChar, emblemRing);

  // ---------- 2. Procedural Geometry Node Graph (shared fan-out!) ----------
  const ng = createDefaultNodeGraph('ng_main');
  ng.name = '锻字几何管线';
  const nText = createNode('textGlyph', 26, 46, { label: '文字字形源', text: '钟', height: 2.55 }, 'nd_text');
  const nExtrude = createNode('extrude', 228, 12, { label: '倒角挤出', depth: 0.92, bevelSize: 0.06, bevelDepth: 0.06, subdivide: 0.28 }, 'nd_extrude');
  const nField = createNode('fieldSource', 228, 108, { label: '锤击凹陷场', fieldType: 'falloff', pos: [0.46, 0.56, 0.42], radius: 1.25, strength: 0.0, dir: [-0.08, -0.35, -1.0] }, 'nd_field');
  const nDeform = createNode('deform', 452, 48, { label: '实体锻压变形', bendAngle: 0, twistAngle: 0 }, 'nd_deform');
  const nOutDisp = createNode('outputDisplay', 690, 4, { label: '显示 · 三维字块' }, 'nd_out_disp');
  const nOutEmit = createNode('outputEmit', 690, 68, { label: '发射 · 火星表面' }, 'nd_out_emit');
  const nOutCol = createNode('outputCollide', 690, 132, { label: '碰撞 · 实体网格' }, 'nd_out_col');

  ng.nodes.push(nText, nExtrude, nField, nDeform, nOutDisp, nOutEmit, nOutCol);
  connectNodes(ng, nText.id, 'geo', nExtrude.id, 'geo');
  connectNodes(ng, nExtrude.id, 'mesh', nDeform.id, 'mesh');
  connectNodes(ng, nField.id, 'field', nDeform.id, 'field');
  // Single geometry output fans out to Display, Particle Emitter, AND Collider!
  connectNodes(ng, nDeform.id, 'mesh', nOutDisp.id, 'geo');
  connectNodes(ng, nDeform.id, 'mesh', nOutEmit.id, 'geo');
  connectNodes(ng, nDeform.id, 'mesh', nOutCol.id, 'geo');

  // ---------- 3. Main Composition: 「主合成 · 锻字」 (15.0s) ----------
  const mainComp = createComp('主合成 · 锻字', {
    id: 'comp_main',
    width: 1280,
    height: 720,
    fps: 30,
    duration: 15.0,
    workStart: 0.0,
    workEnd: 15.0,
    bgColor: '#0b0e13',
    motionBlur: true,
    shutterAngle: 105,
    shutterPhase: -52,
    markers: [
      { t: 0.0, label: '一·写成', color: '#4da6ff' },
      { t: 3.4, label: '二·成块', color: '#f59e0b' },
      { t: 6.8, label: '三·锻打', color: '#ef4444' },
      { t: 7.35, label: '锤击1', color: '#ff8133' },
      { t: 8.60, label: '锤击2', color: '#ff8133' },
      { t: 9.95, label: '重锤', color: '#fde047' },
      { t: 11.2, label: '四·冷却', color: '#38bdf8' },
    ],
  });

  // Expression controller Null layer (drives camera shock wiggle + glow flash!)
  const ctrlNull = createLayer('null', '控制器', 15.0, {
    id: 'layer_ctrl',
    is3d: true,
    transform: {
      rotation: 0,
      position: [0, 0, 0],
    },
  });
  ctrlNull.transform.rotation = makeProp(0, {
    label: '冲击强度',
    animated: true,
    keyframes: [
      makeKf(0.0, 0, { interp: 'linear' }),
      makeKf(7.28, 0, { interp: 'linear' }),
      makeKf(7.36, 14, { interp: 'bezier' }),
      makeKf(7.90, 0, { interp: 'bezier' }),
      makeKf(8.54, 0, { interp: 'linear' }),
      makeKf(8.62, 22, { interp: 'bezier' }),
      makeKf(9.20, 0, { interp: 'bezier' }),
      makeKf(9.88, 0, { interp: 'linear' }),
      makeKf(9.96, 36, { interp: 'bezier' }),
      makeKf(10.85, 0, { interp: 'bezier' }),
      makeKf(15.0, 0, { interp: 'linear' }),
    ],
  });

  // Editable source Text layer (change this char to regenerate EVERYTHING!)
  const heroTextSrc = createLayer('text', '文字源 · 钟', 15.0, {
    id: 'layer_text_src',
    visible: false, // drives 3D extrusion & stroke write-on nodes
    is3d: false,
    data: {
      text: '钟',
      fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif',
      fontWeight: 900,
      fontSize: makeProp(120),
      exportGlyphContours: true,
    },
  });

  // Main Camera — choreographed across the 4 stages + expression micro-shake!
  const camera = createLayer('camera', '主摄像机', 15.0, {
    id: 'layer_cam',
    is3d: true,
    transform: {
      position: [0, 0.85, 6.9],
    },
    data: {
      target: makeProp([0, 0.08, 0], {
        animated: true,
        spatial: true,
        keyframes: [
          makeKf(0.0,  [0, 0.08, 0], { interp: 'bezier' }),
          makeKf(3.4,  [0, 0.08, 0], { interp: 'bezier' }),
          makeKf(6.8,  [0.14, 0.22, 0.0], { interp: 'bezier' }),
          makeKf(9.95, [0.18, 0.26, 0.12], { interp: 'bezier' }),
          makeKf(11.6, [0.05, 0.12, 0.0], { interp: 'bezier' }),
          makeKf(13.5, [0.0, 0.06, 0.0], { interp: 'bezier' }),
          makeKf(15.0, [0.0, 0.06, 0.0], { interp: 'bezier' }),
        ],
      }),
      fov: makeProp(35, {
        animated: true,
        keyframes: [
          makeKf(0.0, 34, { interp: 'bezier' }),
          makeKf(6.8, 36, { interp: 'bezier' }),
          makeKf(9.95, 35, { interp: 'bezier' }),
          makeKf(13.5, 35, { interp: 'bezier' }),
        ],
      }),
      focusDistance: makeProp(6.8, {
        animated: true,
        keyframes: [
          makeKf(0.0, 6.8, { interp: 'bezier' }),
          makeKf(5.5, 6.2, { interp: 'bezier' }),
          makeKf(9.95, 6.0, { interp: 'bezier' }),
          makeKf(13.5, 6.4, { interp: 'bezier' }),
        ],
      }),
      aperture: makeProp(0.05, {
        animated: true,
        keyframes: [
          makeKf(0.0, 0.03, { interp: 'bezier' }),
          makeKf(3.5, 0.06, { interp: 'bezier' }),
          makeKf(9.95, 0.10, { interp: 'bezier' }),
          makeKf(12.2, 0.06, { interp: 'bezier' }),
          makeKf(13.6, 0.04, { interp: 'bezier' }),
        ],
      }),
      isActive: true,
    },
  });
  camera.transform.position = makeProp([0.0, 0.9, 6.8], {
    label: '位置',
    kind: 'vec3',
    spatial: true,
    animated: true,
    expression: 'wiggle(10, thisComp.layer("控制器").transform.rotation * 0.0028)',
    exprEnabled: true,
    keyframes: [
      makeKf(0.0,  [-0.55, 1.05, 6.75], { interp: 'bezier', outTan: [0.4, -0.1, -0.2] }),
      makeKf(3.3,  [0.25,  0.75, 6.55], { interp: 'bezier', inTan: [-0.3, 0.1, 0.1], outTan: [0.7, -0.1, -0.4] }),
      makeKf(5.6,  [-1.95, 0.72, 6.15], { interp: 'bezier', inTan: [0.5, 0.1, 0.2], outTan: [0.4, 0.2, -0.3] }),
      makeKf(6.8,  [-1.45, 1.32, 6.25], { interp: 'bezier' }),
      makeKf(9.75, [-1.20, 1.26, 5.95], { interp: 'bezier' }),
      makeKf(10.6, [-1.42, 1.24, 6.15], { interp: 'bezier' }),
      makeKf(13.5, [-1.52, 1.28, 6.35], { interp: 'bezier' }),
      makeKf(15.0, [-1.52, 1.28, 6.35], { interp: 'bezier' }),
    ],
  });

  // Lights: Primary shadow-casting key + warm forge point + cool rim!
  const keyLight = createLayer('light', '主光 · 暖白平行光', 15.0, {
    id: 'layer_light_key',
    is3d: true,
    transform: { position: [4.8, 7.2, 5.4] },
    data: {
      lightType: 'directional',
      color: makeProp('#fff0dc'),
      intensity: makeProp(2.35, {
        animated: true,
        keyframes: [
          makeKf(0.0, 1.4, { interp: 'bezier' }),
          makeKf(4.0, 2.2, { interp: 'bezier' }),
          makeKf(9.95, 2.6, { interp: 'bezier' }),
          makeKf(13.2, 2.45, { interp: 'bezier' }),
        ],
      }),
      target: makeProp([0, 0, 0]),
      castShadow: true,
      shadowBias: 0.0022,
    },
  });

  const rimLight = createLayer('light', '轮廓光 · 冷青边光', 15.0, {
    id: 'layer_light_rim',
    is3d: true,
    transform: { position: [-5.2, 3.2, -3.5] },
    data: {
      lightType: 'directional',
      color: makeProp('#7cc0ff'),
      intensity: makeProp(2.35),
      target: makeProp([0, 0.2, 0]),
      castShadow: false,
    },
  });

  const forgePoint = createLayer('light', '炉火点光源', 15.0, {
    id: 'layer_light_forge',
    is3d: true,
    transform: { position: [0.55, 0.65, 2.1] },
    data: {
      lightType: 'point',
      color: makeProp('#ff681e'),
      intensity: makeProp(0.6, {
        animated: true,
        expression: 'value + thisComp.layer("控制器").transform.rotation * 0.055',
        exprEnabled: true,
        keyframes: [
          makeKf(0.0, 0.45, { interp: 'bezier' }),
          makeKf(3.5, 0.75, { interp: 'bezier' }),
          makeKf(6.5, 1.55, { interp: 'bezier' }),
          makeKf(10.0, 1.95, { interp: 'bezier' }),
          makeKf(13.0, 0.35, { interp: 'bezier' }),
          makeKf(15.0, 0.22, { interp: 'bezier' }),
        ],
      }),
      castShadow: false,
    },
  });

  // Hammer Arm Pivot (Null parent demonstrating nested hierarchy!)
  const hammerPivot = createLayer('null', '锤臂枢轴 (父级)', 15.0, {
    id: 'layer_hammer_pivot',
    is3d: true,
    inPoint: 5.2,
    outPoint: 12.6,
    transform: {
      position: [2.52, 0.96, 0.30],
      rotation: -58,
    },
  });
  hammerPivot.transform.rotation = makeProp(-58, {
    label: 'Z 旋转',
    animated: true,
    keyframes: [
      // Enter & pull back into anticipation
      makeKf(5.30, -82, { interp: 'bezier' }),
      makeKf(6.75, -46, { interp: 'bezier' }),
      // Strike 1 (7.35s)
      makeKf(7.16, -54, { interp: 'bezier' }), // wind-up
      makeKf(7.35, -3,  { interp: 'bezier' }), // slam!
      makeKf(7.42, -1,  { interp: 'linear' }), // contact hold
      makeKf(7.66, -24, { interp: 'bezier' }), // recoil
      // Strike 2 (8.60s)
      makeKf(8.40, -60, { interp: 'bezier' }), // higher wind-up
      makeKf(8.60, -1,  { interp: 'bezier' }), // slam!
      makeKf(8.68, 1,   { interp: 'linear' }),
      makeKf(8.98, -28, { interp: 'bezier' }), // recoil
      // Strike 3 — HERO CLIMAX (9.95s)
      makeKf(9.62, -68, { interp: 'bezier' }), // dramatic hold!
      makeKf(9.78, -68, { interp: 'bezier' }),
      makeKf(9.95, 2,   { interp: 'bezier' }), // thunderous slam!
      makeKf(10.05, 3,  { interp: 'linear' }),
      makeKf(10.42, -22, { interp: 'bezier' }), // follow-through
      // Lift & exit
      makeKf(11.35, -52, { interp: 'bezier' }),
      makeKf(12.50, -88, { interp: 'bezier' }),
    ],
  });

  // Hammer 3D solid (child of 锤臂枢轴!)
  const hammer = createLayer('mesh3d', '锻锤 · 重锤实体', 15.0, {
    id: 'layer_hammer',
    parentId: hammerPivot.id,
    inPoint: 5.2,
    outPoint: 12.6,
    motionBlur: true,
    transform: {
      position: [-2.05, 0.0, 0.0],
      rotation: -90,
      scale: [0.82, 0.82, 0.82],
    },
    data: {
      source: 'hammer',
      castShadow: true,
      receiveShadow: true,
      useFields: false,
      material: {
        baseColor: makeProp('#2e343e'),
        metallic: makeProp(0.92),
        roughness: makeProp(0.28),
        emissiveColor: makeProp('#ff5e14'),
        emissiveStrength: makeProp(0.03, {
          animated: true,
          keyframes: [
            makeKf(7.28, 0.02),
            makeKf(7.37, 0.16),
            makeKf(8.52, 0.04),
            makeKf(8.62, 0.22),
            makeKf(9.88, 0.05),
            makeKf(9.98, 0.34),
            makeKf(11.6, 0.02),
          ],
        }),
        opacity: makeProp(1.0),
        textureStyle: 'brushed',
      },
    },
  });

  // Stage 1: Stroke Write-On layer (Trim Paths along real 9 strokes of 「钟」!)
  const strokesLayer = createLayer('mesh3d', '笔画写字 · 钟', 15.0, {
    id: 'layer_strokes',
    inPoint: 0.0,
    outPoint: 4.1,
    motionBlur: false,
    transform: {
      position: [0, 0.04, 0.0],
      opacity: 100,
    },
    data: {
      source: 'strokes',
      sourceLayerId: heroTextSrc.id,
      textChar: '钟',
      strokeRadius: 0.058,
      castShadow: true,
      receiveShadow: false,
      useFields: false,
      strokeReveal: makeProp(0.09, {
        label: '笔画显现',
        animated: true,
        keyframes: [
          makeKf(0.0,  0.11, { interp: 'linear' }), // Frame 0 already glowing & alive!
          makeKf(3.25, 1.00, { interp: 'bezier' }),
          makeKf(4.10, 1.00, { interp: 'linear' }),
        ],
      }),
      material: {
        baseColor: makeProp('#ffba78'),
        metallic: makeProp(0.30),
        roughness: makeProp(0.20),
        emissiveColor: makeProp('#ff7422'),
        emissiveStrength: makeProp(0.95, {
          animated: true,
          keyframes: [
            makeKf(0.0,  0.95, { interp: 'linear' }),
            makeKf(3.1,  1.05, { interp: 'bezier' }),
            makeKf(3.85, 0.0,  { interp: 'bezier' }),
          ],
        }),
        opacity: makeProp(1.0, {
          animated: true,
          keyframes: [
            makeKf(0.0,  1.0),
            makeKf(3.20, 1.0),
            makeKf(3.85, 0.0),
          ],
        }),
        textureStyle: 'none',
      },
    },
  });

  // Hero 3D Extruded Solid driven by LIVE Node Graph + Spatial Deformation Field!
  const heroMesh = createLayer('mesh3d', '三维字块 · 钟 (节点)', 15.0, {
    id: 'layer_hero',
    inPoint: 2.75,
    outPoint: 15.0,
    motionBlur: true,
    transform: {
      position: [0, 0.04, 0.0],
      rotationY: 0,
      scale: [1, 1, 1],
    },
    fields: [
      {
        id: 'fld_indent',
        type: 'falloff',
        enabled: true,
        radial: false,
        dir: [-0.14, -0.45, -0.88],
        pos: makeProp([0.48, 0.54, 0.48], { label: '场位置' }),
        radius: makeProp(0.76, { label: '场半径' }),
        strength: makeProp(0.0, {
          label: '锤击压痕',
          animated: true,
          keyframes: [
            makeKf(2.75, 0.00, { interp: 'linear' }),
            makeKf(7.32, 0.00, { interp: 'linear' }),
            makeKf(7.37, 0.12, { interp: 'bezier' }), // Strike 1 dent!
            makeKf(7.60, 0.08, { interp: 'bezier' }),
            makeKf(8.56, 0.08, { interp: 'linear' }),
            makeKf(8.62, 0.20, { interp: 'bezier' }), // Strike 2 deeper dent!
            makeKf(8.92, 0.14, { interp: 'bezier' }),
            makeKf(9.90, 0.14, { interp: 'linear' }),
            makeKf(9.97, 0.30, { interp: 'bezier' }), // Climax permanent dent!
            makeKf(10.50, 0.20, { interp: 'bezier' }),
            makeKf(15.0, 0.19, { interp: 'linear' }), // Sculpted forged mark stays!
          ],
        }),
      },
      {
        id: 'fld_vortex',
        type: 'vortex',
        enabled: true,
        axis: [0, 1, 0],
        pos: makeProp([0.0, 0.2, 0.0], { label: '旋涡中心' }),
        radius: makeProp(3.6, { label: '旋涡半径' }),
        strength: makeProp(0.08, {
          label: '热浪旋涡',
          animated: true,
          keyframes: [
            makeKf(2.75, 0.0, { interp: 'linear' }),
            makeKf(6.6,  0.04, { interp: 'bezier' }),
            makeKf(9.95, 0.09, { interp: 'bezier' }),
            makeKf(12.8, 0.0,  { interp: 'bezier' }),
          ],
        }),
      },
    ],
    data: {
      source: 'node',
      nodeGraphId: 'ng_main',
      sourceLayerId: heroTextSrc.id,
      textChar: '钟',
      castShadow: true,
      receiveShadow: true,
      useFields: true,
      extrudeDepth: makeProp(0.10, {
        label: '挤出深度',
        animated: true,
        keyframes: [
          makeKf(2.75, 0.10, { interp: 'bezier' }),
          makeKf(5.35, 0.96, { interp: 'bezier' }),
          makeKf(7.37, 0.88, { interp: 'bezier' }),
          makeKf(8.62, 0.84, { interp: 'bezier' }),
          makeKf(9.97, 0.78, { interp: 'bezier' }),
          makeKf(10.6, 0.82, { interp: 'bezier' }),
          makeKf(15.0, 0.82, { interp: 'linear' }),
        ],
      }),
      bevelSize: makeProp(0.025, {
        label: '倒角宽度',
        animated: true,
        keyframes: [
          makeKf(2.75, 0.02, { interp: 'bezier' }),
          makeKf(5.35, 0.068, { interp: 'bezier' }),
          makeKf(15.0, 0.068, { interp: 'linear' }),
        ],
      }),
      bendAngle: makeProp(0, {
        label: '弯曲角度',
        animated: true,
        keyframes: [
          makeKf(7.30, 0),
          makeKf(7.38, 6.5),
          makeKf(7.70, 0),
          makeKf(8.56, 0),
          makeKf(8.64, 10),
          makeKf(9.05, 0),
          makeKf(9.90, 0),
          makeKf(9.99, 15),
          makeKf(10.65, 2.5),
          makeKf(15.0, 1.5),
        ],
      }),
      twistAngle: makeProp(0, {
        label: '扭转角度',
        animated: true,
        keyframes: [
          makeKf(7.30, 0),
          makeKf(7.38, -5),
          makeKf(7.80, 0),
          makeKf(8.56, 0),
          makeKf(8.64, -8),
          makeKf(9.10, 0),
          makeKf(9.90, 0),
          makeKf(9.99, -12),
          makeKf(10.75, -1.5),
          makeKf(15.0, 0),
        ],
      }),
      material: {
        baseColor: makeProp('#b8c3cf', {
          animated: true,
          keyframes: [
            makeKf(2.75, '#7e6a5e', { interp: 'bezier' }),
            makeKf(5.60, '#d87638', { interp: 'bezier' }),
            makeKf(9.95, '#ff9c4a', { interp: 'bezier' }),
            makeKf(12.2, '#7d7370', { interp: 'bezier' }),
            makeKf(13.6, '#b8c4d2', { interp: 'bezier' }),
            makeKf(15.0, '#b8c4d2', { interp: 'linear' }),
          ],
        }),
        metallic: makeProp(0.92, {
          animated: true,
          keyframes: [
            makeKf(2.75, 0.72, { interp: 'bezier' }),
            makeKf(6.50, 0.55, { interp: 'bezier' }),
            makeKf(12.8, 0.94, { interp: 'bezier' }),
          ],
        }),
        roughness: makeProp(0.24, {
          animated: true,
          keyframes: [
            makeKf(2.75, 0.42, { interp: 'bezier' }),
            makeKf(6.50, 0.34, { interp: 'bezier' }),
            makeKf(9.95, 0.22, { interp: 'bezier' }),
            makeKf(13.4, 0.22, { interp: 'bezier' }),
          ],
        }),
        emissiveColor: makeProp('#ff6414', {
          animated: true,
          keyframes: [
            makeKf(2.75, '#ff8833'),
            makeKf(6.50, '#ff6818'),
            makeKf(9.95, '#ffaa44'),
            makeKf(12.4, '#b82c08'),
            makeKf(14.0, '#441608'),
          ],
        }),
        emissiveStrength: makeProp(0.1, {
          animated: true,
          keyframes: [
            makeKf(2.75, 0.15, { interp: 'bezier' }),
            makeKf(4.20, 0.75, { interp: 'bezier' }),
            makeKf(6.60, 1.48, { interp: 'bezier' }),
            makeKf(7.37, 1.85, { interp: 'bezier' }),
            makeKf(8.62, 2.05, { interp: 'bezier' }),
            makeKf(9.97, 2.55, { interp: 'bezier' }),
            makeKf(11.4, 0.95, { interp: 'bezier' }),
            makeKf(12.8, 0.22, { interp: 'bezier' }),
            makeKf(13.8, 0.04, { interp: 'bezier' }),
            makeKf(15.0, 0.02, { interp: 'linear' }),
          ],
        }),
        opacity: makeProp(0.0, {
          animated: true,
          keyframes: [
            makeKf(2.75, 0.0),
            makeKf(3.40, 1.0),
            makeKf(15.0, 1.0),
          ],
        }),
        textureStyle: 'brushed',
      },
    },
  });

  // Heavy Anvil Deck Plane (receives real PCF shadows with holes + particle bounce!)
  const anvil = createLayer('mesh3d', '铁砧工作台', 15.0, {
    id: 'layer_anvil',
    is3d: true,
    transform: { position: [0, -1.28, 0] },
    data: {
      source: 'plane',
      planeSize: [22, 22],
      castShadow: false,
      receiveShadow: true,
      useFields: false,
      material: {
        baseColor: makeProp('#1c2129'),
        metallic: makeProp(0.65),
        roughness: makeProp(0.46),
        emissiveColor: makeProp('#ff5511'),
        emissiveStrength: makeProp(0.0),
        opacity: makeProp(1.0),
        textureStyle: 'anvil',
      },
    },
  });

  // Particles 1: Welding tip sparks during Stage 1 write-on!
  const weldSparks = createLayer('particle', '粒子 · 焊笔火花', 15.0, {
    id: 'layer_p_weld',
    inPoint: 0.0,
    outPoint: 4.5,
    data: {
      seed: 1031,
      emitterType: 'curve',
      emitterLayerId: strokesLayer.id,
      emitRate: makeProp(38, {
        animated: true,
        keyframes: [
          makeKf(0.0, 32),
          makeKf(3.2, 48),
          makeKf(3.35, 0),
        ],
      }),
      bursts: [],
      speed: makeProp(2.6),
      direction: [0.1, 0.7, 0.5],
      spreadAngle: 85,
      life: makeProp(0.75),
      drag: makeProp(0.8),
      gravity: makeProp(-7.8),
      sizeStart: 0.06,
      sizeEnd: 0.012,
      colorStart: '#fff9df',
      colorMid: '#ffab40',
      colorEnd: '#7a1f06',
      useFields: false,
      colliderLayerIds: [],
      collidePlaneY: -1.26,
      bounce: 0.55,
      friction: 0.25,
      secondaryCount: 1,
      trailLength: 0.12,
      trailWidth: 0.024,
      maxParticles: 240,
    },
  });

  // Particles 2: Hero Hammer Strike Spark Cascades (bouncing off deformed 「钟」 & anvil!)
  const forgeSparks = createLayer('particle', '粒子 · 锻打火星', 15.0, {
    id: 'layer_p_forge',
    inPoint: 3.0,
    outPoint: 15.0,
    data: {
      seed: 7741,
      emitterType: 'surface',
      emitterLayerId: heroMesh.id,
      emitRegion: [0.46, 0.55, 0.35, 0.95],
      emitRate: makeProp(12, {
        animated: true,
        keyframes: [
          makeKf(3.0, 6),
          makeKf(6.5, 22),
          makeKf(11.0, 14),
          makeKf(12.8, 2),
          makeKf(13.6, 0),
        ],
      }),
      bursts: [
        { t: 7.34, count: 72, pos: [0.46, 0.56, 0.44], radius: 0.28, speed: 3.4, dir: [-0.35, 0.45, 0.55], lifeMul: 1.15, sizeMul: 1.15 },
        { t: 8.59, count: 105, pos: [0.46, 0.56, 0.46], radius: 0.30, speed: 3.9, dir: [-0.25, 0.52, 0.62], lifeMul: 1.25, sizeMul: 1.25 },
        { t: 9.94, count: 170, pos: [0.46, 0.58, 0.48], radius: 0.34, speed: 4.3, dir: [-0.15, 0.42, 0.72], lifeMul: 1.4, sizeMul: 1.35 },
      ],
      speed: makeProp(2.9),
      direction: [0, 0.45, 0.5],
      spreadAngle: 122,
      life: makeProp(1.45),
      drag: makeProp(0.95),
      gravity: makeProp(-6.8),
      sizeStart: 0.048,
      sizeEnd: 0.010,
      colorStart: '#fff1b8',
      colorMid: '#ff7b1a',
      colorEnd: '#5a1204',
      useFields: true, // Shared 2.8 fields affect BOTH vertices & sparks!
      colliderLayerIds: [heroMesh.id],
      collidePlaneY: -1.26,
      bounce: 0.58,
      friction: 0.22,
      secondaryCount: 2,
      trailLength: 0.20,
      trailWidth: 0.018,
      maxParticles: 480,
    },
  });

  // Adjustment Layer: Expression-driven forge bloom & impact flash!
  const adjGlow = createLayer('adjustment', '调整层 · 淬火辉光', 15.0, {
    id: 'layer_adj',
    transform: { opacity: 100 },
    effects: [
      {
        id: 'fx_adj_glow',
        type: 'glow',
        enabled: true,
        threshold: makeProp(0.72),
        intensity: makeProp(0.24, {
          expression: '0.16 + thisComp.layer("控制器").transform.rotation * 0.011',
          exprEnabled: true,
        }),
        radius: makeProp(16),
        color: '#ff7a24',
        flash: 0.0,
      },
    ],
  });

  // Subtle corner precomp seal badge (top-right safe area, never obstructs central hero!)
  const precompBadge = createLayer('precomp', '预合成 · 锻印徽记', 15.0, {
    id: 'layer_precomp_badge',
    is3d: false,
    transform: {
      position: [528, -248, 0],
      scale: [0.85, 0.85, 1],
      opacity: 0,
    },
    data: {
      compId: emblemComp.id,
      timeRemapEnabled: false,
      timeRemap: makeProp(0),
    },
  });
  precompBadge.transform.opacity = makeProp(0, {
    animated: true,
    keyframes: [
      makeKf(0.0, 0),
      makeKf(12.2, 0),
      makeKf(13.2, 85),
      makeKf(15.0, 85),
    ],
  });

  // Subtle phase subtitle text layer with real per-character animator (bottom-left corner!)
  const titleSub = createLayer('text', '字幕 · 锻字阶段铭', 15.0, {
    id: 'layer_sub_title',
    is3d: false,
    transform: {
      position: [-470, 292, 0],
      opacity: 82,
    },
    data: {
      text: '锻字 · 铸钟',
      fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif',
      fontWeight: 700,
      fontSize: makeProp(24),
      tracking: makeProp(6),
      align: 'left',
      fillColor: makeProp('#e6d7c3'),
      strokeColor: makeProp('#ff8133'),
      strokeWidth: makeProp(0),
      animator: {
        enabled: true,
        unit: 'char',
        start: makeProp(0, {
          animated: true,
          keyframes: [
            makeKf(0.0, 100),
            makeKf(1.2, 100),
          ],
        }),
        end: makeProp(100),
        offset: makeProp(0, {
          animated: true,
          keyframes: [
            makeKf(0.0, -45),
            makeKf(1.1, 105),
          ],
        }),
        softness: makeProp(22),
        position: makeProp([0, 12]),
        rotation: makeProp(0),
        scale: makeProp(0.85),
        opacity: makeProp(0),
      },
    },
  });

  // 3 Built-in Procedural Audio Layers synced to the exact hammer strikes!
  const audioFurnace = createLayer('audio', '音色 · 炉火底噪', 15.0, {
    id: 'layer_aud_furnace',
    data: {
      synthType: 'furnace',
      volume: makeProp(0.42),
      pitch: makeProp(1.0),
      brightness: 0.4,
      decay: 2.0,
      events: [],
    },
  });

  const audioAnvil = createLayer('audio', '音色 · 铁砧重锤', 15.0, {
    id: 'layer_aud_anvil',
    data: {
      synthType: 'anvil',
      volume: makeProp(0.88),
      pitch: makeProp(1.0),
      brightness: 0.85,
      decay: 1.9,
      events: [
        { t: 7.35, gain: 0.72, pitch: 1.06 },
        { t: 8.60, gain: 0.86, pitch: 0.96 },
        { t: 9.95, gain: 1.00, pitch: 0.84 },
      ],
    },
  });

  const audioArc = createLayer('audio', '音色 · 锻弧音效', 15.0, {
    id: 'layer_aud_arc',
    data: {
      synthType: 'swell',
      volume: makeProp(0.55),
      pitch: makeProp(1.0),
      brightness: 0.75,
      decay: 2.4,
      events: [
        { t: 0.25, gain: 0.45, pitch: 1.2, dur: 2.8 },
        { t: 3.60, gain: 0.65, pitch: 0.9, dur: 2.9 },
        { t: 11.40, gain: 0.50, pitch: 1.4, dur: 2.8 },
      ],
    },
  });

  // Layer stack order (topmost UI row first — AE convention!)
  mainComp.layers.push(
    titleSub,
    precompBadge,
    adjGlow,
    ctrlNull,
    camera,
    keyLight,
    rimLight,
    forgePoint,
    hammer,
    hammerPivot,
    forgeSparks,
    weldSparks,
    strokesLayer,
    heroMesh,
    anvil,
    heroTextSrc,
    audioAnvil,
    audioArc,
    audioFurnace,
  );

  const project = createProject('锻字 · 默认示例工程', {
    comp: mainComp,
    comps: [mainComp, emblemComp],
    nodeGraphs: [ng],
  });
  project.activeCompId = mainComp.id;
  project.activeNodeGraphId = ng.id;

  return project;
}
