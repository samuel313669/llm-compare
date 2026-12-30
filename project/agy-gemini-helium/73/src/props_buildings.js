// Hollow fishermen's coop warehouse & glass-walled waiting room with rich visible interiors, god rays, plus all street-corner harbor props and human-just-left items.

import { MeshBuilder, buildPanelMesh } from './geometry.js';
import { m4, hexToRgb, createRng } from './math.js';
import { QUAY_Y } from './props_world.js';

function matAt(pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  return m4.fromTRS(m4.create(), pos, rot, scale);
}

export function buildBuildingsAndProps(gl, scene) {
  const { textures } = scene;
  const rng = createRng(7301);

  // =========================================================================
  // 1. Fishermen's Coop Warehouse (渔协仓库) — X [-8.9, -2.5], Z [-9.2, -4.4]
  //    Half-raised roller shutter faces +Z (harbor)! Full interior visible!
  // =========================================================================
  const wx = -5.7, wz = -6.8, ww = 6.4, wd = 4.8, wh = 3.45;
  const wallThick = 0.16;
  const doorW = 3.4, doorOpenH = 1.95, doorTotalH = 2.65;

  const wShell = new MeshBuilder();
  const cWall = hexToRgb('#e2ecea');
  const cTrim = hexToRgb('#415e70');
  const cFloor = hexToRgb('#c8d4d4');

  // Interior concrete floor slab slightly raised
  wShell.addBox(wx, QUAY_Y + 0.04, wz, ww, 0.08, wd, cFloor);
  // Back wall (-Z)
  wShell.addBox(wx, QUAY_Y + wh * 0.5, wz - wd * 0.5 + wallThick * 0.5, ww, wh, wallThick, cWall, { uvScale: 0.5 });
  // Left wall (-X) with high clerestory window openings!
  wShell.addBox(wx - ww * 0.5 + wallThick * 0.5, QUAY_Y + 1.15, wz, wallThick, 2.3, wd, cWall, { uvScale: 0.5 });
  wShell.addBox(wx - ww * 0.5 + wallThick * 0.5, QUAY_Y + 3.22, wz, wallThick, 0.46, wd, cWall, { uvScale: 0.5 });
  // Window mullions on left clerestory (Y 2.3..2.99)
  [-1.6, 0.0, 1.6].forEach((oz) => {
    wShell.addBox(wx - ww * 0.5 + wallThick * 0.5, QUAY_Y + 2.65, wz + oz, wallThick * 1.1, 0.72, 0.16, cTrim);
  });
  // Right wall (+X) solid with upper small transom strip
  wShell.addBox(wx + ww * 0.5 - wallThick * 0.5, QUAY_Y + wh * 0.5, wz, wallThick, wh, wd, cWall, { uvScale: 0.5 });
  // Front wall (+Z) flanking roller shutter door
  const sideW = (ww - doorW) * 0.5;
  wShell.addBox(wx - doorW * 0.5 - sideW * 0.5, QUAY_Y + wh * 0.5, wz + wd * 0.5 - wallThick * 0.5, sideW, wh, wallThick, cWall, { uvScale: 0.5 });
  wShell.addBox(wx + doorW * 0.5 + sideW * 0.5, QUAY_Y + wh * 0.5, wz + wd * 0.5 - wallThick * 0.5, sideW, wh, wallThick, cWall, { uvScale: 0.5 });
  // Header lintel above roller shutter
  wShell.addBox(wx, QUAY_Y + doorTotalH + (wh - doorTotalH) * 0.5, wz + wd * 0.5 - wallThick * 0.5, doorW, wh - doorTotalH, wallThick, cWall, { uvScale: 0.5 });
  // Door jamb trim & exposed metal shutter tracks
  wShell.addBox(wx - doorW * 0.5, QUAY_Y + doorTotalH * 0.5, wz + wd * 0.5, 0.12, doorTotalH, 0.24, cTrim);
  wShell.addBox(wx + doorW * 0.5, QUAY_Y + doorTotalH * 0.5, wz + wd * 0.5, 0.12, doorTotalH, 0.24, cTrim);
  wShell.addBox(wx, QUAY_Y + doorTotalH + 0.08, wz + wd * 0.5 + 0.08, doorW + 0.3, 0.24, 0.3, cTrim);
  // Gable attic fill triangles on -X and +X ends (matching ridge running along X!)
  wShell.addTri(
    [wx - ww * 0.5 + wallThick, QUAY_Y + wh, wz + wd * 0.5],
    [wx - ww * 0.5 + wallThick, QUAY_Y + wh, wz - wd * 0.5],
    [wx - ww * 0.5 + wallThick, QUAY_Y + wh + 1.24, wz],
    cWall
  );
  wShell.addTri(
    [wx + ww * 0.5 - wallThick, QUAY_Y + wh, wz - wd * 0.5],
    [wx + ww * 0.5 - wallThick, QUAY_Y + wh, wz + wd * 0.5],
    [wx + ww * 0.5 - wallThick, QUAY_Y + wh + 1.24, wz],
    cWall
  );

  // Interior overhead wooden rafters (caustics shimmer gently on them + ceiling!)
  for (let i = -2; i <= 2; i++) {
    wShell.addBox(wx + i * 1.2, QUAY_Y + wh - 0.1, wz, 0.12, 0.16, wd - 0.2, hexToRgb('#7d6956'));
  }
  scene.opaqueItems.push({
    mesh: wShell.build(gl),
    tex: textures.corrugatedSage,
    wetness: 0.22,
    caustics: 0.28,
    doubleSided: true,
    outlineWidth: 0.015,
    castShadow: true,
  });

  // Warehouse sloped corrugated roof + bright interior ceiling soffit (with shimmering water caustics!)
  const wRoof = new MeshBuilder();
  wRoof.addGableRoof(wx, QUAY_Y + wh - 0.08, wz, ww, wd, 1.3, 0.42, 0.09, hexToRgb('#a4bfc2'), cTrim);
  scene.opaqueItems.push({ mesh: wRoof.build(gl), tex: textures.roofSlate, wetness: 0.44, outlineWidth: 0.017, castShadow: true });

  const wCeiling = new MeshBuilder();
  wCeiling.addQuad([wx - ww * 0.49, QUAY_Y + wh - 0.16, wz - wd * 0.49], [wx + ww * 0.49, QUAY_Y + wh - 0.16, wz - wd * 0.49], [wx + ww * 0.49, QUAY_Y + wh - 0.16, wz + wd * 0.49], [wx - ww * 0.49, QUAY_Y + wh - 0.16, wz + wd * 0.49], hexToRgb('#d8e6e5'));
  scene.opaqueItems.push({ mesh: wCeiling.build(gl), tex: textures.white, caustics: 0.85, noOutline: true });

  // Half-raised corrugated roller shutter door (bottom sits at Y = QUAY_Y + 1.95 so interior is super readable!)
  const shutterH = doorTotalH - doorOpenH;
  const shutter = buildPanelMesh(gl, doorW - 0.08, shutterH, [1, 1, 1], true);
  scene.opaqueItems.push({
    mesh: shutter,
    tex: textures.shutter,
    matrix: matAt([wx, QUAY_Y + doorOpenH + shutterH * 0.5, wz + wd * 0.5 - 0.08]),
    wetness: 0.35,
    outlineWidth: 0.012,
    castShadow: true,
    doubleSided: true,
  });

  // High clerestory glass panes on warehouse left wall
  const wGlass = new MeshBuilder();
  wGlass.addBox(wx - ww * 0.5 + 0.08, QUAY_Y + 2.65, wz, 0.04, 0.72, wd - 0.25, [1, 1, 1]);
  scene.glassItems.push({ mesh: wGlass.build(gl), tint: [0.88, 0.96, 0.96], opacity: 0.12, droplets: 0.08 });

  // Warehouse rain-hood awning over roller door
  const wAwning = new MeshBuilder();
  wAwning.addBox(wx, QUAY_Y + doorTotalH + 0.12, wz + wd * 0.5 + 0.45, doorW + 0.65, 0.08, 0.95, hexToRgb('#6a92a1'));
  scene.opaqueItems.push({ mesh: wAwning.build(gl), tex: textures.white, wetness: 0.48, outlineWidth: 0.013, castShadow: true });
  scene.dripPoints.push([wx - 1.4, QUAY_Y + doorTotalH + 0.06, wz + wd * 0.5 + 0.9]);
  scene.dripPoints.push([wx + 0.9, QUAY_Y + doorTotalH + 0.06, wz + wd * 0.5 + 0.9]);

  // --- Warehouse Interior Props! ---
  const wInt = new MeshBuilder();
  const foamWhite = hexToRgb('#f1f5f2');
  const crateBlue = hexToRgb('#4c90b2');
  const addCrate = (cx, cy, cz, col, w = 0.68, h = 0.34, d = 0.46) => {
    wInt.addBox(cx, cy + h * 0.5, cz, w, h, d, col);
    // Rim lip
    wInt.addBox(cx, cy + h - 0.03, cz, w + 0.04, 0.05, d + 0.04, col);
  };
  // Stacks of white foam & blue plastic fish crates inside warehouse
  for (let i = 0; i < 4; i++) addCrate(-7.5, QUAY_Y + 0.08 + i * 0.34, -7.2, i % 2 === 0 ? foamWhite : crateBlue);
  for (let i = 0; i < 3; i++) addCrate(-6.75, QUAY_Y + 0.08 + i * 0.34, -7.0, foamWhite);
  for (let i = 0; i < 2; i++) addCrate(-6.9, QUAY_Y + 0.08 + i * 0.34, -6.1, crateBlue);
  // Chest freezer unit
  wInt.addBox(-4.2, QUAY_Y + 0.54, -8.3, 1.75, 0.92, 0.85, hexToRgb('#e6eeee'));
  wInt.addBox(-4.2, QUAY_Y + 1.03, -8.3, 1.79, 0.08, 0.89, hexToRgb('#cfe0e2'));
  wInt.addBox(-4.2, QUAY_Y + 0.96, -7.86, 0.42, 0.05, 0.06, hexToRgb('#4d6a78'));
  // Platform dial scale inside door opening!
  wInt.addBox(-4.2, QUAY_Y + 0.16, -6.1, 0.68, 0.16, 0.68, hexToRgb('#718894'));
  wInt.addBox(-4.2, QUAY_Y + 0.78, -6.38, 0.08, 1.15, 0.08, hexToRgb('#59717d'));
  wInt.addCylinder(-4.2, QUAY_Y + 1.38, -6.34, 0.22, 0.22, 0.1, 14, hexToRgb('#edf2ef'), { axis: 'z' });
  // Hanging rain boots on interior back wall pegs (clear of auction blackboard!)
  const bootYel = hexToRgb('#e8c148');
  const bootNavy = hexToRgb('#355670');
  [-4.45, -4.2].forEach((bx) => {
    wInt.addCylinder(bx, QUAY_Y + 1.48, -8.92, 0.075, 0.085, 0.34, 8, bootYel);
    wInt.addBox(bx, QUAY_Y + 1.30, -8.84, 0.12, 0.11, 0.22, bootYel);
  });
  [-3.82, -3.57].forEach((bx) => {
    wInt.addCylinder(bx, QUAY_Y + 1.48, -8.92, 0.075, 0.085, 0.34, 8, bootNavy);
    wInt.addBox(bx, QUAY_Y + 1.30, -8.84, 0.12, 0.11, 0.22, bootNavy);
  });
  // Scattered glistening ice cubes on wet warehouse floor
  for (let i = 0; i < 18; i++) {
    wInt.addBox(-5.6 + (rng() - 0.5) * 2.2, QUAY_Y + 0.11, -6.0 + (rng() - 0.5) * 1.4, 0.08 + rng() * 0.06, 0.06, 0.08 + rng() * 0.06, hexToRgb('#e9faff'));
  }
  scene.opaqueItems.push({ mesh: wInt.build(gl), tex: textures.white, wetness: 0.42, outlineWidth: 0.011, castShadow: true });

  // Crisp printed dial face on the platform scale!
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 0.36, 0.36, [1, 1, 1], false),
    tex: textures.scaleDial,
    matrix: matAt([-4.2, QUAY_Y + 1.38, -6.28]),
    noOutline: true,
    wetness: 0.1,
  });

  // Reflective interior puddle inside warehouse doorway
  scene.puddles.push({
    mesh: buildPanelMesh(gl, 1.9, 1.25, [1, 1, 1], false),
    matrix: matAt([-5.45, QUAY_Y + 0.095, -5.75], [-Math.PI * 0.5, 0.25, 0]),
  });

  // Auction price blackboard on interior back wall facing roller door!
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 1.65, 1.04, [1, 1, 1], false),
    tex: textures.auction,
    matrix: matAt([-5.95, QUAY_Y + 1.72, -9.02], [0, 0, 0]),
    wetness: 0.05,
    outlineWidth: 0.008,
  });

  // Soft golden sunshower god rays streaming through warehouse high clerestory windows!
  for (let i = 0; i < 3; i++) {
    const ray = new MeshBuilder();
    ray.addQuad([0, 0, -0.55], [0, 0, 0.55], [4.2, -2.55, 0.95], [4.2, -2.55, -0.95], [1, 1, 1], 0, 0, 1, 1);
    scene.godRays.push({
      mesh: ray.build(gl),
      matrix: matAt([wx - ww * 0.46, QUAY_Y + 2.75, wz - 1.3 + i * 1.25], [0, 0.08, 0]),
      color: [1.0, 0.93, 0.72],
      intensity: 0.22,
    });
  }

  // =========================================================================
  // 2. Waiting Room (候船室) — X [-1.2, +2.6], Z [-8.8, -5.2]
  //    Floor-to-ceiling crystal-clear glass walls on +Z, +X, and front-left!
  // =========================================================================
  const rx = 0.7, rz = -7.0, rw = 3.8, rd = 3.6, rh = 2.68;
  const rShell = new MeshBuilder();
  const creamWall = hexToRgb('#f0ece0');
  const frameCol = hexToRgb('#4a6e82');
  // Base plinth & warm wood-tone floor
  rShell.addBox(rx, QUAY_Y + 0.06, rz, rw, 0.12, rd, hexToRgb('#d8ddd9'));
  // Solid back wall (-Z)
  rShell.addBox(rx, QUAY_Y + rh * 0.5, rz - rd * 0.5 + 0.08, rw, rh, 0.16, creamWall);
  // Half solid West wall (-X) with upper glass window band
  rShell.addBox(rx - rw * 0.5 + 0.08, QUAY_Y + 0.52, rz, 0.16, 1.04, rd, creamWall);
  // Slender steel corner & mullion posts for floor-to-ceiling glass walls (+Z, +X)
  const postXs = [rx - rw * 0.5 + 0.08, rx - 0.65, rx + 0.65, rx + rw * 0.5 - 0.08];
  postXs.forEach((px) => rShell.addBox(px, QUAY_Y + rh * 0.5, rz + rd * 0.5 - 0.06, 0.09, rh, 0.09, frameCol));
  const postZs = [rz - rd * 0.5 + 0.08, rz, rz + rd * 0.5 - 0.06];
  postZs.forEach((pz) => rShell.addBox(rx + rw * 0.5 - 0.06, QUAY_Y + rh * 0.5, pz, 0.09, rh, 0.09, frameCol));
  // Top transom frame rails
  rShell.addBox(rx, QUAY_Y + rh - 0.08, rz + rd * 0.5 - 0.06, rw, 0.16, 0.12, frameCol);
  rShell.addBox(rx + rw * 0.5 - 0.06, QUAY_Y + rh - 0.08, rz, 0.12, 0.16, rd, frameCol);
  rShell.addBox(rx - rw * 0.5 + 0.08, QUAY_Y + rh - 0.08, rz, 0.12, 0.16, rd, frameCol);
  // Low knee-kick rail along glass bottom
  rShell.addBox(rx + 0.35, QUAY_Y + 0.18, rz + rd * 0.5 - 0.06, rw - 0.7, 0.14, 0.1, frameCol);
  rShell.addBox(rx + rw * 0.5 - 0.06, QUAY_Y + 0.18, rz, 0.1, 0.14, rd, frameCol);
  // Interior ceiling slab
  rShell.addBox(rx, QUAY_Y + rh - 0.04, rz, rw - 0.1, 0.08, rd - 0.1, hexToRgb('#edf0ea'));
  scene.opaqueItems.push({ mesh: rShell.build(gl), tex: textures.white, wetness: 0.2, doubleSided: true, outlineWidth: 0.014, castShadow: true });

  // Waiting room charming blue tiled gable roof!
  const rRoof = new MeshBuilder();
  rRoof.addGableRoof(rx, QUAY_Y + rh, rz, rw, rd, 0.95, 0.38, 0.08, [1, 1, 1], frameCol);
  scene.opaqueItems.push({ mesh: rRoof.build(gl), tex: textures.roofBlue, wetness: 0.44, outlineWidth: 0.016, castShadow: true });
  scene.dripPoints.push([rx - 1.1, QUAY_Y + rh - 0.06, rz + rd * 0.5 + 0.36]);
  scene.dripPoints.push([rx + 1.2, QUAY_Y + rh - 0.06, rz + rd * 0.5 + 0.36]);

  // Floor-to-ceiling crystal-clear glass walls (+Z, +X, upper -X)
  const rGlass = new MeshBuilder();
  rGlass.addBox(rx + 0.65, QUAY_Y + 1.38, rz + rd * 0.5 - 0.06, rw * 0.66, 2.32, 0.03, [1, 1, 1]);
  rGlass.addBox(rx + rw * 0.5 - 0.06, QUAY_Y + 1.38, rz, 0.03, 2.32, rd - 0.14, [1, 1, 1]);
  rGlass.addBox(rx - rw * 0.5 + 0.08, QUAY_Y + 1.82, rz, 0.03, 1.56, rd - 0.14, [1, 1, 1]);
  scene.glassItems.push({ mesh: rGlass.build(gl), tint: [0.84, 0.95, 0.97], opacity: 0.10, droplets: 0.10 });

  // --- Waiting Room Interior Details! ---
  const rInt = new MeshBuilder();
  const woodCol = hexToRgb('#bc8f62');
  const ironLeg = hexToRgb('#3d5463');
  // Two wooden slat benches
  const addBench = (bx, bz) => {
    rInt.addBox(bx, QUAY_Y + 0.50, bz, 1.85, 0.06, 0.48, woodCol);
    rInt.addBox(bx, QUAY_Y + 0.84, bz - 0.22, 1.85, 0.36, 0.05, woodCol);
    rInt.addBox(bx - 0.78, QUAY_Y + 0.31, bz, 0.06, 0.42, 0.42, ironLeg);
    rInt.addBox(bx + 0.78, QUAY_Y + 0.31, bz, 0.06, 0.42, 0.42, ironLeg);
  };
  addBench(rx + 0.45, rz - 1.05);
  addBench(rx + 0.65, rz + 0.65);

  // Corner shelf/side table + vintage tabletop radio + electric hot water kettle!
  rInt.addBox(rx - 1.25, QUAY_Y + 0.46, rz - 1.25, 0.92, 0.76, 0.52, hexToRgb('#9d7752'));
  // Vintage radio with chrome antenna
  rInt.addBox(rx - 1.38, QUAY_Y + 0.98, rz - 1.24, 0.38, 0.24, 0.20, hexToRgb('#80543e'));
  rInt.addBox(rx - 1.44, QUAY_Y + 0.98, rz - 1.13, 0.18, 0.16, 0.03, hexToRgb('#d8ccb2'));
  rInt.addBox(rx - 1.27, QUAY_Y + 1.01, rz - 1.13, 0.11, 0.07, 0.03, hexToRgb('#96e2c8'));
  rInt.addBeam([rx - 1.23, QUAY_Y + 1.1, rz - 1.28], [rx - 1.10, QUAY_Y + 1.48, rz - 1.28], 0.008, hexToRgb('#bac6cc'));
  // Hot water kettle (electric thermos pot)
  rInt.addCylinder(rx - 0.98, QUAY_Y + 1.01, rz - 1.22, 0.10, 0.12, 0.30, 10, hexToRgb('#eef3f1'));
  rInt.addCylinder(rx - 0.98, QUAY_Y + 1.18, rz - 1.22, 0.10, 0.10, 0.05, 10, hexToRgb('#466070'));
  // Corner ceramic pot & trailing lush pothos (绿萝) leaves!
  const px = rx + 1.45, pz = rz - 1.35;
  rInt.addCylinder(px, QUAY_Y + 0.34, pz, 0.22, 0.16, 0.44, 10, hexToRgb('#c87654'));
  const leafC = hexToRgb('#59a970');
  const leafC2 = hexToRgb('#78c784');
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const rad = 0.16 + (i % 3) * 0.11;
    const ly = QUAY_Y + 0.62 + (i % 2) * 0.14 - (i > 7 ? 0.26 : 0);
    rInt.addSphere(px + Math.cos(a) * rad, ly, pz + Math.sin(a) * rad, 0.12, 0.06, 0.09, i % 2 ? leafC : leafC2, 7, 5);
  }
  scene.opaqueItems.push({ mesh: rInt.build(gl), tex: textures.white, wetness: 0.12, outlineWidth: 0.011, castShadow: true });

  // Faded ferry timetable on waiting room back wall!
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 1.35, 1.02, [1, 1, 1], false),
    tex: textures.timetable,
    matrix: matAt([rx + 0.15, QUAY_Y + 1.62, rz - rd * 0.5 + 0.18]),
    wetness: 0.02,
    outlineWidth: 0.008,
  });
  // Slightly tilted round wall clock! (Z rotation = 0.16 rad!)
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 0.48, 0.48, [1, 1, 1], false),
    tex: textures.clock,
    matrix: matAt([rx + 1.25, QUAY_Y + 2.02, rz - rd * 0.5 + 0.19], [0, 0, 0.18]),
    wetness: 0.05,
    noOutline: true,
  });

  // =========================================================================
  // 3. Dockside Street-Corner Props
  // =========================================================================
  // 3a. Vending machine (SEA DRINK) with rusted rain hood & glowing lightbox!
  const vx = -1.92, vz = -6.0;
  const vm = new MeshBuilder();
  vm.addBox(vx, QUAY_Y + 0.96, vz, 0.96, 1.92, 0.68, hexToRgb('#d8e6e8'));
  // Rusted rain hood overhang
  vm.addBox(vx, QUAY_Y + 1.98, vz + 0.12, 1.04, 0.09, 0.92, hexToRgb('#9d684f'));
  scene.opaqueItems.push({ mesh: vm.build(gl), tex: textures.white, wetness: 0.36, outlineWidth: 0.013, castShadow: true });
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 0.90, 1.82, [1, 1, 1], false),
    tex: textures.vending,
    matrix: matAt([vx, QUAY_Y + 0.96, vz + 0.35]),
    emissive: 0.42,
    emissiveColor: [1.0, 0.98, 0.94],
    noOutline: true,
  });

  // 3b. Wet stacked fish crates & blue baskets outside warehouse
  const extCrates = new MeshBuilder();
  const addExtCrate = (cx, cy, cz, col, ry = 0) => {
    const cm = new MeshBuilder();
    cm.addBox(0, 0.16, 0, 0.62, 0.32, 0.42, col);
    cm.addBox(0, 0.30, 0, 0.66, 0.05, 0.46, col);
    scene.opaqueItems.push({
      mesh: cm.build(gl),
      tex: textures.white,
      matrix: matAt([cx, cy, cz], [0, ry, 0]),
      wetness: 0.56,
      outlineWidth: 0.012,
      castShadow: true,
    });
  };
  addExtCrate(-7.9, QUAY_Y, -3.75, foamWhite, 0.12);
  addExtCrate(-7.9, QUAY_Y + 0.32, -3.75, crateBlue, -0.06);
  addExtCrate(-7.2, QUAY_Y, -3.65, crateBlue, 0.25);
  addExtCrate(-7.2, QUAY_Y + 0.32, -3.65, foamWhite, 0.15);
  addExtCrate(-7.2, QUAY_Y + 0.64, -3.65, foamWhite, 0.04);
  addExtCrate(-6.5, QUAY_Y, -3.82, foamWhite, -0.18);

  // 3c. Long-handled landing net & blue/yellow water buckets leaning against warehouse wall
  const tools = new MeshBuilder();
  tools.addBeam([-3.15, QUAY_Y + 0.02, -3.72], [-2.75, QUAY_Y + 1.85, -4.32], 0.022, hexToRgb('#8a7258'));
  tools.addTorus(-2.72, QUAY_Y + 1.98, -4.34, 0.24, 0.02, 12, 6, hexToRgb('#4e6e7d'), { axis: 'z' });
  tools.addCylinder(-3.25, QUAY_Y + 0.18, -3.85, 0.17, 0.13, 0.34, 10, hexToRgb('#4694b4'));
  tools.addCylinder(-3.65, QUAY_Y + 0.16, -3.95, 0.16, 0.12, 0.30, 10, hexToRgb('#e5bf48'));
  scene.opaqueItems.push({ mesh: tools.build(gl), tex: textures.white, wetness: 0.45, outlineWidth: 0.011, castShadow: true });

  // 3d. Rusty hand-crank winch & small cargo derrick boom at inner corner (-2.05, QUAY_Y, -3.85)
  const winch = new MeshBuilder();
  const rust = hexToRgb('#875640');
  const ironCol = hexToRgb('#4b5d69');
  winch.addBox(-2.05, QUAY_Y + 0.24, -3.85, 0.65, 0.48, 0.56, ironCol);
  winch.addCylinder(-2.05, QUAY_Y + 0.42, -3.85, 0.14, 0.14, 0.72, 10, rust, { axis: 'x' });
  winch.addCylinder(-2.05, QUAY_Y + 0.42, -3.85, 0.22, 0.22, 0.05, 10, ironCol, { axis: 'x' });
  // Vertical mast & angled boom overhanging quay
  winch.addCylinder(-1.82, QUAY_Y + 1.55, -3.85, 0.09, 0.11, 3.05, 10, rust);
  winch.addBeam([-1.82, QUAY_Y + 1.25, -3.85], [-0.45, QUAY_Y + 2.85, -2.55], 0.075, rust);
  // Cable & hook
  winch.addBeam([-1.82, QUAY_Y + 3.02, -3.85], [-0.45, QUAY_Y + 2.85, -2.55], 0.016, ironCol);
  winch.addBeam([-0.45, QUAY_Y + 2.85, -2.55], [-0.45, QUAY_Y + 1.45, -2.55], 0.016, ironCol);
  winch.addTorus(-0.45, QUAY_Y + 1.38, -2.55, 0.06, 0.018, 8, 5, ironCol, { axis: 'z' });
  scene.opaqueItems.push({ mesh: winch.build(gl), tex: textures.white, wetness: 0.35, outlineWidth: 0.013, castShadow: true });

  // 3e. Iron drying rack draped with perforated fishing net & buoy-beaded rope string (West pier, gust-animated!)
  const rx2 = -8.15, rz2 = 0.65;
  const rackGroupMat = matAt([rx2, QUAY_Y, rz2], [0, Math.PI * 0.5, 0]);
  const rack = new MeshBuilder();
  rack.addBeam([-1.15, 0, 0], [-1.15, 1.95, 0], 0.04, ironCol);
  rack.addBeam([1.15, 0, 0], [1.15, 1.95, 0], 0.04, ironCol);
  rack.addBeam([-1.25, 1.92, 0], [1.25, 1.92, 0], 0.04, ironCol);
  rack.addBeam([-1.15, 0, -0.38], [-1.15, 0, 0.38], 0.04, ironCol);
  rack.addBeam([1.15, 0, -0.38], [1.15, 0, 0.38], 0.04, ironCol);
  scene.opaqueItems.push({ mesh: rack.build(gl), tex: textures.white, matrix: rackGroupMat, wetness: 0.32, outlineWidth: 0.012, castShadow: true });

  const netMesh = new MeshBuilder();
  for (let i = 0; i < 8; i++) {
    const x0 = -1.05 + i * 0.26;
    const x1 = x0 + 0.26;
    const s0 = Math.sin(i * 0.85) * 0.07;
    const s1 = Math.sin((i + 1) * 0.85) * 0.07;
    netMesh.addQuad([x0, -1.25, s0], [x1, -1.25, s1], [x1, 0, 0], [x0, 0, 0], [1, 1, 1], i * 0.4, 0, (i + 1) * 0.4, 1.6);
  }
  const netItem = {
    mesh: netMesh.build(gl),
    tex: textures.fishingNet,
    matrix: matAt([rx2, QUAY_Y + 1.9, rz2], [0, Math.PI * 0.5, 0]),
    doubleSided: true,
    noOutline: true,
    swayAmp: 0.09,
    swayFreq: 2.1,
    castShadow: false,
  };
  scene.opaqueItems.push(netItem);
  scene.swayProps.push({ item: netItem, basePos: [rx2, QUAY_Y + 1.9, rz2], baseYaw: Math.PI * 0.5, kind: 'net', phase: 0.4 });

  // Colorful buoy-beaded rope string strung atop the drying rack
  const buoyRope = new MeshBuilder();
  for (let i = 0; i < 7; i++) {
    buoyRope.addSphere(-0.92 + i * 0.30, -0.05, 0.06, 0.075, 0.06, 0.06, i % 2 === 0 ? hexToRgb('#ec824c') : hexToRgb('#f0d878'), 7, 5);
  }
  scene.opaqueItems.push({
    mesh: buoyRope.build(gl),
    tex: textures.white,
    matrix: matAt([rx2, QUAY_Y + 1.9, rz2], [0, Math.PI * 0.5, 0]),
    outlineWidth: 0.008,
    castShadow: true,
  });

  // 3f. Harbor Warning Signboard (`潮見漁港 / 注意落水`) at (-4.28, QUAY_Y, +6.35)
  const sx = -4.28, sz = 6.35;
  const signMat = matAt([sx, QUAY_Y, sz], [0, 0.42, 0]);
  // Build sign group centered cleanly at origin so rotation aligns posts + plate!
  const sg = new MeshBuilder();
  sg.addCylinder(-0.32, 0.88, 0, 0.03, 0.034, 1.76, 8, ironCol);
  sg.addCylinder(0.32, 0.88, 0, 0.03, 0.034, 1.76, 8, ironCol);
  sg.addBox(0, 1.38, -0.02, 0.94, 1.24, 0.05, hexToRgb('#cad4d4'));
  scene.opaqueItems.push({ mesh: sg.build(gl), tex: textures.white, matrix: signMat, wetness: 0.3, outlineWidth: 0.012, castShadow: true });
  scene.opaqueItems.push({
    mesh: buildPanelMesh(gl, 0.88, 1.18, [1, 1, 1], false),
    tex: textures.sign,
    matrix: matAt([sx + Math.sin(0.42) * 0.015, QUAY_Y + 1.38, sz + Math.cos(0.42) * 0.015], [0, 0.42, 0]),
    wetness: 0.25,
    noOutline: true,
  });

  // 3g. Leaning Windsock & Small Harbor Pennant Flags (gust-animated!)
  const addWindsock = (fx, fz, poleH = 3.1, phase = 0) => {
    const pole = new MeshBuilder();
    pole.addCylinder(fx, QUAY_Y + poleH * 0.5, fz, 0.032, 0.045, poleH, 8, hexToRgb('#c8d4d8'));
    scene.opaqueItems.push({ mesh: pole.build(gl), tex: textures.white, outlineWidth: 0.011, castShadow: true });

    const sock = new MeshBuilder();
    for (let s = 0; s < 4; s++) {
      const x0 = s * 0.24, x1 = (s + 1) * 0.24;
      const r0 = 0.14 - s * 0.02, r1 = 0.14 - (s + 1) * 0.02;
      sock.addCylinder((x0 + x1) * 0.5, 0, 0, r1, r0, 0.24, 10, s % 2 === 0 ? hexToRgb('#e86848') : hexToRgb('#f5f7f3'), { axis: 'x', capTop: false, capBot: false });
    }
    const sItem = {
      mesh: sock.build(gl),
      tex: textures.white,
      matrix: matAt([fx, QUAY_Y + poleH - 0.12, fz]),
      doubleSided: true,
      outlineWidth: 0.01,
      castShadow: true,
    };
    scene.opaqueItems.push(sItem);
    scene.swayProps.push({ item: sItem, basePos: [fx, QUAY_Y + poleH - 0.12, fz], kind: 'windsock', phase });
  };
  addWindsock(4.95, -3.72, 3.25, 0.0);

  const addFlag = (fx, fz, poleH = 2.0, colHex = '#e8963c', phase = 1.1) => {
    const pole = new MeshBuilder();
    pole.addCylinder(fx, QUAY_Y + poleH * 0.5, fz, 0.024, 0.03, poleH, 7, hexToRgb('#4a606f'));
    scene.opaqueItems.push({ mesh: pole.build(gl), tex: textures.white, outlineWidth: 0.01, castShadow: true });
    const flag = new MeshBuilder();
    flag.addTri([0, 0.18, 0], [0, -0.18, 0], [0.72, 0.0, 0], hexToRgb(colHex));
    const fItem = {
      mesh: flag.build(gl),
      tex: textures.white,
      matrix: matAt([fx, QUAY_Y + poleH - 0.2, fz]),
      doubleSided: true,
      outlineWidth: 0.01,
    };
    scene.opaqueItems.push(fItem);
    scene.swayProps.push({ item: fItem, basePos: [fx, QUAY_Y + poleH - 0.2, fz], kind: 'flag', phase });
  };
  addFlag(-3.88, 7.25, 1.85, '#e87846', 0.8);
  addFlag(7.45, -1.65, 2.35, '#46a4b4', 1.7);

  // =========================================================================
  // 4. "Humans Just Left" Storytelling Props (ZERO people!)
  //    - Two brushed silver-gray instrument hard cases side by side
  //    - Transparent umbrella leaning against concrete steps with raindrops & drips!
  // =========================================================================
  const cases = new MeshBuilder();
  const silver = hexToRgb('#d8e2e6');
  const silverTop = hexToRgb('#e4ecee');
  const darkTrim = hexToRgb('#506472');
  // Case 1 (larger guitar/synth hard case)
  const c1x = -5.55, c1z = 2.65;
  cases.addBox(0, 0.10, 0, 1.15, 0.19, 0.46, silver, { topColor: silverTop });
  cases.addBox(0, 0.10, 0, 1.17, 0.025, 0.48, darkTrim); // center aluminum seam
  cases.addBox(0, 0.10, 0.25, 0.18, 0.06, 0.05, darkTrim); // carry handle
  cases.addBox(-0.34, 0.12, 0.238, 0.07, 0.055, 0.03, hexToRgb('#8aa0ac'));
  cases.addBox(0.34, 0.12, 0.238, 0.07, 0.055, 0.03, hexToRgb('#8aa0ac'));
  // Brushed reinforcement ribs on silver lid
  [-0.3, 0, 0.3].forEach((rx) => cases.addBox(rx, 0.20, 0, 0.04, 0.015, 0.42, hexToRgb('#b6c5cc')));
  scene.opaqueItems.push({
    mesh: cases.build(gl),
    tex: textures.white,
    matrix: matAt([c1x, QUAY_Y, c1z], [0, 0.28, 0]),
    wetness: 0.65,
    outlineWidth: 0.011,
    castShadow: true,
  });

  // Case 2 (slightly smaller silver-gray instrument case right beside it!)
  const case2 = new MeshBuilder();
  case2.addBox(0, 0.095, 0, 0.88, 0.18, 0.38, hexToRgb('#dde6ea'), { topColor: silverTop });
  case2.addBox(0, 0.095, 0, 0.90, 0.022, 0.40, darkTrim);
  case2.addBox(0, 0.095, 0.21, 0.15, 0.05, 0.05, darkTrim);
  [[-0.43, -0.18], [0.43, -0.18], [-0.43, 0.18], [0.43, 0.18]].forEach(([bx, bz]) => {
    case2.addBox(bx, 0.095, bz, 0.06, 0.19, 0.06, darkTrim);
  });
  scene.opaqueItems.push({
    mesh: case2.build(gl),
    tex: textures.white,
    matrix: matAt([c1x + 0.22, QUAY_Y, c1z + 0.56], [0, 0.14, 0]),
    wetness: 0.65,
    outlineWidth: 0.011,
    castShadow: true,
  });

  // Transparent plastic umbrella leaning against the concrete steps edge at (-3.92, QUAY_Y, 1.48)
  const umbFrame = new MeshBuilder();
  const umbMat = matAt([-3.92, QUAY_Y + 0.42, 1.48], [0.36, 0.22, -0.32]);
  const umbRibCol = hexToRgb('#eef4f4');
  umbFrame.addCylinder(0, 0.04, 0, 0.013, 0.013, 0.86, 6, umbRibCol);
  umbFrame.addTorus(0.06, -0.40, 0, 0.058, 0.016, 10, 6, hexToRgb('#f0f4f2'), { axis: 'z' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    umbFrame.addTube([[0, 0.44, 0], [Math.cos(a) * 0.28, 0.36, Math.sin(a) * 0.28], [Math.cos(a) * 0.46, 0.16, Math.sin(a) * 0.46]], 0.008, 4, umbRibCol, { steps: 4 });
  }
  scene.opaqueItems.push({ mesh: umbFrame.build(gl), tex: textures.white, matrix: umbMat, outlineWidth: 0.006, castShadow: true });

  const umbCanopy = new MeshBuilder();
  umbCanopy.addSphere(0, 0.16, 0, 0.48, 0.29, 0.48, [1, 1, 1], 16, 8, { half: true });
  scene.glassItems.push({ mesh: umbCanopy.build(gl), matrix: umbMat, tint: [0.90, 0.97, 0.99], opacity: 0.24, droplets: 0.65 });
  scene.dripPoints.push([-3.66, QUAY_Y + 0.56, 1.72]);
  scene.dripPoints.push([-4.18, QUAY_Y + 0.48, 1.28]);
}
