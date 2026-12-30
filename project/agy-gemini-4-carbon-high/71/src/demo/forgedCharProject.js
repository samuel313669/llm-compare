// Default 15-Second Flagship Showcase Project: 「锻字」 (Forging the Character)
// Built 100% from editable Compositions, Layers, Keyframes, Bezier Curves, Expressions,
// Procedural Node Graph (1-to-3 multi-consumer branching), Spatial Impact Fields,
// 3D Extruded Solid + PBR Materials + Shadows + Camera DoF, Deforming Surface Particles & Collisions,
// Precomp + Adjustment Layer + Masks + Effects + Motion Blur, and Procedural Audio Layers.

import { createAnimProp } from '../core/animation.js';
import { createNode, connectNodes } from '../core/nodes.js';
import {
  createComposition,
  createLayer,
  createMask,
  createEffect
} from '../core/model.js';

const EZ_IN = [0.6667, 1.0];
const EZ_OUT = [0.3333, 0.0];
const FAST_ACCEL_OUT = [0.55, 0.02];
const FAST_ACCEL_IN = [0.88, 1.0];

function kf(time, value, inInterp = 'bezier', outInterp = 'bezier', inEase = EZ_IN, outEase = EZ_OUT, spatialIn = null, spatialOut = null) {
  return {
    time,
    value,
    inInterp,
    outInterp,
    inEase,
    outEase,
    spatialIn,
    spatialOut
  };
}

export function createEmptyProject() {
  const comp = createComposition({
    id: 'comp_empty_main',
    name: '主合成 1',
    width: 1280,
    height: 720,
    fps: 30,
    duration: 10,
    workAreaStart: 0,
    workAreaEnd: 10,
    bgColor: [0.06, 0.065, 0.08],
    layers: []
  });
  return {
    name: '未命名动效工程',
    activeCompId: comp.id,
    comps: [comp]
  };
}

