// 15-Second Default Showcase Project: 「锻字」(Forging the Character)
// 100% constructed from real editable editor compositions, layers, keyframes, curves,
// expressions, procedural node graph, spatial fields, 3D extruded geometry, PBR materials,
// deterministic particles with collisions & trails, pre-comp, adjustment layer, and audio.
// Changing the text in layer 「源文字：锻」 regenerates the writing strokes, 3D extruded block,
// hammer deformations, shadows, and spark emission automatically for the new character!

import {
  createComp, createLayer, createMask, createEffect, createShapeItem,
  createShapeOp, createShapePathEllipse, createShapePathRect
} from '../core/project.js';
import { makeProp, normalizeKeyframe, applyEasyEase } from '../core/animation.js';
import { createNode } from '../geometry/nodes.js';

function kf(t, value, ease = 'both', extra = {}) {
  const k = normalizeKeyframe({ t, value, ...extra });
  if (ease === 'both' || ease === 'in' || ease === 'out') applyEasyEase(k, ease);
  else if (ease === 'hold') { k.outType = 'hold'; k.inType = 'linear'; }
  else if (ease === 'linear') { k.inType = 'linear'; k.outType = 'linear'; }
  return k;
}

function animProp(keyframes, opts = {}) {
  return makeProp(keyframes[0].value, { animated: true, keyframes, ...opts });
}

