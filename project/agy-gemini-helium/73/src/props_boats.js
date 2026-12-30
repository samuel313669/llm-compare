// Detailed fishing vessels with hollow wheelhouses, full interiors (wheel, glowing radar/sonar, chart, thermos, enamel mug, yellow raincoat, amulet & catch photo), lifebuoys, tire fenders, masts, distant trawler, plus harbor cat & seagulls!

import { MeshBuilder, buildPanelMesh } from './geometry.js';
import { m4, hexToRgb, TAU } from './math.js';
import { WATER_Y } from './props_world.js';

function createGroup(parent = null) {
  return { children: [], matrix: m4.create(), parent };
}

function addLocalPart(scene, bucket, group, mesh, opts = {}) {
  const item = {
    mesh,
    tex: opts.tex || scene.textures.white,
    matrix: m4.create(),
    localMatrix: opts.localMatrix || m4.create(),
    wetness: opts.wetness ?? 0.42,
    emissive: opts.emissive ?? 0.0,
    emissiveColor: opts.emissiveColor || [1, 1, 1],
    caustics: opts.caustics ?? 0.0,
    outlineWidth: opts.outlineWidth ?? 0.012,
    noOutline: opts.noOutline ?? false,
    doubleSided: opts.doubleSided ?? false,
    castShadow: opts.castShadow ?? true,
    tint: opts.tint,
    opacity: opts.opacity,
    droplets: opts.droplets,
    color: opts.color || [1, 1, 1],
    intensity: opts.intensity,
    group,
  };
  bucket.push(item);
  group.children.push(item);
  return item;
}

export function syncGroupTransforms(group) {
  for (const ch of group.children) {
    m4.multiply(ch.matrix, group.matrix, ch.localMatrix);
  }
}

function buildLoftedHull(length, beam, freeboard, draft, accentHex) {
  const hull = new MeshBuilder();
  const trim = new MeshBuilder();
  const white = hexToRgb('#f4f7f5');
  const boot = hexToRgb('#2d596b');
  const accent = hexToRgb(accentHex);
  const deckCol = hexToRgb('#c8d4d4');

  const hl = length * 0.5;
  // Stations from stern (-hl) to flared pointed bow (+hl)
  const stations = [
    { z: -1.00, w: 0.78, d: -draft * 0.72, f: freeboard * 0.88 },
    { z: -0.62, w: 0.96, d: -draft * 0.95, f: freeboard * 0.90 },
    { z: -0.15, w: 1.00, d: -draft * 1.00, f: freeboard * 0.94 },
    { z:  0.38, w: 0.90, d: -draft * 0.92, f: freeboard * 1.04 },
    { z:  0.76, w: 0.54, d: -draft * 0.65, f: freeboard * 1.22 },
    { z:  1.00, w: 0.03, d: -draft * 0.10, f: freeboard * 1.44 },
  ];

  const keel = (s) => [0, s.d, s.z * hl];
  const chineL = (s) => [-s.w * beam * 0.42, s.d * 0.32, s.z * hl];
  const chineR = (s) => [s.w * beam * 0.42, s.d * 0.32, s.z * hl];
  const gunL = (s) => [-s.w * beam * 0.52, s.f, s.z * hl];
  const gunR = (s) => [s.w * beam * 0.52, s.f, s.z * hl];
  const deckL = (s) => [-s.w * beam * 0.46, 0.20, s.z * hl];
  const deckR = (s) => [s.w * beam * 0.46, 0.20, s.z * hl];

  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    // Lower bottom hull (below waterline -> dark cyan-slate boot)
    hull.addQuad(keel(a), keel(b), chineR(b), chineR(a), boot);
    hull.addQuad(keel(b), keel(a), chineL(a), chineL(b), boot);
    // Upper flared white freeboard
    hull.addQuad(chineR(a), chineR(b), gunR(b), gunR(a), white);
    hull.addQuad(chineL(b), chineL(a), gunL(a), gunL(b), white);
    // Gunwale inner face down to recessed deck
    hull.addQuad(gunR(a), gunR(b), deckR(b), deckR(a), white);
    hull.addQuad(gunL(b), gunL(a), deckL(a), deckL(b), white);
    // Recessed flat deck floor
    hull.addQuad(deckL(a), deckR(a), deckR(b), deckL(b), deckCol);
    // Gunwale lip rail cap
    trim.addBeam(gunL(a), gunL(b), 0.042, accent, 5);
    trim.addBeam(gunR(a), gunR(b), 0.042, accent, 5);
  }
  // Transom stern closure
  const st = stations[0];
  hull.addQuad(keel(st), chineR(st), gunR(st), [0, st.f, st.z * hl], boot);
  hull.addQuad(keel(st), [0, st.f, st.z * hl], gunL(st), chineL(st), boot);
  hull.addQuad(deckL(st), gunL(st), gunR(st), deckR(st), white);
  hull.addQuad(deckL(st), deckR(st), [0, st.f * 0.65, st.z * hl], [0, st.f * 0.65, st.z * hl], white);

  // Subtle painted waterline stripe along side midships
  const rustSpot = hexToRgb('#a66c54');
  trim.addBox(beam * 0.50, 0.36, -hl * 0.05, 0.04, 0.09, length * 0.62, accent);
  trim.addBox(-beam * 0.50, 0.36, -hl * 0.05, 0.04, 0.09, length * 0.62, accent);
  // Weathering rust accents near scuppers
  trim.addBox(beam * 0.48, 0.25, -hl * 0.32, 0.03, 0.14, 0.26, rustSpot);
  trim.addBox(-beam * 0.48, 0.25, hl * 0.12, 0.03, 0.12, 0.22, rustSpot);

  return { hull, trim };
}

