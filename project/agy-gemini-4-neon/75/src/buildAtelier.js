import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh, TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the cutaway Japanese Stargazing Atelier architecture:
 * - Raised tatami floor + polished L-shaped engawa (front & right) + wooden steps + stepping stone + slippers
 * - Cutaway left wall + back wall with Tokonoma (scroll & ikebana) + right plaster wall with circular Moon Window framing the Sacred Ginkgo
 * - Front sliding glass lattice doors (center wide open, side panes reflecting flower stall) + kumiko transom (栏间)
 * - Cutaway tiled roof (front slope removed exposing rafters & beams; back slope with glazed tiles, ridge, eave round tiles & Circular Skylight above Orrery)
 * - Copper rain chain & stone water basin, hanging drying persimmon strings, glass wind chime
 * - Engawa brass telescope on tripod, half-rolled bamboo blind, leaning oil-paper umbrella, basket of chestnuts & pinecones
 * - Projected constellation light layers on the interior ceiling beams & plaster walls
 */
export function buildAtelier(scene, textures) {
  const rng = createRNG(41075);
  const root = new THREE.Group();
  root.name = 'atelierArchitecture';

  const FY = DIORAMA.ATELIER_FLOOR_Y; // 1.35
  const minX = DIORAMA.ATELIER_MIN_X; // -11.2
  const maxX = DIORAMA.ATELIER_MAX_X; // -4.6
  const minZ = DIORAMA.ATELIER_MIN_Z; // -8.4
  const maxZ = DIORAMA.ATELIER_MAX_Z; // -1.2
  const engFrontZ = DIORAMA.ATELIER_ENGAWA_FRONT_Z; // 0.55
  const engRightX = DIORAMA.ATELIER_ENGAWA_RIGHT_X; // -3.15
  const roomW = maxX - minX; // 6.6
  const roomD = maxZ - minZ; // 7.2
  const wallH = 3.2; // top plate at Y = 4.55
  const eaveY = FY + wallH; // 4.55

  // Shared Architectural Materials
  const woodDarkMat = createToonMaterial({
    color: PALETTE.woodDark,
    rimStrength: 0.18,
    orreryBounce: 0.35,
    causticsReceive: 0.25,
  });
  const woodMidMat = createToonMaterial({
    color: PALETTE.woodMid,
    rimStrength: 0.2,
    orreryBounce: 0.45,
  });
  const engawaMat = createToonMaterial({
    map: textures.woodPlank,
    color: 0xf4e3cf,
    specStrength: 0.48,
    specThreshold: 0.89,
    rimStrength: 0.24,
    komorebi: 0.58,
    causticsReceive: 0.42,
  });
  const plasterMat = createToonMaterial({
    color: PALETTE.plasterWhite,
    rimStrength: 0.15,
    orreryBounce: 0.72,
    causticsReceive: 0.22,
  });
  const tatamiMat = createToonMaterial({
    map: textures.tatami,
    rimStrength: 0.14,
    komorebi: 0.45,
    orreryBounce: 0.88,
  });
  const roofTileMat = createToonMaterial({
    color: PALETTE.roofTile,
    specStrength: 0.34,
    specThreshold: 0.9,
    rimStrength: 0.28,
  });
  const roofRidgeMat = createToonMaterial({
    color: PALETTE.roofTileLight,
    specStrength: 0.38,
    rimStrength: 0.32,
  });
  const shojiMat = createToonMaterial({
    color: PALETTE.washiPaper,
    emissive: 0xffd58f,
    emissiveIntensity: 0.28,
    translucency: 0.6,
    rimStrength: 0.15,
    side: THREE.DoubleSide,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.12,
    reflectivity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const brassMat = createToonMaterial({
    color: PALETTE.brassGold,
    specStrength: 0.72,
    specThreshold: 0.86,
    rimStrength: 0.38,
  });

  // 1. Raised Wooden Platform Subframe & Tatami Floor
  const platformW = engRightX - minX + 0.1; // 8.15
  const platformD = engFrontZ - minZ + 0.1; // 9.05
  const platformBase = createToonMesh(
    new THREE.BoxGeometry(platformW - 0.08, 0.2, platformD - 0.08),
    woodDarkMat,
    { name: 'atelierSubfloor', outline: 0.014 }
  );
  platformBase.position.set(minX + platformW / 2 - 0.05, FY - 0.14, minZ + platformD / 2 - 0.05);
  root.add(platformBase);

  // Polished L-shaped Engawa deck (Front strip + Right strip)
  const frontEngD = engFrontZ - maxZ; // 1.75
  const frontEng = createToonMesh(
    new THREE.BoxGeometry(platformW, 0.08, frontEngD),
    engawaMat,
    { name: 'engawaFront', outline: 0.012 }
  );
  frontEng.position.set(minX + platformW / 2 - 0.05, FY + 0.02, maxZ + frontEngD / 2);
  root.add(frontEng);

  const rightEngW = engRightX - maxX; // 1.45
  const rightEng = createToonMesh(
    new THREE.BoxGeometry(rightEngW, 0.08, roomD),
    engawaMat,
    { name: 'engawaRight', outline: 0.012 }
  );
  rightEng.position.set(maxX + rightEngW / 2, FY + 0.02, minZ + roomD / 2);
  root.add(rightEng);

  // Tatami mats laid cleanly inside the Atelier room (3x2 grid of alternating mats)
  const matW = roomW / 3;
  const matD = roomD / 2;
  for (let gx = 0; gx < 3; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      const matMesh = createToonMesh(
        new THREE.BoxGeometry(matW - 0.03, 0.08, matD - 0.03),
        tatamiMat,
        { name: `tatami_${gx}_${gz}`, castShadow: false, receiveShadow: true }
      );
      matMesh.position.set(minX + (gx + 0.5) * matW, FY + 0.04, minZ + (gz + 0.5) * matD);
      if ((gx + gz) % 2 === 1) matMesh.rotation.y = Math.PI / 2;
      if ((gx + gz) % 2 === 1) matMesh.scale.set(matD / matW, 1, matW / matD);
      root.add(matMesh);
    }
  }

  // Front wooden steps descending from Engawa to Courtyard + Stepping Stone + Slippers
  const stepsX = -7.8;
  for (let s = 0; s < 3; s++) {
    const stepY = FY - 0.32 * (s + 1);
    const stepZ = engFrontZ + 0.16 + s * 0.34;
    const step = createToonMesh(
      new THREE.BoxGeometry(1.75, 0.12, 0.36),
      engawaMat,
      { name: `engawaStep_${s}`, outline: 0.012 }
    );
    step.position.set(stepsX, stepY, stepZ);
    root.add(step);
  }
  // Side stringers for steps
  for (const side of [-0.76, 0.76]) {
    const str = createToonMesh(new THREE.BoxGeometry(0.1, 1.25, 0.2), woodDarkMat, { outline: 0.01 });
    str.position.set(stepsX + side, FY * 0.45, engFrontZ + 0.52);
    str.rotation.x = -0.78;
    root.add(str);
  }

  // Broad flat stepping stone (踏脚石) at bottom of stairs
  const stepStoneMat = createToonMaterial({ color: PALETTE.stoneLight, rimStrength: 0.18, komorebi: 0.5 });
  const steppingStone = createToonMesh(
    new THREE.CylinderGeometry(0.68, 0.76, 0.16, 10),
    stepStoneMat,
    { name: 'engawaSteppingStone', outline: 0.014 }
  );
  steppingStone.position.set(stepsX, 0.09, engFrontZ + 1.38);
  steppingStone.scale.set(1.22, 1, 0.78);
  root.add(steppingStone);

  // Pair of neatly left Japanese house slippers (拖鞋) on the stepping stone — sign of owner who just stepped away!
  const slipperMat = createToonMaterial({ color: 0x3b4d6b, rimStrength: 0.22 });
  const slipperSoleMat = createToonMaterial({ color: 0xc9b485, rimStrength: 0.15 });
  for (const [ox, rz] of [[-0.14, 0.08], [0.15, -0.05]]) {
    const sg = new THREE.Group();
    const sole = createToonMesh(new THREE.CapsuleGeometry(0.08, 0.16, 4, 8), slipperSoleMat, { outline: 0.008 });
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1, 1, 0.28);
    sg.add(sole);
    const strap = createToonMesh(new THREE.TorusGeometry(0.068, 0.024, 6, 10, Math.PI), slipperMat, { outline: 0.008 });
    strap.position.set(0, 0.02, -0.02);
    sg.add(strap);
    sg.position.set(stepsX + ox, 0.2, engFrontZ + 1.34);
    sg.rotation.y = rz;
    root.add(sg);
  }

  // 2. Structural Timber Columns & Beams
  const postGeo = new THREE.BoxGeometry(0.18, wallH, 0.18);
  const postPositions = [
    [minX + 0.1, minZ + 0.1],
    [-7.8, minZ + 0.1],
    [maxX - 0.1, minZ + 0.1],
    [maxX - 0.1, -4.8],
    [maxX - 0.1, maxZ - 0.1],
    [minX + 0.1, maxZ - 0.1],
    // Outer Engawa veranda corner posts
    [engRightX - 0.12, engFrontZ - 0.12],
    [engRightX - 0.12, -4.4],
    [engRightX - 0.12, minZ + 0.15],
    [minX + 0.15, engFrontZ - 0.12],
  ];
  for (const [px, pz] of postPositions) {
    const p = createToonMesh(postGeo, woodDarkMat, { outline: 0.014 });
    p.position.set(px, FY + wallH / 2, pz);
    root.add(p);
  }

  // Cutaway left wall low wainscot rail so interior is wide open from left/front-left while reading clearly as a cutaway house
  const leftCutSill = createToonMesh(
    new THREE.BoxGeometry(0.16, 0.34, roomD),
    woodMidMat,
    { name: 'leftCutawaySill', outline: 0.014 }
  );
  leftCutSill.position.set(minX + 0.08, FY + 0.21, minZ + roomD / 2);
  root.add(leftCutSill);

  // 3. Back Wall (Z = minZ) with Recessed Tokonoma Alcove (壁龛), Hanging Scroll & Ikebana
  // Left half of back wall (Study wall: wood wainscot + plaster + upper warm shoji band)
  const backLeftW = 3.5;
  const backLeftWall = createToonMesh(
    new THREE.BoxGeometry(backLeftW, wallH, 0.16),
    plasterMat,
    { name: 'backWallStudy', outline: 0.014 }
  );
  backLeftWall.position.set(minX + backLeftW / 2, FY + wallH / 2, minZ + 0.08);
  root.add(backLeftWall);

  // Dark wood wainscot on study back wall
  const wainscot = createToonMesh(
    new THREE.BoxGeometry(backLeftW, 0.9, 0.19),
    woodMidMat,
    { castShadow: false }
  );
  wainscot.position.set(minX + backLeftW / 2, FY + 0.45, minZ + 0.09);
  root.add(wainscot);

  // Right half of back wall: Tokonoma Alcove (X in [-7.65, -4.7])
  const tokoW = 2.95;
  const tokoCX = -6.18;
  const tokoBack = createToonMesh(
    new THREE.BoxGeometry(tokoW, wallH, 0.16),
    plasterMat,
    { name: 'tokonomaBack', outline: 0.014 }
  );
  tokoBack.position.set(tokoCX, FY + wallH / 2, minZ + 0.08);
  root.add(tokoBack);

  // Raised polished wooden tokonoma floor dais (床板)
  const tokoDais = createToonMesh(
    new THREE.BoxGeometry(tokoW - 0.14, 0.18, 0.85),
    engawaMat,
    { name: 'tokonomaDais', outline: 0.012 }
  );
  tokoDais.position.set(tokoCX, FY + 0.13, minZ + 0.5);
  root.add(tokoDais);

  // Tokonoma side pillar (床柱 - natural slightly twisted cedar post!)
  const tokobashira = createToonMesh(
    new THREE.CylinderGeometry(0.085, 0.095, wallH, 10),
    woodMidMat,
    { outline: 0.012 }
  );
  tokobashira.position.set(-7.62, FY + wallH / 2, minZ + 0.88);
  root.add(tokobashira);

  // Hanging Calligraphy Scroll (字画挂轴) in Tokonoma
  const scrollGroup = new THREE.Group();
  scrollGroup.name = 'tokonomaScroll';
  const scrollMesh = createToonMesh(
    new THREE.PlaneGeometry(0.95, 1.95),
    createToonMaterial({ map: textures.scroll, rimStrength: 0.1, orreryBounce: 0.4 }),
    { castShadow: false }
  );
  scrollGroup.add(scrollMesh);
  const rodGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.08, 8);
  rodGeo.rotateZ(Math.PI / 2);
  const topRod = createToonMesh(rodGeo, woodDarkMat, { castShadow: false });
  topRod.position.y = 0.98;
  scrollGroup.add(topRod);
  const botRod = createToonMesh(rodGeo, woodDarkMat, { castShadow: false });
  botRod.position.y = -0.98;
  scrollGroup.add(botRod);
  scrollGroup.position.set(tokoCX - 0.25, FY + 1.88, minZ + 0.22);
  root.add(scrollGroup);

  // Ikebana Arrangement (插花) on Tokonoma dais
  const ikebanaGroup = new THREE.Group();
  const ikeVase = createToonMesh(
    new THREE.CylinderGeometry(0.11, 0.15, 0.26, 12),
    createToonMaterial({ color: 0x394b57, specStrength: 0.4, rimStrength: 0.22 }),
    { outline: 0.012 }
  );
  ikeVase.position.y = 0.13;
  ikebanaGroup.add(ikeVase);
  // Sweeping autumn branch + red maple leaves + yellow chrysanthemum bloom
  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(0.12, 0.56, 0.06),
    new THREE.Vector3(0.32, 0.84, 0.12),
  ]);
  ikebanaGroup.add(createToonMesh(new THREE.TubeGeometry(branchCurve, 10, 0.018, 5, false), woodDarkMat));
  const ikeLeafMat = createToonMaterial({ color: PALETTE.mapleMid, translucency: 0.35 });
  for (const [lx, ly, lz] of [[0.14, 0.58, 0.08], [0.24, 0.72, 0.1], [0.32, 0.85, 0.13], [-0.08, 0.44, 0.06]]) {
    const lf = createToonMesh(new THREE.DodecahedronGeometry(0.085, 0), ikeLeafMat, { outline: 0.008 });
    lf.position.set(lx, ly, lz);
    lf.scale.set(1.2, 0.45, 1.0);
    ikebanaGroup.add(lf);
  }
  const ikeFlower = createToonMesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    createToonMaterial({ color: 0xf7cf47, rimStrength: 0.25 }),
    { outline: 0.008 }
  );
  ikeFlower.position.set(-0.04, 0.36, 0.06);
  ikebanaGroup.add(ikeFlower);
  ikebanaGroup.position.set(tokoCX + 0.62, FY + 0.22, minZ + 0.52);
  root.add(ikebanaGroup);

  // 4. Right Plaster Wall (X = maxX) with Circular Moon Window (圆窗) directly framing Sacred Ginkgo!
  const rightWallShape = new THREE.Shape();
  rightWallShape.moveTo(0, 0);
  rightWallShape.lineTo(roomD, 0);
  rightWallShape.lineTo(roomD, wallH);
  rightWallShape.lineTo(0, wallH);
  rightWallShape.closePath();

  // Circular window hole centered at local u = 3.2 (world Z = minZ + 3.2 = -5.2 -> faces Sacred Ginkgo at Z = -5.6!)
  const winHole = new THREE.Path();
  const winLocalU = 3.2;
  const winLocalV = 1.65;
  const winR = 0.94;
  winHole.absarc(winLocalU, winLocalV, winR, 0, Math.PI * 2, true);
  rightWallShape.holes.push(winHole);

  const rightWallGeo = new THREE.ExtrudeGeometry(rightWallShape, {
    depth: 0.16,
    bevelEnabled: false,
    curveSegments: 28,
  });
  // Rotate so shape X runs along +Z (from minZ to maxZ), shape Y runs along +Y, depth along +X
  rightWallGeo.rotateY(-Math.PI / 2);
  const rightWall = createToonMesh(rightWallGeo, plasterMat, {
    name: 'rightMoonWindowWall',
    outline: 0.012,
  });
  rightWall.position.set(maxX, FY, minZ);
  root.add(rightWall);

  // Circular dark-wood frame & slender bamboo mullions for the Moon Window
  const winRing = createToonMesh(
    new THREE.TorusGeometry(winR, 0.065, 10, 32),
    woodDarkMat,
    { name: 'moonWindowFrame', outline: 0.012 }
  );
  winRing.rotation.y = Math.PI / 2;
  winRing.position.set(maxX - 0.08, FY + winLocalV, minZ + winLocalU);
  root.add(winRing);

  // Delicate Japanese bamboo lattice bars inside the circular window
  const bambooBarMat = createToonMaterial({ color: 0xb78c52, rimStrength: 0.22 });
  for (const oz of [-0.46, 0, 0.46]) {
    const h = Math.sqrt(Math.max(0.05, winR * winR - oz * oz)) * 2;
    const bar = createToonMesh(new THREE.CylinderGeometry(0.016, 0.016, h, 6), bambooBarMat, { castShadow: false });
    bar.position.set(maxX - 0.08, FY + winLocalV, minZ + winLocalU + oz);
    root.add(bar);
  }
  for (const oy of [-0.36, 0.36]) {
    const w = Math.sqrt(Math.max(0.05, winR * winR - oy * oy)) * 2;
    const bar = createToonMesh(new THREE.CylinderGeometry(0.016, 0.016, w, 6), bambooBarMat, { castShadow: false });
    bar.rotation.x = Math.PI / 2;
    bar.position.set(maxX - 0.08, FY + winLocalV + oy, minZ + winLocalU);
    root.add(bar);
  }

  // 5. Front Sliding Glass Lattice Doors (格子玻璃拉门) + Transom Kumiko Lattice (栏间)
  const doorH = 2.32;
  const transomY = FY + doorH + 0.06;
  // Lintels & transom beam across front wall (Z = maxZ)
  const lintel = createToonMesh(new THREE.BoxGeometry(roomW, 0.14, 0.18), woodDarkMat, { outline: 0.012 });
  lintel.position.set((minX + maxX) / 2, transomY, maxZ);
  root.add(lintel);

  const topPlateFront = createToonMesh(new THREE.BoxGeometry(roomW + 1.6, 0.16, 0.18), woodDarkMat, { outline: 0.012 });
  topPlateFront.position.set(minX + (roomW + 1.55) / 2, eaveY - 0.08, maxZ);
  root.add(topPlateFront);

  // Kumiko transom fine vertical & horizontal lattice (细格栏间)
  const transomH = eaveY - 0.14 - (transomY + 0.07);
  const transomWashi = createToonMesh(
    new THREE.PlaneGeometry(roomW - 0.2, transomH),
    shojiMat,
    { castShadow: false, receiveShadow: false }
  );
  transomWashi.position.set((minX + maxX) / 2, transomY + 0.07 + transomH / 2, maxZ);
  root.add(transomWashi);

  const barVGeo = new THREE.BoxGeometry(0.032, transomH, 0.06);
  for (let x = minX + 0.35; x <= maxX - 0.3; x += 0.28) {
    const b = createToonMesh(barVGeo, woodDarkMat, { castShadow: false });
    b.position.set(x, transomY + 0.07 + transomH / 2, maxZ);
    root.add(b);
  }
  const barHTrans = createToonMesh(new THREE.BoxGeometry(roomW - 0.2, 0.035, 0.065), woodDarkMat, { castShadow: false });
  barHTrans.position.set((minX + maxX) / 2, transomY + 0.07 + transomH * 0.5, maxZ);
  root.add(barHTrans);

  // Sliding Glass Lattice Door panels: center wide open (X in [-9.45, -6.25]), panels slid cleanly to left & right!
  const buildSlidingDoor = (cx, cz) => {
    const dg = new THREE.Group();
    const dw = 1.56;
    const dh = doorH;
    // Outer frame rails
    const railSide = new THREE.BoxGeometry(0.08, dh, 0.07);
    const leftR = createToonMesh(railSide, woodMidMat, { outline: 0.008 });
    leftR.position.set(-dw / 2 + 0.04, dh / 2, 0);
    dg.add(leftR);
    const rightR = createToonMesh(railSide, woodMidMat, { outline: 0.008 });
    rightR.position.set(dw / 2 - 0.04, dh / 2, 0);
    dg.add(rightR);
    const botPanel = createToonMesh(new THREE.BoxGeometry(dw, 0.55, 0.065), woodMidMat, { outline: 0.008 });
    botPanel.position.set(0, 0.275, 0);
    dg.add(botPanel);
    const topRail = createToonMesh(new THREE.BoxGeometry(dw, 0.09, 0.07), woodMidMat);
    topRail.position.set(0, dh - 0.045, 0);
    dg.add(topRail);

    // Glass pane
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.16, dh - 0.64), glassMat);
    glass.position.set(0, 0.55 + (dh - 0.64) / 2, 0);
    dg.add(glass);

    // Lattice mullions (kumiko grid)
    for (const gx of [-0.36, 0, 0.36]) {
      const m = createToonMesh(new THREE.BoxGeometry(0.028, dh - 0.64, 0.055), woodDarkMat, { castShadow: false });
      m.position.set(gx, 0.55 + (dh - 0.64) / 2, 0);
      dg.add(m);
    }
    for (let gy = 0.88; gy < dh - 0.15; gy += 0.35) {
      const m = createToonMesh(new THREE.BoxGeometry(dw - 0.14, 0.028, 0.055), woodDarkMat, { castShadow: false });
      m.position.set(0, gy, 0);
      dg.add(m);
    }
    dg.position.set(cx, FY + 0.04, cz);
    return dg;
  };

  // Left slid-open glass door + Right double glass doors right behind the Flower Stall (leaving wide open central doorway!)
  root.add(buildSlidingDoor(-10.25, maxZ + 0.03));
  root.add(buildSlidingDoor(-5.38, maxZ + 0.03));
  root.add(buildSlidingDoor(-5.78, maxZ - 0.05));

  // 6. Ceiling Framing, Dark Wooden Beams (梁架) & Cutaway Tiled Roof with Circular Skylight (圆形天窗)
  const roofGroup = new THREE.Group();
  roofGroup.name = 'atelierRoof';
  const ridgeZ = -4.55;
  const ridgeY = 6.28;
  const roofMinX = minX - 0.45;
  const roofMaxX = engRightX + 0.58;
  const roofSpanX = roofMaxX - roofMinX; // 9.08
  const roofCX = (roofMinX + roofMaxX) / 2;

  // Exposed dark timber tie beams & purlins spanning the entire studio (clearly visible through cutaway front roof!)
  for (let bx = minX + 0.2; bx <= maxX; bx += 1.62) {
    const tieBeam = createToonMesh(new THREE.BoxGeometry(0.16, 0.2, roomD + 1.8), woodDarkMat, { outline: 0.012 });
    tieBeam.position.set(bx, eaveY - 0.05, minZ + (roomD + 1.6) / 2);
    roofGroup.add(tieBeam);

    // King post rising to ridge
    const kp = createToonMesh(new THREE.BoxGeometry(0.14, ridgeY - eaveY, 0.14), woodDarkMat);
    kp.position.set(bx, (eaveY + ridgeY) / 2, ridgeZ);
    roofGroup.add(kp);

    // Cutaway front rafters (exposed wooden ribs sloping down to the front veranda eave!)
    const frontRun = (engFrontZ + 0.45) - ridgeZ;
    const frontRise = ridgeY - (eaveY - 0.22);
    const frontLen = Math.hypot(frontRun, frontRise);
    const frontAng = Math.atan2(frontRise, frontRun);
    const rafter = createToonMesh(new THREE.BoxGeometry(0.11, 0.12, frontLen), woodMidMat, { outline: 0.01 });
    rafter.position.set(bx, (ridgeY + eaveY - 0.22) / 2, (ridgeZ + engFrontZ + 0.45) / 2);
    rafter.rotation.x = frontAng;
    roofGroup.add(rafter);
  }

  // Sleek front eave tiled skirt positioned forward over outer veranda edge — leaves studio interior wide open from Panorama!
  const frontSkirtD = 0.86;
  const frontSkirtAngle = 0.34;
  const frontSkirt = createToonMesh(
    new THREE.BoxGeometry(roofSpanX, 0.15, frontSkirtD),
    roofTileMat,
    { name: 'frontEaveSkirt', outline: 0.018 }
  );
  frontSkirt.position.set(roofCX, eaveY - 0.14, engFrontZ + 0.24);
  frontSkirt.rotation.x = frontSkirtAngle;
  roofGroup.add(frontSkirt);
  // Glazed dark fascia lip along front skirt
  const frontFascia = createToonMesh(new THREE.BoxGeometry(roofSpanX + 0.06, 0.14, 0.12), roofRidgeMat, { outline: 0.012 });
  frontFascia.position.set(roofCX, eaveY - 0.28, engFrontZ + 0.64);
  roofGroup.add(frontFascia);

  // Intact Rear Roof Slope (with Circular Skylight cutout directly above the Orrery!)
  const backRun = ridgeZ - (minZ - 0.72); // 4.57
  const backRise = ridgeY - (eaveY - 0.18); // 1.91
  const backSlopeLen = Math.hypot(backRun, backRise);
  const backSlopeAngle = Math.atan2(backRise, backRun);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(0, 0);
  roofShape.lineTo(roofSpanX, 0);
  roofShape.lineTo(roofSpanX, backSlopeLen);
  roofShape.lineTo(0, backSlopeLen);
  roofShape.closePath();

  // Circular skylight hole centered directly above Orrery X = -7.6 -> local X = -7.6 - roofMinX
  // Local Z runs from 0 (at ridgeZ = -4.55) to -backSlopeLen (at back eave Z = -9.12)
  const skyLocalX = DIORAMA.ORRERY_POS.x - roofMinX;
  const skyLocalY = backSlopeLen * 0.28;
  const skyHoleR = 0.96;
  const skylightHole = new THREE.Path();
  skylightHole.absarc(skyLocalX, skyLocalY, skyHoleR, 0, Math.PI * 2, true);
  roofShape.holes.push(skylightHole);

  const backRoofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.18,
    bevelEnabled: false,
    curveSegments: 28,
  });
  // Lay flat along X-Z (0 to -backSlopeLen), anchor at ridge, tilt downward toward back eave (-backSlopeAngle)
  backRoofGeo.rotateX(-Math.PI / 2);
  const backRoofHolder = new THREE.Group();
  backRoofHolder.position.set(roofMinX, ridgeY - 0.02, ridgeZ);
  backRoofHolder.rotation.x = -backSlopeAngle;
  const backRoofMesh = createToonMesh(backRoofGeo, roofTileMat, {
    name: 'backRoofSlope',
    outline: 0.018,
  });
  backRoofHolder.add(backRoofMesh);

  // Raised circular skylight wooden/brass rim + glass ring
  const skyFrame = createToonMesh(
    new THREE.TorusGeometry(skyHoleR, 0.08, 10, 28),
    woodDarkMat,
    { name: 'circularSkylightFrame', outline: 0.014 }
  );
  skyFrame.rotation.x = Math.PI / 2;
  skyFrame.position.set(skyLocalX, 0.18, -skyLocalY);
  backRoofHolder.add(skyFrame);

  const skyBrassRim = createToonMesh(
    new THREE.TorusGeometry(skyHoleR - 0.06, 0.03, 8, 28),
    brassMat
  );
  skyBrassRim.rotation.x = Math.PI / 2;
  skyBrassRim.position.set(skyLocalX, 0.21, -skyLocalY);
  backRoofHolder.add(skyBrassRim);

  // Kawara corrugated tile ribs along the intact back roof slope + round eave tiles (瓦当)
  const ribGeo = new THREE.CylinderGeometry(0.055, 0.055, backSlopeLen, 6);
  ribGeo.rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.04, 8);
  capGeo.rotateX(Math.PI / 2);
  const tileRibCount = Math.floor(roofSpanX / 0.28);
  const ribInst = new THREE.InstancedMesh(ribGeo, roofRidgeMat, tileRibCount);
  const capInst = new THREE.InstancedMesh(capGeo, roofRidgeMat, tileRibCount * 2);
  const dummy = new THREE.Object3D();
  let capIdx = 0;
  for (let i = 0; i < tileRibCount; i++) {
    const tx = 0.16 + i * 0.28;
    // Shorten or skip ribs passing directly over the circular skylight!
    const distSky = Math.abs(tx - skyLocalX);
    if (distSky < skyHoleR - 0.06) {
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.position.set(tx, 0.2, -backSlopeLen / 2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
    }
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);

    // Round eave tiles (瓦当) along back eave
    dummy.position.set(tx, 0.17, -0.02);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    capInst.setMatrixAt(capIdx++, dummy.matrix);

    // Also add round eave tiles along front eave skirt
    dummy.position.set(tx, 0.17, -backSlopeLen + 0.02);
    dummy.scale.set(0.85, 0.85, 0.85);
    dummy.updateMatrix();
    capInst.setMatrixAt(capIdx++, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  backRoofHolder.add(ribInst);
  backRoofHolder.add(capInst);

  // Ornamental tiled Roof Ridge (大棟) + Onigawara end caps (鬼瓦)
  const ridgeBeam = createToonMesh(
    new THREE.BoxGeometry(roofSpanX + 0.18, 0.26, 0.3),
    roofRidgeMat,
    { name: 'roofRidge', outline: 0.016 }
  );
  ridgeBeam.position.set(roofCX, ridgeY + 0.12, ridgeZ);
  roofGroup.add(ridgeBeam);

  for (const endX of [roofMinX - 0.08, roofMaxX + 0.08]) {
    const oni = createToonMesh(new THREE.BoxGeometry(0.14, 0.42, 0.36), roofRidgeMat, { outline: 0.014 });
    oni.position.set(endX, ridgeY + 0.22, ridgeZ);
    roofGroup.add(oni);
  }

  // Right gable infill triangle under the back slope
  const gableShape = new THREE.Shape();
  gableShape.moveTo(0, 0);
  gableShape.lineTo(backRun - 0.5, 0);
  gableShape.lineTo(backRun - 0.5, backRise - 0.1);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.16, bevelEnabled: false });
  gableGeo.rotateY(-Math.PI / 2);
  const gableMesh = createToonMesh(gableGeo, plasterMat, { outline: 0.012 });
  gableMesh.position.set(maxX, eaveY - 0.08, minZ);
  roofGroup.add(gableMesh);

  // Fallen autumn leaves resting on roof tiles & eaves
  const roofLeafMat = createToonMaterial({ color: 0xffffff, translucency: 0.3 });
  const roofLeafGeo = new THREE.CircleGeometry(0.14, 6);
  roofLeafGeo.rotateX(-Math.PI / 2);
  const roofLeaves = new THREE.InstancedMesh(roofLeafGeo, roofLeafMat, 42);
  const leafPalette = [PALETTE.mapleDeep, PALETTE.mapleMid, PALETTE.mapleBright, PALETTE.ginkgoGold];
  const lc = new THREE.Color();
  for (let i = 0; i < 42; i++) {
    const onFront = i < 16;
    if (onFront) {
      dummy.position.set(roofMinX + 0.4 + rng() * (roofSpanX - 0.8), eaveY + 0.12 + rng() * 0.24, engFrontZ - 0.55 + rng() * 1.0);
      dummy.rotation.set(frontSkirtAngle, rng() * Math.PI * 2, 0);
    } else {
      const lx = roofMinX + 0.4 + rng() * (roofSpanX - 0.8);
      const frac = rng();
      const lz = minZ - 0.4 + frac * (ridgeZ - (minZ - 0.4));
      const ly = eaveY + frac * (ridgeY - eaveY) + 0.1;
      if (Math.hypot(lx - DIORAMA.ORRERY_POS.x, lz - (DIORAMA.ORRERY_POS.z - 0.4)) < 1.15) continue;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(-backSlopeAngle, rng() * Math.PI * 2, 0);
    }
    dummy.scale.setScalar(0.75 + rng() * 0.7);
    dummy.updateMatrix();
    roofLeaves.setMatrixAt(i, dummy.matrix);
    lc.setHex(leafPalette[Math.floor(rng() * leafPalette.length)]);
    roofLeaves.setColorAt(i, lc);
  }
  roofLeaves.instanceMatrix.needsUpdate = true;
  if (roofLeaves.instanceColor) roofLeaves.instanceColor.needsUpdate = true;
  roofGroup.add(roofLeaves);

  roofGroup.add(backRoofHolder);
  root.add(roofGroup);

  // 7. Copper Rain Chain (雨链) + Water-Filled Stone Basin (石钵) at Front-Right Eave Corner
  const rainChainGroup = new THREE.Group();
  rainChainGroup.name = 'rainChain';
  const rcX = engRightX + 0.25;
  const rcZ = engFrontZ + 0.48;
  const copperMat = createToonMaterial({
    color: PALETTE.copperBrown,
    specStrength: 0.55,
    rimStrength: 0.28,
  });
  const cupGeo = new THREE.CylinderGeometry(0.11, 0.045, 0.15, 8, 1, true);
  const linkGeo = new THREE.TorusGeometry(0.035, 0.01, 5, 8);
  const cupCount = 13;
  for (let i = 0; i < cupCount; i++) {
    const cy = eaveY - 0.36 - i * 0.28;
    const cup = createToonMesh(cupGeo, copperMat, { outline: 0.008 });
    cup.position.set(rcX, cy, rcZ);
    rainChainGroup.add(cup);
    const link = createToonMesh(linkGeo, copperMat, { castShadow: false });
    link.position.set(rcX, cy - 0.13, rcZ);
    link.rotation.y = (i % 2) * Math.PI / 2;
    rainChainGroup.add(link);
  }
  // Water-filled stone basin beneath the rain chain
  const basin = createToonMesh(
    new THREE.CylinderGeometry(0.42, 0.34, 0.38, 10),
    createToonMaterial({ color: PALETTE.stoneMid, rimStrength: 0.18 }),
    { name: 'rainChainBasin', outline: 0.015 }
  );
  basin.position.set(rcX, 0.21, rcZ);
  root.add(basin);
  const basinWater = createToonMesh(
    new THREE.CircleGeometry(0.32, 14),
    createToonMaterial({ color: 0x5bc6e5, specStrength: 0.7, rimStrength: 0.25 }),
    { castShadow: false }
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(rcX, 0.41, rcZ);
  root.add(basinWater);
  root.add(rainChainGroup);

  // 8. Hanging Drying Persimmon Strings (柿子串) & Glass Wind Chime (风铃) under Front Eave
  const hangingEaveItems = [];
  const persimMat = createToonMaterial({ color: 0xef7622, rimStrength: 0.3, specStrength: 0.22 });
  const stringMat = createToonMaterial({ color: 0xc9b58e });
  const persimPositions = [
    [-9.85, eaveY - 0.26, engFrontZ + 0.34],
    [-9.55, eaveY - 0.26, engFrontZ + 0.32],
    [-9.25, eaveY - 0.26, engFrontZ + 0.35],
    [-8.95, eaveY - 0.26, engFrontZ + 0.33],
  ];
  for (let idx = 0; idx < persimPositions.length; idx++) {
    const [px, py, pz] = persimPositions[idx];
    const pg = new THREE.Group();
    pg.position.set(px, py, pz);
    const cord = createToonMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 4), stringMat, { castShadow: false });
    cord.position.y = -0.47;
    pg.add(cord);
    for (let k = 0; k < 5; k++) {
      const fruit = createToonMesh(new THREE.SphereGeometry(0.078, 8, 7), persimMat, { outline: 0.008 });
      fruit.scale.set(1.0, 0.85, 1.0);
      fruit.position.set((k % 2 === 0 ? -0.025 : 0.025), -0.18 - k * 0.16, 0);
      pg.add(fruit);
    }
    root.add(pg);
    hangingEaveItems.push({ group: pg, phase: idx * 1.1, kind: 'persimmon' });
  }

  // Glass Wind Chime (风铃) with fluttering red-white tanzaku strip
  const chimeGroup = new THREE.Group();
  chimeGroup.name = 'windChime';
  chimeGroup.position.set(-6.9, eaveY - 0.26, engFrontZ + 0.35);
  const chimeCord = createToonMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.32, 4), stringMat, { castShadow: false });
  chimeCord.position.y = -0.16;
  chimeGroup.add(chimeCord);
  const chimeBell = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72),
    new THREE.MeshPhysicalMaterial({ color: 0xb6e8ff, transparent: true, opacity: 0.62, roughness: 0.08 })
  );
  chimeBell.position.y = -0.34;
  chimeGroup.add(chimeBell);
  const tanzaku = createToonMesh(
    new THREE.PlaneGeometry(0.085, 0.34),
    createToonMaterial({ color: 0xfef5e4, side: THREE.DoubleSide, rimStrength: 0.2 }),
    { castShadow: false }
  );
  tanzaku.position.y = -0.58;
  chimeGroup.add(tanzaku);
  root.add(chimeGroup);
  hangingEaveItems.push({ group: chimeGroup, phase: 2.3, kind: 'windChime' });

  // 9. Engawa Props: Brass Telescope on Tripod, Half-Rolled Bamboo Blind, Oil-Paper Umbrella, Chestnut/Pinecone Basket
  // 9a. Brass Telescope on Wooden Tripod (黄铜望远镜) on Right-Front Engawa corner pointing at the sky
  const teleGroup = new THREE.Group();
  teleGroup.name = 'brassTelescope';
  teleGroup.position.set(-3.78, FY + 0.06, -0.38);
  const tripodLegGeo = new THREE.CylinderGeometry(0.022, 0.016, 1.38, 6);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = createToonMesh(tripodLegGeo, woodMidMat, { outline: 0.008 });
    leg.position.set(Math.cos(a) * 0.24, 0.64, Math.sin(a) * 0.24);
    leg.rotation.z = Math.cos(a) * 0.32;
    leg.rotation.x = -Math.sin(a) * 0.32;
    teleGroup.add(leg);
  }
  const mount = createToonMesh(new THREE.CylinderGeometry(0.065, 0.08, 0.14, 10), brassMat, { outline: 0.008 });
  mount.position.y = 1.28;
  teleGroup.add(mount);
  const tubePivot = new THREE.Group();
  tubePivot.position.y = 1.36;
  tubePivot.rotation.set(-0.56, 0.62, 0); // Aimed elegantly upward toward autumn sky
  const mainBarrel = createToonMesh(new THREE.CylinderGeometry(0.078, 0.056, 1.22, 14), brassMat, { outline: 0.012 });
  mainBarrel.rotation.x = Math.PI / 2;
  tubePivot.add(mainBarrel);
  const dewShield = createToonMesh(new THREE.CylinderGeometry(0.092, 0.084, 0.26, 14), brassMat, { outline: 0.012 });
  dewShield.rotation.x = Math.PI / 2;
  dewShield.position.z = 0.66;
  tubePivot.add(dewShield);
  const eyepiece = createToonMesh(new THREE.CylinderGeometry(0.032, 0.038, 0.28, 10), woodDarkMat, { outline: 0.008 });
  eyepiece.rotation.x = Math.PI / 2;
  eyepiece.position.z = -0.7;
  tubePivot.add(eyepiece);
  const finder = createToonMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), brassMat);
  finder.rotation.x = Math.PI / 2;
  finder.position.set(0.075, 0.08, 0.08);
  tubePivot.add(finder);
  teleGroup.add(tubePivot);
  root.add(teleGroup);

  // 9b. Half-rolled Bamboo Blind (竹帘) hanging over the front veranda opening
  const blindMat = createToonMaterial({ color: 0xbfa064, rimStrength: 0.18 });
  const blindFlat = createToonMesh(new THREE.BoxGeometry(2.35, 0.42, 0.025), blindMat, { outline: 0.008 });
  blindFlat.position.set(-7.8, eaveY - 0.56, engFrontZ - 0.06);
  root.add(blindFlat);
  const blindRoll = createToonMesh(new THREE.CylinderGeometry(0.085, 0.085, 2.38, 10), blindMat, { outline: 0.01 });
  blindRoll.rotation.z = Math.PI / 2;
  blindRoll.position.set(-7.8, eaveY - 0.78, engFrontZ - 0.03);
  root.add(blindRoll);

  // 9c. Leaning Oil-Paper Umbrella (油纸伞) on Right Engawa corner
  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(-4.35, FY + 0.06, -1.75);
  umbrellaGroup.rotation.set(0.18, 0.3, -0.22);
  const umbHandle = createToonMesh(new THREE.CylinderGeometry(0.02, 0.022, 1.38, 8), bambooBarMat, { outline: 0.007 });
  umbHandle.position.y = 0.69;
  umbrellaGroup.add(umbHandle);
  const umbClosedCone = createToonMesh(
    new THREE.ConeGeometry(0.16, 0.92, 14),
    createToonMaterial({ color: 0xb93c34, rimStrength: 0.25 }),
    { outline: 0.01 }
  );
  umbClosedCone.position.y = 0.92;
  umbrellaGroup.add(umbClosedCone);
  root.add(umbrellaGroup);

  // 9d. Woven Bamboo Basket of Chestnuts & Pinecones (栗子与松果) on Right Engawa
  const basketGroup = new THREE.Group();
  basketGroup.position.set(-3.88, FY + 0.06, -2.55);
  const basket = createToonMesh(
    new THREE.CylinderGeometry(0.28, 0.2, 0.2, 12),
    createToonMaterial({ color: 0xb68b52, rimStrength: 0.2 }),
    { outline: 0.01 }
  );
  basket.position.y = 0.1;
  basketGroup.add(basket);
  const chestnutMat = createToonMaterial({ color: 0x6b2f1f, specStrength: 0.45, rimStrength: 0.24 });
  const pineconeMat = createToonMaterial({ color: 0x7c5032, rimStrength: 0.2 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.13;
    const isCone = i % 2 === 1;
    const item = createToonMesh(
      isCone ? new THREE.ConeGeometry(0.055, 0.12, 7) : new THREE.SphereGeometry(0.055, 8, 7),
      isCone ? pineconeMat : chestnutMat,
      { castShadow: false }
    );
    item.position.set(Math.cos(a) * r, 0.21 + (i === 0 ? 0.03 : 0), Math.sin(a) * r);
    if (isCone) item.rotation.z = 0.6;
    basketGroup.add(item);
  }
  root.add(basketGroup);

  // 10. Projected Constellation Starlight Overlay on Ceiling & Plaster Walls (rotates with Orrery & brightens when clouds dim room!)
  const constellationMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uIntensity: { value: 0.52 },
      uAngle: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uAngle;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float segDist(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }

      void main() {
        vec2 uv = vUv - 0.5;
        float c = cos(uAngle), s = sin(uAngle);
        vec2 ruv = mat2(c, -s, s, c) * uv;

        // Crisp star field grid
        vec2 gv = fract(ruv * 8.0) - 0.5;
        vec2 id = floor(ruv * 8.0);
        float h = hash21(id);
        vec2 offs = vec2(h - 0.5, fract(h * 17.3) - 0.5) * 0.55;
        float dStar = length(gv - offs);
        float star = smoothstep(0.12, 0.03, dStar) * step(0.45, h);
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + h * 19.0);

        // Delicate constellation line segments
        float line = 0.0;
        line = max(line, smoothstep(0.012, 0.004, segDist(ruv, vec2(-0.26, -0.12), vec2(-0.08, 0.05))));
        line = max(line, smoothstep(0.012, 0.004, segDist(ruv, vec2(-0.08, 0.05), vec2(0.14, 0.02))));
        line = max(line, smoothstep(0.012, 0.004, segDist(ruv, vec2(0.14, 0.02), vec2(0.28, 0.18))));
        line = max(line, smoothstep(0.012, 0.004, segDist(ruv, vec2(-0.18, 0.24), vec2(0.04, 0.28))));
        line = max(line, smoothstep(0.012, 0.004, segDist(ruv, vec2(0.04, 0.28), vec2(0.22, -0.18))));

        float vignette = smoothstep(0.52, 0.16, length(uv));
        vec3 col = mix(vec3(0.42, 0.84, 1.0), vec3(1.0, 0.9, 0.62), step(0.76, h));
        float alpha = (star * twinkle * 1.15 + line * 0.35) * vignette * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Projected onto underside of back roof slope & onto back plaster wall & right plaster wall!
  const ceilProj = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.6), constellationMat);
  ceilProj.position.set(-7.6, eaveY + 0.55, -6.3);
  ceilProj.rotation.x = Math.PI / 2 - backSlopeAngle;
  root.add(ceilProj);

  const wallBackProj = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.6), constellationMat);
  wallBackProj.position.set(-7.8, FY + 1.85, minZ + 0.2);
  root.add(wallBackProj);

  const wallRightProj = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.4), constellationMat);
  wallRightProj.rotation.y = -Math.PI / 2;
  wallRightProj.position.set(maxX - 0.2, FY + 1.8, -4.8);
  root.add(wallRightProj);

  scene.add(root);

  return {
    root,
    hangingEaveItems,
    constellationMat,
    shojiMat,
  };
}
