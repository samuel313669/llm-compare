import * as THREE from '../vendor/three.module.min.js';
import {
  createCelMaterial,
  createStarPlanetMaterial,
  addInkEdges,
  addSilhouetteOutline
} from '../materials/toonShader.js';
import { seededRng, createMapleLeafGeometry } from '../utils/geomHelpers.js';

export function buildStudioInterior(textures, sharedMats) {
  const rng = seededRng(7505);
  const group = new THREE.Group();
  group.name = 'StudioInterior';

  const Y0 = 0.955; // Tatami top surface
  const darkWood = sharedMats.darkWood;
  const medWood = createCelMaterial({ map: textures.woodPlank, color: 0x9b6b45, specularStrength: 0.35 });
  const brassMat = sharedMats.brass;
  const engravedBrassMat = createCelMaterial({
    map: textures.armillaryBrass,
    color: 0xf4cc70,
    specularStrength: 0.85,
    specularColor: 0xfff7dc,
    shininess: 64,
    rimStrength: 0.38
  });
  const warmLampMat = sharedMats.warmPaperGlow;
  const porcelainMat = createCelMaterial({ color: 0xf4efe6, specularStrength: 0.55 });
  const ironMat = createCelMaterial({ color: 0x2f2d33, specularStrength: 0.35 });

  // =========================================================================
  // 5.1 CENTERPIECE: THE STAR-GLOBE (观星球) at (-8.7, Y0, -6.0)
  // =========================================================================
  const starGroup = new THREE.Group();
  starGroup.position.set(-8.7, Y0, -6.0);

  // Carved octagonal wood-and-brass pedestal (雕花基座)
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.14, 8), darkWood);
  pedBase.position.y = 0.07;
  pedBase.castShadow = true;
  const pedBrassTrim1 = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.06, 8), brassMat);
  pedBrassTrim1.position.y = 0.17;
  const pedColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.52, 8), darkWood);
  pedColumn.position.y = 0.46;
  pedColumn.castShadow = true;
  // Decorative carved ribs around pedestal column
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.07), brassMat);
    fin.position.set(Math.cos(a) * 0.25, 0.46, Math.sin(a) * 0.25);
    fin.rotation.y = -a;
    starGroup.add(fin);
  }
  const pedCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.12, 8), darkWood);
  pedCap.position.y = 0.78;
  // Brass cradle arc holding the armillary sphere
  const cradleArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.032, 8, 28, Math.PI),
    brassMat
  );
  cradleArc.rotation.z = Math.PI;
  cradleArc.position.y = 1.22;
  starGroup.add(pedBase, pedBrassTrim1, pedColumn, pedCap, cradleArc);

  // Nested 4 Engraved Brass Armillary Rings (多环相套的黄铜浑天仪)
  const starCenterY = 1.24;
  const ringRadii = [0.60, 0.52, 0.44, 0.36];
  const starRings = [];
  ringRadii.forEach((rad, idx) => {
    const ringPivot = new THREE.Group();
    ringPivot.position.y = starCenterY;
    // Flat engraved brass band cylinder + fine rim toruses
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad, 0.055 - idx * 0.004, 36, 1, true),
      engravedBrassMat
    );
    band.material.side = THREE.DoubleSide;
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.011, 6, 36), brassMat);
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = 0.026;
    const rimBot = rimTop.clone();
    rimBot.position.y = -0.026;
    ringPivot.add(band, rimTop, rimBot);
    starGroup.add(ringPivot);
    starRings.push(ringPivot);
  });

  // Glowing Celestial Planet Core with animated flowing light shader
  const planetMat = createStarPlanetMaterial();
  const starPlanet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 20), planetMat);
  starPlanet.position.y = starCenterY;
  starGroup.add(starPlanet);

  // Soft outer cyan-gold glow shell
  const starHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x7ce2ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  starHalo.position.y = starCenterY;
  starGroup.add(starHalo);

  // Real indoor point light casting cool blue-gold illumination
  const starLight = new THREE.PointLight(0x7fd8ff, 1.4, 6.0, 1.6);
  starLight.position.set(0, starCenterY, 0);
  starGroup.add(starLight);

  // 4 Miniature Orbiting Starlets/Moons (几颗小星体绕着它运行)
  const starMoons = [];
  const moonColors = [0xffe79b, 0x8be8ff, 0xffc682, 0xb6f0ff];
  for (let m = 0; m < 4; m++) {
    const orbitPivot = new THREE.Group();
    orbitPivot.position.y = starCenterY;
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.028 + (m % 2) * 0.01, 10, 8),
      new THREE.MeshBasicMaterial({ color: moonColors[m] })
    );
    const orbitR = 0.29 + m * 0.075;
    moon.position.x = orbitR;
    orbitPivot.add(moon);
    starGroup.add(orbitPivot);
    starMoons.push({ pivot: orbitPivot, mesh: moon, radius: orbitR, speed: 0.85 - m * 0.16, tilt: 0.35 * (m - 1.5) });
  }

  // Floating Stardust Motes around the Star-Globe + Coplanar Alignment Expanding Pulse Ring (13.5)
  const motePositions = new Float32Array(42 * 3);
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const el = (rng() - 0.5) * Math.PI;
    const r = 0.34 + rng() * 0.52;
    motePositions[i * 3] = Math.cos(a) * Math.cos(el) * r;
    motePositions[i * 3 + 1] = Math.sin(el) * r;
    motePositions[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
  }
  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const stardustCloud = new THREE.Points(
    moteGeom,
    new THREE.PointsMaterial({
      color: 0xbaf2ff,
      size: 0.045,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  stardustCloud.position.y = starCenterY;
  starGroup.add(stardustCloud);

  // Expanding pulse ring of light points when all armillary rings align!
  const pulsePos = new Float32Array(32 * 3);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    pulsePos[i * 3] = Math.cos(a);
    pulsePos[i * 3 + 1] = (rng() - 0.5) * 0.08;
    pulsePos[i * 3 + 2] = Math.sin(a);
  }
  const pulseGeom = new THREE.BufferGeometry();
  pulseGeom.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  const pulseMat = new THREE.PointsMaterial({
    color: 0xffe9a6,
    size: 0.065,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const pulseRing = new THREE.Points(pulseGeom, pulseMat);
  pulseRing.position.y = starCenterY;
  starGroup.add(pulseRing);

  // Low Side Stand with Astrolabe (星盘), Hourglass (沙漏) & Sextant (六分仪) beside pedestal
  const instStand = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.42), darkWood);
  instStand.position.set(0.78, 0.12, -0.14);
  addInkEdges(instStand, { opacity: 0.35 });
  starGroup.add(instStand);

  // Astrolabe
  const astrolabe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), engravedBrassMat);
  astrolabe.position.set(0.63, 0.255, -0.16);
  // Hourglass
  const hgTop = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 10), createCelMaterial({ color: 0xd9eef5, specularStrength: 0.6 }));
  hgTop.rotation.x = Math.PI;
  hgTop.position.set(0.82, 0.34, -0.20);
  const hgBot = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 10), createCelMaterial({ color: 0xe7c888 }));
  hgBot.position.set(0.82, 0.285, -0.20);
  const hgCap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 10), brassMat);
  hgCap1.position.set(0.82, 0.248, -0.20);
  const hgCap2 = hgCap1.clone();
  hgCap2.position.y = 0.388;
  // Sextant
  const sextantArc = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.012, 6, 12, Math.PI * 0.45), brassMat);
  sextantArc.rotation.x = Math.PI / 2;
  sextantArc.position.set(0.94, 0.26, -0.06);
  const sextantArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.016), brassMat);
  sextantArm.position.set(0.96, 0.265, -0.03);
  sextantArm.rotation.y = 0.5;
  starGroup.add(astrolabe, hgTop, hgBot, hgCap1, hgCap2, sextantArc, sextantArm);

  group.add(starGroup);

  // =========================================================================
  // 5.2 PAINTING CORNER (画画的角落) near Open Doorway (-6.95, Y0, -3.72)
  // =========================================================================
  const paintGroup = new THREE.Group();
  paintGroup.position.set(-6.95, Y0, -3.72);
  paintGroup.rotation.y = -0.45; // Angled toward the open doorway & viewer

  // Wooden A-Frame Easel + Half-Finished Courtyard/Torii Canvas
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.52, 0.045), medWood);
  legL.position.set(-0.26, 0.74, 0);
  legL.rotation.z = -0.10;
  legL.rotation.x = -0.12;
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.52, 0.045), medWood);
  legR.position.set(0.26, 0.74, 0);
  legR.rotation.z = 0.10;
  legR.rotation.x = -0.12;
  const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.50, 0.045), medWood);
  legBack.position.set(0, 0.72, -0.34);
  legBack.rotation.x = 0.28;
  const easelTray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.09), darkWood);
  easelTray.position.set(0, 0.72, 0.05);
  paintGroup.add(legL, legR, legBack, easelTray);

  const canvasBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.62, 0.032),
    createCelMaterial({ map: textures.easelPainting, color: 0xffffff })
  );
  canvasBoard.position.set(0, 1.04, -0.02);
  canvasBoard.rotation.x = -0.12;
  canvasBoard.castShadow = true;
  addInkEdges(canvasBoard, { opacity: 0.4 });
  paintGroup.add(canvasBoard);

  // Paint-Tube Wooden Box, Watercolor Pan Box, Palette, Cloudy Brush-Rinse Jar & Brush Pot
  const paintBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.26), medWood);
  paintBox.position.set(0.54, 0.05, 0.16);
  addInkEdges(paintBox, { opacity: 0.35 });
  paintGroup.add(paintBox);
  const tubeColors = [0xd6452b, 0xf2be36, 0x3b7ec2, 0x529648, 0xf5efe4, 0x7c54b8];
  for (let t = 0; t < 8; t++) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.022, 0.09, 7),
      createCelMaterial({ color: tubeColors[t % tubeColors.length] })
    );
    tube.rotation.z = Math.PI / 2;
    tube.rotation.y = (t % 3) * 0.25;
    tube.position.set(0.44 + (t % 4) * 0.065, 0.11, 0.11 + Math.floor(t / 4) * 0.09);
    paintGroup.add(tube);
  }

  // Watercolor pan box
  const wcBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.14), porcelainMat);
  wcBox.position.set(0.52, 0.014, -0.14);
  paintGroup.add(wcBox);
  for (let w = 0; w < 6; w++) {
    const pan = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.012, 0.045),
      createCelMaterial({ color: tubeColors[w] })
    );
    pan.position.set(0.43 + w * 0.036, 0.028, -0.14);
    paintGroup.add(pan);
  }

  // Paint-daubed wooden Palette
  const palette = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.016, 14), medWood);
  palette.scale.set(1.25, 1.0, 0.85);
  palette.position.set(0.24, 0.01, 0.34);
  paintGroup.add(palette);
  for (let d = 0; d < 5; d++) {
    const dab = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 6, 5),
      createCelMaterial({ color: tubeColors[d] })
    );
    dab.scale.y = 0.4;
    const da = d * 1.1;
    dab.position.set(0.24 + Math.cos(da) * 0.09, 0.022, 0.34 + Math.sin(da) * 0.07);
    paintGroup.add(dab);
  }

  // Cloudy Brush-Rinse Jar + Half-Washed Brush (5.2 & 5.6 水已经洗浑的笔洗、洗到一半的画笔)
  const rinseJar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.062, 0.14, 12),
    createCelMaterial({ color: 0xa2b6b0, transparent: true, opacity: 0.78, specularStrength: 0.5 })
  );
  rinseJar.position.set(-0.42, 0.07, 0.24);
  const washBrush = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.26, 6), darkWood);
  washBrush.position.set(-0.41, 0.14, 0.24);
  washBrush.rotation.z = 0.24;
  paintGroup.add(rinseJar, washBrush);

  // Brush Pot with Brushes of Varying Lengths + Pencils & Eraser Shavings
  const brushPot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.15, 10), porcelainMat);
  brushPot.position.set(-0.56, 0.075, 0.10);
  paintGroup.add(brushPot);
  for (let b = 0; b < 6; b++) {
    const bh = 0.20 + (b % 3) * 0.05;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, bh, 5), medWood);
    br.position.set(-0.56 + (b - 2.5) * 0.012, 0.12 + bh * 0.3, 0.10 + ((b % 2) - 0.5) * 0.02);
    br.rotation.set((b - 2.5) * 0.06, 0, (2.5 - b) * 0.07);
    paintGroup.add(br);
  }
  // Pencils & eraser shavings
  const pPencil = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), createCelMaterial({ color: 0x3b6e52 }));
  pPencil.rotation.z = Math.PI / 2;
  pPencil.position.set(-0.36, 0.008, 0.42);
  paintGroup.add(pPencil);
  for (let e = 0; e < 6; e++) {
    const crumb = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.006, 0.008), porcelainMat);
    crumb.position.set(-0.30 + e * 0.018, 0.005, 0.45 + (e % 2) * 0.016);
    paintGroup.add(crumb);
  }

  group.add(paintGroup);

  // Scattered Sketches on Tatami — including One Hinged Corner that Lifts in a Wind Gust! (5.2 & 13.3 地上的画稿被掀起一角)
  const sketchTexList = [textures.sketchMaple, textures.sketchTorii, textures.sketchStars];
  [
    [-7.85, -3.55, 0.25, 0],
    [-7.35, -4.45, -0.4, 1],
    [-6.45, -4.55, 0.65, 2]
  ].forEach(([sx, sz, rot, tIdx]) => {
    const sk = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.25),
      createCelMaterial({ map: sketchTexList[tIdx], color: 0xffffff, side: THREE.DoubleSide })
    );
    sk.rotation.set(-Math.PI / 2, 0, rot);
    sk.position.set(sx, Y0 + 0.008, sz);
    group.add(sk);
  });

  // Special Wind-Lifting Sketch right near the open doorway (-7.72, Y0 + 0.01, -3.22)
  const gustSketchBase = new THREE.Group();
  gustSketchBase.position.set(-7.72, Y0 + 0.01, -3.22);
  gustSketchBase.rotation.y = 0.22;
  const halfSheetMat = createCelMaterial({ map: textures.sketchMaple, color: 0xffffff, side: THREE.DoubleSide });
  const fixedHalf = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.25), halfSheetMat);
  fixedHalf.rotation.x = -Math.PI / 2;
  fixedHalf.position.x = -0.09;
  const liftingSketchCorner = new THREE.Group();
  const flapHalf = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.25), halfSheetMat);
  flapHalf.rotation.x = -Math.PI / 2;
  flapHalf.position.x = 0.09;
  liftingSketchCorner.add(flapHalf);
  gustSketchBase.add(fixedHalf, liftingSketchCorner);
  group.add(gustSketchBase);

  // Wall-Taped Sketches + Leaning Frames + Paper Rolls + Paint-Stained Apron & Scarf on Wall Hooks (5.2 & 5.6)
  const tapeMat = createCelMaterial({ color: 0xe6d3a3 });
  [
    [-5.77, 2.15, -4.65, 0],
    [-5.77, 2.42, -5.02, 1],
    [-5.77, 1.85, -4.95, 2]
  ].forEach(([wx, wy, wz, tIdx]) => {
    const ws = new THREE.Mesh(
      new THREE.PlaneGeometry(0.30, 0.22),
      createCelMaterial({ map: sketchTexList[tIdx], color: 0xffffff })
    );
    ws.rotation.y = -Math.PI / 2;
    ws.position.set(wx, wy, wz);
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.025), tapeMat);
    tape.rotation.y = -Math.PI / 2;
    tape.position.set(wx - 0.003, wy + 0.11, wz);
    group.add(ws, tape);
  });

  // Leaning picture frames & rolled paper cylinder basket against rear-right wall
  const leanFrame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.48), medWood);
  leanFrame.position.set(-5.82, Y0 + 0.30, -4.45);
  leanFrame.rotation.z = -0.14;
  addInkEdges(leanFrame, { opacity: 0.35 });
  group.add(leanFrame);

  const rollBin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.36, 10), medWood);
  rollBin.position.set(-5.90, Y0 + 0.18, -3.95);
  group.add(rollBin);
  for (let r = 0; r < 4; r++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 8), porcelainMat);
    roll.position.set(-5.90 + (r - 1.5) * 0.035, Y0 + 0.32, -3.95 + ((r % 2) - 0.5) * 0.04);
    roll.rotation.z = (r - 1.5) * 0.06;
    group.add(roll);
  }

  // Paint-Stained Apron & Knitted Scarf hanging on wall hooks (5.2 围裙 & 5.6 围巾)
  const apron = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.68, 6),
    createCelMaterial({ color: 0x6e8094 })
  );
  apron.scale.z = 0.25;
  apron.position.set(-6.55, Y0 + 1.52, -9.06);
  const apronStain = new THREE.Mesh(new THREE.CircleGeometry(0.04, 7), createCelMaterial({ color: 0xd95634 }));
  apronStain.position.set(-6.53, Y0 + 1.42, -9.01);
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.72, 0.04),
    createCelMaterial({ color: 0xc84a32 })
  );
  scarf.position.set(-6.95, Y0 + 1.54, -9.06);
  scarf.rotation.z = 0.05;
  group.add(apron, apronStain, scarf);

  // =========================================================================
  // 5.3 TEA SEATING & HIBACHI (茶席与火钵) at (-10.35, Y0, -4.35)
  // =========================================================================
  const teaGroup = new THREE.Group();
  teaGroup.position.set(-10.35, Y0, -4.35);

  // Low Dark-Wood Chabudai Table
  const chabuTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.055, 24), darkWood);
  chabuTop.position.y = 0.30;
  chabuTop.castShadow = true;
  addSilhouetteOutline(chabuTop, { thickness: 0.011 });
  teaGroup.add(chabuTop);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.055), darkWood);
    leg.position.set(Math.cos(a) * 0.48, 0.14, Math.sin(a) * 0.48);
    teaGroup.add(leg);
  }

  // 3 Plump Zabuton Cushions (Cat sleeps on the +Z cushion!)
  const cushionColors = [0xb64234, 0x3f5e7e, 0xc68838];
  [
    [0, 0.85, 0.08],     // front cushion -> cat's napping spot (-10.35, Y0, -3.50)!
    [-0.86, -0.10, -0.2],
    [0.12, -0.86, 0.15]
  ].forEach(([zx, zz, rot], idx) => {
    const zab = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.085, 0.56),
      createCelMaterial({ color: cushionColors[idx], rimStrength: 0.22 })
    );
    zab.position.set(zx, 0.042, zz);
    zab.rotation.y = rot;
    zab.castShadow = true;
    addSilhouetteOutline(zab, { thickness: 0.01 });
    teaGroup.add(zab);
  });

  // Teapot & Two Steaming Teacups
  const teapotMat = createCelMaterial({ color: 0x4b5f54, specularStrength: 0.55 });
  const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), teapotMat);
  potBody.scale.y = 0.78;
  potBody.position.set(-0.14, 0.39, -0.08);
  const potSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.09, 7), teapotMat);
  potSpout.position.set(-0.04, 0.41, -0.08);
  potSpout.rotation.z = -0.8;
  const potHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 6), medWood);
  potHandle.rotation.x = Math.PI / 2;
  potHandle.position.set(-0.14, 0.41, -0.21);
  teaGroup.add(potBody, potSpout, potHandle);

  [
    [-0.08, 0.16],
    [0.12, 0.06]
  ].forEach(([cx, cz]) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.068, 10), porcelainMat);
    cup.position.set(cx, 0.36, cz);
    const teaSurf = new THREE.Mesh(
      new THREE.CircleGeometry(0.039, 10),
      createCelMaterial({ color: 0x8db255, specularStrength: 0.6 })
    );
    teaSurf.rotation.x = -Math.PI / 2;
    teaSurf.position.set(cx, 0.392, cz);
    teaGroup.add(cup, teaSurf);
  });

  // Plate of Wagashi + Basket of Mikan Oranges + Cut Slice of the Blue Fruit Tart! (5.3 一小块切好的水果塔)
  const wagashiPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.018, 12), darkWood);
  wagashiPlate.position.set(0.24, 0.338, -0.18);
  const w1 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 7), createCelMaterial({ color: 0xf1a8b8 }));
  w1.scale.y = 0.72;
  w1.position.set(0.21, 0.368, -0.19);
  const w2 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 7), createCelMaterial({ color: 0x91b868 }));
  w2.scale.y = 0.72;
  w2.position.set(0.28, 0.368, -0.16);
  teaGroup.add(wagashiPlate, w1, w2);

  // Basket of Mikan Oranges
  const mikanBasket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.065, 10), medWood);
  mikanBasket.position.set(-0.32, 0.36, -0.22);
  teaGroup.add(mikanBasket);
  const orangeMat = createCelMaterial({ color: 0xf28222, rimStrength: 0.3 });
  for (let o = 0; o < 4; o++) {
    const org = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 7), orangeMat);
    org.scale.y = 0.85;
    org.position.set(-0.32 + ((o % 2) - 0.5) * 0.075, 0.40 + (o > 2 ? 0.035 : 0), -0.22 + (Math.floor(o / 2) - 0.5) * 0.065);
    teaGroup.add(org);
  }

  // Porcelain Saucer with a Miniature Cut Slice of the Blue-Jelly & Lime Fruit Tart!
  const tartSaucer = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.016, 12), porcelainMat);
  tartSaucer.position.set(0.28, 0.338, 0.14);
  const miniTartCrust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.085, 0.045, 8, 1, false, 0, Math.PI * 0.36),
    createCelMaterial({ color: 0xe6a84c })
  );
  miniTartCrust.position.set(0.24, 0.365, 0.14);
  const miniTartJelly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.08, 0.042, 8, 1, false, 0, Math.PI * 0.36),
    createCelMaterial({ color: 0x4cc3df, transparent: true, opacity: 0.82, specularStrength: 0.7 })
  );
  miniTartJelly.position.set(0.24, 0.372, 0.14);
  teaGroup.add(tartSaucer, miniTartCrust, miniTartJelly);

  // Open Half-Read Book Weighed Down by Eyeglasses (5.3 桌角摊着一本读到一半的书，书上压着一副眼镜)
  const openBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.025, 0.16),
    createCelMaterial({ map: textures.openNotebook, color: 0xffffff })
  );
  openBook.position.set(-0.32, 0.342, 0.22);
  openBook.rotation.y = 0.35;
  addInkEdges(openBook, { opacity: 0.35 });
  teaGroup.add(openBook);

  const glasses = new THREE.Group();
  glasses.position.set(-0.32, 0.362, 0.22);
  glasses.rotation.y = 0.55;
  const lensL = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 12), brassMat);
  lensL.rotation.x = Math.PI / 2;
  lensL.position.x = -0.034;
  const lensR = lensL.clone();
  lensR.position.x = 0.034;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.004), brassMat);
  glasses.add(lensL, lensR, bridge);
  teaGroup.add(glasses);

  // Ceramic Hibachi Brazier + Cast-Iron Tetsubin Kettle beside table (5.3 火钵与铁壶)
  const hibachi = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.20, 0.30, 14),
    createCelMaterial({ color: 0x3b6775, specularStrength: 0.6 })
  );
  hibachi.position.set(0.86, 0.15, 0.18);
  hibachi.castShadow = true;
  addSilhouetteOutline(hibachi, { thickness: 0.011 });
  const ashBed = new THREE.Mesh(new THREE.CircleGeometry(0.20, 12), createCelMaterial({ color: 0xc9c3ba }));
  ashBed.rotation.x = -Math.PI / 2;
  ashBed.position.set(0.86, 0.295, 0.18);
  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 7, 5),
    new THREE.MeshBasicMaterial({ color: 0xff6b2b })
  );
  ember.scale.y = 0.35;
  ember.position.set(0.86, 0.30, 0.18);

  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), ironMat);
  kettle.scale.y = 0.76;
  kettle.position.set(0.86, 0.40, 0.18);
  addSilhouetteOutline(kettle, { thickness: 0.009 });
  const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.011, 6, 14, Math.PI), ironMat);
  kHandle.position.set(0.86, 0.47, 0.18);
  const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.09, 7), ironMat);
  kSpout.position.set(0.97, 0.42, 0.18);
  kSpout.rotation.z = -0.75;
  teaGroup.add(hibachi, ashBed, ember, kettle, kHandle, kSpout);

  group.add(teaGroup);

  // =========================================================================
  // 5.4 STARGAZING & READING CORNER (观星与读书的角落) at Rear-Left (-10.65, Y0, -7.8)
  // =========================================================================
  const studyGroup = new THREE.Group();
  studyGroup.position.set(-10.55, Y0, -7.75);

  // Low Wooden Writing Desk
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.055, 0.66), medWood);
  deskTop.position.y = 0.36;
  deskTop.castShadow = true;
  addInkEdges(deskTop, { opacity: 0.36 });
  const deskPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.60), darkWood);
  deskPanelL.position.set(-0.58, 0.17, 0);
  const deskPanelR = deskPanelL.clone();
  deskPanelR.position.x = 0.58;
  studyGroup.add(deskTop, deskPanelL, deskPanelR);

  // Open Observation Notebook with Animated Wind-Flipping Page! (5.4 & 13.3 笔记翻过几页)
  const notebookMat = createCelMaterial({ map: textures.openNotebook, color: 0xffffff, side: THREE.DoubleSide });
  const noteBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.26), notebookMat);
  noteBase.position.set(-0.12, 0.40, 0.05);
  studyGroup.add(noteBase);

  const flippingNotebookPage = new THREE.Group();
  flippingNotebookPage.position.set(-0.12, 0.415, 0.05);
  const pageLeaf = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.25), notebookMat);
  pageLeaf.rotation.x = -Math.PI / 2;
  pageLeaf.position.x = 0.085;
  flippingNotebookPage.add(pageLeaf);
  studyGroup.add(flippingNotebookPage);

  // Inkwell, Fountain Pen, Brass Compass, Magnifying Glass & Warm Desk Lamp
  const inkwell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.04, 0.055, 8),
    createCelMaterial({ color: 0x223254, specularStrength: 0.7 })
  );
  inkwell.position.set(0.22, 0.415, -0.08);
  const fPen = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.18, 6), darkWood);
  fPen.rotation.z = Math.PI / 2;
  fPen.rotation.y = 0.4;
  fPen.position.set(0.18, 0.395, 0.08);
  const compassL = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.14, 5), brassMat);
  compassL.rotation.z = Math.PI / 2;
  compassL.rotation.y = -0.15;
  compassL.position.set(0.34, 0.395, 0.12);
  const compassR = compassL.clone();
  compassR.rotation.y = 0.15;
  const magRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.007, 6, 16), brassMat);
  magRing.rotation.x = Math.PI / 2;
  magRing.position.set(-0.42, 0.398, 0.10);
  const magHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 6), darkWood);
  magHandle.rotation.x = Math.PI / 2;
  magHandle.position.set(-0.42, 0.398, 0.20);
  studyGroup.add(inkwell, fPen, compassL, compassR, magRing, magHandle);

  // Banker's Warm Desk Lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.03, 10), brassMat);
  lampBase.position.set(0.45, 0.40, -0.16);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), brassMat);
  lampStem.position.set(0.45, 0.54, -0.16);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.11, 10),
    createCelMaterial({ color: 0x3b865c, emissive: 0x86cfa0, emissiveIntensity: 0.32 })
  );
  lampShade.position.set(0.42, 0.67, -0.14);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), warmLampMat);
  lampBulb.position.set(0.42, 0.63, -0.14);
  studyGroup.add(lampBase, lampStem, lampShade, lampBulb);

  group.add(studyGroup);

  // Packed Bookshelf with Scrolls, Star Atlases & Terrestrial Globe on Top (-11.15, Y0, -8.82)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-10.85, Y0, -8.82);
  const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.62, 0.36), darkWood);
  shelfFrame.position.y = 0.81;
  shelfFrame.castShadow = true;
  addInkEdges(shelfFrame, { opacity: 0.38 });
  // Hollow out front look with recessed dark backing & 3 shelves packed with books
  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.50, 0.06), createCelMaterial({ color: 0x2c1c14 }));
  shelfBack.position.set(0, 0.81, 0.14);
  shelfGroup.add(shelfFrame, shelfBack);

  const bookPalette = [0xb94132, 0x345888, 0xd89c38, 0x48764c, 0x6f4b86, 0xd6c8a8];
  for (let row = 0; row < 3; row++) {
    const sy = 0.12 + row * 0.48;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.035, 0.37), medWood);
    board.position.set(0, sy, 0.01);
    shelfGroup.add(board);

    let bx = -0.56;
    let bIdx = 0;
    while (bx < 0.52) {
      const bw = 0.045 + (bIdx % 3) * 0.018;
      const bh = 0.30 + ((bIdx + row) % 4) * 0.032;
      if (row === 2 && bx > 0.18) {
        // Rolled scrolls stacked horizontally on top shelf! (卷轴)
        for (let sc = 0; sc < 3; sc++) {
          const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.30, 8), porcelainMat);
          scroll.rotation.x = Math.PI / 2;
          scroll.position.set(bx + sc * 0.08, sy + 0.06, 0.05);
          shelfGroup.add(scroll);
        }
        break;
      }
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, 0.24),
        createCelMaterial({ color: bookPalette[(bIdx + row * 2) % bookPalette.length] })
      );
      book.position.set(bx + bw * 0.5, sy + 0.02 + bh * 0.5, 0.06);
      if (bIdx === 7) book.rotation.z = 0.16;
      addInkEdges(book, { opacity: 0.25 });
      shelfGroup.add(book);
      bx += bw + 0.008;
      bIdx++;
    }
  }

  // Vintage Terrestrial Globe on Top of Bookshelf (架顶放着一只地球仪)
  const globeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 10), brassMat);
  globeStand.position.set(-0.28, 1.64, 0);
  const globeArc = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 6, 18, Math.PI * 1.2), brassMat);
  globeArc.position.set(-0.28, 1.85, 0);
  const globeBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 14, 12),
    createCelMaterial({ color: 0x5c9dc0, rimStrength: 0.35 })
  );
  globeBall.position.set(-0.28, 1.85, 0);
  globeBall.rotation.z = 0.41;
  addSilhouetteOutline(globeBall, { thickness: 0.009 });
  shelfGroup.add(globeStand, globeArc, globeBall);
  group.add(shelfGroup);

  // Wall-Mounted Star Chart, Moon-Phase Chart & Constellation Art (5.4 墙上挂着星图、月相图和星座挂画)
  const starChartWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.82, 0.025),
    createCelMaterial({ map: textures.starChart, color: 0xffffff })
  );
  starChartWall.position.set(-10.02, Y0 + 1.72, -9.07);
  addInkEdges(starChartWall, { opacity: 0.35 });

  const moonChartWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.32, 0.025),
    createCelMaterial({ map: textures.moonPhase, color: 0xffffff })
  );
  moonChartWall.position.set(-7.15, Y0 + 1.92, -9.07);
  addInkEdges(moonChartWall, { opacity: 0.35 });

  const constelArt = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.32, 0.025),
    createCelMaterial({ map: textures.sketchStars, color: 0xffffff })
  );
  constelArt.position.set(-7.15, Y0 + 1.48, -9.07);
  addInkEdges(constelArt, { opacity: 0.35 });
  group.add(starChartWall, moonChartWall, constelArt);

  // Beam-Suspended Rotating Solar-System Planetary Mobile (5.4 & 13.1 梁下悬着一组行星模型，缓缓转动)
  const planetMobile = new THREE.Group();
  planetMobile.position.set(-10.35, 3.48, -7.25);
  const mobileStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), brassMat);
  mobileStem.position.y = -0.18;
  const mobileSun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), warmLampMat);
  mobileSun.position.y = -0.38;
  planetMobile.add(mobileStem, mobileSun);

  const mobilePlanets = [
    { r: 0.24, sz: 0.032, col: 0x4b8bd4, ang: 0.2, y: -0.42 },
    { r: 0.38, sz: 0.026, col: 0xd95b3b, ang: 2.1, y: -0.48 },
    { r: 0.54, sz: 0.056, col: 0xe2ab64, ang: 4.0, y: -0.54 },
    { r: 0.70, sz: 0.046, col: 0xe7cf8a, ang: 5.3, y: -0.60, ring: true }
  ];
  for (const mp of mobilePlanets) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, mp.r, 5), brassMat);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = -mp.ang;
    arm.position.set(Math.cos(mp.ang) * mp.r * 0.5, -0.36, Math.sin(mp.ang) * mp.r * 0.5);
    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, Math.abs(mp.y + 0.36), 4), brassMat);
    drop.position.set(Math.cos(mp.ang) * mp.r, (mp.y - 0.36) * 0.5, Math.sin(mp.ang) * mp.r);
    const pl = new THREE.Mesh(
      new THREE.SphereGeometry(mp.sz, 10, 8),
      createCelMaterial({ color: mp.col, rimStrength: 0.35 })
    );
    pl.position.set(Math.cos(mp.ang) * mp.r, mp.y, Math.sin(mp.ang) * mp.r);
    if (mp.ring) {
      const sRing = new THREE.Mesh(
        new THREE.RingGeometry(mp.sz * 1.35, mp.sz * 2.1, 16),
        createCelMaterial({ color: 0xead49b, side: THREE.DoubleSide })
      );
      sRing.rotation.x = Math.PI * 0.4;
      pl.add(sRing);
    }
    planetMobile.add(arm, drop, pl);
  }
  group.add(planetMobile);

  // Vintage Pendulum Wall Clock (5.4 & 13.1 带钟摆的老挂钟)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-9.65, Y0 + 1.82, -9.06);
  const clockCase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.09), darkWood);
  addInkEdges(clockCase, { opacity: 0.4 });
  const clockDial = new THREE.Mesh(new THREE.CircleGeometry(0.105, 16), porcelainMat);
  clockDial.position.set(0, 0.10, 0.048);
  const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.075, 0.008), ironMat);
  hand1.position.set(0, 0.125, 0.052);
  const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.008), ironMat);
  hand2.position.set(0.025, 0.10, 0.052);
  const clockPendulum = new THREE.Group();
  clockPendulum.position.set(0, 0.0, 0.048);
  const pRod = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.18, 0.006), brassMat);
  pRod.position.y = -0.09;
  const pBob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 12), brassMat);
  pBob.rotation.x = Math.PI / 2;
  pBob.position.y = -0.17;
  clockPendulum.add(pRod, pBob);
  clockGroup.add(clockCase, clockDial, hand1, hand2, clockPendulum);
  group.add(clockGroup);

  // =========================================================================
  // 5.5 WASHITSU FURNISHINGS (和室陈设: 吊扇、纸灯笼、行灯、描金边柜、相机收音机、窗边绿植与红枫枝)
  // =========================================================================
  // Wooden Ceiling Fan (木质吊扇)
  const ceilingFan = new THREE.Group();
  ceilingFan.position.set(-8.7, 3.48, -4.45);
  const fanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), darkWood);
  fanRod.position.y = -0.14;
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.09, 12), brassMat);
  fanHub.position.y = -0.28;
  ceilingFan.add(fanRod, fanHub);
  for (let b = 0; b < 4; b++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (b / 4) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.018, 0.14), medWood);
    blade.position.set(0.38, -0.28, 0);
    blade.rotation.x = 0.16;
    addInkEdges(blade, { opacity: 0.3 });
    bladePivot.add(blade);
    ceilingFan.add(bladePivot);
  }
  group.add(ceilingFan);

  // Two Hanging Washi Paper Lanterns + Corner Floor Andon (两盏纸灯笼 & 行灯)
  [
    [-7.25, 3.45, -7.25],
    [-10.2, 3.45, -4.45]
  ].forEach(([lx, ly, lz]) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.44, 5), darkWood);
    cord.position.set(lx, ly - 0.22, lz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 10), warmLampMat);
    globe.scale.y = 0.85;
    globe.position.set(lx, ly - 0.48, lz);
    const rimT = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), darkWood);
    rimT.position.set(lx, ly - 0.32, lz);
    const rimB = rimT.clone();
    rimB.position.y = ly - 0.64;
    group.add(cord, globe, rimT, rimB);
  });

  // Floor Andon Lantern in Rear-Right Corner
  const andon = new THREE.Group();
  andon.position.set(-6.05, Y0, -8.72);
  const andonCore = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.56, 0.26), warmLampMat);
  andonCore.position.y = 0.32;
  const andonBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.34), darkWood);
  andonBase.position.y = 0.025;
  addInkEdges(andonCore, { color: 0x3b261b, opacity: 0.65 });
  andon.add(andonBase, andonCore);
  group.add(andon);

  // Gold Maki-e Patterned Sideboard Cabinet + Lamp, Vintage Camera, Vases & Old Radio (-6.05, Y0, -7.45)
  const sideboard = new THREE.Group();
  sideboard.position.set(-6.05, Y0, -7.45);
  const cabBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.68, 1.38),
    createCelMaterial({ color: 0x261c1a, specularStrength: 0.5 })
  );
  cabBody.position.y = 0.34;
  cabBody.castShadow = true;
  addInkEdges(cabBody, { opacity: 0.4 });
  sideboard.add(cabBody);

  // Gold Maki-e decorative motifs on sideboard doors
  for (const dz of [-0.36, 0.36]) {
    const goldMoon = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.09, 14), brassMat);
    goldMoon.rotation.y = -Math.PI / 2;
    goldMoon.position.set(-0.233, 0.36, dz);
    sideboard.add(goldMoon);
  }

  // Props on sideboard: Table Lamp, Vintage Camera, Ceramic Vases & Retro Tube Radio
  const sbLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.22, 8), darkWood);
  sbLampStem.position.set(0, 0.79, -0.46);
  const sbLampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.16, 12), warmLampMat);
  sbLampShade.position.set(0, 0.94, -0.46);

  // Vintage Rangefinder Camera (老相机)
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.15), ironMat);
  camBody.position.set(-0.04, 0.725, -0.10);
  camBody.rotation.y = -0.35;
  const camTop = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.026, 0.148), sharedMats.stone);
  camTop.position.y = 0.048;
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), brassMat);
  camLens.rotation.z = Math.PI / 2;
  camLens.position.x = -0.055;
  camBody.add(camTop, camLens);

  // Two Ceramic Vases
  const vaseA = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.22, 10), createCelMaterial({ color: 0x456b8c, specularStrength: 0.55 }));
  vaseA.position.set(0.04, 0.79, 0.18);
  const vaseB = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), createCelMaterial({ color: 0xc97b4b, specularStrength: 0.5 }));
  vaseB.position.set(-0.04, 0.745, 0.28);

  // Retro Wooden Tube Radio (旧收音机)
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.28), medWood);
  radio.position.set(0, 0.77, 0.50);
  addInkEdges(radio, { opacity: 0.4 });
  const radioDial = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.07), warmLampMat);
  radioDial.rotation.y = -Math.PI / 2;
  radioDial.position.set(-0.092, 0.80, 0.50);
  sideboard.add(sbLampStem, sbLampShade, camBody, vaseA, vaseB, radio, radioDial);
  group.add(sideboard);

  // Potted Green Plants & Ceramic Vase with Crimson Maple Branch by the Circular Window (-5.95, Y0, -5.85)
  const plantLeafMat = createCelMaterial({ color: 0x48823c, translucency: 0.4, side: THREE.DoubleSide });
  [-6.35, -5.65].forEach((pz, idx) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.15, 10), createCelMaterial({ color: 0xa45e3e }));
    pot.position.set(-5.95, Y0 + 0.075, pz);
    group.add(pot);
    for (let l = 0; l < 6; l++) {
      const la = (l / 6) * Math.PI * 2 + idx;
      const lf = new THREE.Mesh(new THREE.CircleGeometry(0.09, 7), plantLeafMat);
      lf.scale.set(1.4, 0.65, 1);
      lf.position.set(-5.95 + Math.cos(la) * 0.09, Y0 + 0.20 + (l % 2) * 0.04, pz + Math.sin(la) * 0.09);
      lf.rotation.set(-0.7, -la, 0);
      group.add(lf);
    }
  });

  // Ceramic Bottle Vase with Dramatic Red Maple Branch (一根插在陶瓶里的红枫枝)
  const mapleVase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.11, 0.28, 10),
    createCelMaterial({ color: 0x5c534b, specularStrength: 0.5 })
  );
  mapleVase.position.set(-5.94, Y0 + 0.14, -6.02);
  addSilhouetteOutline(mapleVase, { thickness: 0.009 });
  group.add(mapleVase);

  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5.94, Y0 + 0.26, -6.02),
    new THREE.Vector3(-5.98, Y0 + 0.55, -5.88),
    new THREE.Vector3(-6.12, Y0 + 0.82, -5.68)
  ]);
  const branchMesh = new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 10, 0.014, 5, false), darkWood);
  group.add(branchMesh);
  const indoorMapleGeom = createMapleLeafGeometry(0.38);
  const indoorMapleMat = createCelMaterial({ color: 0xd93f26, translucency: 0.6, side: THREE.DoubleSide });
  for (let m = 0; m < 9; m++) {
    const u = 0.35 + (m / 9) * 0.65;
    const bp = branchCurve.getPoint(u);
    const ml = new THREE.Mesh(indoorMapleGeom, indoorMapleMat);
    ml.position.set(bp.x + ((m % 3) - 1) * 0.08, bp.y + 0.04, bp.z + ((m % 2) - 0.5) * 0.09);
    ml.rotation.set(0.4 * m, m * 1.1, 0.3);
    group.add(ml);
  }

  return {
    group,
    starRings,
    starPlanet,
    starHalo,
    starLight,
    starMoons,
    stardustCloud,
    pulseRing,
    ceilingFan,
    clockPendulum,
    planetMobile,
    liftingSketchCorner,
    flippingNotebookPage,
    steamSources: [
      { pos: new THREE.Vector3(-10.43, Y0 + 0.42, -4.19), scale: 0.55, kind: 'tea' },
      { pos: new THREE.Vector3(-10.23, Y0 + 0.42, -4.29), scale: 0.48, kind: 'tea' },
      { pos: new THREE.Vector3(-9.36, Y0 + 0.47, -4.17), scale: 0.85, kind: 'kettle' }
    ],
    catSleepHome: new THREE.Vector3(-10.35, Y0 + 0.085, -3.50)
  };
}
