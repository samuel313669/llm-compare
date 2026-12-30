import * as THREE from 'three';
import {
  createToonMaterial,
  getWoodTexture,
  getTatamiTexture,
  getRoofTileTexture,
  getTokonomaScrollTexture,
  markDynamic,
  mergeStaticMeshes,
  mulberry32,
} from './materials.js';

export const STUDIO_BOUNDS = {
  xMin: -11.3,
  xMax: -4.7,
  zMin: -10.0,
  zMax: -2.8,
  floorY: 1.14,
  orreryCenter: new THREE.Vector3(-8.0, 1.14, -6.9),
};

export function buildAtelier(scene) {
  const group = new THREE.Group();
  group.name = 'AtelierArchitecture';
  const rng = mulberry32(2202);

  const darkWoodMat = createToonMaterial({
    map: getWoodTexture('#553726', '#382115', 6),
    color: 0xffffff,
    rimStrength: 0.25,
  });
  const polishedDeckMat = createToonMaterial({
    map: getWoodTexture('#7f5335', '#5a3620', 8),
    color: 0xffffff,
    rimStrength: 0.38,
    isCausticReceiver: true,
  });
  const interiorWoodMat = createToonMaterial({
    map: getWoodTexture('#5e3e2b', '#3e2618', 6),
    color: 0xffffff,
    rimStrength: 0.16,
    isInterior: true,
  });
  const plasterMat = createToonMaterial({
    color: 0xf1e8d6,
    rimStrength: 0.18,
    isInterior: true,
  });
  const extPlasterMat = createToonMaterial({
    color: 0xf1e8d6,
    rimStrength: 0.28,
  });
  const tatamiMat = createToonMaterial({
    map: getTatamiTexture(),
    color: 0xffffff,
    rimStrength: 0.12,
    isInterior: true,
  });
  const roofMat = createToonMaterial({
    map: getRoofTileTexture(),
    color: 0xffffff,
    rimStrength: 0.30,
  });
  const brassMat = createToonMaterial({
    color: 0xe3b95c,
    rimStrength: 0.55,
    rimColor: 0xfff0b8,
  });
  const stoneBasinMat = createToonMaterial({ color: 0x7c787b, rimStrength: 0.24 });

  // 1. Platform & L-shaped Polished Veranda (Y = 0.96 .. 1.14)
  const mainPlatform = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.18, 7.2), darkWoodMat);
  mainPlatform.position.set(-8.0, 1.05, -6.4);
  mainPlatform.castShadow = true;
  mainPlatform.receiveShadow = true;
  group.add(mainPlatform);

  const tatamiFloor = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.05, 6.95), tatamiMat);
  tatamiFloor.position.set(-8.0, 1.155, -6.4);
  tatamiFloor.receiveShadow = true;
  group.add(tatamiFloor);

  const frontVeranda = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.18, 1.6), polishedDeckMat);
  frontVeranda.position.set(-7.3, 1.05, -2.0);
  frontVeranda.castShadow = true;
  frontVeranda.receiveShadow = true;
  group.add(frontVeranda);

  const rightVeranda = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 7.2), polishedDeckMat);
  rightVeranda.position.set(-4.0, 1.05, -6.4);
  rightVeranda.castShadow = true;
  rightVeranda.receiveShadow = true;
  group.add(rightVeranda);

  // Veranda steps at X = -7.4, Z = -1.2 -> -0.15
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.38), polishedDeckMat);
    step.position.set(-7.4, 0.84 - s * 0.28, -1.02 + s * 0.36);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }
  // Stepping stone & pair of slippers left by owner (§5.6)
  const entryStone = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.12, 8), stoneBasinMat);
  entryStone.scale.set(1.2, 1.0, 0.85);
  entryStone.position.set(-7.4, 0.06, 0.28);
  entryStone.receiveShadow = true;
  group.add(entryStone);

  const slipperMat = createToonMaterial({ color: 0xb5533e, rimStrength: 0.3 });
  for (const sx of [-0.14, 0.14]) {
    const slip = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 4, 8), slipperMat);
    slip.rotation.x = Math.PI / 2;
    slip.scale.set(1, 1, 0.45);
    slip.position.set(-7.4 + sx, 0.14, 0.25 + (sx > 0 ? 0.03 : 0));
    slip.rotation.z = sx > 0 ? -0.12 : 0.08;
    group.add(slip);
  }

  // 2. Timber Posts & Cutaway Left Wall Sill
  const wallH = 3.1;
  const wallBaseY = 1.14;
  const postGeo = new THREE.BoxGeometry(0.16, wallH, 0.16);
  const postPositions = [
    [-11.24, -9.92], [-8.4, -9.92], [-4.76, -9.92],
    [-4.76, -6.4], [-4.76, -2.88],
    [-11.24, -2.88], [-8.8, -2.88], [-6.5, -2.88],
  ];
  for (const [px, pz] of postPositions) {
    const p = new THREE.Mesh(postGeo, darkWoodMat);
    p.position.set(px, wallBaseY + wallH / 2, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
  }
  // Cutaway left edge low sill + section cap showing architectural cut
  const leftSill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 7.2), interiorWoodMat);
  leftSill.position.set(-11.24, wallBaseY + 0.12, -6.4);
  group.add(leftSill);

  // 3. Back Wall (Z = -10.0) with Tokonoma Alcove (X in [-11.1, -8.5])
  const backRightPlaster = new THREE.Mesh(new THREE.BoxGeometry(3.75, wallH, 0.14), plasterMat);
  backRightPlaster.position.set(-6.6, wallBaseY + wallH / 2, -9.94);
  backRightPlaster.castShadow = true;
  backRightPlaster.receiveShadow = true;
  group.add(backRightPlaster);

  const backWainscot = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.88, 0.16), interiorWoodMat);
  backWainscot.position.set(-6.6, wallBaseY + 0.44, -9.93);
  group.add(backWainscot);

  // Tokonoma alcove box
  const tokoBack = new THREE.Mesh(new THREE.BoxGeometry(2.7, wallH, 0.14), plasterMat);
  tokoBack.position.set(-9.8, wallBaseY + wallH / 2, -10.35);
  tokoBack.castShadow = true;
  const tokoFloor = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.16, 0.55), interiorWoodMat);
  tokoFloor.position.set(-9.8, wallBaseY + 0.08, -10.08);
  const tokoLintel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.65, 0.14), plasterMat);
  tokoLintel.position.set(-9.8, wallBaseY + wallH - 0.32, -9.94);
  const tokoSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.52), interiorWoodMat);
  tokoSide.position.set(-11.18, wallBaseY + wallH / 2, -10.12);
  group.add(tokoBack, tokoFloor, tokoLintel, tokoSide);

  // Tokonoma hanging calligraphy scroll & Ikebana vase
  const scrollMat = createToonMaterial({ map: getTokonomaScrollTexture(), color: 0xffffff, isInterior: true });
  const scroll = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), scrollMat);
  scroll.position.set(-9.85, wallBaseY + 1.85, -10.26);
  const scrollRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 8), interiorWoodMat);
  scrollRod.rotation.z = Math.PI / 2;
  scrollRod.position.set(-9.85, wallBaseY + 1.1, -10.25);
  group.add(scroll, scrollRod);

  const vaseMat = createToonMaterial({ color: 0x3b4d5e, rimStrength: 0.3, isInterior: true });
  const ikVase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 12), vaseMat);
  ikVase.position.set(-9.15, wallBaseY + 0.33, -10.05);
  const stemMat = createToonMaterial({ color: 0x5c422c, isInterior: true });
  const leafRedMat = createToonMaterial({ color: 0xd94b34, isInterior: true });
  const ikBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.65, 6), stemMat);
  ikBranch.position.set(-9.12, wallBaseY + 0.68, -10.05);
  ikBranch.rotation.z = -0.22;
  const ikFlower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), leafRedMat);
  ikFlower.position.set(-9.05, wallBaseY + 0.96, -10.03);
  group.add(ikVase, ikBranch, ikFlower);

  // 4. Right Wall (X = -4.7) with Circular Window looking onto Ginkgo!
  const rwShape = new THREE.Shape();
  // Width = Z span [-10.0 .. -2.8] => [-3.6 .. +3.6], Height = [0 .. 3.1]
  rwShape.moveTo(-3.6, 0);
  rwShape.lineTo(3.6, 0);
  rwShape.lineTo(3.6, wallH);
  rwShape.lineTo(-3.6, wallH);
  rwShape.closePath();
  const winHole = new THREE.Path();
  winHole.absarc(-0.4, 1.65, 0.86, 0, Math.PI * 2, true);
  rwShape.holes.push(winHole);

  const rwGeo = new THREE.ExtrudeGeometry(rwShape, { depth: 0.14, bevelEnabled: false });
  rwGeo.rotateY(Math.PI / 2);
  const rightWall = new THREE.Mesh(rwGeo, plasterMat);
  rightWall.position.set(-4.77, wallBaseY, -6.4);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Circular window wood rim & delicate bamboo lattice bars
  const winFrame = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.05, 8, 28), darkWoodMat);
  winFrame.rotation.y = Math.PI / 2;
  winFrame.position.set(-4.7, wallBaseY + 1.65, -6.8);
  group.add(winFrame);
  for (let i = -2; i <= 2; i++) {
    const off = i * 0.28;
    const len = 2 * Math.sqrt(Math.max(0.01, 0.84 * 0.84 - off * off));
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), darkWoodMat);
    bar.position.set(-4.7, wallBaseY + 1.65, -6.8 + off);
    group.add(bar);
  }

  // 5. Front Wall (Z = -2.8): Lattice Transom & Sliding Glass Shoji Doors (middle wide open!)
  const transomFrame = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.1, 0.12), darkWoodMat);
  transomFrame.position.set(-8.0, wallBaseY + 2.48, -2.86);
  group.add(transomFrame);
  const transomTop = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.12, 0.14), darkWoodMat);
  transomTop.position.set(-8.0, wallBaseY + wallH, -2.86);
  group.add(transomTop);
  for (let x = -11.1; x <= -4.9; x += 0.22) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 0.04), darkWoodMat);
    slat.position.set(x, wallBaseY + 2.8, -2.86);
    group.add(slat);
  }

  // Sliding glass material (translucent + slight garden/flower sheen)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2fb,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    metalness: 0.05,
    reflectivity: 0.9,
    side: THREE.DoubleSide,
  });
  const washiMat = createToonMaterial({
    color: 0xfbf4e3,
    emissive: 0xffd79e,
    emissiveIntensity: 0.28,
    rimStrength: 0.18,
  });

  function makeLatticeDoor(width, height, withWashiBottom = true) {
    const dg = new THREE.Group();
    const fw = 0.06;
    const leftStile = new THREE.Mesh(new THREE.BoxGeometry(fw, height, 0.06), darkWoodMat);
    leftStile.position.x = -width / 2 + fw / 2;
    const rightStile = new THREE.Mesh(new THREE.BoxGeometry(fw, height, 0.06), darkWoodMat);
    rightStile.position.x = width / 2 - fw / 2;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, fw, 0.06), darkWoodMat);
    topRail.position.y = height / 2 - fw / 2;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(width, fw * 1.4, 0.06), darkWoodMat);
    botRail.position.y = -height / 2 + fw * 0.7;
    dg.add(leftStile, rightStile, topRail, botRail);

    // Lower washi panel + upper lattice glass
    if (withWashiBottom) {
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, fw, 0.06), darkWoodMat);
      midRail.position.y = -height * 0.18;
      const lowerWashi = new THREE.Mesh(new THREE.PlaneGeometry(width - fw * 2, height * 0.30), washiMat);
      lowerWashi.position.y = -height * 0.33;
      dg.add(midRail, lowerWashi);
    }
    const glassH = withWashiBottom ? height * 0.62 : height - fw * 2;
    const glassY = withWashiBottom ? height * 0.16 : 0;
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(width - fw * 2, glassH), glassMat);
    glassPane.position.y = glassY;
    dg.add(glassPane);

    for (let i = 1; i <= 3; i++) {
      const vx = -width / 2 + (width * i) / 4;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.025, glassH, 0.03), darkWoodMat);
      mullion.position.set(vx, glassY, 0);
      dg.add(mullion);
    }
    for (let j = -1; j <= 1; j++) {
      const hy = glassY + j * (glassH * 0.28);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width - fw * 2, 0.025, 0.03), darkWoodMat);
      bar.position.set(0, hy, 0);
      dg.add(bar);
    }
    return dg;
  }

  // Left door (behind flower stall) & slid-open middle-left door
  const doorH = 2.42;
  const doorW = 1.65;
  const door1 = makeLatticeDoor(doorW, doorH, true);
  door1.position.set(-10.42, wallBaseY + doorH / 2, -2.86);
  const door2 = makeLatticeDoor(doorW, doorH, true);
  door2.position.set(-9.55, wallBaseY + doorH / 2, -2.93); // slid open behind door1!
  // Right door & slid-open middle-right door
  const door3 = makeLatticeDoor(doorW, doorH, true);
  door3.position.set(-6.1, wallBaseY + doorH / 2, -2.93); // slid open!
  const door4 = makeLatticeDoor(doorW, doorH, true);
  door4.position.set(-5.52, wallBaseY + doorH / 2, -2.86);
  group.add(door1, door2, door3, door4);

  // 6. Roof Trusses & Cutaway Tiled Back Roof with Round Skylight (§4.1)
  const ridgeZ = -6.1;
  const ridgeY = 6.28;
  const eaveY = wallBaseY + wallH; // 4.24

  // Exposed dark timber tie beams & trusses across ceiling
  for (const bz of [-9.8, -8.0, -6.1, -4.4, -2.9]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 0.16), interiorWoodMat);
    beam.position.set(-8.0, eaveY - 0.04, bz);
    beam.castShadow = true;
    group.add(beam);
  }
  // Longitudinal purlins + ridge beam
  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.22, 0.22), darkWoodMat);
  ridgeBeam.position.set(-7.3, ridgeY, ridgeZ);
  ridgeBeam.castShadow = true;
  group.add(ridgeBeam);

  // Exposed front rafters showing cutaway roof frame!
  const backSlopeLen = Math.hypot(ridgeZ - -10.7, ridgeY - 3.92);
  const slopeAngle = Math.atan2(ridgeY - 3.92, Math.abs(ridgeZ - -10.7));
  for (let rx = -11.1; rx <= -3.4; rx += 0.96) {
    // King post at ridge
    const kp = new THREE.Mesh(new THREE.BoxGeometry(0.12, ridgeY - eaveY, 0.12), interiorWoodMat);
    kp.position.set(Math.max(-11.1, Math.min(-4.8, rx)), (eaveY + ridgeY) / 2, ridgeZ);
    group.add(kp);
    // Front exposed cutaway rafters (stopping short around Z = -4.2)
    const fRaf = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 2.3), interiorWoodMat);
    fRaf.position.set(rx, ridgeY - 0.45, ridgeZ + 1.05);
    fRaf.rotation.x = slopeAngle;
    fRaf.castShadow = true;
    group.add(fRaf);
  }

  // Intact Back Roof Slab (X in [-11.6, -2.85], sloped from ridge (Z=-6.1, Y=6.32) down to Z=-10.8, Y=3.92)
  // Built via ExtrudeGeometry with a clean round skylight hole centered directly above Orrery (-8.0, -7.25)!
  const roofW = 8.75;
  const roofSlopeD = backSlopeLen;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-roofW / 2, -roofSlopeD / 2);
  roofShape.lineTo(roofW / 2, -roofSlopeD / 2);
  roofShape.lineTo(roofW / 2, roofSlopeD / 2);
  roofShape.lineTo(-roofW / 2, roofSlopeD / 2);
  roofShape.closePath();
  // Hole centered around X = -8.0 (roof center X = -7.225 -> local X = -0.775)
  const skyHole = new THREE.Path();
  skyHole.absarc(-0.775, 0.4, 0.88, 0, Math.PI * 2, true);
  roofShape.holes.push(skyHole);

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.22, bevelEnabled: false });
  const backRoofMesh = new THREE.Mesh(roofGeo, roofMat);
  backRoofMesh.position.set(-7.225, (ridgeY + 3.92) / 2 + 0.04, (ridgeZ + -10.7) / 2);
  backRoofMesh.rotation.x = -Math.PI / 2 + slopeAngle;
  backRoofMesh.castShadow = true;
  backRoofMesh.receiveShadow = true;
  group.add(backRoofMesh);

  // Round skylight brass/wood frame & translucent glass pane
  const skyPos = new THREE.Vector3(-8.0, 5.45, -7.65);
  const skyRing = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.07, 8, 28), darkWoodMat);
  skyRing.position.copy(skyPos);
  skyRing.rotation.x = -Math.PI / 2 + slopeAngle;
  const skyGlass = new THREE.Mesh(new THREE.CircleGeometry(0.86, 24), glassMat);
  skyGlass.position.copy(skyPos);
  skyGlass.rotation.x = -Math.PI / 2 + slopeAngle;
  group.add(skyRing, skyGlass);

  // Roof Ridge Tiles (瓦当 / 棟瓦)
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 0.34), roofMat);
  ridgeCap.position.set(-7.225, ridgeY + 0.16, ridgeZ);
  ridgeCap.castShadow = true;
  group.add(ridgeCap);
  // Decorative circular end tiles (瓦当) along back eave edge
  for (let wx = -11.4; wx <= -3.0; wx += 0.42) {
    const watou = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), roofMat);
    watou.rotation.x = Math.PI / 2;
    watou.position.set(wx, 3.88, -10.75);
    group.add(watou);
  }

  // Front & Right Veranda Eaves Canopy (so rain chain, persimmons, wind chime & dried flowers hang naturally without blocking interior!)
  const frontEave = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 1.35), roofMat);
  frontEave.position.set(-7.25, 4.18, -1.78);
  frontEave.rotation.x = 0.26;
  frontEave.castShadow = true;
  frontEave.receiveShadow = true;
  group.add(frontEave);

  const rightEave = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 9.5), roofMat);
  rightEave.position.set(-3.72, 4.02, -5.9);
  rightEave.rotation.z = -0.34;
  rightEave.castShadow = true;
  rightEave.receiveShadow = true;
  group.add(rightEave);

  // Scattered fallen autumn leaves resting on roof & eaves
  const roofLeafMats = [
    createToonMaterial({ color: 0xda4a32, rimStrength: 0.35 }),
    createToonMaterial({ color: 0xeb9b38, rimStrength: 0.35 }),
    createToonMaterial({ color: 0xebd048, rimStrength: 0.35 }),
  ];
  for (let i = 0; i < 38; i++) {
    const lf = new THREE.Mesh(new THREE.CircleGeometry(0.11 + rng() * 0.06, 5), roofLeafMats[i % 3]);
    lf.position.set(-11.2 + rng() * 8.0, 4.35 + rng() * 1.65, -10.5 + rng() * 4.1);
    lf.rotation.set(-Math.PI / 2 + slopeAngle, rng() * 3, rng() * 3);
    lf.position.y = ridgeY - Math.abs(lf.position.z - ridgeZ) * Math.tan(slopeAngle) + 0.17;
    group.add(lf);
  }

  // 7. Rain Chain (雨链) & Water-filled Stone Basin (石钵) at Front-Right Eave Corner
  const rainGroup = new THREE.Group();
  const chainX = -3.05;
  const chainZ = -1.15;
  for (let i = 0; i < 11; i++) {
    const cup = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.16, 8, 1, true), brassMat);
    cup.rotation.x = Math.PI;
    cup.position.set(chainX, 3.85 - i * 0.30, chainZ);
    rainGroup.add(cup);
  }
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.34, 12), stoneBasinMat);
  basin.position.set(chainX, 0.17, chainZ);
  basin.castShadow = true;
  basin.receiveShadow = true;
  const basinWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.30, 14),
    createToonMaterial({ color: 0x5ab8dd, rimStrength: 0.4 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(chainX, 0.35, chainZ);
  rainGroup.add(basin, basinWater);
  group.add(rainGroup);

  // 8. Drying Persimmon Strings (柿子串) & Glass Wind Chime (风铃) under Eaves
  const persimmonMat = createToonMaterial({ color: 0xe96b24, rimStrength: 0.4 });
  const twineMat = createToonMaterial({ color: 0xc2ab84 });
  const animatedEaveProps = [];

  for (let s = 0; s < 4; s++) {
    const sg = new THREE.Group();
    const sx = -5.6 + s * 0.46;
    sg.position.set(sx, 3.92, -1.28);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 4), twineMat);
    cord.position.y = -0.36;
    sg.add(cord);
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), persimmonMat);
      p.scale.set(1, 0.85, 1);
      p.position.y = -0.18 - k * 0.15;
      sg.add(p);
    }
    group.add(sg);
    animatedEaveProps.push({ obj: sg, phase: s * 0.9, amp: 0.05 });
  }

  // Wind chime (风铃) with glass bell & paper tanzaku strip
  const chimeGroup = new THREE.Group();
  chimeGroup.position.set(-3.4, 3.82, -1.55);
  const chimeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
    new THREE.MeshPhysicalMaterial({ color: 0xb7ecff, transparent: true, opacity: 0.75, roughness: 0.1 })
  );
  chimeGlass.position.y = -0.12;
  const tanzaku = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, 0.34),
    createToonMaterial({ color: 0xf46e5a, side: THREE.DoubleSide })
  );
  tanzaku.position.y = -0.40;
  chimeGroup.add(chimeGlass, tanzaku);
  group.add(chimeGroup);
  animatedEaveProps.push({ obj: chimeGroup, phase: 2.1, amp: 0.14, isChime: true });

  // 9. Veranda Props: Brass Telescope, Bamboo Blind, Oil-Paper Umbrella, Chestnut/Pinecone Basket
  // Brass telescope on tripod (X = -3.95, Z = -2.0)
  const teleGroup = new THREE.Group();
  teleGroup.position.set(-3.95, 1.14, -2.0);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.05, 6), darkWoodMat);
    leg.position.set(Math.cos(a) * 0.16, 0.48, Math.sin(a) * 0.16);
    leg.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
    leg.castShadow = true;
    teleGroup.add(leg);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.045, 0.92, 12), brassMat);
  barrel.position.set(0, 1.02, 0);
  barrel.rotation.set(0.55, 0.4, 0.2);
  barrel.castShadow = true;
  teleGroup.add(barrel);
  group.add(teleGroup);

  // Rolled bamboo blind (竹帘) under front-right eave
  const blindMat = createToonMaterial({ color: 0xbda16c, rimStrength: 0.22 });
  const blindSheet = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 0.02), blindMat);
  blindSheet.position.set(-4.05, 3.35, -2.74);
  const blindRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.48, 10), blindMat);
  blindRoll.rotation.z = Math.PI / 2;
  blindRoll.position.set(-4.05, 2.92, -2.74);
  group.add(blindSheet, blindRoll);

  // Oil-paper umbrella leaning cleanly on outer right veranda (-4.18, 1.14, -4.1)
  const umbGroup = new THREE.Group();
  const umbShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.18, 6), darkWoodMat);
  umbShaft.position.y = 0.59;
  const umbBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.68, 10),
    createToonMaterial({ color: 0xd84f3a, rimStrength: 0.35 })
  );
  umbBody.position.y = 0.56;
  umbBody.rotation.x = Math.PI;
  umbGroup.add(umbShaft, umbBody);
  umbGroup.position.set(-4.18, 1.14, -4.1);
  umbGroup.rotation.set(0.08, 0.1, 0.16);
  group.add(umbGroup);

  // Bamboo basket with chestnuts & pinecones (-4.05, 1.14, -3.3)
  const basketGroup = new THREE.Group();
  basketGroup.position.set(-4.05, 1.14, -3.3);
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.2, 12),
    createToonMaterial({ color: 0xc2995b })
  );
  basket.position.y = 0.1;
  basketGroup.add(basket);
  const chestnutMat = createToonMaterial({ color: 0x6e371f, rimStrength: 0.28 });
  const coneMat = createToonMaterial({ color: 0x7d512e, rimStrength: 0.25 });
  for (let i = 0; i < 6; i++) {
    const it = i % 2 === 0
      ? new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), chestnutMat)
      : new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 7), coneMat);
    it.position.set((rng() - 0.5) * 0.2, 0.21 + rng() * 0.04, (rng() - 0.5) * 0.2);
    basketGroup.add(it);
  }
  group.add(basketGroup);

  // 10. Washitsu Ceiling Fan, Hanging Paper Lanterns, Standing Andon, Sideboard & Wall Clock
  // Wooden ceiling fan (-8.0, 4.02, -4.4)
  const fanGroup = new THREE.Group();
  fanGroup.position.set(-8.0, 4.06, -4.4);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), interiorWoodMat);
  const fanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), interiorWoodMat);
  fanRod.position.y = 0.18;
  fanGroup.add(fanHub, fanRod);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.16), interiorWoodMat);
    const a = (b * Math.PI) / 2;
    blade.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    blade.rotation.y = -a;
    blade.rotation.x = 0.18;
    fanGroup.add(blade);
  }
  group.add(fanGroup);

  // Two hanging paper lanterns & standing corner andon
  const lanternGlowMat = createToonMaterial({
    color: 0xffecd2,
    emissive: 0xffb357,
    emissiveIntensity: 0.72,
    isInterior: true,
  });
  const lanterns = [];
  for (const [lx, lz] of [[-9.6, -5.0], [-6.0, -5.0]]) {
    const lg = new THREE.Group();
    lg.position.set(lx, 4.12, lz);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55, 4), darkWoodMat);
    cord.position.y = -0.27;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), lanternGlowMat);
    body.scale.set(1, 1.25, 1);
    body.position.y = -0.68;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10), darkWoodMat);
    cap.position.y = -0.43;
    lg.add(cord, body, cap);
    group.add(lg);
    lanterns.push(lg);
  }

  // Corner standing andon (-10.75, 1.14, -8.3)
  const andonGroup = new THREE.Group();
  andonGroup.position.set(-10.75, 1.14, -8.3);
  const andonBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.38), interiorWoodMat);
  andonBase.position.y = 0.04;
  const andonShade = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.65, 0.30), lanternGlowMat);
  andonShade.position.y = 0.44;
  const andonTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.34), interiorWoodMat);
  andonTop.position.y = 0.79;
  andonGroup.add(andonBase, andonShade, andonTop);
  group.add(andonGroup);

  // Interior warm lantern point lights (boosted softly when cloud shadow covers room!)
  const interiorWarmLight = new THREE.PointLight(0xffb463, 1.6, 8.5, 1.6);
  interiorWarmLight.position.set(-6.0, 3.3, -5.0);
  group.add(interiorWarmLight);

  // Antique wall clock with swinging pendulum (-7.9, 2.95, -9.84)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-7.9, 2.95, -9.84);
  const clockCase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.12), interiorWoodMat);
  const clockDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.15, 16),
    createToonMaterial({ color: 0xf7efd8, isInterior: true })
  );
  clockDial.position.set(0, 0.22, 0.065);
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, 0.02, 0.065);
  const pendRod = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.38, 0.015), brassMat);
  pendRod.position.y = -0.19;
  const pendBob = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 12), brassMat);
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.y = -0.38;
  pendulumPivot.add(pendRod, pendBob);
  clockGroup.add(clockCase, clockDial, pendulumPivot);
  group.add(clockGroup);

  // Gilded sideboard (描金花纹边柜) at (-6.7, 1.14, -9.45) with lamp, camera, vases, radio, potted plants & maple branch
  const sbGroup = new THREE.Group();
  sbGroup.position.set(-6.7, 1.14, -9.45);
  const sbBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.52), interiorWoodMat);
  sbBody.position.y = 0.36;
  sbBody.castShadow = true;
  sbGroup.add(sbBody);
  // Gold filigree trim on cabinet doors
  for (const dx of [-0.42, 0.42]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.02), brassMat);
    trim.position.set(dx, 0.36, 0.265);
    sbGroup.add(trim);
  }
  // Small table lamp, vintage camera, radio & maple branch vase on sideboard
  const sbLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 12), lanternGlowMat);
  sbLampShade.position.set(-0.62, 0.96, 0);
  const sbLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.20, 8), brassMat);
  sbLampBase.position.set(-0.62, 0.82, 0);
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.12), createToonMaterial({ color: 0x2c2b30 }));
  camBody.position.set(-0.22, 0.785, 0.04);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), brassMat);
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(-0.22, 0.785, 0.11);
  const radioBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.19, 0.14),
    createToonMaterial({ color: 0x7d4c2c, isInterior: true })
  );
  radioBody.position.set(0.18, 0.815, 0);
  const mapleVase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 10), vaseMat);
  mapleVase.position.set(0.62, 0.86, 0);
  const redBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.56, 6), stemMat);
  redBranch.position.set(0.64, 1.15, 0);
  redBranch.rotation.z = -0.25;
  for (const [lx, ly, lz, lr] of [[0.72, 1.38, 0, 0.08], [0.82, 1.30, 0.05, 0.07], [0.64, 1.30, -0.05, 0.065]]) {
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(lr, 0), leafRedMat);
    tuft.position.set(lx, ly, lz);
    sbGroup.add(tuft);
  }
  sbGroup.add(sbLampShade, sbLampBase, camBody, camLens, radioBody, mapleVase, redBranch);
  group.add(sbGroup);

  // Potted indoor plants by round window (-5.1, 1.14, -7.8 and -5.1, 1.14, -5.8)
  const plantPotMat = createToonMaterial({ color: 0xb26646, isInterior: true });
  const plantGreenMat = createToonMaterial({ color: 0x5c8b43, isInterior: true });
  for (const [px, pz, scale] of [[-5.15, -7.7, 1.0], [-5.15, -5.6, 0.82]]) {
    const pg = new THREE.Group();
    const pPot = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.11 * scale, 0.24 * scale, 10), plantPotMat);
    pPot.position.y = 0.12 * scale;
    pg.add(pPot);
    for (let f = 0; f < 5; f++) {
      const a = (f * Math.PI * 2) / 5;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.10 * scale, 0.36 * scale, 5), plantGreenMat);
      leaf.position.set(Math.cos(a) * 0.12 * scale, 0.32 * scale, Math.sin(a) * 0.12 * scale);
      leaf.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
      pg.add(leaf);
    }
    pg.position.set(px, 1.14, pz);
    group.add(pg);
  }

  markDynamic(fanGroup);
  markDynamic(pendulumPivot);
  lanterns.forEach((l) => markDynamic(l));
  animatedEaveProps.forEach((ep) => markDynamic(ep.obj));

  mergeStaticMeshes(group);
  scene.add(group);

  function update(t, gustAtStudio, cloudCover) {
    fanGroup.rotation.y = t * 0.55;
    pendulumPivot.rotation.z = Math.sin(t * 2.4) * 0.24;

    for (const ep of animatedEaveProps) {
      const sway = Math.sin(t * 1.9 + ep.phase) * ep.amp * (1 + gustAtStudio * 2.8);
      ep.obj.rotation.z = sway;
      ep.obj.rotation.x = Math.cos(t * 1.5 + ep.phase) * ep.amp * 0.6 * (1 + gustAtStudio * 2.0);
    }
    for (let i = 0; i < lanterns.length; i++) {
      lanterns[i].rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.03 * (1 + gustAtStudio * 1.8);
    }
    interiorWarmLight.intensity = 1.45 + cloudCover * 1.25;
  }

  return { group, update };
}
