/**
 * 15-Second Default Demo Project: 「锻字」
 * Built 100% from real editable layers, procedural nodes, keyframes, expressions,
 * spatial fields, puppet pins, 3D extruded PBR solids, shadow-casting lights,
 * camera DOF, surface-emitted particles with mesh/anvil collisions, pre-comp,
 * motion blur, adjustment glow, and procedural built-in audio synth instruments!
 *
 * Storyboard (15.0s @ 60fps):
 *   0.0s - 3.4s  【写成】 Strokes trace into full character via Trim Paths + Node Graph
 *   3.2s - 6.2s  【成块】 2D glyph extrudes into incandescent 3D metal block; camera orbits 3/4
 *   6.2s - 11.2s 【锻打】 Climax! 3D Forging Hammer anticipates, accelerates, strikes (7.4s/8.15s/9.05s);
 *                         Puppet Pin + Spatial Dent/Vortex Fields deform the 3D character;
 *                         Sparks burst from deformed surface and bounce off character + anvil!
 *  11.2s - 15.0s 【冷却】 Heat fades to quenched brushed gunmetal titanium; sparks die;
 *                         Last ~1.4s (13.6s-15.0s) settle rock-steady in hero frame!
 */

import { applyEasyEase, makeProp, setKeyframeAtTime } from './keyframes.js';
import { createNode } from './nodes.js';
import {
  createComp,
  createEffect,
  createLayer,
  createMask,
  createPuppetPin,
  createShapeOperator,
} from './project.js';
import { parametricEllipseToShapeData, parametricRectToShapeData } from './geometry2d.js';

function kf(prop, t, val, easy = true, extra = {}) {
  const k = setKeyframeAtTime(prop, t, val, extra);
  if (easy) applyEasyEase(k, 0.36);
  else {
    k.interpIn = extra.interpIn || 'linear';
    k.interpOut = extra.interpOut || 'linear';
  }
  return k;
}