export function createForgeDemoProject() {
  const W = 1280, H = 720, DUR = 15, FPS = 30;

  // --- Secondary Pre-Composition: Minimal Subtle Foundry Seal (bottom-left finale badge) ---
  const sealComp = createComp({
    id: 'comp_seal',
    name: '印记角标预合成',
    width: W,
    height: H,
    fps: FPS,
    duration: 6,
    workStart: 0,
    workEnd: 6,
    bgColor: 'transparent',
    motionBlur: false,
  });

  const sealBox = createLayer('shape', sealComp, {
    id: 'ly_seal_box',
    name: '印章边框',
    x: 112, y: 656, is3D: false,
    items: [createShapeItem('rect', { width: 128, height: 34, radius: 3, name: '印框' })],
    ops: [createShapeOp('trimPaths', { start: 0, end: 100, name: '边框描线' })],
    fillEnabled: true,
    fillColor: '#12151c',
    fillOpacity: 72,
    strokeEnabled: true,
    strokeColor: '#e89b44',
    strokeWidth: 1.5,
  });
  sealBox.shape.ops[0].params.end = animProp([
    kf(0.0, 0, 'out'),
    kf(1.1, 100, 'in'),
  ]);
  sealBox.transform.opacity = animProp([
    kf(0.0, 0, 'out'),
    kf(0.9, 88, 'both'),
    kf(6.0, 88, 'linear'),
  ]);

  const sealText = createLayer('text', sealComp, {
    id: 'ly_seal_txt',
    name: '印记文字',
    content: '锻字 · 精工',
    font: 'sans',
    fontSize: 16,
    letterSpacing: 3,
    fillColor: '#f3d09b',
    x: 112, y: 653, is3D: false,
    animatorEnabled: true,
  });
  sealText.text.animator.opacity = makeProp(0);
  sealText.text.animator.position = makeProp([0, 8]);
  sealText.text.animator.start = animProp([
    kf(0.2, 0, 'linear'),
    kf(1.4, 100, 'both'),
  ]);
  sealText.text.animator.end = makeProp(100);
  sealText.text.animator.softness = makeProp(28);
  sealComp.layers = [sealText, sealBox];

  // --- Main Composition: 15-Second 「锻字」 Showcase ---
  const mainComp = createComp({
    id: 'comp_main',
    name: '主合成：锻字',
    width: W,
    height: H,
    fps: FPS,
    duration: DUR,
    workStart: 0,
    workEnd: DUR,
    bgColor: '#07090d',
    motionBlur: true,
    shutterAngle: 150,
    shutterPhase: -75,
    shutterSamples: 3,
  });

  // 1. Adjustment Layer: Subtle Cinematic Vignette Glow + Color Polish
  const adjLayer = createLayer('adjustment', mainComp, {
    id: 'ly_adj',
    name: '电影辉光与调色',
    x: W * 0.5, y: H * 0.5,
    is3D: false,
    blendMode: 'normal',
    inPoint: 0, outPoint: DUR,
  });
  const glowFx = createEffect('glow', {
    name: '炽热辉光',
    threshold: 0.68,
    radius: 22,
    intensity: 0.35,
    color: '#ff7b1c',
  });
  // Expression links glow surge dynamically to the Forge Impact Controller!
  glowFx.params.intensity.expression =
    'const imp = thisComp.layer("锻打控制器").transform.rotation.value; linear(imp, 0, 125, 0.26, 0.78)';
  const hslFx = createEffect('hsl', {
    name: '冷暖调色',
    hue: 0,
    saturation: 8,
    lightness: 1,
  });
  adjLayer.effects = [glowFx, hslFx];
  adjLayer.masks = [
    createMask('ellipse', {
      name: '中心聚焦蒙版',
      width: 1180, height: 660,
      feather: 55,
      opacity: 100,
    }),
  ];

  // 2. Precomp Layer (with Time Remap) for Finale Seal
  const precompSeal = createLayer('precomp', mainComp, {
    id: 'ly_precomp_seal',
    name: '工坊印记',
    compId: sealComp.id,
    startTime: 11.4,
    timeRemapEnabled: true,
    inPoint: 11.3,
    outPoint: DUR,
    x: W * 0.5, y: H * 0.5,
    is3D: false,
  });
  precompSeal.transform.anchor = makeProp([W * 0.5, H * 0.5, 0], { label: '锚点' });
  precompSeal.precomp.timeRemap = animProp([
    kf(11.4, 0.0, 'out'),
    kf(13.2, 2.2, 'both'),
    kf(15.0, 2.2, 'linear'),
  ]);
  precompSeal.transform.opacity = animProp([
    kf(11.3, 0, 'out'),
    kf(12.2, 92, 'both'),
    kf(15.0, 92, 'linear'),
  ]);

  // 3. Forge Impact Controller (Null, drives expressions across Camera, Point Light & Glow)
  // Three escalating strikes: 7.35s (Strike 1), 8.55s (Strike 2), 9.80s (Apex Strike 3)!
  const impactCtrl = createLayer('null', mainComp, {
    id: 'ly_ctrl',
    name: '锻打控制器',
    x: W * 0.5, y: H * 0.5, z: 0,
    is3D: true,
  });
  impactCtrl.transform.rotation = animProp([
    kf(0.0, 0, 'linear'),
    kf(7.30, 0, 'linear'),
    kf(7.36, 58, 'linear'),
    kf(7.68, 4, 'out'),
    kf(8.48, 0, 'linear'),
    kf(8.56, 86, 'linear'),
    kf(8.92, 6, 'out'),
    kf(9.72, 0, 'linear'),
    kf(9.81, 125, 'linear'),
    kf(10.35, 10, 'out'),
    kf(11.0, 0, 'linear'),
  ], { label: '冲击能量' });

  // 4. Main Camera: Frame 0 composed, dynamic staging across 4 phases, completely steady at 13.7–15.0s
  const mainCam = createLayer('camera', mainComp, {
    id: 'ly_cam',
    name: '主摄像机',
    fov: 38,
    focusDistance: 860,
    aperture: 3.5,
  });
  mainCam.transform.position = animProp([
    kf(0.0, [560, 215, -835], 'both', { outTangent: [35, 10, 15], spatialMode: 'bezier' }),
    kf(3.4, [690, 248, -810], 'both', { inTangent: [-45, -8, -10], outTangent: [-70, -10, 25], spatialMode: 'bezier' }),
    kf(6.4, [450, 232, -735], 'both', { inTangent: [60, 8, -20], outTangent: [20, 10, 25], spatialMode: 'bezier' }),
    kf(7.35, [485, 252, -665], 'both'),
    kf(9.75, [538, 242, -635], 'both'),
    kf(10.9, [515, 258, -715], 'both'),
    kf(13.6, [585, 255, -855], 'both'),
    kf(15.0, [585, 255, -855], 'linear'),
  ], { label: '位置', spatial: true });
  // Expression adds reproducible impact micro-shake gated by Forge Impact Controller!
  mainCam.transform.position.expression =
    'const imp = thisComp.layer("锻打控制器").transform.rotation.value; const amp = linear(imp, 0, 125, 0, 17); wiggle(18, amp)';

  mainCam.camera.target = animProp([
    kf(0.0, [640, 340, 0], 'both'),
    kf(3.4, [640, 336, 0], 'both'),
    kf(6.4, [638, 334, 8], 'both'),
    kf(9.8, [632, 328, 12], 'both'),
    kf(13.6, [640, 338, 4], 'both'),
    kf(15.0, [640, 338, 4], 'linear'),
  ], { label: '目标点', spatial: true });

  mainCam.camera.focusDistance = animProp([
    kf(0.0, 845, 'both'),
    kf(3.4, 815, 'both'),
    kf(6.4, 755, 'both'),
    kf(9.8, 650, 'both'),
    kf(13.6, 865, 'both'),
    kf(15.0, 865, 'linear'),
  ]);

  mainCam.camera.aperture = animProp([
    kf(0.0, 3.0, 'both'),
    kf(6.2, 4.2, 'both'),
    kf(7.2, 9.5, 'both'),
    kf(10.6, 8.8, 'both'),
    kf(13.5, 3.4, 'both'),
    kf(15.0, 3.4, 'linear'),
  ]);

  // 5. Lights: Key Shadow-Casting Directional + Flickering Hearth Point + Impact Flash Point
  const keyLight = createLayer('light', mainComp, {
    id: 'ly_key_light',
    name: '主顶光（阴影）',
    lightType: 'directional',
    color: '#fff4e4',
    intensity: 2.55,
    x: 310, y: -460, z: -610,
    target: [640, 355, 0],
    castShadow: true,
  });
  keyLight.transform.position = animProp([
    kf(0.0, [330, -450, -610], 'both'),
    kf(6.5, [280, -470, -560], 'both'),
    kf(13.6, [360, -440, -640], 'both'),
    kf(15.0, [360, -440, -640], 'linear'),
  ], { label: '位置', spatial: true });

  const hearthLight = createLayer('light', mainComp, {
    id: 'ly_hearth_light',
    name: '炉火暖补光',
    lightType: 'point',
    color: '#ff6e22',
    intensity: 2.3,
    radius: 980,
    x: 920, y: 315, z: -260,
    castShadow: false,
  });
  hearthLight.light.intensity = animProp([
    kf(0.0, 1.9, 'both'),
    kf(0.55, 2.45, 'both'),
    kf(1.1, 1.9, 'both'),
  ]);
  // Combines loopOut("pingpong") forge flicker with phase cooling!
  hearthLight.light.intensity.expression =
    'const flick = loopOut("pingpong"); const cool = linear(time, 10.8, 13.8, 1.0, 0.28); flick * cool';

  const rimLight = createLayer('light', mainComp, {
    id: 'ly_rim_light',
    name: '冷钢轮廓光',
    lightType: 'point',
    color: '#8cc4ff',
    intensity: 1.85,
    radius: 1200,
    x: 240, y: 170, z: 260,
    castShadow: false,
  });
  rimLight.light.intensity = animProp([
    kf(0.0, 1.1, 'both'),
    kf(10.5, 1.4, 'both'),
    kf(13.6, 2.9, 'both'),
    kf(15.0, 2.9, 'linear'),
  ]);

  const flashLight = createLayer('light', mainComp, {
    id: 'ly_flash_light',
    name: '冲击闪光',
    lightType: 'point',
    color: '#ffe3a8',
    intensity: 0.0,
    radius: 860,
    x: 625, y: 300, z: -155,
    castShadow: false,
  });
  // Cross-layer reference + valueAtTime echo expression!
  flashLight.light.intensity.expression =
    'const cur = thisComp.layer("锻打控制器").transform.rotation.value; const echo = thisComp.layer("锻打控制器").transform.rotation.valueAtTime(Math.max(0, time - 0.07)); linear(cur * 0.72 + echo * 0.42, 0, 125, 0, 10.5)';

  // 6. Spatial Fields (shared simultaneously by 3D Hero Character Deform3D node AND Particles!)
  const impactField = createLayer('field', mainComp, {
    id: 'ly_field_impact',
    name: '锤击冲击场',
    fieldType: 'falloff',
    blendModeField: 'add',
    x: 625, y: 315, z: -28,
    radius: 195,
    falloff: 1.85,
    strength: 0,
    direction: [0.06, 0.14, 0.98],
    seed: 71,
  });
  // Each hammer strike permanently forges deeper impact deformation into the 3D character vertices!
  impactField.field.strength = animProp([
    kf(0.0, 0, 'hold'),
    kf(7.32, 0, 'linear'),
    kf(7.40, 18, 'out'),
    kf(7.58, 13, 'both'),
    kf(8.52, 13, 'linear'),
    kf(8.60, 32, 'out'),
    kf(8.80, 24, 'both'),
    kf(9.76, 24, 'linear'),
    kf(9.86, 48, 'out'),
    kf(10.12, 34, 'both'),
    kf(15.0, 34, 'linear'),
  ], { label: '场强度' });
  impactField.transform.position = animProp([
    kf(0.0, [605, 305, -28], 'hold'),
    kf(7.32, [605, 305, -28], 'linear'),
    kf(8.40, [658, 325, -28], 'both'),
    kf(9.65, [632, 315, -28], 'both'),
    kf(15.0, [632, 315, -28], 'linear'),
  ], { label: '位置', spatial: true });

  const vortexField = createLayer('field', mainComp, {
    id: 'ly_field_vortex',
    name: '热浪旋涡场',
    fieldType: 'vortex',
    blendModeField: 'add',
    x: 640, y: 310, z: -10,
    radius: 420,
    falloff: 1.4,
    strength: 18,
    direction: [0, -1, 0],
    seed: 109,
  });
  vortexField.field.strength = animProp([
    kf(0.0, 14, 'both'),
    kf(9.8, 28, 'both'),
    kf(13.5, 5, 'both'),
    kf(15.0, 5, 'linear'),
  ]);

  const noiseField = createLayer('field', mainComp, {
    id: 'ly_field_noise',
    name: '锻纹微扰场',
    fieldType: 'noise',
    blendModeField: 'add',
    x: 640, y: 330, z: 0,
    radius: 340,
    falloff: 1.2,
    frequency: 0.018,
    strength: 0,
    seed: 2026,
  });
  noiseField.field.strength = animProp([
    kf(0.0, 0, 'hold'),
    kf(7.32, 0, 'linear'),
    kf(9.9, 6.5, 'both'),
    kf(15.0, 5.2, 'linear'),
  ]);

  // 7. Source Editable Chinese Text Layer 「源文字：锻」
  // Hidden from direct 2D draw because it drives the Procedural Node Graph -> Writing Strokes + 3D Extruded Block + Particles!
  const sourceTextLayer = createLayer('text', mainComp, {
    id: 'ly_src_text',
    name: '源文字：锻',
    content: '锻',
    font: 'serif',
    fontSize: 335,
    fillColor: '#ff9a3c',
    x: W * 0.5, y: 334, z: 0,
    is3D: false,
    visible: false,
  });

  // 8. Phase 1 Writing Stroke Layer (3D Plane driven live by Node Graph `nd_trim`!)
  // At t=0.0s, trimEnd is ALREADY 18% so Frame 0 immediately showcases glowing calligraphic forging!
  const strokeLayer = createLayer('shape', mainComp, {
    id: 'ly_write_strokes',
    name: '写成笔触轮廓',
    sourceNodeId: 'nd_text',
    x: W * 0.5, y: 334, z: -2,
    is3D: true,
    motionBlur: false,
    inPoint: 0, outPoint: 4.3,
    fillEnabled: true,
    fillColor: '#ff7a1c',
    fillOpacity: 0,
    strokeEnabled: true,
    strokeColor: '#ffd479',
    strokeWidth: 7.5,
    items: [],
    ops: [
      createShapeOp('trimPaths', { start: 0, end: 18, offset: 0, name: '笔画书写进度' }),
    ],
  });
  strokeLayer.shape.ops[0].params.end = animProp([
    kf(0.0, 18, 'out'),
    kf(1.1, 46, 'both'),
    kf(2.3, 78, 'both'),
    kf(3.35, 100, 'in'),
    kf(4.3, 100, 'linear'),
  ], { label: '书写终点 %' });
  strokeLayer.shape.fillOpacity = animProp([
    kf(0.0, 0, 'hold'),
    kf(2.6, 0, 'out'),
    kf(3.4, 88, 'both'),
    kf(4.1, 0, 'in'),
  ]);
  strokeLayer.transform.opacity = animProp([
    kf(0.0, 100, 'linear'),
    kf(3.45, 100, 'linear'),
    kf(4.15, 0, 'both'),
  ]);

  // 9. Hero 3D Extruded & Deformed Forged Character 「主锻字实体」 (driven live by Node Graph `nd_out`!)
  const heroGeo3D = createLayer('geo3d', mainComp, {
    id: 'ly_hero_3d',
    name: '主锻字实体',
    sourceType: 'node',
    sourceNodeId: 'nd_out',
    x: W * 0.5, y: 334, z: 0,
    is3D: true,
    motionBlur: true,
    inPoint: 3.25, outPoint: DUR,
    extrudeDepth: 2,
    bevelSize: 1,
    bevelSegments: 3,
    subdivideStep: 28,
    castShadow: true,
    receiveShadow: true,
    material: {
      baseColor: '#8d98a8',
      metallic: 0.86,
      roughness: 0.34,
      emissiveColor: '#ff5c12',
      emissiveIntensity: 0.3,
      opacity: 1.0,
      hammerTexture: 0.55,
    },
  });
  heroGeo3D.geo3d.extrudeDepth = animProp([
    kf(3.25, 2, 'out'),
    kf(5.75, 86, 'both'),
    kf(7.35, 86, 'linear'),
    kf(9.85, 78, 'both'), // compresses slightly under heavy hammer blows!
    kf(15.0, 78, 'linear'),
  ], { label: '挤出深度' });
  heroGeo3D.geo3d.bevelSize = animProp([
    kf(3.25, 0.5, 'out'),
    kf(5.75, 8.5, 'both'),
    kf(15.0, 8.5, 'linear'),
  ], { label: '倒角尺寸' });
  heroGeo3D.transform.opacity = animProp([
    kf(3.25, 0, 'linear'),
    kf(3.55, 100, 'out'),
    kf(15.0, 100, 'linear'),
  ]);
  // Subtle dramatic rise & impact recoil on the hero block
  heroGeo3D.transform.rotationY = animProp([
    kf(3.25, 0, 'both'),
    kf(5.9, -10, 'both'),
    kf(7.35, -7, 'both'),
    kf(9.80, -4, 'both'),
    kf(13.6, -12, 'both'),
    kf(15.0, -12, 'linear'),
  ]);
  heroGeo3D.transform.rotationX = animProp([
    kf(3.25, 0, 'both'),
    kf(6.2, -5, 'both'),
    kf(13.6, -4, 'both'),
    kf(15.0, -4, 'linear'),
  ]);
  // Thermal Material Cooling Curve (Heating -> Vivid Molten Orange-Gold Forging -> Cooled Polished Forged Steel!)
  heroGeo3D.material.emissiveColor = '#ff4b08';
  heroGeo3D.material.emissiveIntensity = animProp([
    kf(3.25, 0.28, 'out'),
    kf(5.85, 1.38, 'both'),
    kf(7.36, 1.55, 'both'),
    kf(8.56, 1.65, 'both'),
    kf(9.81, 1.85, 'both'),
    kf(11.1, 0.92, 'both'),
    kf(12.6, 0.24, 'both'),
    kf(13.8, 0.0, 'both'),
    kf(15.0, 0.0, 'linear'),
  ], { label: '炽热发光' });
  heroGeo3D.material.metallic = animProp([
    kf(3.25, 0.76, 'both'),
    kf(6.2, 0.86, 'both'),
    kf(11.0, 0.90, 'both'),
    kf(13.8, 0.95, 'both'),
    kf(15.0, 0.95, 'linear'),
  ]);
  heroGeo3D.material.roughness = animProp([
    kf(3.25, 0.40, 'both'),
    kf(6.2, 0.32, 'both'),
    kf(10.5, 0.30, 'both'),
    kf(13.8, 0.21, 'both'),
    kf(15.0, 0.21, 'linear'),
  ]);

  // 10. 3D Blacksmith Forging Hammer Pivot (Parent Null) + 3D Forging Hammer Mesh
  // Choreographed with genuine Anticipation (wind-up), Rapid Acceleration, Impact Contact, and Rebound Follow-Through!
  const hammerPivot = createLayer('null', mainComp, {
    id: 'ly_hammer_pivot',
    name: '锻锤枢轴',
    x: 845, y: 270, z: -95,
    is3D: true,
    inPoint: 6.1, outPoint: 11.2,
  });
  hammerPivot.transform.position = animProp([
    kf(6.1, [1060, 110, -140], 'out'),
    kf(6.75, [855, 225, -90], 'both'),
    kf(7.35, [835, 265, -62], 'in'),
    kf(7.75, [865, 205, -105], 'out'),
    kf(8.55, [870, 282, -58], 'in'),
    kf(9.05, [860, 195, -112], 'out'),
    kf(9.80, [845, 272, -56], 'in'),
    kf(10.35, [910, 185, -125], 'out'),
    kf(11.15, [1130, 70, -190], 'in'),
  ], { label: '枢轴位置', spatial: true });

  hammerPivot.transform.rotation = animProp([
    kf(6.1, 62, 'both'),
    kf(7.12, 66, 'both'),
    kf(7.35, 4, 'linear'),
    kf(7.52, 24, 'out'),
    kf(8.30, 76, 'both'),
    kf(8.55, 2, 'linear'),
    kf(8.75, 28, 'out'),
    kf(9.52, 88, 'both'),
    kf(9.80, 0, 'linear'),
    kf(9.94, 8, 'out'),
    kf(10.35, 36, 'both'),
    kf(11.15, 72, 'both'),
  ], { label: '挥锤摆角' });

  const hammerGeo = createLayer('geo3d', mainComp, {
    id: 'ly_hammer_3d',
    name: '三维锻锤',
    sourceType: 'hammer',
    parentId: hammerPivot.id,
    x: -195, y: 8, z: 0,
    is3D: true,
    motionBlur: true,
    inPoint: 6.1, outPoint: 11.2,
    boxSize: [132, 76, 88],
    castShadow: true,
    receiveShadow: true,
    material: {
      baseColor: '#3d4452',
      metallic: 0.90,
      roughness: 0.28,
      emissiveColor: '#ff6a1a',
      emissiveIntensity: 0.0,
      opacity: 1.0,
      hammerTexture: 0.50,
    },
  });
  hammerGeo.transform.rotationY = makeProp(-20);
  hammerGeo.transform.rotationX = makeProp(12);

  // 11. Heavy Forged Iron Anvil (dark obsidian steel so glowing sparks & real PCF shadows pop vividly!)
  const anvilGeo = createLayer('geo3d', mainComp, {
    id: 'ly_anvil_3d',
    name: '锻造铁砧',
    sourceType: 'anvil',
    x: W * 0.5, y: 504, z: 16,
    is3D: true,
    motionBlur: false,
    inPoint: 0, outPoint: DUR,
    boxSize: [1120, 150, 720],
    castShadow: false,
    receiveShadow: true,
    material: {
      baseColor: '#151922',
      metallic: 0.72,
      roughness: 0.46,
      emissiveColor: '#3a1204',
      emissiveIntensity: 0.015,
      opacity: 1.0,
      hammerTexture: 0.65,
    },
  });

  // 12. Subtle Foundry Calibration Reticle on Anvil Surface (Ellipse + Trim Paths + Repeater)
  const reticleLayer = createLayer('shape', mainComp, {
    id: 'ly_reticle',
    name: '砧面工艺标环',
    x: W * 0.5, y: 500, z: 0,
    is3D: true,
    inPoint: 0, outPoint: DUR,
    items: [
      createShapeItem('ellipse', { rx: 225, ry: 225, name: '外标环' }),
    ],
    ops: [
      createShapeOp('repeater', { copies: 2, offsetX: 0, offsetY: 0, rotation: 0, scale: 82, name: '双环阵列' }),
      createShapeOp('trimPaths', { start: 0, end: 72, offset: 0, name: '标环扫描' }),
    ],
    fillEnabled: false,
    strokeEnabled: true,
    strokeColor: '#e5923c',
    strokeWidth: 2.2,
  });
  reticleLayer.transform.rotationX = makeProp(90);
  reticleLayer.shape.ops[1].params.offset = animProp([
    kf(0.0, 0, 'linear'),
    kf(15.0, 160, 'linear'),
  ]);
  reticleLayer.transform.opacity = animProp([
    kf(0.0, 52, 'both'),
    kf(4.0, 34, 'both'),
    kf(11.0, 22, 'both'),
    kf(14.0, 16, 'both'),
  ]);

  // 13. 3D Particle System: Dual Emitters (Writing Tip Sparks + Forging Deformed-Surface Bursts!)
  // Collides with Anvil & Hero 3D Block, triggers secondary micro-sparks & renders luminous 3D trails!
  const sparkLayer = createLayer('particle', mainComp, {
    id: 'ly_particles',
    name: '主火星粒子',
    x: W * 0.5, y: 334, z: -20,
    is3D: true,
    motionBlur: true,
    inPoint: 0, outPoint: DUR,
    drag: 0.30,
    gravity: [0, 620, 0],
    fieldIds: [impactField.id, vortexField.id],
    colliderLayerIds: [anvilGeo.id, heroGeo3D.id],
    restitution: 0.56,
    friction: 0.20,
    collisionColorShift: '#ffdf78',
    collisionLifeMult: 0.80,
    secondaryBurstCount: 3,
    trailEnabled: true,
    trailLength: 14,
    trailWidth: 6.2,
    trailColor: '#ff9624',
    trailFade: 0.96,
    seed: 7107,
    emitters: [
      {
        id: 'em_write',
        name: '笔尖书写火星',
        enabled: true,
        sourceType: 'curve',
        sourceLayerId: strokeLayer.id,
        sourceNodeId: 'nd_trim',
        emitAtCurveTip: true,
        rate: animProp([
          kf(0.0, 65, 'linear'),
          kf(3.2, 75, 'linear'),
          kf(3.45, 0, 'linear'),
          kf(15.0, 0, 'linear'),
        ], { label: '笔尖速率' }),
        speed: makeProp(245),
        spread: makeProp(72),
        life: makeProp(1.15),
        sizeStart: makeProp(11.5),
        sizeEnd: makeProp(2.5),
        colorStart: '#fff9de',
        colorMid: '#ffa028',
        colorEnd: '#c22908',
        opacityStart: 1.0,
        opacityEnd: 0.0,
      },
      {
        id: 'em_forge',
        name: '锻打迸射火星',
        enabled: true,
        sourceType: 'surface',
        sourceLayerId: heroGeo3D.id,
        sourceNodeId: 'nd_out',
        emitRegionCenter: [632, 315, -24],
        emitRegionRadius: 155,
        rate: animProp([
          kf(0.0, 0, 'hold'),
          kf(3.8, 16, 'linear'),
          kf(6.5, 22, 'linear'),
          kf(7.28, 20, 'linear'),
          // Strike 1 burst!
          kf(7.34, 520, 'linear'),
          kf(7.52, 48, 'out'),
          kf(8.48, 24, 'linear'),
          // Strike 2 burst!
          kf(8.54, 680, 'linear'),
          kf(8.75, 58, 'out'),
          kf(9.72, 30, 'linear'),
          // Strike 3 APEX burst!
          kf(9.78, 920, 'linear'),
          kf(10.05, 72, 'out'),
          kf(11.4, 12, 'both'),
          kf(12.3, 0, 'linear'),
          kf(15.0, 0, 'linear'),
        ], { label: '迸发速率' }),
        speed: animProp([
          kf(0.0, 210, 'linear'),
          kf(7.30, 590, 'linear'),
          kf(9.78, 760, 'linear'),
          kf(11.5, 210, 'both'),
        ], { label: '初速度' }),
        spread: makeProp(86),
        life: makeProp(1.75),
        sizeStart: makeProp(15.5),
        sizeEnd: makeProp(3.2),
        colorStart: '#ffffff',
        colorMid: '#ff9a22',
        colorEnd: '#bd2106',
        opacityStart: 1.0,
        opacityEnd: 0.0,
      },
    ],
  });

  // 14. Procedural Audio Layers (Forge Drone + Anvil Strikes + Spark Quench + Quenched Steel Bell Chord)
  const audioDrone = createLayer('audio', mainComp, {
    id: 'ly_aud_drone',
    name: '锻炉低鸣配乐',
    preset: 'forgeDrone',
    volume: 0.42,
    pitch: 65,
    filterCutoff: 620,
    reverb: 0.4,
    inPoint: 0, outPoint: DUR,
    events: [
      { t: 0.0, duration: 7.2, velocity: 0.65, note: 65 },
      { t: 7.2, duration: 7.6, velocity: 0.80, note: 55 },
    ],
  });

  const audioHits = createLayer('audio', mainComp, {
    id: 'ly_aud_hits',
    name: '重锤撞击音效',
    preset: 'anvilHit',
    volume: 0.88,
    pitch: 148,
    filterCutoff: 3400,
    reverb: 0.5,
    inPoint: 0, outPoint: DUR,
    events: [
      { t: 3.45, duration: 1.2, velocity: 0.45, note: 185 },
      { t: 7.35, duration: 1.5, velocity: 0.85, note: 152 },
      { t: 8.55, duration: 1.6, velocity: 0.95, note: 140 },
      { t: 9.80, duration: 2.3, velocity: 1.15, note: 124 },
    ],
  });

  const audioQuench = createLayer('audio', mainComp, {
    id: 'ly_aud_quench',
    name: '火星淬火声效',
    preset: 'sparkQuench',
    volume: 0.52,
    pitch: 420,
    filterCutoff: 2800,
    reverb: 0.35,
    inPoint: 0, outPoint: DUR,
    events: [
      { t: 0.1, duration: 3.2, velocity: 0.38, note: 420 },
      { t: 7.36, duration: 0.9, velocity: 0.65, note: 520 },
      { t: 8.56, duration: 1.0, velocity: 0.72, note: 540 },
      { t: 9.81, duration: 2.4, velocity: 0.92, note: 480 },
    ],
  });

  const audioBell = createLayer('audio', mainComp, {
    id: 'ly_aud_bell',
    name: '钢鸣定型和弦',
    preset: 'bellChord',
    volume: 0.55,
    pitch: 220,
    filterCutoff: 2200,
    reverb: 0.65,
    inPoint: 10.5, outPoint: DUR,
    events: [
      { t: 11.2, duration: 3.6, velocity: 0.82, note: 220 },
    ],
  });

  // Assemble Layer Stack (AE Top-to-Bottom order!)
  mainComp.layers = [
    adjLayer,
    precompSeal,
    impactCtrl,
    mainCam,
    keyLight,
    hearthLight,
    rimLight,
    flashLight,
    sparkLayer,
    hammerPivot,
    hammerGeo,
    strokeLayer,
    heroGeo3D,
    anvilGeo,
    reticleLayer,
    impactField,
    vortexField,
    noiseField,
    sourceTextLayer,
    audioDrone,
    audioHits,
    audioQuench,
    audioBell,
  ];

  // --- Procedural Node Graph (LIVE wiring from TextSource -> TrimGeo / Extrude3D -> FieldBlend -> Deform3D -> GeoOutput!) ---
  const ndText = createNode('TextSource', 36, 95, {
    title: '源文字：锻',
    layerId: sourceTextLayer.id,
    fallbackText: '锻',
    font: 'serif',
    fontSize: 335,
  }, 'nd_text');

  const ndTrim = createNode('TrimGeo', 275, 28, {
    title: '笔画修剪 (写成)',
    driveLayerId: strokeLayer.id,
    start: 0, end: 18, offset: 0,
  }, 'nd_trim');

  const ndExtrude = createNode('Extrude3D', 275, 165, {
    title: '三维挤出 (成块)',
    driveLayerId: heroGeo3D.id,
    depth: 86, bevel: 8.5, bevelSegments: 3, subdivideStep: 28,
  }, 'nd_extrude');

  const ndFieldImp = createNode('FieldNode', 36, 265, {
    title: '锤击冲击场',
    layerId: impactField.id,
    fieldType: 'falloff',
  }, 'nd_fld_imp');

  const ndFieldNoise = createNode('FieldNode', 36, 375, {
    title: '锻纹微扰场',
    layerId: noiseField.id,
    fieldType: 'noise',
  }, 'nd_fld_noise');

  const ndFieldBlend = createNode('FieldBlend', 275, 315, {
    title: '复合空间场',
    mode: 'add',
  }, 'nd_fld_blend');

  const ndDeform = createNode('Deform3D', 525, 195, {
    title: '场驱动锻打变形',
    driveLayerId: heroGeo3D.id,
    bend: 0, twist: 0,
  }, 'nd_deform');

  const ndOut = createNode('GeoOutput', 765, 195, {
    title: '输出：锻字实体/发射/碰撞',
    tag: '主锻字输出',
  }, 'nd_out');

  mainComp.nodeGraph = {
    nodes: [ndText, ndTrim, ndExtrude, ndFieldImp, ndFieldNoise, ndFieldBlend, ndDeform, ndOut],
    edges: [
      { id: 'ed_1', fromNode: 'nd_text', fromPort: 'geo', toNode: 'nd_trim', toPort: 'geo' },
      { id: 'ed_2', fromNode: 'nd_text', fromPort: 'geo', toNode: 'nd_extrude', toPort: 'geo' },
      { id: 'ed_3', fromNode: 'nd_extrude', fromPort: 'geo', toNode: 'nd_deform', toPort: 'geo' },
      { id: 'ed_4', fromNode: 'nd_fld_imp', fromPort: 'field', toNode: 'nd_fld_blend', toPort: 'fieldA' },
      { id: 'ed_5', fromNode: 'nd_fld_noise', fromPort: 'field', toNode: 'nd_fld_blend', toPort: 'fieldB' },
      { id: 'ed_6', fromNode: 'nd_fld_blend', fromPort: 'field', toNode: 'nd_deform', toPort: 'field' },
      { id: 'ed_7', fromNode: 'nd_deform', fromPort: 'geo', toNode: 'nd_out', toPort: 'geo' },
    ],
    groups: [],
    pan: [24, 18],
    zoom: 0.92,
  };

  return {
    version: 1,
    name: '锻字 · 15秒锻造动效工程',
    activeCompId: mainComp.id,
    comps: [mainComp, sealComp],
  };
}