function buildFishingBoat(gl, scene, cfg) {
  const {
    nameTex, x, z, yaw, length, beam, accentHex, hasWheelhouse = true, isDeparting = false,
  } = cfg;
  const group = createGroup();
  const white = hexToRgb('#f5f8f6');
  const darkMetal = hexToRgb('#3f5565');
  const orange = hexToRgb('#ee6d46');
  const tireCol = hexToRgb('#2a3339');

  const { hull, trim } = buildLoftedHull(length, beam, 0.56, 0.36, accentHex);
  addLocalPart(scene, scene.opaqueItems, group, hull.build(gl), { wetness: 0.48, caustics: 0.24, doubleSided: true, outlineWidth: 0.015 });
  addLocalPart(scene, scene.opaqueItems, group, trim.build(gl), { wetness: 0.42, outlineWidth: 0.011 });

  // Hull registry name decals on both sides!
  const decalW = length * 0.34, decalH = decalW * 0.25;
  addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, decalW, decalH, [1, 1, 1], false), {
    tex: nameTex,
    localMatrix: m4.fromTRS(m4.create(), [beam * 0.495, 0.40, length * 0.08], [0, Math.PI * 0.5, 0]),
    noOutline: true,
    wetness: 0.42,
  });
  addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, decalW, decalH, [1, 1, 1], false), {
    tex: nameTex,
    localMatrix: m4.fromTRS(m4.create(), [-beam * 0.495, 0.40, length * 0.08], [0, -Math.PI * 0.5, 0]),
    noOutline: true,
    wetness: 0.42,
  });

  // Bow cleats, orange-white lifebuoys, and hanging black rubber tire fenders!
  const safety = new MeshBuilder();
  // Orange-white lifebuoy mounted on cabin side / bulwark
  safety.addTorus(beam * 0.52, 0.62, -length * 0.14, 0.19, 0.055, 16, 7, orange, { axis: 'x', stripeColor: white });
  safety.addTorus(-beam * 0.52, 0.62, -length * 0.14, 0.19, 0.055, 16, 7, orange, { axis: 'x', stripeColor: white });
  // Tire fenders hanging off both gunwales
  [-length * 0.24, length * 0.16].forEach((fz) => {
    safety.addTorus(-beam * 0.54, 0.22, fz, 0.15, 0.055, 12, 6, tireCol, { axis: 'x' });
    safety.addTorus(beam * 0.54, 0.22, fz, 0.15, 0.055, 12, 6, tireCol, { axis: 'x' });
  });
  // Bow steel rail pulpit
  safety.addTube([
    [-beam * 0.34, 0.72, length * 0.25],
    [-beam * 0.26, 0.92, length * 0.42],
    [0, 1.00, length * 0.49],
    [beam * 0.26, 0.92, length * 0.42],
    [beam * 0.34, 0.72, length * 0.25],
  ], 0.02, 5, darkMetal, { steps: 8 });
  addLocalPart(scene, scene.opaqueItems, group, safety.build(gl), { wetness: 0.44, outlineWidth: 0.01 });

  let radarItem = null;
  if (hasWheelhouse) {
    // TRUE hollow wheelhouse cabin with open windows & open aft doorway!
    const cw = beam * 0.68, cd = length * 0.34, ch = 1.24;
    const cz = -length * 0.02;
    const cBase = 0.24;
    const cab = new MeshBuilder();
    // Solid lower bulkhead walls (height 0.56 so windows sit at Y 0.80..1.34!)
    cab.addBox(0, cBase + 0.28, cz + cd * 0.5, cw, 0.56, 0.06, white); // front lower
    cab.addBox(-cw * 0.5, cBase + 0.28, cz, 0.06, 0.56, cd, white);   // port lower
    cab.addBox(cw * 0.5, cBase + 0.28, cz, 0.06, 0.56, cd, white);    // stbd lower
    // Aft wall left/right piers framing open cabin door!
    cab.addBox(-cw * 0.35, cBase + ch * 0.5, cz - cd * 0.5, cw * 0.28, ch, 0.06, white);
    cab.addBox(cw * 0.35, cBase + ch * 0.5, cz - cd * 0.5, cw * 0.28, ch, 0.06, white);
    cab.addBox(0, cBase + ch - 0.14, cz - cd * 0.5, cw * 0.44, 0.28, 0.06, white);
    // Corner slender window mullions!
    const mH = ch - 0.56;
    [[-cw * 0.48, cz + cd * 0.48], [cw * 0.48, cz + cd * 0.48], [-cw * 0.48, cz - cd * 0.48], [cw * 0.48, cz - cd * 0.48]].forEach(([mx, mz]) => {
      cab.addBox(mx, cBase + 0.56 + mH * 0.5, mz, 0.075, mH, 0.075, darkMetal);
    });
    // Mid vertical window mullion front
    cab.addBox(0, cBase + 0.56 + mH * 0.5, cz + cd * 0.48, 0.05, mH, 0.05, darkMetal);
    // Overhanging white cabin roof visor + accent trim!
    cab.addBox(0, cBase + ch + 0.05, cz - 0.06, cw + 0.22, 0.10, cd + 0.34, white);
    cab.addBox(0, cBase + ch + 0.08, cz + cd * 0.5 + 0.11, cw + 0.22, 0.05, 0.06, hexToRgb(accentHex));
    addLocalPart(scene, scene.opaqueItems, group, cab.build(gl), { wetness: 0.42, caustics: 0.45, doubleSided: true, outlineWidth: 0.013 });

    // Cabin ceiling panel carrying strong shimmering water caustics!
    const ceil = new MeshBuilder();
    ceil.addQuad([-cw * 0.48, cBase + ch - 0.01, cz - cd * 0.48], [cw * 0.48, cBase + ch - 0.01, cz - cd * 0.48], [cw * 0.48, cBase + ch - 0.01, cz + cd * 0.48], [-cw * 0.48, cBase + ch - 0.01, cz + cd * 0.48], hexToRgb('#e2eceb'));
    addLocalPart(scene, scene.opaqueItems, group, ceil.build(gl), { caustics: 0.95, noOutline: true });

    // --- Wheelhouse INTERIOR Details (100% visible through clear glass & open door!) ---
    const inter = new MeshBuilder();
    // Helm console desk
    inter.addBox(0, cBase + 0.36, cz + cd * 0.28, cw * 0.78, 0.38, 0.34, hexToRgb('#8a9aa4'));
    // Ship's wooden spoked wheel (船舵)!
    const wy = cBase + 0.64, wz = cz + cd * 0.08;
    inter.addTorus(-0.14, wy, wz, 0.14, 0.018, 12, 6, hexToRgb('#8d5f3c'), { axis: 'z' });
    inter.addCylinder(-0.14, wy, wz + 0.06, 0.03, 0.03, 0.12, 8, darkMetal, { axis: 'z' });
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI;
      inter.addBeam(
        [-0.14 + Math.cos(a) * 0.16, wy + Math.sin(a) * 0.16, wz],
        [-0.14 - Math.cos(a) * 0.16, wy - Math.sin(a) * 0.16, wz],
        0.01, hexToRgb('#8d5f3c'), 4
      );
    }
    // Thermos flask (mint/steel) & enamel white mug resting on console!
    inter.addCylinder(cw * 0.26, cBase + 0.64, cz + cd * 0.24, 0.042, 0.044, 0.18, 8, hexToRgb('#4f9ca6'));
    inter.addCylinder(cw * 0.26, cBase + 0.74, cz + cd * 0.24, 0.04, 0.04, 0.03, 8, hexToRgb('#dfe8e8'));
    inter.addCylinder(cw * 0.15, cBase + 0.59, cz + cd * 0.21, 0.032, 0.03, 0.075, 8, hexToRgb('#f7f8f3'));
    // Yellow raincoat hanging from interior side wall hook (curved shoulders + hood!)
    const coat = hexToRgb('#f0c642');
    inter.addCylinder(-cw * 0.40, cBase + 0.72, cz - cd * 0.16, 0.055, 0.095, 0.48, 8, coat);
    inter.addSphere(-cw * 0.40, cBase + 0.98, cz - cd * 0.16, 0.072, 0.078, 0.08, coat, 7, 5);
    // Low bench seat
    inter.addBox(0.18, cBase + 0.24, cz - cd * 0.18, 0.34, 0.08, 0.28, hexToRgb('#9d7752'));
    addLocalPart(scene, scene.opaqueItems, group, inter.build(gl), { outlineWidth: 0.008, wetness: 0.1 });

    // Glowing Radar Screen (left console) & Fish-Finder Sonar (center console), tilted aft!
    addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, 0.24, 0.20, [1, 1, 1], false), {
      tex: scene.textures.radar,
      localMatrix: m4.fromTRS(m4.create(), [-0.14, cBase + 0.67, cz + cd * 0.31], [-0.36, Math.PI, 0]),
      emissive: 0.92,
      emissiveColor: [0.92, 1.0, 0.96],
      noOutline: true,
    });
    addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, 0.22, 0.17, [1, 1, 1], false), {
      tex: scene.textures.fishFinder,
      localMatrix: m4.fromTRS(m4.create(), [0.11, cBase + 0.66, cz + cd * 0.31], [-0.36, Math.PI, 0]),
      emissive: 0.90,
      emissiveColor: [0.92, 0.98, 1.0],
      noOutline: true,
    });
    // Clipped nautical chart & tide table (`潮見表`) flat/tilted on starboard console!
    addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, 0.30, 0.22, [1, 1, 1], true), {
      tex: scene.textures.chart,
      localMatrix: m4.fromTRS(m4.create(), [cw * 0.18, cBase + 0.56, cz + cd * 0.22], [-Math.PI * 0.38, -0.22, 0]),
      noOutline: true,
      doubleSided: true,
    });
    // Omamori amulet & catch photo taped beside window frame!
    addLocalPart(scene, scene.opaqueItems, group, buildPanelMesh(gl, 0.20, 0.13, [1, 1, 1], true), {
      tex: scene.textures.amulet,
      localMatrix: m4.fromTRS(m4.create(), [cw * 0.43, cBase + 0.96, cz + cd * 0.22], [0, -Math.PI * 0.5, 0]),
      noOutline: true,
      doubleSided: true,
    });

    // Clear anime wheelhouse window glass!
    const gMesh = new MeshBuilder();
    gMesh.addBox(0, cBase + 0.56 + mH * 0.5, cz + cd * 0.48, cw - 0.08, mH - 0.04, 0.025, [1, 1, 1]);
    gMesh.addBox(-cw * 0.48, cBase + 0.56 + mH * 0.5, cz, 0.025, mH - 0.04, cd - 0.08, [1, 1, 1]);
    gMesh.addBox(cw * 0.48, cBase + 0.56 + mH * 0.5, cz, 0.025, mH - 0.04, cd - 0.08, [1, 1, 1]);
    addLocalPart(scene, scene.glassItems, group, gMesh.build(gl), { tint: [0.80, 0.95, 0.97], opacity: 0.16, droplets: 0.38 });

    // Soft warm golden light ray shaft entering cabin window
    const cRay = new MeshBuilder();
    cRay.addQuad([0, 0, -0.22], [0, 0, 0.22], [0.75, -0.75, 0.32], [0.75, -0.75, -0.32], [1, 1, 1], 0, 0, 1, 1);
    addLocalPart(scene, scene.godRays, group, cRay.build(gl), {
      localMatrix: m4.fromTRS(m4.create(), [-cw * 0.44, cBase + 1.08, cz + 0.05]),
      color: [1.0, 0.94, 0.72],
      intensity: 0.15,
    });

    // Roof mast, VHF antenna, radar dome, and aft steel sunshade frame!
    const roofRig = new MeshBuilder();
    const ry = cBase + ch + 0.10;
    roofRig.addCylinder(0, ry + 0.52, cz, 0.032, 0.042, 1.04, 7, white);
    roofRig.addBeam([-0.34, ry + 0.78, cz], [0.34, ry + 0.78, cz], 0.022, darkMetal);
    // Navigation lamps (tiny red/green dots)
    roofRig.addSphere(-0.34, ry + 0.80, cz + 0.03, 0.04, 0.04, 0.04, hexToRgb('#ef5b4a'), 6, 4);
    roofRig.addSphere(0.34, ry + 0.80, cz + 0.03, 0.04, 0.04, 0.04, hexToRgb('#4cd495'), 6, 4);
    // Whip VHF antennas
    roofRig.addBeam([cw * 0.36, ry, cz + cd * 0.22], [cw * 0.42, ry + 1.15, cz + cd * 0.08], 0.01, darkMetal, 4);
    roofRig.addBeam([-cw * 0.36, ry, cz + cd * 0.22], [-cw * 0.40, ry + 0.85, cz + cd * 0.14], 0.01, darkMetal, 4);
    // Aft deck sunshade canopy iron frame + blue tarp!
    const az0 = cz - cd * 0.5 - 0.05, az1 = -length * 0.44;
    roofRig.addBeam([-cw * 0.46, 0.48, az1], [-cw * 0.46, ry - 0.08, az1], 0.022, darkMetal, 5);
    roofRig.addBeam([cw * 0.46, 0.48, az1], [cw * 0.46, ry - 0.08, az1], 0.022, darkMetal, 5);
    roofRig.addBeam([-cw * 0.46, ry - 0.08, az0], [-cw * 0.46, ry - 0.08, az1], 0.022, darkMetal, 5);
    roofRig.addBeam([cw * 0.46, ry - 0.08, az0], [cw * 0.46, ry - 0.08, az1], 0.022, darkMetal, 5);
    addLocalPart(scene, scene.opaqueItems, group, roofRig.build(gl), { outlineWidth: 0.01, wetness: 0.4 });

    // Light teal canvas awning sheet over aft cockpit
    const tarp = new MeshBuilder();
    tarp.addQuad([-cw * 0.47, ry - 0.06, az1], [cw * 0.47, ry - 0.06, az1], [cw * 0.47, ry - 0.06, az0], [-cw * 0.47, ry - 0.06, az0], hexToRgb('#7bb4bd'));
    addLocalPart(scene, scene.opaqueItems, group, tarp.build(gl), { doubleSided: true, outlineWidth: 0.008, wetness: 0.45 });

    // Spinning white radar dome atop wheelhouse
    const rad = new MeshBuilder();
    rad.addCylinder(0, 0, 0, 0.22, 0.24, 0.14, 14, white);
    rad.addBox(0, 0.09, 0, 0.46, 0.05, 0.09, hexToRgb(accentHex));
    radarItem = addLocalPart(scene, scene.opaqueItems, group, rad.build(gl), {
      localMatrix: m4.fromTRS(m4.create(), [0, ry + 0.18, cz + 0.18]),
      outlineWidth: 0.01,
    });
  } else {
    // Open coastal fishing skiff (`みなと-18`) with wooden bench, fuel can & coiled net!
    const sk = new MeshBuilder();
    sk.addBox(0, 0.34, 0.05, beam * 0.72, 0.06, 0.32, hexToRgb('#bc9064'));
    sk.addBox(0, 0.34, -length * 0.24, beam * 0.68, 0.06, 0.30, hexToRgb('#bc9064'));
    sk.addBox(-0.18, 0.32, length * 0.22, 0.26, 0.24, 0.22, hexToRgb('#d85c48')); // red fuel jerrycan
    sk.addCylinder(0.16, 0.42, -0.35, 0.08, 0.14, 0.42, 8, hexToRgb('#4f8f8d')); // coiled net pile
    // Outboard motor at transom
    sk.addBox(0, 0.56, -length * 0.52, 0.24, 0.30, 0.28, hexToRgb('#354c5c'));
    sk.addBox(0, 0.22, -length * 0.54, 0.08, 0.45, 0.12, hexToRgb('#354c5c'));
    // Small curved sun canopy frame
    sk.addBeam([-beam * 0.4, 0.48, -0.15], [-beam * 0.4, 1.18, -0.15], 0.02, darkMetal, 5);
    sk.addBeam([beam * 0.4, 0.48, -0.15], [beam * 0.4, 1.18, -0.15], 0.02, darkMetal, 5);
    sk.addBeam([-beam * 0.4, 1.18, -0.15], [beam * 0.4, 1.18, -0.15], 0.02, darkMetal, 5);
    addLocalPart(scene, scene.opaqueItems, group, sk.build(gl), { outlineWidth: 0.011, wetness: 0.38 });
  }

  return {
    group,
    homeX: x,
    homeZ: z,
    homeYaw: yaw,
    length,
    beam,
    isDeparting,
    radarItem,
    phase: scene.boats.length * 1.47,
  };
}

