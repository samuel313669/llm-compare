// Square diorama base, L-shaped concrete quay, masonry seawall, underwater basin, slipway, hillside houses, breakwater, lighthouse, tetrapods, lamps, wires, bollards, water & puddles.

import { MeshBuilder, buildPanelMesh } from './geometry.js';
import { m4, createRng, fbm2, hexToRgb, TAU } from './math.js';

export const QUAY_Y = 1.15;
export const WATER_Y = 0.0;
export const SEABED_Y = -2.4;
export const PLINTH_BOT = -3.0;

function addMat(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  return m4.fromTRS(m4.create(), pos, rot, scale);
}

function addWallUVQuad(m, a, b, c, d, uScale = 1, vScale = 1, col = [1, 1, 1]) {
  m.addQuad(a, b, c, d, col, 0, 0, uScale, vScale);
}

export function buildWorld(gl, scene) {
  const { textures } = scene;
  const rng = createRng(2026);

  // --- 1. Diorama plinth rim (bottom framing base slab) ---
  const plinth = new MeshBuilder();
  plinth.addBox(0, (PLINTH_BOT + SEABED_Y) * 0.5, 0, 20.12, SEABED_Y - PLINTH_BOT, 20.12, hexToRgb('#354d5e'));
  // Subtle dark slate trim molding along bottom edge
  plinth.addBox(0, PLINTH_BOT + 0.08, 0, 20.28, 0.16, 20.28, hexToRgb('#273b49'));
  scene.opaqueItems.push({
    mesh: plinth.build(gl),
    tex: textures.white,
    wetness: 0.05,
    outlineWidth: 0.012,
    castShadow: false,
  });

  // --- 2. L-shaped Quay Top Concrete Deck ---
  const deck = new MeshBuilder();
  // North apron: X [-10, 10], Z [-10, -3.2]
  deck.addQuad([-10, QUAY_Y, -3.2], [10, QUAY_Y, -3.2], [10, QUAY_Y, -10], [-10, QUAY_Y, -10], [1, 1, 1], 0, 0, 5.0, 1.7, [0, 1, 0]);
  // West foreground pier main deck: X [-10, -3.4], Z [-3.2, 6.2]
  deck.addQuad([-10, QUAY_Y, 6.2], [-3.4, QUAY_Y, 6.2], [-3.4, QUAY_Y, -3.2], [-10, QUAY_Y, -3.2], [1, 1, 1], 0, 0, 1.65, 2.35, [0, 1, 0]);
  // West pier narrow East finger beside slipway: X [-5.0, -3.4], Z [6.2, 8.2]
  deck.addQuad([-5.0, QUAY_Y, 8.2], [-3.4, QUAY_Y, 8.2], [-3.4, QUAY_Y, 6.2], [-5.0, QUAY_Y, 6.2], [1, 1, 1], 0, 0, 0.4, 0.5, [0, 1, 0]);
  // Thin West edge strip beside slipway: X [-10.0, -9.6], Z [6.2, 8.2]
  deck.addQuad([-10.0, QUAY_Y, 8.2], [-9.6, QUAY_Y, 8.2], [-9.6, QUAY_Y, 6.2], [-10.0, QUAY_Y, 6.2], [1, 1, 1], 0, 0, 0.1, 0.5, [0, 1, 0]);
  scene.opaqueItems.push({
    mesh: deck.build(gl),
    tex: textures.concrete,
    wetness: 0.48,
    caustics: 0.0,
    noOutline: true,
    castShadow: true,
  });

  // --- 3. Concrete Ashlar Seawall & Cutaway Sides ---
  const wall = new MeshBuilder();
  const yTop = QUAY_Y, yBot = SEABED_Y;
  // Inner North seawall facing +Z (Z = -3.2, X from -3.4 to 7.2)
  addWallUVQuad(wall, [-3.4, yBot, -3.2], [7.2, yBot, -3.2], [7.2, yTop, -3.2], [-3.4, yTop, -3.2], 4.2, 1.0);
  // Inner West seawall facing +X (X = -3.4, Z from -3.2 to 8.2)
  addWallUVQuad(wall, [-3.4, yBot, 8.2], [-3.4, yBot, -3.2], [-3.4, yTop, -3.2], [-3.4, yTop, 8.2], 4.6, 1.0);
  // South end wall of West pier finger (Z = 8.2, X from -5.0 to -3.4)
  addWallUVQuad(wall, [-5.0, yBot, 8.2], [-3.4, yBot, 8.2], [-3.4, yTop, 8.2], [-5.0, yTop, 8.2], 0.7, 1.0);
  // Slipway East inner cheek wall (X = -5.0, Z from 6.2 to 8.2)
  addWallUVQuad(wall, [-5.0, yBot, 6.2], [-5.0, yBot, 8.2], [-5.0, yTop, 8.2], [-5.0, yTop, 6.2], 0.8, 1.0);
  // Outer Back wall (Z = -10, X from -10 to 10)
  addWallUVQuad(wall, [10, yBot, -10], [-10, yBot, -10], [-10, yTop, -10], [10, yTop, -10], 7.0, 1.0, hexToRgb('#bcc9cb'));
  // Outer West cutaway wall (X = -10, Z from -10 to 8.2)
  addWallUVQuad(wall, [-10, yBot, -10], [-10, yBot, 8.2], [-10, yTop, 8.2], [-10, yTop, -10], 6.4, 1.0, hexToRgb('#c2cfcf'));
  // Outer West cutaway wall beside slipway slope (Z from 8.2 to 10, sloped top)
  wall.addQuad([-10, yBot, 8.2], [-10, yBot, 9.8], [-10, -0.45, 9.8], [-10, QUAY_Y, 8.2], hexToRgb('#b6c6c8'), 0, 0.4, 0.7, 1.0);
  // Outer East wall under North quay (X = 10, Z from -10 to -3.2)
  addWallUVQuad(wall, [10, yBot, -3.2], [10, yBot, -10], [10, yTop, -10], [10, yTop, -3.2], 2.5, 1.0, hexToRgb('#bcc9cb'));
  // Breakwater base wall along X = 10? No, breakwater ends at X = 9.0, outer side water!
  // Fill East quay end between breakwater X = 9.0 and X = 10.0 at Z = -3.2
  addWallUVQuad(wall, [9.0, yBot, -3.2], [10.0, yBot, -3.2], [10.0, yTop, -3.2], [9.0, yTop, -3.2], 0.4, 1.0);

  // Slipway ramp (スロープ) from Z=6.2 (Y=1.15) to Z=9.8 (Y=-0.45), X in [-9.6, -5.0]
  const slip = new MeshBuilder();
  slip.addQuad([-9.6, -0.45, 9.8], [-5.0, -0.45, 9.8], [-5.0, QUAY_Y, 6.2], [-9.6, QUAY_Y, 6.2], hexToRgb('#cfdada'), 0, 0, 1.4, 1.2);
  // Slipway side slab down to seabed
  slip.addQuad([-5.0, yBot, 8.2], [-5.0, yBot, 9.8], [-5.0, -0.45, 9.8], [-5.0, 0.25, 8.2], hexToRgb('#8ea6ab'), 0, 0.5, 0.6, 1.0);
  slip.addQuad([-9.6, yBot, 9.8], [-5.0, yBot, 9.8], [-5.0, -0.45, 9.8], [-9.6, -0.45, 9.8], hexToRgb('#849ea4'), 0, 0.5, 1.5, 1.0);

  // Shallow quay steps (-3.4..-2.0, Z 1.4..3.2) & lower boarding platform (-3.4..-1.8, Z 3.2..5.8, Y=0.38)
  const steps = new MeshBuilder();
  for (let i = 0; i < 4; i++) {
    const sy = QUAY_Y - (i + 1) * 0.19;
    const sz = 1.4 + i * 0.45;
    steps.addBox(-2.7, (sy + yBot) * 0.5, sz + 0.225, 1.4, sy - yBot, 0.45, hexToRgb('#d2dcdc'), { uvScale: 0.6 });
  }
  // Boarding platform with wooden deck slats & side wall down to seabed
  steps.addBox(-2.6, (0.38 + yBot) * 0.5, 4.5, 1.6, 0.38 - yBot, 2.6, hexToRgb('#c8d4d4'), { uvScale: 0.5 });

  scene.opaqueItems.push({
    mesh: wall.build(gl),
    tex: textures.seawall,
    wetness: 0.35,
    caustics: 0.38,
    outlineWidth: 0.015,
    castShadow: true,
    underwaterTint: 1.0,
  });
  scene.opaqueItems.push({
    mesh: slip.build(gl),
    tex: textures.concrete,
    wetness: 0.55,
    caustics: 0.25,
    outlineWidth: 0.014,
    castShadow: true,
    underwaterTint: 1.0,
  });
  scene.opaqueItems.push({
    mesh: steps.build(gl),
    tex: textures.seawall,
    wetness: 0.4,
    caustics: 0.35,
    outlineWidth: 0.015,
    castShadow: true,
    underwaterTint: 1.0,
  });

  // Wooden duckboard deck atop the lower boarding platform
  const platWood = new MeshBuilder();
  for (let i = 0; i < 6; i++) {
    platWood.addBox(-3.28 + i * 0.26, 0.40, 4.5, 0.22, 0.04, 2.52, [1, 1, 1]);
  }
  scene.opaqueItems.push({
    mesh: platWood.build(gl),
    tex: textures.wood,
    wetness: 0.5,
    outlineWidth: 0.012,
    castShadow: true,
  });

  // Small metal handrail beside concrete steps
  const rail = new MeshBuilder();
  const rc = hexToRgb('#5f7683');
  rail.addCylinder(-2.08, 1.45, 1.45, 0.032, 0.032, 0.65, 8, rc);
  rail.addCylinder(-2.08, 1.05, 2.40, 0.032, 0.032, 0.68, 8, rc);
  rail.addCylinder(-2.08, 0.72, 3.16, 0.032, 0.032, 0.68, 8, rc);
  rail.addBeam([-2.08, 1.75, 1.45], [-2.08, 1.03, 3.16], 0.034, rc);
  scene.opaqueItems.push({ mesh: rail.build(gl), tex: textures.white, wetness: 0.4, outlineWidth: 0.012, castShadow: true });

  // --- 4. Yellow-Black Hazard Curb Strips along quay edges ---
  const curb = new MeshBuilder();
  // North edge Z = -3.2 (X -3.4..7.2)
  curb.addBox(1.9, QUAY_Y + 0.075, -3.32, 10.6, 0.15, 0.24, [1, 1, 1], { uvScale: 0.7 });
  // West edge Z -3.2..1.4
  curb.addBox(-3.52, QUAY_Y + 0.075, -0.9, 0.24, 0.15, 4.6, [1, 1, 1], { uvScale: 0.7 });
  // West edge Z 5.8..8.2
  curb.addBox(-3.52, QUAY_Y + 0.075, 7.0, 0.24, 0.15, 2.4, [1, 1, 1], { uvScale: 0.7 });
  // Slipway edge curb
  curb.addBox(-4.92, QUAY_Y + 0.06, 7.2, 0.16, 0.12, 2.0, [1, 1, 1], { uvScale: 0.7 });
  scene.opaqueItems.push({
    mesh: curb.build(gl),
    tex: textures.hazard,
    wetness: 0.35,
    outlineWidth: 0.014,
    castShadow: true,
  });

  // --- 5. Seawall Details: Barnacles, Mooring Rings, Rusty Iron Ladder ---
  const barnacles = new MeshBuilder();
  for (let i = 0; i < 65; i++) {
    const onNorth = rng() > 0.45;
    const by = -0.78 + rng() * 0.92;
    const r = 0.04 + rng() * 0.065;
    const c = rng() > 0.3 ? hexToRgb('#d7e0d6') : hexToRgb('#b6c8bd');
    if (onNorth) {
      barnacles.addSphere(-3.0 + rng() * 9.8, by, -3.17, r * 1.1, r * 0.85, r * 0.5, c, 6, 4);
    } else {
      barnacles.addSphere(-3.37, by, -2.9 + rng() * 10.6, r * 0.5, r * 0.85, r * 1.1, c, 6, 4);
    }
  }
  scene.opaqueItems.push({ mesh: barnacles.build(gl), tex: textures.white, noOutline: true, underwaterTint: 1.0 });

  const iron = new MeshBuilder();
  const rustCol = hexToRgb('#7a4e3e');
  const castCol = hexToRgb('#2d3840');
  // Mooring rings along seawall
  [-1.8, 0.6, 3.2, 5.6].forEach((x) => {
    iron.addTorus(x, 0.62, -3.13, 0.09, 0.022, 10, 6, rustCol, { axis: 'z' });
    iron.addBox(x, 0.70, -3.18, 0.07, 0.07, 0.06, castCol);
  });
  [-2.0, 0.4, 6.4, 7.6].forEach((z) => {
    iron.addTorus(-3.33, 0.62, z, 0.09, 0.022, 10, 6, rustCol, { axis: 'x' });
    iron.addBox(-3.38, 0.70, z, 0.06, 0.07, 0.07, castCol);
  });
  // Rusty iron ladder on West pier inner wall (Z = 0.7)
  iron.addBeam([-3.26, -1.65, 0.48], [-3.26, QUAY_Y + 0.35, 0.48], 0.026, rustCol);
  iron.addBeam([-3.26, -1.65, 0.92], [-3.26, QUAY_Y + 0.35, 0.92], 0.026, rustCol);
  for (let y = -1.35; y <= 1.05; y += 0.32) {
    iron.addBeam([-3.26, y, 0.48], [-3.26, y, 0.92], 0.018, rustCol);
  }
  // Curved top grab loops
  iron.addTube([[-3.26, QUAY_Y + 0.35, 0.48], [-3.42, QUAY_Y + 0.48, 0.48], [-3.58, QUAY_Y + 0.05, 0.48]], 0.024, 6, rustCol, { steps: 6 });
  iron.addTube([[-3.26, QUAY_Y + 0.35, 0.92], [-3.42, QUAY_Y + 0.48, 0.92], [-3.58, QUAY_Y + 0.05, 0.92]], 0.024, 6, rustCol, { steps: 6 });

  // Second iron ladder on North wall near breakwater (X = 6.2)
  iron.addBeam([5.98, -1.45, -3.06], [5.98, QUAY_Y + 0.25, -3.06], 0.025, rustCol);
  iron.addBeam([6.42, -1.45, -3.06], [6.42, QUAY_Y + 0.25, -3.06], 0.025, rustCol);
  for (let y = -1.2; y <= 1.0; y += 0.32) {
    iron.addBeam([5.98, y, -3.06], [6.42, y, -3.06], 0.018, rustCol);
  }
  scene.opaqueItems.push({ mesh: iron.build(gl), tex: textures.white, wetness: 0.35, outlineWidth: 0.011, underwaterTint: 1.0, castShadow: true });

  // --- 6. Black Cast-Iron Bollards & Thick Mooring Ropes ---
  const bollards = new MeshBuilder();
  const bollardPos = [
    [-3.82, -2.0], [-3.82, 0.35], [-3.82, 6.2], [-3.82, 7.65],
    [-1.4, -3.62], [1.2, -3.62], [3.8, -3.62], [6.4, -3.62],
  ];
  bollardPos.forEach(([bx, bz]) => {
    bollards.addBox(bx, QUAY_Y + 0.05, bz, 0.44, 0.1, 0.44, castCol);
    bollards.addCylinder(bx, QUAY_Y + 0.32, bz, 0.125, 0.145, 0.46, 10, castCol);
    bollards.addCylinder(bx, QUAY_Y + 0.57, bz, 0.19, 0.165, 0.08, 10, castCol);
    bollards.addBox(bx, QUAY_Y + 0.36, bz, 0.42, 0.055, 0.055, castCol);
  });
  scene.opaqueItems.push({
    mesh: bollards.build(gl),
    tex: textures.white,
    wetness: 0.12, // matte cast iron contrast vs wet ropes!
    outlineWidth: 0.014,
    castShadow: true,
  });

  // Static coiled ropes wrapped on bollards & drooping into water/boats (Boat 0 animated rope created in props_boats / dynamics)
  const ropes = new MeshBuilder();
  const wetRope = hexToRgb('#8a3c2a');
  const dryRope = hexToRgb('#e07852');
  const addBollardCoil = (bx, bz) => {
    for (let k = 0; k < 2; k++) {
      ropes.addTorus(bx, QUAY_Y + 0.24 + k * 0.08, bz, 0.165, 0.032, 12, 6, dryRope);
    }
  };
  addBollardCoil(-3.82, -2.0);
  addBollardCoil(-3.82, 0.35);
  addBollardCoil(-3.82, 6.2);
  addBollardCoil(-1.4, -3.62);
  addBollardCoil(1.2, -3.62);
  addBollardCoil(3.8, -3.62);
  // Drooping rope from (-3.82, 7.65) into water
  ropes.addTube([[-3.82, QUAY_Y + 0.28, 7.65], [-3.35, QUAY_Y + 0.12, 7.72], [-3.18, 0.42, 7.62], [-3.22, -0.35, 7.55]], 0.032, 6, wetRope, { steps: 10, uvScale: 4 });
  // Rope coiled beside dock corner
  ropes.addTorus(-4.45, QUAY_Y + 0.04, 5.15, 0.22, 0.035, 14, 6, dryRope);
  ropes.addTorus(-4.45, QUAY_Y + 0.09, 5.15, 0.16, 0.032, 12, 6, dryRope);
  scene.opaqueItems.push({ mesh: ropes.build(gl), tex: textures.rope, wetness: 0.65, outlineWidth: 0.01, castShadow: true });

  // --- 7. Short Breakwater + Red-White Small Lighthouse ---
  const bw = new MeshBuilder();
  bw.addBox(8.1, (1.55 + yBot) * 0.5, -0.7, 1.8, 1.55 - yBot, 5.0, hexToRgb('#cfd9d8'), { uvScale: 0.4 });
  // Breakwater concrete parapet cap & harbor-mouth end rounding
  bw.addBox(8.1, 1.62, -0.7, 1.94, 0.14, 5.12, hexToRgb('#dde6e5'));
  bw.addBox(8.88, 1.88, -0.7, 0.26, 0.42, 5.0, hexToRgb('#c8d4d4'));
  bw.addCylinder(8.1, (1.55 + yBot) * 0.5, 1.8, 0.9, 0.9, 1.55 - yBot, 14, hexToRgb('#cfd9d8'));
  bw.addCylinder(8.1, 1.62, 1.8, 0.97, 0.97, 0.14, 14, hexToRgb('#dde6e5'));
  scene.opaqueItems.push({
    mesh: bw.build(gl),
    tex: textures.seawall,
    wetness: 0.42,
    caustics: 0.35,
    outlineWidth: 0.016,
    castShadow: true,
    underwaterTint: 1.0,
  });

  // Red-white small harbor lighthouse at (8.1, 1.69, 1.25)
  const lh = new MeshBuilder();
  const lhX = 8.1, lhY = 1.69, lhZ = 1.25;
  const lhWhite = hexToRgb('#f4f7f5');
  const lhRed = hexToRgb('#d85848');
  const lhDark = hexToRgb('#354c5c');
  lh.addCylinder(lhX, lhY + 0.18, lhZ, 0.72, 0.78, 0.36, 16, hexToRgb('#d5dfe0'));
  lh.addCylinder(lhX, lhY + 0.85, lhZ, 0.52, 0.62, 1.0, 16, lhWhite);
  lh.addCylinder(lhX, lhY + 1.82, lhZ, 0.44, 0.52, 0.95, 16, lhRed);
  lh.addCylinder(lhX, lhY + 2.65, lhZ, 0.38, 0.44, 0.75, 16, lhWhite);
  // Gallery balcony ring + railing posts
  lh.addCylinder(lhX, lhY + 3.06, lhZ, 0.54, 0.44, 0.12, 16, lhWhite);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const px = lhX + Math.cos(a) * 0.49;
    const pz = lhZ + Math.sin(a) * 0.49;
    lh.addCylinder(px, lhY + 3.28, pz, 0.018, 0.018, 0.34, 6, lhDark);
  }
  lh.addTorus(lhX, lhY + 3.44, lhZ, 0.49, 0.02, 18, 6, lhDark);
  // Cap roof dome & lightning finial
  lh.addSphere(lhX, lhY + 3.74, lhZ, 0.38, 0.28, 0.38, lhRed, 14, 7, { half: true });
  lh.addCylinder(lhX, lhY + 4.16, lhZ, 0.015, 0.03, 0.4, 6, lhDark);
  // Little steel door facing harbor
  lh.addBox(lhX - 0.56, lhY + 0.66, lhZ, 0.08, 0.62, 0.32, lhDark);
  scene.opaqueItems.push({ mesh: lh.build(gl), tex: textures.white, wetness: 0.28, outlineWidth: 0.018, castShadow: true });

  // Glowing lantern lens core (pulses gently when overcast briefly dims!)
  const lanternCore = new MeshBuilder();
  lanternCore.addCylinder(lhX, lhY + 3.44, lhZ, 0.24, 0.24, 0.46, 12, hexToRgb('#fff3c4'));
  const lanternItem = {
    mesh: lanternCore.build(gl),
    tex: textures.white,
    emissive: 0.28,
    emissiveColor: [1.0, 0.90, 0.58],
    noOutline: true,
  };
  scene.opaqueItems.push(lanternItem);
  scene.lighthouseLantern = lanternItem;

  // Lantern glass cylinder
  const lhGlass = new MeshBuilder();
  lhGlass.addCylinder(lhX, lhY + 3.44, lhZ, 0.33, 0.33, 0.58, 12, [1, 1, 1]);
  scene.glassItems.push({ mesh: lhGlass.build(gl), tint: [0.85, 0.96, 0.98], opacity: 0.22, droplets: 0.15 });

  // Rotating daylight lighthouse beam cone (additive godRay flag isLighthouse!)
  const beam = new MeshBuilder();
  beam.addQuad([0, -0.18, 0], [0, 0.18, 0], [-6.5, 0.9, 0], [-6.5, -0.9, 0], [1, 1, 1], 0, 0, 1, 1);
  beam.addQuad([0, 0, -0.18], [0, 0, 0.18], [-6.5, 0, 0.9], [-6.5, 0, -0.9], [1, 1, 1], 0, 0, 1, 1);
  const beamItem = {
    mesh: beam.build(gl),
    color: [1.0, 0.92, 0.62],
    intensity: 0.55,
    isLighthouse: true,
    matrix: addMat([lhX, lhY + 3.44, lhZ], [0, 0, 0]),
  };
  scene.godRays.push(beamItem);
  scene.lighthouseBeam = beamItem;

  // --- 8. Concrete Tetrapods (テトラポッド) piled around breakwater ---
  const tetra = new MeshBuilder();
  const tetraSpecs = [
    [9.18, 0.22, -2.05, 0.72, 0.4, 0.35],
    [9.25, 0.38, -0.85, 0.74, 1.5, -0.25],
    [9.15, 0.15, 0.35, 0.76, 2.3, 0.45],
    [9.02, 0.32, 1.55, 0.72, 0.85, -0.3],
    [8.85, 0.08, 2.55, 0.74, 1.9, 0.25],
    [7.75, 0.02, 2.65, 0.68, 2.9, -0.2],
    [9.38, -0.45, -0.1, 0.68, 0.2, 0.6],
    [9.32, -0.52, 1.25, 0.7, 2.1, -0.55],
    [8.45, -0.42, 3.05, 0.66, 1.1, 0.4],
    [9.2, 0.92, 0.05, 0.66, 2.6, 0.18],
  ];
  tetraSpecs.forEach(([x, y, z, s, ry, rx]) => {
    const shade = 0.80 + rng() * 0.11;
    tetra.addTetrapod(x, y, z, s, ry, rx, [shade, shade + 0.02, shade + 0.015]);
  });
  scene.opaqueItems.push({
    mesh: tetra.build(gl),
    tex: textures.concrete,
    wetness: 0.48,
    caustics: 0.22,
    outlineWidth: 0.016,
    castShadow: true,
    underwaterTint: 1.0,
  });

  // --- 9. Far Corner Green Hillside & 3 Tiled-Roof Coastal Houses ---
  const hill = new MeshBuilder();
  const nx = 18, nz = 18;
  const hx0 = 3.2, hx1 = 10.0, hz0 = -10.0, hz1 = -3.2;
  const hillHeight = (x, z) => {
    const ux = Math.max(0, Math.min(1, (x - hx0) / (hx1 - hx0)));
    const uz = Math.max(0, Math.min(1, (hz1 - z) / (hz1 - hz0)));
    const base = Math.pow(ux * uz, 0.72) * 3.45 + Math.pow(Math.max(ux - 0.15, 0), 1.3) * 0.9;
    const bump = (fbm2(x * 0.55, z * 0.55, 3, 41) - 0.5) * 0.45 * ux * uz;
    return QUAY_Y + Math.max(0, base + bump);
  };
  const hGrid = [];
  for (let j = 0; j <= nz; j++) {
    const row = [];
    const z = hz0 + ((hz1 - hz0) * j) / nz;
    for (let i = 0; i <= nx; i++) {
      const x = hx0 + ((hx1 - hx0) * i) / nx;
      row.push([x, hillHeight(x, z), z]);
    }
    hGrid.push(row);
  }
  const grassA = hexToRgb('#78b47b');
  const grassB = hexToRgb('#59946d');
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const p0 = hGrid[j][i], p1 = hGrid[j][i + 1], p2 = hGrid[j + 1][i + 1], p3 = hGrid[j + 1][i];
      const n = fbm2(p0[0] * 0.55 + 2.0, p0[2] * 0.55 + 3.0, 3, 61);
      const col = [
        grassB[0] + (grassA[0] - grassB[0]) * n,
        grassB[1] + (grassA[1] - grassB[1]) * n,
        grassB[2] + (grassA[2] - grassB[2]) * n,
      ];
      hill.addQuad(p3, p2, p1, p0, col, 0, 0, 0.25, 0.25);
    }
  }
  // Cutaway earth/rock flanks along X = 10 and Z = -10
  for (let i = 0; i < nx; i++) {
    const a = hGrid[0][i], b = hGrid[0][i + 1];
    hill.addQuad([b[0], QUAY_Y, b[2]], [a[0], QUAY_Y, a[2]], a, b, hexToRgb('#7e8e84'));
  }
  for (let j = 0; j < nz; j++) {
    const a = hGrid[j][nx], b = hGrid[j + 1][nx];
    hill.addQuad([b[0], QUAY_Y, b[2]], [a[0], QUAY_Y, a[2]], a, b, hexToRgb('#7e8e84'));
  }
  // Low stone retaining wall bordering hillside edge
  hill.addBox(6.8, QUAY_Y + 0.35, -3.55, 5.2, 0.7, 0.28, hexToRgb('#b6c2c0'));
  scene.opaqueItems.push({ mesh: hill.build(gl), tex: textures.white, wetness: 0.14, outlineWidth: 0.015, castShadow: true });

  // 3 charming Japanese coastal tiled-roof houses (瓦屋根民家)
  const addCoastalHouse = (x, z, w, d, h, rotY, roofTex, wallHex) => {
    const baseY = hillHeight(x, z) - 0.38;
    const hm = new MeshBuilder();
    hm.addBox(0, h * 0.5, 0, w, h, d, hexToRgb(wallHex));
    // Foundation plinth
    hm.addBox(0, -0.15, 0, w + 0.12, 0.7, d + 0.12, hexToRgb('#a8b4b5'));
    // Window frames & recessed pale warm glass
    const winCol = hexToRgb('#4f6b7d');
    const warmPane = hexToRgb('#f5e5b8');
    hm.addBox(-w * 0.24, h * 0.56, d * 0.51, 0.56, 0.48, 0.06, winCol);
    hm.addBox(-w * 0.24, h * 0.56, d * 0.52, 0.46, 0.38, 0.06, warmPane);
    hm.addBox(w * 0.24, h * 0.56, d * 0.51, 0.56, 0.48, 0.06, winCol);
    hm.addBox(w * 0.24, h * 0.56, d * 0.52, 0.46, 0.38, 0.06, hexToRgb('#9cc4ce'));
    // Sliding wood door
    hm.addBox(0, h * 0.32, d * 0.51, 0.46, 0.72, 0.06, hexToRgb('#8a6a4c'));
    const mat = addMat([x, baseY, z], [0, rotY, 0]);
    scene.opaqueItems.push({ mesh: hm.build(gl), tex: textures.white, matrix: mat, wetness: 0.18, outlineWidth: 0.016, castShadow: true });

    const rm = new MeshBuilder();
    rm.addGableRoof(0, h - 0.04, 0, w, d, 0.78, 0.28, 0.08, [1, 1, 1], hexToRgb('#354c5c'));
    scene.opaqueItems.push({ mesh: rm.build(gl), tex: roofTex, matrix: mat, wetness: 0.38, outlineWidth: 0.016, castShadow: true });
  };
  addCoastalHouse(6.2, -7.8, 2.25, 1.75, 1.5, -0.25, textures.roofBlue, '#edf0e6');
  addCoastalHouse(8.4, -6.2, 2.05, 1.6, 1.35, -0.58, textures.roofTerracotta, '#f2ecdf');
  addCoastalHouse(8.1, -8.7, 2.35, 1.85, 1.75, -0.1, textures.roofSlate, '#e6eeed');

  // Lush anime fluffy layered tree canopies (separate meshes for wind gust wave!)
  const treeTrunks = new MeshBuilder();
  const treeSpecs = [
    [4.6, -5.8, 1.1], [5.4, -4.5, 0.95], [6.8, -4.7, 1.15], [7.8, -4.2, 0.85],
    [4.9, -8.6, 1.25], [6.7, -9.2, 1.0], [9.2, -7.7, 1.05], [9.3, -4.9, 0.9],
    [5.8, -6.5, 0.8], [7.3, -7.0, 0.92], [3.9, -7.4, 0.88],
  ];
  scene.treeCanopies = [];
  const leafPalette = ['#68a878', '#78ba82', '#589872', '#89c78a'];
  treeSpecs.forEach(([tx, tz, sc], idx) => {
    const ty = hillHeight(tx, tz) - 0.12;
    treeTrunks.addCylinder(tx, ty + 0.45 * sc, tz, 0.08 * sc, 0.14 * sc, 0.9 * sc, 7, hexToRgb('#785b48'));
    const canopy = new MeshBuilder();
    const col = hexToRgb(leafPalette[idx % leafPalette.length]);
    canopy.addSphere(0, 0.35 * sc, 0, 0.62 * sc, 0.50 * sc, 0.60 * sc, col, 10, 7, { upwardBias: 0.7 });
    canopy.addSphere(-0.32 * sc, 0.18 * sc, 0.18 * sc, 0.42 * sc, 0.36 * sc, 0.40 * sc, hexToRgb(leafPalette[(idx + 1) % 4]), 9, 6, { upwardBias: 0.7 });
    canopy.addSphere(0.30 * sc, 0.22 * sc, -0.16 * sc, 0.40 * sc, 0.34 * sc, 0.40 * sc, hexToRgb(leafPalette[(idx + 2) % 4]), 9, 6, { upwardBias: 0.7 });
    canopy.addSphere(0.05 * sc, 0.66 * sc, -0.05 * sc, 0.38 * sc, 0.32 * sc, 0.36 * sc, hexToRgb('#95d093'), 9, 6, { upwardBias: 0.8 });
    const cItem = {
      mesh: canopy.build(gl),
      tex: textures.white,
      matrix: addMat([tx, ty + 0.78 * sc, tz]),
      wetness: 0.2,
      outlineWidth: 0.014,
      castShadow: true,
      swayAmp: 0.04,
      swayFreq: 1.45 + (idx % 3) * 0.25,
    };
    scene.opaqueItems.push(cItem);
    scene.treeCanopies.push({ item: cItem, basePos: [tx, ty + 0.78 * sc, tz], phase: idx * 0.5 });
  });
  scene.opaqueItems.push({ mesh: treeTrunks.build(gl), tex: textures.white, outlineWidth: 0.012, castShadow: true });

  // --- 10. Harbor Lamp Posts (ring-shade hoods) & Diagonal Electrical Wires ---
  const lampMetal = new MeshBuilder();
  const lampGlow = new MeshBuilder();
  const lampCol = hexToRgb('#405868');
  const lampPositions = [
    [-8.7, 4.9, 0.6],
    [-4.1, 0.4, 0.1],
    [-2.7, -4.0, -Math.PI * 0.45],
    [3.15, -4.0, -Math.PI * 0.55],
    [6.1, -3.55, Math.PI * 0.7],
  ];
  const wireAnchors = [];
  lampPositions.forEach(([lx, lz, yaw]) => {
    lampMetal.addCylinder(lx, QUAY_Y + 0.12, lz, 0.14, 0.18, 0.24, 8, lampCol);
    lampMetal.addCylinder(lx, QUAY_Y + 1.95, lz, 0.055, 0.085, 3.65, 8, lampCol);
    const armX = Math.cos(yaw) * 0.85;
    const armZ = Math.sin(yaw) * 0.85;
    lampMetal.addTube([
      [lx, QUAY_Y + 3.65, lz],
      [lx + armX * 0.55, QUAY_Y + 4.18, lz + armZ * 0.55],
      [lx + armX, QUAY_Y + 3.92, lz + armZ],
    ], 0.036, 6, lampCol, { steps: 6 });
    // Iconic harbor circular ring-shade lamp hood!
    const hx = lx + armX, hy = QUAY_Y + 3.78, hz = lz + armZ;
    lampMetal.addTorus(hx, hy, hz, 0.28, 0.032, 16, 6, hexToRgb('#526e7e'));
    lampMetal.addCylinder(hx, hy + 0.08, hz, 0.09, 0.26, 0.14, 12, hexToRgb('#d8e2e0'));
    lampGlow.addSphere(hx, hy - 0.04, hz, 0.11, 0.08, 0.11, hexToRgb('#fff4cc'), 8, 6);
    wireAnchors.push([lx, QUAY_Y + 3.55, lz]);
    scene.dripPoints.push([hx, hy - 0.1, hz]);
  });
  scene.opaqueItems.push({ mesh: lampMetal.build(gl), tex: textures.white, wetness: 0.45, outlineWidth: 0.013, castShadow: true });
  scene.opaqueItems.push({ mesh: lampGlow.build(gl), tex: textures.white, emissive: 0.55, emissiveColor: [1.0, 0.93, 0.72], noOutline: true });

  // Diagonal overhead slender electrical wires sweeping across sky
  const wires = new MeshBuilder();
  const wireCol = hexToRgb('#2a3f4d');
  const wirePairs = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 2]];
  wirePairs.forEach(([a, b]) => {
    const p0 = wireAnchors[a], p1 = wireAnchors[b];
    const mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5 - 0.52, (p0[2] + p1[2]) * 0.5];
    wires.addTube([p0, mid, p1], 0.016, 5, wireCol, { steps: 10 });
  });
  scene.opaqueItems.push({ mesh: wires.build(gl), tex: textures.white, noOutline: true, castShadow: false });

  // --- 11. Underwater Basin: Seabed Gravel, Rocks, Submerged Tires, Anchor & Chain, Swaying Kelp & Fish ---
  const seabed = new MeshBuilder();
  const sbN = 20;
  for (let j = 0; j < sbN; j++) {
    const z0 = -3.4 + (13.4 * j) / sbN;
    const z1 = -3.4 + (13.4 * (j + 1)) / sbN;
    for (let i = 0; i < sbN; i++) {
      const x0 = -10.0 + (20.0 * i) / sbN;
      const x1 = -10.0 + (20.0 * (i + 1)) / sbN;
      const h = (x, z) => SEABED_Y + (fbm2(x * 0.35 + 4, z * 0.35 + 7, 3, 93) - 0.45) * 0.38;
      seabed.addQuad(
        [x0, h(x0, z1), z1],
        [x1, h(x1, z1), z1],
        [x1, h(x1, z0), z0],
        [x0, h(x0, z0), z0],
        [1, 1, 1],
        i / 5, (j + 1) / 5, (i + 1) / 5, j / 5
      );
    }
  }
  scene.opaqueItems.push({
    mesh: seabed.build(gl),
    tex: textures.seabed,
    wetness: 0.0,
    noOutline: true,
    underwaterTint: 1.0,
    castShadow: false,
  });

  // Scattered gravel stones + 3 submerged old rubber tires + heavy anchor & chain!
  const underProps = new MeshBuilder();
  for (let i = 0; i < 36; i++) {
    const rx = -2.8 + rng() * 12.2;
    const rz = -2.4 + rng() * 11.8;
    const rs = 0.14 + rng() * 0.28;
    const tone = 0.54 + rng() * 0.22;
    underProps.addSphere(rx, SEABED_Y + rs * 0.35, rz, rs * 1.2, rs * 0.65, rs, [tone, tone + 0.05, tone + 0.06], 7, 5);
  }
  // Submerged old tires
  const tireCol = hexToRgb('#2a343b');
  underProps.addTorus(0.95, SEABED_Y + 0.22, 7.65, 0.42, 0.14, 14, 7, tireCol);
  underProps.addTorus(5.2, SEABED_Y + 0.34, 5.8, 0.44, 0.15, 14, 7, tireCol, { axis: 'x' });
  underProps.addTorus(8.15, SEABED_Y + 0.24, 6.2, 0.38, 0.13, 14, 7, tireCol);

  // Heavy anchor resting visibly near cutaway front glass (2.8, SEABED_Y, 8.2)
  const anchorCol = hexToRgb('#5a4b44');
  const ax = 2.8, ay = SEABED_Y + 0.24, az = 8.15;
  underProps.addBeam([ax, ay, az], [ax + 0.85, ay + 0.45, az - 0.15], 0.06, anchorCol);
  underProps.addBeam([ax + 0.72, ay + 0.38, az - 0.45], [ax + 0.72, ay + 0.38, az + 0.25], 0.045, anchorCol);
  underProps.addTube([[ax - 0.1, ay + 0.55, az + 0.38], [ax, ay + 0.04, az], [ax - 0.1, ay + 0.55, az - 0.38]], 0.055, 6, anchorCol, { steps: 8 });
  // Linked anchor chain curving gracefully up toward the harbor!
  const chainPts = [
    [ax + 0.85, ay + 0.45, az - 0.15],
    [ax + 1.45, ay + 0.65, az - 0.65],
    [ax + 1.75, ay + 1.35, az - 1.25],
    [ax + 1.65, ay + 2.25, az - 1.85],
  ];
  underProps.addTube(chainPts, 0.048, 6, hexToRgb('#465259'), { steps: 14 });
  scene.opaqueItems.push({ mesh: underProps.build(gl), tex: textures.white, underwaterTint: 1.0, outlineWidth: 0.012 });

  // Swaying underwater kelp & seagrass tufts (both seabed and seawall base!)
  const kelpClusters = [
    [-2.75, -1.9, 1.4], [-2.55, 1.5, 1.1], [-2.4, 5.1, 1.25],
    [-1.2, -2.85, 1.3], [1.8, -2.7, 1.2], [4.9, -2.55, 1.4],
    [0.2, 8.2, 1.15], [3.9, 8.5, 1.3], [7.2, 7.6, 1.35],
    [6.6, 3.8, 1.2], [8.6, 4.9, 1.15], [-0.4, 5.6, 1.05],
  ];
  scene.seaweeds = [];
  kelpClusters.forEach(([kx, kz, kh], idx) => {
    const km = new MeshBuilder();
    const gCol = idx % 2 === 0 ? hexToRgb('#3f967c') : hexToRgb('#4da886');
    for (let s = 0; s < 3; s++) {
      const ox = (s - 1) * 0.14;
      const oz = ((s % 2) * 2 - 1) * 0.12;
      const h = kh * (0.78 + s * 0.18);
      km.addQuad([ox - 0.055, 0, oz], [ox + 0.055, 0, oz], [ox + 0.08, h * 0.5, oz + 0.06], [ox - 0.04, h * 0.5, oz + 0.06], gCol);
      km.addQuad([ox - 0.04, h * 0.5, oz + 0.06], [ox + 0.08, h * 0.5, oz + 0.06], [ox + 0.03, h, oz - 0.04], [ox - 0.03, h, oz - 0.04], hexToRgb('#62bb98'));
    }
    const item = {
      mesh: km.build(gl),
      tex: textures.white,
      matrix: addMat([kx, SEABED_Y + 0.04, kz], [0, idx * 0.8, 0]),
      doubleSided: true,
      noOutline: true,
      underwaterTint: 0.9,
      swayAmp: 0.12,
      swayFreq: 1.5 + (idx % 4) * 0.2,
    };
    scene.opaqueItems.push(item);
    scene.seaweeds.push(item);
  });

  // 14 animated small fish swimming inside translucent cutaway basin
  scene.fish = [];
  const fishColors = ['#6ecbe0', '#8fe2dc', '#f0c478', '#98d6ef'];
  for (let i = 0; i < 14; i++) {
    const fm = new MeshBuilder();
    const fc = hexToRgb(fishColors[i % fishColors.length]);
    fm.addSphere(0, 0, 0, 0.06, 0.09, 0.19, fc, 7, 5);
    fm.addTri([0, 0, -0.17], [0, 0.11, -0.32], [0, -0.11, -0.32], hexToRgb('#dff4f7'));
    fm.addTri([0, 0.07, 0.04], [0, 0.15, -0.05], [0, 0.06, -0.1], fc);
    const center = [
      i < 8 ? (1.2 + (i % 4) * 1.45) : (5.4 + (i % 3) * 1.25),
      -1.75 + (i % 4) * 0.32,
      i < 8 ? (5.2 + Math.floor(i / 4) * 2.2) : (2.4 + (i % 3) * 1.8),
    ];
    const item = {
      mesh: fm.build(gl),
      tex: textures.white,
      matrix: addMat(center),
      doubleSided: true,
      noOutline: true,
      underwaterTint: 0.6,
    };
    scene.opaqueItems.push(item);
    scene.fish.push({
      item,
      home: center,
      radius: 1.1 + (i % 3) * 0.45,
      speed: 0.45 + (i % 5) * 0.12,
      phase: i * 1.17,
    });
  }

  // --- 12. Overturned Wooden Sampan half-hauled onto Slipway (cat shelter!) ---
  const sampan = new MeshBuilder();
  const sCol = hexToRgb('#b68b62');
  const sTrim = hexToRgb('#597f8a');
  const sLen = 2.6, sWid = 1.04;
  // Inverted arched hull shell (concave underneath so cat sits dry inside!)
  const stations = 9;
  for (let i = 0; i < stations; i++) {
    const t0 = i / stations, t1 = (i + 1) / stations;
    const z0 = (t0 - 0.5) * sLen, z1 = (t1 - 0.5) * sLen;
    const w0 = Math.sin(t0 * Math.PI) * sWid * 0.5 + 0.08 * (1 - Math.abs(t0 - 0.5) * 2);
    const w1 = Math.sin(t1 * Math.PI) * sWid * 0.5 + 0.08 * (1 - Math.abs(t1 - 0.5) * 2);
    const h0 = 0.28 + Math.sin(t0 * Math.PI) * 0.18;
    const h1 = 0.28 + Math.sin(t1 * Math.PI) * 0.18;
    // Left flank, keel ridge, right flank
    sampan.addQuad([-w0, 0, z0], [-w1, 0, z1], [-w1 * 0.35, h1, z1], [-w0 * 0.35, h0, z0], sCol);
    sampan.addQuad([-w0 * 0.35, h0, z0], [-w1 * 0.35, h1, z1], [w1 * 0.35, h1, z1], [w0 * 0.35, h0, z0], sTrim);
    sampan.addQuad([w0 * 0.35, h0, z0], [w1 * 0.35, h1, z1], [w1, 0, z1], [w0, 0, z0], sCol);
  }
  // Keel skeg & side gunwale strip
  sampan.addBox(0, 0.48, 0, 0.06, 0.07, sLen * 0.72, hexToRgb('#405868'));
  const sampanMat = addMat([-7.55, 1.06, 7.15], [0.42, 0.0, 0.0]);
  scene.opaqueItems.push({ mesh: sampan.build(gl), tex: textures.wood, matrix: sampanMat, wetness: 0.45, doubleSided: true, outlineWidth: 0.015, castShadow: true });

  // Two low wooden boat skids/chocks seated flush on the slipway ramp supporting the overturned sampan
  const chocks = new MeshBuilder();
  chocks.addBox(-7.88, 0.88, 7.02, 0.22, 0.28, 0.22, hexToRgb('#876b50'));
  chocks.addBox(-7.22, 0.88, 7.02, 0.22, 0.28, 0.22, hexToRgb('#876b50'));
  scene.opaqueItems.push({ mesh: chocks.build(gl), tex: textures.wood, outlineWidth: 0.012, castShadow: true });

  // --- 13. Harbor Water Surface, Cutaway Glass Walls & Distant Sea + Long Misty Breakwater ---
  // High-subdivision inner harbor water plane: X [-10, 10], Z [-10, 10] notched around quay via elevation?
  // Cleaner: render 2 water rectangles inside the L-basin + breakwater notch!
  const waterMesh = new MeshBuilder();
  const buildWaterGrid = (x0, x1, z0, z1, segX, segZ) => {
    for (let j = 0; j < segZ; j++) {
      const za = z0 + ((z1 - z0) * j) / segZ;
      const zb = z0 + ((z1 - z0) * (j + 1)) / segZ;
      for (let i = 0; i < segX; i++) {
        const xa = x0 + ((x1 - x0) * i) / segX;
        const xb = x0 + ((x1 - x0) * (i + 1)) / segX;
        waterMesh.addQuad([xa, WATER_Y, zb], [xb, WATER_Y, zb], [xb, WATER_Y, za], [xa, WATER_Y, za], [1, 1, 1], i / segX, (j + 1) / segZ, (i + 1) / segX, j / segZ, [0, 1, 0]);
      }
    }
  };
  // Main basin X [-3.4, 7.2], Z [-3.2, 10.0]
  buildWaterGrid(-3.4, 7.2, -3.2, 10.0, 28, 30);
  // Harbor mouth + front of breakwater X [7.2, 10.0], Z [1.8, 10.0]
  buildWaterGrid(7.2, 10.0, 1.8, 10.0, 8, 22);
  // Outer East strip beside breakwater X [9.0, 10.0], Z [-3.2, 1.8]
  buildWaterGrid(9.0, 10.0, -3.2, 1.8, 4, 14);
  // Front slipway corner X [-10.0, -3.4], Z [8.2, 10.0]
  buildWaterGrid(-10.0, -3.4, 8.2, 10.0, 16, 6);
  scene.waters.push({ mesh: waterMesh.build(gl), distant: false });

  // Cutaway translucent water volume walls along square diorama perimeter!
  const wSides = new MeshBuilder();
  const buildSide = (x0, z0, x1, z1, segs) => {
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0;
      const bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
      wSides.addQuad([ax, SEABED_Y, az], [bx, SEABED_Y, bz], [bx, WATER_Y, bz], [ax, WATER_Y, az], [1, 1, 1], t0, 0, t1, 1);
    }
  };
  // Front edge Z = +10 (from X = -10 to +10)
  buildSide(-10.0, 10.0, 10.0, 10.0, 32);
  // Right edge X = +10 (from Z = +10 to -3.2)
  buildSide(10.0, 10.0, 10.0, -3.2, 24);
  // Tiny West gap beside slipway X = -10 (from Z = +8.2 to +10.0)
  buildSide(-10.0, 8.2, -10.0, 10.0, 6);
  scene.waterSides.push({ mesh: wSides.build(gl) });

  // Outer distant atmospheric sea surround (keeps diorama crisp at center via thin gap!)
  const distSea = new MeshBuilder();
  const dsY = -3.02;
  const dsR = 110;
  distSea.addQuad([-dsR, dsY, dsR], [dsR, dsY, dsR], [dsR, dsY, -dsR], [-dsR, dsY, -dsR], [1, 1, 1], 0, 0, 1, 1, [0, 1, 0]);
  scene.waters.push({ mesh: distSea.build(gl), distant: true });

  // Distant long misty breakwater beyond the harbor (+Z negative horizon)
  const farBw = new MeshBuilder();
  farBw.addBox(10.0, -1.75, -22.0, 44.0, 2.8, 2.2, hexToRgb('#bccfd4'));
  farBw.addCylinder(31.8, -0.35, -22.0, 0.72, 0.85, 2.8, 10, hexToRgb('#d8e4e4'));
  farBw.addCylinder(31.8, 0.55, -22.0, 0.58, 0.68, 1.0, 10, hexToRgb('#d49088'));
  scene.opaqueItems.push({ mesh: farBw.build(gl), tex: textures.white, noOutline: true, castShadow: false });

  // --- 14. Quay Wet Rain Puddles (reflecting boats, lamp posts, sky, and gulls!) ---
  const puddleSpecs = [
    [-5.35, QUAY_Y + 0.012, 4.35, 2.35, 1.75, 0.3],
    [-4.3, QUAY_Y + 0.012, -4.15, 2.2, 1.35, -0.2],
    [-1.6, QUAY_Y + 0.012, -4.15, 1.85, 1.15, 0.15],
  ];
  puddleSpecs.forEach(([px, py, pz, sx, sz, ry]) => {
    const pm = buildPanelMesh(gl, sx, sz, [1, 1, 1], false);
    const mat = addMat([px, py, pz], [-Math.PI * 0.5, ry, 0]);
    scene.puddles.push({ mesh: pm, matrix: mat });
  });

  // --- 15. Numbered Floating Mooring Buoys (bob sequentially with boat wake!) ---
  scene.buoys = [];
  const buoySpecs = [
    [1.6, 2.9, textures.buoy1, 0],
    [4.4, 3.6, textures.buoy2, 1],
    [5.85, 6.2, textures.buoy3, 2],
  ];
  buoySpecs.forEach(([bx, bz, bTex, idx]) => {
    const bm = new MeshBuilder();
    bm.addCylinder(0, 0.05, 0, 0.23, 0.26, 0.42, 12, [1, 1, 1]);
    bm.addSphere(0, 0.26, 0, 0.22, 0.14, 0.22, hexToRgb('#ee7848'), 10, 5, { half: true });
    bm.addTorus(0, 0.39, 0, 0.06, 0.018, 8, 5, hexToRgb('#384e5e'), { axis: 'z' });
    const item = {
      mesh: bm.build(gl),
      tex: bTex,
      matrix: addMat([bx, WATER_Y + 0.02, bz]),
      wetness: 0.52,
      outlineWidth: 0.013,
      castShadow: true,
    };
    scene.opaqueItems.push(item);
    scene.buoys.push({ item, baseX: bx, baseZ: bz, phase: idx * 1.8 });
  });
}
