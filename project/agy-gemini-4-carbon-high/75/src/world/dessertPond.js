import * as THREE from '../vendor/three.module.min.js';
import {
  createCelMaterial,
  createJellyWaterMaterial,
  addInkEdges,
  addSilhouetteOutline
} from '../materials/toonShader.js';
import {
  seededRng,
  createCarambolaStarGeometry,
  createMossyRock,
  createStoneLantern,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry
} from '../utils/geomHelpers.js';
import { POND_CENTER, POND_OUTER_R, POND_WATER_R } from './baseAndTerrain.js';

/**
 * Helper to build a custom clipped circular sector/crust mesh clipped against Z <= frontClipZ
 */
function buildClippedDiscGeometry({
  radius,
  y,
  thetaStart,
  thetaEnd,
  segments = 64,
  frontClipZLocal = 2.6
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const clampPt = (r, theta) => {
    let x = Math.cos(theta) * r;
    let z = Math.sin(theta) * r;
    if (z > frontClipZLocal) {
      z = frontClipZLocal;
    }
    return [x, z];
  };

  // Center vertex (0, y, 0) is well behind frontClipZLocal (2.6)
  positions.push(0, y, 0);
  uvs.push(0.5, 0.5);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const th = thetaStart + t * (thetaEnd - thetaStart);
    const [x, z] = clampPt(radius, th);
    positions.push(x, y, z);
    uvs.push(0.5 + x / (radius * 2), 0.5 + z / (radius * 2));
  }

  for (let i = 1; i <= segments; i++) {
    indices.push(0, i + 1, i);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Helper to build the fluted wavy Golden Tart Crust Ring along an angular arc,
 * clipped cleanly against Z_local <= frontClipZLocal (2.6 -> world Z = 12.0).
 */
function buildFlutedTartRimGeometry({
  innerR = 3.55,
  outerR = 4.0,
  yBottom = -1.12,
  yTop = 0.25,
  thetaStart,
  thetaEnd,
  arcSteps = 96,
  fluteFreq = 36,
  frontClipZLocal = 2.6
}) {
  // Cross-section profile of tart wall: inner floor -> inner wall -> fluted rounded top -> outer sloped crust -> outer base
  const profile = [
    { dr: -0.05, y: yBottom + 0.18 },
    { dr: 0.0, y: 0.05 },
    { dr: 0.14, y: yTop },
    { dr: 0.34, y: yTop + 0.02 },
    { dr: 0.45, y: 0.04 },
    { dr: 0.32, y: yBottom }
  ];
  const pCount = profile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= arcSteps; i++) {
    const u = i / arcSteps;
    const th = thetaStart + u * (thetaEnd - thetaStart);
    const flute = Math.sin(th * fluteFreq) * 0.075;
    const cosT = Math.cos(th);
    const sinT = Math.sin(th);

    for (let j = 0; j < pCount; j++) {
      const pr = profile[j];
      const fluteWeight = j >= 2 && j <= 4 ? 1.0 : 0.25;
      const r = innerR + pr.dr + flute * fluteWeight;
      const x = cosT * r;
      let z = sinT * r;
      let py = pr.y + (j === 2 || j === 3 ? Math.sin(th * fluteFreq) * 0.025 : 0);
      if (z > frontClipZLocal) z = frontClipZLocal;
      positions.push(x, py, z);
      uvs.push(u * 6.0, j / (pCount - 1));
    }
  }

  for (let i = 0; i < arcSteps; i++) {
    const a = i * pCount;
    const b = (i + 1) * pCount;
    for (let j = 0; j < pCount - 1; j++) {
      indices.push(a + j, b + j, a + j + 1);
      indices.push(a + j + 1, b + j, b + j + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildDessertPond(textures, sharedMats) {
  const rng = seededRng(7507);
  const root = new THREE.Group();
  root.name = 'DessertPond';
  root.position.set(POND_CENTER.x, 0, POND_CENTER.y); // (-0.2, 0, 9.4)

  const floatingItems = [];
  const frontClipZLocal = 12.0 - POND_CENTER.y; // +2.60 -> world Z = 12.0

  const crustMat = createCelMaterial({
    map: textures.tartCrust,
    color: 0xf4c26b,
    rimStrength: 0.25,
    receiveCaustics: 0.85
  });
  const crustCutMat = createCelMaterial({
    map: textures.tartCrust,
    color: 0xe6ad53,
    rimStrength: 0.15
  });
  const silverMat = createCelMaterial({
    color: 0xdce3ec,
    specularStrength: 0.92,
    specularColor: 0xffffff,
    shininess: 72,
    rimStrength: 0.35
  });
  const jellyTopMat = createJellyWaterMaterial({ isCrossSection: false });
  const jellyCutMat = createJellyWaterMaterial({ isCrossSection: true });

  // Angular intervals:
  // Front clip chord meets R=3.95 around theta = 0.72 rad (front-right) and PI - 0.72 = 2.42 rad (front-left).
  // Missing wedge slice (切下的一角): theta in [-0.58, -0.18] rad (i.e. [2*PI - 0.58, 2*PI - 0.18]) on right-rear shore!
  const wedgeA0 = -0.58;
  const wedgeA1 = -0.18;
  const frontRightTheta = 0.73;
  const frontLeftTheta = Math.PI - 0.73;

  // Arc 1: from frontLeftTheta (2.41) counter-clockwise around rear to 2*PI + wedgeA0 (5.703)
  const rimGeomA = buildFlutedTartRimGeometry({
    innerR: POND_WATER_R,
    outerR: POND_OUTER_R,
    thetaStart: frontLeftTheta,
    thetaEnd: Math.PI * 2 + wedgeA0,
    arcSteps: 84,
    frontClipZLocal
  });
  const rimMeshA = new THREE.Mesh(rimGeomA, crustMat);
  rimMeshA.castShadow = true;
  rimMeshA.receiveShadow = true;
  addSilhouetteOutline(rimMeshA, { thickness: 0.015 });
  root.add(rimMeshA);

  // Arc 2: from wedgeA1 (-0.18) to frontRightTheta (+0.73)
  const rimGeomB = buildFlutedTartRimGeometry({
    innerR: POND_WATER_R,
    outerR: POND_OUTER_R,
    thetaStart: wedgeA1,
    thetaEnd: frontRightTheta,
    arcSteps: 26,
    frontClipZLocal
  });
  const rimMeshB = new THREE.Mesh(rimGeomB, crustMat);
  rimMeshB.castShadow = true;
  rimMeshB.receiveShadow = true;
  addSilhouetteOutline(rimMeshB, { thickness: 0.015 });
  root.add(rimMeshB);

  // Golden Tart Floor Disc (Y = -0.94, omitting the extracted wedge!)
  const floorA = new THREE.Mesh(
    buildClippedDiscGeometry({
      radius: POND_WATER_R + 0.08,
      y: -0.94,
      thetaStart: wedgeA1,
      thetaEnd: Math.PI * 2 + wedgeA0,
      segments: 72,
      frontClipZLocal
    }),
    crustMat
  );
  floorA.receiveShadow = true;
  root.add(floorA);

  // Front Cross-Section Tart Pastry Base & Side Crust Walls right on Z = +12.0 (Z_local = +2.60)
  // At Z_local = 2.60, chord half-width for R = 3.62 is sqrt(3.62^2 - 2.6^2) = 2.518; for outer R = 4.0 is 3.04
  const frontCrustBottom = new THREE.Mesh(new THREE.BoxGeometry(5.82, 0.22, 0.14), crustCutMat);
  frontCrustBottom.position.set(0, -1.05, frontClipZLocal - 0.04);
  addInkEdges(frontCrustBottom, { opacity: 0.35 });
  root.add(frontCrustBottom);

  const frontLeftCrustCut = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.36, 0.14), crustCutMat);
  frontLeftCrustCut.position.set(-2.78, -0.44, frontClipZLocal - 0.04);
  frontLeftCrustCut.rotation.z = 0.12;
  const frontRightCrustCut = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.36, 0.14), crustCutMat);
  frontRightCrustCut.position.set(2.78, -0.44, frontClipZLocal - 0.04);
  frontRightCrustCut.rotation.z = -0.12;
  root.add(frontLeftCrustCut, frontRightCrustCut);

  // Top Jelly Pond Surface (Y = +0.06, omitting the extracted wedge!)
  const waterTopMesh = new THREE.Mesh(
    buildClippedDiscGeometry({
      radius: POND_WATER_R + 0.03,
      y: 0.06,
      thetaStart: wedgeA1,
      thetaEnd: Math.PI * 2 + wedgeA0,
      segments: 72,
      frontClipZLocal: frontClipZLocal - 0.01
    }),
    jellyTopMat
  );
  waterTopMesh.renderOrder = 4;
  root.add(waterTopMesh);

  // Front Diorama Water Cross-Section Plane (3.2 水池断面: Z_local = +2.59, width 5.14, height 1.00)
  const frontWaterSection = new THREE.Mesh(new THREE.PlaneGeometry(5.16, 1.00, 24, 4), jellyCutMat);
  frontWaterSection.position.set(0, -0.44, frontClipZLocal - 0.01);
  frontWaterSection.renderOrder = 5;
  root.add(frontWaterSection);

  // Two Radial Jelly Cut-Face Walls where the pie wedge was sliced out! (7.1 切口两侧露出池水的断面)
  [wedgeA0, wedgeA1].forEach((ang) => {
    const cutPlane = new THREE.Mesh(new THREE.PlaneGeometry(POND_WATER_R, 1.00), jellyCutMat);
    const midR = POND_WATER_R * 0.5;
    cutPlane.position.set(Math.cos(ang) * midR, -0.44, Math.sin(ang) * midR);
    cutPlane.rotation.y = -ang + Math.PI / 2;
    cutPlane.renderOrder = 4;
    root.add(cutPlane);
  });

  // 2. Extracted Tart Wedge + Gleaming Silver Cake Server Bridging the Shore! (7.1)
  const wedgeMid = (wedgeA0 + wedgeA1) * 0.5; // -0.38 rad
  const wedgePullR = 0.62;
  const wedgeLiftY = 0.14;
  const wedgeGroup = new THREE.Group();
  wedgeGroup.position.set(
    Math.cos(wedgeMid) * wedgePullR,
    wedgeLiftY,
    Math.sin(wedgeMid) * wedgePullR
  );

  // Tart rim & floor of the cut slice
  const sliceRim = new THREE.Mesh(
    buildFlutedTartRimGeometry({
      innerR: POND_WATER_R,
      outerR: POND_OUTER_R,
      yBottom: -0.98,
      yTop: 0.25,
      thetaStart: wedgeA0,
      thetaEnd: wedgeA1,
      arcSteps: 14,
      frontClipZLocal: 10.0
    }),
    crustMat
  );
  sliceRim.castShadow = true;
  addSilhouetteOutline(sliceRim, { thickness: 0.013 });
  wedgeGroup.add(sliceRim);

  const sliceFloor = new THREE.Mesh(
    buildClippedDiscGeometry({
      radius: POND_WATER_R + 0.05,
      y: -0.92,
      thetaStart: wedgeA0,
      thetaEnd: wedgeA1,
      segments: 12,
      frontClipZLocal: 10.0
    }),
    crustCutMat
  );
  wedgeGroup.add(sliceFloor);

  const sliceWaterTop = new THREE.Mesh(
    buildClippedDiscGeometry({
      radius: POND_WATER_R + 0.02,
      y: 0.06,
      thetaStart: wedgeA0,
      thetaEnd: wedgeA1,
      segments: 12,
      frontClipZLocal: 10.0
    }),
    jellyTopMat
  );
  sliceWaterTop.renderOrder = 4;
  wedgeGroup.add(sliceWaterTop);

  // Two vertical jelly walls of the extracted slice
  [wedgeA0, wedgeA1].forEach((ang) => {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(POND_WATER_R, 0.98), jellyCutMat);
    sw.position.set(Math.cos(ang) * POND_WATER_R * 0.5, -0.43, Math.sin(ang) * POND_WATER_R * 0.5);
    sw.rotation.y = -ang + Math.PI / 2;
    sw.renderOrder = 4;
    wedgeGroup.add(sw);
  });

  // Silver Cake Server (银色的蛋糕铲): triangular blade under the extracted wedge + stepped neck + ornate handle bridging onto shore!
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.15, 0);
  bladeShape.lineTo(3.85, -0.68);
  bladeShape.lineTo(3.85, 0.68);
  bladeShape.closePath();
  const bladeGeom = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 });
  bladeGeom.rotateX(Math.PI / 2);

  const serverGroup = new THREE.Group();
  serverGroup.rotation.y = -wedgeMid;
  const bladeMesh = new THREE.Mesh(bladeGeom, silverMat);
  bladeMesh.position.y = -0.96;
  bladeMesh.castShadow = true;
  serverGroup.add(bladeMesh);

  // Stepped silver neck rising above the tart crust rim onto the mossy shore
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.82, -0.95, 0),
    new THREE.Vector3(4.12, -0.42, 0),
    new THREE.Vector3(4.32, 0.16, 0),
    new THREE.Vector3(4.65, 0.18, 0)
  ]);
  const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.055, 8, false), silverMat);
  neckMesh.scale.z = 2.1;
  serverGroup.add(neckMesh);

  // Ornate silver handle resting on the mossy shore like a miniature bridge
  const handleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 1.38, 12), silverMat);
  handleMesh.rotation.z = Math.PI / 2;
  handleMesh.scale.z = 1.45;
  handleMesh.position.set(5.30, 0.14, 0);
  handleMesh.castShadow = true;
  addSilhouetteOutline(handleMesh, { thickness: 0.012 });
  serverGroup.add(handleMesh);

  wedgeGroup.add(serverGroup);
  root.add(wedgeGroup);

  // Scattered Golden Pastry Crumbs around Tart Shore & Slice (7.1 岸边散着几粒酥屑)
  for (let i = 0; i < 26; i++) {
    const ca = wedgeA0 - 0.35 + rng() * 4.5;
    const cr = POND_OUTER_R + 0.12 + rng() * 0.45;
    const cz = Math.sin(ca) * cr;
    if (cz > frontClipZLocal - 0.1) continue;
    const crumb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + rng() * 0.05, 0), crustMat);
    crumb.position.set(Math.cos(ca) * cr, 0.09, cz);
    crumb.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    root.add(crumb);
  }

  // 3. Lime Slices (青柠切片: Stepping-Stone Row + Floating Lily-Pad Slices + Deep Cross-Section Slices!)
  const limeTopMat = createCelMaterial({
    map: textures.limeSlice,
    color: 0xffffff,
    translucency: 0.48,
    rimStrength: 0.25
  });
  const limeRindMat = createCelMaterial({ color: 0x4b9636, rimStrength: 0.2 });

  const makeLimeWheel = (radius, thickness = 0.055) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 20), [
      limeRindMat,
      limeTopMat,
      limeTopMat
    ]);
    body.castShadow = true;
    body.receiveShadow = true;
    addSilhouetteOutline(body, { thickness: 0.009 });
    g.add(body);
    return g;
  };

  // Row of 5 Stepping-Stone Lime Wheels bridging across the pond (7.2 几片青柠排成一列，充当过池的飞石)
  const steppingLimeCoords = [
    [-2.45, -2.15, 0.42],
    [-1.32, -2.48, 0.45],
    [-0.12, -2.55, 0.46],
    [1.08, -2.35, 0.44],
    [2.12, -1.92, 0.41]
  ];
  steppingLimeCoords.forEach(([lx, lz, lr], idx) => {
    const lw = makeLimeWheel(lr, 0.068);
    lw.position.set(lx, 0.072, lz);
    lw.rotation.y = idx * 0.85;
    root.add(lw);
    floatingItems.push({ obj: lw, baseY: 0.072, phase: idx * 1.1, amp: 0.012 });
  });

  // Additional floating & mid-water suspended lime slices (especially near front Z_local = 1.6..2.35 for cross-section visibility!)
  const extraLimes = [
    [-1.85, 0.35, 0.065, 0.52, 0.05],   // turtle basking lime!
    [0.95, 0.72, 0.062, 0.44, -0.06],   // dragonfly perching lime!
    [-0.55, 1.45, 0.060, 0.36, 0.08],
    [1.75, 1.35, 0.058, 0.32, -0.04],
    // Suspended mid-depth visible through the front pond cross-section! (3.2 悬在水中不同深度的果片)
    [-1.55, 2.22, -0.34, 0.34, 0.28],
    [0.45, 2.28, -0.56, 0.38, -0.22],
    [1.68, 2.18, -0.28, 0.30, 0.19],
    [-2.25, 1.65, -0.48, 0.29, -0.32]
  ];
  extraLimes.forEach(([lx, lz, ly, lr, tilt], idx) => {
    const lw = makeLimeWheel(lr, 0.05);
    lw.position.set(lx, ly, lz);
    lw.rotation.set(tilt, idx * 1.3, tilt * 0.7);
    root.add(lw);
    floatingItems.push({ obj: lw, baseY: ly, phase: 2.0 + idx * 0.9, amp: ly > 0 ? 0.016 : 0.008 });
  });

  // 4. Star-Shaped Carambola Slices (星形的杨桃片), Mint Leaves (薄荷叶), Blueberries (蓝莓) & Floating Leaves
  const starGeom = createCarambolaStarGeometry(0.26, 0.115, 0.042);
  const starMat = createCelMaterial({
    color: 0xf6cf46,
    translucency: 0.55,
    specularStrength: 0.35,
    rimStrength: 0.3
  });
  const starPlacements = [
    [-0.95, -0.75, 0.065, 1.0, 0.0],
    [1.45, -0.45, 0.064, 0.88, 0.5],
    [-0.15, 2.15, -0.24, 0.92, 0.35], // visible in front cross-section!
    [-1.95, 2.10, -0.64, 0.82, -0.28], // visible in front cross-section!
    [2.75, -1.15, 0.21, 0.85, 0.15]   // one perched on extracted tart wedge!
  ];
  starPlacements.forEach(([sx, sz, sy, sc, tilt], idx) => {
    const st = new THREE.Mesh(starGeom, starMat);
    st.scale.setScalar(sc);
    st.position.set(sx, sy, sz);
    st.rotation.set(tilt, idx * 1.15, tilt * 0.6);
    addSilhouetteOutline(st, { thickness: 0.009 });
    if (idx === 4) {
      wedgeGroup.add(st);
    } else {
      root.add(st);
      floatingItems.push({ obj: st, baseY: sy, phase: 0.7 + idx, amp: 0.013 });
    }
  });

  // Blueberries (蓝莓) floating and resting in water & cross-section
  const berryMat = createCelMaterial({
    color: 0x384888,
    specularStrength: 0.45,
    rimStrength: 0.35
  });
  const berryPlacements = [
    [-1.25, 0.95, 0.05],
    [-1.10, 1.12, 0.04],
    [0.52, -1.15, 0.05],
    [1.92, 0.42, 0.05],
    [-0.88, 2.32, -0.42],
    [1.12, 2.34, -0.68],
    [0.05, 2.25, -0.78],
    [2.95, -1.32, 0.12]
  ];
  berryPlacements.forEach(([bx, bz, by], idx) => {
    const bg = new THREE.Group();
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), berryMat);
    sphere.scale.y = 0.88;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.03, 5), berryMat);
    crown.position.y = 0.085;
    bg.add(sphere, crown);
    addSilhouetteOutline(sphere, { thickness: 0.008 });
    bg.position.set(bx, by, bz);
    if (idx === 7) wedgeGroup.add(bg);
    else {
      root.add(bg);
      floatingItems.push({ obj: bg, baseY: by, phase: idx * 0.8, amp: 0.012 });
    }
  });

  // Mint Leaf sprigs (薄荷叶)
  const mintMat = createCelMaterial({
    color: 0x43a85b,
    translucency: 0.45,
    side: THREE.DoubleSide
  });
  [
    [-0.32, 0.15, 0.075, 0.4],
    [1.22, 1.65, 0.072, 1.8],
    [-1.42, -1.25, 0.074, -0.7],
    [0.75, 2.22, -0.32, 0.9]
  ].forEach(([mx, mz, my, mr], idx) => {
    const mg = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.11, 7), mintMat);
      leaf.scale.set(1.35, 0.72, 1);
      leaf.rotation.x = -Math.PI / 2 + 0.18;
      leaf.rotation.z = (k - 1) * 0.95;
      leaf.position.set(Math.cos(k * 2.1) * 0.08, k * 0.01, Math.sin(k * 2.1) * 0.08);
      mg.add(leaf);
    }
    mg.position.set(mx, my, mz);
    mg.rotation.y = mr;
    root.add(mg);
    floatingItems.push({ obj: mg, baseY: my, phase: 3.1 + idx, amp: 0.014 });
  });

  // Floating Maple & Ginkgo Leaves on Pond Surface (7.2 落叶漂在水面上，和果片混在一起)
  const pondMapleGeom = createMapleLeafGeometry(0.42);
  const pondGinkgoGeom = createGinkgoLeafGeometry(0.40);
  const redLeafMat = createCelMaterial({ color: 0xde4b2c, translucency: 0.5, side: THREE.DoubleSide });
  const goldLeafMat = createCelMaterial({ color: 0xf4be32, translucency: 0.5, side: THREE.DoubleSide });
  [
    [-2.25, -0.45, true, 0.5],
    [0.25, 0.95, false, 1.7],
    [1.85, -0.95, true, 2.4],
    [-0.85, 1.85, false, -0.8],
    [0.65, -1.85, false, 0.3]
  ].forEach(([lx, lz, isMaple, rot], idx) => {
    const lf = new THREE.Mesh(isMaple ? pondMapleGeom : pondGinkgoGeom, isMaple ? redLeafMat : goldLeafMat);
    lf.rotation.set(-Math.PI / 2, 0, rot);
    lf.position.set(lx, 0.074, lz);
    root.add(lf);
    floatingItems.push({ obj: lf, baseY: 0.074, phase: 1.5 + idx * 1.2, amp: 0.015 });
  });

  // 5. Pond Shore Details (7.2 矮石灯笼、庭石、芒草、折叠小凳与摊开的速写本、探向水面的劲松)
  // Yukimi stone lantern on left shore
  const yukimi = createStoneLantern('yukimi', sharedMats);
  yukimi.position.set(-3.78, 0.04, -1.75); // world (-3.98, 0.04, 7.65)
  root.add(yukimi);

  // Mossy shore rocks
  [
    [-3.45, -2.55, 0.42, 0.28, 0.35],
    [0.35, -3.78, 0.46, 0.32, 0.36], // stream mouth rock
    [1.55, -3.62, 0.36, 0.26, 0.30],
    [3.88, 0.95, 0.38, 0.26, 0.32]
  ].forEach(([rx, rz, sx, sy, sz], idx) => {
    const r = createMossyRock({
      rx: sx,
      ry: sy,
      rz: sz,
      seed: 950 + idx,
      rockMat: sharedMats.stone,
      mossMat: sharedMats.moss
    });
    r.position.set(rx, 0.08, rz);
    root.add(r);
  });

  // Folding Wooden Camp Stool + Open Sketchbook & Pencils (7.2 池边折叠小凳、摊开的速写本和几支铅笔)
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(-4.35, 0.05, 0.65); // world (-4.55, 0.05, 10.05)
  stoolGroup.rotation.y = 0.48;
  const stoolLegMat = sharedMats.darkWood;
  const canvasSeatMat = createCelMaterial({ color: 0xded3be });

  const legOffsets = [-0.16, 0.16];
  for (const lz of legOffsets) {
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 6), stoolLegMat);
    l1.position.set(0, 0.20, lz);
    l1.rotation.z = 0.46;
    const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 6), stoolLegMat);
    l2.position.set(0, 0.20, lz);
    l2.rotation.z = -0.46;
    stoolGroup.add(l1, l2);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.36), canvasSeatMat);
  seat.position.y = 0.39;
  addInkEdges(seat, { opacity: 0.3 });
  stoolGroup.add(seat);

  // Open Sketchbook on stool
  const sketchBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.022, 0.21),
    createCelMaterial({ map: textures.sketchTorii, color: 0xffffff })
  );
  sketchBook.position.set(-0.02, 0.415, 0.01);
  sketchBook.rotation.y = 0.15;
  addInkEdges(sketchBook, { opacity: 0.35 });
  stoolGroup.add(sketchBook);

  // Colored pencils beside sketchbook
  const pencilColors = [0xd6452b, 0x3b6ea8, 0x56483e];
  pencilColors.forEach((pcol, i) => {
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.17, 6),
      createCelMaterial({ color: pcol })
    );
    pen.rotation.z = Math.PI / 2;
    pen.rotation.y = -0.25 + i * 0.14;
    pen.position.set(0.08, 0.415, -0.11 + i * 0.025);
    stoolGroup.add(pen);
  });
  root.add(stoolGroup);

  // Sculptural Leaning Japanese Black Pine Reaching Over the Pond (8.8 一棵姿态遒劲的松斜斜探向水池上方)
  const pineGroup = new THREE.Group();
  pineGroup.position.set(3.55, 0.05, -3.45); // world (+3.35, 0.05, +5.95) on right-rear pond bank
  const pineBarkMat = createCelMaterial({ color: 0x4d372b, rimStrength: 0.2 });
  const pineNeedleMat = createCelMaterial({
    color: 0x33643c,
    translucency: 0.25,
    rimStrength: 0.3,
    windSway: 0.25
  });

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.35, 0.85, 0.28),
    new THREE.Vector3(-1.15, 1.55, 0.85),
    new THREE.Vector3(-2.15, 1.82, 1.45),
    new THREE.Vector3(-2.95, 1.95, 1.85)
  ]);
  const pineTrunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 20, 0.18, 8, false), pineBarkMat);
  // Taper pine trunk smoothly toward tip
  const ptPos = pineTrunk.geometry.attributes.position;
  for (let i = 0; i < ptPos.count; i++) {
    const u = Math.floor(i / 9) / 20;
    const c = trunkCurve.getPoint(THREE.MathUtils.clamp(u, 0, 1));
    const tap = 1.0 - u * 0.68;
    ptPos.setXYZ(
      i,
      c.x + (ptPos.getX(i) - c.x) * tap,
      c.y + (ptPos.getY(i) - c.y) * tap,
      c.z + (ptPos.getZ(i) - c.z) * tap
    );
  }
  pineTrunk.geometry.computeVertexNormals();
  pineTrunk.castShadow = true;
  addSilhouetteOutline(pineTrunk, { thickness: 0.015 });
  pineGroup.add(pineTrunk);

  // Secondary upright crown branch + flat layered cloud-like pine needle pads
  const subBranch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.65, 1.15, 0.5),
    new THREE.Vector3(-0.4, 1.95, 0.3),
    new THREE.Vector3(-0.85, 2.45, 0.55)
  ]);
  const subMesh = new THREE.Mesh(new THREE.TubeGeometry(subBranch, 10, 0.08, 6, false), pineBarkMat);
  subMesh.castShadow = true;
  pineGroup.add(subMesh);

  const padPlacements = [
    [-1.45, 1.78, 1.05, 0.72, 0.26],
    [-2.25, 1.98, 1.50, 0.82, 0.28],
    [-3.02, 2.08, 1.92, 0.68, 0.24],
    [-0.88, 2.55, 0.55, 0.76, 0.27],
    [-0.35, 2.15, 0.20, 0.58, 0.22]
  ];
  padPlacements.forEach(([px, py, pz, rx, ry]) => {
    const pad = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 2), pineNeedleMat);
    pad.scale.set(rx, ry, rx * 0.86);
    pad.position.set(px, py, pz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    addSilhouetteOutline(pad, { thickness: 0.016, color: 0x243428 });
    pineGroup.add(pad);
  });
  root.add(pineGroup);

  return {
    group: root,
    floatingItems,
    turtleHomeWorld: new THREE.Vector3(POND_CENTER.x - 1.85, 0.11, POND_CENTER.y + 0.35),
    dragonflyLimeWorld: new THREE.Vector3(POND_CENTER.x + 0.95, 0.10, POND_CENTER.y + 0.72)
  };
}
