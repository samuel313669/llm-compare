import * as THREE from '../vendor/three.module.min.js';
import { createCelMaterial, addInkEdges, addSilhouetteOutline } from '../materials/toonShader.js';
import {
  seededRng,
  createFlowerBouquet,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry
} from '../utils/geomHelpers.js';

export function buildStudioBuilding(textures, sharedMats, swayItems) {
  const rng = seededRng(7504);
  const group = new THREE.Group();
  group.name = 'StudioBuilding';

  const darkWood = createCelMaterial({
    color: 0x4b3224,
    rimStrength: 0.2,
    receiveStarDots: 0.9,
    receiveCaustics: 0.35
  });
  const cutWoodEnd = createCelMaterial({ color: 0xb98d5e, rimStrength: 0.15 });
  const engawaWood = createCelMaterial({
    map: textures.woodPlank,
    color: 0x9e6c49,
    specularStrength: 0.55,
    specularColor: 0xffe8bd,
    shininess: 48,
    rimStrength: 0.25,
    receiveCaustics: 0.55
  });
  const plasterMat = createCelMaterial({
    color: 0xf2eadb,
    rimStrength: 0.14,
    receiveStarDots: 1.0
  });
  const ceilingBoardMat = createCelMaterial({
    map: textures.woodPlank,
    color: 0x674632,
    rimStrength: 0.12,
    receiveStarDots: 1.0,
    receiveCaustics: 0.75
  });
  const tatamiMat = createCelMaterial({
    map: textures.tatami,
    color: 0xffffff,
    rimStrength: 0.12
  });
  const tileMat = createCelMaterial({
    color: 0x3b404c,
    specularStrength: 0.48,
    specularColor: 0xdce6f7,
    shininess: 42,
    rimStrength: 0.32
  });
  const shojiGlowMat = createCelMaterial({
    color: 0xfbf2de,
    emissive: 0xffd79a,
    emissiveIntensity: 0.24,
    translucency: 0.75
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe4ef,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    metalness: 0.08,
    reflectivity: 0.85,
    depthWrite: false
  });
  const brassMat = sharedMats.brass;
  const tinMat = createCelMaterial({
    color: 0x9aa4ad,
    specularStrength: 0.65,
    specularColor: 0xf5f9ff,
    shininess: 54,
    rimStrength: 0.3
  });

  const FLOOR_Y = 0.85;
  const TATAMI_Y = 0.92;
  const WALL_TOP_Y = 3.52;
  const RIDGE_Y = 5.28;
  const RIDGE_Z = -6.0;

  // 1. Main Wooden Platform & L-Shaped Polished Engawa Veranda (4.2)
  // Room subfloor: X in [-11.8, -5.6], Z in [-9.2, -2.8]
  const subFloor = new THREE.Mesh(new THREE.BoxGeometry(6.24, 0.14, 6.44), darkWood);
  subFloor.position.set(-8.7, FLOOR_Y - 0.02, -6.0);
  subFloor.castShadow = true;
  subFloor.receiveShadow = true;
  addInkEdges(subFloor, { opacity: 0.35 });
  group.add(subFloor);

  // Front Engawa: X in [-11.8, -4.3], Z in [-2.8, -1.35]
  const frontEngawa = new THREE.Mesh(new THREE.BoxGeometry(7.52, 0.12, 1.46), engawaWood);
  frontEngawa.position.set(-8.05, FLOOR_Y, -2.07);
  frontEngawa.castShadow = true;
  frontEngawa.receiveShadow = true;
  addInkEdges(frontEngawa, { opacity: 0.34 });
  group.add(frontEngawa);

  // Right Engawa: X in [-5.6, -4.3], Z in [-9.2, -2.8]
  const rightEngawa = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 6.42), engawaWood);
  rightEngawa.position.set(-4.95, FLOOR_Y, -6.0);
  rightEngawa.castShadow = true;
  rightEngawa.receiveShadow = true;
  addInkEdges(rightEngawa, { opacity: 0.34 });
  group.add(rightEngawa);

  // 8-Mat Tatami Floor Layout inside Room (X in [-11.75, -5.65], Z in [-9.15, -2.85])
  // 4 columns x 2 rows of mats (1.51 x 3.12 each)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 2; row++) {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.07, 3.12), tatamiMat);
      matMesh.position.set(-11.0 + col * 1.53, TATAMI_Y, -7.58 + row * 3.15);
      matMesh.receiveShadow = true;
      addInkEdges(matMesh, { opacity: 0.25 });
      group.add(matMesh);
    }
  }

  // Front Wooden Steps + Stepping Stone + Left-Behind Slippers (4.2 & 5.6 檐廊踏脚石上摆着一双拖鞋)
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.11, 0.28), engawaWood);
    step.position.set(-7.65, 0.64 - s * 0.22, -1.20 + s * 0.26);
    step.castShadow = true;
    step.receiveShadow = true;
    addInkEdges(step, { opacity: 0.35 });
    group.add(step);
  }
  const kutsuNugiStone = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.13, 10), sharedMats.stone);
  kutsuNugiStone.scale.set(1.3, 1.0, 0.82);
  kutsuNugiStone.position.set(-7.65, 0.065, -0.32);
  kutsuNugiStone.receiveShadow = true;
  addSilhouetteOutline(kutsuNugiStone, { thickness: 0.012 });
  group.add(kutsuNugiStone);

  // Pair of Slippers neatly resting on the stepping stone
  const slipperSoleMat = createCelMaterial({ color: 0xcbb182 });
  const slipperStrapMat = createCelMaterial({ color: 0xb94c39 });
  [-0.11, 0.11].forEach((dx, idx) => {
    const sl = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.24), slipperSoleMat);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.09, 8, 1, false, 0, Math.PI), slipperStrapMat);
    strap.rotation.z = Math.PI / 2;
    strap.rotation.y = Math.PI / 2;
    strap.position.set(0, 0.015, -0.02);
    sl.add(sole, strap);
    sl.position.set(-7.65 + dx, 0.145, -0.32 + (idx === 0 ? -0.02 : 0.02));
    sl.rotation.y = idx === 0 ? 0.08 : -0.05;
    group.add(sl);
  });

  // 2. Structural Timber Columns & Cutaway Left Frame (4.1)
  const postCoords = [
    [-11.75, -9.15],
    [-11.75, -6.0],
    [-11.75, -2.85], // cutaway left wall posts
    [-9.65, -9.15],
    [-7.55, -9.15],
    [-5.65, -9.15],
    [-5.65, -6.0],
    [-5.65, -2.85],
    // Engawa outer eaves posts
    [-11.72, -1.42],
    [-4.38, -1.42],
    [-4.38, -5.6],
    [-4.38, -9.12]
  ];
  for (const [px, pz] of postCoords) {
    const isOuter = px > -5.0 || pz > -2.0;
    const h = isOuter ? 2.58 : WALL_TOP_Y - FLOOR_Y;
    const w = isOuter ? 0.12 : 0.15;
    const post = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), darkWood);
    post.position.set(px, FLOOR_Y + h * 0.5, pz);
    post.castShadow = true;
    addInkEdges(post, { opacity: 0.35 });
    group.add(post);
  }

  // Left Cutaway Wall Cross-Section Sill & Top Plate (showing clean architectural cut!)
  const leftCutSill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 6.4), cutWoodEnd);
  leftCutSill.position.set(-11.75, FLOOR_Y + 0.12, -6.0);
  addInkEdges(leftCutSill, { opacity: 0.4 });
  const leftCutTopBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 7.85), darkWood);
  leftCutTopBeam.position.set(-11.75, WALL_TOP_Y, -5.3);
  addInkEdges(leftCutTopBeam, { opacity: 0.4 });
  group.add(leftCutSill, leftCutTopBeam);

  // 3. Rear Wall with Recessed Tokonoma Alcove, Hanging Scroll & Ikebana (4.3)
  // Left rear panel [-11.75 .. -9.65], Right rear panel [-7.55 .. -5.65]
  const makeRearPanel = (x0, x1) => {
    const w = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, 0.12), darkWood);
    wainscot.position.set(cx, TATAMI_Y + 0.425, -9.15);
    const plaster = new THREE.Mesh(new THREE.BoxGeometry(w, 1.75, 0.10), plasterMat);
    plaster.position.set(cx, TATAMI_Y + 0.85 + 0.875, -9.15);
    plaster.castShadow = true;
    plaster.receiveShadow = true;
    addInkEdges(plaster, { opacity: 0.25 });
    group.add(wainscot, plaster);
  };
  makeRearPanel(-11.72, -9.65);
  makeRearPanel(-7.55, -5.65);

  // Recessed Tokonoma Alcove (X in [-9.65, -7.55], Z = -9.15..-9.55)
  const tokoBack = new THREE.Mesh(new THREE.BoxGeometry(2.14, 2.6, 0.10), plasterMat);
  tokoBack.position.set(-8.6, TATAMI_Y + 1.3, -9.52);
  tokoBack.receiveShadow = true;
  const tokoSideL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.6, 0.42), plasterMat);
  tokoSideL.position.set(-9.65, TATAMI_Y + 1.3, -9.33);
  const tokoSideR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.6, 0.42), darkWood);
  tokoSideR.position.set(-7.55, TATAMI_Y + 1.3, -9.33);
  const tokoDais = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.14, 0.44), engawaWood);
  tokoDais.position.set(-8.6, TATAMI_Y + 0.07, -9.33);
  const tokoHeader = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.11), plasterMat);
  tokoHeader.position.set(-8.6, WALL_TOP_Y - 0.17, -9.15);
  group.add(tokoBack, tokoSideL, tokoSideR, tokoDais, tokoHeader);

  // Hanging Calligraphy Scroll (壁龛字画)
  const scrollMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 1.36),
    createCelMaterial({ map: textures.tokonomaScroll, color: 0xffffff })
  );
  scrollMesh.position.set(-8.72, TATAMI_Y + 1.48, -9.45);
  const rollerTop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), darkWood);
  rollerTop.rotation.z = Math.PI / 2;
  rollerTop.position.set(-8.72, TATAMI_Y + 2.16, -9.44);
  const rollerBot = rollerTop.clone();
  rollerBot.position.y = TATAMI_Y + 0.80;
  group.add(scrollMesh, rollerTop, rollerBot);

  // Ikebana Floral Arrangement on Tokonoma Dais (插花)
  const celadonMat = createCelMaterial({ color: 0x89b3a3, specularStrength: 0.5 });
  const ikeVase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.26, 10), celadonMat);
  ikeVase.position.set(-8.12, TATAMI_Y + 0.27, -9.32);
  addSilhouetteOutline(ikeVase, { thickness: 0.009 });
  const ikeFlowers = createFlowerBouquet('chrysanthemum', 4, 412);
  ikeFlowers.position.set(-8.12, TATAMI_Y + 0.34, -9.32);
  group.add(ikeVase, ikeFlowers);

  // 4. Right Wall with Circular Marumado Window Facing Sacred Ginkgo + Glowing Shoji (4.3)
  // Build right wall (X = -5.65, Z in [-9.15, -2.85]) with a clean circular window cutout at Z = -5.8, Y = 2.22, R = 0.68!
  const rwShape = new THREE.Shape();
  // Local XY of shape -> mapped to Z [-3.15 .. +3.15], Y [0 .. 2.60]
  rwShape.moveTo(-3.15, 0);
  rwShape.lineTo(3.15, 0);
  rwShape.lineTo(3.15, 2.60);
  rwShape.lineTo(-3.15, 2.60);
  rwShape.closePath();

  const winHole = new THREE.Path();
  winHole.absarc(0.15, 1.30, 0.68, 0, Math.PI * 2, true);
  rwShape.holes.push(winHole);

  const rwGeom = new THREE.ExtrudeGeometry(rwShape, { depth: 0.10, bevelEnabled: false });
  rwGeom.rotateY(Math.PI / 2);
  const rightWallMesh = new THREE.Mesh(rwGeom, plasterMat);
  rightWallMesh.position.set(-5.70, TATAMI_Y, -6.0);
  rightWallMesh.castShadow = true;
  rightWallMesh.receiveShadow = true;
  group.add(rightWallMesh);

  // Circular wood frame & asymmetrical bamboo lattice inside Marumado window
  const maruFrame = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 28), darkWood);
  maruFrame.rotation.y = Math.PI / 2;
  maruFrame.position.set(-5.65, TATAMI_Y + 1.30, -6.15);
  group.add(maruFrame);
  for (let b = -2; b <= 0; b++) {
    const bx = b * 0.16 - 0.16;
    const bh = Math.sqrt(Math.max(0.66 * 0.66 - bx * bx, 0.05)) * 1.95;
    const slat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, bh, 6),
      createCelMaterial({ color: 0xb99858 })
    );
    slat.position.set(-5.65, TATAMI_Y + 1.30, -6.15 + bx);
    group.add(slat);
  }

  // Glowing Washi Shoji Decorative Screen Panel on front-right section of right wall
  const shojiPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.78, 1.25), shojiGlowMat);
  shojiPanel.position.set(-5.65, TATAMI_Y + 0.94, -3.72);
  addInkEdges(shojiPanel, { opacity: 0.35 });
  group.add(shojiPanel);

  // 5. Front Lattice Glass Sliding Doors (中段敞开) + Fine Ranma Transom Lattice (4.3 & 6)
  // Doorway span X in [-11.68, -5.72] at Z = -2.85, height 2.02 (Y = 0.92 .. 2.94)
  const buildGlassDoor = (width, height, withFlowerReflection = false) => {
    const dg = new THREE.Group();
    // Outer frame rails
    const stiles = [
      [-width * 0.5 + 0.035, 0, 0.07, height],
      [width * 0.5 - 0.035, 0, 0.07, height],
      [0, height * 0.5 - 0.04, width, 0.08],
      [0, -height * 0.5 + 0.09, width, 0.18]
    ];
    for (const [sx, sy, sw, sh] of stiles) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.05), darkWood);
      m.position.set(sx, sy, 0);
      dg.add(m);
    }
    // Fine lattice muntins (3 vertical, 5 horizontal)
    for (let vx = -1; vx <= 1; vx++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, height - 0.22, 0.035), darkWood);
      bar.position.x = vx * (width * 0.25);
      dg.add(bar);
    }
    for (let hy = -2; hy <= 2; hy++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.022, 0.035), darkWood);
      bar.position.y = hy * (height * 0.16);
      dg.add(bar);
    }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.12, height - 0.24), glassMat);
    glass.renderOrder = 3;
    dg.add(glass);

    // Subtle soft floral reflection patches visible in the lattice glass right behind the flower stall! (6. 花束映在身后的格子玻璃上)
    if (withFlowerReflection) {
      const reflColors = [0xe85a4f, 0xf7a24b, 0x8772d8, 0xf2bc33];
      reflColors.forEach((rc, idx) => {
        const patch = new THREE.Mesh(
          new THREE.CircleGeometry(0.16 + (idx % 2) * 0.05, 10),
          new THREE.MeshBasicMaterial({
            color: rc,
            transparent: true,
            opacity: 0.24,
            depthWrite: false
          })
        );
        patch.position.set(-0.42 + idx * 0.28, -0.35 + (idx % 2) * 0.16, 0.015);
        patch.renderOrder = 4;
        dg.add(patch);
      });
    }
    return dg;
  };

  // Left two doors closed behind the Flower Stall; middle gap [-8.65 .. -6.70] WIDE OPEN; right door closed!
  const door1 = buildGlassDoor(1.48, 2.02, true);
  door1.position.set(-10.94, TATAMI_Y + 1.01, -2.83);
  const door2 = buildGlassDoor(1.48, 2.02, true);
  door2.position.set(-9.46, TATAMI_Y + 1.01, -2.87);
  // Slid-back middle door stacked neatly behind right door
  const door3Open = buildGlassDoor(1.20, 2.02, false);
  door3Open.position.set(-6.34, TATAMI_Y + 1.01, -2.89);
  const door4 = buildGlassDoor(1.18, 2.02, false);
  door4.position.set(-6.28, TATAMI_Y + 1.01, -2.83);
  group.add(door1, door2, door3Open, door4);

  // Overhead Ranma Fine Lattice Transom above Front Doors (Y = 2.95 .. 3.52)
  const transomBeam = new THREE.Mesh(new THREE.BoxGeometry(6.16, 0.08, 0.14), darkWood);
  transomBeam.position.set(-8.7, 2.96, -2.85);
  const topLint = new THREE.Mesh(new THREE.BoxGeometry(7.52, 0.14, 0.16), darkWood);
  topLint.position.set(-8.05, WALL_TOP_Y, -2.85);
  group.add(transomBeam, topLint);
  for (let rx = -11.55; rx <= -5.8; rx += 0.22) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.50, 0.03), darkWood);
    slat.position.set(rx, 3.24, -2.85);
    group.add(slat);
  }

  // 6. Exposed Dark Timber Roof Trusses + Half-Cutaway Kawara Tile Roof + Circular Skylight (4.1)
  // Tie beams (梁架) across Z at Y = 3.52 and purlins up to Ridge Y = 5.28 at Z = -6.0
  const trussXs = [-11.72, -10.2, -8.7, -7.2, -5.65];
  for (const tx of trussXs) {
    // Horizontal main tie beam
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 6.45), darkWood);
    tie.position.set(tx, WALL_TOP_Y + 0.05, -6.0);
    tie.castShadow = true;
    addInkEdges(tie, { opacity: 0.35 });
    group.add(tie);

    // King post to ridge
    const king = new THREE.Mesh(new THREE.BoxGeometry(0.13, RIDGE_Y - WALL_TOP_Y - 0.1, 0.13), darkWood);
    king.position.set(tx, (WALL_TOP_Y + RIDGE_Y) * 0.5, RIDGE_Z);
    group.add(king);

    // Front & Rear principal rafters
    const slopeLen = 4.95;
    const slopeAngle = Math.atan2(RIDGE_Y - 3.38, 4.65);
    const frontRafter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, slopeLen), darkWood);
    frontRafter.position.set(tx, 4.34, -3.65);
    frontRafter.rotation.x = slopeAngle;
    frontRafter.castShadow = true;
    const rearRafter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, slopeLen * 0.84), darkWood);
    rearRafter.position.set(tx, 4.42, -7.85);
    rearRafter.rotation.x = -slopeAngle * 1.12;
    rearRafter.castShadow = true;
    group.add(frontRafter, rearRafter);
  }

  // Longitudinal ridge beam & purlins (母屋)
  const purlinSpecs = [
    [RIDGE_Z, RIDGE_Y - 0.04],
    [-4.45, 4.62],
    [-2.85, 3.98],
    [-1.38, 3.42],
    [-7.55, 4.58],
    [-9.15, 3.85]
  ];
  for (const [pz, py] of purlinSpecs) {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(7.72, 0.13, 0.13), darkWood);
    purlin.position.set(-7.98, py, pz);
    purlin.castShadow = true;
    addInkEdges(purlin, { opacity: 0.32 });
    group.add(purlin);
  }

  // Fine exposed rafters on the cutaway front-left half (X in [-11.8 .. -7.3])
  const slopeAngleF = Math.atan2(RIDGE_Y - 3.38, 4.65);
  for (let rx = -11.4; rx <= -7.4; rx += 0.48) {
    const raf = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 4.88), darkWood);
    raf.position.set(rx, 4.35, -3.66);
    raf.rotation.x = slopeAngleF;
    raf.castShadow = true;
    group.add(raf);
  }

  // Rear Roof Slope (fully tiled with Kawara ribbed tiles + ceiling underside that catches Star-Globe constellation dots!)
  const rearSlopeAngle = -Math.atan2(RIDGE_Y - 3.42, 3.75);
  const rearCeiling = new THREE.Mesh(new THREE.BoxGeometry(7.85, 0.07, 4.18), ceilingBoardMat);
  rearCeiling.position.set(-7.95, 4.35, -7.82);
  rearCeiling.rotation.x = rearSlopeAngle;
  rearCeiling.receiveShadow = true;
  group.add(rearCeiling);

  const rearRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(7.92, 0.09, 4.26), tileMat);
  rearRoofSlab.position.set(-7.95, 4.43, -7.82);
  rearRoofSlab.rotation.x = rearSlopeAngle;
  rearRoofSlab.castShadow = true;
  rearRoofSlab.receiveShadow = true;
  addInkEdges(rearRoofSlab, { opacity: 0.35 });
  group.add(rearRoofSlab);

  // Ribbed kawara tile rolls on Rear Roof + Marugawara round eave caps (瓦当)
  for (let rx = -11.75; rx <= -4.15; rx += 0.38) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.28, 7), tileMat);
    rib.rotation.x = Math.PI / 2 + rearSlopeAngle;
    rib.position.set(rx, 4.49, -7.82);
    group.add(rib);
  }

  // Preserved Right Half of Front Roof Slope (X in [-7.25 .. -4.02]) + Lower Front Eave Skirt (Z in [-2.05 .. -1.12])!
  // This leaves X in [-11.8 .. -7.25], Z in [-5.9 .. -2.05] peeled wide open into the interior while preserving roof silhouette & eaves!
  const rightFrontCeiling = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.07, 5.05), ceilingBoardMat);
  rightFrontCeiling.position.set(-5.64, 4.32, -3.62);
  rightFrontCeiling.rotation.x = slopeAngleF;
  const rightFrontRoof = new THREE.Mesh(new THREE.BoxGeometry(3.30, 0.09, 5.12), tileMat);
  rightFrontRoof.position.set(-5.64, 4.40, -3.62);
  rightFrontRoof.rotation.x = slopeAngleF;
  rightFrontRoof.castShadow = true;
  rightFrontRoof.receiveShadow = true;
  addInkEdges(rightFrontRoof, { opacity: 0.35 });
  group.add(rightFrontCeiling, rightFrontRoof);

  for (let rx = -7.15; rx <= -4.12; rx += 0.38) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 5.14, 7), tileMat);
    rib.rotation.x = Math.PI / 2 + slopeAngleF;
    rib.position.set(rx, 4.46, -3.62);
    group.add(rib);
  }

  // Front Eave Tile Skirt across Left Cutaway Eave (so the rain chain, persimmons, wind chime & dried flowers hang under a real tiled eave!)
  const frontEaveSkirt = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.09, 1.05), tileMat);
  frontEaveSkirt.position.set(-9.58, 3.55, -1.58);
  frontEaveSkirt.rotation.x = slopeAngleF;
  frontEaveSkirt.castShadow = true;
  addInkEdges(frontEaveSkirt, { opacity: 0.35 });
  group.add(frontEaveSkirt);

  for (let rx = -11.75; rx <= -4.15; rx += 0.38) {
    // Round Marugawara eave-end cap tiles (瓦当) along the entire front eave!
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.12, 10), tileMat);
    cap.rotation.x = Math.PI / 2 + slopeAngleF;
    cap.position.set(rx, 3.38, -1.10);
    group.add(cap);
  }

  // Main Ridge Tiles (屋脊) + Circular Skylight Ring Directly Above the Star-Globe (-8.7, -6.0)! (4.1 正对观星球的圆形天窗)
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(7.96, 0.18, 0.22), tileMat);
  ridgeCap.position.set(-7.95, RIDGE_Y + 0.08, RIDGE_Z);
  addInkEdges(ridgeCap, { opacity: 0.4 });
  group.add(ridgeCap);

  // Circular Skylight housing right at (-8.7, 5.15, -6.0) straddling the ridge/roof above the Star-Globe!
  const skylightGroup = new THREE.Group();
  skylightGroup.position.set(-8.7, RIDGE_Y - 0.06, -6.0);
  const skyCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.26, 24, 1, true), tileMat);
  const skyBrassRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 24), brassMat);
  skyBrassRim.rotation.x = Math.PI / 2;
  skyBrassRim.position.y = 0.12;
  const skyGlass = new THREE.Mesh(new THREE.CircleGeometry(0.66, 24), glassMat);
  skyGlass.rotation.x = -Math.PI / 2;
  skyGlass.position.y = 0.08;
  skylightGroup.add(skyCollar, skyBrassRim, skyGlass);
  group.add(skylightGroup);

  // Accumulated Autumn Leaves on Roof Tiles & Eaves (4.1 屋顶和屋檐上积着落叶)
  const roofMaple = createMapleLeafGeometry(0.45);
  const roofGinkgo = createGinkgoLeafGeometry(0.42);
  const redLeafM = createCelMaterial({ color: 0xdd4b2b, side: THREE.DoubleSide });
  const goldLeafM = createCelMaterial({ color: 0xf4bf33, side: THREE.DoubleSide });
  for (let i = 0; i < 28; i++) {
    const onFrontRight = i < 16;
    const lx = onFrontRight ? -7.0 + rng() * 2.8 : -11.4 + rng() * 7.0;
    const lz = onFrontRight ? -5.2 + rng() * 3.8 : -1.9 + rng() * 0.7;
    const ly = onFrontRight
      ? 3.42 + ((-1.10 - lz) / 4.9) * (RIDGE_Y - 3.42) + 0.08
      : 3.42 + ((-1.10 - lz) / 4.9) * (RIDGE_Y - 3.42) + 0.08;
    const isM = i % 2 === 0;
    const lf = new THREE.Mesh(isM ? roofMaple : roofGinkgo, isM ? redLeafM : goldLeafM);
    lf.position.set(lx, ly, lz);
    lf.rotation.set(-Math.PI / 2 + slopeAngleF, 0, rng() * Math.PI * 2);
    group.add(lf);
  }

  // 7. Rain Chain + Water Basin, Drying Persimmon Strings & Glass Wind Chime (4.1)
  const copperMat = createCelMaterial({ color: 0x8e563c, specularStrength: 0.55 });
  for (let c = 0; c < 13; c++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 0.11, 8, 1, true), copperMat);
    cup.position.set(-11.72, 3.22 - c * 0.23, -1.12);
    group.add(cup);
  }
  const catchBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.26, 10), sharedMats.stone);
  catchBasin.position.set(-11.72, 0.13, -1.12);
  const basinWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.23, 12),
    createCelMaterial({ color: 0x62b8d4, specularStrength: 0.7 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(-11.72, 0.25, -1.12);
  group.add(catchBasin, basinWater);

  // Hanging Strings of Drying Persimmons (一串串正在晾晒的柿子)
  const persimmonMat = createCelMaterial({ color: 0xeb6e24, rimStrength: 0.35 });
  const persimmonSpots = [-7.1, -6.55, -5.95, -5.35];
  persimmonSpots.forEach((px, idx) => {
    const pString = new THREE.Group();
    pString.position.set(px, 3.34, -1.24);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.86, 4), cutWoodEnd);
    cord.position.y = -0.43;
    pString.add(cord);
    for (let k = 0; k < 4; k++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), persimmonMat);
      fruit.scale.y = 0.82;
      fruit.position.y = -0.18 - k * 0.19;
      addSilhouetteOutline(fruit, { thickness: 0.007 });
      pString.add(fruit);
    }
    group.add(pString);
    swayItems.push({ obj: pString, kind: 'persimmon', phase: idx * 0.9, amp: 0.09 });
  });

  // Glass Wind Chime (风铃) hanging by the open veranda doorway
  const chimePivot = new THREE.Group();
  chimePivot.position.set(-8.15, 3.34, -1.26);
  const bellGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
    glassMat
  );
  bellGlass.position.y = -0.18;
  const tanzaku = new THREE.Mesh(
    new THREE.PlaneGeometry(0.055, 0.24),
    createCelMaterial({ color: 0x7bc2dc, side: THREE.DoubleSide })
  );
  tanzaku.position.y = -0.38;
  const chimeCord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.36, 4), darkWood);
  chimeCord.position.y = -0.18;
  chimePivot.add(chimeCord, bellGlass, tanzaku);
  group.add(chimePivot);
  swayItems.push({ obj: chimePivot, kind: 'windchime', phase: 0.4, amp: 0.22 });

  // 8. Engawa Props: Brass Telescope on Tripod, Half-Rolled Sudare Blind, Bangasa Umbrella, Chestnut Basket (4.2)
  const scopeGroup = new THREE.Group();
  scopeGroup.position.set(-4.82, FLOOR_Y + 0.06, -2.02);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 1.05, 6), darkWood);
    leg.position.set(Math.cos(a) * 0.18, 0.48, Math.sin(a) * 0.18);
    leg.rotation.z = -Math.cos(a) * 0.22;
    leg.rotation.x = Math.sin(a) * 0.22;
    scopeGroup.add(leg);
  }
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 8), brassMat);
  mount.position.y = 1.02;
  scopeGroup.add(mount);

  const tubePivot = new THREE.Group();
  tubePivot.position.y = 1.12;
  tubePivot.rotation.y = -0.55;
  tubePivot.rotation.x = -0.48; // aimed up at the clear autumn sky!
  const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.92, 12), brassMat);
  mainTube.rotation.x = Math.PI / 2;
  addSilhouetteOutline(mainTube, { thickness: 0.008 });
  const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.22, 8), brassMat);
  eyepiece.rotation.x = Math.PI / 2;
  eyepiece.position.z = -0.54;
  const finder = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.32, 8), brassMat);
  finder.rotation.x = Math.PI / 2;
  finder.position.set(0.06, 0.065, -0.15);
  tubePivot.add(mainTube, eyepiece, finder);
  scopeGroup.add(tubePivot);
  group.add(scopeGroup);

  // Half-rolled Bamboo Sudare Blind on Right Engawa
  const sudareMat = createCelMaterial({ color: 0xc8a968, translucency: 0.35, side: THREE.DoubleSide });
  const sudareSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.95), sudareMat);
  sudareSheet.rotation.y = Math.PI / 2;
  sudareSheet.position.set(-4.38, 2.86, -7.85);
  const sudareRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.48, 10), sudareMat);
  sudareRoll.rotation.x = Math.PI / 2;
  sudareRoll.position.set(-4.36, 2.38, -7.85);
  group.add(sudareSheet, sudareRoll);

  // Leaning Oiled-Paper Umbrella (油纸伞) & Chestnut/Pinecone Bamboo Basket (竹篮)
  const bangasa = new THREE.Group();
  const umbBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 1.02, 12),
    createCelMaterial({ color: 0xc4432d })
  );
  umbBody.rotation.x = Math.PI;
  umbBody.position.y = 0.56;
  const umbHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 6), darkWood);
  umbHandle.position.y = 0.59;
  bangasa.add(umbBody, umbHandle);
  bangasa.position.set(-5.48, FLOOR_Y + 0.06, -8.65);
  bangasa.rotation.z = -0.18;
  group.add(bangasa);

  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.17, 0.18, 12),
    createCelMaterial({ color: 0xb99153 })
  );
  basket.position.set(-5.18, FLOOR_Y + 0.15, -8.25);
  group.add(basket);
  const nutMat = createCelMaterial({ color: 0x62361e, specularStrength: 0.4 });
  for (let n = 0; n < 11; n++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.046, 7, 6), nutMat);
    const na = n * 1.9;
    const nr = (n % 3) * 0.055;
    nut.position.set(-5.18 + Math.cos(na) * nr, FLOOR_Y + 0.24 + (n > 7 ? 0.04 : 0), -8.25 + Math.sin(na) * nr);
    group.add(nut);
  }

  // 9. Engawa Flower Stall (6. 檐廊上的花摊 — 7 Distinct Cut Flower Species, Buckets, Crates, Tools, Dried Flowers & Sign)
  const stall = new THREE.Group();
  stall.position.set(-10.05, FLOOR_Y + 0.06, -2.18);

  // Old Wooden Table with Two Drawers
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.06, 0.68), engawaWood);
  tableTop.position.y = 0.66;
  tableTop.castShadow = true;
  addInkEdges(tableTop, { opacity: 0.35 });
  stall.add(tableTop);

  for (const lx of [-0.88, 0.88]) {
    for (const lz of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 0.06), darkWood);
      leg.position.set(lx, 0.32, lz);
      stall.add(leg);
    }
  }
  for (const dx of [-0.44, 0.44]) {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.62), darkWood);
    drawer.position.set(dx, 0.56, 0);
    addInkEdges(drawer, { opacity: 0.32 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), brassMat);
    knob.position.set(dx, 0.56, 0.33);
    stall.add(drawer, knob);
  }

  // 7 Galvanized Tin Buckets & Wooden Crates holding ALL 7 required flower species!
  // ('rose', 'ranunculus', 'anemone', 'dahlia', 'cosmos', 'chrysanthemum', 'lavender')
  const bucketSpecs = [
    { species: 'rose', x: -0.68, y: 0.69, z: -0.08, h: 0.26, r: 0.12 },
    { species: 'ranunculus', x: -0.26, y: 0.69, z: 0.06, h: 0.23, r: 0.11 },
    { species: 'anemone', x: 0.14, y: 0.69, z: -0.10, h: 0.25, r: 0.11 },
    { species: 'lavender', x: 0.56, y: 0.69, z: -0.06, h: 0.27, r: 0.11 },
    // On floor / wooden crate in front & under table
    { species: 'dahlia', x: -1.12, y: 0.22, z: 0.16, h: 0.30, r: 0.135, onCrate: true },
    { species: 'cosmos', x: -0.45, y: 0.0, z: 0.42, h: 0.32, r: 0.13 },
    { species: 'chrysanthemum', x: 0.22, y: 0.0, z: 0.44, h: 0.30, r: 0.135 }
  ];

  bucketSpecs.forEach((bs, idx) => {
    if (bs.onCrate) {
      const cr = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.22, 0.36),
        createCelMaterial({ color: 0xa47d54 })
      );
      cr.position.set(bs.x, 0.11, bs.z);
      addInkEdges(cr, { opacity: 0.35 });
      stall.add(cr);
    }
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(bs.r, bs.r * 0.78, bs.h, 14),
      tinMat
    );
    bucket.position.set(bs.x, bs.y + bs.h * 0.5, bs.z);
    bucket.castShadow = true;
    addSilhouetteOutline(bucket, { thickness: 0.009 });
    stall.add(bucket);

    const bouquet = createFlowerBouquet(bs.species, 8, 600 + idx * 17);
    bouquet.position.set(bs.x, bs.y + bs.h * 0.72, bs.z);
    stall.add(bouquet);
    swayItems.push({ obj: bouquet, kind: 'bouquet', phase: idx * 0.8, amp: 0.08 });
  });

  // Watering Can (喷壶), Shears (花剪), Hemp Twine (麻绳), Kraft Paper (牛皮纸) on table
  const canMat = createCelMaterial({ color: 0x528265, specularStrength: 0.45 });
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.17, 10), canMat);
  canBody.position.set(0.80, 0.775, 0.14);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.20, 6), canMat);
  canSpout.position.set(0.89, 0.82, 0.14);
  canSpout.rotation.z = -0.65;
  stall.add(canBody, canSpout);

  const kraftPaper = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.22),
    createCelMaterial({ color: 0xcfa775, side: THREE.DoubleSide })
  );
  kraftPaper.rotation.set(-Math.PI / 2, 0, 0.22);
  kraftPaper.position.set(0.42, 0.695, 0.18);
  const twineSpool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.07, 8),
    createCelMaterial({ color: 0xb59564 })
  );
  twineSpool.position.set(0.62, 0.725, 0.20);
  // Shears
  const shear1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.018), tinMat);
  shear1.position.set(0.38, 0.702, 0.18);
  shear1.rotation.y = 0.35;
  const shear2 = shear1.clone();
  shear2.rotation.y = 0.05;
  stall.add(kraftPaper, twineSpool, shear1, shear2);

  // Scattered Fallen Petals & Snipped Green Stems on Engawa Floor (6. 地上落着几片花瓣和剪下的枝叶)
  const petalColors = [0xd43737, 0xf27d32, 0x8772d8, 0xf2bc33, 0x4f7a3c];
  for (let p = 0; p < 18; p++) {
    const pet = new THREE.Mesh(
      new THREE.CircleGeometry(p % 4 === 0 ? 0.045 : 0.028, 6),
      createCelMaterial({ color: petalColors[p % petalColors.length], side: THREE.DoubleSide })
    );
    if (p % 4 === 0) pet.scale.set(2.2, 0.35, 1); // snipped leaf/stem
    pet.rotation.set(-Math.PI / 2, 0, rng() * Math.PI * 2);
    pet.position.set(-1.1 + rng() * 2.1, 0.008, 0.22 + rng() * 0.48);
    stall.add(pet);
  }

  // Handwritten Wooden Sign Board in Front of Flower Stall (6. 桌前立着一块手写的小木牌)
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.52, 0.04),
    createCelMaterial({ map: textures.flowerSign, color: 0xffffff })
  );
  signBoard.position.set(0.86, 0.26, 0.45);
  signBoard.rotation.set(-0.18, -0.24, -0.04);
  addInkEdges(signBoard, { opacity: 0.4 });
  stall.add(signBoard);

  group.add(stall);

  // Upside-Down Hanging Dried Flower Bundles under the Front Eave above the Flower Stall (6. 屋檐下倒挂着几束干花)
  for (let d = 0; d < 4; d++) {
    const dryPivot = new THREE.Group();
    dryPivot.position.set(-10.85 + d * 0.52, 3.36, -1.32);
    const dryBouquet = createFlowerBouquet(d % 2 === 0 ? 'lavender' : 'rose', 5, 720 + d);
    dryBouquet.rotation.x = Math.PI; // upside down!
    dryBouquet.scale.setScalar(0.85);
    dryPivot.add(dryBouquet);
    group.add(dryPivot);
    swayItems.push({ obj: dryPivot, kind: 'driedflower', phase: d * 1.1, amp: 0.09 });
  }

  return group;
}