function buildDistantTrawler(gl, scene) {
  const g = createGroup();
  const m = new MeshBuilder();
  m.addBox(0, 0.45, 0, 1.1, 0.65, 3.6, hexToRgb('#e2ecec'));
  m.addBox(0, 1.05, -0.2, 0.85, 0.78, 1.2, hexToRgb('#f0f4f3'));
  m.addBox(0, 1.55, -0.2, 0.92, 0.12, 1.3, hexToRgb('#507c92'));
  m.addCylinder(0, 2.0, -0.1, 0.04, 0.05, 0.9, 6, hexToRgb('#3e5a6a'));
  addLocalPart(scene, scene.opaqueItems, g, m.build(gl), { noOutline: true, castShadow: false });
  return g;
}

function buildHarborCat(gl, scene) {
  // Cute calico-white harbor cat (`港猫`) sheltering under overturned sampan!
  const group = createGroup();
  const bodyM = new MeshBuilder();
  const white = hexToRgb('#f4f2ec');
  const ginger = hexToRgb('#d89358');
  const slate = hexToRgb('#48545c');
  // Torso
  bodyM.addSphere(0, 0.16, 0, 0.10, 0.095, 0.18, white, 9, 6);
  // Calico patches
  bodyM.addSphere(-0.06, 0.21, -0.04, 0.05, 0.045, 0.07, ginger, 6, 4);
  bodyM.addSphere(0.05, 0.20, 0.06, 0.045, 0.04, 0.055, slate, 6, 4);
  // Four tiny paws
  [[-0.06, 0.06, 0.10], [0.06, 0.06, 0.10], [-0.06, 0.06, -0.11], [0.06, 0.06, -0.11]].forEach(([px, py, pz]) => {
    bodyM.addCylinder(px, py, pz, 0.025, 0.025, 0.12, 6, white);
  });
  addLocalPart(scene, scene.opaqueItems, group, bodyM.build(gl), { outlineWidth: 0.008, wetness: 0.08 });

  // Articulated head (turns & tilts up to look at camera!)
  const headM = new MeshBuilder();
  headM.addSphere(0, 0, 0, 0.095, 0.088, 0.092, white, 9, 6);
  headM.addTri([-0.08, 0.06, 0], [-0.02, 0.08, 0], [-0.07, 0.16, 0.01], ginger);
  headM.addTri([0.02, 0.08, 0], [0.08, 0.06, 0], [0.07, 0.16, 0.01], slate);
  // Eyes & pink nose
  headM.addSphere(-0.036, 0.015, 0.08, 0.016, 0.018, 0.012, hexToRgb('#2a363e'), 6, 4);
  headM.addSphere(0.036, 0.015, 0.08, 0.016, 0.018, 0.012, hexToRgb('#2a363e'), 6, 4);
  headM.addSphere(0, -0.018, 0.088, 0.012, 0.009, 0.01, hexToRgb('#e28e88'), 5, 4);
  const headItem = addLocalPart(scene, scene.opaqueItems, group, headM.build(gl), {
    localMatrix: m4.fromTRS(m4.create(), [0, 0.25, 0.16]),
    outlineWidth: 0.007,
  });

  // Curled gently wagging tail
  const tailM = new MeshBuilder();
  tailM.addTube([[0, 0, 0], [0.02, 0.08, -0.14], [0.08, 0.19, -0.18]], 0.024, 5, ginger, { steps: 6 });
  const tailItem = addLocalPart(scene, scene.opaqueItems, group, tailM.build(gl), {
    localMatrix: m4.fromTRS(m4.create(), [0, 0.16, -0.14]),
    outlineWidth: 0.006,
  });

  return { group, headItem, tailItem };
}