export function createForgedCharacterDemoProject() {
  // =========================================================================
  // 1. Sub-Composition (Precomp): 「预合成 - 熔炉火纹底板」
  // Uses Shape Layer + Repeater + Trim Paths + Boolean Subtract + Expression loopOut("cycle")
  // =========================================================================
  const runeRingLayer = createLayer('shape', { width: 512, height: 512, duration: 15 }, {
    id: 'lyr_rune_ring',
    name: '熔炉阵列火纹环',
    threeD: false,
    position: [256, 256, 0],
    fillEnabled: true,
    fillColor: [1.0, 0.42, 0.08],
    fillOpacity: 85,
    strokeEnabled: true,
    strokeColor: [1.0, 0.76, 0.28],
    strokeWidth: 2.5,
    items: [
      {
        id: 'shp_rune_spoke',
        type: 'rect',
        name: '火纹齿块',
        enabled: true,
        isHole: false,
        position: createAnimProp([0, -172]),
        size: createAnimProp([24, 52]),
        roundness: createAnimProp(4)
      },
      {
        id: 'shp_rune_cut',
        type: 'ellipse',
        name: '内嵌镂空孔',
        enabled: true,
        isHole: false,
        position: createAnimProp([0, -172]),
        size: createAnimProp([10, 20]),
        roundness: createAnimProp(0)
      }
    ],
    operators: [
      {
        id: 'op_rune_bool',
        type: 'boolean',
        name: '布尔差集镂空',
        enabled: true,
        mode: 'subtract'
      },
      {
        id: 'op_rune_rep',
        type: 'repeater',
        name: '环形重复器 (12份)',
        enabled: true,
        copies: createAnimProp(12),
        offset: createAnimProp(0),
        anchor: createAnimProp([0, 0]),
        position: createAnimProp([0, 0]),
        scale: createAnimProp([100, 100]),
        rotation: createAnimProp(30)
      }
    ],
    effects: [
      createEffect('glow', {
        name: '火纹辉光',
        threshold: 0.25,
        radius: 22,
        intensity: 1.35,
        color: [1.0, 0.45, 0.1]
      })
    ]
  });

  // Expression loopOut("cycle") on rune ring rotation!
  runeRingLayer.transform.rotationZ = createAnimProp(0, {
    animated: true,
    keyframes: [
      kf(0, 0, 'linear', 'linear'),
      kf(5, 120, 'linear', 'linear')
    ],
    expression: 'loopOut("cycle")',
    expressionEnabled: true
  });

  const runeCoreLayer = createLayer('shape', { width: 512, height: 512, duration: 15 }, {
    id: 'lyr_rune_core',
    name: '炉心同心环',
    threeD: false,
    position: [256, 256, 0],
    fillEnabled: false,
    strokeEnabled: true,
    strokeColor: [1.0, 0.52, 0.14],
    strokeWidth: 5,
    items: [
      {
        id: 'shp_core_c1',
        type: 'ellipse',
        name: '外导流环',
        enabled: true,
        position: createAnimProp([0, 0]),
        size: createAnimProp([410, 410])
      },
      {
        id: 'shp_core_c2',
        type: 'ellipse',
        name: '内聚火环',
        enabled: true,
        position: createAnimProp([0, 0]),
        size: createAnimProp([275, 275])
      }
    ],
    operators: [
      {
        id: 'op_core_trim',
        type: 'trim',
        name: '修剪流光脉冲',
        enabled: true,
        mode: 'simultaneous',
        start: createAnimProp(0),
        end: createAnimProp(78),
        offset: createAnimProp(0, {
          animated: true,
          keyframes: [kf(0, 0, 'linear', 'linear'), kf(3, 180, 'linear', 'linear')],
          expression: 'loopOut("pingpong")',
          expressionEnabled: true
        })
      }
    ]
  });

  const runePrecomp = createComposition({
    id: 'comp_forge_rune',
    name: '预合成 - 熔炉火纹底板',
    width: 512,
    height: 512,
    fps: 30,
    duration: 15,
    workAreaStart: 0,
    workAreaEnd: 15,
    bgColor: [0, 0, 0],
    layers: [runeRingLayer, runeCoreLayer]
  });
  runePrecomp.transparentBg = true;

  // =========================================================================
  // 2. Main 15-Second Composition: 「主合成 - 锻字总成 (15s)」
  // =========================================================================
  const mainComp = createComposition({
    id: 'comp_main_forge',
    name: '主合成 - 锻字总成 (15s)',
    width: 1280,
    height: 720,
    fps: 30,
    duration: 15,
    workAreaStart: 0,
    workAreaEnd: 15,
    bgColor: [0.038, 0.042, 0.055],
    motionBlurEnabled: true,
    shutterAngle: 180,
    shutterPhase: -90,
    samples: 5,
    layers: []
  });

  // ---- Source Text Layer (Editable Hero Character: change '锻' -> '铸'/'钢'/'剑' etc. and whole film regenerates!) ----
  const charSourceLayer = createLayer('text', mainComp, {
    id: 'lyr_char_src',
    name: '锻字源文字 (可改字重新生成)',
    visible: false, // Geometry feeds live into Node Graph -> 3D Forged Block, Deformation & Particles!
    threeD: false,
    text: '锻',
    fontFamily: 'forge-stroke',
    fontSize: 255,
    fillColor: [1.0, 0.72, 0.25]
  });

  // ---- Procedural Node Graph for 「锻字」 ----
  // Pipeline: 文字转几何 -> 笔画修剪 -> 布尔并集 -> 三维挤出与倒角 -> 锻击空间场混合变形 -> 分支到 [显示实体 / 粒子发射源 / 碰撞表面]
  const nGlyph = createNode('text_glyph', 50, 140, {
    id: 'node_glyph',
    sourceLayerId: 'lyr_char_src',
    text: '锻',
    fontFamily: 'forge-stroke',
    fontSize: 255
  }, '文字转几何 [源字]');

  // Stage 1 (0.0s .. 3.55s): Stroke-by-stroke writing! Frame 0 ALREADY starts at 20% so Frame 0 is visually established!
  const nTrim = createNode('trim_geo', 260, 110, {
    id: 'node_trim',
    start: 0,
    end: 100,
    mode: 'individual',
    animEndProp: createAnimProp(100, {
      animated: true,
      keyframes: [
        kf(0.0, 20),
        kf(1.1, 46),
        kf(2.3, 76),
        kf(3.55, 100),
        kf(15.0, 100)
      ]
    })
  }, '逐笔修剪 (写成)');

  const nBoolean = createNode('boolean_geo', 475, 110, {
    id: 'node_union',
    op: 'union'
  }, '笔画布尔并集');

  // Stage 2 (3.6s .. 5.8s): Extrusion thickens flat strokes into massive 3D hot metal block!
  const nExtrude = createNode('extrude_3d', 690, 110, {
    id: 'node_extrude',
    depth: 58,
    bevel: 6.0,
    bevelSegments: 2,
    animDepthProp: createAnimProp(58, {
      animated: true,
      keyframes: [
        kf(0.0, 4.0),
        kf(3.5, 5.0),
        kf(5.6, 62.0),
        kf(7.22, 62.0),
        kf(7.32, 58.5),
        kf(8.72, 58.5),
        kf(8.82, 55.5),
        kf(10.22, 55.5),
        kf(10.34, 52.0),
        kf(15.0, 52.0)
      ]
    }),
    animBevelProp: createAnimProp(6.0, {
      animated: true,
      keyframes: [
        kf(0.0, 0.8),
        kf(3.5, 1.0),
        kf(5.6, 6.2),
        kf(10.35, 7.0),
        kf(15.0, 7.0)
      ]
    })
  }, '三维挤出与倒角 (成块)');

  // Three Hammer Impact Spatial Fields corresponding to Strike 1 (7.25s), Strike 2 (8.75s), Strike 3 (10.25s)!
  const nImpact1 = createNode('field_source', 450, 270, {
    id: 'node_impact_1',
    fieldType: 'impact',
    cx: -66,
    cy: -18,
    cz: -28,
    radius: 108,
    strength: 0,
    axisX: 0.08,
    axisY: 0.12,
    axisZ: 1.0,
    animStrengthProp: createAnimProp(0, {
      animated: true,
      keyframes: [
        kf(0.0, 0),
        kf(7.20, 0),
        kf(7.27, 21.0, 'linear', 'bezier'),
        kf(7.52, 13.5),
        kf(15.0, 13.5)
      ]
    })
  }, '一锤冲击变形场 (7.25s)');

  const nImpact2 = createNode('field_source', 450, 395, {
    id: 'node_impact_2',
    fieldType: 'impact',
    cx: -6,
    cy: 6,
    cz: -28,
    radius: 118,
    strength: 0,
    axisX: -0.05,
    axisY: 0.1,
    axisZ: 1.0,
    animStrengthProp: createAnimProp(0, {
      animated: true,
      keyframes: [
        kf(0.0, 0),
        kf(8.70, 0),
        kf(8.77, 25.0, 'linear', 'bezier'),
        kf(9.05, 16.0),
        kf(15.0, 16.0)
      ]
    })
  }, '二锤冲击变形场 (8.75s)');

  const nImpact3 = createNode('field_source', 450, 520, {
    id: 'node_impact_3',
    fieldType: 'impact',
    cx: 54,
    cy: 14,
    cz: -28,
    radius: 132,
    strength: 0,
    axisX: -0.08,
    axisY: 0.14,
    axisZ: 1.0,
    animStrengthProp: createAnimProp(0, {
      animated: true,
      keyframes: [
        kf(0.0, 0),
        kf(10.20, 0),
        kf(10.28, 32.0, 'linear', 'bezier'),
        kf(10.62, 19.5),
        kf(15.0, 19.5)
      ]
    })
  }, '三锤决胜变形场 (10.25s)');

  const nBlend12 = createNode('field_blend', 685, 315, {
    id: 'node_fblend_12',
    blendMode: 'add',
    mix: 1.0
  }, '空间场混合 A');

  const nBlendAll = createNode('field_blend', 685, 455, {
    id: 'node_fblend_all',
    blendMode: 'add',
    mix: 1.0
  }, '空间场总混合');

  const nDeform = createNode('deform_geo', 915, 220, {
    id: 'node_deform',
    bend: 0,
    twist: 0
  }, '锻击网格顶点变形');

  // 1-to-3 Multi-Consumer Branching: Display + Surface Particle Emitter + Mesh Collider!
  const nOutRender = createNode('scene_consumer', 1165, 105, {
    id: 'node_out_render',
    role: 'render',
    targetLayerId: 'lyr_forged_char'
  }, '输出①: 锻字三维渲染');

  const nOutEmitter = createNode('scene_consumer', 1165, 240, {
    id: 'node_out_emitter',
    role: 'emitter',
    targetLayerId: 'lyr_sparks'
  }, '输出②: 火星表面发射源');

  const nOutCollider = createNode('scene_consumer', 1165, 375, {
    id: 'node_out_collider',
    role: 'collider',
    targetLayerId: 'lyr_sparks'
  }, '输出③: 火星网格碰撞体');

  const nodeGraph = {
    nodes: [
      nGlyph,
      nTrim,
      nBoolean,
      nExtrude,
      nImpact1,
      nImpact2,
      nImpact3,
      nBlend12,
      nBlendAll,
      nDeform,
      nOutRender,
      nOutEmitter,
      nOutCollider
    ],
    links: []
  };

  connectNodes(nodeGraph, 'node_glyph', 'geo', 'node_trim', 'geo');
  connectNodes(nodeGraph, 'node_trim', 'geo', 'node_union', 'geoA');
  connectNodes(nodeGraph, 'node_union', 'geo', 'node_extrude', 'geo');
  connectNodes(nodeGraph, 'node_impact_1', 'field', 'node_fblend_12', 'fieldA');
  connectNodes(nodeGraph, 'node_impact_2', 'field', 'node_fblend_12', 'fieldB');
  connectNodes(nodeGraph, 'node_fblend_12', 'field', 'node_fblend_all', 'fieldA');
  connectNodes(nodeGraph, 'node_impact_3', 'field', 'node_fblend_all', 'fieldB');
  connectNodes(nodeGraph, 'node_extrude', 'geo', 'node_deform', 'geo');
  connectNodes(nodeGraph, 'node_fblend_all', 'field', 'node_deform', 'field');

  // Branch 1 geometry output & spatial fields to all 3 downstream consumers!
  connectNodes(nodeGraph, 'node_deform', 'geo', 'node_out_render', 'geo');
  connectNodes(nodeGraph, 'node_deform', 'geo', 'node_out_emitter', 'geo');
  connectNodes(nodeGraph, 'node_deform', 'field', 'node_out_emitter', 'field');
  connectNodes(nodeGraph, 'node_deform', 'geo', 'node_out_collider', 'geo');

  mainComp.nodeGraph = nodeGraph;

  // ---- Camera Controller Null (with damped impact shake Expression!) & 3D Camera with DoF ----
  const camCtrlLayer = createLayer('null', mainComp, {
    id: 'lyr_cam_ctrl',
    name: '摄像机震动与呼吸控制器',
    threeD: true,
    position: [640, 360, 0]
  });
  // Clean AE expression using time, value, sin/cos, linear() so impact shake hits at 7.25s, 8.75s, 10.25s and stops 100% still after 13.5s!
  camCtrlLayer.transform.position = createAnimProp([640, 360, 0], {
    isSpatial: true,
    expressionEnabled: true,
    expression: [
      'var s1 = (time > 7.24 && time < 7.85) ? Math.exp(-(time - 7.24) * 8.5) * 14 : 0;',
      'var s2 = (time > 8.74 && time < 9.35) ? Math.exp(-(time - 8.74) * 8.0) * 18 : 0;',
      'var s3 = (time > 10.24 && time < 11.05) ? Math.exp(-(time - 10.24) * 7.2) * 25 : 0;',
      'var amp = s1 + s2 + s3;',
      'var breath = linear(time, 12.2, 13.6, 1, 0) * 2.5;',
      'value + [Math.sin(time * 47) * amp + Math.sin(time * 1.4) * breath, Math.cos(time * 53) * amp * 1.15, 0]'
    ].join('\n')
  });

  const cameraLayer = createLayer('camera', mainComp, {
    id: 'lyr_main_cam',
    name: '主镜头三维摄像机',
    parentId: 'lyr_cam_ctrl'
  });
  // Relative to camCtrlLayer ([640, 360, 0]): local [0, 0, -750] = world [640, 360, -750]!
  // Wait: let's keep camera unparented OR parented cleanly around [640,360,0]:
  // Since camCtrlLayer is at [640, 360, 0], camera local position [x, y, z] maps to world [640+x, 360+y, z]!
  cameraLayer.transform.position = createAnimProp([0, -18, -745], {
    isSpatial: true,
    animated: true,
    keyframes: [
      // Stage 1 (写成): Front-slightly-angled medium shot so strokes are crystal clear
      kf(0.0, [-28, -16, -740], 'bezier', 'bezier', EZ_IN, EZ_OUT, [0, 0, 0], [18, -8, 15]),
      kf(3.5, [22, -24, -705], 'bezier', 'bezier', EZ_IN, EZ_OUT, [-15, 4, -10], [-65, -25, 40]),
      // Stage 2 (成块): Orbit smoothly to 3/4 oblique perspective revealing 3D extruded metal thickness!
      kf(5.8, [-235, -92, -645], 'bezier', 'bezier', EZ_IN, EZ_OUT, [50, 18, -20], [15, -10, 20]),
      // Stage 3 (锻打高潮): Close-medium dramatic angles framing hammer blows, deformation & flying sparks
      kf(7.1, [-205, -75, -585], 'bezier', 'bezier', EZ_IN, EZ_OUT, [-10, 0, -10], [45, 5, 10]),
      kf(8.6, [185, -82, -575], 'bezier', 'bezier', EZ_IN, EZ_OUT, [-45, 0, -10], [20, -8, 15]),
      kf(10.2, [215, -62, -550], 'bezier', 'bezier', EZ_IN, EZ_OUT, [-15, -5, -10], [-30, 10, -25]),
      // Stage 4 (冷却定型): Glide to composed heroic 3/4 portrait and STOP COMPLETELY STILL for 13.7s..15.0s!
      kf(13.7, [-118, -38, -685], 'bezier', 'linear', EZ_IN, [0.333, 0.333], [28, -6, 25], [0, 0, 0]),
      kf(15.0, [-118, -38, -685], 'linear', 'linear')
    ]
  });

  cameraLayer.camera.target = createAnimProp([640, 356, 0], {
    isSpatial: true,
    animated: true,
    keyframes: [
      kf(0.0, [640, 345, 0]),
      kf(3.6, [640, 348, 0]),
      kf(6.8, [632, 342, -8]),
      kf(8.75, [640, 348, -6]),
      kf(10.25, [652, 350, -6]),
      kf(13.7, [640, 352, 0], 'bezier', 'linear'),
      kf(15.0, [640, 352, 0], 'linear', 'linear')
    ]
  });

  cameraLayer.camera.fov = createAnimProp(40, {
    animated: true,
    keyframes: [
      kf(0.0, 39),
      kf(6.8, 41),
      kf(10.25, 43),
      kf(13.7, 38),
      kf(15.0, 38)
    ]
  });

  // Shallow Depth of Field opens up during close-up forging & cooling portrait so near/far surfaces differ in sharpness!
  cameraLayer.camera.focusDistance = createAnimProp(740, {
    animated: true,
    keyframes: [
      kf(0.0, 742),
      kf(3.5, 706),
      kf(5.8, 692),
      kf(7.1, 625),
      kf(8.6, 608),
      kf(10.2, 594),
      kf(13.7, 696),
      kf(15.0, 696)
    ]
  });

  cameraLayer.camera.aperture = createAnimProp(8, {
    animated: true,
    keyframes: [
      kf(0.0, 4),
      kf(3.6, 10),
      kf(7.0, 22),
      kf(10.5, 24),
      kf(13.7, 14),
      kf(15.0, 14)
    ]
  });

  // ---- Lights (Shadow-casting Key Directional Light + Expression-driven Forge Fire Point Light + Cool Steel Rim Light) ----
  const keyLight = createLayer('light', mainComp, {
    id: 'lyr_key_light',
    name: '主投影平行光 (投射字块孔洞阴影)',
    lightType: 'directional',
    castShadows: true,
    position: [390, 65, -430],
    target: [640, 385, 20],
    color: [1.0, 0.94, 0.86],
    intensity: 1.55
  });

  const forgePointLight = createLayer('light', mainComp, {
    id: 'lyr_forge_light',
    name: '熔炉炽热点光源 (表达式联动字块温度)',
    lightType: 'point',
    castShadows: false,
    position: [640, 455, -135],
    color: [1.0, 0.44, 0.1],
    intensity: 1.8
  });
  // Cross-layer expression referencing Forged Character's emissiveIntensity + deterministic wiggle settling cleanly in Stage 4!
  forgePointLight.light.intensity = createAnimProp(1.4, {
    expressionEnabled: true,
    expression: '0.55 + thisComp.layer("锻字三维字块").material.emissiveIntensity * 0.95 + (wiggle(6, 0.18) - value) * linear(time, 12.4, 13.65, 1, 0)'
  });

  const rimLight = createLayer('light', mainComp, {
    id: 'lyr_rim_light',
    name: '寒钢轮廓背光',
    lightType: 'directional',
    castShadows: false,
    position: [980, 160, 380],
    target: [640, 350, 0],
    color: [0.46, 0.68, 1.0],
    intensity: 1.25
  });
  rimLight.light.intensity = createAnimProp(1.1, {
    animated: true,
    keyframes: [
      kf(0.0, 0.7),
      kf(10.5, 0.95),
      kf(13.6, 1.85), // Rises as metal cools to accentuate gleaming brushed steel edges!
      kf(15.0, 1.85)
    ]
  });

  // ---- Hero 3D Extruded Character Layer: 「锻字三维字块」 ----
  const forgedCharLayer = createLayer('extrude3d', mainComp, {
    id: 'lyr_forged_char',
    name: '锻字三维字块',
    sourceKind: 'node',
    castShadows: true,
    receiveShadows: true,
    motionBlur: true,
    position: [640, 344, 0]
  });

  // Subtle recoil downward/backward on each hammer blow, returning to rock-solid rest!
  forgedCharLayer.transform.position = createAnimProp([640, 344, 0], {
    isSpatial: true,
    animated: true,
    keyframes: [
      kf(0.0, [640, 344, 0]),
      kf(7.22, [640, 344, 0]),
      kf(7.27, [640, 349, 7], 'linear', 'bezier'),
      kf(7.55, [640, 345, 0]),
      kf(8.72, [640, 345, 0]),
      kf(8.77, [640, 351, 9], 'linear', 'bezier'),
      kf(9.08, [640, 345, 0]),
      kf(10.22, [640, 345, 0]),
      kf(10.28, [640, 353, 12], 'linear', 'bezier'),
      kf(10.70, [640, 346, 0]),
      kf(15.0, [640, 346, 0], 'linear', 'linear')
    ]
  });

  // Material Evolution across Stage 1 (Written Gold) -> Stage 2 (Molten Billet) -> Stage 3 (White-Hot Impact Flashes) -> Stage 4 (Cooled Steel)
  forgedCharLayer.material.baseColor = createAnimProp([0.74, 0.78, 0.85], {
    animated: true,
    keyframes: [
      kf(0.0, [1.0, 0.68, 0.24]),
      kf(3.5, [1.0, 0.52, 0.14]),
      kf(5.8, [0.95, 0.28, 0.06]),
      kf(10.3, [0.96, 0.34, 0.08]),
      kf(12.2, [0.58, 0.34, 0.28]),
      kf(13.7, [0.72, 0.77, 0.85]),
      kf(15.0, [0.72, 0.77, 0.85])
    ]
  });

  forgedCharLayer.material.metallic = createAnimProp(0.95, {
    animated: true,
    keyframes: [
      kf(0.0, 0.45),
      kf(3.6, 0.55),
      kf(5.8, 0.84),
      kf(11.4, 0.88),
      kf(13.6, 0.96),
      kf(15.0, 0.96)
    ]
  });

  forgedCharLayer.material.roughness = createAnimProp(0.2, {
    animated: true,
    keyframes: [
      kf(0.0, 0.52),
      kf(3.6, 0.46),
      kf(5.8, 0.38),
      kf(11.2, 0.35),
      kf(13.6, 0.18), // Cools into smooth gleaming forged steel catching studio/forge reflections!
      kf(15.0, 0.18)
    ]
  });

  forgedCharLayer.material.emissive = createAnimProp([1.0, 0.42, 0.08], {
    animated: true,
    keyframes: [
      kf(0.0, [1.0, 0.58, 0.14]),
      kf(3.8, [1.0, 0.42, 0.07]),
      kf(7.26, [1.0, 0.76, 0.35]),
      kf(7.6, [1.0, 0.38, 0.06]),
      kf(8.76, [1.0, 0.82, 0.42]),
      kf(9.1, [1.0, 0.36, 0.06]),
      kf(10.26, [1.0, 0.92, 0.58]),
      kf(11.0, [0.95, 0.25, 0.04]),
      kf(13.5, [0.0, 0.0, 0.0]),
      kf(15.0, [0.0, 0.0, 0.0])
    ]
  });

  forgedCharLayer.material.emissiveIntensity = createAnimProp(0, {
    animated: true,
    keyframes: [
      kf(0.0, 0.92),
      kf(3.5, 1.02),
      kf(5.8, 0.88),
      kf(7.20, 0.82),
      kf(7.26, 1.48),
      kf(7.65, 0.78),
      kf(8.70, 0.78),
      kf(8.76, 1.62),
      kf(9.15, 0.76),
      kf(10.20, 0.78),
      kf(10.27, 1.85),
      kf(11.1, 0.68),
      kf(12.6, 0.18),
      kf(13.65, 0.0),
      kf(15.0, 0.0)
    ]
  });

  // ---- Forge Hammer Pivot Controller + 3D Heavy Forge Hammer (with Wind-Up, Steep Acceleration, Recoil & Motion Blur!) ----
  const hammerCtrlLayer = createLayer('null', mainComp, {
    id: 'lyr_hammer_ctrl',
    name: '锻锤挥击轴控制器',
    threeD: true,
    position: [880, 220, -140]
  });

  // Move pivot controller to aim cleanly at Strike 1 (left), Strike 2 (center), Strike 3 (right-center), then retract!
  hammerCtrlLayer.transform.position = createAnimProp([880, -260, -180], {
    isSpatial: true,
    animated: true,
    keyframes: [
      kf(0.0, [880, -340, -220]),
      kf(5.9, [880, -320, -210]),
      // Strike 1 target: left radical (x ~ 574, y ~ 326, z ~ -34) -> pivot sits +220 right at x = 794
      kf(6.55, [794, 245, -95]),
      kf(7.75, [794, 245, -95]),
      // Strike 2 target: center column (x ~ 634, y ~ 350) -> pivot at x = 854
      kf(8.15, [854, 265, -95]),
      kf(9.25, [854, 265, -95]),
      // Strike 3 target: right-center (x ~ 694, y ~ 358) -> pivot at x = 914
      kf(9.65, [914, 272, -95]),
      kf(10.85, [914, 272, -95]),
      // Retract out of frame for cooling Stage 4
      kf(11.75, [1040, -340, -240]),
      kf(15.0, [1040, -340, -240])
    ]
  });

  // Rotation choreography: Wind-up (预备) -> Fast Acceleration (急加速) -> Impact -> Bounce Recoil (收势)!
  // Note: hammer mesh head is at local (-220, 0, 0) relative to grip pivot when anchor is at [220, 0, 0].
  // Rotating +Z lifts (-220, 0) UPWARD (-Y), rotating back toward -18° slams head DOWNWARD & INWARD onto character!
  hammerCtrlLayer.transform.rotationZ = createAnimProp(68, {
    animated: true,
    keyframes: [
      kf(0.0, 75),
      kf(6.0, 72),
      // Strike 1: Wind-up to +78° at 7.08s -> Slam down to -16° at 7.25s -> Recoil to +32° at 7.62s
      kf(6.65, 52),
      kf(7.08, 78, 'bezier', 'bezier', EZ_IN, FAST_ACCEL_OUT),
      kf(7.25, -16, 'bezier', 'bezier', FAST_ACCEL_IN, EZ_OUT),
      kf(7.42, 14),
      kf(7.72, 38),
      // Strike 2: Deeper wind-up to +86° at 8.58s -> Slam down to -18° at 8.75s -> Recoil
      kf(8.58, 86, 'bezier', 'bezier', EZ_IN, FAST_ACCEL_OUT),
      kf(8.75, -18, 'bezier', 'bezier', FAST_ACCEL_IN, EZ_OUT),
      kf(8.92, 16),
      kf(9.25, 44),
      // Strike 3 (Climax!): Full wind-up to +96° at 10.06s -> Slam down to -20° at 10.25s -> Heavy recoil & lift away!
      kf(10.06, 96, 'bezier', 'bezier', EZ_IN, FAST_ACCEL_OUT),
      kf(10.25, -20, 'bezier', 'bezier', FAST_ACCEL_IN, EZ_OUT),
      kf(10.46, 18),
      kf(10.95, 56),
      kf(11.75, 85),
      kf(15.0, 85)
    ]
  });

  hammerCtrlLayer.transform.rotationY = createAnimProp(16, {
    animated: true,
    keyframes: [
      kf(0.0, 18),
      kf(7.25, 15),
      kf(8.75, 14),
      kf(10.25, 13),
      kf(15.0, 16)
    ]
  });

  const hammerLayer = createLayer('extrude3d', mainComp, {
    id: 'lyr_hammer',
    name: '重型精钢锻锤',
    parentId: 'lyr_hammer_ctrl',
    sourceKind: 'primitive',
    primitiveKind: 'hammer',
    castShadows: true,
    receiveShadows: true,
    motionBlur: true,
    inPoint: 5.9,
    outPoint: 11.8,
    position: [0, 0, 0],
    material: {
      baseColor: [0.34, 0.37, 0.42],
      metallic: 0.92,
      roughness: 0.28,
      emissive: [0.0, 0.0, 0.0],
      emissiveIntensity: 0
    }
  });
  // Put anchor at handle grip [220, 0, 0] so rotating hammerCtrlLayer swings the heavy striker head along a true arc!
  hammerLayer.transform.anchorPoint = createAnimProp([220, 0, 0]);

  // ---- Sculpted Blacksmith Anvil (铁砧底座) ----
  const anvilLayer = createLayer('extrude3d', mainComp, {
    id: 'lyr_anvil',
    name: '百炼铁砧底座',
    sourceKind: 'primitive',
    primitiveKind: 'anvil',
    castShadows: true,
    receiveShadows: true,
    motionBlur: false,
    position: [640, 480, 12],
    material: {
      baseColor: [0.20, 0.22, 0.26],
      metallic: 0.88,
      roughness: 0.42,
      emissive: [0.0, 0.0, 0.0],
      emissiveIntensity: 0
    }
  });
  anvilLayer.transform.scale = createAnimProp([112, 105, 115]);

  // ---- 3D Precomp Layer under Anvil: 「熔炉火纹底板 (预合成引用)」 with Time Remapping & Add Blending ----
  const runeRefLayer = createLayer('precomp', mainComp, {
    id: 'lyr_precomp_rune',
    name: '熔炉火纹底板 (预合成引用)',
    compId: runePrecomp.id,
    threeD: true,
    blendMode: 'add',
    position: [640, 658, 18],
    timeRemapEnabled: true,
    timeRemapKeyframes: [
      kf(0.0, 0.0, 'linear', 'linear'),
      kf(7.0, 5.0),
      kf(11.0, 13.5), // Speeds up during climax forging!
      kf(13.7, 14.8, 'bezier', 'linear'), // Settles completely still for final frames!
      kf(15.0, 14.8, 'linear', 'linear')
    ]
  });
  runeRefLayer.transform.anchorPoint = createAnimProp([256, 256, 0]);
  runeRefLayer.transform.rotationX = createAnimProp(88);
  runeRefLayer.transform.scale = createAnimProp([155, 155, 155]);
  runeRefLayer.transform.opacity = createAnimProp(72, {
    animated: true,
    keyframes: [
      kf(0.0, 55),
      kf(5.8, 78),
      kf(10.3, 92),
      kf(13.8, 34),
      kf(15.0, 32)
    ]
  });

  // ---- 3D Particle Layer: 「锻打火星与书写余烬」 (Curve + Deforming Surface Emitters, Collisions & 3D Trails!) ----
  const sparksLayer = createLayer('particle', mainComp, {
    id: 'lyr_sparks',
    name: '锻打火星与书写余烬',
    motionBlur: true,
    blendMode: 'add',
    seed: 712026,
    maxParticles: 1150,
    drag: 0.95,
    gravity: [0, 580, 0],
    directionalForce: [14, -75, -28],
    fieldForceScale: 13.5,
    restitution: 0.56,
    friction: 0.22,
    secondaryCount: 2,
    hitLifeMultiplier: 0.85,
    trailLength: 9,
    trailWidth: 2.8,
    trailFade: 0.9,
    colliderLayerIds: ['lyr_forged_char', 'lyr_anvil'],
    floorPlane: { y: 480, halfX: 280, halfZ: 155 }, // Anvil top table bounce plane + mesh collider
    emitters: [
      {
        id: 'em_stroke_embers',
        name: '阶段一：笔画书写余烬 (曲线发射)',
        enabled: true,
        sourceType: 'curve',
        sourceLayerId: 'lyr_forged_char',
        rate: createAnimProp(0, {
          animated: true,
          keyframes: [
            kf(0.0, 46),
            kf(3.35, 54),
            kf(3.75, 0, 'bezier', 'hold'),
            kf(15.0, 0)
          ]
        }),
        initialSpeed: createAnimProp(95),
        spread: createAnimProp(0.9),
        lifetime: createAnimProp(0.85),
        size: createAnimProp(3.6),
        inheritVelocity: 0.35
      },
      {
        id: 'em_hammer_sparks',
        name: '阶段三：重锤迸裂火星 (变形表面发射)',
        enabled: true,
        sourceType: 'surface',
        sourceLayerId: 'lyr_forged_char',
        rate: createAnimProp(0, {
          animated: true,
          keyframes: [
            kf(0.0, 0, 'hold', 'hold'),
            // Subtle heat embers in Stage 2
            kf(4.4, 14, 'linear', 'linear'),
            kf(7.18, 16, 'linear', 'linear'),
            // Strike 1 burst (7.25s)
            kf(7.23, 1050, 'linear', 'linear'),
            kf(7.36, 95, 'linear', 'linear'),
            kf(7.65, 18, 'linear', 'linear'),
            // Strike 2 burst (8.75s)
            kf(8.70, 20, 'linear', 'linear'),
            kf(8.74, 1450, 'linear', 'linear'),
            kf(8.88, 110, 'linear', 'linear'),
            kf(9.20, 22, 'linear', 'linear'),
            // Strike 3 Climax burst (10.25s)
            kf(10.20, 24, 'linear', 'linear'),
            kf(10.24, 2100, 'linear', 'linear'),
            kf(10.42, 140, 'linear', 'linear'),
            // Extinguish cleanly during Stage 4 cooling so frame 14-15 is pure still metal!
            kf(11.15, 0, 'linear', 'hold'),
            kf(15.0, 0)
          ]
        }),
        initialSpeed: createAnimProp(380, {
          animated: true,
          keyframes: [
            kf(7.2, 340),
            kf(8.75, 410),
            kf(10.25, 490)
          ]
        }),
        spread: createAnimProp(0.75),
        lifetime: createAnimProp(1.25),
        size: createAnimProp(4.8),
        inheritVelocity: 0.75
      }
    ]
  });

  // ---- Top Adjustment Layer: 「熔炉热浪辉光与色彩调整层」 (Clips to Feathered Mask & Animates Bloom -> Cool Steel) ----
  const adjLayer = createLayer('adjustment', mainComp, {
    id: 'lyr_forge_grade',
    name: '熔炉热浪辉光调整层',
    threeD: false,
    blendMode: 'normal',
    masks: [
      createMask({
        name: '中心视觉焦点柔边蒙版',
        shapeType: 'ellipse',
        mode: 'add',
        inverted: false,
        position: [640, 355],
        size: [1080, 640],
        feather: 95,
        opacity: 100
      })
    ],
    effects: [
      createEffect('glow', {
        name: '炽热金属泛光',
        threshold: 0.52,
        radius: 28,
        intensity: 0.85,
        color: [1.0, 0.52, 0.14]
      }),
      createEffect('hsl', {
        name: '冷暖淬火校色',
        hue: 0,
        saturation: 8,
        lightness: 0
      })
    ]
  });
  // Fade glow intensity down during Stage 4 cooling so cooled metal is razor-crisp!
  adjLayer.effects[0].params.intensity = createAnimProp(0.85, {
    animated: true,
    keyframes: [
      kf(0.0, 0.65),
      kf(5.8, 0.92),
      kf(10.28, 1.32),
      kf(13.5, 0.25),
      kf(15.0, 0.25)
    ]
  });

  // ---- Built-in Procedural Audio Layers (Music & Synchronized Forging SFX!) ----
  const audioBgm = createLayer('audio', mainComp, {
    id: 'lyr_audio_bgm',
    name: '音色 - 熔炉低音与五声弦乐配乐',
    preset: 'forge_bgm',
    volume: 78,
    pitch: 73.42, // D2 root
    tone: 1650,
    decay: 1.2
  });

  const audioWriteMelt = createLayer('audio', mainComp, {
    id: 'lyr_audio_write',
    name: '音色 - 笔画熔写与成块轰鸣',
    preset: 'brush_ember',
    volume: 74,
    pitch: 293.66, // D4
    tone: 2400,
    decay: 0.42,
    events: [
      { time: 0.08, velocity: 0.7, pitchMult: 1.0, duration: 0.42, label: '起笔' },
      { time: 0.85, velocity: 0.75, pitchMult: 1.12, duration: 0.38, label: '金旁成笔' },
      { time: 1.75, velocity: 0.82, pitchMult: 1.25, duration: 0.42, label: '中柱落笔' },
      { time: 2.75, velocity: 0.9, pitchMult: 1.5, duration: 0.52, label: '收笔汇字' }
    ]
  });

  const audioSwell = createLayer('audio', mainComp, {
    id: 'lyr_audio_swell',
    name: '音色 - 炽热金属成块蓄势',
    preset: 'molten_swell',
    volume: 76,
    pitch: 110,
    tone: 1850,
    decay: 1.8,
    events: [
      { time: 3.65, velocity: 0.95, pitchMult: 1.0, duration: 2.1, label: '三维成块升温' },
      { time: 6.45, velocity: 0.75, pitchMult: 1.25, duration: 0.7, label: '举锤蓄势' }
    ]
  });

  const audioStrikes = createLayer('audio', mainComp, {
    id: 'lyr_audio_strikes',
    name: '音色 - 三重锻锤重击铁砧 (重音高潮)',
    preset: 'anvil_strike',
    volume: 95,
    pitch: 330,
    tone: 3200,
    metallic: 0.85,
    decay: 0.95,
    events: [
      { time: 7.25, velocity: 0.85, pitchMult: 0.96, duration: 0.88, label: '第一锤：锻金旁' },
      { time: 8.75, velocity: 0.96, pitchMult: 1.04, duration: 0.95, label: '第二锤：锻中脊' },
      { time: 10.25, velocity: 1.18, pitchMult: 0.88, duration: 1.35, label: '第三锤：决胜定型' }
    ]
  });

  const audioQuench = createLayer('audio', mainComp, {
    id: 'lyr_audio_quench',
    name: '音色 - 淬火冷却金属钟鸣',
    preset: 'quench_cool',
    volume: 80,
    pitch: 293.66,
    tone: 2600,
    decay: 1.8,
    events: [
      { time: 11.35, velocity: 0.92, pitchMult: 1.0, duration: 2.2, label: '淬火定型余韵' }
    ]
  });

  // Order in AE layer stack (top to bottom):
  // Top: Adjustment layer -> Camera & Controllers -> Lights -> Sparks -> Hammer -> Forged Hero Character -> Anvil -> Precomp Rune -> Source Text -> Audio layers
  mainComp.layers = [
    adjLayer,
    cameraLayer,
    camCtrlLayer,
    keyLight,
    forgePointLight,
    rimLight,
    sparksLayer,
    hammerLayer,
    hammerCtrlLayer,
    forgedCharLayer,
    anvilLayer,
    runeRefLayer,
    charSourceLayer,
    audioStrikes,
    audioQuench,
    audioSwell,
    audioWriteMelt,
    audioBgm
  ];

  return {
    name: '锻字 · 15秒三维程序动效工程',
    activeCompId: mainComp.id,
    comps: [mainComp, runePrecomp]
  };
}