export function createForgeDemoProject(heroChar = '锻') {
  const mainComp = createComp({
    id: 'comp_forge_main',
    name: '锻字 · 主合成',
    width: 1920,
    height: 1080,
    fps: 60,
    duration: 15,
    bgColor: '#0c0e13',
  });
  mainComp.motionBlur = { enabled: true, shutterAngle: 180, shutterPhase: -90, samples: 7 };

  // Secondary Pre-comp: 「炉火铸印」 (Forge Seal Emblem on the anvil)
  const sealComp = createComp({
    id: 'comp_forge_seal',
    name: '预合成：炉火铸印',
    width: 900,
    height: 900,
    fps: 60,
    duration: 15,
    bgColor: '#000000',
  });
  sealComp.transparentBg = true;

  const outerRing = createLayer('shape', sealComp, {
    id: 'seal_ring_outer',
    name: '铸印外环',
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([450, 450, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(72),
    },
    shape: {
      path: makeProp(parametricEllipseToShapeData({ rx: 340, ry: 340 })),
      fillEnabled: false,
      strokeEnabled: true,
      strokeColor: makeProp('#ff8b3d'),
      strokeWidth: makeProp(6),
      operators: [
        {
          ...createShapeOperator('trim'),
          start: makeProp(0),
          end: makeProp(82),
          offset: makeProp(0),
          mode: 'simultaneous',
        },
      ],
    },
    effects: [createEffect('glow')],
  });
  kf(outerRing.transform.rotation, 0, [0, 0, 0], false);
  kf(outerRing.transform.rotation, 15, [0, 0, 360], false);

  const innerMarks = createLayer('shape', sealComp, {
    id: 'seal_marks_inner',
    name: '八卦刻度阵',
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([450, 450, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(55),
    },
    shape: {
      path: makeProp(parametricRectToShapeData({ width: 22, height: 64, roundness: 4, cx: 0, cy: -275 })),
      fillEnabled: true,
      fillColor: makeProp('#ffb35c'),
      strokeEnabled: false,
      operators: [
        {
          ...createShapeOperator('repeater'),
          copies: makeProp(12),
          position: makeProp([0, 0]),
          rotation: makeProp(30),
          scale: makeProp([100, 100]),
          startOpacity: 85,
          endOpacity: 85,
        },
      ],
    },
  });
  kf(innerMarks.transform.rotation, 0, [0, 0, 0], false);
  kf(innerMarks.transform.rotation, 15, [0, 0, -180], false);

  sealComp.layers = [innerMarks, outerRing];

  // --- Main Comp Layers (Top-to-Bottom AE stack) ---

  // 1. Camera (Active 3D Camera with animated orbit, focus & expression impact micro-shake)
  const cameraLayer = createLayer('camera', mainComp, {
    id: 'lyr_cam',
    name: '主摄像机',
  });
  kf(cameraLayer.camera.position, 0.0, [960, 505, -1090]);
  kf(cameraLayer.camera.position, 3.2, [920, 495, -960]);
  kf(cameraLayer.camera.position, 6.0, [640, 420, -980]);
  kf(cameraLayer.camera.position, 8.8, [680, 445, -890]);
  kf(cameraLayer.camera.position, 11.4, [735, 455, -990]);
  kf(cameraLayer.camera.position, 13.6, [790, 468, -1030]);
  kf(cameraLayer.camera.position, 15.0, [790, 468, -1030]);

  kf(cameraLayer.camera.target, 0.0, [960, 535, 0]);
  kf(cameraLayer.camera.target, 6.0, [960, 535, 0]);
  kf(cameraLayer.camera.target, 13.6, [960, 535, 0]);
  kf(cameraLayer.camera.target, 15.0, [960, 535, 0]);
  // Real deterministic camera impact shake gated to the 3 hammer strikes!
  cameraLayer.camera.target.expression = {
    enabled: true,
    code: [
      'let e1 = Math.max(0, 1 - Math.abs(time - 7.48) * 3.5);',
      'let e2 = Math.max(0, 1 - Math.abs(time - 8.23) * 3.5);',
      'let e3 = Math.max(0, 1 - Math.abs(time - 9.15) * 2.6);',
      'let amp = e1 * 12 + e2 * 16 + e3 * 28;',
      'let w = wiggle(18, 1);',
      '[value[0] + (w[0] - value[0]) * amp, value[1] + (w[1] - value[1]) * amp, value[2]]',
    ].join('; '),
    error: null,
  };

  kf(cameraLayer.camera.fov, 0.0, 38);
  kf(cameraLayer.camera.fov, 6.0, 40);
  kf(cameraLayer.camera.fov, 9.0, 43);
  kf(cameraLayer.camera.fov, 13.6, 38);

  kf(cameraLayer.camera.focusDistance, 0.0, 1090);
  kf(cameraLayer.camera.focusDistance, 6.0, 1020);
  kf(cameraLayer.camera.focusDistance, 9.0, 930);
  kf(cameraLayer.camera.focusDistance, 13.6, 1055);

  kf(cameraLayer.camera.aperture, 0.0, 3.0);
  kf(cameraLayer.camera.aperture, 6.0, 7.5);
  kf(cameraLayer.camera.aperture, 9.2, 9.0);
  kf(cameraLayer.camera.aperture, 13.6, 4.5);

  // 2. Lights (Parallel Shadow Caster + Forge Hearth Point Light + Cool Steel Rim Light)
  const keyLight = createLayer('light', mainComp, {
    id: 'lyr_light_key',
    name: '主锻光 (投影)',
    light: {
      lightType: 'parallel',
      color: makeProp('#ffe6c8'),
      intensity: makeProp(1.95),
      position: makeProp([1340, 130, -820]),
      target: makeProp([960, 560, 0]),
      castShadows: true,
    },
  });
  kf(keyLight.light.intensity, 0.0, 1.8);
  kf(keyLight.light.intensity, 6.5, 2.2);
  kf(keyLight.light.intensity, 13.6, 2.1);

  const forgeLight = createLayer('light', mainComp, {
    id: 'lyr_light_forge',
    name: '炉心炙焰光',
    light: {
      lightType: 'point',
      color: makeProp('#ff6b1a'),
      intensity: makeProp(1.6),
      position: makeProp([960, 720, -280]),
      target: makeProp([960, 520, 0]),
      castShadows: false,
    },
  });
  kf(forgeLight.light.intensity, 0.0, 1.1);
  kf(forgeLight.light.intensity, 3.5, 2.2);
  kf(forgeLight.light.intensity, 7.40, 3.4);
  kf(forgeLight.light.intensity, 7.75, 2.0);
  kf(forgeLight.light.intensity, 8.15, 3.8);
  kf(forgeLight.light.intensity, 8.55, 2.2);
  kf(forgeLight.light.intensity, 9.05, 5.0);
  kf(forgeLight.light.intensity, 10.6, 1.9);
  kf(forgeLight.light.intensity, 13.4, 0.35);

  const rimLight = createLayer('light', mainComp, {
    id: 'lyr_light_rim',
    name: '冷锋轮廓光',
    light: {
      lightType: 'point',
      color: makeProp('#74bfff'),
      intensity: makeProp(0.85),
      position: makeProp([520, 260, 420]),
      target: makeProp([960, 520, 0]),
      castShadows: false,
    },
  });
  kf(rimLight.light.intensity, 0.0, 0.7);
  kf(rimLight.light.intensity, 10.8, 1.0);
  kf(rimLight.light.intensity, 13.5, 2.6);

  // 3. Adjustment Layer: Heat Glow (Bounded by feathered elliptical mask)
  const adjGlow = createLayer('adjustment', mainComp, {
    id: 'lyr_adj_glow',
    name: '调整层：热浪辉光',
    effects: [createEffect('glow')],
    masks: [createMask(mainComp, 'ellipse')],
  });
  adjGlow.effects[0].params.threshold.value = 0.48;
  adjGlow.effects[0].params.radius.value = 34;
  kf(adjGlow.effects[0].params.intensity, 0.0, 0.42);
  kf(adjGlow.effects[0].params.intensity, 3.5, 0.65);
  kf(adjGlow.effects[0].params.intensity, 7.40, 1.05);
  kf(adjGlow.effects[0].params.intensity, 8.15, 1.15);
  kf(adjGlow.effects[0].params.intensity, 9.05, 1.48);
  kf(adjGlow.effects[0].params.intensity, 11.5, 0.48);
  kf(adjGlow.effects[0].params.intensity, 13.6, 0.25);

  // 4. Spatial Fields (Shared by 3D Hero Character deformation AND Spark Particles!)
  const dentField = createLayer('field', mainComp, {
    id: 'lyr_field_dent',
    name: '锻打冲击衰减场',
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([1000, 495, -45]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(100),
    },
    field: {
      fieldType: 'falloff',
      directionMode: 'dent',
      blendMode: 'add',
      strength: makeProp(0),
      radius: makeProp(195),
      frequency: makeProp(0.015),
      bounded: true,
    },
  });
  kf(dentField.field.strength, 0.0, 0);
  kf(dentField.field.strength, 7.28, 0);
  kf(dentField.field.strength, 7.40, 22);
  kf(dentField.field.strength, 7.80, 10);
  kf(dentField.field.strength, 8.05, 12);
  kf(dentField.field.strength, 8.15, 30);
  kf(dentField.field.strength, 8.65, 14);
  kf(dentField.field.strength, 8.95, 16);
  kf(dentField.field.strength, 9.05, 44);
  kf(dentField.field.strength, 9.90, 22);
  kf(dentField.field.strength, 12.2, 14);

  const vortexField = createLayer('field', mainComp, {
    id: 'lyr_field_vortex',
    name: '热流旋涡空间场',
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([960, 520, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(100),
    },
    field: {
      fieldType: 'vortex',
      blendMode: 'add',
      strength: makeProp(8),
      radius: makeProp(360),
      frequency: makeProp(0.018),
      axis: [0, 1, 0.3],
      inwardPull: -0.22,
      bounded: true,
    },
  });
  kf(vortexField.field.strength, 0.0, 3);
  kf(vortexField.field.strength, 7.4, 24);
  kf(vortexField.field.strength, 9.05, 42);
  kf(vortexField.field.strength, 12.5, 4);

  // 5. Particle Sparks (Surface emission from deformed 3D Character + Collisions with Character & Anvil!)
  const sparksLayer = createLayer('particle', mainComp, {
    id: 'lyr_particles_sparks',
    name: '锻打迸溅火星',
    inPoint: 0.4,
    outPoint: 14.6,
    motionBlur: true,
    particles: {
      seed: 7102,
      emitters: [
        {
          id: 'em_sparks_surface',
          name: '字块表面火星发射器',
          enabled: true,
          sourceType: 'surface',
          sourceLayerId: 'lyr_hero_3d',
          rate: 25,
          rateProp: makeProp(20),
          speed: 310,
          direction: [0.15, 0.75, 0.4],
          normalWeight: 0.8,
          spread: 0.95,
          spreadRadius: 8,
          inheritVelocity: 0.4,
          life: 1.45,
          size: 7.5,
          drag: 0.7,
          colorStart: '#fff6c4',
          colorEnd: '#ff3b00',
          opacity: 1,
        },
      ],
      forces: {
        gravity: [0, -520, 0],
        wind: [28, 35, 0],
        attractPos: [0, 0, 0],
        attractStrength: 0,
        fieldStrength: 1.0,
      },
      colliders: [
        {
          id: 'col_hero_mesh',
          name: '字块实体表面碰撞',
          type: 'mesh',
          layerId: 'lyr_hero_3d',
          enabled: true,
          bounce: 0.56,
          friction: 0.22,
          colorOnHit: '#ffe29a',
          lifeScaleOnHit: 0.85,
          secondaryBurst: 2,
        },
        {
          id: 'col_anvil_plane',
          name: '铁砧台面碰撞',
          type: 'plane',
          enabled: true,
          y: -195,
          normal: [0, 1, 0],
          bounds: [430, 260],
          bounce: 0.52,
          friction: 0.28,
          colorOnHit: '#ff8a2a',
          lifeScaleOnHit: 0.72,
          secondaryBurst: 2,
        },
      ],
      trail: {
        enabled: true,
        length: 14,
        width: 3.4,
        fade: 0.88,
        color: '#ffb44c',
      },
    },
  });
  const emRateProp = sparksLayer.particles.emitters[0].rateProp;
  kf(emRateProp, 0.4, 24);
  kf(emRateProp, 3.2, 32);
  kf(emRateProp, 6.2, 42);
  kf(emRateProp, 7.28, 55);
  kf(emRateProp, 7.40, 720, false);
  kf(emRateProp, 7.72, 110);
  kf(emRateProp, 8.05, 95);
  kf(emRateProp, 8.15, 920, false);
  kf(emRateProp, 8.55, 130);
  kf(emRateProp, 8.95, 140);
  kf(emRateProp, 9.05, 1450, false);
  kf(emRateProp, 9.55, 220);
  kf(emRateProp, 10.6, 55);
  kf(emRateProp, 11.8, 12);
  kf(emRateProp, 12.8, 0);

  // 6. 3D Forging Hammer Rig (Pivot Null -> Handle + Hammer Head with Anticipation/Strike/Follow-through + Motion Blur!)
  const hammerRig = createLayer('null', mainComp, {
    id: 'lyr_hammer_rig',
    name: '锻锤枢轴控制器',
    is3D: true,
    motionBlur: true,
    inPoint: 5.7,
    outPoint: 11.6,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([1340, 290, -140]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, -18, 52]),
      opacity: makeProp(100),
    },
  });
  // Swing choreography: entry -> wind-up anticipation -> blazing acceleration -> strike -> rebound -> climax strike -> follow-through exit
  kf(hammerRig.transform.position, 5.7, [1520, 170, -160]);
  kf(hammerRig.transform.position, 6.4, [1320, 230, -120]);
  kf(hammerRig.transform.position, 7.05, [1310, 200, -110]); // anticipation peak
  kf(hammerRig.transform.position, 7.40, [1110, 445, -75]);  // Strike 1
  kf(hammerRig.transform.position, 7.75, [1260, 240, -105]); // rebound
  kf(hammerRig.transform.position, 7.95, [1295, 205, -105]); // wind-up 2
  kf(hammerRig.transform.position, 8.15, [1105, 452, -72]);  // Strike 2
  kf(hammerRig.transform.position, 8.55, [1310, 180, -115]); // huge climax anticipation!
  kf(hammerRig.transform.position, 8.85, [1335, 165, -115]);
  kf(hammerRig.transform.position, 9.05, [1095, 462, -68]);  // CLIMAX STRIKE 3!
  kf(hammerRig.transform.position, 9.45, [1230, 315, -90]);  // heavy follow-through
  kf(hammerRig.transform.position, 10.1, [1360, 210, -135]);
  kf(hammerRig.transform.position, 11.4, [1640, 110, -240]); // exit cleanly

  kf(hammerRig.transform.rotation, 5.7, [0, -22, 68]);
  kf(hammerRig.transform.rotation, 7.05, [0, -20, 76]); // raised back
  kf(hammerRig.transform.rotation, 7.40, [0, -15, 22]); // slam angle
  kf(hammerRig.transform.rotation, 7.95, [0, -20, 74]);
  kf(hammerRig.transform.rotation, 8.15, [0, -15, 20]);
  kf(hammerRig.transform.rotation, 8.85, [0, -22, 86]); // maximum wind-up
  kf(hammerRig.transform.rotation, 9.05, [0, -14, 16]); // climax slam
  kf(hammerRig.transform.rotation, 9.45, [0, -16, 36]);
  kf(hammerRig.transform.rotation, 11.4, [0, -25, 84]);

  const hammerHead = createLayer('mesh3d', mainComp, {
    id: 'lyr_hammer_head',
    name: '锻锤铁首',
    parentId: hammerRig.id,
    inPoint: 5.7,
    outPoint: 11.6,
    motionBlur: true,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([-145, 20, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, -18]),
      opacity: makeProp(100),
    },
    mesh3d: {
      sourceType: 'inline',
      inlineShape: parametricRectToShapeData({ width: 148, height: 84, roundness: 12 }),
      extrude: {
        depth: makeProp(86),
        bevelWidth: makeProp(4.5),
        bevelDepth: makeProp(5.5),
        bendAngle: makeProp(0),
        twistAngle: makeProp(0),
      },
      receiveFields: false,
      castShadows: true,
      receiveShadows: true,
      material: {
        baseColor: makeProp('#5c6674'),
        metallic: makeProp(0.92),
        roughness: makeProp(0.28),
        emissiveColor: makeProp('#ff6b22'),
        emissiveIntensity: makeProp(0.08),
        opacity: makeProp(1),
      },
    },
  });

  const hammerHandle = createLayer('mesh3d', mainComp, {
    id: 'lyr_hammer_handle',
    name: '锻锤木柄',
    parentId: hammerRig.id,
    inPoint: 5.7,
    outPoint: 11.6,
    motionBlur: true,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([40, -15, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, -18]),
      opacity: makeProp(100),
    },
    mesh3d: {
      sourceType: 'inline',
      inlineShape: parametricRectToShapeData({ width: 320, height: 24, roundness: 8 }),
      extrude: {
        depth: makeProp(24),
        bevelWidth: makeProp(2.5),
        bevelDepth: makeProp(2.5),
        bendAngle: makeProp(0),
        twistAngle: makeProp(0),
      },
      receiveFields: false,
      castShadows: true,
      receiveShadows: true,
      material: {
        baseColor: makeProp('#573b29'),
        metallic: makeProp(0.08),
        roughness: makeProp(0.76),
        emissiveColor: makeProp('#000000'),
        emissiveIntensity: makeProp(0),
        opacity: makeProp(1),
      },
    },
  });

  // 7. Hero 3D Extruded Character (Driven by Node Graph -> Source Text -> 3D Extrude -> Field Deform + Puppet Pin!)
  const hero3d = createLayer('mesh3d', mainComp, {
    id: 'lyr_hero_3d',
    name: '锻字三维实体',
    inPoint: 2.8,
    outPoint: 15.0,
    motionBlur: true,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([960, 520, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(100),
    },
    mesh3d: {
      sourceType: 'node',
      sourceNodeOutputId: 'hero_3d_out',
      extrude: {
        depth: makeProp(84),
        bevelWidth: makeProp(3.6),
        bevelDepth: makeProp(5.0),
        bendAngle: makeProp(0),
        twistAngle: makeProp(0),
      },
      pins: [
        createPuppetPin('锤击形变点', [42, -30, 0]),
      ],
      receiveFields: true,
      fieldStrength: 1.0,
      fieldIds: ['lyr_field_dent', 'lyr_field_vortex'],
      castShadows: true,
      receiveShadows: true,
      material: {
        baseColor: makeProp('#d88c42'),
        metallic: makeProp(0.65),
        roughness: makeProp(0.42),
        emissiveColor: makeProp('#ff5a12'),
        emissiveIntensity: makeProp(0),
        opacity: makeProp(1),
      },
    },
  });

  // Animate Puppet Pin impact dent + twist recoil
  const heroPin = hero3d.mesh3d.pins[0];
  kf(heroPin.pos, 2.8, [42, -30, 0]);
  kf(heroPin.pos, 7.30, [42, -30, 0]);
  kf(heroPin.pos, 7.42, [56, -8, 18]);
  kf(heroPin.pos, 7.80, [48, -22, 6]);
  kf(heroPin.pos, 8.17, [60, -2, 24]);
  kf(heroPin.pos, 8.60, [52, -16, 10]);
  kf(heroPin.pos, 9.07, [68, 8, 32]);
  kf(heroPin.pos, 9.75, [54, -12, 16]);
  kf(heroPin.pos, 11.8, [50, -18, 12]);

  kf(hero3d.mesh3d.extrude.twistAngle, 2.8, 0);
  kf(hero3d.mesh3d.extrude.twistAngle, 7.3, 0);
  kf(hero3d.mesh3d.extrude.twistAngle, 7.42, -6);
  kf(hero3d.mesh3d.extrude.twistAngle, 8.17, 7);
  kf(hero3d.mesh3d.extrude.twistAngle, 9.07, -11);
  kf(hero3d.mesh3d.extrude.twistAngle, 10.6, 2);
  kf(hero3d.mesh3d.extrude.twistAngle, 12.6, 0);

  // Animate PBR material: Phase 2 glowing molten iron -> Phase 3 blazing white-orange -> Phase 4 quenched brushed steel!
  kf(hero3d.mesh3d.material.opacity, 2.8, 0);
  kf(hero3d.mesh3d.material.opacity, 3.4, 1);

  kf(hero3d.mesh3d.material.baseColor, 2.8, '#e8a848');
  kf(hero3d.mesh3d.material.baseColor, 5.8, '#4a2b1d');
  kf(hero3d.mesh3d.material.baseColor, 9.1, '#58301e');
  kf(hero3d.mesh3d.material.baseColor, 13.4, '#8d9cb2');

  kf(hero3d.mesh3d.material.metallic, 2.8, 0.55);
  kf(hero3d.mesh3d.material.metallic, 5.8, 0.72);
  kf(hero3d.mesh3d.material.metallic, 13.4, 0.94);

  kf(hero3d.mesh3d.material.roughness, 2.8, 0.45);
  kf(hero3d.mesh3d.material.roughness, 6.2, 0.38);
  kf(hero3d.mesh3d.material.roughness, 13.4, 0.22);

  kf(hero3d.mesh3d.material.emissiveIntensity, 2.8, 0.72);
  kf(hero3d.mesh3d.material.emissiveIntensity, 5.2, 1.05);
  kf(hero3d.mesh3d.material.emissiveIntensity, 7.40, 1.25);
  kf(hero3d.mesh3d.material.emissiveIntensity, 8.15, 1.38);
  kf(hero3d.mesh3d.material.emissiveIntensity, 9.05, 1.55);
  kf(hero3d.mesh3d.material.emissiveIntensity, 11.2, 0.65);
  kf(hero3d.mesh3d.material.emissiveIntensity, 13.6, 0.05);

  // 8. Phase 1 Stroke-by-Stroke Calligraphic Reveal (Shape Layer bound to Node Graph Trimmed Glyph!)
  const strokeReveal = createLayer('shape', mainComp, {
    id: 'lyr_stroke_reveal',
    name: '笔画书写描边',
    is3D: true,
    inPoint: 0.0,
    outPoint: 4.1,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([960, 520, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(100),
    },
    shape: {
      path: makeProp({ contours: [] }),
      sourceNodeOutputId: 'hero_stroke_out',
      fillEnabled: false,
      strokeEnabled: true,
      strokeColor: makeProp('#ffd166'),
      strokeWidth: makeProp(6.5),
      operators: [],
    },
    effects: [createEffect('glow')],
  });
  strokeReveal.effects[0].params.intensity.value = 1.1;
  kf(strokeReveal.transform.opacity, 0.0, 100);
  kf(strokeReveal.transform.opacity, 3.1, 100);
  kf(strokeReveal.transform.opacity, 3.9, 0);

  // 9. Source Text Layer (The single source of truth for the forged character! Editing this regenerates everything!)
  const sourceText = createLayer('text', mainComp, {
    id: 'lyr_source_text',
    name: '源字形文字',
    is3D: true,
    inPoint: 1.6,
    outPoint: 3.9,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([960, 520, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([0, 0, 0]),
      opacity: makeProp(100),
    },
    text: {
      content: heroChar,
      fontId: 'serif-cjk',
      fontSize: makeProp(410),
      lineHeight: 1.2,
      tracking: makeProp(0),
      align: 'center',
      fillColor: '#ffb74d',
      strokeColor: '#fff2cc',
      strokeWidth: 0,
      animator: {
        enabled: true,
        unit: 'char',
        start: makeProp(0),
        end: makeProp(100),
        offset: makeProp(0),
        softness: 20,
        position: makeProp([0, 0]),
        rotation: makeProp(0),
        scale: makeProp([100, 100]),
        opacity: makeProp(100),
      },
    },
  });
  kf(sourceText.transform.opacity, 1.6, 0);
  kf(sourceText.transform.opacity, 3.0, 88);
  kf(sourceText.transform.opacity, 3.8, 0);

  // 10. Precomp Seal projected horizontally onto the Forge Anvil!
  const precompSeal = createLayer('precomp', mainComp, {
    id: 'lyr_precomp_seal',
    name: '炉火铸印 (预合成)',
    is3D: true,
    blendMode: 'screen',
    compId: sealComp.id,
    transform: {
      anchor: makeProp([450, 450, 0]),
      position: makeProp([960, 712, 0]),
      scale: makeProp([95, 95, 100]),
      rotation: makeProp([90, 0, 0]),
      opacity: makeProp(75),
    },
  });
  // Time Remapping on precomp: steady rotation -> accelerates into forging -> slows on cooldown!
  kf(precompSeal.precomp.timeRemap, 0.0, 0.0, false);
  kf(precompSeal.precomp.timeRemap, 6.2, 5.2, false);
  kf(precompSeal.precomp.timeRemap, 9.5, 11.8, false);
  kf(precompSeal.precomp.timeRemap, 13.6, 13.5, false);
  kf(precompSeal.precomp.timeRemap, 15.0, 13.8, false);

  // 11. 3D Forge Anvil Pedestal (Receives real PCF shadows & collides with sparks!)
  const anvilLayer = createLayer('mesh3d', mainComp, {
    id: 'lyr_anvil_base',
    name: '玄铁锻砧台座',
    is3D: true,
    transform: {
      anchor: makeProp([0, 0, 0]),
      position: makeProp([960, 745, 0]),
      scale: makeProp([100, 100, 100]),
      rotation: makeProp([90, 0, 0]),
      opacity: makeProp(100),
    },
    mesh3d: {
      sourceType: 'inline',
      inlineShape: parametricRectToShapeData({ width: 920, height: 540, roundness: 36 }),
      extrude: {
        depth: makeProp(60),
        bevelWidth: makeProp(8),
        bevelDepth: makeProp(10),
        bendAngle: makeProp(0),
        twistAngle: makeProp(0),
      },
      receiveFields: false,
      castShadows: false,
      receiveShadows: true,
      material: {
        baseColor: makeProp('#1d222b'),
        metallic: makeProp(0.75),
        roughness: makeProp(0.52),
        emissiveColor: makeProp('#ff4400'),
        emissiveIntensity: makeProp(0.03),
        opacity: makeProp(1),
      },
    },
  });

  // Align particle anvil collider Y = 540 - 745 + 30 = -175
  sparksLayer.particles.colliders[1].y = -175;

  // 12. Audio Synth Layers (Soundtrack & Impact SFX)
  const audioDrone = createLayer('audio', mainComp, {
    id: 'lyr_aud_drone',
    name: '音色：玄铁炉火铺底',
    inPoint: 0,
    outPoint: 14.8,
    audio: {
      preset: 'drone',
      pitchHz: 58,
      gain: 0.42,
      level: 1,
      pan: 0,
      noteDuration: 14.5,
      triggers: [0.05],
      muted: false,
    },
  });

  const audioWrite = createLayer('audio', mainComp, {
    id: 'lyr_aud_write',
    name: '音色：笔画金石轻鸣',
    inPoint: 0.2,
    outPoint: 4.5,
    audio: {
      preset: 'chime',
      pitchHz: 528,
      gain: 0.28,
      level: 1,
      pan: -0.15,
      noteDuration: 1.2,
      triggers: [0.3, 1.35, 2.45],
      muted: false,
    },
  });

  const audioHammer = createLayer('audio', mainComp, {
    id: 'lyr_aud_hammer',
    name: '音色：锻锤重击',
    inPoint: 7.0,
    outPoint: 10.5,
    audio: {
      preset: 'hammer',
      pitchHz: 96,
      gain: 0.92,
      level: 1,
      pan: 0.08,
      noteDuration: 1.4,
      triggers: [7.40, 8.15, 9.05],
      muted: false,
    },
  });

  const audioSparks = createLayer('audio', mainComp, {
    id: 'lyr_aud_sparks',
    name: '音色：炽铁火花迸溅',
    inPoint: 7.2,
    outPoint: 11.2,
    audio: {
      preset: 'sparks',
      pitchHz: 420,
      gain: 0.45,
      level: 1,
      pan: -0.1,
      noteDuration: 0.95,
      triggers: [7.42, 8.18, 9.08],
      muted: false,
    },
  });

  const audioQuench = createLayer('audio', mainComp, {
    id: 'lyr_aud_quench',
    name: '音色：淬火余韵定音',
    inPoint: 11.2,
    outPoint: 14.8,
    audio: {
      preset: 'chime',
      pitchHz: 392,
      gain: 0.38,
      level: 1,
      pan: 0,
      noteDuration: 2.8,
      triggers: [11.5],
      muted: false,
    },
  });

  mainComp.layers = [
    cameraLayer,
    keyLight,
    forgeLight,
    rimLight,
    adjGlow,
    dentField,
    vortexField,
    sparksLayer,
    hammerHead,
    hammerHandle,
    hammerRig,
    hero3d,
    strokeReveal,
    sourceText,
    precompSeal,
    anvilLayer,
    audioDrone,
    audioWrite,
    audioHammer,
    audioSparks,
    audioQuench,
  ];

  // --- Procedural Node Graph in Main Comp ---
  const nText = createNode('sourceText', 60, 140, {
    id: 'nd_text',
    title: '文字字形源 (锻字)',
    params: { layerId: sourceText.id, fallbackText: heroChar, fontId: 'serif-cjk', fontSize: 410 },
  });
  const depthProp = makeProp(84);
  kf(depthProp, 2.8, 4);
  kf(depthProp, 5.2, 86);
  const nDepthParam = createNode('paramValue', 60, 320, {
    id: 'nd_depth_param',
    title: '挤出厚度动画',
    params: { base: 84, amp: 0, freq: 0.5, phase: 0, valueProp: depthProp },
  });
  const nTrim = createNode('trimGeo', 340, 80, {
    id: 'nd_trim',
    title: '轮廓路径导出',
    params: { start: 0, end: 100, offset: 0, mode: 'sequential' },
  });
  const nStrokeOut = createNode('outputGeo', 620, 80, {
    id: 'nd_stroke_out',
    title: '输出：描边书写路径',
    params: { outputId: 'hero_stroke_out', label: '描边书写路径' },
  });
  const nExtrude = createNode('extrude3D', 340, 260, {
    id: 'nd_extrude',
    title: '三维实体挤出',
    params: { depth: 84, bevelWidth: 3.6, bevelDepth: 5.0, maxEdgeLen: 26, sideSegments: 4 },
  });
  const nField = createNode('fieldSource', 340, 440, {
    id: 'nd_field',
    title: '引用：锻打冲击场',
    params: { layerId: dentField.id, fieldType: 'falloff', strength: 20, radius: 195 },
  });
  const nDeform = createNode('deformGeo', 620, 260, {
    id: 'nd_deform',
    title: '锻打场变形',
    params: { bendAngle: 0, twistAngle: 0, fieldStrength: 0.35 },
  });
  const nHeroOut = createNode('outputGeo', 890, 260, {
    id: 'nd_hero_out',
    title: '输出：主锻字三维块',
    params: { outputId: 'hero_3d_out', label: '主锻字三维块' },
  });

  mainComp.nodeGraph = {
    nodes: [nText, nDepthParam, nTrim, nStrokeOut, nExtrude, nField, nDeform, nHeroOut],
    edges: [
      { id: 'ed_1', fromNode: nText.id, fromPort: 'geo', toNode: nTrim.id, toPort: 'geo' },
      { id: 'ed_2', fromNode: nTrim.id, fromPort: 'geo', toNode: nStrokeOut.id, toPort: 'geo' },
      { id: 'ed_3', fromNode: nText.id, fromPort: 'geo', toNode: nExtrude.id, toPort: 'geo' },
      { id: 'ed_3b', fromNode: nDepthParam.id, fromPort: 'val', toNode: nExtrude.id, toPort: 'depth' },
      { id: 'ed_4', fromNode: nExtrude.id, fromPort: 'geo', toNode: nDeform.id, toPort: 'geo' },
      { id: 'ed_5', fromNode: nField.id, fromPort: 'field', toNode: nDeform.id, toPort: 'field' },
      { id: 'ed_6', fromNode: nDeform.id, fromPort: 'geo', toNode: nHeroOut.id, toPort: 'geo' },
    ],
  };

  // Store animated curve on node trim param cleanly by syncing in eval or animating via expression/timeline!
  // Wait: let's add explicit keyframeable support for `nTrim.params.end` during Phase 1 (12% at t=0 -> 100% at t=3.1s)!
  // Let's also allow `trimGeo` node in `evalComp` OR make `nTrim` read an animated parameter cleanly:
  // Even better: attach a small `endProp` on `nTrim.params` OR let `nTrimParam` drive Phase 1 progress via time ramp!
  // Let's check: in nodes.js `trimGeo` uses `st`/`end` inputs or `p.end`. If we add `endProp` support or link `strokeReveal` directly to `sourceText` + Trim operator, wait:
  // Let's support `trimGeo` animated `endProp` OR let `paramValue` have optional `keyframes`!
  // Wait: if `strokeReveal` uses `sourceNodeOutputId: 'hero_stroke_out'` AND `nTrim` has animated `end: makeProp(...)`, wait — in `nodes.js`, `p.end` is a number unless evaluated!
  // Let's make `strokeReveal` use `sourceText` contours via `shape.operators` `[Trim Paths]` OR make `nodes.js` evaluate `paramValue` keyframes!
  // Actually, making `strokeReveal` ALSO have a real keyframed `Trim Paths` operator on the Shape Layer (so users see `修剪路径` right in the Shape Inspector and Timeline!) AND piping `nText -> nExtrude -> nDeform -> nHeroOut` in the Node Graph gives the best of BOTH worlds!
  // Wait: what if `nTrim` also works in Node Graph? Keeping `nTrim` connected to `nStrokeOut` with `end: 100` (and `strokeReveal` applying its own animated `Trim` from `14% -> 100%` on top of `hero_stroke_out`) means BOTH editing `nTrim` in the Node Graph AND animating `修剪路径` in the Shape Inspector/Timeline work together!
  const strokeTrim = createShapeOperator('trim');
  strokeTrim.mode = 'sequential';
  kf(strokeTrim.end, 0.0, 14);
  kf(strokeTrim.end, 1.4, 58);
  kf(strokeTrim.end, 3.1, 100);
  strokeReveal.shape.operators = [strokeTrim];

  return {
    version: 1,
    name: '锻字 · 示例工程',
    activeCompId: mainComp.id,
    comps: [mainComp, sealComp],
    selectedLayerIds: [hero3d.id],
    selectedPropPath: 'material.emissiveIntensity',
    selectedNodeIds: [nHeroOut.id],
    heroCharacter: heroChar,
  };
}