function buildSeagull(gl, scene, kind, home, phase) {
  const group = createGroup();
  const white = hexToRgb('#f8faf8');
  const gray = hexToRgb('#9eb2be');
  const beak = hexToRgb('#e89a42');

  const body = new MeshBuilder();
  body.addSphere(0, 0, 0, 0.075, 0.068, 0.17, white, 8, 5);
  body.addSphere(0, 0.055, 0.14, 0.055, 0.052, 0.06, white, 7, 5);
  body.addCylinder(0, 0.048, 0.22, 0.005, 0.02, 0.08, 5, beak, { axis: 'z' });
  body.addTri([-0.04, 0, -0.16], [0.04, 0, -0.16], [0, 0.01, -0.26], gray);
  addLocalPart(scene, scene.opaqueItems, group, body.build(gl), { outlineWidth: 0.006, doubleSided: true });

  const makeWing = (sign) => {
    const wm = new MeshBuilder();
    wm.addQuad([0, 0, 0.06], [0, 0, -0.07], [sign * 0.26, 0.04, -0.04], [sign * 0.24, 0.04, 0.05], white);
    wm.addTri([sign * 0.24, 0.04, 0.05], [sign * 0.26, 0.04, -0.04], [sign * 0.44, -0.02, -0.09], gray);
    return addLocalPart(scene, scene.opaqueItems, group, wm.build(gl), {
      localMatrix: m4.fromTRS(m4.create(), [sign * 0.06, 0.03, 0]),
      doubleSided: true,
      outlineWidth: 0.005,
    });
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  return { group, wingL, wingR, kind, home, phase };
}

export function buildBoatsAndCreatures(gl, scene) {
  scene.boats = [];
  // 4 detailed boats carefully spaced in L-shaped basin with zero overlap!
  scene.boats.push(buildFishingBoat(gl, scene, {
    nameTex: scene.textures.hull0, x: 3.9, z: -0.2, yaw: Math.PI * 0.36, length: 3.6, beam: 1.32, accentHex: '#347894', hasWheelhouse: true, isDeparting: true,
  }));
  scene.boats.push(buildFishingBoat(gl, scene, {
    nameTex: scene.textures.hull1, x: 0.65, z: -2.05, yaw: Math.PI * 0.5, length: 3.5, beam: 1.30, accentHex: '#d46b48', hasWheelhouse: true,
  }));
  scene.boats.push(buildFishingBoat(gl, scene, {
    nameTex: scene.textures.hull2, x: -2.22, z: -0.2, yaw: 0.0, length: 3.2, beam: 1.22, accentHex: '#3e8a8c', hasWheelhouse: true,
  }));
  scene.boats.push(buildFishingBoat(gl, scene, {
    nameTex: scene.textures.hull3, x: -1.9, z: 7.2, yaw: 0.14, length: 2.55, beam: 1.08, accentHex: '#507898', hasWheelhouse: false,
  }));

  // Distant trawler passing beyond the long misty breakwater!
  scene.distantBoat = buildDistantTrawler(gl, scene);

  // Harbor cat sheltering under the overturned sampan on slipway!
  scene.cat = buildHarborCat(gl, scene);

  // 9 Seagulls: circling sky, perched on bollard, perched on boat roof, floating on water!
  scene.seagulls = [
    buildSeagull(gl, scene, 'bollard', [-3.82, 1.78, 6.2], 0.2),    // Startles when camera zooms close!
    buildSeagull(gl, scene, 'roof', [0.65, 2.74, -2.05], 1.1),     // Perched on Boat 1 wheelhouse rail
    buildSeagull(gl, scene, 'float', [2.8, WATER_Y + 0.05, 4.9], 2.0), // Floating on water!
    buildSeagull(gl, scene, 'circle', [0.5, 6.8, -0.5], 0.0),
    buildSeagull(gl, scene, 'circle', [-2.2, 7.6, 1.2], 1.2),
    buildSeagull(gl, scene, 'circle', [3.2, 6.2, 2.5], 2.4),
    buildSeagull(gl, scene, 'circle', [6.2, 7.4, -1.8], 3.7),
    buildSeagull(gl, scene, 'circle', [-4.8, 8.2, -3.5], 4.8),
    buildSeagull(gl, scene, 'circle', [1.8, 5.9, 4.2], 5.6),
  ];

  // Dynamic mooring line placeholder from quay bollard (3.8, -3.62) to Boat 0 (`海音丸`) — hidden while Boat 0 sails!
  const ropeMesh = new MeshBuilder();
  ropeMesh.addTube([[0, 0, 0], [0, -0.25, 0.5], [0, -0.42, 1.0]], 0.028, 5, hexToRgb('#8a3c2a'), { steps: 6 });
  scene.dynamicRope = {
    mesh: ropeMesh.build(gl),
    tex: scene.textures.rope,
    matrix: m4.create(),
    outlineWidth: 0.008,
    wetness: 0.65,
    hidden: false,
  };
  scene.opaqueItems.push(scene.dynamicRope);
}
